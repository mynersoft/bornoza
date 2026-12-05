export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  deleteAdminV1ReadingCategory as DELETE,
  putAdminV1ReadingCategory as PUT,
} from "@/lib/handlers/adminV1.handlers";
