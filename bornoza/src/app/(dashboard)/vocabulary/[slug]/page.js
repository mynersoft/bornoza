import React from "react";
import { notFound } from "next/navigation";
import { WordSeoDetailView } from "@/features/seo/SeoDetailViews";
import { getPublicWordBySlug, getPublicWordStaticParams } from "@/lib/seoContent";
import {
  buildDetailBreadcrumbJsonLd,
  buildPublicMetadata,
  buildVocabularyWordJsonLd,
} from "@/lib/seoMetadata";
import { buildWordSeoPath, serializeJsonLd } from "@/lib/seoSlugs";

export const revalidate = 300;

export async function generateStaticParams() {
  return getPublicWordStaticParams();
}

export async function generateMetadata({ params }) {
  const resolved = await params;
  const slug = String(resolved?.slug || "");
  const data = await getPublicWordBySlug(slug);
  if (!data?.word) {
    return buildPublicMetadata("/vocabulary-builder", {
      title: "Word Not Found | Bornoza Vocabulary",
      canonicalPath: `/vocabulary/${encodeURIComponent(slug)}`,
      noindex: true,
    });
  }
  const { word } = data;
  const canonicalPath = buildWordSeoPath(word);
  const examplePreview = word.examples?.[0]?.en ? ` Example: "${word.examples[0].en}"` : "";
  return buildPublicMetadata("/vocabulary-builder", {
    title: `${word.word} Meaning in Bangla (${word.level} ${word.partOfSpeech}) | Bornoza`,
    description: `${word.word} অর্থ বাংলায়: ${word.meaning}.${word.pronunciation ? ` Pronunciation: /${word.pronunciation}/.` : ""}${examplePreview}`,
    keywords: `${word.word} meaning in Bangla, ${word.word} Bengali meaning, ${word.word} pronunciation, ${word.word} examples, Bornoza vocabulary`,
    canonicalPath,
    image: word.imageUrl?.startsWith("http") ? word.imageUrl : undefined,
  });
}

export default async function Page({ params }) {
  const resolved = await params;
  const slug = String(resolved?.slug || "");
  const data = await getPublicWordBySlug(slug);
  if (!data?.word) {
    notFound();
  }
  const { word, prevWord, nextWord } = data;
  const canonicalPath = buildWordSeoPath(word);
  const breadcrumbLd = buildDetailBreadcrumbJsonLd([
    { name: "Bornoza Home", url: "/" },
    { name: "Vocabulary", url: "/vocabulary" },
    { name: word.word, url: canonicalPath },
  ]);
  const termLd = buildVocabularyWordJsonLd(word);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbLd) }}
      />
      {termLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(termLd) }}
        />
      )}
      <WordSeoDetailView word={word} prevWord={prevWord} nextWord={nextWord} />
    </>
  );
}
