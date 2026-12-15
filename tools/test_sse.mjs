// tools/test_sse.mjs
// Verifies that a notification reaches the recipient while their page is open, without
// polling: user B holds GET /api/events open, user A sends a DM, B's stream must receive
// an `event: notification` within a few seconds.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const BASE = process.argv[2] || 'http://127.0.0.1:3000';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const stamp = String(Date.now());
const fails = [];

function check(name, ok, detail = '') {
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(48)} ${detail}`);
  if (!ok) fails.push(name);
}

function cookieOf(res) {
  return (res.headers.get('set-cookie') || '').match(/sm_session=([^;]+)/)?.[1] || null;
}

async function post(path, body, token) {
  const r = await fetch(BASE + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Cookie: `sm_session=${token}` } : {}) },
    body: JSON.stringify(body),
  });
  return { status: r.status, body: await r.json().catch(() => ({})), token: cookieOf(r) };
}

async function main() {
  console.log('== SSE real-time notification ==');
  const a = await post('/api/auth/register', { email: `sse-a.${stamp}@example.com`, password: 'Strong1234', name: 'SSE A' });
  const b = await post('/api/auth/register', { email: `sse-b.${stamp}@example.com`, password: 'Strong1234', name: 'SSE B' });
  const tokenA = a.token;
  const tokenB = b.token;
  const idA = a.body.user?.id;
  const idB = b.body.user?.id;
  check('two accounts registered', Boolean(tokenA && tokenB && idA && idB), `${idA?.slice(0, 8)} / ${idB?.slice(0, 8)}`);

  // B opens the stream.
  const ac = new AbortController();
  const streamRes = await fetch(BASE + '/api/events', {
    headers: { Cookie: `sm_session=${tokenB}` },
    signal: ac.signal,
  });
  check('stream connects', streamRes.status === 200 && (streamRes.headers.get('content-type') || '').includes('text/event-stream'),
    streamRes.headers.get('content-type'));

  const reader = streamRes.body.getReader();
  const decoder = new TextDecoder();
  let received = '';
  const pump = (async () => {
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        received += decoder.decode(value, { stream: true });
        if (received.includes('event: notification')) break;
      }
    } catch { /* aborted */ }
  })();

  // Give the stream a moment to register, then A DMs B.
  await new Promise((r) => setTimeout(r, 400));
  const sent = await post('/api/messages', { to: idB, text: 'live hello from A' }, tokenA);
  check('A sends a DM', sent.status === 200, `HTTP ${sent.status}`);

  const got = await Promise.race([
    pump.then(() => received.includes('event: notification')),
    new Promise((r) => setTimeout(() => r(false), 5000)),
  ]);
  check('B receives event: notification without polling', Boolean(got), got ? 'received' : 'timed out');
  const payload = received.split('\n').find((l) => l.startsWith('data: ') && l.includes('notification'));
  const parsed = payload ? JSON.parse(payload.slice(6)) : null;
  check('the pushed payload carries the DM text', Boolean(parsed?.notification?.text?.includes('live hello')), parsed?.notification?.text?.slice(0, 40));

  // Unread count is waiting even if the tab was closed.
  const notes = await (await fetch(BASE + '/api/notifications', { headers: { Cookie: `sm_session=${tokenB}` } })).json();
  check('unread count is waiting on next load', notes.unread?.notifications >= 1, notes.unread);

  ac.abort();

  // Clean up the two accounts this test created.
  try {
    const usersPath = join(ROOT, 'data', 'users.json');
    const users = JSON.parse(readFileSync(usersPath, 'utf8'));
    const drop = new Set(users.users.filter((u) => u.email.includes(stamp)).map((u) => u.id));
    users.users = users.users.filter((u) => !drop.has(u.id));
    writeFileSync(usersPath, JSON.stringify(users, null, 1));
    const sessPath = join(ROOT, 'data', 'sessions.json');
    const sess = JSON.parse(readFileSync(sessPath, 'utf8'));
    for (const [t, s] of Object.entries(sess.sessions)) if (drop.has(s.userId)) delete sess.sessions[t];
    writeFileSync(sessPath, JSON.stringify(sess, null, 1));
    const socPath = join(ROOT, 'data', 'social.json');
    try {
      const soc = JSON.parse(readFileSync(socPath, 'utf8'));
      soc.dms = (soc.dms || []).filter((m) => !drop.has(m.from) && !drop.has(m.to));
      soc.notifications = (soc.notifications || []).filter((n) => !drop.has(n.userId));
      writeFileSync(socPath, JSON.stringify(soc, null, 1));
    } catch { /* never written */ }
    console.log(`  (cleaned ${drop.size} test accounts)`);
  } catch (e) {
    console.log('  (cleanup skipped:', e.message, ')');
  }

  console.log(fails.length ? `\nFAILURES: ${fails.join(', ')}` : '\nALL SSE CHECKS PASSED');
  process.exit(fails.length ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
