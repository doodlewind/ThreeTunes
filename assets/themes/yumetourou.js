export const about = {
  name: "A Piece of Sky",
  note: "A slab broken out of the sky holds one whole day: a comet lights the words, the sky splits in two, and the last note closes it.",
  palette: ["#0552ae", "#62caf0", "#ffc76e", "#ff7a52"],
};

// Stage px, y up. The slab is a convex block of glass; the break runs through it from the upper right to the lower left.
const RIM = [[-412, -66], [-374, 150], [-296, 204], [70, 229], [338, 207], [406, 52], [358, -186], [96, -228], [-322, -198]];
const WIDE = [13, 30, 12, 20, 34, 13, 11, 17, 24];            // how far the break at each side runs in
const BACK = [13, -15];                                          // from the front face to the back one
const HORIZON = -160, CUT = { x: 69, k: 0.595 };                 // the break: x = CUT.x + CUT.k * y
const LEN = Math.hypot(1, CUT.k), NC = [1 / LEN, -CUT.k / LEN], OC = CUT.x / LEN, ALONG = [CUT.k / LEN, 1 / LEN];
const SUN = [-158, 154], HOLD = 1.4, LEAD = 0.34;
const cutX = (y) => CUT.x + CUT.k * y;
const f = (x) => (Number.isInteger(x) ? x + ".0" : String(+x.toFixed(5)));

// ---- the day: sky from the horizon to the top, the clouds' crown, light, shadow and depth with the water's tint, where the light stands
const DAY = [
  [0.00, ["#fff4d0", "#d2f1ea", "#7fd2ee", "#2a9fe0", "#075fb6", "#fffdf4", "#fff2dc", "#a0d5ee", "#4596cc", "#86d2ec"], [0.62, 0.58, 0.40]],
  [0.30, ["#e6faf2", "#a6e6f6", "#5cc6f2", "#1a92e2", "#044ea8", "#ffffff", "#f8fbfc", "#93cdf1", "#3585ca", "#5fbdf0"], [0.46, 0.80, 0.30]],
  [0.50, ["#ffd67c", "#fff0bc", "#a6e2e6", "#2f9fcf", "#08529a", "#fffdec", "#ffebb8", "#86c3de", "#2f7bab", "#b4d6d4"], [0.74, 0.52, 0.34]],
  [0.70, ["#ff7f50", "#ffc970", "#c2dcb8", "#2389a8", "#033f73", "#ffe4b8", "#ffa06c", "#4699b2", "#0f5679", "#dca68e"], [0.84, 0.30, 0.36]],
  [0.87, ["#ff6a48", "#ffb468", "#78b5ae", "#0f6483", "#02284e", "#ffc49c", "#ff7c58", "#26718f", "#073b5a", "#b08072"], [0.90, 0.16, 0.34]],
  [1.00, ["#f58a60", "#7fae9f", "#23757f", "#053a5c", "#010b20", "#f7a27e", "#bd5b43", "#164c68", "#032137", "#4c6f7c"], [0.95, -0.02, 0.12]],
];
const KEYS = ["s0", "s1", "air", "s2", "s3", "crown", "lit", "shd", "deep", "sea"];

const HAIR = `
  // the comet: al px behind its head, ac px beside its line. Nothing but hairs, each as thin as a hair, that part from each other
  fn comet(al: f32, ac: f32, len: f32, wide: f32, strong: f32, sd: f32) -> vec4f {
    let r = length(vec2f(al, ac)); var o = vec4f(0.0);
    let a = al / len;
    if (a > 0.0 && a < 1.0 && abs(ac) < wide + 6.0) {
      let w = 1.3 + wide * pow(a, 0.86); let th = ac / w;
      var sum = 0.0; var hue = 0.0; var lanes = array<f32, 4>(3.0, 9.0, 23.0, 52.0);
      for (var k = 0; k < 4; k++) {
        let n = lanes[k];
        let x = th * n + f32(k) * 0.37; let i = floor(x); let h = hash22(vec2f(i + 71.0, f32(k) * 13.0 + sd)); let g = hash22(vec2f(i + 7.0, f32(k) * 29.0 + sd));
        let gap = w / n; let away = abs(x - i - 0.5 - (h.x - 0.5) * 0.7) * gap;
        let reach = (0.26 + 0.60 * h.y + 0.40 * tex.bands(vec2f(h.x * 0.8, 0.5)).x) * (1.0 - 0.45 * th * th) * strong;
        let fade = pow(clamp(1.0 - a / max(reach, 0.01), 0.0, 1.0), 0.75);
        let run = 0.45 + 0.55 * smoothstep(0.25, 0.65, noise(vec2f(a * (5.0 + 9.0 * g.x) + u.now * (1.4 + g.y), i * 3.7 + f32(k) * 50.0)));
        let on = (1.0 - smoothstep(0.20, 0.72, away)) * min(1.0, gap * 1.5) * step(abs(th), 0.80 + 0.35 * g.y) * fade * run * (0.62 + 0.38 * g.x);
        sum = sum + (1.0 - sum) * on; hue += on * (h.x - 0.5) * 0.5;
      }
      let side = smoothstep(-0.30, 0.34, th + hue);
      sum = max(sum, (1.0 - smoothstep(0.5, 1.5, abs(ac))) * pow(max(1.0 - a / (0.55 * strong), 0.0), 1.5) * 0.9);
      let far = clamp(a * 1.5 + abs(th) * 0.12, 0.0, 1.0);
      let cold = mix(vec3f(0.96, 1.0, 1.0), vec3f(0.42, 0.90, 1.0), smoothstep(0.05, 0.75, far));
      let warm = mix(mix(vec3f(1.0, 0.99, 0.90), vec3f(1.0, 0.86, 0.50), smoothstep(0.03, 0.45, far)), mix(vec3f(1.0, 0.90, 0.62), vec3f(1.0, 0.47, 0.26), u.ember), smoothstep(0.30, 0.95, far));
      o = vec4f(mix(warm, cold, side), sum);
    }
    // the head: a point of light, too bright to look at
    let ray = exp(-min(abs(al), abs(ac)) * 2.6) * exp(-max(abs(al), abs(ac)) * 0.20);
    let halo = max(exp(-r * r / 26.0) * 0.85 + exp(-r / 7.0) * 0.25, ray * 0.95) * smoothstep(14.5, 8.0, r);
    o = over(o, vec4f(mix(vec3f(1.0, 0.86, 0.52), vec3f(1.0), max(smoothstep(6.0, 2.0, r), ray)), clamp(halo, 0.0, 1.0) * min(strong * 1.6, 1.0)));
    return over(o, vec4f(1.0, 1.0, 1.0, 1.0 - smoothstep(2.0, 2.8, r)));
  }`;

const WORLD = `
  fn skyAt(v: f32) -> vec3f {
    let c = mix(mix(u.s0, u.s1, smoothstep(0.0, 0.14, v)), u.air, smoothstep(0.08, 0.27, v));
    return mix(mix(c, u.s2, smoothstep(0.20, 0.47, v)), u.s3, smoothstep(0.36, 1.0, v));
  }
  fn starsAt(p: vec2f) -> f32 {
    var s = 0.0; var cells = array<f32, 3>(9.0, 17.0, 47.0); var sizes = array<f32, 3>(0.42, 0.62, 1.05); var many = array<f32, 3>(0.80, 0.80, 0.92);
    for (var k = 0; k < 3; k++) {
      let cell = cells[k]; let g = p / cell; let i = floor(g); let h = hash22(i + f32(k) * 31.0); let b = hash21(i + 11.0 + f32(k) * 7.0);
      let q = (g - i - 0.15 - 0.7 * h) * cell; let r = sizes[k] * (0.6 + 0.7 * b);
      let there = step(b, u.stars * u.stars * many[k]); let wink = 0.72 + 0.28 * sin(u.now * (1.0 + 3.0 * h.x) + b * 40.0);
      let ray = f32(k == 2) * exp(-min(abs(q.x), abs(q.y)) * 3.2) * exp(-max(abs(q.x), abs(q.y)) * 0.62) * 0.9;
      s = max(s, there * wink * max(1.0 - smoothstep(r * 0.6, r * 1.35, length(q)), ray) * (0.62 + 0.38 * b));
    }
    return s;
  }
  fn cloudAt(uv: vec2f) -> vec4f {
    let t = tex.cloud(uv); if (t.a < 0.02) { return vec4f(0.0); }
    let asp = vec2f(${f(1 / 2.4)}, 1.0); let q = t.rgb / t.a; let xy = q.rg * 2.0 - 1.0; let n = normalize(vec3f(xy, sqrt(max(0.04, 1.0 - dot(xy, xy)))));
    let toward = u.sun.xy / max(length(u.sun.xy), 0.01);
    // what stands between here and the light
    var sh = 0.0;
    for (var i = 1; i <= 9; i++) { let s = f32(i) * 0.021; let w = tex.cloud(uv + toward * asp * s); sh = max(sh, smoothstep(0.0, 0.16, (w.b - q.b * w.a) - s * u.sun.z * 0.80) * (1.0 - f32(i) * 0.05)); }
    // how deep in a fold it lies
    var near = 0.0; for (var i = 0; i < 4; i++) { let turn = f32(i) * 1.5707963; let e = vec2f(cos(turn), sin(turn)); let w = tex.cloud(uv + e * asp * 0.022); near += (w.b - q.b * w.a) * 0.25; }
    let open = 1.0 - smoothstep(-0.02, 0.10, near) * 0.75;
    let l = dot(n, u.sun);
    let sky = clamp(0.46 + 0.42 * n.y + 0.10 * n.z, 0.0, 1.0) * open;
    var c = mix(u.deep, u.shd, smoothstep(0.05, 0.72, sky)); c = mix(c, mix(u.shd, u.crown, 0.30), smoothstep(0.62, 0.98, sky) * 0.8);
    let sunny = smoothstep(-0.06, 0.46, l) * (1.0 - sh);
    let warm = mix(mix(u.lit, u.shd, 0.46), mix(u.lit, u.crown, smoothstep(0.50, 0.95, l)), smoothstep(0.08, 0.70, l));
    c = mix(c, mix(warm, mix(u.shd, u.lit, 0.30), smoothstep(0.0, 0.055, near) * 0.75), sunny);
    // the edge towards the light
    let rim = t.a - tex.cloud(uv + toward * asp * 0.0055).a;
    c = mix(c, mix(u.crown, vec3f(1.0), 0.65), smoothstep(0.25, 0.85, rim) * 0.95);
    return vec4f(c, smoothstep(0.35, 0.65, t.a));
  }
  fn worldAt(p: vec2f, ahead: vec2f) -> vec3f {
    let under = ${f(HORIZON)} - p.y; let wet = step(0.0, under);
    let wave = (noise(vec2f(p.x * 0.035 + u.now * 0.10, under * 0.42 - u.now * 0.35)) - 0.5) * (1.0 + 2.2 * u.level);
    let q = vec2f(p.x + wet * wave * (2.0 + under * 0.22), mix(p.y, ${f(HORIZON)} + under * 2.5 + wave * under * 0.30, wet));
    let v = (q.y - ${f(HORIZON)}) / 385.0; let d = (q.x - u.sun.x * 330.0) / 330.0;
    var c = skyAt(v - 0.075 * exp(-d * d) * smoothstep(0.5, 0.0, v) + 0.03);
    c = mix(c, vec3f(1.0, 1.0, 0.96), starsAt(q + ahead * 0.4) * smoothstep(0.10, 0.40, v));
    let cl = cloudAt(vec2f((q.x + ahead.x + 420.0) / 840.0, (q.y + ahead.y + 168.0) / 350.0)); c = mix(c, cl.rgb, cl.a * step(q.y, 176.0));
    // still water: it holds the sky once more, darker the nearer it comes
    let deep = mix(c * u.sea, u.s3 * 0.80, 0.08 + 0.50 * smoothstep(2.0, 52.0, under));
    let glint = smoothstep(0.80, 0.84, noise(vec2f(p.x * 0.045 + u.now * 0.2, under * 0.95 + u.now * 0.1))) * smoothstep(1.0, 8.0, under) * 0.22;
    return mix(c, mix(deep, u.s1, glint), wet);
  }`;

// ---- a cumulus: balls on balls on balls, far ones first; each keeps where it faces and how far in front it stands
const PUFF = `fn mark(q: vec2f, tone: f32, seed: f32, load: f32) -> vec4f {
  let v = q * 2.0 - 1.0; let r = length(v); let s = seed * 77.0 + tone * 31.0;
  let w = noise(v * 2.6 + s) - 0.5; let w2 = noise(v * 7.0 + s) - 0.5;
  let a = 1.0 - smoothstep(0.90, 0.94, r + w * 0.26 + w2 * 0.12);
  let own = v * 0.98 + vec2f(w2, noise(v * 7.0 + s + 9.0) - 0.5) * 0.45;
  let n = own * 0.50 + (vec2f(tone, load) * 2.0 - 1.0) * 0.66; let l = max(1.0, length(n) * 1.02);
  return vec4f(n.x / l * 0.5 + 0.5, n.y / l * 0.5 + 0.5, seed + (1.0 - r * r) * 0.03, a);
}`;
function cumulus(kit, lobes, axis, w, h, seed) {
  const asp = w / h, out = [];
  let k = seed * 100;
  const rnd = () => kit.hash(++k), put = (x, y, z, r, nx, ny) => out.push([x, y, z, r, nx, ny]);
  const hidden = (x, y, z, but) => lobes.some((l, i) => i !== but && Math.hypot(x - l[0], y - l[1], z - l[2]) < l[3] * 0.84);
  const way = () => { for (;;) { const a = [rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 1.35 - 0.35], n = Math.hypot(...a); if (n < 1 && n > 0.2 && a[1] / n > -0.75) return a.map((v) => v / n); } };
  lobes.forEach(([x, y, z, R], i) => {
    const [ax, aw] = axis(x), big = [kit.clamp((x - ax) / aw, -1, 1) * 0.62, kit.clamp(y * 0.9 - 0.12, -0.2, 0.5)], turn = (nx, ny) => [nx * 0.72 + big[0], ny * 0.72 + big[1]];
    put(x, y, z - R * 0.3, R, ...turn(0, 0.1));
    for (let j = 0; j < 12 + 175 * R; j++) {
      const d = way(), r = R * (0.24 + 0.24 * rnd()), c = [x + d[0] * R * 0.88, y + d[1] * R * 0.88, z + d[2] * R * 0.88];
      if (hidden(...c, i)) continue;
      put(...c, r, ...turn(d[0], d[1]));
      for (let m = 0; m < 4 + 225 * r; m++) {
        const e = way(), g = [c[0] + e[0] * r * 0.92, c[1] + e[1] * r * 0.92, c[2] + e[2] * r * 0.92];
        if (!hidden(...g, i)) put(...g, r * (0.22 + 0.26 * rnd()), ...turn(d[0] * 0.70 + e[0] * 0.42, d[1] * 0.70 + e[1] * 0.42));
      }
    }
  });
  out.sort((a, b) => a[2] + a[3] * 0.4 - b[2] - b[3] * 0.4);
  const list = out.slice(-8000);
  const sheet = kit.marks(list.length, (i) => { const [x, y, z, r, nx, ny] = list[i]; const l = Math.max(1, Math.hypot(nx, ny)); return [x / asp, y, 0, r * 2.1, r * 1.68, nx / l * 0.5 + 0.5, kit.clamp(0.46 + (z + r * 0.5) / 0.7, 0, 0.96), ny / l * 0.5 + 0.5]; }, { w, h, mark: PUFF });
  sheet.show(sheet.n);
  return sheet;
}

export default function ({ THREE, kit }) {
  const { song, clamp, lerp, ease } = kit, D = Math.max(20, song.duration), lines = song.lines;

  // ---- when things happen: the sky breaks, the pieces go far apart, they come back
  const plan = (() => {
    const ch = song.sections.filter((s) => s.kind === "chorus"), a = ch[0], z = ch[ch.length - 1];
    if (Math.abs(D - 132) < 4 && lines.length > 15) return { crack: 53.6, far: 90.1, back: 114.2 };
    if (ch.length > 1) return { crack: a.start, far: z.start, back: Math.min(z.end, D - 5) };
    if (a) return { crack: a.start, far: a.start + (a.end - a.start) * 0.4, back: Math.min(a.end, D - 5) };
    return { crack: D * 0.42, far: D * 0.68, back: D * 0.87 };
  })();
  const CLOSE = Math.min(6.5, D - plan.back - 0.5);
  const gapAt = (t) => {
    if (t < plan.crack) return 0;
    const one = 13 * ease.out((t - plan.crack) / 0.9) + 3 * clamp((t - plan.crack) / (plan.far - plan.crack)), two = 15 * ease.out((t - plan.far) / 1.2) + 5 * clamp((t - plan.far) / (plan.back - plan.far));
    return (one + two * (1 - ease.smooth((t - plan.back) / 6))) * (1 - clamp((t - D + CLOSE + 0.35) / CLOSE) ** 2.6);
  };
  const dayAt = (t) => { const k = [[0, 0], [plan.crack, 0.5], [plan.far, 0.7], [plan.back, 0.87], [D, 1]]; let i = 0; while (i < 3 && k[i + 1][0] < t) i++; return lerp(k[i][1], k[i + 1][1], clamp((t - k[i][0]) / (k[i + 1][0] - k[i][0]))); };
  const look = (p) => {
    let i = 0; while (i < DAY.length - 2 && DAY[i + 1][0] < p) i++;
    const [a, b] = [DAY[i], DAY[i + 1]], k = clamp((p - a[0]) / (b[0] - a[0])), v = a[2].map((x, j) => lerp(x, b[2][j], k)), n = Math.hypot(...v);
    return { ...Object.fromEntries(KEYS.map((n, j) => [n, kit.mix(a[1][j], b[1][j], k)])), sun: v.map((x) => x / n), stars: clamp((p - 0.66) / 0.32), ember: clamp((p - 0.5) / 0.2) };
  };
  const SKYU = look(0);

  const cloud = cumulus(kit, [
    // the tower
    [0.08, 0.09, 0.00, 0.12], [0.26, 0.11, 0.05, 0.145], [0.45, 0.10, 0.07, 0.135], [0.61, 0.07, 0.03, 0.095], [0.72, 0.045, 0.0, 0.06],
    [0.20, 0.30, 0.00, 0.13], [0.38, 0.28, 0.05, 0.14], [0.53, 0.23, 0.00, 0.085], [0.31, 0.47, 0.02, 0.13], [0.44, 0.45, 0.00, 0.09], [0.19, 0.48, -0.03, 0.085],
    [0.36, 0.62, 0.02, 0.10], [0.25, 0.63, -0.02, 0.075], [0.45, 0.59, -0.02, 0.06], [0.33, 0.72, 0.00, 0.062],
    // the bank along the horizon
    [0.86, 0.035, 0, 0.045], [0.97, 0.05, 0, 0.055], [1.09, 0.04, 0, 0.06], [1.04, 0.10, -0.02, 0.035], [1.22, 0.03, 0, 0.04], [1.36, 0.04, 0, 0.05], [1.49, 0.055, 0, 0.065], [1.61, 0.05, 0, 0.06], [1.53, 0.12, 0, 0.04], [1.74, 0.04, 0, 0.05],
    [1.88, 0.06, 0.0, 0.075], [2.02, 0.08, 0.03, 0.10], [2.18, 0.09, 0.05, 0.115], [2.34, 0.07, 0, 0.10], [2.11, 0.20, 0.0, 0.065], [2.23, 0.21, 0.02, 0.075],
  ], (x) => (x < 0.8 ? [0.30, 0.30] : x < 1.3 ? [1.05, 0.22] : x < 1.8 ? [1.53, 0.22] : [2.17, 0.26]), 2400, 1000, 7);

  // ---- the slab: planes around it (x, y, how far out, how wide its break), and a few more that take a corner off
  const planes = [];
  RIM.forEach((a, i) => { const b = RIM[(i + 1) % RIM.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; planes.push([n[0], n[1], n[0] * a[0] + n[1] * a[1], WIDE[i]]); });
  const SIDES = planes.length;
  for (const [i, turn, out, wide] of [[0, 0.12, 2, 58], [2, -0.1, 3, 66], [4, 0.2, 3, 86], [5, -0.2, 2, 52], [6, 0.1, 3, 92], [8, -0.12, 3, 84]]) {
    const p = planes[(i + SIDES - 1) % SIDES], q = planes[i], a = Math.atan2(p[1] + q[1], p[0] + q[0]) + turn, n = [Math.cos(a), Math.sin(a)];
    planes.push([n[0], n[1], n[0] * RIM[i][0] + n[1] * RIM[i][1] + out, wide]);
  }
  const N = planes.length;
  const SLAB = HAIR + WORLD + `
    struct Rim { d: f32, h: f32, h2: f32, w: f32, o: f32, lo: f32, hi: f32, id: f32, n: vec2f, m: vec2f, sn: vec2f }
    fn bent(t: f32, sd: f32) -> f32 { let i = floor(t); return mix(hash21(vec2f(i, sd)), hash21(vec2f(i + 1.0, sd)), t - i) - 0.5; }
    fn seam(p: vec2f) -> f32 { let t = dot(p, vec2f(${f(ALONG[0])}, ${f(ALONG[1])})); return dot(p, vec2f(${f(NC[0])}, ${f(NC[1])})) - ${f(OC)} - bent(t * 0.0125, 3.0) * 15.0 - bent(t * 0.047, 8.0) * 2.4; }
    fn rimOf(p: vec2f) -> Rim {
      var pl = array<vec4f, ${N}>(${planes.map((q) => `vec4f(${q.map(f).join(", ")})`).join(", ")});
      let away = vec2f(${f(BACK[0])}, ${f(BACK[1])}); let jag = (noise(p * 0.06) - 0.5) * 1.0 + (noise(p * 0.5) - 0.5) * 0.35;
      var r: Rim; r.d = -1e5; r.h = 1e5; r.h2 = 1e5; r.lo = 0.0; r.hi = 1.0; r.w = 1.0; r.o = 0.0; r.id = 0.0; r.n = vec2f(0.0); r.m = vec2f(0.0); r.sn = vec2f(0.0, -1.0);
      for (var i = 0; i <= ${N}; i++) {
        var q = vec4f(u.side * ${f(NC[0])}, u.side * ${f(NC[1])}, 0.0, max(u.bevel, 0.01)); var e = -1e4;
        if (i < ${N}) { q = pl[i]; e = dot(p, q.xy) - q.z + jag; } else if (u.side != 0.0) { e = seam(p) * u.side; let t = dot(p, vec2f(${f(ALONG[0])}, ${f(ALONG[1])})); q.w = q.w * (0.45 + 2.6 * abs(bent(t * 0.0085 + u.side * 0.7, 5.0 + u.side))); } else { continue; }
        if (i < ${SIDES} || i == ${N}) {
          r.d = max(r.d, e); let k = dot(q.xy, away);
          if (k > 0.0) { if (e / k > r.lo) { r.lo = e / k; r.sn = q.xy; } } else { r.hi = min(r.hi, e / k); }
        }
        let h = select(-e, jag - e, i < ${N}) / q.w;
        if (h < r.h) { r.h2 = r.h; r.m = r.n / r.w; r.h = h; r.n = q.xy; r.w = q.w; r.o = q.z; r.id = f32(i); } else if (h < r.h2) { r.h2 = h; r.m = q.xy / q.w; }
      }
      return r;
    }
    fn person(q: vec2f) -> f32 { // feet at 0, one tall, looking to the right
      let head = length((q - vec2f(0.025, 0.89)) * vec2f(1.05, 0.95)) - 0.088;
      let trunk = sdSegment(q, vec2f(0.0, 0.50), vec2f(0.005, 0.70)) - 0.105;
      let legs = min(sdSegment(q, vec2f(-0.04, 0.46), vec2f(-0.075, 0.03)), sdSegment(q, vec2f(0.04, 0.46), vec2f(0.07, 0.03))) - 0.048;
      return min(head, min(trunk, legs));
    }
    fn paint(p: vec2f, uv0: vec2f) -> vec4f {
      let fw = max(fwidth(p.x), 0.05);
      let r = rimOf(p);
      let front = clamp(0.5 - r.d / fw, 0.0, 1.0); let side = clamp(0.5 + (r.hi - r.lo) * 19.8 / fw, 0.0, 1.0);
      if (max(front, side) <= 0.0) { return vec4f(0.0); }
      let light = normalize(vec3f(-0.50, 0.66, 0.56));

      // the side of the block: the same sky, seen through all of its depth
      let turned = dot(r.sn, normalize(vec2f(0.62, -0.78))); let s = clamp(r.lo, 0.0, 1.0);
      var c1 = mix(u.s3 * 0.58, mix(u.s3, u.s2, 0.55) * 0.86, smoothstep(0.9, -0.1, turned));
      c1 = c1 * (1.10 - 0.34 * s) + (u.s2 - c1) * 0.55 * smoothstep(0.84, 0.97, s);
      c1 = mix(c1, mix(u.s2, vec3f(1.0), 0.5), (1.0 - smoothstep(0.02, 0.05 + fw * 0.05, s)) * 0.5);
      if (front <= 0.0) { return vec4f(c1, side); }

      // a break in the rim: a clean flat face that turns the view aside
      let bev = 1.0 - smoothstep(1.0 - fw / r.w, 1.0, r.h); let tilt = clamp(15.0 / r.w, 0.12, 1.0);
      let struck = length(p - r.n * r.o - vec2f(-r.n.y, r.n.x) * (hash1(r.id + 3.0) - 0.5) * 240.0);
      let shell = sin(struck * 0.46 + noise(p * 0.05) * 1.2) * 0.085 * exp(-struck / 50.0) * smoothstep(14.0, 30.0, r.w);
      let n = normalize(vec3f(r.n * (tilt + shell), 1.0));
      let ahead = u.look * 7.0;
      let at = p - r.n * bev * (tilt * 74.0 + 38.0 + shell * 70.0);
      var c = worldAt(at, ahead);

      // the comet that hangs in it
      let q = at - u.head.xy; let dir = u.dir.xy; let co = comet(-dot(q, dir), dot(q, vec2f(dir.y, -dir.x)), max(u.dir.z, 1.0), u.dir.w, u.head.z, 3.0 + u.side);
      c = mix(c, co.rgb, co.a * u.head.w);

      // the line of the horizon is the song: what has been is alight
      let along = (p.x + 300.0) / 600.0; let on = step(0.0, along) * step(along, 1.0); let hy = abs(p.y - ${f(HORIZON)});
      c = mix(c, u.s3 * 0.55, on * (1.0 - smoothstep(1.6, 1.6 + fw, hy)) * 0.80); c = mix(c, vec3f(0.86, 0.96, 1.0), on * (1.0 - smoothstep(0.55, 0.55 + fw, hy)) * 0.8);
      c = mix(c, vec3f(1.0, 0.88, 0.50), on * step(along, u.progress) * (1.0 - smoothstep(1.3, 1.3 + fw, hy)));
      let bead = length(vec2f(p.x - (u.progress - 0.5) * 600.0, p.y - ${f(HORIZON)}));
      c = mix(c, vec3f(1.0, 0.80, 0.42), 1.0 - smoothstep(4.4 + u.grab, 5.0 + u.grab + fw, bead)); c = mix(c, vec3f(1.0), 1.0 - smoothstep(3.0 + u.grab, 3.4 + u.grab + fw, bead));

      // two very small people
      for (var i = 0; i < 2; i++) {
        let sx = f32(i) * 2.0 - 1.0; let feet = vec2f(select(-122.0, 66.0, i == 1), -181.0); let m = (p - feet) * vec2f(-sx, 1.0) / 18.0;
        if (abs(m.x) < 1.0 && abs(m.y) < 1.2) {
          c = mix(c, vec3f(0.01, 0.10, 0.20), clamp(0.5 - person(vec2f(m.x + (noise(vec2f(p.y * 0.9 - u.now * 1.5, 1.0)) - 0.5) * 0.16, -m.y * 1.05)) * 18.0 / fw, 0.0, 1.0) * 0.55 * step(m.y, 0.0));
          let d = person(m) * 18.0; c = mix(c, mix(vec3f(0.01, 0.07, 0.15), u.crown, clamp(0.5 + (person(m + vec2f(-sx * 0.055, 0.03)) * 18.0) / fw, 0.0, 1.0) * 0.9), clamp(0.5 - d / fw, 0.0, 1.0));
        }
      }

      // glass: the faces of the breaks and their edges
      let facing = dot(n, light); let glare = pow(clamp(dot(reflect(-light, n), normalize(vec3f(u.look * 0.5 + vec2f(-0.16, 0.20), 1.0))), 0.0, 1.0), 26.0);
      let dim = 1.0 - smoothstep(0.10, 0.72, facing); let breath = mix(u.s2, vec3f(1.0), 0.42);
      var g = c * mix(vec3f(1.0), mix(u.s3, u.s2, 0.35) * 0.95 + 0.05, dim * 0.80); g = mix(g, mix(u.s3, u.s2, 0.42 * u.ember) * 0.88, dim * (0.18 + 0.52 * u.ember)); g = 1.0 - (1.0 - g) * (1.0 - breath * smoothstep(0.58, 0.98, facing) * 0.62); g = mix(g, vec3f(1.0), glare * 0.9);
      c = mix(c, g, bev);
      let ridge = (1.0 - smoothstep(0.35, 0.35 + fw, (r.h2 - r.h) / max(length(r.n / r.w - r.m), 0.001))) * bev * step(r.h, 0.97) * step(r.h2, 1.0); let lip = (1.0 - smoothstep(0.45, 0.45 + fw, abs(r.h - 1.0) * r.w));
      c = mix(c, vec3f(1.0), max(ridge * 0.36, lip * (0.10 + 0.52 * smoothstep(-0.1, 0.8, dot(r.n, light.xy)))));
      c = mix(c, vec3f(1.0), (1.0 - smoothstep(0.7, 0.7 + fw, -r.d)) * (0.14 + 0.66 * smoothstep(-0.4, 0.7, dot(r.n, light.xy))));
      // the hairline where it has broken
      let t = dot(p, vec2f(${f(ALONG[0])}, ${f(ALONG[1])}));
      c = mix(c, vec3f(1.0, 0.98, 0.90), (1.0 - smoothstep(0.35 + u.seam.y, 0.35 + u.seam.y + fw * 1.5, abs(seam(p)))) * u.seam.x * step(u.seam.z, t));
      return over(vec4f(c1, side), vec4f(c, front));
    }`;
  const slab = kit.layer(), textures = { cloud: cloud.texture, bands: kit.bands };
  const pieces = [1, -1].map((s) => kit.shade(slab, SLAB, { w: 860, h: 480, textures, uniforms: { ...SKYU, side: s, bevel: 0, look: [0, 0], head: [0, 0, 1, 1], dir: [-1, 0, 100, 20], grab: 0, seam: [0, 0, -999] } }));

  // ---- thick splinters from the break, each with the bit of sky it was
  const SPLINTER = WORLD + `
    fn paint(p0: vec2f, uv0: vec2f) -> vec4f {
      let fw = max(fwidth(p0.x), 0.05); let R = u.home.z; let away = rot(vec2f(6.0, -7.0) * clamp(R / 20.0, 0.6, 1.2), -u.home.w); let p = p0;
      var d = -1e4; var h = 1e4; var n = vec2f(0.0); var h2 = 1e4; var lo = 0.0; var hi = 1.0; var sn = vec2f(0.0);
      for (var i = 0; i < 5; i++) {
        let g = hash22(vec2f(f32(i) + u.sd * 7.0, u.sd)); let a = (f32(i) + 0.75 * g.x) * TAU / 5.0; let m = vec2f(cos(a), sin(a));
        let e = dot(p, m) - R * (0.42 + 0.42 * g.y) * mix(0.55, 1.45, m.y * m.y); d = max(d, e);
        let k = dot(m, away); if (k > 0.0) { if (e / k > lo) { lo = e / k; sn = m; } } else { hi = min(hi, e / k); }
        let v = -e / (R * (0.05 + 0.30 * g.x * g.y)); if (v < h) { h2 = h; h = v; n = m; } else { h2 = min(h2, v); }
      }
      let front = clamp(0.5 - d / fw, 0.0, 1.0); let side = clamp(0.5 + (hi - lo) * 9.0 / fw, 0.0, 1.0);
      if (max(front, side) <= 0.0) { return vec4f(0.0); }
      let bev = 1.0 - smoothstep(0.94, 1.0, h); let l = dot(rot(n, u.home.w), normalize(vec2f(-0.6, 0.8)));
      var c = worldAt(u.home.xy + p - n * bev * 40.0, vec2f(0.0)); c = mix(c, c * (0.62 + 0.5 * l) + vec3f(0.75, 0.85, 0.9) * pow(max(l, 0.0), 3.0) * 0.6, bev);
      c = mix(c, vec3f(1.0), (1.0 - smoothstep(0.3, 0.3 + fw, abs(h - 1.0) * R * 0.1)) * 0.3 + (1.0 - smoothstep(0.5, 0.5 + fw, -d)) * 0.5);
      return over(vec4f(mix(u.s3 * 0.6, u.s2 * 0.75, abs(sn.x) * 0.6) * (1.05 - 0.3 * lo), side), vec4f(c, front)) * vec4f(1.0, 1.0, 1.0, u.there);
    }`;
  const splinters = [[0.95, 30, 1, 0.8], [0.82, 17, -1, 0.8], [0.70, 11, 1, 0.6], [0.24, 13, -1, 0.7], [0.15, 25, 1, 0.7], [0.03, 28, -1, 0.9]].map(([a, r, way, far], i) => {
    const y = lerp(-205, 208, a), x = cutX(y);
    return { x, y, r, way, far, i, mesh: kit.shade(slab, SPLINTER, { w: r * 4.6, h: r * 4.6, textures, uniforms: { ...SKYU, home: [x, y, r, 0], sd: i + 2, there: 1 } }) };
  });

  // ---- comets that fly over it all: one for every row of words, two when it has split
  const flying = kit.layer();
  const flyer = () => kit.shade(flying, HAIR + `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let al = 385.0 - p.x; let c = comet(al, p.y + u.bend * al * al * 0.0001, u.tail.x, u.tail.y, u.tail.z, u.tail.w);
      let s = abs(u.at.xy + u.at.z * vec2f(-al, 0.0) + vec2f(-u.at.w * p.y, u.at.z * p.y) + u.at.w * vec2f(0.0, -al));
      return vec4f(c.rgb, c.a * smoothstep(468.0, 446.0, s.x) * smoothstep(256.0, 236.0, s.y));
    }`, { w: 800, h: 190, textures: { bands: kit.bands }, uniforms: { at: [0, 0, 1, 0], tail: [500, 40, 1, 1], bend: 0, ember: 0 } });
  let ember = 0;
  const fly = (m, x, y, a, len, wide, strong, sd, bend = 0) => {
    m.visible = strong > 0.02 && len > 4;
    if (!m.visible) return;
    m.rotation.z = a; m.position.set(x - Math.cos(a) * 385, y - Math.sin(a) * 385, 0);
    m.set({ at: [x, y, Math.cos(a), Math.sin(a)], tail: [len, wide, strong, sd], bend, ember });
  };
  const sweeps = [flyer(), flyer(), flyer()], twins = [flyer(), flyer()], falling = [flyer(), flyer(), flyer()];

  // ---- the words stand on the sky; where it is broken they stand on both pieces, a phrase on each
  const words = kit.layer(), EM = 46, ZONE = { l: -198, r: 364, y: -10 }, GAP = 13, set = new Map();
  const STOP = /[、。，．！？!?」』）)】ー〜っゃゅょぁぃぅぇぉッャュョァィゥェォ…\s]/;
  const cost = (a, b) => {
    if (STOP.test(b) || /[「『（(【]/.test(a)) return 40;
    if (/[\s、。，．！？!?」』）)…]/.test(a)) return 0;
    if (/[\p{Script=Latin}\d'’]/u.test(a) && /[\p{Script=Latin}\d'’]/u.test(b)) return 30;
    return /\p{Script=Hiragana}/u.test(a) && /[\p{Script=Han}\p{Script=Katakana}「『]/u.test(b) ? 0.1 : /[はがをにのもへ]/.test(a) ? 0.45 : 0.9;
  };
  const compose = (text, line) => {
    const g = text.chars, n = g.length, broken = line.end + HOLD > plan.crack && line.start < D - CLOSE;
    const width = (i, j) => { let w = 0; while (j > i && /\s/.test(g[j - 1].c)) j--; for (let k = i; k < j; k++) w += g[k].w; return w + Math.max(0, j - i - 1) * EM * 0.03; };
    let pick = null;
    for (let s = 1; s > 0.3 && !(pick && s < 0.86); s -= 0.06) for (const rows of [1, 2]) {
      const pitch = 60 * s, ys = rows === 1 ? [ZONE.y] : [ZONE.y + pitch / 2, ZONE.y - pitch / 2];
      const slots = ys.flatMap((y, row) => broken ? [{ row, y, side: 1, x: cutX(y) - GAP, cap: cutX(y) - GAP - ZONE.l, to: 1 }, { row, y, side: -1, x: cutX(y) + GAP, cap: ZONE.r - cutX(y) - GAP, to: 0 }] : [{ row, y, side: 0, x: (ZONE.l + ZONE.r) / 2, cap: ZONE.r - ZONE.l, to: 0.5 }]);
      // the best places to part the line: where its phrases end, and evenly
      let best = new Map([[0, { v: (1 - s) * 5 + (rows - 1) * 0.5, cuts: [0] }]]);
      for (const q of slots) {
        const next = new Map();
        for (const [i, b] of best) for (let j = i; j <= n; j++) {
          const w = width(i, j) * s;
          if (w > q.cap && j > i) break;
          const v = b.v + (j === i ? 1.1 : ((q.cap - w) / q.cap) ** 2 * (broken ? 0.35 : 1)) + (j > i && j < n ? cost(g[j - 1].c, g[j].c) : 0), old = next.get(j);
          if (!old || v < old.v) next.set(j, { v, cuts: [...b.cuts, j] });
        }
        best = next;
      }
      const end = best.get(n);
      if (end && (!pick || end.v < pick.v)) pick = { ...end, s, slots, ys };
    }
    if (!pick) pick = { s: 0.3, slots: [{ row: 0, y: ZONE.y, side: 0, x: (ZONE.l + ZONE.r) / 2, to: 0.5 }], ys: [ZONE.y], cuts: [0, n] };
    const { s, slots, ys, cuts } = pick, at = Array(n), marks = ys.map(() => []);
    slots.forEach((q, k) => {
      let x = q.x - width(cuts[k], cuts[k + 1]) * s * q.to;
      for (let i = cuts[k]; i < cuts[k + 1]; i++) { const w = g[i].w * s; at[i] = { x: x + w / 2, y: q.y, side: q.side }; marks[q.row].push([g[i].start, x], [Math.max(g[i].end, g[i].start + 0.01), x + w]); x += w + EM * 0.03 * s; }
    });
    return { s, at, rows: marks.map((m, r) => ({ m, r })).filter((q) => q.m.length).map(({ m, r }) => ({ marks: m, y: ys[r] - EM * s * 0.60, t0: m[0][0], t1: m[m.length - 1][0], x0: m[0][1], x1: m[m.length - 1][1], sd: (line.i * 5.3 + r * 2.1) % 17 })) };
  };
  let shift = [[0, 0, 0], [0, 0, 0]];
  const carried = (x, y, side) => { if (!side) return [x, y, 0]; const [dx, dy, a] = shift[side > 0 ? 0 : 1]; return [x * Math.cos(a) - y * Math.sin(a) + dx, x * Math.sin(a) + y * Math.cos(a) + dy, a]; };
  const LETTERS = { font: "gothic", size: EM, spacing: 0, lead: LEAD, hold: HOLD, tail: 0.11, place(text, line) { text.position.set(0, 0, 0); if (!set.has(line.i)) set.set(line.i, compose(text, line)); } };
  const letter = (c, s, sung) => {
    const w = set.get(s.line.i), q = w.at[c.i] ?? { x: 0, y: 0, side: 0 }, [x, y, a] = carried(q.x, q.y, q.side), lit = clamp(s.sung * 3 - 0.9);
    const before = lines[s.line.i - 1], wait = before && s.line.start - before.end < 1.2 ? Math.max(-0.04, before.end + 0.07 - s.line.start) : -LEAD;
    const come = clamp((s.age - wait) * 14 - (s.i / s.n) * 1.6), go = clamp(s.leave * 3.4 - (s.i / s.n) * 1.2);
    c.x = x - c.home.x; c.y = y - c.home.y; c.rot = a; c.scale = w.s * (1 + 0.07 * Math.sin(Math.PI * clamp(s.sung * 1.4)));
    c.alpha = come * (1 - go) * (sung ? lit : 1 - lit);
    if (sung) c.color = c.sungColor = kit.mix("#ffffff", "#fff7de", clamp((s.age - c.start + s.line.start) * 1.6 - 0.4));
  };
  kit.lyrics(words, { ...LETTERS, weight: 700, color: "#ffffff", outline: 0.9, outlineColor: "#0a539c", relief: 0.4 }, (c, s) => letter(c, s, true));
  kit.lyrics(words, { ...LETTERS, weight: 300, color: "#d9f2ff", outline: 0.7, outlineColor: "#0a4c86" }, (c, s) => letter(c, s, false));
  // without words the comet passes all the same, now and then
  const silent = lines.length ? [] : Array.from({ length: Math.max(1, Math.floor((D - 8) / 8)) }, (_, i) => { const t0 = 5 + i * 8, y = -20 + 40 * (kit.hash(i) - 0.5); return { marks: [[t0, -190], [t0 + 4, 372]], y, t0, t1: t0 + 4, x0: -190, x1: 372, sd: i % 17 }; });

  // ---- the sun, later the moon: the button
  const SIGN = (two) => (two ? "sdBox(vec2f(abs(q.x) - 4.6, q.y), vec2f(2.3, 8.2), 0.5)" : "max(abs(q.y) - (9.2 - (q.x + 5.6) * 0.60), -5.6 - q.x)");
  const orbs = [false, true].map((two) => kit.shade(words, `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let fw = max(fwidth(p.x), 0.05); let r = length(p); let q = p - vec2f(${two ? "0.0" : "1.2"}, 0.0);
      let sun = mix(vec3f(1.0, 1.0, 0.97), vec3f(1.0, 0.90, 0.55), smoothstep(13.0, 24.0, r));
      let sea = smoothstep(0.50, 0.56, fbm(p * 0.075 + 4.0, 3)); let z = sqrt(max(0.0, 1.0 - r * r / 576.0));
      var moon = mix(vec3f(0.97, 0.98, 0.94), vec3f(0.78, 0.86, 0.88), sea * 0.50) * (0.80 + 0.20 * smoothstep(0.0, 0.5, z + p.y * 0.012 - p.x * 0.010));
      for (var i = 0; i < 6; i++) { let h = hash22(vec2f(f32(i), 4.0)); let o = p - (h - 0.5) * 36.0; let e = length(o) - 1.6 - 2.6 * hash1(f32(i) + 2.0); moon += (smoothstep(1.0, 0.0, abs(e)) * (0.07 * sign(o.y - o.x)) - 0.03 * step(e, 0.0)); }
      var c = mix(sun, moon, u.night); let d = ${SIGN(two)};
      let lit = clamp(0.5 - (${SIGN(two).replaceAll("q.", "(q + vec2f(-0.8, 0.9)).")}) / fw, 0.0, 1.0);
      c = mix(c, vec3f(1.0), lit * 0.8); c = mix(c, mix(vec3f(0.02, 0.33, 0.62), vec3f(0.02, 0.22, 0.36), u.night), clamp(0.5 - d / fw, 0.0, 1.0));
      return vec4f(c, clamp(0.5 - (r - 24.0) / fw, 0.0, 1.0));
    }`, { w: 54, h: 54, uniforms: { night: 0 } }));

  // ---- whose sky it is: small, on the dark water
  const NOTE = { font: "gothic", size: 13.5, weight: 600, color: "#ffffff" };
  const title = kit.text(words, song.title || " ", NOTE), artist = kit.text(words, song.artist || " ", { ...NOTE, size: 11, weight: 400, color: "#d9f2ff" });
  if (title.w > 150) title.scale.setScalar(150 / title.w);
  if (artist.w > 90) artist.scale.setScalar(90 / artist.w);
  const aw = Math.min(90, artist.w), tw = Math.min(150, title.w), NAME = [270 - aw / 2, 270 - aw - 10 - tw / 2, -183];
  kit.post({ shadow: 0.42 });

  const see = [0, 0];
  let hover = 0, grab = 0;
  return {
    frame(m) {
      const t = m.t, sky = look(dayAt(t)), gap = gapAt(t), open = t >= plan.crack;
      ember = sky.ember;
      shift = [[-gap * 0.52, gap * 0.10, -gap * 0.0004], [gap * 0.52, -gap * 0.10, -gap * 0.0004]];
      see[0] = kit.follow(see[0], m.pointer.inside ? m.pointer.x / 480 : 0, 0.3, m.dt); see[1] = kit.follow(see[1], m.pointer.inside ? m.pointer.y / 270 : 0, 0.3, m.dt);
      grab = kit.follow(grab, m.hover === "seek" ? 1.4 : 0, 0.08, m.dt);

      // ---- the comet in the sky: slowly down its line, nearer and nearer, then all the way in a second and a half
      const DOWN = [-ALONG[0], -ALONG[1]], FALL = 1.5, fall = clamp((t - plan.crack + FALL) / FALL) ** 2.2, wait = clamp(t / (plan.crack - FALL)), y0 = lerp(lerp(178, 84, wait), -244, fall);
      const parted = open && gap > 0.4, near = 0.35 + 0.65 * wait, seam = open ? (gap < 0.6 ? 1 : 0.0) : fall > 0 ? 1 : 0, flash = open ? Math.max(Math.exp(-(t - plan.crack) * 4), t > D - 0.35 ? Math.exp(-(t - D + 0.35) * 7) : 0) : 0;
      const apart = clamp((t - plan.crack) / (plan.far - plan.crack)), leap = ease.out((t - plan.crack) / 1.6), hang = [[lerp(cutX(168) - 8, lerp(64, 6, apart), leap), lerp(168, 116, leap)], [lerp(cutX(140) + 8, lerp(196, 240, apart), leap), lerp(140, 98, leap)]];
      pieces.forEach((s, i) => {
        s.visible = parted || !i;
        s.position.set(shift[i][0], shift[i][1], 0); s.rotation.z = shift[i][2];
        const hung = open && t < plan.far;
        s.set({ ...sky, look: see, side: parted ? (i ? -1 : 1) : 0, bevel: Math.min(9, gap * 0.7), grab, seam: [Math.max(seam, flash), 0.15 + 1.5 * flash, open ? -999 : cutX(y0) * ALONG[0] + y0 * ALONG[1]],
          head: open ? [...hang[i], (0.7 + 0.5 * m.level) * ease.out((t - plan.crack) / 1.5), hung ? 1 : 0] : [cutX(y0), y0, near * (0.8 + 0.35 * m.level), 1],
          dir: [...DOWN, open ? 210 : lerp(90, 210, wait) + 260 * fall, open ? 24 : lerp(7, 30, wait) * (1 - 0.6 * fall)] });
      });

      // ---- splinters: out of the break, turning slowly, and back into it
      splinters.forEach((q) => {
        const g = gap / 36, e = ease.out(clamp((t - plan.crack) / 2.5)) * g, a = q.way * (0.25 + 0.5 * g) * e * 1.6 + Math.sin(m.now * 0.35 + q.i * 2) * 0.10 * e, up = q.y > 0 ? 1 : -1;
        q.mesh.visible = open && gap > 1.5;
        if (!q.mesh.visible) return;
        q.mesh.position.set(q.x - q.way * 46 * q.far * e, q.y + up * 14 * e + Math.sin(m.now * 0.5 + q.i) * 2 * e, 0); q.mesh.rotation.z = a; q.mesh.scale.set(1 - 0.25 * Math.abs(Math.sin(a * 1.4)), 1, 1);
        q.mesh.set({ ...sky, home: [q.x, q.y, q.r, a], there: clamp((gap - 1.5) / 3) });
      });

      // ---- the comets that write: the head is where the voice is
      const rows = silent.length ? silent : [m.line && lines[m.line.i - 1], m.line, m.next].filter(Boolean).flatMap((l) => set.get(l.i)?.rows ?? []);
      const near2 = clamp(t / plan.far), gone = rows.filter((r) => t > r.t0 - LEAD && t < r.t1 + 1.3).slice(-3);
      sweeps.forEach((s, k) => {
        const r = gone[k];
        if (!r) { s.visible = false; return; }
        let x;
        if (t < r.t0) x = r.x0 - 470 * (1 - ease.out((t - r.t0 + LEAD) / LEAD));
        else if (t > r.t1) x = r.x1 + 240 * (t - r.t1) + 900 * (t - r.t1) ** 2;
        else { let i = 1; while (i < r.marks.length - 1 && r.marks[i][0] < t) i++; const [a, b] = [r.marks[i - 1], r.marks[i]]; x = lerp(a[1], b[1], clamp((t - a[0]) / Math.max(0.01, b[0] - a[0]))); }
        fly(s, x + 4, r.y + (x - r.x0) * 0.006, 0.012, lerp(430, 640, near2), lerp(20, 34, near2), (0.92 + 0.40 * m.level) * clamp((r.t1 + 1.3 - t) * 3), r.sd, 0.9);
      });

      // ---- in the end it splits: one goes out over each edge
      const far = t - plan.far, on = far >= 0 && t < plan.back + 1.6, top = [cutX(212), 212];
      twins.forEach((s, i) => {
        if (!on) { s.visible = false; return; }
        const e = ease.inOut(clamp(far / 1.8)) * 0.94 + 0.06 * clamp(far / (plan.back - plan.far)), end = i ? [447, 92] : [-447, 34], x = lerp(hang[i][0], end[0], e), y = lerp(hang[i][1], end[1], e);
        const a0 = Math.atan2(DOWN[1], DOWN[0]), a1 = Math.atan2(end[1] - top[1], end[0] - top[0]), left = 1 - ease.in((t - plan.back) / 1.6);
        fly(s, x, y, i ? lerp(a0, a1, ease.out(e)) : lerp(a0 + Math.PI * 2, a1 + Math.PI * 2, ease.out(e)) - 0, lerp(210, i ? 380 : 700, e) * left, lerp(24, i ? 46 : 62, e), (0.8 + 0.5 * m.level) * left, 4 + i * 5);
      });

      // ---- and pieces of it fall through the sky: one to a beat in the last chorus, a few where it broke and at night
      const beat = 60 / clamp(song.bpm || 110, 70, 180), early = t < plan.far, since = early ? t - plan.crack : far, slow = early ? 2 : t > plan.back ? 5 : 1;
      falling.forEach((s, i) => {
        const n = Math.floor((since / (beat * slow) - i) / 3), age = (since - (n * 3 + i) * beat * slow) / 0.8, h = (k) => kit.hash(n * 9 + i * 3 + k + 0.5);
        if (n < 0 || age > 1 || (early && since > 10) || t > D - 7) { s.visible = false; return; }
        const a = Math.atan2(DOWN[1], DOWN[0]) + (h(3) - 0.5) * 0.14, go = age * (190 + 90 * h(4));
        fly(s, lerp(-120, 420, h(1)) + Math.cos(a) * go, lerp(120, 215, h(2)) + Math.sin(a) * go, a, 60 + 110 * age, 5, 0.85 * Math.sin(Math.PI * age), 9 + i);
      });

      // ---- the button, the note, where to touch
      hover = kit.follow(hover, m.hover === "play" ? 1 : 0, 0.08, m.dt);
      const [sx, sy] = carried(SUN[0], SUN[1], 1), night = ease.smooth((dayAt(t) - 0.62) / 0.12);
      orbs.forEach((o, i) => { o.visible = m.playing === !!i; o.position.set(sx, sy, 0); o.scale.setScalar(1 + 0.07 * hover); o.set({ night }); });
      const [ax, ay] = carried(NAME[0], NAME[2] - 0.5, -1), [bx, by] = carried(NAME[1], NAME[2], -1);
      artist.position.set(ax, ay, 0); title.position.set(bx, by, 0);
      const p0 = carried(-300, HORIZON, 1), p1 = carried(300, HORIZON, -1);
      kit.controls({ play: { x: sx, y: sy, r: 27 }, seek: { from: [p0[0], p0[1]], to: [p1[0], p1[1]], reach: 13 } });
    },
  };
}
