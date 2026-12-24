// What a recording sounds like over time, from its samples: loudness, bass, mids, highs, a spectrum, the beats and
// the parts of the song. Everything a theme moves to is read from this table by song time, so it is the same on every
// playback, needs no permission to listen to the computer, and works a second before the sound does.
import type { Line, Section } from "./song.ts";

export const RATE = 60;
export const BANDS = 32;

export interface Analysis {
  version: 1;
  n: number;
  /** n × BANDS, 0..255 */
  spectrum: Uint8Array;
  bass: Uint8Array; mid: Uint8Array; high: Uint8Array; level: Uint8Array;
  /** loudness over about four seconds: where the song is big */
  energy: Uint8Array;
  /** how hard something starts here */
  hit: Uint8Array;
  bpm: number;
  beats: Float32Array;
  /** which beat of four starts a bar */
  phase: number;
  sections: Section[];
}

function fft(re: Float32Array, im: Float32Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { const a = re[i]; re[i] = re[j]; re[j] = a; const b = im[i]; im[i] = im[j]; im[j] = b; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1, a = (-2 * Math.PI) / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = i; k < i + half; k++) {
        const xr = re[k + half] * cr - im[k + half] * ci, xi = re[k + half] * ci + im[k + half] * cr;
        re[k + half] = re[k] - xr; im[k + half] = im[k] - xi; re[k] += xr; im[k] += xi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}

const percentile = (v: Float32Array, p: number) => { const s = Float32Array.from(v).sort(); return s[Math.min(s.length - 1, Math.max(0, Math.floor(p * s.length)))] ?? 0; };
const bytes = (v: Float32Array, lo: number, hi: number, gamma = 1) => Uint8Array.from(v, (x) => 255 * Math.max(0, Math.min(1, (x - lo) / Math.max(1e-9, hi - lo))) ** gamma);
function smooth(v: Float32Array, r: number): Float32Array {
  const out = new Float32Array(v.length);
  let sum = 0, a = 0, b = 0;
  for (let i = 0; i < v.length; i++) {
    while (b < Math.min(v.length, i + r + 1)) sum += v[b++];
    while (a < i - r) sum -= v[a++];
    out[i] = sum / (b - a);
  }
  return out;
}

/** Works in slices of a few milliseconds, so the page goes on drawing. `progress` gets 0..1. */
export async function analyse(channels: Float32Array[], rate: number, lines: Line[] = [], progress?: (p: number) => void): Promise<Analysis> {
  // mono at about 22 kHz
  const step = Math.max(1, Math.round(rate / 22050)), sr = rate / step, len = Math.floor(channels[0].length / step);
  const x = new Float32Array(len);
  let mark = now();
  const breathe = async (p: number) => { if (now() - mark > 7) { progress?.(p); await new Promise((r) => setTimeout(r, 0)); mark = now(); } };
  for (let i = 0; i < len; i++) {
    let s = 0;
    for (const c of channels) for (let k = 0; k < step; k++) s += c[i * step + k];
    x[i] = s / (step * channels.length);
    if ((i & 0x3ffff) === 0) await breathe(0);
  }
  const N = 1024, n = Math.max(1, Math.floor((len / sr) * RATE));
  const win = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1)));
  const edges = Array.from({ length: BANDS + 1 }, (_, i) => 45 * (9500 / 45) ** (i / BANDS)).map((f) => (f * N) / sr);
  const re = new Float32Array(N), im = new Float32Array(N);
  const mags = new Float32Array(n * BANDS);
  const bass = new Float32Array(n), mid = new Float32Array(n), high = new Float32Array(n), level = new Float32Array(n), flux = new Float32Array(n), low = new Float32Array(n);
  const prev = new Float32Array(BANDS);
  for (let f = 0; f < n; f++) {
    const at = Math.round((f / RATE) * sr) - N / 2;
    let rms = 0;
    for (let i = 0; i < N; i++) { const s = x[at + i] || 0; rms += s * s; re[i] = s * win[i]; im[i] = 0; }
    fft(re, im);
    let fl = 0, lo = 0;
    for (let b = 0; b < BANDS; b++) {
      const a = Math.max(1, Math.floor(edges[b])), z = Math.max(a + 1, Math.ceil(edges[b + 1]));
      let e = 0;
      for (let k = a; k < z; k++) e += re[k] * re[k] + im[k] * im[k];
      const db = Math.log10(1e-7 + e / (z - a));
      mags[f * BANDS + b] = db;
      const d = f ? Math.max(0, db - prev[b]) : 0;
      fl += d; if (b < 8) lo += d;
      prev[b] = db;
    }
    const mean = (a: number, z: number) => { let s = 0; for (let b = a; b < z; b++) s += mags[f * BANDS + b]; return s / (z - a); };
    bass[f] = mean(0, 7); mid[f] = mean(10, 22); high[f] = mean(25, 32);
    level[f] = Math.log10(1e-7 + rms / N); flux[f] = fl; low[f] = lo;
    if ((f & 31) === 0) await breathe(0.05 + 0.85 * (f / n));
  }
  // each band against its own loudest moments, so quiet highs move as much as a loud bass
  const spectrum = new Uint8Array(n * BANDS), col = new Float32Array(n);
  for (let b = 0; b < BANDS; b++) {
    for (let f = 0; f < n; f++) col[f] = mags[f * BANDS + b];
    const hi = percentile(col, 0.985), lo = Math.max(percentile(col, 0.1), hi - 3.2);
    for (let f = 0; f < n; f++) spectrum[f * BANDS + b] = 255 * Math.max(0, Math.min(1, (col[f] - lo) / (hi - lo + 1e-6))) ** 1.4;
    await breathe(0.92);
  }
  const range = (v: Float32Array, g: number) => { const hi = percentile(v, 0.985); return bytes(v, Math.max(percentile(v, 0.08), hi - 3), hi, g); };
  const long = smooth(level, RATE * 2), top = percentile(long, 0.97);
  const energy = bytes(long, Math.max(percentile(long, 0.03), top - 1.6), top);
  // onsets stand out against their neighbourhood
  const around = smooth(flux, 24), onset = new Float32Array(n);
  for (let i = 0; i < n; i++) onset[i] = Math.max(0, flux[i] - around[i] * 1.15);
  const { bpm, beats } = track(onset, n);
  const aroundLow = smooth(low, 24);
  const phaseScore = [0, 0, 0, 0];
  beats.forEach((b, i) => { const f = Math.round(b * RATE); for (let k = -1; k <= 2; k++) phaseScore[i & 3] += Math.max(0, (low[f + k] || 0) - (aroundLow[f] || 0)); });
  const phase = phaseScore.indexOf(Math.max(...phaseScore));
  return { version: 1, n, spectrum, bass: range(bass, 1.5), mid: range(mid, 1.2), high: range(high, 1.4), level: range(level, 1.1), energy, hit: bytes(onset, 0, percentile(onset, 0.985)), bpm, beats: Float32Array.from(beats), phase, sections: split(mags, energy, n, beats, phase, lines) };
}

const now = () => (typeof performance === "undefined" ? Date.now() : performance.now());

/** Tempo by autocorrelation, then the best path of beats through the onsets (Ellis 2007). */
function track(onset: Float32Array, n: number): { bpm: number; beats: number[] } {
  const from = Math.floor((60 / 190) * RATE), to = Math.ceil((60 / 58) * RATE);
  const s = smooth(onset, 1);
  const ac = new Float32Array(to * 2 + 2);
  for (let l = from; l < ac.length; l++) { let a = 0; for (let i = l; i < n; i++) a += s[i] * s[i - l]; ac[l] = a / Math.max(1, n - l); }
  let best = 0, lag = 30;
  for (let l = from; l <= to; l += 0.1) {
    const at = (p: number) => { const i = Math.floor(p), f = p - i; return (ac[i] || 0) * (1 - f) + (ac[i + 1] || 0) * f; };
    const v = (at(l) + 0.6 * at(l * 2)) * Math.exp(-0.5 * (Math.log2((60 * RATE) / l / 118) / 0.75) ** 2);
    if (v > best) { best = v; lag = l; }
  }
  if (!best) return { bpm: 0, beats: [] };
  const score = new Float32Array(n), back = new Int32Array(n).fill(-1);
  const peak = percentile(s, 0.99) || 1;
  for (let i = 0; i < n; i++) {
    let b = 0, k = -1;
    for (let j = Math.max(0, Math.round(i - lag * 1.9)); j <= i - lag * 0.55; j++) {
      const v = score[j] - 9 * Math.log((i - j) / lag) ** 2;
      if (k < 0 || v > b) { b = v; k = j; }
    }
    score[i] = s[i] / peak + (k >= 0 && b > 0 ? b * 0.995 : 0);
    if (k >= 0 && b > 0) back[i] = k;
  }
  let end = n - 1;
  for (let i = Math.max(0, n - Math.ceil(lag * 2)); i < n; i++) if (score[i] > score[end]) end = i;
  const beats: number[] = [];
  for (let i = end; i >= 0; i = back[i]) { beats.push(i / RATE); if (back[i] < 0) break; }
  beats.reverse();
  // the pulse goes on through the quiet start
  while (beats.length > 4 && beats[0] - lag / RATE > 0) beats.unshift(beats[0] - lag / RATE);
  const gaps = beats.slice(1).map((b, i) => b - beats[i]).sort((a, b) => a - b);
  const mean = beats.length > 9 ? (beats[beats.length - 4] - beats[4]) / (beats.length - 8) : gaps[gaps.length >> 1] || lag / RATE;
  return { bpm: Math.round((60 / mean) * 10) / 10, beats };
}

/** The parts of the song: where the sound of four seconds before differs from the four after, on a bar line. */
function split(mags: Float32Array, energy: Uint8Array, n: number, beats: number[], phase: number, lines: Line[]): Section[] {
  const dur = n / RATE, cell = 0.5, cells = Math.floor(dur / cell);
  const vec: Float32Array[] = [];
  for (let c = 0; c < cells; c++) {
    const v = new Float32Array(BANDS), a = Math.floor(c * cell * RATE), z = Math.min(n, a + cell * RATE);
    for (let f = a; f < z; f++) for (let b = 0; b < BANDS; b++) v[b] += mags[f * BANDS + b] / (z - a);
    vec.push(v);
  }
  const W = 12, nov = new Float32Array(cells);
  for (let c = W; c < cells - W; c++) {
    let d = 0;
    for (let b = 0; b < BANDS; b++) { let l = 0, r = 0; for (let k = 0; k < W; k++) { l += vec[c - 1 - k][b]; r += vec[c + k][b]; } d += ((l - r) / W) ** 2; }
    nov[c] = Math.sqrt(d / BANDS);
  }
  const bars = beats.filter((_, i) => (i & 3) === phase);
  const cuts: { t: number; v: number }[] = [];
  const base = percentile(nov, 0.6);
  for (let c = 1; c < cells - 1; c++) if (nov[c] > base && nov[c] >= nov[c - 1] && nov[c] > nov[c + 1]) cuts.push({ t: c * cell, v: nov[c] });
  cuts.sort((a, b) => b.v - a.v);
  const keep: number[] = [];
  const most = Math.max(2, Math.min(11, Math.round(dur / 20)));
  for (const { t } of cuts) {
    if (keep.length >= most) break;
    const at = bars.length ? bars.reduce((p, b) => (Math.abs(b - t) < Math.abs(p - t) ? b : p), bars[0]) : t;
    if (at > 6 && at < dur - 5 && keep.every((k) => Math.abs(k - at) > 8)) keep.push(at);
  }
  const marks = [0, ...keep.sort((a, b) => a - b), dur];
  const out: Section[] = [];
  for (let i = 0; i + 1 < marks.length; i++) {
    const a = Math.floor(marks[i] * RATE), z = Math.min(n, Math.floor(marks[i + 1] * RATE));
    let e = 0;
    for (let f = a; f < z; f++) e += energy[f];
    out.push({ index: i, start: marks[i], end: marks[i + 1], energy: Math.round((e / Math.max(1, z - a) / 255) * 100) / 100, kind: "verse" });
  }
  const sung = (s: Section) => lines.filter((l) => l.start < s.end - 0.5 && l.end > s.start + 0.5).length;
  const loud = [...out].map((s) => s.energy).sort((a, b) => b - a)[Math.min(out.length - 1, Math.floor(out.length * 0.35))] ?? 1;
  for (const s of out) {
    const voice = lines.length ? sung(s) : 1;
    if (!voice) s.kind = s.index === 0 ? "intro" : s.index === out.length - 1 ? "outro" : "break";
    else if (s.energy >= loud && s.energy > 0.6 && s.index > 0) s.kind = "chorus";
  }
  return out;
}

/** (plain ASCII; the app's worker has no TextDecoder) */
const text = (b: Uint8Array) => { let s = ""; for (let i = 0; i < b.length; i += 4096) s += String.fromCharCode(...b.subarray(i, i + 4096)); return s; };
/** The table as one block of bytes, to keep beside the song. */
export function pack(a: Analysis): Uint8Array {
  const head = Uint8Array.from(JSON.stringify({ version: a.version, n: a.n, bpm: a.bpm, phase: a.phase, beats: [...a.beats].map((b) => Math.round(b * 1000) / 1000), sections: a.sections }), (c) => c.charCodeAt(0));
  const parts = [a.spectrum, a.bass, a.mid, a.high, a.level, a.energy, a.hit];
  const out = new Uint8Array(4 + head.length + parts.reduce((s, p) => s + p.length, 0));
  new DataView(out.buffer).setUint32(0, head.length, true);
  out.set(head, 4);
  let at = 4 + head.length;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
export function unpack(data: Uint8Array): Analysis | null {
  try {
    const len = new DataView(data.buffer, data.byteOffset, data.byteLength).getUint32(0, true);
    const h = JSON.parse(text(data.subarray(4, 4 + len)));
    if (h.version !== 1) return null;
    let at = 4 + len;
    const take = (n: number) => { const v = data.slice(at, at + n); at += n; if (v.length !== n) throw new Error("short"); return v; };
    return { version: 1, n: h.n, bpm: h.bpm, phase: h.phase, beats: Float32Array.from(h.beats), sections: h.sections, spectrum: take(h.n * BANDS), bass: take(h.n), mid: take(h.n), high: take(h.n), level: take(h.n), energy: take(h.n), hit: take(h.n) };
  } catch { return null; }
}
