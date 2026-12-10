export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  patchCommunityPostHandler as PATCH,
  deleteCommunityPostHandler as DELETE,
} from "@/lib/handlers/community.handlers";
