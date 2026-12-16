// server.js
// SmartMall — AI-Driven E-Commerce Platform.
// Zero-dependency Node.js HTTP server (built-in http module).
//
// Architecture note (from the FYP proposal): standard web operations (catalog,
// cart, static hosting) are deliberately decoupled from the AI inference
// services (assistant, visual search, forecasting, try-on), which live in
// lib/*.js behind stable JSON contracts so real models can be swapped in later.
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join, extname, normalize } from 'node:path';
import { randomUUID } from 'node:crypto';

import { getProducts, getProduct, getProfile, updateProfile, currencyFor } from './lib/store.js';
import { runAssistant } from './lib/assistant.js';
import { runVisualSearch, visualSearchStatus } from './lib/visualSearch.js';
import { forecastProduct } from './lib/forecast.js';
import { prophetHealth, prophetEval, prophetBaseUrl } from './lib/prophetClient.js';
import { getStores, getStore, availability, pickupInfo } from './lib/stores.js';
import {
  startSession as startSurvey, answer as answerSurvey, finish as finishSurvey,
  spin as spinSurvey, profileSummary, resetPreferences as resetSurvey, unlock as unlockWheel,
} from './lib/survey.js';
import { scoreOutfit, aestheticStatus } from './lib/aesthetic.js';
import { runTryOn, tryOnStatus } from './lib/tryon.js';
import { runPriceAgent, PLATFORMS } from './lib/priceAgent.js';
import {
  directory, profileOf, getFeed, createPost, toggleLike, addComment, votePoll, deletePost,
  sendDM, conversations, thread, markThreadRead,
  createGroup, listGroups, addGroupMember, leaveGroup, groupMessages, sendGroupMessage,
  listNotifications, markNotificationsRead, unreadCounts, setNotifier,
  socialImpact, UPLOAD_DIR,
} from './lib/social.js';
import { addClient, removeClient, pushToUser, clientCount, heartbeat } from './lib/sse.js';
import { isConfigured as mailConfigured, sendMail, mailStatus } from './lib/mailer.js';
import { runAgent, agentStatus, buildCtx } from './lib/agent/agent.js';
import { toolGetUserProfile, toolGetWardrobe } from './lib/agent/agentTools.js';
import { getShare, addFeedback } from './lib/agent/shares.js';
import { getMemoryContext, getInsights, getWardrobeCoverage } from './lib/memory.js';
import { predictReturnRisk, predictCartRisk } from './lib/returnPredict.js';
import { route as routeQuery } from './lib/agent/router.js';
import { routeWithLLM, llmHealth, warmLLM } from './lib/agent/llmRouter.js';
import {
  recordSearch, getHistory, clearHistory, saveOnboarding, getOnboarding, hasOnboarded, GUEST,
  getPreferences, patchPreferences, getAttention, recordAttention, addNotForMe,
  getConsent, setConsent, getTryonHistory, recordTryon, clearTryonHistory, clearAttention,
  resetPersonalisation, getPersonalisation, migrateGuestTo,
} from './lib/userState.js';
import { rankForAccount } from './lib/recommend.js';
import { attention, resetCache as resetEngagementCache } from './lib/engagement.js';
import { createOrder, getOrder, listOrders } from './lib/orders.js';
import { experimentSummary } from './lib/experiment.js';
import {
  register, login, logout, userForToken, sessionFromRequest,
  cookieFor, clearCookie, userCount,
  userById, updateAccount, changePassword, requestReset, resetPassword, logoutAll,
} from './lib/auth.js';
import { startSession, analyzePhoto, submitReturn, getReturns as getReturnForms, returnStats, RETURN_REASONS } from './lib/support.js';
import {
  trackEvent, issueCoupon, applyCoupon, getCoupon, getSummary, getRecentEvents, getCoupons,
  seedIfEmpty, refreshSeedIfStale, resetAnalytics, DEMO_TENANT,
} from './lib/analytics.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = join(__dirname, 'public');
const PORT = Number(process.env.PORT) || 3000;

// Every notification written by the social module is pushed to the recipient's open
// tabs; when they have none open, the unread count is waiting on their next page load.
setNotifier((n) => pushToUser(n.userId, 'notification', { notification: n }));

// Lay down demo history so the merchant dashboard is never empty, and refresh it
// when the seeded window has aged out (otherwise the dashboard empties after a
// few days because the demo rows fall outside the 7-day reporting window).
try {
  const seedResult = refreshSeedIfStale();
  if (seedResult.seeded) {
    console.log(`  analytics: ${seedResult.refreshed ? 'refreshed' : 'seeded'} `
      + `${seedResult.events} demo events (${seedResult.days} days)`);
  }
} catch (err) {
  console.warn('  analytics: seeding skipped —', err.message);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

/** Caller address, used only to rate-limit failed logins. */
function clientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length) return fwd.split(',')[0].trim();
  return req.socket?.remoteAddress || 'unknown';
}

function sendJson(res, status, payload, extraHeaders = null) {  const body = JSON.stringify(payload);
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  };
  // Set-Cookie only arrives through here, so it must not be lost on the auth routes.
  if (extraHeaders) Object.assign(headers, extraHeaders);
  res.writeHead(status, headers);
  res.end(body);
}

async function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      // Query photos are sent base64-encoded; allow plenty of headroom.
      if (data.length > 14 * 1024 * 1024) {
        reject(new Error('payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

async function serveStatic(req, res, pathname) {
  // Prevent path traversal.
  const rel = normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  let filePath = join(PUBLIC_DIR, rel);
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403).end('Forbidden');
    return;
  }
  if (!existsSync(filePath) || rel === '' || rel.endsWith('/')) filePath = join(PUBLIC_DIR, 'index.html');

  try {
    const data = await readFile(filePath);
    const ext = extname(filePath).toLowerCase();
    const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' };
    // The embeddable widget is loaded from the merchant's own origin.
    if (rel.endsWith('embed.js')) headers['Access-Control-Allow-Origin'] = '*';
    // widget.html must be frameable by any merchant store. In production this
    // would be an allow-list of onboarded tenant domains.
    if (rel.endsWith('widget.html')) headers['Content-Security-Policy'] = "frame-ancestors *";
    res.writeHead(200, headers);
    res.end(data);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
  }
}

async function handleApi(req, res, pathname) {
  const method = req.method || 'GET';
  const parts = pathname.split('/').filter(Boolean); // e.g. ['api','products','p001']

  // GET /api/health
  if (parts[1] === 'health') return sendJson(res, 200, { ok: true, service: 'SmartMall' });

  // ---- Accounts -----------------------------------------------------------
  // Browsing works logged out; an account only decides *whose* preferences and
  // history are being recorded, so two people sharing a demo do not mix.
  if (parts[1] === 'auth') {
    const token = sessionFromRequest(req);
    const me = userForToken(token);

    if (parts[2] === 'me' && method === 'GET') {
      return sendJson(res, 200, { user: me, accounts: userCount(), mail: mailStatus() });
    }

    if (parts[2] === 'register' && method === 'POST') {
      const body = JSON.parse((await readBody(req)) || '{}');
      const r = register(body);
      if (!r.ok) return sendJson(res, 400, r);
        const s = login({ email: body.email, password: body.password, ip: clientIp(req), remember: !!body.remember });
        if (!s.ok) return sendJson(res, 400, s);
        if (body.migrateGuest === true) migrateGuestTo(s.user.id);
        return sendJson(res, 200, { ok: true, user: s.user }, { 'Set-Cookie': cookieFor(s.token, s.remember) });
    }

    if (parts[2] === 'login' && method === 'POST') {
      const body = JSON.parse((await readBody(req)) || '{}');
      const r = login({ email: body.email, password: body.password, ip: clientIp(req), remember: !!body.remember });
        if (!r.ok) {
          const status = r.error === 'too_many_attempts' ? 429 : 401;
          return sendJson(res, status, r);
        }
        if (body.migrateGuest === true) migrateGuestTo(r.user.id);
        return sendJson(res, 200, { ok: true, user: r.user }, { 'Set-Cookie': cookieFor(r.token, r.remember) });
    }

    if (parts[2] === 'logout' && method === 'POST') {
      logout(token);
      return sendJson(res, 200, { ok: true }, { 'Set-Cookie': clearCookie() });
    }

    if (parts[2] === 'forgot' && method === 'POST') {
      const body = JSON.parse((await readBody(req)) || '{}');
      const r = requestReset({ email: body.email });
      // Always 200, so the endpoint cannot be used to check whether an address exists.
      if (!r.exists) return sendJson(res, 200, { ok: true, sent: false });
      let sent = false;
      let note = 'mail_not_configured';
      if (mailConfigured()) {
        const mail = await sendMail({
          to: r.email,
          subject: 'SmartMall 密碼重設碼 / Password reset code',
          text: `你好 ${r.name},\n\n你的 SmartMall 密碼重設碼是：${r.code}\n\n此碼 30 分鐘內有效。如果這不是你本人要求，請忽略此電郵。\n\nYour SmartMall password reset code is ${r.code}. It expires in 30 minutes.\n\nIf you did not request this, ignore this email.`,
        });
        sent = mail.ok;
        note = mail.ok ? 'sent' : mail.error;
      }
      // With no SMTP configured the code is returned so the flow can still be completed
      // in the demo; with SMTP configured it is only ever sent by email.
      return sendJson(res, 200, { ok: true, sent, note, ...(sent ? {} : { code: r.code, email: r.email }) });
    }

    if (parts[2] === 'reset' && method === 'POST') {
      const body = JSON.parse((await readBody(req)) || '{}');
      const r = resetPassword({ email: body.email, code: body.code, password: body.password });
      return sendJson(res, r.ok ? 200 : 400, r);
    }

    if (parts[2] === 'change-password' && method === 'POST') {
      if (!me) return sendJson(res, 401, { error: 'not_signed_in' });
      const body = JSON.parse((await readBody(req)) || '{}');
      const r = changePassword(me.id, { current: body.current, next: body.next });
      return sendJson(res, r.ok ? 200 : 400, r);
    }

    if (parts[2] === 'profile' && method === 'POST') {
      if (!me) return sendJson(res, 401, { error: 'not_signed_in' });
      const body = JSON.parse((await readBody(req)) || '{}');
      const r = updateAccount(me.id, { name: body.name, avatar: body.avatar, bio: body.bio, isPrivate: body.isPrivate });
      return sendJson(res, r.ok ? 200 : 400, r);
    }

    if (parts[2] === 'logout-all' && method === 'POST') {
      if (!me) return sendJson(res, 401, { error: 'not_signed_in' });
      const r = logoutAll(me.id);
      return sendJson(res, 200, r, { 'Set-Cookie': clearCookie() });
    }

    return sendJson(res, 404, { error: 'unknown auth route' });
  }

  // ---- Live notifications (SSE) -------------------------------------------
  // One long-lived request per open tab. The browser's EventSource reconnects by
  // itself, so a dropped connection is not something the user has to fix.
  if (parts[1] === 'events') {
    const me = userForToken(sessionFromRequest(req));
    if (!me) return sendJson(res, 401, { error: 'not_signed_in' });
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write(`event: hello\ndata: ${JSON.stringify({ user: me.id })}\n\n`);
    const remove = addClient(me.id, res);
    const timer = setInterval(() => heartbeat(res), 25000);
    req.on('close', () => { clearInterval(timer); remove(); });
    return undefined;
  }

  // ---- Unified fashion agent ----------------------------------------------
  // One endpoint for the agent workflows (score, survey, travel, friend feedback,
  // try-on album, fallback capsule). Confirmations and image data travel in the body.
  if (parts[1] === 'agent') {
    if (parts[2] === 'status' && method === 'GET') {
      return sendJson(res, 200, await agentStatus());
    }
    if (parts[2] === 'context' && method === 'GET') {
      const me = userForToken(sessionFromRequest(req));
      const ctx = buildCtx({ account: me, lang: 'zh' });
      return sendJson(res, 200, {
        profile: toolGetUserProfile(ctx),
        wardrobe: toolGetWardrobe(ctx),
        products: ctx.products.map((p) => ({ id: p.id, name: p.name, name_zh: p.name_zh, image: p.image, subcategory: p.subcategory, colorName: p.colorName })),
        llm: await agentStatus(),
      });
    }
    if (parts[2] === 'chat' && method === 'POST') {
      const body = JSON.parse((await readBody(req)) || '{}');
      const me = userForToken(sessionFromRequest(req));
      if (body.image && typeof body.image === 'string') {
        if (!/^data:image\/(png|jpe?g|webp);base64,/i.test(body.image)) {
          return sendJson(res, 400, { error: 'invalid_image' });
        }
        if (body.image.length > 5.5 * 1024 * 1024) return sendJson(res, 413, { error: 'image_too_large' });
      }
      const result = await runAgent({
        message: body.message || '',
        lang: body.lang === 'en' ? 'en' : 'zh',
        sessionId: String(body.sessionId || 'default').slice(0, 64),
        account: me,
        confirmToken: body.confirmToken || null,
        confirmPayload: body.confirmPayload || {},
        action: body.action || null,
        image: body.image || null,
        history: Array.isArray(body.history) ? body.history.slice(-6) : [],
        origin: `http://${req.headers.host || '127.0.0.1:3000'}`,
      });
      return sendJson(res, 200, result);
    }
    if (parts[2] === 'share' && parts[3]) {
      if (method === 'GET') {
        const s = getShare(parts[3]);
        return s ? sendJson(res, 200, s) : sendJson(res, 404, { error: 'not_found' });
      }
      if (method === 'POST' && parts[4] === 'feedback') {
        const body = JSON.parse((await readBody(req)) || '{}');
        const r = addFeedback(parts[3], { name: body.name, works: body.works, improve: body.improve });
        return sendJson(res, r.error ? 400 : 200, r);
      }
    }
    return sendJson(res, 404, { error: 'unknown agent route' });
  }

  // ---- Social: feed, DMs, group chats, notifications ----------------------
  if (parts[1] === 'social' || parts[1] === 'messages' || parts[1] === 'notifications') {
    const me = userForToken(sessionFromRequest(req));
    if (!me) return sendJson(res, 401, { error: 'not_signed_in' });
    const body = (method === 'POST' || method === 'PATCH')
      ? JSON.parse((await readBody(req)) || '{}') : {};

    // Directory of public profiles
    if (parts[1] === 'social' && parts[2] === 'users' && method === 'GET') {
      return sendJson(res, 200, { users: directory(me.id) });
    }
    if (parts[1] === 'social' && parts[2] === 'users' && parts[3] && method === 'GET') {
      const p = profileOf(me.id, parts[3]);
      return p ? sendJson(res, 200, p) : sendJson(res, 404, { error: 'not_found' });
    }

    // Feed: outfit posts and try-on polls
    if (parts[1] === 'social' && parts[2] === 'feed') {
      if (!parts[3] && method === 'GET') {
        return sendJson(res, 200, { posts: getFeed(me.id), users: directory(me.id) });
      }
      if (!parts[3] && method === 'POST') {
        let image = null;
        if (body.image && /^data:image\/(png|jpe?g|webp);base64,/i.test(body.image)) {
          const m = body.image.match(/^data:image\/(png|jpe?g|webp);base64,(.+)$/i);
          const ext = m[1].toLowerCase().replace('jpeg', 'jpg');
          const buf = Buffer.from(m[2], 'base64');
          if (buf.length > 4 * 1024 * 1024) return sendJson(res, 413, { error: 'image_too_large' });
          const fname = `${randomUUID().slice(0, 12)}.${ext}`;
          await mkdir(UPLOAD_DIR, { recursive: true });
          await writeFile(join(UPLOAD_DIR, fname), buf);
          image = `/api/social/image/${fname}`;
        }
        const r = createPost(me.id, { text: body.text || '', image, productId: body.productId || null, type: body.type || 'outfit' });
        return sendJson(res, r.error ? 400 : 200, r);
      }
      const postId = parts[3];
      if (parts[4] === 'like' && method === 'POST') {
        const p = toggleLike(postId, me.id);
        return p ? sendJson(res, 200, { post: p }) : sendJson(res, 404, { error: 'not_found' });
      }
      if (parts[4] === 'comments' && method === 'POST') {
        const p = addComment(postId, me.id, body.text);
        return p ? sendJson(res, 200, p.error ? p : { post: p }) : sendJson(res, 404, { error: 'not_found' });
      }
      if (parts[4] === 'vote' && method === 'POST') {
        const p = votePoll(postId, me.id, body.vote, body.comment || '');
        return p ? sendJson(res, 200, p.error ? p : { post: p }) : sendJson(res, 404, { error: 'not_found' });
      }
      if (!parts[4] && method === 'DELETE') {
        const r = deletePost(postId, me.id);
        return sendJson(res, r.error ? 400 : 200, r);
      }
    }

    // Feed images are only served to signed-in users
    if (parts[1] === 'social' && parts[2] === 'image' && parts[3] && method === 'GET') {
      const name = String(parts[3]).replace(/[^a-zA-Z0-9._-]/g, '');
      const file = join(UPLOAD_DIR, name);
      if (!existsSync(file)) return sendJson(res, 404, { error: 'not_found' });
      const buf = await readFile(file);
      const ext = extname(name).slice(1).toLowerCase();
      const type = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
      res.writeHead(200, { 'Content-Type': type, 'Content-Length': buf.length, 'Cache-Control': 'private, max-age=3600' });
      return res.end(buf);
    }

    // Direct messages
    if (parts[1] === 'messages') {
      if (!parts[2] && method === 'GET') {
        return sendJson(res, 200, {
          conversations: conversations(me.id),
          unread: unreadCounts(me.id),
          users: directory(me.id),
        });
      }
      if (!parts[2] && method === 'POST') {
        const r = sendDM(me.id, body.to, body.text);
        return sendJson(res, r.error ? 400 : 200, r);
      }
      if (parts[2] && parts[3] === 'read' && method === 'POST') {
        return sendJson(res, 200, markThreadRead(me.id, parts[2]));
      }
      if (parts[2] && method === 'GET') {
        return sendJson(res, 200, { peer: profileOf(me.id, parts[2]) || userById(parts[2]), messages: thread(me.id, parts[2]) });
      }
    }

    // Group chats
    if (parts[1] === 'social' && parts[2] === 'groups') {
      if (!parts[3] && method === 'GET') return sendJson(res, 200, { groups: listGroups(me.id), users: directory(me.id) });
      if (!parts[3] && method === 'POST') {
        const r = createGroup(me.id, { name: body.name, memberIds: body.memberIds || [] });
        return sendJson(res, r.error ? 400 : 200, r);
      }
      if (parts[3] && parts[4] === 'messages' && method === 'GET') {
        const r = groupMessages(parts[3], me.id);
        return r ? sendJson(res, r.error ? 403 : 200, r) : sendJson(res, 404, { error: 'not_found' });
      }
      if (parts[3] && parts[4] === 'messages' && method === 'POST') {
        const r = sendGroupMessage(parts[3], me.id, body.text);
        return sendJson(res, r.error ? 400 : 200, r);
      }
      if (parts[3] && parts[4] === 'members' && method === 'POST') {
        const r = addGroupMember(parts[3], me.id, body.userId);
        return sendJson(res, r.error ? 400 : 200, r);
      }
      if (parts[3] && parts[4] === 'leave' && method === 'POST') {
        const r = leaveGroup(parts[3], me.id);
        return sendJson(res, 200, r);
      }
    }

    // Notifications
    if (parts[1] === 'notifications') {
      if (method === 'GET') {
        return sendJson(res, 200, {
          notifications: listNotifications(me.id),
          unread: unreadCounts(me.id),
          sse: clientCount(),
        });
      }
      if (method === 'POST' && parts[2] === 'read') {
        return sendJson(res, 200, markNotificationsRead(me.id, body.ids || null));
      }
    }

    return sendJson(res, 404, { error: 'unknown social route' });
  }

  // Whose state this request touches.
  const account = userForToken(sessionFromRequest(req))?.id || GUEST;
  const signedInUser = userForToken(sessionFromRequest(req));

  // ---- Personalisation 2.0: SPS recommendations, attention, consent -------
  function recommendationsResponse(query = {}) {
    const scope = ['home', 'shop', 'all'].includes(query.scope) ? query.scope : 'home';
    const wanted = Number(query.limit);
    const limit = Number.isFinite(wanted) && wanted > 0
      ? Math.min(200, Math.floor(wanted))
      : (scope === 'home' ? 5 : 200);
    const consent = getConsent(account);
    const allowed = consent.personalisation !== false;
    const onboarding = getOnboarding(account) || {};
    const preferences = getPreferences(account);
    const attentionEvents = getAttention(account);
    const state = allowed
      ? { onboarding, preferences, profile: getProfile(), attention: attentionEvents }
      : { onboarding: {}, preferences: {}, profile: null, attention: [] };
    const result = rankForAccount(getProducts(), state, {
      scope, limit, compare: query.compare === '1' || query.compare === 'true',
    });
    return {
      ok: true, scope, generatedAt: new Date().toISOString(),
      consent: { personalisation: allowed },
      ...result,
    };
  }

  function tryonGarmentIds() {
    try {
      const raw = JSON.parse(readFileSync(new URL('./data/tryon-garments.json', import.meta.url)));
      return new Set((raw.garments || []).map((g) => g.productId));
    } catch { return new Set(); }
  }

  function tryonHistoryPayload(acc) {
    const allowed = tryonGarmentIds();
    const items = getTryonHistory(acc).filter((x) => allowed.has(x.garmentId)).map((x) => {
      const p = getProduct(x.garmentId) || {};
      return {
        garmentId: x.garmentId, name: p.name || x.garmentId, name_zh: p.name_zh || p.name || x.garmentId,
        image: p.image || null, mode: x.mode, at: x.at,
      };
    });
    return { ok: true, items };
  }

  if (parts[1] === 'recommendations') {
    if (method === 'GET') {
      const url = new URL(req.url, 'http://localhost');
      return sendJson(res, 200, recommendationsResponse(Object.fromEntries(url.searchParams)));
    }
    if (method === 'POST' && parts[2] === 'feedback') {
      const body = JSON.parse((await readBody(req)) || '{}');
      const pid = String(body.productId || '');
      if (!getProduct(pid)) return sendJson(res, 400, { error: 'unknown_product' });
      if (body.action !== 'not_for_me') return sendJson(res, 400, { error: 'bad_action' });
      return sendJson(res, 200, addNotForMe(account, pid));
    }
    if (method === 'POST' && parts[2] === 'reset') {
      const body = JSON.parse((await readBody(req)) || '{}');
      return sendJson(res, 200, resetPersonalisation(account, { all: !!body.all }));
    }
  }

  if (parts[1] === 'attention' && method === 'POST') {
    const body = JSON.parse((await readBody(req)) || '{}');
    const kind = String(body.kind || '');
    if (!['view', 'save', 'search'].includes(kind)) return sendJson(res, 400, { error: 'bad_kind' });
    if (body.productId && !getProduct(String(body.productId))) return sendJson(res, 400, { error: 'unknown_product' });
    const r = recordAttention(account, {
      kind, productId: body.productId || null, query: body.query || null,
    });
    return sendJson(res, r.ok ? 200 : 400, r);
  }

  if (parts[1] === 'consent') {
    if (method === 'GET') return sendJson(res, 200, { ok: true, consent: getConsent(account) });
    if (method === 'PUT' || method === 'POST') {
      const body = JSON.parse((await readBody(req)) || '{}');
      return sendJson(res, 200, { ok: true, consent: setConsent(account, body) });
    }
  }

  if (parts[1] === 'me') {
    if (parts[2] === 'preferences' && (method === 'PUT' || method === 'POST')) {
      if (!signedInUser) return sendJson(res, 401, { error: 'not_signed_in' });
      const body = JSON.parse((await readBody(req)) || '{}');
      if (Array.isArray(body.wardrobeIds)) {
        const ids = [...new Set(body.wardrobeIds.map((x) => String(x)))].filter((id) => getProduct(id)).slice(0, 30);
        patchPreferences(signedInUser.id, { wardrobeIds: ids });
      }
      return sendJson(res, 200, { ok: true, preferences: getPreferences(signedInUser.id) });
    }
    if (parts[2] === 'data' && method === 'GET') {
      if (!signedInUser) return sendJson(res, 401, { error: 'not_signed_in' });
      return sendJson(res, 200, {
        ok: true,
        account: { id: signedInUser.id, name: signedInUser.name },
        personalisation: getPersonalisation(signedInUser.id),
      });
    }
    if (parts[2] === 'reset' && method === 'POST') {
      if (!signedInUser) return sendJson(res, 401, { error: 'not_signed_in' });
      const body = JSON.parse((await readBody(req)) || '{}');
      const all = body.scope === 'all';
      if (all) clearHistory(signedInUser.id);
      return sendJson(res, 200, {
        ...resetPersonalisation(signedInUser.id, { all }),
        scope: all ? 'all' : 'personalisation',
      });
    }
  }

  if (parts[1] === 'tryon' && parts[2] === 'history') {
    if (method === 'GET') return sendJson(res, 200, tryonHistoryPayload(account));
    if (method === 'POST') {
      const body = JSON.parse((await readBody(req)) || '{}');
      const garmentId = String(body.garmentId || '');
      if (!tryonGarmentIds().has(garmentId)) return sendJson(res, 400, { error: 'bad_garment' });
      const r = recordTryon(account, { garmentId, mode: body.mode === 'album' ? 'album' : 'photo' });
      return sendJson(res, r.ok ? 200 : 400, r.ok ? { ...r, ...tryonHistoryPayload(account) } : r);
    }
    if (method === 'DELETE') {
      const r = clearTryonHistory(account);
      return sendJson(res, 200, { ...r, ...tryonHistoryPayload(account) });
    }
  }

  if (parts[1] === 'wheel' && parts[2] === 'unlock' && method === 'POST') {
    const prefs = getPreferences(account);
    if (prefs.wheelBoost) {
      return sendJson(res, 200, {
        ok: true, alreadyUnlocked: true, boost: prefs.wheelBoost, coupon: null, odds: [],
      });
    }
    const onboarding = getOnboarding(account) || {};
    const r = unlockWheel({
      onboarding, account, preferences: getPreferences(account), profile: getProfile(),
      attention: getAttention(account), products: getProducts(),
    });
    if (!r.ok) return sendJson(res, 400, r);
    patchPreferences(account, { wheelBoost: r.boost });
    return sendJson(res, 200, r);
  }

  // GET /api/products, /api/products/:id
  if (parts[1] === 'products') {
    if (parts[2]) {
      const p = getProduct(parts[2]);
      return p ? sendJson(res, 200, p) : sendJson(res, 404, { error: 'not found' });
    }
    const q = (new URL(req.url, 'http://localhost').searchParams.get('q') || '').toLowerCase();
    let list = getProducts();
    if (q) {
      list = list.filter((p) =>
        `${p.name} ${p.name_zh || ''} ${p.brand} ${p.category} ${p.subcategory} ${p.colorName} ${p.tags.join(' ')} ${p.description_zh || ''}`
          .toLowerCase()
          .includes(q),
      );
        // Only real queries are recorded. The shop renders the whole catalogue on load,
        // and recording that would bury the searches under one entry per page view.
        recordSearch({ kind: 'text', query: q, lang: 'zh', results: list.length }, account);
        recordAttention(account, { kind: 'search', query: q });
      }
    return sendJson(res, 200, list);
  }

  // GET /api/forecast/status — is the Prophet service up?
  if (parts[1] === 'forecast' && parts[2] === 'status') {
    const h = await prophetHealth();
    return sendJson(res, 200, h
      ? { online: true, engine: 'prophet', ...h, url: prophetBaseUrl() }
      : { online: false, engine: 'linear', url: prophetBaseUrl() });
  }

  // GET /api/forecast/:id — Prophet first, linear model as fallback
  if (parts[1] === 'forecast' && parts[2]) {
    const u = new URL(req.url, 'http://localhost');
    const horizon = Math.min(90, Math.max(7, Number(u.searchParams.get('horizon')) || 30));
    const f = await forecastProduct(parts[2], { horizon });
    return f ? sendJson(res, 200, f) : sendJson(res, 404, { error: 'not found' });
  }

  // GET /api/forecast-eval — catalogue-wide holdout comparison
  if (parts[1] === 'forecast-eval' && method === 'GET') {
    const live = await prophetEval();
    if (live) return sendJson(res, 200, live);
    try {
      const raw = await readFile(join(__dirname, 'data', 'forecast-eval.json'), 'utf8');
      return sendJson(res, 200, JSON.parse(raw));
    } catch {
      return sendJson(res, 404, { error: 'no evaluation available' });
    }
  }

  // POST /api/assistant
  if (parts[1] === 'assistant' && method === 'POST') {
    const body = JSON.parse((await readBody(req)) || '{}');
    if (!body.query || typeof body.query !== 'string') return sendJson(res, 400, { error: 'query required' });
    const answer = await runAssistant(body.query, body.lang || 'zh', Array.isArray(body.history) ? body.history.slice(-8) : []);
    recordSearch({
      kind: 'assistant',
      query: body.query,
      lang: body.lang || 'zh',
      results: (answer.alternatives || []).length,
    }, account);
    return sendJson(res, 200, answer);
  }

  // GET /api/assistant/route?q=...&lang=..&router=rules|llm
  // Planning only — no tools run. tools/eval_router.py scores both routers on the
  // same questions without paying for the tool calls.
  if (parts[1] === 'assistant' && parts[2] === 'route' && method === 'GET') {
    const url = new URL(req.url, 'http://localhost');
    const q = (url.searchParams.get('q') || '').trim();
    if (!q) return sendJson(res, 400, { error: 'q required' });
    const lang = url.searchParams.get('lang') === 'en' ? 'en' : 'zh';
    const which = url.searchParams.get('router') || 'rules';
    const t0 = Date.now();
    const fromLLM = which === 'llm' ? await routeWithLLM(q, lang) : null;
    const routed = fromLLM || routeQuery(q, lang);
    return sendJson(res, 200, {
      query: q,
      lang,
      requested: which,
      source: routed.source || 'rules',
      intents: routed.intents,
      tools: routed.plan.map((s) => s.tool),
      latencyMs: Date.now() - t0,
      router: routed.router || null,
    });
  }

  // GET /api/assistant/llm — is a local model configured and reachable?
  if (parts[1] === 'assistant' && parts[2] === 'llm' && method === 'GET') {
    return sendJson(res, 200, await llmHealth());
  }

  // POST /api/visual-search
  if (parts[1] === 'visual-search' && method === 'POST') {
    const body = JSON.parse((await readBody(req)) || '{}');
    const result = await runVisualSearch({
      colors: body.colors || [],
      query: body.query || '',
      image: body.image || null,
      limit: body.limit ? Number(body.limit) : 12,
    });
    // An image-only search still counts as a search, recorded as "(image)" so the
    // history shows that the shopper looked without inventing a text query.
    if (body.query || body.image) {
      recordSearch({
        kind: 'visual',
        query: body.query || '(image)',
        lang: body.lang || 'zh',
        results: (result.results || []).length,
      }, account);
    }
    return sendJson(res, 200, result);
  }

  // ---- Search history and onboarding ---------------------------------------
  if (parts[1] === 'history') {
    if (method === 'POST' && parts[2] === 'clear') {
      return sendJson(res, 200, clearHistory(account));
    }
    const url = new URL(req.url, 'http://localhost');
    return sendJson(res, 200, getHistory({
      days: Number(url.searchParams.get('days')) || 30,
      limit: Number(url.searchParams.get('limit')) || 12,
    }, account));
  }

  // ---- The score A/B experiment -------------------------------------------
  if (parts[1] === 'experiment') {
    const url = new URL(req.url, 'http://localhost');
    return sendJson(res, 200, experimentSummary({
      days: Number(url.searchParams.get('days')) || 30,
    }));
  }

  // ---- What the shopper keeps looking at (implicit preference) --------------
  if (parts[1] === 'engagement') {
    if (method === 'POST' && parts[2] === 'reset') {
      resetEngagementCache();
      resetAnalytics();
      return sendJson(res, 200, { ok: true });
    }
    const url = new URL(req.url, 'http://localhost');
    return sendJson(res, 200, attention({
      limit: Number(url.searchParams.get('limit')) || 4,
    }));
  }

  if (parts[1] === 'onboarding') {
    if (method === 'POST') {
      const body = JSON.parse((await readBody(req)) || '{}');
      const answers = saveOnboarding(body, account);
      trackEvent({ type: 'onboarding_completed', label: 'welcome', value: answers.categories.length,
        meta: { styles: answers.styles, pairs: answers.pairs.length } });
      return sendJson(res, 200, { ok: true, onboarding: answers });
    }
    return sendJson(res, 200, { onboarded: hasOnboarded(account), onboarding: getOnboarding(account) });
  }

  // GET /api/visual-search/status — is the CLIP service up?
  if (parts[1] === 'visual-search' && parts[2] === 'status') {
    return sendJson(res, 200, await visualSearchStatus());
  }

  // POST /api/tryon  — CatVTON synthesis (falls back to the overlay preview)
  // ---- Orders (demo checkout + status tracking) ---------------------------
  if (parts[1] === 'orders') {
    if (method === 'POST') {
      const body = JSON.parse((await readBody(req)) || '{}');
      const res2 = createOrder({
        items: body.items || [],
        total: body.total != null ? body.total : null,
        currency: body.currency || 'HKD',
        lang: body.lang || 'zh',
        store: body.store || null,
      });
      return sendJson(res, res2.error ? 400 : 200, res2);
    }
    if (parts[2]) {
      const o = getOrder(parts[2], new URL(req.url, 'http://localhost').searchParams.get('lang') || 'zh');
      return o ? sendJson(res, 200, o) : sendJson(res, 404, { error: 'not found' });
    }
    const url = new URL(req.url, 'http://localhost');
    return sendJson(res, 200, { orders: listOrders({ limit: Number(url.searchParams.get('limit')) || 10, lang: url.searchParams.get('lang') || 'zh' }) });
  }

  // GET /api/tryon/garments — the curated CatVTON demo set, grouped by category.
  // Deliberately a short, hand-picked list rather than every garment: try-on quality
  // depends on the input photo, and a clear front-facing garment is what works.
  if (parts[1] === 'tryon' && parts[2] === 'garments') {
    try {
      const raw = JSON.parse(readFileSync(new URL('./data/tryon-garments.json', import.meta.url)));
      const garments = (raw.garments || [])
        .map((g) => {
          const p = getProduct(g.productId);
          if (!p) return null;
          return {
            id: p.id,
            name: p.name,
            name_zh: p.name_zh,
            image: p.image,
            colorName: p.colorName,
            category: g.category,
            note: g.note,
            verified: Boolean(g.verified),
          };
        })
        .filter(Boolean);
      return sendJson(res, 200, { categories: raw.categories || [], garments, model: raw.model });
    } catch (err) {
      return sendJson(res, 200, { categories: [], garments: [], error: err.message });
    }
  }

  if (parts[1] === 'tryon' && parts[2] === 'status') {
    const h = await tryOnStatus();
    return sendJson(res, 200, h
      ? { online: true, ...h }
      : { online: false, engine: 'overlay', url: process.env.TRYON_URL || 'http://127.0.0.1:8003' });
  }
  if (parts[1] === 'tryon' && method === 'POST') {
    const body = JSON.parse((await readBody(req)) || '{}');
    const result = await runTryOn({
      productId: body.productId,
      photo: body.photo || null,
      // Default lives in runTryOn; hardcoding a number here once meant a step-count
      // change in lib/tryon.js had no effect on the served site.
      steps: Number(body.steps) || undefined,
    });
    return sendJson(res, result.error ? 404 : 200, result);
  }

  // ---- Feature 2: cross-platform price agent ------------------------------
  if (parts[1] === 'price-agent') {
    if (parts[2] === 'platforms') return sendJson(res, 200, { platforms: PLATFORMS });
    if (method === 'POST') {
      const body = JSON.parse((await readBody(req)) || '{}');
      return sendJson(res, 200, runPriceAgent({ productIds: body.productIds || [], lang: body.lang || 'zh' }));
    }
  }

  // ---- Feature 5: long-term memory & personal profile ---------------------
  if (parts[1] === 'profile') {
    if (method === 'PATCH' || method === 'POST') {
      const body = JSON.parse((await readBody(req)) || '{}');
      updateProfile(body);
    }
    const url = new URL(req.url, 'http://localhost');
    const lang = url.searchParams.get('lang') || 'zh';
    const ctx = getMemoryContext();
    // The profile used to carry a fixed demo person ("陳大文 / Tai-man Chan"). The page
    // now belongs to whoever is signed in; a visitor who has not signed in sees a
    // neutral guest label instead of somebody else's name.
    const me = userForToken(sessionFromRequest(req));
    const guestZh = '訪客';
    const guestEn = 'Guest';
    return sendJson(res, 200, {
      ...ctx,
      user: {
        ...ctx.user,
        name: me ? me.name : guestZh,
        name_en: me ? me.name : guestEn,
        avatar: me ? me.avatar : '🧑',
        isPrivate: me ? me.isPrivate : false,
        isGuest: !me,
        memberSince: me ? String(me.createdAt || '').slice(0, 10) : null,
        tier: me ? 'Member' : null,
        city: null,
      },
      insights: getInsights(lang),
      coverage: [...getWardrobeCoverage()],
      currency: currencyFor(lang),
      account: me,
    });
  }

  if (parts[1] === 'memory' && parts[2] === 'insights') {
    const url = new URL(req.url, 'http://localhost');
    return sendJson(res, 200, { insights: getInsights(url.searchParams.get('lang') || 'zh') });
  }

  // ---- Feature 6: return-reason prediction --------------------------------
  if (parts[1] === 'return-risk') {
    const url = new URL(req.url, 'http://localhost');
    const lang = url.searchParams.get('lang') || 'zh';
    if (parts[2] === 'cart' && method === 'POST') {
      const body = JSON.parse((await readBody(req)) || '{}');
      return sendJson(res, 200, predictCartRisk(body.items || [], lang));
    }
    if (parts[2]) {
      const size = url.searchParams.get('size');
      const r = predictReturnRisk(parts[2], size, lang);
      return r ? sendJson(res, 200, r) : sendJson(res, 404, { error: 'not found' });
    }
  }

  // ---- Feature 7: smart customer service (returns) ------------------------
  if (parts[1] === 'support') {
    if (parts[2] === 'reasons') return sendJson(res, 200, { reasons: RETURN_REASONS });
    if (parts[2] === 'stats') {
      const url = new URL(req.url, 'http://localhost');
      return sendJson(res, 200, { stats: returnStats(url.searchParams.get('lang') || 'zh'), forms: getReturnForms() });
    }
    if (parts[2] === 'session' && method === 'POST') {
      const body = JSON.parse((await readBody(req)) || '{}');
      const s = startSession({ productId: body.productId, reason: body.reason || 'defect', orderId: body.orderId || null });
      return s ? sendJson(res, 200, s) : sendJson(res, 404, { error: 'product not found' });
    }
    if (parts[2] === 'analyze' && method === 'POST') {
      const body = JSON.parse((await readBody(req)) || '{}');
      const r = analyzePhoto({ sessionId: body.sessionId, features: body.features || {}, lang: body.lang || 'zh' });
      return r ? sendJson(res, 200, r) : sendJson(res, 404, { error: 'session not found' });
    }
    if (parts[2] === 'submit' && method === 'POST') {
      const body = JSON.parse((await readBody(req)) || '{}');
      const r = submitReturn({
        sessionId: body.sessionId, defect: body.defect || null, reason: body.reason || null,
        note: body.note || '', lang: body.lang || 'zh',
      });
      return r ? sendJson(res, 200, r) : sendJson(res, 404, { error: 'session not found' });
    }
  }

  // ---- Merchant analytics + exit-intent coupons ---------------------------
  // Powers the B2B merchant dashboard (3rd meeting): search volume, exit-intent
  // retention rate, coupon usage and conversion.
  if (parts[1] === 'analytics') {
    const url = new URL(req.url, 'http://localhost');
    const tenant = url.searchParams.get('tenant') || DEMO_TENANT;

    if (parts[2] === 'summary' && method === 'GET') {
      const days = Math.min(90, Math.max(1, Number(url.searchParams.get('days')) || 7));
      return sendJson(res, 200, getSummary({ tenant, days }));
    }

    if (parts[2] === 'events' && method === 'GET') {
      const limit = Number(url.searchParams.get('limit')) || 25;
      return sendJson(res, 200, { events: getRecentEvents({ tenant, limit }) });
    }

    if (parts[2] === 'coupons' && method === 'GET') {
      return sendJson(res, 200, { coupons: getCoupons({ tenant }) });
    }

    if (parts[2] === 'reset' && method === 'POST') {
      return sendJson(res, 200, resetAnalytics({ tenant }));
    }

    if (parts[2] === 'event' && method === 'POST') {
      const body = JSON.parse((await readBody(req)) || '{}');
      if (!body.type) return sendJson(res, 400, { error: 'type required' });
      if (Array.isArray(body.events)) {
        for (const e of body.events) trackEvent({ tenant, session: e.session || body.session || null, type: e.type, label: e.label, value: e.value, meta: e.meta });
      } else {
        trackEvent({
          tenant, session: body.session || null, type: body.type,
          label: body.label == null ? null : body.label,
          value: body.value == null ? null : Number(body.value),
          meta: body.meta || null,
        });
      }
      return sendJson(res, 200, { ok: true });
    }

    // POST /api/analytics/coupon            -> issue a new coupon
    // POST /api/analytics/coupon/apply      -> mark it used
    // GET  /api/analytics/coupon/:code      -> validate one
    if (parts[2] === 'coupon') {
      if (parts[3] === 'apply' && method === 'POST') {
        const body = JSON.parse((await readBody(req)) || '{}');
        if (!body.code) return sendJson(res, 400, { error: 'code required' });
        const r = applyCoupon(String(body.code).trim().toUpperCase(), { tenant, session: body.session || null });
        return sendJson(res, r.ok ? 200 : 404, r);
      }
      if (method === 'POST') {
        const body = JSON.parse((await readBody(req)) || '{}');
        const pct = Math.min(50, Math.max(1, Number(body.discountPct) || 10));
        return sendJson(res, 200, issueCoupon({
          tenant, session: body.session || null, discountPct: pct,
          source: body.source || 'exit-intent',
        }));
      }
      if (parts[3] && method === 'GET') {
        const c = getCoupon(String(parts[3]).toUpperCase(), { tenant });
        return c ? sendJson(res, 200, { valid: true, coupon: c }) : sendJson(res, 404, { valid: false });
      }
    }
  }

  // ---- Embeddable widget: per-tenant branding ------------------------------
  if (parts[1] === 'widget' && parts[2] === 'config') {
    const url = new URL(req.url, 'http://localhost');
    const tenant = url.searchParams.get('tenant') || DEMO_TENANT;
    const known = {
      'smartmall-demo': 'SmartMall',
      'thread-and-stone': 'THREAD & STONE',
    };
    return sendJson(res, 200, {
      tenant,
      // Unknown tenants get a readable default rather than an error, so the
      // script tag never fails on an unregistered store during a demo.
      storeName: known[tenant] || tenant.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      onboarded: Boolean(known[tenant]),
      features: ['assistant', 'visual-search'],
    });
  }

  // ---- O2O: physical store stock and pickup ------------------------------
  if (parts[1] === 'stores') {
    if (!parts[2]) {
      return sendJson(res, 200, { stores: getStores(), pickup: pickupInfo() });
    }
    if (parts[2] === 'stock' && parts[3]) {
      if (!getProduct(parts[3])) return sendJson(res, 404, { error: 'product not found' });
      const url = new URL(req.url, 'http://localhost');
      const lat = Number(url.searchParams.get('lat'));
      const lng = Number(url.searchParams.get('lng'));
      const origin = Number.isFinite(lat) && Number.isFinite(lng) && (lat || lng)
        ? { lat, lng } : null;
      return sendJson(res, 200, availability(parts[3], origin));
    }
    if (parts[2] === 'one' && parts[3]) {
      const s = getStore(parts[3]);
      return s ? sendJson(res, 200, s) : sendJson(res, 404, { error: 'not found' });
    }
  }

  // ---- Preference survey: pay for information -----------------------------
  // A few pairwise questions ("which would you wear?") reward a HK$1-10 coupon
  // whose value scales with how much the answers actually taught the model.
  if (parts[1] === 'survey') {
    if (method === 'GET' && parts[2] === 'profile') {
      return sendJson(res, 200, profileSummary());
    }
    if (method === 'POST' && parts[2] === 'start') {
      const body = JSON.parse((await readBody(req)) || '{}');
      return sendJson(res, 200, startSurvey({
        lang: body.lang || 'zh',
        n: Number(body.n) || 3,
        session: body.session || null,
      }));
    }
    if (method === 'POST' && parts[2] === 'answer') {
      const body = JSON.parse((await readBody(req)) || '{}');
      const r = answerSurvey({
        sessionId: body.sessionId, questionId: body.questionId,
        choice: body.choice, session: body.session || null,
      });
      return sendJson(res, r.ok ? 200 : 400, r);
    }
    if (method === 'POST' && parts[2] === 'finish') {
      const body = JSON.parse((await readBody(req)) || '{}');
      const r = finishSurvey({ sessionId: body.sessionId, session: body.session || null });
      return sendJson(res, r.ok ? 200 : 400, r);
    }
    if (method === 'POST' && parts[2] === 'spin') {
      const body = JSON.parse((await readBody(req)) || '{}');
      const r = spinSurvey({ sessionId: body.sessionId, session: body.session || null });
      return sendJson(res, r.ok ? 200 : 400, r);
    }
    if (method === 'POST' && parts[2] === 'reset') {
      return sendJson(res, 200, resetSurvey());
    }
  }

  // ---- Fashion AesRec score: does today's outfit suit this shopper? --------
  if (parts[1] === 'aesthetic') {
    if (method === 'GET' && parts[2] === 'status') {
      return sendJson(res, 200, await aestheticStatus());
    }
    if (method === 'POST' && parts[2] === 'score') {
      const body = JSON.parse((await readBody(req)) || '{}');
      if (!body.image) return sendJson(res, 400, { error: 'image required' });
      const url = new URL(req.url, 'http://localhost');
      const out = await scoreOutfit(body.image, { lang: url.searchParams.get('lang') || 'zh' });
      return sendJson(res, out.online ? 200 : 503, out);
    }
  }

  return sendJson(res, 404, { error: 'unknown endpoint' });
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const pathname = url.pathname;

  if (pathname.startsWith('/api/')) {
    try {
      await handleApi(req, res, pathname);
    } catch (err) {
      sendJson(res, 500, { error: err.message || 'server error' });
    }
    return;
  }

  await serveStatic(req, res, pathname === '/' ? '/index.html' : pathname);
});

// Bind to every interface by default so phones and friends on the same network
// (or on a VPN such as Tailscale) can reach the demo. Override with HOST=127.0.0.1
// to keep it local-only.
const HOST = process.env.HOST || '0.0.0.0';

server.listen(PORT, HOST, () => {
  const urls = [{ label: 'Local', url: `http://localhost:${PORT}` }];
  const nets = networkInterfaces();
  for (const [name, addrs] of Object.entries(nets)) {
    for (const a of addrs || []) {
      if (a.family !== 'IPv4' || a.internal) continue;
      const isVpn = /tailscale|wireguard|zerotier|nordlynx/i.test(name);
      const isVirtual = /vEthernet|Hyper-V|VirtualBox|VMware|Loopback|WSL|Bluetooth|Direct/i.test(name);
      urls.push({
        label: isVpn ? `${name} (VPN — works anywhere)` : isVirtual ? `${name} (virtual — skip)` : `${name} (same Wi-Fi)`,
        url: `http://${a.address}:${PORT}`,
        virtual: isVirtual,
      });
    }
  }

  console.log('\n  SmartMall is running');
  console.log(`  Bound to ${HOST}:${PORT}\n`);

  // Load the local model now rather than on the first question: a cold completion
  // takes ~53 s, which would exceed the classification timeout and silently fall
  // back. Fire-and-forget so startup is never blocked by a slow model.
  if (process.env.ASSISTANT_LLM === '1' || process.env.ASSISTANT_LLM === 'true') {
    warmLLM().then((r) => {
      console.log(r.warmed
        ? `  llm      ${r.model} warm in ${(r.ms / 1000).toFixed(1)}s`
        : `  llm      warmup skipped (${r.reason}) — the rule router will answer`);
    });
  }
  for (const u of urls) console.log(`  ${u.label.padEnd(34)} ${u.url}`);
  console.log('\n  Share a "same Wi-Fi" URL with friends on your network, or the');
  console.log('  Tailscale URL with friends who have joined your tailnet.');
  console.log('\n  Windows may ask to allow Node.js through the firewall the first time.');
  console.log('  Press Ctrl+C to stop\n');
});
