// The parts of a song when there is no recording to listen to: from the times of its lines and the ones that come again.
import { key, type Line, type Section } from "./song.ts";

const ENERGY = { intro: 0.35, verse: 0.5, chorus: 0.88, break: 0.6, outro: 0.3 } as const;

export function partsOf(lines: Line[], duration: number): Section[] {
  const end = duration || (lines.at(-1)?.end ?? 0) + 8;
  if (lines.length < 4) return [{ index: 0, start: 0, end: end || 1, energy: 0.6, kind: "verse" }];
  // lines that are sung again at least 20 s later
  const at = new Map<string, number[]>();
  lines.forEach((l, i) => { const k = key(l.text); if (k.length > 2) at.set(k, [...(at.get(k) ?? []), i]); });
  const again = lines.map((l) => { const all = at.get(key(l.text)); return !!all && all.some((j) => Math.abs(lines[j].start - l.start) > 20); });
  const chorus = lines.map(() => false);
  for (let i = 0; i < lines.length; ) {
    if (!again[i]) { i++; continue; }
    let j = i, last = i;
    while (j + 1 < lines.length && lines[j + 1].start - lines[j].end < 6 && j - last < 2) { j++; if (again[j]) last = j; }
    if (last - i >= 1 && lines[last].end - lines[i].start > 7) for (let k = i; k <= last; k++) chorus[k] = true;
    i = last + 1;
  }
  // a song that is mostly "chorus" has a repeated verse too: keep the later half of each long run
  const out: Section[] = [];
  const add = (start: number, stop: number, kind: Section["kind"]) => {
    if (stop - start < 0.5) { if (out.length) out[out.length - 1].end = stop; return; }
    const p = out.at(-1);
    if (p && p.kind === kind) { p.end = stop; return; }
    out.push({ index: out.length, start, end: stop, energy: ENERGY[kind], kind });
  };
  const lead = 0.4;
  let from = 0;
  if (lines[0].start > 3) { from = lines[0].start - lead; add(0, from, "intro"); }
  lines.forEach((l, i) => {
    const next = lines[i + 1], kind = chorus[i] ? "chorus" as const : "verse" as const;
    if (next && next.start - l.end > 7) { add(from, l.end + 1, kind); add(l.end + 1, next.start - lead, "break"); from = next.start - lead; }
    else if (!next) { const stop = Math.min(end, l.end + 1.5); add(from, stop, kind); add(stop, end, "outro"); }
    else if (chorus[i] !== chorus[i + 1]) { add(from, next.start - lead, kind); from = next.start - lead; }
  });
  return out;
}
