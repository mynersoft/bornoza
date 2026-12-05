export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export {
  getVocabQuiz as GET,
  postVocabQuiz as POST,
} from "@/lib/handlers/vocabulary.handlers";
