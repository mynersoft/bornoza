import React, { useState } from "react";
import {
  AlignLeft,
  ArrowDown,
  ArrowUp,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Loader2,
  Plus,
  Trash2,
  Upload,
  Video,
} from "lucide-react";
import { adminApi } from "../../lib/adminApi";
import type {
  AdminLessonContentBlock,
  AdminLessonContentBlockType,
} from "../../types/admin";

interface LessonContentBlocksEditorProps {
  blocks: AdminLessonContentBlock[];
  onChange: (nextBlocks: AdminLessonContentBlock[]) => void;
  onError?: (message: string) => void;
}

const BLOCK_TYPE_META: Record<
  AdminLessonContentBlockType,
  {
    label: string;
    defaultTitle: string;
    badgeClass: string;
    accept?: string;
    maxHint?: string;
  }
> = {
  video: {
    label: "Video",
    defaultTitle: "Lesson Video",
    badgeClass: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300",
    accept: "video/mp4,video/webm,video/quicktime,video/x-matroska,video/mpeg,video/*",
    maxHint: "MP4, WebM, MOV (max 100 MB) or paste Video/YouTube URL",
  },
  pdf: {
    label: "PDF",
    defaultTitle: "Worksheet PDF",
    badgeClass: "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
    accept: "application/pdf,.pdf",
    maxHint: "PDF file (max 25 MB) or paste external PDF URL",
  },
  text: {
    label: "Text",
    defaultTitle: "Lesson Notes",
    badgeClass: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
  },
  image: {
    label: "Image",
    defaultTitle: "Visual Diagram",
    badgeClass: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
    accept: "image/jpeg,image/png,image/webp,image/gif,image/*",
    maxHint: "JPG, PNG, WebP, GIF (max 10 MB) or paste image URL",
  },
};

export function createEmptyLessonBlock(
  type: AdminLessonContentBlockType,
  order = 1
): AdminLessonContentBlock {
  return {
    id: `draft_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    type,
    title: BLOCK_TYPE_META[type].defaultTitle,
    description: "",
    url: "",
    publicId: "",
    text: "",
    alt: "",
    durationSeconds: 0,
    order,
    isDownloadable: type === "pdf",
  };
}

function formatDurationHint(seconds: number): string {
  const safe = Math.max(0, Math.round(Number(seconds) || 0));
  if (!safe) return "";
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${mins}:${String(rem).padStart(2, "0")}`;
}

function BlockTypeIcon({ type }: { type: AdminLessonContentBlockType }) {
  if (type === "video") return <Video className="h-3.5 w-3.5" />;
  if (type === "pdf") return <FileText className="h-3.5 w-3.5" />;
  if (type === "image") return <ImageIcon className="h-3.5 w-3.5" />;
  return <AlignLeft className="h-3.5 w-3.5" />;
}

export function LessonContentBlocksEditor({
  blocks,
  onChange,
  onError,
}: LessonContentBlocksEditorProps) {
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);

  const renumber = (list: AdminLessonContentBlock[]) =>
    list.map((b, i) => ({ ...b, order: i + 1 }));

  const addBlock = (type: AdminLessonContentBlockType) => {
    const next = renumber([...blocks, createEmptyLessonBlock(type, blocks.length + 1)]);
    onChange(next);
  };

  const updateBlock = (index: number, patch: Partial<AdminLessonContentBlock>) => {
    const next = blocks.map((b, idx) => (idx === index ? { ...b, ...patch } : b));
    onChange(next);
  };

  const moveBlock = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= blocks.length) return;
    const copy = [...blocks];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    onChange(renumber(copy));
  };

  const removeBlock = (index: number) => {
    onChange(renumber(blocks.filter((_, idx) => idx !== index)));
  };

  const handleUploadBlockFile = async (
    index: number,
    mediaType: "video" | "pdf" | "image",
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const key = blocks[index]?.id || String(index);
    setUploadingKey(key);
    onError?.("");
    try {
      const uploaded = await adminApi.uploadCourseMedia(file, mediaType);
      const current = blocks[index];
      if (!current) return;

      const defaultMetaTitle = BLOCK_TYPE_META[mediaType].defaultTitle;
      const cleanFileTitle = file.name.replace(/\.[^.]+$/, "").trim();
      const shouldAutoTitle =
        !current.title.trim() || current.title.trim() === defaultMetaTitle;

      updateBlock(index, {
        url: uploaded.url,
        publicId: uploaded.publicId || "",
        title: shouldAutoTitle && cleanFileTitle ? cleanFileTitle.slice(0, 200) : current.title,
        ...(mediaType === "video" && uploaded.durationSeconds
          ? { durationSeconds: uploaded.durationSeconds }
          : {}),
      });
    } catch (err) {
      onError?.(err instanceof Error ? err.message : `Failed to upload ${mediaType}.`);
    } finally {
      setUploadingKey(null);
    }
  };

  return (
    <div className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <label className="block font-bold text-slate-900 dark:text-white">
            Lesson Content Blocks ({blocks.length})
          </label>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Add ordered video, PDF, text, or image blocks for this lesson.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(["video", "pdf", "text", "image"] as AdminLessonContentBlockType[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => addBlock(t)}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 transition hover:border-emerald-400 hover:bg-emerald-50 hover:text-[#0E6B3B] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-emerald-500 dark:hover:bg-emerald-950/40"
            >
              <Plus className="h-3 w-3" />
              <BlockTypeIcon type={t} />
              {BLOCK_TYPE_META[t].label}
            </button>
          ))}
        </div>
      </div>

      {blocks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 p-4 text-center text-[11px] text-slate-500 dark:border-slate-700 dark:text-slate-400">
          No content blocks added yet. Use the buttons above to add Video, PDF, Text, or Image blocks.
        </div>
      ) : (
        <div className="space-y-3">
          {blocks.map((block, index) => {
            const blockKey = block.id || `block_${index}`;
            const meta = BLOCK_TYPE_META[block.type] || BLOCK_TYPE_META.text;
            const isUploading = uploadingKey === blockKey;
            const durationHint = formatDurationHint(block.durationSeconds);

            return (
              <div
                key={blockKey}
                className="min-w-0 space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-700 dark:bg-slate-900/60"
              >
                {/* Block Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-2 dark:border-slate-800">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-slate-200 px-2 py-0.5 text-[10px] font-extrabold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      #{index + 1}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${meta.badgeClass}`}
                    >
                      <BlockTypeIcon type={block.type} />
                      {meta.label}
                    </span>
                    {block.publicId && (
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                        Uploaded
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => moveBlock(index, -1)}
                      aria-label={`Move block ${index + 1} up`}
                      className="rounded-lg p-1 text-slate-500 hover:bg-slate-200 disabled:opacity-30 dark:hover:bg-slate-800"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={index === blocks.length - 1}
                      onClick={() => moveBlock(index, 1)}
                      aria-label={`Move block ${index + 1} down`}
                      className="rounded-lg p-1 text-slate-500 hover:bg-slate-200 disabled:opacity-30 dark:hover:bg-slate-800"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeBlock(index)}
                      aria-label={`Remove block ${index + 1}`}
                      className="rounded-lg p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Common Title + Description */}
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div className="min-w-0">
                    <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      Block Title
                    </label>
                    <input
                      value={block.title}
                      maxLength={200}
                      onChange={(e) => updateBlock(index, { title: e.target.value })}
                      placeholder={meta.defaultTitle}
                      className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                  <div className="min-w-0">
                    <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      Description (optional)
                    </label>
                    <input
                      value={block.description}
                      maxLength={1000}
                      onChange={(e) => updateBlock(index, { description: e.target.value })}
                      placeholder="Short instructions or caption"
                      className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                </div>

                {/* Media URL + Upload for video / pdf / image */}
                {block.type !== "text" && (
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        {meta.label} URL *
                      </label>
                      {meta.maxHint && (
                        <span className="text-[10px] text-slate-400">{meta.maxHint}</span>
                      )}
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        type="url"
                        value={block.url}
                        onChange={(e) =>
                          updateBlock(index, {
                            url: e.target.value,
                            publicId: "",
                          })
                        }
                        placeholder="https://..."
                        className="w-full min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                      <label
                        className={`inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-bold text-[#0E6B3B] hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 ${
                          isUploading ? "pointer-events-none opacity-60" : ""
                        }`}
                      >
                        {isUploading ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Uploading...
                          </>
                        ) : (
                          <>
                            <Upload className="h-3.5 w-3.5" />
                            Upload {meta.label}
                          </>
                        )}
                        <input
                          type="file"
                          accept={meta.accept}
                          disabled={isUploading}
                          onChange={(e) =>
                            handleUploadBlockFile(
                              index,
                              block.type as "video" | "pdf" | "image",
                              e
                            )
                          }
                          className="hidden"
                        />
                      </label>
                    </div>

                    {/* Preview / Media Details */}
                    {block.type === "video" && (
                      <div className="grid gap-3 pt-1 sm:grid-cols-2">
                        <div className="min-w-0">
                          <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                            Duration (seconds) {durationHint ? `· ${durationHint}` : ""}
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={block.durationSeconds}
                            onChange={(e) =>
                              updateBlock(index, {
                                durationSeconds: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                          />
                        </div>
                        <div className="flex items-end pb-1">
                          <label className="flex items-center gap-2 text-[11px] font-bold text-slate-700 dark:text-slate-200">
                            <input
                              type="checkbox"
                              checked={block.isDownloadable}
                              onChange={(e) =>
                                updateBlock(index, { isDownloadable: e.target.checked })
                              }
                            />
                            Allow students to download video
                          </label>
                        </div>
                      </div>
                    )}

                    {block.type === "pdf" && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <label className="flex items-center gap-2 text-[11px] font-bold text-slate-700 dark:text-slate-200">
                          <input
                            type="checkbox"
                            checked={block.isDownloadable}
                            onChange={(e) =>
                              updateBlock(index, { isDownloadable: e.target.checked })
                            }
                          />
                          Allow students to download PDF
                        </label>
                        {block.url && (
                          <a
                            href={block.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:underline dark:text-blue-400"
                          >
                            <ExternalLink className="h-3 w-3" /> Open PDF URL
                          </a>
                        )}
                      </div>
                    )}

                    {block.type === "image" && (
                      <div className="space-y-2 pt-1">
                        <div className="min-w-0">
                          <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                            Image Alt Text
                          </label>
                          <input
                            value={block.alt}
                            maxLength={300}
                            onChange={(e) => updateBlock(index, { alt: e.target.value })}
                            placeholder="Describe the image for accessibility"
                            className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                          />
                        </div>
                        {/^https?:\/\//i.test(block.url.trim()) && (
                          <img
                            src={block.url}
                            alt={block.alt || block.title || "Preview"}
                            className="max-h-36 rounded-xl border border-slate-200 object-contain dark:border-slate-700"
                          />
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Text Content */}
                <div className="min-w-0">
                  <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    {block.type === "text"
                      ? "Lesson Text Content *"
                      : "Additional Notes / Transcript (optional)"}
                  </label>
                  <textarea
                    rows={block.type === "text" ? 4 : 2}
                    value={block.text}
                    onChange={(e) => updateBlock(index, { text: e.target.value })}
                    placeholder={
                      block.type === "text"
                        ? "Write lesson explanation, examples, or formatted notes..."
                        : "Optional caption, summary, or video transcript shown under the resource"
                    }
                    className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
