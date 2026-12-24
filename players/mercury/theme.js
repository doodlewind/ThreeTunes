export const about = {
  player: true,
  name: "Hot Mercury",
  note: "A drop of liquid chrome with your disc in its porthole, the words in its window and the list in a tray of tangerine jelly.",
  palette: ["#dfe3e4", "#ff6a08", "#ffb347", "#1a0e08"],
};

// ---- where things are, in stage px

const LENS = { x: -266, y: 80, r: 166, ring: 140, seek: 130 };            // the porthole
const WORDS = { x: 60, y: 131, w: 238, h: 73, r: 46 };                    // the window for the words; the porthole bites into it
const DECK = { x: 80, y: 4, w: 252, h: 38, r: 32 };                       // brushed plate with the buttons
const STRIP = { x: 191, y: 17, w: 131, h: 18 };                           // the app's line
const LIST = { x: 5, y: -146, w: 164, h: 76, row: 16, rows: 8, top: 69 }; // in the tray
const EQ = { x: 288, y: -146, w: 98, h: 76, step: 17.4, slot: 44, up: 5 };
const BULB = { x: 366, y: 52, r: 23 }, TIP = { x: 415, y: 226 };          // the thermometer: volume
const GAP = 0.08;                                                         // the stop at twelve o'clock, half of it in radians
const PLAY = { x: -34, y: 4, r: 31 };
const KNOBS = [[262, 219, 9], [288, 214, 9.5], [318, 204, 11]];                // size, on top, close
const HERTZ = ["31", "62", "125", "250", "500", "1k", "2k", "4k", "8k", "16k"];
const FACE = 'Tahoma, Verdana, "PingFang SC", "Hiragino Sans", sans-serif';

// ---- the two forms: outlines as distances; what is negative is inside

const len = Math.hypot, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);
const box = (x, y, w, h, r) => { const a = Math.abs(x) - w + r, b = Math.abs(y) - h + r; return len(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r; };
/** thick at one end, thin at the other */
const limb = (x, y, ax, ay, ar, bx, by, br) => { const vx = bx - ax, vy = by - ay, t = clamp(((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy)); return len(x - ax - vx * t, y - ay - vy * t) - ar - (br - ar) * t; };
const HOOK = [[-318, 80, 60], [-362, 0, 48], [-386, -68, 34], [-377, -134, 29], [-341, -190, 27], [-284, -224, 24], [-224, -233, 18], [-170, -221, 11], [-140, -200, 9]];
/** the hook, a smooth line through these points: x, y, how thick */
const TAIL = Array.from({ length: 43 }, (_, i) => { const k = Math.min(5, Math.floor(i / 7)), t = i / 7 - k; return [0, 1, 2].map((c) => { const [a, b, d, e] = [0, 1, 2, 3].map((n) => HOOK[k + n][c]); return b + 0.5 * t * (d - a + t * (2 * a - 5 * b + 4 * d - e + t * (3 * (b - d) + e - a))); }); });

const bodyAt = (x, y) => {
  let d = len(x - LENS.x, y - LENS.y) - LENS.r;
  d = smin(d, smin(limb(x, y, -128, 104, 108, 130, 118, 113), limb(x, y, 130, 118, 113, 296, 114, 104), 20), 26);
  d = smin(d, len(x - 350, y - 54) - 82, 34);
  d = smin(d, box(x - 84, y + 8, 258, 45, 40), 26);
  d = smin(d, len(x - PLAY.x, y - 2) - 63, 24);
  for (const [a, b, r] of KNOBS) d = smin(d, len(x - a, y - b) - r - 5, 9);
  if (x > -130 || y > 60) return d;
  let t = 1e3;
  for (let i = 1; i < TAIL.length; i++) { const [a, b, r] = TAIL[i - 1], [c, e, s] = TAIL[i]; t = Math.min(t, limb(x, y, a, b, r, c, e, s)); }
  return smin(d, t, 34);
};
const wordsAt = (x, y) => smax(box(x - WORDS.x, y - WORDS.y, WORDS.w, WORDS.h, WORDS.r), 160 - len(x - LENS.x, y - LENS.y), 20);
const deckAt = (x, y) => smax(box(x - DECK.x, y - DECK.y, DECK.w, DECK.h, DECK.r), 160 - len(x - LENS.x, y - LENS.y), 16);
const metalAt = (x, y, d) => Math.max(d, LENS.ring - len(x - LENS.x, y - LENS.y), -wordsAt(x, y), -deckAt(x, y), 27 - len(x - BULB.x, y - BULB.y));
const trayAt = (x, y) => {
  let d = box(x - 112, y + 118, 290, 118, 46);
  d = smin(d, len(x - 366, y + 184) - 66, 40);
  d = smin(d, len(x + 134, y + 172) - 64, 34);
  return smin(d, len(x - 96, y + 100) - 149, 40);
};

/** the jelly swells between its edge and what stands in it */
const jellyAt = (x, y, d) => Math.max(d, -box(x - LIST.x, y - LIST.y, LIST.w + 1, LIST.h + 1, 25), -box(x - EQ.x, y - EQ.y, EQ.w + 1, EQ.h + 1, 25));

const NX = 480, NY = 270, STEP = 2;
/** A form blown up like a balloon between its edges: where f is the solution of "bends down evenly, zero at the edge",
 *  its root is a ball over a disc and a pipe over a strip, without a crease anywhere. `wide`: how far from the edge it
 *  still rises. Gives a texture: distance to the outline, f, its slope. */
function blow(THREE, outline, solid, wide) {
  const N = NX * NY, out = new Float32Array(N), d = new Float32Array(N), f = new Float32Array(N), q = new Float32Array(N), cells = [];
  for (let j = 0, i = 0; j < NY; j++) for (let k = 0; k < NX; k++, i++) {
    const x = (k + 0.5) * STEP - 480, y = (j + 0.5) * STEP - 270;
    out[i] = outline(x, y); d[i] = solid(x, y, out[i]);
    if (d[i] < 0 && j && k && j < NY - 1 && k < NX - 1) cells.push(i);
  }
  const n = cells.length, co = new Float32Array(n * 5), way = [-1, 1, -NX, NX], h2 = 2 / (STEP * STEP), t = [1, 1, 1, 1];
  for (let m = 0; m < n; m++) {
    const c = cells[m];
    for (let w = 0; w < 4; w++) { const e = d[c + way[w]]; t[w] = e < 0 ? 1 : Math.max(0.06, d[c] / (d[c] - e)); }
    const all = h2 / (t[0] * t[1]) + h2 / (t[2] * t[3]) + 1 / (wide * wide);
    for (let w = 0; w < 4; w++) co[m * 5 + w] = d[c + way[w]] < 0 ? h2 / (t[w] * (t[w] + t[w ^ 1])) / all : 0;
    co[m * 5 + 4] = 4 / all;
  }
  for (let pass = 0; pass < 90; pass++) for (let m = 0, a = 0; m < n; m++, a += 5) {
    const c = cells[m];
    f[c] += 1.75 * (co[a] * f[c - 1] + co[a + 1] * f[c + 1] + co[a + 2] * f[c - NX] + co[a + 3] * f[c + NX] + co[a + 4] - f[c]);
  }
  // over the edge: f / distance goes on smoothly, so the slope is right up to the last pixel
  for (const c of cells) q[c] = f[c] / Math.max(0.35, -d[c]);
  for (let pass = 0; pass < 3; pass++) {
    const add = [];
    for (let i = NX + 1; i < N - NX - 1; i++) if (!q[i] && d[i] >= 0 && d[i] < 7) { let s = 0, k = 0; for (const w of [-1, 1, -NX, NX, NX - 1, NX + 1, -NX - 1, 1 - NX]) if (q[i + w]) { s += q[i + w]; k++; } if (k) add.push([i, s / k]); }
    for (const [i, v] of add) { q[i] = v; f[i] = -v * d[i]; }
  }
  // the slope, and a breath of blur on it: a mirror forgives nothing
  let gx = new Float32Array(N), gy = new Float32Array(N), tmp = new Float32Array(N);
  for (let i = NX + 1; i < N - NX - 1; i++) if (q[i]) { gx[i] = (f[i + 1] - f[i - 1]) / (2 * STEP); gy[i] = (f[i + NX] - f[i - NX]) / (2 * STEP); }
  const calm = (a) => { for (const w of [1, NX, 1, NX]) { for (let i = NX; i < N - NX; i++) if (q[i]) { const l = q[i - w] ? a[i - w] : a[i], r = q[i + w] ? a[i + w] : a[i]; tmp[i] = 0.5 * a[i] + 0.25 * (l + r); } [a, tmp] = [tmp, a]; } return a; };
  gx = calm(gx); gy = calm(gy);
  const half = THREE.DataUtils.toHalfFloat, px = new Uint16Array(N * 4);
  for (let i = 0; i < N; i++) {
    px[i * 4] = half(clamp(out[i], -400, 400));
    if (q[i]) { px[i * 4 + 1] = half(f[i]); px[i * 4 + 2] = half(gx[i]); px[i * 4 + 3] = half(gy[i]); }
  }
  return px;
}

// ---- what everything is made of

const TOOLS = `
  fn sq(x: f32) -> f32 { return x * x; }
  fn bell(x: f32) -> f32 { return exp(-x * x); }
`;
const SHAPES = `
  const LENS = vec2f(${LENS.x}.0, ${LENS.y}.0);
  fn smax(a: f32, b: f32, k: f32) -> f32 { return -smin(-a, -b, k); }
  fn wordsAt(p: vec2f) -> f32 { return smax(sdBox(p - vec2f(${WORDS.x}.0, ${WORDS.y}.0), vec2f(${WORDS.w}.0, ${WORDS.h}.0), ${WORDS.r}.0), 160.0 - length(p - LENS), 20.0); }
  fn deckAt(p: vec2f) -> f32 { return smax(sdBox(p - vec2f(${DECK.x}.0, ${DECK.y}.0), vec2f(${DECK.w}.0, ${DECK.h}.0), ${DECK.r}.0), 160.0 - length(p - LENS), 16.0); }
  fn grid(p: vec2f) -> vec2f { return (p + vec2f(480.0, 270.0)) / vec2f(960.0, 540.0); }
`;
/** a form read through a cubic spline: mirrors show every kink of a plain one */
const FORM = (name) => `
  fn form(p: vec2f) -> vec4f {
    let x = grid(p) * vec2f(${NX}.0, ${NY}.0) - 0.5; let i = floor(x); let f = x - i; let g = 1.0 - f;
    let w0 = g * g * g / 6.0; let w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0; let w3 = f * f * f / 6.0; let w2 = 1.0 - w0 - w1 - w3;
    let a = (i - 0.5 + w1 / (w0 + w1)) / vec2f(${NX}.0, ${NY}.0); let b = (i + 1.5 + w3 / (w2 + w3)) / vec2f(${NX}.0, ${NY}.0); let k = w2 + w3;
    return mix(mix(tex.${name}(a), tex.${name}(vec2f(b.x, a.y)), k.x), mix(tex.${name}(vec2f(a.x, b.y)), tex.${name}(b), k.x), k.y);
  }
`;
const CHROME = `
  // a room at noon in a mirror: white above the horizon, near black below it, a warm thin line between
  fn chrome(n: vec3f, at: vec2f) -> vec3f {
    let r = 2.0 * n.z * n.xy + at * vec2f(0.0006, 0.0005) + u.look;
    let e = r.y + 0.30 + 0.05 * sin(r.x * 2.6 + 0.9);
    let fw = max(fwidth(e), 0.0004); let w = min(fw, 0.25);
    var sky = mix(vec3f(1.0, 0.992, 0.97), vec3f(0.80, 0.812, 0.815), smoothstep(0.02, 0.30, e));
    sky = mix(sky, vec3f(0.50, 0.522, 0.538), smoothstep(0.28, 0.60, e));
    sky = mix(sky, vec3f(0.27, 0.285, 0.30), smoothstep(0.58, 0.86, e));
    sky = mix(sky, mix(vec3f(0.97, 0.975, 0.975), vec3f(0.80, 0.815, 0.82), smoothstep(0.90, 1.25, e)), smoothstep(0.885 - w, 0.885 + w, e));
    var ground = mix(vec3f(0.028, 0.025, 0.024), vec3f(0.15, 0.135, 0.125), smoothstep(0.02, 0.34, -e));
    ground = mix(ground, vec3f(0.36, 0.335, 0.315), smoothstep(0.30, 0.66, -e));
    ground = mix(ground, mix(vec3f(0.72, 0.695, 0.665), vec3f(0.40, 0.38, 0.36), smoothstep(0.66, 0.98, -e)), smoothstep(0.655 - w, 0.655 + w, -e));
    var c = mix(ground, sky, smoothstep(-w, w, e));
    // a hair wide wherever it runs, over a flat place as over a steep one
    let line = max(min(0.030, 1.6 * fw), 0.75 * fw);
    c = mix(c, vec3f(1.0, 0.60, 0.24), 0.8 * bell((e + line + w * 0.4) / line) * min(1.0, 0.034 / line));
    // a tall window to the right
    return mix(c, vec3f(0.985), 0.7 * smoothstep(0.075 + w, 0.055, abs(r.x - 0.74)) * smoothstep(0.02, 0.12, e) * smoothstep(0.78, 0.50, e));
  }
`;
const GEL = `
  // clear jelly dyed orange. The light goes in at the upper left, where only its skin shines, and gathers inside the far
  // edge; where the skin turns away it is dark and full of colour. deep: 0 thin .. 1 thick
  fn gel(n: vec3f, deep: f32, lit: f32) -> vec3f {
    let far = dot(n.xy, vec2f(0.42, -0.907));
    var c = mix(u.dark, u.gel, smoothstep(0.02, 0.62, deep) * 0.75 + 0.25);
    c = mix(c, u.dark, smoothstep(0.0, 0.85, -far) * 0.62);
    c = mix(c, u.hot, smoothstep(-0.12, 0.72, far) * 0.92);
    c = mix(c, vec3f(1.0, 0.80, 0.36), smoothstep(0.42, 0.86, far) * smoothstep(0.10, 0.48, n.z) * (0.62 + 0.3 * lit));
    c = mix(c, u.dark * 0.72, smoothstep(0.52, 0.93, 1.0 - n.z) * 0.92);
    return c * (0.88 + 0.16 * lit);
  }
  // the room in its wet skin: x a long soft window, y a small sharp lamp
  fn gloss(n: vec3f, at: vec2f) -> vec2f {
    let r = 2.0 * n.z * n.xy + at * vec2f(0.0006, 0.0005) + u.look;
    let e = r.y * 0.90 - r.x * 0.44; let w = clamp(fwidth(e), 0.01, 0.2);
    let window = smoothstep(0.40 - w, 0.40 + w, e) * (1.0 - smoothstep(0.93 - w, 0.93 + w, e)) * (0.16 + 0.52 * smoothstep(0.38, 0.92, e));
    let lamp = 1.0 - smoothstep(0.075, 0.085 + 2.0 * w, length((r - vec2f(-0.36, 0.60)) * vec2f(0.8, 1.3)));
    return vec2f(window, lamp);
  }
`;
const METAL = `
  // brushed in circles around a point: fine grain along the circle, light in two fans
  fn brushed(q: vec2f, fans: f32) -> vec3f {
    let l = length(q); let a = atan2(q.y, q.x);
    let g = 0.6 * noise(vec2f(l * 1.9, a * 5.0)) + 0.4 * noise(vec2f(l * 4.3 + 9.0, a * 11.0 + 3.0));
    let fan = pow(abs(cos(a * 1.0 - 2.2)), 5.0) + 0.45 * pow(abs(cos(a - 0.75)), 9.0);
    return vec3f(0.640, 0.648, 0.650) * (0.88 + 0.24 * g) + vec3f(0.33, 0.33, 0.325) * fan * fans * (0.65 + 0.6 * g);
  }
`;
const DISPLAY = `
  // dark glass with depth: d is the distance to its edge, y how high in it (-1..1)
  fn dark(d: f32, p: vec2f, y: f32) -> vec3f {
    var c = mix(vec3f(0.120, 0.060, 0.030), vec3f(0.050, 0.028, 0.018), smoothstep(-1.0, 0.5, y));
    c *= 0.93 + 0.07 * step(0.5, fract(p.y * 0.5));
    c *= 0.35 + 0.65 * smoothstep(0.0, 13.0 + 7.0 * y, -d);
    return c;
  }
`;

const SKIN = { dark: "#a82300", gel: "#ff6508", hot: "#ffa22e", look: [0, 0] };

export default function ({ THREE, kit }) {
  const deck = kit.deck, song = kit.song, empty = !song.title && !song.duration;
  kit.memo.tray ??= true;

  // ---- the forms, blown once and kept for the next song
  kit.memo.forms ??= { body: blow(THREE, bodyAt, metalAt, 27), tray: blow(THREE, trayAt, jellyAt, 24) };
  const form = (px) => { const t = kit.keep(new THREE.DataTexture(px, NX, NY, THREE.RGBAFormat, THREE.HalfFloatType)); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  const body = form(kit.memo.forms.body), tray = form(kit.memo.forms.tray);
  const table = (w, h) => { const t = kit.keep(new THREE.DataTexture(new Uint16Array(w * h * 4), w, h, THREE.RGBAFormat, THREE.HalfFloatType)); t.minFilter = t.magFilter = THREE.LinearFilter; t.put = (i, j, ...v) => v.forEach((x, k) => { t.image.data[(j * w + i) * 4 + k] = THREE.DataUtils.toHalfFloat(x); }); t.needsUpdate = true; return t; };

  const shade = (layer, code, o) => kit.shade(layer, TOOLS + code, o);
  const layer = kit.layer(), low = new THREE.Group();
  layer.add(low); // what slides: the tray and all that is in it

  // ---- the tray: jelly with a list and ten sliders in it
  const jelly = shade(low, SHAPES + FORM("tray") + GEL + `
    fn paint(q: vec2f, uv: vec2f) -> vec4f {
      let p = q + vec2f(117.0, -125.0); let on = p + vec2f(u.up * -0.2, u.up);
      let wob = u.shake * vec2f(sin(p.y * 0.05 + u.now * 9.0), sin(p.x * 0.032 + u.now * 11.0)) * smoothstep(-60.0, -240.0, p.y);
      let f = form(p + wob); let high = sqrt(max(f.g, 0.0));
      let n = normalize(vec3f(-f.ba, 2.0 * high + 0.6)); let far = dot(n.xy, vec2f(0.42, -0.907));
      let part = min(sdBox(p - vec2f(${LIST.x}.0, ${LIST.y}.0), vec2f(${LIST.w}.0, ${LIST.h}.0), 24.0), sdBox(p - vec2f(${EQ.x}.0, ${EQ.y}.0), vec2f(${EQ.w}.0, ${EQ.h}.0), 24.0));
      let edge = -f.r; let deep = clamp(high / 26.0, 0.0, 1.0);
      // not quite even, as set jelly is
      let cloud = noise(p * 0.035 + vec2f(3.0, u.now * 0.05)) * 0.65 + noise(p * 0.09 + 7.0) * 0.35;
      var c = gel(n, deep * (0.72 + 0.5 * cloud), u.glow);
      // the light that crossed it all, on the inside of the far edge: a broad glow and one thin line
      let side = smoothstep(0.10, 0.80, far);
      c += vec3f(0.55, 0.36, 0.10) * bell((edge - 9.0) / 5.0) * side * (0.35 + 0.3 * u.glow);
      c = mix(c, vec3f(1.0, 0.93, 0.70), 0.85 * bell((edge - 3.4) / 0.95) * smoothstep(0.35, 0.95, far));
      // what stands in it keeps the light away
      c = mix(c, u.dark * 0.42, exp(-max(part, 0.0) / 3.4) * 0.80);
      // air caught in it: dark above, light below, a spark
      var air = array<vec3f, 8>(vec3f(-176.0, -158.0, 4.2), vec3f(-184.0, -146.0, 2.2), vec3f(-171.0, -196.0, 2.6), vec3f(177.5, -131.0, 2.8), vec3f(178.5, -141.0, 1.7), vec3f(404.0, -151.0, 3.4), vec3f(413.0, -226.0, 4.4), vec3f(401.0, -232.0, 2.4));
      for (var i = 0; i < 8; i++) {
        let o = p + wob - air[i].xy; let r = air[i].z; let l = length(o) / r; let y = dot(o, vec2f(-0.42, 0.907)) / r; let ball = smoothstep(1.0 + 0.5 / r, 1.0 - 0.5 / r, l);
        c = mix(c, u.dark * 0.8, ball * smoothstep(0.35, 1.0, l) * smoothstep(-0.3, 0.9, y) * 0.75);
        c = mix(c, vec3f(1.0, 0.88, 0.58), ball * smoothstep(0.30, 0.95, l) * smoothstep(0.0, 0.9, -y) * 0.9);
        c = mix(c, vec3f(1.0), smoothstep(0.42, 0.18, length(o - r * vec2f(-0.30, 0.42)) / r) * 0.9);
      }
      // the machine's shadow falls into it: soft, and red where the light still seeps through
      let b = tex.body(grid(on + vec2f(-6.0, 12.0))).r; let b2 = tex.body(grid(on + vec2f(-2.0, 4.0))).r;
      c = mix(c, u.dark * 0.36, smoothstep(13.0, -9.0, b) * 0.88); c *= 1.0 - 0.6 * smoothstep(5.0, -2.0, b2);
      let g = gloss(n, p); let free = smoothstep(-6.0, 10.0, b);
      c = mix(c, vec3f(1.0, 0.985, 0.96), max(g.x * 0.85, g.y * 0.96) * (0.25 + 0.75 * free));
      // where it is thin the desk shows through
      let a = mix(0.70, 0.97, smoothstep(0.0, 9.0, edge));
      return vec4f(c, inside(f.r) * a * smoothstep(12.0, 10.0, on.y));
    }`, { w: 650, h: 290, x: 117, y: -125, uniforms: { ...SKIN, up: 0, glow: 0, shake: 0 }, textures: { tray, body } });

  const mark = (g, x, y) => { g.fillStyle = "#ff0000"; g.beginPath(); g.moveTo(x, y - 5.2); g.bezierCurveTo(x + 1, y - 2.5, x + 3.6, y - 0.8, x + 3.6, y + 1.5); g.arc(x, y + 1.5, 3.6, 0, Math.PI); g.bezierCurveTo(x - 3.6, y - 0.8, x - 1, y - 2.5, x, y - 5.2); g.fill(); };
  /** as much of a text as fits */
  const cut = (g, s, w) => { if (g.measureText(s).width <= w) return s; let a = 0, b = s.length; while (a < b) { const k = (a + b + 1) >> 1; if (g.measureText(s.slice(0, k) + "…").width <= w) a = k; else b = k - 1; } return s.slice(0, a).trimEnd() + "…"; };
  const SPAN = 24, WIDE = LIST.w * 2 - 16;
  let base = 0, NO = 27;
  // white: names; grey: the rest; pure red: the mark of a song with a theme
  const names = kit.canvas(WIDE, SPAN * LIST.row, (g) => {
    g.fillStyle = "#000"; g.fillRect(0, 0, WIDE, SPAN * LIST.row);
    g.textBaseline = "alphabetic";
    for (let k = 0; k < SPAN; k++) {
      const s = deck.list[base + k], y = k * LIST.row + 12;
      if (!s) break;
      g.font = `10px ${FACE}`; g.fillStyle = "#8a8a8a"; g.textAlign = "right"; g.fillText(String(base + k + 1), NO - 7, y - 0.5);
      g.font = `11px ${FACE}`; g.fillStyle = "#a8a8a8"; g.fillText(kit.time(s.duration), WIDE - 13, y);
      if (s.themed) mark(g, WIDE - 52, y - 4);
      const room = WIDE - NO - 64;
      g.textAlign = "left"; g.font = `12px ${FACE}`; g.fillStyle = "#fff";
      const name = cut(g, s.title, s.artist ? room * 0.72 : room), w = g.measureText(name).width;
      g.fillText(name, NO, y);
      if (s.artist && room - w > 40) { g.font = `11px ${FACE}`; g.fillStyle = "#a2a2a2"; g.fillText(cut(g, s.artist, room - w - 10), NO + w + 9, y); }
    }
  });
  let saying = "";
  const status = kit.canvas(WIDE, 16, (g) => {
    g.fillStyle = "#000"; g.fillRect(0, 0, WIDE, 16);
    const [a, b] = saying.split("\t");
    g.font = `10.5px ${FACE}`; g.fillStyle = "#fff"; g.textAlign = "left"; g.fillText(a, 8, 11.5);
    if (b) { g.textAlign = "right"; g.fillText(b, WIDE - 12, 11.5); }
  });
  const list = shade(low, DISPLAY + `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let d = sdBox(p, vec2f(${LIST.w}.0, ${LIST.h}.0), 24.0); let y = p.y / ${LIST.h}.0;
      let lip = normalize(vec2f(dpdx(d), dpdy(d)) + 0.00001) * vec2f(1.0, -1.0);
      let inner = d + 3.5;
      var c = dark(inner, p, y);
      let down = ${LIST.top}.0 - p.y; let row = down / ${LIST.row}.0 + u.scroll; let i = floor(row); let on = f32(abs(i - u.at) < 0.5); let over_ = f32(abs(i - u.row) < 0.5);
      let room = step(0.0, down) * step(down, ${LIST.row * LIST.rows}.0) * step(-0.5, i) * step(i, u.count - 0.5);
      let bar = room * inside(sdBox(vec2f(p.x, (fract(row) - 0.5) * ${LIST.row}.0), vec2f(${WIDE / 2 - 9}.0, 7.5), 4.0));
      let gloss_ = 0.75 + 0.5 * step(fract(row), 0.46);
      c = mix(c, vec3f(0.46, 0.155, 0.015) * gloss_, bar * on * (0.75 + 0.25 * u.beat));
      c += vec3f(0.26, 0.12, 0.045) * bar * over_ * (1.0 - 0.5 * on) * (0.6 + 0.6 * u.held);
      let t = tex.names(vec2f((p.x + ${WIDE / 2}.0) / ${WIDE}.0, 1.0 - clamp((row - u.base) / ${SPAN}.0, 0.0, 1.0))).rgb * room;
      let ink = mix(mix(vec3f(1.0, 0.93, 0.83), vec3f(1.0, 0.99, 0.95), over_), vec3f(1.0, 0.90, 0.72), on);
      c += ink * t.g * 0.95 + vec3f(1.0, 0.47, 0.06) * clamp(t.r - t.g, 0.0, 1.0);
      // how far down the list it is
      let run = (down - 9.0) / ${LIST.row * LIST.rows - 14}.0; let part = clamp(${LIST.rows}.0 / max(u.count, 1.0), 0.08, 1.0); let first = u.scroll / max(u.count, 1.0);
      let rail = inside(abs(p.x - ${WIDE / 2 - 4}.0) - 1.3) * step(0.0, run) * step(run, 1.0) * step(part, 0.99);
      c = mix(c, mix(vec3f(0.16, 0.08, 0.04), vec3f(1.0, 0.52, 0.10), step(first, run) * step(run, first + part)), rail);
      // the line under it
      let foot = -p.y - ${LIST.row * LIST.rows - LIST.top}.0;
      c = mix(c, c * 0.35, step(0.0, foot)); c += vec3f(0.28, 0.12, 0.04) * bell((foot - 0.6) / 0.6);
      c += vec3f(1.0, 0.56, 0.16) * tex.status(vec2f((p.x + ${WIDE / 2}.0) / ${WIDE}.0, 1.0 - clamp((foot - 0.5) / 16.0, 0.0, 1.0))).g * step(0.5, foot);
      // glass over it: a soft fold of light in the upper corner
      let fold = p.y - ${LIST.h}.0 + 30.0 + 0.0011 * (p.x + 60.0) * (p.x + 60.0);
      c += vec3f(0.115, 0.105, 0.095) * smoothstep(-0.7, 0.7, fold) * smoothstep(0.0, 34.0, fold + 6.0) * inside(inner + 2.0);
      // the rubber around it, its far side in the light
      let face = dot(lip, vec2f(-0.42, 0.91));
      let rub = vec3f(0.065, 0.05, 0.045) + vec3f(0.55, 0.36, 0.22) * clamp(-face, 0.0, 1.0) * bell((d + 0.9) / 0.8) + vec3f(0.15) * clamp(face, 0.0, 1.0) * bell((d + 3.0) / 0.7);
      return vec4f(mix(rub, c, inside(inner)), inside(d));
    }`, { w: LIST.w * 2 + 4, h: LIST.h * 2 + 4, x: LIST.x, y: LIST.y, uniforms: { scroll: 0, at: -1, row: -1, count: 0, base: 0, held: 0 }, textures: { names, status } });

  const values = table(16, 1);
  const print = kit.canvas(EQ.w * 2, EQ.h * 2, (g, w, h) => {
    g.fillStyle = "#fff"; g.fillRect(0, 0, w, h);
    g.fillStyle = "#000"; g.textAlign = "center"; g.font = `bold 8px ${FACE}`;
    HERTZ.forEach((s, i) => g.fillText(s, w / 2 + (i - 4.5) * EQ.step, h - 11));
    g.fillRect(0, 0, 0, 0);
  });
  const sliders = shade(low, METAL + CHROME + `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let d = sdBox(p, vec2f(${EQ.w}.0, ${EQ.h}.0), 24.0);
      let lip = normalize(vec2f(dpdx(d), dpdy(d)) + 0.00001) * vec2f(1.0, -1.0); let face = dot(lip, vec2f(-0.42, 0.91));
      let o = p - vec2f(0.0, ${EQ.up}.0);
      let g = 0.55 * noise(vec2f(p.x * 0.05, p.y * 2.3)) + 0.45 * noise(vec2f(p.x * 0.13 + 7.0, p.y * 5.1));
      var c = vec3f(0.655, 0.662, 0.665) * (0.88 + 0.24 * g) * (1.0 + 0.16 * sin(p.x * 0.022 + p.y * 0.012 + 1.6 + u.look.x * 4.0));
      let i = clamp(floor(o.x / ${EQ.step} + 5.0), 0.0, 9.0); let x = o.x - (i - 4.5) * ${EQ.step};
      let v = tex.values(vec2f((i + 0.5) / 16.0, 0.5)); let y1 = v.x * ${EQ.slot}.0;
      // marks beside the slots
      let step_ = abs(fract(o.y / 11.0 + 0.5) - 0.5) * 11.0; let long = select(4.6, 6.4, abs(o.y) < 3.0);
      let tick = inside(max(step_ - 0.45, max(abs(x) - long, abs(o.y) - ${EQ.slot + 1}.0)));
      c = mix(c, vec3f(0.18), tick * 0.7);
      // a slot, the light in it up to the bead, the bead
      let s = sdBox(vec2f(x, o.y), vec2f(3.1, ${EQ.slot + 4}.0), 3.1);
      c = mix(c, vec3f(0.93), 0.75 * bell((s - 0.9) / 0.7) * smoothstep(-0.5, 1.0, x * 0.4 - o.y * 0.02));
      c = mix(c, vec3f(0.035, 0.028, 0.025), inside(s));
      let lit = sdBox(vec2f(x, o.y - y1 * 0.5), vec2f(1.35, abs(y1) * 0.5 + 0.6), 1.2);
      let tone = mix(vec3f(0.30, 0.14, 0.06), vec3f(1.0, 0.50, 0.08), u.on);
      c = mix(c, tone, inside(lit)); c += vec3f(1.0, 0.38, 0.04) * exp(-max(lit, 0.0) / 2.6) * 0.55 * u.on * (0.7 + 0.5 * v.z);
      let b = vec2f(x, o.y - y1); let r = 6.3 + v.y * 0.8; let l = length(b);
      c *= 1.0 - 0.55 * smoothstep(5.0, -2.0, length(b + vec2f(-1.2, 3.0)) - r);
      let n = normalize(vec3f(b / r * 0.96, sqrt(max(1.0 - dot(b, b) / (r * r), 0.0)) + 0.05));
      c = mix(c, chrome(n, vec2f(0.0)) + vec3f(0.3, 0.14, 0.04) * v.y, inside(l - r));
      c = mix(c, vec3f(0.12), tex.print(uv * vec2f(${(EQ.w * 2 + 4) / (EQ.w * 2)}, ${(EQ.h * 2 + 4) / (EQ.h * 2)}) - vec2f(${1 / EQ.w}, ${1 / EQ.h})).r * -0.8 + 0.8);
      // two screws, the edge
      for (var k = 0; k < 2; k++) {
        let q = p - vec2f(select(-1.0, 1.0, k == 1) * ${EQ.w - 13}.0, ${EQ.h - 13}.0); let m = length(q); let t = rot(q, 0.6 + f32(k) * 1.9);
        c *= 1.0 - 0.6 * smoothstep(5.6, 4.0, m) * smoothstep(3.4, 4.4, m);
        c = mix(c, vec3f(0.80) + 0.20 * dot(q, vec2f(-0.42, 0.91)) / 4.0, inside(m - 4.0));
        c = mix(c, vec3f(0.13), inside(max(abs(t.x) - 2.6, abs(t.y) - 0.6)));
      }
      c *= 1.0 - 0.35 * smoothstep(-9.0, 0.0, d) * clamp(face, 0.0, 1.0);
      c = mix(c, vec3f(0.98), 0.8 * bell((d + 3.0) / 0.8) * clamp(-face + 0.15, 0.0, 1.0));
      c = mix(c, vec3f(0.05, 0.035, 0.03), inside(-2.0 - d));
      return vec4f(c, inside(d));
    }`, { w: EQ.w * 2 + 4, h: EQ.h * 2 + 4, x: EQ.x, y: EQ.y, uniforms: { on: 1, look: [0, 0] }, textures: { values, print } });

  // the thermometer's line, from its bulb to its tip
  const axis = [TIP.x - BULB.x, TIP.y - BULB.y], tall = Math.round(len(...axis)), dirn = axis.map((x) => x / tall), LOW = 30, HIGH = tall - 16;

  // ---- the machine: one drop of chrome with holes in it, and the plates that lie in the holes
  const machine = shade(layer, SHAPES + FORM("body") + CHROME + METAL + `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let f = form(p); let q = p - LENS; let l = length(q);
      let dw = wordsAt(p); let dk = deckAt(p); let db = length(p - vec2f(${BULB.x}.0, ${BULB.y}.0)) - 27.0;
      let hole = min(min(dw, dk), min(l - ${LENS.ring}.0, db));
      let n = normalize(vec3f(-f.ba * 0.92, 2.0 * sqrt(max(f.g, 0.0)) + 0.35));
      var c = chrome(n, p);
      // it sees the jelly under it and the light in its windows
      let floor_ = clamp(-n.y, 0.0, 1.0) * smoothstep(60.0, -60.0, p.y) * smoothstep(-190.0, -120.0, p.x);
      c += vec3f(0.55, 0.19, 0.02) * floor_ * 0.75;
      c += vec3f(0.85, 0.32, 0.04) * u.light * exp(-max(dw, 0.0) / 5.0) * 0.55 * clamp(0.4 + n.y * sign(p.y - ${WORDS.y}.0) * -1.0, 0.0, 1.0);
      // the thermometer throws a shadow, with a little of its orange in it
      let rod = sdSegment(p, vec2f(${BULB.x + 3}.0, ${BULB.y - 2}.0), vec2f(${TIP.x + 17}.0, ${TIP.y - 11}.0));
      c *= 1.0 - 0.55 * smoothstep(12.0, 3.0, rod); c += vec3f(0.42, 0.14, 0.01) * bell(rod / 3.6) * smoothstep(3.0, -3.0, (p.y - ${BULB.y}.0) - mix(${LOW}.0, ${HIGH}.0, u.dye) * ${dirn[1].toFixed(4)});
      // where two shells meet
      let seam = length(p - vec2f(470.0, 30.0)) - 166.0; let at = step(0.0, p.x) * step(1.5, hole);
      c = mix(c, vec3f(0.03), at * 0.85 * bell(seam / 0.75)); c = mix(c, vec3f(1.0), at * 0.6 * bell((seam + 1.6) / 0.7));
      c = mix(c, vec3f(0.10, 0.09, 0.085), 0.85 * smoothstep(-1.9, -0.5, f.r));

      // the plate
      let k = p - vec2f(${PLAY.x}.0, ${PLAY.y}.0);
      var m = brushed(k, 0.75);
      let dkx = deckAt(p + vec2f(0.8, 0.0)) - deckAt(p - vec2f(0.8, 0.0)); let dky = deckAt(p + vec2f(0.0, 0.8)) - deckAt(p - vec2f(0.0, 0.8));
      let face = dot(normalize(vec2f(dkx, dky) + 0.0001), vec2f(-0.42, 0.91));
      m *= 1.0 - 0.60 * exp(min(dk, 0.0) / 7.0) * clamp(face + 0.25, 0.0, 1.0);
      m = mix(m, vec3f(1.0), 0.75 * bell((dk + 2.6) / 0.8) * clamp(-face, 0.0, 1.0));
      // a little vent, the well of the strip
      let vx = (p.x - 98.0) / 7.0; let vi = clamp(floor(vx), 0.0, 30.0); let vq = vec2f((vx - vi - 0.5) * 7.0 + (p.y + 19.0) * 0.32, p.y + 19.0); let vd = sdBox(vq, vec2f(1.6, 7.0), 1.6);
      m = mix(m, vec3f(1.0), 0.6 * bell((vd - 0.7) / 0.6) * smoothstep(-0.5, 1.5, vq.x - vq.y * 0.3));
      m = mix(m, vec3f(0.03) + vec3f(0.55, 0.18, 0.02) * u.light * smoothstep(2.0, -7.0, vq.y), inside(vd));
      let sd = sdBox(p - vec2f(${STRIP.x}.0, ${STRIP.y}.0), vec2f(${STRIP.w}.0, ${STRIP.h}.0), 15.0);
      m = mix(m, vec3f(0.98), 0.7 * bell((sd - 1.0) / 0.8) * smoothstep(0.3, -0.6, (p.y - ${STRIP.y}.0) / 18.0));
      m *= 1.0 - 0.5 * exp(-max(sd, 0.0) / 3.0) * smoothstep(-0.4, 0.9, (p.y - ${STRIP.y}.0) / 18.0);
      // screws
      var ks = array<vec3f, 3>(vec3f(-133.0, -20.0, 0.5), vec3f(-66.0, 31.0, 1.4), vec3f(-2.0, 31.0, 2.4));
      for (var i = 0; i < 3; i++) {
        let s = p - ks[i].xy; let r = length(s); let t = rot(s, ks[i].z);
        m *= 1.0 - 0.65 * smoothstep(6.0, 4.3, r) * smoothstep(3.6, 4.6, r);
        m = mix(m, vec3f(0.78) + 0.24 * dot(s, vec2f(-0.42, 0.91)) / 4.2, inside(r - 4.2));
        m = mix(m, vec3f(0.12), max(inside(max(abs(t.x) - 2.7, abs(t.y) - 0.62)), inside(max(abs(t.y) - 2.7, abs(t.x) - 0.62))));
      }
      c = mix(c, m, inside(dk));

      // the ring around the lens, with sixty marks
      var ring = brushed(q, 1.0);
      let a = atan2(q.x, q.y) / TAU * 60.0; let near = abs(fract(a + 0.5) - 0.5) / 60.0 * TAU * l; let five = step(abs(fract((floor(a + 0.5)) / 5.0 + 0.5) - 0.5), 0.05);
      ring = mix(ring, vec3f(0.10), 0.8 * inside(max(near - mix(0.35, 0.7, five), abs(l - 137.8) - mix(1.2, 1.9, five))));
      let lens = l - ${LENS.ring}.0; let up = dot(q / max(l, 1.0), vec2f(-0.42, 0.91));
      ring *= 1.0 - 0.6 * exp(min(lens, 0.0) / 4.0) * clamp(up + 0.2, 0.0, 1.0);
      ring = mix(ring, vec3f(1.0), 0.6 * bell((lens + 1.2) / 0.7) * clamp(-up, 0.0, 1.0));
      c = mix(c, ring, inside(lens));
      // rubber round the window and in the socket
      c = mix(c, vec3f(0.055, 0.05, 0.048), max(inside(dw), inside(db)));
      // every hole has a dark line and, below, a light one
      c = mix(c, vec3f(0.02), 0.85 * bell(hole / 0.8));
      return vec4f(c, inside(f.r));
    }`, { w: 900, h: 520, uniforms: { look: [0, 0], light: 0, dye: 1 }, textures: { body } });

  // ---- the porthole
  const level = Math.max(0, Math.log2(640 / (178 * (names.image.width / WIDE))));
  const lens = shade(layer, CHROME + `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let l = length(p); let a = fract(atan2(p.x, p.y) / TAU + 1.0); let dir = p / max(l, 0.001);
      let up = dot(dir, vec2f(-0.42, 0.91));
      // the channel: light where the song has been, a bead of mercury where it is
      let v = (l - ${LENS.seek}.0) / 5.0;
      var c = vec3f(0.050, 0.040, 0.036) + vec3f(0.16, 0.15, 0.14) * bell((v + 0.35) * 4.0) * clamp(up, 0.0, 1.0);
      let ba = ${GAP} + u.where_ * (TAU - ${2 * GAP}); let been = step(a * TAU, ba) * u.any; let hotness = 0.80 + 0.20 * u.hover + 0.25 * u.level;
      c = mix(c, mix(vec3f(0.62, 0.17, 0.0), mix(vec3f(1.0, 0.44, 0.04), vec3f(1.0, 0.86, 0.55), exp(-v * v * 9.0)), exp(-v * v * 1.6)) * hotness, been);
      c *= 1.0 - 0.75 * smoothstep(0.55, 1.0, abs(v));
      c = mix(c, vec3f(0.92), 0.5 * bell((abs(v) - 1.05) / 0.10) * clamp(-up * sign(v), 0.0, 1.0));
      let around = smoothstep(5.6, 5.0, abs(l - ${LENS.seek}.0));
      var alpha = around;
      // rubber, then the well
      let gasket = inside(l - 121.0); alpha = max(alpha, gasket);
      let round = (l - 118.0) / 3.0;
      c = mix(c, vec3f(0.06, 0.055, 0.052) + 0.30 * bell((round - 0.1 * up) * 2.4) * clamp(up + 0.1, 0.0, 1.0), gasket);
      let glass = inside(l - 115.5);
      // thick glass pulls the picture outwards near its rim
      let bend = 1.0 - 0.07 * pow(l / 115.0, 4.0); let q = p * bend; let r = l * bend;
      var w = vec3f(0.055, 0.032, 0.022) * (0.5 + 0.5 * smoothstep(116.0, 90.0, r));
      // teeth of light, the lows at the bottom
      let side = abs(fract(a + 0.5) - 0.5) * 2.0; let n = 32.0; let i = floor((1.0 - side) * n); let mid = (1.0 - (i + 0.5) / n) * 0.5;
      let off = (side * 0.5 - mid) * TAU * r; let tall = (r - 94.5) / 3.35; let j = floor(tall);
      let v0 = tex.bands(vec2f((i + 0.5) / n, 0.5)).x; let v1 = pow(v0, 0.85) * 5.6;
      let tooth = inside(max(abs(off) - 3.0, abs((tall - j - 0.5) * 3.35) - 1.12)) * step(0.0, j) * step(j, 4.0);
      let lit = clamp(v1 - j, 0.0, 1.0);
      let tone = mix(vec3f(1.0, 0.36, 0.02), vec3f(1.0, 0.90, 0.66), smoothstep(1.0, 4.0, j));
      w = mix(w, mix(vec3f(0.17, 0.085, 0.05), tone, lit), tooth);
      w += vec3f(0.8, 0.26, 0.02) * exp(-abs(r - 97.0) / 7.0) * 0.22 * v0;
      // the disc
      let s = rot(q, u.turn); let disc = inside(r - 90.0) * u.any;
      var d = tex.cover(clamp(s / 178.0 + 0.5, vec2f(0.0), vec2f(1.0)), ${level.toFixed(3)}).rgb;
      let ang = atan2(q.y, q.x);
      let mirror = vec3f(0.74, 0.75, 0.75) + vec3f(0.25) * cos(ang * 2.0 - 4.4);
      d = mix(d, mirror, max(inside(-(r - 87.4)), inside(r - 19.0)));
      d *= 1.0 - 0.5 * (bell((r - 87.4) / 0.7) + bell((r - 19.0) / 0.8));
      let fan = pow(abs(cos(ang - 2.25)), 22.0) + 0.45 * pow(abs(cos(ang - 0.62)), 40.0);
      let fine = 0.7 + 0.6 * noise(vec2f(r * 2.2, 4.0));
      d += (vec3f(0.34, 0.32, 0.28) + 0.10 * cos(vec3f(0.0, 1.4, 2.6) + r * 0.11 + ang * 2.0) * vec3f(1.0, 0.9, 0.5)) * fan * fine * smoothstep(14.0, 30.0, r);
      w = mix(w, vec3f(0.0), 0.65 * smoothstep(96.0, 88.0, r) * (1.0 - disc) * u.any);
      w = mix(w, d, disc);
      // the bare well: turned metal
      let rings = 0.5 + 0.5 * sin(r * 1.05); let bare = vec3f(0.17, 0.155, 0.145) * (0.75 + 0.35 * rings) + 0.20 * fan * (0.6 + 0.5 * rings);
      w = mix(w, bare * smoothstep(92.0, 70.0, r + 8.0 * up), inside(r - 90.0) * (1.0 - u.any));
      // the hub
      let hub = r - 13.0; w *= 1.0 - 0.6 * smoothstep(5.0, -1.0, length(q + vec2f(-1.5, 4.0)) - 13.0);
      let e = clamp(r / 13.0, 0.0, 1.0); let hn = normalize(vec3f(dir * mix(-0.25 * e, 0.92, smoothstep(0.55, 0.95, e)), 1.02 - e * 0.55));
      w = mix(w, chrome(hn, vec2f(0.0)), inside(hub));
      w = mix(w, vec3f(0.03), 0.8 * inside(abs(r - 4.2) - 1.4) * step(0.0, 1.0));
      // the glass: a dome with the room in it
      w *= 1.0 - 0.55 * smoothstep(92.0, 116.0, l) * clamp(0.35 + 0.65 * up, 0.0, 1.0);
      let sheen = length(p - vec2f(26.0, -92.0)) - 158.0 + 10.0 * dir.x;
      let gl = smoothstep(-0.6, 0.6, sheen) * inside(l - 110.0) * smoothstep(-8.0, 60.0, sheen + 10.0);
      w = mix(w, vec3f(1.0, 0.995, 0.98), gl * 0.62);
      w += vec3f(1.0, 0.93, 0.82) * 0.42 * bell((l - 109.5) / 2.6) * pow(clamp(dot(dir, vec2f(0.55, -0.835)), 0.0, 1.0), 5.0);
      c = mix(c, w, glass);
      // the stop at twelve, then the bead, over all of it
      let post_ = sdBox(p - vec2f(0.0, ${LENS.seek}.0), vec2f(2.7, 7.6), 1.2); let pv = clamp(p.x / 2.7, -1.0, 1.0);
      c *= 1.0 - 0.6 * smoothstep(3.0, 0.0, sdBox(p - vec2f(1.2, ${LENS.seek - 1}.0), vec2f(2.7, 7.6), 1.2)) * around;
      c = mix(c, mix(vec3f(0.96, 0.96, 0.95), vec3f(0.36, 0.35, 0.345), smoothstep(-0.5, 0.9, pv)) * (0.80 + 0.2 * smoothstep(${LENS.seek - 8}.0, ${LENS.seek + 8}.0, p.y)), inside(post_)); alpha = max(alpha, inside(post_));
      c = mix(c, vec3f(0.04), 0.8 * bell(post_ / 0.7));
      let b = p - ${LENS.seek}.0 * vec2f(sin(ba), cos(ba)); let br = 7.4 + 1.2 * u.hover; let bl = length(b);
      let sh = 0.6 * smoothstep(5.0, -3.0, length(b + vec2f(-1.6, 3.2)) - br) * u.any;
      c *= 1.0 - sh; alpha = max(alpha, sh * inside(l - 141.0));
      let bn = normalize(vec3f(b / br * 0.95, sqrt(max(1.0 - dot(b, b) / (br * br), 0.0)) + 0.05));
      let bead = inside(bl - br) * u.any;
      c = mix(c, chrome(bn, vec2f(0.0)) + vec3f(0.35, 0.13, 0.0) * clamp(-bn.y, 0.0, 1.0), bead); alpha = max(alpha, bead);
      return vec4f(c, alpha);
    }`, { w: 296, h: 296, x: LENS.x, y: LENS.y, uniforms: { look: [0, 0], where_: 0, hover: 0, turn: 0, any: empty ? 0 : 1 }, textures: { cover: kit.cover, bands: kit.bands } });

  // ---- the window for the words
  // with words over it the name is small, in the corner; without them it has the middle to itself
  const lines = song.lines, calm = !lines.length, CLOCK = { w: 66, h: 20, x: 252, y: 183 };
  const HEAD = calm ? { x: -96, y: empty ? 143 : 156, h: 36, room: 392 } : { x: -128, y: 185, h: 22, room: CLOCK.x - CLOCK.w / 2 - 6 + 128 };
  let headW = 200;
  const drawHead = (g) => {
    g.fillStyle = "#000"; g.fillRect(0, 0, 4000, HEAD.h);
    g.textBaseline = "alphabetic"; g.fillStyle = "#fff"; g.font = empty ? `23px ${FACE}` : `bold ${calm ? 25 : 14}px ${FACE}`;
    const t = song.title || (empty ? "Bring your music here" : "Untitled");
    g.fillText(t, 1, calm ? 27 : 16);
    const w = g.measureText(t).width + 1;
    if (calm) return w + 2;
    g.fillStyle = "#b4b4b4"; g.font = `12px ${FACE}`; g.fillText(song.artist, w + 10, 16);
    return w + (song.artist ? 10 + g.measureText(song.artist).width : 0) + 2;
  };
  kit.canvas(8, 8, (g) => { headW = Math.min(1500, Math.ceil(drawHead(g))); }, 1);
  const head = kit.canvas(headW, HEAD.h, drawHead), long = headW > HEAD.room - 14, loop = headW + (calm ? 70 : 46);
  if (calm && !long) HEAD.x = Math.round(100 - headW / 2);
  // seven bars for a digit
  const BARS7 = ["abcdef", "bc", "abged", "abgcd", "fgbc", "afgcd", "afgedc", "abc", "abcdefg", "abcdfg"];
  let clockSays = "";
  const clock = kit.canvas(CLOCK.w, CLOCK.h, (g, w, h) => {
    g.fillStyle = "#000"; g.fillRect(0, 0, w, h);
    g.transform(1, 0, -0.12, 1, 2.4, 0);
    const bar = (x, y, across, on) => { g.fillStyle = on ? "#fff" : "#262626"; g.beginPath(); const L = across ? 7.6 : 7, T = 1.4; (across ? [[0, 0], [T, -T], [L - T, -T], [L, 0], [L - T, T], [T, T]] : [[0, 0], [T, T], [T, L - T], [0, L], [-T, L - T], [-T, T]]).forEach(([a, b], i) => (i ? g.lineTo(x + a, y + b) : g.moveTo(x + a, y + b))); g.fill(); };
    let x = w - 5;
    for (const c of [...clockSays].reverse()) {
      if (c === ":") { x -= 5; g.fillStyle = "#fff"; g.fillRect(x, 6, 2, 2); g.fillRect(x, 12, 2, 2); x -= 3.4; continue; }
      x -= 8.6;
      const on = BARS7[+c] ?? (c === "-" ? "g" : ""), y = 2.8;
      for (const [n, dx, dy, across] of [["a", 0.3, 0, 1], ["g", 0.3, 7.4, 1], ["d", 0.3, 14.8, 1], ["f", 0, 0.3, 0], ["b", 8.1, 0.3, 0], ["e", 0, 7.7, 0], ["c", 8.1, 7.7, 0]]) bar(x + dx, y + dy, across, on.includes(n));
      x -= 3.6;
    }
  });
  const box0 = { w: 480, h: 156, x: 68, y: WORDS.y };
  // the words: the line being sung, the one before it and the one after, gliding up
  const words = new Map(), MID = 92, MAX = 366, HAZE = [480, 76], SANS = '"Hiragino Sans", "PingFang SC", "Yu Gothic", sans-serif';
  // the light around what has been sung: the line and the one before it, small and coarse, blurred in the shader
  let lit = -1;
  const haze = kit.canvas(HAZE[0], HAZE[1] * 2, (g, w, h) => {
    g.fillStyle = "#000"; g.fillRect(0, 0, w, h);
    g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "alphabetic";
    for (const i of [lit - 1, lit]) { const t = words.get(i); if (t) { g.font = `600 ${t.px}px ${SANS}`; for (const c of t.chars) g.fillText(c.c, w / 2 + c.home.x, HAZE[1] * ((i & 1) + 0.5) - c.home.y + t.px * 0.37); } }
  }, 0.4);
  const pane = shade(layer, SHAPES + DISPLAY + `
    // at: height, size, strength, how far it is sung
    // at: height, size, strength, how far its row is sung; row: the height of that row
    fn haze_(p: vec2f, at: vec4f, half_: f32, row: f32) -> f32 {
      let q = (p - vec2f(${MID}.0, at.x)) / at.y; var sum = 0.0;
      for (var i = 0; i < 22; i++) {
        let k = f32(i) + 0.5; let o = vec2f(cos(k * 2.4), sin(k * 2.4)) * sqrt(k / 22.0) * 11.0; let x = q + o;
        sum += tex.haze(vec2f(clamp(x.x / ${HAZE[0]}.0 + 0.5, 0.0, 1.0), 1.0 - (half_ + 0.5) * 0.5 + clamp(x.y / ${HAZE[1] * 2}.0, -0.245, 0.245))).g * exp(-dot(o, o) / 38.0);
      }
      let done = mix(mix(smoothstep(at.w + 9.0, at.w - 7.0, q.x), 1.0, smoothstep(9.0, 15.0, q.y - row)), 0.0, smoothstep(-9.0, -15.0, q.y - row));
      return sum * at.z * done * smoothstep(${HAZE[1] / 2}.0, ${HAZE[1] / 2 - 7}.0, abs(q.y));
    }
    fn paint(o: vec2f, uv: vec2f) -> vec4f {
      let p = o + vec2f(${box0.x}.0, ${box0.y}.0); let d = wordsAt(p) + 4.0; let y = (p.y - ${WORDS.y}.0) / ${WORDS.h}.0;
      var c = dark(d, p, y);
      // a melt that the music heaves up from below
      let bx = clamp((p.x + 130.0) / 430.0, 0.0, 1.0);
      let bi = floor(bx * 15.0); let bf = smoothstep(0.0, 1.0, fract(bx * 15.0));
      let v = mix(tex.bands(vec2f((bi * 2.0 + 1.0) / 32.0, 0.5)).x, tex.bands(vec2f((bi * 2.0 + 3.0) / 32.0, 0.5)).x, bf);
      let top = ${WORDS.y - WORDS.h}.0 + 7.5 + 1.6 * sin(p.x * 0.045 + u.now * 0.9) + v * u.tall; let under = top - p.y;
      let melt = smoothstep(-0.8, 0.8, under);
      let warm = mix(vec3f(1.0, 0.52, 0.09), vec3f(0.36, 0.10, 0.0), smoothstep(0.0, 26.0 + u.tall * 0.4, under));
      c = mix(c, warm, melt * u.bright);
      c += vec3f(1.0, 0.75, 0.40) * bell((under - 1.0) / 1.0) * u.bright * 0.8 + vec3f(0.7, 0.22, 0.02) * exp(-max(-under, 0.0) / 9.0) * (1.0 - melt) * 0.35 * u.bright;
      c += vec3f(1.0, 0.30, 0.01) * (haze_(p, u.even, 0.0, u.rows.x) + haze_(p, u.odd, 1.0, u.rows.y)) * ${calm ? "0.0" : "0.115"};
      // name and time
      let at = p.x - ${HEAD.x}.0; let hx = at + u.slide; let hu = select(hx, hx - floor(hx / ${loop}.0) * ${loop}.0, ${long});
      let hv = (p.y - ${HEAD.y - HEAD.h / 2}.0) / ${HEAD.h}.0; let room = smoothstep(-2.0, mix(-1.0, 22.0, u.run), at) * select(1.0, smoothstep(${HEAD.room}.0, ${HEAD.room - 30}.0, at), ${long});
      let name = tex.head(vec2f(clamp(hu / ${headW}.0, 0.0, 1.0), clamp(hv, 0.0, 1.0))).g * step(hu, ${headW}.0) * step(0.0, hu) * step(0.0, hv) * step(hv, 1.0) * room;
      c += ${empty ? "vec3f(1.0, 0.74, 0.46)" : "vec3f(1.0, 0.90, 0.76)"} * name;
      let cq = (p - vec2f(${CLOCK.x}.0, ${CLOCK.y}.0)) / vec2f(${CLOCK.w}.0, ${CLOCK.h}.0) + 0.5; let inn = step(0.0, cq.x) * step(cq.x, 1.0) * step(0.0, cq.y) * step(cq.y, 1.0);
      let t = tex.clock(clamp(cq, vec2f(0.0), vec2f(1.0))).g * inn;
      c += vec3f(1.0, 0.50, 0.10) * t;
      c += vec3f(0.42, 0.17, 0.04) * inside(max(abs(p.y - 170.5) - 0.5, max(-128.0 - p.x, p.x - 284.0))) * (0.5 + 0.5 * smoothstep(284.0, 100.0, p.x)) * ${calm ? "0.0" : "1.0"};
      return vec4f(c, inside(d));
    }`, { ...box0, uniforms: { tall: 11, bright: 0.4, slide: 0, run: 0, even: [0, 1, 0, 0], odd: [0, 1, 0, 0], rows: [0, 0] }, textures: { bands: kit.bands, head, clock, haze } });

  const write = (l) => {
    // a long line takes two rows
    const o = { font: "gothic", weight: 600, size: 25, lineHeight: 1.14, color: "#fff0dc", sungColor: "#ff7f14" }, text = l.text || " ";
    let w = kit.text(layer, text, o), k = 0;
    if (w.w > MAX * 1.2) { const max = Math.max(MAX, w.w * 0.84 * 0.55); drop(w); w = kit.text(layer, text, { ...o, size: 21, max }); w.px = 21; } else w.px = 25;
    w.renderOrder = pane.renderOrder + 0.5;
    // the text leaves out the spaces where it breaks
    w.when = w.chars.map((c) => { let j = k; while (j < l.chars.length && l.chars[j].c !== c.c) j++; if (j < l.chars.length) k = j + 1; else j = Math.min(k, l.chars.length - 1); return l.chars[j]; });
    return w;
  };
  const drop = (w) => { layer.remove(w); kit.texts.delete(w); w.dispose(); };
  let focus = NaN, room = 0, deep = 11;
  const sing = (m) => {
    // before the first word the first line waits in the middle
    const goal = m.line ? m.line.i : 0, beams = [[0, 1, 0, 0], [0, 1, 0, 0]], rows = [0, 0];
    focus = !(Math.abs(focus - goal) < 2.5) ? goal : kit.follow(focus, goal, 0.13, m.dt);
    room = kit.follow(room, (words.get(goal)?.h ?? 0) > 30 ? 6 : 0, 0.13, m.dt);
    for (const [i, w] of words) if (Math.abs(i - focus) > 1.9) { drop(w); words.delete(i); }
    for (let i = Math.max(0, Math.ceil(focus - 1.6)); i <= Math.min(lines.length - 1, focus + 1.6); i++) {
      if (!words.has(i)) words.set(i, write(lines[i]));
      const w = words.get(i), k = i - focus, off = Math.min(1, Math.abs(k)), fit = Math.min(1, MAX / w.w), more = Math.min(8, (w.h > 30 ? (k > 0 ? 1 : 5) : 0) + room) * off * Math.sign(k);
      let far = -999, row = 99;
      w.scale.setScalar(fit * (1 - 0.40 * off));
      w.position.set(MID, 116 - (k > 0 ? 33 : 35) * k - more, 0);
      w.alpha = (1 - 0.52 * off) * clamp((1.6 - Math.abs(k)) / 0.5);
      for (const c of w.chars) { const t = w.when[c.i]; c.sung = t ? clamp((m.t - t.start) / Math.max(0.03, t.end - t.start)) : 0; if (c.sung > 0) { far = c.home.x + c.w * (c.sung - 0.5); row = c.home.y; } }
      if (i === goal || i === goal - 1) { beams[i & 1] = [w.position.y, w.scale.x, (1 - off) * (0.75 + 0.35 * m.level), far]; rows[i & 1] = row; }
    }
    if (goal !== lit) { lit = goal; haze.redraw(); }
    // the melt keeps low while there are two rows above it
    deep = kit.follow(deep, (words.get(goal)?.h ?? 0) > 30 || (words.get(goal + 1)?.h ?? 0) > 30 ? 4 : 11, 0.2, m.dt);
    pane.set({ even: beams[0], odd: beams[1], rows, tall: deep });
  };

  // no words: the machine shows what it is made of. Fingers of mercury, one for each part of the sound, melting into
  // each other at the foot and throwing drops
  const pool = calm && shade(layer, SHAPES + `
    fn finger(i: f32) -> f32 {
      let v = max(tex.bands(vec2f((i * 2.4 + 1.0) / 32.0, 0.5)).x, tex.bands(vec2f((i * 2.4 + 2.2) / 32.0, 0.5)).x);
      return ${WORDS.y - WORDS.h - 1}.0 + 4.5 * sin(i * 0.9 + u.now * 0.55) + 2.0 * sin(i * 2.3 - u.now * 0.8) + ${empty ? "9.0" : "2.0"} + ${song.hasSound ? 41 : 58}.0 * v * (0.55 + 0.45 * v);
    }
    fn mass(p: vec2f) -> f32 {
      let at = clamp(round((p.x + 92.0) / 35.0), 0.0, 11.0);
      var d = p.y - ${WORDS.y - WORDS.h + 8}.0;
      for (var j = -1; j <= 1; j++) {
        let i = at + f32(j); let x = p.x + 92.0 - i * 35.0; let top = finger(i);
        // a head, a neck, a wide foot
        let thick = 11.5 - 3.4 * bell((top - p.y - 19.0) / 9.0) * smoothstep(80.0, 100.0, top) + 6.0 * smoothstep(82.0, 58.0, p.y);
        d = smin(d, length(vec2f(x, max(p.y - top, 0.0))) - thick, 12.0);
      }
      for (var i = 0; i < ${empty ? 2 : 5}; i++) {
        // thrown up, drawn long by its speed, round where it turns
        let k = f32(i); let t = u.now * (${empty ? 0.11 : 0.36} + 0.06 * k) + k * 0.37; let id = floor(t); let f = t - id; let h = hash22(vec2f(id * 1.7 + 0.3, k * 5.1 + 3.0));
        let j = floor(fract(h.x + k * 0.38) * 12.0); let top = finger(j); let r = 3.6 + 3.6 * h.y; let fast = abs(1.0 - 2.0 * f);
        let o = p - vec2f(j * 35.0 - 92.0 + (h.y - 0.5) * 12.0 * f, top + 8.0 + max(9.0, 100.0 - top) * 4.0 * f * (1.0 - f) * u.leap);
        d = smin(d, length(o * vec2f(1.0 + 0.30 * fast, 1.0 - 0.28 * fast)) - r, 8.0);
      }
      return d;
    }
    fn paint(o: vec2f, uv: vec2f) -> vec4f {
      let p = o + vec2f(${box0.x}.0, 103.0); let d = mass(p); let deep = -d;
      let g = vec2f(mass(p + vec2f(0.9, 0.0)) - mass(p - vec2f(0.9, 0.0)), mass(p + vec2f(0.0, 0.9)) - mass(p - vec2f(0.0, 0.9))) / 1.8;
      // round as a drop: the slope is all there at the edge and gone in the middle
      let s = clamp(1.0 - deep / 12.5, 0.0, 0.99); let n = vec3f(g * s, sqrt(max(1.0 - s * s, 0.02))); let r = 2.0 * n.z * n.xy + u.look; let w = clamp(fwidth(r.x) + fwidth(r.y), 0.02, 0.5);
      // it stands in the dark: black in the middle, a window on its left side, the glow round its edges
      var c = mix(vec3f(0.055, 0.035, 0.028), vec3f(0.40, 0.36, 0.33), smoothstep(-0.1, 0.62, r.y));
      c = mix(c, vec3f(0.30, 0.12, 0.03), smoothstep(0.35, 0.95, r.x) * 0.8);
      c = mix(c, vec3f(0.97, 0.96, 0.94), smoothstep(-0.46 + w, -0.46 - w, r.x) * smoothstep(-0.99 - w, -0.93 + w, r.x) * smoothstep(-0.30, 0.15, r.y + 0.3) * 0.92);
      c = mix(c, vec3f(1.0, 0.99, 0.97), smoothstep(0.60 - w, 0.60 + w, r.y - 0.10 * r.x));
      c = mix(c, vec3f(0.10, 0.08, 0.07), smoothstep(0.90, 1.0, r.y) * 0.22);
      c = mix(c, vec3f(0.80, 0.78, 0.76), 0.55 * smoothstep(0.075 + w, 0.045, abs(r.x - 0.62)) * smoothstep(-0.4, 0.2, r.y + 0.3));
      c += vec3f(1.0, 0.36, 0.03) * sq(1.0 - n.z) * (0.45 + 0.75 * u.glow) * smoothstep(0.85, 0.1, n.y);
      let wall = wordsAt(p) + 4.0; let a = inside(d);
      let halo = exp(-max(d, 0.0) / 12.0) * (0.20 + 0.36 * u.glow) * smoothstep(140.0, 112.0, p.y);
      return vec4f(mix(vec3f(1.0, 0.40, 0.04), c, a), max(a, halo)) * vec4f(1.0, 1.0, 1.0, inside(wall));
    }`, { w: box0.w, h: 100, x: box0.x, y: 103, uniforms: { look: [0, 0], leap: 0, glow: 0 }, textures: { bands: kit.bands } });
  if (calm && song.artist) { const by = kit.text(layer, song.artist, { font: "tahoma", size: 14.5, color: "#d8b591" }); by.position.set(100, 131, 0); if (by.w > 370) by.scale.setScalar(370 / by.w); }

  const front = shade(layer, SHAPES + `
    fn paint(o: vec2f, uv: vec2f) -> vec4f {
      let p = o + vec2f(${box0.x}.0, ${box0.y}.0); let d = wordsAt(p) + 4.0;
      let g = vec2f(wordsAt(p + vec2f(1.0, 0.0)) - wordsAt(p - vec2f(1.0, 0.0)), wordsAt(p + vec2f(0.0, 1.0)) - wordsAt(p - vec2f(0.0, 1.0))); let face = dot(normalize(g + 0.0001), vec2f(-0.42, 0.91));
      let y = p.y - ${WORDS.y}.0;
      // the light of the room lies in the upper third, folded over the bulge; a thin one runs along the lower edge
      let fold = y - 39.0 + 0.00055 * (p.x - 40.0) * (p.x - 40.0);
      var a = 0.15 * smoothstep(-0.7, 0.7, fold) * smoothstep(40.0, -30.0, fold) * inside(d + 3.0);
      a += 0.62 * bell((d + 4.2) / 1.1) * pow(clamp(face, 0.0, 1.0), 3.0) * inside(d + 1.0);
      a += 0.34 * bell((d + 3.4) / 1.4) * sq(clamp(-face, 0.0, 1.0)) * inside(d + 0.5);
      return vec4f(1.0, 0.97, 0.93, a);
    }`, { ...box0 });

  // ---- the app's line, and its button
  let offer = null, rest = "", rows2 = [], hinted = "";
  const say = kit.canvas(STRIP.w * 2 - 16, STRIP.h * 2 - 4, (g, w, h) => {
    g.fillStyle = "#000"; g.fillRect(0, 0, w, h);
    g.textAlign = "center"; g.textBaseline = "alphabetic";
    const text = hinted || (offer ? offer.text : rest);
    g.font = `12px ${FACE}`; g.fillStyle = offer || hinted ? "#fff" : "#a0a0a0";
    const parts = text.split(/(?<=[\s])/); rows2 = [""];
    for (const x of parts) { if (g.measureText(rows2.at(-1) + x).width > w - 8 && rows2.at(-1)) rows2.push(""); rows2[rows2.length - 1] += x; }
    if (rows2.length > 2) rows2 = [rows2[0], cut(g, rows2.slice(1).join(""), w - 8)];
    rows2.forEach((s, i) => g.fillText(cut(g, s.trim(), w - 4), w / 2, h / 2 + 4.5 + (i - (rows2.length - 1) / 2) * 14));
  });
  const strip = shade(layer, DISPLAY + `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let d = sdBox(p, vec2f(${STRIP.w}.0, ${STRIP.h}.0), 15.0); let y = p.y / ${STRIP.h}.0;
      var c = dark(d + 1.5, p, y);
      let t = tex.say(clamp((p + vec2f(${STRIP.w - 8}.0, ${STRIP.h - 2}.0)) / vec2f(${STRIP.w * 2 - 16}.0, ${STRIP.h * 2 - 4}.0), vec2f(0.0), vec2f(1.0))).g;
      let x = (p.x + ${STRIP.w}.0) / ${STRIP.w * 2}.0; let full = step(x, u.part) * u.making;
      c = mix(c, mix(vec3f(0.38, 0.12, 0.0), vec3f(0.78, 0.27, 0.01), uv.y) * (0.85 + 0.15 * sin(p.x * 0.55 - u.now * 5.0)), full);
      c += vec3f(1.0, 0.8, 0.45) * bell((x - u.part) * ${STRIP.w * 2}.0 / 1.0) * u.making;
      c += mix(vec3f(1.0, 0.66, 0.28), vec3f(1.0, 0.95, 0.86), u.making) * t;
      let fold = p.y - 6.0 + 0.0004 * p.x * p.x;
      c += vec3f(0.12, 0.115, 0.105) * smoothstep(-0.6, 0.6, fold) * inside(d + 3.0);
      return vec4f(mix(vec3f(0.03), c, inside(d + 1.5)), inside(d));
    }`, { w: STRIP.w * 2 + 4, h: STRIP.h * 2 + 4, x: STRIP.x, y: STRIP.y, uniforms: { part: 0, making: 0 }, textures: { say } });
  const PILL = { h: 21, y: -20, right: 319 };
  const pill = shade(layer, GEL + `
    fn paint(p0: vec2f, uv: vec2f) -> vec4f {
      let p = p0 + vec2f(0.0, u.press * 1.0); let r = ${PILL.h / 2} - u.press * 0.6; let ax = max(abs(p.x) - u.wide + r, 0.0) * sign(p.x);
      let q = vec2f(ax, p.y) / r; let l = length(q); let d = (l - 1.0) * r;
      let n = normalize(vec3f(q * 0.96, sqrt(max(1.0 - l * l, 0.0)) + 0.04));
      var c = gel(n, sqrt(max(1.0 - l * l, 0.0)) * 0.9, 0.55 + 0.6 * u.hover + 0.25 * sin(u.now * 2.4) - 0.5 * u.press);
      let gg = gloss(n, vec2f(0.0)); c = mix(c, vec3f(1.0, 0.985, 0.95), max(gg.x, gg.y * 0.95));
      c = mix(c, u.dark * 0.4, 0.7 * smoothstep(-1.6, -0.2, d));
      let sh = 0.55 * smoothstep(6.0, -2.0, length(vec2f(ax, p0.y + 3.0)) - r); let halo = u.hover * 0.75 * exp(-max(d, 0.0) / 3.0);
      return over(vec4f(mix(vec3f(0.05, 0.03, 0.02), vec3f(1.0, 0.50, 0.08), halo), max(sh, halo)), vec4f(c, inside(d)));
    }`, { w: 140, h: 40, uniforms: { ...SKIN, wide: 40, hover: 0, press: 0 } });
  const label = kit.text(layer, " ", { font: "tahoma", weight: 700, size: 11.5, color: "#3a0f00" });

  // ---- the thermometer: how loud. Its bulb is one of the drops below.
  const glass = shade(layer, CHROME + `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let o = p + vec2f(${(TIP.x - BULB.x) / 2}, ${(TIP.y - BULB.y) / 2}); let ax = vec2f(${dirn[0]}, ${dirn[1]});
      let s = dot(o, ax); let x = dot(o, vec2f(ax.y, -ax.x));
      let d = max(abs(x) - 7.4, max(18.0 - s, s - ${tall}.0)); let v = x / 7.4;
      let lev = mix(${LOW}.0, ${HIGH}.0, u.value) + u.jump;
      // glass: nearly nothing, but two lines of light and dark walls
      var c = vec4f(0.93, 0.95, 0.95, 0.16 + 0.55 * smoothstep(0.62, 1.0, abs(v)));
      c = vec4f(c.rgb * (0.95 - 0.55 * smoothstep(0.55, 0.95, v)), c.a);
      let core = sdBox(vec2f(x, s - lev * 0.5), vec2f(3.9, lev * 0.5), 3.2); let w = x / 3.9;
      c = over(c, vec4f(0.10, 0.05, 0.03, 0.55 * inside(max(abs(x) - 4.6, s - ${HIGH + 5}.0))));
      let dye = mix(mix(vec3f(0.60, 0.13, 0.0), mix(vec3f(1.0, 0.42, 0.02), vec3f(1.0, 0.74, 0.30), bell((w + 0.30) * 3.2)), bell((w + 0.05) * 1.15)), vec3f(0.42, 0.33, 0.28) * (0.6 + 0.4 * bell(w)), u.mute);
      c = over(c, vec4f(dye + vec3f(0.5, 0.35, 0.1) * bell((s - lev + 1.4) / 1.2), inside(core)));
      let mk = (s - ${LOW}.0) / ${(HIGH - LOW) / 10}; let tick = abs(fract(mk + 0.5) - 0.5) * ${(HIGH - LOW) / 10};
      c = over(c, vec4f(1.0, 0.97, 0.9, 0.75 * inside(max(tick - 0.45, max(1.2 - x, x - 5.6))) * step(-0.2, mk) * step(mk, 10.2)));
      c = over(c, vec4f(1.0, 1.0, 1.0, 0.85 * bell((v + 0.52) / 0.13)));
      c.a = c.a * inside(d);
      // a chrome bead closes it, a collar holds it
      let t = o - ax * ${tall}.0; let tl = length(t); let tn = normalize(vec3f(t / 10.0 * 0.96, sqrt(max(1.0 - tl * tl / 100.0, 0.0)) + 0.04));
      c = over(c, vec4f(chrome(tn, vec2f(0.0)), inside(tl - 10.0)));
      let h = sdBox(vec2f(x, s - 34.0), vec2f(10.5, 4.0), 2.0) + 100.0; let hn = normalize(vec3f(ax * (s - 34.0) / 5.0, 1.0));
      return over(c, vec4f(chrome(hn, vec2f(0.0)), inside(h)));
    }`, { w: 90, h: 200, x: (BULB.x + TIP.x) / 2, y: (BULB.y + TIP.y) / 2, uniforms: { look: [0, 0], value: 0.9, jump: 0, mute: 0 } });

  // ---- the drops: every round button, in one mesh
  const DROPS = [
    { do: "prev", x: PLAY.x - 60, y: 4, r: 19 }, { do: "play", ...PLAY, gel: true }, { do: "next", x: PLAY.x + 60, y: 4, r: 19 },
    { do: "shuffle", x: -386, y: -66, r: 15 }, { do: "repeat", x: -378, y: -122, r: 15 }, { do: "songs", x: -351, y: -172, r: 14 }, { do: "themes", x: -308, y: -210, r: 13.5 },
    { do: () => { kit.memo.tray = !kit.memo.tray; place(); }, name: "tray", x: 77, y: -19, r: 10.5 },
    { do: "eq", x: 407, y: -190, r: 12, low: true }, { do: "mute", x: BULB.x, y: BULB.y, r: BULB.r, gel: true },
    ...["size", "pin", "close"].map((n, i) => ({ do: n, x: KNOBS[i][0], y: KNOBS[i][1], r: KNOBS[i][2] })),
  ];
  const ICONS = ["prev", "play", "pause", "next", "shuffle", "repeat", "one", "songs", "themes", "up", "down", "eq", "sound", "mute", "size", "pin", "close"], CELL = 40;
  const icons = kit.canvas(CELL * ICONS.length, CELL, (g) => {
    g.fillStyle = "#000"; g.fillRect(0, 0, CELL * ICONS.length, CELL);
    g.fillStyle = g.strokeStyle = "#fff"; g.lineCap = g.lineJoin = "round";
    const path = (pts, close) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (close) { g.closePath(); g.fill(); g.lineWidth = 1.2; } g.stroke(); };
    const speaker = () => path([[-8, -2.6], [-4.6, -2.6], [-0.6, -6], [-0.6, 6], [-4.6, 2.6], [-8, 2.6]], true);
    const draw = {
      prev() { path([[0.5, -5], [0.5, 5], [-6.5, 0]], true); path([[7, -5], [7, 5], [0.8, 0]], true); }, next() { g.scale(-1, 1); draw.prev(); },
      play() { path([[-6, -10], [-6, 10], [11, 0]], true); }, pause() { g.beginPath(); g.roundRect(-8.5, -10, 6, 20, 1.4); g.roundRect(2.5, -10, 6, 20, 1.4); g.fill(); },
      shuffle() { g.lineWidth = 1.8; for (const s of [1, -1]) { g.beginPath(); g.moveTo(-7, 3.6 * s); g.bezierCurveTo(-1, 3.6 * s, -1, -3.6 * s, 4, -3.6 * s); g.stroke(); path([[4, -3.6 * s - 2.2], [4, -3.6 * s + 2.2], [7.4, -3.6 * s]], true); } },
      repeat() { g.lineWidth = 1.8; g.beginPath(); g.moveTo(-3, 4.4); g.arc(-2.8, 0, 4.4, Math.PI / 2, -Math.PI / 2); g.lineTo(2, -4.4); g.stroke(); g.beginPath(); g.moveTo(3, -4.4); g.arc(2.8, 0, 4.4, -Math.PI / 2, Math.PI / 2); g.lineTo(-3.2, 4.4); g.stroke(); path([[1.5, -6.8], [1.5, -2], [5, -4.4]], true); },
      one() { draw.repeat(); g.font = `bold 8px ${FACE}`; g.textAlign = "center"; g.fillText("1", 0.6, 3); },
      songs() { g.lineWidth = 2.4; path([[-5.5, 0], [5.5, 0]]); path([[0, -5.5], [0, 5.5]]); },
      themes() { for (const [x, y] of [[-5.4, -5.4], [0.8, -5.4], [-5.4, 0.8], [0.8, 0.8]]) { g.beginPath(); g.roundRect(x, y, 4.6, 4.6, 1.3); g.fill(); } },
      up() { g.lineWidth = 2; path([[-4, 2], [0, -2.2], [4, 2]]); }, down() { g.lineWidth = 2; path([[-4, -2], [0, 2.2], [4, -2]]); },
      eq() { g.lineWidth = 1.5; for (const [x, y] of [[-4.2, 1.6], [0, -2.4], [4.2, 0.4]]) { path([[x, -5], [x, 5]]); g.beginPath(); g.arc(x, y, 2, 0, 7); g.fill(); } },
      sound() { speaker(); g.lineWidth = 1.7; for (const r of [4, 7.6]) { g.beginPath(); g.arc(0.6, 0, r, -0.85, 0.85); g.stroke(); } }, mute() { speaker(); g.lineWidth = 1.8; path([[3, -3], [8.6, 3]]); path([[8.6, -3], [3, 3]]); },
      size() { g.lineWidth = 1.4; g.strokeRect(-3.8, -3, 5.4, 5.6); path([[-1.4, -4.6], [4, -4.6], [4, 1]]); },
      pin() { g.rotate(0.6); path([[-2.4, -4.6], [2.4, -4.6], [1.7, -0.4], [3.4, 1.2], [-3.4, 1.2], [-1.7, -0.4]], true); g.lineWidth = 1.3; path([[0, 1.4], [0, 5.4]]); },
      close() { g.lineWidth = 2.1; path([[-3.6, -3.6], [3.6, 3.6]]); path([[3.6, -3.6], [-3.6, 3.6]]); },
    };
    ICONS.forEach((n, i) => { g.save(); g.translate((i + 0.5) * CELL, CELL / 2); draw[n](); g.restore(); });
  });
  const BOX = 88, state = table(16, 2), quads = new THREE.BufferGeometry(), at = new Float32Array(DROPS.length * 12), uvs = new Float32Array(DROPS.length * 8), index = [];
  DROPS.forEach((d, i) => [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([u, v], k) => {
    at.set([d.x + (u - 0.5) * BOX, d.y + (v - 0.5) * BOX, 0], (i * 4 + k) * 3); uvs.set([i + 0.001 + u * 0.998, v], (i * 4 + k) * 2);
    if (!k) index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  }));
  quads.setAttribute("position", new THREE.BufferAttribute(at, 3)); quads.setAttribute("uv", new THREE.BufferAttribute(uvs, 2)); quads.setIndex(index);
  const drops = shade(layer, CHROME + GEL + `
    fn icon(i: f32, q: vec2f) -> f32 { return tex.icons(vec2f((i + 0.5 + clamp(q.x / ${CELL}.0, -0.49, 0.49)) / ${ICONS.length}.0, clamp(q.y / ${CELL}.0 + 0.5, 0.01, 0.99))).g; }
    fn paint(at: vec2f, uv: vec2f) -> vec4f {
      let i = floor(uv.x); let q0 = vec2f((fract(uv.x) - 0.5) / 0.998, uv.y - 0.5) * ${BOX}.0;
      let s = tex.state(vec2f((i + 0.5) / 16.0, 0.25)); let t = tex.state(vec2f((i + 0.5) / 16.0, 0.75));
      let hover = s.x; let press = s.y; let lit = s.z; let r = t.x * (1.0 - 0.035 * press);
      let q = q0 + vec2f(0.0, press * 1.2); let l = length(q); let e = clamp(l / r, 0.0, 1.0); let dir = q / max(l, 0.001); let d = l - r;
      let ic = icon(t.y, q); let icd = icon(t.y, q + vec2f(-0.35, 0.9));
      // mercury: a rounded shoulder and a shallow dish
      let sl = mix(-0.20 * e, 0.93, smoothstep(0.70, 0.97, e)); let n = normalize(vec3f(dir * sl, sqrt(1.0 - sl * sl)));
      var c = chrome(n, vec2f(0.0)) * (1.0 - 0.22 * press) + vec3f(0.16, 0.07, 0.01) * hover;
      c *= 1.0 - 0.18 * smoothstep(0.62, 0.72, e) * (1.0 - smoothstep(0.72, 0.80, e));
      // or jelly
      let gn = normalize(vec3f(q / r * 0.95, sqrt(max(1.0 - e * e, 0.0)) + 0.05)); let deep = sqrt(max(1.0 - e * e, 0.0));
      var j = gel(gn, deep, 0.45 + 0.5 * hover + s.w - 0.5 * press);
      j += vec3f(0.55, 0.30, 0.06) * exp(-e * e * 3.0) * (0.12 + 0.35 * s.w + 0.2 * hover);
      let gg = gloss(gn, vec2f(0.0));
      c = mix(c, j, lit);
      c = mix(c, mix(vec3f(0.10, 0.09, 0.085), vec3f(0.24, 0.055, 0.0), lit), ic * mix(0.88, 0.92, lit));
      c += vec3f(1.0, 0.85, 0.65) * clamp(icd - ic, 0.0, 1.0) * mix(0.35, 0.55, lit);
      c = mix(c, vec3f(1.0, 0.99, 0.965), max(gg.x, gg.y) * lit * 0.95);
      c = mix(c, vec3f(0.03, 0.02, 0.015), 0.75 * smoothstep(-1.4, 0.0, d));
      // the socket, the shadow, and a glow when the pointer is on it
      let well = inside(d - 2.4); let face = dot(dir, vec2f(-0.42, 0.91));
      var o = vec4f(0.02, 0.015, 0.012, 0.5 * smoothstep(5.0 - press * 3.0, -4.0, length(q0 + vec2f(-1.4, 4.0 - press * 2.0)) - r));
      o = over(o, vec4f(vec3f(1.0), 0.65 * bell((d - 2.8) / 0.7) * clamp(-face, 0.0, 1.0)));
      o = over(o, vec4f(mix(vec3f(0.035, 0.03, 0.028), vec3f(1.0, 0.45, 0.05), 0.9 * hover), well));
      return over(o, vec4f(c, inside(d))) * vec4f(1.0, 1.0, 1.0, step(1.0, t.x));
    }`, { geometry: quads, uniforms: { ...SKIN }, textures: { state, icons } });

  // ---- what can be touched
  let open = kit.memo.tray ? 1 : 0;
  function place() {
    const ready = kit.memo.tray, lx = LIST.x, ly = LIST.y;
    kit.controls({
      play: { ...PLAY },
      seek: { x: LENS.x, y: LENS.y, r: LENS.seek, start: Math.PI / 2 - GAP, turn: 2 * GAP - Math.PI * 2, reach: 10 },
      buttons: [...DROPS.filter((d) => d.do !== "play" && (ready || !d.low)).map(({ x, y, r, do: act, name }) => ({ x, y, r: Math.max(r + 1, 10), do: act, name })), ...(offer?.action ? [{ x: PILL.right - wide, y: PILL.y, w: wide * 2, h: PILL.h, do: "offer" }] : [])],
      sliders: [{ value: "volume", from: [BULB.x + dirn[0] * LOW, BULB.y + dirn[1] * LOW], to: [BULB.x + dirn[0] * HIGH, BULB.y + dirn[1] * HIGH], reach: 11 },
        ...(ready ? HERTZ.map((_, i) => { const x = EQ.x + (i - 4.5) * EQ.step, y = EQ.y + EQ.up; return { value: "eq" + i, from: [x, y - EQ.slot], to: [x, y + EQ.slot], reach: 8.5 }; }) : [])],
      rows: ready ? { x: lx, y: ly + LIST.top - (LIST.rows * LIST.row) / 2, w: WIDE, h: LIST.rows * LIST.row, row: LIST.row } : undefined,
    });
  }
  let wide = 40, version = -1, total = 0, playing = false;

  const long_ = (s) => (s < 3600 ? kit.time(s) : `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`);
  const hint = (h, there) => {
    const on = (x) => (x ? "on" : "off"), i = /^eq(\d)$/.exec(h ?? "")?.[1];
    if (i) { const v = deck.eq[+i] * 12; return `${HERTZ[+i]}${+i > 4 ? "" : " "}Hz\t${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(1)} dB`; }
    return { prev: "Previous song", next: "Next song", seek: empty ? undefined : `Go to ${kit.time(there)}\tof ${kit.time(song.duration)}`, play: playing ? "Pause" : "Play", shuffle: `Shuffle: ${on(deck.shuffle)}`, repeat: `Repeat: ${deck.repeat}`, songs: "Add songs", themes: "All themes and players", tray: kit.memo.tray ? "Shut the tray" : "Open the tray", eq: `Equaliser: ${on(deck.eqOn)}`, mute: deck.muted ? "Sound on" : "Mute", volume: `Volume\t${Math.round(deck.volume * 100)} %`, size: "Another size", pin: `Always on top: ${on(deck.pinned)}`, close: "Close" }[h];
  };
  const touch = DROPS.map(() => [0, 0, 0]), look = [0, 0], soft = { seek: 0, offer: 0, offerIn: 0, vol: deck.volume, mute: deck.muted ? 1 : 0, making: 0, part: 0 }, eqNow = deck.eq.map(() => 0);
  let was = "";
  kit.post({ shadow: 0.5 });
  place();

  return {
    frame(m) {
      const ease = (v, to, s) => kit.follow(v, to, s, m.dt), here = deck.source === "here", swing = m.pointer.inside ? 1 : 0;
      look[0] = ease(look[0], swing * m.pointer.x * 0.00016, 0.3); look[1] = ease(look[1], swing * m.pointer.y * 0.00022, 0.3);
      for (const s of [machine, lens, sliders, glass, drops, jelly, pill]) s.set({ look });

      // the tray slides under the machine
      if (Math.abs(open - (kit.memo.tray ? 1 : 0)) > 0.001) open = ease(open, kit.memo.tray ? 1 : 0, 0.11); else open = kit.memo.tray ? 1 : 0;
      const up = (1 - open) * 240;
      low.position.set((open - 1) * 48, up, 0); low.visible = open > 0.002; list.visible = sliders.visible = open > 0.35;
      jelly.set({ up, glow: 0.25 + 0.5 * m.level, shake: 1.6 * m.bass * m.play });

      // the porthole
      const under = clamp(((Math.atan2(m.pointer.x - LENS.x, m.pointer.y - LENS.y) + Math.PI * 2) % (Math.PI * 2) - GAP) / (Math.PI * 2 - 2 * GAP)), drag = m.press === "seek" ? under : m.p;
      soft.seek = ease(soft.seek, m.hover === "seek" || m.press === "seek" ? 1 : 0, 0.07);
      lens.set({ where_: drag, hover: soft.seek, turn: ((m.press === "seek" ? drag * m.duration : m.t) * 0.55) % (Math.PI * 2) });

      // the words
      if (lines.length) sing(m);
      const slide = long ? Math.max(0, (m.now % (loop / 24 + 3)) - 3) * 24 : 0;
      pane.set({ bright: calm ? 0 : 0.42 * (0.5 + 0.5 * m.play), slide, run: Math.min(1, slide / 24) });
      if (pool) pool.set({ look, leap: empty ? 0.8 : 0.25 * m.play + 0.9 * m.level, glow: empty ? 0.25 + 0.1 * Math.sin(m.now * 0.8) : 0.25 * m.play + 0.75 * m.bass });
      machine.set({ light: 0.35 * m.play + 0.65 * m.level });
      const says = empty ? "-:--" : kit.time(m.press === "seek" ? drag * m.duration : m.t);
      if (says !== clockSays) { clockSays = says; clock.redraw(); }

      // the app's line
      if (deck.version !== version || JSON.stringify(deck.offer) !== was) {
        version = deck.version; was = JSON.stringify(deck.offer); offer = deck.offer; NO = deck.list.length > 999 ? 34 : 27; total = deck.list.reduce((a, s) => a + s.duration, 0); names.redraw();
        if (offer?.action) { label.set(offer.action); wide = Math.max(34, label.w / 2 + 14); label.position.set(PILL.right - wide, PILL.y + 0.5, 0); pill.position.set(PILL.right - wide, PILL.y, 0); }
        say.redraw(); place();
      }
      const next = deck.list[deck.at + 1] ?? (deck.repeat === "all" && deck.at >= 0 ? deck.list[0] : null);
      const app = deck.source === "Music" ? "the Music app" : deck.source;
      const idle = !here ? `Following ${app}` : deck.repeat === "one" && deck.at >= 0 ? "This song again and again" : deck.shuffle ? `Any of ${deck.list.length} songs next` : next ? `Next: ${next.title} · ${next.artist}` : deck.list.length ? "The last song of the list" : "";
      if (idle !== rest) { rest = idle; if (!offer) say.redraw(); }
      const making = offer && offer.progress !== null;
      soft.making = ease(soft.making, making ? 1 : 0, 0.2); if (making) soft.part = ease(soft.part, offer.progress, 0.3);
      strip.set({ part: soft.part, making: soft.making });
      soft.offer = ease(soft.offer, m.hover === "offer" ? 1 : 0, 0.07); soft.offerIn = ease(soft.offerIn, m.press === "offer" ? 1 : 0, 0.04);
      pill.visible = label.visible = !!offer?.action;
      pill.set({ wide, hover: soft.offer, press: soft.offerIn }); label.position.y = PILL.y + 0.5 - soft.offerIn;

      // the list
      const first = Math.max(0, Math.floor(deck.scroll) - 6);
      if (Math.floor(deck.scroll) < base || Math.ceil(deck.scroll) + LIST.rows > base + SPAN) { base = first; names.redraw(); }
      list.set({ scroll: deck.scroll, at: deck.at, row: m.row, count: deck.list.length, base, held: m.press === "rows" ? 1 : 0 });
      playing = m.playing;
      const tip = hint(m.press ?? m.hover, under * m.duration), line = tip ?? (!deck.list.length ? "The list is empty" : here ? `${deck.list.length} song${deck.list.length === 1 ? "" : "s"}\t${long_(total)}` : `Playing in ${app}`);
      if (line !== saying) { saying = line; status.redraw(); }
      const aside = tip && !kit.memo.tray ? tip.replace("\t", " ") : "";
      if (aside !== hinted) { hinted = aside; say.redraw(); }

      // the knobs
      for (let i = 0; i < 10; i++) { eqNow[i] = ease(eqNow[i], here ? deck.eq[i] : 0, 0.05); values.put(i, 0, eqNow[i], m.press === "eq" + i || m.hover === "eq" + i ? 1 : 0, m.spectrum[i * 3] ?? 0); }
      values.needsUpdate = true;
      sliders.set({ on: here && deck.eqOn ? 1 : 0.0 });
      soft.vol = ease(soft.vol, deck.volume, 0.06); soft.mute = ease(soft.mute, deck.muted ? 1 : 0, 0.1);
      machine.set({ dye: soft.vol * (1 - soft.mute) - soft.mute });
      glass.set({ value: soft.vol, jump: 1.6 * m.bass * m.play * (1 - soft.mute), mute: soft.mute });
      const pic = { play: m.playing ? "pause" : "play", repeat: deck.repeat === "one" ? "one" : "repeat", tray: kit.memo.tray ? "up" : "down", mute: deck.muted ? "mute" : "sound" };
      const shine = { play: 1, shuffle: deck.shuffle, repeat: deck.repeat !== "off", eq: here && deck.eqOn, mute: !deck.muted, pin: deck.pinned };
      DROPS.forEach((d, i) => {
        const n = d.name ?? d.do, t = touch[i];
        t[0] = ease(t[0], m.hover === n || m.press === n ? 1 : 0, 0.06); t[1] = ease(t[1], m.press === n ? 1 : 0, 0.03); t[2] = ease(t[2], shine[n] ? 1 : 0, 0.08);
        state.put(i, 0, t[0], t[1], t[2], n === "play" ? 0.45 * m.beat * m.play : 0);
        state.put(i, 1, d.low ? d.r * clamp(open * 5 - 4) : d.r, ICONS.indexOf(pic[n] ?? n), 0, 0);
      });
      state.needsUpdate = true;
    },
  };
}
