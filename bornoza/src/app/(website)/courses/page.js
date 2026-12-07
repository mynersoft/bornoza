import React from "react";
import { CoursesDualView } from "@/features/website/DualRouteViews";
import { getServerPublicCatalog } from "@/modules/public/publicCatalog.service";
import { buildBreadcrumbJsonLd, buildPublicMetadata } from "@/lib/seoMetadata";

export const metadata = buildPublicMetadata("/courses");
export const revalidate = 300;

export default async function Page() {
  const initialCatalog = await getServerPublicCatalog();
  const breadcrumbLd = buildBreadcrumbJsonLd("/courses");
  return (
    <>
      {breadcrumbLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
        />
      )}
      <CoursesDualView initialCatalog={initialCatalog} />
    </>
  );
}
