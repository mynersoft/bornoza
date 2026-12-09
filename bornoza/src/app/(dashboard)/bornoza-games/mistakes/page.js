import React from "react";
import { MistakeReviewPage } from "@/features/games/MistakeReviewPage";
import { buildPrivateMetadata } from "@/lib/seoMetadata";

export const metadata = buildPrivateMetadata("Mistake Bank Review | Bornoza Games");

export default function Page() {
  return <MistakeReviewPage />;
}
