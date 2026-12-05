export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  deleteStudentAvatar as DELETE,
  postStudentAvatar as POST,
} from "@/lib/handlers/student.handlers";
