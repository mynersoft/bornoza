export const GAMES_ROUTE_BASE = "/bornoza-games";
export const GAME_TIMEZONE = "Asia/Dhaka";

export const GAME_TYPES = [
  "word_heist",
  "case_files",
  "idiom_escape",
  "awkward_moments",
  "sentence_battle",
  "story_relay",
];

export const GAME_DIFFICULTIES = ["easy", "medium", "hard"];
export const GAME_SESSION_DIFFICULTIES = ["easy", "medium", "hard", "mixed"];
export const GAME_CEFR_LEVELS = ["B1", "B2"];
export const GAME_CEFR_FILTER_OPTIONS = ["ALL", "B1", "B2"];
export const GAME_SESSION_MODES = ["standard", "daily_challenge", "mistake_review"];
export const GAME_SESSION_STATUSES = ["active", "completed", "expired"];
export const LEAGUE_TIERS = ["bronze", "silver", "gold"];
export const GAME_REPORT_STATUSES = ["none", "open", "reviewed", "resolved"];

export const LEAGUE_GROUP_TARGET_SIZE = 30;
export const DEFAULT_QUESTIONS_PER_ROUND = 8;
export const IDIOM_ESCAPE_QUESTIONS_PER_ROUND = 5;
export const SESSION_TTL_MINUTES = 30;

export const GAME_XP_RULES = {
  CORRECT_BASE_XP: 100,
  FAST_CORRECT_BONUS_XP: 50,
  FAST_ANSWER_MAX_SECONDS: 8,
  COMPLETED_ROUND_XP: 200,
  PERFECT_ROUND_XP: 300,
  DAILY_CHALLENGE_XP: 500,
  HINT_XP_PENALTY: 30,
  FUNNY_VALID_BONUS_XP: 50,
  DEFAULT_STREAK_FREEZES: 1,
  MAX_STREAK_FREEZES: 3,
};

export const BORNOZA_DISTRICTS = [
  {
    id: "vault-quarter",
    gameType: "word_heist",
    name: "Word Heist",
    districtName: "Vault Quarter",
    tagline: "Unscramble words fast to crack the city vault.",
    focus: "Vocabulary & Spelling",
    cefrRange: "B1-B2",
    unlockXP: 0,
    nextTierXP: 1000,
    questionsPerRound: 8,
    secondsPerQuestion: 35,
    accentGradient: "from-emerald-600 to-teal-700",
    badgeColor: "emerald",
    order: 1,
  },
  {
    id: "inspectors-lane",
    gameType: "case_files",
    name: "Case Files",
    districtName: "Inspector's Lane",
    tagline: "Spot 2-3 funny grammar crimes and fix the report.",
    focus: "Tenses, Articles, Prepositions, Conditionals & SVA",
    cefrRange: "B1-B2",
    unlockXP: 0,
    nextTierXP: 1200,
    questionsPerRound: 6,
    secondsPerQuestion: 50,
    accentGradient: "from-indigo-600 to-blue-700",
    badgeColor: "indigo",
    order: 2,
  },
  {
    id: "riddle-alley",
    gameType: "idiom_escape",
    name: "Idiom Escape Room",
    districtName: "Riddle Alley",
    tagline: "Solve 5 idiom clues to unlock every sealed door.",
    focus: "Everyday English Idioms & Meanings",
    cefrRange: "B1-B2",
    unlockXP: 500,
    nextTierXP: 1600,
    questionsPerRound: 5,
    secondsPerQuestion: 40,
    accentGradient: "from-amber-600 to-orange-700",
    badgeColor: "amber",
    order: 3,
  },
  {
    id: "cafe-crossroads",
    gameType: "awkward_moments",
    name: "Awkward Moments",
    districtName: "Café Crossroads",
    tagline: "Choose the most natural reply and check politeness.",
    focus: "Pragmatics, Politeness & Natural Replies",
    cefrRange: "B1-B2",
    unlockXP: 1000,
    nextTierXP: 2200,
    questionsPerRound: 8,
    secondsPerQuestion: 35,
    accentGradient: "from-rose-600 to-pink-700",
    badgeColor: "rose",
    order: 4,
  },
  {
    id: "arena-square",
    gameType: "sentence_battle",
    name: "Sentence Builder Battle",
    districtName: "Arena Square",
    tagline: "Arrange tiles faster & funnier than the rival bot.",
    focus: "Sentence Structure, Word Order & Wit",
    cefrRange: "B1-B2",
    unlockXP: 1500,
    nextTierXP: 2800,
    questionsPerRound: 6,
    secondsPerQuestion: 45,
    accentGradient: "from-violet-600 to-purple-700",
    badgeColor: "violet",
    order: 5,
  },
  {
    id: "writers-harbor",
    gameType: "story_relay",
    name: "Story Relay",
    districtName: "Writers' Harbor",
    tagline: "Write a 5-word prompt line and steer the plot.",
    focus: "Guided Writing, Connectors & Storytelling",
    cefrRange: "B1-B2",
    unlockXP: 2200,
    nextTierXP: 3600,
    questionsPerRound: 5,
    secondsPerQuestion: 60,
    accentGradient: "from-cyan-600 to-sky-700",
    badgeColor: "cyan",
    order: 6,
  },
];

export const DISTRICT_BY_GAME_TYPE = Object.fromEntries(
  BORNOZA_DISTRICTS.map((d) => [d.gameType, d])
);

export function getDhakaDateKey(now = new Date()) {
  const date = now instanceof Date ? now : new Date(now);
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: GAME_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const map = {};
    for (const p of parts) map[p.type] = p.value;
    if (map.year && map.month && map.day) {
      return `${map.year}-${map.month}-${map.day}`;
    }
  } catch {
    // Fallback to UTC ISO date slice
  }
  return date.toISOString().slice(0, 10);
}

export function addDaysToDateKey(dateKey, deltaDays) {
  const match = String(dateKey || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return getDhakaDateKey();
  const utc = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + deltaDays);
  return new Date(utc).toISOString().slice(0, 10);
}

/** ISO week key computed in Asia/Dhaka local calendar date (e.g. "2026-W50"). */
export function getDhakaWeekKey(now = new Date()) {
  const localKey = getDhakaDateKey(now);
  const [y, m, d] = localKey.split("-").map(Number);
  const utcDate = new Date(Date.UTC(y, m - 1, d));
  const dayNum = utcDate.getUTCDay() || 7;
  utcDate.setUTCDate(utcDate.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utcDate.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utcDate - yearStart) / 86_400_000 + 1) / 7);
  return `${utcDate.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}
