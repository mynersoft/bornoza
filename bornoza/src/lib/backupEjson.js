import { isAllowedCollectionName } from "./backupRegistry.js";

/**
 * Pure Extended JSON v2 helpers. When the real MongoDB/Mongoose `BSON.EJSON` codec is
 * passed in (or auto-loaded in the Node runtime), all native BSON types (ObjectId, Date,
 * Decimal128, Long, Int32, Double, Binary, RegExp, Timestamp, UUID) round-trip losslessly.
 * A faithful fallback codec is also included for pure unit tests without `node_modules`.
 */

const OBJECT_ID_RE = /^[0-9a-fA-F]{24}$/;

export function fallbackSerializeEjson(value) {
  if (value === null || value === undefined) return value;
  if (value instanceof Date) {
    return { $date: { $numberLong: String(value.getTime()) } };
  }
  if (value instanceof RegExp) {
    return { $regularExpression: { pattern: value.source, options: value.flags } };
  }
  if (Buffer.isBuffer(value) || value instanceof Uint8Array) {
    return { $binary: { base64: Buffer.from(value).toString("base64"), subType: "00" } };
  }
  if (typeof value === "bigint") {
    return { $numberLong: value.toString() };
  }
  if (typeof value === "object") {
    const bsonType = value._bsontype;
    if (bsonType === "ObjectId" || bsonType === "ObjectID") {
      return { $oid: String(value.toHexString ? value.toHexString() : value.toString()) };
    }
    if (bsonType === "Decimal128") {
      return { $numberDecimal: String(value.toString()) };
    }
    if (bsonType === "Long") {
      return { $numberLong: String(value.toString()) };
    }
    if (bsonType === "Int32") {
      return { $numberInt: String(value.valueOf()) };
    }
    if (bsonType === "Double") {
      return { $numberDouble: String(value.valueOf()) };
    }
    if (bsonType === "Binary") {
      const sub = typeof value.sub_type === "number" ? value.sub_type.toString(16).padStart(2, "0") : "00";
      const buf = Buffer.isBuffer(value.buffer) ? value.buffer : Buffer.from(value.buffer || []);
      return { $binary: { base64: buf.toString("base64"), subType: sub } };
    }
    if (Array.isArray(value)) {
      return value.map((item) => fallbackSerializeEjson(item));
    }
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) {
        out[k] = fallbackSerializeEjson(v);
      }
    }
    return out;
  }
  return value;
}

export function fallbackDeserializeEjson(value) {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map((item) => fallbackDeserializeEjson(item));
  }
  if (typeof value === "object") {
    const keys = Object.keys(value);
    if (keys.length === 1 && keys[0] === "$oid" && typeof value.$oid === "string") {
      if (!OBJECT_ID_RE.test(value.$oid)) {
        throw new Error(`Invalid ObjectId value in backup: ${value.$oid}`);
      }
      return { _bsontype: "ObjectId", value: value.$oid.toLowerCase(), toString: () => value.$oid.toLowerCase() };
    }
    if (keys.length === 1 && keys[0] === "$date") {
      if (typeof value.$date === "string") {
        const dt = new Date(value.$date);
        if (Number.isNaN(dt.getTime())) throw new Error(`Invalid Date in backup: ${value.$date}`);
        return dt;
      }
      if (value.$date && typeof value.$date === "object" && typeof value.$date.$numberLong === "string") {
        const dt = new Date(Number(value.$date.$numberLong));
        if (Number.isNaN(dt.getTime())) throw new Error("Invalid numeric Date in backup.");
        return dt;
      }
    }
    if (keys.length === 1 && keys[0] === "$numberDecimal") {
      return { _bsontype: "Decimal128", value: String(value.$numberDecimal), toString: () => String(value.$numberDecimal) };
    }
    if (keys.length === 1 && keys[0] === "$numberLong") {
      return { _bsontype: "Long", value: String(value.$numberLong), toString: () => String(value.$numberLong) };
    }
    if (keys.length === 1 && keys[0] === "$numberInt") {
      return Number(value.$numberInt);
    }
    if (keys.length === 1 && keys[0] === "$numberDouble") {
      const s = String(value.$numberDouble);
      if (s === "Infinity") return Infinity;
      if (s === "-Infinity") return -Infinity;
      if (s === "NaN") return NaN;
      return Number(s);
    }
    if (keys.length === 1 && keys[0] === "$binary" && value.$binary?.base64) {
      return Buffer.from(value.$binary.base64, "base64");
    }
    if (keys.length === 1 && keys[0] === "$regularExpression" && typeof value.$regularExpression?.pattern === "string") {
      return new RegExp(value.$regularExpression.pattern, String(value.$regularExpression.options || ""));
    }
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (k === "__proto__" || k === "constructor" || k === "prototype") {
        continue;
      }
      out[k] = fallbackDeserializeEjson(v);
    }
    return out;
  }
  return value;
}

export function serializeExtendedJson(payload, ejsonCodec = null, { pretty = false } = {}) {
  const space = pretty ? 2 : 0;
  if (ejsonCodec && typeof ejsonCodec.stringify === "function") {
    return ejsonCodec.stringify(payload, { relaxed: false }, space);
  }
  return JSON.stringify(fallbackSerializeEjson(payload), null, space);
}

export function parseExtendedJson(rawText, ejsonCodec = null) {
  const text = String(rawText || "");
  if (!text.trim()) {
    throw new Error("Backup JSON file is empty.");
  }
  if (ejsonCodec && typeof ejsonCodec.parse === "function") {
    return ejsonCodec.parse(text, { relaxed: false });
  }
  const parsed = JSON.parse(text);
  return fallbackDeserializeEjson(parsed);
}

/**
 * Produces a stable canonical string key for any MongoDB `_id` (ObjectId, string, number, etc.)
 * to accurately detect duplicates inside a file or against live MongoDB documents.
 */
export function extractIdKey(idValue) {
  if (idValue === undefined || idValue === null) return null;
  if (typeof idValue === "string") return `s:${idValue}`;
  if (typeof idValue === "number") return `n:${idValue}`;
  if (typeof idValue === "bigint") return `l:${idValue.toString()}`;
  if (typeof idValue === "object") {
    if (typeof idValue.$oid === "string") return `oid:${idValue.$oid.toLowerCase()}`;
    if (idValue._bsontype === "ObjectId" || idValue._bsontype === "ObjectID") {
      return `oid:${String(idValue.toHexString ? idValue.toHexString() : idValue.toString()).toLowerCase()}`;
    }
    if (typeof idValue.toHexString === "function") {
      return `oid:${idValue.toHexString().toLowerCase()}`;
    }
    if (typeof idValue.toString === "function" && idValue.toString !== Object.prototype.toString) {
      return `o:${idValue.toString()}`;
    }
    try {
      return `j:${JSON.stringify(idValue)}`;
    } catch {
      return null;
    }
  }
  return String(idValue);
}

/**
 * Detects duplicate `_id` entries inside an array of documents without mutating them.
 */
export function detectDuplicateIds(documents) {
  const seen = new Map();
  const duplicateKeys = [];
  const uniqueDocs = [];
  let missingIdCount = 0;

  for (let i = 0; i < documents.length; i += 1) {
    const doc = documents[i];
    if (!doc || typeof doc !== "object" || Array.isArray(doc)) {
      throw new Error(`Invalid document at index ${i}: expected a JSON object.`);
    }
    const key = extractIdKey(doc._id);
    if (!key) {
      missingIdCount += 1;
      uniqueDocs.push(doc);
      continue;
    }
    const count = seen.get(key) || 0;
    if (count > 0) {
      duplicateKeys.push(key);
    } else {
      uniqueDocs.push(doc);
    }
    seen.set(key, count + 1);
  }

  return {
    uniqueDocs,
    duplicateCount: duplicateKeys.length,
    duplicateKeys: duplicateKeys.slice(0, 50),
    missingIdCount,
  };
}

/**
 * Walks an Extended JSON payload (or parsed document array) to summarize preserved BSON types.
 */
export function inspectBsonTypes(sampleDocs) {
  const types = new Set();
  const list = Array.isArray(sampleDocs) ? sampleDocs.slice(0, 200) : [];

  function walk(val, depth = 0) {
    if (depth > 6 || val === null || val === undefined) return;
    if (val instanceof Date) {
      types.add("Date");
      return;
    }
    if (val instanceof RegExp) {
      types.add("RegExp");
      return;
    }
    if (Buffer.isBuffer(val)) {
      types.add("Binary");
      return;
    }
    if (Array.isArray(val)) {
      for (let i = 0; i < Math.min(val.length, 20); i += 1) walk(val[i], depth + 1);
      return;
    }
    if (typeof val === "object") {
      if (val._bsontype) {
        types.add(String(val._bsontype));
        return;
      }
      if ("$oid" in val) {
        types.add("ObjectId");
        return;
      }
      if ("$date" in val) {
        types.add("Date");
        return;
      }
      if ("$numberDecimal" in val) {
        types.add("Decimal128");
        return;
      }
      if ("$numberLong" in val) {
        types.add("Long");
        return;
      }
      if ("$binary" in val) {
        types.add("Binary");
        return;
      }
      for (const v of Object.values(val)) walk(v, depth + 1);
    }
  }

  for (const doc of list) walk(doc, 0);
  return Array.from(types).sort();
}

export function buildBackupManifest({
  backupType,
  format,
  collections,
  databaseName = "",
  source = "mongodb_driver_ejson_v2",
  appVersion = "1.0.0",
  createdAt = new Date().toISOString(),
}) {
  const safeCollections = (Array.isArray(collections) ? collections : []).map((col) => ({
    name: String(col.name || ""),
    documentCount: Math.max(0, Number(col.documentCount || 0)),
    indexCount: Math.max(0, Number(col.indexCount || 0)),
    file: col.file ? String(col.file) : `${col.name}.json`,
    sha256: col.sha256 ? String(col.sha256) : "",
    bsonTypes: Array.isArray(col.bsonTypes) ? col.bsonTypes : [],
  }));

  const totalDocuments = safeCollections.reduce((sum, c) => sum + c.documentCount, 0);
  return {
    schemaVersion: "bornoza.backup.v1",
    format,
    backupType,
    source,
    appVersion,
    databaseName: String(databaseName || ""),
    createdAt,
    totalCollections: safeCollections.length,
    totalDocuments,
    collections: safeCollections,
  };
}

export function validateManifest(manifest) {
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
    throw new Error("Backup manifest is missing or malformed.");
  }
  if (manifest.schemaVersion !== "bornoza.backup.v1") {
    throw new Error(`Unsupported backup manifest version: ${String(manifest.schemaVersion || "unknown")}`);
  }
  if (!Array.isArray(manifest.collections) || manifest.collections.length === 0) {
    throw new Error("Backup manifest lists zero collections.");
  }
  for (const entry of manifest.collections) {
    if (!entry || !isAllowedCollectionName(entry.name)) {
      throw new Error(`Backup manifest references disallowed collection: ${String(entry?.name || "empty")}`);
    }
  }
  return manifest;
}

/**
 * Validates a single-collection Extended JSON payload exported by Bornoza.
 */
export function validateCollectionBackupPayload(payload, expectedCollectionName = null) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error("Collection backup payload must be a JSON object.");
  }
  const colName = String(payload.collection || "").trim();
  if (!isAllowedCollectionName(colName)) {
    throw new Error(`Disallowed or invalid collection name in backup: "${colName || "empty"}"`);
  }
  if (expectedCollectionName && colName !== expectedCollectionName) {
    throw new Error(`Backup collection mismatch: expected "${expectedCollectionName}", got "${colName}".`);
  }
  if (!Array.isArray(payload.documents)) {
    throw new Error(`Collection "${colName}" backup is missing the documents array.`);
  }
  const indexes = Array.isArray(payload.indexes) ? payload.indexes : [];
  return {
    collection: colName,
    schemaVersion: payload.schemaVersion || "bornoza.collection.v1",
    exportedAt: payload.exportedAt || null,
    documentCount: payload.documents.length,
    documents: payload.documents,
    indexes,
    metadata: payload.metadata && typeof payload.metadata === "object" ? payload.metadata : {},
  };
}

export function sanitizeFilename(raw, fallback = "bornoza-backup.json") {
  const clean = String(raw || "")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/_{2,}/g, "_")
    .slice(0, 140);
  return clean || fallback;
}

export function buildBackupTimestamp(date = new Date()) {
  return date.toISOString().replace(/[:.]/g, "-").replace("T", "_").slice(0, 19);
}

/**
 * Filters MongoDB index definitions to safe recreatable specs (skips immutable `_id_` index).
 */
export function normalizeIndexSpecsForRestore(rawIndexes) {
  if (!Array.isArray(rawIndexes)) return [];
  const specs = [];
  for (const idx of rawIndexes) {
    if (!idx || typeof idx !== "object") continue;
    if (idx.name === "_id_") continue;
    if (!idx.key || typeof idx.key !== "object" || Array.isArray(idx.key)) continue;
    if (Object.keys(idx.key).length === 0) continue;

    const spec = { key: idx.key };
    if (typeof idx.name === "string" && idx.name.trim()) spec.name = idx.name.trim().slice(0, 120);
    if (idx.unique === true) spec.unique = true;
    if (idx.sparse === true) spec.sparse = true;
    if (typeof idx.expireAfterSeconds === "number" && idx.expireAfterSeconds >= 0) {
      spec.expireAfterSeconds = idx.expireAfterSeconds;
    }
    if (idx.partialFilterExpression && typeof idx.partialFilterExpression === "object") {
      spec.partialFilterExpression = idx.partialFilterExpression;
    }
    if (idx.collation && typeof idx.collation === "object") {
      spec.collation = idx.collation;
    }
    if (idx.weights && typeof idx.weights === "object") {
      spec.weights = idx.weights;
    }
    if (typeof idx.default_language === "string") {
      spec.default_language = idx.default_language;
    }
    specs.push(spec);
  }
  return specs;
}
