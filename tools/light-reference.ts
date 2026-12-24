// What a texel of kit.light ought to show, by following one path after the other as slowly and simply as possible: no
// sheet is read, every bounce is a real one, and lamps are asked in another way than the shader does.
import { hit, type Tree } from "../stage/bvh.ts";
import { KIND } from "../stage/trace.ts";
import type { Light } from "../stage/light.ts";

type V = [number, number, number];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a: V): V => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };
const scenes = new WeakMap<Light, { tree: Tree; p: Float32Array }>();

/** Light on a texel for each lamp and station, red, green, blue. Its position is only the texel's middle. */
export function reference(l: Light, texel: number, paths: number): V[] {
  const { plan: P, tables: T } = l, bits = new Uint32Array(T.geo.buffer), L = P.full + P.low, sum: V[] = Array.from({ length: L }, () => [0, 0, 0]), n = (P.frames - P.tris) / 3;
  let scene = scenes.get(l);
  // the triangles in the order of the leaves, so that the tree's order is 0, 1, 2 …
  if (!scene) { const p = new Float32Array(n * 9); for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) { const o = (P.tris + i * 3) * 4, v = T.geo[o + a]; p[i * 9 + a] = v; p[i * 9 + 3 + a] = v + T.geo[o + 4 + a]; p[i * 9 + 6 + a] = v + T.geo[o + 8 + a]; } scenes.set(l, (scene = { p, tree: { nodes: T.geo.slice(0, P.tris * 4), order: Uint32Array.from({ length: n }, (_, i) => i) } })); }
  const { tree, p } = scene, normal = (i: number): V => { const o = i * 9; return unit(cross([p[o + 3] - p[o], p[o + 4] - p[o + 1], p[o + 5] - p[o + 2]], [p[o + 6] - p[o], p[o + 7] - p[o + 1], p[o + 8] - p[o + 2]])); };
  const lamp = (k: number) => { const o = (P.lamps + k * 2) * 4; return T.geo.subarray(o, o + 8); };
  const ball = (): V => { for (;;) { const v: V = [Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1], d = dot(v, v); if (d < 1 && d > 1e-4) return unit(v); } };
  /** what lamp k sends to a white wall at o */
  const direct = (k: number, o: V, g: V): number => {
    const a = lamp(k);
    if (a[0] === KIND.sun) { const d = unit(add([a[4], a[5], a[6]], ball(), Math.sqrt(Math.random()) * 0.0)), c = dot(d, g); if (c <= 0) return 0; const q = spread(d, a[7]), e = dot(q, g); return e > 0 && !hit(tree, p, o, q) ? a[3] * e : 0; }
    if (a[0] === KIND.round) {
      // one of its balls, all alike; a point on the ball's surface, all of it alike
      const i = a[1] + Math.floor(Math.random() * a[2]) * 2, q = T.geo.subarray(i * 4, i * 4 + 4), m = ball(), at = add([q[0], q[1], q[2]], m, q[3]), w = add(at, o, -1), d2 = dot(w, w), d = unit(w), c = dot(d, g), s = -dot(d, m);
      if (c <= 0 || s <= 0) return 0;
      return hit(tree, p, o, d, Math.sqrt(d2) * 0.9999) ? 0 : (a[3] * c * s * 4 * Math.PI * q[3] * q[3] * a[2]) / (Math.PI * d2);
    }
    return 0;
  };
  const spread = (axis: V, less: number): V => { const c = 1 - Math.random() * less, s = Math.sqrt(1 - c * c), a = Math.random() * 6.2831853, x = unit(cross(axis, Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), y = cross(axis, x); return add(add([axis[0] * c, axis[1] * c, axis[2] * c], x, s * Math.cos(a)), y, s * Math.sin(a)); };
  const skyOf = (k: number, d: V): V => { void k; const top = [0.0512695, 0.2158605, 1], rim = [1, 0.5271151, 0.2158605], f = (x: number) => (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055), g = (x: number) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4), t = Math.max(0, d[1]) ** 0.55, e = Math.min(1, Math.max(0, -d[1] / 0.12)), b = e * e * (3 - 2 * e); return [0, 1, 2].map((a) => { const u = f(rim[a]) + (f(top[a]) - f(rim[a])) * t; return g(u + (f(rim[a]) * 0.35 - u) * b); }) as V; };
  const rec0 = (T.kind[texel * 2] & 0xffffff) * 6, leaf = T.idx[rec0 + 4], g0 = normal(leaf & 0x7fffffff); if (leaf >= 0x80000000) g0.forEach((v, a) => (g0[a as 0] = -v));
  const start = add([T.spot[texel * 4], T.spot[texel * 4 + 1], T.spot[texel * 4 + 2]], g0, 0.01);
  for (let k = 0; k < paths; k++) {
    let o = start, g = g0, tone: V = [1, 1, 1];
    for (let depth = 0; depth < 40; depth++) {
      for (let q = 0; q < L; q++) { const v = direct(q, o, g); if (v) for (let a = 0; a < 3; a++) sum[q][a] += v * tone[a]; }
      const d = unit(add(g, ball())), h = hit(tree, p, o, d);
      if (!h) { for (let q = 0; q < P.full; q++) if (lamp(q)[0] === KIND.sky) { const c = skyOf(q, d); for (let a = 0; a < 3; a++) sum[q][a] += c[a] * tone[a] * lamp(q)[3]; } break; }
      if (!h.front) break;
      const r = bits[(P.tris + h.tri * 3) * 4 + 3] * 6, about = T.idx[r + 5] & 255;
      if (about && lamp(about - 1)[0] === KIND.mesh) for (let a = 0; a < 3; a++) sum[about - 1][a] += lamp(about - 1)[3] * tone[a];
      // its colour, from the sheet's own table: the one thing that is taken over
      const uv = [0, 1, 2].map((j) => T.idx[r + j]), w = [1 - h.u - h.v, h.u, h.v], x = Math.floor(w.reduce((s, q, j) => s + q * (uv[j] & 0xffff), 0) / 16), y = Math.floor(w.reduce((s, q, j) => s + q * (uv[j] >>> 16), 0) / 16), c = T.kind[(y * P.w + x) * 2 + 1], own = [c & 255, (c >>> 8) & 255, (c >>> 16) & 255].map((v) => (v / 255) ** 2);
      tone = [tone[0] * own[0], tone[1] * own[1], tone[2] * own[2]];
      const keep = Math.min(1, Math.max(...tone) * 1.5); if (Math.random() > keep) break; tone = [tone[0] / keep, tone[1] / keep, tone[2] / keep];
      g = normal(h.tri); o = add(add(o, d, h.t), g, 0.01);
    }
  }
  return sum.map((s) => [s[0] / paths, s[1] / paths, s[2] / paths]);
}
