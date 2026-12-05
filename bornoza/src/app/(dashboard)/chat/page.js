import React from "react";
import { ChatPage } from "@/features/dashboard/ChatPage";
import { buildPrivateMetadata } from "@/lib/seoMetadata";

export const metadata = buildPrivateMetadata("Student Chat Rooms | Bornoza");

export default function Page() {
  return <ChatPage />;
}
