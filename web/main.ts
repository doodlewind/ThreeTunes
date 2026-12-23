// The web page: one theme after the other on a plain sweep. Scrolling goes through each song, so what a theme makes in
// its song is made under the reader's hand; when the hand rests, the song goes on by itself. It shows what Orgel does;
// making a theme needs the Mac app.
import * as THREE from "three/webgpu";
import { unpack, type Analysis } from "../stage/analysis.ts";
import { BAR, DEMO, standIn, type Entry } from "../stage/demo.ts";
import { loadTheme } from "../stage/load.ts";
import { partsOf } from "../stage/parts.ts";
import type { Song } from "../stage/song.ts";
import { Stage, type Play } from "../stage/stage.ts";
import { backdrop, sweep } from "../stage/tint.ts";
import { Warp } from "../stage/warp.ts";
import { words, type Tongue } from "./words.ts";

const $ = <E extends HTMLElement>(id: string) => document.getElementById(id) as E, q = new URLSearchParams(location.search);
const make = (tag: string, text = "", name = "") => { const e = document.createElement(tag); e.textContent = text; if (name) e.className = name; return e; };
const still0 = matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Orgel's tune plays round and round; the theme is wherever the reader is in its song. */
class Hand extends Warp { t = 0; constructor() { super([]); } override to() { return this.t; } }
interface Place { id: string; file: string; title: string; artist: string; song: Song; hand: Hand; about: { name: string; note: string; palette: string[] }; en: { name: string; note: string }; box: Entry["box"]; source: Promise<string> | null }

let tongue: Tongue = ((): Tongue => { try { const l = localStorage.getItem("language"); if (l === "zh" || l === "en") return l; } catch { /* no storage */ } return q.get("lang") === "en" ? "en" : q.get("lang") === "zh" || /^zh|-CN$/i.test(navigator.language) ? "zh" : "en"; })();
const T = () => words[tongue];

const FIRST = "gunjou", index: (Entry & { about: Place["about"] })[] = await (await fetch("themes/index.json")).json();
const own: Song = { ...DEMO, get title() { return T().yours; }, artist: "" }; own.parts = partsOf(DEMO.lines, DEMO.duration);
const places: Place[] = [...index].sort((a, b) => +(b.id === FIRST) - +(a.id === FIRST)).map((e) => e.id === "workbench"
  ? { id: "yours", file: e.id, title: "", artist: "", song: own, hand: new Hand(), about: { ...e.about, name: words.zh.yoursName, note: words.zh.yoursNote }, en: { name: words.en.yoursName, note: words.en.yoursNote }, box: e.box, source: null }
  : { id: e.id, file: e.id, title: e.title, artist: e.artist, song: standIn(e), hand: new Hand(), about: e.about, en: e.en!, box: e.box, source: null });
const COUNT = places.length, sourceOf = (p: Place) => (p.source ??= fetch(`themes/${p.file}.js`).then((r) => r.text()));

// ---- where the reader is: each theme has SCREENS heights of the page
const SCREENS = 2.4, BEGIN = 0.26, show = $("show"), high = () => innerHeight * SCREENS;
const long = () => { show.style.height = `${COUNT * SCREENS * 100 + 100}vh`; };
const deep = () => Math.max(0, Math.min(COUNT - 1e-4, scrollY / high())), here = () => Math.floor(deep());
/** seconds into the song, for a place on the page: the first look already shows something */
const wanted = (p: Place) => (BEGIN + (1 - BEGIN) * Math.min(1, (deep() % 1) * 1.12)) * p.song.duration;
const goto = (i: number, share = 0, smooth = true) => scrollTo({ top: (i + Math.min(0.999, share)) * high() + 2, behavior: smooth && !still0 && Math.abs(i - deep()) < 1.5 ? "smooth" : "instant" });

// ---- the tune
const FROM = 2 * BAR, SPAN = 16 * BAR;
let playing = !still0, sound = false, audio: AudioContext | null = null, data: Promise<AudioBuffer> | null = null, node: AudioBufferSourceNode | null = null, tune = FROM, begun = 0;
async function play() {
  node?.stop(); node?.disconnect(); node = null;
  if (!sound || !playing || document.hidden) return;
  const c = (audio ??= new AudioContext()); void c.resume();
  const b = await (data ??= fetch("tune.m4a").then((r) => r.arrayBuffer()).then((x) => c.decodeAudioData(x)));
  if (node || !sound || !playing) return;
  const g = c.createGain(), n = c.createBufferSource(); g.gain.setValueAtTime(0, c.currentTime); g.gain.linearRampToValueAtTime(0.9, c.currentTime + 0.05); g.connect(c.destination);
  n.buffer = b; n.loop = true; n.loopStart = FROM; n.loopEnd = FROM + SPAN; n.connect(g); n.start(0, tune); node = n; begun = c.currentTime - (tune - FROM);
}
document.addEventListener("visibilitychange", () => void play());
$("sound").onclick = () => { sound = !sound; if (sound) playing = true; say(); void play(); };
const toggle = () => { playing = !playing; void play(); };

// ---- what stands there
let shown = -1, stage: Stage | null = null, renderer: THREE.WebGPURenderer | null = null, table: Analysis | null = null, serial = 0, live = false, added = 0, from = 0, top = 0;
const stand = $("stand"), text = $("say"), still = $<HTMLImageElement>("still"), canvas = $<HTMLCanvasElement>("canvas"), backs = [...document.querySelectorAll<HTMLElement>(".back")];
async function put(i: number) {
  const n = ++serial, p = places[i], first = shown < 0;
  shown = i; live = false; added = 0;
  stand.classList.add("away"); text.classList.add("away");
  backs[1].style.background = backs[0].style.background; backs[1].style.transition = "none"; backs[1].style.opacity = "1"; backs[0].style.background = sweep(p.about.palette);
  requestAnimationFrame(() => { backs[1].style.transition = ""; backs[1].style.opacity = "0"; });
  if (!first) await new Promise((r) => setTimeout(r, 240));
  if (n !== serial) return;
  say();
  stand.style.setProperty("--l", `${p.box[0] / 9.6 + 4}%`); stand.style.setProperty("--r", `${100 - p.box[2] / 9.6 + 4}%`); stand.style.setProperty("--b", `${p.box[3] / 5.4}%`);
  text.classList.remove("away");
  if (!stage) { still.src = `stills/${p.id}.webp`; stand.classList.remove("away"); return; }
  try {
    const made = stage.make(loadTheme(await sourceOf(p)).fn, p.song, table, { clock: p.hand });
    // it makes its way to where the reader is before their eyes
    from = p.hand.t = Math.max(0, wanted(p) - 0.2 * p.song.duration);
    await stage.warm(made, tune);
    if (n !== serial) return made.dispose();
    stage.put(made); live = true; still.hidden = true; canvas.hidden = false; stage.frame(tune, 0, playing);
    stand.classList.remove("away");
    if (i + 1 < COUNT) void sourceOf(places[i + 1]);
  } catch (e) { console.error(p.id, e); still.hidden = false; canvas.hidden = true; still.src = `stills/${p.id}.webp`; stand.classList.remove("away"); }
}
function say() {
  const i = Math.max(0, shown), p = places[i], t = T(), root = document.documentElement, about = tongue === "zh" ? p.about : p.en;
  root.lang = tongue === "zh" ? "zh-CN" : "en"; document.title = t.title;
  for (const e of document.querySelectorAll<HTMLElement>("[data-t]")) e.textContent = (t as any)[e.dataset.t!];
  for (const e of document.querySelectorAll<HTMLElement>("[data-l]")) e.replaceChildren(...((t as any)[e.dataset.l!] as [string, string][]).map(([a, b]) => { const d = make("div"); d.append(make("dt", a), make("dd", b)); return d; }));
  $("sound").textContent = sound ? t.mute : t.sound;
  const link = (name: string, href: string, label: string) => { const a = make("a", label, name) as HTMLAnchorElement; a.href = href; return a; };
  const both = () => { const d = make("div", "", "do"); d.append(link("go", "https://threert.dev/download/", t.getLong), link("soft", "threert://github.com/doodlewind/orgel", t.have)); return d; };
  if (i === 0) text.replaceChildren(make("h1", t.h), make("p", t.p, "note"), both(), make("p", t.first(about.name, p.title), "fine"));
  else if (p.id === "yours") text.replaceChildren(make("h2", about.name), make("p", about.note, "note"), both());
  else { const s = make("p", "", "song"); s.append(make("b", p.title), p.artist); text.replaceChildren(s, make("h2", about.name), make("p", about.note, "note")); }
  if (!stage && ready) text.append(make("p", t.noGpu, "fine"));
  $("tiles").replaceChildren(...places.map((x, k) => {
    const l = make("li"), b = make("button") as HTMLButtonElement, pic = make("i"), img = new Image(); img.src = `stills/${x.id}-small.webp`; img.alt = "";
    pic.style.background = backdrop(x.about.palette); pic.append(img, make("u")); b.append(pic, make("span", x.title || t.yours)); b.onclick = () => goto(k); if (k === i) b.setAttribute("aria-current", "true");
    l.append(b); return l;
  }));
}
$("tongue").onclick = () => { tongue = tongue === "zh" ? "en" : "zh"; try { localStorage.setItem("language", tongue); } catch { /* for this visit */ } say(); if (places[shown]?.id === "yours") void put(shown); };

// ---- hands: the player has its own button and progress line, the keyboard turns pages
addEventListener("keydown", (e) => { if (e.metaKey || e.ctrlKey || e.altKey) return; if (e.key === "ArrowRight") goto(Math.min(COUNT - 1, shown + 1)); else if (e.key === "ArrowLeft") goto(Math.max(0, shown - 1)); });
const hand = { x: 0, y: 0, inside: false, down: false }; let seeking = false;
const point = (e: PointerEvent) => { const r = canvas.getBoundingClientRect(); hand.x = ((e.clientX - r.left) / r.width) * 960 - 480; hand.y = 270 - ((e.clientY - r.top) / r.height) * 540; hand.inside = true; };
const seek = (loose: boolean) => { const s = stage!.play!.along(hand.x, hand.y, loose); if (s !== null) { goto(shown, Math.max(0, (s - BEGIN) / (1 - BEGIN)) / 1.12, false); added = s < BEGIN ? (s - BEGIN) * places[shown].song.duration : 0; top = scrollY; } };
canvas.addEventListener("pointermove", (e) => { point(e); const p = stage?.play; if (!p || !live) return; if (seeking) seek(true); canvas.style.cursor = p.hit(hand.x, hand.y) ? "pointer" : ""; });
canvas.addEventListener("pointerdown", (e) => { point(e); hand.down = true; const h = live ? stage!.play!.hit(hand.x, hand.y) : null; if (h === "play") toggle(); if (h === "seek") { seeking = true; canvas.setPointerCapture(e.pointerId); seek(true); } });
for (const n of ["pointerup", "pointercancel"] as const) canvas.addEventListener(n, () => { hand.down = false; seeking = false; });
canvas.addEventListener("pointerleave", () => { hand.inside = false; });

// ---- frames
let last = performance.now(), seen = true, ready = false;
new IntersectionObserver((l) => { seen = l.at(-1)!.isIntersecting; last = performance.now(); }).observe(show);
const facts = ((globalThis as any).orgel = { frames: 0, count: COUNT, goto, get shown() { return places[shown]?.id; }, get live() { return live; }, get t() { return places[shown]?.hand.t; }, get playing() { return playing; } });
function frame(now: number) {
  requestAnimationFrame(frame);
  if (!seen || document.hidden) { last = now; return; }
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  tune = node ? FROM + ((audio!.currentTime - begun) % SPAN) : playing ? FROM + ((tune - FROM + dt) % SPAN) : tune;
  if (Math.abs(scrollY - top) > 1) { if (!seeking) added = 0; top = scrollY; } else if (playing) added += dt;
  if (here() !== shown) void put(here());
  if (!stage || !live) return;
  const p = places[shown], to = Math.min(p.song.duration - 0.05, Math.max(0, wanted(p) + added)), way = to - from;
  // small steps are the song going on; large ones are run through quickly, so that one sees it being made
  from = Math.abs(way) < 0.4 ? to : from + way * (1 - Math.exp(-dt / 0.32));
  p.hand.t = from;
  Object.assign(stage.play!.meter.m.pointer, hand);
  const line = $("tiles").querySelector<HTMLElement>("[aria-current] u"); if (line) line.style.width = `${((from / p.song.duration) * 100).toFixed(1)}%`;
  try { stage.frame(tune, dt, playing); facts.frames++; } catch (e) { live = false; still.hidden = false; still.src = `stills/${p.id}.webp`; canvas.hidden = true; console.error(e); }
}
function size() { long(); if (renderer) { renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); renderer.setSize(stand.clientWidth, stand.clientHeight, false); stage?.resize(); } }
addEventListener("resize", size);

long(); size();
{ const i = places.findIndex((p) => p.id === (q.get("at") ?? location.hash.slice(1))); if (i > 0) goto(i, 0, false); }
canvas.hidden = true; await put(here());
try {
  if (q.has("still") || !(await navigator.gpu?.requestAdapter())) throw new Error("no WebGPU");
  table = unpack(new Uint8Array(await (await fetch("tune.table")).arrayBuffer()));
  const r = new THREE.WebGPURenderer({ canvas, antialias: false, alpha: true });
  await r.init();
  renderer = r; stage = new Stage(r); ready = true; size(); shown = -1; await put(here());
} catch (e) { console.info(String(e)); ready = true; say(); }
requestAnimationFrame(frame);
void document.fonts?.ready;
