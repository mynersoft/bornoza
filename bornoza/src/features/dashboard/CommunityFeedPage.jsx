"use client";

import React, { useCallback, useMemo, useState } from "react";
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { Loader2, MessageSquareText, RefreshCw, Sparkles } from "lucide-react";
import { useAuth } from "@/components/providers/AuthContext";
import {
  ErrorCard,
  LoadingSkeleton,
  StatusBanner,
} from "@/components/common/UiPrimitives";
import { CreatePostComposer } from "@/components/community/CreatePostComposer";
import { FeedPostCard } from "@/components/community/FeedPostCard";
import { apiRequest } from "@/lib/apiClient";
import { SESSION_CACHE_QUERY_OPTIONS, queryKeys } from "@/lib/queryClient";

const FEED_PAGE_LIMIT = 10;

function mapFeedPages(data, updater) {
  if (!data || !Array.isArray(data.pages)) return data;
  return {
    ...data,
    pages: data.pages.map((page, index) => updater(page, index)),
  };
}

export function CommunityFeedPage() {
  const { firebaseUser, backendUser, profileDoc } = useAuth();
  const qc = useQueryClient();
  const uid = firebaseUser?.uid || "anon";
  const feedKey = useMemo(() => queryKeys.communityFeed(uid), [uid]);

  const [actionError, setActionError] = useState("");
  const [pendingLikePostIds, setPendingLikePostIds] = useState(() => new Set());

  const displayName =
    backendUser?.name || profileDoc?.displayName || firebaseUser?.displayName || "Learner";
  const photoUrl = backendUser?.photoUrl || firebaseUser?.photoURL || null;

  const {
    data,
    isLoading,
    isFetching,
    isFetchingNextPage,
    hasNextPage,
    error,
    fetchNextPage,
    refetch,
  } = useInfiniteQuery({
    queryKey: feedKey,
    initialPageParam: 1,
    queryFn: ({ pageParam = 1, signal }) =>
      apiRequest(`/api/v1/community/posts?page=${pageParam}&limit=${FEED_PAGE_LIMIT}`, {
        signal,
      }),
    getNextPageParam: (lastPage) =>
      lastPage?.hasMore ? Number(lastPage.page || 1) + 1 : undefined,
    enabled: Boolean(firebaseUser?.uid),
    ...SESSION_CACHE_QUERY_OPTIONS,
    refetchOnMount: true,
  });

  const posts = useMemo(() => {
    const pages = data?.pages || [];
    const seen = new Set();
    const list = [];
    for (const page of pages) {
      for (const item of page?.items || []) {
        if (!item?.id || seen.has(item.id)) continue;
        seen.add(item.id);
        list.push(item);
      }
    }
    return list;
  }, [data]);

  const createPostMutation = useMutation({
    mutationFn: (content) =>
      apiRequest("/api/v1/community/posts", {
        method: "POST",
        body: { content },
      }),
    onSuccess: (res) => {
      const created = res?.post;
      if (!created) return;
      qc.setQueryData(feedKey, (old) => {
        if (!old || !Array.isArray(old.pages) || old.pages.length === 0) {
          return {
            pages: [{ items: [created], page: 1, limit: FEED_PAGE_LIMIT, hasMore: false, total: 1 }],
            pageParams: [1],
          };
        }
        return mapFeedPages(old, (page, index) => {
          if (index !== 0) return page;
          const existing = (page.items || []).filter((item) => item.id !== created.id);
          return {
            ...page,
            items: [created, ...existing],
            total: typeof page.total === "number" ? page.total + 1 : existing.length + 1,
          };
        });
      });
    },
  });

  const editPostMutation = useMutation({
    mutationFn: ({ postId, content }) =>
      apiRequest(`/api/v1/community/posts/${postId}`, {
        method: "PATCH",
        body: { content },
      }),
    onSuccess: (res) => {
      const updated = res?.post;
      if (!updated?.id) return;
      qc.setQueryData(feedKey, (old) =>
        mapFeedPages(old, (page) => ({
          ...page,
          items: (page.items || []).map((item) =>
            item.id === updated.id ? { ...item, ...updated } : item
          ),
        }))
      );
    },
  });

  const deletePostMutation = useMutation({
    mutationFn: (postId) =>
      apiRequest(`/api/v1/community/posts/${postId}`, {
        method: "DELETE",
      }),
    onSuccess: (_res, postId) => {
      qc.setQueryData(feedKey, (old) =>
        mapFeedPages(old, (page) => ({
          ...page,
          items: (page.items || []).filter((item) => item.id !== postId),
          total: typeof page.total === "number" ? Math.max(0, page.total - 1) : undefined,
        }))
      );
      qc.removeQueries({ queryKey: queryKeys.communityComments(uid, postId) });
    },
  });

  const likeMutation = useMutation({
    mutationFn: (postId) =>
      apiRequest(`/api/v1/community/posts/${postId}/like`, {
        method: "POST",
      }),
    onMutate: async (postId) => {
      setActionError("");
      setPendingLikePostIds((prev) => {
        const next = new Set(prev);
        next.add(postId);
        return next;
      });

      await qc.cancelQueries({ queryKey: feedKey });
      const previous = qc.getQueryData(feedKey);

      qc.setQueryData(feedKey, (old) =>
        mapFeedPages(old, (page) => ({
          ...page,
          items: (page.items || []).map((item) => {
            if (item.id !== postId) return item;
            const nextLiked = !item.likedByMe;
            const nextCount = Math.max(0, (item.likeCount || 0) + (nextLiked ? 1 : -1));
            return {
              ...item,
              likedByMe: nextLiked,
              likeCount: nextCount,
            };
          }),
        }))
      );

      return { previous, postId };
    },
    onError: (err, _postId, context) => {
      if (context?.previous) {
        qc.setQueryData(feedKey, context.previous);
      }
      setActionError(
        err instanceof Error ? err.message : "Could not update like. Please try again."
      );
    },
    onSuccess: (res, postId) => {
      if (typeof res?.likedByMe !== "boolean" || typeof res?.likeCount !== "number") return;
      qc.setQueryData(feedKey, (old) =>
        mapFeedPages(old, (page) => ({
          ...page,
          items: (page.items || []).map((item) =>
            item.id === postId
              ? { ...item, likedByMe: res.likedByMe, likeCount: res.likeCount }
              : item
          ),
        }))
      );
    },
    onSettled: (_data, _err, postId) => {
      setPendingLikePostIds((prev) => {
        const next = new Set(prev);
        next.delete(postId);
        return next;
      });
    },
  });

  const handleToggleLike = useCallback(
    (postId) => {
      if (!postId || pendingLikePostIds.has(postId)) return;
      likeMutation.mutate(postId);
    },
    [likeMutation, pendingLikePostIds]
  );

  const handleSaveEdit = useCallback(
    (postId, content) => editPostMutation.mutateAsync({ postId, content }),
    [editPostMutation]
  );

  const handleDeletePost = useCallback(
    (postId) => deletePostMutation.mutateAsync(postId),
    [deletePostMutation]
  );

  const handleCommentCountChange = useCallback(
    (postId, nextCount) => {
      qc.setQueryData(feedKey, (old) =>
        mapFeedPages(old, (page) => ({
          ...page,
          items: (page.items || []).map((item) =>
            item.id === postId ? { ...item, commentCount: Math.max(0, nextCount) } : item
          ),
        }))
      );
    },
    [qc, feedKey]
  );

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {/* Header Banner */}
      <header className="rounded-3xl border border-emerald-200/80 bg-gradient-to-r from-[#ECFDF5] via-white to-[#EFF6FF] p-5 shadow-xs dark:border-emerald-900/50 dark:from-[#0C2920] dark:via-[#111C30] dark:to-[#13223D]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0E6B3B] px-3 py-1 text-[11px] font-extrabold text-white">
              <Sparkles className="h-3.5 w-3.5" />
              English Writing Practice
            </span>
            <h1 className="mt-2 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
              Student Community
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300 sm:text-sm">
              Type directly or scan your English notebook, polish grammar with Writing Assistant, and
              learn with fellow students.
            </p>
          </div>

          <button
            type="button"
            disabled={isFetching}
            onClick={() => refetch()}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 shadow-2xs transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching && !isLoading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </header>

      {/* Post Composer */}
      <CreatePostComposer
        displayName={displayName}
        photoUrl={photoUrl}
        submitting={createPostMutation.isPending}
        onSubmitPost={(content) => createPostMutation.mutateAsync(content)}
      />

      {actionError && (
        <StatusBanner
          tone="error"
          message={actionError}
          onDismiss={() => setActionError("")}
        />
      )}

      {/* Feed List */}
      {isLoading ? (
        <LoadingSkeleton rows={3} />
      ) : error ? (
        <ErrorCard
          message={
            error instanceof Error
              ? error.message
              : "Could not load community posts. Please try again."
          }
          onRetry={() => refetch()}
        />
      ) : posts.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-slate-200 bg-white px-6 py-12 text-center shadow-xs dark:border-slate-800 dark:bg-[#131C31]">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E6F4EC] text-[#0E6B3B] dark:bg-[#133A29] dark:text-emerald-300">
            <MessageSquareText className="h-6 w-6" />
          </div>
          <h2 className="mt-3 font-display text-lg font-extrabold text-slate-900 dark:text-white">
            No writing posts yet
          </h2>
          <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
            Be the first student to write a short English paragraph or scan handwritten notes above!
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {posts.map((post) => (
            <FeedPostCard
              key={post.id}
              uid={uid}
              post={post}
              likePending={pendingLikePostIds.has(post.id)}
              onToggleLike={handleToggleLike}
              onSaveEdit={handleSaveEdit}
              onDeletePost={handleDeletePost}
              onCommentCountChange={handleCommentCountChange}
            />
          ))}

          {hasNextPage && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                disabled={isFetchingNextPage}
                onClick={() => fetchNextPage()}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-6 py-2.5 text-sm font-bold text-slate-700 shadow-2xs transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-[#131C31] dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {isFetchingNextPage ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Loading more posts...
                  </>
                ) : (
                  "Load More Posts"
                )}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
