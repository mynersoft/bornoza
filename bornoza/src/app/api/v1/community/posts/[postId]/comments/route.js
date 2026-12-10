export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  getPostCommentsHandler as GET,
  postCreateCommentHandler as POST,
} from "@/lib/handlers/community.handlers";
