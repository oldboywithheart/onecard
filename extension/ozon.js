const ozonVariants = (() => {
  const sku = path => String(path).match(/\/product\/(?:[^/?#]*-)?(\d+)(?:[/?#]|$)/)?.[1];
  function readSelector(data, ids) {
    for (const axis of data.aspects || []) {
      // Every axis inside the product's aspects widget is a selectable variant.
      for (const item of axis.variants || axis.values || []) {
        const id = sku(item.link || item.url) || String(item.sku || '');
        if (/^\d+$/.test(id)) ids.add(id);
      }
    }
  }
  async function lookup(id, signal) {
    const url = new URL('/api/entrypoint-api.bx/page/json/v2', location.origin);
    url.searchParams.set('url', '/product/' + id + '/');
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error(String(response.status));
    const data = await response.json();
    const ids = new Set([id]);
    for (const [widget, value] of Object.entries(data.widgetStates || {})) {
      if (!/aspects/i.test(widget)) continue;
      readSelector(typeof value === 'string' ? JSON.parse(value) : value, ids);
    }
    return ids;
  }
  return { sku, lookup };
})();
