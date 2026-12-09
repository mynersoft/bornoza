export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  getPlacementHandler as GET,
  postPlacementHandler as POST,
} from "@/lib/handlers/fourStrands.handlers";
