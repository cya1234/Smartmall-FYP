// js/recommendUI.js — client side of the explainable personalisation surfaces.
// Fetches /api/recommendations, renders match chips, the "Why this?" drawer and
// the "Because you chose / What we hid / Before → after" band. The browser never
// computes a score: everything shown comes from the API payload.
import { getJSON, postJSON } from './api.js';
import { esc, isZh, fmtPrice, pName } from './ui.js';

export async function getRecommendations({ scope = 'home', limit = null, compare = false } = {}) {
  const q = new URLSearchParams({ scope });
  if (limit) q.set('limit', String(limit));
  if (compare) q.set('compare', '1');
  try {
    return await getJSON(`/api/recommendations?${q.toString()}`);
  } catch {
    return null;
  }
}

export function pname(p) {
  if (!p) return '';
  return isZh() ? (p.name_zh || p.name || p.id) : (p.name || p.name_zh || p.id);
}

export function countLabel(data) {
  if (!data) return '';
  if (data.coldStart) return isZh() ? '熱門排序 · 答 10 題即變個人化' : 'Popular · answer 10 questions to personalise';
  return isZh()
    ? `已按你嘅答案排序 · 隱藏 ${data.hidden.count} 件 · 更新於 ${new Date(data.generatedAt).toLocaleTimeString('zh-HK', { hour: '2-digit', minute: '2-digit' })}`
    : `Ranked by your answers · ${data.hidden.count} hidden · refreshed ${new Date(data.generatedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
}

function byIdLookup(data) {
  const map = data && data.byId ? data.byId : {};
  return (id) => map[id] || null;
}

export function profileChips(profile, hidden) {
  if (!profile) return '';
  const chips = [];
  for (const s of profile.styles || []) chips.push(`<span class="chip on">${esc(s)}</span>`);
  for (const c of profile.colours || []) chips.push(`<span class="chip">${esc(c)}</span>`);
  for (const o of profile.occasions || []) chips.push(`<span class="chip">${esc(o)}</span>`);
  if (profile.budget) chips.push(`<span class="chip">HK$${Math.round(profile.budget.min).toLocaleString('en-US')}–${Math.round(profile.budget.max).toLocaleString('en-US')}</span>`);
  if (profile.wheelBoost) chips.push(`<span class="chip on">🎡 +${esc(profile.wheelBoost)}</span>`);
  const avoid = (profile.avoidColours || []).map((c) => `<span class="chip avoid">${esc(c)}</span>`).join('');
  const hiddenNote = hidden && hidden.count
    ? `<span class="fy-hidden">${esc(isZh() ? `已隱藏 ${hidden.count} 件你避開嘅顏色` : `${hidden.count} items in colours you avoid are hidden`)}</span>`
    : '';
  return `${chips.join('')}${avoid}${hiddenNote}`;
}

export function whyBand(data) {
  if (!data) return '';
  if (data.coldStart) {
    return `<div class="fy-band cold">
      <div><div class="fy-label">Get your own ranking</div>
        <p class="fy-pull">${esc(isZh() ? '答 10 條問題，呢個列表就會按你嘅風格、顏色、場合同預算重新排序。' : 'Answer 10 questions and this list reorders around your style, palette, occasions and budget.')}</p>
        <a class="btn btn-primary btn-sm" href="#/welcome">${esc(isZh() ? '開始 10 題問卷 →' : 'Start the 10-question profile →')}</a></div>
    </div>`;
  }
  const p = data.profile || {};
  const lookup = byIdLookup(data);
  const before = (data.before || []).slice(0, 3).map((id) => pname(lookup(id)) || id);
  const after = (data.after || []).slice(0, 3).map((id) => pname(lookup(id)) || id);
  const hiddenIds = (data.hidden && data.hidden.ids) || [];
  const hiddenNames = hiddenIds.slice(0, 5).map((id) => {
    const x = lookup(id);
    return x ? `${id} ${pname(x)}` : id;
  });
  return `<div class="fy-band">
    <div>
      <div class="fy-label">${esc(isZh() ? '因為你揀咗' : 'Because you chose')}</div>
      <p class="fy-pull">${esc(isZh() ? '你嘅答案直接決定咗排序；每個分數都來自同一條規則。' : 'Your answers directly shape the order — and every point comes from one stated rule.')}</p>
      <div class="chips">${profileChips(p, data.hidden)}</div>
      <div class="fy-weights"><span>Style 30</span><span>Colour 20</span><span>Occasion 15</span><span>Budget 10</span><span>Wardrobe 10</span><span>Behaviour 15</span></div>
    </div>
    <div>
      <div class="fy-label">${esc(isZh() ? '我哋幫你收起咗' : 'What we hid for you')}</div>
      <p class="fy-pull">${esc(isZh() ? `你避開嘅顏色：${(p.avoidColours || []).join('、') || '—'}。` : `You asked to avoid: ${(p.avoidColours || []).join(', ') || '—'}.`)}</p>
      <div class="fy-note">${esc(isZh() ? `${data.hidden.count} 件已從「為你推薦」隱藏，但用搜尋仍然搵得到。` : `${data.hidden.count} items are left out of For You — still findable by search.`)}</div>
      <div class="fy-mini-list">${hiddenNames.map((x) => `<span>${esc(x)}</span>`).join('')}</div>
    </div>
    <div>
      <div class="fy-label">${esc(isZh() ? '答題前 → 答題後' : 'Before → after your answers')}</div>
      <div class="fy-ba">
        <div><b>${esc(isZh() ? '預設' : 'Default')}</b><span>${esc(before.join(' · '))}</span></div>
        <div><b>${esc(isZh() ? '為你' : 'For you')}</b><span>${esc(after.join(' · '))}</span></div>
      </div>
      <div class="fy-note">${esc(isZh() ? '同一個目錄，兩個唔同次序；每一分都可追溯到你嘅答案或行為。' : 'Same catalogue, a different order — every point traceable to an answer or behaviour.')}</div>
    </div>
  </div>`;
}

export function bindWhy(root, data, { onChanged } = {}) {
  if (!root) return;
  root.querySelectorAll('[data-why]').forEach((btn) => {
    if (btn.dataset.whyBound) return;
    btn.dataset.whyBound = '1';
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const item = (data.items || []).find((x) => x.id === btn.dataset.why);
      if (item) openWhyDrawer(item, data, { onChanged });
    });
  });
}

export function openWhyDrawer(item, data, { onChanged } = {}) {
  closeWhyDrawer();
  const lookup = byIdLookup(data);
  const zh = isZh();
  const rows = (item.breakdown || []).map((part) => {
    const max = part.max || 0;
    const pct = max > 0 ? Math.max(0, Math.min(100, Math.round((part.points / max) * 100))) : 0;
    const zero = part.points === 0;
    const neg = part.points < 0;
    return `<div class="why-row${zero ? ' zero' : ''}${neg ? ' neg' : ''}" data-part="${esc(part.key)}">
      <div class="why-row-top"><span class="why-row-label">${esc(zh ? part.label.zh : part.label.en)}</span>
        <span class="why-row-pts">${neg ? '' : ''}${esc(String(part.points))} / ${esc(String(max))}</span></div>
      <div class="why-bar"><i style="width:${pct}%"></i></div>
      <div class="why-row-detail">${esc(zh ? part.detail.zh : part.detail.en)}</div>
    </div>`;
  }).join('');
  const reasons = (item.reasons || []).map((r) => `<li>${esc(zh ? r.zh : r.en)}</li>`).join('');
  const beforeTop = (data.before || []).slice(0, 5);
  const afterTop = (data.after || []).slice(0, 5);
  const lookupName = (id) => { const x = lookup(id); return x ? `${id} ${pname(x)}` : id; };
  const hiddenColours = (data.hidden && data.hidden.colours) || [];
  const hiddenIds = (data.hidden && data.hidden.ids) || [];
  const boost = data.boost && data.boost.style
    ? `<div class="why-boost">🎡 ${esc(zh ? `輪盤加咗 ${data.boost.style}` : `Wheel boost: +${data.boost.style}`)} — ${esc(zh ? '排名已即時更新' : 'ranking refreshed')}</div>` : '';

  const box = document.createElement('div');
  box.className = 'why-layer';
  box.innerHTML = `
    <div class="why-backdrop" data-why-close></div>
    <aside class="why-drawer" role="dialog" aria-modal="true" aria-labelledby="why-title">
      <div class="why-head">
        <div>
          <div class="why-kicker">SPS · ${esc(String(item.match))} / 100</div>
          <h3 id="why-title">${esc(zh ? '點解推薦呢件？' : 'Why this recommendation?')}</h3>
        </div>
        <button type="button" class="why-close" data-why-close aria-label="${esc(zh ? '關閉' : 'Close')}">✕</button>
      </div>
      <div class="why-prod">
        <div class="why-thumb"><img src="${esc(item.image || '')}" alt="" /></div>
        <div class="why-prod-info">
          <div class="why-name">${esc(pname(item))}</div>
          <div class="why-meta">${esc(item.brand || '')} · ${esc(item.colorName || '')} · ${esc(fmtPrice(item.price))}</div>
          <div class="why-chips"><span class="chip on">${esc(zh ? '為你推薦' : 'For you')}</span>${(item.style || []).slice(0, 2).map((s) => `<span class="chip">${esc(s)}</span>`).join('')}</div>
        </div>
        <div class="why-score"><b>${esc(String(item.match))}</b><span>${esc(zh ? '配對分' : 'MATCH')}</span></div>
      </div>
      <div class="why-scroll">
        ${boost}
        ${reasons ? `<div class="why-reasons"><div class="why-sub">${esc(zh ? '因為你揀咗' : 'Because you chose')}</div><ul>${reasons}</ul></div>` : ''}
        <div class="why-sub">${esc(zh ? '100 分點計出嚟' : 'How the 100 points add up')}</div>
        <div class="why-rows">${rows}</div>
        ${data.hidden && data.hidden.count ? `<div class="why-hidden">🚫 <b>${esc(zh ? `已隱藏 ${data.hidden.count} 件` : `${data.hidden.count} hidden`)}</b> — ${esc(zh ? '你避開嘅顏色' : 'colours you avoid')}: ${esc(hiddenColours.join('、') || (data.profile.avoidColours || []).join('、'))}.
          <div class="why-ids">${esc(hiddenIds.slice(0, 8).map(lookupName).join(' · '))}${hiddenIds.length > 8 ? ' …' : ''}</div></div>` : ''}
        <div class="why-sub">${esc(zh ? '預設 → 為你' : 'Default order → For you')}</div>
        <div class="why-ba">
          <div><b>${esc(zh ? '預設' : 'Default')}</b><ol>${beforeTop.map((id) => `<li>${esc(lookupName(id))}</li>`).join('')}</ol></div>
          <div><b>${esc(zh ? '為你' : 'For you')}</b><ol>${afterTop.map((id) => `<li>${esc(lookupName(id))}</li>`).join('')}</ol></div>
        </div>
      </div>
      <div class="why-actions">
        <button type="button" class="btn btn-primary btn-sm" data-why-notme>${esc(zh ? '唔啱我' : 'Not for me')}</button>
        <button type="button" class="btn btn-ghost btn-sm" data-why-edit>${esc(zh ? '改答案' : 'Edit answers')}</button>
        <button type="button" class="btn btn-ghost btn-sm" data-why-reset>${esc(zh ? '重設個人化' : 'Reset personalisation')}</button>
      </div>
      <div class="why-foot">${esc(zh ? '分數同原因由同一份計算產生；同樣答案 → 同樣次序。避開顏色係硬性過濾，擁有嘅單品會排除。' : 'The score and the reasons come from the same computation: same answers → same order. Avoided colours are a hard filter; owned items are excluded.')}</div>
    </aside>`;
  document.body.appendChild(box);
  document.body.classList.add('why-open');

  const close = () => closeWhyDrawer();
  box.querySelectorAll('[data-why-close]').forEach((el) => el.addEventListener('click', close));
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey, { once: true });

  const refresh = async () => {
    close();
    if (typeof onChanged === 'function') await onChanged();
  };
  box.querySelector('[data-why-notme]')?.addEventListener('click', async () => {
    try { await postJSON('/api/recommendations/feedback', { productId: item.id, action: 'not_for_me' }); } catch { /* best effort */ }
    await refresh();
  });
  box.querySelector('[data-why-reset]')?.addEventListener('click', async () => {
    const z = isZh();
    if (!window.confirm(z ? '重設個人化？你嘅問卷答案同輪盤加成會被清除，列表會變回熱門排序。' : 'Reset personalisation? Your answers and wheel boost will be cleared and the list returns to Popular.')) return;
    try { await postJSON('/api/recommendations/reset', {}); } catch { /* best effort */ }
    await refresh();
  });
  box.querySelector('[data-why-edit]')?.addEventListener('click', () => { close(); location.hash = '#/welcome'; });

  return close;
}

export function closeWhyDrawer() {
  document.querySelectorAll('.why-layer').forEach((el) => el.remove());
  document.body.classList.remove('why-open');
}
