import React from "react";
import { AuthGate } from "@/components/common/AuthGate";
import { ProfileDashboardHub } from "@/features/dashboard/ProfileDashboardHub";
import { buildPrivateMetadata } from "@/lib/seoMetadata";

export const metadata = buildPrivateMetadata("Student Dashboard & Profile | Bornoza");

export default function Page() {
  return (
    <AuthGate useShell={true}>
      <ProfileDashboardHub />
    </AuthGate>
  );
}
