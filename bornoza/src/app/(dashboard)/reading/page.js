import React from "react";
import { ReadingPage } from "@/features/dashboard/ReadingPage";
import {
  buildBreadcrumbJsonLd,
  buildPublicMetadata,
  buildWebPageJsonLd,
} from "@/lib/seoMetadata";
import { serializeJsonLd } from "@/lib/seoSlugs";

export const metadata = buildPublicMetadata("/reading");

export default function Page() {
  const breadcrumbLd = buildBreadcrumbJsonLd("/reading");
  const webPageLd = buildWebPageJsonLd("/reading", "CollectionPage");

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
      <ReadingPage />
    </>
  );
}
