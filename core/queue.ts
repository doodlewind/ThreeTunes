// The list that plays: which songs, by their ids, which one is on, what comes next.
import type { Repeat } from "../stage/deck.ts";

export class Queue {
  items: string[] = []; at = -1;
  /** played since the bag was last full, in order */
  private played: string[] = [];
  private readonly chance: () => number;
  constructor(chance: () => number = Math.random) { this.chance = chance; }
  get item(): string | null { return this.items[this.at] ?? null; }

  /** Adds what is not there yet, at the end or at `to`; the place of the first of `list`, or -1. */
  add(list: string[], to = this.items.length): number {
    const fresh = list.filter((x) => !this.items.includes(x));
    this.items.splice(to, 0, ...fresh);
    if (to <= this.at) this.at += fresh.length;
    return list.length ? this.items.indexOf(list[0]) : -1;
  }
  remove(i: number) {
    this.items.splice(i, 1);
    if (i < this.at) this.at--; else if (i === this.at) this.at = Math.min(this.at, this.items.length - 1);
  }
  drop(ids: Set<string>) { for (let i = this.items.length - 1; i >= 0; i--) if (ids.has(this.items[i])) this.remove(i); }
  move(from: number, to: number) {
    const on = this.item, [x] = this.items.splice(from, 1);
    if (x === undefined) return;
    this.items.splice(Math.max(0, Math.min(this.items.length, to)), 0, x);
    if (on) this.at = this.items.indexOf(on);
  }
  /** What comes after this one; -1: nothing. `alone`: the song ended by itself, nobody pressed anything. */
  next(shuffle: boolean, repeat: Repeat, alone = false): number {
    const n = this.items.length;
    if (!n) return -1;
    if (alone && repeat === "one") return this.at;
    if (!shuffle) return this.at + 1 < n ? this.at + 1 : repeat === "off" && alone ? -1 : 0;
    if (this.item && !this.played.includes(this.item)) this.played.push(this.item);
    let left = this.items.filter((x) => !this.played.includes(x));
    if (!left.length) { if (repeat === "off" && alone) return -1; this.played = this.item ? [this.item] : []; left = n > 1 ? this.items.filter((x) => x !== this.item) : this.items; }
    return this.items.indexOf(left[Math.min(left.length - 1, Math.floor(this.chance() * left.length))]);
  }
  prev(shuffle: boolean): number {
    if (!this.items.length) return -1;
    if (shuffle) { this.played = this.played.filter((x) => x !== this.item); const i = this.items.indexOf(this.played.pop() ?? ""); if (i >= 0) return i; }
    return this.at > 0 ? this.at - 1 : this.items.length - 1;
  }
}
