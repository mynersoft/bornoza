export const SYNC_MODES = ["scheduled", "manual", "realtime"];
export const DEFAULT_SYNC_TIME = "09:00";
export const DEFAULT_SYNC_TIMEZONE = "Asia/Dhaka";

export const DEFAULT_SYNC_SETTINGS = {
  mode: "scheduled",
  syncTime: DEFAULT_SYNC_TIME,
  timezone: DEFAULT_SYNC_TIMEZONE,
  lastSyncedAt: null,
};

export function normalizeSyncMode(raw) {
  const clean = String(raw || "").trim().toLowerCase();
  if (SYNC_MODES.includes(clean)) return clean;
  return "scheduled";
}

export function normalizeSyncTime(raw) {
  const clean = String(raw || "").trim();
  if (/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(clean)) return clean;
  return DEFAULT_SYNC_TIME;
}

export function normalizeSyncTimezone(raw) {
  const clean = String(raw || "").trim();
  if (!clean) return DEFAULT_SYNC_TIMEZONE;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: clean }).format(new Date());
    return clean;
  } catch {
    return DEFAULT_SYNC_TIMEZONE;
  }
}

export function normalizeSyncSettings(raw = {}) {
  return {
    mode: normalizeSyncMode(raw?.mode),
    syncTime: normalizeSyncTime(raw?.syncTime),
    timezone: normalizeSyncTimezone(raw?.timezone),
    lastSyncedAt: raw?.lastSyncedAt ? new Date(raw.lastSyncedAt).toISOString() : null,
  };
}

export function getLocalDateAndTime(now = new Date(), timezone = DEFAULT_SYNC_TIMEZONE) {
  const tz = normalizeSyncTimezone(timezone);
  const d = now instanceof Date ? now : new Date(now);
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(d);

    const map = {};
    for (const p of parts) {
      map[p.type] = p.value;
    }
    const hourNum = Number(map.hour === "24" ? "00" : map.hour || "0");
    const minNum = Number(map.minute || "0");
    const hh = String(hourNum).padStart(2, "0");
    const mm = String(minNum).padStart(2, "0");
    return {
      date: `${map.year}-${map.month}-${map.day}`,
      time: `${hh}:${mm}`,
      hour: hourNum,
      minute: minNum,
    };
  } catch {
    const iso = d.toISOString();
    return {
      date: iso.slice(0, 10),
      time: iso.slice(11, 16),
      hour: d.getUTCHours(),
      minute: d.getUTCMinutes(),
    };
  }
}

export function isScheduledSyncDue({
  settings,
  queueLength = 0,
  lastScheduledSyncDate = "",
  now = new Date(),
}) {
  if (queueLength <= 0) return false;
  const normalized = normalizeSyncSettings(settings);
  if (normalized.mode !== "scheduled") return false;
  const { date, time } = getLocalDateAndTime(now, normalized.timezone);
  if (lastScheduledSyncDate === date) return false;
  return time >= normalized.syncTime;
}

export function msUntilNextSync(
  syncTime = DEFAULT_SYNC_TIME,
  now = new Date(),
  timezone = DEFAULT_SYNC_TIMEZONE
) {
  const cleanTime = normalizeSyncTime(syncTime);
  const [targetHour, targetMinute] = cleanTime.split(":").map(Number);
  const { hour, minute } = getLocalDateAndTime(now, timezone);
  const nowMinutes = hour * 60 + minute;
  const targetMinutes = targetHour * 60 + targetMinute;
  let diffMinutes = targetMinutes - nowMinutes;
  if (diffMinutes <= 0) {
    diffMinutes += 24 * 60;
  }
  return Math.max(15000, diffMinutes * 60 * 1000);
}

export function formatSyncTimeLabel(syncTime = DEFAULT_SYNC_TIME) {
  const clean = normalizeSyncTime(syncTime);
  const [hStr, mStr] = clean.split(":");
  const h = Number(hStr);
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mStr} ${period}`;
}
