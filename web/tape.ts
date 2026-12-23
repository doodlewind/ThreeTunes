// The strip of punched paper along the foot of the page: the demo tune, once for every player. Its holes are holes, the
// page shows through.
import { BAR } from "../stage/demo.ts";
import { pins } from "../stage/score.ts";

/** The bars that go round: a quiet verse of eight and a full chorus of eight. */
export const FROM = 2 * BAR, SPAN = 16 * BAR;
const NOTES = pins().filter((n) => n.t >= FROM - 0.01 && n.t < FROM + SPAN - 0.01).map((n) => ({ t: n.t - FROM, midi: n.midi }));
const LANES = [...new Set(NOTES.map((n) => n.midi))].sort((a, b) => b - a), LANE = new Map(LANES.map((m, i) => [m, i]));

export class Tape {
  private readonly g: CanvasRenderingContext2D;
  private w = 0; private h = 0; private dpr = 1; private grain: CanvasPattern | null = null;
  constructor(private readonly canvas: HTMLCanvasElement, private readonly names: () => { title: string; artist: string }[]) {
    this.g = canvas.getContext("2d")!;
    const c = document.createElement("canvas"); c.width = c.height = 256;
    const g = c.getContext("2d")!;
    let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 900; i++) { g.strokeStyle = `rgba(${r() < 0.5 ? "120,88,48" : "255,252,240"},${0.05 + r() * 0.09})`; g.lineWidth = 0.6; const x = r() * 256, y = r() * 256, a = (r() - 0.5) * 0.7, l = 3 + r() * 14; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
    this.grain = this.g.createPattern(c, "repeat");
  }
  /** px for a second */
  get scale() { return this.w < 820 ? 46 : 64; }
  resize() {
    const r = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(2, devicePixelRatio || 1); this.w = r.width; this.h = r.height;
    this.canvas.width = Math.round(r.width * this.dpr); this.canvas.height = Math.round(r.height * this.dpr);
  }
  /** `at`: seconds since the start of the strip, which is `count` players long and goes round. `pin`: where it is read, px. */
  draw(at: number, pin: number, count: number) {
    const { g, w, h, scale } = this, left = at - pin / scale, right = at + (w - pin) / scale;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.globalCompositeOperation = "source-over";
    const paper = g.createLinearGradient(0, 0, 0, h);
    paper.addColorStop(0, "#fbf4e3"); paper.addColorStop(0.08, "#f3ead5"); paper.addColorStop(0.9, "#ece1c8"); paper.addColorStop(1, "#d9cbab");
    g.fillStyle = paper; g.fillRect(0, 0, w, h);
    const slide = -((left * scale) % 256);
    g.save(); g.translate(slide, 0); g.fillStyle = this.grain!; g.fillRect(-256, 0, w + 512, h); g.restore();
    const top = h * 0.235, lane = (h * 0.66) / (LANES.length - 1);
    g.fillStyle = "#a5321f22";
    for (const y of [top - lane * 1.3, top + lane * (LANES.length + 0.3)]) g.fillRect(0, y, w, 1);
    const x = (t: number) => (t - left) * scale;
    // printed: a line for each bar, and at the head of each part whose it is
    for (let b = Math.floor(left / BAR); b * BAR < right; b++) { g.fillStyle = b % 16 === 0 ? "#a5321f" : "#6b523422"; g.fillRect(Math.round(x(b * BAR)) - (b % 16 === 0 ? 1 : 0), top - lane * 1.3, b % 16 === 0 ? 2 : 1, lane * (LANES.length + 1.6)); }
    const names = this.names();
    g.textBaseline = "alphabetic";
    for (let k = Math.floor(left / SPAN); k * SPAN < right; k++) {
      const n = names[((k % count) + count) % count], x0 = x(k * SPAN) + 10, big = Math.round(h * 0.105);
      g.fillStyle = "#a5321f"; g.font = `600 ${big}px "Hiragino Mincho ProN","Songti SC","Orgel Mincho","Orgel Page",serif`; g.fillText(n.title, x0, h * 0.145);
      const wide = g.measureText(n.title).width;
      g.fillStyle = "#1f1a15a0"; g.font = `${Math.round(h * 0.085)}px "Hiragino Mincho ProN","Songti SC","Orgel Mincho","Orgel Page",serif`; g.fillText(n.artist, x0 + wide + 12, h * 0.145);
    }
    // punched
    const holes = new Path2D(), rims = new Path2D(), r = Math.max(1.7, lane * 0.36), step = 22;
    for (let i = Math.floor((left * scale) / step); i * step < right * scale; i++) for (const y of [h * 0.052, h * 0.955]) if (y > h * 0.5 || !this.named(i * step / scale)) { const cx = i * step - left * scale; holes.moveTo(cx + 2, y); holes.arc(cx, y, 2, 0, 7); }
    for (let k = Math.floor(left / SPAN); k * SPAN < right; k++) for (const n of NOTES) {
      const x0 = x(k * SPAN + n.t);
      if (x0 < -40 || x0 > w + 10) continue;
      const y = top + LANE.get(n.midi)! * lane, long = n.midi >= 74 ? 13 : 6;
      holes.roundRect(x0 - r, y - r, long + r, r * 2, r); rims.roundRect(x0 - r - 0.5, y - r - 0.7, long + r + 1, r * 2 + 1.7, r + 0.6);
    }
    g.fillStyle = "#fffaf0"; g.fill(rims);
    g.globalCompositeOperation = "destination-out"; g.fillStyle = "#000"; g.fill(holes);
    g.globalCompositeOperation = "source-over";
    g.fillStyle = "#1a100830"; g.fill(holes);
  }
  private named(t: number) { const u = ((t % SPAN) + SPAN) % SPAN; return u < 3.6; }
}
