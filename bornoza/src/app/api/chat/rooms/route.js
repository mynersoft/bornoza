export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export {
  getChatRooms as GET,
  postChatRooms as POST,
} from "@/lib/handlers/chat.handlers";
