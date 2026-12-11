export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export {
  getStudentProfile as GET,
  patchStudentProfile as PATCH,
} from "@/lib/handlers/student.handlers";
