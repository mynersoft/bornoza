import React from "react";
import { FullScreenLoader } from "@/components/common/UiPrimitives";

export default function CoursesLoading() {
  return (
    <FullScreenLoader
      fullscreen
      title="Loading Structured Courses..."
      subtitle="Fetching courses, modules, and progress from database."
    />
  );
}
