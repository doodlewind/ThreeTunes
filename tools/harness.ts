// The page tools/shots.ts drives: one theme, one song, pictures at given times.
import * as THREE from "three/webgpu";
import { outline, Stage } from "../stage/stage.ts";
import { cutOut, onDesk } from "../stage/desk.ts";
import { portrait, type Portrait } from "../stage/portrait.ts";
import { loadTheme } from "../stage/load.ts";
import { unpack } from "../stage/analysis.ts";
import type { Song } from "../stage/song.ts";

const errors: string[] = [];
for (const k of ["error", "warn"] as const) { const f = console[k].bind(console); console[k] = (...a: unknown[]) => { if (k === "error" || /WGSL|shader|pipeline|THREE\.(TSL|Node|WebGPU)/i.test(String(a[0]))) errors.push(a.map(String).join(" ").slice(0, 900)); f(...a); }; }
const canvas = document.querySelector("canvas")!;
let stage: Stage;
const ready = (async () => {
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: false, alpha: true });
  renderer.setPixelRatio(+(new URLSearchParams(location.search).get("dpr") ?? 1.5));
  renderer.setSize(960, 540, false);
  await renderer.init();
  (renderer.backend as any).device?.addEventListener("uncapturederror", (e: any) => errors.push(String(e.error?.message).slice(0, 900)));
  stage = new Stage(renderer);
})();

(globalThis as any).run = async (source: string, song: Song, table: number[] | null, cover: string | null, times: number[], bare = false, w = 960, h = 540) => {
  await ready;
  errors.length = 0;
  const shots: string[] = [];
  let cut: Portrait | null = null;
  const notes = new Set<string>();
  let ms = 0, frames = 0, gpu = 0;
  try {
    const img = cover ? await createImageBitmap(await (await fetch(cover)).blob()) : null;
    const play = stage.open(loadTheme(source).fn, song, table ? unpack(Uint8Array.from(table)) : null, { cover: img });
    for (const [k, t] of times.entries()) {
      for (let f = 72; f >= 0; f--) {
        const a = performance.now();
        stage.frame(t - f / 30, 1 / 30, true);
        ms += performance.now() - a; frames++;
        if (f % 12 === 0) await new Promise((r) => setTimeout(r, 0));
      }
      const px = await stage.shot(w, h);
      if (bare) cut = await portrait(stage);
      shots.push(onDesk(px, w, h, k % 2 === 1).toDataURL("image/jpeg", 0.9));
      for (const n of [...play.notes(), ...outline(px, w, h)]) notes.add(`at ${t.toFixed(1)} s: ${n}`);
    }
    const queue = (stage.renderer.backend as any).device.queue, t = times.at(-1)!;
    await queue.onSubmittedWorkDone();
    const a = performance.now();
    for (let k = 0; k < 20; k++) stage.frame(t + k / 60, 1 / 60, true);
    await queue.onSubmittedWorkDone();
    gpu = (performance.now() - a) / 20;
  } catch (e) { errors.push(String((e as Error).stack ?? e).slice(0, 1500)); }
  return { shots, cut, errors: [...new Set(errors)], notes: [...notes], ms: ms / Math.max(1, frames), gpu };
};

/** The whole stage at one moment on nothing, as the web page shows it before (or without) the live one. */
(globalThis as any).still = async (source: string, song: Song, table: number[], t: number, w: number, h: number) => {
  await ready;
  const play = stage.open(loadTheme(source).fn, song, unpack(Uint8Array.from(table)), {});
  await stage.warm(play, t);
  for (let f = 90; f >= 0; f--) { stage.frame(t - f / 30, 1 / 30, true); if (f % 12 === 0) await new Promise((r) => setTimeout(r, 0)); }
  return cutOut(await stage.shot(w, h), w, h).toDataURL("image/webp", 0.86);
};

/** A moving piece of it on a desk: `count` frames from `from` on, handed over in small parcels (tools/reel.ts). */
let going: { play: unknown; t: number } | null = null;
(globalThis as any).clip = async (o: { source: string; song: Song; table: number[]; from: number } | null, count: number, fps: number, dark: boolean, w: number, h: number) => {
  await ready;
  if (o) {
    const play = stage.open(loadTheme(o.source).fn, o.song, unpack(Uint8Array.from(o.table)), {});
    await stage.warm(play, o.from);
    going = { play, t: o.from - 2 };
    while (going.t < o.from) { stage.frame(going.t, 1 / 30, true); going.t += 1 / 30; await new Promise((r) => setTimeout(r, 0)); }
  }
  const out: string[] = [];
  for (let i = 0; i < count; i++) { stage.frame(going!.t, 1 / fps, true); going!.t += 1 / fps; out.push(onDesk(await stage.shot(w, h), w, h, dark).toDataURL("image/jpeg", 0.93)); }
  return { frames: out, errors: [...new Set(errors)] };
};
