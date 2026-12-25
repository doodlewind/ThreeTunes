export const about = {
  name: "Rows of a Summer Page",
  note: "A pencil writes a summer field on torn paper; its rows are the ruled lines of the page, and the rain that brings the colour runs over the edge.",
  palette: ["#f6f0e2", "#33343a", "#6f9a4a", "#3f8f8a"],
};

const { sin, cos, PI, floor, max, min, hypot, atan2, abs, sqrt, ceil } = Math;

// ---- where we stand: metres on the ground, x across the rows, s along them
const EYE = { f: 520, h: 4.2, x: 90, y: 175, yaw: 4 * PI / 180 }, cn = cos(EYE.yaw), sn = sin(EYE.yaw);
const list = (n, make) => Array.from({ length: n }, (_, i) => make(i));
const times = (n, act) => { for (let i = 0; i < n; i++) act(i); };
const PERIOD = 9; // the field repeats its grid (not its plants) after so many metres
const step01 = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const sway = (s) => -1.2 - 4.4 * step01(7.5, 15, s) + 11.2 * step01(15.5, 32, s);
const seen = (x, s, h = 0) => { const X = x * cn + s * sn, Z = s * cn - x * sn; return [EYE.x + EYE.f * X / Z, EYE.y + EYE.f * (h - EYE.h) / Z, Z]; };
/** a smooth way from b to c */
const spline = (a, b, c, d, f) => [0, 1].map((k) => .5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f ** 3));
const ground = (px, py) => { const Z = EYE.f * EYE.h / max(1, EYE.y - py), X = (px - EYE.x) * Z / EYE.f; return [X * cn - Z * sn, X * sn + Z * cn]; };
const SPACE = `
  const F = ${EYE.f}.0; const EYE = ${EYE.h}; const CX = ${EYE.x}.0; const HY = ${EYE.y}.0; const CN = ${cn}; const SN = ${sn};
  fn sway(s: f32) -> f32 { return -1.2 - 4.4 * smoothstep(7.5, 15.0, s) + 11.2 * smoothstep(15.5, 32.0, s); }
  fn toStage(x: f32, s: f32, h: f32) -> vec3f { let X = x * CN + s * SN; let Z = max(s * CN - x * SN, .5); return vec3f(CX + F * X / Z, HY + F * (h - EYE) / Z, Z); }
  fn toGround(p: vec2f) -> vec3f { let Z = F * EYE / max(HY - p.y, 1.0); let X = (p.x - CX) * Z / F; return vec3f(X * CN - Z * SN, X * SN + Z * CN, Z); }`;
/** How graphite takes on paper: only the hills of the grain get any while the hand is light. */
const CRAFT = `
  fn ramp(a: f32, b: f32, x: f32) -> f32 { return smoothstep(a, b, x); }
  const LEAD = vec3f(.175, .178, .198);
  fn lead(press: f32, hill: f32) -> f32 { return ramp(-.3, .3, press * 1.16 - (1.0 - hill)) * (.2 + .56 * press) * ramp(.0, .12, press) + .2 * press * press; }
  fn wash(c: vec3f, pigment: vec3f, amount: f32) -> vec3f { return c * pow(pigment, vec3f(max(amount, .0))); }
  fn dice(p: vec2f) -> f32 { var q = fract(vec3f(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  fn blur1(p: vec2f) -> f32 { let i = floor(p); let f = fract(p); let w = f * f * (3.0 - 2.0 * f); return mix(mix(dice(i), dice(i + vec2f(1.0, .0)), w.x), mix(dice(i + vec2f(.0, 1.0)), dice(i + vec2f(1.0, 1.0)), w.x), w.y); }
  /** Water-colour lies in pools: they spread as there is more of it, dry with a dark rim, and leave some paper white. */
  fn pool(g: vec2f, much: f32) -> f32 {
    let n = blur1(g * vec2f(.3, .15)) * .58 + blur1(g * vec2f(.95, .5) + 7.0) * .3 + blur1(g * vec2f(3.1, 1.9) + 3.0) * .12;
    let d = n - mix(.86, .2, much); return ramp(.0, .035, d) * (.62 + .42 * ramp(.0, .4, d) + .42 * exp(-d * d / .0011));
  }`;

// ---- the torn outline of the sheet, on the stage, against the clock from the near left corner
const RIM = [[-438, -148], [-392, -170], [-300, -180], [-180, -183], [-60, -190], [70, -194], [200, -203], [320, -206], [406, -210], [434, -197], [434, -150], [428, -96], [424, -40], [406, 10], [386, 62], [390, 104], [366, 138], [330, 158], [296, 190], [262, 203], [228, 214], [190, 206], [150, 196], [104, 193], [60, 186], [14, 190], [-34, 178], [-76, 160], [-112, 132], [-170, 112], [-214, 76], [-262, 52], [-304, 22], [-338, -18], [-384, -42], [-404, -84], [-436, -112]];
const MAP = { w: 480, h: 270 };

// (the body is not indented: a theme may not be longer than 120,000 characters)
export default function ({ THREE, TSL: T, kit }) {
const song = kit.song, lines = song.lines, end = max(1, song.duration), hash = kit.hash, clamp = kit.clamp, smooth = kit.ease.smooth, lerp = kit.lerp;
let seed = 11; const chance = (a = 1, b) => { seed = (seed * 16807 + 11) % 2147483647; const r = seed / 2147483647; return b === undefined ? r * a : a + r * (b - a); };
const wobble = (x, k) => { const i = floor(x), f = x - i, w = f * f * (3 - 2 * f); return lerp(hash(i * 1.7 + k * 31), hash((i + 1) * 1.7 + k * 31), w) * 2 - 1; };

// ---- the sheet: a map of how far every place is from the tear
const rim = (() => {
  const out = [], n = RIM.length; let arc = 0;
  times(n, (i) => {
    const [a, b, c, d] = [-1, 0, 1, 2].map((k) => RIM[(i + k + n) % n]), len = hypot(c[0] - b[0], c[1] - b[1]), m = ceil(len / 4);
    for (let j = 0; j < m; j++) {
      const f = j / m, q = spline(a, b, c, d, f);
      const at = arc + f * len, near = clamp((EYE.y - q[1]) / 370, .12, 1), l = len || 1, nx = (c[1] - b[1]) / l, ny = -(c[0] - b[0]) / l;
      const off = (3.4 * wobble(at / 34, 1) + 2.2 * wobble(at / 12, 2) + 1.3 * wobble(at / 5, 3)) * (.35 + .65 * near);
      out.push([q[0] + nx * off, q[1] + ny * off]);
    }
    arc += len;
  });
  return out;
})();
const map = (() => {
  const { w, h } = MAP, k = 960 / w, far = new Float32Array(w * h).fill(40), sX = (i) => (i + .5) * k - 480, sY = (j) => (j + .5) * k - 270;
  rim.forEach((a, i) => {
    const b = rim[(i + 1) % rim.length], dx = b[0] - a[0], dy = b[1] - a[1], ll = dx * dx + dy * dy || 1, R = 26;
    const i0 = max(0, floor((min(a[0], b[0]) - R + 480) / k)), i1 = min(w - 1, ceil((max(a[0], b[0]) + R + 480) / k)), j0 = max(0, floor((min(a[1], b[1]) - R + 270) / k)), j1 = min(h - 1, ceil((max(a[1], b[1]) + R + 270) / k));
    for (let j = j0; j <= j1; j++) for (let x = i0; x <= i1; x++) { const px = sX(x) - a[0], py = sY(j) - a[1], f = clamp((px * dx + py * dy) / ll), d = hypot(px - dx * f, py - dy * f); if (d < far[j * w + x]) far[j * w + x] = d; }
  });
  for (let j = 0; j < h; j++) {
    const y = sY(j), cuts = [];
    rim.forEach((a, i) => { const b = rim[(i + 1) % rim.length]; if ((a[1] > y) !== (b[1] > y)) cuts.push(a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); });
    cuts.sort((a, b) => a - b);
    for (let c = 0; c + 1 < cuts.length; c += 2) for (let x = max(0, ceil((cuts[c] + 480) / k - .5)); x < w && sX(x) < cuts[c + 1]; x++) far[j * w + x] *= -1;
  }
  const data = new Uint16Array(w * h * 4), half1 = THREE.DataUtils.toHalfFloat;
  for (let i = 0; i < w * h; i++) { data[i * 4] = half1(far[i]); data[i * 4 + 3] = half1(1); }
  const t = kit.keep(new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.HalfFloatType));
  t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
})();
const inside = (x, y) => { let n = 0; times(rim.length, (i) => { const a = rim[i], b = rim[(i + 1) % rim.length]; if ((a[1] > y) !== (b[1] > y) && a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0]) > x) n++; }); return n % 2 === 1; };
/** left and right end of the sheet at a height, for what grows on it */
const LEVELS = 26, spans = list(LEVELS, (i) => { const y = -200 + i * 14, xs = []; rim.forEach((a, j) => { const b = rim[(j + 1) % rim.length]; if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); }); return xs.length ? [min(...xs), max(...xs)] : [0, 0]; });
const spanAt = (y) => { const k = clamp((y + 200) / 14, 0, LEVELS - 1.001), i = floor(k); return [0, 1].map((n) => lerp(spans[i][n], spans[i + 1][n], k - i)); };

const EDGES = `fn edges(y: f32) -> vec2f { var a = array<vec2f, ${LEVELS}>(${spans.map((v) => `vec2f(${v[0].toFixed(1)}, ${v[1].toFixed(1)})`).join(", ")}); let k = clamp((y + 200.0) / 14.0, .0, ${LEVELS - 1.01}); let i = i32(k); return mix(a[i], a[i + 1], fract(k)); }
  fn dice2(p: vec2f) -> vec2f { var q = fract(vec3f(p.xyx) * vec3f(.1031, .103, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }`;

// ---- the grain of the paper: rough, pressed cold. r: height, g: its light from the upper left
const raw = (t) => { t.colorSpace = THREE.NoColorSpace; return t; };
const grain = raw(kit.canvas(512, 512, (g, w) => {
  const im = g.createImageData(w, w), v = new Float32Array(w * w), oct = [[60, .1], [128, .26], [256, .4], [512, .24]];
  for (const [n, a] of oct) {
    const grid = Float32Array.from({ length: n * n }, () => chance()), k = n / w;
    for (let y = 0; y < w; y++) { const fy = y * k, iy = floor(fy), ty = fy - iy, wy = ty * ty * (3 - 2 * ty), r0 = (iy % n) * n, r1 = ((iy + 1) % n) * n; for (let x = 0; x < w; x++) { const fx = x * k, ix = floor(fx), tx = fx - ix, wx = tx * tx * (3 - 2 * tx), c0 = ix % n, c1 = (ix + 1) % n; v[y * w + x] += a * ((grid[r0 + c0] * (1 - wx) + grid[r0 + c1] * wx) * (1 - wy) + (grid[r1 + c0] * (1 - wx) + grid[r1 + c1] * wx) * wy); } }
  }
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
    const o = y * w + x, a = v[o], b = v[((y + 1) % w) * w + (x + 1) % w];
    im.data[o * 4] = 255 * clamp(.5 + (a - .5) * 2.7); im.data[o * 4 + 1] = 255 * clamp(.5 + (a - b) * 1.5); im.data[o * 4 + 2] = 255 * a; im.data[o * 4 + 3] = 255;
  }
  g.putImageData(im, 0, 0);
}, 1));
grain.wrapS = grain.wrapT = THREE.RepeatWrapping;

// ---- the pencil's hand: strokes that swell and break. Red: graphite, green: leaf colour, blue: colour of the ripe ear
const curve = (a, c, b, n = 10) => list(n + 1, (i) => { const t = i / n, u = 1 - t; return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]; });
const swell = (t) => .35 + .65 * sin(PI * min(1, .12 + t * .95)), taper = (t) => (1 - t) ** .7 * min(1, .55 + t * 3), even = () => 1;
const ribbon = (g, pts, w, shape) => {
  const n = pts.length - 1, L = [], R = [];
  pts.forEach((p, i) => { const a = pts[max(0, i - 1)], b = pts[min(n, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]) || 1, h = w * shape(i / n) / 2, nx = -(b[1] - a[1]) / l * h, ny = (b[0] - a[0]) / l * h; L.push([p[0] + nx, p[1] + ny]); R.unshift([p[0] - nx, p[1] - ny]); });
  g.beginPath(); for (const p of [...L, ...R]) g.lineTo(p[0], p[1]); g.closePath(); g.fill();
  return [L, R.reverse()];
};
const ink = (press, leaf = 0, ear = 0) => `rgba(255,${Math.round(255 * leaf)},${Math.round(255 * ear)},${press.toFixed(3)})`, skin = (leaf, ear = 0) => `rgb(0,${Math.round(255 * leaf)},${Math.round(255 * ear)})`;
const stroke = (g, pts, w, press, leaf = 0, ear = 0, shape = swell) => { g.fillStyle = ink(press, leaf, ear); ribbon(g, pts, w, shape); };

const firm = (g, pts, w, press) => stroke(g, pts, w, press, 0, 0, even);
const trace = (g, pts) => { g.beginPath(); for (const p of pts) g.lineTo(p[0], p[1]); g.closePath(); }, poly = (g, pts, style) => { trace(g, pts); g.fillStyle = style; g.fill(); }, within = (g, pts) => { g.save(); trace(g, pts); g.clip(); };
const oval = (g, x, y, a, b, turn, style) => { g.beginPath(); g.ellipse(x, y, a, b, turn, 0, 7); if (style) { g.fillStyle = style; g.fill(); } }, line = (g, w, press, leaf = 0, ear = 0) => { g.lineWidth = w; g.strokeStyle = ink(press, leaf, ear); g.stroke(); };
/** soft tone laid with the side of the point, only on what is drawn already */
const tone = (g, box, many, w, press, slant, leaf) => { g.save(); g.globalCompositeOperation = "source-atop"; times(many, (i) => { const x = chance(box[0], box[2]), y = chance(box[1], box[3]), l = w * chance(3, 7); stroke(g, curve([x, y], [x + slant * l * .5 + chance(-1, 1), y - l * .5], [x + slant * l, y - l], 3), w, press * chance(.6, 1.3), leaf); }); g.restore(); };
/** a clump of rice in a box of n px, standing in the middle of its lower edge */
const rice = (g, n, blades, w, ears) => {
  const x0 = n / 2, y0 = n * .95;
  times(blades, (i) => {
    const f = i / max(1, blades - 1), side = chance(-1, 1), lean = side * (.1 + .3 * chance()) * (.5 + .5 * f), tall = n * (.86 - .36 * f * chance(.5, 1) - .18 * abs(side));
    const a = [x0 + side * n * .075 + chance(-2, 2), y0 + chance(-.02, .02) * n], b = [x0 + lean * n * 1.15, y0 - tall], c = [x0 + side * n * .1 + lean * n * .15, y0 - tall * .72];
    const droop = chance() < .45 ? n * .1 * chance() : 0; b[1] += droop; b[0] += Math.sign(lean) * droop * .7;
    const pts = curve(a, c, b, 9), leaf = .42 + .42 * chance() * (1 - f * .5);
    g.fillStyle = skin(leaf); const [L, R] = ribbon(g, pts, w * 2.5, taper);
    const [dark, pale] = lean > 0 ? [R, L] : [L, R];
    stroke(g, dark, w, .62 + .3 * chance(), leaf); if (chance() < .6) stroke(g, pale.slice(0, 7), w * .7, .42, leaf);
    if (blades > 12) { stroke(g, curve(a, c, [a[0] + (c[0] - a[0]) * .8, y0 - tall * chance(.22, .5)], 5), w * 1.7, .34 + .3 * chance(), leaf); }
  });
  tone(g, [n * .2, n * .45, n * .85, n * 1.0], blades * 1.6, n * .035, .26, .15, .5);
  // shade at the foot
  for (let i = 0; i < blades * .9; i++) { const x = x0 + chance(-.13, .15) * n; stroke(g, curve([x, y0 + n * .02], [x + chance(-3, 3), y0 - n * .08], [x + chance(-.03, .05) * n, y0 - n * chance(.1, .26)], 4), w * 1.1, .5 + .35 * chance(), .7); }
  if (!ears) return;
  times(ears, (i) => {
    const u = (i + .5) / ears * 2 - 1 + chance(-.22, .22), way = u < 0 ? -1 : 1, foot = [x0 + u * n * .06, y0 - n * .12], top = [x0 + u * n * .17, n * chance(.07, .2)], tip = [top[0] + way * n * chance(.12, .23), top[1] + n * chance(.13, .3)], mid = [top[0] + way * n * .1, top[1] - n * .055], fine = n > 200;
    stroke(g, curve(foot, [x0 + u * n * .08, n * .45], top, 8), w * .8, .5, .35, .35);
    const spine = curve(top, mid, tip, fine ? 11 : n > 100 ? 6 : 4), r = n * (fine ? .0135 : n > 100 ? .021 : .034);
    stroke(g, spine, w * .7, .55, .1, .5, even);
    spine.forEach((p, j) => { const t = j / (spine.length - 1), q = spine[min(spine.length - 1, j + 1)], o = spine[max(0, j - 1)], turn = atan2(q[1] - o[1], q[0] - o[0]); for (const k of [-1, 1]) { const h = k * r * 1.15 * (1 - .45 * t); oval(g, p[0] - sin(turn) * h, p[1] + cos(turn) * h, r * 1.7, r * .78, turn + k * .42, skin(.04, chance(.3, .95))); line(g, w * (fine ? .55 : .7), .45 + .4 * chance(), 0, .8); } });
  });
};
/** a sheaf set up to dry: tied in the middle, the ears hanging out over the band */
const sheaf = (g, n, w) => {
  const x0 = n / 2, y0 = n * .95, band = n * .56, fine = n > 200, many = fine ? 46 : n > 100 ? 18 : 9;
  const body = through([[x0 - n * .23, y0], [x0 - n * .12, n * .74], [x0 - n * .075, band], [x0 - n * .14, n * .36], [x0 - n * .2, n * .22], [x0, n * .13], [x0 + n * .2, n * .22], [x0 + n * .14, n * .36], [x0 + n * .075, band], [x0 + n * .12, n * .74], [x0 + n * .23, y0]], 5);
  poly(g, body, skin(.35, .45));
  times(many, (i) => { const u = (i + .5) / many * 2 - 1 + chance(-.05, .05), press = .36 + .5 * clamp(.4 + u * .6) + .12 * chance(); stroke(g, curve([x0 + u * n * .22, y0 + chance(-.02, .01) * n], [x0 + u * n * .09, n * .72], [x0 + u * n * .07, band], 6), w * chance(.8, 1.5), press, .35, .45); stroke(g, curve([x0 + u * n * .07, band], [x0 + u * n * .12, n * .4], [x0 + u * n * .19, n * chance(.18, .28)], 6), w * chance(.8, 1.3), press * .9, .3, .55); });
  for (let i = 0; i < (fine ? 22 : n > 100 ? 11 : 7); i++) { const u = chance(-1, 1), way = u < 0 ? -1 : 1, a = [x0 + u * n * .19, n * chance(.13, .24)], b = [a[0] + way * n * chance(.05, .13), a[1] + n * chance(.12, .24)], spine = curve(a, [a[0] + way * n * .07, a[1] - n * .03], b, fine ? 8 : 4), q = n * (fine ? .0125 : .024); stroke(g, spine, w * .7, .5, .1, .6, even); for (const p of spine) { oval(g, p[0] + chance(-1, 1) * q, p[1], q * 1.5, q * .8, chance(0, 3), skin(.05, chance(.6, 1))); line(g, w * .6, .6, 0, .8); } }
  for (const o of [-.012, .012]) stroke(g, curve([x0 - n * .085, band + o * n], [x0, band + n * .03 + o * n], [x0 + n * .085, band + o * n], 6), w * 1.6, .85, .2, .5, even);
  stroke(g, curve([x0 + n * .02, band + n * .02], [x0 + n * .06, band + n * .05], [x0 + n * .05, band + n * .1], 4), w * 1.2, .8, .2, .5);
};
/** one glossy leaf, its point at the end */
const leafAt = (g, x, y, l, turn, w, tone, press, vein) => {
  const c = cos(turn), s = sin(turn), P = (a, b) => [x + c * a - s * b, y + s * a + c * b], up = [P(0, 0), P(l * .3, -l * .27), P(l * .72, -l * .27), P(l, 0)], lo = [P(0, 0), P(l * .3, l * .27), P(l * .72, l * .27), P(l, 0)];
  g.beginPath(); g.moveTo(...up[0]); g.bezierCurveTo(...up[1], ...up[2], ...up[3]); g.bezierCurveTo(...lo[2], ...lo[1], ...lo[0]); g.fillStyle = skin(tone); g.fill();
  line(g, w, press, tone);
  if (vein) stroke(g, curve(P(l * .05, 0), P(l * .5, -l * .04), P(l * .92, 0), 5), w * .8, press * .7, tone);
};
/** a piece of the hedge: many leaves, light on its upper left, dark below */
const bush = (g, n, count, size, w) => {
  const X = n / 2, Y = n * .55, rx = n * .355, ry = n * .315;
  // the dark inside
  for (let i = 0; i < count * .8; i++) { const a = chance(7), r = sqrt(chance()) * .8; const x = X + cos(a) * rx * r, y = Y + n * .07 + sin(a) * ry * r; g.beginPath(); g.arc(x, y, size * .75, 0, 7); g.fillStyle = skin(.95); g.fill(); }
  for (let i = 0; i < count * 1.6; i++) { const a = chance(7), r = sqrt(chance()) * .86, x = X + cos(a) * rx * r, y = Y + n * .08 + sin(a) * ry * r; stroke(g, curve([x - size, y + size * .7], [x, y], [x + size, y - size * .7], 3), w * 1.7, .62 + .3 * chance(), .95); }
  const leaves = list(count, () => { const a = chance(7), r = sqrt(chance()); return [cos(a) * r, sin(a) * r, chance()]; }).sort((a, b) => (a[0] * .3 - a[1]) - (b[0] * .3 - b[1]));
  for (const [u, v, q] of leaves) {
    const lit = clamp(.55 - u * .35 - v * .55), x = X + u * rx, y = Y + v * ry, turn = atan2(v * .8 - .25, u) + chance(-.9, .9), l = size * (.85 + .5 * q), tone0 = .86 - .48 * lit + .12 * chance(-1, 1);
    leafAt(g, x, y, l, turn, w * (.8 + .6 * (1 - lit)), tone0, .5 + .42 * (1 - lit), n > 200);
    if (lit < .62) { const c = cos(turn), s = sin(turn), k = n > 200 ? 4 : 2; for (let j = 0; j < k; j++) { const a = l * (.25 + .6 * j / k), h = l * .2; stroke(g, [[x + c * a, y + s * a], [x + c * (a + h * .5) - s * h, y + s * (a + h * .5) + c * h]], w * (1.2 + 1.3 * (.62 - lit)), .4 + .7 * (.62 - lit), tone0); } }
  }
  tone(g, [n * .15, n * .52, n * .95, n * .98], count * 1.5, n * .035, .34, .9, .9);
};
/** the little white star */
const flower = (g, x, y, r, turn, squash, w) => {
  g.save(); g.translate(x, y); g.rotate(turn); g.scale(1, squash);
  times(5, (i) => {
    g.save(); g.rotate(i * PI * .4 + chance(-.08, .08));
    g.beginPath(); g.moveTo(r * .1, 0); g.bezierCurveTo(r * .4, -r * .34, r * .82, -r * .3, r, 0); g.bezierCurveTo(r * .82, r * .3, r * .4, r * .34, r * .1, 0); g.closePath();
    g.fillStyle = skin(0); g.fill(); line(g, w, .72);
    if (r > 14) stroke(g, [[r * .2, 0], [r * .62, chance(-1, 1)]], w * .7, .35);
    g.restore();
  });
  g.beginPath(); g.arc(0, 0, r * .15, 0, 7); g.fillStyle = skin(.1, .9); g.fill(); line(g, w * .8, .8, .1, .9);
  g.restore();
};
const spray = (g, n, r, w, many) => { times(many, (i) => { const a = i * 2.4 + chance(-.4, .4), d = n * .27 * sqrt((i + .3) / many); flower(g, n / 2 + cos(a) * d, n / 2 + sin(a) * d * .85, r * chance(.8, 1.1), chance(7), chance(.62, 1), w); }); };
const grass = (g, n, blades, w) => { times(blades, (i) => { const x = n * chance(.22, .78), tall = n * chance(.25, .8) * (1 - abs(x / n - .5)), lean = chance(-.28, .28) * n, pts = curve([x, n * .95], [x + lean * .2, n * .95 - tall * .7], [x + lean, n * .95 - tall], 7); g.fillStyle = skin(.55); ribbon(g, pts, w * 2, taper); stroke(g, pts, w, .5 + .4 * chance(), .55, 0, taper); }); };
/** a power pole: a tarred trunk, two arms, insulators, a stay. h: how high in px */
const pole = (g, w, h, l) => {
  const x = w * .5, r0 = h * .021, r1 = h * .014, side = (t) => lerp(r0, r1, t), y = (t) => h * (.985 - .95 * t);
  const post = (pts) => { g.beginPath(); for (const p of pts) g.lineTo(p[0], p[1]); g.closePath(); };
  post([[x - r0, y(0)], [x - r1, y(1)], [x + r1, y(1)], [x + r0, y(0)]]); g.fillStyle = skin(0); g.fill();
  // shade in short strokes round the trunk, denser on the right
  for (let i = 0; i < h * .55; i++) { const t = chance(), r = side(t), a = chance(.0, .85), yy = y(t); stroke(g, curve([x + r * (a * 1.6 - .35), yy], [x + r * .8, yy + r * .25], [x + r, yy - r * .35], 4), l * 1.05, .4 + .35 * chance()); }
  tone(g, [x - r0 * .2, 0, x + r0 * 1.2, h], h * .5, r0 * .7, .42, .12, 0);
  for (let i = 0; i < h * .1; i++) { const t = chance(), yy = y(t); stroke(g, [[x + side(t) * chance(.3, .9), yy], [x + side(t) * chance(.5, .9), yy - h * chance(.03, .1)]], l * 1.6, .7); }
  for (const k of [-1, 1]) times(9, (i) => { const a = i / 9 - .01, b = (i + 1.06) / 9; firm(g, [[x + k * side(a) + chance(-.4, .4) * l, y(a)], [x + k * side(b), y(min(1, b))]], l * (k > 0 ? 1.7 : 1.0), k > 0 ? .95 : .65); });
  // arms, seen a little from below
  for (const [t, half1, tilt] of [[.955, .4, .012], [.83, .3, -.01]]) {
    const yy = y(t), a = w * half1, th = h * .013;
    post([[x - a, yy - th + tilt * h], [x + a, yy - th - tilt * h], [x + a, yy + th - tilt * h], [x - a, yy + th + tilt * h]]); g.fillStyle = skin(0); g.fill();
    times(46, (i) => { const u = chance(-1, 1); stroke(g, [[x + u * a, yy + th * .9 - u * tilt * h], [x + u * a + th * .8, yy - th * chance(-.3, .6) - u * tilt * h]], l, .5 + .3 * chance()); });
    firm(g, [[x - a, yy - th + tilt * h], [x + a, yy - th - tilt * h]], l, .7); firm(g, [[x - a, yy + th + tilt * h], [x + a, yy + th - tilt * h]], l * 1.8, .95);
    for (const u of [-1, 1]) firm(g, [[x + u * a, yy - th - u * tilt * h], [x + u * a, yy + th - u * tilt * h]], l * 1.2, .8);
    firm(g, [[x - a * .55, yy + th + tilt * h * .5], [x, yy + h * .055]], l * 1.5, .85); firm(g, [[x + a * .55, yy + th - tilt * h * .5], [x, yy + h * .055]], l * 1.5, .85);
    for (const u of t > .9 ? [-.88, .0, .88] : [-.8, .8]) { const px = x + u * a, py = yy - th - u * tilt * h, r = h * .0085; g.beginPath(); g.moveTo(px - r, py); g.lineTo(px - r * 1.1, py - r * 1.4); g.lineTo(px - r * .6, py - r * 2.6); g.lineTo(px + r * .6, py - r * 2.6); g.lineTo(px + r * 1.1, py - r * 1.4); g.lineTo(px + r, py); g.closePath(); g.fillStyle = skin(0); g.fill(); line(g, l, .9); stroke(g, [[px + r * .5, py], [px + r * .4, py - r * 2.3]], l * 1.6, .7); }
  }
  times(9, (i) => { const t = .3 + i * .055, k = i % 2 ? 1 : -1; firm(g, [[x + k * side(t), y(t)], [x + k * (side(t) + h * .014), y(t) - 1]], l * 1.5, .9); });
};

/** a smooth line through points */
const through = (list, n = 6, closed = false) => { const out = [], m = list.length, P = (k) => closed ? list[(k + m) % m] : list[max(0, min(m - 1, k))]; for (let i = 0; i < (closed ? m : m - 1); i++) for (let j = 0; j < n; j++) { const [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)], f = j / n; out.push(spline(a, b, c, d, f)); } if (!closed) out.push(list[m - 1]); return out; };
/** a tree sparrow on a wire, 100 units wide and high, the wire at 88. pose: at rest, calling, looking back, bent forward */
const SPARROW = [
  { head: [35, 34, 0], back: [[45, 26], [55, 35], [67, 48], [79, 61]], tail: [[99, 80], [94, 85]], belly: [[77, 73], [66, 82], [50, 86], [36, 79], [27, 64], [25, 48]], wing: [[45, 49], [60, 50], [74, 60], [88, 72], [72, 71], [56, 70], [46, 62]], legs: [[47, 85], [55, 85]] },
  { head: [38, 28, -.55], back: [[49, 24], [58, 36], [67, 50], [77, 64]], tail: [[92, 88], [86, 91]], belly: [[73, 76], [64, 83], [50, 86], [38, 79], [30, 64], [29, 46]], wing: [[47, 47], [60, 50], [72, 62], [83, 76], [70, 73], [56, 70], [47, 60]], legs: [[48, 85], [56, 84]] },
  { head: [45, 31, PI - .12], back: [[57, 30], [66, 42], [73, 54], [81, 65]], tail: [[97, 84], [91, 89]], belly: [[77, 76], [68, 83], [52, 87], [37, 80], [31, 62], [33, 42]], wing: [[43, 49], [58, 48], [73, 60], [86, 74], [71, 73], [56, 72], [44, 63]], legs: [[47, 86], [56, 86]] },
  { head: [25, 47, .42], back: [[35, 37], [49, 40], [64, 47], [78, 54]], tail: [[100, 60], [98, 67]], belly: [[77, 66], [66, 77], [51, 84], [36, 81], [25, 72], [19, 60]], wing: [[39, 52], [54, 50], [70, 55], [87, 61], [72, 66], [55, 69], [42, 64]], legs: [[45, 83], [53, 83]] },
];
const sparrow = (g, n, pose, w) => {
  const k = n / 100, S = SPARROW[pose], at = (p) => [p[0] * k, p[1] * k], [hx, hy, turn] = S.head, c = cos(turn), s = sin(turn), flip = abs(turn) > 2 ? -1 : 1;
  // the head's own frame: beak along -x
  const H = (a, b) => { const x = a, y = b * flip; return at([hx + c * x - s * y, hy + s * x + c * y]); }, fine = n > 100;
  const fill = (pts, tone1) => poly(g, pts, tone1);
  const hatch = (pts, many, dir, l, width, press, ear) => { within(g, pts); const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), x0 = min(...xs), x1 = max(...xs), y0 = min(...ys), y1 = max(...ys); times(many, (i) => { const x = chance(x0, x1), y = chance(y0, y1), r = l * k * chance(.6, 1.3), a = dir + chance(-.16, .16); stroke(g, curve([x, y], [x + cos(a) * r * .5, y + sin(a) * r * .5 + .4 * k], [x + cos(a) * r, y + sin(a) * r], 3), width, press * chance(.5, 1.15), 0, ear); }); g.restore(); };
  for (const [x, y] of S.legs) { firm(g, [at([x, y - 3]), at([x + 1, 88])], w * .9, .9); firm(g, [at([x - 3.4, 88.6]), at([x + 3.4, 88.4])], w * 1.1, .9); }
  // tail first, then the body over it
  const tb = S.back[3], te = S.tail, tail = [at([tb[0] - 6, tb[1] - 5]), at(te[0]), at([te[0][0] - 1.5, te[0][1] + 2.4]), at(te[1]), at([S.belly[0][0] - 6, S.belly[0][1] - 1])];
  fill(tail, skin(0, .62)); hatch(tail, fine ? 26 : 8, atan2(te[0][1] - tb[1], te[0][0] - tb[0]), 14, w * 1.1, .62, .62); stroke(g, [tail[0], tail[1]], w, .85, 0, .62, even); stroke(g, [tail[1], tail[2], tail[3]], w * .8, .8, 0, .62, even); stroke(g, [tail[3], tail[4]], w * 1.2, .9, 0, .62, even);
  const nape = [H(9.5, -5), H(10.5, 2)], body = through([H(-4, 9.5), H(1, 6), ...(flip > 0 ? [nape[0]] : [H(-10.5, 2)]), ...S.back.map(at), ...S.belly.map(at)], 7, true);
  fill(body, skin(0, .1));
  hatch(body, fine ? 70 : 16, .9, 7, w * 1.4, .2, .1);
  // under the belly and behind it lies the shade
  { const low = through(S.belly.slice(0, 5).map(at), 6), zone = [...low, ...low.map((p) => [p[0] + 5 * k, p[1] - 11 * k]).reverse()]; hatch(zone, fine ? 46 : 12, -.75, 7, w * 1.2, .48, .1); }
  // back between the wings: brown with dark streaks
  { const top = through(S.back.map(at), 6), zone = [...top, ...top.map((p) => [p[0] - 7 * k, p[1] + 8 * k]).reverse()]; fill(zone, skin(0, .66)); hatch(zone, fine ? 24 : 8, .78, 8, w * 1.7, .72, .66); }
  stroke(g, through(S.back.map(at), 7), w * .95, .8, 0, .6, even); stroke(g, through(S.belly.map(at), 7), w * .95, .62, 0, .1);
  // wing: brown, coverts edged pale, long dark quills
  const wing = through(S.wing.map(at), 7, true), W0 = S.wing[0], W1 = S.wing[3], dir = atan2(W1[1] - W0[1], W1[0] - W0[0]);
  fill(wing, skin(0, .78)); within(g, wing);
  times(6, (i) => { const f = i / 5, a = [W0[0] + 10 + f * 6, W0[1] + 4 + f * 15], b = [W1[0] - 2 - f * 17, W1[1] - 4 + f * 4]; stroke(g, curve(at(a), at([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 1.5]), at(b), 6), w * 1.7, .8, 0, .78); if (fine) stroke(g, curve(at([a[0], a[1] + 1.7]), at([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + .6]), at([b[0], b[1] + 1.4]), 6), w * .8, .0, 0, .2); });
  for (let r = 0; r < 2; r++) times(6, (i) => { const f = i / 5, q = [W0[0] + 5 + r * 8 + f * 4, W0[1] - 1 + f * 17]; oval(g, q[0] * k, q[1] * k, 4.6 * k, 2.1 * k, dir + .12, skin(0, r ? .62 : .85)); line(g, w * .7, .75, 0, .8); });
  g.restore(); stroke(g, [...wing, wing[0]], w * .9, .8, 0, .7, even);
  // head: brown cap, white cheek with its dark spot, black bib and beak
  const skull = through([H(-10.5, -1.5), H(-7.5, -7), H(0, -10.2), H(7.5, -8), H(11, -.5), H(8, 7), H(0, 9.6), H(-7.5, 6.6)], 6, true);
  fill(skull, skin(0, .0));
  const cap = through([H(-10.6, -1.8), H(-7.5, -7), H(0, -10.2), H(7.5, -8), H(11, -.5), H(9.6, 4), H(6.6, -1.6), H(0, -3.4), H(-6, -2.6)], 6, true);
  fill(cap, skin(0, .92)); hatch(cap, fine ? 34 : 10, turn + (flip > 0 ? .12 : -.12), 7, w * 1.3, .62, .92);
  const bib = through([H(-10, 1.2), H(-6, 1.5), H(-4.6, 6), H(-2.5, 12.5), H(-7, 13), H(-9.6, 7)], 5, true); fill(bib, ink(.95)); hatch(bib, fine ? 14 : 4, 1.2, 6, w * 1.6, .9, 0);
  oval(g, ...H(2.6, 2.2), 3.0 * k, 2.4 * k, turn, ink(.82));
  fill([H(-9.4, -2.6), H(-18.2, 1.0), H(-9.4, 3.2)], ink(.95)); firm(g, [H(-17.6, .9), H(-9, .6)], w * .6, .0);
  firm(g, [H(-9, -.4), H(-2, -.6)], w * .9, .8);
  g.beginPath(); g.arc(...H(-4.2, -1.4), 1.75 * k, 0, 7); g.fillStyle = ink(1); g.fill(); if (fine) { g.beginPath(); g.arc(...H(-4.8, -2.0), .55 * k, 0, 7); g.fillStyle = skin(0); g.fill(); }
  stroke(g, through([H(-7.5, -7), H(0, -10.2), H(7.5, -8), H(11, -.5)], 6), w * .9, .8, 0, .9, even); stroke(g, through([H(9.6, 4), H(6, 8.2), H(0, 9.8)], 5), w * .7, .45);
};

/** a sparrow on the wing, box as above. pose: wings up, level, down */
const FLIGHT = [
  { arm: [[41, 45], [36, 30], [39, 21]], tips: [[33, 2], [41, 0], [49, 2], [56, 6], [62, 12], [66, 20], [68, 28], [69, 36]], far: [-9, 5, .86] },
  { arm: [[41, 47], [33, 37], [34, 30]], tips: [[24, 13], [33, 11], [42, 13], [50, 17], [57, 23], [63, 30], [67, 37], [69, 43]], far: [10, -3, .72] },
  { arm: [[41, 49], [34, 63], [36, 74]], tips: [[30, 95], [38, 97], [46, 95], [53, 90], [59, 83], [64, 75], [67, 67], [69, 59]], far: [-8, -8, .8] },
];
const flyer = (g, n, pose, w) => {
  const k = n / 100, F = FLIGHT[pose], at = (p) => [p[0] * k, p[1] * k];
  const wing = (move, dark) => {
    const P = (p) => at([42 + (p[0] - 42) * move[2] + move[0], 47 + (p[1] - 47) * move[2] + move[1]]), arm = through(F.arm, 6), m = F.tips.length;
    for (let i = m - 1; i >= 0; i--) { const a = arm[Math.round((1 - i / (m - 1)) * (arm.length - 1))], b = F.tips[i], root = [lerp(a[0], 58, i / m * .55), lerp(a[1], 49, i / m * .55)], bow = [(root[0] + b[0]) / 2 + (i < 3 ? -1.5 : 1.5), (root[1] + b[1]) / 2], q = curve(P(root), P(bow), P(b), 7); g.fillStyle = skin(0, dark ? .95 : .74); ribbon(g, q, 8.4 * k * move[2], (t) => .62 + .5 * sin(PI * min(1, t * .9 + .1)) * (t > .85 ? (1 - t) / .15 * .7 + .3 : 1)); stroke(g, q, w * .75, .62, 0, .8, even); stroke(g, q.map((p) => [p[0] + 2.4 * k, p[1] + .6 * k]), w * 1.5, dark ? .62 : .42, 0, .8); }
    const cover = through([...F.arm, F.tips[3].map((v, j) => lerp(F.arm[1][j], v, .42)), F.tips[6].map((v, j) => lerp(50, v, .5)), [57, 49]], 5, true).map(P); poly(g, cover, skin(0, .9)); times(16, (i) => { const q = cover[floor(chance(cover.length))], c = P([48, lerp(47, F.arm[1][1], .5)]), f = chance(.2, .9); g.beginPath(); g.ellipse(lerp(c[0], q[0], f), lerp(c[1], q[1], f), 2.6 * k, 1.3 * k, .7, 0, 7); line(g, w * .7, .6, 0, .8); });
    stroke(g, arm.map(P), w * 1.3, .85, 0, .8, even);
  };
  wing(F.far, true);
  sparrow(g, n, 4, w);
  wing([0, 0, 1], false);
};
SPARROW[4] = { head: [23, 45, .1], back: [[33, 38], [46, 38], [60, 42], [72, 46]], tail: [[98, 47], [96, 57]], belly: [[73, 54], [62, 60], [48, 63], [35, 62], [25, 58], [18, 54]], wing: [[41, 46], [50, 46], [58, 48], [64, 50], [57, 52], [50, 52], [44, 50]], legs: [] };

/** a white butterfly, seen from the side and a little from above. pose: wings closed, half open, open, beaten down */
const butterfly = (g, pose, w) => {
  const a = [1.5, .92, .3, -.42][pose], root = [47, 60], ax = [.9, .36], up = [.16, -1];
  const fore = [[0, 0], [-9, 17], [-13, 34], [-10, 45], [-1, 48], [9, 42], [14, 28], [12, 12]], hind = [[4, 2], [15, 12], [22, 25], [32, 30], [39, 22], [38, 9], [27, 1], [13, -2]];
  const side = (flat, dark) => {
    const o = [up[0] * sin(a) + flat[0] * cos(a), up[1] * sin(a) + flat[1] * cos(a)], P = (x, y) => [root[0] + ax[0] * x + o[0] * y, root[1] + ax[1] * x + o[1] * y];
    for (const [shape, tipped] of [[hind, false], [fore, true]]) {
      const pts = through(shape.map(([x, y]) => P(x, y)), 6, true); poly(g, pts, skin(dark ? .5 : .1, tipped ? .28 : .46));
      g.save(); g.clip();
      times(6, (i) => { const e = shape[2 + (i % (shape.length - 3))], f = shape[3 + (i % (shape.length - 3))], q = [(e[0] + f[0]) / 2, (e[1] + f[1]) / 2]; stroke(g, curve(P(...shape[0]), P(q[0] * .45 + (tipped ? -2 : 2), q[1] * .5), P(...q), 7), w * .75, .46, .1, .3); });
      if (tipped) { times(40, (i) => { const u = chance(), v = chance(), x = lerp(-15, 10, u), y = lerp(49, 36, v * (1 - u * .35)); stroke(g, [P(x, y), P(x + 3.5, y - 4.5)], w * 1.5, .75, .1, .3); }); const s = P(3, 26); oval(g, s[0], s[1], 2.4, 1.8, 0, ink(.8, .1, .3)); }
      else times(16, (i) => { const x = chance(20, 38), y = chance(6, 28); stroke(g, [P(x, y), P(x + 4, y - 2)], w, .36, .1, .4); });
      if (dark) times(26, (i) => { const x = chance(-8, 34), y = chance(2, 40); stroke(g, [P(x, y), P(x + 4, y + 5)], w * 1.3, .34, .3, .3); });
      g.restore(); stroke(g, [...pts, pts[0]], w * (tipped ? 1.05 : .9), .82, .1, .3, even);
    }
  };
  side([.3, -.66], true);
  if (a < 0) side([-.1, .8], false);
  const body = through([[32, 53], [36, 51], [44, 55], [54, 59], [64, 65], [71, 70], [70, 73], [61, 70], [50, 66], [41, 62], [33, 58]], 5, true); poly(g, body, skin(.6, .5)); g.save(); g.clip(); times(26, (i) => { const x = chance(32, 70), y = 50 + (x - 32) * .5; stroke(g, [[x, y + 8], [x + 3, y - chance(1, 5)]], w * 1.2, chance(.5, .85)); }); g.restore(); firm(g, [...body, body[0]], w * .9, .85);
  for (const [x, y] of [[16, 37], [23, 31]]) { firm(g, curve([33, 53], [26, 46], [x, y], 7), w * .8, .85); oval(g, x, y, 1.5, 1.5, 0, ink(.9)); }
  for (const x of [40, 45, 50]) firm(g, curve([x, 60 + (x - 40) * .5], [x - 4, 70], [x - 2, 76], 5), w * .8, .75);
  if (a >= 0) side([-.1, .62], false);
};

/** a leaf that has come down, curling as it dries: kind 0-2 */
const fallen = (g, kind, w) => {
  const L = [[[8, 64], [20, 42], [44, 27], [70, 33], [97, 47], [80, 64], [52, 77], [26, 77]], [[8, 54], [26, 42], [52, 37], [78, 45], [98, 62], [76, 63], [50, 64], [26, 62]], [[10, 66], [16, 40], [40, 20], [68, 25], [95, 40], [84, 64], [58, 80], [28, 82]]][kind];
  const base = L[0], end1 = L[4], mid = kind === 1 ? [52, 49] : [52, 50 + kind * 2], rib = curve(base, mid, end1, 14);
  const pts = [...through(L.slice(0, 5), 9), ...through([...L.slice(4), L[0]], 9).slice(1)].map((p, i) => [p[0] + .9 * wobble(i / 2.3, 11 + kind), p[1] + 1.1 * wobble(i / 1.9, 17 + kind)]);
  // the shade under it
  times(20, (i) => { const u = chance(.1, .95), p = [lerp(20, 92, u), kind === 1 ? 66 : 77 - 20 * max(0, u - .55)]; stroke(g, [p, [p[0] + 7, p[1] + chance(3, 7)]], w * 1.1, .55, 0, 0, swell); });
  stroke(g, curve(base, [base[0] - 5, base[1] + 4], [base[0] - 7, base[1] + 12], 5), w * 1.6, .85, 0, .6, even);
  poly(g, pts, skin(.1, .55)); g.save(); g.clip();
  // the lower half darker, blotches, veins
  poly(g, [...rib, [end1[0], 100], [0, 100]], skin(.2, .86));
  times(9, (i) => { oval(g, chance(14, 88), chance(28, 74), chance(2, 6), chance(1.5, 4), chance(3), skin(.4, chance(.3, 1))); });
  for (let i = 1; i < 7; i++) { const p = rib[i * 2], u = i / 7; for (const s of [-1, 1]) stroke(g, curve(p, [p[0] + 8, p[1] + s * 9], [p[0] + 19, p[1] + s * (24 - 10 * u)], 6), w * .8, s > 0 ? .62 : .42, .1, .6); }
  times(42, (i) => { const u = chance(), p = rib[floor(u * 13)], y = p[1] + chance(3, 24); stroke(g, [[p[0], y], [p[0] + 6, y - 5]], w * 1.1, chance(.3, .6), .2, .8); });
  g.restore(); stroke(g, rib, w * 1.4, .85, .1, .6); stroke(g, [...pts, pts[0]], w, .8, .1, .6, even);
};

/** the one red: a ladybird, seen from above and behind, walking to the left. step: which legs are in front */
const ladybird = (g, step, w) => {
  const E = (...o) => oval(g, ...o);
  for (const [i, x] of [30, 50, 68].entries()) for (const s of [-1, 1]) { const f = ((i + (s > 0 ? 1 : 0) + step) % 2 ? 5 : -5); firm(g, curve([x, 54 + s * 18], [x + f * .5, 54 + s * 34], [x + f - 4, 54 + s * 40], 5), w * 1.8, .95); }
  E(22, 54, 13, 15, 0, ink(.98)); E(17, 47, 3.4, 3, 0, skin(0, 0)); E(17, 61, 3.4, 3, 0, skin(0, 0));
  E(56, 54, 34, 29, 0, skin(0, 1)); g.save(); g.beginPath(); g.ellipse(56, 54, 34, 29, 0, 0, 7); g.clip(); times(40, (i) => { const x = chance(34, 90), y = chance(66, 84); stroke(g, [[x, y], [x + 8, y - 7]], w * 1.2, .46, 0, 1); });
  for (const [x, y, r] of [[42, 41, 6], [42, 67, 6], [60, 36, 6.4], [60, 72, 6.4], [76, 45, 5], [76, 63, 5], [30, 54, 5]]) E(x, y, r, r * .9, 0, ink(.98, 0, 1)); g.restore();
  stroke(g, curve([24, 54], [55, 53], [90, 54], 8), w * 1.3, .9, 0, 1, even); g.lineWidth = w * 1.2; g.strokeStyle = ink(.9, 0, 1); g.beginPath(); g.ellipse(56, 54, 34, 29, 0, 0, 7); g.stroke();
  E(47, 42, 8, 2.6, -.35, skin(0, .1));
  for (const s of [-1, 1]) firm(g, curve([12, 54 + s * 5], [6, 54 + s * 9], [3, 54 + s * 7], 4), w * 1.3, .9);
};
/** a drop that hangs: dark rim, the light in it */
const bead = (g, w) => { const P = through([[50, 6], [62, 34], [76, 58], [68, 84], [50, 92], [32, 84], [24, 58], [38, 34]], 7, true); poly(g, P, skin(0, .5)); g.save(); g.clip(); times(24, (i) => { const y = chance(30, 95); stroke(g, [[chance(52, 78), y], [chance(62, 80), y - 16]], w * 1.8, .5, 0, .9); }); g.restore(); stroke(g, [...P, P[0]], w * 2.2, .8, 0, .6, even); oval(g, 41, 60, 5.5, 11, .25, skin(0, 0)); };
/** a big drop on its way, dark on one side and light on the other, and what it does when it lands */
const streak = (g, w) => { const side = (o) => list(9, (i) => [57 - 14 * i / 8 + o, 4 + 92 * i / 8]); stroke(g, side(.9), w * 2, .95, 0, 0, (t) => .25 + .75 * t); g.globalCompositeOperation = "lighter"; g.fillStyle = "#0f0"; ribbon(g, side(-.9), w * 1.5, (t) => .2 + .8 * t); g.globalCompositeOperation = "source-over"; };
const splash = (g, w) => {
  for (const [r, a, b, p] of [[34, .2, 2.6, .8], [34, 3, 5.9, .7], [20, .6, 3.4, .6], [44, 3.6, 4.9, .5], [44, .4, 1.2, .5]]) stroke(g, list(12, (i) => { const t = lerp(a, b, i / 11); return [50 + cos(t) * r, 72 + sin(t) * r * .42]; }), w * 1.3, p);
  for (const [x, y, dx, dy] of [[34, 58, -9, -20], [46, 54, -3, -30], [58, 55, 5, -26], [68, 60, 11, -16]]) stroke(g, curve([x, y], [x + dx * .4, y + dy * .7], [x + dx, y + dy], 5), w * 1.4, .8);
};

// ---- all of that on one sheet, each drawn three times: for near, for the middle, for far off
const ATLAS = 2048;
const atlas = raw(kit.canvas(ATLAS, ATLAS, (g) => {
  const cell = (x, y, w, h, draw) => { g.save(); g.beginPath(); g.rect(x + 2, y + 2, w - 4, h - 4); g.clip(); g.translate(x, y); draw(); g.restore(); };
  times(8, (i) => { cell(i * 256, 0, 256, 256, () => rice(g, 256, 30, 2.7, 0)); cell(i * 256, 256, 256, 256, () => rice(g, 256, 26, 2.7, 6)); });
  for (let i = 0; i < 4; i++) cell(i * 256, 512, 256, 256, () => bush(g, 256, 74, 27, 2.5));
  times(2, (i) => { cell(1024 + i * 256, 512, 256, 256, () => grass(g, 256, 26, 3)); cell(1536 + i * 256, 512, 256, 256, () => spray(g, 256, 62, 3.4, 3)); });
  times(8, (i) => { cell(i * 128, 768, 128, 128, () => rice(g, 128, 11, 2.6, 0)); cell(1024 + i * 128, 768, 128, 128, () => rice(g, 128, 9, 2.6, 4)); });
  times(4, (i) => { cell(i * 128, 896, 128, 128, () => bush(g, 128, 26, 21, 2.4)); cell(512 + i * 128, 896, 128, 128, () => grass(g, 128, 11, 2.8)); cell(1024 + i * 128, 896, 128, 128, () => spray(g, 128, 36, 2.6, 2)); });
  times(8, (i) => { cell(i * 64, 1024, 64, 64, () => rice(g, 64, 5, 2.8, 0)); cell(512 + i * 64, 1024, 64, 64, () => rice(g, 64, 4, 2.8, 3)); cell(1024 + i * 64, 1024, 64, 64, () => bush(g, 64, 9, 15, 2.6)); cell(1536 + i * 64, 1024, 64, 64, () => spray(g, 64, 21, 2.2, 1)); });
  times(4, (i) => { cell(1280 + i * 128, 1088, 128, 128, () => sparrow(g, 128, i, 2.0)); cell(1280 + i * 64, 1216, 64, 64, () => sparrow(g, 64, i, 1.8)); });
  const LIFE = [...[0, 1, 2].map((i) => () => flyer(g, 100, i, 1.4)), ...[0, 1, 2, 3].map((i) => () => butterfly(g, i, 1.55)), ...[0, 1, 2].map((i) => () => fallen(g, i, 1.7)), ...[0, 1].map((i) => () => ladybird(g, i, 2.6)), () => bead(g, 2.6), () => streak(g, 2.3), () => splash(g, 2)];
  LIFE.forEach((draw, i) => cell(1280 + (i % 6) * 128, 1280 + floor(i / 6) * 128, 128, 128, () => { g.scale(1.28, 1.28); draw(); }));
  times(2, (i) => { cell(512 + i * 256, 1088, 256, 256, () => sheaf(g, 256, 2.7)); cell(512 + i * 128, 1344, 128, 128, () => sheaf(g, 128, 2.5)); cell(768 + i * 64, 1344, 64, 64, () => sheaf(g, 64, 2.4)); cell(896 + i * 64, 1344, 64, 64, () => grass(g, 64, 6, 2.6)); });
  cell(0, 1088, 320, 896, () => pole(g, 320, 896, 3.0)); cell(320, 1088, 128, 358, () => pole(g, 128, 358, 2.4)); cell(448, 1088, 64, 180, () => pole(g, 64, 180, 2.0));
}, 1));
atlas.anisotropy = 4;

// ---- what stands in the field, far things first: [s at the start of the period, u, kind, number in the period]
const RICE = 0, HEDGE = 1, GRASS = 2, POLE = 3, FLOWER = 4, MIRROR = 5, POLES = -3.7, PLANTS = 24, ROW = 1.05;
const plan = (() => {
  const out = [], here = (s, u, m) => { for (let k = 0; k <= 6; k++) { const at = s - PERIOD * k / 6; if (at < 5.4) break; const q = seen(u + sway(at), at); if (q[1] > EYE.y - 34) continue; const [a, b] = spanAt(q[1]); if (q[0] > a - m && q[0] < b + m) return true; } return false; };
  for (let n = 0; n < 7 * PLANTS; n++) {
    const s = 5.6 + n * PERIOD / PLANTS;
    for (let r = -30; r <= 26; r++) { const u = (r + .5) * ROW; if ((u > -1.3 && u < 2.9) || (s > 27 && n % 2) || (s > 45 && n % 4)) continue; if (here(s, u, 6)) out.push([s, u, RICE, n]); }
    if (!(s > 27 && n % 2)) for (const [i, u] of [2.25, 1.8, 1.35].entries()) if (here(s, u, 0)) out.push([s - i * .02, u, HEDGE + i * .125, n]);
    if (n % 2 === 0) for (const u of [-1.0, .86]) if (here(s, u, 0)) out.push([s - .03, u, GRASS, n]);
    if (!(s > 36 && n % 2)) for (const [i, u] of [1.0, 1.45, 2.05].entries()) if (here(s, u, 0)) out.push([s, u, FLOWER + [.34, .56, .72][i] + .24 * hash(n % PLANTS + i * 9), n]);
    if (s < 24) for (const [i, u] of [1.22, 1.71, 2.31].entries()) if (here(s, u, 0)) out.push([s + .17, u, FLOWER + [.3, .5, .58][i] + .3 * hash(n % PLANTS + i * 7 + 90), n]);
    if (n % PLANTS === 0 && n < 5 * PLANTS) out.push([s, POLES, POLE, n], [s + .01, POLES, MIRROR, n]);
  }
  const near = (p) => p[0] - (floor(p[2]) === FLOWER ? 2.4 : 0); return out.sort((a, b) => near(b) - near(a));
})();
const flat = kit.layer();
const plain = () => kit.keep(new THREE.MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }));
const add = (g, m, order) => { const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = order; flat.add(mesh); return mesh; };
/** n copies of a rectangle: its corners from the upper left */
const crowd = (n, corners) => { const g = kit.keep(new THREE.InstancedBufferGeometry()); g.setIndex([0, 1, 2, 2, 1, 3]); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(corners), 3)); g.instanceCount = n; return g; };
const shift = T.uniform(0), lap = T.uniform(0), ripe = T.uniform(-50), tint = T.uniform(0), tall = T.uniform(.6), blossom = T.uniform(.3), wet = T.uniform(0), clock = T.uniform(0), made = T.uniform(99), shine = T.uniform(0), reaped = T.uniform(9e5), bloom = T.uniform(new THREE.Vector2(-1, .8));

// ---- what happens on the ground: the first drops, the wind, the pieces that are reaped
const DROPS = list(14, (i) => { for (let k = 0; ; k++) { const x = lerp(-250, 330, hash(i * 3.1 + k * 17 + 2)), y = i % 4 === 3 ? lerp(40, 96, hash(i * 7.7 + k + 5)) : lerp(-34, 40, hash(i * 7.7 + k + 5)), [a, b] = spanAt(y), [X, s] = ground(x, y), u = X - sway(s); if (k > 60 || (x > a + 50 && x < b - 40)) return [u, s, x, y]; } });
const FIELD = `
  /** The first drops of the first refrain: each lands on a beat, and its colour runs out into the paper. How deep one is in it (m). */
  fn blooms(g: vec2f, now: f32, beat: f32, world: vec2f) -> f32 {
  if (now <= .0 || now > 24.0) { return -9.0; }
  var a = array<vec2f, ${DROPS.length}>(${DROPS.map((d) => `vec2f(${d[0].toFixed(2)}, ${d[1].toFixed(2)})`).join(", ")}); var d = -9.0; let n = blur1(world * vec2f(1.1, .8) + 3.0) * .65 + blur1(world * vec2f(3.7, 2.3) + 9.0) * .35;
  for (var i = 0; i < ${DROPS.length}; i++) { let age = now - f32(i) * beat; if (age > .0) { let q = (g - a[i] + vec2f(.0, .9 * age)) * vec2f(1.0, .52); d = max(d, (2.1 * (1.0 - exp(-age * 1.3)) + .16 * age) * (.55 + .9 * n) - length(q)); } }
  return d;
  }
  fn gustAt(w: vec2f, now: f32) -> f32 { return ramp(.5, .74, blur1(vec2f(w.x * .115 - now * .4, w.y * .075 + now * .05) + 21.0) * .8 + .2 * blur1(vec2f(w.x * .6 - now * 1.3, w.y * .35) + 5.0)); }
  fn mown(w: vec2f, reaped: f32) -> f32 { let piece = floor(vec2f((w.x + 42.0) / 7.35, w.y / 15.0)); return step(dice(piece + 7.0), .4) * step(5.2, abs(w.x - 1.05)) * step(reaped, piece.y * 15.0); }
  /** how ripe a piece of the field is, against its neighbours */
  fn patchy(w: vec2f) -> f32 { return blur1(vec2f(w.x * .17, w.y * .06) + 60.0) * .72 + blur1(vec2f(w.x * .55, w.y * .17) + 3.0) * .28; }`;

// ---- the words, in a schoolboy's hand: two sheets, for the line being sung and for the next
const HAND = '"HanziPen TC", "HanziPen SC", "Klee", "Kaiti TC", "ThreeTunes Hand", "Hiragino Mincho ProN", cursive';
const PAGE = { w: 2048, h: 400, wide: 11.4, span: 3.9 }, PX = PAGE.w / PAGE.wide, PY = PAGE.h / PAGE.span, ROOM = 8.55;
const words = [0, 1].map(() => {
  const s = { line: null, marks: [], rows: 1 };
  s.map = raw(kit.canvas(PAGE.w, PAGE.h, (g, w, h) => {
    g.fillStyle = "#000"; g.fillRect(0, 0, w, h);
    if (!s.line) return;
    g.font = `400 100px ${HAND}`; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.lineJoin = g.lineCap = "round";
    const chars = s.line.chars, wide = chars.map((c) => (/\s/.test(c.c) ? .42 : g.measureText(c.c).width / 100 * 1.03)), sum = (a, b) => wide.slice(a, b).reduce((p, c) => p + c, 0);
    let cut = 0;
    if (ROOM / sum(0) < .5) { let best = Infinity; for (let i = 2; i < chars.length - 1; i++) { const gap = /\s/.test(chars[i - 1].c), cost = abs(sum(0, i) / sum(0) - .5) * 8 + (gap ? 0 : /[a-z]/i.test(chars[i - 1].c) && /[a-z]/i.test(chars[i].c) ? 9 : 2.4) + (/[\s、。，．！？!?」』）)]/.test(chars[i].c) ? 9 : 0); if (cost < best) { best = cost; cut = i; } } }
    const parts = cut ? [[0, cut], [cut, chars.length]] : [[0, chars.length]];
    if (cut) while (parts[0][1] > 1 && /\s/.test(chars[parts[0][1] - 1].c)) parts[0][1]--;
    const size = min(cut ? .6 : .74, ...parts.map(([a, b]) => ROOM / sum(a, b)));
    s.rows = parts.length;
    s.marks = parts.map(([a, b], r) => {
      const y = cut ? h * (r ? .55 : .17) : h * .5; let x = -sum(a, b) * size / 2; const out = [];
      for (let i = a; i < b; i++) {
        const l = wide[i] * size, k = (q) => hash(s.line.i * 53 + i * 7.1 + q) - .5;
        g.save(); g.translate(w / 2 + (x + l / 2) * PX, y + k(1) * 5); g.rotate(k(2) * .055); g.scale(size * PX / 100 * (1 + k(3) * .05), size * 1.8 * PY / 100 * (1 + k(4) * .06));
        g.fillStyle = g.strokeStyle = "#fff"; g.lineWidth = 3.4; g.fillText(chars[i].c, 0, 36); g.strokeText(chars[i].c, 0, 36); g.restore();
        out.push([x / PAGE.wide + .5, (x + l) / PAGE.wide + .5, chars[i].start, chars[i].end]); x += l;
      }
      return out;
    });
  }, 1));
  return s;
});

// ---- whose song it is: written down the right margin, as on a sheet of verse
const margin = raw(kit.canvas(256, 512, (g) => {
  g.fillStyle = "#fff"; g.textBaseline = "middle";
  const column = (text, x, size, y0, y1 = 440) => {
    const chars = [...text], cjk = /[\u2e80-\u9fff\uf900-\ufaff]/.test(text), room = y1 - y0, k = cjk ? min(size, room / chars.length) : size;
    g.font = `700 ${k}px ${HAND}`; g.textAlign = cjk ? "center" : "left";
    if (cjk) chars.forEach((c, i) => { g.save(); g.translate(x, y0 + (i + .5) * k); if (/[a-z0-9()（）\-ー~〜]/i.test(c)) g.rotate(PI / 2); g.fillText(c, 0, 0); g.restore(); });
    else { const q = min(1, room / g.measureText(text).width); g.save(); g.translate(x, y0); g.rotate(PI / 2); g.scale(q, max(q, .7)); g.fillText(text, 0, 0); g.restore(); }
  };
  const all = [...(song.title || " ")], n = all.length, gaps = all.map((c, i) => i).filter((i) => all[i] === " "), long = n > (/[\u2e80-\u9fff]/.test(song.title) ? 7 : 13);
  const cut = long ? gaps.sort((a, b) => abs(a - n / 2) - abs(b - n / 2))[0] || ceil(n / 2) : n;
  column(all.slice(0, cut).join(""), long ? 188 : 176, 88, 6, long ? 380 : 440); if (long) column(all.slice(cut).join("").trim(), 108, 80, 6);
  column(song.artist || " ", long ? 30 : 72, long ? 52 : 64, 74);
}, 1));

// ---- the hills at the end of the field, drawn once
const FAR = { x: -130, y: 132, w: 520, h: 86, k: 3 };
const far = raw(kit.canvas(FAR.w * FAR.k, FAR.h * FAR.k, (g, w, h) => {
  const Y = (y) => h - (y - FAR.y) * FAR.k, X = (x) => (x - FAR.x) * FAR.k;
  const ridge = (points, tone, press, slant, many, step) => {
    const at = (x) => { let i = 0; while (i < points.length - 2 && x > points[i + 1][0]) i++; const [a, b] = [points[i], points[i + 1]], f = clamp((x - a[0]) / (b[0] - a[0])), e = f * f * (3 - 2 * f); return lerp(a[1], b[1], e) + 1.1 * wobble(x / 7, step) + .5 * wobble(x / 2.6, step + 1); };
    const top = []; for (let x = points[0][0]; x <= points[points.length - 1][0]; x += 1.5) top.push([X(x), Y(at(x))]);
    g.beginPath(); g.moveTo(top[0][0], h); for (const p of top) g.lineTo(p[0], p[1]); g.lineTo(top[top.length - 1][0], h); g.closePath(); g.fillStyle = skin(tone); g.fill();
    g.save(); g.clip();
    for (let i = 0; i < many; i++) {
      const x = chance(points[0][0], points[points.length - 1][0]), deep = chance() ** 1.3 * 36, fold = .5 + .5 * wobble(x / 15 + deep * .045 * slant, step + 3); if (fold < .42 + .35 * chance()) continue;
      const lean = clamp((at(x + 3) - at(x - 3)) / 6, -.9, .9), l = chance(3, 8) * (.6 + fold * .7), y0 = at(x) - deep, dx = -Math.sign(lean || slant) * (.35 + abs(lean) * .6) * l;
      stroke(g, curve([X(x), Y(y0)], [X(x + dx * .4), Y(y0 - l * .35)], [X(x + dx), Y(y0 - l * .75)], 5), chance(1.5, 4.2), press * chance(.35, 1.0) * fold * 1.25, tone);
    }
    g.restore();
    for (let i = 0; i + 12 < top.length; i += 9) stroke(g, top.slice(i, i + chance(10, 14)), chance(1.6, 2.8), press * chance(1.1, 1.9), tone);
  };
  ridge([[-130, 150], [-60, 166], [-10, 180], [30, 174], [74, 180], [122, 186], [172, 196], [226, 206], [268, 192], [318, 164], [372, 140], [392, 134]], .24, .46, .55, 2300, 1);
  ridge([[-130, 136], [-70, 146], [-20, 158], [40, 160], [90, 152], [140, 150], [190, 158], [250, 172], [300, 162], [350, 144], [392, 136]], .42, .62, -.5, 2300, 5);
  // woods at the foot of the hills: a few groves, dark against them
  const groves = [[-72, 24, 9], [-20, 16, 6], [34, 30, 8], [96, 14, 5], [172, 20, 7], [214, 34, 12], [280, 22, 8], [330, 26, 7]];
  for (const [gx, gw, gh] of groves) for (let i = 0; i < gw * 1.1; i++) {
    const u = chance(-1, 1), x = gx + u * gw, r = gh * chance(.35, .62) * (1.1 - .6 * u * u), b = 139 + chance() * gh * (1 - u * u) * .8;
    g.beginPath(); for (let a = 0; a < 7; a += .6) g.lineTo(X(x + cos(a) * r * chance(.86, 1.1)), Y(b + r * .6 + sin(a) * r * chance(.8, 1.05))); g.closePath(); g.fillStyle = skin(.85); g.fill();
    for (let j = 0; j < 16; j++) { const a = chance(-1.9, 1.2), q = sqrt(chance()) * r, px = x + cos(a) * q, py = b + r * .6 + sin(a) * q; stroke(g, curve([X(px - 1.1), Y(py - .5)], [X(px), Y(py + .6)], [X(px + 1.1), Y(py - .3)], 3), 2.4, chance(.5, .95), .85); }
    stroke(g, curve([X(x - r), Y(b + r * .7)], [X(x - r * .2), Y(b + r * 1.9)], [X(x + r), Y(b + r * .8)], 6), 2.0, .7, .85);
  }
}, 1));

// ---- where the paint will run: each stream's strength and colour, and where it leaves the sheet
const strong = list(30, (i) => { const h = hash(i * 3.3 + 2); return h < .3 ? 0 : .25 + .75 * hash(i * 1.9 + 7); }), hues = strong.map((_, i) => hash(i * 5.7 + 1));
const table = (list) => `array<f32, 30>(${list.map((v) => v.toFixed(2)).join(", ")})`;
const STREAMS = `
  fn stream(k: f32) -> f32 { var a = ${table(strong)}; return a[i32(clamp(k + 18.0, .0, 29.0))]; }
  fn hueOf(k: f32) -> f32 { var a = ${table(hues)}; return a[i32(clamp(k + 18.0, .0, 29.0))]; }
  fn paint3(h: f32) -> vec3f { return mix(mix(vec3f(.54, .72, .36), vec3f(.24, .62, .54), ramp(.08, .4, h)), vec3f(.24, .62, .67), ramp(.5, .95, h)); }
  /** the pigment at a place on the ground: how much, its colour, how dry the brush ran */
  fn pigment(g: vec2f) -> vec3f {
  let bk = noise(g * vec2f(1.5, .75) + vec2f(2.0, .0)); let back1 = .3 * exp(-pow((bk - .52) / .016, 2.0)) - .24 * ramp(.52, .66, bk);
  return vec3f(.12 + .62 * noise(g * vec2f(1.1, .5) + 4.0) + back1, .85 * (noise(g * vec2f(1.3, .8) + 30.0) - .5), noise(g * vec2f(7.0, 1.1) + vec2f(.0, 3.0)));
  }
  /** Runs of paint down the page: they swell, break off, and join where two of them touch. How deep one is in them (in rows), their colour. */
  fn runs(at: f32, s: f32, full: f32) -> vec2f {
  let k0 = floor(at); var d = -9.0; var hue = .0; var sum = .0001; let free = ramp(6.3, 7.3, s);
  for (var i = -1; i <= 1; i++) {
    let k = k0 + f32(i); let str = stream(k); let mid = .5 + .2 * sin(s * 1.7 + k * 2.3) + .09 * sin(s * 4.1 + k);
    let v = mix(.62, noise(vec2f(s * 1.25 + k * 7.0, k * 3.1)), free); let gap = ramp(.34, .16, noise(vec2f(s * 1.9 + k * 5.0, 8.0))) * free;
    let w = select(.5 * (full - .95), .05 + .44 * str, str > .0) * (.18 + 1.45 * v) * full - .34 * gap;
    let e = w - abs(at - k - mid); let much = exp(clamp(e * 13.0, -12.0, 6.0)); hue += much * hueOf(k); sum += much; d = -smin(-d, -e, .2);
  }
  return vec2f(d, hue / sum);
  }`;
const mouths = strong.flatMap((v, i) => {
  if (!v) return [];
  const k = i - 18; let last = null;
  for (let s = 9; s > 4; s -= .02) { const p = seen((k + 1 + .2 * sin(s * 1.7 + k * 2.3) + .09 * sin(s * 4.1 + k)) * ROW + sway(s), s); if (!inside(p[0], p[1])) return last && last[0] < 346 && last[0] > -425 ? [[...last, v, hues[i]]] : []; last = [p[0], p[1]]; }
  return [];
});

// ---- the sheets of paper, torn off together, with what is drawn flat on the uppermost
const LINE = { a: [-300, -158], b: [186, -178] };
const PEN = { l: 236, turn: -.205, w: 272, h: 48, k: 5, x0: 14, bed: { tip: [86, -190], turn: -.046 } };
const sheet = kit.shade(flat, `
  ${SPACE} ${CRAFT} ${FIELD}
  ${STREAMS}
  fn tear(p: vec2f) -> f32 { return tex.map((p + vec2f(480.0, 270.0)) / vec2f(960.0, 540.0)).r; }
  const CURL = vec4f(382.0, -160.0, .83, -.5577); const ROLL = 12.0;
  fn paint(p: vec2f, uv: vec2f) -> vec4f {
  let n1 = noise(p * .45) - .5; let n2 = noise(p * 1.15) - .5;
  let gr = tex.grain(p / 236.0); let hill = gr.r;
  let size1 = clamp((HY + 30.0 - p.y) / 330.0, .3, 1.0); let frayed = (n1 * 2.4 + n2 * 1.6) * size1; let cx = dot(p - CURL.xy, CURL.zw); let d = max(tear(p) + frayed, cx - ROLL * .6);
  let G = toGround(p); let u1 = G.x - sway(G.y); let s = G.y; let Z = G.z; let mpp = Z / F;
  // the paper, a little buckled, lit from the upper left
  let bq = p * vec2f(.0065, .011) + 3.0; let buckle = noise(bq) - noise(bq + vec2f(.12, -.14));
  let coat = u.sheet * (.985 + .55 * buckle) * (.985 + .03 * (gr.g - .5) * 2.0);
  var c = coat;

  // ---- washes, laid before the pencil
  let field = ramp(-58.0, -34.0, p.y + 20.0 * (noise(vec2f(p.x * .03, 2.0)) - .5));
  let way = ramp(-1.2, -.95, u1) * ramp(1.4, .9, u1); let g0 = vec2f(u1, s + u.run); let laneAt = (u1 - ${ROW / 2}) / ${ROW}; let lane = abs(fract(laneAt + .5) - .5);
  let bed = .82 + .4 * (1.0 - hill); let gold = ramp(-2.0, 3.0, u.ripe - s);
  let fresh = ramp(u.made + .6, u.made - 1.6, s + 1.2 * (noise(vec2f(u1 * .9, 3.0)) - .5)); let bl = blooms(vec2f(u1, s), u.bloom.x, u.bloom.y, g0) - 3.2 * ramp(-34.0, -66.0, p.y + 9.0 * (noise(vec2f(u1 * .8, 6.0)) - .5)); let inBl = ramp(.0, .07, bl); let bw = inBl * (.5 + .55 * exp(-bl * bl / .012) + .25 * ramp(1.4, .0, bl)); let cutG = mown(g0, u.reaped) * gold;
  let ends = ramp(-76.0, -22.0, p.y) * ramp(${EYE.y - 34}.0, ${EYE.y - 36}.0, p.y);
  let ripeG = patchy(g0); let goldG = mix(mix(vec3f(.8, .82, .46), vec3f(.93, .8, .48), ramp(.36, .46, ripeG)), vec3f(.88, .7, .4), ramp(.55, .66, ripeG));
  c = wash(c, mix(vec3f(.62, .8, .42), goldG, gold), max(pool(g0, u.tint * ends * 1.02 - .18 * (1.0 - ends)), bw) * .55 * bed * (1.0 - way) * (1.0 - .45 * cutG));
  c = wash(c, vec3f(.9, .78, .6), max(pool(g0 * 1.7 + 50.0, u.tint * .9 * ends - .18 * (1.0 - ends)), bw) * .55 * bed * way);
  // ---- the words: where their strokes are, and how far they are sung
  var inkW = .0; var dent = .0; var eased = .0;
  for (var i = 0; i < 2; i++) {
    var w = u.w0; if (i == 1) { w = u.w1; } // seen from, to; pencil 0-1; sung to
    let t = vec2f(((p.x - 44.0) * Z / F - u.wx) / ${PAGE.wide} + .5, (s - 7.62) / ${PAGE.span} + .5);
    if (w.z > .001 && t.x > .0 && t.x < 1.0 && t.y > .0 && t.y < 1.0) {
      let e = vec2f(.0011, -.0062); var a = .0; var b = .0; var soft1 = .0;
      if (i == 0) { a = tex.word0(t).r; b = tex.word0(t + e).r; soft1 = tex.word0(t, 3.6).r; } else { a = tex.word1(t).r; b = tex.word1(t + e).r; soft1 = tex.word1(t, 3.6).r; }
      let two = w.w >= 10.0; let row = f32(t.y < .64); // two rows: 10 + row + part
      let done = select(step(t.x, w.w), select(step(row + t.x, w.w - 10.0), 1.0, w.w - 10.0 >= row + 1.0), two);
      // rubbed out to and fro, and written on where it is clean
      let xe = t.x + .03 * (abs(fract(t.y * 4.0) * 2.0 - 1.0) - .5) + .012 * (hill - .5); let seen1 = ramp(w.x - .004, w.x + .004, xe) * ramp(w.y + .004, w.y - .004, xe) * w.z;
      let ink1 = ramp(.24, .74, a + (hill - .5) * .42);
      inkW = max(inkW, seen1 * mix(ink1 * (.43 + .22 * ramp(.1, .75, hill)), ink1 * (.8 + .18 * hill), done));
      dent = max(dent, saturate(b - a) * done * seen1); eased = max(eased, ramp(.02, .4, soft1) * seen1);
    }
  }

  // ---- water: it stands between the rows, and runs down the page as wet paint does
  let quiet = ramp(340.0, 362.0, p.x - .1 * (p.y + 90.0)) * (1.0 - field);
  let bend = 1.0 / sqrt(1.0 + pow((sway(s + .3) - sway(s - .3)) / .6, 2.0));
  let lk = floor(laneAt); let pos = fract(laneAt) - .5; // -.5 and .5 are the rows
  let wetHere = max(max(u.wet, .92 * inBl), step(.5, u.shine) * .1); let open1 = mix(.03, .43, wetHere) * (1.0 - .6 * cutG) + .09 * (noise(vec2f(s * 1.1 + u.run, lk * 5.0)) - .5); // half the water's width
  let run1 = runs(laneAt, s, u.full);
  let shore = mix(run1.x - .9 * quiet, open1 - abs(pos), field) * ${ROW} / mpp * mix(bend, .9, field) + (1.0 - field) * (5.0 * (noise(p * .11) - .5) + 1.6 * (hill - .5)); let head = (s - mix(u.flood, 6.0, inBl) - 2.6 * noise(vec2f(lk * 3.7, 2.0))) * F * EYE / (Z * Z);
  let wd = smin(shore, head, 14.0); let onway = way * field;
  let water = ramp(-.5, .6, wd) * step(.02, max(wetHere, u.dye)) * ramp(${EYE.y - 34}.0, ${EYE.y - 40}.0, p.y) * (1.0 - onway);
  let lap1 = noise(vec2f(p.x * .026 + lk * 3.0, p.y * .34 * (.45 + .55 * Z / 9.0) + u.clock * .35)); let glint = ramp(.62 - .10 * u.shine, .7 - .10 * u.shine, lap1) * ramp(.35, .55, noise(vec2f(u1 * .35, (s + u.run) * .14))) * field;
  let mirrored = ramp(.5, 6.0, wd) * ramp(11.0, 5.0, wd) * noise(vec2f(p.x * .75, p.y * .05)) * field * ramp(.35, .7, noise(vec2f(u1 * .9, 12.0 + (s + u.run) * .3)));
  // pigment: at the rim, in pools and back runs, down in the paper's tooth; dry where the brush ran out
  let rimP = exp(-pow((wd - 1.0) / .9, 2.0)) * (.25 + 1.05 * noise(p * .045 + 7.0)) + .34 * exp(-max(wd, .0) / 5.0);
  var pg = vec3f(.0); if (field < .98) { pg = pigment(vec2f(u1, s)); } if (field > .02) { pg = mix(pg, pigment(g0), field); }
  let tooth = .66 + .68 * (1.0 - hill) * (.5 + noise(p * .21)); let dry = ramp(.8, .92, pg.z * .8 + hill * .36) * ramp(1.5, 6.0, wd);
  let much = max(pg.x + .3 * ramp(-138.0, -190.0, p.y), .05) * mix(.92, .85, field) + rimP;
  let hue = saturate(mix(run1.y, .62, field) + pg.y);
  c = mix(c, wash(wash(coat, paint3(hue), much * mix(u.dye, 1.0, field) * tooth * (1.0 - .95 * max(glint * .95, dry * mix(1.0, .35, field))) * (1.0 - .72 * eased)), vec3f(.3, .56, .38), mirrored * .62), water);

  // ---- the hills
  let hp = (p - vec2f(${FAR.x}.0, ${FAR.y}.0)) / vec2f(${FAR.w}.0, ${FAR.h}.0);
  let hh = tex.far(vec2f(saturate(hp.x), saturate(hp.y))) * step(.002, hp.y) * step(.0, hp.x) * step(hp.x, 1.0);
  let hills = hh.a * ramp(${EYE.y - 40}.0, ${EYE.y - 34}.0, p.y); let drawnH = ramp(-.06, .02, u.sketch * 1.1 - hp.x + .1 * (noise(p * .06) - .5));
  let mist1 = noise(p * vec2f(.022, .05) + 20.0); c = wash(c, mix(vec3f(.36, .6, .66), vec3f(.42, .66, .46), ramp(.3, .6, hh.g + .25 * (mist1 - .5))), hh.g * hills * u.tint * (.75 + .5 * (1.0 - hill)) * (.55 + .9 * mist1));

  // ---- ruled lines: the page's own, and further on the rows of the field
  let k = round((u1 - ${ROW / 2}) / ${ROW}); let off = abs(u1 - ${ROW / 2} - k * ${ROW} + .01 * (noise(vec2f(s * 1.1, k * 3.0)) - .5)) * bend / mpp;
  let swellL = .7 + .4 * noise(vec2f(k * 7.0, s * .8));
  let gone = ramp(${EYE.y - 34}.0, ${EYE.y - 44}.0, p.y);
  var g = lead(ramp(1.15, .45, off) * swellL * mix(.5, .8, field) * ramp(3.0, 7.0, ${ROW} / mpp) * (1.0 - way * field) * (1.0 - quiet), hill);
  // the two edges of the path, gone over twice
  let e1 = abs(abs(u1 - .0) - .86 + .05 * (noise(vec2f(s * .9, 3.0 * sign(u1))) - .5)) * bend / mpp;
  g = max(g, lead(ramp(1.4, .5, e1) * (.45 + .4 * noise(vec2f(s * 1.3, 7.0))) * field * mix(.45, 1.0, fresh), hill));
  // stones and ruts on it
  let rut = noise(vec2f(u1 * 9.0, (s + u.run) * .9)) * noise(vec2f(u1 * 21.0 + 5.0, (s + u.run) * 2.6));
  g = max(g, lead(ramp(.36, .62, rut) * .45 * way * field * fresh, hill));
  // the ground between the rows lies in the shade of the plants
  let hatch = noise(vec2f((p.x + p.y * .9) * .42, (p.y - p.x * .6) * .05)); 
  g = max(g, lead((.22 + .5 * hatch) * ramp(.34, .06, lane) * field * fresh * (1.0 - way) * (1.0 - .55 * water), hill));
  g = g * gone;
  g = max(g, lead(hh.r, hill) * hills * mix(.12, 1.0, drawnH));

  g = max(g, inkW); c = c + vec3f(.05, .048, .04) * dent; // pressed in: the lower right side of a stroke catches the light

  let mt = (p.y + 132.0) / 82.0; let mx = (p.x - 400.0) / 41.0; let onm = step(.0, mt) * step(mt, 1.0) * step(abs(mx), .5);
  g = max(g, lead(ramp(.25, .7, tex.margin(vec2f(saturate(mx + .5), saturate(mt)), .6).r) * .92, hill * .8 + .2) * onm);

  // ---- the line that is being drawn: how much of the song
  let la = vec2f(${LINE.a[0]}.0, ${LINE.a[1]}.0); let lb = vec2f(${LINE.b[0]}.0, ${LINE.b[1]}.0); let dir = normalize(lb - la); let q = vec2f(dot(p - la, dir), dot(p - la, vec2f(-dir.y, dir.x))); let long = distance(la, lb);
  let shake = .9 * (noise(vec2f(q.x * .035, 1.0)) - .5) * ramp(.0, 14.0, abs(q.x - long * u.line.x)); let again = q.y + 1.5 - .01 * q.x + .8 * (noise(vec2f(q.x * .06, 9.0)) - .5);
  let past = step(q.x, long * u.line.x); let span1 = step(.0, q.x) * step(q.x, long);
  let mainL = ramp(1.35 + .5 * u.line.w, .35, abs(q.y + shake)) * (.86 + .14 * noise(vec2f(q.x * .11, 6.0)));
  let second = ramp(.95, .2, abs(again)) * .55 * ramp(.3, .55, noise(vec2f(q.x * .025, 4.0)));
  g = max(g, span1 * mix(lead(mainL * (.46 + .3 * u.line.w), hill), max(lead(mainL * 1.0, hill * .5 + .5), lead(second, hill)), past));

  // where one points on it, and the loop at its end
  g = max(g, lead(ramp(1.1, .3, abs(q.x - long * u.line.z + .12 * q.y)) * ramp(8.0, 5.0, abs(q.y)) * .85 * u.line.w, hill));
  if (u.line.y > .0 && abs(p.x - lb.x - 17.0) < 32.0 && abs(p.y - lb.y - 5.0) < 14.0) { var dl = 99.0; var o1 = lb; for (var i = 1; i <= 20; i++) { let w1 = min(f32(i) / 20.0, u.line.y); let o2 = lb + vec2f(34.0 * w1 + 9.0 * sin(w1 * TAU), 4.5 * (1.0 - cos(w1 * TAU)) + 1.5 * w1); dl = min(dl, sdSegment(p, o1, o2)); o1 = o2; } g = max(g, lead(ramp(1.35, .35, dl), hill * .5 + .5)); }

  let shineG = .05 * pow(saturate(.5 + buckle * 3.0), 3.0);
  c = mix(c, LEAD + shineG, saturate(g));
  // the pencil's shadow: it begins at the point, where they touch
  let r = rot(p - u.tip.xy, -u.tip.z); let cone = saturate(r.x / 47.0); let away = u.tip.w * (.6 + r.x * .04) * ramp(.0, 8.0, r.x);
  let ds0 = max(abs(r.y + away + 1.5 * cone) - 11.6 * cone * (1.0 + .0011 * r.x) - .3, r.x - ${PEN.l}.0) + 1.2 * (noise(p * .16) - .5); let inS = ramp(.6, -.6, ds0) * step(.0, r.x);
  let hatS = ramp(.62, .28, abs(fract((p.x * .5 + p.y * .87) * .33 + .3 * noise(p * .05)) - .5) * 2.0);
  c = mix(wash(c, vec3f(.65, .63, .62), .55 * inS), LEAD, saturate(lead(hatS * .74 * inS, hill) * .9));

  // ---- the tear: the soft white core of the sheet
  let ragged = noise(p * .035 + 9.0); let bare = (1.6 + 9.0 * ragged * ragged + 2.4 * noise(p * .22)) * size1;
  let core = ramp(-bare - .6, -bare + .6, d + n2 * size1); let fibre = noise(vec2f(dot(p, vec2f(.8, .6)) * .45, dot(p, vec2f(-.6, .8)) * 1.7));
  c = mix(c, u.sheet * (.965 + .06 * fibre) * (.96 + .08 * (gr.g - .5) * 2.0), core);
  c = c * (1.0 - .13 * ramp(1.5, .0, abs(d + n2 + bare + .9)) * step(.2, 1.0 - core));
  c = c * (1.0 + .05 * ramp(-2.4, -.8, d));
  var o = vec4f(c, inside(d));

  // ---- and the sheets below it, each torn a little differently
  let deep = 3.3 * clamp((HY - p.y) / 366.0, .18, 1.0); var under = vec4f(.0); var above = array<f32, 6>(d, .0, .0, .0, .0, .0);
  for (var i = 1; i < 6; i++) { let fi = f32(i); let q1 = p + vec2f(-.35 * deep * fi, deep * fi); above[i] = tear(q1) + (noise(p * .05 + fi * 17.0) - .62) * 7.0 * clamp(deep / 3.3, .3, 1.0) + (noise(p * .42 + fi * 9.0) - .5) * 2.6; }
  for (var i = 5; i > 0; i--) {
    let di = above[i]; let up = above[i - 1]; let fi = f32(i);
    let fib = noise(vec2f(p.x * .55 + fi * 7.0, p.y * 1.3)); let tone = u.sheet * mix(vec3f(1.0), vec3f(.955, .945, .93), step(.5, fract(fi * .5)));
    var lay = tone * (.9 + .09 * fib) * mix(.56, 1.0, ramp(-.5, 5.5, up)) * (1.0 - .035 * fi);
    lay = mix(lay, tone * 1.02, ramp(-1.7, -.5, di) * .5) * (1.0 - .32 * ramp(-.7, .6, di));
    under = over(under, vec4f(lay, inside(di)));
  }
  o = over(under, o); o = vec4f(mix(o.rgb, wash(o.rgb, vec3f(.65, .63, .62), .75), inS * ramp(-1.5, 1.0, d)), o.a);
  // the corner that has curled up: its back, rolled over the page, and the shadow it throws
  let turnA = asin(clamp(cx / ROLL, -1.0, 1.0)); let arc = select(ROLL * PI - cx, ROLL * (PI - turnA), cx > .0); let back = p + CURL.zw * (arc - cx); let db = max(tear(back) + frayed, cx - ROLL);
  let ps = p + vec2f(-4.0, 5.0); let cs = dot(ps - CURL.xy, CURL.zw); let ds1 = max(tear(ps + CURL.zw * (ROLL * PI - 2.0 * cs)), cs - ROLL);
  o = vec4f(o.rgb * (1.0 - .34 * ramp(5.0, -4.0, ds1) * step(cx, ROLL * 2.6)), o.a);
  let round1 = clamp(cx / ROLL, -1.0, 1.0); var leafC = u.sheet * (.985 - .4 * ramp(-.1, 1.0, round1) + .03 * ramp(-1.0, .0, round1)) * (.985 + .05 * (gr.g - .5)) * vec3f(.985, .98, .965);
  leafC = mix(leafC, u.sheet * 1.02, ramp(-3.2, -1.0, db)); leafC = leafC * (1.0 - .22 * ramp(-.8, .5, db));
  return over(o, vec4f(leafC, inside(db)));
  }`, { textures: { map, grain, far, margin, word0: words[0].map, word1: words[1].map }, uniforms: { sheet: "#f8f2e5", tint: 0, ripe: -50, wet: 0, flood: 12, clock: 0, run: 0, line: [0, 0, 0, 0], tip: [0, 0, 0, 1], wx: -.2, full: 0, dye: 1, shine: 0, made: 99, reaped: 9e5, sketch: 1, bloom: [-1, .8], w0: [0, 1, 0, 0], w1: [0, 1, 0, 0] } });

// ---- where it runs over: down the torn sheets, then as a thread, then as drops
const falls = kit.shade(flat, `
  ${CRAFT} ${STREAMS}
  fn paint(p0: vec2f, uv: vec2f) -> vec4f {
  let p = p0 + vec2f(.0, -190.0); let gr = tex.grain(p / 236.0);
  var M = array<vec4f, ${mouths.length}>(${mouths.map((m) => `vec4f(${m.map((v) => v.toFixed(2)).join(", ")})`).join(", ")});
  var o = vec4f(.0);
  for (var i = 0; i < ${mouths.length}; i++) {
    let m = M[i]; let t = m.y + 4.0 - p.y; let wl = 3.0 + 17.0 * m.z; let x = p.x - m.x + 1.2 * noise(vec2f(p.y * .3, f32(i))); if (abs(x) > wl + 14.0 || t < -8.0) { continue; }
    let fi = f32(i); let begun = saturate((u.wet - .72 + .22 * m.z) / .24);
    // a film over the torn edges
    let film = max(abs(x) - wl * (1.0 - .012 * t), max(-t - 4.0, t - begun * (3.0 + 17.0 * noise(vec2f(x * .21 + fi * 5.0, 1.0)))));
    // it gathers into one thread or two
    var d = 99.0; var mid1 = .0; var fat = 1.0;
    for (var j = 0; j < 2; j++) {
      if (j == 1 && m.z < .62) { continue; }
      let h = hash22(vec2f(fi * 3.0 + 1.0, f32(j) * 7.0 + 2.0)); let c0 = (h.x - .5) * .7 * wl + select(-.42, .42, j == 1) * wl * step(.62, m.z);
      let long = begun * (26.0 + 52.0 * h.y * h.y + 12.0 * m.z); let k = saturate(t / 20.0); let w1 = mix(3.4, .85 + .75 * h.x, k * (2.0 - k)) * (.8 + .4 * noise(vec2f(fi * 7.0 + f32(j), p.y * .13 + u.clock * 2.4)));
      let mid = c0 + (.5 + .022 * t) * sin(p.y * .075 + u.clock * 2.1 + fi * 2.0 + f32(j)) - 1.5 * k;
      let thread = max(abs(x - mid) - w1, max(-t, t - long)); let bead = length(vec2f(x - mid, (t - long) * select(.55, 1.0, t > long))) - (1.5 + 1.2 * h.x);
      let ph = fract(u.clock * (.75 + .3 * h.y) + h.x * 5.0); let q = vec2f(x - mid, t - long - 4.0 - 60.0 * ph * ph); let free = length(q * vec2f(1.0, select(.5, 1.0, q.y > .0))) - 1.7;
      let e = min(min(thread, bead), free) + 99.0 * step(begun, .05); if (e < d) { d = e; mid1 = mid; fat = w1; }
    }
    let a1 = inside(film) * step(.05, begun); let a2 = inside(d); let side = clamp((x - mid1) / max(fat, 1.0), -1.0, 1.0);
    let runny = noise(vec2f(p.x * .5, p.y * .07 + u.clock * 2.5));
    let brim = exp(-pow((film + .9) / 1.0, 2.0)); let dye = paint3(m.w); let c1 = wash(vec3f(.93, .92, .88), dye, .4 + .4 * brim + .35 * runny);
    var c2 = wash(vec3f(.965, .955, .92), dye, .22 + .75 * ramp(-.1, .9, side) + .15 * runny);
    c2 = mix(c2, vec3f(1.0, 1.0, .985), ramp(.55, .15, abs(side + .35)) * .8);
    let low = ramp(-265.0, -250.0, p.y);
    o = over(over(o, vec4f(c1, a1 * (.46 + .3 * brim) * ramp(-3.0, 3.5, t))), vec4f(c2, a2 * .92 * low * ramp(1.0, 7.0, t)));
  }
  return o;
  }`, { w: 900, h: 156, y: -190, textures: { grain }, uniforms: { wet: 0, clock: 0 } });
falls.renderOrder = 90;

// ---- the plants and poles: one drawing each, thousands of times, never the same twice
const standing = (() => {
  const n = plan.length, g = crowd(n, [-.5, 1, 0, .5, 1, 0, -.5, 0, 0, .5, 0, 0]);
  g.setAttribute("aSlot", new THREE.InstancedBufferAttribute(Float32Array.from(plan.flat()), 4));
  const code = `${EDGES} ${SPACE} ${CRAFT} ${FIELD}`;
  /** where a plant stands (stage px), px a metre there, and how much of it has grown */
  const place = T.wgslFn(`fn place(slot: vec4f, shift: f32, lap: f32) -> vec4f {
  let s = slot.x - shift; let id = slot.w + lap * ${PLANTS}.0; let h = dice2(vec2f(id * 1.7 + .3, slot.y * 5.3 + slot.z * 11.0));
  let kind = floor(slot.z + .001); let pole = f32(kind == 3.0 || kind == 5.0);
  let q = toStage(slot.y + sway(s) + (h.x - .5) * .16 * (1.0 - pole), s + (h.y - .5) * .12 * (1.0 - pole), .0);
  let e = edges(q.y); let px = F / q.z;
  var grown = ramp(4.0, 12.0, min(q.x - e.x, e.y - q.x) + 5.0 * (h.x - .5)) * step(5.4, s);
  let calm = select(-42.0, -20.0, kind == 1.0 || kind == 4.0) + 12.0 * (h.y - .5) + 16.0 * ramp(330.0, 356.0, q.x);
  grown = grown * mix(ramp(calm - 16.0, calm + 14.0, q.y), saturate((s - 6.9) / 1.8), pole) * ramp(${EYE.y - 34}.0, ${EYE.y - 40}.0, q.y);
  return vec4f(q.xy, px, grown);
  } ${code}`);
  /** its life: wind; 1 stubble, 2 a sheaf; how much is drawn; colour from a first drop (a pole: not too far off) */
  const state = T.wgslFn(`fn state(slot: vec4f, shift: f32, lap: f32, clock: f32, made: f32, reaped: f32, ripe: f32, bloom: vec2f) -> vec4f {
  let kind = floor(slot.z + .001); let s = slot.x - shift; let w = vec2f(slot.y, slot.x + lap * ${PERIOD}.0); let g = vec2f(slot.y, s); let id = slot.w + lap * ${PLANTS}.0;
  let lag = 2.4 * (dice(vec2f(floor(slot.y * 3.0), 4.0)) - .5) + .7 * dice(vec2f(id, slot.y)); let pole = kind == 3.0 || kind == 5.0;
  let done = saturate((made + select(select(.0, 1.2, kind == 1.0), 12.0, pole) - s + select(lag, .0, pole)) / select(1.5, 5.0, pole));
  let cut1 = mown(w, reaped) * step(s, ripe) * step(kind, .5); let row = floor(slot.y / ${ROW} + 40.0);
  return vec4f(gustAt(w, clock), cut1 * select(1.0, 2.0, id % 8.0 == .0 && row % 2.0 == .0), done, select(ramp(.0, .35, blooms(g, bloom.x, bloom.y, w)), ramp(40.0, 33.0, s), pole));
  }`);
  const corner = T.wgslFn(`fn corner(q: vec2f, slot: vec4f, at: vec4f, lap: f32, tall: f32, blossom: f32, life: vec4f, clock: f32) -> vec3f {
  let id = slot.w + lap * ${PLANTS}.0; let h = fract(sin(id * 12.9 + slot.y * 78.2) * 43758.5);
  var size = vec2f(.98, .98 * tall) * (.93 + .14 * h); let kind = floor(slot.z + .001);
  if (life.y == 1.0) { size = vec2f(.62, .22); } if (life.y == 2.0) { size = vec2f(1.3, 1.34) * (.95 + .12 * h); }
  if (kind == 1.0) { size = vec2f(1.48, 1.44) * (.9 + .2 * h); }
  if (kind == 2.0) { size = vec2f(.72, .6) * (.8 + .5 * h); }
  if (kind == 3.0 || kind == 5.0) { size = vec2f(1.8, 5.05); }
  if (kind == 4.0) { size = vec2f(.74) * (.8 + .45 * h) * ramp(.0, .12, blossom - fract(h * 13.7)) * select(1.0, ramp(36.0, 50.0, at.z), min(min(abs(slot.y - 1.22), abs(slot.y - 1.71)), abs(slot.y - 2.31)) < .01); }
  let flip = select(1.0, -1.0, h > .5 && kind < 2.5); let lift = select(select(-.05, .02, kind == 1.0), -.015, kind == 3.0 || kind == 5.0) * size.y + select(.0, fract(slot.z) * 1.45 - .25, kind == 4.0);
  let k = at.z * select(1.0, step(.45, at.w), kind == 1.0 || kind == 4.0) * select(at.w, step(.02, at.w), kind == 3.0 || kind == 5.0);
  let lean = (.045 * sin(clock * 2.1 + h * 6.3 + slot.y) + .34 * life.x) * select(select(.0, .05, kind == 1.0), select(1.0, .12, life.y > .5), kind == .0 || kind == 2.0) * size.y;
  return vec3f(at.x + (q.x * size.x * flip + q.y * lean) * k, at.y + (q.y * size.y + lift) * k * select(1.0, -1.0, kind == 5.0), .0);
  }`);
  const tile = T.wgslFn(`fn tile(q: vec2f, slot: vec4f, at: vec4f, lap: f32, shift: f32, ripe: f32, life: vec4f) -> vec2f {
  let id = slot.w + lap * ${PLANTS}.0; let v = floor(8.0 * fract(sin(id * 7.3 + slot.y * 31.7) * 9341.3)); let kind = floor(slot.z + .001);
  let ear = step(slot.x - shift + 3.0 * fract(sin(id * 3.1 + slot.y) * 731.7), ripe) * step(life.y, .5);
  let v2 = v % 2.0; var c = pick(v, vec2f(.0, ear * 256.0), vec2f(ear * 1024.0, 768.0), vec2f(ear * 512.0, 1024.0), at.z);
  if (life.y == 2.0) { c = pick(v2, vec2f(512.0, 1088.0), vec2f(512.0, 1344.0), vec2f(768.0, 1344.0), at.z); }
  if (kind == 1.0) { c = pick(v % 4.0, vec2f(.0, 512.0), vec2f(.0, 896.0), vec2f(1024.0), at.z); }
  if (kind == 2.0) { c = pick(v2, vec2f(1024.0, 512.0), vec2f(512.0, 896.0), vec2f(896.0, 1344.0), at.z); }
  if (kind == 4.0) { c = pick(v2, vec2f(1536.0, 512.0), vec2f(1024.0, 896.0), vec2f(1536.0, 1024.0), at.z); }
  var o = c.xy; var size = c.zz;
  if (kind == 3.0 || kind == 5.0) { o = vec2f(.0, 1088.0); size = vec2f(320.0, 896.0); if (at.z < 34.0) { o = vec2f(320.0, 1088.0); size = vec2f(128.0, 358.0); } if (at.z < 15.0) { o = vec2f(448.0, 1088.0); size = vec2f(64.0, 180.0); } }
  let t = o + vec2f(q.x + .5, 1.0 - q.y) * size;
  return vec2f(t.x, ${ATLAS}.0 - t.y) / ${ATLAS}.0;
  }
  /** the drawing for near, for the middle or for far off: its corner and size on the sheet */
  fn pick(v: f32, a: vec2f, b: vec2f, c: vec2f, px: f32) -> vec3f { if (px > 33.0) { return vec3f(a.x + v * 256.0, a.y, 256.0); } if (px > 15.0) { return vec3f(b.x + v * 128.0, b.y, 128.0); } return vec3f(c.x + v * 64.0, c.y, 64.0); }`);
  const slot = T.attribute("aSlot", "vec4"), at = place({ slot, shift, lap }), q = T.positionGeometry.xy, life = state({ slot, shift, lap, clock, made, reaped, ripe, bloom }), pos = corner({ q, slot, at, lap, tall, blossom, life, clock });
  const m = plain();
  m.positionNode = pos;
  const pic = T.texture(atlas), gr = T.texture(grain);
  m.fragmentNode = T.wgslFn(`fn drawn(p: vec2f, uv: vec2f, at: vec4f, slot: vec4f, life: vec4f, shine: f32, tint: f32, ripe: f32, wet: f32, clock: f32, tall: f32, shift: f32, lap: f32, atlas: texture_2d<f32>, sm: sampler, grain: texture_2d<f32>, sg: sampler) -> vec4f {
  let kind = floor(slot.z + .001); let s = slot.x - shift; let far1 = ramp(9.0, 30.0, at.z);
  // the mirror of a pole trembles
  let ripple = select(.0, .01 * sin(p.y * .55 + clock * 2.2) + .006 * sin(p.y * .23 - clock * 1.4), kind == 5.0);
  let t = textureSample(atlas, sm, uv + vec2f(ripple, .0));
  // the grain goes with the plant, twice as coarse whenever it is twice as near
  let oct = log2(at.z / 74.0); let k = exp2(floor(oct + .5)); let q = (p - at.xy) / at.z * 74.0 * k; let hill = textureSample(grain, sg, q / 236.0 + slot.yw * .137).r;
  let still = textureSample(grain, sg, p / 236.0);
  let g0 = vec2f(slot.y + (p.x - at.x) / at.z, slot.x + lap * ${PERIOD}.0); let up = (p.y - at.y) / at.z;
  let broad = blur1(g0 * vec2f(.16, .11) + 4.0);
  var weight = mix(.62, 1.12, broad) * mix(1.12, .62, ramp(.15, .75, up / max(tall, .2))) * mix(.72, 1.0, far1);
  weight = select(weight, 1.0, kind == 3.0); weight = select(weight, mix(.8, 1.06, ramp(9.0, 16.0, at.z)), kind == 1.0); weight = select(weight, 1.0, kind == 4.0);
  let g = lead(t.r * weight, hill) * select(ramp(.0, .5, at.w + t.r * .5 - .3), 1.0, kind == 3.0) * (1.0 - .35 * life.x * step(kind, .5));
  var c = vec3f(.973, .949, .898) * (.985 + .03 * (still.g - .5) * 2.0);
  // colour
  let gold = ramp(-2.0, 3.0, ripe - s); let bed = (.8 + .45 * (1.0 - hill)) * select(ramp(.1, .8, at.w), 1.0, kind == 3.0);
  let row = mix(.72, 1.22, fract(sin(slot.y * 12.9) * 437.5)); let lie = max(pool(g0 + vec2f(.0, up * .8), tint), life.w * step(kind, 2.5)) * bed * select(1.0, row, kind == .0); let warm = blur1(g0 * vec2f(.5, .23) + 11.0);
  if (kind == .0) {
    let rp = patchy(vec2f(slot.y, g0.y)); let crest = life.x * ramp(.15, .7, up / max(tall, .2)); let thin = 1.0 - .52 * crest;
    let straw = mix(mix(vec3f(.66, .76, .36), vec3f(.92, .78, .42), ramp(.36, .46, rp)), vec3f(.86, .68, .38), ramp(.55, .66, rp));
    let ears = mix(mix(vec3f(.8, .8, .36), vec3f(.95, .74, .27), ramp(.36, .46, rp)), vec3f(.88, .63, .27), ramp(.55, .66, rp));
    c = wash(c, mix(mix(vec3f(.4, .68, .24), vec3f(.6, .76, .22), warm), straw, max(gold, min(life.y, 1.0))), t.g * (1.22 - .5 * ramp(.1, .8, up / max(tall, .2))) * lie * mix(1.35, .95, gold) * thin);
    c = wash(c, select(ears, vec3f(.93, .76, .34), life.y > 1.5), t.b * max(lie, gold * bed * row) * mix(.62, 1.12, broad) * mix(.8, 1.25, ramp(.3, .7, rp)) * thin);
  }
  if (kind == 1.0) { c = wash(c, mix(vec3f(.14, .44, .26), vec3f(.3, .55, .2), warm), t.g * max(pool(g0 * 1.3 + 31.0, saturate(tint * 1.25)), life.w) * bed * 1.15); }
  if (kind == 2.0) { c = wash(c, vec3f(.5, .7, .26), t.g * lie); }
  if (kind == 3.0) { c = wash(c, vec3f(.66, .54, .44), (.5 + .8 * t.r) * ramp(.1, .7, tint) * bed); }
  if (kind == 4.0) { c = c * 1.025; c = wash(c, vec3f(.96, .74, .2), t.b * ramp(.05, .3, tint) * 1.2); }
  c = mix(c, LEAD, saturate(g));
  // after the rain: small hard lights, each for a moment, where a drop hangs
  let cell = floor(q / 5.0); let lamp = dice(cell + slot.yw * 7.0); let on1 = ramp(.90, .97, lamp) * ramp(.35, .8, sin(clock * 1.7 + lamp * 90.0)); let dot1 = length(fract(q / 5.0) - .5 - .25 * (vec2f(lamp, fract(lamp * 13.0)) - .5));
  c = mix(c, vec3f(1.0, 1.0, .985), shine * on1 * ramp(.34, .20, dot1) * f32(kind < 1.5) * step(.3, up));
  if (kind == 5.0) { let G = toGround(p); let gu = G.x - sway(G.y); let gap = ramp(.42, .6, blur1(vec2f(p.x * .05, p.y * .42 + clock * .6))); return vec4f(pow(vec3f(.17, .3, .31), vec3f(2.2)), t.a * wet * .62 * gap * ramp(-58.0, -40.0, p.y) * (1.0 - ramp(-1.3, -1.0, gu) * ramp(3.2, 2.9, gu))); }
  // drawn from the ground upwards; a pole that comes too near is rubbed out from the top, to and fro
  let high = select(select(select(max(tall, max(.3, .8 * life.y)), 1.3, kind == 1.0), 5.1, kind == 3.0), 2.0, kind == 4.0); let made1 = ramp(-.03, .08, life.z * 1.2 - up / high + .16 * (hill - .5) - .04);
  let lx = (p.x - at.x) / at.z; let rub = (1.0 - at.w) * 3.3; let yy = (up + .5 * lx) / 5.1; let e1 = .05 * (hill - .5);
  let lev = .42 * ramp(-.03, .03, rub - (1.0 - yy) + e1) + .34 * ramp(-.03, .03, rub - 1.0 - yy + e1) + .36 * ramp(-.03, .03, rub - 2.0 - (1.0 - yy) + e1);
  let streak = .62 * blur1(vec2f((lx + .05 * up) * 26.0, up * 1.1)) + .38 * hill; let rubbed = select(1.0, (1.0 - ramp(streak - .22, streak + .22, lev * 1.45 - .22)) * life.w, kind == 3.0);
  let foot = select(1.0, ramp(-.3, .3, (p.y + 52.0) / 34.0 + .9 * (hill - .5)), kind == 3.0);
  return vec4f(pow(max(c, vec3f(.0)), vec3f(2.2)), t.a * foot * made1 * rubbed);
  } ${CRAFT} ${SPACE} ${FIELD}`)({ p: T.varying(pos.xy), uv: T.varying(tile({ q, slot, at, lap, shift, ripe, life })), at: T.varying(at), slot: T.varying(slot), life: T.varying(life), shine, tint, ripe, wet, clock, tall, shift, lap, atlas: pic, sm: T.sampler(pic), grain: gr, sg: T.sampler(gr) });
  return add(g, m, 100);
})();

// ---- the wires from pole to pole, and out over the rim: a pale edge above, so that they are seen on a dark desk too
const WIRES = [[-.63, 4.79], [0, 4.8], [.63, 4.79], [-.43, 4.17], [.43, 4.17]], SPANS = 8, STEPS = 26;
const wires = (() => {
  const pos = [], index = [];
  for (let k = -1; k < SPANS - 1; k++) WIRES.forEach((w, i) => { for (let j = 0; j <= STEPS; j++) { const n = pos.length / 3; pos.push(k + j / STEPS, i, -1, k + j / STEPS, i, 1); if (j) index.push(n - 2, n - 1, n, n, n - 1, n + 1); } });
  const g = kit.keep(new THREE.BufferGeometry()); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index);
  const run = T.wgslFn(`fn run(q: vec3f, shift: f32, wind: f32) -> vec3f {
  let a = wireAt(q.x, q.y, shift, wind); let b = wireAt(q.x + .012, q.y, shift, wind);
  let way = normalize(b.xy - a.xy + vec2f(.0001, .0)); let n = vec2f(-way.y, way.x) * select(-1.0, 1.0, way.x >= .0);
  return vec3f(a.xy + n * q.z * (.55 + 5.5 / a.z), a.z);
  }
  fn wireAt(k: f32, i: f32, shift: f32, wind: f32) -> vec3f {
  var W = array<vec2f, 5>(${WIRES.map((w) => `vec2f(${w[0].toFixed(2)}, ${w[1].toFixed(2)})`).join(", ")}); let w = W[i32(i)];
  let n = floor(k); let f = k - n; let s0 = 5.6 + n * ${PERIOD}.0 - shift; let s1 = s0 + ${PERIOD}.0;
  let s = max(mix(s0, s1, f), 4.2); let x = ${POLES} + w.x + mix(sway(s0), sway(s1), f); let sag = 4.0 * f * (1.0 - f) * (.4 + .05 * i);
  return toStage(x + sag * wind * .25, s, w.y - sag);
  } ${SPACE}`);
  const at = run({ q: T.positionGeometry, shift, wind: T.float(0) }), m = plain();
  m.positionNode = T.vec3(at.xy, 0);
  m.fragmentNode = T.wgslFn(`fn wire(v: vec3f, side: f32, k: f32, shift: f32, made: f32) -> vec4f {
  let n = floor(k); let s0 = 5.6 + n * 9.0 - shift; let f = k - n; let held = smoothstep(8.0, 8.5, s0 + 9.0) * mix(smoothstep(.04, .55, f), 1.0, max(smoothstep(8.0, 8.5, s0), 1.0 - smoothstep(3.4, 4.4, s0))) * smoothstep(made + 14.0, made + 9.0, s0 + 9.0 * f);
  let w = .55 + 5.5 / v.z; let aa = saturate((1.0 - abs(side)) * w * 1.6);
  let c = mix(vec3f(.06, .062, .074), vec3f(.8, .77, .7), smoothstep(.05, .45, side));
  let rim = min(446.0 - abs(v.x), 250.0 - v.y);
  return vec4f(c, aa * held * smoothstep(.0, 70.0, rim) * smoothstep(4.7, 5.6, v.z) * smoothstep(40.0, 24.0, v.z));
  }`)({ v: T.varying(at), side: T.varying(T.positionGeometry.z), k: T.varying(T.positionGeometry.x), shift, made });
  return add(g, m, 101);
})();

// ---- everything that lives, falls or flies: small drawings, put in their places every frame
const CAST = { bird: 0, fly: 4, butterfly: 7, leaf: 11, lady: 14, bead: 16, streak: 17, splash: 18 };
const troupe = (N, order) => {
  const g = crowd(N, [0, 1, 0, 1, 1, 0, 0, 0, 0, 1, 0, 0]);
  const [a, b, c] = ["aAt", "aHow", "aTurn"].map((name) => { const x = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); x.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, x); return x; });
  const m = plain(), at = T.attribute("aAt", "vec4"), how = T.attribute("aHow", "vec4"), turn1 = T.attribute("aTurn", "vec4"), q = T.positionGeometry.xy, pic = T.texture(atlas), gr = T.texture(grain);
  m.positionNode = T.wgslFn(`fn stand(q: vec2f, at: vec4f, how: vec4f, t: vec4f) -> vec3f { let d = vec2f((q.x - .5) * how.y, (q.y - t.z) * t.y) * at.z; let c = cos(t.x); let n = sin(t.x); return vec3f(at.x + d.x * c - d.y * n, at.y + d.x * n + d.y * c, .0); }`)({ q, at, how, t: turn1 });
  // how: which drawing, which way round, its tone 0-1, what it is (0 bird, 1 butterfly, 2 leaf, 3 ladybird, 4 drop, 5 rain)
  m.fragmentNode = T.wgslFn(`fn thing(q: vec2f, at: vec4f, how: vec4f, tint: f32, atlas: texture_2d<f32>, sm: sampler, grain: texture_2d<f32>, sg: sampler) -> vec4f {
  let n = floor(how.x + .01); let near = step(24.0, at.z); let q1 = clamp(vec2f(q.x, 1.0 - q.y), vec2f(.01), vec2f(.99));
  var px = mix(vec2f(1280.0, 1216.0) + vec2f(n * 64.0, .0), vec2f(1280.0, 1088.0) + vec2f(n * 128.0, .0), near) + q1 * mix(64.0, 128.0, near);
  if (n > 3.5) { px = vec2f(1280.0 + ((n - 4.0) % 6.0) * 128.0, 1280.0 + floor((n - 4.0) / 6.0) * 128.0) + q1 * 128.0; }
  let t = textureSampleBias(atlas, sm, vec2f(px.x, ${ATLAS}.0 - px.y) / ${ATLAS}.0, -.6); let hill = textureSample(grain, sg, q * at.z / 236.0 + how.x * .3).r; let k = floor(how.w + .01); let bed = .75 + .4 * (1.0 - hill);
  var c = vec3f(.975, .952, .902);
  if (k == .0) { c = wash(c, vec3f(.62, .4, .24), t.b * ramp(.02, .35, tint) * bed); }
  if (k == 1.0) { c = wash(wash(c, vec3f(.98, .80, .24), t.b * 1.9 * bed), vec3f(.8, .86, .8), t.g * bed); }
  if (k == 2.0) { c = wash(wash(c, mix(mix(vec3f(.72, .7, .34), vec3f(.86, .62, .3), ramp(.2, .45, how.z)), vec3f(.74, .48, .28), ramp(.6, .85, how.z)), t.b * 1.35 * bed), vec3f(.8, .74, .6), t.g * bed); }
  if (k == 3.0) { c = wash(c, vec3f(.8, .13, .09), t.b * 1.15 * bed); }
  if (k == 4.0) { c = wash(c, vec3f(.34, .66, .68), t.b * bed); }
  var g = saturate(lead(t.r / max(t.a, .05) * step(.02, t.a), hill * .6 + .3));
  if (k == 5.0) { c = mix(vec3f(.05, .06, .075), vec3f(.66, .67, .66), t.g / max(t.r + t.g, .05) * step(n, 17.5)); g = .0; }
  return vec4f(pow(mix(c, LEAD, g), vec3f(2.2)), t.a * at.w);
  } ${CRAFT}`)({ q: T.varying(q), at: T.varying(at), how: T.varying(how), tint, atlas: pic, sm: T.sampler(pic), grain: gr, sg: T.sampler(gr) });
  const mesh = add(g, m, order);
  let n = 0;
  return {
    put(x, y, size, alpha, cell, kind, { flip = 1, tone = 0, rot = 0, flat: low = 1, foot = .5 } = {}) { if (n >= N || alpha <= .003) return; a.setXYZW(n, x, y, size, alpha); b.setXYZW(n, cell, flip, tone, kind); c.setXYZW(n, rot, low, foot, 0); n++; },
    done() { mesh.visible = n > 0; g.instanceCount = max(1, n); a.needsUpdate = b.needsUpdate = c.needsUpdate = true; n = 0; },
  };
};
const above = troupe(40, 102), sill = troupe(14, 104), front = troupe(12, 112);

// ---- the rain, one pencil stroke a drop, and the ring it leaves
const pour = T.uniform(0);
const rain = (() => {
  const N = 560, g = crowd(N, [-1, 1, 0, 1, 1, 0, -1, -1, 0, 1, -1, 0]);
  g.setAttribute("aDrop", new THREE.InstancedBufferAttribute(Float32Array.from({ length: N * 4 }, (_, i) => hash(i * 1.37 + 5)), 4));
  const code = `${EDGES} ${SPACE}`;
  // x, y of the quad's corner; which: 0 falling, 1 ring; how far
  const fall = T.wgslFn(`fn fall(q: vec2f, d: vec4f, clock: f32, pour: f32) -> vec4f {
  let turn = clock / (.62 + .25 * d.x) + d.y * 7.0; let ph = fract(turn); let h = dice2(vec2f(d.z * 977.0, floor(turn) % 512.0)); let on = step(d.w, pour);
  let y = mix(-182.0, 128.0, pow(h.y, .85)); let e = edges(y); let x = mix(e.x + 14.0, e.y - 14.0, h.x); let Z = F * EYE / (HY - y); let px = F / Z;
  if (ph < .7) {
    let down = 1.0 - ph / .7; let size = .55 + .45 * smoothstep(20.0, 75.0, px); let dir = normalize(vec2f(.17, 1.0)); let l = (15.0 + 26.0 * d.x) * size;
    let mid = vec2f(x, y) + dir * (down * 420.0 * size + l * .5 + 1.0); let side = vec2f(dir.y, -dir.x);
    return vec4f(mid + dir * q.y * l * .5 + side * q.x * (1.0 + .65 * size), .0 + .9 * on * smoothstep(262.0, 232.0, mid.y + l * .5), ph);
  }
  let r = (ph - .7) / .3; let rx = .17 * px * (.35 + .65 * r) + 2.0; let ry = rx * EYE / Z * 1.05 + 1.0;
  return vec4f(x + q.x * rx, y + q.y * ry, 1.0 + .9 * on * (1.0 - r) * select(1.0, step(d.x, .45) * .7, y < -50.0), r);
  } ${code}`);
  const at = fall({ q: T.positionGeometry.xy, d: T.attribute("aDrop", "vec4"), clock, pour }), m = plain();
  m.positionNode = T.vec3(at.xy, 0);
  m.fragmentNode = T.wgslFn(`fn drop(v: vec4f, q: vec2f) -> vec4f {
  let ring = step(.95, v.z); let a = (v.z - ring) / .9; let d = length(q); let fw = fwidth(d);
  let line = smoothstep(1.0, .55, abs(q.x)) * smoothstep(1.0, .1, q.y) * smoothstep(-1.0, -.8, q.y);
  let circle = smoothstep(fw * 1.7, fw * .5, abs(d - 1.0 + fw * 2.0)) * smoothstep(-.9, .2, q.y * .4 - q.x * .6 + .3);
  let c = mix(vec3f(.05, .06, .075), vec3f(.6, .61, .6), smoothstep(.1, -.1, q.x) * (1.0 - ring));
  return vec4f(c, saturate(a) * mix(line * .86, circle * .85, ring));
  }`)({ v: T.varying(at), q: T.varying(T.positionGeometry.xy) });
  return add(g, m, 105);
})();

// ---- the two things on the sheet, drawn by the same hand: washes in one picture, graphite in another
/** an outline gone round by hand: every side its own stroke, a little beyond the corners */
const round = (g, pts, w, press, closed = true) => { const n = pts.length; for (let i = 0; i < n - (closed ? 0 : 1); i++) { const a = pts[i], b = pts[(i + 1) % n], l = hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], o = min(3, l * .05), m = max(3, Math.round(l / 14)), k = chance(9); stroke(g, list(m + 1, (j) => { const t = lerp(-o, l + o, j / m), e = wobble(t / 38 + k, 7) * min(1.6, l * .012); return [a[0] + u[0] * t - u[1] * e, a[1] + u[1] * t + u[0] * e]; }), w * chance(.85, 1.2), press * chance(.9, 1.08), 0, 0, (t) => .62 + .38 * sin(PI * min(1, .2 + t))); } };
/** shade in strokes laid side by side inside a shape */
const shadeIn = (g, pts, dir, gap, w, press, fade = () => 1) => {
  within(g, pts);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), cx = (min(...xs) + max(...xs)) / 2, cy = (min(...ys) + max(...ys)) / 2, R = hypot(max(...xs) - cx, max(...ys) - cy) * 1.05, c = cos(dir), n = sin(dir);
  for (let o = -R; o < R; o += gap * chance(.7, 1.3)) for (let t = -R; t < R;) { const l = gap * chance(7, 16), x = cx + c * (t + l / 2) - n * o, y = cy + n * (t + l / 2) + c * o, f = fade(x, y); if (f > .02) stroke(g, curve([cx + c * t - n * o, cy + n * t + c * o], [x + chance(-1, 1), y + chance(-1, 1)], [cx + c * (t + l) - n * (o + chance(-1, 1)), cy + n * (t + l) + c * (o + chance(-1, 1))], 3), w * chance(.7, 1.3), press * f * chance(.7, 1.15)); t += l * chance(.8, 1.02); }
  g.restore();
};
/** a wash of colour in a shape: laid twice, its rim darker where it dried */
const laid = (g, pts, color, rimmed = .35, w = 2.2) => { const p = new Path2D(); pts.forEach((q, i) => (i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1]))); p.closePath(); g.save(); g.clip(p); g.globalCompositeOperation = "multiply"; g.fillStyle = color; g.fill(p); g.globalAlpha = rimmed; g.strokeStyle = color; g.lineWidth = w * 2; g.stroke(p); g.lineWidth = w; g.stroke(p); g.restore(); };
const blot = (g, pts, color, many, r, alpha) => { const p = new Path2D(); pts.forEach((q, i) => (i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1]))); p.closePath(); const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]); g.save(); g.clip(p); g.globalCompositeOperation = "multiply"; g.fillStyle = color; times(many, (i) => { g.globalAlpha = alpha * chance(.4, 1); const x = chance(min(...xs), max(...xs)), y = chance(min(...ys), max(...ys)), q = r * chance(.5, 1.5); g.beginPath(); for (let a = 0; a < 6.3; a += .45) g.lineTo(x + cos(a) * q * chance(.8, 1.2) * 1.7, y + sin(a) * q * chance(.8, 1.2)); g.fill(); }); g.restore(); };
/** colour first, then the pencil's lines over it, on the grain that goes with the thing */
const HANDMADE = `
  fn handmade(c0: vec3f, press: f32, hill: f32, light: f32) -> vec3f {
  let much = (vec3f(.978, .958, .912) - c0); let c = vec3f(.978, .958, .912) - much * (.78 + .46 * (1.0 - hill)) * (1.0 - .3 * ramp(.8, 1.0, hill));
  return mix(c * (.985 + .06 * (light - .5)), LEAD, saturate(lead(press, hill)));
  }`;

// ---- the eraser: a block of rubber in its paper sleeve, worn round and grey; the sleeve carries the play sign
const RUB = { x: -6.55, s: 6.62, w: .58, d: .5, h: .36, turn: -.16, cut: .2 }, rubAt = seen(RUB.x, RUB.s, RUB.h), RUBBOX = { w: 156, h: 112, k: 5 };
const rubber = (() => {
  const { w, h, k } = RUBBOX, c = cos(RUB.turn), n = sin(RUB.turn);
  const P = (x, y, z) => { const q = seen(RUB.x + x * c + y * n, RUB.s - x * n + y * c, z); return [(q[0] - rubAt[0] + w / 2) * k, (h / 2 - q[1] + rubAt[1]) * k]; };
  const { w: W, d: D, h: H, cut: C } = RUB, S = .018;
  const mix2 = (a, b, m = 10) => list(m + 1, (i) => [lerp(a[0], b[0], i / m), lerp(a[1], b[1], i / m)]);
  // the sleeve's three sides that are seen, and what stands out of it, its corner rubbed away
  const top = [P(-W, -D - S, H + S), P(-W, D + S, H + S), P(C, D + S, H + S), P(C, -D - S, H + S)], front = [P(-W, -D - S, H + S), P(C, -D - S, H + S), P(C, -D - S, 0), P(-W, -D - S, 0)];
  const nose = through([P(W - .1, D, H), P(W + .00, D * .75, H - .05), P(W + .02, D * .2, H - .1), P(W - .03, -D * .45, H - .13), P(W - .15, -D * .93, H - .09)], 6), low = through([P(W - .13, -D, .03), P(W - .02, -D * .62, .01), P(W + .02, 0, .02), P(W + .02, D * .8, .05)], 6);
  const rTop = [P(C, D, H), ...nose, P(C, -D, H)], rFront = [P(C, -D, H), nose[nose.length - 1], ...through([nose[nose.length - 1], P(W - .1, -D, H * .5), low[0]], 5), P(C, -D, 0)], rSide = [...nose, ...low];
  const whole = [P(-W, -D - S, 0), P(-W, -D - S, H + S), P(-W, D + S, H + S), P(C, D + S, H + S), P(C, D, H), nose[0], P(W + .035, D * .92, H * .45), ...[...low].reverse(), P(C, -D, 0), P(C, -D - S, 0)];
  const colour = kit.canvas(w * k, h * k, (g, w1, h1) => {
    g.fillStyle = "#faf5e9"; g.fillRect(0, 0, w1, h1);
    laid(g, rFront, "#d3d0c8", .3); laid(g, rSide, "#bdbab4", .4, 4); laid(g, rTop, "#f2efe6", .25);
    blot(g, rSide, "#8d8c8e", 46, 13, .3); blot(g, rTop.map((p, i) => (i ? p : P(C + .14, D, H))), "#b9b7b4", 22, 12, .22); blot(g, rFront, "#a9a7a5", 14, 9, .22);
    laid(g, top, "#8fb56a", .42, 5); blot(g, top, "#a9c983", 16, 34, .2); laid(g, front, "#5f8a4a", .42, 5); blot(g, front, "#55803f", 16, 24, .24);
    // the band that was left out of the wash
    for (const [y0, z0, y1, z1] of [[-D - S, H + S, D + S, H + S], [-D - S, 0, -D - S, H + S]]) { const a = [P(C - .115, y0, z0), P(C - .115, y1, z1), P(C - .07, y1, z1), P(C - .07, y0, z0)]; poly(g, a, z0 ? "#f6efdd" : "#d9d2bf"); }
    g.lineWidth = 2.4; g.strokeStyle = "#f6f1e2"; g.beginPath(); for (const q of mix2(P(-W + .03, -D - S, H + S), P(C - .14, -D - S, H + S), 14)) g.lineTo(q[0] + chance(-.6, .6), q[1] + chance(-.8, .8)); g.stroke();
  }, 1);
  // red: graphite; green: the sign that plays; blue: the sign that pauses
  const lines1 = raw(kit.canvas(w * k, h * k, (g) => {
    poly(g, whole, "rgb(0,0,0)");
    const sign = (pts, green) => { g.save(); g.globalCompositeOperation = "lighter"; poly(g, pts, green ? "rgb(0,255,0)" : "rgb(0,0,255)"); g.restore(); }, Z = H + S, X = -.24;
    sign([P(X - .13, -.24, Z), P(X - .13, .25, Z), P(X + .19, .0, Z)], true);
    for (const o of [-.095, .095]) sign([P(X + o - .052, -.22, Z), P(X + o - .052, .23, Z), P(X + o + .052, .23, Z), P(X + o + .052, -.22, Z)], false);
    g.globalCompositeOperation = "source-atop";
    const dir = atan2(top[1][1] - top[0][1], top[1][0] - top[0][0]);
    shadeIn(g, front, 1.15, 8.5, 2.6, .42, (x, y) => .35 + .65 * clamp((y - front[0][1]) / (front[3][1] - front[0][1]))); shadeIn(g, front, .55, 12, 2.2, .32, (x, y) => clamp((y - front[0][1]) / (front[3][1] - front[0][1]) * 1.6 - .7));
    shadeIn(g, rFront, 1.15, 8, 2.4, .42); shadeIn(g, rSide, .95, 7.5, 2.8, .56, (x, y) => .45 + .55 * clamp((y - nose[0][1]) / 190)); shadeIn(g, rSide, 2.2, 11, 2.2, .34, (x, y) => clamp((y - nose[0][1]) / 150 - .5));
    shadeIn(g, top, dir, 26, 2.0, .17); shadeIn(g, [P(C, D, H), P(C + .08, D, H), P(C + .08, -D, H), P(C, -D, H)], 1.3, 6, 2.4, .5);
    // grey from what it has rubbed out: smears along the worn edge
    times(120, (i) => { const q = nose[floor(chance(nose.length))], a = dir + chance(-.35, .35), l = chance(14, 46); stroke(g, curve([q[0] + chance(-34, 16), q[1] + chance(-6, 18)], [q[0] + chance(-20, 10), q[1]], [q[0] + cos(a) * l + chance(-24, 10), q[1] + sin(a) * l], 4), chance(3, 8), chance(.1, .34)); });
    round(g, top, 3.0, .72); round(g, front, 3.4, .86); round(g, [front[3], front[2]], 5.0, .95, false); round(g, [P(C, -D, 0), low[0]], 4.6, .95, false);
    firm(g, nose, 2.8, .6); firm(g, low, 5.0, .95); firm(g, [P(C, D, H), nose[0]], 2.8, .65); stroke(g, through([nose[nose.length - 1], P(W - .1, -D, H * .5), low[0]], 5), 2.8, .55); stroke(g, [P(C, -D, H), nose[nose.length - 1]], 2.4, .42);
    firm(g, through([nose[0], P(W + .03, D * .9, H * .4), low[low.length - 1]], 5), 3.2, .8);
    for (const x of [C - .115, C - .07]) { firm(g, mix2(P(x, D + S, H + S), P(x, -D - S, H + S)), 1.9, .5); firm(g, mix2(P(x, -D - S, H + S), P(x, -D - S, 0)), 1.9, .55); }
    // dents in the card
    times(9, (i) => { const x = chance(-W, C - .15), y = chance(-D, D), a = P(x, y, H + S), b = P(x + chance(-.12, .12), y + chance(-.2, .2), H + S); stroke(g, curve(a, [(a[0] + b[0]) / 2 + 3, (a[1] + b[1]) / 2 - 2], b, 4), 1.7, .28); });
  }, 1));
  return { colour, lines1 };
})();
const eraser = kit.shade(flat, `
  ${SPACE} ${CRAFT} ${HANDMADE}
  fn plane(p: vec2f) -> vec2f { let G = toGround(p); return rot(G.xy - vec2f(${RUB.x}, ${RUB.s}), -.16); }
  fn paint(p0: vec2f, uv: vec2f) -> vec4f {
  let q = p0 - vec2f(.0, 3.0 * u.over); let at = q / vec2f(${RUBBOX.w}.0, ${RUBBOX.h}.0) + .5; let gr = tex.grain(q / 200.0); let l = tex.lines1(at, .5); let a = l.a * step(abs(at.x - .5), .5) * step(abs(at.y - .5), .5);
  let m = mix(l.g, l.b, u.going) / max(l.a, .01); let sgn = ramp(.35, .65, m + .25 * (gr.r - .5)); let edge = ramp(.3, .0, abs(m - .5));
  var col = mix(tex.colour(at, .5).rgb, vec3f(.978, .958, .912), sgn);
  let c = handmade(col, max(l.r / max(l.a, .01) * (1.0 - .9 * sgn), edge * (.62 + .3 * u.over)), gr.r, gr.g);
  // the shade it lays on the page: a wash, and strokes in it
  let p = p0 + vec2f(${rubAt[0].toFixed(2)}, ${rubAt[1].toFixed(2)}); let g = plane(p); let ds = sdBox(g - vec2f(.15 + .05 * u.over, -.07 - .05 * u.over), vec2f(${RUB.w}, ${RUB.d}), .1) + .05 * (noise(p * .12) - .5);
  let on = step(tex.map((p + vec2f(480.0, 270.0)) / vec2f(960.0, 540.0)).r, -1.0); let hat = lead(ramp(.62, .3, abs(fract((p.x * .55 + p.y * .83) * .34 + .35 * noise(p * .05)) - .5) * 2.0) * .72 * ramp(.04, -.05, ds), tex.grain(p / 236.0).r);
  let sh = max(ramp(.02, -.02, ds) * .2, hat * .85) * on;
  return over(vec4f(LEAD, sh), vec4f(c, ramp(.35, .65, a)));
  }`, { w: RUBBOX.w, h: RUBBOX.h, x: rubAt[0], y: rubAt[1], textures: { grain, map, colour: rubber.colour, lines1: rubber.lines1 }, uniforms: { going: 0, over: 0 } });

// ---- the pencil: old yellow lacquer, sharpened with a knife
const wood = (() => {
  const { l, w, h, k, x0 } = PEN, R = 12, C = 47, X = (a) => (a + x0) * k, big = (a) => 1 + .0011 * a, P = (a, b) => [X(a), h * k / 2 + b * big(a) * k];
  const side = (a0, a1, b0, b1, m = 24) => [...list(m + 1, (i) => P(lerp(a0, a1, i / m), b0 + .16 * wobble(i / 3 + b0, 2))), ...list(m + 1, (i) => P(lerp(a1, a0, i / m), b1 + .16 * wobble(i / 3 + b1, 3)))];
  // where the knife stopped: a scallop on each of the three sides
  const B = [-R, -4.6, 6.4, R], scallop = [[-R, C + 1], [-9.6, C - 5], [-7, C - 5.5], [-4.6, C + 4], [-2, C - 6], [1.4, C - 8], [4.4, C - 5], [6.4, C + 5], [8.4, C - 3], [10.2, C - 4], [R, C + 1]], edge = through(scallop.map(([b, a]) => P(a, b)), 6);
  const cone = [P(0, 0), ...edge], lac = (i, a0, a1) => { const m = edge.filter((_, j) => j / 6 >= [0, 3, 7][i] && j / 6 <= [3, 7, 10][i]); return a0 === undefined ? [...m, ...list(13, (j) => P(lerp(C, a1, j / 12), B[i + 1])).slice(1), ...list(13, (j) => P(lerp(a1, C, j / 12), B[i])).slice(0, -1)] : side(a0, a1, B[i], B[i + 1]); };
  const D0 = l - 36, D1 = l - 30, tipAt = 17, lead1 = [P(0, 0), ...through([P(tipAt, -4.3), P(tipAt - 1.5, -2), P(tipAt + 1, .4), P(tipAt - 1, 2.4), P(tipAt + .6, 4.4)], 4)];
  const colour = kit.canvas(w * k, h * k, (g, w1, h1) => {
    g.fillStyle = "#faf5e9"; g.fillRect(0, 0, w1, h1);
    laid(g, cone, "#efd2a6", .35, 4); laid(g, [P(0, 0), ...edge.slice(floor(edge.length * .56))], "#dcb488", .25, 5);
    times(26, (i) => { const b = chance(-1, 1), a = chance(18, 40); g.globalAlpha = .35; g.fillStyle = "#b98a5c"; ribbon(g, curve(P(a, b * a * .23), P(a + 6, b * (a + 6) * .235), P(a + chance(6, 16), b * (a + 12) * .24), 5), chance(1.5, 4), swell); g.globalAlpha = 1; });
    laid(g, lead1, "#8d8e97", .3, 4); laid(g, [P(0, 0), P(tipAt, .6), P(tipAt, 4.4)], "#777983", .3, 4);
    const tones = ["#fbdc7c", "#f0bf45", "#cf9433"], deep = ["#f3c964", "#e2a92f", "#a8722a"];
    times(3, (i) => { const q = lac(i, undefined, D0); laid(g, q, tones[i], .45, 4); blot(g, q, deep[i], 34, 16, .26); });
    // the one light on it: paper that was left white along the upper edge, with a break
    for (const [a0, a1, b, t] of [[C + 9, 128, -3.1, 1.5], [134, 141, -3.0, 1.2], [150, D0 - 7, -3.1, 1.35]]) poly(g, through([P(a0, b), P(a0 + 5, b - t * .5), P((a0 + a1) / 2, b - t * .62), P(a1 - 6, b - t * .4), P(a1, b), P(a1 - 6, b + t * .42), P((a0 + a1) / 2, b + t * .6), P(a0 + 5, b + t * .45)], 5, true), "#fffaf0");
    times(3, (i) => { laid(g, lac(i, D0, D1), ["#f7efdc", "#eadfc6", "#bfb196"][i], .3); const q = lac(i, D1, l); laid(g, q, ["#6f9c7b", "#3f6f53", "#27483a"][i], .45, 4); blot(g, q, "#2f5a45", 10, 12, .3); });
    poly(g, through([P(D1 + 5, -3.0), P(D1 + 14, -3.6), P(l - 7, -3.1), P(D1 + 14, -2.4)], 5, true), "#e6eee0");
    // a stamp in dull gold, nearly gone: a flower and two bars
    const gold = "#8a5a1e"; g.fillStyle = gold;
    times(5, (i) => { const a = i * 1.2566 + .2, q = P(168, 1.0); g.globalAlpha = i === 3 ? .22 : .62; g.beginPath(); g.ellipse(q[0] + cos(a) * 9, q[1] + sin(a) * 9, 7, 3.6, a, 0, 7); g.fill(); });
    for (const [a0, a1, b, al] of [[176, 192, -.4, .5], [176, 187, 2.6, .42], [146, 160, -.4, .5], [151, 160, 2.6, .36]]) { g.globalAlpha = al; for (let a = a0; a < a1; a += 1.3) if (chance() < .8) poly(g, [P(a, b - .5), P(a + 1.4, b - .5), P(a + 1.4, b + .5), P(a, b + .5)], gold); }
    g.globalAlpha = 1;
    // where the lacquer has chipped off the edges
    for (const [a, b, r0] of [[70, 6.4, 1.6], [111, -4.6, 1.1], [139, 6.6, 1.2], [188, 6.3, 1.8], [96, R - .6, 1.3]]) { const q = P(a, b); g.beginPath(); for (let t = 0; t < 6.3; t += .7) g.lineTo(q[0] + cos(t) * r0 * k * chance(1, 2), q[1] + sin(t) * r0 * k * chance(.35, .6)); g.fillStyle = "#ecd3ab"; g.fill(); }
  }, 1);
  const lines1 = raw(kit.canvas(w * k, h * k, (g) => {
    poly(g, [P(0, 0), ...through([P(24, -5.9), P(C - 3, -R + .6), P(C + 8, -R)], 4), P(l, -R), P(l + .8, 0), P(l, R), ...through([P(C + 8, R), P(C - 3, R - .6), P(24, 5.9)], 4)], "rgb(0,0,0)");
    g.globalCompositeOperation = "source-atop";
    const low = side(C, l, 6.4, R), mid = side(C, l, -4.6, 6.4);
    shadeIn(g, low, 1.05, 8.5, 2.6, .58); shadeIn(g, low, .35, 12, 2.4, .42, (x, y) => clamp((y - P(0, 7.5)[1]) / 16)); shadeIn(g, mid, 1.2, 15, 2.0, .24, (x, y) => clamp((y - P(0, 0)[1]) / 30)); shadeIn(g, side(D1, l, -R, R), 1.1, 9, 2.4, .34);
    shadeIn(g, [P(8, .8), P(C, 3), P(C, R), P(24, 6)], 1.0, 7, 2.2, .4); shadeIn(g, side(D0 + 1, D1 - 1, -R, R), 1.45, 8, 1.8, .24);
    // the point: dark, one light left on it
    for (let i = 0; i < 70; i++) { const a = chance(1, 17), b = chance(-1, 1) * a * .235; if (b / a > -.12 && b / a < -.02) continue; stroke(g, [P(a, b), P(max(.3, a - chance(3, 8)), b * .5)], chance(2, 4.5), chance(.5, .95)); }
    firm(g, through([P(tipAt, -4.3), P(tipAt - 1.5, -2), P(tipAt + 1, .4), P(tipAt - 1, 2.4), P(tipAt + .6, 4.4)], 4), 2.4, .7);
    firm(g, edge, 3.0, .78); for (const o of [2.2, 4.0]) stroke(g, edge.slice(8, 40).map((p) => [p[0] - o * k * .7, p[1]]), 1.6, .26);
    times(16, (i) => { const b = chance(-1, 1), a = chance(18, 34); stroke(g, curve(P(a, b * a * .23), P(a + 5, b * (a + 5) * .235), P(a + chance(6, 13), b * (a + 10) * .24), 4), 1.5, .34); });
    // contours, heavy below
    firm(g, [P(0, 0), P(12, -2.9), P(24, -5.8), P(C - 3, -R + .5)], 2.8, .7); firm(g, [P(0, 0), P(12, 2.9), P(24, 5.8), P(C - 3, R - .5)], 4.4, .95);
    const long = (b, w0, press, a0 = C, a1 = l) => { for (let a = a0; a < a1;) { const e = min(a1, a + chance(45, 80)); stroke(g, list(9, (i) => P(lerp(a - 1.5, e + 1.5, i / 8), b + .18 * wobble(lerp(a, e, i / 8) / 9 + b, 4))), w0 * chance(.85, 1.2), press * chance(.88, 1.08), 0, 0, (t) => .7 + .3 * sin(PI * t)); a = e; } };
    long(-R + .35, 3.2, .72); long(R - .45, 5.6, .98); long(R - 1.2, 2.6, .6, 90, 190); long(6.4, 2.4, .56, C + 4); long(-4.6, 1.7, .36, C + 4);
    for (const a of [D0, D1]) firm(g, through([P(a, -R), P(a + .7, 0), P(a, R)], 6), 2.4, .7);
    firm(g, through([P(l, -R), P(l + .8, 0), P(l, R)], 6), 4.0, .92); stroke(g, through([P(l - 2.4, -R + 1), P(l - 1.7, 0), P(l - 2.4, R - 1)], 6), 1.8, .4);
  }, 1));
  return { colour, lines1 };
})();
const pencil = kit.shade(flat, `
  ${CRAFT} ${HANDMADE}
  fn paint(p0: vec2f, uv: vec2f) -> vec4f {
  let gr = tex.grain(p0 / 200.0 + .3); let l = tex.lines1(uv, .5);
  return vec4f(handmade(tex.colour(uv, .5).rgb, l.r / max(l.a, .01), gr.r, gr.g), ramp(.35, .65, l.a));
  }`, { w: PEN.w, h: PEN.h, textures: { grain, colour: wood.colour, lines1: wood.lines1 } });
pencil.rotation.z = PEN.turn;

eraser.renderOrder = 110; pencil.renderOrder = 111;
kit.controls({ play: { x: rubAt[0], y: rubAt[1] - 8, w: 92, h: 66 }, seek: { from: LINE.a, to: LINE.b, reach: 15 } });
kit.post({ shadow: .42 });

// ---- the lines: each is written where the one before it is being rubbed out
const turn = lines.map((l, i) => { const p = lines[i - 1], a = min(l.start - .38, max(l.start - .95, p ? p.end + .25 : -9)); return [a, min(.55, l.start - a + .04)]; });
const sweep = (i, t) => lerp(-.06, 1.06, clamp((t - turn[i][0]) / turn[i][1]));
const place = (sheet, l, t) => {
  const next = lines[l.i + 1], tired = l.end + 3.2, alone = !next || turn[l.i + 1][0] > tired;
  const gone = alone && t < (next ? turn[l.i + 1][0] : Infinity) ? (l.i === lines.length - 1 ? -.06 : lerp(-.06, 1.06, clamp((t - tired) / .7))) : alone ? 1.06 : sweep(l.i + 1, t);
  let at = 0; sheet.marks.forEach((row, r) => { for (const [x0, x1, s0, s1] of row) if (t >= s0) at = r + lerp(x0, x1, clamp((t - s0) / max(.03, s1 - s0))); });
  return [gone, sweep(l.i, t), 1, sheet.rows > 1 ? 10 + at : at];
};

// ---- the song: where it rains, and when the field is ripe
const RAIN = (() => {
  if (abs(end - 299) < 3 && lines.length > 28 && abs(lines[0].start - 27.4) < 1.5) return [[80.6, 133.4], [161.3, 187.2], [215.7, 268.4]];
  const own = song.sections.filter((x) => x.kind === "chorus").map((x) => [x.start, x.end]);
  return own.length ? own : [[.28, .42], [.68, .9]].map((x) => x.map((v) => v * end));
})();
const LAST = RAIN[RAIN.length - 1], BEFORE = RAIN.length > 1 ? RAIN[RAIN.length - 2][1] : LAST[0] * .6;
const FIRST = RAIN[0][0];
const over = (i) => i === RAIN.length - 1;
/** the strongest of all rains at t */
const most = (f, v = 0) => max(v, ...RAIN.map(([a, b], i) => f(a, b, i)));
const rise = (t, late, long, part) => (a, b, i) => smooth((t - a - (i ? late : 5)) / min(long, (b - a) * part));
const rainAt = (t) => most((a, b, i) => (i ? smooth((t - a) / 1.6) : .025 * clamp(t - a) + .975 * smooth((t - a - 4) / min(9, (b - a) * .3))) * (1 - smooth((t - b) / 2.5)));
const wetAt = (t) => { const up = rise(t, .6, 9, .4); return most((a, b, i) => up(a, b, i) * (1 - (over(i) ? .5 : .92) * smooth((t - b) / 14))); };
/** how strong the paint on the page is: it dries paler, and stays */
const dyeAt = (t) => { const up = rise(t, .6, 9, .4); return most((a, b, i) => up(a, b, i) * (1 - (over(i) ? .46 : .74 - .1 * i) * smooth((t - b) / 9))); };
const shineAt = (t) => smooth((t - LAST[1]) / 4);
/** how far the field is written: slowly with us through the first verse, then all of it */
const madeAt = (t) => 6.6 + 21 * smooth(t / min(22, FIRST * .35)) + 9 * clamp(t / FIRST) + 60 * smooth((t - FIRST + 1) / 12);
/** the way we have gone, m: we come to a stand in the last seconds */
const halt = min(11, end * .12), goAt = (t) => { const x = clamp((t - end + halt + 1.5) / halt); return 2 + .9 * (min(t, end - halt - 1.5) + halt * (x - x * x / 2)); };
const fullAt = (t) => most((a, b, i) => (over(i) ? 1.16 : .92) * smooth((t - a - 1) / min(9, (b - a) * .4)) * (over(i) ? 1 : 1 - .45 * smooth((t - b) / 9)), .5);
const tintAt = (t) => { const up = rise(t, .4, 12, .5); return most((a, b, i) => (i ? .9 : .86) * up(a, b, i) * (1 - .16 * smooth((t - b) / 16)), .1 + .1 * clamp(t / RAIN[0][0])); };
const ripeAt = (t) => lerp(3, 66, clamp((t - BEFORE - 1) / max(2, (LAST[0] - BEFORE) * .95)));
/** what lies beyond this is reaped when it comes over the hills */
const REAPED = goAt(lerp(BEFORE, LAST[0], .35)) + 34;

// ---- sparrows on the wires, like notes; two leave when the first drops fall
const SEATS = [[0, 0, .27], [0, 0, .4], [0, 3, .52], [1, 2, .42], [1, 0, .6], [2, 1, .31], [2, 1, .44], [2, 3, .62], [0, 1, .7]];
const hold = (x) => step01(8.0, 8.5, x);
const onWire = (span, w, f, go) => { const s0 = 5.6 + span * PERIOD - go, s1 = s0 + PERIOD, s = lerp(s0, s1, f), W = WIRES[w], held = hold(s1) * max(hold(s0), 1 - step01(3.4, 4.4, s0), step01(.3, .55, f)); if (s < 6.2 || held <= 0) return null; const q = seen(POLES + W[0] + lerp(sway(s0), sway(s1), f), s, W[1] - 4 * f * (1 - f) * (.4 + .05 * w)); return { x: q[0], y: q[1], px: EYE.f / q[2], s, show: held * clamp((412 - abs(q[0])) / 16) * clamp((240 - q[1]) / 10) }; };
const seat = (i, round, go) => { const [k0, w, f] = SEATS[i], span = k0 + round, h = hash(span * 5.1 + i); if (h > .84) return null; const p = onWire(span, w, clamp(f + (h - .5) * .06, .08, .92), go); return p && { ...p, h, key: i + 40 * span, flip: hash(span + i * 3.3) > .5 ? 1 : -1 }; };
/** who flies: the two nearest when it begins to rain; two come back when it is over */
const FLIGHTS = [...RAIN.map(([a]) => [a - .15, 1]), [LAST[1] + min(8, (end - LAST[1]) * .3), -1]].flatMap(([t0, way]) => { const go = goAt(t0), round = floor(go / PERIOD), list = SEATS.map((_, i) => [round, round + 1].map((r) => seat(i, r, go))).flat().filter((p) => p && p.show > .9 && p.s > 9.5 && p.x < 120).sort((p, q) => p.s - q.s); return list.filter((p, i) => list.findIndex((o) => o.key === p.key) === i).slice(0, 2).map((p, j) => ({ ...p, t0: t0 + j * (way > 0 ? .42 : .9), way, j })); });
const birds = (t, go, m) => {
  const round = floor(go / PERIOD), wetNow = rainAt(t), looks = !m.playing && m.pointer.inside;
  for (let i = 0; i < SEATS.length; i++) {
    const p = seat(i, round, go); if (!p || p.s > made.value + 6) continue;
    const f = FLIGHTS.find((o) => o.key === p.key); if (f && (f.way > 0 ? t >= f.t0 : t < f.t0)) continue;
    const beat = t * .9 + p.h * 9, call = floor(beat) % 6, hop = max(0, 1 - abs(beat % 1 - .06) / .06) * (call === 2 ? 1 : 0); let pose = wetNow > .5 ? (call === 4 ? 2 : 3) : call === 0 ? 1 : call === 3 ? 2 : p.h > .6 ? 3 : 0, flip = p.flip * (floor(beat / 6) % 3 === 2 ? -1 : 1);
    if (looks) { const dx = m.pointer.x - p.x, dy = m.pointer.y - p.y; flip = dx < 0 ? 1 : -1; pose = dy > abs(dx) * .35 ? 1 : dy < -abs(dx) * .6 ? 3 : 0; }
    above.put(p.x, p.y + hop * 1.6, min(.6 * p.px, 46), p.show, pose, 0, { flip, foot: .12 });
  }
  for (const f of FLIGHTS) {
    const u = (t - f.t0) / 3.4 * f.way; if (u < 0 || u > 1) continue;
    const e = u * (.55 + .45 * u), a = [f.x, f.y], b = [f.x + 70, min(236, f.y + 74)], c = [150 + f.j * 46, 226 + f.j * 8], d = [300 + f.j * 40, 176 - f.j * 14], v = 1 - e, x = v ** 3 * a[0] + 3 * v * v * e * b[0] + 3 * v * e * e * c[0] + e ** 3 * d[0], y = v ** 3 * a[1] + 3 * v * v * e * b[1] + 3 * v * e * e * c[1] + e ** 3 * d[1];
    const flap = floor(t * 13 + f.j * 2) % 4; above.put(x, y + [2.2, .6, -.8, .4][flap] * (1 - e), lerp(min(.66 * f.px, 50), 5, e ** .75), clamp((1 - u) * 6) * clamp(u * 12 + .2), CAST.fly + [0, 1, 2, 1][flap], 0, { flip: -f.way, rot: f.way * .42 * (1 - e) - .1 * e, foot: lerp(.3, .5, clamp(u * 5)) });
  }
};

// ---- between the rains: leaves on the sill, a butterfly, and in the last verse somebody small and red
const DRY = RAIN.map(([, b], i) => [b + 2, i + 1 < RAIN.length ? RAIN[i + 1][0] : end]).filter(([a, b]) => b - a > 8);
const LEAVES = [[-258, -178, 35, 0, .12, .55], [345, -187, 36, 2, -.3, .95], [-206, -187, 27, 1, -.16, .3], [374, -205, 29, 0, .36, .4], [-301, -186, 28, 2, .5, .75], [408, -211, 22, 1, -.2, .62], [-170, -188, 21, 0, .22, .85], [322, -203, 22, 1, -.1, .2]].map((l, i) => { const g = DRY[min(DRY.length - 1, [0, 0, 0, 1, 1, 2, 1, 0][i])] ?? [end * .4, end * .6]; return [...l, lerp(g[0], g[1], [.02, .24, .5, .18, .46, .1, .66, .7][i])]; });
const litter = (t) => {
  const red = LAST[0] - BEFORE > 14 ? BEFORE + 5 : LAST[0] - 9, L = LEAVES[1], under = t > LAST[0] - 1 && t < LAST[1] + 4, step = floor(t * 7) % 2;
  const lady = () => { if (t < red) return; const a = clamp((t - red) / 11), b = clamp((t - LAST[1] - 4) / 5), x = under ? L[0] - 9 : lerp(lerp(238, L[0] - 13, a), L[0] + 5, b), y = under ? L[1] - 1 : lerp(lerp(-203, L[1] - 1, a), L[1] + 6, smooth(b)) + (b > 0 && b < 1 ? 2 : 0), goes = (a < 1 && !under) || (b > 0 && b < 1); sill.put(x, y, 12.5, smooth((t - red) / .6), CAST.lady + (goes ? step : 0), 3, { flip: -1, rot: b > 0 ? .35 : .12, flat: .86 }); };
  if (under) lady();
  LEAVES.forEach(([x, y, size, kind, rot, tone, t0], i) => { const u = (t - t0) / 4.6; if (u < 0) return; const v = clamp(u), left = 1 - v, w = sin(v * 13 + i * 2) * left; sill.put(x + 66 * left + 40 * w, y + 420 * left ** 1.25 + 10 * abs(w), size, clamp((250 - y - 420 * left ** 1.25) / 26), CAST.leaf + kind, 2, { tone, rot: rot + 1.3 * w + left * 1.2, flat: lerp(.85, .72, v) }); });
  if (!under) lady();
};
const flutter = (t, now) => {
  const wings = (k) => CAST.butterfly + [0, 1, 2, 3, 2, 1][floor(k) % 6];
  for (const [a, b] of DRY.slice(0, -1)) { const long = min(15, (b - a) * .6), u = (t - a - (b - a) * .28) / long; if (u <= 0 || u >= 1) continue; const x = lerp(372, -330, u) + 26 * sin(u * 17), y = 34 + 46 * sin(u * 7.4 + .6) + 13 * sin(u * 41) + 5 * sin(t * 9); front.put(x, y, 40 - .07 * y, clamp(u * 14) * clamp((1 - u) * 14), wings(t * 14), 1, { rot: .16 * sin(u * 41 + 1) }); }
  const from1 = end - min(15, end * .2), rest1 = end - 1.15; if (t < from1) return;
  const u = clamp((t - from1) / (rest1 - from1)), e = 1 - (1 - u) ** 1.6, sit = PEN.bed.tip, x = lerp(356, sit[0] + 226, e) + (1 - u) * 74 * sin(u * 15), y = lerp(150, sit[1] + 9.5, e) + (1 - u) * (40 * sin(u * 11 + 1) + 5 * sin(t * 9));
  front.put(x, y, 40, clamp(u * 12), u < 1 ? wings(t * 14) : CAST.butterfly + (now * .8 % 1 > .82 ? 1 : 0), 1, { rot: .1 * (1 - u) * sin(t * 6), foot: lerp(.5, .38, u) });
};

// ---- what the rain leaves on the wires, and the drops that fall on the beat
const beads = (t, go) => {
  const much = smooth((t - LAST[1] + 1) / 3) * (1 - .5 * smooth((t - LAST[1] - 6) / 20)); if (much <= 0) return;
  const round = floor(go / PERIOD);
  for (let i = 0; i < 16; i++) { const span = floor(i / 8) + round, h = hash(i * 7.3 + span), p = onWire(span, i % 5, .1 + .8 * hash(i * 3.7 + span * 2), go); if (!p || p.s < 8.6) continue; const turn1 = t * .35 + h * 5, f = turn1 % 1, n = floor(turn1); if (hash(n * 1.3 + i) > much) continue; const size = p.px * .13 * clamp(f * 3), drop = f > .8 ? (f - .8) / .2 : 0; above.put(p.x, p.y - size * .42 - 210 * drop * drop, size, p.show * (1 - drop), CAST.bead, 4); }
};
const onBeat = (t, step) => {
  for (const [r, [a, b]] of RAIN.entries()) {
    if (t < a - .4 || t > b + 1) continue;
    for (const j of [floor((t - a) / step), floor((t - a) / step) + 1]) {
      if (j < 0 || a + j * step > b) continue;
      const d = r === 0 && j < DROPS.length ? DROPS[j] : null, x = d ? d[2] : lerp(-280, 300, hash(j * 2.3 + r * 9)), y = d ? d[3] : lerp(-150, 40, hash(j * 4.1 + r * 5)), px = EYE.f / (EYE.f * EYE.h / (EYE.y - y)), u = t - a - j * step;
      if (u < 0 && u > -.34) { const v = -u / .34; front.put(x + v * 58 + 3, y + v * 340 + 26, 58, clamp((262 - y - v * 340 - 40) / 24), CAST.streak, 5, {}); }
      else if (u >= 0 && u < .5) front.put(x, y, .62 * px * (.55 + 1.1 * u), (1 - u / .5) ** .7, CAST.splash, 5, { foot: .28 });
    }
  }
};

// ---- the pencil: it writes; it finishes the line with a small loop, lies down and is still
const loop = (u) => [LINE.b[0] + 34 * u + 9 * sin(u * 2 * PI), LINE.b[1] + 4.5 * (1 - cos(u * 2 * PI)) + 1.5 * u];
let hover = 0, seek = 0, rest = 0;
return {
  frame(m) {
    const t = m.t, go = goAt(t), wetness = wetAt(t), step = m.beats && song.bpm ? (song.bpm > 100 ? 120 : 60) / song.bpm : .85;
    shift.value = go % PERIOD; lap.value = floor(go / PERIOD) % 4096; clock.value = t % 1000;
    tint.value = tintAt(t); wet.value = wetness; ripe.value = ripeAt(t); pour.value = rainAt(t); made.value = madeAt(t); shine.value = shineAt(t); reaped.value = REAPED; bloom.value.set(t - FIRST, step); tall.value = lerp(.52, .86, smooth(t / LAST[0])); blossom.value = clamp(.06 + .1 * wetness + .16 * smooth((t - RAIN[0][0]) / 20) + .9 * smooth((ripeAt(t) - 3) / 40), 0, 1.12);
    let i = -1; while (i + 1 < lines.length && turn[i + 1][0] <= t) i++;
    for (const k of [i, i - 1]) if (k >= 0 && words[k % 2].line !== lines[k]) { words[k % 2].line = lines[k]; words[k % 2].map.redraw(); }
    const now = words.map((s) => (s.line && s.line.i <= i && s.line.i > i - 2 ? place(s, s.line, t) : [0, 1, 0, 0]));
    hover = kit.follow(hover, m.hover === "play" ? 1 : 0, .08, m.dt); seek = kit.follow(seek, m.hover === "seek" ? 1 : 0, .08, m.dt); rest = kit.follow(rest, m.playing ? 0 : 1, .22, m.dt);
    // the last of the line, its loop, and down
    const close = min(1, end / 40), p1 = max(m.p, lerp(m.p, 1, smooth((t - end + 4.4 * close) / (1.0 * close)))), curl = smooth((t - end + 3.4 * close) / (1.0 * close)), down = smooth((t - end + 2.3 * close) / (.95 * close)), up1 = sin(PI * down);
    let nod = 0; if (i >= 0) for (const c of lines[i].chars) if (t >= c.start) nod = Math.exp(-(t - c.start) * 8) * (t < lines[i].end + .2 ? 1 : 0);
    const at = curl > 0 ? loop(curl) : [lerp(LINE.a[0], LINE.b[0], p1), lerp(LINE.a[1], LINE.b[1], p1)], tip = [lerp(at[0], PEN.bed.tip[0], down), lerp(at[1], PEN.bed.tip[1], down) + 16 * up1], tilt = lerp(PEN.turn + .016 * nod * m.play + .045 * rest, PEN.bed.turn, down) - .06 * up1, high = lerp(lerp(1, .25, rest), .12, down) + 1.6 * up1;
    const along = m.hover === "seek" ? clamp((m.pointer.x - LINE.a[0]) / (LINE.b[0] - LINE.a[0])) : 0;
    sheet.set({ w0: now[0], w1: now[1], full: fullAt(t), dye: dyeAt(t), shine: shineAt(t), tip: [tip[0], tip[1], tilt, high], line: [p1, curl, along, seek], run: go % 4608, made: made.value, reaped: REAPED, sketch: clamp((t - .5) / min(16, FIRST * .3)), bloom: [t - FIRST, step], tint: tint.value, ripe: ripe.value, wet: wetness, flood: lerp(13, 3.6, dyeAt(t) > .999 || t > FIRST + 16 ? 1 : dyeAt(t)), clock: t % 1000 });
    const c = cos(tilt), n = sin(tilt), half1 = PEN.w / 2 - PEN.x0; pencil.position.set(tip[0] + half1 * c, tip[1] + half1 * n, 0); pencil.rotation.z = tilt;
    birds(t, go, m); beads(t, go); above.done(); litter(t); sill.done(); flutter(t, m.now); onBeat(t, step); front.done();
    { const run = min(dyeAt(t), rainAt(t - 2.5)); falls.visible = run > .3; falls.set({ wet: run, clock: t % 1000 }); } rain.visible = pour.value > .001;
    eraser.set({ going: m.playing ? 1 : 0, over: hover });
  },
};
}
