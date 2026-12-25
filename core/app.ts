// The app without its windows: what is in the list, what plays, which theme it wears and why, what is being made. The
// windows (Swift) get it as State, part by part, and answer with acts; the stage (page/main.ts) draws and is told what
// to open. Nothing in here knows AppKit or three.js, so all of it is tested without a Mac (test/core.test.ts).
import { errorText } from "../stage/load.ts";
import { Deck, type Offer, type Order, type Track } from "../stage/deck.ts";
import { DEMO } from "../stage/demo.ts";
import type { Song as StageSong } from "../stage/song.ts";
import { Warp } from "../stage/warp.ts";
import { match, Themes, type Match, type Use } from "../songs/match.ts";
import type { Tried } from "../make/maker.ts";
import type { Agent, Host } from "./host.ts";
import { Knowledge, type Known } from "./known.ts";
import { Library, songId, wanted, type Song } from "./library.ts";
import { Making, type Note, type Trial } from "./making.ts";
import { Queue } from "./queue.ts";
import { FILE, readSettings, writeSettings, type Settings } from "./settings.ts";
import { Shelf, type Collection, type GitHub, type Player, type Theme } from "./shelf.ts";
import { shown, wear } from "./wear.ts";
import { stepOf, T, whyOf } from "./words.ts";

/** What plays: a song of the list, the app's own tune, or a theme shown with that tune. */
type Item = { kind: "song"; song: Song } | { kind: "tune" } | { kind: "try"; theme: Theme };
export interface Work { id: string; text: string; done: number; of: number; error?: string }
const NEXT = { off: "all", all: "one", one: "off" } as const;
const TUNE = "app:assets/tune.m4a", TABLE = "app:assets/tune.table";
const ready = (a: Agent) => a.installed && a.signedIn;
const later = <T,>() => { let done!: (v: T) => void; const p = new Promise<T>((r) => (done = r)); return { p, done }; };

export class App {
  readonly library: Library; readonly shelf: Shelf; readonly knowledge: Knowledge; readonly queue: Queue;
  settings!: Settings;
  private readonly host: Host; private raw: Record<string, unknown> = {}; private problems: string[] = [];
  private readonly deck = new Deck();
  private themes = new Themes([]); private worn = new Map<string, Match>();
  /** shown or played without being in the list */
  private aside: Item | null = null;
  private known: Known | null = null; private hearing: Promise<Known> | null = null;
  private turn = 0; private wants = false; private clock = { t: 0, at: 0, playing: false }; private length = 0;
  /** what the stage was told to open, and what it shows */
  private opened = 0; private asked = ""; private wearing: { theme: Theme | null; match: Match; clock: Warp | null } | null = null;
  private readonly broken = new Map<string, string>(); private readonly badPlayers = new Set<string>();
  /** the turn for which the player is wanted in place of the theme, only this once */
  private peek = -1;
  private notice: { text: string; stop: () => void } | null = null;
  private agents: Agent[] | null = null; private agentsAt = 0; private looking: Promise<void> | null = null;
  private making: Making | null = null; private notes: Record<string, Note> = {};
  private trials = new Map<number, { tried: (t: Tried) => void; portrait: (p: any) => void }>(); private trialNo = 0;
  private memos: Record<string, Record<string, unknown>> = {}; private readonly works = new Map<string, Work>();
  private stageReady = later<void>(); private marked: (() => void) | null = null; private told: Record<string, string> = {}; private waiting = new Set<string>(); private flushing = false;

  constructor(host: Host, chance?: () => number) {
    this.host = host; this.queue = new Queue(chance); this.shelf = new Shelf(host); this.knowledge = new Knowledge(host);
    this.library = new Library(host, () => { this.rematch(); });
  }

  // ---- Beginning

  async open(): Promise<void> {
    const f = this.host.files, json = async (p: string, d: any) => { try { return JSON.parse((await f.read(p)) ?? "null") ?? d; } catch { return d; } };
    await Promise.all([this.readSettings(), this.library.open()]);
    const [deck, queue, notes, memos, wearing] = await Promise.all([json("deck.json", {}), json("queue.json", {}), json("made.json", {}), json("players.json", {}), json("wearing.json", null)]);
    for (const k of ["volume", "muted", "shuffle", "repeat", "eq", "eqOn"] as const) if (k in deck) (this.deck as any)[k] = deck[k];
    this.notes = notes; this.memos = memos;
    await this.shelf.open(this.settings.collections);
    if (wearing?.theme) { this.broken.set(wearing.theme, T.crashed); void f.remove("wearing.json").catch(() => {}); }
    this.reshelved();
    this.queue.items = (Array.isArray(queue.items) ? queue.items : []).filter((id: unknown) => typeof id === "string" && this.library.songs.has(id));
    this.queue.at = Math.min(this.queue.items.length - 1, Math.max(this.queue.items.length ? 0 : -1, queue.at ?? 0));
    this.host.sound.volume(this.level); this.host.sound.equalise(this.deck.eq, this.deck.eqOn);
    this.tellAll();
    await this.start(false, this.item?.kind === "song" ? queue.time ?? 0 : 0);
    void this.look();
    void this.askAgents();
  }
  private async readSettings() {
    const r = readSettings(await this.host.files.read(FILE));
    this.settings = r.settings; this.raw = r.raw; this.problems = r.problems; this.knowledge.online = r.settings.lyrics.online;
  }
  private keepSettings() { this.knowledge.online = this.settings.lyrics.online; const text = writeSettings(this.raw, this.settings); this.lastSettings = text; void this.host.files.write(FILE, text).catch(() => {}); this.tell("settings"); }
  private lastSettings = "";
  /** The folders of songs, looked through again. */
  private async look() {
    const list = this.settings.library.folders.map((f) => this.full(f));
    if (!list.length || this.works.has("songs")) return;
    await this.work("songs", "Looking through your folders", (p) => this.library.look(list, p));
    void this.hashes();
  }
  private full(path: string) { return path.replace(/^~(?=\/)/, this.host.home).replace(/\/$/, ""); }
  /** A theme may name the hash of a file: the files that could be it are read, one after the other. */
  private hashing = false;
  private async hashes() {
    if (this.hashing) return;
    this.hashing = true;
    let changed = false;
    try { for (const s of this.library.songs.values()) if (!s.audio && s.ranges?.length && !s.lost && this.themes.hashed(s.duration)) { await this.library.heard(s); changed = true; } } finally { this.hashing = false; }
    if (changed) this.rematch(true);
  }
  private async work<T>(id: string, text: string, run: (p: (done: number, of: number) => void) => Promise<T>): Promise<T | null> {
    const w: Work = { id, text, done: 0, of: 0 };
    this.works.set(id, w); this.tell("work");
    try { const r = await run((done, of) => { w.done = done; w.of = of; this.tell("work"); }); this.works.delete(id); return r; }
    catch (e) { w.error = (e as Error).message ?? String(e); return null; }
    finally { this.tell("work"); }
  }

  // ---- To the windows

  private tellAll() { for (const p of ["settings", "shelf", "songs", "queue", "now", "making", "agents", "work"]) this.tell(p); }
  /** Each part once, after everything that is happening now. */
  private tell(part: string) {
    this.waiting.add(part);
    if (this.flushing) return;
    this.flushing = true;
    this.host.after(0, () => { this.flushing = false; const list = [...this.waiting]; this.waiting.clear(); for (const p of list) { const v = this.state(p), s = JSON.stringify(v); if (this.told[p] !== s) { this.told[p] = s; this.host.tell(p, v); } } });
  }
  state(part: string): any {
    switch (part) {
      case "settings": return { ...this.settings, problems: this.problems };
      case "songs": return [...this.library.songs.values()].map((s) => { const m = this.matchOf(s), t = this.shelf.theme(m.theme); return { id: s.id, key: songId(s), path: s.path, title: s.title, artist: s.artist, album: s.album, duration: s.duration, added: s.added, theme: t?.id ?? null, themeName: t?.name ?? this.shelf.player(m.player)?.name ?? "", why: whyOf(m), chosen: this.settings.matching.songs[songId(s)] ?? null, lost: !!s.lost, locked: !!s.locked }; });
      case "queue": return { items: this.queue.items, at: this.aside ? -1 : this.queue.at };
      case "shelf": return this.shelfState();
      case "now": return this.nowState();
      case "agents": return { list: this.agents ?? [], looking: !!this.looking, asked: !!this.agents };
      case "work": return [...this.works.values()];
      case "making": return this.makingState();
    }
  }
  private nowState() {
    const it = this.item, n = this.names(it), w = this.wearing, m = w?.match ?? null, d = this.deck;
    return {
      kind: it.kind, song: it.kind === "song" ? it.song.id : null, ...n, playing: this.clock.playing, time: this.clock.t, at: this.clock.at,
      theme: w?.theme?.id ?? null, themeName: w?.theme?.name ?? this.classic(m)?.name ?? "", made: w?.theme?.collection === "mine", why: m ? whyOf(m) : "", suited: it.kind === "song" ? this.matchOf(it.song).theme : null,
      offer: d.offer, notice: this.notice?.text ?? null, volume: d.volume, muted: d.muted, shuffle: d.shuffle, repeat: d.repeat, eq: d.eq, eqOn: d.eqOn,
      words: this.known ? (this.known.words.lines.length ? (this.known.words.timed ? T.wordsTimed : T.wordsPlain)(this.known.words.lines.length) : T.wordsNone) : "", cover: this.known?.cover ?? null,
      /** the solid part of the thing: x0, y0, x1, y1 of 960 × 540 */
      box: w?.theme?.box ?? this.classic(m)?.box ?? null, classic: !w?.theme,
    };
  }
  private shelfState() {
    const have = new Map<string, string>();
    for (const s of this.library.songs.values()) { if (s.lost) continue; for (const c of this.themes.candidates(wanted(s))) if (!have.has(c.id)) have.set(c.id, s.id); }
    const tracks = (c: Collection) => c.tracks.map((t) => ({ title: t.title, artist: t.artist, album: t.album ?? "", duration: t.duration ?? 0, theme: t.theme ?? null, song: (t.theme && have.get(t.theme)) ?? this.songFor(t.title, t.artist, t.duration)?.id ?? null }));
    return {
      collections: this.shelf.collections.map((c) => ({ id: c.id, kind: c.kind, from: c.from, page: c.page ?? null, at: c.at, name: c.name, note: c.note, author: c.author, license: c.license, album: c.album, off: c.off, problems: c.problems, commit: c.commit ?? null, newer: !!c.newer, themes: c.themes.map((t) => t.id), tracks: tracks(c) })),
      themes: this.shelf.collections.flatMap((c) => c.themes).map((t) => ({ id: t.id, collection: t.collection, name: t.name, note: t.note, author: t.author, license: t.license, title: t.song.title, artist: t.song.artist, duration: t.song.duration, poster: t.poster, at: t.at, colors: t.song.colors ?? [], song: have.get(t.id) ?? null, broken: this.broken.get(t.id) ?? null, before: !!this.notes[t.id]?.before, findings: this.notes[t.id]?.findings ?? null })),
      players: this.shelf.players.map((p) => ({ id: p.id, name: p.name, note: p.note, poster: p.poster })),
    };
  }
  private songFor(title: string, artist: string, duration = 0): Song | null {
    const one = new Themes([{ id: "x", rank: 0, song: { format: 1, title, artist, duration, times: "" } }]);
    for (const s of this.library.songs.values()) if (!s.lost && one.candidates({ ...wanted(s), prints: undefined }).length) return s;
    return null;
  }
  private makingState() {
    const m = this.making, p = m?.progress;
    return !m ? null : { title: m.order.song.title, artist: m.order.song.artist, song: m.order.song.id, changing: m.order.changing?.id ?? null, agent: m.order.agent.name, step: p?.step ?? "researching", text: m.error ? T.failed : stepOf(m), share: m.share, since: m.since, error: m.error, shot: m.shot, idea: p?.concept ? { name: p.concept.name, idea: p.concept.idea, palette: p.concept.palette } : null, findings: p?.findings ?? null, looked: (p?.looked ?? []).slice(-12), says: (p?.says ?? "").slice(-600), code: (p?.code ?? "").slice(-1200), lines: m.lines };
  }

  // ---- What plays, and what it wears

  private get item(): Item { if (this.aside) return this.aside; const s = this.library.songs.get(this.queue.item ?? ""); return s ? { kind: "song", song: s } : { kind: "tune" }; }
  private names(it: Item) { return it.kind === "song" ? { title: it.song.title, artist: it.song.artist, album: it.song.album, duration: this.length || it.song.duration } : it.kind === "try" ? { title: it.theme.song.title, artist: it.theme.song.artist, album: "", duration: it.theme.song.duration } : { title: DEMO.title, artist: DEMO.artist, album: "", duration: DEMO.duration }; }
  private get level() { return this.deck.muted ? 0 : this.deck.volume; }
  private matchOf(s: Song): Match { let m = this.worn.get(s.id); if (!m) this.worn.set(s.id, (m = match(wanted(s), this.themes, this.settings.matching))); return m; }
  /** Songs, themes or rules have changed: who wears what is looked up anew. */
  private rematch(dress = false) { this.worn.clear(); this.tell("songs"); this.tell("shelf"); this.sync(); if (dress) void this.dress(); }
  private reshelved() { this.themes = new Themes(this.shelf.offered); this.rematch(); void this.hashes(); }
  time() { const c = this.clock; return Math.max(0, Math.min(this.length || Infinity, c.t + (c.playing ? (this.host.now() - c.at) / 1000 : 0))); }

  /** What the song that plays should wear now. */
  private suit(): { theme: Theme | null; match: Match } {
    const it = this.item, none: Match = { theme: null, why: null };
    if (it.kind === "tune") return { theme: null, match: none };
    if (it.kind === "try") return { theme: this.broken.has(it.theme.id) ? null : it.theme, match: { theme: it.theme.id, why: null } };
    const m = this.matchOf(it.song), t = this.shelf.theme(m.theme);
    return t && !this.broken.has(t.id) && this.peek !== this.turn ? { theme: t, match: m } : { theme: null, match: m };
  }
  /** The player for a song without a theme: the one its rule names, else the listener's, and never one that has failed. */
  private classic(m?: Match | null): Player | undefined { const ok = (p?: Player) => (p && !this.badPlayers.has(p.id) ? p : undefined); return ok(this.shelf.player(m?.player)) ?? ok(this.shelf.player(this.settings.player)) ?? this.shelf.players.find((p) => ok(p)); }
  /** The song's theme if it has one, else the listener's player. */
  private async dress(): Promise<void> {
    await this.stageReady.p;
    const it = this.item, { theme, match: m } = this.suit(), k = this.known, h = this.host, own = it.kind !== "song", table = own ? TABLE : k?.table ?? null, cover = it.kind === "song" ? k?.cover ?? null : null;
    const player = this.classic(m);
    let song: StageSong, clock: [number, number][] | null = null;
    if (theme && it.kind === "song") { if (!k) return; ({ song, clock } = wear(theme, it.song, k, m.offset)); }
    else if (it.kind === "try") song = shown(it.theme);
    else if (it.kind === "tune") song = DEMO;
    else song = { id: "", title: it.song.title, artist: it.song.artist, album: it.song.album, duration: this.length || it.song.duration, lines: k?.words.lines ?? [], bpm: k?.study?.bpm };
    const piece = theme ?? player;
    if (!piece) return;
    const what = JSON.stringify([piece.id, this.turn, song.lines.length, song.title, cover, clock, this.known?.id ?? null, theme && this.stamp(theme)]);
    if (what === this.asked) return;
    this.asked = what;
    const n = ++this.opened;
    this.wearing = { theme, match: m, clock: clock ? new Warp(clock) : null };
    if (theme && this.shelf.collections.find((c) => c.id === theme.collection)?.kind !== "examples") this.mark(theme.id); else this.unmark();
    h.stage({ op: "show", n, piece: piece.id + (theme ? this.stamp(theme) : ""), source: h.url(piece.entry), song, table: table && h.url(table), cover: cover && h.url(cover), sleeve: it.kind === "tune", clock, player: !theme, memo: theme ? null : this.memos[piece.id] ?? {}, t: this.time(), playing: this.clock.playing });
    this.sync();
  }
  private stamps = new Map<string, number>();
  private stamp(t: Theme) { return this.stamps.get(t.id) ?? 0; }
  /** If the app dies while a theme is new on the stage, the next start begins without it. */
  private mark(theme: string) { this.unmark(); void this.host.files.write("wearing.json", JSON.stringify({ theme })).catch(() => {}); const stop = this.host.after(25, () => this.unmark()); this.marked = stop; }
  private unmark() { if (!this.marked) return; this.marked(); this.marked = null; void this.host.files.remove("wearing.json").catch(() => {}); }

  /** Whatever `item` is: its sound, its theme or the player, and what can be found out about it. */
  private async start(play: boolean, at = 0): Promise<void> {
    const it = this.item, n = ++this.turn, s = this.host.sound, late = () => n !== this.turn;
    s.close(); this.known = null; this.hearing = null; this.wants = play; this.length = 0; this.clock = { t: at, at: this.host.now(), playing: false };
    this.sync();
    if (it.kind !== "song") {
      // (nobody need sit through the intro of a song that is not playing)
      const first = it.kind === "try" ? it.theme.times.lines[0]?.[0] ?? 0 : 0, from = at || (first > 5 ? first - 3 : 0);
      this.clock.t = from;
      void this.dress();
      const d = await s.open(TUNE, { at: from, play, loop: it.kind === "try" ? it.theme.song.duration : undefined }).catch(() => 0);
      if (!late()) { this.length = it.kind === "try" ? it.theme.song.duration : d || DEMO.duration; this.sync(); }
      return;
    }
    const song = it.song;
    if (song.locked) { this.say(T.locked, 10); return void this.dress(); }
    this.known = await this.knowledge.get(song);
    if (late()) return;
    void this.dress();
    let d = 0;
    try { d = await s.open(song.path, { at, play: this.wants }); } catch { if (!late()) { const here = (await this.host.music.find([song.path]).catch(() => [])).length; song.lost = !here || undefined; this.say(here ? T.cannot : T.gone, 10); this.tell("songs"); } }
    if (late()) return;
    if (d) { this.length = d; if (!song.duration) { song.duration = d; this.library.save(); this.rematch(); } }
    if (!this.known) {
      const k = await this.knowledge.learn(song);
      if (late()) return;
      this.known = k; this.sync();
      await this.dress();
    }
    if (d) void this.listen(song, this.known, n);
  }
  /** The recording is listened to once, beside the music; then the stage can move to it, and its fingerprint is known. */
  private async listen(song: Song, k: Known, n: number) {
    const work = (this.hearing = this.knowledge.study(song, k));
    try { await work; } catch { return; }
    await this.library.heard(song);
    await this.prints(song, k);
    if (n !== this.turn) return;
    if (k.table) this.host.stage({ op: "table", table: this.host.url(k.table) });
    void this.dress();
  }
  /** Themes that are this recording, whatever its file says. */
  private async prints(song: Song, k: Known) {
    if (!k.print) return;
    const theirs: Record<string, string[]> = {};
    for (const t of this.shelf.themes) { const l = (t.song.recordings ?? []).filter((r) => r.print && Math.abs(r.duration - song.duration) < 20).map((r) => `${t.at}/${r.print}`); if (l.length) theirs[t.id] = l; }
    const got = Object.keys(theirs).length ? await this.host.music.compare(k.print, theirs).catch(() => ({})) : {}, was = JSON.stringify(song.prints ?? {});
    song.prints = Object.keys(got).length ? got : undefined;
    if (JSON.stringify(song.prints ?? {}) !== was) { this.library.save(); this.rematch(); }
  }

  /** The sound says where it is (Swift): whenever it starts, stops or jumps, and now and then in between. */
  sound(e: { t: number; playing: boolean; ended?: boolean }) {
    this.clock = { t: e.t, at: this.host.now(), playing: e.playing };
    this.host.stage({ op: "clock", t: e.t, playing: e.playing });
    this.tell("now");
    if (e.ended) this.ended();
  }
  private ended() {
    if (this.aside) return;
    const i = this.queue.next(this.deck.shuffle, this.deck.repeat, true);
    if (i < 0) return;
    if (i === this.queue.at) { this.host.sound.seek(0); this.host.sound.play(); } else this.take(i);
  }
  private take(i: number, play = true) { if (!this.queue.items[i]) return; this.aside = null; this.queue.at = i; this.keepQueue(); void this.start(play); }
  private keeping: (() => void) | null = null;
  private writeQueue() { return this.host.files.write("queue.json", JSON.stringify({ items: this.queue.items, at: this.queue.at, time: Math.round(this.item.kind === "song" ? this.time() : 0) })).catch(() => {}); }
  private keepQueue() { this.tell("queue"); this.keeping?.(); this.keeping = this.host.after(1, () => { this.keeping = null; void this.writeQueue(); }); }
  private keepDeck() { const { volume, muted, shuffle, repeat, eq, eqOn } = this.deck; void this.host.files.write("deck.json", JSON.stringify({ volume, muted, shuffle, repeat, eq, eqOn })).catch(() => {}); this.sync(); }

  // ---- The deck, which the players draw

  private row(s: Song): Track { return { id: s.id, title: s.title, artist: s.artist, album: s.album, duration: s.duration, themed: !!this.matchOf(s).theme }; }
  private lastDeck = "";
  private sync() {
    const d = this.deck, it = this.item, n = this.names(it);
    d.list = this.aside || it.kind === "tune" ? [{ id: it.kind, ...n, themed: it.kind === "try" }] : this.queue.items.map((id) => this.library.songs.get(id)).filter((s): s is Song => !!s).map((s) => this.row(s));
    d.at = this.aside || it.kind === "tune" ? 0 : this.queue.at;
    d.offer = this.offer();
    const { list, at, shuffle, repeat, volume, muted, eq, eqOn, offer } = d, deck = { list, at, shuffle, repeat, volume, muted, eq, eqOn, offer }, s = JSON.stringify(deck);
    if (s !== this.lastDeck) { this.lastDeck = s; this.host.stage({ op: "deck", deck }); }
    this.tell("now");
  }
  /** What the player says to the listener, and the one thing they can do about it. */
  private offer(): Offer | null {
    const it = this.item, line = (text: string, action: string | null = null, progress: number | null = null): Offer => ({ text, action, progress }), m = this.making;
    if (this.notice) return line(this.notice.text);
    if (m) { const mine = it.kind === "song" && it.song.id === m.order.song.id, s = m.error ? T.failed : stepOf(m); return line(mine ? s : T.forOther(m.order.song.title, s), m.error ? T.why : T.watch, m.error ? null : Math.round(m.share * 200) / 200); }
    if (it.kind === "tune") return line(this.library.songs.size ? T.nothing : T.ownTune, T.addSongs);
    if (it.kind === "try") return this.broken.has(it.theme.id) ? line(T.broke) : null;
    const t = this.shelf.theme(this.matchOf(it.song).theme);
    if (t && this.broken.has(t.id)) return line(T.broke, t.collection === "mine" ? T.repair : null);
    if (t) return this.peek === this.turn ? line(T.hasTheme(t.name), T.putOn) : null;
    const other = this.themes.candidates(wanted(it.song))[0];
    if (other) return line(T.hasTheme(this.shelf.theme(other.id)?.name ?? ""), T.putOn);
    if (!this.agents || this.agents.some(ready)) return line(T.noTheme, T.makeOne);
    const here = this.agents.find((a) => a.installed);
    return here ? line(T.signIn(here.name), T.how) : line(T.noAgent, T.how);
  }
  private say(text: string, seconds = 8) { this.notice?.stop(); this.notice = { text, stop: this.host.after(seconds, () => { this.notice = null; this.sync(); }) }; this.sync(); }
  private accept() {
    const it = this.item;
    if (this.making) return this.window("make");
    if (it.kind !== "song") return this.window("songs");
    const m = this.matchOf(it.song), t = this.shelf.theme(m.theme);
    if (t && this.broken.has(t.id)) return void this.make({ song: it.song.id, changing: t.id, wish: `It stopped while playing with this error; repair it and change nothing else:\n${this.broken.get(t.id)}` });
    if (t) { this.peek = -1; return void this.dress(); }
    const other = this.themes.candidates(wanted(it.song))[0];
    if (other) return this.wear(it.song.id, other.id);
    this.window("make", it.song.id);
  }
  /** Asks for one of the windows. */
  private window(name: "songs" | "themes" | "make" | "settings", about: string | null = null) { this.host.tell("window", { name, about }); }
  private wear(id: string, use: Use | null) {
    const s = this.library.songs.get(id);
    if (!s) return;
    const own = this.settings.matching.songs;
    if (use === null) delete own[songId(s)]; else own[songId(s)] = use;
    if (use) this.broken.delete(use);
    this.peek = -1; this.keepSettings(); this.rematch(true);
  }

  // ---- Making

  /** (Who asks while somebody is looking already waits for the same answer.) */
  private askAgents(force = false): Promise<void> {
    if (this.looking) return this.looking;
    if (!force && this.agents && this.host.now() - this.agentsAt < 600_000) return Promise.resolve();
    this.looking = this.host.agents.status().then((l) => { this.agents = l; this.agentsAt = this.host.now(); }, () => { this.agents ??= []; }).then(() => { this.looking = null; this.tell("agents"); this.sync(); });
    this.tell("agents");
    return this.looking;
  }
  private bench = (song: StageSong, k: Known): Trial => {
    const n = ++this.trialNo, h = this.host, base = { n, song, table: k.table && h.url(k.table), cover: k.cover && h.url(k.cover) }; let closed = false;
    const wait = <V,>(m: object, how: "tried" | "portrait") => new Promise<V>((done, stop) => { if (closed) return stop(new Error("stopped")); this.trials.set(n, { tried: () => {}, portrait: () => {}, [how]: done } as any); h.stage(m); });
    return {
      try: (source, times) => wait<Tried>({ op: "try", ...base, source, times }, "tried"),
      portrait: (source, t) => wait({ op: "portrait", ...base, source, t }, "portrait"),
      close: () => { closed = true; this.trials.delete(n); h.stage({ op: "untry", n }); },
    };
  };
  private async make(o: { song: string; wish: string; agent?: string; careful?: boolean; changing?: string }) {
    const song = this.library.songs.get(o.song);
    if (!song || (this.making && !this.making.error)) return;
    if (!this.agents?.some(ready)) await this.askAgents(true);
    const l = this.agents?.filter(ready) ?? [], agent = l.find((a) => a.id === (o.agent ?? this.settings.making.agent)) ?? l[0];
    if (!agent) return this.window("make", song.id);
    const changing = this.shelf.theme(o.changing), mine = this.item.kind === "song" && this.item.song.id === song.id, known = (mine && this.known) || (await this.knowledge.get(song)) || (await this.knowledge.learn(song));
    const heard = (mine && this.hearing) || this.knowledge.study(song, known).then(async (k) => { await this.library.heard(song); return k; });
    const m = (this.making = new Making(this.host, this.shelf, this.bench, { agent, song, known, heard, wish: o.wish.trim(), careful: o.careful ?? this.settings.making.careful, changing: changing?.collection === "mine" ? changing : null, note: changing ? this.notes[changing.id] : undefined }, () => { if (this.making === m) this.progress(); }));
    this.tell("making"); this.sync(); this.beat(m);
    const t = await m.run();
    if (this.making !== m) return;
    if (t) {
      this.making = null;
      this.notes[t.id] = { ...this.notes[t.id], wish: m.order.wish || undefined, findings: m.progress?.findings ?? this.notes[t.id]?.findings, path: song.path, at: this.host.now(), before: !!m.order.changing };
      void this.host.files.write("made.json", JSON.stringify(this.notes, null, 1)).catch(() => {});
      this.stamps.set(t.id, (this.stamps.get(t.id) ?? 0) + 1); this.broken.delete(t.id);
      const own = this.settings.matching.songs; if (own[songId(song)] !== undefined && own[songId(song)] !== t.id) { delete own[songId(song)]; this.keepSettings(); }
      this.reshelved();
      if (this.item.kind === "song" && this.matchOf(this.item.song).theme === t.id) await this.dress(); else this.say(T.finished(song.title), 15);
    }
    this.tell("making"); this.sync();
  }
  private slow: (() => void) | null = null;
  private progress() { if (this.slow) return; this.slow = this.host.after(0.25, () => { this.slow = null; this.tell("making"); this.sync(); }); }
  /** Its share grows also while the agent thinks. */
  private beat(m: Making) { this.host.after(1.5, () => { if (this.making === m && !m.error) { this.progress(); this.beat(m); } }); }

  // ---- From the stage. A theme of somebody else may run there: what comes is checked, and can do no more than a hand on the player could.

  heard(m: any) {
    if (!m || typeof m !== "object") return;
    const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
    switch (m.op) {
      case "ready": this.lastDeck = ""; this.asked = ""; this.stageReady.done(); this.sync(); return void this.dress();
      case "shown": if (m.n !== this.opened || m.ok) return; return this.failed(String(m.error ?? ""));
      case "stopped": return m.n === this.opened ? this.failed(String(m.error ?? "")) : undefined;
      case "order": return this.order(m.order);
      case "seek": return num(m.p) ? this.seek(m.p) : undefined;
      case "slide": return num(m.x) && typeof m.value === "string" ? this.slide(m.value, Math.max(0, Math.min(1, m.x)), !!m.done) : undefined;
      case "pick": return !this.aside && Number.isInteger(m.row) ? this.take(m.row) : undefined;
      case "memo": { const id = this.wearing && !this.wearing.theme ? this.classic(this.wearing.match)?.id : null; if (id && m.memo && typeof m.memo === "object") { this.memos[id] = Object.fromEntries(Object.entries(m.memo).filter(([, v]) => /number|string|boolean/.test(typeof v)).slice(0, 40)); void this.host.files.write("players.json", JSON.stringify(this.memos)).catch(() => {}); } return; }
      case "tried": this.trials.get(m.n)?.tried(m.tried); return;
      case "portrait": this.trials.get(m.n)?.portrait(m.portrait ?? null); return;
    }
  }
  private failed(why: string) {
    const w = this.wearing;
    this.unmark(); this.asked = "";
    if (w?.theme) this.broken.set(w.theme.id, why.slice(0, 900)); else { const p = this.classic(w?.match); if (p) this.badPlayers.add(p.id); }
    this.tell("shelf"); this.sync(); void this.dress();
  }
  private seek(p: number) { const w = this.wearing, d = w?.theme?.song.duration ?? this.length; this.host.sound.seek(w?.clock ? w.clock.from(p * d) : p * this.length); }
  private order(o: Order) {
    const d = this.deck, s = this.host.sound;
    switch (o) {
      case "play": return this.act("toggle");
      case "stop": this.wants = false; s.pause(); return s.seek(0);
      case "prev": if (!this.queue.items.length) return this.tour(-1); if (this.aside) return this.back(); if (this.time() > 4) return s.seek(0); return this.take(this.queue.prev(d.shuffle));
      case "next": if (!this.queue.items.length) return this.tour(1); return this.aside ? this.back() : this.take(this.queue.next(d.shuffle, d.repeat));
      case "shuffle": d.shuffle = !d.shuffle; return this.keepDeck();
      case "repeat": d.repeat = NEXT[d.repeat]; return this.keepDeck();
      case "mute": d.muted = !d.muted; s.volume(this.level); return this.keepDeck();
      case "eq": d.eqOn = !d.eqOn; s.equalise(d.eq, d.eqOn); return this.keepDeck();
      case "songs": return this.window("songs");
      case "themes": return this.window("themes");
      case "offer": return this.accept();
      case "pin": case "size": case "close": return this.host.tell("widget", o);
    }
  }
  /** Who has no songs yet can still walk through the themes: our own tune, then each of them, and round again. */
  private tour(by: 1 | -1) {
    const l = this.shelf.themes.filter((t) => !this.broken.has(t.id)), a = this.aside, i = (a?.kind === "try" ? l.findIndex((t) => t.id === a.theme.id) : -1) + by, theme = l[i === -2 ? l.length - 1 : i];
    if (!theme && !a) return;
    this.aside = theme ? { kind: "try", theme } : null; void this.start(this.clock.playing); this.tell("queue");
  }
  /** From a theme that was only tried back to the list. */
  private back() { this.aside = null; void this.start(this.clock.playing && !!this.queue.item); this.tell("queue"); }
  private slide(value: string, x: number, done: boolean) {
    const d = this.deck, s = this.host.sound;
    if (value === "volume") { d.volume = x; d.muted = false; s.volume(this.level); }
    else if (/^eq\d$/.test(value)) { const v = x * 2 - 1; d.eq[+value[2]] = Math.abs(v) < 0.06 ? 0 : v; s.equalise(d.eq, d.eqOn); }
    if (done) this.keepDeck(); else this.sync();
  }

  // ---- From the windows

  act(name: string, a: any = {}): void {
    const acts: Record<string, () => unknown> = {
      toggle: () => {
        if (this.item.kind === "tune" && this.library.songs.size && !this.queue.items.length) { this.queue.items = [...this.library.songs.values()].filter((s) => !s.lost && !s.locked).map((s) => s.id); return this.take(0); }
        if (this.clock.playing) { this.wants = false; this.host.sound.pause(); } else { this.wants = true; this.host.sound.play(); }
      },
      pause: () => { if (this.clock.playing) acts.toggle(); }, resume: () => { if (!this.clock.playing) acts.toggle(); },
      next: () => this.order("next"), prev: () => this.order("prev"), order: () => this.order(a.order), seek: () => this.host.sound.seek(a.t),
      volume: () => this.slide("volume", a.value, !!a.done), eq: () => this.slide(`eq${a.band}`, a.value, !!a.done),
      /** the list becomes these songs, from the one at `at` */
      play: () => { const l = (a.songs as string[]).filter((id) => this.playable(id)); if (!l.length) return; const first = a.songs[a.at ?? 0]; this.queue.items = l; this.take(Math.max(0, l.indexOf(first))); },
      queue: () => { const l = (a.songs as string[]).filter((id) => this.playable(id)), empty = !this.queue.items.length; this.queue.add(l, a.next ? this.queue.at + 1 : undefined); if (empty && !this.aside) this.take(0, false); else { this.keepQueue(); this.sync(); } },
      unqueue: () => { const mine = a.at === this.queue.at && !this.aside, plays = this.clock.playing; this.queue.remove(a.at); this.keepQueue(); if (mine) void this.start(plays && !!this.queue.item); else this.sync(); },
      move: () => { this.queue.move(a.from, a.to); this.keepQueue(); this.sync(); },
      clear: () => { this.queue.items = []; this.queue.at = -1; this.keepQueue(); if (!this.aside) void this.start(false); else this.sync(); },
      jump: () => this.take(a.at),
      add: async () => {
        const l = await this.work("songs", "Reading songs", (p) => this.library.add(a.paths, p));
        void this.hashes();
        const ids = (l ?? []).map((s) => s.id).filter((id) => this.playable(id));
        if (!ids.length) return void (l && this.say(l.length ? T.locked : "There are no songs in it", 8));
        if (a.play) this.take(this.queue.add(ids)); else if (!this.queue.items.length) { this.queue.add(ids); this.take(0, false); }
      },
      folder: async () => { const l = this.settings.library.folders; if (!l.includes(a.path)) { l.push(a.path); this.keepSettings(); } await this.look(); },
      unfolder: () => { const l = this.settings.library, p = this.full(a.path) + "/"; l.folders = l.folders.filter((x) => x !== a.path); this.keepSettings(); if (a.forget) this.library.remove([...this.library.songs.values()].filter((s) => s.path.startsWith(p)).map((s) => s.id)); },
      look: () => this.look(),
      rename: async () => { const s = this.library.songs.get(a.song); if (!s) return; const was = songId(s), pin = this.settings.matching.songs[was]; this.library.rename(a.song, a); if (pin) { delete this.settings.matching.songs[was]; this.settings.matching.songs[songId(s)] = pin; this.keepSettings(); } await this.again(s); },
      /** the words and the cover are looked for once more */
      relearn: async () => { const s = this.library.songs.get(a.song); if (s) { await this.knowledge.forget(s); await this.again(s); } },
      forget: () => { const gone = new Set(a.songs as string[]), mine = this.item.kind === "song" && gone.has(this.item.song.id); this.library.remove([...gone]); this.queue.drop(gone); this.keepQueue(); if (mine) void this.start(false); else this.sync(); },
      wear: () => this.wear(a.song, a.use ?? null),
      classic: () => { this.peek = this.turn; void this.dress(); }, themed: () => { this.peek = -1; void this.dress(); },
      try: () => {
        const t = this.shelf.theme(a.theme); if (!t) return;
        this.broken.delete(t.id); this.tell("shelf");
        const have = a.song && this.playable(a.song) ? this.library.songs.get(a.song) : null;
        if (have) { if (this.matchOf(have).theme !== t.id) this.wear(have.id, t.id); this.peek = -1; if (this.item.kind === "song" && this.item.song.id === have.id) { void this.dress(); return acts.resume(); } return this.take(this.queue.add([have.id])); }
        this.aside = { kind: "try", theme: t }; this.tell("queue"); void this.start(true);
      },
      settings: () => { const { matching, making, lyrics, player } = a as Partial<Settings>, s = this.settings; if (player && player !== s.player) { s.player = player; this.badPlayers.clear(); } if (lyrics) s.lyrics = { ...s.lyrics, ...lyrics }; if (making) s.making = { ...s.making, ...making }; if (matching) s.matching = { ...s.matching, ...matching }; this.keepSettings(); this.rematch(true); },
      collect: async () => {
        const from = String(a.from ?? "").trim(), g = from.startsWith("/") ? null : Shelf.read(from), id = g ? Shelf.id(g) : from;
        if (!g && !from.startsWith("/")) return void this.fault("collect", `“${from.slice(0, 80)}” is not a repository on GitHub. It looks like github.com/owner/name.`);
        if (this.shelf.collections.some((c) => c.id === id)) return void this.fault("collect", "This collection is here already.");
        await this.work("collect", g ? `Getting ${g.owner}/${g.repo}` : "Reading the folder", async (p) => { if (g) await this.shelf.install(g, p); this.settings.collections.push({ from: g ? this.ref(g) : from }); this.keepSettings(); await this.reshelve(); });
      },
      renew: async () => { const c = this.shelf.collections.find((x) => x.id === a.id), g = c?.kind === "github" ? Shelf.read(c.from) : null; if (c && g) await this.work("renew:" + c.id, `Updating ${c.name}`, async (p) => { await this.shelf.install(g, p); for (const t of c.themes) { this.broken.delete(t.id); this.stamps.set(t.id, (this.stamps.get(t.id) ?? 0) + 1); } await this.reshelve(); }); },
      news: () => Promise.all(this.shelf.collections.filter((c) => c.kind === "github").map((c) => this.shelf.news(c).catch(() => {}))).then(() => this.tell("shelf")),
      collection: async () => { const c = this.settings.collections.find((x) => this.sameFrom(x.from, a.id)); if (!c) return; if (a.off) c.off = true; else delete c.off; this.keepSettings(); await this.reshelve(); },
      reorder: async () => { const l = this.settings.collections, i = l.findIndex((x) => this.sameFrom(x.from, a.id)); if (i < 0) return; const [x] = l.splice(i, 1); l.splice(Math.max(0, Math.min(l.length, a.to)), 0, x); this.keepSettings(); await this.reshelve(); },
      uncollect: async () => { const l = this.settings.collections, x = l.find((c) => this.sameFrom(c.from, a.id)); if (!x) return; this.settings.collections = l.filter((c) => c !== x); this.keepSettings(); if (!x.from.startsWith("/")) await this.shelf.uninstall(x.from); await this.reshelve(); },
      make: () => { this.settings.making = { agent: a.agent ?? this.settings.making.agent, careful: a.careful ?? this.settings.making.careful }; this.keepSettings(); return this.make(a); },
      stop: () => { this.making?.stop(); this.making = null; this.tell("making"); this.sync(); },
      again: () => { const o = this.making?.order; this.making = null; if (o) return this.make({ song: o.song.id, wish: o.wish, agent: o.agent.id, careful: o.careful, changing: o.changing?.id }); },
      agents: () => this.askAgents(!!a.force),
      undo: async () => {
        const t = this.shelf.theme(a.theme), folder = t?.at.split("/").pop(), old = folder && (await this.host.files.read(`before/${folder}.js`));
        if (!t || t.collection !== "mine" || !old) return;
        const now = (await this.host.files.read(t.entry)) ?? "";
        await this.host.files.write(t.entry, old); await this.host.files.write(`before/${folder}.js`, now);
        this.stamps.set(t.id, (this.stamps.get(t.id) ?? 0) + 1); this.broken.delete(t.id); await this.reshelve();
      },
      remove: async () => { await this.shelf.remove(a.theme); delete this.notes[a.theme]; void this.host.files.write("made.json", JSON.stringify(this.notes, null, 1)).catch(() => {}); this.reshelved(); await this.dress(); },
      share: () => this.work("share", "Writing the folder", async () => {
        const r = await this.shelf.share(a.themes, a.to, { name: a.name || "Themes", by: a.by ?? "", license: a.license || "CC-BY-4.0" }, async (t) => { const s = [...this.library.songs.values()].find((x) => this.matchOf(x).theme === t.id), k = s && (await this.knowledge.get(s)); return k?.words.lines.map((l) => l.text) ?? []; });
        if (r.problems.length) throw new Error(r.problems.join("\n"));
        this.host.tell("shared", a.to);
      }),
      dismiss: () => { this.works.delete(a.id); this.tell("work"); },
      window: () => this.window(a.name, a.about ?? null), offer: () => this.accept(),
      /** the app came to the front: what was changed outside of it counts */
      front: async () => {
        const text = await this.host.files.read(FILE);
        if (text !== null && text !== this.lastSettings) { this.lastSettings = text; const was = JSON.stringify(this.settings.collections); await this.readSettings(); this.tell("settings"); if (JSON.stringify(this.settings.collections) !== was) await this.reshelve(); else this.rematch(true); }
        await this.look();
      },
      /** everything that waits to be written is, then the windows hear "bye" */
      quit: async () => { this.unmark(); await Promise.all([this.library.flush(), this.writeQueue()]); this.host.tell("bye", true); },
    };
    const f = acts[name];
    if (!f) return void console.warn(`There is no act ${name}`);
    Promise.resolve().then(f).catch((e) => console.warn(`${name}: ${errorText(e)}`));
  }
  private playable(id: string) { const s = this.library.songs.get(id); return !!s && !s.locked && !s.lost; }
  private async again(s: Song) { this.rematch(); const k = await this.knowledge.learn(s); if (this.item.kind === "song" && this.item.song.id === s.id) { this.known = k; this.sync(); await this.dress(); void this.listen(s, k, this.turn); } this.rematch(); }
  private fault(id: string, error: string) { this.works.set(id, { id, text: "", done: 0, of: 0, error }); this.tell("work"); }
  private ref(g: GitHub) { return `github:${g.owner}/${g.repo}${g.path ? "/" + g.path : ""}${g.at ? "@" + g.at : ""}`; }
  private sameFrom(from: string, id: string) { if (from === id) return true; const g = from.startsWith("/") ? null : Shelf.read(from); return !!g && Shelf.id(g) === id; }
  private async reshelve() { await this.shelf.open(this.settings.collections); this.reshelved(); const s = this.item; if (s.kind === "song" && this.known) await this.prints(s.song, this.known); await this.dress(); }
}
