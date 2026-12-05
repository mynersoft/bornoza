import React from "react";
import { PatternsPage } from "@/features/dashboard/PatternsPage";
import { buildPrivateMetadata } from "@/lib/seoMetadata";

export const metadata = buildPrivateMetadata("Spoken Sentence Patterns | Bornoza");

export default function Page() {
  return <PatternsPage />;
}
