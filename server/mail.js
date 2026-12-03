// Sends email over SMTP with no dependencies (node:tls). Built for Gmail with an app password, works with any SMTP server.
// Env: ROOKERY_SMTP_USER, ROOKERY_SMTP_PASS (required), ROOKERY_SMTP_HOST (smtp.gmail.com), ROOKERY_SMTP_PORT (465),
//      ROOKERY_SMTP_FROM (defaults to the user), ROOKERY_SMTP_NAME ("Rookery"), ROOKERY_SMTP_SECURE ("0" = no TLS, for local tests only).
import tls from 'node:tls';
import net from 'node:net';
import crypto from 'node:crypto';

export const smtpConfigured = () => !!(process.env.ROOKERY_SMTP_USER && process.env.ROOKERY_SMTP_PASS);
const clean = (s) => String(s ?? '').replace(/[\r\n]+/g, ' ').trim();           // no header injection
const isAddr = (s) => /^[^\s@<>"]{1,64}@[^\s@<>"]{1,255}$/.test(s);
const b64 = (s) => Buffer.from(s, 'utf8').toString('base64');
const wrap = (s) => s.replace(/(.{76})/g, '$1\r\n');

export function buildMessage({ from, name, to, subject, text }) {
  const body = String(text).replace(/\r?\n/g, '\r\n'); // base64 body: no line can start with a dot, so no dot-stuffing is needed
  return [
    `From: ${name ? `"${clean(name).replace(/"/g, '')}" ` : ''}<${from}>`, `To: <${to}>`, `Subject: =?UTF-8?B?${b64(clean(subject))}?=`, `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${crypto.randomBytes(12).toString('hex')}@${from.split('@')[1] || 'rookery'}>`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', wrap(b64(body)), '',
  ].join('\r\n');
}

/** Resolves when the server accepted the message; rejects with a readable error otherwise. */
export function sendSmtp(to, subject, text, env = process.env) {
  const user = String(env.ROOKERY_SMTP_USER || '').trim(), pass = String(env.ROOKERY_SMTP_PASS || '').replace(/\s+/g, ''), // Google shows app passwords in groups of four; spaces are not part of them
     host = env.ROOKERY_SMTP_HOST || 'smtp.gmail.com', port = +env.ROOKERY_SMTP_PORT || 465;
  const from = clean(env.ROOKERY_SMTP_FROM || user), secure = env.ROOKERY_SMTP_SECURE !== '0';
  to = clean(to); if (!isAddr(to) || !isAddr(from)) return Promise.reject(new Error('bad address'));
  const msg = buildMessage({ from, name: env.ROOKERY_SMTP_NAME || 'Rookery', to, subject, text });
  return new Promise((resolve, reject) => {
    const sock = secure ? tls.connect({ host, port, servername: host }) : net.connect({ host, port });
    let buf = '', step = 0, done = false; sock.setTimeout(20000);
    const finish = (err) => { if (done) return; done = true; try { sock.destroy(); } catch { /* closed */ } err ? reject(err) : resolve(); };
    const send = (l) => sock.write(l + '\r\n');
    // each step: [what to send once the previous reply arrives, the reply code we expect]
    const plan = [
      () => send('EHLO rookery'), () => send('AUTH PLAIN ' + b64(`\0${user}\0${pass}`)), () => send(`MAIL FROM:<${from}>`), () => send(`RCPT TO:<${to}>`), () => send('DATA'),
      () => { sock.write(msg + '\r\n.\r\n'); }, () => send('QUIT'),
    ];
    const expect = [220, 250, 235, 250, 250, 354, 250];
    sock.on('data', (d) => {
      buf += d.toString('utf8'); let m;
      while ((m = /^(\d{3})([ -])[^\r\n]*\r\n/.exec(buf))) { // handle multi-line replies: act on the last line only
        const [line, code, more] = m; buf = buf.slice(line.length); if (more === '-') continue;
        if (+code !== expect[step]) return finish(new Error(`SMTP ${code} at step ${step + 1}` + (step === 2 ? ' (login refused: check the email address and that the password is a Gmail app password)' : '')));
        if (step === plan.length - 1) { send('QUIT'); sock.end(); return finish(); } plan[step++]();
      }
    });
    sock.on('timeout', () => finish(new Error('SMTP timeout'))); sock.on('error', (e) => finish(new Error('SMTP ' + (e.code || e.message))));
    sock.on('close', () => finish(step >= plan.length - 1 ? null : new Error('SMTP closed early')));
  });
}

export const brevoConfigured = () => !!process.env.ROOKERY_BREVO_KEY;
/** Sends through Brevo's web API (plain HTTPS), for hosts such as Render's free plan that block SMTP ports. */
export async function sendBrevo(to, subject, text, env = process.env, fetchFn = fetch) {
  const from = clean(env.ROOKERY_SMTP_FROM || env.ROOKERY_SMTP_USER || env.ROOKERY_BREVO_FROM || ''); to = clean(to);
  if (!isAddr(to) || !isAddr(from)) throw new Error('bad address (set ROOKERY_SMTP_FROM to the sender you verified in Brevo)');
  const r = await fetchFn('https://api.brevo.com/v3/smtp/email', { method: 'POST', headers: { 'api-key': String(env.ROOKERY_BREVO_KEY).trim(), 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ sender: { name: env.ROOKERY_SMTP_NAME || 'Rookery', email: from }, to: [{ email: to }], subject: String(subject).replace(/[\r\n]+/g, ' '), textContent: text }), signal: AbortSignal.timeout(20000) });
  if (!r.ok) { let m = ''; try { m = (await r.json()).message || ''; } catch { /* no body */ } throw new Error(`Brevo ${r.status}${m ? ': ' + m.slice(0, 160) : ''}`); }
}

export const scriptConfigured = () => !!(process.env.ROOKERY_GMAIL_SCRIPT_URL && process.env.ROOKERY_GMAIL_SCRIPT_SECRET);
/** Sends through a Google Apps Script web app that mails from the owner's own Gmail (docs/gmail-script.gs). Plain HTTPS, so it works where SMTP is blocked. */
export async function sendScript(to, subject, text, env = process.env, fetchFn = fetch) {
  to = clean(to); if (!isAddr(to)) throw new Error('bad address');
  const url = String(env.ROOKERY_GMAIL_SCRIPT_URL).trim(); if (!/^https:\/\/script\.google\.com\//.test(url)) throw new Error('script URL must start with https://script.google.com/');
  const r = await fetchFn(url, { method: 'POST', redirect: 'follow', headers: { 'content-type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ secret: String(env.ROOKERY_GMAIL_SCRIPT_SECRET).trim(), to, subject: String(subject).replace(/[\r\n]+/g, ' '), text }), signal: AbortSignal.timeout(25000) });
  let j = null; try { j = await r.json(); } catch { /* not JSON: usually a Google sign-in page, i.e. the web app is not shared with "Anyone" */ }
  if (!r.ok || !j) throw new Error(`Google script ${r.status}: reply was not from the script (deploy it with access set to "Anyone")`);
  if (!j.ok) throw new Error('Google script: ' + String(j.error || 'failed').slice(0, 160));
}
