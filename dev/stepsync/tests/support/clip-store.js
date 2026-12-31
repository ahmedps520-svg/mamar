// Stands in for the Supabase database and storage.
export function memoryStore(sign = (path) => "https://upload.example/" + path) {
  const rows = new Map(),
    files = new Map();
  const all = () => [...rows.values()];
  return {
    rows,
    files,
    count: async (since, player) =>
      all().filter(
        (r) => r.created_at >= since && (!player || r.player === player),
      ).length,
    insert: async (clip) =>
      void rows.set(clip.id, { created_at: new Date().toISOString(), ...clip }),
    sign: async (path) => sign(path),
    find: async (id, player) =>
      rows.get(id)?.player === player ? rows.get(id) : null,
    list: async (player) => all().filter((r) => r.player === player),
    size: async (path) => files.get(path)?.size ?? 0,
    finish: async (id, size) =>
      void Object.assign(rows.get(id), { status: "stored", size }),
    async removeFiles(paths) {
      for (const p of paths) files.delete(p);
    },
    async removeRows(ids) {
      for (const id of ids) rows.delete(id);
    },
    older: async (before, status) =>
      all().filter(
        (r) => r.created_at < before && (!status || r.status === status),
      ),
    orphans: async (before) =>
      [...files]
        .filter(
          ([path, f]) =>
            f.at < Date.parse(before) && !all().some((r) => r.path === path),
        )
        .map(([path]) => path),
  };
}
