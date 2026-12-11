import React from "react";
import { PublicPricingPage } from "@/features/website/PublicWebsitePages";
import {
  buildBreadcrumbJsonLd,
  buildPublicMetadata,
  buildWebPageJsonLd,
} from "@/lib/seoMetadata";

export const metadata = buildPublicMetadata("/pricing");

export default function Page() {
  const breadcrumbLd = buildBreadcrumbJsonLd("/pricing");
  const webPageLd = buildWebPageJsonLd("/pricing");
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
      <PublicPricingPage />
    </>
  );
}
