// The music at one moment, as a theme's frame() gets it.
import { BANDS, RATE, type Analysis } from "./analysis.ts";
import { partsOf } from "./parts.ts";
import type { Warp } from "./warp.ts";
import type { Line, Section, Song } from "./song.ts";

export interface Moment {
  /** song time and length in seconds; `p` is t / duration */
  t: number; duration: number; p: number;
  /** seconds since the last frame, and since the theme opened (goes on while paused) */
  dt: number; now: number;
  playing: boolean;
  /** 0..1, eased: how much the song is playing (0 when paused) */
  play: number;
  bass: number; mid: number; high: number; level: number; energy: number;
  /** 1 on a beat, falling to 0 before the next; `beats` counts them, `bar` runs 0..1 over four */
  beat: number; beats: number; bar: number;
  /** how hard a sound starts right now */
  hit: number;
  /** 32 bands, low to high, 0..1 */
  spectrum: Float32Array;
  section: Section & { p: number; count: number };
  /** the line being sung (or just sung), and how much of it is: 0..1 */
  line: (Line & { p: number }) | null;
  next: Line | null;
  /** seconds since the current line began and until the next one does */
  since: number; until: number;
  pointer: { x: number; y: number; down: boolean; inside: boolean };
  /** what the pointer is over: a control the theme placed ("play", "seek"; in a player also its buttons, sliders and "rows") */
  hover: string | null;
  /** the control that is held down */
  press: string | null;
  /** the row of a player's list under the pointer, or -1 */
  row: number;
}

const WHOLE = (d: number): Section => ({ index: 0, start: 0, end: d || 1, energy: 0.6, kind: "verse" });
const ease = (v: number, to: number, up: number, down: number, dt: number) => v + (to - v) * (1 - Math.exp(-dt / (to > v ? up : down)));

export class Meter {
  readonly m: Moment;
  private last = -1;
  readonly song: Song;
  readonly parts: Section[];
  table: Analysis | null;
  private readonly clock: Warp | null;
  /** `clock`: when the recording's times are not the theme's. A table shorter than the song is played round and round. */
  constructor(song: Song, table: Analysis | null, clock: Warp | null = null) {
    this.song = song; this.table = table; this.clock = clock;
    this.parts = song.parts?.length ? song.parts : table?.sections.length ? table.sections : partsOf(song.lines, song.duration);
    const s = WHOLE(song.duration);
    this.m = {
      t: 0, duration: song.duration, p: 0, dt: 0, now: 0, playing: false, play: 0, bass: 0, mid: 0, high: 0, level: 0, energy: 0.5, beat: 0, beats: 0, bar: 0, hit: 0,
      spectrum: new Float32Array(BANDS), section: { ...s, p: 0, count: 1 }, line: null, next: null, since: 0, until: 0, pointer: { x: 0, y: 0, down: false, inside: false }, hover: null, press: null, row: -1,
    };
  }

  /** `real`: seconds into the recording. */
  at(real: number, dt: number, playing: boolean): Moment {
    const t = this.clock ? this.clock.to(real) : real;
    const m = this.m, a = this.table, song = this.song;
    const jumped = Math.abs(t - this.last) > 0.5;
    this.last = t;
    m.t = t; m.duration = song.duration; m.p = song.duration ? Math.min(1, Math.max(0, t / song.duration)) : 0;
    m.dt = dt; m.now += dt; m.playing = playing;
    m.play = ease(m.play, playing ? 1 : 0, 0.18, 0.5, dt);
    const D = jumped ? 1e3 : dt;
    const q = Math.max(0, this.parts.findLastIndex((s) => s.start <= t)), s = this.parts[q] ?? WHOLE(song.duration);
    Object.assign(m.section, s, { p: Math.min(1, Math.max(0, (t - s.start) / (s.end - s.start || 1))), count: this.parts.length || 1 });
    if (a) {
      const length = a.n / RATE, heard = song.duration > length + 8 && real > length ? real % length : real;
      const f = Math.min(a.n - 1, Math.max(0, Math.round(heard * RATE))), k = playing ? 1 : 0;
      m.bass = ease(m.bass, (a.bass[f] / 255) * k, 0.012, 0.13, D);
      m.mid = ease(m.mid, (a.mid[f] / 255) * k, 0.02, 0.16, D);
      m.high = ease(m.high, (a.high[f] / 255) * k, 0.012, 0.1, D);
      m.level = ease(m.level, (a.level[f] / 255) * k, 0.02, 0.18, D);
      m.energy = ease(m.energy, a.energy[f] / 255, 0.4, 0.6, D);
      m.hit = Math.max(m.hit * Math.exp(-dt / 0.09), (a.hit[f] / 255) * k);
      for (let b = 0; b < BANDS; b++) m.spectrum[b] = ease(m.spectrum[b], (a.spectrum[f * BANDS + b] / 255) * k, 0.01, 0.12, D);
      this.pulse(heard, a.beats, a.phase);
    } else {
      // No recording to listen to (Spotify): something alive that follows the singing.
      const sung = m.line && t < m.line.end + 0.3 ? 1 : 0.35, w = (f: number, o: number) => 0.5 + 0.5 * Math.sin(t * f + o);
      const k = playing ? 0.55 + 0.6 * m.section.energy : 0;
      m.bass = ease(m.bass, k * (0.25 + 0.35 * w(3.1, 0) * w(0.7, 2)) * (0.6 + 0.4 * sung), 0.05, 0.2, D);
      m.mid = ease(m.mid, k * (0.2 + 0.4 * w(2.3, 1)) * sung, 0.06, 0.2, D);
      m.high = ease(m.high, k * (0.12 + 0.3 * w(5.3, 4) * w(1.1, 0)) * sung, 0.05, 0.15, D);
      m.level = ease(m.level, k * (0.35 + 0.3 * sung), 0.2, 0.3, D);
      m.energy = ease(m.energy, m.section.energy * (0.8 + 0.2 * sung), 0.8, 1.2, D);

      m.hit *= Math.exp(-dt / 0.09);
      for (let b = 0; b < BANDS; b++) m.spectrum[b] = ease(m.spectrum[b], k * (0.12 + 0.5 * w(1.7 + b * 0.37, b * 1.9) * w(0.43 + b * 0.11, b)) * (1 - (b / BANDS) * 0.5) * (0.5 + 0.5 * sung), 0.08, 0.2, D);
      const spb = 60 / (song.bpm || 84);
      m.beats = Math.floor(t / spb); m.beat = playing ? Math.exp(-((t / spb) % 1) * 4) * 0.5 : 0; m.bar = (t / spb / 4) % 1;
    }
    this.lines(t);
    return m;
  }

  private pulse(t: number, beats: Float32Array, phase: number) {
    const m = this.m;
    let lo = 0, hi = beats.length;
    while (lo < hi) { const c = (lo + hi) >> 1; if (beats[c] <= t) lo = c + 1; else hi = c; }
    const i = lo - 1;
    if (i < 0) { m.beat = 0; m.beats = 0; m.bar = 0; return; }
    const span = (beats[i + 1] ?? beats[i] + 0.6) - beats[i], q = Math.min(1, (t - beats[i]) / span);
    m.beats = i + 1;
    m.beat = m.playing ? Math.exp(-q * 4.2) : m.beat * Math.exp(-m.dt / 0.2);
    m.bar = ((((i - phase) % 4) + 4) % 4 + q) / 4;
  }

  private lines(t: number) {
    const m = this.m, ls = this.song.lines;
    let i = -1;
    for (let k = 0; k < ls.length && ls[k].start <= t; k++) i = k;
    const l = ls[i];
    if (!l) m.line = null;
    else {
      const n = l.chars.length;
      let sum = 0;
      for (const c of l.chars) sum += Math.min(1, Math.max(0, (t - c.start) / Math.max(0.01, c.end - c.start)));
      m.line = Object.assign(m.line?.i === i ? m.line : { ...l, p: 0 }, { p: n ? sum / n : 1 });
    }
    m.next = ls[i + 1] ?? null;
    m.since = l ? t - l.start : t;
    m.until = m.next ? m.next.start - t : Math.max(0, m.duration - t);
  }
}
