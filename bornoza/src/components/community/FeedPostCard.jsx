"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Heart, Loader2, MessageCircle, Pencil, Sparkles, Trash2, X } from "lucide-react";
import { ModalWrapper, StudentAvatar } from "@/components/common/UiPrimitives";
import { ClickableWordsText } from "@/components/common/WordLookupModal";
import { MAX_POST_LENGTH } from "@/lib/communityUtils";
import { PostCommentsSection } from "./PostCommentsSection";

function formatPostTime(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return "Just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86_400) return `${Math.floor(diffSec / 3600)}h ago`;
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function FeedPostCard({
  uid,
  post,
  onToggleLike,
  onSaveEdit,
  onDeletePost,
  onCommentCountChange,
  onXpUpdate,
  onWordClick,
  likePending = false,
}) {
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editContent, setEditContent] = useState(post.content);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState("");
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const editOverLimit = editContent.length > MAX_POST_LENGTH;
  const editDisabled = !editContent.trim() || editOverLimit || savingEdit;

  const handleSave = async () => {
    if (editDisabled) return;
    setSavingEdit(true);
    setEditError("");
    try {
      await onSaveEdit(post.id, editContent);
      setEditing(false);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "Could not save changes.");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await onDeletePost(post.id);
      setConfirmDeleteOpen(false);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Could not delete post.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <article className="rounded-3xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-[#131C31]">
      {/* Author Row */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {post.author?.profileUrl ? (
            <Link
              href={post.author.profileUrl}
              prefetch={false}
              aria-label={`View ${post.author?.name || "Learner"} profile`}
              className="shrink-0 rounded-full transition hover:opacity-90"
            >
              <StudentAvatar
                name={post.author?.name}
                photoUrl={post.author?.photoUrl}
                size="md"
              />
            </Link>
          ) : (
            <StudentAvatar
              name={post.author?.name}
              photoUrl={post.author?.photoUrl}
              size="md"
            />
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              {post.author?.profileUrl ? (
                <Link
                  href={post.author.profileUrl}
                  prefetch={false}
                  className="truncate font-display text-sm font-extrabold text-slate-900 transition hover:text-[#0E6B3B] hover:underline dark:text-white dark:hover:text-emerald-300"
                >
                  {post.author?.name || "Learner"}
                </Link>
              ) : (
                <p className="truncate font-display text-sm font-extrabold text-slate-900 dark:text-white">
                  {post.author?.name || "Learner"}
                </p>
              )}
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                <Sparkles className="h-2.5 w-2.5" />
                {Number(post.author?.communityXp || 0)} XP
              </span>
            </div>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              {post.author?.username ? (
                <Link
                  href={post.author.profileUrl}
                  prefetch={false}
                  className="font-semibold text-[#0E6B3B] hover:underline dark:text-emerald-400"
                >
                  @{post.author.username}
                </Link>
              ) : null}
              {post.author?.username ? " · " : ""}
              {formatPostTime(post.createdAt)}
              {post.edited ? " · Edited" : ""}
            </p>
          </div>
        </div>

        {post.isOwner && !editing && (
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setEditContent(post.content);
                setEditError("");
                setEditing(true);
              }}
              aria-label="Edit post"
              className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <Pencil className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setDeleteError("");
                setConfirmDeleteOpen(true);
              }}
              aria-label="Delete post"
              className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/40"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {/* Content or Inline Edit Mode */}
      {editing ? (
        <div className="mt-4 space-y-3">
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 transition focus-within:border-[#0E6B3B] focus-within:bg-white dark:border-slate-700 dark:bg-slate-900/60 dark:focus-within:border-emerald-500 dark:focus-within:bg-slate-900">
            <textarea
              value={editContent}
              onChange={(e) => setEditContent(e.target.value.slice(0, MAX_POST_LENGTH))}
              onPaste={(e) => e.preventDefault()}
              onDrop={(e) => e.preventDefault()}
              maxLength={MAX_POST_LENGTH}
              rows={4}
              aria-label="Edit post"
              className="min-h-[110px] w-full resize-y bg-transparent text-sm leading-relaxed text-slate-800 outline-none sm:text-[15px] dark:text-slate-100"
            />
            <div className="mt-1.5 flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <span>{editContent.length} / {MAX_POST_LENGTH}</span>
              <span>Paste disabled</span>
            </div>
          </div>

          {editError && (
            <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">{editError}</p>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={savingEdit}
              onClick={() => setEditing(false)}
              className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <X className="h-3.5 w-3.5" />
              Cancel
            </button>
            <button
              type="button"
              disabled={editDisabled}
              onClick={handleSave}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0E6B3B] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B552F] disabled:opacity-45"
            >
              {savingEdit ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              {savingEdit ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </div>
      ) : (
        <p className="mt-3.5 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-slate-800 dark:text-slate-100">
          <ClickableWordsText text={post.content} onWordClick={onWordClick} />
        </p>
      )}

      {/* Footer: Only Like & Comment controls */}
      <div className="mt-4 flex items-center gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
        <button
          type="button"
          disabled={likePending}
          onClick={() => onToggleLike(post.id)}
          aria-pressed={Boolean(post.likedByMe)}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-3.5 py-2 text-xs font-bold transition sm:text-sm ${
            post.likedByMe
              ? "bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400"
              : "bg-slate-50 text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          }`}
        >
          <Heart className={`h-4 w-4 ${post.likedByMe ? "fill-current" : ""}`} />
          <span>{post.likeCount}</span>
          <span>{post.likeCount === 1 ? "Like" : "Likes"}</span>
        </button>

        <button
          type="button"
          onClick={() => setCommentsOpen((v) => !v)}
          aria-expanded={commentsOpen}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-3.5 py-2 text-xs font-bold transition sm:text-sm ${
            commentsOpen
              ? "bg-[#E6F4EC] text-[#0E6B3B] dark:bg-[#133A29] dark:text-emerald-300"
              : "bg-slate-50 text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          }`}
        >
          <MessageCircle className="h-4 w-4" />
          <span>{post.commentCount}</span>
          <span>{post.commentCount === 1 ? "Comment" : "Comments"}</span>
        </button>
      </div>

      {/* Comments Drawer */}
      {commentsOpen && (
        <PostCommentsSection
          uid={uid}
          postId={post.id}
          onCommentCountChange={onCommentCountChange}
          onXpUpdate={onXpUpdate}
          onWordClick={onWordClick}
        />
      )}

      {/* Delete Confirmation Modal */}
      <ModalWrapper
        open={confirmDeleteOpen}
        onClose={() => !deleting && setConfirmDeleteOpen(false)}
        title="Delete Post?"
        maxWidth="max-w-sm"
      >
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Are you sure you want to delete this post and all of its comments? This action cannot be
          undone.
        </p>
        {deleteError && (
          <p className="mt-2 text-xs font-semibold text-rose-600 dark:text-rose-400">
            {deleteError}
          </p>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            disabled={deleting}
            onClick={() => setConfirmDeleteOpen(false)}
            className="min-h-[40px] rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={handleConfirmDelete}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60"
          >
            {deleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            {deleting ? "Deleting..." : "Delete"}
          </button>
        </div>
      </ModalWrapper>
    </article>
  );
}
