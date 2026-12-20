import React from "react";
import { PatternsPage } from "@/features/dashboard/PatternsPage";
import {
  buildBreadcrumbJsonLd,
  buildPublicMetadata,
  buildWebPageJsonLd,
} from "@/lib/seoMetadata";
import { serializeJsonLd } from "@/lib/seoSlugs";

export const metadata = buildPublicMetadata("/patterns");

export default function Page() {
  const breadcrumbLd = buildBreadcrumbJsonLd("/patterns");
  const webPageLd = buildWebPageJsonLd("/patterns", "CollectionPage");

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
      <PatternsPage />
    </>
  );
}
