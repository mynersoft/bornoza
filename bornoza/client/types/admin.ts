export type AdminSectionId =
  | "overview"
  | "courses"
  | "vocabulary"
  | "reading"
  | "patterns"
  | "users"
  | "payments"
  | "ai"
  | "analytics"
  | "apk"
  | "settings";

export interface AdminDashboardOverview {
  generatedAt: string;
  students: {
    totalRegistered: number;
    activeAccounts: number;
    activeLast7Days: number;
    dailyActiveUsers: number;
    dauPercentOfActive: number;
    newToday: number;
    newLast7Days: number;
    suspended: number;
    deactivated: number;
    dailyActiveTrend: Array<{
      date: string;
      dayShort: string;
      isToday: boolean;
      activeUsers: number;
    }>;
  };
  courseCompletion: {
    overallPercent: number;
    publishedCourses?: number;
    publishedLessons?: number;
    publishedWords: number;
    publishedPatterns: number;
    publishedPassages: number;
    vocabQuizAttempts?: number;
    readingQuizAttempts?: number;
    avgReadingQuizScore?: number;
    modules: Array<{
      key: string;
      title: string;
      percent: number;
      completions: number;
      mastered: number;
      activeLearners: number;
      catalogCount: number;
      summary: string;
    }>;
  };
  aiUsage: {
    configured: boolean;
    provider: string;
    model: string;
    totalInteractions: number;
    todayInteractions: number;
    speakingTurnsTotal: number;
    speakingTurnsToday: number;
    speakingEvaluationsTotal: number;
    speakingEvaluationsToday: number;
    avgSpeakingScore: number;
    chatGrammarChecksTotal: number;
    chatGrammarChecksToday: number;
    chatMistakesFixedTotal: number;
  };
  subscriptions: {
    totalStudents: number;
    freeCount: number;
    trialCount: number;
    paidActiveCount?: number;
    activeCount?: number;
    premiumOrTrialCount?: number;
    expiredCount: number;
    cancelledCount: number;
    paidConversionPercent?: number;
    paidRatioPercent?: number;
    expiringSoonCount: number;
    plans?: Record<string, number>;
  };
  purchases: {
    totalRevenue: number;
    monthRevenue: number;
    todayRevenue: number;
    totalOrders: number;
    paidCount: number;
    pendingCount: number;
    failedCount: number;
    cancelledCount: number;
    currency: string;
    topCourses: Array<{
      courseId: string;
      courseTitle: string;
      salesCount: number;
      revenue: number;
    }>;
    recentPurchases: Array<{
      purchaseId: string;
      tranId: string;
      courseTitle: string;
      studentUid: string;
      studentName: string;
      status: string;
      amount: number;
      currency: string;
      gateway: string;
      cardIssuer: string;
      paidAt: string | null;
      createdAt: string | null;
    }>;
  };
  systemHealth: {
    status?: string;
    overallStatus?: string;
    summaryLabel?: string;
    checks: Array<{
      key: string;
      label: string;
      status: string;
      detail: string;
    }>;
    uptimeSeconds: number;
    uptimeLabel?: string;
    memoryUsedMb: number;
    memoryRssMb: number;
  };
}

// --- Courses (Hierarchical + 60-Day Syllabus) ---
export type AdminLessonContentBlockType = "video" | "pdf" | "text" | "image";

export interface AdminLessonContentBlock {
  id?: string;
  type: AdminLessonContentBlockType;
  title: string;
  description: string;
  url: string;
  publicId: string;
  text: string;
  alt: string;
  durationSeconds: number;
  order: number;
  isDownloadable: boolean;
}

export interface AdminHierarchicalLesson {
  id: string;
  courseId: string;
  moduleId: string;
  title: string;
  subtitle: string;
  description: string;
  order: number;
  estimatedDurationMinutes: number;
  isPremium: boolean;
  isPublished: boolean;
  contentCount: number;
  contentTypes: string[];
  content?: AdminLessonContentBlock[];
}

export interface AdminCourseModule {
  id: string;
  courseId: string;
  title: string;
  description: string;
  order: number;
  isPublished: boolean;
  lessonCount: number;
  lessons: AdminHierarchicalLesson[];
}

export interface AdminHierarchicalCourse {
  id: string;
  title: string;
  slug: string;
  subtitle: string;
  description: string;
  thumbnailUrl: string;
  thumbnailPublicId: string;
  level: string;
  category: string;
  durationDays: number;
  isPremium: boolean;
  price: number;
  isPublished: boolean;
  totalModules: number;
  totalLessons: number;
  updatedAt: string | null;
}

export interface AdminV1CourseSummary {
  id: string;
  title: string;
  slug: string;
  subtitle: string;
  description: string;
  level: string;
  durationDays: number;
  coverImageUrl: string | null;
  isPremium: boolean;
  isPublished: boolean;
  lessonCount: number;
  publishedLessonCount: number;
  daysCovered: number;
  attachmentCount: number;
  quizQuestionCount: number;
  updatedAt: string;
}

export interface AdminV1Attachment {
  attachmentId: string;
  type: "pdf" | "video" | "image" | "audio" | "link";
  title: string;
  url: string;
  publicId: string | null;
  mimeType: string;
  sizeBytes: number;
}

export interface AdminV1DailyLessonSummary {
  id: string;
  courseId: string;
  dayNumber: number;
  orderInDay: number;
  title: string;
  summary: string;
  estimatedMinutes: number;
  isFreePreview: boolean;
  isPublished: boolean;
  hasTextContent: boolean;
  hasGrammar: boolean;
  grammarTitle: string;
  vocabCount: number;
  quizCount: number;
  attachmentsCount: number;
  updatedAt: string;
}

export interface AdminV1DailyLessonDetail extends AdminV1DailyLessonSummary {
  textContent: string;
  grammarTopic: {
    title: string;
    formula: string;
    explanation: string;
    examples: Array<{ en: string; bn: string }>;
  };
  vocabularyItems: Array<{
    word: string;
    meaningBn: string;
    pronunciation: string;
    partOfSpeech: string;
    exampleEn: string;
    exampleBn: string;
  }>;
  quizQuestions: Array<{
    questionId: string;
    type: "mcq" | "true_false" | "short_answer";
    prompt: string;
    options: string[];
    correctAnswer: string;
    explanationBn: string;
  }>;
  attachments: AdminV1Attachment[];
}

// --- Vocabulary ---
export interface AdminVocabCategory {
  id: string;
  name: string;
  slug: string;
  description: string;
  icon: string;
  image: string | null;
  sortOrder: number;
  isActive: boolean;
  wordCount: number;
}

export interface AdminVocabWord {
  id: string;
  word: string;
  slug: string;
  meaning: string;
  pronunciation: string;
  imageUrl: string | null;
  partOfSpeech: string;
  level: string;
  categoryId: string;
  categoryName: string;
  examples: Array<{ en: string; bn: string }>;
  synonyms: string[];
  antonyms: string[];
  tags: string[];
  difficulty: number;
  isPublished: boolean;
  sortOrder: number;
}

export interface AdminImportResult {
  totalRows: number;
  inserted: number;
  duplicates: number;
  createdCategories?: number;
  createdCourses?: number;
  createdModules?: number;
  createdLessons?: number;
  errors: string[];
}

// --- Reading ---
export interface AdminReadingCategory {
  id: string;
  name: string;
  slug: string;
  description: string;
  icon: string;
  sortOrder: number;
  isActive: boolean;
  passageCount: number;
}

export interface AdminReadingPassageSummary {
  id: string;
  title: string;
  slug: string;
  level: string;
  categoryId: string;
  categoryName?: string;
  estimatedMinutes: number;
  isPublished: boolean;
  sentenceCount: number;
  vocabCount: number;
  questionCount: number;
}

export interface AdminReadingPassageDetail extends AdminReadingPassageSummary {
  englishText: string;
  bengaliTranslation: string;
  sentences: Array<{
    sentenceId: string;
    order: number;
    en: string;
    bn: string;
  }>;
  vocabulary: Array<{
    word: string;
    meaningBn: string;
    pronunciation: string;
    partOfSpeech: string;
    example: string;
  }>;
  questions: Array<{
    questionId: string;
    type: "mcq" | "true_false" | "short_answer";
    prompt: string;
    options: string[];
    correctAnswer: string;
    explanationBn: string;
  }>;
}

// --- Sentence Patterns ---
export interface AdminPatternSummary {
  id: string;
  title: string;
  meaning: string;
  categoryName: string;
  isPremium: boolean;
  order: number;
  sentenceCount: number;
}

export interface AdminPatternDetail {
  id: string;
  title: string;
  meaning: string;
  categoryName: string;
  explanation: string;
  isPremium: boolean;
  order: number;
  examples: Array<{ id?: string; en: string; bn: string }>;
}

// --- Users ---
export interface AdminUserSummary {
  id: string;
  firebaseUid: string;
  name: string;
  email: string;
  photoUrl: string | null;
  role: "student" | "admin";
  status: "active" | "suspended" | "deactivated";
  subscriptionStatus: "free" | "trial" | "active" | "expired" | "cancelled";
  subscriptionPlan: "free" | "monthly" | "yearly" | "lifetime";
  subscriptionLabel: string;
  subscriptionExpiresAt: string | null;
  learningLevel: string;
  dailyGoalMinutes: number;
  authProviders: string[];
  lastLoginAt: string | null;
  createdAt: string | null;
  progressSummary: {
    vocabularyLearned: number;
    patternsPracticed: number;
    readingCompleted: number;
    readingMinutes: number;
  };
}

export interface AdminUserListResponse {
  items: AdminUserSummary[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  counts: {
    totalStudents: number;
    activeCount: number;
    suspendedCount: number;
    deactivatedCount: number;
    premiumActiveCount: number;
    adminCount: number;
  };
}

export interface AdminUserDetailResponse {
  student: AdminUserSummary;
  stats: Record<string, number | string>;
  coursePurchases: Array<{
    purchaseId: string;
    tranId: string;
    courseId: string;
    courseTitle: string;
    gateway: string;
    status: string;
    amount: number;
    currency: string;
    cardType: string;
    cardIssuer: string;
    paidAt: string | null;
    createdAt: string | null;
  }>;
  streakCalendar: {
    currentStreak: number;
    longestStreak: number;
    totalActiveDays: number;
  };
}

// --- Payments ---
export interface AdminPurchaseRecord {
  purchaseId: string;
  tranId: string;
  userId: string;
  studentName: string;
  studentEmail: string;
  courseId: string;
  courseTitle: string;
  courseLevel: string;
  gateway: string;
  status: "paid" | "pending" | "failed" | "cancelled" | "validation_failed";
  amount: number;
  storeAmount: number;
  currency: string;
  cardType: string;
  cardIssuer: string;
  bankTranId: string;
  valId: string;
  failureReason: string;
  adminNote: string;
  paidAt: string | null;
  createdAt: string | null;
}

export interface AdminPurchaseListResponse {
  items: AdminPurchaseRecord[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  summary: {
    totalRevenue: number;
    monthRevenue: number;
    todayRevenue: number;
    totalOrders: number;
    paidCount: number;
    pendingCount: number;
    failedCount: number;
    cancelledCount: number;
    currency: string;
    topCourses: Array<{
      courseId: string;
      courseTitle: string;
      salesCount: number;
      revenue: number;
    }>;
  };
  courses: Array<{
    id: string;
    title: string;
    price: number;
    isPremium: boolean;
    isPublished: boolean;
    level: string;
  }>;
}

// --- AI Settings ---
export interface AdminAiConfig {
  isEnabled: boolean;
  provider: string;
  model: string;
  temperature: number;
  maxOutputTokens: number;
  requestTimeoutMs: number;
  apiKeyConfigured: boolean;
  activeKeyEnvVar: string;
  instructions: {
    speakingPartnerPrompt: string;
    speakingEvaluationPrompt: string;
    chatGrammarPrompt: string;
  };
  conversation: {
    defaultAccent: string;
    defaultTopic: string;
    defaultLevel: string;
    maxHistoryTurns: number;
    enableBanglaFeedback: boolean;
  };
  limits: {
    enforceLimits: boolean;
    rpmPerUser: number;
    freeDailyCallsPerUser: number;
    premiumDailyCallsPerUser: number;
    dailyCostCapUsd: number;
  };
  pricing: {
    inputUsdPer1M: number;
    outputUsdPer1M: number;
  };
  updatedBy: string;
  updatedAt: string | null;
}

export interface AdminAiUsageBucket {
  requests: number;
  successCount: number;
  errorCount: number;
  blockedCount: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
  avgLatencyMs: number;
  errorRatePercent: number;
}

export interface AdminAiOverviewResponse {
  generatedAt: string;
  config: AdminAiConfig;
  catalog: {
    providers: Array<{
      id: string;
      label: string;
      envVar: string;
      keyConfigured: boolean;
      supportsFreeTier: boolean;
      defaultModel: string;
      models: Array<{ id: string; label: string; tier?: string }>;
    }>;
    speakingTopics: string[];
  };
  usage: {
    windowDays: number;
    today: AdminAiUsageBucket;
    window: AdminAiUsageBucket;
    allTime: AdminAiUsageBucket & { legacyInteractions: number };
    dailySeries: Array<{
      date: string;
      dayShort: string;
      isToday: boolean;
      requests: number;
      errors: number;
      tokens: number;
      costUsd: number;
    }>;
    byFeature: Array<{
      feature: string;
      label: string;
      requests: number;
      tokens: number;
      costUsd: number;
      avgLatencyMs: number;
    }>;
    recentLogs: Array<{
      id: string;
      userId: string;
      featureLabel: string;
      provider: string;
      model: string;
      totalTokens: number;
      estimatedCostUsd: number;
      latencyMs: number;
      status: string;
      errorCode: string;
      createdAt: string;
    }>;
  };
}

// --- Analytics ---
export type AdminAnalyticsRange = "daily" | "weekly" | "monthly";

export interface AdminAnalyticsBucket {
  key: string;
  label: string;
  newUsers: number;
  activeLearners: number;
  paidOrders: number;
  revenueBdt: number;
  aiRequests: number;
  aiTokens: number;
  aiCostUsd: number;
  learningEvents: number;
}

export interface AdminAnalyticsResponse {
  generatedAt: string;
  range: AdminAnalyticsRange;
  summary: {
    totalStudents: number;
    activeStudents: number;
    premiumStudents: number;
    publishedCourses: number;
    publishedWords: number;
    publishedPassages: number;
    totalPatterns: number;
    newUsers: number;
    paidOrders: number;
    revenueBdt: number;
    aiRequests: number;
    aiTokens: number;
    aiCostUsd: number;
    learningEvents: number;
  };
  series: AdminAnalyticsBucket[];
  topCourses: Array<{
    courseId: string;
    courseTitle: string;
    orders: number;
    revenueBdt: number;
  }>;
}

// --- Settings ---
export interface AdminSiteSettings {
  siteName: string;
  tagline: string;
  supportEmail: string;
  regionLabel: string;
  announcementBanner: string;
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string;
  ogImageUrl: string;
  maintenanceMode: boolean;
  registrationEnabled: boolean;
  features: {
    coursesEnabled: boolean;
    vocabularyEnabled: boolean;
    readingEnabled: boolean;
    patternsEnabled: boolean;
    aiSpeakingEnabled: boolean;
    communityEnabled: boolean;
    paymentsEnabled: boolean;
  };
  updatedBy?: string;
  updatedAt?: string | null;
}

export interface AdminSiteSettingsResponse {
  settings: AdminSiteSettings;
  adminPermissions: {
    envAdminEmails: string[];
    adminKeyConfigured: boolean;
    dbAdmins: Array<{
      id: string;
      name: string;
      email: string;
      status: string;
      lastLoginAt: string | null;
    }>;
  };
}

// --- Android App (APK on Vercel Blob) ---
export interface AdminApkRelease {
  fileName: string;
  apkUrl: string;
  downloadUrl: string;
  blobPathname: string;
  versionName: string;
  versionCode: number;
  fileSizeBytes: number;
  fileSizeLabel: string;
  releaseNotes: string;
  source: "vercel_blob" | "github";
  hasVercelBlobApk: boolean;
  uploadedBy: string;
  uploadedAt: string | null;
}

export interface PublicAppReleaseInfo {
  fileName: string;
  versionName: string;
  versionCode: number;
  fileSizeBytes: number;
  fileSizeLabel: string;
  releaseNotes: string;
  source: "vercel_blob" | "github";
  hasVercelBlobApk: boolean;
  uploadedAt: string | null;
  downloadUrl: string;
  directBlobUrl: string | null;
  fallbackGithubUrl: string;
  releasesUrl: string;
}

export interface AdminApkStatusResponse {
  blobConfigured: boolean;
  release: AdminApkRelease;
  publicInfo: PublicAppReleaseInfo;
  deletedOldCount?: number;
  deletedCount?: number;
}
