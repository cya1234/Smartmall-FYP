// lib/orders.js
// Demo order store: create, fetch, and a status that advances on its own.
//
// In-memory on purpose, like the rest of the demo state. A real build writes orders to a
// database and the status changes because a warehouse scanned something; here the status
// is derived from the order's age so the tracking page can be demonstrated without
// pretending to have a fulfilment system behind it.
import { randomUUID } from 'node:crypto';
import { getProduct } from './store.js';

const orders = new Map();
const MAX = 200;

// Minutes after placing when each status becomes true. Deliberately quick so a demo can
// show the progression within one session.
const STAGES = [
  { id: 'placed', zh: '已成立訂單', en: 'Order placed', after: 0 },
  { id: 'packing', zh: '備貨中', en: 'Packing', after: 1 },
  { id: 'ready', zh: '可到門市取貨', en: 'Ready for pickup', after: 2 },
  { id: 'collected', zh: '已取貨', en: 'Collected', after: 5 },
];

export function createOrder({ items = [], total = null, currency = 'HKD', lang = 'zh', store = null } = {}) {
  const lines = [];
  let sum = 0;
  for (const it of items) {
    const p = getProduct(it.id);
    if (!p) continue;
    const qty = Math.max(1, Math.min(20, Number(it.qty) || 1));
    const line = {
      id: p.id,
      name: p.name,
      name_zh: p.name_zh,
      price: p.price,
      qty,
      size: it.size || null,
      image: p.image,
    };
    lines.push(line);
    sum += p.price * qty;
  }
  if (!lines.length) return { error: 'empty_order' };

  const order = {
    id: 'SM' + randomUUID().replace(/-/g, '').slice(0, 10).toUpperCase(),
    lines,
    subtotal: Math.round(sum * 100) / 100,
    total: total != null ? Number(total) : Math.round(sum * 100) / 100,
    currency,
    lang,
    store,
    placedAt: new Date().toISOString(),
  };
  orders.set(order.id, order);
  if (orders.size > MAX) {
    const oldest = [...orders.keys()][0];
    orders.delete(oldest);
  }
  return { order: decorate(order, lang) };
}

function statusFor(order) {
  const minutes = (Date.now() - new Date(order.placedAt).getTime()) / 60000;
  let current = STAGES[0];
  for (const s of STAGES) if (minutes >= s.after) current = s;
  return current;
}

/** Order plus the status view: where it is now and what already happened. */
function decorate(order, lang = 'zh') {
  const now = statusFor(order);
  const minutes = (Date.now() - new Date(order.placedAt).getTime()) / 60000;
  return {
    ...order,
    status: now.id,
    statusLabel: lang === 'en' ? now.en : now.zh,
    timeline: STAGES.map((s) => ({
      id: s.id,
      label: lang === 'en' ? s.en : s.zh,
      done: minutes >= s.after,
      current: s.id === now.id,
    })),
    // Being explicit that nothing was charged, and why the status moves on its own.
    demoNotice: lang === 'en'
      ? 'Demo checkout — no payment was processed. The status advances automatically so the tracking page can be shown.'
      : '示範結帳 —— 未進行任何付款。狀態會自動推進，方便示範訂單追蹤。',
  };
}

export function getOrder(id, lang = 'zh') {
  const o = orders.get(String(id || '').toUpperCase());
  return o ? decorate(o, lang) : null;
}

export function listOrders({ limit = 10, lang = 'zh' } = {}) {
  return [...orders.values()]
    .slice(-limit)
    .reverse()
    .map((o) => decorate(o, lang));
}
