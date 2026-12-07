import React from "react";
import { DownloadPage } from "@/features/website/DownloadPage";
import { getServerPublicAppRelease } from "@/modules/public/publicCatalog.service";
import {
  buildBreadcrumbJsonLd,
  buildDownloadAppJsonLd,
  buildPublicMetadata,
} from "@/lib/seoMetadata";

export const metadata = buildPublicMetadata("/download");
export const revalidate = 60;

export default async function Page() {
  const initialRelease = await getServerPublicAppRelease();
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
      <DownloadPage initialRelease={initialRelease} />
    </>
  );
}
