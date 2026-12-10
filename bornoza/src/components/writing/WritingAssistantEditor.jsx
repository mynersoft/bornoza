"use client";

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { Extension } from "@tiptap/core";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Languages,
  Loader2,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { apiRequest } from "@/lib/apiClient";
import { getBanglaExplanationForMatch } from "@/lib/communityUtils";

const checkerKey = new PluginKey("bornozaGrammarChecker");

/**
 * Safely maps plain-text character offsets (returned by LanguageTool) to
 * ProseMirror document positions, preserving accuracy across single-block multiline text.
 */
function textOffsetToDocPos(doc, targetOffset) {
  const safeTarget = Math.max(0, Number(targetOffset) || 0);
  let remaining = safeTarget;
  let resolvedPos = 1;
  let found = false;

  doc.descendants((node, pos) => {
    if (found) return false;
    if (node.isText) {
      const len = node.text?.length || 0;
      if (remaining <= len) {
        resolvedPos = pos + remaining;
        found = true;
        return false;
      }
      remaining -= len;
    }
    return true;
  });

  if (!found) {
    return Math.max(1, Math.min(doc.content.size - 1, safeTarget + 1));
  }
  return Math.max(1, Math.min(doc.content.size, resolvedPos));
}

function getPlainEditorText(editor) {
  if (!editor) return "";
  return editor.state.doc.textBetween(0, editor.state.doc.content.size, "\n");
}

function replaceEditorPlainText(editor, rawNextText) {
  if (!editor) return "";
  const normalized = String(rawNextText || "").replace(/\r\n?/g, "\n");
  const { state, view } = editor;
  const endPos = Math.max(1, state.doc.content.size - 1);
  const tr = state.tr.insertText(normalized, 1, endPos);
  view.dispatch(tr);
  return normalized;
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

            apply(tr, previous, _oldState, newState) {
              const matches = tr.getMeta(checkerKey);

              if (matches !== undefined) {
                const decorations = [];

                matches.forEach((match, index) => {
                  if (!match || match.length <= 0) return;
                  const from = textOffsetToDocPos(newState.doc, match.offset);
                  const to = textOffsetToDocPos(newState.doc, match.offset + match.length);

                  if (from >= 1 && to > from && to <= newState.doc.content.size) {
                    const issueType = match.rule?.issueType;
                    const decorationClass =
                      issueType === "misspelling"
                        ? "bz-spelling-error"
                        : issueType === "meaning"
                          ? "bz-meaning-error"
                          : "bz-grammar-error";
                    decorations.push(
                      Decoration.inline(
                        from,
                        to,
                        {
                          class: decorationClass,
                        },
                        { issueIndex: index }
                      )
                    );
                  }
                });

                return {
                  matches,
                  decorations: DecorationSet.create(newState.doc, decorations),
                };
              }

              return {
                matches: previous.matches,
                decorations: previous.decorations.map(tr.mapping, tr.doc),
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
                const from = textOffsetToDocPos(view.state.doc, item.offset);
                const to = textOffsetToDocPos(view.state.doc, item.offset + item.length);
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

export const WritingAssistantEditor = forwardRef(function WritingAssistantEditor(
  {
    initialValue = "",
    onChange,
    maxChars = 20_000,
    allowPaste = true,
    showCopyClear = true,
    showClearOnly = false,
    placeholder = "Start typing your English text here...\n\nExample:\nI am a student. I learning English everyday.",
    minEditorHeightClass = "min-h-[240px]",
    headerTitle = "Your Writing",
    showHeaderBar = true,
    compact = false,
    autoCheckDelayMs = 1200,
    onAnalysisChange,
  },
  ref
) {
  const [text, setText] = useState(initialValue);
  const [matches, setMatches] = useState([]);
  const [activeMatch, setActiveMatch] = useState(null);
  const [language, setLanguage] = useState("en-US");
  const [loading, setLoading] = useState(false);
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState("");
  const [pasteNotice, setPasteNotice] = useState("");
  const [ignored, setIgnored] = useState([]);
  const [copied, setCopied] = useState(false);

  const issueClickRef = useRef(null);
  const debounceTimerRef = useRef(null);
  const abortRef = useRef(null);
  const lastCheckedKeyRef = useRef("");
  const allowPasteRef = useRef(allowPaste);
  const onChangeRef = useRef(onChange);
  const onAnalysisChangeRef = useRef(onAnalysisChange);
  const pasteNoticeTimerRef = useRef(null);

  allowPasteRef.current = allowPaste;
  onChangeRef.current = onChange;
  onAnalysisChangeRef.current = onAnalysisChange;

  const notifyBlockedPaste = useCallback(() => {
    setPasteNotice("Paste & drag-drop are disabled here. Type directly or scan handwriting.");
    if (pasteNoticeTimerRef.current) clearTimeout(pasteNoticeTimerRef.current);
    pasteNoticeTimerRef.current = setTimeout(() => setPasteNotice(""), 3500);
  }, []);

  const checkerExtension = useMemo(() => createCheckerExtension(issueClickRef), []);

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
      Placeholder.configure({ placeholder }),
      checkerExtension,
    ],

    content: {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: initialValue ? [{ type: "text", text: initialValue }] : [],
        },
      ],
    },

    editorProps: {
      attributes: {
        class: `${minEditorHeightClass} w-full outline-none whitespace-pre-wrap break-words text-[15px] sm:text-[16px] leading-7 sm:leading-8 text-slate-800 dark:text-slate-100`,
        spellcheck: "false",
      },

      handleKeyDown(view, event) {
        if (!allowPasteRef.current) {
          const isPasteShortcut =
            ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "v") ||
            (event.shiftKey && event.key === "Insert");
          if (isPasteShortcut) {
            event.preventDefault();
            notifyBlockedPaste();
            return true;
          }
        }
        if (event.key === "Enter" && !event.shiftKey) {
          event.preventDefault();
          view.dispatch(view.state.tr.insertText("\n"));
          return true;
        }
        return false;
      },

      handlePaste(_view, event) {
        if (!allowPasteRef.current) {
          event.preventDefault();
          notifyBlockedPaste();
          return true;
        }
        // Even when paste is allowed, keep single-block plain text so positions match
        const plain = event.clipboardData?.getData("text/plain");
        if (typeof plain === "string") {
          event.preventDefault();
          _view.dispatch(_view.state.tr.insertText(plain.replace(/\r\n?/g, "\n")));
          return true;
        }
        return false;
      },

      handleDrop(_view, event) {
        if (!allowPasteRef.current) {
          event.preventDefault();
          notifyBlockedPaste();
          return true;
        }
        return false;
      },
    },

    onUpdate({ editor: currentEditor }) {
      const nextText = getPlainEditorText(currentEditor);
      setText(nextText);
      onChangeRef.current?.(nextText);
      setMatches([]);
      setIgnored([]);
      setActiveMatch(null);
      setChecked(false);
      setError("");
      lastCheckedKeyRef.current = "";
      currentEditor.commands.setGrammarMatches([]);
    },
  });

  issueClickRef.current = (match) => {
    setActiveMatch(match);
    document
      .getElementById("writing-suggestion-panel")
      ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  const runGrammarCheck = useCallback(
    async (rawText, targetLang, { force = false } = {}) => {
      if (!editor) return;
      const value = typeof rawText === "string" ? rawText : getPlainEditorText(editor);
      if (!value.trim()) {
        setMatches([]);
        setChecked(false);
        setLoading(false);
        setError("");
        editor.commands.setGrammarMatches([]);
        return;
      }

      if (value.length > maxChars) {
        setError(`Maximum length is ${maxChars.toLocaleString()} characters.`);
        setLoading(false);
        return;
      }

      const checkKey = `${targetLang}:${value}`;
      if (!force && lastCheckedKeyRef.current === checkKey) {
        return;
      }

      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      if (abortRef.current) {
        abortRef.current.abort();
      }

      const controller = new AbortController();
      abortRef.current = controller;
      setLoading(true);
      setError("");

      try {
        const data = await apiRequest("/api/v1/writing-assistant/check", {
          method: "POST",
          body: {
            text: value,
            language: targetLang,
            maxChars,
          },
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        const newMatches = Array.isArray(data?.matches) ? data.matches : [];
        lastCheckedKeyRef.current = checkKey;
        setMatches(newMatches);
        setChecked(true);
        setIgnored([]);
        setActiveMatch(null);
        editor.commands.setGrammarMatches(newMatches);
      } catch (err) {
        if (err?.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Unable to check writing right now.");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [editor, maxChars]
  );

  const checkNow = useCallback(() => {
    if (!editor) return;
    const latest = getPlainEditorText(editor);
    void runGrammarCheck(latest, language, { force: true });
  }, [editor, language, runGrammarCheck]);

  // Debounced live check when text or language changes
  useEffect(() => {
    if (!editor || !text.trim()) {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      if (abortRef.current) abortRef.current.abort();
      setMatches([]);
      setChecked(false);
      setLoading(false);
      return;
    }

    if (text.length > maxChars) {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      return;
    }

    debounceTimerRef.current = setTimeout(() => {
      void runGrammarCheck(text, language);
    }, autoCheckDelayMs);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      if (abortRef.current) {
        abortRef.current.abort();
      }
    };
  }, [text, language, editor, maxChars, autoCheckDelayMs, runGrammarCheck]);

  useEffect(() => {
    return () => {
      if (pasteNoticeTimerRef.current) clearTimeout(pasteNoticeTimerRef.current);
    };
  }, []);

  const clearText = useCallback(() => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    if (abortRef.current) abortRef.current.abort();
    if (editor) {
      replaceEditorPlainText(editor, "");
      editor.commands.setGrammarMatches([]);
    }
    lastCheckedKeyRef.current = "";
    setText("");
    onChangeRef.current?.("");
    setMatches([]);
    setIgnored([]);
    setActiveMatch(null);
    setChecked(false);
    setError("");
  }, [editor]);

  useImperativeHandle(
    ref,
    () => ({
      getText: () => (editor ? getPlainEditorText(editor) : text),
      setTextContent: (nextVal, { autoCheck = false } = {}) => {
        if (!editor) return;
        const normalized = replaceEditorPlainText(editor, nextVal);
        lastCheckedKeyRef.current = "";
        setText(normalized);
        onChangeRef.current?.(normalized);
        setMatches([]);
        setIgnored([]);
        setActiveMatch(null);
        setChecked(false);
        setError("");
        editor.commands.setGrammarMatches([]);
        if (autoCheck && normalized.trim()) {
          void runGrammarCheck(normalized, language, { force: true });
        }
      },
      insertOrAppendText: (snippet, { autoCheck = true } = {}) => {
        if (!editor) return;
        const cleanSnippet = String(snippet || "").replace(/\r\n?/g, "\n").trim();
        if (!cleanSnippet) return;
        const current = getPlainEditorText(editor);
        const combined = current.trim()
          ? `${current.replace(/\s+$/, "")}\n${cleanSnippet}`
          : cleanSnippet;
        const truncated = combined.slice(0, maxChars);
        replaceEditorPlainText(editor, truncated);
        lastCheckedKeyRef.current = "";
        setText(truncated);
        onChangeRef.current?.(truncated);
        setMatches([]);
        setIgnored([]);
        setActiveMatch(null);
        setChecked(false);
        setError("");
        editor.commands.setGrammarMatches([]);
        editor.commands.focus("end");
        if (autoCheck && truncated.trim()) {
          void runGrammarCheck(truncated, language, { force: true });
        }
      },
      focus: () => editor?.commands.focus(),
      checkNow,
      clear: clearText,
    }),
    [editor, text, language, maxChars, runGrammarCheck, checkNow, clearText]
  );

  const visibleMatches = matches.filter((match) => !ignored.includes(match.offset));
  const spellingErrors = visibleMatches.filter((match) => match.rule?.issueType === "misspelling");
  const meaningErrors = visibleMatches.filter((match) => match.rule?.issueType === "meaning");
  const grammarErrors = visibleMatches.filter(
    (match) => match.rule?.issueType !== "misspelling" && match.rule?.issueType !== "meaning"
  );
  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;
  const overCharLimit = maxChars < 20_000 && text.length > maxChars;

  useEffect(() => {
    onAnalysisChangeRef.current?.({
      checked,
      loading,
      totalCount: visibleMatches.length,
      spellingCount: spellingErrors.length,
      grammarCount: grammarErrors.length,
      meaningCount: meaningErrors.length,
    });
  }, [
    checked,
    loading,
    visibleMatches.length,
    spellingErrors.length,
    grammarErrors.length,
    meaningErrors.length,
  ]);

  const getOriginal = (match) => text.slice(match.offset, match.offset + match.length);

  const applyCorrection = (match, replacement) => {
    if (!editor || !replacement) return;
    const from = textOffsetToDocPos(editor.state.doc, match.offset);
    const to = textOffsetToDocPos(editor.state.doc, match.offset + match.length);
    editor.view.dispatch(editor.state.tr.insertText(replacement, from, to));
    setActiveMatch(null);
  };

  const applyAll = () => {
    if (!editor) return;
    const corrections = [...visibleMatches]
      .filter((match) => match.replacements?.length)
      .sort((a, b) => b.offset - a.offset);
    if (corrections.length === 0) return;

    const tr = editor.state.tr;
    let lowestTouchedFrom = Infinity;
    corrections.forEach((match) => {
      const from = textOffsetToDocPos(editor.state.doc, match.offset);
      const to = textOffsetToDocPos(editor.state.doc, match.offset + match.length);
      if (to > lowestTouchedFrom) return;
      lowestTouchedFrom = from;
      tr.insertText(match.replacements[0].value, from, to);
    });
    editor.view.dispatch(tr);
    setActiveMatch(null);
  };

  const ignoreMatch = (match) => {
    setIgnored((previous) => [...previous, match.offset]);
    setActiveMatch(null);
    const remaining = visibleMatches.filter((item) => item.offset !== match.offset);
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

  const noIssues = checked && visibleMatches.length === 0;

  return (
    <div className="space-y-4">
      <style jsx global>{`
        .bz-grammar-error {
          background: rgba(249, 115, 22, 0.14);
          text-decoration-line: underline;
          text-decoration-style: wavy;
          text-decoration-color: #f59e0b;
          text-decoration-thickness: 2px;
          cursor: pointer;
          border-radius: 2px;
        }

        .bz-spelling-error {
          background: rgba(239, 68, 68, 0.12);
          text-decoration-line: underline;
          text-decoration-style: wavy;
          text-decoration-color: #ef4444;
          text-decoration-thickness: 2px;
          cursor: pointer;
          border-radius: 2px;
        }

        .bz-meaning-error {
          background: rgba(139, 92, 246, 0.14);
          text-decoration-line: underline;
          text-decoration-style: wavy;
          text-decoration-color: #8b5cf6;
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

      {/* Main Editor Box */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-[#111827]">
        {showHeaderBar && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
              <BookOpen size={17} className="text-[#0E6B3B] dark:text-emerald-400" />
              <span>{headerTitle}</span>
            </div>

            <div className="flex items-center gap-2 text-xs sm:text-sm">
              <Languages size={16} className="text-slate-400" />
              <select
                value={language}
                onChange={(e) => {
                  lastCheckedKeyRef.current = "";
                  setLanguage(e.target.value);
                }}
                aria-label="Writing Assistant English dialect"
                className="min-h-[36px] rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800 outline-none focus:border-[#0E6B3B] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="en-US">English (US)</option>
                <option value="en-GB">English (UK)</option>
              </select>
            </div>
          </div>
        )}

        <div
          className={`${compact ? "p-4" : "p-5 md:p-6"} cursor-text`}
          onClick={() => editor?.commands.focus()}
          onPaste={(e) => {
            if (!allowPaste) {
              e.preventDefault();
              notifyBlockedPaste();
            }
          }}
          onDrop={(e) => {
            if (!allowPaste) {
              e.preventDefault();
              notifyBlockedPaste();
            }
          }}
        >
          <EditorContent editor={editor} />
        </div>

        {pasteNotice && (
          <div className="mx-4 mb-3 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
            <ShieldAlert size={15} className="shrink-0" />
            <span>{pasteNotice}</span>
          </div>
        )}

        {/* Editor Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-3 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>{wordCount} words</span>
            <span className={overCharLimit ? "font-bold text-rose-600 dark:text-rose-400" : ""}>
              {maxChars < 20_000
                ? `${text.length} / ${maxChars} characters`
                : `${text.length} characters`}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {allowPaste && showCopyClear && (
              <button
                type="button"
                onClick={copyText}
                disabled={!text}
                className="flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {copied ? <Check size={15} /> : <Copy size={15} />}
                {copied ? "Copied" : "Copy"}
              </button>
            )}

            {(showCopyClear || showClearOnly) && (
              <button
                type="button"
                onClick={clearText}
                disabled={!text}
                className="flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-rose-500/10"
              >
                <Trash2 size={15} />
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Status & Manual Check Trigger */}
        <div className="bg-slate-50 px-4 py-3 dark:bg-slate-900/50">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Live checking enabled{!allowPaste ? " · Paste disabled" : ""}
            </span>

            {loading && (
              <span className="flex items-center gap-1 font-medium text-[#0E6B3B] dark:text-emerald-400">
                <Loader2 size={13} className="animate-spin" />
                Checking...
              </span>
            )}

            {checked && !loading && (
              <span className="flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 size={13} />
                {visibleMatches.length === 0
                  ? "No issues found"
                  : `${visibleMatches.length} issue${visibleMatches.length > 1 ? "s" : ""} found`}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={checkNow}
            disabled={!text.trim() || loading || overCharLimit}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#0E6B3B] py-2.5 text-sm font-bold text-white transition hover:bg-[#0B552F] disabled:opacity-50"
          >
            {loading ? <Loader2 size={17} className="animate-spin" /> : <Sparkles size={17} />}
            {loading ? "Checking Writing..." : "Check Writing"}
          </button>
        </div>
      </section>

      {/* Error */}
      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-500/10 dark:text-rose-300">
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Selected Issue Suggestion Panel */}
      {activeMatch && (
        <section
          id="writing-suggestion-panel"
          className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-[#111827]"
        >
          <div className="mb-4 flex items-center justify-between">
            <span
              className={`text-xs font-extrabold uppercase tracking-wider ${
                activeMatch.rule?.issueType === "misspelling"
                  ? "text-red-600 dark:text-red-400"
                  : activeMatch.rule?.issueType === "meaning"
                    ? "text-violet-600 dark:text-violet-400"
                    : "text-orange-600 dark:text-orange-400"
              }`}
            >
              {activeMatch.rule?.issueType === "misspelling"
                ? "SPELLING"
                : activeMatch.rule?.issueType === "meaning"
                  ? "MEANING & CLARITY"
                  : "GRAMMAR"}
            </span>

            <button
              type="button"
              onClick={() => setActiveMatch(null)}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Close suggestion"
            >
              <X size={18} />
            </button>
          </div>

          <div className="mb-3 flex flex-wrap items-center gap-2.5 text-base sm:text-lg">
            <span className="font-semibold text-red-600 line-through dark:text-red-400">
              {getOriginal(activeMatch)}
            </span>
            <ArrowRight size={16} className="text-slate-400" />
            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
              {activeMatch.replacements?.[0]?.value || "No automatic suggestion"}
            </span>
          </div>

          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {activeMatch.message}
          </p>

          <div className="mt-3.5 rounded-xl bg-emerald-50/80 p-3 dark:bg-emerald-950/40">
            <div className="mb-1 flex items-center gap-2 text-xs font-bold text-[#0E6B3B] dark:text-emerald-300">
              <Languages size={15} />
              <span>বাংলা ব্যাখ্যা</span>
            </div>
            <p className="text-sm text-slate-700 dark:text-slate-200">
              {activeMatch.explanationBn || getBanglaExplanationForMatch(activeMatch)}
            </p>
          </div>

          {activeMatch.replacements?.length > 0 && (
            <div className="mt-4">
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Suggestions
              </p>
              <div className="flex flex-wrap gap-2">
                {activeMatch.replacements.slice(0, 8).map((replacement, index) => (
                  <button
                    key={`${replacement.value}-${index}`}
                    type="button"
                    onClick={() => applyCorrection(activeMatch, replacement.value)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100 dark:border-emerald-700/40 dark:bg-emerald-950/50 dark:text-emerald-300"
                  >
                    <span>{replacement.value}</span>
                    {index === 0 && <Check size={14} />}
                  </button>
                ))}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => ignoreMatch(activeMatch)}
            className="mt-4 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white"
          >
            Ignore this issue
          </button>
        </section>
      )}

      {/* Results Summary */}
      {checked && (
        <section className="space-y-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-[#111827]">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Writing Report
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Tap an underlined word or issue below to apply fixes
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setMatches([]);
                  setIgnored([]);
                  setActiveMatch(null);
                  setChecked(false);
                  editor?.commands.setGrammarMatches([]);
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white"
              >
                <RotateCcw size={13} />
                Reset
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-xl bg-slate-50 p-2.5 text-center dark:bg-slate-800/80">
                <div className="text-xl font-extrabold text-slate-900 dark:text-white">
                  {visibleMatches.length}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Total issues</div>
              </div>

              <div className="rounded-xl bg-red-50 p-2.5 text-center dark:bg-red-500/10">
                <div className="text-xl font-extrabold text-red-600 dark:text-red-400">
                  {spellingErrors.length}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Spelling</div>
              </div>

              <div className="rounded-xl bg-orange-50 p-2.5 text-center dark:bg-orange-500/10">
                <div className="text-xl font-extrabold text-orange-600 dark:text-orange-400">
                  {grammarErrors.length}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Grammar</div>
              </div>

              <div className="rounded-xl bg-violet-50 p-2.5 text-center dark:bg-violet-500/10">
                <div className="text-xl font-extrabold text-violet-600 dark:text-violet-400">
                  {meaningErrors.length}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Meaning</div>
              </div>
            </div>

            {visibleMatches.length > 0 && (
              <button
                type="button"
                onClick={applyAll}
                disabled={!visibleMatches.some((match) => match.replacements?.length)}
                className="mt-3.5 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#0E6B3B] py-2.5 text-sm font-bold text-white transition hover:bg-[#0B552F] disabled:opacity-40"
              >
                <Check size={16} />
                Apply All Corrections
              </button>
            )}
          </div>

          {noIssues && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-center text-emerald-800 dark:border-emerald-900/40 dark:bg-emerald-950/30 dark:text-emerald-300">
              <CheckCircle2 size={22} className="mx-auto mb-1" />
              <p className="text-sm font-bold">Great! No issues found.</p>
            </div>
          )}

          {visibleMatches.map((match, index) => (
            <button
              key={`${match.offset}-${match.rule?.id}-${index}`}
              type="button"
              onClick={() => {
                setActiveMatch(match);
                document
                  .getElementById("writing-suggestion-panel")
                  ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
              }}
              className="w-full rounded-xl border border-slate-200 bg-white p-3.5 text-left transition hover:border-emerald-400 dark:border-slate-800 dark:bg-[#111827]"
            >
              <div className="flex items-center justify-between">
                <span
                  className={`text-[11px] font-extrabold uppercase tracking-wider ${
                    match.rule?.issueType === "misspelling"
                      ? "text-red-600 dark:text-red-400"
                      : match.rule?.issueType === "meaning"
                        ? "text-violet-600 dark:text-violet-400"
                        : "text-orange-600 dark:text-orange-400"
                  }`}
                >
                  {match.rule?.issueType === "misspelling"
                    ? "SPELLING"
                    : match.rule?.issueType === "meaning"
                      ? "MEANING & CLARITY"
                      : "GRAMMAR"}
                </span>
                <ChevronDown size={16} className="text-slate-400" />
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                <span className="font-semibold text-red-600 line-through dark:text-red-400">
                  {getOriginal(match)}
                </span>
                <ArrowRight size={14} className="text-slate-400" />
                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                  {match.replacements?.[0]?.value || "Review"}
                </span>
              </div>

              <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">{match.message}</p>
            </button>
          ))}
        </section>
      )}
    </div>
  );
});
