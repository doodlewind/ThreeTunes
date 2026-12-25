// Plays the demo tune on a synthesised music box: assets/tune.m4a, and its analysis table in assets/tune.table.
//   node tools/tune.ts
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { analyse, pack } from "../stage/analysis.ts";
import { BAR, BARS, DEMO } from "../stage/demo.ts";
import { CHORDS, TUNE } from "../stage/score.ts";

const RATE = 44100, N = Math.ceil((BARS * BAR + 0.5) * RATE), L = new Float32Array(N), R = new Float32Array(N), wetL = new Float32Array(N), wetR = new Float32Array(N);
let seed = 5;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);

/** A steel tine: a long fundamental, a short bright partial at 6.27 times it, the pluck, and the box answering. */
function tine(t: number, midi: number, vel: number, pan = 0, send = 0.35) {
  const f = hz(midi), a0 = Math.round((t + rnd() * 0.004) * RATE), long = 1.1 + 1.6 * Math.max(0, (90 - midi) / 40), len = Math.min(N - a0, Math.ceil(long * 3 * RATE));
  const l = Math.cos(((pan + 1) * Math.PI) / 4), r = Math.sin(((pan + 1) * Math.PI) / 4), ph = rnd() * 6;
  for (let i = 0; i < len; i++) {
    const s = i / RATE, w = 2 * Math.PI * s;
    const v = vel * Math.min(1, s / 0.0012) * (Math.sin(w * f + ph) * Math.exp(-s * 3 / long) + 0.22 * Math.sin(w * f * 2.004) * Math.exp(-s * 6 / long) + 0.13 * Math.sin(w * f * 6.27) * Math.exp(-s * 26) + 0.05 * (rnd() * 2 - 1) * Math.exp(-s * 160));
    L[a0 + i] += v * l; R[a0 + i] += v * r; wetL[a0 + i] += v * l * send; wetR[a0 + i] += v * r * send;
  }
}
function soft(t: number, midi: number, dur: number, vel: number) {
  const f = hz(midi), a0 = Math.round(t * RATE), len = Math.min(N - a0, Math.ceil((dur + 0.6) * RATE));
  for (let i = 0; i < len; i++) {
    const s = i / RATE, e = Math.min(1, s / 0.12) * Math.min(1, Math.max(0, (dur + 0.6 - s) / 0.6)), w = 2 * Math.PI * f * s, v = vel * e * (Math.sin(w) + 0.35 * Math.sin(w * 2 + 0.4) + 0.1 * Math.sin(w * 3)) * (1 + 0.06 * Math.sin(s * 5));
    L[a0 + i] += v * 0.7; R[a0 + i] += v * 0.7; wetL[a0 + i] += v * 0.3; wetR[a0 + i] += v * 0.3;
  }
}
function tick(t: number, vel: number, low = false) {
  const a0 = Math.round(t * RATE), len = Math.min(N - a0, low ? 9000 : 2200);
  let y = 0;
  for (let i = 0; i < len; i++) { const s = i / RATE; y += ((rnd() * 2 - 1) - y) * (low ? 0.05 : 0.5); const v = low ? vel * Math.sin(2 * Math.PI * (52 + 60 * Math.exp(-s * 40)) * s) * Math.exp(-s * 14) : vel * y * Math.exp(-s * 90); L[a0 + i] += v; R[a0 + i] += v; }
}

TUNE.forEach(([chord, notes], b) => {
  const t0 = b * BAR, e = BAR / 8, c = CHORDS[chord], big = b >= 10 && b < 18, last = b === TUNE.length - 1;
  notes.forEach((n, i) => { if (n) { tine(t0 + i * e, n, 0.3 + (i % 4 ? 0 : 0.04), 0.15); if (big && i % 2 === 0) tine(t0 + i * e, n - 12, 0.13, -0.2); } });
  if (last) { [50, 57, 62, 66, 74].forEach((n, i) => tine(t0 + i * 0.09, n, 0.2, i / 5 - 0.4)); return; }
  (big ? [0, 1, 2, 3, 2, 1, 2, 3] : [0, -1, 2, -1, 3, -1, 1, -1]).forEach((k, i) => { if (k >= 0) tine(t0 + i * e, c[k] + 12, 0.12 + (big ? 0.02 : 0), -0.35 + 0.1 * k, 0.5); });
  soft(t0, c[0], BAR * 0.92, big ? 0.13 : b < 2 ? 0.04 : 0.075);
  if (big) { soft(t0, c[2], BAR, 0.035); soft(t0, c[3], BAR, 0.03); for (let i = 0; i < 4; i++) { tick(t0 + i * 2 * e, i % 2 ? 0.05 : 0.3, i % 2 === 0); tick(t0 + (i * 2 + 1) * e, 0.05); } }
  else if (b >= 6) for (let i = 0; i < 4; i++) tick(t0 + i * 2 * e, 0.035);
});

// a small wooden room: eight combs and two all-passes a side
function room(x: Float32Array, spread: number) {
  const out = new Float32Array(N);
  for (const d of [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617]) { const buf = new Float32Array(d + spread); let k = 0, lp = 0; for (let i = 0; i < N; i++) { const y = buf[k]; lp += (y - lp) * 0.62; buf[k] = x[i] + lp * 0.83; k = (k + 1) % buf.length; out[i] += y * 0.12; } }
  for (const d of [556, 341]) { const buf = new Float32Array(d + spread); let k = 0; for (let i = 0; i < N; i++) { const b = buf[k], y = b - out[i]; buf[k] = out[i] + b * 0.5; k = (k + 1) % buf.length; out[i] = y; } }
  return out;
}
const a = room(wetL, 0), b = room(wetR, 23);
let peak = 0;
for (let i = 0; i < N; i++) { L[i] += a[i] * 0.9; R[i] += b[i] * 0.9; peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); }
const pcm = Buffer.alloc(44 + N * 4);
pcm.write("RIFF", 0); pcm.writeUInt32LE(36 + N * 4, 4); pcm.write("WAVEfmt ", 8); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(2, 22); pcm.writeUInt32LE(RATE, 24); pcm.writeUInt32LE(RATE * 4, 28); pcm.writeUInt16LE(4, 32); pcm.writeUInt16LE(16, 34); pcm.write("data", 36); pcm.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) { const g = (0.86 / peak) * Math.min(1, (N - i) / (RATE * 0.4)); L[i] *= g; R[i] *= g; pcm.writeInt16LE(Math.round(Math.tanh(L[i]) * 32767), 44 + i * 4); pcm.writeInt16LE(Math.round(Math.tanh(R[i]) * 32767), 46 + i * 4); }
const root = join(import.meta.dirname, ".."), wav = join(mkdtempSync(join(tmpdir(), "threetunes-")), "tune.wav");
writeFileSync(wav, pcm);
execFileSync("afconvert", ["-f", "m4af", "-d", "aac", "-b", "112000", "-q", "127", wav, join(root, "assets/tune.m4a")]);
const table = await analyse([L, R], RATE, DEMO.lines);
writeFileSync(join(root, "assets/tune.table"), pack(table));
console.log(`${DEMO.duration} s, ${table.bpm} bpm heard, ${table.beats.length} beats, sections: ${table.sections.map((s) => `${s.kind} ${s.start.toFixed(1)}–${s.end.toFixed(1)} (${s.energy})`).join(", ")}`);
console.log("first beats", [...table.beats.slice(0, 6)].map((x) => x.toFixed(2)).join(" "), "phase", table.phase, "expected beat", (BAR / 4).toFixed(3));
