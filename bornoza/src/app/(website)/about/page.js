import React from "react";
import { PublicAboutPage } from "@/features/website/PublicWebsitePages";
import { buildBreadcrumbJsonLd, buildPublicMetadata } from "@/lib/seoMetadata";

export const metadata = buildPublicMetadata("/about");

export default function Page() {
  const breadcrumbLd = buildBreadcrumbJsonLd("/about");
  return (
    <>
      {breadcrumbLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
        />
      )}
      <PublicAboutPage />
    </>
  );
}
