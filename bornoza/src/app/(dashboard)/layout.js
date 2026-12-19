import React from "react";

// Non-profile routes are publicly browsable; /profile and /admin enforce AuthGate individually.
export default function DashboardLayout({ children }) {
  return children;
}
