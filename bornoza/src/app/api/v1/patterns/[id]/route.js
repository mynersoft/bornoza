export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export {
  deletePatternById as DELETE,
  getPatternById as GET,
  putPatternById as PUT,
} from "@/lib/handlers/patterns.handlers";
