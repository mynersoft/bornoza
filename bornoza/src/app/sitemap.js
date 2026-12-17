import { PUBLIC_SEO_ROUTES, SITE_URL } from "../constants/seo.js";
import { STARTER_COURSES } from "../data/starterContent.js";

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
    }
  }

  if (process.env.MONGODB_URI) {
    try {
      const [{ connectDB }, { default: Course }] = await Promise.all([
        import("../lib/connectDB.js"),
        import("../models/Course.js"),
      ]);
      await connectDB();
      const published = await Course.find({ isPublished: true })
        .select("slug updatedAt")
        .lean();
      for (const course of published) {
        if (!course?.slug) continue;
        const coursePath = `/courses/${course.slug}`;
        entries.set(coursePath, {
          url: `${SITE_URL}${coursePath}`,
          lastModified: course.updatedAt ? new Date(course.updatedAt) : now,
          changeFrequency: "weekly",
          priority: 0.85,
        });
      }
    } catch {
      // Fall back gracefully to static public routes + starter course slugs
    }
  }

  return Array.from(entries.values());
}
