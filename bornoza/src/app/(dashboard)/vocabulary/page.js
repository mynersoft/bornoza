import React from "react";
import { VocabularyPage } from "@/features/dashboard/VocabularyPage";
import {
  buildBreadcrumbJsonLd,
  buildPublicMetadata,
  buildWebPageJsonLd,
} from "@/lib/seoMetadata";
import { serializeJsonLd } from "@/lib/seoSlugs";

export const metadata = buildPublicMetadata("/vocabulary");

export default function Page() {
  const breadcrumbLd = buildBreadcrumbJsonLd("/vocabulary");
  const webPageLd = buildWebPageJsonLd("/vocabulary", "CollectionPage");

  return (
    <>
      {breadcrumbLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbLd) }}
        />
      )}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(webPageLd) }}
      />
      <VocabularyPage />
    </>
  );
}
