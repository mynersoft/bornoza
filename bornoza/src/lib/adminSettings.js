import { DEFAULT_SITE_SETTINGS } from "./adminSettingsUtils.js";
import { connectDB } from "./connectDB.js";
import { mapSubscriptionConfigFromDoc } from "./subscriptionUtils.js";
import SiteSettings from "../models/SiteSettings.js";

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
    subscriptionConfig: mapSubscriptionConfigFromDoc(src.subscriptionConfig),
    updatedBy: String(src.updatedBy || ""),
    updatedAt: src.updatedAt ? new Date(src.updatedAt).toISOString() : null,
  };
}

export async function loadOrCreateSettingsDoc() {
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
