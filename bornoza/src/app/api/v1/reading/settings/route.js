export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  getReadingSettingsHandler as GET,
  putReadingSettingsHandler as PUT,
} from "@/lib/handlers/reading.handlers";
