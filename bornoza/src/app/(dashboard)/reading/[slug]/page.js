import React from "react";
import { notFound } from "next/navigation";
import { PassageSeoDetailView } from "@/features/seo/SeoDetailViews";
import { getPublicPassageBySlug, getPublicPassageStaticParams } from "@/lib/seoContent";
import {
  buildDetailBreadcrumbJsonLd,
  buildPublicMetadata,
  buildReadingPassageJsonLd,
} from "@/lib/seoMetadata";
import { buildPassageSeoPath, serializeJsonLd } from "@/lib/seoSlugs";

export const revalidate = 300;

export async function generateStaticParams() {
  return getPublicPassageStaticParams();
}

export async function generateMetadata({ params }) {
  const resolved = await params;
  const slug = String(resolved?.slug || "");
  const data = await getPublicPassageBySlug(slug);
  if (!data?.passage) {
    return buildPublicMetadata("/reading-practice", {
      title: "Passage Not Found | Bornoza Reading",
      canonicalPath: `/reading/${encodeURIComponent(slug)}`,
      noindex: true,
    });
  }
  const { passage } = data;
  const canonicalPath = buildPassageSeoPath(passage);
  const snippet = (passage.englishText || "").replace(/\s+/g, " ").trim().slice(0, 150);
  return buildPublicMetadata("/reading-practice", {
    title: `${passage.title} (${passage.level} Reading Practice) | Bornoza`,
    description: snippet
      ? `${snippet}... Practice with audio, Bangla translation & key vocabulary.`
      : `Read "${passage.title}" (${passage.level}) with sentence audio and Bangla translation on Bornoza.`,
    keywords: `${passage.title}, ${passage.level} English reading passage, English reading Bangla translation, Bornoza reading practice`,
    canonicalPath,
  });
}

export default async function Page({ params }) {
  const resolved = await params;
  const slug = String(resolved?.slug || "");
  const data = await getPublicPassageBySlug(slug);
  if (!data?.passage) {
    notFound();
  }
  const { passage, prevPassage, nextPassage } = data;
  const canonicalPath = buildPassageSeoPath(passage);
  const breadcrumbLd = buildDetailBreadcrumbJsonLd([
    { name: "Bornoza Home", url: "/" },
    { name: "Reading Practice", url: "/reading" },
    { name: passage.title, url: canonicalPath },
  ]);
  const articleLd = buildReadingPassageJsonLd(passage);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbLd) }}
      />
      {articleLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(articleLd) }}
        />
      )}
      <PassageSeoDetailView
        passage={passage}
        prevPassage={prevPassage}
        nextPassage={nextPassage}
      />
    </>
  );
}
