export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  getAdminModules as GET,
  patchAdminModulesReorder as PATCH,
  postAdminModule as POST,
} from "@/lib/handlers/admin.handlers";
