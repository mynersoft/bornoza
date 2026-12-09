import React from "react";
import { GameDistrictPage } from "@/features/games/GameDistrictPage";
import { buildPrivateMetadata } from "@/lib/seoMetadata";

export const metadata = buildPrivateMetadata("Play | Bornoza Games");

export default async function Page({ params }) {
  const { gameType } = await params;
  return <GameDistrictPage gameType={gameType} />;
}
