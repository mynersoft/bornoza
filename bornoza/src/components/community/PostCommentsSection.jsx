"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Loader2, RefreshCw, Send, Trash2 } from "lucide-react";
import { StudentAvatar } from "@/components/common/UiPrimitives";
import { ClickableWordsText } from "@/components/common/WordLookupModal";
import { apiRequest } from "@/lib/apiClient";
import { MAX_COMMENT_LENGTH } from "@/lib/communityUtils";
import { queryClient, queryKeys, SESSION_CACHE_QUERY_OPTIONS } from "@/lib/queryClient";

function formatShortTime(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return "Just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86_400) return `${Math.floor(diffSec / 3600)}h ago`;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function PostCommentsSection({
  uid,
  postId,
  onCommentCountChange,
  onXpUpdate,
  onWordClick,
}) {
  const [draft, setDraft] = useState("");
  const [actionError, setActionError] = useState("");

  const commentsQuery = useQuery({
    queryKey: queryKeys.communityComments(uid, postId),
    queryFn: ({ signal }) =>
      apiRequest(`/api/v1/community/posts/${postId}/comments?page=1&limit=30`, { signal }),
    enabled: Boolean(postId),
    ...SESSION_CACHE_QUERY_OPTIONS,
  });

  const addCommentMutation = useMutation({
    mutationFn: (content) =>
      apiRequest(`/api/v1/community/posts/${postId}/comments`, {
        method: "POST",
        body: { content },
      }),
    onSuccess: (res) => {
      setDraft("");
      setActionError("");
      queryClient.setQueryData(queryKeys.communityComments(uid, postId), (old) => {
        if (!old) return { items: [res.comment], page: 1, limit: 30, total: 1, hasMore: false };
        return {
          ...old,
          items: [...(old.items || []), res.comment],
          total: res.commentCount ?? (old.total || 0) + 1,
        };
      });
      onCommentCountChange?.(postId, res.commentCount);
      if (res?.xpSummary) {
        onXpUpdate?.(res.xpSummary);
      }
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : "Could not post comment.");
    },
  });

  const deleteCommentMutation = useMutation({
    mutationFn: (commentId) =>
      apiRequest(`/api/v1/community/posts/${postId}/comments/${commentId}`, {
        method: "DELETE",
      }),
    onSuccess: (res) => {
      setActionError("");
      queryClient.setQueryData(queryKeys.communityComments(uid, postId), (old) => {
        if (!old) return old;
        const nextItems = (old.items || []).filter((c) => c.id !== res.commentId);
        return {
          ...old,
          items: nextItems,
          total: res.commentCount ?? nextItems.length,
        };
      });
      onCommentCountChange?.(postId, res.commentCount);
      if (res?.xpSummary) {
        onXpUpdate?.(res.xpSummary);
      }
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : "Could not delete comment.");
    },
  });

  const trimmed = draft.trim();
  const overLimit = draft.length > MAX_COMMENT_LENGTH;
  const comments = commentsQuery.data?.items || [];

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!trimmed || overLimit || addCommentMutation.isPending) return;
    addCommentMutation.mutate(draft);
  };

  return (
    <div className="mt-3 border-t border-slate-100 pt-3.5 dark:border-slate-800">
      {commentsQuery.isLoading ? (
        <div className="space-y-2 py-2">
          <div className="h-12 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800/70" />
          <div className="h-12 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800/70" />
        </div>
      ) : commentsQuery.isError ? (
        <div className="flex items-center justify-between rounded-2xl bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:bg-rose-950/30 dark:text-rose-300">
          <span>Could not load comments.</span>
          <button
            type="button"
            onClick={() => void commentsQuery.refetch()}
            className="inline-flex items-center gap-1 font-bold underline"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      ) : comments.length === 0 ? (
        <p className="py-1 text-xs text-slate-500 dark:text-slate-400">
          No comments yet. Write an encouraging comment in English.
        </p>
      ) : (
        <div className="space-y-2.5">
          {comments.map((comment) => {
            const deletingThis =
              deleteCommentMutation.isPending && deleteCommentMutation.variables === comment.id;
            return (
              <div
                key={comment.id}
                className="flex items-start gap-2.5 rounded-2xl bg-slate-50 px-3 py-2.5 dark:bg-slate-900/70"
              >
                {comment.author?.profileUrl ? (
                  <Link href={comment.author.profileUrl} prefetch={false} className="shrink-0">
                    <StudentAvatar
                      name={comment.author?.name}
                      photoUrl={comment.author?.photoUrl}
                      size="xs"
                    />
                  </Link>
                ) : (
                  <StudentAvatar
                    name={comment.author?.name}
                    photoUrl={comment.author?.photoUrl}
                    size="xs"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      {comment.author?.profileUrl ? (
                        <Link
                          href={comment.author.profileUrl}
                          prefetch={false}
                          className="truncate text-xs font-bold text-slate-900 hover:text-[#0E6B3B] hover:underline dark:text-white dark:hover:text-emerald-300"
                        >
                          {comment.author?.name || "Learner"}
                        </Link>
                      ) : (
                        <span className="truncate text-xs font-bold text-slate-900 dark:text-white">
                          {comment.author?.name || "Learner"}
                        </span>
                      )}
                      <span className="rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                        {Number(comment.author?.communityXp || 0)} XP
                      </span>
                      <span className="shrink-0 text-[11px] text-slate-400">
                        {formatShortTime(comment.createdAt)}
                      </span>
                    </div>
                    {comment.isOwner && (
                      <button
                        type="button"
                        disabled={deletingThis}
                        onClick={() => deleteCommentMutation.mutate(comment.id)}
                        aria-label="Delete comment"
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50 dark:hover:bg-rose-950/40"
                      >
                        {deletingThis ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                  <p className="mt-0.5 whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-700 sm:text-sm dark:text-slate-200">
                    <ClickableWordsText text={comment.content} onWordClick={onWordClick} />
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {actionError && (
        <p className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">{actionError}</p>
      )}

      <form onSubmit={handleSubmit} className="mt-3 space-y-1.5">
        <div className="flex items-end gap-2">
          <textarea
            rows={1}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              if (actionError) setActionError("");
            }}
            maxLength={MAX_COMMENT_LENGTH + 40}
            placeholder="Write a helpful comment in English..."
            className="min-h-[42px] flex-1 resize-none rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-900 outline-none focus:border-[#0E6B3B] sm:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
          <button
            type="submit"
            disabled={!trimmed || overLimit || addCommentMutation.isPending}
            aria-label="Send comment"
            className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-2xl bg-[#0E6B3B] text-white transition hover:bg-[#0B552F] disabled:opacity-40"
          >
            {addCommentMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </button>
        </div>
        <div className="flex justify-end px-1 text-[11px]">
          <span
            className={
              overLimit
                ? "font-bold text-rose-600 dark:text-rose-400"
                : "text-slate-400"
            }
          >
            {draft.length} / {MAX_COMMENT_LENGTH}
          </span>
        </div>
      </form>
    </div>
  );
}
