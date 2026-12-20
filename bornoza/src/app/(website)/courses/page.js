import React from "react";
import { CoursesDualView } from "@/features/website/DualRouteViews";
import { getServerPublicCatalog } from "@/lib/publicCatalog";
import {
  buildBreadcrumbJsonLd,
  buildPublicMetadata,
  buildWebPageJsonLd,
} from "@/lib/seoMetadata";
import { serializeJsonLd } from "@/lib/seoSlugs";

export const metadata = buildPublicMetadata("/courses");
export const revalidate = 300;

export default async function Page() {
  const initialCatalog = await getServerPublicCatalog();
  const breadcrumbLd = buildBreadcrumbJsonLd("/courses");
  const webPageLd = buildWebPageJsonLd("/courses", "CollectionPage");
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
      <CoursesDualView initialCatalog={initialCatalog} />
    </>
  );
}
