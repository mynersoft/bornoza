"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Flag,
  Flame,
  Languages,
  RotateCcw,
  Shield,
  Sparkles,
  Trophy,
  XCircle,
} from "lucide-react";
import { apiRequest } from "@/lib/apiClient";
import { GAMES_ROUTE_BASE } from "@/lib/games/constants";

function formatCorrectAnswer(ans) {
  if (Array.isArray(ans)) {
    return ans
      .map((item) =>
        item && typeof item === "object" && "wrong" in item
          ? `${item.wrong} -> ${item.correction}`
          : String(item)
      )
      .join(" | ");
  }
  if (ans && typeof ans === "object") {
    return JSON.stringify(ans);
  }
  return String(ans ?? "");
}

function MeterBar({ label, score, tone = "emerald" }) {
  const pct = Math.max(0, Math.min(100, Number(score) || 0));
  const barColor =
    tone === "blue"
      ? "bg-blue-600 dark:bg-blue-400"
      : "bg-emerald-600 dark:bg-emerald-400";
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs font-bold">
        <span className="text-slate-600 dark:text-slate-300">{label}</span>
        <span className="text-slate-900 dark:text-white">{pct}%</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
        <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function GameResultView({ result, questions = [], onPlayAgain, onBackToCity }) {
  const [banglaVisibleMap, setBanglaVisibleMap] = useState({});
  const [reportingQid, setReportingQid] = useState(null);
  const [reportReason, setReportReason] = useState("");
  const [reportStatus, setReportStatus] = useState({});

  const feedbackItems = Array.isArray(result?.feedback) ? result.feedback : [];
  const questionMap = new Map((questions || []).map((q) => [String(q.id || q._id), q]));
  const xpBreakdown = result?.xpBreakdown || {};

  const toggleBangla = (qid) => {
    setBanglaVisibleMap((prev) => ({ ...prev, [qid]: !prev[qid] }));
  };

  const submitReport = async (qid) => {
    if (!reportReason.trim() || reportReason.trim().length < 3) return;
    setReportStatus((prev) => ({ ...prev, [qid]: { sending: true, msg: "" } }));
    try {
      await apiRequest("/api/games/report", {
        method: "POST",
        body: { questionId: qid, reason: reportReason.trim() },
      });
      setReportStatus((prev) => ({
        ...prev,
        [qid]: { sending: false, done: true, msg: "Reported for admin review." },
      }));
      setReportingQid(null);
      setReportReason("");
    } catch (err) {
      setReportStatus((prev) => ({
        ...prev,
        [qid]: { sending: false, done: false, msg: err?.message || "Could not submit report." },
      }));
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {/* Hero Summary */}
      <div className="overflow-hidden rounded-[28px] bg-gradient-to-br from-[#064E3B] via-[#0E6B3B] to-[#1D4ED8] p-6 text-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-emerald-100">
              <Sparkles className="h-3.5 w-3.5" />
              Round Complete
            </span>
            <h2 className="mt-2 font-display text-3xl font-extrabold">
              +{Number(result?.score || 0).toLocaleString()} XP
            </h2>
            <p className="mt-1 text-sm text-emerald-100">
              {result?.correctAnswers || 0} of {result?.totalQuestions || 0} correct ({result?.accuracyPercent || 0}% accuracy)
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <div className="rounded-2xl bg-white/15 px-4 py-2.5 backdrop-blur-xs">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-200">
                <Flame className="h-4 w-4" />
                Streak
              </div>
              <p className="mt-0.5 font-display text-xl font-extrabold">
                {result?.streak?.currentStreak ?? result?.stats?.currentStreak ?? 1}d
              </p>
            </div>
            <div className="rounded-2xl bg-white/15 px-4 py-2.5 backdrop-blur-xs">
              <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-200">
                <Shield className="h-4 w-4" />
                Freezes
              </div>
              <p className="mt-0.5 font-display text-xl font-extrabold">
                {result?.stats?.streakFreezes ?? 1}
              </p>
            </div>
            {result?.weeklyLeague && (
              <div className="rounded-2xl bg-white/15 px-4 py-2.5 backdrop-blur-xs">
                <div className="flex items-center gap-1.5 text-xs font-bold text-yellow-200">
                  <Trophy className="h-4 w-4" />
                  {String(result.weeklyLeague.tier || "bronze").toUpperCase()}
                </div>
                <p className="mt-0.5 font-display text-xl font-extrabold">
                  {Number(result.weeklyLeague.weeklyXP || 0).toLocaleString()} XP
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Itemized XP Breakdown */}
        <div className="mt-5 grid grid-cols-2 gap-2 border-t border-white/15 pt-4 text-xs sm:grid-cols-4">
          <div className="rounded-xl bg-white/10 px-3 py-2">
            <span className="text-emerald-100/80">Answer XP</span>
            <p className="font-display text-sm font-extrabold">+{xpBreakdown.answerXP || 0}</p>
          </div>
          <div className="rounded-xl bg-white/10 px-3 py-2">
            <span className="text-emerald-100/80">Round Bonus</span>
            <p className="font-display text-sm font-extrabold">+{xpBreakdown.completedRoundBonus || 0}</p>
          </div>
          <div className="rounded-xl bg-white/10 px-3 py-2">
            <span className="text-emerald-100/80">Perfect / Daily</span>
            <p className="font-display text-sm font-extrabold">
              +{(xpBreakdown.perfectRoundBonus || 0) + (xpBreakdown.dailyChallengeBonus || 0)}
            </p>
          </div>
          <div className="rounded-xl bg-white/10 px-3 py-2">
            <span className="text-emerald-100/80">Hints Used ({result?.hintsUsed || 0})</span>
            <p className="font-display text-sm font-extrabold">
              -{xpBreakdown.hintPenaltyApplied || 0}
            </p>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap gap-3">
        {onPlayAgain && (
          <button
            type="button"
            onClick={onPlayAgain}
            className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#0E6B3B] px-5 py-3 text-sm font-extrabold text-white transition hover:bg-[#0B552F]"
          >
            <RotateCcw className="h-4 w-4" />
            Play Again
          </button>
        )}
        <button
          type="button"
          onClick={onBackToCity}
          className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-800 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-[#131C31] dark:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to {GAMES_ROUTE_BASE === "/bornoza-games" ? "Bornoza City" : "Games"}
        </button>
      </div>

      {/* Per-question Learning Feedback */}
      <section className="space-y-3">
        <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
          Learning Breakdown ({feedbackItems.length})
        </h3>

        {feedbackItems.map((item, idx) => {
          const qObj = questionMap.get(String(item.questionId));
          const showBangla = Boolean(banglaVisibleMap[item.questionId]);
          const wrongReasonEntries = Object.entries(item.wrongReasons || {}).filter(
            ([, reason]) => Boolean(reason)
          );
          const rStatus = reportStatus[item.questionId];

          return (
            <article
              key={`${item.questionId}-${idx}`}
              className={`rounded-3xl border bg-white p-5 shadow-xs dark:bg-[#131C31] ${
                item.isCorrect
                  ? "border-emerald-200 dark:border-emerald-900/50"
                  : "border-rose-200 dark:border-rose-900/50"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  {item.isCorrect ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-extrabold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Correct +{item.xpAwarded} XP
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-1 text-xs font-extrabold text-rose-800 dark:bg-rose-950/70 dark:text-rose-300">
                      <XCircle className="h-3.5 w-3.5" />
                      Needs Review
                    </span>
                  )}
                  {item.isFunnyValid && (
                    <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-extrabold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                      Funny Bonus +{item.funnyBonusXP} XP
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setReportingQid((prev) =>
                      prev === item.questionId ? null : item.questionId
                    )
                  }
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  <Flag className="h-3.5 w-3.5" />
                  Report
                </button>
              </div>

              <p className="mt-3 text-sm font-bold text-slate-900 dark:text-white">
                {idx + 1}. {qObj?.question || item.question || "Question"}
              </p>

              {/* Correct Answer */}
              <div className="mt-3 rounded-2xl bg-slate-50 p-3.5 text-xs dark:bg-slate-900/70">
                <p className="font-bold uppercase tracking-wider text-slate-400">
                  Correct Answer
                </p>
                <p className="mt-1 font-display text-sm font-extrabold text-[#0E6B3B] dark:text-emerald-300">
                  {formatCorrectAnswer(item.correctAnswer)}
                </p>
              </div>

              {/* Awkward Moments Meters */}
              {(item.politenessScore != null || item.naturalnessScore != null) && (
                <div className="mt-3 grid gap-3 rounded-2xl border border-slate-200/80 p-3.5 dark:border-slate-800 sm:grid-cols-2">
                  <MeterBar label="Politeness Meter" score={item.politenessScore} tone="blue" />
                  <MeterBar label="Naturalness Meter" score={item.naturalnessScore} tone="emerald" />
                </div>
              )}

              {/* Story Relay transparent rule checks */}
              {item.ruleChecks && (
                <div className="mt-3 rounded-2xl border border-cyan-200 bg-cyan-50/70 p-3.5 text-xs dark:border-cyan-900/50 dark:bg-cyan-950/30">
                  <p className="font-bold text-cyan-900 dark:text-cyan-200">
                    Rule-Based Checks (No AI)
                  </p>
                  <p className="mt-1 text-slate-700 dark:text-slate-300">
                    Words written: <strong>{item.ruleChecks.wordCount}</strong> • Prompt words used:{" "}
                    <strong>{item.ruleChecks.matchedWords?.length || 0}</strong>
                  </p>
                  {Array.isArray(item.ruleChecks.grammarNotes) &&
                    item.ruleChecks.grammarNotes.length > 0 && (
                      <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-slate-600 dark:text-slate-300">
                        {item.ruleChecks.grammarNotes.map((note, nIdx) => (
                          <li key={nIdx}>{note}</li>
                        ))}
                      </ul>
                    )}
                </div>
              )}

              {/* English Explanation */}
              {item.explanation && (
                <p className="mt-3 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                  {item.explanation}
                </p>
              )}

              {/* Example Sentence */}
              {item.exampleSentence && (
                <p className="mt-2 rounded-xl border-l-4 border-[#0E6B3B] bg-emerald-50/60 px-3 py-2 text-xs font-medium italic text-slate-700 dark:border-emerald-400 dark:bg-emerald-950/30 dark:text-slate-200">
                  Example: &ldquo;{item.exampleSentence}&rdquo;
                </p>
              )}

              {/* Show Bangla Toggle */}
              {item.banglaMeaning && (
                <div className="mt-3">
                  <button
                    type="button"
                    onClick={() => toggleBangla(item.questionId)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-bold text-[#0E6B3B] transition hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                  >
                    {showBangla ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    <Languages className="h-3.5 w-3.5" />
                    {showBangla ? "Hide Bangla" : "Show Bangla"}
                  </button>
                  {showBangla && (
                    <p className="mt-2 rounded-xl bg-amber-50/80 px-3.5 py-2.5 text-sm font-semibold text-slate-800 dark:bg-amber-950/30 dark:text-amber-100">
                      {item.banglaMeaning}
                    </p>
                  )}
                </div>
              )}

              {/* Why Wrong Options Are Wrong */}
              {wrongReasonEntries.length > 0 && (
                <div className="mt-3 space-y-1.5 rounded-2xl border border-slate-200/80 p-3.5 dark:border-slate-800">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Why Other Options Are Wrong
                  </p>
                  {wrongReasonEntries.map(([optKey, reason]) => (
                    <p key={optKey} className="text-xs text-slate-600 dark:text-slate-300">
                      <span className="font-bold text-rose-600 dark:text-rose-400">{optKey}:</span>{" "}
                      {reason}
                    </p>
                  ))}
                </div>
              )}

              {/* Inline Question Report Form */}
              {reportingQid === item.questionId && (
                <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-3 dark:border-amber-900/50 dark:bg-amber-950/30">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Report issue with this question
                  </label>
                  <div className="mt-2 flex gap-2">
                    <input
                      type="text"
                      value={reportReason}
                      onChange={(e) => setReportReason(e.target.value)}
                      placeholder="Describe typo or wrong explanation..."
                      className="h-10 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      disabled={rStatus?.sending}
                      onClick={() => submitReport(item.questionId)}
                      className="rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-50"
                    >
                      Send
                    </button>
                  </div>
                </div>
              )}
              {rStatus?.msg && (
                <p className="mt-2 flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {rStatus.msg}
                </p>
              )}
            </article>
          );
        })}
      </section>
    </div>
  );
}
