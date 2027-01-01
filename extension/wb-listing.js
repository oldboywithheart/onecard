// Reuse product families from the listing response already fetched by Wildberries.
// Publish only SKU and family identifiers into the isolated content-script world.
(() => {
  const originalFetch = window.fetch;
  const listingURL = value => {
    try {
      const url = new URL(value, location.href);
      return /(^|\.)(wildberries\.ru|wb\.ru)$/.test(url.hostname)
        && /\/(search|catalog|detail)(\/|$)/i.test(url.pathname);
    } catch { return false; }
  };
  function publish(data) {
    const products = data?.products ?? data?.data?.products;
    if (!Array.isArray(products)) return;
    const pairs = products.filter(p => Number.isSafeInteger(p?.id) && p.id > 0
      && Number.isSafeInteger(p.root) && p.root > 0).map(p => [p.id, p.root]);
    if (pairs.length) document.dispatchEvent(new CustomEvent('mplace-wb-products', {detail: JSON.stringify(pairs)}));
  }
  window.fetch = function (...args) {
    const result = originalFetch.apply(this, args);
    if (listingURL(args[0]?.url ?? args[0])) {
      result.then(response => {
        if (response.ok) return response.clone().json().then(publish);
      }).catch(() => {});
    }
    return result;
  };
  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    if (listingURL(url)) this.addEventListener('load', () => {
      try { publish(this.responseType === 'json' ? this.response : JSON.parse(this.responseText)); } catch {}
    }, {once: true});
    return open.call(this, method, url, ...rest);
  };
})();
