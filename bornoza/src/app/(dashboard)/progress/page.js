import React from "react";
import { ProgressPage } from "@/features/dashboard/ProgressPage";
import { buildPrivateMetadata } from "@/lib/seoMetadata";

export const metadata = buildPrivateMetadata("Activity & Progress | Bornoza");

export default function Page() {
  return <ProgressPage />;
}
