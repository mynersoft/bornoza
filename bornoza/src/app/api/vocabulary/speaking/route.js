export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  getVocabSpeaking as GET,
  postVocabSpeaking as POST,
} from "@/lib/handlers/vocabulary.handlers";
