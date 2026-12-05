export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  getAdminV1ReadingPassages as GET,
  postAdminV1ReadingPassage as POST,
} from "@/lib/handlers/adminV1.handlers";
