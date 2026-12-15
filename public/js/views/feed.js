// js/views/feed.js — the outfit wall. Posts are either an outfit share (photo and/or
// text) or a try-on poll that other registered users vote on.
import { getJSON, postJSON } from '../api.js';
import { esc, isZh, toast, fmtPrice, pName, mediaInner } from '../ui.js';
import { refreshBadges } from '../socialBus.js';

function timeAgo(iso, zh) {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return zh ? `${s} 秒前` : `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return zh ? `${m} 分鐘前` : `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return zh ? `${h} 小時前` : `${h}h ago`;
  return new Date(iso).toLocaleDateString();
}

function shrink(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const max = 900;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      c.getContext('2d').drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad image')); };
    img.src = url;
  });
}

export async function render(root, ctx) {
  const zh = isZh();
  let data;
  try {
    data = await getJSON('/api/social/feed');
  } catch (err) {
    if (String(err.message).includes('401')) {
      root.innerHTML = `<section class="container" style="max-width:560px">
        <h1 class="section-title">${esc(zh ? '穿搭動態牆' : 'Outfit feed')}</h1>
        <div class="card">
          <p>${esc(zh ? '動態牆需要登入後才可使用。' : 'The feed needs an account.')}</p>
          <button class="btn btn-primary" id="go-login">${esc(zh ? '登入 / 註冊' : 'Log in / Sign up')}</button>
        </div>
      </section>`;
      root.querySelector('#go-login').addEventListener('click', () => ctx.navigate('/login'));
      return;
    }
    root.innerHTML = `<section class="container"><div class="card">${esc(zh ? '載入失敗' : 'Could not load the feed')}</div></section>`;
    return;
  }

  let posts = data.posts || [];
  let imageData = null;
  let postType = 'outfit';
  const products = ctx.products || [];

  function pollHtml(p) {
    const pl = p.poll;
    const labels = pl.voteLabels;
    const total = pl.tally.total || 0;
    const pct = (n) => (total ? Math.round((n / total) * 100) : 0);
    return `<div class="poll-box" data-poll="${esc(p.id)}">
      <div class="muted small" style="margin-bottom:8px">${esc(zh ? '朋友投票：這件適合我嗎？' : 'Vote: does this suit me?')}</div>
      <div class="chips">
        ${['love', 'ok', 'no'].map((k) => `<button class="chip ${pl.myVote === k ? 'active' : ''}" data-vote="${k}" data-post="${esc(p.id)}">
          ${esc(zh ? labels[k].zh : labels[k].en)} · ${pl.tally[k]}
        </button>`).join('')}
      </div>
      ${total ? `<div class="poll-bars">
        ${['love', 'ok', 'no'].map((k) => `<div class="poll-bar"><span>${esc(zh ? labels[k].zh : labels[k].en)}</span>
          <div class="bar"><i style="width:${pct(pl.tally[k])}%"></i></div><span class="muted small">${pct(pl.tally[k])}%</span></div>`).join('')}
      </div>` : `<p class="muted small" style="margin:8px 0 0">${esc(zh ? '還沒有人投票。' : 'No votes yet.')}</p>`}
      ${pl.votes.filter((v) => v.comment).length ? `<div class="poll-votes">${pl.votes.filter((v) => v.comment).map((v) =>
        `<div class="muted small">${esc(v.avatar)} <strong>${esc(v.name)}</strong>：${esc(v.comment)}</div>`).join('')}</div>` : ''}
    </div>`;
  }

  function postHtml(p) {
    const authorName = p.author.name;
    return `<article class="card feed-post" data-post="${esc(p.id)}">
      <div class="feed-head">
        <span class="feed-av">${esc(p.author.avatar || '🧑')}</span>
        <div style="flex:1">
          <strong>${esc(authorName)}</strong>
          ${p.mine ? `<span class="tag">${esc(zh ? '我' : 'me')}</span>` : ''}
          <div class="muted small">${esc(timeAgo(p.createdAt, zh))}</div>
        </div>
        ${p.mine ? `<button class="chip" data-del="${esc(p.id)}" title="${esc(zh ? '刪除' : 'Delete')}">🗑</button>` : ''}
      </div>
      ${p.text ? `<p class="feed-text">${esc(p.text)}</p>` : ''}
      ${p.image ? `<div class="feed-img"><img src="${esc(p.image)}" alt="${esc(zh ? '穿搭分享' : 'Outfit share')}" loading="lazy" /></div>` : ''}
      ${p.product ? `<div class="feed-product" data-go-product="${esc(p.product.id)}">
        <span class="fp-thumb">${mediaInner({ id: p.product.id, image: p.product.image, emoji: '👕' }, '1.2rem')}</span>
        <span style="flex:1">${esc(zh ? (p.product.name_zh || p.product.name) : p.product.name)}</span>
        <span class="muted small">${fmtPrice(p.product.price)}</span>
      </div>` : ''}
      ${p.type === 'poll' && p.poll ? pollHtml(p) : ''}
      <div class="feed-actions">
        <button class="chip ${p.likedByMe ? 'active' : ''}" data-like="${esc(p.id)}">${p.likedByMe ? '❤️' : '🤍'} ${p.likes}</button>
      </div>
      <div class="feed-comments">
        ${p.comments.map((c) => `<div class="feed-comment"><strong>${esc(c.name)}</strong> ${esc(c.text)}</div>`).join('')}
        <div class="feed-comment-form">
          <input class="search-input" placeholder="${esc(zh ? '留個言…' : 'Add a comment…')}" data-comment-input="${esc(p.id)}" maxlength="200" />
          <button class="btn btn-ghost btn-sm" data-comment="${esc(p.id)}">${esc(zh ? '留言' : 'Post')}</button>
        </div>
      </div>
    </article>`;
  }

  function paint() {
    root.innerHTML = `<section class="container" style="max-width:760px">
      <h1 class="section-title">${esc(zh ? '✨ 穿搭動態牆' : '✨ Outfit feed')}</h1>
      <p class="section-sub">${esc(zh
        ? '分享你的穿搭，或把試穿結果發起投票，讓其他真實用戶給意見。'
        : 'Share an outfit, or put a try-on look up for a vote from real users.')}</p>

      <div class="card" id="composer">
        <div class="chips" style="margin-bottom:10px">
          <button class="chip ${postType === 'outfit' ? 'active' : ''}" data-type="outfit">${esc(zh ? '👗 分享穿搭' : '👗 Share an outfit')}</button>
          <button class="chip ${postType === 'poll' ? 'active' : ''}" data-type="poll">${esc(zh ? '🗳 試穿投票' : '🗳 Try-on poll')}</button>
        </div>
        <textarea id="f-text" class="search-input" style="width:100%;min-height:64px"
          placeholder="${esc(postType === 'poll' ? (zh ? '說說你想問甚麼（例如：這件適合我嗎？）' : 'Ask your question…') : (zh ? '寫點甚麼…' : 'Say something…'))}" maxlength="280"></textarea>
        ${postType === 'poll' ? `
          <label class="muted small" style="display:block;margin:10px 0 4px">${esc(zh ? '選一件商品' : 'Pick a product')}</label>
          <select id="f-product" class="search-input" style="width:100%">
            ${products.map((p) => `<option value="${esc(p.id)}">${esc(zh ? (p.name_zh || p.name) : p.name)} · ${fmtPrice(p.price)}</option>`).join('')}
          </select>` : `
          <div style="display:flex;align-items:center;gap:10px;margin-top:10px;flex-wrap:wrap">
            <label class="btn btn-ghost btn-sm" style="cursor:pointer">📷 ${esc(zh ? '加入照片' : 'Add a photo')}
              <input type="file" id="f-image" accept="image/*" class="hidden" />
            </label>
            <span id="f-image-name" class="muted small">${esc(zh ? '可選；會壓縮後上傳' : 'Optional; compressed before upload')}</span>
          </div>`}
        <div style="margin-top:12px;display:flex;justify-content:flex-end">
          <button class="btn btn-primary" id="f-send">${esc(zh ? '發佈' : 'Post')}</button>
        </div>
      </div>

      <div id="feed-list">
        ${posts.length ? posts.map(postHtml).join('') : `<div class="card muted">${esc(zh ? '還沒有貼文，做第一個吧。' : 'No posts yet — be the first.')}</div>`}
      </div>
    </section>`;

    // composer
    root.querySelectorAll('[data-type]').forEach((b) => b.addEventListener('click', () => {
      postType = b.dataset.type;
      imageData = null;
      paint();
    }));
    const fileInput = root.querySelector('#f-image');
    if (fileInput) {
      fileInput.addEventListener('change', async () => {
        const f = fileInput.files[0];
        if (!f) return;
        try {
          imageData = await shrink(f);
          root.querySelector('#f-image-name').textContent = isZh() ? '已加入照片 ✓' : 'Photo added ✓';
        } catch {
          toast(zh ? '圖片無法讀取' : 'That image could not be read');
        }
      });
    }
    root.querySelector('#f-send').addEventListener('click', async () => {
      const text = root.querySelector('#f-text').value.trim();
      const productId = postType === 'poll' ? root.querySelector('#f-product')?.value : null;
      if (!text && !imageData && !productId) { toast(zh ? '寫點甚麼或加張照片' : 'Write something or add a photo'); return; }
      try {
        await postJSON('/api/social/feed', {
          text,
          image: postType === 'outfit' ? imageData : null,
          productId,
          type: postType,
        });
        toast(zh ? '已發佈' : 'Posted');
        await render(root, ctx);
      } catch (err) {
        toast((zh ? '發佈失敗：' : 'Post failed: ') + (err.message || ''));
      }
    });

    // interactions
    root.querySelectorAll('[data-like]').forEach((b) => b.addEventListener('click', async () => {
      try { await postJSON(`/api/social/feed/${b.dataset.like}/like`, {}); await reload(); } catch { /* ignore */ }
    }));
    root.querySelectorAll('[data-comment]').forEach((b) => b.addEventListener('click', async () => {
      const input = root.querySelector(`[data-comment-input="${b.dataset.comment}"]`);
      const text = input?.value.trim();
      if (!text) return;
      try {
        await postJSON(`/api/social/feed/${b.dataset.comment}/comments`, { text });
        await reload();
      } catch { /* ignore */ }
    }));
    root.querySelectorAll('[data-vote]').forEach((b) => b.addEventListener('click', async () => {
      try {
        await postJSON(`/api/social/feed/${b.dataset.post}/vote`, { vote: b.dataset.vote, comment: '' });
        await reload();
      } catch { /* ignore */ }
    }));
    root.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
      try { await fetch(`/api/social/feed/${b.dataset.del}`, { method: 'DELETE', credentials: 'same-origin' }); await reload(); } catch { /* ignore */ }
    }));
    root.querySelectorAll('[data-go-product]').forEach((el) => el.addEventListener('click', () => ctx.navigate(`/product/${el.dataset.goProduct}`)));
  }

  async function reload() {
    try {
      const d = await getJSON('/api/social/feed');
      posts = d.posts || [];
      paint();
    } catch { /* ignore */ }
  }

  // A new notification (like/comment/vote from someone else) refreshes the visible feed.
  window.addEventListener('sm:notification', () => { if (location.hash.startsWith('#/feed')) reload(); });

  paint();
  refreshBadges();
}
