
"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { Extension } from "@tiptap/core";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import {
  Plugin,
  PluginKey,
  Decoration,
  DecorationSet,
} from "@tiptap/pm/state";
import {
  SpellCheck,
  Check,
  X,
  Copy,
  Trash2,
  Sparkles,
  AlertCircle,
  CheckCircle2,
  BookOpen,
  Loader2,
  ChevronDown,
  Languages,
  ArrowRight,
  RotateCcw,
  Info,
} from "lucide-react";

const API_URL = "https://api.languagetool.org/v2/check";

const checkerKey = new PluginKey("bornozaGrammarChecker");

function getExplanation(match) {
  const rule = match.rule?.id || "";
  const issue = match.rule?.issueType || "";
  const category = match.rule?.category?.name || "";

  if (issue === "misspelling" || rule.includes("MORFOLOGIK")) {
    return "শব্দটির বানান সম্ভবত ভুল হয়েছে। সঠিক বানানটি ব্যবহার করো।";
  }

  if (rule.includes("AGREEMENT")) {
    return "Subject এবং Verb-এর মধ্যে মিল নেই।";
  }

  if (/grammar/i.test(category)) {
    return "বাক্যের Grammar ঠিক নেই। Subject, Verb এবং Sentence Structure পরীক্ষা করো।";
  }

  if (/punctuation/i.test(category)) {
    return "বাক্যের punctuation সংশোধন প্রয়োজন।";
  }

  return "এই অংশে একটি সম্ভাব্য ভাষাগত ভুল পাওয়া গেছে। Suggestion দেখে সংশোধন করো।";
}

function createCheckerExtension(issueClickRef) {
  return Extension.create({
    name: "bornozaGrammarChecker",

    addCommands() {
      return {
        setGrammarMatches:
          (matches) =>
          ({ tr, dispatch }) => {
            if (dispatch) {
              dispatch(tr.setMeta(checkerKey, matches));
            }
            return true;
          },
      };
    },

    addProseMirrorPlugins() {
      return [
        new Plugin({
          key: checkerKey,

          state: {
            init() {
              return {
                matches: [],
                decorations: DecorationSet.empty,
              };
            },

            apply(tr, previous, oldState, newState) {
              const matches = tr.getMeta(checkerKey);

              if (matches !== undefined) {
                const decorations = [];

                matches.forEach((match, index) => {
                  // The editor contains one text block.
                  // ProseMirror text positions start at 1.
                  const from = match.offset + 1;
                  const to = from + match.length;

                  if (
                    match.length > 0 &&
                    from >= 1 &&
                    to <= newState.doc.content.size
                  ) {
                    const spelling =
                      match.rule?.issueType === "misspelling";

                    decorations.push(
                      Decoration.inline(
                        from,
                        to,
                        {
                          class: spelling
                            ? "bz-spelling-error"
                            : "bz-grammar-error",
                        },
                        { issueIndex: index }
                      )
                    );
                  }
                });

                return {
                  matches,
                  decorations: DecorationSet.create(
                    newState.doc,
                    decorations
                  ),
                };
              }

              return {
                matches: previous.matches,
                decorations: previous.decorations.map(
                  tr.mapping,
                  tr.doc
                ),
              };
            },
          },

          props: {
            decorations(state) {
              return checkerKey.getState(state)?.decorations;
            },

            handleClick(view, position) {
              const state = checkerKey.getState(view.state);
              if (!state) return false;

              const match = state.matches.find((item) => {
                const from = item.offset + 1;
                const to = from + item.length;
                return position >= from && position <= to;
              });

              if (match) {
                issueClickRef.current?.(match);
                return true;
              }

              return false;
            },
          },
        }),
      ];
    },
  });
}

export default function WritingAssistantPage() {
  const [text, setText] = useState("");
  const [matches, setMatches] = useState([]);
  const [activeMatch, setActiveMatch] = useState(null);
  const [language, setLanguage] = useState("en-US");
  const [loading, setLoading] = useState(false);
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState("");
  const [ignored, setIgnored] = useState([]);
  const [copied, setCopied] = useState(false);

  const issueClickRef = useRef(null);

  const checkerExtension = useMemo(
    () => createCheckerExtension(issueClickRef),
    []
  );

  const editor = useEditor({
    immediatelyRender: false,

    extensions: [
      StarterKit.configure({
        heading: false,
        blockquote: false,
        bulletList: false,
        orderedList: false,
        codeBlock: false,
      }),

      Placeholder.configure({
        placeholder:
          "Start typing or paste your English text here...\n\nExample:\nI am a student. I learning English everyday.",
      }),

      checkerExtension,
    ],

    content: {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [],
        },
      ],
    },

    editorProps: {
      attributes: {
        class:
          "min-h-[270px] w-full outline-none whitespace-pre-wrap break-words text-[16px] leading-8 text-slate-800 dark:text-slate-100",
        spellcheck: "false",
      },

      // Keep text in a single block so LanguageTool offsets
      // match editor positions, including new lines.
      handleKeyDown(view, event) {
        if (event.key === "Enter" && !event.shiftKey) {
          event.preventDefault();
          view.dispatch(view.state.tr.insertText("\n"));
          return true;
        }
        return false;
      },
    },

    onUpdate({ editor }) {
      setText(editor.getText());
      setMatches([]);
      setIgnored([]);
      setActiveMatch(null);
      setChecked(false);
      setError("");
      editor.commands.setGrammarMatches([]);
    },
  });

  // Open the suggestion panel when an error is clicked.
  issueClickRef.current = (match) => {
    setActiveMatch(match);
    document
      .getElementById("writing-suggestion-panel")
      ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  // Live grammar and spelling checking.
  useEffect(() => {
    if (!editor || !text.trim()) {
      setMatches([]);
      setChecked(false);
      setLoading(false);
      return;
    }

    const controller = new AbortController();

    const timer = setTimeout(async () => {
      setLoading(true);
      setError("");

      try {
        const body = new URLSearchParams();
        body.append("text", text);
        body.append("language", language);
        body.append("level", "default");

        const response = await fetch(API_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: body.toString(),
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(
            response.status === 429
              ? "Free checking limit reached. Please try again later."
              : "Unable to check writing."
          );
        }

        const data = await response.json();

        if (controller.signal.aborted) return;

        const newMatches = data.matches || [];

        setMatches(newMatches);
        setChecked(true);
        setIgnored([]);
        setActiveMatch(null);

        editor.commands.setGrammarMatches(newMatches);
      } catch (err) {
        if (err.name === "AbortError") return;

        setError(
          err.message || "Something went wrong. Please try again."
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 1200);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [text, language, editor]);

  const visibleMatches = matches.filter(
    (match) => !ignored.includes(match.offset)
  );

  const spellingErrors = visibleMatches.filter(
    (match) => match.rule?.issueType === "misspelling"
  );

  const grammarErrors = visibleMatches.filter(
    (match) => match.rule?.issueType !== "misspelling"
  );

  const wordCount = text.trim()
    ? text.trim().split(/\s+/).length
    : 0;

  const getOriginal = (match) =>
    text.slice(match.offset, match.offset + match.length);

  const applyCorrection = (match, replacement) => {
    if (!editor || !replacement) return;

    editor.commands.insertContentAt(
      {
        from: match.offset + 1,
        to: match.offset + match.length + 1,
      },
      replacement
    );

    setActiveMatch(null);
  };

  const applyAll = () => {
    if (!editor) return;

    const corrections = [...visibleMatches]
      .filter((match) => match.replacements?.length)
      .sort((a, b) => b.offset - a.offset);

    corrections.forEach((match) => {
      editor.commands.insertContentAt(
        {
          from: match.offset + 1,
          to: match.offset + match.length + 1,
        },
        match.replacements[0].value
      );
    });

    setActiveMatch(null);
  };

  const ignoreMatch = (match) => {
    setIgnored((previous) => [...previous, match.offset]);
    setActiveMatch(null);

    const remaining = visibleMatches.filter(
      (item) => item.offset !== match.offset
    );

    editor?.commands.setGrammarMatches(remaining);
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
    editor?.commands.setContent({
      type: "doc",
      content: [{ type: "paragraph", content: [] }],
    });

    setText("");
    setMatches([]);
    setIgnored([]);
    setActiveMatch(null);
    setChecked(false);
    setError("");
  };

  const noIssues =
    checked && visibleMatches.length === 0;

  return (
    <main className="min-h-screen bg-slate-50 dark:bg-[#0b1120] text-slate-900 dark:text-slate-100">

      <style jsx global>{`
        .bz-grammar-error {
          background: rgba(249, 115, 22, 0.12);
          text-decoration-line: underline;
          text-decoration-style: wavy;
          text-decoration-color: #f59e0b;
          text-decoration-thickness: 2px;
          cursor: pointer;
          border-radius: 2px;
        }

        .bz-spelling-error {
          background: rgba(239, 68, 68, 0.10);
          text-decoration-line: underline;
          text-decoration-style: wavy;
          text-decoration-color: #ef4444;
          text-decoration-thickness: 2px;
          cursor: pointer;
          border-radius: 2px;
        }

        .ProseMirror p {
          margin: 0;
          white-space: pre-wrap;
          overflow-wrap: anywhere;
        }

        .ProseMirror p.is-editor-empty:first-child::before {
          color: #94a3b8;
          content: attr(data-placeholder);
          float: left;
          height: 0;
          pointer-events: none;
        }
      `}</style>

      <div className="max-w-5xl mx-auto px-4 py-7 md:py-10">

        {/* Header */}
        <header className="mb-7">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center">
              <SpellCheck size={26} />
            </div>

            <div>
              <h1 className="text-2xl font-bold">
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
                  className="px-3 py-2 rounded-full bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 text-sm"
                >
                  <Check size={14} className="inline mr-1" />
                  {item}
                </span>
              )
            )}
          </div>
        </header>

        {/* Editor */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden shadow-sm">

          <div className="p-4 flex justify-between items-center flex-wrap gap-3 border-b border-slate-200 dark:border-slate-800">

            <div className="flex items-center gap-2 font-semibold">
              <BookOpen size={19} />
              Your Writing
            </div>

            <div className="flex items-center gap-2 text-sm">
              <Languages size={17} className="text-slate-400" />

              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="bg-transparent outline-none"
              >
                <option value="en-US">English (US)</option>
                <option value="en-GB">English (UK)</option>
              </select>
            </div>
          </div>

          <div
            className="p-5 md:p-6 min-h-[300px] cursor-text"
            onClick={() => editor?.commands.focus()}
          >
            <EditorContent editor={editor} />
          </div>

          {/* Editor Footer */}
          <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex justify-between items-center flex-wrap gap-3">

            <div className="flex gap-4 text-sm text-slate-500">
              <span>{wordCount} words</span>
              <span>{text.length} characters</span>
            </div>

            <div className="flex gap-2">
              <button
                onClick={copyText}
                disabled={!text}
                className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 text-sm font-medium"
              >
                {copied ? <Check size={17} /> : <Copy size={17} />}
                {copied ? "Copied" : "Copy"}
              </button>

              <button
                onClick={clearText}
                className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-500/10 text-sm font-medium"
              >
                <Trash2 size={17} />
                Clear
              </button>
            </div>
          </div>

          <div className="p-4 bg-slate-50 dark:bg-slate-900/50">
            <div className="flex items-center justify-between mb-3 text-xs text-slate-500">
              <span className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-green-500" />
                Live checking enabled
              </span>

              {loading && (
                <span className="flex items-center gap-1">
                  <Loader2 size={13} className="animate-spin" />
                  Checking...
                </span>
              )}

              {checked && !loading && (
                <span className="flex items-center gap-1">
                  <CheckCircle2 size={13} />
                  Analysis complete
                </span>
              )}
            </div>

            <button
              onClick={() => {
                if (text.trim()) {
                  setText((previous) => previous + " ");
                  setTimeout(() => {
                    setText((previous) => previous.trimEnd());
                  }, 0);
                }
              }}
              disabled={!text.trim() || loading}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold py-3.5 transition"
            >
              <Sparkles size={18} />
              Check Writing
            </button>
          </div>
        </section>

        {/* Status */}
        {error && (
          <div className="mt-4 rounded-xl p-4 bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-300 text-sm flex gap-2">
            <AlertCircle size={18} className="shrink-0" />
            {error}
          </div>
        )}

        {/* Selected Issue - Click on an underlined word */}
        {activeMatch && (
          <section
            id="writing-suggestion-panel"
            className="mt-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5"
          >
            <div className="flex justify-between items-center mb-5">
              <span
                className={`text-sm font-bold ${
                  activeMatch.rule?.issueType === "misspelling"
                    ? "text-red-600"
                    : "text-orange-600"
                }`}
              >
                {activeMatch.rule?.issueType === "misspelling"
                  ? "SPELLING"
                  : "GRAMMAR"}
              </span>

              <button
                onClick={() => setActiveMatch(null)}
                className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close suggestion"
              >
                <X size={20} />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-lg mb-4">
              <span className="text-red-600 line-through font-semibold">
                {getOriginal(activeMatch)}
              </span>

              <ArrowRight className="text-slate-400" />

              <span className="text-green-600 font-semibold">
                {activeMatch.replacements?.[0]?.value || "No suggestion"}
              </span>
            </div>

            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              {activeMatch.message}
            </p>

            <div className="mt-4 p-3 rounded-xl bg-indigo-50 dark:bg-indigo-500/10">
              <div className="flex items-center gap-2 text-indigo-700 dark:text-indigo-300 font-semibold text-sm mb-1">
                <Languages size={16} />
                বাংলা ব্যাখ্যা
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-200">
                {getExplanation(activeMatch)}
              </p>
            </div>

            {activeMatch.replacements?.length > 0 && (
              <div className="mt-5">
                <p className="text-xs text-slate-500 font-semibold mb-3">
                  SUGGESTIONS
                </p>

                <div className="flex flex-wrap gap-2">
                  {activeMatch.replacements.slice(0, 8).map(
                    (replacement, index) => (
                      <button
                        key={index}
                        onClick={() =>
                          applyCorrection(
                            activeMatch,
                            replacement.value
                          )
                        }
                        className="px-4 py-3 rounded-xl border border-green-200 dark:border-green-500/30 bg-green-50 dark:bg-green-500/10 text-green-700 dark:text-green-300 font-medium hover:bg-green-100 dark:hover:bg-green-500/20"
                      >
                        {replacement.value}
                        {index === 0 && (
                          <Check size={15} className="inline ml-2" />
                        )}
                      </button>
                    )
                  )}
                </div>
              </div>
            )}

            <button
              onClick={() => ignoreMatch(activeMatch)}
              className="mt-5 text-sm text-slate-500 hover:text-slate-800 dark:hover:text-white"
            >
              Ignore this issue
            </button>
          </section>
        )}

        {/* Results */}
        {checked && (
          <section className="mt-6 space-y-4">

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5">

              <div className="flex items-center justify-between mb-5">
                <div>
                  <h2 className="font-bold text-lg">
                    Writing Report
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Your writing analysis
                  </p>
                </div>

                <button
                  onClick={() => {
                    setMatches([]);
                    setIgnored([]);
                    setActiveMatch(null);
                    editor?.commands.setGrammarMatches([]);
                  }}
                  className="text-xs text-slate-500 flex gap-1 items-center"
                >
                  <RotateCcw size={14} />
                  Reset
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-3 text-center">
                  <div className="text-2xl font-bold">
                    {visibleMatches.length}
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

              {visibleMatches.length > 0 && (
                <button
                  onClick={applyAll}
                  disabled={!visibleMatches.some(
                    (match) => match.replacements?.length
                  )}
                  className="mt-4 w-full rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white py-3 font-semibold text-sm disabled:opacity-40"
                >
                  <Check size={17} className="inline mr-2" />
                  Apply All Corrections
                </button>
              )}
            </div>

            {noIssues && (
              <div className="rounded-xl bg-green-50 dark:bg-green-500/10 text-green-700 dark:text-green-300 p-5 text-center">
                <CheckCircle2 size={25} className="mx-auto mb-2" />
                <p className="font-semibold">
                  Great! No issues found.
                </p>
              </div>
            )}

            {visibleMatches.map((match, index) => (
              <button
                key={`${match.offset}-${match.rule?.id}-${index}`}
                onClick={() => {
                  setActiveMatch(match);
                  document
                    .getElementById("writing-suggestion-panel")
                    ?.scrollIntoView({ behavior: "smooth" });
                }}
                className="w-full text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 hover:border-indigo-300 transition"
              >
                <div className="flex justify-between items-center">
                  <span
                    className={`text-xs font-bold ${
                      match.rule?.issueType === "misspelling"
                        ? "text-red-600"
                        : "text-orange-600"
                    }`}
                  >
                    {match.rule?.issueType === "misspelling"
                      ? "SPELLING"
                      : "GRAMMAR"}
                  </span>

                  <ChevronDown size={18} className="text-slate-400" />
                </div>

                <div className="flex items-center flex-wrap gap-3 mt-3">
                  <span className="line-through text-red-600 font-semibold">
                    {getOriginal(match)}
                  </span>

                  <ArrowRight size={15} className="text-slate-400" />

                  <span className="text-green-600 font-semibold">
                    {match.replacements?.[0]?.value || "Review"}
                  </span>
                </div>

                <p className="text-sm text-slate-500 mt-3">
                  {match.message}
                </p>
              </button>
            ))}
          </section>
        )}

        {/* Footer */}
        <footer className="text-center mt-10 pb-8">
          <p className="text-sm text-slate-500">
            Made for English learners by Bornoza.
          </p>

          <a
            href="https://languagetool.org/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm text-indigo-500 hover:underline mt-2 inline-block"
          >
            Grammar checking powered by LanguageTool
          </a>
        </footer>

      </div>
    </main>
  );
}
