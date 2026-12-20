import React from "react";
import { SubscriptionPage } from "@/features/website/SubscriptionPage";
import {
  buildBreadcrumbJsonLd,
  buildPublicMetadata,
  buildWebPageJsonLd,
} from "@/lib/seoMetadata";
import { serializeJsonLd } from "@/lib/seoSlugs";

export const metadata = buildPublicMetadata("/subscription");

export default function Page() {
  const breadcrumbLd = buildBreadcrumbJsonLd("/subscription");
  const webPageLd = buildWebPageJsonLd("/subscription");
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
      <SubscriptionPage />
    </>
  );
}
