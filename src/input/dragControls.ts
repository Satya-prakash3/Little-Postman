import type { Cell } from "../core/levels.ts";

export interface PointerPosition {
  x: number;
  y: number;
}

export interface DragGrid {
  left: number;
  top: number;
  tileSize: number;
  columns: number;
  rows: number;
}

function cellAt(position: PointerPosition, grid: DragGrid): Cell {
  return {
    col: Math.floor((position.x - grid.left) / grid.tileSize),
    row: Math.floor((position.y - grid.top) / grid.tileSize)
  };
}

function isInGrid(cell: Cell, grid: DragGrid): boolean {
  return cell.col >= 0 && cell.col < grid.columns && cell.row >= 0 && cell.row < grid.rows;
}

export function traceGridSegment(
  from: PointerPosition,
  to: PointerPosition,
  startCell: Cell,
  grid: DragGrid
): Cell[] {
  if (grid.tileSize <= 0) return [];

  const startX = (from.x - grid.left) / grid.tileSize;
  const startY = (from.y - grid.top) / grid.tileSize;
  const end = cellAt(to, grid);
  let col = startCell.col;
  let row = startCell.row;
  if (col === end.col && row === end.row) return [];

  const deltaX = (to.x - from.x) / grid.tileSize;
  const deltaY = (to.y - from.y) / grid.tileSize;
  if (deltaX === 0 && deltaY === 0) return [];
  const stepX = Math.sign(deltaX);
  const stepY = Math.sign(deltaY);
  const deltaTimeX = stepX === 0 ? Infinity : Math.abs(1 / deltaX);
  const deltaTimeY = stepY === 0 ? Infinity : Math.abs(1 / deltaY);
  let maxTimeX = stepX > 0 ? (col + 1 - startX) / deltaX : stepX < 0 ? (col - startX) / deltaX : Infinity;
  let maxTimeY = stepY > 0 ? (row + 1 - startY) / deltaY : stepY < 0 ? (row - startY) / deltaY : Infinity;

  const cells: Cell[] = [];
  const maxSteps = grid.columns + grid.rows + 1;
  while ((col !== end.col || row !== end.row) && cells.length < maxSteps) {
    if (Math.abs(maxTimeX - maxTimeY) < 1e-10) {
      col += stepX;
      cells.push({ col, row });
      if (cells.length >= maxSteps) break;
      row += stepY;
      cells.push({ col, row });
      maxTimeX += deltaTimeX;
      maxTimeY += deltaTimeY;
    } else if (maxTimeX < maxTimeY) {
      col += stepX;
      maxTimeX += deltaTimeX;
      cells.push({ col, row });
    } else {
      row += stepY;
      maxTimeY += deltaTimeY;
      cells.push({ col, row });
    }
  }
  return cells;
}

export class GridDragTracker {
  private pointerId: number | undefined;
  private lastPosition: PointerPosition | undefined;
  // The courier may slide ahead of the finger. Consume these cells without
  // submitting them a second time, even across separate pointer events.
  private slideTrail: Cell[] = [];
  private lastCell: Cell | undefined;

  get isActive(): boolean {
    return this.pointerId !== undefined;
  }

  begin(pointerId: number, position: PointerPosition, pressedCell: Cell, courierCell: Cell): boolean {
    if (this.isActive || pressedCell.col !== courierCell.col || pressedCell.row !== courierCell.row)
      return false;

    this.pointerId = pointerId;
    this.lastPosition = { ...position };
    this.lastCell = { ...courierCell };
    return true;
  }

  move(
    pointerId: number,
    position: PointerPosition,
    grid: DragGrid,
    enterCell: (cell: Cell) => boolean | Cell[]
  ): boolean {
    if (pointerId !== this.pointerId || !this.lastPosition || !this.lastCell) return false;

    for (const cell of traceGridSegment(this.lastPosition, position, this.lastCell, grid)) {
      if (!isInGrid(cell, grid)) {
        this.cancel();
        return false;
      }
      const expected = this.slideTrail.shift();
      if (expected) {
        if (cell.col !== expected.col || cell.row !== expected.row) {
          this.cancel();
          return false;
        }
        continue;
      }
      const result = enterCell(cell);
      if (!result) {
        this.cancel();
        return false;
      }
      if (Array.isArray(result)) this.slideTrail = result;
    }

    const targetCell = cellAt(position, grid);
    if (!isInGrid(targetCell, grid)) {
      this.cancel();
      return false;
    }

    this.lastPosition = { ...position };
    this.lastCell = targetCell;
    return true;
  }

  end(pointerId: number): void {
    if (pointerId === this.pointerId) this.cancel();
  }

  cancel(): void {
    this.slideTrail = [];
    this.pointerId = undefined;
    this.lastPosition = undefined;
    this.lastCell = undefined;
  }
}
