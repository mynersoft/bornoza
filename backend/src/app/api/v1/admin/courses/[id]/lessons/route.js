import { ok } from "@/lib/response";
import { withAdmin } from "@/lib/adminGuard";
import {
  adminCreateLesson,
  adminSeedCourseSyllabus,
} from "@/modules/admin/adminCourses.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withAdmin(async (req, { params, adminUid }) => {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  if (body?.action === "seed_60_days") {
    const data = await adminSeedCourseSyllabus({ courseId: id, adminUid });
    return ok(data, 201);
  }
  const data = await adminCreateLesson({ courseId: id, body, adminUid });
  return ok(data, 201);
}, { limit: 40 });
