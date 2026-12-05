export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  getAdminV1Settings as GET,
  patchAdminV1Settings as PATCH,
} from "@/lib/handlers/adminV1.handlers";
