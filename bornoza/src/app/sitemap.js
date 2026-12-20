import { PUBLIC_SEO_ROUTES, SITE_URL } from "../constants/seo.js";
import { STARTER_COURSES, STARTER_READING_PASSAGES } from "../data/starterContent.js";
import { buildLessonSeoSlug, buildPatternSeoSlug, slugifySeoText } from "../lib/seoSlugs.js";

export const revalidate = 3600;

function toValidDate(value) {
  if (!value) return undefined;
  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

function buildEntry(pathname, { changeFrequency, priority, lastModified } = {}) {
  const cleanPath = pathname === "/" ? "" : pathname;
  const entry = {
    url: `${SITE_URL}${cleanPath || "/"}`,
    changeFrequency,
    priority,
  };
  const validDate = toValidDate(lastModified);
  if (validDate) {
    entry.lastModified = validDate;
  }
  return entry;
}

export default async function sitemap() {
  const entries = new Map();

  for (const route of PUBLIC_SEO_ROUTES) {
    entries.set(
      route,
      buildEntry(route, {
        changeFrequency:
          route === "/" ||
          route === "/courses" ||
          route === "/bornoza-talk" ||
          route === "/listening"
            ? "daily"
            : "weekly",
        priority:
          route === "/"
            ? 1.0
            : route === "/courses" ||
                route === "/bornoza-talk" ||
                route === "/listening" ||
                route === "/download"
              ? 0.9
              : 0.8,
      })
    );
  }

  for (const starter of STARTER_COURSES) {
    if (!starter?.slug) continue;
    const coursePath = `/courses/${encodeURIComponent(starter.slug)}`;
    entries.set(
      coursePath,
      buildEntry(coursePath, {
        changeFrequency: "weekly",
        priority: 0.8,
      })
    );
    for (const mod of starter.modules || []) {
      for (const les of mod.lessons || []) {
        const lessonSlug = buildLessonSeoSlug(les);
        if (!lessonSlug) continue;
        const lessonPath = `/courses/${encodeURIComponent(starter.slug)}/${encodeURIComponent(lessonSlug)}`;
        entries.set(
          lessonPath,
          buildEntry(lessonPath, {
            changeFrequency: "weekly",
            priority: 0.7,
          })
        );
      }
    }
  }

  for (const passage of STARTER_READING_PASSAGES) {
    const slug = passage?.slug || slugifySeoText(passage?.title, passage?.id);
    if (!slug) continue;
    const pPath = `/reading/${encodeURIComponent(slug)}`;
    entries.set(
      pPath,
      buildEntry(pPath, {
        changeFrequency: "monthly",
        priority: 0.7,
      })
    );
  }

  if (process.env.MONGODB_URI) {
    try {
      const [
        { connectDB },
        { default: Course },
        { default: Lesson },
        { default: Vocabulary },
        { default: ReadingPassage },
        { default: Pattern },
      ] = await Promise.all([
        import("../lib/connectDB.js"),
        import("../models/Course.js"),
        import("../models/Lesson.js"),
        import("../models/Vocabulary.js"),
        import("../models/ReadingPassage.js"),
        import("../models/Pattern.js"),
      ]);
      await connectDB();

      const [publishedCourses, publishedWords, publishedPassages, publishedPatterns] =
        await Promise.all([
          Course.find({ isPublished: true }).select("_id slug updatedAt").lean(),
          Vocabulary.find({ isPublished: true })
            .sort({ sortOrder: 1 })
            .limit(5000)
            .select("slug word updatedAt")
            .lean(),
          ReadingPassage.find({ isPublished: true })
            .sort({ sortOrder: 1 })
            .limit(2000)
            .select("slug title updatedAt")
            .lean(),
          Pattern.find({})
            .sort({ order: 1 })
            .limit(2000)
            .select("title isPremium updatedAt")
            .lean(),
        ]);

      const courseSlugById = new Map();
      for (const course of publishedCourses) {
        if (!course?.slug) continue;
        courseSlugById.set(String(course._id), course.slug);
        const coursePath = `/courses/${encodeURIComponent(course.slug)}`;
        entries.set(
          coursePath,
          buildEntry(coursePath, {
            lastModified: course.updatedAt,
            changeFrequency: "weekly",
            priority: 0.85,
          })
        );
      }

      if (publishedCourses.length > 0) {
        const publishedLessons = await Lesson.find({
          courseId: { $in: publishedCourses.map((c) => c._id) },
          isPublished: true,
        })
          .limit(5000)
          .select("courseId title updatedAt")
          .lean();
        for (const les of publishedLessons) {
          const courseSlug = courseSlugById.get(String(les.courseId));
          const lessonSlug = buildLessonSeoSlug(les);
          if (!courseSlug || !lessonSlug) continue;
          const lessonPath = `/courses/${encodeURIComponent(courseSlug)}/${encodeURIComponent(lessonSlug)}`;
          entries.set(
            lessonPath,
            buildEntry(lessonPath, {
              lastModified: les.updatedAt,
              changeFrequency: "weekly",
              priority: 0.72,
            })
          );
        }
      }

      for (const word of publishedWords) {
        const slug = word?.slug || slugifySeoText(word?.word, word?._id);
        if (!slug) continue;
        const wordPath = `/vocabulary/${encodeURIComponent(slug)}`;
        entries.set(
          wordPath,
          buildEntry(wordPath, {
            lastModified: word.updatedAt,
            changeFrequency: "monthly",
            priority: 0.7,
          })
        );
      }

      for (const passage of publishedPassages) {
        const slug = passage?.slug || slugifySeoText(passage?.title, passage?._id);
        if (!slug) continue;
        const pPath = `/reading/${encodeURIComponent(slug)}`;
        entries.set(
          pPath,
          buildEntry(pPath, {
            lastModified: passage.updatedAt,
            changeFrequency: "monthly",
            priority: 0.75,
          })
        );
      }

      for (const pat of publishedPatterns) {
        const slug = buildPatternSeoSlug(pat);
        if (!slug) continue;
        const patPath = `/patterns/${encodeURIComponent(slug)}`;
        entries.set(
          patPath,
          buildEntry(patPath, {
            lastModified: pat.updatedAt,
            changeFrequency: "monthly",
            priority: pat.isPremium ? 0.6 : 0.75,
          })
        );
      }
    } catch {
      // Fall back gracefully to static public routes + starter course/passage slugs
    }
  }

  return Array.from(entries.values());
}
