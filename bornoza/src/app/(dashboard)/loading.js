import React from "react";
import { FullScreenLoader } from "@/components/common/UiPrimitives";

export default function DashboardLoading() {
  return (
    <FullScreenLoader
      title="Loading lessons & progress..."
      subtitle="Connecting to the Bornoza database."
    />
  );
}
