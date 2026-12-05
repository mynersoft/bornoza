export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  deleteAdminCourseById as DELETE,
  getAdminCourseById as GET,
  patchAdminCourseById as PATCH,
} from "@/lib/handlers/admin.handlers";
