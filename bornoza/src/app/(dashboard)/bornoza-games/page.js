import React from "react";
import { BornozaCityHub } from "@/features/games/BornozaCityHub";
import { buildPrivateMetadata } from "@/lib/seoMetadata";

export const metadata = buildPrivateMetadata("Bornoza Games — Bornoza City | Bornoza");

export default function Page() {
  return <BornozaCityHub />;
}
