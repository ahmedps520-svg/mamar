// Mamar API · the engine behind both website assistants: /chat (chat.js) and Uslub's /shatha (shatha.js). Each of
// those keeps its own knowledge, daily caps and allowed sites; everything about talking to Claude lives here.
//   · Claude Haiku 5.5, low effort, thinking off, answers capped
//   · only the last few turns are sent, and long messages are refused
const MODEL = 'claude-haiku-5-5';
const MAX_TURNS = 10, MAX_TURN_CHARS = 1500;

export const fail = (error, status) => Response.json({ error }, { status, headers: { 'cache-control': 'no-store' } });

/** The visitor's messages, trimmed and in the shape the API wants, or null when they make no sense. */
export function clean(raw, maxUserChars) {
  if (!Array.isArray(raw)) return null;
  const msgs = raw.slice(-MAX_TURNS).map((m) => ({
    role: m?.role === 'assistant' ? 'assistant' : 'user',
    content: String(m?.content ?? '').trim().slice(0, MAX_TURN_CHARS),
  })).filter((m) => m.content);
  while (msgs.length && msgs[0].role !== 'user') msgs.shift();           // the API wants a user turn first
  const last = msgs[msgs.length - 1];
  if (!last || last.role !== 'user' || last.content.length > maxUserChars) return null;
  const out = [];                                                        // merge same-role neighbours
  for (const m of msgs) { const p = out[out.length - 1]; if (p && p.role === m.role) p.content += '\n' + m.content; else out.push({ ...m }); }
  return out;
}

let client = null, clientKey = '';

/**
 * Answer one message, streamed as plain text.
 *   { name (for the log), apiKey, raw (messages), maxUserChars, maxTokens, take() → under the daily caps?,
 *     system() → system blocks, refusal (said if Claude declines) }
 */
export async function answer({ name, apiKey, raw, maxUserChars, maxTokens, take, system, refusal }) {
  if (!apiKey) return fail('UNAVAILABLE', 503);
  const messages = clean(raw, maxUserChars);
  if (!messages) return fail('BAD_INPUT', 400);
  try {
    if (!take()) return fail('LIMIT', 429);
  } catch (e) {
    console.error('usage', String(e?.message || e));
    return fail('UNAVAILABLE', 503);
  }

  // Loaded on first use, so the dev server and the tests never need the package.
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  if (!client || clientKey !== apiKey) {                 // a replaced key takes effect at once
    clientKey = apiKey;
    client = new Anthropic({ apiKey, timeout: 30_000, maxRetries: 1 });
  }
  const stream = client.messages.stream({
    model: MODEL,
    max_tokens: maxTokens,                               // a short answer, deliberately capped
    thinking: { type: 'disabled' },                      // FAQ-style answers don't need it; faster and cheaper
    output_config: { effort: 'low' },
    system: system(),
    messages,
  });

  // Wait for the first piece of text (or an error) before answering, so a failed call becomes a clean 503.
  const enc = new TextEncoder();
  const it = stream[Symbol.asyncIterator]();
  const isText = (v) => v.type === 'content_block_delta' && v.delta.type === 'text_delta';
  let first = '';
  try {
    for (;;) {
      const { value, done } = await it.next();
      if (done) break;
      if (isText(value)) { first = value.delta.text; break; }
    }
  } catch (e) {
    console.error('anthropic', e instanceof Anthropic.APIError ? `${e.status} ${e.message}` : String(e));
    return fail('UNAVAILABLE', 503);
  }

  const out = new ReadableStream({
    async start(ctrl) {
      if (first) ctrl.enqueue(enc.encode(first));
      try {
        for (;;) {
          const { value, done } = await it.next();
          if (done) break;
          if (isText(value)) ctrl.enqueue(enc.encode(value.delta.text));
        }
        const msg = await stream.finalMessage();
        if (msg.stop_reason === 'max_tokens') ctrl.enqueue(enc.encode('…'));
        if (msg.stop_reason === 'refusal' && !first) ctrl.enqueue(enc.encode(refusal));
        const u = msg.usage;
        console.log(`${name} in=${u.input_tokens} cached=${u.cache_read_input_tokens ?? 0} wrote=${u.cache_creation_input_tokens ?? 0} out=${u.output_tokens}`);
      } catch (e) {
        console.error('stream', String(e));
        ctrl.enqueue(enc.encode('\n\n…'));
      }
      ctrl.close();
    },
    cancel() { stream.abort(); },                        // the visitor left: stop paying for the answer
  });
  return new Response(out, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
}
