import { ApiError, apiRequest, getBackendBaseUrl, getIdToken } from "@/lib/apiClient";

async function authorizedBinaryFetch(path, { method = "GET", body } = {}) {
  const baseUrl = getBackendBaseUrl();
  const url = path.startsWith("http") ? path : `${baseUrl}${path}`;
  const run = async (forceRefresh) => {
    const token = await getIdToken(forceRefresh);
    const headers = { Accept: "*/*" };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers["Content-Type"] = "application/json";
    return fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  };
  let res = await run(false);
  if (res.status === 401) {
    res = await run(true);
  }
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    try {
      const json = JSON.parse(text);
      throw new ApiError(
        String(json?.error?.message || json?.message || `Request failed (${res.status})`),
        String(json?.error?.code || json?.code || `HTTP_${res.status}`),
        res.status
      );
    } catch (err) {
      if (err instanceof ApiError) throw err;
      throw new ApiError(
        text && !text.startsWith("<") ? text.slice(0, 160) : `Server error (${res.status})`,
        `HTTP_${res.status}`,
        res.status
      );
    }
  }
  const cd = res.headers.get("content-disposition") || "";
  const match = cd.match(/filename="?([^";]+)"?/i);
  const blob = await res.blob();
  return {
    blob,
    fileName: match ? match[1] : "bornoza-backup",
    jobId: res.headers.get("x-backup-job-id") || "",
    sha256: res.headers.get("x-backup-sha256") || "",
    format: res.headers.get("x-backup-format") || "",
  };
}

function qs(params) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params || {})) {
    if (v !== undefined && v !== null && String(v).trim() !== "") {
      sp.set(k, String(v));
    }
  }
  const built = sp.toString();
  return built ? `?${built}` : "";
}

export const adminApi = {
  // 1. Overview
  getDashboardOverview: () => apiRequest("/api/v1/admin/dashboard"),

  // 2. Courses (Hierarchical /api/admin/*)
  listCourses: (params) => apiRequest(`/api/admin/courses${qs(params)}`),

  getCourseDetail: (courseId) => apiRequest(`/api/admin/courses/${courseId}`),

  createCourse: (body) =>
    apiRequest("/api/admin/courses", {
      method: "POST",
      body,
    }),

  updateCourse: (courseId, body) =>
    apiRequest(`/api/admin/courses/${courseId}`, {
      method: "PATCH",
      body,
    }),

  deleteCourse: (courseId) =>
    apiRequest(`/api/admin/courses/${courseId}`, {
      method: "DELETE",
    }),

  exportCourseCsv: (courseId) => apiRequest(`/api/admin/courses/${courseId}/export`),

  importCoursesCsv: (body) => {
    if (body.file) {
      const formData = new FormData();
      formData.append("file", body.file);
      if (body.targetCourseId) formData.append("targetCourseId", body.targetCourseId);
      if (body.defaultLevel) formData.append("defaultLevel", body.defaultLevel);
      if (body.defaultCategory) formData.append("defaultCategory", body.defaultCategory);
      if (typeof body.defaultIsPublished === "boolean") {
        formData.append("defaultIsPublished", String(body.defaultIsPublished));
      }
      if (typeof body.forcePublishAll === "boolean") {
        formData.append("forcePublishAll", String(body.forcePublishAll));
      }
      if (typeof body.defaultIsPremium === "boolean") {
        formData.append("defaultIsPremium", String(body.defaultIsPremium));
      }
      if (typeof body.updateExisting === "boolean") {
        formData.append("updateExisting", String(body.updateExisting));
      }
      if (typeof body.pruneMissing === "boolean") {
        formData.append("pruneMissing", String(body.pruneMissing));
      }
      return apiRequest("/api/admin/courses/import", {
        method: "POST",
        body: formData,
      });
    }
    return apiRequest("/api/admin/courses/import", {
      method: "POST",
      body: {
        csv: body.csv || "",
        targetCourseId: body.targetCourseId,
        defaultLevel: body.defaultLevel,
        defaultCategory: body.defaultCategory,
        defaultIsPublished: body.defaultIsPublished,
        forcePublishAll: body.forcePublishAll,
        defaultIsPremium: body.defaultIsPremium,
        updateExisting: body.updateExisting,
        pruneMissing: body.pruneMissing,
      },
    });
  },

  uploadCourseMedia: async (file, mediaType) => {
    const DIRECT_UPLOAD_THRESHOLD_BYTES = 3.5 * 1024 * 1024;
    if (file.size > DIRECT_UPLOAD_THRESHOLD_BYTES) {
      const signed = await apiRequest("/api/admin/courses/media?mode=sign", {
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
    return apiRequest("/api/admin/courses/media", {
      method: "POST",
      body: fd,
    });
  },

  createModule: (body) =>
    apiRequest("/api/admin/modules", {
      method: "POST",
      body,
    }),

  updateModule: (moduleId, body) =>
    apiRequest(`/api/admin/modules/${moduleId}`, {
      method: "PATCH",
      body,
    }),

  deleteModule: (moduleId) =>
    apiRequest(`/api/admin/modules/${moduleId}`, {
      method: "DELETE",
    }),

  getLesson: (lessonId) => apiRequest(`/api/admin/lessons/${lessonId}`),

  createLesson: (body) =>
    apiRequest("/api/admin/lessons", {
      method: "POST",
      body,
    }),

  updateLesson: (lessonId, body) =>
    apiRequest(`/api/admin/lessons/${lessonId}`, {
      method: "PATCH",
      body,
    }),

  deleteLesson: (lessonId) =>
    apiRequest(`/api/admin/lessons/${lessonId}`, {
      method: "DELETE",
    }),

  duplicateLesson: (lessonId) =>
    apiRequest(`/api/admin/lessons/${lessonId}/duplicate`, {
      method: "POST",
    }),

  // 2b. Courses 60-Day Syllabus (/api/v1/admin/courses*)
  listV1Courses: (search = "") => apiRequest(`/api/v1/admin/courses${qs({ search })}`),

  getV1CourseDetail: (courseId) => apiRequest(`/api/v1/admin/courses/${courseId}`),

  seed60DaySyllabus: (courseId) =>
    apiRequest(`/api/v1/admin/courses/${courseId}/lessons`, {
      method: "POST",
      body: { action: "seed_60_days" },
    }),

  getV1DailyLesson: (courseId, lessonId) =>
    apiRequest(`/api/v1/admin/courses/${courseId}/lessons/${lessonId}`),

  createV1DailyLesson: (courseId, body) =>
    apiRequest(`/api/v1/admin/courses/${courseId}/lessons`, {
      method: "POST",
      body,
    }),

  updateV1DailyLesson: (courseId, lessonId, body) =>
    apiRequest(`/api/v1/admin/courses/${courseId}/lessons/${lessonId}`, {
      method: "PATCH",
      body,
    }),

  deleteV1DailyLesson: (courseId, lessonId) =>
    apiRequest(`/api/v1/admin/courses/${courseId}/lessons/${lessonId}`, {
      method: "DELETE",
    }),

  importV1DailyLessonsCsv: (courseId, body) => {
    if (body.file) {
      const formData = new FormData();
      formData.append("file", body.file);
      if (typeof body.defaultIsPublished === "boolean") {
        formData.append("defaultIsPublished", String(body.defaultIsPublished));
      }
      return apiRequest(`/api/v1/admin/courses/${courseId}/lessons/import`, {
        method: "POST",
        body: formData,
      });
    }
    return apiRequest(`/api/v1/admin/courses/${courseId}/lessons/import`, {
      method: "POST",
      body: {
        csv: body.csv || "",
        defaultIsPublished: body.defaultIsPublished,
      },
    });
  },

  uploadV1CourseAttachment: async (file, kind) => {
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
    return apiRequest("/api/v1/admin/courses/upload", { method: "POST", body: fd });
  },

  // 3. Vocabulary
  listVocabCategories: () => apiRequest("/api/admin/vocabulary/categories"),

  createVocabCategory: (body) =>
    apiRequest("/api/admin/vocabulary/categories", { method: "POST", body }),

  updateVocabCategory: (id, body) =>
    apiRequest(`/api/admin/vocabulary/categories/${id}`, { method: "PUT", body }),

  deleteVocabCategory: (id) =>
    apiRequest(`/api/admin/vocabulary/categories/${id}`, { method: "DELETE" }),

  listVocabWords: (params) => apiRequest(`/api/admin/vocabulary/words${qs(params)}`),

  createVocabWord: (body) =>
    apiRequest("/api/admin/vocabulary/words", {
      method: "POST",
      body,
    }),

  updateVocabWord: (id, body) =>
    apiRequest(`/api/admin/vocabulary/words/${id}`, {
      method: "PUT",
      body,
    }),

  deleteVocabWord: (id) =>
    apiRequest(`/api/admin/vocabulary/words/${id}`, {
      method: "DELETE",
    }),

  importVocabCsv: (input) => {
    if (typeof input !== "string" && input.file) {
      const formData = new FormData();
      formData.append("file", input.file);
      if (input.defaultCategoryId) formData.append("defaultCategoryId", input.defaultCategoryId);
      if (typeof input.defaultIsPublished === "boolean") {
        formData.append("defaultIsPublished", String(input.defaultIsPublished));
      }
      return apiRequest("/api/admin/vocabulary/import", {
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
    return apiRequest("/api/admin/vocabulary/import", {
      method: "POST",
      body,
    });
  },

  // 4. Reading
  listReadingCategories: () => apiRequest("/api/v1/admin/reading/categories"),

  createReadingCategory: (body) =>
    apiRequest("/api/v1/admin/reading/categories", {
      method: "POST",
      body,
    }),

  updateReadingCategory: (id, body) =>
    apiRequest(`/api/v1/admin/reading/categories/${id}`, {
      method: "PUT",
      body,
    }),

  deleteReadingCategory: (id) =>
    apiRequest(`/api/v1/admin/reading/categories/${id}`, {
      method: "DELETE",
    }),

  listReadingPassages: (params) =>
    apiRequest(`/api/v1/admin/reading/passages${qs(params)}`),

  getReadingPassage: (id) => apiRequest(`/api/v1/admin/reading/passages/${id}`),

  createReadingPassage: (body) =>
    apiRequest("/api/v1/admin/reading/passages", {
      method: "POST",
      body,
    }),

  updateReadingPassage: (id, body) =>
    apiRequest(`/api/v1/admin/reading/passages/${id}`, {
      method: "PUT",
      body,
    }),

  deleteReadingPassage: (id) =>
    apiRequest(`/api/v1/admin/reading/passages/${id}`, {
      method: "DELETE",
    }),

  importReadingCsv: (body) => {
    if (body.file) {
      const formData = new FormData();
      formData.append("file", body.file);
      if (body.defaultCategoryId) formData.append("defaultCategoryId", body.defaultCategoryId);
      if (typeof body.defaultIsPublished === "boolean") {
        formData.append("defaultIsPublished", String(body.defaultIsPublished));
      }
      return apiRequest("/api/v1/admin/reading/passages/import", {
        method: "POST",
        body: formData,
      });
    }
    return apiRequest("/api/v1/admin/reading/passages/import", {
      method: "POST",
      body: {
        csv: body.csv || "",
        defaultCategoryId: body.defaultCategoryId,
        defaultIsPublished: body.defaultIsPublished,
      },
    });
  },

  // 5. Sentence Patterns (list/detail/CRUD return direct JSON; /import returns { success, data })
  listPatterns: () => apiRequest("/api/v1/patterns", { directJson: true }),

  getPattern: (id) => apiRequest(`/api/v1/patterns/${id}`, { directJson: true }),

  createPattern: (body) =>
    apiRequest("/api/v1/patterns", { method: "POST", body, directJson: true }),

  updatePattern: (id, body) =>
    apiRequest(`/api/v1/patterns/${id}`, { method: "PUT", body, directJson: true }),

  deletePattern: (id) =>
    apiRequest(`/api/v1/patterns/${id}`, { method: "DELETE", directJson: true }),

  importPatternsCsv: (body) => {
    if (body.file) {
      const formData = new FormData();
      formData.append("file", body.file);
      if (body.defaultCategoryName) formData.append("defaultCategoryName", body.defaultCategoryName);
      if (body.defaultLevel) formData.append("defaultLevel", body.defaultLevel);
      if (typeof body.defaultIsPremium === "boolean") {
        formData.append("defaultIsPremium", String(body.defaultIsPremium));
      }
      return apiRequest("/api/v1/patterns/import", {
        method: "POST",
        body: formData,
      });
    }
    return apiRequest("/api/v1/patterns/import", {
      method: "POST",
      body: {
        csv: body.csv || "",
        defaultCategoryName: body.defaultCategoryName,
        defaultLevel: body.defaultLevel,
        defaultIsPremium: body.defaultIsPremium,
      },
    });
  },

  // 6. Users
  listUsers: (params) => apiRequest(`/api/v1/admin/students${qs(params)}`),

  getUserDetail: (id) => apiRequest(`/api/v1/admin/students/${id}`),

  updateUserStatus: (id, status) =>
    apiRequest(`/api/v1/admin/students/${id}/status`, {
      method: "PATCH",
      body: { status },
    }),

  updateUserRole: (id, role) =>
    apiRequest(`/api/v1/admin/students/${id}/role`, {
      method: "PATCH",
      body: { role },
    }),

  updateUserSubscription: (id, body) =>
    apiRequest(`/api/v1/admin/students/${id}/subscription`, {
      method: "PATCH",
      body,
    }),

  // 7. Payments
  listPurchases: (params) => apiRequest(`/api/v1/admin/purchases${qs(params)}`),

  createManualPurchase: (body) =>
    apiRequest("/api/v1/admin/purchases", {
      method: "POST",
      body,
    }),

  updatePurchaseStatus: (purchaseId, body) =>
    apiRequest(`/api/v1/admin/purchases/${purchaseId}`, { method: "PATCH", body }),

  // 8. Analytics
  getAnalytics: (range) => apiRequest(`/api/v1/admin/analytics?range=${range}`),

  // 10. Site Settings
  getSiteSettings: () => apiRequest("/api/v1/admin/settings"),

  updateSiteSettings: (body) =>
    apiRequest("/api/v1/admin/settings", {
      method: "PATCH",
      body,
    }),

  // 11. Android App (APK on Vercel Blob)
  getApkStatus: () => apiRequest("/api/v1/admin/apk"),

  finalizeApkUpload: (body) =>
    apiRequest("/api/v1/admin/apk/finalize", {
      method: "POST",
      body,
    }),

  deleteApkRelease: () =>
    apiRequest("/api/v1/admin/apk", {
      method: "DELETE",
    }),

  // 12. Notifications
  listNotifications: (params) => apiRequest(`/api/v1/admin/notifications${qs(params)}`),

  sendNotifications: (body) =>
    apiRequest("/api/v1/admin/notifications", {
      method: "POST",
      body,
    }),

  deleteNotification: (id) =>
    apiRequest(`/api/v1/admin/notifications/${id}`, {
      method: "DELETE",
    }),

  // 13. Listening Practice (YouTube Videos)
  listListeningVideos: (params) => apiRequest(`/api/v1/admin/listening${qs(params)}`),

  createListeningVideo: (body) =>
    apiRequest("/api/v1/admin/listening", {
      method: "POST",
      body,
    }),

  updateListeningVideo: (id, body) =>
    apiRequest(`/api/v1/admin/listening/${id}`, {
      method: "PATCH",
      body,
    }),

  deleteListeningVideo: (id) =>
    apiRequest(`/api/v1/admin/listening/${id}`, {
      method: "DELETE",
    }),

  // 14. Database Backup & Recovery (Super Admin)
  getBackupDashboard: () => apiRequest("/api/v1/admin/backups"),

  createBackup: (body) =>
    apiRequest("/api/v1/admin/backups", {
      method: "POST",
      body,
    }),

  createAndDownloadBackup: (body) =>
    authorizedBinaryFetch("/api/v1/admin/backups", {
      method: "POST",
      body: { ...body, directDownload: true },
    }),

  downloadStoredBackup: (jobId) =>
    authorizedBinaryFetch(`/api/v1/admin/backups/${jobId}/download`, {
      method: "GET",
    }),

  getBackupDetail: (jobId) => apiRequest(`/api/v1/admin/backups/${jobId}`),

  deleteBackup: (jobId) =>
    apiRequest(`/api/v1/admin/backups/${jobId}`, {
      method: "DELETE",
    }),

  previewRestore: ({ file, backupJobId, mode, selectedCollections }) => {
    if (file) {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("mode", mode);
      fd.append("selectedCollections", JSON.stringify(selectedCollections || []));
      return apiRequest("/api/v1/admin/backups/restore/preview", {
        method: "POST",
        body: fd,
      });
    }
    return apiRequest("/api/v1/admin/backups/restore/preview", {
      method: "POST",
      body: { backupJobId, mode, selectedCollections: selectedCollections || [] },
    });
  },

  executeRestore: ({ file, backupJobId, mode, selectedCollections, confirmed, confirmText }) => {
    if (file) {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("mode", mode);
      fd.append("selectedCollections", JSON.stringify(selectedCollections || []));
      fd.append("confirmed", String(Boolean(confirmed)));
      fd.append("confirmText", String(confirmText || ""));
      return apiRequest("/api/v1/admin/backups/restore", {
        method: "POST",
        body: fd,
      });
    }
    return apiRequest("/api/v1/admin/backups/restore", {
      method: "POST",
      body: {
        backupJobId,
        mode,
        selectedCollections: selectedCollections || [],
        confirmed: Boolean(confirmed),
        confirmText: String(confirmText || ""),
      },
    });
  },

  getBackupSchedule: () => apiRequest("/api/v1/admin/backups/schedule"),

  updateBackupSchedule: (body) =>
    apiRequest("/api/v1/admin/backups/schedule", {
      method: "PATCH",
      body,
    }),

  runScheduledBackup: (force = false) =>
    apiRequest("/api/v1/admin/backups/cron", {
      method: "POST",
      body: { force: Boolean(force) },
    }),

  listBackupAuditLogs: (limit = 50) =>
    apiRequest(`/api/v1/admin/backups/audit${qs({ limit })}`),

  // 15. Word of the Day (CEFR Selection + 3x Daily Notifications)
  getWordOfTheDayAdmin: (params) =>
    apiRequest(`/api/v1/admin/word-of-the-day${qs(params)}`),

  updateWordOfTheDayConfig: (body) =>
    apiRequest("/api/v1/admin/word-of-the-day", {
      method: "PATCH",
      body,
    }),

  sendWordOfTheDayNow: (body) =>
    apiRequest("/api/v1/admin/word-of-the-day", {
      method: "POST",
      body,
    }),
};
