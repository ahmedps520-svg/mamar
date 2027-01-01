// The player's own songs, kept in this browser. Only the sound of a video is
// saved, never its picture.
const open = () =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open("stepsync", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("songs", { keyPath: "id" });
      request.result.createObjectStore("sounds");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
async function work(mode, stores, job) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const t = db.transaction(stores, mode);
      const request = job(...stores.map((s) => t.objectStore(s)));
      t.oncomplete = () => resolve(request?.result);
      t.onabort = t.onerror = () => reject(t.error);
    });
  } finally {
    db.close();
  }
}
export const ownSongs = () =>
  work("readonly", ["songs"], (songs) => songs.getAll());
export const addSong = (song, sound) =>
  work("readwrite", ["songs", "sounds"], (songs, sounds) => {
    songs.put(song);
    sounds.put(sound, song.id);
  });
export const removeSong = (id) =>
  work("readwrite", ["songs", "sounds"], (songs, sounds) => {
    songs.delete(id);
    sounds.delete(id);
  });
export const soundOf = (id) =>
  work("readonly", ["sounds"], (sounds) => sounds.get(id));
