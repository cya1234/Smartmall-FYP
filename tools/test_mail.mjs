// tools/test_mail.mjs
// End-to-end check for the password-reset email path.
//
// Requires a configured .mail.json (see .mail.json.example). It sends one test message
// and one reset code to a Gmail +alias of the configured address, then completes the
// reset with the code the server generated and removes the alias account.
//
// If .mail.json is not configured the script reports a skip and exits 0 — the reset flow
// still works on screen in that mode (covered by tools/test_social_e2e.py).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const BASE = process.argv[2] || 'http://127.0.0.1:3000';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const stamp = String(Date.now());
let fails = 0;

function check(name, ok, detail = '') {
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(46)} ${detail}`);
  if (!ok) fails += 1;
}

async function post(path, body) {
  const r = await fetch(BASE + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: r.status, body: await r.json().catch(() => ({})), cookie: r.headers.get('set-cookie') || '' };
}

function mailConfig() {
  try {
    const p = join(ROOT, '.mail.json');
    if (!existsSync(p)) return null;
    const c = JSON.parse(readFileSync(p, 'utf8'));
    return c.host && c.user && c.pass && c.from ? c : null;
  } catch { return null; }
}

async function main() {
  const cfg = mailConfig();
  if (!cfg) {
    console.log('== mail ==  SKIPPED: .mail.json is not configured (reset code is shown on screen instead)');
    process.exit(0);
  }

  console.log('== mail configured ==');
  console.log(`  ${cfg.host}:${cfg.port} from ${cfg.from}`);

  const { sendMail, isConfigured, mailStatus } = await import('../lib/mailer.js');
  check('mailer reports configured', isConfigured(), JSON.stringify(mailStatus()));

  console.log('\n== 1. direct send ==');
  const direct = await sendMail({
    to: cfg.from,
    subject: 'SmartMall 測試郵件 / Test email',
    text: '這是一封測試郵件：SmartMall 的密碼重設功能已經接上 SMTP。\n\nThis is a test email: SmartMall password reset is wired to SMTP.',
  });
  check('SMTP accepts and sends a message', direct.ok, direct.ok ? 'delivered to inbox' : direct.error);

  console.log('\n== 2. forgot-password flow ==');
  // A Gmail +alias lands in the same inbox, so this does not touch the real account.
  const local = cfg.from.split('@')[0];
  const domain = cfg.from.split('@')[1] || 'gmail.com';
  const alias = `${local}+smt${stamp.slice(-5)}@${domain}`;
  const pass1 = 'MailTest1234';
  const pass2 = 'MailTest5678';

  const reg = await post('/api/auth/register', { email: alias, password: pass1, name: 'Mail Test' });
  check('alias account registered', reg.status === 200 && Boolean(reg.body.user), alias);

  const forgot = await post('/api/auth/forgot', { email: alias });
  check('forgot responds', forgot.status === 200 && forgot.body.ok === true,
    JSON.stringify({ sent: forgot.body.sent, note: forgot.body.note }));
  check('code is emailed, not returned to the browser', forgot.body.sent === true && !forgot.body.code,
    forgot.body.sent ? 'sent=true, no code in response' : `note=${forgot.body.note}`);

  let code = null;
  try {
    const resets = JSON.parse(readFileSync(join(ROOT, 'data', 'password-resets.json'), 'utf8'));
    code = resets.resets?.[alias]?.code || null;
  } catch { /* read failed */ }
  check('reset code was stored for the address', Boolean(code), code ? `${String(code).length} digits` : 'missing');

  if (code) {
    const reset = await post('/api/auth/reset', { email: alias, code, password: pass2 });
    check('reset with the emailed code succeeds', reset.status === 200 && reset.body.ok === true, `HTTP ${reset.status}`);
    const login1 = await post('/api/auth/login', { email: alias, password: pass1 });
    check('old password is refused after reset', login1.status === 401, `HTTP ${login1.status}`);
    const login2 = await post('/api/auth/login', { email: alias, password: pass2 });
    check('new password signs in', login2.status === 200, `HTTP ${login2.status}`);
  }

  console.log(`\n  two emails were sent to ${alias} (same inbox as ${cfg.from})`);

  // cleanup the alias account
  try {
    const up = join(ROOT, 'data', 'users.json');
    const users = JSON.parse(readFileSync(up, 'utf8'));
    const drop = new Set(users.users.filter((u) => u.email === alias).map((u) => u.id));
    users.users = users.users.filter((u) => !drop.has(u.id));
    writeFileSync(up, JSON.stringify(users, null, 1));
    const sp = join(ROOT, 'data', 'sessions.json');
    if (existsSync(sp)) {
      const sess = JSON.parse(readFileSync(sp, 'utf8'));
      for (const [t, s] of Object.entries(sess.sessions)) if (drop.has(s.userId)) delete sess.sessions[t];
      writeFileSync(sp, JSON.stringify(sess, null, 1));
    }
    const rp = join(ROOT, 'data', 'password-resets.json');
    if (existsSync(rp)) {
      const resets = JSON.parse(readFileSync(rp, 'utf8'));
      delete resets.resets?.[alias];
      writeFileSync(rp, JSON.stringify(resets, null, 1));
    }
    console.log(`  (cleaned ${drop.size} test account)`);
  } catch (e) {
    console.log('  (cleanup skipped:', e.message, ')');
  }

  console.log(fails ? `\nFAILURES: ${fails}` : '\nALL MAIL CHECKS PASSED');
  process.exit(fails ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
