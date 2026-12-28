import { shortestMoves, validateLevel } from "./solver.ts";

export const BOARD_SIZE = 7;
export const LEVEL_COUNT = 100;

export interface Cell {
  col: number;
  row: number;
}

export interface InkColor {
  name: string;
  color: number;
}

export interface Level {
  seed: number;
  name: string;
  map: string[];
  guaranteedRoute: Cell[];
  verifiedRoute: Cell[];
  alternateRoute: Cell[];
  inks: [InkColor, InkColor, InkColor];
  targetMoves: number;
  routeMoves: number;
  decoys: number;
  junctions: number;
  inkBonus: number;
  requiresMixing: boolean;
  mixedInk: string;
  stampCount: number;
  stampPositions: Cell[];
}

const INK_PALETTE: InkColor[] = [
  { name: "Rose", color: 0xc47683 },
  { name: "Ocean", color: 0x52859a },
  { name: "Marigold", color: 0xd09a42 },
  { name: "Plum", color: 0x896b9c },
  { name: "Mint", color: 0x579b7a },
  { name: "Cobalt", color: 0x506bb0 },
  { name: "Coral", color: 0xd27658 },
  { name: "Teal", color: 0x438f91 },
  { name: "Lilac", color: 0xa184b5 },
  { name: "Moss", color: 0x74884f },
  { name: "Berry", color: 0xb35571 },
  { name: "Sky", color: 0x609ac1 }
];

const PLACE_NAMES = [
  "Old Bookshop",
  "Willow Lane",
  "Hilltop Post",
  "Quiet Garden",
  "Paper Bridge",
  "Harbor Steps",
  "Clocktower",
  "Orchard Gate",
  "Blue Door",
  "Market Square",
  "Rainy Corner",
  "Maple Row",
  "Teacup Cafe",
  "North Pier",
  "Hidden Courtyard",
  "Lantern Street",
  "Mossy Wall",
  "Sunday Market",
  "Little Station",
  "Foxglove Hill"
];

const SECONDARY_COLORS = ["Purple", "Orange", "Green"];

function randomGenerator(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(items: T[], random: () => number): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    const current = result[index]!;
    result[index] = result[swapIndex]!;
    result[swapIndex] = current;
  }
  return result;
}

function randomRoute(targetMoves: number, random: () => number): Cell[] {
  const starts = shuffled(
    Array.from({ length: BOARD_SIZE * BOARD_SIZE }, (_, index) => ({
      col: index % BOARD_SIZE,
      row: Math.floor(index / BOARD_SIZE)
    })),
    random
  );
  const path: Cell[] = [];
  const visited = new Set<string>();
  let attempts = 0;

  const search = (cell: Cell): boolean => {
    attempts += 1;
    path.push(cell);
    const key = `${cell.col},${cell.row}`;
    visited.add(key);
    if (path.length === targetMoves + 1) return true;
    if (attempts >= 80_000) {
      visited.delete(key);
      path.pop();
      return false;
    }

    const neighbors = shuffled(
      [
        { col: cell.col + 1, row: cell.row },
        { col: cell.col - 1, row: cell.row },
        { col: cell.col, row: cell.row + 1 },
        { col: cell.col, row: cell.row - 1 }
      ].filter(
        ({ col, row }) =>
          col >= 0 && col < BOARD_SIZE && row >= 0 && row < BOARD_SIZE && !visited.has(`${col},${row}`)
      ),
      random
    );

    for (const neighbor of neighbors) {
      if (search(neighbor)) return true;
    }
    visited.delete(key);
    path.pop();
    return false;
  };

  for (const start of starts) {
    if (search(start)) return [...path];
    if (attempts >= 80_000) break;
  }

  const snake: Cell[] = [];
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    const columns = Array.from({ length: BOARD_SIZE }, (_, col) => col);
    if (row % 2 === 1) columns.reverse();
    for (const col of columns) snake.push({ col, row });
  }
  const mirror = random() < 0.5;
  const turns = Math.floor(random() * 4);
  const offset = Math.floor(random() * (snake.length - targetMoves));
  const route = snake.slice(offset, offset + targetMoves + 1);
  if (random() < 0.5) route.reverse();
  return route.map((cell) => {
    let { col, row } = cell;
    if (mirror) col = BOARD_SIZE - 1 - col;
    for (let turn = 0; turn < turns; turn += 1) {
      [col, row] = [BOARD_SIZE - 1 - row, col];
    }
    return { col, row };
  });
}

function buildLevel(
  index: number,
  seed: number,
  random: () => number,
  previousInkSet: string,
  legacy: boolean
): Level {
  const routeMoves = 8 + Math.floor((index * (legacy ? 29 : 14)) / (LEVEL_COUNT - 1));
  const targetMoves = routeMoves + 2;
  const route = randomRoute(routeMoves, random);
  const routeSet = new Set(route.map(({ col, row }) => `${col},${row}`));
  const map = Array.from({ length: BOARD_SIZE }, () => Array<string>(BOARD_SIZE).fill("#"));

  route.forEach(({ col, row }, routeIndex) => {
    map[row]![col] = routeIndex === 0 ? "S" : routeIndex === route.length - 1 ? "E" : ".";
  });

  const inkPalette = shuffled(INK_PALETTE, random);
  let inks = inkPalette.slice(0, 3) as [InkColor, InkColor, InkColor];
  if (
    inks
      .map((ink) => ink.name)
      .sort()
      .join("|") === previousInkSet
  ) {
    inks = [inkPalette[3]!, inkPalette[1]!, inkPalette[2]!];
  }
  const inkRouteIndexes = shuffled(
    Array.from({ length: route.length - 2 }, (_, index) => index + 1),
    random
  ).slice(0, 3);
  inkRouteIndexes.forEach((routeIndex, inkIndex) => {
    const cell = route[routeIndex];
    if (cell) map[cell.row]![cell.col] = String(inkIndex + 1);
  });

  const loopCandidates: Cell[] = [];
  const candidates: Cell[] = [];
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      if (routeSet.has(`${col},${row}`)) continue;
      const routeNeighbors = [
        `${col + 1},${row}`,
        `${col - 1},${row}`,
        `${col},${row + 1}`,
        `${col},${row - 1}`
      ].filter((key) => routeSet.has(key)).length;
      if (routeNeighbors >= 2) loopCandidates.push({ col, row });
      else if (routeNeighbors === 1) candidates.push({ col, row });
    }
  }

  const difficulty = index / (LEVEL_COUNT - 1);
  const desiredLoops = 1 + Math.floor(difficulty * 7);
  for (const cell of shuffled(loopCandidates, random).slice(0, desiredLoops)) {
    map[cell.row]![cell.col] = ".";
  }

  const desiredDecoys = Math.floor(difficulty * 14);
  const decoys: Cell[] = [];
  for (const candidate of shuffled(candidates, random)) {
    const touchesDecoy = decoys.some(
      (cell) => Math.abs(cell.col - candidate.col) + Math.abs(cell.row - candidate.row) === 1
    );
    if (!touchesDecoy && decoys.length < desiredDecoys) {
      decoys.push(candidate);
      map[candidate.row]![candidate.col] = ".";
    }
  }

  // Ink mixing: 20% chance per level, more at higher difficulties
  const mixingChance = 0.2 + difficulty * 0.3; // 0.2 to 0.5
  let requiresMixing = false;
  let mixedInk = "";
  if (index >= 10 && random() < mixingChance) {
    requiresMixing = true;
    // The first pair makes the blend. Keep the known solution playable.
    inkRouteIndexes
      .sort((a, b) => a - b)
      .forEach((i, n) => {
        const { row, col } = route[i];
        map[row][col] = String(n + 1);
      });
    mixedInk = SECONDARY_COLORS[Math.floor(random() * SECONDARY_COLORS.length)];
    const red = { name: "Red", color: 0xc4474e };
    const blue = { name: "Blue", color: 0x286db0 };
    const yellow = { name: "Yellow", color: 0xe2a813 };
    inks =
      mixedInk === "Purple"
        ? [red, blue, yellow]
        : mixedInk === "Green"
          ? [blue, yellow, red]
          : [red, yellow, blue];
  }

  // Count junctions for reference
  let junctions = 0;
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      if (map[row]?.[col] === "#") continue;
      const degree = [
        map[row]?.[col + 1],
        map[row]?.[col - 1],
        map[row + 1]?.[col],
        map[row - 1]?.[col]
      ].filter((tile) => tile !== undefined && tile !== "#").length;
      if (degree >= 3) junctions += 1;
    }
  }

  // Mark some tiles as slippery (~) - conservative placement
  // Only place if there are enough candidates, otherwise skip
  const slipperyCandidates: Cell[] = [];
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      // Only place on loop candidates that are safe
      if (routeSet.has(`${col},${row}`)) continue;
      const tile = map[row]?.[col];
      if (tile === ".") {
        const routeNeighbors = [
          `${col + 1},${row}`,
          `${col - 1},${row}`,
          `${col},${row + 1}`,
          `${col},${row - 1}`
        ].filter((key) => routeSet.has(key)).length;
        if (routeNeighbors >= 2) {
          slipperyCandidates.push({ col, row });
        }
      }
    }
  }

  // Place at most 1 slippery tile to avoid validation issues
  const desiredSlippery = index >= 5 ? 1 : 0; // Fixed at 1 instead of difficulty-based
  const shuffledCandidates = shuffled(slipperyCandidates, random);
  const slipperyCount = Math.min(desiredSlippery, shuffledCandidates.length);
  for (let i = 0; i < slipperyCount; i++) {
    const cell = shuffledCandidates[i];
    map[cell.row]![cell.col] = "~";
  }

  return {
    seed,
    name: PLACE_NAMES[Math.floor(random() * PLACE_NAMES.length)]!,
    map: map.map((row) => row.join("")),
    guaranteedRoute: route,
    verifiedRoute: [],
    alternateRoute: [],
    inks,
    targetMoves,
    routeMoves,
    decoys: decoys.length,
    junctions,
    inkBonus: Math.max(1, 7 - Math.floor(index / 16)),
    requiresMixing,
    mixedInk,
    stampCount: 0,
    stampPositions: []
  };
}

export function createLevels(seed: number): Level[] {
  return [...generateLevels(seed)];
}

export function* generateLevels(seed: number, legacyCount = 0): Generator<Level> {
  const random = randomGenerator(seed);
  let previousInkSet = "";
  for (let index = 0; index < LEVEL_COUNT; index += 1) {
    const legacy = index < legacyCount;
    let level: Level | undefined;
    let validation;
    for (let attempt = 0; attempt < (legacy ? 48 : 128); attempt += 1) {
      const levelSeed = Math.floor(random() * 0x100000000);
      level = buildLevel(index, levelSeed, random, previousInkSet, legacy);
      if (!legacy) {
        const shortest = shortestMoves(level);
        // Adjacent bands overlap. The planted path must also fit the tightest budget.
        if (shortest < Math.max(6, level.routeMoves - 4)) {
          level = undefined;
          continue;
        }
        level.targetMoves = shortest + 4;
        level.inkBonus = 6 - 2 * Math.floor(index / 25);
      }
      validation = validateLevel(level, level.guaranteedRoute);
      if (validation.valid && validation.alternativeSolution && validation.choices > 0) {
        level.verifiedRoute = validation.solution ?? [];
        level.alternateRoute = validation.alternativeSolution;
        if (index >= 2) placeStamp(level);
        // Keep the original stamp placement and random stream for existing saves.
        if (legacy) level.targetMoves = shortestMoves(level) + 4;
        break;
      }
      level = undefined;
    }
    if (!level || !validation?.valid || !validation.alternativeSolution) {
      throw new Error(`Could not generate a level with two verified delivery routes at level ${index + 1}.`);
    }
    yield level;
    previousInkSet = level.inks
      .map((ink) => ink.name)
      .sort()
      .join("|");
  }
}
// Only offer bonuses on verified detours within the Ink-Saver budget.
function placeStamp(level: Level) {
  const main = new Set(level.guaranteedRoute.map((c) => c.row * BOARD_SIZE + c.col));
  for (const route of [level.verifiedRoute, level.alternateRoute]) {
    if (route.length - 1 > level.targetMoves + level.inkBonus) continue;
    const cell = route.find(
      ({ row, col }) => !main.has(row * BOARD_SIZE + col) && level.map[row][col] === "."
    );
    if (!cell) continue;
    const { row, col } = cell;
    const line = level.map[row];
    level.map[row] = line.slice(0, col) + "T" + line.slice(col + 1);
    level.stampPositions = [cell];
    level.stampCount = 1;
    return;
  }
}
