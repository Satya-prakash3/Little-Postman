import assert from "node:assert/strict";
import test from "node:test";
import { GridDragTracker, traceGridSegment } from "../src/input/dragControls.ts";
import { countCollectedInks, validateMove } from "../src/core/movement.ts";

const grid = { left: 0, top: 0, tileSize: 10, columns: 7, rows: 7 };
const pointAt = ({ col, row }) => ({
  x: (col + 0.5) * grid.tileSize,
  y: (row + 0.5) * grid.tileSize
});

const straightLevel = {
  seed: 1,
  name: "Straight delivery",
  map: ["#######", "#S123E#", "#######", "#######", "#######", "#######", "#######"],
  inks: [],
  targetMoves: 4,
  routeMoves: 4,
  decoys: 0,
  junctions: 0,
  inkBonus: 0
};
const startCell = { col: 1, row: 1 };

function dragPath(level, destination) {
  const tracker = new GridDragTracker();
  const path = [startCell];
  assert.equal(tracker.begin(4, pointAt(startCell), startCell, startCell), true);
  const active = tracker.move(4, pointAt(destination), grid, (cell) => {
    const result = validateMove(level, path, cell);
    if (!result.ok) return false;
    path.push(cell);
    return !result.delivered;
  });
  return { tracker, path, active };
}

test("drag enters every valid tile across multiple pointer updates", () => {
  const tracker = new GridDragTracker();
  const path = [startCell];
  assert.equal(tracker.begin(4, pointAt(startCell), startCell, startCell), true);
  for (const cell of [
    { col: 2, row: 1 },
    { col: 4, row: 1 }
  ]) {
    assert.equal(
      tracker.move(4, pointAt(cell), grid, (next) => {
        const result = validateMove(straightLevel, path, next);
        if (!result.ok) return false;
        path.push(next);
        return true;
      }),
      true
    );
  }
  assert.deepEqual(path, [startCell, { col: 2, row: 1 }, { col: 3, row: 1 }, { col: 4, row: 1 }]);
});

test("fast pointer movement visits intermediate inks and can deliver", () => {
  const { path, active } = dragPath(straightLevel, { col: 5, row: 1 });
  assert.equal(active, false);
  assert.deepEqual(path, [
    startCell,
    { col: 2, row: 1 },
    { col: 3, row: 1 },
    { col: 4, row: 1 },
    { col: 5, row: 1 }
  ]);
  assert.equal(path.length - 1, straightLevel.targetMoves);
  assert.equal(countCollectedInks(straightLevel, path), 3);
});

test("diagonal pointer travel is resolved into orthogonal cells, not a diagonal move", () => {
  const diagonalCells = traceGridSegment(pointAt(startCell), pointAt({ col: 2, row: 2 }), startCell, grid);
  assert.deepEqual(diagonalCells, [
    { col: 2, row: 1 },
    { col: 2, row: 2 }
  ]);
  assert.ok(
    diagonalCells.every((cell, index) => {
      const previous = index === 0 ? startCell : diagonalCells[index - 1];
      return Math.abs(cell.col - previous.col) + Math.abs(cell.row - previous.row) === 1;
    })
  );

  const level = {
    ...straightLevel,
    map: ["#######", "#S#...#", "##....#", "#######", "#######", "#######", "#######"]
  };
  const tracker = new GridDragTracker();
  const path = [startCell];
  tracker.begin(4, pointAt(startCell), startCell, startCell);
  const moved = tracker.move(4, pointAt({ col: 2, row: 2 }), grid, (cell) => {
    const result = validateMove(level, path, cell);
    if (!result.ok) return false;
    path.push(cell);
    return true;
  });
  assert.equal(moved, false);
  assert.deepEqual(path, [startCell]);
  assert.equal(tracker.isActive, false);
});

test("a failed tile visit does not alter the route or permit a revisit", () => {
  const tracker = new GridDragTracker();
  const path = [startCell];
  tracker.begin(4, pointAt(startCell), startCell, startCell);
  assert.equal(
    tracker.move(4, pointAt({ col: 2, row: 1 }), grid, (cell) => {
      const result = validateMove(straightLevel, path, cell);
      if (!result.ok) return false;
      path.push(cell);
      return true;
    }),
    true
  );

  assert.equal(
    tracker.move(4, pointAt(startCell), grid, (cell) => {
      const result = validateMove(straightLevel, path, cell);
      if (!result.ok) return false;
      path.push(cell);
      return true;
    }),
    false
  );
  assert.deepEqual(path, [startCell, { col: 2, row: 1 }]);
  assert.equal(tracker.isActive, false);
});

test("release, cancellation, outside-board movement and pointer ownership are safe", () => {
  const tracker = new GridDragTracker();
  const path = [startCell];
  assert.equal(tracker.begin(4, pointAt(startCell), startCell, startCell), true);
  assert.equal(tracker.begin(5, pointAt(startCell), startCell, startCell), false);
  assert.equal(
    tracker.move(5, pointAt({ col: 2, row: 1 }), grid, () => true),
    false
  );
  assert.equal(tracker.isActive, true);
  tracker.end(4);
  assert.equal(tracker.isActive, false);
  assert.equal(
    tracker.move(4, pointAt({ col: 2, row: 1 }), grid, () => true),
    false
  );

  assert.equal(tracker.begin(4, pointAt(startCell), startCell, startCell), true);
  const outsideCells = [];
  assert.equal(
    tracker.move(4, { x: -1, y: pointAt(startCell).y }, grid, (cell) => {
      outsideCells.push(cell);
      return true;
    }),
    false
  );
  assert.equal(tracker.isActive, false);
  assert.deepEqual(outsideCells, [{ col: 0, row: 1 }]);
  assert.deepEqual(path, [startCell]);

  assert.equal(tracker.begin(4, pointAt(startCell), startCell, startCell), true);
  tracker.cancel();
  assert.equal(tracker.isActive, false);
});

test("only a press on the courier starts dragging; discrete moves still validate", () => {
  const tracker = new GridDragTracker();
  assert.equal(tracker.begin(4, pointAt({ col: 2, row: 1 }), { col: 2, row: 1 }, startCell), false);
  assert.equal(validateMove(straightLevel, [startCell], { col: 2, row: 1 }).ok, true);
  assert.deepEqual(traceGridSegment(pointAt(startCell), pointAt({ col: 4, row: 1 }), startCell, grid), [
    { col: 2, row: 1 },
    { col: 3, row: 1 },
    { col: 4, row: 1 }
  ]);
});

test("drag continues through ice without replaying the landing cell", () => {
  for (const split of [true, false]) {
    const tracker = new GridDragTracker();
    const path = [startCell];
    const level = { map: ["######", "#S~1.#", "######"] };
    tracker.begin(1, pointAt(startCell), startCell, startCell);
    const enter = (cell) => {
      const move = validateMove(level, path, cell);
      if (!move.ok) return false;
      path.push(...move.pathSegments);
      return move.pathSegments.slice(1);
    };
    if (split) assert.ok(tracker.move(1, pointAt({ col: 2, row: 1 }), grid, enter));
    assert.ok(tracker.move(1, pointAt({ col: 4, row: 1 }), grid, enter));
    assert.deepEqual(
      path.map((c) => c.col),
      [1, 2, 3, 4]
    );
    assert.equal(tracker.isActive, true);
  }
});
