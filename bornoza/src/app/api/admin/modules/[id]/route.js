export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export {
  deleteAdminModuleById as DELETE,
  patchAdminModuleById as PATCH,
} from "@/lib/handlers/admin.handlers";
