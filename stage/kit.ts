// What a theme is given. A theme is one function: it builds its scene from these parts and returns frame(m), which is
// called with the music of the moment. The author's side of this file is assets/guide.md; keep the two together.
import type { Seek } from "./along.ts";
import * as THREE from "three/webgpu";
import * as TSL from "three/tsl";
import { compile, MUSIC, type Kind } from "./wgsl.ts";
import { canvasOf, linear, makeText, type Glyph, type Text, type TextOptions } from "./type.ts";
import { MarkSheet, painter, type Mark, type PainterOptions } from "./marks.ts";
import { Light, type LightOptions } from "./light.ts";
import type { Moment } from "./meter.ts";
import type { Line, Section, Song } from "./song.ts";
import { Deck, type Area, type Button, type Rows, type Slider } from "./deck.ts";

export const W = 960, H = 540;

export type Layer = THREE.Scene & { camera: THREE.Camera; flat: boolean; /** the eye getting used to the dark (post's exposure) changes nothing here */ steady: boolean };
export interface LayerOptions { fov?: number; at?: [number, number, number]; look?: [number, number, number]; near?: number; far?: number; steady?: boolean }
export type Uniform = number | number[] | string | THREE.Color;
export interface ShadeOptions {
  uniforms?: Record<string, Uniform>; textures?: Record<string, THREE.Texture>;
  w?: number; h?: number; x?: number; y?: number; z?: number; blend?: Blend; geometry?: THREE.BufferGeometry; depth?: boolean;
}
export type Blend = "normal" | "add" | "multiply" | "screen";
export type Shade = THREE.Mesh & { set(values: Record<string, Uniform>): void };
export interface Particle {
  x: number; y: number; z: number; vx: number; vy: number; vz: number; size: number; stretch: number; rot: number; spin: number; alpha: number; color: string; life: number; seed: number;
  [extra: string]: any;
}
export interface LyricState { i: number; n: number; enter: number; sung: number; leave: number; age: number; seed: number; line: Line; m: Moment; text: Text }
export interface LyricOptions extends TextOptions { lead?: number; tail?: number; hold?: number; place?: (text: Text, line: Line, m: Moment) => void }
export interface Post { bloom?: number | [strength: number, radius?: number, threshold?: number]; grain?: number; shadow?: number; /** how far the eye is open: light in the layers with a lens, times this */ exposure?: number; /** 0: what is brighter than white is cut off; up to 1: it is bent into the room below (film.ts) */ film?: number }
export interface Controls {
  play?: Area;
  seek?: Seek;
  /** players only */
  buttons?: Button[]; sliders?: Slider[]; rows?: Rows;
}
export interface KitSong { title: string; artist: string; album: string; duration: number; lines: Line[]; sections: Section[]; bpm: number; hasCover: boolean; hasSound: boolean }
export interface Theme { frame?(m: Moment): void; dispose?(): void }
export type ThemeFn = (tools: { THREE: typeof THREE; TSL: typeof TSL; kit: Kit }) => Theme | void;

export interface KitInput { song: Song; sections: Section[]; bpm: number; hasSound: boolean; cover: CanvasImageSource & { width: number; height: number } | null; seed: number; density: number; deck?: Deck; memo?: Record<string, any> }

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

export const EASE = {
  in: (t: number) => clamp(t) ** 3, out: (t: number) => 1 - (1 - clamp(t)) ** 3,
  inOut: (t: number) => { const x = clamp(t); return x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2; },
  back: (t: number) => { const x = clamp(t) - 1; return 1 + 2.7 * x ** 3 + 1.7 * x ** 2; },
  elastic: (t: number) => { const x = clamp(t); return x === 0 || x === 1 ? x : 2 ** (-10 * x) * Math.sin((x * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1; },
  bounce: (t: number) => { let x = clamp(t); const n = 7.5625, d = 2.75; if (x < 1 / d) return n * x * x; if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75; if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375; return n * (x -= 2.625 / d) * x + 0.984375; },
  smooth: (t: number) => { const x = clamp(t); return x * x * (3 - 2 * x); },
};

export function blending(m: THREE.Material, blend: Blend = "normal") {
  // light adds to what is there and does not make it any more solid
  if (blend === "add") { m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation; m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.OneFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; }
  else if (blend !== "normal") {
    m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation;
    // both expect the shader's rgb already mixed towards the colour that changes nothing (see shade)
    if (blend === "multiply") { m.blendSrc = THREE.ZeroFactor; m.blendDst = THREE.SrcColorFactor; }
    else { m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcColorFactor; }
    m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor;
  }
}

export class Kit {
  readonly W = W; readonly H = H;
  readonly song: KitSong;
  /** five colours of the cover, the most common first */
  readonly colors: string[];
  readonly cover: THREE.Texture;
  readonly ease = EASE;
  readonly u: Record<(typeof MUSIC)[number], any>;
  /** how loud each of 32 bands is now, low to high: a texture 32 wide for shades (`tex.bands(vec2f(x, 0.5)).x`) */
  readonly bands: THREE.DataTexture;
  /** players only: the queue, the knobs, the app's offer. Read it every frame; the app changes it. */
  readonly deck: Deck;
  /** players only: what is written here is still there when the next song opens the player again */
  readonly memo: Record<string, any>;
  /** @internal */ readonly sheets: MarkSheet[] = [];
  /** @internal */ readonly lights: Light[] = [];
  /** @internal */ readonly layers: Layer[] = [];
  /** @internal */ readonly texts = new Set<Text>();
  /** @internal */ post_: Required<Post> & { bloom: [number, number, number] } = { bloom: [0, 0.4, 0.75], grain: 0, shadow: 0.4, exposure: 1, film: 0 };
  /** @internal */ controls_: Controls = {};
  private readonly tick: ((m: Moment) => void)[] = [];
  private readonly trash = new Set<{ dispose(): void }>();
  private order = 0;
  private readonly density: number;
  private seed: number;

  constructor(input: KitInput) {
    const s = input.song;
    this.density = input.density; this.seed = input.seed; this.deck = input.deck ?? new Deck(); this.memo = input.memo ?? {};
    this.song = Object.freeze({ title: s.title, artist: s.artist, album: s.album, duration: s.duration, lines: s.lines, sections: input.sections, bpm: input.bpm, hasCover: !!input.cover, hasSound: input.hasSound });
    this.colors = input.cover ? palette(input.cover) : tint(s.title + s.artist);
    const c = canvasOf(640, 640), g = c.getContext("2d")!;
    if (input.cover) { const k = Math.max(640 / input.cover.width, 640 / input.cover.height), w = input.cover.width * k, h = input.cover.height * k; g.drawImage(input.cover, (640 - w) / 2, (640 - h) / 2, w, h); }
    else plainCover(g, this.colors, s.title);
    this.cover = this.keep(new THREE.CanvasTexture(c));
    this.cover.colorSpace = THREE.SRGBColorSpace; this.cover.generateMipmaps = true; this.cover.minFilter = THREE.LinearMipmapLinearFilter;
    this.bands = this.keep(new THREE.DataTexture(new Uint8Array(32 * 4), 32, 1)); this.bands.minFilter = this.bands.magFilter = THREE.LinearFilter; this.bands.needsUpdate = true;
    this.u = Object.fromEntries(MUSIC.map((n) => [n, TSL.uniform(0)])) as any;
  }

  // ---- layers and what goes on them

  /** A layer. Flat (stage pixels, middle origin, y up) unless it gets a lens: `{ fov: 40, at: [0, 0, 900] }`. */
  layer(o: LayerOptions = {}): Layer {
    const scene = new THREE.Scene() as Layer;
    scene.flat = !o.fov; scene.steady = o.steady ?? scene.flat;
    if (o.fov) {
      const c = new THREE.PerspectiveCamera(o.fov, W / H, o.near ?? 0.1, o.far ?? 5000);
      c.position.set(...(o.at ?? [0, 0, H / 2 / Math.tan((o.fov * Math.PI) / 360)])); c.lookAt(...(o.look ?? [0, 0, 0]));
      scene.camera = c;
    } else { const c = new THREE.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, -2000, 2000); scene.camera = c; }
    this.layers.push(scene);
    return scene;
  }

  /** A rectangle (the whole stage by default) coloured by a WGSL function. See wgsl.ts. */
  shade(layer: THREE.Object3D, code: string, o: ShadeOptions = {}): Shade {
    const names = Object.keys(o.uniforms ?? {}), textures = o.textures ?? {};
    const kinds: Record<string, Kind> = Object.fromEntries(MUSIC.map((n) => [n, "f32"]));
    const value = (v: Uniform): number | number[] => (typeof v === "string" || v instanceof THREE.Color ? screen(v) : v);
    for (const n of names) { const v = value(o.uniforms![n]); kinds[n] = typeof v === "number" ? "f32" : (`vec${v.length}f` as Kind); }
    const colour = Object.keys(textures).filter((n) => textures[n].colorSpace === THREE.SRGBColorSpace);
    const s = compile(code, kinds, Object.keys(textures), colour);
    const box = (v: number | number[]) => typeof v === "number" ? v : v.length === 2 ? new THREE.Vector2(...v) : v.length === 3 ? new THREE.Vector3(...v) : new THREE.Vector4(...v);
    const nodes: Record<string, any> = {};
    for (const n of names) nodes[n] = TSL.uniform(box(value(o.uniforms![n])) as any);
    const w = o.w ?? W, h = o.h ?? H, T = TSL as any;
    const fn = T.wgslFn(s.source);
    const args: any = { p: o.geometry ? T.positionGeometry.xy : T.uv().sub(0.5).mul(T.vec2(w, h)), uv: T.uv() };
    for (const u of s.uniforms) args[`a_${u.name}`] = nodes[u.name] ?? (this.u as any)[u.name];
    for (const t of s.textures) { const node = T.texture(textures[t]); args[`t_${t}`] = node; args[`s_${t}`] = T.sampler(node); }
    const material = this.keep(new THREE.MeshBasicNodeMaterial({ transparent: true, depthTest: !!o.depth, depthWrite: !!o.depth, side: THREE.DoubleSide }));
    let out = fn(args);
    if (o.blend === "multiply") out = T.vec4(T.mix(T.vec3(1), out.rgb, out.a), 1);
    else if (o.blend === "screen") out = T.vec4(out.rgb.mul(out.a), 1);
    material.fragmentNode = out;
    blending(material, o.blend);
    const mesh = new THREE.Mesh(o.geometry ? this.keep(o.geometry) : this.keep(new THREE.PlaneGeometry(w, h)), material) as unknown as Shade;
    mesh.position.set(o.x ?? 0, o.y ?? 0, o.z ?? 0);
    mesh.frustumCulled = false; mesh.renderOrder = ++this.order;
    mesh.set = (values) => { for (const [n, v] of Object.entries(values)) { const u = nodes[n]; if (!u) throw new Error(`shade.set: no uniform "${n}"`); const x = value(v); if (typeof x === "number") u.value = x; else u.value.set(...x); } };
    layer.add(mesh);
    return mesh;
  }

  /** how often canvases were drawn, for Play.notes() */
  redraws = 0;
  /** A drawing: `draw(ctx, w, h)` with a 2D canvas context, y down from the top left, in px. */
  canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, density = this.density): THREE.CanvasTexture & { redraw(): void } {
    const k = Math.min(density, 4096 / Math.max(w, h)), c = canvasOf(w * k, h * k), g = c.getContext("2d")!;
    const t = this.keep(new THREE.CanvasTexture(c)) as THREE.CanvasTexture & { redraw(): void };
    t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4;
    t.redraw = () => { this.redraws++; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.setTransform(k, 0, 0, k, 0, 0); g.save(); draw(g, w, h); g.restore(); t.needsUpdate = true; };
    t.redraw();
    return t;
  }

  /** Marks that stay where they were made (marks.ts). `marks`: a function that gives mark i, or what `painter` made.
   *  Pass `.texture` to a shade: r the tone, g the height, b 1 where there is any, all times a (the cover). */
  marks(n: number, marks: Float32Array | ((i: number) => Mark), o: { w?: number; h?: number; mark?: string } = {}): MarkSheet {
    n = Math.max(1, Math.min(8000, Math.floor(n)));
    const all = marks instanceof Float32Array ? marks.slice(0, n * 8) : new Float32Array(n * 8);
    if (typeof marks === "function") for (let i = 0; i < n; i++) all.set(marks(i), i * 8);
    const s = this.keep(new MarkSheet(all, o.w ?? 1024, o.h ?? 1024, o.mark));
    this.sheets.push(s);
    return s;
  }
  /** The strokes that make a picture, for `marks`: the cover, a canvas texture, or a function that draws it in greys. */
  painter = (source: THREE.Texture | ((g: CanvasRenderingContext2D, n: number) => void), o?: PainterOptions) => painter(typeof source === "function" ? source : (source.image as CanvasImageSource), o);

  /** What light does in a layer whose meshes stand still (light.ts). Call it when they are all there. */
  light(layer: Layer, o: LightOptions): Light {
    const l = this.keep(new Light(layer, o));
    this.lights.push(l);
    return l;
  }
  /** Light is still being worked out: a picture of the theme would not show it as it will be. */
  get baking(): boolean { return this.lights.some((l) => l.baking); }

  /** A texture on a rectangle. */
  picture(layer: THREE.Object3D, map: THREE.Texture, o: { w?: number; h?: number; x?: number; y?: number; z?: number; alpha?: number; color?: string; blend?: Blend; depth?: boolean } = {}): THREE.Mesh & { material: THREE.MeshBasicNodeMaterial } {
    const i = map.image as { width: number; height: number } | undefined, w = o.w ?? (o.h && i ? (o.h * i.width) / i.height : i ? i.width / this.density : 100), h = o.h ?? (i ? (w * i.height) / i.width : 100);
    const m = this.keep(new THREE.MeshBasicNodeMaterial({ map, transparent: true, opacity: o.alpha ?? 1, color: new THREE.Color(o.color ?? "#ffffff"), depthTest: !!o.depth, depthWrite: false, side: THREE.DoubleSide }));
    if (o.blend === "add") blending(m, "add");
    else if (o.blend) { const T = TSL as any, s = T.texture(map), a = s.a.mul(T.materialOpacity); m.fragmentNode = o.blend === "multiply" ? T.vec4(T.mix(T.vec3(1), s.rgb.mul(T.materialColor), a), 1) : T.vec4(s.rgb.mul(T.materialColor).mul(a), 1); blending(m, o.blend); }
    const mesh = new THREE.Mesh(this.keep(new THREE.PlaneGeometry(w, h)), m);
    mesh.position.set(o.x ?? 0, o.y ?? 0, o.z ?? 0); mesh.renderOrder = ++this.order;
    layer.add(mesh);
    return mesh as any;
  }

  text(layer: THREE.Object3D, value: string, o: TextOptions & { x?: number; y?: number; z?: number; alpha?: number } = {}): Text {
    const t = makeText(value, o, this.density * 1.15);
    t.position.set(o.x ?? 0, o.y ?? 0, o.z ?? 0); t.alpha = o.alpha ?? 1; t.renderOrder = ++this.order;
    this.texts.add(t); layer.add(t);
    return t;
  }

  /** The words being sung. `move` is called for every character of every visible line, every frame. */
  lyrics(layer: THREE.Object3D, o: LyricOptions = {}, move?: (c: Glyph, s: LyricState) => void) {
    const lead = o.lead ?? 0.45, tail = o.tail ?? 0.55, hold = o.hold ?? 1.6, order = ++this.order;
    const group = new THREE.Group();
    layer.add(group);
    const shown = new Map<number, { text: Text; out: number }>();
    const lines = this.song.lines;
    const way = move ?? ((c: Glyph, s: LyricState) => {
      const a = EASE.out(s.enter * 1.6 - (s.i / Math.max(1, s.n)) * 0.6), b = EASE.in(s.leave);
      c.alpha = a * (1 - b); if (o.vertical) c.x = (1 - a) * 10 - b * 8; else c.y = (1 - a) * -10 + b * 8;
    });
    const drop = (i: number) => { const s = shown.get(i)!; group.remove(s.text); this.texts.delete(s.text); s.text.dispose(); shown.delete(i); };
    this.tick.push((m) => {
      for (const l of lines) {
        const next = lines[l.i + 1], out = Math.max(l.end, Math.min(l.end + hold, next ? next.start - lead * 0.6 : Infinity)), on = m.t >= l.start - lead && m.t < out + tail;
        const have = shown.get(l.i);
        if (!on) { if (have) drop(l.i); continue; }
        let s = have;
        if (!s) {
          const text = makeText(l.text, o, this.density * 1.15);
          text.chars.forEach((c) => { const k = l.chars.filter((x) => x.c !== " " || true)[charIndex(text, c.i, l)] ?? l.chars[l.chars.length - 1]; c.start = k.start; c.end = k.end; });
          text.renderOrder = order; group.add(text); this.texts.add(text);
          shown.set(l.i, (s = { text, out }));
          if (o.place) o.place(text, l, m); else if (!o.vertical) text.position.y = -170;
        }
        for (const c of s.text.chars) {
          c.sung = clamp((m.t - c.start) / Math.max(0.03, c.end - c.start));
          way(c, { i: c.i, n: c.n, enter: clamp((m.t - l.start + lead) / lead), sung: c.sung, leave: clamp((m.t - out) / tail), age: m.t - l.start, seed: hash(l.i * 37 + c.i), line: l, m, text: s.text });
        }
      }
    });
    return { group, clear: () => { for (const i of [...shown.keys()]) drop(i); }, get visible() { return [...shown.values()].map((s) => s.text); } };
  }

  /** `n` little things. `step` runs for each of them every frame (`first` the first time); then x, y, z and rot move by vx, vy, vz and spin. */
  particles(layer: Layer, n: number, o: { shape?: "dot" | "soft" | "ring" | "square" | "petal" | "star" | "streak" | THREE.Texture; blend?: Blend; color?: string; size?: number }, step: (p: Particle, i: number, m: Moment, first: boolean) => void) {
    n = Math.min(4000, Math.max(1, Math.floor(n)));
    const list: Particle[] = Array.from({ length: n }, (_, i) => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: o.size ?? 6, stretch: 1, rot: 0, spin: 0, alpha: 1, color: o.color ?? "#ffffff", life: 0, seed: hash(i + this.seed) }));
    const g = this.keep(new THREE.InstancedBufferGeometry());
    g.setIndex([0, 1, 2, 2, 1, 3]);
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-0.5, 0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, -0.5, 0]), 3));
    g.instanceCount = n;
    const a = ["aPos", "aShape", "aColor"].map((name) => { const x = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); x.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, x); return x; });
    const T = TSL as any, pos = T.attribute("aPos", "vec4"), shape = T.attribute("aShape", "vec4"), col = T.varying(T.attribute("aColor", "vec4"));
    const right = T.uniform(new THREE.Vector3(1, 0, 0)), up = T.uniform(new THREE.Vector3(0, 1, 0));
    const m = this.keep(new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: !layer.flat, side: THREE.DoubleSide }));
    const q = T.positionGeometry.xy, l = T.vec2(q.x.mul(shape.x), q.y.mul(shape.x).mul(shape.y)), s = T.sin(shape.z), c = T.cos(shape.z);
    m.positionNode = pos.xyz.add(right.mul(l.x.mul(c).sub(l.y.mul(s)))).add(up.mul(l.x.mul(s).add(l.y.mul(c))));
    const v = T.varying(q.mul(2));
    let ink: any = T.vec4(1);
    if (o.shape instanceof THREE.Texture) ink = T.texture(o.shape, T.varying(q.add(0.5)));
    else {
      const d = T.length(v), edge = (x: any) => T.smoothstep(0, T.fwidth(x).mul(1.2).max(0.001), x);
      const kinds: Record<string, any> = {
        dot: () => edge(T.float(1).sub(d)), soft: () => T.exp(d.mul(d).mul(-4.5)).sub(0.011).max(0), ring: () => edge(T.float(0.14).sub(T.abs(d.sub(0.82)))), square: () => T.float(1),
        petal: () => edge(T.float(1).sub(T.length(T.vec2(v.x.abs().add(0.62), v.y.mul(0.98))).div(1.17))), star: () => T.max(T.exp(v.x.abs().mul(-16)).mul(T.exp(v.y.abs().mul(-3.2))), T.exp(v.y.abs().mul(-16)).mul(T.exp(v.x.abs().mul(-3.2)))).mul(edge(T.float(1).sub(d))),
        streak: () => T.exp(v.x.mul(v.x).mul(-6)).mul(T.float(1).sub(v.y.abs()).max(0)),
      };
      ink = T.vec4(1, 1, 1, (kinds[o.shape ?? "soft"] ?? kinds.soft)());
    }
    const rgb = ink.rgb.mul(col.rgb), alpha = ink.a.mul(col.a);
    m.fragmentNode = o.blend === "multiply" ? T.vec4(T.mix(T.vec3(1), rgb, alpha), 1) : o.blend === "screen" ? T.vec4(rgb.mul(alpha), 1) : T.vec4(rgb, alpha);
    blending(m, o.blend);
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false; mesh.renderOrder = ++this.order;
    layer.add(mesh);
    let first = true;
    this.tick.push((mo) => {
      if (!mesh.visible) return;
      if (!layer.flat) { const e = layer.camera.matrixWorld.elements; right.value.set(e[0], e[1], e[2]); up.value.set(e[4], e[5], e[6]); }
      const [A, B, C] = a.map((x) => x.array as Float32Array), dt = mo.dt;
      for (let i = 0; i < n; i++) {
        const p = list[i];
        step(p, i, mo, first);
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt; p.life += dt;
        const k = i * 4, rgb = linear(p.color);
        A[k] = p.x; A[k + 1] = p.y; A[k + 2] = p.z; B[k] = p.size; B[k + 1] = p.stretch; B[k + 2] = p.rot;
        C[k] = rgb[0]; C[k + 1] = rgb[1]; C[k + 2] = rgb[2]; C[k + 3] = clamp(p.alpha);
      }
      first = false;
      for (const x of a) x.needsUpdate = true;
    });
    return { mesh, list };
  }

  /** Over the whole picture. Each value 0..1, but exposure, which is 1 when nothing is changed. */
  post(o: Post) {
    for (const k of ["exposure", "film"] as const) if (o[k] !== undefined && !Number.isFinite(o[k])) throw new Error(`kit.post: ${k} is ${o[k]}`);
    const b = o.bloom;
    this.post_ = { ...this.post_, ...o, bloom: b === undefined ? this.post_.bloom : typeof b === "number" ? [b, 0.4, 0.75] : [b[0], b[1] ?? 0.4, b[2] ?? 0.75] };
  }

  /** Where the theme drew its play button and its progress line, so that they work. */
  controls(c: Controls) { this.controls_ = c; }

  // ---- small tools

  rand = (a = 1, b?: number) => { this.seed = (this.seed * 16807 + 11) % 2147483647; const r = this.seed / 2147483647; return b === undefined ? r * a : a + r * (b - a); };
  pick = <T,>(list: T[]): T => list[Math.floor(this.rand(list.length))];
  hash = hash; clamp = clamp;
  lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  map = (x: number, a: number, b: number, c: number, d: number) => c + (d - c) * clamp((x - a) / (b - a || 1e-9));
  /** Frame-rate independent approach: `v = kit.follow(v, target, seconds, dt)`. */
  follow = (v: number, to: number, seconds: number, dt: number) => v + (to - v) * (1 - Math.exp(-dt / Math.max(1e-4, seconds)));
  mix = (a: string, b: string, t: number) => { const x = screen(a), y = screen(b); return "#" + x.map((v, i) => Math.round(255 * clamp(v + (y[i] - v) * t)).toString(16).padStart(2, "0")).join(""); };
  time = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, "0")}`;
  keep<T extends { dispose(): void }>(x: T): T { this.trash.add(x); return x; }

  // ---- the stage's side

  /** @internal */ before(m: Moment) {
    const u = this.u as any;
    for (const n of MUSIC) u[n].value = n === "progress" ? m.p : (m as any)[n];
    const b = this.bands.image.data as unknown as Uint8Array;
    for (let i = 0; i < 32; i++) b[i * 4] = Math.round(clamp(m.spectrum[i]) * 255);
    this.bands.needsUpdate = true;
  }
  /** @internal */ after(m: Moment) { for (const f of this.tick) f(m); for (const t of this.texts) if (t.visible) t.update(); }
  /** @internal */ dispose() {
    for (const t of this.texts) t.dispose();
    for (const s of this.layers) s.traverse((o: any) => { if (o.isOrgelText) return; o.geometry?.dispose?.(); for (const m of [o.material].flat()) { if (!m) continue; m.map?.dispose?.(); m.dispose?.(); } });
    for (const x of this.trash) x.dispose();
    this.texts.clear(); this.trash.clear(); this.layers.length = 0; this.sheets.length = 0; this.lights.length = 0; this.tick.length = 0;
  }
}

/** Text drops the spaces at its line breaks; find the line's character for the text's. */
function charIndex(t: Text, i: number, l: Line): number {
  if (t.chars.length === l.chars.length) return i;
  let k = 0;
  for (let j = 0; j <= i; j++) { while (k < l.chars.length && l.chars[k].c !== t.chars[j].c) k++; if (j < i) k++; }
  return Math.min(k, l.chars.length - 1);
}

export function screen(v: string | THREE.Color): number[] {
  const c = typeof v === "string" ? new THREE.Color(v) : v, f = (x: number) => (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055);
  return [f(c.r), f(c.g), f(c.b)];
}

const hex = (r: number, g: number, b: number) => "#" + [r, g, b].map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, "0")).join("");

/** Five colours of a picture: the common ones, and always its most vivid. */
export function palette(image: CanvasImageSource): string[] {
  const n = 40, c = canvasOf(n, n), g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(image, 0, 0, n, n);
  const d = g.getImageData(0, 0, n, n).data, px: number[][] = [];
  for (let i = 0; i < d.length; i += 4) px.push([d[i], d[i + 1], d[i + 2]]);
  const sat = (p: number[]) => Math.max(...p) - Math.min(...p);
  const seeds = [px[0]];
  while (seeds.length < 6) { let far = px[0], best = -1; for (const p of px) { const e = Math.min(...seeds.map((s) => (p[0] - s[0]) ** 2 + (p[1] - s[1]) ** 2 + (p[2] - s[2]) ** 2)); if (e > best) { best = e; far = p; } } seeds.push(far); }
  let groups = seeds.map((s) => ({ c: s, k: 0 }));
  for (let r = 0; r < 8; r++) {
    const sum = groups.map(() => [0, 0, 0, 0]);
    for (const p of px) { let b = 0, e = Infinity; groups.forEach((q, i) => { const x = (p[0] - q.c[0]) ** 2 + (p[1] - q.c[1]) ** 2 + (p[2] - q.c[2]) ** 2; if (x < e) { e = x; b = i; } }); const s = sum[b]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++; }
    groups = sum.map((s, i) => ({ c: s[3] ? [s[0] / s[3], s[1] / s[3], s[2] / s[3]] : groups[i].c, k: s[3] }));
  }
  const vivid = groups.reduce((a, b) => (sat(b.c) > sat(a.c) ? b : a));
  const rest = groups.filter((x) => x.k > 0).sort((a, b) => b.k - a.k).slice(0, 5);
  if (!rest.includes(vivid)) rest[rest.length - 1] = vivid;
  while (rest.length < 5) rest.push(rest[rest.length - 1]);
  return rest.map((x) => hex(x.c[0], x.c[1], x.c[2]));
}

/** Colours for a song without a cover, from its name. */
function tint(s: string): string[] {
  let h = 7;
  for (const c of s) h = (h * 31 + c.codePointAt(0)!) >>> 0;
  const a = (h % 360) / 360, k = (x: number, sat: number, l: number) => "#" + new THREE.Color().setHSL((a + x) % 1, sat, l).getHexString();
  return [k(0, 0.32, 0.22), k(0.04, 0.38, 0.45), k(0.5, 0.5, 0.62), k(0.08, 0.3, 0.86), k(0.55, 0.62, 0.5)];
}
function plainCover(g: CanvasRenderingContext2D, c: string[], title: string) {
  g.fillStyle = c[0]; g.fillRect(0, 0, 640, 640);
  g.fillStyle = c[1]; g.beginPath(); g.arc(320, 640, 420, 0, Math.PI * 2); g.fill();
  g.fillStyle = c[4]; g.beginPath(); g.arc(440, 210, 92, 0, Math.PI * 2); g.fill();
  g.fillStyle = c[3]; g.font = '600 72px "Hiragino Mincho ProN", serif'; g.textAlign = "center"; g.fillText([...title].slice(0, 7).join(""), 320, 540);
}
