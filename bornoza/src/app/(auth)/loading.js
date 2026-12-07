import React from "react";
import { LoadingSkeleton } from "@/components/common/UiPrimitives";

export default function AuthRouteLoading() {
  return (
    <div className="mx-auto flex min-h-screen max-w-md items-center justify-center p-6">
      <div className="w-full">
        <LoadingSkeleton rows={2} />
      </div>
    </div>
  );
}
