// tools/test_recommendation.mjs — unit tests for the pure SPS scorer (lib/recommend.js).
// Run: node tools/test_recommendation.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildProfile, rankProducts, scoreProduct, reasonsFor, colourFamily, occasionGroupsFor,
  popularOrder, SPS_WEIGHTS, HKD_PER_USD, FEEDBACK_PENALTY,
} from '../lib/recommend.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const products = JSON.parse(readFileSync(join(ROOT, 'data', 'products.json'), 'utf8'));
const byId = Object.fromEntries(products.map((p) => [p.id, p]));
const demoProfile = JSON.parse(readFileSync(join(ROOT, 'data', 'profile.json'), 'utf8'));

const NOW = Date.parse('2026-12-16T12:00:00Z');
const H = 3600 * 1000;
const ago = (hours) => new Date(NOW - hours * H).toISOString();

const fails = [];
function check(name, ok, detail = '') {
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(52)} ${detail}`);
  if (!ok) fails.push(name);
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---- persona fixtures (same as plan §4.3) --------------------------------
const chloe = {
  onboarding: {
    styles: ['Minimal', 'Smart Casual', 'Classic'],
    colours: ['Navy Blue', 'Beige', 'White', 'Grey'],
    avoidColours: ['Pink', 'Coral', 'Red'],
    occasions: ['Work', 'Weekend', 'Dinner'],
    budget: { min: 300, max: 1500 },
    categories: ['Apparel', 'Footwear'],
    pairs: [{ winner: 'p004', loser: 'p007' }],
  },
  preferences: { wardrobeIds: ['p005', 'p010', 'p014', 'p008', 'p074'] },
  attention: [
    { kind: 'view', productId: 'p069', at: ago(20) },
    { kind: 'view', productId: 'p069', at: ago(4) },
    { kind: 'view', productId: 'p073', at: ago(30) },
    { kind: 'view', productId: 'p009', at: ago(9) },
    { kind: 'save', productId: 'p069', at: ago(2) },
    { kind: 'search', query: 'trench coat', at: ago(26) },
    { kind: 'search', query: 'work shirt', at: ago(22) },
  ],
};
const marco = {
  onboarding: {
    styles: ['Street', 'Sporty', 'Casual'],
    colours: ['Black', 'Navy Blue', 'Grey', 'Olive'],
    avoidColours: ['Beige', 'Cream', 'Pink'],
    occasions: ['Weekend', 'Outdoor', 'Gym'],
    budget: { min: 150, max: 800 },
    categories: ['Apparel'],
  },
  preferences: { wardrobeIds: ['p056', 'p057', 'p014', 'p039', 'p059'] },
  attention: [
    { kind: 'view', productId: 'p063', at: ago(10) },
    { kind: 'view', productId: 'p063', at: ago(3) },
    { kind: 'view', productId: 'p064', at: ago(12) },
    { kind: 'view', productId: 'p064', at: ago(5) },
    { kind: 'view', productId: 'p039', at: ago(8) },
    { kind: 'save', productId: 'p064', at: ago(1) },
    { kind: 'search', query: 'hoodie', at: ago(14) },
    { kind: 'search', query: 'track pants', at: ago(11) },
  ],
};

const pChloe = buildProfile({ ...chloe, profile: demoProfile, now: NOW });
const pMarco = buildProfile({ ...marco, profile: demoProfile, now: NOW });

// ===========================================================================
console.log('\n== colour families & occasion groups ==');
check('Navy Blue -> blue', colourFamily('Navy Blue') === 'blue');
check('Cream -> cream', colourFamily('Cream') === 'cream');
check('Maroon -> red', colourFamily('Maroon') === 'red');
check('Coral -> coral', colourFamily('Coral') === 'coral');
check('Grey Melange -> grey', colourFamily('Grey Melange') === 'grey');
check('Charcoal -> charcoal', colourFamily('Charcoal') === 'charcoal');
check('occasionGroupsFor exported', typeof occasionGroupsFor === 'function');
const g = pChloe.occasionGroups;
check('Work maps to work group', g.has('work'));
check('Weekend maps to weekend group', g.has('weekend'));
check('Dinner maps to dinner group', g.has('dinner'));

// ===========================================================================
console.log('\n== worked example — Person A (Chloe) ==');
const scoreOf = (prof, id) => scoreProduct(byId[id], prof, { wardrobeBySubcat: new Map([['Shirt', 1], ['Trousers', 2], ['Shoes', 1], ['Jacket', 1], ['Sweatshirt', 0]]) });
const a = (id) => scoreProduct(byId[id], pChloe, { wardrobeBySubcat: new Map([['Shirt', 1], ['Trousers', 2], ['Shoes', 1], ['Jacket', 1], ['Sweater', 0], ['Dress', 0], ['Bag', 0]]) });
const ra = (id) => a(id).total;
check('p073 Navy Oxford Shirt = 83', ra('p073') === 83, `got ${ra('p073')}`);
check('p069 Cream Trench Coat = 81', ra('p069') === 81, `got ${ra('p069')}`);
check('p013 Leather Loafers = 68', ra('p013') === 68, `got ${ra('p013')}`);
check('p071 Blue Knit Sweater = 62', ra('p071') === 62, `got ${ra('p071')}`);
check('p065 Black Midi Dress = 58', ra('p065') === 58, `got ${ra('p065')}`);
check('p068 Grey Dress = 70 (exact grey + classic)', ra('p068') === 70, `got ${ra('p068')}`);
check('p006 Charcoal sweater = 50 (charcoal not neutral)', ra('p006') === 50, `got ${ra('p006')}`);
check('p004 Off White shirt = 57 (white family)', ra('p004') === 57, `got ${ra('p004')}`);
check('p073 breakdown sums to total', a('p073').parts.reduce((s, x) => s + x.points, 0) === 83);
check('p073 breakdown has 6 components', a('p073').parts.length === 6, a('p073').parts.map((x) => x.key).join(','));
check('p073 reasons quote the chosen styles', reasonsFor(a('p073'), pChloe, byId.p073).some((r) => r.en.includes('Because you chose')));
check('avoided colours excluded', ['p001', 'p003', 'p023', 'p025', 'p075'].every((id) => a(id).excluded === 'avoid'),
  ['p001', 'p003', 'p023', 'p025', 'p075'].map((id) => `${id}:${a(id).excluded}`).join(' '));
check('owned items excluded', ['p005', 'p010', 'p014', 'p008', 'p074'].every((id) => a(id).excluded === 'owned'));

// ===========================================================================
console.log('\n== worked example — Person B (Marco) ==');
const b = (id) => scoreProduct(byId[id], pMarco, { wardrobeBySubcat: new Map([['Tshirt', 1], ['Jeans', 1], ['Shoes', 1], ['Fleece', 1], ['Shorts', 1], ['Sweatshirt', 0], ['Track Pants', 0]]) });
const rb = (id) => b(id).total;
check('p064 Blue hoodie = 90', rb('p064') === 90, `got ${rb('p064')}`);
check('p063 Grey hoodie = 90', rb('p063') === 90, `got ${rb('p063')}`);
check('p055 Grey tee = 80', rb('p055') === 80, `got ${rb('p055')}`);
check('p060 Grey shorts = 80', rb('p060') === 80, `got ${rb('p060')}`);
check('p058 Black jeans = 65', rb('p058') === 65, `got ${rb('p058')}`);
check('p117 Black track pants = 70', rb('p117') === 70, `got ${rb('p117')}`);
check('p119 Navy track pants = 70', rb('p119') === 70, `got ${rb('p119')}`);
check('p103 Grey jacket = 45 (budget near band)', rb('p103') === 45, `got ${rb('p103')}`);
check('Marco avoids Beige/Cream/Pink', ['p076', 'p069', 'p079', 'p121'].every((id) => b(id).excluded === 'avoid'),
  ['p076', 'p069', 'p079', 'p121'].map((id) => `${id}:${b(id).excluded}`).join(' '));
check('Marco owns p056/p057/p059/p039/p014', ['p056', 'p057', 'p059', 'p039', 'p014'].every((id) => b(id).excluded === 'owned'));

// ===========================================================================
console.log('\n== full ranking, invariants, determinism ==');
const rA = rankProducts(products, pChloe, { limit: 5, compare: true });
const rB = rankProducts(products, pMarco, { limit: 5, compare: true });
const topA = rA.items.map((x) => x.id);
const topB = rB.items.map((x) => x.id);
console.log('   A top5:', rA.items.map((x) => `${x.id}:${x.match}`).join('  '));
console.log('   B top5:', rB.items.map((x) => `${x.id}:${x.match}`).join('  '));
check('A and B top5 differ by at least 3', topA.filter((id) => !topB.includes(id)).length >= 3, `A∩B=${topA.filter((id) => topB.includes(id)).join(',') || 'none'}`);
check('A top5 avoids avoided colours', topA.every((id) => !['p001', 'p003', 'p023', 'p025', 'p075'].includes(id)));
check('B top5 avoids avoided colours', topB.every((id) => !['p076', 'p069', 'p079', 'p121'].includes(id)));
check('A hidden count is reported', rA.hidden.count >= 15, `${rA.hidden.count} hidden: ${rA.hidden.ids.slice(0, 6).join(',')}…`);
check('A hidden includes maroon/pink/red items', ['p001', 'p003', 'p075', 'p079'].every((id) => rA.hidden.ids.includes(id)));
check('every item carries a breakdown + reasons', rA.items.every((x) => Array.isArray(x.breakdown) && x.breakdown.length === 6 && x.reasons.length >= 2));
check('breakdown sums to match for every item', rA.items.every((x) => x.breakdown.reduce((s, p) => s + p.points, 0) === x.match));
check('top 5 respects diversity guard (max 2 per subcategory)',
  [...new Set(topA.map((id) => byId[id].subcategory))].every((sub) => topA.filter((id) => byId[id].subcategory === sub).length <= 2) &&
  [...new Set(topB.map((id) => byId[id].subcategory))].every((sub) => topB.filter((id) => byId[id].subcategory === sub).length <= 2),
  `A subs=${topA.map((id) => byId[id].subcategory).join('/')} B subs=${topB.map((id) => byId[id].subcategory).join('/')}`);
check('before is the default catalogue order', eq(rA.before.slice(0, 3), ['p001', 'p002', 'p003']));
check('after equals the returned top 5', eq(rA.after, topA));
check('A items exclude owned items', !rA.items.some((x) => ['p005', 'p010', 'p014', 'p008', 'p074'].includes(x.id)));
const rA2 = rankProducts(products, pChloe, { limit: 5 });
check('deterministic: same inputs -> same order & scores', eq(rA.items.map((x) => [x.id, x.match]), rA2.items.map((x) => [x.id, x.match])));

// sum invariant on the full catalogue (non-excluded)
let invariantOk = true; let scoredCount = 0;
for (const p of products) {
  const s = scoreProduct(p, pChloe, { wardrobeBySubcat: new Map() });
  if (s.excluded) continue;
  scoredCount += 1;
  if (s.parts.reduce((x, y) => x + y.points, 0) !== s.total) invariantOk = false;
}
check('sum(parts) === total for all scored items (107 catalogue)', invariantOk, `${scoredCount} scored`);

// speed
const t0 = performance.now();
for (let i = 0; i < 25; i++) rankProducts(products, pChloe, { limit: 60 });
const avg = (performance.now() - t0) / 25;
check('SPS ranks 107 items in < 25 ms', avg < 25, `${avg.toFixed(2)} ms / ranking`);

// ===========================================================================
console.log('\n== wheel boost ==');
const boosted = buildProfile({ ...chloe, preferences: { ...chloe.preferences, wheelBoost: { style: 'Sporty', at: ago(1) } }, profile: demoProfile, now: NOW });
const rBoost = rankProducts(products, boosted, { limit: 5, compare: true });
const rBase = rankProducts(products, pChloe, { limit: 5 });
check('boost adds Sporty to styles', boosted.styles.includes('Sporty'));
check('Sporty item p007 rises with boost', scoreProduct(byId.p007, boosted).total > scoreProduct(byId.p007, pChloe).total,
  `${scoreProduct(byId.p007, pChloe).total} -> ${scoreProduct(byId.p007, boosted).total}`);
check('boost comparison reports movement', JSON.stringify(rBoost.boost.before) !== JSON.stringify(rBoost.boost.after) || rBoost.boost.moved.length > 0,
  `top5 ${rBoost.boost.before.join(',')} -> ${rBoost.boost.after.join(',')}; ${rBoost.boost.moved.length} moved`);
check('boost moves items up (movers reported)', rBoost.boost.moved.some((m) => m.to < m.from) && rBoost.boost.moved.length > 0,
  `top movers: ${rBoost.boost.moved.slice(0, 3).map((m) => `${m.id} ${m.from}->${m.to}`).join(', ')}`);
const p007mv = rBoost.boost.moved.find((m) => m.id === 'p007');
check('Sporty p007 moves up after the boost', Boolean(p007mv) && p007mv.to < p007mv.from,
  p007mv ? `${p007mv.from} -> ${p007mv.to}` : 'not moved');
check('boost reason cites the wheel', rBoost.items.some((x) => x.reasons.some((r) => r.en.includes('wheel added Sporty'))));
check('wheel boost lift is the style term only', scoreProduct(byId.p007, boosted).total - scoreProduct(byId.p007, pChloe).total === 15,
  `${scoreProduct(byId.p007, boosted).total - scoreProduct(byId.p007, pChloe).total}`);

// ===========================================================================
console.log('\n== "not for me" feedback ==');
const feedback = { ...chloe, preferences: { ...chloe.preferences, feedback: { notForMe: ['p073'] } } };
const pFb = buildProfile({ ...feedback, profile: demoProfile, now: NOW });
const rFb = rankProducts(products, pFb, { limit: 107 });
const p073fb = rFb.items.find((x) => x.id === 'p073');
check('not-for-me deducts the subcategory penalty', p073fb && p073fb.match === 83 - FEEDBACK_PENALTY, `p073=${p073fb && p073fb.match}`);
check('not-for-me item carries feedback reason', p073fb && p073fb.reasons.some((r) => r.key === 'feedback'));
check('not-for-me changes the top 5', !eq(rFb.items.slice(0, 5).map((x) => x.id), topA), `${rFb.items.slice(0, 5).map((x) => x.id).join(',')}`);
const p004fb = rFb.items.find((x) => x.id === 'p004');
check('shirt p004 is penalised too (same subcategory)', p004fb && p004fb.match === 57 - FEEDBACK_PENALTY, `p004=${p004fb && p004fb.match}`);

// ===========================================================================
console.log('\n== cold start ==');
const pCold = buildProfile({ onboarding: {}, preferences: {}, profile: null, attention: [], now: NOW });
check('empty profile is cold start', pCold.coldStart === true);
const rCold = rankProducts(products, pCold, { limit: 5 });
check('cold start returns the popular list', rCold.mode === 'popular' && rCold.coldStart === true);
check('cold start has no fake match scores', rCold.items.every((x) => x.match === null));
check('cold start explains itself', rCold.items[0].reasons[0].key === 'cold-start');
const pop = popularOrder(products).slice(0, 5).map((p) => p.id);
check('cold start order is rating-weighted popularity', eq(rCold.items.map((x) => x.id), pop), pop.join(','));

// ===========================================================================
console.log('\n== edge cases: budget & colour modes ==');
const mk = (price, extra = {}) => ({ ...byId.p073, id: 'px', price, ...extra });
const budgetOf = (price, budget = { min: 300, max: 1500 }) => {
  const prof = buildProfile({ onboarding: { ...chloe.onboarding, budget }, preferences: {}, profile: null, now: NOW });
  return scoreProduct(mk(price), prof).parts.find((x) => x.key === 'budget').points;
};
check('budget: inside range -> 10', budgetOf(300 / HKD_PER_USD) === 10);
check('budget: +15% edge -> 5', budgetOf((1500 * 1.14) / HKD_PER_USD) === 5);
check('budget: over +15% -> 0', budgetOf((1500 * 1.2) / HKD_PER_USD) === 0);
const colourPts = (colour) => {
  const prof = buildProfile({ onboarding: { ...chloe.onboarding }, preferences: {}, profile: null, now: NOW });
  const scored = scoreProduct(mk(69, { colorName: colour, color: '#888888' }), prof);
  return scored.excluded === 'avoid' ? 'avoid' : scored.parts.find((x) => x.key === 'colour').points;
};
check('colour: exact palette -> 20', colourPts('Navy Blue') === 20);
check('colour: family -> 12', colourPts('Sky Blue') === 12);
check('colour: neutral -> 8', colourPts('Cream') === 8);
check('colour: other -> 0', colourPts('Purple') === 0);
check('avoid colour excludes instead of scoring', colourPts('Pink') === 'avoid', String(colourPts('Pink')));

// ===========================================================================
console.log('\n== occasion groups ==');
const occScore = (userOcc, productOcc) => {
  const prof = buildProfile({ onboarding: { ...chloe.onboarding, occasions: userOcc }, preferences: {}, profile: null, now: NOW });
  return scoreProduct(mk(69, { occasion: productOcc }), prof).parts.find((x) => x.key === 'occasion').points;
};
check('Work matches Office', occScore(['Work'], ['Office', 'Casual']) === 15);
check('Weekend matches Casual', occScore(['Weekend'], ['Casual']) === 15);
check('Travel matches Outdoor/Ski', occScore(['Travel'], ['Ski', 'Outdoor']) === 15);
check('Party matches Party', occScore(['Party'], ['Party', 'Date']) === 15);
check('unrelated occasion -> 0', occScore(['Gym'], ['Work', 'Dinner']) === 0);

// ===========================================================================
console.log('\n== reasons & structure ==');
const why = reasonsFor(a('p073'), pChloe, byId.p073);
check('reasons are bilingual', why.every((r) => r.en && r.zh));
check('style reason quotes the chosen styles', why.some((r) => r.en.includes('Minimal + Smart Casual + Classic') || r.en.includes('Smart Casual + Classic')));
check('breakdown labels are bilingual', a('p073').parts.every((x) => x.label.en && x.label.zh && x.detail.en && x.detail.zh));
check('every reason key is known', why.every((r) => ['style', 'colour', 'occasion', 'budget', 'wardrobe', 'behaviour', 'wheel', 'feedback', 'cold-start'].includes(r.key)));

console.log(fails.length ? `\nFAILURES (${fails.length}): ${fails.join(', ')}` : '\nALL RECOMMENDATION CHECKS PASSED');
process.exit(fails.length ? 1 : 0);
