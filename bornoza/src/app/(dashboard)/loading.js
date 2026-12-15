import React from "react";
import { InlineLoadingBar, LoadingSkeleton } from "@/components/common/UiPrimitives";

export default function DashboardLoading() {
  return (
    <div className="space-y-4">
      <InlineLoadingBar label="Opening section..." />
      <LoadingSkeleton rows={3} />
    </div>
  );
}
