// Mamar API · send one email over SMTP (Gmail, with an app password): sign-in links and Ahmed's notifications.
// The caller passes `open(host, port)`, which returns a TLS socket as { readable, writable, close() }:
// cloudflare:sockets' connect() on Workers (worker.js), a plain socket in the tests. Bodies go out as base64,
// so no line ever starts with "." and nothing needs escaping.
const enc = new TextEncoder();

function b64(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}
const wrap76 = (s) => s.replace(/.{1,76}/g, '$&\r\n');

/** A header value as RFC 2047 encoded-words, split so no word exceeds the line limit. */
function word(text) {
  const s = String(text ?? '');
  if (/^[\x20-\x7e]*$/.test(s) && s.length <= 70) return s;
  const parts = [];
  let cur = [];
  for (const ch of s) {
    const b = enc.encode(ch);
    if (cur.length + b.length > 45) { parts.push(cur); cur = []; }
    cur.push(...b);
  }
  if (cur.length) parts.push(cur);
  return parts.map((p) => `=?UTF-8?B?${b64(p)}?=`).join('\r\n ');
}

const addr = (a) => String(a).replace(/[\r\n<>]/g, '');

/** The whole message (headers + multipart text/html body). */
export function message({ from, fromName, to, subject, text, html, domain = 'mamar.site' }) {
  const boundary = `mamar-${crypto.randomUUID()}`;
  const part = (type, body) => `--${boundary}\r\nContent-Type: ${type}; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${wrap76(b64(enc.encode(body)))}`;
  return [
    `From: ${fromName ? `${word(fromName)} ` : ''}<${addr(from)}>`,
    `To: <${addr(to)}>`,
    `Subject: ${word(subject)}`,
    `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: <${crypto.randomUUID()}@${domain}>`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    part('text/plain', text || ''),
    part('text/html', html || ''),
    `--${boundary}--`,
    '',
  ].join('\r\n');
}

/**
 * Send one email. opts = { open, host, port, user, pass, from?, fromName?, to, subject, text, html, timeoutMs? }
 * Resolves { ok: true } or { ok: false, error } (never throws).
 */
export async function sendMail(opts) {
  const { open, host = 'smtp.gmail.com', port = 465, user, pass, to, timeoutMs = 20000 } = opts;
  if (!user || !pass) return { ok: false, error: 'email is not set up (GMAIL_USER / GMAIL_APP_PASSWORD)' };
  if (!to) return { ok: false, error: 'no recipient' };
  let sock = null;
  let timer;
  const deadline = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('SMTP timed out')), timeoutMs); });
  const talk = async () => {
    sock = await open(host, port);
    const reader = sock.readable.getReader();
    const writer = sock.writable.getWriter();
    const dec = new TextDecoder();
    let buf = '';
    // One reply: lines "250-…" continue, "250 …" ends it.
    const reply = async () => {
      const lines = [];
      for (;;) {
        const i = buf.indexOf('\r\n');
        if (i >= 0) {
          const line = buf.slice(0, i);
          buf = buf.slice(i + 2);
          lines.push(line);
          if (/^\d{3}(?: |$)/.test(line)) return { code: Number(line.slice(0, 3)), text: lines.join('\n') };
          continue;
        }
        const { value, done } = await reader.read();
        if (done) throw new Error(`SMTP connection closed${lines.length ? `: ${lines.join(' ')}` : ''}`);
        buf += dec.decode(value, { stream: true });
      }
    };
    const expect = async (want, what) => {
      const r = await reply();
      if (r.code !== want) throw new Error(`${what}: ${r.text.slice(0, 200)}`);
      return r;
    };
    const say = (line) => writer.write(enc.encode(`${line}\r\n`));

    await expect(220, 'greeting');
    await say(`EHLO ${opts.domain || 'mamar.site'}`);
    await expect(250, 'EHLO');
    await say(`AUTH PLAIN ${b64(enc.encode(`\0${user}\0${pass}`))}`);
    await expect(235, 'sign-in refused (check GMAIL_USER and GMAIL_APP_PASSWORD)');
    await say(`MAIL FROM:<${addr(user)}>`);
    await expect(250, 'MAIL FROM');
    await say(`RCPT TO:<${addr(to)}>`);
    await expect(250, 'RCPT TO');
    await say('DATA');
    await expect(354, 'DATA');
    await writer.write(enc.encode(`${message({ ...opts, from: opts.from || user })}\r\n.\r\n`));
    await expect(250, 'message refused');
    await say('QUIT');
    await reply().catch(() => {});
  };
  try {
    await Promise.race([talk(), deadline]);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e?.message || e) };
  } finally {
    clearTimeout(timer);
    try { await sock?.close(); } catch { /* already closed */ }
  }
}
