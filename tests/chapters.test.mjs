import test from "node:test";
import assert from "node:assert/strict";
import { chapters, CHAPTER_SIZE, progress, canPlay, StoryBoards, awards } from "../src/core/chapters.ts";
import {
  createDefaultSave,
  calculateLevelScore,
  recordStoryCompletion,
  parseSave
} from "../src/core/progression.ts";
import { LEVEL_COUNT, createLevels } from "../src/core/levels.ts";

test("book starts with delivery one and rejects invalid and locked numbers", () => {
  const save = createDefaultSave(42);
  assert.equal(chapters.length * CHAPTER_SIZE, LEVEL_COUNT);
  assert.ok(canPlay(save, 0));
  for (const i of [-1, 0.5, NaN, 1, 100]) assert.equal(canPlay(save, i), false);
  assert.deepEqual(progress(save), { done: 0, stars: 0, stamps: 0, count: 100 });
  assert.ok(awards(save).every((a) => !a[3]));
});
test("chapter completion, replay and reload preserve best stars, scores and stamps", () => {
  let save = createDefaultSave(42);
  const score = calculateLevelScore(14, 10, 20, 1);
  for (let i = 0; i < 10; i++) save = recordStoryCompletion(save, i, score, i === 6 ? 1 : 0);
  save = recordStoryCompletion(save, 6, calculateLevelScore(14, 14, 60), 0);
  save = parseSave(JSON.stringify(save));
  assert.deepEqual(progress(save, 0), { done: 10, stars: 30, stamps: 1, count: 10 });
  assert.equal(progress(save, 1).done, 0);
  assert.equal(save.completedLevels[6].bestScore, score.score);
  assert.ok(canPlay(save, 10));
  assert.ok(!canPlay(save, 11));
  assert.equal(awards(save).filter((a) => a[3]).length, 3);
});
test("browsing the album in any order preserves seeded delivery layouts", () => {
  const save = createDefaultSave(72);
  const book = new StoryBoards(save);
  const expected = createLevels(save.storySeed);
  for (const i of [90, 1, 45, 99, 0, 1]) assert.deepEqual(book.get(i), expected[i]);
  assert.throws(() => book.get(100), RangeError);
});

test("challenge deliveries have distinct legal solutions and attainable three stars", async () => {
  const { findCompleteRoutes, validateLevel } = await import("../src/core/solver.ts");
  const { countStamps } = await import("../src/core/movement.ts");
  const board = new StoryBoards(createDefaultSave(42), true);
  assert.equal(board.count, 12);
  assert.equal(board.chapterSize, 4);
  let stampDetours = 0;
  for (let i = 0; i < board.count; i++) {
    const level = board.get(i);
    assert.ok(validateLevel(level, level.guaranteedRoute).valid);
    const { solutions, explored } = findCompleteRoutes(level, 5000);
    assert.ok(explored < 60000 && solutions.length >= 2 && solutions.length < 5000);
    const shortest = Math.min(...solutions.map((route) => route.length - 1));
    assert.equal(calculateLevelScore(level.targetMoves, shortest, 20).stars, 3);
    if (level.stampCount) {
      const stampRoutes = solutions.filter((route) => countStamps(level, route) > 0);
      assert.ok(stampRoutes.length);
      const fastest = Math.min(...stampRoutes.map((route) => route.length - 1));
      assert.ok(fastest <= level.targetMoves);
      if (fastest > shortest) stampDetours++;
    }
    if (i < 4) assert.ok(shortest >= 8 && shortest <= 10);
    if (i >= 8) assert.ok(shortest >= 17 && shortest <= 19);
  }
  assert.equal(stampDetours, 4);
  assert.throws(() => board.get(12), RangeError);
});

test("one-way entrances work for steps and block slides approaching from the wrong side", async () => {
  const { validateMove } = await import("../src/core/movement.ts");
  const level = { map: [".....", ".S~>.", "....."] };
  const start = { col: 1, row: 1 };
  assert.deepEqual(validateMove(level, [start], { col: 2, row: 1 }).pathSegments, [
    { col: 2, row: 1 },
    { col: 3, row: 1 }
  ]);
  assert.equal(validateMove(level, [{ col: 4, row: 1 }], { col: 3, row: 1 }).error, "wrong-way");
  const blocked = { map: [".....", ".S~<.", "....."] };
  assert.deepEqual(validateMove(blocked, [start], { col: 2, row: 1 }).pathSegments, [{ col: 2, row: 1 }]);
});
