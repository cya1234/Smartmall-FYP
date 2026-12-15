// lib/agent/shares.js
// Expiring feedback links for the friend-feedback workflow.
//
// A share is created only after the user confirms the exact recipients and message. It
// expires after 24 hours, the photo is a canvas re-encode (so EXIF/location are not
// present in the first place), and feedback can be submitted without an account because
// friends are not necessarily registered users. The owner is notified when a reply
// arrives.
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { notifyUser } from '../social.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, '..', '..', 'data');
const PATH = process.env.SHARES_PATH || join(DATA_DIR, 'shares.json');

function load() {
    try {
        if (!existsSync(PATH)) return { shares: {} };
        const raw = JSON.parse(readFileSync(PATH, 'utf8'));
        return raw && raw.shares ? raw : { shares: {} };
    } catch {
        return { shares: {} };
    }
}

let state = load();

function save() {
    try {
        mkdirSync(DATA_DIR, { recursive: true });
        writeFileSync(PATH, JSON.stringify(state, null, 1), 'utf8');
    } catch (err) {
        console.warn('  shares: could not persist —', err.message);
    }
}

function prune() {
    const now = Date.now();
    for (const [t, s] of Object.entries(state.shares)) {
        if (new Date(s.expiresAt).getTime() < now) delete state.shares[t];
    }
}

/**
 * Create an expiring share. `image` must already be a data URL (canvas re-encode:
 * no EXIF), or null when the user shared a text-only outfit description.
 */
export function createShare({ ownerId, ownerName, message, image = null, product = null, aesrec = null, recipients = [], expiresInHours = 24 } = {}) {
    prune();
    const token = randomBytes(12).toString('hex');
    const share = {
        token,
        ownerId,
        ownerName,
        message: String(message || '').slice(0, 500),
        image: image || null,
        product: product || null,
        aesrec: aesrec || null,
        recipients: (recipients || []).map((r) => ({ id: r.id, name: r.name })),
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + expiresInHours * 3600000).toISOString(),
        feedback: [],
    };
    state.shares[token] = share;
    save();

    // Notify recipients who are real registered users; they will also have the link.
    for (const r of share.recipients) {
        if (!r.id) continue;
        try {
            notifyUser(r.id, 'friend_feedback', `${ownerName} 想請你俾少少穿搭意見`, `/share/${token}`);
        } catch { /* a failed notification must not undo the share */ }
    }
    return { token, share: publicShare(share) };
}

function publicShare(s) {
    return {
        token: s.token,
        ownerName: s.ownerName,
        message: s.message,
        image: s.image,
        product: s.product,
        aesrec: s.aesrec,
        recipients: s.recipients,
        createdAt: s.createdAt,
        expiresAt: s.expiresAt,
        expired: new Date(s.expiresAt).getTime() < Date.now(),
        feedback: s.feedback.map((f) => ({ name: f.name, works: f.works, improve: f.improve, at: f.at })),
    };
}

export function getShare(token) {
    const s = state.shares[String(token || '')];
    if (!s) return null;
    if (new Date(s.expiresAt).getTime() < Date.now()) {
        return { expired: true, expiresAt: s.expiresAt };
    }
    return publicShare(s);
}

export function addFeedback(token, { name = 'A friend', works = '', improve = '' } = {}) {
    const s = state.shares[String(token || '')];
    if (!s) return { error: 'not_found' };
    if (new Date(s.expiresAt).getTime() < Date.now()) return { error: 'expired' };
    const w = String(works || '').trim().slice(0, 200);
    const im = String(improve || '').trim().slice(0, 200);
    if (!w && !im) return { error: 'empty_feedback' };
    const entry = { name: String(name || 'A friend').trim().slice(0, 40), works: w, improve: im, at: new Date().toISOString() };
    s.feedback.push(entry);
    save();
    try {
        notifyUser(s.ownerId, 'friend_feedback', `${entry.name} 回覆了你的穿搭意見`, `/share/${token}`);
    } catch { /* non-fatal */ }
    return { ok: true, feedback: entry, count: s.feedback.length };
}

export { PATH as SHARES_PATH };
