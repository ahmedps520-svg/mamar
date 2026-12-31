// What is free and what needs Step Sync Pro.
//
// Only the App Store app has limits, because only there Pro can be bought. The
// website stays open as a preview.
import { songs } from "./songs.js";

export const FREE_GAMES = 5; // a day
export const COUNTS_AFTER = 15000; // ms, so a false start costs nothing

// The first song of every pack is free, and so is the original.
const free = new Set(
  songs
    .filter(
      (s, i) =>
        s.original ||
        songs.findIndex((o) => !o.original && o.pack === s.pack) === i,
    )
    .map((s) => s.id),
);
export const isFree = (song) => free.has(song.id);
export const freeSongs = free.size;

export class Plan {
  constructor(limited, storage) {
    this.limited = limited;
    this.storage = storage;
    this.pro = false;
  }
  get open() {
    return this.pro || !this.limited;
  }
  today(now = new Date()) {
    return [now.getFullYear(), now.getMonth() + 1, now.getDate()].join("-");
  }
  played(now) {
    try {
      const { day, games } = JSON.parse(this.storage.getItem("stepsync-games"));
      return day === this.today(now) ? games : 0;
    } catch {
      return 0;
    }
  }
  left(now) {
    return this.open ? Infinity : Math.max(0, FREE_GAMES - this.played(now));
  }
  count(now) {
    if (this.open) return;
    try {
      this.storage.setItem(
        "stepsync-games",
        JSON.stringify({ day: this.today(now), games: this.played(now) + 1 }),
      );
    } catch {}
  }
  // Why a round cannot start: "song", "games", "video" or null.
  block(song, now) {
    if (this.open) return null;
    if (!song) return "video";
    if (!isFree(song)) return "song";
    return this.left(now) ? null : "games";
  }
}
