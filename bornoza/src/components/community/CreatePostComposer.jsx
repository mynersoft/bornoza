"use client";

import React, { useState } from "react";
import { Loader2, Send, Trash2 } from "lucide-react";
import { StatusBanner, StudentAvatar } from "@/components/common/UiPrimitives";
import { MAX_POST_LENGTH } from "@/lib/communityUtils";

export function CreatePostComposer({
  displayName,
  photoUrl,
  onSubmitPost,
  submitting = false,
}) {
  const [content, setContent] = useState("");
  const [feedback, setFeedback] = useState(null);

  const trimmed = content.trim();
  const wordCount = trimmed ? trimmed.split(/\s+/).length : 0;
  const isOverLimit = content.length > MAX_POST_LENGTH;
  const isPostDisabled = !trimmed || submitting || isOverLimit;

  const handlePublish = async () => {
    if (isPostDisabled) return;
    setFeedback(null);
    try {
      await onSubmitPost(content);
      setContent("");
      setFeedback({
        tone: "success",
        message: "Your English practice post has been published!",
      });
    } catch (err) {
      setFeedback({
        tone: "error",
        message: err instanceof Error ? err.message : "Could not publish post. Please try again.",
      });
    }
  };

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-[#131C31]">
      {/* Composer Author Header */}
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <StudentAvatar name={displayName} photoUrl={photoUrl} size="md" />
          <div className="min-w-0">
            <p className="truncate font-display text-sm font-extrabold text-slate-900 dark:text-white">
              {displayName}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Practice English writing &amp; share with fellow learners
            </p>
          </div>
        </div>
        <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-[#0E6B3B] dark:bg-emerald-950/50 dark:text-emerald-300">
          Type Only · XP
        </span>
      </div>

      {feedback && (
        <div className="mb-3">
          <StatusBanner
            tone={feedback.tone}
            message={feedback.message}
            onDismiss={() => setFeedback(null)}
          />
        </div>
      )}

      {/* Direct-Typing English Post Textarea (Paste & Drop Disabled) */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 transition focus-within:border-[#0E6B3B] focus-within:bg-white dark:border-slate-700 dark:bg-slate-900/60 dark:focus-within:border-emerald-500 dark:focus-within:bg-slate-900">
        <textarea
          value={content}
          onChange={(e) => {
            setContent(e.target.value.slice(0, MAX_POST_LENGTH));
            if (feedback?.tone === "warning") setFeedback(null);
          }}
          onPaste={(e) => {
            e.preventDefault();
            setFeedback({
              tone: "warning",
              message: "Paste is disabled in Community — type in English to practice writing!",
            });
          }}
          onDrop={(e) => e.preventDefault()}
          maxLength={MAX_POST_LENGTH}
          rows={5}
          aria-label="Write your English community post"
          placeholder={"Write your daily English paragraph...\n(Direct typing only — paste is disabled)"}
          className="min-h-[140px] w-full resize-y bg-transparent text-sm leading-relaxed text-slate-800 outline-none placeholder:text-slate-400 sm:text-[15px] dark:text-slate-100 dark:placeholder:text-slate-500"
        />

        <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-200/80 pt-2 text-[11px] font-medium text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <span>
            {wordCount} {wordCount === 1 ? "word" : "words"} · {content.length} / {MAX_POST_LENGTH}
          </span>
          <div className="flex items-center gap-3">
            <span>Paste disabled</span>
            {content.length > 0 && (
              <button
                type="button"
                onClick={() => setContent("")}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-bold text-slate-600 transition hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <Trash2 className="h-3 w-3" />
                Clear
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Publish Action */}
      <div className="mt-4 flex items-center justify-end">
        <button
          type="button"
          disabled={isPostDisabled}
          onClick={handlePublish}
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0E6B3B] px-6 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#0B552F] disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Posting...
            </>
          ) : (
            <>
              <Send className="h-4 w-4" />
              Post
            </>
          )}
        </button>
      </div>
    </section>
  );
}
