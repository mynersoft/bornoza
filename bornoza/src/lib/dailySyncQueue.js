"use client";

import { DEFAULT_SYNC_SETTINGS, normalizeSyncSettings } from "./dailySyncUtils.js";

const QUEUE_KEY_PREFIX = "bornoza_daily_sync_queue_v1:";
const SETTINGS_KEY_PREFIX = "bornoza_sync_settings_v1:";
const SCHEDULE_META_PREFIX = "bornoza_sync_meta_v1:";
const LOCAL_KNOWN_WORDS_KEY_PREFIX = "bornoza_local_known_words_v1:";
export const DAILY_SYNC_EVENT = "bornoza-daily-sync-updated";

function emptyQueue() {
  return {
    vocabLearns: [],
    vocabReviews: [],
    vocabFavorites: [],
    patternProgress: [],
  };
}

function safeUid(uid) {
  return String(uid || "").trim();
}

function emitSyncChange(uid) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(DAILY_SYNC_EVENT, { detail: { uid } }));
}

function readJsonStorage(key, fallback) {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function writeJsonStorage(key, value) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

export function readLocalKnownWordIds(uid) {
  const id = safeUid(uid);
  if (!id || typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(`${LOCAL_KNOWN_WORDS_KEY_PREFIX}${id}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map((v) => String(v || "").trim()).filter(Boolean) : [];
  } catch {
    return [];
  }
}

export function markLocalKnownWord(uid, vocabularyId) {
  const id = safeUid(uid);
  const wordId = String(vocabularyId || "").trim();
  if (!id || !wordId) return [];
  const current = readLocalKnownWordIds(id);
  if (current.includes(wordId)) return current;
  const next = [...current, wordId];
  writeJsonStorage(`${LOCAL_KNOWN_WORDS_KEY_PREFIX}${id}`, next);
  return next;
}

export function purgeKnownWordsFromSyncQueue(uid) {
  const id = safeUid(uid);
  if (!id || typeof window === "undefined") return;
  const raw = readJsonStorage(`${QUEUE_KEY_PREFIX}${id}`, null);
  if (!raw || !Array.isArray(raw.vocabLearns)) return;
  const legacyKnown = raw.vocabLearns.filter((item) => item?.knowsWord !== false);
  if (legacyKnown.length === 0) return;
  for (const item of legacyKnown) {
    if (item?.vocabularyId) markLocalKnownWord(id, item.vocabularyId);
  }
  const cleaned = {
    vocabLearns: raw.vocabLearns.filter((item) => item?.knowsWord === false),
    vocabReviews: Array.isArray(raw.vocabReviews) ? raw.vocabReviews : [],
    vocabFavorites: Array.isArray(raw.vocabFavorites) ? raw.vocabFavorites : [],
    patternProgress: Array.isArray(raw.patternProgress) ? raw.patternProgress : [],
  };
  writeJsonStorage(`${QUEUE_KEY_PREFIX}${id}`, cleaned);
  emitSyncChange(id);
}

export function readSyncQueue(uid) {
  const id = safeUid(uid);
  if (!id) return emptyQueue();
  const raw = readJsonStorage(`${QUEUE_KEY_PREFIX}${id}`, emptyQueue());
  return {
    vocabLearns: Array.isArray(raw.vocabLearns)
      ? raw.vocabLearns.filter((item) => item?.knowsWord === false)
      : [],
    vocabReviews: Array.isArray(raw.vocabReviews) ? raw.vocabReviews : [],
    vocabFavorites: Array.isArray(raw.vocabFavorites) ? raw.vocabFavorites : [],
    patternProgress: Array.isArray(raw.patternProgress) ? raw.patternProgress : [],
  };
}

export function writeSyncQueue(uid, queue) {
  const id = safeUid(uid);
  if (!id) return;
  writeJsonStorage(`${QUEUE_KEY_PREFIX}${id}`, queue);
  emitSyncChange(id);
}

export function getSyncQueueCount(queueOrUid) {
  const q = typeof queueOrUid === "string" ? readSyncQueue(queueOrUid) : queueOrUid || emptyQueue();
  const reviewLearnsCount = (q.vocabLearns || []).filter((item) => item?.knowsWord === false).length;
  return (
    reviewLearnsCount +
    (q.vocabReviews?.length || 0) +
    (q.vocabFavorites?.length || 0) +
    (q.patternProgress?.length || 0)
  );
}

export function queueVocabLearn(uid, vocabularyId, knowsWord = true) {
  const id = safeUid(uid);
  const wordId = String(vocabularyId || "").trim();
  if (!id || !wordId) return emptyQueue();
  if (knowsWord !== false) {
    // Known words are kept locally only and never queued for database storage.
    markLocalKnownWord(id, wordId);
    return readSyncQueue(id);
  }
  const q = readSyncQueue(id);
  const next = {
    ...q,
    vocabLearns: [
      ...q.vocabLearns.filter((item) => String(item.vocabularyId) !== wordId),
      {
        vocabularyId: wordId,
        knowsWord: false,
        queuedAt: new Date().toISOString(),
      },
    ],
  };
  writeSyncQueue(id, next);
  return next;
}

export function queueVocabReview(uid, vocabularyId, quality) {
  const id = safeUid(uid);
  const wordId = String(vocabularyId || "").trim();
  if (!id || !wordId) return emptyQueue();
  const q = readSyncQueue(id);
  const next = {
    ...q,
    vocabReviews: [
      ...q.vocabReviews.filter((item) => String(item.vocabularyId) !== wordId),
      {
        vocabularyId: wordId,
        quality: Number(quality),
        queuedAt: new Date().toISOString(),
      },
    ],
  };
  writeSyncQueue(id, next);
  return next;
}

export function queueVocabFavorite(uid, vocabularyId, isFavorite) {
  const id = safeUid(uid);
  const wordId = String(vocabularyId || "").trim();
  if (!id || !wordId) return emptyQueue();
  const q = readSyncQueue(id);
  const next = {
    ...q,
    vocabFavorites: [
      ...q.vocabFavorites.filter((item) => String(item.vocabularyId) !== wordId),
      {
        vocabularyId: wordId,
        isFavorite: Boolean(isFavorite),
        queuedAt: new Date().toISOString(),
      },
    ],
  };
  writeSyncQueue(id, next);
  return next;
}

export function queuePatternProgress(uid, patternId, completed = true) {
  const id = safeUid(uid);
  const pid = String(patternId || "").trim();
  if (!id || !pid) return emptyQueue();
  const q = readSyncQueue(id);
  const next = {
    ...q,
    patternProgress: [
      ...q.patternProgress.filter((item) => String(item.patternId) !== pid),
      {
        patternId: pid,
        completed: Boolean(completed),
        queuedAt: new Date().toISOString(),
      },
    ],
  };
  writeSyncQueue(id, next);
  return next;
}

export function removeSyncedItemsFromQueue(uid, snapshot) {
  const id = safeUid(uid);
  if (!id || !snapshot) return;
  const current = readSyncQueue(id);

  const syncedLearnMap = new Map(
    (snapshot.vocabLearns || []).map((i) => [String(i.vocabularyId), i.queuedAt])
  );
  const syncedReviewMap = new Map(
    (snapshot.vocabReviews || []).map((i) => [String(i.vocabularyId), i.queuedAt])
  );
  const syncedFavMap = new Map(
    (snapshot.vocabFavorites || []).map((i) => [String(i.vocabularyId), i.queuedAt])
  );
  const syncedPatternMap = new Map(
    (snapshot.patternProgress || []).map((i) => [String(i.patternId), i.queuedAt])
  );

  const next = {
    vocabLearns: current.vocabLearns.filter(
      (i) => syncedLearnMap.get(String(i.vocabularyId)) !== i.queuedAt
    ),
    vocabReviews: current.vocabReviews.filter(
      (i) => syncedReviewMap.get(String(i.vocabularyId)) !== i.queuedAt
    ),
    vocabFavorites: current.vocabFavorites.filter(
      (i) => syncedFavMap.get(String(i.vocabularyId)) !== i.queuedAt
    ),
    patternProgress: current.patternProgress.filter(
      (i) => syncedPatternMap.get(String(i.patternId)) !== i.queuedAt
    ),
  };

  writeSyncQueue(id, next);
}

export function readLocalSyncSettings(uid) {
  const id = safeUid(uid);
  if (!id) return { ...DEFAULT_SYNC_SETTINGS };
  const raw = readJsonStorage(`${SETTINGS_KEY_PREFIX}${id}`, null);
  return raw ? normalizeSyncSettings(raw) : { ...DEFAULT_SYNC_SETTINGS };
}

export function writeLocalSyncSettings(uid, settings) {
  const id = safeUid(uid);
  if (!id) return { ...DEFAULT_SYNC_SETTINGS };
  const normalized = normalizeSyncSettings(settings);
  writeJsonStorage(`${SETTINGS_KEY_PREFIX}${id}`, normalized);
  emitSyncChange(id);
  return normalized;
}

export function readSyncMeta(uid) {
  const id = safeUid(uid);
  if (!id) return { lastScheduledSyncDate: "", lastSyncedAt: null };
  return readJsonStorage(`${SCHEDULE_META_PREFIX}${id}`, {
    lastScheduledSyncDate: "",
    lastSyncedAt: null,
  });
}

export function writeSyncMeta(uid, meta) {
  const id = safeUid(uid);
  if (!id) return;
  const current = readSyncMeta(id);
  writeJsonStorage(`${SCHEDULE_META_PREFIX}${id}`, { ...current, ...meta });
  emitSyncChange(id);
}

export function isLocalOrProgressKnownWord(word) {
  if (!word) return false;
  const status = String(word.progress?.status || word.status || "").toLowerCase();
  return status === "mastered" || Boolean(word.progress?.learnedAt);
}

export function sortKnownWordsLast(words = []) {
  if (!Array.isArray(words) || words.length <= 1) return words;
  const unknown = [];
  const known = [];
  for (const w of words) {
    if (isLocalOrProgressKnownWord(w)) known.push(w);
    else unknown.push(w);
  }
  return [...unknown, ...known];
}

export function applyPendingVocabCacheToWords(uid, words = []) {
  const id = safeUid(uid);
  if (!Array.isArray(words) || words.length === 0) return words;
  if (!id) return sortKnownWordsLast(words);
  const q = readSyncQueue(id);
  const localKnownIds = new Set(readLocalKnownWordIds(id));
  if (localKnownIds.size === 0 && q.vocabLearns.length === 0 && q.vocabFavorites.length === 0) {
    return sortKnownWordsLast(words);
  }

  const learnMap = new Map(q.vocabLearns.map((i) => [String(i.vocabularyId), i]));
  const favMap = new Map(q.vocabFavorites.map((i) => [String(i.vocabularyId), i]));

  const patched = words.map((w) => {
    const wid = String(w.id || "");
    const pendingLearn = learnMap.get(wid);
    const pendingFav = favMap.get(wid);
    const isLocalKnown = localKnownIds.has(wid);
    if (!pendingLearn && !pendingFav && !isLocalKnown) return w;

    const nextFav = pendingFav
      ? Boolean(pendingFav.isFavorite)
      : w.progress?.isFavorite ?? Boolean(w.isFavorite);

    return {
      ...w,
      status: isLocalKnown ? "mastered" : pendingLearn ? "learning" : w.status,
      isFavorite: nextFav,
      progress: {
        ...(w.progress || {}),
        status: isLocalKnown
          ? "mastered"
          : pendingLearn
          ? "learning"
          : w.progress?.status || "new",
        isFavorite: nextFav,
        learnedAt: isLocalKnown
          ? w.progress?.learnedAt || "local"
          : pendingLearn
          ? pendingLearn.queuedAt
          : w.progress?.learnedAt || null,
      },
    };
  });

  return sortKnownWordsLast(patched);
}

export function applyPendingVocabCacheToDaily(uid, dailyData) {
  if (!dailyData || !uid) return dailyData;
  const patchedWords = applyPendingVocabCacheToWords(uid, dailyData.words || []);
  const q = readSyncQueue(uid);
  const localKnownIds = new Set(readLocalKnownWordIds(uid));
  const existingLearnedIds = new Set(
    (dailyData.words || [])
      .filter((w) => Boolean(w.progress?.learnedAt) || w.status === "learning" || w.status === "mastered")
      .map((w) => String(w.id))
  );
  let extraDone = 0;
  for (const word of patchedWords) {
    const wid = String(word.id);
    if (!existingLearnedIds.has(wid) && localKnownIds.has(wid)) {
      extraDone += 1;
    }
  }
  for (const item of q.vocabLearns) {
    const wid = String(item.vocabularyId);
    if (!existingLearnedIds.has(wid) && !localKnownIds.has(wid)) {
      extraDone += 1;
    }
  }
  const cap = Number(dailyData.dailyGoal || patchedWords.length || 5);
  const newWordsDone = Math.min(cap, Number(dailyData.newWordsDone || 0) + extraDone);

  return {
    ...dailyData,
    words: patchedWords,
    newWordsDone,
    isGoalCompleted: Boolean(dailyData.isGoalCompleted || newWordsDone >= cap),
  };
}
