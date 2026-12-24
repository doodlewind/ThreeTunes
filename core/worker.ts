// The slow work: reading a file's tags, listening to a whole recording, comparing fingerprints. macos/App/Worker.swift runs
// this script on a thread of its own; tools/song.ts uses the same functions for authors.
import { analyse, pack } from "../stage/analysis.ts";
import { compare, packPrint, print, unpackPrint } from "../songs/print.ts";
import { readFacts, type Source } from "../songs/file.ts";
import type { Line } from "../stage/song.ts";
import type { Study } from "./host.ts";

// (nobody waits on this thread: what would let a page breathe goes on at once)
(globalThis as any).setTimeout ??= (f: () => void) => void Promise.resolve().then(f);

export async function study(channels: Float32Array[], rate: number, lines: Line[]): Promise<{ study: Study; table: Uint8Array; print: Uint8Array }> {
  const a = await analyse(channels, rate, lines), n = 60, energy = Array.from({ length: n }, (_, i) => { const from = Math.floor((i * a.n) / n), to = Math.max(from + 1, Math.floor(((i + 1) * a.n) / n)); let s = 0; for (let k = from; k < to; k++) s += a.energy[k] ?? 0; return Math.round((s / (to - from) / 255) * 100) / 100; });
  return { study: { bpm: a.bpm, sections: a.sections, energy }, table: pack(a), print: packPrint(print(channels, rate)) };
}
/** `files`: theme → its fingerprints; the answer: where the theme begins, for those that are this recording. */
export function same(mine: Uint8Array, theirs: Record<string, Uint8Array[]>): Record<string, number> {
  const m = unpackPrint(mine), out: Record<string, number> = {};
  if (m) for (const [id, list] of Object.entries(theirs)) for (const d of list) { const t = unpackPrint(d), c = t && compare(m, t); if (c) { out[id] = Math.round(c.offset * 1000) / 1000; break; } }
  return out;
}

(globalThis as any).worker = {
  facts: (size: number, read: (at: number, n: number) => ArrayBuffer, text: Source["text"]) => JSON.stringify(readFacts({ size, read: (at, n) => new Uint8Array(read(at, n)), text: (b, e) => text(b, e) ?? null })),
  study: (channels: ArrayBuffer[], rate: number, lines: string, done: (error: string | null, study?: string, table?: Uint8Array, print?: Uint8Array) => void) => { study(channels.map((c) => new Float32Array(c)), rate, JSON.parse(lines)).then((r) => done(null, JSON.stringify(r.study), r.table, r.print), (e) => done(String(e))); },
  same: (mine: ArrayBuffer, ids: string[], prints: ArrayBuffer[]) => { const t: Record<string, Uint8Array[]> = {}; ids.forEach((id, i) => (t[id] ??= []).push(new Uint8Array(prints[i]))); return JSON.stringify(same(new Uint8Array(mine), t)); },
};
