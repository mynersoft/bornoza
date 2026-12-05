export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export {
  deleteAdminV1ReadingPassageById as DELETE,
  getAdminV1ReadingPassageById as GET,
  putAdminV1ReadingPassageById as PUT,
} from "@/lib/handlers/adminV1.handlers";
