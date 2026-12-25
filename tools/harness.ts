// The page tools/shots.ts drives: one theme, one song, pictures at given times.
import * as THREE from "three/webgpu";
import { outline, Stage } from "../stage/stage.ts";
import { cutOut, onDesk } from "../stage/desk.ts";
import { portrait, type Portrait } from "../stage/portrait.ts";
import { loadTheme } from "../stage/load.ts";
import { unpack } from "../stage/analysis.ts";
import type { Song } from "../stage/song.ts";
import { Deck, DEMO_LIST } from "../stage/deck.ts";
import { sleeve } from "../stage/sleeve.ts";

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

(globalThis as any).run = async (source: string, song: Song, table: number[] | null, cover: string | null, times: number[], bare = false, scale = 1, w = 960, h = 540) => {
  await ready;
  errors.length = 0;
  const shots: string[] = [];
  let cut: Portrait | null = null;
  const notes = new Set<string>();
  let ms = 0, frames = 0, gpu = 0;
  try {
    const img = cover ? await createImageBitmap(await (await fetch(cover)).blob()) : null;
    const play = stage.open(loadTheme(source).fn, song, table ? unpack(Uint8Array.from(table)) : null, { cover: img });
    await stage.bake(play);
    for (const [k, t] of times.entries()) {
      for (let f = 72; f >= 0; f--) {
        const a = performance.now();
        stage.frame(t - f / 30, 1 / 30, true);
        ms += performance.now() - a; frames++;
        if (f % 12 === 0) await new Promise((r) => setTimeout(r, 0));
      }
      const px = await stage.shot(w, h);
      if (bare) cut = await portrait(stage, cut?.box);
      const big = scale === 1 ? px : await stage.shot(w * scale, h * scale);
      shots.push(onDesk(big, w * scale, h * scale, k % 2 === 1).toDataURL("image/jpeg", 0.9));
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

/** What a player gets beside the song: a list, and the sleeve of ThreeTunes' tune. */
const forPlayer = async (deck: Record<string, any> | null) => (deck ? { deck: Object.assign(new Deck(), deck), cover: await createImageBitmap(sleeve()), memo: {} } : {});

/** The whole stage at one moment on nothing, as the web page shows it before (or without) the live one. */
(globalThis as any).still = async (source: string, song: Song, table: number[], t: number, w: number, h: number, deck: Record<string, any> | null = null) => {
  await ready;
  const play = stage.open(loadTheme(source).fn, song, unpack(Uint8Array.from(table)), await forPlayer(deck));
  await stage.warm(play, t); await stage.bake(play);
  for (let f = 90; f >= 0; f--) { stage.frame(t - f / 30, 1 / 30, true); if (f % 12 === 0) await new Promise((r) => setTimeout(r, 0)); }
  return cutOut(await stage.shot(w, h), w, h).toDataURL("image/webp", 0.86);
};

/** A moving piece of it on a desk: `count` frames from `from` on, handed over in small parcels (tools/reel.ts). */
let going: { play: unknown; t: number } | null = null;
(globalThis as any).clip = async (o: { source: string; song: Song; table: number[]; from: number; deck?: Record<string, any> | null } | null, count: number, fps: number, dark: boolean, w: number, h: number) => {
  await ready;
  if (o) {
    const play = stage.open(loadTheme(o.source).fn, o.song, unpack(Uint8Array.from(o.table)), await forPlayer(o.deck ?? null));
    await stage.warm(play, o.from); await stage.bake(play);
    going = { play, t: o.from - 2 };
    while (going.t < o.from) { stage.frame(going.t, 1 / 30, true); going.t += 1 / 30; await new Promise((r) => setTimeout(r, 0)); }
  }
  const out: string[] = [];
  for (let i = 0; i < count; i++) { stage.frame(going!.t, 1 / fps, true); going!.t += 1 / fps; out.push(onDesk(await stage.shot(w, h), w, h, dark).toDataURL("image/jpeg", 0.93)); }
  return { frames: out, errors: [...new Set(errors)] };
};

/** A player in the states it has to look right in. `states`: the deck's values, when it is, whether it plays, and what is held or pointed at. */
export interface State { deck: Record<string, any>; t: number; playing: boolean; press?: string; hover?: string; row?: number; song?: "none" | "wordless"; list?: number; memo?: Record<string, any>; click?: [number, number][] }
(globalThis as any).runPlayer = async (source: string, song: Song, table: number[], states: State[], bare = false) => {
  await ready;
  errors.length = 0;
  const shots: string[] = [], notes = new Set<string>(), sound = unpack(Uint8Array.from(table)), art = await createImageBitmap(sleeve());
  let cut: Portrait | null = null, ms = 0, frames = 0, gpu = 0;
  try {
    const theme = loadTheme(source);
    for (const [k, s] of states.entries()) {
      const deck = Object.assign(new Deck(), { list: DEMO_LIST.slice(0, s.list ?? 12), at: 0 }, s.deck), none = s.song === "none";
      const what: Song = none ? { id: "", title: "", artist: "", album: "", duration: 0, lines: [] } : { ...song, title: deck.track?.title ?? song.title, artist: deck.track?.artist ?? song.artist, lines: s.song ? [] : song.lines };
      const play = stage.open(theme.fn, what, none || s.song === "wordless" ? null : sound, { cover: none ? null : art, deck, memo: s.memo ?? {} });
      await stage.bake(play);
      const c = play.kit;
      for (let f = 60; f >= 0; f--) {
        const a = performance.now(), at = controlAt(c, s.press ?? s.hover, s.row ?? -1);
        Object.assign(play.meter.m.pointer, at ? { ...at, inside: true, down: !!s.press } : { inside: false, down: false });
        if (f === 24) for (const [x, y] of s.click ?? []) { play.down(x, y); play.up(x, y, { order() {}, seek() {}, slide() {}, pick() {} }); }
        if (f === 12 && s.press && at) play.down(at.x, at.y);
        stage.frame(none ? 0 : Math.max(0, s.t - f / 30), 1 / 30, s.playing);
        ms += performance.now() - a; frames++;
        if (f % 12 === 0) await new Promise((r) => setTimeout(r, 0));
      }
      const px = await stage.shot(960, 540);
      if (bare) cut = await portrait(stage);
      shots.push(onDesk(px, 960, 540, k % 2 === 1).toDataURL("image/jpeg", 0.92));
      for (const n of [...play.notes(), ...outline(px, 960, 540), ...missing(c)]) notes.add(`state ${k}: ${n}`);
    }
    const queue = (stage.renderer.backend as any).device.queue;
    await queue.onSubmittedWorkDone();
    const a = performance.now();
    for (let k = 0; k < 20; k++) stage.frame(20 + k / 60, 1 / 60, true);
    await queue.onSubmittedWorkDone();
    gpu = (performance.now() - a) / 20;
  } catch (e) { errors.push(String((e as Error).stack ?? e).slice(0, 1500)); }
  return { shots, cut, errors: [...new Set(errors)], notes: [...notes], ms: ms / Math.max(1, frames), gpu };
};
type K = import("../stage/kit.ts").Kit;
function controlAt(k: K, name: string | undefined, row: number): { x: number; y: number } | null {
  const c = k.controls_;
  if (!name) return null;
  if (name === "play" && c.play) return { x: c.play.x, y: c.play.y };
  if (name === "rows" && c.rows) return { x: c.rows.x, y: c.rows.y + c.rows.h / 2 - (row - k.deck.scroll + 0.5) * c.rows.row };
  const b = c.buttons?.find((b) => (b.name ?? b.do) === name);
  if (b) return { x: b.x, y: b.y };
  const s = c.sliders?.find((s) => s.value === name);
  return s ? { x: (s.from[0] + s.to[0]) / 2, y: (s.from[1] + s.to[1]) / 2 } : null;
}
/** What a player must have and has not. */
function missing(k: K): string[] {
  const c = k.controls_, have = new Set((c.buttons ?? []).map((b) => b.do)), out: string[] = [];
  if (c.play) have.add("play");
  for (const o of ["play", "prev", "next", "songs", "themes", "close"] as const) if (!have.has(o)) out.push(`no "${o}" button is registered`);
  if (!c.sliders?.some((s) => s.value === "volume")) out.push("no volume slider is registered");
  if (!c.rows && k.deck.list.length) out.push("no rows are registered: the list cannot be used");
  if (k.deck.offer?.action && !have.has("offer")) out.push("the app's offer has an action, but no \"offer\" button is registered");
  for (const b of c.buttons ?? []) if (("r" in b ? b.r * 2 : Math.min(b.w, b.h)) < 14) out.push(`the button "${b.name ?? (typeof b.do === "string" ? b.do : "?")}" is smaller than 14 px`);
  return out;
}
