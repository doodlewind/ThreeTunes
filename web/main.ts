// The web page: every example stands on a page of its own colour while the paper strip plays Orgel's tune, and the last
// place is empty. It shows what Orgel does; making one needs the Mac app.
import * as THREE from "three/webgpu";
import { unpack, type Analysis } from "../stage/analysis.ts";
import { DEMO, standIn, type Entry } from "../stage/demo.ts";
import { loadTheme } from "../stage/load.ts";
import { partsOf } from "../stage/parts.ts";
import type { Song } from "../stage/song.ts";
import { Stage, type Play } from "../stage/stage.ts";
import { Warp } from "../stage/warp.ts";
import { FROM, SPAN, Tape } from "./tape.ts";
import { words, type Tongue } from "./words.ts";

const $ = <E extends HTMLElement>(id: string) => document.getElementById(id) as E, q = new URLSearchParams(location.search);
// ---- the players, and what colour they stand on
const DESKS: Record<string, [desk: string, ink: string]> = { lemon: ["#24493d", "#f4ecdb"], gunjou: ["#efd2b8", "#2a1d14"], yumetourou: ["#1f2b2b", "#f1e2c4"], rule: ["#2b9a9c", "#10100f"], todokanai: ["#cdd6d6", "#22201d"], yoru: ["#c9552d", "#fff1dc"], yours: ["#e6d9bd", "#2a1d14"] };
interface Place { id: string; title: string; artist: string; song: Song; clock: Times; name: { zh: string; en: string }; note: { zh: string; en: string }; source: Promise<string> | null; url: string }

/** Tune → song: eight bars of a verse, then eight of the last chorus. A place the person picked goes on from there. */
class Times extends Warp {
  private free: { from: number; at: number } | null = null;
  constructor(private readonly verse: number, private readonly chorus: number, private readonly length: number) { super([]); }
  override to(t: number) {
    const u = t - FROM;
    if (this.free) return (this.free.at + ((u - this.free.from + SPAN) % SPAN)) % this.length;
    return u < SPAN / 2 ? this.verse + u : this.chorus + u - SPAN / 2;
  }
  jump(tune: number, share: number) { this.free = { from: tune - FROM, at: share * this.length }; }
  reset() { this.free = null; }
}

let tongue: Tongue = ((): Tongue => { try { const l = localStorage.getItem("language"); if (l === "zh" || l === "en") return l; } catch { /* no storage */ } return q.get("lang") === "en" ? "en" : q.get("lang") === "zh" || /^zh|-CN$/i.test(navigator.language) ? "zh" : "en"; })();
const T = () => words[tongue];

const places: Place[] = [];
const index: (Entry & { about: { name: string; note: string } })[] = await (await fetch("themes/index.json")).json();
for (const id of Object.keys(DESKS)) {
  const e = index.find((x) => x.id === id);
  if (e) {
    const song = standIn(e), parts = song.parts!, part = parts.findLast((p) => p.start <= e.best + 0.01) ?? parts[0], first = parts.find((p) => p.kind === "verse") ?? parts[0];
    const line = song.lines.find((l) => l.start >= first.start - 0.5) ?? song.lines[0], half = SPAN / 2;
    places.push({ id, title: e.title, artist: e.artist, song, clock: new Times(Math.max(0, line.start - 1.2), Math.min(Math.max(part.start - 0.4, e.best - half * 0.7), e.duration - half - 1), e.duration), name: { zh: e.about.name, en: e.en!.name }, note: { zh: e.about.note, en: e.en!.note }, source: null, url: `themes/${id}.js` });
  } else if (id === "yours") {
    const song: Song = { ...DEMO, get title() { return T().yours; }, artist: "" }; song.parts = partsOf(DEMO.lines, DEMO.duration);
    places.push({ id, title: "", artist: "", song, clock: new Times(FROM, FROM + SPAN / 2, DEMO.duration), name: { zh: words.zh.yoursName, en: words.en.yoursName }, note: { zh: words.zh.yoursNote, en: words.en.yoursNote }, source: null, url: "themes/workbench.js" });
  }
}
const COUNT = places.length, LENGTH = COUNT * SPAN, sourceOf = (p: Place) => (p.source ??= fetch(p.url).then((r) => r.text()));

// ---- the strip and the sound
const tape = new Tape($("tape").querySelector("canvas")!, () => places.map((p) => ({ title: p.title || T().yours, artist: p.artist })));
let at = Math.max(0, places.findIndex((p) => p.id === (q.get("at") ?? location.hash.slice(1)))) * SPAN + +(q.get("t") ?? 0), playing = !matchMedia("(prefers-reduced-motion: reduce)").matches, held = false, speed = 0;
const wrap = (t: number) => ((t % LENGTH) + LENGTH) % LENGTH, here = () => Math.floor(wrap(at) / SPAN) % COUNT, tune = () => FROM + (wrap(at) % SPAN);
let audio: AudioContext | null = null, tuneData: Promise<AudioBuffer> | null = null, node: AudioBufferSourceNode | null = null, gain: GainNode | null = null, sound = false, started = { at: 0, clock: 0 };
async function start() {
  stop();
  if (!sound || !playing || held) return;
  const c = (audio ??= new AudioContext()), n = c.createBufferSource(), from = at;
  void c.resume();
  n.buffer = await (tuneData ??= fetch("tune.m4a").then((r) => r.arrayBuffer()).then((b) => c.decodeAudioData(b)));
  if (node || !sound || !playing || held) return;
  gain ??= (() => { const g = c.createGain(); g.connect(c.destination); return g; })();
  gain.gain.cancelScheduledValues(c.currentTime); gain.gain.setValueAtTime(0, c.currentTime); gain.gain.linearRampToValueAtTime(0.9, c.currentTime + 0.05);
  n.loop = true; n.loopStart = FROM; n.loopEnd = FROM + SPAN; n.connect(gain);
  void from; n.start(0, tune()); node = n; started = { at, clock: c.currentTime };
}
function stop() { node?.stop(); node?.disconnect(); node = null; }
function move(t: number) { at = wrap(t); }
function go(i: number) { move((((i % COUNT) + COUNT) % COUNT) * SPAN); speed = 0; if (!playing) { playing = true; } void start(); }
function toggle() { playing = !playing; void start(); }
$("sound").onclick = () => { sound = !sound; if (sound && !playing) playing = true; say(); void start(); };

// ---- what stands there
let shown = -1, stage: Stage | null = null, renderer: THREE.WebGPURenderer | null = null, table: Analysis | null = null, serial = 0, slide = 0, goal = 0, live = false;
const stand = $("stand"), still = $<HTMLImageElement>("still"), canvas = $<HTMLCanvasElement>("canvas"), ready = new Map<string, Promise<Play>>();
async function open(p: Place) { const fn = loadTheme(await sourceOf(p)).fn, play = stage!.make(fn, p.song, table, { clock: p.clock }); await stage!.warm(play, p.clock.to(FROM)); return play; }
async function show(i: number) {
  const n = ++serial, p = places[i], from = shown;
  shown = i; p.clock.reset();
  const way = from < 0 || from === i ? 0 : (i - from + COUNT) % COUNT <= COUNT / 2 ? -1 : 1;
  goal = way; say();
  if (way) await new Promise((r) => setTimeout(r, 330));
  if (n !== serial) return;
  live = false; still.src = `stills/${p.id}.webp`; still.style.opacity = "1"; canvas.style.opacity = "0";
  slide = -way; goal = 0;
  if (!stage) return;
  try {
    const play = await open(p);
    if (n !== serial) return play.dispose();
    stage.put(play); live = true; stage.frame(tune(), 0, playing);
    canvas.style.opacity = "1"; still.style.opacity = "0";
    void sourceOf(places[(i + 1) % COUNT]);
  } catch (e) { console.error(p.id, e); }
}
function say() {
  const p = places[Math.max(0, shown)], t = T(), root = document.documentElement;
  root.lang = tongue === "zh" ? "zh-CN" : "en"; document.title = t.title;
  root.style.setProperty("--desk", DESKS[p.id][0]); root.style.setProperty("--ink", DESKS[p.id][1]);
  for (const e of document.querySelectorAll<HTMLElement>("[data-t]")) e.textContent = (t as any)[e.dataset.t!];
  for (const e of document.querySelectorAll<HTMLElement>("[data-l]")) e.replaceChildren(...((t as any)[e.dataset.l!] as [string, string][]).map(([a, b]) => { const d = document.createElement("div"), x = document.createElement("dt"), y = document.createElement("dd"); x.textContent = a; y.textContent = b; d.append(x, y); return d; }));
  $("sound").textContent = sound ? t.mute : t.sound;
  const [b, s] = $("obi").children as unknown as HTMLElement[]; b.textContent = p.title || t.yours; s.textContent = p.artist;
  $("say").querySelector("h2")!.textContent = p.name[tongue]; $("say").querySelector("p")!.textContent = p.note[tongue]; $("yours").hidden = p.id !== "yours";
  $("list").replaceChildren(...places.map((x, i) => { const l = document.createElement("li"), k = document.createElement("button"); k.textContent = x.title || t.yours; k.onclick = () => go(i); if (i === shown) k.setAttribute("aria-current", "true"); l.append(k); return l; }));
}
$("tongue").onclick = () => { tongue = tongue === "zh" ? "en" : "zh"; try { localStorage.setItem("language", tongue); } catch { /* for this visit */ } say(); if (places[shown]?.id === "yours") void show(shown); };

// ---- hands: the strip is pulled, the player has its own button and progress line, the keyboard turns pages
let grip = { x: 0, at: 0, t: 0 };
const strip = $("tape");
strip.addEventListener("pointerdown", (e) => { strip.setPointerCapture(e.pointerId); held = true; speed = 0; grip = { x: e.clientX, at, t: performance.now() }; stop(); });
strip.addEventListener("pointermove", (e) => { if (!held) return; const now = performance.now(), was = at; at = wrap(grip.at - (e.clientX - grip.x) / tape.scale); let d = at - was; if (Math.abs(d) > LENGTH / 2) d -= Math.sign(d) * LENGTH; speed = speed * 0.6 + (d / Math.max(0.008, (now - grip.t) / 1000)) * 0.4; grip.t = now; });
const drop = () => { if (!held) return; held = false; if (performance.now() - grip.t > 80) speed = 0; if (Math.abs(speed) < 2) { speed = 0; void start(); } };
strip.addEventListener("pointerup", drop); strip.addEventListener("pointercancel", drop);
strip.addEventListener("wheel", (e) => { if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return; e.preventDefault(); stop(); at = wrap(at + e.deltaX / tape.scale); clearTimeout(rolled); rolled = setTimeout(() => void start(), 160) as unknown as number; }, { passive: false });
let rolled = 0;
addEventListener("keydown", (e) => { if (e.metaKey || e.ctrlKey || e.altKey) return; if (e.key === "ArrowRight") go(shown + 1); else if (e.key === "ArrowLeft") go(shown - 1); else if (e.key === " " && (e.target === document.body)) { e.preventDefault(); toggle(); } });
const hand = { x: 0, y: 0, inside: false, down: false }; let seeking = false;
const point = (e: PointerEvent) => { const r = canvas.getBoundingClientRect(); hand.x = ((e.clientX - r.left) / r.width) * 960 - 480; hand.y = 270 - ((e.clientY - r.top) / r.height) * 540; hand.inside = true; };
canvas.addEventListener("pointermove", (e) => { point(e); const p = stage?.play; if (!p || !live) return; if (seeking) { const s = p.along(hand.x, hand.y, true); if (s !== null) places[shown].clock.jump(tune(), s); } canvas.style.cursor = p.hit(hand.x, hand.y) ? "pointer" : ""; });
canvas.addEventListener("pointerdown", (e) => { point(e); hand.down = true; const p = stage?.play, h = live ? p?.hit(hand.x, hand.y) : null; if (h === "play") toggle(); if (h === "seek") { seeking = true; canvas.setPointerCapture(e.pointerId); places[shown].clock.jump(tune(), p!.along(hand.x, hand.y, true) ?? 0); } });
for (const n of ["pointerup", "pointercancel"] as const) canvas.addEventListener(n, () => { hand.down = false; seeking = false; });
canvas.addEventListener("pointerleave", () => { hand.inside = false; });

// ---- frames
let last = performance.now(), seen = true;
new IntersectionObserver((l) => { seen = l.at(-1)!.isIntersecting; if (seen) last = performance.now(); }).observe(document.querySelector(".hero")!);
const facts = ((globalThis as any).orgel = { frames: 0, get at() { return at; }, set at(t: number) { move(t); }, get shown() { return places[shown]?.id; }, get live() { return live; }, go, span: SPAN, count: COUNT });
function frame(now: number) {
  requestAnimationFrame(frame);
  if (!seen || document.hidden) return;
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (!held) {
    if (speed) { at = wrap(at + speed * dt); speed *= Math.exp(-dt / 0.35); if (Math.abs(speed) < 1.2) { speed = 0; void start(); } }
    else if (node) at = wrap(started.at + audio!.currentTime - started.clock);
    else if (playing) at = wrap(at + dt);
  }
  if (here() !== shown) void show(here());
  slide += (goal - slide) * (1 - Math.exp(-dt / 0.13));
  stand.style.transform = Math.abs(slide) > 0.002 ? `translateX(${(slide * 105).toFixed(2)}vw)` : "";
  tape.draw(at, $("pin").offsetLeft + 7, COUNT);
  if (stage && live) { Object.assign(stage.play!.meter.m.pointer, hand); try { stage.frame(tune(), dt, playing && !held); facts.frames++; } catch (e) { live = false; still.style.opacity = "1"; canvas.style.opacity = "0"; console.error(e); } }
}
function size() { tape.resize(); if (renderer) { renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); renderer.setSize(stand.clientWidth, stand.clientHeight, false); stage?.resize(); } }
addEventListener("resize", size);

shown = here(); say(); still.src = `stills/${places[shown].id}.webp`; size();
requestAnimationFrame(frame);
void document.fonts?.ready.then(() => say());
try {
  if (q.has("still") || !(await navigator.gpu?.requestAdapter())) throw new Error("no WebGPU");
  table = unpack(new Uint8Array(await (await fetch("tune.table")).arrayBuffer()));
  const r = new THREE.WebGPURenderer({ canvas, antialias: false, alpha: true });
  await r.init();
  renderer = r; stage = new Stage(r); size();
  const i = shown; shown = -1; await show(i);
} catch (e) { console.info(String(e)); const p = document.createElement("p"); p.dataset.t = "noGpu"; p.style.cssText = "font-size:12px;margin-top:10px"; $("say").append(p); say(); }
