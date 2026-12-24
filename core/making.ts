// A theme being made: the listener's own coding agent reads up on the song, writes it, the stage tries it out and shows the
// agent pictures of it, until it is good. It goes on beside the music; nobody has to watch.
import { MakeError, Maker, moments, type Bench, type Facts, type Findings, type Progress, type Tried } from "../make/maker.ts";
import type { Box, SongManifest, Times } from "../songs/format.ts";
import { partsOf } from "../stage/parts.ts";
import type { Section, Song as StageSong } from "../stage/song.ts";
import type { Agent, Host, Limits } from "./host.ts";
import type { Known } from "./known.ts";
import type { Song } from "./library.ts";
import type { Shelf, Theme } from "./shelf.ts";

/** What the stage does for it (page/main.ts). */
export interface Trial extends Bench { portrait(source: string, t: number): Promise<{ data: string; box: Box; name: string; note: string; palette: string[] } | null>; close(): void }
/** What the app remembers about a theme made here, apart from the theme: made.json. Not part of what is published. */
export interface Note { wish?: string; findings?: Findings | null; path?: string; at: number; before?: boolean }

export interface Order { agent: Agent; song: Song; known: Known; /** resolves once the recording has been listened to */ heard: Promise<Known>; wish: string; careful: boolean; changing: Theme | null; note?: Note }

export class Making {
  readonly order: Order; readonly since: number;
  progress: Progress | null = null; error = ""; limits: Limits | null = null; done: Theme | null = null;
  /** its newest picture (JPEG, base64) */
  shot = "";
  private stopped = false; private most = 0; private stepSince: number;
  private talk: { close(): void } | null = null; private trial: Trial | null = null;
  private readonly host: Host; private readonly shelf: Shelf; private readonly bench: (song: StageSong, k: Known) => Trial; private readonly changed: () => void;
  constructor(host: Host, shelf: Shelf, bench: Making["bench"], order: Order, changed: () => void) { this.host = host; this.shelf = shelf; this.bench = bench; this.order = order; this.changed = changed; this.since = this.stepSince = host.now(); }

  get lines() { return this.progress?.code ? this.progress.code.split("\n").length : 0; }
  /** How far it is, 0..1. A guess that never goes back. */
  get share(): number {
    const p = this.progress, soft = (x: number) => 1 - Math.exp(-x), here = (this.host.now() - this.stepSince) / 1000;
    const v = this.done ? 1 : !p || p.step === "researching" ? 0.12 * soft(here / 45) : p.step === "thinking" ? 0.12 + 0.36 * soft(here / 200) : p.step === "writing" ? 0.48 + 0.2 * soft(this.lines / 300) : p.step === "trying" || p.step === "fixing" ? 0.7 : p.step === "looking" ? 0.72 + (0.24 * Math.max(0, p.round - 1)) / Math.max(1, p.rounds) + 0.1 * soft(this.lines / 200) : 0.97;
    return (this.most = Math.max(this.most, v));
  }
  stop() { this.stopped = true; this.talk?.close(); this.trial?.close(); }

  /** Resolves with the theme, or null when it was stopped or failed (`error` says why). */
  async run(): Promise<Theme | null> {
    const o = this.order, was = o.changing;
    try {
      const k = await o.heard.catch(() => o.known), study = k.study, lines = was ? null : k.words.lines;
      const parts: Section[] = was ? was.times.parts.map((p, index) => ({ index, ...p })) : study?.sections.length ? study.sections : partsOf(lines!, o.song.duration);
      const song: StageSong = { id: "", title: o.song.title, artist: o.song.artist, album: o.song.album, duration: o.song.duration, lines: k.words.lines, bpm: study?.bpm, parts };
      const cover = k.cover ? await this.host.music.picture(k.cover, 640).catch(() => null) : null;
      if (cover) { this.shot = cover; this.changed(); }
      if (this.stopped) return null;
      const trial = (this.trial = this.bench(song, k)), guide = (await this.host.files.read("app:assets/guide.md"))!;
      const talk = await this.host.agents.open({ with: o.agent.id, system: guide, model: o.agent.id === "claude" ? "opus" : undefined, effort: o.careful ? "high" : "medium" });
      this.talk = talk;
      if (this.stopped) { talk.close(); return null; }
      const facts: Facts = { song, sections: parts, bpm: study?.bpm ?? 0, hasSound: !!study, energy: study?.energy, cover: cover ? { mime: "image/jpeg", data: cover } : null, wish: o.wish };
      const maker = new Maker({ say: async (p, onText, onLook) => { const r = await talk.say(p, onText, onLook); this.limits = r.limits ?? this.limits; return r.text; } }, trial, facts, {
        looks: was ? undefined : o.careful ? 4 : 2,
        onProgress: (p) => { if (p.step !== this.progress?.step) this.stepSince = this.host.now(); this.progress = p; this.changed(); },
        onTheme: (_: string, tried: Tried) => { this.shot = tried.shots[Math.floor(tried.shots.length * 0.7)]?.data ?? this.shot; this.changed(); },
      });
      const source = was ? await maker.change((await this.host.files.read(was.entry))!, o.wish, o.note?.findings) : await maker.make();
      if (this.stopped) return null;
      return (this.done = await this.keep(source, song, parts, trial, k));
    } catch (e) {
      if (!this.stopped) { this.error = e instanceof MakeError ? e.message : ((e as Error).message ?? String(e)); this.changed(); }
      return null;
    } finally { this.talk?.close(); this.trial?.close(); }
  }

  private async keep(source: string, song: StageSong, parts: Section[], trial: Trial, k: Known): Promise<Theme> {
    const { changing: was, song: file } = this.order, at = moments({ song, sections: parts }), idea = this.progress?.concept;
    const best = was?.best ?? (at.find((x) => x.what === "last chorus") ?? at.find((x) => x.what === "first chorus") ?? at[Math.floor(at.length / 2)])?.t ?? 10;
    const p = await trial.portrait(source, best), folder = was ? was.at.split("/").pop()! : await this.shelf.free(file.title, file.artist);
    if (was) await this.host.files.copy(was.entry, `before/${folder}.js`);
    const old = was ? (JSON.parse((await this.host.files.read(`${was.at}/threert.json`)) ?? "{}") as SongManifest) : null;
    const times: Times = was?.times ?? { lines: song.lines.map((l) => [round(l.start), round(l.end)]), parts: parts.map(({ kind, start, end, energy }) => ({ kind, start: round(start), end: round(end), energy: round(energy) })) };
    const m: SongManifest = {
      ...(old ?? { version: "1.0", entry: "theme.js", hosts: ["song-player"], requires: ["song.clock"], enhances: ["song.words", "song.sound", ...(/kit\.cover/.test(source) ? ["song.cover"] : []), ...(/kit\.light/.test(source) ? ["song.light"] : [])] }),
      name: (p?.name || idea?.name || old?.name || file.title).slice(0, 60),
      ...(p?.note || idea?.idea || old?.description ? { description: (p?.note || idea?.idea || old?.description)!.slice(0, 400) } : {}),
      poster: "poster.png",
      song: old?.song ?? {
        format: 1, title: file.title, artist: file.artist || "?", ...(file.album ? { album: file.album } : {}), ...(file.isrc ? { isrc: [file.isrc] } : {}), duration: round(file.duration), ...(song.bpm && song.bpm >= 20 ? { bpm: round(song.bpm) } : {}),
        recordings: [{ duration: round(file.duration), ...(file.audio ? { audio: [file.audio] } : {}), ...(k.print ? { print: "song.print" } : {}) }], times: "times.json",
      } as SongManifest["song"],
    };
    m.song = { ...m.song, best: round(best), ...(p ? { box: p.box, ...(p.palette.length ? { colors: p.palette } : {}) } : {}) };
    return this.shelf.write(folder, m, { theme: source, times, poster: p?.data, print: was ? undefined : k.print ?? undefined });
  }
}
const round = (x: number) => Math.round(x * 100) / 100;
