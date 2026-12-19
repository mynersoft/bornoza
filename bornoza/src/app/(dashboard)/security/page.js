import React from "react";
import { AuthGate } from "@/components/common/AuthGate";
import { SecurityPage } from "@/features/dashboard/AccountPages";
import { buildPrivateMetadata } from "@/lib/seoMetadata";

export const metadata = buildPrivateMetadata("Security & Password | Bornoza");

export default function Page() {
  return (
    <AuthGate useShell={true}>
      <SecurityPage />
    </AuthGate>
  );
}
