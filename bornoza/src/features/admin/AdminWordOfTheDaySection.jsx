"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Bell,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  X,
} from "lucide-react";
import { ErrorCard, LoadingSkeleton, StatusBanner } from "@/components/common/UiPrimitives";
import { adminApi } from "@/lib/adminApi";

const CEFR_LEVELS = ["ALL", "A1", "A2", "B1", "B2", "C1", "C2"];
const TIMEZONE_OPTIONS = [
  "Asia/Dhaka",
  "UTC",
  "Asia/Kolkata",
  "Asia/Dubai",
  "Europe/London",
  "America/New_York",
];

const SLOT_META = [
  { id: "morning", label: "Morning", icon: Sunrise, field: "morningTime" },
  { id: "lunch", label: "Lunch", icon: Sun, field: "lunchTime" },
  { id: "evening", label: "Evening", icon: Sunset, field: "eveningTime" },
];

export function AdminWordOfTheDaySection() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [banner, setBanner] = useState(null);

  const [config, setConfig] = useState({
    enabled: true,
    selectedWordId: null,
    selectedCefrLevel: "ALL",
    morningTime: "08:00",
    lunchTime: "13:00",
    eveningTime: "19:00",
    timezone: "Asia/Dhaka",
    lastSentSlotKey: "",
    lastSentSlot: "",
    lastSentAt: null,
    lastSentWord: "",
    lastSentCount: 0,
  });
  const [pinnedWord, setPinnedWord] = useState(null);
  const [activeWord, setActiveWord] = useState(null);
  const [activeSource, setActiveSource] = useState("auto");
  const [words, setWords] = useState([]);

  const [cefrFilter, setCefrFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const [sendingSlot, setSendingSlot] = useState(null);
  const [searching, setSearching] = useState(false);

  const loadData = useCallback(async ({ cefr = cefrFilter, search = searchQuery, quiet = false } = {}) => {
    if (quiet) setSearching(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getWordOfTheDayAdmin({
        cefr,
        search: search.trim(),
        limit: 50,
      });
      if (res?.config) setConfig(res.config);
      setPinnedWord(res?.pinnedWord || null);
      setActiveWord(res?.activeWord || null);
      setActiveSource(res?.activeSource || "auto");
      setWords(Array.isArray(res?.words) ? res.words : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Word of the Day settings.");
    } finally {
      setLoading(false);
      setSearching(false);
    }
  }, [cefrFilter, searchQuery]);

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFilterChange = (nextCefr) => {
    setCefrFilter(nextCefr);
    void loadData({ cefr: nextCefr, search: searchQuery, quiet: true });
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    void loadData({ cefr: cefrFilter, search: searchQuery, quiet: true });
  };

  const handleSaveConfig = async (patch = {}) => {
    setSaving(true);
    setBanner(null);
    try {
      const payload = {
        enabled: config.enabled,
        selectedWordId: config.selectedWordId,
        selectedCefrLevel: config.selectedCefrLevel,
        morningTime: config.morningTime,
        lunchTime: config.lunchTime,
        eveningTime: config.eveningTime,
        timezone: config.timezone,
        ...patch,
      };
      const res = await adminApi.updateWordOfTheDayConfig(payload);
      if (res?.config) setConfig(res.config);
      setBanner({ tone: "success", text: "Word of the Day schedule and word settings saved." });
      await loadData({ cefr: cefrFilter, search: searchQuery, quiet: true });
    } catch (err) {
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not save settings.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handlePickWord = async (word) => {
    await handleSaveConfig({ selectedWordId: word.id });
  };

  const handleClearPinnedWord = async () => {
    await handleSaveConfig({ selectedWordId: null });
  };

  const handleSendNow = async (slot) => {
    setSendingSlot(slot);
    setBanner(null);
    try {
      const res = await adminApi.sendWordOfTheDayNow({
        slot,
        ...(config.selectedWordId ? { wordId: config.selectedWordId } : {}),
      });
      if (res?.skipped) {
        setBanner({ tone: "info", text: res.reason || "Notification skipped." });
      } else {
        setBanner({
          tone: "success",
          text: `Sent "${res?.word?.word || "word"}" (${slot}) to ${res?.inAppCount || 0} in-app inbox(es) and ${res?.pushSentCount || 0} Android device(s).`,
        });
      }
      await loadData({ cefr: cefrFilter, search: searchQuery, quiet: true });
    } catch (err) {
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Failed to send Word of the Day notification.",
      });
    } finally {
      setSendingSlot(null);
    }
  };

  if (loading) return <LoadingSkeleton rows={5} />;
  if (error) return <ErrorCard message={error} onRetry={() => void loadData()} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
            Word of the Day
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Choose a daily word or CEFR pool (A1–C2) and send Morning, Lunch, and Evening notifications.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData({ quiet: true })}
          className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${searching ? "animate-spin" : ""}`} />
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

      {/* Active Word Preview */}
      <div className="rounded-3xl bg-gradient-to-br from-[#064E3B] via-[#0E6B3B] to-[#047857] p-6 text-white shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                <Sparkles className="h-3 w-3" />
                {activeSource === "admin" ? "Admin Selected" : "Auto-Rotated"}
              </span>
              {activeWord?.level && (
                <span className="rounded-full bg-emerald-200/25 px-2.5 py-0.5 text-[10px] font-bold uppercase">
                  CEFR {activeWord.level}
                </span>
              )}
              <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold">
                Pool: {config.selectedCefrLevel === "ALL" ? "All CEFR" : config.selectedCefrLevel}
              </span>
            </div>
            <h2 className="mt-3 font-display text-3xl font-extrabold">
              {activeWord?.word || "No published word found"}
            </h2>
            {activeWord?.meaning && (
              <p className="mt-1 text-base font-bold text-emerald-100">{activeWord.meaning}</p>
            )}
            {activeWord?.exampleEn && (
              <p className="mt-2 text-xs text-emerald-50/90">
                &ldquo;{activeWord.exampleEn}&rdquo;
              </p>
            )}
          </div>

          {pinnedWord && (
            <button
              type="button"
              disabled={saving}
              onClick={handleClearPinnedWord}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-white/15 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-white/25 disabled:opacity-50"
            >
              <X className="h-3.5 w-3.5" />
              Switch to Auto-Rotate
            </button>
          )}
        </div>
        {config.lastSentAt && (
          <p className="mt-4 border-t border-white/15 pt-3 text-[11px] font-medium text-emerald-100/85">
            Last sent: <strong>{config.lastSentWord || "—"}</strong> ({config.lastSentSlot || "slot"}) ·{" "}
            {new Date(config.lastSentAt).toLocaleString()} · {config.lastSentCount || 0} in-app recipients
          </p>
        )}
      </div>

      {/* 3x Daily Schedule Settings */}
      <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131C31]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#0E6B3B] dark:text-emerald-400" />
            <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
              3x Daily Notification Schedule
            </h3>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={Boolean(config.enabled)}
              onChange={(e) => setConfig((prev) => ({ ...prev, enabled: e.target.checked }))}
              className="h-4 w-4 accent-[#0E6B3B]"
            />
            Enabled
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {SLOT_META.map(({ id, label, icon: Icon, field }) => (
            <div
              key={id}
              className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/60"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                  <Icon className="h-4 w-4 text-amber-500" />
                  {label}
                </span>
                <Clock className="h-3.5 w-3.5 text-slate-400" />
              </div>
              <input
                type="time"
                value={config[field] || "08:00"}
                onChange={(e) => setConfig((prev) => ({ ...prev, [field]: e.target.value }))}
                aria-label={`${label} notification time`}
                className="mt-2.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-900 outline-none focus:border-[#0E6B3B] dark:border-slate-700 dark:bg-[#131C31] dark:text-white"
              />
              <button
                type="button"
                disabled={sendingSlot !== null}
                onClick={() => void handleSendNow(id)}
                className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#E6F4EC] py-2 text-[11px] font-bold text-[#0E6B3B] transition hover:brightness-95 disabled:opacity-50 dark:bg-[#133A29] dark:text-emerald-300"
              >
                {sendingSlot === id ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                Send {label} Now
              </button>
            </div>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">
              Auto-Rotate CEFR Level Pool
            </label>
            <select
              value={config.selectedCefrLevel}
              onChange={(e) =>
                setConfig((prev) => ({ ...prev, selectedCefrLevel: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold outline-none focus:border-[#0E6B3B] dark:border-slate-700 dark:bg-slate-900"
            >
              {CEFR_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl === "ALL" ? "All Levels (A1–C2)" : `CEFR ${lvl} Only`}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">
              Schedule Timezone
            </label>
            <select
              value={config.timezone}
              onChange={(e) => setConfig((prev) => ({ ...prev, timezone: e.target.value }))}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold outline-none focus:border-[#0E6B3B] dark:border-slate-700 dark:bg-slate-900"
            >
              {TIMEZONE_OPTIONS.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveConfig()}
            className="inline-flex items-center gap-2 rounded-2xl bg-[#0E6B3B] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#0B552F] disabled:opacity-60"
          >
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Save Schedule &amp; Pool
          </button>
        </div>
      </section>

      {/* Pick Specific Word from CEFR */}
      <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131C31]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
              Select Specific Word by CEFR Level
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Pin any published word as the active Word of the Day for all students and notifications.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {CEFR_LEVELS.map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => handleFilterChange(lvl)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                cefrFilter === lvl
                  ? "bg-[#0E6B3B] text-white dark:bg-emerald-500 dark:text-slate-950"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              {lvl === "ALL" ? "All CEFR" : lvl}
            </button>
          ))}
        </div>

        <form onSubmit={handleSearchSubmit} className="flex gap-2">
          <div className="flex flex-1 items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2 dark:border-slate-700 dark:bg-slate-900">
            <Search className="h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search English word or Bangla meaning..."
              className="w-full bg-transparent text-xs outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="rounded-2xl bg-slate-900 px-4 py-2 text-xs font-bold text-white dark:bg-emerald-600"
          >
            {searching ? "Searching..." : "Search"}
          </button>
        </form>

        {words.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">
            No published words match this filter.
          </p>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {words.map((word) => {
              const isSelected = config.selectedWordId === word.id;
              return (
                <button
                  key={word.id}
                  type="button"
                  disabled={saving}
                  onClick={() => void handlePickWord(word)}
                  className={`flex items-start justify-between gap-3 rounded-2xl border p-3.5 text-left transition ${
                    isSelected
                      ? "border-[#0E6B3B] bg-emerald-50/80 dark:border-emerald-400 dark:bg-emerald-950/40"
                      : "border-slate-100 bg-slate-50/60 hover:border-emerald-300 dark:border-slate-800 dark:bg-slate-900/50"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-display text-sm font-extrabold text-slate-900 dark:text-white">
                        {word.word}
                      </span>
                      <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-emerald-300">
                        {word.level}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs font-semibold text-slate-600 dark:text-slate-300">
                      {word.meaning}
                    </p>
                  </div>
                  {isSelected ? (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-[#0E6B3B] dark:text-emerald-400" />
                  ) : (
                    <span className="shrink-0 rounded-xl bg-white px-2.5 py-1 text-[10px] font-bold text-slate-600 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700">
                      Select
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
