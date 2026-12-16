import { describe, expect, it } from "vitest";
import { canEnterQuestDevelopment } from "../quest/lib/development-access";
import { defaultRoomPlacements, rotatePlacement, validateRoomLayout } from "../quest/lib/engine";
import { roomSprite } from "../quest/lib/v2-assets";

describe("Quest v2 development", () => {
  it("excludes real students and guests, permits the instructor and isolated demo", () => {
    expect(canEnterQuestDevelopment("enrolled", "student", null)).toBe(false);
    expect(canEnterQuestDevelopment("enrolled", "student", "mock")).toBe(false);
    expect(canEnterQuestDevelopment(undefined, "instructor", null)).toBe(false);
    expect(canEnterQuestDevelopment("owner", "instructor", null)).toBe(true);
    expect(canEnterQuestDevelopment("mock", "student", "mock")).toBe(true);
  });

  it("keeps all four orientations distinct and validates the rotated footprint", () => {
    let room = defaultRoomPlacements();
    const views = new Set<string>();
    for (const angle of [90, 180, 270, 0]) {
      const result = rotatePlacement(room, room[2]);
      expect(result.error).toBeUndefined();
      room = result.placements;
      expect(room[2]).toMatchObject({ rotation: angle, w: angle % 180 ? 1 : 2, h: angle % 180 ? 2 : 1 });
      expect(validateRoomLayout("my_room", room).ok).toBe(true);
      views.add(JSON.stringify(roomSprite(room[2].itemId, angle)));
    }
    expect(views.size).toBe(4);
  });

  it("rejects shelf turns, invalid angles and collisions without mutating the draft", () => {
    const room = defaultRoomPlacements();
    expect(rotatePlacement(room, room[0]).error).toBeTruthy();
    expect(validateRoomLayout("my_room", [{ ...room[0], rotation: 90 }]).ok).toBe(false);
    expect(validateRoomLayout("my_room", [room[0], { ...room[1], rotation: 45 }]).ok).toBe(false);
    room.push({ id: "block", itemId: "shop-nightstand", x: 0, y: 5, w: 1, h: 1 });
    const result = rotatePlacement(room, room[2]);
    expect(result.error).toBeTruthy();
    expect(result.placements).toBe(room);
  });
});
