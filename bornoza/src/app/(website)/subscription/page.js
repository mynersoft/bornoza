import React from "react";
import { SubscriptionPage } from "@/features/website/SubscriptionPage";
import {
  buildBreadcrumbJsonLd,
  buildPublicMetadata,
  buildWebPageJsonLd,
} from "@/lib/seoMetadata";

export const metadata = buildPublicMetadata("/subscription");

export default function Page() {
  const breadcrumbLd = buildBreadcrumbJsonLd("/subscription");
  const webPageLd = buildWebPageJsonLd("/subscription");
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
      <SubscriptionPage />
    </>
  );
}
