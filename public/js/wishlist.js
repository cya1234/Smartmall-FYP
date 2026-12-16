// js/wishlist.js
// Saved items, kept in this browser.
//
// Same reasoning as the cart: there is no real account database behind the demo, so a
// wishlist that survives a page reload belongs in localStorage. A production build would
// put this on the account, and the shape here (a list of product ids) would not change.
const KEY = 'smartmall-wishlist';

function read() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(raw) ? raw.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function write(ids) {
  try {
    localStorage.setItem(KEY, JSON.stringify(ids));
  } catch {
    /* quota or private mode: the toggle still works for this page view */
  }
}

export function wishlistIds() {
  return read();
}

export function isWishlisted(id) {
  return read().includes(id);
}

export function toggleWishlist(id) {
  const ids = read();
  const at = ids.indexOf(id);
  if (at >= 0) ids.splice(at, 1);
  else ids.push(id);
  write(ids);
  if (at < 0) {
    // Saving an item is a positive signal for the SPS behaviour term (best-effort).
    try {
      fetch('/api/attention', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'save', productId: id }),
      }).catch(() => {});
    } catch { /* ignore */ }
  }
  return at < 0; // true when it was added
}

export function removeFromWishlist(id) {
  write(read().filter((x) => x !== id));
}

export function wishlistCount() {
  return read().length;
}
