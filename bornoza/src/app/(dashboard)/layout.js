import React from "react";
import { AuthGate } from "@/components/common/AuthGate";

export default function DashboardLayout({ children }) {
  return <AuthGate useShell={true}>{children}</AuthGate>;
}
