export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  getSpeakingMistakesHandler as GET,
  postReviewSpeakingMistakeHandler as POST,
} from "@/lib/handlers/fourStrands.handlers";
