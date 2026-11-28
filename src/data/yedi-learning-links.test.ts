import { describe, expect, it } from "vitest";
import { aiStudioTutorialUrl, YEDI_DESIGN_LINKS } from "./yedi-learning-links";

describe("Design by YEDI learning links", () => {
  it("uses the existing interactive tutorial in regular and preview modes", () => {
    expect(aiStudioTutorialUrl()).toBe("/tutorials/google-ai-studio-v5.html?tools=7");
    expect(aiStudioTutorialUrl(true)).toBe("/tutorials/google-ai-studio-v5.html?tools=7&preview=1");
  });
  it("links only the two approved personal design sites", () => {
    expect(YEDI_DESIGN_LINKS.map(({ url }) => url)).toEqual([
      "https://ai-atlas-yedi3.vercel.app/",
      "https://yeji-design-archive.vercel.app/",
    ]);
  });
});
