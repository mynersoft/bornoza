import React from "react";
import { DownloadPage } from "@/features/website/DownloadPage";
import { getServerPublicAppRelease } from "@/lib/publicCatalog";
import {
  buildBreadcrumbJsonLd,
  buildDownloadAppJsonLd,
  buildPublicMetadata,
} from "@/lib/seoMetadata";
import { serializeJsonLd } from "@/lib/seoSlugs";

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
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbLd) }}
        />
      )}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(softwareLd) }}
      />
      <DownloadPage initialRelease={initialRelease} />
    </>
  );
}
