export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  getStudentSync as GET,
  putStudentSync as PUT,
  postStudentSync as POST,
} from "@/lib/handlers/studentSync.handlers";
