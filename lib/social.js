// lib/social.js
// Social layer: direct messages, group chats, the outfit feed, real-user try-on polls
// and notifications. Persisted to data/social.json so a restart does not wipe the
// conversation history.
//
// Design notes:
//   * every action is scoped by the signed-in account; there is no "demo user"
//   * a private profile is hidden from the directory and from other people's feeds, but
//     its owner can still start a DM with anyone (privacy is about being *seen*, not
//     about being able to reach out)
//   * notifications are written for the recipient of each event, and the server pushes
//     them over SSE; nothing polls the database from the browser
//   * images posted to the feed are stored as files and served only to signed-in users
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { listUsers, userById } from './auth.js';
import { getProduct } from './store.js';

// The server registers a callback here so every new notification is pushed to the
// recipient's open browser tabs over SSE. Kept as an injected function so the social
// module has no dependency on the transport.
let onNotify = null;
export function setNotifier(fn) {
    onNotify = fn;
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, '..', 'data');
const PATH = process.env.SOCIAL_PATH || join(DATA_DIR, 'social.json');
const UPLOAD_DIR = join(DATA_DIR, 'social-uploads');

function blank() {
    return { posts: [], groups: [], dms: [], notifications: [] };
}

function load() {
    try {
        if (!existsSync(PATH)) return blank();
        const raw = JSON.parse(readFileSync(PATH, 'utf8'));
        return {
            posts: Array.isArray(raw.posts) ? raw.posts : [],
            groups: Array.isArray(raw.groups) ? raw.groups : [],
            dms: Array.isArray(raw.dms) ? raw.dms : [],
            notifications: Array.isArray(raw.notifications) ? raw.notifications : [],
        };
    } catch {
        return blank();
    }
}

let state = load();
let saveTimer = null;

// Drop entries whose account no longer exists. Test runs and deleted accounts would
// otherwise leave posts and notifications attributed to nobody, visible in the feed.
function pruneOrphans() {
    try {
        const known = new Set(listUsers().map((u) => u.id));
        const before = JSON.stringify(state);
        state.posts = state.posts.filter((p) => known.has(p.authorId));
        for (const p of state.posts) {
            p.likes = (p.likes || []).filter((id) => known.has(id));
            p.comments = (p.comments || []).filter((c) => known.has(c.authorId));
            p.votes = (p.votes || []).filter((v) => known.has(v.userId));
        }
        state.dms = state.dms.filter((m) => known.has(m.from) && known.has(m.to));
        state.groups = state.groups
            .map((g) => ({
                ...g,
                memberIds: (g.memberIds || []).filter((id) => known.has(id)),
                messages: (g.messages || []).filter((m) => known.has(m.from)),
            }))
            .filter((g) => g.memberIds.length);
        state.notifications = state.notifications.filter((n) => known.has(n.userId));
        if (JSON.stringify(state) !== before) persist();
    } catch { /* never let housekeeping break the module */ }
}
pruneOrphans();

function persist() {
    if (saveTimer) return;
    saveTimer = setTimeout(() => {
        saveTimer = null;
        try {
            mkdirSync(DATA_DIR, { recursive: true });
            writeFileSync(PATH, JSON.stringify(state, null, 1), 'utf8');
        } catch (err) {
            console.warn('  social: could not persist —', err.message);
        }
    }, 150);
}

const rid = (p) => `${p}-${randomUUID().slice(0, 10)}`;
const now = () => new Date().toISOString();

// ------------------------------------------------------------------ directory

function isVisible(viewerId, target) {
    if (!target) return false;
    if (target.id === viewerId) return true;
    return !target.isPrivate;
}

/** Public profiles, newest first. Private accounts are absent by design. */
export function directory(viewerId) {
    return listUsers()
        .filter((u) => isVisible(viewerId, u))
        .map((u) => ({ id: u.id, name: u.name, avatar: u.avatar, bio: u.bio }))
        .sort((a, b) => a.name.localeCompare(b.name));
}

export function profileOf(viewerId, targetId) {
    const t = userById(targetId);
    if (!t) return null;
    if (!isVisible(viewerId, t)) return { error: 'private_profile' };
    return { id: t.id, name: t.name, avatar: t.avatar, bio: t.bio, isPrivate: t.isPrivate };
}

// -------------------------------------------------------------------- helpers

function author(id) {
    const u = userById(id);
    return u ? { id: u.id, name: u.name, avatar: u.avatar } : { id, name: 'Unknown', avatar: '👤' };
}

function notify(userId, type, text, link = null) {
    if (!userId) return null;
    const n = { id: rid('n'), userId, type, text, link, at: now(), read: false };
    state.notifications.push(n);
    // Keep the file bounded; older notifications are of no further use.
    if (state.notifications.length > 500) state.notifications.splice(0, state.notifications.length - 500);
    persist();
    try { onNotify?.(n); } catch { /* push failure must not break the action */ }
    return n;
}

/** Public wrapper so other modules (agent shares, orders) can notify an account. */
export function notifyUser(userId, type, text, link = null) {
    return notify(userId, type, text, link);
}

function publicPost(p, viewerId) {
    const a = author(p.authorId);
    const votes = p.votes || [];
    const tally = { love: 0, ok: 0, no: 0, total: votes.length };
    for (const v of votes) if (tally[v.vote] != null) tally[v.vote] += 1;
    return {
        id: p.id,
        type: p.type || 'outfit',
        text: p.text || '',
        image: p.image || null,
        product: p.product || null,
        poll: p.type === 'poll' ? {
            product: p.product,
            tally,
            voteLabels: {
                love: { zh: '超好看 🔥', en: 'Love it 🔥' },
                ok: { zh: '還不錯 👍', en: 'It works 👍' },
                no: { zh: '不太適合 🤔', en: 'Not for you 🤔' },
            },
            votes: votes.map((v) => ({ ...author(v.userId), vote: v.vote, comment: v.comment || '', at: v.at })),
            myVote: votes.find((v) => v.userId === viewerId)?.vote || null,
        } : null,
        author: a,
        mine: p.authorId === viewerId,
        likes: (p.likes || []).length,
        likedByMe: (p.likes || []).includes(viewerId),
        comments: (p.comments || []).map((c) => ({ id: c.id, ...author(c.authorId), text: c.text, at: c.at, mine: c.authorId === viewerId })),
        createdAt: p.createdAt,
    };
}

// ----------------------------------------------------------------------- feed

export function getFeed(viewerId, { limit = 50 } = {}) {
    const visible = new Set(directory(viewerId).map((u) => u.id));
    visible.add(viewerId);
    return state.posts
        .filter((p) => visible.has(p.authorId))
        .slice(-limit)
        .reverse()
        .map((p) => publicPost(p, viewerId));
}

export function createPost(viewerId, { text = '', image = null, productId = null, type = 'outfit' } = {}) {
    if (!text.trim() && !image && !productId) return { error: 'empty_post' };
    let product = null;
    if (productId) {
        const p = getProduct(String(productId));
        if (!p) return { error: 'unknown_product' };
        product = { id: p.id, name: p.name, name_zh: p.name_zh, image: p.image, price: p.price };
    }
    const post = {
        id: rid('p'),
        authorId: viewerId,
        type: type === 'poll' ? 'poll' : 'outfit',
        text: String(text || '').trim().slice(0, 280),
        image: image || null,
        productId: product ? product.id : null,
        product,
        createdAt: now(),
        likes: [],
        comments: [],
        votes: [],
    };
    state.posts.push(post);
    if (state.posts.length > 300) state.posts.splice(0, state.posts.length - 300);
    persist();
    return { post: publicPost(post, viewerId) };
}

function productsById() {
    return new Map();
}

export function toggleLike(postId, viewerId) {
    const p = state.posts.find((x) => x.id === postId);
    if (!p) return null;
    p.likes = p.likes || [];
    const at = p.likes.indexOf(viewerId);
    if (at >= 0) p.likes.splice(at, 1);
    else {
        p.likes.push(viewerId);
        if (p.authorId !== viewerId) {
            notify(p.authorId, 'like', `${author(viewerId).name} 讚好了你的貼文`, '/feed');
        }
    }
    persist();
    return publicPost(p, viewerId);
}

export function addComment(postId, viewerId, text) {
    const p = state.posts.find((x) => x.id === postId);
    if (!p) return null;
    const t = String(text || '').trim().slice(0, 200);
    if (!t) return { error: 'empty_comment' };
    p.comments = p.comments || [];
    p.comments.push({ id: rid('c'), authorId: viewerId, text: t, at: now() });
    if (p.authorId !== viewerId) {
        notify(p.authorId, 'comment', `${author(viewerId).name} 留言了：${t.slice(0, 40)}`, '/feed');
    }
    persist();
    return publicPost(p, viewerId);
}

export function votePoll(postId, viewerId, vote, comment = '') {
    const p = state.posts.find((x) => x.id === postId);
    if (!p || p.type !== 'poll') return null;
    if (!['love', 'ok', 'no'].includes(vote)) return { error: 'bad_vote' };
    p.votes = (p.votes || []).filter((v) => v.userId !== viewerId);
    p.votes.push({ userId: viewerId, vote, comment: String(comment || '').trim().slice(0, 120), at: now() });
    if (p.authorId !== viewerId) {
        notify(p.authorId, 'vote', `${author(viewerId).name} 對你的試穿投票給了意見`, '/feed');
    }
    persist();
    return publicPost(p, viewerId);
}

export function deletePost(postId, viewerId) {
    const i = state.posts.findIndex((x) => x.id === postId);
    if (i < 0) return { error: 'not_found' };
    if (state.posts[i].authorId !== viewerId) return { error: 'forbidden' };
    state.posts.splice(i, 1);
    persist();
    return { ok: true };
}

// ------------------------------------------------------------------------ DM

export function sendDM(from, to, text) {
    const t = String(text || '').trim().slice(0, 500);
    if (!t) return { error: 'empty_message' };
    if (!userById(to)) return { error: 'no_such_user' };
    if (from === to) return { error: 'self_message' };
    const msg = { id: rid('d'), from, to, text: t, at: now(), readAt: null };
    state.dms.push(msg);
    if (state.dms.length > 2000) state.dms.splice(0, state.dms.length - 2000);
    notify(to, 'dm', `${author(from).name} 私訊你：${t.slice(0, 40)}`, '/messages');
    persist();
    return { message: { ...msg, fromUser: author(from), toUser: author(to) } };
}

export function conversations(userId) {
    const byPeer = new Map();
    for (const m of state.dms) {
        if (m.from !== userId && m.to !== userId) continue;
        const peer = m.from === userId ? m.to : m.from;
        const cur = byPeer.get(peer) || { peerId: peer, last: null, unread: 0 };
        if (!cur.last || m.at > cur.last.at) cur.last = m;
        if (m.to === userId && !m.readAt) cur.unread += 1;
        byPeer.set(peer, cur);
    }
    return [...byPeer.values()]
        .map((c) => ({ ...c, peer: author(c.peerId), last: { ...c.last, mine: c.last.from === userId } }))
        .sort((a, b) => (b.last.at || '').localeCompare(a.last.at || ''));
}

export function thread(userId, peerId, { markRead = true } = {}) {
    const msgs = state.dms.filter(
        (m) => (m.from === userId && m.to === peerId) || (m.from === peerId && m.to === userId));
    if (markRead) {
        let changed = false;
        for (const m of msgs) {
            if (m.to === userId && !m.readAt) { m.readAt = now(); changed = true; }
        }
        if (changed) persist();
    }
    return msgs.map((m) => ({
        ...m,
        fromUser: author(m.from),
        mine: m.from === userId,
    }));
}

export function markThreadRead(userId, peerId) {
    let changed = false;
    for (const m of state.dms) {
        if (m.from === peerId && m.to === userId && !m.readAt) { m.readAt = now(); changed = true; }
    }
    if (changed) persist();
    return { ok: true };
}

// --------------------------------------------------------------------- groups

function groupView(g, viewerId) {
    return {
        id: g.id,
        name: g.name,
        ownerId: g.ownerId,
        members: (g.memberIds || []).map((id) => author(id)),
        memberCount: (g.memberIds || []).length,
        mine: (g.memberIds || []).includes(viewerId),
        unread: unreadGroup(g, viewerId),
        lastAt: g.messages?.length ? g.messages[g.messages.length - 1].at : g.createdAt,
    };
}

function unreadGroup(g, userId) {
    const seen = g.seen?.[userId] || '';
    return (g.messages || []).filter((m) => m.from !== userId && m.at > seen).length;
}

export function createGroup(ownerId, { name, memberIds = [] } = {}) {
    const n = String(name || '').trim().slice(0, 48);
    if (!n) return { error: 'name_required' };
    const ids = [...new Set([ownerId, ...memberIds])].filter((id) => userById(id));
    const g = {
        id: rid('g'), name: n, ownerId, memberIds: ids,
        createdAt: now(), messages: [], seen: {},
    };
    state.groups.push(g);
    persist();
    return { group: groupView(g, ownerId) };
}

export function listGroups(userId) {
    return state.groups
        .filter((g) => (g.memberIds || []).includes(userId))
        .map((g) => groupView(g, userId))
        .sort((a, b) => (b.lastAt || '').localeCompare(a.lastAt || ''));
}

export function addGroupMember(groupId, requesterId, memberId) {
    const g = state.groups.find((x) => x.id === groupId);
    if (!g) return { error: 'not_found' };
    if (g.ownerId !== requesterId && !(g.memberIds || []).includes(requesterId)) return { error: 'forbidden' };
    if (!userById(memberId)) return { error: 'no_such_user' };
    if (!g.memberIds.includes(memberId)) {
        g.memberIds.push(memberId);
        notify(memberId, 'group', `${author(requesterId).name} 邀請你加入「${g.name}」`, '/messages');
        persist();
    }
    return { group: groupView(g, requesterId) };
}

export function leaveGroup(groupId, userId) {
    const g = state.groups.find((x) => x.id === groupId);
    if (!g) return { error: 'not_found' };
    g.memberIds = g.memberIds.filter((id) => id !== userId);
    persist();
    return { ok: true };
}

export function groupMessages(groupId, viewerId, { markRead = true } = {}) {
    const g = state.groups.find((x) => x.id === groupId);
    if (!g) return null;
    if (!(g.memberIds || []).includes(viewerId)) return { error: 'forbidden' };
    if (markRead) {
        g.seen = g.seen || {};
        g.seen[viewerId] = now();
        persist();
    }
    return {
        group: groupView(g, viewerId),
        messages: (g.messages || []).map((m) => ({ ...m, fromUser: author(m.from), mine: m.from === viewerId })),
    };
}

export function sendGroupMessage(groupId, from, text) {
    const g = state.groups.find((x) => x.id === groupId);
    if (!g) return { error: 'not_found' };
    if (!(g.memberIds || []).includes(from)) return { error: 'forbidden' };
    const t = String(text || '').trim().slice(0, 500);
    if (!t) return { error: 'empty_message' };
    const msg = { id: rid('gm'), from, text: t, at: now() };
    g.messages = g.messages || [];
    g.messages.push(msg);
    if (g.messages.length > 500) g.messages.splice(0, g.messages.length - 500);
    for (const uid of g.memberIds) {
        if (uid !== from) notify(uid, 'group', `${author(from).name} 在「${g.name}」發言：${t.slice(0, 40)}`, '/messages');
    }
    persist();
    return { message: { ...msg, fromUser: author(from), mine: true } };
}

// ---------------------------------------------------------------- notifications

export function listNotifications(userId, { limit = 50 } = {}) {
    return state.notifications
        .filter((n) => n.userId === userId)
        .slice(-limit)
        .reverse();
}

export function markNotificationsRead(userId, ids = null) {
    let changed = 0;
    for (const n of state.notifications) {
        if (n.userId !== userId || n.read) continue;
        if (ids && !ids.includes(n.id)) continue;
        n.read = true;
        changed += 1;
    }
    if (changed) persist();
    return { ok: true, changed };
}

export function unreadCounts(userId) {
    const notifications = state.notifications.filter((n) => n.userId === userId && !n.read).length;
    const dms = state.dms.filter((m) => m.to === userId && !m.readAt).length;
    const groups = state.groups
        .filter((g) => (g.memberIds || []).includes(userId))
        .reduce((n, g) => n + unreadGroup(g, userId), 0);
    return { notifications, dms, groups };
}

export function socialImpact() {
    return {
        groups: state.groups.length,
        posts: state.posts.length,
        dms: state.dms.length,
        votes: state.posts.reduce((n, p) => n + (p.votes?.length || 0), 0),
    };
}

export { PATH as SOCIAL_PATH, UPLOAD_DIR };
