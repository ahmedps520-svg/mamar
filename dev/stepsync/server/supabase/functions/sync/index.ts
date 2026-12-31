// Connects the handler to Supabase. Deploy with:
//   supabase functions deploy sync --no-verify-jwt
import { createClient } from "@supabase/supabase-js";
import { createHandler } from "./handler.js";

const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);
const table = () => db.from("sync_clips");
const files = db.storage.from("sync-clips");
// deno-lint-ignore no-explicit-any
function must({ data, error }: { data: any; error: unknown }) {
  if (error) throw error;
  return data;
}
const some = 100;

const store = {
  async count(since: string, player?: string) {
    let query = table()
      .select("id", { count: "exact", head: true })
      .gte("created_at", since);
    if (player) query = query.eq("player", player);
    const { count, error } = await query;
    if (error) throw error;
    return count ?? 0;
  },
  insert: async (clip: object) => must(await table().insert(clip)),
  sign: async (path: string) =>
    must(await files.createSignedUploadUrl(path)).signedUrl,
  find: async (id: string, player: string) =>
    must(
      await table().select().eq("id", id).eq("player", player).maybeSingle(),
    ),
  async list(player: string) {
    const all = [];
    for (let from = 0; ; from += 1000) {
      const page = must(
        await table()
          .select("id, path")
          .eq("player", player)
          .order("id")
          .range(from, from + 999),
      );
      all.push(...page);
      if (page.length < 1000) return all;
    }
  },
  async size(path: string) {
    const { data, error } = await files.info(path);
    return error ? 0 : (data?.size ?? 0);
  },
  finish: async (id: string, size: number) =>
    must(await table().update({ status: "stored", size }).eq("id", id)),
  async removeFiles(paths: string[]) {
    for (let i = 0; i < paths.length; i += some)
      must(await files.remove(paths.slice(i, i + some)));
  },
  async removeRows(ids: string[]) {
    for (let i = 0; i < ids.length; i += some)
      must(
        await table()
          .delete()
          .in("id", ids.slice(i, i + some)),
      );
  },
  async older(before: string, status?: string) {
    let query = table().select("id, path").lt("created_at", before);
    if (status) query = query.eq("status", status);
    return must(await query.limit(1000));
  },
  orphans: async (before: string) =>
    must(await db.rpc("sync_orphans", { before })).map(
      (row: { path: string }) => row.path,
    ),
};

Deno.serve(
  createHandler({
    store,
    cleanupKey: Deno.env.get("SYNC_CLEANUP_KEY"),
    origins: (
      Deno.env.get("SYNC_ORIGINS") ??
      "capacitor://localhost,https://projects.mamar.site"
    ).split(","),
  }),
);
