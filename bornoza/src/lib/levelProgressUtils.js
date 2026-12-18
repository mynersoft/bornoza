export const CEFR_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];

export const TIER_THRESHOLDS = [
  { key: "starter", label: "Starter", minPercent: 0 },
  { key: "bronze", label: "Bronze", minPercent: 10 },
  { key: "silver", label: "Silver", minPercent: 35 },
  { key: "gold", label: "Gold", minPercent: 65 },
  { key: "platinum", label: "Platinum", minPercent: 90 },
  { key: "diamond", label: "Diamond", minPercent: 100 },
];

export const MODULE_TITLES = {
  vocabulary: "Vocabulary",
  reading: "Reading Practice",
  patterns: "Sentence Patterns",
  listening: "Listening",
};

export const MODULE_DESIGNATIONS = {
  vocabulary: {
    starter: "Starter",
    bronze: "Bronze Word Learner",
    silver: "Silver Word Builder",
    gold: "Gold Lexicon Explorer",
    platinum: "Platinum Vocabulary Scholar",
    diamond: "Diamond Word Master",
  },
  reading: {
    starter: "Starter Reader",
    bronze: "Bronze Story Reader",
    silver: "Silver Passage Explorer",
    gold: "Gold Comprehension Ace",
    platinum: "Platinum Reading Scholar",
    diamond: "Diamond Literary Master",
  },
  patterns: {
    starter: "Starter Speaker",
    bronze: "Bronze Pattern Learner",
    silver: "Silver Sentence Builder",
    gold: "Gold Structure Achiever",
    platinum: "Platinum Syntax Scholar",
    diamond: "Diamond Fluency Master",
  },
  listening: {
    starter: "Starter Listener",
    bronze: "Bronze Audio Learner",
    silver: "Silver Ear Builder",
    gold: "Gold Listening Ace",
    platinum: "Platinum Listening Scholar",
    diamond: "Diamond Audio Master",
  },
  overall: {
    starter: "Starter Learner",
    bronze: "Bronze Explorer",
    silver: "Silver Scholar",
    gold: "Gold Achiever",
    platinum: "Platinum Champion",
    diamond: "Diamond Grandmaster",
  },
};

export function normalizeCefrLevel(value, fallback = "A1") {
  const clean = String(value || "").trim().toUpperCase();
  if (CEFR_LEVELS.includes(clean)) return clean;
  const cleanFallback = String(fallback || "A1").trim().toUpperCase();
  return CEFR_LEVELS.includes(cleanFallback) ? cleanFallback : "A1";
}

export function resolveTierForPercent(rawPercent, totalItems = 1) {
  const safeTotal = Math.max(0, Number(totalItems || 0));
  const safePercent =
    safeTotal > 0 ? Math.max(0, Math.min(100, Math.round(Number(rawPercent || 0)))) : 0;

  let current = TIER_THRESHOLDS[0];
  let currentIndex = 0;

  if (safeTotal > 0) {
    for (let i = TIER_THRESHOLDS.length - 1; i >= 0; i--) {
      if (safePercent >= TIER_THRESHOLDS[i].minPercent) {
        current = TIER_THRESHOLDS[i];
        currentIndex = i;
        break;
      }
    }
  }

  const next =
    currentIndex < TIER_THRESHOLDS.length - 1 ? TIER_THRESHOLDS[currentIndex + 1] : null;
  const nextThresholdPercent = next ? next.minPercent : 100;
  const percentToNext = next ? Math.max(0, next.minPercent - safePercent) : 0;

  return {
    tier: current.key,
    tierLabel: current.label,
    nextTier: next ? next.key : null,
    nextTierLabel: next ? next.label : null,
    nextThresholdPercent,
    percentToNext,
  };
}

export function getDesignationForModuleTier(moduleKey, tierKey) {
  const map = MODULE_DESIGNATIONS[moduleKey] || MODULE_DESIGNATIONS.overall;
  return map[tierKey] || map.starter;
}

export function normalizeLevelCounts(rows = [], field = "total") {
  const result = { A1: 0, A2: 0, B1: 0, B2: 0, C1: 0, C2: 0 };
  if (Array.isArray(rows)) {
    for (const row of rows) {
      const level = normalizeCefrLevel(row?._id ?? row?.level);
      result[level] += Math.max(0, Number(row?.[field] || 0));
    }
  } else if (rows && typeof rows === "object") {
    for (const lvl of CEFR_LEVELS) {
      result[lvl] = Math.max(0, Number(rows[lvl] || 0));
    }
  }
  return result;
}

export function buildModuleLevelProgress({
  moduleKey,
  totalsByLevel = {},
  completedByLevel = {},
  masteredByLevel = {},
}) {
  const totals = normalizeLevelCounts(totalsByLevel, "total");
  const completed = normalizeLevelCounts(completedByLevel, "completed");
  const mastered = normalizeLevelCounts(masteredByLevel, "mastered");

  let totalAll = 0;
  let completedAll = 0;
  let masteredAll = 0;
  let activeLevel = null;

  const levels = CEFR_LEVELS.map((level) => {
    const total = totals[level];
    const done = Math.min(total, completed[level]);
    const mast = Math.min(done, mastered[level]);
    const percent = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
    const tierInfo = resolveTierForPercent(percent, total);

    totalAll += total;
    completedAll += done;
    masteredAll += mast;

    if (done > 0) {
      activeLevel = level;
    }

    return {
      level,
      total,
      completed: done,
      mastered: moduleKey === "vocabulary" ? mast : 0,
      percent,
      tier: tierInfo.tier,
      tierLabel: tierInfo.tierLabel,
      designation: `${level} ${tierInfo.tierLabel}`,
      nextTier: tierInfo.nextTier,
      nextTierLabel: tierInfo.nextTierLabel,
      nextThresholdPercent: tierInfo.nextThresholdPercent,
      percentToNext: tierInfo.percentToNext,
    };
  });

  if (!activeLevel) {
    const firstWithItems = levels.find((item) => item.total > 0);
    activeLevel = firstWithItems ? firstWithItems.level : "A1";
  }

  const modulePercent =
    totalAll > 0 ? Math.min(100, Math.round((completedAll / totalAll) * 100)) : 0;
  const moduleTier = resolveTierForPercent(modulePercent, totalAll);
  const designation = getDesignationForModuleTier(moduleKey, moduleTier.tier);

  return {
    moduleKey,
    title: MODULE_TITLES[moduleKey] || moduleKey,
    total: totalAll,
    completed: completedAll,
    mastered: moduleKey === "vocabulary" ? masteredAll : 0,
    percent: modulePercent,
    tier: moduleTier.tier,
    tierLabel: moduleTier.tierLabel,
    designation,
    nextTier: moduleTier.nextTier,
    nextTierLabel: moduleTier.nextTierLabel,
    nextThresholdPercent: moduleTier.nextThresholdPercent,
    percentToNext: moduleTier.percentToNext,
    activeLevel,
    levels,
  };
}

const TIER_RANK_ORDER = {
  diamond: 5,
  platinum: 4,
  gold: 3,
  silver: 2,
  bronze: 1,
  starter: 0,
};

export function computeStudentLevelProgress({
  vocabulary = {},
  reading = {},
  patterns = {},
  listening = {},
  now = new Date(),
}) {
  const vocabMod = buildModuleLevelProgress({
    moduleKey: "vocabulary",
    totalsByLevel: vocabulary.totalsByLevel,
    completedByLevel: vocabulary.completedByLevel,
    masteredByLevel: vocabulary.masteredByLevel,
  });
  const readingMod = buildModuleLevelProgress({
    moduleKey: "reading",
    totalsByLevel: reading.totalsByLevel,
    completedByLevel: reading.completedByLevel,
  });
  const patternsMod = buildModuleLevelProgress({
    moduleKey: "patterns",
    totalsByLevel: patterns.totalsByLevel,
    completedByLevel: patterns.completedByLevel,
  });
  const listeningMod = buildModuleLevelProgress({
    moduleKey: "listening",
    totalsByLevel: listening.totalsByLevel,
    completedByLevel: listening.completedByLevel,
  });

  const moduleList = [vocabMod, readingMod, patternsMod, listeningMod];
  const activeModules = moduleList.filter((m) => m.total > 0);
  const totalTrackedItems = moduleList.reduce((sum, m) => sum + m.total, 0);
  const totalCompletedItems = moduleList.reduce((sum, m) => sum + m.completed, 0);

  const averagePercent =
    activeModules.length > 0
      ? Math.round(
          activeModules.reduce((sum, m) => sum + m.percent, 0) / activeModules.length
        )
      : 0;

  const overallTier = resolveTierForPercent(averagePercent, totalTrackedItems);
  const overallDesignation = getDesignationForModuleTier("overall", overallTier.tier);

  let completedLevelsCount = 0;
  const earnedBadges = [];

  for (const mod of moduleList) {
    if (mod.tier !== "starter") {
      earnedBadges.push({
        key: `module_${mod.moduleKey}`,
        module: mod.moduleKey,
        level: mod.activeLevel,
        title: mod.designation,
        subtitle: `${mod.title} · ${mod.percent}%`,
        tier: mod.tier,
        tierLabel: mod.tierLabel,
        percent: mod.percent,
      });
    }
    for (const lvl of mod.levels) {
      if (lvl.total > 0 && lvl.completed >= lvl.total) {
        completedLevelsCount += 1;
      }
      if (lvl.tier !== "starter") {
        earnedBadges.push({
          key: `${mod.moduleKey}_${lvl.level}`,
          module: mod.moduleKey,
          level: lvl.level,
          title: `${mod.title} ${lvl.level} · ${lvl.tierLabel}`,
          subtitle: `${lvl.completed}/${lvl.total} (${lvl.percent}%)`,
          tier: lvl.tier,
          tierLabel: lvl.tierLabel,
          percent: lvl.percent,
        });
      }
    }
  }

  earnedBadges.sort((a, b) => {
    const tierDiff = (TIER_RANK_ORDER[b.tier] || 0) - (TIER_RANK_ORDER[a.tier] || 0);
    if (tierDiff !== 0) return tierDiff;
    return b.percent - a.percent;
  });

  return {
    version: 2,
    lastSyncedAt: new Date(now).toISOString(),
    overallRank: {
      tier: overallTier.tier,
      tierLabel: overallTier.tierLabel,
      designation: overallDesignation,
      averagePercent,
      nextTier: overallTier.nextTier,
      nextTierLabel: overallTier.nextTierLabel,
      nextThresholdPercent: overallTier.nextThresholdPercent,
      percentToNext: overallTier.percentToNext,
      completedLevelsCount,
      totalTrackedItems,
      totalCompletedItems,
    },
    modules: {
      vocabulary: vocabMod,
      reading: readingMod,
      patterns: patternsMod,
      listening: listeningMod,
    },
    earnedBadges: earnedBadges.slice(0, 18),
  };
}
