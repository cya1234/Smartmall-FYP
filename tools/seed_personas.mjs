// tools/seed_personas.mjs — seed the two demo personas (Chloe / Marco) for the 8 Jan demo.
//
// Idempotent: logs in if the account already exists, resets the personalisation layer,
// then re-applies onboarding answers, wardrobe overlay and recent attention so the
// SPS fixtures (Chloe top-5 vs Marco top-5) hold on every run.
//
// Run:  node tools/seed_personas.mjs
//       node tools/seed_personas.mjs --base http://127.0.0.1:3000
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const argBase = process.argv.indexOf('--base');
const BASE = argBase >= 0 ? process.argv[argBase + 1] : (process.env.SM_BASE || 'http://127.0.0.1:3000');
const PASSWORD = 'DemoPersona1234';

const CHLOE = {
  email: 'chloe@smartmall.demo', name: 'Chloe Chan', short: 'Chloe',
  onboarding: {
    categories: ['Apparel', 'Footwear'],
    styles: ['Minimal', 'Smart Casual', 'Classic'],
    colours: ['Navy Blue', 'Beige', 'White', 'Grey'],
    avoidColours: ['Pink', 'Coral', 'Red'],
    occasions: ['Work', 'Weekend', 'Dinner'],
    materials: ['Cotton', 'Linen'],
    budget: { min: 300, max: 1500 },
    pairs: [{ winner: 'p004', loser: 'p007' }],
  },
  wardrobeIds: ['p005', 'p010', 'p014', 'p008', 'p074'],
  attention: [
    ['view', 'p069'], ['view', 'p069'], ['view', 'p073'], ['view', 'p009'], ['save', 'p069'],
    ['search', null, 'trench coat'], ['search', null, 'work shirt'],
  ],
  wheel: true,
};

const MARCO = {
  email: 'marco@smartmall.demo', name: 'Marco Lee', short: 'Marco',
  onboarding: {
    categories: ['Apparel'],
    styles: ['Street', 'Sporty', 'Casual'],
    colours: ['Black', 'Navy Blue', 'Grey', 'Olive'],
    avoidColours: ['Beige', 'Cream', 'Pink'],
    occasions: ['Weekend', 'Outdoor', 'Gym'],
    materials: ['Cotton'],
    budget: { min: 150, max: 800 },
    pairs: [],
  },
  wardrobeIds: ['p056', 'p057', 'p014', 'p039', 'p059'],
  attention: [
    ['view', 'p063'], ['view', 'p063'], ['view', 'p064'], ['view', 'p064'], ['view', 'p039'], ['save', 'p064'],
    ['search', null, 'hoodie'], ['search', null, 'track pants'],
  ],
  wheel: false,
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fails = [];
function check(name, ok, detail = '') {
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(42)} ${detail}`);
  if (!ok) fails.push(name);
}

async function makeClient() {
  let cookie = '';
  async function call(path, method = 'GET', body = undefined) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (cookie) headers.Cookie = cookie;
    const res = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const sc = res.headers.get('set-cookie');
    if (sc) cookie = sc.split(';')[0];
    let data = {};
    try { data = await res.json(); } catch { /* ignore */ }
    return { status: res.status, data };
  }
  return { call, get cookie() { return cookie; } };
}

async function accountClient(persona) {
  const c = await makeClient();
  const body = { email: persona.email, password: PASSWORD, name: persona.name, remember: true };
  let r = await c.call('/api/auth/register', 'POST', body);
  if (r.status !== 200 && r.data?.error === 'email_taken') r = await c.call('/api/auth/login', 'POST', body);
  if (r.status !== 200) throw new Error(`login/register failed for ${persona.email}: HTTP ${r.status} ${JSON.stringify(r.data)}`);
  return c;
}

async function seedPersona(persona) {
  const c = await accountClient(persona);
  // Start from a clean personalisation state (also clears any previous wheel boost).
  await c.call('/api/recommendations/reset', 'POST', {});
  const ob = await c.call('/api/onboarding', 'POST', persona.onboarding);
  if (ob.status !== 200) throw new Error(`onboarding failed: ${JSON.stringify(ob.data)}`);
  const pref = await c.call('/api/me/preferences', 'PUT', { wardrobeIds: persona.wardrobeIds });
  if (pref.status !== 200) throw new Error(`wardrobe failed: ${JSON.stringify(pref.data)}`);
  let wheel = null;
  if (persona.wheel) {
    wheel = await c.call('/api/wheel/unlock', 'POST', {});
    if (wheel.status !== 200 || !wheel.data?.ok) throw new Error(`wheel unlock failed: ${JSON.stringify(wheel.data)}`);
  }
  // Attention events are stamped "now", so they always fall inside the 14-day window.
  for (const [kind, productId, query] of persona.attention) {
    const body = kind === 'search' ? { kind, query } : { kind, productId };
    const r = await c.call('/api/attention', 'POST', body);
    if (r.status !== 200 || r.data?.ok === false) throw new Error(`attention ${kind} failed: ${JSON.stringify(r.data)}`);
  }
  const home = await c.call('/api/recommendations?scope=home&compare=1');
  if (home.status !== 200 || !home.data?.ok) throw new Error(`recommendations failed: ${JSON.stringify(home.data)}`);
  return { persona, wheel: wheel?.data || null, home: home.data };
}

function show(persona, home) {
  const top = home.items.map((x) => `${x.id}(${x.match})`).join('  ');
  console.log(`  ${persona.short.padEnd(6)} top5: ${top}`);
  if (home.boost) {
    console.log(`         unboosted top5 (fixture): ${home.boost.before.map((id) => `${id}`).join('  ')}`);
  }
  console.log(`         hidden: ${home.hidden.count} items (${home.hidden.colours.join(', ')})`);
  console.log(`         reasons[0]: ${home.items[0]?.reasons?.slice(0, 3).map((r) => r.en).join(' | ')}`);
}

async function main() {
  console.log(`\n== SmartMall demo personas → ${BASE} ==`);
  // Fail fast with a clear message if the server is not up.
  try {
    const res = await fetch(`${BASE}/api/products`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
  } catch (err) {
    console.error(`  Cannot reach ${BASE}: ${err.message}\n  Start the server first: node server.js`);
    process.exit(1);
  }

  const a = await seedPersona(CHLOE);
  const b = await seedPersona(MARCO);
  console.log('');
  show(CHLOE, a.home);
  show(MARCO, b.home);
  const topA = a.home.items.map((x) => x.id);
  const topB = b.home.items.map((x) => x.id);
  const overlap = topA.filter((id) => topB.includes(id));
  console.log(`\n  Chloe wheel: ${a.wheel ? `${a.wheel.coupon.code} (HK$${a.wheel.coupon.amountHkd}), boost +${a.wheel.boost.style}` : 'none'}`);
  if (a.home.boost) {
    const movers = (a.home.boost.moved || []).slice(0, 5).map((m) => `${m.id} ${m.from}→${m.to}`).join(', ');
    console.log(`  Chloe boost movers: ${movers || '—'}`);
    console.log(`  Chloe top5: unboosted [${a.home.boost.before.join(', ')}] -> boosted [${a.home.boost.after.join(', ')}]`);
  }

  console.log('\n  checks:');
  check('Chloe personalised', a.home.coldStart === false);
  check('Marco personalised', b.home.coldStart === false);
  check('Chloe unboosted top5 = SPS fixture', a.home.boost?.before?.join(',') === 'p073,p069,p103,p017,p106', String(a.home.boost?.before?.join(',')));
  check('Marco top5 = SPS fixture', topB.join(',') === 'p064,p063,p055,p060,p011', topB.join(','));
  check('Chloe wheel boost changes her top5', Boolean(a.home.boost && a.home.boost.before.join(',') !== a.home.boost.after.join(',')),
        `${a.home.boost?.before?.join(',')} -> ${a.home.boost?.after?.join(',')}`);
  check('top-5s differ by >= 3', overlap.length <= 2, `shared: ${overlap.join(',') || 'none'}`);
  check('no overlap in top-5s', overlap.length === 0, `shared: ${overlap.join(',') || 'none'}`);
  check('Chloe hides avoided colours', a.home.hidden.ids.includes('p075') && a.home.hidden.ids.includes('p001'));
  check('Marco hides avoided colours', b.home.hidden.ids.includes('p076') && b.home.hidden.ids.includes('p121'));
  check('Chloe has a wheel boost', Boolean(a.home.profile.wheelBoost), String(a.home.profile.wheelBoost));
  check('Chloe boost moves items', Boolean(a.home.boost && a.home.boost.moved?.length), String(a.home.boost?.moved?.length || 0));
  check('Marco has no wheel boost', b.home.profile.wheelBoost === null);

  await sleep(400); // let the user-state debounce flush to disk
  console.log('\n  accounts: chloe@smartmall.demo / marco@smartmall.demo   password: DemoPersona1234');
  console.log(fails.length ? `\nFAILURES: ${fails.join(', ')}` : '\nPERSONAS SEEDED');
  process.exit(fails.length ? 1 : 0);
}

main().catch((err) => { console.error('seed_personas failed:', err.message); process.exit(1); });
