import React from "react";
import { LISTENING_FAQS } from "@/constants/seo";
import { ListeningDualView } from "@/features/website/DualRouteViews";
import {
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  buildPublicMetadata,
  buildWebPageJsonLd,
} from "@/lib/seoMetadata";
import { serializeJsonLd } from "@/lib/seoSlugs";

export const metadata = buildPublicMetadata("/listening");

export default function Page() {
  const breadcrumbLd = buildBreadcrumbJsonLd("/listening");
  const webPageLd = buildWebPageJsonLd("/listening");
  const faqLd = buildFaqJsonLd(LISTENING_FAQS);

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
      {faqLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(faqLd) }}
        />
      )}
      <ListeningDualView />
    </>
  );
}
