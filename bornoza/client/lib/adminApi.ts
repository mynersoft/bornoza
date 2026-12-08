import { apiRequest } from "./apiClient";
import type {
  AdminAiOverviewResponse,
  AdminAnalyticsRange,
  AdminAnalyticsResponse,
  AdminApkStatusResponse,
  AdminCourseModule,
  AdminDashboardOverview,
  AdminHierarchicalCourse,
  AdminHierarchicalLesson,
  AdminImportResult,
  AdminPatternDetail,
  AdminPatternSummary,
  AdminPurchaseListResponse,
  AdminPurchaseRecord,
  AdminReadingCategory,
  AdminReadingPassageDetail,
  AdminReadingPassageSummary,
  AdminSiteSettings,
  AdminSiteSettingsResponse,
  AdminUserDetailResponse,
  AdminUserListResponse,
  AdminUserSummary,
  AdminV1CourseSummary,
  AdminV1DailyLessonDetail,
  AdminV1DailyLessonSummary,
  AdminVocabCategory,
  AdminVocabWord,
} from "../types/admin";

function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && String(v).trim() !== "") {
      sp.set(k, String(v));
    }
  }
  const built = sp.toString();
  return built ? `?${built}` : "";
}

export const adminApi = {
  // 1. Overview
  getDashboardOverview: () =>
    apiRequest<AdminDashboardOverview>("/api/v1/admin/dashboard"),

  // 2. Courses (Hierarchical /api/admin/*)
  listCourses: (params: {
    page?: number;
    limit?: number;
    level?: string;
    category?: string;
    published?: string;
    search?: string;
  }) =>
    apiRequest<{
      courses: AdminHierarchicalCourse[];
      categories: string[];
      pagination: { page: number; limit: number; total: number; totalPages: number };
    }>(`/api/admin/courses${qs(params)}`),

  getCourseDetail: (courseId: string) =>
    apiRequest<{ course: AdminHierarchicalCourse; modules: AdminCourseModule[] }>(
      `/api/admin/courses/${courseId}`
    ),

  createCourse: (body: Partial<AdminHierarchicalCourse>) =>
    apiRequest<{ course: AdminHierarchicalCourse }>("/api/admin/courses", {
      method: "POST",
      body,
    }),

  updateCourse: (courseId: string, body: Partial<AdminHierarchicalCourse>) =>
    apiRequest<{ course: AdminHierarchicalCourse }>(`/api/admin/courses/${courseId}`, {
      method: "PATCH",
      body,
    }),

  deleteCourse: (courseId: string) =>
    apiRequest<{ deleted: boolean }>(`/api/admin/courses/${courseId}`, {
      method: "DELETE",
    }),

  importCoursesCsv: (body: {
    file?: File | null;
    csv?: string;
    targetCourseId?: string;
    defaultLevel?: string;
    defaultCategory?: string;
    defaultIsPublished?: boolean;
    defaultIsPremium?: boolean;
  }) => {
    if (body.file) {
      const formData = new FormData();
      formData.append("file", body.file);
      if (body.targetCourseId) formData.append("targetCourseId", body.targetCourseId);
      if (body.defaultLevel) formData.append("defaultLevel", body.defaultLevel);
      if (body.defaultCategory) formData.append("defaultCategory", body.defaultCategory);
      if (typeof body.defaultIsPublished === "boolean") {
        formData.append("defaultIsPublished", String(body.defaultIsPublished));
      }
      if (typeof body.defaultIsPremium === "boolean") {
        formData.append("defaultIsPremium", String(body.defaultIsPremium));
      }
      return apiRequest<AdminImportResult>("/api/admin/courses/import", {
        method: "POST",
        body: formData,
      });
    }
    return apiRequest<AdminImportResult>("/api/admin/courses/import", {
      method: "POST",
      body: {
        csv: body.csv || "",
        targetCourseId: body.targetCourseId,
        defaultLevel: body.defaultLevel,
        defaultCategory: body.defaultCategory,
        defaultIsPublished: body.defaultIsPublished,
        defaultIsPremium: body.defaultIsPremium,
      },
    });
  },

  uploadCourseMedia: async (file: File, mediaType: "image" | "video" | "pdf") => {
    const DIRECT_UPLOAD_THRESHOLD_BYTES = 3.5 * 1024 * 1024;
    if (file.size > DIRECT_UPLOAD_THRESHOLD_BYTES) {
      const signed = await apiRequest<{
        cloudName: string;
        apiKey: string;
        timestamp: number;
        signature: string;
        folder: string;
        resourceType: string;
        maxBytes: number;
        uploadUrl: string;
      }>("/api/admin/courses/media?mode=sign", {
        method: "POST",
        body: { mediaType },
      });

      if (file.size > signed.maxBytes) {
        const maxMb = Math.round(signed.maxBytes / (1024 * 1024));
        throw new Error(`${mediaType.toUpperCase()} exceeds the ${maxMb} MB limit.`);
      }

      const cloudFd = new FormData();
      cloudFd.append("file", file);
      cloudFd.append("api_key", signed.apiKey);
      cloudFd.append("timestamp", String(signed.timestamp));
      cloudFd.append("signature", signed.signature);
      cloudFd.append("folder", signed.folder);

      const uploadRes = await fetch(signed.uploadUrl, {
        method: "POST",
        body: cloudFd,
      });
      const uploadJson = await uploadRes.json().catch(() => ({}));
      if (!uploadRes.ok || !uploadJson?.secure_url) {
        throw new Error(
          uploadJson?.error?.message || `Direct ${mediaType} upload failed (${uploadRes.status}).`
        );
      }

      return {
        url: String(uploadJson.secure_url),
        publicId: String(uploadJson.public_id || ""),
        durationSeconds: Math.max(0, Math.round(Number(uploadJson.duration || 0))),
        bytes: Number(uploadJson.bytes || file.size || 0),
      };
    }

    const fd = new FormData();
    fd.append("file", file);
    fd.append("mediaType", mediaType);
    return apiRequest<{
      url: string;
      publicId: string;
      durationSeconds?: number;
      bytes?: number;
    }>("/api/admin/courses/media", {
      method: "POST",
      body: fd,
    });
  },

  createModule: (body: { courseId: string; title: string; description?: string; isPublished?: boolean }) =>
    apiRequest<{ module: AdminCourseModule }>("/api/admin/modules", {
      method: "POST",
      body,
    }),

  updateModule: (moduleId: string, body: { title?: string; description?: string; isPublished?: boolean; order?: number }) =>
    apiRequest<{ module: AdminCourseModule }>(`/api/admin/modules/${moduleId}`, {
      method: "PATCH",
      body,
    }),

  deleteModule: (moduleId: string) =>
    apiRequest<{ deleted: boolean }>(`/api/admin/modules/${moduleId}`, {
      method: "DELETE",
    }),

  getLesson: (lessonId: string) =>
    apiRequest<{ lesson: AdminHierarchicalLesson }>(`/api/admin/lessons/${lessonId}`),

  createLesson: (body: Partial<AdminHierarchicalLesson> & { courseId: string; moduleId: string; title: string }) =>
    apiRequest<{ lesson: AdminHierarchicalLesson }>("/api/admin/lessons", {
      method: "POST",
      body,
    }),

  updateLesson: (lessonId: string, body: Partial<AdminHierarchicalLesson>) =>
    apiRequest<{ lesson: AdminHierarchicalLesson }>(`/api/admin/lessons/${lessonId}`, {
      method: "PATCH",
      body,
    }),

  deleteLesson: (lessonId: string) =>
    apiRequest<{ deleted: boolean }>(`/api/admin/lessons/${lessonId}`, {
      method: "DELETE",
    }),

  duplicateLesson: (lessonId: string) =>
    apiRequest<{ lesson: AdminHierarchicalLesson }>(`/api/admin/lessons/${lessonId}/duplicate`, {
      method: "POST",
    }),

  // 2b. Courses 60-Day Syllabus (/api/v1/admin/courses*)
  listV1Courses: (search = "") =>
    apiRequest<{ items: AdminV1CourseSummary[] }>(`/api/v1/admin/courses${qs({ search })}`),

  getV1CourseDetail: (courseId: string) =>
    apiRequest<{ course: AdminV1CourseSummary; lessons: AdminV1DailyLessonSummary[] }>(
      `/api/v1/admin/courses/${courseId}`
    ),

  seed60DaySyllabus: (courseId: string) =>
    apiRequest<{ course: AdminV1CourseSummary; lessons: AdminV1DailyLessonSummary[]; createdCount: number }>(
      `/api/v1/admin/courses/${courseId}/lessons`,
      { method: "POST", body: { action: "seed_60_days" } }
    ),

  getV1DailyLesson: (courseId: string, lessonId: string) =>
    apiRequest<{ lesson: AdminV1DailyLessonDetail }>(
      `/api/v1/admin/courses/${courseId}/lessons/${lessonId}`
    ),

  createV1DailyLesson: (courseId: string, body: Record<string, unknown>) =>
    apiRequest<{ lesson: AdminV1DailyLessonDetail }>(`/api/v1/admin/courses/${courseId}/lessons`, {
      method: "POST",
      body,
    }),

  updateV1DailyLesson: (courseId: string, lessonId: string, body: Record<string, unknown>) =>
    apiRequest<{ lesson: AdminV1DailyLessonDetail }>(
      `/api/v1/admin/courses/${courseId}/lessons/${lessonId}`,
      { method: "PATCH", body }
    ),

  deleteV1DailyLesson: (courseId: string, lessonId: string) =>
    apiRequest<{ deletedId: string }>(`/api/v1/admin/courses/${courseId}/lessons/${lessonId}`, {
      method: "DELETE",
    }),

  importV1DailyLessonsCsv: (
    courseId: string,
    body: {
      file?: File | null;
      csv?: string;
      defaultIsPublished?: boolean;
    }
  ) => {
    if (body.file) {
      const formData = new FormData();
      formData.append("file", body.file);
      if (typeof body.defaultIsPublished === "boolean") {
        formData.append("defaultIsPublished", String(body.defaultIsPublished));
      }
      return apiRequest<AdminImportResult>(`/api/v1/admin/courses/${courseId}/lessons/import`, {
        method: "POST",
        body: formData,
      });
    }
    return apiRequest<AdminImportResult>(`/api/v1/admin/courses/${courseId}/lessons/import`, {
      method: "POST",
      body: {
        csv: body.csv || "",
        defaultIsPublished: body.defaultIsPublished,
      },
    });
  },

  uploadV1CourseAttachment: async (file: File, kind: "pdf" | "video" | "image" | "audio") => {
    const DIRECT_UPLOAD_THRESHOLD_BYTES = 3.5 * 1024 * 1024;
    if (kind !== "audio" && file.size > DIRECT_UPLOAD_THRESHOLD_BYTES) {
      const uploaded = await adminApi.uploadCourseMedia(file, kind);
      return {
        attachmentId: `att_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        type: kind,
        title: file.name,
        url: uploaded.url,
        publicId: uploaded.publicId,
        mimeType: file.type || "application/octet-stream",
        sizeBytes: uploaded.bytes || file.size,
      };
    }

    const fd = new FormData();
    fd.append("file", file);
    fd.append("kind", kind);
    return apiRequest<{
      attachmentId: string;
      type: "pdf" | "video" | "image" | "audio";
      title: string;
      url: string;
      publicId: string;
      mimeType: string;
      sizeBytes: number;
    }>("/api/v1/admin/courses/upload", { method: "POST", body: fd });
  },

  // 3. Vocabulary
  listVocabCategories: () =>
    apiRequest<{ categories: AdminVocabCategory[] }>("/api/admin/vocabulary/categories"),

  createVocabCategory: (body: { name: string; description?: string; icon?: string; sortOrder?: number; isActive?: boolean }) =>
    apiRequest<{ id: string }>("/api/admin/vocabulary/categories", { method: "POST", body }),

  updateVocabCategory: (id: string, body: Partial<AdminVocabCategory>) =>
    apiRequest<{ id: string }>(`/api/admin/vocabulary/categories/${id}`, { method: "PUT", body }),

  deleteVocabCategory: (id: string) =>
    apiRequest<{ deleted: boolean }>(`/api/admin/vocabulary/categories/${id}`, { method: "DELETE" }),

  listVocabWords: (params: {
    page?: number;
    limit?: number;
    search?: string;
    level?: string;
    categoryId?: string;
    published?: string;
  }) =>
    apiRequest<{
      items: AdminVocabWord[];
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    }>(`/api/admin/vocabulary/words${qs(params)}`),

  createVocabWord: (body: Record<string, unknown>) =>
    apiRequest<{ id: string; word: string }>("/api/admin/vocabulary/words", {
      method: "POST",
      body,
    }),

  updateVocabWord: (id: string, body: Record<string, unknown>) =>
    apiRequest<{ id: string; isPublished: boolean }>(`/api/admin/vocabulary/words/${id}`, {
      method: "PUT",
      body,
    }),

  deleteVocabWord: (id: string) =>
    apiRequest<{ deleted: boolean }>(`/api/admin/vocabulary/words/${id}`, {
      method: "DELETE",
    }),

  importVocabCsv: (
    input:
      | string
      | {
          file?: File | null;
          csv?: string;
          defaultCategoryId?: string;
          defaultIsPublished?: boolean;
        }
  ) => {
    if (typeof input !== "string" && input.file) {
      const formData = new FormData();
      formData.append("file", input.file);
      if (input.defaultCategoryId) formData.append("defaultCategoryId", input.defaultCategoryId);
      if (typeof input.defaultIsPublished === "boolean") {
        formData.append("defaultIsPublished", String(input.defaultIsPublished));
      }
      return apiRequest<AdminImportResult>("/api/admin/vocabulary/import", {
        method: "POST",
        body: formData,
      });
    }
    const body =
      typeof input === "string"
        ? { csv: input }
        : {
            csv: input.csv || "",
            defaultCategoryId: input.defaultCategoryId,
            defaultIsPublished: input.defaultIsPublished,
          };
    return apiRequest<AdminImportResult>("/api/admin/vocabulary/import", {
      method: "POST",
      body,
    });
  },

  // 4. Reading
  listReadingCategories: () =>
    apiRequest<{ categories: AdminReadingCategory[] }>("/api/v1/admin/reading/categories"),

  createReadingCategory: (body: { name: string; description?: string; sortOrder?: number; isActive?: boolean }) =>
    apiRequest<{ category: AdminReadingCategory }>("/api/v1/admin/reading/categories", {
      method: "POST",
      body,
    }),

  updateReadingCategory: (id: string, body: Partial<AdminReadingCategory>) =>
    apiRequest<{ category: AdminReadingCategory }>(`/api/v1/admin/reading/categories/${id}`, {
      method: "PUT",
      body,
    }),

  deleteReadingCategory: (id: string) =>
    apiRequest<{ deleted: boolean }>(`/api/v1/admin/reading/categories/${id}`, {
      method: "DELETE",
    }),

  listReadingPassages: (params: {
    page?: number;
    limit?: number;
    level?: string;
    categoryId?: string;
    published?: string;
    search?: string;
  }) =>
    apiRequest<{
      items: AdminReadingPassageSummary[];
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    }>(`/api/v1/admin/reading/passages${qs(params)}`),

  getReadingPassage: (id: string) =>
    apiRequest<{ passage: AdminReadingPassageDetail }>(`/api/v1/admin/reading/passages/${id}`),

  createReadingPassage: (body: Record<string, unknown>) =>
    apiRequest<{ passage: AdminReadingPassageDetail }>("/api/v1/admin/reading/passages", {
      method: "POST",
      body,
    }),

  updateReadingPassage: (id: string, body: Record<string, unknown>) =>
    apiRequest<{ passage: AdminReadingPassageDetail }>(`/api/v1/admin/reading/passages/${id}`, {
      method: "PUT",
      body,
    }),

  deleteReadingPassage: (id: string) =>
    apiRequest<{ deleted: boolean }>(`/api/v1/admin/reading/passages/${id}`, {
      method: "DELETE",
    }),

  importReadingCsv: (body: {
    file?: File | null;
    csv?: string;
    defaultCategoryId?: string;
    defaultIsPublished?: boolean;
  }) => {
    if (body.file) {
      const formData = new FormData();
      formData.append("file", body.file);
      if (body.defaultCategoryId) formData.append("defaultCategoryId", body.defaultCategoryId);
      if (typeof body.defaultIsPublished === "boolean") {
        formData.append("defaultIsPublished", String(body.defaultIsPublished));
      }
      return apiRequest<AdminImportResult>("/api/v1/admin/reading/passages/import", {
        method: "POST",
        body: formData,
      });
    }
    return apiRequest<AdminImportResult>("/api/v1/admin/reading/passages/import", {
      method: "POST",
      body: {
        csv: body.csv || "",
        defaultCategoryId: body.defaultCategoryId,
        defaultIsPublished: body.defaultIsPublished,
      },
    });
  },

  // 5. Sentence Patterns (note: list/detail/CRUD return direct JSON; /import returns { success, data })
  listPatterns: () =>
    apiRequest<AdminPatternSummary[]>("/api/v1/patterns", { directJson: true }),

  getPattern: (id: string) =>
    apiRequest<AdminPatternDetail>(`/api/v1/patterns/${id}`, { directJson: true }),

  createPattern: (body: {
    title: string;
    meaning: string;
    categoryName: string;
    explanation: string;
    isPremium: boolean;
    order: number;
    examples: Array<{ en: string; bn: string }>;
  }) => apiRequest<AdminPatternDetail>("/api/v1/patterns", { method: "POST", body, directJson: true }),

  updatePattern: (
    id: string,
    body: {
      title?: string;
      meaning?: string;
      categoryName?: string;
      explanation?: string;
      isPremium?: boolean;
      order?: number;
      examples?: Array<{ id?: string; en: string; bn: string }>;
    }
  ) => apiRequest<{ ok: boolean }>(`/api/v1/patterns/${id}`, { method: "PUT", body, directJson: true }),

  deletePattern: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/v1/patterns/${id}`, { method: "DELETE", directJson: true }),

  importPatternsCsv: (body: {
    file?: File | null;
    csv?: string;
    defaultCategoryName?: string;
    defaultIsPremium?: boolean;
  }) => {
    if (body.file) {
      const formData = new FormData();
      formData.append("file", body.file);
      if (body.defaultCategoryName) formData.append("defaultCategoryName", body.defaultCategoryName);
      if (typeof body.defaultIsPremium === "boolean") {
        formData.append("defaultIsPremium", String(body.defaultIsPremium));
      }
      return apiRequest<AdminImportResult>("/api/v1/patterns/import", {
        method: "POST",
        body: formData,
      });
    }
    return apiRequest<AdminImportResult>("/api/v1/patterns/import", {
      method: "POST",
      body: {
        csv: body.csv || "",
        defaultCategoryName: body.defaultCategoryName,
        defaultIsPremium: body.defaultIsPremium,
      },
    });
  },

  // 6. Users
  listUsers: (params: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
    subscriptionStatus?: string;
    role?: string;
  }) => apiRequest<AdminUserListResponse>(`/api/v1/admin/students${qs(params)}`),

  getUserDetail: (id: string) =>
    apiRequest<AdminUserDetailResponse>(`/api/v1/admin/students/${id}`),

  updateUserStatus: (id: string, status: "active" | "suspended" | "deactivated") =>
    apiRequest<{ student: AdminUserSummary }>(`/api/v1/admin/students/${id}/status`, {
      method: "PATCH",
      body: { status },
    }),

  updateUserRole: (id: string, role: "student" | "admin") =>
    apiRequest<{ student: AdminUserSummary }>(`/api/v1/admin/students/${id}/role`, {
      method: "PATCH",
      body: { role },
    }),

  updateUserSubscription: (
    id: string,
    body: {
      subscriptionStatus: string;
      subscriptionPlan: string;
      subscriptionExpiresAt?: string | null;
    }
  ) =>
    apiRequest<{ student: AdminUserSummary }>(`/api/v1/admin/students/${id}/subscription`, {
      method: "PATCH",
      body,
    }),

  // 7. Payments
  listPurchases: (params: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
    courseId?: string;
  }) => apiRequest<AdminPurchaseListResponse>(`/api/v1/admin/purchases${qs(params)}`),

  createManualPurchase: (body: {
    studentEmail: string;
    courseId: string;
    amount?: number;
    paymentMethod?: string;
    note?: string;
  }) =>
    apiRequest<{ purchase: AdminPurchaseRecord; message: string }>("/api/v1/admin/purchases", {
      method: "POST",
      body,
    }),

  updatePurchaseStatus: (
    purchaseId: string,
    body: { action: "reverify" | "mark_paid" | "mark_cancelled"; note?: string; bankTranId?: string }
  ) =>
    apiRequest<{ purchase: AdminPurchaseRecord; message: string }>(
      `/api/v1/admin/purchases/${purchaseId}`,
      { method: "PATCH", body }
    ),

  // 8. AI Settings
  getAiOverview: (windowDays = 7) =>
    apiRequest<AdminAiOverviewResponse>(`/api/admin/ai?window=${windowDays}`),

  updateAiConfig: (body: Record<string, unknown>) =>
    apiRequest<AdminAiOverviewResponse>("/api/admin/ai", { method: "PATCH", body }),

  resetAiConfig: (section: "all" | "model" | "instructions" | "conversation" | "limits", windowDays = 7) =>
    apiRequest<AdminAiOverviewResponse>("/api/admin/ai", {
      method: "POST",
      body: { action: "reset", section, windowDays },
    }),

  // 9. Analytics
  getAnalytics: (range: AdminAnalyticsRange) =>
    apiRequest<AdminAnalyticsResponse>(`/api/v1/admin/analytics?range=${range}`),

  // 10. Site Settings
  getSiteSettings: () =>
    apiRequest<AdminSiteSettingsResponse>("/api/v1/admin/settings"),

  updateSiteSettings: (body: Partial<AdminSiteSettings>) =>
    apiRequest<AdminSiteSettingsResponse>("/api/v1/admin/settings", {
      method: "PATCH",
      body,
    }),

  // 11. Android App (APK on Vercel Blob)
  getApkStatus: () =>
    apiRequest<AdminApkStatusResponse>("/api/v1/admin/apk"),

  finalizeApkUpload: (body: {
    blobUrl: string;
    downloadUrl?: string;
    pathname?: string;
    versionName: string;
    versionCode: number;
    releaseNotes: string;
    fileSizeBytes: number;
  }) =>
    apiRequest<AdminApkStatusResponse>("/api/v1/admin/apk/finalize", {
      method: "POST",
      body,
    }),

  deleteApkRelease: () =>
    apiRequest<AdminApkStatusResponse>("/api/v1/admin/apk", {
      method: "DELETE",
    }),
};
