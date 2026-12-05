import React from "react";
import { SessionsPage } from "@/features/dashboard/AccountPages";
import { buildPrivateMetadata } from "@/lib/seoMetadata";

export const metadata = buildPrivateMetadata("Devices & Sessions | Bornoza");

export default function Page() {
  return <SessionsPage />;
}
