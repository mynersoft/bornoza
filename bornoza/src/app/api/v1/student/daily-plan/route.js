export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  getDailyPlanHandler as GET,
  postDailyPlanProgressHandler as POST,
} from "@/lib/handlers/fourStrands.handlers";
