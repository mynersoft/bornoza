import React from "react";
import { WritingAssistantPage } from "@/features/dashboard/WritingAssistantPage";
import { buildPrivateMetadata } from "@/lib/seoMetadata";

export const metadata = buildPrivateMetadata(
  "Writing Assistant | Bornoza",
  "Check English spelling, grammar, and punctuation with Bangla explanations."
);

export default function WritingAssistantRoutePage() {
  return <WritingAssistantPage />;
}
