export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export {
  deleteAdminCourseById as DELETE,
  getAdminCourseById as GET,
  patchAdminCourseById as PATCH,
} from "@/lib/handlers/admin.handlers";
