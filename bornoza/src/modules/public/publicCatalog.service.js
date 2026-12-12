import { STARTER_COURSES } from "../../data/starterContent.js";
import { connectDB, getOrSetServerCache } from "../../lib/db.js";
import Course from "../../models/Course.js";
import Pattern from "../../models/Pattern.js";
import ReadingPassage from "../../models/ReadingPassage.js";
import Vocabulary from "../../models/Vocabulary.js";
import { getPublicAppRelease } from "../admin/adminApk.service.js";

export async function getServerPublicCatalog() {
  if (!process.env.MONGODB_URI) {
    return {
      courses: STARTER_COURSES,
      vocabulary: [],
      readingPassages: [],
      patterns: [],
    };
  }

  try {
    return await getOrSetServerCache("public:catalog", 60_000, async () => {
      await connectDB();
      const [courses, words, passages, patterns] = await Promise.all([
      Course.find({ isPublished: true })
        .sort({ isPremium: 1, createdAt: -1 })
        .limit(24)
        .select(
          "title slug subtitle description thumbnailUrl level category durationDays isPremium price totalModules totalLessons"
        )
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

    return {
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
      };
    });
  } catch {
    return {
      courses: STARTER_COURSES,
      vocabulary: [],
      readingPassages: [],
      patterns: [],
    };
  }
}

export async function getServerPublicAppRelease() {
  return getPublicAppRelease();
}
