export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  getAdminAi as GET,
  patchAdminAi as PATCH,
  postAdminAi as POST,
} from "@/lib/handlers/admin.handlers";
