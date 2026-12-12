import { connectDB, getOrSetServerCache, invalidateServerCache } from "../../lib/db.js";
import {
  DEFAULT_SITE_SETTINGS,
  normalizeSiteSettingsPatch,
} from "../../lib/adminSettingsUtils.js";
import SiteSettings from "../../models/SiteSettings.js";
import User from "../../models/User.js";

function mapSettingsDoc(doc) {
  const src = doc || {};
  return {
    siteName: String(src.siteName || DEFAULT_SITE_SETTINGS.siteName),
    tagline: String(src.tagline || DEFAULT_SITE_SETTINGS.tagline),
    supportEmail: String(src.supportEmail || DEFAULT_SITE_SETTINGS.supportEmail),
    regionLabel: String(src.regionLabel || DEFAULT_SITE_SETTINGS.regionLabel),
    announcementBanner: String(src.announcementBanner || ""),
    seoTitle: String(src.seoTitle || DEFAULT_SITE_SETTINGS.seoTitle),
    seoDescription: String(src.seoDescription || DEFAULT_SITE_SETTINGS.seoDescription),
    seoKeywords: String(src.seoKeywords || DEFAULT_SITE_SETTINGS.seoKeywords),
    ogImageUrl: String(src.ogImageUrl || DEFAULT_SITE_SETTINGS.ogImageUrl),
    maintenanceMode: Boolean(src.maintenanceMode),
    registrationEnabled: src.registrationEnabled !== false,
    features: {
      ...DEFAULT_SITE_SETTINGS.features,
      ...(src.features || {}),
    },
    updatedBy: String(src.updatedBy || ""),
    updatedAt: src.updatedAt ? new Date(src.updatedAt).toISOString() : null,
  };
}

async function loadOrCreateSettingsDoc() {
  await connectDB();
  let doc = await SiteSettings.findOne({ key: "default" }).lean();
  if (!doc) {
    try {
      doc = await SiteSettings.findOneAndUpdate(
        { key: "default" },
        { $setOnInsert: { key: "default", ...DEFAULT_SITE_SETTINGS } },
        { upsert: true, new: true, lean: true }
      );
    } catch {
      doc = await SiteSettings.findOne({ key: "default" }).lean();
    }
  }
  return mapSettingsDoc(doc);
}

export async function getPublicSiteSettings() {
  try {
    return await getOrSetServerCache("public:site-settings", 60_000, async () => {
      const settings = await loadOrCreateSettingsDoc();
      return {
        siteName: settings.siteName,
        tagline: settings.tagline,
        supportEmail: settings.supportEmail,
        regionLabel: settings.regionLabel,
        announcementBanner: settings.announcementBanner,
        seoTitle: settings.seoTitle,
        seoDescription: settings.seoDescription,
        seoKeywords: settings.seoKeywords,
        ogImageUrl: settings.ogImageUrl,
        maintenanceMode: settings.maintenanceMode,
        registrationEnabled: settings.registrationEnabled,
        features: settings.features,
      };
    });
  } catch {
    return { ...DEFAULT_SITE_SETTINGS };
  }
}

export async function getAdminSiteSettings() {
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

export async function updateAdminSiteSettings({ adminUid = "", body = {} }) {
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
