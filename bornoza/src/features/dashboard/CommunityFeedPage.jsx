"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  Award,
  ExternalLink,
  Flame,
  Loader2,
  MessageSquareText,
  RefreshCw,
  Sparkles,
  Trophy,
} from "lucide-react";
import { useAuth } from "@/components/providers/AuthContext";
import {
  ErrorCard,
  LoadingSkeleton,
  StatusBanner,
  StudentAvatar,
} from "@/components/common/UiPrimitives";
import { WordLookupModal, useWordLookup } from "@/components/common/WordLookupModal";
import { CreatePostComposer } from "@/components/community/CreatePostComposer";
import { FeedPostCard } from "@/components/community/FeedPostCard";
import { apiRequest } from "@/lib/apiClient";
import {
  COMMUNITY_XP_RULES,
  buildStudentProfilePath,
  getCommunityLevelInfo,
} from "@/lib/communityUtils";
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
  const leaderboardKey = useMemo(() => queryKeys.communityLeaderboard(uid), [uid]);

  const [activeTab, setActiveTab] = useState("feed");
  const [actionError, setActionError] = useState("");
  const [pendingLikePostIds, setPendingLikePostIds] = useState(() => new Set());
  const {
    lookupWord,
    lookupLoading,
    savingWord,
    saveFeedback,
    handleWordClick,
    closeLookup,
    handleSaveWordToBookmark,
  } = useWordLookup({ uid });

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

  const leaderboardQuery = useQuery({
    queryKey: leaderboardKey,
    queryFn: ({ signal }) => apiRequest("/api/v1/community/leaderboard?limit=25", { signal }),
    enabled: Boolean(firebaseUser?.uid && activeTab === "leaderboard"),
    ...SESSION_CACHE_QUERY_OPTIONS,
    refetchOnMount: true,
  });

  useEffect(() => {
    const lbItems = leaderboardQuery.data?.items;
    const lbProfile = leaderboardQuery.data?.myProfile;
    if (!lbItems?.length && !lbProfile) return;
    const xpByAuthorId = new Map();
    for (const entry of lbItems || []) {
      if (entry?.id) {
        xpByAuthorId.set(entry.id, {
          xp: Number(entry.communityXp || 0),
          level: entry.communityLevel,
        });
      }
    }
    if (lbProfile?.id) {
      xpByAuthorId.set(lbProfile.id, {
        xp: Number(lbProfile.communityXp || 0),
        level: lbProfile.communityLevel,
      });
    }
    if (xpByAuthorId.size === 0) return;

    qc.setQueryData(feedKey, (old) =>
      mapFeedPages(old, (page, index) => ({
        ...page,
        ...(index === 0 && lbProfile ? { myProfile: lbProfile } : {}),
        items: (page.items || []).map((item) => {
          const fresh = item?.author?.id ? xpByAuthorId.get(item.author.id) : null;
          if (!fresh || fresh.xp === Number(item.author.communityXp || 0)) return item;
          return {
            ...item,
            author: {
              ...item.author,
              communityXp: fresh.xp,
              communityLevel: fresh.level || getCommunityLevelInfo(fresh.xp),
            },
          };
        }),
      }))
    );
  }, [feedKey, leaderboardQuery.data, qc]);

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

  const myProfile = useMemo(() => {
    const pageProfile = data?.pages?.[0]?.myProfile;
    if (pageProfile) return pageProfile;
    const xp = Math.max(0, Number(backendUser?.communityXp || 0));
    const username = backendUser?.username || null;
    return {
      id: backendUser?.id || "",
      name: displayName,
      username,
      profileUrl: buildStudentProfilePath(username),
      photoUrl,
      communityXp: xp,
      communityLevel: backendUser?.communityLevel || getCommunityLevelInfo(xp),
      communityStats: backendUser?.communityStats || {
        postsCount: 0,
        commentsCount: 0,
        likesGivenCount: 0,
        likesReceivedCount: 0,
      },
    };
  }, [backendUser, data, displayName, photoUrl]);

  const applyXpSummary = useCallback(
    (xpSummary, extraPostAuthor = null) => {
      if (xpSummary) {
        qc.setQueryData(feedKey, (old) =>
          mapFeedPages(old, (page, index) => ({
            ...page,
            ...(index === 0 ? { myProfile: xpSummary } : {}),
            items: (page.items || []).map((item) => {
              if (item.author?.id && item.author.id === xpSummary.id) {
                return {
                  ...item,
                  author: {
                    ...item.author,
                    name: xpSummary.name || item.author.name,
                    username: xpSummary.username || item.author.username,
                    profileUrl: xpSummary.profileUrl || item.author.profileUrl,
                    communityXp: xpSummary.communityXp,
                    communityLevel: xpSummary.communityLevel,
                  },
                };
              }
              if (extraPostAuthor && item.id === extraPostAuthor.postId && extraPostAuthor.authorXp !== null) {
                return {
                  ...item,
                  author: {
                    ...item.author,
                    communityXp: extraPostAuthor.authorXp,
                    communityLevel: getCommunityLevelInfo(extraPostAuthor.authorXp),
                  },
                };
              }
              return item;
            }),
          }))
        );
      } else if (extraPostAuthor && extraPostAuthor.authorXp !== null) {
        qc.setQueryData(feedKey, (old) =>
          mapFeedPages(old, (page) => ({
            ...page,
            items: (page.items || []).map((item) =>
              item.id === extraPostAuthor.postId
                ? {
                    ...item,
                    author: {
                      ...item.author,
                      communityXp: extraPostAuthor.authorXp,
                      communityLevel: getCommunityLevelInfo(extraPostAuthor.authorXp),
                    },
                  }
                : item
            ),
          }))
        );
      }
      void qc.invalidateQueries({ queryKey: leaderboardKey });
      void qc.invalidateQueries({ queryKey: ["user", uid, "community", "profile"] });
    },
    [feedKey, leaderboardKey, qc, uid]
  );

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
            pages: [
              {
                items: [created],
                page: 1,
                limit: FEED_PAGE_LIMIT,
                hasMore: false,
                total: 1,
                myProfile: res?.xpSummary || null,
              },
            ],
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
      if (res?.xpSummary) {
        applyXpSummary(res.xpSummary);
      }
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
    onSuccess: (res, postId) => {
      qc.setQueryData(feedKey, (old) =>
        mapFeedPages(old, (page) => ({
          ...page,
          items: (page.items || []).filter((item) => item.id !== postId),
          total: typeof page.total === "number" ? Math.max(0, page.total - 1) : undefined,
        }))
      );
      qc.removeQueries({ queryKey: queryKeys.communityComments(uid, postId) });
      if (res?.xpSummary) {
        applyXpSummary(res.xpSummary);
      }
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
      applyXpSummary(res?.xpSummary || null, {
        postId,
        authorXp: typeof res?.authorXp === "number" ? res.authorXp : null,
      });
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

  const levelInfo = myProfile.communityLevel || getCommunityLevelInfo(myProfile.communityXp);
  const myStats = myProfile.communityStats || {};
  const myProfileUrl = myProfile.profileUrl || buildStudentProfilePath(myProfile.username);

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
              Write in English, polish grammar &amp; meaning with Writing Assistant, earn XP, and
              tap any word in a post for its Bangla meaning.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {myProfileUrl && (
              <Link
                href={myProfileUrl}
                prefetch={false}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl border border-emerald-200 bg-white px-3.5 py-2 text-xs font-bold text-[#0E6B3B] shadow-2xs transition hover:bg-emerald-50 dark:border-emerald-800/70 dark:bg-slate-900 dark:text-emerald-300 dark:hover:bg-slate-800"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                My Profile
              </Link>
            )}
            <button
              type="button"
              disabled={activeTab === "feed" ? isFetching : leaderboardQuery.isFetching}
              onClick={() =>
                activeTab === "feed" ? refetch() : leaderboardQuery.refetch()
              }
              className="inline-flex min-h-[42px] items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 shadow-2xs transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  (activeTab === "feed"
                    ? isFetching && !isLoading
                    : leaderboardQuery.isFetching && !leaderboardQuery.isLoading)
                    ? "animate-spin"
                    : ""
                }`}
              />
              Refresh
            </button>
          </div>
        </div>
      </header>

      {/* Community XP Score Card */}
      <section className="rounded-3xl border border-amber-200/80 bg-gradient-to-br from-amber-50/90 via-white to-emerald-50/60 p-4 shadow-xs sm:p-5 dark:border-amber-900/40 dark:from-[#211C12] dark:via-[#131C31] dark:to-[#0F231E]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-500 text-white shadow-xs">
              <Trophy className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                  {myProfile.communityXp} XP
                </span>
                <span className="rounded-full bg-[#0E6B3B] px-2.5 py-0.5 text-[11px] font-extrabold text-white">
                  Lvl {levelInfo.level} · {levelInfo.title}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                {levelInfo.nextThreshold
                  ? `${levelInfo.xpToNext} XP more to reach ${levelInfo.nextTitle}`
                  : "Top Community Rank achieved!"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
            <span className="rounded-xl bg-white/90 px-2.5 py-1 text-slate-700 shadow-2xs dark:bg-slate-900/80 dark:text-slate-200">
              Post +{COMMUNITY_XP_RULES.POST_CREATED} XP
            </span>
            <span className="rounded-xl bg-white/90 px-2.5 py-1 text-slate-700 shadow-2xs dark:bg-slate-900/80 dark:text-slate-200">
              Comment +{COMMUNITY_XP_RULES.COMMENT_CREATED} XP
            </span>
            <span className="rounded-xl bg-white/90 px-2.5 py-1 text-slate-700 shadow-2xs dark:bg-slate-900/80 dark:text-slate-200">
              Like +{COMMUNITY_XP_RULES.LIKE_GIVEN} XP
            </span>
            <span className="rounded-xl bg-white/90 px-2.5 py-1 text-slate-700 shadow-2xs dark:bg-slate-900/80 dark:text-slate-200">
              Got Like +{COMMUNITY_XP_RULES.LIKE_RECEIVED} XP
            </span>
          </div>
        </div>

        <div className="mt-3">
          <div className="h-2 w-full overflow-hidden rounded-full bg-amber-100 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-500 to-[#0E6B3B] transition-all duration-300"
              style={{ width: `${levelInfo.progressPercent}%` }}
            />
          </div>
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
            <div className="flex flex-wrap gap-3">
              <span>
                <strong>{myStats.postsCount || 0}</strong> Posts
              </span>
              <span>
                <strong>{myStats.commentsCount || 0}</strong> Comments
              </span>
              <span>
                <strong>{myStats.likesGivenCount || 0}</strong> Likes Given
              </span>
              <span>
                <strong>{myStats.likesReceivedCount || 0}</strong> Likes Received
              </span>
            </div>
            {myProfile.username && myProfileUrl && (
              <Link
                href={myProfileUrl}
                prefetch={false}
                className="font-bold text-[#0E6B3B] hover:underline dark:text-emerald-300"
              >
                @{myProfile.username}
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Segmented Feed / XP Leaderboard Toggle */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-2xs dark:border-slate-800 dark:bg-[#131C31]">
        <button
          type="button"
          onClick={() => setActiveTab("feed")}
          className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition sm:text-sm ${
            activeTab === "feed"
              ? "bg-[#0E6B3B] text-white shadow-xs"
              : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          }`}
        >
          <MessageSquareText className="h-4 w-4" />
          Community Feed
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("leaderboard")}
          className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition sm:text-sm ${
            activeTab === "leaderboard"
              ? "bg-[#0E6B3B] text-white shadow-xs"
              : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          }`}
        >
          <Trophy className="h-4 w-4" />
          XP Leaderboard
        </button>
      </div>

      {activeTab === "leaderboard" ? (
        <section className="space-y-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-[#131C31]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                Top Community Contributors
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Ranked by total Community XP from posts, comments, and peer likes.
              </p>
            </div>
            {typeof leaderboardQuery.data?.myRank === "number" && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F4EC] px-3 py-1 text-xs font-extrabold text-[#0E6B3B] dark:bg-[#133A29] dark:text-emerald-300">
                <Award className="h-3.5 w-3.5" />
                Your Rank: #{leaderboardQuery.data.myRank}
              </span>
            )}
          </div>

          {leaderboardQuery.isLoading ? (
            <LoadingSkeleton rows={4} />
          ) : leaderboardQuery.error ? (
            <ErrorCard
              message={
                leaderboardQuery.error instanceof Error
                  ? leaderboardQuery.error.message
                  : "Could not load XP leaderboard."
              }
              onRetry={() => leaderboardQuery.refetch()}
            />
          ) : (leaderboardQuery.data?.items || []).length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No community scores yet. Create a post to claim #1!
            </p>
          ) : (
            <div className="space-y-2.5">
              {(leaderboardQuery.data?.items || []).map((entry) => {
                const rankBadgeClass =
                  entry.rank === 1
                    ? "bg-amber-400 text-amber-950"
                    : entry.rank === 2
                      ? "bg-slate-300 text-slate-900"
                      : entry.rank === 3
                        ? "bg-orange-300 text-orange-950"
                        : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300";
                return (
                  <Link
                    key={entry.id}
                    href={entry.profileUrl || "/community"}
                    prefetch={false}
                    className={`flex items-center justify-between gap-3 rounded-2xl border p-3 transition hover:border-[#0E6B3B]/40 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20 ${
                      entry.isMe
                        ? "border-emerald-300 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-950/30"
                        : "border-slate-100 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-900/50"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold ${rankBadgeClass}`}
                      >
                        #{entry.rank}
                      </span>
                      <StudentAvatar name={entry.name} photoUrl={entry.photoUrl} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-sm font-extrabold text-slate-900 dark:text-white">
                            {entry.name}
                          </p>
                          {entry.isMe && (
                            <span className="rounded-full bg-[#0E6B3B] px-2 py-0.5 text-[10px] font-bold text-white">
                              You
                            </span>
                          )}
                        </div>
                        <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                          {entry.username ? `@${entry.username} · ` : ""}
                          Lvl {entry.communityLevel?.level || 1} {entry.communityLevel?.title || ""}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <p className="inline-flex items-center gap-1 font-display text-sm font-extrabold text-amber-600 dark:text-amber-300">
                        <Flame className="h-3.5 w-3.5" />
                        {entry.communityXp} XP
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {entry.communityStats?.postsCount || 0}p ·{" "}
                        {entry.communityStats?.commentsCount || 0}c ·{" "}
                        {entry.communityStats?.likesReceivedCount || 0}♥
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <>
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
                Be the first student to write a short English paragraph above and earn +10 XP!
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
                  onXpUpdate={(xpSummary) => applyXpSummary(xpSummary)}
                  onWordClick={handleWordClick}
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
        </>
      )}

      <WordLookupModal
        lookupWord={lookupWord}
        lookupLoading={lookupLoading}
        savingWord={savingWord}
        saveFeedback={saveFeedback}
        onClose={closeLookup}
        onSaveToBookmark={handleSaveWordToBookmark}
      />
    </div>
  );
}
