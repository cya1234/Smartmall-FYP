// js/views/account.js — account settings: display name, avatar, bio, privacy, password,
// and signing out of every device.
import { getJSON, postJSON } from '../api.js';
import { esc, isZh, toast } from '../ui.js';

const AVATARS = ['🧑', '👩', '👨', '👧', '👦', '🧕', '🧔', '👩‍🦰', '👨‍🦱', '🧑‍💻', '🦊', '🐱'];

function pwHint(pw, zh) {
  if (!pw) return '';
  const p = [];
  if (pw.length < 8) p.push(zh ? '至少 8 個字元' : '8+ characters');
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) p.push(zh ? '要有英文字母和數字' : 'a letter and a digit');
  return p.length ? p.join('、') : (zh ? '✓ 符合要求' : '✓ Meets the rules');
}

export async function render(root, ctx) {
  const zh = isZh();
  let me = null;
  try { me = (await getJSON('/api/auth/me')).user; } catch { /* ignore */ }

  if (!me) {
    root.innerHTML = `<section class="container" style="max-width:560px">
      <h1 class="section-title">${esc(zh ? '帳戶設定' : 'Account settings')}</h1>
      <div class="card">
        <p>${esc(zh ? '請先登入才能修改帳戶資料。' : 'Please log in to change your account.')}</p>
        <button class="btn btn-primary" id="go-login">${esc(zh ? '去登入' : 'Log in')}</button>
      </div>
    </section>`;
    root.querySelector('#go-login').addEventListener('click', () => ctx.navigate('/login'));
    return;
  }

    let avatar = me.avatar || '🧑';
    let consent = { personalisation: true, photo: false, friendSharing: false };
    let pdata = null;
    try { consent = (await getJSON('/api/consent')).consent || consent; } catch { /* defaults */ }
    try { pdata = await getJSON('/api/me/data'); } catch { /* not fatal */ }

    function privacyCard() {
      const p = (pdata && pdata.personalisation) || {};
      const prefs = p.preferences || {};
      const counts = [
        [zh ? '問卷答案' : 'Onboarding answers', p.onboarding ? (zh ? '已儲存' : 'saved') : (zh ? '未填' : 'none')],
        [zh ? '近期瀏覽/收藏' : 'Recent views/saves', String((p.attention || []).length)],
        [zh ? '試穿紀錄' : 'Try-on history', String((p.tryonHistory || []).length)],
        [zh ? '輪盤風格加成' : 'Wheel style boost', prefs.wheelBoost?.style ? `+${prefs.wheelBoost.style}` : (zh ? '無' : 'none')],
        [zh ? '衣櫃單品' : 'Wardrobe items', String((prefs.wardrobeIds || []).length)],
        [zh ? '「唔啱我」標記' : '“Not for me” marks', String((prefs.feedback?.notForMe || []).length)],
      ];
      return `<div class="card" id="a-privacy">
        <h3 style="margin-top:0">${esc(zh ? '個人化與私隱' : 'Personalisation & privacy')}</h3>
        <p class="muted small" style="margin:0 0 12px">${esc(zh
          ? '你嘅答案、輪盤加成、近期瀏覽/收藏同試穿紀錄只會用嚟排「為你推薦」。你可以隨時關閉或清除；相片只會喺本機試穿服務處理，我哋唔會儲存圖像。'
          : 'Your answers, wheel boost, recent views/saves and try-on history are used only to rank For You. You can switch this off or clear it at any time. Photos are processed by the local try-on service; we never store the image.')}</p>
        <label class="consent-row">
          <input type="checkbox" id="c-pers" ${consent.personalisation ? 'checked' : ''} />
          <span><strong>${esc(zh ? '個人化推薦' : 'Personalised recommendations')}</strong><br />
          <span class="muted small">${esc(zh ? '關閉後首頁與商店即時變回熱門排序（Popular）；答案會保留，重開即恢復。' : 'When off, Home and Shop fall back to Popular immediately; your answers are kept and return when you switch it back on.')}</span></span>
        </label>
        <label class="consent-row">
          <input type="checkbox" id="c-photo" ${consent.photo ? 'checked' : ''} />
          <span><strong>${esc(zh ? '試穿相片處理' : 'Try-on photo processing')}</strong><br />
          <span class="muted small">${esc(zh ? '允許你上載嘅相片送到本機 CatVTON 服務試穿；相片唔會上載到雲端或寫入伺服器硬碟。' : 'Allows a photo you upload to be sent to the local CatVTON service. Photos are never uploaded to the cloud or written to server disk.')}</span></span>
        </label>
        <div class="privacy-counts">${counts.map(([k, v]) => `<span><b>${esc(k)}</b>${esc(v)}</span>`).join('')}</div>
        <details class="privacy-raw"><summary>${esc(zh ? '查看我儲存咗嘅資料（JSON）' : 'View the data stored about me (JSON)')}</summary>
          <pre>${esc(JSON.stringify({ account: pdata?.account || null, onboarding: p.onboarding || null, preferences: prefs, consent: p.consent || consent, attentionCount: (p.attention || []).length, tryonHistory: p.tryonHistory || [] }, null, 1))}</pre>
        </details>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
          <button class="btn btn-ghost btn-sm" id="c-reset">${esc(zh ? '重設個人化（保留帳戶）' : 'Reset personalisation (keep account)')}</button>
          <button class="btn btn-ghost btn-sm" id="c-reset-all">${esc(zh ? '清除所有個人資料' : 'Clear all personal data')}</button>
          <a class="btn btn-ghost btn-sm" href="#/welcome">${esc(zh ? '重填 10 題' : 'Redo the 10 questions')}</a>
        </div>
        <p id="c-msg" class="muted small" style="margin:10px 0 0"></p>
      </div>`;
    }

  function paint() {
    root.innerHTML = `<section class="container" style="max-width:640px">
      <h1 class="section-title">${esc(zh ? '帳戶設定' : 'Account settings')}</h1>
      <p class="section-sub">${esc(me.email)}</p>

      <div class="card">
        <h3 style="margin-top:0">${esc(zh ? '個人資料' : 'Profile')}</h3>
        <label class="muted small">${esc(zh ? '顯示名稱' : 'Display name')}</label>
        <input id="a-name" class="search-input" style="width:100%;margin:4px 0 14px" value="${esc(me.name)}" maxlength="40" />

        <label class="muted small">${esc(zh ? '頭像' : 'Avatar')}</label>
        <div class="chips" id="a-avatars" style="margin:6px 0 14px">
          ${AVATARS.map((a) => `<button class="chip ${a === avatar ? 'active' : ''}" data-av="${a}" style="font-size:1.1rem">${a}</button>`).join('')}
        </div>

        <label class="muted small">${esc(zh ? '簡介（最多 160 字）' : 'Bio (max 160 characters)')}</label>
        <textarea id="a-bio" class="search-input" style="width:100%;margin:4px 0 14px;min-height:70px" maxlength="160">${esc(me.bio || '')}</textarea>

        <label style="display:flex;align-items:flex-start;gap:10px;margin:0 0 14px;cursor:pointer">
          <input id="a-private" type="checkbox" ${me.isPrivate ? 'checked' : ''} style="margin-top:3px" />
          <span>
            <strong>${esc(zh ? '私人帳戶' : 'Private account')}</strong><br />
            <span class="muted small">${esc(zh
              ? '你的個人頁與貼文不會出現在動態牆或用戶搜尋；你仍然可以主動私訊任何人。'
              : 'Your profile and posts are hidden from the feed and the user directory. You can still DM anyone.')}</span>
          </span>
        </label>

        <button class="btn btn-primary" id="a-save">${esc(zh ? '儲存個人資料' : 'Save profile')}</button>
        <p id="a-msg" class="muted small" style="margin:10px 0 0"></p>
      </div>

      <div class="card">
        <h3 style="margin-top:0">${esc(zh ? '更改密碼' : 'Change password')}</h3>
        <label class="muted small">${esc(zh ? '目前密碼' : 'Current password')}</label>
        <input id="p-cur" type="password" class="search-input" style="width:100%;margin:4px 0 12px" autocomplete="current-password" />
        <label class="muted small">${esc(zh ? '新密碼' : 'New password')}</label>
        <input id="p-new" type="password" class="search-input" style="width:100%;margin:4px 0 4px" autocomplete="new-password" />
        <p id="p-hint" class="muted small" style="margin:0 0 10px"></p>
        <label class="muted small">${esc(zh ? '確認新密碼' : 'Confirm new password')}</label>
        <input id="p-new2" type="password" class="search-input" style="width:100%;margin:4px 0 14px" autocomplete="new-password" />
        <button class="btn btn-primary" id="p-save">${esc(zh ? '更新密碼' : 'Update password')}</button>
        <p id="p-msg" class="muted small" style="margin:10px 0 0"></p>
      </div>

        ${privacyCard()}

        <div class="card">
          <h3 style="margin-top:0">${esc(zh ? '登入與裝置' : 'Sessions')}</h3>
        <p class="muted small" style="margin:0 0 12px">${esc(zh
          ? '登出所有裝置會結束這個帳戶在每一部機上的登入（包括這部）。忘記密碼重設後亦會自動執行。'
          : 'Signing out of all devices ends every session for this account, including this one. A password reset does this automatically.')}</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <button class="btn btn-ghost" id="s-all">${esc(zh ? '登出所有裝置' : 'Sign out of all devices')}</button>
          <button class="btn btn-ghost" id="s-out">${esc(zh ? '登出' : 'Log out')}</button>
        </div>
      </div>

      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:40px">
        <button class="btn btn-primary" data-go="memory">${esc(zh ? '返回我的頁面' : 'Back to my page')}</button>
        <button class="btn btn-ghost" data-go="feed">${esc(zh ? '去動態牆' : 'Go to the feed')}</button>
      </div>
    </section>`;

    root.querySelectorAll('[data-av]').forEach((b) => b.addEventListener('click', () => {
      avatar = b.dataset.av;
      paint();
    }));
    root.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => ctx.navigate('/' + b.dataset.go)));

    root.querySelector('#a-save').addEventListener('click', async () => {
      try {
        const r = await postJSON('/api/auth/profile', {
          name: root.querySelector('#a-name').value.trim(),
          avatar,
          bio: root.querySelector('#a-bio').value,
          isPrivate: root.querySelector('#a-private').checked,
        });
        if (!r.ok) throw new Error(r.error || 'failed');
        me = r.user;
        ctx.user = r.user;
        toast(isZh() ? '已儲存' : 'Saved');
        root.querySelector('#a-msg').textContent = isZh() ? '已儲存。' : 'Saved.';
      } catch (err) {
        const msg = String(err.message || err);
        root.querySelector('#a-msg').textContent = msg === 'name_required'
          ? (isZh() ? '名稱不能空白。' : 'Name cannot be empty.')
          : (isZh() ? '儲存失敗：' : 'Save failed: ') + msg;
      }
    });

    const pNew = root.querySelector('#p-new');
    pNew.addEventListener('input', () => { root.querySelector('#p-hint').textContent = pwHint(pNew.value, isZh()); });

    root.querySelector('#p-save').addEventListener('click', async () => {
      const cur = root.querySelector('#p-cur').value;
      const next = pNew.value;
      const next2 = root.querySelector('#p-new2').value;
      const msg = root.querySelector('#p-msg');
      if (next !== next2) { msg.textContent = isZh() ? '兩次輸入的新密碼不相同。' : 'The new passwords do not match.'; return; }
      try {
        const r = await postJSON('/api/auth/change-password', { current: cur, next });
        if (!r.ok) throw new Error(r.error || 'failed');
        msg.textContent = isZh() ? '密碼已更新。' : 'Password updated.';
        toast(isZh() ? '密碼已更新' : 'Password updated');
        paint();
      } catch (err) {
        const m = String(err.message || err);
        const map = {
          wrong_password: isZh() ? '目前密碼不正確。' : 'Current password is wrong.',
          same_password: isZh() ? '新密碼不能與舊密碼相同。' : 'The new password must be different.',
          password_too_short: isZh() ? '新密碼至少 8 個字元。' : 'The new password needs at least 8 characters.',
          password_needs_letter_and_digit: isZh() ? '新密碼要有英文字母和數字。' : 'The new password needs a letter and a digit.',
          password_too_common: isZh() ? '這個密碼太常見。' : 'That password is too common.',
        };
        msg.textContent = map[m] || m;
      }
    });

      root.querySelector('#s-all').addEventListener('click', async () => {
      try { await postJSON('/api/auth/logout-all', {}); } catch { /* best effort */ }
      ctx.state.user = null;
      ctx.user = null;
      toast(isZh() ? '已登出所有裝置' : 'Signed out of all devices');
      ctx.navigate('/login');
    });
      root.querySelector('#s-out').addEventListener('click', async () => {
      try { await postJSON('/api/auth/logout', {}); } catch { /* best effort */ }
      ctx.state.user = null;
      ctx.user = null;
      toast(isZh() ? '已登出' : 'Logged out');
        ctx.navigate('/login');
      });

      const saveConsent = async (patch, msg) => {
        try {
          const r = await postJSON('/api/consent', patch);
          consent = r.consent || { ...consent, ...patch };
          const m = root.querySelector('#c-msg');
          if (m) m.textContent = msg;
          toast(msg);
        } catch { toast(zh ? '未能儲存設定' : 'Could not save the setting'); }
      };
      root.querySelector('#c-pers')?.addEventListener('change', (e) => {
        saveConsent({ personalisation: e.target.checked }, e.target.checked
          ? (zh ? '個人化已開啟' : 'Personalisation on')
          : (zh ? '個人化已關閉 — 推薦會用熱門排序' : 'Personalisation off — recommendations use Popular'));
      });
      root.querySelector('#c-photo')?.addEventListener('change', (e) => {
        saveConsent({ photo: e.target.checked }, e.target.checked
          ? (zh ? '已允許本機試穿相片處理' : 'Local try-on photo processing allowed')
          : (zh ? '已停用試穿相片處理' : 'Try-on photo processing off'));
      });
      root.querySelector('#c-reset')?.addEventListener('click', async () => {
        if (!window.confirm(zh ? '重設個人化？問卷答案、輪盤加成、近期瀏覽/收藏同試穿紀錄會被清除，推薦會變回熱門排序。' : 'Reset personalisation? Answers, wheel boost, recent views/saves and try-on history will be cleared and recommendations return to Popular.')) return;
        try { await postJSON('/api/me/reset', { scope: 'personalisation' }); } catch { /* best effort */ }
        try { localStorage.removeItem('smartmall-onboarded'); } catch { /* ignore */ }
        try { pdata = await getJSON('/api/me/data'); } catch { /* ignore */ }
        consent = (pdata && pdata.personalisation && pdata.personalisation.consent) || consent;
        paint();
        toast(zh ? '已重設個人化' : 'Personalisation reset');
      });
      root.querySelector('#c-reset-all')?.addEventListener('click', async () => {
        if (!window.confirm(zh ? '清除所有個人資料？包括搜尋紀錄、問卷答案、輪盤加成、試穿紀錄同同意設定。此操作不能復原。' : 'Clear all personal data? This removes search history, answers, wheel boost, try-on history and consent settings. This cannot be undone.')) return;
        try { await postJSON('/api/me/reset', { scope: 'all' }); } catch { /* best effort */ }
        try { pdata = await getJSON('/api/me/data'); } catch { /* ignore */ }
        try { localStorage.removeItem('smartmall-onboarded'); } catch { /* ignore */ }
        consent = { personalisation: true, photo: false, friendSharing: false };
        paint();
        toast(zh ? '已清除所有個人資料' : 'All personal data cleared');
      });
  }

  paint();
}
