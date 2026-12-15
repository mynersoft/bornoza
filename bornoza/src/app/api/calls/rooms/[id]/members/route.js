export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  postCallRoomMembers as POST,
  deleteCallRoomMember as DELETE,
} from "@/lib/handlers/calls.handlers";
