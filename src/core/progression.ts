export interface LevelScore {
  score: number;
  stars: 1 | 2 | 3;
  timeBonus: number;
  efficiencyBonus: number;
  perfect: boolean;
}

export interface LevelRecord {
  bestScore: number;
  stars: number;
  completed: boolean;
}

export interface GameSave {
  version: 1;
  storySeed: number;
  legacyStoryCount: number;
  unlockedLevel: number;
  completedLevels: Record<string, LevelRecord>;
  bestRushScore: number;
  bestRushDeliveries: number;
  achievements: string[];
  muted: boolean;
  sfxMuted: boolean;
  musicMuted: boolean;
  musicVolume: number;
  sfxVolume: number;
  tutorialSeen: boolean;
  rushStamps: number;
  collectedStamps: Record<string, number>; // levelIndex -> stamp count collected
}

export const SAVE_KEY = "ink-errand-save-v1";
export function calculateLevelScore(
  parMoves: number,
  actualMoves: number,
  elapsedSeconds: number,
  stamps = 0
): LevelScore {
  const efficiency = Math.max(0, parMoves - actualMoves);
  const efficiencyBonus = efficiency * 45;
  const timeBonus = Math.max(0, Math.round(300 - Math.max(0, elapsedSeconds) * 5));
  const score = Math.max(100, 500 + 150 * stamps + efficiencyBonus + timeBonus);
  const stars: 1 | 2 | 3 = efficiency >= 4 ? 3 : efficiency >= 1 ? 2 : 1;
  return {
    score,
    stars,
    timeBonus,
    efficiencyBonus,
    perfect: efficiency >= 4 && elapsedSeconds <= 30
  };
}

export function createDefaultSave(seed = 1): GameSave {
  return {
    version: 1,
    storySeed: seed >>> 0,
    legacyStoryCount: 0,
    unlockedLevel: 0,
    completedLevels: {},
    bestRushScore: 0,
    bestRushDeliveries: 0,
    achievements: [],
    muted: false,
    sfxMuted: false,
    musicMuted: false,
    musicVolume: 0.5,
    sfxVolume: 0.5,
    collectedStamps: {},
    rushStamps: 0,
    tutorialSeen: false
  };
}

export function parseSave(raw: string | null, fallbackSeed = 1): GameSave {
  if (!raw) return createDefaultSave(fallbackSeed);
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.version !== 1) return createDefaultSave(fallbackSeed);
    const completedLevels: Record<string, LevelRecord> = {};
    if (isRecord(parsed.completedLevels)) {
      for (const [key, value] of Object.entries(parsed.completedLevels)) {
        if (!isRecord(value)) continue;
        if (
          typeof value.bestScore === "number" &&
          Number.isFinite(value.bestScore) &&
          typeof value.stars === "number" &&
          Number.isFinite(value.stars) &&
          typeof value.completed === "boolean"
        ) {
          completedLevels[key] = {
            bestScore: Math.max(0, Math.floor(value.bestScore)),
            stars: Math.max(0, Math.min(3, Math.floor(value.stars))),
            completed: value.completed
          };
        }
      }
    }
    return {
      version: 1,
      legacyStoryCount: finiteInteger(
        parsed.legacyStoryCount,
        Math.min(100, finiteInteger(parsed.unlockedLevel, 0, 0, 100) + 1),
        0,
        100
      ),
      storySeed: isValidSeed(parsed.storySeed) ? parsed.storySeed : fallbackSeed >>> 0,
      unlockedLevel: finiteInteger(parsed.unlockedLevel, 0, 0, 100),
      completedLevels,
      rushStamps: finiteInteger(parsed.rushStamps, 0, 0, Number.MAX_SAFE_INTEGER),
      collectedStamps: Object.fromEntries(
        Object.entries(isRecord(parsed.collectedStamps) ? parsed.collectedStamps : {})
          .filter(
            ([key, value]) =>
              /^(0|[1-9]\d?)$/.test(key) && typeof value === "number" && value >= 1 && Number.isFinite(value)
          )
          .map(([key]) => [key, 1])
      ),
      bestRushScore: finiteInteger(parsed.bestRushScore, 0, 0, Number.MAX_SAFE_INTEGER),
      bestRushDeliveries: finiteInteger(parsed.bestRushDeliveries, 0, 0, 100),
      achievements: Array.isArray(parsed.achievements)
        ? parsed.achievements.filter((item): item is string => typeof item === "string").slice(0, 100)
        : [],
      muted:
        typeof parsed.sfxMuted === "boolean"
          ? parsed.sfxMuted
          : typeof parsed.muted === "boolean"
            ? parsed.muted
            : false,
      sfxMuted:
        typeof parsed.sfxMuted === "boolean"
          ? parsed.sfxMuted
          : typeof parsed.muted === "boolean"
            ? parsed.muted
            : false,
      musicMuted: typeof parsed.musicMuted === "boolean" ? parsed.musicMuted : false,
      musicVolume:
        typeof parsed.musicVolume === "number" && Number.isFinite(parsed.musicVolume)
          ? Math.max(0, Math.min(1, parsed.musicVolume))
          : 0.5,
      sfxVolume:
        typeof parsed.sfxVolume === "number" && Number.isFinite(parsed.sfxVolume)
          ? Math.max(0, Math.min(1, parsed.sfxVolume))
          : 0.5,
      tutorialSeen: typeof parsed.tutorialSeen === "boolean" ? parsed.tutorialSeen : false
    };
  } catch {
    return createDefaultSave(fallbackSeed);
  }
}

export function loadSave(storage: Pick<Storage, "getItem">, fallbackSeed = 1, key = SAVE_KEY): GameSave {
  try {
    return parseSave(storage.getItem(key), fallbackSeed);
  } catch {
    return createDefaultSave(fallbackSeed);
  }
}

export function saveGame(storage: Pick<Storage, "setItem">, save: GameSave, key = SAVE_KEY): boolean {
  try {
    storage.setItem(key, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

export function recordStoryCompletion(
  save: GameSave,
  levelIndex: number,
  score: LevelScore,
  stampCount = 0
): GameSave {
  const key = String(levelIndex);
  const previous = save.completedLevels[key];
  const previousStamps = save.collectedStamps[key] ?? 0;
  return {
    ...save,
    unlockedLevel: Math.min(100, Math.max(save.unlockedLevel, levelIndex + 1)),
    completedLevels: {
      ...save.completedLevels,
      [key]: {
        bestScore: Math.max(previous?.bestScore ?? 0, score.score),
        stars: Math.max(previous?.stars ?? 0, score.stars),
        completed: true
      }
    },
    achievements:
      score.perfect && !save.achievements.includes("perfect-delivery")
        ? [...save.achievements, "perfect-delivery"]
        : save.achievements,
    collectedStamps: {
      ...save.collectedStamps,
      [key]: Math.max(previousStamps, stampCount)
    }
  };
}

export function recordRushResult(
  save: GameSave,
  score: number,
  deliveries: number,
  stampCount = 0
): GameSave {
  const bestRushScore = Math.max(save.bestRushScore, Math.floor(score));
  const bestRushDeliveries = Math.max(save.bestRushDeliveries, Math.floor(deliveries));
  const achievements = [...save.achievements];
  if (bestRushDeliveries >= 5 && !achievements.includes("rush-five")) achievements.push("rush-five");

  return {
    ...save,
    bestRushScore,
    bestRushDeliveries,
    achievements,
    rushStamps: save.rushStamps + stampCount
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidSeed(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 0xffffffff;
}

function finiteInteger(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(min, Math.min(max, Math.floor(value)))
    : fallback;
}
