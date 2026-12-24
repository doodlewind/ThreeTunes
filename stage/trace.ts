// The two shaders of stage/light.ts. The first follows light: `gather` asks for a texel what it sees, by rays into the
// half-space over it. Where a ray ends, the light of every lamp that lies there already is read from the sheet, all
// lamps at once; so one ray serves all of them, and light that was thrown back any number of times comes by itself
// as the sheet is gone over again. Lamps themselves are asked directly, with one shadow ray each.
// The second mixes the lamps to one picture, cleans it while it is still grainy, and hands it to a texture.
//
// Light is kept as what a white wall would show there, and every lamp burns white: its colour and strength are only
// multiplied in when the lamps are mixed. Each value is three numbers of 9 bits with one exponent in 32 bits.
//
// (Written for the app's compiler too: every type spelled out, no pointers into storage, no word WGSL keeps for itself.)
import { withHelpers } from "./wgsl.ts";

export const KIND = { sky: 0, sun: 1, round: 2, mesh: 3 } as const;
/** Where things begin in the two buffers of the scene, and how many lamps there are.
 *
 *  A record (six numbers) tells of one side of a triangle, or of a room: where its corners lie on the sheet, its chart,
 *  the triangle with three flags on top (31: its back, 30: light only at its corners, 29: no triangle, a place in the
 *  air), and the lamp it belongs to (+ 1), 256 if both sides are seen, then × 512 the record of the other side. */
export interface Plan { w: number; h: number; full: number; low: number; tris: number; frames: number; lamps: number; records: number; skies: { layer: number; code: string }[] }

const PACKED = `
fn light9(u: u32) -> vec3f { return vec3f(f32(u & 511u), f32((u >> 9u) & 511u), f32((u >> 18u) & 511u)) * bitcast<f32>(((u >> 27u) + 103u) << 23u); }
// rounded up or down by chance, so that a mean over many small steps does not get stuck
fn pack9(c: vec3f, r: vec3f) -> u32 {
  let m = max(c.x, max(c.y, c.z));
  if (!(m > 0.000001) || !(m < 60000.0)) { return 0u; }
  let e = clamp(i32(floor(log2(m))) + 1, -15, 16);
  let v = vec3u(clamp(floor(c * bitcast<f32>(u32(9 - e + 127) << 23u) + r), vec3f(0.0), vec3f(511.0)));
  return v.x | (v.y << 9u) | (v.z << 18u) | (u32(e + 15) << 27u);
}
fn mixed(a: vec2u) -> vec2u {
  var v = a * 1664525u + 1013904223u;
  v.x += v.y * 1664525u; v.y += v.x * 1664525u; v = v ^ (v >> vec2u(16u)); v.x += v.y * 1664525u; v.y += v.x * 1664525u; v = v ^ (v >> vec2u(16u));
  return v;
}
fn unit(u: u32) -> f32 { return f32(u >> 8u) / 16777216.0; }
fn normalOf(u: u32) -> vec3f {
  let e = unpack2x16snorm(u); var v = vec3f(e.x, e.y, 1.0 - abs(e.x) - abs(e.y)); let t = max(-v.z, 0.0);
  v.x += select(t, -t, v.x >= 0.0); v.y += select(t, -t, v.y >= 0.0);
  return normalize(v);
}
const NONE: u32 = 0xffffffffu;
// Of each texel (seen): looks that count (8 bits), looks from inside of something solid (8), where the texel lies that it
// borrows its light from (7 + 7), and whether it is wholly shut in.
const INNER: u32 = 0x40000000u;
fn dead(at: u32) -> bool { let s = seen[at]; let no = (s >> 8u) & 255u; return no >= 3u && (s & 255u) * 16u < no; }
`;

export function tracer(o: Plan): string {
  const skies = o.skies.map((s) => rename(s.code, s.layer));
  return `struct Work { first: u32, count: u32, rays: u32, turn: u32, seq: u32, blend: f32, sure: u32, coarse: u32 }
@group(0) @binding(0) var<uniform> F: Work;
@group(0) @binding(1) var<storage, read> geo: array<vec4f>;
@group(0) @binding(2) var<storage, read> idx: array<u32>;
@group(0) @binding(3) var<storage, read> spot: array<vec4u>;
@group(0) @binding(4) var<storage, read> kind: array<vec2u>;
@group(0) @binding(5) var<storage, read_write> full: array<u32>;
@group(0) @binding(6) var<storage, read_write> low: array<u32>;
@group(0) @binding(7) var<storage, read_write> seen: array<u32>;
const W: u32 = ${o.w}u; const FULL: u32 = ${o.full}u; const LOW: u32 = ${o.low}u;
const TRIS: u32 = ${o.tris}u; const FRAMES: u32 = ${o.frames}u; const LAMPS: u32 = ${o.lamps}u; const RECORDS: u32 = ${o.records}u;
const LEAF: u32 = 0x80000000u;
var<private> stack: array<u32, 44>;
var<private> sum: array<vec3f, ${o.full + o.low}>;
${PACKED}
struct Hit { t: f32, u: f32, v: f32, tri: u32, front: bool }

fn reach(lo: vec3f, hi: vec3f, o: vec3f, inv: vec3f, far: f32) -> f32 {
  let a = (lo - o) * inv; let b = (hi - o) * inv; let n = min(a, b); let f = max(a, b);
  let t0 = max(max(n.x, n.y), max(n.z, 0.0)); let t1 = min(min(f.x, f.y), min(f.z, far));
  return select(1e30, t0, t0 <= t1);
}
fn inverse3(d: vec3f) -> vec3f { return 1.0 / select(d, vec3f(0.00000001), abs(d) < vec3f(0.00000001)); }

/// The first thing a ray meets before \`far\`; tri NONE: nothing.
fn closest(o: vec3f, d: vec3f, far: f32) -> Hit {
  let inv = inverse3(d);
  var h = Hit(far, 0.0, 0.0, NONE, false);
  var top = 0u; var node = 0u;
  loop {
    if (node >= LEAF) {
      let first = node & 0xffffffu; let end = first + ((node >> 24u) & 127u);
      for (var i = first; i < end; i++) {
        let a = geo[TRIS + i * 3u].xyz; let e1 = geo[TRIS + i * 3u + 1u].xyz; let e2 = geo[TRIS + i * 3u + 2u].xyz;
        let p = cross(d, e2); let det = dot(e1, p); let k = 1.0 / det; let s = o - a; let u = dot(s, p) * k; let q = cross(s, e1); let v = dot(d, q) * k; let t = dot(e2, q) * k;
        if (abs(det) > 1e-12 && u >= 0.0 && v >= 0.0 && u + v <= 1.0 && t > 0.0 && t < h.t) { h = Hit(t, u, v, i, det > 0.0); }
      }
    } else {
      let n0 = geo[node * 4u]; let n1 = geo[node * 4u + 1u]; let n2 = geo[node * 4u + 2u].xyz; let n3 = geo[node * 4u + 3u].xyz;
      let a = reach(n0.xyz, n1.xyz, o, inv, h.t); let b = reach(n2, n3, o, inv, h.t);
      let ra = bitcast<u32>(n0.w); let rb = bitcast<u32>(n1.w);
      if (a < 1e30 && b < 1e30) { stack[top] = select(ra, rb, a <= b); top++; node = select(rb, ra, a <= b); continue; }
      if (a < 1e30) { node = ra; continue; }
      if (b < 1e30) { node = rb; continue; }
    }
    if (top == 0u) { break; }
    top--; node = stack[top];
  }
  return h;
}
/// Whether anything lies between a point and the point \`far\` × d away from it.
fn blocked(o: vec3f, d: vec3f, far: f32) -> bool {
  let inv = inverse3(d);
  var top = 0u; var node = 0u;
  loop {
    if (node >= LEAF) {
      let first = node & 0xffffffu; let end = first + ((node >> 24u) & 127u);
      for (var i = first; i < end; i++) {
        let a = geo[TRIS + i * 3u].xyz; let e1 = geo[TRIS + i * 3u + 1u].xyz; let e2 = geo[TRIS + i * 3u + 2u].xyz;
        let p = cross(d, e2); let det = dot(e1, p); let k = 1.0 / det; let s = o - a; let u = dot(s, p) * k; let q = cross(s, e1); let v = dot(d, q) * k; let t = dot(e2, q) * k;
        if (abs(det) > 1e-12 && u >= 0.0 && v >= 0.0 && u + v <= 1.0 && t > 0.0 && t < far) { return true; }
      }
    } else {
      let n0 = geo[node * 4u]; let n1 = geo[node * 4u + 1u]; let n2 = geo[node * 4u + 2u].xyz; let n3 = geo[node * 4u + 3u].xyz;
      let a = reach(n0.xyz, n1.xyz, o, inv, far); let b = reach(n2, n3, o, inv, far);
      let ra = bitcast<u32>(n0.w); let rb = bitcast<u32>(n1.w);
      if (a < 1e30 && b < 1e30) { stack[top] = select(ra, rb, a <= b); top++; node = select(rb, ra, a <= b); continue; }
      if (a < 1e30) { node = ra; continue; }
      if (b < 1e30) { node = rb; continue; }
    }
    if (top == 0u) { break; }
    top--; node = stack[top];
  }
  return false;
}

/// The i-th of a row of points that fills the square evenly, begun somewhere else for every seed.
fn even(seed: vec2u, i: u32) -> vec2f { return vec2f(unit(seed.x + i * 3242174889u), unit(seed.y + i * 2447445414u)); }
fn around(n: vec3f) -> mat3x3f {
  let s = select(-1.0, 1.0, n.z >= 0.0); let a = -1.0 / (s + n.z); let b = n.x * n.y * a;
  return mat3x3f(vec3f(1.0 + s * n.x * n.x * a, s * b, -s * n.x), vec3f(b, s + n.y * n.y * a, -n.y), n);
}
fn cone(axis: vec3f, less: f32, u: vec2f) -> vec3f {
  let c = 1.0 - u.x * less; let s = sqrt(max(0.0, 1.0 - c * c)); let a = u.y * 6.2831853;
  return around(axis) * vec3f(s * cos(a), s * sin(a), c);
}
/// How much smaller than 1 the cosine of the half angle is under which a ball is seen.
fn ball(r: f32, d2: f32) -> f32 { let q = min(r * r / d2, 0.9999); return q / (1.0 + sqrt(1.0 - q)); }

/// Light straight from a lamp on a white wall at p that looks along n (g: along which the surface really lies).
fn direct(l: u32, p: vec3f, n: vec3f, g: vec3f, seed: vec2u) -> f32 {
  let a = geo[LAMPS + l * 2u]; let b = geo[LAMPS + l * 2u + 1u]; let what = u32(a.x);
  if (what == ${KIND.sky}u) { return 0.0; }
  let s = mixed(seed + vec2u(l * 7919u, l * 104729u + 31u));
  let sure = F.sure != 0u;
  let u = select(even(s, F.turn), vec2f(0.0), sure);
  var one = unit(mixed(s + 17u).x + F.turn * 2654435769u);
  var d = vec3f(0.0); var far = 1e30; var v = 0.0;
  if (what == ${KIND.sun}u) {
    d = cone(b.xyz, b.w, u); v = a.w * max(dot(n, d), 0.0);
  } else if (what == ${KIND.round}u) {
    // of several, one by chance, the likelier the more it gives here
    let first = u32(a.y); let count = u32(a.z);
    var all = 0.0; var part = 1.0; var pick = first;
    if (count > 1u) {
      for (var i = 0u; i < count; i++) {
        let q = geo[first + i * 2u]; let w = q.xyz - p; let d2 = max(dot(w, w), q.w * q.w); let give = max(dot(n, w) / sqrt(d2) + q.w / sqrt(d2), 0.0) * q.w * q.w / d2;
        all += give;
        if (give > 0.0) { let share = give / all; if (one < share) { pick = first + i * 2u; part = give; one = one / share; } else { one = (one - share) / (1.0 - share); } }
      }
      if (all <= 0.0) { return 0.0; }
      part = part / all;
    }
    let q = geo[pick]; let aim = geo[pick + 1u]; let w = q.xyz - p; let d2 = max(dot(w, w), q.w * q.w * 1.0002); let l1 = sqrt(d2); let less = ball(q.w, d2);
    d = cone(w / l1, less, u);
    v = 2.0 * a.w * max(dot(n, d), 0.0) * less / part;
    if (aim.w > -1.5) { v *= smoothstep(aim.w, mix(aim.w, 1.0, 0.35), -dot(aim.xyz, w / l1)); }
    // up to the ball's near side, and a little less: what hangs directly at a lamp does not hide it
    far = l1 - q.w * 1.1;
  } else {
    let first = u32(a.y); let count = u32(a.z);
    var i = first; for (var k = 1u; k < count && geo[i].w < one; k++) { i += 3u; }
    let r = sqrt(even(s, F.turn).x); let r2 = even(s, F.turn).y;
    let at = geo[i].xyz + geo[i + 1u].xyz * (r * (1.0 - r2)) + geo[i + 2u].xyz * (r * r2);
    let w = at - p; let d2 = max(dot(w, w), 0.000001); let l1 = sqrt(d2); d = w / l1;
    let face = normalize(cross(geo[i + 1u].xyz, geo[i + 2u].xyz)); let cl = select(-dot(face, d), abs(dot(face, d)), geo[i + 1u].w > 0.5); let cn = dot(n, d);
    if (cl <= 0.0 || cn <= 0.0) { return 0.0; }
    // shared with the rays that meet it by themselves
    let mine = d2 / (cl * b.w); let theirs = cn / 3.14159265 * f32(F.rays);
    v = a.w * cn / 3.14159265 / (mine + theirs);
    far = l1 * 0.9995;
  }
  if (v <= 0.0 || dot(d, g) <= 0.0 || far <= 0.0) { return 0.0; }
  // hardly any light: asked less often, and counted for more then
  if (!sure && v < 0.002) { let keep = max(v / 0.002, 0.1); if (unit(mixed(s + vec2u(F.turn, 5u)).y) > keep) { return 0.0; } v /= keep; }
  return select(v, 0.0, blocked(p, d, far));
}

fn corner(u: u32) -> vec2f { return vec2f(f32(u & 0xffffu), f32(u >> 16u)) / 16.0; }

@compute @workgroup_size(64)
fn gather(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= F.count) { return; }
  let at = idx[F.first + id.x];
  // (one that cannot see: asked less often, and the backs of things are let through; that is a guess at least)
  let guess = F.coarse == 0u && dead(at);
  if (guess && F.turn % 8u != 0u) { return; }
  let s = spot[at]; let rec = RECORDS + (kind[at].x & 0xffffffu) * 6u; let seed = mixed(vec2u(at, 4711u));
  let n = normalOf(s.w); let leaf = idx[rec + 4u]; let tri = TRIS + (leaf & 0x1fffffffu) * 3u; let loose = (leaf & 0x40000000u) != 0u;
  var g = n;
  if ((leaf & 0x20000000u) == 0u) { let c = cross(geo[tri + 1u].xyz, geo[tri + 2u].xyz); let l = length(c); if (l > 0.0) { g = c / l; if (leaf >= LEAF) { g = -g; } } }
  let fr = FRAMES + idx[rec + 3u] * 2u; let du = geo[fr]; let dv = geo[fr + 1u].xyz;
  var o = bitcast<vec3f>(s.xyz) + g * (du.w * 0.01 + 0.0005);
  let was = seen[at]; let yes = was & 255u; let no = (was >> 8u) & 255u;
  let near = select(du.w, du.w * 0.05, loose);
  if (F.sure == 0u && !loose) {
    // from anywhere on the texel; but if something stands in between, what is behind it is another place. (Where the
    // texel's middle itself is hidden, one comes out into the open: that is this place.)
    let j = even(mixed(seed + 5u), F.turn) - 0.5; let axis = cross(du.xyz, dv); var by = du.xyz * j.x + dv * j.y; by -= axis * (dot(by, g) / dot(axis, g));
    let wall = closest(o, by, 1.0);
    if (wall.tri != NONE && (wall.front || (idx[RECORDS + bitcast<u32>(geo[TRIS + wall.tri * 3u].w) * 6u + 5u] & 256u) != 0u) && (yes > 0u || F.coarse != 0u)) { return; }
    o += by;
  }
  // lamps kept at half size: the texels of a square take turns; a guess is only for squares where nobody can see
  let x = at % W; let y = at / W; var lows = F.coarse != 0u;
  if (LOW > 0u && guess) {
    let base = (y & 0xfffffffeu) * W + (x & 0xfffffffeu); lows = true;
    for (var k = 0u; k < 4u; k++) { let b = base + (k & 1u) + (k >> 1u) * W; if (kind[b].x != NONE && !dead(b)) { lows = false; } }
  } else if (LOW > 0u && !lows) {
    let base = (y & 0xfffffffeu) * W + (x & 0xfffffffeu); let mine = (x & 1u) + (y & 1u) * 2u; var have = 0u; var before = 0u;
    for (var k = 0u; k < 4u; k++) { if (kind[base + (k & 1u) + (k >> 1u) * W].x != NONE) { have++; if (k < mine) { before++; } } }
    lows = F.turn % have == before;
  }
  for (var l = 0u; l < FULL + LOW; l++) { sum[l] = vec3f(0.0); }
  var dark = 0u; var shut = 0u;
  let base = around(n);
  for (var k = 0u; k < F.rays; k++) {
    let u = even(seed, F.seq + k); let r = sqrt(u.x); let a = u.y * 6.2831853;
    var d = base * vec3f(r * cos(a), r * sin(a), sqrt(max(0.0, 1.0 - u.x)));
    let under = dot(d, g); if (under <= 0.0) { d = normalize(d - g * (2.0 * under - 0.002)); }
    var h = closest(o, d, 1e30);
    if (guess) {
      if (h.tri != NONE && h.t < near) { shut++; } var begin = o;
      for (var i = 0u; i < 4u; i++) {
        if (h.tri == NONE || h.front || (idx[RECORDS + bitcast<u32>(geo[TRIS + h.tri * 3u].w) * 6u + 5u] & 256u) != 0u) { break; }
        if (i == 0u) { dark++; }
        begin += d * (h.t + du.w * 0.01 + 0.0005); h = closest(begin, d, 1e30);
      }
    }
    if (h.tri == NONE) {${o.skies.map((s) => `\n      sum[${s.layer}] += skylight${s.layer}(d);`).join("")}
      continue;
    }
    var to = RECORDS + bitcast<u32>(geo[TRIS + h.tri * 3u].w) * 6u; let about = idx[to + 5u];
    if (!guess && h.t < near) { shut++; }
    if (!h.front) { if ((about & 256u) == 0u) { if (!guess) { dark++; } continue; } to = RECORDS + (about >> 9u) * 6u; }
    if ((about & 255u) != 0u && (lows || (about & 255u) <= FULL)) {
      // the ray ran into a lamp
      let l = (about & 255u) - 1u; let e1 = geo[TRIS + h.tri * 3u + 1u].xyz; let e2 = geo[TRIS + h.tri * 3u + 2u].xyz;
      let theirs = h.t * h.t / (abs(dot(normalize(cross(e1, e2)), d)) * geo[LAMPS + l * 2u + 1u].w); let mine = max(dot(n, d), 0.0001) / 3.14159265 * f32(F.rays);
      sum[l] += vec3f(geo[LAMPS + l * 2u].w * mine / (mine + theirs));
    }
    let m = mixed(seed + vec2u(F.seq + k, 9u)); var t = 0u;
    if ((idx[to + 4u] & 0x40000000u) != 0u) {
      // one of its corners, the likelier the nearer
      let one = unit(m.x); var c = idx[to]; if (one < h.u) { c = idx[to + 1u]; } else if (one < h.u + h.v) { c = idx[to + 2u]; }
      t = (c & 0xffffu) / 16u + (c >> 20u) * W;
    } else {
      let q = corner(idx[to]) * (1.0 - h.u - h.v) + corner(idx[to + 1u]) * h.u + corner(idx[to + 2u]) * h.v;
      // read a little beside it: over many rays the same as reading smoothly
      let q2 = vec2u(max(q + vec2f(unit(m.x), unit(m.y)) - 0.5, vec2f(0.0)));
      t = min(q2.x, W - 1u) + q2.y * W; if (kind[t].x == NONE) { t = u32(q.x) + u32(q.y) * W; }
    }
    if (kind[t].x == NONE) { continue; }
    let own = unpack4x8unorm(kind[t].y).xyz; let back = own * own;
    for (var l = 0u; l < FULL; l++) { let v = full[t * FULL + l]; if (v != 0u) { sum[l] += light9(v) * back; } }
    if (LOW > 0u && lows) { let t2 = (t % W) / 2u + (t / W / 2u) * (W / 2u); for (var l = 0u; l < LOW; l++) { let v = low[t2 * LOW + l]; if (v != 0u) { sum[FULL + l] += light9(v) * back; } } }
  }
  // more backs of things than anything else: this look came from inside of a wall. Nothing but what lies directly on
  // it: it is covered. Neither is ever seen, and must not darken what is seen beside it.
  let blind = dark * 2u > F.rays || shut * 10u > F.rays * 9u;
  if (F.coarse == 0u) {
    let inner = dark * 5u >= F.rays * 3u && ((was & INNER) != 0u || yes + no == 0u);
    seen[at] = (was & 0x3fff0000u) | min(yes + select(1u, 0u, blind), 255u) | (min(no + select(0u, 1u, blind), 255u) << 8u) | select(0u, INNER, inner);
  }
  if (blind && !guess) { return; }
  let share = 1.0 / f32(F.rays);
  // every look counts the same; what the coarse rounds found counts as half a one
  let blend = select(select(1.0 / (f32(yes) + 1.5), 8.0 / f32(max(F.turn, 8u)), guess), F.blend, F.coarse != 0u);
  for (var l = 0u; l < FULL + select(0u, LOW, lows); l++) {
    let now = sum[l] * share + vec3f(direct(l, o, n, g, seed)); let r = vec3f(unit(mixed(seed + vec2u(F.seq + l * 977u, 23u)).x));
    if (l < FULL) {
      let v = pack9(mix(light9(full[at * FULL + l]), now, blend), r);
      if (F.coarse == 0u) { full[at * FULL + l] = v; } else { let c = (y / 4u) * 4u * W + (x / 4u) * 4u; for (var k = 0u; k < 16u; k++) { full[(c + (k & 3u) + (k >> 2u) * W) * FULL + l] = v; } }
    } else {
      let j = l - FULL; let t2 = x / 2u + (y / 2u) * (W / 2u); let v = pack9(mix(light9(low[t2 * LOW + j]), now, select(F.blend, blend, guess)), r);
      if (F.coarse == 0u) { low[t2 * LOW + j] = v; } else { let c = (y / 4u) * 2u * (W / 2u) + (x / 4u) * 2u; for (var k = 0u; k < 4u; k++) { low[(c + (k & 1u) + (k >> 1u) * (W / 2u)) * LOW + j] = v; } }
    }
  }
}
${withHelpers(skies.join("\n"))}`;
}

/** A theme's own sky, `fn sky(d: vec3f) -> vec3f` with whatever functions it needs: under names of its own. */
function rename(code: string, layer: number): string {
  let s = code.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, "");
  if (!/\bfn\s+sky\s*\(/.test(s)) { if (/\bfn\s/.test(s)) throw new Error("kit.light: a sky needs a function `fn sky(d: vec3f) -> vec3f`"); s = `fn sky(d: vec3f) -> vec3f {\n${s}\n}`; }
  for (const n of new Set([...s.matchAll(/\b(?:fn|const)\s+([A-Za-z_]\w*)/g)].map((m) => m[1]))) s = s.replace(new RegExp(`\\b${n}\\b`, "g"), `${n}_${layer}`);
  return `${s}\nfn skylight${layer}(d: vec3f) -> vec3f { let s = max(sky_${layer}(d), vec3f(0.0)); return select(pow((s + 0.055) / 1.055, vec3f(2.4)), s / 12.92, s <= vec3f(0.04045)) * geo[LAMPS + ${layer * 2}u].w; }`;
}

export const MOST = 64;
export function mixer(o: Plan): string {
  return `struct Show { count: u32, first: u32, full: u32, low: u32, step: i32, noise: f32, layer: u32, behind: u32, w: array<vec4f, ${MOST}> }
@group(0) @binding(0) var<uniform> S: Show;
@group(0) @binding(1) var<storage, read> idx: array<u32>;
@group(0) @binding(2) var<storage, read> spot: array<vec4u>;
@group(0) @binding(3) var<storage, read> kind: array<vec2u>;
@group(0) @binding(4) var<storage, read_write> full: array<u32>;
@group(0) @binding(5) var<storage, read_write> low: array<u32>;
@group(0) @binding(6) var<storage, read_write> seen: array<u32>;
@group(0) @binding(7) var<storage, read> was: array<vec2u>;
@group(0) @binding(8) var<storage, read_write> now: array<vec2u>;
@group(0) @binding(9) var result: texture_storage_2d<rgba16float, write>;
const W: u32 = ${o.w}u; const H: u32 = ${o.h}u; const FULL: u32 = ${o.full}u; const LOW: u32 = ${o.low}u;
${PACKED}
fn loose(v: vec2u) -> vec4f { return vec4f(unpack2x16float(v.x), unpack2x16float(v.y)); }
fn tight(v: vec4f) -> vec2u { let c = min(v, vec4f(60000.0)); return vec2u(pack2x16float(c.xy), pack2x16float(c.zw)); }

fn poor(at: u32) -> bool { let s = seen[at]; return ((s >> 8u) & 255u) * 4u > (s & 255u); }
/// Whether a live texel lies on the same surface, or nearly; what it borrows from.
fn alike(b: u32, p: vec3f, n: vec3f, turned: f32, off: f32, far: f32) -> bool {
  if (kind[b].x == NONE || dead(b) || (idx[(kind[b].x & 0xffffffu) * 6u + 4u] & 0x20000000u) != 0u) { return false; }
  let v = bitcast<vec3f>(spot[b].xyz) - p;
  return dot(normalOf(spot[b].w), n) >= turned && abs(dot(v, n)) <= off && dot(v, v) <= far * far;
}
/// A texel inside of something solid sees nothing: it borrows from the nearest one that does. The ground under a wall may
/// have to look further; that is only seen when the wall is cut away.
@compute @workgroup_size(64)
fn lend(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= S.count) { return; }
  let at = idx[S.first + id.x]; let x = i32(at % W); let y = i32(at / W); var best = 9999.0; var to = 64u | (64u << 7u);
  if (dead(at)) {
    let n = normalOf(spot[at].w); let p = bitcast<vec3f>(spot[at].xyz); let size = exp2(f32(kind[at].y >> 24u) / 8.0 - 16.0);
    for (var j = -5; j <= 5; j++) { for (var i = -5; i <= 5; i++) {
      let q = vec2i(x + i, y + j);
      if (q.x < 0 || q.y < 0 || q.x >= i32(W) || q.y >= i32(H)) { continue; }
      // (one that sees only now and then sits in a crack itself: the last choice)
      let b = u32(q.y) * W + u32(q.x); let r = f32(i * i + j * j) + select(0.0, 100.0, poor(b));
      if (r < best && alike(b, p, n, 0.7, size * 10.0, size * 10.0)) { best = r; to = u32(i + 64) | (u32(j + 64) << 7u); }
    } }
    if (best > 99.0 && (seen[at] & INNER) != 0u) {
      best = 9999.0;
      for (var j = -15; j <= 15; j++) { for (var i = -15; i <= 15; i++) {
        let q = vec2i(x + i * 4, y + j * 4); let r = f32(i * i + j * j) * 16.0;
        if (q.x < 0 || q.y < 0 || q.x >= i32(W) || q.y >= i32(H) || r >= best) { continue; }
        let b = u32(q.y) * W + u32(q.x);
        if (!poor(b) && alike(b, p, n, 0.98, size, size * 90.0)) { best = r; to = u32(i * 4 + 64) | (u32(j * 4 + 64) << 7u); }
      } }
    }
  }
  seen[at] = (seen[at] & 0xc000ffffu) | (to << 16u);
}
fn lender(at: u32) -> u32 { let s = (seen[at] >> 16u) & 0x3fffu; if (s == 0u) { return at; } return u32(i32(at) + i32(s & 127u) - 64 + (i32(s >> 7u) - 64) * i32(W)); }

/// A place in the air that is inside of something: nothing is known about it.
fn lost(at: u32) -> bool { return dead(at) && (idx[(kind[at].x & 0xffffffu) * 6u + 4u] & 0x20000000u) != 0u; }

/// Lamps of half size first, mixed on a sheet of half size behind the other.
@compute @workgroup_size(8, 8)
fn lows(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= W / 2u || id.y >= H / 2u) { return; }
  let at = id.y * (W / 2u) + id.x; var c = vec3f(0.0); var live = 0.0;
  for (var k = 0u; k < 4u; k++) { let b = (id.y * 2u + (k >> 1u)) * W + id.x * 2u + (k & 1u); if (kind[b].x != NONE) { live = max(live, select(1.0, 0.001, dead(b))); } }
  if (live > 0.0) { for (var i = S.full; i < S.full + S.low; i++) { c += light9(low[at * LOW + u32(S.w[i].w)]) * S.w[i].rgb; } }
  now[S.behind + at] = tight(vec4f(c, live));
}
fn blend(at0: u32) -> vec3f {
  let at = lender(at0); var c = vec3f(0.0);
  for (var i = 0u; i < S.full; i++) { c += light9(full[at * FULL + u32(S.w[i].w)]) * S.w[i].rgb; }
  if (S.low > 0u) {
    let x = at % W; let y = at / W; let x0 = (x + 1u) / 2u; let y0 = (y + 1u) / 2u;
    // smoothly, but only between neighbours of the same chart (x0, y0: the upper one of the two)
    let ok = kind[at].x >> 24u; var sum = vec4f(0.0);
    for (var k = 0u; k < 4u; k++) {
      if ((ok & (1u << k)) == 0u) { continue; }
      let i = k & 1u; let j = k >> 1u; let v = loose(was[S.behind + (y0 + j - 1u) * (W / 2u) + x0 + i - 1u]);
      let wx = select(1.0 - weight(x), weight(x), i == 1u); let wy = select(1.0 - weight(y), weight(y), j == 1u);
      sum += vec4f(v.rgb, 1.0) * v.a * wx * wy;
    }
    c += sum.rgb / max(sum.a, 0.0001);
  }
  return c;
}
/// The part of the upper one.
fn weight(x: u32) -> f32 { return select(0.75, 0.25, (x & 1u) == 1u); }
@compute @workgroup_size(64)
fn blended(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= S.count) { return; }
  let at = idx[S.first + id.x]; now[at] = tight(vec4f(blend(at), 1.0));
}
@compute @workgroup_size(64)
fn straight(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= S.count) { return; }
  let at = idx[S.first + id.x]; textureStore(result, vec2u(at % W, at / W), select(vec4f(blend(at), 1.0), vec4f(0.0), lost(at)));
}
/// Grain goes, edges stay: a mean over neighbours that lie on the same surface and are about as bright as the grain explains.
@compute @workgroup_size(64)
fn clean(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= S.count) { return; }
  let at = idx[S.first + id.x]; let c = loose(was[at]); let s = spot[at]; let p = bitcast<vec3f>(s.xyz); let n = normalOf(s.w); let x = i32(at % W); let y = i32(at / W);
  let size = exp2(f32(kind[at].y >> 24u) / 8.0 - 16.0) * f32(S.step); let lc = dot(c.rgb, vec3f(0.3, 0.5, 0.2));
  var sum = c.rgb * 0.25; var all = 0.25;
  for (var j = -1; j <= 1; j++) { for (var i = -1; i <= 1; i++) {
    let q = vec2i(x + i * S.step, y + j * S.step);
    if ((i == 0 && j == 0) || q.x < 0 || q.y < 0 || q.x >= i32(W) || q.y >= i32(H)) { continue; }
    let b = u32(q.y) * W + u32(q.x);
    if (kind[b].x == NONE) { continue; }
    let t = spot[b]; let v = bitcast<vec3f>(t.xyz) - p; let off = dot(v, n) / size;
    if (dot(v, v) > size * size * 6.0) { continue; }
    let e = loose(was[b]).rgb; let le = dot(e, vec3f(0.3, 0.5, 0.2));
    let w = select(0.0625, 0.125, i == 0 || j == 0) * pow(max(dot(normalOf(t.w), n), 0.0), 24.0) * exp(-off * off * 4.0) * exp(-abs(le - lc) / (S.noise * (le + lc) * 0.5 + 0.00001));
    sum += e * w; all += w;
  } }
  now[at] = tight(vec4f(sum / all, 1.0));
}
@compute @workgroup_size(64)
fn handed(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= S.count) { return; }
  let at = idx[S.first + id.x]; textureStore(result, vec2u(at % W, at / W), select(loose(was[at]), vec4f(0.0), lost(at)));
}
/// A single lamp, cleaned, back into the sheet.
@compute @workgroup_size(64)
fn kept(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= S.count) { return; }
  let at = idx[S.first + id.x]; full[at * FULL + S.layer] = pack9(loose(was[at]).rgb, vec3f(0.5));
}
`;
}

/** The colours of materials that are code, from a picture of them on the sheet (upside down, as pictures are drawn). A
 *  texel at a rim that the picture just missed takes the mean of its cell, for that is all of one chart. */
export const tinter = (o: Plan) => `@group(0) @binding(0) var pic: texture_2d<f32>;
@group(0) @binding(1) var<storage, read_write> kind: array<vec2u>;
@compute @workgroup_size(8, 8)
fn tint(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= ${o.w}u || id.y >= ${o.h}u) { return; }
  let at = id.y * ${o.w}u + id.x;
  if (kind[at].x == 0xffffffffu) { return; }
  var c = textureLoad(pic, vec2u(id.x, ${o.h - 1}u - id.y), 0);
  if (c.a < 0.5) {
    let cell = vec2u(id.x & 0xfffffffcu, id.y & 0xfffffffcu); var sum = vec4f(0.0);
    for (var k = 0u; k < 16u; k++) { let v = textureLoad(pic, vec2u(cell.x + (k & 3u), ${o.h - 1}u - cell.y - (k >> 2u)), 0); if (v.a > 0.5) { sum += vec4f(v.rgb, 1.0); } }
    if (sum.a < 0.5) { return; }
    c = sum / sum.a;
  }
  let v = vec3u(round(sqrt(clamp(c.rgb, vec3f(0.0), vec3f(0.95))) * 255.0));
  kind[at].y = (kind[at].y & 0xff000000u) | v.x | (v.y << 8u) | (v.z << 16u);
}`;

/** The light at a corner of something that moves: from the eight places around it, of each the three sides it looks to.
 *  Places inside of walls know nothing, and those behind the surface count for little. */
export const ARRIVING = `fn arriving(sheet: texture_2d<f32>, smp: sampler, p: vec3f, n: vec3f, low: vec3f, apart: vec3f, count: vec3f, at: vec3f, size: vec2f) -> vec3f {
  let g = clamp((p - low) / apart, vec3f(0.0), count - 1.001); let i = floor(g); let f = g - i; let nn = n * n;
  let sides = vec3f(select(0.0, 1.0, n.x < 0.0), select(2.0, 3.0, n.y < 0.0), select(4.0, 5.0, n.z < 0.0));
  var sum = vec4f(0.0);
  for (var k = 0u; k < 8u; k++) {
    let o = vec3f(f32(k & 1u), f32((k >> 1u) & 1u), f32((k >> 2u) & 1u)); let c = i + o; let part = mix(1.0 - f, f, o);
    let way = low + c * apart - p; let facing = 0.55 + 0.45 * dot(way, n) / max(length(way), 0.0001);
    let w = (part.x * part.y * part.z + 0.0001) * facing * facing; let first = (c.x + (c.y + c.z * count.y) * count.x) * 6.0;
    let b = vec3f(first) + sides; let row = floor((b + 0.5) / at.z); let x = at.x + (b - row * at.z) * 2.0 + 1.0; let y = at.y + row * 2.0 + 1.0;
    sum += w * (nn.x * textureSampleLevel(sheet, smp, vec2f(x.x, y.x) / size, 0.0) + nn.y * textureSampleLevel(sheet, smp, vec2f(x.y, y.y) / size, 0.0) + nn.z * textureSampleLevel(sheet, smp, vec2f(x.z, y.z) / size, 0.0));
  }
  return sum.rgb / max(sum.a, 0.0001);
}`;
