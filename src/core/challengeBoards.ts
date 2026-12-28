import type { Level } from "./levels.ts";
import { findCompleteRoutes, shortestMoves } from "./solver.ts";

export const PREVIEW_CHAPTER_SIZE = 4;
const layouts = [
  ["The Fork", false, ["#.12.S#", "#..#3.#", "#E#####", "#######", "#######", "#######", "#######"]],
  ["Garden Gate", false, ["#######", "#######", "#.#####", "S.#####", "...####", "##3.2##", "##E.1##"]],
  ["The Long Way", false, ["##...##", "#..#2##", "#E.#.1#", "##.#.3.", "#####S#", "#######", "#######"]],
  ["The Last Crossing", false, ["#######", "#######", "##.3.##", "#....##", "#E.#2##", "#.##1.#", "###S.##"]],
  ["Frozen Shortcut", false, ["###.#.#", "#..2...", "....#.#", ".~###S#", ".T#####", "1.#####", "3E#####"]],
  ["Mixing Lane", true, ["#####.#", "####.E#", "###....", "#.##.~#", "2..3..#", "..##.##", "T1..S.#"]],
  ["Ice Junction", true, ["######.", "#####2.", "####...", "#####1.", "###.~.3", "###S...", "##.E..."]],
  ["The Stamp Trail", true, ["...E.##", "..#.###", "3.#####", ".#.####", "....T##", ".~2S.##", "#...1.#"]],
  ["The Narrow Escape", true, ["#######", "##.####", ".3.~###", "#....#.", ".E.....", "TS.#.#.", "..1..2."]],
  ["One-Way Alley", true, [".....E.", "...#.##", ".######", "3.#.###", ".#TS~##", "....1.#", "2..<.##"]],
  ["The False Turn", true, ["1.#####", "2.T####", "..~.###", ".<.S.##", ".E..3##", "......#", ".#.#.##"]],
  ["The Final Post", true, [".#...S.", "....v.#", ".~##.##", "12T###.", "#..##.E", ".3...#.", "#......"]]
] as const;
export const PREVIEW_COUNT = layouts.length;

export function* challengeBoards(): Generator<Level> {
  for (const [index, [name, requiresMixing, layout]] of layouts.entries()) {
    const map = [...layout];
    const stampPositions = map.flatMap((row, y) =>
      [...row].flatMap((tile, x) => (tile === "T" ? [{ col: x, row: y }] : []))
    );
    const level: Level = {
      seed: index,
      name,
      map,
      requiresMixing,
      mixedInk: requiresMixing ? "Purple" : "",
      guaranteedRoute: [],
      verifiedRoute: [],
      alternateRoute: [],
      inks: [
        { name: "Rose", color: 0xc4474e },
        { name: "Blue", color: 0x286db0 },
        { name: "Gold", color: 0xe2a813 }
      ],
      targetMoves: 0,
      routeMoves: 0,
      decoys: 0,
      junctions: 0,
      inkBonus: 0,
      stampCount: stampPositions.length,
      stampPositions
    };
    const { solutions } = findCompleteRoutes(level, 2);
    if (solutions.length !== 2) throw Error(`Challenge board has fewer than two solutions: ${name}`);
    [level.guaranteedRoute, level.alternateRoute] = solutions;
    level.verifiedRoute = level.guaranteedRoute;
    level.routeMoves = level.guaranteedRoute.length - 1;
    level.targetMoves = shortestMoves(level) + 4;
    yield level;
  }
}
