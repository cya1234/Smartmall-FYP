// js/views/order.js — order confirmation and status tracking.
import { getJSON } from '../api.js';
import { esc, t, isZh, fmtPrice, mediaInner, emptyState } from '../ui.js';

export async function render(root, ctx, param = null) {
  // The id comes from the route (#/order/<id>) so the page survives a reload;
  // the in-memory state is only a fallback for the fresh checkout redirect.
  const id = param || ctx.state.orderId || null;
  root.innerHTML = `<section class="container"><div class="card">${esc(t('common.loading'))}</div></section>`;
  if (!id) {
    root.innerHTML = `<section class="container">${emptyState('🧾',
      isZh() ? '找不到訂單' : 'Order not found',
      isZh() ? '請由結帳流程建立訂單。' : 'Place an order from the checkout to see it here.')}</section>`;
    return;
  }

  let o;
  try {
    o = await getJSON(`/api/orders/${encodeURIComponent(id)}?lang=${isZh() ? 'zh' : 'en'}`);
  } catch {
    root.innerHTML = `<section class="container">${emptyState('🧾',
      isZh() ? '找不到訂單' : 'Order not found', id)}</section>`;
    return;
  }

  const money = (usd) => fmtPrice(usd);
  root.innerHTML = `
    <section class="container" style="max-width:820px">
      <h1 class="section-title">${esc(isZh() ? '訂單已成立' : 'Order placed')} 🎉</h1>
      <p class="section-sub">${esc(isZh() ? '訂單編號' : 'Order number')}：<strong>${esc(o.id)}</strong></p>

      <div class="card">
        <div class="row-between" style="margin-bottom:12px">
          <strong>${esc(o.statusLabel)}</strong>
          <span class="muted small">${esc(new Date(o.placedAt).toLocaleString())}</span>
        </div>
        <ol class="order-timeline">
          ${o.timeline.map((s) => `<li class="${s.done ? 'done' : ''} ${s.current ? 'current' : ''}">
            <span class="dot"></span>${esc(s.label)}
          </li>`).join('')}
        </ol>
        <p class="muted small" style="margin:12px 0 0;font-size:0.75rem">ℹ️ ${esc(o.demoNotice)}</p>
      </div>

      <div class="card">
        <h3 style="margin-top:0">${esc(isZh() ? '訂單內容' : 'Items')}</h3>
        ${o.lines.map((l) => `<div class="order-line">
          <div class="ol-thumb">${mediaInner({ id: l.id, image: l.image, emoji: '👕' }, '1.4rem')}</div>
          <div style="flex:1">
            <div>${esc(isZh() ? (l.name_zh || l.name) : l.name)}</div>
            <div class="muted small">${l.qty} × ${money(l.price)}${l.size ? ` · ${esc(t('pp.size'))} ${esc(l.size)}` : ''}</div>
          </div>
          <strong>${money(l.price * l.qty)}</strong>
        </div>`).join('')}
        <div class="row-between" style="margin-top:14px;padding-top:12px;border-top:1px solid var(--line)">
          <strong>${esc(t('common.total'))}</strong>
          <strong class="hl">${money(o.total)}</strong>
        </div>
      </div>

      <div style="display:flex;gap:10px;flex-wrap:wrap;margin:18px 0 40px">
        <button class="btn btn-primary" data-shop>${esc(isZh() ? '繼續選購' : 'Keep shopping')}</button>
        <button class="btn btn-ghost" data-home>${esc(t('nav.home'))}</button>
      </div>
    </section>`;

  root.querySelector('[data-shop]').addEventListener('click', () => ctx.navigate('/shop'));
  root.querySelector('[data-home]').addEventListener('click', () => ctx.navigate('/'));
}
