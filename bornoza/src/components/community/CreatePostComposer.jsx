"use client";

import React, { useRef, useState } from "react";
import { Camera, Keyboard, Loader2, Send } from "lucide-react";
import { StatusBanner, StudentAvatar } from "@/components/common/UiPrimitives";
import { WritingAssistantEditor } from "@/components/writing/WritingAssistantEditor";
import { MAX_POST_LENGTH } from "@/lib/communityUtils";
import { HandwritingScannerModal } from "./HandwritingScannerModal";

export function CreatePostComposer({
  displayName,
  photoUrl,
  onSubmitPost,
  submitting = false,
}) {
  const editorRef = useRef(null);
  const [content, setContent] = useState("");
  const [activeMethod, setActiveMethod] = useState("type");
  const [scannerOpen, setScannerOpen] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [analysis, setAnalysis] = useState({ meaningCount: 0, totalCount: 0 });

  const trimmed = content.trim();
  const isOverLimit = content.length > MAX_POST_LENGTH;
  const isPostDisabled = !trimmed || submitting || isOverLimit;

  const handlePublish = async () => {
    if (isPostDisabled) return;
    setFeedback(null);
    try {
      await onSubmitPost(content);
      editorRef.current?.clear();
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
              Practice English writing & get peer + AI feedback
            </p>
          </div>
        </div>
      </div>

      {/* Only Two Writing Methods: Type | Scan Handwriting */}
      <div className="mb-3 grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => {
            setActiveMethod("type");
            editorRef.current?.focus();
          }}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border px-3 py-2 text-xs font-bold transition sm:text-sm ${
            activeMethod === "type"
              ? "border-[#0E6B3B] bg-[#E6F4EC] text-[#0E6B3B] dark:border-emerald-500 dark:bg-[#133A29] dark:text-emerald-300"
              : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          }`}
        >
          <Keyboard className="h-4 w-4 shrink-0" />
          <span>Type</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveMethod("scan");
            setScannerOpen(true);
          }}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border px-3 py-2 text-xs font-bold transition sm:text-sm ${
            activeMethod === "scan"
              ? "border-[#0E6B3B] bg-[#E6F4EC] text-[#0E6B3B] dark:border-emerald-500 dark:bg-[#133A29] dark:text-emerald-300"
              : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          }`}
        >
          <Camera className="h-4 w-4 shrink-0" />
          <span>Scan Handwriting</span>
        </button>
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

      {/* Integrated Writing Assistant Tiptap Editor (Paste & Drop Disabled) */}
      <WritingAssistantEditor
        ref={editorRef}
        onChange={setContent}
        onAnalysisChange={setAnalysis}
        maxChars={MAX_POST_LENGTH}
        allowPaste={false}
        showCopyClear={false}
        showClearOnly={true}
        compact={true}
        headerTitle="Writing Assistant"
        minEditorHeightClass="min-h-[150px]"
        placeholder="Write your daily English paragraph or tap Scan Handwriting...\n(Typing & camera scan only — paste is disabled)"
      />

      {analysis.meaningCount > 0 && (
        <div className="mt-3">
          <StatusBanner
            tone="warning"
            message={`Writing Assistant found ${analysis.meaningCount} incomplete or unclear sentence${analysis.meaningCount > 1 ? "s" : ""}. Tap the highlighted text above to make it meaningful before posting.`}
          />
        </div>
      )}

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

      <HandwritingScannerModal
        open={scannerOpen}
        onClose={() => {
          setScannerOpen(false);
          setActiveMethod("type");
        }}
        onExtractedText={(extractedText) => {
          editorRef.current?.insertOrAppendText(extractedText, { autoCheck: true });
          setActiveMethod("type");
          setFeedback({
            tone: "info",
            message:
              "Handwriting extracted! Review Writing Assistant suggestions below and tap Post when ready.",
          });
        }}
      />
    </section>
  );
}
