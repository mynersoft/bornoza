"use client";

import React from "react";
import { ErrorCard } from "@/components/common/UiPrimitives";

export default function WebsiteRouteError({ error, reset }) {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-3xl items-center justify-center p-6">
      <div className="w-full">
        <ErrorCard
          message={error?.message || "Unable to load this page right now."}
          onRetry={reset}
        />
      </div>
    </div>
  );
}
