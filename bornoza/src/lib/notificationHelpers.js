import Notification, { NOTIFICATION_TYPES } from "../models/Notification.js";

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
