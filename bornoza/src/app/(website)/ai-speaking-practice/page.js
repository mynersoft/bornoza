import React from "react";
import { PublicTopicPage } from "@/features/website/PublicSeoPages";
import { buildBreadcrumbJsonLd, buildPublicMetadata } from "@/lib/seoMetadata";

export const metadata = buildPublicMetadata("/ai-speaking-practice");

export default function Page() {
  const breadcrumbLd = buildBreadcrumbJsonLd("/ai-speaking-practice");
  return (
    <>
      {breadcrumbLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
        />
      )}
      <PublicTopicPage path="/ai-speaking-practice" />
    </>
  );
}
