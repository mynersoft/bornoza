import React from "react";
import { VocabularyPage } from "@/features/dashboard/VocabularyPage";
import { buildPrivateMetadata } from "@/lib/seoMetadata";

export const metadata = buildPrivateMetadata("Vocabulary & Quizzes | Bornoza");

export default function Page() {
  return <VocabularyPage />;
}
