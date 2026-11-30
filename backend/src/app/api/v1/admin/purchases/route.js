import { ok } from "@/lib/response";
import { withAdmin } from "@/lib/adminGuard";
import {
  adminCreateManualPurchase,
  adminListPurchases,
} from "@/modules/admin/adminPurchases.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withAdmin(
  async (req) => {
    const { searchParams } = new URL(req.url);
    const data = await adminListPurchases({
      page: Number(searchParams.get("page")) || 1,
      limit: Number(searchParams.get("limit")) || 20,
      search: searchParams.get("search") || "",
      status: searchParams.get("status") || "all",
      courseId: searchParams.get("courseId") || "",
    });
    return ok(data);
  },
  { limit: 60 }
);

export const POST = withAdmin(
  async (req, _ctx, { user }) => {
    const body = await req.json().catch(() => ({}));
    const data = await adminCreateManualPurchase({
      body,
      adminUid: user?.firebaseUid || "",
    });
    return ok(data, 201);
  },
  { limit: 30 }
);
