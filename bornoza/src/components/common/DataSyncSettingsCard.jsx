"use client";

import React, { useEffect, useState } from "react";
import { Cloud, CloudUpload, Clock, RefreshCw } from "lucide-react";
import { useDailySync } from "@/components/providers/DailySyncProvider";
import { formatSyncTimeLabel } from "@/lib/dailySyncUtils";

const SYNC_MODE_OPTIONS = [
  {
    id: "scheduled",
    title: "Daily Scheduled Backup (Default 9:00 AM)",
    desc: "Next clicks update UI instantly from local cache and auto-save daily at your chosen time.",
  },
  {
    id: "manual",
    title: "Manual Backup Only",
    desc: "Keep all daily learning cached on this device until you tap Backup Now.",
  },
  {
    id: "realtime",
    title: "Instant Sync",
    desc: "Save each word and progress update to the database immediately.",
  },
];

export function DataSyncSettingsCard({ onStatusMessage }) {
  const {
    syncSettings,
    pendingCount,
    syncMeta,
    syncing,
    savingSettings,
    syncNow,
    refreshSyncSettings,
    updateSyncSettings,
  } = useDailySync();

  const [mode, setMode] = useState(syncSettings.mode || "scheduled");
  const [syncTime, setSyncTime] = useState(syncSettings.syncTime || "09:00");
  const [timezone, setTimezone] = useState(syncSettings.timezone || "Asia/Dhaka");

  useEffect(() => {
    void refreshSyncSettings();
  }, [refreshSyncSettings]);

  useEffect(() => {
    setMode(syncSettings.mode || "scheduled");
    setSyncTime(syncSettings.syncTime || "09:00");
    setTimezone(syncSettings.timezone || "Asia/Dhaka");
  }, [syncSettings.mode, syncSettings.syncTime, syncSettings.timezone]);

  const lastSyncedText = syncSettings.lastSyncedAt || syncMeta?.lastSyncedAt;

  const handleSaveSync = async () => {
    try {
      const saved = await updateSyncSettings({ mode, syncTime, timezone });
      onStatusMessage?.({
        tone: "success",
        text:
          saved.mode === "scheduled"
            ? `Daily sync scheduled for ${formatSyncTimeLabel(saved.syncTime)}.`
            : saved.mode === "manual"
            ? "Manual cache backup mode enabled."
            : "Instant database sync enabled.",
      });
    } catch (err) {
      onStatusMessage?.({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not save sync settings.",
      });
    }
  };

  const handleBackupNow = async () => {
    try {
      const res = await syncNow();
      onStatusMessage?.({
        tone: "success",
        text:
          res?.syncedCount > 0
            ? `Synced ${res.syncedCount} cached item(s) to database.`
            : "Everything is already backed up.",
      });
    } catch (err) {
      onStatusMessage?.({
        tone: "error",
        text: err instanceof Error ? err.message : "Backup failed. Please try again.",
      });
    }
  };

  return (
    <div className="space-y-3.5 rounded-3xl border border-[#E5E7EB] bg-white p-5 dark:border-[#263B2E] dark:bg-[#15221A]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#D1FAE5] text-[#0E6B3B] dark:bg-[#163D28] dark:text-[#52B788]">
            <Cloud className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-[#111827] dark:text-[#F0F7F2]">
              Data Sync & Daily Backup
            </h2>
            <p className="text-xs text-[#6B7280] dark:text-[#A7BDB0]">
              Control how daily words & progress are cached and saved to database
            </p>
          </div>
        </div>

        <span
          className={`rounded-full px-2.5 py-1 text-xs font-bold ${
            pendingCount > 0
              ? "bg-[#FEF3C7] text-[#B45309] dark:bg-[#3E2B0D] dark:text-[#F3B44B]"
              : "bg-[#D1FAE5] text-[#0E6B3B] dark:bg-[#163D28] dark:text-[#52B788]"
          }`}
        >
          {pendingCount > 0 ? `${pendingCount} cached` : "All synced"}
        </span>
      </div>

      <div className="space-y-2">
        {SYNC_MODE_OPTIONS.map((opt) => {
          const active = mode === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setMode(opt.id)}
              className={`w-full rounded-2xl border p-3 text-left transition ${
                active
                  ? "border-[#0E6B3B] bg-[#D1FAE5]/45 dark:border-[#52B788] dark:bg-[#163D28]/65"
                  : "border-[#E5E7EB] hover:bg-slate-50 dark:border-[#263B2E] dark:hover:bg-[#1B2C22]"
              }`}
            >
              <p className="text-sm font-bold text-[#111827] dark:text-[#F0F7F2]">{opt.title}</p>
              <p className="mt-0.5 text-xs text-[#6B7280] dark:text-[#A7BDB0]">{opt.desc}</p>
            </button>
          );
        })}
      </div>

      {mode === "scheduled" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#6B7280] dark:text-[#A7BDB0]">
              <Clock className="h-3.5 w-3.5" />
              Daily Sync Time
            </label>
            <input
              type="time"
              value={syncTime}
              onChange={(e) => setSyncTime(e.target.value)}
              className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-transparent px-3 text-sm text-[#111827] dark:border-[#263B2E] dark:text-[#F0F7F2]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#6B7280] dark:text-[#A7BDB0]">
              Timezone
            </label>
            <input
              type="text"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              placeholder="Asia/Dhaka"
              className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-transparent px-3 text-sm text-[#111827] dark:border-[#263B2E] dark:text-[#F0F7F2]"
            />
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#F8FAF9] px-3.5 py-2.5 text-xs text-[#6B7280] dark:bg-[#0D1510] dark:text-[#A7BDB0]">
        <span>
          Last synced:{" "}
          <strong className="text-[#111827] dark:text-[#F0F7F2]">
            {lastSyncedText ? new Date(lastSyncedText).toLocaleString() : "Not synced yet"}
          </strong>
        </span>
        {mode === "scheduled" && (
          <span>
            Next auto-sync:{" "}
            <strong className="text-[#0E6B3B] dark:text-[#52B788]">
              {formatSyncTimeLabel(syncTime)}
            </strong>
          </span>
        )}
      </div>

      <div className="flex flex-wrap gap-2.5">
        <button
          type="button"
          disabled={savingSettings}
          onClick={handleSaveSync}
          className="inline-flex h-11 flex-1 items-center justify-center rounded-xl bg-[#0E6B3B] px-4 text-xs font-bold text-white transition hover:bg-[#0B552F] disabled:opacity-50 dark:bg-[#52B788] dark:text-[#072214]"
        >
          {savingSettings ? "Saving..." : "Save Sync Settings"}
        </button>
        <button
          type="button"
          disabled={syncing || pendingCount === 0}
          onClick={handleBackupNow}
          className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-[#0E6B3B] px-4 text-xs font-bold text-[#0E6B3B] transition hover:bg-[#D1FAE5]/40 disabled:opacity-45 dark:border-[#52B788] dark:text-[#52B788]"
        >
          {syncing ? (
            <RefreshCw className="h-4 w-4 animate-spin" />
          ) : (
            <CloudUpload className="h-4 w-4" />
          )}
          <span>{syncing ? "Syncing..." : `Backup Now (${pendingCount})`}</span>
        </button>
      </div>
    </div>
  );
}
