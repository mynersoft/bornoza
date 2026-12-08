import { QueryClient } from "@tanstack/react-query";
import { ApiError } from "./apiClient";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      gcTime: 10 * 60_000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
      retry: (failureCount, error) => {
        if (error instanceof DOMException && error.name === "AbortError") return false;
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

export const queryKeys = {
  publicCatalog: () => ["public", "catalog"] as const,
  publicSiteSettings: () => ["public", "siteSettings"] as const,
  publicAppRelease: () => ["public", "appRelease"] as const,
  studentDashboard: (uid: string) => ["user", uid, "student", "dashboard"] as const,
  wordOfTheDay: (uid: string, dateKey: string) =>
    ["user", uid, "vocabulary", "wotd", dateKey] as const,
  vocabDashboard: (uid: string) => ["user", uid, "vocabulary", "dashboard"] as const,
  vocabCategories: (uid: string) => ["user", uid, "vocabulary", "categories"] as const,
  vocabSettings: (uid: string) => ["user", uid, "vocabulary", "settings"] as const,
  vocabDaily: (uid: string) => ["user", uid, "vocabulary", "daily"] as const,
  vocabReview: (uid: string, tab: string) => ["user", uid, "vocabulary", "review", tab] as const,
  vocabWords: (
    uid: string,
    params: { categoryId: string; level: string; search: string; page: number }
  ) => ["user", uid, "vocabulary", "words", params] as const,
  vocabBookmarks: (uid: string) => ["user", uid, "vocabulary", "bookmarks"] as const,
  vocabProgress: (uid: string) => ["user", uid, "vocabulary", "progress"] as const,
  vocabHistory: (uid: string) => ["user", uid, "vocabulary", "history"] as const,
  readingDashboard: (uid: string) => ["user", uid, "reading", "dashboard"] as const,
  readingPassages: (
    uid: string,
    params: { level: string; categoryId: string; search: string }
  ) => ["user", uid, "reading", "passages", params] as const,
  readingPassageDetail: (uid: string, passageId: string) =>
    ["user", uid, "reading", "passage", passageId] as const,
  patternsList: (uid: string) => ["user", uid, "patterns", "list"] as const,
  patternDetail: (uid: string, id: string) => ["user", uid, "patterns", "detail", id] as const,
  coursesList: (uid: string, params: { level: string; search: string }) =>
    ["user", uid, "courses", "list", params] as const,
  courseDetail: (uid: string, courseId: string) =>
    ["user", uid, "courses", "detail", courseId] as const,
  lessonDetail: (uid: string, lessonId: string) =>
    ["user", uid, "courses", "lesson", lessonId] as const,
  chatRooms: (uid: string) => ["user", uid, "chat", "rooms"] as const,
  callLobby: (uid: string) => ["user", uid, "calls", "lobby"] as const,
  callDirectStudents: (uid: string, q: string) =>
    ["user", uid, "calls", "students", q] as const,
};

export function clearUserScopedCache() {
  queryClient.clear();
}
