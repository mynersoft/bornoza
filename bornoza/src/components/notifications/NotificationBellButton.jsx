"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  Bell,
  CheckCheck,
  Crown,
  Flame,
  GraduationCap,
  Loader2,
  Megaphone,
  RefreshCw,
  Sparkles,
  Trash2,
} from "lucide-react";
import { ModalWrapper } from "@/components/common/UiPrimitives";
import { useAuth } from "@/components/providers/AuthContext";
import { apiRequest } from "@/lib/apiClient";
import { queryClient, queryKeys } from "@/lib/queryClient";

function getNotificationMeta(type) {
  switch (type) {
    case "course_purchase":
      return {
        icon: GraduationCap,
        badge: "Course",
        tone: "bg-emerald-100 text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300",
      };
    case "streak_reminder":
      return {
        icon: Flame,
        badge: "Streak",
        tone: "bg-orange-100 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300",
      };
    case "subscription":
      return {
        icon: Crown,
        badge: "Plan",
        tone: "bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300",
      };
    case "study_tip":
      return {
        icon: Sparkles,
        badge: "Tip",
        tone: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
      };
    default:
      return {
        icon: Megaphone,
        badge: "Notice",
        tone: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300",
      };
  }
}

function formatTimeAgo(isoString) {
  if (!isoString) return "";
  const ms = Date.now() - new Date(isoString).getTime();
  if (!Number.isFinite(ms) || ms < 60_000) return "Just now";
  const mins = Math.floor(ms / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(isoString).toLocaleDateString();
}

export function NotificationBellButton() {
  const router = useRouter();
  const { firebaseUser, backendUser } = useAuth();
  const uid = firebaseUser?.uid || "anon";

  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("all");
  const [busyId, setBusyId] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);

  const {
    data,
    isLoading,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: queryKeys.notifications(uid),
    queryFn: ({ signal }) => apiRequest("/api/v1/notifications?limit=30", { signal }),
    enabled: Boolean(firebaseUser?.uid && open),
    staleTime: 60_000,
    gcTime: Infinity,
    refetchOnMount: true,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchInterval: false,
  });

  const items = data?.items ?? [];
  const unreadCount =
    typeof data?.unreadCount === "number"
      ? data.unreadCount
      : Number(backendUser?.unreadNotificationsCount ?? 0);

  const visibleItems = useMemo(() => {
    if (filter === "unread") return items.filter((n) => !n.isRead);
    return items;
  }, [items, filter]);

  const handleOpen = () => {
    setOpen(true);
    if (firebaseUser?.uid) {
      void refetch();
    }
  };

  const handleMarkRead = async (item) => {
    if (!item || item.isRead) {
      if (item?.actionRoute) {
        setOpen(false);
        router.push(item.actionRoute);
      }
      return;
    }

    setBusyId(item.id);
    queryClient.setQueryData(queryKeys.notifications(uid), (old) => {
      if (!old) return old;
      const nextItems = (old.items || []).map((n) =>
        n.id === item.id ? { ...n, isRead: true, readAt: new Date().toISOString() } : n
      );
      return {
        ...old,
        items: nextItems,
        unreadCount: nextItems.filter((n) => !n.isRead).length,
      };
    });

    try {
      const res = await apiRequest(`/api/v1/notifications/${item.id}`, {
        method: "PATCH",
      });
      if (typeof res?.unreadCount === "number") {
        queryClient.setQueryData(queryKeys.notifications(uid), (old) =>
          old ? { ...old, unreadCount: res.unreadCount } : old
        );
      }
    } catch {
      void refetch();
    } finally {
      setBusyId(null);
      if (item.actionRoute) {
        setOpen(false);
        router.push(item.actionRoute);
      }
    }
  };

  const handleMarkAllRead = async () => {
    if (markingAll || unreadCount === 0) return;
    setMarkingAll(true);
    queryClient.setQueryData(queryKeys.notifications(uid), (old) => {
      if (!old) return old;
      return {
        ...old,
        items: (old.items || []).map((n) => ({
          ...n,
          isRead: true,
          readAt: n.readAt || new Date().toISOString(),
        })),
        unreadCount: 0,
      };
    });
    try {
      await apiRequest("/api/v1/notifications", { method: "PATCH" });
    } catch {
      void refetch();
    } finally {
      setMarkingAll(false);
    }
  };

  const handleDelete = async (e, id) => {
    e.stopPropagation();
    setBusyId(id);
    queryClient.setQueryData(queryKeys.notifications(uid), (old) => {
      if (!old) return old;
      const nextItems = (old.items || []).filter((n) => n.id !== id);
      return {
        ...old,
        items: nextItems,
        unreadCount: nextItems.filter((n) => !n.isRead).length,
      };
    });
    try {
      await apiRequest(`/api/v1/notifications/${id}`, { method: "DELETE" });
    } catch {
      void refetch();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        aria-label="Open notifications"
        className="relative flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-700 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex min-w-[18px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-extrabold leading-4 text-white shadow-xs">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      <ModalWrapper
        open={open}
        onClose={() => setOpen(false)}
        title="Notifications"
        maxWidth="max-w-lg"
      >
        <div className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
              {[
                { id: "all", label: `All (${items.length})` },
                { id: "unread", label: `Unread (${unreadCount})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                    filter === tab.id
                      ? "bg-white text-[#0E6B3B] shadow-2xs dark:bg-slate-900 dark:text-emerald-300"
                      : "text-slate-500 hover:text-slate-800 dark:text-slate-300"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  type="button"
                  disabled={markingAll}
                  onClick={handleMarkAllRead}
                  className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-[#0E6B3B] transition hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Mark all read
                </button>
              )}
              <button
                type="button"
                disabled={isFetching}
                onClick={() => void refetch()}
                aria-label="Refresh notifications"
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
              </button>
            </div>
          </div>

          {isLoading && items.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-10 text-xs font-semibold text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-[#0E6B3B]" />
              Loading notifications...
            </div>
          ) : visibleItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-10 text-center dark:border-slate-700">
              <Bell className="mx-auto h-7 w-7 text-slate-400" />
              <p className="mt-2 font-display text-sm font-bold text-slate-800 dark:text-slate-100">
                {filter === "unread" ? "No unread notifications" : "No notifications yet"}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Course updates, streak reminders, and important notices will appear here.
              </p>
            </div>
          ) : (
            <div className="max-h-[60vh] space-y-2.5 overflow-y-auto pr-1">
              {visibleItems.map((item) => {
                const meta = getNotificationMeta(item.type);
                const Icon = meta.icon;
                return (
                  <div
                    key={item.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => void handleMarkRead(item)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        void handleMarkRead(item);
                      }
                    }}
                    className={`group relative flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 text-left transition ${
                      item.isRead
                        ? "border-slate-100 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900/50 dark:hover:bg-slate-800/60"
                        : "border-emerald-200 bg-emerald-50/45 hover:bg-emerald-50/80 dark:border-emerald-800/60 dark:bg-emerald-950/25 dark:hover:bg-emerald-950/40"
                    }`}
                  >
                    <div
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${meta.tone}`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${meta.tone}`}
                          >
                            {meta.badge}
                          </span>
                          {!item.isRead && (
                            <span className="h-2 w-2 rounded-full bg-emerald-500" />
                          )}
                        </div>
                        <span className="text-[11px] text-slate-400">
                          {formatTimeAgo(item.createdAt)}
                        </span>
                      </div>

                      <p className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        {item.message}
                      </p>

                      {item.actionRoute && (
                        <span className="mt-2 inline-flex items-center text-[11px] font-bold text-[#0E6B3B] dark:text-emerald-400">
                          {item.actionLabel || "Open"} →
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={(e) => void handleDelete(e, item.id)}
                      aria-label="Delete notification"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 opacity-70 transition hover:bg-rose-50 hover:text-rose-600 group-hover:opacity-100 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </ModalWrapper>
    </>
  );
}
