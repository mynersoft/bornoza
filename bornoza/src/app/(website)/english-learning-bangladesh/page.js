import React from "react";
import { PublicTopicPage } from "@/features/website/PublicSeoPages";
import { buildBreadcrumbJsonLd, buildPublicMetadata } from "@/lib/seoMetadata";

export const metadata = buildPublicMetadata("/english-learning-bangladesh");

export default function Page() {
  const breadcrumbLd = buildBreadcrumbJsonLd("/english-learning-bangladesh");
  return (
    <>
      {breadcrumbLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
        />
      )}
      <PublicTopicPage path="/english-learning-bangladesh" />
    </>
  );
}
