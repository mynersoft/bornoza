import React from "react";
import { AuthRouteView } from "@/features/website/DualRouteViews";
import { buildPublicMetadata } from "@/lib/seoMetadata";

export const metadata = buildPublicMetadata("/register");

export default function Page() {
  return <AuthRouteView initialView="register" />;
}
