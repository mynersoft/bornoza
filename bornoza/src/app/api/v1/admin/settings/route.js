import { loadOrCreateSettingsDoc } from "@/lib/adminSettings";
import { normalizeSiteSettingsPatch } from "@/lib/adminSettingsUtils";
import { connectDB, invalidateServerCache } from "@/lib/connectDB";
import {
  handleRouteError,
  ok,
  readJson,
  requireAdmin,
} from "@/lib/routeAuth";
import SiteSettings from "@/models/SiteSettings";
import User from "@/models/User";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function getAdminSiteSettings() {
  const settings = await loadOrCreateSettingsDoc();
  const envAdminEmails = (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  const dbAdmins = await User.find({ role: "admin" })
    .select("_id name email status lastLoginAt")
    .sort({ createdAt: 1 })
    .lean();

  return {
    settings,
    adminPermissions: {
      envAdminEmails,
      adminKeyConfigured: Boolean(String(process.env.ADMIN_KEY || "").trim()),
      dbAdmins: dbAdmins.map((u) => ({
        id: String(u._id),
        name: String(u.name || "Admin"),
        email: String(u.email || ""),
        status: String(u.status || "active"),
        lastLoginAt: u.lastLoginAt ? new Date(u.lastLoginAt).toISOString() : null,
      })),
    },
  };
}

async function updateAdminSiteSettings({ adminUid = "", body = {} }) {
  const current = await loadOrCreateSettingsDoc();
  const next = normalizeSiteSettingsPatch(current, body);

  await SiteSettings.findOneAndUpdate(
    { key: "default" },
    {
      $set: {
        ...next,
        updatedBy: String(adminUid || ""),
      },
      $setOnInsert: { key: "default" },
    },
    { upsert: true, new: true, lean: true }
  );

  invalidateServerCache("public:site-settings");
  return getAdminSiteSettings();
}

export async function GET(req) {
  try {
    const auth = await requireAdmin(req, { limit: 60 });
    if (auth.error) return auth.error;
    await connectDB();
    const data = await getAdminSiteSettings();
    return ok(data);
  } catch (error) {
    return handleRouteError("GET /api/v1/admin/settings ERROR:", error, "Request failed.");
  }
}

export async function PATCH(req, context) {
  try {
    const auth = await requireAdmin(req, { limit: 30 });
    if (auth.error) return auth.error;
    await connectDB();
    const { adminUid } = { ...(context || {}), adminUid: auth.adminUid };
    const body = await readJson(req);
    const data = await updateAdminSiteSettings({ adminUid, body });
    return ok(data);
  } catch (error) {
    return handleRouteError("PATCH /api/v1/admin/settings ERROR:", error, "Request failed.");
  }
}
