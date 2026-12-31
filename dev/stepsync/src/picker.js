// The list of songs, one pack at a time.
import { packs, songs } from "./songs.js";
import { isFree } from "./plan.js";

export const clock = (seconds) =>
  Math.floor(seconds / 60) +
  ":" +
  String(Math.floor(seconds % 60)).padStart(2, "0");
const el = (tag, name, text = "") => {
  const e = document.createElement(tag);
  if (name) e.className = name;
  e.textContent = text;
  return e;
};
export class Picker {
  // status(song) gives { rank, locked }.
  constructor(tabs, list, { status, onPick }) {
    Object.assign(this, { tabs, list, status, onPick });
    this.pack = packs[0].id;
    for (const pack of packs) {
      const tab = el("button", "", pack.name);
      tab.dataset.pack = pack.id;
      tab.onclick = () => this.show(pack.id);
      tabs.append(tab);
    }
  }
  show(pack, chosen = this.chosen) {
    this.pack = pack;
    this.chosen = chosen;
    for (const tab of this.tabs.children) {
      const on = tab.dataset.pack === pack;
      tab.setAttribute("aria-pressed", on);
      if (on)
        this.tabs.scrollLeft =
          tab.offsetLeft - (this.tabs.clientWidth - tab.offsetWidth) / 2;
    }
    this.list.replaceChildren(
      ...songs.filter((s) => s.pack === pack).map((song) => this.row(song)),
    );
  }
  row(song) {
    const { rank, locked } = this.status(song);
    const row = el("button", "song");
    row.dataset.id = song.id;
    row.setAttribute("aria-pressed", song.id === this.chosen);
    const text = el("span", "trackDetails");
    text.append(
      el("strong", "", song.name),
      el("span", "", `${song.bpm} BPM · ${clock(song.length)}`),
    );
    const bars = el("span", "bars");
    bars.append(el("i"), el("i"), el("i"));
    row.append(bars, text);
    if (rank) row.append(el("b", "rank rank" + rank, rank));
    if (locked) {
      const pro = el("span", "pill", "Pro");
      row.append(pro);
    } else if (!rank && isFree(song) && this.status(song).limited)
      row.append(el("span", "pill free", "Free"));
    row.onclick = () => {
      this.chosen = song.id;
      for (const other of this.list.children)
        other.setAttribute("aria-pressed", other === row);
      this.onPick(song);
    };
    return row;
  }
}
