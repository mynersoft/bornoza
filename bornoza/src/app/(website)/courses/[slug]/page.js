import React from "react";
import { PublicCourseDetailPage } from "@/features/website/PublicWebsitePages";
import { STARTER_COURSES } from "@/data/starterContent";
import { SITE_URL } from "@/constants/seo";
import { connectDB } from "@/lib/db/mongoose";
import Course from "@/models/Course";
import { getServerPublicCatalog } from "@/modules/public/publicCatalog.service";
import { buildPublicMetadata } from "@/lib/seoMetadata";

export const revalidate = 300;

export async function generateMetadata({ params }) {
  const resolved = await params;
  const slug = String(resolved?.slug || "");
  let matched = STARTER_COURSES.find((c) => c.slug === slug) || null;

  if (process.env.MONGODB_URI && slug) {
    try {
      await connectDB();
      const dbCourse = await Course.findOne({ slug, isPublished: true })
        .select("title subtitle description thumbnailUrl")
        .lean();
      if (dbCourse) {
        matched = dbCourse;
      }
    } catch {
      // ignore and fall back to starter catalog
    }
  }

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
  const initialCatalog = await getServerPublicCatalog();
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
        name: slug || "Course Details",
        item: `${SITE_URL}/courses/${slug}`,
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
      />
      <PublicCourseDetailPage slug={slug} initialCatalog={initialCatalog} />
    </>
  );
}
