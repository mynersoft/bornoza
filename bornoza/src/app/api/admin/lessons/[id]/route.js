export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export {
  deleteAdminLessonById as DELETE,
  getAdminLessonById as GET,
  patchAdminLessonById as PATCH,
} from "@/lib/handlers/admin.handlers";
