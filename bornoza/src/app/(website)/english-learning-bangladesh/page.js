import React from "react";
import { PublicTopicPage } from "@/features/website/PublicSeoPages";
import {
  buildBreadcrumbJsonLd,
  buildPublicMetadata,
  buildWebPageJsonLd,
} from "@/lib/seoMetadata";
import { serializeJsonLd } from "@/lib/seoSlugs";

export const metadata = buildPublicMetadata("/english-learning-bangladesh");

export default function Page() {
  const breadcrumbLd = buildBreadcrumbJsonLd("/english-learning-bangladesh");
  const webPageLd = buildWebPageJsonLd("/english-learning-bangladesh");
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
      <PublicTopicPage path="/english-learning-bangladesh" />
    </>
  );
}
