// Orgel on the desktop: ThreeRT opens it without a window (threert.json `"window": "widget"`; ThreeRT.widget), clear
// where nothing is drawn. This file tells the client where things are: what can be held and moved, what is a button,
// and what is the desktop's. In a browser there is no such thing, and a desk is drawn behind it.
import type { Play, Stage } from "../stage/stage.ts";

interface Widget {
  shape(cells: Uint8Array, w: number, h: number): void; size: number; resize(k: number): void; pinned: boolean; pin(on: boolean): void;
  hovered: boolean; onHover(f: (over: boolean) => void): () => void; onChange(f: () => void): () => void; close(): void;
}
export const widget: Widget | undefined = (globalThis as any).ThreeRT?.widget;
export const SIZES = [0.6, 0.8, 1, 1.3];

const W = 96, H = 54, CLEAR = 0, HOLD = 1, PRESS = 2, TYPE = 3;
export interface Rect { x: number; y: number; w: number; h: number }

export class Shape {
  readonly cells = new Uint8Array(W * H);
  /** how long each part of the theme has been solid: what only flies by must not catch the mouse */
  private readonly solid = new Float32Array(W * H);
  private reading = false;
  /** the theme `box` and the cells are about */
  of: Play | null = null;
  private readonly stage: Stage; private readonly ui: HTMLElement;
  constructor(stage: Stage, ui: HTMLElement) { this.stage = stage; this.ui = ui; }

  private async look(play: Play) {
    if (this.reading) return;
    this.reading = true;
    try {
      const m = await this.stage.mask(), first = this.of !== play;
      if (this.stage.play !== play) return;
      this.of = play;
      for (let i = 0; i < m.cells.length; i++) { const s = m.cells[i] > 100 ? 1 : 0; this.solid[i] = first ? s : this.solid[i] + (s - this.solid[i]) * 0.18; }
    } catch { /* the next look may see it */ } finally { this.reading = false; }
  }
  /** The solid part of the theme, in px of the stage from the top left. */
  get box(): Rect | null {
    let x0 = W, x1 = -1, y0 = H, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (this.solid[y * W + x] > 0.6) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    return x1 < 0 ? null : { x: x0 * 10, y: y0 * 10, w: (x1 - x0 + 1) * 10, h: (y1 - y0 + 1) * 10 };
  }

  /** `view`: where the theme is; null: it is not shown. `controls`: its own button and line work. `held`: what else can be held. */
  tell(view: Rect | null, controls: boolean, held: Rect[]) {
    const { cells, solid } = this, play = this.stage.play;
    if (play && view) void this.look(play);
    cells.fill(CLEAR);
    if (play && view && this.of === play) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = (x * 10 + 5 - view.x) / view.w, v = (y * 10 + 5 - view.y) / view.h;
      if (u <= 0 || v <= 0 || u >= 1 || v >= 1) continue;
      if (controls && play.hit(u * 960 - 480, 270 - v * 540)) cells[y * W + x] = PRESS;
      else if (solid[Math.floor(v * H) * W + Math.floor(u * W)] > 0.6) cells[y * W + x] = HOLD;
    }
    for (const r of held) this.fill(r, HOLD);
    const k = 960 / innerWidth, l = 540 / innerHeight, rect = (e: Element): Rect | null => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && (b.left || b.top) ? { x: b.left * k, y: b.top * l, w: b.width * k, h: b.height * l } : null; };
    const clips = new Map<Element, Rect | null>();
    for (const [sel, kind] of [[".pane", HOLD], ["[data-act],[data-vol],[data-list]", PRESS], ["input,textarea", TYPE]] as const) for (const e of this.ui.querySelectorAll(sel)) {
      let r = rect(e);
      if (!r) continue;
      const clip = e.closest(".rail,.list");
      if (clip && clip !== e) { if (!clips.has(clip)) clips.set(clip, rect(clip)); const c = clips.get(clip); if (!c) continue; const x = Math.max(r.x, c.x), y = Math.max(r.y, c.y); r = { x, y, w: Math.min(r.x + r.w, c.x + c.w) - x, h: Math.min(r.y + r.h, c.y + c.h) - y }; }
      this.fill(r, kind);
    }
    widget?.shape(cells, W, H);
  }
  private fill(r: Rect, kind: number) {
    if (r.w <= 0 || r.h <= 0) return;
    const x0 = Math.max(0, Math.round(r.x / 10)), x1 = Math.min(W, Math.max(x0 + 1, Math.round((r.x + r.w) / 10))), y0 = Math.max(0, Math.round(r.y / 10)), y1 = Math.min(H, Math.max(y0 + 1, Math.round((r.y + r.h) / 10)));
    for (let y = y0; y < y1; y++) this.cells.fill(kind, y * W + x0, y * W + x1);
  }
}
