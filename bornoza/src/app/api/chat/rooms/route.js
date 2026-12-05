export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  getChatRooms as GET,
  postChatRooms as POST,
} from "@/lib/handlers/chat.handlers";
