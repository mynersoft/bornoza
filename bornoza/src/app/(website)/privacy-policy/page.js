import React from "react";
import { PublicPrivacyPage } from "@/features/website/PublicWebsitePages";
import {
  buildBreadcrumbJsonLd,
  buildPublicMetadata,
  buildWebPageJsonLd,
} from "@/lib/seoMetadata";

export const metadata = buildPublicMetadata("/privacy-policy");

export default function Page() {
  const breadcrumbLd = buildBreadcrumbJsonLd("/privacy-policy");
  const webPageLd = buildWebPageJsonLd("/privacy-policy");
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
      <PublicPrivacyPage />
    </>
  );
}
