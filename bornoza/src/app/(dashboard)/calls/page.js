import React from "react";
import { CallsPage } from "@/features/dashboard/CallsPage";
import { buildPrivateMetadata } from "@/lib/seoMetadata";

export const metadata = buildPrivateMetadata("Bornoza Talk | Bornoza");

export default function Page() {
  return <CallsPage />;
}
