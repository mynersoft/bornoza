import React from "react";
import { PublicContactPage } from "@/features/website/PublicWebsitePages";
import {
  buildBreadcrumbJsonLd,
  buildPublicMetadata,
  buildWebPageJsonLd,
} from "@/lib/seoMetadata";

export const metadata = buildPublicMetadata("/contact");

export default function Page() {
  const breadcrumbLd = buildBreadcrumbJsonLd("/contact");
  const webPageLd = buildWebPageJsonLd("/contact", "ContactPage");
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
      <PublicContactPage />
    </>
  );
}
