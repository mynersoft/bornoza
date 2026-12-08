import React, { useState } from "react";
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileText,
  HelpCircle,
  Image as ImageIcon,
  Link2,
  Loader2,
  Music,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  Video,
} from "lucide-react";
import { adminApi } from "../../lib/adminApi";
import type { AdminV1Attachment, AdminV1DailyLessonDetail } from "../../types/admin";

export interface DailyLessonFormState {
  dayNumber: number;
  orderInDay: number;
  title: string;
  summary: string;
  estimatedMinutes: number;
  textContent: string;
  isFreePreview: boolean;
  isPublished: boolean;
  attachments: AdminV1Attachment[];
  grammarTopic: AdminV1DailyLessonDetail["grammarTopic"];
  vocabularyItems: AdminV1DailyLessonDetail["vocabularyItems"];
  quizQuestions: AdminV1DailyLessonDetail["quizQuestions"];
}

interface DailyLessonEditorFieldsProps {
  form: DailyLessonFormState;
  onChange: React.Dispatch<React.SetStateAction<DailyLessonFormState>>;
  onError: (msg: string) => void;
}

const ATTACHMENT_BADGE: Record<AdminV1Attachment["type"], string> = {
  video: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300",
  pdf: "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
  image: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  audio: "bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300",
  link: "bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300",
};

function AttachmentIcon({ type }: { type: AdminV1Attachment["type"] }) {
  if (type === "video") return <Video className="h-3.5 w-3.5" />;
  if (type === "pdf") return <FileText className="h-3.5 w-3.5" />;
  if (type === "image") return <ImageIcon className="h-3.5 w-3.5" />;
  if (type === "audio") return <Music className="h-3.5 w-3.5" />;
  return <Link2 className="h-3.5 w-3.5" />;
}

export function DailyLessonEditorFields({
  form,
  onChange,
  onError,
}: DailyLessonEditorFieldsProps) {
  const [uploadingKind, setUploadingKind] = useState<string | null>(null);
  const [linkDraft, setLinkDraft] = useState<{
    type: AdminV1Attachment["type"];
    title: string;
    url: string;
  }>({ type: "video", title: "", url: "" });

  const [showGrammar, setShowGrammar] = useState(
    Boolean(form.grammarTopic?.title || form.grammarTopic?.explanation)
  );
  const [showVocab, setShowVocab] = useState((form.vocabularyItems?.length || 0) > 0);
  const [showQuiz, setShowQuiz] = useState((form.quizQuestions?.length || 0) > 0);

  const handleUploadAttachment = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: "pdf" | "video" | "image" | "audio"
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingKind(kind);
    onError("");
    try {
      const uploaded = await adminApi.uploadV1CourseAttachment(file, kind);
      onChange((prev) => ({
        ...prev,
        attachments: [...prev.attachments, uploaded],
      }));
    } catch (err) {
      onError(err instanceof Error ? err.message : `Failed to upload ${kind}.`);
    } finally {
      setUploadingKind(null);
    }
  };

  const handleAddExternalAttachment = () => {
    const url = linkDraft.url.trim();
    if (!url) {
      onError("Please enter a valid http/https URL before adding an attachment.");
      return;
    }
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        onError("Attachment URL must start with http:// or https://.");
        return;
      }
    } catch {
      onError("Attachment URL must be a valid http:// or https:// URL.");
      return;
    }

    onError("");
    const newAtt: AdminV1Attachment = {
      attachmentId: `att_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      type: linkDraft.type,
      title: linkDraft.title.trim() || `${linkDraft.type.toUpperCase()} Resource`,
      url,
      publicId: null,
      mimeType: "",
      sizeBytes: 0,
    };
    onChange((prev) => ({
      ...prev,
      attachments: [...prev.attachments, newAtt],
    }));
    setLinkDraft({ type: linkDraft.type, title: "", url: "" });
  };

  const removeAttachment = (attachmentId: string) => {
    onChange((prev) => ({
      ...prev,
      attachments: prev.attachments.filter((a) => a.attachmentId !== attachmentId),
    }));
  };

  return (
    <div className="min-w-0 space-y-4">
      <div className="min-w-0 space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-700 dark:bg-slate-900/60">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-bold text-slate-900 dark:text-white">
              Media & Resources ({form.attachments.length})
            </p>
            <p className="text-[11px] text-slate-500">
              Upload video, PDF, image, or audio files—or attach external URLs.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { kind: "video", label: "Video", accept: "video/*" },
                { kind: "pdf", label: "PDF", accept: "application/pdf,.pdf" },
                { kind: "image", label: "Image", accept: "image/*" },
                { kind: "audio", label: "Audio", accept: "audio/*" },
              ] as const
            ).map(({ kind, label, accept }) => {
              const busy = uploadingKind === kind;
              return (
                <label
                  key={kind}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold hover:border-emerald-400 hover:bg-emerald-50 dark:border-slate-700 dark:bg-slate-800 ${
                    busy || uploadingKind !== null ? "pointer-events-none opacity-60" : ""
                  }`}
                >
                  {busy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" />
                  )}
                  + {label}
                  <input
                    type="file"
                    accept={accept}
                    disabled={uploadingKind !== null}
                    onChange={(e) => handleUploadAttachment(e, kind)}
                    className="hidden"
                  />
                </label>
              );
            })}
          </div>
        </div>

        <div className="grid gap-2 sm:grid-cols-12">
          <select
            value={linkDraft.type}
            onChange={(e) =>
              setLinkDraft((d) => ({
                ...d,
                type: e.target.value as AdminV1Attachment["type"],
              }))
            }
            className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold sm:col-span-2 dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="video">Video</option>
            <option value="pdf">PDF</option>
            <option value="image">Image</option>
            <option value="audio">Audio</option>
            <option value="link">Link</option>
          </select>
          <input
            value={linkDraft.title}
            onChange={(e) => setLinkDraft((d) => ({ ...d, title: e.target.value }))}
            placeholder="Title (optional)"
            className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:col-span-3 dark:border-slate-700 dark:bg-slate-900"
          />
          <input
            type="url"
            value={linkDraft.url}
            onChange={(e) => setLinkDraft((d) => ({ ...d, url: e.target.value }))}
            placeholder="Paste https:// YouTube, PDF, or media URL"
            className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:col-span-5 dark:border-slate-700 dark:bg-slate-900"
          />
          <button
            type="button"
            onClick={handleAddExternalAttachment}
            className="inline-flex items-center justify-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-[#0E6B3B] hover:bg-emerald-100 sm:col-span-2 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
          >
            <Plus className="h-3.5 w-3.5" /> Add URL
          </button>
        </div>

        {form.attachments.length > 0 && (
          <div className="space-y-1.5">
            {form.attachments.map((att) => (
              <div
                key={att.attachmentId}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                      ATTACHMENT_BADGE[att.type] || ATTACHMENT_BADGE.link
                    }`}
                  >
                    <AttachmentIcon type={att.type} />
                    {att.type}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-bold text-slate-800 dark:text-slate-100">
                      {att.title || att.type.toUpperCase()}
                    </p>
                    <p className="truncate text-[10px] text-slate-400">{att.url}</p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <a
                    href={att.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Open ${att.title || att.type}`}
                    className="rounded-lg p-1.5 text-blue-600 hover:bg-blue-50 dark:text-blue-400"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => removeAttachment(att.attachmentId)}
                    aria-label={`Remove ${att.title || att.type}`}
                    className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Grammar Topic */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-700">
        <button
          type="button"
          onClick={() => setShowGrammar((s) => !s)}
          className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-bold"
        >
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-amber-500" />
            Grammar Topic {form.grammarTopic?.title ? `· ${form.grammarTopic.title}` : "(optional)"}
          </span>
          {showGrammar ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </button>
        {showGrammar && (
          <div className="space-y-2.5 border-t border-slate-200 p-3.5 dark:border-slate-700">
            <div className="grid gap-2.5 sm:grid-cols-2">
              <input
                value={form.grammarTopic.title}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    grammarTopic: { ...prev.grammarTopic, title: e.target.value },
                  }))
                }
                placeholder="Grammar rule title"
                className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
              />
              <input
                value={form.grammarTopic.formula}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    grammarTopic: { ...prev.grammarTopic, formula: e.target.value },
                  }))
                }
                placeholder="Formula (e.g. Subject + V1 + Object)"
                className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <textarea
              rows={2}
              value={form.grammarTopic.explanation}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  grammarTopic: { ...prev.grammarTopic, explanation: e.target.value },
                }))
              }
              placeholder="Grammar explanation..."
              className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
        )}
      </div>

      {/* Vocabulary Items */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-700">
        <button
          type="button"
          onClick={() => setShowVocab((s) => !s)}
          className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-bold"
        >
          <span className="inline-flex items-center gap-1.5">
            <BookOpen className="h-3.5 w-3.5 text-emerald-600" />
            Lesson Vocabulary ({form.vocabularyItems.length})
          </span>
          {showVocab ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </button>
        {showVocab && (
          <div className="space-y-2 border-t border-slate-200 p-3.5 dark:border-slate-700">
            {form.vocabularyItems.map((item, idx) => (
              <div key={idx} className="grid gap-2 rounded-xl bg-slate-50 p-2.5 sm:grid-cols-12 dark:bg-slate-900">
                <input
                  value={item.word}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      vocabularyItems: prev.vocabularyItems.map((v, i) =>
                        i === idx ? { ...v, word: e.target.value } : v
                      ),
                    }))
                  }
                  placeholder="Word *"
                  className="w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs sm:col-span-3 dark:border-slate-700 dark:bg-slate-800"
                />
                <input
                  value={item.meaningBn}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      vocabularyItems: prev.vocabularyItems.map((v, i) =>
                        i === idx ? { ...v, meaningBn: e.target.value } : v
                      ),
                    }))
                  }
                  placeholder="Bangla meaning *"
                  className="w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs sm:col-span-4 dark:border-slate-700 dark:bg-slate-800"
                />
                <input
                  value={item.exampleEn}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      vocabularyItems: prev.vocabularyItems.map((v, i) =>
                        i === idx ? { ...v, exampleEn: e.target.value } : v
                      ),
                    }))
                  }
                  placeholder="Example sentence (EN)"
                  className="w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs sm:col-span-4 dark:border-slate-700 dark:bg-slate-800"
                />
                <button
                  type="button"
                  onClick={() =>
                    onChange((prev) => ({
                      ...prev,
                      vocabularyItems: prev.vocabularyItems.filter((_, i) => i !== idx),
                    }))
                  }
                  aria-label="Remove vocabulary item"
                  className="flex items-center justify-center rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 sm:col-span-1"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                onChange((prev) => ({
                  ...prev,
                  vocabularyItems: [
                    ...prev.vocabularyItems,
                    {
                      word: "",
                      meaningBn: "",
                      pronunciation: "",
                      partOfSpeech: "noun",
                      exampleEn: "",
                      exampleBn: "",
                    },
                  ],
                }))
              }
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-[11px] font-bold hover:bg-slate-50 dark:border-slate-700"
            >
              <Plus className="h-3 w-3" /> Add Word
            </button>
          </div>
        )}
      </div>

      {/* Quiz Questions */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-700">
        <button
          type="button"
          onClick={() => setShowQuiz((s) => !s)}
          className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-bold"
        >
          <span className="inline-flex items-center gap-1.5">
            <HelpCircle className="h-3.5 w-3.5 text-blue-600" />
            Quiz Questions ({form.quizQuestions.length})
          </span>
          {showQuiz ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </button>
        {showQuiz && (
          <div className="space-y-2.5 border-t border-slate-200 p-3.5 dark:border-slate-700">
            {form.quizQuestions.map((q, idx) => (
              <div key={q.questionId || idx} className="space-y-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-900">
                <div className="flex items-center justify-between gap-2">
                  <select
                    value={q.type}
                    onChange={(e) =>
                      onChange((prev) => ({
                        ...prev,
                        quizQuestions: prev.quizQuestions.map((item, i) =>
                          i === idx
                            ? {
                                ...item,
                                type: e.target.value as "mcq" | "true_false" | "short_answer",
                              }
                            : item
                        ),
                      }))
                    }
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="mcq">MCQ</option>
                    <option value="true_false">True / False</option>
                    <option value="short_answer">Short Answer</option>
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      onChange((prev) => ({
                        ...prev,
                        quizQuestions: prev.quizQuestions.filter((_, i) => i !== idx),
                      }))
                    }
                    aria-label="Remove quiz question"
                    className="rounded-lg p-1 text-rose-500 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <input
                  value={q.prompt}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      quizQuestions: prev.quizQuestions.map((item, i) =>
                        i === idx ? { ...item, prompt: e.target.value } : item
                      ),
                    }))
                  }
                  placeholder="Question prompt *"
                  className="w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
                {q.type === "mcq" && (
                  <input
                    value={q.options.join(" | ")}
                    onChange={(e) =>
                      onChange((prev) => ({
                        ...prev,
                        quizQuestions: prev.quizQuestions.map((item, i) =>
                          i === idx
                            ? {
                                ...item,
                                options: e.target.value.split("|").map((s) => s.trim()),
                              }
                            : item
                        ),
                      }))
                    }
                    placeholder="Options separated by | (e.g. am | is | are)"
                    className="w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                )}
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    value={q.correctAnswer}
                    onChange={(e) =>
                      onChange((prev) => ({
                        ...prev,
                        quizQuestions: prev.quizQuestions.map((item, i) =>
                          i === idx ? { ...item, correctAnswer: e.target.value } : item
                        ),
                      }))
                    }
                    placeholder="Correct answer *"
                    className="w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                  <input
                    value={q.explanationBn}
                    onChange={(e) =>
                      onChange((prev) => ({
                        ...prev,
                        quizQuestions: prev.quizQuestions.map((item, i) =>
                          i === idx ? { ...item, explanationBn: e.target.value } : item
                        ),
                      }))
                    }
                    placeholder="Bangla explanation (optional)"
                    className="w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                onChange((prev) => ({
                  ...prev,
                  quizQuestions: [
                    ...prev.quizQuestions,
                    {
                      questionId: `q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
                      type: "mcq",
                      prompt: "",
                      options: ["", ""],
                      correctAnswer: "",
                      explanationBn: "",
                    },
                  ],
                }))
              }
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-[11px] font-bold hover:bg-slate-50 dark:border-slate-700"
            >
              <Plus className="h-3 w-3" /> Add Question
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
