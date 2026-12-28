import type { Cell } from "../core/levels.ts";
import type { GameState, GameMode } from "../config/constants.ts";
const directions: Record<string, Cell> = {
  arrowup: { col: 0, row: -1 },
  w: { col: 0, row: -1 },
  arrowdown: { col: 0, row: 1 },
  s: { col: 0, row: 1 },
  arrowleft: { col: -1, row: 0 },
  a: { col: -1, row: 0 },
  arrowright: { col: 1, row: 0 },
  d: { col: 1, row: 0 }
};

export interface Actions {
  startRun(mode: GameMode): void;
  advance(): void;
  toggleMusic(): void;
  resume(): void;
  pause(): void;
  showHint(): void;
  startLevel(): void;
  undo(): void;
  tryMove(col: number, row: number): void;
}
export function handleKey(
  event: KeyboardEvent,
  state: GameState,
  gameMode: GameMode,
  current: Cell | undefined,
  actions: Actions
) {
  const key = event.key.toLowerCase();

  if (key === "m") {
    actions.toggleMusic();
    return;
  }

  if (state === "title") {
    if (key === "1") actions.startRun("story");
    if (key === "2") actions.startRun("sprint");
    if (key === "3") actions.startRun("limited");
    return;
  }

  if (state === "complete") {
    if (key === "enter" || key === " ") actions.advance();
    return;
  }
  if (state === "finished" || state === "timeout") {
    if (key === "enter" || key === " ") actions.startRun(gameMode);
    return;
  }

  if (key === "escape" || key === "p") {
    if (state === "paused") actions.resume();
    else actions.pause();
    return;
  }
  if (state === "paused") return;
  if (key === "h") {
    actions.showHint();
    return;
  }
  if (key === "r") {
    actions.startLevel();
    return;
  }
  if (key === "z" || key === "backspace") {
    event.preventDefault();
    actions.undo();
    return;
  }

  if (!current) return;
  const direction = directions[key];
  if (direction) actions.tryMove(current.col + direction.col, current.row + direction.row);
}
