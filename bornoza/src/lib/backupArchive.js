import crypto from "node:crypto";
import zlib from "node:zlib";

export const DEFAULT_ARCHIVE_LIMITS = Object.freeze({
  maxEntries: 64,
  maxEntryBytes: 64 * 1024 * 1024, // 64 MB uncompressed per entry
  maxTotalBytes: 128 * 1024 * 1024, // 128 MB total uncompressed
  maxCompressionRatio: 100, // Blocks classic ZIP bombs
  maxArchiveBytes: 48 * 1024 * 1024, // 48 MB compressed upload
});

const ENC_MAGIC = Buffer.from("BZB1", "ascii");
const ENC_SALT_LEN = 16;
const ENC_IV_LEN = 12;
const ENC_TAG_LEN = 16;
const ENC_HEADER_LEN = ENC_MAGIC.length + ENC_SALT_LEN + ENC_IV_LEN + ENC_TAG_LEN;

// Precomputed CRC32 lookup table (IEEE 802.3) used if zlib.crc32 is unavailable.
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i += 1) {
  let c = i;
  for (let j = 0; j < 8; j += 1) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[i] = c >>> 0;
}

export function computeCrc32(buf) {
  if (typeof zlib.crc32 === "function") {
    return zlib.crc32(buf) >>> 0;
  }
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function computeSha256Hex(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

export function hasEncryptionKey() {
  return Boolean(String(process.env.BACKUP_ENCRYPTION_KEY || "").trim());
}

function deriveAesKey(rawSecret, salt) {
  const secret = String(rawSecret || "").trim();
  if (!secret) {
    throw new Error("BACKUP_ENCRYPTION_KEY is not configured on the server.");
  }
  if (/^[0-9a-f]{64}$/i.test(secret)) {
    // Mix per-file salt via HKDF/SHA-256 so each backup gets a unique subkey.
    return crypto.createHmac("sha256", Buffer.from(secret, "hex")).update(salt).digest();
  }
  return crypto.scryptSync(secret, salt, 32, { N: 16384, r: 8, p: 1 });
}

export function isEncryptedEnvelope(buffer) {
  return (
    Buffer.isBuffer(buffer) &&
    buffer.length > ENC_HEADER_LEN &&
    buffer.subarray(0, 4).equals(ENC_MAGIC)
  );
}

/**
 * Encrypts a Buffer using AES-256-GCM with a random salt + IV envelope ("BZB1").
 */
export function encryptBackupBuffer(plainBuffer, secretOverride) {
  const secret = secretOverride ?? process.env.BACKUP_ENCRYPTION_KEY;
  const salt = crypto.randomBytes(ENC_SALT_LEN);
  const iv = crypto.randomBytes(ENC_IV_LEN);
  const key = deriveAesKey(secret, salt);

  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plainBuffer), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return Buffer.concat([ENC_MAGIC, salt, iv, authTag, ciphertext]);
}

/**
 * Decrypts a "BZB1" AES-256-GCM envelope buffer and verifies authenticity tag.
 */
export function decryptBackupBuffer(encryptedBuffer, secretOverride) {
  if (!isEncryptedEnvelope(encryptedBuffer)) {
    throw new Error("Invalid encrypted backup envelope header.");
  }
  const secret = secretOverride ?? process.env.BACKUP_ENCRYPTION_KEY;
  let offset = ENC_MAGIC.length;
  const salt = encryptedBuffer.subarray(offset, offset + ENC_SALT_LEN);
  offset += ENC_SALT_LEN;
  const iv = encryptedBuffer.subarray(offset, offset + ENC_IV_LEN);
  offset += ENC_IV_LEN;
  const authTag = encryptedBuffer.subarray(offset, offset + ENC_TAG_LEN);
  offset += ENC_TAG_LEN;
  const ciphertext = encryptedBuffer.subarray(offset);

  const key = deriveAesKey(secret, salt);
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);

  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

function assertSafeZipEntryName(name) {
  const clean = String(name || "");
  if (!clean || clean.length > 160) {
    throw new Error("Archive contains an invalid entry filename.");
  }
  if (
    clean.includes("\0") ||
    clean.includes("\\") ||
    clean.startsWith("/") ||
    clean.includes("..") ||
    /^[a-zA-Z]:/.test(clean)
  ) {
    throw new Error(`Unsafe archive entry path blocked: ${clean}`);
  }
  if (!/^[a-zA-Z0-9._/-]+\.json$/i.test(clean)) {
    throw new Error(`Only safe .json files are permitted inside backup ZIP archives: ${clean}`);
  }
  return clean;
}

/**
 * Creates a standards-compliant DEFLATE ZIP archive in pure Node.js (zero dependencies).
 * @param {Array<{ name: string, data: Buffer | string }>} entries
 * @returns {Buffer}
 */
export function createZipArchive(entries) {
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new Error("Cannot create an empty ZIP archive.");
  }

  const localParts = [];
  const centralParts = [];
  let offset = 0;

  // Fixed DOS timestamp derived from current UTC date/time
  const now = new Date();
  const dosTime =
    ((now.getUTCHours() & 0x1f) << 11) |
    ((now.getUTCMinutes() & 0x3f) << 5) |
    ((Math.floor(now.getUTCSeconds() / 2)) & 0x1f);
  const dosDate =
    ((Math.max(0, now.getUTCFullYear() - 1980) & 0x7f) << 9) |
    (((now.getUTCMonth() + 1) & 0x0f) << 5) |
    (now.getUTCDate() & 0x1f);

  for (const entry of entries) {
    const safeName = assertSafeZipEntryName(entry.name);
    const nameBuf = Buffer.from(safeName, "utf8");
    const rawBuf = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(String(entry.data), "utf8");
    const crc = computeCrc32(rawBuf);
    const deflated = zlib.deflateRawSync(rawBuf, { level: 6 });

    // Local file header (30 bytes + name)
    const lfh = Buffer.alloc(30);
    lfh.writeUInt32LE(0x04034b50, 0); // signature
    lfh.writeUInt16LE(20, 4); // version needed (2.0)
    lfh.writeUInt16LE(0x0800, 6); // UTF-8 flag
    lfh.writeUInt16LE(8, 8); // compression method: DEFLATE
    lfh.writeUInt16LE(dosTime, 10);
    lfh.writeUInt16LE(dosDate, 12);
    lfh.writeUInt32LE(crc, 14);
    lfh.writeUInt32LE(deflated.length, 18);
    lfh.writeUInt32LE(rawBuf.length, 22);
    lfh.writeUInt16LE(nameBuf.length, 26);
    lfh.writeUInt16LE(0, 28); // extra len

    localParts.push(lfh, nameBuf, deflated);

    // Central directory header (46 bytes + name)
    const cdh = Buffer.alloc(46);
    cdh.writeUInt32LE(0x02014b50, 0); // signature
    cdh.writeUInt16LE(20, 4); // version made by
    cdh.writeUInt16LE(20, 6); // version needed
    cdh.writeUInt16LE(0x0800, 8); // UTF-8 flag
    cdh.writeUInt16LE(8, 10); // method DEFLATE
    cdh.writeUInt16LE(dosTime, 12);
    cdh.writeUInt16LE(dosDate, 14);
    cdh.writeUInt32LE(crc, 16);
    cdh.writeUInt32LE(deflated.length, 20);
    cdh.writeUInt32LE(rawBuf.length, 24);
    cdh.writeUInt16LE(nameBuf.length, 28);
    cdh.writeUInt16LE(0, 30); // extra len
    cdh.writeUInt16LE(0, 32); // comment len
    cdh.writeUInt16LE(0, 34); // disk start
    cdh.writeUInt16LE(0, 36); // internal attrs
    cdh.writeUInt32LE(0, 38); // external attrs
    cdh.writeUInt32LE(offset, 42); // relative offset of LFH

    centralParts.push(cdh, nameBuf);
    offset += lfh.length + nameBuf.length + deflated.length;
  }

  const centralSize = centralParts.reduce((sum, b) => sum + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, ...centralParts, eocd]);
}

export function isZipBuffer(buffer) {
  return (
    Buffer.isBuffer(buffer) &&
    buffer.length >= 22 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    (buffer[2] === 0x03 || buffer[2] === 0x05)
  );
}

export function isGzipBuffer(buffer) {
  return Buffer.isBuffer(buffer) && buffer.length >= 18 && buffer[0] === 0x1f && buffer[1] === 0x8b;
}

/**
 * Safely extracts a backup ZIP archive while enforcing strict ZIP bomb,
 * path-traversal, entry-type, and CRC32 integrity protections.
 * @returns {Array<{ name: string, data: Buffer }>}
 */
export function extractZipArchive(zipBuffer, limits = {}) {
  const cfg = { ...DEFAULT_ARCHIVE_LIMITS, ...limits };
  if (!Buffer.isBuffer(zipBuffer) || zipBuffer.length < 22) {
    throw new Error("Invalid or truncated ZIP archive.");
  }
  if (zipBuffer.length > cfg.maxArchiveBytes) {
    throw new Error(`Archive exceeds maximum allowed size (${Math.round(cfg.maxArchiveBytes / (1024 * 1024))} MB).`);
  }

  // Locate End of Central Directory (EOCD) record from tail (max 65KB comment).
  const minEocdOffset = Math.max(0, zipBuffer.length - 65557);
  let eocdOffset = -1;
  for (let i = zipBuffer.length - 22; i >= minEocdOffset; i -= 1) {
    if (zipBuffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error("Corrupted ZIP archive: End of Central Directory record missing.");
  }

  const diskNo = zipBuffer.readUInt16LE(eocdOffset + 4);
  const cdDiskNo = zipBuffer.readUInt16LE(eocdOffset + 6);
  if (diskNo !== 0 || cdDiskNo !== 0) {
    throw new Error("Multi-disk ZIP archives are not supported.");
  }

  const totalEntries = zipBuffer.readUInt16LE(eocdOffset + 10);
  const cdSize = zipBuffer.readUInt32LE(eocdOffset + 12);
  const cdOffset = zipBuffer.readUInt32LE(eocdOffset + 16);

  if (totalEntries === 0 || totalEntries > cfg.maxEntries) {
    throw new Error(`ZIP archive entry count (${totalEntries}) is outside allowed bounds (1-${cfg.maxEntries}).`);
  }
  if (cdOffset + cdSize > eocdOffset) {
    throw new Error("Corrupted ZIP archive: Central directory bounds invalid.");
  }

  const results = [];
  const seenNames = new Set();
  let ptr = cdOffset;
  let totalUncompressed = 0;

  for (let idx = 0; idx < totalEntries; idx += 1) {
    if (ptr + 46 > eocdOffset || zipBuffer.readUInt32LE(ptr) !== 0x02014b50) {
      throw new Error("Corrupted ZIP archive: Invalid central directory entry.");
    }

    const flags = zipBuffer.readUInt16LE(ptr + 8);
    if ((flags & 0x01) !== 0) {
      throw new Error("Password-protected ZIP entries are not supported. Upload unencrypted JSON/ZIP or use server-stored backups.");
    }

    const method = zipBuffer.readUInt16LE(ptr + 10);
    const expectedCrc = zipBuffer.readUInt32LE(ptr + 16);
    const compSize = zipBuffer.readUInt32LE(ptr + 20);
    const declaredSize = zipBuffer.readUInt32LE(ptr + 24);
    const nameLen = zipBuffer.readUInt16LE(ptr + 28);
    const extraLen = zipBuffer.readUInt16LE(ptr + 30);
    const commentLen = zipBuffer.readUInt16LE(ptr + 32);
    const lfhOffset = zipBuffer.readUInt32LE(ptr + 42);

    if (ptr + 46 + nameLen + extraLen + commentLen > eocdOffset) {
      throw new Error("Corrupted ZIP archive: Entry metadata overflows directory.");
    }

    const rawName = zipBuffer.subarray(ptr + 46, ptr + 46 + nameLen).toString("utf8");
    const safeName = assertSafeZipEntryName(rawName);
    if (seenNames.has(safeName)) {
      throw new Error(`Duplicate entry detected in ZIP archive: ${safeName}`);
    }
    seenNames.add(safeName);

    if (declaredSize > cfg.maxEntryBytes) {
      throw new Error(`ZIP entry "${safeName}" exceeds max uncompressed size.`);
    }
    if (compSize > 0 && declaredSize / compSize > cfg.maxCompressionRatio) {
      throw new Error(`Suspicious compression ratio blocked (possible ZIP bomb): ${safeName}`);
    }

    if (lfhOffset + 30 > cdOffset || zipBuffer.readUInt32LE(lfhOffset) !== 0x04034b50) {
      throw new Error(`Corrupted ZIP archive: Invalid local file header for ${safeName}.`);
    }
    const localNameLen = zipBuffer.readUInt16LE(lfhOffset + 26);
    const localExtraLen = zipBuffer.readUInt16LE(lfhOffset + 28);
    const dataStart = lfhOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compSize;

    if (dataEnd > cdOffset) {
      throw new Error(`Corrupted ZIP archive: Compressed data overflows for ${safeName}.`);
    }

    const compSlice = zipBuffer.subarray(dataStart, dataEnd);
    let data;
    if (method === 0) {
      if (compSlice.length > cfg.maxEntryBytes) {
        throw new Error(`ZIP entry "${safeName}" exceeds max allowed size.`);
      }
      data = Buffer.from(compSlice);
    } else if (method === 8) {
      data = zlib.inflateRawSync(compSlice, {
        maxOutputLength: cfg.maxEntryBytes,
      });
    } else {
      throw new Error(`Unsupported ZIP compression method (${method}) in ${safeName}.`);
    }

    if (compSize > 0 && data.length / compSize > cfg.maxCompressionRatio) {
      throw new Error(`Expanded compression ratio exceeded safety limit in ${safeName}.`);
    }

    totalUncompressed += data.length;
    if (totalUncompressed > cfg.maxTotalBytes) {
      throw new Error("ZIP archive exceeds maximum total uncompressed size limit.");
    }

    const actualCrc = computeCrc32(data);
    if (actualCrc !== expectedCrc) {
      throw new Error(`Integrity check (CRC32) failed for archive entry: ${safeName}`);
    }

    results.push({ name: safeName, data });
    ptr += 46 + nameLen + extraLen + commentLen;
  }

  return results;
}
