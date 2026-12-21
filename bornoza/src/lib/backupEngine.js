import {
  computeSha256Hex,
  createZipArchive,
  extractZipArchive,
  isGzipBuffer,
  isZipBuffer,
} from "./backupArchive.js";
import {
  buildBackupManifest,
  buildBackupTimestamp,
  detectDuplicateIds,
  extractIdKey,
  inspectBsonTypes,
  normalizeIndexSpecsForRestore,
  parseExtendedJson,
  sanitizeFilename,
  serializeExtendedJson,
  validateCollectionBackupPayload,
  validateManifest,
} from "./backupEjson.js";
import {
  APP_COLLECTIONS,
  COLLECTION_REFERENCE_RULES,
  buildStagingCollectionName,
  getRequiredConfirmationPhrase,
  getRestoreOrder,
  isAllowedCollectionName,
  validateCollectionList,
} from "./backupRegistry.js";

/**
 * Exports one or more MongoDB collections into Extended JSON v2 payloads
 * bundled as either a single `.json` file or a `.zip` archive with `manifest.json`.
 */
export async function exportCollectionsToArchive({
  db,
  collections,
  backupType,
  databaseName = "",
  ejsonCodec = null,
  source = "mongodb_driver_ejson_v2",
}) {
  const valid = validateCollectionList(collections);
  if (!valid.ok) {
    throw new Error(valid.message);
  }

  const ordered = getRestoreOrder(valid.collections);
  const existingRows = await db.listCollections({}, { nameOnly: true }).toArray();
  const existingNames = new Set(existingRows.map((r) => String(r?.name || "")));

  const exportedAt = new Date().toISOString();
  const entries = [];
  const manifestCollections = [];
  let totalDocuments = 0;

  for (const colName of ordered) {
    let documents = [];
    let indexes = [];
    if (existingNames.has(colName)) {
      const col = db.collection(colName);
      documents = await col.find({}).toArray();
      try {
        indexes = await col.indexes();
      } catch {
        indexes = [];
      }
    }

    const payload = {
      schemaVersion: "bornoza.collection.v1",
      collection: colName,
      exportedAt,
      documentCount: documents.length,
      indexes,
      metadata: {
        existsInSource: existingNames.has(colName),
        bsonTypes: inspectBsonTypes(documents),
      },
      documents,
    };

    const jsonText = serializeExtendedJson(payload, ejsonCodec, { pretty: false });
    const jsonBuf = Buffer.from(jsonText, "utf8");
    const fileEntryName = `${colName}.json`;

    entries.push({ name: fileEntryName, data: jsonBuf });
    manifestCollections.push({
      name: colName,
      documentCount: documents.length,
      indexCount: normalizeIndexSpecsForRestore(indexes).length,
      file: fileEntryName,
      sha256: computeSha256Hex(jsonBuf),
      bsonTypes: payload.metadata.bsonTypes,
    });
    totalDocuments += documents.length;
  }

  const ts = buildBackupTimestamp();
  const isSingleJson = backupType === "single_collection" && ordered.length === 1;

  if (isSingleJson) {
    const colName = ordered[0];
    const buffer = entries[0].data;
    const manifest = buildBackupManifest({
      backupType,
      format: "extended_json_v2",
      collections: manifestCollections,
      databaseName,
      source,
      createdAt: exportedAt,
    });
    return {
      fileName: sanitizeFilename(`bornoza_${colName}_${ts}.json`),
      format: "extended_json_v2",
      contentType: "application/json; charset=utf-8",
      buffer,
      sha256: computeSha256Hex(buffer),
      documentCount: totalDocuments,
      collections: ordered,
      manifest,
    };
  }

  const manifest = buildBackupManifest({
    backupType,
    format: "zip_extended_json_v2",
    collections: manifestCollections,
    databaseName,
    source,
    createdAt: exportedAt,
  });

  const manifestBuf = Buffer.from(JSON.stringify(manifest, null, 2), "utf8");
  const zipBuffer = createZipArchive([{ name: "manifest.json", data: manifestBuf }, ...entries]);

  const prefix =
    backupType === "emergency_pre_restore"
      ? "bornoza_emergency"
      : backupType === "multi_collection_zip"
        ? `bornoza_collections_${ordered.length}`
        : "bornoza_full_backup";

  return {
    fileName: sanitizeFilename(`${prefix}_${ts}.zip`),
    format: "zip_extended_json_v2",
    contentType: "application/zip",
    buffer: zipBuffer,
    sha256: computeSha256Hex(zipBuffer),
    documentCount: totalDocuments,
    collections: ordered,
    manifest,
  };
}

/**
 * Parses an uploaded backup buffer (.json Extended JSON v2 or .zip archive).
 * Rejects corrupted archives, disallowed collection names, checksum mismatches,
 * and unsupported formats.
 */
export function parseUploadedBackupArchive({ buffer, fileName = "", ejsonCodec = null }) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new Error("Uploaded backup file is empty.");
  }

  if (isGzipBuffer(buffer)) {
    return {
      kind: "bson_archive_gz",
      fileName: sanitizeFilename(fileName, "backup.archive.gz"),
      manifest: null,
      collections: [],
      warnings: [
        "Native BSON .archive.gz detected. Restoration requires mongorestore binary on the server or CLI recovery script.",
      ],
    };
  }

  if (isZipBuffer(buffer)) {
    const entries = extractZipArchive(buffer);
    const entryMap = new Map(entries.map((e) => [e.name, e.data]));

    let manifest = null;
    if (entryMap.has("manifest.json")) {
      const rawManifest = JSON.parse(entryMap.get("manifest.json").toString("utf8"));
      manifest = validateManifest(rawManifest);
    }

    const parsedCollections = [];
    const warnings = [];

    if (manifest) {
      for (const item of manifest.collections) {
        const entryBuf = entryMap.get(item.file) || entryMap.get(`${item.name}.json`);
        if (!entryBuf) {
          throw new Error(`Backup ZIP is missing expected collection file: ${item.file}`);
        }
        if (item.sha256) {
          const actualHash = computeSha256Hex(entryBuf);
          if (actualHash !== item.sha256) {
            throw new Error(`Checksum mismatch for collection "${item.name}". File may be corrupted or tampered.`);
          }
        }
        const rawObj = parseExtendedJson(entryBuf.toString("utf8"), ejsonCodec);
        const colPayload = validateCollectionBackupPayload(rawObj, item.name);
        if (colPayload.documentCount !== item.documentCount) {
          warnings.push(
            `Manifest expected ${item.documentCount} docs in "${item.name}" but file contains ${colPayload.documentCount}.`
          );
        }
        parsedCollections.push(colPayload);
      }
    } else {
      // Allow ZIP of Bornoza collection JSON files even without manifest.json
      for (const entry of entries) {
        if (entry.name === "manifest.json") continue;
        const rawObj = parseExtendedJson(entry.data.toString("utf8"), ejsonCodec);
        const colPayload = validateCollectionBackupPayload(rawObj);
        parsedCollections.push(colPayload);
      }
      warnings.push("No manifest.json found; validated collection payloads individually.");
    }

    if (parsedCollections.length === 0) {
      throw new Error("Backup ZIP contains no valid Bornoza collections.");
    }

    return {
      kind: "zip_extended_json_v2",
      fileName: sanitizeFilename(fileName, "backup.zip"),
      manifest,
      collections: parsedCollections,
      warnings,
    };
  }

  // Fallback: single Extended JSON v2 collection file
  const rawText = buffer.toString("utf8");
  let rawObj;
  try {
    rawObj = parseExtendedJson(rawText, ejsonCodec);
  } catch (err) {
    throw new Error(`Backup file is not valid Extended JSON v2 or ZIP archive: ${err?.message || "parse error"}`);
  }
  const colPayload = validateCollectionBackupPayload(rawObj);
  return {
    kind: "extended_json_v2",
    fileName: sanitizeFilename(fileName, `${colPayload.collection}.json`),
    manifest: null,
    collections: [colPayload],
    warnings: [],
  };
}

/**
 * Generates a read-only Restore Preview with exact document counts, duplicate IDs,
 * index counts, restore dependency order, and reference integrity warnings.
 */
export async function analyzeRestorePlan({
  db,
  parsedBackup,
  mode = "merge",
  selectedCollections = [],
}) {
  if (!["full", "single", "multi", "merge", "replace"].includes(mode)) {
    throw new Error(`Unsupported restore mode: "${mode}".`);
  }
  if (parsedBackup.kind === "bson_archive_gz") {
    return {
      kind: "bson_archive_gz",
      mode,
      canExecuteInWebRuntime: false,
      requiredConfirmation: getRequiredConfirmationPhrase(mode),
      restoreOrder: [],
      warnings: parsedBackup.warnings,
      collections: [],
      totals: {
        backupDocs: 0,
        existingDocs: 0,
        newDocs: 0,
        duplicateIdsInBackup: 0,
        conflictsWithExisting: 0,
      },
    };
  }

  const backupMap = new Map(parsedBackup.collections.map((c) => [c.collection, c]));
  let targetNames;
  if (mode === "full") {
    targetNames = Array.from(backupMap.keys());
  } else if (Array.isArray(selectedCollections) && selectedCollections.length > 0) {
    const valid = validateCollectionList(selectedCollections);
    if (!valid.ok) throw new Error(valid.message);
    for (const col of valid.collections) {
      if (!backupMap.has(col)) {
        throw new Error(`Selected collection "${col}" is not present in the uploaded backup.`);
      }
    }
    targetNames = valid.collections;
  } else {
    targetNames = Array.from(backupMap.keys());
  }

  if (mode === "single" && targetNames.length !== 1) {
    throw new Error("Single Collection Restore requires exactly one selected collection.");
  }

  const restoreOrder = getRestoreOrder(targetNames);
  const existingRows = await db.listCollections({}, { nameOnly: true }).toArray();
  const existingNames = new Set(existingRows.map((r) => String(r?.name || "")));

  const warnings = [...(parsedBackup.warnings || [])];
  const previewRows = [];
  const plannedIdSets = new Map();

  for (const colName of restoreOrder) {
    const payload = backupMap.get(colName);
    const dedup = detectDuplicateIds(payload.documents);
    const existingIdSet = new Set();
    let existingCount = 0;

    if (existingNames.has(colName)) {
      const col = db.collection(colName);
      existingCount = await col.countDocuments({});
      const idCursor = await col.find({}, { projection: { _id: 1 } }).toArray();
      for (const row of idCursor) {
        const key = extractIdKey(row._id);
        if (key) existingIdSet.add(key);
      }
    }

    let conflictsWithExisting = 0;
    let newDocs = 0;
    const backupIdSet = new Set();

    for (const doc of dedup.uniqueDocs) {
      const key = extractIdKey(doc._id);
      if (key) {
        backupIdSet.add(key);
        if (existingIdSet.has(key)) {
          conflictsWithExisting += 1;
        } else {
          newDocs += 1;
        }
      } else {
        newDocs += 1;
      }
    }

    plannedIdSets.set(colName, {
      mode,
      ids:
        mode === "replace" || mode === "full"
          ? backupIdSet
          : new Set([...existingIdSet, ...backupIdSet]),
    });

    if (dedup.duplicateCount > 0) {
      warnings.push(
        `"${colName}" contains ${dedup.duplicateCount} duplicate _id entr${dedup.duplicateCount === 1 ? "y" : "ies"} inside the backup file; only the first occurrence will be kept.`
      );
    }
    if (mode === "merge" && conflictsWithExisting > 0) {
      warnings.push(
        `"${colName}" has ${conflictsWithExisting} existing document(s) with matching _id — Merge mode will preserve existing records without overwriting.`
      );
    }

    const indexSpecs = normalizeIndexSpecsForRestore(payload.indexes);
    previewRows.push({
      name: colName,
      backupDocs: payload.documents.length,
      uniqueBackupDocs: dedup.uniqueDocs.length,
      duplicateIdsInBackup: dedup.duplicateCount,
      existingDocs: existingCount,
      newDocs,
      conflictsWithExisting,
      indexesToRecreate: indexSpecs.length,
      bsonTypes: inspectBsonTypes(payload.documents),
      dependsOn: APP_COLLECTIONS.find((c) => c.name === colName)?.dependsOn || [],
    });
  }

  // Reference integrity check against restored + existing parent collections
  const missingReferences = [];
  for (const colName of restoreOrder) {
    const rules = COLLECTION_REFERENCE_RULES[colName];
    if (!rules) continue;
    const docs = backupMap.get(colName).documents;
    for (const rule of rules) {
      let targetIdSet = plannedIdSets.get(rule.target)?.ids;
      if (!targetIdSet && existingNames.has(rule.target)) {
        const parentRows = await db.collection(rule.target).find({}, { projection: { _id: 1 } }).toArray();
        targetIdSet = new Set(parentRows.map((r) => extractIdKey(r._id)).filter(Boolean));
        plannedIdSets.set(rule.target, { mode: "existing", ids: targetIdSet });
      }
      if (!targetIdSet) continue;

      let missing = 0;
      for (const doc of docs) {
        const refVal = doc?.[rule.field];
        if (!refVal) continue;
        const refKey = extractIdKey(refVal);
        if (refKey && !targetIdSet.has(refKey)) {
          missing += 1;
        }
      }
      if (missing > 0) {
        missingReferences.push({
          collection: colName,
          field: rule.field,
          targetCollection: rule.target,
          missingCount: missing,
        });
        warnings.push(
          `${missing} document(s) in "${colName}" reference missing "${rule.target}" IDs via "${rule.field}".`
        );
      }
    }
  }

  const totals = previewRows.reduce(
    (acc, r) => ({
      backupDocs: acc.backupDocs + r.backupDocs,
      existingDocs: acc.existingDocs + r.existingDocs,
      newDocs: acc.newDocs + r.newDocs,
      duplicateIdsInBackup: acc.duplicateIdsInBackup + r.duplicateIdsInBackup,
      conflictsWithExisting: acc.conflictsWithExisting + r.conflictsWithExisting,
    }),
    { backupDocs: 0, existingDocs: 0, newDocs: 0, duplicateIdsInBackup: 0, conflictsWithExisting: 0 }
  );

  return {
    kind: parsedBackup.kind,
    fileName: parsedBackup.fileName,
    mode,
    destructive: mode === "full" || mode === "replace",
    canExecuteInWebRuntime: true,
    requiredConfirmation: getRequiredConfirmationPhrase(mode),
    restoreOrder,
    manifest: parsedBackup.manifest,
    collections: previewRows,
    missingReferences,
    warnings,
    totals,
  };
}

/**
 * Applies a validated restore plan using either:
 * - Merge/non-destructive mode (default for `merge`, `single`, `multi`):
 *   Inserts only missing documents, preserving all existing documents and recreating missing indexes.
 * - Staging-swap destructive mode (`replace`, `full`):
 *   Writes into isolated staging collection(s), recreates indexes, verifies counts,
 *   and atomically swaps into production ONLY after staging verification passes.
 *   Unrelated collections are NEVER touched.
 */
export async function applyRestorePlan({
  db,
  parsedBackup,
  mode,
  selectedCollections = [],
  batchSize = 250,
}) {
  const plan = await analyzeRestorePlan({ db, parsedBackup, mode, selectedCollections });
  if (!plan.canExecuteInWebRuntime) {
    throw new Error("Native BSON archives require mongorestore on a worker or CLI environment.");
  }

  const backupMap = new Map(parsedBackup.collections.map((c) => [c.collection, c]));
  const isDestructiveSwap = mode === "full" || mode === "replace";
  const runToken = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const results = [];
  const createdStaging = [];

  try {
    for (const colName of plan.restoreOrder) {
      if (!isAllowedCollectionName(colName)) {
        throw new Error(`Security guard blocked non-allowlisted collection: "${colName}".`);
      }

      const payload = backupMap.get(colName);
      const dedup = detectDuplicateIds(payload.documents);
      const indexSpecs = normalizeIndexSpecsForRestore(payload.indexes);

      if (isDestructiveSwap) {
        const stagingName = buildStagingCollectionName(colName, runToken);
        createdStaging.push(stagingName);
        const stagingCol = db.collection(stagingName);

        for (let i = 0; i < dedup.uniqueDocs.length; i += batchSize) {
          const batch = dedup.uniqueDocs.slice(i, i + batchSize);
          await stagingCol.insertMany(batch, { ordered: false });
        }

        let indexesCreated = 0;
        const indexErrors = [];
        for (const spec of indexSpecs) {
          try {
            const { key, ...opts } = spec;
            await stagingCol.createIndex(key, opts);
            indexesCreated += 1;
          } catch (err) {
            indexErrors.push(`${spec.name || JSON.stringify(spec.key)}: ${err?.message || "failed"}`);
          }
        }

        const stagedCount = await stagingCol.countDocuments({});
        if (stagedCount !== dedup.uniqueDocs.length) {
          throw new Error(
            `Verification failed for "${colName}" staging collection: expected ${dedup.uniqueDocs.length}, got ${stagedCount}. Production collection was NOT modified.`
          );
        }

        await stagingCol.rename(colName, { dropTarget: true });
        // Mark as swapped so cleanup won't drop it
        const idx = createdStaging.indexOf(stagingName);
        if (idx >= 0) createdStaging.splice(idx, 1);

        const finalCount = await db.collection(colName).countDocuments({});
        results.push({
          collection: colName,
          mode,
          insertedCount: finalCount,
          skippedExistingCount: 0,
          duplicateIdsInBackup: dedup.duplicateCount,
          finalCount,
          indexesCreated,
          indexErrors,
          verified: finalCount === dedup.uniqueDocs.length,
        });
      } else {
        // Merge / Single / Multi: never silently overwrite existing documents
        const targetCol = db.collection(colName);
        const existingIdRows = await targetCol.find({}, { projection: { _id: 1 } }).toArray();
        const existingIds = new Set(existingIdRows.map((r) => extractIdKey(r._id)).filter(Boolean));

        const missingDocs = [];
        let skippedExistingCount = 0;
        for (const doc of dedup.uniqueDocs) {
          const key = extractIdKey(doc._id);
          if (key && existingIds.has(key)) {
            skippedExistingCount += 1;
          } else {
            missingDocs.push(doc);
          }
        }

        let insertedCount = 0;
        for (let i = 0; i < missingDocs.length; i += batchSize) {
          const batch = missingDocs.slice(i, i + batchSize);
          const res = await targetCol.insertMany(batch, { ordered: false });
          insertedCount += Number(res?.insertedCount ?? batch.length);
        }

        let indexesCreated = 0;
        const indexErrors = [];
        for (const spec of indexSpecs) {
          try {
            const { key, ...opts } = spec;
            await targetCol.createIndex(key, opts);
            indexesCreated += 1;
          } catch (err) {
            indexErrors.push(`${spec.name || JSON.stringify(spec.key)}: ${err?.message || "failed"}`);
          }
        }

        const finalCount = await targetCol.countDocuments({});
        results.push({
          collection: colName,
          mode,
          insertedCount,
          skippedExistingCount,
          duplicateIdsInBackup: dedup.duplicateCount,
          finalCount,
          indexesCreated,
          indexErrors,
          verified: finalCount >= existingIds.size + insertedCount,
        });
      }
    }
  } catch (err) {
    // Roll back any unswapped staging collections without touching production data.
    for (const stagingName of createdStaging) {
      try {
        await db.collection(stagingName).drop();
      } catch {
        // ignore cleanup error
      }
    }
    throw err;
  }

  return {
    mode,
    restoreOrder: plan.restoreOrder,
    results,
    verified: results.every((r) => r.verified),
    totalInserted: results.reduce((sum, r) => sum + r.insertedCount, 0),
    totalSkipped: results.reduce((sum, r) => sum + r.skippedExistingCount, 0),
    warnings: plan.warnings,
  };
}
