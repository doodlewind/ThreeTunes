// kit.light(): what light does in a scene that stands still. Every surface gets a place on a sheet (unwrap.ts), and the
// GPU works out, a few milliseconds a frame while the theme already runs, how much light arrives there and how it is
// thrown on from wall to wall (trace.ts). The light of every lamp is kept by itself; a frame only adds them up, so a
// theme may dim, colour, switch and move them for nothing.
import * as THREE from "three/webgpu";
import * as TSL from "three/tsl";
import { treeOf } from "./bvh.ts";
import { KIND, MOST, mixer, tracer, type Plan } from "./trace.ts";
import { canvasOf } from "./type.ts";
import { CELL, chartsOf, maskOf, pack, raster, sized, texels, type Charts, type Piece } from "./unwrap.ts";

type V3 = [number, number, number];
interface Shine { /** what it looks like; may be changed at any time */ color?: string; /** how many times brighter than white it is itself (a sun: how bright a white wall that faces it gets) */ power?: number }
interface Aim { /** a spot light: where to (a direction), and half its angle in degrees */ aim?: V3 | V3[]; cone?: number }
export type Lamp = Shine & (
  | { /** zenith, horizon and what is below, or WGSL: `fn sky(d: vec3f) -> vec3f` */ sky: string | string[] }
  | { /** where it stands (a direction) */ sun: V3; /** its radius in radians */ soft?: number }
  | ({ /** one or several balls that burn together */ at: V3 | V3[]; r: number } & Aim)
  | ({ /** the stations of one ball that moves */ way: V3[]; r: number } & Aim)
  | { /** a surface that shines */ mesh: THREE.Mesh });
export interface LightOptions { lamps: Record<string, Lamp>; /** texels per stage pixel */ texels?: number; /** rays per texel */ paths?: number; /** the sheet's area at most, as the side of a square */ size?: number }
export type Strength = number | string | [strength: number, color: string];

interface Group { name: string; lamp: Lamp; first: number; n: number; low: boolean; own: THREE.Color; color: THREE.Color; strength: number; at: number; glow: any }
const COARSE = { quick: 8, rays: 8, slow: 4, more: 32 }, RAYS = 8;
/** The GPU's part of a frame while the light is being made. */
const BUDGET = 6;

export class Light {
  /** 0…1: how far it is; from about 0.05 on the picture can be used */ ready = 0;
  /** how much of what was asked for fits: texels per stage px */ density = 1;
  readonly texture: THREE.StorageTexture;
  /** @internal */ readonly stats = { triangles: 0, charts: 0, w: 0, h: 0, texels: 0, layers: 0, small: 0, cpu: {} as Record<string, number>, bytes: 0, left: 0, rays: 0, gpu: 0, busy: 0, frames: 0 };
  /** @internal */ readonly plan: Plan;
  private readonly groups = new Map<string, Group>();
  private readonly geo: Float32Array<ArrayBuffer>; private readonly idx: Uint32Array<ArrayBuffer>; private readonly spot: Float32Array<ArrayBuffer>; private readonly kind: Uint32Array<ArrayBuffer>;
  private readonly lists: { fine: number; n: number; coarse: number; cells: number };
  private readonly paths: number;
  private gpu: Gpu | null = null; private failed: Error | null = null;
  private stale = true; private gone = false;

  constructor(layer: THREE.Scene & { camera: THREE.Camera; flat: boolean }, o: LightOptions) {
    const clock = (() => { let t = performance.now(); return (name: string) => { const n = performance.now(); this.stats.cpu[name] = +(n - t).toFixed(1); t = n; }; })();
    this.paths = Math.max(32, Math.min(2000, o.paths ?? 400));
    const names = Object.entries(o.lamps ?? {});
    if (!names.length) throw new Error("kit.light: no lamps");
    // lamps, those with stations last and at half size
    let full = 0, low = 0;
    for (const [name, lamp] of names) {
      const n = "way" in lamp ? lamp.way.length : 1, small = n > 1;
      this.groups.set(name, { name, lamp, first: small ? low : full, n, low: small, own: new THREE.Color(lamp.color ?? "#ffffff"), color: new THREE.Color(lamp.color ?? "#ffffff"), strength: 1, at: 0, glow: (TSL as any).uniform(new THREE.Color(0)) });
      if (small) low += n; else full += n;
    }
    full = Math.max(1, full);
    if (full + low > MOST) throw new Error(`kit.light: ${full + low} lamps and stations; ${MOST} is the most`);

    const things = collect(layer, [...this.groups.values()]);
    if (!things.length) throw new Error("kit.light: the layer has no still meshes; call it after they are made");
    clock("collect");
    const surface = unwrap(things, layer, o.texels ?? 1, Math.min(o.size ?? 1024, 2048) ** 2, full, low);
    this.density = surface.scale;
    clock("unwrap");

    // ---- what the shader reads: tree, triangles, chart frames, lamps; records, texel lists
    const solid = things.reduce((a, t) => a + t.n * t.at.length, 0);
    const p = new Float32Array(solid * 9);
    for (const t of things) t.at.forEach((m, k) => corners(t, m, p, (t.base + k * t.n) * 9));
    const tree = treeOf(p);
    clock("tree");
    const W = surface.w, H = surface.h, sheets = surface.records, L = full + low;
    const nodes = tree.nodes.length / 4, balls: number[] = [], heads = new Float32Array(L * 8);
    const lampAt = nodes + solid * 3 + surface.frames.length / 4, items = lampAt + L * 2;
    const place = new Uint32Array(solid); tree.order.forEach((t, i) => (place[t] = i));
    for (const g of this.groups.values()) for (let k = 0; k < g.n; k++) heads.set(head(g, k, items, balls, things, p), ((g.low ? full : 0) + g.first + k) * 8);
    this.geo = new Float32Array((items + balls.length / 4) * 4);
    this.geo.set(tree.nodes);
    const bits = new Uint32Array(this.geo.buffer);
    for (let i = 0; i < solid; i++) {
      const s = tree.order[i] * 9, q = (nodes + i * 3) * 4, g = this.geo;
      for (let a = 0; a < 3; a++) { g[q + a] = p[s + a]; g[q + 4 + a] = p[s + 3 + a] - p[s + a]; g[q + 8 + a] = p[s + 6 + a] - p[s + a]; }
      bits[q + 3] = tree.order[i];
    }
    this.geo.set(surface.frames, (nodes + solid * 3) * 4); this.geo.set(heads, lampAt * 4); this.geo.set(balls, items * 4);

    // records: a triangle's place on the sheet, once more for its back where that is seen
    const fine: number[] = [], coarse: number[] = [];
    listed(surface, fine, coarse);
    this.idx = new Uint32Array(sheets.length + fine.length + coarse.length);
    this.idx.set(sheets); for (let r = 0; r < sheets.length; r += 6) this.idx[r + 4] = place[sheets[r + 4] & 0x7fffffff] | (sheets[r + 4] & 0x80000000);
    this.idx.set(fine, sheets.length); this.idx.set(coarse, sheets.length + fine.length);
    this.lists = { fine: sheets.length, n: fine.length, coarse: sheets.length + fine.length, cells: coarse.length };
    this.spot = surface.spot; this.kind = surface.kind;
    this.plan = { w: W, h: H, full, low, tris: nodes, frames: nodes + solid * 3, lamps: lampAt, records: 0, skies: [...this.groups.values()].filter((g) => "sky" in g.lamp).map((g) => ({ layer: g.first, code: sky((g.lamp as any).sky) })) };
    clock("tables");

    this.texture = new THREE.StorageTexture(W, H);
    this.texture.type = THREE.HalfFloatType; this.texture.format = THREE.RGBAFormat; this.texture.colorSpace = THREE.NoColorSpace; this.texture.generateMipmaps = false; this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
    for (const t of things) this.dress(t, W, H);
    clock("dress");
    Object.assign(this.stats, { triangles: solid, charts: surface.charts, w: W, h: H, texels: fine.length, layers: L, small: low });
    this.weigh();
  }

  /** Strengths, colours or both of any lamps: `{ dusk: 0.3, arcade: [1, "#ff9040"] }`. The others stay as they are. */
  set(v: Record<string, Strength>) {
    for (const [name, x] of Object.entries(v)) {
      const g = this.of(name), s = typeof x === "number" ? x : Array.isArray(x) ? x[0] : g.strength, c = typeof x === "string" ? x : Array.isArray(x) ? x[1] : null;
      if (!Number.isFinite(s)) throw new Error(`light.set: ${name} is ${s}`);
      if (c !== null) g.color.set(c);
      if (s !== g.strength || c !== null) { g.strength = Math.max(0, s); this.stale = true; }
    }
    this.weigh();
  }
  /** Where moving lamps are: `{ candle: 3.4 }` is between stations 3 and 4, the first one being 0. */
  move(v: Record<string, number>) {
    for (const [name, x] of Object.entries(v)) { const g = this.of(name), at = Math.max(0, Math.min(g.n - 1, x)); if (!Number.isFinite(at)) throw new Error(`light.move: ${name} is ${x}`); if (at !== g.at) { g.at = at; this.stale = true; } }
  }
  private of(name: string): Group { const g = this.groups.get(name); if (!g) throw new Error(`kit.light: there is no lamp "${name}"`); return g; }
  /** What shines by itself shines as strongly as its lamp. */
  private weigh() { for (const g of this.groups.values()) if ("mesh" in g.lamp) g.glow.value.copy(g.color).multiplyScalar(g.strength * (g.lamp.power ?? 1)); }
  /** Colour and strength of all lamps that burn, the full ones first: r, g, b, layer. */
  private weights(low: boolean): number[] {
    const out: number[] = [];
    for (const g of this.groups.values()) {
      if (g.low !== low || g.strength <= 0) continue;
      // a sky brings its own colours
      const c = "sky" in g.lamp && !g.lamp.color ? [1, 1, 1] : [g.color.r, g.color.g, g.color.b], i = Math.floor(g.at), f = g.at - i;
      for (const [k, w] of g.n > 1 ? [[i, 1 - f], [i + 1, f]] : [[0, 1]]) if (w > 0) out.push(c[0] * g.strength * w, c[1] * g.strength * w, c[2] * g.strength * w, g.first + k);
    }
    return out;
  }

  /** The materials of a thing that stands still: its own colour times the light that arrives there. */
  private dress(t: Thing, w: number, h: number) {
    const T = TSL as any, mesh = t.mesh;
    mesh.geometry = t.shape!;
    // (centroid: at the rim of a surface the middle of a pixel lies beside it, and on the sheet that is somebody else's)
    const uv = (name: string) => { let a = T.attribute(name, "vec2"); if (t.at.length > 1) a = a.add(T.attribute("lightAt", "vec2")); return T.varying(a.div(T.vec2(w, h))).setInterpolation(THREE.InterpolationSamplingType.PERSPECTIVE, THREE.InterpolationSamplingMode.CENTROID); };
    const one = (src: any): THREE.Material => {
      if (!usable(src)) return src;
      const m = new THREE.MeshBasicNodeMaterial() as any, back = src.side === THREE.DoubleSide;
      for (const k of ["name", "side", "transparent", "opacity", "alphaTest", "depthTest", "depthWrite", "visible", "polygonOffset", "polygonOffsetFactor", "polygonOffsetUnits", "alphaToCoverage", "vertexColors", "color", "map", "alphaMap", "emissive", "emissiveIntensity", "emissiveMap", "positionNode", "opacityNode", "alphaTestNode", "emissiveNode"]) if (src[k] !== undefined) m[k] = src[k];
      m.lights = false;
      const at = back ? T.select(T.frontFacing, uv("lightUv"), uv("lightBack")) : uv("lightUv"), light = T.texture(this.texture, at).level(0).rgb;
      m.colorNode = T.vec4(src.colorNode ?? T.materialColor).mul(T.vec4(light, 1));
      if (t.lamp) m.emissiveNode = t.lamp.glow;
      return m;
    };
    const was = mesh.material;
    mesh.material = Array.isArray(was) ? was.map(one) : one(was);
  }

  /** Whether the picture is still changing by itself. */
  get baking() { return this.ready < 1 && !this.failed && !this.gone; }

  /** @internal Before each frame: a little more light, and the lamps mixed if anything changed. `budget`: ms of the GPU. */
  render(r: THREE.WebGPURenderer, budget = BUDGET) {
    if (this.gone) return;
    if (this.failed) { const e = this.failed; this.failed = null; this.gone = true; throw e; }
    this.gpu ??= new Gpu(this, r, { geo: this.geo, idx: this.idx, spot: this.spot, kind: this.kind }, (e) => (this.failed = e));
    this.gpu.frame(budget);
  }
  /** @internal */ get work() { return { lists: this.lists, paths: this.paths, weights: (low: boolean) => this.weights(low), stale: () => { const s = this.stale; this.stale = false; return s; } }; }
  /** @internal All light of one lamp or station by itself, for checks: three numbers per texel. */
  async sheet(low: boolean, layer: number): Promise<Float32Array> { return this.gpu!.sheet(low, layer); }
  /** @internal The mixed sheet as the materials see it: four numbers per texel. */
  async picture(): Promise<Float32Array> { return this.gpu!.picture(); }
  /** @internal */ get tables() { return { geo: this.geo, idx: this.idx, spot: this.spot, kind: this.kind }; }
  /** @internal Until everything sent so far is drawn. */
  async settled() { await this.gpu?.settled(); }
  dispose() { this.gone = true; this.gpu?.dispose(); this.texture.dispose(); }
}

// ---- the scene

interface Thing {
  mesh: THREE.Mesh; lamp: Group | null; n: number; /** its first triangle among all */ base: number;
  /** the places it stands at: one matrix, or one for each instance */ at: THREE.Matrix4[];
  /** 3 corners each, in its own space, as the picture draws them */ p: Float32Array; nrm: Float32Array;
  /** turned inside out: the picture shows the inside, or a mirror image */ back: boolean; both: boolean; swap: boolean;
  own: (tri: number, b1: number, b2: number, out: Float32Array, k: number) => void;
  shape: THREE.BufferGeometry | null;
}
const usable = (m: any) => !!m && !m.fragmentNode && m.color?.isColor && !m.isSpriteMaterial && !m.isPointsMaterial && !m.isLineBasicMaterial && !(m.transparent && m.opacity < 1) && m.visible !== false && m.blending === THREE.NormalBlending;

function collect(layer: THREE.Scene, groups: Group[]): Thing[] {
  const out: Thing[] = [], still = (o: THREE.Object3D): boolean => { for (let x: THREE.Object3D | null = o; x; x = x.parent) if (x.userData.moves || !x.visible) return false; return true; };
  layer.updateMatrixWorld(true);
  let base = 0;
  layer.traverse((o: any) => {
    const lamp = groups.find((g) => "mesh" in g.lamp && g.lamp.mesh === o) ?? null;
    if (!o.isMesh || o.isSkinnedMesh || o.isBatchedMesh || o.isOrgelText || o.geometry?.isInstancedBufferGeometry || !still(o)) return;
    const mats: any[] = Array.isArray(o.material) ? o.material : [o.material];
    if (!mats.some(usable) || !o.geometry?.attributes.position) return;
    const src = o.geometry as THREE.BufferGeometry, g = (src.index ? src.toNonIndexed() : src.clone()) as THREE.BufferGeometry, n = Math.floor(g.attributes.position.count / 3);
    if (!n) return;
    const main = mats.find(usable), P = plain(g.attributes.position, 3), F = flat(P), N = g.attributes.normal && !main.flatShading ? plain(g.attributes.normal, 3) : F;
    // (three's own LatheGeometry has corners without a normal)
    for (let i = 0; i < N.length; i += 3) if (!(Math.hypot(N[i], N[i + 1], N[i + 2]) > 1e-6)) for (let a = 0; a < 3; a++) N[i + a] = F[i + a];
    if (!g.attributes.normal) g.setAttribute("normal", new THREE.BufferAttribute(N, 3));
    const at: THREE.Matrix4[] = [];
    if (o.isInstancedMesh) for (let i = 0; i < o.count; i++) { const m = new THREE.Matrix4(); o.getMatrixAt(i, m); at.push(m.premultiply(o.matrixWorld)); } else at.push(o.matrixWorld.clone());
    if (!at.length) return;
    const back = main.side === THREE.BackSide;
    out.push({ mesh: o, lamp, n, base, at, p: P, nrm: N, back, both: main.side === THREE.DoubleSide, swap: at[0].determinant() < 0 !== back, own: colours(o, mats, g), shape: g });
    base += n * at.length;
  });
  if (base > 200_000) throw new Error(`kit.light: ${base} triangles; about 60,000 are good, 200,000 the most`);
  for (const g of groups) if ("mesh" in g.lamp && !out.some((t) => t.lamp === g)) throw new Error(`kit.light: the mesh of "${g.name}" is not a still, solid mesh of this layer`);
  return out;
}
function plain(a: any, k: number): Float32Array { const out = new Float32Array(a.count * k); for (let i = 0; i < a.count; i++) { out[i * k] = a.getX(i); out[i * k + 1] = a.getY(i); if (k > 2) out[i * k + 2] = a.getZ(i); } return out; }
function flat(p: Float32Array): Float32Array {
  const out = new Float32Array(p.length);
  for (let i = 0; i < p.length; i += 9) {
    const ax = p[i + 3] - p[i], ay = p[i + 4] - p[i + 1], az = p[i + 5] - p[i + 2], bx = p[i + 6] - p[i], by = p[i + 7] - p[i + 1], bz = p[i + 8] - p[i + 2], x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.hypot(x, y, z) || 1;
    for (let j = 0; j < 9; j += 3) { out[i + j] = x / l; out[i + j + 1] = y / l; out[i + j + 2] = z / l; }
  }
  return out;
}
/** A thing's corners at one of its places, counter-clockwise from the side that is seen. */
function corners(t: Thing, m: THREE.Matrix4, out: Float32Array, at: number) {
  const e = m.elements, p = t.p;
  for (let i = 0; i < t.n * 3; i++) {
    const j = t.swap && i % 3 ? (i % 3 === 1 ? i + 1 : i - 1) : i, x = p[j * 3], y = p[j * 3 + 1], z = p[j * 3 + 2], o = at + i * 3;
    out[o] = e[0] * x + e[4] * y + e[8] * z + e[12]; out[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; out[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
  }
}
function normals(t: Thing, m: THREE.Matrix4, out: Float32Array) {
  const e = new THREE.Matrix3().getNormalMatrix(m).elements, p = t.nrm, s = t.back ? -1 : 1;
  for (let i = 0; i < t.n * 3; i++) {
    const j = t.swap && i % 3 ? (i % 3 === 1 ? i + 1 : i - 1) : i, a = p[j * 3], b = p[j * 3 + 1], c = p[j * 3 + 2], x = e[0] * a + e[3] * b + e[6] * c, y = e[1] * a + e[4] * b + e[7] * c, z = e[2] * a + e[5] * b + e[8] * c, l = (Math.hypot(x, y, z) || 1) * s;
    out[i * 3] = x / l; out[i * 3 + 1] = y / l; out[i * 3 + 2] = z / l;
  }
}

/** What colour a thing is at a point of one of its triangles, in linear light. */
function colours(mesh: any, mats: any[], g: THREE.BufferGeometry): Thing["own"] {
  const uv = g.attributes.uv as any, vc = g.attributes.color as any, n = g.attributes.position.count / 3, which = new Uint8Array(n);
  for (const x of g.groups) for (let t = Math.floor(x.start / 3); t < Math.min(n, (x.start + x.count) / 3); t++) which[t] = x.materialIndex ?? 0;
  const over = mesh.userData.albedo ? new THREE.Color(mesh.userData.albedo) : null, maps = mats.map((m) => (m?.map && !over ? pixels(m.map) : null)), tint = new THREE.Color();
  return (t, b1, b2, out, k) => {
    const m = mats[Math.min(which[t], mats.length - 1)], map = maps[Math.min(which[t], maps.length - 1)], c = over ?? m?.color, i = t * 3, b0 = 1 - b1 - b2;
    let r = c?.r ?? 0.5, gr = c?.g ?? 0.5, b = c?.b ?? 0.5;
    if (vc && m?.vertexColors) { r *= vc.getX(i) * b0 + vc.getX(i + 1) * b1 + vc.getX(i + 2) * b2; gr *= vc.getY(i) * b0 + vc.getY(i + 1) * b1 + vc.getY(i + 2) * b2; b *= vc.getZ(i) * b0 + vc.getZ(i + 1) * b1 + vc.getZ(i + 2) * b2; }
    if (map && uv) { const v = map(uv.getX(i) * b0 + uv.getX(i + 1) * b1 + uv.getX(i + 2) * b2, uv.getY(i) * b0 + uv.getY(i + 1) * b1 + uv.getY(i + 2) * b2); r *= v[0]; gr *= v[1]; b *= v[2]; }
    if (mesh.instanceColor) { mesh.getColorAt(k, tint); r *= tint.r; gr *= tint.g; b *= tint.b; }
    out[0] = r; out[1] = gr; out[2] = b;
  };
}
/** A picture small, to look colours up in. */
function pixels(map: THREE.Texture): ((u: number, v: number) => number[]) | null {
  const im = map.image as any;
  if (!im?.width) return null;
  const w = Math.min(256, im.width), h = Math.min(256, im.height);
  let d: ArrayLike<number>;
  try { const c = canvasOf(w, h), g = c.getContext("2d", { willReadFrequently: true })!; g.drawImage(im, 0, 0, w, h); d = g.getImageData(0, 0, w, h).data; } catch { return null; }
  const srgb = map.colorSpace === THREE.SRGBColorSpace, table = Float32Array.from({ length: 256 }, (_, i) => { const x = i / 255; return srgb ? (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4) : x; }), at = new THREE.Vector2(), out = [0, 0, 0];
  map.updateMatrix();
  return (u, v) => { map.transformUv(at.set(u, v)); const o = (Math.min(h - 1, Math.max(0, Math.floor(at.y * h))) * w + Math.min(w - 1, Math.max(0, Math.floor(at.x * w)))) * 4; out[0] = table[d[o]]; out[1] = table[d[o + 1]]; out[2] = table[d[o + 2]]; return out; };
}

// ---- its surface on a sheet

interface Surface { w: number; h: number; scale: number; charts: number; /** six numbers each, see trace.ts */ records: Uint32Array; /** 8 per chart */ frames: Float32Array; spot: Float32Array<ArrayBuffer>; kind: Uint32Array<ArrayBuffer>; cell: Int32Array }

function unwrap(things: Thing[], layer: { camera: THREE.Camera; flat: boolean }, asked: number, most: number, full: number, low: number): Surface {
  // how many texels a unit deserves where it is: as the camera sees it now, within limits, for it may go nearer later
  const cam = layer.camera as THREE.PerspectiveCamera, eye = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld), box = new THREE.Box3();
  cam.updateMatrixWorld(true); eye.setFromMatrixPosition(cam.matrixWorld);
  const made = things.map((t) => {
    const n = t.n, p = new Float32Array(n * 9 * (t.both ? 2 : 1)), nrm = new Float32Array(p.length);
    corners(t, t.at[0], p, 0); normals(t, t.at[0], nrm);
    // the back of a leaf or a cloth is a surface too
    if (t.both) for (let i = 0; i < n * 3; i++) { const j = i % 3 ? (i % 3 === 1 ? i + 1 : i - 1) : i; for (let a = 0; a < 3; a++) { p[(n * 3 + i) * 3 + a] = p[j * 3 + a]; nrm[(n * 3 + i) * 3 + a] = -nrm[j * 3 + a]; } }
    for (let i = 0; i < n * 9; i += 9) box.expandByPoint(new THREE.Vector3(p[i], p[i + 1], p[i + 2]));
    return { t, p, nrm, charts: chartsOf(p, nrm) };
  });
  for (const t of things) for (const m of t.at) box.expandByPoint(new THREE.Vector3().setFromMatrixPosition(m));
  const mid = box.getCenter(new THREE.Vector3()), px = layer.flat || !cam.isPerspectiveCamera ? null : 270 / Math.tan((cam.fov * Math.PI) / 360), usual = px ? px / Math.max(1e-6, mid.distanceTo(eye)) : 1;
  const near = (x: number, y: number, z: number) => (px ? Math.min(usual * 2, Math.max(usual * 0.5, px / Math.max(1e-6, Math.hypot(x - eye.x, y - eye.y, z - eye.z)))) : 1);
  const dense = made.map(({ t, p, charts: c }) => {
    const d = new Float32Array(c.n), k = asked * (Number(t.mesh.userData.texels) || 1);
    if (t.at.length > 1) { let s = 0; for (const m of t.at) s += near(m.elements[12], m.elements[13], m.elements[14]); d.fill((s / t.at.length) * k); return d; }
    for (let i = 0; i < c.n; i++) { let x = 0, y = 0, z = 0, j = 0; for (let q = c.start[i]; q < c.start[i + 1]; q++) { const o = c.list[q] * 9; x += p[o] + p[o + 3] + p[o + 6]; y += p[o + 1] + p[o + 4] + p[o + 7]; z += p[o + 2] + p[o + 5] + p[o + 8]; j += 3; } d[i] = near(x / j, y / j, z / j) * k; }
    return d;
  });

  // the largest scale at which everything finds room
  const room = Math.min(most, Math.floor((112 * 1024 * 1024) / 4 / (full + low / 4)));
  const need = (g: number) => { let s = 0; made.forEach(({ t, charts: c }, i) => { let a = 0; for (let k = 0; k < c.n; k++) { const z = sized(c.size[k * 2], c.size[k * 2 + 1], dense[i][k] * g); a += z.cw * z.ch; } s += a * t.at.length; }); return s * CELL * CELL; };
  let scale = 1;
  if (need(1) > room * 0.92) { let a = 0, b = 1; for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if (need(m) > room * 0.92) b = m; else a = m; } scale = a; }
  const side = room > 1 << 20 ? 2048 : need(scale) < 200_000 ? 512 : 1024, GW = side / CELL, GH = Math.floor(room / side / CELL);
  for (let round = 0; ; round++) {
    const out = lay(made, dense, scale, GW, GH);
    if (out) return write(made, out, side, scale);
    if (round > 40) throw new Error("kit.light: too many small surfaces for one sheet; use fewer or larger pieces");
    scale *= 0.95;
  }
}

interface Laid { at: Float32Array; ku: Float32Array; kv: Float32Array; /** where each place of the thing begins, in cells */ x: number[]; y: number[]; /** size in cells, for things that stand at several places */ w: number; h: number; ox: Float32Array; oy: Float32Array; /** each chart's cells */ cw: Int32Array; ch: Int32Array }
type Made = { t: Thing; p: Float32Array; nrm: Float32Array; charts: Charts };
function lay(made: Made[], dense: Float32Array[], scale: number, GW: number, GH: number): { laid: Laid[]; h: number } | null {
  const pieces: Piece[] = [], from: number[] = [], laid: Laid[] = [];
  for (const [i, { t, charts: c }] of made.entries()) {
    const l: Laid = { at: new Float32Array(c.uv.length), ku: new Float32Array(c.n), kv: new Float32Array(c.n), x: [], y: [], w: 0, h: 0, ox: new Float32Array(c.n), oy: new Float32Array(c.n), cw: new Int32Array(c.n), ch: new Int32Array(c.n) }, own: Piece[] = [];
    for (let k = 0; k < c.n; k++) {
      const s = sized(c.size[k * 2], c.size[k * 2 + 1], dense[i][k] * scale), dx = (s.cw * CELL - c.size[k * 2] * s.ku) / 2, dy = (s.ch * CELL - c.size[k * 2 + 1] * s.kv) / 2;
      l.ku[k] = s.ku; l.kv[k] = s.kv; l.cw[k] = s.cw; l.ch[k] = s.ch;
      for (let q = c.start[k]; q < c.start[k + 1]; q++) for (let j = c.list[q] * 6, e = j + 6; j < e; j += 2) { l.at[j] = c.uv[j] * s.ku + dx; l.at[j + 1] = c.uv[j + 1] * s.kv + dy; }
      own.push({ w: s.cw, h: s.ch, mask: maskOf(l.at, c.list, c.start[k], c.start[k + 1], s.cw, s.ch) });
    }
    from.push(pieces.length); laid.push(l);
    if (t.at.length === 1) { pieces.push(...own); continue; }
    // the same sheet for every place it stands at
    let cells = 0, wide = 1; for (const o of own) { cells += o.w * o.h; wide = Math.max(wide, o.w); }
    let best: { w: number; h: number; x: Int32Array; y: Int32Array } | null = null;
    for (let w = Math.max(wide, Math.ceil(Math.sqrt(cells))); w <= Math.max(wide, Math.ceil(Math.sqrt(cells) * 1.6) + 1); w++) { const r = pack(own, w, cells + 64); if (r && (!best || w * r.h < best.w * best.h)) best = { w, h: r.h, x: r.x, y: r.y }; }
    if (!best) return null;
    l.w = best.w; l.h = best.h; for (let k = 0; k < c.n; k++) { l.ox[k] = best.x[k]; l.oy[k] = best.y[k]; }
    for (let k = 0; k < t.at.length; k++) pieces.push({ w: best.w, h: best.h, mask: null });
  }
  const r = pack(pieces, GW, GH);
  if (!r) return null;
  for (const [i, { t, charts: c }] of made.entries()) {
    const l = laid[i], f = from[i];
    if (t.at.length === 1) { for (let k = 0; k < c.n; k++) { l.ox[k] = r.x[f + k]; l.oy[k] = r.y[f + k]; } l.x.push(0); l.y.push(0); }
    else for (let k = 0; k < t.at.length; k++) { l.x.push(r.x[f + k]); l.y.push(r.y[f + k]); }
    for (let k = 0; k < c.n; k++) for (let q = c.start[k]; q < c.start[k + 1]; q++) for (let j = c.list[q] * 6, e = j + 6; j < e; j += 2) { l.at[j] += l.ox[k] * CELL; l.at[j + 1] += l.oy[k] * CELL; }
  }
  return { laid, h: r.h };
}

const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
const packed = (x: number, y: number, z: number) => {
  const s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; let a = x / s, b = y / s;
  if (z < 0) { const c = (1 - Math.abs(b)) * (a >= 0 ? 1 : -1), d = (1 - Math.abs(a)) * (b >= 0 ? 1 : -1); a = c; b = d; }
  return ((Math.round(a * 32767) & 0xffff) | (Math.round(b * 32767) << 16)) >>> 0;
};
const half16 = (x: number, y: number) => (Math.max(0, Math.min(65535, Math.round(x * 16))) | (Math.max(0, Math.min(65535, Math.round(y * 16))) << 16)) >>> 0;

function write(made: Made[], { laid, h }: { laid: Laid[]; h: number }, W: number, scale: number): Surface {
  // (even in cells, so that the sheet has a half size, and a multiple of 64 texels high)
  const H = Math.ceil((h * CELL) / 64) * 64, map = texels(W, H), GW = W / CELL, cell = new Int32Array(GW * (H / CELL)).fill(-1), spot = new Float32Array(W * H * 4), bits = new Uint32Array(spot.buffer), kind = new Uint32Array(W * H * 2).fill(0xffffffff);
  const solid = made.reduce((a, { t }) => a + t.n * t.at.length, 0), backs = made.reduce((a, { t }) => a + (t.both ? t.n * t.at.length : 0), 0), records = new Uint32Array((solid + backs) * 6), charts = made.reduce((a, { t, charts: c }) => a + c.n * t.at.length, 0), frames = new Float32Array(charts * 8);
  let chart = 0, back = solid, before = 0;
  const own = new Float32Array(3);
  for (const [i, { t, p, nrm, charts: c }] of made.entries()) {
    const l = laid[i], many = t.at.length > 1, first = many ? { x: l.x[0] * CELL, y: l.y[0] * CELL } : { x: 0, y: 0 };
    const local = many ? l.at.map((v, j) => v + (j & 1 ? first.y : first.x)) : l.at;
    for (let k = 0; k < c.n; k++) raster(local, c.list, c.start[k], c.start[k + 1], map, before);
    const inverse = many ? t.at[0].clone().invert() : null, M = new THREE.Matrix4(), NM = new THREE.Matrix3(), v = new THREE.Vector3();
    for (let k = 0; k < t.at.length; k++) {
      const dx = many ? l.x[k] * CELL : 0, dy = many ? l.y[k] * CELL : 0;
      // from the first place, where everything is known, to this one
      if (many) { M.multiplyMatrices(t.at[k], inverse!); NM.getNormalMatrix(M); }
      const e = M.elements, ne = NM.elements;
      for (let q = 0; q < c.n; q++) {
        const f = c.frame, o = (chart + q) * 8, u = 1 / l.ku[q], w = 1 / l.kv[q];
        for (const [a, s, to] of [[0, u, 0], [3, w, 4]]) { v.set(f[q * 9 + a] * s, f[q * 9 + a + 1] * s, f[q * 9 + a + 2] * s); if (many) { const { x, y, z } = v; v.set(e[0] * x + e[4] * y + e[8] * z, e[1] * x + e[5] * y + e[9] * z, e[2] * x + e[6] * y + e[10] * z); } frames[o + to] = v.x; frames[o + to + 1] = v.y; frames[o + to + 2] = v.z; }
        frames[o + 3] = Math.sqrt(Math.hypot(frames[o], frames[o + 1], frames[o + 2]) * Math.hypot(frames[o + 4], frames[o + 5], frames[o + 6]));
      }
      // records of its triangles, front and back
      for (let s = 0; s < (t.both ? 2 : 1); s++) for (let q = 0; q < t.n; q++) {
        const r = (s ? back + q : t.base + k * t.n + q) * 6, j = (s * t.n + q) * 6, g = c.of[s * t.n + q], ix = [0, 1, 2];
        if (s) { ix[1] = 2; ix[2] = 1; }
        for (let a = 0; a < 3; a++) records[r + a] = half16(l.at[j + ix[a] * 2] + dx, l.at[j + ix[a] * 2 + 1] + dy);
        records[r + 3] = chart + Math.max(0, g);
        records[r + 4] = (t.base + k * t.n + q) | (s ? 0x80000000 : 0);
        records[r + 5] = (t.lamp ? layerOf(t.lamp) + 1 : 0) | (t.both ? 256 | ((s ? t.base + k * t.n + q : back + q) << 9) : 0);
      }
      // its texels
      const area = (x0: number, y0: number, w: number, h: number, only = -1) => {
        for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
          const from = (y + first.y) * W + x + first.x, tri = map.tri[from] - before;
          // (a chart's box may hold others, in the corners it leaves free)
          if (tri < 0 || tri >= c.of.length || (only >= 0 && c.of[tri] !== only)) continue;
          const b1 = map.b1[from], b2 = map.b2[from], b0 = 1 - b1 - b2, o = tri * 9, to = (y + dy) * W + x + dx, side = tri >= t.n ? 1 : 0, tq = tri - side * t.n;
          let nx = nrm[o] * b0 + nrm[o + 3] * b1 + nrm[o + 6] * b2, ny = nrm[o + 1] * b0 + nrm[o + 4] * b1 + nrm[o + 7] * b2, nz = nrm[o + 2] * b0 + nrm[o + 5] * b1 + nrm[o + 8] * b2;
          let X = p[o] * b0 + p[o + 3] * b1 + p[o + 6] * b2, Y = p[o + 1] * b0 + p[o + 4] * b1 + p[o + 7] * b2, Z = p[o + 2] * b0 + p[o + 5] * b1 + p[o + 8] * b2;
          // a round thing of flat pieces: from where the round surface would be, or its pieces would shade themselves
          let sx = 0, sy = 0, sz = 0;
          for (let a = 0; a < 3; a++) { const j = o + a * 3, d = Math.min(0, (X - p[j]) * nrm[j] + (Y - p[j + 1]) * nrm[j + 1] + (Z - p[j + 2]) * nrm[j + 2]), s = -d * (a ? (a > 1 ? b2 : b1) : b0); sx += nrm[j] * s; sy += nrm[j + 1] * s; sz += nrm[j + 2] * s; }
          X += sx; Y += sy; Z += sz;
          if (many) { [X, Y, Z] = [e[0] * X + e[4] * Y + e[8] * Z + e[12], e[1] * X + e[5] * Y + e[9] * Z + e[13], e[2] * X + e[6] * Y + e[10] * Z + e[14]]; [nx, ny, nz] = [ne[0] * nx + ne[3] * ny + ne[6] * nz, ne[1] * nx + ne[4] * ny + ne[7] * nz, ne[2] * nx + ne[5] * ny + ne[8] * nz]; }
          spot[to * 4] = X; spot[to * 4 + 1] = Y; spot[to * 4 + 2] = Z; bits[to * 4 + 3] = packed(nx, ny, nz);
          kind[to * 2] = side ? back + tq : t.base + k * t.n + tq;
          // (the weights belong to the corners as they were turned)
          const turned = t.swap !== (side === 1); t.own(tq, turned ? b2 : b1, turned ? b1 : b2, own, k);
          const s = frames[(chart + c.of[tri]) * 8 + 3], byte = (x: number) => Math.round(Math.sqrt(Math.min(0.95, Math.max(0, x))) * 255);
          kind[to * 2 + 1] = (byte(own[0]) | (byte(own[1]) << 8) | (byte(own[2]) << 16) | (Math.max(0, Math.min(255, Math.round((Math.log2(Math.max(1e-6, s)) + 16) * 8))) << 24)) >>> 0;
        }
      };
      if (many) area(0, 0, l.w * CELL, l.h * CELL); else for (let q = 0; q < c.n; q++) area(l.ox[q] * CELL, l.oy[q] * CELL, l.cw[q] * CELL, l.ch[q] * CELL, q);
      chart += c.n;
      if (t.both) back += t.n;
    }
    before += c.of.length;
    // where the picture looks its light up
    const n = t.n, g = t.shape!, face = (s: number) => { const a = new Float32Array(n * 6); for (let q = 0; q < n * 3; q++) { const swap = t.swap !== (s === 1), j = swap && q % 3 ? (q % 3 === 1 ? q + 1 : q - 1) : q; a[q * 2] = l.at[(s * n * 3 + j) * 2]; a[q * 2 + 1] = l.at[(s * n * 3 + j) * 2 + 1]; } return new THREE.BufferAttribute(a, 2); };
    g.setAttribute("lightUv", face(0)); if (t.both) g.setAttribute("lightBack", face(1));
    if (many) { const a = new Float32Array(t.at.length * 2); for (let k = 0; k < t.at.length; k++) { a[k * 2] = l.x[k] * CELL; a[k * 2 + 1] = l.y[k] * CELL; } g.setAttribute("lightAt", new THREE.InstancedBufferAttribute(a, 2)); }
  }
  // a cell belongs to the chart of whatever texel is in it
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const r = kind[(y * W + x) * 2]; if (r !== 0xffffffff) cell[((y / CELL) | 0) * GW + ((x / CELL) | 0)] = records[r * 6 + 3]; }
  // for the lamps of half size: which of the four small texels around a texel are of the same chart
  const HW = W / 2, HH = H / 2, small = new Int32Array(HW * HH).fill(-1);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const r = kind[(y * W + x) * 2]; if (r !== 0xffffffff) small[(y >> 1) * HW + (x >> 1)] = records[r * 6 + 3]; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 2, r = kind[o];
    if (r === 0xffffffff) continue;
    const c = records[r * 6 + 3], x0 = (x + 1) >> 1, y0 = (y + 1) >> 1;
    let ok = 0;
    for (let k = 0; k < 4; k++) { const a = x0 + (k & 1) - 1, b = y0 + (k >> 1) - 1; if (a >= 0 && b >= 0 && a < HW && b < HH && small[b * HW + a] === c) ok |= 1 << k; }
    kind[o] = (r | (ok << 24)) >>> 0;
  }
  return { w: W, h: H, scale, charts, records, frames, spot, kind, cell };
}
const layerOf = (g: Group) => g.first;

/** Every texel that is used, cell by cell in no order one could see, and of each cell the one nearest to its middle. */
function listed(s: Surface, fine: number[], coarse: number[]) {
  const GW = s.w / CELL, n = s.cell.length, order: number[] = [];
  for (let i = 0; i < n; i++) if (s.cell[i] >= 0) order.push(i);
  let seed = 9; for (let i = order.length - 1; i > 0; i--) { seed = (seed * 16807) % 2147483647; const j = seed % (i + 1); [order[i], order[j]] = [order[j], order[i]]; }
  for (const c of order) {
    let best = 99, at = -1;
    for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) { const o = (((c / GW) | 0) * CELL + y) * s.w + (c % GW) * CELL + x; if (s.kind[o * 2] === 0xffffffff) continue; fine.push(o); const d = (x - 1.4) ** 2 + (y - 1.6) ** 2; if (d < best) { best = d; at = o; } }
    coarse.push(at);
  }
}

// ---- lamps

function sky(v: string | string[]): string {
  if (typeof v === "string") return v;
  const c = (s: string) => { const x = new THREE.Color(s), f = (l: number) => (l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055); return `vec3f(${[x.r, x.g, x.b].map((l) => f(l).toFixed(5)).join(", ")})`; };
  const [top, rim = v[0]] = v, under = v[2] ? c(v[2]) : `${c(rim)} * 0.35`;
  return `return mix(mix(${c(rim)}, ${c(top)}, pow(max(d.y, 0.0), 0.55)), ${under}, smoothstep(0.0, 0.12, -d.y));`;
}
/** A lamp or station for the shader: what it is, and the balls or triangles it consists of. */
function head(g: Group, k: number, items: number, balls: number[], things: Thing[], p: Float32Array): number[] {
  const l = g.lamp as any, power = l.power ?? 1, first = items + balls.length / 4;
  if (l.sky) return [KIND.sky, 0, 0, power, 0, 0, 0, 0];
  if (l.sun) { const d = new THREE.Vector3(...(l.sun as V3)).normalize(); return [KIND.sun, 0, 0, power, d.x, d.y, d.z, 1 - Math.cos(Math.min(1.5, Math.max(1e-4, l.soft ?? 0.02)))]; }
  if (l.mesh) {
    const t = things.find((t) => t.lamp === g)!, n = t.n * t.at.length, areas: number[] = [], all: number[] = [];
    let sum = 0;
    for (let i = 0; i < n; i++) { const o = (t.base + i) * 9, e = [3, 4, 5].map((a) => p[o + a] - p[o + a - 3]), f = [6, 7, 8].map((a) => p[o + a] - p[o + a - 6]); areas.push((sum += Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]) / 2)); all.push(p[o], p[o + 1], p[o + 2], 0, ...e, t.both ? 1 : 0, ...f, 0); }
    if (!(sum > 0)) throw new Error(`kit.light: the mesh of "${g.name}" has no surface`);
    areas.forEach((a, i) => (all[i * 12 + 3] = a / sum));
    for (const x of all) balls.push(x);
    return [KIND.mesh, first, n, power, 0, 0, 0, sum * (t.both ? 2 : 1)];
  }
  const list: V3[] = l.way ? [l.way[k]] : Array.isArray(l.at[0]) ? l.at : [l.at], r = l.r;
  if (!(r > 0)) throw new Error(`kit.light: the lamp "${g.name}" needs a radius r`);
  list.forEach((c, i) => {
    if (!c || c.length < 3 || !c.every(Number.isFinite)) throw new Error(`kit.light: a place of "${g.name}" is not [x, y, z]`);
    const a = l.aim ? new THREE.Vector3(...(Array.isArray(l.aim[0]) ? l.aim[l.way ? k : i] ?? l.aim[0] : l.aim)).normalize() : null;
    balls.push(c[0], c[1], c[2], r, a?.x ?? 0, a?.y ?? 0, a?.z ?? 0, a ? Math.cos(((l.cone ?? 30) * Math.PI) / 180) : -2);
  });
  return [KIND.round, first, list.length, power, 0, 0, 0, 0];
}

// ---- the work on the GPU

interface Step { list: "coarse" | "fine"; rays: number; turn: number; seq: number; blend: number; sure: boolean }
class Gpu {
  private readonly device: GPUDevice; private readonly buffers: Record<string, GPUBuffer> = {};
  private readonly pipes: Record<string, GPUComputePipeline> = {}; private up = false; private gone = false;
  private trace!: GPUBindGroup; private mixes!: GPUBindGroup[];
  private readonly steps: Step[] = []; private step = 0; private at = 0;
  private clean = 0; private since = 99; private tidy = 0; private lent = false;
  /** ms for a texel of the step's kind and 8 rays, as measured */
  private readonly cost = { coarse: 0.00012, fine: 0.00003 }; private readonly clocks: { set: GPUQuerySet; to: GPUBuffer; read: GPUBuffer; busy: boolean }[] = []; private readonly timed: boolean; private waiting = 0;

  private readonly light: Light; private readonly renderer: THREE.WebGPURenderer;
  constructor(light: Light, renderer: THREE.WebGPURenderer, tables: { geo: Float32Array<ArrayBuffer>; idx: Uint32Array<ArrayBuffer>; spot: Float32Array<ArrayBuffer>; kind: Uint32Array<ArrayBuffer> }, fail: (e: Error) => void) {
    this.light = light; this.renderer = renderer;
    const d = (this.device = (renderer.backend as any).device as GPUDevice), { w, h, full, low } = light.plan, N = w * h, U = { STORAGE: 128, DST: 8, SRC: 4, UNIFORM: 64 };
    renderer.initTexture(light.texture);
    const buffer = (name: string, size: number, usage: number, data?: ArrayBufferView<ArrayBuffer>) => { const b = d.createBuffer({ size: Math.max(16, Math.ceil(size / 4) * 4), usage }); this.buffers[name] = b; light.stats.bytes += b.size; if (data) d.queue.writeBuffer(b, 0, data as any); return b; };
    for (const n of ["geo", "idx", "spot", "kind"] as const) buffer(n, tables[n].byteLength, U.STORAGE | U.DST, tables[n]);
    buffer("full", N * full * 4, U.STORAGE | U.SRC); buffer("low", Math.max(16, (N / 4) * low * 4), U.STORAGE | U.SRC); buffer("seen", N * 4, U.STORAGE | U.SRC);
    buffer("a", N * 8 * 1.25, U.STORAGE); buffer("b", N * 8 * 1.25, U.STORAGE);
    buffer("work", 32, U.UNIFORM | U.DST); buffer("show", 32 + MOST * 16, U.UNIFORM | U.DST);
    light.stats.bytes += N * 8;
    const P = light.work.paths, turns = Math.ceil(P / RAYS);
    let turn = 0, seq = 0;
    const add = (list: Step["list"], rays: number, blend: number, sure = false) => { this.steps.push({ list, rays, turn, seq, blend, sure }); turn++; seq += rays; };
    for (let i = 0; i < COARSE.quick; i++) add("coarse", COARSE.rays, 1);
    for (let i = 0; i < COARSE.slow; i++) add("coarse", COARSE.more, 1 / (i + 1));
    turn = 0; seq = 0;
    // what the coarse ones found counts as a few rays, and the first look at each lamp is at its middle
    for (let i = 0; i < turns; i++) add("fine", RAYS, RAYS / (seq + RAYS + 4), i === 0);
    this.timed = d.features.has("timestamp-query");
    void this.compile().then(() => (this.up = true), (e) => { if (!this.gone) fail(e instanceof Error ? e : new Error(String(e))); });
  }

  private async compile() {
    const d = this.device, B = this.buffers, b = (binding: number, type: GPUBufferBindingType): GPUBindGroupLayoutEntry => ({ binding, visibility: 4, buffer: { type } });
    const lt = d.createBindGroupLayout({ entries: [b(0, "uniform"), b(1, "read-only-storage"), b(2, "read-only-storage"), b(3, "read-only-storage"), b(4, "read-only-storage"), b(5, "storage"), b(6, "storage"), b(7, "storage")] });
    const lm = d.createBindGroupLayout({ entries: [b(0, "uniform"), b(1, "read-only-storage"), b(2, "read-only-storage"), b(3, "read-only-storage"), b(4, "storage"), b(5, "storage"), b(6, "storage"), b(7, "read-only-storage"), b(8, "storage"), { binding: 9, visibility: 4, storageTexture: { access: "write-only", format: "rgba16float" } }] });
    const bind = (layout: GPUBindGroupLayout, list: (GPUBuffer | GPUTextureView)[]) => d.createBindGroup({ layout, entries: list.map((x, binding) => ({ binding, resource: "size" in x ? { buffer: x as GPUBuffer } : (x as GPUTextureView) })) });
    this.trace = bind(lt, [B.work, B.geo, B.idx, B.spot, B.kind, B.full, B.low, B.seen]);
    const view = ((this.renderer.backend as any).get(this.light.texture).texture as GPUTexture).createView();
    // from a to b, and from b to a
    this.mixes = [[B.a, B.b], [B.b, B.a]].map(([from, to]) => bind(lm, [B.show, B.idx, B.spot, B.kind, B.full, B.low, B.seen, from, to, view]));
    const code = async (name: string, code: string) => { const m = d.createShaderModule({ label: `light ${name}`, code }); const info = await (m as any).getCompilationInfo?.(); const bad = info?.messages?.find((x: any) => x.type === "error"); if (bad) throw new Error(`kit.light: ${name}, line ${bad.lineNum}: ${bad.message}\n${code.split("\n")[bad.lineNum - 1] ?? ""}`); return m; };
    const [mt, mm] = await Promise.all([code("tracer", tracer(this.light.plan)), code("mixer", mixer(this.light.plan))]);
    const pt = d.createPipelineLayout({ bindGroupLayouts: [lt] }), pm = d.createPipelineLayout({ bindGroupLayouts: [lm] });
    await Promise.all([["gather", mt, pt], ...["lend", "lows", "blended", "straight", "clean", "handed", "kept"].map((n) => [n, mm, pm])].map(async ([n, module, layout]) => { this.pipes[n as string] = await d.createComputePipelineAsync({ layout: layout as GPUPipelineLayout, compute: { module: module as GPUShaderModule, entryPoint: n as string } }); }));
    if (this.timed) for (let i = 0; i < 4; i++) this.clocks.push({ set: d.createQuerySet({ type: "timestamp", count: 2 }), to: d.createBuffer({ size: 16, usage: 512 | 4 }), read: d.createBuffer({ size: 16, usage: 1 | 8 }), busy: false });
  }

  frame(budget: number) {
    const { light } = this;
    if (!this.up || this.gone) return;
    const t0 = performance.now(), stale = light.work.stale(), done = this.step >= this.steps.length;
    light.stats.frames++;
    if (done && light.ready >= 1) { if (stale) this.show(0); light.stats.busy = performance.now() - t0; return; }
    if (done) return this.finish(stale, budget);
    let left = budget;
    // the picture follows a few times a second, or at once when the lamps change
    if (stale || this.since > 7) { left -= this.mixing; this.since = 0; this.clean = 1; } else { this.since++; this.clean = 0; }
    const clock = this.clocks.find((c) => !c.busy);
    let first = true, spent = 0;
    for (let i = 0; i < 6 && left > 0.2 && this.step < this.steps.length; i++) {
      const s = this.steps[this.step], coarse = s.list === "coarse", list = light.work.lists, all = coarse ? list.cells : list.n, each = this.cost[s.list] * (s.rays / RAYS), n = Math.min(all - this.at, Math.max(2048, Math.floor(left / each / 64) * 64));
      this.gather(s, (coarse ? list.coarse : list.fine) + this.at, n, first ? clock : undefined, each);
      first = false; left -= n * each; spent += n * s.rays; this.at += n;
      if (this.at >= all) { this.at = 0; this.step++; }
      // one measured piece a frame is enough while pieces are cut off by the end of a round
      if (!coarse && i) break;
    }
    light.stats.rays += spent;
    const s = this.steps[Math.min(this.step, this.steps.length - 1)], whole = this.steps.length - COARSE.quick - COARSE.slow;
    light.ready = Math.min(0.99, s.list === "coarse" ? (0.05 * this.step) / (COARSE.quick + COARSE.slow) : 0.05 + (0.94 * (this.step - COARSE.quick - COARSE.slow + this.at / light.work.lists.n)) / whole);
    // (nothing to be seen of the first round until it is through)
    if (this.clean && this.step) this.show(s.list === "coarse" ? 24 : 16 + s.seq);
    light.stats.busy = performance.now() - t0;
  }
  private mixing = 1.5;

  private gather(s: Step, first: number, n: number, clock: Gpu["clocks"][number] | undefined, each: number) {
    const d = this.device, u = new ArrayBuffer(32), i = new Uint32Array(u), f = new Float32Array(u);
    i.set([first, n, s.rays, s.turn, s.seq]); f[5] = s.blend; i[6] = s.sure ? 1 : 0; i[7] = s.list === "coarse" ? 1 : 0;
    d.queue.writeBuffer(this.buffers.work, 0, u);
    const e = d.createCommandEncoder(), p = e.beginComputePass(clock ? { timestampWrites: { querySet: clock.set, beginningOfPassWriteIndex: 0, endOfPassWriteIndex: 1 } } : undefined);
    p.setPipeline(this.pipes.gather); p.setBindGroup(0, this.trace); p.dispatchWorkgroups(Math.ceil(n / 64)); p.end();
    if (clock) { e.resolveQuerySet(clock.set, 0, 2, clock.to, 0); e.copyBufferToBuffer(clock.to, 0, clock.read, 0, 16); clock.busy = true; }
    d.queue.submit([e.finish()]);
    // (a small piece says little: beginning and ending take a good part of a millisecond by themselves)
    const learn = (ms: number) => { if (!(ms > 0) || this.gone) return; this.light.stats.gpu += ms; if (n < 8192 && ms < 3) return; const k = (Math.max(ms * 0.3, ms - 0.4) / n) * (RAYS / s.rays); this.cost[s.list] += (k - this.cost[s.list]) * (k > this.cost[s.list] ? 0.6 : 0.3); };
    if (clock) clock.read.mapAsync(1).then(() => { const t = new BigUint64Array(clock.read.getMappedRange().slice(0)); clock.read.unmap(); clock.busy = false; learn(Number(t[1] - t[0]) / 1e6); }, () => { /* it is going away */ });
    else if (!this.timed && !this.waiting) {
      // no clock on this GPU: from handing it over until it is done, which counts whatever else was waiting there too
      this.waiting = performance.now();
      this.device.queue.onSubmittedWorkDone().then(() => { const ms = performance.now() - this.waiting; this.waiting = 0; learn(Math.min(ms, n * each * 1.6) * (ms < 14 ? 0.75 : 1)); }, () => { /* gone */ });
    }
  }

  /** Mixes the lamps; `rays`: how many each texel has seen, 0 when it is finished. */
  private show(rays: number) {
    const { light } = this, a = light.work.weights(false), b = light.work.weights(true);
    if (rays && !this.lent) { this.run("lend", 0, {}); this.lent = light.work.lists.n > 0 && rays > 48; }
    this.mixed(a, b, rays ? Math.min(1.2, 5 / Math.sqrt(rays)) : 0, rays ? (rays < 200 ? 3 : 2) : 0);
  }
  private mixed(a: number[], b: number[], noise: number, rounds: number, layer = -1) {
    const w = { full: a.length / 4, low: b.length / 4, w: [...a, ...b], noise };
    if (b.length) this.run("lows", 0, w);
    if (!rounds) { this.run("straight", 1, w); return; }
    // the small lamps lie behind b; the mixed picture goes to a, and to and fro from there
    this.run("blended", 1, w);
    let side = 0;
    for (let i = 0; i < rounds; i++) { this.run("clean", side, { ...w, step: 1 << (rounds - 1 - i) }); side ^= 1; }
    this.run(layer < 0 ? "handed" : "kept", side, { ...w, layer });
  }
  private run(name: string, side: number, o: { full?: number; low?: number; w?: number[]; step?: number; noise?: number; layer?: number }) {
    const d = this.device, { fine, n } = this.light.work.lists, u = new ArrayBuffer(32 + MOST * 16), i = new Uint32Array(u), f = new Float32Array(u);
    i.set([n, fine, o.full ?? 0, o.low ?? 0, o.step ?? 1]); f[5] = o.noise ?? 0; i[6] = Math.max(0, o.layer ?? 0); f.set(o.w ?? [], 8);
    d.queue.writeBuffer(this.buffers.show, 0, u);
    const e = d.createCommandEncoder(), p = e.beginComputePass();
    p.setPipeline(this.pipes[name]); p.setBindGroup(0, this.mixes[side]);
    if (name === "lows") p.dispatchWorkgroups(Math.ceil(this.light.plan.w / 16), Math.ceil(this.light.plan.h / 16)); else p.dispatchWorkgroups(Math.ceil(n / 64));
    p.end(); d.queue.submit([e.finish()]);
  }

  /** The last grain out of each lamp by itself, one a frame; then what is only needed while working is thrown away. */
  private finish(stale: boolean, budget: number) {
    const { light } = this;
    if (!this.tidy) { this.run("lend", 0, {}); this.lent = true; }
    for (let k = 0; k < Math.max(1, Math.floor(budget / 4)) && this.tidy < light.plan.full; k++) this.mixed([1, 1, 1, this.tidy++], [], 4 / Math.sqrt(light.work.paths), 2, this.tidy - 1);
    if (this.tidy < light.plan.full) { if (stale) this.show(light.work.paths); return; }
    this.show(0); light.ready = 1;
  }

  async settled() { await this.device.queue.onSubmittedWorkDone(); }
  async sheet(low: boolean, layer: number): Promise<Float32Array> {
    const from = low ? this.buffers.low : this.buffers.full, L = low ? this.light.plan.low : this.light.plan.full, to = this.device.createBuffer({ size: from.size, usage: 1 | 8 }), e = this.device.createCommandEncoder();
    e.copyBufferToBuffer(from, 0, to, 0, from.size); this.device.queue.submit([e.finish()]);
    await to.mapAsync(1);
    const u = new Uint32Array(to.getMappedRange()), n = Math.floor(u.length / L), out = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const v = u[i * L + layer], k = 2 ** ((v >>> 27) - 24); out[i * 3] = (v & 511) * k; out[i * 3 + 1] = ((v >>> 9) & 511) * k; out[i * 3 + 2] = ((v >>> 18) & 511) * k; }
    to.unmap(); to.destroy();
    return out;
  }
  async picture(): Promise<Float32Array> {
    const { w, h } = this.light.plan, row = Math.ceil((w * 8) / 256) * 256, to = this.device.createBuffer({ size: row * h, usage: 1 | 8 }), e = this.device.createCommandEncoder();
    e.copyTextureToBuffer({ texture: (this.renderer.backend as any).get(this.light.texture).texture }, { buffer: to, bytesPerRow: row }, [w, h]); this.device.queue.submit([e.finish()]);
    await to.mapAsync(1);
    const u = new Uint16Array(to.getMappedRange()), out = new Float32Array(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w * 4; x++) out[y * w * 4 + x] = THREE.DataUtils.fromHalfFloat(u[(y * row) / 2 + x]);
    to.unmap(); to.destroy();
    return out;
  }
  dispose() { this.gone = true; for (const b of Object.values(this.buffers)) b.destroy(); for (const c of this.clocks) { c.set.destroy(); c.to.destroy(); c.read.destroy(); } }
}
