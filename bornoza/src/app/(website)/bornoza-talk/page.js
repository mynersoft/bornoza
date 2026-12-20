import React from "react";
import { BORNOZA_TALK_FAQS } from "@/constants/seo";
import { BornozaTalkDualView } from "@/features/website/DualRouteViews";
import {
  buildBornozaTalkJsonLd,
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  buildPublicMetadata,
  buildWebPageJsonLd,
} from "@/lib/seoMetadata";
import { serializeJsonLd } from "@/lib/seoSlugs";

export const metadata = buildPublicMetadata("/bornoza-talk");

export default function Page() {
  const breadcrumbLd = buildBreadcrumbJsonLd("/bornoza-talk");
  const webPageLd = buildWebPageJsonLd("/bornoza-talk");
  const appLd = buildBornozaTalkJsonLd();
  const faqLd = buildFaqJsonLd(BORNOZA_TALK_FAQS);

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
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(appLd) }}
      />
      {faqLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(faqLd) }}
        />
      )}
      <BornozaTalkDualView />
    </>
  );
}
