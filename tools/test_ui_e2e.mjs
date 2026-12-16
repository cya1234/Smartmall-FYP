// tools/test_ui_e2e.mjs — browser E2E for the Acid Grid theme (light/dark), For You + Why
// drawer, shop ranking, Not-for-me, persona contrast, and onboarding → wheel → login flow.
// Driven by tools/test_ui_e2e.py, which creates a run stamp and purges test accounts afterwards.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const BASE = process.env.SM_BASE || 'http://127.0.0.1:3000';
const STAMP = process.env.SM_TEST_STAMP || String(Date.now());
const OUT = join(process.cwd(), '.cache', 'shots_acid');
const PORT = Number(process.env.SM_CDP_PORT || 9341);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fails = [];
const CREATED_EMAILS = [];
function check(name, ok, detail = '') {
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(52)} ${detail}`);
  if (!ok) fails.push(name);
}

async function api(path, { method = 'GET', body, cookie } = {}) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  let data = {};
  try { data = await res.json(); } catch { /* ignore */ }
  const sc = res.headers.get('set-cookie');
  return { status: res.status, data, cookie: sc ? sc.split(';')[0] : null };
}

// Remove this run's accounts from the on-disk data files (same effect as tools/_testdata.purge).
// The server keeps its in-memory copy until restarted, which is the same caveat every other
// E2E test in this repo carries.
function purgeTestAccounts() {
  const ids = new Set();
  try {
    const up = join(process.cwd(), 'data', 'users.json');
    const doc = JSON.parse(readFileSync(up, 'utf8'));
    doc.users = (doc.users || []).filter((u) => {
      const hit = CREATED_EMAILS.some((e) => u.email === e);
      if (hit) ids.add(u.id);
      return !hit;
    });
    writeFileSync(up, JSON.stringify(doc, null, 1), 'utf8');
  } catch { /* ignore */ }
  if (!ids.size) return 0;
  try {
    const sp = join(process.cwd(), 'data', 'sessions.json');
    if (existsSync(sp)) {
      const doc = JSON.parse(readFileSync(sp, 'utf8'));
      for (const t of Object.keys(doc.sessions || {})) if (ids.has(doc.sessions[t].userId)) delete doc.sessions[t];
      writeFileSync(sp, JSON.stringify(doc, null, 1), 'utf8');
    }
  } catch { /* ignore */ }
  try {
    const stp = join(process.cwd(), 'data', 'user-state.json');
    if (existsSync(stp)) {
      const doc = JSON.parse(readFileSync(stp, 'utf8'));
      for (const id of ids) delete (doc.accounts || {})[id];
      writeFileSync(stp, JSON.stringify(doc, null, 1), 'utf8');
    }
  } catch { /* ignore */ }
  return ids.size;
}

async function makeAccount(email, name, onboarding, wardrobeIds, attention, wheel = false) {
  let r = await api('/api/auth/register', { method: 'POST', body: { email, password: 'UiPass1234', name, remember: true } });
  if (r.status !== 200) r = await api('/api/auth/login', { method: 'POST', body: { email, password: 'UiPass1234', remember: true } });
  if (!r.cookie) throw new Error('could not sign in ' + email);
  const ck = r.cookie;
  await api('/api/onboarding', { method: 'POST', body: onboarding, cookie: ck });
  await api('/api/me/preferences', { method: 'PUT', body: { wardrobeIds }, cookie: ck });
  if (wheel) await api('/api/wheel/unlock', { method: 'POST', body: {}, cookie: ck });
  for (const [kind, productId, query] of attention) {
    await api('/api/attention', { method: 'POST', body: kind === 'search' ? { kind, query } : { kind, productId }, cookie: ck });
  }
  return ck;
}

const ONB_A = {
  categories: ['Apparel', 'Footwear'], styles: ['Minimal', 'Smart Casual', 'Classic'],
  colours: ['Navy Blue', 'Beige', 'White', 'Grey'], avoidColours: ['Pink', 'Coral', 'Red'],
  occasions: ['Work', 'Weekend', 'Dinner'], materials: ['Cotton', 'Linen'],
  budget: { min: 300, max: 1500 }, pairs: [{ winner: 'p004', loser: 'p007' }],
};
const ONB_B = {
  categories: ['Apparel'], styles: ['Street', 'Sporty', 'Casual'],
  colours: ['Black', 'Navy Blue', 'Grey', 'Olive'], avoidColours: ['Beige', 'Cream', 'Pink'],
  occasions: ['Weekend', 'Outdoor', 'Gym'], materials: ['Cotton'],
  budget: { min: 150, max: 800 }, pairs: [],
};
const WARD_A = ['p005', 'p010', 'p014', 'p008', 'p074'];
const WARD_B = ['p056', 'p057', 'p014', 'p039', 'p059'];
const ATT_A = [['view', 'p069'], ['view', 'p069'], ['view', 'p073'], ['view', 'p009'], ['save', 'p069'], ['search', null, 'trench coat']];
const ATT_B = [['view', 'p063'], ['view', 'p063'], ['view', 'p064'], ['view', 'p064'], ['save', 'p064'], ['search', null, 'hoodie']];

async function main() {
  mkdirSync(OUT, { recursive: true });
  const emailA = `ui.chloe.${STAMP}@example.com`;
  const emailB = `ui.marco.${STAMP}@example.com`;
  const emailW = `ui.wheel.${STAMP}@example.com`;
  CREATED_EMAILS.push(emailA, emailB, emailW);
  const cookieA = await makeAccount(emailA, 'UI Chloe', ONB_A, WARD_A, ATT_A, true);
  const cookieB = await makeAccount(emailB, 'UI Marco', ONB_B, WARD_B, ATT_B, false);
  const recsA = (await api('/api/recommendations?scope=home&compare=1', { cookie: cookieA })).data;
  const recsB = (await api('/api/recommendations?scope=home&compare=1', { cookie: cookieB })).data;
  const topA = recsA.items.map((x) => x.id);
  const topB = recsB.items.map((x) => x.id);
  const boostStyle = recsA.profile.wheelBoost;
  console.log(`  chloe top5=${topA.join(',')} boost=+${boostStyle}; marco top5=${topB.join(',')}`);

  const profile = join(tmpdir(), `sm-ui-${STAMP}`);
  const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars',
    '--window-size=1440,1150', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
  let wsUrl = null;
  for (let i = 0; i < 60; i++) {
    await sleep(500);
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page?.webSocketDebuggerUrl) { wsUrl = page.webSocketDebuggerUrl; break; }
    } catch { /* retry */ }
  }
  if (!wsUrl) throw new Error('no devtools target');
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pending = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  const evalJs = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) console.log('  JS ERR:', r.result.exceptionDetails.text, r.result.exceptionDetails.exception?.description?.slice(0, 240));
    return r.result?.result?.value;
  };
  const shot = async (file) => {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(OUT, file), Buffer.from(r.result.data, 'base64'));
    console.log('  shot', file);
  };
  const go = async (url, wait = 2600) => { await send('Page.navigate', { url }); await sleep(wait); };
  const setCookie = async (ck) => send('Network.setCookie', { name: 'sm_session', value: ck.split('=').slice(1).join('='), domain: '127.0.0.1', path: '/' });
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');

  // ============================== 1. Theme: light → dark → persisted → light
  console.log('\n== theme (light default + dark toggle) ==');
  await go(BASE + '/#/');
  await setCookie(cookieA);
  await send('Page.reload'); await sleep(3200);
  const home = await evalJs(`({
    theme: document.documentElement.dataset.theme || 'light',
    bg: getComputedStyle(document.body).backgroundColor,
    toggle: document.getElementById('theme-toggle')?.textContent,
    pressed: document.getElementById('theme-toggle')?.getAttribute('aria-pressed'),
    ticker: !!document.querySelector('.acid-ticker'), pixel: !!document.querySelector('.pixel-rule'),
    cards: document.querySelectorAll('#for-you .product-card').length,
    ids: [...document.querySelectorAll('#for-you .product-card')].map(x => x.dataset.id),
    badges: [...document.querySelectorAll('#for-you .match-badge')].map(x => x.textContent.trim()),
    boostChip: [...document.querySelectorAll('#for-you .chip')].map(x => x.textContent.trim()).find(x => x.includes('+')),
    bandCols: document.querySelectorAll('.fy-band > div').length,
    banner: !!document.querySelector('[data-go="welcome"]'),
    user: document.getElementById('account-link')?.textContent,
    whyButtons: document.querySelectorAll('#for-you [data-why]').length,
  })`);
  check('default theme is light (Acid paper)', home?.theme === 'light' && home?.bg === 'rgb(245, 241, 230)', `${home?.theme} ${home?.bg}`);
  check('theme toggle offers DARK and is not pressed', home?.toggle === 'DARK' && home?.pressed === 'false', String(home?.toggle));
  check('ticker + pixel rule render', home?.ticker && home?.pixel);
  check('For You rail shows 5 cards + match badges', home?.cards === 5 && home?.badges?.length === 5, JSON.stringify(home?.ids));
  check('For You top5 matches the SPA answer', JSON.stringify(home?.ids) === JSON.stringify(topA), home?.ids?.join(','));
  check('wheel boost is shown as a chip', Boolean(home?.boostChip && home.boostChip.includes(boostStyle)), String(home?.boostChip));
  check('explainer band has 3 columns', home?.bandCols === 3, String(home?.bandCols));
  check('Why buttons on every card', home?.whyButtons === 5);
  check('seeded account does not see the first-time banner', home?.banner === false && home?.user?.includes('UI Chloe'), String(home?.user));
  await shot('ui-home-light.png');

  await evalJs(`document.getElementById('theme-toggle').click()`); await sleep(500);
  const dark = await evalJs(`({ theme: document.documentElement.dataset.theme, bg: getComputedStyle(document.body).backgroundColor, card: getComputedStyle(document.querySelector('.product-card')).backgroundColor, btn: document.getElementById('theme-toggle').textContent, pressed: document.getElementById('theme-toggle').getAttribute('aria-pressed'), ls: localStorage.getItem('smartmall-theme') })`);
  check('click switches to dark', dark?.theme === 'dark' && dark?.bg === 'rgb(14, 14, 12)' && dark?.btn === 'LIGHT' && dark?.pressed === 'true', JSON.stringify(dark));
  check('dark cards use dark surface', dark?.card === 'rgb(23, 23, 19)', String(dark?.card));
  check('dark choice persists to localStorage', dark?.ls === 'dark');
  await shot('ui-home-dark.png');
  await send('Page.reload'); await sleep(3200);
  const darkReload = await evalJs(`({ theme: document.documentElement.dataset.theme, bg: getComputedStyle(document.body).backgroundColor, forYou: document.querySelectorAll('#for-you .product-card').length })`);
  check('dark survives a reload', darkReload?.theme === 'dark' && darkReload?.bg === 'rgb(14, 14, 12)' && darkReload?.forYou === 5, JSON.stringify(darkReload));
  await evalJs(`document.getElementById('theme-toggle').click()`); await sleep(500);
  const backLight = await evalJs(`({ theme: document.documentElement.dataset.theme || 'light', ls: localStorage.getItem('smartmall-theme') })`);
  check('click again returns to light', backLight?.theme === 'light' && backLight?.ls === 'light');

  // ============================== 2. Why drawer
  console.log('\n== Why drawer ==');
  await evalJs(`document.querySelector('#for-you [data-why]').click()`); await sleep(700);
  const why = await evalJs(`({
    open: !!document.querySelector('.why-drawer'),
    title: document.querySelector('#why-title')?.textContent,
    rows: [...document.querySelectorAll('.why-row')].map(r => ({ key: r.dataset.part, pts: r.querySelector('.why-row-pts')?.textContent.trim(), label: r.querySelector('.why-row-label')?.textContent })),
    score: Number(document.querySelector('.why-score b')?.textContent),
    reasons: document.querySelectorAll('.why-reasons li').length,
    hidden: document.querySelector('.why-hidden')?.textContent || '',
    ba: document.querySelectorAll('.why-ba ol').length,
    buttons: [...document.querySelectorAll('.why-actions button')].map(b => b.textContent.trim()),
    boost: document.querySelector('.why-boost')?.textContent || '',
    focus: document.activeElement?.className || '',
  })`);
  const pts = (why?.rows || []).filter((r) => r.key !== 'feedback').reduce((s, r) => s + Number((r.pts || '0').split('/')[0].trim()), 0);
  check('drawer opens from a Why button', why?.open === true && why?.title?.includes('點解'), String(why?.title));
  check('drawer shows the 6 weighted components', why?.rows?.length === 6, (why?.rows || []).map((r) => r.key).join(','));
  check('component points sum to the match score', pts === why?.score, `${pts} vs ${why?.score}`);
  check('drawer shows hidden colours + before/after', (why?.hidden || '').includes('隱藏') || (why?.hidden || '').includes('hidden'), why?.hidden?.slice(0, 40));
  check('drawer shows before/after lists', why?.ba === 2, String(why?.ba));
  check('drawer explains the wheel boost', (why?.boost || '').includes(boostStyle), why?.boost?.slice(0, 40));
  check('drawer exposes Not for me / edit / reset', why?.buttons?.length === 3, JSON.stringify(why?.buttons));
  await shot('ui-why-light.png');

  // Not for me on the first item
  const firstId = topA[0];
  await evalJs(`document.querySelector('[data-why-notme]').click()`); await sleep(2000);
  const afterFb = await evalJs(`({ drawer: !!document.querySelector('.why-drawer'), ids: [...document.querySelectorAll('#for-you .product-card')].map(x => x.dataset.id), feedbackChip: [...document.querySelectorAll('#for-you .chip')].map(x => x.textContent) })`);
  const fbApi = (await api('/api/recommendations?scope=home&compare=1', { cookie: cookieA })).data;
  const fbItem = fbApi.items.find((x) => x.id === firstId);
  check('Not for me closes the drawer and re-ranks', afterFb?.drawer === false && JSON.stringify(afterFb?.ids) !== JSON.stringify(topA), `${topA.join(',')} -> ${afterFb?.ids?.join(',')}`);
  check('penalised item drops in the API (or leaves top 5)', !fbItem || fbItem.match < recsA.items[0].match, fbItem ? `${firstId}=${fbItem.match}` : `${firstId} out of top5`);
  const topAfterFb = afterFb?.ids || [];

  // ============================== 3. Shop
  console.log('\n== shop ranking + hidden items findable by search ==');
  await go(BASE + '/#/shop', 3600);
  const shop = await evalJs(`({
    sort: document.getElementById('shop-sort')?.value,
    cards: document.querySelectorAll('#shop-grid .product-card').length,
    ids: [...document.querySelectorAll('#shop-grid .product-card')].map(x => x.dataset.id),
    badges: document.querySelectorAll('#shop-grid .match-badge').length,
    why: document.querySelectorAll('#shop-grid [data-why]').length,
    fyBar: !!document.querySelector('.shop-fy'),
    chips: [...document.querySelectorAll('.shop-fy .chip')].map(x => x.textContent.trim()),
    hiddenChip: document.querySelector('.fy-hidden')?.textContent || '',
  })`);
  check('shop defaults to For you sort with match badges', shop?.sort === 'for-you' && shop?.cards === 85 && shop?.badges === 85, `${shop?.cards} cards`);
  check('shop order starts with the top-ranked item', shop?.ids?.[0] === fbApi.items[0].id, `${shop?.ids?.[0]} vs ${fbApi.items[0].id}`);
  check('shop shows the profile + hidden note', shop?.fyBar === true && (shop?.hiddenChip || '').includes('17'), String(shop?.hiddenChip));
  check('shop cards carry Why buttons', shop?.why === 85);
  await shot('ui-shop-light.png');
  // hidden colour (Cream p069) still findable through search
  await evalJs(`(() => { const i = document.getElementById('shop-q'); i.value = 'cream'; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await sleep(900);
  const searchRes = await evalJs(`({ cards: document.querySelectorAll('#shop-grid .product-card').length, has069: [...document.querySelectorAll('#shop-grid .product-card')].some(x => x.dataset.id === 'p069'), hasBadge: document.querySelectorAll('#shop-grid .match-badge').length })`);
  check('hidden-by-palette item is findable by search', searchRes?.has069 === true && searchRes?.cards > 0, `cards=${searchRes?.cards}`);
  check('search results keep match badges', searchRes?.hasBadge > 0, String(searchRes?.hasBadge));

  // ============================== 4. Marco contrast
  console.log('\n== Marco contrast ==');
  await setCookie(cookieB);
  await go(BASE + '/#/', 3400);
  const marco = await evalJs(`({ cards: document.querySelectorAll('#for-you .product-card').length, ids: [...document.querySelectorAll('#for-you .product-card')].map(x => x.dataset.id), badges: [...document.querySelectorAll('#for-you .match-badge')].map(x => x.textContent.trim()), user: document.getElementById('account-link')?.textContent, hidden: document.querySelector('.fy-hidden')?.textContent || '' })`);
  check('Marco gets his own top 5', JSON.stringify(marco?.ids) === JSON.stringify(topB), marco?.ids?.join(','));
  check('Chloe and Marco top 5 share no items', !(marco?.ids || []).some((x) => topA.includes(x)), `A=${topA.join(',')} B=${marco?.ids?.join(',')}`);
  check('Marco hides beige/cream/pink', (marco?.hidden || '').includes('16'), String(marco?.hidden));
  await shot('ui-home-marco.png');

  // ============================== 5. Fresh guest: onboarding → wheel → reveal → login migrates
  console.log('\n== onboarding → wheel → reveal → login migration ==');
  await send('Network.clearBrowserCookies');
  await evalJs(`localStorage.clear()`);
  await api('/api/auth/register', { method: 'POST', body: { email: emailW, password: 'UiPass1234', name: 'UI Wheel', remember: true } });
  await go(BASE + '/#/welcome', 3200);
  for (const sel of ['[data-cat="Apparel"]', '[data-cat="Footwear"]', '[data-style="Minimal"]', '[data-style="Smart Casual"]', '[data-style="Classic"]', '[data-budget="wide"]', '[data-occ="Work"]', '[data-occ="Weekend"]', '[data-occ="Dinner"]', '[data-col="Navy Blue"]', '[data-col="Beige"]', '[data-col="White"]', '[data-col="Grey"]', '[data-avoid="Pink"]', '[data-avoid="Coral"]', '[data-avoid="Red"]']) {
    await evalJs(`document.querySelector(${JSON.stringify(sel)})?.click()`); await sleep(90);
  }
  await evalJs(`document.getElementById('w-save').click()`); await sleep(2800);
  const wheelPage = await evalJs(`({ hash: location.hash, wheel: !!document.querySelector('#unlock-wheel'), again: document.querySelector('#unlock-wheel')?.textContent || '', spin: !!document.getElementById('unlock-spin') })`);
  check('welcome lands on the wheel screen', wheelPage?.hash === '#/unlock' && wheelPage?.wheel === true, String(wheelPage?.hash));
  check('wheel renders a 再轉 / AGAIN segment (no undefined label)', /再轉|AGAIN/.test(wheelPage?.again || '') && !(wheelPage?.again || '').includes('undefined'), '');
  await shot('ui-unlock-wheel.png');
  await evalJs(`document.getElementById('unlock-spin').click()`); await sleep(5200);
  const reveal = await evalJs(`({ code: document.querySelector('.ticket-code')?.textContent, boost: document.querySelector('.boost-style')?.textContent, cards: document.querySelectorAll('.unlock-grid .product-card').length, newBadges: document.querySelectorAll('.mv-badge').length, moves: document.querySelectorAll('.move-chip').length, coupon: localStorage.getItem('smartmall-coupon') })`);
  check('spin reveals a server coupon', /^CASH\d+-/.test(reveal?.code || ''), String(reveal?.code));
  check('spin reveals a new style boost', /^\+\s+\w+/.test((reveal?.boost || '').trim()), String(reveal?.boost));
  check('refreshed picks + movement badges render', reveal?.cards === 5 && reveal?.moves > 0, JSON.stringify({ cards: reveal?.cards, moves: reveal?.moves, newBadges: reveal?.newBadges }));
  check('coupon is stored for the cart', Boolean(reveal?.coupon && reveal.coupon.includes('CASH')));
  await shot('ui-unlock-reveal.png');
  await evalJs(`document.querySelector('[data-go="/"]').click()`); await sleep(3200);
  const guestHome = await evalJs(`({ ids: [...document.querySelectorAll('#for-you .product-card')].map(x => x.dataset.id), boost: [...document.querySelectorAll('#for-you .chip')].map(x => x.textContent.trim()).find(x => x.includes('+')) })`);
  check('guest home shows boosted list + boost chip', guestHome?.ids?.length === 5 && Boolean(guestHome?.boost), guestHome?.ids?.join(','));
  const loginRes = await evalJs(`(async () => { const r = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: ${JSON.stringify(emailW)}, password: 'UiPass1234', migrateGuest: true, remember: true }) }); return r.status; })()`);
  const acctRecs = (await api('/api/recommendations?scope=home', { cookie: (await api('/api/auth/login', { method: 'POST', body: { email: emailW, password: 'UiPass1234', remember: true } })).cookie })).data;
  check('login migrates guest answers + boost to the account', loginRes === 200 && acctRecs?.coldStart === false && acctRecs?.items?.map((x) => x.id).join(',') === guestHome?.ids?.join(','),
    `account=${acctRecs?.items?.map((x) => x.id).join(',')}`);
  const guestBucket = (await api('/api/recommendations?scope=home')).data;
  check('guest bucket is cleared after migration', guestBucket?.coldStart === true);

  // cleanup: reset guest + remove this run's accounts from the data files
  try { await api('/api/recommendations/reset', { method: 'POST', body: {} }); } catch { /* ignore */ }
  const cleaned = purgeTestAccounts();
  console.log(`  cleaned up ${cleaned} UI test accounts (restart the server to drop cached sessions)`);
  console.log(fails.length ? `\nFAILURES (${fails.length}): ${fails.join(', ')}` : '\nALL UI E2E CHECKS PASSED');
  chrome.kill();
  process.exit(fails.length ? 1 : 0);
}
main().catch((e) => { console.error(e); try { purgeTestAccounts(); } catch { /* ignore */ } process.exit(1); });
