export const INK = 0x344239;
export const PAPER = 0xf4efe4;
export const GREEN = 0x35654f;

export type GameMode = "story" | "sprint" | "limited";
export type GameState = "title" | "playing" | "paused" | "complete" | "finished" | "timeout";

export const MODE_NAMES: Record<GameMode, string> = {
  story: "STORY MODE",
  sprint: "RUSH POST",
  limited: "INK-SAVER CHALLENGE"
};

export const RUSH_DURATION_MS = 180_000;
