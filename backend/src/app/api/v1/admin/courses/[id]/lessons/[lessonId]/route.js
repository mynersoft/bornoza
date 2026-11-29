import { ok } from "@/lib/response";
import { withAdmin } from "@/lib/adminGuard";
import { readJson } from "@/validators/auth.validator";
import {
  adminDeleteLesson,
  adminGetLessonDetail,
  adminUpdateLesson,
} from "@/modules/admin/adminCourses.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withAdmin(async (_req, { params }) => {
  const { id, lessonId } = await params;
  const data = await adminGetLessonDetail({ courseId: id, lessonId });
  return ok(data);
}, { limit: 60 });

export const PATCH = withAdmin(async (req, { params }) => {
  const { id, lessonId } = await params;
  const body = await readJson(req);
  const data = await adminUpdateLesson({ courseId: id, lessonId, body });
  return ok(data);
}, { limit: 40 });

export const DELETE = withAdmin(async (_req, { params }) => {
  const { id, lessonId } = await params;
  const data = await adminDeleteLesson({ courseId: id, lessonId });
  return ok(data);
}, { limit: 30 });
