import React from "react";
import { DailyChallengePage } from "@/features/games/DailyChallengePage";
import { buildPrivateMetadata } from "@/lib/seoMetadata";

export const metadata = buildPrivateMetadata("Daily Challenge | Bornoza Games");

export default function Page() {
  return <DailyChallengePage />;
}
