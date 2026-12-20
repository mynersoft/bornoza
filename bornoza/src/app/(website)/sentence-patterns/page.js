import React from "react";
import { PublicTopicPage } from "@/features/website/PublicSeoPages";
import {
  buildBreadcrumbJsonLd,
  buildPublicMetadata,
  buildWebPageJsonLd,
} from "@/lib/seoMetadata";
import { serializeJsonLd } from "@/lib/seoSlugs";

export const metadata = buildPublicMetadata("/sentence-patterns");

export default function Page() {
  const breadcrumbLd = buildBreadcrumbJsonLd("/sentence-patterns");
  const webPageLd = buildWebPageJsonLd("/sentence-patterns");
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
      <PublicTopicPage path="/sentence-patterns" />
    </>
  );
}
