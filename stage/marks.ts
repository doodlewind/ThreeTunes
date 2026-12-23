// Marks that stay: paint, ink, pencil, stitches, scratches, snow. A theme lays out all of them once, in order; the
// first k of them have been made by now, and they pile up in a texture with a height, so that light can fall on them.
import * as THREE from "three/webgpu";
import * as TSL from "three/tsl";
import { withHelpers } from "./wgsl.ts";
import { canvasOf } from "./type.ts";

/** One mark: place 0..1 (y up), angle (radians), length and width (shares of the texture's height), tone, seed, load. */
export type Mark = [x: number, y: number, angle: number, length: number, width: number, tone: number, seed: number, load: number];
export interface Marks { texture: THREE.Texture; readonly n: number; show(k: number): void }
export interface PainterOptions { layers?: { n: number; length: number; width: number; detail?: number }[]; seed?: number; gamma?: number; aspect?: number }

/** An oil brush: it lands full and lifts dry, its hairs leave ridges. */
const BRUSH = `fn mark(q: vec2f, tone: f32, seed: f32, load: f32) -> vec4f {
  let v = (q.y - 0.5) * 2.0;
  let sd = seed * 91.0;
  let lane = v * 9.0 + (noise(vec2f(q.x * 3.0, sd)) - 0.5) * 1.2;
  let hair = 0.55 * noise(vec2f(q.x * 2.0 + sd, lane * 2.0)) + 0.45 * noise(vec2f(q.x * 5.0 + sd, lane * 5.0 + 3.0));
  let edge = 1.0 - smoothstep(0.72, 0.98, abs(v) + (hair - 0.5) * 0.35);
  let start = smoothstep(0.0, 0.05 + 0.05 * hair, q.x);
  let dry = smoothstep(load + 0.35, load - 0.35, q.x + (0.5 - hair) * 0.9);
  let a = smoothstep(0.18, 0.55, edge * start * dry);
  let ridge = 0.35 + 0.5 * hair + 0.35 * smoothstep(0.55, 0.85, abs(v)) * edge;
  return vec4f(clamp(tone + (hair - 0.5) * 0.13, 0.0, 1.0), clamp(ridge, 0.0, 1.0), 1.0, a);
}`;

export class MarkSheet implements Marks {
  readonly n: number; readonly texture: THREE.Texture;
  private readonly rt: THREE.RenderTarget; private readonly scene = new THREE.Scene(); private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly mesh: THREE.Mesh; private readonly geometry = new THREE.InstancedBufferGeometry(); private readonly material = new THREE.NodeMaterial();
  private readonly all: Float32Array; private readonly buffer: THREE.InstancedInterleavedBuffer;
  private want = 0; private made = -1;

  constructor(all: Float32Array, w: number, h: number, code = BRUSH) {
    this.all = all; this.n = all.length / 8;
    this.rt = new THREE.RenderTarget(w, h, { depthBuffer: false, type: THREE.UnsignedByteType });
    this.texture = this.rt.texture; this.texture.colorSpace = THREE.NoColorSpace; this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter; this.texture.generateMipmaps = false;
    const g = this.geometry, T = TSL as any;
    g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.buffer = new THREE.InstancedInterleavedBuffer(all.slice(), 8);
    g.setAttribute("markA", new THREE.InterleavedBufferAttribute(this.buffer as any, 4, 0)); g.setAttribute("markB", new THREE.InterleavedBufferAttribute(this.buffer as any, 4, 4));
    const q = T.positionGeometry.xy, A = T.attribute("markA", "vec4"), B = T.attribute("markB", "vec4"), m = this.material;
    m.vertexNode = T.wgslFn(`fn markAt(q: vec2f, a: vec4f, b: vec4f, aspect: f32) -> vec4f {
      let along = (q.x - 0.5) * a.w; let bow = (q.x - 0.5) * (q.x - 0.5) * a.w * (b.z - 0.5) * 0.7; let across = (q.y - 0.5) * b.x * 1.25 + bow;
      let c = cos(a.z); let s = sin(a.z);
      let p = a.xy + vec2f((c * along - s * across) / aspect, s * along + c * across);
      return vec4f(p.x * 2.0 - 1.0, 1.0 - p.y * 2.0, 0.0, 1.0); // sampled with y up
    }`)({ q, a: A, b: B, aspect: T.float(w / h) });
    const src = withHelpers(code);
    m.fragmentNode = T.wgslFn(`fn markInk(q: vec2f, b: vec4f) -> vec4f { let c = mark(q, b.y, b.z, b.w); let a = clamp(c.a, 0.0, 1.0); return vec4f(clamp(c.rgb, vec3f(0.0), vec3f(1.0)) * a, a); }\n${src}`)({ q: T.varying(q), b: T.varying(B) });
    m.transparent = true; m.depthTest = false; m.depthWrite = false; m.side = THREE.DoubleSide;
    m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.scene.add(this.mesh);
  }
  show(k: number) { this.want = Math.max(0, Math.min(this.n, Math.round(k))); }
  /** @internal New marks go on top; going back in the song begins again. */
  render(r: THREE.WebGPURenderer) {
    if (this.want === this.made) return;
    const again = this.made < 0 || this.want < this.made, first = again ? 0 : this.made, k = this.want - first;
    r.setRenderTarget(this.rt);
    if (again) { r.setClearColor(0x000000, 0); r.clear(true, false, false); }
    if (k > 0) {
      (this.buffer.array as Float32Array).set(this.all.subarray(first * 8, this.want * 8), 0);
      this.buffer.clearUpdateRanges(); this.buffer.addUpdateRange(0, k * 8); this.buffer.needsUpdate = true;
      this.geometry.instanceCount = k;
      r.render(this.scene, this.camera);
    }
    r.setRenderTarget(null);
    this.made = this.want;
  }
  dispose() { this.rt.dispose(); this.geometry.dispose(); this.material.dispose(); }
}

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));

/** How a painter would make a picture: big strokes first, along its forms, then smaller ones only where they are needed.
 *  `source`: a picture, or a function that draws one in greys on a canvas of n × n px. Dark is much paint (tone 1). */
export function painter(source: CanvasImageSource | ((g: CanvasRenderingContext2D, n: number) => void), o: PainterOptions = {}): Float32Array {
  const n = 160, c = canvasOf(n, n), g = c.getContext("2d", { willReadFrequently: true })!, layers = o.layers ?? [{ n: 170, length: 0.34, width: 0.105 }, { n: 420, length: 0.19, width: 0.056, detail: 0.05 }, { n: 1100, length: 0.095, width: 0.027, detail: 0.075 }, { n: 2300, length: 0.05, width: 0.0125, detail: 0.1 }];
  if (typeof source === "function") source(g, n); else g.drawImage(source, 0, 0, n, n);
  const d = g.getImageData(0, 0, n, n).data, lum = new Float32Array(n * n), hist = new Uint32Array(256);
  for (let i = 0; i < lum.length; i++) { const v = (0.35 * d[i * 4] + 0.5 * d[i * 4 + 1] + 0.15 * d[i * 4 + 2]) | 0; lum[i] = v; hist[v]++; }
  // stretched between the 3rd and 97th percentile: a pale picture gets as much depth as a dark one
  const at = (q: number) => { let k = 0; for (let v = 0; v < 256; v++) { k += hist[v]; if (k >= q * lum.length) return v; } return 255; }, lo = at(0.03), hi = Math.max(lo + 24, at(0.97));
  const tone = lum.map((v) => clamp(1 - (v - lo) / (hi - lo)) ** (o.gamma ?? 1.12));
  let s = (Math.floor(Math.abs(o.seed ?? 7) * 7919) % 2147483646) + 1;
  const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647), seed = o.seed ?? 7;
  const T = (x: number, y: number) => tone[clamp(Math.floor(y * n), 0, n - 1) * n + clamp(Math.floor(x * n), 0, n - 1)];
  const blur = (x: number, y: number, r: number) => { let v = 0; for (let i = 0; i < 9; i++) v += T(x + ((i % 3) - 1) * r, y + (Math.floor(i / 3) - 1) * r); return v / 9; };
  const out = new Float32Array(layers.reduce((a, l) => a + l.n, 0) * 8);
  let k = 0;
  layers.forEach((l, li) => {
    const batch: number[][] = [], W = l.width, detail = l.detail ?? 0;
    for (let tries = 0; batch.length < l.n; tries++) {
      const x = rand(), y = rand(), gx = blur(x + W, y, W * 0.6) - blur(x - W, y, W * 0.6), gy = blur(x, y + W, W * 0.6) - blur(x, y - W, W * 0.6), edge = Math.hypot(gx, gy);
      if (tries < l.n * 8 && edge < detail * (0.4 + rand())) continue;
      const flow = Math.sin(x * 3.1 + seed) + Math.cos(y * 2.7 - x * 1.4 + seed * 0.7), angle = edge > 0.03 ? Math.atan2(gy, gx) + Math.PI / 2 + (rand() - 0.5) * 0.35 : flow * 0.9 + (rand() - 0.5) * 0.8;
      batch.push([x, 1 - y, -angle, l.length * (0.7 + rand() * 0.7) * (1 - 0.45 * clamp(edge * 2)), W * (0.75 + rand() * 0.5), clamp(blur(x, y, W * 0.35) + (rand() - 0.5) * 0.09), rand(), 0.55 + 0.45 * rand()]);
    }
    // an area, then the next: in the order of a wandering front, not at random
    const wander = li === 0 ? 0.35 : 0.75, key = (b: number[]) => (b[0] * 0.45 + (1 - b[1]) * 0.55) * (1 - wander) + wander * (0.5 + 0.5 * Math.sin(b[0] * 5.3 + li) * Math.cos(b[1] * 4.1 - li * 2)) + rand() * 0.25;
    for (const [, b] of batch.map((b) => [key(b), b] as const).sort((p, q) => p[0] - q[0])) out.set(b, 8 * k++);
  });
  return out;
}
