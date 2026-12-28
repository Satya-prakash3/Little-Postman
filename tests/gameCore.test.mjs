import assert from "node:assert/strict";
import test from "node:test";
import { createLevels, generateLevels, LEVEL_COUNT } from "../src/core/levels.ts";
import {
  calculateLevelScore,
  createDefaultSave,
  loadSave,
  parseSave,
  recordRushResult,
  recordStoryCompletion,
  saveGame
} from "../src/core/progression.ts";
import { findCompleteRoutes, findCompletionRoute, validateLevel, validateRoute } from "../src/core/solver.ts";
import { countCollectedInks, validateMove } from "../src/core/movement.ts";

const sampleLevel = {
  seed: 1,
  name: "Test delivery",
  map: ["#####", "#S1.#", "#23E#", "#####", "#####"],
  guaranteedRoute: [
    { col: 1, row: 1 },
    { col: 1, row: 2 },
    { col: 2, row: 2 },
    { col: 2, row: 1 },
    { col: 3, row: 1 },
    { col: 3, row: 2 }
  ],
  verifiedRoute: [],
  alternateRoute: [],
  inks: [
    { name: "Rose", color: 0xc47683 },
    { name: "Ocean", color: 0x52859a },
    { name: "Mint", color: 0x579b7a }
  ],
  targetMoves: 4,
  routeMoves: 5,
  decoys: 0,
  junctions: 0,
  inkBonus: 2
};

test("seeded runs are reproducible and provide 100 validated levels", () => {
  const first = createLevels(4291);
  const second = createLevels(4291);
  assert.equal(first.length, LEVEL_COUNT);
  assert.deepEqual(
    first.map(({ map, inks }) => [map, inks]),
    second.map(({ map, inks }) => [map, inks])
  );
  for (const level of first) {
    const validation = validateLevel(level, level.guaranteedRoute);
    assert.equal(validation.valid, true);
    assert.ok(validation.solution);
    assert.ok(validation.alternativeSolution);
    assert.ok(validation.choices > 0);
    assert.equal(validateRoute(level, level.guaranteedRoute), true);
    assert.equal(validateRoute(level, level.alternateRoute), true);
  }
  assert.ok(
    first.filter((level) => level.alternateRoute.length !== level.guaranteedRoute.length).length >= 50
  );
});

test("level par and limited ink difficulty progress toward level 100", () => {
  const levels = createLevels(1979);
  assert.ok(levels[99].targetMoves > levels[0].targetMoves);
  assert.ok(levels[99].inkBonus < levels[0].inkBonus);
  for (const [index, level] of levels.entries()) {
    const shortest = level.targetMoves - 4;
    const start = level.guaranteedRoute.slice(0, 1);
    assert.ok(shortest >= Math.max(6, level.routeMoves - 4) && shortest <= level.routeMoves);
    assert.equal(level.targetMoves + level.inkBonus - shortest, 10 - 2 * Math.floor(index / 25));
    assert.ok(level.routeMoves <= level.targetMoves + level.inkBonus);
    const route = findCompletionRoute(level, start, 60000, shortest);
    assert.ok(route && validateRoute(level, route));
    assert.equal(route.length - 1, shortest);
    assert.equal(calculateLevelScore(level.targetMoves, shortest, 25).stars, 3);
    assert.equal(findCompletionRoute(level, start, 60000, shortest - 1), undefined);
  }
  assert.ok(
    levels.slice(70).reduce((sum, level) => sum + level.junctions, 0) >
      levels.slice(0, 10).reduce((sum, level) => sum + level.junctions, 0)
  );
});

test("movement requires a valid, unvisited neighbor and all inks before exit", () => {
  const start = [{ col: 1, row: 1 }];
  const firstInk = sampleLevel.guaranteedRoute.slice(0, 2);
  assert.equal(countCollectedInks(sampleLevel, firstInk), 1);
  assert.equal(countCollectedInks(sampleLevel, start), 0);
  assert.equal(validateMove(sampleLevel, start, { col: 3, row: 1 }).error, "not-adjacent");
  assert.equal(validateMove(sampleLevel, start, { col: 0, row: 1 }).error, "blocked");
  assert.equal(validateMove(sampleLevel, start, { col: 1, row: 2 }).inkCollected, 2);
  assert.equal(
    validateMove(sampleLevel, [...start, { col: 1, row: 2 }, { col: 2, row: 2 }], { col: 3, row: 2 }).error,
    "missing-inks"
  );
  const routePrefix = sampleLevel.guaranteedRoute.slice(0, 5);
  assert.equal(validateMove(sampleLevel, routePrefix, { col: 2, row: 1 }).error, "visited");
  assert.equal(validateMove(sampleLevel, routePrefix, { col: 3, row: 2 }).delivered, true);
  assert.equal(validateMove(sampleLevel, start, { col: 1, row: 2 }, 0).error, "ink-limit");
});

test("no-revisit solver finds complete routes and respects collectible gates", () => {
  const result = findCompleteRoutes(sampleLevel, 2);
  assert.equal(result.solutions.length, 1);
  assert.equal(validateRoute(sampleLevel, result.solutions[0]), true);
  assert.equal(
    validateRoute(sampleLevel, [...sampleLevel.guaranteedRoute, sampleLevel.guaranteedRoute[1]]),
    false
  );
  assert.deepEqual(
    findCompletionRoute(sampleLevel, sampleLevel.guaranteedRoute.slice(0, 3)),
    sampleLevel.guaranteedRoute
  );
  assert.equal(
    findCompletionRoute(sampleLevel, [sampleLevel.guaranteedRoute[0], sampleLevel.guaranteedRoute[0]]),
    undefined
  );
});

test("scoring awards fair stars, par efficiency, time bonuses and perfect rewards", () => {
  const perfect = calculateLevelScore(12, 8, 10);
  assert.equal(perfect.stars, 3);
  assert.equal(perfect.perfect, true);
  assert.ok(perfect.score > calculateLevelScore(12, 14, 60).score);
  assert.equal(calculateLevelScore(12, 20, 200).score, 500);
  const generated = createLevels(812).at(0);
  assert.equal(calculateLevelScore(generated.targetMoves, generated.targetMoves - 4, 15).stars, 3);
});

test("save data safely defaults invalid data and persists story, rush, audio and achievements", () => {
  const initial = createDefaultSave(77);
  assert.equal(parseSave("{broken", 77).storySeed, 77);
  assert.equal(parseSave(JSON.stringify({ version: 99 }), 77).storySeed, 77);
  assert.equal(parseSave(JSON.stringify({ version: 1, storySeed: 77 }), 77).musicMuted, false);
  const legacyAudioSave = parseSave(
    JSON.stringify({
      version: 1,
      storySeed: 77,
      muted: true
    }),
    77
  );
  assert.equal(legacyAudioSave.sfxMuted, true);
  assert.equal(legacyAudioSave.muted, true);
  assert.equal(legacyAudioSave.musicMuted, false);
  assert.equal(legacyAudioSave.musicVolume, 0.5);
  assert.equal(legacyAudioSave.sfxVolume, 0.5);
  const completion = recordStoryCompletion(initial, 0, calculateLevelScore(12, 8, 8));
  assert.equal(completion.unlockedLevel, 1);
  assert.equal(completion.completedLevels["0"].stars, 3);
  assert.ok(completion.achievements.includes("perfect-delivery"));
  const replay = recordStoryCompletion(completion, 0, calculateLevelScore(12, 12, 120));
  assert.equal(replay.completedLevels["0"].bestScore, completion.completedLevels["0"].bestScore);
  assert.equal(replay.completedLevels["0"].stars, 3);
  const rush = recordRushResult(completion, 2500, 5);
  assert.equal(rush.bestRushScore, 2500);
  assert.equal(rush.bestRushDeliveries, 5);
  assert.ok(rush.achievements.includes("rush-five"));
  const lowerRush = recordRushResult(rush, 100, 2);
  assert.equal(lowerRush.bestRushScore, 2500);
  assert.equal(lowerRush.bestRushDeliveries, 5);

  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value)
  };
  assert.equal(
    saveGame(storage, {
      ...rush,
      muted: true,
      sfxMuted: true,
      musicMuted: false,
      musicVolume: 0.23,
      sfxVolume: 0.81
    }),
    true
  );
  const restored = loadSave(storage);
  assert.equal(restored.storySeed, 77);
  assert.equal(restored.muted, true);
  assert.equal(restored.sfxMuted, true);
  assert.equal(restored.musicMuted, false);
  assert.equal(restored.musicVolume, 0.23);
  assert.equal(restored.sfxVolume, 0.81);
  assert.equal(restored.bestRushScore, 2500);
  assert.equal(restored.completedLevels["0"].completed, true);
  assert.equal(
    saveGame(
      {
        setItem: () => {
          throw new Error("storage full");
        }
      },
      rush
    ),
    false
  );
  assert.equal(
    loadSave(
      {
        getItem: () => {
          throw new Error("storage blocked");
        }
      },
      77
    ).storySeed,
    77
  );
  const sanitized = parseSave(
    JSON.stringify({
      version: 1,
      storySeed: -4,
      unlockedLevel: 900,
      bestRushScore: -10,
      bestRushDeliveries: 500,
      achievements: [null, "rush-five"],
      muted: "yes",
      musicVolume: 4,
      sfxVolume: -2
    }),
    77
  );
  assert.equal(sanitized.storySeed, 77);
  assert.equal(sanitized.unlockedLevel, 100);
  assert.equal(sanitized.bestRushScore, 0);
  assert.equal(sanitized.bestRushDeliveries, 100);
  assert.deepEqual(sanitized.achievements, ["rush-five"]);
  assert.equal(sanitized.muted, false);
  assert.equal(sanitized.sfxMuted, false);
  assert.equal(sanitized.musicVolume, 1);
  assert.equal(sanitized.sfxVolume, 0);
});

test("old saves preserve the current board and keep their migration boundary after progress", () => {
  const saved = parseSave(JSON.stringify({ version: 1, storySeed: 42, unlockedLevel: 5 }));
  assert.equal(saved.legacyStoryCount, 6);
  const boards = [...generateLevels(saved.storySeed, saved.legacyStoryCount)];
  assert.deepEqual(boards[5].map, [
    "##12.##",
    "#S.~..#",
    "#####3#",
    "#####.E",
    "#######",
    "#######",
    "#######"
  ]);
  const next = recordStoryCompletion(saved, 5, calculateLevelScore(13, 9, 10));
  assert.equal(parseSave(JSON.stringify(next)).legacyStoryCount, 6);
  assert.equal(createDefaultSave(42).legacyStoryCount, 0);
});
