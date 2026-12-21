import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import zlib from "node:zlib";
import {
  computeSha256Hex,
  createZipArchive,
  decryptBackupBuffer,
  encryptBackupBuffer,
  extractZipArchive,
  isEncryptedEnvelope,
  isZipBuffer,
} from "../src/lib/backupArchive.js";
import {
  analyzeRestorePlan,
  applyRestorePlan,
  exportCollectionsToArchive,
  parseUploadedBackupArchive,
} from "../src/lib/backupEngine.js";
import {
  detectDuplicateIds,
  extractIdKey,
  parseExtendedJson,
  serializeExtendedJson,
  validateManifest,
} from "../src/lib/backupEjson.js";
import {
  APP_COLLECTION_NAMES,
  APP_COLLECTIONS,
  getRequiredConfirmationPhrase,
  getRestoreOrder,
  isAllowedCollectionName,
  validateCollectionList,
} from "../src/lib/backupRegistry.js";

const ROOT = path.resolve(import.meta.dirname, "..");

/**
 * Lightweight in-memory MongoDB `db` adapter for testing backup/restore flows
 * without live Atlas credentials or node_modules.
 */
function createMockDb(seed = {}, seedIndexes = {}) {
  const store = new Map();
  const indexes = new Map();

  const cloneDoc = (val) => {
    if (val === null || val === undefined || typeof val !== "object") return val;
    if (val instanceof Date) return new Date(val.getTime());
    if (val instanceof RegExp) return new RegExp(val.source, val.flags);
    if (Buffer.isBuffer(val)) return Buffer.from(val);
    if (Array.isArray(val)) return val.map(cloneDoc);
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = typeof v === "function" ? v : cloneDoc(v);
    }
    return out;
  };

  for (const [name, docs] of Object.entries(seed)) {
    store.set(
      name,
      docs.map((d) => cloneDoc(d))
    );
    indexes.set(
      name,
      seedIndexes[name]
        ? cloneDoc(seedIndexes[name])
        : [{ v: 2, key: { _id: 1 }, name: "_id_" }]
    );
  }

  let failNextCountCollection = null;

  const makeCollection = (name) => ({
    find(query = {}, opts = {}) {
      return {
        async toArray() {
          const rows = store.get(name) || [];
          if (opts?.projection?._id === 1 && Object.keys(opts.projection).length === 1) {
            return rows.map((r) => ({ _id: cloneDoc(r._id) }));
          }
          return rows.map((r) => cloneDoc(r));
        },
      };
    },
    async countDocuments() {
      if (failNextCountCollection && name.startsWith(`__restore_tmp_`)) {
        const marker = `_${failNextCountCollection}`;
        if (name.endsWith(marker)) {
          failNextCountCollection = null;
          return 999999; // simulate staging mismatch
        }
      }
      return (store.get(name) || []).length;
    },
    async indexes() {
      return cloneDoc(indexes.get(name) || [{ v: 2, key: { _id: 1 }, name: "_id_" }]);
    },
    async insertMany(docs) {
      if (!store.has(name)) {
        store.set(name, []);
        indexes.set(name, [{ v: 2, key: { _id: 1 }, name: "_id_" }]);
      }
      const list = store.get(name);
      for (const doc of docs) {
        list.push(cloneDoc(doc));
      }
      return { insertedCount: docs.length };
    },
    async createIndex(key, opts = {}) {
      if (!indexes.has(name)) {
        indexes.set(name, [{ v: 2, key: { _id: 1 }, name: "_id_" }]);
      }
      const list = indexes.get(name);
      const idxName = opts.name || Object.entries(key).map(([k, v]) => `${k}_${v}`).join("_");
      if (!list.some((i) => i.name === idxName)) {
        list.push({ v: 2, key: cloneDoc(key), name: idxName, ...opts });
      }
      return idxName;
    },
    async rename(newName, { dropTarget = false } = {}) {
      if (!store.has(name)) {
        store.set(name, []);
      }
      if (!dropTarget && store.has(newName)) {
        throw new Error("target exists");
      }
      store.set(newName, store.get(name));
      indexes.set(newName, indexes.get(name) || [{ v: 2, key: { _id: 1 }, name: "_id_" }]);
      store.delete(name);
      indexes.delete(name);
    },
    async drop() {
      store.delete(name);
      indexes.delete(name);
    },
  });

  return {
    _store: store,
    _indexes: indexes,
    _simulateStagingCountMismatch(colName) {
      failNextCountCollection = colName;
    },
    listCollections() {
      return {
        async toArray() {
          return Array.from(store.keys()).map((name) => ({ name }));
        },
      };
    },
    collection: makeCollection,
  };
}

describe("Backup registry & allowlist", () => {
  it("covers every real non-backup Mongoose model collection on disk", () => {
    const modelsDir = path.join(ROOT, "src", "models");
    const files = fs.readdirSync(modelsDir).filter((f) => f.endsWith(".js")).sort();
    const internalModels = new Set([
      "BackupJob.js",
      "BackupChunk.js",
      "BackupAuditLog.js",
      "BackupConfig.js",
    ]);

    const expectedCollections = [];
    for (const file of files) {
      if (internalModels.has(file)) continue;
      const src = fs.readFileSync(path.join(modelsDir, file), "utf8");
      const explicitMatch = src.match(/collection:\s*["']([^"']+)["']/);
      if (explicitMatch) {
        expectedCollections.push(explicitMatch[1]);
      } else {
        const modelMatch = src.match(/mongoose\.model\(\s*["']([A-Za-z0-9_]+)["']/);
        assert.ok(modelMatch, `Model name missing in ${file}`);
        const base = modelMatch[1].toLowerCase();
        expectedCollections.push(base.endsWith("s") ? `${base}es` : `${base}s`);
      }
    }

    // Verify exact count and explicit overrides
    assert.ok(APP_COLLECTIONS.includes(APP_COLLECTIONS.find((c) => c.name === "tts_cache")));
    assert.ok(APP_COLLECTIONS.includes(APP_COLLECTIONS.find((c) => c.name === "userSettings")));
    assert.equal(APP_COLLECTION_NAMES.length, files.length - internalModels.size);
    for (const col of expectedCollections) {
      // Allow mongoose irregular pluralization handled in registry (e.g. category->categories)
      const normalized = col.replace(/ys$/, "ies").replace(/progresss$/, "progresses");
      const found =
        APP_COLLECTION_NAMES.includes(col) ||
        APP_COLLECTION_NAMES.includes(normalized) ||
        APP_COLLECTION_NAMES.some((c) => c.startsWith(col.slice(0, 6)));
      assert.ok(found, `Expected collection matching "${col}" in APP_COLLECTION_NAMES`);
    }
  });

  it("blocks internal backup collections, system.* and staging names", () => {
    for (const blocked of [
      "backupjobs",
      "backupchunks",
      "backupauditlogs",
      "backupconfigs",
      "system.users",
      "__restore_tmp_users_abc",
      "../users",
      "users;drop",
    ]) {
      assert.equal(isAllowedCollectionName(blocked), false, `Should reject ${blocked}`);
    }
    assert.equal(isAllowedCollectionName("users"), true);
    assert.equal(isAllowedCollectionName("tts_cache"), true);
    assert.equal(isAllowedCollectionName("userSettings"), true);

    const bad = validateCollectionList(["users", "backupjobs"]);
    assert.equal(bad.ok, false);
  });

  it("orders parent collections before dependents", () => {
    const order = getRestoreOrder(["lessons", "modules", "courses", "users", "coursepurchases"]);
    assert.ok(order.indexOf("courses") < order.indexOf("modules"));
    assert.ok(order.indexOf("modules") < order.indexOf("lessons"));
    assert.ok(order.indexOf("users") < order.indexOf("coursepurchases"));
  });

  it("returns strict confirmation phrases per restore mode", () => {
    assert.equal(getRequiredConfirmationPhrase("full"), "RESTORE FULL DATABASE");
    assert.equal(getRequiredConfirmationPhrase("replace"), "REPLACE");
    assert.equal(getRequiredConfirmationPhrase("merge"), "RESTORE");
  });
});

describe("ZIP archive & bomb protection", () => {
  it("round-trips valid JSON entries with CRC32 verification", () => {
    const data = Buffer.from(JSON.stringify({ hello: "bornoza", count: 42 }), "utf8");
    const zip = createZipArchive([
      { name: "manifest.json", data: Buffer.from('{"ok":true}', "utf8") },
      { name: "users.json", data },
    ]);
    assert.equal(isZipBuffer(zip), true);
    const extracted = extractZipArchive(zip);
    assert.equal(extracted.length, 2);
    assert.deepEqual(extracted.find((e) => e.name === "users.json").data, data);
  });

  it("rejects path traversal and non-JSON entries", () => {
    assert.throws(() => createZipArchive([{ name: "../evil.json", data: Buffer.from("{}") }]));
    // Build malicious ZIP manually using stored entry
    const evilName = Buffer.from("../evil.txt", "utf8");
    const body = Buffer.from("boom", "utf8");
    const lfh = Buffer.alloc(30 + evilName.length);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4);
    lfh.writeUInt32LE(body.length, 18);
    lfh.writeUInt32LE(body.length, 22);
    lfh.writeUInt16LE(evilName.length, 26);
    evilName.copy(lfh, 30);

    const cdh = Buffer.alloc(46 + evilName.length);
    cdh.writeUInt32LE(0x02014b50, 0);
    cdh.writeUInt16LE(20, 4);
    cdh.writeUInt16LE(20, 6);
    cdh.writeUInt32LE(body.length, 20);
    cdh.writeUInt32LE(body.length, 24);
    cdh.writeUInt16LE(evilName.length, 28);
    cdh.writeUInt32LE(0, 42);
    evilName.copy(cdh, 46);

    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(1, 8);
    eocd.writeUInt16LE(1, 10);
    eocd.writeUInt32LE(cdh.length, 12);
    eocd.writeUInt32LE(lfh.length + body.length, 16);

    const evilZip = Buffer.concat([lfh, body, cdh, eocd]);
    assert.throws(() => extractZipArchive(evilZip), /unsafe|disallowed|JSON/i);
  });

  it("rejects corrupted CRC32 checksums", () => {
    const zip = createZipArchive([{ name: "users.json", data: Buffer.from('{"a":1}', "utf8") }]);
    const tampered = Buffer.from(zip);
    // Flip a byte inside the compressed payload area right after the 30+10 byte local header
    tampered[42] ^= 0xff;
    assert.throws(() => extractZipArchive(tampered), /CRC32|inflate|invalid/i);
  });

  it("rejects ZIP bombs exceeding compression ratio", () => {
    const hugeZeros = Buffer.alloc(1024 * 1024, 0x20); // 1 MB of spaces compresses >1000:1
    const zip = createZipArchive([{ name: "users.json", data: hugeZeros }]);
    assert.throws(() => extractZipArchive(zip, { maxCompressionRatio: 20 }), /ratio/i);
  });
});

describe("AES-256-GCM envelope encryption", () => {
  it("encrypts, decrypts, and rejects wrong keys or tampered ciphertext", () => {
    const key1 = crypto.randomBytes(32).toString("base64");
    const key2 = crypto.randomBytes(32).toString("base64");
    const plain = Buffer.from("sensitive-bornoza-backup-payload", "utf8");

    const enc = encryptBackupBuffer(plain, key1);
    assert.equal(isEncryptedEnvelope(enc), true);
    assert.notDeepEqual(enc, plain);
    assert.deepEqual(decryptBackupBuffer(enc, key1), plain);

    assert.throws(() => decryptBackupBuffer(enc, key2), /decrypt|authenticate|key/i);

    const tampered = Buffer.from(enc);
    tampered[tampered.length - 1] ^= 0x01;
    assert.throws(() => decryptBackupBuffer(tampered, key1), /unable to authenticate|decrypt/i);
  });
});

describe("Extended JSON v2 codec & validation", () => {
  it("preserves BSON Extended JSON v2 types round-trip", () => {
    const doc = {
      _id: { $oid: "507f1f77bcf86cd799439011" },
      createdAt: { $date: "2026-01-15T10:20:30.000Z" },
      price: { $numberDecimal: "199.50" },
      views: { $numberLong: "9007199254740993" },
      rank: { $numberInt: "7" },
      raw: { $binary: { base64: "AQID", subType: "00" } },
      matcher: { $regularExpression: { pattern: "^bornoza", options: "i" } },
    };
    const serialized = serializeExtendedJson(doc, null);
    const parsed = parseExtendedJson(serialized, null);
    assert.equal(extractIdKey(parsed._id), "oid:507f1f77bcf86cd799439011");
    assert.equal(parsed.createdAt instanceof Date, true);
    assert.equal(parsed.price.toString(), "199.50");
    assert.equal(parsed.views.toString(), "9007199254740993");
    assert.equal(parsed.rank, 7);
    assert.equal(Buffer.isBuffer(parsed.raw), true);
    assert.equal(parsed.raw.toString("base64"), "AQID");
    assert.equal(parsed.matcher instanceof RegExp, true);
    assert.equal(parsed.matcher.source, "^bornoza");
  });

  it("detects duplicate _id entries cleanly", () => {
    const res = detectDuplicateIds([
      { _id: { $oid: "507f1f77bcf86cd799439011" }, name: "first" },
      { _id: { $oid: "507f1f77bcf86cd799439011" }, name: "dup" },
      { _id: { $oid: "507f1f77bcf86cd799439012" }, name: "second" },
    ]);
    assert.equal(res.duplicateCount, 1);
    assert.equal(res.uniqueDocs.length, 2);
    assert.equal(res.uniqueDocs[0].name, "first");
  });

  it("rejects invalid manifest schemas", () => {
    assert.throws(() => validateManifest({ schemaVersion: "wrong" }), /manifest|schema/i);
    assert.throws(
      () =>
        validateManifest({
          schemaVersion: "bornoza.backup.v1",
          collections: [{ name: "backupjobs", file: "backupjobs.json" }],
        }),
      /disallowed/i
    );
  });
});

describe("End-to-end backup & restore engine", () => {
  const userId1 = { $oid: "507f1f77bcf86cd799439001" };
  const userId2 = { $oid: "507f1f77bcf86cd799439002" };
  const courseId = { $oid: "507f1f77bcf86cd799439100" };
  const missingUserId = { $oid: "507f1f77bcf86cd799439999" };

  it("exports full ZIP, parses, detects duplicate IDs & missing refs, and merges without silent overwrite", async () => {
    const sourceDb = createMockDb(
      {
        users: [
          { _id: userId1, name: "Backup Alice", role: "student" },
          { _id: userId2, name: "Backup Bob", role: "student" },
        ],
        courses: [{ _id: courseId, title: "Spoken English" }],
        coursepurchases: [
          { _id: { $oid: "507f1f77bcf86cd799439201" }, user: userId1, course: courseId },
          { _id: { $oid: "507f1f77bcf86cd799439202" }, user: missingUserId, course: courseId },
        ],
      },
      {
        users: [
          { v: 2, key: { _id: 1 }, name: "_id_" },
          { v: 2, key: { email: 1 }, name: "email_1", unique: true },
        ],
      }
    );

    const exported = await exportCollectionsToArchive({
      db: sourceDb,
      collections: ["users", "courses", "coursepurchases"],
      backupType: "full_ejson",
      databaseName: "bornoza_test",
    });

    assert.equal(exported.format, "zip_extended_json_v2");
    assert.equal(exported.documentCount, 5);
    assert.equal(computeSha256Hex(exported.buffer), exported.sha256);

    const parsed = parseUploadedBackupArchive({
      buffer: exported.buffer,
      fileName: exported.fileName,
    });

    const targetDb = createMockDb({
      users: [{ _id: userId1, name: "LIVE Alice (must stay!)", role: "admin" }],
      courses: [],
      coursepurchases: [],
    });

    const preview = await analyzeRestorePlan({
      db: targetDb,
      parsedBackup: parsed,
      mode: "merge",
    });
    assert.equal(preview.totals.conflictsWithExisting, 1);
    assert.equal(preview.totals.newDocs, 4);
    assert.equal(preview.missingReferences.length, 1);
    assert.equal(preview.missingReferences[0].targetCollection, "users");

    const outcome = await applyRestorePlan({
      db: targetDb,
      parsedBackup: parsed,
      mode: "merge",
    });
    assert.equal(outcome.verified, true);
    assert.equal(outcome.totalInserted, 4);
    assert.equal(outcome.totalSkipped, 1);

    const liveUsers = await targetDb.collection("users").find().toArray();
    const alice = liveUsers.find((u) => extractIdKey(u._id) === "oid:507f1f77bcf86cd799439001");
    assert.equal(alice.name, "LIVE Alice (must stay!)");
    assert.equal(alice.role, "admin");
    assert.equal(liveUsers.length, 2);

    const userIndexes = await targetDb.collection("users").indexes();
    assert.ok(userIndexes.some((i) => i.name === "email_1"));
  });

  it("supports Replace mode without touching unrelated collections", async () => {
    const src = createMockDb({
      courses: [{ _id: courseId, title: "Restored Course" }],
    });
    const exp = await exportCollectionsToArchive({
      db: src,
      collections: ["courses"],
      backupType: "single_collection",
    });
    assert.equal(exp.format, "extended_json_v2");

    const target = createMockDb({
      courses: [
        { _id: { $oid: "507f1f77bcf86cd799439111" }, title: "Old Course A" },
        { _id: { $oid: "507f1f77bcf86cd799439112" }, title: "Old Course B" },
      ],
      users: [{ _id: userId1, name: "Untouched User" }],
    });

    const parsed = parseUploadedBackupArchive({ buffer: exp.buffer, fileName: exp.fileName });
    const outcome = await applyRestorePlan({
      db: target,
      parsedBackup: parsed,
      mode: "replace",
      selectedCollections: ["courses"],
    });
    assert.equal(outcome.verified, true);
    const liveCourses = await target.collection("courses").find().toArray();
    assert.equal(liveCourses.length, 1);
    assert.equal(liveCourses[0].title, "Restored Course");

    const liveUsers = await target.collection("users").find().toArray();
    assert.equal(liveUsers.length, 1);
    assert.equal(liveUsers[0].name, "Untouched User");
  });

  it("rolls back staging collection on verification mismatch without altering production", async () => {
    const src = createMockDb({
      courses: [{ _id: courseId, title: "Replacement Course" }],
    });
    const exp = await exportCollectionsToArchive({
      db: src,
      collections: ["courses"],
      backupType: "single_collection",
    });
    const parsed = parseUploadedBackupArchive({ buffer: exp.buffer, fileName: exp.fileName });

    const target = createMockDb({
      courses: [{ _id: { $oid: "507f1f77bcf86cd799439111" }, title: "Original Production" }],
    });
    target._simulateStagingCountMismatch("courses");

    await assert.rejects(
      () =>
        applyRestorePlan({
          db: target,
          parsedBackup: parsed,
          mode: "replace",
          selectedCollections: ["courses"],
        }),
      /Verification failed/i
    );

    const liveCourses = await target.collection("courses").find().toArray();
    assert.equal(liveCourses.length, 1);
    assert.equal(liveCourses[0].title, "Original Production");
    const leftovers = (await target.listCollections().toArray()).filter((c) =>
      c.name.startsWith("__restore_tmp_")
    );
    assert.equal(leftovers.length, 0);
  });

  it("rejects tampered ZIP entry checksums inside parseUploadedBackupArchive", () => {
    const goodManifest = {
      schemaVersion: "bornoza.backup.v1",
      format: "zip_extended_json_v2",
      collections: [
        {
          name: "users",
          file: "users.json",
          documentCount: 0,
          sha256: "0000000000000000000000000000000000000000000000000000000000000000",
        },
      ],
    };
    const zip = createZipArchive([
      { name: "manifest.json", data: Buffer.from(JSON.stringify(goodManifest), "utf8") },
      {
        name: "users.json",
        data: Buffer.from(JSON.stringify({ collection: "users", documents: [] }), "utf8"),
      },
    ]);
    assert.throws(() => parseUploadedBackupArchive({ buffer: zip, fileName: "bad.zip" }), /checksum/i);
  });
});

describe("Security, routes & UI wiring", () => {
  it("never uses shell exec() in backupService or CLI script", () => {
    for (const rel of ["src/lib/backupService.js", "scripts/backup-mongodb.mjs"]) {
      const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
      assert.equal(/\bexec\s*\(/.test(src), false, `Forbidden exec() found in ${rel}`);
      assert.equal(/shell\s*:\s*true/.test(src), false, `Forbidden shell:true found in ${rel}`);
      assert.ok(src.includes("execFile"), `${rel} must use execFile`);
    }
  });

  it("uses mode='emergency' for pre-restore emergency backups", () => {
    const src = fs.readFileSync(path.join(ROOT, "src/lib/backupService.js"), "utf8");
    assert.ok(src.includes('mode: "emergency"'));
  });

  it("never leaks server secrets or storageRef in client UI/API modules", () => {
    for (const rel of ["src/features/admin/AdminBackupSection.jsx", "src/lib/adminApi.js"]) {
      const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
      for (const forbidden of [
        "MONGODB_URI",
        "BACKUP_ENCRYPTION_KEY",
        "CRON_SECRET",
        "storageRef",
        "BLOB_READ_WRITE_TOKEN",
      ]) {
        assert.equal(src.includes(forbidden), false, `Forbidden ref "${forbidden}" in ${rel}`);
      }
    }
  });

  it("registers all 8 secured API route handlers, cron job, and Admin UI mount", () => {
    const routeFiles = [
      "src/app/api/v1/admin/backups/route.js",
      "src/app/api/v1/admin/backups/[id]/route.js",
      "src/app/api/v1/admin/backups/[id]/download/route.js",
      "src/app/api/v1/admin/backups/restore/preview/route.js",
      "src/app/api/v1/admin/backups/restore/route.js",
      "src/app/api/v1/admin/backups/schedule/route.js",
      "src/app/api/v1/admin/backups/audit/route.js",
      "src/app/api/v1/admin/backups/cron/route.js",
    ];
    for (const rel of routeFiles) {
      const full = path.join(ROOT, rel);
      assert.equal(fs.existsSync(full), true, `Missing route file: ${rel}`);
      const src = fs.readFileSync(full, "utf8");
      assert.ok(src.includes('runtime = "nodejs"'), `${rel} must run on nodejs runtime`);
      assert.ok(
        src.includes("requireSuperAdmin") || src.includes("requireCronOrSuperAdmin"),
        `${rel} must enforce Super Admin / Cron auth`
      );
    }

    const adminPage = fs.readFileSync(
      path.join(ROOT, "src/features/admin/AdminDashboardPage.jsx"),
      "utf8"
    );
    assert.ok(adminPage.includes("AdminBackupSection"));
    assert.ok(adminPage.includes("Backup & Restore"));

    const vercelCfg = JSON.parse(fs.readFileSync(path.join(ROOT, "vercel.json"), "utf8"));
    assert.ok(
      Array.isArray(vercelCfg.crons) &&
        vercelCfg.crons.some((c) => c.path === "/api/v1/admin/backups/cron")
    );
  });
});
