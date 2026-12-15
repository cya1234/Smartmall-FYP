// js/socialBus.js
// One place for the live side of the social features:
//   * opens the SSE stream (/api/events) when someone is signed in
//   * keeps the header badge (notifications + unread messages) up to date
//   * re-dispatches each notification as a DOM event so the current view can refresh
//
// The browser's EventSource reconnects automatically; when the user signs out the
// stream is closed so no session keeps a socket open.

let source = null;
let connectedFor = null;
let refreshTimer = null;

export function socialEvent(name, detail) {
  window.dispatchEvent(new CustomEvent(name, { detail }));
}

async function getJson(path) {
  const r = await fetch(path, { credentials: 'same-origin' });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

function setBadge(id, n) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = n > 0 ? String(n > 99 ? '99+' : n) : '';
  el.style.display = n > 0 ? 'inline-flex' : 'none';
}

/** Pull fresh unread counts and paint the header badges. */
export async function refreshBadges() {
  try {
    const r = await getJson('/api/notifications');
    const u = r.unread || {};
    setBadge('notif-count', u.notifications || 0);
    setBadge('msg-count', (u.dms || 0) + (u.groups || 0));
    return u;
  } catch {
    setBadge('notif-count', 0);
    setBadge('msg-count', 0);
    return null;
  }
}

function closeStream() {
  if (source) {
    try { source.close(); } catch { /* ignore */ }
    source = null;
    connectedFor = null;
  }
}

function openStream(userId) {
  if (source && connectedFor === userId) return;
  closeStream();
  if (!('EventSource' in window)) return;
  connectedFor = userId;
  source = new EventSource('/api/events');
  source.addEventListener('hello', () => { refreshBadges(); });
  source.addEventListener('notification', (e) => {
    let data = null;
    try { data = JSON.parse(e.data); } catch { /* ignore */ }
    refreshBadges();
    socialEvent('sm:notification', data);
    const n = data?.notification;
    if (n && window.__smToast) window.__smToast(n.text, n.link);
  });
  source.onerror = () => {
    // EventSource retries by itself; nothing to do beyond letting it.
  };
}

/**
 * Call after any state change that might affect who is signed in (boot, login, logout,
 * navigating after login). Cheap enough to call on every route change.
 */
export async function syncSocial() {
  try {
    const r = await getJson('/api/auth/me');
    if (r.user) {
      openStream(r.user.id);
      await refreshBadges();
    } else {
      closeStream();
      setBadge('notif-count', 0);
      setBadge('msg-count', 0);
    }
  } catch {
    closeStream();
  }
}

/** Views that show messages/notifications can ask for a debounced refresh. */
export function debounced(fn, ms = 250) {
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => { refreshTimer = null; fn(); }, ms);
}

export function closeSocial() {
  closeStream();
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = null;
}
