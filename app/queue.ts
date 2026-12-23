// The listener's list: which songs, which one plays, what comes next.
import type { Repeat } from "../stage/deck.ts";

export interface Item {
  id: string;
  /** a file here; what another app plays; Orgel's own tune; an example theme with its stand-in words */
  kind: "file" | "live" | "tune" | "example";
  title: string; artist: string; album: string; duration: number;
  /** ThreeRT.local's id of the file */
  file?: string;
  app?: "spotify" | "music";
}

export class Queue {
  items: Item[] = []; at = -1;
  /** played since the bag was last full, in order (ids) */
  private played: string[] = [];
  private readonly chance: () => number;
  constructor(chance: () => number = Math.random) { this.chance = chance; }
  get item(): Item | null { return this.items[this.at] ?? null; }

  /** Adds what is not there yet; the place of the first of `list` in the queue, or -1. */
  add(list: Item[]): number {
    for (const x of list) if (!this.items.some((y) => y.id === x.id)) this.items.push(x);
    return list.length ? this.items.findIndex((y) => y.id === list[0].id) : -1;
  }
  remove(i: number) {
    this.items.splice(i, 1);
    if (i < this.at) this.at--; else if (i === this.at) this.at = Math.min(this.at, this.items.length - 1);
  }
  /** What comes after this one; -1: nothing. `alone`: the song ended by itself, nobody pressed anything. */
  next(shuffle: boolean, repeat: Repeat, alone = false): number {
    const n = this.items.length;
    if (!n) return -1;
    if (alone && repeat === "one") return this.at;
    if (!shuffle) return this.at + 1 < n ? this.at + 1 : repeat === "off" && alone ? -1 : 0;
    if (this.item && !this.played.includes(this.item.id)) this.played.push(this.item.id);
    let left = this.items.filter((x) => !this.played.includes(x.id));
    if (!left.length) { if (repeat === "off" && alone) return -1; this.played = this.item ? [this.item.id] : []; left = n > 1 ? this.items.filter((x) => x !== this.item) : this.items; }
    return this.items.indexOf(left[Math.min(left.length - 1, Math.floor(this.chance() * left.length))]);
  }
  prev(shuffle: boolean): number {
    if (!this.items.length) return -1;
    if (shuffle) { this.played = this.played.filter((x) => x !== this.item?.id); const id = this.played.pop(), i = this.items.findIndex((x) => x.id === id); if (i >= 0) return i; }
    return this.at > 0 ? this.at - 1 : this.items.length - 1;
  }

  toJSON() { return { items: this.items.filter((x) => x.kind === "file"), at: this.at }; }
  static items(json: any): Item[] {
    return (Array.isArray(json?.items) ? json.items : []).filter((x: any) => x && typeof x.id === "string" && typeof x.file === "string").map((x: any) => ({ id: x.id, kind: "file", title: String(x.title ?? ""), artist: String(x.artist ?? ""), album: String(x.album ?? ""), duration: +x.duration || 0, file: x.file }));
  }
}
