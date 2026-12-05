import React from "react";
import { AdminRouteView } from "@/features/website/DualRouteViews";
import { buildPrivateMetadata } from "@/lib/seoMetadata";

export const metadata = buildPrivateMetadata(
  "Admin Console | Bornoza",
  "Bornoza platform administration console."
);

export default function Page() {
  return <AdminRouteView />;
}
