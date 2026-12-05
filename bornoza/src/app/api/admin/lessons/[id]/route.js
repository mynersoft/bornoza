export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  deleteAdminLessonById as DELETE,
  getAdminLessonById as GET,
  patchAdminLessonById as PATCH,
} from "@/lib/handlers/admin.handlers";
