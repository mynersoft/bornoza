export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  deleteChatPushToken as DELETE,
  postChatPushToken as POST,
} from "@/lib/handlers/chat.handlers";
