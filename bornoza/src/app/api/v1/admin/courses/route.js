export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  getAdminV1Courses as GET,
  postAdminV1Course as POST,
} from "@/lib/handlers/adminV1.handlers";
