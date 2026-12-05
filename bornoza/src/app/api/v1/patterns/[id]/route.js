export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  deletePatternById as DELETE,
  getPatternById as GET,
  putPatternById as PUT,
} from "@/lib/handlers/patterns.handlers";
