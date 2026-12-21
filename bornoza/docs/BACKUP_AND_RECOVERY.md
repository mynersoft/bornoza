# Bornoza Database Backup & Recovery Guide

This guide covers configuration, automated scheduling, security guarantees, and emergency database recovery for the Bornoza Next.js + MongoDB Atlas application.

## 1. Required Environment Variables

Set these securely in Vercel Project Settings (or your AI Studio Secrets panel). Never commit real values to Git.

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | MongoDB Atlas connection string (never exposed to browser). |
| `SUPER_ADMIN_EMAILS` | Comma-separated verified emails permitted to access Backup & Restore. When unset, falls back to existing verified `admin` accounts. |
| `BACKUP_ENCRYPTION_KEY` | 32-byte key (base64/hex) or strong passphrase for AES-256-GCM encryption of server-stored backups. **Store a copy offline in a password manager — encrypted backups cannot be decrypted if this key is lost.** |
| `CRON_SECRET` | Bearer secret checked in constant time by `/api/v1/admin/backups/cron`. |
| `BLOB_READ_WRITE_TOKEN` | Optional Vercel Blob token. Backups are **refused** on Vercel Blob unless `BACKUP_ENCRYPTION_KEY` is also configured, and only encrypted `.enc` bytes are uploaded. |

Generate strong secrets:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

## 2. Backup Formats

- **Extended JSON v2 (`.zip` / `.json`)**: Runs directly inside Vercel serverless routes using MongoDB's official Extended JSON v2 codec (`relaxed: false`), preserving `ObjectId`, `Date`, `Decimal128`, `Long`, `Binary`, `RegExp`, indexes, and SHA-256 manifest checksums.
- **Native BSON Archive (`.archive.gz`)**: Uses `mongodump` / `mongorestore` when installed on the runtime (e.g., PC, VPS, GitHub Actions). Serverless Vercel functions normally do not include MongoDB Database Tools, so the Admin UI clearly distinguishes Extended JSON v2 from native BSON archives and points to `scripts/backup-mongodb.mjs`.

## 3. Automated Scheduling

### A. Vercel Cron (included in `vercel.json`)
`vercel.json` schedules a daily GET request to `/api/v1/admin/backups/cron` at `02:00 UTC`. Configure `CRON_SECRET` in Vercel and enable **Daily Full Database Backup** inside **Admin → Backup & Restore → Schedule**.

### B. Recommended External Native BSON Job (GitHub Actions / VPS)
Because serverless functions have execution time and memory limits, large databases should also run an external `mongodump` job using `scripts/backup-mongodb.mjs`:

```bash
export MONGODB_URI="mongodb+srv://..."
export BACKUP_ENCRYPTION_KEY="..."
node scripts/backup-mongodb.mjs --format=bson --encrypt --output=./backups/bornoza_$(date +%F).archive.gz.enc
```

## 4. Storage & Retention

- **Direct Download**: Streams `.zip`, `.json`, or `.archive.gz` directly to the Super Admin's Android phone or PC with `Cache-Control: private, no-store` and `X-Backup-Sha256`.
- **Encrypted Server Storage**: Uses Vercel Blob (encrypted `.enc` payload only) when both `BLOB_READ_WRITE_TOKEN` and `BACKUP_ENCRYPTION_KEY` are set; otherwise splits encrypted bytes into 3 MB `BackupChunk` documents inside MongoDB Atlas (never relies on ephemeral `/tmp`).
- **Retention**: Defaults to **7 days** (configurable 1–365 days) and `maxStoredBackups = 20`. `emergency_pre_restore` snapshots are kept for **30 days** and exempted from normal pruning.

## 5. Emergency Recovery Runbook

### Option 1: Restore via Admin Dashboard (Merge / Single / Multi / Replace / Full)
1. Sign in as a Super Admin and open **Admin → Backup & Restore → Restore**.
2. Upload a `.zip` / `.json` backup (up to 48 MB) or choose a stored encrypted backup.
3. Select the restore mode:
   - **Merge / Single / Multi**: Safe non-destructive modes. Existing records are never silently overwritten.
   - **Replace / Full**: Automatically creates an `emergency_pre_restore` backup first, loads data into isolated `__restore_tmp_*` staging collections, recreates indexes, verifies counts, and swaps atomically only after verification succeeds.
4. Click **Analyze & Preview Restore** and inspect counts, duplicate `_id` entries, and missing reference warnings.
5. Check the confirmation box and type the exact phrase (`RESTORE`, `REPLACE`, or `RESTORE FULL DATABASE`).

### Option 2: CLI Recovery (Large Archives or Native `.archive.gz`)
Always run `--dry-run` first for Extended JSON backups:

```bash
# Preview without writing
node scripts/backup-mongodb.mjs --restore=./backups/bornoza_full.zip --mode=merge --dry-run

# Safe merge restore (preserves existing records)
node scripts/backup-mongodb.mjs --restore=./backups/bornoza_full.zip --mode=merge --confirm="RESTORE"

# Full replace restore from encrypted native BSON archive
node scripts/backup-mongodb.mjs --restore=./backups/bornoza_full.archive.gz.enc --mode=full --confirm="RESTORE FULL DATABASE"
```

### Option 3: MongoDB Atlas Point-in-Time Recovery
For catastrophic incidents, keep MongoDB Atlas automated Cloud Backups enabled in your Atlas cluster settings alongside Bornoza's application-level backups.

## 6. Key Safety Checks
- Keep at least one offline encrypted copy of every weekly full backup and store `BACKUP_ENCRYPTION_KEY` separately from the backup files.
- Test restoring into a **staging database** monthly before relying on backups during an incident.
- Periodically review **Admin → Backup & Restore → Audit Log** for unexpected downloads or `access_denied` events.
