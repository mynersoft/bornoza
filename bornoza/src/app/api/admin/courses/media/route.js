export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  deleteAdminCourseMedia as DELETE,
  getAdminCourseMedia as GET,
  postAdminCourseMedia as POST,
} from "@/lib/handlers/admin.handlers";
