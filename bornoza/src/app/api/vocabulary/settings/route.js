export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  getVocabSettings as GET,
  putVocabSettings as PUT,
} from "@/lib/handlers/vocabulary.handlers";
