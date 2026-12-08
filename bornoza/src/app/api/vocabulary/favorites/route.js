export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  getVocabFavorites as GET,
  postVocabFavorites as POST,
  deleteVocabFavorites as DELETE,
} from "@/lib/handlers/vocabulary.handlers";
