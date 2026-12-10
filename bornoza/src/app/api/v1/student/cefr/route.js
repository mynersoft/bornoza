import {
  getStudentCefrHandler,
  putStudentCefrHandler,
} from "../../../../../lib/handlers/fourStrands.handlers.js";

export const runtime = "nodejs";
export const GET = getStudentCefrHandler;
export const PUT = putStudentCefrHandler;
