export const about = {
  name: "Smash the Sign",
  note: "A brand-new enamel sign takes a hit on every syllable. By the last note there is hardly any red left.",
  palette: ["#cc0f16", "#131111", "#f4f1ea", "#7a3c1c"],
};

// The sign: a triangle standing on its tip. Everything is in stage px; the sheet with the damage lies over it all.
const TOP = 230, MID = 63, FOOT = -257, BORDER = [5, 27], LINE = { x: 206, y: 214 }, PLAY = { x: 0, y: -108, r: 31 };
const SHEET = { w: 940, h: 520 };
const RED = "#cc0f16", DEEP = "#7c070d", BLACK = "#131111", WHITE = "#f4f1ea", RUST = "#7a3c1c";

const SHAPE = `
  fn tri(p0: vec2f) -> f32 {
    let r = 216.5; let k = 1.7320508;
    var p = vec2f(abs(p0.x) - r, ${MID}.0 - p0.y + r / k);
    if (p.x + k * p.y > 0.0) { p = vec2f(p.x - k * p.y, -k * p.x - p.y) / 2.0; }
    p.x -= clamp(p.x, -2.0 * r, 0.0);
    return -length(p) * sign(p.y) - 42.0;
  }
  // the corner that ends up folded back: where on the flat plate a point of the picture lies
  const FN = vec2f(-0.866, 0.5);
  fn unfold(p: vec2f, k: f32) -> vec2f { return p + FN * max(dot(p - vec2f(0.0, ${MID}.0), FN) - 232.0, 0.0) * k; }
  // what the enamel mirrors: a tall window, the gap between its curtains, a dark street below
  fn sky(e: vec2f) -> f32 {
    let s = e.x * 0.90 - e.y * 0.44; let up = e.y * 0.90 + e.x * 0.44;
    let wide = smoothstep(-0.560, -0.548, s) * (1.0 - smoothstep(-0.42, -0.18, s)) * smoothstep(-1.15, 0.75, up);
    let slit = smoothstep(-0.632, -0.622, s) * (1.0 - smoothstep(-0.590, -0.580, s)) * 0.55 * smoothstep(-0.9, 0.8, up);
    let far = smoothstep(0.330, 0.345, s) * (1.0 - smoothstep(0.38, 0.56, s)) * 0.42 * smoothstep(-0.6, 0.9, up);
    return wide + slit + far + 0.5 * smoothstep(1.0, 2.4, up);
  }
`;

// ---- eight things that can be done to a sign: (brightness, height, bare metal, cover)
const MARK = `
  fn shard(v: vec2f, s: f32) -> f32 {
    var d = -9.0;
    for (var i = 0; i < 7; i++) { let h = hash22(vec2f(f32(i) + s, s * 1.7)); let a = (f32(i) + h.x * 0.9) * 0.8976; d = max(d, dot(v, vec2f(cos(a), sin(a))) - 0.36 - 0.46 * h.y); }
    return d;
  }
  // drops of paint: one to a cell, few of them big; dens: how many there are at a place; stretched along way
  fn drops(c: vec2f, s: f32, dens: f32, big: f32) -> f32 {
    var d = 9.0;
    for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
      let i = floor(c) + vec2f(f32(x), f32(y)); let h = hash22(i + s); let k = hash21(i * 1.3 + s + 3.0);
      if (hash21(i + s + 11.0) < dens) { d = min(d, length(c - i - h) - 0.05 - big * k * k * k * k * k); }
    } }
    return d;
  }
  fn mark(q: vec2f, tone: f32, seed: f32, load: f32) -> vec4f {
    let px = vec2f(fwidth(q.x), fwidth(q.y)) * 2.0; let ratio = px.y / px.x; // px: a texel; ratio: length to width
    let k = floor(tone * 8.0); let f = fract(tone * 8.0); let s = seed * 97.0; let v = (q - 0.5) * 2.0; let w = q * vec2f(ratio, 1.0);
    if (k < 0.5) {        // a scratch: down to the white ground, the deep ones to the steel
      let n = noise(vec2f(q.x * 7.0, s)); let m = noise(vec2f(w.x * 0.35, s + 5.0)); let jag = noise(vec2f(w.x * 1.3, s + 2.0 * sign(v.y))) - 0.5;
      let u = select(q.x, 1.0 - q.x, f > 0.5); let wide = smoothstep(-0.03, 0.05, u) * (0.12 + 0.88 * pow(1.0 - u, 0.45)) * (0.5 + 0.5 * n) * (1.0 + 0.7 * jag);
      let y = (v.y + (n - 0.5) * 0.35) / wide; let e = px.y / wide;
      let skip = smoothstep(0.12, 0.42, m + load * 0.55); let core = (1.0 - smoothstep(0.56 - e, 0.56 + e, abs(y + 0.16 + 0.3 * jag))) * smoothstep(0.5, 0.7, load + (m - 0.5) * 0.4);
      return vec4f(mix(0.72 + 0.26 * m, 0.42 + 0.3 * noise(vec2f(q.x * 5.0, v.y * 6.0 + s)), core), mix(0.62, 0.08, core), core, (1.0 - smoothstep(1.0 - e, 1.0 + e, abs(y))) * skip);
    }
    if (k < 1.5) {        // enamel burst off: a bright broken edge, shells of dark glass, then the steel
      let n = noise(v * 3.2 + s); let blow = vec2f(cos(s), sin(s)); let e = px.x * 0.8;
      let d = min(shard(v, s), shard(v * 1.3 + 0.2 * blow, s + 31.0) + 0.04) + (n - 0.5) * 0.16 + (noise(v * 14.0 + s) - 0.5) * 0.05;
      let ring = load * (0.35 + 1.2 * smoothstep(-0.8, 0.9, dot(v, blow)) + 1.1 * (n - 0.5)) + e;
      let z = clamp(-d / ring, 0.0, 1.0); let steel = smoothstep(1.0 - 1.2 * e / ring, 1.0, z);
      let shell = fract(z * 2.6 + noise(v * 2.4 + s + 7.0) * 1.2); let lip = 1.0 - smoothstep(e * 1.2, e * 3.2, -d);
      let glass = mix(0.10 + 0.55 * pow(shell, 5.0), 0.30 + 0.68 * smoothstep(0.35, 0.60, noise(v * 5.0 + s + 60.0)), lip); let white = step(f, 0.22);
      let r = mix(glass, 0.86 + 0.1 * n, white * (1.0 - lip)); let thin = mix(0.80 + 0.2 * max(lip, white), 1.0, steel);
      return vec4f(mix(r, 0.14, steel * (1.0 - white)), mix(0.86 - 0.62 * z + 0.12 * shell, 0.10 + 0.06 * noise(v * 9.0), steel), steel * (1.0 - white), (1.0 - smoothstep(-e, e, d)) * thin);
    }
    if (k < 2.5) {        // a cloud from a spray can
      let r = length(v) + 0.25 * (noise(v * 1.6 + s) - 0.5); let near = exp(-r * r * 4.2);
      let fine = drops(w * 62.0, s, near * 1.5, 0.75) / 62.0; let more = drops(w * 23.0, s + 40.0, near * 0.55 * smoothstep(1.0, 0.8, r), 0.55) / 23.0;
      let a = 1.0 - smoothstep(-px.y * 0.4, px.y * 0.6, min(fine, more));
      return vec4f(0.05, 0.54, 0.0, max(a * smoothstep(1.0, 0.85, length(v)), smoothstep(1.15 - load * 0.9, 1.5 - load * 0.9, near * 1.4 + 0.2 * noise(w * 30.0))));
    }
    if (k < 3.5) {        // a fat black marker
      let x = max(1.0 - (1.0 - abs(v.x)) * ratio, 0.0); let n = noise(vec2f(w.x * 0.24, v.y * 5.0 + s));
      let d = length(vec2f(x, v.y * 1.06)) - 1.0 + 0.10 * n; let dry = smoothstep(load - 0.2, load + 0.25, q.x + (n - 0.5) * 0.9);
      return vec4f(0.035 + 0.05 * n, 0.53, 0.25 * step(0.5, f), (1.0 - smoothstep(-px.y, px.y, d)) * (0.97 - 0.8 * dry * smoothstep(0.35, 0.65, n)));
    }
    if (k < 4.5) {        // what is left of a poster pasted on: torn, creased, its print in dots
      let n = fbm(w * 3.4 + s, 5); let t = noise(w * 26.0 + s); let e = px.y;
      let d = max((abs(v.x) - 1.0) * ratio + 0.16, abs(v.y) - 0.84) + (n - 0.5) * 0.75 + (t - 0.5) * 0.07;
      let gone = smoothstep(load - 0.015, load + 0.015, fbm(w * vec2f(5.0, 2.6) + s + 30.0, 4) + (t - 0.5) * 0.08); let fuzz = smoothstep(-0.13, -0.02, d);
      let c = rot(w * 27.0, 0.6); let dot = 1.0 - smoothstep(-0.12, 0.12, length(fract(c) - 0.5) - 0.62 * smoothstep(0.30, 0.75, noise(w * 2.2 + s * 3.0)));
      let crease = 1.0 - smoothstep(0.0, 0.10, abs(noise(w * 4.2 + s + 3.0) - 0.5));
      return vec4f(mix(0.80 + 0.12 * t + 0.08 * fuzz, 0.14, dot * step(f, 0.6) * (1.0 - fuzz) * 0.85), 0.62 + 0.14 * crease + 0.05 * t - 0.06 * fuzz, 0.0, (1.0 - smoothstep(-e, e, d)) * (1.0 - gone));
    }
    if (k < 5.5) {        // a paint roller, nearly dry
      let at = w * 10.0; let lane = noise(vec2f(q.x * 4.0 + s, v.y * 7.0 + s)); let nap = 0.55 * noise(at * 1.5 + s) + 0.45 * noise(at * 3.4 + s);
      let ends = smoothstep(0.0, 0.05, q.x + (lane - 0.5) * 0.09) * smoothstep(0.0, 0.34, 1.0 - q.x + (lane - 0.5) * 0.5);
      let side = 1.0 - smoothstep(0.90, 0.98, abs(v.y) + (lane - 0.5) * 0.10); let rail = smoothstep(0.80, 0.88, abs(v.y)) * 0.25;
      let g = lane * 0.55 + nap * 0.45 + rail - (1.0 - ends) * 0.7;
      return vec4f(0.045 + 0.06 * nap + 0.86 * step(0.66, f), 0.52 + 0.20 * nap, 0.25 * step(0.33, f), smoothstep(load, load + 0.10, g) * side);
    }
    if (k < 6.5) {        // spatter, thrown from the middle
      let r = length(v); let d = min(drops(w * 7.0, s, 0.5 * smoothstep(1.0, 0.2, r), 0.42) / 7.0, drops(w * 19.0, s + 9.0, 0.45 * smoothstep(1.0, 0.1, r), 0.5) / 19.0) * 2.0;
      return vec4f(0.04, 0.58 + clamp(-d * 3.0, 0.0, 0.34), 0.25 * step(0.5, f), (1.0 - smoothstep(-px.y, px.y, d)) * smoothstep(1.0, 0.92, r));
    }
    // cracks round a blow
    let r = length(v); let a = atan2(v.y, v.x) / 6.2832 + 0.5; let c = a * 7.0 + (noise(v * 3.0 + s) - 0.5) * 1.1; let h = hash22(vec2f(floor(c), s));
    let ray = abs(fract(c) - 0.15 - 0.7 * h.x) / 7.0 * 6.2832 * r; let arc = abs(r - 0.30 - 0.4 * h.y - 0.12 * noise(v * 4.0 + s)) + step(0.5, h.x);
    let d = min(select(9.0, ray, r < 0.25 + 0.75 * h.y * h.y), arc) - 0.012 * (1.1 - r);
    return vec4f(0.10, 0.20, 0.0, (1.0 - smoothstep(0.0, px.y, d)) * step(r, 0.98) * 0.75);
  }
`;

export default function ({ THREE, kit }) {
  const song = kit.song, end = Math.max(1, song.duration), H = kit.hash;
  const lines = song.lines.filter((l) => /[\p{L}\p{N}]/u.test(l.text));
  // the passages in which it gets out of hand; for the song this was made for they are known, else as the kit has them
  const known = lines.length > 48 && lines.length < 54 && Math.abs(end - 200) < 4;
  const wild = known ? [{ start: 64.8, end: 85.5, rage: 0.6 }, { start: 143, end: 195.4, rage: 1 }]
    : song.sections.filter((s) => s.kind === "chorus").map((s, i, all) => ({ start: s.start, end: s.end, rage: i === all.length - 1 ? 1 : 0.6 }));
  if (!wild.length) wild.push({ start: end * 0.38, end: end * 0.48, rage: 0.6 }, { start: end * 0.76, end: end * 0.94, rage: 1 });
  const when = (t, p) => (known ? t : p * end); // a moment of that song, or its share of another
  const first = lines.length ? lines[0].start : end * 0.04;
  // what happens to the plate itself: a blow bends it, a saw goes in, three holes, a corner folds; each time it stands more askew
  const DENTS = [[-136, 112, 32, 0], [92, 158, 36, 1], [36, -52, 26, 2], [166, 150, 24, 3], [-52, 104, 32, 4], [-40, -148, 22, 5], [116, 84, 30, 6], [-196, 150, 22, 7]];
  const dentAt = [[first, 0.03], [25.5, 0.1], [40.1, 0.2], [68.7, 0.33], [78, 0.42], [107.2, 0.55], [143.2, 0.7], [161.4, 0.85]].map(([t, p]) => (t === first ? first : when(t, p)));
  const HOLES = [[-108, 158], [58, 128], [-66, -52]], holeAt = [[125.6, 0.6], [126.55, 0.62], [128.2, 0.64]].map(([t, p]) => when(t, p));
  const sawn = [when(47.5, 0.26), when(50.3, 0.29)], folded = when(143.1, 0.76);
  const LEAN = [[22, 0.12, 0.006], [64.9, 0.34, 0.012], [100.1, 0.5, 0.005], [128.2, 0.64, 0.008], [143.1, 0.76, 0.018], [178.5, 0.9, 0.014]].map(([t, p, a]) => [when(t, p), a]);

  // ---- when it is hit: on every syllable, and on the beat where nobody sings
  const blows = [];
  for (const l of lines) for (const c of l.chars) if (c.c.trim()) blows.push(c.start);
  { const step = 30 / (song.bpm || 100), sung = [first, ...blows, end - 0.7]; for (let i = 1; i < sung.length; i++) for (let t = sung[i - 1] + step; t < sung[i] - step * 0.8; t += step) blows.push(t); }
  blows.sort((a, b) => a - b);
  let sum = 0;
  const weight = blows.map((t) => { const w = wild.find((x) => t >= x.start && t < x.end); return (sum += w ? 1.2 + 1.6 * w.rage : 0.55 + 0.35 * (t / end)); });

  // ---- what each blow does. Gestures, not dust: claws of parallel scratches, a chip with its crumbs, a scribble
  const marks = []; // [time, x, y, angle, length, width, tone, seed, load]
  let seed = 0;
  const put = (t, x, y, a, l, w, kind, load, f = 0.5) => void marks.push([t, 0.5 + x / SHEET.w, 0.5 + y / SHEET.h, a, l / SHEET.h, w / SHEET.h, (kind + kit.clamp(f, 0.02, 0.98)) / 8, H(++seed), load]);
  const inTri = (x, y, m = 0) => y < TOP - m && y > (Math.abs(x) + m * 1.15) * 1.732 - 269;
  const quiet = (x, y, r) => (y + r > 201) || (y + r > 158 && x - r < -14 && x + r > -204) || Math.hypot(x - PLAY.x, y - PLAY.y) < PLAY.r + r * 0.6;
  const claw = (t, x, y, a, n, len, w, deep) => { for (let i = 0; i < n; i++) { const o = (i - n / 2) * (w * 2.2 + 2 + 4 * H(seed + 5)), b = a + (H(seed + 9) - 0.5) * 0.09, d = (H(seed + 3) - 0.5) * len * 0.4; put(t + i * 0.012, x - Math.sin(a) * o + Math.cos(a) * d, y + Math.cos(a) * o + Math.sin(a) * d, b, len * (0.6 + 0.6 * H(seed + 7)), w * (0.7 + 0.8 * H(seed + 2)), 0, deep * (0.5 + 0.7 * H(seed + 4))); } };
  const chip = (t, x, y, r, steel) => {
    put(t, x, y, H(seed + 1) * 6.28, r * 2, r * 1.6, 1, kit.clamp(5 / r, 0.12, 0.5), steel);
    const n = 2 + Math.floor(r / 7);
    for (let i = 0; i < n; i++) { const a = H(seed + 6) * 6.28, d = r * (0.8 + 0.9 * H(seed + 8)), q = 1.4 + r * 0.16 * H(seed + 2); put(t + 0.01, x + Math.cos(a) * d, y + Math.sin(a) * d, a, q * 2, q * 1.6, 1, 0.4, H(seed)); }
  };
  const scribble = (t, x, y, a, len, high, n, w, f = 0.1) => {
    const at = (i) => { const u = (i / n - 0.5) * high, v = (i % 2 ? 0.5 : -0.5) * len * (0.75 + 0.5 * H(seed + i * 3)); return [x + Math.cos(a) * v - Math.sin(a) * u, y + Math.sin(a) * v + Math.cos(a) * u]; };
    let p = at(0);
    for (let i = 1; i <= n; i++) { const q = at(i), l = Math.hypot(q[0] - p[0], q[1] - p[1]); put(t + i * 0.016, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, Math.atan2(q[1] - p[1], q[0] - p[0]), l + w, w, 3, 0.8 + 0.5 * H(seed + 1), f); p = q; }
  };
  const roller = (t, x, y, a, len, wide, dry, f = 0.1) => put(t, x, y, a, len, wide, 5, dry, f);
  const G = 900;
  for (let g = 0, e = 0; g < G; g++) {
    while (e < blows.length - 1 && weight[e] < ((g + 0.5) / G) * sum) e++;
    const t = blows[e], age = g / G, h = (k) => H(g * 13.7 + k), big = 0.45 + 0.75 * age;
    // even over the triangle: two numbers that never crowd
    let x = 0, y = 0;
    for (let k = 0; k < 12; k++) { const n = g * 1.618 + k * 311.7; x = (((n * 0.7548776662) % 1) - 0.5) * 500; y = ((n * 0.5698402910) % 1) * 440 - 215; if (inTri(x, y, 6)) break; }
    const r = h(1), a = h(2) < 0.6 ? 0.35 + 0.9 * h(3) : -0.2 - 1.0 * h(3);
    if (g % 24 === 7) { if (!quiet(x, y, 14)) claw(t, x, y, a * 0.8, 1, 150 + 170 * h(4), 4 + 4 * h(5), 1.4); }
    else if (g > 150 && g % 26 === 3) { const s = (40 + 36 * h(4)) * (0.6 + 0.6 * age); if (!quiet(x, y, s * 0.8)) chip(t, x, y, s, 1); }
    else if (r < 0.34 - 0.12 * age) { if (!quiet(x, y, 8)) claw(t, x, y, a, 2 + Math.floor(h(4) * 4 * big), (30 + 120 * h(5) ** 2) * (0.6 + 0.6 * big), 1.3 + 2.4 * h(6) * big, 0.55 + 0.55 * age); }
    else if (r < 0.64) { const s = (4 + 34 * h(5) ** 2.4) * big; if (!quiet(x, y, s)) chip(t, x, y, s, 0.1 + 0.9 * h(6)); }
    else if (r < 0.74) { if (!quiet(x, y, 20)) scribble(t, x, y, a + (h(4) - 0.5), 30 + 90 * h(5), 14 + 70 * h(6) * big, 2 + Math.floor(h(7) * 7), 3.4 + 3 * h(8)); }
    else if (r < 0.80) { const s = 60 + 90 * h(5) * big; if (!quiet(x, y, s * 0.4)) put(t, x, y, 0, s, s, 2, 0.3 + 0.5 * h(6)); }
    else if (r < 0.86) { const s = 60 + 90 * h(5) * big; if (!quiet(x, y, s * 0.4)) put(t, x, y, h(4) * 6, s, s, 6, 0.5, 0.1); }
    else if (r < 0.91) { const s = 44 + 60 * h(5); if (!quiet(x, y, s * 0.6)) put(t, x, y, (h(4) - 0.5) * 0.7, s * (1 + h(6)), s, 4, 0.52 + 0.10 * h(6), h(7)); }
    else { const s = 80 + 190 * h(5) * big; if (!quiet(x, y, 28)) roller(t, x, y, (h(4) - 0.5) * 1.4, s, 30 + 30 * h(6), 0.40 + 0.14 * h(7)); }
  }
  // where the plate itself is struck the enamel goes, and later cracks run from there
  DENTS.forEach(([x, y, r], i) => { if (i > 4) put(dentAt[i], x, y, i, r * 2.3, r * 2.3, 7, 0.5); chip(dentAt[i], x + 3, y - 2, r * (i ? 0.42 : 0.26), 1); });
  HOLES.forEach(([x, y], i) => { put(holeAt[i], x, y, i * 2, 66, 66, 7, 0.5); put(holeAt[i], x, y, i * 2.1, 36, 30, 1, 0.42, 1); });
  for (let i = 0; i < 22; i++) { const u = i / 21, y = 110 + 24 * u + (H(i + 0.3) - 0.5) * 9; chip(sawn[0] + (sawn[1] - sawn[0]) * (1 - u), 100 + 128 * u, y, 2.5 + 5 * H(i + 0.7), 0.3 + H(i)); }
  // what stays of every line when the next one is slapped over it
  const slap = lines.map((l, i) => ({ l, tilt: (i % 2 ? 1 : -1) * (H(i + 0.5) < 0.16 ? -1 : 1) * (0.028 + 0.085 * H(i * 3.1)) * (1 - 0.6 * kit.clamp(([...l.text].length - 9) / 13)), y: 22 + 30 * (H(i * 1.9) - 0.5) }));
  slap.forEach(({ l, tilt, y }, i) => put(l.start + 0.1, 26 * (H(i + 0.9) - 0.5), y + 40 * (H(i + 0.8) - 0.5), tilt, 380 + 60 * H(i), 50 + 46 * H(i + 0.6), 5, 0.52 + 0.06 * H(i + 0.2), 0.1));
  for (const m of marks.slice(-slap.length)) if (slap.length) m[7] = 0.46 + 0.08 * m[7]; // nearly straight
  // when it gets out of hand the strokes go on over the edge
  // [x, y, angle, length, width, r(oller) w(hite roller) m(arker) s(patter)]: drawn by hand, no two alike
  const OVER = [
    [-215, -112, 0.47, 540, 64, "r"], [330, 168, 0.30, 230, 44, "r"], [300, -140, -0.62, 300, 30, "w"], [-330, 150, 0.86, 120, 5, "m"], [255, -165, 0, 150, 0, "s"], [-345, 196, -0.35, 190, 24, "w"], [318, -70, 0.8, 130, 6, "m"], [-318, -160, 0.24, 240, 26, "w"], [330, 120, 0, 150, 0, "s"],
    // the last time the sign is simply crossed out
    [-10, 0, 0.50, 830, 60, "x"], [34, -8, -0.475, 740, 54, "x"], [-350, 30, -0.95, 130, 6, "m"], [345, 30, 0.10, 220, 26, "w"], [-300, -196, 0.06, 240, 34, "r"], [320, 196, -0.16, 220, 28, "w"], [270, -150, 0.95, 110, 7, "m"], [-385, 90, 0, 150, 0, "s"], [320, -200, 0.10, 220, 34, "r"], [-370, -60, 1.0, 160, 22, "w"], [395, -90, 0, 140, 0, "s"], [-335, 205, 0.04, 200, 24, "r"],
  ];
  for (const w of wild) OVER.slice(...(w.rage < 1 ? [0, 9] : [0, 99])).forEach(([x, y, a, len, wide, how], i, all) => {
    const h = (k) => H(i * 5.7 + k + w.start), t = w.start + (how === "x" ? 0.16 * (i - 9) : i < 2 ? 0.45 + 0.4 * i : (w.end - w.start) * 0.66 * (i / all.length));
    if (how === "m") scribble(t, x, y, a, len, 110 + 50 * h(1), 11 + Math.floor(h(2) * 6), wide, 0.9);
    else if (how === "s") put(t, x, y, h(3) * 6, len, len, 6, 0.5, 0.9);
    else roller(t, x, y, a + (x < 0 && how !== "x" ? Math.PI : 0), len, wide, how === "x" ? 0.16 : 0.26 + 0.16 * h(4), how === "w" ? 0.9 : 0.5);
  });
  marks.sort((a, b) => a[0] - b[0]);
  const N = Math.min(8000, marks.length), at = marks.map((m) => m[0]);
  const sheet = kit.marks(N, (i) => marks[i].slice(1), { w: 2256, h: 1248, mark: MARK });
  const made = (t) => { let lo = 0, hi = N; while (lo < hi) { const c = (lo + hi) >> 1; if (at[c] <= t) lo = c + 1; else hi = c; } return lo; };

  // ---- layers: strokes on the desk, the post, the sign; then the chips in the air; then the words
  const back = kit.layer(), air = kit.layer({ fov: 30 }), front = kit.layer();
  const rig = (layer) => { const a = new THREE.Group(), b = new THREE.Group(); a.position.y = FOOT; b.position.y = -FOOT; a.add(b); layer.add(a); return [a, b]; };
  const [sway, body] = rig(back), [sway2, face] = rig(front);
  const paints = { red: RED, deep: DEEP, black: BLACK, white: WHITE, rust: RUST };
  const vecs = (list) => list.map((v) => `vec4f(${v.map((x) => (+x).toFixed(1)).join(", ")})`).join(", ");

  const beyond = kit.shade(body, SHAPE + `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let e = vec2f(1.4 / 2256.0, 1.4 / 1248.0); let t = tex.art(uv); let k = t.rgb / max(t.a, 0.01); if (t.a < 0.4 || u.reach < -20.0) { return vec4f(0.0); }
      let r = tex.art(uv + vec2f(e.x, 0.0)); let l = tex.art(uv - vec2f(e.x, 0.0)); let o = tex.art(uv + vec2f(0.0, e.y)); let b = tex.art(uv - vec2f(0.0, e.y));
      let g = vec2f(r.g - l.g, o.g - b.g);
      let n = normalize(vec3f(-g * 1.5, 1.0)); let light = normalize(vec3f(-0.45, 0.62, 0.64));
      let c = mix(u.black, u.white, smoothstep(0.35, 0.65, k.r)) * (0.50 + 0.80 * max(dot(n, light), 0.0)) + vec3f(0.42) * pow(max(dot(reflect(-light, n), vec3f(0.0, 0.0, 1.0)), 0.0), 14.0);
      let far = tri(p) + 70.0 * (noise(p * 0.03) - 0.5) + 26.0 * (noise(p * 0.25) - 0.5);
      let far2 = rot(p + vec2f(0.0, 257.0), u.lean) - vec2f(0.0, 257.0); let rim = min(464.0 - abs(far2.x), 252.0 - abs(far2.y)) - 26.0 * noise(p * vec2f(0.05, 0.16));
      let near = vec4f(r.b, l.b, o.b, b.b) / max(vec4f(r.a, l.a, o.a, b.a), vec4f(0.05)); let bits = step(vec4f(0.10), near) * step(near, vec4f(0.45)); // the paint that was thrown, and not a scratch
      let mine = smoothstep(0.12, 0.18, k.b) * smoothstep(0.42, 0.32, k.b) * step(0.50, k.g) * max(step(k.r, 0.24), step(0.86, k.r)) * step(2.5, dot(bits, vec4f(1.0)));
      return vec4f(c, smoothstep(0.45, 0.62, t.a) * mine * smoothstep(0.0, 3.0, rim) * smoothstep(u.reach + 8.0, u.reach - 8.0, far));
    }`, { w: SHEET.w, h: SHEET.h, uniforms: { black: BLACK, white: WHITE, reach: 0, lean: 0 }, textures: { art: sheet.texture } });

  // the post: a steel pipe, sawn off in the street
  kit.shade(body, `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let x = p.x / 13.0; let y = p.y - 6.0; let end = -253.0 - 4.5 * sqrt(max(1.0 - x * x, 0.0)) + 1.6 * (noise(vec2f(p.x * 0.7, 3.0)) - 0.5);
      let zinc = voronoi(p * 0.13).z; let wet = fbm(p * vec2f(0.25, 0.05), 3);
      var c = vec3f(0.62, 0.62, 0.61) * (0.86 + 0.06 * zinc + 0.12 * wet);
      c = c * (0.34 + 0.70 * exp(-pow((x + 0.42) * 1.5, 2.0))) + vec3f(0.35) * exp(-pow((x + 0.46) * 6.0, 2.0)) + 0.10 * smoothstep(0.75, 1.0, x);
      c = mix(c, u.rust * (0.5 + 0.7 * wet), smoothstep(26.0, 2.0, y - end + 22.0 * (wet - 0.5)) * 0.75);
      c = mix(c, vec3f(0.80, 0.79, 0.77), smoothstep(2.2, 1.2, y - end));
      c *= 1.0 - 0.6 * smoothstep(-243.0, -222.0, y) * step(y, 0.0);
      return vec4f(c, inside(max(max(abs(p.x) - 13.0, end - y), y - 238.0 + 2.0 * x * x)));
    }`, { w: 34, h: 520, uniforms: { rust: RUST } });

  // ---- the sign
  const sign = kit.shade(body, SHAPE + `
    fn paint(p0: vec2f, uv0: vec2f) -> vec4f {
      let s = p0 + vec2f(0.0, 2.0); let bent = smoothstep(231.0, 233.0, dot(s - vec2f(0.0, ${MID}.0), FN)) * u.fold;
      let p = unfold(s, u.fold * 0.9);
      // through the plate: three holes and the saw's way in
      let wob = noise(p * 0.45) - 0.5; let holes = array<vec4f, 3>(${vecs(HOLES.map(([x, y], i) => [x, y, i, 0]))});
      var gone = 9.0;
      for (var i = 0; i < 3; i++) { let q = p - holes[i].xy; let r = length(q) + step(u.holes, holes[i].z + 0.5) * 99.0; gone = min(gone, r - 5.4 - 1.6 * wob); }
      let way = vec2f(130.0, 24.0) / 132.2; let sp = p - vec2f(230.0, 134.0); let sx = -dot(sp, way); let sy = dot(sp, vec2f(-way.y, way.x)) + 5.0 * (noise(vec2f(sx * 0.03, 2.0)) - 0.5);
      let kerf = max(abs(sy) - 2.7 - 2.6 * abs(fract(sx * 0.13) - 0.5) - 1.6 * wob, sx - u.saw + 99.0 * step(u.saw, 0.5)); gone = min(gone, kerf);
      let d = tri(p); let e = 0.7;
      let out = normalize(vec2f(tri(p + vec2f(e, 0.0)) - tri(p - vec2f(e, 0.0)), tri(p + vec2f(0.0, e)) - tri(p - vec2f(0.0, e))) + 0.0001);
      // the damage
      let at = p / vec2f(${SHEET.w}.0, ${SHEET.h}.0) + 0.5; let tx = vec2f(1.0 / 2256.0, 1.0 / 1248.0) * 1.2;
      let rim = smoothstep(-${BORDER[1]}.0 - 2.0, -${BORDER[1]}.0, tri(p)); let note = 1.0 - smoothstep(-0.8, 0.8, sdBox(p - vec2f(-134.0, 176.0), vec2f(62.0, 20.0), 4.0) + 24.0 * (noise(p * 0.09) - 0.5) + 9.0 * (noise(p * 0.33) - 0.5) + 4.0 * (noise(p * 1.1) - 0.5));
      let t0 = tex.art(at); let thrown = smoothstep(0.10, 0.18, t0.b / max(t0.a, 0.05)) * smoothstep(0.42, 0.32, t0.b / max(t0.a, 0.05));
      let t = t0 * (1.0 - note) * (1.0 - 0.95 * rim * (1.0 - thrown) * smoothstep(0.42, 0.50, noise(p * 0.045 + 3.0) + 0.25 * (noise(p * 0.4) - 0.5)) * step(t0.b, 0.4)); let a = t.a; let lum = t.r / max(a, 0.01); let metal = smoothstep(0.35, 0.75, t.b / max(a, 0.01));
      let l = tex.art(at - vec2f(tx.x, 0.0)); let r = tex.art(at + vec2f(tx.x, 0.0)); let b = tex.art(at - vec2f(0.0, tx.y)); let o = tex.art(at + vec2f(0.0, tx.y));
      let cut = vec2f((r.g - r.a * 0.5) - (l.g - l.a * 0.5), (o.g - o.a * 0.5) - (b.g - b.a * 0.5));
      // glass melted on steel: never quite flat, thick and round at the rim, a step where white meets red
      var g = 0.017 * vec2f(cos(p.x * 0.019 + p.y * 0.011 + 1.0), cos(p.y * 0.023 - p.x * 0.008)) + 0.0085 * vec2f(cos(p.x * 0.047 - p.y * 0.029), cos(p.y * 0.041 + p.x * 0.037 + 2.0)) + 0.0022 * vec2f(sin(p.x * 0.21 + 1.3 * sin(p.y * 0.17)), sin(p.y * 0.19 + 1.7 * sin(p.x * 0.13)));
      let bump = 1.0 - smoothstep(-13.0, 0.5, d);
      g -= out * 0.95 * (1.0 - bump) * (1.0 - bump);
      g += out * 0.30 * (exp(-pow((d + ${BORDER[0] + 0.8}) / 0.9, 2.0)) - exp(-pow((d + ${BORDER[1]}.0) / 1.1, 2.0)));
      // blows bend the plate, and with it everything it mirrors
      let dents = array<vec4f, 8>(${vecs(DENTS)});
      for (var i = 0; i < 8; i++) { let q = p - dents[i].xy; let r = length(q) / dents[i].z; let hit = clamp(u.dents - dents[i].w, 0.0, 1.0); g += hit * q / dents[i].z * (0.62 * exp(-r * r * 1.6) + 0.10 * exp(-pow((r - 1.15) * 5.0, 2.0))); }
      g += FN * bent * 0.34;
      let ring = u.shiver * vec2f(cos(p.x * 0.05 + u.now * 31.0) * cos(p.y * 0.035), -sin(p.x * 0.04) * sin(p.y * 0.05 + u.now * 27.0)); g += ring;
      let border = smoothstep(${BORDER[0]}.4, ${BORDER[0] - 0.4}, -d) + smoothstep(${BORDER[1]}.4 - 0.8, ${BORDER[1]}.4, -d);
      let pool = fbm(p * 0.02 + 4.0, 3);
      var glass = mix(u.white * (0.86 + 0.07 * pool), mix(u.red, u.deep, 0.16 * smoothstep(0.3, 0.8, pool)), border);
      // pinholes, where gas came up through the melt
      let cell = p / 46.0; let id = floor(cell); let hp = hash22(id + 2.0); let pr = 0.35 + 1.1 * hash21(id + 9.0); let po = (fract(cell) - 0.1 - 0.8 * hp) * 46.0; let there = step(0.80, hash21(id + 5.0));
      glass = mix(glass, vec3f(0.10, 0.02, 0.02), there * (1.0 - smoothstep(pr - 0.4, pr + 0.4, length(po))) * 0.9); g += there * po * 0.05 * exp(-dot(po, po) / (5.0 * pr * pr));
      // steel under it, with rust where it has been bare
      let grain = noise(p * vec2f(0.12, 1.3)); let old = smoothstep(0.50, 0.70, fbm(p * 0.09 + 20.0, 4)) * smoothstep(0.35, 0.22, lum);
      let scale = fbm(p * 0.7, 2); let steel = mix(vec3f(0.60, 0.59, 0.58) * (0.18 + 1.25 * lum) * (0.75 + 0.5 * grain), mix(u.rust * 0.45, u.rust * 1.15, scale), old * 0.8);
      let laid = mix(u.black * (0.75 + 1.4 * lum), u.white * (0.35 + 0.65 * lum), smoothstep(0.16, 0.75, lum));
      var c = mix(glass, mix(laid, steel, metal), a);
      // the scratch along the border: how far the song has come
      let head = mix(-${LINE.x}.0, ${LINE.x}.0, u.progress); let wander = p.y - ${LINE.y}.0 - 3.0 * (noise(vec2f(p.x * 0.045, 8.0)) - 0.5) - 1.3 * (noise(vec2f(p.x * 0.34, 5.0)) - 0.5); let up = step(0.0, wander);
      let half = (1.5 + 1.7 * noise(vec2f(p.x * 0.27, 1.0 + 3.0 * up)) + 1.3 * noise(vec2f(p.x * 0.9, 9.0 + 4.0 * up)) + 6.5 * pow(noise(vec2f(p.x * 0.12, 4.0 + up)), 5.0)) * smoothstep(-${LINE.x}.0 - 1.0, -${LINE.x}.0 + 7.0, p.x) * smoothstep(head + 0.5, head - 5.0, p.x);
      let rut = smoothstep(0.0, 0.5, half) * (1.0 - smoothstep(half - 0.4, half + 0.4, abs(wander))); let deep = 1.0 - smoothstep(half * 0.60 - 0.5, half * 0.60 + 0.5, abs(wander + 0.3));
      c = mix(c, mix(mix(u.black, vec3f(0.42, 0.40, 0.38), noise(p * 0.8)), vec3f(0.33, 0.32, 0.32) * (0.25 + 0.95 * noise(vec2f(p.x * 0.05, wander * 2.6))), deep), rut);
      g += vec2f(0.0, 1.0) * smoothstep(0.0, 1.0, half) * sign(wander) * 1.1 * exp(-pow((abs(wander) - half) / 0.8, 2.0));
      let n = normalize(vec3f(-g - cut * 1.5, 1.0));
      let light = normalize(vec3f(-0.45, 0.62, 0.64)); let diff = clamp(dot(n, light), 0.0, 1.0);
      c = c * (0.50 + 0.78 * diff) * mix(1.0, 0.70 + 0.38 * smoothstep(-1.1, 0.5, p.y / 235.0 - 0.25 * p.x / 235.0 + n.y * 1.6), 1.0 - 0.5 * a);
      let e2 = (p - vec2f(0.0, 40.0)) / 235.0 + n.xy * 3.4 + u.look;
      let gloss = mix(1.0, mix(0.26, 0.0, smoothstep(0.2, 0.6, lum)), a) * (1.0 - rut);
      c += vec3f(1.0, 0.97, 0.95) * sky(e2) * 0.46 * gloss;
      c += vec3f(1.0) * pow(clamp(dot(reflect(-light, n), vec3f(0.0, 0.0, 1.0)), 0.0, 1.0), 40.0) * (0.55 * gloss + 0.30 * a * (metal + 0.4));
      // the plate behind, seen at the lower right
      let behind = max(tri(unfold(s - vec2f(2.6, -3.4), u.fold * 0.9)), 1.6 - gone);
      let edge = mix(u.deep * 0.45, vec3f(0.22, 0.21, 0.21), step(gone, 6.0)) * (0.7 + 0.5 * grain);
      let whole = max(d, 0.4 - gone); c = mix(c, c * 0.35 + 0.08, smoothstep(2.6, 0.4, gone));
      return vec4f(mix(edge, clamp(c, vec3f(0.0), vec3f(1.0)), inside(whole)), max(inside(whole), inside(behind)));
    }`, { w: 548, h: 480, x: 0, y: 2, uniforms: { ...paints, look: [0, 0], shiver: 0, dents: 0, holes: 0, saw: 0, fold: 0 }, textures: { art: sheet.texture } });

  // ---- bolts: enamelled caps. The big one plays
  const CAP = SHAPE + `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let r = length(p); let n1 = noise(p * 0.30 + u.big * 7.0); let n2 = noise(p * 1.1 + 4.0);
      let flat = smoothstep(26.0, 12.0, r); let n = normalize(vec3f(p / 26.0 * mix(1.05, 0.30, flat), 1.0)); let light = normalize(vec3f(-0.45, 0.62, 0.64));
      let e = n.xy * vec2f(0.9, 0.9) + p / 90.0 + u.look * 0.5;
      var c = u.white * (0.42 + 0.62 * clamp(dot(n, light), 0.0, 1.0)) * (0.97 + 0.05 * n1);
      c += vec3f(0.55) * smoothstep(-0.95, -0.90, e.x * 0.9 - e.y * 0.44) * smoothstep(-0.60, -0.66, e.x * 0.9 - e.y * 0.44);
      // the sign on it, pressed in and filled with black
      let tr = p + vec2f(3.6, 0.0); let play = max(-tr.x - 7.6, abs(tr.y) * 0.866 + tr.x * 0.5 - 8.2) - 1.4;
      let stop = min(sdBox(p - vec2f(-6.0, 0.0), vec2f(3.4, 10.6), 1.0), sdBox(p - vec2f(6.0, 0.0), vec2f(3.4, 10.6), 1.0));
      let k = mix(play, stop, step(0.5, u.on)) + 40.0 * (1.0 - u.big) - 0.5 * u.over; let into = inside(k);
      c = mix(c, vec3f(1.0), 0.8 * smoothstep(2.0, 0.6, k) * (1.0 - into) * smoothstep(0.2, -0.6, dot(normalize(p + 0.01), light.xy)));
      c = mix(c, u.black * (1.0 + 1.0 * smoothstep(-2.0, 0.0, k)), into);
      // knocked off round its edge, the more the longer it goes on
      let worn = r + 7.0 * u.progress * (1.5 * noise(p * 0.15 + 3.0) + 0.45 * noise(p * 0.5) - 0.62); let chip = smoothstep(24.7, 25.5, worn);
      c = mix(c, vec3f(0.99, 0.98, 0.95), 0.7 * smoothstep(23.2, 24.6, worn) * step(0.02, u.progress)); c = mix(c, vec3f(0.17, 0.16, 0.16) * (0.6 + 0.4 * n1 + 0.4 * n2), chip);
      // the steel washer it sits on
      let ring = smoothstep(26.0, 26.7, r); let turn = 0.5 + 0.5 * dot(p / max(r, 0.1), light.xy);
      c = mix(c, vec3f(0.13, 0.125, 0.125) + vec3f(0.5) * pow(turn, 3.0) * (0.6 + 0.5 * noise(vec2f(r * 3.0, 1.0))) * smoothstep(31.0, 29.0, r), ring); c = mix(c, vec3f(0.04), 0.8 * smoothstep(1.6, 0.0, abs(r - 26.6)));
      let fall = 0.55 * smoothstep(11.0, -3.0, length(p - vec2f(2.4, -4.0)) - 30.0);
      return over(vec4f(0.02, 0.01, 0.01, fall), vec4f(c, inside(r - 31.0)));
    }`;
  const cap = (layer, x, y, big) => kit.shade(layer, CAP, { w: 90, h: 90, x, y, uniforms: { black: BLACK, white: WHITE, look: [0, 0], on: 0, over: 0, big } });
  const small = cap(body, 0, 150, 0); small.scale.setScalar(0.44);

  // the maker's note, fired into the enamel
  const NOTE = { font: "poster", weight: 700, color: WHITE, rough: 0.3, relief: 0.3 }, noteX = -188;
  const title = kit.text(body, song.title || " ", { ...NOTE, size: 20 }), by = kit.text(body, song.artist || " ", { ...NOTE, size: 11.5, weight: 600 });
  title.scale.setScalar(Math.min(1, 150 / title.w)); title.position.set(noteX + (title.w * title.scale.x) / 2, 184, 0);
  let note = "";

  // ---- chips in the air: shards of red glass, white where they broke
  air.add(new THREE.HemisphereLight("#ffffff", "#5a4a48", 1.7)); { const sun = new THREE.DirectionalLight("#fff6ee", 3.2); sun.position.set(-0.6, 0.8, 0.9); air.add(sun); }
  const glass = kit.keep(new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: 90, specular: "#b0a8a4", side: THREE.DoubleSide }));
  const EACH = 120, shards = [0, 1, 2, 3, 4].map((k) => {
    const n = 8 + (k % 3), rim = Array.from({ length: n }, (_, i) => { const a = ((i + 0.6 * H(k * 9 + i)) / n) * Math.PI * 2, r = 0.42 + 0.58 * H(k * 7 + i + 0.5); return [Math.cos(a) * r, Math.sin(a) * r]; });
    const pos = [], col = [], red = new THREE.Color(RED), pale = new THREE.Color("#efe9e0"), dark = new THREE.Color("#8c0a11");
    const face = (a, b, c, ink) => { pos.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) col.push(ink.r, ink.g, ink.b); };
    rim.forEach((p, i) => { // glass that was round the bend of the plate: hollow, thin, its edge white
      const q = rim[(i + 1) % n], sag = (v) => -0.16 * v[0] * v[0], up = [...p, 0.03 + sag(p)], uq = [...q, 0.03 + sag(q)], dp = [p[0] * 0.90, p[1] * 0.90, -0.05 + sag(p)], dq = [q[0] * 0.90, q[1] * 0.90, -0.05 + sag(q)];
      face([0.05, 0, 0.05], up, uq, k === 3 ? pale : red); face([0, 0, -0.05], dq, dp, k === 2 ? pale : dark); face(up, dp, dq, pale); face(up, dq, uq, pale);
    });
    const g = kit.keep(new THREE.BufferGeometry()); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    const mesh = new THREE.InstancedMesh(g, glass, EACH); mesh.frustumCulled = false; mesh.count = 0; air.add(mesh); return mesh;
  });
  // [time, x, y, how many, how hard, from how wide a patch]: from the sign's face, on the blows of the wild passages, and with every blow to the plate
  const bursts = [];
  for (const w of wild) { let was = 0; for (const t of blows) if (t >= w.start - 0.05 && t < w.end - 0.8 && t - was > 0.33) { const k = bursts.length; let x = 0, y = 90; for (let i = 0; i < 8; i++) { x = (H(k * 3.3 + i) - 0.5) * 480; y = 215 - 380 * H(k * 5.9 + i) ** 1.4; if (inTri(x, y, 12)) break; } if (!was) x = 0, y = 130; bursts.push([t, x, y, Math.round((was ? 26 : 70) * (0.5 + w.rage)), 0.65 + 0.5 * w.rage, was ? 50 : 210]); was = t; } }
  DENTS.forEach(([x, y], i) => bursts.push([dentAt[i], x, y, 8, 0.4])); HOLES.forEach(([x, y], i) => bursts.push([holeAt[i], x, y, 14, 0.7])); for (let i = 0; i < 9; i++) bursts.push([sawn[0] + (i / 9) * (sawn[1] - sawn[0]), 228 - 14 * i, 134 - 2.6 * i, 5, 0.45]);
  bursts.sort((a, b) => a[0] - b[0]);
  const KEYS = 14, dice = bursts.map(([, , , n], k) => Float32Array.from({ length: n * KEYS }, (_, j) => H(k * 17.3 + Math.floor(j / KEYS) * 3.7 + (j % KEYS))));
  const pose = new THREE.Object3D();
  const fly = (t) => {
    const count = shards.map(() => 0);
    for (const [k, [t0, x0, y0, n, hard, wide = 16]] of bursts.entries()) {
      if (t0 > t) break; const s = t - t0; if (s > 1.7) continue;
      for (let i = 0; i < n; i++) {
        const h = (q) => dice[k][i * KEYS + q], m = Math.floor(h(1) * 5); if (count[m] >= EACH) continue;
        const x = x0 + (h(12) - 0.5) * 2 * wide * (wide > 99 ? 1 : 0.7), y = Math.min(222, y0 + (h(13) - 0.5) * wide), a = Math.atan2(y - 40, x) + (h(2) - 0.5) * 2.4, v = (110 + 560 * h(3) ** 1.7) * hard, drag = (1 - Math.exp(-1.5 * s)) / 1.5;
        const px = x + Math.cos(a) * v * drag, py = y + (Math.sin(a) * v + 150 * hard) * drag - 330 * s * s, pz = 230 * h(4) * hard * drag, near = 1 + pz / 1000;
        const room = kit.clamp(Math.min(462 - Math.abs(px * near), 254 - Math.abs(py * near)) / 16) * kit.clamp((1.7 - s) * 5) * kit.clamp(s * 30); if (room <= 0) continue;
        pose.position.set(px, py, pz); pose.rotation.set(h(5) * 6 + s * (h(6) - 0.5) * 22, h(7) * 6 + s * (h(8) - 0.5) * 22, h(9) * 6 + s * 5); const z = (3 + 17 * h(10) ** 2.2) * room; pose.scale.set(z, z * (0.4 + 0.6 * h(11)), z); pose.updateMatrix();
        shards[m].setMatrixAt(count[m]++, pose.matrix);
      }
    }
    shards.forEach((g, i) => { g.count = count[i]; g.visible = count[i] > 0; g.instanceMatrix.needsUpdate = true; });
  };

  // ---- the words: slapped across with a roller, black, every line at its own angle
  const LEAD = 0.3, SWEEP = 0.27, HOLD = 1.4, HH = 57, BY = -25, MAX = 770, SIZE = 50;
  const BAND = SHAPE + `
    // drops round the stroke, more where the roller stopped: how far the nearest one is (one to a cell)
    fn drops(q: vec2f, cell: f32, s: f32, big: f32) -> f32 {
      let i = floor(q / cell); let h = hash22(i + s); let k = hash21(i * 1.3 + s + 3.0); let r = 0.03 + big * k * k * k * k; let c = (i + 0.5 + (h - 0.5) * (1.0 - 2.0 * r)) * cell;
      let off = max(abs(c.y) - ${HH}.0, 0.0) + max(u.ends.x - c.x, 0.0) * 0.8 + max(c.x - u.ends.y + 40.0, 0.0) * 0.55 + 200.0 * step(444.0, abs(c.x)); let dens = 0.55 * exp(-off * 0.045);
      return length((q - c) * vec2f(1.0, 0.8 + 0.4 * h.y)) - r * cell + 99.0 * step(dens, hash21(i + s + 11.0));
    }
    fn paint(p0: vec2f, uv: vec2f) -> vec4f {
      let w = p0 + vec2f(0.0, ${BY}.0); let q = rot(w - vec2f(0.0, u.cy), -u.tilt); let sd = u.seed;
      let n0 = noise(q * vec2f(0.55, 0.8) + sd); let n1 = noise(q * vec2f(0.55, 0.8) + sd + vec2f(0.0, 0.55)); let f0 = noise(q * 1.7 + sd); let f1 = noise(q * 1.7 + sd + vec2f(-0.5, 0.6));
      let ropes = noise(vec2f(q.x * 0.006 + sd, q.y * 0.42)); let rope2 = noise(vec2f(q.x * 0.006 + sd, q.y * 0.42 + 0.35)); let nap = 0.55 * n0 + 0.45 * f0;
      let n = vec2f(0.075 * (f0 - f1), 0.07 * (n0 - n1) + 0.075 * (f0 - f1) + 0.11 * (ropes - rope2));
      let mid = 0.5 * (u.ends.x + u.ends.y);
      var on = 0.0; var rail = 0.0;
      for (var j = 0; j < 2; j++) { // there and back again: two passes, not quite over each other
        let f = f32(j); let h = hash22(vec2f(sd, f * 7.0 + 1.0)); let l = rot(q - vec2f(mid, (0.5 - f) * ${HH}.0 * 0.92), (h.x - 0.5) * 0.030);
        let x0 = u.ends.x - mid + (h.x - 0.3) * 58.0; let x1 = max(u.ends.y - (h.y * 0.7) * 90.0, u.words + 70.0) - mid; let v = l.y / (${HH}.0 * 0.555);
        let lane = noise(vec2f(l.x * 0.010 + sd * 3.0, v * 7.0 + f * 9.0 + sd)); let fine = noise(vec2f(l.x * 0.035, v * 17.0 + sd));
        let dry = smoothstep(u.words + 26.0, x1 + mid, l.x + mid + (lane - 0.5) * 130.0 + (fine - 0.5) * 50.0); let wet = smoothstep(x0 - 3.0, x0 + 7.0, l.x + (lane - 0.5) * 30.0 + (nap - 0.5) * 16.0);
        let rim = abs(v) + (nap - 0.5) * 0.10 + (lane - 0.5) * 0.07; let side = 1.0 - smoothstep(0.955, 1.0, rim);
        let thin = smoothstep(0.55, 1.0, abs(v)) * 0.22 + dry * 1.05 + 0.16 * smoothstep(20.0, 0.0, l.x - x0);
        on = max(on, side * wet * smoothstep(thin - 0.10, thin + 0.05, nap * 0.75 + 0.25 * lane + 0.06));
        rail = max(rail, exp(-pow((rim - 0.93) / 0.045, 2.0)) * (1.0 - dry) * step(0.0, l.y * (0.5 - f)));
      }
      let gleam = sky(q / vec2f(420.0, 235.0) + vec2f(-0.12, 0.25) + n * 5.5 + u.look) + 0.55 * sky(q / vec2f(420.0, 235.0) + vec2f(-0.95, 0.3) + n * 5.5 + u.look);
      var c = u.black * (0.78 + 0.30 * nap + 0.25 * ropes) + vec3f(0.17) * gleam + vec3f(0.9) * max(n.y, 0.0) * (0.35 + 2.4 * rail) + rail * 0.02;
      c = mix(c, vec3f(0.0), 0.5 * smoothstep(0.24, 0.17, f0) * smoothstep(0.5, 0.3, n0));
      let spat = 1.0 - smoothstep(-0.5, 0.5, min(drops(q, 15.0, sd, 0.40), drops(q, 6.0, sd + 5.0, 0.42)));
      // and it runs, straight down whatever the angle
      let col = w.x / 23.0; let i = floor(col); let h = hash22(vec2f(i, sd + 2.0)); let cx = (i + 0.3 + 0.4 * h.x) * 23.0; let there = step(hash21(vec2f(i, sd)), 0.50) * step(u.ends.x + 26.0, cx) * step(cx, u.words + 70.0);
      c = mix(c, u.black * 0.85, spat * (1.0 - on));
      let from0 = u.cy + (cx * sin(u.tilt) - ${HH}.0 + 5.0) / cos(u.tilt); let len = (10.0 + 120.0 * h.y * h.y * h.y) * (1.0 - exp(-u.age * (0.7 + 1.6 * h.x))) * (0.85 + 0.35 * u.bass); let y = from0 - w.y;
      let wide = mix(3.6, 1.6, clamp(y / max(len, 1.0), 0.0, 1.0)) * (0.6 + 0.8 * h.x) + 5.0 * exp(-max(y, 0.0) * 0.35); let dx = w.x - cx - 0.8 * sin(y * 0.11 + h.x * 9.0);
      let bead = length(vec2f(dx, (y - len) * 0.72)) - (1.7 + 1.5 * h.y); let rd = min(max(abs(dx) - wide, max(-y, y - len)), bead); let run = there * (1.0 - smoothstep(-0.5, 0.5, rd)) * step(0.5, len);
      let round = clamp(dx / 2.4, -1.0, 1.0); c = mix(c, u.black * 0.9 + 0.24 * exp(-pow((round + 0.42) * 4.0, 2.0)) * smoothstep(1.0, 6.0, y), run * (1.0 - on));
      // where the roller is just now; what is left of the line before goes under it; dry paint falls off in flakes
      let edge = w.x + (noise(vec2f(w.y * 0.07, sd)) - 0.5) * 46.0 + (nap - 0.5) * 26.0;
      let seen = smoothstep(u.front + 3.0, u.front - 3.0, edge) * smoothstep(u.gone - 3.0, u.gone + 3.0, edge) * smoothstep(u.flake - 0.05, u.flake, 0.62 * noise(q * 0.055 + sd) + 0.38 * nap);
      return vec4f(c, max(max(on, run), spat) * seen);
    }`;
  const words = new THREE.Group(); face.add(words);
  const band = () => kit.shade(words, BAND, { w: 936, h: 350, y: BY, uniforms: { black: BLACK, ends: [-300, 300], words: 200, cy: 20, tilt: 0, seed: 1, front: 999, gone: -999, flake: 0, age: 0, look: [0, 0] } });
  const [under, fresh] = [band(), band()];
  const lay = (b, i) => { const { l, tilt, y } = slap[i], w = half(l); b.set({ ends: [Math.max(-440, -Math.max(292, w + 60)), Math.min(450, Math.max(330, w + 138))], words: w, cy: y, tilt, seed: 1 + ((i * 7) % 29) }); };
  const wide = (text) => [...text].reduce((a, c) => a + (c.charCodeAt(0) < 256 ? 0.5 : 1.02) * SIZE, 0), fit = (w) => Math.min(1.14, MAX / w);
  const half = (l) => { const w = wide(l.text); return (w * fit(w)) / 2; };

  // the roller goes over the stage from left to right; both ways: where it is, and when it is there
  const sweep = (q) => 1 - (1 - kit.clamp(q)) ** 1.6, X0 = -500, XW = 1010;
  let now = { i: -1, t0: 0, front: -999, flake: 0, before: -1 };
  const state = (t) => {
    let i = -1; while (i + 1 < slap.length && slap[i + 1].l.start - LEAD <= t) i++;
    if (i < 0) return { i, t0: 0, front: -999, flake: 0, before: -1 };
    const l = slap[i].l, next = slap[i + 1]?.l, prev = slap[i - 1]?.l, t0 = l.start - LEAD, over = song.lines[l.i + 1], rest = Math.max(l.end, Math.min(l.end + HOLD, over ? over.start - 0.15 : Infinity));
    return { i, t0, front: X0 + XW * sweep((t - t0) / SWEEP), flake: !next || next.start - l.end > HOLD + 1 ? kit.clamp((t - rest) / 0.6) * 1.05 : 0, before: prev && l.start - prev.end <= HOLD + 1 ? i - 1 : -1 };
  };
  const index = new Map(slap.map((x, i) => [x.l.i, i]));
  let kick = 0, rage = 0;
  kit.lyrics(words, {
    font: "poster", weight: 900, size: SIZE, spacing: 0.02, color: "#7b7572", sungColor: "#ffffff", rough: 0.8, lead: LEAD, hold: HOLD, tail: 0.6,
    place(text, l) {
      const q = slap[index.get(l.i)]; if (!q) return;
      const k = fit(text.w); text.scale.set(k, Math.max(k, Math.min(1, k + 0.17)), 1); text.position.set(0, q.y, 0); text.rotation.z = q.tilt;
    },
  }, (c, s) => {
    const i = index.get(s.line.i), x = c.home.x * s.text.scale.x, seen = (now.front - x) / 24;
    const at = now.t0 + SWEEP * (1 - (1 - kit.clamp((x - X0) / XW)) ** (1 / 1.6)), landed = Math.exp(-Math.max(0, s.m.t - at) * 22), age = s.m.t - c.start, struck = age > 0 ? Math.exp(-age * 9) : 0;
    c.alpha = i === undefined ? 0 : i === now.i ? kit.clamp(seen) * (1 - kit.clamp(now.flake * 1.6 - s.seed * 0.5)) : i === now.before ? kit.clamp(1 - seen) : 0;
    const j = H(s.seed * 91 + s.m.beats) - 0.5, o = H(s.seed * 57 + 1) - 0.5;
    c.scale = 1 + 0.07 * o + 0.5 * landed * (i === now.i ? 1 : 0) + 0.24 * struck; c.x = j * kick * 5; c.y = o * 6 + 7 * struck + (s.seed - 0.5) * kick * 9; c.rot = (s.seed - 0.5) * 0.11 + j * (0.22 * struck + 0.12 * kick);
  });

  const play = cap(face, PLAY.x, PLAY.y, 1);
  // ---- the nail that draws the scratch
  const NAIL = { a: 0.60, x: 40, y: 22 };
  const nail = kit.shade(face, `
    fn paint(p0: vec2f, uv: vec2f) -> vec4f {
      let p = p0 + vec2f(${NAIL.x}.0, ${NAIL.y}.0); let ax = vec2f(cos(${NAIL.a}), sin(${NAIL.a})); let al = dot(p, ax); let ac = dot(p, vec2f(-ax.y, ax.x));
      let wide = 3.1 * smoothstep(-0.5, 15.0, al) + 0.35 * step(38.0, al) * sin(al * 2.6); let shaft = max(abs(ac) - wide, max(-al, al - 62.0)); let head = sdBox(vec2f(al - 63.0, ac), vec2f(1.9, 7.4), 1.2);
      let r = clamp(ac / max(wide, 0.5), -1.0, 1.0); let worn = noise(vec2f(al * 0.35, ac * 0.8));
      var c = vec3f(0.17, 0.165, 0.165) * (0.7 + 0.6 * worn) + vec3f(0.72) * exp(-pow((r - 0.38) * 3.2, 2.0)) * (0.55 + 0.6 * worn) + vec3f(0.18) * exp(-pow((r + 0.8) * 5.0, 2.0)); c = mix(c, vec3f(0.74, 0.73, 0.72) * (0.7 + 0.5 * worn), smoothstep(9.0, 2.0, al));
      let hc = vec3f(0.22) + vec3f(0.6) * smoothstep(-6.0, 7.0, ac) * smoothstep(64.5, 61.5, al);
      let s = p - vec2f(3.0 + al * 0.05, -4.0 - al * 0.10); let sl = dot(s, ax); let fall = 0.42 * smoothstep(3.0, -3.0, max(abs(dot(s, vec2f(-ax.y, ax.x))) - 2.4, max(-sl, sl - 34.0)));
      // glass dust where the point is
      let g = p * 0.42; let id = floor(g); let off = hash22(id + 3.0); let bit = step(hash21(id), 0.75 * exp(-dot(p, p) / 90.0)) * inside(length((fract(g) - 0.25 - 0.5 * off) * vec2f(1.0, 0.7 + off.x)) - 0.08 - 0.20 * off.y * off.y);
      var o = vec4f(0.02, 0.01, 0.01, fall); o = over(o, vec4f(vec3f(0.95), bit)); o = over(o, vec4f(hc, inside(head)));
      return over(o, vec4f(c, inside(shaft)));
    }`, { w: 100, h: 66 });

  kit.post({ shadow: 0.45 });
  const turn = (x, y, a) => [x * Math.cos(a) - (y - FOOT) * Math.sin(a), FOOT + x * Math.sin(a) + (y - FOOT) * Math.cos(a)];
  const look = [0, 0], step = (t0, long = 0.12) => (t) => kit.clamp((t - t0) / long);
  let hover = 0, seek = 0, stood = 9, laid = -9, laidUnder = -9;
  return {
    frame(m) {
      const t = m.t, w = wild.find((x) => t >= x.start - 0.05 && t < x.end + 1);
      rage = w ? w.rage * kit.clamp((w.end + 1 - t) / 1) : 0;
      kick = Math.max(m.hit, song.hasSound ? 0 : m.beat * 0.9) * (0.35 + 0.65 * rage) * m.play;
      sheet.show(made(t)); now = state(t);

      // it stands a little more askew after every bad blow; each slap makes it ring
      const lean = LEAN.reduce((a, [t0, by]) => a - by * kit.ease.back((t - t0) / 0.28), 0), s = t - now.t0 - 0.08, slapped = now.i >= 0 && s > 0 ? Math.exp(-s * 8) * Math.sin(s * 44) : 0;
      const shake = (slapped * (0.010 + 0.008 * rage) + rage * 0.005 * m.bass * Math.sin(m.now * 43) + kick * 0.008 * Math.sin(m.now * 61)) * m.play;
      sway.rotation.z = sway2.rotation.z = lean + shake; words.position.x = lean * (22 - FOOT);
      if (Math.abs(lean - stood) > 0.0004) { stood = lean; const [x, y] = turn(PLAY.x, PLAY.y, lean); kit.controls({ play: { x, y, r: PLAY.r }, seek: { from: turn(-LINE.x, LINE.y, lean), to: turn(LINE.x, LINE.y, lean), reach: 14 } }); }

      look[0] = kit.follow(look[0], (m.pointer.inside ? m.pointer.x / 1600 : 0) + 0.07 * Math.sin(t * 0.21), 0.3, m.dt); look[1] = kit.follow(look[1], m.pointer.inside ? -m.pointer.y / 1400 : 0, 0.3, m.dt);
      sign.set({ look, shiver: (0.016 * m.bass + 0.05 * Math.abs(slapped)) * m.play, dents: dentAt.reduce((a, t0) => a + step(t0, 0.06)(t), 0), holes: holeAt.filter((t0) => t0 <= t).length, saw: 134 * kit.clamp((t - sawn[0]) / (sawn[1] - sawn[0])), fold: kit.ease.back((t - folded) / 0.2) });
      beyond.visible = !!w; if (w) beyond.set({ lean, reach: -10 + 520 * Math.min(kit.ease.out((t - w.start + 0.05) / 0.5), kit.clamp((w.end + 1 - t) / 0.9) ** 0.7) });
      fly(t);

      fresh.visible = now.i >= 0 && now.flake < 1; under.visible = now.before >= 0 && t < now.t0 + SWEEP + 0.05;
      if (now.i >= 0 && now.i !== laid) lay(fresh, (laid = now.i)); if (now.before >= 0 && now.before !== laidUnder) lay(under, (laidUnder = now.before));
      fresh.set({ look, front: now.front, flake: now.flake, age: Math.max(0, t - now.t0 - 0.2) }); if (under.visible) under.set({ look, gone: now.front, age: t - (slap[now.before].l.start - LEAD) - 0.2 });

      hover = kit.follow(hover, m.hover === "play" ? 1 : 0, 0.07, m.dt); seek = kit.follow(seek, m.hover === "seek" ? 1 : 0, 0.07, m.dt);
      play.set({ on: m.playing ? 1 : 0, over: hover, look }); play.scale.setScalar(1 + 0.07 * hover); small.set({ look });
      nail.position.set(-LINE.x + 2 * LINE.x * m.p + NAIL.x - 1 + 0.7 * Math.sin(m.now * 37) * m.play, LINE.y + NAIL.y + 0.6 * Math.sin(m.now * 53) * m.play + 2 * seek, 0); nail.rotation.z = 0.02 * Math.sin(m.now * 29) * m.play + 0.05 * seek;

      const says = m.pointer.inside ? `${kit.time(t)} / ${kit.time(m.duration)}` : song.artist || " ";
      if (says !== note) { note = says; by.set(says); by.scale.setScalar(Math.min(1, 150 / by.w)); by.position.set(noteX + (by.w * by.scale.x) / 2, 166, 0); }
    },
  };
}
