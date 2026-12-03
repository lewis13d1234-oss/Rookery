// SMTP sender: talks to a mock SMTP server (no network), checks auth, recipients, encoding, header-injection protection and failures.
import net from 'node:net';
import { sendSmtp, smtpConfigured, buildMessage } from '../server/mail.js';
let bad = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
function mock({ failAuth = false, failRcpt = false } = {}) {
  const got = { auth: null, from: null, to: null, data: '' };
  const srv = net.createServer((s) => {
    let buf = '', inData = false; s.write('220 mock ESMTP\r\n');
    s.on('data', (d) => {
      buf += d.toString();
      while (inData ? buf.includes('\r\n.\r\n') : buf.includes('\r\n')) {
        if (inData) { got.data = buf.slice(0, buf.indexOf('\r\n.\r\n')); buf = buf.slice(buf.indexOf('\r\n.\r\n') + 5); inData = false; s.write('250 queued\r\n'); continue; }
        const line = buf.slice(0, buf.indexOf('\r\n')); buf = buf.slice(buf.indexOf('\r\n') + 2);
        if (/^EHLO/.test(line)) s.write('250-mock\r\n250-AUTH PLAIN\r\n250 8BITMIME\r\n');
        else if (/^AUTH PLAIN/.test(line)) { got.auth = Buffer.from(line.slice(11), 'base64').toString().split('\0'); s.write(failAuth ? '535 bad credentials\r\n' : '235 ok\r\n'); }
        else if (/^MAIL FROM/.test(line)) { got.from = line; s.write('250 ok\r\n'); }
        else if (/^RCPT TO/.test(line)) { got.to = line; s.write(failRcpt ? '550 no such user\r\n' : '250 ok\r\n'); }
        else if (line === 'DATA') { inData = true; s.write('354 go\r\n'); }
        else if (line === 'QUIT') s.end('221 bye\r\n');
      }
    });
  });
  return new Promise((r) => srv.listen(0, '127.0.0.1', () => r({ srv, got, port: srv.address().port })));
}
const env = (port, extra = {}) => ({ ROOKERY_SMTP_USER: 'support@example.com', ROOKERY_SMTP_PASS: 'app pass word', ROOKERY_SMTP_HOST: '127.0.0.1', ROOKERY_SMTP_PORT: String(port), ROOKERY_SMTP_SECURE: '0', ...extra });

let m = await mock();
await sendSmtp('player@example.com', 'Reset your Rookery password', 'Use this link:\nhttps://x/#/reset/abc\n.dotline\nÜber', env(m.port));
ok(m.got.auth?.[1] === 'support@example.com' && m.got.auth?.[2] === 'apppassword', 'authenticates with the app password');
ok(/<support@example.com>/.test(m.got.from) && /<player@example.com>/.test(m.got.to), 'correct sender and recipient');
const body = Buffer.from(m.got.data.split('\r\n\r\n')[1].replace(/\r\n/g, ''), 'base64').toString();
ok(body.includes('https://x/#/reset/abc') && body.includes('Über') && body.includes('\n.dotline'), 'body (link, unicode, leading dots) survives the trip');
ok(/Subject: =\?UTF-8\?B\?/.test(m.got.data) && /From: "Rookery" <support@example.com>/.test(m.got.data), 'subject is encoded and the sender is named Rookery');
m.srv.close();

m = await mock({ failAuth: true }); let err = null; await sendSmtp('p@example.com', 's', 't', env(m.port)).catch((e) => { err = e; });
ok(err && /535/.test(err.message) && !/apppassword|app pass word/.test(err.message), 'a rejected login fails with a clear error that does not leak the password'); m.srv.close();
m = await mock({ failRcpt: true }); err = null; await sendSmtp('p@example.com', 's', 't', env(m.port)).catch((e) => { err = e; });
ok(err && /550/.test(err.message), 'a rejected recipient fails clearly'); m.srv.close();

m = await mock(); err = null; await sendSmtp('victim@example.com\r\nBcc: attacker@example.com', 's', 't', env(m.port)).catch((e) => { err = e; });
ok(err || !/attacker/.test(m.got.to || '') , 'header injection in the recipient is neutralised'); m.srv.close();
m = await mock(); await sendSmtp('p@example.com', 'Hi\r\nBcc: attacker@example.com', 't', env(m.port));
ok(!/\r\nBcc:/i.test(m.got.data), 'header injection in the subject is neutralised'); m.srv.close();
err = null; await sendSmtp('not-an-address', 's', 't', env(1)).catch((e) => { err = e; }); ok(err && /bad address/.test(err.message), 'invalid addresses are refused before connecting');
ok(!smtpConfigured() && (process.env.ROOKERY_SMTP_USER = 'a', process.env.ROOKERY_SMTP_PASS = 'b', smtpConfigured()), 'smtpConfigured needs both user and password');
{ const { sendBrevo } = await import('../server/mail.js'); const calls = [];
  const fake = (ok) => async (url, o) => { calls.push({ url, o }); return { ok, status: ok ? 201 : 401, json: async () => ({ message: 'Key not found' }) }; };
  await sendBrevo('a@b.co', 'Hi', 'text', { ROOKERY_BREVO_KEY: ' k ', ROOKERY_SMTP_FROM: 'me@x.co' }, fake(true));
  ok(calls[0].url.includes('api.brevo.com') && calls[0].o.headers['api-key'] === 'k' && JSON.parse(calls[0].o.body).to[0].email === 'a@b.co', 'brevo request is built correctly');
  let err = ''; try { await sendBrevo('a@b.co', 'Hi', 'text', { ROOKERY_BREVO_KEY: 'k', ROOKERY_SMTP_FROM: 'me@x.co' }, fake(false)); } catch (e) { err = e.message; }
  ok(/401.*Key not found/.test(err) && !err.includes('k,'), 'brevo failure gives a readable error'); }
{ const { sendScript } = await import('../server/mail.js'); const calls = [];
  const fake = (body, status = 200) => async (u, o) => { calls.push({ u, o }); return { ok: status < 400, status, json: async () => { if (body === null) throw new Error('html'); return body; } }; };
  const env = { ROOKERY_GMAIL_SCRIPT_URL: 'https://script.google.com/macros/s/AK/exec', ROOKERY_GMAIL_SCRIPT_SECRET: ' s3 ' };
  await sendScript('a@b.co', 'Hi\r\nBcc: x@y.co', 'text', env, fake({ ok: true }));
  const sent = JSON.parse(calls[0].o.body); ok(sent.secret === 's3' && sent.to === 'a@b.co' && !/\n/.test(sent.subject), 'script relay request is built correctly');
  const fails = async (e, f) => { try { await sendScript('a@b.co', 's', 't', e, f); return ''; } catch (x) { return x.message; } };
  ok(/bad secret/.test(await fails(env, fake({ error: 'bad secret' }))), 'script relay reports a wrong secret');
  ok(/Anyone/.test(await fails(env, fake(null))), 'script relay explains a non-script reply');
  ok(/script\.google\.com/.test(await fails({ ...env, ROOKERY_GMAIL_SCRIPT_URL: 'https://evil.example/x' }, fake({ ok: true }))), 'script relay refuses other hosts'); }
process.exit(bad ? 1 : 0);
