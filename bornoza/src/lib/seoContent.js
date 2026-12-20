import { cache } from "react";
import mongoose from "mongoose";
import { STARTER_COURSES, STARTER_READING_PASSAGES } from "@/data/starterContent";
import { connectDB } from "@/lib/connectDB";
import { normalizeCefrLevel } from "@/lib/levelProgressUtils";
import {
  buildLessonSeoSlug,
  buildPatternSeoSlug,
  slugifySeoText,
} from "@/lib/seoSlugs";
import { normalizeVerbForms } from "@/lib/vocabSrs";
import Course from "@/models/Course";
import Lesson from "@/models/Lesson";
import Module from "@/models/Module";
import Pattern from "@/models/Pattern";
import ReadingCategory from "@/models/ReadingCategory";
import ReadingPassage from "@/models/ReadingPassage";
import Vocabulary from "@/models/Vocabulary";
import VocabularyCategory from "@/models/VocabularyCategory";

const SEO_QUERY_TIMEOUT_MS = 3500;

function decodeSlugParam(raw) {
  try {
    return decodeURIComponent(String(raw || "")).trim().toLowerCase();
  } catch {
    return String(raw || "").trim().toLowerCase();
  }
}

function escapeRegex(str) {
  return String(str || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function formatNeighborWord(doc) {
  if (!doc) return null;
  return {
    id: String(doc._id),
    word: String(doc.word || ""),
    slug: String(doc.slug || slugifySeoText(doc.word, doc._id)),
    meaning: String(doc.meaning || ""),
  };
}

export const getPublicWordBySlug = cache(async (rawSlug) => {
  const slug = decodeSlugParam(rawSlug);
  if (!slug || !process.env.MONGODB_URI) return null;

  try {
    await connectDB();
    let doc = await Vocabulary.findOne({ slug, isPublished: true })
      .maxTimeMS(SEO_QUERY_TIMEOUT_MS)
      .lean();

    if (!doc && mongoose.Types.ObjectId.isValid(slug)) {
      doc = await Vocabulary.findOne({ _id: slug, isPublished: true })
        .maxTimeMS(SEO_QUERY_TIMEOUT_MS)
        .lean();
    }

    if (!doc) {
      const candidateWord = slug.replace(/-/g, " ");
      doc = await Vocabulary.findOne({
        word: { $regex: `^${escapeRegex(candidateWord)}$`, $options: "i" },
        isPublished: true,
      })
        .maxTimeMS(SEO_QUERY_TIMEOUT_MS)
        .lean();
    }

    if (!doc) return null;

    const [cat, prevDoc, nextDoc] = await Promise.all([
      doc.categoryId
        ? VocabularyCategory.findById(doc.categoryId)
            .select("name")
            .maxTimeMS(SEO_QUERY_TIMEOUT_MS)
            .lean()
        : null,
      Vocabulary.findOne({
        isPublished: true,
        level: doc.level,
        _id: { $ne: doc._id },
        $or: [
          { sortOrder: { $lt: doc.sortOrder ?? 0 } },
          { sortOrder: doc.sortOrder ?? 0, _id: { $lt: doc._id } },
        ],
      })
        .sort({ sortOrder: -1, _id: -1 })
        .select("word slug meaning")
        .maxTimeMS(SEO_QUERY_TIMEOUT_MS)
        .lean(),
      Vocabulary.findOne({
        isPublished: true,
        level: doc.level,
        _id: { $ne: doc._id },
        $or: [
          { sortOrder: { $gt: doc.sortOrder ?? 0 } },
          { sortOrder: doc.sortOrder ?? 0, _id: { $gt: doc._id } },
        ],
      })
        .sort({ sortOrder: 1, _id: 1 })
        .select("word slug meaning")
        .maxTimeMS(SEO_QUERY_TIMEOUT_MS)
        .lean(),
    ]);

    return {
      word: {
        id: String(doc._id),
        word: String(doc.word || ""),
        slug: String(doc.slug || slugifySeoText(doc.word, doc._id)),
        meaning: String(doc.meaning || ""),
        pronunciation: String(doc.pronunciation || ""),
        imageUrl: doc.imageUrl || null,
        partOfSpeech: String(doc.partOfSpeech || "noun"),
        verbForms: normalizeVerbForms(doc),
        level: String(doc.level || "A1"),
        categoryName: String(cat?.name || ""),
        examples: Array.isArray(doc.examples)
          ? doc.examples.map((e) => ({ en: String(e?.en || ""), bn: String(e?.bn || "") }))
          : [],
        synonyms: Array.isArray(doc.synonyms) ? doc.synonyms.map(String) : [],
        antonyms: Array.isArray(doc.antonyms) ? doc.antonyms.map(String) : [],
        tags: Array.isArray(doc.tags) ? doc.tags.map(String) : [],
        updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
      },
      prevWord: formatNeighborWord(prevDoc),
      nextWord: formatNeighborWord(nextDoc),
    };
  } catch {
    return null;
  }
});

function formatNeighborPassage(doc) {
  if (!doc) return null;
  return {
    id: String(doc._id || doc.id || ""),
    title: String(doc.title || ""),
    slug: String(doc.slug || slugifySeoText(doc.title, doc._id || doc.id)),
    level: String(doc.level || "A1"),
  };
}

export const getPublicPassageBySlug = cache(async (rawSlug) => {
  const slug = decodeSlugParam(rawSlug);
  if (!slug) return null;

  if (process.env.MONGODB_URI) {
    try {
      await connectDB();
      let doc = await ReadingPassage.findOne({ slug, isPublished: true })
        .maxTimeMS(SEO_QUERY_TIMEOUT_MS)
        .lean();

      if (!doc && mongoose.Types.ObjectId.isValid(slug)) {
        doc = await ReadingPassage.findOne({ _id: slug, isPublished: true })
          .maxTimeMS(SEO_QUERY_TIMEOUT_MS)
          .lean();
      }

      if (doc) {
        const [cat, prevDoc, nextDoc] = await Promise.all([
          doc.categoryId
            ? ReadingCategory.findById(doc.categoryId)
                .select("name")
                .maxTimeMS(SEO_QUERY_TIMEOUT_MS)
                .lean()
            : null,
          ReadingPassage.findOne({
            isPublished: true,
            _id: { $ne: doc._id },
            $or: [
              { sortOrder: { $lt: doc.sortOrder ?? 0 } },
              { sortOrder: doc.sortOrder ?? 0, createdAt: { $gt: doc.createdAt } },
            ],
          })
            .sort({ sortOrder: -1, createdAt: 1 })
            .select("title slug level")
            .maxTimeMS(SEO_QUERY_TIMEOUT_MS)
            .lean(),
          ReadingPassage.findOne({
            isPublished: true,
            _id: { $ne: doc._id },
            $or: [
              { sortOrder: { $gt: doc.sortOrder ?? 0 } },
              { sortOrder: doc.sortOrder ?? 0, createdAt: { $lt: doc.createdAt } },
            ],
          })
            .sort({ sortOrder: 1, createdAt: -1 })
            .select("title slug level")
            .maxTimeMS(SEO_QUERY_TIMEOUT_MS)
            .lean(),
        ]);

        return {
          passage: {
            id: String(doc._id),
            title: String(doc.title || ""),
            slug: String(doc.slug || slugifySeoText(doc.title, doc._id)),
            level: String(doc.level || "A1"),
            categoryName: String(cat?.name || "Reading"),
            estimatedMinutes: Number(doc.estimatedMinutes || 3),
            englishText: String(doc.englishText || ""),
            bengaliTranslation: String(doc.bengaliTranslation || ""),
            sentences: Array.isArray(doc.sentences)
              ? doc.sentences.map((s, idx) => ({
                  sentenceId: String(s?.sentenceId || idx),
                  order: Number(s?.order ?? idx),
                  en: String(s?.en || ""),
                  bn: String(s?.bn || ""),
                }))
              : [],
            vocabulary: Array.isArray(doc.vocabulary)
              ? doc.vocabulary.map((v) => ({
                  word: String(v?.word || ""),
                  meaningBn: String(v?.meaningBn || ""),
                  pronunciation: String(v?.pronunciation || ""),
                  partOfSpeech: String(v?.partOfSpeech || ""),
                  example: String(v?.example || ""),
                }))
              : [],
            updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
          },
          prevPassage: formatNeighborPassage(prevDoc),
          nextPassage: formatNeighborPassage(nextDoc),
        };
      }
    } catch {
      // fall through to starter passages
    }
  }

  const starterIdx = STARTER_READING_PASSAGES.findIndex(
    (p) => (p.slug || slugifySeoText(p.title, p.id)) === slug
  );
  if (starterIdx === -1) return null;
  const starter = STARTER_READING_PASSAGES[starterIdx];
  return {
    passage: {
      id: String(starter.id || ""),
      title: String(starter.title || ""),
      slug: String(starter.slug || slugifySeoText(starter.title, starter.id)),
      level: String(starter.level || "A1"),
      categoryName: "Reading",
      estimatedMinutes: Number(starter.estimatedMinutes || 3),
      englishText: String(starter.englishText || ""),
      bengaliTranslation: String(starter.bengaliTranslation || ""),
      sentences: Array.isArray(starter.sentences) ? starter.sentences : [],
      vocabulary: Array.isArray(starter.vocabulary) ? starter.vocabulary : [],
      updatedAt: null,
    },
    prevPassage:
      starterIdx > 0 ? formatNeighborPassage(STARTER_READING_PASSAGES[starterIdx - 1]) : null,
    nextPassage:
      starterIdx + 1 < STARTER_READING_PASSAGES.length
        ? formatNeighborPassage(STARTER_READING_PASSAGES[starterIdx + 1])
        : null,
  };
});

function formatNeighborPattern(doc) {
  if (!doc) return null;
  return {
    id: String(doc._id),
    title: String(doc.title || ""),
    slug: buildPatternSeoSlug(doc),
    meaning: String(doc.meaning || ""),
    level: normalizeCefrLevel(doc.level, "A1"),
    isPremium: Boolean(doc.isPremium),
  };
}

export const getPublicPatternBySlug = cache(async (rawSlug) => {
  const slug = decodeSlugParam(rawSlug);
  if (!slug || !process.env.MONGODB_URI) return null;

  try {
    await connectDB();
    const list = await Pattern.find({})
      .sort({ order: 1, createdAt: 1 })
      .select("title meaning categoryName level isPremium order updatedAt")
      .maxTimeMS(SEO_QUERY_TIMEOUT_MS)
      .lean();

    const idx = list.findIndex(
      (p) =>
        buildPatternSeoSlug(p) === slug ||
        (mongoose.Types.ObjectId.isValid(slug) && String(p._id) === slug)
    );
    if (idx === -1) return null;

    const meta = list[idx];
    const isPremium = Boolean(meta.isPremium);
    let fullDoc = meta;
    if (!isPremium) {
      fullDoc =
        (await Pattern.findById(meta._id)
          .select("title meaning categoryName level explanation isPremium order examples updatedAt")
          .maxTimeMS(SEO_QUERY_TIMEOUT_MS)
          .lean()) || meta;
    }

    return {
      pattern: {
        id: String(fullDoc._id),
        title: String(fullDoc.title || ""),
        slug: buildPatternSeoSlug(fullDoc),
        meaning: String(fullDoc.meaning || ""),
        categoryName: String(fullDoc.categoryName || "All"),
        level: normalizeCefrLevel(fullDoc.level, "A1"),
        isPremium,
        locked: isPremium,
        order: Number(fullDoc.order || 0),
        // Never leak paid pattern explanation or examples in unauthenticated SSR HTML
        explanation: isPremium ? "" : String(fullDoc.explanation || ""),
        examples:
          isPremium || !Array.isArray(fullDoc.examples)
            ? []
            : fullDoc.examples.map((e, i) => ({
                id: String(e?._id || i),
                en: String(e?.en || ""),
                bn: String(e?.bn || ""),
              })),
        updatedAt: fullDoc.updatedAt ? new Date(fullDoc.updatedAt).toISOString() : null,
      },
      position: idx + 1,
      totalPatterns: list.length,
      prevPattern: idx > 0 ? formatNeighborPattern(list[idx - 1]) : null,
      nextPattern: idx + 1 < list.length ? formatNeighborPattern(list[idx + 1]) : null,
    };
  } catch {
    return null;
  }
});

function formatStarterLesson(lesson, orderFallback = 1) {
  return {
    id: String(lesson.id || ""),
    title: String(lesson.title || ""),
    slug: buildLessonSeoSlug(lesson),
    subtitle: String(lesson.subtitle || ""),
    description: String(lesson.description || ""),
    order: Number(lesson.order ?? orderFallback),
    estimatedDurationMinutes: Number(lesson.estimatedDurationMinutes || 10),
    isPremium: Boolean(lesson.isPremium),
    content: Array.isArray(lesson.content) ? lesson.content : [],
  };
}

function buildRelatedLessons(orderedLessons, currentIdx, prevIdx, nextIdx, isCoursePremium) {
  const excluded = new Set([currentIdx, prevIdx, nextIdx].filter((i) => i >= 0));
  const picks = [];
  for (let i = 0; i < orderedLessons.length && picks.length < 4; i += 1) {
    if (excluded.has(i)) continue;
    const item = orderedLessons[i];
    picks.push({
      id: String(item._id || item.id || ""),
      title: String(item.title || ""),
      slug: buildLessonSeoSlug(item),
      estimatedDurationMinutes: Number(item.estimatedDurationMinutes || 10),
      isLocked: Boolean(isCoursePremium || item.isPremium),
    });
  }
  return picks;
}

export const getPublicCourseWithLessonsBySlug = cache(async (rawSlug) => {
  const slug = decodeSlugParam(rawSlug);
  if (!slug) return null;

  if (process.env.MONGODB_URI) {
    try {
      await connectDB();
      const dbCourse = await Course.findOne({ slug, isPublished: true })
        .select(
          "title slug subtitle description thumbnailUrl level category isPremium price durationDays totalModules totalLessons updatedAt"
        )
        .maxTimeMS(SEO_QUERY_TIMEOUT_MS)
        .lean();

      if (dbCourse) {
        const [modules, lessons] = await Promise.all([
          Module.find({ courseId: dbCourse._id, isPublished: true })
            .sort({ order: 1, createdAt: 1 })
            .select("_id title description order")
            .maxTimeMS(SEO_QUERY_TIMEOUT_MS)
            .lean(),
          Lesson.find({ courseId: dbCourse._id, isPublished: true })
            .sort({ order: 1, createdAt: 1 })
            .select(
              "_id moduleId title subtitle description order estimatedDurationMinutes isPremium content updatedAt"
            )
            .maxTimeMS(SEO_QUERY_TIMEOUT_MS)
            .lean(),
        ]);

        const lessonsByModule = new Map();
        for (const les of lessons) {
          const mKey = String(les.moduleId);
          if (!lessonsByModule.has(mKey)) lessonsByModule.set(mKey, []);
          const isLocked = Boolean(dbCourse.isPremium || les.isPremium);
          const safePreviewBlocks = isLocked
            ? []
            : (Array.isArray(les.content) ? les.content : [])
                .filter((blk) => blk?.type === "text" && blk?.text)
                .slice(0, 1)
                .map((blk, idx) => ({
                  id: String(blk.id || idx),
                  type: "text",
                  title: String(blk.title || ""),
                  text: String(blk.text || "").slice(0, 420),
                }));
          lessonsByModule.get(mKey).push({
            id: String(les._id),
            title: String(les.title || ""),
            slug: buildLessonSeoSlug(les),
            subtitle: String(les.subtitle || ""),
            description: String(les.description || ""),
            order: Number(les.order ?? 1),
            estimatedDurationMinutes: Number(les.estimatedDurationMinutes || 10),
            isPremium: Boolean(les.isPremium),
            isLocked,
            content: safePreviewBlocks,
            updatedAt: les.updatedAt ? new Date(les.updatedAt).toISOString() : null,
          });
        }

        const formattedModules = modules.map((mod, idx) => ({
          id: String(mod._id),
          title: String(mod.title || ""),
          description: String(mod.description || ""),
          order: Number(mod.order ?? idx + 1),
          lessons: lessonsByModule.get(String(mod._id)) || [],
        }));

        const publishedLessonCount = formattedModules.reduce(
          (sum, mod) => sum + mod.lessons.length,
          0
        );

        return {
          course: {
            id: String(dbCourse._id),
            slug: String(dbCourse.slug || slug),
            title: String(dbCourse.title || ""),
            subtitle: String(dbCourse.subtitle || ""),
            description: String(dbCourse.description || ""),
            thumbnailUrl:
              String(dbCourse.thumbnailUrl || "") || "/images/courses/course-spoken-60.svg",
            level: String(dbCourse.level || "Beginner"),
            category: String(dbCourse.category || "General"),
            durationDays: Number(dbCourse.durationDays || 30),
            isPremium: Boolean(dbCourse.isPremium),
            price: Number(dbCourse.price || 0),
            totalModules: formattedModules.length,
            totalLessons: publishedLessonCount || Number(dbCourse.totalLessons || 0),
            updatedAt: dbCourse.updatedAt ? new Date(dbCourse.updatedAt).toISOString() : null,
            modules: formattedModules,
          },
        };
      }
    } catch {
      // fall through to starter courses
    }
  }

  const starterCourse = STARTER_COURSES.find((c) => c.slug === slug);
  if (!starterCourse) return null;
  return {
    course: {
      ...starterCourse,
      updatedAt: null,
    },
  };
});

export const getPublicCourseLessonBySlugs = cache(async (rawCourseSlug, rawLessonSlug) => {
  const courseSlug = decodeSlugParam(rawCourseSlug);
  const lessonSlug = decodeSlugParam(rawLessonSlug);
  if (!courseSlug || !lessonSlug) return null;

  if (process.env.MONGODB_URI) {
    try {
      await connectDB();
      const dbCourse = await Course.findOne({ slug: courseSlug, isPublished: true })
        .select("title slug subtitle description thumbnailUrl level category isPremium price durationDays updatedAt")
        .maxTimeMS(SEO_QUERY_TIMEOUT_MS)
        .lean();

      if (dbCourse) {
        const [modules, lessons] = await Promise.all([
          Module.find({ courseId: dbCourse._id, isPublished: true })
            .sort({ order: 1, createdAt: 1 })
            .select("_id title order")
            .maxTimeMS(SEO_QUERY_TIMEOUT_MS)
            .lean(),
          Lesson.find({ courseId: dbCourse._id, isPublished: true })
            .sort({ order: 1, createdAt: 1 })
            .select("_id moduleId title subtitle description order estimatedDurationMinutes isPremium updatedAt")
            .maxTimeMS(SEO_QUERY_TIMEOUT_MS)
            .lean(),
        ]);

        const modOrderMap = new Map(modules.map((m, idx) => [String(m._id), idx]));
        const modIds = new Set(modules.map((m) => String(m._id)));
        const orderedLessons = lessons
          .filter((l) => !modIds.size || modIds.has(String(l.moduleId)))
          .sort((a, b) => {
            const mDiff =
              (modOrderMap.get(String(a.moduleId)) ?? 0) -
              (modOrderMap.get(String(b.moduleId)) ?? 0);
            if (mDiff !== 0) return mDiff;
            return Number(a.order || 0) - Number(b.order || 0);
          });

        const idx = orderedLessons.findIndex(
          (l) =>
            buildLessonSeoSlug(l) === lessonSlug ||
            (mongoose.Types.ObjectId.isValid(lessonSlug) && String(l._id) === lessonSlug)
        );
        if (idx === -1) return null;

        const targetMeta = orderedLessons[idx];
        const isLocked = Boolean(dbCourse.isPremium || targetMeta.isPremium);
        let fullLesson = targetMeta;
        if (!isLocked) {
          fullLesson =
            (await Lesson.findById(targetMeta._id)
              .select("title subtitle description order estimatedDurationMinutes isPremium content updatedAt")
              .maxTimeMS(SEO_QUERY_TIMEOUT_MS)
              .lean()) || targetMeta;
        }

        const formatNeighbor = (l) =>
          l
            ? {
                id: String(l._id),
                title: String(l.title || ""),
                slug: buildLessonSeoSlug(l),
                isLocked: Boolean(dbCourse.isPremium || l.isPremium),
              }
            : null;

        return {
          course: {
            id: String(dbCourse._id),
            slug: String(dbCourse.slug || courseSlug),
            title: String(dbCourse.title || ""),
            subtitle: String(dbCourse.subtitle || ""),
            thumbnailUrl: String(dbCourse.thumbnailUrl || ""),
            level: String(dbCourse.level || "Beginner"),
            category: String(dbCourse.category || "General"),
            isPremium: Boolean(dbCourse.isPremium),
            price: Number(dbCourse.price || 0),
          },
          lesson: {
            id: String(fullLesson._id),
            title: String(fullLesson.title || ""),
            slug: buildLessonSeoSlug(fullLesson),
            subtitle: String(fullLesson.subtitle || ""),
            description: String(fullLesson.description || ""),
            order: Number(fullLesson.order ?? idx + 1),
            estimatedDurationMinutes: Number(fullLesson.estimatedDurationMinutes || 10),
            isPremium: Boolean(fullLesson.isPremium),
            isLocked,
            // Never leak paid lesson content blocks in unauthenticated SSR HTML
            content:
              isLocked || !Array.isArray(fullLesson.content)
                ? []
                : fullLesson.content
                    .slice()
                    .sort((a, b) => Number(a?.order || 0) - Number(b?.order || 0))
                    .map((b, i) => ({
                      id: String(b?.id || i),
                      type: String(b?.type || "text"),
                      title: String(b?.title || ""),
                      description: String(b?.description || ""),
                      url: b?.type === "pdf" ? "" : String(b?.url || ""),
                      text: String(b?.text || ""),
                      alt: String(b?.alt || ""),
                      isDownloadable: Boolean(b?.isDownloadable),
                    })),
            updatedAt: fullLesson.updatedAt ? new Date(fullLesson.updatedAt).toISOString() : null,
          },
          prevLesson: idx > 0 ? formatNeighbor(orderedLessons[idx - 1]) : null,
          nextLesson: idx + 1 < orderedLessons.length ? formatNeighbor(orderedLessons[idx + 1]) : null,
          relatedLessons: buildRelatedLessons(
            orderedLessons,
            idx,
            idx > 0 ? idx - 1 : -1,
            idx + 1 < orderedLessons.length ? idx + 1 : -1,
            dbCourse.isPremium
          ),
        };
      }
    } catch {
      // fall through to starter courses
    }
  }

  const starterCourse = STARTER_COURSES.find((c) => c.slug === courseSlug);
  if (!starterCourse) return null;
  const flat = [];
  for (const mod of starterCourse.modules || []) {
    for (const les of mod.lessons || []) {
      flat.push(formatStarterLesson(les, flat.length + 1));
    }
  }
  const idx = flat.findIndex((l) => l.slug === lessonSlug || l.id === lessonSlug);
  if (idx === -1) return null;
  const target = flat[idx];
  const isLocked = Boolean(starterCourse.isPremium || target.isPremium);

  return {
    course: {
      id: String(starterCourse.id || ""),
      slug: String(starterCourse.slug || courseSlug),
      title: String(starterCourse.title || ""),
      subtitle: String(starterCourse.subtitle || ""),
      thumbnailUrl: String(starterCourse.thumbnailUrl || ""),
      level: String(starterCourse.level || "Beginner"),
      category: String(starterCourse.category || "General"),
      isPremium: Boolean(starterCourse.isPremium),
      price: Number(starterCourse.price || 0),
    },
    lesson: {
      ...target,
      isLocked,
      content: isLocked ? [] : target.content,
      updatedAt: null,
    },
    prevLesson:
      idx > 0
        ? {
            id: flat[idx - 1].id,
            title: flat[idx - 1].title,
            slug: flat[idx - 1].slug,
            isLocked: Boolean(starterCourse.isPremium || flat[idx - 1].isPremium),
          }
        : null,
    nextLesson:
      idx + 1 < flat.length
        ? {
            id: flat[idx + 1].id,
            title: flat[idx + 1].title,
            slug: flat[idx + 1].slug,
            isLocked: Boolean(starterCourse.isPremium || flat[idx + 1].isPremium),
          }
        : null,
    relatedLessons: buildRelatedLessons(
      flat,
      idx,
      idx > 0 ? idx - 1 : -1,
      idx + 1 < flat.length ? idx + 1 : -1,
      starterCourse.isPremium
    ),
  };
});

export async function getPublicCourseStaticParams() {
  const slugs = new Set(STARTER_COURSES.map((c) => c.slug).filter(Boolean));
  if (process.env.MONGODB_URI) {
    try {
      await connectDB();
      const rows = await Course.find({ isPublished: true })
        .select("slug")
        .limit(500)
        .maxTimeMS(SEO_QUERY_TIMEOUT_MS)
        .lean();
      for (const row of rows) {
        if (row?.slug) slugs.add(String(row.slug));
      }
    } catch {
      // fall back to starter slugs
    }
  }
  return Array.from(slugs).map((slug) => ({ slug }));
}

export async function getPublicLessonStaticParams() {
  const pairs = new Map();
  for (const starter of STARTER_COURSES) {
    if (!starter?.slug) continue;
    for (const mod of starter.modules || []) {
      for (const les of mod.lessons || []) {
        const lessonSlug = buildLessonSeoSlug(les);
        if (lessonSlug) {
          pairs.set(`${starter.slug}/${lessonSlug}`, {
            slug: starter.slug,
            lessonSlug,
          });
        }
      }
    }
  }

  if (process.env.MONGODB_URI) {
    try {
      await connectDB();
      const courses = await Course.find({ isPublished: true })
        .select("_id slug")
        .limit(200)
        .maxTimeMS(SEO_QUERY_TIMEOUT_MS)
        .lean();
      if (courses.length > 0) {
        const slugById = new Map(courses.map((c) => [String(c._id), String(c.slug)]));
        const lessons = await Lesson.find({
          courseId: { $in: courses.map((c) => c._id) },
          isPublished: true,
        })
          .select("courseId title")
          .limit(500)
          .maxTimeMS(SEO_QUERY_TIMEOUT_MS)
          .lean();
        for (const les of lessons) {
          const cSlug = slugById.get(String(les.courseId));
          const lSlug = buildLessonSeoSlug(les);
          if (cSlug && lSlug) {
            pairs.set(`${cSlug}/${lSlug}`, { slug: cSlug, lessonSlug: lSlug });
          }
        }
      }
    } catch {
      // fall back to starter lesson params
    }
  }
  return Array.from(pairs.values());
}

export async function getPublicWordStaticParams() {
  if (!process.env.MONGODB_URI) return [];
  try {
    await connectDB();
    const rows = await Vocabulary.find({ isPublished: true })
      .sort({ sortOrder: 1 })
      .select("slug word")
      .limit(300)
      .maxTimeMS(SEO_QUERY_TIMEOUT_MS)
      .lean();
    const slugs = new Set();
    for (const row of rows) {
      const slug = row?.slug || slugifySeoText(row?.word, row?._id);
      if (slug) slugs.add(String(slug));
    }
    return Array.from(slugs).map((slug) => ({ slug }));
  } catch {
    return [];
  }
}

export async function getPublicPassageStaticParams() {
  const slugs = new Set(
    STARTER_READING_PASSAGES.map((p) => p.slug || slugifySeoText(p.title, p.id)).filter(Boolean)
  );
  if (process.env.MONGODB_URI) {
    try {
      await connectDB();
      const rows = await ReadingPassage.find({ isPublished: true })
        .sort({ sortOrder: 1 })
        .select("slug title")
        .limit(300)
        .maxTimeMS(SEO_QUERY_TIMEOUT_MS)
        .lean();
      for (const row of rows) {
        const slug = row?.slug || slugifySeoText(row?.title, row?._id);
        if (slug) slugs.add(String(slug));
      }
    } catch {
      // fall back to starter passage slugs
    }
  }
  return Array.from(slugs).map((slug) => ({ slug }));
}

export async function getPublicPatternStaticParams() {
  if (!process.env.MONGODB_URI) return [];
  try {
    await connectDB();
    const rows = await Pattern.find({})
      .sort({ order: 1 })
      .select("title")
      .limit(300)
      .maxTimeMS(SEO_QUERY_TIMEOUT_MS)
      .lean();
    const slugs = new Set();
    for (const row of rows) {
      const slug = buildPatternSeoSlug(row);
      if (slug) slugs.add(slug);
    }
    return Array.from(slugs).map((slug) => ({ slug }));
  } catch {
    return [];
  }
}
