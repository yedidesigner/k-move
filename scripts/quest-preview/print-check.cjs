// Injected by Playwright in the QA browser, never bundled into Quest.
window.checkPrint = (root, id, wide, empty) => {
  const list = Array.from(root.querySelectorAll(".qr-toc [data-jump]"));
  for (const flow of root.querySelectorAll(".qr-stage .qr-content")) {
    const key = flow.dataset.leaf,
      f = flow.getBoundingClientRect();
    const pitch = f.width + parseFloat(getComputedStyle(flow).columnGap);
    const seen = new Set();
    const check = (r, label) => {
      if (r.width < 1 || r.height < 2) return;
      const column = Math.floor((r.x - f.x + 2) / pitch);
      seen.add(column);
      if (
        r.y < f.y - 2 ||
        r.bottom > f.bottom + 2 ||
        r.right > f.right + column * pitch + 2 ||
        column < 0
      )
        wide.push([
          id,
          key,
          label,
          Math.round(r.bottom - f.bottom),
          Math.round(r.right - f.right - column * pitch),
        ]);
    };
    const w = document.createTreeWalker(flow, NodeFilter.SHOW_TEXT),
      range = document.createRange();
    for (let node = w.nextNode(); node; node = w.nextNode()) {
      if (
        !node.textContent.trim() ||
        node.parentElement.closest(".qr-plate,svg,script,style,details:not([open]) > :not(summary)")
      )
        continue;
      range.selectNodeContents(node);
      for (const r of range.getClientRects()) check(r, node.textContent.trim().slice(0, 14));
    }
    for (const plate of flow.querySelectorAll(".qr-plate"))
      check(plate.getBoundingClientRect(), "figure");
    const columns = list.filter(
      (b) =>
        b.dataset.jump === key ||
        (b.dataset.jump.startsWith(key + "-") && b.dataset.jump.endsWith("-continued")),
    ).length;
    if (seen.size !== columns || !seen.has(0) || !seen.has(columns - 1))
      empty.push([id, key, columns, [...seen]]);
  }
};
