import React from "react";
import { ProfilePage } from "@/features/dashboard/AccountPages";
import { buildPrivateMetadata } from "@/lib/seoMetadata";

export const metadata = buildPrivateMetadata("Profile & Goal | Bornoza");

export default function Page() {
  return <ProfilePage />;
}
