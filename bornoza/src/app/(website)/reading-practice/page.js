import React from "react";
import { PublicReadingPage } from "@/features/website/PublicWebsitePages";
import {
  buildBreadcrumbJsonLd,
  buildPublicMetadata,
  buildWebPageJsonLd,
} from "@/lib/seoMetadata";
import { serializeJsonLd } from "@/lib/seoSlugs";

export const metadata = buildPublicMetadata("/reading-practice");

export default function Page() {
  const breadcrumbLd = buildBreadcrumbJsonLd("/reading-practice");
  const webPageLd = buildWebPageJsonLd("/reading-practice");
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
      <PublicReadingPage />
    </>
  );
}
