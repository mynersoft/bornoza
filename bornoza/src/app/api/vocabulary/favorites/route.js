export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export {
  getVocabFavorites as GET,
  postVocabFavorites as POST,
} from "@/lib/handlers/vocabulary.handlers";
