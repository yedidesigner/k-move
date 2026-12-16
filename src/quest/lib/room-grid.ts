import { ROOM_GRID_SIZE, type Placement } from "./engine";

export type Cell = { x: number; y: number };
export type Projection = {
  originX: number;
  originY: number;
  halfWidth: number;
  halfHeight: number;
};
export const stageGrid: Projection = {
  originX: 500,
  originY: 261,
  halfWidth: 340 / ROOM_GRID_SIZE,
  halfHeight: 170 / ROOM_GRID_SIZE,
};

export function gridPoint(x: number, y: number, grid = stageGrid): [number, number] {
  return [grid.originX + (x - y) * grid.halfWidth, grid.originY + (x + y) * grid.halfHeight];
}
export function floorCell(u: number, v: number, grid = stageGrid): Cell | null {
  const dx = (u - grid.originX) / grid.halfWidth;
  const dy = (v - grid.originY) / grid.halfHeight;
  const result = { x: Math.floor((dy + dx) / 2), y: Math.floor((dy - dx) / 2) };
  return inside(result) ? result : null;
}
function inside({ x, y }: Cell) {
  return [x, y].every((n) => Number.isInteger(n) && n >= 0 && n < ROOM_GRID_SIZE);
}

export function walkable(cell: Cell, items: readonly Placement[]) {
  return (
    inside(cell) &&
    !items.some(
      (p) =>
        (p.layer ?? 2) === 2 &&
        cell.x >= p.x &&
        cell.x < p.x + p.w &&
        cell.y >= p.y &&
        cell.y < p.y + p.h,
    )
  );
}

// Breadth-first search. No diagonal shortcuts through the corners of two pieces.
export function walkPath(from: Cell, to: Cell, items: readonly Placement[]): Cell[] | null {
  if (!walkable(from, items) || !walkable(to, items)) return null;
  const key = ({ x, y }: Cell) => y * ROOM_GRID_SIZE + x;
  const queue = [from];
  const parent = new Map<number, Cell | null>([[key(from), null]]);
  for (const cell of queue) {
    if (key(cell) === key(to)) {
      const route: Cell[] = [];
      for (
        let step: Cell | null = cell;
        step && key(step) !== key(from);
        step = parent.get(key(step)) ?? null
      ) {
        route.push(step);
      }
      return route.reverse();
    }
    const { x, y } = cell;
    for (const next of [
      { x: x - 1, y },
      { x: x + 1, y },
      { x, y: y - 1 },
      { x, y: y + 1 },
    ]) {
      if (walkable(next, items) && !parent.has(key(next))) {
        parent.set(key(next), cell);
        queue.push(next);
      }
    }
  }
  return null;
}
