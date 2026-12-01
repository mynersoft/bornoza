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
    },
    updatedBy: { type: String, default: "" },
  },
  { timestamps: true }
);

export default mongoose.models.SiteSettings || mongoose.model("SiteSettings", siteSettingsSchema);
