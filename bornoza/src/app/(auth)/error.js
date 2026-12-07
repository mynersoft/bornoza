"use client";

import React from "react";
import { ErrorCard } from "@/components/common/UiPrimitives";

export default function AuthRouteError({ error, reset }) {
  return (
    <div className="mx-auto flex min-h-screen max-w-md items-center justify-center p-6">
      <div className="w-full">
        <ErrorCard
          message={error?.message || "Unable to load authentication screen."}
          onRetry={reset}
        />
      </div>
    </div>
  );
}
