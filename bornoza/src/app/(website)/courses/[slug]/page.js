import React from "react";
import { notFound } from "next/navigation";
import { PublicCourseDetailPage } from "@/features/website/PublicWebsitePages";
import { getServerPublicCatalog } from "@/lib/publicCatalog";
import {
  getPublicCourseStaticParams,
  getPublicCourseWithLessonsBySlug,
} from "@/lib/seoContent";
import {
  buildCourseJsonLd,
  buildDetailBreadcrumbJsonLd,
  buildPublicMetadata,
} from "@/lib/seoMetadata";
import { buildCourseSeoPath, serializeJsonLd } from "@/lib/seoSlugs";

export const revalidate = 300;

export async function generateStaticParams() {
  return getPublicCourseStaticParams();
}

export async function generateMetadata({ params }) {
  const resolved = await params;
  const slug = String(resolved?.slug || "");
  const data = await getPublicCourseWithLessonsBySlug(slug);
  const matched = data?.course || null;

  if (!matched) {
    return buildPublicMetadata("/courses", {
      title: "Course Not Found | Bornoza Courses",
      canonicalPath: `/courses/${encodeURIComponent(slug)}`,
      noindex: true,
    });
  }

  return buildPublicMetadata("/courses", {
    title: `${matched.title} | Bornoza Courses`,
    description: matched.subtitle || matched.description || undefined,
    canonicalPath: buildCourseSeoPath(matched),
    image: matched.thumbnailUrl?.startsWith("http") ? matched.thumbnailUrl : undefined,
  });
}

export default async function Page({ params }) {
  const resolved = await params;
  const slug = String(resolved?.slug || "");
  const [initialCatalog, courseData] = await Promise.all([
    getServerPublicCatalog(),
    getPublicCourseWithLessonsBySlug(slug),
  ]);
  const matchedCourse = courseData?.course || null;
  if (!matchedCourse) {
    notFound();
  }

  const coursePath = buildCourseSeoPath(matchedCourse);
  const breadcrumbLd = buildDetailBreadcrumbJsonLd([
    { name: "Bornoza Home", url: "/" },
    { name: "Courses", url: "/courses" },
    { name: matchedCourse.title, url: coursePath },
  ]);
  const courseLd = buildCourseJsonLd(matchedCourse, matchedCourse.slug || slug);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbLd) }}
      />
      {courseLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(courseLd) }}
        />
      )}
      <PublicCourseDetailPage
        slug={matchedCourse.slug || slug}
        initialCatalog={initialCatalog}
        initialCourseDetail={matchedCourse}
      />
    </>
  );
}
