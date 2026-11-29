import { ok } from "@/lib/response";
import { withAdmin } from "@/lib/adminGuard";
import {
  adminDeleteCourse,
  adminGetCourseDetail,
  adminUpdateCourse,
} from "@/modules/admin/adminCourses.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withAdmin(async (_req, { params }) => {
  const { id } = await params;
  const data = await adminGetCourseDetail({ courseId: id });
  return ok(data);
}, { limit: 60 });

export const PATCH = withAdmin(async (req, { params }) => {
  const { id } = await params;
  const body = await req.json();
  const data = await adminUpdateCourse({ courseId: id, body });
  return ok(data);
}, { limit: 40 });

export const DELETE = withAdmin(async (_req, { params }) => {
  const { id } = await params;
  const data = await adminDeleteCourse({ courseId: id });
  return ok(data);
}, { limit: 30 });
