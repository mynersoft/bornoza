import { requireSuperAdmin } from "@/lib/backupAuth";
import { previewRestore } from "@/lib/backupService";
import { fail, handleRouteError, ok, readJson } from "@/lib/routeAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_UPLOAD_BYTES = 48 * 1024 * 1024;
const ALLOWED_MODES = new Set(["full", "single", "multi", "merge", "replace"]);

function parseCollectionsField(raw) {
  if (Array.isArray(raw)) {
    return raw.map((c) => String(c || "").trim()).filter(Boolean);
  }
  const str = String(raw || "").trim();
  if (!str) return [];
  try {
    const parsed = JSON.parse(str);
    if (Array.isArray(parsed)) {
      return parsed.map((c) => String(c || "").trim()).filter(Boolean);
    }
  } catch {
    // comma-separated fallback
  }
  return str
    .split(",")
    .map((c) => c.trim())
    .filter(Boolean);
}

export async function POST(req) {
  try {
    const { actor, error } = await requireSuperAdmin(req, {
      limit: 12,
      actionLabel: "backup_restore_preview",
    });
    if (error) return error;

    const contentType = String(req.headers.get("content-type") || "").toLowerCase();
    let backupJobId = "";
    let uploadedBuffer = null;
    let fileName = "";
    let mode = "merge";
    let selectedCollections = [];

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      mode = String(formData.get("mode") || "merge").toLowerCase();
      selectedCollections = parseCollectionsField(formData.get("selectedCollections"));
      backupJobId = String(formData.get("backupJobId") || "").trim();
      const file = formData.get("file");
      if (file && typeof file.arrayBuffer === "function") {
        if (file.size > MAX_UPLOAD_BYTES) {
          return fail(413, "FILE_TOO_LARGE", "Uploaded backup file exceeds the 48 MB limit.");
        }
        fileName = String(file.name || "backup-upload");
        uploadedBuffer = Buffer.from(await file.arrayBuffer());
      }
    } else {
      const body = await readJson(req);
      mode = String(body.mode || "merge").toLowerCase();
      selectedCollections = parseCollectionsField(body.selectedCollections);
      backupJobId = String(body.backupJobId || "").trim();
    }

    if (!ALLOWED_MODES.has(mode)) {
      return fail(400, "INVALID_MODE", "Invalid restore mode.");
    }

    const plan = await previewRestore({
      backupJobId,
      uploadedBuffer,
      fileName,
      mode,
      selectedCollections,
      actor,
    });

    return ok({ plan });
  } catch (err) {
    return handleRouteError(
      "ADMIN BACKUP RESTORE PREVIEW ERROR:",
      err,
      "Failed to analyze backup archive for restore."
    );
  }
}
