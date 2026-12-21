import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { del, put } from "@vercel/blob";
import mongoose from "mongoose";
import {
  computeSha256Hex,
  decryptBackupBuffer,
  encryptBackupBuffer,
  hasEncryptionKey,
  isEncryptedEnvelope,
} from "./backupArchive.js";
import { getSuperAdminPolicySummary, recordBackupAudit } from "./backupAuth.js";
import {
  analyzeRestorePlan,
  applyRestorePlan,
  exportCollectionsToArchive,
  parseUploadedBackupArchive,
} from "./backupEngine.js";
import { buildBackupTimestamp, sanitizeFilename } from "./backupEjson.js";
import {
  APP_COLLECTION_NAMES,
  APP_COLLECTIONS,
  getRequiredConfirmationPhrase,
  isAllowedCollectionName,
  validateCollectionList,
} from "./backupRegistry.js";
import { connectDB, invalidateServerCache } from "./connectDB.js";
import { AppError } from "./errors.js";
import BackupAuditLog from "../models/BackupAuditLog.js";
import BackupChunk from "../models/BackupChunk.js";
import BackupConfig from "../models/BackupConfig.js";
import BackupJob from "../models/BackupJob.js";

const execFileAsync = promisify(execFile);

const CHUNK_SIZE_BYTES = 3 * 1024 * 1024; // 3 MB per MongoDB BackupChunk doc (<16MB BSON limit)
const STALE_LOCK_MS = 15 * 60 * 1000;
const ACTIVE_LOCK_KEY = "active_backup_operation";

let cachedNativeTools = null;

function getEjsonCodec() {
  return mongoose?.mongo?.BSON?.EJSON || null;
}

function getBlobToken() {
  return String(process.env.BLOB_READ_WRITE_TOKEN || "").trim();
}

export async function detectNativeMongoTools() {
  if (cachedNativeTools && Date.now() - cachedNativeTools.checkedAt < 300_000) {
    return cachedNativeTools.value;
  }
  const checkBin = async (bin) => {
    try {
      const { stdout } = await execFileAsync(bin, ["--version"], {
        timeout: 4000,
        windowsHide: true,
      });
      return { available: true, version: String(stdout || "").split("\n")[0].trim() };
    } catch {
      return { available: false, version: "" };
    }
  };
  const [mongodump, mongorestore] = await Promise.all([
    checkBin("mongodump"),
    checkBin("mongorestore"),
  ]);
  const value = {
    mongodumpAvailable: mongodump.available,
    mongodumpVersion: mongodump.version,
    mongorestoreAvailable: mongorestore.available,
    mongorestoreVersion: mongorestore.version,
    nativeBsonSupported: mongodump.available && mongorestore.available,
  };
  cachedNativeTools = { checkedAt: Date.now(), value };
  return value;
}

export async function getOrCreateBackupConfig() {
  await connectDB();
  let cfg = await BackupConfig.findOne({ key: "default" }).lean();
  if (!cfg) {
    cfg = await BackupConfig.findOneAndUpdate(
      { key: "default" },
      { $setOnInsert: { key: "default" } },
      { upsert: true, new: true, lean: true }
    );
  }
  return {
    dailyFullEnabled: Boolean(cfg.dailyFullEnabled),
    dailyFullHourUtc: Number(cfg.dailyFullHourUtc ?? 2),
    periodicCollectionsEnabled: Boolean(cfg.periodicCollectionsEnabled),
    periodicCollections: Array.isArray(cfg.periodicCollections) ? cfg.periodicCollections : [],
    periodicIntervalHours: Number(cfg.periodicIntervalHours ?? 12),
    retentionDays: Number(cfg.retentionDays ?? 7),
    maxStoredBackups: Number(cfg.maxStoredBackups ?? 20),
    preferNativeBson: cfg.preferNativeBson !== false,
    storagePreference: cfg.storagePreference || "auto",
    lastDailyRunAt: cfg.lastDailyRunAt ? new Date(cfg.lastDailyRunAt).toISOString() : null,
    lastPeriodicRunAt: cfg.lastPeriodicRunAt ? new Date(cfg.lastPeriodicRunAt).toISOString() : null,
    updatedBy: cfg.updatedBy || "",
    updatedAt: cfg.updatedAt ? new Date(cfg.updatedAt).toISOString() : null,
  };
}

export async function updateBackupConfig(body = {}, actor = {}) {
  await connectDB();
  const patch = { updatedBy: actor.email || actor.uid || "" };
  if (typeof body.dailyFullEnabled === "boolean") {
    patch.dailyFullEnabled = body.dailyFullEnabled;
  }
  if (body.dailyFullHourUtc !== undefined) {
    const hour = Math.round(Number(body.dailyFullHourUtc));
    if (!Number.isFinite(hour) || hour < 0 || hour > 23) {
      throw new AppError(400, "INVALID_HOUR", "Daily backup UTC hour must be between 0 and 23.");
    }
    patch.dailyFullHourUtc = hour;
  }
  if (typeof body.periodicCollectionsEnabled === "boolean") {
    patch.periodicCollectionsEnabled = body.periodicCollectionsEnabled;
  }
  if (Array.isArray(body.periodicCollections)) {
    const valid = validateCollectionList(body.periodicCollections, { allowEmpty: true });
    if (!valid.ok) throw new AppError(400, "INVALID_COLLECTIONS", valid.message);
    patch.periodicCollections = valid.collections;
  }
  if (body.periodicIntervalHours !== undefined) {
    const interval = Math.round(Number(body.periodicIntervalHours));
    if (!Number.isFinite(interval) || interval < 1 || interval > 168) {
      throw new AppError(400, "INVALID_INTERVAL", "Periodic interval must be 1 to 168 hours.");
    }
    patch.periodicIntervalHours = interval;
  }
  if (body.retentionDays !== undefined) {
    const days = Math.round(Number(body.retentionDays));
    if (!Number.isFinite(days) || days < 1 || days > 365) {
      throw new AppError(400, "INVALID_RETENTION", "Retention days must be between 1 and 365.");
    }
    patch.retentionDays = days;
  }
  if (body.maxStoredBackups !== undefined) {
    const max = Math.round(Number(body.maxStoredBackups));
    if (!Number.isFinite(max) || max < 2 || max > 200) {
      throw new AppError(400, "INVALID_MAX_BACKUPS", "Max stored backups must be 2 to 200.");
    }
    patch.maxStoredBackups = max;
  }
  if (typeof body.preferNativeBson === "boolean") {
    patch.preferNativeBson = body.preferNativeBson;
  }
  if (["auto", "vercel_blob", "mongodb_chunks"].includes(body.storagePreference)) {
    patch.storagePreference = body.storagePreference;
  }

  await BackupConfig.findOneAndUpdate(
    { key: "default" },
    { $set: patch, $setOnInsert: { key: "default" } },
    { upsert: true }
  );

  await recordBackupAudit({
    action: "schedule_updated",
    actorUid: actor.uid,
    actorEmail: actor.email,
    ip: actor.ip,
    targetCollections: patch.periodicCollections || [],
    summary: `Updated automatic backup schedule (daily=${patch.dailyFullEnabled ?? "unchanged"}, retention=${patch.retentionDays ?? "unchanged"}d).`,
  });

  return getOrCreateBackupConfig();
}

export async function discoverCollectionsWithStats() {
  await connectDB();
  const db = mongoose.connection.db;
  const listed = await db.listCollections({}, { nameOnly: true }).toArray();
  const discoveredNames = new Set(listed.map((r) => String(r?.name || "")));

  const results = [];
  for (const def of APP_COLLECTIONS) {
    const exists = discoveredNames.has(def.name);
    let documentCount = 0;
    let storageSizeBytes = null;
    let indexCount = 0;
    if (exists) {
      const col = db.collection(def.name);
      try {
        documentCount = await col.countDocuments({});
      } catch {
        documentCount = 0;
      }
      try {
        const stats = await db.command({ collStats: def.name });
        storageSizeBytes = Number(stats?.storageSize ?? stats?.size ?? 0) || 0;
        indexCount = Number(stats?.nindexes ?? 0) || 0;
      } catch {
        try {
          const idx = await col.indexes();
          indexCount = idx.length;
        } catch {
          indexCount = 0;
        }
      }
    }
    results.push({
      name: def.name,
      model: def.model,
      label: def.label,
      group: def.group,
      sensitive: def.sensitive,
      dependsOn: def.dependsOn,
      exists,
      documentCount,
      storageSizeBytes,
      indexCount,
    });
  }
  return results;
}

function serializeJob(doc) {
  if (!doc) return null;
  return {
    id: String(doc._id),
    fileName: doc.fileName,
    backupType: doc.backupType,
    format: doc.format,
    status: doc.status,
    trigger: doc.trigger,
    collections: doc.collections || [],
    documentCount: Number(doc.documentCount || 0),
    fileSizeBytes: Number(doc.fileSizeBytes || 0),
    sha256: doc.sha256 || "",
    encrypted: Boolean(doc.encrypted),
    encryptionAlg: doc.encryptionAlg || "",
    storageBackend: doc.storageBackend || "none",
    hasStoredFile:
      doc.status === "completed" &&
      (doc.storageBackend === "vercel_blob" || doc.storageBackend === "mongodb_chunks"),
    chunkCount: Number(doc.chunkCount || 0),
    notes: doc.notes || "",
    errorMessage: doc.errorMessage || "",
    createdByEmail: doc.createdByEmail || "",
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
    startedAt: doc.startedAt ? new Date(doc.startedAt).toISOString() : null,
    completedAt: doc.completedAt ? new Date(doc.completedAt).toISOString() : null,
    expiresAt: doc.expiresAt ? new Date(doc.expiresAt).toISOString() : null,
  };
}

export async function getBackupDashboardData(actor = {}) {
  await connectDB();
  const [collections, jobs, auditLogs, schedule, nativeTools] = await Promise.all([
    discoverCollectionsWithStats(),
    BackupJob.find({}).sort({ createdAt: -1 }).limit(40).lean(),
    BackupAuditLog.find({}).sort({ createdAt: -1 }).limit(40).lean(),
    getOrCreateBackupConfig(),
    detectNativeMongoTools(),
  ]);

  const blobConfigured = Boolean(getBlobToken());
  const encryptionConfigured = hasEncryptionKey();
  const superAdminPolicy = getSuperAdminPolicySummary();

  return {
    capabilities: {
      ...nativeTools,
      blobConfigured,
      encryptionConfigured,
      preferredFormat: nativeTools.nativeBsonSupported ? "bson_archive_gz" : "zip_extended_json_v2",
      databaseName: mongoose.connection?.name || "",
      superAdminPolicy,
      currentActor: {
        email: actor.email || "",
        authSource: actor.authSource || "admin",
        isSuperAdmin: Boolean(actor.isSuperAdmin),
      },
    },
    collections,
    jobs: jobs.map(serializeJob),
    auditLogs: auditLogs.map((l) => ({
      id: String(l._id),
      action: l.action,
      status: l.status,
      actorEmail: l.actorEmail || l.actorUid || "",
      ip: l.ip || "",
      restoreMode: l.restoreMode || "",
      targetCollections: l.targetCollections || [],
      summary: l.summary || "",
      createdAt: l.createdAt ? new Date(l.createdAt).toISOString() : null,
    })),
    schedule,
  };
}

async function acquireBackupLock(jobPayload) {
  await connectDB();
  // Release stale locks left by crashed serverless invocations
  const staleCutoff = new Date(Date.now() - STALE_LOCK_MS);
  await BackupJob.updateMany(
    { lockKey: ACTIVE_LOCK_KEY, updatedAt: { $lt: staleCutoff } },
    {
      $set: { status: "failed", errorMessage: "Backup lock expired after timeout." },
      $unset: { lockKey: 1 },
    }
  );

  try {
    const job = await BackupJob.create({
      ...jobPayload,
      status: "running",
      startedAt: new Date(),
      lockKey: ACTIVE_LOCK_KEY,
    });
    return job;
  } catch (err) {
    if (err?.code === 11000) {
      throw new AppError(
        409,
        "BACKUP_IN_PROGRESS",
        "Another backup or restore job is currently running. Please wait for it to finish."
      );
    }
    throw err;
  }
}

async function releaseJob(jobId, updateFields) {
  await BackupJob.updateOne(
    { _id: jobId },
    {
      $set: updateFields,
      $unset: { lockKey: 1 },
    }
  );
}

async function runNativeMongodumpBuffer() {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    throw new AppError(500, "DB_MISSING", "MONGODB_URI is not defined.");
  }
  // Never pass URI via shell; use execFile directly with bounded buffer.
  const { stdout } = await execFileAsync(
    "mongodump",
    [`--uri=${uri}`, "--archive", "--gzip", "--excludeCollection=backupchunks", "--excludeCollection=backupjobs", "--excludeCollection=backupauditlogs", "--excludeCollection=backupconfigs"],
    {
      encoding: "buffer",
      maxBuffer: 64 * 1024 * 1024,
      timeout: 55_000,
      windowsHide: true,
    }
  );
  if (!Buffer.isBuffer(stdout) || stdout.length === 0) {
    throw new Error("mongodump returned an empty archive.");
  }
  return stdout;
}

async function persistBufferToServer({ job, plainBuffer, contentType, preference = "auto" }) {
  const blobToken = getBlobToken();
  const encryptionConfigured = hasEncryptionKey();
  const useBlob =
    (preference === "vercel_blob" && blobToken) ||
    (preference === "auto" && blobToken && encryptionConfigured);

  // Never upload unencrypted database dumps to Vercel Blob.
  if (useBlob && !encryptionConfigured) {
    throw new AppError(
      400,
      "ENCRYPTION_KEY_REQUIRED",
      "BACKUP_ENCRYPTION_KEY must be set before storing backups on Vercel Blob."
    );
  }

  const storedBuffer = encryptionConfigured ? encryptBackupBuffer(plainBuffer) : plainBuffer;
  const encrypted = encryptionConfigured;
  const encryptionAlg = encryptionConfigured ? "AES-256-GCM" : "";

  if (useBlob) {
    const pathname = `backups/${job._id}/${sanitizeFilename(job.fileName)}${encrypted ? ".enc" : ""}`;
    const uploaded = await put(pathname, storedBuffer, {
      access: "public",
      addRandomSuffix: true,
      token: blobToken,
      contentType: encrypted ? "application/octet-stream" : contentType,
    });
    return {
      storageBackend: "vercel_blob",
      storageRef: uploaded.url,
      chunkCount: 0,
      encrypted,
      encryptionAlg,
      storedBytes: storedBuffer.length,
    };
  }

  // Fallback: encrypted chunk storage in MongoDB Atlas (never relies on ephemeral /tmp disk).
  let index = 0;
  for (let offset = 0; offset < storedBuffer.length; offset += CHUNK_SIZE_BYTES) {
    const slice = storedBuffer.subarray(offset, offset + CHUNK_SIZE_BYTES);
    await BackupChunk.create({
      jobId: job._id,
      index,
      sizeBytes: slice.length,
      data: slice,
    });
    index += 1;
  }

  return {
    storageBackend: "mongodb_chunks",
    storageRef: `chunks:${job._id}`,
    chunkCount: index,
    encrypted,
    encryptionAlg,
    storedBytes: storedBuffer.length,
  };
}

export async function createBackupJob({
  mode = "full",
  collections = [],
  format = "auto",
  trigger = "manual",
  storeOnServer = true,
  notes = "",
  actor = {},
  retentionDays = null,
}) {
  await connectDB();
  const db = mongoose.connection.db;
  const config = await getOrCreateBackupConfig();
  const tools = await detectNativeMongoTools();
  const effectiveRetention = Math.max(1, Math.min(365, Number(retentionDays ?? config.retentionDays ?? 7)));

  let targetCollections = APP_COLLECTION_NAMES;
  let backupType = trigger === "scheduled" ? "scheduled_full" : "full_ejson";

  if (mode === "single") {
    const valid = validateCollectionList(collections);
    if (!valid.ok || valid.collections.length !== 1) {
      throw new AppError(400, "INVALID_COLLECTIONS", "Select exactly one allowed collection.");
    }
    targetCollections = valid.collections;
    backupType = "single_collection";
  } else if (mode === "multi" || mode === "emergency") {
    const valid = validateCollectionList(collections);
    if (!valid.ok) throw new AppError(400, "INVALID_COLLECTIONS", valid.message);
    targetCollections = valid.collections;
    backupType =
      mode === "emergency"
        ? "emergency_pre_restore"
        : trigger === "scheduled"
          ? "scheduled_collections"
          : "multi_collection_zip";
  }

  const wantsNativeBson =
    (mode === "full" && format === "bson_archive_gz") ||
    (mode === "full" && format === "auto" && config.preferNativeBson && tools.nativeBsonSupported);

  if (format === "bson_archive_gz" && !tools.nativeBsonSupported) {
    throw new AppError(
      400,
      "MONGODUMP_UNAVAILABLE",
      "mongodump/mongorestore are not installed in this deployment runtime. Use Extended JSON v2 backup or run scripts/backup-mongodb.mjs externally."
    );
  }

  const ts = buildBackupTimestamp();
  const placeholderName = wantsNativeBson
    ? sanitizeFilename(`bornoza_full_bson_${ts}.archive.gz`)
    : sanitizeFilename(`bornoza_${backupType}_${ts}.${backupType === "single_collection" ? "json" : "zip"}`);

  const job = await acquireBackupLock({
    fileName: placeholderName,
    backupType,
    format: wantsNativeBson
      ? "bson_archive_gz"
      : backupType === "single_collection"
        ? "extended_json_v2"
        : "zip_extended_json_v2",
    trigger,
    collections: targetCollections,
    notes: String(notes || "").slice(0, 400),
    createdByUid: actor.uid || "",
    createdByEmail: actor.email || "",
    expiresAt:
      mode === "emergency"
        ? new Date(Date.now() + 30 * 86_400_000)
        : new Date(Date.now() + effectiveRetention * 86_400_000),
  });

  try {
    let exported;
    if (wantsNativeBson) {
      const buf = await runNativeMongodumpBuffer();
      exported = {
        fileName: placeholderName,
        format: "bson_archive_gz",
        contentType: "application/gzip",
        buffer: buf,
        sha256: computeSha256Hex(buf),
        documentCount: 0,
        collections: targetCollections,
        manifest: {
          schemaVersion: "bornoza.backup.v1",
          format: "bson_archive_gz",
          source: "mongodump",
          createdAt: new Date().toISOString(),
        },
      };
    } else {
      exported = await exportCollectionsToArchive({
        db,
        collections: targetCollections,
        backupType,
        databaseName: mongoose.connection?.name || "",
        ejsonCodec: getEjsonCodec(),
      });
    }

    let storageMeta = {
      storageBackend: "direct_download",
      storageRef: "",
      chunkCount: 0,
      encrypted: false,
      encryptionAlg: "",
      storedBytes: exported.buffer.length,
    };

    if (storeOnServer) {
      storageMeta = await persistBufferToServer({
        job,
        plainBuffer: exported.buffer,
        contentType: exported.contentType,
        preference: config.storagePreference,
      });
    }

    await releaseJob(job._id, {
      fileName: exported.fileName,
      format: exported.format,
      status: "completed",
      collections: exported.collections,
      documentCount: exported.documentCount,
      fileSizeBytes: exported.buffer.length,
      sha256: exported.sha256,
      encrypted: storageMeta.encrypted,
      encryptionAlg: storageMeta.encryptionAlg,
      storageBackend: storageMeta.storageBackend,
      storageRef: storageMeta.storageRef,
      chunkCount: storageMeta.chunkCount,
      manifest: exported.manifest,
      completedAt: new Date(),
    });

    await recordBackupAudit({
      action: mode === "emergency" ? "emergency_backup_created" : "backup_created",
      status: "ok",
      actorUid: actor.uid,
      actorEmail: actor.email,
      ip: actor.ip,
      backupJobId: String(job._id),
      targetCollections: exported.collections,
      summary: `Created ${backupType} (${exported.format}): ${exported.collections.length} collection(s), ${exported.documentCount} docs, ${exported.buffer.length} bytes.`,
    });

    const refreshed = await BackupJob.findById(job._id).lean();
    return {
      job: serializeJob(refreshed),
      buffer: exported.buffer,
      contentType: exported.contentType,
    };
  } catch (err) {
    await releaseJob(job._id, {
      status: "failed",
      errorMessage: String(err?.message || "Backup failed.").slice(0, 600),
      completedAt: new Date(),
    });
    await recordBackupAudit({
      action: "backup_created",
      status: "error",
      actorUid: actor.uid,
      actorEmail: actor.email,
      ip: actor.ip,
      backupJobId: String(job._id),
      targetCollections,
      summary: `Backup failed: ${String(err?.message || "Unknown error").slice(0, 200)}`,
    });
    throw err;
  }
}

export async function readStoredBackupBuffer(jobId) {
  await connectDB();
  if (!mongoose.Types.ObjectId.isValid(String(jobId || ""))) {
    throw new AppError(400, "INVALID_ID", "Invalid backup job ID.");
  }
  const job = await BackupJob.findById(jobId).lean();
  if (!job) throw new AppError(404, "NOT_FOUND", "Backup job not found.");
  if (job.status !== "completed") {
    throw new AppError(400, "BACKUP_NOT_READY", "This backup is not in completed status.");
  }

  let storedBuffer;
  if (job.storageBackend === "vercel_blob") {
    if (!job.storageRef || !/^https:\/\/.+\.blob\.vercel-storage\.com\//i.test(job.storageRef)) {
      throw new AppError(400, "INVALID_STORAGE_REF", "Stored blob URL is invalid.");
    }
    const res = await fetch(job.storageRef);
    if (!res.ok) {
      throw new AppError(502, "BLOB_FETCH_FAILED", `Failed to fetch stored backup (${res.status}).`);
    }
    storedBuffer = Buffer.from(await res.arrayBuffer());
  } else if (job.storageBackend === "mongodb_chunks") {
    const chunks = await BackupChunk.find({ jobId: job._id }).sort({ index: 1 }).lean();
    if (!chunks.length) {
      throw new AppError(404, "CHUNKS_MISSING", "Stored backup chunks are missing.");
    }
    storedBuffer = Buffer.concat(
      chunks.map((c) => (Buffer.isBuffer(c.data) ? c.data : Buffer.from(c.data?.buffer || c.data)))
    );
  } else {
    throw new AppError(
      400,
      "NOT_STORED_ON_SERVER",
      "This backup was direct-downloaded only and is not stored on the server."
    );
  }

  const plainBuffer =
    job.encrypted || isEncryptedEnvelope(storedBuffer)
      ? decryptBackupBuffer(storedBuffer)
      : storedBuffer;

  if (job.sha256) {
    const actualSha = computeSha256Hex(plainBuffer);
    if (actualSha !== job.sha256) {
      throw new AppError(
        500,
        "CHECKSUM_MISMATCH",
        "Backup integrity verification (SHA-256) failed."
      );
    }
  }

  const contentType =
    job.format === "bson_archive_gz"
      ? "application/gzip"
      : job.format === "zip_extended_json_v2"
        ? "application/zip"
        : "application/json; charset=utf-8";

  return { job, buffer: plainBuffer, contentType };
}

export async function deleteStoredBackup(jobId, actor = {}) {
  await connectDB();
  if (!mongoose.Types.ObjectId.isValid(String(jobId || ""))) {
    throw new AppError(400, "INVALID_ID", "Invalid backup job ID.");
  }
  const job = await BackupJob.findById(jobId).lean();
  if (!job) throw new AppError(404, "NOT_FOUND", "Backup job not found.");
  if (job.status === "running") {
    throw new AppError(409, "JOB_RUNNING", "Cannot delete a backup job while it is running.");
  }

  if (job.storageBackend === "vercel_blob" && job.storageRef) {
    const token = getBlobToken();
    if (token) {
      await del([job.storageRef], { token }).catch((err) => {
        console.warn("Vercel Blob backup delete skipped:", err?.message || err);
      });
    }
  }
  if (job.storageBackend === "mongodb_chunks") {
    await BackupChunk.deleteMany({ jobId: job._id });
  }
  await BackupJob.deleteOne({ _id: job._id });

  await recordBackupAudit({
    action: "backup_deleted",
    actorUid: actor.uid,
    actorEmail: actor.email,
    ip: actor.ip,
    backupJobId: String(job._id),
    targetCollections: job.collections || [],
    summary: `Deleted backup "${job.fileName}" (${job.backupType}).`,
  });

  return { deletedId: String(job._id), fileName: job.fileName };
}

async function resolveRestoreInput({ backupJobId, uploadedBuffer, fileName }) {
  if (backupJobId) {
    const { job, buffer } = await readStoredBackupBuffer(backupJobId);
    return {
      sourceLabel: job.fileName,
      backupJobId: String(job._id),
      buffer,
      fileName: job.fileName,
    };
  }
  if (Buffer.isBuffer(uploadedBuffer) && uploadedBuffer.length > 0) {
    return {
      sourceLabel: fileName || "uploaded-backup",
      backupJobId: "",
      buffer: uploadedBuffer,
      fileName: fileName || "uploaded-backup",
    };
  }
  throw new AppError(400, "BACKUP_REQUIRED", "Upload a backup file or choose a stored backup.");
}

export async function previewRestore({
  backupJobId = "",
  uploadedBuffer = null,
  fileName = "",
  mode = "merge",
  selectedCollections = [],
  actor = {},
}) {
  await connectDB();
  const input = await resolveRestoreInput({ backupJobId, uploadedBuffer, fileName });
  const parsed = parseUploadedBackupArchive({
    buffer: input.buffer,
    fileName: input.fileName,
    ejsonCodec: getEjsonCodec(),
  });
  const plan = await analyzeRestorePlan({
    db: mongoose.connection.db,
    parsedBackup: parsed,
    mode,
    selectedCollections,
  });

  await recordBackupAudit({
    action: "restore_previewed",
    actorUid: actor.uid,
    actorEmail: actor.email,
    ip: actor.ip,
    backupJobId: input.backupJobId,
    restoreMode: mode,
    targetCollections: plan.restoreOrder,
    summary: `Previewed ${mode} restore from "${input.sourceLabel}" (${plan.totals.backupDocs} backup docs, ${plan.totals.conflictsWithExisting} conflicts).`,
  });

  return plan;
}

export async function executeRestore({
  backupJobId = "",
  uploadedBuffer = null,
  fileName = "",
  mode = "merge",
  selectedCollections = [],
  confirmed = false,
  confirmText = "",
  actor = {},
}) {
  await connectDB();
  const requiredPhrase = getRequiredConfirmationPhrase(mode);
  if (confirmed !== true || String(confirmText || "").trim().toUpperCase() !== requiredPhrase) {
    throw new AppError(
      400,
      "CONFIRMATION_REQUIRED",
      `Type "${requiredPhrase}" and confirm before executing a ${mode} restore.`
    );
  }

  const input = await resolveRestoreInput({ backupJobId, uploadedBuffer, fileName });
  const parsed = parseUploadedBackupArchive({
    buffer: input.buffer,
    fileName: input.fileName,
    ejsonCodec: getEjsonCodec(),
  });
  const preview = await analyzeRestorePlan({
    db: mongoose.connection.db,
    parsedBackup: parsed,
    mode,
    selectedCollections,
  });

  if (!preview.canExecuteInWebRuntime) {
    throw new AppError(
      400,
      "NATIVE_RESTORE_REQUIRED",
      "Native BSON .archive.gz restoration requires mongorestore. Run scripts/backup-mongodb.mjs on a secure worker or PC."
    );
  }

  let emergencyBackup = null;
  if (preview.destructive) {
    const emergencyResult = await createBackupJob({
      mode: "emergency",
      collections: preview.restoreOrder,
      trigger: "emergency",
      storeOnServer: true,
      notes: `Emergency backup before ${mode} restore from ${input.sourceLabel}`,
      actor,
      retentionDays: 30,
    });
    emergencyBackup = emergencyResult.job;
  }

  await recordBackupAudit({
    action: "restore_started",
    actorUid: actor.uid,
    actorEmail: actor.email,
    ip: actor.ip,
    backupJobId: input.backupJobId,
    restoreMode: mode,
    targetCollections: preview.restoreOrder,
    summary: `Started ${mode} restore from "${input.sourceLabel}" across ${preview.restoreOrder.length} collection(s).`,
  });

  try {
    const outcome = await applyRestorePlan({
      db: mongoose.connection.db,
      parsedBackup: parsed,
      mode,
      selectedCollections,
    });

    invalidateServerCache();

    await recordBackupAudit({
      action: "restore_completed",
      status: outcome.verified ? "ok" : "warning",
      actorUid: actor.uid,
      actorEmail: actor.email,
      ip: actor.ip,
      backupJobId: input.backupJobId,
      restoreMode: mode,
      targetCollections: outcome.restoreOrder,
      summary: `Completed ${mode} restore: inserted ${outcome.totalInserted}, skipped ${outcome.totalSkipped}, verified=${outcome.verified}.`,
    });

    return {
      ...outcome,
      emergencyBackup,
    };
  } catch (err) {
    await recordBackupAudit({
      action: "restore_failed",
      status: "error",
      actorUid: actor.uid,
      actorEmail: actor.email,
      ip: actor.ip,
      backupJobId: input.backupJobId,
      restoreMode: mode,
      targetCollections: preview.restoreOrder,
      summary: `Restore failed (${mode}): ${String(err?.message || "Unknown error").slice(0, 220)}`,
    });
    throw err;
  }
}

export async function pruneExpiredBackups(config) {
  await connectDB();
  const now = new Date();
  const expired = await BackupJob.find({
    status: "completed",
    backupType: { $ne: "emergency_pre_restore" },
    expiresAt: { $lte: now },
  })
    .select("_id fileName")
    .lean();

  let prunedCount = 0;
  for (const job of expired) {
    try {
      await deleteStoredBackup(String(job._id), { uid: "cron-scheduler", email: "cron@system" });
      prunedCount += 1;
    } catch {
      // keep going
    }
  }

  // Enforce maxStoredBackups cap (oldest non-emergency first)
  const cap = Math.max(2, Number(config?.maxStoredBackups || 20));
  const stored = await BackupJob.find({
    status: "completed",
    storageBackend: { $in: ["vercel_blob", "mongodb_chunks"] },
    backupType: { $ne: "emergency_pre_restore" },
  })
    .sort({ createdAt: -1 })
    .select("_id")
    .lean();

  if (stored.length > cap) {
    for (const extra of stored.slice(cap)) {
      try {
        await deleteStoredBackup(String(extra._id), { uid: "cron-scheduler", email: "cron@system" });
        prunedCount += 1;
      } catch {
        // ignore
      }
    }
  }
  return prunedCount;
}

export async function runScheduledBackupCheck({ force = false, actor = {} } = {}) {
  await connectDB();
  const cfg = await getOrCreateBackupConfig();
  const now = new Date();
  const executed = [];

  const dailyDue =
    cfg.dailyFullEnabled &&
    (force ||
      (now.getUTCHours() === cfg.dailyFullHourUtc &&
        (!cfg.lastDailyRunAt ||
          now.getTime() - new Date(cfg.lastDailyRunAt).getTime() >= 20 * 3_600_000)));

  if (dailyDue) {
    const res = await createBackupJob({
      mode: "full",
      trigger: "scheduled",
      storeOnServer: true,
      notes: "Automated daily full backup",
      actor,
      retentionDays: cfg.retentionDays,
    });
    await BackupConfig.updateOne({ key: "default" }, { $set: { lastDailyRunAt: now } });
    executed.push({ type: "daily_full", job: res.job });
  }

  const periodicDue =
    cfg.periodicCollectionsEnabled &&
    cfg.periodicCollections.length > 0 &&
    (force ||
      !cfg.lastPeriodicRunAt ||
      now.getTime() - new Date(cfg.lastPeriodicRunAt).getTime() >=
        cfg.periodicIntervalHours * 3_600_000);

  if (periodicDue && !dailyDue) {
    const valid = cfg.periodicCollections.filter((c) => isAllowedCollectionName(c));
    if (valid.length > 0) {
      const res = await createBackupJob({
        mode: "multi",
        collections: valid,
        trigger: "scheduled",
        storeOnServer: true,
        notes: "Automated periodic collection backup",
        actor,
        retentionDays: cfg.retentionDays,
      });
      await BackupConfig.updateOne({ key: "default" }, { $set: { lastPeriodicRunAt: now } });
      executed.push({ type: "periodic_collections", job: res.job });
    }
  }

  const prunedCount = await pruneExpiredBackups(cfg);

  await recordBackupAudit({
    action: "cron_triggered",
    status: "ok",
    actorUid: actor.uid,
    actorEmail: actor.email,
    ip: actor.ip,
    summary: `Scheduled backup check ran: ${executed.length} job(s) created, ${prunedCount} expired backup(s) pruned.`,
  });

  return { executed, prunedCount, checkedAt: now.toISOString() };
}
