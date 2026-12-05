export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  getAdminV1Purchases as GET,
  postAdminV1Purchase as POST,
} from "@/lib/handlers/adminV1.handlers";
