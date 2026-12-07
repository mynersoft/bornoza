export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export { getVocabWords as GET } from "@/lib/handlers/vocabulary.handlers";
export { postAdminVocabWord as POST } from "@/lib/handlers/admin.handlers";
