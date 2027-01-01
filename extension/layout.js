// Flatten only the wrappers between Ozon's result grid and its product tiles.
// The original nodes stay mounted so Ozon still handles clicks and lazy loading.
function updateOzonLayout(cards, hidden) {
  const widget = '[data-widget*="earchResults"],[data-widget="tileGridDesktop"]';
  const sections = new Map();
  for (const card of cards) {
    const root = card?.closest('[data-widget="infiniteVirtualPaginator"]') || card?.closest(widget);
    if (!root || root === card) continue;
    if (!sections.has(root)) sections.set(root, []);
    sections.get(root).push(card);
  }
  const next = new Map();
  for (const [section, items] of sections) {
    if (!items.some(item => hidden.has(item))) continue;
    let root = section;
    // Leave controls and banners outside the grid when tiles share a closer parent.
    while (root.children.length === 1 && !items.includes(root.firstElementChild)) {
      root = root.firstElementChild;
    }
    const width = root.clientWidth;
    if (!width) continue;
    let columns = Number(root.dataset.mplaceColumns);
    if (!columns || Number(root.dataset.mplaceWidth) !== width) {
      // Measure the site's native responsive columns, including after a resize.
      root.removeAttribute('data-mplace-layout');
      const sample = items.find(item => item.offsetWidth > 0);
      if (!sample) continue;
      columns = Math.max(1, Math.round(width / sample.getBoundingClientRect().width));
      const siblings = items.filter(item => item.parentElement === sample.parentElement);
      const rect = sample.getBoundingClientRect();
      const neighbor = siblings.map(item => item.getBoundingClientRect())
        .find(box => Math.abs(box.top - rect.top) < 3 && box.left > rect.left);
      const gap = neighbor ? Math.max(0, neighbor.left - rect.right) : 12;
      root.style.setProperty('--mplace-columns', columns);
      root.style.setProperty('--mplace-gap', Math.min(40, gap) + 'px');
      root.dataset.mplaceColumns = columns;
      root.dataset.mplaceWidth = width;
    }
    next.set(root, 'grid');
    for (const item of items) {
      next.set(item, 'tile');
      for (let node = item.parentElement; node !== root; node = node.parentElement) {
        if (next.has(node)) break;
        next.set(node, 'wrapper');
      }
    }
  }
  for (const node of document.querySelectorAll('[data-mplace-layout]')) {
    if (next.has(node)) continue;
    node.removeAttribute('data-mplace-layout');
    delete node.dataset.mplaceColumns;
    delete node.dataset.mplaceWidth;
    node.style.removeProperty('--mplace-columns');
    node.style.removeProperty('--mplace-gap');
  }
  for (const [node, role] of next) node.dataset.mplaceLayout = role;
}
