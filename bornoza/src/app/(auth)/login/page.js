import React from "react";
import { AuthRouteView } from "@/features/website/DualRouteViews";
import { buildPublicMetadata } from "@/lib/seoMetadata";

export const metadata = buildPublicMetadata("/login");

export default function Page() {
  return <AuthRouteView initialView="login" />;
}
