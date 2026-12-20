import React from "react";
import { notFound } from "next/navigation";
import { PatternSeoDetailView } from "@/features/seo/SeoDetailViews";
import { getPublicPatternBySlug, getPublicPatternStaticParams } from "@/lib/seoContent";
import {
  buildDetailBreadcrumbJsonLd,
  buildPatternJsonLd,
  buildPublicMetadata,
} from "@/lib/seoMetadata";
import { buildPatternSeoPath, serializeJsonLd } from "@/lib/seoSlugs";

export const revalidate = 300;

export async function generateStaticParams() {
  return getPublicPatternStaticParams();
}

export async function generateMetadata({ params }) {
  const resolved = await params;
  const slug = String(resolved?.slug || "");
  const data = await getPublicPatternBySlug(slug);
  if (!data?.pattern) {
    return buildPublicMetadata("/sentence-patterns", {
      title: "Pattern Not Found | Bornoza Patterns",
      canonicalPath: `/patterns/${encodeURIComponent(slug)}`,
      noindex: true,
    });
  }
  const { pattern } = data;
  const canonicalPath = buildPatternSeoPath(pattern);
  const desc = pattern.isPremium
    ? `${pattern.title} — ${pattern.meaning}. Unlock full Bangla explanation and example sentences on Bornoza.`
    : `${pattern.title} — ${pattern.meaning}. ${pattern.explanation ? pattern.explanation.slice(0, 120) : "Practice spoken English with audio and Bangla examples on Bornoza."}`;
  return buildPublicMetadata("/sentence-patterns", {
    title: `${pattern.title} (${pattern.level} Spoken Pattern) | Bornoza`,
    description: desc,
    keywords: `${pattern.title}, ${pattern.title} Bangla meaning, spoken English pattern ${pattern.level}, Bornoza sentence patterns`,
    canonicalPath,
  });
}

export default async function Page({ params }) {
  const resolved = await params;
  const slug = String(resolved?.slug || "");
  const data = await getPublicPatternBySlug(slug);
  if (!data?.pattern) {
    notFound();
  }
  const { pattern, position, totalPatterns, prevPattern, nextPattern } = data;
  const canonicalPath = buildPatternSeoPath(pattern);
  const breadcrumbLd = buildDetailBreadcrumbJsonLd([
    { name: "Bornoza Home", url: "/" },
    { name: "Spoken Patterns", url: "/patterns" },
    { name: pattern.title, url: canonicalPath },
  ]);
  const patternLd = buildPatternJsonLd(pattern);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbLd) }}
      />
      {patternLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(patternLd) }}
        />
      )}
      <PatternSeoDetailView
        pattern={pattern}
        position={position}
        totalPatterns={totalPatterns}
        prevPattern={prevPattern}
        nextPattern={nextPattern}
      />
    </>
  );
}
