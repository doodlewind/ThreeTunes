export const about = {
  name: "The Long Green Train",
  note: "A green night train swings through the loess hills; the light of its windows runs along the bank and becomes the words, and the last red lamp leaves us behind.",
  palette: ["#143a2c", "#c4935a", "#ffd27a", "#0d2427"],
};

// ---- where we look from, and how the line lies. Metres; s along the line, a across it (right is +), h up.
const EYE = { f: 760, H: 9.45, pitch: 0.357, x: 8, y: -27 }, STEP = 1.25, BACK = 5, NODES = 168, FAR = 186;
const SOFT = 5, RISE = { k: 0.00012, z: 45 };
// The ways the S may lie: where it begins, its heading there, [metres, bend] piece by piece; and where the walls of the cutting stand (from, to, height), left and right.
const POSES = {
  climb: { x: -10.7, z: 17.6, yaw: 0.76, parts: [[21, 0], [28, -0.057], [13, 0], [40, 0.055], [90, -0.012]], L: [86, 112, 4.6], R: [37, 58, 6.6] },
  wide: { x: -11.9, z: 19.5, yaw: 1.0, parts: [[15, 0], [24, -0.085], [26, 0], [26, 0.040], [110, 0]], L: [68, 90, 5.0], R: [31, 58, 7.4] },
  far: { x: -11.4, z: 18.5, yaw: 0.86, parts: [[15, 0], [6, 0.008], [2, 0], [31, -0.076], [10, 0], [44, 0.052], [80, 0]], L: [17, 36, 6.2], R: [46, 70, 5.4] },
  near: { x: -12.3, z: 20.2, yaw: 1.045, parts: [[13.8, 0], [31, -0.0825], [8, 0], [44, 0.055], [120, 0]], L: [96, 134, 5.0], R: [28, 48, 6.0] },
  back: { x: -10.6, z: 18.0, yaw: 0.56, parts: [[10, 0], [14, 0.026], [4, 0], [30, -0.088], [13, 0], [40, 0.058], [90, 0]], L: [17, 31, 5.6], R: [38, 64, 6.8] },
  steep: { x: -11.4, z: 18.9, yaw: 0.92, parts: [[17, 0], [25, -0.074], [6, 0], [30, 0.068], [8, 0], [90, -0.024]], L: [66, 90, 5.4], R: [33, 52, 6.4] },
  turn: { x: -11.8, z: 19.2, yaw: 1.06, parts: [[13, 0], [24, -0.094], [22, 0], [30, 0.044], [100, 0.006]], L: [62, 84, 5.4], R: [28, 54, 6.8] },
  plain: { x: -11.2, z: 18.2, yaw: 0.84, parts: [[20, 0], [36, -0.046], [10, 0], [44, 0.040], [90, 0]], L: [84, 118, 3], R: [40, 58, 3] },
  leave: { x: -10.6, z: 18.2, yaw: 0.66, parts: [[15, 0], [34, -0.037], [6, 0], [40, 0.047], [6, 0], [90, -0.036]], L: [80, 108, 3.4], R: [96, 124, 3.6] },
};
const CAR = { len: 14, pitch: 14.8, first: 0.3, n: 9, wide: 1.55, sill: 2.02, lintel: 2.94, win: 0.47, w0: 2.92, wp: 1.36 }, RAIL2 = 3.75, GAUGE = 0.72, NEAR = RAIL2 + GAUGE, EDGE = 9.0;
const cp = Math.cos(EYE.pitch), sp = Math.sin(EYE.pitch), clip = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const rise = (z) => RISE.k * Math.max(0, z - RISE.z) ** 2;
/** where a point in space (x right, y up, z ahead) is seen on the stage, and how far away it is */
const seen = ([x, y, z]) => { const h = y - EYE.H, d = z * cp - h * sp; return [EYE.f * x / d + EYE.x, EYE.f * (h * cp + z * sp) / d + EYE.y, d]; };
const FINE = 5, E1 = STEP / FINE;
/** the headings along a pose, STEP / FINE metres apart, from BACK behind the first metre */
const headings = (o) => { const n = NODES * FINE, H = new Float32Array(n); let yaw = o.yaw, turn = 0, i = 0, end = o.parts[0][0]; for (let k = 0; k < n; k++) { const s = k * E1 - BACK; H[k] = yaw; while (s > end && i < o.parts.length - 1) end += o.parts[++i][0]; if (s > 0) turn += (o.parts[i][1] - turn) * (1 - Math.exp(-E1 / SOFT)); yaw += turn * E1; } return H; };
/** the line between two poses, as a row of places [x, z, sin, cos of its heading], STEP metres apart */
function lay(out, a, b, w) {
  const A = a.H, B = b.H, u = 1 - w, y0 = A[0] * u + B[0] * w; let x = a.x * u + b.x * w - Math.sin(y0) * BACK, z = a.z * u + b.z * w - Math.cos(y0) * BACK, k = 0;
  for (let n = 0; n < NODES; n++) { for (let j = 0; j < FINE; j++, k++) { const y = A[k] * u + B[k] * w, sn = Math.sin(y), cs = Math.cos(y); if (!j) out[n].set(x, z, sn, cs); x += sn * E1; z += cs * E1; } }
}

const LIB = `
fn h21(p: vec2f) -> f32 { var q = fract(vec3f(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn h22(p: vec2f) -> vec2f { var q = fract(vec3f(p.xyx) * vec3f(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
fn ns(p: vec2f) -> f32 { let i = floor(p); let f = fract(p); let w = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2f(1.0, 0.0)), w.x), mix(h21(i + vec2f(0.0, 1.0)), h21(i + vec2f(1.0, 1.0)), w.x), w.y); }
fn vor(p: vec2f) -> vec3f { let i = floor(p); let f = fract(p); var a = 9.0; var b = 9.0; var id = 0.0; for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let g = vec2f(f32(x), f32(y)); let d = length(g + h22(i + g) - f); if (d < a) { b = a; a = d; id = h21(i + g + 7.7); } else if (d < b) { b = d; } } } return vec3f(a, b, id); }
/** crushed stone: where we are on the stone (from its middle), how far from its edge, which stone */
fn stones(p: vec2f) -> vec4f { let i = floor(p); let f = fract(p); var a = 9.0; var b = 9.0; var id = 0.0; var o = vec2f(0.0); for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let g = vec2f(f32(x), f32(y)); let v = f - g - (0.14 + 0.72 * h22(i + g)); let d = abs(v.x) * 0.45 + 0.75 * length(v); if (d < a) { b = a; a = d; id = h21(i + g + 7.7); o = v; } else if (d < b) { b = d; } } } return vec4f(o, b - a, id); }
/** loose crumbs: where in the nearest one (in radii), how far from its middle (1 = its rim), its number */
fn crumb(p: vec2f, seed: f32) -> vec4f { let i = floor(p); let f = fract(p); var b = 9.0; var id = 0.0; var o = vec2f(0.0); for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let g = vec2f(f32(x), f32(y)); let k = h21(i + g + seed); let c = 0.18 + 0.64 * h22(i + g + seed * 1.7); let r = 0.10 + 0.34 * k * k; let v = (f - g - c) * vec2f(1.0, 1.0 + 0.5 * fract(k * 7.0)); let d = (length(v) + 0.22 * abs(v.x + v.y * (k - 0.5))) / r; if (d < b) { b = d; id = fract(k * 13.0); o = v / r; } } } return vec4f(o, b, id); }
fn lin(c: vec3f) -> vec3f { return select(pow((c + 0.055) / 1.055, vec3f(2.4)), c / 12.92, c <= vec3f(0.04045)); }
/** bright light bends over before it burns out */
fn knee(c: vec3f) -> vec3f { let m = max(c.r, max(c.g, c.b)); let k = select(m, 0.45 + 0.50 * (1.0 - exp(-(m - 0.45) / 0.50)), m > 0.45); return mix(c * k / max(m, 0.0001), vec3f(1.0, 0.84, 0.52) * k, 0.5 * smoothstep(0.6, 2.4, m)); }
fn rise(z: f32) -> f32 { let d = max(0.0, z - ${RISE.z.toFixed(2)}); return ${RISE.k.toFixed(6)} * d * d; }
fn box2(p: vec2f, b: vec2f, r: f32) -> f32 { let q = abs(p) - b + r; return length(max(q, vec2f(0.0))) + min(max(q.x, q.y), 0.0) - r; }
fn rot2(p: vec2f, a: f32) -> vec2f { let c = cos(a); let s = sin(a); return vec2f(c * p.x - s * p.y, s * p.x + c * p.y); }
fn cover(d: f32, fp: f32) -> f32 { return clamp(0.5 - d / max(fp, 0.0005), 0.0, 1.0); }
/** how much of a footprint fp (in periods) falls on the bright part of a row of stripes */
fn stripe(x: f32, part: f32, fp: f32) -> f32 { let a = clamp((part * 0.5 - abs(fract(x) - 0.5)) / max(fp, 0.01) + 0.5, 0.0, 1.0); return mix(a, part, smoothstep(0.6, 1.4, fp)); }
/** the lamp behind window i of carriage c: colour times brightness */
fn lampOf(c: f32, i: f32, sleep: f32) -> vec3f { let h = h22(vec2f(c * 7.0 + 3.0, i + 11.0)); let on = step(sleep, h.x + 0.02); return mix(vec3f(1.0, 0.69, 0.30), vec3f(1.0, 0.78, 0.44), h.y) * (0.80 + 0.35 * fract(h.y * 7.0)) * mix(0.05, 1.0, on); }
/** light of the windows on a point beside the train: P = (s from the tail, h, distance from the middle), n = its normal towards (s, up, away) */
fn spill(P: vec3f, n: vec3f, high: f32, sleep: f32) -> vec3f {
  let c = floor(P.x / ${CAR.pitch.toFixed(1)}); let x = P.x - c * ${CAR.pitch.toFixed(1)}; let d = max(P.z, 1.56); let t = 2.55 / (d + 1.0);
  let v = high + (P.y - high) * t; let soft = 0.010 + 0.013 * (d - 1.55);
  let up = smoothstep(${(CAR.sill + 0.03).toFixed(2)} - soft, ${(CAR.sill + 0.03).toFixed(2)} + soft, v) * (1.0 - smoothstep(${(CAR.lintel - 0.05).toFixed(2)} - soft, ${(CAR.lintel - 0.05).toFixed(2)} + soft, v)) * (1.0 - 0.45 * (1.0 - smoothstep(0.010, 0.010 + soft, abs(v - 2.60))));
  let lean = x - 0.16 * (d - 1.55); let near = round((lean - ${CAR.w0}) / ${CAR.wp}); var sum = vec3f(0.0);
  for (var k = -1; k <= 1; k++) {
    let i = near + f32(k); if (i < 0.0 || i > 6.0) { continue; }
    let q = (lean - ${CAR.w0} - i * ${CAR.wp}) * mix(1.0, t, 0.28);
    sum += lampOf(c, i, sleep) * (1.0 - smoothstep(${CAR.win - 0.03} - soft, ${CAR.win - 0.03} + soft, abs(q)));
  }
  let to = normalize(vec3f(0.0, high - P.y, -(d + 1.0)));
  let inn = step(0.0, c) * step(c, ${(CAR.n - 1).toFixed(1)});
  let wide = smoothstep(-1.5, 2.5, x) * smoothstep(${CAR.len + 1.5}, ${CAR.len - 2.5}, x) * 0.7 + 0.3;
  return (sum * up * max(dot(n, to), 0.0) * 27.0 * t * t + vec3f(1.0, 0.62, 0.25) * 0.15 * wide * exp(-(d - 1.55) * 0.42) * (0.35 + 0.65 * max(dot(n, normalize(vec3f(0.0, 1.8 - P.y, -d))), 0.0))) * inn;
}
`;

// ---- who sits behind the windows: painted once, in three tones each, lit by the lamp under the ceiling. Metres; the middle of the window, height over the little table
const CELL = 320, REACH = 1.36, SEATS = 8;
const curve = (g, pts, closed = true) => {
  const n = pts.length, P = (i) => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]); g.beginPath(); g.moveTo(...pts[0]);
  for (let i = 0; i < (closed ? n : n - 1); i++) { const a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2); g.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]); } if (closed) g.closePath();
};
/** a body part in three tones, light first: the lamp stays on its upper side, the last tone lies in its own shade */
const part = (g, pts, [lit, mid, dark], a = 0.020, b = 0.085, side = 0.010) => { g.save(); curve(g, pts); g.fillStyle = lit; g.fill(); g.clip(); g.translate(-side, -a); curve(g, pts); g.fillStyle = mid; g.fill(); g.translate(-side * 1.5, a - b); curve(g, pts); g.fillStyle = dark; g.fill(); g.restore(); };
const limb = (g, pts, w, [lit, mid, dark]) => { g.save(); g.lineCap = g.lineJoin = "round"; for (const [c, k, y] of [[lit, 1, 0.04], [mid, 0.94, -0.07], [dark, 0.60, -0.23]]) { g.save(); g.translate(0, y * w); curve(g, pts, false); g.strokeStyle = c; g.lineWidth = w * k; g.stroke(); g.restore(); } g.restore(); };
const dab = (g, pts, c) => { curve(g, pts); g.fillStyle = c; g.fill(); };
const at = (g, x, y, turn, sx, draw, sy = Math.abs(sx)) => { g.save(); g.translate(x, y); g.scale(sx, sy); g.rotate(turn); draw(); g.restore(); };
const SKIN = ["#f6c288", "#c98550", "#8a4f2d"], DARKHAIR = ["#7d5128", "#2b190e", "#170d07"], GREY = ["#d8c09a", "#8b7759", "#54432f"];
const FACE = [[-0.010, 0.112], [0.042, 0.106], [0.074, 0.080], [0.084, 0.046], [0.080, 0.024], [0.090, 0.006], [0.103, -0.012], [0.092, -0.024], [0.090, -0.034], [0.094, -0.043], [0.087, -0.053], [0.089, -0.068], [0.077, -0.086], [0.048, -0.088], [0.022, -0.078], [0.012, -0.110], [0.014, -0.160], [-0.070, -0.170], [-0.062, -0.090], [-0.088, -0.030], [-0.096, 0.030], [-0.070, 0.090]];
const HAIR = { short: [[0.050, 0.110], [0.078, 0.084], [0.052, 0.070], [0.030, 0.052], [0.016, 0.018], [0.004, -0.004], [-0.010, 0.006], [-0.022, -0.036], [-0.060, -0.080], [-0.090, -0.050], [-0.110, 0.010], [-0.106, 0.070], [-0.066, 0.118], [-0.006, 0.134]],
  long: [[0.050, 0.108], [0.082, 0.070], [0.060, 0.056], [0.034, 0.030], [0.022, -0.020], [0.024, -0.080], [0.010, -0.150], [-0.020, -0.225], [-0.090, -0.250], [-0.128, -0.170], [-0.122, -0.080], [-0.114, 0.020], [-0.100, 0.080], [-0.054, 0.124], [0.004, 0.132]],
  tail: [[0.052, 0.106], [0.078, 0.078], [0.050, 0.064], [0.022, 0.040], [0.006, 0.004], [-0.030, -0.010], [-0.070, -0.030], [-0.100, -0.036], [-0.128, -0.080], [-0.136, -0.160], [-0.158, -0.205], [-0.172, -0.120], [-0.150, -0.030], [-0.122, 0.010], [-0.108, 0.062], [-0.062, 0.116], [0.000, 0.130]],
  bowl: [[0.060, 0.104], [0.092, 0.060], [0.084, 0.034], [0.050, 0.036], [0.020, 0.018], [0.008, -0.030], [-0.040, -0.056], [-0.092, -0.050], [-0.114, 0.010], [-0.108, 0.076], [-0.060, 0.122], [0.004, 0.132]] };
/** a head from the side, looking to the right: the lamp on brow, nose and cheek; the eye only a shade */
const head = (g, hair, tone = DARKHAIR) => { part(g, FACE, SKIN, 0.012, 0.074, 0.020); dab(g, [[0.040, 0.030], [0.066, 0.026], [0.072, 0.012], [0.052, 0.006], [0.036, 0.014]], "rgba(96,50,26,0.75)"); dab(g, [[0.000, -0.060], [0.050, -0.074], [0.046, -0.092], [0.010, -0.110], [-0.030, -0.090]], "rgba(92,46,24,0.70)"); part(g, HAIR[hair], tone, 0.018, 0.075, 0.012); if (hair !== "long") dab(g, [[-0.004, 0.006], [0.012, -0.004], [0.006, -0.030], [-0.012, -0.030], [-0.018, -0.008]], SKIN[1]); };
/** a trunk from the neck down, seen from the side, looking to the right */
const trunk = (g, tone, lean = 0) => { part(g, [[-0.050, -0.118], [0.022, -0.126], [0.070, -0.190], [0.102 + lean, -0.290], [0.108 + lean, -0.420], [0.096, -0.720], [-0.170, -0.720], [-0.196, -0.480], [-0.184, -0.320], [-0.144, -0.210], [-0.092, -0.150]], tone, 0.030, 0.150, 0.022); };
/** a hand flat on the glass, its palm to us */
const palm = (g, x, y, turn, k = 1) => at(g, x, y, turn, k, () => { g.lineCap = "round"; const f = [[-0.034, 0.030, -0.052, 0.088], [-0.012, 0.038, -0.018, 0.108], [0.012, 0.038, 0.014, 0.106], [0.034, 0.030, 0.046, 0.088]]; for (const [c, w, d] of [["#8a4f2d", 0.026, -0.004], ["#f2bb82", 0.020, 0]]) { g.strokeStyle = c; g.lineWidth = w; for (const [a, b, e, h] of f) { g.beginPath(); g.moveTo(a, b + d); g.lineTo(e, h + d); g.stroke(); } g.beginPath(); g.moveTo(0.030, -0.010 + d); g.lineTo(0.078, 0.022 + d); g.stroke(); } dab(g, [[-0.046, 0.034], [0, 0.046], [0.046, 0.034], [0.044, -0.018], [0.022, -0.046], [-0.026, -0.044], [-0.046, -0.012]], "#e3a56c"); dab(g, [[-0.030, 0.026], [0.024, 0.030], [0.026, -0.004], [-0.012, -0.020]], "#f6c890"); });
const mug = (g, x, y) => { g.fillStyle = "#f7ecd2"; g.beginPath(); g.roundRect(x, y, 0.095, 0.098, 0.014); g.fill(); g.fillStyle = "#c9ab7c"; g.fillRect(x, y, 0.030, 0.096); g.strokeStyle = "#f7ecd2"; g.lineWidth = 0.014; g.beginPath(); g.arc(x + 0.105, y + 0.05, 0.028, -1.4, 1.4); g.stroke(); g.fillStyle = "#1c5a44"; g.fillRect(x, y + 0.084, 0.095, 0.012); };
const GREEN = ["#a99a58", "#4f6446", "#263a2c"], BLUE = ["#a3b0a0", "#3f6468", "#1f3a40"], BROWN = ["#d39a55", "#7d5128", "#452a15"], OLIVE = ["#cbb068", "#77703c", "#403d20"], WHITE = ["#ffeec6", "#d9b988", "#97744a"], RUST = ["#e79a5e", "#a4522e", "#5f2c18"];
const coat = (g, x, tone) => { g.fillStyle = "#3b2412"; g.fillRect(x - 0.012, 0.86, 0.024, 0.035); part(g, [[x - 0.02, 0.865], [x + 0.03, 0.860], [x + 0.10, 0.80], [x + 0.135, 0.62], [x + 0.15, 0.36], [x + 0.13, 0.17], [x + 0.02, 0.150], [x - 0.12, 0.17], [x - 0.13, 0.40], [x - 0.115, 0.64], [x - 0.08, 0.80]], tone, 0.022, 0.16, 0.026); dab(g, [[x + 0.012, 0.80], [x + 0.026, 0.60], [x + 0.034, 0.18], [x + 0.016, 0.18], [x + 0.008, 0.55]], "rgba(20,14,8,0.55)"); dab(g, [[x - 0.075, 0.70], [x - 0.055, 0.45], [x - 0.065, 0.18], [x - 0.080, 0.18], [x - 0.085, 0.50]], "rgba(20,14,8,0.35)"); };
const SITTERS = [
  // asleep over the table, the head on both arms, the coat over the shoulders
  (g) => { part(g, [[-0.66, -0.3], [-0.64, 0.14], [-0.52, 0.31], [-0.36, 0.345], [-0.20, 0.285], [-0.08, 0.16], [-0.02, 0.05], [-0.02, -0.3]], GREEN, 0.030, 0.17, 0.02); dab(g, [[-0.44, 0.30], [-0.33, 0.20], [-0.27, 0.02], [-0.31, 0.02], [-0.37, 0.18]], "rgba(18,28,20,0.45)"); limb(g, [[-0.30, 0.17], [-0.10, 0.075], [0.16, 0.050], [0.30, 0.052]], 0.105, WHITE); at(g, 0.050, 0.175, -0.95, 1.30, () => { part(g, [[0.06, 0.10], [0.105, 0.045], [0.098, -0.03], [0.05, -0.075], [-0.02, -0.09], [-0.09, -0.06], [-0.115, 0.01], [-0.10, 0.08], [-0.04, 0.125], [0.02, 0.125]], DARKHAIR, 0.020, 0.08, 0.0); dab(g, [[-0.03, -0.03], [0.00, -0.045], [0.005, -0.075], [-0.02, -0.080], [-0.035, -0.055]], SKIN[1]); }); limb(g, [[-0.24, 0.12], [-0.02, 0.040], [0.20, 0.036]], 0.110, WHITE); limb(g, [[0.21, 0.036], [0.30, 0.040]], 0.064, SKIN); },
  // the temple against the window, one hand flat on the glass
  (g) => { at(g, -0.08, 0.455, -0.13, 1.35, () => { trunk(g, RUST, 0.01); part(g, [[-0.095, -0.150], [0.000, -0.120], [0.050, -0.150], [0.030, -0.196], [-0.040, -0.210], [-0.100, -0.192]], WHITE, 0.014, 0.040); at(g, 0.024, 0.002, -0.30, 1, () => head(g, "long")); }); limb(g, [[-0.15, 0.13], [-0.02, -0.06], [0.13, -0.03], [0.215, 0.10]], 0.095, RUST); limb(g, [[0.215, 0.10], [0.232, 0.145]], 0.054, SKIN); palm(g, 0.242, 0.190, -0.14, 1.30); },
  // the one with the guitar, bent over it
  (g) => { at(g, -0.17, 0.52, -0.16, 1.3, () => { trunk(g, BLUE); at(g, 0.022, -0.004, -0.40, 1, () => head(g, "short")); });
    at(g, 0.00, 0.115, 0.36, 1.2, () => { part(g, [[-0.20, 0], [-0.185, 0.095], [-0.105, 0.125], [-0.03, 0.082], [0.035, 0.098], [0.092, 0.062], [0.104, 0], [0.092, -0.062], [0.035, -0.098], [-0.03, -0.082], [-0.105, -0.125], [-0.185, -0.095]], ["#ffd28a", "#cf8234", "#8b4e1c"], 0.018, 0.12); g.fillStyle = "#1c0f07"; g.beginPath(); g.arc(0.012, 0, 0.034, 0, 7); g.fill(); g.fillStyle = "#3b2110"; g.fillRect(0.045, -0.019, 0.38, 0.038); g.fillRect(-0.125, -0.036, 0.018, 0.072); g.fillStyle = "#6a4322"; g.fillRect(0.045, 0.009, 0.38, 0.010); g.fillStyle = "#2a170b"; g.fillRect(0.415, -0.030, 0.090, 0.060); g.strokeStyle = "rgba(255,232,170,0.8)"; g.lineWidth = 0.004; for (const y of [-0.010, 0, 0.010]) { g.beginPath(); g.moveTo(-0.115, y); g.lineTo(0.42, y); g.stroke(); } });
    limb(g, [[-0.27, 0.25], [-0.25, 0.09], [-0.10, 0.115], [-0.02, 0.095]], 0.098, BLUE); limb(g, [[-0.03, 0.098], [0.02, 0.088]], 0.058, SKIN); limb(g, [[-0.10, 0.25], [0.08, 0.15], [0.26, 0.205]], 0.080, BLUE); limb(g, [[0.265, 0.205], [0.315, 0.235]], 0.054, SKIN); },
  // two at cards
  (g) => { for (const [f, tone, hair] of [[1, OLIVE, "short"], [-1, RUST, "tail"]]) at(g, -0.36 * f, 0.47, 0, 1.12 * f, () => { trunk(g, tone); at(g, 0.012, 0, -0.18, 1, () => head(g, hair)); limb(g, [[-0.045, -0.235], [0.02, -0.395], [0.165, -0.325]], 0.080, tone); limb(g, [[0.165, -0.325], [0.200, -0.300]], 0.050, SKIN); for (let i = 0; i < 3; i++) at(g, 0.215, -0.290, 0.34 - i * 0.30, 1, () => { g.fillStyle = i ? "#fff3d6" : "#dcc196"; g.fillRect(-0.004, 0, 0.044, 0.076); g.strokeStyle = "rgba(90,50,20,0.6)"; g.lineWidth = 0.004; g.strokeRect(-0.004, 0, 0.044, 0.076); }); }); },
  // a child kneeling on the seat, nose and hands at the glass; the mother's arm round it
  (g) => { at(g, -0.38, 0.52, -0.05, 1.25, () => { trunk(g, OLIVE, 0.01); at(g, 0.012, 0, -0.24, 1, () => head(g, "tail")); }); part(g, [[-0.13, -0.3], [-0.15, 0.02], [-0.11, 0.17], [-0.02, 0.235], [0.07, 0.215], [0.13, 0.12], [0.14, -0.05], [0.12, -0.3]], WHITE, 0.024, 0.13); at(g, 0.040, 0.335, 0.05, 1.12, () => head(g, "bowl")); limb(g, [[-0.40, 0.27], [-0.22, 0.07], [0.00, 0.075]], 0.092, OLIVE); limb(g, [[0.00, 0.075], [0.055, 0.085]], 0.058, SKIN); limb(g, [[0.05, 0.16], [0.15, 0.05], [0.235, 0.13]], 0.066, WHITE); palm(g, 0.255, 0.185, -0.10, 0.88); },
  // the chin in the hand, looking ahead; a coat on the hook
  (g) => { coat(g, -0.40, BROWN); at(g, -0.06, 0.475, -0.12, 1.35, () => { trunk(g, GREEN, 0.01); limb(g, [[-0.02, -0.24], [0.10, -0.385], [0.155, -0.355]], 0.080, GREEN); at(g, 0.012, 0.004, 0.08, 1, () => head(g, "short")); limb(g, [[0.160, -0.355], [0.135, -0.200], [0.088, -0.110]], 0.058, GREEN); limb(g, [[0.098, -0.122], [0.076, -0.080]], 0.046, SKIN); }); },
  // behind a newspaper
  (g) => { at(g, 0.22, 0.52, 0, -1.3, () => { trunk(g, BROWN); at(g, 0.010, 0, -0.20, 1, () => { head(g, "short", GREY); part(g, [[-0.108, 0.060], [-0.090, 0.128], [-0.010, 0.158], [0.070, 0.128], [0.128, 0.076], [0.080, 0.070], [0.000, 0.080]], BLUE, 0.014, 0.05); }); limb(g, [[-0.045, -0.235], [0.03, -0.40], [0.17, -0.31]], 0.086, BROWN); }); at(g, -0.10, 0.215, -0.14, 1.15, () => { dab(g, [[-0.19, -0.16], [-0.19, 0.0], [-0.19, 0.165], [-0.10, 0.16], [-0.01, 0.145], [-0.01, -0.02], [-0.01, -0.18], [-0.10, -0.172]], "#ffeec4"); dab(g, [[-0.01, -0.18], [-0.01, 0.0], [-0.01, 0.145], [0.03, 0.155], [0.065, 0.165], [0.068, 0.0], [0.066, -0.155], [0.03, -0.168]], "#cda670"); g.fillStyle = "rgba(70,44,22,0.62)"; g.fillRect(-0.170, 0.110, 0.135, 0.022); for (let i = 0; i < 8; i++) { g.fillRect(-0.170, 0.082 - i * 0.030, 0.062 - (i % 3) * 0.010, 0.011); if (i < 3 || i > 5) g.fillRect(-0.094, 0.082 - i * 0.030, 0.062, 0.011); } g.fillRect(-0.094, -0.068, 0.062, 0.062); }); limb(g, [[0.005, 0.10], [-0.030, 0.12]], 0.052, SKIN); limb(g, [[-0.30, 0.16], [-0.275, 0.175]], 0.050, SKIN); },
  // an old man asleep upright, the head sunk back, hands folded over a stick; a mug
  (g) => { at(g, -0.20, 0.50, 0.10, 1.32, () => { trunk(g, BLUE); at(g, -0.005, 0.006, 0.34, 1, () => head(g, "short", GREY)); limb(g, [[-0.060, -0.250], [-0.01, -0.400], [0.150, -0.390]], 0.088, BLUE); }); g.strokeStyle = "#3b2110"; g.lineWidth = 0.026; g.beginPath(); g.moveTo(0.06, -0.36); g.lineTo(0.07, 0.06); g.stroke(); limb(g, [[0.035, 0.045], [0.105, 0.040]], 0.062, SKIN); limb(g, [[0.045, 0.075], [0.095, 0.078]], 0.050, SKIN); mug(g, 0.24, 0.0); },
];
// ---- the ones at the door and on the platform. Metres; feet at 0
const TALLW = 1.2, TALLH = 2.16, NIGHT = ["#c79f62", "#33453f", "#172420"], CLOTH = ["#d9b277", "#4b5a4a", "#232e28"], DRESS = ["#f0c078", "#94663a", "#4d321d"], STOCK = ["#c98f58", "#5a3a22", "#2c1b10"], WOOL = ["#f3d696", "#3f625a", "#1b3230"];
const shoe = (g, x, y, f) => dab(g, [[x - 0.045 * f, y + 0.050], [x + 0.020 * f, y + 0.050], [x + 0.095 * f, y + 0.022], [x + 0.105 * f, y - 0.004], [x - 0.048 * f, y - 0.004]], "#140e0a");
const leg = (g, pts, tone) => limb(g, pts, 0.118, tone);
const TALLS = [
  // two who hold each other; the wind of the journey in her hair
  (g) => {
    limb(g, [[-0.235, 0.50], [-0.225, 0.28], [-0.215, 0.07]], 0.074, STOCK); limb(g, [[-0.120, 0.50], [-0.110, 0.28], [-0.090, 0.07]], 0.074, STOCK); shoe(g, -0.215, 0, 1); shoe(g, -0.085, 0, 1);
    leg(g, [[0.225, 0.76], [0.245, 0.42], [0.255, 0.08]], NIGHT); leg(g, [[0.150, 0.76], [0.120, 0.42], [0.105, 0.08]], CLOTH); shoe(g, 0.255, 0, -1); shoe(g, 0.105, 0, -1);
    part(g, [[-0.080, 1.335], [-0.180, 1.325], [-0.262, 1.235], [-0.282, 1.060], [-0.238, 0.905], [-0.300, 0.680], [-0.350, 0.455], [-0.200, 0.430], [-0.035, 0.445], [-0.015, 0.700], [-0.020, 0.950], [0.020, 1.180]], DRESS, 0.030, 0.23, 0.026);
    dab(g, [[-0.170, 0.86], [-0.155, 0.66], [-0.165, 0.45], [-0.195, 0.45], [-0.190, 0.66]], "rgba(40,22,10,0.45)");
    at(g, -0.030, 1.475, -0.34, 1.16, () => { head(g, "long"); });
    part(g, [[-0.150, 1.560], [-0.260, 1.520], [-0.360, 1.545], [-0.440, 1.500], [-0.350, 1.470], [-0.420, 1.400], [-0.300, 1.415], [-0.330, 1.330], [-0.200, 1.340], [-0.110, 1.320], [-0.060, 1.450]], DARKHAIR, 0.022, 0.10, 0.0);
    part(g, [[0.030, 1.500], [0.130, 1.535], [0.250, 1.480], [0.320, 1.350], [0.338, 1.100], [0.326, 0.860], [0.350, 0.640], [0.215, 0.615], [0.085, 0.640], [0.075, 0.860], [0.045, 1.080], [0.000, 1.290]], CLOTH, 0.034, 0.24, -0.026);
    dab(g, [[0.215, 1.02], [0.225, 0.82], [0.235, 0.63], [0.255, 0.63], [0.250, 0.84], [0.240, 1.02]], "rgba(12,16,12,0.5)");
    part(g, [[0.020, 1.500], [0.100, 1.565], [0.190, 1.540], [0.200, 1.490], [0.110, 1.470], [0.040, 1.450]], ["#ffdf97", "#d79b42", "#8a5a20"], 0.014, 0.05, -0.01);
    at(g, 0.075, 1.665, 0.36, -1.18, () => head(g, "short"));
    limb(g, [[0.205, 1.400], [0.090, 1.215], [-0.110, 1.165], [-0.235, 1.175]], 0.118, CLOTH); limb(g, [[-0.235, 1.175], [-0.275, 1.200]], 0.066, SKIN);
    limb(g, [[-0.165, 1.255], [-0.060, 1.060], [0.120, 1.060], [0.250, 1.120]], 0.094, DRESS); limb(g, [[0.250, 1.120], [0.295, 1.140]], 0.056, SKIN);
  },
  // the one who goes on alone: a shoulder at the door post, a hand on the rail, looking back
  (g) => {
    leg(g, [[0.185, 0.80], [0.215, 0.44], [0.225, 0.08]], NIGHT); leg(g, [[0.120, 0.80], [0.040, 0.46], [0.085, 0.08]], CLOTH); shoe(g, 0.225, 0, -1); shoe(g, 0.080, 0, -1);
    limb(g, [[0.210, 1.360], [0.330, 1.180], [0.440, 1.330]], 0.100, NIGHT); limb(g, [[0.440, 1.330], [0.462, 1.375]], 0.062, SKIN);
    part(g, [[0.020, 1.500], [0.130, 1.540], [0.240, 1.480], [0.305, 1.340], [0.305, 1.090], [0.290, 0.860], [0.305, 0.660], [0.190, 0.640], [0.055, 0.660], [0.030, 0.880], [0.005, 1.090], [-0.030, 1.330]], CLOTH, 0.034, 0.24, -0.026);
    dab(g, [[0.140, 1.42], [0.110, 1.10], [0.120, 0.67], [0.142, 0.67], [0.140, 1.10], [0.165, 1.40]], "rgba(12,16,12,0.5)");
    part(g, [[0.000, 1.500], [0.080, 1.560], [0.180, 1.545], [0.200, 1.490], [0.110, 1.465], [0.020, 1.450]], ["#ffdf97", "#d79b42", "#8a5a20"], 0.014, 0.05, -0.01); part(g, [[0.040, 1.470], [-0.120, 1.440], [-0.260, 1.480], [-0.400, 1.430], [-0.270, 1.400], [-0.130, 1.370], [0.030, 1.400]], ["#ffdf97", "#d79b42", "#8a5a20"], 0.014, 0.05, 0);
    at(g, 0.050, 1.675, 0.06, -1.18, () => head(g, "short")); limb(g, [[0.140, 1.390], [0.120, 1.130], [0.030, 0.985]], 0.112, CLOTH); limb(g, [[0.030, 0.985], [0.000, 0.955]], 0.064, SKIN);
  },
  // the one who stays: from behind, collar up, hands deep in the pockets, the weight on one leg, a case on the ground
  (g) => {
    part(g, [[0.265, 0.330], [0.270, 0.020], [0.300, 0.000], [0.500, 0.000], [0.515, 0.020], [0.505, 0.330], [0.480, 0.345], [0.290, 0.345]], ["#c99a5c", "#5e3a20", "#341f12"], 0.022, 0.20, 0.018); g.strokeStyle = "#c99a5c"; g.lineWidth = 0.018; g.beginPath(); g.arc(0.386, 0.345, 0.050, 0, Math.PI); g.stroke(); dab(g, [[0.330, 0.330], [0.348, 0.330], [0.348, 0.004], [0.330, 0.004]], "rgba(20,10,4,0.5)"); dab(g, [[0.430, 0.330], [0.448, 0.330], [0.448, 0.004], [0.430, 0.004]], "rgba(20,10,4,0.5)");
    limb(g, [[-0.050, 0.52], [-0.058, 0.30], [-0.052, 0.06]], 0.082, STOCK); limb(g, [[0.062, 0.52], [0.098, 0.30], [0.122, 0.06]], 0.076, STOCK); dab(g, [[-0.092, 0.075], [-0.016, 0.075], [-0.012, -0.004], [-0.098, -0.004]], "#140e0a"); dab(g, [[0.084, 0.072], [0.158, 0.072], [0.172, -0.004], [0.084, -0.004]], "#140e0a");
    for (const f of [-1, 1]) limb(g, [[0.150 * f, 1.275], [0.200 * f, 1.120], [0.204 * f, 0.960], [0.160 * f, 0.830]], 0.088, WOOL);
    part(g, [[-0.055, 1.375], [0.055, 1.375], [0.140, 1.335], [0.172, 1.230], [0.160, 1.060], [0.142, 0.930], [0.168, 0.730], [0.205, 0.430], [0.070, 0.405], [-0.100, 0.410], [-0.190, 0.435], [-0.158, 0.730], [-0.136, 0.930], [-0.158, 1.060], [-0.174, 1.230], [-0.140, 1.335]], WOOL, 0.030, 0.20, 0.026);
    dab(g, [[-0.004, 0.86], [0.012, 0.64], [0.024, 0.41], [0.000, 0.41], [-0.010, 0.64]], "rgba(12,16,12,0.6)"); dab(g, [[-0.138, 0.965], [0.000, 0.945], [0.144, 0.965], [0.144, 0.925], [0.000, 0.902], [-0.138, 0.922]], "#1d2620"); dab(g, [[-0.142, 1.24], [-0.128, 1.08], [-0.140, 0.94], [-0.150, 1.06]], "rgba(12,16,12,0.45)"); dab(g, [[0.142, 1.24], [0.130, 1.08], [0.142, 0.94], [0.152, 1.06]], "rgba(12,16,12,0.45)");
    part(g, [[0.000, 1.655], [0.066, 1.636], [0.098, 1.570], [0.094, 1.490], [0.076, 1.410], [0.000, 1.392], [-0.076, 1.410], [-0.094, 1.490], [-0.098, 1.570], [-0.066, 1.636]], DARKHAIR, 0.022, 0.09, 0.012); part(g, [[-0.034, 1.560], [0.026, 1.566], [0.056, 1.520], [0.030, 1.470], [-0.030, 1.466], [-0.060, 1.512]], DARKHAIR, 0.014, 0.055, 0.008);
    part(g, [[-0.108, 1.430], [-0.050, 1.418], [0.000, 1.426], [0.050, 1.418], [0.108, 1.430], [0.128, 1.350], [0.060, 1.312], [0.000, 1.302], [-0.060, 1.312], [-0.128, 1.350]], WOOL, 0.018, 0.07, 0.010);
  },
];
const talls = (kit) => kit.canvas(900, 540, (g) => { TALLS.forEach((draw, i) => { g.save(); g.beginPath(); g.rect(i * 300 + 1, 1, 298, 538); g.clip(); g.translate(i * 300 + 150, 540 - 8); g.scale(250, -250); draw(g); g.restore(); }); }, 1);

const seats = (kit) => kit.canvas(CELL * 4, CELL * 2, (g) => { SITTERS.forEach((draw, i) => { g.save(); g.translate((i % 4) * CELL, Math.floor(i / 4) * CELL); g.beginPath(); g.rect(1, 1, CELL - 2, CELL - 2); g.clip(); g.scale(CELL / REACH, -CELL / REACH); g.translate(REACH / 2, -REACH + 0.36); draw(g); g.restore(); }); }, 1);

export default function ({ THREE, TSL: T, kit }) {
  const song = kit.song, lines = song.lines, end = Math.max(1, song.duration), bpm = song.bpm > 50 ? song.bpm : 104.5, hash = kit.hash, clamp = kit.clamp, smooth = kit.ease.smooth, V2 = THREE.Vector2, V3 = THREE.Vector3, V4 = THREE.Vector4;
  const nodes = Array.from({ length: NODES }, () => new V4());
  for (const o of Object.values(POSES)) o.H ??= headings(o);
  lay(nodes, POSES.climb, POSES.climb, 0);
  const nodeAt = (s) => { const k = clamp((s + BACK) / STEP, 0, NODES - 1.001), i = Math.floor(k), f = k - i, a = nodes[i], b = nodes[i + 1], w = STEP, f2 = f * f, f3 = f2 * f, h0 = 2 * f3 - 3 * f2 + 1, h1 = f3 - 2 * f2 + f, h2 = 3 * f2 - 2 * f3, h3 = f3 - f2; return [h0 * a.x + h1 * w * a.z + h2 * b.x + h3 * w * b.z, h0 * a.y + h1 * w * a.w + h2 * b.y + h3 * w * b.w, a.z + (b.z - a.z) * f, a.w + (b.w - a.w) * f]; };
  const world = (s, a, h) => { const [x, z, sn, cs] = nodeAt(s), Z = z - a * sn; return [x + a * cs, rise(Z) + h, Z]; }, spot = (s, a, h = 0) => seen(world(s, a, h));

  // ---- the stage in space
  const scene = kit.layer({ fov: 2 * Math.atan(270 / EYE.f) * 180 / Math.PI, at: [0, EYE.H, 0], look: [0, EYE.H - sp, -cp], near: 2, far: 400 });
  scene.camera.setViewOffset(960, 540, -EYE.x, EYE.y, 960, 540);
  const HEAD = CAR.first + CAR.n * CAR.pitch + CAR.len;
  const hills = new THREE.Matrix4(), G = T.uniform(hills);                       // columns: left wall, right wall, [where the plain begins, -, -, -]
  const lib = T.wgsl(LIB), num = (v = 0) => T.uniform(v), run = num(), away = num(), high = num(4.6), sleep = num(0), dusk = num(1), dawn = num(0), wind = num(0), refr = num(0), stopped = num(0), play = num(1), clock = num(), eye = T.uniform(new V3(0, EYE.H, 0));
  const table = T.uniformArray(nodes, "vec4");
  const between = T.wgslFn(`fn between(a: vec4f, b: vec4f, f: f32) -> vec4f { let w = ${STEP}; let f2 = f * f; let f3 = f2 * f; let p = (2.0 * f3 - 3.0 * f2 + 1.0) * a.xy + (f3 - 2.0 * f2 + f) * w * a.zw + (3.0 * f2 - 2.0 * f3) * b.xy + (f3 - f2) * w * b.zw; return vec4f(p, normalize(mix(a.zw, b.zw, f))); }`);
  const wayAt = (s) => { const k = s.add(BACK).div(STEP).clamp(0, NODES - 1.001), i = T.int(k.floor()); return between({ a: table.element(i), b: table.element(i.add(1)), f: k.fract() }); };
  const attr = (n, k = "vec4") => T.attribute(n, k), vary = (x) => T.varying(x);
  const mesh = (g, place, frag, o = {}) => { const m = kit.keep(new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, transparent: !!o.clear, depthWrite: !o.clear })); m.positionNode = place; m.fragmentNode = frag; const x = new THREE.Mesh(g, m); x.frustumCulled = false; x.renderOrder = o.order ?? 0; scene.add(x); return x; };
  const geo = (list, index) => { const g = kit.keep(new THREE.BufferGeometry()); for (const [n, a, k] of list) g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); g.setIndex(index); return g; };

  // ---- the land: rows that stay with the ground and run towards us; zones across it
  const ROW = 0.75, ROWS = Math.ceil((FAR + 6) / ROW);
  const landGeo = (() => {
    const at = [], ix = [], strips = [
      [0, [0, 0.2, 0.5, 0.8, 1]], [1, [0, 0.06, 0.16, 0.28, 0.4, 0.5, 0.56, 0.62, 0.74, 0.86, 0.95, 1]],
      [2, [-3.6, -3.0, -2.4, -2.0, -1.5, -0.9, 0, 0.9, 1.5, 1.9, 2.3, 2.6, 3, 3.4, 3.75, 4.1, 4.5, 4.85, 5.15, 5.45, 5.8, 6.1, 6.4, 6.7, 7, 7.3, 7.6, 7.9, 8.2]],
      [3, [0, 0.05, 0.14, 0.26, 0.38, 0.44, 0.5, 0.6, 0.72, 0.84, 0.94, 1]], [4, [0, 0.2, 0.5, 0.8, 1]], [5, [0, 0.1, 0.35, 0.6, 0.85, 1]], [6, [0, 0.1, 0.35, 0.6, 0.85, 1]],
    ];
    for (const [zone, fs] of strips) { const base = at.length / 3, n = fs.length; for (let r = 0; r <= ROWS; r++) for (const f of fs) at.push(zone, f, r); for (let r = 0; r < ROWS; r++) for (let i = 0; i + 1 < n; i++) { const a = base + r * n + i; ix.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); } }
    // the break at our end
    { const base = at.length / 3, n = 61; for (let i = 0; i < n; i++) for (const f of [0, 0.3, 0.7, 1]) at.push(7, -5.4 + i / (n - 1) * (5.4 + EDGE), f); for (let i = 0; i + 1 < n; i++) for (let j = 0; j < 3; j++) { const a = base + i * 4 + j; ix.push(a, a + 1, a + 4, a + 1, a + 5, a + 4); } }
    return geo([["position", at, 3]], ix);
  })();
  const LAND = T.wgsl(`
    fn env(s: f32, a: f32, b: f32, c: f32, d: f32) -> f32 { return smoothstep(a, b, s) * (1.0 - smoothstep(c, d, s)); }
    fn crest(S: f32) -> f32 { return 0.40 + 0.80 * ns(vec2f(S * 0.050, 3.0)) + 0.36 * ns(vec2f(S * 0.15, 9.0)) + 0.10 * ns(vec2f(S * 0.55, 5.0)); }
    fn plain(S: f32, G: mat4x4f) -> f32 { return smoothstep(G[2].x, G[2].x + 46.0, S); }
    fn meadow(S: f32, G: mat4x4f) -> f32 { return smoothstep(G[2].z, G[2].z + 9.0, S); }
    fn gusts(S: f32, a: f32, clock: f32) -> f32 { return ns(vec2f(S * 0.13 + clock * 0.8, a * 0.20 + clock * 0.30)) * 0.75 + 0.25 * ns(vec2f(S * 0.45 + clock * 1.6, a * 0.55)); }
    /** a wall from w.x to w.y ahead of us; where it ends is broken off along the ground, so its tips travel with the earth */
    fn hillsAt(s: f32, S: f32, w: vec3f, seed: f32) -> f32 { let t0 = ns(vec2f(S * 0.105, seed)); let t1 = ns(vec2f(S * 0.090, seed + 7.0)); return smoothstep(w.x - 7.0, w.x + 7.0, s + 3.5 - 13.0 * t0 * t0) * (1.0 - smoothstep(w.y - 8.0, w.y + 11.0, s + 12.0 * (t1 - 0.6))); }
    fn tallL(s: f32, S: f32, G: mat4x4f) -> f32 { let w = G[0]; return 0.10 + w.z * hillsAt(s, S, w.xyz, 21.0) * crest(S) * (1.0 - plain(S, G)); }
    fn tallR(s: f32, S: f32, G: mat4x4f) -> f32 { let w = G[1]; return 0.12 * smoothstep(9.0, 15.0, s) + w.z * hillsAt(s, S, w.xyz, 57.0) * crest(S + 400.0) * (1.0 - plain(S, G)) * (1.0 - smoothstep(G[3].x - 15.0, G[3].x - 1.0, S) * (1.0 - smoothstep(G[3].y + 0.5, G[3].y + 11.0, S))); }
    fn stand(S: f32, G: mat4x4f) -> f32 { return smoothstep(G[3].x - 0.5, G[3].x + 0.5, S) * (1.0 - smoothstep(G[3].y - 0.5, G[3].y + 0.5, S)); }
    fn bed(a: f32) -> f32 { let l = smoothstep(-2.4, -1.5, a); let r = 1.0 - smoothstep(5.15, 5.95, a); return -0.36 + 0.36 * l * r - 0.10 * smoothstep(0.6, 0.0, abs(a - 1.87)); }
    fn begin(a: f32, G: mat4x4f) -> f32 { let b = max(a - 2.2, 0.0) * G[2].y; let c = max(-1.7 - a, 0.0); return -0.55 + 0.62 * b + 0.05 * b * b + 1.9 * c + (1.0 - 0.94 * G[2].w * smoothstep(5.3, 5.6, a)) * (0.9 * (ns(vec2f(a * 0.9, 2.0)) - 0.5) + 0.34 * (ns(vec2f(a * 2.4, 4.0)) - 0.5)); }
    fn depthOf(s: f32, S: f32) -> f32 { let m = ns(vec2f(S * 0.055, 51.0)); return 0.86 + 0.30 * ns(vec2f(S * 0.6, 53.0)) + smoothstep(9.0, 22.0, s) * (0.35 + 3.6 * m * m + 0.45 * ns(vec2f(S * 0.21, 57.0))) + 1.35 * env(s, 13.0, 27.0, 34.0, 60.0) + 3.6 * smoothstep(131.0, 149.0, s); }
    fn jagOf(x: f32) -> f32 { let i = floor(x / 0.62); let f = fract(x / 0.62); let j = select(i, i + 1.0, f > 0.35 + 0.5 * h21(vec2f(i, 91.0))); let k = floor(x / 2.3 + 0.4); return 0.55 * h21(vec2f(j, 93.0)) * (0.35 + 0.65 * h21(vec2f(k, 95.0))) + 0.10 * ns(vec2f(x * 6.0, 97.0)); }
    fn tufty(s: f32) -> f32 { return 0.10 * smoothstep(9.0, 15.0, s); }
    fn cutAt(S: f32) -> f32 { return 0.7 * (ns(vec2f(S * 0.21, 41.0)) - 0.5) + 0.26 * (ns(vec2f(S * 0.9, 43.0)) - 0.5); }
    fn gully(S: f32) -> f32 { let r = abs(ns(vec2f(S * 0.42, 63.0)) - 0.5) * 2.0; return 1.5 * (ns(vec2f(S * 0.17, 61.0)) - 0.5) + 1.15 * (smoothstep(0.0, 0.55, r) - 0.6) + 0.34 * (ns(vec2f(S * 1.3, 65.0)) - 0.5); }
    /** loess breaks in upright blocks: how far this one stands out, what its neighbours do to its light (dark < 0 < lit), metres to the nearest upright joint, its number */
    fn blocks(x: f32, y: f32, w: f32, tall: f32, seed: f32) -> vec4f {
      let X = x / w; let i = floor(X); var c0 = 0.0; var c1 = 0.0; var d0 = 99.0; var d1 = 99.0; var i0 = 0.0; var i1 = 0.0;
      for (var k = -1; k <= 1; k++) { let j = i + f32(k); let c = j + 0.12 + 0.76 * h21(vec2f(j, seed)); let d = abs(X - c); if (d < d0) { d1 = d0; c1 = c0; i1 = i0; d0 = d; c0 = c; i0 = j; } else if (d < d1) { d1 = d; c1 = c; i1 = j; } }
      let e = (d1 - d0) * 0.5 * w; let y0 = y / (tall * (0.7 + 0.6 * h21(vec2f(i0, seed + 1.0)))) + 9.0 * h21(vec2f(i0, seed + 3.0)); let r = floor(y0); let up = (1.0 - fract(y0)) * tall;
      let p = h21(vec2f(i0 * 3.1 + r * 17.0, seed + 5.0)); let above = h21(vec2f(i0 * 3.1 + (r + 1.0) * 17.0, seed + 5.0)); let r1 = floor(y / (tall * (0.7 + 0.6 * h21(vec2f(i1, seed + 1.0)))) + 9.0 * h21(vec2f(i1, seed + 3.0))); let ps = h21(vec2f(i1 * 3.1 + r1 * 17.0, seed + 5.0));
      let left = step(c1, c0); let hid = max(ps - p, 0.0); let out = max(p - ps, 0.0); let hang = max(above - p, 0.0); let shelf = max(p - above, 0.0);
      let dark = left * hid * smoothstep(max(hid, 0.02) * w * 0.42, 0.0, e) + 1.15 * hang * smoothstep(max(hang, 0.02) * w * 0.50, 0.0, up) + (1.0 - left) * 0.6 * out * smoothstep(0.05 * w, 0.0, e);
      let lit = left * out * smoothstep(0.10 * w, 0.02 * w, e) + 1.2 * shelf * smoothstep(0.11 * w, 0.03 * w, up);
      return vec4f(p, lit - 1.7 * dark, e, h21(vec2f(i0 * 1.7, r + seed)));
    }
    /** a point of the land: (s, a, h) */
    fn ground(zone: f32, f: f32, s: f32, S: f32, G: mat4x4f) -> vec3f {
      let HL = tallL(s, S, G); let HR = tallR(s, S, G); let kl = HL / 5.6; let kr = HR / 5.0;
      let open = plain(S, G); let cutL = -5.3 - 2.6 * kl - 6.0 * open * smoothstep(12.0, 30.0, s) + 0.5 * (ns(vec2f(S * 0.23, 31.0)) - 0.5) + 0.22 * (ns(vec2f(S * 0.95, 33.0)) - 0.5);
      let b1 = begin(8.6, G); let cutR = ${EDGE.toFixed(1)} + 2.6 * kr + 3.4 * open * smoothstep(20.0, 36.0, s) + mix(cutAt(b1 + S - s), cutAt(S), smoothstep(b1, b1 + 2.5, s));
      let thick = depthOf(s, S); let under = 0.55 + 0.42 * max(thick - 1.4, 0.0);
      let gl = gully(S) * min(kl, 1.0); let gr = gully(S + 200.0) * min(kr * 1.3, 1.0);
      var a = f; var h = 0.0;
      let ledge = smoothstep(0.50, 0.60, f);
      if (zone < 0.5) { a = mix(cutL, -4.35 - 0.8 * kl + gl, f); h = -0.36 + HL * (0.86 + 0.14 * smoothstep(0.0, 0.7, f)) + tufty(s) * smoothstep(1.0, 0.7, f) * (ns(vec2f(S * 1.3, f * 3.0)) - 0.5); }
      else if (zone < 1.5) { a = mix(-4.35 - 0.8 * kl, -3.6, f * 0.55 + 0.45 * ledge) + gl * (1.0 - 0.5 * f); h = -0.36 + HL * (1.0 - mix(f * 0.9, 0.45 + (f - 0.5) * 1.1, step(0.5, f))) * (1.0 - step(0.999, f)); }
      else if (zone < 2.5) { h = bed(f); }
      else if (zone < 3.5) { a = mix(8.2, 8.55 + 0.9 * kr, f * 0.55 + 0.45 * smoothstep(0.38, 0.48, f)) - gr * (0.5 + 0.5 * f); h = -0.36 + HR * mix(f * 1.1, 0.1 + f * 0.9, step(0.5, f)); if (f < 0.001) { a = 8.2; } }
      else if (zone < 4.5) { a = mix(8.55 + 0.9 * kr - gr, cutR, f); h = -0.36 + HR * (0.86 + 0.14 * smoothstep(1.0, 0.3, f)) + tufty(s) * smoothstep(0.0, 0.3, f) * (ns(vec2f(S * 1.3, 9.0 + f * 3.0)) - 0.5); }
      else if (zone < 5.5) { a = cutR - under * f * f + 0.16 * (ns(vec2f(S * 1.4, f * 3.0)) - 0.5) * step(0.01, f) * smoothstep(4.5, 7.0, s); h = mix(-0.36 + HR * 0.86 + tufty(s) * (ns(vec2f(S * 1.3, 12.0)) - 0.5), -0.36 - thick, f); }
      else { a = cutL + under * f * f + 0.16 * (ns(vec2f(S * 1.4, f * 3.0)) - 0.5) * step(0.01, f); h = mix(-0.36 + HL * 0.86 + tufty(s) * (ns(vec2f(S * 1.3, 0.0)) - 0.5), -0.36 - thick, f); }
      if (zone > 1.5 && zone < 5.5) { h = mix(h, max(h, 0.42), stand(S, G) * smoothstep(5.50, 5.80, a) * select(1.0, 1.0 - f, zone > 4.5)); }
      return vec3f(s, a, h);
    }
    fn landed(q: vec3f, run: f32, G: mat4x4f) -> vec3f {
      if (q.x > 6.5) { let cutR = ${EDGE.toFixed(1)} + 0.062 + cutAt(begin(8.6, G) + run); let a = select(q.y, 8.2 + (q.y - 8.2) * (cutR - 8.2) / 0.8, q.y > 8.2); let s = begin(a, G); let S = s + run; let top0 = select(bed(a), -0.36, a > 8.2 || a < -3.6); let top = mix(top0, max(top0, 0.42), stand(S, G) * smoothstep(5.50, 5.80, a)); let thick = depthOf(s, S); let round1 = smoothstep(7.4, 9.0, a) * smoothstep(-5.0, -4.0, a); return vec3f(s + 0.045 * (1.0 - q.z) + 0.55 * q.z * q.z + 0.20 * (ns(vec2f(a * 1.6, q.z * 3.0)) - 0.5) * step(0.01, q.z) * (1.0 - round1), a - 0.55 * q.z * q.z * round1, mix(top + 0.004, -0.36 - thick, q.z)); }
      let s0 = (q.z - fract(run / ${ROW})) * ${ROW} - ${BACK.toFixed(1)}; let first = ground(q.x, q.y, s0, s0 + run, G); let b0 = select(begin(first.y, G), begin(${EDGE.toFixed(1)} + 0.062 + cutAt(begin(8.6, G) + run), G) + 0.015 + 0.55 * q.y * q.y, q.x > 4.5 && q.x < 5.5); let s = clamp(s0, b0, ${FAR.toFixed(1)} + 2.0 * (ns(vec2f(first.y * 0.8, 77.0)) - 0.5));
      return ground(q.x, q.y, s, s + run, G);
    }`, [lib]);
  const Q = T.positionGeometry;
  const landT = T.wgslFn("fn landT(q: vec3f, run: f32, G: mat4x4f) -> vec3f { return landed(q, run, G); }", [LAND])({ q: Q, run, G });
  const landN = T.wgslFn(`fn landN(q: vec3f, run: f32, G: mat4x4f) -> vec3f {
    if (q.x > 6.5) { let a = landed(q, run, G); let b = landed(q + vec3f(0.0, 0.15, 0.0), run, G); let d = b - a; return normalize(vec3f(-d.y, d.x, 0.15).xzy * vec3f(1.0, 1.0, 1.0)); }
    let p = landed(q, run, G); let S = p.x + run; let e = 0.25; let g = select(0.02, 0.25, q.x > 1.5 && q.x < 2.5);
    let u = ground(q.x, q.y, p.x + e, S + e, G) - ground(q.x, q.y, p.x - e, S - e, G); let lo = select(max(q.y - g, 0.0), q.y - g, q.x > 1.5 && q.x < 2.5); let hi = select(min(q.y + g, 1.0), q.y + g, q.x > 1.5 && q.x < 2.5);
    let v = ground(q.x, hi, p.x, S, G) - ground(q.x, lo, p.x, S, G); let n = normalize(cross(u, v)); // (s, a, h)
    var o = vec3f(n.x, n.z, n.y); if (q.x < 4.5) { o = o * sign(o.y + 0.0001); } else if (q.x < 5.5) { o = o * sign(o.z + 0.0001); } else { o = o * -sign(o.z - 0.0001); } return o; }`, [LAND])({ q: Q, run, G });
  const spaceOf = T.wgslFn("fn spaceOf(w: vec4f, t: vec3f) -> vec3f { let z = w.y - t.y * w.z; return vec3f(w.x + t.y * w.w, rise(z) + t.z, -z); }", [lib]);
  const viewOf = T.wgslFn("fn viewOf(w: vec4f, p: vec3f, eye: vec3f) -> vec3f { let v = eye - p; return vec3f(v.x * w.z - v.z * w.w, v.y, v.x * w.w + v.z * w.z); }");

  const folk = seats(kit), pair = talls(kit), door = T.uniform(new V4()); folk.anisotropy = pair.anisotropy = 8;

  // the words: two strips of light on the bank
  const STRIP = { w: 2048, h: 224, at: 1.2, long: 24.5, foot: 8.12 }, wordsA = T.uniform(new V4()), wordsB = T.uniform(new V4()), slant = num();
  const rows = lines.flatMap((l) => { const ems = l.chars.map((c) => (c.c === " " ? 0.32 : c.c.codePointAt(0) > 0x2e7f ? 1 : 0.60)), sum = ems.reduce((a, b) => a + b, 0), n = sum > 10.7 ? Math.ceil(sum / 9.4) : 1; if (n < 2) return [{ chars: l.chars, start: l.start, end: l.end }];
    const out = []; let from = 0, acc = 0; for (let k = 1; k <= n; k++) { let to = l.chars.length; if (k < n) { let best = 1e9, run1 = 0; for (let i = 0; i < l.chars.length; i++) { run1 += ems[i]; if (i < from) continue; const gap = /[\s,，、。！？;；:：]/.test(l.chars[i].c), score = Math.abs(run1 - sum * k / n) - (gap ? 3 : 0); if (score < best) { best = score; to = i + 1; } } } const chars = l.chars.slice(from, to); while (chars.length > 1 && chars[0].c === " ") chars.shift(); while (chars.length > 1 && chars.at(-1).c === " ") chars.pop(); if (chars.length) out.push({ chars, start: chars[0].start, end: chars.at(-1).end }); from = to; } return out; }).map((l, i) => ({ ...l, i }));
  const FONT = '"Hiragino Sans", "PingFang SC", "PingFang TC", "ThreeTunes Gothic", "Noto Sans CJK SC", sans-serif';
  const upright = () => { const p = spot(11, 7), a = spot(11.2, 7), b = spot(11, 6.8), ds = (a[0] - p[0]) / 0.2, da = (b[0] - p[0]) / 0.2; return -da / ds; };   // metres along for each metre away from us that keep a letter upright
  const tallness = () => { const SHEAR = slant.value, p = spot(11, 7), a = spot(11.2, 7), b = spot(11 + SHEAR * 0.2, 6.8); return Math.hypot(a[0] - p[0], a[1] - p[1]) / Math.abs(b[1] - p[1]); };
  slant.value = upright();
  const HIGH = 3.0;                                    // the strip across the bank, and the size of a letter along it, in metres
  const sheets = [0, 1].map(() => { const o = { line: null, marks: [] }; o.map = kit.canvas(STRIP.w, STRIP.h, (g, w, h) => {
    g.fillStyle = "#000"; g.fillRect(0, 0, w, h); if (!o.line) return;
    g.font = `800 100px ${FONT}`; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.lineJoin = "round"; g.globalCompositeOperation = "lighter";
    const EM = HIGH / tallness() / 0.92, chars = o.line.chars, X = w / STRIP.long, wide = chars.map((c) => g.measureText(c.c).width * 1.05 / 100), sum = wide.reduce((a, b) => a + b, 0), size = Math.min(EM, (STRIP.long - 3.4) / sum), k = size * X / 100, ky = Math.min(1, 0.42 + 0.58 * size / EM) * h * 0.92 / 100; let x = Math.max(3.1, (STRIP.long - sum * size) * 0.36);
    o.marks = chars.map((c, i) => { const l = wide[i] * size; g.save(); g.translate((x + l / 2) * X, h * 0.5 + 0.36 * 100 * ky); g.scale(k, ky); g.strokeStyle = "rgb(0,255,0)"; g.lineWidth = 15; g.strokeText(c.c, 0, 0); g.fillStyle = "rgb(255,0,0)"; g.fillText(c.c, 0, 0); g.restore(); const m = [x / STRIP.long, (x + l) / STRIP.long, c.start, c.end]; x += l; return m; });
  }, 1); o.map.colorSpace = THREE.NoColorSpace; o.map.anisotropy = 8; return o; });
  const tx = (t) => T.texture(t), sm = (t) => T.sampler(T.texture(t));

  const w0 = wayAt(landT.x), landP = spaceOf({ w: w0, t: landT }), common = { run, away, high, sleep, dusk, dawn, wind, play, clock };
  const land = mesh(landGeo, landP, T.wgslFn(`fn land(tr: vec3f, zf: vec2f, nn: vec3f, view: vec3f, way: vec2f, run: f32, away: f32, high: f32, sleep: f32, dusk: f32, dawn: f32, wind: f32, play: f32, clock: f32, refr: f32, G: mat4x4f, wa: vec4f, wb: vec4f, slant: f32, door: vec4f, ta: texture_2d<f32>, tb: texture_2d<f32>, pair: texture_2d<f32>, smp: sampler) -> vec4f {
    let s = tr.x; let a = tr.y; let h = tr.z; let S = s + run; let zone = zf.x; let V = normalize(view);
    let fs = max(fwidth(s), 0.0008); let fa = max(fwidth(a), 0.0008); let fh = max(fwidth(h), 0.0008); let fp = max(fs, max(fa, fh));
    let steep = (((zone > 0.5 && zone < 1.5) || (zone > 2.5 && zone < 3.5)) && select(tallR(s, S, G), tallL(s, S, G), zone < 2.0) > 0.55) || (zone > 4.5);
    let cutf = step(4.5, zone); let grain = clamp(1.6 - fp * 16.0, 0.0, 1.0);
    var n = normalize(nn); if (!steep) { n = normalize(vec3f(n.x * 0.5, max(n.y, 0.75), n.z * 0.5)); } var alb = vec3f(0.0); var wet = 0.0; var occ = 1.0; var solid = 1.0; var hearth = 0.0;
    if (steep) {
      // loess: yellow earth that stands upright; it splits in blocks, sheds ledges, and lies as crumbs at its own feet
      let q = vec2f(select(select(S, S * 0.60, zone > 4.5), a * 1.3 + S, zone > 6.5), h); let fine = clamp(1.5 - fp * 9.0, 0.0, 1.0); let mid = clamp(1.4 - fp * 3.0, 0.0, 1.0);
      let lump = ns(q * vec2f(0.9, 0.7)); let roughq = ns(q * vec2f(3.1, 2.3) + 3.0); let gritq = ns(q * vec2f(11.0, 13.0));
      // the powder is laid on from three sides, so that it is never drawn out into fibres where the wall turns
      let dx3 = dpdx(tr); let dy3 = dpdy(tr); let turned = abs(cross(dx3, dy3)) * vec3f(1.9, 1.0, 1.5) + 1e-7; let t3 = turned / max(turned.x, max(turned.y, turned.z)); let t4 = t3 * t3 * t3 * t3; let side3 = t4 / (t4.x + t4.y + t4.z); let across = vec2f(a * 0.9, h); let above = vec2f(S * 0.8, a * 0.9);
      let rough = roughq * side3.y + ns(across * vec2f(3.1, 2.3) + 9.0) * side3.x + ns(above * 2.7 + 5.0) * side3.z; let grit = gritq * side3.y + ns(across * vec2f(11.0, 13.0) + 71.0) * side3.x + ns(above * 12.0 + 37.0) * side3.z; let dustg = ns(q * vec2f(31.0, 37.0)) * side3.y + ns(across * vec2f(31.0, 37.0) + 23.0) * side3.x + ns(above * 34.0 + 11.0) * side3.z;
      let bx = q.x + 0.75 * (lump - 0.5) + 0.22 * (roughq - 0.5) + 0.05 * (gritq - 0.5); let by = q.y + 0.9 * (ns(vec2f(q.x * 0.45, 7.0)) - 0.5) + 0.25 * (roughq - 0.5) + 0.06 * (gritq - 0.5);
      let big = blocks(bx, by, 1.75, 2.3, 11.0); let few = blocks(bx + 0.3 * lump, by * 1.05, 0.62, 0.85, 23.0); let torn = smoothstep(0.34, 0.62, ns(q * vec2f(0.33, 0.42) + 61.0));
      let e = 0.045; let gx = (ns((q + vec2f(e, 0.0)) * vec2f(3.1, 2.3) + 3.0) - roughq) * 3.4 * side3.y + (ns((q + vec2f(0.02, 0.0)) * vec2f(11.0, 13.0)) - gritq) * 1.5 * fine * side3.y; let gy = (ns((q + vec2f(0.0, e)) * vec2f(3.1, 2.3) + 3.0) - roughq) * 3.4 * side3.y + (ns((q + vec2f(0.0, 0.02)) * vec2f(11.0, 13.0)) - gritq) * 1.5 * fine * side3.y;
      n = normalize(n - vec3f(gx + (big.w - 0.5) * mix(0.62, 0.34, cutf) + (few.w - 0.5) * 0.34 * torn, gy + (fract(big.w * 7.3) - 0.62) * 0.45, 0.0));
      let runnel = ns(vec2f(q.x * 5.5 + rough, q.y * 0.35)); var tone = 0.80 + 0.14 * big.w + 0.09 * few.w * torn + 0.10 * (lump - 0.5) + 0.26 * (mix(0.5, grit, fine) - 0.5) + 0.30 * (mix(0.5, dustg, clamp(1.6 - fp * 24.0, 0.0, 1.0)) - 0.5) - mix(0.08, 0.02, cutf) * smoothstep(0.62, 0.86, runnel) * mid;
      alb = mix(vec3f(0.80, 0.625, 0.405), vec3f(0.86, 0.72, 0.51), smoothstep(0.2, 0.8, lump * 0.6 + 0.4 * big.x)); alb = mix(alb, vec3f(0.70, 0.555, 0.385), 0.5 * smoothstep(0.45, 0.75, ns(q * vec2f(0.21, 0.55) + 19.0)));
      // old soils: a darker, redder earth, here and there, broken off with the blocks
      let deepness = -0.36 - q.y; let lv = q.y + 0.42 * big.x + 0.7 * (ns(vec2f(q.x * 0.11, 3.0)) - 0.5) + 0.10 * (gritq - 0.5); let lay = fract(lv / 3.3 + 0.36) * 3.3; let soil = smoothstep(0.0, 0.10, lay) * smoothstep(0.62, 0.20, lay) * smoothstep(0.40, 0.66, ns(vec2f(q.x * 0.10, floor(lv / 3.3 + 0.36) * 5.0 + 1.0)));
      alb = mix(alb, vec3f(0.585, 0.375, 0.235), soil * 0.62); let fineL = ns(vec2f(q.x * 0.8, (q.y + 0.10 * lump) * 21.0)); tone = tone * (1.0 + 0.07 * (fineL - 0.5) * mid * smoothstep(0.35, 0.65, ns(q * vec2f(0.3, 0.8) + 77.0)));
      let some = smoothstep(0.42, 0.66, ns(vec2f(q.x * 0.9, q.y * 1.1 + 8.0))); let shade2 = big.y * mix(0.85, 0.50, cutf) * (0.35 + 0.65 * some) + few.y * 0.60 * torn;
      // short cracks that wander and branch, an upright one only here and there
      let wq = q + vec2f(0.34 * (roughq - 0.5) + 0.10 * (gritq - 0.5), 0.30 * (lump - 0.5)); let v1 = abs(ns(wq * vec2f(1.15, 0.75) + 31.0) - 0.5); let v2 = abs(ns(wq * vec2f(2.3, 1.7) + 47.0) - 0.5); let there1 = smoothstep(0.54, 0.70, ns(q * vec2f(0.55, 0.62) + 13.0)); let there2 = there1 * smoothstep(0.10, 0.03, v1);
      let branch = max(smoothstep(0.016 + 0.9 * fp, 0.004, v1) * there1, 0.8 * smoothstep(0.022 + 1.8 * fp, 0.006, v2) * there2); let crack = max(smoothstep(0.05, 0.012, big.z - 0.03 * step(0.55, rough)) * some * mix(0.75, 0.45, cutf), branch * mid);
      alb = alb * tone * (1.0 + 0.30 * max(shade2, 0.0)); occ = clamp(1.0 + min(shade2, 0.0) * 1.05, 0.20, 1.0) * (1.0 - 0.78 * clamp(crack, 0.0, 1.0) * mid);
      // round holes that bees and roots have left, and a pale lime nodule once in a while
      let ho = crumb(q * vec2f(2.1, 2.6) + vec2f(0.3 * lump, 0.0), 41.0); let bored = step(0.66, ho.w) * step(0.45, ns(q * 0.45 + 90.0)) * mid; let hr = ho.z * 2.6; occ = occ * (1.0 - 0.80 * smoothstep(1.0 + 3.0 * fp, 0.72, hr) * bored); alb = alb * (1.0 + 0.30 * smoothstep(1.7, 1.15, hr) * smoothstep(0.95, 1.1, hr) * step(ho.y, 0.0) * bored);
      let nod = crumb(q * vec2f(0.62, 0.80) + 5.0, 61.0); let lime = step(0.80, nod.w) * smoothstep(1.0, 0.86, nod.z * 2.5 + 0.35 * (grit - 0.5)) * mid; alb = mix(alb, vec3f(0.93, 0.88, 0.76) * (0.80 + 0.22 * (nod.y - nod.x) * 2.0), lime * 0.9); occ = occ * (1.0 - 0.45 * smoothstep(1.5, 1.0, nod.z * 2.5) * (1.0 - lime) * step(0.80, nod.w) * step(nod.y, 0.05) * mid);
      let tuft2 = max(big.y, 0.0) * step(0.62, ns(vec2f(q.x * 9.0, 3.0))) * mid; alb = mix(alb, vec3f(0.30, 0.29, 0.14), clamp(tuft2 * 1.6, 0.0, 0.8));
      if (zone < 4.5) { let gy2 = gully(select(S + 200.0, S, zone < 2.0)); occ = occ * mix(1.0, 0.55, smoothstep(0.15, -0.75, gy2 * select(1.0, -1.0, zone < 2.0) * -1.0));
        // its feet: a slope of crumbs
        let heap = -0.36 + 0.25 + 1.45 * pow(ns(vec2f(S * 0.42, 31.0)), 1.6) + 0.22 * (rough - 0.5); let inHeap = smoothstep(0.10, -0.06, h - heap); var pile = vec3f(0.76, 0.615, 0.425) * (0.80 + 0.22 * mix(0.5, dustg, fine) + 0.16 * (rough - 0.5)); var pn = vec2f(0.0);
        for (var k = 0; k < 3; k++) { let size = select(select(2.1, 4.7, k == 1), 10.5, k == 0); let cr = crumb(vec2f(S * size, h * size * 1.25), 71.0 + f32(k) * 9.0); let on = step(0.30 + 0.16 * f32(k), cr.w) * clamp(1.5 - fp * size * 1.6, 0.0, 1.0); let body = smoothstep(1.0, 0.88, cr.z) * on; pile = pile * (1.0 - 0.50 * smoothstep(1.55, 1.0, cr.z) * on * step(cr.y, 0.35)); pile = mix(pile, vec3f(0.84, 0.69, 0.48) * (0.70 + 0.34 * fract(cr.w * 5.0)) * (0.78 + 0.34 * clamp(cr.y * 0.8 - cr.x * 0.5, -0.6, 0.6)) * (0.90 + 0.2 * mix(0.5, grit, fine)), body); pn = mix(pn, cr.xy * 0.7, body); }
        alb = mix(alb, pile, inHeap); occ = mix(occ, 0.94, inHeap); n = normalize(mix(n, vec3f(pn.x, 0.75 + 0.4 * pn.y, n.z * 0.8), inHeap)); }
      if (zone > 4.5) { let lid = select(select(tallR(s, S, G), tallL(s, S, G), zone > 5.5) * 0.86, 0.0, zone > 6.5); let lip = smoothstep(0.20, 0.09, deepness + lid + 0.12 * (ns(vec2f(q.x * 5.0, 4.0)) - 0.5) - 0.06 * step(0.6, ns(vec2f(q.x * 17.0, 9.0)))); alb = mix(alb, vec3f(0.22, 0.165, 0.10) * (0.7 + 0.6 * grit), lip); { let sd = stand(S, G) * step(-0.33, h) * step(5.5, a); let course = vec2f(fract(q.x / 0.9 + 0.5 * floor((h + 0.36) / 0.26)) - 0.5, fract((h + 0.36) / 0.26) - 0.5); alb = mix(alb, vec3f(0.60, 0.56, 0.46) * (0.75 + 0.35 * rough) * (1.0 - 0.6 * max(cover((0.5 - abs(course.x)) * 0.9 - 0.018, fp), cover((0.5 - abs(course.y)) * 0.26 - 0.014, fp))), sd); occ = mix(occ, 1.0, sd); } occ = occ * mix(1.0, 0.62, smoothstep(0.6, 2.8, deepness)); let bottom = depthOf(s, S) - jagOf(q.x) * select(smoothstep(0.9, 1.5, depthOf(s, S) + 0.3), 0.55, zone > 6.5); solid = cover(deepness - bottom, fh * 1.3); }
      else {
        // here and there somebody has dug a room into the wall
        let kc = floor(S / 13.0); let hc = h22(vec2f(kc, 5.0)); let at = vec2f(S - (kc + 0.3 + 0.4 * hc.x) * 13.0, h + 0.36); let arch = select(length(at - vec2f(0.0, 1.05)) - 0.72, abs(at.x) - 0.72, at.y < 1.05); let there = step(0.45, hc.y);
        let vd = vec2f(-V.x, -V.y) / max(abs(V.z), 0.2) * 0.7; let inn = at + vd; let arch2 = select(length(inn - vec2f(0.0, 1.05)) - 0.66, abs(inn.x) - 0.66, inn.y < 1.05); let hole = cover(arch, fp) * there;
        alb = mix(alb, alb * 1.12, cover(abs(arch) - 0.06, fp) * there); alb = mix(alb, mix(vec3f(0.36, 0.25, 0.15), vec3f(0.06, 0.05, 0.04), cover(arch2, 0.06)), hole); occ = mix(occ, 0.8, hole); hearth = hole * cover(arch2, 0.06) * step(0.62, hc.x);
      }
    } else {
      // ballast, sleepers, a trodden path, dry grass
      let near2 = abs(a - ${RAIL2}); let near1 = abs(a); let tr2 = min(near1, near2);
      let stony = (1.0 - smoothstep(5.55, 6.0, a + 0.3 * (ns(vec2f(S * 2.2, a * 2.0)) - 0.5))) * smoothstep(-2.75, -2.2, a + 0.3 * (ns(vec2f(S * 2.2, a * 2.0 + 30.0)) - 0.5)) * step(1.5, zone) * step(zone, 2.5);
      let st = stones(vec2f(S * 7.6, a * 11.5)); let edge = smoothstep(0.02, 0.20, st.z); let shape = vec2f(st.x, st.y) * 1.5 + (h22(vec2f(st.w * 91.0, 3.0)) - 0.5) * 0.9;
      let dirt = ns(vec2f(S * 0.9, a * 2.3)); let dust = ns(vec2f(S * 7.0, a * 17.0)); let far = ns(vec2f(S * 2.0, a * 4.0));
      let earth = mix(vec3f(0.42, 0.335, 0.225), vec3f(0.54, 0.44, 0.305), dirt) * (0.90 + 0.20 * mix(0.5, dust, grain));
      let rut = smoothstep(0.55, 0.0, abs(abs(a - 7.1) - 0.62)); 
      var stone = mix(vec3f(0.36, 0.38, 0.37), vec3f(0.62, 0.60, 0.55), st.w); stone = mix(stone, vec3f(0.60, 0.47, 0.31), 0.45 * smoothstep(0.3, 0.8, dirt)) * (0.92 + 0.16 * ns(vec2f(S * 31.0, a * 37.0)));
      let s2 = stones(vec2f(S * 15.0 + 4.0, a * 21.0)); let low = mix(vec3f(0.30, 0.30, 0.28), vec3f(0.56, 0.50, 0.41), s2.w) * (0.30 + 0.55 * smoothstep(0.02, 0.25, s2.z)); let own = 0.66 + 0.62 * fract(st.w * 7.7);
      let away2 = mix(vec3f(0.43, 0.415, 0.37), vec3f(0.33, 0.30, 0.25), smoothstep(0.85, 0.15, tr2) * 0.75) * (0.80 + 0.40 * far) * (0.86 + 0.28 * ns(vec2f(S * 6.0, a * 9.0))); let far2b = clamp(1.7 - fp * 11.0, 0.0, 1.0); let far3b = clamp(1.7 - fp * 5.0, 0.0, 1.0); let awayS = away2 * (1.0 + 0.80 * (smoothstep(0.25, 0.75, ns(vec2f(S * 12.0, a * 17.0))) - 0.5) * far2b + 0.42 * (smoothstep(0.3, 0.7, ns(vec2f(S * 5.0 + 9.0, a * 8.0))) - 0.5) * far3b); stone = mix(awayS, mix(low, stone * own * (0.62 + 0.38 * smoothstep(0.03, 0.30, st.z)), smoothstep(0.015, 0.075, st.z - 0.05 * fract(st.w * 13.0))), grain);
      alb = mix(earth * (1.0 + 0.06 * rut), stone, stony);
      let bump = mix(0.06, 0.95, stony) * grain; n = normalize(n + vec3f(shape.x, 0.0, shape.y) * bump);
      // sleepers: tarred wood, stones half over them
      let tie = stripe(S / 0.62, 0.40, fs / 0.62 + 0.10 * play) * cover(tr2 - 1.22 - 0.05 * (h21(vec2f(floor(S / 0.62 + 0.5), 3.0)) - 0.5), fa) * step(1.5, zone) * step(zone, 2.5);
      let over = smoothstep(0.62, 0.80, st.w) * edge * grain * smoothstep(0.15, 0.9, tr2 / 1.2) ; let wood = vec3f(0.215, 0.175, 0.135) * (0.75 + 0.5 * ns(vec2f(S * 40.0, a * 2.5)));
      alb = mix(alb, wood, tie * (1.0 - over)); n = normalize(mix(n, vec3f(0.0, 1.0, 0.0), tie * (1.0 - over) * 0.8));
      occ = mix(1.0, 0.45, smoothstep(0.20, 0.03, abs(tr2 - ${GAUGE})) * step(1.5, zone) * step(zone, 2.5));
      // grass grows from the path to the edge
      let weed = select(smoothstep(8.05, 8.6, a + 0.6 * (ns(vec2f(S * 1.6, a * 2.0)) - 0.5)), 1.0, zone < 0.5 || (zone > 3.5 && a > 9.3)) + smoothstep(-2.7, -3.3, a) * step(1.5, zone) * step(zone, 2.5);
      let tuft = ns(vec2f(S * 9.0, a * 5.0)) * 0.6 + 0.4 * ns(vec2f(S * 26.0, a * 9.0));
      alb = mix(alb, mix(vec3f(0.145, 0.165, 0.085), vec3f(0.46, 0.40, 0.21), smoothstep(0.35, 0.75, tuft)), clamp(weed, 0.0, 1.0) * 0.9); { let open = plain(S, G); let md = clamp(weed + meadow(S, G) * smoothstep(5.6, 6.4, a), 0.0, 1.0) * open; let gu = smoothstep(0.42, 0.72, gusts(S, a, clock)) * wind; alb = mix(alb, mix(mix(vec3f(0.25, 0.28, 0.15), vec3f(0.50, 0.50, 0.29), tuft), vec3f(0.80, 0.82, 0.66), 0.62 * gu) * mix(1.0, 0.62, grain * meadow(S, G)), md * 0.92); }
    }
    let deck = stand(S, G) * step(5.52, a) * step(1.5, zone) * step(zone, 4.5); var lampl = vec3f(0.0);
    if (deck > 0.5) { // a low platform: slabs, a worn white line, a kerb
      let slab = vec2f(fract(S / 1.5) - 0.5, fract((a - 5.8) / 1.2) - 0.5); let worn = ns(vec2f(S * 2.3, a * 3.1)); var pave = mix(vec3f(0.47, 0.45, 0.39), vec3f(0.60, 0.57, 0.49), 0.6 * h21(vec2f(floor(S / 1.5), floor((a - 5.8) / 1.2))) + 0.4 * worn); pave = pave * (1.0 - 0.55 * max(cover((0.5 - abs(slab.x)) * 1.5 - 0.02, fs), cover((0.5 - abs(slab.y)) * 1.2 - 0.02, fa))) * (0.9 + 0.2 * ns(vec2f(S * 17.0, a * 19.0)));
      pave = mix(pave, vec3f(0.90, 0.86, 0.74), cover(abs(a - 6.32) - 0.07, fa) * smoothstep(0.25, 0.6, worn + 0.25)); let kerb = 1.0 - smoothstep(5.74, 5.80, a); pave = mix(pave, vec3f(0.40, 0.36, 0.29), kerb); alb = pave; occ = mix(1.0, 0.55, kerb); n = normalize(mix(vec3f(0.0, 1.0, 0.0), vec3f(0.0, 0.2, -1.0), kerb)); }
    { let lp = vec3f(G[3].z + 0.9, 7.55, 4.05); let to = lp - vec3f(S, a, h); let far2 = dot(to, to); let on = step(1.0, G[3].z) * step(1.5, zone); let cone = smoothstep(0.50, 0.66, to.z / sqrt(far2)); let who3 = vec2f((S - G[3].z + 0.28) / 0.62, (a - 6.72) / 0.20); lampl = vec3f(1.0, 0.74, 0.40) * 62.0 / (far2 + 2.0) * cone * max(dot(n, vec3f(to.x, to.z, to.y) / sqrt(far2)), 0.0) * on * (1.0 - 0.8 * smoothstep(1.2, 0.6, length(who3)) * step(0.3, h)); }
    let base = lin(clamp(alb, vec3f(0.0), vec3f(1.0))); let wall = select(0.0, 1.0, steep && zone < 4.5);
    // under the train it is dark
    let below = smoothstep(-0.9, 0.7, s - away) * smoothstep(${(CAR.wide + 0.55).toFixed(2)}, ${(CAR.wide - 0.35).toFixed(2)}, abs(a)) * (1.0 - cutf);
    let side = smoothstep(4.2, 1.6, abs(a)) * smoothstep(-1.8, 1.2, s - away) * (1.0 - cutf);
    // light: what is left of the sky, the last band of day behind the hills, a cool light from the left in front, and the windows
    let toW = vec3f(way.x, 0.0, way.y); let dW = vec3f(way.y, 0.0, -way.x);                   // the line's own axes in the world (x right, y up, z ahead)
    let world = toW * n.x + vec3f(0.0, 1.0, 0.0) * n.y + dW * n.z;
    let sky = mix(vec3f(0.046, 0.120, 0.128), vec3f(0.080, 0.125, 0.118), dusk) * (0.55 + 0.45 * n.y) * mix(vec3f(1.0), vec3f(2.0, 1.12, 0.90), wall) + vec3f(0.27, 0.32, 0.30) * dawn * (0.35 + 0.65 * max(n.y, 0.0));
    let rim = vec3f(0.95, 0.94, 0.78) * dawn * pow(max(dot(world, normalize(vec3f(0.35, 0.42, 0.84))), 0.0), 1.4) + vec3f(1.0, 0.50, 0.17) * dusk * 0.75 * pow(max(dot(world, normalize(vec3f(-0.45, 0.16, 0.88))), 0.0), 1.6);
    let show = max(cutf, select(0.0, 0.52, steep));
    let key = mix(vec3f(0.50, 0.80, 0.78), vec3f(0.86, 0.77, 0.62), min(show * 1.7, 1.0)) * mix(max(dot(world, normalize(vec3f(-0.62, 0.55, -0.58))), 0.0), max(dot(world, normalize(vec3f(-0.62, 0.55, -0.58))) * 0.72 + 0.28, 0.0), wall) * mix(0.10, 0.92, show);
    var light = lampl + (sky * (1.0 - 0.75 * below) * (1.0 - 0.35 * side) + rim * (1.0 - below) + key * (1.0 - 0.8 * below) + vec3f(0.16, 0.15, 0.13) * cutf) * occ;
    let P = vec3f(s - away - ${CAR.first}, h, abs(a)); let nw = vec3f(n.x, n.y, n.z * sign(a));
    let hush = 1.0 - 0.93 * max(wa.w, wb.w) * smoothstep(5.0, 5.5, a) * smoothstep(25.5, 23.5, s);
    light += spill(P, nw, high + select(0.0, 1.15, a < 0.0), sleep) * mix(1.0, occ, 0.6) * (1.0 - below) * (1.0 - 0.6 * cutf) * hush * (1.0 - 0.35 * dawn) * (1.0 + 0.55 * refr);
    if (door.x > 0.01 && a > 1.5 && zone > 1.5 && zone < 4.5) { let d = a; let t = 2.55 / (d + 1.0); let v = high + (h - high) * t; let x = (P.x - 13.12 - 0.16 * (d - 1.55)) * mix(1.0, t, 0.28); let soft = 0.02 + 0.016 * (d - 1.55); let q = smoothstep(0.60 * door.x + soft, 0.60 * door.x - soft, abs(x)) * smoothstep(1.12 - soft, 1.12 + soft, v) * smoothstep(3.2 + soft, 3.2 - soft, v);
      let shade2 = textureSampleLevel(pair, smp, vec2f((door.y + clamp(x / 1.2 + 0.5, 0.004, 0.996)) / 3.0, ((v - 1.10) * 250.0 + 8.0) / 540.0), 1.5 + 2.0 * soft * 10.0).a * step(v, 3.15) * door.z; light += vec3f(1.0, 0.74, 0.38) * 17.0 * t * t * q * (1.0 - 0.9 * shade2) * max(dot(nw, normalize(vec3f(0.0, high - h, -(d + 1.0)))), 0.0) * mix(1.0, occ, 0.6) * mix(1.0, hush, 0.85); }
    let ah = s - away - ${HEAD.toFixed(2)}; light += vec3f(1.0, 0.86, 0.58) * 3.4 * exp(-max(ah, 0.0) / 17.0) * smoothstep(0.5, 3.0, ah) * smoothstep(1.0 + 0.22 * ah, 0.4 + 0.16 * ah, abs(a - 0.02 * ah)) * (1.0 - cutf);
    light = light * (1.0 - 0.62 * (1.0 - dawn) * (1.0 - 0.6 * dusk) * exp(-max(ah, 0.0) / 24.0) * smoothstep(-1.0, 1.5, ah) * smoothstep(0.4 + 0.16 * ah, 1.0 + 0.24 * ah, abs(a - 0.02 * ah)));
    var c = knee(base * light);
    if (hearth > 0.0) { let win = step(abs(fract((S + 0.1) * 5.0) - 0.5), 0.40) * step(abs(fract(h * 5.0) - 0.5), 0.40); c = mix(c, lin(vec3f(1.0, 0.70, 0.32)) * (0.35 + 0.65 * win), hearth * 0.85); }
    // the words: light from a window, thrown on the bank
    if (zone > 1.5 && zone < 4.5) {
      let far1 = ${STRIP.foot} - a; let U = (s - ${STRIP.at} - far1 * slant) / ${STRIP.long}; let W = 1.0 - far1 / ${HIGH.toFixed(3)};
      let on = step(0.0, U) * step(U, 1.0) * step(0.0, W) * step(W, 1.0);
      for (var k = 0; k < 2; k++) {
        let w = select(wb, wa, k == 0); let t = vec2f(U, 1.0 - W);
        let m = select(textureSampleLevel(tb, smp, t, 0.0).rg, textureSampleLevel(ta, smp, t, 0.0).rg, k == 0) * on * w.w;
        let lit = 1.0 - smoothstep(w.x - 0.004, w.x + 0.004, U); let ink = smoothstep(0.35, 0.65, m.r);
        let tex = 0.86 + 0.28 * mix(0.5, ns(vec2f(S * 7.0, a * 17.0)), grain);
        c = mix(c, c * 0.40, clamp(m.g, 0.0, 1.0) * 0.8);
        c = mix(c, mix(lin(vec3f(0.44, 0.53, 0.49)) * tex, lin(vec3f(1.0, 0.86, 0.56)) * tex, lit), ink);
      }
    }
    return vec4f(min(c, vec3f(1.0)), solid);
  }`, [LAND])({ tr: vary(landT), zf: vary(T.vec2(Q.x, Q.y)), nn: vary(landN), view: vary(viewOf({ w: w0, p: landP, eye })), way: vary(w0.zw), ...common, refr, G, wa: wordsA, wb: wordsB, slant, door, ta: tx(sheets[0].map), tb: tx(sheets[1].map), pair: tx(pair), smp: sm(sheets[0].map) })); land.material.alphaToCoverage = true;

  // ---- four rails; the nearest one carries the song
  const upTo = num(-9), hover = num();
  { const at = [], ix = [], PROFILE = [[-0.075, 0.0], [-0.036, 0.03], [-0.036, 0.13], [-0.036, 0.175], [0.036, 0.175], [0.036, 0.13], [0.036, 0.03], [0.075, 0.0]], M = 260;
    for (const [k, mid] of [-GAUGE, GAUGE, RAIL2 - GAUGE, NEAR].entries()) for (let j = 0; j + 1 < PROFILE.length; j++) { const base = at.length / 4; for (let i = 0; i <= M; i++) for (const e of [0, 1]) at.push(i / M, mid, j + e, k); for (let i = 0; i < M; i++) { const a = base + i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    const a = attr("aRail"), PR = T.wgslFn(`fn railAt(r: vec4f, G: mat4x4f) -> vec3f { var X = array<vec2f, 8>(${PROFILE.map((p) => `vec2f(${p[0].toFixed(3)}, ${p[1].toFixed(3)})`).join(", ")}); let p = X[i32(r.z + 0.5)]; let s0 = begin(r.y, G) - 0.25; let s = s0 + r.x * (${FAR.toFixed(1)} - s0) * (0.35 + 0.65 * r.x); let wide = 1.0 + max(0.0, s - 25.0) * 0.018; return vec3f(s, r.y + p.x * wide, p.y); }`, [LAND])({ r: a, G }), w = wayAt(PR.x), P = spaceOf({ w, t: PR });
    mesh(geo([["position", new Array(at.length / 4 * 3).fill(0), 3], ["aRail", at, 4]], ix), P, T.wgslFn(`fn rail(tr: vec3f, r: vec4f, view: vec3f, way: vec2f, run: f32, away: f32, high: f32, sleep: f32, dusk: f32, dawn: f32, wind: f32, play: f32, clock: f32, to: f32, hover: f32) -> vec4f {
      let V = normalize(view); let s = tr.x; let S = s + run; let top = step(3.0, r.z) * step(r.z, 4.0); let head = step(1.99, r.z) * step(r.z, 5.01);
      let under = step(0.0, s - away) * step(r.w, 1.5);
      let rust = lin(vec3f(0.30, 0.20, 0.13)) * 0.5; let P = vec3f(s - away - ${CAR.first}, tr.z, abs(tr.y));
      // what the polished head shows: the windows, and the sky above the roofs
      let up = V.y / max(abs(V.z), 0.05); let y = 0.17 + up * (abs(tr.y) - ${CAR.wide}); let u = P.x - V.x / max(abs(V.z), 0.05) * (abs(tr.y) - ${CAR.wide}); let car = floor(u / ${CAR.pitch.toFixed(1)}); let x = u - car * ${CAR.pitch.toFixed(1)}; let i = round((x - ${CAR.w0}) / ${CAR.wp});
      let fw = fwidth(s); let pane = cover(abs(x - ${CAR.w0} - i * ${CAR.wp}) - ${CAR.win}, fw * 1.5) * step(-0.1, i) * step(i, 6.1) * step(-0.1, car) * step(car, ${CAR.n - 1}.1);
      let seesTrain = step(-0.1, car) * step(car, ${CAR.n}.1) * step(1.5, r.w) * smoothstep(4.6, 4.1, y);
      let night = mix(mix(vec3f(0.16, 0.27, 0.27), vec3f(0.50, 0.36, 0.22), dusk * 0.6), vec3f(0.66, 0.74, 0.70), dawn);
      var shine = mix(night, vec3f(0.028, 0.07, 0.05) + lampOf(car, i, sleep) * pane * 0.85 * smoothstep(1.2, 2.2, y), seesTrain);
      var c = rust * (vec3f(0.10, 0.16, 0.16) + spill(P, vec3f(0.0, 0.3, 0.95 * sign(tr.y - 1.0)), high, sleep));
      c = mix(c, shine * 0.9 + 0.03, max(top, 0.35 * head)); c = mix(c, c * 0.12, under);
      let mine = step(2.5, r.w) * head; let done = 1.0 - smoothstep(to - fw, to + fw, s);
      let gold = mix(vec3f(1.0, 0.60, 0.17), vec3f(1.0, 0.86, 0.50), top) * mix(0.35, 1.0, top); c = mix(c, gold, mine * done); c = mix(c, vec3f(1.0, 0.80, 0.50) * mix(0.12, 0.42, top), mine * (1.0 - done) * hover);
      let tip = exp(-pow((s - to) / ((0.45 + 0.02 * s) * (1.0 + 1.6 * hover)), 2.0)); c = c + vec3f(1.0, 0.86, 0.58) * tip * mine * (0.9 + 1.8 * hover);
      return vec4f(min(c, vec3f(1.0)), 1.0);
    }`, [LAND])({ tr: vary(PR), r: vary(a), view: vary(viewOf({ w, p: P, eye })), way: vary(w.zw), ...common, to: upTo, hover })); }

  // ---- the train: carriages, stiff, each on its two bogies
  const board = kit.canvas(512, 84, (g, w, h) => {
    g.fillStyle = "#f3efe2"; g.fillRect(0, 0, w, h); g.strokeStyle = "#1d4a37"; g.lineWidth = 3; g.strokeRect(9, 8.5, w - 18, h - 17); g.fillStyle = "#3a2a1a"; for (const x of [22, w - 22]) { g.beginPath(); g.arc(x, h / 2, 4.6, 0, 7); g.fill(); g.fillStyle = "rgba(140,92,48,0.35)"; g.fillRect(x - 2.5, h / 2 + 3, 5, 24); g.fillStyle = "#3a2a1a"; } g.fillStyle = "#16382b"; g.textBaseline = "middle"; let t = song.title || " ", b = song.artist || "";
    const F = '"Hiragino Sans", "PingFang SC", "Noto Sans CJK SC", sans-serif'; let ts = 56; const wt = () => { g.font = `700 ${ts}px ${F}`; return g.measureText(t).width; }, wb = (z) => { g.font = `600 ${z}px ${F}`; return g.measureText(b).width; }; let bs = 33; while (ts > 22 && wt() + (b ? wb(bs) + 40 : 0) > w - 84) { ts -= 1.5; bs = Math.max(20, bs - 0.8); }
    if (b && wt() + wb(bs) + 40 > w - 84) b = ""; if (wt() > w - 84) { while (t.length > 2 && g.measureText(t + "…").width > w - 84) t = t.slice(0, -1).trimEnd(); t += "…"; }
    const all = wt() + (b ? wb(bs) + 34 : 0); let x = (w - all) / 2; g.font = `700 ${ts}px ${F}`; g.fillText(t, x, h / 2 + 3); x += g.measureText(t).width + 34; g.font = `600 ${bs}px ${F}`; g.fillText(b, x, h / 2 + 5);
  }, 1); board.anisotropy = 8;
  const { carGeo } = (() => {
    const at = [], k = [], ix = [], quad = (kind, car, pts) => { const b = at.length / 3; for (const [u, h, a, nu, nh, na] of pts) { at.push(u, h, a); k.push(kind, car, nh ?? 0, na ?? 0); } ix.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); };
    const L = CAR.len, W = CAR.wide, ROOF = Array.from({ length: 11 }, (_, i) => { const t = i / 10 * Math.PI, c = Math.cos(t), s = Math.sin(t); return [Math.sign(c) * Math.abs(c) ** 0.62 * W, 3.58 + 0.72 * Math.abs(s) ** 0.86, c, s]; });
    for (let c = 0; c <= CAR.n; c++) {
      if (c === CAR.n) { // a cab that slopes to the rail, a lamp housing on its brow, vents and pipes on the roof
        for (const e of [-1, 1]) { quad(0, c, [[0, 1.02, e * W, 0, 0, e], [12.6, 1.02, e * W, 0, 0, e], [0, 3.58, e * W, 0, 0, e], [12.6, 3.58, e * W, 0, 0, e]]); quad(0, c, [[12.6, 1.02, e * W, 0, 0, e], [13.8, 1.02, e * W * 0.96, 0, 0, e], [12.6, 2.3, e * W, 0, 0, e], [14.05, 2.3, e * W * 0.96, 0, 0, e]]); quad(0, c, [[12.6, 2.3, e * W, 0, 0, e], [14.05, 2.3, e * W * 0.96, 0, 0, e], [12.6, 3.58, e * W, 0, 0, e], [13.15, 3.58, e * W * 0.96, 0, 0, e]]); quad(4, c, [[0.3, 0.02, e * 1.2, 0, 0, e], [L - 0.5, 0.02, e * 1.2, 0, 0, e], [0.3, 1.02, e * 1.2, 0, 0, e], [L - 0.5, 1.02, e * 1.2, 0, 0, e]]); }
        quad(6, c, [[13.8, 0.35, -W * 0.96, 0, 0, 0], [13.8, 0.35, W * 0.96, 0, 0, 0], [14.05, 2.3, -W * 0.96, 0, 0, 0], [14.05, 2.3, W * 0.96, 0, 0, 0]]); quad(6, c, [[14.05, 2.3, -W * 0.96, 0, 0.5, 0], [14.05, 2.3, W * 0.96, 0, 0.5, 0], [13.15, 3.58, -W * 0.96, 0, 0.5, 0], [13.15, 3.58, W * 0.96, 0, 0.5, 0]]);
        for (let i = 0; i < 10; i++) { const [a0, h0, n0, m0] = ROOF[i], [a1, h1, n1, m1] = ROOF[i + 1]; quad(1, c, [[0, h0, a0, 0, m0, n0], [13.15, h0, a0, 0, m0, n0], [0, h1, a1, 0, m1, n1], [13.0, h1, a1, 0, m1, n1]]); quad(6, c, [[13.15, h0, a0, 0, 0.3, 0], [13.15, h0, a0, 0, 0.3, 0], [13.15, 3.58, a1, 0, 0.3, 0], [13.05, h1, a1, 0, 0.3, 0]]); }
        const box = (u0, u1, h0, h1, w) => { for (const e of [-1, 1]) quad(5, c, [[u0, h0, e * w, 0, 0, e], [u1, h0, e * w, 0, 0, e], [u0, h1, e * w * 0.92, 0, 0.2, e], [u1, h1, e * w * 0.92, 0, 0.2, e]]); quad(5, c, [[u0, h1, -w * 0.92, 0, 1, 0], [u1, h1, -w * 0.92, 0, 1, 0], [u0, h1, w * 0.92, 0, 1, 0], [u1, h1, w * 0.92, 0, 1, 0]]); for (const u of [u0, u1]) quad(5, c, [[u, h0, -w, 0, 0.3, 0], [u, h0, w, 0, 0.3, 0], [u, h1, -w * 0.92, 0, 0.3, 0], [u, h1, w * 0.92, 0, 0.3, 0]]); };
        box(12.5, 13.55, 3.55, 4.42, 0.36); box(1.6, 4.4, 4.0, 4.58, 0.92); box(5.6, 6.7, 4.0, 4.72, 0.40); box(7.7, 10.8, 4.0, 4.52, 0.80); quad(2, c, [[0, 1.02, -W, 0, 0, 0], [0, 1.02, W, 0, 0, 0], [0, 3.58, -W, 0, 0, 0], [0, 3.58, W, 0, 0, 0]]);
        quad(3, c, [[-0.42, 1.1, 0.72, 0, 0, 1], [0, 1.1, 0.72, 0, 0, 1], [-0.42, 3.35, 0.72, 0, 0, 1], [0, 3.35, 0.72, 0, 0, 1]]); continue; }
      for (const e of [-1, 1]) {
        quad(0, c, [[0, 1.02, e * W, 0, 0, e], [L, 1.02, e * W, 0, 0, e], [0, 3.58, e * W, 0, 0, e], [L, 3.58, e * W, 0, 0, e]]);
        quad(4, c, [[0.3, 0.02, e * 1.2, 0, 0, e], [L - 0.3, 0.02, e * 1.2, 0, 0, e], [0.3, 1.02, e * 1.2, 0, 0, e], [L - 0.3, 1.02, e * 1.2, 0, 0, e]]);
      }
      for (let i = 0; i < 10; i++) { const [a0, h0, n0, m0] = ROOF[i], [a1, h1, n1, m1] = ROOF[i + 1]; quad(1, c, [[0, h0, a0, 0, m0, n0], [L, h0, a0, 0, m0, n0], [0, h1, a1, 0, m1, n1], [L, h1, a1, 0, m1, n1]]); }
      for (const u of [0, L]) { quad(2, c, [[u, 1.02, -W, 0, 0, 0], [u, 1.02, W, 0, 0, 0], [u, 3.58, -W, 0, 0, 0], [u, 3.58, W, 0, 0, 0]]); for (let i = 0; i < 10; i += 1) { const a = ROOF[i], b = ROOF[i + 1]; quad(2, c, [[u, 3.58, a[0]], [u, 3.58, b[0]], [u, a[1], a[0]], [u, b[1], b[0]]]); } }
      // the way through to the next: a concertina
      if (c < CAR.n) for (const [u0, u1] of [[L, L + 0.42]]) for (const e of [-1, 1]) { quad(3, c, [[u0, 1.1, e * 0.72, 0, 0, e], [u1, 1.1, e * 0.72, 0, 0, e], [u0, 3.35, e * 0.72, 0, 0, e], [u1, 3.35, e * 0.72, 0, 0, e]]); quad(3, c, [[u0, 3.35, -0.72, 0, 1, 0], [u1, 3.35, -0.72, 0, 1, 0], [u0, 3.35, 0.72, 0, 1, 0], [u1, 3.35, 0.72, 0, 1, 0]]); }
      if (c > 0) for (const e of [-1, 1]) { quad(3, c, [[-0.42, 1.1, e * 0.72, 0, 0, e], [0, 1.1, e * 0.72, 0, 0, e], [-0.42, 3.35, e * 0.72, 0, 0, e], [0, 3.35, e * 0.72, 0, 0, e]]); quad(3, c, [[-0.42, 3.35, -0.72, 0, 1, 0], [0, 3.35, -0.72, 0, 1, 0], [-0.42, 3.35, 0.72, 0, 1, 0], [0, 3.35, 0.72, 0, 1, 0]]); }
      // ventilators on the roof
      for (let i = 0; i < 5; i++) { const u = 2.2 + i * 2.4, w = 0.30, d = 0.26, h = 4.44; quad(5, c, [[u - w, 4.2, d, 0, 0, 1], [u + w, 4.2, d, 0, 0, 1], [u - w * 0.8, h, d * 0.8, 0, 0.6, 0.8], [u + w * 0.8, h, d * 0.8, 0, 0.6, 0.8]]); quad(5, c, [[u - w, 4.2, -d, 0, 0, -1], [u + w, 4.2, -d, 0, 0, -1], [u - w * 0.8, h, -d * 0.8, 0, 0.6, -0.8], [u + w * 0.8, h, -d * 0.8, 0, 0.6, -0.8]]); quad(5, c, [[u - w * 0.8, h, d * 0.8, 0, 1, 0], [u + w * 0.8, h, d * 0.8, 0, 1, 0], [u - w * 0.8, h, -d * 0.8, 0, 1, 0], [u + w * 0.8, h, -d * 0.8, 0, 1, 0]]); }
    }
    return { carGeo: geo([["position", at, 3], ["aKind", k, 4]], ix) };
  })();
  const rocks = Array.from({ length: CAR.n + 1 }, () => new V4()), rockT = T.uniformArray(rocks, "vec4"), kindA = attr("aKind"), rock = rockT.element(T.int(kindA.y.add(0.5).floor())), s0 = kindA.y.mul(CAR.pitch).add(CAR.first).add(away), wA = wayAt(s0.add(2.5)), wB = wayAt(s0.add(CAR.len - 2.5));
  const frame = T.wgsl(`fn carAt(A: vec4f, B: vec4f, p0: vec3f, K: vec4f, eye: vec3f, what: f32) -> vec3f { let kk = smoothstep(0.8, 1.2, p0.y); let p = vec3f(p0.x, p0.y + kk * (K.x + p0.z * K.y + (p0.x - 7.0) * K.z), p0.z - kk * (p0.y - 0.8) * K.y);
    let p1 = vec3f(A.x, rise(A.y), A.y); let p2 = vec3f(B.x, rise(B.y), B.y); let t = normalize(p2 - p1); let r = normalize(vec3f(t.z, 0.0, -t.x)); let u = normalize(vec3f(0.0, 1.0, 0.0) - t * t.y);
    let q = p1 + t * (p.x - 2.5) + u * p.y + r * p.z; if (what < 0.5) { return vec3f(q.xy, -q.z); }
    if (what > 1.5) { return vec3f(t.x, t.z, 0.0); }
    let v = vec3f(eye.x, eye.y, -eye.z) - q; return vec3f(dot(v, t), dot(v, u), dot(v, r)); }`, [lib]);
  const carF = T.wgslFn("fn carF(A: vec4f, B: vec4f, p: vec3f, K: vec4f, eye: vec3f, what: f32) -> vec3f { return carAt(A, B, p, K, eye, what); }", [frame]), carP = carF({ A: wA, B: wB, p: Q, K: rock, eye, what: T.float(0) });
  mesh(carGeo, carP, T.wgslFn(`fn train(q: vec3f, k: vec4f, view: vec3f, way: vec3f, run: f32, away: f32, high: f32, sleep: f32, dusk: f32, dawn: f32, wind: f32, play: f32, clock: f32, stopped: f32, entry: vec4f, plate: texture_2d<f32>, folk: texture_2d<f32>, pair: texture_2d<f32>, smp: sampler) -> vec4f {
    let V = normalize(view); let kind = k.x; let car = floor(k.y + 0.5); let u = q.x; if (car * ${CAR.pitch.toFixed(1)} + ${CAR.first} + away + u > ${(FAR - 0.6).toFixed(1)}) { discard; } let v = q.y; let sg = sign(q.z); let fu = max(fwidth(u), 0.0005); let fv = max(fwidth(v), 0.0005);
    let near = clamp(1.7 - fu * 26.0, 0.0, 1.0); let engine = step(${CAR.n - 0.5}, car);
    var n = normalize(vec3f(0.0, k.z, k.w)); var flat1 = n; if (kind > 1.5 && kind < 2.5) { n = vec3f(select(1.0, -1.0, u < 1.0), 0.0, 0.0); }
    var alb = lin(vec3f(0.092, 0.365, 0.245)); var glow = vec3f(0.0); var dent = vec2f(0.0); var gloss = 0.35; var occ = 1.0; let wear = ns(vec2f(u * 1.3 + car * 31.0, v * 2.1)); let fine = ns(vec2f(u * 9.0 + car * 17.0, v * 13.0));
    if (kind < 0.5) {
      let along2 = V.x / max(abs(V.z), 0.12); let drop = V.y / max(abs(V.z), 0.12); let r = vec2f(-along2, -drop);     // how the eye wanders on for each metre deeper
      // sheet metal: ribs below, seams between the windows, rows of rivets
      let rib = (v - 1.16) / 0.135; let ribs = step(1.12, v) * step(v, 1.74); let rs = sin(fract(rib) * 6.2832) * ribs * step(abs(u - 7.0), 5.6);
      n = normalize(n + vec3f(0.0, 0.55 * rs * clamp(1.4 - fv * 9.0, 0.0, 1.0), 0.0) + vec3f(0.05 * (wear - 0.5), 0.10 * (ns(vec2f(u * 0.8 + car * 5.0, v * 0.9)) - 0.5), 0.0));
      alb = alb * (0.86 + 0.28 * wear) * (0.93 + 0.14 * fine); let pillow = fract((u - ${CAR.w0}) / ${CAR.wp} + 0.5) - 0.5; dent = vec2f(0.085 * pillow + 0.085 * (ns(vec2f(u * 1.1 + car * 5.0, v * 1.2 + 4.0)) - 0.5), 0.11 * (ns(vec2f(u * 0.7 + 9.0, v * 1.5 + car)) - 0.5) + 0.05 * sin((v - 2.6) * 2.4));
      let rain = ns(vec2f(u * 23.0 + car * 13.0, v * 0.42)); let rain2 = ns(vec2f(u * 61.0 + car * 3.0, v * 0.8)); let washed = smoothstep(0.56, 0.86, rain * 0.7 + 0.3 * rain2); alb = mix(alb, lin(vec3f(0.56, 0.50, 0.36)), washed * 0.26 * smoothstep(1.2, 3.3, v)); gloss = gloss * (1.0 - 0.45 * washed);
      let seam = abs(fract((u - ${CAR.w0} - ${CAR.wp / 2}) / ${CAR.wp} + 0.5) - 0.5) * ${CAR.wp}; alb = alb * (1.0 - 0.45 * cover(seam - 0.008, fu) * step(1.80, v));
      let rv = vec2f((fract(u / 0.17) - 0.5) * 0.17, min(abs(v - 1.80), abs(v - 3.40))); let rw = vec2f(seam - 0.045, (fract(v / 0.17) - 0.5) * 0.17); let rd = min(length(rv), length(rw) + 9.0 * step(v, 1.8));
      alb = alb * (1.0 + near * (0.75 * cover(rd - 0.017, fu) - 0.0)); 
      // two yellow lines
      let ln = max(cover(abs(v - 1.885) - 0.034, fv), cover(abs(v - 3.13) - 0.024, fv)); let chip = smoothstep(0.24, 0.34, ns(vec2f(u * 6.0 + car * 9.0, v * 30.0)));
      alb = mix(alb, lin(vec3f(0.90, 0.68, 0.24)) * (0.85 + 0.2 * fine), ln * mix(1.0, chip, near * 0.8));
      // rust runs down from the windows; the dust of the hills lies on the lower half
      let i = clamp(round((u - ${CAR.w0}) / ${CAR.wp}), 0.0, 6.0); let wx = u - ${CAR.w0} - i * ${CAR.wp}; let wy = v - ${(CAR.sill + CAR.lintel) / 2};
      let tear = smoothstep(0.55, 0.85, ns(vec2f(u * 13.0 + car * 7.0, v * 0.7))) * smoothstep(1.1, 2.0, v) * step(v, 2.0) * smoothstep(0.62, 0.40, abs(wx)); alb = mix(alb, lin(vec3f(0.33, 0.19, 0.10)), tear * 0.55 * near);
      let dustA = smoothstep(2.15, 1.02, v + 0.45 * (ns(vec2f(u * 2.2 + car * 3.0, v * 1.4)) - 0.5)) ; alb = mix(alb, lin(vec3f(0.62, 0.47, 0.30)), dustA * (0.24 + 0.24 * fine)); gloss = gloss * (1.0 - 0.7 * dustA);
      // the board with the name of the train
      if (car < 0.5 && sg > 0.0) { let b = vec2f((u - 7.0) / 4.3, (v - 1.46) / 0.705); let bd = box2(vec2f(u - 7.0, v - 1.46), vec2f(2.15, 0.352), 0.05);
        alb = mix(alb, alb * 0.25, cover(box2(vec2f(u - 7.03, v - 1.42), vec2f(2.15, 0.352), 0.05), 0.05)); let pic = textureSampleLevel(plate, smp, vec2f(b.x + 0.5, b.y + 0.5), 0.0).rgb; let line = smoothstep(0.05, 0.03, abs(bd + 0.055)) * 0.0;
        alb = mix(alb, mix(pic * (0.86 + 0.14 * fine), lin(vec3f(0.10, 0.27, 0.20)), line), cover(bd, fu)); n = normalize(mix(n, vec3f(0.0, 0.0, sg), cover(bd, fu))); glow += pic * cover(bd, fu) * 0.17 * (0.80 + 0.35 * smoothstep(1.15, 1.8, v)); }
      // doors at both ends
      let own = step(car, 0.5) * step(0.0, sg) * step(12.46, u); let dx = select(min(abs(u - 0.78), abs(u - ${CAR.len - 0.78})), 0.30 + abs(abs(u - 13.12) - 0.30) * 1.18 - 0.30, own > 0.5); let door = box2(vec2f(dx, v - 2.10), vec2f(0.36, 1.02), 0.05); alb = alb * (1.0 - 0.75 * cover(abs(door) - 0.014, fu)); let pull = box2(vec2f(abs(dx - 0.0) - 0.45, v - 1.95), vec2f(0.014, 0.42), 0.01); alb = mix(alb, lin(vec3f(0.80, 0.66, 0.36)), cover(pull, fu));
      let dw = box2(vec2f(dx, v - 2.58), vec2f(0.20, 0.34), 0.05); let small = box2(vec2f(min(abs(u - 1.78), abs(u - ${CAR.len - 1.78})), v - 2.62), vec2f(0.20, 0.20), 0.04);
      let frost = min(dw, small); alb = mix(alb, lin(vec3f(0.05, 0.12, 0.09)), cover(frost - 0.035, fu)); glow = mix(glow, vec3f(0.80, 0.50, 0.20) * (0.55 + 0.25 * ns(vec2f(u * 14.0, v * 14.0))), cover(frost, fu)); 
      if (own > 0.5) { let post = cover(abs(abs(u - 13.12) - 0.655) - 0.016, fu) * step(1.25, v) * step(v, 2.9); alb = mix(alb, lin(vec3f(0.86, 0.72, 0.42)), post); }
      // the windows: a frame, a reveal, a lit room behind it
      let half1 = vec2f(${CAR.win}, ${(CAR.lintel - CAR.sill) / 2}); let wd = box2(vec2f(wx, wy), half1, 0.075);
      let lamp = lampOf(car, i, sleep); let awake = step(0.5, lamp.r);
      alb = mix(alb, lin(vec3f(0.30, 0.42, 0.34)), cover(wd - 0.045, fu)); 
      let ins = cover(wd, fu); let g = vec2f(wx, wy) + r * 0.055; let glass = box2(g, half1 - 0.012, 0.065);
      var room = vec3f(0.0);
      { let hh = h22(vec2f(car * 13.0 + i, 5.0)); let zf = select(9.0, (1.35 - v) / min(r.y, -0.01), r.y < 0.0);
        let wallx = (${(CAR.wp / 2).toFixed(2)} * sign(r.x) - wx) / select(r.x, 0.001, abs(r.x) < 0.001); let z = min(2.2, min(zf, wallx)); let hit = vec3f(wx + r.x * z, v + r.y * z, z);
        let glowL = 0.40 + 0.80 * exp(-length(vec2f(hit.y - 3.25, (hit.z - 0.9) * 0.6)) * 0.70);
        var paint = mix(vec3f(0.93, 0.70, 0.37), vec3f(0.80, 0.52, 0.22), smoothstep(2.35, 1.6, hit.y)); let onSide = cover(wallx - min(2.2, zf), fu * (1.0 + 1.5 / max(abs(r.x), 0.15))); let onFloor = cover(zf - min(2.2, wallx), fu * 3.0); { let topb = 2.42 - 0.05 * smoothstep(0.5, 0.1, hit.z); var bench = mix(vec3f(0.23, 0.30, 0.17), vec3f(0.86, 0.62, 0.31), smoothstep(topb, topb + 0.02, hit.y)); bench = mix(bench, vec3f(0.66, 0.42, 0.18), smoothstep(0.05, 0.03, abs(hit.y - topb))); paint = mix(paint, vec3f(0.30, 0.18, 0.08), onFloor); paint = mix(paint, bench, onSide); }
        room = lin(paint) * glowL * 1.9;
        // who sits there
        var seat = array<f32, 7>(1.0, 0.0, 2.0, 4.0, 5.0, 6.0, 3.0); let who = select((i * 3.0 + car * 5.0 + 1.0) % 8.0, seat[i32(i + 0.5)], car < 0.5); let turned = select(select(-1.0, 1.0, hh.y > 0.45), 1.0, car < 0.5); let small2 = 1.0; let atGlass = step(abs(who - 2.5), 1.6) * step(0.5, abs(who - 2.0)) * step(0.5, abs(who - 3.0)); let sw = 0.012 * sin(clock * 1.7 + i * 2.0 + car); let sp = (vec2f(wx, v - 2.03) + r * mix(vec2f(0.10, 0.36), vec2f(0.06, 0.10), atGlass)) * vec2f(turned, 1.0) * small2 + vec2f(sw * step(who, 2.5), 0.36);
        let cell = clamp(vec2f(sp.x / 1.36 + 0.5, sp.y / 1.36), vec2f(0.004), vec2f(0.996)); let one = textureSampleLevel(folk, smp, vec2f((who % 4.0 + cell.x) / 4.0, (1.0 - floor(who / 4.0) + cell.y) / 2.0), clamp(log2(fu * 235.0), 0.0, 5.0)); let in2 = step(abs(sp.x), 0.67) * step(0.0, sp.y) * step(sp.y, 1.35);
        room = mix(room, one.rgb * (0.55 + 0.55 * smoothstep(1.9, 2.7, v)) * 1.25, one.a * in2);
        // the little table, a flask, a cup
        let tz = (2.03 - v) / min(r.y, -0.01); room = mix(room, lin(vec3f(0.70, 0.49, 0.25)) * (0.8 + 0.6 * min(tz, 0.5)), cover(box2(vec2f(wx + r.x * tz, tz - 0.27), vec2f(0.25, 0.23), 0.04), fu * 1.6) * step(0.0, tz));
        let fl = vec2f(wx, v) + r * 0.22 - vec2f(-0.14 + 0.28 * hh.x, 2.03); let flask = min(box2(fl - vec2f(0.0, 0.13), vec2f(0.052, 0.13), 0.025), min(box2(fl - vec2f(0.0, 0.28), vec2f(0.036, 0.040), 0.02), box2(fl - vec2f(0.068, 0.17), vec2f(0.016, 0.075), 0.015)));
        let tin = mix(vec3f(0.020, 0.10, 0.075), vec3f(0.30, 0.52, 0.36), smoothstep(0.035, -0.045, fl.x)); room = mix(room, mix(tin, vec3f(0.80, 0.66, 0.36), step(0.245, fl.y)), cover(flask, fu) * step(0.55, hh.y) * step(5.5, abs(who - 1.0) + 5.0 * step(4.5, who)));
        // curtains
        let cu = wx + r.x * 0.10; let open = select(0.33 + 0.10 * hh.x, 0.04, fract(hh.y * 11.0) > 0.90) - 0.015 * sin(clock * 0.9 + i); let cloth = cover(open - abs(cu) - 0.05 * smoothstep(2.1, 2.9, v) * abs(cu), fu); let fold = 0.5 + 0.5 * sin(abs(cu) * 88.0 + 1.5 * sin(v * 3.0 + i));
        room = mix(room, mix(vec3f(0.36, 0.25, 0.105), vec3f(0.80, 0.62, 0.36), fold) * (0.62 + 0.5 * smoothstep(1.9, 2.9, v)), cloth);
        room = mix(vec3f(0.010, 0.026, 0.026) + room * 0.045, room * (0.72 + 0.35 * lamp.g), awake); }
      let bar = cover(abs(g.y - 0.12) - 0.016, fv); room = mix(room, vec3f(0.05, 0.06, 0.04), bar * cover(glass, fu));
      let reveal = mix(vec3f(0.55, 0.33, 0.12), vec3f(0.95, 0.62, 0.26), step(0.0, -g.y)) * (0.15 + 0.85 * awake) * 0.55;
      glow = mix(glow, mix(reveal, room, cover(glass, fu)), ins); alb = mix(alb, vec3f(0.0), ins); gloss = mix(gloss, 0.10, ins);
      occ = 1.0 - 0.35 * smoothstep(3.36, 3.58, v);
      if (car < 0.5 && sg > 0.0 && entry.x > 0.01 && u > 11.9) {
        // the open door: a lit passage, and who stands in it
        let gate = box2(vec2f(u - 13.12, v - 2.14), vec2f(0.60 * entry.x, 1.07), 0.03); let gz = min(1.6, min(select(9.0, (1.10 - v) / min(r.y, -0.01), r.y < 0.0), (0.62 * sign(r.x) - (u - 13.12)) / select(r.x, 0.001, abs(r.x) < 0.001))); let gh = v + r.y * gz; let gu = u - 13.12 + r.x * gz;
        var hall = mix(lin(vec3f(0.52, 0.42, 0.20)), lin(vec3f(1.0, 0.80, 0.44)), smoothstep(2.02, 2.04, gh)); hall = mix(hall, lin(vec3f(0.35, 0.23, 0.11)), step(gh, 1.13)); hall = mix(hall, lin(vec3f(0.62, 0.40, 0.17)), smoothstep(0.018, 0.010, abs(gh - 2.03))); hall = hall * (0.62 + 1.15 * exp(-length(vec2f(gu, (gh - 3.15) * 0.9)) * 0.85)) * mix(1.0, 0.72, step(gz, 1.59));
        glow = mix(glow, hall, cover(gate, fu)); alb = mix(alb, vec3f(0.0), cover(gate, fu)); gloss = mix(gloss, 0.0, cover(gate, fu)); alb = mix(alb, lin(vec3f(0.55, 0.62, 0.50)), cover(abs(gate) - 0.022, fu)); glow = mix(glow, vec3f(0.55, 0.30, 0.10), cover(abs(gate + 0.012) - 0.012, fu) * step(0.5, entry.x));
        let who2 = vec2f(u - 13.12 + r.x * 0.10, v - 1.10 + r.y * 0.10); let tuv = vec2f((entry.y + clamp(who2.x / 1.2 + 0.5, 0.004, 0.996)) / 3.0, (who2.y * 250.0 + 8.0) / 540.0); let fig = textureSampleLevel(pair, smp, tuv, clamp(log2(fu * 250.0), 0.0, 5.0)); let fa2 = fig.a * step(abs(who2.x), 0.598) * step(0.0, who2.y) * step(who2.y, 2.1) * entry.z; glow = mix(glow, fig.rgb * (0.62 + 0.42 * smoothstep(1.2, 2.9, v)), fa2); alb = alb * (1.0 - fa2); gloss = gloss * (1.0 - fa2);
      }
      if (engine > 0.5) { gloss = 0.35; alb = lin(vec3f(0.085, 0.285, 0.200)) * (0.86 + 0.28 * wear); alb = mix(alb, lin(vec3f(0.93, 0.74, 0.30)), cover(abs(v - 1.80 - 0.42 * smoothstep(11.6, 13.4, u)) - 0.13, fv)); alb = mix(alb, lin(vec3f(0.93, 0.74, 0.30)), cover(abs(v - 1.52 - 0.42 * smoothstep(11.6, 13.4, u)) - 0.03, fv));
        let lx = clamp(round((u - 3.4) / 1.5), 0.0, 4.0); let lou = box2(vec2f(u - 3.4 - lx * 1.5, v - 2.85), vec2f(0.60, 0.40), 0.03); alb = mix(alb, alb * (0.22 + 0.9 * stripe(v / 0.13, 0.5, fv / 0.13)), cover(lou, fu)); alb = mix(alb, lin(vec3f(0.30, 0.42, 0.34)), cover(abs(lou) - 0.025, fu));
        let cab = min(box2(vec2f(u - 12.75, v - 2.86), vec2f(0.42, 0.33), 0.06), box2(vec2f(u - 1.1, v - 2.86), vec2f(0.36, 0.33), 0.06)); alb = mix(alb, lin(vec3f(0.45, 0.52, 0.44)), cover(cab - 0.05, fu)); glow = vec3f(1.0, 0.62, 0.25) * 0.8 * cover(cab, fu) * mix(0.35, 1.0, step(7.0, u)); let dr = box2(vec2f(u - 11.75, v - 2.2), vec2f(0.30, 1.0), 0.04); alb = alb * (1.0 - 0.7 * cover(abs(dr) - 0.03, fu)); }
    } else if (kind < 1.5) {
      let across = q.z; let run2 = ns(vec2f(u * 5.0 + car * 13.0, abs(across) * 0.9)) * 0.6 + 0.4 * ns(vec2f(u * 17.0 + car * 5.0, abs(across) * 1.6)); alb = lin(vec3f(0.215, 0.285, 0.255)) * (0.72 + 0.5 * run2); let cr = abs(fract(u / 0.68) - 0.5) * 0.68; alb = alb * (1.0 - 0.35 * cover(cr - 0.02, fu)); n = normalize(n + vec3f(0.35 * (smoothstep(0.05, 0.0, abs(cr - 0.03)) ) * near, 0.0, 0.0));
      alb = mix(alb, lin(vec3f(0.60, 0.48, 0.33)), 0.30 * smoothstep(0.35, 0.85, run2) * smoothstep(0.2, 1.3, abs(across))); gloss = (0.10 + 0.34 * run2) * (1.0 - 0.65 * cover(cr - 0.03, fu)); alb = alb * (1.0 - 0.34 * dusk * (1.0 - run2));
      alb = mix(alb, lin(vec3f(0.075, 0.24, 0.17)), smoothstep(3.80, 3.72, v)); alb = mix(alb, vec3f(0.01), cover(abs(v - 3.62) - 0.02, fv) * 0.7);
    } else if (kind < 2.5) { let x = q.z; let fx = max(fwidth(x), 0.001); alb = lin(vec3f(0.080, 0.235, 0.170)) * (0.8 + 0.3 * wear); gloss = 0.25; occ = mix(0.62, 1.0, smoothstep(0.7, 1.4, abs(x))); glow = vec3f(0.95, 0.46, 0.14) * 0.045 * exp(-max(abs(x) - 0.72, 0.0) * 5.0) * exp(-pow((v - 2.6) / 0.9, 2.0)) * step(car, 9.5); alb = alb * (1.0 - 0.5 * cover(abs(abs(x) - 0.84) - 0.02, fx)); let la = max(cover(abs(abs(abs(x) - 1.20) - 0.16) - 0.018, fx), cover(abs(abs(x) - 1.20) - 0.16, fx) * cover(abs(fract(v / 0.30) - 0.5) * 0.30 - 0.016, fv)) * step(1.2, v) * step(v, 3.5); alb = mix(alb, lin(vec3f(0.42, 0.52, 0.45)), la); alb = mix(alb, lin(vec3f(0.62, 0.47, 0.30)), 0.4 * smoothstep(1.9, 1.0, v));
      if (car < 0.5 && u < 1.0) { glow = vec3f(0.0); occ = 1.0; let ring1 = box2(vec2f(x, v - 2.22), vec2f(0.80, 1.17), 0.16); let fold = cover(ring1, fx); alb = mix(alb, lin(vec3f(0.13, 0.13, 0.115)) * (0.45 + 1.0 * stripe(ring1 / 0.062, 0.5, fx / 0.062)), fold); let leaf = box2(vec2f(x, v - 2.22), vec2f(0.56, 0.98), 0.07); alb = mix(alb, lin(vec3f(0.095, 0.30, 0.215)) * (0.85 + 0.3 * wear), cover(leaf, fx)); alb = alb * (1.0 - 0.7 * cover(abs(leaf) - 0.016, fx));
        let pane2 = box2(vec2f(x, v - 2.62), vec2f(0.27, 0.36), 0.05); alb = mix(alb, lin(vec3f(0.40, 0.50, 0.42)), cover(pane2 - 0.04, fx)); glow = mix(glow, mix(vec3f(0.86, 0.50, 0.18), vec3f(1.0, 0.70, 0.32), smoothstep(2.3, 3.0, v)) * 0.85, cover(pane2, fx)); alb = mix(alb, lin(vec3f(0.80, 0.66, 0.36)), cover(box2(vec2f(x - 0.42, v - 2.0), vec2f(0.014, 0.20), 0.01), fx));
        let lampc = length(vec2f(abs(x) - 1.36 + 0.02, v - 2.42)); alb = mix(alb, lin(vec3f(0.30, 0.33, 0.30)), cover(lampc - 0.16, fx)); alb = mix(alb, vec3f(0.01), cover(lampc - 0.12, fx)); alb = mix(alb, lin(vec3f(0.90, 0.68, 0.24)), cover(abs(v - 1.885) - 0.034, fv) * (1.0 - fold)); n = normalize(n + vec3f(0.0, 0.10 * (wear - 0.5), 0.0)); gloss = 0.30; } }
    else if (kind < 3.5) { let f = fract(u / 0.105); let tri = 1.0 - abs(2.0 * f - 1.0); alb = lin(vec3f(0.30, 0.27, 0.20)) * (0.35 + 0.9 * tri) * (0.8 + 0.4 * fine); n = normalize(n + vec3f(1.6 * (step(0.5, f) - 0.5), 0.0, 0.0)); gloss = 0.05;
      let lampv = exp(-pow((v - 2.75) / 0.75, 2.0)); glow = vec3f(0.95, 0.46, 0.14) * (0.05 + 0.30 * lampv) * (0.25 + 0.75 * tri * tri) * step(0.5, abs(k.w)) * step(car, 9.5); }
    else if (kind < 4.5) {
      // bogies: side frame, springs, axle boxes, wheels behind; tanks and boxes between them
      let b0 = select(u - ${CAR.len - 2.5}, u - 2.5, u < 7.0); let bx = abs(b0); let w2 = vec2f(bx - 1.12, v - 0.63); let wh = length(w2);
      let arm = 0.70 + 0.07 * cos(b0 * 2.8); let fr = max(abs(v - arm) - 0.085, bx - 1.62); let ax = box2(w2, vec2f(0.15, 0.17), 0.035); let bol = max(abs(v - 0.60) - 0.17 + 0.28 * max(bx - 0.30, 0.0), bx - 0.62); let foot = max(box2(vec2f(bx - 1.12 - 0.50 * sign(w2.x), v - 0.55), vec2f(0.05, 0.20), 0.02), 0.0 - 1.0);
      let box1 = box2(vec2f(u - 5.9, v - 0.70), vec2f(0.88, 0.29), 0.04); let box3 = box2(vec2f(u - 8.2, v - 0.74), vec2f(0.62, 0.21), 0.205); let step1 = min(box2(vec2f(min(abs(u - 0.78), abs(u - ${CAR.len - 0.78})), v - 0.52), vec2f(0.34, 0.025), 0.01), max(abs(abs(min(abs(u - 0.78), abs(u - ${CAR.len - 0.78}))) - 0.33) - 0.02, abs(v - 0.76) - 0.26));
      let metal = min(min(min(fr, ax), min(bol, foot)), min(min(box1, box3), step1)); let d = min(metal, wh - 0.455);
      alb = lin(vec3f(0.235, 0.215, 0.180)) * (0.75 + 0.5 * fine); alb = mix(alb, lin(vec3f(0.52, 0.41, 0.28)), 0.45 * smoothstep(0.3, 0.8, wear)); gloss = 0.12; occ = 0.40 + 0.60 * smoothstep(0.98, 0.45, v);
      if (metal > 0.0) { alb = alb * mix(0.50, 0.85, smoothstep(0.30, 0.33, wh)); alb = mix(alb, lin(vec3f(0.50, 0.48, 0.42)), 0.55 * smoothstep(0.375, 0.385, wh)); let turn1 = rot2(w2 * vec2f(sign(b0), 1.0), (run + away) / 0.455); alb = alb * (1.0 - 0.5 * cover(box2(turn1 - vec2f(0.0, 0.19), vec2f(0.03, 0.05), 0.02), fu)); occ = occ * 0.62; n = normalize(vec3f(0.0, -0.25, sg)); }
      else { n = normalize(vec3f(0.0, 0.30 - 1.1 * smoothstep(-0.05, 0.0, metal) * step(v, arm), sg)); alb = alb * (1.0 + 0.8 * smoothstep(0.022, 0.0, -metal) * step(0.6, v)); }
      let coil = step(abs(bx - 0.44), 0.09) * step(0.36, v) * step(v, 0.90) + step(abs(bx - 1.12), 0.10) * step(0.80, v); alb = mix(alb, alb * (0.35 + 1.5 * stripe(v / 0.075 + 0.6 * bx, 0.5, fv / 0.075)), clamp(coil, 0.0, 1.0));
      let cv = cover(d, fu); alb = alb * cv; if (cv < 0.004) { return vec4f(0.0012, 0.0026, 0.0026, 1.0); }
    } else if (kind < 5.5) { alb = lin(vec3f(0.16, 0.21, 0.185)) * (0.8 + 0.4 * wear); }
    else { let x = q.z; let fx = max(fwidth(x), 0.001); n = normalize(vec3f(0.85, 0.4, 0.0)); gloss = 0.35; alb = lin(vec3f(0.085, 0.285, 0.200)); alb = mix(alb, lin(vec3f(0.93, 0.74, 0.30)), cover(abs(v - 1.98 - 0.28 * (abs(x) / 1.5 - 0.5)) - 0.15, fv)); let ws = box2(vec2f(abs(x) - 0.70, v - 2.92), vec2f(0.55, 0.34), 0.07); alb = mix(alb, lin(vec3f(0.45, 0.52, 0.44)), cover(ws - 0.05, fx)); alb = mix(alb, vec3f(0.01, 0.02, 0.02), cover(ws, fx)); glow = vec3f(1.0, 0.62, 0.25) * 0.30 * cover(ws, fx); }
    let tW = vec3f(way.x, 0.0, way.y); let rW = vec3f(way.y, 0.0, -way.x); let world = tW * n.x + vec3f(0.0, 1.0, 0.0) * n.y + rW * n.z;
    let sky = mix(vec3f(0.060, 0.135, 0.140), vec3f(0.10, 0.14, 0.125), dusk) * (0.60 + 0.40 * n.y) + vec3f(0.19, 0.235, 0.22) * dawn * (0.45 + 0.55 * max(n.y, 0.0));
    let rim = vec3f(0.60, 0.65, 0.58) * dawn * pow(max(dot(world, normalize(vec3f(0.35, 0.45, 0.82))), 0.0), 1.3) + vec3f(1.0, 0.50, 0.17) * dusk * 0.95 * pow(max(dot(world, normalize(vec3f(-0.45, 0.30, 0.85))), 0.0), 1.2);
    let key = vec3f(0.62, 0.74, 0.70) * max(dot(world, normalize(vec3f(-0.62, 0.55, -0.58))), 0.0) * 0.42;
    // the lit bank throws some of its light back up
    let bounce = vec3f(1.0, 0.62, 0.27) * 0.42 * exp(-max(v - 0.9, 0.0) * 0.95) * max(0.35 - n.y * 0.6, 0.0) * step(car, ${CAR.n - 0.5}) * step(kind, 4.5) * select(1.0, 1.5, kind > 3.5);
    var c = alb * (sky + rim + key + bounce) * occ;
    let nv = max(dot(n, V), 0.0); let fres = 0.04 + 0.96 * pow(1.0 - nv, 5.0); let R = reflect(-V, n); let Rw = tW * R.x + vec3f(0.0, 1.0, 0.0) * R.y + rW * R.z;
    let env1 = mix(vec3f(0.03, 0.05, 0.045), mix(vec3f(0.10, 0.20, 0.20), vec3f(0.42, 0.26, 0.12), dusk * 0.5), smoothstep(-0.10, 0.25, Rw.y)) + vec3f(1.0, 0.48, 0.15) * dusk * 1.7 * exp(-pow((Rw.y - 0.20) / 0.13, 2.0)) * smoothstep(0.55, 0.98, Rw.z); c += env1 * fres * gloss * 2.2 * occ + vec3f(0.55, 0.70, 0.66) * pow(max(dot(Rw, normalize(vec3f(-0.62, 0.55, -0.58))), 0.0), 40.0) * gloss * 0.35;
    // the lacquer shows the lit bank as in a dark mirror
    if (kind < 0.5) { let RF = reflect(-V, normalize(flat1 + vec3f(dent.x * 0.30, dent.y * 0.45, 0.0))); let down = max(-RF.y, 0.04); let out = abs(RF.z); let far = (v + 0.25) / down; let m = vec3f(u + car * ${CAR.pitch.toFixed(1)} + RF.x * far, -0.05, ${CAR.wide} + out * far);
      let bank = smoothstep(9.6, 8.4, m.z); let broad = vec3f(1.0, 0.60, 0.25) * 1.15 * smoothstep(1.7, 3.3, m.z) * exp(-max(m.z - 3.3, 0.0) * 0.30) * (0.90 + 0.10 * cos((m.x - ${CAR.w0}) / ${CAR.wp} * 6.2832)); let earth = mix(vec3f(0.22, 0.225, 0.19), vec3f(0.24, 0.185, 0.105), smoothstep(5.4, 6.2, m.z));
      let seen2 = mix(mix(vec3f(0.022, 0.058, 0.042), vec3f(0.20, 0.15, 0.075), dusk * 0.42) + vec3f(0.10, 0.13, 0.115) * dawn, earth * (broad * 0.92 + 0.10 * spill(m, vec3f(0.0, 1.0, 0.0), high, sleep) + vec3f(0.06, 0.11, 0.11)), bank);
      let ribbed = 1.0 - 0.45 * smoothstep(0.3, 0.9, sin((v - 1.16) / 0.135 * 6.2832)) * step(1.12, v) * step(v, 1.74); c += seen2 * (0.155 + 1.1 * fres) * gloss / 0.35 * step(0.0, -RF.y) * (0.82 + 0.36 * wear) * ribbed * step(0.01, gloss) * (1.0 - step(0.9, engine) * 0.5); }
    if (car < 1.5 && kind > 0.5 && kind < 5.5) { let to = vec3f(8.4 - ${CAR.first} - away - u - car * ${CAR.pitch.toFixed(1)}, 7.0 - v, -3.3 - q.z); let l2 = dot(to, to); c += alb * mix(vec3f(0.12, 1.0, 0.55), vec3f(1.0, 0.07, 0.03), stopped) * (5.0 + 9.0 * stopped) / (l2 + 2.0) * max(dot(n, to / sqrt(l2)), 0.0); }
    c = knee(c) + glow; return vec4f(min(c, vec3f(1.0)), 1.0);
  }`, [lib])({ q: vary(Q), k: vary(kindA), view: vary(carF({ A: wA, B: wB, p: Q, K: rock, eye, what: T.float(1) })), way: vary(carF({ A: wA, B: wB, p: Q, K: rock, eye, what: T.float(2) })), ...common, stopped, entry: door, plate: tx(board), folk: tx(folk), pair: tx(pair), smp: sm(board) }));

  // ---- dry grass on every edge
  for (const lush of [false, true]) { const n = lush ? 15000 : 13000, at = [], b = [], ix = [], V = [[-1, 0], [1, 0], [-0.72, 0.5], [0.72, 0.5], [0, 1]];
    for (let i = 0; i < n; i++) { const o = i * 5, left = lush ? +(i % 3 === 0) : i % 2, r = [hash(i * 1.7 + 0.3), hash(i * 2.9 + 4.1), hash(i * 5.3 + 1.7)]; for (const v of V) { at.push(v[0], v[1], hash(i * 7.7)); b.push(r[0], left, r[1], r[2]); } ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4); }
    const LOOP = lush ? 50 : FAR + BACK - 1, blade = attr("aBlade"), args = { q: Q, b: blade, run, clock, blow: wind, G }, sway = T.wgslFn(`fn sway(q: vec3f, b: vec4f, run: f32, clock: f32, blow: f32, G: mat4x4f) -> vec3f {
      let s = fract(b.x - run / ${LOOP.toFixed(1)}) * ${LOOP.toFixed(1)} - ${(BACK - 0.5).toFixed(1)}; let S = s + run; let sea = plain(S, G); let out = mix(b.z * b.z, fract(b.z * 2.0 + b.w), sea); var g = select(ground(4.0, 1.0 - 0.98 * out, s, S, G), ground(0.0, 0.98 * out, s, S, G), b.y > 0.5); if (b.y < 0.5 && sea > 0.18 + 0.60 * ns(vec2f(S * 0.35, 5.0 + b.w * 1.5)) && (s > 27.0 || meadow(S, G) > 0.5) && b.z > 0.50) { g = ground(2.0, 5.9 + 2.3 * fract(b.w * 7.0), s, S, G); } ${lush ? "if (b.y > 0.5 && b.z > 0.66) { g = ground(2.0, -2.9 - 0.7 * fract(b.w * 7.0), s, S, G); }" : ""}
      let clump = smoothstep(0.25, 0.75, ns(vec2f(S * 0.55, 81.0 + b.y * 9.0))); let H = (0.16 + 0.42 * b.w * b.w + 0.20 * clump) * (1.0 + 0.85 * sea) * step(max(b.z * 0.0, fract(b.x * 37.0) * 1.7 - 0.7 - sea * 1.0), 0.0 + 0.0001 + sea) * step(begin(g.y, G) + 0.1, s) * step(s, ${(FAR - 2).toFixed(1)}) * (1.0 - step(0.01, stand(S, G)) * step(5.0, g.y)) ${lush ? "* step(0.02 + fract(b.w * 13.0) * 0.9, meadow(S, G)) * smoothstep(43.0, 30.0 + 10.0 * b.w, s) * (0.75 + 0.55 * clump)" : ""}; let w = (0.017 + 0.00042 * (s + 18.0)) * step(0.001, H);
      let gust = gusts(S, g.y, clock); let wind = 0.16 + 0.12 * sin(clock * 5.0 + S * 0.8) + blow * (0.15 + 0.85 * gust) + 0.05 * sin(clock * 1.7 + S * 1.9); let lean = (q.z - 0.5) * 0.9 - wind; let k = q.y * q.y; let t = select(1.0, -1.0, b.y > 0.5);
      let wide = q.x * w * (1.0 - 0.3 * q.y); let turn = q.z * 3.0; return g + vec3f(lean * k * H + wide * cos(turn), t * (0.15 + 0.4 * b.w) * k * H + wide * sin(turn), H * q.y * (1.0 - 0.18 * abs(lean) * q.y) - 0.03); }`, [LAND])(args), w = wayAt(sway.x), P = spaceOf({ w, t: sway });
    mesh(geo([["position", at, 3], ["aBlade", b, 4]], ix), P, T.wgslFn(`fn grass(tr: vec3f, q: vec3f, b: vec4f, way: vec2f, G: mat4x4f, run: f32, away: f32, high: f32, sleep: f32, dusk: f32, dawn: f32, wind: f32, play: f32, clock: f32) -> vec4f {
      let t = q.y; let dry = smoothstep(0.2, 0.8, b.w + 0.5 * (ns(vec2f((tr.x + run) * 0.3, 7.0)) - 0.5)); let own = 0.78 + 0.44 * fract(b.w * 31.0); let alb = lin(mix(mix(vec3f(0.10, 0.125, 0.06), vec3f(0.26, 0.30, 0.14), t), mix(vec3f(0.20, 0.17, 0.09), vec3f(0.80, 0.69, 0.42), t), dry));
      let P = vec3f(tr.x - away - ${CAR.first}, tr.z, abs(tr.y)); let tW = vec3f(way.x, 0.0, way.y); let rW = vec3f(way.y, 0.0, -way.x); let sun = normalize(vec3f(-0.45, 0.20, 0.88)); let L = vec3f(dot(sun, tW), sun.y, dot(sun, rW));
      let light = mix(vec3f(0.10, 0.20, 0.20), vec3f(0.15, 0.20, 0.17), dusk) * (0.5 + 0.7 * t) + vec3f(1.0, 0.52, 0.18) * dusk * 0.7 * t * max(L.y + 0.6, 0.0) + spill(P, vec3f(0.0, 0.35, -0.94), high + select(0.0, 1.15, tr.y < 0.0), sleep) * 0.85 * (0.25 + 0.75 * t) + vec3f(0.42, 0.33, 0.17) * 0.55 * t * t * smoothstep(17.0, 9.0, abs(tr.y)) * smoothstep(60.0, 20.0, tr.x);
      let gust = gusts(tr.x + run, tr.y, clock); let sea = plain(tr.x + run, G); let silver = smoothstep(0.42, 0.72, gust) * wind * (0.3 + 0.7 * t) * (0.6 + 0.4 * sea); let day = vec3f(0.46, 0.52, 0.46) * dawn * (0.22 + 1.05 * t) + vec3f(0.44, 0.35, 0.13) * dawn * t * t * (0.3 + 0.9 * fract(b.w * 17.0)); return vec4f(knee(mix(mix(alb, lin(mix(vec3f(0.20, 0.24, 0.13), mix(vec3f(0.62, 0.64, 0.38), vec3f(0.82, 0.74, 0.47), smoothstep(0.55, 0.8, dry)), t)) * own, 0.6 * sea), lin(vec3f(0.84, 0.86, 0.72)), 0.75 * silver) * (light + day) * 0.9), 1.0); }`, [LAND])({ tr: vary(sway), q: vary(Q), b: vary(blade), way: vary(w.zw), G, ...common })); }

  // ---- telegraph poles along the line, and their wires
  const bare = T.uniform(new V4(-1e6, -1e6, -1e6, -1e6));
  const SPAN = 24, ARM = -4.55, wires = attr("aWire");
  { const at = [], ix = [], N = 8, SIDES = 6, ring = (i, h, r, off, c) => { for (let k = 0; k <= SIDES; k++) at.push(i, 0, h, r, k / SIDES, off, c); }, put = (n, f) => { const b = at.length / 7; f(); for (let j = 0; j + 1 < n; j++) for (let k = 0; k < SIDES; k++) { const a = b + j * (SIDES + 1) + k; ix.push(a, a + 1, a + SIDES + 1, a + 1, a + SIDES + 2, a + SIDES + 1); } };
    const list = []; for (let i = 0; i < N; i++) { put(2, () => { ring(i, -0.5, 0.115, 0, 0); ring(i, 6.5, 0.075, 0, 0); }); for (const h of [6.15]) for (const x of [-0.72, -0.26, 0.26, 0.72]) put(3, () => { ring(i, h + 0.03, 0.045, x, 1); ring(i, h + 0.13, 0.055, x, 1); ring(i, h + 0.20, 0.018, x, 1); }); for (const h of [6.15]) list.push([i, h]); }
    const n0 = at.length / 7; for (const [i, h] of list) for (const [x0, x1, y0, y1, z] of [[-0.85, 0.85, -0.05, 0.05, 0.10], [-0.85, 0.85, -0.05, 0.05, -0.10]]) { const b = at.length / 7; for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) at.push(i, z, h + y, 0, 0, x, 2); ix.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    // wires: strips from pole to pole
    const M = 14; for (let i = 0; i < N; i++) for (const h of [6.15]) for (const x of [-0.72, -0.26, 0.26, 0.72]) { const b = at.length / 7; for (let j = 0; j <= M; j++) for (const e of [-1, 1]) at.push(i, j / M, h + 0.17, e, 0, x, 3); for (let j = 0; j < M; j++) { const a = b + j * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    const a1 = [], a2 = []; for (let i = 0; i < at.length; i += 7) { a1.push(at[i], at[i + 1], at[i + 2], at[i + 3]); a2.push(at[i + 4], at[i + 5], at[i + 6]); }
    const g = geo([["position", a2, 3], ["aWire", a1, 4]], ix), poleF = T.wgslFn(`fn pole(q: vec3f, w: vec4f, run: f32, end: f32, bare: vec4f) -> vec3f {
      let first = ceil((run + 2.5) / ${SPAN}.0); let S = (first + w.x + end) * ${SPAN}.0; var s = S - run; let c = q.x * 6.2832; let sink = 6.0 * smoothstep(9.0, 3.0, s); let S0 = (first + w.x) * ${SPAN}.0; let S1 = S0 + select(0.0, ${SPAN}.0, q.z > 2.5); if ((S1 > bare.x && S0 < bare.y) || (S1 > bare.z && S0 < bare.w)) { return vec3f(${FAR - 1}.0, ${ARM}, -30.0); }
      if (q.z > 2.5) { if (s > ${FAR - 2}.0 || S - run - end * ${SPAN}.0 > ${FAR - 2 - 24}.0) { return vec3f(${FAR - 1}.0, ${ARM}, -30.0); } return vec3f(s, ${ARM} + q.y, w.z - sink + w.w * (0.004 + 0.00018 * (s + 18.0))); }
      s = select(s, 400.0, s > ${FAR - 2}.0); if (q.z > 1.5) { return vec3f(s + w.y, ${ARM} + q.y, w.z - sink); } return vec3f(s + w.w * cos(c), ${ARM} + q.y + w.w * sin(c), w.z - sink); }`, [lib]), pole = poleF({ q: Q, w: wires, run, end: T.float(0), bare }), pole1 = poleF({ q: Q, w: wires, run, end: T.float(1), bare }),
      P = T.wgslFn("fn hang(a: vec3f, b: vec3f, q: vec3f, w: vec4f) -> vec3f { if (q.z < 2.5) { return a; } return mix(a, b, w.y) - vec3f(0.0, 0.5 * 4.0 * w.y * (1.0 - w.y), 0.0); }")({ a: spaceOf({ w: wayAt(pole.x), t: pole }), b: spaceOf({ w: wayAt(pole1.x), t: pole1 }), q: Q, w: wires });
    mesh(g, P, T.wgslFn(`fn wood(q: vec3f, tr: vec3f, run: f32, away: f32, high: f32, sleep: f32, dusk: f32, dawn: f32) -> vec4f {
      let r = sin(q.x * 6.2832); var alb = lin(vec3f(0.36, 0.31, 0.24)) * (0.7 + 0.5 * ns(vec2f(q.x * 9.0, tr.z * 1.5))); if (q.z > 0.5 && q.z < 1.5) { alb = lin(vec3f(0.80, 0.86, 0.80)); } if (q.z > 2.5) { return vec4f(mix(vec3f(0.012, 0.024, 0.024), vec3f(0.10, 0.055, 0.025), dusk) + vec3f(0.03, 0.036, 0.034) * dawn, 1.0); }
      let light = vec3f(0.20, 0.24, 0.22) * dawn + vec3f(0.10, 0.17, 0.17) * (0.8 + 0.5 * cos(q.x * 6.2832 + 2.2)) + vec3f(1.0, 0.52, 0.18) * dusk * 0.35 + vec3f(1.0, 0.62, 0.26) * 0.5 * exp(-max(tr.z - 0.5, 0.0) * 0.55) * max(r, 0.0);
      return vec4f(knee(alb * light), 1.0); }`, [lib])({ q: vary(Q), tr: vary(pole), run, away, high, sleep, dusk, dawn })); }

  // ---- the platform's one lamp, and the one who stands under it
  const stay = attr("aStay"), here = T.uniform(new V4());                        // where (S), how much is there
  { const at = [], c = [], ix = [], ring = (h, r, ds, da, k, up = 0) => { for (let i = 0; i <= 8; i++) { at.push(i / 8, ds, h); c.push(r, da, k, up); } }, tube = (list) => { const b = at.length / 3; list(); const n = (at.length / 3 - b) / 9; for (let j = 0; j + 1 < n; j++) for (let i = 0; i < 8; i++) { const a = b + j * 9 + i; ix.push(a, a + 1, a + 9, a + 1, a + 10, a + 9); } };
    tube(() => { ring(0.3, 0.12, 0.9, 8.55, 0); ring(0.9, 0.10, 0.9, 8.55, 0); ring(0.92, 0.06, 0.9, 8.55, 0); ring(4.7, 0.045, 0.9, 8.55, 0); }); tube(() => { ring(4.62, 0.05, 0.9, 8.57, 0, 1); ring(4.82, 0.05, 0.9, 8.40, 0, 1); ring(4.88, 0.045, 0.9, 8.05, 0, 1); ring(4.80, 0.045, 0.9, 7.70, 0, 1); ring(4.62, 0.045, 0.9, 7.55, 0, 1); }); tube(() => { ring(4.66, 0.06, 0.9, 7.55, 1); ring(4.52, 0.16, 0.9, 7.55, 1); ring(4.44, 0.26, 0.9, 7.55, 1); ring(4.30, 0.52, 0.9, 7.55, 1); }); tube(() => { ring(4.36, 0.17, 0.9, 7.55, 2); ring(4.26, 0.20, 0.9, 7.55, 2); ring(4.14, 0.13, 0.9, 7.55, 2); ring(4.10, 0.01, 0.9, 7.55, 2); });
    { const b = at.length / 3; for (const [x, y] of [[-0.6, 0], [0.6, 0], [-0.6, 2.16], [0.6, 2.16]]) { at.push(0, 0, y * 1.06); c.push(x * 1.06, 6.9, 3, 0); } ix.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    const pos = T.wgslFn("fn stayAt(q: vec3f, c: vec4f, here: vec4f, run: f32) -> vec3f { let an = q.x * 6.2832; let s = here.x - run; if (c.z > 2.5) { return vec3f(s, c.y, 0.42); } if (c.w > 0.5) { return vec3f(s + q.y + c.x * cos(an), c.y, q.z + c.x * sin(an)); } return vec3f(s + q.y + c.x * cos(an), c.y + c.x * sin(an), q.z); }")({ q: Q, c: stay, here, run }), w = wayAt(pos.x);
    const P = T.wgslFn("fn stood(p: vec3f, q: vec3f, c: vec4f) -> vec3f { if (c.z < 2.5) { return p; } return p + vec3f(c.x, q.z - 0.03, 0.0); }")({ p: spaceOf({ w, t: pos }), q: Q, c: stay });
    mesh(geo([["position", at, 3], ["aStay", c, 4]], ix), P, T.wgslFn(`fn staying(q: vec3f, c: vec4f, tr: vec3f, here: vec4f, dawn: f32, pair: texture_2d<f32>, smp: sampler) -> vec4f { let on = here.y * smoothstep(6.2, 7.4, tr.x) * step(tr.x, 170.0); if (on < 0.01) { discard; }
      if (c.z > 2.5) { let p = textureSampleLevel(pair, smp, vec2f((2.0 + clamp(c.x / 1.272 + 0.5, 0.004, 0.996)) / 3.0, (q.z * 235.8) / 540.0), clamp(log2(fwidth(q.z) * 250.0), 0.0, 5.0)); return vec4f(p.rgb * (0.45 + 0.95 * smoothstep(0.2, 1.7, q.z)), p.a * on); }
      let r = sin(q.x * 6.2832); if (c.z > 1.5) { return vec4f(1.0, 0.90, 0.62, on); } if (c.z > 0.5) { return vec4f(mix(lin(vec3f(0.10, 0.27, 0.20)), lin(vec3f(0.40, 0.55, 0.46)), smoothstep(0.1, -0.9, r)) * 0.8, on); }
      return vec4f(lin(vec3f(0.42, 0.44, 0.38)) * (0.16 + 0.35 * max(-r, 0.0) + 0.5 * smoothstep(3.6, 0.6, q.z) * max(r, 0.0) * 0.5), on); }`, [lib])({ q: vary(Q), c: vary(stay), tr: vary(pos), here, dawn, pair: tx(pair), smp: sm(pair) }), { clear: true, order: 3 }).material.depthWrite = true; }

  // ---- sparks from the wheels
  const fire = num(0);
  { const n = 150, at = [], c = [], ix = []; for (let i = 0; i < n; i++) { const o = i * 4; for (const [x, y] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) { at.push(x, y, i); c.push(hash(i * 3.1 + 1), hash(i * 5.7 + 2), hash(i * 7.3 + 3), hash(i * 11.9 + 4)); } ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    const h = attr("aSpark"), pos = T.wgslFn(`fn spark(q: vec3f, c: vec4f, clock: f32, away: f32) -> vec3f { let T1 = 0.42 + 0.34 * c.x; let k = clock / T1 + c.y; let life = fract(k) * T1; let seed = h22(vec2f(q.z, floor(k) % 97.0)); let axle = floor(seed.x * 12.0); let car = floor(axle / 4.0); let ax = axle - car * 4.0; let u = select(select(1.38, 3.62, ax > 0.5), select(10.38, 12.62, ax > 2.5), ax > 1.5);
      let v = vec3f(-6.0 - 7.0 * c.z, 0.6 + 3.4 * seed.y * seed.y, 0.7 + 2.7 * c.w); let t = life - q.y * 0.060; var p = vec3f(${CAR.first} + away + car * ${CAR.pitch.toFixed(1)} + u, 0.80, 0.20) + v * t; p.z = p.z - 4.9 * t * t; if (p.z < 0.16) { p.z = 0.16 + abs(p.z - 0.16) * 0.35; } p.z = p.z + q.x * 0.023 * (1.0 - 0.6 * life / T1) * smoothstep(-1.6, -0.6, p.x); return p; }`, [lib])({ q: Q, c: h, clock, away }), w = wayAt(pos.x);
    mesh(geo([["position", at, 3], ["aSpark", c, 4]], ix), spaceOf({ w, t: pos }), T.wgslFn(`fn glint(q: vec3f, c: vec4f, clock: f32, fire: f32) -> vec4f { let T1 = 0.42 + 0.34 * c.x; let k = clock / T1 + c.y; let life = fract(k); let seed = h21(vec2f(q.z, floor(k) % 89.0)); let on = step(seed, fire) * smoothstep(0.0, 0.08, life) * smoothstep(1.0, 0.75, life); if (on < 0.02) { discard; } return vec4f(mix(vec3f(1.0, 0.95, 0.74), vec3f(1.0, 0.40, 0.06), smoothstep(0.25, 0.95, life)), on * (1.0 - 0.75 * q.y)); }`, [lib])({ q: vary(Q), c: vary(h), clock, fire }), { clear: true, order: 5 }); }

  // ---- the lamp of the engine: a cone of light, sharp at its edges, with a little dust in it
  { const at = [], k = [], n = CAR.n, add = (u, v, a, x, y, kind) => { at.push(u, v, a); k.push(kind, n, x, y); };
    for (let i = 0; i <= 12; i++) { const f = i / 12, u = 13.7 + 36 * f, w = 0.16 + 2.3 * f; add(u, 4.0 - 2.4 * f + w, 0, f, 1, 0); add(u, 4.0 - 2.4 * f - w, 0, f, -1, 0); } const ix = []; for (let i = 0; i < 12; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    mesh(geo([["position", at, 3], ["aKind", k, 4]], ix), carP, T.wgslFn(`fn beam(k: vec4f, clock: f32, run: f32, away: f32, refr: f32) -> vec4f {
      let f = k.z; let y = abs(k.w); let edge = smoothstep(1.0, 0.90, y); let speck = smoothstep(0.80, 0.97, ns(vec2f(f * 60.0 - run * 0.9, k.w * (4.0 + 26.0 * f)))); let band = 0.75 + 0.25 * ns(vec2f(f * 5.0 - run * 0.10, k.w * 3.0));
      return vec4f(vec3f(1.0, 0.86, 0.56), edge * (0.36 * band + 0.42 * speck) * (1.0 + 0.6 * refr) * pow(1.0 - f, 2.0) * smoothstep(1.0, 0.55, f) * smoothstep(0.0, 0.03, f) * step(${HEAD.toFixed(1)} + away, ${FAR}.0)); }`, [lib])({ k: vary(kindA), clock, run, away, refr }), { clear: true, order: 5 }); }

  // ---- the signal beside the line: play and pause
  const LAMP = { r: 27, post: 300 }, POST = [9.6, -6.5];
  const signal = kit.shade(scene, `
    fn paint(p0: vec2f, uv: vec2f) -> vec4f {
      let p = p0 - vec2f(0.0, ${(LAMP.post / 2 - 6).toFixed(2)}); let foot = u.foot;
      // a cast concrete post with an iron ladder
      let w = 2.6 + 1.3 * smoothstep(0.0, foot, p.y); let r = clamp(p.x / w, -1.0, 1.0); let stuff = noise(p * vec2f(1.7, 0.9)) * 0.6 + noise(p * 3.1) * 0.4;
      var post = mix(vec3f(0.66, 0.65, 0.58), vec3f(0.17, 0.20, 0.19), smoothstep(-0.8, 0.8, r)) * (0.80 + 0.32 * stuff); post = mix(post, vec3f(0.40, 0.31, 0.20), 0.6 * smoothstep(foot + 26.0, foot, p.y));
      let lx = p.x - 8.0; let rung = max(abs(fract((p.y - foot) / 8.0) - 0.5) * 8.0 - 0.55, max(p.x - 9.0, 1.0 - p.x)); let ladder = max(min(abs(lx) - 0.7, rung), max(p.y - 4.0, foot + 6.0 - p.y));
      var o = vec4f(mix(vec3f(0.30, 0.33, 0.31), vec3f(0.12, 0.14, 0.13), smoothstep(-0.6, 0.6, lx)), inside(ladder) * 0.96);
      o = over(o, vec4f(post, inside(max(abs(p.x) - w, max(p.y - 6.0, foot - p.y + 1.2 * noise(vec2f(p.x * 0.9, 1.0)))))));
      let hotOf = mix(vec3f(0.33, 0.95, 0.62), vec3f(1.0, 0.30, 0.16), u.stop);
      // the round board, stove enamel, chipped at its rim
      let len = length(p); let chipd = 0.8 * smoothstep(0.70, 0.85, noise(normalize(p + 0.001) * 5.0 + 3.0)); let d = len - ${LAMP.r}.0 + chipd * 0.4; let up = dot(p / max(len, 0.001), vec2f(-0.60, 0.80));
      var c = mix(vec3f(0.030, 0.046, 0.043), vec3f(0.105, 0.150, 0.140), smoothstep(-24.0, 26.0, p.y - p.x * 0.7)) * (0.92 + 0.16 * noise(p * 0.8));
      c = c + vec3f(0.20, 0.26, 0.24) * smoothstep(1.2, 0.0, abs(d + 1.0)) * smoothstep(-0.1, 0.9, up); c = mix(c, vec3f(0.33, 0.21, 0.13), smoothstep(-2.0, -0.6, d) * smoothstep(0.3, 0.8, chipd) * 0.8); c = mix(c, vec3f(0.86, 0.84, 0.76) * (0.62 + 0.36 * up), inside(abs(d + 2.6) - 0.75 - 0.35 * u.over) * (1.0 - 0.6 * chipd) ); c = mix(c, mix(hotOf, vec3f(1.0), 0.45), inside(abs(d + 2.6) - 1.0) * u.over * 0.85);
      let bolt = length(abs(p) - vec2f(15.9, 15.9)) - 1.2; c = mix(c, vec3f(0.42, 0.45, 0.42) * (0.75 + 0.5 * up), inside(bolt));
      // the lens: cut glass in rings, the lamp behind it a little above the middle
      let q = p + vec2f(0.0, 0.8); let l = length(q); let ringw = l / 2.35; let cutg = fract(ringw); let deep = mix(vec3f(0.004, 0.23, 0.135), vec3f(0.33, 0.018, 0.012), u.stop); let hot = mix(vec3f(0.33, 0.95, 0.62), vec3f(1.0, 0.30, 0.16), u.stop); let white = mix(vec3f(0.86, 1.0, 0.92), vec3f(1.0, 0.88, 0.78), u.stop);
      var g = mix(hot, deep, smoothstep(1.0, 19.0, length(q - vec2f(0.0, 3.0)))) * (0.74 + 0.42 * cutg); g = g + hot * 0.35 * smoothstep(0.80, 0.98, cutg) * smoothstep(-0.3, -0.9, up); g = g * (0.95 + 0.55 * u.over);
      c = mix(c, mix(vec3f(0.20, 0.23, 0.22), vec3f(0.55, 0.58, 0.54), smoothstep(-0.6, 0.9, up)), inside(l - 20.4)); c = mix(c, vec3f(0.006, 0.012, 0.011), inside(l - 19.0)); c = mix(c, g, inside(l - 18.2));
      let bar = min(sdBox(q - vec2f(-4.7, 0.0), vec2f(2.5, 8.0), 0.5), sdBox(q - vec2f(4.7, 0.0), vec2f(2.5, 8.0), 0.5)); let t = q - vec2f(1.6, 0.0); let tri = max(-t.x - 6.6, abs(t.y) * 0.866 + t.x * 0.5 - 5.2); let sign1 = mix(bar, tri, u.stop);
      c = mix(c, deep * 0.35, inside(sign1 - 1.1) * 0.8); c = mix(c, white * (0.93 + 0.09 * cutg), inside(sign1));
      // the hood over it throws its shade on the glass
      let ho = length(q - vec2f(0.0, 1.0)) - 22.0; let hi = length(q - vec2f(0.0, -4.4)) - 20.4; let hood = max(max(ho, -hi), 3.0 - q.y);
      c = mix(c, c * 0.30, inside(max(-(length(q - vec2f(0.0, -7.0)) - 20.4), l - 18.2)) * 0.70); c = mix(c, mix(vec3f(0.020, 0.030, 0.028), vec3f(0.17, 0.225, 0.21), smoothstep(-2.0, 0.6, ho)) , inside(hood)); c = mix(c, hot * 0.42, inside(max(abs(hi) - 0.7, 4.0 - q.y)) * 0.9);
      return over(o, vec4f(c, inside(d)));
    }`, { w: 90, h: LAMP.post + 80, depth: true, uniforms: { stop: 0, over: 0, foot: -200 } });

  // ---- the lamps that shine at us: the engine's, and the two red ones at the last carriage
  const redOn = num(1);
  { const at = [], k = [], c = [], ix = []; for (const [car, u, h, a, kind] of [[CAR.n, 13.62, 4.0, 0, 1], [0, -0.14, 2.42, 1.36, 2], [0, -0.14, 2.42, -1.36, 2]]) { const o = at.length / 3; for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { at.push(u, h, a); k.push(kind, car, 0, 0); c.push(x, y); } ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    const corner = attr("aCorner", "vec2"), mid = carF({ A: wA, B: wB, p: Q, K: rock, eye, what: T.float(0) });
    const m = mesh(geo([["position", at, 3], ["aKind", k, 4], ["aCorner", c, 2]], ix), T.wgslFn(`fn lampAt(m: vec3f, c: vec2f, k: vec4f, eye: vec3f) -> vec3f { let d = length(m - eye); let r = select(max(0.27, 3.4 * d / ${EYE.f}.0), 21.0 * d / ${EYE.f}.0, k.x < 1.5); return m + (vec3f(1.0, 0.0, 0.0) * c.x + vec3f(0.0, ${cp.toFixed(5)}, ${(-sp).toFixed(5)}) * c.y) * r + (eye - m) / d * 0.5; }`)({ m: mid, c: corner, k: kindA, eye }),
      T.wgslFn(`fn shine(c: vec2f, k: vec4f, away: f32, red: f32) -> vec4f { let l = length(c);
        if (k.x < 1.5) { let p = c * 21.0; let ray = exp(-abs(p.y) * 1.5) * exp(-abs(p.x) * 0.16) + exp(-abs(p.x) * 1.7) * exp(-abs(p.y) * 0.26); let d = length(p); return vec4f(mix(vec3f(1.0, 0.62, 0.15), vec3f(1.0, 0.93, 0.70), smoothstep(4.0, 1.0, d)), clamp(smoothstep(3.6, 2.6, d) + 0.75 * ray * smoothstep(20.0, 12.0, d), 0.0, 1.0) * step(${HEAD.toFixed(1)} + away, ${FAR}.0)); }
        let glass = smoothstep(0.44, 0.36, l); let c2 = mix(vec3f(1.0, 0.30, 0.12), vec3f(0.80, 0.010, 0.005), smoothstep(0.02, 0.20, l)); let ray = (exp(-abs(c.y) * 20.0) * exp(-abs(c.x) * 3.4) + exp(-abs(c.x) * 20.0) * exp(-abs(c.y) * 4.4)) * smoothstep(1.0, 0.6, l); return vec4f(mix(vec3f(0.95, 0.02, 0.01), c2, glass), clamp(glass + 0.7 * ray, 0.0, 1.0) * red); }`)({ c: vary(corner), k: vary(kindA), away, red: redOn }), { clear: true, order: 6 }); }

  // ---- the way of the song along the nearest rail, evenly on the stage
  const WS = 156, wayS = new Float32Array(WS), wayX = new Float32Array(WS), wayY = new Float32Array(WS), wayL = new Float32Array(WS);
  const measure = () => { for (let i = 0; i < WS; i++) { const s = 2.2 + i * 0.25, q = spot(s, NEAR, 0.17); wayS[i] = s; wayX[i] = q[0]; wayY[i] = q[1]; wayL[i] = i ? wayL[i - 1] + Math.hypot(q[0] - wayX[i - 1], q[1] - wayY[i - 1]) : 0; } };
  const WAY = (v, out) => { const L = clip(v) * wayL[WS - 1]; let a = 0, b = WS - 1; while (b - a > 1) { const c = (a + b) >> 1; if (wayL[c] < L) a = c; else b = c; } const f = (L - wayL[a]) / Math.max(1e-6, wayL[b] - wayL[a]); if (out) { out[0] = wayX[a] + (wayX[b] - wayX[a]) * f; out[1] = wayY[a] + (wayY[b] - wayY[a]) * f; } return wayS[a] + (wayS[b] - wayS[a]) * f; };
  const press = { x: 380, y: 160, r: 30 }, path = Array.from({ length: 40 }, () => [0, 0]);
  kit.controls({ play: press, seek: { path, reach: 12 } });
  kit.post({ shadow: 0.42 });


  const LEAD = 0.42, HOLD = 1.5;
  const place = (o, l, t, into) => { const next = rows[l.i + 1], last = rows[l.i - 1], out = Math.min(l.end + HOLD, next ? next.start - 0.34 : Infinity), early = last && last.end + HOLD + 0.13 > l.start - LEAD ? 0.21 : LEAD, show = clamp((t - l.start + early) / 0.16) * (1 - clamp((t - out) / 0.13)); let to = 0; for (const [x0, x1, a, b] of o.marks) if (t >= a) to = kit.lerp(x0, x1, clamp((t - a) / Math.max(0.03, b - a))); into.set(to, 0, 0, show); };
  // ---- what happens when
  const ALL = ["climb", "wide", "far", "near", "back", "steep", "turn", "plain", "leave"], REAL = Math.abs(end - 278) < 4 && lines.length === 50;
  const KEYS = REAL ? [0, 34, 68, 100, 132, 161, 188, 219, 252].map((t, i) => [t, POSES[ALL[i]]]) : (() => { const n = Math.max(3, Math.min(9, Math.round(end / 26))); return Array.from({ length: n }, (_, i) => [i / (n - 1) * end * 0.92, POSES[ALL[Math.round(i * 8 / (n - 1))]]]); })();
  // the refrains, the long gap after the first of them (a platform goes by), the first grey, the moment we stay behind
  const acts = (() => {
    if (REAL) return { refrains: [[94.3, 118.6], [176.1, 200.3], [205.0, 237.4]], gap: 118.6, dawn: [205, 262], open: 207, leave: 247 };
    const refrains = song.sections.filter((x) => x.kind === "chorus").map((x) => [Math.max(x.start, x.end - 27), x.end]); if (!refrains.length && end > 30) refrains.push([end * 0.56, end * 0.70]);
    let gap = -1; for (let i = 0; i + 1 < lines.length; i++) if (gap < 0 && lines[i + 1].start - lines[i].end > 26 && lines[i].end > end * 0.25 && lines[i].end < end * 0.8) gap = lines[i].end + 0.8;
    const stop = lines.length ? lines.at(-1).end : 0, leave = Math.max(Math.min(stop + 1, end - 4), end - Math.min(31, end * 0.2)); return { refrains, gap, dawn: [end * 0.74, end * 0.95], open: end * 0.72, leave };
  })();
  /** the way covered since a, when the speed rises from 0 to 1 within w seconds */
  const gone = (t, a, w) => { const x = clamp((t - a) / w); return w * (x * x * x - x * x * x * x / 2) + Math.max(0, t - a - w); };
  const HOLD_AT = acts.gap > 0 ? acts.gap + 6 : 1e9, STILL = 5.2, SPEED = bpm / 60 * 4;       // a rail joint on every beat
  /** how far the tail has run ahead of us while we linger at the platform, and at the end */
  const ahead = (t) => SPEED * (gone(t, HOLD_AT, 3) - gone(t, HOLD_AT + STILL, 3) - (gone(t, HOLD_AT + STILL + 2.6, 2.6) - gone(t, HOLD_AT + STILL + 10.6, 2.6)) * STILL / 8);
  const ways = (t) => 40 + SPEED * (t - gone(t, acts.leave, 6)) - ahead(t);
  const STAY = ways(HOLD_AT + STILL + 1) + 13.2, OPEN = ways(acts.open) + 150, MEADOW = ways(rows.length ? rows.at(-1).end + 1 : acts.leave - 9) + 36, window2 = (t, a, b, w = 1.2) => smooth(clamp((t - a) / w)) * (1 - smooth(clamp((t - b) / w)));
  const refrain = (t) => { let r = 0; for (const [a, b] of acts.refrains) r = Math.max(r, window2(t, a - 0.4, b)); return r; };
  /** how the S lies at time t: between which two poses, and how far */
  const mixL = new V4(), mixR = new V4(), lying = (t) => {
    let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1][0] <= t) i++; const [t0, a] = KEYS[i], [t1, b] = KEYS[i + 1], w = smooth(clamp((t - t0) / (t1 - t0)));
    lay(nodes, a, b, w); const e = hills.elements; for (let j = 0; j < 3; j++) { e[j] = a.L[j] + (b.L[j] - a.L[j]) * w; e[4 + j] = a.R[j] + (b.R[j] - a.R[j]) * w; }
  };
  bare.value.set(acts.gap > 0 ? ways(HOLD_AT) + 1 : -1e6, acts.gap > 0 ? ways(HOLD_AT + STILL + 13.5) + 12 : -1e6, ways(end) - 4, ways(end) + 13);
  let over = 0, seek = 0, rest = 0;
  return {
    frame(m) {
      const t = m.t; run.value = ways(t); clock.value = t; play.value = m.play;
      lying(t); const rf = refrain(t), later = acts.refrains.findIndex(([a, b]) => t < b + 3), shut = later < 0 || (later === acts.refrains.length - 1 && later > 1);
      door.value.set(shut ? 0 : window2(t, acts.refrains[later][0] - 0.9, acts.refrains[later][1] - 0.6, 0.7), later > 0 ? 1 : 0, 1, 0); hills.elements[8] = OPEN; hills.elements[10] = MEADOW; hills.elements[11] = acts.gap > 0 ? smooth(clamp((run.value + 2 - STAY + 17.5) / 2, 0, 1)) * (1 - smooth(clamp((run.value + 2 - STAY - 18.5) / 2, 0, 1))) : 0; hills.elements[12] = acts.gap > 0 ? STAY - 17 : -1e5; hills.elements[13] = acts.gap > 0 ? STAY + 19 : -1e5 + 1; hills.elements[14] = acts.gap > 0 ? STAY : 0; here.value.set(STAY, acts.gap > 0 ? 1 : 0, 0, 0); hills.elements[9] = clamp(0.80 + (nodes[4].z - 0.80) * 1.1, 0.62, 1); slant.value = upright(); measure(); for (let i = 0; i < 40; i++) WAY(i / 39, path[i]);
      { const f = spot(...POST, -1.8), p = spot(...POST, 7.7), y = Math.min(208, p[1]), k = f[2] / EYE.f, up = (y - LAMP.post / 2 + 6 - EYE.y) * k, fw = f[2], sx = (p[0] - EYE.x) * k; press.x = p[0]; press.y = y; signal.position.set(sx, EYE.H + up * cp - fw * sp, -(fw * cp + up * sp)); signal.scale.setScalar(k); signal.rotation.x = -EYE.pitch; signal.set({ foot: f[1] - y }); }
      dusk.value = 1 - smooth(clamp((t - 10) / (end * 0.22))); high.value = 4.42; dawn.value = smooth(clamp((t - acts.dawn[0]) / (acts.dawn[1] - acts.dawn[0]))); refr.value = rf;
      const left = end - t, pl = clamp((t - acts.leave) / Math.max(1, end - 0.35 - acts.leave)); away.value = ahead(t) + (FAR - 0.7) * gone(pl, 0, 0.22) / 0.89; redOn.value = smooth(clamp((left - 0.08) / 0.55));
      wind.value = clamp(0.75 * rf + smooth(clamp((t - acts.open - 8) / 14)) * 0.9); sleep.value = Math.max(acts.gap > 0 ? 0.42 * window2(t, acts.gap + 20, acts.refrains[1]?.[0] ?? acts.gap + 50, 6) : 0, 0.45 * dawn.value);
      const beat = t * bpm / 60; fire.value = rf * (0.16 + 0.80 * Math.exp(-3.2 * (beat % 1)) * (kit.hash(Math.floor(beat / 2)) > 0.35 ? 1 : 0.3)) * (1 - dawn.value * 0.6);
      if (m.playing) rest = m.now; const since = m.now - rest, nod = m.playing ? 0 : 0.0030 * Math.exp(-2.2 * since) * Math.sin(9 * since); fire.value *= m.playing ? 1 : Math.exp(-7 * since);
      rocks.forEach((k, c) => { const x = beat - c * 0.36, f = x - Math.floor(x), bend = nodes[Math.min(NODES - 1, Math.round((c * CAR.pitch + CAR.first + away.value + BACK) / STEP))], bend2 = nodes[Math.min(NODES - 1, Math.round((c * CAR.pitch + CAR.first + away.value + BACK + CAR.len) / STEP))]; k.set(0.016 * Math.exp(-5 * f) * Math.sin(16 * f), 0.007 * Math.sin(t * 1.9 - c * 0.8) + 0.005 * Math.sin(t * 3.1 - c * 1.7) + clip((bend.z * bend2.w - bend.w * bend2.z) * 0.055, -0.05, 0.05), 0.0007 * Math.sin(t * 2.3 - c) + nod, 0); });
      let i = -1; for (const l of rows) { if (l.start - LEAD > t) break; i = l.i; }
      for (const k of [i, i - 1]) if (k >= 0 && sheets[k % 2].line !== rows[k]) { sheets[k % 2].line = rows[k]; sheets[k % 2].map.redraw(); }
      sheets.forEach((o, k) => { const into = k ? wordsB.value : wordsA.value; if (o.line && (o.line.i === i || o.line.i === i - 1)) place(o, o.line, t, into); else into.set(0, 0, 0, 0); });
      upTo.value = WAY(m.p); over = kit.follow(over, m.hover === "play" ? 1 : 0, 0.08, m.dt); seek = kit.follow(seek, m.hover === "seek" ? 1 : 0, 0.08, m.dt); hover.value = seek; signal.set({ stop: m.playing ? 0 : 1, over }); stopped.value = m.playing ? 0 : 1;
    },
  };
}
