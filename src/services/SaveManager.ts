import { loadSave, createDefaultSave, saveGame, type GameSave } from "../core/progression.ts";
export const challengePreview = new URLSearchParams(window.location.search).get("campaign") === "challenge";
const saveKey = challengePreview ? "ink-errand-challenge-preview-v1" : undefined;

export function readProgress(): GameSave {
  const fallbackSeed = Math.floor(Math.random() * 0x100000000);
  try {
    return loadSave(window.localStorage, fallbackSeed, saveKey);
  } catch (error) {
    console.warn("Little Postman could not access saved progress.", error);
    return createDefaultSave(fallbackSeed);
  }
}
export function persistSave(save: GameSave): void {
  try {
    if (!saveGame(window.localStorage, save, saveKey)) {
      console.warn("Little Postman progress could not be saved in this browser.");
    }
  } catch (error) {
    console.warn("Little Postman progress could not be saved in this browser.", error);
  }
}
