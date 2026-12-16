import { QueryClient } from "@tanstack/react-query";
import { ApiError } from "@/lib/apiClient";

export const SESSION_CACHE_QUERY_OPTIONS = {
  staleTime: Infinity,
  gcTime: Infinity,
  refetchOnMount: false,
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
  refetchInterval: false,
};

export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        ...SESSION_CACHE_QUERY_OPTIONS,
        retry: (failureCount, error) => {
          if (typeof DOMException !== "undefined" && error instanceof DOMException && error.name === "AbortError") {
            return false;
          }
          if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
            return false;
          }
          return failureCount < 1;
        },
      },
      mutations: {
        retry: false,
      },
    },
  });
}

let browserQueryClient;

export function getQueryClient() {
  if (typeof window === "undefined") {
    return makeQueryClient();
  }
  if (!browserQueryClient) {
    browserQueryClient = makeQueryClient();
  }
  return browserQueryClient;
}

export const queryClient = getQueryClient();

export const queryKeys = {
  publicCatalog: () => ["public", "catalog"],
  publicSiteSettings: () => ["public", "siteSettings"],
  publicAppRelease: () => ["public", "appRelease"],
  studentDashboard: (uid) => ["user", uid, "student", "dashboard"],
  studentCefr: (uid) => ["user", uid, "student", "cefr"],
  studentPlacement: (uid) => ["user", uid, "student", "placement"],
  speakingMistakes: (uid) => ["user", uid, "student", "mistakes"],
  wordOfTheDay: (uid, dateKey) => ["user", uid, "vocabulary", "wotd", dateKey],
  vocabDashboard: (uid) => ["user", uid, "vocabulary", "dashboard"],
  vocabCategories: (uid) => ["user", uid, "vocabulary", "categories"],
  vocabSettings: (uid) => ["user", uid, "vocabulary", "settings"],
  vocabDaily: (uid, level = null, categoryId = "") => {
    if (level && categoryId) return ["user", uid, "vocabulary", "daily", level, categoryId];
    if (level) return ["user", uid, "vocabulary", "daily", level];
    if (categoryId) return ["user", uid, "vocabulary", "daily", "profile", categoryId];
    return ["user", uid, "vocabulary", "daily"];
  },
  vocabReview: (uid, tab) => ["user", uid, "vocabulary", "review", tab],
  vocabWords: (uid, params) => ["user", uid, "vocabulary", "words", params],
  vocabBookmarks: (uid) => ["user", uid, "vocabulary", "bookmarks"],
  vocabProgress: (uid) => ["user", uid, "vocabulary", "progress"],
  vocabHistory: (uid) => ["user", uid, "vocabulary", "history"],
  readingDashboard: (uid) => ["user", uid, "reading", "dashboard"],
  readingPassages: (uid, params) => ["user", uid, "reading", "passages", params],
  readingPassageDetail: (uid, passageId) => ["user", uid, "reading", "passage", passageId],
  listeningVideos: (uid, params) => ["user", uid, "listening", "videos", params],
  patternsList: (uid) => ["user", uid, "patterns", "list"],
  patternDetail: (uid, id) => ["user", uid, "patterns", "detail", id],
  coursesList: (uid, params) => ["user", uid, "courses", "list", params],
  courseDetail: (uid, courseId) => ["user", uid, "courses", "detail", courseId],
  lessonDetail: (uid, lessonId) => ["user", uid, "courses", "lesson", lessonId],
  chatRooms: (uid) => ["user", uid, "chat", "rooms"],
  callLobby: (uid) => ["user", uid, "calls", "lobby"],
  callDirectStudents: (uid, q) => ["user", uid, "calls", "students", q],
  notifications: (uid) => ["user", uid, "notifications"],
  communityFeed: (uid) => ["user", uid, "community", "feed"],
  communityComments: (uid, postId) => ["user", uid, "community", "comments", postId],
  communityLeaderboard: (uid) => ["user", uid, "community", "leaderboard"],
  communityUserProfile: (uid, username) => ["user", uid, "community", "profile", username],
};

export function clearUserScopedCache() {
  getQueryClient().clear();
}
