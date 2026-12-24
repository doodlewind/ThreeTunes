// The same song in another recording: a theme keeps the times of the one it was made for, and the clock is bent to them.
import { key, type Line, type Song } from "./song.ts";

export class Warp {
  /** pairs of (time in the recording that plays, time in the theme), both rising */
  readonly points: [number, number][];
  constructor(points: [number, number][]) {
    this.points = [];
    for (const p of points.slice().sort((a, b) => a[0] - b[0])) { const q = this.points.at(-1); if (!q || (p[0] > q[0] + 0.05 && p[1] > q[1] + 0.05)) this.points.push(p); }
  }
  private go(x: number, a: 0 | 1): number {
    const p = this.points, b = a ? 0 : 1;
    if (!p.length) return x;
    if (x <= p[0][a]) return p[0][b] + (x - p[0][a]);
    for (let i = 1; i < p.length; i++) if (x <= p[i][a]) { const u = p[i - 1], v = p[i]; return u[b] + ((x - u[a]) / (v[a] - u[a])) * (v[b] - u[b]); }
    return p[p.length - 1][b] + (x - p[p.length - 1][a]);
  }
  /** recording → theme */
  to(t: number) { return this.go(t, 0); }
  /** theme → recording */
  from(t: number) { return this.go(t, 1); }
}

export interface Shape { duration: number; lines: [number, number][] }

/** `song` in the times of `shape`, and the clock between them; null when they agree. */
export function fit(song: Song, shape: Shape): { song: Song; clock: Warp | null } {
  const mine = song.lines, theirs = shape.lines;
  if (!mine.length || !theirs.length) {
    if (Math.abs(song.duration - shape.duration) < 1.5) return { song, clock: null };
    return bend(song, new Warp([[0, 0], [song.duration, shape.duration]]), shape.duration);
  }
  const points: [number, number][] = [[0, 0]];
  if (mine.length === theirs.length) mine.forEach((l, i) => points.push([l.start, theirs[i][0]]));
  else {
    // Another cut of the words: tie the first and last line, and lines that start at the same share of the song.
    points.push([mine[0].start, theirs[0][0]], [mine.at(-1)!.start, theirs.at(-1)![0]]);
  }
  const off = Math.max(...points.map(([a, b]) => Math.abs(a - b)));
  if (off < 0.8 && Math.abs(song.duration - shape.duration) < 4) return { song, clock: null };
  points.push([song.duration, Math.max(shape.duration, points.at(-1)![1] + 1)]);
  return bend(song, new Warp(points), shape.duration);
}
function bend(song: Song, clock: Warp, duration: number) {
  const f = (t: number) => clock.to(t);
  const lines: Line[] = song.lines.map((l) => ({ ...l, start: f(l.start), end: f(l.end), chars: l.chars.map((c) => ({ c: c.c, start: f(c.start), end: f(c.end) })) }));
  return { song: { ...song, duration, lines }, clock };
}

/** What is left of a title without versions and guests: "Lemon (Live)" and "lemon - Remastered 2019" are "lemon". */
export const titleKey = (s: string): string => key(s.replace(/[(（\[【].*?[)）\]】]/g, " ").replace(/\s[-–—~～].*$/, "").replace(/\bfeat\.?.*$/i, "")) || key(s);
/** Whether two titles name one song, for people who look for it. */
export const sameTitle = (a: string, b: string): boolean => titleKey(a) === titleKey(b);
