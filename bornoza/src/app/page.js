import React from "react";
import { HomeDualView } from "@/features/website/DualRouteViews";
import { getServerHomeFeaturedCourses } from "@/modules/public/publicCatalog.service";
import { buildPublicMetadata } from "@/lib/seoMetadata";

export const metadata = buildPublicMetadata("/");
export const revalidate = 600;

export default async function Page() {
  const initialCatalog = await getServerHomeFeaturedCourses();
  return <HomeDualView initialCatalog={initialCatalog} />;
}
