export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  getChatRoomMessages as GET,
  postChatRoomMessages as POST,
} from "@/lib/handlers/chat.handlers";
