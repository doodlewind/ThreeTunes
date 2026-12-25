export const about = {
  name: "Where Two Lights Meet",
  note: "On the stone floor of a small ballroom a rose and a green spotlight look for each other; two shadows dance in them, and where they meet the floor turns white.",
  palette: ["#0f1f1a", "#ff8fa6", "#8ff0c8", "#fff3e0"],
};

// ---- people. Nobody sees them: they are only there to throw a shadow. Metres; x to the right, y up, z towards us.
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mix = (a, b, t) => a + (b - a) * t, mixp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const clip = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), soft = (t) => { const x = clip(t); return x * x * (3 - 2 * x); }, ramp = (t, a, b) => soft((t - a) / (b - a));
const TAU = Math.PI * 2, UP = [0, 1, 0], chance = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const ahead = (yaw) => [Math.cos(yaw), 0, -Math.sin(yaw)], left = (yaw) => [-Math.sin(yaw), 0, -Math.cos(yaw)];
/** a table of numbers read as a smooth curve: rows [at, a, b, …], growing */
const along = (rows, x) => {
  let i = 0; while (i < rows.length - 2 && x > rows[i + 1][0]) i++;
  const P = (k) => rows[Math.max(0, Math.min(rows.length - 1, k))], a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2), f = clip((x - b[0]) / (c[0] - b[0] || 1));
  return b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f ** 3));
};

const SCRATCH = new Float64Array(9 * 64), POINT = new Float64Array(9), WHEELS = {}, wheel = (n) => (WHEELS[n] ??= Float64Array.from({ length: n * 2 }, (_, i) => (i % 2 ? Math.sin : Math.cos)(((i >> 1) / n) * TAU)));
/** A body as a mesh of lofts with smooth outlines, laid anew every frame; which triangles there are never changes. */
class Body {
  constructor(THREE, kit, fine = 3, sides = 14) { this.fine = fine; this.sides = sides; this.k = 0; this.index = []; this.first = true; this.pos = new Float32Array(3 * 24000); this.THREE = THREE; this.geometry = kit.keep(new THREE.BufferGeometry()); }
  dot3(x, y, z) { const k = this.k++ * 3; this.pos[k] = x; this.pos[k + 1] = y; this.pos[k + 2] = z; }
  /** rows of n points each, closed into a tube or open like a sheet */
  weave(base, rows, n, closed = true) { if (this.first) for (let i = 0; i + 1 < rows; i++) for (let j = 0; j < (closed ? n : n - 1); j++) { const a = base + i * n + j, b = base + i * n + (j + 1) % n; this.index.push(a, b, a + n, b, b + n, a + n); } }
  /** rings: [middle, axis one, axis two, radius along one, radius along two]; a smooth skin over them */
  loft(rings, sides = this.sides, fine = this.fine) {
    sides = Math.min(sides, this.sides); fine = Math.min(fine, this.fine);
    const base = this.k, n = rings.length - 1, F = SCRATCH, v = POINT, W = wheel(sides), pos = this.pos; let count = 0, o = base * 3;
    for (let i = 0; i <= n; i++) { const [c, u, w, a, b] = rings[i], k = i * 9; F[k] = c[0]; F[k + 1] = c[1]; F[k + 2] = c[2]; F[k + 3] = u[0] * a; F[k + 4] = u[1] * a; F[k + 5] = u[2] * a; F[k + 6] = w[0] * b; F[k + 7] = w[1] * b; F[k + 8] = w[2] * b; }
    for (let i = 0; i <= n; i++) for (let s = 0; s < (i < n ? fine : 1); s++) {
      const f = s / fine, A = Math.max(0, i - 1) * 9, B = i * 9, C = Math.min(n, i + 1) * 9, D = Math.min(n, i + 2) * 9, f2 = f * f, f3 = f2 * f;
      for (let k = 0; k < 9; k++) { const p = F[A + k], q = F[B + k], r = F[C + k], t = F[D + k]; v[k] = 0.5 * (2 * q + (r - p) * f + (2 * p - 5 * q + 4 * r - t) * f2 + (3 * q - p - 3 * r + t) * f3); }
      for (let j = 0; j < sides; j++) { const x = W[j * 2], y = W[j * 2 + 1]; pos[o++] = v[0] + v[3] * x + v[6] * y; pos[o++] = v[1] + v[4] * x + v[7] * y; pos[o++] = v[2] + v[5] * x + v[8] * y; }
      count++;
    }
    this.k = o / 3; this.weave(base, count, sides);
  }
  /** a round limb through points, with a radius at each; its ends are round */
  limb(pts, r, sides, fine) {
    const n = pts.length - 1, rings = []; let u0 = null;
    pts.forEach((p, i) => {
      const d = norm(sub(pts[Math.min(n, i + 1)], pts[Math.max(0, i - 1)])), u = norm(u0 ? add(u0, d, -dot(u0, d)) : cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : UP)), w = cross(d, u); u0 = u;
      if (i === 0) rings.push([add(p, d, -r[0] * 0.95), u, w, r[0] * 0.05, r[0] * 0.05], [add(p, d, -r[0] * 0.6), u, w, r[0] * 0.8, r[0] * 0.8]);
      rings.push([p, u, w, r[i], r[i]]);
      if (i === n) rings.push([add(p, d, r[n] * 0.6), u, w, r[n] * 0.8, r[n] * 0.8], [add(p, d, r[n] * 0.95), u, w, r[n] * 0.05, r[n] * 0.05]);
    });
    this.loft(rings, sides, fine);
  }
  /** done: flattened a little towards `z`, so that the shadow is what a low lamp would throw */
  end(z, flat) {
    const g = this.geometry; for (let i = 2; i < this.k * 3; i += 3) this.pos[i] = z + (this.pos[i] - z) * flat;
    if (this.first) { this.first = false; g.setAttribute("position", new this.THREE.BufferAttribute(this.pos.slice(0, this.k * 3), 3).setUsage(this.THREE.DynamicDrawUsage)); g.setIndex(this.index); this.pos = g.attributes.position.array; }
    g.attributes.position.needsUpdate = true; this.k = 0;
  }
}
/** the joint between two: lengths a, b; it bends towards `pole` */
const bend = (p, q, a, b, pole) => {
  const v = sub(q, p), d = clip(Math.hypot(...v), Math.abs(a - b) + 0.01, a + b - 0.0005), u = norm(v), x = (a * a + d * d - b * b) / (2 * d), h = Math.sqrt(Math.max(0, a * a - x * x)), s = norm(add(pole, u, -dot(pole, u)));
  return [add(add(p, u, x), s, h), add(p, u, d)];
};
const BUILD = [ // her, him: seven and a half heads
  { hip: 0.897, thigh: 0.43, shin: 0.40, ankle: 0.062, wide: 0.078, spine: 0.565, shoulder: 0.152, upper: 0.275, fore: 0.235, neck: 0.128, head: 0.93, foot: 0.225 },
  { hip: 0.958, thigh: 0.455, shin: 0.435, ankle: 0.066, wide: 0.082, spine: 0.60, shoulder: 0.186, upper: 0.30, fore: 0.255, neck: 0.132, head: 0.97, foot: 0.25 },
];

/** Where all joints are. A state `s`: { x, z, yaw, feet: [left, right] of { p, yaw, heel, lift }, weight (1: on the left leg), dip, lean, side, twist, look, nod, roll, hands: [left, right] of { to, dir, across, curl, elbow } } */
function joints(who, s) {
  const B = BUILD[who], f = ahead(s.yaw), l = left(s.yaw);
  const hip = add(add([s.x, B.hip - s.dip, s.z], l, s.weight * 0.060), f, -s.lean * 0.10), pelvis = norm(add(l, UP, s.weight * 0.19));   // the hip over the standing leg is the higher one
  const legs = [1, -1].map((e, i) => {
    const t = s.feet[i], F = ahead(t.yaw), ball = add(add(t.p, F, B.foot * 0.52), UP, 0.012 + t.lift), c = Math.cos(t.heel), n = Math.sin(t.heel), turn = (x, y) => add(add(ball, F, x * c + y * n), UP, -x * n + y * c);
    const ankle = turn(-B.foot * 0.52, B.ankle), top = add(hip, pelvis, e * B.wide), [knee, end] = bend(top, ankle, B.thigh, B.shin, norm(add(F, l, e * 0.10)));
    return { top, knee, ankle: end, F, turn, L: cross(UP, F) };
  });
  const tw = s.yaw + s.twist, fT = ahead(tw), T0 = left(tw), at = [hip]; let dir = UP;
  for (let i = 1; i <= 8; i++) { const k = i / 8; dir = norm(add(add(UP, l, s.weight * (0.06 - 0.40 * Math.sin(k * Math.PI) * (1 - k * 0.6)) + s.side * k), mixp(f, fT, k), 0.10 * Math.sin(k * 5.4 + 0.3) + s.lean * (0.55 + 0.6 * k))); at.push(add(at[i - 1], dir, B.spine / 8)); }
  const T = norm(add(T0, UP, -s.weight * 0.21 - s.side * 0.5)), chest = at[8];
  const arms = [1, -1].map((e, i) => { const h = s.hands[i], root = add(add(add(chest, T, e * B.shoulder), dir, who ? -0.108 : -0.082), fT, 0.004 + (h.push ?? 0)), [elbow, hand] = bend(root, h.to, B.upper, B.fore, norm(h.elbow ?? add(add([0, -1, 0], T, e * 0.5), fT, -0.5))); return { root, elbow, hand, h }; });
  const H = tw + s.look, hf = ahead(H), hl = left(H), stem = norm(add(add(dir, hf, 0.22 + s.nod * 0.35), hl, (s.roll ?? 0) * 0.7)), head = add(add(chest, stem, B.neck), hf, 0.012);
  const face = norm(add(hf, UP, -s.nod)), side = norm(add(hl, UP, s.roll ?? 0)), crown = norm(cross(face, hl)), top = crown[1] < 0 ? crown.map((v) => -v) : crown, tilt = norm(add(top, hl, s.roll ?? 0));
  return { hip, pelvis, at, dir, T, fT, legs, arms, chest, head, face, crown: tilt, side, yaw: s.yaw, f, l, B, x: s.x, z: s.z };
}

// a head from under the chin to the crown: height, half width, half depth, how far forward; then the line of the profile: height, how far forward
const SKULL = [[-0.100, 0.02, 0.02, 0.045], [-0.088, 0.036, 0.042, 0.036], [-0.066, 0.049, 0.058, 0.026], [-0.04, 0.058, 0.070, 0.014], [-0.008, 0.066, 0.086, -0.002], [0.03, 0.071, 0.096, -0.010], [0.062, 0.067, 0.092, -0.014], [0.09, 0.052, 0.074, -0.017], [0.108, 0.030, 0.045, -0.018], [0.114, 0.004, 0.006, -0.018]];
const FACE = [
  [[-0.099, 0.052], [-0.096, 0.074], [-0.086, 0.088], [-0.075, 0.091], [-0.064, 0.0865], [-0.057, 0.0945], [-0.0515, 0.0905], [-0.046, 0.0985], [-0.038, 0.0945], [-0.0325, 0.0945], [-0.028, 0.107], [-0.021, 0.1135], [-0.012, 0.106], [0.002, 0.094], [0.012, 0.0885], [0.03, 0.0945], [0.05, 0.0915], [0.075, 0.077]],
  [[-0.106, 0.050], [-0.103, 0.076], [-0.092, 0.093], [-0.079, 0.096], [-0.066, 0.0885], [-0.058, 0.0955], [-0.0525, 0.0915], [-0.047, 0.0985], [-0.039, 0.0955], [-0.034, 0.096], [-0.030, 0.110], [-0.022, 0.1185], [-0.010, 0.112], [0.004, 0.100], [0.013, 0.0915], [0.026, 0.0995], [0.05, 0.0935], [0.075, 0.078]],
];
// torsos by height over the hip joints: height, half width, half depth, how far forward
const HER = [[-0.10, 0.12, 0.085, -0.01], [-0.02, 0.165, 0.117, -0.018], [0.06, 0.163, 0.118, -0.024], [0.14, 0.130, 0.094, -0.010], [0.205, 0.106, 0.079, 0.004], [0.27, 0.112, 0.083, 0.008], [0.34, 0.126, 0.100, 0.020], [0.395, 0.133, 0.111, 0.027], [0.45, 0.138, 0.094, 0.014], [0.50, 0.144, 0.076, 0], [0.532, 0.128, 0.062, -0.008], [0.556, 0.092, 0.052, -0.012], [0.580, 0.057, 0.045, -0.010], [0.61, 0.038, 0.037, -0.004]];
const HIM = [[-0.10, 0.13, 0.10, -0.005], [-0.02, 0.158, 0.118, -0.012], [0.08, 0.150, 0.110, -0.010], [0.18, 0.140, 0.098, 0.002], [0.30, 0.156, 0.112, 0.012], [0.40, 0.172, 0.120, 0.014], [0.47, 0.176, 0.104, 0.004], [0.525, 0.152, 0.084, -0.006], [0.562, 0.112, 0.066, -0.012], [0.594, 0.074, 0.056, -0.012], [0.625, 0.055, 0.052, -0.004]];

/** a hand: `d` where the fingers point, `s` across the palm towards the thumb */
function hand(b, a, who) {
  const q = who ? 1.12 : 0.98, d = norm(a.h.dir ?? sub(a.hand, a.elbow)), s = norm(add(a.h.across ?? UP, d, -dot(a.h.across ?? UP, d) / 1)), n = cross(s, d), c = a.h.curl ?? 0.35, w = a.hand, wide = a.h.spread ?? 0.10;
  const ar = norm(sub(a.hand, a.elbow)); b.loft([[add(w, ar, -0.05), s, n, 0.017 * q, 0.017 * q], [add(w, ar, -0.012), s, n, 0.0185 * q, 0.016 * q], [add(w, d, 0.03 * q), s, n, 0.030 * q, 0.0135 * q], [add(w, d, 0.062 * q), s, n, 0.0345 * q, 0.012 * q]], 10, 2);
  let D = d, P = add(w, d, 0.060 * q); const rings = [[P, s, n, 0.034 * q, 0.012 * q]];
  for (const [part, turn, r] of [[0.034, 0.30, 0.0345], [0.034, 0.75, 0.031], [0.028, 0.85, 0.024], [0.016, 0.5, 0.012], [0.004, 0, 0.002]]) { D = norm(add(add(D, n, c * turn), s, -0.05)); P = add(P, D, part * q); rings.push([P, s, norm(cross(s, D)), r * q, Math.min(r, 0.0105) * q]); }
  b.loft(rings, 10, 2);
  const t0 = add(add(w, d, 0.018 * q), s, 0.018 * q), t1 = norm(add(add(d, s, 0.70 + wide), n, 0.25)), t2 = norm(add(add(d, s, 0.35 + wide), n, 0.3)); b.limb([t0, add(t0, t1, 0.034 * q), add(add(t0, t1, 0.034 * q), t2, 0.028 * q), add(add(t0, t1, 0.034 * q), t2, 0.044 * q)], [0.012 * q, 0.0105 * q, 0.0085 * q, 0.005 * q], 6, 2);
}

/** Lays one person. `past`: the same joints a little earlier, evenly over 0.5 s, for all that hangs and lags behind; o: { t, whirl 0…1, z, flat } */
function lay(b, who, J, past, o) {
  const rich = b.fine > 1, { B, at, T, fT } = J, spine = (y) => { const x = Math.min(clip(y / B.spine, -0.2, 1.1) * 8, 7.999), i = Math.max(0, Math.floor(x)); return add(at[i], sub(at[i + 1], at[i]), x - i); };
  const then = (v, pickp) => { const x = clip(v) * (past.length - 1), i = Math.min(past.length - 2, Math.floor(x)); return mixp(pickp(past[i]), pickp(past[i + 1]), x - i); };
  const P = who ? HIM : HER, axes = (y) => { const k = clip(y / B.spine); return [norm(mixp(J.pelvis, T, k)), norm(mixp(J.f, fT, k))]; };
  b.loft(P.map(([y, a, d, off]) => { const [u, w] = axes(y); return [add(spine(y), w, off), u, w, a, d]; }), 18);

  J.legs.forEach((g, i) => {
    const F = B.foot, back = g.F.map((v) => -v), foot = (x, y, h, wide) => [g.turn(x * F, y), g.L, norm(sub(g.turn(x * F, y + 0.01), g.turn(x * F, y))), wide, h];
    b.loft([foot(-0.72, 0.026, 0.004, 0.004), foot(-0.695, 0.027, 0.018, 0.018), foot(-0.62, 0.031, 0.029, 0.026), foot(-0.42, 0.046, 0.044, 0.030), foot(-0.22, 0.040, 0.030, 0.031), foot(0.0, 0.020, 0.021, 0.038), foot(0.18, 0.008, 0.014, 0.036), foot(0.29, 0.004, 0.010, 0.026), foot(0.325, 0.003, 0.003, 0.006)], 12);
    if (!who) b.limb([g.top, mixp(g.top, g.knee, 0.35), mixp(g.top, g.knee, 0.75), add(g.knee, g.F, 0.004), add(mixp(g.knee, g.ankle, 0.14), back, 0.006), add(mixp(g.knee, g.ankle, 0.32), back, 0.015), add(mixp(g.knee, g.ankle, 0.55), back, 0.008), mixp(g.knee, g.ankle, 0.80), g.ankle], [0.082, 0.076, 0.056, 0.047, 0.045, 0.050, 0.042, 0.0285, 0.029], 12);
    else { // wide trousers: a crease in front, wide over the foot, breaking on the instep, the cloth a little late
      const late = then(0.35, (q) => q.legs[i].ankle), drag = sub(late, g.ankle), hem = add(add(g.turn(-0.50 * F, B.ankle - 0.034), drag, 0.45), back, 0.004), shin = (f) => add(mixp(g.knee, hem, f), drag, 0.25 * f), u = g.L, ring = (p, a, d, tip = 0) => [p, u, norm(add(g.F, UP, tip)), a, d];
      const ka = mixp(g.top, g.knee, 0.82), kb = shin(0.16), kn = mixp(g.knee, mixp(ka, kb, 0.5), 0.35);
      b.loft([ring(add(g.top, UP, 0.03), 0.085, 0.10), ring(mixp(g.top, g.knee, 0.18), 0.098, 0.110), ring(mixp(g.top, g.knee, 0.5), 0.092, 0.102), ring(ka, 0.082, 0.089), ring(kn, 0.079, 0.084), ring(kb, 0.079, 0.084), ring(shin(0.42), 0.084, 0.091), ring(shin(0.68), 0.089, 0.099), ring(add(shin(0.84), g.F, 0.002), 0.092, 0.103, 0.05), ring(add(shin(0.94), g.F, 0.0), 0.091, 0.101, 0.15), ring(add(hem, g.F, 0.0), 0.092, 0.104, 0.22), ring(add(hem, UP, 0.003), 0.05, 0.06, 0.22)], 16);
    }
  });

  if (!who) { // the skirt: every lower ring is where the hips were a moment before, twisted by the turn, and it flies out
    const rows = rich ? 16 : 9, n = rich ? 46 : 26, base = b.k, fly = o.whirl, way = Math.sign(J.yaw - past[past.length - 1].yaw) || 1, still = then(0.8, (q) => q.hip), pull = Math.atan2(-(still[2] - J.hip[2]), still[0] - J.hip[0]);
    for (let j = 0; j < rows; j++) {
      const v = j / (rows - 1), late = v * 0.9, c0 = then(late, (q) => q.hip), [u0] = then(late, (q) => [q.yaw]), y = 0.212 - v * (0.70 - 0.10 * fly) + fly * 0.24 * v * v, c = mixp(spine(Math.max(0, 0.212 - v * 0.32)), add(c0, sub(c0, J.hip), 0.7), soft(v * 2)); c[1] = J.hip[1] + y;
      const r0 = 0.095 + 0.080 * soft(v * 3.2) * (1 - 0.35 * v) + 0.165 * v ** 1.35 + fly * 0.27 * v ** 1.25, deep = v ** 1.5 * (0.105 - 0.03 * fly);
      for (let i = 0; i < n; i++) {
        const w = (i / n) * TAU, yaw = mix(J.yaw, u0, v), lag = way * fly * v * 1.7, bow = w * 7 + 0.8 * Math.sin(w * 2 + 1) - lag, cs = Math.cos(w + yaw), sn = Math.sin(w + yaw), oval = mix(Math.abs(Math.sin(w)) * 0.24 + 0.80, Math.abs(Math.sin(w)) * 0.08 + 0.94, soft(v * 1.8));
        let r = r0 * oval * (1 + deep * (Math.sin(bow) + 0.22 * Math.sin(w * 11 + 1.7 - lag)));
        for (const L of J.legs) { const a = (L.knee[0] - c[0]) * cs - (L.knee[2] - c[2]) * sn; const over = (a + 0.060) * soft((v - 0.05) * 1.9) - r; r += 0.5 * (over + Math.sqrt(over * over + 0.0016)) * 0.62; }
        const lift = fly * 0.11 * v * v * Math.cos(w + yaw - way * 0.9) + 0.020 * v ** 3 * Math.sin(bow + 1.2) - (1 - fly) * 0.022 * v ** 3 * Math.cos(w + yaw - pull);
        b.dot3(c[0] + cs * r, c[1] + lift, c[2] - sn * r);
      }
    }
    b.weave(base, rows, n);
  } else { // an open shirt over it: from the shoulders round the back, two loose fronts, a hem that lags; collar and wide short sleeves
    const rows = rich ? 11 : 7, n = rich ? 34 : 18, base = b.k;
    for (let j = 0; j < rows; j++) {
      const v = j / (rows - 1), y = 0.545 - v * 0.665, [u, w] = axes(y), [, a, d, off] = along(HIM, y), c = add(spine(y), w, off), lag = sub(then(0.45 * v, (q) => q.hip), J.hip);
      for (let i = 0; i < n; i++) {
        const f = i / (n - 1), q = Math.PI * 0.5 + 0.30 + 0.16 * v + f * (TAU - 0.60 - 0.32 * v), front = Math.max(0, Math.sin(q)), ease = 1.04 + 0.17 * v ** 1.3 + o.whirl * 0.22 * v * v, fold = 1 + 0.055 * v * Math.sin(q * 7 + 0.5 * Math.sin(o.t * 1.1)) , flap = front ** 3 * (0.080 * v ** 1.6 + 0.022 * v * Math.sin(o.t * 1.7 + 3 * v));
        const x = Math.cos(q) * a * ease * fold, z = Math.sin(q) * d * (ease + 0.05) * fold + flap, dy = -0.040 * v ** 3 * Math.sin(q) ** 2 + 0.010 * v ** 3 * Math.sin(q * 7);
        b.dot3(c[0] + u[0] * x + w[0] * z + lag[0] * v * v * 0.8, c[1] + u[1] * x + w[1] * z + dy, c[2] + u[2] * x + w[2] * z + lag[2] * v * v * 0.8);
      }
    }
    b.weave(base, rows, n, false);
    const cb = b.k, cn = 20; for (let j = 0; j < 3; j++) for (let i = 0; i < cn; i++) { // the collar: high at the nape, two points in front
      const q = Math.PI * 0.5 + 0.35 + (i / (cn - 1)) * (TAU - 0.7), bk = clip(-Math.sin(q)), fr = clip(Math.sin(q)), r = [0.058, 0.066, 0.086][j] + fr * 0.018 * (j / 2), y = 0.600 + [0.036, 0.030, -0.012][j] * (0.6 + 0.5 * bk) - fr * 0.050 * (0.5 + j / 2) - 0.012 * (1 - bk), c = spine(Math.min(y, 0.6)), [u, w] = axes(0.6);
      const p = add(add(add(c, J.dir, Math.max(0, y - 0.6)), u, Math.cos(q) * r), w, Math.sin(q) * r * 0.92 - 0.006); b.dot3(p[0], p[1], p[2]);
    }
    b.weave(cb, 3, cn, false);
  }

  J.arms.forEach((a, i) => {
    const e = i ? -1 : 1, ea = mixp(a.root, a.elbow, 0.86), eb = mixp(a.elbow, a.hand, 0.14), el = mixp(a.elbow, mixp(ea, eb, 0.5), 0.35), inner = add(add(a.root, T, -e * 0.035), J.dir, 0.008);
    if (who) {
      b.limb([inner, a.root, mixp(a.root, a.elbow, 0.45), ea, el, eb, mixp(a.elbow, a.hand, 0.32), mixp(a.elbow, a.hand, 0.7), a.hand], [0.050, 0.054, 0.047, 0.038, 0.037, 0.038, 0.041, 0.031, 0.0235], 12, 2);
      const sl = (f) => add(mixp(a.root, a.elbow, f), UP, -0.010 * f), dr = norm(sub(a.elbow, a.root)), su = norm(cross(dr, fT)), sw = cross(dr, su); b.loft([[add(add(a.root, T, -e * 0.085), J.dir, 0.040), su, sw, 0.030, 0.034], [add(add(a.root, T, -e * 0.035), J.dir, 0.016), su, sw, 0.050, 0.054], [add(a.root, T, e * 0.004), su, sw, 0.058, 0.062], [sl(0.28), su, sw, 0.064, 0.069], [sl(0.55), su, sw, 0.070, 0.076], [sl(0.74), su, sw, 0.076, 0.084], [sl(0.745), su, sw, 0.03, 0.03]], 14, 2);
    } else b.limb([inner, a.root, mixp(a.root, a.elbow, 0.3), mixp(a.root, a.elbow, 0.6), ea, el, eb, mixp(a.elbow, a.hand, 0.3), mixp(a.elbow, a.hand, 0.68), a.hand], [0.036, 0.041, 0.037, 0.0335, 0.030, 0.0285, 0.0295, 0.0315, 0.0245, 0.018], 12, 2);
    hand(b, a, who);
  });

  const h = J.head, k = B.head, on = (y, x, z = 0) => add(add(add(h, J.crown, y * k), J.face, x * k), J.side, z * k), base = add(J.chest, J.dir, -0.03);
  b.limb([base, mixp(base, on(-0.05, -0.028), 0.45), on(-0.052, -0.030), on(0, -0.03)], who ? [0.060, 0.052, 0.054, 0.05] : [0.042, 0.0345, 0.0375, 0.04], 12);
  b.loft(SKULL.map(([y, a, d, off]) => [on(who && y < -0.05 ? y * 1.05 : y, off), J.side, J.face, a * k, d * k]), 16);
  b.loft(FACE[who].map(([y, x]) => [on(y, x - 0.03), J.side, J.face, (x > 0.1 ? 0.012 : 0.022) * k, 0.03 * k]), 8, 2);
  // hair in locks: each a smooth tapering curve
  if (who) { // thick, falling over the forehead
    b.loft([[-0.035, 0.060, 0.050, -0.052], [0, 0.076, 0.088, -0.032], [0.04, 0.083, 0.103, -0.020], [0.08, 0.079, 0.103, -0.014], [0.108, 0.062, 0.086, -0.012], [0.128, 0.034, 0.052, -0.012], [0.134, 0.004, 0.006, -0.012]].map(([y, a, d, off]) => [on(y, off), J.side, J.face, a * k, d * k]), 16);
    const swing = sub(then(0.4, (q) => q.head), h);
    for (let i = 0; i < 9; i++) { const z = (i / 8 - 0.5) * 0.11, v = chance(i + 3), l = 0.7 + 0.5 * v; b.limb([on(0.112, 0.02, z * 0.7), on(0.118, 0.062, z), on(0.095, 0.098, z * 1.1), add(on(0.062 - 0.012 * l, 0.112, z * 1.15), swing, 0.10), add(on(0.040 - 0.022 * l, 0.106 + 0.010 * v, z * 1.2), swing, 0.22)], [0.020, 0.022, 0.017, 0.010, 0.002], 7, 3); }
    for (let i = 0; i < 9; i++) { const w = (i / 8 - 0.5) * 3.6, sx = Math.sin(w), cx = -Math.cos(w), v = chance(i + 20); b.limb([on(0.055, cx * 0.080 - 0.018, sx * 0.062), on(0.01, cx * 0.098 - 0.018, sx * 0.076), add(on(-0.030, cx * 0.094 - 0.016, sx * 0.075), swing, 0.12), add(on(-0.052 - 0.02 * v, cx * (0.096 + 0.022 * v) - 0.012, sx * 0.078), swing, 0.25)], [0.020, 0.021, 0.014, 0.002], 7, 3); }
    for (let i = 0; i < 7; i++) { const w = 0.5 + i * 0.75, v = chance(i + 50), cx = Math.cos(w), sx = Math.sin(w); b.limb([on(0.096, cx * 0.03 - 0.015, sx * 0.02), on(0.108 + 0.006 * v, cx * 0.064 - 0.016, sx * 0.04), on(0.084, cx * 0.098 - 0.018, sx * 0.062), on(0.052 - 0.012 * v, cx * 0.114 - 0.020, sx * 0.072)], [0.026, 0.022, 0.015, 0.003], 7, 3); }
  } else { // long, waved, combed back over the shoulders; loose strands swing after her
    b.loft([[-0.03, 0.062, 0.044, -0.060], [0.0, 0.074, 0.074, -0.044], [0.04, 0.080, 0.096, -0.028], [0.08, 0.077, 0.099, -0.021], [0.108, 0.060, 0.080, -0.019], [0.126, 0.034, 0.048, -0.019], [0.132, 0.004, 0.006, -0.019]].map(([y, a, d, off]) => [on(y, off), J.side, J.face, a * k, d * k]), 16);
    const fly = o.whirl;
    const lock = (w, len, r, seed, loose, out0 = 0) => {
      const n = rich ? 9 : 6, pts = [], rs = [];
      for (let j = 0; j <= n; j++) {
        const v = j / n, late = v * (0.62 + 0.38 * loose), hd = then(late, (q) => q.head), fc = then(late, (q) => q.face), sd = then(late, (q) => q.side), bk = norm([-fc[0], 0, -fc[2]]), sl = norm([sd[0], 0, sd[2]]);
        const wave = Math.sin(v * 14 + 0.4 * Math.sin(w) + seed * 0.07) * 0.024 * soft(v * 2.2) * (1 + 0.6 * loose), out = 0.076 + out0 + 0.030 * Math.sin(Math.min(1, v * 1.25) * Math.PI) - 0.018 * v + wave + fly * 0.12 * v * v, y = (0.066 - 0.018 * Math.abs(w)) * (1 - soft(v * 1.6)) - v * len * (1 - 0.28 * fly * v);
        pts.push(add(add(add(hd, bk, Math.cos(w) * (out + 0.020)), sl, Math.sin(w) * (out * 0.92)), UP, y)); rs.push(r * (0.76 + 0.44 * Math.sin(clip(v * 1.15) * Math.PI) + 0.24 * Math.sin(v * 14 + 0.4 * Math.sin(w) + seed * 0.07)) * (1 - 0.92 * v ** 4) + 0.001);
      }
      b.limb(pts, rs, 8, 2);
    };
    { const m = rich ? 9 : 5; for (let i = 0; i <= m; i++) lock((i / m - 0.5) * 2.7, 0.43 + 0.09 * chance(i + 5) - 0.07 * Math.abs(i / m * 2 - 1), rich ? 0.0265 : 0.034, i * 6 / m, 0); }
    if (rich) for (let i = 0; i < 6; i++) lock((chance(i + 70) - 0.5) * 2.2, 0.42 + 0.10 * chance(i + 60), 0.0060, i * 2.3, 1, 0.012 + 0.012 * chance(i));
    for (const e of [-1, 1]) { const t1 = then(0.4, (q) => q.head), t2 = sub(t1, h); const q0 = on(0.030, 0.045, e * 0.078), fall = (y, x, k) => add(add(add(q0, UP, y * B.head), J.f, x), t2, k); b.limb([on(0.100, 0.052, e * 0.040), on(0.072, 0.070, e * 0.062), q0, fall(-0.055, -0.033, 0.15), fall(-0.090, -0.040, 0.35), fall(-0.128, -0.040, 0.6)], [0.014, 0.014, 0.013, 0.009, 0.005, 0.001], 6, 3); }
  }
  b.end(o.z, o.flat);
}
// ---- the dance. A plan says where the two are and how much of each figure of the dance there is: w: { alone, see, offer, take, close, under, rest }
const POSE = {
  alone: [{ open: -1.0, look: 0.86, nod: 0.10, roll: 0.10, lean: 0.0, side: 0.02 }, { open: 0.92, look: -0.74, nod: 0.20, roll: 0.02, lean: 0.03, side: 0 }],
  see: [{ open: -0.55, look: 0.45, nod: -0.05, roll: 0.03, lean: 0.03, side: 0 }, { open: 0.50, look: -0.42, nod: 0.05, roll: 0, lean: 0.02, side: 0 }],
  offer: [{ open: -0.30, look: 0.22, nod: 0.06, roll: 0.05, lean: 0.06, side: 0 }, { open: 0.26, look: -0.20, nod: 0.14, roll: 0, lean: 0.15, side: 0 }],
  take: [{ open: -0.34, look: 0.28, nod: 0.02, roll: 0.04, lean: -0.11, side: 0.03 }, { open: 0.30, look: -0.24, nod: 0.10, roll: 0, lean: -0.06, side: 0 }],
  close: [{ open: -0.05, look: 0.12, nod: 0.02, roll: 0.12, lean: 0.10, side: 0 }, { open: 0.06, look: 0.05, nod: 0.42, roll: 0.05, lean: 0.125, side: 0 }],
  under: [{ open: 0, look: 0, nod: -0.06, roll: 0.10, lean: -0.04, side: 0.05 }, { open: 0.34, look: -0.26, nod: 0.02, roll: 0, lean: 0.0, side: 0 }],
  rest: [{ open: -0.02, look: 0.10, nod: 0.20, roll: 0.10, lean: 0.165, side: 0 }, { open: 0.04, look: 0.06, nod: 0.44, roll: 0.04, lean: 0.130, side: 0 }],
};
const FIGURES = Object.keys(POSE), GAP = { alone: 0, see: 0, offer: 0, take: 1.16, close: 0.45, under: 0.62, rest: 0.425 };
/** all numbers of the figures, each as much as there is of it */
const blend = (q, who) => { const out = {}; for (const n of FIGURES) { const k = q.w[n] ?? 0; if (k) for (const [a, v] of Object.entries(POSE[n][who])) out[a] = (out[a] ?? 0) + v * k; } return out; };
const place = (who, q) => { const d = ahead(q.psi), s = who ? 1 : -1; return { x: q.x + d[0] * s * q.gap / 2, z: q.z + d[2] * s * q.gap / 2, yaw: q.psi + (who ? Math.PI : q.spin * TAU) + blend(q, who).open }; };

let alive = 0;   // they go on breathing while the music is paused
/** the state of one of them at time t; `step`: how long a step takes */
const stand = (who, t, plan, step) => {
  const q = plan(t), w = q.w, o = blend(q, who), me = place(who, q), you = place(1 - who, q), yaw = me.yaw, f = ahead(yaw), l = left(yaw), B = BUILD[who], Y = BUILD[1 - who], d = ahead(q.psi), near = left(q.psi).map((v) => -v), S = who ? -1 : 1, his = who ? me : you, hers = who ? you : me;
  const calm = 1 - 0.55 * (w.rest ?? 0) - 0.15 * (w.close ?? 0), beat = t / step + (q.still ? 0 : 0), now = Math.floor(beat), u = beat - now, moving = (((now + who) % 2) + 2) % 2;   // 0: the left foot steps now
  const weight = (moving ? 1 : -1) * (1 - 2 * soft((u - 0.42) / 0.58)) * (q.w.under ? 1 - 0.7 * w.under : 1) * (0.55 + 0.45 * calm);
  const feet = [0, 1].map((i) => {
    const e = i ? -1 : 1, go = i === moving, j = go ? now : now - 1, r = go ? soft(u / 0.62) : 1;
    const put = (k) => { const a = place(who, plan(Math.max(0, (k + 1) * step))), c = left(a.yaw), g = ahead(a.yaw), wide = 0.066 + 0.055 * (((k >> 1) % 2 + 2) % 2) * calm, fore = 0.045 * e * (((k >> 1) % 2 + 2) % 2 ? 1 : -1) * calm + (w.offer ?? 0) * (i ? -0.13 : 0.12); return [a.x + c[0] * e * wide + g[0] * fore, 0, a.z + c[2] * e * wide + g[2] * fore, a.yaw + e * 0.17]; };
    const a = put(j - 2), b = put(j), p = mixp(a, b, r), far = Math.hypot(a[0] - b[0], a[2] - b[2]), free = clip(0.5 - e * weight * 0.62);
    return { p: [p[0], 0, p[2]], yaw: p[3], heel: (who ? 0.56 : 0.46) * soft(free) * (0.35 + 0.65 * calm) + (who ? 0 : 0.45 * (w.under ?? 0) + 0.34 * (w.close ?? 0) + 0.22 * (w.rest ?? 0)), lift: Math.sin(Math.PI * clip(u / 0.62)) * (go ? 0.012 + Math.min(0.05, far * 0.14) : 0) };
  });
  const breath = Math.sin(alive * 1.25 + who * 2), sway = Math.sin(Math.PI * beat + 0.6), at = (y, z, side) => [me.x + f[0] * z + l[0] * (side + weight * 0.05), y, me.z + f[2] * z + l[2] * (side + weight * 0.05)];
  const world = (dx, y, dz) => [me.x + d[0] * S * dx + near[0] * dz, y, me.z + d[2] * S * dx + near[2] * dz], toward = d.map((v) => v * S), down = [0, -1, 0];
  // hands: [left, right] in every figure; the ones that meet are her right and his left
  const H = {};
  if (!who) {
    H.alone = [{ to: at(0.835 + 0.012 * sway, 0.075 + 0.03 * sway, 0.30), dir: add(add(down, l, 0.45), f, 0.30), across: add(f, l, 0.2), curl: 0.22, spread: 0.12, elbow: add(add(down, l, 0.7), f, -0.8) }, { to: at(1.475, 0.035, -0.135), dir: add(add(UP, l, 0.55), f, -0.35), across: add(f, UP, -0.2), curl: 0.5, spread: 0.14, elbow: add(add(down, l, -1.3), f, 0.25) }];
    H.see = [{ to: at(0.83, 0.05, 0.235), dir: add(add(down, l, 0.30), f, 0.25), across: f, curl: 0.3, spread: 0.1 }, { to: at(1.235 + 0.008 * breath, 0.150, -0.01), dir: add(add(l, UP, 0.55), f, 0.05), across: add(UP, l, -0.5), curl: 0.35, spread: 0.12, elbow: add(add(down, l, -0.35), f, -1.1) }];
    H.offer = [{ to: at(0.86, -0.02, 0.33), dir: add(add(down, l, 0.6), f, 0.1), across: f, curl: 0.4, spread: 0.1, elbow: add(add(down, l, 0.6), f, -0.9) }, { to: world(0.50, 1.17 + 0.012 * breath, 0.10), dir: add(toward, down, 0.10), across: add(UP, near, 0.45), curl: 0.20, spread: 0.17, elbow: add(down, near, 0.35) }];
    H.under = [{ to: at(1.16, 0.10, 0.46), dir: add(add(l, down, 0.1), f, 0.2), across: add(f, UP, -0.4), curl: 0.06, spread: 0.10 }, null];
  } else {
    H.alone = [{ to: at(0.86 + 0.01 * sway, 0.045 + 0.02 * sway, 0.265), dir: add(add(down, f, 0.22), l, 0.05), across: f, curl: 0.5, spread: 0.05 }, { to: at(0.955, 0.075, -0.185), dir: add(add(down, f, 0.35), l, 0.25), across: f, curl: 0.5, spread: 0.02, elbow: add(add([0, 0, 0], l, -1), f, -0.75) }];
    H.see = [{ to: at(0.86, 0.07, 0.245), dir: add(down, f, 0.25), across: f, curl: 0.4, spread: 0.06 }, { to: at(0.86, 0.03, -0.25), dir: add(down, f, 0.2), across: f, curl: 0.45, spread: 0.05 }];
    H.offer = [{ to: world(0.60, 1.10 + 0.012 * breath, 0.10), dir: add(toward, UP, 0.10), across: add(UP, near, 1.1), curl: 0.13, spread: 0.20, elbow: add(down, near, 0.30) }, { to: at(0.88, -0.09, -0.24), dir: add(add(down, f, 0.1), l, 0.2), across: f, curl: 0.5, spread: 0.03, elbow: add(add(down, l, -0.6), f, -0.9) }];
    H.under = [null, { to: at(0.98, 0.13, -0.33), dir: add(add(down, f, 0.75), l, -0.3), across: f, curl: 0.25, spread: 0.10 }];
  }
  const m = who ? 0 : 1, mid = [q.x, 0, q.z];
  // her right, his left hand, held: at arm's length, at the side, over her head
  const reachT = add([mid[0], 1.09 + 0.01 * breath, mid[2]], near, 0.10), held = add(add([mid[0], 1.235 + 0.022 * sway, mid[2]], near, 0.47), d, 0.03 * sway), over = [mix(hers.x, his.x, 0.32), who ? 1.80 : 1.81, mix(hers.z, his.z, 0.32)];
  H.take = []; H.take[m] = { to: reachT, dir: add(toward, who ? UP : down, 0.12), across: add(UP, near, 0.7), curl: who ? 0.45 : 0.55, spread: 0.08, elbow: down };
  H.take[1 - m] = who ? { to: at(0.92, -0.02, -0.32), dir: add(add(down, l, -0.35), f, 0.1), across: f, curl: 0.35, spread: 0.08 } : { to: at(1.02 + 0.015 * sway, -0.10, 0.47), dir: add(add(l, down, 0.35), f, -0.25), across: add(f, UP, 0.4), curl: 0.14, spread: 0.15, elbow: add(down, f, -0.4) };
  // close: the arm on our side goes up to his shoulder, his round her back; between them there is light; the other two hands hold each other
  H.close = []; H.close[m] = who ? { to: [hers.x + d[0] * 0.045 + near[0] * 0.125, 1.105, hers.z + d[2] * 0.045 + near[2] * 0.125], dir: add(add(add([0, 0, 0], d, -1), near, -0.9), UP, 0.30), across: add(UP, near, 0.2), curl: 0.42, spread: 0.05, elbow: add(down, near, 0.8) } : { to: [his.x - d[0] * 0.075 + near[0] * 0.10, 1.490, his.z - d[2] * 0.075 + near[2] * 0.10], dir: add(add(d, near, -0.65), down, 0.35), across: add(near, UP, 0.5), curl: 0.6, spread: 0.02, elbow: add(down, near, 0.55) };
  H.close[1 - m] = who ? { to: [hers.x - d[0] * 0.03 - near[0] * 0.11, 1.06, hers.z - d[2] * 0.03 - near[2] * 0.11], dir: add(add(add([0, 0, 0], d, -0.5), near, 1), UP, 0.2), across: UP, curl: 0.2, spread: 0.1, elbow: add(down, near, -0.8) } : { to: [his.x - d[0] * 0.05 - near[0] * 0.12, 1.49, his.z - d[2] * 0.05 - near[2] * 0.12], dir: add(add(d, near, 0.5), UP, 0.05), across: add(near, UP, 0.5), curl: 0.3, spread: 0.1, elbow: add(down, near, -0.55) };
  H.under[m] = { to: over, dir: add(UP, toward, who ? -0.35 : 0.2), across: near, curl: 0.55, spread: 0.06, elbow: add(add([0, 0, 0], near, 0.6), toward, who ? 0.5 : -0.5) };
  // rest: his arm goes across the light between them and lies flat round her back, hers lie over his shoulders
  const flat = (o, x, y, z, up, across, elbow) => ({ to: [o.x + d[0] * x + near[0] * z, y, o.z + d[2] * x + near[2] * z], dir: add([0, up, 0], d, who ? 0.22 : -0.30), across: near.map((v) => v * across), curl: 0.22, spread: 0.04, elbow });
  H.rest = []; H.rest[m] = who ? { to: [hers.x - d[0] * 0.058 + near[0] * 0.07, 1.165, hers.z - d[2] * 0.058 + near[2] * 0.07], dir: add(add([0, -1, 0], d, -0.16), near, -0.25), across: add(near, UP, 0.3), curl: 0.10, spread: 0.06, elbow: add(down, near, 0.35) } : flat(his, -0.075, 1.500, 0.10, -1, -1, add(down, near, 0.45));
  H.rest[1 - m] = who ? flat(hers, 0.010, 1.240, -0.07, 1, -1, add(down, near, -0.6)) : flat(his, -0.02, 1.560, -0.06, 1, 1, add(down, near, -0.6));
  const hands = [0, 1].map((i) => { const s = { to: [0, 0, 0], dir: [0, 0, 0], across: [0, 0, 0], elbow: [0, 0, 0], curl: 0, spread: 0 }, side = i ? -1 : 1, usual = norm(add(add(down, l, side * 0.5), f, -0.5)); for (const n of FIGURES) { const k = w[n]; if (!k) continue; const h = H[n][i]; s.to = add(s.to, h.to, k); s.dir = add(s.dir, norm(h.dir), k); s.across = add(s.across, norm(h.across), k); s.elbow = add(s.elbow, h.elbow ? norm(h.elbow) : usual, k); s.curl += h.curl * k; s.spread += h.spread * k; } if (q.up) { s.to = mixp(s.to, at(1.84 + (who ? 0.10 : 0), 0.10, side * (0.21 + 0.06 * Math.sin(Math.PI * beat + i))), q.up); s.dir = add(s.dir.map((v) => v * (1 - q.up)), UP, q.up); s.elbow = add(s.elbow.map((v) => v * (1 - q.up)), l, side * q.up); s.curl = mix(s.curl, 0.2, q.up); } return s; });
  return { x: me.x, z: me.z, yaw, feet, weight: weight * calm, dip: 0.006 + 0.006 * Math.cos(TAU * beat) - (who ? 0 : 0.034 * ((w.close ?? 0) + (w.under ?? 0)) + 0.02 * (w.rest ?? 0)), hands, lean: o.lean - 0.09 * (q.sky ?? 0), side: o.side + 0.04 * weight * calm, twist: -0.13 * weight * calm + (who ? 0 : 0.0), look: o.look, nod: o.nod + 0.02 * breath - (who ? 0.92 : 0.95) * (q.sky ?? 0), roll: o.roll * (who ? 1 : 1) + 0.03 * weight };
};
// ---- what she took off to dance: two sandals of clear red plastic, with a low heel. Metres; x to the toes, y up, z across.
const sandal = (b, side, put) => {
  const p = (x, y, z) => put([x, y, z * side]), dir = (v) => sub(put([v[0], v[1], v[2] * side]), put([0, 0, 0]));
  const FOOTBED = [[-0.118, 0.040, 0.010, 0], [-0.112, 0.040, 0.024, 0], [-0.092, 0.039, 0.0325, 0], [-0.060, 0.034, 0.0315, 0.001], [-0.020, 0.022, 0.0290, 0.004], [0.020, 0.012, 0.0350, 0.005], [0.055, 0.009, 0.0420, 0.003], [0.085, 0.010, 0.0405, 0], [0.108, 0.013, 0.0300, -0.004], [0.120, 0.016, 0.0130, -0.008]];
  const at = (x) => along(FOOTBED, x);
  b.loft(FOOTBED.map(([x, y, w, off]) => [p(x, y, off), dir([0, 0, 1]), dir([0, 1, 0]), w, 0.0062]), 16, 4);
  b.loft([[0.001, 0.0215, 0.0195, -0.090], [0.012, 0.0225, 0.0205, -0.090], [0.026, 0.0270, 0.0240, -0.088], [0.038, 0.0300, 0.0270, -0.086]].map(([y, w, l, x]) => [p(x, y, 0), dir([0, 0, 1]), dir([1, 0, 0]), w, l]), 14, 3);
  // flat bands of the same plastic: a point, the way its breadth runs, the way it faces
  const band = (pts, across, wide, thick = 0.0019, fine = 4) => { const n = pts.length - 1; b.loft(pts.map((q, i) => { const go = norm(sub(pts[Math.min(n, i + 1)], pts[Math.max(0, i - 1)])), a0 = across(i / n), a = norm(add(a0, go, -dot(a0, go))); return [p(...q), dir(a), dir(cross(go, a)), (Array.isArray(wide) ? mix(...wide, i / n) : wide) / 2, thick]; }), 10, fine); };
  const arch = (x0, x1, h, wide) => { const [, y0, w, off] = at(x0); band(Array.from({ length: 9 }, (_, i) => { const a = Math.PI * (i / 8), s = Math.sin(a); return [mix(x0, x1, s ** 0.8), y0 + 0.001 + h * s ** 0.74, off + Math.cos(a) * (w + 0.0005)]; }), () => [1, 0, 0], wide); };
  arch(0.086, 0.079, 0.035, 0.0170); arch(0.060, 0.055, 0.044, 0.0170); arch(0.033, 0.028, 0.052, 0.0170);
  const top = [[0.090, 0.036], [0.074, 0.0425], [0.058, 0.0480], [0.030, 0.0570], [0.008, 0.0700], [-0.008, 0.0930], [-0.013, 0.1080]];   // the band along the instep, up to the strap
  band(top.map(([x, h]) => [x, at(Math.max(x, 0.03))[1] + h - 0.006, 0.003]), () => [0, 0, 1], [0.0190, 0.0120], 0.0023);
  // round the heel, and the strap over the instep with its buckle
  const heel = (y, out, wide) => band(Array.from({ length: 11 }, (_, i) => { const a = Math.PI * (0.5 + i / 10), c = Math.cos(a), s = Math.sin(a); return [-0.066 + c * (0.050 + out), y + 0.008 * c * c, s * (0.0315 + out * 0.6)]; }), () => [0, 1, 0], wide);
  heel(0.081, 0.001, 0.0200);
  for (const a of [0.62, 1.0, 1.38]) { const c = Math.cos(Math.PI * a), s = Math.sin(Math.PI * a); band([[-0.066 + c * 0.047, 0.038, s * 0.031], [-0.066 + c * 0.052, 0.060, s * 0.0325], [-0.066 + c * 0.050, 0.086, s * 0.0315]], () => [s, 0, -c], [0.0190, 0.0130]); }
  band([[-0.066, 0.083, 0.0315], [-0.044, 0.090, 0.0325], [-0.022, 0.102, 0.0240], [-0.012, 0.108, 0.0040], [-0.016, 0.106, -0.0160], [-0.040, 0.092, -0.0315], [-0.066, 0.083, -0.0315]], () => [0.35, 1, 0], 0.0120, 0.0023);
  b.limb([p(-0.050, 0.099, 0.0345), p(-0.031, 0.107, 0.0315), p(-0.029, 0.092, 0.0345), p(-0.048, 0.083, 0.0370), p(-0.050, 0.099, 0.0345)], [0.0022, 0.0022, 0.0022, 0.0022, 0.0022], 6, 2);
};

export default function ({ THREE, TSL: T, kit }) {
  const song = kit.song, lines = song.lines, end = Math.max(1, song.duration), bpm = song.bpm > 40 ? song.bpm : 90, BEAT = 60 / bpm, STEP = BEAT * (bpm > 118 ? 2 : 1);

  // ---- the hours of this night, all from the song's own times
  const A = (() => {
    const n = lines.length, first = n ? lines[0].start : end * 0.05, chorus = song.sections.find((x) => x.kind === "chorus" && x.start > first + 4);
    const meet = n >= 6 && n < 20 ? lines[5].start : chorus ? chorus.start : n > 3 ? lines[3].start : end * 0.13, touch = n >= 6 && n < 20 ? lines[4].start : Math.max(first + 1, meet - 8);
    // the longest stretch without words after they have met: there the ball turns
    let gap = [meet + (end - meet) * 0.55, end * 0.86], best = 9;
    const stops = [...lines.filter((l) => l.end > meet).map((l) => l.end), ...(n ? [] : [meet + 20])];
    stops.forEach((s) => { const next = lines.find((l) => l.start > s - 0.01), e = next ? next.start : end * 0.86; if (e - s > best) { best = e - s; gap = [s, e]; } });
    // a star falls: once before they have met and once when it all comes again; in other songs in their choruses
    const falls = n === 12 ? [lines[3].start + 0.9, lines[9].start + 0.9] : song.sections.filter((x) => x.kind === "chorus" && x.end < end - 14).slice(0, 2).map((x) => mix(x.start, x.end, 0.4));
    return { rose: Math.min(1.2, first * 0.12), mint: Math.min(first * 0.55, 8), first, touch, meet, ball: gap[0] + 1, hush: gap[1], quiet: end * 0.86, falls, off: [end - 8.6, end - 6.0] };
  })();
  const fallen = (t) => A.falls.reduce((a, s) => (t >= s - 0.2 && t < s + 5 ? t - s : a), -9), skyward = (t) => A.falls.reduce((a, s) => Math.max(a, ramp(t, s + 0.15, s + 0.95) * (1 - ramp(t, s + 3.0, s + 4.6))), 0);
  const partyAt = (t) => ramp(t, A.ball, A.ball + 7) * (1 - ramp(t, A.hush - 1, A.hush + 7));

  // ---- who does what when; `figure` gives the shares of the figures of the dance
  const BLOCK = 16 * STEP, figure = (steps) => { const w = { alone: 1 }; for (const [n, k] of steps) if (k > 0) { for (const x in w) w[x] *= 1 - k; w[n] = (w[n] ?? 0) + k; } return w; };
  const gapOf = (w) => FIGURES.reduce((a, n) => a + (w[n] ?? 0) * ({ alone: 2.9, see: 2.62, offer: 1.74 }[n] ?? GAP[n]), 0);
  const ours = (t) => {
    const T0 = t - A.meet - 6 * STEP, k = Math.max(0, T0 / BLOCK), n = Math.floor(k), f = k - n, last = ramp(t, A.quiet, A.quiet + 12), lively = 1 - ramp(t, A.quiet - 4, A.quiet);
    const kind = T0 < 0 ? 0 : [0, 1, 0, 2][n % 4], turned = (i, x) => (i % 4 === 2 && A.meet + 6 * STEP + (i + 1) * BLOCK < A.quiet ? ramp(x, 0.30, 0.95) : 0); let turn = 0; for (let i = 0; i < n; i++) turn += turned(i, 1); if (T0 > 0) turn += turned(n, f);
    const under = kind === 1 ? ramp(f, 0.02, 0.16) * (1 - ramp(f, 0.80, 0.96)) * lively : 0, out = kind === 2 ? ramp(f, 0.04, 0.26) * (1 - ramp(f, 0.70, 0.94)) * lively : 0, spin = kind === 1 && lively > 0.5 ? ramp(f, 0.12, 0.82) : 0, met = ramp(t, A.meet - 0.6, A.meet + 3.6);
    const w = figure([["see", ramp(t, A.first - 4, A.first + 2)], ["offer", ramp(t, A.touch - 7, A.touch - 0.5)], ["take", ramp(t, A.touch + 3.6, A.touch + 7)], ["close", met], ["under", under], ["take", out], ["rest", last]]);
    return { x: 0.08 * Math.sin(t * 0.11) * met, z: -0.05 + 0.12 * Math.sin(t * 0.17 + 1) * met, psi: Math.PI * turn + 0.16 * Math.sin(t * 0.21) * met * (1 - 0.4 * last), gap: gapOf(w), w, spin, met, last, party: partyAt(t), sky: skyward(t) };
  };

  // ---- the two lamps, low and behind us, and what they see: a picture of all who dance, red as the rose lamp sees them, green as the other does
  const LAMP = { y: 3.0, z: 6.8 }, swing = T.uniform(0), EYES = { s: 0.62, mid: -0.34, v: 0.35 };
  const wings = new THREE.Scene(), flatEye = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
  const cast = (side) => {
    const m = kit.keep(new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true }));
    m.blending = THREE.CustomBlending; m.blendEquation = THREE.MaxEquation; m.blendSrc = m.blendDst = THREE.OneFactor;
    const q = T.positionGeometry, g = T.float(LAMP.z).sub(q.z);
    const lx = swing.mul(side);
    m.positionNode = T.vec3(q.x.sub(lx).div(g).add(lx.div(LAMP.z)).div(EYES.s), q.y.sub(LAMP.y).div(g).sub(EYES.mid).div(EYES.v), 0);
    m.fragmentNode = side < 0 ? T.vec4(1, 0, 0, 1) : T.vec4(0, 1, 0, 1);
    return m;
  }, inks = [cast(-1), cast(1)];
  // the others come one couple after the other, and go again: [where they dance, from which side, their own time, arms up]
  const OTHERS = [[-1.72, 0.16, -1, 5, 0], [1.58, 0.10, 1, 11, 1]].map(([x, z, side, late, up], n) => (t) => {
    const come = ramp(t, A.ball + 5 + n * 9, A.ball + 13 + n * 9) * (1 - ramp(t, A.hush - 14 + n * 3, A.hush - 6 + n * 3)), T0 = t + late * STEP, k = Math.max(0, T0 / BLOCK), i = Math.floor(k), f = k - i, turns = (i + up) % 2, under = turns ? ramp(f, 0.04, 0.18) * (1 - ramp(f, 0.8, 0.95)) : 0, w = figure([["close", 1], ["take", up * 0.9999], ["under", under]]);
    return { x: x + 0.10 * Math.sin(T0 * 0.23), z: z + 0.08 * Math.sin(T0 * 0.31), psi: side * 0.12 + Math.PI * (n % 2) + 0.25 * Math.sin(T0 * 0.2), gap: up ? 1.02 - 0.40 * under : 0.45 + 0.17 * under, w, spin: turns ? ramp(f, 0.12, 0.82) : 0, come };
  });
  const people = [0, 1].map((who) => ({ who, b: new Body(THREE, kit, 3, 10), plan: ours, n: 6 })), guests = OTHERS.flatMap((plan, n) => [0, 1].map((who) => ({ who, b: new Body(THREE, kit, 1, 7), plan, n: 3, mine: [] })));
  const shot = T.pass(wings, flatEye, { samples: 4 }), seenBy = shot.renderTarget.texture; shot.updateBeforeType = "render";   // drawn anew with every picture, whatever drives the frames
  const dance = (t, first = false) => {
    for (const p of [...people, ...guests]) {
      const z = p.plan(t).z; if (p.mine) { const on = first || p.plan(t).come > 0.001; for (const x of p.mine) x.visible = on; if (!on) continue; }
      const past = Array.from({ length: p.n }, (_, k) => joints(p.who, stand(p.who, Math.max(0, t - k * 0.5 / (p.n - 1)), p.plan, STEP)));
      lay(p.b, p.who, past[0], past, { t, whirl: p.who ? 0 : clip((Math.abs(past[0].yaw - past[p.n - 1].yaw) - 0.12) / 1.0), z, flat: 0.35 });
    }
  };
  dance(0, true);
  for (const p of [...people, ...guests]) for (const m of inks) { const x = new THREE.Mesh(p.b.geometry, m); x.frustumCulled = false; wings.add(x); p.mine?.push(x); }

  // ---- the slab, drawn as it is seen from the middle of our way; everything else follows from that
  const F = 680, EL = 0.48, R = 5.0, FOOT = [0, -46], CE = Math.cos(EL), SE = Math.sin(EL);
  const plain = (x, z) => { const d = R - CE * z; return [F * x / d + FOOT[0], -F * SE * z / d + FOOT[1]]; };           // floor (m) → stage, seen from there
  const floorAt = (x, y) => { const b = y - FOOT[1], z = -b * R / (F * SE - b * CE); return [(x - FOOT[0]) * (R - CE * z) / F, z]; };
  const round = (pts, n) => { const out = []; for (let i = 0; i + 1 < pts.length; i++) for (let j = 0; j < n; j++) { const P = (k) => pts[Math.max(0, Math.min(pts.length - 1, k))], [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)], f = j / n; out.push([0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f ** 3))); } out.push(pts[pts.length - 1]); return out; };
  const HUB = floorAt(344, -119), SHOES = floorAt(-330, -84);
  const BRASS = round([[434, 126], [342, 172], [206, 200], [44, 210], [-118, 203], [-258, 176], [-366, 130], [-419, 74], [-404, 20], [-318, -18], [-178, -42], [-20, -56], [124, -68], [214, -82], [280, -98], [322, -112]], 8);
  const RAW = [[-428, 44], [-405, -4], [-422, -70], [-398, -112], [-438, -158], [-352, -186], [-214, -176], [-92, -193], [62, -181], [168, -196], [330, -178], [436, -146], [396, -92], [414, -34], [372, -8], [398, 46], [430, 78], [424, 112]];
  const LINE = (() => { const len = [0]; for (let i = 1; i < BRASS.length; i++) len.push(len[i - 1] + Math.hypot(BRASS[i][0] - BRASS[i - 1][0], BRASS[i][1] - BRASS[i - 1][1])); const all = len[len.length - 1]; return { p: len.map((x) => x / all), at: (p) => { let i = 1; while (i < len.length - 1 && len[i] < p * all) i++; return mixp(BRASS[i - 1], BRASS[i], clip((p * all - len[i - 1]) / (len[i] - len[i - 1]))); } }; })();
  const chart = (() => { // how far every point is from the outline and from the brass, and which part of the song lies there
    const w = 480, h = 270, half = new Uint16Array(w * h * 4), smoothSide = BRASS.filter((q, i) => i < BRASS.length && !(q[1] < 50)).map((q, i, l) => { const a = l[Math.max(0, i - 1)], b = l[Math.min(l.length - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]), k = 3.5 + 3.5 * clip((212 - q[1]) / 90); return [q[0] + (b[1] - a[1]) / d * k, q[1] - (b[0] - a[0]) / d * k]; });
    const poly = [...smoothSide, ...RAW], many = smoothSide.length, seg = (x, y, a, b) => { const vx = b[0] - a[0], vy = b[1] - a[1], f = clip(((x - a[0]) * vx + (y - a[1]) * vy) / (vx * vx + vy * vy)); return [Math.hypot(x - a[0] - vx * f, y - a[1] - vy * f), f]; };
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = (i + 0.5) * 2 - 480, y = (j + 0.5) * 2 - 270; let d = 1e9, odd = false, rough = 1, g = 1e9, p = 0;
      for (let k = 0; k < poly.length; k++) { const a = poly[k], b = poly[(k + 1) % poly.length], e = seg(x, y, a, b)[0]; if (e < d) { d = e; rough = k < many - 1 ? 0 : 1; } if (a[1] > y !== b[1] > y && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) odd = !odd; }
      for (let k = 0; k + 1 < BRASS.length; k++) { const [e, f] = seg(x, y, BRASS[k], BRASS[k + 1]); if (e < g) { g = e; p = mix(LINE.p[k], LINE.p[k + 1], f); } }
      half.set([odd ? -d : d, g, p, rough].map((v) => THREE.DataUtils.toHalfFloat(v)), (j * w + i) * 4);
    }
    const t = kit.keep(new THREE.DataTexture(half, w, h, THREE.RGBAFormat, THREE.HalfFloatType)); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    return t;
  })();

  // ---- the words, let into the stone. Every line of the song (or eight at a time) is drawn once, each row in a strip of its own; the floor's shader lays a strip down in perspective
  const STRIP = { w: 1792, h: 224, em: 150, n: 16 }, asian = lines.map((l) => l.text).join(""), kana = /[ぁ-んァ-ヶ]/.test(asian), SANS = kana ? '"Hiragino Sans", "ThreeTunes Gothic", "PingFang SC", "Noto Sans CJK JP", sans-serif' : '"PingFang SC", "PingFang TC", "Hiragino Sans GB", "Hiragino Sans", "ThreeTunes Gothic", "Noto Sans CJK SC", sans-serif';
  const breakAt = (c) => {
    let best = 0, cost = Infinity;
    for (let i = 2; i < c.length - 1; i++) {
      if (/[、。，．！？!?」』）)ー〜っゃゅょぁぃぅぇぉッャュョァィゥェォ…\s]/.test(c[i]) || /[「『（(]/.test(c[i - 1])) continue;
      const here = Math.abs(i / c.length - 0.5) * 8 + (/\s/.test(c[i - 1]) ? -2 : /[a-z]/i.test(c[i - 1]) && /[a-z]/i.test(c[i]) ? 9 : /[ぁ-ん]/.test(c[i - 1]) && !/[ぁ-ん]/.test(c[i]) ? 0.6 : 2.2);
      if (here < cost) { cost = here; best = i; }
    }
    return best;
  };
  const texts = [...new Set(lines.map((l) => l.text))], half8 = STRIP.n / 2; let page = 0; const laid = new Map();
  const strips = kit.canvas(STRIP.w, STRIP.h * Math.min(STRIP.n, Math.max(1, texts.length * 2)), (g, w, h) => {
    g.fillStyle = "#000"; g.fillRect(0, 0, w, h); laid.clear();
    g.font = `500 ${STRIP.em}px ${SANS}`; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.lineJoin = "round"; g.globalCompositeOperation = "lighter";
    texts.slice(page * half8, (page + 1) * half8).forEach((text, n) => {
      const c = [...text], wide = c.map((x) => g.measureText(x).width / STRIP.em + 0.07), sum = (a, b) => wide.slice(a, b).reduce((p, x) => p + x, 0), cut = sum(0) > 9.7 ? breakAt(c) : 0, parts = cut ? [[0, cut], [cut, c.length]] : [[0, c.length]];
      if (cut) while (parts[0][1] > 1 && /\s/.test(c[parts[0][1] - 1])) parts[0][1]--;
      laid.set(text, parts.map(([a, b], k) => {
        const all = sum(a, b), em = Math.min(STRIP.em, (w - 24) / all), strip = n * 2 + k, ends = []; let x = -all / 2;
        for (let i = a; i < b; i++) {
          g.save(); g.translate(w / 2 + (x + wide[i] / 2) * em, (strip + 0.5) * STRIP.h); g.scale(em / STRIP.em, em / STRIP.em);
          g.strokeStyle = "rgb(0,255,0)"; g.lineWidth = 7; g.strokeText(c[i], 0, STRIP.em * 0.37); g.fillStyle = "rgb(255,0,0)"; g.fillText(c[i], 0, STRIP.em * 0.37); g.restore();
          ends.push([x, x + wide[i], i]); x += wide[i];
        }
        return { ends, all, em, strip };
      }));
    });
  }, 1);
  /** where a line lies: for each row [metres a dot across, metres a dot deep, z, strip], and when the light crosses each letter */
  let shown = null, rows = [];
  const lay2 = (line) => {
    if (!line) return [];
    const at = Math.floor(texts.indexOf(line.text) / half8); if (at !== page) { page = at; strips.redraw(); }
    const parts = laid.get(line.text) ?? [], two = parts.length > 1;
    return parts.map((r, k) => {
      const z = floorAt(0, two ? [-101, -150][k] : -127)[1], d = R - CE * z, size = Math.min(two ? [49, 55][k] : 60, 520 / r.all) * d / F, deep = size * d / (SE * R) * 0.80;
      return { at: [size / r.em, deep / r.em, z, r.strip], marks: r.ends.map(([a, b, i]) => [a * size, b * size, line.chars[i]?.start ?? line.start, line.chars[i]?.end ?? line.end]) };
    });
  };
  // title and artist, small, in brass, near the broken corner
  const NAME = { w: 1024, h: 256, wide: 0.94, deep: 0.43, at: floorAt(-410, -146) };
  const names = kit.canvas(NAME.w, NAME.h, (g, w, h) => {
    g.fillStyle = "#000"; g.fillRect(0, 0, w, h); g.fillStyle = "#fff"; g.textAlign = "left"; g.textBaseline = "alphabetic";
    [[song.title, 104, 116, 400], [song.artist, 74, 222, 400]].forEach(([s, px, y, weight]) => {
      let str = String(s ?? "").trim(); const font = (k) => `${weight} ${k}px ${/[ぁ-んァ-ヶ]/.test(str) ? SANS : '"Avenir Next", ' + SANS}`, wide = () => { let x = 0; for (const c of str) x += g.measureText(c).width + px * 0.08; return x; };
      g.font = font(px); let k = Math.min(1, (w - 150) / Math.max(1, wide())); if (k < 0.62) { k = 0.62; while (str.length > 2 && wide() * k > w - 150) str = str.replace(/…$/, "").slice(0, -1).trimEnd() + "…"; }
      g.font = font(px * k); let x = 8; for (const c of str) { g.fillText(c, x, y); x += g.measureText(c).width + px * 0.08 * k; }
    });
  }, 1);
  const front = (r, t) => { if (!r) return -9; let x = r.marks[0][0] - 0.05; for (const [a, b, s, e] of r.marks) if (t >= s) x = mix(a, b, clip((t - s) / Math.max(0.05, e - s))); return x; };

  const TOE = [-0.98, -1.20], shoes = new Body(THREE, kit, 4, 16);
  [[-0.064, 0.022, 1], [0.062, -0.028, -1]].forEach(([x, z, side], i) => { const d = ahead(TOE[i]), l = left(TOE[i]), k = 1.62; sandal(shoes, side, ([a, b, c]) => [SHOES[0] + x * k + (d[0] * a + l[0] * c) * k, b * k, SHOES[1] + z * k + (d[2] * a + l[2] * c) * k]); });
  shoes.end(SHOES[1], 1); shoes.geometry.computeVertexNormals();
  for (const m of inks) { const x = new THREE.Mesh(shoes.geometry, m); x.frustumCulled = false; wings.add(x); }

  // ---- everything one sees
  const ground = kit.layer();
  const spark = kit.keep(new THREE.MeshBasicNodeMaterial({ transparent: true })); spark.fragmentNode = shot.getTextureNode().mul(0); { const x = new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(2, 2)), spark); x.position.set(0, -260, 0); x.frustumCulled = false; x.renderOrder = -1; ground.add(x); }
  const v3 = (a) => `vec3f(${a.map((x) => x.toFixed(4)).join(", ")})`;
  const floor = kit.shade(ground, `
    const F0 = ${F}.0; const R0 = ${R.toFixed(2)}; const C0 = ${CE.toFixed(4)}; const LY = ${LAMP.y}; const LZ = ${LAMP.z}; const NAMEAT = vec2f(${NAME.at.map((x) => x.toFixed(4)).join(", ")}); const SHOES = vec2f(${SHOES.map((x) => x.toFixed(4)).join(", ")});
    const ROSE = vec3f(1.0, 0.255, 0.365); const MINT = vec3f(0.255, 0.87, 0.55);
    fn design(q: vec2f) -> vec2f { return vec2f(${F}.0 * q.x, ${(-F * SE).toFixed(3)} * q.y) / max(${R.toFixed(2)} - ${CE.toFixed(4)} * q.y, 0.2) + vec2f(${FOOT[0]}.0, ${FOOT[1]}.0); }
    fn plate(q: vec2f) -> vec4f { return tex.chart((design(q) + vec2f(480.0, 270.0)) / vec2f(960.0, 540.0)); }
    /** a point of the floor as a lamp sees it */
    fn lampAt(q: vec2f, side: f32) -> vec2f { let g = max(LZ - q.y, 0.05); return vec2f((q.x - side * u.swing) / g + side * u.swing / LZ, -LY / g); }
    fn mask(e: vec2f) -> vec2f { return tex.wings(vec2f(e.x / ${EYES.s}, (${EYES.mid} - e.y) / ${EYES.v}) * 0.5 + 0.5).rg; }
    /** what the people hide from a lamp: sharp at their feet, softer the longer the shadow */
    fn blocked(e: vec2f, side: f32) -> f32 {
      let r = 0.0010 + 0.0034 * smoothstep(-0.50, -0.20, e.y); var s = vec2f(0.0);
      for (var i = 0; i < 7; i++) { let k = f32(i); let a = k * 2.39996; s += mask(e + vec2f(cos(a), sin(a)) * r * sqrt((k + 0.3) / 7.0)); }
      return smoothstep(0.12, 0.88, select(s.y, s.x, side < 0.0) / 7.0);
    }
    /** a pool of light: a hard-edged ellipse lying on the floor, and behind it, away from us, the weaker rest of the beam. x: both, y: the pool alone, soft, for its reflection */
    fn pool(e: vec2f, c: vec4f, fw: vec2f) -> vec2f {
      let q = (e - c.xy) / c.zw; let d = length(q); let g = LY / max(-e.y, 0.05); let f = max(fw.x / g / c.z, fw.y * LY / (g * g) / c.w) * 0.8 + 0.004;
      let core = smoothstep(1.0 + f, 1.0 - f, d) * (0.86 + 0.14 * smoothstep(1.0, 0.2, d) + 0.10 * smoothstep(0.93, 0.975, d));
      let h = vec2f(q.x / 1.08, (q.y - 1.0) / 2.2); let beam = smoothstep(1.02, 0.70, length(h)) * u.beam * smoothstep(-0.9, 0.5, q.y);
      return vec2f(max(core, beam), smoothstep(1.35, 0.35, d));
    }
    /** the ball's lights: where its little mirrors throw them; colour and how much of this point is lit */
    fn sparks(q: vec2f, fw: vec2f) -> vec4f {
      let b = q - vec2f(0.0, -1.6); let r = length(b); let el = atan2(4.4, r) / 0.062; let row = floor(el);
      let n = floor(cos((row + 0.5) * 0.062) * 101.0); let az = (atan2(b.x, -b.y) / TAU + 0.5 + u.spin) * n; let id = vec2f(floor(az) - n * floor(floor(az) / n), row); let h = hash22(id + 3.0);
      let c = vec2f(fract(az), fract(el)) - 0.5 - (h - 0.5) * 0.10; let w = vec2f(fw.x / max(r, 0.3) / TAU * n, 4.4 / (r * r + 19.4) * fw.y / 0.062) + 0.004;
      let g = abs(c) - vec2f(0.5) * u.size + 0.09 * u.size * 2.0; let d = length(max(g, vec2f(0.0))) + min(max(g.x, g.y), 0.0) - 0.18 * u.size;
      let on = clamp(0.5 - d / max(w.x, w.y), 0.0, 1.0) * step(hash21(id + 9.0), u.many);
      let tone = select(select(vec3f(1.0, 0.90, 0.74), MINT * 1.12, h.x < 0.62), vec3f(1.0, 0.27, 0.38), h.x < 0.31);
      return vec4f(tone, on * (0.75 + 0.25 * sin(u.now * (0.6 + h.y) + h.x * 30.0) * u.still));
    }
    fn chips(q: vec2f, cell: f32, many: f32, fw: f32) -> vec4f {   // marble: brightness, a number for its kind, cover
      let v = voronoi(q / cell + 0.22 * noise(q / cell * 1.7)); let gap = 0.05 + 0.26 * fract(v.z * 13.7);
      return vec4f(fract(v.z * 7.31), fract(v.z * 31.7), smoothstep(gap, gap + 0.05 + fw / cell * 0.9, v.y - v.x) * step(fract(v.z * 3.17), many), v.x);
    }
    fn marble(k: f32, b: f32, vein: f32) -> vec3f {
      var c = vec3f(0.50, 0.46, 0.37); c = select(c, vec3f(0.130, 0.155, 0.140), k > 0.24); c = select(c, vec3f(0.030, 0.052, 0.044), k > 0.52); c = select(c, vec3f(0.060, 0.170, 0.125), k > 0.78); c = select(c, vec3f(0.30, 0.185, 0.075), k > 0.93); c = select(c, vec3f(0.34, 0.045, 0.035), k > 0.982);
      return c * (0.55 + 0.75 * b) * (0.80 + 0.40 * vein);
    }
    fn stone(q: vec2f, fw: f32) -> vec4f {
      let g = noise(q * 210.0); let cloud = noise(q * 1.3 + 4.0);
      var c = vec3f(0.0085, 0.0165, 0.0135) * (0.75 + 0.5 * cloud) * (0.85 + 0.3 * g);
      let s = chips(q + 7.0, 0.030, 0.30, fw); let m = chips(q + 3.0, 0.074, 0.40, fw); let l = chips(q, 0.172, 0.46, fw); let vein = noise(q * vec2f(23.0, 61.0) + 40.0 * floor(l.y * 9.0));
      let mean = vec3f(0.082, 0.090, 0.074); let f1 = smoothstep(0.008, 0.020, fw); let f2 = smoothstep(0.020, 0.050, fw); let f3 = smoothstep(0.050, 0.12, fw);
      c = mix(c, mix(marble(s.y, s.x, g), mean, f1), mix(s.z, 0.16, f1) * 0.85);
      c = mix(c, mix(marble(m.y, m.x, vein), mean, f2), mix(m.z, 0.22, f2));
      c = mix(c, mix(marble(l.y, l.x, vein), mean, f3), mix(l.z, 0.26, f3));
      return vec4f(c, 0.75 + 0.5 * noise(q * vec2f(2.3, 1.1)));
    }
    fn bite(q: vec2f) -> f32 { return (noise(q * 2.3) - 0.5) * 0.09 + (voronoi(q * 6.0).z - 0.5) * 0.030 + (noise(q * 24.0) - 0.5) * 0.012; }
    /** gravel through and through, so that a break shows it from every side */
    fn gravel(p: vec3f) -> vec3f {
      let i = floor(p); let f = p - i; var a = 9.0; var b = 9.0; var id = 0.0;
      for (var x = -1; x <= 1; x++) { for (var y = -1; y <= 1; y++) { for (var z = -1; z <= 1; z++) {
        let g = vec3f(f32(x), f32(y), f32(z)); let k = i + g; let h = hash22(k.xy + k.z * 37.0); let d = length(g + vec3f(h, fract(h.x * 57.0 + h.y * 13.0)) - f);
        if (d < a) { b = a; a = d; id = fract(h.x * 91.0 + h.y * 7.0); } else if (d < b) { b = d; } } } }
      return vec3f(a, b, id);
    }
    /** how far inside the slab a point is, d metres under the floor: its layers did not break along one line */
    fn body(k: vec2f, d: f32) -> f32 {
      let e = plate(k); let m = (R0 - C0 * k.y) / F0; let ledge = 0.012 * smoothstep(0.032, 0.036, d) - 0.045 * smoothstep(0.078, 0.084, d) + 0.085 * smoothstep(0.14, 0.28, d) + 0.045 * (noise(vec2f(k.x * 7.0 + k.y * 4.0, d * 17.0)) - 0.5) * smoothstep(0.08, 0.10, d);
      return e.x * m + bite(k) * e.w + ledge * e.w;
    }
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let ray = u.right * (p.x - ${FOOT[0]}.0) / ${F}.0 + u.up * (p.y - (${FOOT[1]}.0)) / ${F}.0 + u.ahead; let far = u.eye.y / max(-ray.y, 0.002); let q = u.eye.xz + ray.xz * far;
      let fx = far / ${F}.0; let fz = fx / max(-ray.y / length(ray), 0.05); let fw = max(fx, 0.55 * fz);
      let t = plate(q); let perM = 1.0 / fx;
      // ---- the edge: raw, broken in shells on one side, true along the brass on the other
      let edge = t.x + bite(q) * perM * t.w;
      let top = inside(edge);

      if (t.x > 56.0) { return vec4f(0.0); }
      let sp = sparks(q, vec2f(fx, fz));
      // the light
      let er = lampAt(q, -1.0); let eg = lampAt(q, 1.0); let f2 = vec2f(fx, fz);
      let pr = pool(er, u.rose, f2).x * u.on.x; let pg = pool(eg, u.mint, f2).x * u.on.y;
      var L = vec3f(0.0); if (pr > 0.001) { L += ROSE * pr * (1.0 - blocked(er, -1.0)); } if (pg > 0.001) { L += MINT * pg * (1.0 - blocked(eg, 1.0)); }
      let ds = q - SHOES; let bare = smoothstep(0.62, 0.18, length(ds * vec2f(1.0, 0.8)));
      if (bare > 0.0) { L += vec3f(0.62, 0.030, 0.035) * bare * (pr * blocked(er, -1.0) + 0.45 * pg * blocked(eg, 1.0)); }
      let st0 = stone(q, fw); let zone = u.calm * smoothstep(0.42, 0.62, q.y) * smoothstep(2.1, 1.6, abs(q.x)); let nm = (q - NAMEAT) / vec2f(${NAME.wide.toFixed(3)}, ${NAME.deep.toFixed(3)}); let quiet = max(zone, 0.9 * smoothstep(0.0, 0.12, nm.x + 0.06) * smoothstep(1.06, 0.94, nm.x) * smoothstep(0.62, 0.42, abs(nm.y)) * u.named); let st = vec4f(mix(st0.rgb, vec3f(0.026, 0.036, 0.030), 0.66 * quiet), st0.w);
      let hid = clamp((pr + pg) * 1.2, 0.0, 1.0) * (1.0 - clamp(max(max(L.r, L.g), L.b) * 1.5, 0.0, 1.0));
      let lamps = L * 1.02 + sp.rgb * sp.a * u.glow * (1.0 - 0.88 * hid) * (1.0 - quiet);
      var c = st.rgb * (vec3f(0.185, 0.225, 0.210) + lamps * 1.55) + lamps * 0.42;
      // polish: the lit floor behind mirrors in the floor before it, drawn out towards us; worn paths are duller
      let worn = 0.55 + 0.75 * smoothstep(0.30, 0.75, noise(q * vec2f(1.1, 0.7) + 3.0)); let ripple = (noise(q * vec2f(5.0, 2.0)) - 0.5) * 0.10; var gl = vec3f(0.0); var sheen = vec3f(0.0);
      for (var i = 1; i < 5; i++) { let k = f32(i); let b = q + vec2f(ripple * k, -0.42 * k); gl += (ROSE * pool(lampAt(b, -1.0), u.rose, f2).y * u.on.x + MINT * pool(lampAt(b, 1.0), u.mint, f2).y * u.on.y) * (0.40 - 0.07 * k); }
      sheen += gl * 0.105 * worn * (1.0 - clamp(pr + pg, 0.0, 1.0));
      let s1 = sparks(q + vec2f(ripple * 0.4, -0.16), vec2f(fx, fz) + 0.06); sheen += s1.rgb * s1.a * u.glow * 0.10 * worn;
      // the hall's high windows, far behind, in the polish: they slide over the floor as the eye moves
      let up = q + ray.xz / max(-ray.y, 0.002) * 3.4; let pane = abs(fract(up.x / 5.6 + 0.30) - 0.5); let win = smoothstep(0.34, 0.16, pane) * (1.0 - 0.8 * clamp(pr + pg, 0.0, 1.0)) * smoothstep(-22.0, -13.0, up.y) * smoothstep(-6.5, -9.5, up.y);
      let fres = 0.25 + 1.4 * pow(clamp(1.0 + ray.y / length(ray), 0.0, 1.0), 3.0); sheen += vec3f(0.044, 0.070, 0.063) * win * worn * fres * (0.86 + 0.28 * noise(q * 40.0));
      // hairline cracks
      let cr = voronoi(q * 0.42 + 0.35 * noise(q * 2.3) + 0.06 * noise(q * 11.0)); let hair = smoothstep(0.004 + fw * 0.45, 0.0015, (cr.y - cr.x) / 0.84 * 0.5) * smoothstep(0.62, 0.70, noise(q * 0.55 + 11.0)); c = c * (1.0 - 0.70 * hair * smoothstep(0.030, 0.012, fw));

      // ---- brass, let in flush: the great curve, the round it ends in, the names. One metal, old: dull and brown, bright where the song has polished it
      let hub = q - vec2f(${HUB.map((x) => x.toFixed(4)).join(", ")}); let hr = length(hub); let plate0 = hr - 0.205;
      let half0 = max(0.0245, fx * 1.5); let line = t.y * fx - half0; let d1 = min(line, plate0); let onLine = step(line, plate0) * step(0.0, plate0);
      let br = clamp(0.5 - d1 / (fx * 1.1), 0.0, 1.0); let slit = clamp(0.5 - (d1 - max(0.010, fx * 0.9)) / (fx * 1.2), 0.0, 1.0);
      let scratch = noise(q * vec2f(260.0, 40.0)); let shineB = 0.72 + 0.56 * noise(q * vec2f(3.0, 1.3) + ray.xz * 9.0); let age = noise(q * vec2f(9.0, 6.0) + 20.0); let speck = smoothstep(0.62, 0.78, noise(q * 46.0));
      let sung = smoothstep(u.progress + 0.002, u.progress - 0.002, t.z) * onLine; let rubbed = max(sung, (0.16 + 0.16 * u.hot) * (1.0 - onLine) * smoothstep(0.21, 0.05, hr + 0.08 * (age - 0.5)));
      let old = mix(vec3f(0.190, 0.128, 0.050), vec3f(0.095, 0.078, 0.042), clamp(0.75 * age + 0.5 * speck - 0.1, 0.0, 1.0) * (1.0 - 0.7 * onLine));
      var metal = mix(old, vec3f(1.05, 0.70, 0.27), rubbed) * (0.76 + 0.42 * scratch) * shineB * (1.0 + 0.55 * u.hot * (1.0 - onLine));
      // on the round: one engraved line, and the sign, nearly upright to the eye, cut out of it down to the dark stone
      let hs = vec2f(hub.x + ${(0.8 * HUB[0] * CE / (R - CE * HUB[1])).toFixed(3)} * hub.y, hub.y * -${(1 / 1.75).toFixed(3)}) / 0.078; let tri = max(-hs.x - 0.60, abs(hs.y) * 0.86 + hs.x * 0.5 - 0.50); let bars = max(abs(abs(hs.x) - 0.42) - 0.19, abs(hs.y) - 0.80); let sig = mix(tri, bars, u.going) * 0.078;
      metal *= 1.0 - 0.55 * clamp(0.5 - (abs(hr - 0.176) - 0.0030) / (fx * 1.2), 0.0, 1.0) * (1.0 - onLine);
      let cutout = clamp(0.5 - sig / (fx * 1.2), 0.0, 1.0) * step(hr, 0.19); let lipS = clamp(0.5 - (sig - 0.006) / (fx * 1.2), 0.0, 1.0) * step(hr, 0.19) - cutout;
      c *= 1.0 - 0.62 * smoothstep(0.30, 0.05, length(ds * vec2f(1.0, 0.9))) * (1.0 - 0.5 * clamp(pr + pg, 0.0, 1.0));
      c = mix(c, c * 0.16, slit * (1.0 - br));
      let lustre = metal * (0.80 + lamps * 1.05) + vec3f(1.0, 0.86, 0.60) * (0.05 + 0.34 * sung) * smoothstep(0.45, 0.0, abs(d1 + half0 * 0.55) / half0) * onLine;
      c = mix(c, mix(lustre * (1.0 - 0.45 * lipS), vec3f(0.008, 0.015, 0.012) + lamps * 0.05, cutout), br);
      let ne = tex.names(vec2f(nm.x, 0.5 - nm.y), clamp(log2(mix(fx * ${(NAME.w / NAME.wide).toFixed(1)}, fz * ${(NAME.h / NAME.deep).toFixed(1)}, 0.4)) - 0.55, 0.0, 4.0)).r * step(0.0, nm.x) * step(nm.x, 1.0) * step(abs(nm.y), 0.5);
      let letters = smoothstep(0.30, 0.74, ne); c = mix(c, c * 0.25, smoothstep(0.05, 0.40, ne) * (1.0 - letters)); c = mix(c, vec3f(0.68, 0.465, 0.195) * (0.8 + 0.4 * scratch) * shineB * (0.85 + lamps * 0.9), letters);

      // ---- words: pale stone set into the dark one, with a hair of old brass in the joint
      let r2 = select(u.rowB, u.rowA, q.y < u.split); let wx = q.x / r2.x; let wy = (q.y - r2.z) / r2.y; let inS = step(abs(wx), ${STRIP.w / 2}.0) * step(abs(wy), ${STRIP.h / 2 - 2}.0) * step(0.0, r2.w);
      let ink = tex.words(vec2f(0.5 + wx / ${STRIP.w}.0, 1.0 - ((r2.w + 0.5) * ${STRIP.h}.0 + wy) / ${strips.image.height}.0), clamp(log2(mix(fx / r2.x, fz / r2.y, 0.35)) - 0.25, 0.0, 3.0)).rg * inS * smoothstep(0.0, 0.25, u.wipe - q.x); let fill = smoothstep(0.34, 0.66, ink.r); let rim = smoothstep(0.30, 0.66, max(ink.g, ink.r)) - fill;
      let row = select(u.sung.y, u.sung.x, q.y < u.split); let done = smoothstep(row + 0.012, row - 0.012, q.x);
      let cloud2 = noise(q * vec2f(5.0, 9.0)); let grain2 = 0.93 + 0.14 * noise(q * 120.0) - 0.16 * smoothstep(0.42, 0.50, cloud2) * smoothstep(0.58, 0.50, cloud2);
      c = mix(c, vec3f(0.185, 0.125, 0.050) * (0.55 + 0.75 * done) * (0.7 + 0.6 * scratch), rim * 0.85); c = mix(c, mix(vec3f(0.170, 0.190, 0.178), vec3f(0.98, 0.915, 0.80), done) * grain2 * (0.94 + lamps * 0.25), fill);
      // the polish lies over all of it; metal gives it back warm
      c += sheen * mix(vec3f(1.0), vec3f(2.6, 1.9, 0.95), max(br * (1.0 - cutout), letters));
      // a star falls: its mirror image runs over the floor, a hair of light, and the stones it passes light up
      let sv = q - u.star.xy; let sa = -dot(sv, u.star.zw); let sb = abs(sv.x * u.star.w - sv.y * u.star.z); let tail = clamp(1.0 - sa / max(u.trail.x, 0.01), 0.0, 1.0); let sw = max(0.0105 * tail, 0.55 * mix(fx, fz, abs(u.star.z)));
      let streak = clamp(0.5 - (sb - sw) / (2.0 * mix(fx, fz, abs(u.star.z))), 0.0, 1.0) * smoothstep(-0.012, 0.004, sa) * step(sa, u.trail.x) * tail * tail; let near2 = u.trail.y * exp(-max(sb * sb * 60.0 + max(-sa, 0.0) * 9.0, 0.0)) * tail * tail * tail * step(-0.6, sa) * step(sa, u.trail.x);
      c += (vec3f(1.0, 0.95, 0.84) * 2.4 * streak + st.rgb * vec3f(1.0, 0.93, 0.80) * 2.2 * near2 / 1.0) * vec3f(max(u.trail.y, 0.0));
      let lip = smoothstep(-2.6, -1.2, edge) * top; c = c + vec3f(0.050, 0.062, 0.056) * lip * t.w;

      // ---- the broken side: polished stone, mortar, concrete, iron. The ray goes on under the floor until it meets them.
      var wall = 0.0; var deep = 0.0; var hit = q; var facing = vec2f(0.0, 1.0); var ledgeTop = 0.0;
      if (edge > -1.5 && t.x < 54.0) {
        let slope = ray.xz / max(-ray.y, 0.002); var last = 1.0;
        for (var i = 0; i < 30; i++) {
          let d = (f32(i) + 0.5) * 0.0098; let k = q + slope * d; let e = body(k, d); let under = 0.215 + 0.050 * noise(k * 1.9) + 0.020 * noise(k * 13.0);
          if (e < 0.0 && d < under) { wall = 1.0; deep = d - 0.0098 * clamp(e / min(e - last, -0.0001), 0.0, 1.0); hit = q + slope * deep; ledgeTop = step(0.03, last) ; break; }
          last = e;
        }
        if (wall > 0.5) { let e0 = body(hit, deep); let gg = vec2f(body(hit + vec2f(0.012, 0.0), deep) - e0, body(hit + vec2f(0.0, 0.012), deep) - e0); facing = gg / max(length(gg), 0.00001); }
      }
      var side = vec3f(0.0);
      if (wall > 0.5) {
        let k3 = vec3f(hit.x, deep, hit.y); let w1 = gravel(k3 * 14.0); let w2 = gravel(k3 * 55.0 + 3.0); let g3 = noise(vec2f(hit.x + hit.y * 1.7, deep + hit.y) * 170.0);
        let skin = mix(vec3f(0.016, 0.028, 0.023), marble(fract(w2.z * 5.0), 0.7, g3), smoothstep(0.06, 0.14, w2.y - w2.x) * step(0.62, w2.z) * 0.5);
        let mortar = mix(vec3f(0.36, 0.33, 0.265), vec3f(0.50, 0.465, 0.385), step(0.5, w2.z)) * (0.72 + 0.5 * g3);
        let pebble = mix(vec3f(0.20, 0.20, 0.185), mix(vec3f(0.33, 0.30, 0.25), vec3f(0.10, 0.115, 0.11), fract(w1.z * 7.0)), fract(w1.z * 3.0));
        let concrete = mix(vec3f(0.080, 0.082, 0.076) * (0.7 + 0.6 * g3), pebble * (1.25 - 1.0 * w1.x), smoothstep(0.05, 0.13, w1.y - w1.x) * step(0.30, w1.z));
        side = mix(skin, mortar, smoothstep(0.031, 0.035, deep)); side = mix(side, concrete, smoothstep(0.077, 0.082, deep));
        let iron = length(vec2f((fract(hit.x * 1.3 + 0.2) - 0.5) / 1.3, deep - 0.135)); side = mix(side, vec3f(0.20, 0.062, 0.026) * (0.6 + 0.8 * g3), smoothstep(0.0150, 0.0125, iron));
        let lit = clamp(dot(facing, normalize(vec2f(-0.55, 0.85))), 0.0, 1.0); side = side * (0.34 + 0.86 * lit) * (1.10 - 2.4 * deep) ;
      }
      let sideOn = wall * (1.0 - top);

      // ---- on the desk: its shadow, and the ball's lights, which do not stop at the edge
      let under = plate(q + vec2f(0.0, 0.0)); let fall = 0.42 * smoothstep(34.0, -6.0, t.x) * (1.0 - top) * (1.0 - sideOn) * step(p.y, 205.0);
      let desk = 0.0;
      var rgb = mix(vec3f(0.0), side, sideOn); rgb = mix(rgb, c, top); let solid = max(top, sideOn);
      let a0 = max(solid, fall * 0.0); let free = (1.0 - solid) * desk; let a = solid + free;
      rgb = (rgb * solid + pow(sp.rgb, vec3f(0.85)) * 0.95 * free) / max(a, 0.0001);
      rgb = vec3f(1.0) - exp(-rgb * 1.18); rgb = rgb / (1.0 - exp(-1.18 * 1.18));
      return vec4f(pow(clamp(rgb, vec3f(0.0), vec3f(1.0)), vec3f(0.4545)), a);
    }`, { uniforms: { eye: [0, 1, 1], right: [1, 0, 0], up: [0, 1, 0], ahead: [0, 0, -1], beam: 0.4, calm: 0, rose: [0, 0, 1, 1], mint: [0, 0, 1, 1], on: [0, 0], swing: 0, hot: 0, going: 1, spin: 0, size: 0.4, many: 0, still: 1, glow: 1, wipe: 9, sung: [-9, -9], split: floorAt(0, -126)[1], rowA: [1, 1, 0, -1], rowB: [1, 1, 0, -1], star: [0, 0, 0, 1], trail: [0.01, 0], named: song.title || song.artist ? 1 : 0, shoe: 0 }, textures: { chart, wings: seenBy, words: strips, names } });

  // ---- the sandals, in clear red plastic: light goes into it, gathers at its edges and shines out of the side turned away
  const near3 = kit.layer({ fov: 2 * Math.atan(270 / F) * 180 / Math.PI, at: [0, 1, 5], look: [0, 0, 0], near: 0.5, far: 20 }), jelly = kit.keep(new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide })), lightA = T.uniform(new THREE.Vector3()), lightB = T.uniform(new THREE.Vector3()), glint = T.uniform(1);
  near3.camera.setViewOffset(960, 540, FOOT[0], FOOT[1], 960, 540);
  {
    const P0 = T.positionGeometry, V = T.normalize(T.cameraPosition.sub(P0)), N0 = T.normalize(T.normalGeometry), N = N0.mul(T.sign(N0.dot(V))), toA = T.normalize(T.vec3(swing.negate(), LAMP.y, LAMP.z).sub(P0)), toB = T.normalize(T.vec3(swing, LAMP.y, LAMP.z).sub(P0)), hall = T.normalize(T.vec3(-0.80, 0.50, 0.10));
    const rim = T.float(1).sub(T.abs(N.dot(V))), shine = (L, k) => T.pow(T.max(N.dot(T.normalize(L.add(V))), 0), k), lit = (L) => T.max(N.dot(L), 0).mul(0.62).add(0.20).add(rim.mul(rim).mul(0.45)), low = T.smoothstep(0.012, 0.115, P0.y).mul(0.72).add(0.28);
    const red = T.vec3(0.80, 0.030, 0.036), deep = T.vec3(0.26, 0.006, 0.012);
    const body = red.mul(lightA.mul(lit(toA)).add(lightB.mul(lit(toB))).mul(0.98)).add(deep.mul(N.dot(hall).mul(0.4).add(0.55)).add(red.mul(rim.mul(rim)).mul(0.10)).mul(glint)).mul(low);
    const c = body.add(lightA.mul(shine(toA, 60)).mul(0.85)).add(lightB.mul(shine(toB, 60)).mul(0.85)).add(T.vec3(0.40, 0.52, 0.48).mul(shine(hall, 60)).mul(glint.mul(0.6)));
    const e = T.vec3(1).sub(T.exp(c.mul(-1.18))).div(1 - Math.exp(-1.18 * 1.18)); jelly.fragmentNode = T.vec4(e, 1);
  }
  { const x = new THREE.Mesh(shoes.geometry, jelly); x.frustumCulled = false; near3.add(x); }
  /** how much light of a lamp's pool lies on a spot of the floor, as the shader has it */
  const litAt = ([x, z], c, side, beam) => { const g = LAMP.z - z, lx = side * swing.value, qx = ((x - lx) / g + lx / LAMP.z - c[0]) / c[2], qy = (-LAMP.y / g - c[1]) / c[3], d = Math.hypot(qx, qy), h = Math.hypot(qx / 1.08, (qy - 1) / 2.2); return Math.max(1 - ramp(d, 0.86, 1.12), (1 - ramp(h, 0.7, 1.02)) * beam * ramp(qy, -0.9, 0.5)); };
  kit.post({ shadow: 0.4 });
  const lampPlace = (x, z, side) => { const g = LAMP.z - z, lx = side * swing.value; return [(x - lx) / g + lx / LAMP.z, -0.362 * LAMP.z / g]; };
  let sway = [0, 0], calm = 0, hot = 0; const WAY = Array.from({ length: 41 }, (_, i) => floorAt(...LINE.at(i / 40))), FALL = [[92, 200], [-30, -86]];
  return {
    frame(m) {
      const t = m.t, q = ours(t), party = q.party; alive = m.now;
      dance(t);
      // the eye goes round the floor in a slow arc, lower while there are words, higher when the ball turns
      sway = sway.map((v, i) => kit.follow(v, m.pointer.inside ? [m.pointer.x / 480, m.pointer.y / 270][i] : 0, 0.4, m.dt));
      const az = 0.05 * Math.sin(t * 0.045) + sway[0] * 0.05, el = EL + 0.05 * party - 0.012 * (1 - party) * Math.sin(t * 0.03) + sway[1] * 0.02, ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(el), se = Math.sin(el);
      const eye = [R * sa * ce, R * se, R * ca * ce], look = [-sa * ce, -se, -ca * ce], right = [ca, 0, -sa], up = [-sa * se, ce, -ca * se];
      const seen = ([x, y, z]) => { const v = [x - eye[0], y - eye[1], z - eye[2]], d = dot(v, look); return [F * dot(v, right) / d + FOOT[0], F * dot(v, up) / d + FOOT[1]]; };
      const her = place(0, q), him = place(1, q), w = q.w, near = 1 - (w.alone ?? 0), wide = [mix(mix(0.176, 0.192, near), 0.300, party), mix(0.118, 0.142, party)];
      swing.value = mix(mix(-0.50, 0.30, ramp(t, A.touch - 7, A.touch)), 0.52 + 0.34 * Math.sin((t - A.meet) * 0.12 - 0.6), q.met) * (1 - q.last) + 0.36 * q.last;
      const lampOn = (x, z, side) => { const g = LAMP.z - z, lx = side * swing.value; return [(x - lx) / g + lx / LAMP.z, -LAMP.y / (LAMP.z - mix(0.52, 1.05, party)) + wide[1]]; };
      const roseSize = [...wide], a = lampOn(her.x - 1.10 * party - 0.05 * (1 - q.met), her.z, -1), b = lampOn(him.x + 1.10 * party + 0.05 * (1 - q.met), him.z, 1);
// the end: first his lamp goes out. Hers leaves them, draws in and finds the sandals; it goes out too, and they keep the light a moment longer
      const dim = (1 - 0.36 * ramp(fallen(t), 0, 0.3) * (1 - ramp(fallen(t), 1.6, 3.4))) * (0.70 + 0.30 * m.play), search = ramp(t, A.off[1], A.off[1] + 2.0), out = 1 - ramp(t, end - 1.7, end - 1.5), keep = 1 - ramp(t, end - 1.1, end - 0.25);
      const on = [ramp(t, A.rose, A.rose + 0.25) * out * dim, ramp(t, A.mint, A.mint + 0.25) * (1 - ramp(t, A.off[0], A.off[0] + 0.22)) * dim], beam = mix(0.58, 0.66, party) * (1 - ramp(search, 0, 0.5));
      if (search > 0) { const g = LAMP.z - SHOES[1], lx = -swing.value, to = [(SHOES[0] - 0.02 - lx) / g + lx / LAMP.z, -LAMP.y / g + 0.004, 0.066, 0.040]; [a[0], a[1], roseSize[0], roseSize[1]] = mixp([...a, ...wide], to, search); }
      { const x = litAt(SHOES, [...a, ...roseSize], -1, beam) * on[0], y = litAt(SHOES, [...b, ...wide], 1, beam) * on[1], k = t > end - 1.72 ? Math.max(x, 0.95 * keep) : x; lightA.value.set(1.0 * k, 0.255 * k, 0.365 * k); lightB.value.set(0.255 * y, 0.87 * y, 0.55 * y); }
      near3.camera.position.set(...eye); near3.camera.lookAt(0, 0, 0);
      const l = m.line && m.t < Math.max(m.line.end + 1.6, 0) ? m.line : null, next = lines.find((x) => t > x.start - 0.45 && t < x.start), now = next ?? l;
      if (now !== shown) { shown = now; rows = lay2(now); }
      // the star's way over the floor: from far off to near us
      const f = fallen(t), way = clip(f / 1.25), go = way * (0.55 + 0.45 * way), S0 = floorAt(...FALL[0]), S1 = floorAt(...FALL[1]), sd = Math.hypot(S1[0] - S0[0], S1[1] - S0[1]);
      floor.set({
        eye, right, up, ahead: look, rose: [...a, ...roseSize], mint: [...b, ...wide], on, swing: swing.value, beam, calm: (calm = kit.follow(calm, shown ? 1 : 0, 0.35, m.dt)), going: m.playing ? 1 : 0, hot: (hot = kit.follow(hot, m.hover === "play" ? 1 : 0, 0.08, m.dt)),
        spin: 0.012 * Math.max(0, Math.min(t, A.hush + 6) - A.ball) * 0.6, size: mix(0.15, 0.36, party), many: mix(0.15, 0.36, party), still: 1 - party, glow: mix(1.6, 1.5, party),
        wipe: shown ? -2.6 + 5.6 * clip((t - shown.start + 0.45) / 0.35) : -9, sung: [front(rows[0], t), rows.length > 1 ? front(rows[1], t) : front(rows[0], t)], rowA: rows[0]?.at ?? [1, 1, 0, -1], rowB: rows[1]?.at ?? (rows[0]?.at ?? [1, 1, 0, -1]),
        star: [mix(S0[0], S1[0], go), mix(S0[1], S1[1], go), (S1[0] - S0[0]) / sd, (S1[1] - S0[1]) / sd], trail: f > -0.2 ? [0.05 + sd * 0.62 * Math.min(1, go * 2.2) * (1 - ramp(f, 1.15, 1.75)), ramp(f, 0, 0.12) * (1 - ramp(f, 1.2, 1.75))] : [0.01, 0],
      });
      { const h = seen([HUB[0], 0, HUB[1]]); kit.controls({ play: { x: h[0], y: h[1], r: 30 }, seek: { path: WAY.map(([x, z]) => seen([x, 0, z])), reach: 12 } }); }
    },
  };
}
