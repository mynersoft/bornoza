import React from "react";
import { PublicTopicPage } from "@/features/website/PublicSeoPages";
import {
  buildBreadcrumbJsonLd,
  buildPublicMetadata,
  buildWebPageJsonLd,
} from "@/lib/seoMetadata";

export const metadata = buildPublicMetadata("/english-learning-bangladesh");

export default function Page() {
  const breadcrumbLd = buildBreadcrumbJsonLd("/english-learning-bangladesh");
  const webPageLd = buildWebPageJsonLd("/english-learning-bangladesh");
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
      <PublicTopicPage path="/english-learning-bangladesh" />
    </>
  );
}
