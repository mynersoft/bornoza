"use client";

import React from "react";
import { ErrorCard } from "@/components/common/UiPrimitives";

export default function RouteError({ error, reset }) {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-2xl items-center justify-center p-6">
      <div className="w-full">
        <ErrorCard
          message={error?.message || "Something went wrong while loading this page."}
          onRetry={reset}
        />
      </div>
    </div>
  );
}
