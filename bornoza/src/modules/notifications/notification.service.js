import mongoose from "mongoose";
import { AppError } from "../../lib/errors.js";
import Notification, { NOTIFICATION_TYPES } from "../../models/Notification.js";
import User from "../../models/User.js";

function escapeRegex(value = "") {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getDhakaDateString(date = new Date()) {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Dhaka",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function serializeNotification(doc) {
  if (!doc) return null;
  return {
    id: String(doc._id),
    userId: String(doc.userId || ""),
    type: doc.type || "admin_message",
    title: doc.title || "",
    message: doc.message || "",
    actionRoute: doc.actionRoute || "",
    actionLabel: doc.actionLabel || "",
    isRead: Boolean(doc.isRead),
    readAt: doc.readAt ? new Date(doc.readAt).toISOString() : null,
    source: doc.source || "system",
    campaignKey: doc.campaignKey || "",
    meta: doc.meta || null,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
  };
}

export async function createNotification({
  userId,
  type = "admin_message",
  title,
  message,
  actionRoute = "",
  actionLabel = "",
  source = "system",
  sentByAdminUid = "",
  campaignKey = "",
  meta = null,
}) {
  const cleanUserId = String(userId || "").trim();
  const cleanTitle = String(title || "").trim().slice(0, 140);
  const cleanMessage = String(message || "").trim().slice(0, 1000);
  if (!cleanUserId || !cleanTitle || !cleanMessage) {
    return null;
  }

  const safeType = NOTIFICATION_TYPES.includes(type) ? type : "admin_message";
  const cleanCampaignKey = String(campaignKey || "").trim().slice(0, 180);

  if (cleanCampaignKey) {
    const existing = await Notification.findOne({
      userId: cleanUserId,
      campaignKey: cleanCampaignKey,
    })
      .select("_id")
      .lean();
    if (existing) {
      return null;
    }
  }

  const created = await Notification.create({
    userId: cleanUserId,
    type: safeType,
    title: cleanTitle,
    message: cleanMessage,
    actionRoute: String(actionRoute || "").trim().slice(0, 200),
    actionLabel: String(actionLabel || "").trim().slice(0, 60),
    source: ["system", "admin", "automation"].includes(source) ? source : "system",
    sentByAdminUid: String(sentByAdminUid || "").trim(),
    campaignKey: cleanCampaignKey,
    meta: meta || null,
  });

  return serializeNotification(created.toObject());
}

export async function createCoursePurchaseNotification({
  userId,
  courseId = "",
  courseTitle = "Premium Course",
  amount = 0,
  currency = "BDT",
  tranId = "",
  manual = false,
}) {
  if (!userId) return null;
  const cleanTitle = String(courseTitle || "Premium Course").trim();
  const numericAmount = Math.max(0, Number(amount || 0));
  const priceText = numericAmount > 0 ? ` (${currency} ${numericAmount.toLocaleString()})` : "";
  const campaignKey = tranId ? `course_purchase:${String(tranId).trim()}` : "";

  return createNotification({
    userId,
    type: "course_purchase",
    title: manual ? `Course Unlocked: ${cleanTitle}` : `Course Purchase Confirmed`,
    message: manual
      ? `Your enrollment for "${cleanTitle}" is now active. Start learning today!`
      : `Thank you! Payment confirmed${priceText} for "${cleanTitle}". All lessons are now unlocked.`,
    actionRoute: "/courses",
    actionLabel: "Open Course",
    source: manual ? "admin" : "system",
    campaignKey,
    meta: {
      courseId: courseId ? String(courseId) : "",
      courseTitle: cleanTitle,
      amount: numericAmount,
      currency,
      tranId: String(tranId || ""),
    },
  });
}

export async function checkAndCreateIrregularStreakNotification(userDoc, now = new Date()) {
  if (!userDoc?.firebaseUid) return null;
  const lastActivity = userDoc.lastActiveAt || userDoc.lastLoginAt;
  if (!lastActivity) return null;

  const hoursSinceActive = (now.getTime() - new Date(lastActivity).getTime()) / (1000 * 60 * 60);
  // Remind only if inactive for at least 36 hours (irregular attendance)
  if (!Number.isFinite(hoursSinceActive) || hoursSinceActive < 36) {
    return null;
  }

  const daysInactive = Math.max(2, Math.floor(hoursSinceActive / 24));
  const todayDhaka = getDhakaDateString(now);
  const campaignKey = `irregular_streak:${todayDhaka}`;

  return createNotification({
    userId: userDoc.firebaseUid,
    type: "streak_reminder",
    title: "Keep Your English Streak Alive!",
    message: `It looks like you missed practice for ${daysInactive} day(s). Spend just 5 minutes with daily words or patterns today to get back on track!`,
    actionRoute: "/vocabulary",
    actionLabel: "Practice Now",
    source: "automation",
    campaignKey,
    meta: { daysInactive, date: todayDhaka },
  });
}

export async function getUnreadNotificationCount(userId) {
  if (!userId) return 0;
  return Notification.countDocuments({ userId: String(userId), isRead: false });
}

export async function listStudentNotifications({
  userDoc,
  limit = 30,
  unreadOnly = false,
  now = new Date(),
} = {}) {
  const userId = String(userDoc?.firebaseUid || "").trim();
  if (!userId) {
    throw new AppError(401, "UNAUTHORIZED", "Authentication required.");
  }

  try {
    await checkAndCreateIrregularStreakNotification(userDoc, now);
  } catch {
    // Non-blocking safeguard
  }

  const safeLimit = Math.max(1, Math.min(60, Number(limit) || 30));
  const filter = { userId };
  if (unreadOnly) filter.isRead = false;

  const [docs, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).limit(safeLimit).lean(),
    Notification.countDocuments({ userId, isRead: false }),
  ]);

  return {
    items: docs.map(serializeNotification),
    unreadCount: Number(unreadCount || 0),
  };
}

export async function markNotificationRead({ userDoc, notificationId }) {
  const userId = String(userDoc?.firebaseUid || "").trim();
  if (!notificationId || !mongoose.Types.ObjectId.isValid(String(notificationId))) {
    throw new AppError(400, "INVALID_NOTIFICATION_ID", "Invalid notification ID.");
  }

  const updated = await Notification.findOneAndUpdate(
    { _id: new mongoose.Types.ObjectId(String(notificationId)), userId },
    { $set: { isRead: true, readAt: new Date() } },
    { new: true }
  ).lean();

  if (!updated) {
    throw new AppError(404, "NOTIFICATION_NOT_FOUND", "Notification not found.");
  }

  const unreadCount = await getUnreadNotificationCount(userId);
  return {
    notification: serializeNotification(updated),
    unreadCount,
  };
}

export async function markAllNotificationsRead({ userDoc }) {
  const userId = String(userDoc?.firebaseUid || "").trim();
  const now = new Date();
  const res = await Notification.updateMany(
    { userId, isRead: false },
    { $set: { isRead: true, readAt: now } }
  );

  return {
    modifiedCount: Number(res.modifiedCount || 0),
    unreadCount: 0,
  };
}

export async function deleteStudentNotification({ userDoc, notificationId }) {
  const userId = String(userDoc?.firebaseUid || "").trim();
  if (!notificationId || !mongoose.Types.ObjectId.isValid(String(notificationId))) {
    throw new AppError(400, "INVALID_NOTIFICATION_ID", "Invalid notification ID.");
  }

  const deleted = await Notification.findOneAndDelete({
    _id: new mongoose.Types.ObjectId(String(notificationId)),
    userId,
  }).lean();

  if (!deleted) {
    throw new AppError(404, "NOTIFICATION_NOT_FOUND", "Notification not found.");
  }

  const unreadCount = await getUnreadNotificationCount(userId);
  return { deleted: true, unreadCount };
}

export async function adminGetNotificationsOverview({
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

export async function adminSendNotifications({ adminUid = "", body = {}, now = new Date() } = {}) {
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

export async function adminDeleteNotification(notificationId) {
  if (!notificationId || !mongoose.Types.ObjectId.isValid(String(notificationId))) {
    throw new AppError(400, "INVALID_NOTIFICATION_ID", "Invalid notification ID.");
  }
  const deleted = await Notification.findByIdAndDelete(
    new mongoose.Types.ObjectId(String(notificationId))
  ).lean();
  if (!deleted) {
    throw new AppError(404, "NOTIFICATION_NOT_FOUND", "Notification not found.");
  }
  return { deleted: true };
}
