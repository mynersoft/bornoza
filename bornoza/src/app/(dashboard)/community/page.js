import React from "react";
import { CommunityFeedPage } from "@/features/dashboard/CommunityFeedPage";
import { buildPrivateMetadata } from "@/lib/seoMetadata";

export const metadata = buildPrivateMetadata(
  "Student Community Feed | Bornoza",
  "Practice English writing with peer feedback, earn community XP, and follow top learners."
);

export default function CommunityRoutePage() {
  return <CommunityFeedPage />;
}
