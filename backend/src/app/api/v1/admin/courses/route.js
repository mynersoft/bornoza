import { ok } from "@/lib/response";
import { withAdmin } from "@/lib/adminGuard";
import { adminCreateCourse, adminListCourses } from "@/modules/admin/adminCourses.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withAdmin(async (req) => {
  const { searchParams } = new URL(req.url);
  const data = await adminListCourses({
    search: searchParams.get("search") || "",
  });
  return ok(data);
}, { limit: 60 });

export const POST = withAdmin(async (req, { adminUid }) => {
  const body = await req.json();
  const data = await adminCreateCourse({ body, adminUid });
  return ok(data, 201);
}, { limit: 40 });
