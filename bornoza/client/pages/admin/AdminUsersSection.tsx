import React, { useCallback, useEffect, useState } from "react";
import { Eye, Search, Shield, ShieldAlert, UserCheck } from "lucide-react";
import {
  ErrorCard,
  LoadingSkeleton,
  ModalWrapper,
  StatusBanner,
  StudentAvatar,
} from "../../components/common/UiPrimitives";
import { adminApi } from "../../lib/adminApi";
import type {
  AdminUserDetailResponse,
  AdminUserListResponse,
  AdminUserSummary,
} from "../../types/admin";

export function AdminUsersSection() {
  const [data, setData] = useState<AdminUserListResponse | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [subFilter, setSubFilter] = useState("all");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ tone: "success" | "error"; message: string } | null>(null);

  // User detail modal
  const [detail, setDetail] = useState<AdminUserDetailResponse | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [subForm, setSubForm] = useState({
    subscriptionStatus: "free",
    subscriptionPlan: "free",
    subscriptionExpiresAt: "",
  });
  const [savingAction, setSavingAction] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listUsers({
        page,
        limit: 15,
        search: search || undefined,
        role: roleFilter,
        status: statusFilter,
        subscriptionStatus: subFilter,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load user accounts.");
    } finally {
      setLoading(false);
    }
  }, [page, search, roleFilter, statusFilter, subFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const openDetail = async (user: AdminUserSummary) => {
    try {
      const res = await adminApi.getUserDetail(user.id);
      setDetail(res);
      setSubForm({
        subscriptionStatus: res.student.subscriptionStatus || "free",
        subscriptionPlan: res.student.subscriptionPlan || "free",
        subscriptionExpiresAt: res.student.subscriptionExpiresAt
          ? res.student.subscriptionExpiresAt.slice(0, 10)
          : "",
      });
      setDetailOpen(true);
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Failed to load user details.",
      });
    }
  };

  const handleStatusChange = async (
    id: string,
    status: "active" | "suspended" | "deactivated"
  ) => {
    setSavingAction(true);
    try {
      const res = await adminApi.updateUserStatus(id, status);
      setBanner({
        tone: "success",
        message: `Account status set to ${res.student.status}.`,
      });
      if (detail && detail.student.id === id) {
        setDetail({ ...detail, student: res.student });
      }
      await load();
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Failed to update status.",
      });
    } finally {
      setSavingAction(false);
    }
  };

  const handleRoleChange = async (id: string, role: "student" | "admin") => {
    if (
      role === "admin" &&
      !window.confirm("Grant administrator console access to this account?")
    ) {
      return;
    }
    setSavingAction(true);
    try {
      const res = await adminApi.updateUserRole(id, role);
      setBanner({
        tone: "success",
        message: `Role updated to ${res.student.role}.`,
      });
      if (detail && detail.student.id === id) {
        setDetail({ ...detail, student: res.student });
      }
      await load();
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Failed to update role.",
      });
    } finally {
      setSavingAction(false);
    }
  };

  const handleSaveSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setSavingAction(true);
    try {
      const res = await adminApi.updateUserSubscription(detail.student.id, {
        subscriptionStatus: subForm.subscriptionStatus,
        subscriptionPlan: subForm.subscriptionPlan,
        subscriptionExpiresAt: subForm.subscriptionExpiresAt || null,
      });
      setDetail({ ...detail, student: res.student });
      setBanner({ tone: "success", message: "Subscription updated." });
      await load();
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Failed to update subscription.",
      });
    } finally {
      setSavingAction(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
          User Management
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Manage learner &amp; admin accounts, access roles, account status, and premium subscriptions.
        </p>
      </div>

      {banner && (
        <StatusBanner
          tone={banner.tone}
          message={banner.message}
          onDismiss={() => setBanner(null)}
        />
      )}

      {data && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
            <p className="text-[11px] font-bold uppercase text-slate-400">Total Students</p>
            <p className="mt-1 font-display text-xl font-extrabold">{data.counts.totalStudents}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
            <p className="text-[11px] font-bold uppercase text-slate-400">Active</p>
            <p className="mt-1 font-display text-xl font-extrabold text-emerald-600">
              {data.counts.activeCount}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
            <p className="text-[11px] font-bold uppercase text-slate-400">Pro Subscribers</p>
            <p className="mt-1 font-display text-xl font-extrabold text-amber-600">
              {data.counts.premiumActiveCount}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
            <p className="text-[11px] font-bold uppercase text-slate-400">Administrators</p>
            <p className="mt-1 font-display text-xl font-extrabold text-indigo-600">
              {data.counts.adminCount}
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by name, email, or UID..."
            className="w-full rounded-2xl border border-slate-200 bg-white py-2 pl-10 pr-4 text-xs dark:border-slate-800 dark:bg-slate-900"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by role"
          className="rounded-2xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold dark:border-slate-800 dark:bg-slate-900"
        >
          <option value="all">All Roles</option>
          <option value="student">Students</option>
          <option value="admin">Admins</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by account status"
          className="rounded-2xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold dark:border-slate-800 dark:bg-slate-900"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="deactivated">Deactivated</option>
        </select>
        <select
          value={subFilter}
          onChange={(e) => {
            setSubFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by subscription"
          className="rounded-2xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold dark:border-slate-800 dark:bg-slate-900"
        >
          <option value="all">All Plans</option>
          <option value="free">Free</option>
          <option value="trial">Trial</option>
          <option value="active">Pro Active</option>
          <option value="expired">Expired</option>
        </select>
      </div>

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : error ? (
        <ErrorCard message={error} onRetry={load} />
      ) : !data || data.items.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900">
          No users matched your filters.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-900/50">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Role / Status</th>
                <th className="px-4 py-3">Subscription</th>
                <th className="px-4 py-3">Learning Progress</th>
                <th className="px-4 py-3 text-right">Manage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.items.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <StudentAvatar name={u.name} photoUrl={u.photoUrl} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate font-bold text-slate-900 dark:text-white">{u.name}</p>
                        <p className="truncate text-[11px] text-slate-500">{u.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          u.role === "admin"
                            ? "bg-indigo-100 text-indigo-700"
                            : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        }`}
                      >
                        {u.role}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          u.status === "active"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-rose-100 text-rose-700"
                        }`}
                      >
                        {u.status}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-700 dark:text-slate-300">
                    {u.subscriptionLabel}
                  </td>
                  <td className="px-4 py-3 text-[11px] text-slate-500">
                    {u.progressSummary.vocabularyLearned} words · {u.progressSummary.patternsPracticed} patterns · {u.progressSummary.readingCompleted} reading
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => openDetail(u)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                    >
                      <Eye className="h-3.5 w-3.5" /> Inspect
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data && data.totalPages > 1 && (
        <div className="flex items-center justify-between text-xs font-bold text-slate-500">
          <span>
            Page {data.page} of {data.totalPages} ({data.total} users)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="rounded-xl border border-slate-200 px-3 py-1.5 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= data.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-xl border border-slate-200 px-3 py-1.5 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* User Detail Modal */}
      <ModalWrapper
        open={detailOpen && Boolean(detail)}
        onClose={() => setDetailOpen(false)}
        title={detail ? `Manage Account: ${detail.student.name}` : "User Account"}
        maxWidth="max-w-2xl"
      >
        {detail && (
          <div className="space-y-5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-slate-50 p-4 dark:bg-slate-900">
              <div className="flex items-center gap-3">
                <StudentAvatar
                  name={detail.student.name}
                  photoUrl={detail.student.photoUrl}
                  size="lg"
                />
                <div>
                  <p className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                    {detail.student.name}
                  </p>
                  <p className="text-slate-500">{detail.student.email}</p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Streak: {detail.streakCalendar.currentStreak}d · Active days: {detail.streakCalendar.totalActiveDays}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {detail.student.role === "student" ? (
                  <button
                    type="button"
                    disabled={savingAction}
                    onClick={() => handleRoleChange(detail.student.id, "admin")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 font-bold text-white"
                  >
                    <Shield className="h-3.5 w-3.5" /> Promote to Admin
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={savingAction}
                    onClick={() => handleRoleChange(detail.student.id, "student")}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 font-bold"
                  >
                    Demote to Student
                  </button>
                )}

                {detail.student.status === "active" ? (
                  <button
                    type="button"
                    disabled={savingAction || detail.student.role === "admin"}
                    onClick={() => handleStatusChange(detail.student.id, "suspended")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-2 font-bold text-white disabled:opacity-40"
                  >
                    <ShieldAlert className="h-3.5 w-3.5" /> Suspend
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={savingAction}
                    onClick={() => handleStatusChange(detail.student.id, "active")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 font-bold text-white"
                  >
                    <UserCheck className="h-3.5 w-3.5" /> Reactivate
                  </button>
                )}
              </div>
            </div>

            <form
              onSubmit={handleSaveSubscription}
              className="space-y-3 rounded-2xl border border-slate-200 p-4 dark:border-slate-800"
            >
              <p className="font-bold text-slate-900 dark:text-white">Subscription &amp; Plan</p>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-semibold">Status</label>
                  <select
                    value={subForm.subscriptionStatus}
                    onChange={(e) =>
                      setSubForm({ ...subForm, subscriptionStatus: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="free">Free</option>
                    <option value="trial">Trial</option>
                    <option value="active">Active</option>
                    <option value="expired">Expired</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Plan</label>
                  <select
                    value={subForm.subscriptionPlan}
                    onChange={(e) => setSubForm({ ...subForm, subscriptionPlan: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="free">Free</option>
                    <option value="monthly">Monthly</option>
                    <option value="yearly">Yearly</option>
                    <option value="lifetime">Lifetime</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Expiry Date</label>
                  <input
                    type="date"
                    value={subForm.subscriptionExpiresAt}
                    onChange={(e) =>
                      setSubForm({ ...subForm, subscriptionExpiresAt: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingAction}
                  className="rounded-xl bg-[#0E6B3B] px-4 py-2 font-bold text-white"
                >
                  Update Subscription
                </button>
              </div>
            </form>

            <div>
              <p className="mb-2 font-bold text-slate-900 dark:text-white">
                Course Orders ({detail.coursePurchases.length})
              </p>
              {detail.coursePurchases.length === 0 ? (
                <p className="text-slate-500">No course purchases recorded.</p>
              ) : (
                <div className="space-y-2">
                  {detail.coursePurchases.map((cp) => (
                    <div
                      key={cp.purchaseId}
                      className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2 dark:border-slate-800"
                    >
                      <span>
                        {cp.courseTitle} ({cp.tranId})
                      </span>
                      <span className="font-bold">
                        ৳{cp.amount} · {cp.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </ModalWrapper>
    </div>
  );
}
