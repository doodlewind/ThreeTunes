// The room Orgel shows its themes in: one plain panel with a seamless backdrop, like a product on a sweep of paper
// under a soft light. The backdrop takes a breath of the theme's own colour. Drawn on the canvas under the theme,
// because the page's own elements lie over the canvas. The player has no room: it stands on the desktop.
import * as THREE from "three/webgpu";
import * as TSL from "three/tsl";
import { withHelpers } from "../stage/wgsl.ts";

/** px of the 960 × 540 stage, from the top left */
export const PANEL = { x: 18, y: 12, w: 924, h: 506 }, FLOOR = 414, MIDDLE = 634;

const CODE = withHelpers(`
fn room(uv: vec2f, open: f32, tint: vec3f, thing: vec4f) -> vec4f {
  let p = vec2f(uv.x * 960.0, uv.y * 540.0);
  let mid = vec2f(480.0, 265.0); let size = vec2f(462.0, 253.0) * (0.975 + 0.025 * open);
  let d = sdBox(p - mid, size, 22.0);
  let away = max(sdBox(p - mid - vec2f(0.0, 5.0), size, 24.0), 0.0);
  var c = vec4f(vec3f(0.05, 0.05, 0.06), 0.20 * exp(-away * away / 120.0) + 0.10 * exp(-away * 0.45));

  let high = mix(vec3f(0.968, 0.966, 0.960), tint, 0.05); let low = mix(vec3f(0.850, 0.846, 0.838), tint, 0.17);
  // the wall darkens downwards, bends without an edge, and the floor comes towards us into the light
  var col = mix(high, low, smoothstep(0.0, 1.0, (p.y - 10.0) / 400.0));
  col = mix(col, mix(high, low, 0.32), smoothstep(-34.0, 104.0, p.y - ${FLOOR}.0));
  // one soft lamp from the upper left
  let q = (p - vec2f(thing.x - 60.0, 190.0)) / vec2f(420.0, 270.0);
  col += (vec3f(1.0) - col) * 0.62 * exp(-dot(q, q) * 1.5);
  // what stands there touches the floor
  let s = (p - vec2f(thing.x, ${FLOOR}.0 + 2.0)) / vec2f(max(thing.y, 1.0), 1.0);
  let near = exp(-pow(abs(s.x), 4.0) * 1.1) * exp(-pow(s.y / select(4.0, 9.0, s.y > 0.0), 2.0));
  let wide = exp(-s.x * s.x * 1.1) * exp(-pow((s.y - 8.0) / 24.0, 2.0));
  col *= 1.0 - thing.z * (0.26 * near + 0.13 * wide);
  // the edge
  col += 0.05 * smoothstep(-1.6, -0.4, d) * smoothstep(0.35, 0.0, uv.y) - 0.05 * smoothstep(-1.2, 0.0, d) * uv.y;
  col += (hash21(p * 3.7) - 0.5) / 180.0;
  c = over(c, vec4f(clamp(col, vec3f(0.0), vec3f(1.0)), inside(d)));
  c.a *= smoothstep(0.0, 1.0, open);
  return vec4f(c.rgb * c.a, c.a);
}`);

type RGB = [number, number, number];
const rgb = (hex: string): RGB => { const n = parseInt(hex.replace("#", "").slice(0, 6), 16) || 0; return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
/** The colour a theme is remembered by: the most vivid of its palette. */
export function tintOf(palette: readonly string[]): RGB {
  let best: RGB = [0.6, 0.6, 0.6], most = 0.02;
  for (const h of palette) { const c = rgb(h), v = (Math.max(...c) - Math.min(...c)) * (0.5 + 0.5 * Math.max(...c)); if (v > most) { most = v; best = c; } }
  return best;
}
/** The same backdrop as a CSS background, for the small ones. */
export function backdrop(palette: readonly string[]): string {
  const t = tintOf(palette), mix = (base: number, k: number) => `rgb(${t.map((v) => Math.round(255 * (base + (v - base) * k))).join(" ")})`;
  return `radial-gradient(90% 80% at 46% 26%,${mix(1, 0.05)},transparent),linear-gradient(${mix(0.95, 0.09)},${mix(0.83, 0.27)})`;
}

export class Room {
  /** 0..1: how much of it is there */
  open = 0;
  private readonly tint: RGB = [0.6, 0.6, 0.6]; private readonly thing = [MIDDLE, 200, 0];
  private readonly quad: THREE.QuadMesh; private readonly u: { open: any; tint: any; thing: any };
  constructor() {
    const T = TSL as any, m = new THREE.NodeMaterial(), at = CODE.indexOf("fn room");
    this.u = { open: T.uniform(0), tint: T.uniform(new THREE.Vector3()), thing: T.uniform(new THREE.Vector4()) };
    m.depthTest = false; m.depthWrite = false; m.transparent = true;
    m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
    m.fragmentNode = T.wgslFn(CODE.slice(at))({ uv: T.uv(), ...this.u });
    this.quad = new THREE.QuadMesh(m);
  }
  /** Towards what should be there; `thing`: middle and half width of what stands on the floor, null for nothing. */
  step(open: boolean, palette: readonly string[] | null, thing: { x: number; half: number } | null, dt: number) {
    const k = 1 - Math.exp(-dt / 0.11), slow = 1 - Math.exp(-dt / 0.3), first = !this.open;
    this.open += ((open ? 1 : 0) - this.open) * k;
    if (Math.abs((open ? 1 : 0) - this.open) < 0.004) this.open = open ? 1 : 0;
    const t = tintOf(palette ?? []), to = [thing?.x ?? MIDDLE, thing?.half ?? this.thing[1], thing ? 1 : 0];
    for (let i = 0; i < 3; i++) { this.tint[i] += (t[i] - this.tint[i]) * (first ? 1 : slow); this.thing[i] += (to[i] - this.thing[i]) * (first ? 1 : slow); }
  }
  render(r: THREE.WebGPURenderer) {
    if (!this.open) return;
    this.u.open.value = this.open; this.u.tint.value.set(...this.tint); this.u.thing.value.set(this.thing[0], this.thing[1], this.thing[2], 0);
    this.quad.render(r);
  }
}
