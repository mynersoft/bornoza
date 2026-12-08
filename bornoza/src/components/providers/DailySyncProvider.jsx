"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useAuth } from "@/components/providers/AuthContext";
import { apiRequest } from "@/lib/apiClient";
import {
  DAILY_SYNC_EVENT,
  getSyncQueueCount,
  purgeKnownWordsFromSyncQueue,
  readLocalSyncSettings,
  readSyncMeta,
  readSyncQueue,
  removeSyncedItemsFromQueue,
  writeLocalSyncSettings,
  writeSyncMeta,
} from "@/lib/dailySyncQueue";
import {
  DEFAULT_SYNC_SETTINGS,
  getLocalDateAndTime,
  isScheduledSyncDue,
  msUntilNextSync,
  normalizeSyncSettings,
} from "@/lib/dailySyncUtils";
import { queryClient, queryKeys } from "@/lib/queryClient";

const DailySyncContext = createContext(null);

export function DailySyncProvider({ children }) {
  const { firebaseUser } = useAuth();
  const uid = firebaseUser?.uid || "";

  const [syncSettings, setSyncSettings] = useState(DEFAULT_SYNC_SETTINGS);
  const [pendingCount, setPendingCount] = useState(0);
  const [syncMeta, setSyncMeta] = useState({ lastScheduledSyncDate: "", lastSyncedAt: null });
  const [syncing, setSyncing] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [lastSyncError, setLastSyncError] = useState(null);
  const syncingRef = useRef(false);

  const refreshFromStorage = useCallback(() => {
    if (!uid) {
      setSyncSettings(DEFAULT_SYNC_SETTINGS);
      setPendingCount(0);
      setSyncMeta({ lastScheduledSyncDate: "", lastSyncedAt: null });
      return;
    }
    purgeKnownWordsFromSyncQueue(uid);
    setSyncSettings(readLocalSyncSettings(uid));
    setPendingCount(getSyncQueueCount(uid));
    setSyncMeta(readSyncMeta(uid));
  }, [uid]);

  useEffect(() => {
    refreshFromStorage();
    if (!uid || typeof window === "undefined") return undefined;

    const handleEvent = (e) => {
      if (!e?.detail?.uid || e.detail.uid === uid) {
        refreshFromStorage();
      }
    };
    const handleStorage = () => refreshFromStorage();

    window.addEventListener(DAILY_SYNC_EVENT, handleEvent);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(DAILY_SYNC_EVENT, handleEvent);
      window.removeEventListener("storage", handleStorage);
    };
  }, [uid, refreshFromStorage]);

  const invalidateLearnerQueries = useCallback(() => {
    if (!uid) return;
    void queryClient.invalidateQueries({ queryKey: queryKeys.vocabDashboard(uid) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.vocabDaily(uid) });
    void queryClient.invalidateQueries({ queryKey: ["user", uid, "vocabulary", "review"] });
    void queryClient.invalidateQueries({ queryKey: queryKeys.vocabProgress(uid) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.vocabHistory(uid) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.vocabBookmarks(uid) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.patternsList(uid) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.studentDashboard(uid) });
  }, [uid]);

  const syncNow = useCallback(
    async ({ scheduled = false } = {}) => {
      if (!uid || syncingRef.current) return { syncedCount: 0 };
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        return { syncedCount: 0, offline: true };
      }

      const snapshot = readSyncQueue(uid);
      const count = getSyncQueueCount(snapshot);
      if (count === 0) return { syncedCount: 0 };

      syncingRef.current = true;
      setSyncing(true);
      setLastSyncError(null);
      try {
        const res = await apiRequest("/api/v1/student/sync", {
          method: "POST",
          body: snapshot,
        });
        removeSyncedItemsFromQueue(uid, snapshot);
        const now = new Date();
        const syncedAtIso = res?.lastSyncedAt || now.toISOString();
        const { date } = getLocalDateAndTime(now, syncSettings.timezone);
        writeSyncMeta(uid, {
          lastSyncedAt: syncedAtIso,
          ...(scheduled ? { lastScheduledSyncDate: date } : {}),
        });
        const nextSettings = writeLocalSyncSettings(uid, {
          ...readLocalSyncSettings(uid),
          lastSyncedAt: syncedAtIso,
        });
        setSyncSettings(nextSettings);
        refreshFromStorage();
        invalidateLearnerQueries();
        return res || { syncedCount: count };
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to sync cached data.";
        setLastSyncError(msg);
        throw err;
      } finally {
        syncingRef.current = false;
        setSyncing(false);
      }
    },
    [uid, syncSettings.timezone, refreshFromStorage, invalidateLearnerQueries]
  );

  // Automatic scheduled sync check (default 9:00 AM) + exact next-trigger timer
  useEffect(() => {
    if (!uid || syncSettings.mode !== "scheduled") return undefined;

    const checkAndSyncIfDue = () => {
      const qCount = getSyncQueueCount(uid);
      const meta = readSyncMeta(uid);
      const due = isScheduledSyncDue({
        settings: syncSettings,
        queueLength: qCount,
        lastScheduledSyncDate: meta.lastScheduledSyncDate,
        now: new Date(),
      });
      if (due) {
        void syncNow({ scheduled: true }).catch(() => {});
      }
    };

    checkAndSyncIfDue();

    const waitMs = msUntilNextSync(syncSettings.syncTime, new Date(), syncSettings.timezone);
    const timeoutId = window.setTimeout(checkAndSyncIfDue, waitMs);
    const intervalId = window.setInterval(checkAndSyncIfDue, 60_000);

    const handleWake = () => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        checkAndSyncIfDue();
      }
    };

    window.addEventListener("online", handleWake);
    document.addEventListener("visibilitychange", handleWake);

    return () => {
      window.clearTimeout(timeoutId);
      window.clearInterval(intervalId);
      window.removeEventListener("online", handleWake);
      document.removeEventListener("visibilitychange", handleWake);
    };
  }, [uid, syncSettings.mode, syncSettings.syncTime, syncSettings.timezone, pendingCount, syncNow]);

  const refreshSyncSettings = useCallback(async () => {
    if (!uid) return DEFAULT_SYNC_SETTINGS;
    try {
      const res = await apiRequest("/api/v1/student/sync");
      if (res?.settings) {
        const saved = writeLocalSyncSettings(uid, res.settings);
        setSyncSettings(saved);
        return saved;
      }
    } catch {
      // Keep local settings if offline
    }
    return readLocalSyncSettings(uid);
  }, [uid]);

  const updateSyncSettings = useCallback(
    async (patch) => {
      if (!uid) return DEFAULT_SYNC_SETTINGS;
      setSavingSettings(true);
      setLastSyncError(null);
      try {
        const merged = normalizeSyncSettings({ ...syncSettings, ...patch });
        writeLocalSyncSettings(uid, merged);
        setSyncSettings(merged);
        const res = await apiRequest("/api/v1/student/sync", {
          method: "PUT",
          body: {
            mode: merged.mode,
            syncTime: merged.syncTime,
            timezone: merged.timezone,
          },
        });
        const finalSettings = res?.settings
          ? writeLocalSyncSettings(uid, res.settings)
          : merged;
        setSyncSettings(finalSettings);

        if (finalSettings.mode === "realtime" && getSyncQueueCount(uid) > 0) {
          void syncNow().catch(() => {});
        }
        return finalSettings;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Could not save sync settings.";
        setLastSyncError(msg);
        throw err;
      } finally {
        setSavingSettings(false);
      }
    },
    [uid, syncSettings, syncNow]
  );

  const value = useMemo(
    () => ({
      syncSettings,
      pendingCount,
      syncMeta,
      syncing,
      savingSettings,
      lastSyncError,
      syncNow,
      refreshSyncSettings,
      updateSyncSettings,
      refreshFromStorage,
    }),
    [
      syncSettings,
      pendingCount,
      syncMeta,
      syncing,
      savingSettings,
      lastSyncError,
      syncNow,
      refreshSyncSettings,
      updateSyncSettings,
      refreshFromStorage,
    ]
  );

  return <DailySyncContext.Provider value={value}>{children}</DailySyncContext.Provider>;
}

export function useDailySync() {
  const ctx = useContext(DailySyncContext);
  if (!ctx) {
    return {
      syncSettings: DEFAULT_SYNC_SETTINGS,
      pendingCount: 0,
      syncMeta: { lastScheduledSyncDate: "", lastSyncedAt: null },
      syncing: false,
      savingSettings: false,
      lastSyncError: null,
      syncNow: async () => ({ syncedCount: 0 }),
      refreshSyncSettings: async () => DEFAULT_SYNC_SETTINGS,
      updateSyncSettings: async () => DEFAULT_SYNC_SETTINGS,
      refreshFromStorage: () => {},
    };
  }
  return ctx;
}
