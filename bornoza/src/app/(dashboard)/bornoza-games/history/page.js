import React from "react";
import { GameHistoryPage } from "@/features/games/GameHistoryPage";
import { buildPrivateMetadata } from "@/lib/seoMetadata";

export const metadata = buildPrivateMetadata("Game History | Bornoza Games");

export default function Page() {
  return <GameHistoryPage />;
}
