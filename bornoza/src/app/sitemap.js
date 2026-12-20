import { PUBLIC_SEO_ROUTES, SITE_URL } from "../constants/seo.js";
import { STARTER_COURSES, STARTER_READING_PASSAGES } from "../data/starterContent.js";
import { buildLessonSeoSlug, buildPatternSeoSlug, slugifySeoText } from "../lib/seoSlugs.js";

export const revalidate = 3600;

export default async function sitemap() {
  const now = new Date();
  const entries = new Map();

  for (const route of PUBLIC_SEO_ROUTES) {
    const cleanPath = route === "/" ? "" : route;
    entries.set(route, {
      url: `${SITE_URL}${cleanPath || "/"}`,
      lastModified: now,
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
    });
  }

  for (const starter of STARTER_COURSES) {
    if (starter?.slug) {
      const coursePath = `/courses/${starter.slug}`;
      entries.set(coursePath, {
        url: `${SITE_URL}${coursePath}`,
        lastModified: now,
        changeFrequency: "weekly",
        priority: 0.8,
      });
      for (const mod of starter.modules || []) {
        for (const les of mod.lessons || []) {
          const lessonSlug = buildLessonSeoSlug(les);
          if (!lessonSlug) continue;
          const lessonPath = `/courses/${starter.slug}/${lessonSlug}`;
          entries.set(lessonPath, {
            url: `${SITE_URL}${lessonPath}`,
            lastModified: now,
            changeFrequency: "weekly",
            priority: 0.7,
          });
        }
      }
    }
  }

  for (const passage of STARTER_READING_PASSAGES) {
    const slug = passage?.slug || slugifySeoText(passage?.title, passage?.id);
    if (!slug) continue;
    const pPath = `/reading/${slug}`;
    entries.set(pPath, {
      url: `${SITE_URL}${pPath}`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.7,
    });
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
        const coursePath = `/courses/${course.slug}`;
        entries.set(coursePath, {
          url: `${SITE_URL}${coursePath}`,
          lastModified: course.updatedAt ? new Date(course.updatedAt) : now,
          changeFrequency: "weekly",
          priority: 0.85,
        });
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
          const lessonPath = `/courses/${courseSlug}/${lessonSlug}`;
          entries.set(lessonPath, {
            url: `${SITE_URL}${lessonPath}`,
            lastModified: les.updatedAt ? new Date(les.updatedAt) : now,
            changeFrequency: "weekly",
            priority: 0.72,
          });
        }
      }

      for (const word of publishedWords) {
        const slug = word?.slug || slugifySeoText(word?.word, word?._id);
        if (!slug) continue;
        const wordPath = `/vocabulary/${slug}`;
        entries.set(wordPath, {
          url: `${SITE_URL}${wordPath}`,
          lastModified: word.updatedAt ? new Date(word.updatedAt) : now,
          changeFrequency: "monthly",
          priority: 0.7,
        });
      }

      for (const passage of publishedPassages) {
        const slug = passage?.slug || slugifySeoText(passage?.title, passage?._id);
        if (!slug) continue;
        const pPath = `/reading/${slug}`;
        entries.set(pPath, {
          url: `${SITE_URL}${pPath}`,
          lastModified: passage.updatedAt ? new Date(passage.updatedAt) : now,
          changeFrequency: "monthly",
          priority: 0.75,
        });
      }

      for (const pat of publishedPatterns) {
        const slug = buildPatternSeoSlug(pat);
        if (!slug) continue;
        const patPath = `/patterns/${slug}`;
        entries.set(patPath, {
          url: `${SITE_URL}${patPath}`,
          lastModified: pat.updatedAt ? new Date(pat.updatedAt) : now,
          changeFrequency: "monthly",
          priority: pat.isPremium ? 0.6 : 0.75,
        });
      }
    } catch {
      // Fall back gracefully to static public routes + starter course/passage slugs
    }
  }

  return Array.from(entries.values());
}
