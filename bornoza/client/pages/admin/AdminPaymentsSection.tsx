import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, CreditCard, Plus, RefreshCw, Search, XCircle } from "lucide-react";
import {
  ErrorCard,
  LoadingSkeleton,
  ModalWrapper,
  StatusBanner,
} from "../../components/common/UiPrimitives";
import { adminApi } from "../../lib/adminApi";
import type { AdminPurchaseListResponse, AdminPurchaseRecord } from "../../types/admin";

export function AdminPaymentsSection() {
  const [data, setData] = useState<AdminPurchaseListResponse | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [courseFilter, setCourseFilter] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ tone: "success" | "error"; message: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Manual Grant Modal
  const [grantOpen, setGrantOpen] = useState(false);
  const [grantForm, setGrantForm] = useState({
    studentEmail: "",
    courseId: "",
    amount: "",
    paymentMethod: "bKash / Admin Grant",
    note: "",
  });
  const [granting, setGranting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listPurchases({
        page,
        limit: 15,
        search: search || undefined,
        status: statusFilter,
        courseId: courseFilter || undefined,
      });
      setData(res);
      if (!grantForm.courseId && res.courses?.length > 0) {
        setGrantForm((prev) => ({ ...prev, courseId: res.courses[0].id }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load payments.");
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, courseFilter, grantForm.courseId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAction = async (
    p: AdminPurchaseRecord,
    action: "reverify" | "mark_paid" | "mark_cancelled"
  ) => {
    if (
      action === "mark_cancelled" &&
      !window.confirm(`Cancel order ${p.tranId} for ${p.studentName}?`)
    ) {
      return;
    }
    setBusyId(p.purchaseId);
    try {
      const res = await adminApi.updatePurchaseStatus(p.purchaseId, { action });
      setBanner({ tone: "success", message: res.message });
      await load();
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Failed to update order.",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleManualGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    setGranting(true);
    try {
      const res = await adminApi.createManualPurchase({
        studentEmail: grantForm.studentEmail.trim(),
        courseId: grantForm.courseId,
        amount: grantForm.amount.trim() ? Number(grantForm.amount) : undefined,
        paymentMethod: grantForm.paymentMethod.trim() || "Admin Grant",
        note: grantForm.note.trim(),
      });
      setBanner({ tone: "success", message: res.message });
      setGrantOpen(false);
      setGrantForm((prev) => ({ ...prev, studentEmail: "", amount: "", note: "" }));
      await load();
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Manual course grant failed.",
      });
    } finally {
      setGranting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
            Payments &amp; Subscriptions
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Track SSLCOMMERZ transactions, verify pending orders, and grant manual course access.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setGrantOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-2xl bg-[#0E6B3B] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B552F]"
        >
          <Plus className="h-3.5 w-3.5" /> Grant Course Access
        </button>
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
            <p className="text-[11px] font-bold uppercase text-slate-400">Total Revenue</p>
            <p className="mt-1 font-display text-xl font-extrabold text-emerald-600">
              ৳{data.summary.totalRevenue.toLocaleString()}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
            <p className="text-[11px] font-bold uppercase text-slate-400">This Month</p>
            <p className="mt-1 font-display text-xl font-extrabold">
              ৳{data.summary.monthRevenue.toLocaleString()}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
            <p className="text-[11px] font-bold uppercase text-slate-400">Paid Orders</p>
            <p className="mt-1 font-display text-xl font-extrabold text-emerald-600">
              {data.summary.paidCount}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
            <p className="text-[11px] font-bold uppercase text-slate-400">Pending / Failed</p>
            <p className="mt-1 font-display text-xl font-extrabold text-amber-600">
              {data.summary.pendingCount} / {data.summary.failedCount}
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
            placeholder="Search transaction ID, student email, or course..."
            className="w-full rounded-2xl border border-slate-200 bg-white py-2 pl-10 pr-4 text-xs dark:border-slate-800 dark:bg-slate-900"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter orders by status"
          className="rounded-2xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold dark:border-slate-800 dark:bg-slate-900"
        >
          <option value="all">All Statuses</option>
          <option value="paid">Paid</option>
          <option value="pending">Pending</option>
          <option value="failed">Failed</option>
          <option value="cancelled">Cancelled</option>
          <option value="validation_failed">Validation Failed</option>
        </select>
        {data?.courses && data.courses.length > 0 && (
          <select
            value={courseFilter}
            onChange={(e) => {
              setCourseFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter orders by course"
            className="rounded-2xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold dark:border-slate-800 dark:bg-slate-900"
          >
            <option value="">All Courses</option>
            {data.courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        )}
      </div>

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : error ? (
        <ErrorCard message={error} onRetry={load} />
      ) : !data || data.items.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900">
          No orders match your filters.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-900/50">
              <tr>
                <th className="px-4 py-3">Order &amp; Course</th>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Amount / Gateway</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.items.map((p) => (
                <tr key={p.purchaseId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                  <td className="px-4 py-3">
                    <p className="font-bold text-slate-900 dark:text-white">{p.courseTitle}</p>
                    <p className="font-mono text-[11px] text-slate-500">{p.tranId}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-800 dark:text-slate-200">{p.studentName}</p>
                    <p className="text-[11px] text-slate-500">{p.studentEmail || p.userId}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-extrabold text-slate-900 dark:text-white">
                      ৳{p.amount.toLocaleString()} {p.currency}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {p.cardIssuer || p.gateway}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                        p.status === "paid"
                          ? "bg-emerald-100 text-emerald-700"
                          : p.status === "pending"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-rose-100 text-rose-700"
                      }`}
                    >
                      {p.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      {p.status !== "paid" && p.valId && (
                        <button
                          type="button"
                          disabled={busyId === p.purchaseId}
                          onClick={() => handleAction(p, "reverify")}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1 font-bold text-slate-700 hover:bg-slate-50"
                        >
                          <RefreshCw className="h-3 w-3" /> Reverify
                        </button>
                      )}
                      {p.status !== "paid" && (
                        <button
                          type="button"
                          disabled={busyId === p.purchaseId}
                          onClick={() => handleAction(p, "mark_paid")}
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-2.5 py-1 font-bold text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-3 w-3" /> Mark Paid
                        </button>
                      )}
                      {p.status !== "paid" && p.status !== "cancelled" && (
                        <button
                          type="button"
                          disabled={busyId === p.purchaseId}
                          onClick={() => handleAction(p, "mark_cancelled")}
                          className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-2.5 py-1 font-bold text-white hover:bg-rose-700"
                        >
                          <XCircle className="h-3 w-3" /> Cancel
                        </button>
                      )}
                    </div>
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
            Page {data.page} of {data.totalPages}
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

      {/* Manual Course Grant Modal */}
      <ModalWrapper
        open={grantOpen}
        onClose={() => setGrantOpen(false)}
        title="Grant Manual Course Access"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleManualGrant} className="space-y-4 text-xs">
          <div>
            <label className="mb-1 block font-bold">Student Email or Firebase UID *</label>
            <input
              required
              value={grantForm.studentEmail}
              onChange={(e) => setGrantForm({ ...grantForm, studentEmail: e.target.value })}
              placeholder="student@example.com"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold">Course *</label>
            <select
              required
              value={grantForm.courseId}
              onChange={(e) => setGrantForm({ ...grantForm, courseId: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
            >
              {(data?.courses || []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title} ({c.isPremium ? `৳${c.price}` : "Free"})
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold">Paid Amount (BDT)</label>
              <input
                type="number"
                min={0}
                value={grantForm.amount}
                onChange={(e) => setGrantForm({ ...grantForm, amount: e.target.value })}
                placeholder="Course default"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold">Payment Method</label>
              <input
                value={grantForm.paymentMethod}
                onChange={(e) => setGrantForm({ ...grantForm, paymentMethod: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block font-bold">Admin Note</label>
            <input
              value={grantForm.note}
              onChange={(e) => setGrantForm({ ...grantForm, note: e.target.value })}
              placeholder="bKash TrxID or scholarship note"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setGrantOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={granting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E6B3B] px-5 py-2 font-bold text-white"
            >
              <CreditCard className="h-3.5 w-3.5" />
              {granting ? "Granting..." : "Grant Access"}
            </button>
          </div>
        </form>
      </ModalWrapper>
    </div>
  );
}
