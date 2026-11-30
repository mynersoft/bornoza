import { ok } from "@/lib/response";
import { withAdmin } from "@/lib/adminGuard";
import { adminUpdatePurchaseStatus } from "@/modules/admin/adminPurchases.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const PATCH = withAdmin(
  async (req, { params }, { user }) => {
    const resolved = await params;
    const body = await req.json().catch(() => ({}));
    const data = await adminUpdatePurchaseStatus({
      purchaseId: resolved?.id,
      body,
      adminUid: user?.firebaseUid || "",
    });
    return ok(data);
  },
  { limit: 30 }
);
