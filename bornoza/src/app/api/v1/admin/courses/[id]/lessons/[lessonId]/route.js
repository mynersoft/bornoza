export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  deleteAdminV1LessonById as DELETE,
  getAdminV1LessonById as GET,
  patchAdminV1LessonById as PATCH,
} from "@/lib/handlers/adminV1.handlers";
