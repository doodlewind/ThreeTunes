// The stage of the app: the one page that runs in it, on ThreeRT. It draws the theme or the player it is told to show,
// at the time the sound has, and says what a hand did on it. It knows no files, no songs and no web: a theme that somebody
// else wrote runs in here, and there is nothing in reach.
//
//   from the app (core/app.ts)                       to it
//   show { n, piece, source, song, table, cover, …}  ready
//   deck { deck }   clock { t, playing }             shown { n, ok, error }   stopped { n, error }
//   table { table }                                  order { order }   seek { p }   slide { value, x, done }   pick { row }   memo { memo }
//   try, portrait { n, source, … }   untry { n }     tried { n, tried }   portrait { n, portrait }
import * as THREE from "three/webgpu";
import { unpack, type Analysis } from "../stage/analysis.ts";
import { Deck, type Host } from "../stage/deck.ts";
import { loadTheme, errorText, type Loaded } from "../stage/load.ts";
import { sleeve } from "../stage/sleeve.ts";
import type { Song } from "../stage/song.ts";
import { Stage, type Play } from "../stage/stage.ts";
import { Warp } from "../stage/warp.ts";
import { Shape } from "./shape.ts";
import { Trial } from "./trial.ts";

interface Show { n: number; piece: string; source: string; song: Song; table: string | null; cover: string | null; sleeve?: boolean; clock: [number, number][] | null; player: boolean; memo: Record<string, any> | null; t: number; playing: boolean }
const rt = (globalThis as any).ThreeRT, widget = rt.widget, say = (m: object) => rt.host.post(m);
const why = (e: unknown) => errorText(e).slice(0, 900);

const canvas = document.body.appendChild(document.createElement("canvas"));
const renderer = new THREE.WebGPURenderer({ canvas, antialias: false, alpha: true });
renderer.setPixelRatio(devicePixelRatio);
renderer.setSize(innerWidth, innerHeight, false);
await renderer.init();
const stage = new Stage(renderer), shape = new Shape(stage, widget), deck = new Deck();
addEventListener("resize", () => { renderer.setPixelRatio(devicePixelRatio); renderer.setSize(innerWidth, innerHeight, false); stage.resize(); wake(); });
widget.frameRate(60);

// ---- What the app sends beside the messages: files at addresses that only this page can open

const bytes = async (url: string) => { const r = await fetch(url); if (!r.ok) throw new Error(`${url.split("/").pop()} is missing`); return r.arrayBuffer(); };
/** The last few of each kind: a song comes back, a theme opens again. */
function keep<T>(most: number, load: (url: string) => Promise<T>) {
  const have = new Map<string, Promise<T>>();
  return (url: string) => { const h = have.get(url) ?? load(url); have.delete(url); have.set(url, h); h.catch(() => have.delete(url)); if (have.size > most) have.delete(have.keys().next().value!); return h; };
}
const tableOf = keep(3, async (u): Promise<Analysis | null> => unpack(new Uint8Array(await bytes(u))));
const coverOf = keep(3, async (u): Promise<ImageBitmap | null> => { const b = await bytes(u); return createImageBitmap(new Blob([b], { type: new Uint8Array(b)[0] === 0x89 ? "image/png" : "image/jpeg" })).catch(() => null); });
const gone = () => null;
let own: HTMLCanvasElement | null = null;

// ---- The theme

let turn = 0, now: Show | null = null, loaded: { piece: string; theme: Loaded } | null = null, looks = "";
/** What the song was found to have after it had begun (its table): also for a theme that is not on the stage yet. */
let heard: { n: number; table: Analysis } | null = null;
/** What is shown stays until the next is ready. */
async function show(m: Show) {
  const n = (turn = m.n), c = { t: m.t, at: performance.now(), playing: m.playing };
  // The theme of another song has nothing to do with this one's time and words: it waits where it is. (A player goes along.)
  if (now && !now.player && (now.song.title !== m.song.title || now.song.artist !== m.song.artist)) { clock = { t: time(), at: c.at, playing: false }; coming = c; }
  else { clock = c; coming = null; }
  let next: Play | null = null;
  try {
    const [theme, table, cover] = await Promise.all([loaded?.piece === m.piece ? loaded.theme : fetch(m.source).then((r) => { if (!r.ok) throw new Error("the theme's file is missing"); return r.text(); }).then(loadTheme), m.table ? tableOf(m.table).catch(gone) : null, m.cover ? coverOf(m.cover).catch(gone) : m.sleeve ? (own ??= sleeve()) : null]);
    if (n !== turn) return;
    loaded = { piece: m.piece, theme };
    next = stage.make(theme.fn, m.song, table, { cover, clock: m.clock ? new Warp(m.clock) : null, ...(m.player ? { deck, memo: m.memo ?? {} } : {}) });
    await stage.warm(next, time(coming ?? clock, m));
    if (n !== turn) return next.dispose();
    if (looks !== m.piece) stage.fade = 0; // the same player with another song does not come in anew
    looks = m.piece; now = m;
    if (coming) { clock = coming; coming = null; }
    if (heard?.n === n) next.meter.table = heard.table;
    stage.put(next);
    if (m.player) toView();
    say({ op: "shown", n, ok: true });
    wake();
  } catch (e) { if (stage.play !== next) next?.dispose(); if (n !== turn) return; console.warn("theme failed:", why(e)); say({ op: "shown", n, ok: false, error: why(e) }); }
}

// ---- The time, and when to draw

let clock = { t: 0, at: 0, playing: false };
/** The time of the song whose theme is not ready yet, while another song's is on the stage. */
let coming: typeof clock | null = null;
const time = (c = clock, m = now) => { const t = c.t + (c.playing ? (performance.now() - c.at) / 1000 : 0), d = m?.clock ? Infinity : m?.song.duration || Infinity; return Math.max(0, Math.min(d, t)); };
/** Until when it draws although nothing plays: what was moving comes to rest, then the page does. */
let until = 0, asked = false, last = performance.now(), told = 0;
function wake(seconds = 4) { until = Math.max(until, performance.now() + seconds * 1000); if (!asked) { asked = true; last = performance.now(); requestAnimationFrame(frame); } }
function frame() {
  asked = false;
  const t0 = performance.now(), dt = Math.min(0.1, (t0 - last) / 1000), p = stage.play;
  last = t0;
  goal = Math.min(goal, lowest());
  deck.scroll += (goal - deck.scroll) * (1 - Math.exp(-dt / 0.09)); if (Math.abs(goal - deck.scroll) < 0.002) deck.scroll = goal;
  if (p) {
    Object.assign(p.meter.m.pointer, at);
    stage.fade += (1 - stage.fade) * (1 - Math.exp(-dt / 0.25));
    try {
      const held = p.held?.name === "seek" ? p.held.value : null, t = held === null ? time() : p.clock ? p.clock.from(held * p.song.duration) : held * p.song.duration;
      stage.frame(t, dt, clock.playing);
    } catch (e) { console.warn("theme stopped:", why(e)); stage.close(); looks = ""; say({ op: "stopped", n: now?.n, error: why(e) }); }
    if (t0 - told > 130) { told = t0; shape.tell(); }
  }
  if (clock.playing || t0 < until || p?.held || p?.kit.baking) { asked = true; requestAnimationFrame(frame); }
}

// ---- The list of a player, and the hand

let goal = 0;
const seen = () => { const r = now?.player ? stage.play?.kit.controls_.rows : null; return r ? r.h / r.row : 8; }, lowest = () => Math.max(0, deck.list.length - Math.floor(seen()));
/** The row that plays comes into view. */
function toView() { const n = seen(), i = deck.at; if (i >= 0 && (i < goal || i > goal + n - 1)) goal = i - n / 2 + 0.5; goal = Math.max(0, Math.min(lowest(), goal)); }

const at = { x: 0, y: 0, down: false, inside: false };
const place = (e: PointerEvent) => { at.x = e.clientX * (960 / innerWidth) - 480; at.y = 270 - e.clientY * (540 / innerHeight); at.inside = true; wake(2); };
const host: Host = { order: (order) => say({ op: "order", order }), seek: (p) => say({ op: "seek", p }), slide: (value, x) => say({ op: "slide", value, x }), pick: (row) => say({ op: "pick", row }) };
addEventListener("pointermove", (e) => { place(e); stage.play?.drag(at.x, at.y, host); });
addEventListener("pointerdown", (e) => { place(e); at.down = true; if (stage.play?.down(at.x, at.y)) stage.play.drag(at.x, at.y, host); });
addEventListener("pointerup", (e) => {
  place(e); at.down = false;
  const p = stage.play, h = p?.held;
  if (!p || !h) return;
  p.up(at.x, at.y, host);
  if (h.value !== null && h.name !== "seek") say({ op: "slide", value: h.name, x: h.value, done: true });
  if (now?.player) say({ op: "memo", memo: p.kit.memo });
});
addEventListener("wheel", (e) => { const r = now?.player ? stage.play?.kit.controls_.rows : null; if (r) { goal = Math.max(0, Math.min(lowest(), goal + e.deltaY / r.row)); wake(2); } });
widget.on("hover", (over: boolean) => { if (!over) at.inside = false; wake(2); });
widget.on("change", (c: { pinned: boolean }) => { deck.pinned = c.pinned; wake(1); });
deck.pinned = widget.pinned;

// ---- Themes that are being made

const trials = new Map<number, Promise<Trial>>();
const trial = (m: { n: number; song: Song; table: string | null; cover: string | null }) => { let t = trials.get(m.n); if (!t) trials.set(m.n, (t = Promise.all([m.table ? tableOf(m.table).catch(gone) : null, m.cover ? coverOf(m.cover).catch(gone) : null]).then(([table, cover]) => new Trial(renderer, m.song, table, cover)))); return t; };

rt.host.onMessage((m: any) => {
  switch (m.op) {
    case "show": return void show(m);
    case "deck": { const moved = m.deck.at !== deck.at || m.deck.list.length !== deck.list.length; Object.assign(deck, m.deck); deck.touch(); if (moved) toView(); return wake(2); }
    case "clock": { const c = { t: m.t, at: performance.now(), playing: m.playing }; if (coming) coming = c; else clock = c; return wake(); }
    case "table": { const n = turn; return void tableOf(m.table).then((table) => { if (n !== turn || !table) return; heard = { n, table }; if (now?.n === n && stage.play) stage.play.meter.table = table; wake(2); }, gone); }
    case "try": return void trial(m).then((t) => t.try(m.source, m.times)).then((tried) => say({ op: "tried", n: m.n, tried }));
    case "portrait": return void trial(m).then((t) => t.portrait(m.source, m.t)).then((portrait) => say({ op: "portrait", n: m.n, portrait }), () => say({ op: "portrait", n: m.n, portrait: null }));
    case "untry": return void trials.get(m.n)?.then((t) => { trials.delete(m.n); t.dispose(); });
    // for checks (tools/try.ts): where the controls are
    case "where": { const c = stage.play?.kit.controls_; return say({ op: "where", piece: looks, baking: !!stage.play?.kit.baking, buttons: Object.fromEntries((c?.buttons ?? []).map((b) => [b.name ?? String(b.do), [Math.round(b.x + 480), Math.round(270 - b.y)]])), play: c?.play ? [Math.round(c.play.x + 480), Math.round(270 - c.play.y)] : null }); }
  }
});
say({ op: "ready" });
