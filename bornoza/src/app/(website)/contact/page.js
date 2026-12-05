import React from "react";
import { PublicContactPage } from "@/features/website/PublicWebsitePages";
import { buildBreadcrumbJsonLd, buildPublicMetadata } from "@/lib/seoMetadata";

export const metadata = buildPublicMetadata("/contact");

export default function Page() {
  const breadcrumbLd = buildBreadcrumbJsonLd("/contact");
  return (
    <>
      {breadcrumbLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
        />
      )}
      <PublicContactPage />
    </>
  );
}
