import React from "react";
import { ReadingPage } from "@/features/dashboard/ReadingPage";
import { buildPrivateMetadata } from "@/lib/seoMetadata";

export const metadata = buildPrivateMetadata("Reading Comprehension | Bornoza");

export default function Page() {
  return <ReadingPage />;
}
