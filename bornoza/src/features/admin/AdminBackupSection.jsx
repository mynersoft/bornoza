"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Clock,
  Database,
  DatabaseBackup,
  Download,
  FileArchive,
  FileJson,
  HardDrive,
  History,
  KeyRound,
  Loader2,
  Lock,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { adminApi } from "@/lib/adminApi";

function formatBytes(bytes) {
  const num = Number(bytes || 0);
  if (!Number.isFinite(num) || num <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(num) / Math.log(1024)));
  const value = num / 1024 ** idx;
  return `${value >= 10 || idx === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`;
}

function formatDate(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function triggerBlobDownload(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName || "bornoza-backup";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

const BACKUP_TYPE_LABELS = {
  full_ejson: "Full (EJSON v2)",
  full_bson_archive: "Full (BSON)",
  single_collection: "Single Collection",
  multi_collection_zip: "Selected ZIP",
  emergency_pre_restore: "Emergency Pre-Restore",
  scheduled_full: "Scheduled Full",
  scheduled_collections: "Scheduled Periodic",
};

const RESTORE_MODES = [
  {
    id: "merge",
    label: "Merge Restore",
    desc: "Keep existing records, insert missing documents, never silently overwrite.",
    destructive: false,
    phrase: "RESTORE",
  },
  {
    id: "single",
    label: "Single Collection Restore",
    desc: "Insert missing documents into one explicitly selected collection.",
    destructive: false,
    phrase: "RESTORE",
  },
  {
    id: "multi",
    label: "Multiple Collection Restore",
    desc: "Insert missing documents across multiple selected collections.",
    destructive: false,
    phrase: "RESTORE",
  },
  {
    id: "replace",
    label: "Replace Collection Restore",
    desc: "Creates an emergency backup first, stages & verifies, then replaces ONLY the selected collection(s).",
    destructive: true,
    phrase: "REPLACE",
  },
  {
    id: "full",
    label: "Full Database Restore",
    desc: "Creates an emergency backup first, restores collections in dependency order via staging verification.",
    destructive: true,
    phrase: "RESTORE FULL DATABASE",
  },
];

const STATUS_BADGE = {
  completed: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
  running: "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300",
  pending: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  failed: "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300",
  ok: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
  warning: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  error: "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300",
};

export function AdminBackupSection() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyLabel, setBusyLabel] = useState("");
  const [banner, setBanner] = useState(null); // { type: "success" | "error" | "info", text }

  // Collection selection & search
  const [search, setSearch] = useState("");
  const [selectedCols, setSelectedCols] = useState([]);

  // Tabs inside section for compact mobile ergonomics
  const [activeTab, setActiveTab] = useState("backup"); // backup | restore | history | schedule | audit

  // Restore state
  const fileInputRef = useRef(null);
  const [restoreSource, setRestoreSource] = useState("upload"); // upload | stored
  const [restoreFile, setRestoreFile] = useState(null);
  const [restoreJobId, setRestoreJobId] = useState("");
  const [restoreMode, setRestoreMode] = useState("merge");
  const [restoreSelectedCols, setRestoreSelectedCols] = useState([]);
  const [restorePreview, setRestorePreview] = useState(null);
  const [restoreOutcome, setRestoreOutcome] = useState(null);

  // Confirm modals
  const [confirmRestoreOpen, setConfirmRestoreOpen] = useState(false);
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [confirmPhraseInput, setConfirmPhraseInput] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);

  // Schedule form
  const [scheduleForm, setScheduleForm] = useState({
    dailyFullEnabled: false,
    dailyFullHourUtc: 2,
    periodicCollectionsEnabled: false,
    periodicCollections: [],
    periodicIntervalHours: 12,
    retentionDays: 7,
    maxStoredBackups: 20,
    preferNativeBson: true,
    storagePreference: "auto",
  });

  const loadDashboard = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const res = await adminApi.getBackupDashboard();
      setData(res);
      if (res?.schedule) {
        setScheduleForm({
          dailyFullEnabled: Boolean(res.schedule.dailyFullEnabled),
          dailyFullHourUtc: Number(res.schedule.dailyFullHourUtc ?? 2),
          periodicCollectionsEnabled: Boolean(res.schedule.periodicCollectionsEnabled),
          periodicCollections: Array.isArray(res.schedule.periodicCollections)
            ? res.schedule.periodicCollections
            : [],
          periodicIntervalHours: Number(res.schedule.periodicIntervalHours ?? 12),
          retentionDays: Number(res.schedule.retentionDays ?? 7),
          maxStoredBackups: Number(res.schedule.maxStoredBackups ?? 20),
          preferNativeBson: res.schedule.preferNativeBson !== false,
          storagePreference: res.schedule.storagePreference || "auto",
        });
      }
    } catch (err) {
      setBanner({
        type: "error",
        text: err?.message || "Failed to load Backup & Restore dashboard.",
      });
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const capabilities = data?.capabilities || {};
  const collections = useMemo(() => data?.collections || [], [data]);
  const jobs = useMemo(() => data?.jobs || [], [data]);
  const auditLogs = useMemo(() => data?.auditLogs || [], [data]);
  const storedJobs = useMemo(() => jobs.filter((j) => j.hasStoredFile), [jobs]);

  const filteredCollections = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return collections;
    return collections.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.label.toLowerCase().includes(q) ||
        c.group.toLowerCase().includes(q)
    );
  }, [collections, search]);

  const totalDocs = useMemo(
    () => collections.reduce((sum, c) => sum + Number(c.documentCount || 0), 0),
    [collections]
  );

  const totalApproxStorage = useMemo(
    () => collections.reduce((sum, c) => sum + Number(c.storageSizeBytes || 0), 0),
    [collections]
  );

  const selectedModeMeta = useMemo(
    () => RESTORE_MODES.find((m) => m.id === restoreMode) || RESTORE_MODES[0],
    [restoreMode]
  );

  const toggleCollection = (name) => {
    setSelectedCols((prev) =>
      prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name]
    );
  };

  const selectAllFiltered = () => {
    setSelectedCols((prev) => {
      const next = new Set(prev);
      for (const c of filteredCollections) next.add(c.name);
      return Array.from(next);
    });
  };

  const deselectAll = () => setSelectedCols([]);

  const runAction = async (label, fn) => {
    if (busyLabel) return;
    setBusyLabel(label);
    setBanner(null);
    try {
      await fn();
    } catch (err) {
      setBanner({
        type: "error",
        text: err?.message || "Operation failed. Please try again.",
      });
    } finally {
      setBusyLabel("");
    }
  };

  const handleFullBackupDownload = (format = "auto") =>
    runAction("Generating full database backup...", async () => {
      const file = await adminApi.createAndDownloadBackup({
        mode: "full",
        format,
        storeOnServer: false,
      });
      triggerBlobDownload(file.blob, file.fileName);
      setBanner({
        type: "success",
        text: `Downloaded full backup "${file.fileName}" (${formatBytes(file.blob.size)}).`,
      });
      await loadDashboard({ silent: true });
    });

  const handleFullBackupStore = (format = "auto") =>
    runAction("Creating encrypted server-side backup...", async () => {
      const res = await adminApi.createBackup({
        mode: "full",
        format,
        storeOnServer: true,
        notes: "Manual full backup saved on server",
      });
      const job = res?.job;
      setBanner({
        type: "success",
        text: `Saved "${job?.fileName}" (${job?.documentCount || 0} docs, ${formatBytes(job?.fileSizeBytes)})${job?.encrypted ? " with AES-256-GCM encryption" : ""}.`,
      });
      await loadDashboard({ silent: true });
    });

  const handleSingleCollectionDownload = (colName) =>
    runAction(`Exporting ${colName}...`, async () => {
      const file = await adminApi.createAndDownloadBackup({
        mode: "single",
        collections: [colName],
        format: "extended_json_v2",
        storeOnServer: false,
      });
      triggerBlobDownload(file.blob, file.fileName);
      setBanner({
        type: "success",
        text: `Downloaded "${file.fileName}" (${formatBytes(file.blob.size)}).`,
      });
      await loadDashboard({ silent: true });
    });

  const handleSelectedCollectionsDownload = (storeOnServer = false) =>
    runAction(
      storeOnServer
        ? `Saving ${selectedCols.length} collection(s) to server...`
        : `Packaging ${selectedCols.length} collection(s) into ZIP...`,
      async () => {
        if (selectedCols.length === 0) {
          throw new Error("Select at least one collection first.");
        }
        if (storeOnServer) {
          const res = await adminApi.createBackup({
            mode: "multi",
            collections: selectedCols,
            format: "zip_extended_json_v2",
            storeOnServer: true,
          });
          setBanner({
            type: "success",
            text: `Saved ZIP backup "${res?.job?.fileName}" (${res?.job?.documentCount || 0} docs).`,
          });
        } else {
          const file = await adminApi.createAndDownloadBackup({
            mode: "multi",
            collections: selectedCols,
            format: "zip_extended_json_v2",
            storeOnServer: false,
          });
          triggerBlobDownload(file.blob, file.fileName);
          setBanner({
            type: "success",
            text: `Downloaded "${file.fileName}" (${formatBytes(file.blob.size)}).`,
          });
        }
        await loadDashboard({ silent: true });
      }
    );

  const handleDownloadStored = (job) =>
    runAction(`Downloading ${job.fileName}...`, async () => {
      const file = await adminApi.downloadStoredBackup(job.id);
      triggerBlobDownload(file.blob, file.fileName || job.fileName);
      setBanner({
        type: "success",
        text: `Verified SHA-256 and downloaded "${file.fileName || job.fileName}".`,
      });
      await loadDashboard({ silent: true });
    });

  const handleDeleteConfirmed = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    await runAction(`Deleting ${target.fileName}...`, async () => {
      await adminApi.deleteBackup(target.id);
      setBanner({
        type: "success",
        text: `Deleted backup "${target.fileName}".`,
      });
      if (restoreJobId === target.id) {
        setRestoreJobId("");
        setRestorePreview(null);
      }
      await loadDashboard({ silent: true });
    });
  };

  const handlePrepareRestoreFromJob = (job) => {
    setRestoreSource("stored");
    setRestoreJobId(job.id);
    setRestoreFile(null);
    setRestorePreview(null);
    setRestoreOutcome(null);
    setActiveTab("restore");
  };

  const handlePreviewRestore = () =>
    runAction("Validating backup archive & analyzing restore plan...", async () => {
      setRestorePreview(null);
      setRestoreOutcome(null);
      if (restoreSource === "upload" && !restoreFile) {
        throw new Error("Upload a .json, .zip, or .archive.gz backup file first.");
      }
      if (restoreSource === "stored" && !restoreJobId) {
        throw new Error("Select a stored backup from the list.");
      }
      const res = await adminApi.previewRestore({
        file: restoreSource === "upload" ? restoreFile : null,
        backupJobId: restoreSource === "stored" ? restoreJobId : "",
        mode: restoreMode,
        selectedCollections:
          restoreMode === "full" ? [] : restoreSelectedCols,
      });
      setRestorePreview(res?.plan || null);
      setBanner({
        type: "info",
        text: "Restore preview generated. Review counts and warnings before confirming.",
      });
    });

  const handleExecuteRestore = async () => {
    const requiredPhrase = restorePreview?.requiredConfirmation || selectedModeMeta.phrase;
    if (!confirmChecked || confirmPhraseInput.trim().toUpperCase() !== requiredPhrase) {
      return;
    }
    setConfirmRestoreOpen(false);
    await runAction(`Executing ${restoreMode} restore...`, async () => {
      const res = await adminApi.executeRestore({
        file: restoreSource === "upload" ? restoreFile : null,
        backupJobId: restoreSource === "stored" ? restoreJobId : "",
        mode: restoreMode,
        selectedCollections:
          restoreMode === "full" ? [] : restoreSelectedCols,
        confirmed: true,
        confirmText: confirmPhraseInput,
      });
      const result = res?.result || null;
      setRestoreOutcome(result);
      setConfirmChecked(false);
      setConfirmPhraseInput("");
      setBanner({
        type: result?.verified ? "success" : "info",
        text: `Restore completed (${restoreMode}): inserted ${result?.totalInserted || 0}, skipped ${result?.totalSkipped || 0}${result?.emergencyBackup ? `. Emergency backup saved as "${result.emergencyBackup.fileName}".` : "."}`,
      });
      await loadDashboard({ silent: true });
    });
  };

  const handleSaveSchedule = () =>
    runAction("Saving automatic backup schedule...", async () => {
      await adminApi.updateBackupSchedule(scheduleForm);
      setBanner({ type: "success", text: "Automatic backup schedule updated." });
      await loadDashboard({ silent: true });
    });

  const handleRunScheduledNow = () =>
    runAction("Running scheduled backup check now...", async () => {
      const res = await adminApi.runScheduledBackup(true);
      setBanner({
        type: "success",
        text: `Schedule check finished: ${res?.executed?.length || 0} backup(s) created, ${res?.prunedCount || 0} expired pruned.`,
      });
      await loadDashboard({ silent: true });
    });

  if (loading && !data) {
    return (
      <div className="flex min-h-[260px] flex-col items-center justify-center rounded-3xl border border-slate-200 bg-white p-8 dark:border-slate-800 dark:bg-[#111827]">
        <Loader2 className="h-7 w-7 animate-spin text-[#0E6B3B]" />
        <p className="mt-3 text-xs font-semibold text-slate-500">
          Loading Backup &amp; Recovery console...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <DatabaseBackup className="h-5 w-5 text-[#0E6B3B] dark:text-emerald-400" />
            <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
              Backup &amp; Restore
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
              <ShieldCheck className="h-3 w-3" /> Super Admin
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Encrypted Extended JSON v2 &amp; native BSON backups for{" "}
            <span className="font-bold text-slate-700 dark:text-slate-200">
              {collections.length} collections
            </span>{" "}
            ({totalDocs.toLocaleString()} docs · ~{formatBytes(totalApproxStorage)})
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadDashboard()}
          disabled={Boolean(busyLabel)}
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <RefreshCw className={`h-4 w-4 ${busyLabel ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Capability Status Strip */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-center gap-2 text-[11px] font-bold text-slate-500">
            <FileArchive className="h-4 w-4 text-indigo-500" /> Backup Engine
          </div>
          <p className="mt-1 text-xs font-extrabold text-slate-900 dark:text-white">
            {capabilities.nativeBsonSupported
              ? "Native BSON + EJSON v2"
              : "Extended JSON v2 (Driver)"}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {capabilities.nativeBsonSupported
              ? "mongodump & mongorestore detected"
              : "Use CLI script for native .archive.gz"}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-center gap-2 text-[11px] font-bold text-slate-500">
            <Lock className="h-4 w-4 text-emerald-500" /> Server Encryption
          </div>
          <p className="mt-1 text-xs font-extrabold text-slate-900 dark:text-white">
            {capabilities.encryptionConfigured ? "AES-256-GCM Active" : "Key Not Configured"}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {capabilities.encryptionConfigured
              ? "Server backups encrypted at rest"
              : "Set server encryption key for Blob"}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-center gap-2 text-[11px] font-bold text-slate-500">
            <HardDrive className="h-4 w-4 text-sky-500" /> Storage Backend
          </div>
          <p className="mt-1 text-xs font-extrabold text-slate-900 dark:text-white">
            {capabilities.blobConfigured && capabilities.encryptionConfigured
              ? "Vercel Blob (Encrypted)"
              : "MongoDB Encrypted Chunks"}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {storedJobs.length} stored backup file(s)
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-center gap-2 text-[11px] font-bold text-slate-500">
            <KeyRound className="h-4 w-4 text-amber-500" /> Access Policy
          </div>
          <p className="mt-1 text-xs font-extrabold text-slate-900 dark:text-white">
            {capabilities.superAdminPolicy?.explicitSuperAdminConfigured
              ? "Strict Super Admin List"
              : "Admin Role Fallback"}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Cron auth:{" "}
            {capabilities.superAdminPolicy?.cronSecretConfigured ? "Configured" : "Admin-only"}
          </p>
        </div>
      </div>

      {/* Live Progress Bar */}
      {busyLabel && (
        <div className="flex items-center gap-3 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs font-bold text-sky-900 dark:border-sky-900/50 dark:bg-sky-950/40 dark:text-sky-200">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
          <span>{busyLabel}</span>
        </div>
      )}

      {/* Status Banner */}
      {banner && (
        <div
          className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-semibold ${
            banner.type === "error"
              ? "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200"
              : banner.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-200"
                : "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-900/50 dark:bg-sky-950/40 dark:text-sky-200"
          }`}
        >
          <div className="flex items-start gap-2">
            {banner.type === "error" ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            aria-label="Dismiss message"
            className="flex min-h-8 min-w-8 shrink-0 items-center justify-center rounded-lg hover:bg-black/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Mobile-friendly Sub-Navigation */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {[
          { id: "backup", label: "Backup", icon: Database },
          { id: "restore", label: "Restore", icon: RotateCcw },
          { id: "history", label: `History (${jobs.length})`, icon: History },
          { id: "schedule", label: "Schedule", icon: Clock },
          { id: "audit", label: "Audit Log", icon: ShieldAlert },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`inline-flex min-h-12 shrink-0 items-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-bold transition ${
              activeTab === id
                ? "bg-[#0E6B3B] text-white shadow-xs"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-[#111827] dark:text-slate-300"
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {/* TAB: BACKUP */}
      {activeTab === "backup" && (
        <div className="space-y-5">
          {/* A. Full Database Backup */}
          <section className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#E6F4EC] text-[#0E6B3B] dark:bg-[#133A29] dark:text-emerald-300">
                <Archive className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  A. Full Database Backup
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Exports all {collections.length} Bornoza collections with ObjectIds, Dates,
                  Decimal128/BSON types, indexes, SHA-256 manifest, and collection metadata.
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <button
                type="button"
                disabled={Boolean(busyLabel)}
                onClick={() => handleFullBackupDownload("zip_extended_json_v2")}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[#0E6B3B] px-4 py-3 text-xs font-bold text-white transition hover:bg-[#0B552F] disabled:opacity-50"
              >
                <Download className="h-4 w-4" /> Download Full ZIP (EJSON v2)
              </button>

              <button
                type="button"
                disabled={Boolean(busyLabel)}
                onClick={() => handleFullBackupStore("zip_extended_json_v2")}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-[#0E6B3B] bg-[#E6F4EC] px-4 py-3 text-xs font-bold text-[#0E6B3B] transition hover:bg-[#D5ECDF] disabled:opacity-50 dark:border-emerald-700 dark:bg-[#133A29] dark:text-emerald-200"
              >
                <Lock className="h-4 w-4" /> Save Encrypted on Server
              </button>

              <button
                type="button"
                disabled={Boolean(busyLabel) || !capabilities.nativeBsonSupported}
                onClick={() => handleFullBackupDownload("bson_archive_gz")}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-bold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <FileArchive className="h-4 w-4" /> Native .archive.gz
              </button>
            </div>

            {!capabilities.nativeBsonSupported && (
              <p className="mt-2.5 text-[11px] text-amber-700 dark:text-amber-300">
                Native <code className="font-mono">mongodump</code> is not installed in this web
                runtime. Use Extended JSON v2 above, or run the included{" "}
                <code className="font-mono">scripts/backup-mongodb.mjs</code> worker on a PC/CI
                server for <code className="font-mono">.archive.gz</code>.
              </p>
            )}
          </section>

          {/* B. Individual Collection Backup */}
          <section className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  B. Individual Collection Backup
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Auto-discovered application collections with document counts &amp; approx storage.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={selectAllFiltered}
                  className="inline-flex min-h-12 items-center rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={deselectAll}
                  className="inline-flex min-h-12 items-center rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  Deselect All
                </button>
              </div>
            </div>

            <div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search collections (e.g. users, courses, vocab)..."
                  className="min-h-12 w-full rounded-2xl border border-slate-200 bg-slate-50 pl-10 pr-4 text-xs font-semibold text-slate-900 outline-none focus:border-[#0E6B3B] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              {selectedCols.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={Boolean(busyLabel)}
                    onClick={() => handleSelectedCollectionsDownload(false)}
                    className="inline-flex min-h-12 items-center gap-1.5 rounded-2xl bg-[#0E6B3B] px-4 text-xs font-bold text-white hover:bg-[#0B552F] disabled:opacity-50"
                  >
                    <Download className="h-4 w-4" /> ZIP ({selectedCols.length})
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busyLabel)}
                    onClick={() => handleSelectedCollectionsDownload(true)}
                    className="inline-flex min-h-12 items-center gap-1.5 rounded-2xl border border-[#0E6B3B] px-4 text-xs font-bold text-[#0E6B3B] hover:bg-[#E6F4EC] disabled:opacity-50 dark:border-emerald-600 dark:text-emerald-300"
                  >
                    <Lock className="h-4 w-4" /> Save ZIP
                  </button>
                </div>
              )}
            </div>

            <div className="mt-4 divide-y divide-slate-100 rounded-2xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {filteredCollections.map((col) => {
                const checked = selectedCols.includes(col.name);
                return (
                  <div
                    key={col.name}
                    className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <label className="flex min-h-12 flex-1 cursor-pointer items-center gap-3">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleCollection(col.name)}
                        className="h-5 w-5 shrink-0 rounded accent-[#0E6B3B]"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate font-mono text-xs font-bold text-slate-900 dark:text-white">
                            {col.name}
                          </span>
                          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            {col.group}
                          </span>
                          {col.sensitive && (
                            <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                              Sensitive
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {col.label} ·{" "}
                          <strong className="text-slate-700 dark:text-slate-300">
                            {Number(col.documentCount || 0).toLocaleString()} docs
                          </strong>{" "}
                          · {col.storageSizeBytes != null ? formatBytes(col.storageSizeBytes) : "size n/a"}{" "}
                          · {col.indexCount} idx
                        </p>
                      </div>
                    </label>

                    <button
                      type="button"
                      disabled={Boolean(busyLabel)}
                      onClick={() => handleSingleCollectionDownload(col.name)}
                      className="inline-flex min-h-12 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <FileJson className="h-4 w-4 text-[#0E6B3B] dark:text-emerald-400" />
                      Export JSON
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* TAB: RESTORE */}
      {activeTab === "restore" && (
        <section className="space-y-5 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Safe Restore Workflow
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Always previews document counts, duplicate IDs, and reference warnings before writing.
              Destructive modes automatically create an emergency backup first and verify staging
              collections before swapping.
            </p>
          </div>

          {/* Source Switcher */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setRestoreSource("upload");
                setRestorePreview(null);
              }}
              className={`min-h-12 rounded-2xl border px-3 text-xs font-bold transition ${
                restoreSource === "upload"
                  ? "border-[#0E6B3B] bg-[#E6F4EC] text-[#0E6B3B] dark:border-emerald-600 dark:bg-[#133A29] dark:text-emerald-200"
                  : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              <Upload className="mr-1.5 inline h-4 w-4" /> Upload File
            </button>
            <button
              type="button"
              onClick={() => {
                setRestoreSource("stored");
                setRestorePreview(null);
              }}
              className={`min-h-12 rounded-2xl border px-3 text-xs font-bold transition ${
                restoreSource === "stored"
                  ? "border-[#0E6B3B] bg-[#E6F4EC] text-[#0E6B3B] dark:border-emerald-600 dark:bg-[#133A29] dark:text-emerald-200"
                  : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              <HardDrive className="mr-1.5 inline h-4 w-4" /> Stored Backup ({storedJobs.length})
            </button>
          </div>

          {restoreSource === "upload" ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center dark:border-slate-700 dark:bg-slate-900/60">
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,.zip,.gz,application/json,application/zip,application/gzip"
                onChange={(e) => {
                  const file = e.target.files?.[0] || null;
                  setRestoreFile(file);
                  setRestorePreview(null);
                  setRestoreOutcome(null);
                }}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-slate-900 px-5 text-xs font-bold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900"
              >
                <Upload className="h-4 w-4" />
                {restoreFile ? "Change Backup File" : "Choose Backup File (.zip / .json)"}
              </button>
              <p className="mt-2 text-[11px] text-slate-500">
                {restoreFile
                  ? `${restoreFile.name} (${formatBytes(restoreFile.size)})`
                  : "Max 48 MB upload on web. Larger archives can be restored via scripts/backup-mongodb.mjs."}
              </p>
            </div>
          ) : (
            <select
              value={restoreJobId}
              onChange={(e) => {
                setRestoreJobId(e.target.value);
                setRestorePreview(null);
              }}
              className="min-h-12 w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-900 outline-none focus:border-[#0E6B3B] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="">Select a stored encrypted backup...</option>
              {storedJobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.fileName} — {j.documentCount} docs ({formatBytes(j.fileSizeBytes)})
                </option>
              ))}
            </select>
          )}

          {/* Restore Mode Selector */}
          <div className="space-y-2">
            <label className="block text-xs font-extrabold text-slate-800 dark:text-slate-200">
              Restore Mode
            </label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {RESTORE_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setRestoreMode(m.id);
                    setRestorePreview(null);
                  }}
                  className={`min-h-12 rounded-2xl border p-3 text-left transition ${
                    restoreMode === m.id
                      ? m.destructive
                        ? "border-rose-500 bg-rose-50 dark:border-rose-600 dark:bg-rose-950/40"
                        : "border-[#0E6B3B] bg-[#E6F4EC] dark:border-emerald-600 dark:bg-[#133A29]"
                      : "border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                      {m.label}
                    </span>
                    {m.destructive && (
                      <span className="rounded-full bg-rose-200 px-2 py-0.5 text-[10px] font-bold text-rose-900 dark:bg-rose-900 dark:text-rose-200">
                        Destructive
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                    {m.desc}
                  </p>
                </button>
              ))}
            </div>
          </div>

          {/* Optional Collection Selector for single/multi/replace */}
          {["single", "multi", "replace"].includes(restoreMode) && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-700 dark:bg-slate-900/50">
              <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Target Collection(s) {restoreMode === "single" ? "(pick 1)" : "(leave empty for all in file)"}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {collections.map((c) => {
                  const active = restoreSelectedCols.includes(c.name);
                  return (
                    <button
                      key={c.name}
                      type="button"
                      onClick={() =>
                        setRestoreSelectedCols((prev) =>
                          restoreMode === "single"
                            ? active
                              ? []
                              : [c.name]
                            : active
                              ? prev.filter((x) => x !== c.name)
                              : [...prev, c.name]
                        )
                      }
                      className={`min-h-10 rounded-xl px-2.5 font-mono text-[11px] font-bold transition ${
                        active
                          ? "bg-[#0E6B3B] text-white"
                          : "border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {c.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <button
            type="button"
            disabled={Boolean(busyLabel)}
            onClick={handlePreviewRestore}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 px-5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-900 sm:w-auto"
          >
            <Search className="h-4 w-4" /> Analyze &amp; Preview Restore
          </button>

          {/* Restore Preview Panel */}
          {restorePreview && (
            <div className="space-y-4 rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 dark:border-indigo-900/50 dark:bg-indigo-950/20">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-extrabold uppercase tracking-wide text-indigo-900 dark:text-indigo-200">
                  Restore Preview — {restorePreview.mode}
                </h4>
                <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  {restorePreview.totals?.backupDocs || 0} backup docs ·{" "}
                  {restorePreview.totals?.newDocs || 0} new ·{" "}
                  {restorePreview.totals?.conflictsWithExisting || 0} existing ID matches
                </span>
              </div>

              {restorePreview.warnings?.length > 0 && (
                <ul className="space-y-1 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] font-semibold text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
                  {restorePreview.warnings.map((w, idx) => (
                    <li key={idx} className="flex items-start gap-1.5">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{w}</span>
                    </li>
                  ))}
                </ul>
              )}

              {restorePreview.collections?.length > 0 && (
                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]">
                  <table className="w-full min-w-[540px] text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-900">
                      <tr>
                        <th className="px-3 py-2">Collection</th>
                        <th className="px-3 py-2">Current</th>
                        <th className="px-3 py-2">In Backup</th>
                        <th className="px-3 py-2">New</th>
                        <th className="px-3 py-2">Dup/Conflicts</th>
                        <th className="px-3 py-2">Indexes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {restorePreview.collections.map((row) => (
                        <tr key={row.name}>
                          <td className="px-3 py-2 font-mono font-bold text-slate-900 dark:text-white">
                            {row.name}
                          </td>
                          <td className="px-3 py-2">{row.existingDocs}</td>
                          <td className="px-3 py-2">{row.backupDocs}</td>
                          <td className="px-3 py-2 font-bold text-emerald-700 dark:text-emerald-400">
                            +{row.newDocs}
                          </td>
                          <td className="px-3 py-2">
                            {row.duplicateIdsInBackup} dup / {row.conflictsWithExisting} exist
                          </td>
                          <td className="px-3 py-2">{row.indexesToRecreate}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {restorePreview.canExecuteInWebRuntime ? (
                <button
                  type="button"
                  disabled={Boolean(busyLabel)}
                  onClick={() => {
                    setConfirmChecked(false);
                    setConfirmPhraseInput("");
                    setConfirmRestoreOpen(true);
                  }}
                  className={`inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl px-5 text-xs font-bold text-white sm:w-auto ${
                    restorePreview.destructive
                      ? "bg-rose-600 hover:bg-rose-700"
                      : "bg-[#0E6B3B] hover:bg-[#0B552F]"
                  }`}
                >
                  <ShieldCheck className="h-4 w-4" /> Proceed to Super Admin Confirmation
                </button>
              ) : (
                <p className="text-xs font-bold text-amber-800 dark:text-amber-300">
                  This is a native BSON <code className="font-mono">.archive.gz</code> file. Restore
                  it using <code className="font-mono">node scripts/backup-mongodb.mjs --restore</code>.
                </p>
              )}
            </div>
          )}

          {/* Post-Restore Verification */}
          {restoreOutcome && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs dark:border-emerald-900/50 dark:bg-emerald-950/30">
              <p className="font-extrabold text-emerald-900 dark:text-emerald-200">
                Verification Summary — {restoreOutcome.verified ? "Verified OK" : "Check Warnings"}
              </p>
              <p className="mt-1 text-emerald-800 dark:text-emerald-300">
                Inserted {restoreOutcome.totalInserted} · Skipped existing{" "}
                {restoreOutcome.totalSkipped} · Collections: {restoreOutcome.restoreOrder?.length || 0}
              </p>
            </div>
          )}
        </section>
      )}

      {/* TAB: HISTORY */}
      {activeTab === "history" && (
        <section className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
            C. Backup History
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Recent direct downloads, encrypted server backups, scheduled runs, and emergency snapshots.
          </p>

          {jobs.length === 0 ? (
            <p className="mt-6 rounded-2xl border border-dashed border-slate-200 p-8 text-center text-xs font-semibold text-slate-500 dark:border-slate-700">
              No backups recorded yet. Run a Full Backup or Individual Collection export to get started.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {jobs.map((job) => (
                <div
                  key={job.id}
                  className="rounded-2xl border border-slate-200 p-3.5 dark:border-slate-800"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="break-all font-mono text-xs font-extrabold text-slate-900 dark:text-white">
                          {job.fileName}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            STATUS_BADGE[job.status] || "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {job.status}
                        </span>
                        {job.encrypted && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
                            <Lock className="h-2.5 w-2.5" /> {job.encryptionAlg || "Encrypted"}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500">
                        {BACKUP_TYPE_LABELS[job.backupType] || job.backupType} ·{" "}
                        {job.collections?.length || 0} collection(s) ·{" "}
                        {Number(job.documentCount || 0).toLocaleString()} docs ·{" "}
                        {formatBytes(job.fileSizeBytes)} · {formatDate(job.createdAt)}
                      </p>
                      {job.errorMessage && (
                        <p className="mt-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                          {job.errorMessage}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {job.hasStoredFile && (
                        <>
                          <button
                            type="button"
                            disabled={Boolean(busyLabel)}
                            onClick={() => handleDownloadStored(job)}
                            className="inline-flex min-h-12 items-center gap-1.5 rounded-xl bg-[#0E6B3B] px-3.5 text-xs font-bold text-white hover:bg-[#0B552F] disabled:opacity-50"
                          >
                            <Download className="h-4 w-4" /> Download
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(busyLabel)}
                            onClick={() => handlePrepareRestoreFromJob(job)}
                            className="inline-flex min-h-12 items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 text-xs font-bold text-indigo-800 hover:bg-indigo-100 dark:border-indigo-900 dark:bg-indigo-950/50 dark:text-indigo-200"
                          >
                            <RotateCcw className="h-4 w-4" /> Restore
                          </button>
                        </>
                      )}
                      {job.status !== "running" && (
                        <button
                          type="button"
                          disabled={Boolean(busyLabel)}
                          onClick={() => setDeleteTarget(job)}
                          className="inline-flex min-h-12 items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 text-xs font-bold text-rose-600 hover:bg-rose-50 dark:border-rose-900/50 dark:bg-slate-900 dark:text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" /> Delete
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB: SCHEDULE */}
      {activeTab === "schedule" && (
        <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Automatic Backup &amp; Retention Schedule
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Triggered daily by Vercel Cron (<code className="font-mono">0 2 * * *</code>) or
                an external worker calling <code className="font-mono">/api/v1/admin/backups/cron</code>.
              </p>
            </div>
            <button
              type="button"
              disabled={Boolean(busyLabel)}
              onClick={handleRunScheduledNow}
              className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-2xl border border-[#0E6B3B] bg-[#E6F4EC] px-4 text-xs font-bold text-[#0E6B3B] hover:bg-[#D5ECDF] dark:border-emerald-700 dark:bg-[#133A29] dark:text-emerald-200"
            >
              <Play className="h-4 w-4" /> Run Check Now
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="flex min-h-12 items-center justify-between gap-3 rounded-2xl border border-slate-200 p-3.5 dark:border-slate-700">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Daily Full Database Backup
              </span>
              <input
                type="checkbox"
                checked={scheduleForm.dailyFullEnabled}
                onChange={(e) =>
                  setScheduleForm((p) => ({ ...p, dailyFullEnabled: e.target.checked }))
                }
                className="h-5 w-5 accent-[#0E6B3B]"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-bold text-slate-700 dark:text-slate-300">
              Daily Backup Hour (UTC 0–23)
              <input
                type="number"
                min={0}
                max={23}
                value={scheduleForm.dailyFullHourUtc}
                onChange={(e) =>
                  setScheduleForm((p) => ({ ...p, dailyFullHourUtc: Number(e.target.value) }))
                }
                className="min-h-12 rounded-2xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-bold text-slate-700 dark:text-slate-300">
              Retention Days (default 7 = weekly)
              <input
                type="number"
                min={1}
                max={365}
                value={scheduleForm.retentionDays}
                onChange={(e) =>
                  setScheduleForm((p) => ({ ...p, retentionDays: Number(e.target.value) }))
                }
                className="min-h-12 rounded-2xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-bold text-slate-700 dark:text-slate-300">
              Max Stored Backups Cap
              <input
                type="number"
                min={2}
                max={200}
                value={scheduleForm.maxStoredBackups}
                onChange={(e) =>
                  setScheduleForm((p) => ({ ...p, maxStoredBackups: Number(e.target.value) }))
                }
                className="min-h-12 rounded-2xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
              />
            </label>

            <label className="flex min-h-12 items-center justify-between gap-3 rounded-2xl border border-slate-200 p-3.5 dark:border-slate-700">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Periodic Important Collections Backup
              </span>
              <input
                type="checkbox"
                checked={scheduleForm.periodicCollectionsEnabled}
                onChange={(e) =>
                  setScheduleForm((p) => ({
                    ...p,
                    periodicCollectionsEnabled: e.target.checked,
                  }))
                }
                className="h-5 w-5 accent-[#0E6B3B]"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-bold text-slate-700 dark:text-slate-300">
              Periodic Interval (hours)
              <input
                type="number"
                min={1}
                max={168}
                value={scheduleForm.periodicIntervalHours}
                onChange={(e) =>
                  setScheduleForm((p) => ({
                    ...p,
                    periodicIntervalHours: Number(e.target.value),
                  }))
                }
                className="min-h-12 rounded-2xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
              />
            </label>
          </div>

          {scheduleForm.periodicCollectionsEnabled && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-700 dark:bg-slate-900/60">
              <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Collections for Periodic Backup
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {collections.map((c) => {
                  const active = scheduleForm.periodicCollections.includes(c.name);
                  return (
                    <button
                      key={c.name}
                      type="button"
                      onClick={() =>
                        setScheduleForm((p) => ({
                          ...p,
                          periodicCollections: active
                            ? p.periodicCollections.filter((x) => x !== c.name)
                            : [...p.periodicCollections, c.name],
                        }))
                      }
                      className={`min-h-10 rounded-xl px-2.5 font-mono text-[11px] font-bold ${
                        active
                          ? "bg-[#0E6B3B] text-white"
                          : "border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {c.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <button
            type="button"
            disabled={Boolean(busyLabel)}
            onClick={handleSaveSchedule}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#0E6B3B] px-5 text-xs font-bold text-white hover:bg-[#0B552F] disabled:opacity-50 sm:w-auto"
          >
            <CheckCircle2 className="h-4 w-4" /> Save Schedule Settings
          </button>
        </section>
      )}

      {/* TAB: AUDIT */}
      {activeTab === "audit" && (
        <section className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
            Backup &amp; Recovery Audit Log
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Immutable record of backup exports, downloads, deletions, previews, restores, and blocked requests.
          </p>

          <div className="mt-4 divide-y divide-slate-100 rounded-2xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {auditLogs.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">No audit entries yet.</p>
            ) : (
              auditLogs.map((log) => (
                <div key={log.id} className="p-3.5 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono font-bold text-slate-900 dark:text-white">
                      {log.action}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        STATUS_BADGE[log.status] || "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {log.status}
                    </span>
                    <span className="text-[11px] text-slate-500">{formatDate(log.createdAt)}</span>
                  </div>
                  <p className="mt-1 text-slate-700 dark:text-slate-300">{log.summary}</p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Actor: {log.actorEmail || "unknown"}
                    {log.restoreMode ? ` · Mode: ${log.restoreMode}` : ""}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* Super Admin Restore Confirmation Modal */}
      {confirmRestoreOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex items-start gap-3">
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
                  restorePreview?.destructive
                    ? "bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300"
                    : "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                }`}
              >
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div>
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Confirm Super Admin Restore
                </h4>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  {restorePreview?.destructive
                    ? "An emergency backup will be saved first, then staged collections will replace only the targeted collections after count verification."
                    : "Existing documents will be preserved. Only missing documents will be inserted."}
                </p>
              </div>
            </div>

            <label className="mt-4 flex min-h-12 cursor-pointer items-center gap-2.5 rounded-2xl border border-slate-200 p-3 text-xs font-semibold dark:border-slate-700">
              <input
                type="checkbox"
                checked={confirmChecked}
                onChange={(e) => setConfirmChecked(e.target.checked)}
                className="h-5 w-5 shrink-0 accent-[#0E6B3B]"
              />
              <span>I have reviewed the restore preview and verify this operation.</span>
            </label>

            <div className="mt-3">
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                Type{" "}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-rose-600 dark:bg-slate-800 dark:text-rose-300">
                  {restorePreview?.requiredConfirmation || selectedModeMeta.phrase}
                </code>{" "}
                to confirm:
              </label>
              <input
                type="text"
                value={confirmPhraseInput}
                onChange={(e) => setConfirmPhraseInput(e.target.value)}
                placeholder={restorePreview?.requiredConfirmation || selectedModeMeta.phrase}
                className="mt-1.5 min-h-12 w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 font-mono text-xs font-bold uppercase text-slate-900 outline-none focus:border-rose-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>

            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setConfirmRestoreOpen(false)}
                className="min-h-12 rounded-2xl border border-slate-200 px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  !confirmChecked ||
                  confirmPhraseInput.trim().toUpperCase() !==
                    (restorePreview?.requiredConfirmation || selectedModeMeta.phrase)
                }
                onClick={handleExecuteRestore}
                className="min-h-12 rounded-2xl bg-rose-600 px-5 text-xs font-bold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Execute Restore
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Backup Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-[#111827]">
            <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Delete Stored Backup?
            </h4>
            <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
              Permanently remove <strong className="break-all font-mono">{deleteTarget.fileName}</strong>{" "}
              and its stored file chunks?
            </p>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="min-h-12 rounded-2xl border border-slate-200 px-4 text-xs font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirmed}
                className="min-h-12 rounded-2xl bg-rose-600 px-5 text-xs font-bold text-white hover:bg-rose-700"
              >
                Delete Backup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
