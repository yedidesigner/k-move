import { DESIGN_SOURCES } from "@/data/design-sources";

// The instructor keeps the citation record. Readers and activities share this allowlist.
type Source = { title: string; url?: string };
export type Credit = { title: string; author?: string; url?: string };
const authors = new Map(DESIGN_SOURCES.map((s) => [s.title, s.author]));
const marker =
  /(?:^|[\s,·(（[–—:|])(?:PDF\s*(?:p{1,2}\.?\s*)?\d+|(?:pp?\.|pages?\s+)\s*\d+|(?:제\s*)?\d+(?:\s*[-–~,]\s*\d+)*\s*(?:쪽|페이지))/iu;
export function creditTitle(value?: string) {
  return (
    (value || "")
      .split(marker, 1)[0]
      ?.replace(/[\s(（[·:,|–—-]+$/u, "")
      .trim() || ""
  );
}
export function learningCredits(sources: readonly Source[]): Credit[] {
  const unique = new Map<string, Credit>();
  for (const source of sources) {
    const title = creditTitle(source.title);
    if (!title) continue;
    const credit: Credit = { title };
    const author = authors.get(title);
    if (author && !author.startsWith("제공")) credit.author = author;
    if (source.url) {
      try {
        const url = new URL(source.url);
        if (url.protocol === "https:" && !url.username && !url.password) {
          if (/\.pdf$/i.test(url.pathname) || /^#page=/i.test(url.hash)) url.hash = "";
          credit.url = url.href;
        }
      } catch {
        /* retain the name of an unlinked reference */
      }
    }
    unique.set(JSON.stringify([credit.title, credit.url]), credit);
  }
  return [...unique.values()];
}
