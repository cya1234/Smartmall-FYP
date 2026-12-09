// js/views/wishlist.js — items the shopper saved for later.
import { esc, t, isZh, pName, fmtPrice, mediaInner, emptyState, productCard } from '../ui.js';
import { wishlistIds, removeFromWishlist } from '../wishlist.js';

export function render(root, ctx) {
  const ids = wishlistIds();
  const items = ids
    .map((id) => ctx.products.find((p) => p.id === id))
    .filter(Boolean);

  root.innerHTML = `
    <section class="container">
      <h1 class="section-title">${esc(isZh() ? '❤️ 我的收藏' : '❤️ Saved items')}</h1>
      <p class="section-sub">${esc(isZh()
        ? `${items.length} 件已收藏。收藏只存在這個瀏覽器。`
        : `${items.length} saved. Kept in this browser only.`)}</p>
      ${items.length ? `
        <div class="product-grid" id="wish-grid">
          ${items.map((p) => productCard(p)).join('')}
        </div>` : emptyState('🤍',
          isZh() ? '還沒有收藏' : 'Nothing saved yet',
          isZh() ? '在商品頁或商品卡按愛心就會出現在這裡。' : 'Tap the heart on any product to save it here.')}
    </section>`;

  root.querySelectorAll('.product-card').forEach((el) =>
    el.addEventListener('click', (e) => {
      if (e.target.closest('[data-unwish]')) return;
      ctx.navigate(`/product/${el.dataset.id}`);
    }));

  root.querySelectorAll('[data-unwish]').forEach((btn) =>
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      removeFromWishlist(btn.dataset.unwish);
      render(root, ctx);
    }));
}
