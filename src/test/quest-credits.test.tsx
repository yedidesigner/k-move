import { expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { learningCredits } from "@/lib/learning-credits";
import { mergeGlossary, mergeGuides } from "@/lib/content-model";
import { GlossarySourceDetails } from "@/components/glossary/GlossaryDepthPanel";
import { GuideReferences } from "@/components/StudyMaterials";
import { ManagedTermExample } from "@/components/glossary/ManagedTermExample";
vi.mock("@/lib/published-content", () => ({ usePublishedContent: vi.fn() }));
vi.mock("@/components/lms", () => ({ PageTitle: vi.fn() }));
vi.mock("@/components/ServiceCaseStudies", () => ({}));
vi.mock("@/components/quest/LibraryMissionPanel", () => ({}));
const terms = mergeGlossary([]),
  guides = mergeGuides([], terms);
it("renders both student source footers without instructor locators for the whole library", () => {
  expect(terms.length + guides.length).toBe(410);
  for (const g of guides) {
    const html = renderToStaticMarkup(<GuideReferences guide={g} />);
    expect(html).not.toMatch(/제공 PDF|PDF\s*\d|\d\s*(?:쪽|페이지)|뷰어의|pdfPages/);
    if (g.references.length) expect(html).toContain("참고 자료");
  }
  for (const t of terms) {
    const html = renderToStaticMarkup(<GlossarySourceDetails termId={t.id} />);
    expect(html).not.toMatch(/제공 PDF|PDF\s*\d|\d\s*(?:쪽|페이지)|뷰어의|pdfPages/);
  }
});
it("keeps multiple books, deduplicates citations for the same work and retains private annotations", () => {
  const guide = guides.find((g) => g.id === "typography-reading")!;
  const frozen = JSON.stringify(guide.references);
  const html = renderToStaticMarkup(<GuideReferences guide={guide} />);
  expect(html.match(/Fundamentals of Creating a Great UI/g)).toHaveLength(1);
  expect(html).toContain("Laws of UX");
  expect(html).toContain("Jon Yablonski");
  expect(html).toContain("웹디자인 관련 용어");
  expect(html).not.toContain("좋은 디자인을 만드는 33가지 서체 이야기");
  expect(JSON.stringify(guide.references)).toEqual(frozen);
  expect(guide.sourceRefs[0]?.pdfPages.length).toBeGreaterThan(0);
});
it("uses name-only credits for edited records, never free-form citation notes or active script links", () => {
  const refs = [
    {
      title: "책 이름 · PDF 24, 28쪽",
      location: "PDF 32쪽",
      note: "비공개",
      url: "javascript:alert(1)",
    },
    { title: "문서 (p. 2)", url: "https://example.org/a.pdf#page=7" },
    { title: "책 이름, 18페이지" },
    { title: "PDF 5쪽" },
  ];
  expect(learningCredits(refs)).toEqual([
    { title: "책 이름" },
    { title: "문서", url: "https://example.org/a.pdf" },
  ]);
  const term = {
    ...terms[0]!,
    imageBasis: "편집 자료 159쪽",
    referenceUrl: "https://example.org/",
  };
  const html = renderToStaticMarkup(<ManagedTermExample term={term} />);
  expect(html).not.toContain("159쪽");
  expect(html).toContain("편집 자료");
});
