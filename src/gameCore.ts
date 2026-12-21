import type { Cell, Level } from "./levels.ts";

export type MoveError = "not-adjacent" | "blocked" | "visited" | "missing-inks" | "ink-limit";

export interface MoveResult {
  ok: boolean;
  error?: MoveError;
  inkCollected?: number;
  delivered?: boolean;
  pathSegments?: Cell[];
}

export interface LevelValidation {
  valid: boolean;
  reason?: string;
  solution?: Cell[];
  alternativeSolution?: Cell[];
  choices: number;
}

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
  collectedStamps: Record<string, number>; // levelIndex -> stamp count collected
}

export const SAVE_KEY = "ink-errand-save-v1";

export function getTile(level: Level, col: number, row: number): string {
  return level.map[row]?.[col] ?? "#";
}

export function countCollectedInks(level: Level, path: Cell[]): number {
  const visited = new Set(path.map(({ col, row }) => `${col},${row}`));
  let count = 0;
  for (let row = 0; row < level.map.length; row += 1) {
    for (let col = 0; col < (level.map[row]?.length ?? 0); col += 1) {
      if ("123".includes(getTile(level, col, row)) && visited.has(`${col},${row}`)) count += 1;
    }
  }
  return count;
}

export function validateMove(
  level: Level,
  path: Cell[],
  next: Cell,
  moveBudget?: number
): MoveResult {
  const current = path.at(-1);
  if (!current) return { ok: false, error: "blocked" };
  if (Math.abs(current.col - next.col) + Math.abs(current.row - next.row) !== 1) {
    return { ok: false, error: "not-adjacent" };
  }
  const tile = getTile(level, next.col, next.row);
  if (tile === "#") return { ok: false, error: "blocked" };
  if (path.some((cell) => cell.col === next.col && cell.row === next.row)) {
    return { ok: false, error: "visited" };
  }
  const collectedBefore = countCollectedInks(level, path);

  // Check ink mixing requirement at exit
  if (tile === "E") {
    if (collectedBefore < 3) {
      return { ok: false, error: "missing-inks" };
    }
    // Check if level requires mixing
    if (level.requiresMixing) {
      // Get collected ink numbers
      const collectedNumbers = path
        .filter((cell) => {
          const t = getTile(level, cell.col, cell.row);
          return "123".includes(t);
        })
        .map((cell) => Number(getTile(level, cell.col, cell.row)));

      // Check if the required mix is present
      const hasRequiredMix = checkInkMixing(collectedNumbers, level.mixedInk);
      if (!hasRequiredMix) {
        const needed = getMixingRequirement(collectedNumbers, level.mixedInk);
        return { ok: false, error: `Need ${needed} to mix ${level.mixedInk}` };
      }
    }
  }
  if (moveBudget !== undefined && path.length - 1 >= moveBudget) {
    return { ok: false, error: "ink-limit" };
  }
  const inkCollected = "123".includes(tile) ? Number(tile) : undefined;

  const pathSegments: Cell[] = [next];
  if (tile === "~") {
    const direction = { col: next.col - current.col, row: next.row - current.row };
    let sliding = true;
    let head = next;
    const visitedInMove = new Set(path.map((c) => `${c.col},${c.row}`));
    visitedInMove.add(`${next.col},${next.row}`);

    while (sliding) {
      const nextSlide = { col: head.col + direction.col, row: head.row + direction.row };
      const nextTile = getTile(level, nextSlide.col, nextSlide.row);
      const visitedKey = `${nextSlide.col},${nextSlide.row}`;

      if (nextTile === "#" || visitedInMove.has(visitedKey)) {
        sliding = false;
      } else {
        pathSegments.push(nextSlide);
        visitedInMove.add(visitedKey);
        head = nextSlide;
        if (nextTile !== "~") sliding = false;
      }
    }
  }

  return {
    ok: true,
    inkCollected,
    delivered: getTile(level, pathSegments.at(-1)!.col, pathSegments.at(-1)!.row) === "E",
    pathSegments
  };
}

export function validateRoute(level: Level, route: Cell[]): boolean {
  const start = findTile(level, "S");
  const exit = findTile(level, "E");
  if (!start || !exit || route.length < 2) return false;
  if (route[0]?.col !== start.col || route[0]?.row !== start.row) return false;
  if (route.at(-1)?.col !== exit.col || route.at(-1)?.row !== exit.row) return false;
  const seen = new Set<string>();
  for (let index = 0; index < route.length; index += 1) {
    const cell = route[index];
    if (!cell || getTile(level, cell.col, cell.row) === "#") return false;
    const key = `${cell.col},${cell.row}`;
    if (seen.has(key)) return false;
    seen.add(key);
    if (index > 0) {
      const previous = route[index - 1];
      if (!previous || Math.abs(previous.col - cell.col) + Math.abs(previous.row - cell.row) !== 1) {
        return false;
      }
    }
  }
  return countCollectedInks(level, route) === 3;
}

export function validateLevel(level: Level, guaranteedRoute: Cell[]): LevelValidation {
  const size = level.map.length;
  if (size === 0 || level.map.some((row) => row.length !== size)) {
    return { valid: false, reason: "Map must be a non-empty square.", choices: 0 };
  }
  for (const symbol of ["S", "E", "1", "2", "3"]) {
    if (countTile(level, symbol) !== 1) {
      return { valid: false, reason: `Map must contain exactly one ${symbol} tile.`, choices: 0 };
    }
  }
  if (!validateRoute(level, guaranteedRoute)) {
    return { valid: false, reason: "Guaranteed route violates the delivery rules.", choices: 0 };
  }

  const routeCells = new Set(guaranteedRoute.map(({ col, row }) => `${col},${row}`));
  const branchPoints = guaranteedRoute.reduce((count, cell) => {
    const alternatives = neighbors(level, cell).filter(({ col, row }) =>
      !routeCells.has(`${col},${row}`)
    );
    return count + (alternatives.length > 0 ? 1 : 0);
  }, 0);

  const search = findCompleteRoutes(level, 2, 60_000);
  if (search.solutions.length === 0) {
    return { valid: false, reason: "Could not verify a complete no-revisit delivery route.", choices: branchPoints };
  }
  return {
    valid: true,
    solution: search.solutions[0],
    alternativeSolution: search.solutions[1],
    choices: branchPoints
  };
}

export function findCompleteRoutes(
  level: Level,
  limit = 2,
  maxNodes = 60_000
): { solutions: Cell[][]; explored: number } {
  const start = findTile(level, "S");
  const exit = findTile(level, "E");
  if (!start || !exit) return { solutions: [], explored: 0 };

  const solutions: Cell[][] = [];
  const route: Cell[] = [start];
  const visited = new Set([`${start.col},${start.row}`]);
  let explored = 0;

  const search = (current: Cell, inkMask: number): void => {
    if (solutions.length >= limit || explored >= maxNodes) return;
    explored += 1;
    if (current.col === exit.col && current.row === exit.row) {
      if (inkMask === 7) solutions.push([...route]);
      return;
    }

    for (const next of neighbors(level, current)) {
      const key = `${next.col},${next.row}`;
      if (visited.has(key)) continue;
      const tile = getTile(level, next.col, next.row);
      if (tile === "E" && inkMask !== 7) continue;
      visited.add(key);
      route.push(next);
      const nextMask = "123".includes(tile) ? inkMask | (1 << (Number(tile) - 1)) : inkMask;
      search(next, nextMask);
      route.pop();
      visited.delete(key);
      if (solutions.length >= limit || explored >= maxNodes) return;
    }
  };

  search(start, 0);
  return { solutions, explored };
}

export function findCompletionRoute(
  level: Level,
  prefix: Cell[],
  maxNodes = 60_000
): Cell[] | undefined {
  const start = findTile(level, "S");
  const exit = findTile(level, "E");
  if (!start || !exit || prefix[0]?.col !== start.col || prefix[0]?.row !== start.row) return undefined;

  const visited = new Set<string>();
  let inkMask = 0;
  for (let index = 0; index < prefix.length; index += 1) {
    const cell = prefix[index];
    if (!cell || getTile(level, cell.col, cell.row) === "#") return undefined;
    const key = `${cell.col},${cell.row}`;
    if (visited.has(key)) return undefined;
    if (index > 0) {
      const previous = prefix[index - 1];
      if (!previous || Math.abs(previous.col - cell.col) + Math.abs(previous.row - cell.row) !== 1) {
        return undefined;
      }
    }
    visited.add(key);
    const tile = getTile(level, cell.col, cell.row);
    if ("123".includes(tile)) inkMask |= 1 << (Number(tile) - 1);
  }
  const route = [...prefix];
  let explored = 0;

  const search = (current: Cell, mask: number): boolean => {
    explored += 1;
    if (explored > maxNodes) return false;
    if (current.col === exit.col && current.row === exit.row) return mask === 7;

    for (const next of neighbors(level, current)) {
      const key = `${next.col},${next.row}`;
      if (visited.has(key)) continue;
      const tile = getTile(level, next.col, next.row);
      if (tile === "E" && mask !== 7) continue;
      visited.add(key);
      route.push(next);
      const nextMask = "123".includes(tile) ? mask | (1 << (Number(tile) - 1)) : mask;
      if (search(next, nextMask)) return true;
      route.pop();
      visited.delete(key);
    }
    return false;
  };

  return search(route.at(-1)!, inkMask) ? route : undefined;
}

export function calculateLevelScore(
  parMoves: number,
  actualMoves: number,
  elapsedSeconds: number
): LevelScore {
  const efficiency = Math.max(0, parMoves - actualMoves);
  const efficiencyBonus = efficiency * 45;
  const timeBonus = Math.max(0, Math.round(300 - Math.max(0, elapsedSeconds) * 5));
  const score = Math.max(100, 500 + efficiencyBonus + timeBonus);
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
      storySeed: isValidSeed(parsed.storySeed) ? parsed.storySeed : fallbackSeed >>> 0,
      unlockedLevel: finiteInteger(parsed.unlockedLevel, 0, 0, 100),
      completedLevels,
      bestRushScore: finiteInteger(parsed.bestRushScore, 0, 0, Number.MAX_SAFE_INTEGER),
      bestRushDeliveries: finiteInteger(parsed.bestRushDeliveries, 0, 0, 100),
      achievements: Array.isArray(parsed.achievements)
        ? parsed.achievements.filter((item): item is string => typeof item === "string").slice(0, 100)
        : [],
      muted: typeof parsed.sfxMuted === "boolean"
        ? parsed.sfxMuted
        : typeof parsed.muted === "boolean"
        ? parsed.muted
        : false,
      sfxMuted: typeof parsed.sfxMuted === "boolean"
        ? parsed.sfxMuted
        : typeof parsed.muted === "boolean"
        ? parsed.muted
        : false,
      musicMuted: typeof parsed.musicMuted === "boolean" ? parsed.musicMuted : false,
      musicVolume: typeof parsed.musicVolume === "number" && Number.isFinite(parsed.musicVolume)
        ? Math.max(0, Math.min(1, parsed.musicVolume))
        : 0.5,
      sfxVolume: typeof parsed.sfxVolume === "number" && Number.isFinite(parsed.sfxVolume)
        ? Math.max(0, Math.min(1, parsed.sfxVolume))
        : 0.5,
      tutorialSeen: typeof parsed.tutorialSeen === "boolean" ? parsed.tutorialSeen : false
    };
  } catch {
    return createDefaultSave(fallbackSeed);
  }
}

export function loadSave(storage: Pick<Storage, "getItem">, fallbackSeed = 1): GameSave {
  try {
    return parseSave(storage.getItem(SAVE_KEY), fallbackSeed);
  } catch {
    return createDefaultSave(fallbackSeed);
  }
}

export function saveGame(storage: Pick<Storage, "setItem">, save: GameSave): boolean {
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

export function recordStoryCompletion(
  save: GameSave,
  levelIndex: number,
  score: LevelScore,
  stampCount: number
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
    achievements: score.perfect && !save.achievements.includes("perfect-delivery")
      ? [...save.achievements, "perfect-delivery"]
      : save.achievements,
    collectedStamps: {
      ...save.collectedStamps,
      [key]: previousStamps + stampCount
    }
  };
}

export function recordRushResult(save: GameSave, score: number, deliveries: number, stampCount: number): GameSave {
  const bestRushScore = Math.max(save.bestRushScore, Math.floor(score));
  const bestRushDeliveries = Math.max(save.bestRushDeliveries, Math.floor(deliveries));
  const achievements = [...save.achievements];
  if (bestRushDeliveries >= 5 && !achievements.includes("rush-five")) achievements.push("rush-five");
  // Track stamps from rush mode - accumulate per level
  const existingStampTotal = Object.values(save.collectedStamps).reduce((sum, count) => sum + count, 0);
  const newTotal = existingStampTotal + stampCount;
  // Rebuild collectedStamps with total count
  const updatedStamps: Record<string, number> = { ...save.collectedStamps };
  // Add a summary entry or just track the total
  if (newTotal > 0) {
    updatedStamps.total = newTotal;
  }
  return { ...save, bestRushScore, bestRushDeliveries, achievements, collectedStamps: updatedStamps };
}

function findTile(level: Level, symbol: string): Cell | undefined {
  for (let row = 0; row < level.map.length; row += 1) {
    for (let col = 0; col < (level.map[row]?.length ?? 0); col += 1) {
      if (getTile(level, col, row) === symbol) return { col, row };
    }
  }
  return undefined;
}

function countTile(level: Level, symbol: string): number {
  return level.map.reduce((count, row) => count + [...row].filter((tile) => tile === symbol).length, 0);
}

function neighbors(level: Level, cell: Cell): Cell[] {
  return [
    { col: cell.col + 1, row: cell.row },
    { col: cell.col - 1, row: cell.row },
    { col: cell.col, row: cell.row + 1 },
    { col: cell.col, row: cell.row - 1 }
  ].filter(({ col, row }) => getTile(level, col, row) !== "#");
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

function checkInkMixing(collectedNumbers: number[], requiredInk: string): boolean {
  // Returns true if the collected inks can produce the required secondary color
  const hasRed = collectedNumbers.includes(1); // "1" = Red
  const hasYellow = collectedNumbers.includes(2); // "2" = Yellow
  const hasBlue = collectedNumbers.includes(3); // "3" = Blue

  switch (requiredInk) {
    case "Purple":
      return hasRed && hasBlue;
    case "Orange":
      return hasRed && hasYellow;
    case "Green":
      return hasBlue && hasYellow;
    default:
      return false;
  }
}

function getMixingRequirement(collectedNumbers: number[], requiredInk: string): string {
  const hasRed = collectedNumbers.includes(1);
  const hasYellow = collectedNumbers.includes(2);
  const hasBlue = collectedNumbers.includes(3);

  const missing: string[] = [];
  if (requiredInk === "Purple") {
    if (!hasRed) missing.push("Red");
    if (!hasBlue) missing.push("Blue");
  } else if (requiredInk === "Orange") {
    if (!hasRed) missing.push("Red");
    if (!hasYellow) missing.push("Yellow");
  } else if (requiredInk === "Green") {
    if (!hasBlue) missing.push("Blue");
    if (!hasYellow) missing.push("Yellow");
  }
  return missing.length > 0 ? `Collect ${missing.join(" and ")}` : "";
}
