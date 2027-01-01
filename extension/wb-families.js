const wbFamilies = new Map();
document.addEventListener('mplace-wb-products', event => {
  try {
    const pairs = JSON.parse(event.detail);
    if (!Array.isArray(pairs)) return;
    for (const [id, root] of pairs) {
      if (Number.isSafeInteger(id) && Number.isSafeInteger(root) && root > 0) wbFamilies.set(String(id), root);
    }
    document.dispatchEvent(new Event('mplace-wb-update'));
  } catch {}
});
