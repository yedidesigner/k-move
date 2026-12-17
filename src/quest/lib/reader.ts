// Page numbers belong to the layout. Store a chapter ID so the same spot works on a phone.
export type PageSpec = { id: string; wide?: boolean };
export type ReadingPlace = { last: string; bookmark: string };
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
