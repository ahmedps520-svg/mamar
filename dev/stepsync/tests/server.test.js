import test from "node:test";
import assert from "node:assert/strict";
import {
  createHandler,
  LIMITS,
} from "../server/supabase/functions/sync/handler.js";
import { memoryStore } from "./support/clip-store.js";

const key = "a".repeat(64),
  other = "b".repeat(64);
const good = {
  consent: "2026-12-31",
  agreed: "2026-12-31T10:00:00Z",
  adult: true,
  type: "video/mp4",
  size: 1000,
  details: { song: "coin-rush" },
};
function setup() {
  const store = memoryStore();
  const handle = createHandler({
    store,
    cleanupKey: "secret",
    origins: ["capacitor://localhost"],
  });
  const call = (method, path, body, as = key, headers = {}) =>
    handle(
      new Request("https://x.co/functions/v1/sync" + path, {
        method,
        headers: { ...(as && { Authorization: "Bearer " + as }), ...headers },
        body: body && JSON.stringify(body),
      }),
    );
  const send = async (as) => {
    const { id } = await (await call("POST", "/clips", good, as)).json();
    store.files.set(store.rows.get(id).path, { size: 900, at: Date.now() });
    assert.equal(
      (await call("POST", `/clips/${id}/done`, null, as)).status,
      204,
    );
    return id;
  };
  return { store, call, send };
}

test("a clip needs consent, an adult, a video type and a sensible size", async () => {
  const { store, call } = setup();
  for (const wrong of [
    { consent: undefined },
    { consent: "2020-01-01" },
    { adult: false },
    { adult: "true" },
    { agreed: "never" },
    { type: "text/html" },
    { type: "constructor" },
    { size: LIMITS.bytes + 1 },
    { size: 0 },
    { details: null },
    { details: { long: "x".repeat(LIMITS.details) } },
  ]) {
    const r = await call("POST", "/clips", { ...good, ...wrong });
    assert.ok(
      [400, 413].includes(r.status),
      JSON.stringify(wrong).slice(0, 60),
    );
  }
  assert.equal(store.rows.size, 0);
  const r = await call("POST", "/clips", good);
  assert.equal(r.status, 201);
  const [row] = store.rows.values();
  assert.equal(row.consent, good.consent);
  assert.equal(row.agreed_at, "2026-12-31T10:00:00.000Z");
  assert.ok(!JSON.stringify(row).includes(key), "the key itself is not stored");
});

test("only the owner can finish or delete a clip", async () => {
  const { store, call, send } = setup();
  const id = await send(key);
  assert.equal((await call("POST", "/clips", good, null)).status, 401);
  assert.equal((await call("DELETE", "/clips", null, "short")).status, 401);
  assert.equal(
    (await call("POST", `/clips/${id}/done`, null, other)).status,
    404,
  );
  await call("DELETE", `/clips/${id}`, null, other);
  await call("DELETE", "/clips", null, other);
  assert.equal(store.rows.size, 1);
  assert.equal(store.files.size, 1);
  assert.equal((await call("DELETE", `/clips/${id}`)).status, 204);
  assert.equal(store.rows.size + store.files.size, 0);
});

test("withdrawing deletes every clip of that player and nobody else's", async () => {
  const { store, call, send } = setup();
  for (let i = 0; i < 3; i++) await send(key);
  const kept = await send(other);
  assert.equal((await call("DELETE", "/clips")).status, 204);
  assert.deepEqual([...store.rows.keys()], [kept]);
  assert.equal(store.files.size, 1);
});

test("a failed deletion is reported and can be repeated", async () => {
  const { store, call, send } = setup();
  await send(key);
  const remove = store.removeFiles;
  store.removeFiles = async () => {
    throw new Error("storage is down");
  };
  const log = console.error;
  console.error = () => {};
  assert.equal((await call("DELETE", "/clips")).status, 500);
  console.error = log;
  assert.equal(store.rows.size, 1);
  store.removeFiles = remove;
  assert.equal((await call("DELETE", "/clips")).status, 204);
  assert.equal(store.rows.size + store.files.size, 0);
});

test("a player cannot flood the storage", async () => {
  const { call } = setup();
  for (let i = 0; i < LIMITS.perPlayer; i++)
    assert.equal((await call("POST", "/clips", good)).status, 201);
  assert.equal((await call("POST", "/clips", good)).status, 429);
  assert.equal((await call("POST", "/clips", good, other)).status, 201);
});

test("the daily cleanup removes old, unfinished and orphaned clips", async () => {
  const { store, call, send } = setup();
  const day = 86400000;
  const old = await send(key),
    recent = await send(key);
  store.rows.get(old).created_at = new Date(
    Date.now() - (LIMITS.days + 1) * day,
  ).toISOString();
  const { id } = await (await call("POST", "/clips", good)).json();
  store.rows.get(id).created_at = new Date(Date.now() - 2 * day).toISOString();
  store.files.set("zz/lost.mp4", { size: 5, at: Date.now() - 2 * day });
  assert.equal((await call("POST", "/cleanup")).status, 401);
  const r = await call("POST", "/cleanup", null, null, {
    "x-cleanup-key": "secret",
  });
  assert.deepEqual(await r.json(), { expired: 1, unfinished: 1, orphans: 1 });
  assert.deepEqual([...store.rows.keys()], [recent]);
  assert.equal(store.files.size, 1);
});

test("other websites are not allowed in", async () => {
  const { call } = setup();
  const r = await call("OPTIONS", "/clips", null, null, {
    origin: "https://evil.example",
  });
  assert.equal(
    r.headers.get("Access-Control-Allow-Origin"),
    "capacitor://localhost",
  );
  assert.equal((await call("GET", "/clips")).status, 405);
  assert.equal((await call("POST", "/other", good)).status, 404);
});
