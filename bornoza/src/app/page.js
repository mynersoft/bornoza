import React from "react";
import { HomeDualView } from "@/features/website/DualRouteViews";
import { getServerPublicCatalog } from "@/modules/public/publicCatalog.service";
import { buildPublicMetadata } from "@/lib/seoMetadata";

export const metadata = buildPublicMetadata("/");
export const revalidate = 300;

export default async function Page() {
  const initialCatalog = await getServerPublicCatalog();
  return <HomeDualView initialCatalog={initialCatalog} />;
}
