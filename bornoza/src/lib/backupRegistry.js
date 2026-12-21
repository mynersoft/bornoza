// Strict allowlist and real dependency graph matching Bornoza's 35 domain Mongoose models.
// Backup system internal collections are intentionally excluded so restore operations
// can never overwrite backup history, chunks, schedules, or audit logs.

export const INTERNAL_BACKUP_COLLECTIONS = Object.freeze([
  "backupjobs",
  "backupchunks",
  "backupauditlogs",
  "backupconfigs",
]);

export const APP_COLLECTIONS = Object.freeze([
  { name: "users", model: "User", label: "Users", group: "Core", dependsOn: [], sensitive: true },
  { name: "sitesettings", model: "SiteSettings", label: "Site Settings", group: "Core", dependsOn: [], sensitive: true },
  { name: "userSettings", model: "UserSettings", label: "User Settings", group: "Core", dependsOn: ["users"], sensitive: true },
  { name: "notifications", model: "Notification", label: "Notifications", group: "Core", dependsOn: [], sensitive: false },
  { name: "tts_cache", model: "TtsCache", label: "TTS Audio Cache", group: "Core", dependsOn: [], sensitive: false },

  { name: "courses", model: "Course", label: "Courses", group: "Courses", dependsOn: [], sensitive: false },
  { name: "modules", model: "Module", label: "Course Modules", group: "Courses", dependsOn: ["courses"], sensitive: false },
  { name: "lessons", model: "Lesson", label: "Module Lessons", group: "Courses", dependsOn: ["courses", "modules"], sensitive: false },
  { name: "courselessons", model: "CourseLesson", label: "60-Day Course Lessons", group: "Courses", dependsOn: ["courses"], sensitive: false },
  { name: "lessonprogresses", model: "LessonProgress", label: "Lesson Progress", group: "Courses", dependsOn: ["courses", "modules", "lessons"], sensitive: false },
  { name: "coursepurchases", model: "CoursePurchase", label: "Course Purchases", group: "Payments", dependsOn: ["users", "courses"], sensitive: true },
  { name: "subscriptionpurchases", model: "SubscriptionPurchase", label: "Subscription Purchases", group: "Payments", dependsOn: ["users"], sensitive: true },

  { name: "vocabularycategories", model: "VocabularyCategory", label: "Vocabulary Categories", group: "Vocabulary", dependsOn: [], sensitive: false },
  { name: "vocabularies", model: "Vocabulary", label: "Vocabulary Words", group: "Vocabulary", dependsOn: ["vocabularycategories"], sensitive: false },
  { name: "uservocabularyprogresses", model: "UserVocabularyProgress", label: "Vocabulary Progress", group: "Vocabulary", dependsOn: ["vocabularies"], sensitive: false },
  { name: "vocabularydailyactivities", model: "VocabularyDailyActivity", label: "Vocabulary Daily Activity", group: "Vocabulary", dependsOn: ["vocabularies", "patterns"], sensitive: false },
  { name: "vocabularyquizattempts", model: "VocabularyQuizAttempt", label: "Vocabulary Quiz Attempts", group: "Vocabulary", dependsOn: ["vocabularies"], sensitive: false },

  { name: "patterns", model: "Pattern", label: "Sentence Patterns", group: "Skills", dependsOn: [], sensitive: false },
  { name: "userpatternprogresses", model: "UserPatternProgress", label: "Pattern Progress", group: "Skills", dependsOn: ["patterns"], sensitive: false },
  { name: "listeningvideos", model: "ListeningVideo", label: "Listening Videos", group: "Skills", dependsOn: [], sensitive: false },
  { name: "userlisteningprogresses", model: "UserListeningProgress", label: "Listening Progress", group: "Skills", dependsOn: ["listeningvideos"], sensitive: false },
  { name: "userlevelprogresses", model: "UserLevelProgress", label: "CEFR Level Progress", group: "Skills", dependsOn: [], sensitive: false },

  { name: "readingcategories", model: "ReadingCategory", label: "Reading Categories", group: "Reading", dependsOn: [], sensitive: false },
  { name: "readingpassages", model: "ReadingPassage", label: "Reading Passages", group: "Reading", dependsOn: ["readingcategories"], sensitive: false },
  { name: "userreadingprogresses", model: "UserReadingProgress", label: "Reading Progress", group: "Reading", dependsOn: ["readingpassages"], sensitive: false },
  { name: "readingattempts", model: "ReadingAttempt", label: "Reading Attempts", group: "Reading", dependsOn: ["readingpassages"], sensitive: false },
  { name: "readingdailyactivities", model: "ReadingDailyActivity", label: "Reading Daily Activity", group: "Reading", dependsOn: ["readingpassages"], sensitive: false },

  { name: "communityposts", model: "CommunityPost", label: "Community Posts", group: "Community", dependsOn: ["users"], sensitive: false },
  { name: "communitycomments", model: "CommunityComment", label: "Community Comments", group: "Community", dependsOn: ["users", "communityposts"], sensitive: false },
  { name: "communitylikes", model: "CommunityLike", label: "Community Likes", group: "Community", dependsOn: ["users", "communityposts"], sensitive: false },

  { name: "chatrooms", model: "ChatRoom", label: "Chat Rooms", group: "Talk", dependsOn: ["users"], sensitive: true },
  { name: "chatmessages", model: "ChatMessage", label: "Chat Messages", group: "Talk", dependsOn: ["users", "chatrooms"], sensitive: true },
  { name: "chatpresences", model: "ChatPresence", label: "Chat Presence", group: "Talk", dependsOn: ["users", "chatrooms"], sensitive: false },
  { name: "callrooms", model: "CallRoom", label: "Call Rooms", group: "Talk", dependsOn: ["users", "chatrooms"], sensitive: true },
  { name: "callsignals", model: "CallSignal", label: "Call Signals", group: "Talk", dependsOn: ["users", "callrooms"], sensitive: false },
]);

export const APP_COLLECTION_NAMES = Object.freeze(APP_COLLECTIONS.map((c) => c.name));
export const APP_COLLECTION_MAP = new Map(APP_COLLECTIONS.map((c) => [c.name, c]));

const INTERNAL_SET = new Set(INTERNAL_BACKUP_COLLECTIONS);

export const RESTORE_MODES = Object.freeze(["full", "single", "multi", "merge", "replace"]);

export const CONFIRMATION_PHRASES = Object.freeze({
  full: "RESTORE FULL DATABASE",
  replace: "REPLACE",
  single: "RESTORE",
  multi: "RESTORE",
  merge: "RESTORE",
});

export function getRequiredConfirmationPhrase(mode) {
  return CONFIRMATION_PHRASES[mode] || "RESTORE";
}

export function isInternalOrSystemCollection(name) {
  const clean = String(name || "").trim();
  if (!clean) return true;
  if (clean.startsWith("system.")) return true;
  if (clean.startsWith("__restore_tmp_")) return true;
  if (INTERNAL_SET.has(clean.toLowerCase())) return true;
  return false;
}

export function isAllowedCollectionName(name) {
  const clean = String(name || "").trim();
  if (!clean || isInternalOrSystemCollection(clean)) return false;
  return APP_COLLECTION_MAP.has(clean);
}

export function getCollectionMeta(name) {
  return APP_COLLECTION_MAP.get(String(name || "").trim()) || null;
}

export function getCollectionDependencies(name) {
  return getCollectionMeta(name)?.dependsOn || [];
}

export function validateCollectionList(input, { allowEmpty = false } = {}) {
  const rawList = Array.isArray(input) ? input : [];
  const unique = [];
  const seen = new Set();
  const rejected = [];

  for (const item of rawList) {
    const clean = String(item || "").trim();
    if (!clean) continue;
    if (!isAllowedCollectionName(clean)) {
      rejected.push(clean);
      continue;
    }
    if (!seen.has(clean)) {
      seen.add(clean);
      unique.push(clean);
    }
  }

  if (rejected.length > 0) {
    return {
      ok: false,
      collections: [],
      rejected,
      message: `Disallowed or unknown collection(s): ${rejected.slice(0, 5).join(", ")}`,
    };
  }
  if (!allowEmpty && unique.length === 0) {
    return {
      ok: false,
      collections: [],
      rejected: [],
      message: "Select at least one valid application collection.",
    };
  }
  return { ok: true, collections: unique, rejected: [] };
}

/**
 * Computes a deterministic topological restore order so referenced parent collections
 * are restored before dependent child collections.
 */
export function getRestoreOrder(collections) {
  const targetSet = new Set(collections.filter((c) => isAllowedCollectionName(c)));
  const visited = new Set();
  const visiting = new Set();
  const ordered = [];

  function visit(name) {
    if (visited.has(name) || visiting.has(name)) return;
    visiting.add(name);
    const deps = getCollectionDependencies(name);
    for (const dep of deps) {
      if (targetSet.has(dep)) {
        visit(dep);
      }
    }
    visiting.delete(name);
    visited.add(name);
    ordered.push(name);
  }

  // Deterministic seed order matching APP_COLLECTIONS
  for (const def of APP_COLLECTIONS) {
    if (targetSet.has(def.name)) {
      visit(def.name);
    }
  }

  return ordered;
}

/**
 * Maps collection names to their key foreign-reference fields for integrity previews.
 */
export const COLLECTION_REFERENCE_RULES = Object.freeze({
  modules: [{ field: "course", target: "courses" }],
  lessons: [
    { field: "course", target: "courses" },
    { field: "module", target: "modules" },
  ],
  courselessons: [{ field: "course", target: "courses" }],
  coursepurchases: [
    { field: "user", target: "users" },
    { field: "course", target: "courses" },
  ],
  subscriptionpurchases: [{ field: "user", target: "users" }],
  userSettings: [{ field: "user", target: "users" }],
  vocabularies: [{ field: "category", target: "vocabularycategories" }],
  readingpassages: [{ field: "category", target: "readingcategories" }],
  communitycomments: [{ field: "post", target: "communityposts" }],
  communitylikes: [{ field: "post", target: "communityposts" }],
  chatmessages: [{ field: "roomId", target: "chatrooms" }],
  callsignals: [{ field: "roomId", target: "callrooms" }],
});

export function buildStagingCollectionName(collectionName, runToken) {
  const cleanCol = String(collectionName || "").replace(/[^a-zA-Z0-9_]/g, "");
  const cleanTok = String(runToken || Date.now().toString(36)).replace(/[^a-zA-Z0-9_]/g, "");
  // Keep collection name short enough for MongoDB's namespace length limit.
  return `__restore_tmp_${cleanTok.slice(-8)}_${cleanCol.slice(0, 42)}`;
}
