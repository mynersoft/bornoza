export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  getAdminVocabCategories as GET,
  postAdminVocabCategory as POST,
} from "@/lib/handlers/admin.handlers";
