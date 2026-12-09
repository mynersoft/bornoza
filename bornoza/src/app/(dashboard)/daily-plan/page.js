import React from "react";
import { DailyPlanPage } from "@/features/dashboard/DailyPlanPage";
import { buildPrivateMetadata } from "@/lib/seoMetadata";

export const metadata = buildPrivateMetadata("Daily 4-Strand Plan | Bornoza");

export default function Page() {
  return <DailyPlanPage />;
}
