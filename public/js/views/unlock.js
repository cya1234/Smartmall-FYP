// js/views/unlock.js — finish-and-unlock: the onboarding wheel.
// The server has already chosen the coupon and the style boost (/api/wheel/unlock);
// this view only animates to the index it was told and then shows the refreshed picks.
// Reward, odds and the style boost are all server-side, so the draw cannot be gamed
// from the browser and the outcome is reproducible for a given unlock.
import { postJSON } from '../api.js';
import { esc, isZh, productCard, money } from '../ui.js';
import { rememberCoupon } from '../exitIntent.js';
import { getRecommendations, bindWhy, whyBand } from '../recommendUI.js';

const SEGMENTS = [
  { id: 's1', hkd: 1 }, { id: 's2', hkd: 2 }, { id: 's3', hkd: 3 }, { id: 's5', hkd: 5 },
  { id: 's8', hkd: 8 }, { id: 's10', hkd: 10 }, { id: 's12', hkd: 12 }, { id: 'again', again: true },
];
const SEG_COLOURS = ['#2E4BFF', '#0B0B0B', '#FF5A26', '#1F7A4D', '#6B4EFF', '#B03A2B', '#3D7A8A', '#5E594E'];
const CX = 100, CY = 100, R = 94;

const zhL = (zh, en) => (isZh() ? zh : en);

function polar(r, deg) {
  const rad = ((deg - 90) * Math.PI) / 180;
  return { x: CX + r * Math.cos(rad), y: CY + r * Math.sin(rad) };
}
function sectorPath(a0, a1) {
  const p0 = polar(R, a0); const p1 = polar(R, a1);
  const large = a1 - a0 > 180 ? 1 : 0;
  return `M ${CX} ${CY} L ${p0.x.toFixed(2)} ${p0.y.toFixed(2)} A ${R} ${R} 0 ${large} 1 ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} Z`;
}
function wheelSvg() {
  const step = 360 / SEGMENTS.length;
  const sectors = SEGMENTS.map((s, i) => {
    const a0 = i * step; const a1 = a0 + step; const mid = a0 + step / 2;
    const pos = polar(62, mid);
    const label = s.again ? zhL('再轉', 'AGAIN') : `HK$${s.hkd}`;
    return `<path d="${sectorPath(a0, a1)}" fill="${SEG_COLOURS[i % SEG_COLOURS.length]}" stroke="rgba(0,0,0,0.35)" stroke-width="0.8" />
      <text x="${pos.x.toFixed(1)}" y="${(pos.y + 3).toFixed(1)}" text-anchor="middle" font-size="${s.again ? 7.5 : 9.5}" font-weight="800" fill="#fff" style="letter-spacing:-0.2px">${esc(label)}</text>`;
  }).join('');
  return `<svg viewBox="0 0 200 200" width="100%" height="100%" aria-hidden="true">
    <circle cx="${CX}" cy="${CY}" r="${R + 3}" fill="none" stroke="var(--acid-border)" stroke-width="3" />
    ${sectors}
    <circle cx="${CX}" cy="${CY}" r="14" fill="var(--acid-lime)" stroke="var(--acid-border)" stroke-width="2.5" />
    <text x="${CX}" y="${CY + 3.5}" text-anchor="middle" font-size="10" font-weight="900" fill="#0B0B0B">SM</text>
  </svg>`;
}

function oddsList(odds) {
  const rows = (odds || []).filter((o) => !o.again);
  if (!rows.length) return '';
  return `<div class="unlock-odds">${rows.map((o) => `<span>HK$${o.hkd} · ${o.pct}%</span>`).join('')}</div>`;
}

function revealHTML(res, recs, spinResult) {
  const zh = isZh();
  const boost = res.boost || {};
  const coupon = res.coupon || spinResult?.coupon || null;
  const byId = (recs && recs.byId) || {};
  const top = (recs && recs.items) || [];
  const before = (recs && recs.boost && recs.boost.before) || [];
  const after = (recs && recs.boost && recs.boost.after) || top.map((x) => x.id);
  const moved = (recs && recs.boost && recs.boost.moved) || [];
  const nameOf = (id) => { const p = byId[id]; return p ? (zh ? (p.name_zh || p.name) : p.name) : id; };
  const climbing = moved.filter((m) => m.to < m.from);
  const entered = after.filter((id) => before.includes(id) === false && before.length);
  const dropped = before.filter((id) => !after.includes(id));
  const deltaFor = (id) => {
    const bi = before.indexOf(id); const ai = after.indexOf(id);
    if (bi < 0) return after.includes(id) ? `<span class="mv-badge new">${esc(zh ? '新上榜' : 'NEW')}</span>` : '';
    const d = bi - ai;
    if (d > 0) return `<span class="mv-badge up">↑ ${d}</span>`;
    if (d < 0) return `<span class="mv-badge down">↓ ${Math.abs(d)}</span>`;
    return '';
  };

  const cards = recs && !recs.coldStart
    ? `<div class="grid unlock-grid">${top.map((p) => `<div class="unlock-card-wrap">${deltaFor(p.id)}${productCard(p, { rec: p })}</div>`).join('')}</div>`
    : `<div class="unlock-off">${esc(zh ? '個人化目前關閉，所以列表維持熱門排序。想睇輪盤效果，請去「我的」開啟個人化。' : 'Personalisation is off, so the list stays on Popular. Turn it on in Account to see the boost.')}
        <a class="btn btn-ghost btn-sm" href="#/account">${esc(zh ? '去「我的」' : 'Open Account')}</a></div>`;

  const changed = before.length && after.length && before.join(',') !== after.join(',');
  return `<section class="container unlock-wrap">
    <div class="unlock-head">
      <div>
        <h1 class="section-title">${esc(zh ? '轉盤已解鎖' : 'Wheel unlocked')}</h1>
        <p class="section-sub">${esc(zh ? '伺服器決定獎項 · 優惠券即時入帳 · 風格加成已套用' : 'Server-chosen reward · coupon applied · style boost active')}</p>
      </div>
      <div class="unlock-stamp">${esc(zh ? '已完成 10 題' : '10/10 answered')}</div>
    </div>

    <div class="unlock-reward">
      <div class="ticket">
        <div class="ticket-kicker">${esc(zh ? '優惠券' : 'COUPON')}</div>
        ${coupon ? `
          <div class="ticket-code">${esc(coupon.code)}</div>
          <div class="ticket-amt">${esc(zh ? `HK$${coupon.amountHkd} 折扣` : `HK$${coupon.amountHkd} off`)}</div>
          <div class="ticket-note">${esc(zh ? '已存入此瀏覽器；去購物車自動扣減，24 小時內有效。' : 'Saved in this browser; applied automatically in the cart, valid for 24 hours.')}</div>
        ` : `<div class="ticket-code">${esc(zh ? '已解鎖' : 'CLAIMED')}</div>
          <div class="ticket-note">${esc(zh ? '呢個帳戶之前已經解鎖過輪盤獎勵（每個帳戶一次）。' : 'This account already claimed its wheel reward (once per account).')}</div>`}
      </div>
      <div class="boost-card">
        <div class="ticket-kicker">${esc(zh ? '風格加成' : 'STYLE BOOST')}</div>
        <div class="boost-style">+ ${esc(boost.style || '—')}</div>
        <div class="ticket-note">${esc(zh ? `伺服器由你未揀嘅風格入面，揀咗最能令名次變動嘅一個。已寫入你嘅個人化設定。` : 'Chosen on the server from styles you did not pick — the one that visibly moves your list the most. Stored on your profile.')}</div>
      </div>
    </div>

    ${recs && !recs.coldStart ? `
    <div class="unlock-refresh">
      <h2 class="section-title">${esc(zh ? '重新排序嘅推薦' : 'Your refreshed picks')}</h2>
      <p class="section-sub">${esc(changed
        ? (zh ? `因為加咗 ${boost.style}，前 5 名有變：${entered.map(nameOf).join('、') || '—'} 上榜${dropped.length ? `，${dropped.map(nameOf).join('、')} 跌出` : ''}。`
              : `With +${boost.style}, the top 5 changed: ${entered.map(nameOf).join(', ') || '—'} moved in${dropped.length ? `; ${dropped.map(nameOf).join(', ')} moved out` : ''}.`)
        : (zh ? `因為加咗 ${boost.style}，清單已重新排序（前 5 名剛好冇變，下面係升幅最大嘅單品）。`
              : `With +${boost.style} the list was re-ranked (the top 5 happened to hold; biggest climbers below).`))}</p>
      <div class="unlock-moves">
        ${climbing.slice(0, 4).map((m) => `<span class="move-chip">${esc(nameOf(m.id))} <b>#${m.from} → #${m.to}</b></span>`).join('')}
      </div>
      ${cards}
      ${whyBand(recs)}
    </div>` : cards}

    <div class="unlock-actions">
      <button class="btn btn-primary" data-go="/">${esc(zh ? '睇你嘅新首頁 →' : 'See your new home →')}</button>
      <button class="btn btn-ghost" data-go="/shop">${esc(zh ? '去商店睇全部排序' : 'Browse the ranked shop')}</button>
      <button class="btn btn-ghost" data-go="/survey">${esc(zh ? '再玩 3 題轉盤' : 'Play the 3-question wheel')}</button>
    </div>
    <div class="unlock-fineprint">${esc(zh
      ? '獎項由伺服器按公開機率決定（HK$1–12，另有一格「再轉」）；每次轉盤成本約 HK$3.92–5.36，以 HK$200 客單價計，回本期約 +2.68 個百分點。呢個係 FYP 示範，優惠券只喺本地示範店有效。'
      : 'The prize is drawn on the server from published odds (HK$1–12 plus an “again” segment). Each spin costs ≈ HK$3.92–5.36; at a HK$200 basket the break-even lift is +2.68 pp. FYP demo only — coupons are valid in the local demo store.')}</div>
  </section>`;
}

export async function render(root, ctx) {
  const zh = isZh();
  root.innerHTML = `<section class="container unlock-wrap"><div class="card">${esc(zh ? '正在準備輪盤…' : 'Preparing the wheel…')}</div></section>`;

  let res;
  try {
    res = await postJSON('/api/wheel/unlock', {});
  } catch {
    root.innerHTML = `<section class="container unlock-wrap"><div class="card"><h2 class="section-title">${esc(zh ? '輪盤暫時未能連接' : 'Wheel unavailable')}</h2>
      <p class="muted">${esc(zh ? '請確認伺服器已啟動，然後再試。' : 'Check the server is running and try again.')}</p>
      <a class="btn btn-primary" href="#/">${esc(zh ? '返回首頁' : 'Back to home')}</a></div></section>`;
    return;
  }

  const already = Boolean(res.alreadyUnlocked);
  if (!already && res.coupon) {
    // Same browser-side coupon slot the survey wheel uses, so the cart discounts it.
    try { rememberCoupon(res.coupon); } catch { /* ignore */ }
  }

  const paintReady = () => {
    const segmentIdx = Number.isInteger(res.index) ? res.index : 0;
    root.innerHTML = `<section class="container unlock-wrap">
      <div class="unlock-head">
        <div>
          <h1 class="section-title">${esc(zh ? '轉動你嘅風格輪盤' : 'Spin your style wheel')}</h1>
          <p class="section-sub">${esc(zh ? '10 題完成 — 伺服器已為你抽好獎項，轉動只係揭曉。' : '10 questions done — the server has already picked your reward; the spin reveals it.')}</p>
        </div>
        <div class="unlock-stamp">${esc(zh ? '第 1 步 / 共 2 步' : 'Step 1 of 2')}</div>
      </div>
      <div class="unlock-stage">
        <div class="wheel-holder">
          <div class="wheel-pin">▼</div>
          <div id="unlock-wheel" class="wheel-disc">${wheelSvg()}</div>
        </div>
        <div class="unlock-copy">
          <h2>${esc(zh ? '轉一次，解鎖兩樣嘢' : 'One spin unlocks two things')}</h2>
          <ul class="unlock-list">
            <li><b>${esc(zh ? '現金券 HK$1–12' : 'Cash coupon HK$1–12')}</b><span>${esc(zh ? '即時入帳，購物車自動扣減。' : 'Applied instantly; the cart discounts it automatically.')}</span></li>
            <li><b>${esc(zh ? '風格加成 +1' : 'A +1 style boost')}</b><span>${esc(zh ? '由你未揀嘅風格入面揀一個，即時重新排序推薦。' : 'A style you did not pick, chosen to visibly re-rank your picks.')}</span></li>
          </ul>
          <div class="unlock-odds-wrap">
            <div class="unlock-odds-label">${esc(zh ? '公開機率' : 'Published odds')} <span>${esc(zh ? '（伺服器決定）' : '(server-chosen)')}</span></div>
            ${oddsList(res.odds)}
          </div>
          <button class="btn btn-primary btn-lg" id="unlock-spin">${esc(zh ? '轉動輪盤' : 'Spin the wheel')}</button>
          <div class="unlock-fineprint">${esc(zh ? '「再轉」格會再抽一次；同一帳戶只會發一張優惠券。' : 'The “again” segment re-draws; one coupon per account.')}</div>
        </div>
      </div>
    </section>`;
    const wheel = root.querySelector('#unlock-wheel');
    const btn = root.querySelector('#unlock-spin');
    btn?.addEventListener('click', () => {
      if (btn.disabled) return;
      btn.disabled = true;
      btn.textContent = zh ? '轉動中…' : 'Spinning…';
      const step = 360 / SEGMENTS.length;
      const target = 360 * 4 + 360 - (segmentIdx * step + step / 2);
      if (wheel) {
        wheel.style.transition = 'transform 3.2s cubic-bezier(0.15, 0.9, 0.15, 1)';
        wheel.style.transform = `rotate(${target}deg)`;
      }
      setTimeout(async () => {
        let recs = null;
        try { recs = await getRecommendations({ scope: 'home', limit: 5, compare: true }); } catch { recs = null; }
        if (recs) recs.byId = Object.fromEntries((ctx.products || []).map((p) => [p.id, p]));
        paintReveal(recs);
      }, 3300);
    });
  };

  const paintReveal = (recs) => {
    root.innerHTML = revealHTML(res, recs, res);
    root.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => ctx.navigate(b.dataset.go)));
    if (recs && !recs.coldStart) {
      bindWhy(root, recs, { onChanged: async () => { await render(root, ctx); } });
    }
  };

  if (already) {
    let recs = null;
    try { recs = await getRecommendations({ scope: 'home', limit: 5, compare: true }); } catch { recs = null; }
    if (recs) recs.byId = Object.fromEntries((ctx.products || []).map((p) => [p.id, p]));
    paintReveal(recs);
    return;
  }
  paintReady();
}
