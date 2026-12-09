import React from "react";
import { LeaderboardPage } from "@/features/games/LeaderboardPage";
import { buildPrivateMetadata } from "@/lib/seoMetadata";

export const metadata = buildPrivateMetadata("Weekly Leagues & Leaderboard | Bornoza Games");

export default function Page() {
  return <LeaderboardPage />;
}
