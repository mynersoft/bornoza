export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export {
  getAdminLessons as GET,
  patchAdminLessonsReorder as PATCH,
  postAdminLesson as POST,
} from "@/lib/handlers/admin.handlers";
