// What the page plays goes through ten bands, as in the app: a shelf at each end, bells between.
import { HERTZ } from "../stage/deck.ts";

let audio: AudioContext | null = null, bands: BiquadFilterNode[] | null = null;
export const context = () => (audio ??= new AudioContext());
export function out(): AudioNode {
  const c = context();
  if (!bands) {
    bands = HERTZ.map((f, i) => { const b = c.createBiquadFilter(); b.type = i === 0 ? "lowshelf" : i === HERTZ.length - 1 ? "highshelf" : "peaking"; b.frequency.value = f; if (b.type === "peaking") b.Q.value = 1.1; b.gain.value = 0; return b; });
    bands.forEach((b, i) => b.connect(bands![i + 1] ?? c.destination));
  }
  return bands[0];
}
/** -1..1 for each band, 12 dB either way. */
export function equalise(values: number[], on: boolean) { out(); const t = context().currentTime; bands!.forEach((b, i) => b.gain.setTargetAtTime(on ? (values[i] ?? 0) * 12 : 0, t, 0.04)); }
