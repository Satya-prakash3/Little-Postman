import { PREVIEW_COUNT, PREVIEW_CHAPTER_SIZE } from "../core/challengeBoards.ts";
import { chapters, CHAPTER_SIZE } from "../core/chapters.ts";
import type Phaser from "phaser";
import { MODE_NAMES, type GameMode, type GameState } from "../config/constants.ts";
import { LEVEL_COUNT, type Level, type Cell } from "../core/levels.ts";
import { oneWayArrows, countStamps, getTile, countCollectedInks } from "../core/movement.ts";
import type { GameSave } from "../core/progression";
export function timerLabel(mode: GameMode, milliseconds: number): string {
  const seconds = Math.max(
    0,
    mode === "sprint" ? Math.ceil(milliseconds / 1000) : Math.floor(milliseconds / 1000)
  );
  const minutes = String(Math.floor(seconds / 60)).padStart(2, "0");
  const remainder = String(seconds % 60).padStart(2, "0");
  return `${mode === "sprint" ? "TIME LEFT" : "LEVEL TIME"}  ${minutes}:${remainder}`;
}

export function boardInstruction(level: Level, compact: boolean) {
  if (level.map.some((row) => [...row].some((tile) => oneWayArrows[tile])))
    return "Enter with the arrow · Mix 1 and 2 before 3";
  if (level.requiresMixing) return `Mix ${level.mixedInk} · Get 1 and 2 before 3`;
  const ice = level.map.some((row) => row.includes("~"));
  if (level.stampCount) return ice ? "Gold stamp +150   ·   Blue ice slides" : "Gold stamp +150 on delivery";
  if (ice) return "Blue ice slides until the next stop";
  return compact ? "Tap or drag to move" : "Arrows / WASD move   ·   H hint   ·   Z undo   ·   Esc pause";
}

export function updateHud(view: {
  levelText: Phaser.GameObjects.Text;
  movesText: Phaser.GameObjects.Text;
  instructionText: Phaser.GameObjects.Text;
  inkTexts: Phaser.GameObjects.Text[];
  width: number;
  gameMode: GameMode;
  state: GameState;
  currentLevel: Level;
  levelIndex: number;
  preview?: boolean;
  moveCount: number;
  moveBudget: number;
  totalScore: number;
  sideLayout: boolean;
  path: Cell[];
  saveData: GameSave;
}) {
  const { width } = view;
  const inkCount = countCollectedInks(view.currentLevel, view.path);
  const budget =
    view.gameMode === "limited" ? `/${view.moveBudget}` : `  ·  Par ${view.currentLevel.targetMoves}`;
  const chapter = Math.floor(view.levelIndex / (view.preview ? PREVIEW_CHAPTER_SIZE : CHAPTER_SIZE));
  const count = view.preview ? PREVIEW_COUNT : LEVEL_COUNT;
  const mode =
    view.gameMode === "story"
      ? view.preview
        ? "Challenge"
        : chapters[chapter][0]
      : MODE_NAMES[view.gameMode];
  view.levelText.setText(
    width < 560 || view.sideLayout
      ? `${view.gameMode === "story" ? "CH. " + (chapter + 1) + " · " + mode : MODE_NAMES[view.gameMode]}  ·  ${view.levelIndex + 1}/${count}`
      : `${mode}  ·  DELIVERY ${view.levelIndex + 1} / ${count}  ·  ${view.currentLevel.name}`
  );
  const stamps = view.currentLevel.stampCount
    ? `   ·   ★ ${countStamps(view.currentLevel, view.path)}/1`
    : "";
  view.movesText.setText(
    `Tiles ${view.moveCount}${budget}   ·   Inks ${inkCount}/3   ·   Score ${view.totalScore.toLocaleString()}${stamps}`
  );
  view.movesText
    .setWordWrapWidth(width * 2)
    .setScale(Math.min(1, (view.sideLayout ? 310 : width - 16) / view.movesText.width));
  const visited = new Set(view.path.map(({ col, row }) => getTile(view.currentLevel, col, row)));
  for (let inkIndex = 0; inkIndex < view.currentLevel.inks.length; inkIndex += 1) {
    const ink = view.currentLevel.inks[inkIndex];
    const collected = visited.has(String(inkIndex + 1));
    const text = view.inkTexts[inkIndex];
    if (text) {
      text.setText(`${collected ? "✓" : inkIndex + 1} ${ink.name}`);
      text.setColor(collected ? "#245d47" : "#344239");
    }
  }
  const best = view.gameMode === "story" ? view.saveData.completedLevels[String(view.levelIndex)] : undefined;
  view.instructionText.setText(
    view.state === "complete" || view.state === "finished"
      ? best
        ? `Delivered!   ·   Best ${best.bestScore}   ·   ${"★".repeat(best.stars)}`
        : "Delivery complete!"
      : boardInstruction(view.currentLevel, width < 480 || view.sideLayout)
  );
}
