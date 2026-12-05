export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export {
  deleteAdminV1CourseById as DELETE,
  getAdminV1CourseById as GET,
  patchAdminV1CourseById as PATCH,
} from "@/lib/handlers/adminV1.handlers";
