// js/views/messages.js — private messages and group chats.
//
// Two tabs: direct messages (one-to-one) and group chats (user-created rooms).
// Unread counts come from the API; while a thread is open the server marks it read.
import { getJSON, postJSON } from '../api.js';
import { esc, isZh, toast } from '../ui.js';
import { refreshBadges, debounced } from '../socialBus.js';

function time(iso) {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch { return ''; }
}

export async function render(root, ctx, param = null) {
  const zh = isZh();
  let me = null;
  try { me = (await getJSON('/api/auth/me')).user; } catch { /* ignore */ }

  if (!me) {
    root.innerHTML = `<section class="container" style="max-width:560px">
      <h1 class="section-title">${esc(zh ? '訊息' : 'Messages')}</h1>
      <div class="card">
        <p>${esc(zh ? '私訊與群組需要登入後才可使用。' : 'Messages and group chats need an account.')}</p>
        <button class="btn btn-primary" id="go-login">${esc(zh ? '登入 / 註冊' : 'Log in / Sign up')}</button>
      </div>
    </section>`;
    root.querySelector('#go-login').addEventListener('click', () => ctx.navigate('/login'));
    return;
  }

  let tab = param === 'groups' || ctx.state.msgTab === 'groups' ? 'groups' : 'dm';
  let dms = { conversations: [], users: [] };
  let groups = { groups: [], users: [] };
  let peerId = ctx.state.dmPeer || null;
  let threadMsgs = [];
  let groupId = ctx.state.groupId || null;
  let groupMsgs = [];
  let groupInfo = null;

  async function load() {
    try { dms = await getJSON('/api/messages'); } catch { /* ignore */ }
    try { groups = await getJSON('/api/social/groups'); } catch { /* ignore */ }
    if (peerId) {
      try {
        const r = await getJSON(`/api/messages/${peerId}`);
        threadMsgs = r.messages || [];
        if (!dms.conversations?.some((c) => c.peerId === peerId)) {
          const u = (dms.users || []).find((x) => x.id === peerId);
          if (u) dms.conversations = [{ peerId, peer: u, last: null, unread: 0 }, ...(dms.conversations || [])];
        }
      } catch { threadMsgs = []; }
    }
    if (groupId) {
      try {
        const r = await getJSON(`/api/social/groups/${groupId}/messages`);
        groupMsgs = r.messages || [];
        groupInfo = r.group || null;
      } catch { groupMsgs = []; groupInfo = null; }
    }
  }

  function paint() {
    root.innerHTML = `<section class="container" style="max-width:980px">
      <h1 class="section-title">${esc(zh ? '💬 訊息' : '💬 Messages')}</h1>
      <p class="section-sub">${esc(zh
        ? '私訊任何已註冊用戶，或建立群組與朋友一起討論穿搭。'
        : 'DM any registered user, or start a group chat with friends.')}</p>
      <div class="chips" style="margin-bottom:14px">
        <button class="chip ${tab === 'dm' ? 'active' : ''}" data-tab="dm">${esc(zh ? '私訊' : 'Direct')}
          ${unreadDm() ? `<span class="badge">${unreadDm()}</span>` : ''}</button>
        <button class="chip ${tab === 'groups' ? 'active' : ''}" data-tab="groups">${esc(zh ? '群組' : 'Groups')}
          ${unreadGrp() ? `<span class="badge">${unreadGrp()}</span>` : ''}</button>
      </div>
      ${tab === 'dm' ? dmHtml() : groupsHtml()}
    </section>`;

    root.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
      tab = b.dataset.tab;
      ctx.state.msgTab = tab;
      paint();
    }));

    if (tab === 'dm') {
      root.querySelectorAll('[data-peer]').forEach((b) => b.addEventListener('click', async () => {
        peerId = b.dataset.peer;
        ctx.state.dmPeer = peerId;
        await load();
        paint();
      }));
      root.querySelectorAll('[data-new-dm]').forEach((b) => b.addEventListener('click', async () => {
        peerId = b.dataset.newDm;
        ctx.state.dmPeer = peerId;
        await load();
        paint();
      }));
      const dirSearch = root.querySelector('#dir-search');
      dirSearch?.addEventListener('input', () => {
        const q = dirSearch.value.trim().toLowerCase();
        root.querySelectorAll('#dir-list [data-name]').forEach((b) => {
          b.style.display = !q || b.dataset.name.includes(q) ? '' : 'none';
        });
      });
      root.querySelector('#dm-send')?.addEventListener('click', sendDm);
      root.querySelector('#dm-input')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendDm(); });
      root.querySelector('#dm-back')?.addEventListener('click', () => { peerId = null; ctx.state.dmPeer = null; threadMsgs = []; paint(); });
      scrollThread('#dm-thread');
    } else {
      root.querySelectorAll('[data-open-group]').forEach((b) => b.addEventListener('click', async () => {
        groupId = b.dataset.openGroup;
        ctx.state.groupId = groupId;
        await load();
        paint();
      }));
      root.querySelector('#grp-create')?.addEventListener('click', createGroup);
      root.querySelector('#grp-send')?.addEventListener('click', sendGroup);
      root.querySelector('#grp-input')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendGroup(); });
      root.querySelector('#grp-back')?.addEventListener('click', () => { groupId = null; ctx.state.groupId = null; groupMsgs = []; paint(); });
      // Invite chips in the create form toggle first; invite chips inside an open group
      // add that person immediately. Wired on the elements themselves (not on the shared
      // root) so repeated renders do not stack listeners.
      root.querySelectorAll('#grp-members .chip').forEach((b) => b.addEventListener('click', () => b.classList.toggle('active')));
      root.querySelectorAll('[data-add]').forEach((b) => b.addEventListener('click', async () => {
        try {
          await postJSON(`/api/social/groups/${groupId}/members`, { userId: b.dataset.add });
          await load();
          paint();
        } catch { /* ignore */ }
      }));
      scrollThread('#grp-thread');
    }
  }

  function unreadDm() { return 0; }
  function unreadGrp() { return 0; }

  function scrollThread(sel) {
    const el = root.querySelector(sel);
    if (el) el.scrollTop = el.scrollHeight;
  }

  function dmHtml() {
    const convs = dms.conversations || [];
    const users = dms.users || [];
    if (!peerId) {
      return `<div class="msg-layout">
        <div class="card msg-list">
          <h3 style="margin-top:0">${esc(zh ? '對話' : 'Conversations')}</h3>
          ${convs.length ? convs.map((c) => `<button class="msg-row ${c.unread ? 'unread' : ''}" data-peer="${esc(c.peerId)}">
            <span class="msg-av">${esc(c.peer.avatar || '🧑')}</span>
            <span style="flex:1;text-align:left">
              <strong>${esc(c.peer.name)}</strong>
              <span class="muted small" style="display:block">${esc((c.last?.mine ? (zh ? '你：' : 'You: ') : '') + (c.last?.text || '').slice(0, 40))}</span>
            </span>
            ${c.unread ? `<span class="badge">${c.unread}</span>` : ''}
          </button>`).join('') : `<p class="muted small">${esc(zh ? '還沒有對話。從下面選一個用戶開始。' : 'No conversations yet — pick someone below.')}</p>`}
          <div class="divider"></div>
          <h3 style="margin:0 0 8px;font-size:0.95rem">${esc(zh ? '開始新對話' : 'Start a new chat')}</h3>
          <input id="dir-search" class="search-input" style="width:100%;margin:0 0 8px;padding:8px 12px"
                 placeholder="${esc(zh ? '搜尋用戶名稱…' : 'Search users…')}" />
          <div class="chips" id="dir-list">
            ${users.map((u) => `<button class="chip" data-new-dm="${esc(u.id)}" data-name="${esc(u.name.toLowerCase())}">${esc(u.avatar || '🧑')} ${esc(u.name)}</button>`).join('') || `<span class="muted small">${esc(zh ? '沒有其他公開用戶' : 'No other public users')}</span>`}
          </div>
        </div>
        <div class="card msg-pane muted">${esc(zh ? '選擇一個對話開始聊天。' : 'Pick a conversation to start chatting.')}</div>
      </div>`;
    }
    const peer = (dms.conversations || []).find((c) => c.peerId === peerId)?.peer
      || (dms.users || []).find((u) => u.id === peerId)
      || { name: '…', avatar: '🧑' };
    return `<div class="msg-layout">
      <div class="card msg-list">
        <h3 style="margin-top:0">${esc(zh ? '對話' : 'Conversations')}</h3>
        ${convs.map((c) => `<button class="msg-row ${c.peerId === peerId ? 'active' : ''}" data-peer="${esc(c.peerId)}">
          <span class="msg-av">${esc(c.peer.avatar || '🧑')}</span>
          <span style="flex:1;text-align:left"><strong>${esc(c.peer.name)}</strong></span>
        </button>`).join('')}
      </div>
      <div class="card msg-pane">
        <div class="msg-head">
          <button class="chip" id="dm-back">←</button>
          <span class="msg-av">${esc(peer.avatar || '🧑')}</span>
          <strong>${esc(peer.name)}</strong>
        </div>
        <div class="msg-thread" id="dm-thread">
          ${threadMsgs.length ? threadMsgs.map((m) => `<div class="bubble ${m.mine ? 'mine' : ''}">
            ${!m.mine ? `<span class="b-av">${esc(m.fromUser?.avatar || '🧑')}</span>` : ''}
            <span class="b-text">${esc(m.text)}</span>
            <span class="b-time">${time(m.at)}</span>
          </div>`).join('') : `<p class="muted small">${esc(zh ? '還沒有訊息，打個招呼吧。' : 'No messages yet — say hi.')}</p>`}
        </div>
        <div class="msg-form">
          <input id="dm-input" class="search-input" placeholder="${esc(zh ? '輸入訊息…' : 'Type a message…')}" maxlength="500" />
          <button class="btn btn-primary" id="dm-send">${esc(zh ? '發送' : 'Send')}</button>
        </div>
      </div>
    </div>`;
  }

  function groupsHtml() {
    if (!groupId) {
      const mine = groups.groups || [];
      const users = groups.users || [];
      return `<div class="msg-layout">
        <div class="card msg-list">
          <h3 style="margin-top:0">${esc(zh ? '我的群組' : 'My groups')}</h3>
          ${mine.length ? mine.map((g) => `<button class="msg-row" data-open-group="${esc(g.id)}">
            <span class="msg-av">👥</span>
            <span style="flex:1;text-align:left"><strong>${esc(g.name)}</strong>
              <span class="muted small" style="display:block">${g.memberCount} ${esc(zh ? '位成員' : 'members')}</span></span>
            ${g.unread ? `<span class="badge">${g.unread}</span>` : ''}
          </button>`).join('') : `<p class="muted small">${esc(zh ? '還沒有群組。右邊建立一個。' : 'No groups yet — create one on the right.')}</p>`}
        </div>
        <div class="card msg-pane">
          <h3 style="margin-top:0">${esc(zh ? '建立群組' : 'Create a group')}</h3>
          <label class="muted small">${esc(zh ? '群組名稱' : 'Group name')}</label>
          <input id="grp-name" class="search-input" style="width:100%;margin:4px 0 12px" maxlength="48" placeholder="${esc(zh ? '例如：穿搭研究社' : 'e.g. Style Club')}" />
          <label class="muted small">${esc(zh ? '邀請成員' : 'Invite members')}</label>
          <div class="chips" id="grp-members" style="margin:6px 0 14px">
            ${users.map((u) => `<button class="chip" data-mem="${esc(u.id)}">${esc(u.avatar || '🧑')} ${esc(u.name)}</button>`).join('') || `<span class="muted small">${esc(zh ? '沒有其他公開用戶' : 'No other public users')}</span>`}
          </div>
          <button class="btn btn-primary" id="grp-create">${esc(zh ? '建立群組' : 'Create group')}</button>
        </div>
      </div>`;
    }
    const g = groupInfo || (groups.groups || []).find((x) => x.id === groupId) || { name: '…', members: [], memberCount: 0 };
    const users = (groups.users || []).filter((u) => !(g.members || []).some((m) => m.id === u.id));
    return `<div class="msg-layout">
      <div class="card msg-list">
        <h3 style="margin-top:0">${esc(zh ? '我的群組' : 'My groups')}</h3>
        ${(groups.groups || []).map((x) => `<button class="msg-row ${x.id === groupId ? 'active' : ''}" data-open-group="${esc(x.id)}">
          <span class="msg-av">👥</span>
          <span style="flex:1;text-align:left"><strong>${esc(x.name)}</strong></span>
        </button>`).join('')}
      </div>
      <div class="card msg-pane">
        <div class="msg-head">
          <button class="chip" id="grp-back">←</button>
          <span class="msg-av">👥</span>
          <strong>${esc(g.name)}</strong>
          <span class="muted small" style="margin-left:auto">${(g.members || []).map((m) => esc(m.avatar || '🧑')).join(' ')}</span>
        </div>
        <div class="msg-thread" id="grp-thread">
          ${groupMsgs.length ? groupMsgs.map((m) => `<div class="bubble ${m.mine ? 'mine' : ''}">
            ${!m.mine ? `<span class="b-av">${esc(m.fromUser?.avatar || '🧑')}</span>` : ''}
            <span class="b-text">${!m.mine ? `<strong>${esc(m.fromUser?.name || '')}</strong> ` : ''}${esc(m.text)}</span>
            <span class="b-time">${time(m.at)}</span>
          </div>`).join('') : `<p class="muted small">${esc(zh ? '還沒有訊息。' : 'No messages yet.')}</p>`}
        </div>
        <div class="msg-form">
          <input id="grp-input" class="search-input" placeholder="${esc(zh ? '輸入訊息…' : 'Type a message…')}" maxlength="500" />
          <button class="btn btn-primary" id="grp-send">${esc(zh ? '發送' : 'Send')}</button>
        </div>
        <div style="display:flex;align-items:center;gap:8px;margin-top:10px;flex-wrap:wrap">
          <span class="muted small">${esc(zh ? '邀請：' : 'Invite:')}</span>
          ${users.map((u) => `<button class="chip" data-add="${esc(u.id)}">${esc(u.avatar || '🧑')} ${esc(u.name)}</button>`).join('') || `<span class="muted small">${esc(zh ? '所有用戶都在群組內' : 'Everyone is already in')}</span>`}
        </div>
      </div>
    </div>`;
  }

  async function sendDm() {
    const input = root.querySelector('#dm-input');
    const text = input?.value.trim();
    if (!text) return;
    try {
      await postJSON('/api/messages', { to: peerId, text });
      input.value = '';
      await load();
      paint();
    } catch { toast(zh ? '發送失敗' : 'Could not send'); }
  }

  async function sendGroup() {
    const input = root.querySelector('#grp-input');
    const text = input?.value.trim();
    if (!text) return;
    try {
      await postJSON(`/api/social/groups/${groupId}/messages`, { text });
      input.value = '';
      await load();
      paint();
    } catch { toast(zh ? '發送失敗' : 'Could not send'); }
  }

  async function createGroup() {
    const name = root.querySelector('#grp-name')?.value.trim();
    const members = [...root.querySelectorAll('#grp-members .chip.active')].map((b) => b.dataset.mem);
    if (!name) { toast(zh ? '請輸入群組名稱' : 'Enter a group name'); return; }
    try {
      const r = await postJSON('/api/social/groups', { name, memberIds: members });
      groupId = r.group?.id;
      ctx.state.groupId = groupId;
      await load();
      paint();
    } catch (err) { toast((zh ? '建立失敗：' : 'Failed: ') + (err.message || '')); }
  }

  await load();
  paint();
  refreshBadges();

  window.addEventListener('sm:notification', () => debounced(async () => {
    if (!location.hash.startsWith('#/messages')) return;
    await load();
    paint();
  }, 300));
}
