import React from "react";
import { HomeDualView } from "@/features/website/DualRouteViews";
import { buildPublicMetadata } from "@/lib/seoMetadata";

export const metadata = buildPublicMetadata("/");

export default function Page() {
  return <HomeDualView />;
}
