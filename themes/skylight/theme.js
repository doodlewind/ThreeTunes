export const about = {
  name: "Up Through the Rooms",
  note: "Through a keyhole we follow somebody from room to white paper room, one long afternoon, up to the window in the last roof.",
  palette: ["#f7f5ee", "#8fb0cc", "#33445f", "#f3cd62"],
};

// Metres in the rooms (x right, y up, z away from us), stage px outside of them.
const F = 400, EYE = 2, DIST = 5.1;                                   // the lens: px at 1 m; eye height; how far behind the figure
const LEN = 6.6, HW = 1.3, HL = 2.85, DW = 1.04, DH = 2.28, T = 0.16; // a room: length, half width, wall height; its door; the wall's thickness
const STAND = 1.15, WA = 0.22, WB = 1.5, WW = 1.9;                    // where one stands before a door; the roof window: from, to (along the room), its width
const KX = -48, KY = 98, KR = 139, RIM = 17, FOOT = -134, YH = 40;    // the keyhole's round head, its rim, where it stands; the horizon
const SK = [52, -24, 122, FOOT];                                      // a side of its skirt: from the neck to the foot
const LIT = { y0: DH + 0.13, y1: HL - 0.06, w: WW / 2 };                // the light over a door: one sees the next roof window through it
const LAD = { zx: 2.05, h: 3.02, w: 0.21, step: 0.28 };               // the ladder: its foot from the far wall, height, half width, rungs
const f = (x) => (Number.isInteger(x) ? x + ".0" : String(+x.toFixed(5)));

const KEY = (() => {
  const dx = SK[2] - SK[0], dy = SK[3] - SK[1], l = Math.hypot(dx, dy);
  return `
  fn key(q: vec2f) -> f32 {
    let p = q - vec2f(${f(KX)}, 0.0);
    let c = length(p - vec2f(0.0, ${f(KY)})) - ${f(KR)};
    let s = dot(vec2f(abs(p.x) - ${f(SK[0])}, p.y - ${f(SK[1])}), vec2f(${f(-dy / l)}, ${f(dx / l)}));
    return min(c, max(s, p.y - ${f(KY)}));
  }`;
})();
const NOISE = `
fn hash21(p: vec2f) -> f32 { var q = fract(vec3f(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn noise(p: vec2f) -> f32 { let i = floor(p); let f = fract(p); let w = f * f * (3.0 - 2.0 * f); return mix(mix(hash21(i), hash21(i + vec2f(1.0, 0.0)), w.x), mix(hash21(i + vec2f(0.0, 1.0)), hash21(i + vec2f(1.0, 1.0)), w.x), w.y); }`;
const LINEAR = `
fn toLinear(c: vec3f) -> vec3f { let s = max(c, vec3f(0.0)); return select(pow((s + 0.055) / 1.055, vec3f(2.4)), s / 12.92, s <= vec3f(0.04045)); }`;
// the shade on white paper, from the deepest to the palest: one blue
const RAMP = `
fn ramp(v: f32) -> vec3f {
  let x = clamp(v, 0.0, 1.0) * 4.0;
  var c = mix(vec3f(0.098, 0.157, 0.243), vec3f(0.216, 0.318, 0.439), clamp(x, 0.0, 1.0));
  c = mix(c, vec3f(0.447, 0.573, 0.694), clamp(x - 1.0, 0.0, 1.0));
  c = mix(c, vec3f(0.733, 0.824, 0.890), clamp(x - 2.0, 0.0, 1.0));
  return mix(c, vec3f(0.965, 0.969, 0.953), clamp(x - 3.0, 0.0, 1.0));
}`;

// where the sun gets to: from a point back through doors and roof windows, past the leaves and the figure
const SUNLIGHT = `
fn edge(d: f32, w: f32) -> f32 { return clamp(0.5 - d / w, 0.0, 1.0); }
fn opening(q: vec2f, w: f32) -> f32 { return edge(abs(q.x) - ${f(DW / 2)}, w) * edge(q.y - ${f(DH)}, w); }
fn above(q: vec2f, w: f32) -> f32 { return edge(abs(q.x) - ${f(WW / 2)}, w) * edge(abs(q.y - ${f((LIT.y0 + LIT.y1) / 2)}) - ${f((LIT.y1 - LIT.y0) / 2)}, w) * (1.0 - edge(abs(abs(q.x) - ${f(WW / 6)}) - 0.02, w)); }
fn angleOf(i: f32) -> f32 { let k = i - v_room.x; var a = array<f32, 8>(v_da.x, v_da.y, v_da.z, v_da.w, v_db.x, v_db.y, v_db.z, v_db.w); return select(0.0, a[i32(clamp(k, 0.0, 7.0))], k > -0.5 && k < 7.5); }
fn sideOf(i: f32) -> f32 { return 1.0 - 4.0 * fract(i * 0.5); }
fn leaf(o: vec3f, i: f32, w: f32) -> f32 {
  let a = angleOf(i); let s = sideOf(i);
  let h = vec2f(s * ${f(DW / 2)}, (i + 1.0) * ${f(LEN)} - 0.03) - o.xz; let d = vec2f(-s * cos(a), sin(a)); let r = v_sun.xz;
  let den = r.x * d.y - r.y * d.x;
  if (abs(den) < 0.0001) { return 1.0; }
  let t = (h.x * d.y - h.y * d.x) / den; let k = (h.x * r.y - h.y * r.x) / den;
  return 1.0 - step(0.02, t) * edge(-k, w) * edge(k - ${f(DW)}, w) * edge(o.y + v_sun.y * t - ${f(DH)}, w);
}
fn pane(q: vec3f, ze: f32, w: vec2f) -> f32 {
  let a = ze - q.z; let g = ${f((WB - WA) / 3)};
  var m = edge(${f(WA)} - a, w.y) * edge(a - ${f(WB)}, w.y) * edge(abs(q.x) - ${f(WW / 2)}, w.x) * edge(q.x + ${f(WW / 2)} - ${f(WW)} * v_room.z, w.x);
  let b = abs(fract((a - ${f(WA)}) / g + 0.5) - 0.5) * g; let c = abs(fract(q.x / ${f(WW / 3)}) - 0.5) * ${f(WW / 3)};
  return m * (1.0 - edge(c - 0.024, w.x)) * (1.0 - edge(b - 0.022, w.y));
}
fn sunAt(p: vec3f, w: f32, n: vec3f) -> f32 {
  var o = p; var m = 1.0; var r = floor(o.z / ${f(LEN)});
  for (var i = 0; i < 3; i++) {
    let ze = (r + 1.0) * ${f(LEN)};
    m *= leaf(o, r - 1.0, w);
    let tr = (${f(HL)} + ze - o.z - o.y) / (v_sun.y + v_sun.z);
    var tf = 1000.0;
    if (v_sun.z > 0.001) { tf = max(ze - ${f(T)} - o.z, 0.0) / v_sun.z; } else if (v_sun.z < -0.001) { tf = (ze - ${f(LEN)} - o.z) / v_sun.z; }
    if (tr < tf) { return m * pane(o + v_sun * tr, ze, (w + 0.004 * tr) * vec2f(mix(1.0, clamp(abs(v_sun.x), 0.08, 1.0), abs(n.x)), mix(1.0, clamp(abs(v_sun.z), 0.08, 1.0), abs(n.z)))); }
    let back = v_sun.z < 0.0; let wall = select(r, r - 1.0, back);     // on through the wall ahead, or the one behind
    if (abs(v_sun.z) < 0.001 || wall + 0.5 > v_room.y) { return 0.0; }
    let a = o + v_sun * tf; let b = o + v_sun * (select(ze - o.z, ze - ${f(LEN + T)} - o.z, back) / v_sun.z + 0.001);
    m *= max(opening(a.xy, w) * opening(b.xy, w) * smoothstep(0.0, 0.05, angleOf(wall)), above(a.xy, w) * above(b.xy, w));
    if (m < 0.004) { return 0.0; }
    o = b; r += select(1.0, -1.0, back);
  }
  return 0.0;
}`;
// ---- the figure
// Somebody in a long plain coat, cut from five blue-grey papers, seen from behind. Centimetres, y up from the ground, z away from us; `see` lays a joint on the
// picture the way the lens looks down on it. One row of the atlas for each thing done, eight drawings in a row.
const CELL = { w: 124, h: 206, foot: 24 }, DRAWN = 8, DOES = { door: 0, up: 1, walk: 2, run: 3, climb: 4, reach: 5 };
const INK = { coat: "#40536f", lit: "#566b89", fold: "#2f3f59", hair: "#1e2a41", strand: "#34466a", legs: "#2a3750", boot: "#1b2539", sole: "#7489a3", skin: "#eef1ee", key: "#f3cd62" };
function figure(g, row, k) {
  const TAU = Math.PI * 2, { sin, cos, max, min, abs } = Math, mix = (a, b, t) => a + (b - a) * t;
  const ph = k / DRAWN, a = ph * TAU, walk = row === DOES.walk, run = row === DOES.run, climb = row === DOES.climb, reach = row === DOES.reach, up = row === DOES.up || reach;
  const see = (x, y, z) => [x * (1 - z * 0.0018), -(y + z * (200 - y) / 480)];
  // ---- paper: the shadow it throws on the pieces under it, the piece, its upper edge in the light
  const path = (p, dx = 0, dy = 0) => {
    const n = p.length, mid = (q, r) => [(q[0] + r[0]) / 2 + dx, (q[1] + r[1]) / 2 + dy], sharp = (q) => q[2];
    g.beginPath();
    const s = sharp(p[0]) ? [p[0][0] + dx, p[0][1] + dy] : mid(p[n - 1], p[0]);
    g.moveTo(...s);
    for (let i = 0; i < n; i++) {
      const q = p[i], r = p[(i + 1) % n], e = sharp(r) ? [r[0] + dx, r[1] + dy] : mid(q, r);
      if (sharp(q)) g.lineTo(...e); else g.quadraticCurveTo(q[0] + dx, q[1] + dy, ...e);
    }
    g.closePath();
  };
  const cut = (p, fill, light = 0.2, drop = 1) => {
    if (drop) { g.save(); g.globalCompositeOperation = "source-atop"; g.fillStyle = "rgba(9,15,30,0.42)"; path(p, 0.9 * drop, 1.7 * drop); g.fill(); g.restore(); }
    g.fillStyle = fill; path(p); g.fill();
    if (light) { g.save(); path(p); g.clip(); g.strokeStyle = `rgba(214,228,240,${light})`; g.lineWidth = 1.5; path(p, 0.35, 0.55); g.stroke(); g.restore(); }
  };
  /** a tapered piece along joints */
  const limb = (pts, r, fill, light = 0.16, drop = 1) => {
    const side = (s) => pts.map((q, i) => { const b = pts[max(0, i - 1)], c = pts[min(pts.length - 1, i + 1)], d = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1; return [q[0] - ((c[1] - b[1]) / d) * r[i] * s, q[1] + ((c[0] - b[0]) / d) * r[i] * s]; });
    const l = side(1), e = side(-1), n = pts.length - 1, ext = (i, j) => { const d = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]) || 1; return [pts[i][0] + ((pts[i][0] - pts[j][0]) / d) * r[i] * 0.8, pts[i][1] + ((pts[i][1] - pts[j][1]) / d) * r[i] * 0.8]; };
    cut([...l, ext(n, n - 1), ...e.reverse(), ext(0, 1)], fill, light, drop);
  };
  const along = (p, q, t) => [mix(p[0], q[0], t), mix(p[1], q[1], t)];

  // ---- where the joints are
  const wind = run ? 1 : walk ? 0.42 : reach ? 0.5 : climb ? 0.3 : up ? 0.26 : 0.2;
  const bob = run ? 3.5 * abs(sin(a + 0.4)) : walk ? 1.6 * abs(sin(a)) : 0, sway = run ? 1.5 * sin(a) : walk ? 2.3 * sin(a) : climb ? 2.6 * sin(a) : reach ? 1.6 : 3;
  const hipY = (climb || reach ? 84 : 83) + bob, lean = run ? 13 : walk ? 3 : climb ? 4 : 0;
  const leg = (s) => {
    const t = a + (s > 0 ? 0 : Math.PI), c = cos(t), hx = s * 6.2 + sway * 0.6;
    let th, kn, toe;                                       // the thigh forward, the knee bent, the foot's pitch (toe down)
    if (run) { const back = max(0, -sin(t)); th = 0.16 + 0.74 * c; kn = 0.28 + 1.55 * back ** 1.2 + 0.18 * max(0, c); toe = 0.05 + 0.9 * max(0, -c); }
    else if (walk) { const back = max(0, -sin(t)); th = 0.04 + 0.42 * c; kn = 0.05 + 0.85 * back ** 1.5; toe = 0.75 * max(0, -c) ** 2 - 0.2 * max(0, c) ** 3; }
    else if (climb || reach) {
      // on a rung: the hip rises over it, then the foot goes up two
      const u = reach ? (s > 0 ? 0.42 : 0.02) : ((ph + (s > 0 ? 0 : 0.5)) % 1), high = u < 0.5 ? mix(-50, -78, u * 2) : mix(-78, -50, kitEase((u - 0.5) * 2)), out = u > 0.5 ? sin((u - 0.5) * TAU) * 5 : 0;
      const L = -high, bend = max(0, 78 - L) / 28;
      const kx = hx + s * (2 + 6 * bend), h = see(hx, hipY, 0), kk = see(kx, hipY - 40 * cos(1.15 * bend), 24 * bend + 3), an = see(s * 6.5 + s * out, hipY + high + 1, 6 - out);
      return { h, k: kk, a: an, t: see(s * 7 + s * out, hipY + high - 5 - out * 0.6, 14 - out * 2), sole: 0.25 + out * 0.12, z: -bend };
    }
    else { th = s > 0 ? 0.02 : 0.1; kn = s > 0 ? 0.02 : 0.24; toe = 0; }
    const K = [hx + s * 0.6, hipY - 40 * cos(th), 40 * sin(th)], sh = th - kn, A = [hx - s * (walk || run ? 2.4 : 0) + s * 0.5 + (row < 2 ? (s < 0 ? -4.6 : -2.4) : 0), K[1] - 38 * cos(sh), K[2] + 38 * sin(sh)];
    const f = sh - toe, T = [A[0] + s * 1.6, A[1] - 6 * cos(f) - 0, A[2]], Q = [A[0] + s * 2.2, A[1] - 6.5 * cos(f) + 13 * sin(f), A[2] + 13 * cos(f) - 2];
    return { h: see(hx, hipY, 0), k: see(...K), a: see(...A), e: see(...T), t: see(...Q), sole: max(0, -sin(f)), z: A[2] };
  };
  const rise = up ? -1.5 : 0, chest = [sway * 0.15, hipY + 48, lean], shoulder = (s) => [chest[0] + s * 17.2, chest[1] + (walk || run ? -s * 1.3 * cos(a) : 0) + (climb ? s * 2 * sin(a) : 0), lean];
  const arm = (s) => {
    const S = shoulder(s), t = a + (s > 0 ? Math.PI : 0), c = cos(t);
    let E, H;
    if (run) { const u = -0.25 + 0.75 * c; E = [S[0] + s * 7, S[1] - 25 * cos(u), S[2] + 25 * sin(u)]; const v = u + 1.55; H = [E[0] - s * (2 + 6 * max(0, c)), E[1] - 21 * cos(v), E[2] + 21 * sin(v)]; }
    else if (walk) { const u = 0.02 + 0.36 * c; E = [S[0] + s * 3.6, S[1] - 27 * cos(u), S[2] + 27 * sin(u)]; const v = u + 0.24 + 0.14 * c; H = [E[0] + s * 1.0, E[1] - 23 * cos(v), E[2] + 23 * sin(v)]; }
    else if (climb) { const u = ((ph + (s > 0 ? 0.5 : 0)) % 1), h = u < 0.5 ? mix(30, 2, u * 2) : mix(2, 30, kitEase((u - 0.5) * 2)); H = [s * 15, S[1] + h, 34]; E = [S[0] + s * (9 - h * 0.1), S[1] - 13 + h * 0.55, 18]; }
    else if (reach) { if (s > 0) { E = [S[0] + 10, S[1] + 20, 12]; H = [S[0] + 5, S[1] + 45, 26]; } else { E = [S[0] - 9, S[1] - 14, 16]; H = [-14.5, S[1] + 8, 32]; } }
    else if (row === DOES.door && s > 0) { E = [S[0] + 8.5, S[1] - 24, 8]; H = [S[0] + 21, S[1] - 21, 27]; }
    else { E = [S[0] + s * 3.2, S[1] - 27, -1]; H = [E[0] + s * 0.2, E[1] - 23, 4]; }
    return { S: see(...S), E: see(...E), H: see(...H), z: H[2] };
  };
  const legs = [leg(-1), leg(1)].sort((p, q) => q.z - p.z), arms = [arm(-1), arm(1)];

  const drawArm = (r, s) => {
    if (s > 0 && !climb && !reach && !(row === DOES.door)) { // the key hangs from the hand
      const [x, y] = r.H; g.save(); g.translate(x + 0.5, y + 4); g.rotate((walk || run ? 0.35 * sin(a + 1) : 0.08) + 0.05); g.strokeStyle = INK.key; g.lineWidth = 1.7; g.beginPath(); g.arc(0, 2, 2.3, 0, TAU); g.moveTo(0, 4.4); g.lineTo(0, 13); g.moveTo(0, 12); g.lineTo(2.8, 12); g.moveTo(0, 9.4); g.lineTo(2.2, 9.4); g.stroke(); g.restore();
    }
    const dx = r.H[0] - r.E[0], dy = r.H[1] - r.E[1], d = Math.hypot(dx, dy) || 1, reaches = d > 9;
    const ux = r.E[0] - r.S[0], uy = r.E[1] - r.S[1], bent = (ux * dx + uy * dy) / (d * (Math.hypot(ux, uy) || 1)) < 0.72;
    const hand = () => limb([along(r.E, r.H, 0.8), [r.H[0] + (dx / d) * 2.2, r.H[1] + (dy / d) * 2.2]], [2.5, 2.8], INK.skin, 0, 0.6);
    const fore = () => { hand(); limb([along(r.E, r.H, -0.12), along(r.E, r.H, 0.45), along(r.E, r.H, 0.88)], [4.9, 4.6, 3.7], INK.coat, reaches ? 0.24 : 0, 0.8); };
    if (bent) {
      if (r.z > 8) fore();
      limb([r.S, along(r.S, r.E, 0.55), r.E], [6.0, 5.5, 4.6], INK.coat, 0.26, 1);
      if (r.z <= 8) fore();
    } else { hand(); limb([r.S, along(r.S, r.E, 0.5), along(r.S, r.E, 0.92), along(r.E, r.H, 0.45), along(r.E, r.H, 0.88)], [6.0, 5.6, 5.0, 4.4, 3.6], INK.coat, 0.26, 1); }
  };
  const drawLeg = (l) => {
    limb([l.h, along(l.h, l.k, 0.55), l.k, along(l.k, l.a, 0.4), along(l.k, l.a, 0.93)], [8.2, 7.2, 6.3, 5.7, 5.2], INK.legs, 0.14, 0.8);
    const heel = l.e ?? along(l.a, l.t, 0.3);
    limb([along(l.k, l.a, 0.93), l.a, heel], [4.0, 4.5, 4.4], INK.boot, 0.12, 0.6);
    if (l.sole > 0.3) { limb([heel, along(heel, l.t, 0.45), l.t], [3.9, 3.3, 3.9], INK.boot, 0.1, 0.5); limb([heel, along(heel, l.t, 0.45), l.t], [2.7, 2.2, 2.8], INK.sole, 0, 0); }
    else limb([l.a, heel, along(heel, l.t, 0.7)], [4.1, 4.4, 3.6], INK.boot, 0, 0);
  };

  for (const s of [0, 1]) if (arms[s].z > 3 && !(reach && s)) drawArm(arms[s], s ? 1 : -1);
  for (const l of legs) drawLeg(l);

  // ---- the coat: straight from the shoulders to the calf, slit behind; the wind has its two tails
  const c0 = chest[0], top = chest[1], long = climb || reach ? 50 : 57, wx = sway * 0.35, waist = hipY + 17, W = -wind, L = shoulder(-1), R = shoulder(1);
  /** a point of its skirts: x from side to side, v from the waist to the hem */
  const P = (x, v) => {
    const s = x < 0 ? -1 : 1, e = abs(x), f = sin(a - v * 1.9 + s * 0.9 + x * 0.8), w = v ** 1.5, fly = (run ? 19 : walk ? 6 : reach ? 7 : climb ? 3 : 2) * w;
    return see(wx * (1 - v) + sway * 0.4 * v + x * (14.6 + 3.6 * min(1, v * 2.4) + (run ? 6 : walk ? 3.4 : 2.4) * v) + W * w * (run ? 15 : 10) * (0.72 + 0.28 * f) * (1 + 0.25 * x * W), waist - v * (long + 17) + fly * (0.45 + 0.55 * f) * (x * W > 0 ? 0.5 + 0.7 * e : 0.5 - 0.3 * e) + (walk || run ? 2.6 * x * cos(a) * v : 0) - 2.2 * (1 - e) * v, 0);
  };
  const open = run ? 0.2 : walk ? 0.09 + 0.05 * abs(cos(a)) : climb || reach ? 0.16 : 0.035, edge = (x) => [...P(x, 1), 1];
  const coat = [
    [...see(L[0] + 9.5, L[1] + 5.5, lean)], [...see(L[0] - 1.8, L[1] + 2.2, lean)], [...see(L[0] + 0.2, L[1] - 14, lean)], P(-1, 0), P(-1, 0.28), P(-1, 0.55), P(-1, 0.8),
    edge(-1), P(-0.7, 1), P(-0.35, 1.01), edge(-open), [...P(-open * 0.45, 0.72)], [...P(0, 0.42), 1], [...P(open * 0.45, 0.72)], edge(open), P(0.35, 1), P(0.7, 1.01), edge(1),
    P(1, 0.8), P(1, 0.55), P(1, 0.28), P(1, 0), [...see(R[0] - 0.2, R[1] - 14, lean)], [...see(R[0] + 1.8, R[1] + 2.2, lean)], [...see(R[0] - 9.5, R[1] + 5.5, lean)],
  ];
  cut(coat, INK.coat, 0.3);
  g.save(); path(coat); g.clip();
  // planes of the back: one side in the light, folds that fall from the shoulders
  const plane = (p, c, al = 1) => { g.globalAlpha = al; g.fillStyle = c; path(p); g.fill(); g.globalAlpha = 1; }, k_ = (q) => [...q, 1];
  plane([k_(see(L[0] - 5, L[1] + 8, lean)), k_(see(L[0] + 9, L[1] + 8, lean)), see(c0 - 8.5, waist + 14, 2), P(-0.5, 0.05), P(-0.52, 0.5), k_(P(-0.42, 1.05)), k_(P(-1.2, 1.05)), P(-1.3, 0.5), P(-1.4, 0)], INK.lit, 0.75);
  plane([k_(see(c0 + 9, top - 14, lean * 0.6)), P(0.52, 0.1), P(0.46, 0.6), k_(P(0.42, 1.05)), k_(P(0.72, 1.05)), P(0.62, 0.55), P(0.62, 0.1)], INK.fold, 0.85);
  plane([k_(P(-0.74, 0.12)), P(-0.72, 0.6), k_(P(-0.8, 1.05)), k_(P(-0.62, 1.05)), P(-0.66, 0.6)], INK.fold, 0.7);
  plane([k_(P(-0.02, 0.4)), P(-open * 0.45, 0.72), k_(P(-open, 1.05)), k_(P(-open - 0.2, 1.05)), P(-0.14, 0.72)], INK.fold, 0.8); // beside the slit
  g.strokeStyle = INK.fold; g.lineWidth = 1; g.beginPath(); g.moveTo(...see(c0, top + 2, lean)); g.quadraticCurveTo(...see(wx, waist, 0), ...P(0, 0.42)); g.stroke();
  g.restore();

  for (const s of [0, 1]) if (!(arms[s].z > 3 && !(reach && s))) drawArm(arms[s], s ? 1 : -1);

  // ---- the head: collar, hair in locks that hang from the crown and go with the wind
  const N = see(c0, top + 6, lean), hd = [c0 + (up ? 1.6 : 0) + (run ? 0.6 * sin(a) : 0), top + (up ? 18.6 : 20.8), lean + (up ? -4 : 2)], C = see(...hd), roll = up ? 0.2 : row === DOES.door ? -0.07 : 0.03 * sin(a);
  const collar = [[N[0] - 10.4, N[1] + 3.4], [N[0] - 8.4, N[1] - 7.6, 1], [N[0], N[1] - 5.8], [N[0] + 8.4, N[1] - 7.6, 1], [N[0] + 10.4, N[1] + 3.4], [N[0], N[1] + 5.6]];
  const spin = (x, y) => [C[0] + x * cos(roll) - y * sin(roll), C[1] + x * sin(roll) + y * cos(roll)];
  // turned up and aside: a cheek; under the open window the light is on the whole side of the face
  if (reach) cut([spin(2, -9), spin(8.4, -10.6), spin(11.6, -8), spin(12.2, -6), spin(14.8, -3.4), [...spin(12.9, -2.2), 1], spin(13.4, 0.8), spin(11.6, 5.6), spin(6, 9.4), spin(0, 8)], INK.skin, 0, 0.6);
  else if (up) cut([spin(3, -6), spin(9.6, -7), spin(12.6, -3.6), spin(11.9, 1.4), spin(8.6, 7.2), spin(2, 9)], INK.skin, 0, 0.5);
  cut(collar, INK.lit, 0.4, 0.8);
  const locks = [[-6.6, 1.1, 20, 3.6, 0.2, 0.2], [6.6, 0.62, 17, 3.5, 1.5, -0.16], [4.2, 0.84, 24, 4.4, 1.1, -0.06], [-3.6, 1.2, 27, 4.6, 0.5, 0.12], [0.3, 1.0, 24, 5.4, 0.8, 0.02]];
  const strand = (x0, stiff, len, wide, off, spread, fill, light) => {
    const n = 7, pts = [], r = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, blow = wind ** 0.8, f = sin(a - t * 3.4 + off), g2 = sin(2 * a - t * 5 + off * 2);
      const th = blow * (0.35 + 1.05 * t) * (0.92 + 0.16 * f) * stiff + spread * (0.6 + t);
      const px = i ? pts[i - 1] : null, st = len / n;
      if (!i) pts.push([C[0] + x0, C[1] - 1.5]); else pts.push([px[0] - st * sin(th) + 0.55 * t * (f * (0.6 + 2.2 * wind) + g2 * wind), px[1] + st * cos(th) + 0.5 * t * f * wind * 2]);
      r.push(wide * (0.95 + 0.25 * sin(t * 2.6)) * (1 - t ** 2.6) + 0.25);
    }
    limb(pts, r, fill, light, 1);
    return pts;
  };
  for (const l of locks.slice(0, 4)) if (!reach || l[0] < 0) strand(...l, INK.hair, 0.15);
  const cap = reach ? [spin(-9.6, 1), spin(-10, -6.4), spin(-6, -12), spin(1, -13), spin(6.6, -11.6), spin(8, -8), spin(5.2, -4), spin(4.6, 1), spin(2, 8), spin(-5, 8)] : [spin(-9.2, 1), spin(-9.6, -6.4), spin(-5.6, -11.6), spin(1, -12.3), spin(7, -10.2), spin(9.1, -4.6), spin(8.3, 2), spin(4.4, 8), spin(-4.4, 8)];
  cut(cap, INK.hair, 0.3, 0.7);
  const m = strand(...locks[4], INK.hair, 0);
  // a few strands of lighter paper
  g.strokeStyle = INK.strand; g.lineCap = "round"; g.lineWidth = 0.95;
  for (const [o, to] of [[-3.4, 5], [0.6, 6], [3.6, 4]]) { g.beginPath(); g.moveTo(...spin(o * 0.7 + 0.6, -10.6 + abs(o) * 0.35)); for (let i = 0; i < to; i++) { const q = along(m[i], m[i + 1], 0.5); g.quadraticCurveTo(m[i][0] + o * (1 - i * 0.09), m[i][1], q[0] + o * (1 - i * 0.1), q[1]); } g.stroke(); }
}
const kitEase = (t) => t * t * (3 - 2 * t);
/** all drawings in one sheet */
const drawings = (g) => { for (let r = 0; r < 6; r++) for (let k = 0; k < DRAWN; k++) { g.save(); g.beginPath(); g.rect(k * CELL.w, r * CELL.h, CELL.w, CELL.h); g.clip(); g.translate((k + 0.5) * CELL.w, (r + 1) * CELL.h - CELL.foot); figure(g, r, k); g.restore(); } };
// ---- end of the figure

export default function ({ THREE, TSL: X, kit }) {
  const song = kit.song, end = Math.max(1, song.duration), lines = song.lines, { clamp, lerp } = kit, smooth = kit.ease.smooth;
  const at = (keys, t) => { let i = 0; while (i < keys.length - 2 && t >= keys[i + 1][0]) i++; const [a, b] = [keys[i], keys[i + 1]], k = smooth((t - a[0]) / Math.max(0.01, b[0] - a[0])); return Array.isArray(a[1]) ? a[1].map((v, j) => lerp(v, b[1][j], k)) : typeof a[1] === "string" ? kit.mix(a[1], b[1], k) : lerp(a[1], b[1], k); };

  const plan = way(song, end, clamp);
  const { steps, last, burst1, calm1, burst2, climb, finale } = plan;
  /** where the feet are, metres from the first wall */
  const walked = (t) => { let z = plan.start; for (const s of steps) { if (t < s.go) break; const u = clamp((t - s.go) / (s.to - s.go)), a = Math.min(0.24, 0.7 / (s.to - s.go)), b = Math.min(0.3, 1 / (s.to - s.go)), v = 1 / (1 - a / 2 - b / 2); z = s.z0 + (s.z1 - s.z0) * (u < a ? (v * u * u) / (2 * a) : u < 1 - b ? v * (u - a / 2) : 1 - (v * (1 - u) ** 2) / (2 * b)); } return z; };
  const opened = (k, t) => { if (k >= last) return 0; const d = plan.doors.get(k); if (!d) return k < plan.first ? 1.5 : 0; const u = clamp((t - d.t) / d.dur), q = 1 - (1 - u) ** 3; return (1.38 + 0.2 * kit.hash(k + 3)) * (d.dur < 0.8 ? q + 0.10 * Math.sin(u * Math.PI * 2) * (1 - u) : q); };

  // ---- the hours of the afternoon
  const DAY = [[0, 0.52], [burst1 - 11, 0.56], [burst1 - 0.4, 0.74], [burst1 + 1.2, 0.93], [calm1, 0.93], [calm1 + 7, 0.88], [burst2 - 1, 0.86], [burst2 + 1.6, 1.0], [climb - 2, 0.94], [finale, 0.6], [end, 0.54]];
  const BLIND = [[0, 0.13], [burst1 - 11, 0.15], [burst1 - 1, 0.62], [burst1 + 0.7, 1], [calm1, 1], [calm1 + 8, 0.66], [burst2 - 1, 0.7], [burst2 + 0.6, 1.02], [end, 1.02]];
  const AHEAD = [[0, -0.16], [burst1 - 5, -0.2], [burst1 + 1.4, -0.44], [calm1, -0.38], [calm1 + 8, 0.3], [burst2 - 6, 0.36], [burst2 + 1.4, 2.0], [climb - 4, 2.0], [climb + 1, 0.3], [end, 0.2]];
  const ACROSS = [[0, -0.36], [burst1 - 1, -0.3], [burst1 + 1.6, -0.36], [calm1, -0.26], [calm1 + 8, -0.16], [burst2 - 6, 0.08], [burst2 + 1.4, 0.16], [climb - 4, 0.16], [climb + 1, 0.2], [end, 0.2]];
  const SHINE = [[0, 0.92], [climb - 5, 1], [climb - 1, 0], [climb + 4, 0], [finale, 0.42], [finale + 3, 0.72], [end, 0.66]];
  const WIND = [[0, 0.35], [burst1 - 1, 0.45], [burst1 + 0.6, 1], [calm1, 1], [calm1 + 6, 0.6], [burst2, 0.7], [burst2 + 0.8, 1.1], [climb, 0.9], [finale, 0.4], [finale + 3, 0.7], [end, 0.3]];
  const LIGHT = [[0, "#fff6dd"], [burst1 - 1, "#fff3d2"], [burst1 + 1.5, "#ffebb4"], [calm1, "#ffeebc"], [calm1 + 6, "#fff4d6"], [burst2 - 4, "#fff4d6"], [burst2 + 3, "#ffe9b0"], [climb - 2, "#ffe2a0"], [climb, "#cfe2e2"], [finale, "#dbe9dd"], [finale + 3, "#eef0cf"], [end, "#e2ebd6"]];
  const LOW = [[0, "#b4c7d3"], [burst1, "#dcebf0"], [burst2 - 6, "#d9e8ea"], [burst2 + 4, "#fbe9b4"], [climb - 2, "#f9dc8e"], [finale - 1, "#f6efb6"], [end, "#eaedb8"]];
  const HIGH = [[0, "#7f9cb3"], [burst1, "#93c1db"], [burst2 - 6, "#86b7d2"], [burst2 + 4, "#a4c8cf"], [climb - 2, "#6c9fae"], [finale - 1, "#17566f"], [end, "#0d3c54"]];

  // ---- the body of the whole thing: hundreds of white sheets, one behind the other, far back and up
  const flat = kit.layer();
  const PATH = [[0, 0, 0, 1], [2, 12, 1, 0.9], [5, 58, 2, 0.75], [9, 146, 2, 0.57], [14, 246, 18, 0.415], [20, 330, 62, 0.29], [27, 376, 112, 0.2], [36, 372, 146, 0.135], [46, 330, 158, 0.092]];
  const tail = (s) => {
    let i = 0; while (i < PATH.length - 2 && s > PATH[i + 1][0]) i++;
    const p0 = PATH[Math.max(0, i - 1)], a = PATH[i], b = PATH[i + 1], p3 = PATH[Math.min(PATH.length - 1, i + 2)], h = b[0] - a[0], u = clamp((s - a[0]) / h), u2 = u * u, u3 = u2 * u;
    return [1, 2, 3].map((k) => { const m0 = ((b[k] - p0[k]) / Math.max(0.1, b[0] - p0[0])) * h, m1 = ((p3[k] - a[k]) / Math.max(0.1, p3[0] - a[0])) * h; return (2 * u3 - 3 * u2 + 1) * a[k] + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * b[k] + (u3 - u2) * m1; });
  };
  const GAP = 0.55, SHEETS = 86;
  const horn = (() => {
    const out = [], R = KR + RIM, dx = SK[2] - SK[0], dy = SK[3] - SK[1], l = Math.hypot(dx, dy), nx = -dy / l, ny = dx / l;
    // the outer contour: round the head, down the skirt
    const px = SK[0] + nx * RIM, py = SK[1] + ny * RIM, foot = [px + (dx / dy) * (FOOT - py), FOOT];
    let a1 = -Math.PI / 2; for (let a = 0; a > -1.5; a -= 0.004) { const x = R * Math.cos(a), y = KY + R * Math.sin(a); if ((x - px) * nx + (y - py) * ny < 0) { a1 = a; break; } }
    for (let i = 0; i <= 90; i++) { const a = a1 + ((Math.PI - 2 * a1) * i) / 90; out.push([R * Math.cos(a), KY + R * Math.sin(a)]); }
    const all = [foot, ...out, [-foot[0], FOOT], foot], pos = [], idx = [];
    all.forEach(([x, y], i) => { pos.push(x, y, 0, x * 0.3, 60 + (y - 60) * 0.3, 0); if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1); });
    const g = kit.keep(new THREE.InstancedBufferGeometry());
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.instanceCount = SHEETS;
    const own = ["aAt", "aNear", "aWhat"].map((n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(SHEETS * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; });
    const u = { sun: X.uniform(new THREE.Vector2(0, 1)), day: X.uniform(new THREE.Vector4(1, 1, 0, 0)), light: X.uniform(new THREE.Vector3()) };
    const A = X.attribute("aAt", "vec4"), p = X.varying(X.positionGeometry.xy);
    const m = kit.keep(new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }));
    m.positionNode = X.vec3(X.positionGeometry.xy.mul(A.z).add(A.xy), A.w);
    m.fragmentNode = X.wgslFn(`fn hornSheet(p: vec2f, at: vec4f, near: vec4f, what: vec4f, sun: vec2f, day: vec4f, light: vec3f) -> vec4f {
      let c = p + vec2f(${f(KX)}, 0.0); let e = 1.5;
      let d = key(c) - ${f(RIM)}; let g = normalize(vec2f(key(c + vec2f(e, 0.0)) - key(c - vec2f(e, 0.0)), key(c + vec2f(0.0, e)) - key(c - vec2f(0.0, e))) + vec2f(0.0001));
      let on = p * at.z + at.xy;                                     // stage px
      let q = (on - near.xy) / near.z + vec2f(${f(KX)}, 0.0);
      let dn = (key(q) - ${f(RIM)}) * near.z;                        // px outside of the sheet before this one
      let ds = (key(q + sun * 3.4 / near.z) - ${f(RIM)}) * near.z;
      let grain = noise(p * 0.9 + what.w * 17.0) * 0.6 + noise(p * vec2f(0.12, 1.3) + what.w * 5.0) * 0.4;
      var v = (0.80 + 0.13 * dot(g, sun) + 0.05 * g.y + 0.035 * (grain - 0.5) + what.x * 0.05) * day.x;
      v -= 0.24 * day.x * (1.0 - smoothstep(-0.5, 0.5, ds)) + 0.10 * (1.0 - smoothstep(0.0, 5.0, dn));
      v += 0.16 * smoothstep(-1.7, -0.7, d * at.z);
      var col = ramp(v);
      // the roof windows of the rooms ahead, seen from outside
      let w = what.y * smoothstep(0.30, 0.34, g.y) * smoothstep(0.98, 0.94, g.y) * step(0.0, p.x) * step(20.0, p.y);
      let pane = step(0.18, fract(g.y * 4.4 + 0.2));
      col = mix(col, light, w * pane * smoothstep(0.0, 0.6, dn));
      return vec4f(toLinear(col), 1.0);
    }${NOISE}${LINEAR}${RAMP}${KEY}`)({ p, at: X.varying(A), near: X.varying(X.attribute("aNear", "vec4")), what: X.varying(X.attribute("aWhat", "vec4")), ...u });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; flat.add(mesh);
    return { u, set(zc, far, t, wind) {
      const [a, b, w] = own.map((x) => x.array), n0 = Math.floor(zc / GAP) + 1;
      let prev = [KX, 0, 1];
      for (let j = 0; j < SHEETS; j++) {
        const n = n0 + j, z = n * GAP, s = Math.min(z - zc, far), [x, y, k0] = tail(s), a_ = Math.floor(z / LEN + 1) * LEN - z, rib = a_ < GAP ? 1.045 : 1, k = k0 * rib * (1 + 0.026 * wind * Math.sin(s * 0.9 + t * 5.2) * clamp(s / 3) * (0.6 + 0.4 * Math.sin(s * 0.37 + t * 1.7))), i = j * 4;
        const cy = y + (k0 - k) * 60;                                    // the ribs grow about their middle
        a[i] = KX + x; a[i + 1] = cy; a[i + 2] = k; a[i + 3] = -j;
        b[i] = prev[0]; b[i + 1] = prev[1]; b[i + 2] = prev[2];
        w[i] = rib > 1 ? 1 : 0; w[i + 1] = a_ > 0.6 && a_ < 2.9 ? 1 : 0; w[i + 3] = kit.hash(n);
        prev = [a[i], a[i + 1], k];
      }
      for (const x of own) x.needsUpdate = true;
    } };
  })();

  // ---- the sky over the roofs: cut paper too
  const sky = kit.shade(flat, KEY + `
    fn star(p: vec2f, r: f32) -> f32 { let a = abs(p); let k = pow(a.x / r, 0.7) + pow(a.y / r, 0.7); return 1.0 - smoothstep(0.90, 1.08, k); }
    fn cloud(p: vec2f, s: f32) -> f32 {
      var d = 99.0;
      for (var i = 0; i < 5; i++) { let h = hash22(vec2f(f32(i), s)); d = min(d, length((p - vec2f(f32(i) * 21.0 - 42.0 + 6.0 * h.x, 7.0 * h.y - 2.0)) * vec2f(1.0, 1.25)) - (10.0 + 9.0 * h.x * (1.0 - abs(f32(i) - 2.0) * 0.3))); }
      return max(d, -p.y - 3.0);
    }
    fn paint(p0: vec2f, uv: vec2f) -> vec4f {
      let p = p0 + vec2f(${f(KX)}, 60.0);
      let y = p.y - u.look.y;
      let k0 = clamp((y - u.band.x) / (u.band.y - u.band.x), 0.0, 1.0);
      var c = mix(mix(u.low, u.mid, smoothstep(0.0, 0.45, k0)), u.high, smoothstep(0.30, 1.0, k0));
      c *= 0.985 + 0.03 * noise(p * 1.1);
      for (var k = 0; k < 4; k++) {
        let s = f32(k); let h = hash22(vec2f(s, 4.0)); let w = 250.0;
        let q = vec2f((fract(h.x + s * 0.37 + u.drift * (0.6 + 0.3 * h.y)) - 0.5) * w * 1.5, 118.0 + 34.0 * s - 6.0 * h.y);
        let r = (p - vec2f(${f(KX)}, 0.0) - q - u.look * (0.4 + 0.2 * s)) / (0.8 + 0.35 * h.y);
        let d = cloud(r, s + 3.0); let sh = cloud(r + vec2f(-u.sun.x, -1.0) * vec2f(-3.0, -4.0), s + 3.0);
        c = mix(c, c * vec3f(0.80, 0.87, 0.93), (1.0 - smoothstep(-0.6, 0.6, sh)) * u.clouds);
        c = mix(c, mix(u.low, vec3f(1.0, 0.995, 0.97), 0.72) * (0.97 + 0.04 * noise(r * 0.8)), (1.0 - smoothstep(-0.6, 0.6, d)) * u.clouds);
      }
      // stars, cut out: a few with four points, small ones between them
      var many = array<vec3f, 16>(${[[-60, 160, 11], [34, 166, 13], [-13, 142, 9], [70, 136, 8.5], [-72, 126, 7], [11, 120, 7.5], [47, 112, 6.5], [-41, 126, 1.2], [-30, 174, 1.4], [8, 158, 1.1], [50, 156, 1.2], [80, 168, 1.3], [-70, 141, 1.1], [28, 133, 1.2], [-6, 178, 1.2], [-52, 100, 1.1]].map((v) => `vec3f(${v.map(f)})`)});
      for (var k = 0; k < 16; k++) {
        let s = many[k]; let q = p - vec2f(${f(KX)}, 0.0) - s.xy - u.look * 0.3; let first = f32((k * 7) % 16) / 16.0;
        let on = smoothstep(first, first + 0.06, u.stars); let r = s.z * on * (0.92 + 0.08 * sin(u.now * 1.3 + f32(k) * 2.0));
        c = mix(c, vec3f(1.0, 0.985, 0.86), on * select(1.0 - smoothstep(r - 0.4, r + 0.4, length(q)), star(q, max(r, 0.1)), k < 7));
      }
      return vec4f(c, 1.0 - step(5.0, key(p)));
    }`, { w: 320, h: 420, x: KX, y: 60, uniforms: { low: "#dfeaf0", mid: "#c0d8e6", high: "#9fc4dd", band: [90, 250], look: [0, 0], drift: 0, sun: [0, 1], clouds: 1, stars: 0 } });

  // ---- the rooms
  const world = kit.layer({ fov: (2 * Math.atan(270 / F) * 180) / Math.PI, near: 0.04, far: 90 });
  const V4 = (...a) => X.uniform(new THREE.Vector4(...a)), V3 = (...a) => X.uniform(new THREE.Vector3(...a));
  const u = { sun: V3(0, 1, 0.2), eye: V3(0, EYE, 0), view: V4(0, YH, 0.005, 0.0016), room: V4(0, 99, 0.2, 0), da: V4(), db: V4(), day: V4(1, 1, 1, 0), tint: V3(1, 1, 1), who: V4(0, 0, 0, 1), cell: V4(0, 0, 1 / DRAWN, 1 / 6), blow: X.uniform(0) };
  const drawn = kit.canvas(CELL.w * DRAWN, CELL.h * 6, drawings, 2);
  const PRIVATE = `
  var<private> v_sun: vec3f; var<private> v_da: vec4f; var<private> v_db: vec4f; var<private> v_room: vec4f;`;
  const paperFn = X.wgslFn(`fn paperRoom(wp: vec3f, nw: vec3f, info: vec4f, rim: vec4f, sun: vec3f, eye: vec3f, view: vec4f, da: vec4f, db: vec4f, room: vec4f, day: vec4f, tint: vec3f, who: vec4f, cell: vec4f, blow: f32, map: texture_2d<f32>, smp: sampler) -> vec4f {
    v_sun = sun; v_da = da; v_db = db; v_room = room;
    let p = vec3f(wp.x, wp.y, -wp.z); let n = vec3f(nw.x, nw.y, -nw.z); let q = info.xy;
    let foot = max(length(fwidth(p)), 0.0006); let fine = max(length(fwidth(q)), 0.0006);
    let far = p.z - eye.z; let bend = pow(max(far - 7.0, 0.0), 2.0);
    let px = (p.xy - eye.xy + view.zw * bend) * ${f(F)} / max(far, 0.01) + view.xy;
    if (key(px) > 5.0 || px.y < ${f(FOOT - 6)}) { discard; }
    let kind = info.z;
    let r = floor((p.z - n.z * 0.004) / ${f(LEN)}); let zx = (r + 1.0) * ${f(LEN)} - p.z;
    // what lies behind a wall is not to be seen over it, through the roof window
    let wz = r * ${f(LEN)} - eye.z; if (wz > 0.0 && eye.y + (p.y - eye.y) * wz / max(far, 0.01) > ${f(HL)}) { discard; }
    let pleat = (q.x + ${f(WW / 2)} - ${f(WW)} * room.z) / max(${f(WW)} * (1.0 - room.z), 0.001);
    if (kind > 5.5 && kind < 6.5 && pleat < 0.0) { discard; }
    let side = ${f(HW)} - abs(p.x); let lat = clamp(sun.x, -0.5, 0.5);
    let e4 = min(min(rim.x, rim.y), min(rim.z, rim.w));              // to the cut edge of this piece
    var v = 0.60; var hard = 0.0;                                    // the shade it is in; hard shadows of the pieces that lie on it
    if (kind < 0.5) {
      let b = p.x / 0.26 + 0.5; let i = floor(b); let s = abs(fract(b) - 0.5); let h = hash21(vec2f(i, 3.0)); let j = abs(fract(p.z / 2.4 + h) - 0.5) * 2.4;
      v = 0.70 + 0.030 * (h - 0.5) - 0.10 * exp(-side * 6.0) - 0.08 * exp(-max(zx - ${f(T)}, 0.0) * 5.0);
      let line = max((1.0 - smoothstep(0.0, 0.006 + foot * 0.55, (0.5 - s) * 0.26)) * min(1.0, 0.014 / foot), (1.0 - smoothstep(0.0, 0.006 + foot * 0.8, 1.2 - j)) * min(1.0, 0.012 / foot));
      v -= 0.16 * line;
    } else if (kind < 1.5) {
      v = 0.565 + 0.045 * n.x * sign(sun.x + 0.001) - 0.07 * exp(-p.y * 3.0) - 0.06 * exp(-max(zx - ${f(T)}, 0.0) * 5.0);
      let s = abs(p.y - 0.98); v -= 0.09 * (1.0 - smoothstep(0.0, 0.005 + foot * 0.7, s)) * min(1.0, 0.016 / foot);
    } else if (kind < 2.5) {
      v = 0.47 - 0.05 * exp(-side * 5.0);
      let c = vec2f(q.x + lat * 0.10, q.y - ${f((WA + WB) / 2)} + 0.055); hard = 0.30 * edge(sdBox2(c, vec2f(${f(WW / 2 + 0.08)}, ${f((WB - WA) / 2 + 0.08)})), foot);
    } else if (kind < 3.5) {
      v = 0.615 - 0.05 * exp(-side * 5.0) - 0.05 * exp(-(${f(HL)} - p.y) * 7.0);
      let c = vec2f(p.x + lat * 0.08, p.y - ${f((DH + 0.13) / 2 - 0.045)}); hard = 0.24 * edge(sdBox2(c, vec2f(${f(DW / 2 + 0.115)}, ${f((DH + 0.13) / 2)})), foot) * (1.0 - step(room.y - 0.5, r));
      hard = max(hard, 0.16 * step(abs(p.y - ${f(HL - 0.03)}), 0.03));
    } else if (kind < 4.5) { v = 0.74 + 0.04 * n.y; } 
    else if (kind < 5.5) {
      v = 0.655;
      // two tall panels over a wide low one, pressed into the leaf
      let a = sdBox2(vec2f(abs(q.x - ${f(DW / 2)}) - 0.195, q.y - 1.55), vec2f(0.135, 0.52)); let b = sdBox2(q - vec2f(${f(DW / 2)}, 0.49), vec2f(0.33, 0.27));
      let lower = step(q.y, 0.9); let d = mix(a, b, lower);
      let hh = mix(vec2f(0.135, 0.52), vec2f(0.33, 0.27), lower); let l = mix(vec2f(abs(q.x - ${f(DW / 2)}) - 0.195, q.y - 1.55), q - vec2f(${f(DW / 2)}, 0.49), lower);
      let ring = smoothstep(-0.030 - fine, -0.030 + fine, d) * (1.0 - smoothstep(-fine, fine, d));
      let g = vec2f(abs(l.x) - hh.x, abs(l.y) - hh.y); let up = step(g.x, g.y) * sign(l.y); let lr = (1.0 - step(g.x, g.y)) * sign(l.x);
      v += ring * (-0.15 * up + 0.07 * lr * sign(lat + 0.001)) - 0.018 * step(d, -0.03);
      hard = 0.16 * step(d, -0.03) * step(hh.y - 0.075, l.y);
      // the frame's shadow on it while it is shut, and the lock
      let shut = step(0.985, abs(n.z)); hard = max(hard, 0.30 * shut * max(step(${f(DH - 0.085)}, q.y), step(q.x, 0.04)));
      let k = q - vec2f(${f(DW - 0.09)}, 1.0); let plate = sdBox2(k, vec2f(0.034, 0.095));
      v += 0.14 * edge(plate, fine); v = mix(v, 0.05, edge(min(length(k + vec2f(0.0, 0.040)) - 0.014, sdBox2(k + vec2f(0.0, 0.062), vec2f(0.0065, 0.02))), fine));
    } else if (kind < 6.5) {
      let s = fract(pleat * 15.0); v = 0.60 + 0.16 * (s - 0.5) + 0.10 * day.z;
    } else { v = 0.80 + 0.05 * n.y - 0.05 * abs(n.x); }
    if (kind > 3.5) { v += 0.13 * (1.0 - smoothstep(0.0, foot * 1.1, e4)) * min(1.0, 0.03 / foot); }
    // fibres
    let t = vec2f(0.8 * q.x - 0.6 * q.y, 0.6 * q.x + 0.8 * q.y); let near = clamp(1.6 - far * 0.45, 0.0, 1.0);
    v += (noise(t * 62.0) * 0.4 + noise(vec2f(t.x * 14.0, t.y * 96.0) + 7.0) * 0.3 + noise(t * 3.1 + 2.0) * 0.3 - 0.5) * 0.055 * clamp(1.4 - foot * 60.0, 0.15, 1.0) + (noise(t * 230.0) * 0.6 + noise(vec2f(t.x * 60.0, t.y * 420.0)) * 0.4 - 0.5) * 0.05 * near;
    v = v * (1.0 - hard) * day.x + clamp(far - 6.0, 0.0, 30.0) * 0.0045 * day.y;
    // the sun
    var lit = 0.0; let nl = dot(n, normalize(sun));
    if (nl > 0.004 && day.z > 0.004) {
      lit = sunAt(p + n * 0.012, foot * 1.3, n);
      let s = (who.y - p.z) / select(sun.z, 0.0001, abs(sun.z) < 0.0001);
      if (s > 0.0 && lit > 0.0) {
        let h = p + sun * s; let c = vec2f((h.x - who.x) * who.w / ${f(CELL.w / 100)} + 0.5, 1.0 - (h.y - who.z) / ${f(CELL.h / 100)} - ${f(CELL.foot / CELL.h)});
        if (c.x > 0.0 && c.x < 1.0 && c.y > 0.0 && c.y < 1.0) { let a = textureSampleLevel(map, smp, vec2f((cell.x + c.x) * cell.z, 1.0 - (cell.y + c.y) * cell.w), 0.0).a; lit *= 1.0 - smoothstep(0.35, 0.65, a); }
      }
    }
    lit *= smoothstep(0.0, 0.07, nl);
    let on = lit * day.z; let shade = ramp(v) * mix(vec3f(1.0), vec3f(0.76, 0.99, 1.0), room.w);
    var c = mix(shade, mix(tint * vec3f(0.98, 0.88, 0.66), tint, smoothstep(0.15, 0.95, lit)) * (0.955 + 0.6 * (v - 0.6 * day.x) * 0.25), on);
    return vec4f(toLinear(c), 1.0);
  }
  fn sdBox2(p: vec2f, h: vec2f) -> f32 { let q = abs(p) - h; return length(max(q, vec2f(0.0))) + min(max(q.x, q.y), 0.0); }${PRIVATE}${NOISE}${LINEAR}${RAMP}${KEY}${SUNLIGHT}`);
  const map = X.texture(drawn), given = { ...u, map, smp: X.sampler(map) };
  // the way far off bends a little to the side and up, as the body of paper does
  const bent = (() => { const v = X.positionView, d = v.z.negate(), b = d.sub(7).max(0).pow(2); return X.cameraProjectionMatrix.mul(X.vec4(v.x.add(b.mul(u.view.z)), v.y.add(b.mul(u.view.w)), v.z, 1)); })();
  const paper = kit.keep(new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }));
  paper.vertexNode = bent;
  paper.fragmentNode = paperFn({ wp: X.positionWorld, nw: X.normalWorldGeometry, info: X.varying(X.attribute("info", "vec4")), rim: X.varying(X.attribute("rim", "vec4")), ...given });

  const pieces = () => {
    const pos = [], nor = [], inf = [], rim = [], idx = [];
    /** a, b, c, d around; its own metres run from uv[0] to uv[1] along ab, uv[2] to uv[3] along ad */
    const quad = (a, b, c, d, n, kind, [s0, s1, t0, t1]) => {
      const k = pos.length / 3, S = Math.abs(s1 - s0), H = Math.abs(t1 - t0);
      [[a, 0, 0], [b, 1, 0], [c, 1, 1], [d, 0, 1]].forEach(([q, i, j]) => { pos.push(q[0], q[1], -q[2]); nor.push(n[0], n[1], -n[2]); inf.push(i ? s1 : s0, j ? t1 : t0, kind, 0); rim.push(i * S, (1 - i) * S, j * H, (1 - j) * H); });
      idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
    };
    const box = (x0, x1, y0, y1, z0, z1, kind) => {
      quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [0, 0, -1], kind, [x0, x1, y0, y1]); quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], kind, [x0, x1, y0, y1]);
      quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], kind, [z0, z1, y0, y1]); quad([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], [1, 0, 0], kind, [z0, z1, y0, y1]);
      quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], [0, 1, 0], kind, [x0, x1, z0, z1]); quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], kind, [x0, x1, z0, z1]);
    };
    /** on the slope of the roof: x, and a = metres from the far wall; `up` out of it */
    const on = (x, a, up) => [x, HL + a + up, LEN - a], R2 = Math.SQRT1_2;
    const slope = (x0, x1, a0, a1, up, kind) => quad(on(x0, a0, up), on(x1, a0, up), on(x1, a1, up), on(x0, a1, up), [0, -R2, -R2], kind, [x0, x1, a0, a1]);
    /** a bar on the slope, `deep` into the room, `out` through the roof */
    const bar = (x0, x1, a0, a1, deep, out, kind) => {
      slope(x0, x1, a0, a1, -deep, kind);
      for (const x of [x0, x1]) quad(on(x, a0, out), on(x, a1, out), on(x, a1, -deep), on(x, a0, -deep), [x === x0 ? -1 : 1, 0, 0], kind, [a0, a1, 0, deep + out]);
      for (const a of [a0, a1]) quad(on(x0, a, out), on(x1, a, out), on(x1, a, -deep), on(x0, a, -deep), a === a0 ? [0, -R2, R2] : [0, R2, -R2], kind, [x0, x1, 0, deep + out]);
    };
    const done = () => { const g = kit.keep(new THREE.BufferGeometry()); for (const [n, a, s] of [["position", pos, 3], ["normal", nor, 3], ["info", inf, 4], ["rim", rim, 4]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); g.setIndex(idx); return g; };
    return { quad, box, slope, bar, done, on };
  };
  const W2 = WW / 2, B1 = WW / 6;
  const bars = (s, shift = 0) => { for (const x of [-B1, B1]) s.bar(x - 0.024, x + 0.024, WA - shift, WB - shift, 0, 0.05, 4); for (const k of [1, 2]) { const a = WA + ((WB - WA) * k) / 3 - shift; s.bar(-W2, W2, a - 0.022, a + 0.022, 0, 0.05, 4); } };
  const shell = (door) => {
    const s = pieces(), h = DW / 2, fr = 0.115, top = 3.6;
    s.quad([-HW, 0, 0], [HW, 0, 0], [HW, 0, LEN], [-HW, 0, LEN], [0, 1, 0], 0, [-HW, HW, 0, LEN]);
    for (const k of [-1, 1]) { s.quad([k * HW, 0, 0], [k * HW, 0, LEN], [k * HW, HL, LEN], [k * HW, HL + LEN, 0], [-k, 0, 0], 1, [0, LEN, 0, HL]); s.box(k > 0 ? HW - 0.03 : -HW, k > 0 ? HW : -HW + 0.03, 0, 0.15, 0, LEN - T, 4); }
    s.slope(-HW, -W2, 0, top, 0, 2); s.slope(W2, HW, 0, top, 0, 2); s.slope(-W2, W2, 0, WA, 0, 2); s.slope(-W2, W2, WB, top, 0, 2);
    for (const [x0, x1, a0, a1] of [[-W2 - 0.08, -W2, WA - 0.08, WB + 0.08], [W2, W2 + 0.08, WA - 0.08, WB + 0.08], [-W2, W2, WA - 0.08, WA], [-W2, W2, WB, WB + 0.08]]) s.bar(x0, x1, a0, a1, 0.06, 0.1, 4);
    if (door) {
      bars(s); s.slope(-W2, W2, WA, WB, 0.04, 6);
      const { y0, y1, w } = LIT; for (const [a, b, c, d] of [[-HW, -h, 0, y0], [h, HW, 0, y0], [-h, h, DH, y0], [-HW, -w, y0, HL], [w, HW, y0, HL], [-w, w, y1, HL]]) s.box(a, b, c, d, LEN - T, LEN, 3);
      for (const x of [-B1, B1]) s.box(x - 0.02, x + 0.02, y0, y1, LEN - T * 0.7, LEN - T * 0.3, 4);
      for (const [z0, z1] of [[LEN - T - 0.035, LEN - T], [LEN, LEN + 0.035]]) { s.box(-h - fr, -h, 0, DH, z0, z1, 4); s.box(h, h + fr, 0, DH, z0, z1, 4); s.box(-h - fr - 0.04, h + fr + 0.04, DH, DH + 0.13, z0 - 0.015, z1 + 0.015, 4); }
    } else {
      s.box(-HW, HW, 0, HL, LEN - T, LEN, 3);
      // the ladder
      const z = (y) => LEN - LAD.zx + (LAD.zx - WA - 0.05) * (y / LAD.h);
      for (const k of [-1, 1]) { const x0 = k * LAD.w - 0.028, x1 = k * LAD.w + 0.028, a = z(0), b = z(LAD.h + 0.12), y1 = LAD.h + 0.12;
        s.quad([x0, 0, a - 0.05], [x1, 0, a - 0.05], [x1, y1, b - 0.05], [x0, y1, b - 0.05], [0, 0.4, -0.92], 7, [x0, x1, 0, y1]);
        for (const x of [x0, x1]) s.quad([x, 0, a - 0.05], [x, 0, a + 0.05], [x, y1, b + 0.05], [x, y1, b - 0.05], [x === x0 ? -1 : 1, 0, 0], 7, [0, 0.1, 0, y1]); }
      for (let y = LAD.step; y < LAD.h; y += LAD.step) s.box(-LAD.w + 0.028, LAD.w - 0.028, y - 0.022, y + 0.022, z(y) - 0.045, z(y) + 0.03, 7);
    }
    return s.done();
  };
  const leafShape = (() => { const s = pieces(); s.box(0, DW, 0.01, DH, -0.05, 0, 5); for (const z of [-0.08, 0.004]) { s.box(DW - 0.15, DW - 0.06, 1.1, 1.118, z, z + 0.026, 4); } return s.done(); })();
  const sashShape = (() => { const s = pieces(); bars(s); for (const [x0, x1, a0, a1] of [[-W2, -W2 + 0.05, WA, WB], [W2 - 0.05, W2, WA, WB], [-W2, W2, WA, WA + 0.05], [-W2, W2, WB - 0.05, WB]]) s.bar(x0, x1, a0, a1, 0.01, 0.05, 4); return s.done(); })();
  const SHOWN = 7, shapes = [shell(true), shell(false)];
  const put = (g) => { const m = new THREE.Mesh(g, paper); m.frustumCulled = false; world.add(m); return m; };
  const rooms = Array.from({ length: SHOWN }, () => put(shapes[0])), leaves = Array.from({ length: SHOWN }, () => put(leafShape)), sash = put(sashShape), hinge = new THREE.Group();
  sash.position.set(0, -(HL + WB), LEN - WB); hinge.add(sash); world.add(hinge);

  // ---- who goes there
  const inkFn = X.wgslFn(`fn person(uv: vec2f, wp: vec3f, sun: vec3f, eye: vec3f, view: vec4f, da: vec4f, db: vec4f, room: vec4f, day: vec4f, tint: vec3f, who: vec4f, cell: vec4f, blow: f32, map: texture_2d<f32>, smp: sampler) -> vec4f {
    v_sun = sun; v_da = da; v_db = db; v_room = room;
    let p = vec3f(wp.x, wp.y, -wp.z);
    var w = vec2f(select(1.0 - uv.x, uv.x, who.w > 0.0), uv.y);
    let tall = uv.y * ${f(CELL.h / 100)} - ${f(CELL.foot / 100)}; w.x += blow * (0.030 * smoothstep(1.46, 1.12, tall) * smoothstep(1.02, 1.10, tall) + 0.022 * smoothstep(0.80, 0.52, tall) * smoothstep(0.44, 0.52, tall)) * smoothstep(0.62, 0.30, w.x); let c = vec2f((cell.x + w.x) * cell.z, 1.0 - (cell.y + 1.0 - w.y) * cell.w);
    let t = textureSample(map, smp, c);
    let l = normalize(vec2f(sun.x * 1.6 * who.w, 1.0)); let o = textureSampleLevel(map, smp, c + l * vec2f(cell.z / ${f(CELL.w)}, cell.w / ${f(CELL.h)}) * 1.6, 0.0).a;
    let s = max(t.rgb / max(t.a, 0.001), vec3f(0.0)); let col = select(1.055 * pow(s, vec3f(1.0 / 2.4)) - 0.055, s * 12.92, s <= vec3f(0.0031308));
    let lit = sunAt(p, 0.01, vec3f(0.0, 0.0, 1.0)) * day.z;
    let front = lit * smoothstep(0.05, -0.12, sun.z);
    var k = col * mix(0.50, 1.02, smoothstep(0.35, 1.1, day.x)) * (0.97 + 0.06 * noise(uv * 190.0));
    k = mix(k, col * 1.42 + tint * vec3f(0.050, 0.044, 0.020), front);
    k = mix(k, tint, clamp(t.a - o, 0.0, 1.0) * (0.22 + 0.7 * lit) * step(0.02, p.y - who.z + 0.1));
    // under the open window: the light of the sky from above on hair, face and shoulders
    let o2 = textureSampleLevel(map, smp, c + vec2f(0.25, 1.0) * vec2f(cell.z / ${f(CELL.w)}, cell.w / ${f(CELL.h)}) * 3.2, 0.0).a;
    let above = room.w * smoothstep(0.7, 1.5, p.y - who.z);
    k = mix(k, tint * 0.98, above * (clamp(t.a - o2, 0.0, 1.0) * 0.85)); k = mix(k, tint, above * smoothstep(0.75, 0.9, col.r) * step(col.b, 0.99) * 0.9);
    return vec4f(toLinear(k), t.a);
  }${PRIVATE}${NOISE}${LINEAR}${SUNLIGHT}`);
  const ink = kit.keep(new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  ink.fragmentNode = inkFn({ uv: X.uv(), wp: X.positionWorld, ...given });
  const person = new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(CELL.w / 100, CELL.h / 100)), ink); person.frustumCulled = false; world.add(person);

  // ---- in front: the sheet that everything stands on, the keyhole's own sheets, the sun on its rim, the lock plate
  const front = kit.layer(), COMMON = KEY + `
    fn shade(v: f32) -> vec3f { return ramp(v); }${RAMP}`;
  const DESK = { d: 300, tilt: (42 * Math.PI) / 180, y0: -192 }, S42 = Math.sin(DESK.tilt), C42 = Math.cos(DESK.tilt);
  const TOP = -123, DOWN = -237, EDGE = 15, SIDE = [-330, 352];
  const ground = kit.shade(front, COMMON + `
    fn paint(p0: vec2f, uv: vec2f) -> vec4f {
      let p = p0 + vec2f(${f(KX + 12)}, -190.0);
      let v = ${f(DESK.d)} * (${f(DESK.y0)} - p.y) / (p.y * ${f(S42)} - ${f(C42 * DESK.d)}); let k = (${f(DESK.d)} + v * ${f(S42)}) / ${f(DESK.d)};
      let q = vec2f((p.x - ${f(KX)}) * k, v);                            // on the sheet
      let rough = (noise(p * 0.035) - 0.5) * 2.4 + (noise(p * 0.33) - 0.5) * 0.5;
      let top = max(max(q.x - ${f(SIDE[1])}, ${f(SIDE[0])} - q.x) / k + rough, max(p.y - ${f(TOP)}, ${f(DOWN)} - p.y) + rough * 0.5);
      // the cut front: many sheets
      let lay = (${f(DOWN)} - p.y + rough * 0.5) / ${f(EDGE)}; let e0 = (p.x - ${f(KX)}) * ${f((DESK.d - 35 * S42) / DESK.d)};
      let n = floor(lay * 6.0); let h = hash21(vec2f(n, floor(p.x * 0.02 + 3.0 * noise(vec2f(p.x * 0.01, n)))));
      let cutd = max(max(e0 - ${f(SIDE[1])}, ${f(SIDE[0])} - e0) + rough + 2.0 * hash21(vec2f(n, 2.0)), max(-lay, lay - 1.0) * ${f(EDGE)});
      let e = ramp((0.68 + 0.14 * h + 0.05 * noise(vec2f(p.x * 0.5, n * 7.0)) - 0.30 * smoothstep(0.62, 0.9, fract(lay * 6.0)) - 0.10 * lay) * mix(0.78, 1.0, u.day)) * mix(vec3f(1.0), vec3f(0.62, 0.90, 0.94), u.eve);
      let fib = noise(q * vec2f(0.9, 1.3)) * 0.5 + noise(q * vec2f(0.05, 1.9) + 3.0) * 0.3 + noise(q * 0.06) * 0.3;
      // boards, scored; they run on from the rooms
      let b = q.x / 43.0 + 0.5; let line = 1.0 - smoothstep(0.3, 1.0, abs(fract(b) - 0.5) * -43.0 + 21.5);
      let base = (0.80 + 0.07 * (fib - 0.55) + 0.012 * (hash21(vec2f(floor(b), 9.0)) - 0.5)) * mix(0.80, 1.0, u.day);
      var c = ramp(base - 0.055 * line);
      // the light: a field of it for the words, let in from one side as by a door; and what falls straight out of the keyhole
      let slant = q.x + (q.y - 12.0) * u.lean; let wave = (noise(vec2f(q.y * 0.045, 3.0 + u.t * 0.4)) - 0.5) * 46.0 * u.cloud;
      let now = max(max(u.field.x - slant, slant - u.field.y), slant - u.sweep.x);
      let old = max(max(u.field.z - slant, slant - u.field.w), u.sweep.x - slant);
      let left = min(now, old); let open = max(left, u.sweep.y + wave - slant);
      let ang = (p.x - ${f(KX)} + u.lean * 8.0) / (${f(YH)} - p.y); let bar = abs(abs(ang) - 0.21) * 200.0 - 2.6;
      let fall = max(max(abs(ang) - 0.64, 0.0) * 200.0, -bar) + 60.0 * (1.0 - u.fall) - 0.5;
      let sunny = mix(u.light, u.sky, u.bars * smoothstep(52.0, -30.0, q.y)) * (0.965 + 0.05 * fib) - 0.025 * line; let warm = mix(sunny, sunny * vec3f(1.0, 0.955, 0.80), 0.75);
      // where there are no words, and at last, the window itself lies on it, panes and bars, as far as its blind is open
      let wx = abs(slant - 6.0); let win = max(max(wx - u.width, slant - 6.0 + u.width - 2.0 * u.width * u.blind), 72.0 - 112.0 * u.win - q.y);
      let bars = min(abs(wx - u.width * 0.335) - 2.7 * u.bars, min(abs(q.y - 33.0), abs(q.y - 4.0)) - 1.9 * u.bars) + 1.0 - u.bars; let whole = max(q.y - mix(90.0, 61.0, u.bars), mix(-70.0, -25.0, u.bars) - q.y);
      let on = max(1.0 - smoothstep(-0.7, 0.7, open), 1.0 - smoothstep(-0.7, 0.7, win)) * smoothstep(-0.6, 0.6, bars) * (1.0 - smoothstep(-0.6, 0.6, whole));
      c = mix(c, vec3f(0.235, 0.455, 0.560) * (0.36 + 0.82 * base) - 0.045 * line, u.eve);
      c = mix(c, mix(u.light * vec3f(1.0, 0.93, 0.72), sunny, smoothstep(0.5, 3.0, max(-open, -win))), on);
      c = mix(c, warm, (1.0 - smoothstep(-0.6, 0.6, fall)));
      // the shadow of the edge that lets it in, and of the keyhole's feet
      c = mix(c, ramp(base * 0.80), 0.7 * (1.0 - u.eve) * (1.0 - on) * smoothstep(20.0, 0.0, slant - u.sweep.x) * step(u.sweep.x, slant) * step(slant, u.field.y) * step(u.field.x, slant));
      let foot = p + vec2f(u.lean * 5.0 * sign(p.x - ${f(KX)}), 0.0); let d = key(vec2f(foot.x, ${f(FOOT)} + (${f(FOOT)} - p.y) * 0.25));
      c = mix(c, ramp(base * 0.72), 0.62 * inside(max(-d - 1.0, d - ${f(RIM - 1)})) * step(p.y, ${f(FOOT + 3)}) * step(${f(FOOT - 2.6)}, p.y));
      c = mix(c, vec3f(1.0, 0.998, 0.985), 0.7 * smoothstep(-1.7, -0.6, top));
      return over(vec4f(e, inside(cutd)), vec4f(c, inside(top)));
    }`, { w: 860, h: 150, x: KX + 12, y: -190, uniforms: { day: 1, light: "#fffaf0", lean: 0, field: [0, 0, 0, 0], sweep: [900, -900], cloud: 0, fall: 0, eve: 0, win: 0, bars: 0, width: 236, blind: 1, sky: "#a9d3d3" } });
  const notch = kit.canvas(1024, 4, (g, w, h) => { g.fillStyle = "#000"; g.fillRect(0, 0, w, h); for (const l of lines) { const x = (l.start / end) * w; const s = g.createLinearGradient(x - 3.4, 0, x + 3.4, 0); s.addColorStop(0, "#000"); s.addColorStop(0.5, "#fff"); s.addColorStop(1, "#000"); g.globalCompositeOperation = "lighter"; g.fillStyle = s; g.fillRect(x - 3.4, 0, 6.8, h); } }, 1);
  notch.colorSpace = THREE.NoColorSpace; notch.generateMipmaps = false; notch.minFilter = THREE.LinearFilter; notch.needsUpdate = true;
  const A0 = (232 * Math.PI) / 180, TURN = (-284 * Math.PI) / 180, RS = KR + RIM * 0.5;
  const plate = kit.shade(front, COMMON + `
    fn paint(p0: vec2f, uv: vec2f) -> vec4f {
      let p = p0 + vec2f(${f(KX)}, 58.0);
      let hand = (noise(p * 0.045) - 0.5) * 2.2 + (noise(p * 0.21) - 0.5) * 0.8;
      let vp = vec2f(${f(KX)}, ${f(YH)}); var o = vec4f(0.0);
      // the shadow of the last sheet on the rooms behind it
      let fib = noise(p * vec2f(0.8, 1.1)) * 0.55 + noise(p * vec2f(0.06, 1.5)) * 0.3 + noise(p * vec2f(1.6, 0.09)) * 0.25;
      var before = 0.0; var dn = 0.0;
      let s5 = 1.0 + 0.030 * 4.0; let q5 = (p + u.sun * 9.0 - vp) * s5 + vp + u.look * 4.0;
      o = vec4f(shade(0.12), 0.34 * inside(-key(q5) / s5 - 1.0) * inside(key(p) - 4.0) * step(${f(FOOT)}, p.y));
      for (var i = 4; i >= 0; i--) {
        let k = f32(i); let s = 1.0 + 0.030 * k; let q = (p - vp) * s + vp + u.look * k;
        let d = key(q) / s + hand * select(0.6, 1.0, i == 0) + (hash21(vec2f(k, 5.0)) - 0.5);
        let s1 = 1.0 + 0.030 * (k - 1.0); let q1 = (p + u.sun * 3.6 - vp) * s1 + vp + u.look * (k - 1.0);
        let sh = select(0.0, inside(-key(q1) / s1 - 0.5), i > 0);
        var v = (0.93 - 0.055 * k + 0.05 * (fib - 0.55)) * mix(1.0, u.day, min(1.0, 0.35 + 0.2 * k)) * (1.0 - 0.26 * sh);
        var c = shade(v);
        let e = 1.2; let g = normalize(vec2f(key(q + vec2f(e, 0.0)) - key(q - vec2f(e, 0.0)), key(q + vec2f(0.0, e)) - key(q - vec2f(0.0, e))) + vec2f(0.0001));
        // the cut: a narrow face, light where it looks to the sun
        c = mix(c, shade(clamp(0.72 - 0.34 * dot(g, u.sun), 0.0, 1.0) * mix(1.0, u.day, 0.5)), 1.0 - smoothstep(1.6, 2.4, d));
        if (i == 0) {
          let a = atan2(p.y - ${f(KY)}, p.x - ${f(KX)}); let t = fract((${f(A0)} - a) / 6.2831853 + 1.0) * 6.2831853 / ${f(-TURN)};
          let n = tex.notch(vec2f(t, 0.5)).r * step(t, 1.0) * step(${f(SK[1] - 4)}, p.y);
          let out = d - ${f(RIM)} + 6.0 * n;
          c = mix(c, vec3f(1.0, 0.999, 0.99), 0.8 * smoothstep(-2.2, -0.8, out));
          for (var j = 0; j < 2; j++) { let an = select(${f(A0)}, ${f(A0 + TURN)}, j == 1); let dir = vec2f(cos(an), sin(an)); let o2 = vec2f(${f(KX)}, ${f(KY)}); c = mix(c, shade(0.40), inside(sdSegment(p, o2 + dir * ${f(KR + 3.5)}, o2 + dir * ${f(KR + RIM - 2)}) - 0.55)); }
          let far = length(p - u.disc); c = mix(c, c * vec3f(1.0, 0.94, 0.76), 0.55 * exp(-far / 34.0) * u.warm);
          let sd = max(length(p - u.disc + u.sun * 3.6) - 13.8, dot(p, u.slit.xy) - u.slit.z); c = mix(c, shade(0.60), 0.5 * inside(sd));
          o = over(o, vec4f(c, inside(max(-d, out)) * step(${f(FOOT)}, p.y)));
        } else { o = over(o, vec4f(c, inside(-d) * inside(key(p) - 6.0) * step(${f(FOOT)}, p.y))); }
      }
      return o;
    }`, { w: 330, h: 410, x: KX, y: 58, uniforms: { sun: [0, 1], day: 1, look: [0, 0], disc: [0, 0], warm: 1, slit: [0, 1, 999] }, textures: { notch } });

  const disc = kit.shade(front, `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let a = atan2(p.y, p.x); let d = length(p) - 14.0 - 0.22 * sin(a * 4.0 + 1.0) - 0.12 * sin(a * 9.0);
      let g = p / max(length(p), 0.01); var c = u.ink * (0.965 + 0.06 * noise(p * 1.2));
      c = mix(c, mix(u.ink * vec3f(0.86, 0.78, 0.66), vec3f(1.0, 0.985, 0.88), smoothstep(-0.3, 0.7, dot(g, vec2f(-0.5, 0.86)))), smoothstep(-1.7, -0.9, d));
      return vec4f(c, inside(d) * inside(dot(p, u.slit.xy) - u.slit.z));
    }`, { w: 44, h: 44, uniforms: { ink: "#f3cd62", slit: [0, 1, 99] } });

  // ---- a key of card stands in the sheet: its bow is the button, its tag has the names
  const BOW = { x: KX + 286, y: -46 };
  const lock = kit.shade(front, COMMON + `
    fn form(p: vec2f) -> f32 {
      let bow = length(p) - 27.0;
      let stem = min(sdBox(p - vec2f(0.0, -62.0), vec2f(4.6, 38.0), 0.6), min(sdBox(p - vec2f(0.0, -31.0), vec2f(9.0, 2.6), 1.0), sdBox(p - vec2f(0.0, -38.5), vec2f(7.0, 2.0), 0.8)));
      let bit = max(sdBox(p - vec2f(13.0, -80.0), vec2f(9.5, 9.0), 0.6), -min(sdBox(p - vec2f(14.5, -80.0), vec2f(2.0, 5.0), 0.3), sdBox(p - vec2f(23.0, -80.0), vec2f(3.6, 1.7), 0.2)));
      return min(bow, min(stem, bit)) + (noise(p * 0.2) - 0.5) * 0.7;
    }
    fn paint(p0: vec2f, uv: vec2f) -> vec4f {
      let p = p0 + vec2f(0.0, -36.0); let up = vec2f(-0.42, 0.9); let ground = -95.0;
      let fib = noise(p * vec2f(0.8, 1.1)) * 0.55 + noise(p * vec2f(0.06, 1.5)) * 0.3 + noise(p * vec2f(1.6, 0.09)) * 0.25;
      var o = vec4f(0.0);
      // four sheets glued: the thickness goes back to the right
      for (var i = 3; i >= 1; i--) { let b = form(p - vec2f(1.35, 0.55) * f32(i)); o = over(o, vec4f(shade((0.60 + 0.10 * f32(i % 2)) * mix(0.8, 1.0, u.day)), inside(b))); }
      let d = form(p); let r = length(p);
      var c = shade((0.93 + 0.05 * (fib - 0.55)) * mix(0.90, 1.0, u.day)); c = mix(c, vec3f(1.0, 0.999, 0.99), 0.8 * smoothstep(-1.9, -0.8, d));
      let lift = 2.0 + 1.8 * u.hover;
      c = mix(c, shade(0.58), 0.62 * inside(length(p + up * lift) - 21.0));
      var t = shade((0.97 + 0.05 * (fib - 0.5)) * mix(0.92, 1.0, u.day)); t = mix(t, shade(0.74 + 0.26 * dot(p / max(r, 0.01), up)), smoothstep(-2.0, -1.0, r - 21.0));
      c = mix(c, t, inside(r - 21.0));
      // the sign is cut through: blue shade in the hole, its upper edge throws a shadow in
      let q = p + vec2f(1.6, 0.0) * (1.0 - u.on); let s = q + up * 2.0;
      let tri = max(-q.x - 5.4, dot(vec2f(q.x, abs(q.y)), vec2f(0.5, 0.866)) - 5.6); let two = sdBox(vec2f(abs(q.x) - 4.9, q.y), vec2f(2.7, 8.4), 0.4);
      let tri2 = max(-s.x - 5.4, dot(vec2f(s.x, abs(s.y)), vec2f(0.5, 0.866)) - 5.6); let two2 = sdBox(vec2f(abs(s.x) - 4.9, s.y), vec2f(2.7, 8.4), 0.4);
      c = mix(c, mix(shade(0.08), shade(0.30), inside(mix(tri2, two2, u.on))), inside(mix(tri, two, u.on)));
      o = over(o, vec4f(c, inside(d)));
      // it stands in a slit; its shadow lies on the sheet
      let g = p.y - ground; o = vec4f(o.rgb, o.a * step(0.0, g));
      let sh = sdBox(vec2f(p.x - 3.0, g + 1.0), vec2f(8.5, 1.6), 0.6);
      return over(vec4f(shade(0.34), 0.42 * inside(sh) * step(g, 1.0)), o);
    }`, { w: 80, h: 136, x: BOW.x, y: BOW.y - 36, uniforms: { day: 1, hover: 0, on: 1 } });
  const tag = new THREE.Group(); tag.position.set(BOW.x + 5, BOW.y - 38, 1); front.add(tag);
  const NAME = { font: "mincho", relief: -0.45 }, title = kit.text(tag, song.title || " ", { ...NAME, size: 14.5, weight: 600, spacing: 0.05, color: "#2f4160" }), artist = kit.text(tag, song.artist || " ", { ...NAME, size: 10.5, weight: 500, spacing: 0.08, color: "#546a87" });
  if (title.w > 118) title.scale.setScalar(118 / title.w);
  if (artist.w > 104) artist.scale.setScalar(104 / artist.w);
  const TW = Math.max(62, Math.min(118, title.w), Math.min(104, artist.w)) + 32, TX = 13;
  title.position.set(TX + 20 + (TW - 32) / 2, -11, 0); artist.position.set(TX + 20 + (TW - 32) / 2, -26.5, 0);
  const label = kit.shade(tag, COMMON + `
    fn paint(p0: vec2f, uv: vec2f) -> vec4f {
      let p = p0 + vec2f(${f(TW / 2 + 6)}, -18.0); let q = p - vec2f(${f(TX + TW / 2)}, -18.0); let h = vec2f(${f(TW / 2)}, 17.5);
      let body = max(sdBox(q, h, 0.8), dot(vec2f(-q.x - h.x, abs(q.y) - h.y), vec2f(0.7071)) + 6.0) + (noise(p * 0.16) - 0.5) * 0.9;
      let hole = length(p - vec2f(${f(TX + 9)}, -18.0)) - 2.7;
      let fib = noise(p * vec2f(0.8, 1.1)) * 0.55 + noise(p * vec2f(0.06, 1.5)) * 0.3 + noise(p * vec2f(1.6, 0.09)) * 0.25;
      var c = shade((0.94 + 0.05 * (fib - 0.55)) * mix(0.90, 1.0, u.day)); c = mix(c, vec3f(1.0, 0.999, 0.99), 0.8 * smoothstep(-1.8, -0.8, body));
      c = mix(c, shade(0.70), 0.7 * (1.0 - smoothstep(0.4, 1.4, abs(hole - 1.6))));
      var o = over(vec4f(shade(0.60), inside(max(sdBox(q - vec2f(1.0, -1.3), h, 0.8), dot(vec2f(-q.x - h.x, abs(q.y) - h.y), vec2f(0.7071)) + 6.0))), vec4f(c, inside(body)));
      o = vec4f(o.rgb, o.a * (1.0 - inside(hole)));
      let bow = sin(clamp(p.x / ${f(TX + 9)}, 0.0, 1.0) * PI) * 4.0;
      let thread = max(abs(p.y + 18.0 * smoothstep(0.0, ${f(TX + 9)}, p.x) + bow) - 0.7, max(-p.x - 2.0, p.x - ${f(TX + 9)}));
      return over(o, vec4f(shade(0.36), inside(thread)));
    }`, { w: TW + 30, h: 50, x: TW / 2 + 6, y: -18, uniforms: { day: 1 } });
  label.renderOrder = title.renderOrder - 0.5;

  // ---- the words, printed on the sheet by the light
  const desk = kit.layer({ fov: (2 * Math.atan(270 / DESK.d) * 180) / Math.PI, at: [0, 0, DESK.d], look: [0, 0, 0] }), page = new THREE.Group();
  desk.camera.setViewOffset(960, 540, -KX, 0, 960, 540);
  page.position.set(0, DESK.y0, 0); page.rotation.x = -DESK.tilt; desk.add(page);
  const WAIT = "#9db2c6", SUNG = "#1c2a44", SIZE = 39, LEAD = 0.5, HOLD = 2.4, GONE = 0.9;
  const wide = (x) => [...x].reduce((a, c) => a + (c.charCodeAt(0) < 256 ? (c === " " ? 0.3 : 0.53) : 1), 0) * SIZE * 1.01;
  /** a line in one row or two, broken where it breathes */
  const rows = lines.map((l) => {
    const c = [...l.text.trim()], x = l.text.trim(); if (wide(x) < SIZE * 12.6) return { text: x, w: wide(x) * 1.14 };
    let best = null;
    for (let i = 2; i < c.length - 1; i++) {
      const a = c[i - 1], b = c[i], kana = /\p{Script=Hiragana}/u, latin = /[\p{Script=Latin}\d'’]/u;
      if (/[、。，．！？!?」）ー〜っゃゅょぁぃぅぇぉッャュョァィゥェォ…\s]/.test(b) || (latin.test(a) && latin.test(b))) continue;
      const cost = /[\s、。！？]/.test(a) ? 0 : kana.test(a) && !kana.test(b) ? 1.6 : 7, one = c.slice(0, i).join("").trim(), two = c.slice(i).join("").trim(), w = Math.max(wide(one), wide(two)), p = w / SIZE + cost;
      if (!best || p < best.p) best = { p, w, text: one + "\n" + two };
    }
    return best ?? { text: x, w: wide(x) };
  });
  /** the light on the sheet, all from the song's time: how far it has come, how far the cloud, which lines it holds */
  const last_ = Math.max(236, lines.length ? Math.min(rows.at(-1).w, 566) / 2 + 42 : 0); // the last one gets the light of the whole window
  const narrow = (t) => lerp(last_, 138, smooth((t - plan.said) / 2.6));
  const field = (t) => {
    let l = null; for (const x of lines) { if (x.start - LEAD > t) break; l = x; }
    if (!l) return { l, sweep: 900, cloud: 900, soft: 0, now: [0, 0], old: [0, 0] };
    const span = (i) => { const w = i === lines.length - 1 ? last_ : Math.min(rows[i].w, 566) / 2 + 42; return [-w + 6, w + 6]; }, before = lines[l.i - 1], next = lines[l.i + 1], out = next ? Math.min(l.end + HOLD, next.start - LEAD) : Infinity;
    const held = before && l.start - LEAD - before.end <= HOLD, now = next ? span(l.i) : [6 - narrow(t), 6 + narrow(t)], old = held ? span(l.i - 1) : [0, 0], a = Math.min(now[0], old[0]) - 60, b = Math.max(now[1], old[1]) + 60;
    const leaves = next && next.start - LEAD - l.end > HOLD, u = clamp((t - out) / GONE);
    return { l, sweep: t < l.start ? lerp(a, b, 1 - (1 - clamp((t - l.start + LEAD) / LEAD)) ** 1.8) : 900, cloud: leaves && u > 0 ? lerp(now[0] - 60, now[1] + 70, u) : -900, soft: leaves && u > 0 ? 1 : 0, now, old, gone: leaves && u >= 1 };
  };
  /** how far the window's light has come over the empty sheet, while nothing is sung */
  const empty = (t) => {
    let l = null; for (const x of lines) { if (x.start > t) break; l = x; }
    const next = l ? lines[l.i + 1] : lines[0], a = l ? l.end + HOLD + GONE : 0.4, b = next ? next.start - LEAD : end; if (l && !next) return 0;
    return b - a < 3.5 ? 0 : smooth((t - a) / 1.8) * smooth((b - t) / 1.1);
  };
  let lit = field(0), lean = 0, now = 0;
  kit.lyrics(page, {
    font: "mincho", size: SIZE, weight: 600, lineHeight: 1.15, spacing: 0.01, color: WAIT, sungColor: SUNG, relief: -0.35, lead: LEAD, tail: GONE, hold: HOLD,
    place(t, l) {
      t.set(rows[l.i].text);
      let k = 0; for (const c of t.chars) { while (k < l.chars.length - 1 && l.chars[k].c !== c.c) k++; c.start = l.chars[k]?.start ?? l.start; c.end = l.chars[k]?.end ?? l.end; k++; }
      const one = !rows[l.i].text.includes("\n"); t.scale.setScalar(Math.min(one ? 1.14 : 1, 566 / t.w)); t.position.set(6, one ? 4 : 7, 0);
    },
  }, (c, s) => {
    const x = s.text.position.x + c.home.x * s.text.scale.x + (s.text.position.y + c.home.y - 12) * lean, i = lit.l ? lit.l.i : -1;
    c.alpha = s.line.i === i ? clamp((lit.sweep - x) / 26) * clamp((x - lit.cloud) / 30) * clamp((plan.said + 0.9 - now) / 1.3) : s.line.i === i - 1 ? clamp((x - lit.sweep) / 26) : 0;
    c.x = c.y = c.rot = 0; c.scale = 1;
  });

  // ---- what flies out of it when all doors stand open: birds folded from card, and scraps the wind has torn off
  const BIRDS = 18, SCRAPS = 80;
  // where the stars come to rest: over the desktop, and three on the sheet (x from the keyhole's middle, y, size, lying down)
  const STARS = [[-262, 128, 13], [-214, 206, 8], [-338, 176, 9], [-300, 44, 7], [-206, 60, 5.5], [-352, 84, 5], [206, 196, 12], [272, 128, 8], [330, 188, 10], [372, 92, 6], [226, 74, 5.5], [-238, -168, 12, 1], [186, -206, 13, 1], [-40, -216, 9, 1]];
  const TRIS = BIRDS * 14 + SCRAPS * 2 + STARS.length * 8, air = kit.layer();
  const flock = (() => {
    const g = kit.keep(new THREE.BufferGeometry()), P = new THREE.BufferAttribute(new Float32Array(TRIS * 9), 3), C = new THREE.BufferAttribute(new Float32Array(TRIS * 9), 3);
    for (const x of [P, C]) x.setUsage(THREE.DynamicDrawUsage); g.setAttribute("position", P); g.setAttribute("color", C);
    const mesh = new THREE.Mesh(g, kit.keep(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }))); mesh.frustumCulled = false; air.add(mesh);
    const pal = ["#5d7b9b", "#a9c2d6", "#dfe9ef", "#fbfaf3", "#fff0c4"].map((x) => { const c = new THREE.Color(x); return [c.r, c.g, c.b]; }), n = [0, 0, 0];
    let at_ = 0;
    const tri = (a, b, c, day) => {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      n[0] = uy * vz - uz * vy; n[1] = uz * vx - ux * vz; n[2] = ux * vy - uy * vx; const l = Math.hypot(...n) || 1, s = n[2] < 0 ? -1 : 1, k = clamp(0.30 + 0.75 * ((s * (n[0] * -0.42 + n[1] * 0.62 + n[2] * 0.42)) / l)) * 3.6 * day, i = Math.min(3, Math.floor(k)), q = k - i;
      piece(a, b, c, pal[i], pal[i + 1], q);
    };
    const piece = (a, b, c, from, to, q) => { for (const [j, v] of [a, b, c].entries()) for (let d = 0; d < 3; d++) { P.array[at_ + j * 3 + d] = v[d]; C.array[at_ + j * 3 + d] = lerp(from[d], to[d], q); } at_ += 9; };
    const gold = ["#e2bf63", "#fffbe2"].map((x) => { const c = new THREE.Color(x); return [c.r, c.g, c.b]; });
    /** a star folded from card, four points: from the open window to its place */
    const star = (t, i) => {
      const [x1, y1, size, flat_] = STARS[i], from = (flat_ ? Math.max(finale + 4, plan.said + 0.4) : finale + 3) + (flat_ ? i - STARS.length + 3 : i) * 0.42, u = clamp((t - from) / (flat_ ? 3.4 : 5)); if (u <= 0) return;
      const e = 1 - (1 - u) ** 2.6, bow = Math.sin(Math.PI * e), x = KX + lerp(-6 + 12 * wave(i), x1, e) + (flat_ ? Math.sin(u * 7 + i) * 16 * (1 - u) : 0), y = lerp(112, y1, flat_ ? u * u : e) + (flat_ ? 26 : 34) * bow + (flat_ ? 0 : 2.4 * Math.sin(t * 0.8 + i * 1.9) * e);
      const k = size * (0.25 + 0.75 * e), turn = (1 - e) * (5 + 3 * wave(i + 20)) + (flat_ ? 0.3 * i : 0.16 * Math.sin(t * 0.5 + i)), squeeze = Math.cos((1 - e) * 9), down = flat_ ? lerp(1, 0.62, u ** 4) : 1;
      const at2 = (a, r) => [x + Math.cos(a + turn) * r * k * squeeze, y + Math.sin(a + turn) * r * k * down, 900 + i], mid = [x, y, 900 + i];
      for (let j = 0; j < 8; j++) { const a = (j * Math.PI) / 4, b = a + Math.PI / 4, m = (a + b) / 2 + turn; piece(mid, at2(a, j % 2 ? 0.36 : 1.25), at2(b, j % 2 ? 1.25 : 0.36), gold[0], gold[1], clamp(0.62 + 0.6 * Math.cos(m - 2.1) * (j % 2 ? 1 : 0.8))); }
    };
    // out of the keyhole, round to the left, over the head, and away along the body of paper into the distance
    const WAY = [[-30, -8, 0.05], [-62, 26, 0.3], [-150, 0, 0.92], [-300, 60, 1.12], [-292, 170, 0.98], [-90, 206, 0.74], [150, 158, 0.42], [352, 122, 0.14], [348, 156, 0.02]];
    const LATE = [[-6, 116, 0.03], [-44, 142, 0.2], [-150, 112, 0.6], [-268, 104, 0.95], [-338, 160, 0.9], [-300, 214, 0.62], [-214, 232, 0.36], [-150, 236, 0.14], [-128, 238, 0.02]];
    const on = (u, h, way) => { const x = clamp(u) * (WAY.length - 1), i = Math.min(WAY.length - 2, Math.floor(x)), v = x - i, p = [i - 1, i, i + 1, i + 2].map((j) => way[clamp(j, 0, WAY.length - 1)]), w = Math.sin(Math.PI * clamp(u) ** 0.8); return [0, 1, 2].map((d) => 0.5 * (2 * p[1][d] + (p[2][d] - p[0][d]) * v + (2 * p[0][d] - 5 * p[1][d] + 4 * p[2][d] - p[3][d]) * v * v + (3 * p[1][d] - p[0][d] - 3 * p[2][d] + p[3][d]) * v ** 3) + (d === 0 ? (h[0] - 0.5) * 110 * w : d === 1 ? (h[1] - 0.5) * 96 * w : 0)); };
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
    const wave = (i) => kit.hash(i * 3.7 + 1);
    /** when bird or scrap i is under way: each refrain sends its own; returns how far it is, 0..1, or -1 */
    const trip = (t, i, many, len, last) => { for (const [a, b, share] of flights) { if (i >= many * share) continue; const gap = (b - a) / Math.max(1, Math.floor((b - a) / len)); let q = (t - a) / gap - wave(i) * 0.96; const lap = Math.floor(q); if (q < 0 || a + (lap + wave(i) * 0.96) * gap > b - (last ? 0 : len * 0.45)) continue; q -= lap; if (q * gap < len) return (q * gap) / len; } return -1; };
    /** the birds leave one after the other, all as fast, each on its own lane: [which, how far 0..1] for those under way */
    const DT = 1.15, LEN_ = 7.6, birds = (t) => { const out = []; launches.forEach(([a, b, dt], f) => { for (let j = Math.max(0, Math.ceil((t - a - LEN_) / dt)); j * dt <= Math.min(t - a, b - a) && out.length < BIRDS; j++) out.push([j + f * 40, (t - a - j * dt) / LEN_]); }); return out; };
    const launches = [[burst1 + 0.3, calm1 - 3, DT], [burst2 + 0.3, Math.max(burst2 + 4, climb - 1), DT], [finale + 1.2, finale + 4.6, 1.6]];
    const flights = [[burst1 + 0.3, calm1, 0.62], [burst2 + 0.3, Math.max(burst2 + 4, climb), 1]];
    return { set(t, day) {
      at_ = 0;
      for (const [i, u] of birds(t)) {
        const h = [0.5 + 0.2 * ((i % 3) - 1), 0.5 + 0.3 * (((i * 2) % 5) / 2 - 1)], way = i >= 80 ? LATE : WAY, p = on(u, h, way), p2 = on(u + 0.012, h, way), k = p[2] * (14 + 16 * wave(i + 9));
        const F0 = unit([p2[0] - p[0], p2[1] - p[1], (p2[2] - p[2]) * 160]), bank = clamp(-F0[0] * 0.5, -0.5, 0.5), S = unit(cross(F0, unit([bank * 0.6, 0.72, 0.62]))), U = cross(S, F0);
        const f0 = t * (9.5 + 3 * wave(i + 5)) + i, glide = smooth(Math.sin(t * 0.9 + i * 2.1) * 1.4 + 0.4), a = 0.18 + 0.62 * Math.sin(f0) * glide + 0.22, b = a - 0.55 * Math.cos(f0) * glide - 0.25;
        const v = (x, y, z) => [0, 1].map((d) => KX * (1 - d) + p[d] + k * (F0[d] * x + U[d] * y + S[d] * z)).concat(200 + (i % 16) * 40 + k * (F0[2] * x + U[2] * y + S[2] * z) * 0.4);
        const NOSE = v(0.74, -0.03, 0), KEEL = v(0.12, -0.2, 0), BACK = v(-0.62, 0, 0);
        for (const s of [-1, 1]) {
          const ey = Math.sin(a) * 0.62, ez = s * (0.07 + Math.cos(a) * 0.62), ty = ey + Math.sin(b) * 0.95, tz = ez + s * Math.cos(b) * 0.95;
          const A = v(0.36, 0, s * 0.07), B = v(-0.26, 0, s * 0.06), E = v(0.44, ey, ez), G = v(0.02, ey * 0.94, ez), T = v(-0.34, ty, tz);
          tri(A, E, G, day); tri(A, G, B, day); tri(E, T, G, day);
          tri(v(-0.3, 0.02, 0), v(-0.98, 0.05, s * 0.27), v(-0.68, 0.02, 0), day); tri(NOSE, v(0.2, 0.03, s * 0.15), KEEL, day); tri(v(0.2, 0.03, s * 0.15), BACK, KEEL, day);
        }
        tri(NOSE, v(0.2, 0.03, 0.15), v(0.2, 0.03, -0.15), day); tri(v(0.2, 0.03, 0.15), BACK, v(0.2, 0.03, -0.15), day);
      }
      if (t > finale) for (let i = 0; i < STARS.length; i++) star(t, i);
      if (t < climb + 1) for (let i = 0; i < SCRAPS; i++) {
        const len = 3.6 + 2.6 * wave(i + 300), u = trip(t, i, SCRAPS, len, false); if (u < 0) continue;
        const h = wave(i + 400), g0 = wave(i + 500), dir = h * 2 - 1, out = 1 - (1 - u) ** 1.7, x = KX + Math.sign(dir) * 26 + dir * 340 * out * (0.45 + 0.55 * g0), y = 6 + 26 * Math.sin(i) + (170 * g0 - 20) * Math.sin(u * 2.2) - 120 * u * u + 9 * Math.sin(t * 3 + i);
        const k = Math.min(1, u * 5) * Math.min(1, (1 - u) * 5) * (3.4 + 4.2 * wave(i + 600)), r1 = t * (2 + 3 * h) + i, r2 = t * (1.4 + 2 * g0) + i * 2, c1 = Math.cos(r1), s1 = Math.sin(r1), c2 = Math.cos(r2), s2 = Math.sin(r2);
        const v = (a, b, c) => { const bx = a * c1 - b * s1, by = a * s1 + b * c1; return [x + k * bx, y + k * (by * c2 - c * s2), 100 + k * (by * s2 + c * c2)]; };
        const A = v(1.25, 0, 0), B = v(-1.2, 0.1, 0); tri(A, v(0.1, 0.62, 0.35), B, day); tri(A, B, v(-0.05, -0.6, 0.35), day);
      }
      g.setDrawRange(0, at_ / 3); mesh.visible = at_ > 0; P.needsUpdate = C.needsUpdate = true;
    } };
  })();

  kit.controls({ play: { x: BOW.x, y: BOW.y, r: 28 }, seek: { x: KX, y: KY, r: RS, start: A0, turn: TURN, reach: 17 } });
  kit.post({ shadow: 0.44 });

  const look = [0, 0], lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b].map((v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)); };
  let hover = 0, gust = 0;
  return {
    frame(m) {
      const t = m.t, still = 1 - m.play;
      gust = kit.follow(gust, m.playing ? clamp(m.level * 0.7 + m.high * 0.5) * at(WIND, t) : 0, m.playing ? 0.12 : 0.7, m.dt);
      const z = walked(t), speed = (walked(t + 0.1) - walked(t - 0.1)) / 0.2;
      // the lens follows, a little late, and comes closer while the other one waits
      let zc = 0, vc = 0; for (const d of [0.15, 0.5, 0.95, 1.5]) { zc += walked(t - d) / 4; vc += (walked(t - d + 0.2) - walked(t - d)) / 0.8; }
      const up = smooth((t - climb) / Math.max(1, finale - climb)), near = smooth((t - climb + 1) / Math.max(1, finale - climb + 2));
      zc += 0.42 * vc - lerp(DIST, 3.7, near) - at(plan.dolly, t);
      const base = Math.floor(zc / LEN), eyeY = lerp(EYE, 2.3, near), hy = lerp(YH, -36, near);
      look[0] = kit.follow(look[0], m.pointer.inside ? clamp((m.pointer.x - KX) / 420, -1, 1) : 0, 0.3, m.dt); look[1] = kit.follow(look[1], m.pointer.inside ? clamp(m.pointer.y / 270, -1, 1) : 0, 0.3, m.dt);
      const ex = 0.16 + look[0] * 0.34 + 0.05 * Math.sin(t * 0.31), ey = eyeY + look[1] * 0.16, cam = world.camera;
      cam.position.set(ex, ey, -zc);
      const ox = KX + (ex * F) / DIST, oy = hy + ((ey - eyeY) * F) / DIST;
      cam.setViewOffset(960, 540, -ox, oy, 960, 540);
      u.view.value.set(ox, oy, 0.005, 0.0016); u.eye.value.set(ex, ey, zc);

      // ---- the light
      const a = A0 + TURN * m.p, sx = Math.cos(a), sy = Math.sin(a), day = at(DAY, t), shine = at(SHINE, t), light = at(LIGHT, t), ahead = at(AHEAD, t);
      const lat = at(ACROSS, t), dusk = smooth((t - climb + 4) / Math.max(1, finale - climb + 2));
      u.sun.value.set(lat, 1, ahead); u.day.value.set(day, day, shine, 0); u.tint.value.set(...lin(light));
      u.room.value.set(base, last, at(BLIND, t), dusk);
      const sun2 = [sx * 0.8, 0.35 + 0.65 * Math.max(0.2, sy)], low = at(LOW, t), high = at(HIGH, t);
      sky.set({ low, mid: kit.mix(kit.mix(low, high, 0.5), "#79b0bb", dusk), high, band: [lerp(90, 34, dusk), lerp(250, 150, dusk)], look: [look[0] * 9, look[1] * 6], drift: t * 0.006, sun: [sx, sy], clouds: 1 - dusk, stars: clamp((t - finale + 5) / Math.max(4, Math.min(end - 2, finale + 9) - finale + 5)) });

      // ---- rooms and doors
      const A = [];
      rooms.forEach((r, i) => { const k = base + i; r.visible = k <= last; r.geometry = shapes[k === last ? 1 : 0]; r.position.z = -k * LEN; });
      leaves.forEach((l, i) => { const k = base + i, s = k % 2 ? -1 : 1, o = opened(k, t); A.push(o); l.visible = k < last; l.position.set((s * DW) / 2, 0, -((k + 1) * LEN)); l.scale.x = -s; l.rotation.y = s * o; });
      A.push(0); u.da.value.set(A[0], A[1], A[2], A[3]); u.db.value.set(A[4], A[5], A[6], 0);
      hinge.visible = last - base < SHOWN; hinge.position.set(0, HL + WB, -((last + 1) * LEN - WB));
      hinge.rotation.x = 0.17 * smooth((t - finale) / 4) + 0.006 * Math.sin(t * 1.3) * smooth((t - finale) / 4);

      // ---- the figure
      let row = DOES.up, k = Math.floor((m.now * 5) % DRAWN), height = 0, back = 0;
      if (up > 0) { height = LAD.step * 5.5 * up; back = (LAD.zx - WA) * (height / LAD.h) - 0.0; row = up < 1 ? DOES.climb : DOES.reach; if (up < 1) k = Math.floor((height / (2 * LAD.step)) * DRAWN) % DRAWN; }
      else if (speed > 1.75) { row = DOES.run; k = Math.floor((z / 2.3) * DRAWN) % DRAWN; }
      else if (speed > 0.12) { row = DOES.walk; k = Math.floor((z / 1.36) * DRAWN) % DRAWN; }
      else if (plan.waits(t)) row = DOES.door;
      if (still > 0.5 && up <= 0) { row = DOES.up; k = Math.floor((m.now * 4) % DRAWN); }
      const lockAt = (Math.round((z + STAND) / LEN) - 1) % 2 ? 1 : -1, face = row === DOES.door ? lockAt : 1;
      const mid = -0.02 - 0.05 * Math.sin((z / LEN) * Math.PI), x = up > 0 || t > climb - 2.6 ? lerp(-0.05, 0, smooth((t - climb + 2.6) / 2)) : mid, zf = z + back;
      person.position.set(x, CELL.h / 200 - CELL.foot / 100 + height, -zf);
      u.who.value.set(x, zf, height, face); u.cell.value.set(k, row, 1 / DRAWN, 1 / 6); u.blow.value = gust * (0.6 + 0.4 * Math.sin(m.now * 6.3));

      // ---- outside
      horn.set(zc, Math.max(6, (last + 1) * LEN - zc + 1), m.now, gust); horn.u.sun.value.set(...sun2).normalize(); horn.u.day.value.set(lerp(0.74, 1.02, smooth((day - 0.5) / 0.6)), 1, 0, 0); horn.u.light.value.set(...lin(at([[0, "#f3e3b0"], [burst1, "#fff0bd"], [burst2, "#ffe9a6"], [climb, "#ffdf8e"], [finale, "#f8efb4"], [end, "#f8efb4"]], t)));
      const A1 = A0 + TURN, rise = m.p < 0.5, sl = rise ? [Math.sin(A0) * -1, Math.cos(A0)] : [Math.sin(A1), -Math.cos(A1)], sp = rise ? A0 : A1, slit = [...sl, sl[0] * (KX + Math.cos(sp) * RS) + sl[1] * (KY + Math.sin(sp) * RS)];
      const px = KX + sx * RS, py = KY + sy * RS, d1 = smooth((day - 0.5) / 0.6);
      plate.set({ sun: sun2, day: lerp(0.72, 1, d1), look: [look[0] * -1.6, look[1] * -1.1], disc: [px, py], warm: 1 - dusk * 0.6, slit });
      const low_ = smooth((ahead - 1.2) / 0.6), gap = !lines.length ? smooth((t - 0.4) / 1.8) : t < finale ? empty(t) : 0, wide_ = gap > 0 ? 138 : narrow(t);
      now = t; lit = field(t); lean = -clamp(lat, -0.36, 0.36) * 1.4;
      ground.set({ day: d1, light: kit.mix("#eff3f2", light, gap > 0 ? 0.85 : lerp(0.18 + 0.24 * d1, 0.8, dusk)), sky: kit.mix(light, "#a9d3d3", dusk), blind: at(BLIND, t), lean, field: [...lit.now, ...lit.old], sweep: [lit.sweep, lit.cloud], cloud: lit.soft, eve: dusk, win: gap * (1 - low_) || smooth((t - finale - 0.8) / 3), bars: gap > 0 ? 1 : smooth((t - plan.said) / 2.6), width: wide_, fall: low_ });
      disc.position.set(px, py, 0); disc.set({ slit: [sl[0], sl[1], slit[2] - sl[0] * px - sl[1] * py], ink: at([[0, "#f0cd70"], [burst1, "#f6d26a"], [burst2, "#f4c558"], [end, "#efb84e"]], t) });
      hover = kit.follow(hover, m.hover === "play" ? 1 : 0, 0.08, m.dt); lock.set({ day: d1, hover, on: m.playing ? 1 : 0 }); label.set({ day: d1 }); tag.rotation.z = -0.05 + (0.02 + 0.05 * gust) * Math.sin(m.now * 2.1) + hover * 0.03;
      flock.set(t, lerp(0.72, 1, d1));
    },
  };
}

/** The way through the rooms: which door opens when, and when one goes on. Made from the lines of the song. */
function way(song, end, clamp) {
  const L = song.lines, n = L.length, steps = [], doors = new Map([[0, { t: 1.1, dur: 2.6 }]]), S = (i) => L[i].start, place = (k) => (k + 1) * LEN - STAND;
  let door = 1, burst1 = 0, calm1 = 0, burst2 = 0;
  /** door `door` opens at t; one goes `rooms` further and is there at `to` */
  const step = (t, to, rooms, dur = 1.5, wait = 0.55) => {
    for (let i = 0; i < rooms; i++) doors.set(door + i, { t: t + (rooms > 2 ? i * 0.17 : i * 3), dur: rooms > 2 ? 0.7 : dur });
    steps.push({ go: t + wait * dur, to, z0: place(door), z1: place(door + rooms) }); door += rooms;
  };
  const run = (t, to) => step(t, to, Math.max(3, Math.round(((to - t - 0.6) * 2.4) / LEN)), 0.7, 0.5);
  const last0 = n > 3 ? L[n - 1] : null, finale = last0 ? Math.min(last0.start, end - 5) : end - 9, climb = finale - Math.min(7.4, end * 0.09), arrive = climb - 2.2;
  const own = n === 22 && Math.abs(end - 213) < 8;
  steps.push({ go: Math.min(6.4, end * 0.05), to: Math.min(10.2, end * 0.12), z0: 2 * LEN - 3.9, z1: place(1) });
  if (own) {
    step(S(0), S(0) + 6.7, 1); step(S(2), S(2) + 6.4, 1); burst1 = S(4); calm1 = L[7].end + 0.6; run(burst1, calm1);
    step(calm1 + 2.6, calm1 + 8.6, 1); for (const i of [8, 9, 10, 11]) step(S(i), S(i) + 6.1, 1, i === 8 ? 2.2 : 1.4); step(L[12].start + 1, L[13].start - 0.6, 1);
    for (const i of [13, 14, 15, 16]) step(S(i), S(i) + 6, 1, 1.2); burst2 = S(17); run(burst2, arrive);
  } else {
    // any other song: a door about every seven seconds, at a line if there is one; in a refrain through all of them
    const parts = song.sections.filter((x) => x.end - x.start > 1), big = parts.filter((x) => x.kind === "chorus" && x.end - x.start > 6 && x.start < arrive - 4);
    let t = steps[0].to + 1;
    const calm = (until) => { while (t + 7 < until) { const l = L.find((x) => x.start >= t && x.start < until - 6), o = l && l.start < t + 5 ? l.start : t; step(o, o + 6, 1); t = o + 6.6; } };
    for (const c of big) { calm(c.start); const a = Math.max(t, c.start), b = Math.min(arrive, c.end); if (b - a < 4) continue; run(a, b); if (!burst1) { burst1 = a; calm1 = b; } burst2 = a; t = b + 0.8; }
    if (!burst1) { calm(end * 0.4); burst1 = burst2 = t; run(t, (t = Math.min(arrive - 1, t + end * 0.16))); calm1 = t; }
    if (burst2 === burst1) burst2 = Math.max(calm1 + 1, arrive - 12);
    calm(arrive - 1);
    if (steps.at(-1).to < arrive - 3) step(Math.max(t, arrive - 6), arrive, 1);
  }
  const s = steps.at(-1); s.z1 = (door + 1) * LEN - LAD.zx - 0.12; s.to = Math.max(s.go + 2, Math.min(arrive, climb - 0.3));
  const at0 = Math.max(4, end * 0.07);
  return { steps, doors, said: Math.min(end - 4, last0 ? last0.end + 2.4 : finale + 2), first: 0, last: door, start: 2 * LEN - 3.9, burst1, calm1, burst2: Math.max(burst2, calm1 + 0.5), climb, finale, dolly: [[0, 3.5], [1, 3.4], [at0 * 1.1, 0.1], [at0 * 1.1 + 1, 0], [end, 0]], waits: (t) => t < burst1 - 10 || steps.some((x) => t > x.go - 2.2 && t < x.go) };
}
