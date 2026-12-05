export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  getAdminCourses as GET,
  postAdminCourse as POST,
} from "@/lib/handlers/admin.handlers";
