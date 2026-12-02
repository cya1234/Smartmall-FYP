// js/chatWidget.js
// A floating assistant available on every page.
//
// The assistant already existed as a page, which meant nobody found it. This puts the
// same thing behind a button in the corner, and keeps the conversation so follow-ups
// like "第二件呢" work: the last few turns are sent with each question, and the server
// rewrites the reference into a concrete query before answering.
//
// Deliberately not a free-form chatbot: it still answers only from what its tools
// returned. Grounding was the point of the original design and this keeps it.
import { postJSON } from './api.js';
import { esc, isZh } from './ui.js';

const STORAGE_KEY = 'smartmall-chat-open';
let mounted = false;

export function mountChatWidget(ctx) {
  if (mounted || typeof document === 'undefined') return;
  mounted = true;

  const root = document.createElement('div');
  root.className = 'chatw';
  root.innerHTML = `
    <button class="chatw-btn" id="chatw-toggle" aria-label="${isZh() ? '開啟購物助手' : 'Open assistant'}">
      <span class="chatw-icon">💬</span>
      <span class="chatw-badge hidden" id="chatw-badge">1</span>
    </button>
    <section class="chatw-panel hidden" id="chatw-panel" aria-live="polite">
      <header class="chatw-head">
        <div>
          <strong>${isZh() ? '購物助手' : 'Shopping assistant'}</strong>
          <span class="chatw-sub">${isZh() ? '只會講查到的資料' : 'Answers from lookups only'}</span>
        </div>
        <button class="chatw-close" id="chatw-close" aria-label="close">✕</button>
      </header>
      <div class="chatw-log" id="chatw-log"></div>
      <form class="chatw-form" id="chatw-form">
        <input id="chatw-input" type="text" autocomplete="off"
               placeholder="${isZh() ? '問我：有冇滑雪外套？' : 'Ask: any ski jacket?'}" />
        <button type="submit" id="chatw-send">➤</button>
      </form>
    </section>`;
  document.body.appendChild(root);

  const btn = root.querySelector('#chatw-toggle');
  const panel = root.querySelector('#chatw-panel');
  const log = root.querySelector('#chatw-log');
  const form = root.querySelector('#chatw-form');
  const input = root.querySelector('#chatw-input');
  const send = root.querySelector('#chatw-send');
  const badge = root.querySelector('#chatw-badge');

  /** Conversation sent to the server: role + text + the products that were offered. */
  const history = [];
  let busy = false;

  function addBubble(role, html) {
    const el = document.createElement('div');
    el.className = `chatw-msg chatw-${role}`;
    el.innerHTML = html;
    log.appendChild(el);
    log.scrollTop = log.scrollHeight;
    return el;
  }

  function greeting() {
    if (log.childElementCount) return;
    addBubble('bot', isZh()
      ? '你好，我可以幫你搵商品、睇尺碼、睇價格趨勢。試下問「有冇滑雪外套」或者「$500 以下有咩」。'
      : 'Hi — I can find products, check sizes and look at price trends. Try "any ski jacket?"');
  }

  function open() {
    panel.classList.remove('hidden');
    btn.classList.add('open');
    badge.classList.add('hidden');
    greeting();
    input.focus();
    try { localStorage.setItem(STORAGE_KEY, '1'); } catch { /* private mode */ }
  }

  function close() {
    panel.classList.add('hidden');
    btn.classList.remove('open');
    try { localStorage.setItem(STORAGE_KEY, '0'); } catch { /* private mode */ }
  }

  btn.addEventListener('click', () => (panel.classList.contains('hidden') ? open() : close()));
  root.querySelector('#chatw-close').addEventListener('click', close);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    ask(input.value);
  });

  async function ask(text) {
    const q = String(text || '').trim();
    if (!q || busy) return;
    input.value = '';
    addBubble('user', esc(q));
    history.push({ role: 'user', text: q });

    busy = true;
    send.disabled = true;
    const thinking = addBubble('bot', `<span class="chatw-typing">${isZh() ? '查緊…' : 'looking…'}</span>`);

    try {
      const res = await postJSON('/api/assistant', {
        query: q,
        lang: isZh() ? 'zh' : 'en',
        history: history.slice(-8),
      });
      thinking.remove();
      const answer = esc(res.answer || (isZh() ? '我查不到相關資料。' : 'I could not find anything for that.'));
      const items = (res.alternatives || []).slice(0, 4);
      const chips = items.length
        ? `<div class="chatw-chips">${items.map((p) => `
            <button class="chatw-chip" data-id="${esc(p.id)}">
              ${esc(isZh() ? (p.name_zh || p.name) : p.name)}
            </button>`).join('')}</div>`
        : '';
      const note = res.followUp && res.followUp.used
        ? `<div class="chatw-note">${isZh() ? '承接上一句' : 'using the previous turn'}</div>` : '';
      addBubble('bot', `${note}${answer}${chips}`);

      history.push({
        role: 'bot',
        text: String(res.answer || ''),
        products: items.map((p) => ({ id: p.id, name: p.name, name_zh: p.name_zh })),
      });

      log.querySelectorAll('.chatw-chip').forEach((c) =>
        c.addEventListener('click', () => ctx.navigate(`/product/${c.dataset.id}`)));
    } catch (err) {
      thinking.remove();
      addBubble('bot', isZh() ? '連線出錯，請再試一次。' : 'Something went wrong — try again.');
    } finally {
      busy = false;
      send.disabled = false;
      input.focus();
    }
  }

  // Re-open automatically if it was open last time, so the widget does not feel like it
  // forgets things between pages. `?chat=1` opens it on load, which makes a link that
  // points straight at the assistant possible.
  try {
    const forced = new URLSearchParams(location.search).get('chat') === '1';
    if (forced || localStorage.getItem(STORAGE_KEY) === '1') open();
  } catch { /* private mode */ }
}
