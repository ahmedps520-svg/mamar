// Receives and deletes the clips players share to train Sync.
//
// There are no accounts. A player is a random key that only their device knows.
// The database keeps a fingerprint of that key, so even with the whole database
// nobody can delete or claim someone else's clips.
export const LIMITS = {
  bytes: 12e6,
  details: 60000, // characters
  perPlayer: 60, // clips a day
  perDay: 4000, // clips of all players together
  days: 730, // how long a clip is kept
};
// Clips are only accepted for a question we know the exact words of.
export const CONSENTS = ["2026-12-31"];
const TYPES = { "video/mp4": "mp4", "video/webm": "webm" };
const DAY = 86400000;

const answer = (status, body) =>
  new Response(body ? JSON.stringify(body) : null, {
    status,
    headers: body ? { "Content-Type": "application/json" } : {},
  });
async function fingerprint(key) {
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode("sync:" + key),
  );
  return [...new Uint8Array(hash)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
function check(body) {
  if (!body || typeof body !== "object") return "Not a clip";
  if (!CONSENTS.includes(body.consent)) return "Consent is missing or outdated";
  if (body.adult !== true) return "Only adults can share clips";
  const agreed = Date.parse(body.agreed);
  if (!(agreed <= Date.now() + DAY)) return "Consent has no date";
  if (!Object.hasOwn(TYPES, body.type)) return "Not a supported video";
  if (!Number.isInteger(body.size) || body.size < 1 || body.size > LIMITS.bytes)
    return "The clip is too large";
  if (!body.details || typeof body.details !== "object") return "No details";
  if (JSON.stringify(body.details).length > LIMITS.details)
    return "Too many details";
  return null;
}

// `store` does the reading and writing, see index.ts.
export function createHandler({ store, cleanupKey, origins }) {
  async function route(request) {
    const path = new URL(request.url).pathname.replace(/^.*?\/sync(?=\/)/, "");
    const [, section, id, action, extra] = path.split("/");
    const { method } = request;
    if (method === "POST" && section === "cleanup" && !id) {
      if (!cleanupKey || request.headers.get("x-cleanup-key") !== cleanupKey)
        return answer(401, { error: "Not allowed" });
      return answer(200, await cleanup());
    }
    if (section !== "clips" || extra !== undefined)
      return answer(404, { error: "Not found" });
    const key = /^Bearer ([0-9a-f]{64})$/.exec(
      request.headers.get("authorization") || "",
    )?.[1];
    if (!key) return answer(401, { error: "No key" });
    const player = await fingerprint(key);
    if (id && !/^[0-9a-f-]{36}$/.test(id))
      return answer(404, { error: "Not found" });

    if (method === "POST" && !id) {
      const text = await request.text();
      if (text.length > LIMITS.details + 1000)
        return answer(413, { error: "Too many details" });
      let body = null;
      try {
        body = JSON.parse(text);
      } catch {}
      const problem = check(body);
      if (problem) return answer(400, { error: problem });
      const since = new Date(Date.now() - DAY).toISOString();
      const [own, all] = await Promise.all([
        store.count(since, player),
        store.count(since),
      ]);
      if (own >= LIMITS.perPlayer || all >= LIMITS.perDay)
        return answer(429, { error: "Enough clips for today" });
      const clip = {
        id: crypto.randomUUID(),
        player,
        consent: body.consent,
        agreed_at: new Date(body.agreed).toISOString(),
        type: body.type,
        size: body.size,
        details: body.details,
        status: "waiting",
      };
      clip.path = `${player.slice(0, 2)}/${clip.id}.${TYPES[body.type]}`;
      await store.insert(clip);
      return answer(201, { id: clip.id, upload: await store.sign(clip.path) });
    }
    if (method === "POST" && action === "done") {
      const clip = await store.find(id, player);
      if (!clip) return answer(404, { error: "Not found" });
      const size = await store.size(clip.path);
      if (!size) return answer(409, { error: "The video has not arrived" });
      if (size > LIMITS.bytes) {
        await erase([clip]);
        return answer(413, { error: "The clip is too large" });
      }
      await store.finish(id, size);
      return answer(204);
    }
    if (method === "DELETE" && !action) {
      const clips = id
        ? [await store.find(id, player)].filter(Boolean)
        : await store.list(player);
      await erase(clips);
      return answer(204);
    }
    return answer(405, { error: "Not allowed" });
  }
  // The video goes first. If that fails, the entry stays and the player is
  // told, so nothing is left behind unnoticed.
  async function erase(clips) {
    if (!clips.length) return;
    await store.removeFiles(clips.map((c) => c.path));
    await store.removeRows(clips.map((c) => c.id));
  }
  // Runs once a day.
  async function cleanup() {
    const before = (days) => new Date(Date.now() - days * DAY).toISOString();
    const old = await store.older(before(LIMITS.days));
    const unfinished = await store.older(before(1), "waiting");
    await erase([...old, ...unfinished]);
    // A video that arrived after its entry was deleted.
    const orphans = await store.orphans(before(1));
    if (orphans.length) await store.removeFiles(orphans);
    return {
      expired: old.length,
      unfinished: unfinished.length,
      orphans: orphans.length,
    };
  }
  return async (request) => {
    const origin = request.headers.get("origin");
    const allowed = origins.includes(origin) ? origin : origins[0];
    let response;
    if (request.method === "OPTIONS") response = answer(204);
    else
      try {
        response = await route(request);
      } catch (error) {
        console.error(error);
        response = answer(500, { error: "Something went wrong" });
      }
    response.headers.set("Access-Control-Allow-Origin", allowed);
    response.headers.set("Vary", "Origin");
    response.headers.set(
      "Access-Control-Allow-Headers",
      "authorization, content-type",
    );
    response.headers.set(
      "Access-Control-Allow-Methods",
      "POST, DELETE, OPTIONS",
    );
    return response;
  };
}
