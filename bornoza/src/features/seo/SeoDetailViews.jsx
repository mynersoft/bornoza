"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Crown,
  Layers,
  Lightbulb,
  Loader2,
  Lock,
  Pause,
  Pencil,
  Play,
  Volume2,
} from "lucide-react";
import { RichHtmlContent } from "@/components/common/RichHtmlContent";
import { CefrBadge } from "@/components/common/UiPrimitives";
import {
  ClickableWordsText,
  WordLookupModal,
  useWordLookup,
} from "@/components/common/WordLookupModal";
import { useAuth } from "@/components/providers/AuthContext";
import { VocabWordEditModal } from "@/components/vocabulary/VocabWordEditModal";
import { VocabVerbFormsLine } from "@/components/vocabulary/VocabUi";
import { apiRequest } from "@/lib/apiClient";
import {
  buildCourseSeoPath,
  buildLessonSeoPath,
  buildPassageSeoPath,
  buildPatternSeoPath,
  buildWordSeoPath,
} from "@/lib/seoSlugs";
import { speakText, stopSpeaking } from "@/lib/speech";

function getSafeVideoEmbedUrl(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || "").trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    if (host === "youtu.be") {
      const id = parsed.pathname.slice(1).split("/")[0];
      return /^[a-zA-Z0-9_-]{6,20}$/.test(id)
        ? `https://www.youtube-nocookie.com/embed/${id}`
        : null;
    }
    if (host === "youtube.com" || host === "m.youtube.com") {
      if (parsed.pathname.startsWith("/embed/") || parsed.pathname.startsWith("/shorts/")) {
        const prefix = parsed.pathname.startsWith("/embed/") ? "/embed/" : "/shorts/";
        const id = parsed.pathname.slice(prefix.length).split("/")[0];
        return /^[a-zA-Z0-9_-]{6,20}$/.test(id)
          ? `https://www.youtube-nocookie.com/embed/${id}`
          : null;
      }
      const id = parsed.searchParams.get("v") || "";
      return /^[a-zA-Z0-9_-]{6,20}$/.test(id)
        ? `https://www.youtube-nocookie.com/embed/${id}`
        : null;
    }
    if (host === "vimeo.com" || host === "player.vimeo.com") {
      const id = parsed.pathname.replace(/^\/video\//, "/").split("/").filter(Boolean)[0] || "";
      return /^\d{4,15}$/.test(id) ? `https://player.vimeo.com/video/${id}` : null;
    }
    return null;
  } catch {
    return null;
  }
}

export function WordSeoDetailView({ word, prevWord = null, nextWord = null }) {
  const { firebaseUser, isAdmin } = useAuth();
  const [localWord, setLocalWord] = useState(word);
  const [editOpen, setEditOpen] = useState(false);
  const [saveNotice, setSaveNotice] = useState("");
  const {
    lookupWord,
    lookupLoading,
    savingWord,
    saveFeedback,
    handleWordClick,
    closeLookup,
    handleSaveWordToBookmark,
  } = useWordLookup({ uid: firebaseUser?.uid || "anon" });

  useEffect(() => {
    setLocalWord(word);
  }, [word]);

  const activeWord = localWord || word;
  const examples = Array.isArray(activeWord?.examples)
    ? activeWord.examples.filter((ex) => ex?.en || ex?.bn)
    : [];
  const synonyms = Array.isArray(activeWord?.synonyms) ? activeWord.synonyms : [];
  const antonyms = Array.isArray(activeWord?.antonyms) ? activeWord.antonyms : [];

  return (
    <div className="space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Link
            href="/vocabulary"
            prefetch={false}
            className="flex h-11 w-11 items-center justify-center rounded-2xl text-[#111827] transition hover:bg-slate-100 dark:text-[#F0F7F2] dark:hover:bg-[#1E3026]"
            aria-label="Back to Vocabulary"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <h1 className="font-display text-lg font-bold text-[#111827] dark:text-[#F0F7F2]">
              Learn Word
            </h1>
            <p className="text-xs text-[#6B7280] dark:text-[#A7BDB0]">
              {activeWord.level} · {activeWord.partOfSpeech}
              {activeWord.categoryName ? ` · ${activeWord.categoryName}` : ""}
            </p>
          </div>
        </div>
        {isAdmin && activeWord?.id && (
          <button
            type="button"
            onClick={() => {
              setSaveNotice("");
              setEditOpen(true);
            }}
            className="flex h-11 w-11 items-center justify-center rounded-2xl text-[#0E6B3B] transition hover:bg-[#D1FAE5]/70 dark:text-[#52B788] dark:hover:bg-[#163D28]/70"
            aria-label="Edit word"
            title="Edit word (Admin)"
          >
            <Pencil className="h-4.5 w-4.5" />
          </button>
        )}
      </div>

      {saveNotice && (
        <div className="rounded-[14px] border border-[#0E6B3B]/35 bg-[#D1FAE5] px-3.5 py-2 text-xs font-semibold text-[#0E6B3B] dark:border-[#52B788]/35 dark:bg-[#163D28] dark:text-[#A7F3D0]">
          {saveNotice}
        </div>
      )}

      {activeWord.imageUrl && (
        <div className="relative h-[170px] w-full overflow-hidden rounded-[18px]">
          <Image
            src={activeWord.imageUrl}
            alt={activeWord.word}
            fill
            unoptimized
            sizes="(max-width: 640px) 100vw, 560px"
            className="object-cover"
          />
        </div>
      )}

      <div className="rounded-[22px] border border-[#E5E7EB] bg-white p-5 sm:p-6 dark:border-[#263B2E] dark:bg-[#15221A]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-[8px] bg-[#D1FAE5] px-2 py-1 text-xs font-bold text-[#0E6B3B] dark:bg-[#163D28] dark:text-[#52B788]">
              {activeWord.level}
            </span>
            <span className="rounded-[8px] bg-[#FEF3C7] px-2 py-1 text-xs font-medium text-[#D97706] dark:bg-[#3E2B0D] dark:text-[#F3B44B]">
              {activeWord.partOfSpeech}
            </span>
          </div>
          {activeWord.categoryName && (
            <span className="text-xs font-medium text-[#6B7280] dark:text-[#A7BDB0]">
              {activeWord.categoryName}
            </span>
          )}
        </div>

        <div className="mt-3 flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="break-words font-display text-3xl font-bold text-[#111827] sm:text-4xl dark:text-[#F0F7F2]">
              {activeWord.word}
            </h2>
            {activeWord.pronunciation && (
              <p className="mt-0.5 text-base text-[#6B7280] dark:text-[#A7BDB0]">
                {activeWord.pronunciation}
              </p>
            )}
            <VocabVerbFormsLine word={activeWord} />
          </div>
          <button
            type="button"
            onClick={() => speakText(activeWord.word)}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-[#D1FAE5] text-[#0E6B3B] transition hover:brightness-95 dark:bg-[#163D28] dark:text-[#52B788]"
            aria-label="Listen pronunciation"
          >
            <Volume2 className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-3 rounded-[14px] bg-[#D1FAE5]/70 p-4 dark:bg-[#163D28]/75">
          <p className="font-display text-xl font-bold text-[#0E6B3B] sm:text-2xl dark:text-[#52B788]">
            {activeWord.meaning}
          </p>
        </div>
      </div>

      {examples.length > 0 && (
        <div className="rounded-[20px] border border-[#E5E7EB] bg-white p-[18px] dark:border-[#263B2E] dark:bg-[#15221A]">
          <h3 className="font-display text-base font-bold text-[#111827] dark:text-[#F0F7F2]">
            Examples
          </h3>
          <div className="mt-3 space-y-3">
            {examples.map((ex, i) => (
              <div key={i} className="flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  {ex.en && (
                    <p className="text-base font-medium text-[#111827] dark:text-[#F0F7F2]">
                      <ClickableWordsText text={ex.en} onWordClick={handleWordClick} />
                    </p>
                  )}
                  {ex.bn && (
                    <p className="mt-0.5 text-sm text-[#6B7280] dark:text-[#A7BDB0]">{ex.bn}</p>
                  )}
                </div>
                {ex.en && (
                  <button
                    type="button"
                    onClick={() => speakText(ex.en)}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#0E6B3B] transition hover:bg-[#D1FAE5]/60 dark:text-[#52B788] dark:hover:bg-[#163D28]/60"
                    aria-label="Listen example"
                  >
                    <Volume2 className="h-5 w-5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {(synonyms.length > 0 || antonyms.length > 0) && (
        <div className="space-y-2.5 rounded-[20px] border border-[#E5E7EB] bg-white p-[18px] dark:border-[#263B2E] dark:bg-[#15221A]">
          {synonyms.length > 0 && (
            <div>
              <p className="text-sm font-bold text-[#0E6B3B] dark:text-[#52B788]">Synonyms</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {synonyms.map((s) => (
                  <Link
                    key={s}
                    href={buildWordSeoPath({ word: s })}
                    prefetch={false}
                    className="rounded-[10px] bg-[#D1FAE5] px-2.5 py-1 text-sm text-[#111827] transition hover:brightness-95 dark:bg-[#163D28] dark:text-[#F0F7F2]"
                  >
                    {s}
                  </Link>
                ))}
              </div>
            </div>
          )}
          {antonyms.length > 0 && (
            <div>
              <p className="text-sm font-bold text-[#D97706] dark:text-[#F3B44B]">Antonyms</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {antonyms.map((a) => (
                  <Link
                    key={a}
                    href={buildWordSeoPath({ word: a })}
                    prefetch={false}
                    className="rounded-[10px] bg-[#FEF3C7] px-2.5 py-1 text-sm text-[#111827] transition hover:brightness-95 dark:bg-[#3E2B0D] dark:text-[#F0F7F2]"
                  >
                    {a}
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="flex gap-2.5 pt-1">
        {prevWord ? (
          <Link
            href={buildWordSeoPath(prevWord)}
            prefetch={false}
            className="inline-flex h-[52px] flex-1 items-center justify-center gap-1.5 rounded-[14px] border border-[#E5E7EB] bg-white px-3 text-sm font-semibold text-[#111827] transition hover:bg-slate-50 dark:border-[#263B2E] dark:bg-[#15221A] dark:text-[#F0F7F2]"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span className="truncate">{prevWord.word}</span>
          </Link>
        ) : (
          <Link
            href="/vocabulary"
            prefetch={false}
            className="inline-flex h-[52px] flex-1 items-center justify-center gap-1.5 rounded-[14px] border border-[#E5E7EB] bg-white px-3 text-sm font-semibold text-[#111827] transition hover:bg-slate-50 dark:border-[#263B2E] dark:bg-[#15221A] dark:text-[#F0F7F2]"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span>Vocabulary</span>
          </Link>
        )}
        {nextWord ? (
          <Link
            href={buildWordSeoPath(nextWord)}
            prefetch={false}
            className="inline-flex h-[52px] flex-1 items-center justify-center gap-1.5 rounded-[14px] bg-[#0E6B3B] px-3 text-sm font-semibold text-white transition hover:bg-[#0B552F] dark:bg-[#52B788] dark:text-[#072214]"
          >
            <span className="truncate">{nextWord.word}</span>
            <ArrowRight className="h-4 w-4 shrink-0" />
          </Link>
        ) : (
          <Link
            href="/vocabulary"
            prefetch={false}
            className="inline-flex h-[52px] flex-1 items-center justify-center gap-1.5 rounded-[14px] bg-[#0E6B3B] px-3 text-sm font-semibold text-white transition hover:bg-[#0B552F] dark:bg-[#52B788] dark:text-[#072214]"
          >
            <span>All Words</span>
            <ArrowRight className="h-4 w-4 shrink-0" />
          </Link>
        )}
      </div>

      <VocabWordEditModal
        open={editOpen}
        word={activeWord}
        onClose={() => setEditOpen(false)}
        onSaved={(updatedWord) => {
          setLocalWord(updatedWord);
          setSaveNotice(`Updated "${updatedWord.word}".`);
        }}
      />

      <WordLookupModal
        lookupWord={lookupWord}
        lookupLoading={lookupLoading}
        savingWord={savingWord}
        saveFeedback={saveFeedback}
        onClose={closeLookup}
        onSaveToBookmark={handleSaveWordToBookmark}
      />
    </div>
  );
}

export function PassageSeoDetailView({ passage, prevPassage = null, nextPassage = null }) {
  const { firebaseUser } = useAuth();
  const [expandedBanglaIds, setExpandedBanglaIds] = useState({});
  const [activeSentenceIdx, setActiveSentenceIdx] = useState(0);
  const [isPlayingAll, setIsPlayingAll] = useState(false);
  const {
    lookupWord,
    lookupLoading,
    savingWord,
    saveFeedback,
    handleWordClick,
    closeLookup,
    handleSaveWordToBookmark,
  } = useWordLookup({
    uid: firebaseUser?.uid || "anon",
    passageId: passage?.id || passage?._id || null,
    level: passage?.level || null,
  });

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  const sentences = Array.isArray(passage?.sentences) ? passage.sentences : [];
  const vocabList = Array.isArray(passage?.vocabulary) ? passage.vocabulary : [];

  const togglePlayAll = () => {
    if (isPlayingAll) {
      stopSpeaking();
      setIsPlayingAll(false);
      return;
    }
    setIsPlayingAll(true);
    speakText(passage.englishText || sentences.map((s) => s.en).join(" "), {
      onEnd: () => setIsPlayingAll(false),
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/reading"
          prefetch={false}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <ArrowLeft className="h-4 w-4" />
          All Passages
        </Link>
      </div>

      <div className="rounded-3xl bg-gradient-to-br from-[#0F766E] to-[#0D9488] p-6 text-white shadow-lg">
        <div className="flex items-center gap-2">
          <CefrBadge level={passage.level} />
          <span className="text-xs font-bold text-teal-100">
            {passage.categoryName || "Reading"} • ~{passage.estimatedMinutes || 3} min
          </span>
        </div>
        <h1 className="mt-2 font-display text-2xl font-extrabold">{passage.title}</h1>
      </div>

      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-[#131C31]">
          <p className="text-xs font-semibold text-slate-500">
            Listen sentence by sentence and toggle Bangla translations.
          </p>
          <button
            type="button"
            onClick={togglePlayAll}
            className="inline-flex shrink-0 items-center gap-2 rounded-full bg-[#0F766E] px-4 py-2 text-xs font-bold text-white hover:bg-[#0D9488]"
          >
            {isPlayingAll ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            {isPlayingAll ? "Pause Audio" : "Play Passage"}
          </button>
        </div>

        <div className="space-y-3">
          {sentences.map((s, idx) => {
            const sKey = s.sentenceId || String(idx);
            const isCurrent = idx === activeSentenceIdx;
            const isBnOpen = Boolean(expandedBanglaIds[sKey]);
            return (
              <div
                key={sKey}
                className={`rounded-2xl border p-4 transition ${
                  isCurrent
                    ? "border-teal-400 bg-teal-50/70 shadow-xs dark:border-teal-700 dark:bg-teal-950/35"
                    : "border-slate-200 bg-white dark:border-slate-800 dark:bg-[#131C31]"
                }`}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <p className="flex-1 text-base leading-relaxed text-slate-900 dark:text-slate-100">
                    <ClickableWordsText text={s.en} onWordClick={handleWordClick} />
                  </p>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {s.bn && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedBanglaIds((prev) => ({ ...prev, [sKey]: !prev[sKey] }))
                        }
                        aria-pressed={isBnOpen}
                        aria-label={
                          isBnOpen
                            ? `Hide Bangla for sentence ${idx + 1}`
                            : `Show Bangla for sentence ${idx + 1}`
                        }
                        className={`inline-flex h-9 min-w-[38px] items-center justify-center rounded-full border px-2.5 text-xs font-extrabold tracking-wide transition ${
                          isBnOpen
                            ? "border-[#0F766E] bg-[#0F766E] text-white"
                            : "border-teal-200 bg-teal-50/80 text-teal-800 hover:bg-teal-100 dark:border-teal-800/80 dark:bg-teal-950/60 dark:text-teal-200"
                        }`}
                      >
                        BN
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setIsPlayingAll(false);
                        setActiveSentenceIdx(idx);
                        speakText(s.en);
                      }}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-100 text-teal-800 dark:bg-teal-900/60 dark:text-teal-200"
                      aria-label="Play sentence"
                    >
                      <Volume2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                {isBnOpen && s.bn && (
                  <div className="mt-2.5 rounded-xl border border-teal-200/70 bg-teal-50/80 px-3.5 py-2.5 text-sm leading-relaxed text-slate-800 dark:border-teal-800/60 dark:bg-teal-950/45 dark:text-teal-100">
                    {s.bn}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {vocabList.length > 0 && (
          <div className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131C31]">
            <h2 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
              Key Vocabulary
            </h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {vocabList.map((v, i) => (
                <Link
                  key={`${v.word}-${i}`}
                  href={buildWordSeoPath({ word: v.word })}
                  prefetch={false}
                  className="rounded-2xl border border-slate-100 bg-slate-50/80 p-3.5 transition hover:border-teal-300 dark:border-slate-800 dark:bg-slate-900/60"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                      {v.word}
                    </span>
                    <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                      {v.partOfSpeech}
                    </span>
                  </div>
                  {v.meaningBn && (
                    <p className="mt-1 text-xs font-bold text-[#0E6B3B] dark:text-emerald-300">
                      {v.meaningBn}
                    </p>
                  )}
                  {v.example && (
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      {v.example}
                    </p>
                  )}
                </Link>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#131C31] sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            {nextPassage ? (
              <>
                <p className="text-[11px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                  Up Next
                </p>
                <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                  {nextPassage.title}
                </p>
              </>
            ) : prevPassage ? (
              <>
                <p className="text-[11px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                  Previous Passage
                </p>
                <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                  {prevPassage.title}
                </p>
              </>
            ) : (
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Explore more CEFR reading passages.
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            {prevPassage && nextPassage && (
              <Link
                href={buildPassageSeoPath(prevPassage)}
                prefetch={false}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-slate-200 px-4 py-3 text-sm font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                <ArrowLeft className="h-4 w-4" />
                Previous
              </Link>
            )}
            {nextPassage ? (
              <Link
                href={buildPassageSeoPath(nextPassage)}
                prefetch={false}
                className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-[#0F766E] px-5 py-3 text-sm font-extrabold text-white transition hover:bg-[#0D9488]"
              >
                Next Passage
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <Link
                href="/reading"
                prefetch={false}
                className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-2xl border border-slate-200 px-5 py-3 text-sm font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                All Passages
              </Link>
            )}
          </div>
        </div>
      </div>

      <WordLookupModal
        lookupWord={lookupWord}
        lookupLoading={lookupLoading}
        savingWord={savingWord}
        saveFeedback={saveFeedback}
        onClose={closeLookup}
        onSaveToBookmark={handleSaveWordToBookmark}
      />
    </div>
  );
}

export function PatternSeoDetailView({
  pattern: initialPattern,
  position = 1,
  totalPatterns = 1,
  prevPattern = null,
  nextPattern = null,
}) {
  const { firebaseUser, backendUser, isAdmin } = useAuth();
  const hasPremiumAccess = Boolean(isAdmin || backendUser?.hasActiveSubscription);
  const [unlockedPattern, setUnlockedPattern] = useState(null);
  const [unlocking, setUnlocking] = useState(false);
  const {
    lookupWord,
    lookupLoading,
    savingWord,
    saveFeedback,
    handleWordClick,
    closeLookup,
    handleSaveWordToBookmark,
  } = useWordLookup({ uid: firebaseUser?.uid || "anon" });

  useEffect(() => {
    let active = true;
    if (!initialPattern?.locked || !firebaseUser?.uid || !hasPremiumAccess) return undefined;
    setUnlocking(true);
    apiRequest(`/api/v1/patterns/${initialPattern.id}`, { directJson: true })
      .then((res) => {
        if (active && res && !res.locked) {
          setUnlockedPattern({ ...initialPattern, ...res, locked: false });
        }
      })
      .catch(() => {
        // remain locked on error
      })
      .finally(() => {
        if (active) setUnlocking(false);
      });
    return () => {
      active = false;
    };
  }, [initialPattern, firebaseUser?.uid, hasPremiumAccess]);

  const pattern = unlockedPattern || initialPattern;
  const examples = Array.isArray(pattern?.examples) ? pattern.examples : [];
  const patternPath = buildPatternSeoPath(initialPattern);

  return (
    <div className="mx-auto max-w-2xl space-y-5 pb-6">
      <div className="flex items-center gap-2.5">
        <Link
          href="/patterns"
          prefetch={false}
          className="inline-flex h-11 w-11 items-center justify-center rounded-full text-slate-800 transition hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800"
          aria-label="Back to Patterns"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          Pattern Explanation
        </h1>
      </div>

      <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-2xs dark:border-[#23304A] dark:bg-[#131C31] sm:p-7">
        <div className="mx-auto flex h-12 w-12 items-center justify-center text-[#0E6B3B] dark:text-[#34D399]">
          <Lightbulb className="h-11 w-11 fill-current" />
        </div>

        <div className="mt-2.5 flex items-center justify-center gap-2">
          <span className="inline-flex rounded-full bg-[#E0F2FE] px-3 py-1 text-xs font-bold text-[#0369A1] dark:bg-[#132E3B] dark:text-[#38BDF8]">
            Level {pattern.level || "A1"}
          </span>
          {pattern.isPremium && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
              <Crown className="h-3.5 w-3.5" aria-hidden="true" />
              Premium
            </span>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
          <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white sm:text-3xl">
            {pattern.title}
          </h2>
          <button
            type="button"
            onClick={() => speakText(pattern.title)}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#0E6B3B] transition hover:bg-emerald-50 dark:text-[#34D399] dark:hover:bg-emerald-950/40"
            aria-label="Listen to pattern title"
          >
            <Volume2 className="h-6 w-6" />
          </button>
        </div>

        {pattern.meaning && (
          <p className="mt-2 text-lg font-medium text-slate-600 dark:text-slate-300">
            {pattern.meaning}
          </p>
        )}

        {!pattern.locked && pattern.explanation && (
          <p className="mt-4 text-sm leading-relaxed text-slate-800 dark:text-slate-100 sm:text-base">
            {pattern.explanation}
          </p>
        )}
      </div>

      {pattern.locked ? (
        <div className="rounded-3xl border border-amber-200 bg-amber-50/70 p-6 text-center dark:border-amber-900/50 dark:bg-amber-950/25">
          {unlocking ? (
            <div className="flex items-center justify-center gap-2 text-sm font-semibold text-amber-900 dark:text-amber-200">
              <Loader2 className="h-4 w-4 animate-spin" />
              Unlocking premium pattern...
            </div>
          ) : (
            <>
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-200">
                <Lock className="h-6 w-6" aria-hidden="true" />
              </div>
              <h3 className="mt-3 font-display text-lg font-extrabold text-slate-900 dark:text-white">
                Premium Sentence Pattern
              </h3>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                {firebaseUser
                  ? "Upgrade your Bornoza subscription to unlock full Bangla explanations and example sentences."
                  : "Sign in and subscribe to unlock full Bangla explanations and example sentences."}
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                {!firebaseUser ? (
                  <Link
                    href={`/login?next=${encodeURIComponent(patternPath)}`}
                    prefetch={false}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl bg-[#0E6B3B] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#0B552F]"
                  >
                    Sign In to Continue
                  </Link>
                ) : null}
                <Link
                  href={`/subscription?reason=premium&from=${encodeURIComponent(patternPath)}`}
                  prefetch={false}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400"
                >
                  <Crown className="h-4 w-4" aria-hidden="true" />
                  View Subscription Plans
                </Link>
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="space-y-3.5">
          <h3 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
            Example Sentences ({examples.length})
          </h3>

          {examples.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No example sentences have been added for this pattern yet.
            </p>
          ) : (
            <div className="space-y-3.5">
              {examples.map((ex, idx) => (
                <div
                  key={ex.id || idx}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-[#23304A] dark:bg-[#131C31] sm:p-5"
                >
                  <p className="text-xs font-bold text-[#0E6B3B] dark:text-[#34D399]">
                    Example {idx + 1}
                  </p>
                  <div className="mt-2 flex items-center justify-between gap-3">
                    <p className="text-base font-bold text-slate-900 dark:text-white sm:text-lg">
                      <ClickableWordsText text={ex.en} onWordClick={handleWordClick} />
                    </p>
                    <button
                      type="button"
                      onClick={() => speakText(ex.en)}
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#0E6B3B] transition hover:bg-emerald-50 dark:text-[#34D399] dark:hover:bg-emerald-950/40"
                      aria-label="Listen to English sentence"
                    >
                      <Volume2 className="h-5 w-5" />
                    </button>
                  </div>
                  {ex.bn && (
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{ex.bn}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {(prevPattern || nextPattern) && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-[#23304A] dark:bg-[#131C31] sm:p-5">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#0E6B3B] dark:text-[#34D399]">
              {nextPattern
                ? `UP NEXT · PATTERN ${Math.min(position + 1, totalPatterns)} OF ${totalPatterns}`
                : `PATTERN ${position} OF ${totalPatterns}`}
            </p>
            <p className="mt-1 truncate text-base font-semibold text-slate-900 dark:text-white">
              {nextPattern ? nextPattern.title : "You reached the last pattern in this list."}
            </p>
          </div>
          <div className="mt-4 flex items-center gap-3">
            {prevPattern && (
              <Link
                href={buildPatternSeoPath(prevPattern)}
                prefetch={false}
                className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-2xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-800/60"
              >
                <ArrowLeft className="h-4 w-4 shrink-0" />
                <span>Previous</span>
              </Link>
            )}
            {nextPattern ? (
              <Link
                href={buildPatternSeoPath(nextPattern)}
                prefetch={false}
                className="inline-flex min-h-[48px] flex-[1.25] items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-[#0E6B3B] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#0B552F]"
              >
                <span>Next Pattern</span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </Link>
            ) : (
              <Link
                href="/patterns"
                prefetch={false}
                className="inline-flex min-h-[48px] flex-[1.25] items-center justify-center gap-2 whitespace-nowrap rounded-2xl border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-800/60"
              >
                <Layers className="h-4 w-4 shrink-0" />
                <span>All Patterns</span>
              </Link>
            )}
          </div>
        </div>
      )}

      <WordLookupModal
        lookupWord={lookupWord}
        lookupLoading={lookupLoading}
        savingWord={savingWord}
        saveFeedback={saveFeedback}
        onClose={closeLookup}
        onSaveToBookmark={handleSaveWordToBookmark}
      />
    </div>
  );
}

export function LessonSeoDetailView({
  course,
  lesson: initialLesson,
  prevLesson = null,
  nextLesson = null,
  relatedLessons = [],
}) {
  const { firebaseUser } = useAuth();
  const [unlockedLesson, setUnlockedLesson] = useState(null);
  const [unlocking, setUnlocking] = useState(false);

  useEffect(() => {
    let active = true;
    if (!initialLesson?.isLocked || !firebaseUser?.uid || !initialLesson?.id) return undefined;
    if (!/^[a-f0-9]{24}$/i.test(String(initialLesson.id))) return undefined;
    setUnlocking(true);
    apiRequest(`/api/lessons/${initialLesson.id}`)
      .then((res) => {
        const fetched = res?.lesson || res;
        if (active && fetched && !fetched.isLocked && Array.isArray(fetched.content)) {
          setUnlockedLesson({ ...initialLesson, ...fetched, isLocked: false });
        }
      })
      .catch(() => {
        // remain locked if student does not have course/subscription access
      })
      .finally(() => {
        if (active) setUnlocking(false);
      });
    return () => {
      active = false;
    };
  }, [initialLesson, firebaseUser?.uid]);

  const lesson = unlockedLesson || initialLesson;
  const courseHref = buildCourseSeoPath(course);
  const lessonHref = buildLessonSeoPath(course, initialLesson);

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={courseHref}
          prefetch={false}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Syllabus
        </Link>
        <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
          {course.title}
        </span>
      </div>

      <div className="rounded-3xl bg-gradient-to-br from-[#1D4ED8] to-[#0369A1] p-6 text-white shadow-lg">
        <span className="text-xs font-bold uppercase tracking-wider text-blue-100">
          Lesson {lesson.order} • ~{lesson.estimatedDurationMinutes} min
        </span>
        <h1 className="mt-2 font-display text-2xl font-extrabold">{lesson.title}</h1>
        {lesson.subtitle && <p className="mt-1 text-sm text-blue-100">{lesson.subtitle}</p>}
        {lesson.description && (
          <p className="mt-2 text-xs leading-relaxed text-blue-50/90">{lesson.description}</p>
        )}
      </div>

      {lesson.isLocked ? (
        <div className="rounded-3xl border border-amber-200 bg-amber-50/70 p-6 text-center dark:border-amber-900/50 dark:bg-amber-950/25">
          {unlocking ? (
            <div className="flex items-center justify-center gap-2 text-sm font-semibold text-amber-900 dark:text-amber-200">
              <Loader2 className="h-4 w-4 animate-spin" />
              Checking your course access...
            </div>
          ) : (
            <>
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-200">
                <Lock className="h-6 w-6" aria-hidden="true" />
              </div>
              <h2 className="mt-3 font-display text-lg font-extrabold text-slate-900 dark:text-white">
                Enrolled Students Only
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                {firebaseUser
                  ? "Enroll in this course or activate a Bornoza subscription to access the full lesson."
                  : "Sign in to access this lesson if you are enrolled, or explore our subscription plans."}
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                {!firebaseUser && (
                  <Link
                    href={`/login?next=${encodeURIComponent(lessonHref)}`}
                    prefetch={false}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-2xl bg-[#1D4ED8] px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-800"
                  >
                    Sign In
                  </Link>
                )}
                <Link
                  href={courseHref}
                  prefetch={false}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-2xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-bold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  View Course
                </Link>
                <Link
                  href={`/subscription?reason=premium&from=${encodeURIComponent(lessonHref)}`}
                  prefetch={false}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400"
                >
                  <Crown className="h-4 w-4" aria-hidden="true" />
                  Plans
                </Link>
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {(lesson.content || []).map((block) => {
            const videoEmbedUrl =
              block.type === "video" && block.url ? getSafeVideoEmbedUrl(block.url) : null;
            return (
              <div
                key={block.id}
                className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131C31]"
              >
                {block.title && (
                  <h2 className="mb-2 font-display text-base font-extrabold text-slate-900 dark:text-white">
                    {block.title}
                  </h2>
                )}
                {block.type === "video" && block.url && (
                  <div>
                    {videoEmbedUrl ? (
                      <iframe
                        src={videoEmbedUrl}
                        title={block.title || "Lesson video"}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        className="aspect-video w-full overflow-hidden rounded-2xl border border-slate-200 bg-black dark:border-slate-700"
                      />
                    ) : (
                      <video
                        src={block.url}
                        controls
                        className="w-full overflow-hidden rounded-2xl bg-black"
                      />
                    )}
                  </div>
                )}
                {block.type === "audio" && block.url && (
                  <div className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3 dark:bg-slate-900">
                    <Volume2 className="h-5 w-5 text-blue-600" />
                    <audio src={block.url} controls className="w-full" />
                  </div>
                )}
                {block.type === "image" && block.url && (
                  <div className="relative h-72 w-full overflow-hidden rounded-2xl sm:h-96">
                    <Image
                      src={block.url}
                      alt={block.alt || block.title || "Lesson visual"}
                      fill
                      unoptimized
                      sizes="(max-width: 768px) 100vw, 800px"
                      className="object-contain"
                    />
                  </div>
                )}
                {block.text && <RichHtmlContent content={block.text} className="mt-2" />}
                {block.description && (
                  <p className="mt-2.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {block.description}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="flex justify-between gap-3 pt-2">
        {prevLesson ? (
          <Link
            href={buildLessonSeoPath(course, prevLesson)}
            prefetch={false}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 py-3 text-xs font-bold text-slate-800 dark:border-slate-700 dark:bg-[#131C31] dark:text-slate-100"
          >
            ← Previous Lesson
          </Link>
        ) : (
          <span />
        )}
        {nextLesson ? (
          <Link
            href={buildLessonSeoPath(course, nextLesson)}
            prefetch={false}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-[#1D4ED8] px-5 py-3 text-xs font-bold text-white hover:bg-blue-800"
          >
            Next Lesson →
          </Link>
        ) : (
          <Link
            href={courseHref}
            prefetch={false}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-[#1D4ED8] px-5 py-3 text-xs font-bold text-white hover:bg-blue-800"
          >
            All Lessons
          </Link>
        )}
      </div>

      {Array.isArray(relatedLessons) && relatedLessons.length > 0 && (
        <section className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131C31]">
          <h2 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
            Related Lessons in {course.title}
          </h2>
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
            {relatedLessons.map((rel) => (
              <Link
                key={rel.id}
                href={buildLessonSeoPath(course, rel)}
                prefetch={false}
                className="flex items-center justify-between gap-2 rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5 text-xs font-bold text-slate-800 transition hover:border-blue-300 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-100"
              >
                <span className="truncate">{rel.title}</span>
                <span className="shrink-0 text-[11px] font-semibold text-slate-500">
                  {rel.estimatedDurationMinutes} min
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
