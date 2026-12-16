import { expect, it } from "vitest";
import { floorCell, gridPoint, stageGrid, walkPath, walkable } from "../quest/lib/room-grid";
import { createInitialAccountState, type Placement } from "../quest/lib/engine";
import { roomSprite, itemAssetSrc } from "../quest/lib/v2-assets";

it.each([stageGrid, { originX: 1020.79, originY: 560.52, halfWidth: 98.45, halfHeight: 49.225 }])(
  "round trips every tile with an interchangeable background at $originX",
  (grid) => {
    for (let x = 0; x < 8; x++)
      for (let y = 0; y < 8; y++) {
        expect(floorCell(...gridPoint(x + 0.5, y + 0.5, grid), grid)).toEqual({ x, y });
      }
    for (const [x, y] of [
      [-1, 3],
      [8, 4],
      [5, 8],
      [2, -2],
    ] as const) {
      expect(floorCell(...gridPoint(x + 0.1, y + 0.1, grid), grid)).toBeNull();
    }
  },
);
const wall: Placement = { id: "test", itemId: "bed-basic", x: 1, y: 0, w: 2, h: 3, layer: 2 };
const origin = { x: 0, y: 0 };
it("walks the shortest open route around a bed without corner cutting", () => {
  const route = walkPath(origin, { x: 3, y: 0 }, [wall])!;
  expect(route).toHaveLength(9);
  let prev = origin;
  for (const step of route) {
    expect(walkable(step, [wall])).toBe(true);
    expect(Math.abs(step.x - prev.x) + Math.abs(step.y - prev.y)).toBe(1);
    prev = step;
  }
  expect(prev).toEqual({ x: 3, y: 0 });
});
it("rejects unreachable, occupied, fractional and off-grid targets", () => {
  expect(walkPath(origin, { x: 3, y: 0 }, [wall, { ...wall, x: 0, y: 1 }])).toBeNull();
  for (const x of [-1, 1, 1.2, 8, NaN]) expect(walkPath(origin, { x, y: 0 }, [wall])).toBeNull();
  expect(walkPath(origin, { x: 1, y: 0 }, [{ ...wall, layer: 1 }])).toHaveLength(1);
  expect(walkPath(origin, origin, [])).toEqual([]);
});
it("swaps front and rear art by alias independently of saved account data", () => {
  const account = createInitialAccountState("qa");
  const before = JSON.stringify(account);
  const skin = { "bookshelf-5tier": { front: "/art/a.avif", rear: "/art/b.webp" } };
  for (const id of ["base_bookshelf", "second_bookshelf", "third_bookshelf", "bookshelf-5tier"]) {
    expect(itemAssetSrc(id, undefined, skin)).toBe("/art/a.avif");
    expect(roomSprite(id, 180, undefined, skin)).toEqual({
      ...roomSprite(id, 180),
      src: "/art/b.webp",
    });
  }
  expect(JSON.stringify(account)).toBe(before);
});
