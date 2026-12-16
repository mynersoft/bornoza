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
          dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
        />
      )}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(webPageLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(appLd) }}
      />
      {faqLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }}
        />
      )}
      <BornozaTalkDualView />
    </>
  );
}
