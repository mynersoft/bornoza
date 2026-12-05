import React from "react";
import { PublicReadingPage } from "@/features/website/PublicWebsitePages";
import { buildBreadcrumbJsonLd, buildPublicMetadata } from "@/lib/seoMetadata";

export const metadata = buildPublicMetadata("/reading-practice");

export default function Page() {
  const breadcrumbLd = buildBreadcrumbJsonLd("/reading-practice");
  return (
    <>
      {breadcrumbLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
        />
      )}
      <PublicReadingPage />
    </>
  );
}
