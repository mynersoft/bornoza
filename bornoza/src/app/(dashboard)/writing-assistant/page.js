"use client";

import { useState, useRef, useMemo } from "react";
import {
  SpellCheck,
  Check,
  X,
  Copy,
  Trash2,
  RotateCcw,
  Sparkles,
  AlertCircle,
  CheckCircle2,
  BookOpen,
  Loader2,
  ChevronDown,
  Languages,
  ArrowRight,
} from "lucide-react";

const API_URL = "https://api.languagetool.org/v2/check";

const explainInBangla = (match) => {
  const rule = match.rule?.id || "";
  const category = match.rule?.category?.name || "";
  const issue = match.rule?.issueType || "";

  if (issue === "misspelling" || rule.includes("MORFOLOGIK")) {
    return "শব্দটির বানান সম্ভবত ভুল হয়েছে। সঠিক বানানটি ব্যবহার করো।";
  }

  if (/grammar/i.test(category)) {
    return "বাক্যের Grammar-এ ভুল রয়েছে। Subject, Verb এবং Sentence Structure পরীক্ষা করো।";
  }

  if (/punctuation/i.test(category)) {
    return "বাক্যের punctuation ঠিক নেই। Comma, full stop অথবা অন্য punctuation ঠিক করো।";
  }

  if (/typography/i.test(category)) {
    return "লেখার formatting অথবা punctuation সংশোধন প্রয়োজন।";
  }

  if (rule.includes("AGREEMENT")) {
    return "Subject ও Verb-এর মধ্যে মিল নেই।";
  }

  return "এই অংশে একটি সম্ভাব্য ভাষাগত ভুল পাওয়া গেছে। সঠিক suggestion দেখে সংশোধন করো।";
};

export default function WritingAssistantPage() {
  const [text, setText] = useState("");
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(false);
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState("");
  const [language, setLanguage] = useState("en-US");
  const [activeMatch, setActiveMatch] = useState(null);
  const [copied, setCopied] = useState(false);

  const editorRef = useRef(null);
  const overlayRef = useRef(null);

  const wordCount = text.trim()
    ? text.trim().split(/\s+/).length
    : 0;

  const spellingErrors = matches.filter(
    (m) => m.rule?.issueType === "misspelling"
  );

  const grammarErrors = matches.filter(
    (m) => m.rule?.issueType !== "misspelling"
  );

  // Highlight errors inside the editor
  const highlightedText = useMemo(() => {
    if (!matches.length || !text) return text;

    const sorted = [...matches].sort(
      (a, b) => a.offset - b.offset
    );

    const result = [];
    let position = 0;

    sorted.forEach((match, index) => {
      const start = match.offset;
      const end = start + match.length;

      if (start < position || start >= text.length) return;

      result.push(text.slice(position, start));

      const isSpelling =
        match.rule?.issueType === "misspelling";

      result.push(
        <span
          key={index}
          className={
            isSpelling
              ? "underline decoration-wavy decoration-red-500 decoration-2 underline-offset-4 bg-red-500/10"
              : "underline decoration-wavy decoration-orange-500 decoration-2 underline-offset-4 bg-orange-500/10"
          }
        >
          {text.slice(start, end)}
        </span>
      );

      position = end;
    });

    result.push(text.slice(position));
    return result;
  }, [text, matches]);

  // Check spelling and grammar
  const checkWriting = async () => {
    if (!text.trim()) {
      setError("Please enter some English text first.");
      return;
    }

    if (text.length > 20000) {
      setError("Maximum text length is 20,000 characters.");
      return;
    }

    setLoading(true);
    setError("");
    setMatches([]);
    setChecked(false);
    setActiveMatch(null);

    try {
      const body = new URLSearchParams();
      body.append("text", text);
      body.append("language", language);
      body.append("level", "default");

      const response = await fetch(API_URL, {
        method: "POST",
        headers: {
          "Content-Type":
            "application/x-www-form-urlencoded",
        },
        body: body.toString(),
      });

      if (!response.ok) {
        throw new Error(
          response.status === 429
            ? "Free API limit reached. Please try again later."
            : "Unable to check your writing. Please try again."
        );
      }

      const data = await response.json();

      setMatches(data.matches || []);
      setChecked(true);
    } catch (err) {
      setError(
        err.message ||
          "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  // Apply one correction
  const applyCorrection = (match, replacement) => {
    if (!replacement) return;

    const start = match.offset;
    const end = start + match.length;

    const updated =
      text.slice(0, start) +
      replacement +
      text.slice(end);

    setText(updated);
    setMatches([]);
    setChecked(false);
    setActiveMatch(null);
  };

  // Apply all first suggestions
  const applyAll = () => {
    if (!matches.length) return;

    let updated = text;

    const corrections = [...matches]
      .filter((m) => m.replacements?.length)
      .sort((a, b) => b.offset - a.offset);

    corrections.forEach((match) => {
      const replacement = match.replacements[0].value;

      updated =
        updated.slice(0, match.offset) +
        replacement +
        updated.slice(match.offset + match.length);
    });

    setText(updated);
    setMatches([]);
    setChecked(false);
    setActiveMatch(null);
  };

  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Unable to copy text.");
    }
  };

  const clearText = () => {
    setText("");
    setMatches([]);
    setChecked(false);
    setError("");
    setActiveMatch(null);
  };

  const resetCheck = () => {
    setMatches([]);
    setChecked(false);
    setActiveMatch(null);
    setError("");
  };

  const syncScroll = () => {
    if (editorRef.current && overlayRef.current) {
      overlayRef.current.scrollTop =
        editorRef.current.scrollTop;
      overlayRef.current.scrollLeft =
        editorRef.current.scrollLeft;
    }
  };

  const getMatchType = (match) =>
    match.rule?.issueType === "misspelling"
      ? "Spelling"
      : "Grammar";

  return (
    <main className="min-h-screen bg-slate-50 dark:bg-[#0b1120] text-slate-900 dark:text-slate-100">

      <div className="max-w-5xl mx-auto px-4 py-8 md:py-12">

        {/* Header */}
        <header className="mb-8">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-12 h-12 rounded-2xl bg-indigo-600 flex items-center justify-center text-white">
              <SpellCheck size={27} />
            </div>

            <div>
              <h1 className="text-2xl md:text-3xl font-bold tracking-tight">
                Writing Assistant
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Write better English with Bornoza
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 mt-4">
            {["Spell Check", "Grammar Check", "Punctuation"].map(
              (item) => (
                <span
                  key={item}
                  className="text-xs px-3 py-1.5 rounded-full bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300"
                >
                  <Check size={12} className="inline mr-1" />
                  {item}
                </span>
              )
            )}
          </div>
        </header>

        {/* Editor Card */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-sm overflow-hidden">

          <div className="flex items-center justify-between flex-wrap gap-3 p-4 border-b border-slate-200 dark:border-slate-800">

            <div className="flex items-center gap-2 font-semibold text-sm">
              <BookOpen size={17} />
              Your Writing
            </div>

            <div className="flex items-center gap-2">
              <Languages size={16} className="text-slate-400" />

              <select
                value={language}
                onChange={(e) => {
                  setLanguage(e.target.value);
                  resetCheck();
                }}
                className="bg-transparent text-sm outline-none cursor-pointer"
              >
                <option value="en-US">English (US)</option>
                <option value="en-GB">English (UK)</option>
              </select>
            </div>
          </div>

          {/* Text Editor */}
          <div className="relative min-h-[260px]">

            <pre
              ref={overlayRef}
              aria-hidden="true"
              className="absolute inset-0 p-5 md:p-6 m-0 overflow-hidden whitespace-pre-wrap break-words font-sans text-[15px] leading-7 pointer-events-none text-slate-800 dark:text-slate-100"
            >
              {highlightedText}
              {"\n"}
            </pre>

            <textarea
              ref={editorRef}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                if (checked) resetCheck();
              }}
              onScroll={syncScroll}
              placeholder="Start typing or paste your English text here...

Example:
I am a student. I learning English everyday."
              spellCheck={false}
              className="relative w-full min-h-[260px] p-5 md:p-6 resize-y bg-transparent text-transparent caret-indigo-500 font-sans text-[15px] leading-7 outline-none placeholder:text-slate-400 selection:bg-indigo-500/20 break-words"
            />

          </div>

          {/* Editor Footer */}
          <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap justify-between items-center gap-3">

            <div className="flex gap-4 text-xs text-slate-500">
              <span>{wordCount} words</span>
              <span>{text.length} characters</span>
            </div>

            <div className="flex gap-2">
              <button
                onClick={copyText}
                disabled={!text}
                className="px-3 py-2 rounded-lg text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 flex items-center gap-1.5"
              >
                {copied ? <Check size={14} /> : <Copy size={14} />}
                {copied ? "Copied" : "Copy"}
              </button>

              <button
                onClick={clearText}
                className="px-3 py-2 rounded-lg text-xs font-medium hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10 flex items-center gap-1.5"
              >
                <Trash2 size={14} />
                Clear
              </button>
            </div>
          </div>

          {/* Check Button */}
          <div className="p-4 bg-slate-50 dark:bg-slate-900/50">

            <button
              onClick={checkWriting}
              disabled={loading || !text.trim()}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold py-3.5 transition-colors"
            >
              {loading ? (
                <>
                  <Loader2 size={19} className="animate-spin" />
                  Checking your writing...
                </>
              ) : (
                <>
                  <Sparkles size={19} />
                  Check My Writing
                </>
              )}
            </button>

            <p className="text-center text-[11px] text-slate-500 mt-2">
              Powered by LanguageTool
            </p>
          </div>
        </section>

        {/* Error */}
        {error && (
          <div className="mt-4 p-4 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 text-red-700 dark:text-red-300 flex items-start gap-2 text-sm">
            <AlertCircle size={18} className="shrink-0" />
            {error}
          </div>
        )}

        {/* Results */}
        {checked && (
          <section className="mt-6 space-y-4">

            {/* Summary */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5">

              <div className="flex items-center justify-between flex-wrap gap-3 mb-5">
                <div>
                  <h2 className="font-bold text-lg">
                    Writing Report
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Here are your writing suggestions.
                  </p>
                </div>

                <button
                  onClick={resetCheck}
                  className="text-xs flex items-center gap-1.5 text-slate-500 hover:text-indigo-600"
                >
                  <RotateCcw size={14} />
                  Reset
                </button>
              </div>

              <div className="grid grid-cols-3 gap-3">

                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 text-center">
                  <div className="text-2xl font-bold">
                    {matches.length}
                  </div>
                  <div className="text-xs text-slate-500">
                    Total issues
                  </div>
                </div>

                <div className="rounded-xl bg-red-50 dark:bg-red-500/10 p-3 text-center">
                  <div className="text-2xl font-bold text-red-600">
                    {spellingErrors.length}
                  </div>
                  <div className="text-xs text-slate-500">
                    Spelling
                  </div>
                </div>

                <div className="rounded-xl bg-orange-50 dark:bg-orange-500/10 p-3 text-center">
                  <div className="text-2xl font-bold text-orange-600">
                    {grammarErrors.length}
                  </div>
                  <div className="text-xs text-slate-500">
                    Grammar
                  </div>
                </div>

              </div>

              {matches.length > 0 ? (
                <button
                  onClick={applyAll}
                  disabled={!matches.some(
                    (m) => m.replacements?.length
                  )}
                  className="w-full mt-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white py-3 font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-40"
                >
                  <CheckCircle2 size={17} />
                  Apply All Corrections
                </button>
              ) : (
                <div className="mt-4 flex items-center justify-center gap-2 p-3 rounded-xl bg-green-50 dark:bg-green-500/10 text-green-700 dark:text-green-300 text-sm font-medium">
                  <CheckCircle2 size={19} />
                  Great! No issues found.
                </div>
              )}
            </div>

            {/* Suggestions */}
            {matches.map((match, index) => {
              const original = text.slice(
                match.offset,
                match.offset + match.length
              );

              const active = activeMatch === index;

              return (
                <div
                  key={`${match.offset}-${match.rule?.id}-${index}`}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4"
                >
                  <div className="flex justify-between items-start gap-3">

                    <div className="min-w-0">
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider ${
                          match.rule?.issueType === "misspelling"
                            ? "text-red-600"
                            : "text-orange-600"
                        }`}
                      >
                        {getMatchType(match)}
                      </span>

                      <div className="mt-2 flex items-center gap-2 flex-wrap">
                        <span className="text-red-600 line-through font-medium">
                          {original}
                        </span>

                        <ArrowRight size={14} className="text-slate-400" />

                        {match.replacements?.length ? (
                          <span className="text-green-600 font-semibold">
                            {match.replacements[0].value}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-500">
                            No automatic suggestion
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      onClick={() =>
                        setActiveMatch(active ? null : index)
                      }
                      className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                      aria-label="Show explanation"
                    >
                      <ChevronDown
                        size={18}
                        className={`transition-transform ${
                          active ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                  </div>

                  <p className="text-sm mt-3 text-slate-600 dark:text-slate-300">
                    {match.message}
                  </p>

                  {active && (
                    <div className="mt-3 p-3 rounded-lg bg-indigo-50 dark:bg-indigo-500/10">
                      <div className="text-xs font-bold text-indigo-700 dark:text-indigo-300 mb-1">
                        বাংলা ব্যাখ্যা
                      </div>
                      <p className="text-sm text-slate-700 dark:text-slate-200">
                        {explainInBangla(match)}
                      </p>
                    </div>
                  )}

                  {match.replacements?.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-2">
                      {match.replacements
                        .slice(0, 5)
                        .map((replacement, i) => (
                          <button
                            key={i}
                            onClick={() =>
                              applyCorrection(
                                match,
                                replacement.value
                              )
                            }
                            className="px-3 py-2 rounded-lg border border-green-200 dark:border-green-500/30 bg-green-50 dark:bg-green-500/10 text-green-700 dark:text-green-300 text-sm font-medium hover:bg-green-100 dark:hover:bg-green-500/20"
                          >
                            {replacement.value}
                            {i === 0 && (
                              <Check size={13} className="inline ml-1" />
                            )}
                          </button>
                        ))}
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        )}

        {/* Footer */}
        <footer className="text-center mt-10 pb-6">
          <p className="text-xs text-slate-500">
            Made for English learners by Bornoza.
          </p>
          <a
            href="https://languagetool.org/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-indigo-500 hover:underline mt-1 inline-block"
          >
            Grammar checking powered by LanguageTool
          </a>
        </footer>

      </div>
    </main>
  );
}