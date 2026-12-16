// js/views/login.js — account page.
//
// Logging in is optional: browsing, the assistant and the score all work signed out.
// An account decides *whose* preferences, history and social identity are recorded.
//
// The page covers the reliability items: a password policy with live feedback, a
// remember-me option, a "forgot password" flow that uses an emailed one-time code (or
// shows the code when no SMTP is configured), and sign-out-of-all-devices.
import { getJSON, postJSON } from '../api.js';
import { esc, t, isZh, toast } from '../ui.js';

function errorText(err, mode) {
  const zh = isZh();
  const map = {
    invalid_credentials: zh ? 'Email 或密碼不正確' : 'Wrong email or password',
    email_taken: zh ? '這個 Email 已被使用，請直接登入' : 'That email is already registered — log in instead',
    password_too_short: zh ? '密碼至少 8 個字元' : 'Password must be at least 8 characters',
    password_needs_letter_and_digit: zh ? '密碼需要同時有英文字母和數字' : 'Password needs at least one letter and one digit',
    password_too_common: zh ? '這個密碼太常見，請換一個' : 'That password is too common — pick another',
    password_too_long: zh ? '密碼太長' : 'Password is too long',
    name_required: zh ? '請填名稱' : 'Please enter your name',
    invalid_email: zh ? 'Email 格式不正確' : 'That email does not look valid',
    too_many_attempts: zh ? '嘗試次數過多，請 5 分鐘後再試' : 'Too many attempts — try again in 5 minutes',
    invalid_code: zh ? '重設碼不正確' : 'That reset code is wrong',
    reset_expired: zh ? '重設碼已過期，請重新申請' : 'The code has expired — request a new one',
    same_password: zh ? '新密碼不能與舊密碼相同' : 'The new password must be different',
    wrong_password: zh ? '目前密碼不正確' : 'Current password is wrong',
    not_signed_in: zh ? '請先登入' : 'Please log in first',
  };
  const key = String(err?.message || err);
  return map[key] || `${mode === 'register' ? (zh ? '註冊失敗' : 'Sign-up failed') : (zh ? '操作失敗' : 'Failed')} (${key})`;
}

/** Small live strength hint; mirrors the server rule so the user is not surprised. */
function passwordHint(pw, zh) {
  if (!pw) return '';
  const problems = [];
  if (pw.length < 8) problems.push(zh ? '至少 8 個字元' : 'at least 8 characters');
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) problems.push(zh ? '要有英文字母和數字' : 'a letter and a digit');
  return problems.length ? problems.join('、') : (zh ? '✓ 密碼符合要求' : '✓ Password meets the rules');
}

export async function render(root, ctx) {
  const state = {
    mode: 'login',       // login | register | forgot | reset
    busy: false,
    error: null,
    info: null,
    user: ctx.state.user || null,
    resetEmail: '',
    mailConfigured: false,
  };

  async function refresh() {
    try {
      const r = await getJSON('/api/auth/me');
      state.user = r.user || null;
      state.mailConfigured = Boolean(r.mail?.configured);
      ctx.state.user = state.user;
    } catch { state.user = null; }
    paint();
  }

  function paint() {
    if (state.user) {
      root.innerHTML = `<section class="container" style="max-width:560px">
        <h1 class="section-title">${esc(isZh() ? '我的帳戶' : 'Your account')}</h1>
        <div class="card">
          <div style="display:flex;align-items:center;gap:12px">
            <span style="font-size:2rem">${esc(state.user.avatar || '🧑')}</span>
            <div>
              <p style="margin:0"><strong>${esc(state.user.name)}</strong>
                ${state.user.isPrivate ? `<span class="tag">${esc(isZh() ? '私人' : 'Private')}</span>` : ''}</p>
              <p class="muted small" style="margin:4px 0 0">${esc(state.user.email)}</p>
            </div>
          </div>
          ${state.user.bio ? `<p class="muted small" style="margin:12px 0 0">${esc(state.user.bio)}</p>` : ''}
          <p class="muted small" style="margin:14px 0 0">${esc(isZh()
            ? '你的搜尋紀錄、偏好與社交內容都存在這個帳戶下，其他人登入看不到。'
            : 'Your searches, preferences and social content are stored under this account.')}</p>
          <div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap">
            <button class="btn btn-ghost" id="a-account">${esc(isZh() ? '帳戶設定' : 'Account settings')}</button>
            <button class="btn btn-ghost" id="a-out">${esc(isZh() ? '登出' : 'Log out')}</button>
            <button class="btn btn-primary" id="a-shop">${esc(isZh() ? '去逛逛' : 'Browse')}</button>
          </div>
        </div>
      </section>`;
      root.querySelector('#a-out').addEventListener('click', async () => {
        try { await postJSON('/api/auth/logout', {}); } catch { /* best effort */ }
        ctx.state.user = null;
        toast(isZh() ? '已登出' : 'Logged out');
        state.user = null;
        paint();
      });
      root.querySelector('#a-account').addEventListener('click', () => ctx.navigate('/account'));
      root.querySelector('#a-shop').addEventListener('click', () => ctx.navigate('/shop'));
      return;
    }

    const isReg = state.mode === 'register';
    const isForgot = state.mode === 'forgot';
    const isReset = state.mode === 'reset';

    root.innerHTML = `<section class="container" style="max-width:520px">
      <h1 class="section-title">${esc(isForgot || isReset
        ? (isZh() ? '重設密碼' : 'Reset password')
        : (isZh() ? '登入 / 註冊' : 'Log in / Sign up'))}</h1>
      <p class="section-sub">${esc(isZh()
        ? '不登入也可以逛商店與試穿；登入後可使用動態牆、私訊與群組，並保存你的偏好。'
        : 'You can browse and try on without an account. Log in for the feed, DMs, groups and saved preferences.')}</p>

      <div class="card">
        ${isForgot || isReset ? `
          <p class="muted small" style="margin:0 0 14px">${esc(isZh()
            ? '輸入你的 Email，我們會發出 6 位數重設碼（30 分鐘內有效）。'
            : 'Enter your email and we will send a 6-digit reset code (valid for 30 minutes).')}</p>
          <label class="muted small">Email</label>
          <input id="f-email" type="email" class="search-input" style="width:100%;margin:4px 0 14px"
                 autocomplete="email" value="${esc(state.resetEmail)}" ${isReset ? 'readonly' : ''} />
          ${isReset ? `
            <label class="muted small">${esc(isZh() ? '重設碼' : 'Reset code')}</label>
            <input id="f-code" inputmode="numeric" class="search-input" style="width:100%;margin:4px 0 14px" placeholder="••••••" />
          ` : ''}
          ${isReset ? `
            <label class="muted small">${esc(isZh() ? '新密碼' : 'New password')}</label>
            <input id="f-pass" type="password" class="search-input" style="width:100%;margin:4px 0 6px" autocomplete="new-password" />
            <p id="pw-hint" class="muted small" style="margin:0 0 14px"></p>
          ` : ''}
        ` : `
          <div class="chips" style="margin-bottom:16px">
            <button class="chip ${!isReg ? 'active' : ''}" id="m-login">${esc(isZh() ? '登入' : 'Log in')}</button>
            <button class="chip ${isReg ? 'active' : ''}" id="m-reg">${esc(isZh() ? '註冊' : 'Sign up')}</button>
          </div>

          ${isReg ? `<label class="muted small">${esc(isZh() ? '顯示名稱' : 'Display name')}</label>
          <input id="f-name" class="search-input" style="width:100%;margin:4px 0 14px" autocomplete="nickname" maxlength="40" />` : ''}

          <label class="muted small">Email</label>
          <input id="f-email" type="email" class="search-input" style="width:100%;margin:4px 0 14px"
                 autocomplete="email" autofocus />

          <label class="muted small">${esc(isZh() ? '密碼' : 'Password')}</label>
          <input id="f-pass" type="password" class="search-input" style="width:100%;margin:4px 0 6px"
                 autocomplete="${isReg ? 'new-password' : 'current-password'}" />
          ${isReg ? `<p id="pw-hint" class="muted small" style="margin:0 0 10px">${esc(isZh() ? '至少 8 個字元，需有英文字母和數字' : 'At least 8 characters, with a letter and a digit')}</p>
          <label class="muted small">${esc(isZh() ? '確認密碼' : 'Confirm password')}</label>
          <input id="f-pass2" type="password" class="search-input" style="width:100%;margin:4px 0 14px" autocomplete="new-password" />
          ` : '<div style="height:8px"></div>'}

          <label style="display:flex;align-items:center;gap:8px;margin:0 0 14px;cursor:pointer">
            <input id="f-remember" type="checkbox" ${isReg ? 'checked' : ''} />
            <span class="small">${esc(isZh() ? '記住我（30 日內免登入）' : 'Remember me (stay signed in for 30 days)')}</span>
          </label>
        `}

        ${state.info ? `<p class="small" style="color:var(--brand);margin:0 0 10px">${esc(state.info)}</p>` : ''}
        ${state.error ? `<p class="small" style="color:var(--warn);margin:0 0 12px">${esc(state.error)}</p>` : ''}

        <button class="btn btn-primary" id="f-submit" style="width:100%" ${state.busy ? 'disabled' : ''}>
          ${esc(state.busy ? '…' : isReg ? (isZh() ? '建立帳戶' : 'Create account')
            : isForgot ? (isZh() ? '發送重設碼' : 'Send reset code')
            : isReset ? (isZh() ? '重設密碼' : 'Reset password')
            : (isZh() ? '登入' : 'Log in'))}
        </button>

        ${isForgot || isReset ? `
          <div style="display:flex;justify-content:space-between;margin-top:14px;flex-wrap:wrap;gap:8px">
            ${isForgot ? `<button class="chip" id="m-reset">${esc(isZh() ? '已有重設碼？' : 'Already have a code?')}</button>` : `<button class="chip" id="m-forgot">${esc(isZh() ? '重新發送重設碼' : 'Send a new code')}</button>`}
            <button class="chip" id="m-back">${esc(isZh() ? '返回登入' : 'Back to log in')}</button>
          </div>
        ` : `
          <div style="display:flex;justify-content:space-between;margin-top:14px;flex-wrap:wrap;gap:8px">
            <button class="chip" id="m-forgot">${esc(isZh() ? '忘記密碼？' : 'Forgot password?')}</button>
          </div>
        `}
      </div>
      ${isReg ? `<p class="muted small" style="margin-top:14px">${esc(isZh()
        ? '密碼以 scrypt 加鹽雜湊儲存；我們不會看到你的密碼原文。'
        : 'Passwords are stored as a salted scrypt hash; nobody can read the original.')}</p>` : ''}
    </section>`;

    // mode switches
    root.querySelector('#m-login')?.addEventListener('click', () => { state.mode = 'login'; state.error = null; state.info = null; paint(); });
    root.querySelector('#m-reg')?.addEventListener('click', () => { state.mode = 'register'; state.error = null; state.info = null; paint(); });
    root.querySelector('#m-forgot')?.addEventListener('click', () => { state.mode = 'forgot'; state.error = null; state.info = null; state.resetEmail = ''; paint(); });
    root.querySelector('#m-reset')?.addEventListener('click', () => {
      state.resetEmail = (root.querySelector('#f-email')?.value || state.resetEmail || '').trim();
      state.mode = 'reset'; state.error = null; state.info = null; paint();
    });
    root.querySelector('#m-back')?.addEventListener('click', () => { state.mode = 'login'; state.error = null; state.info = null; paint(); });

    root.querySelector('#f-submit')?.addEventListener('click', () => submit());

    const pass = root.querySelector('#f-pass');
    if (pass && (isReg || isReset)) {
      pass.addEventListener('input', () => {
        const h = root.querySelector('#pw-hint');
        if (h) h.textContent = passwordHint(pass.value, isZh());
      });
    }

    // Enter submits, because a login form that does not is a login form people hate.
    root.querySelectorAll('input').forEach((el) =>
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); }));
  }

  async function submit() {
    if (state.busy) return;
    const zh = isZh();
    const email = (root.querySelector('#f-email')?.value || '').trim();
    const password = root.querySelector('#f-pass')?.value || '';
    const name = (root.querySelector('#f-name')?.value || '').trim();
    const remember = Boolean(root.querySelector('#f-remember')?.checked);

    const fail = (msg) => { state.error = msg; state.busy = false; paint(); };

    if (state.mode === 'forgot') {
      if (!email) return fail(zh ? '請填 Email' : 'Please enter your email');
      state.busy = true; state.error = null; state.info = null; paint();
      try {
        const r = await postJSON('/api/auth/forgot', { email });
        state.busy = false;
        if (r.code) {
          // No SMTP configured: the server returns the code so the demo can continue.
          state.resetEmail = r.email || email;
          state.mode = 'reset';
          state.info = zh
            ? `已產生重設碼（未設定 SMTP，直接顯示）：${r.code}`
            : `Reset code generated (SMTP not configured, shown here): ${r.code}`;
          paint();
        } else {
          state.info = zh
            ? '如果這個 Email 有帳戶，重設碼已寄出，請檢查信箱（包括垃圾郵件）。'
            : 'If that email has an account, a code has been sent — check your inbox and spam folder.';
          paint();
        }
      } catch (err) {
        state.busy = false;
        fail(errorText(err, 'forgot'));
      }
      return;
    }

    if (!email || !password) {
      return fail(zh ? '請填 Email 與密碼' : 'Email and password are required');
    }

    if (state.mode === 'reset') {
      const code = (root.querySelector('#f-code')?.value || '').trim();
      if (!code) return fail(zh ? '請填重設碼' : 'Please enter the reset code');
      state.busy = true; state.error = null; paint();
      try {
        const r = await postJSON('/api/auth/reset', { email: state.resetEmail || email, code, password });
        if (!r.ok) throw new Error(r.error || 'failed');
        state.busy = false;
        state.mode = 'login';
        state.info = zh ? '密碼已重設，請用新密碼登入。' : 'Password reset — log in with your new password.';
        state.error = null;
        paint();
      } catch (err) {
        state.busy = false;
        fail(errorText(err, 'reset'));
      }
      return;
    }

    if (state.mode === 'register') {
      const pass2 = root.querySelector('#f-pass2')?.value || '';
      if (!name) return fail(zh ? '請填顯示名稱' : 'Please enter a display name');
      if (password !== pass2) return fail(zh ? '兩次輸入的密碼不相同' : 'The two passwords do not match');
    }

    state.busy = true;
    state.error = null;
    state.info = null;
    paint();
    try {
      const path = state.mode === 'register' ? '/api/auth/register' : '/api/auth/login';
    const r = await postJSON(path, { email, password, name, remember, migrateGuest: true });
      if (!r.ok) throw new Error(r.error || 'failed');
      ctx.state.user = r.user;
      try { localStorage.setItem('smartmall-user', JSON.stringify(r.user)); } catch { /* ignore */ }
      toast(zh ? `歡迎，${r.user.name}` : `Welcome, ${r.user.name}`);
      ctx.navigate('/');
    } catch (err) {
      state.busy = false;
      state.error = errorText(err, state.mode);
      paint();
    }
  }

  await refresh();
}
