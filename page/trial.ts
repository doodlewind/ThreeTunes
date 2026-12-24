// Tries a theme before anyone sees it: opens it on a stage of its own, plays towards each moment, looks at what the
// renderer complains about and takes a picture.
import * as THREE from "three/webgpu";
import { H, outline, Stage, W } from "../stage/stage.ts";
import { onDesk } from "../stage/desk.ts";
import { around } from "../stage/demo.ts";
import { portrait, type Portrait } from "../stage/portrait.ts";
import { loadTheme } from "../stage/load.ts";
import type { Analysis } from "../stage/analysis.ts";
import type { Song } from "../stage/song.ts";
import type { Tried } from "../make/maker.ts";

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

export class Trial {
  private stage: Stage | null = null; private picture: Portrait | null = null;
  private readonly complaints: string[] = [];
  private readonly renderer: THREE.WebGPURenderer; private readonly song: Song; private readonly table: Analysis | null; private readonly cover: ImageBitmap | null;
  stopped = false;
  constructor(renderer: THREE.WebGPURenderer, song: Song, table: Analysis | null, cover: ImageBitmap | null) { this.renderer = renderer; this.song = song; this.table = table; this.cover = cover; }

  /** What three.js and the GPU report while a theme is tried. */
  private async listen<T>(work: () => Promise<T>): Promise<T> {
    const was = console.error, warn = console.warn, hear = (a: unknown[]) => { if (this.complaints.length < 6) this.complaints.push(a.map((x) => (x instanceof Error ? x.message : String(x))).join(" ").slice(0, 900)); };
    console.error = (...a) => { hear(a); was.apply(console, a); };
    console.warn = (...a) => { if (/WGSL|shader|pipeline|THREE\.(TSL|Node|WebGPU)/i.test(String(a[0]))) hear(a); warn.apply(console, a); };
    const device = (this.renderer.backend as any).device, lost = (e: any) => hear([e.error?.message ?? "GPU error"]);
    device?.addEventListener?.("uncapturederror", lost);
    try { return await work(); } finally { console.error = was; console.warn = warn; device?.removeEventListener?.("uncapturederror", lost); }
  }

  try(source: string, times: number[], shelf = false): Promise<Tried> {
    this.complaints.length = 0;
    return this.listen(async () => {
      const out: Tried = { errors: [], notes: [], shots: [] }, notes = new Set<string>();
      try {
        this.stage ??= new Stage(this.renderer, [1280, 720]);
        const play = this.stage.put(this.stage.make(loadTheme(source).fn, this.song, this.table, { cover: this.cover }));
        await this.stage.warm(play, times[0] ?? 0);
        // (in small pieces: another theme may be playing meanwhile)
        await this.stage.bake(play, 60, 1, 8);
        for (const [i, t] of times.entries()) {
          for (let k = 40; k >= 0; k--) { this.stage.draw(Math.max(0, t - k / 30), 1 / 30, true); if (k % 6 === 0) { await nextFrame(); if (this.stopped) throw new Error("stopped"); } }
          const px = await this.stage.shot(W, H);
          out.shots.push({ t, data: base64(onDesk(px, W, H, i % 2 === 1).toDataURL("image/jpeg", 0.86)) });
          for (const n of [...play.notes(), ...outline(px, W, H)]) notes.add(`at ${t.toFixed(1)} s: ${n}`);
          if (shelf) this.picture = await portrait(this.stage, this.picture?.box);
          if (this.complaints.length) break;
        }
      } catch (e) { out.errors.push(String((e as Error).stack ?? e).slice(0, 1200)); }
      out.errors.push(...new Set(this.complaints));
      out.notes.push(...notes);
      this.stage?.close();
      return out;
    });
  }
  /** A picture for the shelf, at `t`, and what the theme says about itself. */
  async portrait(source: string, t: number) {
    this.picture = null;
    const r = await this.try(source, around(t, this.song.duration), true), p = this.picture as Portrait | null, { name, note, palette } = loadTheme(source).about;
    return r.errors.length || !p ? null : { data: base64(p.url), box: p.box, name, note, palette };
  }
  dispose() { this.stopped = true; this.stage?.dispose(); this.stage = null; }
}
const base64 = (url: string) => url.slice(url.indexOf(",") + 1);
