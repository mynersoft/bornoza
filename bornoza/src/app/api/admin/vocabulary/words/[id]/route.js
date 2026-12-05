export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  deleteAdminVocabWord as DELETE,
  putAdminVocabWord as PUT,
} from "@/lib/handlers/admin.handlers";
