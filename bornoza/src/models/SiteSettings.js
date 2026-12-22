import mongoose from "mongoose";

const siteSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: "default" },
    siteName: { type: String, default: "Bornoza", trim: true, maxlength: 80 },
    tagline: {
      type: String,
      default: "Speak English Fluently with Bangla-Guided Practice",
      trim: true,
      maxlength: 180,
    },
    supportEmail: { type: String, default: "support@bornoza.com", trim: true, maxlength: 140 },
    regionLabel: { type: String, default: "Bangladesh & Global", trim: true, maxlength: 80 },
    announcementBanner: { type: String, default: "", trim: true, maxlength: 280 },
    seoTitle: {
      type: String,
      default: "Bornoza — English Learning Platform for Bangladesh & Global Learners",
      trim: true,
      maxlength: 160,
    },
    seoDescription: {
      type: String,
      default:
        "Learn spoken English, SM-2 vocabulary, CEFR reading, listening practice, and live student calls with Bangla explanations on Web and Android.",
      trim: true,
      maxlength: 360,
    },
    seoKeywords: {
      type: String,
      default:
        "Bornoza, English speaking course Bangladesh, IELTS vocabulary Bangla, spoken English practice, CEFR reading, listening practice",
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
      communityEnabled: { type: Boolean, default: true },
      paymentsEnabled: { type: Boolean, default: true },
      adsEnabled: { type: Boolean, default: true },
    },
    subscriptionConfig: {
      currency: { type: String, default: "BDT", uppercase: true, trim: true, maxlength: 8 },
      trialEnabled: { type: Boolean, default: true },
      plans: {
        trial_weekly: {
          enabled: { type: Boolean, default: true },
          priceBdt: { type: Number, default: 49, min: 10, max: 500000 },
          durationDays: { type: Number, default: 7, min: 1, max: 30 },
          label: { type: String, default: "1-Week Paid Trial", trim: true, maxlength: 60 },
        },
        monthly: {
          enabled: { type: Boolean, default: true },
          priceBdt: { type: Number, default: 199, min: 10, max: 500000 },
          durationDays: { type: Number, default: 30, min: 1, max: 365 },
          label: { type: String, default: "1 Month Plan", trim: true, maxlength: 60 },
        },
        half_yearly: {
          enabled: { type: Boolean, default: true },
          priceBdt: { type: Number, default: 899, min: 10, max: 500000 },
          durationDays: { type: Number, default: 180, min: 1, max: 365 },
          label: { type: String, default: "6 Months Plan", trim: true, maxlength: 60 },
        },
        yearly: {
          enabled: { type: Boolean, default: true },
          priceBdt: { type: Number, default: 1499, min: 10, max: 500000 },
          durationDays: { type: Number, default: 365, min: 1, max: 730 },
          label: { type: String, default: "1 Year Plan", trim: true, maxlength: 60 },
        },
      },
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
    wordOfTheDayConfig: {
      enabled: { type: Boolean, default: true },
      selectedWordId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Vocabulary",
        default: null,
      },
      selectedCefrLevel: {
        type: String,
        enum: ["ALL", "A1", "A2", "B1", "B2", "C1", "C2"],
        default: "ALL",
      },
      morningTime: { type: String, default: "08:00", trim: true, maxlength: 5 },
      lunchTime: { type: String, default: "13:00", trim: true, maxlength: 5 },
      eveningTime: { type: String, default: "19:00", trim: true, maxlength: 5 },
      timezone: { type: String, default: "Asia/Dhaka", trim: true, maxlength: 64 },
      lastSentSlotKey: { type: String, default: "", trim: true, maxlength: 64 },
      lastSentSlot: { type: String, default: "", trim: true, maxlength: 20 },
      lastSentAt: { type: Date, default: null },
      lastSentWord: { type: String, default: "", trim: true, maxlength: 120 },
      lastSentCount: { type: Number, default: 0, min: 0 },
    },
    updatedBy: { type: String, default: "", trim: true, maxlength: 128 },
  },
  { timestamps: true }
);

siteSettingsSchema.index({ updatedAt: -1 });

export default mongoose.models.SiteSettings || mongoose.model("SiteSettings", siteSettingsSchema);
