export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  getCommunityFeedHandler as GET,
  postCommunityPostHandler as POST,
} from "@/lib/handlers/community.handlers";
