export const about = {
  name: "Ring of Snow",
  note: "Somebody leaves a lit window behind so that it may stay lit, and walks once round a road of snow, until he is back where it stood.",
  palette: ["#1d1916", "#f4eee0", "#e8a23c", "#8d867a"],
};

const INK_ = "#1d1916", PAPER_ = "#f4eee0", AMBER_ = "#f0a22e";

// ---- the ring: a road round a circle, seen from a little above. Lengths are shares of the distance to its middle;
// `a` runs from the far side over the right, the front and the left, `r` from the hole to the outer edge
const TAU = Math.PI * 2, DEG = Math.PI / 180, RI = 0.3, RO = 0.5, CAM = { f: 745, top: 292, h: 0.329 }, TALL = 0.124; // TALL: how high he is
const eye = [0, 0];
/** where a point is seen on the stage, and how many px a length of 1 has there */
const seen = (X, Y, Z) => [CAM.f * (X - eye[0]) / Z, CAM.top + CAM.f * (Y - CAM.h - eye[1]) / Z, CAM.f / Z];
const onRing = (a, r, y = 0) => seen(r * Math.sin(a), y, 1 + r * Math.cos(a));
// broken off raw: the same line here and in the shader
const tri = (x) => Math.abs(x - Math.floor(x) - 0.5) * 4 - 1;
const raw = (a, s) => 0.75 * Math.sin(2 * a + s) + 0.62 * Math.sin(5 * a + 2.1 * s) + 0.4 * Math.sin(11 * a + 3.7 * s + Math.sin(3 * a)) + 0.3 * tri((23 * a) / TAU + s) * Math.sin(4 * a + s) + 0.12 * tri((71 * a) / TAU + 1.7 * s);
const outer = (a) => RO + 0.012 * raw(a, 1.3), inner = (a) => RI - 0.012 * raw(a, 4.1);
// the way he goes, the lamps along it (the first ones he passes; the sixth is the big one), the house, and a drift that is one, too
const FROM = -6 * DEG, BACK = 350 * DEG, wayR = (a) => 0.379 + 0.042 * Math.cos(a);
const LAMPS = [15, 35, 58, 84, 110, 139, 221, 250, 276, 301, 324].map((d) => [d * DEG, outer(d * DEG) - 0.02]), BIG = 5, POST = 0.15;
const DOOR = { X: -0.045, Z: 1.452 }, HUT = { a: 289 * DEG, r: 0.468 };
// ---- small geometry, y up, in px
const mix = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
const chance = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const mid = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
/** a smooth curve through points, k 0…1 */
const spline = (p, k) => {
  const n = p.length - 1, x = clamp(k) * n, i = Math.min(n - 1, Math.floor(x)), t = x - i, a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(n, i + 2)];
  return b.map((_, j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t));
};
const curve = (p, n = 16) => Array.from({ length: n + 1 }, (_, i) => spline(p, i / n));
/** the outline of points, as a rubber band finds it */
const hull = (pts) => {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (q) => { const h = []; for (const x of q) { while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], x) <= 0) h.pop(); h.push(x); } h.pop(); return h; };
  return half(p).concat(half(p.reverse()));
};

// Drawings carry three things in their colours: red the ink, green the paper of the piece (a paler rim is left bare
// around it), blue where snow stays.
const INK = "#ff0", BODY = "#0f0", RIM = "#060";
const path = (g, p) => { g.beginPath(); for (let i = 0; i < p.length; i++) i ? g.lineTo(p[i][0], p[i][1]) : g.moveTo(p[i][0], p[i][1]); };
/** a needle's line: `w` its half width along it */
const line = (g, p, w, color = INK) => {
  if (g.stroke3) return g.stroke3(p, w, color);
  if (p.length === 2 && typeof w === "function") p = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1].map((k) => mid(p[0], p[1], k));
  const l = [], r = [], n = p.length - 1;
  for (let i = 0; i <= n; i++) {
    const a = p[Math.max(0, i - 1)], b = p[Math.min(n, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1, h = typeof w === "function" ? w(i / n, i) : w;
    l.push([p[i][0] - (dy / d) * h, p[i][1] + (dx / d) * h]); r.push([p[i][0] + (dy / d) * h, p[i][1] - (dx / d) * h]);
  }
  g.fillStyle = color; path(g, l.concat(r.reverse())); g.fill();
};
const lift = (k) => Math.min(1, k * 9) * Math.min(1, (1 - k) * 5); // the needle goes in, and lifts
/** a line in pieces, wherever the tone wants one. `pts`: [x, y, tone] */
const broken = (g, pts, w, from = 0.14) => {
  let run = [];
  const flush = () => { if (run.length > 1) { const r = run, n = r.length - 1; line(g, r, (k) => w * r[Math.round(k * n)][2] * (k === 0 || k === 1 ? 0.4 : 1)); } run = []; };
  for (const p of pts) if (p[2] > from) run.push([p[0], p[1], Math.min(1, p[2])]); else flush();
  flush();
};
/** parallel lines over a convex outline */
const comb = (g, poly, angle, gap, w, seed = 0) => {
  const c = Math.cos(angle), s = Math.sin(angle), q = poly.map((p) => [p[0] * c + p[1] * s, -p[0] * s + p[1] * c]), lo = Math.min(...q.map((p) => p[1])), hi = Math.max(...q.map((p) => p[1]));
  for (let y = lo + gap * 0.5, i = 0; y < hi; y += gap, i++) {
    const x = [], yy = y + (chance(seed + i) - 0.5) * gap * 0.4;
    q.forEach((a, k) => { const b = q[(k + 1) % q.length]; if (a[1] > yy !== b[1] > yy) x.push(mix(a[0], b[0], (yy - a[1]) / (b[1] - a[1]))); });
    if (x.length < 2) continue;
    const a = Math.min(...x) + 0.3, b = Math.max(...x) - 0.3 - chance(seed + i * 3.3) * 0.12 * (Math.max(...x) - a);
    if (b > a) line(g, [0, 0.3, 0.7, 1].map((k) => { const X = mix(a, b, k); return [X * c - yy * s, X * s + yy * c]; }), (k) => (typeof w === "function" ? w(i, k) : w) * (k > 0.9 ? 0.4 : 1));
  }
};

/** Takes the lines and pieces of a drawing as triangles, so that a drawing that changes all the time is made by the GPU.
 *  Every point: x, y, and what it is: 0 paper, 1 ink, 2 ink that snow never covers. `rims` come before all the rest. */
class Pen {
  constructor(THREE, points) {
    this.n = 0; this.keep = false;
    this.at = new Float32Array(points * 3); this.what = new Float32Array(points * 2); this.rims = new Uint32Array(points * 3); this.rest = new Uint32Array(points * 3); this.all = new Uint32Array(points * 6); this.r = this.i = 0; this.max = points - 200;
    this.shape = new THREE.BufferGeometry();
    for (const [name, list, size] of [["position", this.at, 3], ["uv", this.what, 2]]) { const a = new THREE.BufferAttribute(list, size); a.setUsage(THREE.DynamicDrawUsage); this.shape.setAttribute(name, a); }
    const index = new THREE.BufferAttribute(this.all, 1); index.setUsage(THREE.DynamicDrawUsage); this.shape.setIndex(index);
  }
  begin() { this.n = this.r = this.i = 0; this.keep = false; }
  point(x, y, what) { const k = this.n; this.at[k * 3] = x; this.at[k * 3 + 1] = y; this.what[k * 2] = what; return this.n++; }
  /** two triangles between the last four points */
  join(rim) { const k = this.n, list = rim ? this.rims : this.rest; let i = rim ? this.r : this.i; list[i++] = k - 4; list[i++] = k - 3; list[i++] = k - 2; list[i++] = k - 2; list[i++] = k - 3; list[i++] = k - 1; if (rim) this.r = i; else this.i = i; }
  stroke3(p, w, color = INK, rim = false) {
    if (this.n + p.length * 2 + 14 > this.max) return;
    if (p.length === 2 && typeof w === "function") p = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1].map((k) => mid(p[0], p[1], k));
    const n = p.length - 1, what = color === INK ? (this.keep ? 2 : 1) : 0, by = typeof w === "function";
    for (let i = 0; i <= n; i++) {
      const a = p[i ? i - 1 : 0], b = p[i < n ? i + 1 : n], dx = b[0] - a[0], dy = b[1] - a[1], h = (by ? w(i / n, i) : w) / (Math.sqrt(dx * dx + dy * dy) || 1), q = p[i];
      this.point(q[0] - dy * h, q[1] + dx * h, what); this.point(q[0] + dy * h, q[1] - dx * h, what);
      if (i) this.join(rim);
    }
  }
  /** an outline, filled: rungs from one half of it to the other */
  fill3(p, color) {
    if (this.n + p.length + 4 > this.max) return;
    const n = p.length, what = color === INK ? 1 : 0;
    for (let i = 0; i < Math.ceil(n / 2); i++) { const a = p[i], b = p[n - 1 - i]; this.point(a[0], a[1], what); this.point(b[0], b[1], what); if (i) this.join(false); }
  }
  end() {
    this.all.set(this.rims.subarray(0, this.r)); this.all.set(this.rest.subarray(0, this.i), this.r);
    const { position, uv } = this.shape.attributes; position.needsUpdate = uv.needsUpdate = this.shape.index.needsUpdate = true;
    this.shape.setDrawRange(0, this.r + this.i);
  }
}

const HIGH = 140, HIP = 73;
/** Somebody in a long coat, bare head, hands in the pockets; feet at y = 0, 140 px tall.
 *  `way`: where he goes, 0 right, 90° towards us, 180° left; `ph`: where in the stride (0…1, two steps), `step`: half a step's reach; `run`: 1 walks, 0 stands;
 *  `look`: how far his head is turned (radians); `bow`: how low it hangs; `wind`: 0…1, always to the left; `flutter`: where the cloth is; `down`: how steeply we look; `fine`: how many lines */
function figure(g, { way = 0, ph = 0, run = 1, step = 20, hand = 0, look = 0, bow = 0.4, wind = 1, flutter = ph, down = 0.4, fine = 1 }) {
  const T = Math.PI * 2, cw = Math.cos(way), sw = Math.sin(way);
  // his own forward, sideways (to his right) and up → across the stage, towards us, up
  const world = (f, s, y) => [f * cw - s * sw, f * sw + s * cw, y], flat = (q) => [q[0], q[2] - q[1] * down], put = (f, s, y) => flat(world(f, s, y));
  const against = clamp(cw), sway = Math.sin(T * ph) * run; // he leans into it when it comes from the front
  const lean = mix(0.03, 0.1 + 0.07 * against * wind, run) + 0.012 * Math.cos(T * 2 * ph) * run, hipY = HIP - run * (0.9 + 1.4 * Math.cos(2 * T * (ph - 0.06)));
  const spine = (y) => { const k = Math.max(0, (y - hipY) / 47); return lean * 47 * k + 5 * k * k * (0.6 + 0.4 * run); };

  // ---- the legs: a foot stands for 60 % of the stride and goes back with the ground, then swings through, low and heavy
  const leg = (o, side, rest) => {
    const q = (((ph + o) % 1) + 1) % 1, S = 0.6;
    let x, y = 0, a;
    if (q < S) { const k = q / S; x = step * (1 - 2 * k); a = k < 0.14 ? mix(0.26, 0, k / 0.14) : k > 0.62 ? -0.72 * ((k - 0.62) / 0.38) ** 1.3 : 0; }
    else { const k = (q - S) / (1 - S); x = step * (2 * ease(k * 0.96 + 0.02) - 1); y = 8 * Math.sin(Math.PI * k) ** 1.2; a = mix(-0.72, 0.26, ease(k * 1.05)); }
    x = mix(rest, x, run); y *= run; a *= run;
    const c = Math.cos(a), s = Math.sin(a), [px, ax] = a < 0 ? [x + 10, -10] : [x - 5, 5];
    const ankle = [px + ax * c - 9 * s, y + ax * s + 9 * c], d = [ankle[0], ankle[1] - hipY], l = Math.min(65.6, Math.hypot(d[0], d[1])), th = 33.6, sh = 32.1;
    const bend = Math.acos(clamp((th * th + l * l - sh * sh) / (2 * th * l), -1, 1)), dir = Math.atan2(d[0], d[1]) - bend;
    return { knee: [Math.sin(dir) * th, hipY + Math.cos(dir) * th], ankle, a, side };
  };
  const right = leg(0, 1, 2.5), left = leg(0.5, -1, -2.5), pair = cw > 0 ? [left, right] : [right, left]; // the far one first

  const edges = {}, soles = []; let round = [], brim = null, tuft = null;
  const piece = (p, edge = 0) => { // with a rim of bare paper, which lies under all pieces
    const round = [...p, p[0]];
    g.stroke3(round, 3, BODY, true); g.fill3(p, BODY);
    if (edge) line(g, round, edge);
  };
  const ink = (f) => f();
  const tube = (p, r) => { // the two edges of something round that goes through these points
    const n = p.map((_, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / d, (b[0] - a[0]) / d]; });
    const e = [-1, 1].map((k) => p.map((q, i) => [q[0] + n[i][0] * r[i] * k, q[1] + n[i][1] * r[i] * k]));
    return e[0][0][0] < e[1][0][0] ? e : [e[1], e[0]]; // left edge first
  };

  const limb = (l, dark, seed) => {
    const s = l.side * 4.6, P = (q) => put(q[0], s, q[1]), hip = [0, hipY];
    const p = [mid(hip, l.knee, 0.7), l.knee, mid(l.knee, l.ankle, 0.5), l.ankle].map(P), [A, B] = tube(p, [7.2, 6, 5.2, 4.4]);
    piece([...curve(A, 8), ...curve(B, 8).reverse()], 0.4);
    ink(() => { const n = Math.max(3, Math.round(6 * fine)); for (let i = 0; i < n; i++) { const u = (i + 0.5) / n; broken(g, Array.from({ length: 8 }, (_, j) => [...mid(spline(A, j / 7), spline(B, j / 7), u), dark - 0.5 * Math.exp(-((u - 0.2) ** 2) / 0.02) + 0.2 * (chance(seed + i * 7 + j) - 0.5)]), 6.2 / n); } });
    const c = Math.cos(l.a), sn = Math.sin(l.a), R = (q, w) => put(l.ankle[0] + q[0] * c - q[1] * sn, s + w, l.ankle[1] + q[0] * sn + q[1] * c);
    const both = (list, w) => hull(list.flatMap((q) => [R(q, w), R(q, -w)]));
    const shaft = both([[-5, 8.5], [5, 8.5], [4.6, 0], [-5.2, 0]], 3.9), foot = hull([[-5.2, 1, 3.6], [-6, -4, 3.8], [-5.9, -8.4, 3.6], [-4.8, -9.2, 3.4], [3, -9, 3.4], [11, -9.2, 3.8], [14, -8.8, 2.8], [15.2, -7.6, 1.6], [14.8, -5.9, 1.6], [12.8, -4.4, 2.8], [9.6, -3, 3.4], [6.4, -0.8, 3.6], [4.6, 1.6, 3.6]].flatMap((q) => [R(q, q[2]), R(q, -q[2])]));
    soles.push(foot);
    piece(foot, 0.6); piece(shaft, 0.4);
    ink(() => { comb(g, foot, -0.1 * cw, 1.5 / fine, 0.74 / fine ** 0.5, seed); line(g, curve([R([4.6, 0.4], 0.5), R([9, -3.4], 0.5), R([12.6, -5.8], 0.3)], 8), (k) => 0.75 * lift(k), BODY); line(g, [R([-5.6, -6.9], 3.9), R([4, -7], 3.9), R([14, -7.3], 2)], (k) => 0.3 * lift(k), BODY); comb(g, shaft, 0.08, 1.7 / fine, 0.6 / fine ** 0.5, seed + 40); line(g, [R([-5.8, -9], 3.6), R([1, -9.2], 3.6), R([13.4, -9.2], 2.8)], 0.85); });
  };

  // ---- the coat: rings from the collar to the hem, each wide enough for what is under it; the wind presses it on one side and takes it out on the other
  const knees = [right, left], reach = (y, way) => Math.max(...knees.map((l) => { const [a, b] = y > l.knee[1] ? [[0, hipY], l.knee] : [l.knee, l.ankle], k = clamp((a[1] - y) / (a[1] - b[1] || 1)); return way * mix(a[0], b[0], k); }));
  const RINGS = [[121, 5.2, 5.6, 6], [118, 6.6, 7.6, 10], [112, 8.6, 10.4, 14], [100, 10.2, 11.8, 14.6], [86, 10.2, 10.8, 13], [72, 11, 12, 13.8], [58, 12.2, 13.4, 15.2], [42, 13.6, 15.2, 16.8], [24, 15, 17.5, 18.6]];
  const hemLow = 25, flap = (v, a) => Math.sin(T * (2 * flutter - v * 0.7) + a * 1.6);
  const rows = new Map(), row = (v) => { // everything about a ring that does not depend on where we are on it
    let o = rows.get(v);
    if (!o) {
      const [y, F, B, S] = spline(RINGS, v), low = clamp((hipY - y) / 30);
      rows.set(v, o = { y, F, B, S, k: clamp((v - 0.52) / 0.48) ** 1.6, front: mix(F, Math.max(F, reach(y, 1) + 6.5), low), back: mix(B, Math.max(B, reach(y, -1) + 6.5), low), mid: spine(Math.max(y, hipY)) });
    }
    return o;
  };
  const P3 = (al, v) => {
    const { y, S, k, front, back, mid } = row(v), ca = Math.cos(al), sa = Math.sin(al);
    const pleat = 1 + 0.07 * k * Math.sin(al * 8 + 1.3 + 0.8 * Math.sin(al * 3)), f = mid + ca * (ca > 0 ? front : back) * pleat, s = sa * S * pleat * (1 + 0.06 * sway * sa * k);
    const q = world(f, s, y), lee = ease(0.5 - 0.62 * (ca * cw - sa * sw)); // 1 on the side the wind blows to
    q[0] -= wind * k * (1.5 + 20 * lee * lee + 3.2 * lee * flap(v, al)); q[2] += wind * k * lee * (5 + 3 * flap(v, al + 1)) + (y < 40 ? 1.2 * Math.sin(al * 5 + 2) * k : 0);
    return q;
  };
  const V = 13, A = 40, grid = Array.from({ length: V + 1 }, (_, j) => Array.from({ length: A }, (_, i) => flat(P3((i / A) * T, j / V))));
  // light falls from the upper left; folds take it or lose it
  const dark = (al, v, nx, nd) => {
    const k = clamp((v - 0.36) / 0.64), wave = al * 3.5 + 0.9 * Math.sin(al * 2 + 1) + 0.5 * v + 0.25 * flap(v, 0) * k;
    const crease = Math.sin(wave * 2) * 0.5 + 0.5;
    const slit = Math.exp(-(((Math.atan2(Math.sin(al - 0.12), Math.cos(al - 0.12))) / 0.05) ** 2)) + k * Math.exp(-(((Math.atan2(Math.sin(al - 3.2), Math.cos(al - 3.2))) / 0.06) ** 2));
    return 0.92 - 0.95 * slit - 0.62 * clamp(-nx * 0.95 - 0.28 + 0.12 * nd) - 0.34 * Math.exp(-v / 0.06) - 0.3 * (1 - k) * Math.max(0, Math.sin(al * 3 + v * 16 + 1.2)) ** 6 + ease(k * 1.8) * (0.42 * (1 - crease) ** 2 - 0.72 * crease ** 5) + 0.22 * Math.exp(-(((v - 0.5) / 0.05) ** 2));
  };
  const facing = (al, v) => { const { F, B, S } = row(v), ca = Math.cos(al), sa = Math.sin(al), nf = ca / (ca > 0 ? F : B), ns = sa / S, l = Math.hypot(nf, ns); return [(nf * cw - ns * sw) / l, (nf * sw + ns * cw) / l]; };
  const coat = () => {
    for (let j = 0; j < V; j++) piece(hull(grid[j].concat(grid[j + 1])));
    ink(() => {
      const N = Math.round(50 * fine), w = 1.32 * Math.min(1, 0.55 + 0.45 / fine) * (fine < 1 ? 1.25 : 1);
      for (let i = 0; i < N; i++) {
        const al = ((i + (chance(i * 3.1) - 0.5) * 0.5) / N) * T, pts = [];
        for (let j = 0; j <= 24; j++) { const v = 0.015 + 0.985 * j / 24, [nx, nd] = facing(al, v), q = nd > -0.04 ? flat(P3(al, v)) : [0, 0]; pts.push([q[0], q[1], nd > -0.04 ? dark(al, v, nx, nd) * (0.86 + 0.28 * chance(i * 5.3 + (j >> 1))) : 0]); }
        broken(g, pts, w);
      }
      const M = Math.round(44 * fine);
      for (let j = 0; j < M; j++) {
        const v = (j + 0.5 + (chance(j * 9.7) - 0.5) * 0.5) / M, pts = [];
        for (let i = 0; i <= A; i++) { const al = (i / A) * T, [nx, nd] = facing(al, v), d = nd > 0.05 ? (dark(al, v, nx, nd) - 0.8) * 2.4 : 0; if (d < 0.1) { pts.push([0, 0, 0]); continue; } const q = flat(P3(al, v)); pts.push([q[0], q[1] - 1.2 * Math.sin(al * 4), d]); }
        broken(g, pts, 0.62);
      }
      // its contour: left, right, and the hem towards us
      for (const s of [-1, 1]) line(g, grid.map((r) => r.reduce((a, b) => (b[0] * s > a[0] * s ? b : a))), (k) => (s < 0 ? 0.5 : 0.8) * (0.7 + 0.5 * chance(Math.round(k * 13))));
      const hem = Array.from({ length: A + 1 }, (_, i) => { const al = (i / A) * T; return [...flat(P3(al, 1)), facing(al, 1)[1] > -0.1 ? 1 : 0]; });
      broken(g, hem, 0.85); broken(g, hem.map((q) => [q[0], q[1] + 2.4, q[2] * 0.5]), 0.7);
    });
  };

  // ---- a sleeve, the hand in its pocket; the other hand holds the collar shut
  const fist = (a, b) => {
    const o = put(...a), q = put(...b), d = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1, u = [(q[0] - o[0]) / d, (q[1] - o[1]) / d], l = Math.max(5.4, d), k = u[0] < 0 ? -1 : 1, F = (x, y) => [o[0] + u[0] * x * l - u[1] * y * k, o[1] + u[1] * x * l + u[0] * y * k];
    piece(curve([F(-0.1, 3), F(0.3, 3.5), F(0.7, 4), F(1.06, 2.8), F(1.16, 0.4), F(1.04, -2.2), F(0.66, -3.4), F(0.2, -3), F(-0.1, -2.6)], 20), 0.42);
    ink(() => { for (const y of [2, 0.3, -1.4]) line(g, curve([F(1.1, y * 0.9), F(0.86, y + 0.3), F(0.62, y + 0.1)], 6), (k) => 0.36 * lift(k)); line(g, curve([F(0.05, -1.6), F(0.4, -2.2), F(0.72, -2.5)], 6), (k) => 0.7 * lift(k)); line(g, curve([F(0.1, 2.2), F(0.34, 0.4), F(0.62, -0.6)], 6), (k) => 0.32 * lift(k)); });
  };
  const arm = (side) => {
    const sw_ = side * sway * 2.2, sp = spine(111), holds = side === hand, p = holds
      ? [[sp - 0.5, side * 8.4, 117.5], [sp - 1, side * 13, 110.5], [sp - 1.5, side * 16, 99], [sp + 3, side * 16.6, 91.5], [sp + 9.5, side * 12.4, 98], [sp + 12.4, side * 6.4, 107.5]]
      : [[sp - 0.5, side * 8.4, 117.5], [sp - 1.5, side * 12.6, 110.5], [sp - 5.5 - sw_, side * 14.6, 97], [sp - 9.5 - sw_, side * 15.2, 85.5], [spine(76) - 1 - sw_ * 0.5, side * 15.2, 76], [spine(70) + 7, side * 13, 69]];
    const [L, R] = tube(p.map((q) => put(...q)), holds ? [3.4, 5.6, 5.6, 5.4, 4.6, 3.9] : [3.4, 5.7, 5.4, 5.2, 4.8, 4.2]);
    if (holds) fist(p[5], [sp + 14, side * 2.4, 113.5]);
    edges[side] = curve(R, 14);
    piece([...curve(L, 14), ...curve(R, 14).reverse()]);
    ink(() => {
      const n = Math.max(4, Math.round(7 * fine)), Q = (u, v) => mid(spline(L, v), spline(R, v), u);
      const t = (u, v) => 0.95 - 0.75 * Math.exp(-((u - 0.1) ** 2) / 0.03) - 0.4 * Math.exp(-v / 0.08) - 0.6 * Math.exp(-(((v - 0.6 - 0.14 * u) / 0.03) ** 2)) - 0.45 * Math.exp(-(((v - 0.68 + 0.16 * u) / 0.024) ** 2)) - 0.4 * Math.exp(-(((v - 0.4 + 0.1 * u) / 0.02) ** 2)) * u;
      for (let i = 0; i < n; i++) { const u = (i + 0.5) / n; broken(g, Array.from({ length: 22 }, (_, j) => [...Q(u, j / 21), t(u, j / 21) + 0.2 * (chance(i * 9 + j) - 0.5)]), 6.8 / n * 1.05); }
      line(g, curve(R, 14), (k) => 0.7 * lift(k)); line(g, curve(L, 14), (k) => 0.5 * lift(k));
    });
  };

  // ---- the head: bowed, hair in the wind, no face
  const hy = way + look, ch = Math.cos(hy), sh = Math.sin(hy), top = [spine(121), 121], centre = world(top[0] + 4 * Math.cos(look) + 2.5, 0, 131.5), cb = Math.cos(bow), sb = Math.sin(bow);
  const skull = (f, s, y) => { const F = f * cb + y * sb, Y = -f * sb + y * cb; return [centre[0] + F * ch - s * sh, centre[1] + F * sh + s * ch, centre[2] + Y]; }, on = (f, s, y) => flat(skull(f, s, y));
  const front = (n) => { const F = n[0] * cb + n[2] * sb; return F * sh + n[1] * ch + down * (-n[0] * sb + n[2] * cb); }; // does this side of it face us
  const collar = (near) => {
    const up = [], low = [], n = 18, sp = [spine(119), 119];
    for (let i = 0; i <= n; i++) { const al = (i / n) * T, ca = Math.cos(al), sa = Math.sin(al), d = ca * sw + sa * cw; if (near ? d < -0.08 : d > 0.08) { up.push(null); low.push(null); continue; } const h = 5.2 - 4.4 * ease((ca - 0.1) * 1.3) + 1.2 * Math.max(0, -ca); up.push(flat(world(sp[0] + 1.2 + ca * 8.6, sa * 8.8, 121 + h))); low.push(flat(world(sp[0] - 0.8 + ca * 7, sa * 8.2, 115))); }
    let a = up.findIndex((q, i) => q && !up[(i + n) % (n + 1)]); if (a < 0) a = 0;
    const U = [], W = []; for (let i = 0; i <= n; i++) { const j = (a + i) % (n + 1); if (up[j]) { U.push(up[j]); W.push(low[j]); } }
    if (U.length < 3) return;
    if (near) brim = U;
    piece([...U, ...W.slice().reverse()], 0.5);
    ink(() => { const m = Math.round(15 * fine); for (let i = 0; i < m; i++) { const k = (i + 0.5) / m, t = near ? 0.6 + 0.4 * k * (U[0][0] < U[U.length - 1][0] ? 1 : -1) + (U[0][0] < U[U.length - 1][0] ? 0 : 0.4) : 1; line(g, [spline(W, k), mid(spline(W, k), spline(U, k), 0.5), mid(spline(W, k), spline(U, k), 0.94)], (q) => 0.62 * t * (1.1 - 0.5 * q)); } line(g, U, 0.5); });
  };
  const head = () => {
    const ball = []; for (let i = 0; i < 7; i++) for (let j = 0; j < 12; j++) { const e = -1.2 + 2.4 * i / 6, a = (j / 12) * T; ball.push(on(9.2 * Math.cos(e) * Math.cos(a) - 0.6, 7.9 * Math.cos(e) * Math.sin(a), 9.4 * Math.sin(e) + 1)); }
    const jaw = [on(6.6, 0, -9.6), on(4, 4, -8), on(4, -4, -8), on(-1, 5.4, -4), on(-1, -5.4, -4)];
    round = hull(ball.concat(jaw)); piece(round, 0.35);
    if (Math.abs(ch) > 0.4) piece([[7.6, 6], [8.6, 3], [8.2, 1.2], [10.6, -2.2], [8.9, -3.2], [9.2, -4.6], [8.6, -6], [8.2, -8.4], [6.2, -9.8], [2, -7], [2, 4]].map((q) => on(q[0], 0, q[1])), 0.32);
    ink(() => {
      // the face is in its own shade
      for (let i = 0; i < 9 * fine; i++) { const k = (i + 0.5) / (9 * fine), s = mix(-6, 6, k), f = Math.sqrt(Math.max(0, 1 - (s / 7.4) ** 2)) * 8.2; if (front([f, s, 0]) > 0.2) line(g, [on(f, s, 3), on(f + 0.3, s * 0.95, -2), on(f - 1, s * 0.8, -7)], (q) => 0.4 * lift(q)); }
      for (let i = 0; i < 5 * fine; i++) { const f = 1.2 + i * 1.3 / fine; line(g, [on(f, ch > 0 ? 5.5 : -5.5, 2.4), on(f - 0.3, ch > 0 ? 5.5 : -5.5, -2), on(f - 0.8, ch > 0 ? 4.6 : -4.6, -7)], (q) => 0.42 * lift(q) * (Math.abs(ch) > 0.4 ? 1 : 0)); }
    });
    ink(() => {
      const cap = []; for (let i = 0; i < 12; i++) for (let j = 0; j < 24; j++) { const y = -0.55 + 1.5 * i / 11, a = (j / 24) * T, c = Math.sqrt(Math.max(0, 1 - y * y)), nf = Math.cos(a) * c, ns = Math.sin(a) * c; if (nf < 0.1 + 0.7 * Math.max(0, y - 0.1) && !(nf > -0.25 && y < 0) && front([nf, ns, y]) > -0.05) cap.push(on(nf * 9.3 - 0.6, ns * 8, y * 9.6 + 1.1)); }
      if (cap.length > 2) g.fill3(hull(cap), INK);
    });
    // strands from the crown, thick and dark, a little paper between them
    tuft = (i, n) => {
      const y = 1 - (i + 0.5) / n * 1.32, a = i * 2.39996, rr = Math.sqrt(Math.max(0, 1 - y * y)), nf = Math.cos(a) * rr, ns = Math.sin(a) * rr;
      if (nf > 0.2 + 0.75 * Math.max(0, y - 0.1) || (nf > 0.02 && y < 0.05) || front([nf, ns, y]) < -0.12) return;
      const r = skull(nf * 9.4 - 0.6, ns * 8.1, y * 9.8 + 1.2), s1 = chance(i * 3.7), s2 = chance(i * 9.1), long = 5.5 + 3.5 * s1;
      const m = skull(nf * 10.4 - 1.6 * (1 - y), ns * 9.2, y * 9.4 - 1.5), fall = skull(nf * 10.6 - 2.6 - 1.4 * s2, ns * 9.4, y * 8 - long);
      const gust = wind * (4.5 + 5 * s2 + 1.6 * flap(1, i)), e = [mix(fall[0], r[0], wind) - gust * 1.25, fall[1], mix(fall[2], r[2] - 1.5 + 2 * s1, wind * 0.62) + wind * flap(0.6, i * 0.7) * 0.9], h = [mix(m[0], r[0], 0.3 + 0.6 * wind) - gust * 0.4, m[1], mix(m[2], r[2], 0.35 + 0.35 * wind) + 0.6];
      line(g, curve([r, h, e].map(flat), 6), (k) => (s1 > 0.80 ? 0.42 : 0.95 + 0.4 * s2) / Math.max(0.75, fine ** 0.5) * Math.min(1, 0.35 + k * 5) * (1 - 0.9 * k ** 2.2), s1 > 0.80 ? BODY : INK);
    };
    ink(() => { const n = Math.round(86 * Math.max(0.6, fine)); for (let i = n; i-- > 0;) tuft(i, n); });
  };

  const armIsNear = (s) => s * cw > -0.35; // towards us, or seen beside him
  limb(pair[0], 1, 5); limb(pair[1], 0.85, 21);
  for (const s of [-1, 1]) if (!armIsNear(s)) arm(s);
  collar(false);
  coat();
  for (const s of cw > 0 ? [-1, 1] : [1, -1]) if (armIsNear(s)) arm(s);
  head(); collar(true);
  // where snow stays: along the crown and the back, and over both shoulders (17 points, for the shader)
  g.snow = [...[[8, 0, 7], [-2, 0, 11], [-10, 0, 0]].map((q) => on(...q)), ...[0.1, 0.22, 0.4, 0.6, 0.8, 1].map((v) => flat(P3(Math.PI, v))), ...[-1, 1].flatMap((s) => [[spine(121), 0, 122], [spine(116), s * 11, 117], [spine(108) - 3, s * 17, 108], [spine(92) - 8, s * 19, 92]].map((q) => put(...q)))];
  g.keep = true;
  // his outline and the lines on his shaded side are never covered
  const side = (s) => grid.map((r) => r.reduce((a, b) => (b[0] * s > a[0] * s ? b : a)));
  line(g, side(-1), 0.55); line(g, side(1), 0.85);
  broken(g, Array.from({ length: A + 1 }, (_, i) => { const al = (i / A) * T; return [...flat(P3(al, 1)), facing(al, 1)[1] > -0.1 ? 1 : 0]; }), 0.8);
  for (let i = 0; i < 46; i++) { // folds, closer together towards the right
    const al = (i + 0.5) / 46 * T, pts = [];
    for (let j = 0; j <= 16; j++) { const v = 0.06 + 0.92 * j / 16, [nx, nd] = facing(al, v), k = clamp((v - 0.4) / 0.5), q = nd > 0.02 ? flat(P3(al, v)) : [0, 0]; pts.push([q[0], q[1], nd > 0.02 ? clamp((nx - 0.42) * 2.4 + (i % 5 ? -0.3 : 0.45 * k + 0.1) + 0.35 * (chance(i * 3 + (j >> 2)) - 0.5)) : 0]); }
    broken(g, pts, 0.62);
  }
  for (const s of [-1, 1]) if (armIsNear(s)) line(g, edges[s], (k) => 0.6 * lift(k));
  const low = on(0, 0, -5)[1], lee = Math.max(...round.map((q) => q[0]));
  broken(g, [...round, ...round.slice(0, 2)].map((q) => [q[0], q[1], q[1] > low ? (q[0] > lee - 5 ? 1 : 0.6) : 0]), 0.62);
  for (let i = 1; i < 4; i++) broken(g, round.map((q) => [q[0] - i * 1.5, q[1], q[0] > lee - 4.5 + i && q[1] > low + 1 ? 0.8 : 0]), 0.5);
  if (brim) line(g, brim, 0.5);
  for (let i = 1; i < 60; i += 6) tuft(i, 60);
  for (const p of soles) broken(g, [...p, p[0]].map((q, i, all) => [...q, 1]), 0.42);
}

/** The café, a corner house with its door in the cut-off corner, 120 px high; the sill of the door is (1, 0). Red is ink, green the paper, blue where light is. */
const SIDE = { l: (u, y) => [-14 - 76 * u, y + (169 - y) * 0.05 * u], r: (u, y) => [16 + 40 * u, y + (169 - y) * 0.06 * u] };
function house(g) {
  const { l: L, r: R } = SIDE;
  const ln = (p, w, c) => line(g, p, w, c), br = (p, w) => broken(g, p, w);
  const fill = (p, c) => { path(g, p); g.closePath(); g.fillStyle = c; g.fill(); };
  const eave = [L(1.06, 80), L(0.7, 78.6), L(0.4, 79.6), [-17, 78.4], [0, 79], [19, 78.4], R(0.5, 79.4), R(1.08, 80)], top = [R(1.1, 86), [47, 103], [36, 110], [6, 112], [-30, 113], [-66, 111.6], [-78, 107], L(1.08, 87)];
  const body = [L(1, 0), [-14, 0], [16, 0], R(1, 0), R(1, 78), ...top.slice(0, 3), [-34, 113], [-35, 127], [-48, 127.5], [-48, 113], ...top.slice(4), L(1, 78)];
  path(g, body); g.closePath(); g.strokeStyle = RIM; g.lineWidth = 4.4; g.lineJoin = "round"; g.stroke();
  fill(body, BODY);
  // the walls: boards. The light from the window and from the lamp over the door takes the lines away
  const shine = (x, y) => 0.62 * Math.exp(-(((x - 1) / 17) ** 2) - ((y - 62) / 26) ** 2);
  const wall = (W, long, seed, base) => {
    for (let y = 1.4, i = 0; y < 78; y += 1.9, i++) br(Array.from({ length: 34 }, (_, k) => { const u = k / 33, q = W(u, y + 0.2 * Math.sin(k * 0.6 + i)); return [q[0], q[1], clamp(base + 0.55 * Math.exp(-(78 - y) / 7) - shine(...q)) * (0.8 + 0.4 * chance(seed + i * 7 + (k >> 2)))]; }), 0.8);
    for (let i = 0; i < long / 2.1; i++) { const u = (i + 0.5) / (long / 2.1); br(Array.from({ length: 22 }, (_, k) => { const y = 1 + k * 3.6, q = W(u, y); return [q[0], q[1], clamp((base - 0.5) * 1.5 + 0.7 * Math.exp(-(78 - y) / 9) - shine(...q)) * (0.7 + 0.6 * chance(seed + i * 3 + k))]; }), 0.55); }
  };
  wall(L, 76, 1, 0.62); wall(R, 40, 300, 0.95);
  for (const x of [-14, 16]) ln([[x, 0], [x, 78]], 0.7); ln([L(1, 0), L(1, 78)], 0.7); ln([R(1, 0), R(1, 78)], 0.8);
  for (let i = 0; i < 5; i++) { ln([[-13 + i * 0.9, 2], [-13 + i * 0.9, 77]], 0.28); ln([[12.4 + i * 0.9, 2], [12.4 + i * 0.9, 77]], 0.34); }
  // the roof under its snow: three planes, the right one in the shade; a thick rim where it hangs over
  fill([...curve(eave, 26), ...top], BODY);
  ln(curve(eave, 34), (k) => 0.9 + 0.4 * Math.sin(k * 41)); ln(curve([...eave].map((q) => [q[0], q[1] + 5.4 + 0.8 * Math.sin(q[0])]), 30), (k) => 0.34 * lift(k)); ln(curve(top, 40), 0.5);
  ln(curve([[-17, 84], [-21, 98], [-29, 112]], 8), (k) => 0.42 * lift(k)); ln(curve([[19, 84], [14, 98], [7, 111]], 8), (k) => 0.55 * lift(k));
  for (let i = 0; i < 26; i++) { const u = (i + 0.5) / 26, a = mid([20, 85], R(1.07, 87), u), b = mid([9, 110], [46, 102], u); ln(curve([a, mid(a, b, 0.5 + 0.1 * chance(i)), mid(a, b, 0.75 + 0.22 * chance(i * 3.3))], 6), (k) => (0.4 + 0.32 * u) * lift(k)); }
  for (let i = 0; i < 24; i++) { const a = L(1.03 - i * 0.043, 86.5 + 1.5 * chance(i)), h = 5 + 15 * chance(i * 4.4) * (0.35 + 0.65 * Math.abs(Math.sin(i * 0.55))); ln(curve([a, [a[0] + 1 + h * 0.10, a[1] + h * 0.5], [a[0] + 2 + h * 0.34, a[1] + h]], 6), (k) => 0.36 * lift(k)); }
  for (let i = 0; i < 7; i++) ln(curve([[-13 + i * 4.2, 86], [-14 + i * 3.8, 90 + 3 * chance(i)], [-15 + i * 3.4, 94 + 6 * chance(i * 2)]], 5), (k) => 0.34 * lift(k));
  for (let i = 0; i < 13; i++) { const u = chance(i * 5.1), q = i < 8 ? L(u, 79) : R(u, 79), h = 2.5 + 6 * chance(i * 2.2); fill([[q[0] - 1, q[1] + 0.8], [q[0] + 1, q[1] + 0.8], [q[0] + 0.1, q[1] - h]], BODY); ln([[q[0] + 0.9, q[1]], [q[0] + 0.15, q[1] - h]], 0.32); }
  // the chimney, its smoke in the wind
  fill([[-47, 108], [-36, 108], [-36, 124], [-47, 124]], BODY); for (let i = 0; i < 8; i++) ln([[-47, 109 + i * 1.9], [-36, 109 + i * 1.9]], (k) => 0.36 + 0.4 * k); ln([[-47, 110], [-47, 124]], 0.45); ln([[-36, 109], [-36, 124]], 0.8);
  fill(curve([[-49, 124], [-47.6, 127.4], [-41, 128.4], [-35.4, 127], [-34, 124], [-49, 124]], 16), BODY); ln(curve([[-49, 124], [-41, 123.5], [-34, 124]], 6), 0.55);
  // the window: the frame, the panes, a striped awning with snow on it, a ledge
  const at = (u, y) => L(0.1 + 0.78 * u, y);
  fill([at(-0.045, 21.5), at(1.045, 21.5), at(1.045, 63), at(-0.045, 63)], BODY); fill([at(0, 25), at(1, 25), at(1, 61), at(0, 61)], "#0ff");
  for (const u of [0.335, 0.665]) ln([at(u, 25), at(u, 61)], 0.6); ln([at(0, 51.5), at(1, 51.5)], 0.45);
  for (const [a, b, w] of [[at(0, 25), at(0, 62), 0.7], [at(1, 25), at(1, 62), 0.6], [at(0, 25), at(1, 25), 0.6], [at(-0.045, 21.5), at(-0.045, 62), 0.6], [at(1.045, 21.5), at(1.045, 62), 0.5], [at(-0.07, 21), at(1.07, 21), 0.9]]) ln([a, b], w);
  fill(curve([at(-0.08, 21.2), at(-0.05, 23.2), at(0.2, 23.8), at(0.5, 22.9), at(0.8, 24), at(1.05, 23), at(1.08, 21.2), at(-0.08, 21.2)], 24), BODY);
  const cloth = (u, v) => { const a = at(mix(-0.05, 1.05, u), 73), b = at(mix(-0.08, 1.08, u), 59.5); return [mix(a[0], b[0], v), mix(a[1], b[1], v) - 1.2 * v * v]; };
  fill([cloth(0, 0), cloth(1, 0), cloth(1, 1), ...Array.from({ length: 41 }, (_, i) => { const u = 1 - i / 40, q = cloth(u, 1); return [q[0], q[1] - 2.6 * Math.abs(Math.sin(u * 9 * Math.PI)) ** 0.6]; }), cloth(0, 1)], BODY);
  for (let i = 0; i < 9; i++) if (i % 2 === 0) for (let j = 0; j < 4; j++) { const u = (i + 0.14 + j * 0.24) / 9; ln([cloth(u, 0.3 + 0.1 * chance(i + j)), cloth(u, 0.7), [cloth(u, 1)[0], cloth(u, 1)[1] - 1.8]], 0.7); }
  ln(Array.from({ length: 46 }, (_, i) => { const u = i / 45, q = cloth(u, 1); return [q[0], q[1] - 2.6 * Math.abs(Math.sin(u * 9 * Math.PI)) ** 0.6]; }), 0.5); ln([cloth(0, 0.1), cloth(0, 1)], 0.5); ln([cloth(1, 0.1), cloth(1, 1)], 0.5); ln([cloth(0, 1), cloth(1, 1)], 0.28);
  fill(curve([cloth(-0.01, 0.42), cloth(0, -0.12), cloth(0.3, -0.2), cloth(0.6, -0.1), cloth(1, -0.16), cloth(1.01, 0.4), cloth(0.8, 0.3), cloth(0.55, 0.46), cloth(0.3, 0.32), cloth(-0.01, 0.42)], 34), BODY);
  // below it, panels; on the other side a narrow window
  for (let i = 0; i < 4; i++) { const a = 0.02 + i * 0.25, b = a + 0.2; ln([at(a, 4), at(b, 4), at(b, 17), at(a, 17), at(a, 4)], 0.42); }
  const nr = (u, y) => R(0.3 + 0.42 * u, y);
  fill([nr(-0.12, 26), nr(1.12, 26), nr(1.12, 62), nr(-0.12, 62)], BODY); fill([nr(0, 29), nr(1, 29), nr(1, 60), nr(0, 60)], "#0ff"); ln([nr(0, 29), nr(1, 29), nr(1, 60), nr(0, 60), nr(0, 29)], 0.5); ln([nr(0.5, 29), nr(0.5, 60)], 0.45); ln([nr(0, 46), nr(1, 46)], 0.4); ln([nr(-0.2, 25.6), nr(1.2, 25.6)], 0.8);
  // the door, with a pane in it, and the lamp above
  fill([[-10, 0], [12, 0], [12, 68], [-10, 68]], BODY); ln([[-9.6, 0], [-9.6, 67.5], [11.6, 67.5], [11.6, 0]], 0.7);
  fill([[-4.5, 34], [6.5, 34], [6.5, 60], [-4.5, 60]], "#0ff"); ln([[-4.5, 34], [6.5, 34], [6.5, 60], [-4.5, 60], [-4.5, 34]], 0.5); ln([[1, 34], [1, 60]], 0.36);
  for (let i = 0; i < 9; i++) ln([[-7.6 + i * 2.15, 3], [-7.6 + i * 2.15, 31 - (i % 2)]], 0.62); for (let i = 0; i < 3; i++) { ln([[-8.2 + i * 1.2, 32], [-8.2 + i * 1.2, 65]], 0.4); ln([[7.8 + i * 1.2, 32], [7.8 + i * 1.2, 65]], 0.45); }
  ln([[1, 78], [1, 75.4]], 0.6); { fill([[-4, 73.6], [6, 73.6], [2.4, 77], [-0.4, 77]], INK); g.beginPath(); g.arc(1, 72, 3, 0, 7); g.fillStyle = "#0ff"; g.fill(); }
  // the board that hangs beside it: a cup
  ln([[17, 71], [30, 72.6]], 0.6); { fill([[20, 57.6], [29, 58.4], [29, 69.6], [20, 68.8]], INK); fill([[21.8, 62], [26.6, 62.4], [26, 59.8], [22.4, 59.4]], BODY); line(g, curve([[26.4, 62], [28, 61.6], [26.2, 60.4]], 5), 0.4, BODY); line(g, curve([[24, 63.4], [24.8, 65], [23.8, 66.4]], 5), 0.35, BODY); }
  // snow against the walls, and the step
  fill(curve([L(1.02, -3), L(1, 4), L(0.86, 6), L(0.6, 1.6), L(0.3, 3.4), [-15, 1.2], [-11, -3], L(1.02, -3)], 30), BODY); ln(curve([L(1, 4), L(0.86, 6), L(0.6, 1.6), L(0.3, 3.4), [-15, 1.2]], 20), (k) => 0.4 * lift(k));
  fill(curve([[14, -3], [17, 2], [28, 5], [40, 8.6], [57, 12], [60, 6], [58, -3], [14, -3]], 24), BODY); ln(curve([[17, 2], [28, 5], [40, 8.6], [56, 12]], 14), (k) => 0.4 * lift(k));
  fill([[-12, -6], [15, -6], [14, 0.6], [-11, 0.6]], BODY); line(g, [[-11, 0.4], [14, 0.4]], 0.5); line(g, [[-12, -2.6], [15, -2.6]], 0.7); line(g, [[-12, -5.8], [15, -5.8]], 0.6); line(g, [[-12, -5.8], [-11, 0.4]], 0.5); line(g, [[15, -5.8], [14, 0.4]], 0.6);
  for (let i = 0; i < 10; i++) line(g, [[-10.6 + i * 2.7, -5.6], [-10.6 + i * 2.7, -2.8]], 0.4);
}
/** Who sits behind the pane, 51 × 36 px: nine cells, six who sit, one who stands, the table, the steam of the cups. The shader puts them together. */
function room(g) {
  const who = (x, y, s, lean, hair) => { // head and shoulders against the light
    const c = Math.cos(lean), t = Math.sin(lean), R = (q) => [x + (q[0] * c + q[1] * t) * s, y + (-q[0] * t + q[1] * c) * s], blob = (p, k = 20) => { path(g, curve([...p, p[0]].map(R), k)); g.fillStyle = "#f00"; g.fill(); };
    blob([[-8.4, -26], [-8, -11], [-6.6, -7.2], [-2.6, -5], [2.6, -5], [6.6, -7.2], [8, -11], [8.4, -26]], 24); blob([[-1.7, -7], [-1.7, -2], [1.7, -2], [1.7, -7]], 10); blob([[-3.5, 0.2], [-2.8, 3.6], [0, 4.9], [2.8, 3.6], [3.5, 0.2], [2.3, -3.1], [0, -4], [-2.3, -3.1]], 20);
    if (hair === 1) blob([[-3.9, 1], [-3.4, 4.6], [0, 5.8], [3.4, 4.6], [4.1, 0], [4.5, -7], [2.6, -8], [2.8, -1], [-2.8, -1], [-2.7, -7.6], [-4.4, -7]], 24);
    if (hair === 2) { blob([[-3.8, 0], [-3, 4.4], [0, 5.4], [3, 4.4], [3.8, 0], [0, 2]], 18); blob([[1.6, 4.6], [2.6, 7.4], [5, 7], [4.8, 4.4]], 10); }
    if (hair === 3) blob([[-4, -0.6], [-3.6, 4.4], [-1, 5.8], [3, 5], [4.2, 1], [3.4, -1], [2.6, 1.6], [-2, 2.4]], 20);
    if (hair === 4) blob([[-4.2, 2.2], [-3, 5], [0, 5.8], [3, 5], [4.2, 2.2], [6.6, 1.8], [6.4, 1], [-4, 1.2]], 18);
  };
  const all = [[31, 23.5, 0.98, 0, 0], [46.4, 13.2, 0.88, -0.2, 1], [16.6, 13.4, 0.9, -0.14, 3], [38.5, 14, 0.93, 0.08, 4], [7, 14.5, 0.95, 0.1, 1], [24.4, 11.6, 0.78, 0.12, 2]]; // the first leaves last
  const cell = (i, draw) => { g.save(); g.translate((i % 3) * 51, (2 - Math.floor(i / 3)) * 36); path(g, [[0, 0], [51, 0], [51, 36], [0, 36]]); g.clip(); draw(); g.restore(); };
  g.fillStyle = "#000"; g.fillRect(0, 0, 153, 108);
  all.forEach((p, i) => cell(i, () => who(...p)));
  cell(6, () => who(40, 27, 1, 0.05, 3)); // he, before he goes
  const cups = [11.6, 20.4, 34.4, 42.6];
  cell(7, () => { g.fillStyle = "#f00"; g.fillRect(0, 0, 51, 2.4); for (const x of cups) { path(g, [[x - 1.5, 2], [x - 1.7, 5], [x + 1.7, 5], [x + 1.5, 2]]); g.fillStyle = "#f00"; g.fill(); line(g, curve([[x + 1.5, 4.6], [x + 3, 4], [x + 1.6, 2.8]], 5), 0.3, "#f00"); } });
  cell(8, () => { for (const x of cups) line(g, curve([[x, 6], [x + 0.9, 8], [x - 0.6, 10], [x + 0.5, 12.6]], 10), (q) => 0.3 * lift(q), "#f00"); });
}
/** One more drift, 76 px wide, or so it looks: a small house is under it, its window in the blue. */
function hut(g) {
  const fill = (p, c) => { path(g, p); g.closePath(); g.fillStyle = c; g.fill(); };
  const back = curve([[-49, -13], [-42, -5], [-29, 9], [-15, 21.6], [-1, 26.4], [12, 25.4], [22, 19.6], [31, 13], [40, 9], [49, 7]], 44), foot = curve([[49, 7], [36, 3.4], [25, -2], [12, -3], [0, -6.4], [-13, -6], [-25, -10.4], [-38, -10.6], [-49, -13]], 30), all = [...back, ...foot];
  path(g, all); g.closePath(); g.strokeStyle = RIM; g.lineWidth = 3; g.lineJoin = "round"; g.stroke(); fill(all, BODY);
  line(g, back, (k) => (0.3 + 0.45 * k) * lift(k));
  // the pipe of a stove, nearly under
  fill([[10, 22], [14, 20], [14, 30], [10, 30]], BODY); line(g, [[10, 24.6], [10, 29.6]], 0.45); line(g, [[14, 23], [14, 29.6]], 0.8); for (let i = 0; i < 4; i++) line(g, [[11.4, 24.6 + i * 1.6], [14, 24.6 + i * 1.6]], 0.36); fill(curve([[8.6, 29.6], [10, 32], [12.4, 32.6], [14.8, 31.6], [15.4, 29.6], [8.6, 29.6]], 14), BODY); line(g, [[8.8, 29.6], [15.2, 29.6]], 0.4); line(g, curve([[8.8, 29.8], [10, 32], [12.4, 32.6], [14.8, 31.6], [15.3, 29.8]], 10), 0.32);
  // the slope away from the light, and the wind's edge along the top
  for (let i = 0; i < 30; i++) { const k = 0.52 + 0.46 * (i + 0.5) / 30, a = spline(back, k), h = (7 + 13 * chance(i * 2.3)) * (0.35 + 0.65 * Math.sin((k - 0.5) * 6.2)); if (a[1] > 0) line(g, curve([[a[0] - 0.8, a[1] - 1], [a[0] - 1.6 - h * 0.1, a[1] - 1 - h * 0.5], [a[0] - 3.2 - h * 0.3, Math.max(-3, a[1] - 1 - h)]], 6), (q) => (0.34 + 0.25 * k) * lift(q)); }
  for (let i = 0; i < 12; i++) { const y = -8 + i * 2.3, x = -44 + i * 2.5; line(g, curve([[x + 3, y], [x + 11, y + 1.2], [x + 17 + 8 * chance(i), y + 0.3]], 6), (q) => 0.36 * lift(q)); }
  line(g, curve([[-22, 16], [-8, 21.4], [8, 20.4], [22, 11.6]], 14), (k) => 0.42 * lift(k));
  // the window, deep in it
  const hole = curve([[-14, 1.4], [-14.6, 8], [-13, 15.8], [-4, 18], [6, 17.4], [9.6, 13.6], [10, 7], [9, 1.2], [-3, 0.2], [-14, 1.4]], 30);
  fill(hole, "#0ff");
}

export default function ({ THREE, kit }) {
  const song = kit.song, lines = song.lines, end = Math.max(8, song.duration), hash = kit.hash, smooth = kit.ease.smooth;
  const pigments = { ink: INK_, paper: PAPER_, amber: AMBER_ };

  // ---- when things happen: everything hangs on the lines and the refrains
  const CHORUS = song.sections.filter((x) => x.kind === "chorus").map((x) => [x.start, x.end]), some = CHORUS.length > 0;
  const first = some ? CHORUS[0] : [end * 0.34, end * 0.48], last = CHORUS.length > 1 ? CHORUS[CHORUS.length - 1] : [end * 0.73, end * 0.87], N = lines.length;
  const verse = lines.filter((l) => l.start < first[0] - 0.5);
  const T0 = Math.min(3, end * 0.03), STOP = N > 1 && lines[N - 2].end > end * 0.6 && lines[N - 2].end < end * 0.9 ? lines[N - 2].end : end * 0.84, ON = Math.max(STOP + 2.2, Math.min(end * 0.89, (N ? lines[N - 1].end : 0) + 1)), LIT = end - clamp(end * 0.03, 5, 7), GONE = LIT - 1.4;
  const leaving = Array.from({ length: 6 }, (_, i) => (verse.length > 1 ? verse[Math.min(verse.length - 2, Math.floor((i * (verse.length - 1)) / 6))].start + (verse.length < 7 ? (i % 2) * 1.4 : 0) : first[0] * (0.36 + 0.09 * i)));
  const CURTAIN = verse.length ? verse[verse.length - 1].start : first[0] * 0.93;
  const out = LAMPS.map((_, i) => (i <= BIG ? mix(first[0], first[1], 0.06 + 0.14 * i) : mix(last[0], last[1], 0.05 + 0.13 * (i - BIG - 1)))), PORCH = first[0] - 0.6;
  const flame = (t, at, i) => { if (t > at + 0.7) return 0; const w = clamp((t - at + 3) / 3), f = Math.sin(t * 23 + i * 5) * Math.sin(t * 9.1 + i) * 0.5 + 0.5; return (1 - 0.55 * w * f) * (1 - ease((t - at) / 0.6)); };

  // ---- his walk: so many steps for the round, each a push and a rest; then he stops, and goes straight on, off the edge
  const STEPS = Math.round(clamp((STOP - T0) / 2.3, 56, 84)), beat = (STOP - T0) / STEPS, share = Math.min(1, 1.55 / beat), MORE = Math.round(clamp((GONE - ON) / 1.25, 5, 17)), REACH = 0.47, AWAY = -21 * DEG, OFF = [Math.cos(AWAY), -Math.sin(AWAY)];
  const tread = (x, n, k) => { if (x <= 0) return 0; if (x >= n) return n; const i = Math.floor(x); return i + ease(clamp((x - i) / k)) * 0.86 + 0.14 * (x - i); };
  const stand = { X: wayR(BACK) * Math.sin(BACK), Z: 1 + wayR(BACK) * Math.cos(BACK) };
  const steps = (t) => [tread((t - T0) / beat, STEPS, share), tread((t - ON) / ((GONE - ON) / MORE), MORE, 1)];
  const where = (n, m) => { if (m > 0) return { X: stand.X + OFF[0] * REACH * m / MORE, Z: stand.Z + OFF[1] * REACH * m / MORE, way: AWAY * ease(m / 2), long: REACH / MORE }; const a = mix(FROM, BACK, n / STEPS), r = wayR(a); return { X: r * Math.sin(a), Z: 1 + r * Math.cos(a), way: a, long: (r * (BACK - FROM)) / STEPS }; };

  // ---- what lies on the road: long drifts from the wind, two old wheel ruts. The strokes take their dark from it.
  const cell = (x, y) => chance(x * 17.13 + y * 57.7), value = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = ease(x - i), v = ease(y - j); return mix(mix(cell(i, j), cell(i + 1, j), u), mix(cell(i, j + 1), cell(i + 1, j + 1), u), v); };
  const rut = (r, c) => Math.exp(-(((r - c) / 0.006) ** 2));
  const crest = (x, y) => (1 - Math.abs(2 * value(x, y) - 1)) ** 2; // drifts have sharp backs
  const height = (a, r) => {
    const X = r * Math.sin(a), Z = r * Math.cos(a), k = 0.004 * Math.sin(5 * a) + 0.003 * Math.sin(9 * a + 1), w = wayR(a);
    return 0.62 * crest(X * 4.2 + 7 + 1.5 * Z, Z * 7 + 3) + 0.36 * value(X * 10 + 1, Z * 21 + 9) + 0.05 * value(X * 34, Z * 60) - 0.09 * (rut(r, w - 0.03 + k) + rut(r, w + 0.026 + k)) - 7 * Math.max(0, r - outer(a) + 0.016) - 4 * Math.max(0, inner(a) + 0.014 - r);
  };
  const calm = (a, r) => { const d = Math.abs(((a / DEG + 720) % 360) - 180); return smooth((46 - d) / 16) * smooth((r - 0.385) / 0.02) * smooth((0.497 - r) / 0.012); }; // where the words will lie
  const front = (a) => smooth((58 - Math.abs(((a / DEG + 720) % 360) - 180)) / 16);
  const tone = (a, r) => {
    const X = r * Math.sin(a), Z = r * Math.cos(a), e = 0.014, X2 = X - e, Z2 = Z + e * 0.7;
    const up = height(Math.atan2(X2, Z2), Math.hypot(X2, Z2)) - height(a, r);
    return clamp((0.36 + up * 3.5) * (1 - 0.80 * calm(a, r)));
  };
  const SHEET = { w: 2304, h: 1296 };
  const place = (p, q, sag, width, dark, seed) => { const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1; return [(p[0] + q[0]) / 1920 + 0.5 - (dy / l) * sag / 960, (p[1] + q[1]) / 1080 + 0.5 + (dx / l) * sag / 540, Math.atan2(dy, dx), l / 540, width / 540, dark, clamp(0.5 - sag / (0.175 * l), 0, 1), seed]; };
  const NEEDLE = `fn mark(q: vec2f, tone: f32, seed: f32, load: f32) -> vec4f {
    let v = abs(q.y - 0.5) * 2.0;
    let lifted = sqrt(clamp(q.x * 14.0, 0.0, 1.0) * clamp((1.0 - q.x) * 4.0, 0.0, 1.0));
    let late = step(1.5, tone); let w = max(lifted * (0.3 + 0.7 * (tone - 2.0 * late)) * (0.82 + 0.36 * noise(vec2f(q.x * 7.0 + load * 40.0, load * 91.0))), 0.02);
    return vec4f(1.0, 1.0 - late, 1.0, clamp(1.0 - v / w, 0.0, 1.0)); // green is missing in the lines that come with the dark
  }`;
  const along = [], across = [];
  let seedling = 1;
  const luck = () => hash(seedling++ * 0.731);
  const bow = (p, q, c) => { const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1; return (-(c[0] - (p[0] + q[0]) / 2) * dy + (c[1] - (p[1] + q[1]) / 2) * dx) / l; };
  // round the road, in rows; where it narrows, every second row ends
  for (let L = 0; L <= 6; L++) for (let k = L ? 1 : 0; k <= 2 ** L; k += L ? 2 : 1) {
    for (let a = luck() * 0.2; a < TAU;) {
      const at = (b, j = 0) => { const lo = inner(b) + 0.004, hi = outer(b) - 0.003; return onRing(b, mix(lo, hi, k / 2 ** L) + j); };
      const e0 = onRing(a, RO), e1 = onRing(a, RI), fits = Math.hypot(e0[0] - e1[0], e0[1] - e1[1]) / 2 ** L / 2.9, s0 = at(a), s1 = at(a + 0.01), per = Math.hypot(s1[0] - s0[0], s1[1] - s0[1]) / 0.01;
      const long = Math.min(0.17, mix(26, 96, luck()) / per);
      if (fits > 1) {
        const j = (luck() - 0.5) * 0.0014, m = a + long / 2, dark = tone(m, mix(inner(m), outer(m), k / 2 ** L)) * Math.min(1, (fits - 1) * 3 + 0.2) * (0.75 + 0.5 * luck());
        if (dark > 0.06) { const p = at(a, j), q = at(a + long, j); along.push(place(p, q, bow(p, q, at(m, j)), 2.3, dark, luck())); }
      }
      a += long + mix(1.5, 4.5, luck()) / per;
    }
  }
  // across it, down the slopes, where it is dark
  for (let a = 0; a < TAU;) {
    const c = onRing(a, 0.4), d = onRing(a + 0.01, 0.4), per = Math.hypot(d[0] - c[0], d[1] - c[1]) / 0.01;
    let r = inner(a) + 0.004 * luck();
    while (r < outer(a) - 0.006) {
      const x = onRing(a, r), y = onRing(a, r + 0.01), pr = Math.hypot(y[0] - x[0], y[1] - x[1]) / 0.01, long = mix(9, 20, luck()) / pr, lean = 0.5 * long / 0.4, deep = tone(a + lean / 2, r + long / 2), dark = (deep - 0.42) * 1.7 * (1 - front(a)), late = (deep - 0.15) * 1.5 * (1 - calm(a, r));
      if (dark > 0.08 || late > 0.1) { const p = onRing(a, r), q = onRing(a + lean, Math.min(r + long, outer(a) - 0.003)); across.push(place(p, q, 0.3, 2.2, dark > 0.08 ? clamp(dark) : 2 + clamp(late), luck())); }
      r += long + 2 / pr;
    }
    a += 2.9 / per * (0.85 + 0.3 * luck());
  }
  const sheetA = kit.marks(along.length, (i) => along[i], { ...SHEET, mark: NEEDLE }), sheetB = kit.marks(across.length, (i) => across[i], { ...SHEET, mark: NEEDLE });
  sheetA.show(sheetA.n); sheetB.show(sheetB.n);

  // ---- the words: two strips that lie on the near side of the road, one for the line now, one for the line before
  const STRIP = { half: 56 * DEG, r0: 0.392, r1: 0.496, w: 1200, h: 136 }, LATIN = lines.filter((l) => /[A-Za-z]/.test(l.text)).length * 2 > lines.length;
  const face = (px) => `${LATIN ? "italic 600" : "600"} ${px}px Baskerville, "Hoefler Text", "Hiragino Mincho ProN", "Songti SC", "ThreeTunes Mincho", "Noto Serif CJK JP", serif`;
  // A line is set once, and written a few characters a frame while the other strip shows the line before it.
  const wides = new Map(), scratch = { g: null }, wideOf = (c) => { let v = wides.get(c); if (v === undefined) { scratch.g.font = face(100); wides.set(c, v = scratch.g.measureText(c).width / 100); } return v; };
  const set = (l) => {
    const wide = (cs, px) => cs.reduce((a, c) => a + (wideOf(c.c) + 0.015) * px, 0), span = Math.max(0.05, l.end - l.start), one = wide(l.chars, 58);
    let rows = [l.chars], px = 58;
    if (one > 800) { // in two: at the comma, or at the space, nearest to the middle
      let best = -1, cost = 1e9, x = 0;
      l.chars.forEach((c, i) => { x += wideOf(c.c) * 58; const n = l.chars[i + 1]; if (!n || i > l.chars.length - 3) return; const comma = /[,、。;:?!…]/.test(c.c), gap = /\s/.test(n.c) || /\s/.test(c.c) || comma || !LATIN; if (!gap) return; const e = Math.abs(x / one - 0.5) * (comma ? 0.35 : 1) + (LATIN || comma || /\s/.test(c.c) ? 0 : 0.2); if (e < cost) { cost = e; best = i; } });
      if (best > 0) rows = [l.chars.slice(0, best + 1), l.chars.slice(best + 1)].map((r) => { while (r.length && /\s/.test(r[0].c)) r = r.slice(1); return r; });
    }
    if (rows.length > 1) px = 46;
    px = Math.min(px, px * 830 / Math.max(...rows.map((r) => wide(r, px))));
    return rows.flatMap((row, k) => {
      let x = (STRIP.w - wide(row, px)) / 2;
      const y = rows.length > 1 ? (k ? 119 : 54) : 90;
      return row.map((c) => { const w = wideOf(c.c) * px, a = (c.start - l.start) / span, q = { c: c.c, x, y, w, px, a, b: Math.max(a + 0.002, (c.end - l.start) / span) }; x += w + px * 0.015; return q; }).filter((q) => q.c.trim());
    });
  };
  const code = (v) => `rgb(255,${Math.round(10 + 240 * clamp(v))},0)`, SHARP = 2, TALLER = 1.42;
  const strip = () => {
    const s = { i: -1, todo: null, tex: null, g: null };
    s.tex = kit.canvas(STRIP.w, STRIP.h, (g, w, h) => { g.fillStyle = "#000"; g.fillRect(0, 0, w, h); }, SHARP);
    s.g = scratch.g = s.tex.image.getContext("2d");
    /** The strip is to hold line i; `now`: all of it at once (somebody jumped to it) */
    s.want = (i, now) => {
      const g = s.g;
      if (i !== s.i) { s.i = i; s.todo = set(lines[i]); g.setTransform(SHARP, 0, 0, SHARP, 0, 0); g.fillStyle = "#000"; g.fillRect(0, 0, STRIP.w, STRIP.h); if (!now) return; }
      if (!s.todo) return;
      g.textBaseline = "alphabetic"; g.textAlign = "left"; g.font = face(s.todo[0]?.px ?? 40);
      for (const q of s.todo.splice(0, now ? 999 : 3)) { // green: when it is sung
        const f = g.createLinearGradient(0, 0, q.w, 0);
        f.addColorStop(0, code(q.a)); f.addColorStop(1, code(q.b));
        g.setTransform(SHARP, 0, 0, SHARP * TALLER, q.x * SHARP, q.y * SHARP); g.fillStyle = f; g.fillText(q.c, 0, 0);
      }
      if (!s.todo.length) { s.todo = null; s.tex.needsUpdate = true; }
    };
    return s;
  };
  const strips = [strip(), strip()];
  for (const l of lines) for (const c of l.chars) wideOf(c.c); // (so that the face is there before the first word)

  // ---- title and artist, scratched into the frozen earth of the front edge
  const EDGE = { half: 0.5, w: 720, h: 40 };
  const serif = 'Baskerville, "Hiragino Mincho ProN", "Songti SC", "ThreeTunes Mincho", serif', split = { x: 0, k: 1, note: "" }, CLOCK = 150;
  const carve = (g, s, x, px, st) => { g.font = `${st} ${px}px ${serif}`; for (const c of s) { g.fillText(c, x, 27); x += g.measureText(c).width + px * 0.05; } return x; };
  const sign = kit.canvas(EDGE.w, EDGE.h, (g, w, h) => {
    g.fillStyle = "#000"; g.fillRect(0, 0, w, h); g.fillStyle = "#fff"; g.textBaseline = "alphabetic"; g.textAlign = "left";
    const long = (s, px, st) => { g.font = `${st} ${px}px ${serif}`; return [...s].reduce((a, c) => a + g.measureText(c).width + px * 0.05, 0); };
    const title = song.title || " ", artist = song.artist || "", k = Math.min(1, 520 / (long(title, 21, "600") + 16 + Math.max(90, long(artist, 15, "italic 600")))), x = (w - (long(title, 21 * k, "600") + 16 + long(artist, 15 * k, "italic 600"))) / 2;
    split.k = k; split.x = carve(g, title, x, 21 * k, "600") + 14; carve(g, artist, split.x, 15 * k, "italic 600");
  }, 2.5);
  const clock = kit.canvas(CLOCK, EDGE.h, (g, w, h) => { g.fillStyle = "#000"; g.fillRect(0, 0, w, h); g.fillStyle = "#fff"; g.textBaseline = "alphabetic"; g.textAlign = "left"; carve(g, split.note, 0.5, 15 * split.k, "italic 600"); }, 2);

  const flat = kit.layer();
  const v2 = (list) => `array<vec2f, ${list.length}>(${list.map((q) => `vec2f(${q[0].toFixed(4)}, ${q[1].toFixed(4)})`).join(", ")})`;
  const TRAILS = [[0.02, 1.296], [0.21, 1.462], [-0.16, 1.262], [0.115, 1.285], [-0.262, 1.428], [0.12, 1.489]];
  const RING = `
    const F = ${CAM.f}.0; const TOP = ${CAM.top}.0; const EH = ${CAM.h};
    fn tri(x: f32) -> f32 { return abs(fract(x) - 0.5) * 4.0 - 1.0; }
    fn raw(a: f32, s: f32) -> f32 { return 0.75 * sin(2.0 * a + s) + 0.62 * sin(5.0 * a + 2.1 * s) + 0.4 * sin(11.0 * a + 3.7 * s + sin(3.0 * a)) + 0.3 * tri(23.0 * a / TAU + s) * sin(4.0 * a + s) + 0.12 * tri(71.0 * a / TAU + 1.7 * s); }
    fn outer(a: f32) -> f32 { return ${RO} + 0.012 * raw(a, 1.3); }
    fn inner(a: f32) -> f32 { return ${RI} - 0.012 * raw(a, 4.1); }
    fn cut(d: f32, px: f32) -> f32 { return clamp(0.5 - d / px, 0.0, 1.0); }
    fn wayR(a: f32) -> f32 { return 0.379 + 0.042 * cos(a); }
    // how far a point is from the edge of a footprint, along and across in lengths of the road
    fn print(q: vec2f) -> f32 { let w = select(0.0038, 0.0031, q.x < -0.002); return length(vec2f(max(abs(q.x) - 0.0062, 0.0), q.y)) - w; }
    fn lamp(i: i32) -> f32 { return select(select(u.lit2[i - 8], u.lit1[i - 4], i < 8), u.lit0[i], i < 4); }
  `;
  const ground = kit.shade(flat, RING + `
    fn prints(g: vec2f, n: f32, m: f32) -> vec2f {
      // the round: which step would have trodden here
      var a = atan2(g.x, g.y - 1.0); a = select(a, a + TAU, a < ${(FROM - 0.12).toFixed(4)});
      let r = length(g - vec2f(0.0, 1.0)); let per = ${((BACK - FROM) / STEPS).toFixed(6)};
      let c = (a - ${FROM.toFixed(5)}) / per - 0.6; let k = round(c);
      let hand = select(1.0, -1.0, fract(k * 0.5) < 0.25);
      let q = vec2f((c - k) * per * r - 0.0028, r - wayR(a) - hand * 0.0044);
      let there = step(-0.5, k) * step(k + 0.05, n) * step(k, ${STEPS - 1}.0);
      // and the last ones, straight on
      let g2 = g - vec2f(${stand.X.toFixed(5)}, ${stand.Z.toFixed(5)}); let go2 = vec2f(${OFF.map((v) => v.toFixed(5)).join(", ")}); let c2 = dot(g2, go2) / ${(REACH / MORE).toFixed(6)} - 0.6; let k2 = round(c2); let h2 = select(1.0, -1.0, fract(k2 * 0.5) < 0.25);
      let q2 = vec2f((c2 - k2) * ${(REACH / MORE).toFixed(6)} - 0.0028, g2.x * go2.y - g2.y * go2.x - h2 * 0.0044);
      let there2 = step(-0.5, k2) * step(k2 + 0.05, m);
      let age = clamp((n - k) / ${STEPS}.0, 0.0, 1.0);
      let d1 = mix(1.0, print(q * (1.0 + 0.25 * age)), there); let d2 = mix(1.0, print(q2), there2);
      return vec2f(min(d1, d2), select(0.75 * age, 0.0, d2 < d1));
    }
    fn letters(t: vec4f, su: f32, front: f32, tail: f32, along: f32, grain: f32) -> vec2f {
      let there = step(along + 0.10 * (grain - 0.5), front * 1.12 - 0.06) * step(tail * 1.12 - 0.06, along + 0.10 * (grain - 0.5));
      let when = (t.g / max(t.r, 0.02) - 0.04) / 0.94;
      return vec2f(t.r * there, clamp((su - when) * 60.0, 0.0, 1.0));
    }
    fn paint(p: vec2f, uv0: vec2f) -> vec4f {
      let px = fwidth(p.x);
      // the ground under this pixel
      let up = EH + u.eye.y;
      let Z = F * up / max(TOP - p.y, 1.0); let X = p.x * Z / F + u.eye.x; let g = vec2f(X, Z);
      let v = vec2f(X, Z - 1.0); let r = length(v); let a = atan2(v.x, v.y); let s = F / Z / 1000.0;
      let q = vec2f(F * X / Z, TOP - F * EH / Z); // as drawn, whatever the eye does
      let top = inside(r - outer(a)) * inside(inner(a) - r);
      let quv = vec2f(q.x / 960.0 + 0.5, q.y / 540.0 + 0.5);
      let grain = noise(q * 0.9); let soft = noise(g * 55.0);

      // light: pools under the lamps, the wedge from the door, the window
      var light = 0.0; var wash = 0.0; var near_ = 0.0; var rays = 0.0;
      let posts = ${v2(LAMPS.map(([a, r]) => [(r - 0.056) * Math.sin(a), 1 + (r - 0.056) * Math.cos(a)]))};
      for (var i = 0; i < ${LAMPS.length}; i++) {
        let o = (g - posts[i]) * vec2f(1.0, 1.05); let d0 = length(o) / 0.066; let on = lamp(i);
        if (d0 > 3.5 || on <= 0.0) { continue; }
        let d = d0 + (soft - 0.5) * 0.16;
        light = max(light, on * (1.0 - smoothstep(0.2, 1.45, d))); near_ = max(near_, on * (1.0 - smoothstep(1.0, 3.4, d)));
        // rays, long and short, thinner as they go
        let ry = atan2(o.x, o.y) * 5.411; let rh = hash1(floor(ry) + f32(i) * 13.0); let rb = 1.02 + 0.10 * rh; let re = 1.24 + 0.55 * rh;
        rays = max(rays, on * cut(abs(fract(ry) - 0.5) / 5.411 * d0 * 0.066 - 0.00052 * clamp((re - d0) / (re - rb), 0.0, 1.0), px / (1000.0 * s)) * step(rb, d0) * step(d0, re));
        let e_ = 0.6 * px / (66.0 * s); let n2 = 0.10 * (noise(g * 90.0 + 7.0) - 0.5);
        wash = max(wash, on * (0.24 * (1.0 - smoothstep(1.0 - e_, 1.0 + e_, d)) + 0.22 * (1.0 - smoothstep(0.70 - e_, 0.70 + e_, d + n2)) + 0.24 * (1.0 - smoothstep(0.38 - e_, 0.38 + e_, d - n2)) + 0.07 * smoothstep(0.90, 1.0, d) * step(d, 1.0)));
      }
      let far = ${DOOR.Z} - Z;
      let wedge = (abs(X - ${DOOR.X} - 0.15 * far) - 0.017 * u.door - far * 0.36 * u.door) / 0.02 + (soft - 0.5) * 0.5;
      let w1 = u.door * step(-0.004, far) * step(far, 0.2) * (1.0 - smoothstep(-0.06, 0.06, wedge)); light = max(light, w1); wash = max(wash, w1 * (0.72 - 1.6 * far));
      let pane = (abs(X + 0.143 + 0.12 * far) - 0.05 - far * 0.18) / 0.02 + (soft - 0.5) * 0.6;
      let w2 = u.window * step(-0.004, far) * step(far, 0.2) * (1.0 - smoothstep(-0.06, 0.06, pane)) * step(0.10, abs(fract((X + 0.12 * far + 0.2) / (0.036 + 0.12 * far)) - 0.5) + 0.06); light = max(light, w2 * 0.8); wash = max(wash, w2 * (0.42 - 1.6 * far));
      let hf = ${(1 + HUT.r * Math.cos(HUT.a)).toFixed(4)} - Z; let hut = (abs(X - ${(HUT.r * Math.sin(HUT.a)).toFixed(4)} + 0.004 - 0.30 * hf) - 0.018 - hf * 0.34) / 0.02 + (soft - 0.5) * 0.4;
      let w3 = u.other * step(0.0, hf) * step(hf, 0.3) * step(X, 0.0) * (1.0 - smoothstep(-0.06, 0.06, hut)); light = max(light, w3); wash = max(wash, w3 * (0.95 - 2.6 * hf));

      // the hatching: thin where light falls, closing in where it is gone; blown snow runs over it
      let run = noise(vec2f(X * 9.0 + u.blow, Z * 95.0 + 3.0 * noise(vec2f(X * 6.0 + u.blow * 0.7, Z * 20.0))));
      let drift = smoothstep(0.62, 0.74, run) * u.gust;
      let th = 0.40 - 0.22 * u.night + 0.20 * near_ + 0.22 * light + 0.7 * drift; let aa = 0.62 * px;
      let one = smoothstep(max(th - aa, 0.03), th + aa, tex.one(quv).r); let cross_ = tex.two(quv); let two = smoothstep(max(th - aa + 0.06, 0.03), th + aa + 0.06, cross_.g);
      let tn = 1.25 - 1.02 * u.night + 0.75 * light + 0.5 * drift; let three = smoothstep(max(tn - aa, 0.03), tn + aa, cross_.r - cross_.g);
      var ink = max(max(one, max(two, three)), rays);

      // footprints: a wall in the shade, a wall in the light
      let sun = vec2f(-0.0026, 0.0030);
      let f0 = prints(g, u.steps.x, u.steps.y); let f1 = prints(g + sun * (1.0 - 0.6 * f0.y), u.steps.x, u.steps.y); let f2 = prints(g - sun * 0.7, u.steps.x, u.steps.y);
      let e = px / (1000.0 * s);
      let hole = cut(f0.x, e); let shade = hole * (1.0 - cut(f1.x, e)); let lip = (1.0 - hole) * cut(f2.x, e);
      ink = max(ink * (1.0 - max(hole, lip)), shade);
      // the others', each to an edge of the ring and no further
      let ends = ${v2(TRAILS)};
      for (var i = 0; i < 6; i++) {
        let o = vec2f(${DOOR.X}, ${DOOR.Z - 0.008}); let b = ends[i] - o; let l = length(b); let dir = b / l; let c = (g - o); let t = dot(c, dir); let k = floor(t / 0.0135);
        let side = select(1.0, -1.0, fract(k * 0.5) < 0.25);
        let d = length(vec2f((t - (k + 0.5) * 0.0135) * 0.62, dot(c, vec2f(-dir.y, dir.x)) - side * 0.0032 - 0.004 * sin(t * 40.0 + f32(i)))) - 0.0028 * (1.0 - 0.7 * u.filled);
        ink = max(ink, cut(d, e) * step(0.0, t) * step(t, l) * step(t / l + f32(i), u.left));
      }
      // where he stands the light is off the snow
      let foot = (g - u.foot) * vec2f(1.0, 1.0); let sh = length((foot - vec2f(0.010, 0.002)) / vec2f(0.030, 0.012));
      ink = max(ink, cut(abs(fract(q.y / 2.6 + 0.05 * q.x) - 0.5) * 2.6 - 0.75 * (1.15 - sh), px) * step(sh, 1.0) * u.here);

      var c = u.paper;
      c = mix(c, c * mix(vec3f(1.0), u.amber, 0.95), clamp(wash, 0.0, 1.0) * (0.92 + 0.16 * grain));
      c = c * (1.0 - 0.05 * smoothstep(0.55, 0.95, noise(q * 2.3)) );
      c = mix(c, u.ink, ink);

      // the words, pressed in
      let th0 = atan2(-v.x, -v.y); // from the front, to the left positive
      let suv = vec2f(0.5 - th0 / ${(2 * STRIP.half).toFixed(5)}, (${STRIP.r1} - r) / ${(STRIP.r1 - STRIP.r0).toFixed(4)});
      let on = step(0.0, suv.x) * step(suv.x, 1.0) * step(0.0, suv.y) * step(suv.y, 1.0) * step(0.0, -v.y);
      let sd = vec2f(-1.7, 2.3) / vec2f(${STRIP.w}.0, ${STRIP.h}.0);
      let A0 = letters(tex.wordsA(suv), u.a.x, u.a.y, u.a.z, suv.x, soft); let B0 = letters(tex.wordsB(suv), u.b.x, u.b.y, u.b.z, suv.x, soft);
      let A1 = letters(tex.wordsA(suv + sd), u.a.x, u.a.y, u.a.z, suv.x, soft); let B1 = letters(tex.wordsB(suv + sd), u.b.x, u.b.y, u.b.z, suv.x, soft);
      let A2 = letters(tex.wordsA(suv - sd), u.a.x, u.a.y, u.a.z, suv.x, soft); let B2 = letters(tex.wordsB(suv - sd), u.b.x, u.b.y, u.b.z, suv.x, soft);
      let w0 = select(B0, A0, A0.x > B0.x) * on; let wUp = max(A1.x, B1.x) * on; let wDn = max(A2.x, B2.x) * on;
      let ws = max(w0.x, max(wUp, wDn));
      let m0 = smoothstep(0.42, 0.58, w0.x + 0.16 * (grain - 0.5)); let wall = m0 * (1.0 - smoothstep(0.42, 0.58, wUp)); let edge = (1.0 - m0) * smoothstep(0.42, 0.58, wDn);
      let comb = cut(abs(fract(q.y / 2.3 - q.x * 0.06) - 0.5) * 2.3 - 0.36, px);
      c = mix(c, u.paper, clamp(max(smoothstep(0.2, 0.5, ws), 0.0), 0.0, 1.0));
      let grey = mix(u.paper, u.ink, 0.80);
      let pale = mix(mix(u.paper, u.ink, 0.27), grey, max(comb * 0.8, wall));
      c = mix(c, mix(pale, u.ink, w0.y), m0);
      c = mix(c, min(u.paper * 1.05, vec3f(1.0)), edge);

      // the broken edge: outside in front, inside at the back
      let dx = p.x / F; let dy = (p.y - TOP) / F; let A = 1.0 + dx * dx; let B = dx * u.eye.x - 1.0; let E = u.eye.x * u.eye.x + 1.0;
      var ro = ${RO}; var ri = ${RI}; var ao = 0.0; var ai = 0.0; var zo = 0.0; var zi = 0.0;
      for (var i = 0; i < 3; i++) {
        zo = (-B - sqrt(max(B * B - A * (E - ro * ro), 0.0))) / A; zi = (-B + sqrt(max(B * B - A * (E - ri * ri), 0.0))) / A;
        ao = atan2(dx * zo + u.eye.x, zo - 1.0); ai = atan2(dx * zi + u.eye.x, zi - 1.0); ro = outer(ao); ri = inner(ai);
      }
      let hito = step(0.0, B * B - A * (E - ro * ro)); let hiti = step(0.0, B * B - A * (E - ri * ri));
      let deepo = -(up + dy * zo); let deepi = -(up + dy * zi);
      let near = hito * step(0.0, deepo) * step(deepo, 0.08) * step(zo, select(0.71, 0.655, p.x < 0.0));
      let deep = mix(deepi, deepo, near); let w = mix(ai, ao, near); let zw = mix(zi, zo, near); let rw = mix(ri, ro, near); let sw = F / zw; let ew = px / sw;
      let arc = mix(ai, atan2(-sin(ao), -cos(ao)) + 9.0, near) * rw; // along the edge
      let j1 = noise(vec2f(arc * 34.0 + 5.0, near * 7.0)); let j2 = noise(vec2f(arc * 130.0, near * 3.0 + 1.0)); let j3 = noise(vec2f(arc * 11.0, 9.0 + near));
      // under the crust: earth, broken deep here and shallow there; ice and roots hang from it
      let crust = 0.0075 + 0.005 * j1 + 0.002 * j2;
      let bottom = 0.016 + 0.011 * j3 + 0.007 * j1 + 0.004 * abs(j2 * 2.0 - 1.0) + near * 0.008 * (1.0 - smoothstep(0.35, 0.6, abs(arc - 4.5)));
      let ci = arc * 62.0; let ice = 1.0 - abs(fract(ci) - 0.5) / 0.16; let hang = hash1(floor(ci) + 3.0 * near) * (1.0 - near * step(abs(arc - 4.5), 0.15)); let icicle = crust + 0.026 * hang * hang * clamp(ice, 0.0, 1.0);
      let there = max(hito * near, hiti * (1.0 - near) * step(0.0, deepi) * step(0.90, zi));
      let wall0 = there * step(0.0, deep); let earth = cut(deep - bottom, ew);
      // roots, thin, crooked
      let cr = arc * 20.0; let hr = hash1(floor(cr) * 1.7 + near); let root = cut(abs(fract(cr) - 0.5 - 0.10 * sin(deep * 190.0 + hr * 30.0) - 0.05 * sin(deep * 480.0 + hr * 9.0)) / 20.0 - 0.0011 * (1.0 - deep / (bottom + 0.018 * hr)), ew) * step(0.62, hr) * step(deep, bottom + 0.018 * hr) * step(zo * near, 0.69);
      let frozen = step(0.5, clamp(ice, 0.0, 1.0) + 0.45) * cut(deep - icicle, ew) * step(0.35, hang) * step(zo * near, 0.71);
      let wallA = wall0 * max(max(earth, root), frozen);
      // its lines: strata and scratches left white in the black, stones, a shaded crust
      let lay = deep * 330.0 + 2.2 * noise(vec2f(arc * 22.0, deep * 60.0)) + 0.8 * j2; let strat = smoothstep(0.30, 0.42, abs(fract(lay) - 0.5)) * step(0.45, noise(vec2f(arc * 60.0, floor(lay) * 3.1)));
      let vo = voronoi(vec2f(arc * 62.0, deep * 78.0 + 2.0)); let stone = step(0.80, vo.z) * (1.0 - smoothstep(0.28, 0.34, vo.x)); let stoneLit = stone * step(0.0, 0.16 - vo.x + 0.18 * sin(lay * 3.0));
      var cw = mix(u.ink, u.paper, clamp(strat * 0.62 * (1.0 - stone) + stoneLit * 0.8, 0.0, 1.0));
      let snowy = cut(deep - crust, ew); let under = smoothstep(0.35, 0.95, deep / crust);
      let cl = cut(abs(fract(deep * sw / 2.4 + 0.6 * j1) - 0.5) * 2.4 - 0.95 * under, px);
      cw = mix(cw, mix(u.paper, u.ink, cl), snowy);
      cw = mix(cw, mix(u.paper, u.ink, cut(abs(fract(ci) - 0.60) - 0.03, 0.06) * 0.9), frozen * (1.0 - snowy) );
      // what is scratched into it
      let suv2 = vec2f(0.5 - (atan2(-sin(ao), -cos(ao))) / ${(2 * EDGE.half).toFixed(3)}, 1.0 - (deepo - 0.0085) / 0.0265);
      let e2 = vec2f(0.002, 0.03); let k2_ = vec2f(${(EDGE.w / CLOCK).toFixed(4)}, 1.0); let x2 = vec2f(${(split.x / EDGE.w).toFixed(5)}, 0.0); let timed = u.timed * step(x2.x - 0.006, suv2.x);
      let s0_ = mix(tex.sign(suv2).r, tex.clock(clamp((suv2 - x2) * k2_, vec2f(0.0), vec2f(1.0))).r, timed);
      let s1_ = mix(tex.sign(suv2 + e2).r + tex.sign(suv2 - e2).r, tex.clock(clamp((suv2 + e2 - x2) * k2_, vec2f(0.0), vec2f(1.0))).r + tex.clock(clamp((suv2 - e2 - x2) * k2_, vec2f(0.0), vec2f(1.0))).r, timed);
      let cutIn = s0_ * near * step(0.0, suv2.x) * step(suv2.x, 1.0) * step(0.0, suv2.y) * step(suv2.y, 1.0);
      cw = mix(cw, u.ink, near * smoothstep(0.02, 0.3, s1_) * (1.0 - snowy) * step(0.0, suv2.y) * step(suv2.y, 1.0));
      cw = mix(cw, u.paper, smoothstep(0.35, 0.65, cutIn + 0.25 * (grain - 0.5)) * near);

      var o = vec4f(mix(cw, c, top), max(top, wallA));
      return o;
    }`, { uniforms: { ...pigments, eye: [0, 0], lit0: [1, 1, 1, 1], lit1: [1, 1, 1, 1], lit2: [1, 1, 1, 1], door: 0, window: 1, other: 0, night: 0, timed: 0, blow: 0, gust: 0, steps: [0, 0], left: 0, filled: 0, foot: [0, 1], here: 0, a: [0, 0, 1], b: [0, 0, 1] }, textures: { one: sheetA.texture, two: sheetB.texture, wordsA: strips[0].tex, wordsB: strips[1].tex, sign, clock } });

  // ---- the lamps on their posts
  const posts = LAMPS.map(([a, r], i) => {
    const big = i === BIG, m = kit.shade(flat, `
      fn cut(d: f32, px: f32) -> f32 { return clamp(0.5 - d / px, 0.0, 1.0); }
      fn paint(p0: vec2f, uv: vec2f) -> vec4f {
        let p = p0 + vec2f(-16.0, 66.0); let px = fwidth(p.x);
        let R = u.globe; let arm = vec2f(-R - 7.0, 148.0); let c = arm + vec2f(sin(u.swing), -cos(u.swing)) * (R + 5.0); let q = p - c; let d = length(q) - R;
        let wob = 0.5 * (noise(p * 0.13) - 0.5);
        // the post, its arm, a brace, the hook
        let post = max(abs(p.x + wob) - mix(2.3, 1.5, p.y / 150.0), max(-p.y, p.y - 153.0));
        let foot = max(abs(p.x) - 3.4, max(-p.y, p.y - 11.0));
        let curl = abs(length(p - vec2f(-9.0, 141.0)) - 9.0) - 0.7; let brace = max(curl, max(p.x, -(p.x + 9.0) * 1.0 + (p.y - 141.0) * -1.0));
        let rail = sdSegment(p, vec2f(0.0, 149.0), arm + vec2f(-2.0, 0.5)) - 1.2; let hook = sdSegment(p, arm, c + (arm - c) * (R / length(arm - c))) - 0.8;
        let cap = max(abs(q.x) - (R * 0.62 - (q.y - R * 0.86) * 0.9), max(R * 0.80 - q.y, q.y - R * 0.86 - R * 0.34));
        let iron = min(min(min(post, foot), min(rail, hook)), min(cap, brace));
        // snow on whatever is level, and a rim of paper around all of it
        let snow = min(min(sdSegment(p, vec2f(-1.0, 151.4), arm + vec2f(-1.0, 2.6)) - 1.7, length((p - vec2f(0.3, 154.0)) * vec2f(0.8, 1.0)) - 2.9), length((p - vec2f(0.0, 0.5)) * vec2f(0.32, 1.0)) - 3.6);
        let a = max(cut(min(min(iron, d) - 1.5 / u.size, snow), px), 0.0);
        var col = u.paper;
        col = mix(col, u.ink, cut(iron, px));
        col = mix(col, u.paper, cut(max(abs(p.x + wob + 0.75) - 0.36 * clamp((p.y - 12.0) / 30.0, 0.0, 1.0) * clamp((147.0 - p.y) / 60.0, 0.0, 1.0), max(12.0 - p.y, p.y - 147.0)), px));
        col = mix(col, u.paper, cut(snow, px));
        // the glass: a wash of light, or hatching
        let n = q / R; let glow = clamp(u.lit, 0.0, 1.0);
        var glass = mix(vec3f(1.0, 0.985, 0.93), u.amber, clamp(0.30 + 0.62 * smoothstep(0.35, 1.0, length(n)) + 0.18 * (noise(q * 0.5) - 0.5), 0.0, 1.0));
        let step_ = 2.5 / u.size; let rnd = sqrt(max(1.0 - dot(n, n), 0.0));
        let h1 = abs(fract((q.y + 0.35 * q.x + rnd * 2.0) / step_) - 0.5) * step_ - step_ * (0.20 + 0.20 * smoothstep(-0.7, 0.8, n.x - n.y)); let h2 = abs(fract((q.x - 0.5 * q.y) / step_) - 0.5) * step_ - step_ * 0.34 * smoothstep(-0.1, 1.0, n.x - n.y);
        let blind = mix(u.paper, u.ink, max(cut(h1, px), cut(h2, px)) * (1.0 - cut(length(n + vec2f(0.45, -0.45)) - 0.17, px)));
        glass = mix(blind, glass, glow);
        // the sign in the big one
        let tri = max(dot(q - vec2f(R * 0.40, 0.0), vec2f(0.5, 0.866)), max(dot(q - vec2f(R * 0.40, 0.0), vec2f(0.5, -0.866)), -q.x - R * 0.26)); let bars = sdBox(vec2f(abs(q.x) - R * 0.21, q.y), vec2f(R * 0.105, R * 0.36), 0.4);
        let mark = mix(tri, bars, u.playing) + 0.5 * (noise(q * 0.9) - 0.5) - u.hover * 0.7;
        let halo = cut(mark - 2.2, px) * u.big; glass = mix(glass, mix(u.ink, glass, glow), halo); glass = mix(glass, mix(u.paper, u.ink, glow), cut(mark, px) * u.big);
        col = mix(col, glass, cut(d, px)); col = mix(col, u.ink, cut(abs(d) - (0.55 + 0.35 * u.hover * u.big) / u.size, px)); col = mix(col, u.ink, cut(cap, px)); 
        return vec4f(col, a);
      }`, { w: 110, h: 190, uniforms: { ...pigments, globe: big ? 22.5 : 8.2, swing: 0, lit: 1, size: 1, big: big ? 1 : 0, playing: 0, hover: 0 } });
    return { m, a, r, big };
  });

  // ---- the air: flakes; and in the refrains snow and sparks of the lamps, torn off the road in long flat streams to the left
  const FLOWS = [[-60, 150, 5, 32, -454, 206, 1], [285, 128, -10, 24, -436, 236, 2], [255, 84, 16, 28, -456, 122, 4], [225, 14, 14, 20, -300, 44, 5], [-270, 92, 4, 26, -460, 150, 6]];
  const air = kit.shade(flat, `
    fn cut(d: f32, px: f32) -> f32 { return clamp(0.5 - d / px, 0.0, 1.0); }
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let px = fwidth(p.x); var white = 0.0; var dark = 0.0; var fire = 0.0;
      if (max(u.gale, u.tear) > 0.002) {
        let f0 = array<vec4f, ${FLOWS.length}>(${FLOWS.map((f) => `vec4f(${f.slice(0, 4).map((v) => v.toFixed(1)).join(", ")})`).join(", ")});
        let f1 = array<vec3f, ${FLOWS.length}>(${FLOWS.map((f) => `vec3f(${f.slice(4).map((v) => v.toFixed(1)).join(", ")})`).join(", ")});
        for (var i = 0; i < ${FLOWS.length}; i++) {
          let gale = max(u.gale, select(0.0, u.tear, i == 0)); if (gale < 0.002) { continue; } let a = f0[i]; let b = f1[i]; let span = a.x - b.x; let k = (a.x - p.x) / span; // 0 where it is torn off, 1 where it ends
          if (k < 0.0 || k > 1.0) { continue; }
          let mid = mix(a.y, b.y, k * k * (1.6 - 0.6 * k)) + a.z * sin(k * 4.0 + b.z) + (3.0 + 7.0 * k) * sin(p.x * 0.013 + u.t * 1.7 + b.z * 2.0);
          let wide = a.w * (0.55 + 0.75 * k); let v = (p.y - mid) / wide;
          if (abs(v) > 1.0) { continue; }
          let rows = floor(a.w * 0.62); let y = (v * 0.5 + 0.5) * rows + 0.42 * sin(p.x * 0.021 + u.t * 2.0); let row = floor(y); let h = hash1(row * 7.3 + b.z * 31.0); let h2 = hash1(row * 3.1 + b.z * 17.0);
          let len = mix(80.0, 240.0, h); let x = (p.x + u.t * mix(170.0, 330.0, h2)) / len + h * 9.0; let no = floor(x); let e = hash1(no * 1.9 + row * 5.7 + b.z);
          let in_ = fract(x); let from_ = 0.22 * h2 * min(1.0, 200.0 / span); let to_ = gale * (1.12 - 0.30 * abs(v)) - 0.30 * hash1(row * 11.0 + b.z);
          if (e > (0.26 + 0.62 * gale) * (1.0 - 0.45 * v * v) || k < from_ || k > to_) { continue; }
          let taper = smoothstep(0.0, 0.16, in_) * pow(1.0 - in_, 0.7) * smoothstep(0.0, 0.05, k - from_) * smoothstep(0.0, 0.16, to_ - k) * (1.0 - smoothstep(0.86, 1.0, k));
          let pitch = 2.0 * wide / rows; let dy = (fract(y) - 0.5) * pitch; let hw = hash1(no * 5.1 + row); let w = min(0.32 + 1.15 * hw * hw * hw, 0.34 * pitch) * taper * (0.75 + 0.45 * gale); let on = step(0.10, taper);
          white = max(white, cut(abs(dy) - w - 0.5 * taper, px) * on); dark = max(dark, cut(abs(dy + w + 0.12) - 0.34 * taper, px) * on);
          fire = max(fire, cut(abs(dy) - w, px) * on * step(1.0 - 0.30 * u.fire * (1.0 - 0.7 * k), hash1(no * 4.7 + row * 2.3 + b.z * 3.0)));
          // what is torn off with it
          let cell = floor(vec2f((p.x + u.t * 210.0) / 17.0, (p.y - mid) / 9.0 + 40.0)); let fh = hash1(cell.x * 3.7 + cell.y * 19.1); let fp = fract(vec2f((p.x + u.t * 210.0) / 17.0, (p.y - mid) / 9.0 + 40.0)) * vec2f(17.0, 9.0) - vec2f(4.0 + 9.0 * fh, 3.0 + 3.0 * hash1(fh * 77.0));
          let fr = (0.5 + 1.1 * fh) * step(fh, 0.40) * smoothstep(0.0, 0.1, to_ - k) * (1.0 - smoothstep(0.9, 1.0, k)) * 2.0; let fd = length(fp * vec2f(0.62, 1.0)) - fr;
          white = max(white, cut(fd - 0.5, px) * step(0.2, fr)); dark = max(dark, cut(abs(fd) - 0.30 * (1.0 - smoothstep(-1.0, 1.0, (fp.y - 0.4 * fp.x) / fr)), px) * step(0.2, fr));
        }
      }
      // flakes, near and far
      for (var i = 0; i < 2; i++) {
        let size = select(88.0, 53.0, i == 1); let q = p + vec2f(u.fall.x, u.fall.y) * select(1.0, 0.66, i == 1) + vec2f(f32(i) * 31.0, 0.0); let c = floor(q / size); let h = vec2f(hash1(c.x * 13.7 + c.y * 57.1 + f32(i)), hash1(c.x * 41.3 + c.y * 7.9 + f32(i)));
        let o = (0.2 + 0.6 * h + 0.10 * vec2f(sin(u.t * 0.9 + h.x * 40.0), 0.0)) * size; let at = (c * size + o) - (q - p);
        let lim = 1.0 - smoothstep(0.55, 0.98, max(abs(at.x / 452.0), abs((at.y - 6.0) / 236.0))); let r = select(2.3, 1.45, i == 1) * (0.7 + 0.6 * h.y) * smoothstep(0.0, 0.3, lim) * step(h.x, 0.62);
        let z = q - c * size - o; let d = length(z * vec2f(1.0, 1.0 + 0.3 * h.x)) - r * (1.0 + 0.13 * sin(atan2(z.y, z.x) * 3.0 + h.x * 30.0)); let on = step(0.2, r);
        white = max(white, cut(d - 0.75, px) * on); dark = max(dark, cut(abs(d - 0.2) - 0.42 * smoothstep(-0.9, 0.9, (z.x - z.y) / r), px) * on);
      }
      var c = mix(u.paper, u.ink, dark * (1.0 - fire)); c = mix(c, mix(u.amber, vec3f(1.0, 0.9, 0.62), 0.25), fire);
      return vec4f(c, max(white, max(dark, fire)));
    }`, { uniforms: { ...pigments, t: 0, gale: 0, tear: 0, fire: 0, fall: [0, 0] } });

  // ---- the café, the drift, and he
  const FRONT = (lost) => mix(194, -106, lost);
  const PIC = { w: 176, h: 146 }, drawing = (w, h, at, draw, density) => kit.canvas(w, h, (g) => { g.save(); g.translate(at[0], h - at[1]); g.scale(1, -1); draw(g); g.restore(); }, density);
  const houseTex = drawing(PIC.w, PIC.h, [106, 10], house, 4), hutTex = drawing(108, 60, [54, 18], hut, 4);
  const inside = { n: 6, up: 1, drawn: 0 }, roomTex = drawing(153, 108, [0, 0], room, 6);
  const SOLID = `
    fn solid(t: vec4f) -> vec3f { return vec3f(smoothstep(0.30, 0.70, t.r), smoothstep(0.12, 0.30, t.g), smoothstep(0.35, 0.65, t.b)); }`;
  const TORN = `
    // which board a point is on, counted in px of height: along the walls they run with the perspective; the chimney goes with the roof under it
    fn boards(q: vec2f) -> f32 {
      let ul = clamp((-14.0 - q.x) / 76.0, 0.0, 1.0); let ur = clamp((q.x - 16.0) / 40.0, 0.0, 1.0); let k = 0.05 * ul + 0.06 * ur;
      return min((q.y - 169.0 * k) / (1.0 - k), 110.0);
    }
    // how far to the right it still stands: slanting, and frayed, deeper from board to board
    fn tornAt(y: f32, front: f32) -> f32 {
      let row = floor(y / 1.9); let few = floor(y / 5.7);
      let fray = select(9.0 * hash1(row * 3.7 + 2.0) + 7.0 * hash1(few * 5.1), 13.0 * noise(vec2f(y * 0.33, 5.0)) + 4.0 * noise(vec2f(y * 1.3, 9.0)), y > 79.0);
      return front - 0.92 * y - fray + 7.0 * sin(y * 0.055 + 1.0);
    }`;
  const cafe = kit.shade(flat, SOLID + TORN + `
    fn cut_(d: f32, px: f32) -> f32 { return clamp(0.5 - d / px, 0.0, 1.0); }
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let q = p + vec2f(${PIC.w / 2}.0 - 106.0, ${PIC.h / 2}.0 - 10.0); let px = fwidth(p.x);
      let t = solid(tex.pic(uv)); let g1 = noise(q * 0.45);
      // the window: a wash of amber, people in front of it, or the curtain
      let u1 = (-14.0 - q.x) / 76.0; let y1 = (q.y - 169.0 * 0.05 * u1) / (1.0 - 0.05 * u1); let w = vec2f(1.0 - (u1 - 0.1) / 0.78, (y1 - 25.0) / 36.0);
      let win = step(0.0, w.x) * step(w.x, 1.0) * step(0.0, w.y) * step(w.y, 1.0);
      var sil = 0.0;
      for (var i = 0; i < 9; i++) {
        let c = w - vec2f(select(0.0, 0.176 * (1.0 - u.sit2.z), i == 6), 0.0); let here = step(0.0, c.x) * step(c.x, 1.0);
        let much = select(select(select(1.0, u.sit2.w, i == 8), u.sit2.z, i == 6), select(u.sit1[i & 3], u.sit2[i & 1], i > 3), i < 6);
        sil = max(sil, tex.room((vec2f(f32(i % 3), f32(2 - i / 3)) + clamp(c, vec2f(0.006), vec2f(0.994))) / 3.0).r * here * much);
      }
      // the curtain comes from both sides
      let half_ = 0.51 * u.drawn; let cx = min(w.x, 1.0 - w.x); let cur = step(cx, half_) * step(0.001, u.drawn); let fx = cx / max(half_, 0.001) * 9.0 + 0.10 * sin(w.y * 3.0 + floor(cx / max(half_, 0.001) * 9.0));
      sil = mix(sil, cut_(abs(fract(fx) - 0.5) * half_ * 5.67 - 0.28 - 0.2 * step(0.5, fract(fx * 0.5)), px), cur);
      let rim = min(min(w.x, 1.0 - w.x) * 59.0, min(w.y, 1.0 - w.y) * 36.0);
      var lamp = mix(vec3f(1.0, 0.95, 0.80), u.amber, clamp(0.36 + 0.4 * (1.0 - smoothstep(0.0, 6.0, rim)) * win + 0.3 * (g1 - 0.5) + 0.22 * (1.0 - smoothstep(0.0, 0.7, w.y)) * win, 0.0, 1.0));
      lamp = mix(lamp, mix(u.amber, u.paper, 0.18), cur * win);
      var room = mix(mix(u.paper, u.ink, 0.86), lamp, u.glow);
      room = mix(room, u.ink, smoothstep(0.35, 0.65, sil) * win * mix(0.5, 1.0, u.glow));
      let porch = step(length(q - vec2f(1.0, 72.0)), 3.6);
      var c = mix(u.paper, u.ink, t.x);
      c = mix(c, mix(room, mix(mix(u.paper, u.ink, 0.6), mix(vec3f(1.0, 0.97, 0.85), u.amber, 0.45), u.porch), porch), t.z * (1.0 - t.x));
      // the door swings in, and there is the light
      let ox = -9.0 + 20.0 * u.door; let gap = step(-9.0, q.x) * step(q.x, ox) * step(0.8, q.y) * step(q.y, 67.0) * step(0.02, u.door);
      c = mix(c, mix(vec3f(1.0, 0.95, 0.78), u.amber, 0.30 + 0.3 * g1 + 0.3 * (1.0 - smoothstep(0.0, 40.0, q.y))), gap);
      c = mix(c, u.ink, gap * step(ox - 1.3, q.x));
      // the wind tears it off, from the upper right to the lower left, board by board
      let steps_ = step(-12.5, q.x) * step(q.x, 15.5) * step(q.y, 0.9);
      let far_ = tornAt(boards(q), u.front) - q.x; let left = cut_(-far_, px);
      let loose = clamp(1.0 - far_ / 26.0, 0.0, 1.0) * step(0.001, u.lost) * (1.0 - steps_); // near the edge its lines come off first
      c = mix(c, u.paper, step(noise(vec2f(q.x * 0.16, boards(q) * 0.75 + 20.0)) + 0.12, loose * 0.85) * t.x);
      c = mix(c, u.ink, cut_(abs(far_ - 0.7) - 0.36, px) * step(0.34, noise(vec2f(3.0, q.y * 0.55))) * step(0.001, u.lost) * (1.0 - steps_));
      let top = 7.0 * exp(-pow((q.x + 34.0) / 30.0, 2.0)) + 4.4 * exp(-pow((q.x - 34.0) / 17.0, 2.0)) - 2.0 + 0.8 * noise(vec2f(q.x * 0.2, 1.0)); let bank = cut_(q.y - top * smoothstep(0.3, 0.8, u.lost) + 4.0 * (1.0 - smoothstep(0.3, 0.8, u.lost)), px) * step(-5.0, q.y) * step(abs(q.x + 16.0), 82.0) * step(0.3, u.lost);
      let curl = cut_(abs(q.y - top) - 0.42, px) * step(noise(vec2f(q.x * 0.11, 4.0)), 0.66) + cut_(abs(fract((q.y + 0.25 * q.x) / 2.5) - 0.5) * 2.5 - 0.42 * smoothstep(-20.0, 20.0, q.x + 34.0 - 60.0 * step(6.0, q.x)), px) * step(q.y, top - 1.0) * step(0.45, noise(vec2f(q.x * 0.14, q.y * 0.3)));
      c = mix(c, mix(u.paper, u.ink, clamp(curl, 0.0, 1.0)), bank * (1.0 - steps_));
      return vec4f(c, max(t.y * max(left, steps_), bank));
    }`, { ...PIC, uniforms: { ...pigments, glow: 1, porch: 1, door: 0, lost: 0, front: 999, sit1: [1, 1, 1, 1], sit2: [1, 1, 1, 1], drawn: 0 }, textures: { pic: houseTex, room: roomTex } });
  // what comes off it: boards, single strokes, snow of the roof; away to the left with the wind
  const BITS = { w: 400, h: 150, x: 330, y: 8 };
  const bits = kit.shade(flat, TORN + `
    fn cut_(d: f32, px: f32) -> f32 { return clamp(0.5 - d / px, 0.0, 1.0); }
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let q = p + vec2f(${BITS.w / 2}.0 - ${BITS.x}.0, ${BITS.h / 2}.0 - ${BITS.y}.0); let px = fwidth(p.x); var white = 0.0; var dark = 0.0;
      for (var i = 0; i < 34; i++) {
        let fi = f32(i); let life = 2.2 + 1.8 * hash1(fi * 3.3); let turn = u.t / life + hash1(fi * 7.7); let no = floor(turn); let a = fract(turn);
        let h1 = hash1(no * 3.1 + fi * 17.3); let h2 = hash1(no * 5.3 + fi * 11.9); let h3 = hash1(no * 1.7 + fi * 23.1);
        let y0 = 2.0 + 109.0 * h1; let x0 = tornAt(y0, u.front + u.rate * a * life);
        let roof = step(79.0, y0); let lo = mix(-88.0, -92.0 + 0.72 * max(y0 - 84.0, 0.0), roof); let hi = mix(56.0, 60.0 - 0.6 * max(y0 - 90.0, 0.0), roof);
        if (x0 < lo || x0 > hi || a < 0.02) { continue; }
        let go = pow(a, 1.45); let c = vec2f(x0 - 2.0 - (110.0 + 130.0 * h2) * go, y0 + mix(26.0, -3.0, h1) * go + 5.0 * sin(a * 9.0 + fi) * a);
        let size = 1.0 - smoothstep(0.72, 1.0, a); let th = -0.10 + (h3 - 0.5) * 0.5 + 1.5 * sin(a * (3.0 + 5.0 * h2) + fi) * a; let dir = vec2f(cos(th), sin(th));
        let z = q - c; let along = dot(z, dir); let off = dot(z, vec2f(-dir.y, dir.x));
        let snow = step(h2, 0.36 + 0.34 * roof); let long_ = mix(2.5 + 8.0 * h3 * h3, 0.7 + 0.7 * h3, snow) * size; let thick = mix(0.34 + 0.55 * step(0.62, h3), 0.9 + 1.0 * h1, snow) * size;
        let d = mix(max(abs(along + off * (h1 - 0.5) * 1.6) - long_, abs(off) - thick), length(vec2f(max(abs(along) - long_, 0.0), off)) - thick * (1.0 + 0.16 * sin(along * 3.0 + h3 * 20.0)), snow); let on = step(0.15, thick);
        white = max(white, cut_(d - 0.8, px) * on); dark = max(dark, mix(cut_(d, px), cut_(abs(d - 0.3) - 0.34 * (1.0 - smoothstep(-1.2, 1.2, z.y / thick)), px), snow) * on);
      }
      return vec4f(mix(u.paper, u.ink, dark), max(white, dark));
    }`, { w: BITS.w, h: BITS.h, uniforms: { ...pigments, t: 0, front: 999, rate: 0 } });
  const MOUND = { w: 108, h: 60 };
  const shed = kit.shade(flat, SOLID + `
    fn cut_(d: f32, px: f32) -> f32 { return clamp(0.5 - d / px, 0.0, 1.0); }
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let q = p + vec2f(0.0, ${MOUND.h / 2}.0 - 18.0); let t = solid(tex.pic(uv)); let px = fwidth(p.x); let g1 = noise(q * 0.5);
      var c = mix(u.paper, u.ink, t.x);
      // the window: its cross, the wall it sits in, the light
      let w = q - vec2f(-2.3, 9.0); let glass = cut_(max(abs(w.x) - 9.0, abs(w.y) - 6.4), px); let bars = min(abs(w.x), abs(w.y - 0.8)) - 0.6;
      var light = mix(vec3f(1.0, 0.93, 0.72), u.amber, clamp(0.30 + 0.35 * length(w) / 9.0 + 0.3 * (g1 - 0.5), 0.0, 1.0));
      light = mix(light, u.ink, cut_(length(w - vec2f(4.2, -2.4)) - 2.2, px)); light = mix(light, u.ink, cut_(max(abs(w.x - 4.2) - 3.2 + 0.35 * (w.y + 5.6), w.y + 3.6), px)); // somebody sits there
      let wall = mix(u.ink, u.paper, 0.75 * cut_(abs(fract(q.y / 2.6) - 0.5) * 2.6 - 0.22, px));
      let open = mix(wall, mix(light, u.ink, cut_(bars, px)), glass);
      c = mix(c, open, t.z * step(1.0 - 1.0 * smoothstep(0.0, 1.0, u.other), 0.86 * noise(q * vec2f(0.16, 0.5) + 2.0) + 0.14 * (1.0 - uv.y) + 0.001) * step(0.001, u.other));
      return vec4f(c, t.y);
    }`, { ...MOUND, uniforms: { ...pigments, other: 0 }, textures: { pic: hutTex } });

  const pen = new Pen(THREE, 16000), pose = { way: 0, ph: 0, run: 0, step: 20, look: 0, bow: 0.4, wind: 1, flutter: 0, down: 0.3, fine: 0.6, hand: -1 };
  figure(pen, pose); pen.end();
  const man = kit.shade(flat, `
    fn seg(p: vec2f, a: vec2f, b: vec2f) -> f32 { let q = p - a; let d = b - a; return length(q - d * clamp(dot(q, d) / max(dot(d, d), 0.0001), 0.0, 1.0)); }
    fn deep(d: f32) -> f32 { return 0.094 * step(d, 17.0) + 0.125 * step(d, 11.0) + 0.173 * step(d, 6.5) + 0.188 * step(d, 3.0); }
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let g1 = noise(p * 0.55); let g2 = noise(p * 1.6 + 3.0);
      // snow settles: first on the hair, the shoulders, the back; never on the lines that hold him together
      let d0 = min(min(min(seg(p, u.s0.xy, u.s0.zw), seg(p, u.s0.zw, u.s1.xy)), min(seg(p, u.s1.xy, u.s1.zw), seg(p, u.s1.zw, u.s2.xy))), min(min(seg(p, u.s2.xy, u.s2.zw), seg(p, u.s2.zw, u.s3.xy)), min(seg(p, u.s3.xy, u.s3.zw), seg(p, u.s3.zw, u.s4.xy))));
      let d1 = min(min(seg(p, u.s4.zw, u.s5.xy), seg(p, u.s5.xy, u.s5.zw)), seg(p, u.s5.zw, u.s6.xy)); let d2 = min(min(seg(p, u.s6.zw, u.s7.xy), seg(p, u.s7.xy, u.s7.zw)), seg(p, u.s7.zw, u.s8.xy));
      let on = 0.298 + deep(d0) + deep(d1 * 1.25) + deep(d2 * 1.25) + 0.42 * (g1 - 0.5) + 0.30 * (g2 - 0.5) + u.snow * 0.86;
      let ink = step(0.5, uv.x) * (1.0 - smoothstep(0.96, 1.04, on) * step(uv.x, 1.5) * step(0.02, u.snow));
      let c = mix(mix(u.paper, u.paper * mix(vec3f(1.0), u.amber, 0.24), u.warm), u.ink, ink);
      let left = step(u.gone * 1.3, g1 * 0.6 + g2 * 0.4 + 0.14 + 0.25 * (0.4 - p.y / 176.0));
      let slit = clamp((p.x - u.slit.x) * 2.0, 0.0, 1.0) * clamp((u.slit.y - p.x) * 2.0, 0.0, 1.0); // in the opening of the door first
      return vec4f(c, mix(1.0, left, step(0.001, u.gone)) * slit);
    }`, { geometry: pen.shape, uniforms: { ...pigments, snow: 0, gone: 0, slit: [-99, 99], warm: 0, ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`s${i}`, [0, 0, 0, 0]])) } });
  const over = man.renderOrder;

  kit.post({ shadow: 0.45 });
  const route = Array.from({ length: 90 }, (_, i) => { const p = i / 89, [n, m] = steps(p * end), w = where(n, m), q = seen(w.X, 0, w.Z), late = ease(m / 3); return [q[0], q[1] + mix(-5, 7, late), p]; });
  const way = route.filter((_, i) => i % 3 === 0 || i === 89);

  const look = [0, 0], fall = [0, 0], state = { at: 0, air: 0, idle: 1, frame: -1, drawn: "", swing: 0, blow: 0, gust: 0, hover: 0 };
  const put = (mesh, X, Z, w, h, x, y, k) => { const q = seen(X, 0, Z), s = q[2] * k; mesh.scale.setScalar(s); mesh.position.set(q[0] + (w / 2 - x) * s, q[1] + (h / 2 - y) * s, 0); return q; };
  return {
    frame(m) {
      const t = m.t, dt = m.dt;
      for (const i of [0, 1]) look[i] = kit.follow(look[i], m.pointer.inside ? m.pointer[i ? "y" : "x"] / (i ? 270 : 480) : 0, 0.3, dt);
      eye[0] = look[0] * 0.012; eye[1] = look[1] * 0.006;
      state.idle = kit.follow(state.idle, m.playing ? 0 : 1, 0.3, dt);
      state.gust = kit.follow(state.gust, 0.25 + 0.9 * m.bass * m.play, 0.25, dt); state.blow += dt * (0.4 + 2.2 * state.gust) * (0.25 + 0.75 * m.play);
      state.swing = kit.follow(state.swing, -0.10 - 0.5 * m.bass, 0.35, dt);

      // the lamps
      const lit = LAMPS.map((_, i) => flame(t, out[i], i));
      posts.forEach((p, i) => { put(p.m, p.r * Math.sin(p.a), 1 + p.r * Math.cos(p.a), 110, 190, 55 + 16, 95 - 66, 0.001); p.m.set({ lit: lit[i], size: p.m.scale.x, swing: state.swing * (p.big ? 0.25 : 1) + 0.05 * Math.sin(m.now * 2.1 + i * 1.9) * (0.3 + m.play), playing: m.playing ? 1 : 0 }); });
      state.hover = kit.follow(state.hover, m.hover === "play" ? 1 : 0, 0.08, dt);
      const big = posts[BIG].m; big.set({ hover: state.hover });
      const bs = big.scale.x, bq = onRing(...LAMPS[BIG]);
      kit.controls({ play: { x: bq[0] - 29.5 * bs, y: bq[1] + 120 * bs, r: 24 }, seek: { path: way, reach: 20 } });

      // the house: who is still there, the curtain, the door, and how much of it there still is
      const gone = leaving.reduce((a, s) => a + ease((t - s) / 1.4), 0), open = ease((t - T0 + 1.3) / 0.8) * (1 - ease((t - T0 - 4.4) / 1.6));
      inside.n = 6 - gone; inside.up = ease(1 - (t - T0 + 1.5) / 0.7) * ease((t - 0.1) / 0.6); inside.drawn = ease((t - CURTAIN) / 2.4);
      const sits = (i) => clamp(inside.n - i);
      const dark = mix(first[1], last[0], 0.22), glow = (1 - 0.45 * inside.drawn) * (1 - ease((t - dark) / 5)), lost = clamp((t - dark + 1) / ((last[0] - dark) * 0.98));
      put(cafe, DOOR.X, DOOR.Z, PIC.w, PIC.h, 107, 10, 0.00194); cafe.set({ sit1: [0, 1, 2, 3].map(sits), sit2: [sits(4), sits(5), inside.up, smooth(inside.n * 2 - 0.5)], drawn: inside.drawn, glow, porch: flame(t, PORCH, 3), door: open, lost, front: FRONT(lost) });
      bits.visible = lost > 0 && lost < 1;
      if (bits.visible) { put(bits, DOOR.X, DOOR.Z, BITS.w, BITS.h, BITS.x + 1, BITS.y, 0.00194); bits.set({ t: state.air, front: FRONT(lost), rate: (FRONT(0) - FRONT(1)) / Math.max(4, (last[0] - dark) * 0.98) }); }
      const other = ease((t - LIT) / 0.9); put(shed, HUT.r * Math.sin(HUT.a), 1 + HUT.r * Math.cos(HUT.a), MOUND.w, MOUND.h, 54, 18, 0.00175); shed.set({ other: smooth((t - LIT + 0.6) / 1.4) });

      // he
      const f = Math.floor(m.now * 12), fresh = f !== state.frame || Math.abs(t - state.at) > 0.3;
      if (fresh) state.at = t;
      const [n, k] = steps(state.at), w = where(n, k), tall = TALL * (1 + 0.13 * smooth((1.35 - w.Z) / 0.6)), walks = t > T0 && t < STOP ? 1 : t > ON && t < GONE + 2 ? 1 : 0, still = Math.max(state.idle, walks ? 0 : 1);
      const halt = ease((t - STOP) / 1.2) * (1 - ease((t - ON) / 1));
      if (fresh) {
        state.frame = f;
        const home = Math.atan2(-(DOOR.Z - w.Z), DOOR.X - 0.08 - w.X); // his way is counted from the right towards us
        let turn = home - w.way; turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        Object.assign(pose, { way: w.way, ph: ((k > 0 ? k : n) / 2) % 1, run: 1 - ease(Math.max(state.idle, halt, t < T0 ? 1 : 0)), step: (0.6 * w.long * HIGH) / tall, look: clamp(turn, -2, 2) * ease(state.idle * 1.3 - 0.2) * (1 - halt), bow: mix(0.42, 0.62, halt), wind: mix(1, 0.3, state.idle), flutter: m.now * 0.62 * (1 - 0.6 * state.idle), down: CAM.h / w.Z, fine: clamp((CAM.f / w.Z) * TALL / 140, 0.5, 1) });
        const now = [pose.way, pose.ph, pose.run, pose.look, state.idle > 0.97 ? 0 : f].map((v) => v.toFixed(3)).join();
        if (now !== state.drawn) {
          state.drawn = now; pen.begin(); figure(pen, pose); pen.end();
          const at = pen.snow.flat(); man.set(Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`s${i}`, [0, 1, 2, 3].map((j) => at[i * 4 + j] ?? 0)])));
        }
      }
      put(man, w.X, w.Z, 0, 0, 0, 0, tall / HIGH); man.renderOrder = k > 0 ? posts[0].m.renderOrder - 0.5 : over; // the last way is behind the lamps
      const snow = smooth((t - T0) / (STOP - T0)) * 0.95, fades = ease((t - GONE) / 1.6), free = 200 * ease((t - T0 + 0.15) / 0.5) + (t > T0 + 0.5 ? 2000 : 0), sc = man.scale.x, door = (v) => (seen(DOOR.X, 0, DOOR.Z)[0] + (v - 1) * cafe.scale.x - man.position.x) / sc, out_ = t > T0 - 1.3;
      const warm = LAMPS.reduce((a, [b, r], i) => Math.max(a, lit[i] * (1 - smooth((Math.hypot((r - 0.056) * Math.sin(b) - w.X, 1 + (r - 0.056) * Math.cos(b) - w.Z) / 0.066 - 0.4) / 0.9))), 0);
      man.set({ warm, snow, gone: fades, slit: [door(-9) - free, door(-9 + 20 * open - 1.3) + free] }); man.visible = out_ && fades < 1;

      // the wind
      const gusts = (c, k) => k * ease((t - c[0] + 0.5) / 2.5) * (1 - ease((t - c[1] + 1.5) / 3)), gale = Math.max(gusts(first, 0.72), last === first ? 0 : gusts(last, 1)) * (0.8 + 0.2 * m.bass) * (1 - state.idle);
      state.air += dt * (0.25 + 0.75 * m.play); fall[0] += dt * (5 + (16 + 60 * gale) * m.play); fall[1] += dt * (7 + 9 * m.play);
      air.set({ t: state.air, gale, tear: 0.62 * ease(lost * 6) * (1 - ease((lost - 0.9) * 10)) * (1 - state.idle), fire: Math.max(gusts(first, 1), last === first ? 0 : gusts(last, 1)), fall });

      // the words
      let at = -1; for (const l of lines) { if (l.start - 0.4 > t) break; at = l.i; }
      const words = strips.map((s, side) => {
        const i = ((at % 2) + 2) % 2 === side ? at : at - 1, l = lines[i], next = lines[i + 1], close = next && l && next.start - l.end < 2.6, off = !l ? 0 : close ? next.start - 0.4 : l.end + 1.6, gone = l ? clamp((t - off) / (close ? 0.5 : 1.1)) : 1;
        if (gone >= 1) { if (lines[i + 2]) s.want(i + 2, false); return [0, 0, 1]; } // it is free for the line after the next
        s.want(i, true);
        return [(t - l.start) / Math.max(0.05, l.end - l.start), clamp((t - l.start + 0.4) / 0.5), gone];
      });
      if (m.pointer.inside) { const says = `${kit.time(t)} / ${kit.time(m.duration)}`; if (says !== split.note) { split.note = says; clock.redraw(); } }

      ground.set({ eye, timed: m.pointer.inside ? 1 : 0, lit0: lit.slice(0, 4), lit1: lit.slice(4, 8), lit2: [lit[8], lit[9], lit[10], 0], door: open, window: glow * (1 - 0.8 * inside.drawn), other, night: 1 - lit.reduce((a, b) => a + b, 0) / lit.length, blow: state.blow, gust: state.gust, steps: [n, k], left: gone, filled: smooth((t - first[1]) / (last[0] - first[1])), foot: [w.X, w.Z], here: man.visible ? 1 - fades : 0, a: words[0], b: words[1] });
    },
  };
}
