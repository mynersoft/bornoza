import React from "react";
import { CoursesDualView } from "@/features/website/DualRouteViews";
import { buildBreadcrumbJsonLd, buildPublicMetadata } from "@/lib/seoMetadata";

export const metadata = buildPublicMetadata("/courses");

export default function Page() {
  const breadcrumbLd = buildBreadcrumbJsonLd("/courses");
  return (
    <>
      {breadcrumbLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
        />
      )}
      <CoursesDualView />
    </>
  );
}
