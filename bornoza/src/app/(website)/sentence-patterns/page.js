import React from "react";
import { PublicTopicPage } from "@/features/website/PublicSeoPages";
import { buildBreadcrumbJsonLd, buildPublicMetadata } from "@/lib/seoMetadata";

export const metadata = buildPublicMetadata("/sentence-patterns");

export default function Page() {
  const breadcrumbLd = buildBreadcrumbJsonLd("/sentence-patterns");
  return (
    <>
      {breadcrumbLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
        />
      )}
      <PublicTopicPage path="/sentence-patterns" />
    </>
  );
}
