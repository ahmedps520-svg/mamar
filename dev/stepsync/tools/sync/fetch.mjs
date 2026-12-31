// Downloads the clips players shared: node fetch.mjs
//
// Needs SYNC_SUPABASE_URL and SYNC_SECRET_KEY (a secret key of the Supabase
// project) in the environment. Never put that key into a file of the project.
//
// Clips that were deleted, ran out or are marked as unusable also disappear
// here, together with everything made from them. Run this before every training,
// so that Sync never learns from a clip whose player changed their mind.
import {
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  writeFileSync,
  renameSync,
} from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
export async function fetchClips({ url, key, folder = here }) {
  const clips = join(folder, "clips"),
    data = join(folder, "data/players");
  mkdirSync(clips, { recursive: true });
  mkdirSync(data, { recursive: true });
  const headers = { apikey: key, Authorization: "Bearer " + key };
  const get = async (path) => {
    const r = await fetch(url + path, { headers });
    if (!r.ok) throw new Error(`${path.split("?")[0]} answered ${r.status}`);
    return r;
  };
  const rows = [];
  for (let page = []; ;) {
    const after = page.length ? "&id=gt." + page.at(-1).id : "";
    page = await (
      await get(
        "/rest/v1/sync_clips?select=*&status=eq.stored&usable=not.is.false" +
          "&order=id&limit=500" +
          after,
      )
    ).json();
    rows.push(...page);
    if (page.length < 500) break;
  }
  // Every file name starts or ends with the id of its clip.
  const known = new Set(rows.map((r) => r.id));
  const id = /[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/;
  let removed = 0;
  for (const place of [clips, data])
    for (const file of readdirSync(place)) {
      if (known.has(id.exec(file)?.[0])) continue;
      rmSync(join(place, file));
      removed++;
    }
  let added = 0;
  for (const row of rows) {
    const video = join(clips, row.id + "." + row.path.split(".").at(-1));
    if (existsSync(video)) continue;
    const file = await get(
      "/storage/v1/object/authenticated/sync-clips/" + row.path,
    );
    writeFileSync(join(clips, row.id + ".json"), JSON.stringify(row));
    writeFileSync(video + ".part", Buffer.from(await file.arrayBuffer()));
    renameSync(video + ".part", video);
    added++;
  }
  return { clips: rows.length, added, removed };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { SYNC_SUPABASE_URL: url, SYNC_SECRET_KEY: key } = process.env;
  if (!url || !key)
    throw new Error("Set SYNC_SUPABASE_URL and SYNC_SECRET_KEY first");
  const { clips, added, removed } = await fetchClips({ url, key });
  console.log(`${clips} clips, ${added} new, ${removed} files removed`);
}
