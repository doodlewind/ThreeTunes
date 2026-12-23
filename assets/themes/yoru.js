export const about = {
  name: "Gold Lacquer Screen",
  note: "A black lacquer screen is painted in gold powder for as long as the song plays. With the last note, a sun of gold leaf has fully risen.",
  palette: ["#0d0706", "#d9a441", "#f6dfa0", "#7c2a1a"],
};

// ---- the folding screen: six panels in a zigzag, in stage px; the picture plane is z = 0
const N = 6, PW = 150, TURN = 0.663, MID = -43, LOW = -172, HIGH = 212, TALL = HIGH - LOW, FAR = 640;
const fold = Array.from({ length: N + 1 }, (_, i) => [MID + (i - N / 2) * PW * Math.cos(TURN), (i % 2 ? -0.5 : 0.5) * PW * Math.sin(TURN)]);
const EYE = [MID + 58, 40];
/** Where a point of the unfolded picture (u in panels, 0…6; y in px) is seen from an eye at (ex, ey). */
const seen = (u, y, ex = EYE[0], ey = EYE[1]) => {
  const i = Math.min(N - 1, Math.max(0, Math.floor(u))), s = u - i, x = fold[i][0] + (fold[i + 1][0] - fold[i][0]) * s, z = fold[i][1] + (fold[i + 1][1] - fold[i][1]) * s, k = FAR / (FAR - z);
  return [ex + (x - ex) * k, ey + (y - ey) * k];
};
const SEAL = { a: 45, y: 52, w: 25, h: 27 };
const SUN = { u: 5.22, v: 0.465, r: 0.44 };
const BAND = { y: -62, h: 50 };

const FOLDS = `
  fn foldAt(i: i32) -> vec2f { return vec2f(${fold[0][0].toFixed(3)} + f32(i) * ${(fold[1][0] - fold[0][0]).toFixed(3)}, select(${fold[0][1].toFixed(3)}, ${fold[1][1].toFixed(3)}, i % 2 == 1)); }
  fn seen(i: i32) -> f32 { let f = foldAt(i); return u.eye.x + (f.x - u.eye.x) * ${FAR}.0 / (${FAR}.0 - f.y); }
`;
const GOLD = `
  fn gold(x: f32) -> vec3f {
    var c = mix(vec3f(0.115, 0.050, 0.020), vec3f(0.400, 0.215, 0.060), smoothstep(0.0, 0.28, x));
    c = mix(c, vec3f(0.735, 0.500, 0.170), smoothstep(0.24, 0.55, x));
    c = mix(c, vec3f(0.925, 0.755, 0.400), smoothstep(0.50, 0.80, x));
    return mix(c, vec3f(1.0, 0.955, 0.800), smoothstep(0.78, 1.10, x));
  }
  // the room the lacquer looks into: a tall paper window on the left, a smaller one on the right, a pale ceiling
  fn room(r: vec3f, blur: f32) -> f32 {
    let el = asin(clamp(r.y, -1.0, 1.0)); let az = atan2(r.x, r.z) - u.look.x * 0.42 + 0.45 * (el - u.look.y * 0.3);
    let a = vec2f((az + 1.47) / (0.115 + 0.9 * blur), (el - 0.10) / (0.24 + blur)); let b = vec2f((az + 1.06) / (0.060 + 0.8 * blur), (el - 0.05) / (0.20 + blur));
    let c = vec2f((az - 0.99) / (0.085 + 0.6 * blur), (el - 0.12) / (0.26 + blur)); let d = vec2f((az - 1.52) / (0.05 + 0.5 * blur), (el - 0.05) / (0.24 + blur));
    return exp(-pow(dot(a, a), 1.4)) + (0.75 * exp(-pow(dot(b, b), 1.4)) + 0.62 * exp(-pow(dot(c, c), 1.4)) + 0.55 * exp(-dot(d, d))) * (1.0 - blur) + 0.10 * smoothstep(-0.3, 0.8, el);
  }
`;

export default function ({ THREE, kit }) {
  const { hash, clamp, lerp, rand } = kit, song = kit.song, lines = song.lines, end = Math.max(1, song.duration);
  const clean = (t) => t * t * (3 - 2 * t);
  /** slow chance along a line */
  const drift = (x, s) => { const i = Math.floor(x), f = clean(x - i); return lerp(hash(i * 1.7 + s * 31.3), hash((i + 1) * 1.7 + s * 31.3), f) * 2 - 1; };

  // ================ the picture, laid from left to right ================
  // Marks are put on the sheet a little before the front of the powder comes to them; the screen shows them, grain by
  // grain, where the front has passed. Only the leaves of the sun appear whole, one after the other.
  const left = seen(0, 0)[0], right = seen(N, 0)[0], when = (u) => (seen(clamp(u, 0, N), 0)[0] - left) / (right - left), AHEAD = 0.07;
  const marks = [], K = { powder: 0, flakes: 1, line: 2, leaf: 3, blade: 5, mist: 6, moon: 7, house: 9 };
  /** u in panels, v 0…1 up, length and width in px; `f` 0…1 is the kind's own; `late`: over what else is there */
  const lay = (u, v, angle, len, wide, tone, kind, f = 0.5, late = 0, seed = rand()) => {
    const reach = kind === K.leaf ? 0 : Math.abs(Math.cos(angle)) * len / 2 / PW;
    if (u + reach > 0 && u - reach < N + (kind === K.leaf ? 0.2 : 0)) marks.push([Math.min(kind === K.leaf ? 0.972 : 0.985, when(u - reach) + late - (kind === K.leaf ? 0 : AHEAD)), u / N, v, angle, len / TALL, wide / TALL, clamp(tone), seed, (kind + 0.05 + 0.9 * clamp(f)) / 10]);
  };
  /** a curve v(u) in short pieces */
  const run = (from, to, step, v, wide, tone, late = 0) => {
    for (let u = from; u < to - 1e-6; u += step) {
      const b = Math.min(to, u + step), y0 = v(u), y1 = v(b), dx = (b - u) * PW, dy = (y1 - y0) * TALL, w = wide((u + b) / 2);
      if (w > 0.2) lay((u + b) / 2, (y0 + y1) / 2, Math.atan2(dy, dx), Math.hypot(dx, dy) * 1.05 + 0.5, Math.max(0.75, w), tone(u), K.line, 0.5, late, 0.5);
    }
  };
  const soft = (x, a, b) => clean(clamp((x - a) / (b - a)));

  // far: powder in the air
  for (let i = 0; i < 520; i++) {
    const u = rand(0, N), v = rand(0.46, 1), thick = 0.5 + 0.5 * drift(u * 1.1 + v * 2.2, 3) * drift(v * 4 + u * 0.4, 4);
    if (thick > 0.44) lay(u, v, 0, rand(40, 90), rand(24, 56), rand(0.25, 0.6), K.powder, (thick - 0.36) * rand(0.1, 0.4));
  }
  // clouds in long bands, as on old screens: a clear edge, thinner within
  for (const [a, b, v, h, k] of [
    [0.72, 2.02, 0.935, 30, 0.62], [1.12, 2.55, 0.872, 32, 0.7], [0.94, 1.66, 0.812, 20, 0.52], [2.78, 4.18, 0.940, 34, 0.7], [3.08, 4.34, 0.868, 30, 0.62], [3.4, 4.12, 0.808, 18, 0.5],
    [1.35, 2.22, 0.752, 18, 0.55], [1.66, 2.04, 0.712, 12, 0.45], [0.62, 1.3, 0.688, 12, 0.42], [3.52, 4.2, 0.772, 11, 0.42]]) lay((a + b) / 2, v, 0, (b - a) * PW, h, k, K.mist, 0.5, 0.004);
  // the moon, past the full
  lay(2.46, 0.835, -0.42, 92, 92 / 1.25 / 0.8 * 0.8, 0.9, K.moon, 0.5, 0.002);
  lay(2.33, 0.772, 0, 150, 17, 0.6, K.mist, 0.5, 0.012);

  // a low city far away; windows of cut foil
  for (const [far, y0, tall] of [[1, 0.585, 60], [0, 0.565, 42]]) for (let u = far ? 1.12 : 1.0; u < 4.05; ) {
    const mid = clamp(1 - Math.abs(u - (far ? 2.9 : 2.5)) / 1.75), w = rand(9, 22), h = 10 + tall * mid * rand(0.15, 1) ** 1.5;
    lay(u + w / PW / 2, y0 + h / TALL / 2, 0, w, h / 1.25 * 1.25, far ? rand(0.26, 0.4) : rand(0.42, 0.62), K.house, far ? 0.25 : 0.75, far ? 0.006 : 0.010);
    if (far && rand() < 0.3) lay(u + w / PW / 2, y0 + (h + 6) / TALL, Math.PI / 2, rand(8, 18), 0.8, 0.45, K.line, 0.5, 0.008, 0.5);
    u += (w + rand(-3, far ? 5 : 16)) / PW;
  }
  for (let i = 0; i < 110; i++) { const u = rand(0.75, 4.2); lay(u, 0.562 + rand(-0.012, 0.008), 0, rand(40, 90), rand(10, 20), 0.5, K.powder, rand(0.15, 0.55), 0.014); }

  // the road at night: trails of light, thick and near, that draw together where the land ends
  for (let i = 0; i < 22; i++) {
    const q = i / 21, s = 20 + i, y0 = lerp(-0.06, 0.40, q ** 0.7), from = i % 3 ? rand(0, 0.5) : 0, to = rand(3.6, 4.1);
    const path = (u) => { const x = clamp(u / 4.15), e = 1 - (1 - x) ** 2.1; return lerp(y0, 0.447, e) + 0.06 * Math.sin(x * 4.6 + 0.4) * (1 - x) * (1.15 - q) + 0.003 * drift(u * 2, s); };
    run(from, to, 0.1, path, (u) => (1.0 + 3.4 * (1 - q) * hash(s) ** 1.5) * (1 - u / 4.4) * (0.75 + 0.35 * drift(u * 1.3, s + 50)) * soft(u, from - 0.2, from + 0.25), () => 0.36 + 0.5 * hash(s + 4), 0.004);
  }

  // two who run: two ribbons of light. They cross, part, cross again, and do not stop where the land stops
  const rise = (u) => 0.30 * soft(u, 3.75, 5.75) ** 1.15, beat = 0.31;
  const core = (o) => (u) => 0.497 + (o ? -1 : 1) * (0.030 + 0.014 * soft(u, 3.6, 5)) * Math.sin(2.2 * u + 0.35) + rise(u) + 0.006 * Math.abs(Math.sin((u / beat + o * 0.5) * Math.PI)) * (1 - soft(u, 3.9, 4.3));
  for (const o of [0, 1]) {
    const c = core(o), over = 0.05, wide = (u) => (6.5 + 5.5 * drift(u * 0.8, o + 61)) * (1 + 0.8 * soft(u, 4, 6)), turn = (u) => 1.5 * u + o * 2.1 + 0.8 * drift(u * 0.7, o + 71);
    const dark = (u) => soft(u, 4.0, 4.2) * 0.9;
    for (let i = 0; i < 13; i++) {
      const f = i / 12 * 2 - 1, s = 100 + i + o * 40, off = (u) => (f * Math.cos(turn(u)) + (f * f - 0.4) * 0.8 * Math.sin(turn(u))) * wide(u) / TALL;
      for (let a = i % 3 ? rand(-0.3, 0.5) : 0; a < N; ) {
        const b = Math.min(N + 0.03, a + rand(2, 5)), from = Math.max(0, a);
        run(from, b, 0.075, (u) => c(u) + off(u), (u) => (0.75 + 0.9 * hash(s * 3)) * Math.min(1, (u - a) * 4 + 0.35, (b - u) * 4 + 0.35), (u) => lerp(0.42 + 0.45 * hash(s), 0.12, dark(u)), soft(from, 3.3, 3.9) > 0.5 ? over + AHEAD : 0.018);
        a = b + rand(0.05, 0.3);
      }
    }
    // the raised edge of the ribbon, then thinner far out
    for (const [a, b, late] of [[0, 3.75, 0.022], [3.75, N + 0.03, over + AHEAD + 0.004]]) run(a, b, 0.05, (u) => c(u) + (Math.cos(turn(u)) + 0.48 * Math.sin(turn(u))) * wide(u) / TALL, (u) => 3.3 + 0.9 * drift(u * 3, o + 7), (u) => lerp(o ? 0.98 : 0.84, o ? 0.16 : 0.08, dark(u)), late);
  }

  // near, in thick relief: grass in the wind, up to where the land ends
  const land = 4.08;
  for (let i = 0; i < 520; i++) {
    const u = rand(-0.08, land), far = hash(i * 3.3), edge = 1 - 0.6 * soft(u, 3.3, land), len = lerp(128, 30, far ** 0.55) * rand(0.6, 1.1) * edge, a = 1.2 - rand(0, 0.5) - 0.28 * drift(u * 1.9, 8);
    lay(u + Math.cos(a) * len / 2 / PW, -0.02 + rand(0, 0.025) + Math.sin(a) * len / 2 / TALL, a, len, lerp(5.6, 1.6, far) * rand(0.7, 1.2), lerp(0.88, 0.36, far) * rand(0.75, 1.1), K.blade, 0.5, 0.016 + 0.02 * (1 - far), rand(0, 0.2));
  }
  // pampas grass: a stalk, and a plume the wind has combed over
  for (const [u0, h, k] of [[0.60, 0.60, 1], [0.84, 0.47, 0.8], [1.66, 0.54, 0.9], [1.93, 0.44, 0.7], [2.78, 0.58, 1], [3.02, 0.45, 0.75], [3.52, 0.5, 0.85]]) {
    const at = (q) => [u0 + 0.10 * q + 0.24 * q ** 3.2, h * (1.0 * q - 0.10 * q ** 5)], dir = (q) => { const [a, b] = at(q), [c, d] = at(q + 0.02); return Math.atan2((d - b) * TALL, (c - a) * PW); };
    for (let q = 0; q < 1.1; q += 0.07) { const [x, y] = at(q + 0.035), [a, b] = at(q), [c, d] = at(q + 0.07); lay(x, y, dir(q + 0.035), Math.hypot((c - a) * PW, (d - b) * TALL) * 1.08, (2.8 - 1.6 * q) * k + 0.3, 0.8, K.line, 0.5, 0.034, 0.5); }
    for (let i = 0; i < 74; i++) {
      const q = lerp(0.74, 1.17, i / 74), [x, y] = at(q), len = lerp(30, 13, (q - 0.74) / 0.43) * k * rand(0.7, 1.15), a = dir(q) + (i % 2 ? 1 : -1) * rand(0.10, 0.42) - 0.12;
      lay(x + Math.cos(a) * len / 2 / PW, y + Math.sin(a) * len / 2 / TALL, a, len, rand(1.3, 2.7) * k, rand(0.5, 1), K.blade, 0.5, 0.036, i % 2 ? rand(0, 0.2) : rand(0.1, 0.45));
    }
  }

  // the sun, laid leaf by leaf; its edge is cut clean on the screen
  for (let i = 0; i < 300; i++) { const a = rand(0, Math.PI * 2), r = SUN.r * TALL - 6 + 74 * rand() ** 1.7; lay(SUN.u + Math.cos(a) * r / PW, SUN.v + Math.sin(a) * r / TALL, 0, rand(20, 54), rand(16, 40), rand(0.4, 0.8), i % 7 ? K.powder : K.flakes, i % 7 ? rand(0.12, 0.55) : 0.14, 0.10 + AHEAD); }
  const leaf = 34;
  for (let x = -6; x <= 6; x++) for (let y = -6; y <= 6; y++) {
    const px = (x + (y % 2) * 0.10 + 0.3) * leaf, py = y * leaf;
    if (Math.hypot(Math.max(0, Math.abs(px) - leaf * 0.56), Math.max(0, Math.abs(py) - leaf * 0.56)) < SUN.r * TALL) lay(SUN.u + px / PW, SUN.v + py / TALL, rand(-0.03, 0.03), leaf * 1.13, leaf * 1.13 / 1.25, rand(0.66, 0.98), K.leaf, 0.5, rand(-0.022, 0.004));
  }
  for (let i = 0; i < 80; i++) lay(rand(5.4, 6), rand(0, 1), 0, rand(20, 60), rand(20, 50), rand(0.4, 0.8), K.powder, rand(0.1, 0.35));

  /** where on the unfolded picture the front is */
  const uAt = (p) => { let a = 0, b = N; for (let i = 0; i < 18; i++) { const c = (a + b) / 2; if (when(c) < p) a = c; else b = c; } return a; };
  marks.sort((a, b) => a[0] - b[0]);
  const count = Math.min(8000, marks.length), keys = marks.map((x) => x[0]);
  const MARK = `
    fn grains(c: vec2f, cell: f32, sd: f32, dens: f32) -> vec3f {
      let g = c / cell; let id = floor(g); let h = hash22(id + sd); let on = step(hash21(id * 1.31 + sd * 1.7 + 4.1), dens);
      let d = length((fract(g) - 0.5 - (h - 0.5) * 0.45) * vec2f(1.0, 0.75 + 0.5 * h.x)); let r = 0.16 + 0.30 * h.y;
      return vec3f(on * (1.0 - smoothstep(r - 0.14, r + 0.20, d)), h.x, h.y);
    }
    fn mark(q: vec2f, tone: f32, seed: f32, load: f32) -> vec4f {
      let sx = 1.0 / max(length(vec2f(dpdx(q.x), dpdy(q.x))), 0.0001); let sy = 1.0 / max(length(vec2f(dpdx(q.y), dpdy(q.y))), 0.0001);
      let k = i32(floor(load * 10.0)); let f = clamp((fract(load * 10.0) - 0.05) / 0.9, 0.0, 1.0);
      let c = q * vec2f(sx, sy); let v = (q.y - 0.5) * 2.5; let sd = floor(seed * 977.0);
      if (k <= 1) {                                                         // a pinch of powder; coarse flakes
        let fall = 1.0 - smoothstep(0.1, 1.0, length((q - 0.5) * 2.0));
        let g = grains(c, select(2.3, 5.4, k == 1), sd, f * fall);
        return vec4f(tone + (g.y - 0.5) * 0.5, 0.35 + 0.35 * g.z, select(0.2, 0.3, k == 1), g.x);
      }
      if (k == 2) {                                                         // a line
        let edge = 1.0 - smoothstep(0.55, 1.05, abs(v) + 0.35 * smoothstep(3.0, 9.0, sy) * (hash21(floor(c * 0.8) + sd) - 0.5));
        return vec4f(tone + 0.14 * (hash21(floor(c * 0.7)) - 0.5), 0.45 + 0.5 * sqrt(max(0.0, 1.0 - v * v)), 0.5, edge);
      }
      if (k == 3) {                                                         // a leaf
        let rag = 1.6 * (noise(c * 0.16 + sd) - 0.5) + 0.8 * (noise(c * 0.6 + sd) - 0.5);
        let d = min(min(q.x, 1.0 - q.x) * sx, min(q.y, 1.0 - q.y) * sy) - 2.0 + rag * 1.6;
        return vec4f(tone + 0.12 * smoothstep(9.0, 7.0, d), 0.5 + 0.10 * smoothstep(3.0, 0.0, d), 1.0, smoothstep(-0.6, 0.6, d) * (1.0 - smoothstep(0.945, 0.965, noise(c * 0.13 + sd * 1.3))));
      }
      if (k == 5) {                                                         // a blade
        let w = 0.98 * pow(1.0 - q.x, 0.75) * smoothstep(-0.12, 0.25, q.x) + 0.02; let e = abs(v) / w;
        return vec4f(tone + 0.10 * (hash21(floor(c * 0.7)) - 0.5) - 0.22 * smoothstep(0.1, -0.8, v / w), 0.4 + 0.6 * w * sqrt(max(0.0, 1.0 - e * e)) - 0.16 * exp(-pow(v / w * 5.0, 2.0)), 0.6, (1.0 - smoothstep(0.8, 1.1, e)) * smoothstep(1.0, 0.94, q.x));
      }
      if (k == 6) {                                                         // a band of cloud
        let long = sx / max(sy * 0.8, 1.0); let endl = max(0.0, 0.5 - q.x * long); let endr = max(0.0, 0.5 - (1.0 - q.x) * long);
        let bump = 0.10 * (noise(vec2f(c.x * 0.018, sd)) - 0.5) + 0.05 * (noise(c * 0.09 + sd) - 0.5);
        let d = 0.5 - length(vec2f(max(endl, endr), v * 0.5)) + bump * 0.7 - 0.03;          // 0 at the rounded edge, 0.5 in the middle
        let swell = 0.45 + 0.75 * noise(vec2f(c.x * 0.010, sd + 4.0)); let up = smoothstep(-0.9, 0.8, v);
        let dens = smoothstep(0.0, 0.03, d) * swell * (0.85 * (1.0 - smoothstep(0.0, 0.34, d)) * (0.25 + 0.75 * up) + 0.78 * up * up);
        let g = grains(c, 2.1, sd, dens * 1.05); let thick = smoothstep(0.50, 0.90, dens + 0.35 * (hash21(floor(c * 0.8) + sd) - 0.5));
        return vec4f(tone + (g.y - 0.5) * 0.35 + 0.12 * thick, 0.4 + 0.3 * g.z + 0.2 * thick, 0.2, max(g.x, thick));
      }
      if (k == 9) {                                                         // a house: powder from the roof down, lit windows
        let e = vec2f(min(q.x, 1.0 - q.x) * sx, (0.5 - abs(v) * 0.5) * sy * 0.8); if (e.y < 0.0) { return vec4f(0.0); }
        let top = (1.0 - v) * 0.5 * sy * 0.8; let depth = exp(-top / (18.0 + 26.0 * f));
        let g = grains(c, 2.0, sd, depth * 0.75 + 0.04); let rim = max(1.0 - smoothstep(1.2, 2.2, top), (1.0 - smoothstep(1.0, 1.9, q.x * sx)) * 0.9);
        let cell = (c - vec2f(4.0, 0.0)) / vec2f(5.2 + 1.6 * fract(sd * 0.37), 6.6); let h = hash21(floor(cell) + sd); let pane = abs(fract(cell) - 0.5);
        let lit = step(0.70 - 0.25 * f, h) * (1.0 - smoothstep(0.24, 0.36, max(pane.x, pane.y))) * step(3.0, e.x) * step(5.0, top);
        let au = max(max(g.x * 0.9, rim), lit);
        return vec4f(max(tone * 0.75 + 0.2 * (g.y - 0.5), max(rim * tone * 1.15, lit * (tone + 0.38))), 0.4 + 0.3 * max(rim, lit), 0.25 * au, 1.0);
      }
      let z = (q - 0.5) * 2.0; let r = length(z);                           // the moon: the lit part polished, the rest a breath of powder
      let lit = (1.0 - smoothstep(0.965, 0.985, r)) * smoothstep(0.0, 0.012, length(z + vec2f(0.46, 0.0)) - 0.92);
      let g = grains(c, 2.2, 5.0, (0.10 + 0.5 * smoothstep(0.75, 0.96, r)) * (1.0 - smoothstep(0.965, 0.985, r))).x;
      return vec4f(mix(0.45, tone - 0.14 * smoothstep(0.35, 0.75, fbm(q * 5.0 + 3.0, 4)) - 0.08 * noise(q * 40.0), lit), 0.4 + 0.4 * lit * sqrt(max(0.0, 1.0 - r * r)), mix(0.2, 0.9, lit), max(lit, g));
    }`;
  const packed = new Float32Array(count * 8); marks.slice(0, count).forEach((x, i) => packed.set(x.slice(1), i * 8));
  const art = kit.marks(count, packed, { w: 2250, h: 960, mark: MARK }), plan = kit.marks(count, packed, { w: 2250, h: 960, mark: MARK });
  plan.show(count);
  /** how many marks lie to the left of the front */
  const upTo = (k) => { let a = 0, b = count; while (a < b) { const c = (a + b) >> 1; if (keys[c] <= k) a = c + 1; else b = c; } return a; };

  // ---- beaten gold, baked once: slope x, slope y, tone, creases
  const foil = kit.marks(1, () => [0.5, 0.5, 0, 2, 0.8, 0.5, 0.5, 0.5], { w: 2048, h: 1024, mark: `
    // a crease lies where a slow noise crosses its middle; how sharply depends on how steep the noise is there
    fn crease(p: vec2f, w: f32) -> f32 { let n = noise(p) - 0.5; let g = vec2f(noise(p + vec2f(0.03, 0.0)) - 0.5 - n, noise(p + vec2f(0.0, 0.03)) - 0.5 - n) / 0.03; return exp(-pow(n / max(length(g), 0.25) / w, 2.0)); }
    fn sheet(q: vec2f) -> f32 {
      let p = q * vec2f(4.0, 2.0); let w = p + 0.05 * vec2f(fbm(p * 5.0, 3), fbm(p * 5.0 + 9.0, 3));
      var h = 0.30 * fbm(w * 2.6, 2) + 0.045 * fbm(w * 14.0 + 3.0, 3) + 0.010 * noise(w * 60.0);
      h += 0.0105 * crease(w * vec2f(3.1, 2.2) + 1.0, 0.016) * smoothstep(0.42, 0.62, noise(w * 2.6 + 5.0));
      h -= 0.0085 * crease(rot(w, 0.5) * vec2f(4.0, 6.5) + 31.0, 0.022) * smoothstep(0.45, 0.65, noise(w * 3.1 + 15.0));
      h += 0.0060 * crease(rot(w, -0.8) * vec2f(9.0, 6.0) + 51.0, 0.030) * smoothstep(0.45, 0.65, noise(w * 5.0 + 25.0));
      h -= 0.0040 * crease(rot(w, 1.2) * vec2f(17.0, 12.0) + 71.0, 0.05) * smoothstep(0.50, 0.68, noise(w * 7.0 + 35.0));
      return h;
    }
    fn mark(q: vec2f, tone: f32, seed: f32, load: f32) -> vec4f {
      let e = 0.0022; let h = sheet(q); let gx = (sheet(q + vec2f(e / 4.0, 0.0)) - h) / e; let gy = (sheet(q + vec2f(0.0, e / 2.0)) - h) / e;
      let p = q * vec2f(4.0, 2.0);
      return vec4f(clamp(0.5 - gx * 0.09, 0.0, 1.0), clamp(0.5 - gy * 0.09, 0.0, 1.0), fbm(p * 7.0 + 40.0, 4), 1.0);
    }` });
  foil.show(1); foil.texture.wrapS = foil.texture.wrapT = THREE.MirroredRepeatWrapping;

  // ================ the screen itself ================
  const back = kit.layer();
  const screen = kit.shade(back, FOLDS + GOLD + `
    fn slitAt(i: i32) -> vec4f { var s = array<vec4f, 4>(vec4f(4.55, 0.72, 0.660, 0.0135), vec4f(5.42, 0.55, 0.612, 0.0100), vec4f(5.75, 0.80, 0.762, 0.0150), vec4f(4.92, 0.42, 0.560, 0.0065)); return s[i]; }
    // powder and lines as they lie at a place of the unfolded picture: tone, height, kind, cover
    fn laid(uv: vec2f) -> vec4f { let t = tex.art(uv); let a = max(t.a, 0.001); return vec4f(t.rgb / a, t.a * smoothstep(0.03, 0.14, t.b / a)); }
    fn paint(p0: vec2f, uv0: vec2f) -> vec4f {
      let p = p0 + vec2f(${MID - 4}.0, 19.0); let px = max(fwidth(p.x), 0.01);
      let eye = vec3f(u.eye, ${FAR}.0); let ray = normalize(vec3f(p - u.eye, -${FAR}.0));
      var i = 0; for (var k = 1; k < ${N}; k++) { if (p.x > seen(k)) { i = k; } }
      let x0 = seen(i); let x1 = seen(i + 1);
      let A = foldAt(i); let e = foldAt(i + 1) - A; let ao = A - eye.xz;
      let den = ray.x * e.y - ray.z * e.x; let dist = (ao.x * e.y - ao.y * e.x) / den;
      let s = clamp((ao.x * ray.z - ao.y * ray.x) / den, 0.0, 1.0); let y = eye.y + ray.y * dist;
      let al = s * ${PW}.0; let T = vec3f(e.x, 0.0, e.y) / ${PW}.0; let nn = vec3f(-T.z, 0.0, T.x);

      // the outline, in stage px
      let k0 = ${FAR}.0 / (${FAR}.0 - A.y); let k1 = ${FAR}.0 / (${FAR}.0 - foldAt(i + 1).y); let sx = clamp((p.x - x0) / (x1 - x0), 0.0, 1.0); let kk = mix(k0, k1, sx);
      let up = p.y - (eye.y + (${HIGH}.0 - eye.y) * kk); let dn = (eye.y + (${LOW}.0 - eye.y) * kk) - p.y;
      let out = max(max(up, dn), max(seen(0) - p.x, p.x - seen(${N})));
      let body = clamp(0.5 - out / px, 0.0, 1.0);

      // distances on the panel
      let bot = y - ${LOW}.0; let tp = ${HIGH}.0 - y; let odd = i % 2;
      let hill = select(al, ${PW}.0 - al, odd == 1); let dale = ${PW}.0 - hill;                 // from the fold in front, from the fold behind
      let outer = select(1e4, min(select(1e4, al, i == 0), select(1e4, ${PW}.0 - al, i == ${N - 1})), i == 0 || i == ${N - 1});
      let rim = min(min(bot, tp), outer); let side = min(al, ${PW}.0 - al); let near = min(rim, side);

      // ---- the lacquer: black, deep, not quite flat
      let at = vec2f(al + f32(i) * 170.0, y);
      let wave = vec2f(noise(at * 0.021) - 0.5, noise(at * 0.021 + 7.0) - 0.5) * 0.030 + vec2f(noise(at * 0.09) - 0.5, noise(at * 0.09 + 3.0) - 0.5) * 0.006;
      let frame = smoothstep(7.5, 6.5, rim) * (rim - 3.2) / 3.6;                                    // the frame is rounded
      let bend = vec2f(0.0, select(-1.0, 1.0, tp < bot)) * frame * 0.55 * step(rim, min(bot, tp) + 0.01);
      let n = normalize(nn + T * wave.x + vec3f(0.0, wave.y + bend.y, 0.0));
      let r = reflect(ray, n); let fres = 0.09 + 0.55 * pow(1.0 - clamp(-dot(ray, n), 0.0, 1.0), 3.0);
      let grit = hash21(floor(at * 2.4)); let mote = hash22(floor(at / 9.0) + 3.0); let dust = step(0.90, mote.x) * (1.0 - smoothstep(0.25, 0.75, length(at - (floor(at / 9.0) + 0.2 + 0.6 * vec2f(mote.y, fract(mote.x * 40.0))) * 9.0)));
      let shine = 0.85 * room(r, 0.0) + 0.35 * room(r, 0.25);
      let depth = fbm(at * vec2f(0.012, 0.02), 3);
      var c = vec3f(0.026, 0.016, 0.014) + vec3f(0.022, 0.008, 0.005) * depth;
      c += vec3f(1.0, 0.90, 0.78) * shine * (fres * 2.7) * (0.94 + 0.12 * grit) + vec3f(0.10, 0.085, 0.07) * dust * (0.3 + shine);
      // the candle one holds near it with the pointer
      let lamp = vec3f(u.lamp.xy, 150.0); let P = eye + ray * dist; let toL = lamp - P; let L = normalize(toL); let H = normalize(L - ray);
      let glint = pow(clamp(dot(n, H), 0.0, 1.0), 260.0) * u.lamp.z;
      c += vec3f(1.0, 0.80, 0.50) * glint * 0.26;

      // the panel it leans towards is seen in it
      let j = i + 1 - 2 * odd; let B = foldAt(j); let g = foldAt(j + 1) - B; let bo = B - P.xz;
      let dd = r.x * g.y - r.z * g.x; let tt = (bo.x * g.y - bo.y * g.x) / dd; let sj = (bo.x * r.z - bo.y * r.x) / dd; let yj = P.y + r.y * tt;
      let hits = step(0.0, tt) * step(0.0, sj) * step(sj, 1.0) * step(${LOW + 8}.0, yj) * step(yj, ${HIGH - 8}.0);
      let mv = vec2f((f32(j) + sj) / ${N}.0, (yj - ${LOW}.0) / ${TALL}.0);
      let clip = smoothstep(0.004, -0.010, mv.x - u.come); let m0 = laid(mv); let m1 = laid(mv + vec2f(0.0016, 0.003)); let m2 = laid(mv - vec2f(0.0016, 0.002));
      let seenGold = clip * (m0.r * m0.a + m1.r * m1.a + m2.r * m2.a) / 3.0;
      c += (vec3f(0.80, 0.50, 0.16) * seenGold * 0.75 - c * 0.35) * hits * smoothstep(${PW}.0 * 0.55, 0.0, dale) * 0.62;

      // ---- the drawing underneath, in red-brown lacquer, waiting for its gold
      let uv = vec2f((f32(i) + s) / ${N}.0, bot / ${TALL}.0); let ex = vec2f(1.0 / 2250.0, 0.0); let ey = vec2f(0.0, 1.0 / 960.0);
      let inner = smoothstep(7.4, 8.4, rim);
      let w = tex.plan(uv); let wk = w.b / max(w.a, 0.001); let wg = vec2f(tex.plan(uv - ex).g - tex.plan(uv + ex).g, tex.plan(uv - ey).g - tex.plan(uv + ey).g);
      let sunAt = (uv - vec2f(${(SUN.u / N).toFixed(5)}, ${SUN.v})) * vec2f(${((N * PW) / TALL).toFixed(4)}, 1.0); var disc = ${SUN.r} - length(sunAt) + 0.0022 * (noise(uv * vec2f(500.0, 210.0)) - 0.5);
      // cloud drawn across it, as slits where the lacquer stays bare
      let su = uv * vec2f(${N}.0, 1.0); var slit = 9.0;
      for (var b = 0; b < 4; b++) { let bar = slitAt(b); let far = (su.x - bar.x) / bar.y; slit = min(slit, abs(su.y - bar.z - 0.004 * sin(su.x * 5.0 + bar.x)) - bar.w * (1.0 - far * far)); }
      disc = min(disc, slit);
      let isLeaf = smoothstep(0.93, 0.97, wk); let trim = mix(1.0, smoothstep(-0.0006, 0.0006, disc), isLeaf);
      let lines = smoothstep(0.35, 0.5, wk);
      let sketch = w.a * trim * mix(0.10, mix(0.62, 0.34, isLeaf), lines) * inner * smoothstep(0.02, 0.12, wk);
      c = mix(c, vec3f(0.135, 0.044, 0.026) + shine * 0.10, sketch * 0.80) + vec3f(0.20, 0.115, 0.075) * clamp(dot(wg, vec2f(-0.5, 0.8)), -0.4, 1.0) * lines * trim * inner * 0.75;

      // ---- the gold
      let front = p.x - u.front; let grain = hash22(floor(uv * vec2f(2250.0, 960.0) / 1.9));
      let q = tex.art(uv); let qa = max(q.a, 0.001); let tone = q.r / qa; let kind = q.b / qa;
      let leafy = smoothstep(0.93, 0.97, kind); let loose = 1.0 - smoothstep(0.35, 0.55, kind); let come = smoothstep(0.7, -0.7, front + mix(5.0, 46.0, loose) * pow(grain.y, 3.0));
      let on = smoothstep(0.08, 0.55, q.a) * smoothstep(0.03, 0.14, kind) * mix(come, smoothstep(-0.0006, 0.0006, disc), leafy) * inner;
      let slope = vec2f(tex.art(uv - ex).g - tex.art(uv + ex).g, tex.art(uv - ey).g - tex.art(uv + ey).g);
      let f = tex.foil(uv * vec2f(1.172, 1.0) - vec2f(0.25, 0.0)); 
      var tilt = slope * 1.15 * mix(1.0, 0.35, leafy) + (f.xy - 0.5) * 1.5 * leafy + (grain - 0.5) * mix(0.18, 0.95, loose) * (1.0 - leafy);
      let gn = normalize(nn + T * tilt.x + vec3f(0.0, tilt.y, 0.0)); let gr = reflect(ray, gn);
      let candle = u.lamp.z * exp(-dot(toL.xy, toL.xy) / 9000.0);
      var lit = 0.20 + 0.46 * tone + 0.40 * room(gr, 0.42) * (0.55 + 0.6 * tone) + 0.55 * (dot(gn, normalize(vec3f(-0.45, 0.62, 0.64))) - dot(nn, normalize(vec3f(-0.45, 0.62, 0.64)))) + candle * (0.16 + 0.3 * grain.x * loose);
      lit += leafy * (0.10 * (f.z - 0.5)) - (1.0 - leafy) * 0.05;
      // highs make the powder glitter
      let tw = fract(grain.x * 7.0 + u.now * (0.35 + grain.y * 0.8)); lit += loose * smoothstep(0.86, 1.0, grain.y) * smoothstep(0.80, 1.0, tw) * (0.12 + 1.5 * u.high) * 0.9;
      // on each beat light runs along the lines
      let isLine = smoothstep(0.42, 0.48, kind) * (1.0 - smoothstep(0.52, 0.58, kind));
      let spot = uv.x * 4.0 - u.bar * 4.0 + (noise(vec2f(uv.x * 9.0, uv.y * 60.0)) - 0.5) * 0.30; let comet = fract(-spot); // 0 at its head, 1 far behind
      let pulse = isLine * exp(-comet * 7.0) * smoothstep(0.0, 0.02, comet) * u.beam;
      lit += pulse * 0.80;
      lit += exp(-max(-front, 0.0) / 26.0) * (0.08 + 0.40 * isLine) * (0.55 + 0.45 * u.play);
      var au = gold(lit);
      au = mix(au, au * vec3f(1.05, 0.90, 0.74), 0.35 * smoothstep(0.6, 0.2, tone));
      // relief throws a small shadow on the lacquer
      let under = come * (1.0 - leafy * step(disc, 0.0)) * smoothstep(0.1, 0.6, tex.art(uv + vec2f(-1.6, 2.2) * vec2f(1.0 / 2250.0, 1.0 / 960.0)).a) * (1.0 - on) * inner; c *= 1.0 - 0.5 * under;
      let wearG = noise(at * 0.35) * 0.6 + noise(at * 1.3) * 0.4;
      c = mix(c, au, on * smoothstep(0.0, 0.5, side - 0.6 - 2.6 * wearG * wearG));

      // where the powder falls just now
      let col = floor(p.x / 1.25); let cell = vec2f(p.x / 1.25, (p.y + u.now * (60.0 + 60.0 * hash1(col)) + 90.0 * hash1(col + 7.0)) / 3.4); let fh = hash22(floor(cell));
      let speck = 1.0 - smoothstep(0.10, 0.46, length((fract(cell) - 0.5 - (vec2f(fract(fh.x * 91.0), fh.y) - 0.5) * vec2f(0.3, 0.5)) * vec2f(1.0, 1.3)));
      let falling = speck * step(1.0 - 0.42 * exp(-pow((front + 5.0) / select(10.0, 14.0, front < -5.0), 2.0)) * (0.30 + 0.70 * smoothstep(${HIGH}.0, ${LOW}.0, y)), fh.x) * inner * (0.35 + 0.65 * u.play);
      c = mix(c, gold(0.55 + 0.6 * fh.y), falling);

      // ---- thin gold round the edge; along the lower rim it is laid by the song
      let lower = step(bot, min(tp, outer)); let line = 1.0 - smoothstep(0.55, 1.15, abs(rim - 8.2)); let worn = smoothstep(0.24, 0.34, noise(at * vec2f(0.10, 0.10) + 11.0) + 0.3 * noise(at * 0.7));
      c = mix(c, gold(0.40 + 0.30 * room(reflect(ray, nn), 0.35) + 0.2 * (grit - 0.5)), line * (1.0 - lower) * worn);
      let track = abs(bot - 7.0); let past = smoothstep(0.6, -0.6, front) * lower; let thick = 1.35 + 0.9 * u.seek;
      c = mix(c, vec3f(0.33, 0.115, 0.065) * (0.8 + 0.4 * grit), (1.0 - smoothstep(0.4, 1.1, track)) * lower * 0.85);
      c = mix(c, vec3f(0.0), (1.0 - smoothstep(thick, thick + 2.0, abs(bot - 6.2))) * past * 0.7);
      let bulge = (bot - 7.0) / thick; c = mix(c, gold(0.66 + 0.34 * bulge + 0.16 * (grit - 0.5) + 0.35 * exp(-abs(front) * 0.05) + 0.25 * u.beam * exp(-comet * 9.0)), (1.0 - smoothstep(thick - 0.4, thick + 0.4, track)) * past);
      let head = length(vec2f(front, (bot - 7.0) * 1.0)); c = mix(c, gold(0.98 - 0.5 * smoothstep(-1.0, 3.6, dot(vec2f(front, bot - 7.0), vec2f(0.6, -0.8)) * 1.3)), 1.0 - smoothstep(2.5 + 1.5 * u.seek, 3.2 + 1.5 * u.seek, head));

      // ---- worn through to the red coats at edges and corners
      let corner = exp(-(side + min(bot, tp)) * 0.055); let scuff = fbm(at * vec2f(0.12, 0.10), 4); let fine = noise(at * vec2f(1.6, 0.35));
      let reach = 0.7 + 3.4 * smoothstep(0.52, 0.80, scuff) + 9.0 * corner * smoothstep(0.35, 0.7, scuff) + 1.2 * smoothstep(0.6, 0.9, fine);
      let bare = smoothstep(reach + 0.7, reach - 0.7, near) * (0.55 + 0.45 * fine);
      c = mix(c, mix(vec3f(0.40, 0.125, 0.070), vec3f(0.235, 0.070, 0.040), scuff + 0.3 * grit) * (0.75 + 0.7 * shine), bare * 0.92);

      // ---- the seal that is the play button, on the first panel
      if (i == 0) {
        let z = vec2f(al - ${SEAL.a}.0, y - ${SEAL.y}.0); let chip = 2.2 * (noise(z * 0.22 + 3.0) - 0.5) + 1.3 * (noise(z * 0.8) - 0.5);
        let d = sdBox(z, vec2f(${SEAL.w}.0, ${SEAL.h}.0), 3.0) + chip * 0.55; let th = smoothstep(0.0, -2.4, d);
        c *= 1.0 - 0.8 * smoothstep(3.5, -1.5, sdBox(z + vec2f(-1.4, 2.2), vec2f(${SEAL.w}.0, ${SEAL.h}.0), 4.0));
        let lip = (1.0 - th) * select(clamp(sign(z.y), -1.0, 1.0), -clamp(sign(z.x), -1.0, 1.0) * 0.7, abs(z.x) / ${SEAL.w}.0 > abs(z.y) / ${SEAL.h}.0);
        let coat = fbm(z * 0.09 + 3.0, 3); var red = mix(vec3f(0.60, 0.135, 0.070), vec3f(0.40, 0.075, 0.042), smoothstep(0.25, 0.75, coat) * 0.8 + 0.12 * grit) * (0.94 + 0.12 * u.hover);
        // it is glossy too: a soft light from the upper left, broken by the brush
        red += vec3f(1.0, 0.74, 0.56) * (0.26 * exp(-pow((z.y - 0.55 * z.x - 19.0 + 3.0 * noise(z * 0.1)) / 9.0, 2.0)) + 0.10 * shine + 0.45 * glint + 0.16 * max(lip, 0.0)) * (0.9 + 0.2 * noise(vec2f(z.x * 0.06, z.y * 1.3))); red *= 1.0 + 0.55 * min(lip, 0.0);
        red = mix(red, vec3f(0.13, 0.035, 0.022), smoothstep(0.50, 0.72, noise(z * 0.30 + 5.0) + 0.35 * noise(z * 1.1) - 0.10) * smoothstep(-5.0, -0.5, d) * 0.85);   // rubbed at the edge
        let ring = 1.0 - smoothstep(0.25, 0.85, abs(sdBox(z, vec2f(${SEAL.w - 4.5}, ${SEAL.h - 4.5}), 1.5))); red = mix(red, vec3f(0.17, 0.030, 0.020), ring * 0.75); red += vec3f(0.30, 0.10, 0.06) * (1.0 - smoothstep(0.2, 0.8, abs(sdBox(z + vec2f(-0.7, 0.9), vec2f(${SEAL.w - 4.5}, ${SEAL.h - 4.5}), 1.5)))) * 0.5;
        // the sign, in raised gold
        let b = z / vec2f(0.98, 1.0); let bars = min(sdBox(b - vec2f(-5.6, 0.0), vec2f(2.9, 11.0), 0.8), sdBox(b - vec2f(5.6, 0.0), vec2f(2.9, 11.0), 0.8));
        let tri = max(-(b.x + 7.2), dot(vec2f(b.x + 7.2, abs(b.y)) - vec2f(0.0, 11.8), normalize(vec2f(11.8, 18.6)))) ;
        let sd = mix(tri, bars, u.on); let sh = mix(max(-(b.x + 5.7), dot(vec2f(b.x + 5.7, abs(b.y + 1.6)) - vec2f(0.0, 11.8), normalize(vec2f(11.8, 18.6)))), min(sdBox(b - vec2f(-4.4, -1.6), vec2f(2.9, 11.0), 0.8), sdBox(b - vec2f(6.8, -1.6), vec2f(2.9, 11.0), 0.8)), u.on);
        red *= 1.0 - 0.6 * smoothstep(0.8, -0.8, sh);
        red = mix(red, gold(0.80 + 0.10 * (hash21(floor(z * 2.2)) - 0.5) + 0.012 * b.y + 0.20 * smoothstep(-1.8, -0.3, sd) * clamp(b.y * 0.5 - b.x * 0.3, -1.0, 1.0) + 0.12 * u.hover), smoothstep(0.5, -0.5, sd));
        c = mix(c, red, smoothstep(0.5, -0.5, d));
      }

      // ---- the folds: a dark gap, a lit edge in front
      c *= 1.0 - 0.80 * (1.0 - smoothstep(0.5, 1.5, side)) * step(side, outer - 0.01);
      c *= 1.0 - 0.38 * exp(-dale / 15.0) * step(dale, 200.0);
      c += vec3f(0.30, 0.20, 0.13) * (1.0 - smoothstep(0.3, 0.9, abs(hill - 1.8))) * f32(odd) * step(1.0, outer);
      c *= 1.0 - 0.7 * smoothstep(1.6, 0.0, rim);

      // the thickness of the boards, seen at both ends
      let tl = vec2f(foldAt(0).x - ${(9 * Math.sin(TURN)).toFixed(2)}, foldAt(0).y - ${(9 * Math.cos(TURN)).toFixed(2)}); let tr = vec2f(foldAt(${N}).x + ${(9 * Math.sin(TURN)).toFixed(2)}, tl.y); let kb = ${FAR}.0 / (${FAR}.0 - tl.y);
      let bl = u.eye.x + (tl.x - u.eye.x) * kb; let br = u.eye.x + (tr.x - u.eye.x) * kb;
      let ql = clamp((seen(0) - p.x) / max(seen(0) - bl, 0.5), 0.0, 1.0); let qr = clamp((p.x - seen(${N})) / max(br - seen(${N}), 0.5), 0.0, 1.0); let qq = max(ql, qr); let ks = mix(${FAR}.0 / (${FAR}.0 - foldAt(0).y), kb, qq);
      let eo = max(min(p.x - seen(0), seen(${N}) - p.x), max(max(p.y - (eye.y + (${HIGH}.0 - eye.y) * ks), (eye.y + (${LOW}.0 - eye.y) * ks) - p.y), max(bl - p.x, p.x - br))); let edge = clamp(0.5 - eo / px, 0.0, 1.0);
      let ew = noise(vec2f(p.y * 0.12, qq * 2.0 + ql * 9.0)); var ec = mix(vec3f(0.075, 0.040, 0.030), vec3f(0.36, 0.115, 0.065), smoothstep(0.45, 0.8, ew + 0.25 * noise(p * 0.9))) * mix(1.25, 0.7, qq) * mix(1.25, 0.8, step(0.01, qr));
      let sides = edge * (1.0 - body);
      return vec4f(clamp(mix(ec, c, body), vec3f(0.0), vec3f(1.0)), max(body, edge));
    }`, { w: 800, h: 440, x: MID - 4, y: 19, uniforms: { eye: EYE, look: [0, 0], lamp: [0, 0, 0], front: 0, come: 0, beam: 0, hover: 0, seek: 0, on: 0 }, textures: { art: art.texture, plan: plan.texture, foil: foil.texture } });

  // the maker's name, above his seal
  const NAME = { vertical: true, font: "brush", weight: 600, color: "#e9c271", relief: 0.7, rough: 0.5 };
  const title = kit.text(back, song.title || " ", { ...NAME, size: 21, spacing: 0.03 }), artist = kit.text(back, song.artist || " ", { ...NAME, size: 11.5, weight: 400, spacing: 0.02, color: "#c99a4c" });
  for (const [t, max] of [[title, 112], [artist, 100]]) if (t.h > max) t.scale.setScalar(max / t.h);
  const nameAt = (t, a, y, ex, ey) => { const [x, yy] = seen(a / PW, y, ex, ey); t.position.set(x, yy - t.h * t.scale.x / 2, 0); };
  const clock = kit.text(back, "0:00", { font: "didot", size: 15, color: "#f7deA0", outline: 2.2, outlineColor: "#0d0706", alpha: 0 });

  // ================ the chorus: gold leaves the screen on the wind ================
  const parts = song.sections.filter((x) => x.kind === "chorus"), own = Math.abs(end - 259) < 4 && lines.length > 40;
  const gusts = own ? [[75.2, 105.6, 0.62], [191.5, 202.9, 0.72], [208, 244.4, 1]] : parts.map((x, i) => [x.start, x.end, i === parts.length - 1 ? 1 : 0.62]);
  const wind = (t) => gusts.reduce((a, [s, e, k]) => Math.max(a, k * kit.ease.smooth((t - s + 0.2) / 1.6) * (1 - kit.ease.smooth((t - e) / 1.8))), 0);
  const gale = kit.layer();
  const powder = kit.shade(gale, GOLD.slice(0, GOLD.indexOf("// the room")) + `
    fn paint(p0: vec2f, uv: vec2f) -> vec4f {
      let p = p0 + vec2f(140.0, 0.0); let x = p.x + 60.0; let out = smoothstep(-190.0, 350.0, p.x); let gone = 1.0 - smoothstep(395.0, 458.0, p.x + 18.0 * noise(vec2f(p.y * 0.03, u.t)));
      var a = 0.0; var c = gold(0.6);
      let tall = 1.0 - smoothstep(70.0 + 130.0 * out, 130.0 + 150.0 * out, abs(p.y - 30.0 - 40.0 * out)); let most = out * gone * tall * u.force * (1.0 - smoothstep(196.0, 252.0, abs(p.y) + 16.0 * noise(vec2f(p.x * 0.03 - u.t * 5.0, 3.0))));
      if (most < 0.004) { return vec4f(0.0); }
      for (var i = 0; i < 6; i++) {
        let k = f32(i); let v = 210.0 + 70.0 * k; let size = 1.35 + 0.22 * k;
        let way = 26.0 * sin(p.x * 0.011 + k * 1.7 + u.t * 0.7) + 11.0 * sin(p.x * 0.027 - u.t * 1.3 + k);
        let q = vec2f(p.x - u.t * v, p.y - way * out - 0.05 * x * out);
        let cloud = 0.62 * noise(vec2f(q.x * 0.0075, q.y * 0.026) + k * 9.0) + 0.38 * noise(vec2f(q.x * 0.021, q.y * 0.075) + k * 5.0);
        let dens = most * smoothstep(0.60 - 0.20 * u.force, 0.84 - 0.12 * u.force, cloud) * (0.62 - 0.05 * k);
        let row = floor(q.y / size); let g = vec2f(q.x / (size * (1.5 + 0.16 * k)) + 40.0 * hash1(row + k * 17.0), q.y / size); let h = hash22(floor(g) + k * 31.0); let on = step(h.x, dens);
        let d = length(fract(g) - 0.5 - (vec2f(fract(h.y * 7.0), fract(h.y * 13.0)) - 0.5) * vec2f(0.6, 0.5)); let ink = on * (1.0 - smoothstep(0.10 + 0.20 * h.y, 0.34 + 0.14 * h.y, d));
        let tw = 0.5 + 0.5 * sin(u.t * (7.0 + 9.0 * h.y) + h.x * 900.0);
        c = mix(c, gold(0.44 + 0.34 * h.y + 0.34 * tw * (0.4 + u.high)), ink); a = max(a, ink);
      }
      return vec4f(c, a);
    }`, { w: 660, h: 520, x: 140, y: 0, uniforms: { force: 0 } });
  const FLAKES = 210, chip = kit.canvas(80, 80, (g) => {
    // a torn scrap of leaf, crumpled: five corners, ragged between them
    const corner = [[9, 24], [40, 8], [70, 20], [66, 58], [24, 70]];
    g.beginPath(); corner.forEach(([x, y], k) => { const [a, b] = corner[(k + 1) % 5]; for (let i = 0; i < 9; i++) g.lineTo(lerp(x, a, i / 9) + 4.5 * drift(k * 9 + i, 91), lerp(y, b, i / 9) + 4.5 * drift(k * 9 + i, 92)); }); g.closePath(); g.clip();
    const f = g.createLinearGradient(12, 8, 66, 70); f.addColorStop(0, "#f8e0a0"); f.addColorStop(0.3, "#d9a648"); f.addColorStop(0.5, "#f0cd80"); f.addColorStop(0.72, "#a86f20"); f.addColorStop(1, "#dcab50"); g.fillStyle = f; g.fillRect(0, 0, 80, 80);
    for (let i = 0; i < 26; i++) { const x = 80 * hash(i + 11), y = 80 * hash(i + 23), a = 6 * hash(i + 5), l = 6 + 13 * hash(i + 2); g.strokeStyle = i % 2 ? "rgba(255,244,208,0.6)" : "rgba(104,58,12,0.42)"; g.lineWidth = 0.8 + hash(i) * 1.6; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.6 + 4, y + Math.sin(a) * l * 0.6 - 3, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  }, 1.5);
  let force = 0;
  const flakes = kit.particles(gale, FLAKES, { shape: chip }, (p, i, m) => {
    // each flake comes loose somewhere on the gold, again and again; all from the song's time
    const h = (k) => hash(i * 1.913 + k), life = 1.5 + 1.6 * h(1), n = Math.floor(m.t / life + h(2)), q = (m.t / life + h(2)) % 1, r = (k) => hash(i * 7.7 + n * 3.1 + k), on = r(1) < force * 1.05;
    const x0 = lerp(-120, 325, r(2) ** 0.6), y0 = lerp(-20, 205, r(3)), far = (150 + 330 * r(4)) * (0.35 + 0.65 * q) * q * 1.6;
    p.vx = p.vy = p.spin = 0; p.x = x0 + far; p.y = y0 + 34 * q * (r(5) - 0.25) * 2 + 13 * Math.sin(q * 7 + r(6) * 6) * q; p.size = 4 + (12 + 12 * force) * r(7) ** 3;
    p.stretch = 0.25 + 0.75 * Math.abs(Math.cos(q * (9 + 12 * r(8)) + r(9) * 6)); p.rot = r(10) * 6 + q * 7 * (r(11) - 0.5);
    p.color = p.stretch > 0.8 ? "#ffffff" : p.stretch > 0.45 ? "#e8d2ae" : "#b99a70";
    p.alpha = on ? clamp(q * 9) * clamp((1 - q) * 4) * clamp((462 - p.x) / 40) * clamp((250 - Math.abs(p.y)) / 20) : 0;
  });

  // ================ the words: gold leaf laid across everything, black lacquer on it ================
  const front = kit.layer(), FACE = '"Toppan Bunkyu Midashi Mincho", "Hiragino Mincho ProN", "Orgel Mincho", serif', EM = 48, ROOM = 728, CW = 780, AT = -42, CH = 84;
  const slots = [0, 1].map(() => {
    const slot = { line: null, at: [], size: 1 };
    slot.words = kit.canvas(CW, CH, (g) => {
      slot.at = [];
      const l = slot.line; if (!l) return;
      g.textAlign = "center"; g.textBaseline = "alphabetic"; g.fillStyle = "#fff";
      let size = EM, w = [], sum = 0;
      for (let k = 0; k < 3; k++) { g.font = `800 ${size}px ${FACE}`; const gap = size * 0.03; w = l.chars.map((c) => g.measureText(c.c).width + gap); sum = w.reduce((a, b) => a + b, 0); if (sum <= ROOM) break; size *= ROOM / sum; }
      let x = CW / 2 - sum / 2;
      l.chars.forEach((c, i) => { g.fillText(c.c, x + w[i] / 2, CH / 2 + size * 0.36); slot.at.push([x - CW / 2 + AT, x + w[i] - CW / 2 + AT]); x += w[i]; });
    });
    slot.leaf = kit.shade(front, FOLDS + GOLD + `
      fn blend(b: vec4f, t: vec4f) -> vec4f { let a = t.a + b.a * (1.0 - t.a); return vec4f((t.rgb * t.a + b.rgb * b.a * (1.0 - t.a)) / max(a, 0.0001), a); }
      // where a flake of the leaf is missing
      fn flake(p: vec2f) -> vec4f { let i = floor(p); let f = fract(p); var a = 9.0; var b = 9.0; var w = vec2f(0.0); for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let g = vec2f(f32(x), f32(y)); let h = hash22(i + g); let d = length(g + h - f); if (d < a) { b = a; a = d; w = i + g + h; } else if (d < b) { b = d; } } } return vec4f(w, b - a, 0.0); }
      fn paint(p0: vec2f, uv0: vec2f) -> vec4f {
        let px = max(fwidth(p0.x), 0.01); let sd = u.seed;
        // it lies on the folds: nearer in front, farther behind
        var i = 0; for (var k = 1; k < ${N}; k++) { if (p0.x > seen(k)) { i = k; } }
        let x0 = seen(i); let x1 = seen(i + 1); let sx = clamp((p0.x - x0) / (x1 - x0), 0.0, 1.0); let odd = i % 2; let toHill = select(sx, 1.0 - sx, odd == 1);
        let k = mix(mix(1.077, 0.933, sx), mix(0.933, 1.077, sx), f32(odd)); let kk = 1.0 + (k - 1.0) * 0.62;
        let p = vec2f(p0.x, (p0.y + ${BAND.y}.0 - 40.0) / kk + 40.0 - ${BAND.y}.0);
        let past = max(seen(0) - p0.x, p0.x - seen(${N})); let free = smoothstep(-2.0, 8.0, past);

        let jag = vec2f(noise(p * 0.10 + sd) - 0.5, noise(p * 0.10 + sd + 5.0) - 0.5) * 13.0 + vec2f(noise(p * 0.45 + sd) - 0.5, noise(p * 0.45 + sd + 5.0) - 0.5) * 4.0;
        let fl = flake((p + jag) / vec2f(17.0, 13.0) + sd * 3.0); let mid = (fl.xy - sd * 3.0) * vec2f(17.0, 13.0); let luck = hash21(floor(fl.xy * 7.0) + sd);
        let ends = min(mid.x - u.ends.x, u.ends.y - mid.x); let edges = ${BAND.h}.0 - abs(mid.y);
        let lost = max(step(ends, 46.0 * luck * luck), step(edges, 7.0 * step(0.86, luck)));
        let crack = smoothstep(0.015 + 0.04 * px, 0.0, fl.z - 0.04 * smoothstep(50.0, 0.0, ends) * luck);
        let d = max(max(u.ends.x + 5.0 * jag.y * 0.3 - p.x, p.x - u.ends.y - 5.0 * jag.y * 0.3), abs(p.y) - ${BAND.h}.0 - 0.13 * jag.x - 1.2 * (noise(vec2f(p.x * 0.05, sd)) - 0.5) * 4.0);
        var a = clamp(0.5 - d / px, 0.0, 1.0) * (1.0 - lost);
        // laid quickly from the left; blown off to the right
        let tip = mix(u.ends.x - 30.0, u.ends.y + 40.0, u.drawn) + 26.0 * (noise(vec2f(p.y * 0.045, sd)) - 0.5) + 9.0 * (noise(vec2f(p.y * 0.2, sd)) - 0.5) - p.x;
        a *= clamp(0.5 + tip / px, 0.0, 1.0);
        a *= 1.0 - step((mid.x - u.ends.x) / (u.ends.y - u.ends.x) * 0.62 + 0.36 * luck, u.gone * 1.02 - 0.01);

        // beaten gold
        // another part of the baked sheet for every line, turned over at random, never across its border
        let over = vec2f(step(0.5, fract(sd * 0.37)), step(0.5, fract(sd * 0.73))) * 2.0 - 1.0;
        let f = tex.foil(vec2f(0.5) + over * vec2f((p.x + 34.0) / 1000.0 + 0.06 * (fract(sd * 0.29) - 0.5), p.y / 500.0 + 0.7 * (fract(sd * 0.61) - 0.5))); let slope = (f.xy - 0.5) * 2.0 * over;
        let sq = (p.x + 20.0 * fract(sd * 0.7) * 4.0) / 92.0; let one = hash21(vec2f(floor(sq), sd)); let seam = fract(sq) * 92.0; let lap = smoothstep(0.0, 0.8, seam) * smoothstep(5.4, 4.6, seam + 1.4 * (noise(vec2f(p.y * 0.3, floor(sq))) - 0.5));
        let calm = smoothstep(${BAND.h}.0, 24.0, abs(p.y)) * smoothstep(20.0, 120.0, min(p.x - u.ends.x, u.ends.y - p.x));
        let nn = normalize(vec3f(slope * 0.55 + vec2f(select(-0.52, 0.52, odd == 0) * (1.0 - 0.7 * free), 0.0), 1.0)); let rr = reflect(normalize(vec3f(p0 + vec2f(0.0, ${BAND.y}.0) - u.eye, -${FAR}.0)), nn);
        let glare = room(rr, 0.30); let sheen = fbm(vec2f(p.x * 0.010 + p.y * 0.012, p.y * 0.006) + sd * 5.0, 3) - 0.5;
        var lit = 0.60 + 0.26 * glare + 0.34 * sheen + dot(slope, vec2f(-0.40, 0.62)) * mix(1.1, 0.6, calm) + 0.12 * (f.z - 0.5) + 0.09 * (one - 0.5) + 0.07 * lap;
        lit += 0.42 * pow(clamp(dot(normalize(vec3f(slope * 1.3, 1.0)), normalize(vec3f(-0.42, 0.60, 0.68))) , 0.0, 1.0), 14.0) * (1.0 - 0.4 * calm);
        lit += 0.09 * u.beam * exp(-pow((p.x - mix(-560.0, 560.0, u.bar)) / 60.0, 2.0));
        lit -= 0.16 * exp(-abs(seam) * 0.9) * 0.5 + 0.10 * (1.0 - smoothstep(0.0, 0.09, 1.0 - toHill)) * (1.0 - free);
        lit += 0.10 * smoothstep(0.05, 0.0, toHill) * (1.0 - free) + 0.12 * smoothstep(2.2, 0.0, -d) * sign(p.y + 0.001) - 0.10 * smoothstep(0.10, 0.0, fl.z) * smoothstep(90.0, 0.0, ends);
        lit += 0.35 * exp(-max(tip, 0.0) / 5.0) - 0.25 * exp(-pow((tip - 13.0) / 7.0, 2.0)) * step(u.drawn, 0.999);
        var c = gold(clamp(lit, 0.40, 1.08));
        let ph = hash22(floor(p / 5.0) + sd); let hole = length((fract(p / 5.0) - 0.25 - 0.5 * vec2f(ph.y, fract(ph.x * 57.0))) * 5.0 * vec2f(1.0, 0.7 + ph.y));
        c = mix(c, vec3f(0.33, 0.13, 0.06), step(0.90, ph.x) * smoothstep(0.42, 0.56, noise(p * 0.035 + sd)) * (1.0 - smoothstep(0.25, 0.85, hole)) * 0.6);   // pinholes

        // the letters: clear amber lacquer while they wait, black and thick once sung
        let tq = vec2f((p.x - ${AT}.0) / ${CW}.0 + 0.5, p.y / ${CH}.0 + 0.5); let ink = tex.words(tq).a; let box = step(abs(tq.x - 0.5), 0.5) * step(abs(tq.y - 0.5), 0.5);
        let gx = tex.words(tq - vec2f(1.0 / ${CW}.0, 0.0), 1.6).a - tex.words(tq + vec2f(1.0 / ${CW}.0, 0.0), 1.6).a; let gy = tex.words(tq - vec2f(0.0, 1.0 / ${CH}.0), 1.6).a - tex.words(tq + vec2f(0.0, 1.0 / ${CH}.0), 1.6).a;
        let ln = normalize(vec3f(gx * 1.2, gy * 1.2, 1.0)); let sung = smoothstep(3.0, -3.0, p.x - u.sung);
        let drop = tex.words(tq + vec2f(-0.8 / ${CW}.0, 1.3 / ${CH}.0), 0.8).a; c *= 1.0 - 0.30 * drop * box * (1.0 - ink) * sung;
        let amber = c * vec3f(0.56, 0.40, 0.28) + vec3f(0.02, 0.0, 0.0);
        let gloss = pow(clamp(dot(ln, normalize(vec3f(-0.42, 0.66, 0.62))), 0.0, 1.0), 9.0);
        let black = vec3f(0.050, 0.022, 0.016) + vec3f(1.0, 0.86, 0.66) * (gloss * 0.62 + 0.07 * smoothstep(-0.2, 1.0, p.y / 24.0) * (0.5 + f.z) + 0.22 * exp(-abs(p.x - u.sung) / 9.0));
        c = mix(c, mix(amber, black, sung), ink * box);
        // its shadow on the lacquer just below
        let under = (1.0 - smoothstep(0.0, 6.0, d)) * mix(0.22, 0.45, smoothstep(-3.0, 0.0, d)) * (1.0 - free) * step(0.0, tip) * (1.0 - u.gone) * smoothstep(0.0, 40.0, min(p.x - u.ends.x, u.ends.y - p.x));
        return blend(vec4f(0.16, 0.065, 0.02, under), vec4f(clamp(c, vec3f(0.0), vec3f(1.0)), a * (1.0 - 0.7 * crack * smoothstep(60.0, 0.0, ends))));
      }`, { w: 944, h: 150, y: BAND.y, uniforms: { eye: EYE, look: [0, 0], ends: [-440, 380], drawn: 0, gone: 0, seed: 0, sung: -999, beam: 0 }, textures: { foil: foil.texture, words: slot.words } });
    slot.leaf.visible = false;
    return slot;
  });
  const fill = (slot, l) => { if (slot.line === l) return; slot.line = l; slot.words.redraw(); const h = (k) => hash(l.i * 5.7 + k); slot.leaf.set({ ends: [-462 + 14 * h(1), 368 + 26 * h(2)], seed: 1 + ((l.i * 7) % 23) }); };
  const lead = (l) => { const p = lines[l.i - 1]; return p ? clamp(l.start - p.end + 0.07, 0.17, 0.42) : 0.42; }, LAY = 0.27, REST = 1.2;
  const leaves = (l) => { const n = lines[l.i + 1]; return !n || n.start - l.end > 2.2; };
  /** which leaf lies there now, how far it is laid, and how much of it is gone: all from the song's time */
  const words = (t) => {
    let l = null;
    for (const x of lines) { if (x.start - lead(x) > t) break; l = x; }
    if (!l) return { l };
    const before = lines[l.i - 1];
    return { l, drawn: kit.ease.inOut(0.12 + 0.88 * clamp((t - l.start + lead(l)) / LAY)), gone: leaves(l) ? clamp((t - l.end - REST) / 0.8) : 0, before: before && !leaves(before) ? before : null };
  };
  /** the x up to which it has been sung */
  const sungTo = (slot, t) => { let x = -999; slot.line.chars.forEach((c, i) => { const a = slot.at[i]; if (a && t >= c.start) x = lerp(a[0], a[1], clamp((t - c.start) / Math.max(0.03, c.end - c.start))); }); return x; };

  const look = [0, 0]; let hover = 0, seek = 0, lampOn = 0, wasTime = "";
  return {
    frame(m) {
      look[0] = kit.follow(look[0], m.pointer.inside ? m.pointer.x / 440 : 0, 0.28, m.dt); look[1] = kit.follow(look[1], m.pointer.inside ? m.pointer.y / 270 : 0, 0.28, m.dt);
      lampOn = kit.follow(lampOn, m.pointer.inside ? 1 : 0, 0.3, m.dt); hover = kit.follow(hover, m.hover === "play" ? 1 : 0, 0.08, m.dt); seek = kit.follow(seek, m.hover === "seek" ? 1 : 0, 0.08, m.dt);
      const eye = [EYE[0] + look[0] * 46, EYE[1] + look[1] * 26], a = seen(0.04, LOW + 7, ...eye), b = seen(N - 0.04, LOW + 7, ...eye), mid = (seen(2.5, LOW + 7, ...eye)[1]), at = lerp(a[0], b[0], m.p), beam = m.play * clamp(0.35 + 0.75 * m.level);
      art.show(upTo(1.02 * m.p));
      screen.set({ eye, look, lamp: [m.pointer.inside ? m.pointer.x : look[0] * 440, m.pointer.inside ? m.pointer.y : look[1] * 270, lampOn], front: at, come: uAt(m.p) / N, beam, hover, seek, on: m.playing ? 1 : 0 });
      const c = seen(SEAL.a / PW, SEAL.y, ...eye);
      kit.controls({ play: { x: c[0], y: c[1], w: 56, h: 60 }, seek: { from: [a[0], mid], to: [b[0], mid], reach: 21 } });
      nameAt(title, SEAL.a, HIGH - 20, ...eye); nameAt(artist, SEAL.a + 27, HIGH - 26, ...eye);
      const now = kit.time(m.t); clock.alpha = seek; if (seek > 0.02 && now !== wasTime) clock.set((wasTime = now));
      clock.position.set(at + (m.p < 0.9 ? 1 : -1) * (13 + clock.w / 2), seen(uAt(m.p), LOW + 21, ...eye)[1], 0);

      const w = words(m.t);
      slots.forEach((s) => { s.leaf.visible = false; });
      if (w.l) {
        if (w.before && w.drawn < 1) { const s = slots[w.before.i % 2]; fill(s, w.before); s.leaf.renderOrder = 1; s.leaf.visible = true; s.leaf.set({ eye, look, drawn: 1, gone: 0, beam, sung: sungTo(s, m.t) }); }
        else if (lines[w.l.i + 1]) fill(slots[(w.l.i + 1) % 2], lines[w.l.i + 1]); // the next one is ready before it is needed
        const s = slots[w.l.i % 2]; fill(s, w.l); s.leaf.renderOrder = 2; s.leaf.visible = w.gone < 1; s.leaf.set({ eye, look, drawn: w.drawn, gone: w.gone, beam, sung: sungTo(s, m.t) });
      }

      force = wind(m.t) * (0.8 + 0.3 * m.level);
      powder.visible = flakes.mesh.visible = force > 0.01; powder.set({ force: Math.min(1, force) });
      kit.post({ shadow: 0.46 - 0.16 * force }); // powder in the air throws hardly any
    },
  };
}
