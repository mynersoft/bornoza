import { STARTER_COURSES } from "../../data/starterContent.js";
import { connectDB, getOrSetServerCache, runBounded } from "../../lib/db.js";

const HOME_CATALOG_TIMEOUT_MS = 2500;
const FULL_CATALOG_TIMEOUT_MS = 4000;

function createFallbackCatalog(courses = STARTER_COURSES) {
  return {
    courses,
    vocabulary: [],
    readingPassages: [],
    patterns: [],
  };
}

function withTimeout(promise, ms) {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`Public catalog query timed out after ${ms}ms`));
    }, ms);
    timer.unref?.();
  });
  promise.catch(() => {});
  return Promise.race([promise, timeoutPromise]).finally(() => {
    clearTimeout(timer);
  });
}

function mapHomeCourse(c) {
  return {
    id: String(c._id),
    slug: String(c.slug || ""),
    title: String(c.title || ""),
    subtitle: String(c.subtitle || ""),
    thumbnailUrl: String(c.thumbnailUrl || ""),
    level: String(c.level || "Beginner"),
    durationDays: Number(c.durationDays || 30),
    isPremium: Boolean(c.isPremium),
    price: Number(c.price || 0),
  };
}

function mapCatalogCourse(c) {
  return {
    ...mapHomeCourse(c),
    description: String(c.description || ""),
    category: String(c.category || "General"),
    totalModules: Number(c.totalModules || 0),
    totalLessons: Number(c.totalLessons || 0),
  };
}

export async function getServerHomeFeaturedCourses() {
  const fallback = createFallbackCatalog(STARTER_COURSES.slice(0, 3));
  if (!process.env.MONGODB_URI) {
    return fallback;
  }

  try {
    return await getOrSetServerCache("public:home-courses", 300_000, async () => {
      const courses = await withTimeout(
        (async () => {
          const [, { default: Course }] = await Promise.all([
            connectDB(),
            import("../../models/Course.js"),
          ]);
          return Course.find({ isPublished: true })
            .sort({ isPremium: 1, createdAt: -1 })
            .limit(3)
            .select("title slug subtitle thumbnailUrl level durationDays isPremium price")
            .maxTimeMS(HOME_CATALOG_TIMEOUT_MS)
            .lean();
        })(),
        HOME_CATALOG_TIMEOUT_MS
      );

      return createFallbackCatalog(courses.map(mapHomeCourse));
    });
  } catch {
    return fallback;
  }
}

export async function getServerPublicCatalog() {
  if (!process.env.MONGODB_URI) {
    return createFallbackCatalog();
  }

  try {
    return await getOrSetServerCache("public:catalog", 60_000, async () => {
      const [courses, words, passages, patterns] = await withTimeout(
        (async () => {
          const [
            ,
            { default: Course },
            { default: Vocabulary },
            { default: ReadingPassage },
            { default: Pattern },
          ] = await Promise.all([
            connectDB(),
            import("../../models/Course.js"),
            import("../../models/Vocabulary.js"),
            import("../../models/ReadingPassage.js"),
            import("../../models/Pattern.js"),
          ]);

          return runBounded(
            [
              () =>
                Course.find({ isPublished: true })
                  .sort({ isPremium: 1, createdAt: -1 })
                  .limit(24)
                  .select(
                    "title slug subtitle description thumbnailUrl level category durationDays isPremium price totalModules totalLessons"
                  )
                  .maxTimeMS(FULL_CATALOG_TIMEOUT_MS)
                  .lean(),
              () =>
                Vocabulary.find({ isPublished: true })
                  .sort({ sortOrder: 1, createdAt: -1 })
                  .limit(12)
                  .select("word slug meaning pronunciation partOfSpeech level examples synonyms")
                  .maxTimeMS(FULL_CATALOG_TIMEOUT_MS)
                  .lean(),
              () =>
                ReadingPassage.aggregate([
                  { $match: { isPublished: true } },
                  { $sort: { sortOrder: 1, createdAt: -1 } },
                  { $limit: 12 },
                  {
                    $project: {
                      title: 1,
                      slug: 1,
                      level: 1,
                      estimatedMinutes: 1,
                      englishText: 1,
                      bengaliTranslation: 1,
                      sentenceCount: { $size: { $ifNull: ["$sentences", []] } },
                      questionCount: { $size: { $ifNull: ["$questions", []] } },
                    },
                  },
                ]).option({ maxTimeMS: FULL_CATALOG_TIMEOUT_MS }),
              () =>
                Pattern.find()
                  .sort({ order: 1, createdAt: 1 })
                  .limit(12)
                  .select("title meaning categoryName explanation isPremium order examples")
                  .maxTimeMS(FULL_CATALOG_TIMEOUT_MS)
                  .lean(),
            ],
            3
          );
        })(),
        FULL_CATALOG_TIMEOUT_MS
      );

      return {
        courses: courses.map(mapCatalogCourse),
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
          sentenceCount: Number(p.sentenceCount || 0),
          questionCount: Number(p.questionCount || 0),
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
    return createFallbackCatalog();
  }
}

export async function getServerPublicAppRelease() {
  const { getPublicAppRelease } = await import("../admin/adminApk.service.js");
  return getPublicAppRelease();
}
