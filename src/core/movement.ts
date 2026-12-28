import type { Cell, Level } from "./levels.ts";

export type MoveError =
  "wrong-way" | "not-adjacent" | "blocked" | "visited" | "missing-inks" | "ink-limit" | "mix-first";

export interface MoveResult {
  ok: boolean;
  error?: MoveError;
  inkCollected?: number;
  delivered?: boolean;
  pathSegments?: Cell[];
}

export function getTile(level: Level, col: number, row: number): string {
  return level.map[row]?.[col] ?? "#";
}

export const oneWayArrows: Readonly<Partial<Record<string, string>>> = {
  ">": "→",
  "<": "←",
  "^": "↑",
  v: "↓"
};

function canEnter(tile: string, dc: number, dr: number): boolean {
  if (!oneWayArrows[tile]) return true;
  return tile === (dc > 0 ? ">" : dc < 0 ? "<" : dr > 0 ? "v" : "^");
}

export function countCollectedInks(level: Level, path: Cell[]): number {
  return path.filter((c) => "123".includes(getTile(level, c.col, c.row))).length;
}

export function countStamps(level: Level, path: Cell[]): number {
  return path.filter((c) => getTile(level, c.col, c.row) === "T").length;
}

export function validateMove(level: Level, path: Cell[], next: Cell, moveBudget?: number): MoveResult {
  const current = path.at(-1);
  if (!current) return { ok: false, error: "blocked" };
  if (Math.abs(current.col - next.col) + Math.abs(current.row - next.row) !== 1) {
    return { ok: false, error: "not-adjacent" };
  }
  const tile = getTile(level, next.col, next.row);
  const dc = next.col - current.col;
  const dr = next.row - current.row;
  if (!canEnter(tile, dc, dr)) return { ok: false, error: "wrong-way" };
  if (tile === "#") return { ok: false, error: "blocked" };
  if (path.some((cell) => cell.col === next.col && cell.row === next.row)) {
    return { ok: false, error: "visited" };
  }

  const pathSegments = [next];
  let head = next;
  while (getTile(level, head.col, head.row) === "~") {
    const col = head.col + dc;
    const row = head.row + dr;
    const landing = getTile(level, col, row);
    if (landing === "#" || !canEnter(landing, dc, dr) || path.some((c) => c.col === col && c.row === row))
      break;
    head = { col, row };
    pathSegments.push(head);
  }
  if (moveBudget !== undefined && path.length - 1 + pathSegments.length > moveBudget)
    return { ok: false, error: "ink-limit" };
  const landing = getTile(level, head.col, head.row);
  if (landing === "E" && countCollectedInks(level, path) < 3) return { ok: false, error: "missing-inks" };
  if (level.requiresMixing && landing === "3" && countCollectedInks(level, path) < 2)
    return { ok: false, error: "mix-first" };
  return {
    ok: true,
    pathSegments,
    delivered: landing === "E",
    inkCollected: "123".includes(landing) ? Number(landing) : undefined
  };
}
