export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  deleteAdminModuleById as DELETE,
  patchAdminModuleById as PATCH,
} from "@/lib/handlers/admin.handlers";
