import React from "react";
import { FullScreenLoader } from "@/components/common/UiPrimitives";

export default function AdminLoading() {
  return (
    <FullScreenLoader
      fullscreen
      title="Loading Admin Console..."
      subtitle="Fetching courses, users, and platform controls."
    />
  );
}
