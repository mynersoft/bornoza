import { connectDB } from "@/lib/connectDB";
import { AppError } from "@/lib/errors";
import { serializeNotification } from "@/lib/notificationHelpers";
import {
  handleRouteError,
  ok,
  readJson,
  requireAdmin,
} from "@/lib/routeAuth";
import Notification, { NOTIFICATION_TYPES } from "@/models/Notification";
import User from "@/models/User";

export const runtime = "nodejs";

function escapeRegex(value = "") {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function adminGetNotificationsOverview({
  page = 1,
  limit = 25,
  type = "all",
  search = "",
  inactiveDays = 2,
  now = new Date(),
} = {}) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.max(1, Math.min(50, Number(limit) || 25));
  const skip = (safePage - 1) * safeLimit;

  const safeInactiveDays = Math.max(1, Math.min(90, Number(inactiveDays) || 2));
  const cutoff = new Date(now.getTime() - safeInactiveDays * 24 * 60 * 60 * 1000);

  const filter = {};
  if (type && type !== "all" && NOTIFICATION_TYPES.includes(type)) {
    filter.type = type;
  }
  const cleanSearch = typeof search === "string" ? search.trim() : "";
  if (cleanSearch) {
    const rx = new RegExp(escapeRegex(cleanSearch), "i");
    filter.$or = [{ title: rx }, { message: rx }, { userId: rx }];
  }

  const [
    docs,
    total,
    totalSent,
    unreadCount,
    purchaseAlertsCount,
    streakRemindersCount,
    irregularCount,
    irregularSample,
  ] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(safeLimit).lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({}),
    Notification.countDocuments({ isRead: false }),
    Notification.countDocuments({ type: "course_purchase" }),
    Notification.countDocuments({ type: "streak_reminder" }),
    User.countDocuments({
      status: "active",
      $or: [
        { lastActiveAt: { $lte: cutoff } },
        { lastActiveAt: null, lastLoginAt: { $lte: cutoff } },
      ],
    }),
    User.find({
      status: "active",
      $or: [
        { lastActiveAt: { $lte: cutoff } },
        { lastActiveAt: null, lastLoginAt: { $lte: cutoff } },
      ],
    })
      .select("firebaseUid name email lastActiveAt lastLoginAt")
      .sort({ lastActiveAt: 1 })
      .limit(8)
      .lean(),
  ]);

  const userIds = [...new Set(docs.map((d) => String(d.userId || "")).filter(Boolean))];
  const recipientUsers = userIds.length
    ? await User.find({ firebaseUid: { $in: userIds } })
        .select("firebaseUid name email")
        .lean()
    : [];
  const userMap = new Map(recipientUsers.map((u) => [String(u.firebaseUid), u]));

  return {
    items: docs.map((d) => {
      const recipient = userMap.get(String(d.userId || ""));
      return {
        ...serializeNotification(d),
        recipientName: recipient?.name || d.userId,
        recipientEmail: recipient?.email || "",
      };
    }),
    page: safePage,
    limit: safeLimit,
    total,
    totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    summary: {
      totalSent: Number(totalSent || 0),
      unreadCount: Number(unreadCount || 0),
      purchaseAlertsCount: Number(purchaseAlertsCount || 0),
      streakRemindersCount: Number(streakRemindersCount || 0),
      irregularStudentsCount: Number(irregularCount || 0),
      inactiveDays: safeInactiveDays,
    },
    irregularPreview: irregularSample.map((u) => ({
      uid: u.firebaseUid,
      name: u.name || "Learner",
      email: u.email || "",
      lastSeenAt: u.lastActiveAt || u.lastLoginAt || null,
    })),
  };
}

async function adminSendNotifications({ adminUid = "", body = {}, now = new Date() } = {}) {
  const title = typeof body?.title === "string" ? body.title.trim().slice(0, 140) : "";
  const message = typeof body?.message === "string" ? body.message.trim().slice(0, 1000) : "";
  const rawType = typeof body?.type === "string" ? body.type.trim() : "admin_message";
  const type = NOTIFICATION_TYPES.includes(rawType) ? rawType : "admin_message";
  const actionRoute =
    typeof body?.actionRoute === "string" ? body.actionRoute.trim().slice(0, 200) : "";
  const actionLabel =
    typeof body?.actionLabel === "string" ? body.actionLabel.trim().slice(0, 60) : "";
  const audience = typeof body?.audience === "string" ? body.audience.trim().toLowerCase() : "all";
  const inactiveDays = Math.max(1, Math.min(90, Number(body?.inactiveDays) || 2));

  if (!title || title.length < 2) {
    throw new AppError(400, "INVALID_TITLE", "Notification title is required.");
  }
  if (!message || message.length < 2) {
    throw new AppError(400, "INVALID_MESSAGE", "Notification message is required.");
  }

  let recipientUids = [];

  if (audience === "specific") {
    const rawTargets = String(body?.recipientQuery || body?.recipientIds || "")
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (rawTargets.length === 0) {
      throw new AppError(
        400,
        "RECIPIENTS_REQUIRED",
        "Enter at least one student email or Firebase UID for specific targeting."
      );
    }

    const emailTargets = rawTargets.filter((t) => t.includes("@")).map((t) => t.toLowerCase());
    const uidTargets = rawTargets.filter((t) => !t.includes("@"));

    const matchedUsers = await User.find({
      $or: [
        ...(emailTargets.length ? [{ email: { $in: emailTargets } }] : []),
        ...(uidTargets.length ? [{ firebaseUid: { $in: uidTargets } }] : []),
      ],
    })
      .select("firebaseUid")
      .lean();

    recipientUids = [...new Set(matchedUsers.map((u) => String(u.firebaseUid)).filter(Boolean))];
  } else if (audience === "irregular") {
    const cutoff = new Date(now.getTime() - inactiveDays * 24 * 60 * 60 * 1000);
    const irregularUsers = await User.find({
      status: "active",
      $or: [
        { lastActiveAt: { $lte: cutoff } },
        { lastActiveAt: null, lastLoginAt: { $lte: cutoff } },
      ],
    })
      .select("firebaseUid")
      .limit(5000)
      .lean();
    recipientUids = irregularUsers.map((u) => String(u.firebaseUid)).filter(Boolean);
  } else if (audience === "paid") {
    const paidUsers = await User.find({
      status: "active",
      subscriptionStatus: { $in: ["active", "trial"] },
    })
      .select("firebaseUid")
      .limit(5000)
      .lean();
    recipientUids = paidUsers.map((u) => String(u.firebaseUid)).filter(Boolean);
  } else if (audience === "free") {
    const freeUsers = await User.find({
      status: "active",
      subscriptionStatus: { $in: ["free", "expired", "cancelled"] },
    })
      .select("firebaseUid")
      .limit(5000)
      .lean();
    recipientUids = freeUsers.map((u) => String(u.firebaseUid)).filter(Boolean);
  } else {
    const allUsers = await User.find({ status: "active" })
      .select("firebaseUid")
      .limit(5000)
      .lean();
    recipientUids = allUsers.map((u) => String(u.firebaseUid)).filter(Boolean);
  }

  if (recipientUids.length === 0) {
    return {
      sentCount: 0,
      audience,
      type,
      message: "No matching active students found for this audience.",
    };
  }

  const campaignKey = `admin:${audience}:${Date.now().toString(36)}`;
  const docsToInsert = recipientUids.map((uid) => ({
    userId: uid,
    type,
    title,
    message,
    actionRoute,
    actionLabel,
    isRead: false,
    source: "admin",
    sentByAdminUid: String(adminUid || ""),
    campaignKey,
    meta: { audience, inactiveDays: audience === "irregular" ? inactiveDays : undefined },
  }));

  const chunkSize = 500;
  for (let i = 0; i < docsToInsert.length; i += chunkSize) {
    await Notification.insertMany(docsToInsert.slice(i, i + chunkSize), { ordered: false });
  }

  return {
    sentCount: docsToInsert.length,
    audience,
    type,
    campaignKey,
    message: `Sent notification to ${docsToInsert.length} student(s).`,
  };
}

export async function GET(request) {
  try {
    const auth = await requireAdmin(request, { limit: 60 });
    if (auth.error) return auth.error;
    await connectDB();
      const { searchParams } = new URL(request.url);
      const data = await adminGetNotificationsOverview({
        page: Number(searchParams.get("page")) || 1,
        limit: Number(searchParams.get("limit")) || 25,
        type: searchParams.get("type") || "all",
        search: searchParams.get("search") || "",
        inactiveDays: Number(searchParams.get("inactiveDays")) || 2,
      });
      return ok(data);

  } catch (error) {
    return handleRouteError("GET /api/v1/admin/notifications ERROR:", error, "Request failed.");
  }
}

export async function POST(request, context) {
  try {
    const auth = await requireAdmin(request, { limit: 30 });
    if (auth.error) return auth.error;
    await connectDB();
    const { adminUid } = { ...(context || {}), adminUid: auth.adminUid };
      const body = await readJson(request);
      const data = await adminSendNotifications({
        adminUid: adminUid || "",
        body,
      });
      return ok(data, 201);

  } catch (error) {
    return handleRouteError("POST /api/v1/admin/notifications ERROR:", error, "Request failed.");
  }
}
