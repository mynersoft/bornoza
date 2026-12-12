import mongoose from "mongoose";

const siteSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: "default" },
    siteName: { type: String, default: "Bornoza", trim: true, maxlength: 80 },
    tagline: {
      type: String,
      default: "Speak English Fluently with Bangla-Guided AI Coaching",
      trim: true,
      maxlength: 180,
    },
    supportEmail: { type: String, default: "support@bornoza.com", trim: true, maxlength: 140 },
    regionLabel: { type: String, default: "Bangladesh & Global", trim: true, maxlength: 80 },
    announcementBanner: { type: String, default: "", trim: true, maxlength: 280 },
    seoTitle: {
      type: String,
      default: "Bornoza — AI English Learning Platform for Bangladesh & Global Learners",
      trim: true,
      maxlength: 160,
    },
    seoDescription: {
      type: String,
      default:
        "Learn spoken English, SM-2 vocabulary, CEFR reading, and AI conversation practice with Bangla explanations on Web and Android.",
      trim: true,
      maxlength: 360,
    },
    seoKeywords: {
      type: String,
      default:
        "Bornoza, English speaking course Bangladesh, IELTS vocabulary Bangla, spoken English AI, CEFR reading",
      trim: true,
      maxlength: 400,
    },
    ogImageUrl: { type: String, default: "/og-image.png", trim: true, maxlength: 400 },
    maintenanceMode: { type: Boolean, default: false },
    registrationEnabled: { type: Boolean, default: true },
    features: {
      coursesEnabled: { type: Boolean, default: true },
      vocabularyEnabled: { type: Boolean, default: true },
      readingEnabled: { type: Boolean, default: true },
      patternsEnabled: { type: Boolean, default: true },
      aiSpeakingEnabled: { type: Boolean, default: true },
      communityEnabled: { type: Boolean, default: true },
      paymentsEnabled: { type: Boolean, default: true },
      adsEnabled: { type: Boolean, default: true },
    },
    androidApp: {
      fileName: { type: String, default: "bornoza.apk", trim: true, maxlength: 80 },
      apkUrl: { type: String, default: "", trim: true, maxlength: 1000 },
      downloadUrl: { type: String, default: "", trim: true, maxlength: 1000 },
      blobPathname: { type: String, default: "", trim: true, maxlength: 200 },
      versionName: { type: String, default: "1.0.0", trim: true, maxlength: 40 },
      versionCode: { type: Number, default: 1, min: 1 },
      fileSizeBytes: { type: Number, default: 0, min: 0 },
      releaseNotes: { type: String, default: "", trim: true, maxlength: 1000 },
      source: { type: String, enum: ["vercel_blob", "github"], default: "github" },
      uploadedBy: { type: String, default: "" },
      uploadedAt: { type: Date, default: null },
    },
    updatedBy: { type: String, default: "", trim: true, maxlength: 128 },
  },
  { timestamps: true }
);

siteSettingsSchema.index({ updatedAt: -1 });

export default mongoose.models.SiteSettings || mongoose.model("SiteSettings", siteSettingsSchema);
