// The demo tune, bar by bar. tools/tune.ts plays it into assets/tune.m4a; the web page punches it into its paper strip.
import { BAR } from "./demo.ts";

export const CHORDS: Record<string, number[]> = { D: [50, 57, 62, 66], Bm: [47, 54, 59, 62], G: [43, 50, 59, 62], A: [45, 52, 57, 61], Fsm: [42, 49, 57, 61], Em: [40, 47, 55, 59] };
const o = 0;
/** A bar: its chord, and what the comb plays on its eighths. */
export const TUNE: [string, number[]][] = [
  ["D", [o, o, o, o, 74, o, 81, o]], ["A", [85, o, o, 81, o, o, 76, o]],
  ["D", [78, o, 81, o, 86, o, 85, 81]], ["Bm", [83, o, o, 78, o, 81, 78, o]], ["G", [79, o, 83, o, 86, o, 83, 81]], ["A", [81, o, o, 76, o, o, 85, o]],
  ["Fsm", [85, o, 81, o, 78, o, 81, 85]], ["Bm", [86, o, o, 83, o, 78, o, o]], ["Em", [88, o, 86, o, 83, o, 79, 83]], ["A", [85, o, o, 88, o, o, 88, 90]],
  ["G", [86, 86, o, 83, 86, o, 88, o]], ["A", [88, o, 85, o, 81, o, 88, 90]], ["Fsm", [90, o, o, 88, 85, o, 81, o]], ["Bm", [86, o, o, o, 83, o, 86, 88]],
  ["G", [91, o, 90, o, 86, o, 83, o]], ["A", [88, o, o, 85, 88, o, 90, o]], ["D", [86, o, o, o, 81, o, 78, o]], ["Bm", [86, o, o, 83, o, o, 78, o]],
  ["G", [79, o, o, 83, o, o, 86, o]], ["A", [85, o, o, o, 81, o, o, o]], ["D", [86, o, o, o, o, o, o, o]],
];

export interface Note { t: number; midi: number }
/** Every tine that is plucked, in time. */
export function pins(): Note[] {
  const out: Note[] = [], e = BAR / 8;
  TUNE.forEach(([chord, notes], b) => {
    const t0 = b * BAR, c = CHORDS[chord], big = b >= 10 && b < 18;
    notes.forEach((n, i) => { if (n) { out.push({ t: t0 + i * e, midi: n }); if (big && i % 2 === 0) out.push({ t: t0 + i * e, midi: n - 12 }); } });
    if (b === TUNE.length - 1) { [50, 57, 62, 66, 74].forEach((n, i) => out.push({ t: t0 + i * 0.09, midi: n })); return; }
    (big ? [0, 1, 2, 3, 2, 1, 2, 3] : [0, -1, 2, -1, 3, -1, 1, -1]).forEach((k, i) => { if (k >= 0) out.push({ t: t0 + i * e, midi: c[k] + 12 }); });
  });
  return out.sort((x, y) => x.t - y.t);
}
