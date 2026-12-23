// What plays: a recording on this computer (decoded and played by the page), another app's player (only followed), or
// the tune that comes with Orgel. All of them answer the same questions: where are we, and is it running?
import type { Analysis } from "../stage/analysis.ts";
import { HERTZ } from "../stage/deck.ts";
import { app, type Mac, type Playing } from "./services.ts";

export interface Sound {
  readonly kind: "file" | "live" | "tune";
  readonly duration: number; readonly table: Analysis | null;
  time(): number; playing(): boolean;
  play(): void; pause(): void; seek(t: number): void; volume(v: number): void; dispose(): void;
  onEnd?: () => void;
}

let audio: AudioContext | null = null;
export const context = () => (audio ??= new AudioContext());

/** In a test run nobody hears it: it is measured and ends there. */
let ear: AnalyserNode | null = null;
function end(c: AudioContext): AudioNode {
  if (!app?.tell) return c.destination;
  ear = c.createAnalyser(); ear.fftSize = 2048;
  const none = c.createGain(); none.gain.value = 0;
  ear.connect(none); none.connect(c.destination);
  return ear;
}
export function loudness(): number { if (!ear) return 0; const b = new Float32Array(2048); ear.getFloatTimeDomainData(b); return Math.sqrt(b.reduce((n, x) => n + x * x, 0) / b.length); }

/** Everything Orgel plays goes through the equaliser: a shelf at each end, bells between. */
let bands: BiquadFilterNode[] | null = null;
export function out(): AudioNode {
  const c = context();
  if (!bands) {
    bands = HERTZ.map((f, i) => { const b = c.createBiquadFilter(); b.type = i === 0 ? "lowshelf" : i === HERTZ.length - 1 ? "highshelf" : "peaking"; b.frequency.value = f; if (b.type === "peaking") b.Q.value = 1.1; b.gain.value = 0; return b; });
    bands.forEach((b, i) => b.connect(bands![i + 1] ?? end(c)));
  }
  return bands[0];
}
/** -1..1 for each band, 12 dB either way. */
export function equalise(values: number[], on: boolean) { out(); const t = context().currentTime; bands!.forEach((b, i) => b.gain.setTargetAtTime(on ? (values[i] ?? 0) * 12 : 0, t, 0.04)); }

export class Recording implements Sound {
  readonly kind: "file" | "tune"; readonly duration: number; readonly table: Analysis | null; onEnd?: () => void;
  private readonly buffer: AudioBuffer; private readonly gain: GainNode; private node: AudioBufferSourceNode | null = null;
  private at = 0; private since = 0; private readonly loop: boolean; private level = 1;
  /** `length`: longer than the recording means it goes round. */
  constructor(buffer: AudioBuffer, table: Analysis | null, length = 0) {
    const c = context();
    this.buffer = buffer; this.table = table; this.loop = length > buffer.duration + 1; this.kind = length ? "tune" : "file"; this.duration = length || buffer.duration;
    this.gain = c.createGain(); this.gain.connect(out());
  }
  time() { return this.node ? Math.min(this.duration, this.at + context().currentTime - this.since) : this.at; }
  playing() { return !!this.node; }
  play() {
    if (this.node) return;
    const c = context();
    void c.resume?.();
    if (this.at >= this.duration - 0.05) this.at = 0;
    const n = c.createBufferSource();
    n.buffer = this.buffer; n.loop = this.loop; n.connect(this.gain);
    this.gain.gain.cancelScheduledValues(c.currentTime); this.gain.gain.setValueAtTime(0.0001, c.currentTime); this.gain.gain.linearRampToValueAtTime(this.level, c.currentTime + 0.04);
    n.start(0, this.loop ? this.at % this.buffer.duration : this.at);
    this.since = c.currentTime; this.node = n;
  }
  pause() {
    const n = this.node;
    if (!n) return;
    this.at = this.time(); this.node = null;
    const c = context();
    this.gain.gain.cancelScheduledValues(c.currentTime); this.gain.gain.setValueAtTime(this.level, c.currentTime); this.gain.gain.linearRampToValueAtTime(0.0001, c.currentTime + 0.05);
    try { n.stop(c.currentTime + 0.06); } catch { /* it had ended */ }
  }
  seek(t: number) { const was = this.playing(); if (was) { const n = this.node!; this.node = null; try { n.stop(); } catch { /* ended */ } } this.at = Math.min(this.duration - 0.02, Math.max(0, t)); if (was) this.play(); }
  volume(v: number) { this.level = Math.max(0.0001, v); if (this.node) this.gain.gain.setTargetAtTime(this.level, context().currentTime, 0.03); }
  /** Call once a frame. */
  tick() { if (this.node && this.time() >= this.duration - 0.02) { this.pause(); this.at = this.duration; this.onEnd?.(); } }
  dispose() { this.pause(); const g = this.gain; setTimeout(() => g.disconnect(), 200); }
}

/** Spotify or Music plays; Orgel only knows what they say about it. */
export class Following implements Sound {
  readonly kind = "live"; readonly table = null; duration: number; onEnd?: () => void;
  private from = 0; private stamp = 0; private runs = false; private readonly now: NonNullable<Mac["now"]>;
  constructor(now: NonNullable<Mac["now"]>, first: Playing) { this.now = now; this.duration = first.duration; this.hear(first); }
  hear(p: Playing) {
    this.duration = p.duration || this.duration;
    const here = this.time();
    // Music does not say where it is: keep our own count until asked
    this.from = p.position ?? here; this.stamp = p.position === undefined ? Date.now() : p.at; this.runs = p.playing;
  }
  time() { return Math.max(0, Math.min(this.duration || Infinity, this.from + (this.runs ? (Date.now() - this.stamp) / 1000 : 0))); }
  playing() { return this.runs; }
  play() { if (!this.runs) this.toggle(); }
  pause() { if (this.runs) this.toggle(); }
  private toggle() { this.from = this.time(); this.stamp = Date.now(); this.runs = !this.runs; void this.now.toggle().catch(this.wrong); }
  seek(t: number) { this.from = t; this.stamp = Date.now(); void this.now.seek(t).catch(this.wrong); }
  volume() { /* theirs */ }
  onWrong?: (e: Error) => void;
  private wrong = (e: Error) => this.onWrong?.(e);
  dispose() { /* it goes on playing: it was playing before Orgel came */ }
}
