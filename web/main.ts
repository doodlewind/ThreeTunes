// The web page: a classic player first, then one song's theme after the other, as the player changes with the song, and
// last a place for the reader's own. Scrolling goes through each song, so what a theme makes in its song is made under
// the reader's hand; when the hand rests, the song goes on by itself. Playing one's own songs needs the Mac app.
import * as THREE from "three/webgpu";
import { unpack, type Analysis } from "../stage/analysis.ts";
import { BAR, DEMO, standIn, type Entry } from "../stage/demo.ts";
import { loadTheme } from "../stage/load.ts";
import { partsOf } from "../stage/parts.ts";
import type { Song } from "../stage/song.ts";
import { Stage, type Play } from "../stage/stage.ts";
import { backdrop, sweep } from "../stage/tint.ts";
import { Warp } from "../stage/warp.ts";
import { Deck, type Host, type Offer } from "../stage/deck.ts";
import { sleeve } from "../stage/sleeve.ts";
import { context, equalise, out } from "../app/sound.ts";
import { deckOf, listOf } from "./deck.ts";
import { T } from "./words.ts";

const $ = <E extends HTMLElement>(id: string) => document.getElementById(id) as E, q = new URLSearchParams(location.search);
const make = (tag: string, text = "", name = "") => { const e = document.createElement(tag); e.textContent = text; if (name) e.className = name; return e; };
const still0 = matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Orgel's tune plays round and round; the theme is wherever the reader is in its song. */
class Hand extends Warp { t = 0; constructor() { super([]); } override to() { return this.t; } }
interface Look { id: string; /** where it lies: themes/<id> or players/<id> */ file: string; about: { name: string; note: string; palette: string[] }; box: Entry["box"] }
interface Place { id: string; title: string; artist: string; song: Song; hand: Hand; look: Look | null; offer: Offer | null }

const lists = await (await fetch("index.json")).json() as { songs: (Entry & Look)[]; players: Look[] };
const own: Song = { ...DEMO, parts: partsOf(DEMO.lines, DEMO.duration) };
/** the classic player the reader has chosen: it plays what has no theme of its own */
let face = lists.players.find((p) => p.id === q.get("player")) ?? lists.players[0];
const places: Place[] = [
  { id: "player", title: own.title, artist: own.artist, song: own, hand: new Hand(), look: null, offer: { text: T.nextOffer, action: T.nextGo, progress: null } },
  ...lists.songs.map((e): Place => ({ id: e.id, title: e.title, artist: e.artist, song: standIn(e), hand: new Hand(), look: e, offer: null })),
  { id: "yours", title: T.yours, artist: "", song: { ...own, title: T.yours, artist: "" }, hand: new Hand(), look: null, offer: { text: T.offer, action: T.offerGo, progress: null } },
];
const COUNT = places.length, sources = new Map<string, Promise<string>>(), lookOf = (p: Place) => p.look ?? face;
const sourceOf = (l: Look) => { let s = sources.get(l.file); if (!s) sources.set(l.file, s = fetch(l.file + ".js").then((r) => r.text())); return s; };
const deck: Deck = Object.assign(new Deck(), deckOf(listOf(lists.songs, T.yours), 0, places[0].offer)), memo: Record<string, any> = {};
let cover: Promise<ImageBitmap> | null = null;

// ---- where the reader is: each theme has SCREENS heights of the page
const SCREENS = 1.9, BEGIN = 0.26, show = $("show"), high = () => innerHeight * SCREENS;
const long = () => { show.style.height = `${COUNT * SCREENS * 100 + 100}vh`; };
const deep = () => Math.max(0, Math.min(COUNT - 1e-4, scrollY / high())), here = () => Math.floor(deep());
/** seconds into the song, for a place on the page: the first look already shows something */
const wanted = (p: Place) => (BEGIN + (1 - BEGIN) * Math.min(1, (deep() % 1) * 1.12)) * p.song.duration;
const goto = (i: number, share = 0, smooth = true) => scrollTo({ top: (i + Math.min(0.999, share)) * high() + 2, behavior: smooth && !still0 && Math.abs(i - deep()) < 1.5 ? "smooth" : "instant" });

// ---- the tune
const FROM = 2 * BAR, SPAN = 16 * BAR;
let playing = !still0, sound = false, audio: AudioContext | null = null, level: GainNode | null = null, data: Promise<AudioBuffer> | null = null, node: AudioBufferSourceNode | null = null, tune = FROM, begun = 0;
async function play() {
  node?.stop(); node?.disconnect(); node = null;
  if (!sound || !playing || document.hidden) return;
  const c = (audio ??= context()); void c.resume();
  const b = await (data ??= fetch("tune.m4a").then((r) => r.arrayBuffer()).then((x) => c.decodeAudioData(x)));
  if (node || !sound || !playing) return;
  if (!level) { level = c.createGain(); level.connect(out()); }
  const g = c.createGain(), n = c.createBufferSource(); g.gain.setValueAtTime(0, c.currentTime); g.gain.linearRampToValueAtTime(1, c.currentTime + 0.05); g.connect(level); knobs();
  n.buffer = b; n.loop = true; n.loopStart = FROM; n.loopEnd = FROM + SPAN; n.connect(g); n.start(0, tune); node = n; begun = c.currentTime - (tune - FROM);
}
/** What the player's knobs say. */
function knobs() { if (level) { level.gain.setTargetAtTime(deck.muted ? 0 : deck.volume, audio!.currentTime, 0.03); equalise(deck.eq, deck.eqOn); } }
document.addEventListener("visibilitychange", () => void play());
$("sound").onclick = () => { sound = !sound; if (sound) playing = true; say(); void play(); };
const toggle = () => { playing = !playing; void play(); };

// ---- what stands there
let shown = -1, stage: Stage | null = null, renderer: THREE.WebGPURenderer | null = null, table: Analysis | null = null, serial = 0, live = false, added = 0, from = 0, top = 0;
const stand = $("stand"), text = $("say"), still = $<HTMLImageElement>("still"), canvas = $<HTMLCanvasElement>("canvas"), backs = [...document.querySelectorAll<HTMLElement>(".back")];
async function put(i: number) {
  const n = ++serial, p = places[i], look = lookOf(p), first = shown < 0;
  shown = i; live = false; added = 0;
  stand.classList.add("away"); text.classList.add("away");
  backs[1].style.background = backs[0].style.background; backs[1].style.transition = "none"; backs[1].style.opacity = "1"; backs[0].style.background = sweep(look.about.palette);
  requestAnimationFrame(() => { backs[1].style.transition = ""; backs[1].style.opacity = "0"; });
  if (!first) await new Promise((r) => setTimeout(r, 240));
  if (n !== serial) return;
  // a player is read, a theme is looked at: only the player has to fit a narrow screen
  stand.classList.toggle("whole", !p.look); size(); say();
  stand.style.setProperty("--l", `${look.box[0] / 9.6 + 4}%`); stand.style.setProperty("--r", `${100 - look.box[2] / 9.6 + 4}%`); stand.style.setProperty("--b", `${look.box[3] / 5.4}%`);
  text.classList.remove("away");
  if (!stage) { still.src = `stills/${look.id}.webp`; stand.classList.remove("away"); return; }
  try {
    if (!p.look) { deck.at = i; deck.offer = p.offer; deck.touch(); }
    const made = stage.make(loadTheme(await sourceOf(look)).fn, p.song, table, { clock: p.hand, ...(p.look ? {} : { deck, memo, cover: await (cover ??= createImageBitmap(sleeve())) }) });
    // it makes its way to where the reader is before their eyes
    from = p.hand.t = Math.max(0, wanted(p) - 0.2 * p.song.duration);
    await stage.warm(made, tune);
    if (n !== serial) return made.dispose();
    stage.put(made); live = true; still.hidden = true; canvas.hidden = false; stage.frame(tune, 0, playing);
    stand.classList.remove("away");
    if (i + 1 < COUNT) void sourceOf(lookOf(places[i + 1]));
  } catch (e) { console.error(p.id, e); still.hidden = false; canvas.hidden = true; still.src = `stills/${look.id}.webp`; stand.classList.remove("away"); }
}
function say() {
  const i = Math.max(0, shown), p = places[i], t = T, about = lookOf(p).about;
  for (const e of document.querySelectorAll<HTMLElement>("[data-t]")) e.textContent = (t as any)[e.dataset.t!];
  for (const e of document.querySelectorAll<HTMLElement>("[data-l]")) e.replaceChildren(...((t as any)[e.dataset.l!] as [string, string][]).map(([a, b]) => { const d = make("div"); d.append(make("dt", a), make("dd", b)); return d; }));
  $("sound").textContent = sound ? t.mute : t.sound;
  const link = (name: string, href: string, label: string) => { const a = make("a", label, name) as HTMLAnchorElement; a.href = href; return a; };
  const both = () => { const d = make("div", "", "do"); d.append(link("go", "https://threert.dev/download/", t.getLong), link("soft", "threert://github.com/doodlewind/orgel", t.have)); return d; };
  if (i === 0) text.replaceChildren(make("h1", t.h), make("p", t.p, "note"), both(), make("p", t.first(about.name), "fine"));
  else if (p.id === "yours") text.replaceChildren(make("h2", t.yoursName), make("p", t.yoursNote, "note"), both());
  else { const s = make("p", "", "song"); s.append(make("b", p.title), p.artist); text.replaceChildren(s, make("h2", about.name), make("p", about.note, "note")); }
  if (!stage && ready) text.append(make("p", t.noGpu, "fine"));
  const tile = (look: Look, name: string, on: boolean, go: () => void, first = false) => {
    const l = make("li", "", first ? "gap" : ""), b = make("button") as HTMLButtonElement, pic = make("i"), img = new Image(); img.src = `stills/${look.id}-small.webp`; img.alt = "";
    pic.style.background = backdrop(look.about.palette); pic.append(img, make("u")); b.append(pic, make("span", name)); b.onclick = go; if (on) b.setAttribute("aria-current", "true");
    l.append(b); return l;
  };
  $("tiles").replaceChildren(
    ...lists.players.map((f) => tile(f, f.about.name, !p.look && f === face && i === 0, () => { const other = f !== face; face = f; if (i === 0) { if (other) void put(0); } else goto(0); })),
    ...places.slice(1).map((x, k) => tile(lookOf(x), x.title, k + 1 === i, () => goto(k + 1), k === 0)));
}

// ---- hands: the player has its own button and progress line, the keyboard turns pages
addEventListener("keydown", (e) => { if (e.metaKey || e.ctrlKey || e.altKey) return; if (e.key === "ArrowRight") goto(Math.min(COUNT - 1, shown + 1)); else if (e.key === "ArrowLeft") goto(Math.max(0, shown - 1)); });
const hand = { x: 0, y: 0, inside: false, down: false };
const point = (e: PointerEvent) => { const r = canvas.getBoundingClientRect(); hand.x = ((e.clientX - r.left) / r.width) * 960 - 480; hand.y = 270 - ((e.clientY - r.top) / r.height) * 540; hand.inside = true; };
const seek = (s: number) => { goto(shown, Math.max(0, (s - BEGIN) / (1 - BEGIN)) / 1.12, false); added = s < BEGIN ? (s - BEGIN) * places[shown].song.duration : 0; top = scrollY; };
const REPEAT = { off: "all", all: "one", one: "off" } as const, down = (id: string) => $(id).scrollIntoView({ behavior: still0 ? "instant" : "smooth" });
const host: Host = {
  order(o) {
    if (o === "play") toggle(); else if (o === "stop") { if (playing) toggle(); }
    else if (o === "next") goto(Math.min(COUNT - 1, shown + 1)); else if (o === "prev") goto(Math.max(0, shown - 1));
    else if (o === "offer") { if (shown === 0) goto(1); else down("making"); }
    else if (o === "themes") goto(1); else if (o === "songs") down("needs");
    else if (o === "shuffle") deck.shuffle = !deck.shuffle; else if (o === "repeat") deck.repeat = REPEAT[deck.repeat]; else if (o === "mute") deck.muted = !deck.muted; else if (o === "eq") deck.eqOn = !deck.eqOn; else if (o === "pin") deck.pinned = !deck.pinned;
    deck.touch(); knobs();
  },
  seek, pick(row) { if (row !== shown) goto(row); },
  slide(value, x) { if (value === "volume") { deck.volume = x; deck.muted = false; } else deck.eq[+value.slice(2)] = x * 2 - 1; knobs(); },
};
canvas.addEventListener("pointermove", (e) => { point(e); const p = stage?.play; if (!p || !live) return; if (p.held) { p.drag(hand.x, hand.y, host); if (p.held.name === "seek" && p.held.value !== null) seek(p.held.value); } canvas.style.cursor = p.held || p.hit(hand.x, hand.y) ? "pointer" : ""; });
canvas.addEventListener("pointerdown", (e) => { point(e); hand.down = true; if (live && stage!.play!.down(hand.x, hand.y)) { canvas.setPointerCapture(e.pointerId); stage!.play!.drag(hand.x, hand.y, host); } });
canvas.addEventListener("pointerup", (e) => { point(e); hand.down = false; if (live) stage!.play!.up(hand.x, hand.y, host); });
canvas.addEventListener("pointercancel", () => { hand.down = false; if (stage?.play) stage.play.held = null; });
canvas.addEventListener("pointerleave", () => { hand.inside = false; });

// ---- frames
let last = performance.now(), seen = true, ready = false;
new IntersectionObserver((l) => { seen = l.at(-1)!.isIntersecting; last = performance.now(); }).observe(show);
const facts = ((globalThis as any).orgel = { frames: 0, count: COUNT, goto, get shown() { return places[shown]?.id; }, get live() { return live; }, get t() { return places[shown]?.hand.t; }, get playing() { return playing; }, get face() { return face.id; }, control: (name: string) => { const c = stage?.play?.kit.controls_, b = name === "play" && c?.play ? c.play : c?.buttons?.find((b) => (b.name ?? b.do) === name), r = canvas.getBoundingClientRect(); return b ? [r.left + ((b.x + 480) / 960) * r.width, r.top + ((270 - b.y) / 540) * r.height] : null; } });
function frame(now: number) {
  requestAnimationFrame(frame);
  if (!seen || document.hidden) { last = now; return; }
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  tune = node ? FROM + ((audio!.currentTime - begun) % SPAN) : playing ? FROM + ((tune - FROM + dt) % SPAN) : tune;
  if (Math.abs(scrollY - top) > 1) { if (stage?.play?.held?.name !== "seek") added = 0; top = scrollY; } else if (playing) added += dt;
  if (here() !== shown) void put(here());
  if (!stage || !live) return;
  const p = places[shown], to = Math.min(p.song.duration - 0.05, Math.max(0, wanted(p) + added)), way = to - from;
  // small steps are the song going on; large ones are run through quickly, so that one sees it being made
  from = Math.abs(way) < 0.4 ? to : from + way * (1 - Math.exp(-dt / 0.32));
  p.hand.t = from;
  Object.assign(stage.play!.meter.m.pointer, hand);
  const line = $("tiles").querySelector<HTMLElement>("[aria-current] u"); if (line) line.style.width = `${((from / p.song.duration) * 100).toFixed(1)}%`;
  try { stage.frame(tune, dt, playing); facts.frames++; } catch (e) { live = false; still.hidden = false; still.src = `stills/${lookOf(p).id}.webp`; canvas.hidden = true; console.error(e); }
}
function size() { long(); if (renderer) { renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); renderer.setSize(stand.clientWidth, stand.clientHeight, false); stage?.resize(); } }
addEventListener("resize", size);

long(); size();
$("kinds").replaceChildren(...lists.players.map((p) => { const f = make("figure"), i = new Image(); i.src = `stills/${p.id}.webp`; i.alt = ""; i.loading = "lazy"; f.append(i, make("figcaption", p.about.name)); return f; }));
$("after").textContent = T.after(`“${lists.songs.find((s) => s.id === "yoru")?.title ?? ""}”`);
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
