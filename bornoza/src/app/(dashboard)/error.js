"use client";

import React from "react";
import { ErrorCard } from "@/components/common/UiPrimitives";

export default function DashboardRouteError({ error, reset }) {
  return (
    <div className="mx-auto max-w-4xl p-6">
      <ErrorCard
        message={error?.message || "Something went wrong loading your learning workspace."}
        onRetry={reset}
      />
    </div>
  );
}
