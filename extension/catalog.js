(() => {
  const pluralRules = new Intl.PluralRules('ru');
  const variantForms = { one: 'другой вариант', few: 'других варианта', many: 'других вариантов' };
  const ozon = location.hostname.endsWith('ozon.ru');
  const wb = location.hostname.endsWith('wildberries.ru');
  const links = wb ? 'a[href*="/catalog/"][href*="/detail.aspx"]' : 'a[href*="/product/"]';
  const tiles = wb ? 'article.product-card,article[data-nm-id],.product-card' : '.tile-root,[data-widget="tile"],[data-index]';
  const listing = wb ? /^\/(?:catalog|brands|seller)\/(?!\d+\/detail\.aspx)/ : /^\/(?:category|search|highlight|seller|brand)(?:\/|$)/;
  const expanded = new Set();
  const buttons = new Map();
  const folded = new Set();
  const families = new Map();
  const checked = new Set();
  let lookupController;
  let pauseLookups = false;
  let page = '';
  let timer;

  function readCard(link) {
    let card = link.closest(tiles);
    if (!card && ozon) {
      const grid = link.closest('[data-widget*="earchResults"],[data-widget="tileGridDesktop"]');
      if (grid) {
        card = link;
        while (card.parentElement !== grid) card = card.parentElement;
      }
    }
    if (!card || card.matches('a') || !card.querySelector('img')) return null;
    return card;
  }

  function identify(card) {
    if (wb) {
      const id = card.dataset.nmId || card.querySelector(links)?.pathname.match(/\/catalog\/(\d+)\//)?.[1];
      const root = wbFamilies.get(id);
      return root ? {model: {key: 'wb:' + root, colors: id}} : null;
    }
    const anchors = [...card.querySelectorAll(links)];
    const paths = new Set(anchors.map(a => a.pathname.replace(/\/$/, '')));
    if (paths.size !== 1) return null; // Could be a wrapper around several products.
    const label = card.querySelector('[data-auto="snippet-title"],[itemprop="name"],[class*="tsBody"],h3');
    const texts = [label?.getAttribute('title'), label?.textContent,
      ...anchors.flatMap(a => [a.getAttribute('title'), a.getAttribute('aria-label')]),
      ...Array.from(card.querySelectorAll('img[alt]'), img => img.alt)];
    // Ozon sometimes puts the full name in a nested span of the text link.
    for (const a of anchors) {
      if (!a.querySelector('img,button') && !/[₽★]/u.test(a.textContent)) texts.push(a.textContent);
    }
    const names = texts.filter(Boolean).map(s => s.trim().replace(/,?\s*#\d+$/, ''))
      .filter(s => s.length >= 5 && s.length < 450 && !/…|\.{3}/u.test(s));
    const title = names.sort((a, b) => b.length - a.length)[0];
    if (!title) return null;
    const brand = card.querySelector('[itemprop="brand"],[data-auto="brand"]')?.textContent || '';
    const id = ozon ? ozonVariants.sku(anchors[0].pathname) : null;
    return { id, title, model: catalogModel(title, brand, ozon) };
  }

  // Review counts select candidates for a lookup. They never decide which
  // cards to hide. Request one representative at a time and reuse its list.
  function checkVariants(candidates) {
    if (lookupController || pauseLookups) return;
    const pool = [...candidates.values()].find(ids =>
      ids.length > 1 && ids.some(id => !families.has(id) && !checked.has(id)));
    if (!pool) return;
    const id = pool.find(id => !families.has(id) && !checked.has(id));
    checked.add(id);
    const controller = new AbortController();
    lookupController = controller;
    ozonVariants.lookup(id, controller.signal).then(ids => {
      if (controller.signal.aborted || ids.size < 2) return;
      const existing = new Set([...ids].map(v => families.get(v)).filter(Boolean));
      const key = existing.values().next().value || 'ozon:' + id;
      for (const [member, old] of families) if (existing.has(old)) families.set(member, key);
      for (const member of ids) families.set(member, key);
    }).catch(() => {
      if (!controller.signal.aborted) pauseLookups = true;
    }).finally(() => {
      setTimeout(() => {
        if (lookupController === controller) { lookupController = undefined; schedule(); }
      }, 700);
    });
  }

  function refresh() {
    timer = undefined;
    if (page !== location.href) {
      expanded.clear();
      lookupController?.abort();
      lookupController = undefined;
      checked.clear();
      families.clear();
      pauseLookups = false;
    }
    page = location.href;
    const groups = new Map();
    const candidates = new Map();
    const cards = new Set();
    if (listing.test(location.pathname)) {
      for (const link of document.querySelectorAll(links)) cards.add(readCard(link));
      for (const card of cards) {
        if (!card || card.closest('aside,nav,header,footer')) continue;
        const entry = identify(card);
        if (!entry) continue;
        if (entry.id && !entry.model?.knownFamily && !card.closest('[data-widget*="ecommend"]')) {
          const reviews = card.textContent.match(/([\d][\d \u00a0\u202f]*)\s*отзыв/iu)?.[1].replace(/\s/g, '');
          if (reviews) {
            if (!candidates.has(reviews)) candidates.set(reviews, []);
            candidates.get(reviews).push(entry.id);
          }
        }
        const family = families.get(entry.id);
        const model = family ? { key: family, colors: entry.id } : entry.model;
        if (!model) continue;
        if (!groups.has(model.key)) groups.set(model.key, []);
        groups.get(model.key).push({ card, colors: model.colors });
      }
    }
    checkVariants(candidates);
    const active = new Set();
    const hidden = new Set();
    for (const [key, variants] of groups) {
      if (new Set(variants.map(v => v.colors)).size < 2) continue;
      const first = variants[0].card;
      active.add(first);
      let button = buttons.get(first);
      if (!button) {
        button = document.createElement('button');
        button.type = 'button';
        button.dataset.mplaceToggle = '';
        button.addEventListener('click', event => {
          event.preventDefault();
          event.stopPropagation();
          const current = button.dataset.group;
          if (expanded.has(current)) expanded.delete(current);
          else expanded.add(current);
          refresh();
        });
        buttons.set(first, button);
      }
      if (button.parentNode !== first) first.append(button);
      button.dataset.group = key;
      const open = expanded.has(key);
      button.setAttribute('aria-expanded', String(open));
      const count = variants.length - 1;
      const label = open ? 'Свернуть варианты' : count + ' ' + variantForms[pluralRules.select(count)];
      if (button.textContent !== label) button.textContent = label;
      if (!open) for (const variant of variants.slice(1)) hidden.add(variant.card);
    }
    for (const [card, button] of buttons) {
      if (!active.has(card)) { button.remove(); buttons.delete(card); }
    }
    for (const card of folded) {
      if (!hidden.has(card)) { card.removeAttribute('data-mplace-folded'); folded.delete(card); }
    }
    if (ozon) updateOzonLayout(cards, hidden);
    for (const card of hidden) {
      card.setAttribute('data-mplace-folded', '');
      folded.add(card);
    }
  }
  function schedule() {
    if (timer === undefined) timer = setTimeout(refresh, 150);
  }
  new MutationObserver(schedule).observe(document.body, {
    childList: true, subtree: true, characterData: true,
    attributes: true, attributeFilter: ['href', 'alt', 'title', 'aria-label']
  });
  window.addEventListener('popstate', schedule);
  window.addEventListener('resize', schedule);
  if (wb) document.addEventListener('mplace-wb-update', schedule);
  window.navigation?.addEventListener('currententrychange', schedule);
  refresh();
})();
