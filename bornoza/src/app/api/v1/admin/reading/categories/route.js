export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  getAdminV1ReadingCategories as GET,
  postAdminV1ReadingCategory as POST,
} from "@/lib/handlers/adminV1.handlers";
