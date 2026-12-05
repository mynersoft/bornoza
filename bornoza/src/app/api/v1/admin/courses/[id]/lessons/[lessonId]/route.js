export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export {
  deleteAdminV1LessonById as DELETE,
  getAdminV1LessonById as GET,
  patchAdminV1LessonById as PATCH,
} from "@/lib/handlers/adminV1.handlers";
