import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Globe, Lock, Save, Shield, ToggleRight } from "lucide-react";
import {
  ErrorCard,
  LoadingSkeleton,
  StatusBanner,
} from "../../components/common/UiPrimitives";
import { adminApi } from "../../lib/adminApi";
import type { AdminSiteSettings, AdminSiteSettingsResponse } from "../../types/admin";

const FEATURE_LABELS: Array<{ key: keyof AdminSiteSettings["features"]; label: string }> = [
  { key: "aiSpeakingEnabled", label: "AI Speaking Partner" },
  { key: "vocabularyEnabled", label: "SM-2 Vocabulary Builder" },
  { key: "readingEnabled", label: "CEFR Reading Practice" },
  { key: "patternsEnabled", label: "Spoken Sentence Patterns" },
  { key: "coursesEnabled", label: "Guided 60-Day Courses" },
  { key: "communityEnabled", label: "Community Chat & Live Calls" },
  { key: "paymentsEnabled", label: "SSLCOMMERZ Payments" },
];

export function AdminSettingsSection() {
  const [data, setData] = useState<AdminSiteSettingsResponse | null>(null);
  const [form, setForm] = useState<AdminSiteSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ tone: "success" | "error"; message: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getSiteSettings();
      setData(res);
      setForm(res.settings);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load website settings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    try {
      const res = await adminApi.updateSiteSettings(form);
      setData(res);
      setForm(res.settings);
      setBanner({ tone: "success", message: "SEO, website config & feature flags saved." });
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Failed to save settings.",
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading && !data) return <LoadingSkeleton rows={4} />;
  if (error && !data) return <ErrorCard message={error} onRetry={load} />;
  if (!data || !form) return null;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
          Website Settings, SEO &amp; Admin Permissions
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Manage SEO metadata, public announcement banner, feature toggles, and administrator access.
        </p>
      </div>

      {banner && (
        <StatusBanner
          tone={banner.tone}
          message={banner.message}
          onDismiss={() => setBanner(null)}
        />
      )}

      <form onSubmit={handleSave} className="space-y-6 text-xs">
        {/* Site Identity & SEO */}
        <div className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
          <h3 className="mb-4 flex items-center gap-2 font-display text-base font-extrabold text-slate-900 dark:text-white">
            <Globe className="h-4 w-4 text-[#0E6B3B]" /> Site Identity &amp; SEO Metadata
          </h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold">Site Name</label>
              <input
                value={form.siteName}
                onChange={(e) => setForm({ ...form, siteName: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold">Tagline</label>
              <input
                value={form.tagline}
                onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold">Support Email</label>
              <input
                type="email"
                value={form.supportEmail}
                onChange={(e) => setForm({ ...form, supportEmail: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold">Region Label</label>
              <input
                value={form.regionLabel}
                onChange={(e) => setForm({ ...form, regionLabel: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>

          <div className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block font-bold">Announcement Banner (optional)</label>
              <input
                value={form.announcementBanner}
                onChange={(e) => setForm({ ...form, announcementBanner: e.target.value })}
                placeholder="e.g. New 60-Day Spoken English Batch starts this Friday!"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold">Default SEO Title</label>
              <input
                value={form.seoTitle}
                onChange={(e) => setForm({ ...form, seoTitle: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold">Default SEO Description</label>
              <textarea
                rows={2}
                value={form.seoDescription}
                onChange={(e) => setForm({ ...form, seoDescription: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-bold">SEO Keywords</label>
                <input
                  value={form.seoKeywords}
                  onChange={(e) => setForm({ ...form, seoKeywords: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold">OG Image Path / URL</label>
                <input
                  value={form.ogImageUrl}
                  onChange={(e) => setForm({ ...form, ogImageUrl: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Access & Module Toggles */}
        <div className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
          <h3 className="mb-4 flex items-center gap-2 font-display text-base font-extrabold text-slate-900 dark:text-white">
            <ToggleRight className="h-4 w-4 text-[#0E6B3B]" /> Platform Access &amp; Module Toggles
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex items-center justify-between rounded-2xl border border-slate-100 px-4 py-3 font-bold dark:border-slate-800">
              <span>Allow New Student Registrations</span>
              <input
                type="checkbox"
                checked={form.registrationEnabled}
                onChange={(e) => setForm({ ...form, registrationEnabled: e.target.checked })}
              />
            </label>
            <label className="flex items-center justify-between rounded-2xl border border-rose-100 bg-rose-50/40 px-4 py-3 font-bold text-rose-800 dark:border-rose-900/40 dark:bg-rose-950/20 dark:text-rose-200">
              <span>Maintenance Mode</span>
              <input
                type="checkbox"
                checked={form.maintenanceMode}
                onChange={(e) => setForm({ ...form, maintenanceMode: e.target.checked })}
              />
            </label>
          </div>

          <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURE_LABELS.map((item) => (
              <label
                key={item.key}
                className="flex items-center justify-between rounded-2xl border border-slate-100 px-3.5 py-2.5 font-semibold dark:border-slate-800"
              >
                <span>{item.label}</span>
                <input
                  type="checkbox"
                  checked={form.features[item.key]}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      features: { ...form.features, [item.key]: e.target.checked },
                    })
                  }
                />
              </label>
            ))}
          </div>

          <div className="mt-5 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#0E6B3B] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#0B552F] disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? "Saving..." : "Save Settings"}
            </button>
          </div>
        </div>
      </form>

      {/* Admin Permissions Readout */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 text-xs dark:border-slate-800 dark:bg-[#111827]">
        <h3 className="mb-3 flex items-center gap-2 font-display text-base font-extrabold text-slate-900 dark:text-white">
          <Shield className="h-4 w-4 text-indigo-500" /> Admin Permissions Overview
        </h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-slate-100 p-4 dark:border-slate-800">
            <p className="font-bold text-slate-800 dark:text-slate-200">
              Root Environment Admins (ADMIN_EMAILS)
            </p>
            {data.adminPermissions.envAdminEmails.length === 0 ? (
              <p className="mt-1 text-slate-500">None configured in environment variables.</p>
            ) : (
              <ul className="mt-2 space-y-1 text-slate-600 dark:text-slate-300">
                {data.adminPermissions.envAdminEmails.map((em) => (
                  <li key={em} className="flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> {em}
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-500">
              <Lock className="h-3.5 w-3.5" />
              Server Admin Key:{" "}
              {data.adminPermissions.adminKeyConfigured ? "Configured" : "Not configured"}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-100 p-4 dark:border-slate-800">
            <p className="font-bold text-slate-800 dark:text-slate-200">
              Database Admin Accounts ({data.adminPermissions.dbAdmins.length})
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              Promote or demote admin accounts inside User Management.
            </p>
            <ul className="mt-2 space-y-1.5">
              {data.adminPermissions.dbAdmins.map((a) => (
                <li key={a.id} className="flex items-center justify-between">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {a.name} ({a.email})
                  </span>
                  <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold uppercase text-indigo-700">
                    {a.status}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
