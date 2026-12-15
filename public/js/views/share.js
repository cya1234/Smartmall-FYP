// js/views/share.js — an expiring friend-feedback page (#/share/<token>).
// Friends do not need an account: they open the link, see the look and the message, and
// reply with one thing that works and one thing to improve.
import { getJSON, postJSON } from '../api.js';
import { esc, isZh, toast } from '../ui.js';

export async function render(root, ctx, token = null) {
  const zh = isZh();
  if (!token) { root.innerHTML = `<section class="container"><div class="card">${esc(zh ? '無效連結。' : 'Invalid link.')}</div></section>`; return; }
  let s;
  try { s = await getJSON(`/api/agent/share/${encodeURIComponent(token)}`); } catch { s = null; }

  function paint() {
    if (!s || s.expired) {
      root.innerHTML = `<section class="container" style="max-width:640px">
        <h1 class="section-title">${esc(zh ? '穿搭意見邀請' : 'Outfit feedback request')}</h1>
        <div class="card"><p>${esc(zh ? '這個連結已過期或不存在。朋友分享連結 24 小時後失效。' : 'This link has expired or does not exist. Friend-share links expire after 24 hours.')}</p></div>
      </section>`;
      return;
    }
    root.innerHTML = `<section class="container" style="max-width:680px">
      <h1 class="section-title">${esc(zh ? '想請你俾少少穿搭意見' : 'A quick outfit opinion, please')}</h1>
      <p class="section-sub">${esc(zh
        ? `${s.ownerName} 想聽你意見。唔急嘅 — 講「一樣 OK 嘅地方」同「一樣可以改進嘅地方」就得，唔使評分。`
        : `${s.ownerName} would like your quick take. No pressure — one thing that works and one thing to improve are enough.`)}</p>

      <div class="card share-card">
        ${s.image ? `<div class="feed-img"><img src="${esc(s.image)}" alt="${esc(zh ? '穿搭相片' : 'Outfit photo')}" /></div>` : ''}
        ${s.product ? `<p class="muted small">${esc(zh ? '商品' : 'Product')}：${esc(s.product)}</p>` : ''}
        ${s.message ? `<p class="small">${esc(s.message)}</p>` : ''}
        ${s.aesrec ? `<p class="muted small">${esc(zh ? 'Aesrec 參考' : 'Aesrec reference')}：${s.aesrec.aesrec_score} / 100（${esc(zh ? (s.aesrec.band?.zh || '') : (s.aesrec.band?.en || ''))}）</p>` : ''}
        <p class="muted small">🔒 ${esc(zh ? `連結將於 ${new Date(s.expiresAt).toLocaleString()} 失效；相片已移除 EXIF。` : `Link expires ${new Date(s.expiresAt).toLocaleString()}; photo has no EXIF.`)}</p>
      </div>

      <div class="card">
        <h3 style="margin-top:0">${esc(zh ? '你的意見' : 'Your feedback')}</h3>
        <label class="muted small">${esc(zh ? '點稱呼你？' : 'Your name (optional)')}</label>
        <input id="fb-name" class="search-input" style="width:100%;margin:4px 0 12px" maxlength="40" />
        <label class="muted small">${esc(zh ? '👍 一樣 OK 嘅地方' : '👍 One thing that works')}</label>
        <input id="fb-works" class="search-input" style="width:100%;margin:4px 0 12px" maxlength="200" placeholder="${esc(zh ? '例如：顏色好襯、層次分明' : 'e.g. the colours work')}" />
        <label class="muted small">${esc(zh ? '🔧 一樣可以改進嘅地方' : '🔧 One thing to improve')}</label>
        <input id="fb-improve" class="search-input" style="width:100%;margin:4px 0 12px" maxlength="200" placeholder="${esc(zh ? '例如：可以加件外套、換對鞋' : 'e.g. add a jacket')}" />
        <button class="btn btn-primary" id="fb-send">${esc(zh ? '送出意見' : 'Send feedback')}</button>
        <p id="fb-msg" class="muted small" style="margin:10px 0 0"></p>
      </div>

      ${(s.feedback || []).length ? `<div class="card">
        <h3 style="margin-top:0">${esc(zh ? '朋友意見' : 'Feedback so far')}</h3>
        ${s.feedback.map((f) => `<div class="fb-item"><strong>${esc(f.name)}</strong>
          <p class="small" style="margin:4px 0 0">👍 ${esc(f.works || '—')}</p>
          <p class="small" style="margin:2px 0 0">🔧 ${esc(f.improve || '—')}</p></div>`).join('')}
      </div>` : ''}
      <p class="muted small" style="margin-bottom:40px">${esc(zh ? '朋友意見係主觀嘅；最緊要係你自己覺得舒服自在。' : 'Friends’ feedback is subjective — your own comfort matters most.')}</p>
    </section>`;

    root.querySelector('#fb-send')?.addEventListener('click', async () => {
      const name = root.querySelector('#fb-name').value.trim() || (zh ? '朋友' : 'A friend');
      const works = root.querySelector('#fb-works').value.trim();
      const improve = root.querySelector('#fb-improve').value.trim();
      if (!works && !improve) { root.querySelector('#fb-msg').textContent = zh ? '至少寫一樣。' : 'Please write at least one.'; return; }
      try {
        const r = await postJSON(`/api/agent/share/${encodeURIComponent(token)}/feedback`, { name, works, improve });
        if (!r.ok) throw new Error(r.error || 'failed');
        toast(zh ? '已送出，多謝！' : 'Sent — thank you!');
        s = await getJSON(`/api/agent/share/${encodeURIComponent(token)}`);
        paint();
      } catch (err) {
        root.querySelector('#fb-msg').textContent = (zh ? '送出失敗：' : 'Failed: ') + (err.message || err);
      }
    });
  }

  paint();
}
