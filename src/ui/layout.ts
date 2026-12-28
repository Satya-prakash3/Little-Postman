import { BOARD_SIZE } from "../core/levels.ts";
export function useSideLayout(width: number, height: number, title: boolean) {
  return !title && height < 555 && width >= 540;
}
export function boardLayout(width: number, height: number, side: boolean) {
  const compact = height < 620;
  const tiny = height < 400;
  const availableWidth = Math.max(140, width - 36);
  const availableHeight = Math.max(84, height - (tiny ? 200 : compact ? 230 : 250));
  let tileSize = Math.floor(Math.min(64, availableWidth / BOARD_SIZE, availableHeight / BOARD_SIZE));
  if (side) tileSize = Math.floor(Math.min(height - 28, width - 332, 490) / BOARD_SIZE);
  const boardPixels = tileSize * BOARD_SIZE;
  let boardLeft = Math.round((width - boardPixels) / 2);
  let boardTop = compact
    ? tiny
      ? 132
      : 164
    : Math.max(178, Math.min(Math.round((height - boardPixels - 100) / 2), height - boardPixels - 100));
  if (side) {
    boardTop = Math.round((height - boardPixels) / 2);
    boardLeft = Math.round((width - 330 - boardPixels) / 2);
  }
  return { tileSize, boardPixels, boardLeft, boardTop, compact, tiny };
}
