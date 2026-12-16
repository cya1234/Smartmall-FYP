// js/app.js — SPA router + bootstrap (bilingual).
import { getJSON } from './api.js';
import { toast } from './ui.js';
import { updateBadge } from './cart.js';
import { t, getLang, setLang, onLangChange } from './i18n.js';

import { render as home } from './views/home.js';
import { render as shop } from './views/shop.js';
import { render as product } from './views/product.js';
import { render as assistant } from './views/assistant.js';
import { render as visual } from './views/visual.js';
import { render as forecast } from './views/forecast.js';
import { render as tryon } from './views/tryon.js';
import { render as priceagent } from './views/priceagent.js';
import { render as memory } from './views/memory.js';
import { render as support } from './views/support.js';
import { render as dashboard } from './views/dashboard.js';
import { render as stores } from './views/stores.js';
import { render as closet } from './views/closet.js';
import { render as survey } from './views/survey.js';
import { render as welcome } from './views/welcome.js';
import { render as unlock } from './views/unlock.js';
import { render as login } from './views/login.js';
import { render as aesthetic } from './views/aesthetic.js';
import { render as cart } from './views/cart.js';
import { render as wishlist } from './views/wishlist.js';
import { render as order } from './views/order.js';
import { render as account } from './views/account.js';
import { render as feed } from './views/feed.js';
import { render as messages } from './views/messages.js';
import { render as notifications } from './views/notifications.js';
import { render as agent } from './views/agent.js';
import { render as share } from './views/share.js';
import { resetSeo } from './seo.js';
import { initExitIntent } from './exitIntent.js';
 import { mountChatWidget } from './chatWidget.js';
import { toggleWishlist } from './wishlist.js';
import { syncSocial } from './socialBus.js';

const app = document.getElementById('app');
const state = {
  shopCategory: '', shopQuery: '', shopBudget: '',
  tryonProduct: null, lastPoll: null,
  supportProduct: null,
  dashDays: 7,
};

const ctx = {
  products: [],
  state,
  navigate: (path) => { location.hash = path; },
  toast,
  lang: () => getLang(),
  // Who is signed in, if anyone. Kept on the shared context so the header and any
  // view can read it without another request.
  user: null,
};

function parseRoute() {
  const hash = location.hash.replace(/^#/, '') || '/';
  const parts = hash.split('/').filter(Boolean);
  return { path: parts[0] || '', param: parts[1] || null };
}

function setActiveNav(route) {
  const map = {
    '': '', shop: 'shop', assistant: 'assistant', visual: 'visual', forecast: 'forecast',
    order: 'order', tryon: 'tryon', cart: 'cart', product: 'shop',
    priceagent: 'priceagent', memory: 'memory', support: 'support',
    dashboard: 'dashboard', stores: 'stores', closet: 'closet',
    feed: 'feed', messages: 'messages', notifications: 'notifications', account: 'account',
    agent: 'agent', share: '',
  };
  const active = map[route] ?? '';
  document.querySelectorAll('.main-nav a[data-nav]').forEach((a) => {
    a.classList.toggle('active', a.dataset.route === active);
  });
}

// Translate the static shell nodes ([data-i18n]).
function applyStaticI18n() {
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  const toggle = document.getElementById('lang-toggle');
  if (toggle) toggle.textContent = getLang() === 'zh' ? 'EN' : '繁中';
  const search = document.getElementById('topsearch-input');
  if (search) {
    search.placeholder = getLang() === 'zh'
      ? '搜尋商品、品牌或場合…'
      : 'Search products, brands or occasions…';
  }
  document.documentElement.lang = getLang() === 'zh' ? 'zh-Hant' : 'en';
}

async function render() {
  try { resetSeo(); } catch { /* non-fatal */ }
  const { path, param } = parseRoute();
  setActiveNav(path);
  applyStaticI18n();
  // Keep the header identity and the live notification stream in step with whatever
  // the previous page did (login, logout, opening a thread). Not awaited: the page
  // should paint without waiting for it.
  loadAccount().catch(() => {});
  syncSocial().catch(() => {});
  window.scrollTo({ top: 0 });

  switch (path) {
    case '': home(app, ctx); break;
    case 'shop': shop(app, ctx); break;
    case 'product': await product(app, ctx, param); break;
    case 'assistant': assistant(app, ctx); break;
    case 'visual': visual(app, ctx); break;
    case 'forecast': await forecast(app, ctx); break;
    case 'tryon': tryon(app, ctx); break;
    case 'closet': await closet(app, ctx); break;
    case 'survey': await survey(app, ctx); break;
      case 'welcome': await welcome(app, ctx); break;
      case 'unlock': await unlock(app, ctx); break;
    case 'login': await login(app, ctx); break;
    case 'aesthetic': await aesthetic(app, ctx); break;
    case 'priceagent': priceagent(app, ctx); break;
    case 'memory': memory(app, ctx); break;
    case 'support': support(app, ctx); break;
    case 'dashboard': await dashboard(app, ctx); break;
    case 'stores': await stores(app, ctx); break;
    case 'wishlist': await wishlist(app, ctx); break;
    case 'order': await order(app, ctx, param); break;
    case 'account': await account(app, ctx); break;
    case 'feed': await feed(app, ctx); break;
    case 'messages': await messages(app, ctx, param); break;
    case 'notifications': await notifications(app, ctx); break;
    case 'agent': await agent(app, ctx); break;
    case 'share': await share(app, ctx, param); break;
    case 'cart': cart(app, ctx); break;
    default:
      app.innerHTML = `<div class="container"><div class="empty"><div class="e">404</div><h3>Page not found</h3></div></div>`;
  }
}

// Header search: submits into the shop view; the camera icon opens image search.
function wireHeaderSearch() {
  const form = document.getElementById('topsearch');
  const input = document.getElementById('topsearch-input');
  const cam = document.getElementById('topsearch-cam');
  if (!form || !input) return;

  const go = () => {
    ctx.state.shopQuery = input.value.trim();
    ctx.state.shopCategory = '';
    if (location.hash === '#/shop') render();
    else ctx.navigate('/shop');
  };

  form.addEventListener('submit', (e) => { e.preventDefault(); go(); });
  if (cam) cam.addEventListener('click', () => ctx.navigate('/visual'));
}

/** Who is signed in, and reflect it in the header. Never blocks the page. */
async function loadAccount() {
  try {
    const r = await getJSON('/api/auth/me');
    ctx.user = r.user || null;
  } catch {
    ctx.user = null;
  }
  const link = document.getElementById('account-link');
  if (link && ctx.user) {
    link.textContent = `👤 ${ctx.user.name.slice(0, 10)}`;
    link.title = `${ctx.user.name} — ${ctx.user.email}`;
  }
}


/** Heart buttons work on every page: one delegated handler instead of wiring each grid. */
function wireWishlist(ctx) {
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-wish]');
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    const added = toggleWishlist(btn.dataset.wish);
    btn.textContent = added ? '❤️' : '🤍';
    btn.classList.toggle('on', added);
    btn.setAttribute('aria-pressed', added ? 'true' : 'false');
    toast(added ? (getLang() === 'zh' ? '已加入收藏' : 'Saved') : (getLang() === 'zh' ? '已移除收藏' : 'Removed'));
  });
}

async function boot() {
  // The social stream shows a toast when a notification arrives; the bus module does
  // not import the UI layer, so the toast function is handed to it here.
  window.__smToast = (text, link) => toast(text);
  try {
    ctx.products = await getJSON('/api/products');
  } catch {
    toast('Could not load catalog — is the server running?');
  }
  updateBadge();
  applyStaticI18n();
  wireHeaderSearch();
  await loadAccount();
  render();
  window.addEventListener('hashchange', render);

  document.getElementById('lang-toggle').addEventListener('click', () => {
    setLang(getLang() === 'zh' ? 'en' : 'zh');
  });
  onLangChange(() => render());

  const toggle = document.getElementById('nav-toggle');
  const nav = document.querySelector('.main-nav');
  toggle.addEventListener('click', () => nav.classList.toggle('open'));
  document.querySelectorAll('.main-nav a').forEach((a) =>
    a.addEventListener('click', () => nav.classList.remove('open')));

  // Exit-intent coupon offer (records analytics for the merchant dashboard).
  initExitIntent(ctx);

  // 每一頁都有的浮動聊天小工具
  mountChatWidget(ctx);
  wireWishlist(ctx);
}

boot();
