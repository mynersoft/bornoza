export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  getAdminVocabWords as GET,
  postAdminVocabWord as POST,
} from "@/lib/handlers/admin.handlers";
