export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  deleteAdminGameQuestionByIdHandler as DELETE,
  getAdminGameQuestionByIdHandler as GET,
  patchAdminGameQuestionByIdHandler as PATCH,
} from "../../../../../../lib/handlers/games.admin.handlers.js";
