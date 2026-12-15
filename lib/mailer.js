// lib/mailer.js
// Minimal SMTP client for password-reset codes, with no npm dependencies.
//
// The project stays dependency-free on purpose, so this speaks just enough SMTP for one
// job: deliver a short text message through an SMTP account the operator configures in
// `.mail.json` (gitignored). If the file is absent or incomplete, the caller falls back
// to showing the code in the UI so the flow can still be demonstrated.
//
// Supported: implicit TLS (port 465) and STARTTLS (usually 587). AUTH LOGIN only, which
// is what Gmail app passwords and most transactional providers accept.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import net from 'node:net';
import tls from 'node:tls';
import { randomUUID } from 'node:crypto';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const CONFIG_PATH = process.env.MAIL_CONFIG || join(ROOT, '.mail.json');

function readConfig() {
    try {
        if (!existsSync(CONFIG_PATH)) return null;
        const c = JSON.parse(readFileSync(CONFIG_PATH, 'utf8'));
        if (!c.host || !c.user || !c.pass || !c.from) return null;
        return {
            host: c.host,
            port: Number(c.port) || 465,
            secure: c.secure !== false,
            user: c.user,
            pass: c.pass,
            from: c.from,
            name: c.name || 'SmartMall',
        };
    } catch {
        return null;
    }
}

export function isConfigured() {
    return Boolean(readConfig());
}

/** Turn a config into a human description for the setup checklist (never the password). */
export function mailStatus() {
    const c = readConfig();
    if (!c) return { configured: false, hint: 'fill .mail.json to send reset emails' };
    return { configured: true, host: c.host, port: c.port, from: c.from };
}

const b64 = (s) => Buffer.from(String(s), 'utf8').toString('base64');

/**
 * One SMTP command round trip: write a line, read reply lines until the code is final.
 *
 * The error/close handlers are attached ONCE per socket, not once per command: adding a
 * pair for every reply accumulates listeners and trips Node's leak warning on a normal
 * session (a reset flow is a dozen commands).
 */
function session(socket) {
    let buffer = '';
    let lines = [];
    let pending = null;            // { resolve, reject } for the reply being awaited

    const settle = (fn, value) => {
        const p = pending;
        pending = null;
        if (p) fn === 'reject' ? p.reject(value) : p.resolve(value);
    };

    const onData = (chunk) => {
        buffer += chunk.toString('utf8');
        let idx;
        while ((idx = buffer.indexOf('\r\n')) >= 0) {
            const line = buffer.slice(0, idx);
            buffer = buffer.slice(idx + 2);
            lines.push(line);
            // "250-..." continues, "250 ..." is final
            if (line.length >= 4 && line[3] === ' ') {
                const code = Number(line.slice(0, 3));
                const text = lines.splice(0).join('\n');
                settle('resolve', { code, text });
            }
        }
    };
    const onError = (err) => settle('reject', err instanceof Error ? err : new Error(String(err)));
    const onClose = () => settle('reject', new Error('smtp connection closed'));

    socket.on('data', onData);
    socket.on('error', onError);
    socket.on('close', onClose);

    return {
        read() {
            return new Promise((resolve, reject) => {
                pending = { resolve, reject };
            });
        },
        async cmd(line, expect = [250]) {
            socket.write(line + '\r\n');
            const r = await this.read();
            if (!expect.includes(r.code)) throw new Error(`smtp ${r.code}: ${r.text.split('\n')[0]}`);
            return r;
        },
        raw(text) {
            socket.write(text);
        },
        /** Stop listening, so a socket being wrapped by STARTTLS is not read twice. */
        detach() {
            socket.off('data', onData);
            socket.off('error', onError);
            socket.off('close', onClose);
        },
    };
}

function connect(config) {
    return new Promise((resolve, reject) => {
        let sock;
        if (config.secure) {
            sock = tls.connect({ host: config.host, port: config.port, servername: config.host }, () => resolve(sock));
        } else {
            sock = net.connect({ host: config.host, port: config.port }, () => resolve(sock));
        }
        sock.setTimeout(20000);
        sock.once('error', reject);
        sock.once('timeout', () => { sock.destroy(); reject(new Error('smtp timeout')); });
    });
}

/**
 * Send a plain-text email. Never throws: returns {ok, error} so a failed notification
 * cannot break the request that triggered it.
 */
export async function sendMail({ to, subject, text } = {}) {
    const cfg = readConfig();
    if (!cfg) return { ok: false, error: 'mail_not_configured' };

    let sock = null;
    try {
        sock = await connect(cfg);
        let s = session(sock);
        await s.read();                               // greeting
        await s.cmd(`EHLO smartmall.local`);

        if (!cfg.secure) {
            await s.cmd('STARTTLS', [220]);
            s.detach();
            sock = tls.connect({ socket: sock, servername: cfg.host }, () => {});
            sock.setTimeout(20000);
            await new Promise((res, rej) => { sock.once('secureConnect', res); sock.once('error', rej); });
            s = session(sock);
            await s.cmd(`EHLO smartmall.local`);
        }

        await s.cmd('AUTH LOGIN', [334]);
        await s.cmd(b64(cfg.user), [334]);
        await s.cmd(b64(cfg.pass), [235]);

        await s.cmd(`MAIL FROM:<${cfg.from}>`);
        await s.cmd(`RCPT TO:<${to}>`, [250, 251]);
        await s.cmd('DATA', [354]);

        const body = [
            `From: ${cfg.name} <${cfg.from}>`,
            `To: <${to}>`,
            `Subject: =?UTF-8?B?${b64(subject || 'SmartMall')}?=`,
            // Date and Message-ID are what a receiving server expects on a well-formed
            // message; without them Gmail is more likely to route it to spam.
            `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
            `Message-ID: <${randomUUID()}@${cfg.from.split('@')[1] || 'smartmall.local'}>`,
            'MIME-Version: 1.0',
            'Content-Type: text/plain; charset=UTF-8',
            'Content-Transfer-Encoding: base64',
            '',
            b64(text || '').replace(/(.{76})/g, '$1\r\n'),
            '.',
        ].join('\r\n');
        s.raw(body + '\r\n');
        const done = await s.read();
        if (done.code !== 250) throw new Error(`smtp ${done.code}: ${done.text.split('\n')[0]}`);

        await s.cmd('QUIT', [221]).catch(() => {});
        return { ok: true };
    } catch (err) {
        return { ok: false, error: String(err.message || err).slice(0, 200) };
    } finally {
        try { sock?.destroy(); } catch { /* ignore */ }
    }
}

export { CONFIG_PATH };
