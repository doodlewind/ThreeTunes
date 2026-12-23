// The furniture Orgel keeps its boxes on: a small shelf of dark cherry wood with two boards, and the sheet of paper a
// song is ordered on. Drawn on the canvas under the theme, on nothing, like everything else here.
import * as THREE from "three/webgpu";
import * as TSL from "three/tsl";
import { withHelpers } from "../stage/wgsl.ts";

/** px of the 960 × 540 stage, from the top left */
export const CARD = { x: 34, y: 50, w: 276, h: 299 }, UPPER = 350, LOWER = 492, SHEET = { x: 20, y: 12, w: 920, h: 516 };
/** What can be held: the boards, their ends, the card. */
export const BOARDS = [{ x: 18, y: 344, w: 924, h: 36 }, { x: 18, y: 488, w: 924, h: 30 }, { x: 34, y: 344, w: 18, h: 182 }, { x: 908, y: 344, w: 18, h: 182 }, CARD];

const CODE = withHelpers(`
fn fibres(p: vec2f, s: f32) -> f32 {
  let bend = 5.0 * noise(vec2f(p.x * 0.004, s)) + 2.0 * noise(vec2f(p.x * 0.013, s + 4.0));
  let y = p.y + bend * 3.0;
  let rings = 0.5 + 0.5 * sin(y * 0.42 + 5.0 * fbm(vec2f(p.x * 0.0035, y * 0.03) + s, 3));
  return 0.42 * rings + 0.36 * fbm(vec2f(p.x * 0.012, y * 0.5) + s, 4) + 0.22 * noise(vec2f(p.x * 0.05, y * 2.6) + s);
}
fn wood(p: vec2f, s: f32) -> vec3f {
  let g = fibres(p, s);
  let c = mix(vec3f(0.255, 0.135, 0.085), vec3f(0.545, 0.315, 0.190), smoothstep(0.15, 0.85, g));
  return c * (0.94 + 0.10 * noise(vec2f(p.x * 0.35, p.y * 3.0)));
}
// a board seen a little from above: its top and its front edge
fn board(c: vec4f, p: vec2f, y: f32, half: f32, top: f32, front: f32, s: f32) -> vec4f {
  let q = p - vec2f(480.0, y);
  let slope = half - (1.0 - clamp(q.y / top, 0.0, 1.0)) * 9.0;
  var col = wood(p, s) * 1.34 + 0.03;                                   // the top, in the light
  col *= 0.86 + 0.14 * smoothstep(0.0, top, q.y);
  let f = q.y - top;
  if (f > 0.0) {
    col = wood(p + vec2f(0.0, 40.0), s + 3.0) * (0.96 - 0.32 * smoothstep(0.3, 1.0, f / front));
    col += vec3f(0.30, 0.20, 0.12) * exp(-f * 1.1);                     // the rounded edge catches it
    col *= 1.0 - 0.35 * smoothstep(half - 7.0, half, abs(q.x));
  }
  let d = max(max(abs(q.x) - slope, -q.y), q.y - top - front);
  return over(c, vec4f(col, inside(d)));
}
fn upright(c: vec4f, p: vec2f, x: f32, y0: f32, y1: f32, s: f32) -> vec4f {
  let q = vec2f(p.x - x, p.y - (y0 + y1) * 0.5);
  var col = wood(vec2f(p.y, p.x), s) * 0.86;
  col *= 0.72 + 0.28 * smoothstep(y0, y0 + 34.0, p.y);                  // in the shade of the board above
  col += vec3f(0.16, 0.10, 0.06) * smoothstep(2.0, 0.0, abs(q.x + 7.5));
  return over(c, vec4f(col, inside(sdBox(q, vec2f(8.5, (y1 - y0) * 0.5), 1.0))));
}
fn sheet(p: vec2f, half: vec2f, rough: f32) -> f32 {
  let w = rough * (noise(p * 0.055) + 0.5 * noise(p * 0.21) - 0.75);
  return sdBox(p, half, 1.5) + w;
}
fn page(c: vec4f, p: vec2f, mid: vec2f, half: vec2f, rough: f32, s: f32) -> vec4f {
  let q = p - mid; let d = sheet(q, half, rough);
  var out = over(c, vec4f(vec3f(0.10, 0.06, 0.03), 0.30 * smoothstep(9.0, -4.0, sheet(q - vec2f(1.5, 3.5), half, rough))));
  let fibre = paper(p * 0.8 + s);
  var col = vec3f(0.945, 0.908, 0.835) * (0.955 + 0.075 * fibre);
  col *= 1.0 - 0.05 * smoothstep(-half.y, half.y, q.y);
  col += 0.035 * smoothstep(-3.0, -0.5, d) * step(q.y + q.x, 0.0);
  col *= 1.0 - 0.10 * smoothstep(-2.5, 0.0, d) * step(0.0, q.y + q.x);
  return over(out, vec4f(col, inside(d)));
}
fn furniture(uv: vec2f, shelf: f32, paperr: f32) -> vec4f {
  let p = vec2f(uv.x * 960.0, uv.y * 540.0);
  var c = vec4f(0.0);
  if (shelf > 0.003) {
    let h = p - vec2f(0.0, (1.0 - shelf) * 14.0);
    // its shadow on the desktop
    let body = min(min(sdBox(h - vec2f(480.0, 368.0), vec2f(462.0, 14.0), 3.0), sdBox(h - vec2f(480.0, 506.0), vec2f(462.0, 14.0), 3.0)), min(sdBox(h - vec2f(43.0, 440.0), vec2f(9.0, 84.0), 2.0), sdBox(h - vec2f(917.0, 440.0), vec2f(9.0, 84.0), 2.0)));
    c = vec4f(vec3f(0.05, 0.03, 0.02), 0.34 * smoothstep(17.0, -5.0, body - 3.0 * step(0.0, h.y - 380.0)));
    c = upright(c, h, 43.0, 372.0, 527.0, 2.0);
    c = upright(c, h, 917.0, 372.0, 527.0, 7.0);
    c = board(c, h, 487.0, 460.0, 8.0, 20.0, 11.0);
    c = board(c, h, 344.0, 460.0, 9.0, 25.0, 0.0);
    // the maker's plate
    let m = h - vec2f(94.0, 365.5); let e = sdBox(m, vec2f(38.0, 8.5), 8.5);
    let brass = mix(vec3f(0.60, 0.43, 0.19), vec3f(0.90, 0.74, 0.43), smoothstep(8.0, -7.0, m.y + 1.5 * noise(vec2f(m.x * 0.9, m.y * 0.15)))) * (0.92 + 0.08 * noise(vec2f(h.x * 0.2, h.y * 4.0)));
    c = over(c, vec4f(vec3f(0.08, 0.04, 0.02), 0.5 * inside(sdBox(m - vec2f(0.0, 1.0), vec2f(38.8, 9.0), 9.0))));
    c = over(c, vec4f(brass * (1.0 - 0.30 * smoothstep(-1.6, 0.0, e)), inside(e)));
    c = page(c, h, vec2f(172.0, 200.0), vec2f(136.0, 149.0), 1.1, 3.0);
    // it stands on the board
    c = over(c, vec4f(vec3f(0.06, 0.03, 0.01), 0.34 * smoothstep(5.0, 0.0, abs(h.y - 350.0)) * smoothstep(142.0, 126.0, abs(h.x - 172.0)) * step(349.0, h.y)));
    c = vec4f(c.rgb, c.a * smoothstep(0.0, 1.0, shelf));
  }
  if (paperr > 0.003) {
    let h = p - vec2f(0.0, (1.0 - paperr) * 18.0);
    var t = vec4f(vec3f(0.05, 0.03, 0.02), 0.30 * smoothstep(16.0, -4.0, sdBox(h - vec2f(480.0, 274.0), vec2f(452.0, 252.0), 3.0)));
    t = page(t, h, vec2f(480.0, 270.0), vec2f(456.0, 254.0), 2.6, 9.0);
    c = over(c, vec4f(t.rgb, t.a * smoothstep(0.0, 1.0, paperr)));
  }
  return vec4f(c.rgb * c.a, c.a);
}`);

export class Furniture {
  /** 0..1: how much is there */
  shelf = 0; paper = 0;
  private readonly quad: THREE.QuadMesh; private readonly u: { shelf: any; paper: any };
  constructor() {
    const T = TSL as any, m = new THREE.NodeMaterial();
    this.u = { shelf: T.uniform(0), paper: T.uniform(0) };
    m.depthTest = false; m.depthWrite = false; m.transparent = true;
    m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
    m.fragmentNode = T.wgslFn(CODE.slice(CODE.indexOf("fn furniture")) + "\n" + CODE.slice(0, CODE.indexOf("fn furniture")))({ uv: T.uv(), shelf: this.u.shelf, paperr: this.u.paper });
    this.quad = new THREE.QuadMesh(m);
  }
  /** Towards what should be there; `k`: how much of the way this frame. */
  step(shelf: number, paper: number, k: number) {
    this.shelf += (shelf - this.shelf) * k; this.paper += (paper - this.paper) * k;
    if (Math.abs(shelf - this.shelf) < 0.004) this.shelf = shelf;
    if (Math.abs(paper - this.paper) < 0.004) this.paper = paper;
  }
  render(r: THREE.WebGPURenderer) {
    if (!this.shelf && !this.paper) return;
    this.u.shelf.value = this.shelf; this.u.paper.value = this.paper;
    this.quad.render(r);
  }
}
