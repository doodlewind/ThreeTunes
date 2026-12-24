// A theme being made: the listener's own coding agent reads up on the song, writes it, Orgel tries it out and shows the agent pictures of it,
// until it is good. It goes on beside the music; nobody has to watch.
import type * as THREE from "three/webgpu";
import { loadTheme } from "../stage/load.ts";
import { partsOf } from "../stage/parts.ts";
import type { Analysis } from "../stage/analysis.ts";
import type { Song } from "../stage/song.ts";
import { MakeError, Maker, moments, type Facts, type Progress } from "../make/maker.ts";
import { StageBench } from "./bench.ts";
import { assets, freeId, save, type Box } from "./boxes.ts";
import type { Cover } from "./lookup.ts";
import type { Agent, Limits, Mac } from "./services.ts";

export interface Order {
  agent: Agent; song: Song; table: Analysis | null; /** it is still being listened to */ heard: Promise<Analysis | null> | null; cover: Cover | null;
  /** the file it was made with */
  audio?: string;
  wish: string; fine: boolean;
  /** a theme of theirs to change, not a new one */
  changing: Box | null;
}
export const picture = async (c: Cover | null) => { if (!c) return null; try { return await createImageBitmap(new Blob([c.bytes], { type: c.mime })); } catch { return null; } };
export function shrink(b: ImageBitmap, size = 640): string { const k = Math.min(1, size / Math.max(b.width, b.height)), c = document.createElement("canvas"); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext("2d")!.drawImage(b, 0, 0, c.width, c.height); const s = c.toDataURL("image/jpeg", 0.85); return s.slice(s.indexOf(",") + 1); }

export class Making {
  readonly since = Date.now(); readonly order: Order;
  progress: Progress | null = null; error = ""; limits: Limits | null = null; box: Box | null = null;
  /** its newest picture (JPEG, base64); the cover until there is one */
  shot = "";
  private stopped = false; private most = 0; private stepSince = Date.now();
  private talk: { close(): void } | null = null; private trial: StageBench | null = null;
  private readonly changed: () => void; private readonly mac: Mac; private readonly renderer: THREE.WebGPURenderer;
  constructor(mac: Mac, renderer: THREE.WebGPURenderer, order: Order, changed: () => void) { this.mac = mac; this.renderer = renderer; this.order = order; this.changed = changed; }

  get lines() { return this.progress?.code ? this.progress.code.split("\n").length : 0; }
  get seconds() { return (Date.now() - this.since) / 1000; }
  /** How far it is, 0..1. A guess that never goes back. */
  get share(): number {
    const p = this.progress, soft = (x: number) => 1 - Math.exp(-x);
    const here = (Date.now() - this.stepSince) / 1000;
    const v = this.box ? 1 : !p || p.step === "researching" ? 0.12 * soft(here / 45) : p.step === "thinking" ? 0.12 + 0.36 * soft(here / 200) : p.step === "writing" ? 0.48 + 0.2 * soft(this.lines / 300) : p.step === "trying" || p.step === "fixing" ? 0.7 : p.step === "looking" ? 0.72 + (0.24 * Math.max(0, p.round - 1)) / Math.max(1, p.rounds) + 0.1 * soft(this.lines / 200) : 0.97;
    return (this.most = Math.max(this.most, v));
  }
  stop() { this.stopped = true; this.talk?.close(); this.trial?.dispose(); }

  /** Resolves with the box it is in now, or null when it was stopped or failed (`error` says why). */
  async run(): Promise<Box | null> {
    const o = this.order;
    try {
      o.table ??= (await o.heard) ?? null;
      const song: Song = { ...o.song, parts: o.song.parts ?? (o.table?.sections.length ? o.table.sections : partsOf(o.song.lines, o.song.duration)) }, cover = await picture(o.cover);
      if (cover) { this.shot = shrink(cover); this.changed(); }
      const trial = (this.trial = new StageBench(this.renderer, song, o.table, cover)), guide = await assets.text("guide.md");
      if (this.stopped) return null;
      const talk = await this.mac.agent!.open({ with: o.agent.id, system: guide, model: o.agent.id === "claude" ? "opus" : undefined, effort: o.fine ? "high" : "medium" });
      this.talk = talk;
      if (this.stopped) { talk.close(); return null; }
      const t = o.table, energy = t ? Array.from({ length: 60 }, (_, i) => t.energy[Math.min(t.n - 1, Math.floor(((i + 0.5) / 60) * t.n))] / 255) : undefined;
      const facts: Facts = { song, sections: song.parts!, bpm: t?.bpm ?? song.bpm ?? 0, hasSound: !!t, energy, cover: cover ? { mime: "image/jpeg", data: shrink(cover) } : null, colors: undefined, wish: o.wish };
      const session = { say: async (parts: any, onText: any, onLook: any) => { const r = await talk.say(parts, onText, onLook); this.limits = r.limits ?? this.limits; return r.text; } };
      const maker = new Maker(session, trial, facts, {
        looks: o.changing ? undefined : o.fine ? 4 : 2,
        onProgress: (p) => { if (p.step !== this.progress?.step) this.stepSince = Date.now(); this.progress = p; this.changed(); },
        onTheme: (_, tried) => { this.shot = tried.shots[Math.floor(tried.shots.length * 0.7)]?.data ?? this.shot; this.changed(); },
      });
      const source = await (o.changing ? maker.change(o.changing.theme.source, o.wish, o.changing.findings) : maker.make());
      if (this.stopped) return null;
      this.box = await this.keep(source, song, trial);
      return this.box;
    } catch (e) {
      if (!this.stopped) { this.error = e instanceof MakeError ? e.message : (e as Error).message; this.changed(); }
      return null;
    } finally { this.talk?.close(); this.trial?.dispose(); }
  }

  private async keep(source: string, song: Song, trial: StageBench): Promise<Box> {
    const o = this.order, theme = loadTheme(source), at = moments({ song, sections: song.parts! }), concept = this.progress?.concept;
    const best = (at.find((x) => x.what === "last chorus") ?? at.find((x) => x.what === "first chorus") ?? at[Math.floor(at.length / 2)])?.t ?? 10;
    const b: Box = o.changing ?? { id: await freeId(this.mac, song), made: true, theme, name: "", note: "", song, own: true, clock: null, audio: o.audio, table: o.table, cover: o.cover, poster: "", box: [180, 60, 780, 500], best, wish: o.wish, findings: this.progress?.findings };
    b.theme = theme; b.name = theme.about.name || concept?.name || b.name || song.title; b.note = theme.about.note || concept?.idea || b.note;
    const p = await trial.portrait(source, b.best);
    if (p) { b.poster = p.url; b.box = p.box; }
    await save(this.mac, b, { real: b.song, theme: source, poster: b.poster, table: b.table });
    return b;
  }
}
