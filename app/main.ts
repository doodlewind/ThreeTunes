// Orgel: a music player whose face changes with the song. A song that has a theme of its own is shown in it; every other
// song plays in the player the listener chose, which offers to have a theme made. The stage draws both; this file is
// everything around them: the list, what plays, what is worn, and the pages.
import * as THREE from "three/webgpu";
import { Stage, type Play } from "../stage/stage.ts";
import { Deck, demoDeck, type Host, type Offer, type Order, type Track } from "../stage/deck.ts";
import { analyse, unpack, type Analysis } from "../stage/analysis.ts";
import { DEMO } from "../stage/demo.ts";
import { sleeve } from "../stage/sleeve.ts";
import { sameTitle } from "../stage/warp.ts";
import { pointAt } from "../stage/along.ts";
import { loadTheme, type Loaded } from "../stage/load.ts";
import { key, type Song } from "../stage/song.ts";
import { assets, boxFor, examples, shelf, skins as installed, wear, type Box, type Skin } from "./boxes.ts";
import { flacTags, fromName, type Cover } from "./lookup.ts";
import { Songs, type Known } from "./known.ts";
import { Making, picture, shrink } from "./making.ts";
import { Queue, type Item } from "./queue.ts";
import { app, type Agent, type AgentId, type Limits, type Mac, type MacFile, type Playing } from "./services.ts";
import { context, equalise, loudness, Following, Recording, type Sound } from "./sound.ts";
import { changePane, inRoom, listPane, making as told, makePane, MINE, mineRows, needPane, railEnd, railFade, railShow, railTo, ready, roomPage, rows, songsPage, stepOf, themeTags, theirRows, THEIRS, thing, watchPane, type Piece } from "./pages.ts";
import { T } from "./words.ts";
import { Shape, SIZES, widget, type Rect } from "./widget.ts";
import { FLOOR, MIDDLE, PANEL, Room } from "./room.ts";
import { drawDesk } from "../stage/desk.ts";

const ui = document.getElementById("ui")!;
const FULL: Rect = { x: 0, y: 0, w: 960, h: 540 };
const NAMES = { spotify: "Spotify", music: "Music" } as const;
/** What is remembered on this computer. */
const store = {
  get<T>(k: string, d: T): T { try { const s = localStorage.getItem(k); return s === null ? d : JSON.parse(s); } catch { return d; } },
  set(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* then it is only for today */ } },
};

// ---- State

type View = "player" | "room" | "songs";
type Pane = "" | "make" | "change" | "list";
let view: View = "player", pane: Pane = "";
let skins: Skin[] = [], boxes: Box[] = [], skin: string = store.get("player", "quiet");
let mac: Mac | null = null, songs: Songs | null = null, asking = !!app, heard: Playing | null = null;
const queue = new Queue(), deck = Object.assign(new Deck(), store.get("deck", {}));
/** what plays without being in the list: another app's song, or an example being tried */
let aside: Item | null = null;
let known: Known | null = null, hearing: Promise<Analysis | null> | null = null, sound: Sound | null = null, worn: Box | null = null;
let making: Making | null = null, agents: Agent[] | null = store.get<{ list: Agent[] } | null>("agents", null)?.list ?? null, agentsAt = store.get("agents", { at: 0 }).at, looking = false;
let draft = { id: "", wish: "", fine: false, art: "", of: null as Cover | null, learning: false };
let tune: { buffer: AudioBuffer; table: Analysis } | null = null;
/** songs whose listener prefers the player to the theme, by the theme's id; themes that stopped with an error */
const plain = new Set<string>(store.get<string[]>("plain", [])), broken = new Map<string, string>(), badSkins = new Set<string>();
/** the turn for which the player is wanted in place of the theme, only this once */
let peek = -1;
let notice: { text: string; until: number } | null = null, near = 0, removing = false, undo = false, dragging = false;
const now = (): Item | null => aside ?? queue.item;
const level = () => (deck.muted ? 0 : deck.volume);
const TUNE: Item = { id: "tune", kind: "tune", title: DEMO.title, artist: DEMO.artist, album: "", duration: DEMO.duration };
const exampleItem = (b: Box): Item => ({ id: b.id, kind: "example", title: b.song.title, artist: b.song.artist, album: "", duration: b.song.duration });
const fileItem = (f: MacFile): Item => { const g = fromName(f.name); return { id: f.id, kind: "file", title: f.title ?? g.title, artist: f.artist ?? g.artist, album: f.album ?? "", duration: f.duration ?? 0, file: f.id }; };

const canvas = document.createElement("canvas");
document.body.insertBefore(canvas, document.body.firstChild);
const renderer = new THREE.WebGPURenderer({ canvas, antialias: false });
renderer.setPixelRatio(devicePixelRatio);
renderer.setSize(innerWidth, innerHeight, false);
await renderer.init();
const stage = new Stage(renderer), room = new Room(), shape = new Shape(stage, ui), SLEEVE = sleeve();
stage.under = () => room.render(renderer);
// Without a desktop behind it (a browser) it stands on a drawn one.
if (!widget) {
  const c = document.createElement("canvas"); c.width = 1440; c.height = 810; drawDesk(c.getContext("2d")!, 1440, 810, false);
  document.body.style.background = `url(${c.toDataURL("image/jpeg", 0.8)}) 0 0/cover`;
}
addEventListener("resize", () => { renderer.setPixelRatio(devicePixelRatio); renderer.setSize(innerWidth, innerHeight, false); stage.resize(); });

// ---- The stage

type Art = Cover | HTMLCanvasElement | null;
interface Showing { table?: Analysis | null; cover?: Art; clock?: Box["clock"]; at?: number; deck?: Deck; memo?: Record<string, any> }
let opening = 0, on: unknown[] = [], wrong = "";
/** Puts a theme on the stage; what shows stays until it is ready. "late": something else was wanted meanwhile. */
async function show(theme: Loaded, song: Song, o: Showing = {}): Promise<"ok" | "late" | "failed"> {
  const n = ++opening, what = [theme, song, o.table ?? null, o.cover ?? null, o.deck ?? null];
  if (stage.play && what.every((x, i) => x === on[i])) return "ok";
  const cover = o.cover instanceof HTMLCanvasElement ? o.cover : await picture((o.cover as Cover) ?? null);
  if (n !== opening) return "late";
  let next: Play | null = null;
  try {
    next = stage.make(theme.fn, song, o.table ?? null, { cover, clock: o.clock ?? null, deck: o.deck, memo: o.memo });
    await stage.warm(next, o.at ?? 0);
    if (n !== opening) { next.dispose(); return "late"; }
    // the same player with another song does not come in anew
    if (on[0] !== theme) stage.fade = 0;
    stage.put(next); on = what;
    return "ok";
  } catch (e) { next?.dispose(); if (n !== opening) return "late"; wrong = String((e as Error).stack ?? e).slice(0, 900); console.warn("theme failed:", wrong); return "failed"; }
}

/** Counts what was opened; the stage is `dressed` for one of them, and rests until it is for the last. */
let turn = 0, dressed = -1, fit: { box: Box; known: Known | null; length: number; out: Box | null } | null = null;
const bareSongs = new WeakMap<Item, Song>(), NOTHING: Song = { id: "", title: "", artist: "", album: "", duration: 0, lines: [] };
const boxOf = (it: Item | null): Box | null => (!it || it.kind === "tune" ? null : it.kind === "example" ? boxes.find((b) => b.id === it.id) ?? null : boxFor(boxes, it.title, it.artist) ?? null);
/** The song's own theme, ready for the recording that plays; null: it has none, or cannot wear it now. */
function suit(it: Item | null): Box | null {
  const b = boxOf(it);
  if (!b || peek === turn || plain.has(b.id) || broken.has(b.id)) return null;
  if (it!.kind === "example") return { ...b, table: tune?.table ?? null };
  if (fit?.box !== b || fit.known !== known || fit.length !== it!.duration) fit = { box: b, known, length: it!.duration, out: wear(b, known, it!.duration) };
  return fit.out;
}
let example: Box | null = null;
/** The song's theme if it has one, else the listener's player. */
async function dress(): Promise<void> {
  if (view !== "player") return;
  const n = turn, it = now();
  let b = suit(it);
  if (b && it!.kind === "example") b = example?.id === b.id && example.theme === b.theme && example.table === b.table ? example : (example = b);
  if (b) {
    const r = await show(b.theme, b.song, { table: b.table, cover: b.cover, clock: b.clock, at: sound?.time() ?? 0 });
    if (r === "late") return;
    if (r === "failed") { broken.set(b.id, wrong); return dress(); }
    worn = b;
  } else {
    const s = skins.find((x) => x.id === skin && !badSkins.has(x.id)) ?? skins.find((x) => !badSkins.has(x.id));
    if (!s) return;
    let song = NOTHING;
    if (it?.kind === "tune") song = DEMO;
    else if (it) { song = known?.song ?? bareSongs.get(it) ?? { id: "", title: it.title, artist: it.artist, album: it.album, duration: it.duration, lines: it.kind === "example" ? boxOf(it)!.song.lines : [] }; if (!known) bareSongs.set(it, song); }
    const memo = store.get<Record<string, any>>("memo:" + s.id, {});
    const r = await show(s.theme, song, { table: it?.kind === "tune" || it?.kind === "example" ? tune?.table : known?.table, cover: it?.kind === "tune" ? SLEEVE : known?.cover, deck, memo: memos[s.id] ??= memo, at: sound?.time() ?? 0 });
    if (r === "late") return;
    if (r === "failed") { badSkins.add(s.id); return dress(); }
    worn = null;
  }
  if (n === turn) dressed = n;
  toView();
  render();
}
const memos: Record<string, Record<string, any>> = {};
/** The recording has been listened to: what shows can move to it, without opening again. */
function attach(table: Analysis) { const p = stage.play; if (view !== "player" || !p || dressed !== turn) return; p.meter.table = table; on[2] = table; if (worn) worn.table = table; }

// ---- What plays

let wants = false;
function silence() { sound?.dispose(); sound = null; }
function begin(s: Sound, at = 0) {
  sound = s; s.volume(level()); s.onEnd = ended;
  if (s.kind === "live") return;
  equalise(deck.eq, deck.eqOn);
  if (at) s.seek(at);
  if (wants) s.play();
}
async function hear(buffer: AudioBuffer, song: Song): Promise<Analysis | null> {
  return analyse(Array.from({ length: Math.min(2, buffer.numberOfChannels) }, (_, i) => buffer.getChannelData(i)), buffer.sampleRate, song.lines);
}
/** Whatever `now()` is: its theme or the player, its sound, and what can be found out about it. */
async function open(play: boolean, at = 0): Promise<void> {
  const it = now(), n = ++turn;
  silence(); known = null; hearing = null; wants = play; removing = false;
  if (pane === "make" && !making) pane = "";
  if (pane === "change") pane = "";
  sync(true); render();
  if (!it) return dress();
  if (it.kind === "tune" || it.kind === "example") {
    void dress();
    await tuned;
    if (n !== turn || !tune) return;
    const first = it.kind === "example" ? boxOf(it)?.song.lines[0]?.start ?? 0 : 0;
    begin(new Recording(tune.buffer, tune.table, it.kind === "example" ? it.duration : 0), at || (first > 5 ? first - 3 : 0)); // nobody need sit through the intro of a song that is not playing
    return;
  }
  const have = (await songs?.get(it)) ?? null;
  if (n !== turn) return;
  known = have;
  void dress();
  if (it.kind === "live") {
    const f = new Following(mac!.now!, heard!); f.onWrong = (e) => say(e.message, 12); begin(f);
    if (heard!.position === undefined && store.get("follow", false)) void mac!.now!.get().then((p) => { if (p && sound === f && same(p, it)) f.hear(p); }).catch(() => {});
    if (!known) { known = await songs!.learn(it, {}); if (n === turn) { sync(); await dress(); } }
    return;
  }
  let bytes: ArrayBuffer;
  try { bytes = await mac!.music!.read(it.file!); } catch { if (n === turn) say(T.gone, 10); return; }
  if (n !== turn) return;
  const tags = flacTags(bytes), early = !known && it.duration ? songs!.learn(it, tags) : null;
  let buffer: AudioBuffer;
  try { buffer = await context().decodeAudioData(bytes); } catch (e) { if (n === turn) say(T.cannot, 10); return; }
  if (n !== turn) return;
  if (!it.duration) it.duration = buffer.duration;
  begin(new Recording(buffer, null), at);
  if (!known) {
    const k = (early ? await early : await songs!.get(it) ?? await songs!.learn(it, tags));
    if (n !== turn) return;
    known = k; sync(); keepSoon();
    await dress();
    if (n !== turn) return;
  }
  const k = known;
  if (k.table) return attach(k.table);
  hearing = hear(buffer, k.song).then((t) => { if (t) { k.table = t; void songs!.keep(k, true).catch(() => {}); if (n === turn) attach(t); } return t; });
}
function load(i: number, play = true, at = 0) {
  if (!queue.items[i]) return;
  if (aside?.kind === "live" && play) hush();
  aside = null; queue.at = i;
  return open(play, at);
}
/** Theirs stops when ours begins. */
function hush() { if (heard?.playing && mac?.now) { heard = { ...heard, playing: false }; void mac.now.toggle().catch(() => {}); } }
function ended() {
  if (aside) return;
  const i = queue.next(deck.shuffle, deck.repeat, true);
  if (i < 0) return;
  if (i === queue.at) { sound?.seek(0); sound?.play(); } else void load(i);
}
const same = (p: { title: string; artist: string }, it: Item | null) => !!it && it.title === p.title && key(it.artist) === key(p.artist);
function follow(p: Playing) {
  heard = p;
  if (sound?.kind !== "live" && sound?.playing()) sound.pause();
  aside = { id: "live", kind: "live", title: p.title, artist: p.artist, album: p.album, duration: p.duration, app: p.app };
  void open(true);
}
function toggle() {
  const it = now();
  if (!it) return go("songs");
  if (!sound) { wants = !wants; return; }
  if (sound.playing()) sound.pause(); else { if (sound.kind !== "live") hush(); wants = true; sound.play(); }
  awake();
}
/** `t` in the theme's time */
function seekTo(t: number) { if (sound) sound.seek(worn?.clock ? worn.clock.from(t) : t); }

/** Adds songs; plays the first of them when `play`. */
function add(list: Item[], play: boolean) {
  if (!list.length) return;
  if (queue.items.every((x) => x.kind === "tune")) { queue.items = []; queue.at = -1; }
  const first = queue.add(list), fresh = queue.at < 0;
  if (play) void load(first); else if (fresh && !aside) void load(0, false); else sync();
  keepSoon();
  if (view === "songs") render();
}

// ---- The deck

const themed = new Map<string, boolean>();
const track = (it: Item): Track => {
  const k = it.title + "\n" + it.artist;
  let t = themed.get(k);
  if (t === undefined) themed.set(k, (t = !!boxOf(it)));
  return { id: it.id, title: it.title, artist: it.artist, album: it.album, duration: it.duration, themed: t };
};
function sync(moved = false) {
  deck.list = (aside ? [aside] : queue.items).map(track); deck.at = aside ? 0 : queue.at; deck.source = aside?.app ? NAMES[aside.app] : "here";
  if (moved) toView();
  deck.touch(); offerNow();
}
let goal = deck.scroll = 0;
const seen = () => { const r = worn ? null : stage.play?.kit.controls_.rows; return r ? r.h / r.row : 8; };
const lowest = () => Math.max(0, deck.list.length - Math.floor(seen()));
/** The row that plays comes into view. */
function toView() { const n = seen(), i = deck.at; if (i >= 0 && (i < goal || i > goal + n - 1)) goal = i - n / 2 + 0.5; goal = Math.max(0, Math.min(lowest(), goal)); }
function saveDeck() { const { volume, muted, shuffle, repeat, eq, eqOn } = deck; store.set("deck", { volume, muted, shuffle, repeat, eq, eqOn }); }

/** What the player says to the listener, and the one thing they can do about it. */
function offer(): Offer | null {
  const it = now(), b = boxOf(it), line = (text: string, action: string | null = null, progress: number | null = null): Offer => ({ text, action, progress });
  if (notice) return line(notice.text);
  if (asking) return null;
  if (making) { const mine = sameSong(making.order.song, it), s = making.error ? T.failed : stepOf(making); return line(mine ? s : T.forOther(making.order.song.title, s), making.error ? T.why : T.watch, making.error ? null : making.share); }
  if (!it) return mac ? line(T.nothing, T.addSongs) : null;
  if (b && broken.has(b.id)) return line(T.broke, b.made && canMake() ? T.repair : null);
  if (b && !suit(it) && (plain.has(b.id) || peek === turn)) return line(T.hasTheme(b.name), T.putOn);
  if (!mac) return null;
  if (it.kind === "tune") return line(T.ownTune, T.addSongs);
  if (b || !mac.agent) return null;
  if (!agents || agents.some(ready)) return line(T.noTheme, T.makeOne);
  const here = agents.find((a) => a.installed);
  return here ? line(T.signIn(here.name), T.how) : line(T.noAgent, T.how);
}
const canMake = () => !!mac?.agent;
const sameSong = (s: { title: string; artist: string }, it: Item | null) => !!it && sameTitle(s.title, it.title) && (!key(s.artist) || !key(it.artist) || key(s.artist).includes(key(it.artist)) || key(it.artist).includes(key(s.artist)));
let offered_ = "";
function offerNow() {
  const o = offer(), s = JSON.stringify(o);
  if (s === offered_) return;
  const was = deck.offer; deck.offer = o; offered_ = s; deck.touch();
  if (view !== "player" || !worn) return;
  // under a theme it is a slip of its own
  const text = ui.querySelector("[data-offer]");
  if (text && o && was?.action === o.action) text.textContent = o.text; else render();
}
const under = () => { const o = deck.offer; return worn && o && (notice || making) ? o : null; };
function say(text: string, seconds = 8) { notice = { text, until: performance.now() + seconds * 1000 }; awake(3000); offerNow(); if (view === "songs") render(); }

// ---- What it does

const NEXT = { off: "all", all: "one", one: "off" } as const;
const host: Host = {
  order(o: Order) {
    switch (o) {
      case "play": return toggle();
      case "stop": if (sound?.kind === "live") sound.pause(); else if (sound) { sound.pause(); sound.seek(0); } return;
      case "prev": case "next": {
        if (aside?.kind === "live") return void mac!.now![o === "next" ? "next" : "previous"]().catch((e) => say(e.message, 12));
        if (aside) return void load(queue.at);
        if (o === "prev" && sound && sound.time() > 4) return sound.seek(0);
        return void load(o === "next" ? queue.next(deck.shuffle, deck.repeat) : queue.prev(deck.shuffle));
      }
      case "shuffle": deck.shuffle = !deck.shuffle; return saveDeck();
      case "repeat": deck.repeat = NEXT[deck.repeat]; return saveDeck();
      case "mute": deck.muted = !deck.muted; sound?.volume(level()); return saveDeck();
      case "eq": deck.eqOn = !deck.eqOn; equalise(deck.eq, deck.eqOn); return saveDeck();
      case "songs": return go(mac ? "songs" : "room");
      case "themes": return go("room");
      case "offer": return accept();
      case "pin": return widget?.pin(!widget.pinned);
      case "size": { const i = SIZES.findIndex((k) => k === size()); return widget?.resize(SIZES[(i + 1) % SIZES.length]); }
      case "close": silence(); return widget?.close();
    }
  },
  seek(p) { if (stage.play) seekTo(p * stage.play.song.duration); },
  slide(value, x) {
    if (value === "volume") { deck.volume = x; deck.muted = false; sound?.volume(level()); }
    else if (value.startsWith("eq")) { const v = x * 2 - 1; deck.eq[+value.slice(2)] = Math.abs(v) < 0.06 ? 0 : Math.max(-1, Math.min(1, v)); equalise(deck.eq, deck.eqOn); }
    saveDeck();
  },
  pick(row) { if (!aside) void load(row); else if (aside.kind === "example") void load(queue.at); },
};
const size = () => (widget ? SIZES.reduce((a, x) => (Math.abs(x - widget!.size) < Math.abs(a - widget!.size) ? x : a)) : 1);
/** The button beside the app's line. */
function accept() {
  const it = now(), b = boxOf(it);
  if (making) { pane = "make"; return render(); }
  if (!it || it.kind === "tune") return go("songs");
  if (b && broken.has(b.id)) return void start(b, `It stopped while playing with this error; repair it and change nothing else:\n${broken.get(b.id)}`);
  if (b) { plain.delete(b.id); store.set("plain", [...plain]); peek = -1; return void dress(); }
  pane = "make"; if (draft.id !== it.id) draft = { ...draft, id: it.id, wish: "", art: "", of: null };
  void ask(); render();
}

/** Which coding agents are here. Asked when it matters: each of them takes a moment to answer. */
async function ask(force = false) {
  if (!mac?.agent || looking || (!force && agents?.some(ready) && Date.now() - agentsAt < 600_000)) return;
  looking = true;
  try { agents = await mac.agent.status(); agentsAt = Date.now(); store.set("agents", { at: agentsAt, list: agents }); } catch (e) { say((e as Error).message, 12); }
  looking = false; offerNow();
  if (pane === "make" && !making) render();
}
const chosenAgent = (): Agent | undefined => { const id = store.get<AgentId | "">("agent", ""), l = agents?.filter(ready) ?? []; return l.find((a) => a.id === id) ?? l[0]; };

async function start(changing: Box | null, wish: string) {
  const it = now();
  if (!mac?.agent || !it || (making && !making.error)) return;
  if (!agents?.some(ready)) await ask(true);
  const agent = chosenAgent();
  if (!agent) { pane = "make"; return render(); }
  const k = known, song = changing?.song ?? k?.song;
  if (!song) return;
  const m = (making = new Making(mac, renderer, { agent, song, table: changing?.table ?? k?.table ?? null, heard: changing ? null : hearing, cover: changing?.cover ?? k?.cover ?? null, audio: changing?.audio ?? it.file, wish, fine: draft.fine, changing }, () => { if (making === m) progress(); }));
  pane = changing ? "" : "make"; peek = -1; render(); offerNow();
  const b = await m.run();
  if (making !== m) return;
  if (b) {
    making = null; if (m.limits) store.set("limits:" + agent.id, m.limits);
    if (!boxes.includes(b)) boxes = [b, ...boxes];
    plain.delete(b.id); broken.delete(b.id); store.set("plain", [...plain]); themed.clear(); fit = null;
    if (pane === "make") pane = "";
    sync();
    if (sameSong(b.song, now())) await dress(); else say(T.finished(b.song.title), 15);
  }
  render(); offerNow();
}
let last_ = 0;
/** What changes while it is being made, without drawing the page again. */
function progress(force = false) {
  const m = making, t = performance.now();
  if (!m || (!force && t - last_ < 260)) return;
  last_ = t; offerNow();
  if (pane !== "make" || view !== "player") return;
  if (!!m.error !== !!ui.querySelector("[data-act=forget]")) return render();
  for (const [q, html] of Object.entries(told(m))) set(q, html);
  const s = ui.querySelector<HTMLElement>("[data-shot]");
  if (s && m.shot && s.dataset.shot !== String(m.shot.length)) { s.dataset.shot = String(m.shot.length); s.style.backgroundImage = `url(data:image/jpeg;base64,${m.shot})`; }
}
const set = (sel: string, html: string) => { const e = ui.querySelector(sel); if (e && e.innerHTML !== html) e.innerHTML = html; };

/** The listener wrote another title or artist: look again. */
let typed = 0;
async function rename() {
  const it = now(), n = turn;
  if (!it || !songs) return;
  draft.learning = true; words();
  const k = await songs.learn(it, {}, true);
  if (n !== turn) return;
  k.table = known?.table ?? null; k.cover ??= known?.cover ?? null; known = k; draft.learning = false; if (k.table) void songs.keep(k, true).catch(() => {});
  keepSoon(); themed.clear(); sync(); words(); art();
  await dress();
}
const wordsLine = () => (draft.learning || !known ? T.wordsLooking : known.words.lines.length ? (known.words.timed ? T.wordsTimed : T.wordsPlain)(known.words.lines.length) : T.wordsNone);
const words = () => set("[data-words]", wordsLine());
/** A small cover for the pane: the page takes no large pictures in its styles. */
function art() {
  const c = known?.cover ?? null;
  if (draft.of === c) return;
  draft.of = c; draft.art = "";
  if (c) void picture(c).then((b) => { if (!b || draft.of !== c) return; draft.art = "data:image/jpeg;base64," + shrink(b, 360); const e = ui.querySelector<HTMLElement>(".make .art"); if (e) { e.style.backgroundImage = `url(${draft.art})`; e.innerHTML = ""; } });
}

// ---- Pages

let chosen = 0, rail = 0, previewAt = 0, was: Piece | null = null;
let theirs: MacFile[] | null = null, query = "", scanning = false;
const scrolls: Record<string, number> = { mine: 0, theirs: 0, slip: 0 };
const pieces = (): Piece[] => [...skins.map((s) => ({ skin: s })), ...boxes.map((b) => ({ box: b }))];
const found = () => (theirs ?? []).filter((s) => !query || `${s.title ?? s.name} ${s.artist ?? ""}`.toLowerCase().includes(query.toLowerCase()));
/** Which song a theme can be shown with. */
const can = (b: Box): "play" | "try" | "none" => (sameSongIn(b) >= 0 || boxOf(now()) === b || (b.made && b.audio && mac?.music) ? "play" : b.entry ? "try" : "none");
const sameSongIn = (b: Box) => queue.items.findIndex((x) => boxOf(x) === b);

function render() {
  const closes = !!widget;
  if (view === "room") { const list = pieces(); ui.innerHTML = roomPage({ list, chosen, rail, up: isUp(list[chosen]), using: skin, mac: !!mac, agents: canMake(), removing, can: list[chosen]?.box ? can(list[chosen].box!) : "none", closes }); }
  else if (view === "songs") ui.innerHTML = songsPage({ mine: queue.items, at: queue.at, scroll: scrolls.mine, theirs, found: found(), scroll2: scrolls.theirs, query, scanning, live: aside?.app ? NAMES[aside.app] : "", closes, now: !!mac?.now, notice: notice?.text ?? "" });
  else {
    ui.innerHTML = (worn ? themeTags({ change: worn.made && canMake() && !making, volume: sound?.kind === "live" ? null : level(), size: widget ? size() : null, pinned: !!widget?.pinned, asleep: near < performance.now() && !pane, offer: under() }) : "<section>") + paneHtml() + "</section>";
    if (pane === "make" && !making) art();
  }
  if (dragging) ui.insertAdjacentHTML("beforeend", `<div class="dropping pane">${T.drop}</div>`);
}
function paneHtml(): string {
  if (pane === "list") return listPane(queue.items, aside ? -1 : queue.at, scrolls.slip);
  if (pane === "change") return changePane(undo);
  if (pane !== "make") return "";
  if (making) return watchPane(making);
  const it = now(), a = chosenAgent();
  if (!it) return "";
  return a ? makePane({ title: it.title, artist: it.artist, art: draft.art, words: wordsLine(), wish: draft.wish, fine: draft.fine, agents: agents!, agent: a, limits: a.id === "agy" ? null : store.get<Limits | null>("limits:" + a.id, null) }) : needPane(agents, looking);
}
const isUp = (p?: Piece) => !!p && !!stage.play && on[0] === thing(p).theme && previewing;
let previewing = false;
/** The chosen thing in the room, silent, at its best moment. Its picture stands in until it is ready. */
async function preview(p: Piece | undefined) {
  if (!p) return;
  previewAt = 0;
  const t = thing(p), at = Math.max(0, t.best - 3), d = demoDeck();
  const r = await show(t.theme, p.box ? p.box.song : { ...DEMO, title: d.track!.title, artist: d.track!.artist }, p.box ? { table: p.box.table ?? tune?.table, cover: p.box.cover, clock: p.box.clock, at } : { table: tune?.table, cover: SLEEVE, deck: d, memo: {}, at });
  if (r === "ok" && view === "room") { previewing = true; ui.querySelector(".veil")?.classList.add("up"); }
}
function choose(i: number) { const l = pieces(); chosen = Math.max(0, Math.min(l.length - 1, i)); rail = railShow(l, chosen, rail); removing = false; previewing = false; render(); void preview(l[chosen]); }
function go(v: View) {
  const from = view;
  view = v; pane = ""; removing = false; previewing = false;
  if (v === "player") { near = performance.now() + 2600; dressed = -1; void dress(); }
  else opening++;
  if (v === "room") { const l = pieces(), it = boxOf(now()); if (from === "player") { const i = l.findIndex((p) => (worn ? p.box === it : p.skin?.id === skin)); chosen = Math.max(0, i); rail = railTo(l, chosen); } void preview(l[chosen]); }
  if (v === "songs" && theirs === null) void library();
  render();
}
async function library() {
  if (scanning || !mac?.music) return;
  scanning = true; if (view === "songs") render();
  try { theirs = await mac.music.library(); } catch (e) { theirs = []; say((e as Error).message, 12); }
  scanning = false; if (view === "songs") render();
}
/** The cursor is on the thing: its tags come out, and stay a little after it left. */
function awake(ms = 1600) { near = Math.max(near, performance.now() + ms); if (view === "player") ui.querySelector(".player")?.classList.remove("off"); }

const acts: Record<string, (e: HTMLElement) => unknown> = {
  back() { go("player"); }, close() { host.order("close"); },
  prev() { host.order("prev"); }, next() { host.order("next"); }, themes() { host.order("themes"); }, offer() { accept(); },
  songs() { host.order("songs"); }, pin() { host.order("pin"); }, scale(e) { widget?.resize(+e.dataset.k!); },
  "shut-pane"() { pane = ""; render(); },
  // the room
  choose(e) { const i = +e.dataset.i!; if (i !== chosen) choose(i); else main(); },
  use() { const s = pieces()[chosen]?.skin; if (!s) return; skin = s.id; store.set("player", skin); peek = turn; go("player"); },
  wear() {
    const b = pieces()[chosen]?.box;
    if (!b) return;
    plain.delete(b.id); store.set("plain", [...plain]); broken.delete(b.id); peek = -1;
    if (boxOf(now()) === b && !(now()!.kind === "example" && !wants)) { go("player"); if (sound && !sound.playing() && sound.kind !== "live") { wants = true; sound.play(); } return; }
    const i = sameSongIn(b);
    view = "player"; pane = "";
    if (i >= 0) return load(i);
    if (b.made && b.audio) return add([{ id: b.audio, kind: "file", title: b.song.title, artist: b.song.artist, album: b.song.album, duration: b.song.duration, file: b.audio }], true);
    hush(); aside = exampleItem(b); return open(true);
  },
  "change-this"() { acts.wear(ui); acts.change(ui); },
  reveal() { void mac!.files!.reveal(`${pieces()[chosen].box!.id}/theme.js`); },
  async remove() {
    if (!removing) { removing = true; return render(); }
    const b = pieces()[chosen].box!;
    await mac!.files!.remove(b.id);
    boxes = boxes.filter((x) => x !== b); themed.clear(); fit = null; sync(); choose(chosen - 1);
  },
  // songs
  async file() { try { add((await mac!.music!.pick()).filter((x) => x.kind === "audio" && !x.protected).map(fileItem), true); } catch (e) { say((e as Error).message); } },
  library() { void library(); },
  add(e) { const f = found()[+e.dataset.i!]; if (!f) return; if (f.protected) return say(T.locked); add([fileItem(f)], true); },
  all() { add(found().filter((x) => x.kind === "audio" && !x.protected).map(fileItem), aside?.kind === "example" || !sound?.playing()); },
  take(e) { void load(+e.dataset.i!); render(); },
  cut(e) { const i = +e.dataset.i!, mine = i === queue.at && !aside; const plays = !!sound?.playing(); queue.remove(i); if (mine) void open(plays && !!queue.item); else sync(); keepSoon(); render(); },
  clear() { queue.items = []; queue.at = -1; scrolls.mine = 0; if (!aside) void open(false); else sync(); keepSoon(); render(); },
  async follow() {
    try { const p = heard?.playing ? heard : await mac!.now!.get(); store.set("follow", true); if (p) { follow(p); go("player"); } else say(T.nobody); } catch (e) { say((e as Error).message, 15); }
  },
  "mine-again"() { hush(); aside = null; void open(false); render(); },
  // under a theme
  list() { pane = pane === "list" ? "" : "list"; if (pane) scrolls.slip = Math.max(0, Math.min(queue.items.length * 36 - 288, queue.at * 36 - 110)); render(); },
  classic() { const b = boxOf(now()); if (!b) return; plain.add(b.id); store.set("plain", [...plain]); void dress(); },
  async change() { pane = pane === "change" ? "" : "change"; render(); const b = boxOf(now()); undo = !!b && !!(await mac?.files?.read(`${b.id}/theme.before.js`).catch(() => null)); if (pane === "change" && undo) { const t = ui.querySelector("textarea")?.value; render(); const e = ui.querySelector("textarea"); if (e && t) e.value = t; } ui.querySelector("textarea")?.focus(); },
  "do-change"() { const s = ui.querySelector<HTMLTextAreaElement>(".ask textarea")!.value.trim(), b = boxOf(now()); if (s && b) void start(b, s); },
  async undo() {
    const b = boxOf(now()), old = b && (await mac!.files!.read(`${b.id}/theme.before.js`));
    if (!b || !old) return;
    await mac!.files!.write(`${b.id}/theme.before.js`, b.theme.source); await mac!.files!.write(`${b.id}/theme.js`, old);
    b.theme = loadTheme(old); b.name = b.theme.about.name || b.name; fit = null; pane = ""; broken.delete(b.id);
    await dress();
  },
  // making
  agent(e) { const a = agents?.find((x) => x.id === e.dataset.id); if (a && ready(a)) { store.set("agent", a.id); render(); } },
  quick() { draft.fine = false; render(); }, fine() { draft.fine = true; render(); },
  start() { if (known && now()?.title.trim()) void start(null, draft.wish.trim()); },
  again() { const o = making!.order; making = null; if (sameSong(o.song, now())) void start(o.changing, o.wish); else { pane = ""; render(); offerNow(); } },
  forget() { making = null; pane = ""; render(); offerNow(); },
  "stop-making"() { making?.stop(); making = null; pane = ""; render(); offerNow(); },
  "look-again"() { void ask(true); render(); },
};
/** What the chosen thing's main button does. */
const main = () => { const p = pieces()[chosen]; if (p?.skin) acts.use(ui); else if (p?.box && can(p.box) !== "none") acts.wear(ui); };

// ---- The hand

ui.addEventListener("click", (e) => {
  const at = (e.target as HTMLElement).closest?.("[data-act]") as HTMLElement | null;
  if (at) { e.stopPropagation(); void acts[at.dataset.act!]?.(at); }
});
ui.addEventListener("input", (e) => {
  const at = e.target as HTMLInputElement, name = at.dataset.in, it = now();
  if (name === "query") { query = at.value; scrolls.theirs = 0; list("theirs"); }
  else if (name === "wish") draft.wish = at.value;
  else if (it && (name === "title" || name === "artist")) { it[name] = at.value; clearTimeout(typed); typed = setTimeout(() => void rename(), 900) as any; }
});
/** One list, drawn again where it is now. */
function list(name: string) {
  const e = ui.querySelector<HTMLElement>(`[data-list="${name}"]`), h = name === "slip" ? 288 : name === "mine" ? MINE.h : THEIRS.h, l = name === "theirs" ? theirRows(found()) : mineRows(queue.items);
  scrolls[name] = Math.max(0, Math.min(l.length * 36 - h, scrolls[name]));
  if (e) e.innerHTML = rows(l, scrolls[name], { row: 36, h }, name === "theirs" ? "add" : "take", { on: name === "theirs" || aside ? -1 : queue.at, cut: name === "mine" });
}
addEventListener("wheel", (e) => {
  const at = (e.target as HTMLElement)?.closest?.<HTMLElement>("[data-list]")?.dataset.list ?? (view === "songs" ? (e.clientX * (960 / innerWidth) < 480 ? "mine" : "theirs") : pane === "list" ? "slip" : "");
  if (at) { scrolls[at] += e.deltaY; list(at); }
  else if (view === "room") { const l = pieces(), t = ui.querySelector<HTMLElement>(".track"); rail = Math.max(0, Math.min(railEnd(l), rail + e.deltaY + e.deltaX)); if (t) { t.style.transform = `translateX(${-rail}px)`; t.parentElement!.style.cssText = railFade(l, rail); } }
  else if (view === "player" && !worn) { const r = stage.play?.kit.controls_.rows; if (r) goal = Math.max(0, Math.min(lowest(), goal + e.deltaY / r.row)); }
});
addEventListener("keydown", (e) => {
  if (/INPUT|TEXTAREA/.test((document.activeElement as HTMLElement)?.tagName ?? "")) return;
  const side = e.code === "ArrowLeft" ? -1 : e.code === "ArrowRight" ? 1 : 0, up = e.code === "ArrowUp" ? 1 : e.code === "ArrowDown" ? -1 : 0;
  if (e.code === "Escape") { if (pane) acts["shut-pane"](ui); else if (view !== "player") go("player"); }
  else if (e.code === "Space") { e.preventDefault?.(); if (!e.repeat) toggle(); }
  else if (view === "room" && side) { choose(chosen + side); }
  else if (view === "room" && e.code === "Enter") main();
  else if (view === "player" && side && sound) { sound.seek(sound.time() + side * 5); awake(); }
  else if (view === "player" && up) host.slide("volume", Math.max(0, Math.min(1, deck.volume + up * 0.05)));
  else if (view === "player" && e.code === "KeyN") host.order("next");
  else if (view === "player" && e.code === "KeyP") host.order("prev");
});

const at = { x: 0, y: 0, down: false, inside: false };
let dragVolume = false, hot: Element | null = null;
const onUi = (e: Event) => !!(e.target as HTMLElement)?.closest?.("[data-act],[data-vol],.pane");
const place = (e: PointerEvent) => { at.x = e.clientX * (960 / innerWidth) - 480; at.y = 270 - e.clientY * (540 / innerHeight); at.inside = !onUi(e); };
// (measured from its tag, which shape.tell() keeps measured: the app only guesses the place of what it is asked about for the first time)
const setVolume = (x: number) => { const tag = ui.querySelector("[data-vol]")?.getBoundingClientRect(); if (!tag?.left) return; host.slide("volume", Math.max(0, Math.min(1, (x - (tag.right - 82)) / 70))); for (const [q, p] of [[".vol u", "width"], [".vol s", "left"]] as const) { const e = ui.querySelector<HTMLElement>(q); if (e) e.style[p] = deck.volume * 70 + "px"; } };
/** Whether the cursor is on the thing in the room. */
const onThing = () => { const p = pieces()[chosen]; if (!p) return false; const b = thing(p).box, h = inRoom(b), x = at.x + 480, y = 270 - at.y; return x > h.x + (h.w * b[0]) / 960 && x < h.x + (h.w * b[2]) / 960 && y > h.y + (h.h * b[1]) / 540 && y < FLOOR + 6; };
addEventListener("pointermove", (e) => {
  place(e); if (!widget || widget.hovered) awake();
  const over = (e.target as HTMLElement)?.closest?.("[data-act]") ?? null;
  if (over !== hot) { hot?.classList.remove("hot"); over?.classList.add("hot"); hot = over; }
  if (dragVolume) return setVolume(e.clientX);
  if (view === "player") stage.play?.drag(at.x, at.y, host);
});
/** what the last press met, for tools/try.ts */
let pressed = "";
addEventListener("pointerdown", (e) => {
  place(e); at.down = true; awake();
  const met = e.target as HTMLElement | null; pressed = `${Math.round(at.x + 480)},${Math.round(270 - at.y)} ${met?.localName ?? "nothing"}.${met?.className ?? ""} ${stage.play?.hit(at.x, at.y) ?? "-"} ${dressed === turn}`;
  if (view !== "player") return;
  if ((e.target as HTMLElement)?.closest?.(".vol")) { dragVolume = true; return setVolume(e.clientX); }
  if (onUi(e) || !stage.play || dressed !== turn) return;
  if (stage.play.down(at.x, at.y)) stage.play.drag(at.x, at.y, host);
});
addEventListener("pointerup", (e) => {
  if (view === "room" && at.down && !onUi(e) && onThing()) main();
  at.down = false; dragVolume = false;
  if (view === "player" && stage.play?.held) { stage.play.up(at.x, at.y, host); for (const [id, m] of Object.entries(memos)) store.set("memo:" + id, Object.fromEntries(Object.entries(m).filter(([, v]) => /number|string|boolean/.test(typeof v)))); }
});
widget?.onHover((over) => { if (over) awake(); else at.inside = false; });
widget?.onChange(() => { deck.pinned = !!widget!.pinned; if (view === "player" && worn) render(); });

// ---- Every frame

const shown: Rect = { ...FULL };
let last = performance.now(), tick = 0, slow = 0, rest = 0;
function frame() {
  requestAnimationFrame(frame);
  const t0 = performance.now(), dt = Math.min(0.1, (t0 - last) / 1000), p = stage.play;
  last = t0;
  if (sound instanceof Recording) sound.tick();
  const piece = view === "room" ? pieces()[chosen] ?? null : null, box = piece ? thing(piece).box : null;
  const want = box ? inRoom(box) : FULL, k = 1 - Math.exp(-dt / 0.14), hidden = view === "songs" || (view === "room" && !isUp(piece ?? undefined)) || (view === "player" && dressed < 0);
  if (was !== piece) { was = piece; Object.assign(shown, want); }
  for (const n of ["x", "y", "w", "h"] as const) { shown[n] += (want[n] - shown[n]) * k; if (Math.abs(want[n] - shown[n]) < 0.3) shown[n] = want[n]; }
  stage.view = shown.w === 960 && !shown.x && !shown.y ? null : { x: shown.x / 960, y: shown.y / 540, w: shown.w / 960, h: shown.h / 540 };
  room.step(view !== "player", piece ? thing(piece).theme.about.palette : null, box ? { x: MIDDLE, half: ((box[2] - box[0]) * want.w) / 1920 } : null, dt);
  if (worn && view === "player" && t0 > near && !pane && !dragVolume) ui.querySelector(".player")?.classList.add("off");
  // a list that has just got longer leaves no empty rows below
  goal = Math.min(goal, lowest());
  deck.scroll += (goal - deck.scroll) * (1 - Math.exp(-dt / 0.09)); if (Math.abs(goal - deck.scroll) < 0.002) deck.scroll = goal;
  if (t0 - tick > 130) { tick = t0; if (notice && t0 > notice.until) { notice = null; if (view === "songs") render(); } offerNow(); shape.tell(hidden ? null : shown, view === "player", view === "player" ? [] : [PANEL]); }
  if (t0 - slow > 1000) { slow = t0; progress(true); if (sound && !aside && queue.item?.kind === "file") store.set("place", { id: queue.item.id, at: Math.round(sound.time()) }); }
  stage.fade += (1 - stage.fade) * (1 - Math.exp(-dt / 0.25));
  if (!p || hidden) { stage.play = null; stage.frame(0, 0, false); stage.play = p; return; }
  Object.assign(p.meter.m.pointer, view === "player" ? at : { inside: false, down: false });
  try {
    if (piece) {
      // the room shows each thing at its best moment, without a sound
      const best = thing(piece).best;
      previewAt += dt;
      if (previewAt > 12) { previewAt = 0; stage.fade = 0; }
      const t = Math.max(0, best - 3 + previewAt), c = piece.box?.clock;
      stage.frame(c ? c.from(t) : t, dt, true);
    } else if (dressed !== turn) stage.frame(rest, dt, false); // the last song's, until this one's is ready
    else {
      const held = p.held?.name === "seek" ? p.held.value : null, t = held === null ? sound?.time() ?? 0 : p.clock ? p.clock.from(held * p.song.duration) : held * p.song.duration;
      rest = t;
      stage.frame(t, dt, !!sound?.playing());
    }
  } catch (e) {
    const why = String((e as Error).stack ?? e).slice(0, 900);
    console.warn("theme stopped:", why);
    stage.close(); on = [];
    if (view !== "player") return;
    if (worn) broken.set(worn.id, why); else badSkins.add(skin);
    worn = null; void dress();
  }
}

// For checks: what is there and where, and a way to press it (tools/app.ts in a browser, tools/try.ts in the app).
const spots = (list: [string, number, number][]) => Object.fromEntries(list.map(([n, x, y]) => [n, [Math.round(x), Math.round(y)]]));
const report = () => ({
  view, pane, title: now()?.title ?? "", worn: worn?.id ?? null, skin, dressed: dressed === turn && view === "player", playing: !!sound?.playing(), time: sound?.time() ?? 0, loud: loudness(), list: queue.items.length, offer: deck.offer,
  pressed, up: view === "room" && previewing, making: making ? { step: stepOf(making), error: making.error, looked: making.progress?.looked.map((l) => l.what) ?? [], findings: making.progress?.findings ?? null } : null, notice: notice?.text ?? null, volume: deck.volume, eq: deck.eqOn, broken: [...broken.values(), ...badSkins],
  where: spots((stage.play?.kit.controls_.buttons ?? []).map((b) => [b.name ?? String(b.do), b.x + 480, 270 - b.y])),
  /** sliders and the progress line, from their beginning to their end */
  lines: Object.fromEntries([...(stage.play?.kit.controls_.sliders ?? []).map((s) => [s.value, s] as const), ["seek", stage.play?.kit.controls_.seek] as const].flatMap(([n, s]) => (s ? [[n, Array.from({ length: 21 }, (_, i) => { const [x, y] = pointAt(s, i / 20); return [x + 480, 270 - y]; })]] : []))),
});
if (!widget) Object.assign(globalThis, { devPress: (o: Order) => host.order(o), devState: report });
else if (app?.tell) setInterval(() => {
  const k = 960 / innerWidth, html: [string, number, number][] = [];
  ui.querySelectorAll<HTMLElement>("[data-act],[data-in],[data-vol]").forEach((e) => { const r = e.getBoundingClientRect(), n = e.dataset.act ?? e.dataset.in ?? "vol"; if (r.width) html.push([n + (e.dataset.i ? ":" + e.dataset.i : e.dataset.id ? ":" + e.dataset.id : ""), (r.left + r.width / 2) * k, (r.top + r.height / 2) * k]); });
  app!.tell!({ ...report(), html: spots(html) });
}, 250);

// ---- Begin

let keeping = 0;
function keepSoon() { clearTimeout(keeping); keeping = setTimeout(() => void mac?.files?.write("queue.json", JSON.stringify(queue)).catch(() => {}), 1200) as any; }
const tuned = Promise.all([assets.bytes("tune.m4a").then((b) => context().decodeAudioData(b)), assets.bytes("tune.table")]).then(([buffer, t]) => { tune = { buffer, table: unpack(new Uint8Array(t))! }; }, (e) => console.warn("no tune:", e));
[skins, boxes] = await Promise.all([installed(), examples()]);
deck.pinned = !!widget?.pinned;
requestAnimationFrame(frame);

async function connect() {
  mac = await app!.open();
  songs = mac.files ? new Songs(mac) : null;
  const s = await shelf(mac);
  boxes = [...s.boxes, ...boxes];
  if (s.broken.length) say(s.broken.map((b) => `${b.name}: ${b.why}`).join(" · ").slice(0, 200), 15);
  try { queue.items = Queue.items(JSON.parse((await mac.files?.read("queue.json")) ?? "null")); } catch { /* a new list then */ }
  mac.now?.watch((p) => {
    const before = heard;
    heard = p;
    if (aside?.kind === "live") {
      if (!p) return (sound as Following).hear({ ...before!, playing: false, at: Date.now(), position: sound!.time() });
      if (same(p, aside)) return sound?.kind === "live" ? (sound as Following).hear(p) : undefined;
      if (p.title) follow(p);
    } else if (p?.playing && p.title && !sound?.playing() && !(before?.playing && before.title === p.title)) follow(p);
  });
  mac.music?.onDrag((over) => { dragging = over; render(); });
  mac.music?.onDrop((l) => { dragging = false; add(l.filter((x) => x.kind === "audio" && !x.protected).map(fileItem), true); if (view === "songs") go("player"); else render(); });
}
if (asking) { try { await connect(); } catch (e) { console.warn("no Mac:", e); mac = null; } asking = false; }
if (!queue.items.length) queue.items = mac ? [TUNE] : [TUNE, ...boxes.filter((b) => b.entry).map(exampleItem)];
if (heard === null && !aside) {
  const place_ = store.get("place", { id: "", at: 0 }), i = Math.max(0, queue.items.findIndex((x) => x.id === place_.id));
  await load(i, false, queue.items[i]?.id === place_.id ? place_.at : 0);
}
if (mac) {
  if (!agents?.some(ready) || Date.now() - agentsAt > 86400_000) void ask(true);
  if (store.get("follow", false)) void (mac as Mac).now?.get().then((p) => { if (p?.playing && !sound?.playing() && aside?.kind !== "live") follow(p); }).catch(() => {});
}
