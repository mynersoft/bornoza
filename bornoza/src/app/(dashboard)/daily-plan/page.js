import React from "react";
import { DailyPlanPage } from "@/features/dashboard/DailyPlanPage";
import { buildPrivateMetadata } from "@/lib/seoMetadata";

export const metadata = buildPrivateMetadata("10 min Goal | Bornoza");

export default function Page() {
  return <DailyPlanPage />;
}
