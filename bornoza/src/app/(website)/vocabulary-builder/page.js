import React from "react";
import { PublicTopicPage } from "@/features/website/PublicSeoPages";
import {
  buildBreadcrumbJsonLd,
  buildPublicMetadata,
  buildWebPageJsonLd,
} from "@/lib/seoMetadata";

export const metadata = buildPublicMetadata("/vocabulary-builder");

export default function Page() {
  const breadcrumbLd = buildBreadcrumbJsonLd("/vocabulary-builder");
  const webPageLd = buildWebPageJsonLd("/vocabulary-builder");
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
      <PublicTopicPage path="/vocabulary-builder" />
    </>
  );
}
