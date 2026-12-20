import React from "react";
import { notFound } from "next/navigation";
import { LessonSeoDetailView } from "@/features/seo/SeoDetailViews";
import {
  getPublicCourseLessonBySlugs,
  getPublicLessonStaticParams,
} from "@/lib/seoContent";
import {
  buildDetailBreadcrumbJsonLd,
  buildLessonJsonLd,
  buildPublicMetadata,
} from "@/lib/seoMetadata";
import { buildCourseSeoPath, buildLessonSeoPath, serializeJsonLd } from "@/lib/seoSlugs";

export const revalidate = 300;

export async function generateStaticParams() {
  return getPublicLessonStaticParams();
}

export async function generateMetadata({ params }) {
  const resolved = await params;
  const courseSlug = String(resolved?.slug || "");
  const lessonSlug = String(resolved?.lessonSlug || "");
  const data = await getPublicCourseLessonBySlugs(courseSlug, lessonSlug);
  if (!data?.course || !data?.lesson) {
    return buildPublicMetadata("/courses", {
      title: "Lesson Not Found | Bornoza Courses",
      canonicalPath: `/courses/${encodeURIComponent(courseSlug)}/${encodeURIComponent(lessonSlug)}`,
      noindex: true,
    });
  }
  const { course, lesson } = data;
  const canonicalPath = buildLessonSeoPath(course, lesson);
  return buildPublicMetadata("/courses", {
    title: `${lesson.title} — ${course.title} | Bornoza`,
    description:
      lesson.subtitle ||
      lesson.description ||
      `Learn "${lesson.title}" inside ${course.title} on Bornoza with Bangla-friendly notes.`,
    keywords: `${lesson.title}, ${course.title}, Bornoza courses, English lesson Bangladesh`,
    canonicalPath,
    image: course.thumbnailUrl?.startsWith("http") ? course.thumbnailUrl : undefined,
  });
}

export default async function Page({ params }) {
  const resolved = await params;
  const courseSlug = String(resolved?.slug || "");
  const lessonSlug = String(resolved?.lessonSlug || "");
  const data = await getPublicCourseLessonBySlugs(courseSlug, lessonSlug);
  if (!data?.course || !data?.lesson) {
    notFound();
  }
  const { course, lesson, prevLesson, nextLesson, relatedLessons } = data;
  const coursePath = buildCourseSeoPath(course);
  const lessonPath = buildLessonSeoPath(course, lesson);
  const breadcrumbLd = buildDetailBreadcrumbJsonLd([
    { name: "Bornoza Home", url: "/" },
    { name: "Courses", url: "/courses" },
    { name: course.title, url: coursePath },
    { name: lesson.title, url: lessonPath },
  ]);
  const lessonLd = buildLessonJsonLd(course, lesson, course.slug, lesson.slug);

  return (
    <div className="min-h-screen bg-[#F8FAF9] text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbLd) }}
      />
      {lessonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(lessonLd) }}
        />
      )}
      <LessonSeoDetailView
        course={course}
        lesson={lesson}
        prevLesson={prevLesson}
        nextLesson={nextLesson}
        relatedLessons={relatedLessons}
      />
    </div>
  );
}
