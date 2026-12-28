import { boardInstruction, timerLabel } from "../src/ui/HUD.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { handleKey } from "../src/input/InputController.ts";
import { boardLayout, useSideLayout } from "../src/ui/layout.ts";
import { BOARD_SIZE } from "../src/core/levels.ts";

test("keyboard commands respect the active screen", () => {
  const events = [];
  const actions = {
    startRun: (mode) => events.push(mode),
    tryMove: (col, row) => events.push([col, row]),
    resume: () => events.push("resume"),
    undo: () => events.push("undo"),
    advance: () => events.push("advance")
  };
  const press = (state, key) =>
    handleKey(
      { key, preventDefault: () => events.push("prevent") },
      state,
      "limited",
      { col: 3, row: 2 },
      actions
    );
  press("title", "2");
  press("paused", "w");
  press("paused", "Escape");
  press("playing", "W");
  press("playing", "ArrowRight");
  press("playing", "Backspace");
  press("complete", "Enter");
  press("timeout", " ");
  assert.deepEqual(events, ["sprint", "resume", [3, 1], [4, 2], "prevent", "undo", "advance", "limited"]);
});
test("boards fit desktop and mobile viewports and reserve the landscape sidebar", () => {
  for (const [width, height, side] of [
    [1200, 800, false],
    [390, 844, false],
    [844, 390, true],
    [640, 360, true],
    [568, 320, true],
    [540, 320, true]
  ]) {
    assert.equal(useSideLayout(width, height, false), side);
    assert.equal(useSideLayout(width, height, true), false);
    const { boardLeft, boardTop, boardPixels, tileSize } = boardLayout(width, height, side);
    assert.equal(boardPixels, tileSize * BOARD_SIZE);
    if (side) assert.ok(tileSize >= 29);
    assert.ok(boardLeft >= 0 && boardTop >= 0 && tileSize > 0);
    assert.ok(boardLeft + boardPixels <= width - (side ? 330 : 0));
    assert.ok(boardTop + boardPixels <= height);
  }
});

test("stamp hints only mention ice on boards that include it", () => {
  assert.doesNotMatch(boardInstruction({ stampCount: 1, map: ["ST.E"] }, true), /ice/i);
  assert.match(boardInstruction({ stampCount: 1, map: ["ST~E"] }, true), /ice/i);
});

test("Rush Post shows the full opening countdown and zero only at timeout", () => {
  assert.equal(timerLabel("sprint", 179999), "TIME LEFT  03:00");
  assert.equal(timerLabel("sprint", 1), "TIME LEFT  00:01");
  assert.equal(timerLabel("sprint", 0), "TIME LEFT  00:00");
  assert.equal(timerLabel("story", 1999), "LEVEL TIME  00:01");
});
