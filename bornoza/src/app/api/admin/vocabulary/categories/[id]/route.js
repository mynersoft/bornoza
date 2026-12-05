export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  deleteAdminVocabCategory as DELETE,
  putAdminVocabCategory as PUT,
} from "@/lib/handlers/admin.handlers";
