export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  getCallRoomChatMessages as GET,
  postCallRoomChatMessage as POST,
} from "@/lib/handlers/calls.handlers";
