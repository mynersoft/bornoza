import React from "react";
import { InlineLoadingBar, LoadingSkeleton } from "@/components/common/UiPrimitives";

export default function RootLoading() {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 px-4 py-6 sm:px-6">
      <InlineLoadingBar label="Opening page..." />
      <LoadingSkeleton rows={3} />
    </div>
  );
}
