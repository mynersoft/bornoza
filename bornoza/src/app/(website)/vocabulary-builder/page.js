import React from "react";
import { PublicTopicPage } from "@/features/website/PublicSeoPages";
import { buildBreadcrumbJsonLd, buildPublicMetadata } from "@/lib/seoMetadata";

export const metadata = buildPublicMetadata("/vocabulary-builder");

export default function Page() {
  const breadcrumbLd = buildBreadcrumbJsonLd("/vocabulary-builder");
  return (
    <>
      {breadcrumbLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
        />
      )}
      <PublicTopicPage path="/vocabulary-builder" />
    </>
  );
}
