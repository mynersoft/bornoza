import React from "react";
import { LoadingSkeleton } from "@/components/common/UiPrimitives";

export default function WebsiteRouteLoading() {
  return (
    <div className="mx-auto max-w-6xl p-6">
      <LoadingSkeleton rows={4} />
    </div>
  );
}
