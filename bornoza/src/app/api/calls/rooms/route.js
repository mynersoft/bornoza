export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  getCallsRooms as GET,
  postCallsRooms as POST,
} from "@/lib/handlers/calls.handlers";
