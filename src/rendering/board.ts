import Phaser from "phaser";
import { BOARD_SIZE, type Level, type Cell } from "../core/levels";
import { validateMove, getTile, oneWayArrows } from "../core/movement";
import { INK, PAPER } from "../config/constants";
const TILE = 0xfaf7ef;
const VISITED_TILE = 0xd8cebc;
const WALL = 0x799585;
const GREEN = 0x607a63;
const SLIPPERY = 0xaeddee; // Light blue-ish for ice/slippery
const STAMP = 0xd4af37; // Gold color for stamps

export function drawBoard(
  boardGraphics: Phaser.GameObjects.Graphics,
  level: Level,
  path: Cell[],
  boardLeft: number,
  boardTop: number,
  tileSize: number,
  hoveredCell?: Cell,
  hintCell?: Cell,
  budget?: number,
  drawPlayer = true
) {
  const boardPixels = BOARD_SIZE * tileSize;
  const visited = new Set(path.map(({ col, row }) => `${col},${row}`));
  boardGraphics.fillStyle(0xd8cebc, 0.8);
  boardGraphics.fillRoundedRect(boardLeft - 4, boardTop - 4, boardPixels + 8, boardPixels + 8, 5);

  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      const x = boardLeft + col * tileSize;
      const y = boardTop + row * tileSize;
      const tile = getTile(level, col, row);
      const key = `${col},${row}`;
      const isVisited = visited.has(key);
      const isHovered = hoveredCell?.col === col && hoveredCell.row === row;

      if (tile === "#") {
        const g = boardGraphics;
        const r = tileSize;
        g.fillStyle((row + col) % 2 ? WALL : 0x759080).fillRoundedRect(x + 0.6, y + 0.6, r - 1.2, r - 1.2, 4);
        if ((row * 7 + col * 11) % 5 < 2) {
          g.fillStyle(0x57786a, 0.65).fillEllipse(x + r * 0.45, y + r * 0.53, r * 0.18, r * 0.29);
          g.fillStyle(0xa6bba1, 0.9).fillEllipse(x + r * 0.6, y + r * 0.44, r * 0.14, r * 0.21);
        }
        continue;
      }

      // Compute hover state once for this tile
      const current = path[path.length - 1];
      const isNeighbor =
        current !== undefined && Math.abs(current.col - col) + Math.abs(current.row - row) === 1;
      const canMoveHere = isNeighbor && !isVisited && validateMove(level, path, { col, row }, budget).ok;

      const g = boardGraphics;
      const size = tileSize;
      g.fillStyle(
        isVisited ? VISITED_TILE : tile === "~" ? SLIPPERY : isHovered && canMoveHere ? 0xdce7d7 : TILE
      );
      g.fillRoundedRect(x + 1, y + 1, size - 2, size - 2, 4);
      if (tile === "~" && !isVisited) {
        g.lineStyle(2, 0x4384a3);
        for (const k of [0.35, 0.55])
          g.lineBetween(x + k * size, y + size * 0.7, x + (k + 0.2) * size, y + size * 0.3);
      }
      if (canMoveHere) {
        g.lineStyle(2, GREEN, 0.85);
        g.strokeRoundedRect(x + 2, y + 2, size - 4, size - 4, 4);
      }
      if (hintCell?.col === col && hintCell.row === row) {
        boardGraphics.lineStyle(3, 0x74884f, 1);
        boardGraphics.strokeRoundedRect(x + 5, y + 5, tileSize - 10, tileSize - 10, 5);
      } else if (isHovered && canMoveHere) {
        boardGraphics.lineStyle(2, GREEN, 0.9);
        boardGraphics.strokeRoundedRect(x + 5, y + 5, tileSize - 10, tileSize - 10, 5);
      }
    }
  }

  if (path.length > 1) {
    boardGraphics.lineStyle(Math.max(2, tileSize * 0.12), 0x416958, 0.58);
    boardGraphics.beginPath();
    path.forEach((cell, index) => {
      const centerX = boardLeft + cell.col * tileSize + tileSize / 2;
      const centerY = boardTop + cell.row * tileSize + tileSize / 2;
      if (index === 0) boardGraphics.moveTo(centerX, centerY);
      else boardGraphics.lineTo(centerX, centerY);
    });
    boardGraphics.strokePath();
  }

  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      const tile = getTile(level, col, row);
      const key = `${col},${row}`;
      const centerX = boardLeft + col * tileSize + tileSize / 2;
      const centerY = boardTop + row * tileSize + tileSize / 2;

      if (oneWayArrows[tile] && !visited.has(key)) {
        const dx = tile === ">" ? 1 : tile === "<" ? -1 : 0;
        const dy = tile === "v" ? 1 : tile === "^" ? -1 : 0;
        const length = tileSize * 0.22;
        const tipX = centerX + dx * length;
        const tipY = centerY + dy * length;
        boardGraphics.lineStyle(Math.max(2, tileSize * 0.055), 0x784463);
        boardGraphics.lineBetween(centerX - dx * length, centerY - dy * length, tipX, tipY);
        for (const side of [-1, 1]) {
          boardGraphics.lineBetween(
            tipX,
            tipY,
            centerX - dy * length * side * 0.52,
            centerY + dx * length * side * 0.52
          );
        }
      } else if ("123".includes(tile)) {
        const ink = level.inks[Number(tile) - 1];
        const inkColor = ink?.color ?? GREEN;
        const collected = visited.has(key);
        const r = tileSize * 0.31;
        const g = boardGraphics;
        g.fillStyle(collected ? 0xb2ad9e : inkColor);
        g.fillRoundedRect(centerX - r, centerY - r, 2 * r, 2 * r, r * 0.35);
        g.lineStyle(1, INK, 0.5);
        g.strokeRoundedRect(centerX - r, centerY - r, 2 * r, 2 * r, r * 0.35);
        g.fillStyle(0xffffff);
        for (let i = 0; i < Number(tile); i++) {
          const offset = i - (Number(tile) - 1) / 2;
          g.fillCircle(centerX + offset * r * 0.51, centerY, r * 0.19);
        }
      } else if (tile === "E") {
        boardGraphics.fillStyle(0xc47659, 1);
        boardGraphics.fillRoundedRect(
          centerX - tileSize * 0.25,
          centerY - tileSize * 0.2,
          tileSize * 0.5,
          tileSize * 0.46,
          4
        );
        boardGraphics.fillStyle(0xc47659, 1);
        boardGraphics.fillTriangle(
          centerX - tileSize * 0.32,
          centerY - tileSize * 0.15,
          centerX,
          centerY - tileSize * 0.4,
          centerX + tileSize * 0.32,
          centerY - tileSize * 0.15
        );
        boardGraphics.fillStyle(0xfff8ec, 1);
        boardGraphics.fillRect(
          centerX - tileSize * 0.055,
          centerY + tileSize * 0.02,
          tileSize * 0.11,
          tileSize * 0.24
        );
      } else if (tile === "T" && !visited.has(key)) {
        // Render collectible stamp
        boardGraphics.fillStyle(STAMP, 1);
        boardGraphics.fillRoundedRect(
          centerX - tileSize * 0.3,
          centerY - tileSize * 0.3,
          tileSize * 0.6,
          tileSize * 0.6,
          Math.max(2, tileSize * 0.08)
        );
        boardGraphics.fillStyle(0x344239, 1);
        const points = Array.from({ length: 10 }, (_, i) => {
          const a = (Math.PI * i) / 5 - Math.PI / 2;
          const r = tileSize * (i % 2 ? 0.11 : 0.24);
          return new Phaser.Math.Vector2(centerX + r * Math.cos(a), centerY + r * Math.sin(a));
        });
        boardGraphics.fillPoints(points, true);
      }
    }
  }

  const courier = path[path.length - 1];
  if (courier && drawPlayer) {
    const centerX = boardLeft + courier.col * tileSize + tileSize / 2;
    const centerY = boardTop + courier.row * tileSize + tileSize / 2;
    drawCourier(boardGraphics, centerX, centerY, tileSize);
  }
}

export function drawCourier(g: Phaser.GameObjects.Graphics, x: number, y: number, size: number) {
  const r = size / 2;
  g.fillStyle(0x243d36, 0.18).fillEllipse(x, y + 0.68 * r, 1.5 * r, 0.36 * r);
  g.fillStyle(INK).fillRoundedRect(x - 0.49 * r, y, 0.98 * r, 0.7 * r, 0.2 * r);
  g.fillStyle(0xffd3a1).fillCircle(x, y - 0.18 * r, 0.52 * r);
  g.fillStyle(INK);
  for (const dx of [-0.19, 0.19]) g.fillCircle(x + dx * r, y - 0.15 * r, r * 0.065);
  g.fillStyle(0xb64830).fillRoundedRect(x - 0.59 * r, y - 0.86 * r, 1.18 * r, 0.51 * r, r * 0.19);
  g.fillStyle(INK).fillRoundedRect(x - 0.63 * r, y - 0.49 * r, 1.32 * r, 0.16 * r, 0.07 * r);
  g.fillStyle(0xffdc7a).fillCircle(x, y - 0.66 * r, 0.09 * r);
  g.fillStyle(PAPER).fillRect(x - 0.34 * r, y + 0.32 * r, 0.68 * r, 0.36 * r);
  g.lineStyle(1, 0xb64830);
  for (const dx of [-0.34, 0.34]) g.lineBetween(x + dx * r, y + 0.32 * r, x, y + 0.53 * r);
}

export function drawPostcard(g: Phaser.GameObjects.Graphics, cx: number, y: number, w: number) {
  const u = w / 300;
  g.save();
  g.translateCanvas(cx - w / 2, y);
  g.scaleCanvas(u, u);
  g.fillStyle(0xc3b59e).fillRoundedRect(-4, -2, 308, 120, 10);
  g.fillStyle(0xfffdf5).fillRoundedRect(-5, -5, 310, 120, 10);
  g.fillStyle(0xc3e0de).fillRect(0, 0, 300, 110);
  g.fillStyle(0xffdb88).fillCircle(228, 31, 21);
  for (const x of [22, 164]) {
    g.fillStyle(0xfffcf0)
      .fillRoundedRect(x, 29, 46, 10, 5)
      .fillCircle(x + 18, 27, 9);
  }
  g.fillStyle(0x8ead91).fillTriangle(0, 80, 95, 32, 256, 80).fillTriangle(135, 80, 270, 45, 300, 80);
  g.fillStyle(0x7b9c72).fillRect(0, 73, 300, 37);
  g.fillStyle(0xeed4a4).fillTriangle(141, 110, 221, 72, 202, 110);
  for (const x of [15, 43, 73, 270, 287]) {
    const top = x % 3 === 0 ? 29 : 45;
    g.fillStyle(0x385d50).fillTriangle(x - 12, 81, x, top, x + 12, 81);
    g.fillStyle(0x547a61).fillTriangle(x - 12, 67, x, top - 10, x + 12, 67);
  }
  g.fillStyle(0xffecd2).fillRect(200, 50, 46, 33);
  g.fillStyle(0xb45134).fillTriangle(193, 51, 223, 27, 253, 51);
  g.fillStyle(0x365849).fillRect(216, 62, 14, 21);
  g.fillStyle(0xe0a245).fillCircle(223, 55, 4);
  drawCourier(g, 132, 64, 90);
  g.restore();
}
