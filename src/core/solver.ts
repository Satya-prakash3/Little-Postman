import type { Cell, Level } from "./levels.ts";
import { getTile, validateMove } from "./movement.ts";

export interface LevelValidation {
  valid: boolean;
  reason?: string;
  solution?: Cell[];
  alternativeSolution?: Cell[];
  choices: number;
}

function validPrefix(level: Level, route: Cell[]): boolean {
  const start = findTile(level, "S");
  if (!start || route[0]?.col !== start.col || route[0]?.row !== start.row) return false;
  const replay = [start];
  while (replay.length < route.length) {
    const move = validateMove(level, replay, route[replay.length]);
    if (!move.ok || !move.pathSegments) return false;
    for (const cell of move.pathSegments) {
      const expected = route[replay.length];
      if (expected?.col !== cell.col || expected?.row !== cell.row) return false;
      replay.push(cell);
    }
    if (move.delivered && replay.length !== route.length) return false;
  }
  return true;
}

export function validateRoute(level: Level, route: Cell[]): boolean {
  const end = route.at(-1);
  return !!end && getTile(level, end.col, end.row) === "E" && validPrefix(level, route);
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
    const alternatives = neighbors(level, cell).filter(({ col, row }) => !routeCells.has(`${col},${row}`));
    return count + (alternatives.length > 0 ? 1 : 0);
  }, 0);

  const search = findCompleteRoutes(level, 2, 60_000);
  if (search.solutions.length === 0) {
    return {
      valid: false,
      reason: "Could not verify a complete no-revisit delivery route.",
      choices: branchPoints
    };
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

  return searchRoutes(level, [start], limit, maxNodes);
}

export function findCompletionRoute(level: Level, prefix: Cell[], maxNodes = 60000, budget?: number) {
  if (!validPrefix(level, prefix)) return undefined;
  return searchRoutes(level, prefix, 1, maxNodes, budget).solutions[0];
}

function searchRoutes(level: Level, prefix: Cell[], limit: number, maxNodes: number, budget?: number) {
  const route = [...prefix];
  const solutions: Cell[][] = [];
  let explored = 0;
  function visit() {
    if (explored >= maxNodes || solutions.length >= limit) return;
    explored++;
    const current = route.at(-1)!;
    if (getTile(level, current.col, current.row) === "E") {
      solutions.push([...route]);
      return;
    }
    for (const next of neighbors(level, current)) {
      const move = validateMove(level, route, next, budget);
      if (!move.ok || !move.pathSegments) continue;
      route.push(...move.pathSegments);
      visit();
      route.length -= move.pathSegments.length;
      if (solutions.length >= limit || explored >= maxNodes) break;
    }
  }
  visit();
  return { solutions, explored };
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

// The generator has already verified the supplied route. Search only for
// improvements, using unobstructed distances as a lower bound on remaining work.
export function shortestMoves(level: Level): number {
  const route = [level.guaranteedRoute[0]];
  let best = level.guaranteedRoute.length - 1;
  const exit = findTile(level, "E")!;
  const inks = ["1", "2", "3"].map((symbol) => findTile(level, symbol)!);
  const distance = (a: Cell, b: Cell) => Math.abs(a.col - b.col) + Math.abs(a.row - b.row);
  const bounds = new Map<number, number>();
  function lowerBound(cell: Cell, remaining: number): number {
    if (!remaining) return distance(cell, exit);
    const key = (cell.row * level.map.length + cell.col) * 8 + remaining;
    const cached = bounds.get(key);
    if (cached !== undefined) return cached;
    let min = Infinity;
    for (const [i, ink] of inks.entries()) {
      const bit = 1 << i;
      if (remaining & bit) min = Math.min(min, distance(cell, ink) + lowerBound(ink, remaining ^ bit));
    }
    bounds.set(key, min);
    return min;
  }
  function visit(remaining: number) {
    const head = route.at(-1)!;
    if (route.length - 1 + lowerBound(head, remaining) >= best) return;
    for (const next of neighbors(level, head)) {
      const move = validateMove(level, route, next, best - 1);
      if (!move.ok || !move.pathSegments) continue;
      route.push(...move.pathSegments);
      if (move.delivered) best = route.length - 1;
      else visit(move.inkCollected ? remaining & ~(1 << (move.inkCollected - 1)) : remaining);
      route.length -= move.pathSegments.length;
    }
  }
  visit(7);
  return best;
}
