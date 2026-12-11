"use client";

import React, { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import {
  ArrowLeft,
  Calendar,
  Copy,
  Edit3,
  Heart,
  Loader2,
  MessageCircle,
  PenSquare,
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
import { FeedPostCard } from "@/components/community/FeedPostCard";
import { apiRequest } from "@/lib/apiClient";
import {
  buildStudentProfilePath,
  getCommunityLevelInfo,
  normalizeUsernameInput,
} from "@/lib/communityUtils";
import { SESSION_CACHE_QUERY_OPTIONS, queryKeys } from "@/lib/queryClient";

const PROFILE_POSTS_LIMIT = 10;

function mapProfilePages(data, updater) {
  if (!data || !Array.isArray(data.pages)) return data;
  return {
    ...data,
    pages: data.pages.map((page, index) => updater(page, index)),
  };
}

export function StudentPublicProfilePage({ username: rawUsername }) {
  const { firebaseUser } = useAuth();
  const qc = useQueryClient();
  const uid = firebaseUser?.uid || "anon";
  const cleanUsername = normalizeUsernameInput(decodeURIComponent(String(rawUsername || "")));
  const profileKey = useMemo(
    () => queryKeys.communityUserProfile(uid, cleanUsername),
    [uid, cleanUsername]
  );

  const [copiedLink, setCopiedLink] = useState(false);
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

  const {
    data,
    isLoading,
    isFetchingNextPage,
    hasNextPage,
    error,
    fetchNextPage,
    refetch,
  } = useInfiniteQuery({
    queryKey: profileKey,
    initialPageParam: 1,
    queryFn: ({ pageParam = 1, signal }) =>
      apiRequest(
        `/api/v1/community/users/${encodeURIComponent(cleanUsername)}?page=${pageParam}&limit=${PROFILE_POSTS_LIMIT}`,
        { signal }
      ),
    getNextPageParam: (lastPage) =>
      lastPage?.posts?.hasMore ? Number(lastPage.posts.page || 1) + 1 : undefined,
    enabled: Boolean(firebaseUser?.uid && cleanUsername),
    ...SESSION_CACHE_QUERY_OPTIONS,
    refetchOnMount: true,
  });

  const profile = data?.pages?.[0]?.profile || null;

  const posts = useMemo(() => {
    const pages = data?.pages || [];
    const seen = new Set();
    const list = [];
    for (const page of pages) {
      for (const item of page?.posts?.items || []) {
        if (!item?.id || seen.has(item.id)) continue;
        seen.add(item.id);
        list.push(item);
      }
    }
    return list;
  }, [data]);

  const invalidateCommunityCaches = useCallback(() => {
    void qc.invalidateQueries({ queryKey: queryKeys.communityFeed(uid) });
    void qc.invalidateQueries({ queryKey: queryKeys.communityLeaderboard(uid) });
  }, [qc, uid]);

  const editPostMutation = useMutation({
    mutationFn: ({ postId, content }) =>
      apiRequest(`/api/v1/community/posts/${postId}`, {
        method: "PATCH",
        body: { content },
      }),
    onSuccess: (res) => {
      const updated = res?.post;
      if (!updated?.id) return;
      qc.setQueryData(profileKey, (old) =>
        mapProfilePages(old, (page) => ({
          ...page,
          posts: {
            ...page.posts,
            items: (page.posts?.items || []).map((item) =>
              item.id === updated.id ? { ...item, ...updated } : item
            ),
          },
        }))
      );
      invalidateCommunityCaches();
    },
  });

  const deletePostMutation = useMutation({
    mutationFn: (postId) =>
      apiRequest(`/api/v1/community/posts/${postId}`, {
        method: "DELETE",
      }),
    onSuccess: (_res, postId) => {
      qc.setQueryData(profileKey, (old) =>
        mapProfilePages(old, (page) => ({
          ...page,
          posts: {
            ...page.posts,
            items: (page.posts?.items || []).filter((item) => item.id !== postId),
          },
        }))
      );
      void qc.invalidateQueries({ queryKey: profileKey });
      invalidateCommunityCaches();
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
      await qc.cancelQueries({ queryKey: profileKey });
      const previous = qc.getQueryData(profileKey);
      qc.setQueryData(profileKey, (old) =>
        mapProfilePages(old, (page) => ({
          ...page,
          posts: {
            ...page.posts,
            items: (page.posts?.items || []).map((item) => {
              if (item.id !== postId) return item;
              const nextLiked = !item.likedByMe;
              return {
                ...item,
                likedByMe: nextLiked,
                likeCount: Math.max(0, (item.likeCount || 0) + (nextLiked ? 1 : -1)),
              };
            }),
          },
        }))
      );
      return { previous };
    },
    onError: (err, _postId, ctx) => {
      if (ctx?.previous) qc.setQueryData(profileKey, ctx.previous);
      setActionError(err instanceof Error ? err.message : "Could not update like.");
    },
    onSuccess: (res, postId) => {
      if (typeof res?.likedByMe !== "boolean" || typeof res?.likeCount !== "number") return;
      qc.setQueryData(profileKey, (old) =>
        mapProfilePages(old, (page, idx) => ({
          ...page,
          ...(idx === 0 && typeof res?.authorXp === "number" && page.profile
            ? {
                profile: {
                  ...page.profile,
                  communityXp: res.authorXp,
                  communityLevel: getCommunityLevelInfo(res.authorXp),
                },
              }
            : {}),
          posts: {
            ...page.posts,
            items: (page.posts?.items || []).map((item) =>
              item.id === postId
                ? { ...item, likedByMe: res.likedByMe, likeCount: res.likeCount }
                : item
            ),
          },
        }))
      );
      invalidateCommunityCaches();
    },
    onSettled: (_d, _e, postId) => {
      setPendingLikePostIds((prev) => {
        const next = new Set(prev);
        next.delete(postId);
        return next;
      });
    },
  });

  const handleCopyUrl = async () => {
    if (!profile?.username || typeof window === "undefined") return;
    const url = `${window.location.origin}${buildStudentProfilePath(profile.username)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setActionError(`Profile URL: ${url}`);
    }
  };

  if (isLoading && !profile) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <LoadingSkeleton rows={4} />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Link
          href="/community"
          prefetch={false}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0E6B3B] hover:underline dark:text-emerald-300"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Community Feed
        </Link>
        <ErrorCard
          message={
            error instanceof Error
              ? error.message
              : `No student profile found for @${cleanUsername || "unknown"}.`
          }
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  const levelInfo = profile.communityLevel || getCommunityLevelInfo(profile.communityXp);
  const stats = profile.communityStats || {};
  const joinedLabel = profile.joinedAt
    ? new Date(profile.joinedAt).toLocaleDateString(undefined, {
        month: "short",
        year: "numeric",
      })
    : "";

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/community"
          prefetch={false}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-[#131C31] dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <ArrowLeft className="h-4 w-4" />
          Community Feed
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopyUrl}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-[#131C31] dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Copy className="h-3.5 w-3.5" />
            {copiedLink ? "Link Copied!" : "Copy Profile URL"}
          </button>
          {profile.isOwnProfile && (
            <Link
              href="/profile"
              prefetch={false}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-2xl bg-[#0E6B3B] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#0B552F]"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Edit Name &amp; Username
            </Link>
          )}
        </div>
      </div>

      {/* Student Profile Hero Card */}
      <section className="rounded-3xl border border-emerald-200/80 bg-gradient-to-br from-[#ECFDF5] via-white to-amber-50/70 p-5 shadow-xs sm:p-6 dark:border-emerald-900/50 dark:from-[#0C2920] dark:via-[#131C31] dark:to-[#1F1B12]">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-4">
            <StudentAvatar name={profile.name} photoUrl={profile.photoUrl} size="xl" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                  {profile.name}
                </h1>
                {profile.learningLevel && (
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold uppercase text-[#0E6B3B] dark:bg-emerald-950/70 dark:text-emerald-300">
                    {profile.learningLevel}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-sm font-bold text-[#0E6B3B] dark:text-emerald-400">
                @{profile.username}
              </p>
              {joinedLabel && (
                <p className="mt-1 inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                  <Calendar className="h-3.5 w-3.5" />
                  Joined {joinedLabel}
                </p>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-amber-200/80 bg-white/90 px-4 py-3 text-left shadow-2xs dark:border-amber-900/50 dark:bg-slate-900/80">
            <div className="flex items-center gap-2">
              <Trophy className="h-5 w-5 text-amber-500" />
              <span className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
                {profile.communityXp} XP
              </span>
            </div>
            <p className="mt-0.5 text-xs font-bold text-[#0E6B3B] dark:text-emerald-300">
              Lvl {levelInfo.level} · {levelInfo.title}
            </p>
          </div>
        </div>

        <div className="mt-4">
          <div className="h-2 w-full overflow-hidden rounded-full bg-emerald-100 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#0E6B3B] to-amber-500 transition-all duration-300"
              style={{ width: `${levelInfo.progressPercent}%` }}
            />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {[
            { label: "Posts", value: stats.postsCount || 0, icon: PenSquare },
            { label: "Comments", value: stats.commentsCount || 0, icon: MessageCircle },
            { label: "Likes Given", value: stats.likesGivenCount || 0, icon: Heart },
            { label: "Likes Received", value: stats.likesReceivedCount || 0, icon: Sparkles },
          ].map(({ label, value, icon: Icon }) => (
            <div
              key={label}
              className="rounded-2xl border border-slate-200/70 bg-white/85 p-3 dark:border-slate-800 dark:bg-slate-900/70"
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500 dark:text-slate-400">
                <Icon className="h-3.5 w-3.5 text-[#0E6B3B] dark:text-emerald-400" />
                {label}
              </div>
              <p className="mt-1 font-display text-xl font-extrabold text-slate-900 dark:text-white">
                {value}
              </p>
            </div>
          ))}
        </div>
      </section>

      {actionError && (
        <StatusBanner
          tone="error"
          message={actionError}
          onDismiss={() => setActionError("")}
        />
      )}

      {/* Student Posts */}
      <section className="space-y-4">
        <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
          English Writing Posts ({data?.pages?.[0]?.posts?.total ?? posts.length})
        </h2>

        {posts.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 bg-white px-6 py-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-[#131C31] dark:text-slate-400">
            @{profile.username} hasn&apos;t published any community posts yet.
          </div>
        ) : (
          <div className="space-y-4">
            {posts.map((post) => (
              <FeedPostCard
                key={post.id}
                uid={uid}
                post={post}
                likePending={pendingLikePostIds.has(post.id)}
                onToggleLike={(postId) => {
                  if (!pendingLikePostIds.has(postId)) likeMutation.mutate(postId);
                }}
                onSaveEdit={(postId, content) =>
                  editPostMutation.mutateAsync({ postId, content })
                }
                onDeletePost={(postId) => deletePostMutation.mutateAsync(postId)}
                onCommentCountChange={(postId, nextCount) => {
                  qc.setQueryData(profileKey, (old) =>
                    mapProfilePages(old, (page) => ({
                      ...page,
                      posts: {
                        ...page.posts,
                        items: (page.posts?.items || []).map((item) =>
                          item.id === postId
                            ? { ...item, commentCount: Math.max(0, nextCount) }
                            : item
                        ),
                      },
                    }))
                  );
                  invalidateCommunityCaches();
                }}
                onXpUpdate={() => {
                  void qc.invalidateQueries({ queryKey: profileKey });
                  invalidateCommunityCaches();
                }}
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
      </section>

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
