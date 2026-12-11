import React from "react";
import { PublicReadingPage } from "@/features/website/PublicWebsitePages";
import {
  buildBreadcrumbJsonLd,
  buildPublicMetadata,
  buildWebPageJsonLd,
} from "@/lib/seoMetadata";

export const metadata = buildPublicMetadata("/reading-practice");

export default function Page() {
  const breadcrumbLd = buildBreadcrumbJsonLd("/reading-practice");
  const webPageLd = buildWebPageJsonLd("/reading-practice");
  return (
    <>
      {breadcrumbLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
        />
      )}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(webPageLd) }}
      />
      <PublicReadingPage />
    </>
  );
}
