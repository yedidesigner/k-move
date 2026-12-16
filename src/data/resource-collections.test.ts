import { describe, expect, it } from "vitest";
import { getResourceCollection, LIFECYCLE_GUIDE_ID } from "@/data/resource-collections";
import { STUDY_GUIDES } from "@/data/study-materials";
import { mergeGuides } from "@/lib/content-model";
import maps from "@/data/maps/lifecycle.json";
describe("shared learning resource atlas", () => {
  it("registers one shared guide with the approved G/E stages", () => {
    const guide = STUDY_GUIDES.find(g => g.id === LIFECYCLE_GUIDE_ID);
    expect(guide).toBeDefined();
    expect(getResourceCollection(guide!)).toBe("vibe");
    expect(maps.basic.regions.length).toBe(9);
    expect(maps.detail.regions.length).toBe(10);
    expect(maps.detail.regions[2]!.details.length).toBe(3);
    expect(guide!.relatedTerms.some(t => t.english === "MCP")).toBe(true);
  });
  it("categorizes the existing learning resources without changing topic ids", () => {
    expect(getResourceCollection({ id: "ai-design-workflow", topic: "strategy" })).toBe("ai");
    expect(getResourceCollection({ id: "design-handoff", topic: "career" })).toBe("practice");
    expect(getResourceCollection({ id: "typography-spacing", topic: "visual" })).toBe("design");
    expect(getResourceCollection({ id: "user-research", topic: "research" })).toBe("ux");
    expect(mergeGuides([]).filter(g => g.id === LIFECYCLE_GUIDE_ID)).toHaveLength(1);
  });
});
