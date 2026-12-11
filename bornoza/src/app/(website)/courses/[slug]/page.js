import React, { cache } from "react";
import { PublicCourseDetailPage } from "@/features/website/PublicWebsitePages";
import { STARTER_COURSES } from "@/data/starterContent";
import { SITE_URL } from "@/constants/seo";
import { connectDB } from "@/lib/db/mongoose";
import Course from "@/models/Course";
import { getServerPublicCatalog } from "@/modules/public/publicCatalog.service";
import { buildCourseJsonLd, buildPublicMetadata } from "@/lib/seoMetadata";

export const revalidate = 300;

const resolveCourseBySlug = cache(async (slug) => {
  const starterMatch = STARTER_COURSES.find((c) => c.slug === slug) || null;
  if (process.env.MONGODB_URI && slug) {
    try {
      await connectDB();
      const dbCourse = await Course.findOne({ slug, isPublished: true })
        .select("title subtitle description thumbnailUrl level isPaid priceBdt")
        .lean();
      if (dbCourse) {
        return dbCourse;
      }
    } catch {
      // ignore and fall back to starter catalog
    }
  }
  return starterMatch;
});

export async function generateMetadata({ params }) {
  const resolved = await params;
  const slug = String(resolved?.slug || "");
  const matched = await resolveCourseBySlug(slug);

  if (!matched) {
    return buildPublicMetadata("/courses", {
      canonicalPath: `/courses/${slug}`,
    });
  }

  return buildPublicMetadata("/courses", {
    title: `${matched.title} | Bornoza Courses`,
    description: matched.subtitle || matched.description || undefined,
    canonicalPath: `/courses/${slug}`,
    image: matched.thumbnailUrl?.startsWith("http") ? matched.thumbnailUrl : undefined,
  });
}

export default async function Page({ params }) {
  const resolved = await params;
  const slug = String(resolved?.slug || "");
  const [initialCatalog, matchedCourse] = await Promise.all([
    getServerPublicCatalog(),
    resolveCourseBySlug(slug),
  ]);
  const courseTitle = matchedCourse?.title || slug || "Course Details";
  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Bornoza Home",
        item: `${SITE_URL}/`,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Courses",
        item: `${SITE_URL}/courses`,
      },
      {
        "@type": "ListItem",
        position: 3,
        name: courseTitle,
        item: `${SITE_URL}/courses/${slug}`,
      },
    ],
  };
  const courseLd = buildCourseJsonLd(matchedCourse, slug);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
      />
      {courseLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(courseLd) }}
        />
      )}
      <PublicCourseDetailPage slug={slug} initialCatalog={initialCatalog} />
    </>
  );
}
