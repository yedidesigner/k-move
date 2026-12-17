import { getGlossaryDepth } from "@/data/glossary-depth";
import type { LibraryItem } from "./resource-library";

// Locations are view data. Progress, copies and points are always keyed by publication.
const cabinets = [
  { id: "A", name: "디자인과 포트폴리오", short: "디자인" },
  { id: "B", name: "UX·UI와 기술", short: "UX·UI" },
  { id: "C", name: "리서치와 실무", short: "리서치" },
] as const;
type Cabinet = (typeof cabinets)[number]["id"];
const sections = {
  design: [
    "A",
    ["시각 디자인 Ⅰ", "시각 디자인 Ⅱ", "시각 디자인 Ⅲ", "시각 디자인·브랜딩"],
    ["visual", "branding", "production"],
  ],
  career: ["A", ["협업·포트폴리오 Ⅰ", "협업·포트폴리오 Ⅱ"], []],
  foundations: ["B", ["UX·UI 개념"], []],
  interaction: [
    "B",
    ["UX 리서치·인터랙션", "인터랙션·정보 구조", "인터랙션·시스템"],
    ["research", "interaction", "systems"],
  ],
  accessibility: ["B", ["접근성"], []],
  technology: ["B", ["바이브 코딩·AI"], ["vibe_coding", "ai_core"]],
  research: ["C", ["사용자 리서치 Ⅰ", "사용자 리서치 Ⅱ", "사용자 리서치 Ⅲ"], []],
  strategy: ["C", ["제품 전략"], []],
  systems: ["C", ["디자인 시스템"], []],
  production: ["C", ["그래픽·인쇄 제작"], []],
  other: ["C", ["그 밖의 자료"], []],
} satisfies Record<string, [Cabinet, string[], string[]]>;
type Section = keyof typeof sections;
export type Shelf = { code: string; label: string; books: LibraryItem[] };
function topicOf(item: LibraryItem) {
  return item.kind === "guide"
    ? item.guide.topic
    : item.term.topic || getGlossaryDepth(item.term.id)?.topic || "";
}
function sectionOf(item: LibraryItem, topic: string): Section {
  switch (item.mission.categoryKey) {
    case "design_theory":
      return "design";
    case "ux_ui":
      return topic === "accessibility" || topic === "foundations" ? topic : "interaction";
    case "ai_core":
    case "vibe_coding":
      return "technology";
    case "practice_guide":
      if (
        topic === "career" ||
        topic === "research" ||
        topic === "strategy" ||
        topic === "systems" ||
        topic === "production"
      )
        return topic;
      return "other";
    default:
      return "other";
  }
}
export function binding(item: LibraryItem) {
  const section = sectionOf(item, topicOf(item));
  return section === "technology" ? item.mission.categoryKey : section;
}
const sortTitle = (item: LibraryItem) =>
  item.kind === "guide" ? item.guide.title : item.term.english;
const collator = new Intl.Collator("en");
export function arrangeShelves(items: Iterable<LibraryItem>) {
  const buckets = new Map<Section, { item: LibraryItem; rank: number }[]>();
  for (const item of items) {
    const topic = topicOf(item);
    const section = sectionOf(item, topic);
    const order: string[] = sections[section][2];
    const rank = order.indexOf(section === "technology" ? item.mission.categoryKey : topic);
    const entries = buckets.get(section) ?? [];
    entries.push({ item, rank: rank < 0 ? order.length : rank });
    buckets.set(section, entries);
  }
  return cabinets.map((cabinet) => {
    const shelves: Shelf[] = [];
    let total = 0;
    for (const section of Object.keys(sections) as Section[]) {
      const [id, labels] = sections[section];
      const entries = buckets.get(section) ?? [];
      if (id !== cabinet.id || !entries.length) continue;
      const books = entries
        .sort(
          (a, b) =>
            a.rank - b.rank ||
            (a.item.kind === b.item.kind
              ? collator.compare(sortTitle(a.item), sortTitle(b.item))
              : a.item.kind === "guide"
                ? -1
                : 1) ||
            a.item.key.localeCompare(b.item.key),
        )
        .map((e) => e.item);
      total += books.length;
      // Add tiers for future publications. Never discard the tail of a category.
      const count = Math.min(books.length, Math.max(labels.length, Math.ceil(books.length / 30)));
      const edge = (i: number) => Math.ceil((books.length * i) / count);
      for (let i = 0; i < count; i++) {
        shelves.push({
          code: id + String(shelves.length + 1).padStart(2, "0"),
          label: labels[i] ?? labels[labels.length - 1] + " · " + (i - labels.length + 2),
          books: books.slice(edge(i), edge(i + 1)),
        });
      }
    }
    return { ...cabinet, shelves, total };
  });
}
