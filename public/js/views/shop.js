// js/views/shop.js — browse / search / filter the catalog, with For You ranking.
import { productCard, emptyState, esc, t, isZh, money } from '../ui.js';
import { track } from '../exitIntent.js';
import { getRecommendations, bindWhy, whyBand, profileChips, countLabel } from '../recommendUI.js';

export async function render(root, ctx) {
  const categories = [...new Set(ctx.products.map((p) => p.category))];
  const sortOptions = [
    ['for-you', isZh() ? '為你推薦' : 'For you'],
    ['featured', isZh() ? '預設排序' : 'Default order'],
    ['price-asc', isZh() ? '價格：低 → 高' : 'Price: Low → High'],
    ['price-desc', isZh() ? '價格：高 → 低' : 'Price: High → Low'],
    ['rating', isZh() ? '評價最高' : 'Top rated'],
  ];
  // Budget bands are stored in USD; labels render in the active currency.
  const bands = [
    { id: 'low', max: 75, label: `< ${money(75)}` },
    { id: 'mid', min: 75, max: 150, label: `${money(75)}–${money(150)}` },
    { id: 'high', min: 150, label: `> ${money(150)}` },
  ];

  // Ranking payload. Failing to load it must never block browsing: fall back to
  // the catalogue order with no badges.
  let recs = null;
  try { recs = await getRecommendations({ scope: 'shop', limit: 200, compare: true }); } catch { recs = null; }
  if (recs) recs.byId = Object.fromEntries(ctx.products.map((p) => [p.id, p]));
  let recById = new Map((recs?.items || []).map((x) => [x.id, x]));
  let recRank = new Map((recs?.items || []).map((x, i) => [x.id, i]));
  let hasRec = Boolean(recs && !recs.coldStart);
  const initialSort = ctx.state.shopSort || (recs ? 'for-you' : 'featured');

  root.innerHTML = `
    <section class="container">
      <h1 class="section-title">${esc(t('nav.shop'))}</h1>
      <p class="section-sub">${esc(isZh() ? '關鍵字搜尋加上篩選，找不到就描述一下場合，我們幫你配。' : 'Keyword search with filters — or describe an occasion and we will pick for you.')}</p>

      <div id="shop-fy"></div>

      <div class="searchbar">
        <input class="input" id="shop-q" type="search" placeholder="${esc(isZh() ? '搜尋商品，例如「亞麻襯衫」、「滑雪外套」…' : 'Search products, e.g. “linen shirt”, “ski jacket”…')}" value="${esc(ctx.state.shopQuery || '')}" />
        <select class="input" id="shop-sort" style="max-width:210px">
          ${sortOptions.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('')}
        </select>
      </div>

      <div class="chips" style="margin:16px 0">
        <button class="chip ${!ctx.state.shopCategory ? 'active' : ''}" data-cat="">${esc(isZh() ? '全部' : 'All')}</button>
        ${categories.map((c) => `<button class="chip ${ctx.state.shopCategory === c ? 'active' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}
      </div>

      <div class="chips" style="margin:0 0 20px">
        ${bands.map((b) => `<button class="chip ${ctx.state.shopBudget === b.id ? 'active' : ''}" data-band="${b.id}">${b.label}</button>`).join('')}
      </div>

      <div class="grid" id="shop-grid"></div>
      <div id="shop-why-band"></div>
    </section>
  `;

  const grid = root.querySelector('#shop-grid');
  const qInput = root.querySelector('#shop-q');
  const sortSel = root.querySelector('#shop-sort');
  const fyBar = root.querySelector('#shop-fy');
  const whyBandEl = root.querySelector('#shop-why-band');
  sortSel.value = sortOptions.some(([v]) => v === initialSort) ? initialSort : 'for-you';

  function paintRecBar() {
    if (!recs) { fyBar.innerHTML = ''; whyBandEl.innerHTML = ''; return; }
    const editable = `<div class="fy-head-actions">
        <a class="btn btn-ghost btn-sm" href="#/welcome">${esc(isZh() ? '改答案' : 'Edit answers')}</a>
        ${hasRec ? `<button type="button" class="btn btn-ghost btn-sm" data-fy-reset>${esc(isZh() ? '重設個人化' : 'Reset personalisation')}</button>` : ''}
      </div>`;
    if (recs.coldStart) {
      fyBar.innerHTML = `<div class="shop-fy cold">
        <div class="shop-fy-text"><b>${esc(isZh() ? '而家係熱門排序' : 'Showing Popular right now')}</b>
          <span>${esc(isZh() ? '答 10 條問題，呢個目錄就會按你嘅口味重新排序，每件都有分數同原因。' : 'Answer 10 questions and this catalogue reorders around your taste — with a score and a reason for every item.')}</span></div>
        <a class="btn btn-primary btn-sm" href="#/welcome">${esc(isZh() ? '開始 10 題問卷 →' : 'Start the 10-question profile →')}</a>
      </div>`;
      whyBandEl.innerHTML = whyBand(recs);
      return;
    }
    fyBar.innerHTML = `<div class="shop-fy">
      <div class="shop-fy-text"><b>${esc(isZh() ? '為你推薦排序' : 'For you ranking')}</b>
        <span>${esc(countLabel(recs))}</span></div>
      <div class="chips">${profileChips(recs.profile, recs.hidden)}</div>
      ${editable}
    </div>`;
    whyBandEl.innerHTML = whyBand(recs);
    fyBar.querySelector('[data-fy-reset]')?.addEventListener('click', async () => {
      const z = isZh();
      if (!window.confirm(z ? '重設個人化？問卷答案同輪盤加成會被清除。' : 'Reset personalisation? Answers and wheel boost will be cleared.')) return;
      try { await fetch('/api/recommendations/reset', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }); } catch { /* best effort */ }
      await refreshRecs();
    });
  }

  async function refreshRecs() {
    try { recs = await getRecommendations({ scope: 'shop', limit: 200, compare: true }); } catch { recs = null; }
    if (recs) recs.byId = Object.fromEntries(ctx.products.map((p) => [p.id, p]));
    recById = new Map((recs?.items || []).map((x) => [x.id, x]));
    recRank = new Map((recs?.items || []).map((x, i) => [x.id, i]));
    hasRec = Boolean(recs && !recs.coldStart);
    paintRecBar();
    apply();
  }

  function apply() {
    let list = [...ctx.products];
    const q = (qInput.value || '').trim().toLowerCase();
    const cat = ctx.state.shopCategory;
    const band = bands.find((b) => b.id === ctx.state.shopBudget);
    const sort = sortSel.value;

    if (q) {
      list = list.filter((p) => {
        const hay = `${p.name} ${p.name_zh || ''} ${p.brand} ${p.category} ${p.subcategory} ${p.colorName} ${p.material} ${p.tags.join(' ')} ${p.description_zh || ''}`.toLowerCase();
        return hay.includes(q);
      });
      // Record one event per distinct query (not per keystroke).
      if (q.length >= 2 && q !== lastTrackedQuery) {
        lastTrackedQuery = q;
        track('search', qInput.value.trim());
      }
    }
    if (cat) list = list.filter((p) => p.category === cat);
    if (band) {
      if (band.min != null) list = list.filter((p) => p.price >= band.min);
      if (band.max != null) list = list.filter((p) => p.price <= band.max);
    }

    if (sort === 'for-you' && recs) {
      // For You without a search: the API list is the ranking (it already excludes
      // hidden colours and owned items). With a search, every catalogue match stays
      // findable and is ordered by its match where one exists.
      if (!q && !cat && !band && !recs.coldStart) {
        list = recs.items.slice();
      } else {
        list.sort((a, b) => {
          const ra = recRank.has(a.id) ? recRank.get(a.id) : 9999;
          const rb = recRank.has(b.id) ? recRank.get(b.id) : 9999;
          return ra - rb || String(a.id).localeCompare(String(b.id));
        });
      }
    } else if (sort === 'price-asc') list.sort((a, b) => a.price - b.price);
    else if (sort === 'price-desc') list.sort((a, b) => b.price - a.price);
    else if (sort === 'rating') list.sort((a, b) => b.rating - a.rating);

    grid.innerHTML = list.length
      ? list.map((p) => productCard(p, hasRec && recById.has(p.id) ? { rec: recById.get(p.id) } : {})).join('')
      : emptyState('🔎', isZh() ? '沒有符合的商品' : 'No matches', isZh() ? '換個關鍵字或清除篩選條件。' : 'Try a different keyword or clear the filters.');
    grid.querySelectorAll('.product-card').forEach((el) => {
      el.addEventListener('click', () => ctx.navigate(`/product/${el.dataset.id}`));
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter') ctx.navigate(`/product/${el.dataset.id}`); });
    });
    if (recs) bindWhy(grid, recs, { onChanged: refreshRecs });
    // While typing, keep "For you" sort selected; a keyword search still ranks by match.
    if (sortSel.value === 'for-you' && recs) { /* handled above */ }
  }

  let timer;
  let lastTrackedQuery = '';
  qInput.addEventListener('input', () => {
    ctx.state.shopQuery = qInput.value;
    clearTimeout(timer);
    timer = setTimeout(apply, 180);
  });
  sortSel.addEventListener('change', () => {
    ctx.state.shopSort = sortSel.value;
    apply();
  });
  root.querySelectorAll('[data-cat]').forEach((b) =>
    b.addEventListener('click', () => {
      ctx.state.shopCategory = b.dataset.cat || '';
      root.querySelectorAll('[data-cat]').forEach((x) => x.classList.toggle('active', x === b));
      apply();
    }));
  root.querySelectorAll('[data-band]').forEach((b) =>
    b.addEventListener('click', () => {
      ctx.state.shopBudget = ctx.state.shopBudget === b.dataset.band ? '' : b.dataset.band;
      root.querySelectorAll('[data-band]').forEach((x) => x.classList.toggle('active', x.dataset.band === ctx.state.shopBudget));
      apply();
    }));

  paintRecBar();
  apply();
}
