"use client";

import { useEffect, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Highlight from "@tiptap/extension-highlight";
import TextAlign from "@tiptap/extension-text-align";
import Placeholder from "@tiptap/extension-placeholder";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Code,
  CodeXml,
  Eye,
  FileCode2,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Pencil,
  Quote,
  Redo2,
  RemoveFormatting,
  Strikethrough,
  Underline as UnderlineIcon,
  Undo2,
  Unlink,
} from "lucide-react";
import { RichHtmlContent } from "@/components/common/RichHtmlContent";
import {
  isHtmlString,
  plainTextFromHtml,
  sanitizeHtmlContent,
} from "@/lib/sanitizeHtml";

function escapeHtml(text) {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function toEditorHtml(rawValue) {
  const raw = String(rawValue || "").trim();
  if (!raw) return "";
  if (isHtmlString(raw)) {
    return sanitizeHtmlContent(raw);
  }
  // Convert legacy plain text lines cleanly so line breaks are preserved inside Tiptap
  return raw
    .replace(/\r\n/g, "\n")
    .split(/\n{2,}/)
    .map((para) => {
      const lines = para.split("\n").map((line) => escapeHtml(line));
      return `<p>${lines.join("<br>")}</p>`;
    })
    .join("");
}

function ToolbarButton({
  active = false,
  disabled = false,
  onClick,
  title,
  children,
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={title}
      aria-pressed={active}
      className={`inline-flex h-7 min-w-7 items-center justify-center rounded-lg px-1.5 text-xs font-bold transition ${
        active
          ? "bg-[#0E6B3B] text-white shadow-xs dark:bg-emerald-500 dark:text-slate-950"
          : "text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
      } disabled:cursor-not-allowed disabled:opacity-40`}
    >
      {children}
    </button>
  );
}

function ToolbarDivider() {
  return <span className="mx-0.5 h-5 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true" />;
}

export function TiptapRichTextEditor({
  value = "",
  onChange,
  placeholder = "Write formatted lesson content with headings, lists, highlights, quotes, and links...",
  maxLength = 25000,
  minHeightClass = "min-h-[190px]",
  compact = false,
}) {
  const [mode, setMode] = useState("visual"); // "visual" | "preview" | "html"
  const [linkPanelOpen, setLinkPanelOpen] = useState(false);
  const [linkInput, setLinkInput] = useState("");
  const lastEmittedRef = useRef(String(value || ""));

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        link: {
          openOnClick: false,
          autolink: true,
          defaultProtocol: "https",
          HTMLAttributes: {
            rel: "noopener noreferrer",
            target: "_blank",
          },
        },
      }),
      Highlight.configure({ multicolor: false }),
      TextAlign.configure({
        types: ["heading", "paragraph"],
      }),
      Placeholder.configure({
        placeholder,
      }),
    ],
    content: toEditorHtml(value),
    editorProps: {
      attributes: {
        class: `bornoza-prose ${minHeightClass} w-full px-3.5 py-3 text-sm focus:outline-none`,
      },
    },
    onUpdate: ({ editor: instance }) => {
      const nextHtml = instance.isEmpty ? "" : instance.getHTML();
      const clamped = maxLength > 0 ? nextHtml.slice(0, maxLength) : nextHtml;
      lastEmittedRef.current = clamped;
      onChange?.(clamped);
    },
  });

  // Sync external updates (e.g. switching lessons in modal or CSV import)
  useEffect(() => {
    if (!editor) return;
    const incoming = String(value || "");
    if (incoming === lastEmittedRef.current) return;
    lastEmittedRef.current = incoming;
    const targetHtml = toEditorHtml(incoming);
    if (editor.getHTML() !== targetHtml) {
      editor.commands.setContent(targetHtml || "", { emitUpdate: false });
    }
  }, [value, editor]);

  const activeState = useEditorState({
    editor,
    selector: (ctx) => {
      const ed = ctx.editor;
      if (!ed) {
        return {
          bold: false,
          italic: false,
          underline: false,
          strike: false,
          highlight: false,
          code: false,
          codeBlock: false,
          blockquote: false,
          bulletList: false,
          orderedList: false,
          h1: false,
          h2: false,
          h3: false,
          link: false,
          alignLeft: true,
          alignCenter: false,
          alignRight: false,
          canUndo: false,
          canRedo: false,
        };
      }
      return {
        bold: ed.isActive("bold"),
        italic: ed.isActive("italic"),
        underline: ed.isActive("underline"),
        strike: ed.isActive("strike"),
        highlight: ed.isActive("highlight"),
        code: ed.isActive("code"),
        codeBlock: ed.isActive("codeBlock"),
        blockquote: ed.isActive("blockquote"),
        bulletList: ed.isActive("bulletList"),
        orderedList: ed.isActive("orderedList"),
        h1: ed.isActive("heading", { level: 1 }),
        h2: ed.isActive("heading", { level: 2 }),
        h3: ed.isActive("heading", { level: 3 }),
        link: ed.isActive("link"),
        alignLeft: ed.isActive({ textAlign: "left" }),
        alignCenter: ed.isActive({ textAlign: "center" }),
        alignRight: ed.isActive({ textAlign: "right" }),
        canUndo: ed.can().undo(),
        canRedo: ed.can().redo(),
      };
    },
  });

  const openLinkEditor = () => {
    if (!editor) return;
    const existingHref = editor.getAttributes("link")?.href || "";
    setLinkInput(existingHref);
    setLinkPanelOpen((prev) => !prev);
  };

  const applyLink = () => {
    if (!editor) return;
    const raw = linkInput.trim();
    if (!raw) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      setLinkPanelOpen(false);
      return;
    }
    const normalized =
      /^(https?:|mailto:|tel:|\/|#)/i.test(raw) ? raw : `https://${raw}`;
    editor
      .chain()
      .focus()
      .extendMarkRange("link")
      .setLink({ href: normalized })
      .run();
    setLinkPanelOpen(false);
  };

  const handleRawHtmlChange = (nextRaw) => {
    const clamped = maxLength > 0 ? nextRaw.slice(0, maxLength) : nextRaw;
    lastEmittedRef.current = clamped;
    onChange?.(clamped);
    if (editor) {
      editor.commands.setContent(toEditorHtml(clamped), { emitUpdate: false });
    }
  };

  const plainCount = plainTextFromHtml(value).length;
  const htmlLength = String(value || "").length;
  const nearLimit = maxLength > 0 && htmlLength > maxLength * 0.9;

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white transition focus-within:border-[#0E6B3B] focus-within:ring-2 focus-within:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-900">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/90 px-2.5 py-2 dark:border-slate-800 dark:bg-slate-950/60">
        <div className="flex flex-wrap items-center gap-0.5">
          {mode === "visual" && (
            <>
              <ToolbarButton
                title="Undo"
                disabled={!editor || !activeState?.canUndo}
                onClick={() => editor?.chain().focus().undo().run()}
              >
                <Undo2 className="h-3.5 w-3.5" />
              </ToolbarButton>
              <ToolbarButton
                title="Redo"
                disabled={!editor || !activeState?.canRedo}
                onClick={() => editor?.chain().focus().redo().run()}
              >
                <Redo2 className="h-3.5 w-3.5" />
              </ToolbarButton>

              <ToolbarDivider />

              <ToolbarButton
                title="Heading 1"
                active={Boolean(activeState?.h1)}
                disabled={!editor}
                onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()}
              >
                <Heading1 className="h-3.5 w-3.5" />
              </ToolbarButton>
              <ToolbarButton
                title="Heading 2"
                active={Boolean(activeState?.h2)}
                disabled={!editor}
                onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
              >
                <Heading2 className="h-3.5 w-3.5" />
              </ToolbarButton>
              <ToolbarButton
                title="Heading 3"
                active={Boolean(activeState?.h3)}
                disabled={!editor}
                onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()}
              >
                <Heading3 className="h-3.5 w-3.5" />
              </ToolbarButton>

              <ToolbarDivider />

              <ToolbarButton
                title="Bold"
                active={Boolean(activeState?.bold)}
                disabled={!editor}
                onClick={() => editor?.chain().focus().toggleBold().run()}
              >
                <Bold className="h-3.5 w-3.5" />
              </ToolbarButton>
              <ToolbarButton
                title="Italic"
                active={Boolean(activeState?.italic)}
                disabled={!editor}
                onClick={() => editor?.chain().focus().toggleItalic().run()}
              >
                <Italic className="h-3.5 w-3.5" />
              </ToolbarButton>
              <ToolbarButton
                title="Underline"
                active={Boolean(activeState?.underline)}
                disabled={!editor}
                onClick={() => editor?.chain().focus().toggleUnderline().run()}
              >
                <UnderlineIcon className="h-3.5 w-3.5" />
              </ToolbarButton>
              <ToolbarButton
                title="Strikethrough"
                active={Boolean(activeState?.strike)}
                disabled={!editor}
                onClick={() => editor?.chain().focus().toggleStrike().run()}
              >
                <Strikethrough className="h-3.5 w-3.5" />
              </ToolbarButton>
              <ToolbarButton
                title="Highlight"
                active={Boolean(activeState?.highlight)}
                disabled={!editor}
                onClick={() => editor?.chain().focus().toggleHighlight().run()}
              >
                <Highlighter className="h-3.5 w-3.5" />
              </ToolbarButton>

              <ToolbarDivider />

              <ToolbarButton
                title="Bullet List"
                active={Boolean(activeState?.bulletList)}
                disabled={!editor}
                onClick={() => editor?.chain().focus().toggleBulletList().run()}
              >
                <List className="h-3.5 w-3.5" />
              </ToolbarButton>
              <ToolbarButton
                title="Numbered List"
                active={Boolean(activeState?.orderedList)}
                disabled={!editor}
                onClick={() => editor?.chain().focus().toggleOrderedList().run()}
              >
                <ListOrdered className="h-3.5 w-3.5" />
              </ToolbarButton>
              <ToolbarButton
                title="Blockquote / Callout"
                active={Boolean(activeState?.blockquote)}
                disabled={!editor}
                onClick={() => editor?.chain().focus().toggleBlockquote().run()}
              >
                <Quote className="h-3.5 w-3.5" />
              </ToolbarButton>
              <ToolbarButton
                title="Divider"
                disabled={!editor}
                onClick={() => editor?.chain().focus().setHorizontalRule().run()}
              >
                <Minus className="h-3.5 w-3.5" />
              </ToolbarButton>

              {!compact && (
                <>
                  <ToolbarDivider />
                  <ToolbarButton
                    title="Align Left"
                    active={Boolean(activeState?.alignLeft)}
                    disabled={!editor}
                    onClick={() => editor?.chain().focus().setTextAlign("left").run()}
                  >
                    <AlignLeft className="h-3.5 w-3.5" />
                  </ToolbarButton>
                  <ToolbarButton
                    title="Align Center"
                    active={Boolean(activeState?.alignCenter)}
                    disabled={!editor}
                    onClick={() => editor?.chain().focus().setTextAlign("center").run()}
                  >
                    <AlignCenter className="h-3.5 w-3.5" />
                  </ToolbarButton>
                  <ToolbarButton
                    title="Align Right"
                    active={Boolean(activeState?.alignRight)}
                    disabled={!editor}
                    onClick={() => editor?.chain().focus().setTextAlign("right").run()}
                  >
                    <AlignRight className="h-3.5 w-3.5" />
                  </ToolbarButton>
                </>
              )}

              <ToolbarDivider />

              <ToolbarButton
                title="Inline Code"
                active={Boolean(activeState?.code)}
                disabled={!editor}
                onClick={() => editor?.chain().focus().toggleCode().run()}
              >
                <Code className="h-3.5 w-3.5" />
              </ToolbarButton>
              <ToolbarButton
                title="Code / Example Block"
                active={Boolean(activeState?.codeBlock)}
                disabled={!editor}
                onClick={() => editor?.chain().focus().toggleCodeBlock().run()}
              >
                <FileCode2 className="h-3.5 w-3.5" />
              </ToolbarButton>
              <ToolbarButton
                title="Insert / Edit Link"
                active={Boolean(activeState?.link) || linkPanelOpen}
                disabled={!editor}
                onClick={openLinkEditor}
              >
                <Link2 className="h-3.5 w-3.5" />
              </ToolbarButton>
              {activeState?.link && (
                <ToolbarButton
                  title="Remove Link"
                  disabled={!editor}
                  onClick={() => {
                    editor?.chain().focus().unsetLink().run();
                    setLinkPanelOpen(false);
                  }}
                >
                  <Unlink className="h-3.5 w-3.5" />
                </ToolbarButton>
              )}
              <ToolbarButton
                title="Clear Formatting"
                disabled={!editor}
                onClick={() =>
                  editor?.chain().focus().unsetAllMarks().clearNodes().run()
                }
              >
                <RemoveFormatting className="h-3.5 w-3.5" />
              </ToolbarButton>
            </>
          )}

          {mode !== "visual" && (
            <span className="px-1.5 text-[11px] font-bold text-slate-500 dark:text-slate-400">
              {mode === "preview" ? "Student HTML Preview" : "Raw HTML Source"}
            </span>
          )}
        </div>

        {/* Mode Switcher */}
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setMode("visual")}
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition ${
              mode === "visual"
                ? "bg-[#0E6B3B] text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-300"
            }`}
          >
            <Pencil className="h-3 w-3" /> Edit
          </button>
          <button
            type="button"
            onClick={() => setMode("preview")}
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition ${
              mode === "preview"
                ? "bg-[#0E6B3B] text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-300"
            }`}
          >
            <Eye className="h-3 w-3" /> Preview
          </button>
          <button
            type="button"
            onClick={() => setMode("html")}
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition ${
              mode === "html"
                ? "bg-[#0E6B3B] text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-300"
            }`}
          >
            <CodeXml className="h-3 w-3" /> HTML
          </button>
        </div>
      </div>

      {/* Inline Link Input */}
      {linkPanelOpen && mode === "visual" && (
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-emerald-50/60 px-3 py-2 dark:border-slate-800 dark:bg-emerald-950/25">
          <input
            type="url"
            value={linkInput}
            onChange={(e) => setLinkInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                applyLink();
              } else if (e.key === "Escape") {
                setLinkPanelOpen(false);
              }
            }}
            placeholder="https://example.com"
            className="min-w-[180px] flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
          <button
            type="button"
            onClick={applyLink}
            className="rounded-lg bg-[#0E6B3B] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#0B552F]"
          >
            Apply Link
          </button>
          <button
            type="button"
            onClick={() => setLinkPanelOpen(false)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Body */}
      {mode === "visual" && (
        <div className="max-h-[380px] overflow-y-auto">
          <EditorContent editor={editor} />
        </div>
      )}

      {mode === "preview" && (
        <div className={`${minHeightClass} max-h-[380px] overflow-y-auto px-4 py-3`}>
          {plainCount > 0 ? (
            <RichHtmlContent content={value} />
          ) : (
            <p className="text-xs italic text-slate-400">
              Nothing to preview yet. Switch to Edit to start writing lesson content.
            </p>
          )}
        </div>
      )}

      {mode === "html" && (
        <textarea
          rows={8}
          value={value}
          onChange={(e) => handleRawHtmlChange(e.target.value)}
          placeholder="<p>Write or paste HTML content...</p>"
          className={`${minHeightClass} w-full resize-y bg-slate-950 p-3.5 font-mono text-xs text-emerald-300 focus:outline-none`}
        />
      )}

      {/* Footer Status */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-3 py-1.5 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400">
        <span>Tiptap Rich Text · Stored safely as HTML</span>
        <span className={nearLimit ? "font-bold text-amber-600 dark:text-amber-400" : ""}>
          {plainCount.toLocaleString()} chars text · {htmlLength.toLocaleString()}
          {maxLength > 0 ? ` / ${maxLength.toLocaleString()}` : ""} HTML bytes
        </span>
      </div>
    </div>
  );
}
