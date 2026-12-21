#!/usr/bin/env node
/**
 * Bornoza MongoDB Atlas Backup & Recovery CLI Worker
 *
 * Designed for PCs, VPS cron jobs, and CI runners (e.g., GitHub Actions) where
 * long-running jobs and native `mongodump` / `mongorestore` tools are supported.
 *
 * Examples:
 *   node scripts/backup-mongodb.mjs --format=ejson --encrypt
 *   node scripts/backup-mongodb.mjs --format=bson --encrypt --output=./backups/full.archive.gz.enc
 *   node scripts/backup-mongodb.mjs --restore=./backups/full.zip --mode=merge --dry-run
 *   node scripts/backup-mongodb.mjs --restore=./backups/full.zip --mode=full --confirm="RESTORE FULL DATABASE"
 *
 * Required env:
 *   MONGODB_URI
 * Optional env:
 *   BACKUP_ENCRYPTION_KEY (required when using --encrypt or restoring .enc files)
 */

import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import mongoose from "mongoose";
import {
  computeSha256Hex,
  decryptBackupBuffer,
  encryptBackupBuffer,
  hasEncryptionKey,
  isEncryptedEnvelope,
  isGzipBuffer,
} from "../src/lib/backupArchive.js";
import {
  analyzeRestorePlan,
  applyRestorePlan,
  exportCollectionsToArchive,
  parseUploadedBackupArchive,
} from "../src/lib/backupEngine.js";
import { buildBackupTimestamp, sanitizeFilename } from "../src/lib/backupEjson.js";
import {
  APP_COLLECTION_NAMES,
  getRequiredConfirmationPhrase,
  validateCollectionList,
} from "../src/lib/backupRegistry.js";

const execFileAsync = promisify(execFile);

function parseArgs(argv) {
  const args = {};
  for (const token of argv) {
    if (!token.startsWith("--")) continue;
    const eqIdx = token.indexOf("=");
    if (eqIdx === -1) {
      args[token.slice(2)] = true;
    } else {
      args[token.slice(2, eqIdx)] = token.slice(eqIdx + 1);
    }
  }
  return args;
}

async function runNativeMongodump(uri, outPath) {
  await execFileAsync(
    "mongodump",
    [
      `--uri=${uri}`,
      `--archive=${outPath}`,
      "--gzip",
      "--excludeCollection=backupchunks",
      "--excludeCollection=backupjobs",
      "--excludeCollection=backupauditlogs",
      "--excludeCollection=backupconfigs",
    ],
    { timeout: 10 * 60_000, windowsHide: true }
  );
  return fs.readFileSync(outPath);
}

async function runNativeMongorestore(uri, archivePath, { drop = false } = {}) {
  const flags = [`--uri=${uri}`, `--archive=${archivePath}`, "--gzip"];
  if (drop) flags.push("--drop");
  await execFileAsync("mongorestore", flags, {
    timeout: 15 * 60_000,
    windowsHide: true,
  });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const uri = String(process.env.MONGODB_URI || "").trim();
  if (!uri) {
    console.error("ERROR: MONGODB_URI environment variable is required.");
    process.exit(1);
  }

  const shouldEncrypt = Boolean(args.encrypt);
  if (shouldEncrypt && !hasEncryptionKey()) {
    console.error("ERROR: BACKUP_ENCRYPTION_KEY is required when using --encrypt.");
    process.exit(1);
  }

  // RESTORE MODE
  if (args.restore) {
    const inputPath = path.resolve(String(args.restore));
    if (!fs.existsSync(inputPath)) {
      console.error(`ERROR: Backup file not found: ${inputPath}`);
      process.exit(1);
    }

    const mode = String(args.mode || "merge").toLowerCase();
    const dryRun = Boolean(args["dry-run"]);
    const confirmText = String(args.confirm || "");
    const selectedCollections = args.collections
      ? String(args.collections)
          .split(",")
          .map((c) => c.trim())
          .filter(Boolean)
      : [];

    let rawBuffer = fs.readFileSync(inputPath);
    if (isEncryptedEnvelope(rawBuffer) || inputPath.endsWith(".enc")) {
      if (!hasEncryptionKey()) {
        console.error("ERROR: BACKUP_ENCRYPTION_KEY is required to decrypt this backup.");
        process.exit(1);
      }
      rawBuffer = decryptBackupBuffer(rawBuffer);
      console.log("Decrypted backup envelope (AES-256-GCM verified).");
    }

    const requiredPhrase = getRequiredConfirmationPhrase(mode);
    if (!dryRun && confirmText.trim().toUpperCase() !== requiredPhrase) {
      console.error(
        `ERROR: Refusing to execute ${mode} restore without --confirm="${requiredPhrase}" (or use --dry-run).`
      );
      process.exit(1);
    }

    if (isGzipBuffer(rawBuffer)) {
      if (dryRun) {
        console.log(`Dry run: verified native BSON archive (${rawBuffer.length} bytes).`);
        return;
      }
      const tempArchive = path.resolve(
        path.dirname(inputPath),
        `.tmp_restore_${Date.now()}.archive.gz`
      );
      fs.writeFileSync(tempArchive, rawBuffer, { mode: 0o600 });
      try {
        console.log(`Running mongorestore (${mode})...`);
        await runNativeMongorestore(uri, tempArchive, {
          drop: mode === "full" || mode === "replace",
        });
        console.log("Native BSON restore completed successfully.");
      } finally {
        if (fs.existsSync(tempArchive)) fs.unlinkSync(tempArchive);
      }
      return;
    }

    await mongoose.connect(uri, { serverSelectionTimeoutMS: 15_000 });
    try {
      const ejsonCodec = mongoose?.mongo?.BSON?.EJSON || null;
      const parsed = parseUploadedBackupArchive({
        buffer: rawBuffer,
        fileName: path.basename(inputPath),
        ejsonCodec,
      });
      const plan = await analyzeRestorePlan({
        db: mongoose.connection.db,
        parsedBackup: parsed,
        mode,
        selectedCollections,
      });

      console.log(JSON.stringify(plan, null, 2));
      if (dryRun) {
        console.log("Dry run complete. No database records were modified.");
        return;
      }

      const outcome = await applyRestorePlan({
        db: mongoose.connection.db,
        parsedBackup: parsed,
        mode,
        selectedCollections,
      });
      console.log("Restore finished:", JSON.stringify(outcome, null, 2));
    } finally {
      await mongoose.disconnect();
    }
    return;
  }

  // BACKUP MODE
  const format = String(args.format || "ejson").toLowerCase();
  const ts = buildBackupTimestamp();
  const defaultDir = path.resolve("backups");
  fs.mkdirSync(defaultDir, { recursive: true });

  if (format === "bson") {
    const baseName = sanitizeFilename(`bornoza_full_bson_${ts}.archive.gz`);
    const tmpPath = path.join(defaultDir, `.tmp_${baseName}`);
    const outPath = path.resolve(
      String(args.output || path.join(defaultDir, shouldEncrypt ? `${baseName}.enc` : baseName))
    );
    try {
      console.log("Running native mongodump...");
      const plainBuf = await runNativeMongodump(uri, tmpPath);
      const sha256 = computeSha256Hex(plainBuf);
      const finalBuf = shouldEncrypt ? encryptBackupBuffer(plainBuf) : plainBuf;
      fs.writeFileSync(outPath, finalBuf, { mode: 0o600 });
      console.log(
        `Saved ${shouldEncrypt ? "encrypted " : ""}BSON archive: ${outPath} (${finalBuf.length} bytes, sha256=${sha256})`
      );
    } finally {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    }
    return;
  }

  let targetCollections = APP_COLLECTION_NAMES;
  let backupType = "full_ejson";
  if (args.collections) {
    const requested = String(args.collections)
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean);
    const valid = validateCollectionList(requested);
    if (!valid.ok) {
      console.error(`ERROR: ${valid.message}`);
      process.exit(1);
    }
    targetCollections = valid.collections;
    backupType = targetCollections.length === 1 ? "single_collection" : "multi_collection_zip";
  }

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 15_000 });
  try {
    const ejsonCodec = mongoose?.mongo?.BSON?.EJSON || null;
    const exported = await exportCollectionsToArchive({
      db: mongoose.connection.db,
      collections: targetCollections,
      backupType,
      databaseName: mongoose.connection.name || "",
      ejsonCodec,
    });
    const finalBuf = shouldEncrypt ? encryptBackupBuffer(exported.buffer) : exported.buffer;
    const outPath = path.resolve(
      String(
        args.output ||
          path.join(defaultDir, shouldEncrypt ? `${exported.fileName}.enc` : exported.fileName)
      )
    );
    fs.writeFileSync(outPath, finalBuf, { mode: 0o600 });
    console.log(
      `Saved ${shouldEncrypt ? "encrypted " : ""}${exported.format} backup: ${outPath} (${exported.collections.length} collections, ${exported.documentCount} docs, sha256=${exported.sha256})`
    );
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  console.error("Backup CLI failed:", err?.message || err);
  process.exit(1);
});
