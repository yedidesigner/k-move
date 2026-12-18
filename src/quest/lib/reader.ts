// Page numbers belong to the layout. Store a chapter ID so the same spot works on a phone.
export type PageSpec = { id: string; wide?: boolean };
export type ReadingPlace = {
  last: string;
  bookmark: string;
  lastOffset?: number;
  bookmarkOffset?: number;
};
export const firstPage = "opening";
export function paginate(pages: readonly PageSpec[], single: boolean) {
  const spreads: number[][] = [];
  for (const [i, p] of pages.entries()) {
    const prev = spreads.at(-1);
    if (single || p.wide || !prev || prev.length === 2 || pages[i - 1]?.wide) spreads.push([i]);
    else prev.push(i);
  }
  return spreads;
}
export function findSpread(pages: readonly PageSpec[], spreads: number[][], id: string) {
  const index = pages.findIndex((p) => p.id === id);
  return Math.max(
    0,
    spreads.findIndex((pair) => pair.includes(index)),
  );
}
function placeKey(sandbox: string, publication: string) {
  return "quest:reader:v1:" + JSON.stringify([sandbox, publication]);
}
function store(sandbox: string) {
  return sandbox.startsWith("tab:") ? sessionStorage : localStorage;
}
export function loadPlace(sandbox: string | undefined, publication: string): ReadingPlace {
  if (sandbox)
    try {
      const saved = JSON.parse(store(sandbox).getItem(placeKey(sandbox, publication)) ?? "null");
      const valid = (v: unknown) => typeof v === "string" && /^[a-z0-9-]{1,48}$/.test(v);
      return {
        ...readOffset(saved?.lastOffset, "lastOffset"),
        ...readOffset(saved?.bookmarkOffset, "bookmarkOffset"),
        last: valid(saved?.last) ? saved.last : firstPage,
        bookmark: valid(saved?.bookmark) ? saved.bookmark : "",
      };
    } catch {
      /* Unavailable storage is optional. */
    }
  return { last: firstPage, bookmark: "" };
}
export function savePlace(sandbox: string | undefined, publication: string, place: ReadingPlace) {
  if (!sandbox) return false;
  try {
    store(sandbox).setItem(placeKey(sandbox, publication), JSON.stringify(place));
    return true;
  } catch {
    return false;
  }
}

function readOffset(value: unknown, name: "lastOffset" | "bookmarkOffset") {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0
    ? { [name]: value }
    : {};
}

export type Columns = Record<string, number[]>;
export function printPages<T extends PageSpec>(chapters: readonly T[], columns: Columns) {
  return chapters.flatMap((chapter) =>
    (columns[chapter.id] ?? [0]).map((offset, column) => ({ ...chapter, offset, column })),
  );
}
export function locatePage(pages: ReturnType<typeof printPages>, chapter: string, offset = 0) {
  let result = 0;
  pages.forEach((p, i) => {
    if (p.id === chapter && p.offset <= offset) result = i;
  });
  return result;
}
