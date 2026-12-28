import { challengeBoards, PREVIEW_COUNT, PREVIEW_CHAPTER_SIZE } from "./challengeBoards.ts";
import { generateLevels, LEVEL_COUNT, type Level } from "./levels.ts";
import type { GameSave } from "./progression.ts";

export const CHAPTER_SIZE = 10;
export const chapters = [
  ["First Deliveries", "A morning round through the village.", "#35654f", "#b8d9d4", "✿"],
  ["Stamp Collector", "Find gold stamps on the roads less travelled.", "#9f452e", "#f2c696", "★"],
  ["Frozen Streets", "Follow the ice to the end of each slide.", "#38647c", "#c3deea", "❄"],
  ["Color Workshop", "Watch the ink dots for mixing instructions.", "#855674", "#e3c4ce", "✾"],
  ["Twisting Alleys", "Leave yourself a way out of the old town.", "#536437", "#d9dcab", "❧"],
  ["Secret Shortcuts", "Look for a shorter route to earn three stars.", "#396c70", "#aed9d9", "✦"],
  ["Slippery Routes", "Plan your landing before stepping onto ice.", "#475b85", "#b8cbe7", "❅"],
  ["Master Mixer", "Trace the route between your inks.", "#784463", "#dbbddb", "✤"],
  ["Expert Courier", "Deliver every last letter before dusk.", "#904b29", "#f2b094", "☀"],
  ["Grand Delivery", "One final round under the evening sky.", "#42496b", "#b7b9d5", "☾"]
] as const;

export function canPlay(save: GameSave, index: number, count = LEVEL_COUNT) {
  return Number.isInteger(index) && index >= 0 && index < count && index <= save.unlockedLevel;
}

export function progress(save: GameSave, chapter?: number, total = LEVEL_COUNT, chapterSize = CHAPTER_SIZE) {
  const start = chapter === undefined ? 0 : chapter * chapterSize;
  const count = chapter === undefined ? total : chapterSize;
  let done = 0,
    stars = 0,
    stamps = 0;
  for (let i = start; i < start + count; i++) {
    const record = save.completedLevels[i];
    if (record?.completed) {
      done++;
      stars += record.stars;
    }
    if (save.collectedStamps[i]) stamps++;
  }
  return { done, stars, stamps, count };
}

// Replays and album pages share the same deterministic sequence.
export class StoryBoards {
  private readonly source: Generator<Level>;
  private readonly boards: Level[] = [];
  readonly count: number;
  readonly chapterSize: number;
  readonly preview: boolean;
  constructor(save: GameSave, preview = false) {
    this.preview = preview;
    this.count = preview ? PREVIEW_COUNT : LEVEL_COUNT;
    this.chapterSize = preview ? PREVIEW_CHAPTER_SIZE : CHAPTER_SIZE;
    this.source = preview ? challengeBoards() : generateLevels(save.storySeed, save.legacyStoryCount);
  }
  get(index: number): Level {
    if (!Number.isInteger(index) || index < 0 || index >= this.count)
      throw new RangeError("Invalid delivery");
    while (this.boards.length <= index) this.boards.push(this.source.next().value);
    return this.boards[index];
  }
}

export function awards(save: GameSave) {
  const { done, stars, stamps } = progress(save);
  const has = (id: string) => save.achievements.includes(id);
  return [
    ["✉", "First post", "Make your first Story delivery", done >= 1],
    ["✦", "On the round", "Complete 10 Story deliveries", done >= 10 || has("ten-deliveries")],
    ["★", "Perfect delivery", "Earn three stars within 30 seconds", has("perfect-delivery")],
    ["❖", "Stamp collector", "Collect 10 different Story stamps", stamps >= 10],
    [
      "⚡",
      "Express post",
      "Make 5 deliveries in one Rush Post run",
      save.bestRushDeliveries >= 5 || has("rush-five")
    ],
    ["✸", "Star courier", "Collect 100 Story stars", stars >= 100],
    [
      "♛",
      "Grand delivery",
      "Complete all 100 Story deliveries",
      done === LEVEL_COUNT || has("story-finished")
    ]
  ] as const;
}
