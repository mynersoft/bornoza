export type LearningLevel = "Beginner" | "Intermediate" | "Advanced";

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  photoUrl?: string | null;
  role: string;
  status: string;
  learningLevel?: string;
  dailyGoalMinutes?: number;
  createdAt?: string;
}

export interface UserProfileDoc {
  userId?: string;
  email?: string;
  displayName?: string;
  learningLevel?: LearningLevel;
  dailyGoalMinutes?: number;
  banglaExplanations?: boolean;
  currentDay?: number;
  streakDays?: number;
  accountStatus?: string;
}

// ============================================================================
// STUDENT UNIFIED PROGRESS DASHBOARD
// ============================================================================

export interface StudentProfileSummary {
  id: string;
  name: string;
  email: string;
  photoUrl?: string | null;
  role: string;
  planLabel: string;
  learningLevel: string;
  dailyGoalMinutes: number;
  timezone: string;
}

export interface StudentDashboardStats {
  streakDays: number;
  vocabularyLearned: number;
  patternsPracticed: number;
  speakingSessions: number;
  speakingMinutes: number;
  chatMessagesSent: number;
  quizzesCompleted: number;
  activeChatRooms: number;
  readingPassagesCompleted: number;
  readingMinutes: number;
  videoCallSessions: number;
  videoCallMinutes: number;
  todayActiveMinutes: number;
  todayGoalProgressPercent: number;
  purchasedCoursesCount: number;
}

export interface PurchasedCourseItem {
  courseId: string;
  title: string;
  subtitle?: string;
  level: string;
  category: string;
  price: number;
  currency: string;
  amountPaid: number;
  paidAt: string;
  tranId: string;
  totalLessons: number;
  completedLessons: number;
  completionPercent: number;
}

export interface RecommendedCourseItem {
  courseId: string;
  title: string;
  subtitle?: string;
  level: string;
  category: string;
  isPremium: boolean;
  price: number;
  totalLessons: number;
  durationDays: number;
}

export interface WeeklyActivityDay {
  date: string;
  dayNumber: string;
  dayShort: string;
  isToday: boolean;
  patternsActive: boolean;
  speakingActive: boolean;
  vocabularyActive: boolean;
  readingActive: boolean;
  practiceActive: boolean;
  videoCallActive: boolean;
}

export interface StreakCalendarData {
  monthLabel: string;
  year: number;
  month: number;
  daysInMonth: number;
  firstDayOfWeek: number;
  todayDay: number;
  activeDaysOfMonth: number[];
  longestStreak: number;
  totalActiveDays: number;
}

export interface CourseReportModule {
  key: string;
  title: string;
  percent: number;
  summary: string;
  route: string;
}

export interface ReadingReportRecentAttempt {
  id: string;
  passageId: string;
  passageTitle: string;
  level: string;
  mode: string;
  scorePercent: number;
  createdAt: string;
}

export interface ReadingReportSummary {
  completedPassages: number;
  inProgressPassages: number;
  totalPassages: number;
  completionPercent: number;
  totalMinutes: number;
  todayMinutes: number;
  dailyGoalMinutes: number;
  quizAttemptsCount: number;
  averageQuizScore: number;
  readAloudCount: number;
  averageReadAloudScore: number;
  recentAttempts: ReadingReportRecentAttempt[];
}

export interface RecentActivityItem {
  id: string;
  type: string;
  title: string;
  subtitle: string;
  detail: string;
  route: string;
  createdAt: string;
}

export interface StudentDashboardData {
  user: StudentProfileSummary;
  stats: StudentDashboardStats;
  purchasedCourses: PurchasedCourseItem[];
  recommendedCourses: RecommendedCourseItem[];
  weekRangeLabel: string;
  weeklyActivity: WeeklyActivityDay[];
  streakCalendar: StreakCalendarData;
  readingReport: ReadingReportSummary;
  courseReport: {
    overallPercent: number;
    modules: CourseReportModule[];
  };
  recentActivities: RecentActivityItem[];
}

// ============================================================================
// VOCABULARY
// ============================================================================

export interface VocabCategory {
  id: string;
  name: string;
  slug: string;
  description: string;
  icon: string;
  parentId?: string | null;
  wordCount: number;
  totalWordCount: number;
  subcategories: VocabCategory[];
}

export interface VocabExample {
  en: string;
  bn: string;
}

export interface VocabWordProgress {
  status: "new" | "learning" | "review" | "mastered" | string;
  isFavorite: boolean;
  correctCount: number;
  wrongCount: number;
  reviewCount: number;
  intervalDays: number;
  easeFactor?: number;
  repetition: number;
  nextReviewAt?: string | null;
  learnedAt?: string | null;
}

export interface VocabWord {
  id: string;
  word: string;
  slug?: string;
  meaning: string;
  pronunciation: string;
  imageUrl?: string | null;
  partOfSpeech: string;
  level: string;
  categoryId?: string;
  categoryName?: string;
  examples: VocabExample[];
  synonyms: string[];
  antonyms: string[];
  tags?: string[];
  difficulty?: number;
  status?: string;
  isFavorite?: boolean;
  progress?: VocabWordProgress | null;
}

export interface VocabDashboardData {
  greetingName: string;
  date: string;
  timezone: string;
  dailyGoal: number;
  newWordsDone: number;
  isGoalCompleted: boolean;
  reviewedToday: number;
  dueReviews: number;
  totalLearned: number;
  masteredCount: number;
  streak: number;
  categories: VocabCategory[];
  recentActivity: Array<{
    type: string;
    title: string;
    subtitle: string;
    timestamp: string;
  }>;
}

export interface VocabLearnSession {
  date: string;
  timezone: string;
  dailyGoal: number;
  newWordsDone: number;
  isGoalCompleted: boolean;
  words: VocabWord[];
}

export interface VocabReviewResponse {
  tab: string;
  page: number;
  limit: number;
  total: number;
  counts: {
    due: number;
    difficult: number;
    learning: number;
    mastered: number;
  };
  items: VocabWord[];
}

export interface VocabQuizQuestion {
  vocabularyId: string;
  questionType: "en_to_bn" | "bn_to_en" | "fill_blank" | "listening" | "matching" | string;
  prompt: string;
  hint?: string;
  options: string[];
  leftItems?: Array<{ vocabularyId: string; word: string; pronunciation: string }>;
  rightItems?: Array<{ optionId: string; meaning: string }>;
}

export interface VocabQuizSubmitResponse {
  attemptId: string;
  quizType: string;
  totalQuestions: number;
  correctAnswers: number;
  wrongAnswers: number;
  score: number;
  timeTaken: number;
  results: Array<{
    vocabularyId: string;
    questionType: string;
    word: string;
    meaning: string;
    selectedAnswer: string;
    correctAnswer: string;
    isCorrect: boolean;
  }>;
}

export interface VocabSentenceCheckResult {
  aiConfigured: boolean;
  isValidBasic: boolean;
  containsWord: boolean;
  isCorrect: boolean;
  correctedSentence: string;
  feedbackBn: string;
}

export interface VocabProgressAnalytics {
  timezone: string;
  streak: number;
  weeklyActivity: Array<{
    date: string;
    newWords: number;
    reviewedWords: number;
    quizCount: number;
    speakingMinutes: number;
    isGoalCompleted: boolean;
  }>;
  statusBreakdown: {
    new: number;
    learning: number;
    review: number;
    mastered: number;
  };
  quizStats: {
    totalQuizzes: number;
    averageScore: number;
    accuracyPercent: number;
  };
  speakingStats: {
    totalSessions: number;
    avgGrammarScore: number;
    avgVocabularyScore: number;
    avgFluencyScore: number;
  };
}

export interface VocabSettings {
  dailyGoal: number;
  preferredLevel: string;
  preferredCategoryIds: string[];
  autoPronounce: boolean;
  reminderEnabled: boolean;
  reminderTime: string;
  timezone: string;
}

export interface WordOfTheDayData {
  word: string;
  meaning: string;
  pronunciation?: string;
  partOfSpeech?: string;
  level?: string;
  exampleEn?: string;
  exampleBn?: string;
}

// ============================================================================
// SENTENCE PATTERNS
// ============================================================================

export interface PatternSummary {
  id: string;
  title: string;
  meaning: string;
  categoryName: string;
  isPremium: boolean;
  order: number;
  sentenceCount: number;
}

export interface PatternExample {
  id: string;
  en: string;
  bn: string;
}

export interface PatternDetail {
  id: string;
  title: string;
  meaning: string;
  categoryName: string;
  explanation: string;
  isPremium: boolean;
  order: number;
  examples: PatternExample[];
}

// ============================================================================
// AI SPEAKING PARTNER
// ============================================================================

export interface SpeakingCorrection {
  hasMistake?: boolean;
  original: string;
  corrected: string;
  explanationBn: string;
}

export interface SpeakingTurnResponse {
  reply: string;
  correction?: SpeakingCorrection | null;
}

// ============================================================================
// READING PRACTICE
// ============================================================================

export interface ReadingCategory {
  id: string;
  name: string;
  slug: string;
  description: string;
  icon: string;
  passageCount: number;
}

export interface ReadingSentence {
  sentenceId: string;
  order: number;
  en: string;
  bn: string;
}

export interface ReadingVocabItem {
  word: string;
  meaningBn: string;
  pronunciation: string;
  partOfSpeech: string;
  example: string;
}

export interface ReadingQuestion {
  questionId: string;
  type: "mcq" | "true_false" | "short_answer" | string;
  prompt: string;
  options: string[];
  correctAnswer: string;
  explanationBn: string;
}

export interface ReadingPassageSummary {
  id: string;
  title: string;
  slug: string;
  level: string;
  categoryId: string;
  categoryName: string;
  estimatedMinutes: number;
  sentenceCount: number;
  vocabCount: number;
  questionCount: number;
  status: string;
  lastSentenceIndex: number;
  progressPercent: number;
  totalSeconds: number;
  lastReadAt?: string | null;
  completedAt?: string | null;
}

export interface ReadingPassageDetail extends ReadingPassageSummary {
  englishText: string;
  bengaliTranslation: string;
  sentences: ReadingSentence[];
  vocabulary: ReadingVocabItem[];
  questions: ReadingQuestion[];
}

export interface ReadingAttemptRecord {
  id: string;
  passageId: string;
  passageTitle: string;
  level: string;
  mode: string;
  scorePercent: number;
  correctCount: number;
  totalCount: number;
  answers: Array<{
    questionId: string;
    userAnswer: string;
    isCorrect: boolean;
    correctAnswer: string;
    explanationBn: string;
  }>;
  textMatchingSummary?: {
    matchedWords: number;
    missingWords: number;
    extraWords: number;
    mismatchedWords: number;
  } | null;
  createdAt: string;
}

export interface ReadingSettings {
  preferredLevel: string;
  accent: string;
  voiceName: string;
  defaultSpeed: number;
  showBengali: boolean;
  dailyGoalMinutes: number;
  reminderEnabled: boolean;
  reminderTime: string;
  timezone: string;
}

export interface ReadingDashboardData {
  stats: {
    dailyGoalMinutes: number;
    todayMinutes: number;
    completedPassagesCount: number;
    totalPublishedPassages: number;
    streakDays: number;
    longestStreak: number;
    totalReadingMinutes: number;
  };
  continueReading: ReadingPassageSummary | null;
  recent: ReadingPassageSummary[];
  recommended: ReadingPassageSummary[];
  history: ReadingAttemptRecord[];
  weekRangeLabel: string;
  weeklyActivity: Array<{
    date: string;
    dayNumber: string;
    dayShort: string;
    isToday: boolean;
    minutes: number;
    completedCount: number;
    isActive: boolean;
  }>;
  categories: ReadingCategory[];
  settings: ReadingSettings;
}

export interface ReadingWordLookup {
  word: string;
  found: boolean;
  meaningBn?: string | null;
  pronunciation: string;
  partOfSpeech: string;
  example: string;
  existingVocabularyId?: string | null;
  inUserVocabulary: boolean;
}

// ============================================================================
// COURSES & LESSONS
// ============================================================================

export interface LessonContentBlock {
  id: string;
  type: "video" | "pdf" | "text" | "image" | "audio" | string;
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

export interface LessonProgress {
  id: string;
  courseId: string;
  moduleId: string;
  lessonId: string;
  isCompleted: boolean;
  progressPercentage: number;
  lastContentId: string;
  lastPositionSeconds: number;
}

export interface LessonSummary {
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
  isLocked: boolean;
  contentCount: number;
  contentTypes: string[];
  content: LessonContentBlock[];
  progress?: LessonProgress | null;
}

export interface ModuleWithLessons {
  id: string;
  courseId: string;
  title: string;
  description: string;
  order: number;
  lessonCount: number;
  lessons: LessonSummary[];
}

export interface CourseSummary {
  id: string;
  title: string;
  slug: string;
  subtitle: string;
  description: string;
  thumbnailUrl: string;
  level: string;
  category: string;
  durationDays: number;
  isPremium: boolean;
  price: number;
  totalModules: number;
  totalLessons: number;
  completedLessons: number;
  completionPercentage: number;
  enrollmentStatus: string;
  continueLessonId?: string | null;
  hasAccess: boolean;
  isPurchased: boolean;
}

// ============================================================================
// CHAT & VIDEO CALLS
// ============================================================================

export interface ChatRoomSummary {
  id: string;
  name: string;
  description: string;
  avatarEmoji: string;
  roomType: "group" | "direct" | string;
  memberCount: number;
  maxMembers: number;
  onlineCount: number;
  isMember: boolean;
  lastMessageText: string;
  lastMessageAt?: string | null;
}

export interface ChatStudentSummary {
  id: string;
  name: string;
  badge: string;
  learningLevel: string;
}

export interface ChatMessageItem {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderBadge: string;
  isMine: boolean;
  text: string;
  replyTo?: {
    messageId: string;
    senderName: string;
    textPreview: string;
  } | null;
  aiCorrection?: {
    status: string;
    hasMistake: boolean;
    correctedText: string;
    tokens: Array<{ text: string; changed: boolean }>;
    explanationBn: string;
  };
  createdAt: string;
}

export interface CallParticipantSummary {
  userId: string;
  name: string;
  badge: string;
  audioMuted: boolean;
  videoEnabled: boolean;
  isSelf: boolean;
}

export interface CallRoomSummary {
  id: string;
  mode: "direct" | "random" | "group_public" | "group_private" | string;
  visibility: string;
  title: string;
  topic: string;
  learningLevel: string;
  hostUserId: string;
  hostName: string;
  targetUserId?: string | null;
  targetName: string;
  roomCode: string;
  status: "ringing" | "active" | "ended" | "declined" | "missed" | string;
  endedReason?: string;
  isRandom: boolean;
  provider: string;
  maxParticipants: number;
  participantCount: number;
  participants: CallParticipantSummary[];
  isHost: boolean;
  isJoined: boolean;
  startedAt?: string | null;
  createdAt: string;
}

export interface CallSignalMessage {
  id: string;
  roomId: string;
  fromUserId: string;
  toUserId: string;
  type: "offer" | "answer" | "ice" | "renegotiate" | "bye" | string;
  payload: string;
  createdAt: string;
}

export interface CallIceServer {
  urls: string[];
  username?: string;
  credential?: string;
}

export interface VocabSpeakingSession {
  id: string;
  transcript: string;
  duration: number;
  grammarScore: number;
  vocabularyScore: number;
  fluencyScore: number;
  feedback: string;
  createdAt: string;
}

export interface VocabHistoryResponse {
  page: number;
  limit: number;
  quizzes: Array<{
    id: string;
    quizType: string;
    totalQuestions: number;
    correctAnswers: number;
    wrongAnswers: number;
    score: number;
    timeTaken: number;
    completedAt: string;
  }>;
  speakingSessions: VocabSpeakingSession[];
  dailyActivities: Array<{
    date: string;
    dailyGoal: number;
    newWords: number;
    reviewedWords: number;
    quizCount: number;
    isGoalCompleted: boolean;
  }>;
}

export interface ChatMemberSummary {
  id: string;
  name: string;
  badge: string;
}

export interface ChatNotificationItem {
  type: string;
  messageId: string;
  roomId: string;
  roomName: string;
  roomType: "group" | "direct" | string;
  roomEmoji: string;
  senderId: string;
  senderName: string;
  senderBadge: string;
  textPreview: string;
  createdAt: string;
}
