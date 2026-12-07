export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export { getVocabWordById as GET } from "@/lib/handlers/vocabulary.handlers";
export {
  putAdminVocabWord as PUT,
  deleteAdminVocabWord as DELETE,
} from "@/lib/handlers/admin.handlers";
