import React from "react";
import { StudentPublicProfilePage } from "@/features/dashboard/StudentPublicProfilePage";
import { buildPrivateMetadata } from "@/lib/seoMetadata";

export const metadata = buildPrivateMetadata("Student Community Profile | Bornoza");

export default async function StudentUsernameProfileRoute({ params }) {
  const { username } = await params;
  return <StudentPublicProfilePage username={username} />;
}
