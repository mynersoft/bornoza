"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Bell,
  Flame,
  GraduationCap,
  Megaphone,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import { ErrorCard, LoadingSkeleton, StatusBanner } from "@/components/common/UiPrimitives";
import { adminApi } from "@/lib/adminApi";

const NOTIFICATION_TEMPLATES = [
  {
    id: "streak_irregular",
    label: "Irregular Streak Reminder",
    type: "streak_reminder",
    audience: "irregular",
    actionRoute: "/vocabulary",
    actionLabel: "Practice Now",
    title: "Keep Your English Streak Going!",
    message:
      "We noticed you missed your daily practice recently. Take just 5 minutes today for daily words or spoken patterns to rebuild your streak!",
  },
  {
    id: "course_promo",
    label: "Course & Enrollment Notice",
    type: "course_purchase",
    audience: "free",
    actionRoute: "/courses",
    actionLabel: "Browse Courses",
    title: "New Guided Lessons & Course Access Ready",
    message:
      "Explore our structured 60-day spoken English courses with downloadable PDF notes, video classes, and audio drills.",
  },
  {
    id: "announcement",
    label: "General Announcement",
    type: "announcement",
    audience: "all",
    actionRoute: "/",
    actionLabel: "Open Hub",
    title: "Platform Update from Bornoza",
    message:
      "New vocabulary decks and reading exercises have been added. Check them out today!",
  },
  {
    id: "study_tip",
    label: "Daily Study Tip",
    type: "study_tip",
    audience: "all",
    actionRoute: "/patterns",
    actionLabel: "Practice Patterns",
    title: "Daily English Tip: Speak Out Loud",
    message:
      "Repeat 5 new sentences aloud every morning to improve pronunciation confidence and spoken fluency faster.",
  },
];

const AUDIENCE_OPTIONS = [
  { id: "all", label: "All Active Students" },
  { id: "irregular", label: "Irregular Streak Students (Inactive 2+ days)" },
  { id: "paid", label: "Paid / Trial Subscribers" },
  { id: "free", label: "Free Tier Students" },
  { id: "specific", label: "Specific Student(s) by Email or UID" },
];

const TYPE_OPTIONS = [
  { id: "announcement", label: "Announcement" },
  { id: "streak_reminder", label: "Streak Reminder" },
  { id: "course_purchase", label: "Course / Purchase Alert" },
  { id: "subscription", label: "Subscription Notice" },
  { id: "study_tip", label: "Study Tip" },
  { id: "admin_message", label: "Admin Message" },
  { id: "system", label: "System Notice" },
];

const ROUTE_OPTIONS = [
  { value: "", label: "No redirect link" },
  { value: "/courses", label: "Structured Courses (/courses)" },
  { value: "/vocabulary", label: "Vocabulary Hub (/vocabulary)" },
  { value: "/patterns", label: "Spoken Patterns (/patterns)" },
  { value: "/reading", label: "Reading Practice (/reading)" },
  { value: "/listening", label: "Listening Practice (/listening)" },
  { value: "/bornoza-talk", label: "Bornoza Talk (/bornoza-talk)" },
  { value: "/profile", label: "Profile & Progress (/profile)" },
  { value: "/subscription", label: "Subscription Plans (/subscription)" },
];

export function AdminNotificationsSection() {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [banner, setBanner] = useState(null);

  const [typeFilter, setTypeFilter] = useState("all");
  const [page, setPage] = useState(1);

  const [audience, setAudience] = useState("irregular");
  const [type, setType] = useState("streak_reminder");
  const [inactiveDays, setInactiveDays] = useState(2);
  const [recipientQuery, setRecipientQuery] = useState("");
  const [title, setTitle] = useState(NOTIFICATION_TEMPLATES[0].title);
  const [message, setMessage] = useState(NOTIFICATION_TEMPLATES[0].message);
  const [actionRoute, setActionRoute] = useState("/vocabulary");
  const [actionLabel, setActionLabel] = useState("Practice Now");
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listNotifications({
        page,
        limit: 20,
        type: typeFilter,
        inactiveDays,
      });
      setOverview(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load notifications.");
    } finally {
      setLoading(false);
    }
  }, [page, typeFilter, inactiveDays]);

  useEffect(() => {
    void load();
  }, [load]);

  const applyTemplate = (tpl) => {
    setType(tpl.type);
    setAudience(tpl.audience);
    setTitle(tpl.title);
    setMessage(tpl.message);
    setActionRoute(tpl.actionRoute);
    setActionLabel(tpl.actionLabel);
    setBanner(null);
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (sending) return;
    setSending(true);
    setBanner(null);
    try {
      const res = await adminApi.sendNotifications({
        audience,
        type,
        title,
        message,
        actionRoute,
        actionLabel,
        inactiveDays,
        recipientQuery,
      });
      setBanner({
        tone: res.sentCount > 0 ? "success" : "info",
        text: res.message || `Sent to ${res.sentCount} student(s).`,
      });
      setPage(1);
      await load();
    } catch (err) {
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not send notifications.",
      });
    } finally {
      setSending(false);
    }
  };

  const handleQuickIrregularSend = async () => {
    if (sending) return;
    setSending(true);
    setBanner(null);
    try {
      const res = await adminApi.sendNotifications({
        audience: "irregular",
        type: "streak_reminder",
        inactiveDays,
        title: "Don't Break Your Learning Rhythm!",
        message: `You haven't practiced in ${inactiveDays}+ days. Complete just 5 quick words or patterns today to keep your English improving.`,
        actionRoute: "/vocabulary",
        actionLabel: "Resume Practice",
      });
      setBanner({
        tone: res.sentCount > 0 ? "success" : "info",
        text: res.message || `Sent irregular streak alert to ${res.sentCount} student(s).`,
      });
      setPage(1);
      await load();
    } catch (err) {
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not send irregular streak reminders.",
      });
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await adminApi.deleteNotification(id);
      await load();
    } catch (err) {
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Delete failed.",
      });
    }
  };

  if (loading && !overview) return <LoadingSkeleton rows={5} />;
  if (error && !overview) return <ErrorCard message={error} onRetry={load} />;

  const summary = overview?.summary || {};
  const items = overview?.items || [];
  const totalPages = overview?.totalPages || 1;
  const irregularPreview = overview?.irregularPreview || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
            Notification Center
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Send announcements, course updates, and irregular streak alerts. Course purchases notify automatically.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {banner && (
        <StatusBanner
          tone={banner.tone}
          message={banner.text}
          onDismiss={() => setBanner(null)}
        />
      )}

      {/* Summary KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Total Notifications
            </span>
            <Bell className="h-4 w-4 text-indigo-500" />
          </div>
          <p className="mt-2 font-display text-2xl font-extrabold">
            {Number(summary.totalSent ?? 0).toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {Number(summary.unreadCount ?? 0).toLocaleString()} unread by students
          </p>
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Course Purchase Alerts
            </span>
            <GraduationCap className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 font-display text-2xl font-extrabold">
            {Number(summary.purchaseAlertsCount ?? 0).toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500">Auto-triggered on paid checkout & grants</p>
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Streak Reminders Sent
            </span>
            <Flame className="h-4 w-4 text-orange-500" />
          </div>
          <p className="mt-2 font-display text-2xl font-extrabold">
            {Number(summary.streakRemindersCount ?? 0).toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500">Auto + admin re-engagement alerts</p>
        </div>

        <div className="rounded-3xl border border-orange-200 bg-orange-50/60 p-5 dark:border-orange-900/50 dark:bg-orange-950/20">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-orange-700 dark:text-orange-300">
              Irregular Learners ({inactiveDays}d+)
            </span>
            <Users className="h-4 w-4 text-orange-600 dark:text-orange-400" />
          </div>
          <p className="mt-2 font-display text-2xl font-extrabold text-orange-900 dark:text-orange-100">
            {Number(summary.irregularStudentsCount ?? 0).toLocaleString()}
          </p>
          <button
            type="button"
            disabled={sending || !summary.irregularStudentsCount}
            onClick={handleQuickIrregularSend}
            className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-orange-700 disabled:opacity-50"
          >
            <Flame className="h-3.5 w-3.5" />
            Remind Irregular Now
          </button>
        </div>
      </div>

      {/* Composer + Irregular Preview */}
      <div className="grid gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleSend}
          className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] lg:col-span-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Megaphone className="h-5 w-5 text-[#0E6B3B] dark:text-emerald-400" />
              <h3 className="font-display text-base font-extrabold">Compose Notification</h3>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {NOTIFICATION_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => applyTemplate(tpl)}
                  className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:border-emerald-300 hover:bg-emerald-50 hover:text-[#0E6B3B] dark:border-slate-700 dark:text-slate-300 dark:hover:bg-emerald-950/40"
                >
                  <Sparkles className="h-3 w-3" />
                  {tpl.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-500">Audience</label>
              <select
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold outline-none dark:border-slate-700 dark:bg-slate-900"
              >
                {AUDIENCE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-500">
                Notification Category
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold outline-none dark:border-slate-700 dark:bg-slate-900"
              >
                {TYPE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {audience === "irregular" && (
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-500">
                Inactive Threshold (Days without activity)
              </label>
              <input
                type="number"
                min={1}
                max={90}
                value={inactiveDays}
                onChange={(e) => setInactiveDays(Math.max(1, Number(e.target.value) || 2))}
                className="h-10 w-40 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold outline-none dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          )}

          {audience === "specific" && (
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-500">
                Student Emails or Firebase UIDs (comma or newline separated)
              </label>
              <textarea
                rows={2}
                value={recipientQuery}
                onChange={(e) => setRecipientQuery(e.target.value)}
                placeholder="student@gmail.com, another@gmail.com"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs outline-none dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-500">Title</label>
            <input
              type="text"
              required
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Notification title..."
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold outline-none dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-500">Message</label>
            <textarea
              rows={3}
              required
              maxLength={1000}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write notification message for students..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm outline-none dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-500">
                Action Destination
              </label>
              <select
                value={actionRoute}
                onChange={(e) => setActionRoute(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold outline-none dark:border-slate-700 dark:bg-slate-900"
              >
                {ROUTE_OPTIONS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-500">
                Action Button Label
              </label>
              <input
                type="text"
                maxLength={60}
                value={actionLabel}
                onChange={(e) => setActionLabel(e.target.value)}
                placeholder="Open"
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold outline-none dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={sending}
            className="inline-flex items-center gap-2 rounded-2xl bg-[#0E6B3B] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#0B552F] disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            {sending ? "Sending..." : "Send Notification"}
          </button>
        </form>

        {/* Irregular Preview Sidebar */}
        <div className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          <h3 className="font-display text-base font-extrabold">Irregular Learners Sample</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Students inactive {inactiveDays}+ days who benefit from streak alerts
          </p>

          {irregularPreview.length === 0 ? (
            <p className="mt-4 text-xs text-slate-500">
              All active students have studied within the last {inactiveDays} day(s).
            </p>
          ) : (
            <div className="mt-4 space-y-2.5">
              {irregularPreview.map((st) => (
                <div
                  key={st.uid}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-slate-100 p-2.5 dark:border-slate-800"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-slate-800 dark:text-slate-100">
                      {st.name}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">{st.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAudience("specific");
                      setType("streak_reminder");
                      setRecipientQuery(st.email || st.uid);
                      setTitle("We Miss Your Daily English Practice!");
                      setMessage(
                        `Hi ${st.name}, spend 5 minutes on today's words or patterns to restart your streak.`
                      );
                      setActionRoute("/vocabulary");
                      setActionLabel("Practice Now");
                    }}
                    className="shrink-0 rounded-lg bg-orange-50 px-2 py-1 text-[10px] font-bold text-orange-700 hover:bg-orange-100 dark:bg-orange-950/50 dark:text-orange-300"
                  >
                    Target
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Delivery History */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-base font-extrabold">Sent Notifications History</h3>
          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="all">All Categories</option>
            {TYPE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {items.length === 0 ? (
          <p className="mt-4 text-xs text-slate-500">No notifications recorded yet.</p>
        ) : (
          <div className="mt-4 space-y-2.5">
            {items.map((n) => (
              <div
                key={n.id}
                className="flex items-start justify-between gap-3 rounded-2xl border border-slate-100 p-3.5 dark:border-slate-800"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-extrabold uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {n.type}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        n.isRead
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                          : "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                      }`}
                    >
                      {n.isRead ? "Read" : "Unread"}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500">
                      To: {n.recipientName} {n.recipientEmail ? `(${n.recipientEmail})` : ""}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-bold text-slate-900 dark:text-white">{n.title}</p>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">{n.message}</p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {n.createdAt ? new Date(n.createdAt).toLocaleString() : ""} · Source: {n.source}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void handleDelete(n.id)}
                  aria-label="Delete notification record"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        {totalPages > 1 && (
          <div className="mt-4 flex items-center justify-between text-xs font-bold">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-xl border border-slate-200 px-3 py-1.5 disabled:opacity-40 dark:border-slate-700"
            >
              Previous
            </button>
            <span className="text-slate-500">
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-xl border border-slate-200 px-3 py-1.5 disabled:opacity-40 dark:border-slate-700"
            >
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
