// js/views/notifications.js — the notification centre.
import { getJSON, postJSON } from '../api.js';
import { esc, isZh, toast } from '../ui.js';
import { refreshBadges, debounced } from '../socialBus.js';

const ICONS = {
  dm: '💬', group: '👥', like: '❤️', comment: '🗨️', vote: '🗳️', follow: '⭐', system: '🔔',
};

function ago(iso, zh) {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return zh ? `${s} 秒前` : `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return zh ? `${m} 分鐘前` : `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return zh ? `${h} 小時前` : `${h}h ago`;
  return new Date(iso).toLocaleDateString();
}

export async function render(root, ctx) {
  const zh = isZh();
  let data;
  try {
    data = await getJSON('/api/notifications');
  } catch (err) {
    if (String(err.message).includes('401')) {
      root.innerHTML = `<section class="container" style="max-width:560px">
        <h1 class="section-title">${esc(zh ? '通知' : 'Notifications')}</h1>
        <div class="card"><p>${esc(zh ? '通知中心需要登入。' : 'Sign in to see your notifications.')}</p>
        <button class="btn btn-primary" id="go-login">${esc(zh ? '登入' : 'Log in')}</button></div></section>`;
      root.querySelector('#go-login').addEventListener('click', () => ctx.navigate('/login'));
    } else {
      root.innerHTML = `<section class="container"><div class="card">${esc(zh ? '載入失敗' : 'Could not load notifications')}</div></section>`;
    }
    return;
  }

  const items = data.notifications || [];
  const unread = data.unread?.notifications || 0;

  root.innerHTML = `<section class="container" style="max-width:680px">
    <div class="row-between" style="align-items:center;flex-wrap:wrap;gap:10px">
      <h1 class="section-title" style="margin-bottom:0">${esc(zh ? '🔔 通知' : '🔔 Notifications')}</h1>
      ${unread ? `<button class="btn btn-ghost btn-sm" id="mark-all">${esc(zh ? `全部標為已讀（${unread}）` : `Mark all read (${unread})`)}</button>` : ''}
    </div>
    <p class="section-sub">${esc(zh
      ? '有新私訊、留言、讚好或投票時會即時出現在這裡；頁面開著時亦會彈出提示。'
      : 'New DMs, comments, likes and votes show up here in real time, and pop up while the page is open.')}</p>
    <div class="card" style="padding:0">
      ${items.length ? items.map((n) => `<button class="notif-row ${n.read ? '' : 'unread'}" data-link="${esc(n.link || '')}" data-id="${esc(n.id)}">
        <span class="notif-ico">${ICONS[n.type] || '🔔'}</span>
        <span style="flex:1;text-align:left">
          <span>${esc(n.text)}</span>
          <span class="muted small" style="display:block">${esc(ago(n.at, zh))}</span>
        </span>
        ${n.read ? '' : '<span class="dot"></span>'}
      </button>`).join('') : `<div class="empty" style="padding:40px 20px"><div class="e">🔔</div><h3>${esc(zh ? '沒有通知' : 'Nothing yet')}</h3><p>${esc(zh ? '有人私訊、留言或投票時會出現在這裡。' : 'When someone DMs, comments or votes, it lands here.')}</p></div>`}
    </div>
    <button class="btn btn-ghost" style="margin-top:16px" id="go-messages">${esc(zh ? '去訊息頁' : 'Go to messages')}</button>
  </section>`;

  root.querySelector('#go-messages')?.addEventListener('click', () => ctx.navigate('/messages'));

  root.querySelector('#mark-all')?.addEventListener('click', async () => {
    try {
      await postJSON('/api/notifications/read', {});
      await refreshBadges();
      render(root, ctx);
    } catch { toast(zh ? '操作失敗' : 'Failed'); }
  });

  root.querySelectorAll('.notif-row').forEach((b) => b.addEventListener('click', async () => {
    try { await postJSON('/api/notifications/read', { ids: [b.dataset.id] }); } catch { /* ignore */ }
    await refreshBadges();
    if (b.dataset.link) ctx.navigate(b.dataset.link.replace(/^#/, '').replace(/^\//, ''));
    else render(root, ctx);
  }));

  refreshBadges();

  window.addEventListener('sm:notification', () => debounced(async () => {
    if (!location.hash.startsWith('#/notifications')) return;
    render(root, ctx);
  }, 300));
}
