// lib/userState.js
// Everything the site learns about a shopper that is not the fixed demo profile:
// the onboarding answers and the real search history.
//
// Partitioned per account so sharing a demo does not mix two people's preferences.
//'guest' is a real partition, not a fallback: browsing without logging in still
// records history, it just lands on the shared guest record.
//
// Kept separate from data/profile.json on purpose. That file is read-only demo data
// (store.js mutates its in-memory copy but never writes it), so anything that must
// survive a restart lives here instead.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, '..', 'data');
const PATH = process.env.USER_STATE_PATH || join(DATA_DIR, 'user-state.json');

const MAX_HISTORY = 300;
export const GUEST = 'guest';

function blankAccount() {
  return {
    onboarding: null,
    onboardedAt: null,
    history: [],
    preferences: blankPreferences(),
    attention: [],
    tryonHistory: [],
    consent: { personalisation: true, photo: false, friendSharing: false, at: null },
  };
}

function blankPreferences() {
  return { wardrobeIds: [], wheelBoost: null, feedback: { notForMe: [] }, budgetMode: 'buy' };
}

function load() {
  try {
    if (!existsSync(PATH)) return { accounts: {} };
    const raw = JSON.parse(readFileSync(PATH, 'utf8'));
    // Older files stored one shopper at the top level. Treat that as the guest.
    if (!raw.accounts && (raw.history || raw.onboarding || raw.onboardedAt)) {
      return { accounts: { [GUEST]: { onboarding: raw.onboarding || null, onboardedAt: raw.onboardedAt || null, history: Array.isArray(raw.history) ? raw.history : [] } } };
    }
    return { accounts: raw.accounts && typeof raw.accounts === 'object' ? raw.accounts : {} };
  } catch {
    return { accounts: {} };
  }
}

let state = load();
let dirty = false;
let timer = null;

function save() {
  dirty = true;
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    if (!dirty) return;
    dirty = false;
    try {
      mkdirSync(DATA_DIR, { recursive: true });
      writeFileSync(PATH, JSON.stringify(state, null, 1), 'utf8');
    } catch (err) {
      console.warn('  user-state: could not persist —', err.message);
    }
  }, 250);
}

function acct(key) {
  const id = String(key || GUEST);
  if (!state.accounts[id]) state.accounts[id] = blankAccount();
  const a = state.accounts[id];
  if (!Array.isArray(a.history)) a.history = [];
  // Additive migration for the personalisation layer (16 Dec): old accounts get
  // safe defaults without touching their onboarding or history.
  if (!a.preferences || typeof a.preferences !== 'object') a.preferences = blankPreferences();
  if (typeof a.preferences !== 'object' || Array.isArray(a.preferences)) a.preferences = blankPreferences();
  if (!Array.isArray(a.preferences.wardrobeIds)) a.preferences.wardrobeIds = [];
  if (!a.preferences.feedback || typeof a.preferences.feedback !== 'object') a.preferences.feedback = { notForMe: [] };
  if (!Array.isArray(a.preferences.feedback.notForMe)) a.preferences.feedback.notForMe = [];
  if (a.preferences.wheelBoost === undefined) a.preferences.wheelBoost = null;
  if (!a.preferences.budgetMode) a.preferences.budgetMode = 'buy';
  if (!Array.isArray(a.attention)) a.attention = [];
  if (!Array.isArray(a.tryonHistory)) a.tryonHistory = [];
  if (!a.consent || typeof a.consent !== 'object') {
    a.consent = { personalisation: true, photo: false, friendSharing: false, at: null };
  }
  return a;
}

// ------------------------------------------------------------------ onboarding

/**
 * Store the answers from the welcome survey.
 * Only the keys the survey actually asks about are kept, so a malformed body cannot
 * write arbitrary structure into the file.
 */
export function saveOnboarding(input = {}, account = GUEST) {
  const takeList = (v, max = 12) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, max) : []);
  const takeNum = (v, lo, hi) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : null;
  };

  const answers = {
    categories: takeList(input.categories),
    styles: takeList(input.styles),
    colours: takeList(input.colours),
    avoidColours: takeList(input.avoidColours),
    occasions: takeList(input.occasions),
    materials: takeList(input.materials),
    budget: {
      min: takeNum(input.budget?.min, 0, 100000),
      max: takeNum(input.budget?.max, 0, 100000),
    },
    pairs: Array.isArray(input.pairs)
      ? input.pairs
        .filter((p) => p && typeof p.winner === 'string' && typeof p.loser === 'string')
        .slice(0, 8)
      : [],
  };

  const a = acct(account);
  a.onboarding = answers;
  a.onboardedAt = new Date().toISOString();
  save();
  return answers;
}

export function getOnboarding(account = GUEST) {
  return acct(account).onboarding;
}

export function hasOnboarded(account = GUEST) {
  return Boolean(acct(account).onboardedAt);
}

/**
 * How much this shopper leans toward a catalogue category, 0..1.
 * Used to nudge ranking without overriding what the query actually asks for.
 */
export function categoryAffinity(category, account = GUEST) {
  const ob = acct(account).onboarding;
  if (!ob || !ob.categories?.length || !category) return 0;
  return ob.categories.includes(category) ? 1 : 0;
}

// How much each survey answer is worth when ranking. These are not arbitrary: the
// benchmark in tools/bench_personalisation.py ranked products from simulated answers and
// found that weighting attributes by how much they actually affect satisfaction beat
// equal weighting by 6.6 NDCG points at ten questions (0.694 vs 0.628). Equal weighting
// even got *worse* with more answers, because a wrong answer on a minor attribute did as
// much damage as a right answer on a major one.
// Values are relative to category = 1.0.
const AFFINITY_WEIGHT = {
  category: 1.0,
  style: 0.63,
  colour: 0.42,
  avoidColour: -1.0,
};

/** Same idea one level down; "Jacket" over "Shirt" is a real preference. */
export function subcategoryAffinity(product, account = GUEST) {
  const ob = acct(account).onboarding;
  if (!ob || !product) return 0;
  let hit = 0;
  if (ob.categories?.includes(product.category)) hit += AFFINITY_WEIGHT.category;
  // product.style is a list in the catalogue, so comparing it directly to the shopper's
  // chosen styles never matched — the style bonus was dead weight for weeks. Compare
  // lists to lists, and tolerate a plain string in case a product record slips through.
  if (ob.styles?.length && product.style) {
    const productStyles = Array.isArray(product.style) ? product.style : [product.style];
    if (productStyles.some((s) => ob.styles.includes(s))) hit += AFFINITY_WEIGHT.style;
  }
  if (ob.colours?.includes(product.colorName)) hit += AFFINITY_WEIGHT.colour;
  if (ob.avoidColours?.includes(product.colorName)) hit += AFFINITY_WEIGHT.avoidColour;
  return Math.max(-1, Math.min(1.5, Math.round(hit * 100) / 100));
}

// ---------------------------------------------------- personalisation (SPS)

export const MAX_ATTENTION_EVENTS = 200;
export const ATTENTION_KINDS = ['view', 'save', 'search'];

export function getPreferences(account = GUEST) {
  const a = acct(account);
  return {
    wardrobeIds: [...a.preferences.wardrobeIds],
    wheelBoost: a.preferences.wheelBoost || null,
    feedback: { notForMe: [...a.preferences.feedback.notForMe] },
    budgetMode: a.preferences.budgetMode || 'buy',
  };
}

/** Update the per-account preference overlay. Only known keys are accepted. */
export function patchPreferences(account = GUEST, patch = {}) {
  const a = acct(account);
  if (Array.isArray(patch.wardrobeIds)) {
    a.preferences.wardrobeIds = patch.wardrobeIds
      .filter((x) => typeof x === 'string' && /^p\d{3}$/.test(x)).slice(0, 30);
  }
  if (patch.wheelBoost === null) a.preferences.wheelBoost = null;
  else if (patch.wheelBoost && typeof patch.wheelBoost === 'object' && typeof patch.wheelBoost.style === 'string') {
    a.preferences.wheelBoost = {
      style: patch.wheelBoost.style.slice(0, 40),
      label: String(patch.wheelBoost.label || 'Style boost').slice(0, 60),
      at: new Date().toISOString(),
    };
  }
  if (patch.budgetMode === 'buy' || patch.budgetMode === 'save') a.preferences.budgetMode = patch.budgetMode;
  save();
  return getPreferences(account);
}

/** Record a view / save / product-specific search for the 14-day SPS behaviour term. */
export function recordAttention(account = GUEST, event = {}) {
  const a = acct(account);
  const kind = String(event.kind || '');
  if (!ATTENTION_KINDS.includes(kind)) return { ok: false, error: 'bad_kind' };
  const productId = event.productId ? String(event.productId).slice(0, 40) : null;
  const query = event.query ? String(event.query).trim().slice(0, 120) : null;
  if (!productId && !query) return { ok: false, error: 'empty_event' };
  a.attention.push({ kind, productId, query, at: new Date().toISOString() });
  if (a.attention.length > MAX_ATTENTION_EVENTS) {
    a.attention.splice(0, a.attention.length - MAX_ATTENTION_EVENTS);
  }
  save();
  return { ok: true, count: a.attention.length };
}

export function getAttention(account = GUEST) {
  return acct(account).attention.slice();
}

export function clearAttention(account = GUEST) {
  acct(account).attention = [];
  save();
  return { ok: true };
}

/** Mark a product as "not for me" (its subcategory is penalised in SPS). */
export function addNotForMe(account = GUEST, productId = '') {
  const id = String(productId || '').trim();
  if (!/^p\d{3}$/.test(id)) return { ok: false, error: 'bad_product' };
  const a = acct(account);
  const list = a.preferences.feedback.notForMe.filter((x) => x !== id);
  list.unshift(id);
  a.preferences.feedback.notForMe = list.slice(0, 50);
  save();
  return { ok: true, notForMe: [...a.preferences.feedback.notForMe] };
}

export function getConsent(account = GUEST) {
  const c = acct(account).consent;
  return { personalisation: c.personalisation !== false, photo: c.photo === true, friendSharing: c.friendSharing === true, at: c.at || null };
}

export function setConsent(account = GUEST, patch = {}) {
  const a = acct(account);
  const c = a.consent;
  for (const key of ['personalisation', 'photo', 'friendSharing']) {
    if (typeof patch[key] === 'boolean') c[key] = patch[key];
  }
  c.at = new Date().toISOString();
  save();
  return getConsent(account);
}

// ------------------------------------------------------- try-on history (5)

export const MAX_TRYON_HISTORY = 5;

export function recordTryon(account = GUEST, entry = {}) {
  const garmentId = String(entry.garmentId || '').trim();
  if (!/^p\d{3}$/.test(garmentId)) return { ok: false, error: 'bad_garment' };
  const mode = entry.mode === 'album' ? 'album' : 'photo';
  const a = acct(account);
  a.tryonHistory = a.tryonHistory.filter((x) => x.garmentId !== garmentId);
  a.tryonHistory.unshift({ garmentId, mode, at: new Date().toISOString() });
  a.tryonHistory = a.tryonHistory.slice(0, MAX_TRYON_HISTORY);
  save();
  return { ok: true, count: a.tryonHistory.length };
}

export function getTryonHistory(account = GUEST) {
  return acct(account).tryonHistory.slice(0, MAX_TRYON_HISTORY);
}

export function clearTryonHistory(account = GUEST) {
  acct(account).tryonHistory = [];
  save();
  return { ok: true };
}

/**
 * Reset the personalisation layer.
 * Default: clears onboarding, preferences (wheel boost, feedback, wardrobe ids),
 * attention and try-on history — the shopper is back to a cold-start Popular list.
 * `all: true` additionally clears search history and consent.
 */
export function resetPersonalisation(account = GUEST, { all = false } = {}) {
  const a = acct(account);
  a.onboarding = null;
  a.onboardedAt = null;
  a.preferences = blankPreferences();
  a.attention = [];
  a.tryonHistory = [];
  if (all) {
    a.history = [];
    a.consent = { personalisation: true, photo: false, friendSharing: false, at: new Date().toISOString() };
  }
  save();
  return { ok: true, all: Boolean(all) };
}

/** Full per-account view for the "My data" panel and the recommendation API. */
export function getPersonalisation(account = GUEST) {
  const a = acct(account);
  return {
    onboarding: a.onboarding,
    onboardedAt: a.onboardedAt,
    preferences: getPreferences(account),
    attention: a.attention.slice(),
    tryonHistory: a.tryonHistory.slice(),
    consent: getConsent(account),
    historyCount: a.history.length,
  };
}

/**
 * Move a guest's personalisation to a freshly signed-in account.
 * Called only when the client explicitly asks (`migrateGuest: true`) and only if the
 * account has no personalisation of its own yet — so a seeded persona's answers are
 * never overwritten by whatever was in the browser. The guest bucket is cleared.
 */
export function migrateGuestTo(accountId) {
  if (!accountId || accountId === GUEST) return { migrated: false };
  const g = state.accounts[GUEST];
  if (!g) return { migrated: false };
  const guestHas = Boolean(g.onboardedAt || g.attention?.length || g.preferences?.wheelBoost
    || g.preferences?.wardrobeIds?.length || g.tryonHistory?.length);
  if (!guestHas) return { migrated: false };
  const t = acct(accountId);
  const targetHas = Boolean(t.onboardedAt || t.attention.length || t.preferences.wheelBoost
    || t.preferences.wardrobeIds.length || t.tryonHistory.length);
  if (targetHas) return { migrated: false };
  t.onboarding = g.onboarding;
  t.onboardedAt = g.onboardedAt;
  t.preferences = JSON.parse(JSON.stringify(g.preferences));
  t.attention = [...g.attention];
  t.tryonHistory = [...g.tryonHistory];
  t.consent = { ...g.consent };
  t.history = [...g.history, ...t.history].slice(-MAX_HISTORY);
  state.accounts[GUEST] = blankAccount();
  save();
  return { migrated: true };
}

// --------------------------------------------------------------------- history

/**
 * Record a search. Text, assistant and visual searches all come through here so the
 * "what people look for" view is one list rather than three.
 */
export function recordSearch({ kind = 'text', query = '', lang = 'zh', results = null, productId = null } = {}, account = GUEST) {
  const q = String(query || '').trim().slice(0, 120);
  if (!q && !productId) return null;
  const a = acct(account);
  const entry = {
    at: new Date().toISOString(),
    kind,
    query: q,
    lang,
    results: Number.isFinite(results) ? results : null,
    productId,
  };
  a.history.push(entry);
  if (a.history.length > MAX_HISTORY) a.history.splice(0, a.history.length - MAX_HISTORY);
  save();
  return entry;
}

const norm = (s) => String(s || '').toLowerCase().trim();

/** Recent queries (deduplicated, newest first) and the most repeated terms. */
export function getHistory({ days = 30, limit = 12 } = {}, account = GUEST) {
  const since = Date.now() - days * 86400000;
  const recent = acct(account).history.filter((h) => new Date(h.at).getTime() >= since);

  const seen = new Set();
  const recentQueries = [];
  for (let i = recent.length - 1; i >= 0 && recentQueries.length < limit; i--) {
    const key = norm(recent[i].query);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    recentQueries.push(recent[i]);
  }

  const counts = new Map();
  for (const h of recent) {
    const key = norm(h.query);
    if (!key) continue;
    const row = counts.get(key) || { query: h.query, count: 0, lastKind: h.kind };
    row.count += 1;
    row.lastKind = h.kind;
    counts.set(key, row);
  }
  const top = [...counts.values()].sort((a, b) => b.count - a.count).slice(0, limit);

  return {
    total: recent.length,
    byKind: recent.reduce((acc, h) => {
      acc[h.kind] = (acc[h.kind] || 0) + 1;
      return acc;
    }, {}),
    recentQueries,
    top,
    days,
  };
}

export function clearHistory(account = GUEST) {
  acct(account).history = [];
  save();
  return { ok: true };
}

export function resetAll(account = GUEST) {
  state.accounts[String(account || GUEST)] = blankAccount();
  save();
  return { ok: true };
}

/** Which accounts exist in the file — used by the auth tests, not by the UI. */
export function accountKeys() {
  return Object.keys(state.accounts);
}

export { PATH as USER_STATE_PATH };
