import mongoose from "mongoose";
import { buildPublicApkDownloadTarget } from "../apkReleaseUtils.js";
import { connectDB } from "../db.js";
import { sanitizeServerText } from "../errorMapper.js";
import { adminAuth } from "../firebaseAdmin.js";
import Course from "../../models/Course.js";
import Pattern from "../../models/Pattern.js";
import ReadingPassage from "../../models/ReadingPassage.js";
import Vocabulary from "../../models/Vocabulary.js";
import { getPublicAppRelease, getStoredAndroidAppDoc } from "../../modules/admin/adminApk.service.js";
import { getPublicSiteSettings } from "../../modules/admin/adminSettings.service.js";

export async function getHealth() {
  const status = {
    ok: true,
    firebaseAdmin: "ready",
    firebaseProjectId: process.env.FIREBASE_PROJECT_ID?.trim() || null,
    mongodb: "connected",
    mongoPingMs: null,
    region: process.env.VERCEL_REGION || "local",
  };

  try {
    adminAuth();
  } catch (err) {
    status.ok = false;
    status.firebaseAdmin = sanitizeServerText(err?.message || "misconfigured");
  }

  try {
    const start = Date.now();
    await connectDB();
    if (mongoose.connection?.db) {
      await mongoose.connection.db.admin().ping();
    }
    status.mongoPingMs = Date.now() - start;
  } catch (err) {
    status.ok = false;
    status.mongodb = sanitizeServerText(err?.message || "connection failed");
  }

  return Response.json(status, {
    status: status.ok ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function getSiteSettingsHandler() {
  const settings = await getPublicSiteSettings();
  return Response.json(
    { success: true, data: settings },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function getPublicAppReleaseHandler() {
  const release = await getPublicAppRelease();
  return Response.json(
    { success: true, data: release },
    {
      headers: {
        "Cache-Control": "public, max-age=15, stale-while-revalidate=30",
      },
    }
  );
}

export async function downloadPublicApk() {
  let target = buildPublicApkDownloadTarget(null);
  try {
    const info = await getStoredAndroidAppDoc();
    target = buildPublicApkDownloadTarget(info);
  } catch {
    // Fallback cleanly to official GitHub release if DB is unreachable
  }
  return new Response(null, {
    status: 302,
    headers: {
      Location: target,
      "Cache-Control": "no-store",
    },
  });
}

export async function getPublicCatalog() {
  await connectDB();
  const [courses, words, passages, patterns] = await Promise.all([
    Course.find({ isPublished: true })
      .sort({ isPremium: 1, createdAt: -1 })
      .limit(24)
      .select("title slug subtitle description thumbnailUrl level category durationDays isPremium price totalModules totalLessons")
      .lean(),
    Vocabulary.find({ isPublished: true })
      .sort({ sortOrder: 1, createdAt: -1 })
      .limit(12)
      .select("word slug meaning pronunciation partOfSpeech level examples synonyms antonyms")
      .lean(),
    ReadingPassage.find({ isPublished: true })
      .sort({ sortOrder: 1, createdAt: -1 })
      .limit(12)
      .select("title slug level estimatedMinutes englishText bengaliTranslation sentences vocabulary questions")
      .lean(),
    Pattern.find()
      .sort({ order: 1, createdAt: 1 })
      .limit(12)
      .select("title meaning categoryName explanation isPremium order examples")
      .lean(),
  ]);

  return Response.json(
    {
      success: true,
      data: {
        courses: courses.map((c) => ({
          id: String(c._id),
          slug: String(c.slug || ""),
          title: String(c.title || ""),
          subtitle: String(c.subtitle || ""),
          description: String(c.description || ""),
          thumbnailUrl: String(c.thumbnailUrl || ""),
          level: String(c.level || "Beginner"),
          category: String(c.category || "General"),
          durationDays: Number(c.durationDays || 30),
          isPremium: Boolean(c.isPremium),
          price: Number(c.price || 0),
          totalModules: Number(c.totalModules || 0),
          totalLessons: Number(c.totalLessons || 0),
        })),
        vocabulary: words.map((w) => ({
          id: String(w._id),
          slug: String(w.slug || ""),
          word: String(w.word || ""),
          meaning: String(w.meaning || ""),
          pronunciation: String(w.pronunciation || ""),
          partOfSpeech: String(w.partOfSpeech || "noun"),
          level: String(w.level || "A1"),
          examples: (w.examples || []).slice(0, 2).map((e) => ({ en: e.en, bn: e.bn })),
          synonyms: Array.isArray(w.synonyms) ? w.synonyms.slice(0, 4) : [],
        })),
        readingPassages: passages.map((p) => ({
          id: String(p._id),
          slug: String(p.slug || ""),
          title: String(p.title || ""),
          level: String(p.level || "A1"),
          estimatedMinutes: Number(p.estimatedMinutes || 3),
          englishText: String(p.englishText || ""),
          bengaliTranslation: String(p.bengaliTranslation || ""),
          sentenceCount: Array.isArray(p.sentences) ? p.sentences.length : 0,
          questionCount: Array.isArray(p.questions) ? p.questions.length : 0,
        })),
        patterns: patterns.map((p) => ({
          id: String(p._id),
          title: String(p.title || ""),
          meaning: String(p.meaning || ""),
          categoryName: String(p.categoryName || "All"),
          explanation: String(p.explanation || ""),
          isPremium: Boolean(p.isPremium),
          order: Number(p.order || 0),
          examples: (p.examples || []).slice(0, 3).map((e) => ({ en: e.en, bn: e.bn })),
        })),
      },
    },
    {
      headers: {
        "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=600",
      },
    }
  );
}
