"use client";

import React from "react";
import { ErrorCard } from "@/components/common/UiPrimitives";

export default function AdminRouteError({ error, reset }) {
  return (
    <div className="mx-auto flex min-h-screen max-w-3xl items-center justify-center p-6">
      <div className="w-full">
        <ErrorCard
          message={error?.message || "Admin console encountered an unexpected error."}
          onRetry={reset}
        />
      </div>
    </div>
  );
}
