import React from "react";
import { PublicContactPage } from "@/features/website/PublicWebsitePages";
import {
  buildBreadcrumbJsonLd,
  buildPublicMetadata,
  buildWebPageJsonLd,
} from "@/lib/seoMetadata";
import { serializeJsonLd } from "@/lib/seoSlugs";

export const metadata = buildPublicMetadata("/contact");

export default function Page() {
  const breadcrumbLd = buildBreadcrumbJsonLd("/contact");
  const webPageLd = buildWebPageJsonLd("/contact", "ContactPage");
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
      <PublicContactPage />
    </>
  );
}
