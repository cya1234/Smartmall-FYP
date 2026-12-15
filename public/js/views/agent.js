// js/views/agent.js — the unified fashion assistant page.
//
// One chat thread that renders structured results: Aesrec scores, style survey questions,
// friend-feedback drafts with explicit confirmation, travel plans, try-on albums and
// external capsule suggestions. The server returns JSON per the agent spec; this file
// only draws it and sends confirmations.
import { getJSON, postJSON } from '../api.js';
import { esc, isZh, toast } from '../ui.js';
import { refreshBadges } from '../socialBus.js';

const SESSION_KEY = 'smartmall-agent-session';
const STORE_KEY = 'smartmall-agent-thread';

const OCCASIONS = [
  ['work', '返工 / 工作'], ['casual', '日常'], ['weekend', '週末'], ['date', '約會'],
  ['travel', '旅行'], ['party', '派對'], ['interview', '面試'], ['formal', '正式'],
  ['wedding', '婚禮'], ['dinner', '晚餐'], ['ski', '滑雪'], ['hiking', '行山'],
  ['outdoor', '戶外'], ['gym', '運動'],
];
const WEATHERS = [
  ['freezing', '嚴寒 / 雪'], ['cold', '凍'], ['cool', '微涼'], ['mild', '溫和'],
  ['warm', '暖'], ['tropical', '炎熱'],
];

function sessionId() {
  try {
    let id = localStorage.getItem(SESSION_KEY);
    if (!id) { id = 's-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); localStorage.setItem(SESSION_KEY, id); }
    return id;
  } catch { return 's-fallback'; }
}

function loadThread() {
  try { return JSON.parse(sessionStorage.getItem(STORE_KEY) || '[]'); } catch { return []; }
}
function saveThread(t) {
  try { sessionStorage.setItem(STORE_KEY, JSON.stringify(t.slice(-30))); } catch { /* ignore */ }
}

function shrink(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const max = 900;
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * s);
      c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad image')); };
    img.src = url;
  });
}

// --------------------------------------------------------------- renderers

function aesrecHtml(a) {
  const zh = isZh();
  const s = a.aesrec_score;
  const band = a.band || {};
  const colour = s >= 85 ? '#27ae60' : s >= 70 ? '#2f9e7b' : s >= 55 ? '#c9972b' : '#c0563a';
  return `<div class="agent-block aesrec">
    <div class="aesrec-head">
      <div class="aesrec-ring" style="--p:${s};--c:${colour}">
        <strong>${s}</strong><span>/ 100</span>
      </div>
      <div class="aesrec-meta">
        <div class="aesrec-band" style="color:${colour}">${esc(zh ? band.zh : band.en)}</div>
        <div class="muted small">${esc(zh ? '信心' : 'Confidence')}：
          <strong>${esc(zh ? ({ high: '高', medium: '中', low: '低' }[a.confidence] || a.confidence) : a.confidence)}</strong>
          · Aesrec Score</div>
        <div class="muted small">${esc(a.safety_notes ? (zh ? '只評估穿搭與情境的配合，不評價你的身形' : 'Scores the outfit for the context — not your body') : '')}</div>
      </div>
    </div>
    <div class="aesrec-subs">
      ${Object.entries(a.subscores || {}).map(([key, v]) => `<div class="sub-row" title="${esc(v.reason || '')}">
        <span class="sub-name">${esc(zh ? (v.label_zh || key) : (v.label_en || key))}</span>
        <div class="sub-bar"><i style="width:${Math.round((v.score / v.max) * 100)}%"></i></div>
        <span class="sub-val">${v.score}/${v.max}</span>
      </div>
        ${v.reason ? `<div class="sub-reason muted small">${esc(v.reason)}</div>` : ''}`).join('')}
    </div>
    <div class="aesrec-cols">
      <div><h4>${esc(zh ? '👍 優點' : '👍 Strengths')}</h4>
        ${(a.strengths || []).map((x) => `<p class="small">• ${esc(x)}</p>`).join('') || `<p class="muted small">—</p>`}</div>
      <div><h4>${esc(zh ? '🔧 可以改進' : '🔧 Improvements')}</h4>
        ${(a.improvements || []).map((x) => `<p class="small">• ${esc(x)}</p>`).join('') || `<p class="muted small">—</p>`}</div>
    </div>
    ${(a.alternatives_from_closet || []).length ? `<div class="aesrec-alts">
      <h4>${esc(zh ? '👗 衣櫃內的替代選擇' : '👗 Alternatives from your closet')}</h4>
      <div class="chips">
        ${a.alternatives_from_closet.map((x) => `<button class="chip alt-chip" data-go="/product/${esc(x.productId)}">${esc(zh ? (x.name_zh || x.name) : x.name)}</button>`).join('')}
      </div></div>` : ''}
    ${(a.missing_info || []).length ? `<p class="muted small" style="margin-top:10px">${esc(zh ? '缺少資料' : 'Missing info')}：${esc(a.missing_info.join(', '))}</p>` : ''}
    <p class="small" style="margin:10px 0 0">${esc(a.plain_language_summary || '')}</p>
  </div>`;
}

function surveyHtml(s) {
  const zh = isZh();
  if (s.survey_complete) {
    return `<div class="agent-block"><p class="small">✅ ${esc(zh ? '風格問卷已完成，偏好已儲存。' : 'Survey complete — preferences saved.')}</p></div>`;
  }
  return `<div class="agent-block survey">
    <p class="muted small">${esc(s.why_asking || '')}</p>
    ${s.questions.map((q) => `<div class="survey-q" data-field="${esc(q.field)}" data-type="${esc(q.type)}">
      <p class="survey-ask">${esc(q.question)} <span class="muted small">· ${esc(q.why_asking || '')}</span></p>
      <div class="chips">
        ${q.options.map((o) => `<button class="chip" data-val="${esc(String(o.value))}">${esc(o.label)}</button>`).join('')}
        <button class="chip" data-val="_skip">${esc(zh ? '跳過' : 'Skip')}</button>
      </div>
    </div>`).join('')}
    <div class="survey-actions">
      <button class="btn btn-primary" data-survey-submit>${esc(zh ? '提交答案' : 'Submit answers')}</button>
      <span class="muted small">${esc(zh ? '提交即表示同意儲存這些偏好。' : 'Submitting saves these preferences.')}</span>
    </div>
  </div>`;
}

function friendDraftHtml(d) {
  const zh = isZh();
  if (!d || d.status === 'blocked') {
    return `<div class="agent-block"><p class="small">🔒 ${esc(zh ? '朋友回饋需要先登入才能使用。' : 'Friend feedback needs you to sign in.')}</p>
      <button class="btn btn-ghost btn-sm" data-go="/login">${esc(zh ? '去登入' : 'Log in')}</button></div>`;
  }
  const opts = d.recipient_options || [];
  const chosen = new Set((d.recipients || []).map((r) => r.id));
  return `<div class="agent-block friend-draft">
    <h4>${esc(zh ? '📨 朋友回饋草稿（未發送）' : '📨 Friend-feedback draft (not sent)')}</h4>
    <p class="muted small">${esc(zh ? '揀收件人，確認後才會發送。每個人會收到一條 24 小時內有效的連結。' : 'Pick recipients — nothing is sent until you confirm. Each gets a link valid for 24 hours.')}</p>
    <div class="chips" data-recipients>
      ${opts.map((u) => `<button class="chip ${chosen.has(u.id) ? 'active' : ''}" data-rid="${esc(u.id)}" data-rname="${esc(u.name)}">${esc(u.avatar || '🧑')} ${esc(u.name)}</button>`).join('') || `<span class="muted small">${esc(zh ? '沒有其他公開用戶' : 'No other public users')}</span>`}
    </div>
    ${(d.message_preview || []).slice(0, 2).map((m) => `<div class="draft-msg"><span class="muted small">→ ${esc(m.to)}</span><p class="small">${esc(m.message)}</p></div>`).join('')}
    <p class="muted small">${esc(zh ? '圖片：' : 'Image: ')}${esc(d.image_ref || '—')} · ${esc(zh ? 'Aesrec 摘要' : 'Aesrec summary')}：${d.include_aesrec ? esc(zh ? '包含' : 'included') : esc(zh ? '不包含' : 'not included')}</p>
    <div class="draft-actions">
      <button class="btn btn-primary btn-sm" data-friend-confirm>${esc(zh ? '✅ 確認發送' : '✅ Confirm & send')}</button>
      <button class="btn btn-ghost btn-sm" data-cancel>${esc(zh ? '取消' : 'Cancel')}</button>
    </div>
  </div>`;
}

function travelHtml(t) {
  const zh = isZh();
  return `<div class="agent-block travel">
    <h4>${esc(zh ? '🧳 旅行穿搭計劃' : '🧳 Travel outfit plan')}</h4>
    ${t.trip_summary ? `<p class="small">${esc(t.trip_summary.destination)} · ${t.trip_summary.days} ${esc(zh ? '日' : 'days')} · ${esc(zh ? '天氣' : 'weather')}：${esc(t.trip_summary.weather)}${t.trip_summary.weather_assumed ? esc(zh ? '（假設）' : ' (assumed)') : ''} · ${esc(zh ? '平均' : 'avg')} ${t.trip_summary.average_aesrec} ${esc(zh ? '分' : '')}</p>
      <p class="muted small">${esc(t.trip_summary.note || '')}</p>` : ''}
    ${(t.day_plans || []).map((d) => `<div class="day-plan">
      <div class="day-head"><strong>${esc(d.label)}</strong> <span class="muted small">${esc(d.activity || '')}</span>
        <span class="day-score" style="margin-left:auto">Aesrec ${d.aesrec_score} · ${esc(zh ? (d.band?.zh || '') : (d.band?.en || ''))}</span></div>
      <div class="day-items">${(d.items || []).map((i) => `<button class="day-item" data-go="/product/${esc(i.id)}"><span class="di-thumb"><img src="${esc(i.image)}" alt="" loading="lazy" /></span><span class="small">${esc(zh ? (i.name_zh || i.name) : i.name)}</span></button>`).join('')}</div>
      <p class="muted small" style="margin:6px 0 0">${esc(d.summary || '')}</p>
    </div>`).join('')}
    ${(t.packing_list || []).length ? `<h4>${esc(zh ? '🎒 行李清單' : '🎒 Packing list')}</h4>
      <div class="chips">${t.packing_list.map((p) => `<span class="chip">${esc(zh ? (p.name_zh || p.name) : p.name)} ×${p.times_planned}</span>`).join('')}</div>` : ''}
    ${(t.wardrobe_gaps || []).length ? `<h4>${esc(zh ? '⚠️ 衣櫃缺口' : '⚠️ Closet gaps')}</h4>
      <ul class="small">${t.wardrobe_gaps.map((g) => `<li>${esc(zh ? g.zh : g.en)}</li>`).join('')}</ul>` : ''}
    ${t.fallback_recommendations ? `<h4>${esc(zh ? '🛍 外部膠囊建議' : '🛍 External capsule')}</h4>
      <div class="chips">${t.fallback_recommendations.capsule_items.map((c) => `<span class="chip">${esc(zh ? c.name_zh : c.name_en)} · HK$${c.price_range_hkd[0]}–${c.price_range_hkd[1]}</span>`).join('')}</div>
      <p class="muted small">${esc(t.fallback_recommendations.budget_note)}</p>` : ''}
    <p class="muted small" style="margin-top:8px">${esc(t.budget_note || '')}</p>
  </div>`;
}

function fallbackHtml(f, zh) {
  return `<div class="agent-block capsule">
    <h4>${esc(zh ? '🧺 外部膠囊建議' : '🧺 External capsule suggestion')}</h4>
    <p class="muted small">${esc(f.label || '')}</p>
    <div class="capsule-grid">
      ${(f.capsule_items || []).map((c) => `<div class="capsule-item">
        <span class="ci-slot">${esc(c.slot)}</span>
        <strong>${esc(zh ? c.name_zh : c.name_en)}</strong>
        <span class="muted small">${esc(c.colour)} · ${esc(c.action)} · HK$${c.price_range_hkd[0]}–${c.price_range_hkd[1]}</span>
        <span class="muted small">${esc(zh ? c.why_zh : c.why_en)}</span>
      </div>`).join('')}
    </div>
    ${(f.outfit_combinations || []).length ? `<h4>${esc(zh ? '配搭建議' : 'Combinations')}</h4>
      ${f.outfit_combinations.map((c) => `<p class="small">• ${esc(zh ? c.name_zh : c.name_en)} — Aesrec ${c.aesrec_score} (${esc(zh ? (c.band?.zh || '') : (c.band?.en || ''))}, ${esc(zh ? '信心' : 'confidence')} ${esc(c.confidence)})</p>`).join('')}` : ''}
    <p class="muted small">${esc(f.budget_note || '')}</p>
    <p class="muted small">${esc(f.notes || '')}</p>
  </div>`;
}

function tryonHtml(t, zh) {
  const s = t.status;
  if (s === 'ready' && t.frames?.length) {
    return `<div class="agent-block tryon-album">
      <h4>${esc(zh ? '📸 AI 生成試穿相簿' : '📸 AI-generated try-on album')} <span class="tag">AI</span></h4>
      <p class="muted small">${esc(zh ? '這不是影片；每張圖都係 CatVTON 生成，唔會改變你嘅身形或樣貌，亦唔會儲存。' : 'Not a video; each frame is CatVTON-generated, no body change, not stored.')}</p>
      <div class="album-row">
        ${t.frames.map((f) => `<figure class="album-frame"><img src="${esc(f.image)}" alt="${esc(zh ? 'AI 生成試穿' : 'AI-generated try-on')}" /><figcaption class="small">${esc(f.name || f.productId)} · AI</figcaption></figure>`).join('')}
      </div>
    </div>`;
  }
  return `<div class="agent-block tryon">
    <h4>${esc(zh ? '📸 AI 試穿相簿（非影片）' : '📸 AI try-on album (not video)')}</h4>
    <p class="small">${esc(t.user_message || '')}</p>
    ${(t.safety_notes) ? `<p class="muted small">${esc(t.safety_notes)}</p>` : ''}
    ${t.status === 'blocked' ? `<p class="small">🚫 ${esc(t.reason_if_blocked || 'blocked')}</p>` : ''}
  </div>`;
}

function resultHtml(data) {
  const zh = isZh();
  const r = data.result || {};
  let out = '';
  if (r.aesrec_result) out += aesrecHtml(r.aesrec_result);
  if (r.survey) out += surveyHtml(r.survey);
  if (r.friend_share_draft && !data._confirmedFriend) out += friendDraftHtml(r.friend_share_draft);
  if (r.friend_share_draft && r.friend_share_draft.confirmed) out += `<div class="agent-block"><p class="small">✅ ${esc(zh ? '已發送' : 'Sent')}：${esc((r.friend_share_draft.recipients || []).map((x) => x.name).join('、'))} · ${esc(zh ? '連結到期' : 'expires')} ${esc(new Date(r.friend_share_draft.expires_at).toLocaleString())}</p></div>`;
  if (r.travel_plan) out += travelHtml(r.travel_plan);
  if (r.fallback_recommendation) out += fallbackHtml(r.fallback_recommendation, zh);
  if (r.tryon_video) out += tryonHtml(r.tryon_video, zh);
  if (r.photo_preview) out += `<div class="agent-block"><p class="muted small">${esc(zh ? '相片預覽分（舊相片 AesRec，只作參考）' : 'Photo preview (legacy photo AesRec, reference only)')}：${r.photo_preview.score ?? '—'}</p></div>`;
  return out;
}

// ------------------------------------------------------------------ view

export async function render(root, ctx) {
  const zh = isZh();
  let thread = loadThread();
  let context = null;
  try { context = await getJSON('/api/agent/context'); } catch { context = null; }
  let selected = new Set();
  let occasion = '';
  let weather = '';
  let photo = null;
  let busy = false;

  function paint() {
    root.innerHTML = `<section class="container agent">
      <div class="agent-head">
        <h1 class="section-title">${esc(zh ? '✨ 智能穿搭助手' : '✨ Style assistant')}</h1>
        <p class="section-sub">${esc(zh
          ? '評分穿搭（Aesrec 100 分）、問朋友意見、排旅行穿搭、AI 試穿相簿、風格問卷。所有評分同數字都來自工具，唔會亂作。'
          : 'Aesrec outfit scoring, friend feedback, travel plans, AI try-on albums and a style survey. Every number comes from a tool.')}</p>
        <div class="agent-status muted small" id="agent-status">
          ${context?.llm?.llm ? `LLM: ${esc(context.llm.llm.available ? '🟢 ' + context.llm.llm.model : '⚪ rules fallback')}` : ''}
        </div>
      </div>

      <div class="agent-thread" id="agent-thread">
        ${thread.length ? thread.map(msgHtml).join('') : `<div class="agent-welcome card">
          <p><strong>${esc(zh ? '你可以試下：' : 'Try:')}</strong></p>
          <div class="chips">
            ${[['幫我評分今日穿搭', '評分穿搭'], ['幫我規劃 3 日旅行穿搭', '旅行穿搭'], ['我想問朋友意見', '朋友意見'], ['幫我試穿', 'AI 試穿相簿'], ['幫我設定風格偏好', '風格問卷'], ['衣櫃唔夠衫，想買膠囊', '外部膠囊']]
              .map(([q, l]) => `<button class="chip" data-say="${esc(q)}">${esc(zh ? l : q)}</button>`).join('')}
          </div>
        </div>`}
      </div>

      <div class="agent-composer card">
        <details class="agent-picker">
          <summary>${esc(zh ? '🎯 揀單品評分（衣櫃／商品目錄）' : '🎯 Pick items to score (closet / catalogue)')}</summary>
          <div class="picker-body">
            <p class="muted small">${esc(zh ? '衣櫃：' : 'Closet:')}</p>
            <div class="chips">
              ${(context?.wardrobe || []).map((w) => `<button class="chip pick-chip ${selected.has(w.id) ? 'active' : ''}" data-pick="${esc(w.id)}">${esc(zh ? (w.name_zh || w.name) : w.name)}</button>`).join('') || `<span class="muted small">—</span>`}
            </div>
            <details><summary class="muted small">${esc(zh ? '更多商品（全部 57 件）' : 'More items (all 57)')}</summary>
              <div class="chips" style="margin-top:8px;max-height:160px;overflow:auto">
                ${(context?.products || []).map((p) => `<button class="chip pick-chip ${selected.has(p.id) ? 'active' : ''}" data-pick="${esc(p.id)}">${esc(p.id)} ${esc(zh ? (p.name_zh || p.name) : p.name)}</button>`).join('')}
              </div>
            </details>
            <div class="picker-row">
              <label class="muted small">${esc(zh ? '場合' : 'Occasion')}
                <select id="pick-occasion" class="search-input"><option value="">—</option>${OCCASIONS.map(([v, l]) => `<option value="${v}" ${occasion === v ? 'selected' : ''}>${esc(zh ? l : v)}</option>`).join('')}</select>
              </label>
              <label class="muted small">${esc(zh ? '天氣' : 'Weather')}
                <select id="pick-weather" class="search-input"><option value="">—</option>${WEATHERS.map(([v, l]) => `<option value="${v}" ${weather === v ? 'selected' : ''}>${esc(zh ? l : v)}</option>`).join('')}</select>
              </label>
              <button class="btn btn-primary btn-sm" id="score-picked">${esc(zh ? `評分所選（${selected.size}）` : `Score selected (${selected.size})`)}</button>
            </div>
          </div>
        </details>

        <div class="agent-photo-row">
          <label class="btn btn-ghost btn-sm" style="cursor:pointer">📷 ${esc(zh ? '上載穿搭相片（可選）' : 'Add an outfit photo (optional)')}
            <input type="file" id="agent-photo" accept="image/*" class="hidden" />
          </label>
          <span class="muted small" id="agent-photo-name">${photo ? esc(zh ? '已加入相片 ✓（只會用於今次對話／朋友分享／試穿）' : 'Photo added ✓') : esc(zh ? '用於朋友分享或試穿衣櫃；已移除 EXIF' : 'For friend share or try-on; EXIF removed')}</span>
        </div>

        <div class="agent-input-row">
          <input id="agent-input" class="search-input" placeholder="${esc(zh ? '講下你想做咩…例如：幫我評分今日穿搭，返工，天氣涼' : 'Tell me what you need…')}" />
          <button class="btn btn-primary" id="agent-send" ${busy ? 'disabled' : ''}>${esc(busy ? '…' : (zh ? '送出' : 'Send'))}</button>
        </div>
      </div>
    </section>`;

    // ---- wiring
    root.querySelectorAll('[data-say]').forEach((b) => b.addEventListener('click', () => { root.querySelector('#agent-input').value = b.dataset.say; send(); }));
    root.querySelector('#agent-send')?.addEventListener('click', send);
    root.querySelector('#agent-input')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
    root.querySelector('#agent-photo')?.addEventListener('change', async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try { photo = await shrink(f); root.querySelector('#agent-photo-name').textContent = zh ? '已加入相片 ✓' : 'Photo added ✓'; } catch { toast(zh ? '圖片無法讀取' : 'Could not read image'); }
    });
    root.querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', () => {
      const id = b.dataset.pick;
      if (selected.has(id)) selected.delete(id); else selected.add(id);
      b.classList.toggle('active', selected.has(id));
      root.querySelector('#score-picked').textContent = zh ? `評分所選（${selected.size}）` : `Score selected (${selected.size})`;
    }));
    root.querySelector('#pick-occasion')?.addEventListener('change', (e) => { occasion = e.target.value; });
    root.querySelector('#pick-weather')?.addEventListener('change', (e) => { weather = e.target.value; });
    root.querySelector('#score-picked')?.addEventListener('click', () => {
      if (!selected.size) { toast(zh ? '先揀至少一件單品' : 'Pick at least one item'); return; }
      send({ message: '幫我評分呢套穿搭', action: { type: 'score_items', itemIds: [...selected], occasion, weather } });
    });
    root.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => ctx.navigate(b.dataset.go)));
    wireThread(root, ctx);
    const th = root.querySelector('#agent-thread');
    if (th) th.scrollTop = th.scrollHeight;
  }

  function msgHtml(m) {
    if (m.role === 'user') {
      return `<div class="agent-msg user"><div class="agent-user-bubble"><span class="agent-user-text">${esc(m.text)}</span></div></div>`;
    }
    const d = m.data || {};
    const lm = d.llm;
    const llmTag = lm ? `<span class="muted small tool-tag">${lm.source === 'llm' ? `LLM ${esc(lm.model || '')}` : 'rules'}</span>` : '';
    return `<div class="agent-msg bot">
      <div class="agent-bubble bot-bubble">
        <div class="bot-text">${esc(d.user_message || m.text || '')}</div>
        ${resultHtml(d)}
        ${(d.missing_info || []).length ? `<p class="muted small">${esc(zh ? '需要補充：' : 'Still needed: ')}${esc(d.missing_info.join(', '))}</p>` : ''}
        ${d.confirmation_token && d.requires_user_confirmation && !(d.result?.friend_share_draft && !d.result.friend_share_draft.confirmed) ? `
          <div class="confirm-row">
            <button class="btn btn-primary btn-sm" data-confirm="${esc(d.confirmation_token)}">${esc(zh ? '✅ 確認' : '✅ Confirm')}</button>
            <button class="btn btn-ghost btn-sm" data-cancel>${esc(zh ? '唔好' : 'Not now')}</button>
            <span class="muted small">${esc(d.confirmation_prompt || '')}</span>
          </div>` : ''}
        ${(d.tool_calls || []).length ? `<details class="tool-trace"><summary class="muted small">${esc(zh ? '工具呼叫紀錄' : 'Tool calls')} (${d.tool_calls.length})</summary>
          ${d.tool_calls.map((t) => `<div class="tool-row muted small"><code>${esc(t.tool)}</code> ${esc(JSON.stringify(t.arguments).slice(0, 160))}</div>`).join('')}
          <div class="muted small">privacy: ${esc((d.privacy_note || '').slice(0, 140))}…</div>
        </details>` : ''}
        <div class="bot-meta">${llmTag}</div>
      </div>
    </div>`;
  }

  function wireThread(root, ctx) {
    root.querySelectorAll('[data-confirm]').forEach((b) => b.addEventListener('click', () => {
      confirmAction(b.dataset.confirm, {});
    }));
    root.querySelectorAll('[data-cancel]').forEach((b) => b.addEventListener('click', () => {
      addBot({ user_message: zh ? '好，我唔會發送。' : 'Okay, nothing was sent.' });
      paint();
    }));
    // survey
    root.querySelectorAll('.survey-q').forEach((qel) => {
      qel.querySelectorAll('.chip').forEach((chip) => chip.addEventListener('click', () => {
        if (qel.dataset.type === 'multi') chip.classList.toggle('active');
        else { qel.querySelectorAll('.chip').forEach((c) => c.classList.remove('active')); chip.classList.add('active'); }
      }));
    });
    root.querySelectorAll('[data-survey-submit]').forEach((b) => b.addEventListener('click', () => {
      const answers = {};
      root.querySelectorAll('.survey-q').forEach((qel) => {
        const field = qel.dataset.field;
        const active = [...qel.querySelectorAll('.chip.active')].map((c) => c.dataset.val);
        if (!active.length) return;
        answers[field] = qel.dataset.type === 'multi' ? active : active[0];
      });
      if (!Object.keys(answers).length) { toast(zh ? '至少答一題' : 'Answer at least one'); return; }
      send({ action: { type: 'survey_submit', answers } });
    }));
    // friend recipients + confirm
    root.querySelectorAll('[data-rid]').forEach((b) => b.addEventListener('click', () => b.classList.toggle('active')));
    root.querySelectorAll('[data-friend-confirm]').forEach((b) => b.addEventListener('click', () => {
      const block = b.closest('.friend-draft');
      const recipients = [...block.querySelectorAll('[data-rid].active')].map((x) => ({ id: x.dataset.rid, name: x.dataset.rname }));
      if (!recipients.length) { toast(zh ? '揀至少一位朋友' : 'Pick at least one friend'); return; }
      const last = [...thread].reverse().find((m) => m.role === 'bot' && m.data?.confirmation_token);
      confirmAction(last?.data?.confirmation_token, { recipients });
    }));
  }

  function addUser(text) { thread.push({ role: 'user', text }); saveThread(thread); }
  function addBot(data) { thread.push({ role: 'bot', text: data.user_message || '', data }); saveThread(thread); }

  async function send(extra = {}) {
    if (busy) return;
    const input = root.querySelector('#agent-input');
    const text = extra.message ?? (input?.value || '').trim();
    if (!text && !extra.action) return;
    if (!extra.action) { addUser(text); if (input) input.value = ''; }
    busy = true;
    paint();
    try {
      const history = thread.filter((m) => m.text).slice(-6).map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', text: m.text }));
      const body = { message: text, action: extra.action || null, sessionId: sessionId(), history, image: photo || null };
      const data = await postJSON('/api/agent/chat', body);
      addBot(data);
    } catch (err) {
      addBot({ user_message: (zh ? '出事咗：' : 'Something went wrong: ') + (err.message || err) });
    } finally {
      busy = false;
      paint();
      refreshBadges();
    }
  }

  async function confirmAction(token, confirmPayload) {
    if (!token || busy) return;
    busy = true;
    addUser(zh ? '確認，發送／繼續' : 'Confirmed');
    paint();
    try {
      const data = await postJSON('/api/agent/chat', {
        message: '', sessionId: sessionId(), confirmToken: token, confirmPayload,
        image: photo || null,
      });
      addBot(data);
    } catch (err) {
      addBot({ user_message: (zh ? '確認失敗：' : 'Confirmation failed: ') + (err.message || err) });
    } finally {
      busy = false;
      paint();
    }
  }

  paint();
}
