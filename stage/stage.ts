// Shows one theme at a time on a WebGPU canvas: opens it, gives it the music, draws its layers into one picture in
// linear light, then adds the bloom, grain and vignette it asked for. The same file runs in ThreeRT and in a browser.
import { along } from "./along.ts";
import { FILM } from "./film.ts";
import * as THREE from "three/webgpu";
import * as TSL from "three/tsl";
import { bloom } from "three/addons/tsl/display/BloomNode.js";
import { blending, H, Kit, W, type KitInput, type Theme, type ThemeFn } from "./kit.ts";
import { Meter } from "./meter.ts";
import type { Analysis } from "./analysis.ts";
import type { Song } from "./song.ts";
import type { Warp } from "./warp.ts";
import { between, inside, type Button, type Deck, type Host } from "./deck.ts";

export { W, H };
export interface Opening { cover?: KitInput["cover"]; seed?: number; clock?: Warp | null; deck?: Deck; memo?: Record<string, any> }
const nameOf = (b: Button) => b.name ?? (typeof b.do === "string" ? b.do : "button");

export class Play {
  readonly kit: Kit; readonly meter: Meter;
  private theme: Theme | void;
  constructor(fn: ThemeFn, readonly song: Song, table: Analysis | null, input: Omit<KitInput, "song" | "sections" | "bpm" | "hasSound">, readonly clock: Warp | null = null) {
    this.meter = new Meter(song, table, clock);
    this.kit = new Kit({ ...input, song, sections: this.meter.parts, bpm: table?.bpm ?? song.bpm ?? 0, hasSound: !!table });
    try { this.theme = fn({ THREE, TSL, kit: this.kit }); }
    catch (e) { this.kit.dispose(); throw e; }
    if (!this.kit.layers.length) { this.kit.dispose(); throw new Error("The theme made no layer: call kit.layer() and put something on it"); }
    // light must not make the clear parts of the window solid
    for (const l of this.kit.layers) l.traverse((o: any) => { for (const m of [o.material].flat()) if (m?.blending === THREE.AdditiveBlending) blending(m, "add"); });
  }
  step(t: number, dt: number, playing: boolean) {
    const m = this.meter.at(t, dt, playing);
    m.hover = this.hit(m.pointer.x, m.pointer.y, m.pointer.inside);
    m.press = this.held?.name ?? null; m.row = m.hover === "rows" ? this.rowAt(m.pointer.y) : -1;
    this.kit.before(m);
    this.played += dt;
    this.theme?.frame?.(m);
    this.kit.after(m);
    return m;
  }
  /** Which control is at a point (stage px), by its name. */
  hit(x: number, y: number, over = true): string | null {
    if (!over) return null;
    const { play, seek, buttons, sliders, rows } = this.kit.controls_;
    for (const b of buttons ?? []) if (inside(b, x, y)) return nameOf(b);
    if (play && inside(play, x, y, buttons ? 0 : 18)) return "play";
    for (const s of sliders ?? []) if (between(s.from, s.to, x, y, s.reach ?? 9) !== null) return s.value;
    if (seek && this.along(x, y) !== null) return "seek";
    if (rows && inside(rows, x, y)) return "rows";
    return null;
  }
  /** The row of the list at a height, or -1 where there is none. */
  rowAt(y: number): number {
    const r = this.kit.controls_.rows, d = this.kit.deck;
    if (!r) return -1;
    const i = Math.floor(d.scroll + (r.y + r.h / 2 - y) / r.row);
    return i >= 0 && i < d.list.length ? i : -1;
  }
  /** What is held: its name, and what a slider or the progress line stands at. */
  held: { name: string; value: number | null } | null = null;
  down(x: number, y: number): string | null {
    const name = this.hit(x, y);
    this.held = name ? { name, value: null } : null;
    if (name) this.drag(x, y);
    return name;
  }
  /** While it is held. Sliders act at once. */
  drag(x: number, y: number, host?: Host) {
    const h = this.held;
    if (!h) return;
    if (h.name === "seek") h.value = this.along(x, y, true) ?? h.value;
    const s = this.kit.controls_.sliders?.find((s) => s.value === h.name);
    if (s) { h.value = between(s.from, s.to, x, y, Infinity); host?.slide(s.value, h.value!); }
  }
  /** Let go: a button counts when the pointer is still on it. */
  up(x: number, y: number, host: Host) {
    const h = this.held;
    this.held = null;
    if (!h) return;
    if (h.name === "seek") { if (h.value !== null) host.seek(h.value); return; }
    if (this.hit(x, y) !== h.name) return;
    if (h.name === "rows") { const i = this.rowAt(y); if (i >= 0) host.pick(i); return; }
    const b = this.kit.controls_.buttons?.find((b) => nameOf(b) === h.name);
    if (b) { if (typeof b.do === "function") b.do(); else host.order(b.do); } else if (h.name === "play") host.order("play");
  }
  private along(x: number, y: number, loose = false) { return along(this.kit.controls_.seek, x, y, loose); }
  private played = 0; private drawn = 0;
  /** What is plainly wrong with the picture of this moment, in words for the theme's author. */
  notes(): string[] {
    const out: string[] = [], a = new THREE.Vector3(), often = (this.kit.redraws - this.drawn) / Math.max(1, this.played);
    this.played = 0; this.drawn = this.kit.redraws;
    if (this.kit.baking) out.push("the light of kit.light was not ready yet: the picture is still grainy");
    if (often > 20) out.push(`canvases are redrawn ${Math.round(often)} times a second; each redraw takes 1 to 10 ms, so the picture can stutter: draw the phases once into an atlas and let the shader pick, or move it with uniforms`);
    const { play, seek, buttons } = this.kit.controls_;
    if (!play && !buttons?.some((b) => b.do === "play")) out.push("no play button is registered with kit.controls");
    if (!seek) out.push("no progress line is registered with kit.controls");
    for (const l of this.kit.layers) l.traverseVisible((o: any) => {
      if (!o.isOrgelText || o.alpha < 0.25) return;
      const seen = o.chars.filter((c: any) => c.alpha > 0.35 && c.c.trim());
      if (!seen.length) return;
      let off = 0;
      for (const c of seen) { a.set(c.home.x + c.x, c.home.y + c.y, c.z).applyMatrix4(o.matrixWorld).project(l.camera); if (Math.abs(a.x) > 0.985 || Math.abs(a.y) > 0.975 || a.z > 1) off++; }
      if (off) out.push(`${off} of ${seen.length} characters of a text (${[...o.text].length} characters long, size ${Math.round(o.chars[0].h)}) are outside the frame`);
    });
    return [...new Set(out)];
  }
  dispose() { try { this.theme?.dispose?.(); } catch { /* it is going away */ } this.kit.dispose(); }
}

/** Themes are things on a desk, not pictures in a frame: what they do not draw stays clear. The picture is
 *  premultiplied, in screen colours, with a soft shadow under it. */
const FINISH = `fn finish(pic: texture_2d<f32>, smp: sampler, bright: texture_2d<f32>, shade: texture_2d<f32>, at: vec2f, view: vec4f, grain: f32, shadow: f32, fade: f32, seed: f32, glowing: f32) -> vec4f {
  let uv = (at - view.xy) / view.zw;
  if (uv.x <= 0.0 || uv.y <= 0.0 || uv.x >= 1.0 || uv.y >= 1.0) { return vec4f(0.0); }
  let size = vec2f(textureDimensions(pic));
  let glow = textureSampleLevel(bright, smp, uv, 0.0);
  let t = textureSampleLevel(pic, smp, uv, 0.0);
  // nothing ends in a straight line at the edge of the window
  let rim = min(uv, 1.0 - uv) * vec2f(960.0, 540.0);
  let edge = smoothstep(0.0, 14.0, min(rim.x, rim.y));
  let p = max(t.rgb + glow.rgb * glowing, vec3f(0.0)) * edge;
  let a = clamp(t.a, 0.0, 1.0) * edge;
  let m = max(p.r, max(p.g, p.b));
  // light beyond the thing itself (glow, sparks) covers as much as it shines
  let e = clamp(m - a, 0.0, 1.0);
  let lit = a + (1.0 - a) * select(1.055 * pow(e, 1.0 / 2.4) - 0.055, e * 12.92, e <= 0.0031308);
  let c = min(p / max(max(a, m), 0.00001), vec3f(1.0));
  var s = select(1.055 * pow(c, vec3f(1.0 / 2.4)) - 0.055, c * 12.92, c <= vec3f(0.0031308));
  let px = floor(uv * size);
  var h = fract(vec3f(px.xyx + seed * vec3f(17.0, 59.0, 83.0)) * 0.1031);
  h += dot(h, h.yzx + 33.33);
  let n = fract((h.x + h.y) * h.z) - 0.5;
  s = clamp(s + n * (grain * 0.16 * (0.35 + 0.65 * (1.0 - abs(2.0 * dot(s, vec3f(0.33)) - 1.0))) + 1.0 / 255.0), vec3f(0.0), vec3f(1.0));
  let under = textureSampleLevel(shade, smp, uv - vec2f(0.0, 0.020), 0.0).r * 0.55 + textureSampleLevel(shade, smp, uv - vec2f(0.0, 0.006), 0.0).r * 0.45;
  let drop = under * shadow * edge * (1.0 - lit);
  return vec4f(s * lit, lit + drop) * fade;
}`;
/** The same for a theme that asks for film: light is bent, not cut off, and may go on above white where the display can. */
const FILMED = [
  ["fn finish(", "fn filmed("], ["glowing: f32)", "glowing: f32, amount: f32, peak: f32)"],
  ["  let p = max(t.rgb + glow.rgb * glowing, vec3f(0.0)) * edge;\n  let a = clamp(t.a, 0.0, 1.0) * edge;\n", "  let a = clamp(t.a, 0.0, 1.0) * edge;\n  let p = film(max(t.rgb + glow.rgb * glowing, vec3f(0.0)), amount, peak) * edge;\n"],
  // glow lies over the uncovered part of a pixel too: without that the edges of things in strong bloom get a dark line
  ["clamp(m - a, 0.0, 1.0)", "clamp(max(m - a, min(max(glow.r, max(glow.g, glow.b)) * glowing * edge, m)), 0.0, 1.0)"],
  ["min(p / max(max(a, m), 0.00001), vec3f(1.0))", "min(p / max(max(a + (1.0 - a) * e, min(m, 1.0)), 0.00001), vec3f(peak))"],
  ["(1.0 - abs(", "max(0.0, 1.0 - abs("], ["vec3f(0.0), vec3f(1.0));\n  let under", "vec3f(0.0), vec3f(1.055 * pow(peak, 1.0 / 2.4) - 0.055));\n  let under"],
].reduce((s, [a, b]) => { if (!s.includes(a)) throw new Error(a); return s.replace(a, b); }, FINISH) + "\n" + FILM;
/** Everything drawn so far, times one number. */
const TIMES = (T: any, by: any) => { const m = new THREE.NodeMaterial(); m.depthTest = m.depthWrite = false; m.transparent = true; m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation; m.blendSrc = THREE.DstColorFactor; m.blendDst = THREE.ZeroFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; m.fragmentNode = T.vec4(by, by, by, 1); return new THREE.QuadMesh(m); };
/** The silhouette, small and soft: 13 taps one way, then the other. */
const SOFT = `fn soft(pic: texture_2d<f32>, smp: sampler, uv: vec2f, way: vec2f, whole: f32) -> vec4f {
  var s = 0.0; var k = 0.0;
  for (var i = -6; i <= 6; i++) { let w = exp(-f32(i * i) / 14.0); let t = textureSampleLevel(pic, smp, uv + way * f32(i), 0.0); s += mix(t.r, t.a, whole) * w; k += w; }
  return vec4f(clamp(s / k, 0.0, 1.0), 0.0, 0.0, 1.0);
}`;
const MASK = { w: 96, h: 54 };
const COVER = `fn cover(pic: texture_2d<f32>, smp: sampler, uv: vec2f) -> vec4f {
  var a = 0.0;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { a = max(a, textureSampleLevel(pic, smp, uv + vec2f(f32(x) / 288.0, f32(y) / 162.0), 0.0).a); } }
  return vec4f(a, 0.0, 0.0, 1.0);
}`;

export class Stage {
  play: Play | null = null;
  /** 0..1: how much of the picture shows */
  fade = 1;
  private rt!: THREE.RenderTarget;
  private soft!: [THREE.RenderTarget, THREE.RenderTarget];
  /** how many times brighter than white the display may go; only themes with film use it */
  peak = 1;
  private quad!: THREE.QuadMesh; private filmed!: THREE.QuadMesh; private times!: THREE.QuadMesh; private softs!: THREE.QuadMesh[]; private cover!: THREE.QuadMesh;
  private glow: any;
  private u: Record<string, any> = {};
  private w = 0; private h = 0;

  /** `size`: a picture of its own size, not the canvas's (themes being tried out). */
  constructor(readonly renderer: THREE.WebGPURenderer, private readonly size: [number, number] | null = null) {
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.autoClear = false;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
    this.build();
    this.resize();
  }

  private build() {
    const T = TSL as any, target = (w: number, h: number, o: object) => { const t = new THREE.RenderTarget(w, h, o); t.texture.colorSpace = THREE.NoColorSpace; t.texture.generateMipmaps = false; return t; };
    this.rt = target(W, H, { type: THREE.HalfFloatType, samples: 4, depthBuffer: true });
    this.soft = [target(192, 108, { type: THREE.UnsignedByteType, depthBuffer: false }), target(192, 108, { type: THREE.UnsignedByteType, depthBuffer: false })];
    for (const n of ["grain", "shadow", "fade", "seed", "glow", "film", "peak", "times"]) this.u[n] = T.uniform(0);
    this.u.view = T.uniform(new THREE.Vector4(0, 0, 1, 1));
    const pic = T.texture(this.rt.texture);
    this.glow = (bloom as any)(pic, 1, 0.4, 0.75);
    const quad = (node: any, clear = false) => {
      const m = new THREE.NodeMaterial();
      m.depthTest = false; m.depthWrite = false; m.transparent = clear;
      // over what is there, premultiplied
      if (clear) { m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor; }
      m.fragmentNode = node;
      return new THREE.QuadMesh(m);
    };
    const shade = T.texture(this.soft[1].texture), first = T.texture(this.soft[0].texture), soft = T.wgslFn(SOFT);
    this.softs = [
      quad(soft({ pic, smp: T.sampler(pic), uv: T.uv(), way: T.vec2(1 / 150, 0), whole: T.float(1) })),
      quad(soft({ pic: first, smp: T.sampler(first), uv: T.uv(), way: T.vec2(0, 1 / 84), whole: T.float(0) })),
    ];
    this.cover = quad(T.wgslFn(COVER)({ pic, smp: T.sampler(pic), uv: T.uv() }));
    const last = { pic, smp: T.sampler(pic), bright: this.glow.getTextureNode(), shade, at: T.uv(), view: this.u.view, grain: this.u.grain, shadow: this.u.shadow, fade: this.u.fade, seed: this.u.seed, glowing: this.u.glow };
    this.quad = quad(T.wgslFn(FINISH)(last), true);
    this.filmed = quad(T.wgslFn(FILMED)({ ...last, amount: this.u.film, peak: this.u.peak }), true);
    this.times = TIMES(T, this.u.times);
  }

  /** The last step, as the theme wants it. */
  private get last(): THREE.QuadMesh { return (this.play?.kit.post_.film ?? 0) > 0 ? this.filmed : this.quad; }

  get density() { return Math.max(1, this.h / H); }

  resize() {
    const s = this.size ? new THREE.Vector2(...this.size) : this.renderer.getDrawingBufferSize(new THREE.Vector2());
    if (s.x === this.w && s.y === this.h) return;
    this.w = s.x; this.h = s.y;
    this.rt.setSize(s.x, s.y);
  }

  /** Opens a theme in place of the one that shows. A theme that throws leaves the old one where it is. */
  open(fn: ThemeFn, song: Song, table: Analysis | null, o: Opening = {}): Play { return this.put(this.make(fn, song, table, o)); }
  make(fn: ThemeFn, song: Song, table: Analysis | null, o: Opening = {}): Play {
    return new Play(fn, song, table, { cover: o.cover ?? null, seed: o.seed ?? 4711, density: Math.min(2.5, this.density), deck: o.deck, memo: o.memo }, o.clock ?? null);
  }
  put(next: Play): Play { if (this.play !== next) this.play?.dispose(); return (this.play = next); }
  /** Has the GPU ready for everything a theme will show, also what only appears later in the song, so that no frame
   *  waits for a shader. Another theme can go on showing meanwhile. */
  async warm(play: Play, t: number) {
    play.step(t, 0, false);
    const r = this.renderer, off: { o: THREE.Object3D; visible: boolean; culled: boolean }[] = [], was = r.getRenderTarget();
    for (const l of play.kit.layers) l.traverse((o) => { if (o !== l && (!o.visible || o.frustumCulled)) { off.push({ o, visible: o.visible, culled: o.frustumCulled }); o.visible = true; o.frustumCulled = false; } });
    let jobs: Promise<unknown>[] = [];
    try {
      r.setRenderTarget(this.rt); jobs = play.kit.layers.map((l) => r.compileAsync(l, l.camera));
      if (play.kit.post_.film > 0) { r.setRenderTarget(null); jobs.push(r.compileAsync(this.filmed as any, (this.filmed as any).camera)); }
    }
    finally { r.setRenderTarget(was); for (const x of off) { x.o.visible = x.visible; x.o.frustumCulled = x.culled; } }
    await Promise.race([Promise.all(jobs), new Promise((f) => setTimeout(f, 9000))]);
    // its light as far as one can look at it
    await this.bake(play, 3, 0.07, 12);
  }
  /** Works on a theme's light until it is ready, or at least `enough` (0…1), for `seconds` at most; `ms`: of the GPU at a time. */
  async bake(play: Play, seconds = 60, enough = 1, ms = 40) {
    for (const end = performance.now() + seconds * 1000; performance.now() < end; ) {
      const left = play.kit.lights.filter((l) => l.baking && l.ready < enough);
      if (!left.length) return;
      for (const l of left) { l.render(this.renderer, ms); await l.settled(); }
      // (the page breathes, and what the GPU's clocks say comes in)
      await new Promise((f) => setTimeout(f, 0));
    }
  }
  close() { this.play?.dispose(); this.play = null; }
  dispose() { this.close(); for (const t of [this.rt, ...this.soft]) t.dispose(); this.glow?.dispose?.(); for (const q of [this.quad, this.filmed, this.times, this.cover, ...this.softs]) (q.material as THREE.Material).dispose(); }

  private picture(kit: Kit) {
    const r = this.renderer;
    for (const s of kit.sheets) s.render(r);
    for (const l of kit.lights) l.render(r);
    r.setRenderTarget(this.rt);
    r.setClearColor(0x000000, 0);
    r.clear(true, true, true);
    const p = kit.post_, open = Math.min(1000, Math.max(0.001, p.exposure)), times = (x: number) => { this.u.times.value = x; this.times.render(r); };
    // layers that stay as they are lie among others that the eye sees brighter or darker: what is there is divided
    // before those, and multiplied again when they are drawn
    let lit = false;
    kit.layers.forEach((l, i) => {
      if (open !== 1 && lit === l.steady) { if (i) times(lit ? open : 1 / open); lit = !lit; }
      if (i) r.clear(false, true, false);
      r.render(l, l.camera);
    });
    if (lit) times(open);
    this.u.grain.value = p.grain; this.u.shadow.value = p.shadow; this.u.glow.value = p.bloom[0] > 0 ? 1 : 0; this.u.film.value = Math.min(1, p.film); this.u.peak.value = Math.max(1, this.peak);
    this.glow.strength.value = p.bloom[0]; this.glow.radius.value = p.bloom[1]; this.glow.threshold.value = p.bloom[2];
    this.softs.forEach((q, i) => { r.setRenderTarget(this.soft[i]); q.render(r); });
  }

  /** Where on the canvas the stage goes, in shares of it from the top left; null: all of it. It may reach beyond. */
  view: { x: number; y: number; w: number; h: number } | null = null;
  /** Drawn on the canvas before the theme (the app's own paper). */
  under: (() => void) | null = null;

  /** The theme's picture of a moment, drawn but not shown. `t`: seconds into the recording. Throws what the theme throws. */
  draw(t: number, dt: number, playing: boolean) {
    const p = this.play!, m = p.step(t, dt, playing);
    this.picture(p.kit);
    this.u.fade.value = this.fade; this.u.seed.value = (m.now * 24) % 97 | 0;
    return m;
  }
  /** One frame on the canvas. */
  frame(t: number, dt: number, playing: boolean) {
    const r = this.renderer, m = this.play ? this.draw(t, dt, playing) : null, v = this.view;
    r.setRenderTarget(null);
    r.setClearColor(0x000000, 0); r.clear(true, false, false);
    this.under?.();
    if (m) {
      if (v) this.u.view.value.set(v.x, v.y, v.w, v.h);
      this.last.render(r);
      this.u.view.value.set(0, 0, 1, 1);
    }
    return m;
  }

  private async read(quad: THREE.QuadMesh, w: number, h: number): Promise<Uint8Array> {
    const rt = new THREE.RenderTarget(w, h, { type: THREE.UnsignedByteType, depthBuffer: false }), r = this.renderer;
    rt.texture.colorSpace = THREE.NoColorSpace;
    r.setRenderTarget(rt); r.setClearColor(0x000000, 0); r.clear(true, false, false);
    quad.render(r);
    r.setRenderTarget(null);
    const px = (await r.readRenderTargetPixelsAsync(rt, 0, 0, w, h)) as Uint8Array;
    rt.dispose();
    // rows may come padded to 256 bytes
    const row = w * 4, pitch = px.length >= Math.ceil(row / 256) * 256 * (h - 1) + row && px.length !== row * h ? Math.ceil(row / 256) * 256 : row, out = new Uint8Array(row * h);
    for (let y = 0; y < h; y++) out.set(px.subarray(y * pitch, y * pitch + row), y * row);
    return out;
  }
  /** Where the thing is: `w` × `h` cells from the top left, 0..255. */
  async mask(): Promise<{ w: number; h: number; cells: Uint8Array }> {
    const px = await this.read(this.cover, MASK.w, MASK.h), cells = new Uint8Array(MASK.w * MASK.h);
    for (let i = 0; i < cells.length; i++) cells[i] = px[i * 4];
    return { ...MASK, cells };
  }
  /** The picture as it is now, RGBA from the top left, premultiplied. */
  async shot(w = W, h = H): Promise<Uint8Array> {
    const fade = this.u.fade.value;
    this.u.fade.value = 1;
    const px = this.read(this.last, w, h);
    this.u.fade.value = fade;
    return px;
  }
}

/** What a picture says about a theme's outline, in words for its author. */
export function outline(px: Uint8Array, w: number, h: number): string[] {
  let solid = 0, rim = 0, rims = 0, x0 = w, x1 = 0, y0 = h, y1 = 0;
  const out: string[] = [], near = Math.round(w * 0.018);
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) {
    const a = px[(y * w + x) * 4 + 3], m = Math.max(px[(y * w + x) * 4], px[(y * w + x) * 4 + 1], px[(y * w + x) * 4 + 2]);
    if (a > 200) { solid++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x < near || y < near || x >= w - near || y >= h - near) { rims++; if (a > 150 && m >= 0) rim++; }
  }
  const all = (w * h) / 4, box = Math.max(1, ((x1 - x0) / 2 + 1) * ((y1 - y0) / 2 + 1)), share = solid / all;
  if (rim / rims > 0.03) out.push(`${Math.round((100 * rim) / rims)}% of the stage's border is covered: the thing runs into the edge of its window and is cut off there. Keep solid things 20 px away from every edge`);
  if (share > 0.72) out.push(`solid parts cover ${Math.round(share * 100)}% of the stage: that is a picture in a window, not a thing on a desk. Take the room and the background away`);
  if (share < 0.06) out.push(`solid parts cover only ${Math.round(share * 100)}% of the stage: there is hardly anything to see`);
  if (solid / box > 0.96 && share > 0.3) out.push("its outline is a plain rectangle: give it the outline of the object it is");
  return out;
}
