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
  wordOfTheDay: (uid, dateKey) => ["user", uid, "vocabulary", "wotd", dateKey],
  vocabDashboard: (uid) => ["user", uid, "vocabulary", "dashboard"],
  vocabCategories: (uid) => ["user", uid, "vocabulary", "categories"],
  vocabSettings: (uid) => ["user", uid, "vocabulary", "settings"],
  vocabDaily: (uid) => ["user", uid, "vocabulary", "daily"],
  vocabReview: (uid, tab) => ["user", uid, "vocabulary", "review", tab],
  vocabWords: (uid, params) => ["user", uid, "vocabulary", "words", params],
  vocabBookmarks: (uid) => ["user", uid, "vocabulary", "bookmarks"],
  vocabProgress: (uid) => ["user", uid, "vocabulary", "progress"],
  vocabHistory: (uid) => ["user", uid, "vocabulary", "history"],
  readingDashboard: (uid) => ["user", uid, "reading", "dashboard"],
  readingPassages: (uid, params) => ["user", uid, "reading", "passages", params],
  readingPassageDetail: (uid, passageId) => ["user", uid, "reading", "passage", passageId],
  patternsList: (uid) => ["user", uid, "patterns", "list"],
  patternDetail: (uid, id) => ["user", uid, "patterns", "detail", id],
  coursesList: (uid, params) => ["user", uid, "courses", "list", params],
  courseDetail: (uid, courseId) => ["user", uid, "courses", "detail", courseId],
  lessonDetail: (uid, lessonId) => ["user", uid, "courses", "lesson", lessonId],
  chatRooms: (uid) => ["user", uid, "chat", "rooms"],
  callLobby: (uid) => ["user", uid, "calls", "lobby"],
  callDirectStudents: (uid, q) => ["user", uid, "calls", "students", q],
  notifications: (uid) => ["user", uid, "notifications"],
  gamesCatalog: (uid, cefr = "ALL") => ["user", uid, "games", "catalog", cefr],
  gamesDailyChallenge: (uid) => ["user", uid, "games", "dailyChallenge"],
  gamesLeaderboard: (uid, scope, tier, page) => ["user", uid, "games", "leaderboard", scope, tier, page],
  gamesMistakes: (uid, gameType, dueOnly, page) => ["user", uid, "games", "mistakes", gameType, dueOnly, page],
  gamesHistory: (uid, gameType, page) => ["user", uid, "games", "history", gameType, page],
  gameSession: (uid, sessionId) => ["user", uid, "games", "session", sessionId],
};

export function clearUserScopedCache() {
  getQueryClient().clear();
}
