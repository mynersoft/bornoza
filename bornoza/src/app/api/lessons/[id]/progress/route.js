export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export {
  getLessonProgressHandler as GET,
  postLessonProgressHandler as POST,
} from "@/lib/handlers/courses.handlers";
