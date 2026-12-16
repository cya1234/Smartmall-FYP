// lib/recommend.js — SmartMall Personalisation Score (SPS).
//
// A pure, deterministic, explainable 100-point additive score. No file I/O, no
// network, no wall-clock reads (pass `now`), no randomness: the same inputs
// always produce the same order and the same explanation.
//
// Weights (sum = 100):
//   Style 30 · Colour 20 · Occasion 15 · Budget 10 · Wardrobe 10 · Behaviour 15
//
// Rules are documented in FYP_PRODUCT_PLAN.md §4.2 / §5.7. The "why" drawer in
// the UI renders the same `breakdown` that produced `match` — reasons can never
// drift from the number.

export const SPS_WEIGHTS = {
  style: 30, colour: 20, occasion: 15, budget: 10, wardrobe: 10, behaviour: 15,
};

export const HKD_PER_USD = 7.8;
export const ATTENTION_WINDOW_DAYS = 14;
export const MAX_ATTENTION_POINTS = 6;
export const BEHAVIOUR_POINTS = { view: 1, save: 3, search: 2 };
export const FEEDBACK_PENALTY = 15;
export const DIVERSITY_TOP = 5;
export const DIVERSITY_MAX_PER_SUBCATEGORY = 2;

// Styles the wheel can boost (existing survey vocabulary: Minimal, Smart Casual,
// Classic, Street, Sporty, Bold; plus Cozy / Elegant from the catalogue tags).
export const BOOST_STYLES = ['Sporty', 'Elegant', 'Street', 'Cozy', 'Bold', 'Minimal', 'Smart Casual', 'Classic'];

// ---------------------------------------------------------------------------
// Colour families
// ---------------------------------------------------------------------------

const FAMILY_MAP = {
  // pink
  'pink': 'pink', 'blush pink': 'pink', 'baby pink': 'pink', 'hot pink': 'pink', 'rose': 'pink',
  // coral
  'coral': 'coral',
  // red
  'red': 'red', 'dark red': 'red', 'bright red': 'red', 'maroon': 'red', 'burgundy': 'red',
  'crimson': 'red', 'rust': 'red',
  // beige / cream / neutral warm
  'beige': 'beige', 'sand': 'beige', 'khaki': 'beige', 'tan': 'beige', 'camel': 'beige', 'nude': 'beige',
  'cream': 'cream',
  // white / black / grey
  'white': 'white', 'off white': 'white',
  'black': 'black',
  'grey': 'grey', 'gray': 'grey', 'grey melange': 'grey',
  'charcoal': 'charcoal',
  'brown': 'brown', 'dark brown': 'brown', 'light brown': 'brown', 'coffee brown': 'brown', 'taupe': 'brown',
  // blue / teal
  'blue': 'blue', 'navy': 'blue', 'navy blue': 'blue', 'sky blue': 'blue', 'dark blue': 'blue',
  'light blue': 'blue', 'royal blue': 'blue', 'turquoise blue': 'blue', 'deep blue': 'blue',
  'indigo': 'blue', 'dark indigo': 'blue', 'washed blue': 'blue',
  'teal': 'teal', 'turquoise': 'teal', 'aqua': 'teal', 'sea green': 'teal',
  // green / olive
  'green': 'green', 'dark green': 'green', 'light green': 'green', 'forest green': 'green',
  'lime green': 'green', 'mint green': 'green', 'moss': 'olive',
  'olive': 'olive',
  // purple / yellow / orange / peach
  'purple': 'purple', 'lavender': 'purple', 'mauve': 'purple', 'violet': 'purple',
  'yellow': 'yellow', 'mustard': 'yellow',
  'orange': 'orange',
  'peach': 'peach',
  'gold': 'gold', 'silver': 'silver', 'multi': 'multi', 'multicolor': 'multi',
};

const NEUTRAL_FAMILIES = new Set(['black', 'white', 'grey', 'beige', 'cream', 'brown']);

/** Lowercase family for a colour display name ("Navy Blue" -> "blue"). */
export function colourFamily(colourName) {
  const raw = String(colourName || '').trim().toLowerCase();
  if (!raw) return 'other';
  if (FAMILY_MAP[raw]) return FAMILY_MAP[raw];
  for (const key of Object.keys(FAMILY_MAP).sort((a, b) => b.length - a.length)) {
    if (raw.includes(key)) return FAMILY_MAP[key];
  }
  return 'other';
}

/** The families a set of colour names covers, e.g. ["Pink","Red"] -> {pink, red}. */
export function colourFamilies(names = []) {
  const out = new Set();
  for (const n of names) {
    const fam = colourFamily(n);
    out.add(fam === 'other' ? String(n || '').trim().toLowerCase() : fam);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Occasion groups (user picks Work/Weekend/Dinner/Outdoor/Gym; products carry
// tags like Office, Business, Interview, Casual, Party, Ski...)
// ---------------------------------------------------------------------------

const OCCASION_GROUPS = {
  work: ['work', 'office', 'business', 'interview', 'formal'],
  weekend: ['weekend', 'casual'],
  dinner: ['dinner', 'date', 'party'],
  outdoor: ['outdoor', 'hiking', 'travel', 'vacation', 'ski'],
  gym: ['gym', 'sport', 'sports'],
};

const USER_OCCASION_TO_GROUP = {
  work: 'work', weekend: 'weekend', dinner: 'dinner', date: 'dinner', party: 'dinner',
  travel: 'outdoor', outdoor: 'outdoor', gym: 'gym', sport: 'gym', sports: 'gym',
  casual: 'weekend', office: 'work', business: 'work',
};

export function occasionGroupsFor(userOccasions = []) {
  const groups = new Set();
  for (const o of userOccasions) {
    const g = USER_OCCASION_TO_GROUP[String(o || '').trim().toLowerCase()];
    if (g) groups.add(g);
  }
  return groups;
}

function occasionMatch(product, groups) {
  if (!groups.size) return { matched: [], matchedGroups: [] };
  const pOcc = (product.occasion || []).map((x) => String(x || '').trim().toLowerCase());
  const matched = [];
  const matchedGroups = new Set();
  for (const g of groups) {
    const aliases = OCCASION_GROUPS[g] || [];
    const hits = pOcc.filter((o) => aliases.includes(o));
    if (hits.length) {
      matchedGroups.add(g);
      for (const h of hits) if (!matched.includes(h)) matched.push(h);
    }
  }
  return { matched, matchedGroups: [...matchedGroups] };
}

// ---------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------

function uniq(list) {
  const out = [];
  for (const x of list || []) {
    if (x != null && !out.includes(x)) out.push(x);
  }
  return out;
}

function toMs(value) {
  if (value == null) return NaN;
  if (typeof value === 'number') return value;
  return Date.parse(value);
}

/**
 * Build the ranking profile from per-account data.
 * `profile` is the shared demo profile (its `wardrobe` is used only when the
 * account has no `wardrobeIds` of its own).
 */
export function buildProfile({ onboarding = {}, preferences = {}, profile = null, attention = [], now = Date.now() } = {}) {
  const ob = onboarding || {};
  const prefs = preferences || {};
  const boostStyle = prefs.wheelBoost && prefs.wheelBoost.style ? String(prefs.wheelBoost.style) : null;
  const ownStyles = uniq(ob.styles || []);
  const styles = uniq([...ownStyles, ...(boostStyle ? [boostStyle] : [])]);
  const colours = uniq(ob.colours || []);
  const avoidColours = uniq(ob.avoidColours || []);
  const occasions = uniq(ob.occasions || []);
  const b = ob.budget;
  const budget = b && Number.isFinite(Number(b.min)) && Number.isFinite(Number(b.max)) && Number(b.max) > 0
    ? { min: Number(b.min), max: Number(b.max) } : null;

  const accountWardrobeIds = Array.isArray(prefs.wardrobeIds) ? prefs.wardrobeIds.filter(Boolean) : [];
  let wardrobeIds = accountWardrobeIds.slice();
  const hasOwnWardrobe = accountWardrobeIds.length > 0;
  if (!wardrobeIds.length) {
    const w = profile && Array.isArray(profile.wardrobe) ? profile.wardrobe : [];
    wardrobeIds = w.map((x) => (typeof x === 'string' ? x : x && x.productId)).filter(Boolean);
  }

  const likedFamilies = {
    exact: new Set(colours.map((c) => String(c).trim().toLowerCase())),
    families: colourFamilies(colours),
  };
  const avoidFamilies = colourFamilies(avoidColours);
  const notForMe = Array.isArray(prefs.feedback && prefs.feedback.notForMe)
    ? prefs.feedback.notForMe.filter(Boolean) : [];

  // Behaviour: view = 1, save = 3, product-specific search = 2; 14-day window; cap 6.
  const nowMs = toMs(now) || Date.now();
  const windowMs = ATTENTION_WINDOW_DAYS * 24 * 3600 * 1000;
  const points = new Map();
  const counts = new Map();
  for (const ev of Array.isArray(attention) ? attention : []) {
    if (!ev || !ev.productId) continue;
    if (!BEHAVIOUR_POINTS[ev.kind]) continue;
    const at = toMs(ev.at);
    if (!Number.isFinite(at) || nowMs - at > windowMs || at - nowMs > 5 * 60 * 1000) continue;
    points.set(ev.productId, (points.get(ev.productId) || 0) + BEHAVIOUR_POINTS[ev.kind]);
    const c = counts.get(ev.productId) || { view: 0, save: 0, search: 0 };
    c[ev.kind] += 1;
    counts.set(ev.productId, c);
  }

  const pairs = Array.isArray(ob.pairs) ? ob.pairs : [];
  const hasAnswers = Boolean(
    (ob.styles && ob.styles.length) || (ob.colours && ob.colours.length) ||
    (ob.occasions && ob.occasions.length) || budget ||
    (ob.categories && ob.categories.length) || (ob.materials && ob.materials.length) ||
    pairs.length,
  );
  const hasBehaviour = points.size > 0;

  return {
    styles, ownStyles, colours, avoidColours, avoidFamilies, likedFamilies, occasions,
    occasionGroups: occasionGroupsFor(occasions), budget, wardrobeIds,
    wheelBoost: boostStyle, notForMe, attentionPoints: points, attentionCounts: counts,
    hasAnswers, hasBehaviour, hasOwnWardrobe,
    coldStart: !(hasAnswers || hasBehaviour || Boolean(boostStyle) || hasOwnWardrobe),
    now: nowMs,
  };
}

// ---------------------------------------------------------------------------
// Scoring
// ---------------------------------------------------------------------------

const WEIGHT_LABELS = {
  style: { en: 'Style', zh: '風格' },
  colour: { en: 'Colour', zh: '顏色' },
  occasion: { en: 'Occasion', zh: '場合' },
  budget: { en: 'Budget', zh: '預算' },
  wardrobe: { en: 'Wardrobe', zh: '衣櫃' },
  behaviour: { en: 'Behaviour', zh: '行為' },
  feedback: { en: 'Not for me', zh: '不感興趣' },
};

function priceHkd(product) {
  return Math.round(Number(product.price || 0) * HKD_PER_USD);
}

function wardrobeCounts(products, wardrobeIds) {
  const map = new Map();
  if (!products) return map;
  const owned = new Set(wardrobeIds || []);
  for (const p of products) {
    if (owned.has(p.id)) map.set(p.subcategory, (map.get(p.subcategory) || 0) + 1);
  }
  return map;
}

/**
 * Score one product. Returns { total, parts, excluded, owned }.
 * `parts` always sums to `total` for non-excluded items.
 * `ctx` may carry { wardrobeBySubcat: Map, penaltySubcats: Set }.
 */
export function scoreProduct(product, profile, ctx = {}) {
  const p = product;
  const profileStyles = (profile.styles || []).map((s) => String(s).toLowerCase());
  // --- style (30)
  const pStyles = (p.style || []);
  const matchedStyles = pStyles.filter((s) => profileStyles.includes(String(s).toLowerCase()));
  const stylePts = pStyles.length ? Math.round(SPS_WEIGHTS.style * matchedStyles.length / pStyles.length) : 0;

  // --- colour (20); avoid families excluded
  const pFam = colourFamily(p.colorName);
  const colourKey = String(p.colorName || '').trim().toLowerCase();
  const isAvoid = (profile.avoidFamilies && profile.avoidFamilies.has(pFam)) ||
    (profile.avoidFamilies && profile.avoidFamilies.has(colourKey));
  if (isAvoid) {
    return { total: 0, parts: [], excluded: 'avoid', owned: false };
  }
  let colourPts = 0;
  let colourMode = 'none';
  if (profile.likedFamilies && profile.likedFamilies.exact.has(colourKey)) {
    colourPts = SPS_WEIGHTS.colour; colourMode = 'exact';
  } else if (profile.likedFamilies && profile.likedFamilies.families.has(pFam)) {
    colourPts = 12; colourMode = 'family';
  } else if (NEUTRAL_FAMILIES.has(pFam)) {
    colourPts = 8; colourMode = 'neutral';
  }

  // --- occasion (15)
  const occ = occasionMatch(p, profile.occasionGroups || new Set());
  const occasionPts = occ.matchedGroups.length ? SPS_WEIGHTS.occasion : 0;

  // --- budget (10): HKD
  const hkd = priceHkd(p);
  let budgetPts = 0;
  let budgetMode = 'none';
  if (profile.budget) {
    const { min, max } = profile.budget;
    if (hkd >= min && hkd <= max) { budgetPts = SPS_WEIGHTS.budget; budgetMode = 'in'; }
    else if (hkd >= min * 0.85 && hkd <= max * 1.15) { budgetPts = 5; budgetMode = 'near'; }
  }

  // --- wardrobe (10)
  const owned = (profile.wardrobeIds || []).includes(p.id);
  if (owned) {
    return { total: 0, parts: [], excluded: 'owned', owned: true };
  }
  const wMap = ctx.wardrobeBySubcat || wardrobeCounts(null, []);
  const ownedInSub = wMap.get(p.subcategory) || 0;
  const wardrobePts = ownedInSub === 0 ? SPS_WEIGHTS.wardrobe : ownedInSub === 1 ? 5 : 0;

  // --- behaviour (15)
  const rawPts = (profile.attentionPoints && profile.attentionPoints.get(p.id)) || 0;
  const effPts = Math.min(MAX_ATTENTION_POINTS, rawPts);
  const behaviourPts = Math.round(SPS_WEIGHTS.behaviour * Math.min(1, effPts / MAX_ATTENTION_POINTS));

  // --- feedback penalty (only when the account marked something "not for me")
  const penaltySubcats = ctx.penaltySubcats || new Set();
  let penaltyPts = 0;
  if (penaltySubcats.has(p.subcategory)) penaltyPts = -FEEDBACK_PENALTY;

  const parts = [
    {
      key: 'style', label: WEIGHT_LABELS.style, points: stylePts, max: SPS_WEIGHTS.style,
      detail: styleDetail(p, matchedStyles, stylePts),
    },
    {
      key: 'colour', label: WEIGHT_LABELS.colour, points: colourPts, max: SPS_WEIGHTS.colour,
      detail: colourDetail(p, profile, colourMode, colourPts),
    },
    {
      key: 'occasion', label: WEIGHT_LABELS.occasion, points: occasionPts, max: SPS_WEIGHTS.occasion,
      detail: occasionDetail(p, occ, occasionPts),
    },
    {
      key: 'budget', label: WEIGHT_LABELS.budget, points: budgetPts, max: SPS_WEIGHTS.budget,
      detail: budgetDetail(hkd, profile.budget, budgetMode),
    },
    {
      key: 'wardrobe', label: WEIGHT_LABELS.wardrobe, points: wardrobePts, max: SPS_WEIGHTS.wardrobe,
      detail: wardrobeDetail(p, ownedInSub, wardrobePts),
    },
    {
      key: 'behaviour', label: WEIGHT_LABELS.behaviour, points: behaviourPts, max: SPS_WEIGHTS.behaviour,
      detail: behaviourDetail(p, profile.attentionCounts && profile.attentionCounts.get(p.id), effPts, behaviourPts),
    },
  ];
  if (penaltyPts) {
    parts.push({
      key: 'feedback', label: WEIGHT_LABELS.feedback, points: penaltyPts, max: 0,
      detail: {
        en: 'You marked a similar item as “not for me”.',
        zh: '你之前將同類單品標示為「不感興趣」。',
      },
    });
  }
  const total = Math.max(0, parts.reduce((sum, x) => sum + x.points, 0));
  return { total, parts, excluded: null, owned: false };
}

function styleDetail(p, matched, pts) {
  if (!matched.length) {
    return { en: `None of your styles match this item's ${(p.style || []).join(' / ') || 'tags'}.`, zh: '呢件單品嘅風格標籤同你揀嘅唔吻合。' };
  }
  return {
    en: `You chose ${matched.join(' + ')} — matches ${matched.length} of ${(p.style || []).length} style tags.`,
    zh: `你揀咗 ${matched.join(' + ')} — 吻合 ${(p.style || []).length} 個風格標籤之中嘅 ${matched.length} 個。`,
  };
}

function colourDetail(p, profile, mode, pts) {
  const name = p.colorName || 'This colour';
  if (mode === 'exact') return { en: `${name} is on your palette.`, zh: `${name} 係你嘅色系。` };
  if (mode === 'family') return { en: `${name} is in a colour family you like.`, zh: `${name} 屬於你鍾意嘅色系。` };
  if (mode === 'neutral') return { en: `${name} is a neutral — easy to pair.`, zh: `${name} 係中性色，容易配搭。` };
  return { en: `${name} is not on your palette yet.`, zh: `${name} 未喺你嘅色系入面。` };
}

function occasionDetail(p, occ, pts) {
  if (!occ.matched.length) {
    return { en: `Not tagged for your occasions (${(p.occasion || []).join(' / ') || '—'}).`, zh: '呢件單品嘅場合標籤唔喺你揀嘅場合入面。' };
  }
  return {
    en: `Tagged ${occ.matched.join(', ')} — one of your occasions.`,
    zh: `標籤係 ${occ.matched.join('、')} — 係你揀嘅場合之一。`,
  };
}

function budgetDetail(hkd, budget, mode) {
  if (!budget) return { en: 'No budget set — add one to sharpen the ranking.', zh: '未設定預算 — 設定後排序會更準。' };
  const range = `HK$${Math.round(budget.min).toLocaleString('en-US')}–${Math.round(budget.max).toLocaleString('en-US')}`;
  if (mode === 'in') return { en: `HK$${hkd.toLocaleString('en-US')} fits your ${range} budget.`, zh: `HK$${hkd.toLocaleString('en-US')} 喺你 ${range} 預算之內。` };
  if (mode === 'near') return { en: `HK$${hkd.toLocaleString('en-US')} is just outside your ${range} budget.`, zh: `HK$${hkd.toLocaleString('en-US')} 啱啱超出你 ${range} 預算少少。` };
  return { en: `HK$${hkd.toLocaleString('en-US')} is outside your ${range} budget.`, zh: `HK$${hkd.toLocaleString('en-US')} 超出你 ${range} 預算。` };
}

function wardrobeDetail(p, ownedInSub, pts) {
  const sub = p.subcategory || 'item';
  if (ownedInSub === 0) return { en: `You own no ${sub} — this fills a gap.`, zh: `你未有 ${sub} — 呢件啱啱補位。` };
  if (ownedInSub === 1) return { en: `You own one ${sub}; this is another option.`, zh: `你已有一件 ${sub}，呢件可以多一個選擇。` };
  return { en: `You already have ${ownedInSub} ${sub} items.`, zh: `你已經有 ${ownedInSub} 件 ${sub}。` };
}

function behaviourDetail(p, counts, effPts, pts) {
  if (!counts || !effPts) return { en: 'No recent views or saves for this item.', zh: '最近未睇過或收藏呢件。' };
  const bits = [];
  if (counts.view) bits.push(`viewed ${counts.view}×`);
  if (counts.save) bits.push(`saved ${counts.save}×`);
  if (counts.search) bits.push(`searched ${counts.search}×`);
  const en = `You ${bits.join(', ')} recently.`;
  const zhBits = [];
  if (counts.view) zhBits.push(`睇過 ${counts.view} 次`);
  if (counts.save) zhBits.push(`收藏 ${counts.save} 次`);
  if (counts.search) zhBits.push(`搜尋 ${counts.search} 次`);
  return { en, zh: `你最近${zhBits.join('、')}。` };
}

// ---------------------------------------------------------------------------
// Reasons (bilingual strings built from the same breakdown)
// ---------------------------------------------------------------------------

export function reasonsFor(scored, profile, product = null) {
  const out = [];
  const parts = scored.parts || [];
  const byKey = Object.fromEntries(parts.map((x) => [x.key, x]));
  const style = byKey.style; const colour = byKey.colour; const occasion = byKey.occasion;
  const budget = byKey.budget; const wardrobe = byKey.wardrobe; const behaviour = byKey.behaviour;

  if (style && style.points > 0) {
    const wanted = (profile.styles || []).map((s) => String(s).toLowerCase());
    const fromProduct = product && Array.isArray(product.style)
      ? product.style.filter((s) => wanted.includes(String(s).toLowerCase())) : [];
    const matched = fromProduct.length
      ? fromProduct.join(' + ')
      : ((style.detail && style.detail.en.match(/You chose ([^.]+?) —/)?.[1]) || 'your styles');
    out.push({ key: 'style', en: `Because you chose ${matched}.`, zh: `因為你揀咗 ${matched}。` });
  }
  if (colour && colour.points > 0) {
    out.push({ key: 'colour', en: colour.detail.en.replace(/\.$/, '.'), zh: colour.detail.zh });
  }
  if (occasion && occasion.points > 0) {
    out.push({ key: 'occasion', en: occasion.detail.en, zh: occasion.detail.zh });
  }
  if (budget && budget.points > 0) {
    out.push({ key: 'budget', en: budget.detail.en, zh: budget.detail.zh });
  }
  if (wardrobe && wardrobe.points === SPS_WEIGHTS.wardrobe) {
    out.push({ key: 'wardrobe', en: wardrobe.detail.en, zh: wardrobe.detail.zh });
  }
  if (behaviour && behaviour.points > 0) {
    out.push({ key: 'behaviour', en: behaviour.detail.en, zh: behaviour.detail.zh });
  }
  if (profile.wheelBoost) {
    out.push({
      key: 'wheel', en: `Because the wheel added ${profile.wheelBoost}.`, zh: `因為輪盤加咗 ${profile.wheelBoost}。`,
    });
  }
  if (scored && scored.penaltyApplied) {
    out.push({ key: 'feedback', en: 'Hidden lower after “not for me”.', zh: '你標示過「不感興趣」，所以排後咗。' });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Ordering helpers
// ---------------------------------------------------------------------------

export function popularOrder(products) {
  return [...products].sort((a, b) => {
    const sa = (a.rating || 0) * Math.log((a.reviews || 0) + 1);
    const sb = (b.rating || 0) * Math.log((b.reviews || 0) + 1);
    return sb - sa || String(a.id).localeCompare(String(b.id));
  });
}

export function catalogueOrder(products) {
  return [...products].sort((a, b) => String(a.id).localeCompare(String(b.id)));
}

function diversitySelect(sorted, limit) {
  // Curated top lists (Home / reveal): at most 2 items per subcategory in the top 5.
  // Long lists (Shop, limit > 10) stay strictly score-ordered.
  if (limit > 10) return sorted.slice(0, limit);
  const top = [];
  const rest = [];
  const counts = new Map();
  for (const item of sorted) {
    const sub = item.product.subcategory || '';
    if (top.length < Math.min(DIVERSITY_TOP, limit) && (counts.get(sub) || 0) < DIVERSITY_MAX_PER_SUBCATEGORY) {
      top.push(item);
      counts.set(sub, (counts.get(sub) || 0) + 1);
    } else {
      rest.push(item);
    }
  }
  const out = [...top];
  for (const item of rest) {
    if (out.length >= limit) break;
    out.push(item);
  }
  return out;
}

/**
 * Rank the catalogue for a profile.
 * options: { limit = 5, scope = 'home', compare = false, defaultIds = null }
 * -> { items, hidden, before, after, boost, coldStart, profile }
 */
export function rankProducts(products, profile, options = {}) {
  const { limit = 5, compare = false, defaultIds = null } = options;
  const list = Array.isArray(products) ? products : [];
  // Cold start: no answers, no behaviour, no wheel boost, no wardrobe of the
  // shopper's own. Show Popular, and do NOT hide items for avoided colours or
  // the shared demo wardrobe — nothing has been claimed about this shopper yet.
  if (profile.coldStart) {
    const pop = popularOrder(list);
    const chosen = limit >= list.length ? pop : pop.slice(0, Math.max(0, limit));
    const items = chosen.map(mapItemCold(profile));
    return {
      items,
      hidden: { count: 0, ids: [], colours: [] },
      owned: { count: 0, ids: [] },
      before: defaultIds || catalogueOrder(list).map((p) => p.id),
      after: items.map((x) => x.id),
      boost: null,
      mode: 'popular',
      coldStart: true,
      profile: profileSummary(profile),
    };
  }
  const wardrobeBySubcat = wardrobeCounts(list, profile.wardrobeIds || []);
  const penaltySubcats = new Set();
  if (profile.notForMe && profile.notForMe.length) {
    const ids = new Set(profile.notForMe);
    for (const p of list) if (ids.has(p.id)) penaltySubcats.add(p.subcategory);
  }
  const ctx = { wardrobeBySubcat, penaltySubcats };

  const hiddenIds = [];
  const hiddenColours = new Set();
  const ownedIds = [];
  const scored = [];
  for (const p of list) {
    const res = scoreProduct(p, profile, ctx);
    if (res.excluded === 'avoid') {
      hiddenIds.push(p.id);
      hiddenColours.add(p.colour || p.colorName);
      continue;
    }
    if (res.excluded === 'owned') { ownedIds.push(p.id); continue; }
    const penaltyApplied = penaltySubcats.has(p.subcategory);
    const item = { product: p, score: res, penaltyApplied };
    scored.push(item);
  }

  scored.sort((a, b) => b.score.total - a.score.total
    || (b.product.rating || 0) - (a.product.rating || 0)
    || String(a.product.id).localeCompare(String(b.product.id)));

  const selected = diversitySelect(scored, Math.max(limit, 0));

  const mapItem = (item, idx) => ({
    ...item.product,
    match: item.score.total,
    rank: idx + 1,
    breakdown: item.score.parts,
    reasons: reasonsFor({ ...item.score, penaltyApplied: item.penaltyApplied }, profile, item.product),
  });

  const items = selected.map((item, idx) => ({ ...mapItem(item, idx), rank: idx + 1 }));
  const before = defaultIds || catalogueOrder(list).map((p) => p.id);
  const after = items.map((x) => x.id);

  // Wheel-boost comparison: ranking without the wheel boost vs with it.
  let boost = null;
  if (profile.wheelBoost) {
    const base = buildProfileFromProfile(profile);
    const baseScored = [];
    for (const p of list) {
      const res = scoreProduct(p, base, ctx);
      if (res.excluded) continue;
      baseScored.push({ product: p, score: res });
    }
    baseScored.sort((a, b) => b.score.total - a.score.total
      || (b.product.rating || 0) - (a.product.rating || 0)
      || String(a.product.id).localeCompare(String(b.product.id)));
    // Full strict order (no diversity guard) so every rank movement is visible.
    const baseAll = baseScored.map((x) => x.product.id);
    const withAll = scored.map((x) => x.product.id);
    const moved = [];
    for (const id of withAll) {
      const from = baseAll.indexOf(id);
      const to = withAll.indexOf(id);
      if (from !== -1 && to !== -1 && from !== to) moved.push({ id, from: from + 1, to: to + 1 });
    }
    moved.sort((a, b) => (b.from - b.to) - (a.from - a.to));
    boost = {
      style: profile.wheelBoost,
      // before/after for the curated top list (same diversity guard as `items`)
      before: diversitySelect(baseScored, Math.max(limit, 0)).map((x) => x.product.id),
      after: items.map((x) => x.id),
      moved,
    };
  }

  return {
    items,
    hidden: { count: hiddenIds.length, ids: hiddenIds, colours: [...hiddenColours] },
    owned: { count: ownedIds.length, ids: ownedIds },
    before,
    after,
    boost,
    mode: profile.coldStart ? 'popular' : 'sps',
    coldStart: profile.coldStart,
    profile: profileSummary(profile),
  };
}

function mapItemCold(profile) {
  return (p, idx) => ({
    ...p,
    match: null,
    rank: idx + 1,
    breakdown: [],
    reasons: [{
      key: 'cold-start',
      en: 'Popular pick — answer the 10 questions to make this list yours.',
      zh: '熱門選擇 — 答 10 題就會按你口味排序。',
    }],
  });
}

function buildProfileFromProfile(profile) {
  return { ...profile, wheelBoost: null, styles: (profile.ownStyles || profile.styles || []).slice() };
}

export function profileSummary(profile) {
  return {
    styles: profile.styles || [],
    colours: profile.colours || [],
    avoidColours: profile.avoidColours || [],
    occasions: profile.occasions || [],
    budget: profile.budget || null,
    wheelBoost: profile.wheelBoost || null,
    wardrobeCount: (profile.wardrobeIds || []).length,
    attentionCount: profile.attentionPoints ? profile.attentionPoints.size : 0,
    hasAnswers: Boolean(profile.hasAnswers),
    coldStart: Boolean(profile.coldStart),
  };
}

/**
 * Convenience helper for callers that hold the raw per-account state:
 * rankForAccount(products, { onboarding, preferences, profile, attention, now }, opts)
 */
export function rankForAccount(products, state = {}, options = {}) {
  const profile = buildProfile(state);
  return rankProducts(products, profile, options);
}

export default {
  SPS_WEIGHTS, colourFamily, colourFamilies, occasionGroupsFor, buildProfile, scoreProduct,
  reasonsFor, rankProducts, rankForAccount, popularOrder, catalogueOrder, profileSummary,
  BOOST_STYLES, HKD_PER_USD, FEEDBACK_PENALTY,
};
