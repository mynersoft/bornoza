import React from "react";
import { SpeakingPage } from "@/features/dashboard/SpeakingPage";
import { buildPrivateMetadata } from "@/lib/seoMetadata";

export const metadata = buildPrivateMetadata("AI Speaking Partner | Bornoza");

export default function Page() {
  return <SpeakingPage />;
}
