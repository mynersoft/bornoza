export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export {
  deleteChatPushToken as DELETE,
  postChatPushToken as POST,
} from "@/lib/handlers/chat.handlers";
