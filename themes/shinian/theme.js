export const about = {
  name: "The Same Door",
  note: "Two people pass through one slow revolving door of ribbed glass, before and after; only once, for a single turn, do they stand in the same part of it.",
  palette: ["#0d0f0f", "#5d6462", "#c9cfca", "#e2b368"],
};

// ---- small tools for points in space: [x, y, z], metres, y up
const TAU = Math.PI * 2, UP = [0, 1, 0], DOWN = [0, -1, 0];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix = (a, b, t) => a + (b - a) * t, mixp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const clip = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), soft = (t) => { const x = clip(t); return x * x * (3 - 2 * x); }, ramp = (t, a, b) => soft((t - a) / (b - a));
const chance = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const bell = (x, w) => Math.exp(-(x * x) / (w * w)), smax = (a, b, k) => 0.5 * (a + b + Math.sqrt((a - b) * (a - b) + k * k));
/** a table of numbers read as a smooth curve: rows [at, a, b, …], growing */
const along = (rows, x) => {
  let i = 0; while (i < rows.length - 2 && x > rows[i + 1][0]) i++;
  const P = (k) => rows[Math.max(0, Math.min(rows.length - 1, k))], a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2), f = clip((x - b[0]) / (c[0] - b[0] || 1));
  return b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f ** 3));
};
// ---- two people in long coats, laid once in every pose they take in the song and then only blended from pose to pose.
// Their own space: x to their left, y up, z the way they face; the floor under their hips is the origin.
const SKIN = 0, HAIR = 1, WOOL = 2, CLOTH = 3, SHOE = 4, TRIM = 5;
/** Collects a figure as grids of points; which triangles there are is the same in every pose. */
class Sculpt {
  constructor() { this.first = true; this.index = []; this.look = []; this.parts = []; this.nape = []; }
  begin(low = 0, high = 1) { this.free = null; this.turns = 0; this.low = low; this.high = high; this.p = []; this.cave = []; this.n = 0; this.part = 0; this.balls = []; }
  /** rows × cols points; f(i, j) → [x, y, z, how much in a fold 0…1] */
  grid(rows, cols, closed, kind, f) {
    const base = this.n;
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const q = f(i / (rows - 1), j / (closed ? cols : cols - 1), i, j); this.p.push(q[0], q[1], q[2]); this.cave.push(q[3] ?? 0); if (this.first) this.look.push(kind, j / (closed ? cols : cols - 1), i / (rows - 1), this.free ?? ramp(q[1], this.low, this.high)), this.nape.push(this.turns); }
    this.n += rows * cols;
    if (this.first) { const at = this.index.length; for (let i = 0; i + 1 < rows; i++) for (let j = 0; j < (closed ? cols : cols - 1); j++) { const a = base + i * cols + j, b = base + i * cols + (j + 1) % cols; this.index.push(a, b, a + cols, b, b + cols, a + cols); } this.parts.push([base, this.n, at, this.index.length]); }
  }
  /** a smooth skin over rings [middle, axis one, axis two, radius along one, along two] */
  loft(rings, sides, fine, kind) {
    const n = rings.length - 1, flat = rings.map(([c, u, w, a, b]) => [...c, u[0] * a, u[1] * a, u[2] * a, w[0] * b, w[1] * b, w[2] * b]);
    this.grid(n * fine + 1, sides, true, kind, (v, a, i) => {
      const k = Math.min(n - 1, Math.floor(i / fine)), f = i / fine - k, P = (q) => flat[Math.max(0, Math.min(n, q))], A = P(k - 1), B = P(k), C = P(k + 1), D = P(k + 2), g = (m) => 0.5 * (2 * B[m] + (C[m] - A[m]) * f + (2 * A[m] - 5 * B[m] + 4 * C[m] - D[m]) * f * f + (3 * B[m] - A[m] - 3 * C[m] + D[m]) * f ** 3), x = Math.cos(a * TAU), y = Math.sin(a * TAU);
      return [g(0) + g(3) * x + g(6) * y, g(1) + g(4) * x + g(7) * y, g(2) + g(5) * x + g(8) * y];
    });
  }
  /** a round limb through points, with a radius at each, closed round at both ends */
  limb(pts, r, sides, fine, kind) {
    const n = pts.length - 1, rings = []; let u0 = null;
    pts.forEach((p, i) => {
      const d = norm(sub(pts[Math.min(n, i + 1)], pts[Math.max(0, i - 1)])), u = norm(u0 ? add(u0, d, -dot(u0, d)) : cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : UP)), w = cross(d, u); u0 = u;
      if (i === 0) rings.push([add(p, d, -r[0] * 0.95), u, w, r[0] * 0.05, r[0] * 0.05], [add(p, d, -r[0] * 0.6), u, w, r[0] * 0.8, r[0] * 0.8]);
      rings.push([p, u, w, r[i], r[i]]);
      if (i === n) rings.push([add(p, d, r[n] * 0.6), u, w, r[n] * 0.8, r[n] * 0.8], [add(p, d, r[n] * 0.95), u, w, r[n] * 0.05, r[n] * 0.05]);
    });
    this.loft(rings, sides, fine, kind);
  }
  ball(c, r) { this.balls.push([c[0], c[1], c[2], r]); }
  /** normals, and how much of the light from above reaches each point */
  end() {
    const n = this.n, p = Float64Array.from(this.p), N = new Float64Array(n * 3), out = new Float32Array(n * 8), ix = (this.ix ??= Uint32Array.from(this.index)), balls = Float64Array.from(this.balls.flat()), many = balls.length;
    for (let i = 0; i < ix.length; i += 3) { const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; N[a] += x; N[a + 1] += y; N[a + 2] += z; N[b] += x; N[b + 1] += y; N[b + 2] += z; N[c] += x; N[c + 1] += y; N[c + 2] += z; }
    for (const [a, b] of this.parts) { let cx = 0, cy = 0, cz = 0, s = 0; for (let i = a; i < b; i++) { cx += p[i * 3]; cy += p[i * 3 + 1]; cz += p[i * 3 + 2]; } const m = b - a; cx /= m; cy /= m; cz /= m; for (let i = a; i < b; i++) s += N[i * 3] * (p[i * 3] - cx) + N[i * 3 + 1] * (p[i * 3 + 1] - cy) + N[i * 3 + 2] * (p[i * 3 + 2] - cz); if (s < 0) for (let i = a * 3; i < b * 3; i++) N[i] = -N[i]; }
    for (let i = 0; i < n; i++) {
      const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], l = Math.sqrt(N[i * 3] ** 2 + N[i * 3 + 1] ** 2 + N[i * 3 + 2] ** 2) || 1, nx = N[i * 3] / l, ny = N[i * 3 + 1] / l, nz = N[i * 3 + 2] / l; let open = 1;
      for (let k = 0; k < many; k += 4) { const dx = balls[k] - x, dy = balls[k + 1] - y, dz = balls[k + 2] - z, c0 = dx * nx + dy * ny + dz * nz; if (c0 <= 0) continue; const r = balls[k + 3], d = Math.max(Math.sqrt(dx * dx + dy * dy + dz * dz), r * (k < this.sleeve ? 1.02 : 1.02 + 1.6 * clip((1.09 - y) / 0.10))); open *= 1 - Math.min(0.92, (r * r / (d * d)) * (c0 / d) * (0.55 + 0.75 * Math.max(0, dy / d))); }
      open *= 1 - 0.55 * (0.5 - 0.5 * ny) * Math.exp(-Math.max(0, y) / 0.10); open *= 1 - 0.6 * clip(this.cave[i]);
      const o = i * 8; out[o] = x; out[o + 1] = y; out[o + 2] = z; out[o + 3] = open; out[o + 4] = nx; out[o + 5] = ny; out[o + 6] = nz;
    }
    this.first = false; return out;
  }
}
/** the joint between two: lengths a, b; it bends towards `pole` */
const bend = (p, q, a, b, pole) => {
  const v = sub(q, p), d = clip(Math.hypot(...v), Math.abs(a - b) + 0.01, a + b - 0.0005), u = norm(v), x = (a * a + d * d - b * b) / (2 * d), h = Math.sqrt(Math.max(0, a * a - x * x)), s = norm(add(pole, u, -dot(pole, u)));
  return [add(add(p, u, x), s, h), add(p, u, d)];
};
const BUILD = [ // her, him: seven and a half heads
  { hip: 0.915, thigh: 0.435, shin: 0.405, ankle: 0.066, wide: 0.078, spine: 0.555, shoulder: 0.150, upper: 0.275, fore: 0.235, neck: 0.122, head: 0.93, foot: 0.215 },
  { hip: 0.965, thigh: 0.458, shin: 0.438, ankle: 0.070, wide: 0.084, spine: 0.60, shoulder: 0.184, upper: 0.30, fore: 0.255, neck: 0.104, head: 0.97, foot: 0.25 },
];
const ahead = (a) => [Math.sin(a), 0, Math.cos(a)], left = (a) => [Math.cos(a), 0, -Math.sin(a)];

/** Where all joints are. A pose: { dip, sway, tilt, turn (of the hips), lean, side, twist, look, nod, roll, shrug, feet: [left, right] of { x, z, yaw, heel, lift }, hands: [left, right] of { to, dir, across, curl, elbow } } */
function joints(who, s) {
  const B = BUILD[who], f = ahead(s.turn), l = left(s.turn), base = who ? 0 : 0.05;
  const hip = [s.sway, B.hip - s.dip, s.fore ?? 0], pelvis = norm(add(l, UP, s.tilt));
  const legs = [1, -1].map((e, i) => {
    const t = s.feet[i], F = ahead(t.yaw), pitch = base + t.heel, ball = [t.x + F[0] * B.foot * 0.52, 0.012 + t.lift, t.z + F[2] * B.foot * 0.52], c = Math.cos(pitch), n = Math.sin(pitch), turn = (x, y) => add(add(ball, F, x * c + y * n), UP, -x * n + y * c);
    const ankle = turn(-B.foot * 0.52, B.ankle), top = add(hip, pelvis, e * B.wide), [knee, end] = bend(top, ankle, B.thigh, B.shin, norm(add(F, l, e * 0.08)));
    return { top, knee, ankle: end, F, turn, L: cross(UP, F) };
  });
  const tw = s.turn + s.twist, fT = ahead(tw), T0 = left(tw), at = [hip]; let dir = UP;
  for (let i = 1; i <= 8; i++) { const k = i / 8; dir = norm(add(add(UP, l, s.tilt * (0.3 - 2.0 * Math.sin(k * Math.PI) * (1 - k * 0.6)) + s.side * k), mixp(f, fT, k), 0.10 * Math.sin(k * 5.4 + 0.3) + s.lean * (0.55 + 0.6 * k))); at.push(add(at[i - 1], dir, B.spine / 8)); }
  const T = norm(add(T0, UP, -s.tilt * 1.1 - s.side * 0.5)), chest = at[8], shrug = s.shrug ?? [0, 0];
  const arms = [1, -1].map((e, i) => { const h = s.hands[i], root = add(add(add(chest, T, e * B.shoulder), dir, (who ? -0.142 : -0.114) + shrug[i]), fT, h.push ?? 0.004), to = add(add(add(hip, l, h.to[0]), UP, h.to[1]), f, h.to[2]), way = (v) => add(add([0, v[1], 0], l, v[0]), f, v[2]), [elbow, hand] = bend(root, h.free ? h.to : to, B.upper, B.fore, norm(way(h.elbow ?? [e * 0.45, -1, -0.55]))); return { root, elbow, hand, h, way, e }; });
  const H = tw + s.look, hf = ahead(H), hl = left(H), stem = norm(add(add(dir, hf, 0.20 + s.nod * 0.42), hl, s.roll * 0.7)), head = add(add(chest, stem, B.neck), hf, 0.012);
  const face = norm(add(hf, UP, -s.nod)), side = norm(add(hl, UP, -s.roll)), up = norm(cross(face, side));
  return { hip, pelvis, at, dir, T, fT, f, l, legs, arms, chest, head, face, crown: up, side, B, s };
}

// a head from under the chin to the crown: height, half width, depth to the front, depth to the back
const SKULL = [[
  [-0.105, 0.012, 0.050, 0.010], [-0.098, 0.028, 0.070, 0.022], [-0.086, 0.038, 0.0805, 0.034], [-0.070, 0.046, 0.0830, 0.046], [-0.048, 0.054, 0.0850, 0.062], [-0.024, 0.0605, 0.0860, 0.080], [0.004, 0.0655, 0.0850, 0.095], [0.032, 0.0690, 0.0860, 0.103], [0.060, 0.0670, 0.0800, 0.102], [0.086, 0.0555, 0.0600, 0.088], [0.104, 0.036, 0.034, 0.062], [0.113, 0.006, 0.004, 0.018]], [
  [-0.112, 0.014, 0.052, 0.010], [-0.104, 0.034, 0.076, 0.020], [-0.090, 0.046, 0.0870, 0.030], [-0.072, 0.054, 0.0885, 0.044], [-0.048, 0.060, 0.0880, 0.062], [-0.022, 0.0645, 0.0880, 0.082], [0.006, 0.0675, 0.0870, 0.096], [0.034, 0.0700, 0.0890, 0.103], [0.062, 0.0680, 0.0830, 0.101], [0.088, 0.0560, 0.0620, 0.087], [0.106, 0.036, 0.035, 0.060], [0.115, 0.006, 0.004, 0.018]]];
/** a point of the head at height y and angle q (0 to the left, a quarter to the front), `more` above the skin */
const headAt = (who, y, q, more = 0) => {
  const [, a, zf, zb] = along(SKULL[who], y), c = Math.cos(q), s = Math.sin(q), x = a * Math.sign(c) * Math.abs(c) ** 0.92; let z = s > 0 ? zf * s ** 0.86 : zb * s, fold = 0;
  if (s > 0) {
    const ax = Math.abs(x), k = who ? 1.12 : 1;
    const nose = (y > 0.020 || y < -0.040 ? 0 : (y > -0.020 ? 0.0150 * soft((0.020 - y) / 0.042) : 0.0150 * soft((y + 0.0365) / 0.0165) ** 0.7)) * bell(x, 0.0120) * k, chin = 0.0080 * bell(y + 0.080, 0.014) * bell(x, 0.024) * k, brow = 0.0030 * bell(y - 0.024, 0.011) * bell(x, 0.050), eye = -0.0040 * bell(y - 0.004, 0.0120) * bell(ax - 0.029, 0.016), lips = 0.0045 * bell(y + 0.051, 0.010) * bell(x, 0.022);
    z += nose + chin + brow + eye + lips;
  }
  const l = Math.hypot(x, z) || 1; return [x + (x / l) * more, y, z + (z / l) * more, fold];
};
function face(b, who, J) {
  b.free = 1; b.turns = 0; const k = J.B.head, on = (v, fold = v[3] ?? 0) => [...add(add(add(J.head, J.side, v[0] * k), J.crown, v[1] * k), J.face, (v[2] - 0.012) * k), fold], base = add(J.chest, J.dir, -0.05), skull = SKULL[who], lo = skull[0][0], hi = skull[skull.length - 1][0];
  b.limb([base, mixp(base, on([0, -0.07, -0.020]), 0.5).slice(0, 3), on([0, -0.062, -0.022]).slice(0, 3), on([0, 0, -0.02]).slice(0, 3)], who ? [0.066, 0.055, 0.055, 0.05] : [0.050, 0.0405, 0.0415, 0.04], 18, 4, SKIN);
  b.turns = 1; b.grid(50, 52, true, SKIN, (v, a) => on(headAt(who, lo + (hi - lo) * (v < 0.8 ? v * 1.06 : 0.848 + 0.152 * Math.sin((v - 0.8) / 0.2 * Math.PI / 2)), a * TAU + 0.62 * Math.cos(a * TAU))));
  for (const e of [1, -1]) b.grid(5, 12, true, SKIN, (v, a) => { const w = a * TAU, r = [1, 0.96, 0.80, 0.45, 0.1][Math.round(v * 4)], o = [0, 0.010, 0.013, 0.007, 0.004][Math.round(v * 4)], y = 0.000 + Math.sin(w) * 0.029 * r - (Math.sin(w) < 0 ? 0.002 : 0), z = -0.006 + Math.cos(w) * 0.0155 * r * (1 + 0.25 * Math.sin(w)) - 0.12 * y, side = headAt(who, clip(y, -0.07, 0.07), e > 0 ? 0.02 : Math.PI - 0.02)[0]; return on([side + e * (o - 0.003 + 0.18 * Math.max(0, -z)), y, z, v > 0.6 ? 0.8 : 0]); });
  if (who) {
  // the hair: a cap from the crown down to a line round the face, over the ears and along the nape
  const line = who ? [[-1.571, -0.052], [-0.95, -0.040], [-0.42, -0.004], [-0.12, 0.014], [0.12, 0.014], [0.30, 0.004], [0.46, 0.034], [0.78, 0.062], [1.571, 0.076]] : [[-1.571, -0.070], [-0.95, -0.058], [-0.40, -0.026], [-0.10, -0.006], [0.10, 0.006], [0.30, 0.014], [0.50, 0.040], [0.82, 0.064], [1.571, 0.076]];
  b.grid(22, 60, true, HAIR, (v, a) => {
    const q = a * TAU, c = Math.cos(q), t = Math.asin(clip(Math.sin(q), -1, 1)), edge = along(line, t)[1], rough = who ? 0.003 * Math.sin(q * 23 + 2 * Math.sin(q * 5)) : 0.0015 * Math.sin(q * 17), top = hi + 0.004, w = Math.sin(v * Math.PI / 2), y = mix(edge + rough, top, Math.cos(v * Math.PI / 2) ** 0.92), front = clip(Math.sin(q));
    const part = who ? c - 0.38 : c - 0.10, body = who ? 0.0115 * (1 - v ** 3) + 0.022 * front * soft((y - 0.050) / 0.05) * (1 - 0.6 * v ** 6) + 0.0025 : 0.0125 * (1 - v ** 4) + 0.0015, lock = (who ? 0.0032 : 0.0016) * Math.sin(q * (who ? 19 : 26) + 3.5 * v + 1.5 * Math.sin(q * 3)) * w, groove = 0.008 * bell(part, 0.035) * front * (1 - v * 0.6);
    const p = headAt(who, clip(y, lo, hi), q, (body + lock - groove) * Math.min(1, w * 1.6)); p[1] = y + (who ? 0.018 : 0.013) * Math.cos(v * Math.PI / 2) ** 2 + (who ? 0.014 * front * bell(v - 0.45, 0.3) : 0); p[2] -= who ? 0.002 : 0.004; if (v < 0.12) p[1] -= 0.004 * (1 - v / 0.12); return on([p[0], p[1], p[2]], clip(groove * 70 + (lock < 0 ? -lock * 130 : 0)));
  });
  } else { // hers falls straight past the jaw and hides the cheek
    b.grid(34, 64, false, HAIR, (v, a) => {
      const w = Math.sin(Math.min(1, v * 1.9) * Math.PI / 2), y = v < 0.526 ? mix(hi + 0.004, 0.028, 1 - Math.cos(Math.min(1, v * 1.9) * Math.PI / 2)) : mix(0.028, -0.112, (v - 0.526) / 0.474), open = 0.02 + 0.70 * soft((0.098 - y) / 0.075) - 0.10 * soft((-0.02 - y) / 0.08), q = Math.PI / 2 + open + a * (TAU - 2 * open), bk = clip(-Math.sin(q));
      const p = headAt(who, Math.max(y, 0.022), q, (0.012 + 0.007 * soft((0.03 - y) / 0.08) - 0.016 * soft((-0.085 - y) / 0.03) + 0.0022 * Math.sin(q * 9 + 2 * Math.sin(q * 3)) * w) * Math.min(1, w * 1.7)); const low = soft((0.0 - y) / 0.11); p[1] = y + 0.014 * Math.cos(Math.min(1, v * 1.9) * Math.PI / 2) ** 2 + 0.046 * low * bk + 0.0025 * Math.sin(q * 13) * low; p[0] *= 1 - 0.10 * low * bk; p[2] += -0.004 + 0.012 * low * clip(Math.sin(q) + 0.5) + 0.020 * low * bk;
      return on([p[0], p[1], p[2]], 0.5 * soft((-0.09 - y) / 0.02));
    });
  }
}
/** a hand: `d` where the fingers point, `s` across the palm towards the thumb */
function hand(b, a, who) {
  const q = who ? 0.92 : 0.82, d = norm(a.h.dir ? a.way(a.h.dir) : sub(a.hand, a.elbow)), s0 = a.way(a.h.across ?? [0, 0, 1]), s = norm(add(s0, d, -dot(s0, d))), n = cross(s, d).map((v) => v * (a.e > 0 ? -1 : 1)), c = a.h.curl ?? 0.35, w = a.hand, ar = norm(sub(a.hand, a.elbow)), thumb = a.h.thumb ?? 0.3;
  b.loft([[add(w, ar, -0.06), s, n, 0.024 * q, 0.019 * q], [add(w, ar, -0.012), s, n, 0.0215 * q, 0.0165 * q], [add(w, d, 0.030 * q), s, n, 0.032 * q, 0.0140 * q], [add(w, d, 0.066 * q), s, n, 0.0375 * q, 0.0125 * q], [add(add(w, d, 0.082 * q), n, -0.002), s, n, 0.0350 * q, 0.0085 * q], [add(w, d, 0.088 * q), s, n, 0.018 * q, 0.003 * q]], 14, 3, SKIN);
  { let p = add(w, d, 0.070 * q), D = d, bent = 0; const rings = [[add(w, d, 0.050 * q), s, n, 0.034 * q, 0.0125 * q]]; for (const [len, k, wide] of [[0.004, 0, 0.036], [0.026, 0.6, 0.0345], [0.022, 0.9, 0.031], [0.018, 0.7, 0.024], [0.008, 0.2, 0.010]]) { bent += c * k * 1.3; D = norm(add(d.map((v) => v * Math.cos(bent)), n, Math.sin(bent))); p = add(p, D, len * q); rings.push([p, s, norm(cross(D, s)), wide * q, (wide < 0.02 ? 0.004 : 0.0105) * q]); } b.loft(rings, 14, 3, SKIN); }
  const t0 = add(add(add(w, d, 0.018 * q), s, 0.018 * q), n, 0.004), t1 = norm(add(add(d, s, 0.45 + thumb), n, 0.35)), t2 = norm(add(add(d, s, 0.05 + thumb * 0.8), n, 0.40)), p1 = add(t0, t1, 0.036 * q), p2 = add(p1, t2, 0.030 * q); b.limb([t0, p1, p2, add(p2, t2, 0.020 * q)], [0.0125 * q, 0.0105 * q, 0.0090 * q, 0.0066 * q], 9, 3, SKIN);
}

// coats by height over the hip joints: height, half width, half depth, how far forward
const COAT = [[
  [-0.74, 0.186, 0.172, -0.012], [-0.55, 0.182, 0.164, -0.014], [-0.30, 0.177, 0.152, -0.016], [-0.12, 0.172, 0.140, -0.018], [0.00, 0.164, 0.128, -0.017], [0.08, 0.146, 0.115, -0.010], [0.150, 0.125, 0.102, 0.000], [0.190, 0.117, 0.096, 0.005], [0.240, 0.122, 0.100, 0.008], [0.32, 0.142, 0.110, 0.012], [0.39, 0.156, 0.113, 0.011], [0.44, 0.163, 0.101, 0.003], [0.474, 0.160, 0.090, -0.003], [0.506, 0.131, 0.077, -0.009], [0.540, 0.088, 0.063, -0.012], [0.575, 0.058, 0.052, -0.010]], [
  [-0.62, 0.206, 0.182, -0.004], [-0.45, 0.202, 0.174, -0.006], [-0.25, 0.194, 0.162, -0.008], [-0.10, 0.188, 0.150, -0.010], [0.02, 0.183, 0.141, -0.010], [0.12, 0.175, 0.132, -0.002], [0.21, 0.176, 0.130, 0.004], [0.32, 0.194, 0.140, 0.010], [0.41, 0.207, 0.143, 0.008], [0.465, 0.213, 0.127, 0.001], [0.510, 0.193, 0.104, -0.008], [0.547, 0.152, 0.086, -0.013], [0.584, 0.106, 0.070, -0.014], [0.625, 0.068, 0.060, -0.012]]];
const HEM = [-0.70, -0.56], FOLDS = [[0.75, 2.45, 4.05, 5.45], [0.55, 2.7, 4.1, 5.5]];

function dress(b, who, J) {
  const { B, at, s, l, f, fT, T } = J, table = COAT[who], hem = HEM[who], wind = s.wind ?? [0, 0];
  const spine = (y) => { if (y < 0) return add(add(J.hip, UP, y), J.f, 0); const x = Math.min(y / B.spine * 8, 9.2), i = Math.max(0, Math.min(7, Math.floor(x))); return add(at[i], sub(at[i + 1], at[i]), x - i); };
  const axes = (y) => { const k = clip(y / B.spine); return [norm(mixp(J.pelvis, T, soft(k * 1.2))), norm(mixp(f, fT, soft(k * 1.2)))]; };
  const legAt = (g, Y) => (Y > g.knee[1] ? mixp(g.top, g.knee, clip((g.top[1] - Y) / Math.max(0.01, g.top[1] - g.knee[1]))) : mixp(g.knee, g.ankle, clip((g.knee[1] - Y) / Math.max(0.01, g.knee[1] - g.ankle[1]))));
  const legSoft = (g, Y) => { const a = legAt(g, Y + 0.07), c = legAt(g, Y), d = legAt(g, Y - 0.07); return [0, 1, 2].map((k) => 0.27 * a[k] + 0.46 * c[k] + 0.27 * d[k]); };
  const mid = (Y) => mixp(legAt(J.legs[0], Y), legAt(J.legs[1], Y), 0.5), waist = 0.195, crossAt = Math.PI / 2 + (who ? 0.42 : 0.36);
  /** the coat's surface at height y over the hips and angle q (0 left, a quarter turn front), `more` above it */
  const level = (y) => { // all that is the same at one height
    const [, a0, d0, off] = along(table, y), [u, w] = axes(y), down = clip(-y / -hem), Y = J.hip[1] + y; let c = spine(y);
    if (y < 0) { const m = mid(Y); c = [mix(c[0], m[0], 0.45 * soft(down * 1.6)) + wind[0] * down ** 1.5, c[1], mix(c[2], m[2], 0.55 * soft(down * 1.6)) + wind[1] * down ** 1.5]; }
    c = add(c, w, off); const rad = (who ? 0.084 : 0.062) + 0.006;
    const legs = y < 0.02 ? J.legs.map((g) => { const p = legSoft(g, Y), k = legSoft(g, g.knee[1]), dy = Y - k[1]; return [p[0] - c[0], p[2] - c[2], rad, k[0] - c[0], k[2] - c[2], rad - (dy > 0 ? 1.0 : 0.03) * (Math.sqrt(dy * dy + 0.0036) - 0.06) - 0.012]; }) : [];
    const F = FOLDS[who], folds = F.map((f, i) => [f + 0.10 * Math.sin(y * 5 + i), 0.25 + 0.09 * chance(i + who * 9), 0.75 + 0.45 * chance(i * 3 + who), 1 - 0.3 * chance(i)]);
    return { y, a0, d0, u, w, down, c, legs, folds, near: soft((0.02 - y) / 0.10) };
  };
  let was = { y: NaN };
  const skin = (y, q, more = 0) => {
    const { a0, d0, u, w, down, c, legs, folds, near } = y === was.y ? was : (was = level(y));
    const cs = Math.cos(q), sn = Math.sin(q), box = y > 0.05 ? 0.90 : 0.96, x = a0 * Math.sign(cs) * Math.abs(cs) ** box, z = d0 * Math.sign(sn) * Math.abs(sn) ** box; let r = Math.hypot(x, z), taut = 0; const dx = x / r, dz = z / r, D = [u[0] * dx + w[0] * dz, u[1] * dx + w[1] * dz, u[2] * dx + w[2] * dz];
    for (const g of legs) { const reach = smax(g[0] * D[0] + g[1] * D[2] + g[2], g[3] * D[0] + g[4] * D[2] + g[5], 0.045), r0 = r; r = mix(r, smax(r, reach, 0.05), near); taut = Math.max(taut, clip((r - r0) * 16 - 0.35)); }
    let cave = 0;
    { // folds: from the hips down in deep soft pleats; under a belt fine gathers; at the small of the back a few that lie across
      const k = soft((0.10 - y) / 0.62), amp = (who ? 0.021 : 0.036) * k * (1 - 0.65 * taut), any = k > 0; let h = 0; if (any) for (const [at0, wd, big, dip] of folds) { let g = q - at0; g -= TAU * Math.round(g / TAU); if (Math.abs(g) < 1.1) h += big * (bell(g, wd) - 0.75 * bell(g - wd * 1.35, wd * 0.55) * dip); }
      r += amp * h; cave += clip(-h * 0.80) * k * (1 - 0.6 * taut);
    }
    { const e = q - crossAt, lap = e > 0 ? 0 : Math.exp(e / 0.30), low = soft((0.50 - y) / 0.12); r += 0.0085 * lap * low + (e > 0 && e < 0.10 ? 0 : 0); cave += (e > 0 ? Math.exp(-e / 0.035) : 0) * 0.85 * low; }   // one front lies over the other
    if (y < -0.10) { const e = q - Math.PI * 1.5, k = soft((-0.10 - y) / 0.12); r += k * (0.007 * (e > 0 ? 0 : Math.exp(e / 0.25))); cave += k * (e > 0 ? Math.exp(-e / 0.045) : 0) * 0.95; } else if (who && y < 0.5) cave += 0.35 * bell(q - Math.PI * 1.5, 0.018);   // the vent, and the seam above it
    r += more; return [c[0] + D[0] * r, c[1] + D[1] * r - (y < hem + 0.02 ? 0 : 0) + (y < 0 ? 0.10 * down ** 3 * clip(r - 0.24) : 0), c[2] + D[2] * r, clip(cave)];
  };
  const top = table[table.length - 1][0], ROWS = 76, COLS = 100, yOf = (v) => mix(top, hem, v);
  b.grid(ROWS, COLS, true, WOOL, (v, a, i) => { const y = yOf(Math.min(1, (i / (ROWS - 3)))); return i < ROWS - 2 ? skin(y, a * TAU) : skin(hem + 0.006 * (i - ROWS + 3), a * TAU, -0.010 * (i - ROWS + 3)); });   // the last rows turn in: the hem has a thickness
  // belts, collars, lapels: strips that lie on the coat
  const strip = (rows, cols, closed, kind, y, q, more, fold = () => 0) => b.grid(rows, cols, closed, kind, (v, a) => { const p = skin(y(v, a), q(v, a), more(v, a)); p[3] = fold(v, a); return p; });
  const over = (v, h) => h * Math.min(1, 7 * v, 7 * (1 - v));
  if (!who) {
    strip(7, 80, true, WOOL, (v) => waist - 0.024 + 0.048 * v, (_, a) => a * TAU, (v) => over(v, 0.0085) - 0.001);
    const knot = skin(waist, Math.PI / 2 - 0.12, 0.016); b.limb([add(knot, l, 0.020), knot.slice(0, 3), add(knot, l, -0.020)], [0.013, 0.018, 0.013], 10, 3, WOOL);
    for (const [e, len] of [[1, 0.30], [-1, 0.25]]) b.grid(16, 8, true, WOOL, (v, a) => { const y = waist - 0.01 - len * v, q = Math.PI / 2 - 0.12 - e * (0.06 + 0.13 * v), p = skin(y, q + Math.cos(a * TAU) * 0.13, 0.007 + 0.003 * Math.sin(a * TAU) + 0.010 * Math.sin(v * 3)); return p; });
  } else {
    strip(8, 40, false, WOOL, (v) => 0.150 + 0.048 * v, (_, a) => Math.PI * (1.12 + 0.76 * a), (v, a) => over(v, 0.0075) * Math.min(1, 12 * a, 12 * (1 - a)));
    for (const q of [1.20, 1.80]) { const c = skin(0.174, Math.PI * q, 0.010), o = norm(sub(c, add(spine(0.174), UP, 0))); b.limb([c.slice(0, 3), add(c, o, 0.004)], [0.0095, 0.0085], 10, 2, TRIM); }
  }
  // lapels: from the crossing up to the shoulder
  for (const e of [1, -1]) b.grid(24, 12, false, WOOL, (v, a) => { const y = mix(who ? 0.29 : 0.27, who ? 0.578 : 0.545, v), wide = (who ? 0.52 : 0.62) * Math.sin(Math.min(1, v * 1.25) * Math.PI * 0.5) ** 0.9 * (v > 0.80 ? 1 - (v - 0.80) * 1.2 : 1), inner = Math.PI / 2 + (e > 0 ? -1 : 1) * (0.02 + 0.30 * v ** 1.3) + (1 - v) * (crossAt - Math.PI / 2) * 0.8, q = inner - e * wide * a; const p = skin(y, q, 0.006 + 0.010 * a * (1 - a) * 4 + 0.004 * a - 0.013 * Math.max(0, a - 0.93) / 0.07); p[3] = 0; return p; });
  // the collar: up at the nape, folded over
  { const n = 44, Y0 = who ? 0.595 : 0.552, open = who ? 0.62 : 0.72, prof = who ? [[0.000, 0.002], [0.032, 0.004], [0.062, 0.012], [0.077, 0.022], [0.072, 0.032], [0.038, 0.038], [0.004, 0.046], [-0.012, 0.046]] : [[0.000, 0.004], [0.030, 0.006], [0.058, 0.014], [0.066, 0.023], [0.056, 0.032], [0.022, 0.042], [-0.016, 0.054], [-0.024, 0.052]];
    b.grid(prof.length * 2 - 1, n, false, WOOL, (v, a, i) => { const [h, o] = along(prof.map((r, k) => [k, ...r]), i / 2).slice(1), q = Math.PI / 2 + open + a * (TAU - 2 * open), bk = clip(-Math.sin(q)) ** 0.7, fr = clip(Math.sin(q) * 1.4), [u, w] = axes(Y0), c = add(add(spine(Y0), w, -0.006), J.dir, h * (0.62 + 0.38 * bk) - 0.040 * fr - 0.004), rx = (who ? 0.066 : 0.056) + o * (0.90 + 0.35 * Math.abs(Math.cos(q))), rz = (who ? 0.062 : 0.052) + o; const p = add(add(c, u, Math.cos(q) * rx), w, Math.sin(q) * rz); return [...p, i < 3 ? 0.7 : 0]; }); }

  b.free = 1; J.arms.forEach((a, i) => { // sleeves: wide enough to fold inside the elbow
    const e = a.e, inner = add(add(a.root, T, -e * 0.058), J.dir, 0.016), P = [inner, a.root, mixp(a.root, a.elbow, 0.45), mixp(a.root, a.elbow, 0.86), mixp(a.elbow, a.hand, 0.14), mixp(a.elbow, a.hand, 0.55), mixp(a.elbow, a.hand, 0.92), mixp(a.elbow, a.hand, 0.97)], el = mixp(P[3], P[4], 0.5), R = who ? [0.040, 0.0560, 0.0540, 0.0485, 0.0470, 0.0440, 0.0420, 0.0410] : [0.032, 0.0460, 0.0450, 0.0400, 0.0390, 0.0375, 0.0375, 0.0365];
    const ua = norm(sub(a.elbow, a.root)), fa = norm(sub(a.hand, a.elbow)), hollow = norm(sub(fa, ua)), bentBy = clip(1 - dot(ua, fa)), side = norm(cross(ua, Math.abs(bentBy) > 0.02 ? hollow : fT)), curve = (x) => { const n = P.length - 1, k = Math.min(n - 1, Math.floor(x)), g = x - k, Q = (m) => P[Math.max(0, Math.min(n, m))], A = Q(k - 1), C = Q(k), D = Q(k + 1), E = Q(k + 2); return [0, 1, 2].map((m) => 0.5 * (2 * C[m] + (D[m] - A[m]) * g + (2 * A[m] - 5 * C[m] + 4 * D[m] - E[m]) * g * g + (3 * C[m] - A[m] - 3 * D[m] + E[m]) * g ** 3)); };
    b.grid(48, 22, true, WOOL, (v, ang) => {
      const x = v * (P.length - 1), c = curve(x), d = norm(sub(curve(Math.min(P.length - 1, x + 0.05)), curve(Math.max(0, x - 0.05)))), n1 = norm(add(side, d, -dot(side, d))), n2 = cross(d, n1), q = ang * TAU, inn = Math.sin(q) * Math.sign(dot(n2, hollow) || 1), k = Math.min(P.length - 2, Math.floor(x)); let r = mix(R[k], R[k + 1], soft(x - k)), cave = 0;
      const near = bell(x - 3.5, 1.0) * (0.30 + bentBy), n = Math.sin((x - 3.5) * 6.0 + 1.0 * Math.cos(q)); r += near * 0.0060 * n * clip(inn) - near * 0.006 * clip(inn); cave += near * clip(-n) * clip(inn) * 0.8;
      const low = bell(x - 5.6, 1.1), m = Math.sin(x * 7.0 + 2.2 * Math.sin(q + i)); r += low * 0.0008 * m;
      
      return [c[0] + n1[0] * Math.cos(q) * r + n2[0] * Math.sin(q) * r, c[1] + n1[1] * Math.cos(q) * r + n2[1] * Math.sin(q) * r, c[2] + n1[2] * Math.cos(q) * r + n2[2] * Math.sin(q) * r, clip(cave)];
    });
    hand(b, a, who);
  });

  b.free = 0; J.legs.forEach((g) => {
    const F = B.foot, back = g.F.map((v) => -v), foot = (x, y, h, wide) => [g.turn(x * F, y), g.L, norm(sub(g.turn(x * F, y + 0.01), g.turn(x * F, y))), wide, h];
    if (who) {
      b.loft([foot(-0.74, 0.034, 0.004, 0.004), foot(-0.725, 0.034, 0.026, 0.020), foot(-0.66, 0.036, 0.034, 0.030), foot(-0.46, 0.045, 0.043, 0.034), foot(-0.22, 0.036, 0.034, 0.036), foot(0.02, 0.020, 0.024, 0.045), foot(0.18, 0.012, 0.019, 0.044), foot(0.31, 0.008, 0.016, 0.036), foot(0.38, 0.006, 0.011, 0.021), foot(0.395, 0.005, 0.002, 0.003)], 18, 3, SHOE);
      const hemAt = add(g.turn(-0.50 * F, B.ankle - 0.030), back, 0.006), shin = (k) => mixp(g.knee, hemAt, k), ring = (p, a, d) => [p, g.L, g.F, a, d];
      b.loft([ring(mixp(g.top, g.knee, 0.4), 0.088, 0.098), ring(mixp(g.top, g.knee, 0.86), 0.077, 0.084), ring(shin(0.12), 0.073, 0.079), ring(shin(0.42), 0.074, 0.083), ring(shin(0.70), 0.072, 0.084), ring(add(shin(0.86), g.F, 0.004), 0.072, 0.086), ring(add(shin(0.94), g.F, -0.002), 0.071, 0.081), ring(add(shin(1.0), g.F, 0.006), 0.072, 0.088), ring(add(shin(1.0), g.F, 0.006), 0.060, 0.074)], 24, 5, CLOTH);
    } else {
      b.loft([foot(-0.70, 0.036, 0.004, 0.004), foot(-0.685, 0.036, 0.024, 0.016), foot(-0.62, 0.038, 0.032, 0.025), foot(-0.44, 0.048, 0.044, 0.030), foot(-0.20, 0.038, 0.034, 0.031), foot(0.02, 0.021, 0.025, 0.037), foot(0.18, 0.010, 0.015, 0.033), foot(0.30, 0.007, 0.012, 0.024), foot(0.37, 0.005, 0.007, 0.012), foot(0.385, 0.004, 0.002, 0.002)], 16, 3, SHOE);
      const h0 = g.turn(-0.57 * F, 0.022), h1 = g.turn(-0.56 * F - 0.004, 0.000); b.limb([h0, mixp(h0, h1, 0.5), h1], [0.0265, 0.0235, 0.0215], 12, 2, SHOE);
      b.loft([[g.turn(-0.50 * F, 0.060), g.L, g.F, 0.0375, 0.0455], [g.turn(-0.50 * F, 0.095), g.L, g.F, 0.0385, 0.0465], [add(g.turn(-0.50 * F, 0.128), g.F, 0.002), g.L, g.F, 0.0420, 0.0500], [add(g.turn(-0.50 * F, 0.130), g.F, 0.002), g.L, g.F, 0.0360, 0.0440]], 18, 3, SHOE);
      b.limb([mixp(g.top, g.knee, 0.5), mixp(g.top, g.knee, 0.85), add(g.knee, g.F, 0.004), add(mixp(g.knee, g.ankle, 0.16), back, 0.006), add(mixp(g.knee, g.ankle, 0.34), back, 0.014), add(mixp(g.knee, g.ankle, 0.58), back, 0.007), mixp(g.knee, g.ankle, 0.84), g.ankle], [0.074, 0.056, 0.050, 0.0480, 0.0530, 0.0440, 0.0345, 0.0340], 18, 3, CLOTH);
    }
  });
  // what keeps the light from above away
  b.ball(add(J.head, J.crown, 0.012), 0.092); b.ball(spine(0.44), 0.150); b.ball(spine(0.30), 0.140); b.ball(spine(0.14), 0.125); b.ball(spine(0.0), 0.150); b.ball(spine(-0.20), 0.160); b.ball(spine(-0.42), 0.165); if (!who) b.ball(spine(-0.58), 0.165);
  for (const e of [1, -1]) b.ball(add(add(J.chest, T, e * 0.13), J.dir, -0.08), 0.085);
  b.sleeve = b.balls.length * 4;   // a sleeve that swings past the skirt leaves no spots on it
  for (const a of J.arms) for (const [p, q, k, r] of [[a.root, a.elbow, 0.2, 0.062], [a.root, a.elbow, 0.55, 0.058], [a.root, a.elbow, 0.95, 0.052], [a.elbow, a.hand, 0.45, 0.046], [a.elbow, a.hand, 0.95, 0.040]]) b.ball(mixp(p, q, k), r * (who ? 1 : 0.86));
}

/** one step cycle, `u` 0…1, `S` metres long; the foot on the ground goes straight back at the pace of the walk */
const step = (who, u, S, e) => {
  const v = ((u % 1) + 1) % 1, stay = 0.64, x = e * (who ? 0.056 : 0.036);
  if (v < stay) return { x, z: S * (stay / 2 - v), yaw: e * 0.10, heel: -0.13 * (1 - ramp(v, 0, 0.10)) + 0.34 * ramp(v, stay - 0.16, stay) ** 1.4, lift: 0.0 };
  const k = (v - stay) / (1 - stay); return { x: x + e * 0.012 * Math.sin(k * Math.PI), z: S * (-stay / 2 + stay * soft(k) * 1.0), yaw: e * 0.10, heel: mix(0.34, -0.13, soft(k * 1.3)), lift: 0.020 * Math.sin(k * Math.PI) ** 1.2 };
};
/** a pose of the walk */
const walk = (who, u, S, o = {}) => {
  const a = u * TAU, B = BUILD[who], sw = Math.cos(a - 0.05), side = (e) => ({ to: [e * (who ? 0.232 : 0.200), (who ? -0.062 : -0.045) + 0.012 * sw * e, 0.015 - e * sw * 0.13 * (o.arms ?? 1)], dir: [-e * 0.10, -1, 0.20 - e * 0.18 * sw], across: [-e * 0.25, 0, 1], curl: 0.42, elbow: [e * 0.10, -1, -1.1] });
  return { dip: 0.018 + 0.010 * Math.cos(a * 2) + (who ? 0 : 0.004), sway: (who ? 0.030 : 0.040) * Math.sin(a + 0.35), tilt: (who ? 0.075 : 0.125) * Math.sin(a + 0.35), turn: -0.10 * sw, twist: (who ? 0.17 : 0.21) * sw, lean: 0.035 + (o.lean ?? 0), side: -0.01 * Math.sin(a), look: (o.look ?? 0) - 0.08 * sw, nod: o.nod ?? 0.08, roll: o.roll ?? 0, shrug: o.shrug,
    feet: [step(who, u, S, 1), step(who, u + 0.5, S, -1)], hands: [o.left ?? side(1), o.right ?? side(-1)], wind: [0, -0.05] };
};
const STEPS = 10, PACE = 0.90;
/** standing, the weight on one leg: `w` 1 on the left, −1 on the right */
const stand = (who, w, o = {}) => { const g = who ? 1.1 : 0.85, hang = (e) => ({ to: [e * (who ? 0.235 : 0.202) + w * 0.01, who ? -0.060 : -0.045, 0.015], dir: [0, -1, 0.16], across: [-e * 0.3, 0, 1], curl: 0.45, elbow: [e * 0.4, -1, -0.8] });
  return { dip: 0.012, sway: w * 0.036, tilt: w * 0.095, turn: -w * 0.08, twist: w * 0.10, lean: 0.01, side: w * 0.02, look: 0, nod: 0.10, roll: 0, wind: [0, 0], feet: [{ x: 0.075 * g, z: w > 0 ? -0.02 : 0.07, yaw: w > 0 ? 0.10 : 0.34, heel: 0, lift: 0 }, { x: -0.075 * g, z: w > 0 ? 0.07 : -0.02, yaw: w > 0 ? -0.34 : -0.10, heel: 0, lift: 0 }], ...o, hands: [o.left ?? hang(1), o.right ?? hang(-1)] }; };
const pocket = (who, e) => ({ to: [e * (who ? 0.170 : 0.150), 0.005, 0.055], dir: [-e * 0.2, -1, 0.35], across: [-e * 0.3, 0, 1], curl: 0.3, elbow: [e * 1.0, -0.4, -0.9] });
/** what arms and head do while the legs go on walking; and, whole, how the two of them hold each other */
const POSES = {
  plain: (who) => walk(who, 0.25, PACE, { arms: 0.4, nod: 0.05 }),
  want: (who) => walk(who, 0.18, PACE, { arms: 0.3, nod: 0.26, roll: -0.05, lean: 0.03, left: { to: [0.180, 0.150, 0.405], dir: [0.15, 0.10, 1], across: [-1, 0.35, 0], curl: 0.30, elbow: [1.1, -1, -0.4] } }),
  falter: (who) => walk(who, 0.18, PACE, { arms: 0.3, nod: 0.52, roll: -0.12, look: 0.35, left: { to: [0.230, 0.090, 0.275], dir: [0.10, -0.35, 1], across: [-1, 0.2, 0.1], curl: 0.66, elbow: [1.2, -1, -0.5] } }),
  wait: (who) => stand(who, who ? 1 : -1, who ? { nod: 0.50, look: 0.10, roll: 0.05, lean: 0.02, left: pocket(1, 1), right: pocket(1, -1) } : { nod: 0.40, look: 0.20, roll: -0.08 }),
  bowed: (who) => walk(who, 0.25, PACE, { arms: 0.25, nod: 0.62, lean: 0.035, look: who ? -0.10 : 0.12, left: who ? pocket(1, 1) : undefined, right: who ? pocket(1, -1) : undefined }),
  back: (who) => walk(who, 0.25, PACE, { arms: 0.3, nod: 0.12, look: who ? 1.10 : -1.10, roll: 0.05 }),
  greet: (who) => walk(who, 0.25, PACE, { arms: 0.25, nod: 0.62, look: -0.50, roll: 0.04, lean: 0.20 }),
  hold: (who) => who ? stand(1, 1, { lean: 0.085, nod: 0.62, look: 0.25, roll: 0.16, left: { to: [0.120, 0.215, 0.400], dir: [-1, 0.10, 0.02], across: [0, 1, 0], curl: 0.10, elbow: [1, -0.45, 0.1] }, right: { to: [-0.150, 0.360, 0.405], dir: [1, 0.25, 0.02], across: [0, 1, 0], curl: 0.10, elbow: [-1, -0.5, 0.1] } })
    : stand(0, -1, { lean: 0.105, nod: 0.34, look: 0.30, roll: 0.20, left: { to: [0.120, 0.690, 0.340], dir: [-0.75, -0.20, 0.55], across: [-0.5, 0.2, -0.8], curl: 0.22, elbow: [1, 0.15, -0.1] }, right: { to: [-0.165, 0.340, 0.390], dir: [1, 0.30, 0.15], across: [0, 1, 0], curl: 0.12, elbow: [-1, -0.35, 0.1] } }),
};
/** wool, hair and skin as in a soft black-and-white photograph: matte, broad light from above, folds only as slightly darker lines, a thin edge of light on shoulder and hair on the side of the lamps. Linear light. `nape` 1 on the head; `lamp` where the light comes from, w how strong its edge is; `mid` the middle of the figure */
const PERSON = `
  fn speck(p: vec2f) -> f32 { let i = floor(p); let f = fract(p); let w = f * f * (3.0 - 2.0 * f); let a = fract(sin(dot(i, vec2f(127.1, 311.7))) * 43758.5453); let b = fract(sin(dot(i + vec2f(1.0, 0.0), vec2f(127.1, 311.7))) * 43758.5453); let c = fract(sin(dot(i + vec2f(0.0, 1.0), vec2f(127.1, 311.7))) * 43758.5453); let d = fract(sin(dot(i + vec2f(1.0, 1.0), vec2f(127.1, 311.7))) * 43758.5453); return mix(mix(a, b, w.x), mix(c, d, w.x), w.y) - 0.5; }
  fn litPerson(wp: vec3f, n0: vec3f, eye: vec3f, look: vec4f, open: f32, who: f32, nape: f32, lamp: vec4f, mid: vec2f) -> vec3f {
    let v = normalize(eye - wp); var n = normalize(n0); let turn = dot(n, v); n = select(normalize(n + v * max(0.05 - turn, 0.0)), -n, turn < -0.45);
    let kind = look.x; let clear1 = clamp(open, 0.0, 1.0); let wool = step(1.5, kind) * step(kind, 2.5); let hair = step(0.5, kind) * step(kind, 1.5);
    var alb = 0.012;
    if (kind < 0.5) { let front = smoothstep(0.24, 0.11, abs(look.y - 0.25)) * nape; alb = mix(mix(mix(0.200, 0.066, who), mix(0.110, 0.070, who), nape), 0.022, front); }
    else if (kind < 1.5) { alb = 0.0105; } else if (kind < 2.5) { alb = mix(0.345, 0.0300, who); } else if (kind < 3.5) { alb = mix(0.034, 0.0175, who); }
    // the large form counts, not each fold: the way out from the middle of the body, with a little of the cloth itself
    let away = wp.xz - mid; let big = normalize(vec3f(away.x, 0.05 + 0.10 * smoothstep(1.15, 1.45, wp.y), away.y)); let m = normalize(mix(n, big, 0.50 * wool)); let soft1 = 0.5 + 0.5 * dot(m, lamp.xyz);
    let top = smoothstep(0.35, 0.95, n.y) * smoothstep(0.9, 1.3, wp.y); let tall = smoothstep(0.0, 1.55, wp.y);
    var c = alb * (0.16 + 0.80 * soft1 * soft1 * (0.62 + 0.38 * soft1) + 0.16 * top) * mix(0.42, 1.0, smoothstep(0.15, 0.95, clear1)) * (0.52 + 0.48 * tall) * (1.0 + 0.55 * who * smoothstep(1.6, 9.0, lamp.w));
    let nap = speck(look.yz * vec2f(310.0, 330.0)) * 0.60 + speck(look.yz * vec2f(150.0, 170.0) + 7.0) * 0.40; c *= 1.0 + nap * mix(0.26, 0.42, wool);
    let side = 1.0 - max(dot(n, v), 0.0); let upper1 = smoothstep(1.16, 1.36, wp.y) * (1.0 - step(2.5, kind)); let to = smoothstep(0.25, 0.80, dot(n, normalize(vec3f(lamp.x, 0.42, lamp.z - 0.25))));
    c += lamp.w * upper1 * to * smoothstep(mix(0.42, 0.30, smoothstep(1.6, 9.0, lamp.w) * who), 0.84, side) * mix(mix(0.26, 0.135, who), mix(0.150, 0.105, who), hair) * (1.0 + nap * 0.5) * smoothstep(0.35, 0.8, clear1);
    return vec3f(c);
  }`;
// ---- the door, traced ray by ray: lamps under a round roof, four wings of ribbed glass on one axis, a mosaic floor, and the wet stones in front of it
const F = 652, EYE = [0, 1.75, 5.2], AXIS = 190, HORIZON = 119, TURN = 1.09, FACE = [-Math.sin(TURN), Math.cos(TURN)], ALONG = [-FACE[0], -FACE[1]], ACROSS = [Math.cos(TURN), Math.sin(TURN)];   // FACE: out to the street; ALONG: in from the street, the way the words run; ACROSS: along the front of the house
const floorAt = (x, y) => { const d = EYE[1] * F / (HORIZON - y); return [(x - AXIS) * d / F, EYE[2] - d]; };
const RIM = [[-436, -150], [-426, -186], [-372, -181], [-352, -204], [-268, -200], [-240, -219], [-120, -215], [-104, -222], [36, -220], [60, -213], [168, -217], [184, -222], [318, -218], [338, -208], [430, -200], [456, -166], [442, -126], [452, -94], [428, -60], [430, -40], [372, -30], [340, -14], [262, -18], [210, -6], [96, -12], [40, -4], [-62, -20], [-88, -34], [-196, -32], [-214, -50], [-330, -52], [-344, -66], [-424, -74], [-414, -112]];
const DOOR = (rim) => `
  const R: f32 = 1.35; const HC: f32 = 2.25; const RC: f32 = 1.50; const HT: f32 = 2.47; const RW: f32 = 1.27; const HW: f32 = 2.20; const REED: f32 = 0.063;
  var<private> gCol: vec3f; var<private> gTr: vec3f; var<private> gHit: vec4f; var<private> gFoot: f32;
  fn sm(d: f32, w: f32) -> f32 { return clamp(0.5 - d / max(w, 0.0001), 0.0, 1.0); }
  fn span(a0: f32, a1: f32, lo: f32, hi: f32) -> f32 { return max(lo - max(a0, a1), min(a0, a1) - hi); }
  fn wrap(a: f32) -> f32 { return a - TAU * round(a / TAU); }
  /** what lacquer, brass and glass see around them: the ring of lamps above, a pale hall behind, the last light over the street */
  var<private> gBend: f32 = 1.0; var<private> gThrough: f32 = 0.0; var<private> gSlope: vec2f = vec2f(0.0); var<private> gSlip: f32 = 0.0;
  /** the round wall at an angle: x how far inside a wall (below 0: an opening), y the way it goes on */
  fn walled(an: f32) -> vec2f { let rel = wrap(an - u.facing); let far1 = wrap(rel - PI); let a1 = max(-rel - 0.995, rel - 0.785398); let a2 = abs(far1) - 0.785398; return select(vec2f(a2 * R, sign(far1)), vec2f(a1 * R, select(1.0, -1.0, -rel - 0.995 > rel - 0.785398)), a1 < a2); }
  /** each rib shows one narrow strip of whoever stands behind it, never turned over; farther off the strips slip out of line */
  fn calmer(x: vec3f, deep: f32) -> vec3f { let k = min(1.0, 0.0165 / max(u.lens * gBend * deep, 0.0001)); return x - (vec3f(gSlope.x, 0.0, gSlope.y) * deep * (1.0 - k) + vec3f(1.0, 0.0, 0.0) * gSlip * clamp(deep - 0.62, 0.0, 1.3)) * gThrough; }
  fn dimmed(c: vec4f, deep: f32) -> vec4f { return vec4f(c.rgb * mix(1.0, 0.58, gThrough * smoothstep(0.55, 1.1, deep) * (1.0 - u.warm)), c.a); }
  fn around(d: vec3f) -> f32 { let up = smoothstep(0.25, 0.95, d.y); let hall = pow(max(dot(normalize(vec2f(d.x, d.z) + 0.0001), vec2f(0.574, -0.819)), 0.0), 3.0) * smoothstep(-0.5, 0.2, d.y) * (1.0 - up); let street = pow(max(dot(normalize(vec2f(d.x, d.z) + 0.0001), vec2f(-0.90, 0.42)), 0.0), 5.0) * smoothstep(-0.3, 0.3, d.y) * (1.0 - up); return 1.15 * up + 0.42 * hall + 0.55 * street + 0.03; }
  fn lacquer(n: vec3f, d: vec3f) -> vec3f { let f = 0.032 + 0.80 * pow(1.0 - clamp(-dot(n, d), 0.0, 1.0), 5.0); let m = reflect(d, n); return vec3f(0.0048, 0.0053, 0.0053) * (1.0 + 2.0 * max(n.y, 0.0)) + f * around(m) * mix(vec3f(0.96, 1.0, 0.99), vec3f(1.10, 0.96, 0.76), u.warm); }
  fn brass(n: vec3f, d: vec3f, worn: f32) -> vec3f { let r = reflect(d, n); let e = around(r); return mix(vec3f(0.30, 0.205, 0.095), vec3f(0.78, 0.56, 0.28), worn) * (0.10 + 0.95 * e); }
  fn person(x: vec3f, at: vec4f, cell: f32, foot: f32) -> vec4f {
    let q = vec2f(((x.x - at.x) * at.w - (x.z - at.y) * at.z) / 1.3 + 0.5, (x.y + 0.05) / 2.0);
    if (q.x <= 0.004 || q.x >= 0.996 || q.y <= 0.0 || q.y >= 1.0) { return vec4f(0.0); }
    return tex.folk(vec2f((q.x + cell) * 0.5, 1.0 - q.y), clamp(log2(foot / 0.0024), 0.0, 5.0));
  }
  /** the lit hall as the glass shows it: calm, tall soft windows, nothing of the desk behind */
  fn beyond(x: vec3f, d: vec3f) -> vec3f {
    let az = atan2(d.x, -d.z); let y = 1.70 + d.y / length(d.xz) * 5.0 + 0.0 * x.y; let win = 0.5 + 0.5 * cos(az * 13.0 + 0.7 + 1.3 * sin(az * 5.0)); let high = smoothstep(-0.5, 2.3, y);
    let v = mix(0.13, 0.60, high) * mix(0.36, 1.32, smoothstep(0.15, 0.85, win) * smoothstep(-0.2, 0.7, y)) + 0.05;
    return v * u.lit * (1.0 + 0.45 * u.sky.y) * mix(vec3f(0.955, 1.0, 0.975), vec3f(1.52, 0.90, 0.33), u.warm);
  }
  /** whether a ray comes by one of the two while they are outside the door */
  fn passes(o: vec3f, d: vec3f) -> bool {
    for (var i = 0; i < 2; i++) { let c = select(u.her, u.him, i == 1); let out1 = select(u.there.z * u.there.x, u.there.w * u.there.y, i == 1); if (out1 > 0.0) { let n = c.zw; let k = dot(c.xy - o.xz, n) / dot(d.xz, n); let h = o + d * k; if (k > 0.0 && abs((h.x - c.x) * n.y - (h.z - c.y) * n.x) < 0.64 && h.y > -0.05 && h.y < 1.95) { return true; } } }
    return false;
  }
  /** follows a ray through the door. gCol: what it brought back; gTr: what gets through; gHit: where it met the floor (w 1) */
  fn follow(o0: vec3f, d0: vec3f, foot0: f32, far: f32) {
    var o = o0; var d = d0; var tr = vec3f(1.0); var col = vec3f(0.0); var gone = far; var last = -1; gHit = vec4f(0.0); var sp = 0.0; var since = 0.0; gThrough = 0.0;
    let cs = cos(u.spin); let sn = sin(u.spin);
    for (var i = 0; i < 11; i++) {
      var t = 1.0e6; var id = -1;
      if (d.y < -0.0001 && last != 5) { t = -o.y / d.y; id = 5; }
      if (d.y > 0.0001) { let k = (HC - o.y) / d.y; let q = o.xz + d.xz * k; if (k > -0.02 && dot(q, q) < RC * RC) { t = max(k, 0.0); id = 6; } }
      let a = dot(d.xz, d.xz); let b = dot(o.xz, d.xz); let c = dot(o.xz, o.xz) - R * R; let disc = b * b - a * c;
      if (disc > 0.0) { let s = sqrt(disc); let k0 = (-b - s) / a; let k1 = (-b + s) / a; if (k0 > -0.00002 && k0 < t && o.y + d.y * k0 < HC) { t = k0; id = 0; } else if (k1 > -0.00002 && k1 < t && k0 <= -0.00002 && o.y + d.y * k1 < HC) { t = k1; id = 0; } }
      let lo = vec2f(cs * o.x + sn * o.z, -sn * o.x + cs * o.z); let ld = vec2f(cs * d.x + sn * d.z, -sn * d.x + cs * d.z);   // in the turning frame: wings along both axes
      if (last != 1) { let k = -lo.y / ld.y; let x = lo.x + ld.x * k; let y = o.y + d.y * k; if (k > -0.00002 && k < t && abs(x) < RW + 0.03 && y > 0.0 && y < HW + 0.02) { t = k; id = 1; } }
      if (last != 2) { let k = -lo.x / ld.x; let x = lo.y + ld.y * k; let y = o.y + d.y * k; if (k > -0.00002 && k < t && abs(x) < RW + 0.03 && y > 0.0 && y < HW + 0.02) { t = k; id = 2; } }
      if (last != 3) { let k = -b / a; let q = o.xz + d.xz * k; if (k > -0.00002 && k < t && dot(q, q) < 0.0036 && o.y + d.y * k < HC) { t = k; id = 3; } }
      if (last != 7 && u.there.x > 0.0) { let n = vec2f(u.her.z, u.her.w); let k = dot(u.her.xy - o.xz, n) / dot(d.xz, n); let h = o.xz + d.xz * k; if (k > -0.00002 && k < t && (u.there.z > 0.5 || dot(h, h) < R * R - 0.004)) { t = k; id = 7; } }
      if (last != 8 && u.there.y > 0.0) { let n = vec2f(u.him.z, u.him.w); let k = dot(u.him.xy - o.xz, n) / dot(d.xz, n); let h = o.xz + d.xz * k; if (k > -0.00002 && k < t && (u.there.w > 0.5 || dot(h, h) < R * R - 0.004)) { t = k; id = 8; } }
      if (id < 0) { break; }
      if (o0.y > HC || o.y + d.y * t > HC + 0.001) { break; }
      let x = o + d * t; gone += t; let foot = foot0 * gone + sp * (gone - since);
      if (id == 5) {
        let r = length(x.xz); if (gThrough > 0.5 && r > R) { let calm = mix(vec3f(0.17, 0.176, 0.171) * mix(vec3f(1.0), vec3f(1.55, 0.98, 0.42), u.warm), beyond(x, vec3f(d.x, 0.0, d.z)), smoothstep(1.3, 9.0, r)); col += tr * calm; tr = vec3f(0.0); break; }
        gHit = vec4f(x, 1.0); gFoot = foot; break; }
      if (id == 6) { // the ceiling of the roof, black, with a ring of small lamps set in brass
        let r = length(x.xz); let an = atan2(x.z, x.x); let m = an / (TAU / 18.0); let near = (m - round(m)) * (TAU / 18.0) * 1.12; let e = length(vec2f(near, r - 1.12)); let fy = foot / max(abs(d.y), 0.04);
        var k = lacquer(vec3f(0.0, -1.0, 0.0), d) * 0.6 + vec3f(0.030, 0.031, 0.030) * (0.4 + 2.6 * exp(-e * 9.0)) ;
        k = mix(k, brass(vec3f(0.0, -1.0, 0.0), d, 0.6) + 0.05, sm(abs(r - 1.12) - 0.085, fy) * 0.85); k = mix(k, brass(vec3f(0.0, -1.0, 0.0), d, 0.3) * 0.7, sm(abs(r - 1.44) - 0.016, fy));
        k += vec3f(0.35) * exp(-e * 26.0) * u.lit; k = mix(k, mix(vec3f(1.0, 0.985, 0.94), vec3f(1.0, 0.80, 0.46), u.warm) * (0.25 + 2.6 * u.lit), sm(e - 0.050, fy));
        col += tr * k; tr = vec3f(0.0); break;
      }
      if (id == 3) { // the axis
        let w = length(x.xz); let ew = sm(w - 0.046, foot * 1.4); let sd = normalize(vec2f(-d.z, d.x)); let q = clamp(dot(x.xz, sd) / 0.046, -1.0, 1.0); let bk = -normalize(d.xz); let n2 = sd * q + bk * sqrt(max(1.0 - q * q, 0.0)); let n = vec3f(n2.x, 0.0, n2.y);
        var k = lacquer(n, d); k = mix(k, brass(n, d, 0.7), max(sm(abs(x.y - 1.02) - 0.10, foot), max(sm(x.y - 0.10, foot), sm(2.10 - x.y, foot)))); col += tr * k * ew; tr *= 1.0 - ew;
      }
      if (id == 0) { // the two curved walls: posts, rails, and the ribs, each a lens standing upright
        let an = atan2(x.z, x.x); let wl = walled(an); let n2 = x.xz / R; let into = dot(n2, d.xz) / length(d.xz); let fx = foot / max(abs(into), 0.10); let arc = wl.x;
        let wall = sm(-arc, fx); let rail = max(sm(x.y - 0.13, foot), sm(2.16 - x.y, foot)) * wall; let post = sm(abs(arc) - 0.030, fx);
        let side = sign(into); let n = vec3f(-n2.x * side, 0.0, -n2.y * side); let tan2 = vec2f(-n2.y, n2.x); let solid = max(post, rail);
        if (solid > 0.001) { let c0 = clamp(arc / 0.030, -1.0, 1.0) * select(0.0, 1.0, post > 0.5); let gs = wl.y; let nn = normalize(n + vec3f(tan2.x, 0.0, tan2.y) * c0 * 1.1 * gs); var k = lacquer(nn, d); let bead = max(sm(abs(x.y - 0.135) - 0.007, foot), sm(abs(x.y - 2.155) - 0.007, foot)) * wall * (1.0 - post); k = mix(k, brass(n, d, 0.6), bead); if (gThrough > 0.5 && x.y < 1.0) { k = mix(k, vec3f(0.130, 0.136, 0.131) * mix(vec3f(1.0), vec3f(1.55, 0.98, 0.42), u.warm), 0.85); } col += tr * k * solid; tr *= 1.0 - solid; }
        if (wall > 0.0) {
          let ph = an * R / REED; let s = fract(ph) * 2.0 - 1.0; let ds = 2.0 * fx / REED; let fine = 1.0 - smoothstep(0.55, 1.5, ds); let lens = u.lens * gBend; let drop = HC - x.y;
          let slope = -s * (1.0 + 0.30 * s * s) * lens * fine; let into2 = normalize(vec3f(d.x + tan2.x * slope, d.y, d.z + tan2.y * slope));
          if (into > 0.0) { // the far wall: behind it only the light of the hall
            var k = beyond(x, into2); if (gThrough < 0.5) { k *= 1.0 + fine * (0.40 * exp(-pow((s + 0.74) / 0.16, 2.0)) - 0.62 * smoothstep(0.60, 1.0, s) - 0.10); } else { k *= 0.90; }
            col += tr * k * wall; tr *= 1.0 - wall;
          } else {
            let w1 = max(0.065, ds * 0.5); let line = exp(-pow((s + 0.80) / w1, 2.0)) * 0.065 / w1; let seam = max(smoothstep(0.68 - ds * 0.3, 0.94, s), 0.9 * smoothstep(0.86 - ds * 0.3, 1.0, -s));
            let m = an / (TAU / 18.0) + 0.2; let off = m - round(m); let w2 = max(0.085, ds * 0.5); let s0 = off * 1.5 + 0.10; let glint = exp(-pow((s - s0) / w2, 2.0)) * 0.085 / w2 * (1.0 - 1.2 * abs(off)) * (exp(-drop * 1.35) * 1.15 + 0.05);
            let warm = mix(vec3f(0.95, 1.0, 0.975), vec3f(1.35, 0.92, 0.42), u.warm); let high = 0.30 + 0.70 * exp(-drop * 0.75);
            col += tr * wall * u.lit * (warm * (line * 0.34 * high + glint * 1.10) * fine + mix(vec3f(0.020, 0.030, 0.025), vec3f(0.040, 0.026, 0.010), u.warm) * seam * fine + warm * 0.012);
            tr *= mix(vec3f(1.0), mix(vec3f(0.93, 0.965, 0.945), vec3f(0.97, 0.945, 0.90), u.warm) * mix(vec3f(1.0), mix(vec3f(0.22, 0.34, 0.285), vec3f(0.34, 0.27, 0.17), u.warm), seam * fine) * (1.0 - 0.10 * s * s * fine), wall);
            d = into2; gSlope = tan2 * slope; gSlip = (hash1(floor(ph) + 40.0) - 0.5) * 0.075; sp = lens * mix(1.2, (1.0 + 0.9 * s * s) * ds, fine); since = gone; gThrough = 1.0;
          }
        }
        o = x + d * 0.003; last = 0; if (max(tr.x, tr.y) < 0.012) { break; } continue;
      }
      if (id == 1 || id == 2) { // a wing: a slim frame of black steel, plain glass, a brass bar on both sides
        var q = vec2f(lo.x + ld.x * t, x.y); var dn = ld.y; var da = ld.x; var ax = vec2f(cs, sn); if (id == 2) { q = vec2f(lo.y + ld.y * t, x.y); dn = ld.x; da = ld.y; ax = vec2f(-sn, cs); }
        let nrm = vec2f(-ax.y, ax.x) * select(1.0, -1.0, id == 2); let sd = -sign(dn); let n = vec3f(nrm.x, 0.0, nrm.y) * sd; let g = sign(q.x); let k = 0.020 / max(abs(dn), 0.02);
        let r = q.x * g; let r0 = r - da * g * k; let r1 = r + da * g * k; let y0 = q.y - d.y * k; let y1 = q.y + d.y * k;
        let clipd = max(span(r0, r1, -1.0, RW), span(y0, y1, 0.015, HW)); let outer = span(r0, r1, RW - 0.050, RW); let inner = span(r0, r1, -1.0, 0.070); let low = span(y0, y1, 0.0, 0.130); let high = span(y0, y1, HW - 0.080, HW);
        let frame = max(min(min(outer, inner), min(low, high)), clipd); let solid = sm(frame, foot); let grazing = smoothstep(0.02, 0.08, abs(dn));
        let bk = 0.075 / max(abs(dn), 0.06); let ra = r - da * g * bk; let ya = q.y - d.y * bk;
        let bar = max(abs(ya - 1.03) - 0.0165, span(ra, ra, 0.12, RW - 0.10)); let bra = sm(bar, foot) * grazing; if (bra > 0.0) { let c0 = clamp((ya - 1.03) / 0.0165, -1.0, 1.0); let nb = normalize(n * sqrt(max(1.0 - c0 * c0, 0.02)) + vec3f(0.0, c0, 0.0)); col += tr * brass(nb, d, 0.55 + 0.45 * smoothstep(0.35, 0.75, ra)) * bra; tr *= 1.0 - bra; }
        let post = select(0.15, RW - 0.13, r - da * g * bk * 0.5 > RW * 0.5); let run = da * g * bk; let ks0 = clamp((r - post) / select(run, 0.0001, abs(run) < 0.0001), 0.0, 1.0); let hold = max(abs(r - run * ks0 - post) - 0.012, abs(q.y - d.y * bk * ks0 - 1.03) - 0.012); let hol = sm(hold, foot) * grazing; col += tr * brass(n, d, 0.4) * 0.8 * hol; tr *= 1.0 - hol;
        if (solid > 0.001) {
          let front = max(min(min(span(r0, r0, RW - 0.050, RW), span(r0, r0, -1.0, 0.070)), min(span(y0, y0, 0.0, 0.130), span(y0, y0, HW - 0.080, HW))), max(r0 - RW, y0 - HW)); let ff = sm(front, foot); let veil = gThrough * smoothstep(0.45, 0.10, y0) * smoothstep(0.05, 1.2, gone - since) * 0.78;
          let rs = select(-1.0, 1.0, r0 > RW * 0.5) * g; let ns = select(vec3f(ax.x, 0.0, ax.y) * select(-rs, rs, r0 > RW), vec3f(0.0, select(-1.0, 1.0, y0 < 1.0), 0.0), min(low, high) < min(outer, inner) && r0 < RW);
          let kf = lacquer(n, d) + vec3f(0.05) * u.lit * smoothstep(0.008, 0.0, abs(front + 0.005)) * (0.25 + 0.75 * y0 / HW); col += tr * mix(mix(lacquer(ns, d) + vec3f(0.012) * max(ns.y, 0.0), kf, ff), vec3f(0.120, 0.126, 0.121) * mix(vec3f(1.0), vec3f(1.55, 0.98, 0.42), u.warm), veil) * solid; tr *= 1.0 - solid;
        }
        let pane = (1.0 - solid) * sm(clipd, foot); if (pane > 0.001) { let f = 0.045 + 0.60 * pow(1.0 - clamp(abs(dn), 0.0, 1.0), 5.0); col += tr * pane * (f * around(reflect(d, n)) * 0.55 + 0.006) * mix(vec3f(0.95, 1.0, 0.975), vec3f(1.2, 0.93, 0.55), u.warm); tr *= mix(vec3f(1.0), vec3f(0.90, 0.93, 0.915) * (1.0 - f * 0.6), pane); }
      }
      if (id == 7) { let deep = gone - since; let c = dimmed(person(calmer(x, deep), u.her, 0.0, foot0 * gone + 0.4 * sp * deep), deep) * u.there.x; col += tr * c.rgb; tr *= 1.0 - c.a; }
      if (id == 8) { let deep = gone - since; let c = dimmed(person(calmer(x, deep), u.him, 1.0, foot0 * gone + 0.4 * sp * deep), deep) * u.there.y; col += tr * c.rgb; tr *= 1.0 - c.a; }
      o = x; last = id; if (max(tr.x, tr.y) < 0.012) { break; }
    }
    if (gThrough > 0.5 && gHit.w < 0.5) { col += tr * beyond(o, d); tr = vec3f(0.0); }
    gCol = col; gTr = tr;
  }
  /** how much light of the lamps reaches a spot on the ground through the open door, the reeds, the wings and past the two of them */
  fn poured(x: vec2f) -> f32 {
    var all = 0.0; let cs = cos(u.spin); let sn = sin(u.spin); let lx = vec2f(cs * x.x + sn * x.y, -sn * x.x + cs * x.y);
    for (var i = 0; i < 2; i++) {
      let l = select(vec2f(0.66, -0.34), vec2f(0.05, -0.55), i == 1); let v = l - x; let r2 = dot(v, v) + 2.2 * 2.2; var k = 1.0; let ll = vec2f(cs * l.x + sn * l.y, -sn * l.x + cs * l.y); let lv = ll - lx;
      // the wings
      for (var w = 0; w < 2; w++) { let p0 = select(lx, lx.yx, w == 1); let pv = select(lv, lv.yx, w == 1); let t = -p0.y / pv.y; if (t > 0.0 && t < 1.0) { let r = abs(p0.x + pv.x * t); let y = 2.2 * t; let soften = 0.012 + 0.045 * t; if (r < RW + 0.05) { let glass = 0.60; let fr = max(sm(min(RW - 0.050 - r, r - 0.07), soften * 2.0), sm(y - 0.130, soften * 2.0)); let bar = sm(abs(y - 1.03) - 0.016, soften) * 0.7; k *= mix(mix(glass, 0.03, max(fr, bar)), 1.0, sm(RW - r, soften * 2.0)); } } }
      // the curved walls
      let a2 = dot(v, v); let b2 = dot(x, v); let c2 = dot(x, x) - R * R; if (c2 > 0.0) { let t = (-b2 - sqrt(max(b2 * b2 - a2 * c2, 0.0))) / a2; let h = x + v * t; let an = atan2(h.y, h.x); let arc = walled(an).x; let y = 2.2 * t; let rib = 0.5 + 0.5 * cos(an * R / REED * TAU); let glass = mix(0.40, 0.14 + 0.95 * rib * rib, 0.55 * smoothstep(1.7, 0.1, sqrt(c2))) * (1.0 - sm(y - 0.13, 0.03)); k *= mix(1.0, glass, sm(-arc, 0.03)) * (1.0 - sm(abs(arc) - 0.036, 0.03)); }
      // the two people
      for (var q = 0; q < 2; q++) { let c = select(u.her.xy, u.him.xy, q == 1); let t = clamp(dot(c - x, v) / a2, 0.0, 1.0); let y = 2.2 * t; let e = length(x + v * t - c); let wide = select(0.17, 0.10, y > 1.42); let blur = 0.03 + 0.09 * t; if (dot(c, c) < 90.0) { k *= 1.0 - 0.93 * smoothstep(wide + blur, wide - blur, e) * smoothstep(1.86, 1.66, y); } }
      all += k * select(25.0, 9.0, i == 1) / (r2 + 16.0);
    }
    return all;
  }
  /** the light between two wings goes round with them: brightest just behind a wing that has passed, and a narrow shadow under the wing itself */
  fn swept(x: vec2f) -> f32 { let w = fract((atan2(x.y, x.x) - u.spin) / (PI * 0.5)); let near = w - round(w); let edge = 0.030 + 0.012 * length(x); return (0.38 + 0.62 * w) * (1.0 - 0.62 * exp(-near * near / (edge * edge))); }
  fn rimOf(p: vec2f) -> f32 {
    var v = array<vec2f, ${rim.length}>(${rim.map(([x, z]) => `vec2f(${x.toFixed(4)}, ${z.toFixed(4)})`).join(", ")});
    var d = 1.0e6; var s = 1.0; var j = ${rim.length - 1};
    for (var i = 0; i < ${rim.length}; i++) { let e = v[j] - v[i]; let w = p - v[i]; let b = w - e * clamp(dot(w, e) / dot(e, e), 0.0, 1.0); d = min(d, dot(b, b)); let c1 = p.y >= v[i].y; let c2 = p.y < v[j].y; let c3 = e.x * w.y > e.y * w.x; if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) { s = -s; } j = i; }
    return s * sqrt(d);
  }
  fn crumble(p: vec2f) -> f32 { return (noise(p * 7.0) - 0.5) * 0.055 + (noise(p * 21.0) - 0.5) * 0.022 + (noise(p * 60.0) - 0.5) * 0.005; }`;
// ---- ten turns, ten weathers: only as light on the stones and what is carried in. `sky`: rain, low sun, light through leaves, water from the joints; `earth`: how dry, how much daylight, the time, footprints
const WEATHER = `
  /** rings of drops on the wet film: xy the slope of the water, z the bright foot of a drop just come down */
  fn rings(x: vec2f, t: f32) -> vec3f {
    var all = vec3f(0.0);
    for (var i = 0; i < 3; i++) { let f = f32(i); let q = x / 0.37 + vec2f(f * 3.37, f * 7.71); let id = floor(q); let when = t / 1.15 + hash21(id + f * 17.0) * 9.0; let n = floor(when); let age = fract(when) * 1.15; let at = (id + 0.32 + 0.36 * hash22(id * 1.7 + n * 3.1 + f)) * 0.37 - vec2f(f * 3.37, f * 7.71) * 0.37; if (hash21(id + n * 5.3 + f * 2.0) > 0.72) { continue; }
      let e = (x - at) * vec2f(1.0, 1.0); let d = length(e); let ring = 0.150 * pow(age / 1.15, 0.62); let w = d - ring; let s = sin(w * 210.0) * exp(-w * w * 2600.0) * (1.0 - age / 1.15); all += vec3f(e / max(d, 0.001) * s, exp(-d * d * 9000.0) * exp(-age * 16.0)); }
    return all;
  }
  /** the low sun behind the hall: how much of it gets through the door and falls on the pavement */
  fn sunny(x: vec2f, foot: f32) -> f32 {
    let v = vec2f(${Math.cos(-0.36).toFixed(5)}, ${Math.sin(-0.36).toFixed(5)}); let high = 0.285; let b = dot(x, v); let c = dot(x, x); var k = 1.0; let far1 = b * b - c;
    let wide = far1 + RC * RC; if (wide > 0.0) { let s = sqrt(wide); let y0 = (-b - s) * high; let y1 = (-b + s) * high; if (y1 > 0.0) { k *= 1.0 - smoothstep(-0.03, 0.03, min(y1 - HC, HT - y0)); } }
    let drum = far1 + R * R; if (drum < 0.0) { return k; }
    let s = sqrt(drum); let cs = cos(u.spin); let sn = sin(u.spin);
    for (var i = 0; i < 2; i++) { let t = -b + select(-s, s, i == 1); if (t < 0.0) { continue; } let h = x + v * t; let an = atan2(h.y, h.x); let arc = walled(an).x; let y = t * high; let soft1 = 0.006 + 0.0075 * t; let across1 = abs(dot(h / R, v)); let rib = 0.5 + 0.5 * cos(an * R / REED * TAU); let clear1 = smoothstep(0.022, 0.050, REED * across1 - soft1 * 1.1 - foot * 0.7);
      let glass = mix(0.44, 0.10 + 1.25 * rib * rib * rib, clear1) * (1.0 - sm(y - 0.13, soft1)) * (1.0 - sm(2.16 - y, soft1)); k *= mix(1.0, glass, sm(-arc, soft1)) * (1.0 - sm(abs(arc) - 0.034, soft1 * 1.5)); }
    let lx = vec2f(cs * x.x + sn * x.y, -sn * x.x + cs * x.y); let lv = vec2f(cs * v.x + sn * v.y, -sn * v.x + cs * v.y);
    for (var w = 0; w < 2; w++) { let p0 = select(lx, lx.yx, w == 1); let pv = select(lv, lv.yx, w == 1); let t = -p0.y / pv.y; if (t > 0.0) { let r = abs(p0.x + pv.x * t); let y = t * high; let soft1 = 0.006 + 0.0075 * t; if (r < RW + 0.05 && y < HW + 0.05) { let fr = max(sm(min(RW - 0.050 - r, r - 0.055), soft1), max(sm(y - 0.130, soft1), sm(HW - 0.08 - y, soft1))); let bar = sm(abs(y - 1.03) - 0.018, soft1); k *= mix(mix(0.80, 0.02, max(fr, bar)), 1.0, max(sm(RW - r, soft1), sm(HW - y, soft1))); } } }
    for (var q = 0; q < 2; q++) { let c1 = select(u.her.xy, u.him.xy, q == 1); let t = dot(c1 - x, v); if (t > 0.0 && dot(c1, c1) < 90.0) { let y = t * high; let e = length(x + v * t - c1); let tall = select(1.66, 1.82, q == 1); let coat = 0.20 + 0.07 * smoothstep(1.0, 0.35, y); let wide1 = select(select(coat, 0.10, y < 0.36), select(0.105, 0.06, y < tall - 0.24), y > tall - 0.32); let soft1 = 0.008 + 0.010 * t; k *= 1.0 - 0.96 * sm(e - wide1, soft1 * 2.0) * sm(y - tall, soft1 * 2.0); } }
    return k;
  }
  /** light that has come through the leaves of a tree: round pictures of the sun, stirring */
  fn dappled(x: vec2f, t: f32) -> f32 {
    var all = 0.0; for (var i = 0; i < 3; i++) { let f = f32(i); let size = 0.40 - 0.09 * f; let go = vec2f(sin(t * (0.50 + 0.17 * f) + f * 2.0), cos(t * (0.41 + 0.11 * f) + f)) * (0.030 + 0.020 * f) + vec2f(0.03 * sin(t * 1.9 + x.x * 1.3 + f), 0.0); let w0 = vec2f(noise(x * 1.7 + f), noise(x * 1.7 + f + 20.0)) * 0.30; let q = rot(x + w0, 0.5 + f * 0.9) / size + go / size + f * 11.3; let id = floor(q); let h = hash21(id + f * 5.0); let r = 0.15 + 0.29 * hash21(id + 9.0); let e = fract(q) - 0.5 - (hash22(id + 2.0) - 0.5) * (0.86 - 2.0 * r) * 0.9; all += step(0.34, h) * smoothstep(r + 0.10, r - 0.13, length(e * vec2f(1.0, 0.9 + 0.3 * h))) * (0.25 + 0.75 * fract(h * 7.0)); }
    return min(all, 1.2) * smoothstep(0.36, 0.66, fbm(x * 0.9 + vec2f(3.0, 1.0) + 0.05 * sin(t * 0.4), 2) + 0.06);
  }
  /** water that comes back up through the joints: how far the wet has spread over the dry stone */
  fn seeped(x: vec2f, near: f32, much: f32) -> f32 {
    let field = fbm(x * 2.3 + 3.0, 4); let reach = much * (0.03 + 0.95 * smoothstep(0.30, 0.95, field + 0.45 * much * much)) + (noise(x * 34.0) - 0.5) * 0.010; return smoothstep(reach + 0.006, reach - 0.006, near) * step(0.001, much);
  }
  /** the soles' prints in the film: x where the water is pressed away, y the bright rim it is pushed into */
  fn trodden(x: vec2f) -> vec2f {
    var all = vec2f(0.0);
    for (var i = 0; i < 24; i++) { let p = tex.prints(vec2f((f32(i) + 0.5) / 24.0, 0.5), 0.0); let age = u.earth.z - p.w; let q = x - p.xy; if (age < 0.0 || age > 26.0 || dot(q, q) > 0.05) { continue; } let sn = sin(p.z); let cs = cos(p.z); let e = vec2f(q.x * cs - q.y * sn, q.x * sn + q.y * cs); let toe = length((e - vec2f(0.0, 0.045)) / vec2f(0.052, 0.098)) - 1.0; let heel = length((e - vec2f(0.0, -0.105)) / vec2f(0.034, 0.038)) - 1.0; let d = min(toe * 0.055, heel * 0.034) + (noise(x * 90.0) - 0.5) * 0.006 + 0.030 * smoothstep(9.0, 26.0, age); all = max(all, vec2f(smoothstep(0.004, -0.006, d), exp(-pow((d - 0.006) / 0.0055, 2.0)) * smoothstep(26.0, 14.0, age))); }
    return all;
  }
  /** one leaf, or one petal, that lies on the ground: colour, and how much of it covers the ground; below it its small shadow */
  fn litter(x: vec2f, foot: f32) -> vec4f {
    let c = cos(u.leaf.z); let s = sin(u.leaf.z); let q0 = (x - u.leaf.xy) * vec2f(1.0, 0.54); let w = foot * 1.6; let petal = u.leaf.w > 1.5; let size = select(0.128, 0.092, petal); let q = vec2f(q0.x * c + q0.y * s, -q0.x * s + q0.y * c) / size;
    let y = clamp(q.y, -1.0, 1.0); let bow = q.x - 0.16 * (1.0 - y * y); var d = 0.0; var col = vec3f(0.0);
    if (petal) { let half1 = 0.66 * sqrt(max(1.0 - y * y, 0.0)) * (0.62 + 0.38 * smoothstep(-1.0, 0.5, y)); d = max(abs(bow) - half1, abs(q.y) - 1.0); d = max(d, 0.26 - length(vec2f(bow, (q.y - 1.05) * 0.8))); let vein = 0.93 + 0.07 * cos(bow * 34.0 / (0.7 + 0.4 * y)); col = mix(vec3f(0.70, 0.62, 0.59), vec3f(0.90, 0.875, 0.845), smoothstep(-1.0, 0.3, q.y)) * vein * (0.78 + 0.34 * smoothstep(0.5, -0.5, bow)); }
    else { let tooth = 0.035 * abs(fract(y * 6.5 + 0.3 * sign(bow)) - 0.5); let half1 = 0.60 * pow(max(1.0 - y * y, 0.0), 0.72) * (1.0 - 0.28 * y) - tooth; d = max(abs(bow) - half1, abs(q.y) - 1.0); let stem = max(abs(bow + 0.10 * (q.y + 1.0)) - 0.030, abs(q.y + 1.22) - 0.26); d = min(d, stem); let v1 = abs(fract((q.y - abs(bow) * 0.75) * 3.4) - 0.5); let vein = max(smoothstep(0.045, 0.015, abs(bow)), 0.55 * smoothstep(0.09, 0.03, v1)); col = mix(vec3f(0.150, 0.118, 0.090), vec3f(0.300, 0.250, 0.195), smoothstep(-0.4, 0.6, y + 0.5 * bow + 0.7 * (noise(q * 3.0) - 0.5))) * (0.60 + 0.62 * smoothstep(0.35, -0.45, bow + 0.25 * noise(q * 2.3))); col = mix(col, vec3f(0.085, 0.066, 0.050), vein * 0.75); }
    return vec4f(col, sm(d * size, w));
  }`;
/** the weather of each turn: what it is, how dry the stones are, how much light the day has of its own */
const YEARS = [["wet", 0.0, 0.0], ["rain", 0.0, 0.0], ["leaf", 0.25, 0.3], ["sun", 0.75, 0.2], ["snow", 0.9, 0.45], ["wet", 0.35, 0.0], ["petal", 0.4, 0.5], ["shade", 0.9, 0.45], ["seep", 0.95, 0.35], ["wet", 0.0, 0.0]];
/** what falls: one small sheet for each drop or flake, moved by the graphics card, at places of the pavement that the door does not hide */
const FALL = `
  fn placed(x: vec3f, eye: vec3f) -> vec2f { return vec2f(${AXIS.toFixed(1)} + ${F.toFixed(1)} * ((x.x - eye.x) / (eye.z - x.z) + eye.x / eye.z), ${HORIZON.toFixed(1)} + ${F.toFixed(1)} * (x.y - eye.y) / (eye.z - x.z)); }`;
// ---- the story: how far the door has turned, in which part of it each of the two is, and where they stand, for every twentieth of a second.
// Angles are seen from above, 0 to the right, a quarter turn towards us; the door goes round from there by way of the street.
const TICK = 0.05, DEG = Math.PI / 180, STREET = Math.PI / 2 + TURN, HALL = STREET + Math.PI, IN = 0.80;
const during = (t, [a, b], soften) => ramp(t, a - soften, a + soften) * (1 - ramp(t, b - soften, b + soften));
/** a way through points, walked at a pace of its own: metres → [x, z] */
const wayThrough = (pts) => {
  const out = [[pts[0][0], pts[0][1], 0]]; for (let i = 0; i + 1 < pts.length; i++) for (let k = 1; k <= 24; k++) { const [x, z] = along(pts.map((p, j) => [j, ...p]), i + k / 24).slice(1), [u, v, s] = out[out.length - 1]; out.push([x, z, s + Math.hypot(x - u, z - v)]); }
  const long = out[out.length - 1][2]; return { long, at: (s) => { let i = 0; while (i < out.length - 2 && s > out[i + 1][2]) i++; const [x, z, a] = out[i], [u, v, b] = out[i + 1], f = clip((s - a) / (b - a || 1)); return [mix(x, u, f), mix(z, v, f)]; } };
};
const AWAY = [wayThrough([[-1.52, -0.10], [-2.15, -0.56], [-3.05, -0.52], [-4.05, -0.36], [-5.00, -0.55], [-6.15, -1.90], [-7.95, -4.2], [-10.6, -7.4], [-14.0, -11.6], [-18.6, -17]]), wayThrough([[1.50, -0.18], [2.00, -1.10], [2.55, -2.40], [3.30, -4.6], [4.7, -8.4], [6.6, -13.5], [9.2, -20]])];

const storyOf = (song) => {
  const end = Math.max(12, song.duration), lines = song.lines, n = lines.length, N = Math.ceil(end / TICK) + 2, T = (i) => i * TICK;
  const A = (() => { // the hours of the song: before and after, the years between them, and when the last words begin
    if (n === 26 && Math.abs(end - 205) < 3) return { before: [60.4, 130.3], after: [75.9, 145.7], hold: [93.0, 116.4], last: 167.6 };
    if (!n) return { before: [end * 0.26, end * 0.70], after: [end * 0.34, end * 0.78], hold: [end * 0.44, end * 0.60], last: end * 0.86 };
    const calls = song.sections.filter((x) => x.kind === "chorus"), first = calls[0] ?? { start: end * 0.3, end: end * 0.45 }, rest = calls.slice(1); let gap = [mix(first.end, end, 0.12), mix(first.end, end, 0.34)], best = 6;
    lines.forEach((l, i) => { const next = lines[i + 1]?.start ?? 0; if (l.end > first.start && next - l.end > best) { best = next - l.end; gap = [l.end + 1, next - 1]; } });
    return { before: [first, ...rest].map((x) => x.start), after: [first, ...rest].map((x) => mix(x.start, x.end, 0.5)), hold: gap, last: Math.max(gap[1] + 4, Math.min(end - 12, lines[n - 1].start - 4)) };
  })();
  // the door: a turn is eight bars; it starts from rest, all but stands while they hold each other, and runs out with the last note
  const bar = 240 / (song.bpm > 40 ? song.bpm : 96), lap = bar * Math.max(4, 4 * Math.round(15.5 / bar / 4)), start = Math.min(7.9, end * 0.1), stop = end - 0.6;
  const pace = (t) => ramp(t, 0, start) * (1 - 0.965 * during(t, A.hold, 1.2)) / lap, turned = new Float64Array(N); let last = 0;
  for (let i = 1; i < N; i++) { turned[i] = turned[i - 1] + (T(i) <= A.last ? pace(T(i)) * TICK : 0); if (T(i) <= A.last) last = i; }
  const middle = (A.hold[0] + A.hold[1]) / 2, zero = 71 * DEG - turned[Math.round(middle / TICK)] * TAU, rest = stop - T(last), fall = 1 / lap; let run = rest * fall / 2.7; { const stands = zero + (turned[last] + run) * TAU, seat = STREET - 9 * DEG, want = seat + Math.round((stands - seat) / (Math.PI / 2)) * Math.PI / 2; run += (want - stands) / TAU; }   // at rest the wings stand in the posts
  const p = Math.max(1.05, rest * fall / run) - 1, whole = run; for (let i = last + 1; i < N; i++) turned[i] = turned[last] + whole * (1 - (1 - clip((T(i) - T(last)) / rest)) ** (p + 1));
  const angle = (i, c = 0) => zero + turned[Math.max(0, Math.min(N - 1, i))] * TAU + c * Math.PI / 2;
  /** when part `c` comes by an angle: the first or the last time between two moments */
  const meets = (c, at, a, b, latest) => { let found = null; for (let i = Math.max(1, Math.round(a / TICK)); i < Math.min(N, b / TICK); i++) { const k0 = Math.floor((angle(i - 1, c) - at) / TAU), k1 = Math.floor((angle(i, c) - at) / TAU); if (k1 > k0) { found = T(i); if (!latest) return found; } } return found; };
  // who changes from one part to another does it on foot: out on one side, a wait beside the door, in again when the part comes by
  const SIDES = { street: { out: STREET - 6 * DEG, back: STREET + 50 * DEG, wait: [-1.92, -0.98], look: Math.atan2(0.60, -0.80) }, hall: { out: HALL - 14 * DEG, back: HALL + 16 * DEG, wait: [1.62, -1.24], look: Math.atan2(-0.75, -0.35) } };
  const turns = [], change = (c0, c1, a, b, latest) => {
    let best = null; for (const side of ["street", "hall"]) { const s = SIDES[side], t1 = latest ? meets(c1, s.back, a, b, true) : null, t0 = latest ? (t1 ? meets(c0, s.out, a, t1, true) : null) : meets(c0, s.out, a, b, false), t2 = latest ? t1 : t0 ? meets(c1, s.back, t0 + 1.5, b, false) : null; if (t0 && t2 && (!best || (latest ? t2 > best.t1 : t0 < best.t0))) best = { t0, t1: t2, side, c0, c1 }; }
    if (best) turns.push(best); return !!best;
  };
  let c = -1; if (change(-1, -2, start, A.before[0] + 1.5, true)) c = -2;
  const met = change(c, -4, (turns[0]?.t1 ?? start) + 1, A.hold[0] - 0.5, true); if (met) { c = -4; const next = A.before[1] ?? A.last; if (change(-4, -6, A.hold[1] + 1.0, next + 1.5, false)) c = -6; }
  const leaves = [meets(0, SIDES.street.out, A.last - lap * 0.6, A.last + lap * 0.8, false) ?? A.last], hisLast = turns[turns.length - 1]?.t1 ?? 0; leaves.push(meets(c, SIDES.hall.out, Math.max(hisLast + 1, leaves[0] - lap * 0.45), end, false) ?? leaves[0] + 1);
  const joined = met ? [turns[turns.length - 1 - (c === -6 ? 1 : 0)].t1 - 1.6, c === -6 ? turns[turns.length - 1].t0 : leaves[0]] : [1e9, 1e9];
  const polar = (a, r) => [Math.cos(a) * r, Math.sin(a) * r], near = (a, b) => b + Math.atan2(Math.sin(a - b), Math.cos(a - b));
  const tracks = [0, 1].map((who) => {
    const K = { x: new Float32Array(N), z: new Float32Array(N), yaw: new Float32Array(N), steps: new Float32Array(N), wait: new Float32Array(N), hold: new Float32Array(N), free: new Float32Array(N), seen: new Float32Array(N), s: new Float32Array(N) }; let yaw = 0, steps = who * 0.3, wait = 0, before = null, s = 0;
    for (let i = 0; i < N; i++) {
      const t = T(i); let part = who ? -1 : 0, out = null; if (who) for (const u of turns) { if (t >= u.t1) part = u.c1; else if (t >= u.t0) out = u; }
      const a = angle(i, out ? out.c0 : part), hold = during(t, A.hold, 1.5) * (met ? 1 : 0), both = met ? ramp(t, joined[0] - 1.2, joined[0] + 0.4) * (1 - ramp(t, joined[1] - 0.6, joined[1] + 1.4)) : 0, b = a + 0.88 * hold, tx = -Math.sin(b), tz = Math.cos(b), side = both * mix(0.30, 0.16, hold) * (who ? 1 : -1), R0 = mix(IN, 0.98, hold);
      const inside = (a1) => { const [x, z] = polar(a1, R0), d1 = a1 + 0.88 * hold; return [x + Math.sin(d1) * side, z - Math.cos(d1) * side]; }; let at = inside(a), want = null, free = 0, seen = 1;
      if (out) { // out, a wait beside the door, and in with the next part
        const S = SIDES[out.side], [wx, wz] = S.wait, wa = near(Math.atan2(wz, wx), a), wr = Math.hypot(wx, wz), e = ramp(t, out.t0, out.t0 + 3.0), a1 = near(angle(i, out.c1), wa), f = ramp(t, out.t1 - 3.0, out.t1);
        const [gx, gz] = inside(a1), [hx, hz] = inside(a), go = polar(mix(near(Math.atan2(hz, hx), wa), wa, ramp(t, out.t0 + 0.6, out.t0 + 2.6)), mix(Math.hypot(hx, hz), wr, e)), come = polar(mix(wa, near(Math.atan2(gz, gx), wa), ramp(t, out.t1 - 2.6, out.t1 - 0.2)), mix(wr, Math.hypot(gx, gz), f)); at = t < (out.t0 + out.t1) / 2 ? go : come; want = S.look; free = 1;
      }
      const gone = leaves[who]; if (t > gone) { const e = t - gone, [px, pz] = polar(a, mix(IN, 1.52, ramp(e, 0, 2.2))), path = AWAY[who]; if (e > 1.3) s += TICK * mix(0.55, 1.02, ramp(e, 4, 13)) * ramp(e, 1.0, 2.4); const [qx, qz] = path.at(s), k = ramp(e, 1.2, 2.6); at = [mix(px, qx, k), mix(pz, qz, k)]; free = 1; seen = 1 - ramp(s, path.long - 3.5, path.long - 0.2); }
      const v = before ? Math.hypot(at[0] - before[0], at[1] - before[1]) / TICK : 0, going = before && v > 0.10 ? Math.atan2(at[0] - before[0], at[1] - before[1]) : null; let goal = going ?? want ?? yaw; if (hold > 0.02) goal = Math.atan2(tx, tz) + (who ? 0 : Math.PI * ramp(hold, 0.1, 0.9)); else if (v < 0.22 && want !== null) goal = want;
      if (!before) yaw = Math.atan2(-Math.sin(a), Math.cos(a)); yaw += clip(Math.atan2(Math.sin(goal - yaw), Math.cos(goal - yaw)) * 0.16, -0.12, 0.12); steps += Math.min(v, 1.4) * TICK / PACE * (1 - hold); wait += ((v < 0.12 && !hold ? 1 : 0) - wait) * 0.08;
      K.x[i] = at[0]; K.z[i] = at[1]; K.yaw[i] = yaw; K.steps[i] = steps; K.wait[i] = wait; K.hold[i] = hold; K.free[i] = free; K.seen[i] = seen; K.s[i] = s; before = at;
    }
    return K;
  });
  const partAt = (t) => turns.findLast((u) => t >= u.t1 - 3)?.c1 ?? -1;
  const read = (k, t) => { const x = clip(t / TICK, 0, N - 1.001), i = Math.floor(x); return mix(k[i], k[i + 1], x - i); };
  const at = (who, t) => { const K = tracks[who], o = {}; for (const k in K) o[k] = read(K[k], t); return o; };
  // the prints their soles leave on the wet stone: x, z, the way they point, when
  const prints = []; tracks.forEach((K, who) => { for (let i = 1; i < N; i++) { const h = Math.floor(K.steps[i] * 2), r = Math.hypot(K.x[i], K.z[i]), street = K.x[i] * FACE[0] + K.z[i] * FACE[1]; if (K.free[i] && r > 1.62 && street > 0.1 && h !== Math.floor(K.steps[i - 1] * 2)) { const e = h % 2 ? 0.05 : -0.05, y = K.yaw[i]; prints.push([K.x[i] + Math.cos(y) * e + Math.sin(y) * 0.10, K.z[i] - Math.sin(y) * e + Math.cos(y) * 0.10, y, T(i)]); } } }); prints.sort((a, b) => a[3] - b[3]);
  return { A, end, prints, meets, partAt, turns, leaves, joined, met, lap, laps: turned[N - 1], at, spin: (t) => zero - Math.PI / 4 + read(turned, t) * TAU, lapAt: (t) => read(turned, t), tracks, stop };
};
const GROUND = `
  var<private> gStone: vec3f; var<private> gWet: f32; var<private> gRough: f32; var<private> gTilt: vec2f; var<private> gOwn: vec3f; var<private> gInk: f32; var<private> gCalm: f32 = 1.0; var<private> gSaid: f32;
  /** the shade of the four soles and of the two coats on the floor */
  fn under(x: vec2f) -> f32 {
    var k = 1.0;
    for (var i = 0; i < 4; i++) { let two = select(u.solesA, u.solesB, i > 1); let at = select(two.xy, two.zw, i % 2 == 1); let way = select(u.ahead.xy, u.ahead.zw, i > 1); let on = select(select(u.weight.x, u.weight.y, i == 1), select(u.weight.z, u.weight.w, i == 3), i > 1); let is = length(way); let q = x - at; let e = vec2f(dot(q, way) - 0.055, q.x * way.y - q.y * way.x); k *= 1.0 - is * on * 0.90 * exp(-(e.x * e.x / 0.0230 + e.y * e.y / 0.0075)); k *= 1.0 - is * 0.42 * exp(-dot(e, e) / 0.085); }
    return k;
  }
  /** what the ground is made of at a spot: gStone its colour, gWet how much it mirrors, gTilt its unevenness, gOwn light of its own */
  fn ground(x: vec2f, foot: f32, flat1: f32) {
    let r = length(x); let an = atan2(x.y, x.x); let a = x.x * ${ALONG[0].toFixed(5)} + x.y * ${ALONG[1].toFixed(5)}; let b = x.x * ${ACROSS[0].toFixed(5)} + x.y * ${ACROSS[1].toFixed(5)};
    let g1 = noise(x * 190.0); let g2 = noise(x * 71.0 + 9.0); let g3 = fbm(x * 3.1 + 4.0, 3); gOwn = vec3f(0.0); gInk = 0.0; gSaid = 0.0; gCalm = 1.0; let fz = foot / max(flat1, 0.06); let wide = sqrt(foot * fz);
    if (r < 1.36) { // the mosaic: rings of small stones, laid by hand
      let w = 0.0195; let j = floor(r / w); let count = max(floor(TAU * (j + 0.5) * w / 0.0215), 3.0); let c = (an / TAU + 0.5) * count + hash1(j) * 7.0; let id = vec2f(j, floor(c) - count * floor(floor(c) / count)); let q = vec2f(fract(r / w) - 0.5, fract(c) - 0.5); let h = hash21(id + 3.0); let gap = max(abs(q.x + (h - 0.5) * 0.12), abs(q.y + (hash21(id) - 0.5) * 0.14)); let fine = 1.0 - smoothstep(0.4, 1.5, fz / w);
      let rc = (j + 0.5) * w; let ac = (floor(c) + 0.5 - hash1(j) * 7.0) / count * TAU; var ink = 0.0;
      if (rc > 1.305) { ink = 1.0; } else if (rc > 1.262) { ink = 0.0; } else if (rc > 1.240) { ink = 1.0; } else if (rc > 1.045) { let v = (rc - 1.045) / 0.195; ink = step(v, 0.50 + 0.42 * sin(ac * 18.0 + 3.4 * (v - 0.5))); } else if (rc > 1.02) { ink = 0.0; } else if (rc > 0.998) { ink = 1.0; } else if (rc < 0.52 && rc > 0.06) { let k = abs(fract(ac / TAU * 16.0) - 0.5) * 2.0; let odd = step(0.5, fract(ac / TAU * 8.0 + 0.25)); ink = step(rc, mix(0.34, 0.52, odd)) * step(0.10 + rc * 1.45, k); }
      let tread = exp(-pow((r - 0.72) / 0.30, 2.0)); let tone = mix(mix(0.40, 0.60, h) * mix(1.0, 0.72, step(rc, 0.998) * step(0.70, hash21(id + 21.0))), mix(0.014, 0.045, h * h), ink) * (0.90 + 0.2 * g2); let grey = select(tone, 0.16 + 0.10 * h, hash21(id + 11.0) > 0.93);
      let joint = smoothstep(0.40, 0.46, gap) * fine; gStone = vec3f(1.0, 0.985, 0.95) * mix(grey, 0.055, joint * (0.9 - 0.35 * tread)); gStone *= mix(0.86, 1.0, tread);
      gWet = mix(0.45, 1.0, tread) * (1.0 - 0.6 * joint); gRough = mix(0.030, 0.006, tread); gTilt = (vec2f(h, hash21(id + 5.0)) - 0.5) * mix(0.050, 0.014, tread) * fine; return;
    }
    if (r < 1.57) { // the brass ring under the walls, turned smooth, with the groove the light runs in
      let turned = noise(vec2f(r * 900.0, an * 3.0)); let worn = 0.45 + 0.4 * fbm(x * 5.0, 2) + 0.25 * exp(-pow(wrap(an - u.facing) / 0.5, 2.0)); let groove = sm(abs(r - 1.50) - 0.0165 - 0.009 * u.glow.x, wide); let lines = max(sm(abs(r - 1.375) - 0.003, wide), sm(abs(r - 1.545) - 0.003, wide));
      gStone = mix(vec3f(0.20, 0.135, 0.060), vec3f(0.48, 0.345, 0.175), worn) * (0.80 + 0.30 * turned); gStone = mix(gStone, vec3f(0.030, 0.022, 0.012), max(groove * 0.93, lines * 0.8)); gWet = 0.9 * (1.0 - groove); gRough = 0.05; gTilt = vec2f(turned - 0.5) * 0.02;
      let way = wrap(u.start - an) / TAU; let gone = select(way + 1.0, way, way >= 0.0); let dist = (gone - u.progress) * TAU * 1.5; let run = groove * step(gone, u.progress); let head = exp(-dist * dist * 160.0) * exp(-pow((r - 1.50) / 0.045, 2.0));
      gOwn = vec3f(1.0, 0.62, 0.22) * (run * 0.78 * mix(0.45, 1.0, u.glow.y) * (1.0 - 0.62 * u.glow.w) + groove * 0.10 * u.glow.x + head * 0.35) + vec3f(1.0, 0.86, 0.58) * head * 1.9 * u.glow.y * (1.0 + 0.3 * u.glow.x) * sm(abs(r - 1.50) - 0.030 - 0.010 * u.glow.x, wide);
      if (u.glow.w > 0.0) { let e = gone - u.glow.z; let far1 = (e - round(e)) * TAU * 1.5; let tail = exp(-abs(far1) * select(1.6, 30.0, far1 > 0.0)); let head2 = exp(-far1 * far1 * 130.0); gOwn += u.glow.w * (vec3f(1.0, 0.74, 0.38) * groove * tail * 0.9 + vec3f(1.0, 0.90, 0.70) * head2 * 2.4 * sm(abs(r - 1.50) - 0.034, wide)); }
      return;
    }
    { let kz = (u.knob.y - u.eye.z) / (x.y - u.eye.z); let q = vec2f(mix(x.x, u.eye.x + (x.x - u.eye.x) * kz, 0.8) - u.knob.x, u.knob.y - x.y) / u.knob.z; let e = length(q); if (e < 1.04) { // the button in the floor
        let w = wide / u.knob.z; let ring = sm(e - 1.0, w); let turned = noise(vec2f(e * 120.0, atan2(q.y, q.x) * 3.0)); let lipd = sm(abs(e - 0.90) - 0.018, w); let bars = max(abs(abs(q.x) - 0.20) - 0.095, abs(q.y) - 0.40); let tri = max(abs(q.y) - (0.46 - (q.x + 0.28) * 0.62), -q.x - 0.28); let sign1 = mix(tri, bars, u.going); let cutd = sm(sign1, w); let lit1 = smoothstep(-0.05, 0.05, sign1 + 0.03);
         let metal = mix(vec3f(0.30, 0.205, 0.095), vec3f(0.60, 0.43, 0.215), 0.35 + 0.4 * g3 + 0.35 * u.hot) * (0.80 + 0.35 * turned); gStone = mix(vec3f(0.30), metal, ring); gWet = 0.6; gRough = 0.03; gTilt = vec2f(0.0); gStone = mix(gStone, vec3f(0.018, 0.015, 0.011), ring * max(cutd, lipd * 0.8)); gOwn += metal * ring * (1.0 - cutd) * (0.30 + 0.30 * u.hot); gTilt = mix(gTilt, q / max(e, 0.1) * smoothstep(0.82, 1.0, e) * 0.5 + (turned - 0.5) * 0.03, ring); gWet = mix(gWet, 0.9 * (1.0 - cutd), ring); if (ring > 0.5) { return; } } }
    if (a > 0.0) { // the hall: pale marble with small dark squares let into the corners
      let q = x * 2.05; let e = vec2f(a, b) * 2.05; let c = floor(e); let f = fract(e) - 0.5; let v = fbm(vec2f(a, b) * 2.6 + hash22(c) * 40.0, 4); let vein = exp(-abs(v - 0.5) * 34.0); let dark = step(abs(f.x) + abs(f.y), 0.0); let corner = 0.5 - max(abs(f.x), 0.0); let dia = (0.5 - abs(f.x)) + (0.5 - abs(f.y)); let joint = sm(min(0.5 - abs(f.x), 0.5 - abs(f.y)) - 0.004, wide * 2.0); 
      gStone = vec3f(0.62, 0.63, 0.61) * (0.86 + 0.16 * v + 0.06 * hash21(c)) * (1.0 - 0.28 * vein); gStone = mix(gStone, vec3f(0.018, 0.020, 0.020) * (1.0 + g2), sm(dia - 0.16, wide * 2.0)); gStone = mix(gStone, vec3f(0.20), joint * 0.7); gWet = 0.75; gRough = 0.012; gTilt = (hash22(c + 3.0) - 0.5) * 0.006; 
      let bar = sm(a - 0.045, wide); gStone = mix(gStone, vec3f(0.40, 0.285, 0.14) * (0.8 + 0.4 * g2), bar); return;
    }
    // the street: large dark slabs, still wet
    let row = floor((b - 0.125) / 0.86); let sh = hash1(row + 4.0) * 1.2; let e = vec2f((a + sh) / 1.30, (b - 0.125) / 0.86); let c = floor(e); let f = (fract(e) - 0.5) * vec2f(1.30, 0.86); let edge = vec2f(0.65, 0.43) - abs(f); let chip = (noise(x * 23.0) - 0.5) * 0.010 + (g2 - 0.5) * 0.006; let near = min(edge.x, edge.y) + chip * 0.8; let joint = sm(near - 0.0065, wide); let h = hash21(c + 2.0); let round1 = smoothstep(0.030, 0.004, near);
    var film = clamp(smoothstep(0.405, 0.505, fbm(x * 1.35 + 11.0, 3) + 0.10 * joint + 0.12 * round1 + 0.10 * u.sky.x - 0.34 * u.earth.x), 0.0, 1.0); let speck = smoothstep(0.62, 0.86, g1); if (u.sky.w > 0.0) { film = max(film, seeped(x, max(min(edge.x, edge.y) + chip * 0.8, 0.0), u.sky.w)); }
    gStone = vec3f(0.94, 1.0, 0.99) * mix(0.055, 0.095, h) * (0.74 + 0.32 * g3 + 0.30 * (g2 - 0.5)) + vec3f(0.018) * speck * (0.5 + h) * (1.0 - 0.7 * film); gStone *= 1.0 - 0.75 * joint; gStone *= mix(1.0 + 0.55 * u.earth.x, 0.80, film);
    gWet = mix(0.55 - 0.45 * u.earth.x, 1.0, film) * (1.0 - 0.5 * joint * (1.0 - film)); gRough = mix(0.10, 0.016, film); let slope = (vec2f(noise(x * 9.0), noise(x * 9.0 + 31.0)) - 0.5) * mix(0.050, 0.004, film) + (vec2f(g1, g2) - 0.5) * mix(0.030, 0.003, film);
    let lip = select(vec2f(0.0, sign(f.y)), vec2f(sign(f.x), 0.0), edge.x < edge.y) * round1 * 0.35 * (1.0 - film * 0.7); let lw = vec2f(lip.x * ${ALONG[0].toFixed(5)} + lip.y * ${ACROSS[0].toFixed(5)}, lip.x * ${ALONG[1].toFixed(5)} + lip.y * ${ACROSS[1].toFixed(5)}); gTilt = slope + lw + (hash22(c) - 0.5) * 0.008;
    if (u.sky.x > 0.0) { let w = rings(x, u.earth.z) * u.sky.x; gTilt += w.xy * 0.24 * (0.35 + 0.65 * film); gOwn += vec3f(0.80, 0.84, 0.82) * (0.22 * max(dot(w.xy, vec2f(-0.45, -0.89)), 0.0) + 0.7 * w.z); }
    if (u.earth.w > 0.5) { let s = trodden(x) * smoothstep(0.55, 0.15, u.earth.x); gStone = mix(gStone, vec3f(0.170, 0.176, 0.170) * (0.7 + 0.5 * g2), s.x * 0.85); gWet *= 1.0 - 0.92 * s.x; gRough = mix(gRough, 0.10, s.x); gOwn += vec3f(0.95, 1.0, 0.97) * (0.036 * s.x * (0.6 + 0.8 * g2) + 0.13 * s.y * (1.0 - s.x)); }
    let ea = u.eye.x * ${ALONG[0].toFixed(5)} + u.eye.z * ${ALONG[1].toFixed(5)}; let eb = u.eye.x * ${ACROSS[0].toFixed(5)} + u.eye.z * ${ACROSS[1].toFixed(5)};
    let still1 = smoothstep(-4.05, -3.75, a) * smoothstep(-1.18, -1.42, a) * smoothstep(-1.72, -1.55, b) * smoothstep(0.24, 0.05, b) * max(u.show.x, u.show.y); gCalm = 1.0 - 0.66 * still1;
    for (var i = 0; i < 4; i++) { // the words, pale stone let into the dark: one row in one course
      let w = select(select(u.row0, u.row1, i == 1), select(u.row2, u.row3, i == 3), i > 1); let k0 = (w.y - eb) / (b - eb); let q = vec2f((mix(a, ea + (a - ea) * k0, 0.86) - w.x) * w.z, (b - w.y) * w.w); let on = select(u.show.x, u.show.y, i > 1);
      if (on > 0.0 && abs(q.x) < 797.0 && abs(q.y) < 62.0) { let at1 = vec2f(q.x / 1600.0 + 0.5, 1.0 - (f32(i % 2) * 128.0 + 64.0 + q.y) / 256.0); var k = vec4f(0.0); if (i > 1) { k = tex.words1(at1); } else { k = tex.words0(at1); } let said = sm(q.x / w.z + w.x - select(select(u.said.x, u.said.y, i == 1), select(u.said.z, u.said.w, i == 3), i > 1), 0.03); let blur = clamp(wide * w.z / 7.4, 0.04, 0.45); let ink = smoothstep(0.5 - blur, 0.5 + blur, k.r) * on; let bed = smoothstep(0.10, 0.60, k.g) * on;
        gStone *= 1.0 - 0.72 * bed * (1.0 - ink); let pale = vec3f(0.93, 0.95, 0.92) * (0.88 + 0.16 * g3 + 0.10 * (g2 - 0.5)); gStone = mix(gStone, pale * mix(0.26, 0.42, said), ink); gOwn = mix(gOwn, pale * mix(0.145, 0.33, said), ink); gInk = max(gInk, ink); gSaid = max(gSaid, ink * said); gWet *= 1.0 - 0.72 * ink; gTilt *= 1.0 - 0.7 * ink; }
    }
    let bar = sm(-a - 0.045, wide); gStone = mix(gStone, vec3f(0.36, 0.25, 0.12) * (0.7 + 0.4 * g2), bar); gTilt *= 1.0 - bar;
  }
  fn film3(c: vec3f) -> vec3f { let v = max(c, vec3f(0.0)) * 1.12; let k = v * (1.0 + v / 6.0) / (1.0 + v * 0.86); let g = pow(clamp(k, vec3f(0.0), vec3f(1.0)), vec3f(0.4545)); return mix(g, g * g * (3.0 - 2.0 * g), 0.38); }
  fn paint(p: vec2f, uv: vec2f) -> vec4f {
    let foot0 = max(fwidth(p.x), 0.05) / ${F.toFixed(1)}; let o = u.eye; let d1 = vec3f((p.x - ${AXIS.toFixed(1)}) / ${F.toFixed(1)} - u.eye.x / u.eye.z, (p.y - ${HORIZON.toFixed(1)}) / ${F.toFixed(1)}, -1.0); let long = length(d1); let d = d1 / long;
    var col = vec3f(0.0); var tr = vec3f(1.0); let tint = mix(vec3f(1.0, 0.985, 0.955), vec3f(1.38, 0.86, 0.38), u.warm);
    let a = dot(d.xz, d.xz); let b = dot(o.xz, d.xz); let miss = sqrt(max(dot(o.xz, o.xz) - b * b / a, 0.0)); gHit = vec4f(0.0); gTr = vec3f(1.0);
    if (miss < RC + 0.06) { // the roof's rim: black, two brass beads
      let s = sqrt(max(RC * RC - miss * miss, 0.0)) / sqrt(a); let t = -b / a - s; let x = o + d * t; let foot = foot0 * t; let whole = sm(miss - RC, foot); let y = x.y - HC; let band = max(-y, x.y - HT); let c = sm(band, foot) * whole;
      if (c > 0.0) { let n0 = normalize(vec3f(x.x, 0.0, x.z)); let bead1 = abs(y - 0.022) - 0.020; let bead2 = abs(y - 0.192) - 0.013; let cove = smoothstep(0.045, 0.075, y) * (1.0 - smoothstep(0.150, 0.176, y)); var tilt = 0.0; tilt = select(tilt, (y - 0.022) / 0.020, bead1 < 0.0); tilt = select(tilt, (y - 0.192) / 0.013, bead2 < 0.0); tilt = select(tilt, -0.25 + (y - 0.11) * 6.0, cove > 0.5); let n = normalize(n0 + vec3f(0.0, tilt * 0.9, 0.0));
        var k = lacquer(n, d) * 1.4 + vec3f(0.008); k = mix(k, brass(n, d, 0.75) * (0.8 + 0.4 * noise(vec2f(atan2(x.z, x.x) * 60.0, y * 300.0))), max(sm(bead1, foot), sm(bead2, foot))); let nq = vec2f((u.name.x - atan2(x.z, x.x)) * RC / u.name.y + 0.5, (y - 0.110) / u.name.z + 0.5); if (nq.x > 0.0 && nq.x < 1.0 && nq.y > 0.0 && nq.y < 1.0) { let l = tex.names(nq).r; let up1 = tex.names(nq + vec2f(-0.0016, 0.022)).r; k = mix(k * (1.0 - 0.6 * up1), brass(normalize(n0 + vec3f(0.0, 0.25, 0.0)), d, 0.9) * 1.25 + 0.03 * max(l - up1, 0.0), smoothstep(0.35, 0.65, l)); } col = k * c; tr = vec3f(1.0 - c); }
      if (max(tr.x, tr.y) > 0.01) { follow(o, d, foot0, 0.0); col += tr * gCol; tr *= gTr; }
    } else if (passes(o, d)) { follow(o, d, foot0, 0.0); col = gCol; tr = gTr;
    } else if (d.y < 0.0) { let t = -o.y / d.y; gHit = vec4f(o + d * t, 1.0); gFoot = foot0 * t; }
    var alpha = 1.0 - (tr.x + tr.y + tr.z) / 3.0;
    if (gHit.w > 0.5) {
      let x = gHit.xz; let foot = gFoot; let hit = gHit.xyz; let into = normalize(vec3f(hit.x - o.x, -abs(d.y) * 1.0, hit.z - o.z)); let fall = max(-d.y, 0.05); let rough1 = crumble(x); let rim = rimOf(x) + rough1; let top = sm(rim, foot / sqrt(fall)); let tr0 = tr;
      if (top > 0.0) {
        ground(x, foot, fall); var light = poured(x) * u.lit; var dark = 1.0; let beside = (u.there.z > 0.5 && distance(x, u.her.xy) < 0.9) || (u.there.w > 0.5 && distance(x, u.him.xy) < 0.9); if (beside && length(x) >= 1.57) { dark = under(x); light *= dark; } if (length(x) < 1.57) { dark = under(x); light = (0.62 * u.lit + 0.45 * light) * dark; } var lies = 0.0; if (u.leaf.w > 0.5) { let s = litter(x + vec2f(0.012, 0.020), foot); let l = litter(x, foot); gStone = mix(gStone * (1.0 - 0.65 * s.w), l.rgb * 0.80, l.w); gOwn = mix(gOwn, l.rgb * 0.16, l.w); gWet *= 1.0 - 0.9 * l.w; lies = l.w; }
        if (length(x) > 1.57) { light *= 0.70 + 0.36 * swept(x); }
        let street = step(0.0, x.x * ${FACE[0].toFixed(5)} + x.y * ${FACE[1].toFixed(5)}) * step(1.57, length(x)); let hall = (1.0 - street) * step(1.57, length(x));
        var own = gOwn + vec3f(0.80, 0.785, 0.735) * gSaid * swept(x); let stone = gStone; let wet = gWet; let tilt = gTilt; let rough = gRough; let plain = (1.0 - 0.88 * gInk) * gCalm;
        if (street > 0.5 && u.sky.y > 0.0) { own += stone * plain * vec3f(1.0, 0.90, 0.73) * 3.0 * u.sky.y * sunny(x, foot); }
        if (street > 0.5 && u.sky.z > 0.0) { own += stone * plain * vec3f(1.0, 0.96, 0.84) * 3.1 * u.sky.z * dappled(x, u.earth.z); }
        let n = normalize(vec3f(tilt.x, 1.0, tilt.y)); let toDoor = normalize(vec3f(-x.x, 2.2, -x.y)); let lean = clamp(dot(n, toDoor) / max(toDoor.y, 0.2), 0.3, 2.2);
        var shine0 = 1.0; let cool = mix(tint, vec3f(1.12, 0.94, 0.70), 0.65 * u.warm * street); var c = stone * (light * cool * mix(mix(1.25, 0.85, hall), (2.2 + 0.2 * u.warm) * lean, street) + mix(mix(0.10 * dark, (0.040 + 0.55 * u.earth.y) * dark, street), 0.24, hall));
        if (gThrough > 0.5) { c = mix(c, vec3f(0.20, 0.205, 0.20) * dark * mix(vec3f(1.0), vec3f(1.55, 0.98, 0.42), u.warm), 0.90 - 0.72 * lies); shine0 = 0.0; }
        // mirrored in it
        var rd = reflect(d, n); rd.y = max(rd.y, 0.02); rd = normalize(rd); let f = 0.035 + 0.965 * pow(1.0 - clamp(rd.y, 0.0, 1.0), 5.0); let shine = clamp(f * wet * mix(1.5, 2.3, street), 0.0, 0.85) * shine0;
        let rb = dot(x, rd.xz); let rm = dot(x, x) - rb * rb / dot(rd.xz, rd.xz);
        var seen = vec3f(around(rd) * mix(0.16, 0.30, hall)) ;
        let up0 = vec3f(x.x, 0.0, x.y) + rd * 0.004; if (shine > 0.004 && ((rm < R * R && (rb < 0.0 || dot(x, x) < R * R)) || passes(up0, rd))) { gBend = 1.0; follow(up0, rd, foot0 * (1.0 + rough * 30.0), foot / foot0); seen = gCol + gTr * seen; }
        c = mix(c, seen * 1.15, shine);
        // light on the wet film, scattered towards us
        let h = normalize(toDoor - d); c += tint * light * wet * street * 1.6 * pow(max(dot(n, h), 0.0), 60.0);
        c += own;
        let cut = smoothstep(-0.014, -0.002, rim) * street; c = mix(c, vec3f(0.16, 0.17, 0.17) * (0.5 + light), cut * 0.6);
        col += tr0 * c * top; tr = tr0 * (1.0 - top);
      }
      let gone1 = (u.there.z > 0.5 && distance(x, u.her.xy) < 1.1) || (u.there.w > 0.5 && distance(x, u.him.xy) < 1.1);
      if (top < 1.0) { // the broken edge
        let q0 = x; var side = 0.0; var deep = 0.0; var face = 0.0; let go = vec2f(d.x, d.z) / fall; var prev = rim;
        for (var i = 1; i <= 14; i++) { let y = f32(i) * 0.0135; let e = rimOf(x + go * y * -1.0 * -1.0) + rough1 * 0.6; if (e < 0.0 && side < 0.5) { side = 1.0; deep = y - 0.0135 * clamp(-e / max(prev - e, 0.0001), 0.0, 1.0); } prev = e; }
        let at = x + go * deep; let k1 = noise(at * 40.0 + deep * 30.0); let k2 = noise(vec2f(at.x * 90.0 + at.y * 60.0, deep * 90.0)); let bottom = 0.140 + (noise(at * 7.0) - 0.5) * 0.030 + (k1 - 0.5) * 0.014; let ends = sm(deep - bottom, foot * 1.2) * side;
        let chip = voronoi(vec2f(at.x * 9.0 + at.y * 6.0, deep * 16.0 + at.x * 3.0)); var s = vec3f(0.115, 0.122, 0.120) * (0.45 + 0.9 * fract(chip.z * 5.0)) * (0.75 + 0.5 * k2) + 0.05 * smoothstep(0.05, 0.0, chip.y - chip.x); s = mix(s, vec3f(0.30, 0.29, 0.265) * (0.6 + 0.6 * k2), smoothstep(0.060, 0.064, deep + (k1 - 0.5) * 0.008)); let peb = voronoi(vec2f(at.x * 26.0 + at.y * 17.0, deep * 30.0)); let grit = vec3f(0.215, 0.205, 0.185) * (0.70 + 0.6 * k2); let round2 = smoothstep(0.42, 0.30, peb.x) * step(0.35, peb.z); s = mix(s, mix(grit, mix(vec3f(0.11, 0.112, 0.105), vec3f(0.42, 0.41, 0.38), fract(peb.z * 7.0)) * (1.15 - 1.3 * peb.x), round2), smoothstep(0.086, 0.092, deep + (k2 - 0.5) * 0.01));
        s *= 0.95 - 2.6 * deep; col += tr * s * ends; tr *= 1.0 - ends;
        if (gone1) { tr *= 1.0 - 0.62 * (1.0 - under(x)) * (1.0 - side); }   // whoever has left the stones still stands on something
      }
      alpha = 1.0 - (tr.x + tr.y + tr.z) / 3.0;
    }
    return vec4f(film3(col / max(alpha, 0.004)), clamp(alpha, 0.0, 1.0));
  }`;
export default function ({ THREE, TSL: T, kit }) {
  const song = kit.song, lines = song.lines, end = Math.max(1, song.duration), Q = Math.PI / 2;
  const rim = RIM.map(([x, y]) => floorAt(x, y));

  // ---- the two of them: every pose laid once, side by side in one picture of numbers; the graphics card blends from one to the next
  const forms = [0, 1].map((who) => {
    const b = new Sculpt(), names = [], rows = [], soles = [], necks = [], lay = (name, pose) => { soles.push(pose.feet); b.begin(1.0, 1.2); const J = joints(who, pose); necks.push([J.head[0], J.head[2]]); dress(b, who, J); face(b, who, J); names.push(name); rows.push(b.end()); };
    for (let i = 0; i < STEPS; i++) lay("walk" + i, walk(who, i / STEPS, PACE));
    for (const n of Object.keys(POSES)) lay(n, POSES[n](who));
    return { b, names, rows, soles, necks };
  });
  const people = forms.map(({ b, names, rows, soles, necks }, who) => {
    const wide = 1024, tall = Math.ceil(b.n * 2 / wide), data = new Float32Array(wide * tall * rows.length * 4); rows.forEach((r, i) => data.set(r, i * wide * tall * 4));
    const t = kit.keep(new THREE.DataTexture(data, wide, tall * rows.length, THREE.RGBAFormat, THREE.FloatType)); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
    const g = kit.keep(new THREE.BufferGeometry()); g.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(b.n * 3), 3)); g.setAttribute("aLook", new THREE.Float32BufferAttribute(b.look, 4)); g.setAttribute("aNape", new THREE.Float32BufferAttribute(b.nape, 1)); g.setAttribute("aAt", new THREE.Float32BufferAttribute(Float32Array.from({ length: b.n }, (_, i) => i), 1)); g.setIndex(b.index);
    return { who, t, g, tall, names, soles, necks, stand: [0, 0, 0, 0], weight: [0, 0], ahead: [0, 1], x: 0, z: 0, yaw: 0, ms: 0, blend: T.uniform(new THREE.Vector4(0, 0, 0, 0)), upper: T.uniform(new THREE.Vector4(0, 0, 0, 0)), place: T.uniform(new THREE.Vector4(0, 0, 0, 1)), cell: T.uniform(who), neck: T.uniform(new THREE.Vector4(0, 0, 0, 1)), lamp: T.uniform(new THREE.Vector4(0, 1, 0, 1)) };
  });
  const flat = new THREE.Scene(), lens = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1), eye = T.uniform(new THREE.Vector3(...EYE)), lit = T.uniform(1), glow = T.uniform(1), honey = T.uniform(0), PX = 1024;
  const shot = T.pass(flat, lens, { samples: 4 }); shot.updateBeforeType = "render"; { const rt = shot.renderTarget; shot.setSize = () => rt.setSize(PX, PX); shot.setSize(); }
  const folk = shot.renderTarget.texture; folk.generateMipmaps = true; folk.minFilter = THREE.LinearMipmapLinearFilter; folk.magFilter = THREE.LinearFilter;
  const standing = [T.uniform(new THREE.Vector4(0, 0, 0, 1)), T.uniform(new THREE.Vector4(0, 0, 0, 1))];   // where each one's picture stands: x, z and the way to the eye
  for (const p of people) {
    const m = kit.keep(new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }));
    const pick = T.wgslFn(`fn pick(at: f32, half1: f32, blend: vec4f, upper: vec4f, own: f32, tall: f32, all: texture_2d<f32>) -> vec4f { let i = u32(at) * 2u + u32(half1); let c = vec2u(i % 1024u, i / 1024u); let r = u32(tall); let a = textureLoad(all, vec2u(c.x, c.y + u32(blend.x) * r), 0); let b = textureLoad(all, vec2u(c.x, c.y + u32(blend.y) * r), 0); var low = mix(a, b, blend.z); let third = fract(blend.w); if (third > 0.001) { low = mix(low, textureLoad(all, vec2u(c.x, c.y + u32(blend.w) * r), 0), third); } if (own * upper.w <= 0.0) { return low; } let e = textureLoad(all, vec2u(c.x, c.y + u32(upper.x) * r), 0); let f = textureLoad(all, vec2u(c.x, c.y + u32(upper.y) * r), 0); return mix(low, mix(e, f, upper.z), own * upper.w); }`);
    const at = T.attribute("aAt", "float"), own = T.attribute("aLook", "vec4").w, P = pick({ at, half1: T.float(0), blend: p.blend, upper: p.upper, own, tall: T.float(p.tall), all: T.texture(p.t) }), N = pick({ at, half1: T.float(1), blend: p.blend, upper: p.upper, own, tall: T.float(p.tall), all: T.texture(p.t) });
    const nape = T.attribute("aNape", "float"), nod = (q, about) => { const x = q.x.sub(about.x), z = q.z.sub(about.y), y = T.vec3(x.mul(p.neck.w).add(z.mul(p.neck.z)).add(about.x), q.y, x.mul(p.neck.z.negate()).add(z.mul(p.neck.w)).add(about.y)); return T.mix(q, y, nape); };
    const spin = (q) => T.vec3(q.x.mul(p.place.w).add(q.z.mul(p.place.z)), q.y, q.x.mul(p.place.z.negate()).add(q.z.mul(p.place.w))), w = spin(nod(P.xyz, p.neck.xy)).add(T.vec3(p.place.x, 0, p.place.y));
    const card = T.mix(standing[0], standing[1], p.cell), v = w.sub(eye), n = card.zw, k = card.xy.sub(eye.xz).dot(n).div(v.xz.dot(n)), hit = eye.add(v.mul(k)), side = hit.xz.sub(card.xy).dot(T.vec2(card.w, card.z.negate()));
    m.positionNode = T.vec3(side.div(1.3).add(0.5).add(p.cell).mul(0.5).mul(2).sub(1), hit.y.add(0.05).div(2).mul(2).sub(1), T.float(0.6).sub(T.float(0.6).div(k)));
    m.fragmentNode = T.vec4(T.wgslFn("fn lit(wp: vec3f, n0: vec3f, eye: vec3f, look: vec4f, open: f32, who: f32, nape: f32, lamps: f32, honey: f32, lamp: vec4f, mid: vec2f) -> vec3f { return lamps * litPerson(wp, n0, eye, look, open, who, nape, lamp, mid) * mix(vec3f(0.985, 1.0, 0.985), vec3f(1.42, 0.92, 0.42), honey); }" + PERSON)({ wp: T.varying(w), n0: T.varying(spin(nod(N.xyz, T.vec2(0, 0)))), eye, look: T.varying(T.attribute("aLook", "vec4")), open: T.varying(P.w), who: T.float(p.who), nape: T.varying(nape), lamps: lit, honey, lamp: p.lamp, mid: p.place.xy }), 1);
    p.mesh = new THREE.Mesh(p.g, m); p.mesh.frustumCulled = false; flat.add(p.mesh);
  }

  const world = kit.layer();
  { const spark = kit.keep(new THREE.MeshBasicNodeMaterial({ transparent: true })); spark.fragmentNode = shot.getTextureNode().mul(0); const x = new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(2, 2)), spark); x.position.set(300, 0, 0); x.frustumCulled = false; x.renderOrder = -1; world.add(x); }
  const START = 3.50;

  // ---- the words: drawn once a line, a strip for each row; and the names on the roof's rim
  const EM = 90, STRIP = { w: 1600, h: 128 }, FONT = '"Hiragino Mincho ProN", "Songti TC", "Songti SC", "ThreeTunes Mincho", serif'; let written = [];
  const words = [0, 1].map((slot) => { const s = kit.canvas(STRIP.w, STRIP.h * 2, (g, w, h) => {
    g.fillStyle = "#000"; g.fillRect(0, 0, w, h); g.textAlign = "left"; g.textBaseline = "alphabetic"; g.lineJoin = "round"; g.globalCompositeOperation = "lighter";
    const o = written[slot]; if (o) o.rows.forEach((r, k) => { g.font = `600 ${r.px}px ${FONT}`; r.xs.forEach((x, i) => { const c = o.chars[r.a + i]; if (!c.trim()) return; const X = w / 2 + x, Y = (k + 0.5) * STRIP.h + r.px * 0.36; for (const [wide, tone] of [[7, 130], [4, 125]]) { g.lineWidth = wide; g.strokeStyle = `rgb(0,${tone},0)`; g.strokeText(c, X, Y); } g.lineWidth = 1.3; g.strokeStyle = g.fillStyle = "rgb(255,0,0)"; g.strokeText(c, X, Y); g.fillText(c, X, Y); }); });
  }, 1); s.colorSpace = THREE.NoColorSpace; s.anisotropy = 8; return s; });
  const NAME = { w: 1024, h: 96 }, names = kit.canvas(NAME.w, NAME.h, (g, w, h) => { g.fillStyle = "#000"; g.fillRect(0, 0, w, h); g.fillStyle = "#fff"; g.textBaseline = "alphabetic"; let a = [...song.title], b = [...song.artist]; const put = (cs, x, px, gap) => { g.font = `600 ${px}px ${FONT}`; for (const c of cs) { g.fillText(c, x, h * 0.5 + 27); x += g.measureText(c).width + gap; } return x; }; const long = (cs, px, gap) => { g.font = `600 ${px}px ${FONT}`; return cs.reduce((n, c) => n + g.measureText(c).width + gap, 0); }; const all = long(a, 76, 16) + 44 + long(b, 54, 12), k = Math.min(1, (w - 20) / all), x0 = (w - all * k) / 2; const x1 = put(a, x0, 76 * k, 16 * k); put(b, x1 + 44 * k, 54 * k, 12 * k); }, 1); names.colorSpace = THREE.NoColorSpace; names.anisotropy = 8;
  const pen = words[0].image.getContext("2d"), COURSE = [-1.165, -0.305], ROOM = [[-3.72, -1.40], [-3.40, -1.66]];
  const breakAt = (c) => { let best = 0, cost = Infinity; for (let i = 2; i < c.length - 1; i++) { if (/[、。，．！？!?」』）)ー〜っゃゅょぁぃぅぇぉッャュョァィゥェォ…\s]/.test(c[i]) || /[「『（(]/.test(c[i - 1])) continue; const here = Math.abs(i / c.length - 0.5) * 9 + (c[i] === c[i - 1] ? 4 : 0) + (/[,，、;]\s?$/.test(c.slice(0, i).join("")) ? -3.4 : /\s/.test(c[i - 1]) ? -4 : /[a-z']/i.test(c[i - 1]) && /[a-z']/i.test(c[i]) ? 9 : /[ぁ-ん]/.test(c[i - 1]) && !/[ぁ-ん]/.test(c[i]) ? -1.5 : /[ぁ-ん]/.test(c[i]) ? 4.5 : 2.2); if (here < cost) { cost = here; best = i; } } return best; };
  const spot = (a, b) => [a * ALONG[0] + b * ACROSS[0], a * ALONG[1] + b * ACROSS[1]], seen = (x, z) => [AXIS + F * x / (EYE[2] - z), HORIZON - F * EYE[1] / (EYE[2] - z)];
  /** a line: its rows, and where along them each letter begins and ends */
  const compose = (line, slot) => {
    const chars = [...line.text]; pen.font = `600 ${EM}px ${FONT}`; const wide = (a, b) => pen.measureText(chars.slice(a, b).join("")).width + (b - a) * EM * 0.05, whole = wide(0, chars.length), cut = whole > EM * 6.4 ? breakAt(chars) : 0, parts = cut ? [[0, cut], [cut, chars.length]] : [[0, chars.length]];
    const rows = parts.map(([a, b], k) => {
      while (b > a + 1 && /\s/.test(chars[b - 1])) b--; const n = cut ? k : 1, all = wide(a, b), [lo, hi] = ROOM[n], px = Math.min(EM, (STRIP.w - 60) / (all / EM)), xs = [], ends = [], y = COURSE[n];
      const long = Math.min((hi - lo) / (all / EM), n ? 0.34 : 0.355), mid = n ? (cut ? mix(hi - all / EM * long / 2, (lo + hi) / 2, 0.55) : (lo + hi) / 2) : mix(hi - all / EM * long / 2, (lo + hi) / 2, 0.55), [, z] = spot(mid, y), d = EYE[2] - z, deep = Math.min(0.84, 1.02 * long * d / EYE[1]);
      for (let i = a; i < b; i++) { const x0 = wide(a, i) - all / 2, x1 = wide(a, i + 1) - all / 2; xs.push(x0 * px / EM); ends.push([mid + x0 / EM * long, mid + x1 / EM * long, line.chars[i]?.start ?? line.start, line.chars[i]?.end ?? line.end]); }
      return { a, px, xs, at: [mid, y, px / long, px / deep], marks: ends };
    });
    return { line, slot, chars, rows };
  };
  const front = (r, t) => { if (!r) return -99; let x = r.marks[0][0] - 0.1; for (const [x0, x1, s, e] of r.marks) if (t >= s) x = mix(x0, x1, clip((t - s) / Math.max(0.05, e - s))); return t >= r.marks[r.marks.length - 1][3] ? 99 : x; }, NONE = [0, 0, 0, 0];
  const KNOB = floorAt(398, -168), WAY = Array.from({ length: 40 }, (_, i) => { const a = START - i / 39 * TAU; return [Math.cos(a) * 1.5, Math.sin(a) * 1.5, i / 39]; });
  const treads = kit.keep(new THREE.DataTexture(new Uint16Array(96), 24, 1, THREE.RGBAFormat, THREE.HalfFloatType)); treads.minFilter = treads.magFilter = THREE.LinearFilter; treads.generateMipmaps = false; treads.needsUpdate = true;
  const door = kit.shade(world, DOOR(rim) + WEATHER + GROUND, { uniforms: { eye: EYE, spin: 0.4, facing: Math.atan2(FACE[1], FACE[0]), start: START, lens: 0.12, lit: 1, warm: 0, her: [0, 0, 0, 1], him: [0, 0, 0, 1], there: [1, 1, 0, 0], sky: NONE, earth: NONE, glow: [0, 1, 0, 0], leaf: NONE, solesA: NONE, solesB: NONE, weight: NONE, ahead: NONE, row0: NONE, row1: NONE, row2: NONE, row3: NONE, show: [0, 0], said: [-99, -99, -99, -99], knob: [KNOB[0], KNOB[1], 0.20], going: 1, hot: 0, name: [Math.PI / 2 + 0.02, 1.30, 0.122] }, textures: { folk, words0: words[0], words1: words[1], names, prints: treads } });

  // ---- what arms and head do, as a list of moments: her hand goes to the bar in the opening and hesitates; at the second half of a refrain the two of them bow a little
  const story = storyOf(song), A = story.A;
  const moods = [0, 1].map((who) => {
    const out = [[0, "plain"]], calm = (t) => A.before.some((b, i) => t > b - 3 && t < A.after[i] + 14) || (t > A.hold[0] - 6 && t < A.hold[1] + 3);
    A.before.forEach((b, i) => { const a = A.after[i]; out.push([b - 2, "plain"], [a + 1.2, "plain"], [a + 3.0, "greet"], [a + 4.6, "greet"], [a + 7.0, who ? "bowed" : "plain"], [a + 12, who ? "bowed" : "plain"], [a + 14, "plain"]); });
    for (let t = 0; t < A.last - 4;) { const c = who ? story.partAt(t) : 0, u = story.meets(c, 98 * DEG, t, A.last - 4, false); if (!u) break; const g = story.lap / 360; if (!calm(u) && !calm(u + g * 110)) out.push(...(who ? [[u - 3, "plain"], [u, "bowed"], [u + g * 80, "bowed"], [u + g * 120, "plain"]] : u + g * 110 > story.leaves[0] ? [[u, "plain"], [u + g * 30, "want"], [story.leaves[0] - 0.4, "want"], [story.leaves[0] + 0.7, "plain"]] : [[u, "plain"], [u + g * 34, "want"], [u + g * 50, "want"], [u + g * 74, "falter"], [u + g * 98, "falter"], [u + g * 125, "plain"]])); t = u + 2; }
    out.push([A.last - 3, "plain"], [A.last + 5, who ? "bowed" : "plain"], [end + 9, who ? "bowed" : "plain"]); return out.sort((a, b) => a[0] - b[0]);
  });
  const place = (p, t) => {
    const s = story.at(p.who, t), at = (n) => p.names.indexOf(n), sy = Math.sin(s.yaw), cy = Math.cos(s.yaw); p.x = s.x; p.z = s.z; p.seen = s.seen; p.free = s.free > 0.5 ? 1 : 0; p.place.value.set(s.x, s.z, sy, cy);
    { const far = Math.hypot(s.x, s.z), out = ramp(far, 1.1, 1.9), a = norm([mix(-0.50, -s.x / far * 0.80, out), 0.80, mix(0.38, -s.z / far * 0.40 + 0.30, out)]); p.lamp.value.set(...a, mix(1, p.who ? 1.3 + 11.7 * ramp(t, story.leaves[1] + 1, story.leaves[1] + 5) : 1.2, out)); }   // inside, light from the ring of lamps; outside, from the door; when he goes for good, enough of it to follow him
    const v = ((s.steps % 1) + 1) % 1 * STEPS, i = Math.floor(v), third = s.hold > 0.001 ? "hold" : "wait", much = Math.min(0.999, soft(s.hold > 0.001 ? s.hold : s.wait)), mood = moods[p.who]; let j = 0; while (j < mood.length - 2 && t >= mood[j + 1][0]) j++;
    const [t0, m] = mood[j], [t1, n] = mood[j + 1], i0 = i, i1 = (i + 1) % STEPS, k0 = v - i, i3 = at(third), u0 = at(m), u1 = at(n), k1 = ramp(t, t0, t1), k2 = 0.92 * (1 - much); p.blend.value.set(i0, i1, k0, i3 + much); p.upper.value.set(u0, u1, k1, k2);
    { // nobody shows a face: the head turns away from the one who looks on
      const toEye = Math.atan2(EYE[0] - p.x, EYE[2] - p.z), off = Math.atan2(Math.sin(s.yaw - toEye), Math.cos(s.yaw - toEye)), away = 0.95 * Math.sin(off), N = p.necks, at2 = [0, 1].map((k) => mix(mix(mix(N[i0][k], N[i1][k], k0), N[i3][k], much), mix(N[u0][k], N[u1][k], k1), k2)); p.neck.value.set(at2[0], at2[1], Math.sin(away), Math.cos(away)); }
    p.ahead = [sy * s.seen, cy * s.seen]; [0, 1].forEach((e) => { const f = p.soles[i0][e], g = p.soles[i1][e], h = p.soles[i3][e], of = (key) => mix(mix(f[key], g[key], k0), h[key], much), x = of("x"), z = of("z"); p.stand[e * 2] = p.x + x * cy + z * sy; p.stand[e * 2 + 1] = p.z - x * sy + z * cy; p.weight[e] = 1 - 0.75 * clip(of("lift") / 0.03) - 0.25 * clip(Math.abs(of("heel")) / 0.6); });
    return s.hold;
  };
  // ---- the weathers: when each one comes and goes
  const last1 = Math.max(1, Math.round(story.laps)), held = story.met ? [Math.floor(story.lapAt(A.hold[0] - 3)), Math.floor(story.lapAt(A.hold[1] + 1.5))] : [-1, -1], calmYear = (k) => k >= held[0] && k <= held[1], years = Array.from({ length: last1 }, (_, k) => k).filter((k) => !calmYear(k)), yearOf = (k) => (k >= last1 - 1 ? YEARS[9] : calmYear(k) ? YEARS[5] : YEARS[[0, 1, 2, 3, 4, 6, 7, 8][years.indexOf(k) % 8]]), weather = (t) => {
    const l = clip(story.lapAt(t), 0, last1 - 0.001), k = Math.floor(l), x = l - k, y = yearOf(k), come = k ? ramp(x, 0.03, 0.17) : 1, go = k < last1 - 1 ? 1 - ramp(x, 0.86, 0.985) : 1, much = come * go, before = yearOf(Math.max(0, k - 1)), after = yearOf(Math.min(last1 - 1, k + 1)), blend = (i) => mix(mix((before[i] + y[i]) / 2, y[i], k ? ramp(x, 0, 0.16) : 1), (y[i] + after[i]) / 2, k < last1 - 1 ? ramp(x, 0.84, 1) : 0);
    return { k, x, much, is: y[0], dry: blend(1), day: blend(2) };
  };
  const lapStart = Array.from({ length: last1 + 1 }, (_, k) => { let a = 0, b = end; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (story.lapAt(m) < k) a = m; else b = m; } return b; });
  /** a leaf that a wing carries out of the hall, behind the ribs, to the street, where the wind takes it; a petal that comes in from the street and stays on the marble */
  const loose = Array.from({ length: last1 }, (_, k) => k).filter((k) => ["leaf", "petal"].includes(yearOf(k)[0])).map((k) => {
    const petal = yearOf(k)[0] === "petal", t0 = lapStart[k] + 0.2, t1 = t0 + (petal ? 3.2 : 1.8), [lo, hi] = petal ? [151, 347] : [338, 484], wing = Math.ceil((story.spin(t1) / DEG + 8 - lo) / 90), over = (t) => story.spin(t) / DEG + 8 - wing * 90; let free = t1; while (free < end && over(free) < hi) free += 0.05;
    return { petal, t0, t1, lo, hi, over, free, gust: Math.min(free + 2.2, lapStart[k + 1] - 2.6), until: petal ? end + 9 : lapStart[k + 1] };
  });
  const leafAt = (t) => {
    const o = loose.findLast((o) => t >= o.t0); if (!o || t > o.until) return NONE; const w = clip(o.over(t), o.lo, o.hi), a = w * DEG, out = ramp(w, o.hi - 34, o.hi), r = 1.06 + 0.05 * Math.sin(a * 5) + (o.petal ? 0.86 : 0.70) * out, v = clip((t - o.t0) / (o.t1 - o.t0)), u = 1 - (1 - v) ** 1.8, [fx, fz] = o.petal ? [-4.9, -0.95] : [2.3, 0.05], hop = Math.sin(v * 9.5) * (1 - v) * 0.16, e = o.petal ? 0 : Math.max(0, t - o.gust);
    return [mix(fx, Math.cos(a) * r, u) - 0.62 * e * e, mix(fz, Math.sin(a) * r, u) + hop - (o.petal ? 0.45 * Math.sin(u * Math.PI) : 0) + 0.10 * Math.sin(e * 3.0) * Math.min(e, 1), 0.6 + 6.0 * u + 2.2 * Math.sin(a * 2.3) + a + 2.4 * e * e, o.petal ? 2 : 1];
  };
  // ---- drops and flakes, each with a place on the pavement and a time
  const TIME = T.uniform(0), RAIN = T.uniform(0), SNOW = T.uniform(new THREE.Vector4(1e6, 1, 0, 0));
  { const inRim = (x, z) => { let c = false; for (let i = 0, j = rim.length - 1; i < rim.length; j = i++) { const [a, b] = rim[i], [u, v] = rim[j]; if (b > z !== v > z && x < (u - a) * (z - b) / (v - b) + a) c = !c; } return c; };
    const spots = (n, seed) => { const out = []; for (let i = 0; out.length < n * 4 && i < n * 40; i++) { const X = mix(-440, 330, chance(seed + i * 3)), Y = mix(-215, -36, chance(seed + i * 3 + 1)), [x, z] = floorAt(X, Y); if (!inRim(x, z) || Math.hypot(x, z) < 1.72 || x * FACE[0] + z * FACE[1] < 0.12 || (X > -24 && z < 0.9)) continue; out.push(x, z, chance(seed + i * 7 + 2), chance(seed + i * 11 + 5)); } return out; };
    const sheet = (list, place, paint, order) => { const g = kit.keep(new THREE.InstancedBufferGeometry()); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute("aSpot", new THREE.InstancedBufferAttribute(new Float32Array(list), 4)); g.instanceCount = list.length / 4;
      const m = kit.keep(new THREE.MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false })), q = T.positionGeometry.xy, spot = T.attribute("aSpot", "vec4"), at = T.wgslFn(place + FALL)({ q, spot, eye, t: TIME, rain: RAIN, snow: SNOW }); m.positionNode = T.vec3(at.xy, 0); m.fragmentNode = T.wgslFn(paint)({ q: T.varying(q), spot: T.varying(spot), k: T.varying(at.z) }); const x = new THREE.Mesh(g, m); x.frustumCulled = false; x.renderOrder = order; world.add(x); };
    sheet(spots(240, 11), "fn drop(q: vec2f, spot: vec4f, eye: vec3f, t: f32, rain: f32, snow: vec4f) -> vec3f { let age = fract(t / 1.7 + spot.z) * 1.7; let h = 3.1 - 7.4 * age; let on = select(0.0, 1.0, rain > 0.0 && h > -0.05); let c = placed(vec3f(spot.x, max(h, 0.0), spot.y), eye); let size = 125.0 / (eye.z - spot.y) * 1.0; return vec3f(c + vec2f(q.x * 1.1, (q.y + 1.0) * 0.5 * min(0.30, max(3.1 - h, 0.0)) * size * 4.0) * on, on * rain * smoothstep(3.0, 2.2, h)); }",
      "fn paintDrop(q: vec2f, spot: vec4f, k: f32) -> vec4f { let e = smoothstep(1.0, 0.35, abs(q.x)) * smoothstep(1.0, 0.2, q.y) * smoothstep(-1.0, -0.86, q.y); return vec4f(mix(vec3f(0.92, 0.95, 0.94), vec3f(0.20, 0.23, 0.22), smoothstep(-0.1, 0.5, q.x)), e * k * 0.72); }", 4);
    const snow = spots(330, 501);
    sheet(snow, "fn melt(q: vec2f, spot: vec4f, eye: vec3f, t: f32, rain: f32, snow: vec4f) -> vec3f { let e = t - (snow.x + spot.z * snow.y); let on = select(0.0, 1.0, e > 0.0 && e < 11.0); let c = placed(vec3f(spot.x, 0.0, spot.y), eye); let s = 652.0 / (eye.z - spot.y); let r = (0.030 + 0.045 * spot.w) * smoothstep(-0.2, 1.6, e); let lean = 1.75 / (eye.z - spot.y); return vec3f(c + q * vec2f(r * s, r * s * lean) * on, on * smoothstep(0.0, 0.8, e) * smoothstep(11.0, 5.0, e)); }",
      "fn paintMelt(q: vec2f, spot: vec4f, k: f32) -> vec4f { let a = atan2(q.y, q.x); let r = length(q) + 0.10 * sin(a * 3.0 + spot.w * 20.0) + 0.05 * sin(a * 7.0 + spot.z * 40.0); return vec4f(vec3f(0.010, 0.012, 0.012), smoothstep(0.90, 0.72, r) * k * 0.62 * smoothstep(-0.12, 0.30, spot.w)); }", 2);
    sheet(snow, "fn flake(q: vec2f, spot: vec4f, eye: vec3f, t: f32, rain: f32, snow: vec4f) -> vec3f { let e = t - (snow.x + spot.z * snow.y); let h = max(-e, 0.0) * (0.62 + 0.25 * spot.w); let on = select(0.0, 1.0, e < 1.5 && h < 3.0); let way = vec3f(0.12 * sin(h * 2.6 + spot.w * 30.0) * min(h, 1.0), h, 0.10 * cos(h * 2.1 + spot.z * 30.0) * min(h, 1.0)); let c = placed(vec3f(spot.x, 0.0, spot.y) + way, eye); let r = (1.15 + 1.55 * spot.w) * (5.2 / (eye.z - spot.y)) * (1.0 - smoothstep(0.1, 1.5, e)); return vec3f(c + q * r * on * vec2f(1.0, mix(1.0, 0.6, smoothstep(0.0, 0.2, e))), on * smoothstep(3.0, 2.5, h)); }",
      "fn paintFlake(q: vec2f, spot: vec4f, k: f32) -> vec4f { let a = atan2(q.y, q.x); let r = length(q) + 0.10 * cos(a * 2.0 + spot.w * 9.0) + 0.09 * sin(a * 3.0 + spot.z * 30.0) + 0.07 * sin(a * 5.0 + spot.w * 50.0); return vec4f(mix(vec3f(0.97), vec3f(0.66, 0.69, 0.68), smoothstep(0.45, 1.0, dot(q, vec2f(0.5, -0.8)) + 0.25)), smoothstep(0.95, 0.70, r) * k); }", 3);
  }
  let sway = [0, 0], hot = 0, reach = 0, breath = 1, trodden = -1; const ROUND = Math.min(16, end * 0.2);
  kit.post({ shadow: 0.4 });
  return {
    frame(m) {
      const t = m.t; sway = sway.map((v, i) => kit.follow(v, m.pointer.inside ? [m.pointer.x / 480, m.pointer.y / 270][i] : 0, 0.4, m.dt));
      const at = [EYE[0] + 0.35 * sway[0], EYE[1] + 0.06 * sway[1], EYE[2]]; eye.value.set(...at);
      const spin = story.spin(t), [her, him] = people, warm = soft(place(her, t)); place(him, t); const joined = Math.hypot(her.x - him.x, her.z - him.z) < 0.74;
      honey.value = warm; lit.value = 1 + 0.25 * warm;
      const card = (x, z) => { const dx = at[0] - x, dz = at[2] - z, l = Math.hypot(dx, dz); return [x + dx / l * 0.2, z + dz / l * 0.2, dx / l, dz / l]; };
      const one = joined ? card((her.x + him.x) / 2, (her.z + him.z) / 2) : card(her.x, her.z), two = joined ? [0, -99, 0, 1] : card(him.x, him.z); standing[0].value.set(...one); standing[1].value.set(...two); him.cell.value = joined ? 0 : 1;
      // the weather of this turn, and the prints that were left
      const w = weather(t), is = (n) => (w.is === n ? w.much : 0), upTo = story.prints.findLastIndex((p) => p[3] <= t) + 1, snows = lapStart.findIndex((s, k) => k < last1 && yearOf(k)[0] === "snow" && t < lapStart[k + 1] + 12); TIME.value = t; RAIN.value = is("rain"); kit.post({ shadow: 0.4 - 0.22 * Math.max(is("rain"), is("snow")) });
      if (snows >= 0) SNOW.value.set(lapStart[snows] + 2.2, (lapStart[snows + 1] - lapStart[snows]) - 5, 0, 0); else SNOW.value.x = 1e6;
      if (upTo !== trodden) { trodden = upTo; const d = treads.image.data; d.fill(0); for (let i = 0; i < 24; i++) { const p = story.prints[upTo - 1 - i]; [p?.[0] ?? 0, p?.[1] ?? 0, p ? Math.atan2(Math.sin(p[2]), Math.cos(p[2])) : 0, p?.[3] ?? -999].forEach((v, k) => { d[i * 4 + k] = THREE.DataUtils.toHalfFloat(v); }); } treads.needsUpdate = true; }
      door.set({ sky: [is("rain"), is("sun"), is("shade"), is("seep") * ramp(w.x, 0.02, 0.92)], earth: [w.dry, w.day, t, upTo && t - story.prints[upTo - 1][3] < 26 ? 1 : 0], leaf: leafAt(t) });
      // the words: the line that is sung lies in one pair of strips, the one before in the other
      const now = lines.findLast((l) => t > l.start - 0.5 && t < Math.max(l.end + 1.8, 0)), slot = now ? now.i % 2 : 0;
      if (now && written[slot]?.line !== now) { written[slot] = compose(now, slot); words[slot].redraw(); }
      const change = (a, b) => (b ? Math.min(Math.max(b.start - 0.42, a ? a.end - 0.05 : -9), b.start - 0.15) : Infinity), fades = [0, 1].map((k) => { const o = written[k]; if (!o) return 0; const l = o.line, into = change(lines[l.i - 1], l), out = Math.min(l.end + 1.3, change(l, lines[l.i + 1])); return ramp(t, into + 0.09, into + 0.27) * (1 - ramp(t, out, out + (out < l.end + 1 ? 0.15 : 0.5))); });
      const R = (k, i) => (fades[k] > 0 && written[k]?.rows[i]) || null, at4 = (r) => r?.at ?? NONE;
      door.set({ row0: at4(R(0, 0)), row1: at4(R(0, 1)), row2: at4(R(1, 0)), row3: at4(R(1, 1)), show: fades, said: [front(R(0, 0), t), front(R(0, 1), t), front(R(1, 0), t), front(R(1, 1), t)], going: m.playing ? 1 : 0, hot: (hot = kit.follow(hot, m.hover === "play" ? 1 : 0, 0.08, m.dt)), glow: [(reach = kit.follow(reach, m.hover === "seek" ? 1 : 0, 0.08, m.dt)), (breath = kit.follow(breath, m.playing ? 1 : 0.62 + 0.42 * Math.sin(m.now * TAU / 4.4), 0.12, m.dt)), 1 - (1 - clip((t - story.stop + ROUND) / ROUND)) ** 2.3, ramp(t, story.stop - ROUND, story.stop - ROUND + 1.2)] });
      door.set({ solesA: her.stand, solesB: him.stand, weight: [...her.weight, ...him.weight], ahead: [...her.ahead, ...him.ahead], there: [her.seen, joined ? 0 : him.seen, her.free, him.free], lens: 0.12 * (1 - 0.45 * warm), eye: at, spin, her: one, him: two, warm, lit: lit.value });
      { const [x, y] = seen(...KNOB); kit.controls({ play: { x, y, r: 30 }, seek: { path: WAY.map(([a, b, p]) => [...seen(a, b), p]), reach: 11 } }); }
    },
  };
}
