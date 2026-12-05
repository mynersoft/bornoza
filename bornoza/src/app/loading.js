import React from "react";
import { FullScreenLoader } from "@/components/common/UiPrimitives";

export default function RootLoading() {
  return (
    <FullScreenLoader
      fullscreen
      title="Loading Bornoza..."
      subtitle="Preparing your English learning workspace."
    />
  );
}
