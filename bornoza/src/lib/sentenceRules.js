/**
 * Non-AI JavaScript Rule-Based Validator & Custom English Grammar Rules
 * Designed for Bengali ESL learners (no LLM / AI dependencies).
 */

const IRREGULAR_WORD_FORMS = {
  be: ["am", "is", "are", "was", "were", "been", "being"],
  have: ["has", "had", "having"],
  do: ["does", "did", "done", "doing"],
  go: ["goes", "went", "gone", "going"],
  come: ["comes", "came", "coming"],
  see: ["sees", "saw", "seen", "seeing"],
  take: ["takes", "took", "taken", "taking"],
  make: ["makes", "made", "making"],
  give: ["gives", "gave", "given", "giving"],
  get: ["gets", "got", "gotten", "getting"],
  know: ["knows", "knew", "known", "knowing"],
  think: ["thinks", "thought", "thinking"],
  say: ["says", "said", "saying"],
  tell: ["tells", "told", "telling"],
  find: ["finds", "found", "finding"],
  buy: ["buys", "bought", "buying"],
  bring: ["brings", "brought", "bringing"],
  teach: ["teaches", "taught", "teaching"],
  learn: ["learns", "learned", "learnt", "learning"],
  write: ["writes", "wrote", "written", "writing"],
  read: ["reads", "reading"],
  speak: ["speaks", "spoke", "spoken", "speaking"],
  eat: ["eats", "ate", "eaten", "eating"],
  drink: ["drinks", "drank", "drunk", "drinking"],
  run: ["runs", "ran", "running"],
  sit: ["sits", "sat", "sitting"],
  stand: ["stands", "stood", "standing"],
  sleep: ["sleeps", "slept", "sleeping"],
  wake: ["wakes", "woke", "woken", "waking"],
  feel: ["feels", "felt", "feeling"],
  keep: ["keeps", "kept", "keeping"],
  leave: ["leaves", "left", "leaving"],
  begin: ["begins", "began", "begun", "beginning"],
  break: ["breaks", "broke", "broken", "breaking"],
  build: ["builds", "built", "building"],
  choose: ["chooses", "chose", "chosen", "choosing"],
  drive: ["drives", "drove", "driven", "driving"],
  fall: ["falls", "fell", "fallen", "falling"],
  fly: ["flies", "flew", "flown", "flying"],
  forget: ["forgets", "forgot", "forgotten", "forgetting"],
  grow: ["grows", "grew", "grown", "growing"],
  hear: ["hears", "heard", "hearing"],
  hold: ["holds", "held", "holding"],
  lose: ["loses", "lost", "losing"],
  meet: ["meets", "met", "meeting"],
  pay: ["pays", "paid", "paying"],
  put: ["puts", "putting"],
  send: ["sends", "sent", "sending"],
  show: ["shows", "showed", "shown", "showing"],
  sing: ["sings", "sang", "sung", "singing"],
  spend: ["spends", "spent", "spending"],
  swim: ["swims", "swam", "swum", "swimming"],
  understand: ["understands", "understood", "understanding"],
  wear: ["wears", "wore", "worn", "wearing"],
  win: ["wins", "won", "winning"],
  good: ["better", "best"],
  bad: ["worse", "worst"],
  child: ["children"],
  man: ["men"],
  woman: ["women"],
  person: ["people"],
  foot: ["feet"],
  tooth: ["teeth"],
  mouse: ["mice"],
};

// Map conjugated/past/3rd-person verbs back to base form for auxiliary & modal rules
const VERB_TO_BASE = {
  goes: "go",
  went: "go",
  gone: "go",
  going: "go",
  comes: "come",
  came: "come",
  coming: "come",
  likes: "like",
  liked: "like",
  loves: "love",
  loved: "love",
  wants: "want",
  wanted: "want",
  needs: "need",
  needed: "need",
  makes: "make",
  made: "make",
  takes: "take",
  took: "take",
  taken: "take",
  sees: "see",
  saw: "see",
  seen: "see",
  writes: "write",
  wrote: "write",
  written: "write",
  reads: "read",
  speaks: "speak",
  spoke: "speak",
  spoken: "speak",
  eats: "eat",
  ate: "eat",
  eaten: "eat",
  drinks: "drink",
  drank: "drink",
  drunk: "drink",
  closes: "close",
  closed: "close",
  closing: "close",
  opens: "open",
  opened: "open",
  works: "work",
  worked: "work",
  plays: "play",
  played: "play",
  studies: "study",
  studied: "study",
  tries: "try",
  tried: "try",
  buys: "buy",
  bought: "buy",
  gives: "give",
  gave: "give",
  given: "give",
  knows: "know",
  knew: "know",
  known: "know",
  thinks: "think",
  thought: "think",
  helps: "help",
  helped: "help",
  lives: "live",
  lived: "live",
  runs: "run",
  ran: "run",
  walks: "walk",
  walked: "walk",
  sleeps: "sleep",
  slept: "sleep",
  feels: "feel",
  felt: "feel",
  has: "have",
  had: "have",
  does: "do",
  did: "do",
  done: "do",
};

const COMMON_BASE_VERBS_3SG = {
  go: "goes",
  do: "does",
  have: "has",
  come: "comes",
  like: "likes",
  love: "loves",
  want: "wants",
  need: "needs",
  make: "makes",
  take: "takes",
  see: "sees",
  write: "writes",
  read: "reads",
  speak: "speaks",
  eat: "eats",
  drink: "drinks",
  close: "closes",
  open: "opens",
  work: "works",
  play: "plays",
  study: "studies",
  try: "tries",
  buy: "buys",
  give: "gives",
  know: "knows",
  think: "thinks",
  help: "helps",
  live: "lives",
  run: "runs",
  walk: "walks",
  sleep: "sleeps",
  feel: "feels",
  watch: "watches",
  wash: "washes",
  teach: "teaches",
  learn: "learns",
  use: "uses",
  look: "looks",
  say: "says",
  tell: "tells",
  call: "calls",
  ask: "asks",
  keep: "keeps",
  start: "starts",
  stop: "stops",
  wait: "waits",
  stay: "stays",
};

const SINGULAR_TO_PLURAL_NOUNS = {
  apple: "apples",
  book: "books",
  boy: "boys",
  girl: "girls",
  student: "students",
  friend: "friends",
  pen: "pens",
  car: "cars",
  day: "days",
  year: "years",
  week: "weeks",
  month: "months",
  hour: "hours",
  minute: "minutes",
  house: "houses",
  room: "rooms",
  door: "doors",
  window: "windows",
  word: "words",
  sentence: "sentences",
  teacher: "teachers",
  school: "schools",
  tree: "trees",
  flower: "flowers",
  city: "cities",
  country: "countries",
  child: "children",
  man: "men",
  woman: "women",
  person: "people",
  question: "questions",
  answer: "answers",
  lesson: "lessons",
  problem: "problems",
  idea: "ideas",
  thing: "things",
  way: "ways",
  time: "times",
};

const CONTRACTION_FIXES = {
  im: "I'm",
  ive: "I've",
  dont: "don't",
  doesnt: "doesn't",
  didnt: "didn't",
  cant: "can't",
  wont: "won't",
  isnt: "isn't",
  arent: "aren't",
  wasnt: "wasn't",
  werent: "weren't",
  havent: "haven't",
  hasnt: "hasn't",
  hadnt: "hadn't",
  shouldnt: "shouldn't",
  couldnt: "couldn't",
  wouldnt: "wouldn't",
  mustnt: "mustn't",
  thats: "that's",
  whats: "what's",
  heres: "here's",
  theres: "there's",
  youre: "you're",
  theyre: "they're",
  were: null, // valid English word, never auto-convert
};

const UNCOUNTABLE_OR_IRREGULAR_NOUN_FIXES = {
  informations: "information",
  advices: "advice",
  furnitures: "furniture",
  homeworks: "homework",
  equipments: "equipment",
  sceneries: "scenery",
  luggages: "luggage",
  baggages: "baggage",
  peoples: "people",
  childrens: "children",
  mens: "men",
  womens: "women",
  mouses: "mice",
  foots: "feet",
  tooths: "teeth",
};

const COMMON_ENGLISH_WORDS = new Set([
  // Pronouns & determiners
  "i", "you", "he", "she", "it", "we", "they", "me", "him", "her", "us", "them",
  "my", "your", "his", "its", "our", "their", "mine", "yours", "hers", "ours", "theirs",
  "this", "that", "these", "those", "a", "an", "the", "some", "any", "no", "every",
  "each", "all", "both", "many", "much", "more", "most", "few", "little", "several",
  "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
  "who", "whom", "whose", "which", "what", "where", "when", "why", "how",
  // Prepositions & conjunctions
  "in", "on", "at", "to", "for", "from", "by", "with", "about", "against", "between",
  "into", "through", "during", "before", "after", "above", "below", "under", "over",
  "near", "beside", "behind", "around", "of", "off", "up", "down", "out", "without",
  "and", "or", "but", "so", "because", "although", "though", "if", "unless", "while",
  "since", "until", "than", "as", "then", "also", "too", "very", "really", "quite",
  "always", "usually", "often", "sometimes", "never", "already", "yet", "still", "soon",
  "today", "yesterday", "tomorrow", "now", "here", "there", "please", "sorry", "thank", "thanks",
  // Auxiliaries, modals, common verbs & forms
  "be", "am", "is", "are", "was", "were", "been", "being",
  "have", "has", "had", "having", "do", "does", "did", "done", "doing",
  "can", "could", "will", "would", "shall", "should", "may", "might", "must",
  "not", "yes", "ok", "okay", "hello", "hi", "good", "bad", "nice", "great", "fine",
  "happy", "sad", "angry", "tired", "hungry", "thirsty", "busy", "free", "ready", "late",
  "early", "big", "small", "tall", "short", "long", "new", "old", "young", "hot", "cold",
  "warm", "cool", "clean", "dirty", "easy", "hard", "difficult", "fast", "slow", "right",
  "wrong", "true", "false", "same", "different", "important", "special", "safe", "close",
  // Common nouns
  "apple", "book", "books", "pen", "paper", "table", "chair", "door", "doors", "window", "windows",
  "house", "home", "room", "school", "class", "student", "students", "teacher", "teachers",
  "friend", "friends", "family", "mother", "father", "brother", "sister", "boy", "girl",
  "man", "men", "woman", "women", "child", "children", "person", "people", "day", "days",
  "night", "morning", "evening", "week", "month", "year", "time", "water", "food", "tea",
  "coffee", "milk", "rice", "bread", "car", "bus", "train", "road", "street", "city",
  "village", "country", "world", "shop", "market", "office", "hospital", "bank", "phone",
  "computer", "internet", "music", "movie", "game", "sport", "work", "job", "money", "name",
  "english", "bangla", "language", "word", "words", "sentence", "sentences", "question", "answer",
  // Contraction bases
  "i'm", "i've", "i'll", "i'd", "you're", "you've", "you'll", "he's", "she's", "it's",
  "we're", "we've", "we'll", "they're", "they've", "they'll", "that's", "there's", "here's",
  "what's", "don't", "doesn't", "didn't", "can't", "won't", "isn't", "aren't", "wasn't",
  "weren't", "haven't", "hasn't", "hadn't", "shouldn't", "couldn't", "wouldn't", "let's",
  ...Object.keys(COMMON_BASE_VERBS_3SG),
  ...Object.values(COMMON_BASE_VERBS_3SG),
  ...Object.keys(VERB_TO_BASE),
  ...Object.values(VERB_TO_BASE),
  ...Object.keys(SINGULAR_TO_PLURAL_NOUNS),
  ...Object.values(SINGULAR_TO_PLURAL_NOUNS),
  ...Object.keys(IRREGULAR_WORD_FORMS),
  ...Object.values(IRREGULAR_WORD_FORMS).flat(),
]);

const PREDICATIVE_ADJECTIVES = new Set([
  "happy", "sad", "angry", "tired", "hungry", "thirsty", "busy", "ready", "late",
  "sorry", "fine", "good", "afraid", "sure", "well", "right", "wrong", "early",
  "free", "big", "small", "tall", "short", "old", "young", "hot", "cold", "warm",
  "cool", "clean", "dirty", "easy", "hard", "difficult", "fast", "slow", "important",
  "special", "safe", "kind", "nice", "smart", "helpful", "friendly", "strict",
  "clever", "polite", "funny", "brave", "rich", "poor", "sick", "healthy", "strong",
  "weak", "sweet", "bright", "dark", "quiet", "loud", "honest",
]);

PREDICATIVE_ADJECTIVES.forEach((adj) => COMMON_ENGLISH_WORDS.add(adj));

const STRICT_HAVE_PARTICIPLE_FIXES = {
  go: "gone",
  went: "gone",
  do: "done",
  did: "done",
  see: "seen",
  saw: "seen",
  eat: "eaten",
  ate: "eaten",
  write: "written",
  wrote: "written",
  speak: "spoken",
  spoke: "spoken",
  take: "taken",
  took: "taken",
  give: "given",
  gave: "given",
  know: "known",
  knew: "known",
  break: "broken",
  broke: "broken",
  choose: "chosen",
  chose: "chosen",
  drive: "driven",
  drove: "driven",
  fall: "fallen",
  fell: "fallen",
  fly: "flown",
  flew: "flown",
  forget: "forgotten",
  forgot: "forgotten",
  grow: "grown",
  grew: "grown",
  begin: "begun",
  began: "begun",
  sing: "sung",
  sang: "sung",
  swim: "swum",
  swam: "swum",
  wear: "worn",
  wore: "worn",
  wake: "woken",
  woke: "woken",
  be: "been",
  am: "been",
  is: "been",
  are: "been",
  was: "been",
  were: "been",
};

const STRICT_BE_BARE_VERBS = new Set([
  "go", "come", "eat", "write", "speak", "teach", "learn", "buy", "take", "give",
  "know", "want", "need", "have", "do", "see", "hear", "wake", "sit", "stand",
  "sing", "swim", "send", "find", "bring", "make", "lose", "meet", "pay", "spend",
  "forget", "understand", "remember", "live", "try", "ask", "tell", "say", "keep",
  "leave", "begin", "break", "build", "choose", "fall", "wear", "win",
]);

const BARE_TO_DESTINATIONS = new Set([
  "school", "class", "college", "university", "bed",
]);

const ARTICLE_TO_DESTINATIONS = new Set([
  "teacher", "doctor", "dentist", "market", "office", "hospital", "bank",
  "station", "airport", "library", "park", "store", "shop", "mosque",
  "church", "temple", "village", "city", "room", "kitchen",
]);

const SINGULAR_COUNTABLE_AFTER_VERB = new Set([
  "teacher", "student", "doctor", "nurse", "engineer", "driver", "farmer", "writer", "player",
  "book", "pen", "pencil", "apple", "orange", "umbrella", "house", "car", "bus", "dog", "cat",
  "friend", "boy", "girl", "man", "woman", "child", "problem", "question", "answer", "lesson",
  "phone", "computer", "table", "chair",
]);

const DETERMINERS_BEFORE_NOUN = new Set([
  "a", "an", "the", "my", "your", "his", "her", "its", "our", "their",
  "this", "that", "these", "those", "one", "no", "some", "any", "each", "every", "another",
]);

const ALL_KNOWN_VERB_OR_AUX_WORDS = new Set([
  "be", "am", "is", "are", "was", "were", "been", "being",
  "have", "has", "had", "having", "do", "does", "did", "done", "doing",
  "can", "could", "will", "would", "shall", "should", "may", "might", "must", "cannot",
  "i'm", "i've", "i'll", "i'd", "you're", "you've", "you'll", "he's", "she's", "it's",
  "we're", "we've", "we'll", "they're", "they've", "they'll", "that's", "there's", "here's",
  "what's", "don't", "doesn't", "didn't", "can't", "won't", "isn't", "aren't", "wasn't",
  "weren't", "haven't", "hasn't", "hadn't", "shouldn't", "couldn't", "wouldn't", "let's",
  ...Object.keys(COMMON_BASE_VERBS_3SG),
  ...Object.values(COMMON_BASE_VERBS_3SG),
  ...Object.keys(VERB_TO_BASE),
  ...Object.values(VERB_TO_BASE),
  ...Object.keys(STRICT_HAVE_PARTICIPLE_FIXES),
  ...Object.values(STRICT_HAVE_PARTICIPLE_FIXES),
  ...Array.from(STRICT_BE_BARE_VERBS),
]);

function toPresentParticiple(base) {
  const b = String(base || "").toLowerCase();
  if (!b) return b;
  const irregularIng = {
    be: "being", see: "seeing", lie: "lying", die: "dying", tie: "tying",
    sit: "sitting", run: "running", swim: "swimming", begin: "beginning",
    win: "winning", forget: "forgetting",
  };
  if (irregularIng[b]) return irregularIng[b];
  if (b.endsWith("e") && !b.endsWith("ee") && b.length > 2) return `${b.slice(0, -1)}ing`;
  return `${b}ing`;
}

function escapeRegex(str) {
  return String(str || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Generates likely surface forms for a target vocabulary word so conjugated
 * or pluralized usage (e.g. "closed" / "closes" / "closing" for "close") passes target-word check.
 */
export function buildTargetWordForms(targetWord) {
  const clean = String(targetWord || "").trim().toLowerCase();
  if (!clean) return [];
  const forms = new Set([clean]);

  if (clean.includes(" ")) {
    return Array.from(forms);
  }

  if (IRREGULAR_WORD_FORMS[clean]) {
    for (const f of IRREGULAR_WORD_FORMS[clean]) forms.add(f);
  }

  // Regular inflections
  forms.add(`${clean}s`);
  forms.add(`${clean}es`);
  forms.add(`${clean}ed`);
  forms.add(`${clean}ing`);
  forms.add(`${clean}er`);
  forms.add(`${clean}est`);
  forms.add(`${clean}ly`);

  if (clean.endsWith("e") && clean.length > 2) {
    const stem = clean.slice(0, -1);
    forms.add(`${stem}ed`);
    forms.add(`${stem}es`);
    forms.add(`${stem}ing`);
    forms.add(`${stem}er`);
    forms.add(`${stem}est`);
    forms.add(`${stem}d`);
  }

  if (clean.endsWith("y") && clean.length > 2 && !/[aeiou]y$/.test(clean)) {
    const stem = clean.slice(0, -1);
    forms.add(`${stem}ies`);
    forms.add(`${stem}ied`);
    forms.add(`${stem}ier`);
    forms.add(`${stem}iest`);
    forms.add(`${stem}ily`);
  }

  if (/^.*[bcdfghjklmnpqrstvwxyz][aeiou][bcdfghjklmnpqrstvwz]$/.test(clean) && clean.length <= 6) {
    const last = clean[clean.length - 1];
    forms.add(`${clean}${last}ed`);
    forms.add(`${clean}${last}ing`);
    forms.add(`${clean}${last}er`);
    forms.add(`${clean}${last}est`);
  }

  return Array.from(forms);
}

export function sentenceContainsTargetWord(sentence, targetWord) {
  const cleanSentence = String(sentence || "").trim();
  const cleanTarget = String(targetWord || "").trim().toLowerCase();
  if (!cleanSentence || !cleanTarget) return false;

  if (cleanTarget.includes(" ")) {
    const rx = new RegExp(`\\b${escapeRegex(cleanTarget)}\\b`, "i");
    return rx.test(cleanSentence);
  }

  const forms = buildTargetWordForms(cleanTarget);
  const pattern = forms.map(escapeRegex).join("|");
  const rx = new RegExp(`\\b(?:${pattern})\\b`, "i");
  return rx.test(cleanSentence);
}

export function isKnownCommonEnglishWord(token) {
  const clean = String(token || "").trim().toLowerCase();
  if (!clean) return true;
  if (COMMON_ENGLISH_WORDS.has(clean)) return true;
  // Common suffix checks onto known stems
  for (const suffix of ["s", "es", "ed", "ing", "ly", "er", "est"]) {
    if (clean.endsWith(suffix) && clean.length > suffix.length + 2) {
      const stem = clean.slice(0, -suffix.length);
      if (COMMON_ENGLISH_WORDS.has(stem) || COMMON_ENGLISH_WORDS.has(`${stem}e`)) {
        return true;
      }
    }
  }
  return false;
}

function matchCase(replacement, original) {
  if (!original || !replacement) return replacement;
  if (original === original.toUpperCase() && /[A-Z]/.test(original)) {
    return replacement.toUpperCase();
  }
  if (original[0] === original[0].toUpperCase() && original[0] !== original[0].toLowerCase()) {
    return replacement[0].toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

const AN_EXCEPTIONS = new Set([
  "hour", "hours", "honest", "honestly", "honesty", "honor", "honour", "honorable", "heir",
]);
const A_VOWEL_SOUND_PREFIXES = ["uni", "use", "usu", "eur", "one", "once", "uba", "uti", "uk"];

function expectsAn(nextWordRaw) {
  const w = String(nextWordRaw || "").toLowerCase();
  if (!w) return false;
  if (AN_EXCEPTIONS.has(w)) return true;
  for (const p of A_VOWEL_SOUND_PREFIXES) {
    if (w.startsWith(p)) return false;
  }
  return /^[aeiou]/.test(w);
}

/**
 * Applies a list of non-overlapping span edits `{ start, end, replacement }` to text,
 * preferring longer replacements if two start at the exact same offset.
 */
export function applySpanEdits(text, edits) {
  const sorted = [...edits]
    .filter(
      (e) =>
        Number.isInteger(e?.start) &&
        Number.isInteger(e?.end) &&
        e.start >= 0 &&
        e.end >= e.start &&
        e.end <= text.length &&
        typeof e.replacement === "string"
    )
    .sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));

  const chosen = [];
  let cursor = 0;
  for (const e of sorted) {
    if (e.start >= cursor) {
      chosen.push(e);
      cursor = e.end;
    }
  }

  let out = "";
  let pos = 0;
  for (const e of chosen) {
    out += text.slice(pos, e.start) + e.replacement;
    pos = e.end;
  }
  out += text.slice(pos);
  return out;
}

export function applyPostSentenceFormatting(text, { capitalizeStart = false, endPunctuation = "" } = {}) {
  let out = String(text || "").trim();
  if (!out) return out;
  if (capitalizeStart && /^[a-z]/.test(out)) {
    out = out[0].toUpperCase() + out.slice(1);
  }
  if (endPunctuation && !/[.!?]$/.test(out)) {
    out += endPunctuation;
  }
  return out;
}

/**
 * Runs deterministic JavaScript Rule-Based Validation + Custom Grammar Rules.
 */
export function validateSentenceWithRules({ targetWord = "", targetMeaning = "", sentence = "" }) {
  const raw = String(sentence || "");
  const trimmed = raw.trim();
  const normalized = trimmed.replace(/\s+/g, " ");
  const issues = [];
  const edits = [];

  const words = normalized
    .split(/\s+/)
    .map((w) => w.replace(/^[^a-zA-Z0-9']+|[^a-zA-Z0-9']+$/g, ""))
    .filter(Boolean);

  const containsWord = sentenceContainsTargetWord(normalized, targetWord);

  // Rule 1: Non-Latin script / Bengali characters inside English sentence
  if (/[^\x00-\x7F\u2018\u2019\u201C\u201D\u2013\u2014]/.test(normalized)) {
    issues.push({
      source: "rule_validator",
      ruleId: "ENGLISH_SCRIPT_ONLY",
      category: "Format",
      title: "Use English characters",
      message: "Write the sentence using English letters only.",
      messageBn: "দয়া করে শুধুমাত্র ইংরেজি অক্ষর ব্যবহার করে বাক্যটি লিখুন।",
      original: "",
      suggestion: "",
      severity: "error",
    });
  }

  // Rule 2: Sentence length / minimum structure
  if (words.length < 2 || normalized.length < 5) {
    issues.push({
      source: "rule_validator",
      ruleId: "TOO_SHORT",
      category: "Structure",
      title: "Sentence is too short",
      message: "Write a complete sentence with at least 3 words (subject + verb + object/complement).",
      messageBn: "বাক্যটি খুবই ছোট। অন্তত ২–৩টি শব্দ দিয়ে একটি পূর্ণ ইংরেজি বাক্য লিখুন।",
      original: normalized,
      suggestion: "",
      severity: "error",
    });
  }

  // Rule 3: Target vocabulary inclusion
  if (targetWord && !containsWord) {
    issues.push({
      source: "rule_validator",
      ruleId: "TARGET_WORD_MISSING",
      category: "Target Word",
      title: `Missing "${targetWord}"`,
      message: `Include the target word "${targetWord}" (or its correct tense/plural form) in your sentence.`,
      messageBn: `বাক্যে লক্ষ্য শব্দ "${targetWord}"${targetMeaning ? ` (${targetMeaning})` : ""} ব্যবহার করুন।`,
      original: "",
      suggestion: targetWord,
      severity: "error",
    });
  }

  // Rule 4: Extra spacing in input
  if (raw.trim() !== normalized) {
    issues.push({
      source: "rule_validator",
      ruleId: "MULTIPLE_SPACES",
      category: "Formatting",
      title: "Extra spaces detected",
      message: "Use a single space between words.",
      messageBn: "শব্দের মাঝে অতিরিক্ত স্পেস ব্যবহার করবেন না।",
      original: "  ",
      suggestion: " ",
      severity: "warning",
    });
  }

  // Rule 5: Duplicate consecutive words ("the the", "is is")
  const dupRx = /\b([a-zA-Z]+)\s+\1\b/gi;
  let dupMatch;
  while ((dupMatch = dupRx.exec(normalized)) !== null) {
    issues.push({
      source: "rule_validator",
      ruleId: "REPEATED_WORD",
      category: "Clarity",
      title: "Repeated word",
      message: `The word "${dupMatch[1]}" is repeated twice in a row.`,
      messageBn: `"${dupMatch[1]}" শব্দটি পরপর দুইবার লেখা হয়েছে; একবার রাখুন।`,
      original: dupMatch[0],
      suggestion: dupMatch[1],
      start: dupMatch.index,
      end: dupMatch.index + dupMatch[0].length,
      severity: "error",
    });
    edits.push({
      start: dupMatch.index,
      end: dupMatch.index + dupMatch[0].length,
      replacement: dupMatch[1],
    });
  }

  // Rule 6: Capitalization of first character
  let capitalizeStart = false;
  if (normalized.length > 0 && /^[a-z]/.test(normalized)) {
    const first = normalized[0];
    capitalizeStart = true;
    issues.push({
      source: "rule_validator",
      ruleId: "CAPITALIZE_START",
      category: "Capitalization",
      title: "Capitalize first letter",
      message: `Start the sentence with an uppercase "${first.toUpperCase()}".`,
      messageBn: `ইংরেজি বাক্যের প্রথম অক্ষর বড় হাতের ("${first.toUpperCase()}") দিয়ে শুরু করুন।`,
      original: first,
      suggestion: first.toUpperCase(),
      severity: "warning",
    });
  }

  // Rule 7: Ending punctuation
  let endPunctuation = "";
  if (normalized.length > 0 && !/[.!?]$/.test(normalized)) {
    const looksLikeQuestion =
      /^(who|what|where|when|why|how|do|does|did|is|are|am|was|were|can|could|will|would|shall|should|have|has|had|may)\b/i.test(
        normalized
      );
    endPunctuation = looksLikeQuestion ? "?" : ".";
    issues.push({
      source: "rule_validator",
      ruleId: "MISSING_END_PUNCTUATION",
      category: "Punctuation",
      title: "Missing end punctuation",
      message: looksLikeQuestion
        ? 'Questions should end with a question mark ("?").'
        : 'End your sentence with a period (".").',
      messageBn: looksLikeQuestion
        ? 'প্রশ্নবোধক বাক্যের শেষে প্রশ্নচিহ্ন ("?") বসান।'
        : 'বাক্যের শেষে ফুলস্টপ (".") বসান।',
      original: normalized.slice(-1),
      suggestion: `${normalized.slice(-1)}${endPunctuation}`,
      severity: "warning",
    });
  }

  // --- CUSTOM GRAMMAR RULES ---

  // Grammar A: Standalone lowercase "i" / contractions ("i", "i'm", "i've", "i'll", "i'd")
  const lowerIRx = /\b(i(?:'(?:m|ve|ll|d))?)\b/g;
  let irxMatch;
  while ((irxMatch = lowerIRx.exec(normalized)) !== null) {
    if (irxMatch[1][0] === "i") {
      // Skip if index 0 already caught by CAPITALIZE_START
      if (irxMatch.index === 0) continue;
      const fixed = "I" + irxMatch[1].slice(1);
      issues.push({
        source: "custom_grammar",
        ruleId: "PRONOUN_I_CAPITAL",
        category: "Grammar",
        title: 'Capitalize pronoun "I"',
        message: `Always capitalize "${irxMatch[1]}" as "${fixed}".`,
        messageBn: `"${irxMatch[1]}" সর্বদা বড় হাতের "${fixed}" হিসেবে লিখুন।`,
        original: irxMatch[1],
        suggestion: fixed,
        start: irxMatch.index,
        end: irxMatch.index + irxMatch[0].length,
        severity: "error",
      });
      edits.push({
        start: irxMatch.index,
        end: irxMatch.index + irxMatch[0].length,
        replacement: fixed,
      });
    }
  }

  // Grammar B: Missing apostrophes in common contractions ("dont" -> "don't", "im" -> "I'm")
  const wordTokenRx = /\b([a-zA-Z]+)\b/g;
  let tokMatch;
  while ((tokMatch = wordTokenRx.exec(normalized)) !== null) {
    const w = tokMatch[1];
    const lower = w.toLowerCase();
    const fixedContraction = CONTRACTION_FIXES[lower];
    if (fixedContraction) {
      const replacement =
        lower === "im" || lower === "ive"
          ? fixedContraction
          : matchCase(fixedContraction, w);
      issues.push({
        source: "custom_grammar",
        ruleId: "CONTRACTION_APOSTROPHE",
        category: "Punctuation",
        title: "Missing apostrophe",
        message: `Use "${replacement}" instead of "${w}".`,
        messageBn: `"${w}" এর পরিবর্তে সঠিক সংক্ষিপ্ত রূপ "${replacement}" ব্যবহার করুন।`,
        original: w,
        suggestion: replacement,
        start: tokMatch.index,
        end: tokMatch.index + w.length,
        severity: "error",
      });
      edits.push({
        start: tokMatch.index,
        end: tokMatch.index + w.length,
        replacement,
      });
    }

    // Grammar C: Uncountable / irregular noun forms ("informations" -> "information", "childrens" -> "children")
    const fixedNoun = UNCOUNTABLE_OR_IRREGULAR_NOUN_FIXES[lower];
    if (fixedNoun) {
      const replacement = matchCase(fixedNoun, w);
      issues.push({
        source: "custom_grammar",
        ruleId: "IRREGULAR_OR_UNCOUNTABLE_NOUN",
        category: "Grammar",
        title: "Incorrect noun form",
        message: `"${w}" should be written as "${replacement}".`,
        messageBn: `"${w}" এর সঠিক ইংরেজি রূপ হলো "${replacement}"।`,
        original: w,
        suggestion: replacement,
        start: tokMatch.index,
        end: tokMatch.index + w.length,
        severity: "error",
      });
      edits.push({
        start: tokMatch.index,
        end: tokMatch.index + w.length,
        replacement,
      });
    }
  }

  // Grammar D: "a" vs "an" article rule
  const articleRx = /\b(a|an)\s+([a-zA-Z]+)\b/gi;
  let artMatch;
  while ((artMatch = articleRx.exec(normalized)) !== null) {
    const article = artMatch[1];
    const nextWord = artMatch[2];
    const shouldBeAn = expectsAn(nextWord);
    const isAn = article.toLowerCase() === "an";
    if (shouldBeAn !== isAn) {
      const targetArt = matchCase(shouldBeAn ? "an" : "a", article);
      issues.push({
        source: "custom_grammar",
        ruleId: "ARTICLE_A_AN",
        category: "Grammar",
        title: `Use "${targetArt}" before "${nextWord}"`,
        message: `Use "${targetArt} ${nextWord}" instead of "${article} ${nextWord}".`,
        messageBn: `"${nextWord}" শব্দের আগে "${article}" এর বদলে "${targetArt}" বসবে।`,
        original: artMatch[0],
        suggestion: `${targetArt} ${nextWord}`,
        start: artMatch.index,
        end: artMatch.index + article.length,
        severity: "error",
      });
      edits.push({
        start: artMatch.index,
        end: artMatch.index + article.length,
        replacement: targetArt,
      });
    }
  }

  // Grammar E: "be" verb subject-verb agreement
  const beRules = [
    {
      rx: /\b(I)\s+(is|are)\b/gi,
      fix: (subj) => `${subj} am`,
      bn: (s, v) => `"${s}" এর সাথে "${v}" নয়, "am" বসে।`,
    },
    {
      rx: /\b(he|she|it)\s+(am|are)\b/gi,
      fix: (subj) => `${subj} is`,
      bn: (s, v) => `"${s}" (3rd person singular) এর সাথে "${v}" নয়, "is" বসে।`,
    },
    {
      rx: /\b(you|we|they)\s+(am|is)\b/gi,
      fix: (subj) => `${subj} are`,
      bn: (s, v) => `"${s}" এর সাথে "${v}" নয়, "are" বসে।`,
    },
    {
      rx: /\b(you|we|they)\s+(was)\b/gi,
      fix: (subj) => `${subj} were`,
      bn: (s, v) => `অতীত কালে "${s}" এর সাথে "${v}" নয়, "were" বসে।`,
    },
  ];
  for (const rule of beRules) {
    let m;
    while ((m = rule.rx.exec(normalized)) !== null) {
      const replacement = rule.fix(m[1]);
      issues.push({
        source: "custom_grammar",
        ruleId: "BE_VERB_AGREEMENT",
        category: "Grammar",
        title: "Subject–verb agreement",
        message: `Use "${replacement}" instead of "${m[0]}".`,
        messageBn: rule.bn(m[1], m[2]),
        original: m[0],
        suggestion: replacement,
        start: m.index,
        end: m.index + m[0].length,
        severity: "error",
      });
      edits.push({ start: m.index, end: m.index + m[0].length, replacement });
    }
  }

  // Grammar F: Present-simple 3rd-person singular & plural verb agreement
  // e.g. "He go" -> "He goes", "She close" -> "She closes", "They goes" -> "They go"
  const sv3sgRx = /\b(he|she|it)\s+([a-z]+)\b/gi;
  let svMatch;
  while ((svMatch = sv3sgRx.exec(normalized)) !== null) {
    const subj = svMatch[1];
    const verb = svMatch[2].toLowerCase();
    // Skip if preceded by question/modal auxiliary like "Does he go", "Did she close", "Can it close"
    const prefix = normalized.slice(0, svMatch.index).trim().toLowerCase();
    const afterAux = /\b(?:do|does|did|can|could|will|would|shall|should|may|might|must|let|make|help|made|saw|heard)$/.test(
      prefix
    );
    if (afterAux) continue;

    const correctVerb = COMMON_BASE_VERBS_3SG[verb];
    if (correctVerb) {
      const replacement = `${subj} ${correctVerb}`;
      issues.push({
        source: "custom_grammar",
        ruleId: "THIRD_PERSON_SINGULAR_VERB",
        category: "Grammar",
        title: "3rd-person singular verb",
        message: `With "${subj}", use "${correctVerb}" instead of "${svMatch[2]}" in present simple.`,
        messageBn: `বর্তমান কালে "${subj}" এর পরে "${svMatch[2]}" নয়, "${correctVerb}" বসে।`,
        original: svMatch[0],
        suggestion: replacement,
        start: svMatch.index,
        end: svMatch.index + svMatch[0].length,
        severity: "error",
      });
      edits.push({ start: svMatch.index, end: svMatch.index + svMatch[0].length, replacement });
    }
  }

  const svPluralRx = /\b(i|you|we|they)\s+([a-z]+)\b/gi;
  let plMatch;
  while ((plMatch = svPluralRx.exec(normalized)) !== null) {
    const subj = plMatch[1];
    const rawVerb = plMatch[2];
    const verbLower = rawVerb.toLowerCase();
    if (verbLower === "has" || verbLower === "does") {
      const fixed = verbLower === "has" ? "have" : "do";
      const fixedSubj = subj.toLowerCase() === "i" ? "I" : subj;
      const replacement = `${fixedSubj} ${fixed}`;
      issues.push({
        source: "custom_grammar",
        ruleId: "SUBJECT_VERB_AGREEMENT",
        category: "Grammar",
        title: "Subject–verb agreement",
        message: `Use "${replacement}" instead of "${plMatch[0]}".`,
        messageBn: `"${fixedSubj}" এর সাথে "${rawVerb}" নয়, "${fixed}" ব্যবহার করুন।`,
        original: plMatch[0],
        suggestion: replacement,
        start: plMatch.index,
        end: plMatch.index + plMatch[0].length,
        severity: "error",
      });
      edits.push({ start: plMatch.index, end: plMatch.index + plMatch[0].length, replacement });
    } else if (
      verbLower !== "is" &&
      verbLower !== "was" &&
      verbLower !== "as" &&
      VERB_TO_BASE[verbLower] &&
      verbLower.endsWith("s")
    ) {
      const base = VERB_TO_BASE[verbLower];
      const fixedSubj = subj.toLowerCase() === "i" ? "I" : subj;
      const replacement = `${fixedSubj} ${base}`;
      issues.push({
        source: "custom_grammar",
        ruleId: "PLURAL_SUBJECT_BASE_VERB",
        category: "Grammar",
        title: "Use base verb",
        message: `With "${fixedSubj}", use "${base}" instead of "${rawVerb}".`,
        messageBn: `"${fixedSubj}" এর পরে মূল verb "${base}" বসে ("${rawVerb}" নয়)।`,
        original: plMatch[0],
        suggestion: replacement,
        start: plMatch.index,
        end: plMatch.index + plMatch[0].length,
        severity: "error",
      });
      edits.push({ start: plMatch.index, end: plMatch.index + plMatch[0].length, replacement });
    }
  }

  // Grammar G: Auxiliary / Modal + base verb ("did not went" -> "did not go", "can closes" -> "can close")
  const auxModalRx =
    /\b(do|does|did|don't|doesn't|didn't|can|could|will|would|shall|should|may|might|must|cannot|can't|won't|wouldn't|shouldn't|couldn't)\s+(?:(not)\s+)?([a-z]+)\b/gi;
  let auxMatch;
  while ((auxMatch = auxModalRx.exec(normalized)) !== null) {
    const aux = auxMatch[1];
    const neg = auxMatch[2] ? `${auxMatch[2]} ` : "";
    const verb = auxMatch[3];
    const base = VERB_TO_BASE[verb.toLowerCase()];
    // Allow "will be", "can do", "did have" (already base) and skip -ing only if modal? Modals also take base!
    if (base && base !== verb.toLowerCase() && !verb.toLowerCase().endsWith("ing")) {
      const replacement = `${aux} ${neg}${base}`;
      issues.push({
        source: "custom_grammar",
        ruleId: "MODAL_AUX_BASE_VERB",
        category: "Grammar",
        title: "Use base form after auxiliary/modal",
        message: `After "${aux}${neg ? " not" : ""}", use the base verb "${base}" instead of "${verb}".`,
        messageBn: `"${aux}" এর পরে সর্বদা verb-এর মূল রূপ "${base}" বসে ("${verb}" নয়)।`,
        original: auxMatch[0],
        suggestion: replacement,
        start: auxMatch.index,
        end: auxMatch.index + auxMatch[0].length,
        severity: "error",
      });
      edits.push({ start: auxMatch.index, end: auxMatch.index + auxMatch[0].length, replacement });
    }
  }

  // Grammar H: Infinitive "to" + conjugated/past verb ("to goes", "to closed", "to went")
  const toInfRx = /\b(to)\s+([a-z]+)\b/gi;
  let toMatch;
  while ((toMatch = toInfRx.exec(normalized)) !== null) {
    const rawVerb = toMatch[2];
    const vLower = rawVerb.toLowerCase();
    const base = VERB_TO_BASE[vLower];
    if (base && base !== vLower && !vLower.endsWith("ing")) {
      // Avoid false positive for adjectives/nouns in common prepositional phrases ("close to closed doors" etc. if followed by noun, still safer to allow known past verbs like went/ate/saw/came/wrote/took/made/goes/likes/closes)
      const replacement = `${toMatch[1]} ${base}`;
      issues.push({
        source: "custom_grammar",
        ruleId: "INFINITIVE_TO_BASE",
        category: "Grammar",
        title: 'Use base verb after "to"',
        message: `After "to", use the base form "${base}" instead of "${rawVerb}".`,
        messageBn: `"to" এর পরে verb-এর base form "${base}" ব্যবহার করুন ("${rawVerb}" নয়)।`,
        original: toMatch[0],
        suggestion: replacement,
        start: toMatch.index,
        end: toMatch.index + toMatch[0].length,
        severity: "error",
      });
      edits.push({ start: toMatch.index, end: toMatch.index + toMatch[0].length, replacement });
    }
  }

  // Grammar I: Quantifier + singular countable noun ("two apple" -> "two apples")
  const quantRx = /\b(two|three|four|five|six|seven|eight|nine|ten|many|several|few|multiple|2|3|4|5|6|7|8|9|10)\s+([a-z]+)\b/gi;
  let qMatch;
  while ((qMatch = quantRx.exec(normalized)) !== null) {
    const plural = SINGULAR_TO_PLURAL_NOUNS[qMatch[2].toLowerCase()];
    if (plural) {
      const replacement = `${qMatch[1]} ${matchCase(plural, qMatch[2])}`;
      issues.push({
        source: "custom_grammar",
        ruleId: "PLURAL_AFTER_QUANTIFIER",
        category: "Grammar",
        title: "Use plural noun",
        message: `Use plural "${plural}" after "${qMatch[1]}".`,
        messageBn: `"${qMatch[1]}" এর পরে বহুবচন "${plural}" ব্যবহার করুন।`,
        original: qMatch[0],
        suggestion: replacement,
        start: qMatch.index,
        end: qMatch.index + qMatch[0].length,
        severity: "error",
      });
      edits.push({ start: qMatch.index, end: qMatch.index + qMatch[0].length, replacement });
    }
  }

  // Grammar J: Common ESL redundancies / double comparatives
  const redundantRules = [
    { rx: /\bdiscuss\s+about\b/gi, rep: "discuss", bn: '"discuss" শব্দের পরে "about" লাগে না।' },
    { rx: /\breturn\s+back\b/gi, rep: "return", bn: '"return" শব্দের পরে "back" অপ্রয়োজনীয়।' },
    { rx: /\brepeat\s+again\b/gi, rep: "repeat", bn: '"repeat" শব্দের পরে "again" অপ্রয়োজনীয়।' },
    { rx: /\bmore\s+better\b/gi, rep: "better", bn: '"more better" নয়, শুধু "better" ব্যবহার করুন।' },
    { rx: /\bmore\s+easier\b/gi, rep: "easier", bn: '"more easier" নয়, শুধু "easier" ব্যবহার করুন।' },
    { rx: /\bmore\s+faster\b/gi, rep: "faster", bn: '"more faster" নয়, শুধু "faster" ব্যবহার করুন।' },
  ];
  for (const r of redundantRules) {
    let rm;
    while ((rm = r.rx.exec(normalized)) !== null) {
      const replacement = matchCase(r.rep, rm[0]);
      issues.push({
        source: "custom_grammar",
        ruleId: "ESL_REDUNDANCY",
        category: "Grammar",
        title: "Avoid redundant wording",
        message: `Use "${replacement}" instead of "${rm[0]}".`,
        messageBn: r.bn,
        original: rm[0],
        suggestion: replacement,
        start: rm.index,
        end: rm.index + rm[0].length,
        severity: "error",
      });
      edits.push({ start: rm.index, end: rm.index + rm[0].length, replacement });
    }
  }

  // Grammar K: Double negative
  const doubleNegRx = /\b(don't|doesn't|didn't|can't|won't|isn't|aren't|wasn't|weren't)\b([^.!?]{0,25})\b(no|nothing|nobody|nowhere|never)\b/i;
  const dnMatch = doubleNegRx.exec(normalized);
  if (dnMatch) {
    const anyMap = { no: "any", nothing: "anything", nobody: "anybody", nowhere: "anywhere", never: "ever" };
    const alt = anyMap[dnMatch[3].toLowerCase()] || "any";
    const negWordStart = dnMatch.index + dnMatch[1].length + dnMatch[2].length;
    issues.push({
      source: "custom_grammar",
      ruleId: "DOUBLE_NEGATIVE",
      category: "Grammar",
      title: "Avoid double negative",
      message: `Avoid using "${dnMatch[3]}" after "${dnMatch[1]}"; use "${alt}" instead.`,
      messageBn: `একই বাক্যে "${dnMatch[1]}" এবং "${dnMatch[3]}" একসাথে ব্যবহার না করে "${alt}" লিখুন।`,
      original: dnMatch[3],
      suggestion: alt,
      start: negWordStart,
      end: negWordStart + dnMatch[3].length,
      severity: "error",
    });
    edits.push({ start: negWordStart, end: negWordStart + dnMatch[3].length, replacement: alt });
  }

  // Grammar L: Missing "be" verb before predicative adjective ("I happy." / "I very happy." / "My teacher very kind.")
  const missingBeRx = /\b(I|He|She|It|They|We|You)\s+(?:(very|so|too|really|quite)\s+)?(happy|sad|angry|tired|hungry|thirsty|busy|ready|late|sorry|fine|good|afraid|kind|nice|smart|helpful|friendly|strict|clever|polite)\b/gi;
  let mbMatch;
  while ((mbMatch = missingBeRx.exec(normalized)) !== null) {
    const prefix = normalized.slice(0, mbMatch.index).trim().toLowerCase();
    // Skip if preceded by linking/modal/be verb ("Are you ready", "He feels happy", "She is busy", "You look tired")
    if (/\b(am|is|are|was|were|be|feel|feels|felt|look|looks|looked|seem|seems|get|gets|got|become|stay|been|being)$/.test(prefix)) {
      continue;
    }
    const subjLower = mbMatch[1].toLowerCase();
    const beForm = subjLower === "i" ? "am" : ["he", "she", "it"].includes(subjLower) ? "is" : "are";
    const subjFixed = subjLower === "i" ? "I" : mbMatch[1];
    const advPart = mbMatch[2] ? `${mbMatch[2]} ` : "";
    const replacement = `${subjFixed} ${beForm} ${advPart}${mbMatch[3]}`;
    issues.push({
      source: "custom_grammar",
      ruleId: "MISSING_COPULA_BE",
      category: "Grammar",
      title: `Missing "${beForm}" verb`,
      message: `Add "${beForm}" after "${subjFixed}": "${replacement}".`,
      messageBn: `"${subjFixed}" এর পরে "${beForm}" ব্যবহার করুন: "${replacement}"।`,
      original: mbMatch[0],
      suggestion: replacement,
      start: mbMatch.index,
      end: mbMatch.index + mbMatch[0].length,
      severity: "error",
    });
    edits.push({ start: mbMatch.index, end: mbMatch.index + mbMatch[0].length, replacement });
  }

  const missingBeNounIntensifierRx =
    /\b(my|our|your|his|her|their|the|this|that|these|those)\s+([a-z]+)\s+(very|so|too|really|quite)\s+([a-z]+)\b/gi;
  let mbnMatch;
  while ((mbnMatch = missingBeNounIntensifierRx.exec(normalized)) !== null) {
    const prefix = normalized.slice(0, mbnMatch.index).trim().toLowerCase();
    if (/\b(am|is|are|was|were|feel|feels|felt|look|looks|looked|seem|seems|found|find|made|make|consider|called|kept)\b/.test(prefix)) {
      continue;
    }
    const det = mbnMatch[1];
    const noun = mbnMatch[2];
    if (ALL_KNOWN_VERB_OR_AUX_WORDS.has(noun.toLowerCase())) continue;
    const isPlural = ["these", "those"].includes(det.toLowerCase()) || (noun.toLowerCase().endsWith("s") && noun.length > 3);
    const beForm = isPlural ? "are" : "is";
    const replacement = `${det} ${noun} ${beForm} ${mbnMatch[3]} ${mbnMatch[4]}`;
    issues.push({
      source: "custom_grammar",
      ruleId: "MISSING_COPULA_BE",
      category: "Grammar",
      title: `Missing "${beForm}" verb`,
      message: `Add "${beForm}" in "${mbnMatch[0]}": "${replacement}".`,
      messageBn: `"${det} ${noun}" এর পরে "${beForm}" যোগ করুন: "${replacement}"।`,
      original: mbnMatch[0],
      suggestion: replacement,
      start: mbnMatch.index,
      end: mbnMatch.index + mbnMatch[0].length,
      severity: "error",
    });
    edits.push({ start: mbnMatch.index, end: mbnMatch.index + mbnMatch[0].length, replacement });
  }

  // Grammar M: Missing auxiliary before "not" ("I not have" -> "I do not have", "He not go" -> "He does not go")
  const notMissingAuxRx = /\b(i|you|we|they|he|she|it)\s+(not)\s+([a-z]+)\b/gi;
  let nmMatch;
  while ((nmMatch = notMissingAuxRx.exec(normalized)) !== null) {
    const subj = nmMatch[1];
    const subjLower = subj.toLowerCase();
    const fixedSubj = subjLower === "i" ? "I" : subj;
    const nextRaw = nmMatch[3];
    const nextLower = nextRaw.toLowerCase();

    if (["only", "just", "even", "really", "always", "often", "at", "all", "yet"].includes(nextLower)) {
      continue;
    }
    const prefix = normalized.slice(0, nmMatch.index).trim().toLowerCase();
    if (/\b(?:am|is|are|was|were|do|does|did|can|could|will|would|shall|should|may|might|must|have|has|had|if|why)$/.test(prefix)) {
      continue;
    }

    const notEnd = nmMatch.index + subj.length + 1 + nmMatch[2].length;
    if (["am", "is", "are", "was", "were"].includes(nextLower)) {
      const beWord = nextRaw.toLowerCase();
      const replacement = `${fixedSubj} ${beWord} not`;
      issues.push({
        source: "custom_grammar",
        ruleId: "NOT_ORDER_AFTER_BE",
        category: "Grammar",
        title: `"not" comes after "${beWord}"`,
        message: `Place "not" after "${beWord}": "${replacement}".`,
        messageBn: `"not" শব্দটি "${beWord}" এর আগে নয়, পরে বসবে: "${replacement}"।`,
        original: nmMatch[0],
        suggestion: replacement,
        start: nmMatch.index,
        end: nmMatch.index + nmMatch[0].length,
        severity: "error",
      });
      edits.push({ start: nmMatch.index, end: nmMatch.index + nmMatch[0].length, replacement });
    } else if (["can", "could", "will", "would", "shall", "should", "may", "might", "must"].includes(nextLower)) {
      const modalRep = nextLower === "can" ? "cannot" : `${nextLower} not`;
      const replacement = `${fixedSubj} ${modalRep}`;
      issues.push({
        source: "custom_grammar",
        ruleId: "NOT_ORDER_AFTER_MODAL",
        category: "Grammar",
        title: `"not" comes after "${nextLower}"`,
        message: `Place "not" after "${nextLower}": "${replacement}".`,
        messageBn: `modal verb "${nextLower}" এর আগে নয়, পরে "not" বসে: "${replacement}"।`,
        original: nmMatch[0],
        suggestion: replacement,
        start: nmMatch.index,
        end: nmMatch.index + nmMatch[0].length,
        severity: "error",
      });
      edits.push({ start: nmMatch.index, end: nmMatch.index + nmMatch[0].length, replacement });
    } else if (PREDICATIVE_ADJECTIVES.has(nextLower)) {
      const beForm = subjLower === "i" ? "am" : ["he", "she", "it"].includes(subjLower) ? "is" : "are";
      const replacement = `${fixedSubj} ${beForm} not ${nextRaw}`;
      issues.push({
        source: "custom_grammar",
        ruleId: "MISSING_BE_WITH_NOT",
        category: "Grammar",
        title: `Missing "${beForm}" before "not"`,
        message: `Use "${replacement}" instead of "${nmMatch[0]}".`,
        messageBn: `"${fixedSubj}" এবং "not ${nextRaw}" এর মাঝে "${beForm}" যোগ করুন: "${replacement}"।`,
        original: nmMatch[0],
        suggestion: replacement,
        start: nmMatch.index,
        end: notEnd,
        severity: "error",
      });
      edits.push({ start: nmMatch.index, end: notEnd, replacement: `${fixedSubj} ${beForm} not` });
    } else {
      const aux = ["he", "she", "it"].includes(subjLower) ? "does" : "do";
      const baseVerb = VERB_TO_BASE[nextLower] || nextRaw;
      const phraseRep = `${fixedSubj} ${aux} not ${baseVerb}`;
      issues.push({
        source: "custom_grammar",
        ruleId: "MISSING_AUX_WITH_NOT",
        category: "Grammar",
        title: `Missing "${aux}" before "not"`,
        message: `English negatives need "${aux} not": use "${phraseRep}" instead of "${nmMatch[0]}".`,
        messageBn: `না-বোধক বাক্যে "${fixedSubj}" এর পরে সরাসরি "not" না বসিয়ে "${aux} not" ব্যবহার করুন: "${phraseRep}"।`,
        original: nmMatch[0],
        suggestion: phraseRep,
        start: nmMatch.index,
        end: notEnd,
        severity: "error",
      });
      edits.push({ start: nmMatch.index, end: notEnd, replacement: `${fixedSubj} ${aux} not` });
    }
  }

  // Grammar N: "Subject + no + verb" ("I no go", "I no have")
  const noVerbRx =
    /\b(i|you|we|they|he|she|it)\s+(no)\s+(am|is|are|have|has|go|goes|come|comes|like|likes|want|wants|need|needs|know|knows|see|saw|eat|drink|sleep|work|play|study|speak|write|read|do|does|did|close|teach)\b/gi;
  let nvMatch;
  while ((nvMatch = noVerbRx.exec(normalized)) !== null) {
    const subj = nvMatch[1];
    const subjLower = subj.toLowerCase();
    const fixedSubj = subjLower === "i" ? "I" : subj;
    const aux = ["he", "she", "it"].includes(subjLower) ? "does" : "do";
    const baseVerb = VERB_TO_BASE[nvMatch[3].toLowerCase()] || nvMatch[3];
    const noEnd = nvMatch.index + subj.length + 1 + nvMatch[2].length;
    const suggestion = `${fixedSubj} ${aux} not ${baseVerb}`;
    issues.push({
      source: "custom_grammar",
      ruleId: "NO_INSTEAD_OF_NOT_VERB",
      category: "Grammar",
      title: `Use "${aux} not" instead of "no"`,
      message: `Use "${suggestion}" instead of "${nvMatch[0]}".`,
      messageBn: `verb-এর আগে "no" নয়, "${aux} not" ব্যবহার করুন: "${suggestion}"।`,
      original: nvMatch[0],
      suggestion,
      start: nvMatch.index,
      end: noEnd,
      severity: "error",
    });
    edits.push({ start: nvMatch.index, end: noEnd, replacement: `${fixedSubj} ${aux} not` });
  }

  // Grammar O: "have/has/had" + bare or past-simple verb ("have go" -> "have to go" / "have gone", "has saw" -> "has seen")
  const haveVerbRx = /\b(have|has|had)\s+([a-z]+)\b/gi;
  let hvMatch;
  while ((hvMatch = haveVerbRx.exec(normalized)) !== null) {
    const auxHave = hvMatch[1];
    const vRaw = hvMatch[2];
    const vLower = vRaw.toLowerCase();
    const pp = STRICT_HAVE_PARTICIPLE_FIXES[vLower];
    const baseFrom3Sg = VERB_TO_BASE[vLower];
    const is3SgAfterHave = Boolean(baseFrom3Sg && vLower.endsWith("s") && vLower !== "is" && vLower !== "was");

    if (pp || is3SgAfterHave) {
      const prefix = normalized.slice(0, hvMatch.index).trim().toLowerCase();
      const isObligationNegOrModal = /\b(?:not|do|does|did|don't|doesn't|didn't|will|would|can|could|should|must|may|might)$/.test(
        prefix
      );
      const base = VERB_TO_BASE[vLower] || vLower;

      if (isObligationNegOrModal && vLower === base) {
        const haveEnd = hvMatch.index + auxHave.length;
        const suggestion = `${auxHave} to ${vRaw}`;
        issues.push({
          source: "custom_grammar",
          ruleId: "HAVE_VERB_FORM_ERROR",
          category: "Grammar",
          title: `Missing "to" or wrong verb form after "${auxHave}"`,
          message: `"${hvMatch[0]}" is ungrammatical. Use "${suggestion}" (or past participle).`,
          messageBn: `"${auxHave}" এর পরে সরাসরি "${vRaw}" বসে না; "${suggestion}" ব্যবহার করুন।`,
          original: hvMatch[0],
          suggestion,
          start: hvMatch.index,
          end: haveEnd,
          severity: "error",
        });
        edits.push({ start: hvMatch.index, end: haveEnd, replacement: `${auxHave} to` });
      } else {
        const targetForm = pp || STRICT_HAVE_PARTICIPLE_FIXES[baseFrom3Sg] || `${baseFrom3Sg}ed`;
        const suggestion = `${auxHave} ${targetForm}`;
        issues.push({
          source: "custom_grammar",
          ruleId: "HAVE_VERB_FORM_ERROR",
          category: "Grammar",
          title: `Use past participle after "${auxHave}"`,
          message: `After "${auxHave}", use the past participle "${targetForm}" (or "${auxHave} to ${base}") instead of "${vRaw}".`,
          messageBn: `"${auxHave}" এর পরে "${vRaw}" নয়, past participle "${targetForm}" (অথবা "${auxHave} to ${base}") ব্যবহার করুন।`,
          original: hvMatch[0],
          suggestion,
          start: hvMatch.index,
          end: hvMatch.index + hvMatch[0].length,
          severity: "error",
        });
        edits.push({ start: hvMatch.index, end: hvMatch.index + hvMatch[0].length, replacement: suggestion });
      }
    }
  }

  // Grammar P: Personal pronoun + be-verb + bare action / -s verb ("I am go" -> "I am going", "He is goes" -> "He is going")
  const beBareVerbRx = /\b(i|you|we|they|he|she|it)\s+(am|is|are|was|were)\s+(?:(not)\s+)?([a-z]+)\b/gi;
  let bbMatch;
  while ((bbMatch = beBareVerbRx.exec(normalized)) !== null) {
    const subj = bbMatch[1];
    const beVerb = bbMatch[2];
    const neg = bbMatch[3] ? `${bbMatch[3]} ` : "";
    const rawVerb = bbMatch[4];
    const vLower = rawVerb.toLowerCase();
    const baseFrom3Sg = VERB_TO_BASE[vLower];
    const isBareAction = STRICT_BE_BARE_VERBS.has(vLower);
    const is3SgAction = Boolean(
      baseFrom3Sg && vLower.endsWith("s") && STRICT_BE_BARE_VERBS.has(baseFrom3Sg)
    );
    if (isBareAction || is3SgAction) {
      const base = is3SgAction ? baseFrom3Sg : vLower;
      const ingForm = toPresentParticiple(base);
      const fixedSubj = subj.toLowerCase() === "i" ? "I" : subj;
      const suggestion = `${fixedSubj} ${beVerb} ${neg}${ingForm}`;
      issues.push({
        source: "custom_grammar",
        ruleId: "BE_PLUS_BARE_VERB",
        category: "Grammar",
        title: `Wrong verb form after "${beVerb}"`,
        message: `After "${beVerb}", use "${ingForm}" (e.g. "${suggestion}") instead of "${rawVerb}".`,
        messageBn: `"${beVerb}" এর পরে সরাসরি "${rawVerb}" বসে না; "${ingForm}" ব্যবহার করুন বা "${beVerb}" বাদ দিন।`,
        original: bbMatch[0],
        suggestion,
        start: bbMatch.index,
        end: bbMatch.index + bbMatch[0].length,
        severity: "error",
      });
      edits.push({ start: bbMatch.index, end: bbMatch.index + bbMatch[0].length, replacement: suggestion });
    }
  }

  // Grammar Q: "go/goes/went" + destination/person noun missing "to" ("go school" -> "go to school", "go teacher" -> "go to the teacher")
  const goDestRx =
    /\b(go|goes|went|going|gone)\s+([a-z]+)(?:\s+([a-z]+))?/gi;
  let gdMatch;
  while ((gdMatch = goDestRx.exec(normalized)) !== null) {
    const goWord = gdMatch[1];
    const nounRaw = gdMatch[2];
    const nounLower = nounRaw.toLowerCase();
    const afterNoun = (gdMatch[3] || "").toLowerCase();
    if (
      ["bus", "teacher", "mate", "bag", "trip", "uniform", "day", "work", "time", "house", "room"].includes(
        afterNoun
      )
    ) {
      continue;
    }
    const isBareTo = BARE_TO_DESTINATIONS.has(nounLower);
    const isArticleTo = ARTICLE_TO_DESTINATIONS.has(nounLower);
    if (isBareTo || isArticleTo) {
      const prepPrefix = isArticleTo ? "to the" : "to";
      const nounStart = gdMatch.index + goWord.length + 1;
      const nounEnd = nounStart + nounRaw.length;
      const suggestion = `${goWord} ${prepPrefix} ${nounRaw}`;
      issues.push({
        source: "custom_grammar",
        ruleId: "MISSING_PREPOSITION_TO",
        category: "Grammar",
        title: `Missing "${prepPrefix}" after "${goWord}"`,
        message: `Use "${suggestion}" instead of "${goWord} ${nounRaw}".`,
        messageBn: `"${goWord}" এর পরে "${nounRaw}" বসাতে মাঝে "${prepPrefix}" ব্যবহার করুন: "${suggestion}"।`,
        original: `${goWord} ${nounRaw}`,
        suggestion,
        start: nounStart,
        end: nounEnd,
        severity: "error",
      });
      edits.push({ start: nounStart, end: nounEnd, replacement: `${prepPrefix} ${nounRaw}` });
    }
  }

  // Grammar R: Missing article "a"/"an" before singular countable noun after linking/transitive verb
  // e.g. "I am teacher." -> "I am a teacher.", "I have teacher." -> "I have a teacher."
  const missingArtRx =
    /\b(am|is|are|was|were|become|became|have|has|had|want|need|buy|bought|find|found|see|saw|meet|met)\s+(?:(not)\s+)?([a-z]+)(?:\s+([a-z]+))?/gi;
  let maMatch;
  while ((maMatch = missingArtRx.exec(normalized)) !== null) {
    const verb = maMatch[1];
    const neg = maMatch[2] ? `${maMatch[2]} ` : "";
    const nounRaw = maMatch[3];
    const nounLower = nounRaw.toLowerCase();
    const followingWord = (maMatch[4] || "").toLowerCase();

    if (!SINGULAR_COUNTABLE_AFTER_VERB.has(nounLower)) continue;
    // If followed by another noun/adjective compound word (e.g., "teacher training"), skip; allow clause boundary / prepositions
    if (
      followingWord &&
      ![
        "in", "on", "at", "to", "for", "with", "from", "of", "by", "near",
        "today", "yesterday", "tomorrow", "here", "there", "now", "who",
        "that", "which", "and", "or", "but", "because", "too", "also",
      ].includes(followingWord)
    ) {
      continue;
    }

    const prefix = normalized.slice(0, maMatch.index).trim().toLowerCase();
    // Skip if preceded by go/goes/went (handled cleanly by MISSING_PREPOSITION_TO)
    if (/\b(?:go|goes|went|going|gone)$/.test(prefix)) continue;

    const isPluralAre =
      (verb.toLowerCase() === "are" || verb.toLowerCase() === "were") &&
      /\b(?:we|they|you)$/.test(prefix);
    const article = expectsAn(nounLower) ? "an" : "a";
    const nounStart = maMatch.index + verb.length + 1 + neg.length;
    const nounEnd = nounStart + nounRaw.length;
    const originalPhrase = `${verb} ${neg}${nounRaw}`;
    const replacementPhrase = isPluralAre
      ? `${verb} ${neg}${SINGULAR_TO_PLURAL_NOUNS[nounLower] || `${nounRaw}s`}`
      : `${verb} ${neg}${article} ${nounRaw}`;
    const spanReplacement = isPluralAre
      ? SINGULAR_TO_PLURAL_NOUNS[nounLower] || `${nounRaw}s`
      : `${article} ${nounRaw}`;

    issues.push({
      source: "custom_grammar",
      ruleId: "MISSING_ARTICLE_A_AN",
      category: "Grammar",
      title: isPluralAre ? "Use plural noun" : `Missing "${article}" before "${nounRaw}"`,
      message: `Use "${replacementPhrase}" instead of "${originalPhrase}".`,
      messageBn: isPluralAre
        ? `বহুবচনের সাথে "${nounRaw}" এর বদলে "${spanReplacement}" ব্যবহার করুন।`
        : `একবচন noun "${nounRaw}" এর আগে "${article}" ব্যবহার করুন: "${replacementPhrase}"।`,
      original: originalPhrase,
      suggestion: replacementPhrase,
      start: nounStart,
      end: nounEnd,
      severity: "error",
    });
    edits.push({ start: nounStart, end: nounEnd, replacement: spanReplacement });
  }

  // Grammar S: Modal + "to" + verb ("can to go" -> "can go", "must to study" -> "must study")
  const modalToRx =
    /\b(can|could|will|would|shall|should|may|might|must|cannot|can't|won't|wouldn't|shouldn't|couldn't)\s+to\s+([a-z]+)\b/gi;
  let mtMatch;
  while ((mtMatch = modalToRx.exec(normalized)) !== null) {
    const suggestion = `${mtMatch[1]} ${mtMatch[2]}`;
    issues.push({
      source: "custom_grammar",
      ruleId: "MODAL_WITH_TO",
      category: "Grammar",
      title: `Remove "to" after "${mtMatch[1]}"`,
      message: `Do not use "to" after "${mtMatch[1]}"; write "${suggestion}".`,
      messageBn: `"${mtMatch[1]}" এর পরে "to" বসে না; সরাসরি "${suggestion}" লিখুন।`,
      original: mtMatch[0],
      suggestion,
      start: mtMatch.index,
      end: mtMatch.index + mtMatch[0].length,
      severity: "error",
    });
    edits.push({ start: mtMatch.index, end: mtMatch.index + mtMatch[0].length, replacement: suggestion });
  }

  // Grammar T: Two main verbs without "to" ("want go" -> "want to go", "need buy" -> "need to buy")
  const twoVerbRx =
    /\b(want|wants|wanted|need|needs|needed|try|tries|tried|decide|decides|decided|hope|hopes|hoped|plan|plans|planned|prefer|prefers|forget|forgets|forgot|promise|promises|promised)\s+(go|come|eat|write|speak|teach|learn|buy|take|give|see|meet|close|open|live|fly|sing|swim)\b/gi;
  let tvMatch;
  while ((tvMatch = twoVerbRx.exec(normalized)) !== null) {
    const v1 = tvMatch[1];
    const v2 = tvMatch[2];
    const v2Start = tvMatch.index + v1.length + 1;
    const v2End = v2Start + v2.length;
    const suggestion = `${v1} to ${v2}`;
    issues.push({
      source: "custom_grammar",
      ruleId: "MISSING_TO_BETWEEN_VERBS",
      category: "Grammar",
      title: `Missing "to" before "${v2}"`,
      message: `Use "${suggestion}" instead of "${tvMatch[0]}".`,
      messageBn: `"${v1}" এবং "${v2}" দুটি verb-এর মাঝে "to" বসান: "${suggestion}"।`,
      original: tvMatch[0],
      suggestion,
      start: v2Start,
      end: v2End,
      severity: "error",
    });
    edits.push({ start: v2Start, end: v2End, replacement: `to ${v2}` });
  }

  // Grammar U: Verbless / word-salad detection ("I very good teacher.", "My teacher very kind.")
  const hasAddedVerbFix = issues.some((i) =>
    ["MISSING_AUX_WITH_NOT", "MISSING_BE_WITH_NOT", "MISSING_COPULA_BE", "NO_INSTEAD_OF_NOT_VERB"].includes(
      i.ruleId
    )
  );
  if (words.length >= 3 && !hasAddedVerbFix) {
    const lowerWords = words.map((w) => w.toLowerCase());
    const allWordsKnown = lowerWords.every((w) => COMMON_ENGLISH_WORDS.has(w));
    const hasAnyVerb = lowerWords.some(
      (w) =>
        ALL_KNOWN_VERB_OR_AUX_WORDS.has(w) ||
        (w.length > 4 && (w.endsWith("ed") || w.endsWith("ing")))
    );
    if (allWordsKnown && !hasAnyVerb) {
      issues.push({
        source: "rule_validator",
        ruleId: "NO_VERB_DETECTED",
        category: "Structure",
        title: "Missing verb in sentence",
        message: "A complete English sentence needs a verb (such as am/is/are, have, or an action verb).",
        messageBn: "বাক্যে কোনো verb নেই। ইংরেজি পূর্ণ বাক্যে একটি verb (যেমন am/is/are বা action verb) থাকতে হবে।",
        original: normalized,
        suggestion: "",
        severity: "error",
      });
    }
  }

  const correctedSentence = applyPostSentenceFormatting(
    applySpanEdits(normalized, edits),
    { capitalizeStart, endPunctuation }
  );
  const isValidBasic = words.length >= 2 && normalized.length >= 5 && containsWord;

  return {
    normalizedSentence: normalized,
    words,
    containsWord,
    isValidBasic,
    issues,
    edits,
    capitalizeStart,
    endPunctuation,
    correctedSentence,
  };
}
