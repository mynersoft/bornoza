export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  deleteAdminV1ReadingPassageById as DELETE,
  getAdminV1ReadingPassageById as GET,
  putAdminV1ReadingPassageById as PUT,
} from "@/lib/handlers/adminV1.handlers";
