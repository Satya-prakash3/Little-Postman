import test from "node:test";
import assert from "node:assert/strict";
import { createLevels } from "../src/core/levels.ts";
import {
  calculateLevelScore,
  parseSave,
  recordStoryCompletion,
  recordRushResult
} from "../src/core/progression.ts";
import { validateRoute, findCompletionRoute } from "../src/core/solver.ts";
import { countStamps, validateMove } from "../src/core/movement.ts";

const cell = (col) => ({ row: 0, col });
test("ice preserves every tile and cannot skip exit or budget checks", () => {
  const level = { map: ["S~~123~E"] };
  const start = [cell(0)];
  assert.equal(validateMove(level, start, cell(1), 2).error, "ink-limit");
  assert.equal(validateMove({ map: ["S~E"] }, start, cell(1)).error, "missing-inks");
  const slide = validateMove(level, start, cell(1), 3);
  assert.equal(slide.inkCollected, 1);
  assert.deepEqual(slide.pathSegments, [1, 2, 3].map(cell));
  assert.equal(findCompletionRoute(level, start, 100, 6), undefined);
  const route = findCompletionRoute(level, start, 100, 7);
  assert.ok(validateRoute(level, route));
  assert.equal(validateMove(level, route.slice(0, 6), cell(6)).delivered, true);
  assert.equal(findCompletionRoute(level, route.slice(0, 2)), undefined);
});

test("mixing allows either ingredient first and locks the third ink", () => {
  const level = { map: ["S312E"], requiresMixing: true };
  assert.equal(validateMove(level, [cell(0)], cell(1)).error, "mix-first");
  for (const row of ["S123E", "S213E"])
    assert.ok(validateRoute({ ...level, map: [row] }, [0, 1, 2, 3, 4].map(cell)));
});

test("legacy saves, stamp bonus, undo, replay and Rush totals", () => {
  const legacy = parseSave(JSON.stringify({ version: 1, storySeed: 88, unlockedLevel: 4 }));
  assert.equal(legacy.unlockedLevel, 4);
  assert.deepEqual(legacy.collectedStamps, {});
  const level = { map: ["ST"] };
  const path = [cell(0), cell(1)];
  assert.equal(countStamps(level, path), 1);
  assert.equal(countStamps(level, path.slice(0, 1)), 0);
  const score = calculateLevelScore(10, 9, 12, 1);
  assert.equal(score.score - calculateLevelScore(10, 9, 12).score, 150);
  const once = recordStoryCompletion(legacy, 4, score, 1);
  const twice = recordStoryCompletion(once, 4, score, 1);
  const rush = recordRushResult(recordRushResult(twice, 50, 1, 1), 50, 1);
  assert.equal(rush.rushStamps, 1);
  assert.deepEqual(rush.collectedStamps, { 4: 1 });
  assert.deepEqual(parseSave(JSON.stringify(rush)), rush);
});

test("all stamp detours can be delivered within budget across 100 levels", () => {
  const levels = createLevels(1);
  assert.ok(levels.some((l) => l.stampCount));
  assert.ok(levels.some((l) => l.requiresMixing));
  for (const l of levels) {
    assert.equal(l.map.join("").split("S").length, 2);
    assert.equal(countStamps(l, l.guaranteedRoute), 0);
    assert.ok(validateRoute(l, l.guaranteedRoute));
    if (l.stampCount)
      assert.ok(
        [l.verifiedRoute, l.alternateRoute].some(
          (r) => countStamps(l, r) === 1 && validateRoute(l, r) && r.length - 1 <= l.targetMoves + l.inkBonus
        )
      );
  }
});
