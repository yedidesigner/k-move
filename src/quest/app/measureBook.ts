// Each heading starts a new run of CSS columns. The browser breaks lines using
// the actual loaded fonts. Keep a text offset, never a viewport-specific page number.
export function measureColumns(flow: HTMLElement): number[] {
  const box = flow.getBoundingClientRect();
  if (!box.width || !box.height) return [0];
  const pitch = box.width + parseFloat(getComputedStyle(flow).columnGap);
  const count = Math.max(1, 1 + Math.round((flow.scrollWidth - box.width) / pitch));
  if (count === 1) return [0];
  const starts = [0];
  const walker = document.createTreeWalker(flow, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode(node) {
      if (node instanceof Element) {
        if (node.matches(".qr-plate, img, svg")) return NodeFilter.FILTER_ACCEPT;
        return NodeFilter.FILTER_SKIP;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  let position = 0;
  const range = document.createRange();
  const column = (x: number) => Math.floor((x - box.left + 1) / pitch);
  for (let node = walker.nextNode(); node && starts.length < count; node = walker.nextNode()) {
    if (node.parentElement?.closest(".qr-plate, svg, details:not([open]) > :not(summary)"))
      continue;
    const size = node instanceof Text ? node.length : 1;
    if (node instanceof Text) range.selectNodeContents(node);
    else range.selectNode(node);
    const rects = range.getClientRects();
    if (rects.length) {
      const end = column(rects[rects.length - 1]!.left);
      while (starts.length <= end && starts.length < count) {
        let lo = 0,
          hi = size;
        if (node instanceof Text && column(rects[0]!.left) < starts.length) {
          while (lo < hi) {
            const mid = (lo + hi) >>> 1;
            range.setStart(node, mid);
            range.setEnd(node, mid + 1);
            const rect = range.getClientRects()[0];
            if (!rect || column(rect.left) < starts.length) lo = mid + 1;
            else hi = mid;
          }
        }
        starts.push(Math.max(starts[starts.length - 1]! + 1, position + lo));
      }
    }
    position += size;
  }
  // Purely decorative overflow must not insert an empty sheet.
  return starts;
}
