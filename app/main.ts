// Orgel: players for the desktop, each made for one song. The stage draws the themes; this file is everything around
// them: the room they are shown in, choosing a song, watching Claude make its theme, and the player.
import * as THREE from "three/webgpu";
import { Stage, type Play } from "../stage/stage.ts";
import { loadTheme, type Loaded } from "../stage/load.ts";
import { analyse, unpack, type Analysis } from "../stage/analysis.ts";
import { partsOf } from "../stage/parts.ts";
import { MakeError, Maker, moments, type Facts, type Progress } from "../make/maker.ts";
import { StageBench } from "./bench.ts";
import { assets, boxFor, exampleFor, examples, freeId, giveSong, save, shelf, type Box } from "./boxes.ts";
import { findCover, findWords, flacTags, fromName, NONE, wordsFrom, type Cover, type Words } from "./lookup.ts";
import { inClient, offered, openMac, type Limits, type Mac, type MacFile, type Playing } from "./services.ts";
import { context, Following, Recording, type Sound } from "./sound.ts";
import { language, readerLanguage, speak, T } from "./words.ts";
import { Shape, SIZES, widget, type Rect } from "./widget.ts";
import { FLOOR, MIDDLE, PANEL, Room } from "./room.ts";
import { backdrop } from "../stage/tint.ts";
import { drawDesk } from "../stage/desk.ts";
import type { Song } from "../stage/song.ts";

const ui = document.getElementById("ui")!;
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const FULL: Rect = { x: 0, y: 0, w: 960, h: 540 }, WORK: Rect = { x: MIDDLE - 312, y: 68, w: 624, h: 351 };
/** A thing whose solid part is x0, y0, x1, y1 of its stage, standing in the room. */
function inRoom({ box: [x0, y0, x1, y1] }: { box: [number, number, number, number] }): Rect {
  const k = Math.min(560 / (x1 - x0), 346 / (y1 - y0), 0.86);
  return { x: MIDDLE - (k * (x0 + x1)) / 2, y: FLOOR + 1 - k * y1, w: 960 * k, h: 540 * k };
}
/** px from one small theme to the next in the row */
const STEP = 92, ROW = 872;
/** What a box is called: the examples are in both languages. */
const called = (b: Box) => (b.entry ? (language === "en" && b.entry.en) || b.theme.about : b);
const app = (s: Playing["app"]) => (s === "spotify" ? "Spotify" : "Music");

// ---- State

type View = "home" | "pick" | "sheet" | "work" | "player";
interface Draft {
  title: string; artist: string; album: string; duration: number;
  audio?: string; live?: Playing; buffer?: AudioBuffer; words: Words; cover: Cover | null; art: string;
  state: "reading" | "ready" | "locked"; looking: boolean; wish: string; fine: boolean;
}
interface Work { draft: Draft; song: Song; table: Analysis | null; progress: Progress | null; since: number; loaded: Loaded | null; error: string; changing: Box | null; stop(): void; hearing: number }

let view: View = "home", boxes: Box[] = [], bench: Loaded | null = null, chosen = 0;
let mac: Mac | null = null, macRefused = false, heard: Playing | null = null, limits: Limits | null = null;
let draft: Draft | null = null, work: Work | null = null, forBox: Box | null = null, songs: MacFile[] | null = null, scanning = false, query = "", dragging = false;
let current: Box | null = null, sound: Sound | null = null, wrong = "", notice = "", asking = false, removing = false, busy = false;
let shown: Rect = { ...FULL }, volume = +(localStorage.getItem("volume") ?? 0.9), railAt = 0, listAt = 0, previewAt = 0, near = 0;
let tune: { buffer: AudioBuffer; table: Analysis } | null = null;

const canvas = document.createElement("canvas");
document.body.insertBefore(canvas, document.body.firstChild);
const renderer = new THREE.WebGPURenderer({ canvas, antialias: false });
renderer.setPixelRatio(devicePixelRatio);
renderer.setSize(innerWidth, innerHeight, false);
await renderer.init();
const stage = new Stage(renderer);
const room = new Room(), shape = new Shape(stage, ui);
stage.under = () => room.render(renderer);
// Without a desktop behind it (a browser, a client that opens it in a window) it stands on a drawn one.
if (!widget) {
  document.body.style.background = "#aebcb4";
  if (!inClient()) { const c = document.createElement("canvas"); c.width = 1440; c.height = 810; drawDesk(c.getContext("2d")!, 1440, 810, false); document.body.style.background = `url(${c.toDataURL("image/jpeg", 0.8)}) 0 0/cover`; }
}
addEventListener("resize", () => { renderer.setPixelRatio(devicePixelRatio); renderer.setSize(innerWidth, innerHeight, false); stage.resize(); });

// ---- The stage

const picture = async (c: Cover | null) => { if (!c) return null; try { return await createImageBitmap(new Blob([c.bytes], { type: c.mime })); } catch { return null; } };
let opening = 0, on: unknown[] = [];
/** Puts a theme on the stage; the one that shows stays until it is ready. `at`: where it will begin (s). */
async function show(theme: Loaded, song: Song, o: { table?: Analysis | null; cover?: Cover | null; clock?: Box["clock"]; at?: number } = {}): Promise<boolean> {
  const n = ++opening, what = [theme, song, o.table ?? null, o.cover ?? null];
  if (stage.play && !wrong && what.every((x, i) => x === on[i])) return true;
  const cover = await picture(o.cover ?? null);
  if (n !== opening) return false;
  let next: Play | null = null;
  try {
    next = stage.make(theme.fn, song, o.table ?? null, { cover, clock: o.clock ?? null });
    await stage.warm(next, o.at ?? 0);
    if (n !== opening) { next.dispose(); return false; }
    stage.put(next); on = what; wrong = ""; stage.fade = 0;
    return true;
  } catch (e) { next?.dispose(); if (n === opening) wrong = String((e as Error).stack ?? e).slice(0, 900); return false; }
}
const tableFor = (b: Box) => b.table ?? (b.own ? null : tune?.table ?? null);
/** The chosen box in the frame, silent, at its best moment. Its picture stands in until the box is ready. */
async function preview(b: Box) {
  previewAt = 0;
  const veil = () => ui.querySelector<HTMLElement>(".veil");
  if (await show(b.theme, b.song, { table: tableFor(b), cover: b.cover, clock: b.clock, at: Math.max(0, b.best - 3) })) veil()?.classList.add("up");
}
const onStage = (b: Box) => !!stage.play && on[0] === b.theme && on[1] === b.song;

// ---- Views

function render() {
  if (view === "home") home(); else if (view === "pick") pick(); else if (view === "sheet") sheet(); else if (view === "work") working(); else player();
  if (dragging && view !== "player") ui.insertAdjacentHTML("beforeend", `<div class="dropping pane">${T.drop}</div>`);
}

const shut = () => (widget ? `<button class="shut" data-act="shut" title="${T.close}">×</button>` : "");
const bar = (back = "") => `<div class="logo">Orgel</div><div class="edge">${back || `<button data-act="tongue">${T.other}</button>`}${shut()}</div>`;
function home() {
  const b = boxes[chosen], h = b ? inRoom(b) : null, px = (n: number) => n.toFixed(1) + "px";
  ui.innerHTML = `<section>${bar()}
    ${b ? `<div class="about"><div class="kick">${b.made ? T.mine : T.example}${!b.made && b.own ? " · " + T.ownSong : ""}</div><h1>${esc(called(b).name)}</h1><h2>${esc(b.song.title)}<span>${esc(b.song.artist)}</span></h2><p>${esc(called(b).note)}</p>
      <div class="acts"><button class="go" data-act="listen">${T.listen}</button>${mac?.claude && b.made ? `<button class="soft" data-act="change">${T.change}</button>` : ""}${mac && !b.made && !b.own ? `<button class="soft" data-act="bring">${T.bringMine}</button>` : ""}</div>
      ${b.made ? `<div class="acts more"><button data-act="reveal">${T.reveal}</button><button data-act="remove">${removing ? T.removeSure : T.remove}</button></div>` : ""}</div>
    <img class="veil${onStage(b) ? " up" : ""}" src="${b.poster}" style="left:${px(h!.x + (h!.w * b.box[0]) / 960)};top:${px(h!.y + (h!.h * b.box[1]) / 540)};width:${px((h!.w * (b.box[2] - b.box[0])) / 960)};height:${px((h!.h * (b.box[3] - b.box[1])) / 540)}">` : ""}
    <div class="rail"><div class="track" style="transform:translateX(${-railAt}px)">
      ${boxes.map((x, i) => `<button class="tile${i === chosen ? " on" : ""}" data-act="choose" data-i="${i}"><i style="background:${backdrop(x.theme.about.palette)}"><img src="${x.poster}"></i><b>${esc(x.song.title)}</b></button>`).join("")}
      ${mac?.claude ? `<button class="tile new" data-act="new"><i>＋</i><b>${T.making}</b></button>` : ""}
    </div></div>
    ${heardLine()}
    ${notice || (!mac && (macRefused || !offered())) ? `<div class="note pane">${esc(notice || (macRefused ? T.refused : T.onlyMac))}</div>` : ""}
  </section>`;
}
function heardLine() {
  if (!heard?.playing || !mac) return "";
  const b = boxFor(boxes, heard.title, heard.artist);
  return `<div class="heard"><span>${esc(T.elsewhere(heard.title))}</span><button data-act="${b ? "open-heard" : "make-heard"}">${b ? T.open : T.makeFor}</button></div>`;
}

function pick() {
  const list = songs?.filter((s) => s.kind === "audio" && (!query || `${s.title ?? s.name} ${s.artist ?? ""}`.toLowerCase().includes(query.toLowerCase())));
  ui.innerHTML = `<section class="pick">
    ${bar(`<button data-act="home">${T.back}</button>`)}
    <h1 class="title">${forBox ? esc(T.bring(forBox.song.title)) : T.whichSong}</h1>${forBox ? "" : `<div class="under">${T.whichNote}</div>`}
    <div class="col" style="left:44px"><h2>${T.file}</h2><p>${T.fileNote}</p><button class="go" data-act="file">${T.pick}</button></div>
    <div class="col" style="left:344px"><h2>${T.library}</h2>${songs ? (songs.length ? `<input data-in="query" placeholder="${T.search}" value="${esc(query)}"><div class="list" data-list><div class="in" style="transform:translateY(${-listAt}px)">${listHtml(list!)}</div></div>` : `<p>${T.libraryEmpty}</p><button class="soft" data-act="library">${T.look}</button>`) : `<p>${T.libraryNote}</p><button class="soft" data-act="library">${scanning ? T.looking : T.look}</button>`}</div>
    <div class="col" style="left:644px"><h2>${T.live}</h2><p>${T.liveNote}</p>${heard ? `<div class="song" style="height:44px"><b>${esc(heard.title)}</b><span>${esc(heard.artist)} · ${app(heard.app)}</span></div><div style="height:14px"></div><button class="go" data-act="heard">${T.use}</button>` : `<button class="soft" data-act="ask-live">${T.ask}</button>`}</div>
    ${notice ? `<div class="note">${esc(notice)}</div>` : ""}</section>`;
}
const listHtml = (l: MacFile[]) => l.slice(0, 400).map((s) => `<button class="song" data-act="song" data-id="${s.id}"><b>${esc(s.title ?? s.name)}</b><span>${s.protected ? T.locked : esc([s.artist, s.album].filter(Boolean).join(" · "))}</span></button>`).join("");

const wordsLine = (d: Draft) => d.looking ? T.wordsLooking : d.words.lines.length ? (d.words.timed ? T.wordsTimed(d.words.lines.length) : T.wordsPlain(d.words.lines.length)) : T.wordsNone;
function sheet() {
  const d = draft!, ready = exampleFor(boxes, d.title, d.artist), used = limits?.seven_day ?? limits?.weekly;
  ui.innerHTML = `<section class="sheet">
    ${bar(`<button data-act="new">${T.back}</button>`)}
    <h1 class="title">${d.state === "reading" ? T.reading : esc(d.title || "—")}</h1>
    <div class="art" ${d.art ? `style="background-image:url(${d.art})"` : ""}></div>
    <div class="fields"><label>${T.titleLabel}</label><input data-in="title" value="${esc(d.title)}"><label>${T.artistLabel}</label><input data-in="artist" value="${esc(d.artist)}"><div class="small dim" data-words>${wordsLine(d)}</div></div>
    <div class="want"><label>${T.wish}</label><textarea data-in="wish" maxlength="600" placeholder="${T.wishHint}">${esc(d.wish)}</textarea>
      <div class="choice"><button data-act="quick" class="${d.fine ? "" : "on"}"><b>${T.quick}</b><span class="small">${T.quickNote}</span></button><button data-act="fine" class="${d.fine ? "on" : ""}"><b>${T.fine}</b><span class="small">${T.fineNote}</span></button></div>
      ${d.state === "locked" ? `<div class="step">${T.locked}</div>` : `<button class="go" data-act="start">${T.start}</button>`}
      <div class="small dim" style="margin-top:12px">${T.quota}${used ? "<br>" + T.quotaUsed(percent(used.used), when(used.resetsAt)) : ""}</div></div>
    ${ready && !ready.own ? `<div class="have"><span>${esc(T.ready(called(ready).name))}</span><button class="soft" data-act="use-ready">${T.useReady}</button></div>` : ""}
    ${notice ? `<div class="note">${esc(notice)}</div>` : ""}</section>`;
}
const percent = (x: number) => Math.round(x <= 1 ? x * 100 : x);
const when = (t?: number | null) => (t ? new Date(t * (t < 1e12 ? 1000 : 1)).toLocaleDateString(language === "zh" ? "zh-CN" : "en", { month: "short", day: "numeric", hour: "numeric" }) : "");

function working() {
  const w = work!, p = w.progress, c = p?.concept ?? (w.loaded ? { name: w.loaded.about.name, idea: w.loaded.about.note, palette: w.loaded.about.palette } : null);
  ui.innerHTML = `<section>${bar(" ")}
    <div class="about"><div class="kick" data-step></div>
      <h1 data-name>${esc(c?.name ?? w.song.title)}</h1><h2>${esc(w.song.title)}<span>${esc(w.song.artist)}</span></h2><p data-idea>${esc(c?.idea ?? "")}</p><div class="chips" data-chips>${chips(c?.palette)}</div>
      <p class="says" data-says></p>
      <div class="acts">${w.error ? `<button class="go" data-act="again">${T.again}</button>` : ""}<button class="soft" data-act="stop">${w.error ? T.back : T.cancel}</button></div></div>
    <div class="tape" data-tape></div></section>`;
  progress();
}
const chips = (l?: string[]) => (l ?? []).map((x) => `<i style="background:${esc(x)}"></i>`).join("");
const set = (sel: string, html: string) => { const e = ui.querySelector(sel); if (e && e.innerHTML !== html) e.innerHTML = html; };
let told = 0;
/** What changes while Claude works, without drawing the page again. */
function progress(force = true) {
  const w = work;
  if (!w || view !== "work") return;
  const now = Date.now();
  if (!force && now - told < 280) return;
  told = now;
  const p = w.progress, rows = p?.code ? p.code.split("\n") : [];
  const step = w.error ? T.failed : w.hearing < 1 ? T.hearing : !p || p.step === "thinking" ? T.thinking : p.step === "writing" ? T.writing(rows.length) : p.step === "trying" ? T.trying : p.step === "fixing" ? T.fixing : p.step === "looking" ? T.lookingAt(Math.max(1, p.round), Math.max(1, p.rounds)) : T.done;
  set("[data-step]", `${esc(step)}　${T.minutes((now - w.since) / 1000)}`);
  const c = p?.concept;
  if (c && !w.changing) { set("[data-name]", esc(c.name)); set("[data-idea]", esc(c.idea)); set("[data-chips]", chips(c.palette)); }
  set("[data-says]", esc(w.error || p?.says || (w.loaded && p?.step !== "done" && !w.changing ? T.first : "")).slice(0, 420));
  if (rows.length) { const e = ui.querySelector("[data-tape]"), t = rows.slice(-5).map((r) => r.slice(0, 190)).join("\n"); if (e && e.textContent !== t) e.textContent = t; }
}

function player() {
  const b = current!, size = widget ? SIZES.reduce((a, x) => (Math.abs(x - widget!.size) < Math.abs(a - widget!.size) ? x : a)) : 0;
  const note = wrong ? `<span>${T.broke}</span>${b.made && mac?.claude ? `<button class="soft" data-act="repair">${T.repair}</button>` : ""}`
    : notice ? esc(notice)
    : !b.own ? `<span>${T.tuneNote}</span>${mac ? `<button class="soft" data-act="${heardHere(b) ? "use-heard" : "bring"}">${esc(heardHere(b) ? T.follow(app(heard!.app)) : T.bring(b.song.title))}</button>` : ""}` : "";
  ui.innerHTML = `<section class="player${near > performance.now() || asking ? "" : " off"}">
    <div class="tags"><button class="tag" data-act="home">${T.shelf}</button>${mac?.claude && b.made ? `<button class="tag" data-act="ask">${T.change}</button>` : ""}
      ${sound && sound.kind !== "live" ? `<div class="tag vol" data-vol>${T.volume}<span><i></i><u style="width:${volume * 70}px"></u><s style="left:${volume * 70}px"></s></span></div>` : ""}
      ${widget ? `<div class="tag sizes">${SIZES.map((k, i) => `<button data-act="size" data-k="${k}" class="${k === size ? "on" : ""}" style="font-size:${9 + i * 2}px">A</button>`).join("")}</div><button class="tag${widget.pinned ? " on" : ""}" data-act="pin">${widget.pinned ? T.pinned : T.pin}</button><button class="tag" data-act="shut">${T.close}</button>` : ""}</div>
    ${asking ? `<div class="ask pane"><label>${T.changeWhat}</label><textarea data-in="ask" maxlength="600" placeholder="${T.changeHint}"></textarea><div class="acts"><button class="go" data-act="do-change">${T.changeGo}</button><button class="soft" data-act="undo">${T.undo}</button><button class="soft" data-act="ask">${T.close}</button></div></div>` : ""}
    ${note ? `<div class="note pane${notice || wrong ? " stay" : ""}">${note}</div>` : ""}</section>`;
}
const heardHere = (b: Box) => !!heard && boxFor([b], heard.title, heard.artist) === b;
/** The cursor is on the thing: its tags come out, and stay a little after it left. */
function awake(ms = 1600) { near = performance.now() + ms; if (view === "player") ui.querySelector(".player")?.classList.remove("off"); }

function go(v: View) { if (v === "player") near = performance.now() + 2600; view = v; notice = ""; removing = false; asking = false; busy = false; render(); }
let noticeTimer = 0;
function say(s: string, seconds = 8) { notice = s; render(); clearTimeout(noticeTimer); noticeTimer = setTimeout(() => { if (notice === s) { notice = ""; render(); } }, seconds * 1000) as any; }

// ---- Playing

function silence() { sound?.dispose(); sound = null; }
async function listen(b: Box) {
  if (busy) return;
  busy = true;
  try {
    silence();
    current = b; asking = false; go("player"); busy = true;
    if (b.own && b.audio && mac?.music) {
      let bytes: ArrayBuffer;
      try { bytes = await mac.music.read(b.audio); } catch { say(T.localGone, 12); return; }
      const buffer = await context().decodeAudioData(bytes);
      if (current !== b) return;
      if (!b.table) { b.table = await hear(buffer, b.song); await save(mac, b, { real: unbend(b), table: b.table }).catch(() => {}); }
      await show(b.theme, b.song, { table: b.table, cover: b.cover, clock: b.clock });
      start(new Recording(buffer, b.table));
    } else if (b.own) {
      await show(b.theme, b.song, { cover: b.cover, clock: b.clock });
      if (heardHere(b)) follow(heard!); else say(T.needsWatch, 20);
    } else {
      await show(b.theme, b.song, { table: tune!.table });
      start(new Recording(tune!.buffer, tune!.table, b.song.duration));
    }
  } catch (e) { say((e as Error).message, 15); } finally { busy = false; }
}
function start(s: Sound) { if (view !== "player") { s.dispose(); return; } sound = s; s.volume(volume); s.onEnd = () => { /* it rests at its end, as a box does */ }; s.play(); render(); }
function follow(p: Playing) { silence(); const f = new Following(mac!.now!, p); f.onWrong = (e) => say(e.message, 15); sound = f; render(); if (p.position === undefined) void mac!.now!.get().then((q) => { if (q && sound === f) f.hear(q); }).catch((e) => say(e.message, 15)); }
/** The song in its own recording's times, as it is saved. */
function unbend(b: Box): Song {
  if (!b.clock) return { ...b.song, parts: b.made ? b.song.parts : undefined };
  const f = (t: number) => b.clock!.from(t);
  return { ...b.song, parts: undefined, duration: b.table ? b.table.n / 60 : f(b.song.duration), lines: b.song.lines.map((l) => ({ ...l, start: f(l.start), end: f(l.end), chars: l.chars.map((c) => ({ ...c, start: f(c.start), end: f(c.end) })) })) };
}
async function hear(buffer: AudioBuffer, song: Song, onProgress?: (p: number) => void): Promise<Analysis | null> {
  const channels = Array.from({ length: Math.min(2, buffer.numberOfChannels) }, (_, i) => buffer.getChannelData(i));
  return analyse(channels, buffer.sampleRate, song.lines, onProgress);
}
function toggle() { if (!sound) return; if (sound.playing()) sound.pause(); else sound.play(); awake(); }
/** `t` in the theme's time */
function seekTo(t: number) { if (sound) sound.seek(current?.clock ? current.clock.from(t) : t); }

// ---- Choosing a song

async function fromFile(f: MacFile) {
  if (!mac?.music || busy) return;
  if (f.protected) return say(T.locked);
  busy = true;
  const guess = fromName(f.name), d: Draft = { title: f.title ?? guess.title, artist: f.artist ?? guess.artist, album: f.album ?? "", duration: f.duration ?? 0, audio: f.id, words: NONE, cover: null, art: "", state: "reading", looking: true, wish: draft?.wish ?? "", fine: draft?.fine ?? false };
  draft = d; go("sheet"); busy = true;
  try {
    const [info, bytes] = await Promise.all([mac.music.info(f.id), mac.music.read(f.id)]);
    const tags = /\.flac$/i.test(f.name) ? flacTags(bytes) : {};
    d.title = info.title ?? tags.title ?? d.title; d.artist = info.artist ?? tags.artist ?? d.artist; d.album = info.album ?? tags.album ?? d.album;
    d.buffer = await context().decodeAudioData(bytes); d.duration = d.buffer.duration;
    const lyrics = info.lyrics ?? tags.lyrics;
    if (lyrics) d.words = wordsFrom(lyrics, d.duration);
    if (info.artwork) { const a = await mac.music.artwork(f.id); if (a) setCover(d, { bytes: a, mime: new Uint8Array(a)[0] === 0x89 ? "image/png" : "image/jpeg" }); } else if (tags.cover) setCover(d, tags.cover);
    d.state = "ready";
    if (forBox && draft === d) return void (await give(forBox));
  } catch (e) { d.state = f.protected ? "locked" : d.buffer ? "ready" : "locked"; notice = (e as Error).message; }
  finally { busy = false; }
  await look(d);
}
async function fromLive(p: Playing) {
  const d: Draft = { title: p.title, artist: p.artist, album: p.album, duration: p.duration, live: p, words: NONE, cover: null, art: "", state: "ready", looking: true, wish: draft?.wish ?? "", fine: draft?.fine ?? false };
  draft = d;
  if (forBox) return void (await give(forBox));
  go("sheet"); await look(d);
}
function setCover(d: Draft, c: Cover) {
  d.cover = c;
  // a small one to look at: the client's page takes no large pictures in its styles
  void picture(c).then((b) => { if (!b || d.cover !== c) return; d.art = "data:image/jpeg;base64," + shrink(b, 420); const a = view === "sheet" && draft === d ? ui.querySelector<HTMLElement>(".art") : null; if (a) a.style.backgroundImage = `url(${d.art})`; });
}
let lookup = 0;
/** Words and cover for what the sheet says now. */
async function look(d: Draft) {
  const n = ++lookup;
  d.looking = true;
  if (draft === d && view === "sheet") render();
  const [w, c] = await Promise.all([d.words.timed && d.words.from === "file" ? d.words : findWords(mac!, d.title, d.artist, d.duration).catch(() => NONE), d.cover ?? findCover(mac!, d.title, d.artist).catch(() => null)]);
  if (n !== lookup) return;
  if (w.timed || !d.words.lines.length) d.words = w;
  if (c && !d.cover) setCover(d, c);
  d.looking = false;
  if (draft === d && view === "sheet") { if (document.activeElement && /INPUT|TEXTAREA/.test((document.activeElement as HTMLElement).tagName)) { set("[data-words]", wordsLine(d)); const a = ui.querySelector<HTMLElement>(".art"); if (a && d.art) a.style.backgroundImage = `url(${d.art})`; } else render(); }
}
const songOf = (d: Draft): Song => ({ id: "", title: d.title.trim(), artist: d.artist.trim(), album: d.album, duration: d.duration || (d.words.lines.at(-1)?.end ?? 200) + 10, lines: d.words.lines });

/** The person's song goes into an example's box. */
async function give(b: Box) {
  const d = draft!;
  forBox = null;
  say(d.buffer ? T.hearing : T.wordsLooking, 60);
  await look(d);
  const real = { ...songOf(d), title: b.song.title, artist: b.song.artist }, table = d.buffer ? await hear(d.buffer, real) : null, own = giveSong(b, real, { audio: d.audio, table, cover: d.cover });
  boxes = boxes.map((x) => (x.id === b.id ? own : x));
  const id = await freeId(mac!, real).catch(() => real.title);
  await save(mac!, { ...own, id }, { real, table }).catch((e) => say(e.message));
  chosen = boxes.indexOf(own);
  busy = false;
  await listen(own);
}

// ---- Making

async function ready(): Promise<boolean> {
  const s = await mac!.claude!.status();
  if (s.installed && s.signedIn) return true;
  say(s.installed ? T.signedOut + (s.problem ? ` (${s.problem})` : "") : T.noClaude, 30);
  return false;
}
async function make(d: Draft) {
  if (busy) return;
  busy = true;
  if (!(await ready())) { busy = false; return; }
  const song = songOf(d), w: Work = { draft: d, song, table: null, progress: null, since: Date.now(), loaded: null, error: "", changing: null, stop: () => {}, hearing: d.buffer ? 0 : 1 };
  await run(w, async (facts, session, trial) => {
    const m = new Maker(session, trial, facts, { looks: d.fine ? 4 : 2, onProgress: (p) => { if (work === w) { w.progress = p; progress(false); } }, onTheme: (s) => void firstLook(w, s) });
    return m.make();
  }, async (source) => {
    const theme = loadTheme(source), at = moments({ song: w.song, sections: w.song.parts! }), best = (at.find((x) => x.what === "last chorus") ?? at.find((x) => x.what === "first chorus") ?? at[Math.floor(at.length / 2)])?.t ?? 10;
    const b: Box = { id: await freeId(mac!, w.song), made: true, theme, name: theme.about.name || w.progress?.concept?.name || song.title, note: theme.about.note || w.progress?.concept?.idea || "", song: w.song, own: true, clock: null, audio: d.audio, table: w.table, cover: d.cover, poster: "", box: [180, 60, 780, 500], best, wish: d.wish };
    await finish(b, source);
    boxes = [b, ...boxes]; chosen = 0;
    return b;
  });
}
async function change(b: Box, wish: string) {
  if (busy) return;
  busy = true;
  if (!(await ready())) { busy = false; return; }
  const d: Draft = { title: b.song.title, artist: b.song.artist, album: b.song.album, duration: b.song.duration, audio: b.audio, words: NONE, cover: b.cover, art: "", state: "ready", looking: false, wish, fine: false };
  const w: Work = { draft: d, song: b.song, table: b.table, progress: null, since: Date.now(), loaded: b.theme, error: "", changing: b, stop: () => {}, hearing: 1 };
  await run(w, (facts, session, trial) => new Maker(session, trial, facts, { onProgress: (p) => { if (work === w) { w.progress = p; progress(false); } }, onTheme: (s) => void firstLook(w, s) }).change(b.theme.source, wish), async (source) => {
    b.theme = loadTheme(source); b.name = b.theme.about.name || b.name; b.note = b.theme.about.note || b.note;
    await finish(b, source);
    return b;
  });
}
async function finish(b: Box, source: string) {
  const trial = new StageBench(renderer, b.song, b.table, await picture(b.cover)), p = await trial.portrait(source, b.best);
  if (p) { b.poster = p.url; b.box = p.box; }
  trial.dispose();
  await save(mac!, b, { real: b.song, theme: source, poster: b.poster, table: b.table });
}
async function firstLook(w: Work, source: string) {
  if (work !== w) return;
  w.loaded = loadTheme(source);
  await show(w.loaded, w.song, { table: w.table, cover: w.draft.cover });
  // where the song is now, not from its beginning: it has been playing
  progress();
}
/** Song and Claude together, from the first word to the last. */
async function run(w: Work, job: (facts: Facts, session: any, trial: StageBench) => Promise<string>, done: (source: string) => Promise<Box>) {
  const d = w.draft, wasPlaying = w.changing ? sound?.time() ?? 0 : 0;
  silence();
  work = w; go("work"); busy = true;
  let stopped = false, session: { close(): void } | null = null, trial: StageBench | null = null;
  w.stop = () => { stopped = true; session?.close(); trial?.dispose(); };
  try {
    if (d.audio && !d.buffer && mac!.music) d.buffer = await context().decodeAudioData(await mac!.music.read(d.audio));
    // While Claude thinks, the song plays in the plain box.
    if (!w.loaded && bench) await show(bench, w.song, { cover: d.cover });
    if (d.buffer) { sound = new Recording(d.buffer, w.table); sound.volume(volume * 0.8); sound.seek(wasPlaying); sound.play(); }
    if (d.buffer && !w.table) {
      w.table = await hear(d.buffer, w.song, (p) => { w.hearing = Math.min(0.99, p); progress(false); });
      w.hearing = 1;
      if (work === w && bench && !w.loaded) await show(bench, w.song, { table: w.table, cover: d.cover });
    }
    if (stopped) return;
    w.song = { ...w.song, parts: w.song.parts ?? (w.table?.sections.length ? w.table.sections : partsOf(w.song.lines, w.song.duration)) };
    const cover = await picture(d.cover);
    trial = new StageBench(renderer, w.song, w.table, cover);
    const guide = await assets.text("guide.md"), talk = await mac!.claude!.open({ system: guide, model: "opus", effort: d.fine ? "high" : "medium" });
    session = talk;
    const energy = w.table ? Array.from({ length: 60 }, (_, i) => w.table!.energy[Math.min(w.table!.n - 1, Math.floor(((i + 0.5) / 60) * w.table!.n))] / 255) : undefined;
    const small = cover ? { mime: "image/jpeg", data: shrink(cover) } : null;
    const facts: Facts = { song: w.song, sections: w.song.parts!, bpm: w.table?.bpm ?? w.song.bpm ?? 0, hasSound: !!w.table, energy, cover: small, colors: undefined, wish: d.wish, language: readerLanguage };
    const source = await job(facts, { say: async (parts: any, onText: any) => { const r = await talk.say(parts, onText); limits = r.limits ?? limits; return r.text; } }, trial);
    if (stopped) return;
    const at = sound?.time() ?? 0, b = await done(source);
    talk.close(); trial.dispose();
    work = null; busy = false;
    // The song goes on in its own box.
    current = b;
    await show(b.theme, b.song, { table: b.table, cover: b.cover, clock: b.clock });
    go("player");
    if (!sound && heardHere(b)) follow(heard!); else if (sound && at < 0.1) sound.play();
  } catch (e) {
    session?.close(); trial?.dispose();
    if (stopped) return;
    w.error = e instanceof MakeError ? e.message : (e as Error).message;
    busy = false;
    if (work === w) render();
  } finally { busy = false; }
}
function shrink(b: ImageBitmap, size = 640): string { const k = Math.min(1, size / Math.max(b.width, b.height)), c = document.createElement("canvas"); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext("2d")!.drawImage(b, 0, 0, c.width, c.height); const s = c.toDataURL("image/jpeg", 0.85); return s.slice(s.indexOf(",") + 1); }

// ---- Doing

const acts: Record<string, (e: HTMLElement) => unknown> = {
  home() { silence(); work = null; forBox = null; current = null; go("home"); if (boxes[chosen]) void preview(boxes[chosen]); },
  choose(e) { const i = +e.dataset.i!; if (i === chosen) return listen(boxes[i]); chosen = i; removing = false; render(); void preview(boxes[i]); },
  tongue() { speak(language === "zh" ? "en" : "zh"); render(); },
  shut() { silence(); widget?.close(); },
  size(e) { widget?.resize(+e.dataset.k!); }, pin() { widget?.pin(!widget.pinned); },
  listen() { if (boxes[chosen]) void listen(boxes[chosen]); },
  new() { forBox = null; go("pick"); if (!songs) void acts.library(ui); },
  bring() { forBox = current ?? boxes[chosen]; silence(); go("pick"); },
  async library() { if (scanning || !mac?.music) return; scanning = true; render(); try { songs = await mac.music.library(); } catch (e) { notice = (e as Error).message; } scanning = false; if (view === "pick") render(); },
  async file() { const l = await mac!.music!.pick(), f = l.find((x) => x.kind === "audio"); if (f) await fromFile(f); },
  song(e) { const f = songs?.find((x) => x.id === e.dataset.id); if (f) void fromFile(f); },
  async "ask-live"() { try { const p = await mac!.now!.get(); if (p) { heard = p; render(); } else say(T.nobody); } catch (e) { say((e as Error).message, 15); } },
  heard() { if (heard) void fromLive(heard); },
  "make-heard"() { forBox = null; if (heard) void fromLive(heard); },
  "open-heard"() { const b = heard && boxFor(boxes, heard.title, heard.artist); if (!b) return; chosen = boxes.indexOf(b); if (b.own) void listen(b); else { forBox = b; void fromLive(heard!); } },
  "use-heard"() { if (heard && current) { forBox = current; void fromLive(heard); } },
  "use-ready"() { const b = exampleFor(boxes, draft!.title, draft!.artist); if (b) void give(b); },
  quick() { draft!.fine = false; render(); }, fine() { draft!.fine = true; render(); },
  start() { if (draft?.state === "ready" && draft.title.trim()) void make(draft); },
  stop() { const w = work; w?.stop(); if (w?.changing) { work = null; void listen(w.changing); } else acts.home(ui); },
  again() { const w = work!; work = null; busy = false; if (w.changing) void change(w.changing, w.draft.wish); else void make(w.draft); },
  change() { const b = boxes[chosen]; void listen(b).then(() => { asking = true; render(); }); },
  ask() { asking = !asking; render(); if (asking) ui.querySelector("textarea")?.focus(); },
  "do-change"() { const s = ui.querySelector<HTMLTextAreaElement>(".ask textarea")!.value.trim(); if (s && current) void change(current, s); },
  repair() { if (current) void change(current, `It stopped while playing with this error; repair it and change nothing else:\n${wrong}`); },
  async undo() {
    const b = current!, old = await mac!.files!.read(`${b.id}/theme.before.js`);
    if (!old) return;
    b.theme = loadTheme(old); b.name = b.theme.about.name || b.name; await finish(b, old);
    await show(b.theme, b.song, { table: b.table, cover: b.cover, clock: b.clock }); asking = false; render();
  },
  reveal() { void mac!.files!.reveal(`${boxes[chosen].id}/theme.js`); },
  async remove() { if (!removing) { removing = true; return render(); } const b = boxes[chosen]; await mac!.files!.remove(b.id); boxes = boxes.filter((x) => x !== b); chosen = Math.min(chosen, boxes.length - 1); acts.home(ui); },
};
ui.addEventListener("click", (e) => {
  const at = (e.target as HTMLElement).closest?.("[data-act]") as HTMLElement | null;
  if (at) { e.stopPropagation(); void acts[at.dataset.act!]?.(at); }
});
let typed = 0;
ui.addEventListener("input", (e) => {
  const at = e.target as HTMLInputElement, name = at.dataset.in;
  if (name === "query") { query = at.value; listAt = 0; const l = songs!.filter((s) => s.kind === "audio" && `${s.title ?? s.name} ${s.artist ?? ""}`.toLowerCase().includes(query.toLowerCase())), box = ui.querySelector<HTMLElement>(".list .in"); if (box) { box.style.transform = ""; box.innerHTML = listHtml(l); } }
  else if (draft && (name === "title" || name === "artist")) { draft[name] = at.value; clearTimeout(typed); const d = draft; typed = setTimeout(() => { if (d.words.from !== "file") d.words = NONE; void look(d); }, 900) as any; }
  else if (draft && name === "wish") draft.wish = at.value;
});
addEventListener("wheel", (e) => {
  if (view === "home") { railAt = Math.max(0, Math.min(Math.max(0, (boxes.length + (mac ? 1 : 0)) * STEP - ROW), railAt + e.deltaY + e.deltaX)); const t = ui.querySelector<HTMLElement>(".track"); if (t) t.style.transform = `translateX(${-railAt}px)`; }
  else if (view === "pick") { const t = ui.querySelector<HTMLElement>(".list .in"); if (t) { listAt = Math.max(0, Math.min(Math.max(0, t.children.length * 37 - 222), listAt + e.deltaY)); t.style.transform = `translateY(${-listAt}px)`; } }
});
addEventListener("keydown", (e) => {
  if (/INPUT|TEXTAREA/.test((document.activeElement as HTMLElement)?.tagName ?? "")) return;
  if (e.code === "Escape") { if (asking) acts.ask(ui); else if (view === "player" || view === "pick") acts.home(ui); else if (view === "sheet") acts.new(ui); }
  else if (view === "player" && e.code === "Space") { e.preventDefault?.(); if (!e.repeat) toggle(); }
  else if (view === "player" && sound && (e.code === "ArrowLeft" || e.code === "ArrowRight")) { sound.seek(sound.time() + (e.code === "ArrowLeft" ? -5 : 5)); awake(); }
  else if (view === "home" && (e.code === "ArrowLeft" || e.code === "ArrowRight")) { const i = Math.max(0, Math.min(boxes.length - 1, chosen + (e.code === "ArrowLeft" ? -1 : 1))); if (i !== chosen) { chosen = i; railAt = Math.max(0, Math.min((boxes.length + 1) * STEP - ROW, i * STEP - 300)); render(); void preview(boxes[i]); } }
  else if (view === "home" && e.code === "Enter") acts.listen(ui);
});

// The pointer over the theme: its own play button and progress line
const at = { x: 0, y: 0, down: false, inside: false };
let dragSeek = false, dragVolume = false;
const place = (e: { clientX: number; clientY: number }) => { const k = 960 / innerWidth; at.x = e.clientX * k - 480; at.y = 270 - e.clientY * (540 / innerHeight); at.inside = true; };
const onUi = (e: Event) => !!(e.target as HTMLElement)?.closest?.("[data-act],[data-vol],.pane");
// (measured from its tag, which shape.tell() keeps measured: the client only guesses the place of what it is asked about for the first time)
const setVolume = (x: number) => { const tag = ui.querySelector("[data-vol]")?.getBoundingClientRect(); if (!tag?.left) return; volume = Math.max(0, Math.min(1, (x - (tag.right - 82)) / 70)); localStorage.setItem("volume", String(volume)); sound?.volume(volume); for (const [q, p] of [[".vol u", "width"], [".vol s", "left"]] as const) { const e = ui.querySelector<HTMLElement>(q); if (e) e.style[p] = volume * 70 + "px"; } };
/** Whether the cursor is on the thing the chosen box holds. */
const onThing = () => { const b = boxes[chosen]; if (!b) return false; const h = inRoom(b), x = at.x + 480, y = 270 - at.y; return x > h.x + (h.w * b.box[0]) / 960 && x < h.x + (h.w * b.box[2]) / 960 && y > h.y + (h.h * b.box[1]) / 540 && y < FLOOR + 6; };
let hot: Element | null = null;
addEventListener("pointermove", (e) => {
  place(e); if (!widget || widget.hovered) awake();
  const over = (e.target as HTMLElement)?.closest?.("[data-act]") ?? null;
  if (over !== hot) { hot?.classList.remove("hot"); over?.classList.add("hot"); hot = over; }
  if (dragVolume) return setVolume(e.clientX);
  const p = stage.play;
  if (dragSeek && p) { const q = p.along(at.x, at.y, true); if (q !== null) scrub = q; }
});
let scrub: number | null = null;
addEventListener("pointerdown", (e) => {
  place(e); at.down = true; awake();
  if (view !== "player") return;
  if ((e.target as HTMLElement)?.closest?.(".vol")) { dragVolume = true; return setVolume(e.clientX); }
  if (onUi(e) || !stage.play) return;
  const what = stage.play.hit(at.x, at.y);
  if (what === "play") toggle(); else if (what === "seek") { dragSeek = true; scrub = stage.play.along(at.x, at.y, true); }
});
addEventListener("pointerup", (e) => {
  if (view === "home" && at.down && !onUi(e) && onThing()) acts.listen(ui);
  at.down = false; dragVolume = false;
  if (dragSeek && scrub !== null && stage.play) seekTo(scrub * stage.play.song.duration);
  dragSeek = false; scrub = null;
});
widget?.onHover((over) => { if (over) awake(); else at.inside = false; });
widget?.onChange(() => { if (view === "player") render(); });

// ---- Every frame

let last = performance.now(), told2 = 0, was: Box | undefined, made: { of: Play; box: Box["box"] } | null = null;
function frame() {
  requestAnimationFrame(frame);
  const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (sound instanceof Recording) sound.tick();
  const b = boxes[chosen], want = view === "home" && b ? inRoom(b) : view === "work" ? (made && made.of === stage.play ? inRoom(made) : WORK) : FULL, k = 1 - Math.exp(-dt / 0.14), hidden = view === "pick" || view === "sheet" || (view === "home" && !!b && !onStage(b)) || (view === "work" && on[0] !== (work?.loaded ?? bench)) || (view === "player" && !!current && !onStage(current));
  if (view === "home" && was !== b) { was = b; Object.assign(shown, want); }
  for (const n of ["x", "y", "w", "h"] as const) { shown[n] += (want[n] - shown[n]) * k; if (Math.abs(want[n] - shown[n]) < 0.3) shown[n] = want[n]; }
  stage.view = shown.w === 960 && !shown.x && !shown.y ? null : { x: shown.x / 960, y: shown.y / 540, w: shown.w / 960, h: shown.h / 540 };
  // what Claude is making right now: where it is solid is known once it has been looked at
  if (view === "work" && stage.play && made?.of !== stage.play && shape.of === stage.play) { const q = shape.box; if (q) made = { of: stage.play, box: [q.x, q.y, q.x + q.w, q.y + q.h] }; }
  const bare = view === "pick" || view === "sheet";
  room.step(view !== "player", view === "home" ? b?.theme.about.palette ?? null : view === "work" ? work?.progress?.concept?.palette ?? work?.loaded?.about.palette ?? null : null, bare ? null : view === "work" ? (made && made.of === stage.play ? { x: MIDDLE, half: ((made.box[2] - made.box[0]) * want.w) / 1920 } : null) : b ? { x: MIDDLE, half: ((b.box[2] - b.box[0]) * want.w) / 1920 } : null, dt);
  if (view === "player" && now > near && !asking && !dragVolume) ui.querySelector(".player")?.classList.add("off");
  if (now - told2 > 130) { told2 = now; shape.tell(hidden || wrong ? null : shown, view === "player", view === "player" ? [] : [PANEL]); }
  const p: Play | null = hidden ? null : stage.play;
  stage.fade += (1 - stage.fade) * (1 - Math.exp(-dt / 0.25));
  if (!p || wrong) { blank(); return; }
  Object.assign(p.meter.m.pointer, view === "player" ? at : { inside: false, down: false });
  try {
    if (view === "home") {
      // the room shows each theme at its best moment, without a sound
      const best = b ? b.best : 10;
      previewAt += dt;
      if (previewAt > 16) { previewAt = 0; stage.fade = 0; }
      const t = Math.max(0, best - 3 + previewAt);
      stage.frame(b?.clock ? b.clock.from(t) : t, dt, true);
    } else if (view === "work") {
      const t = sound ? sound.time() : (now - (work?.since ?? now)) / 1000;
      stage.frame(t % (p.song.duration || 60), dt, sound ? sound.playing() : true);
    } else {
      const t = scrub !== null && dragSeek ? (p.clock ? p.clock.from(scrub * p.song.duration) : scrub * p.song.duration) : sound?.time() ?? 0;
      stage.frame(t, dt, !!sound?.playing());
    }
  } catch (e) { wrong = String((e as Error).stack ?? e).slice(0, 900); console.warn("theme stopped:", wrong); if (view === "player") render(); }
}
function blank() { const q = stage.play; stage.play = null; stage.frame(0, 0, false); stage.play = q; }

// ---- Begin

render();
requestAnimationFrame(frame);
setInterval(() => progress(), 1000);
await Promise.all([
  examples().then((l) => { boxes = l; render(); }),
  assets.text("themes/workbench.js").then((s) => { bench = loadTheme(s); }).catch(() => {}),
  Promise.all([assets.bytes("tune.m4a").then((b) => context().decodeAudioData(b)), assets.bytes("tune.table")]).then(([buffer, t]) => { tune = { buffer, table: unpack(new Uint8Array(t))! }; }),
]);
if (view === "home" && boxes[chosen]) void preview(boxes[chosen]);
if (offered()) {
  try {
    mac = await openMac();
    const s = await shelf(mac, boxes);
    boxes = s.boxes;
    if (s.broken.length) notice = s.broken.map((b) => `${b.name}: ${b.why}`).join(" · ").slice(0, 200);
    mac.now?.watch((p) => {
      const same = heard?.title === p?.title && heard?.artist === p?.artist && heard?.playing === p?.playing;
      heard = p;
      if (sound instanceof Following && p) { if (current && heardHere(current)) sound.hear(p); else if (!same) say(T.elsewhere(p.title)); }
      else if (view === "player" && current?.own && !current.audio && p && heardHere(current) && !sound) { notice = ""; follow(p); }
      else if (!same && (view === "home" || view === "pick")) render();
    });
    mac.music?.onDrag((over) => { dragging = over; if (view !== "work") render(); });
    mac.music?.onDrop((l) => { dragging = false; const f = l.find((x) => x.kind === "audio"); if (f && view !== "work") { if (view === "player" && current && !current.own) forBox = current; silence(); void fromFile(f); } else render(); });
  } catch { macRefused = true; }
  if (view === "home") { render(); if (boxes[chosen]) void preview(boxes[chosen]); }
}
