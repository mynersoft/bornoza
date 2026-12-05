import React from "react";
import { DownloadPage } from "@/features/website/DownloadPage";
import {
  buildBreadcrumbJsonLd,
  buildDownloadAppJsonLd,
  buildPublicMetadata,
} from "@/lib/seoMetadata";

export const metadata = buildPublicMetadata("/download");

export default function Page() {
  const breadcrumbLd = buildBreadcrumbJsonLd("/download");
  const softwareLd = buildDownloadAppJsonLd();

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
        dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareLd) }}
      />
      <DownloadPage />
    </>
  );
}
