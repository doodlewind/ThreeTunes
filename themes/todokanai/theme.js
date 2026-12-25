export const about = {
  name: "Frost on the Pane",
  note: "Frost ferns grow over a pane of old glass for as long as the song lasts. Each line is written in breath, and dries before anyone can read it.",
  palette: ["#eaf3f5", "#07161b", "#3f7f74", "#9cc3cb"],
};

// Stage pixels, y up. One pane of old glass with a corner broken off, and a light far away in the night behind it:
// there the frost closes last.
const PANE = [[-171, 230], [56, 236], [77, 214], [88, 184], [112, 169], [133, 141], [143, 109], [176, 92], [180, -222], [-177, -228]];
const FOOT = 8, BROKEN = [1, 6];              // which edge is the lower one, and the first and last of the break
const DEEP = [10, -13];                       // the back of the pane is this much further right and down: its thickness
const LIGHT = [-58, 122];
// the outline of the whole block: an edge that faces the way the thickness goes shows the back's edge, the others the front's
const BLOCK = PANE.flatMap((a, i) => { const b = PANE[(i + 1) % PANE.length], far = (a[1] - b[1]) * DEEP[0] + (b[0] - a[0]) * DEEP[1] > 0; return [a, b].map((p) => (far ? [p[0] + DEEP[0], p[1] + DEEP[1]] : p)); });
const HOAR = 190;                            // the small ferns of the film between the big ones: a square, px
const FROST = { w: 376, h: 488, k: 3 };       // the sheet the frost grows on, and its texels to a pixel
const PLAY = { x: 122, y: -168, r: 30 }, NOTE = { x: -152, y: -174 };
const WORDS = { y: -22, w: 800, h: 190, size: 46, max: 640 };

const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
const next = (i) => PANE[(i + 1) % PANE.length];
/** 0 at the light, 1 at the edge of the glass, on the way from one to the other; more than 1 outside */
const outward = (x, y) => {
  const d = [x - LIGHT[0], y - LIGHT[1]];
  let s = 0;
  PANE.forEach((a, i) => {
    const b = next(i), e = [b[0] - a[0], b[1] - a[1]], q = [a[0] - LIGHT[0], a[1] - LIGHT[1]], c = cross(d, e);
    if (Math.abs(c) < 1e-6) return;
    const t = cross(q, e) / c, u = cross(q, d) / c;
    if (t > 0 && u >= 0 && u <= 1) s = Math.max(s, 1 / t);
  });
  return s;
};

/** Ferns of ice. Every seed sends out a spine that bends as it goes; feathers leave it on both sides, now and then a
 *  branch with feathers of its own; and each stops where it meets another. Gives the needles in the order they grow:
 *  [born, x, y, angle, length, width, which crystal, bow, spine or feather]. */
function ferns({ w, h, free, when, seeds, room = () => 1, fill = 0, rnd, limit = 8000 }) {
  const C = 2, gw = Math.ceil(w / C), gh = Math.ceil(h / C), owner = new Int16Array(gw * gh), can = new Uint8Array(gw * gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) can[j * gw + i] = free((i + 0.5) * C - w / 2, (j + 0.5) * C - h / 2) ? 1 : 0;
  const cell = (x, y) => { const i = Math.floor((x + w / 2) / C), j = Math.floor((y + h / 2) / C); return i < 0 || j < 0 || i >= gw || j >= gh ? -1 : j * gw + i; };
  const clear = (x, y, me) => { const k = cell(x, y); return k >= 0 && can[k] && (!owner[k] || owner[k] === me); };
  let ids = 0, out = [];
  const lay = (f, x, y, a, len, wide, spine, born, bow = 0.5) => {
    const c = Math.cos(a), s = Math.sin(a);
    out.push([born, x + c * len / 2, y + s * len / 2, a, len, wide, f.tone, bow, spine, f.root]);
    for (let d = 0; d <= len; d += 1.5) for (let v = -wide * 0.42; v <= wide * 0.42; v += 1.7) { const k = cell(x + c * d - s * v, y + s * d + c * v); if (k >= 0 && !owner[k]) owner[k] = f.me; }
  };
  const start = (o) => { const me = ++ids; return { me, root: me, tone: rnd(), bend: (rnd() - 0.5) * 0.010, curl: (rnd() - 0.5) * 0.00012, open: 0.92 + rnd() * 0.16, s: 0, born: 0, next: 0, side: 1, late: 0, max: 400, kids: true, step: 5, ...o }; };
  const feather = (f, side, long) => {
    let a = f.a + side * f.open + (rnd() - 0.5) * 0.07, x = f.x, y = f.y, left = long, born = f.born;
    while (left > 2.5) {
      const want = Math.min(left, f.step * (2.1 + rnd() * 0.8)), c = Math.cos(a), s = Math.sin(a);
      let d = 0;
      while (d < want && clear(x + c * (d + 1.5), y + s * (d + 1.5), f.me)) d += 1.5;
      if (d < 2.5) return;
      lay(f, x, y, a, d + 1.5, f.step * 2.1 * (0.5 + 0.5 * Math.min(1, left / (f.step * 4))), false, born, 0.5 - side * 0.10);
      x += c * d * 0.84; y += s * d * 0.84; a -= side * 0.02; left -= d; born += 0.006;
      if (d < want) return;
    }
  };
  const advance = (f, live) => {
    const c = Math.cos(f.a), s = Math.sin(f.a), x = f.x + c * f.step, y = f.y + s * f.step;
    if (!clear(x, y, f.me) || f.s > f.max || out.length > limit) return false;
    const grown = Math.min(1, (f.s + 5) / 50) ** 0.75 * Math.min(1, (f.max - f.s) / (f.max * 0.6) + 0.1) * room(x, y), long = f.wide * grown;
    if (long < 2 || room(x, y) < 0.2) return false;
    lay(f, f.x - c * 1.5, f.y - s * 1.5, f.a + (rnd() - 0.5) * 0.08, f.step * 2.1, (1.3 + f.wide * 0.032) * (0.55 + 0.45 * grown), true, f.born);
    f.x = x; f.y = y; f.s += f.step; f.born = Math.max(f.born + 2e-5, when(x, y) + f.late);
    for (const side of [-1, 1]) {
      if (f.kids && side === f.side && f.s > f.next && long > 13) {
        f.side = -f.side; f.next = f.s + 7 + rnd() * 15;
        live.push(start({ x: f.x, y: f.y, a: f.a + side * f.open * 0.95, bend: -side * 0.003, wide: long * (0.26 + 0.2 * rnd()), max: long * (1.5 + 1.1 * rnd()), kids: false, step: 3.2, late: f.late + 0.004, born: f.born, tone: f.tone, root: f.root }));
      } else feather(f, side, long * (0.42 + 0.66 * rnd() ** 0.7));
    }
    f.a += f.bend * f.step + (rnd() - 0.5) * 0.05;
    f.bend += f.curl * f.step + (rnd() - 0.5) * 0.001;
    return true;
  };
  const run = (live) => { while (live.length) { let b = 0; for (let i = 1; i < live.length; i++) if (live[i].born < live[b].born) b = i; if (!advance(live[b], live)) live.splice(b, 1); } };
  run(seeds.map((o) => start({ ...o, born: when(o.x, o.y) + (o.late ?? 0) })));
  // what is still clear between them fills with smaller ones, which set out from the ferns that are there
  for (let i = 0; i < fill && out.length < limit; i++) {
    const x = (rnd() - 0.5) * w, y = (rnd() - 0.5) * h, k = cell(x, y);
    if (!can[k] || owner[k]) continue;
    const turn = rnd() * 6.283;
    for (let q = 0; q < 9; q++) {
      const a = turn + q * 0.698, n = cell(x + Math.cos(a) * 5, y + Math.sin(a) * 5);
      if (n < 0 || !owner[n]) continue;
      const before = out.length;
      run([start({ x, y, a: a + Math.PI + (rnd() - 0.5) * 0.9, wide: 8 + rnd() * 9, max: 26 + rnd() * 44, step: 3.4, kids: false, born: when(x, y) + 0.03, late: 0.03 })]);
      if (out.length - before < 7) out.length = before; // a crumb, no fern
      break;
    }
  }
  const size = new Map();
  for (const n of out) size.set(n[9], (size.get(n[9]) ?? 0) + 1);
  return out.filter((n) => size.get(n[9]) > 11).sort((a, b) => a[0] - b[0]);
}

const outlineOf = (name, list) => `
  const V_${name} = array<vec2f, ${list.length}>(${list.map(v2).join(", ")});
  fn ${name}(p: vec2f) -> f32 { // distance to an outline
    var d = 1e9; var s = 1.0;
    for (var i = 0; i < ${list.length}; i++) {
      let a = V_${name}[i]; let b = V_${name}[(i + ${list.length - 1}) % ${list.length}];
      let e = b - a; let w = p - a; let q = w - e * clamp(dot(w, e) / max(dot(e, e), 0.001), 0.0, 1.0);
      d = min(d, dot(q, q));
      let c1 = p.y >= a.y; let c2 = p.y < b.y; let c3 = e.x * w.y > e.y * w.x;
      if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) { s = -s; }
    }
    return s * sqrt(d);
  }`;
const f1 = (x) => (Number.isInteger(x) ? x + ".0" : String(x)), v2 = (p) => `vec2f(${f1(p[0])}, ${f1(p[1])})`;

// One mark of frost: a piece of a spine (load under 0.1) or a feather, whose barbs lean forward.
// It leaves: which way the crystal faces, its height, when it grew.
const NEEDLE = `fn mark(q: vec2f, tone: f32, seed: f32, load: f32) -> vec4f {
  let v = (q.y - 0.5) * 2.0; let m = abs(v); let x = q.x; let r = fract(load * 57.0);
  // a splinter of the spine
  let d0 = m / (mix(1.0, 0.25, x) * smoothstep(-0.05, 0.25, x));
  let a0 = (1.0 - smoothstep(0.60, 1.0, d0)) * smoothstep(1.0, 0.9, x);
  // a branch: its barbs stand at sixty degrees, no two of one length, and taper to nothing
  let nb = 5.0 + 3.0 * r;
  let lean = 0.27; let up = select(3.0, 7.0, v > 0.0) + r * 31.0;
  let ph = (x - m * lean) * nb + select(0.0, 0.5, v > 0.0) + r * 9.0 + 0.35 * sin(x * 19.0 + up);
  let id = floor(ph); let f = fract(ph); let xr = clamp(x - m * lean, 0.0, 1.0);
  let len = (0.34 + 0.68 * hash21(vec2f(id, up))) * pow(1.0 - xr, 0.45) * smoothstep(-0.10, 0.14, xr);
  let k = m / max(len, 0.01);
  let tri = 1.0 - abs(f - 0.5) / (0.40 * (1.0 - 0.86 * k));
  let barb = smoothstep(0.0, 0.5, tri) * smoothstep(1.0, 0.94, k);
  let rib = 1.0 - smoothstep(0.45, 1.0, m / (0.14 * (1.25 - x)));
  let film = smoothstep(1.0, 0.25, m / (pow(1.0 - x, 0.5) * smoothstep(-0.2, 0.2, x) + 0.01)) * 0.40;   // clear ice between them
  let a1 = max(max(barb, film), rib * smoothstep(1.0, 0.95, x));
  let h1 = max(rib * (0.92 - 0.2 * x), max(0.10 * film, (0.30 + 0.45 * clamp(tri, 0.0, 1.0)) * (1.0 - 0.4 * m) * barb));
  let feather = step(0.1, load);
  return vec4f(load, mix(0.70 + 0.30 * (1.0 - d0), h1, feather), tone, mix(a0, a1, feather));
}`;

const GLASS = `
  const DEEP = ${v2(DEEP)}; const LAMP = ${v2(LIGHT)};
  fn hand(p: vec2f) -> vec2f { return p + vec2f(noise(vec2f(p.y * 0.03, 3.0)) - 0.5, noise(vec2f(p.x * 0.03, 9.0)) - 0.5) * 2.0; } // cut by hand
  ${outlineOf("pane", PANE)}${outlineOf("block", BLOCK)}
  fn hit(o: vec2f, d: vec2f) -> vec3f { // the ray o + d t: the t of the nearest edge it meets, how far along it (px), which one
    var r = vec3f(9.0, 0.0, 0.0);
    for (var i = 0; i < ${PANE.length}; i++) {
      let a = V_pane[i]; let e = V_pane[(i + 1) % ${PANE.length}] - a; let q = a - o; let c = d.x * e.y - d.y * e.x;
      let t = (q.x * e.y - q.y * e.x) / c; let k = (q.x * d.y - q.y * d.x) / c;
      if (t > 0.0 && k >= 0.0 && k <= 1.0 && t < r.x) { r = vec3f(t, k * length(e), f32(i)); }
    }
    return r;
  }
`;
// Light on ice: t what the marks left (facing, height, age, cover), slope how the height runs
const ICE = `
  fn ice(t: vec4f, slope: vec2f, look: vec2f) -> vec3f {
    let face = t.r / max(t.a, 0.01) * 43.0;
    let n = normalize(vec3f(-slope * 2.4 + vec2f(cos(face), sin(face)) * 0.26, 1.0));
    let sun = normalize(vec3f(-0.55 + look.x * 0.35, 0.62 + look.y * 0.35, 0.56));
    let diff = clamp(dot(n, sun), 0.0, 1.0);
    let spec = pow(clamp(dot(reflect(-sun, n), vec3f(0.0, 0.0, 1.0)), 0.0, 1.0), 18.0);
    let c = mix(mix(vec3f(0.36, 0.52, 0.585), vec3f(0.70, 0.82, 0.86), smoothstep(0.15, 0.52, diff)), vec3f(0.965, 0.985, 0.99), smoothstep(0.45, 0.80, diff));
    let thin = smoothstep(0.30, 0.06, t.g);
    return mix(c * (0.80 + 0.26 * t.g), vec3f(0.56, 0.735, 0.795) + 0.12 * (diff - 0.5), thin * 0.75) + vec3f(0.42, 0.46, 0.46) * spec;
  }
`;
// Water: n is where on the drop, -1..1; the night stands in it, the light at its foot
const WATER = `
  fn water(n: vec2f) -> vec3f {
    let r = length(n);
    var c = mix(vec3f(0.16, 0.32, 0.36), vec3f(0.018, 0.070, 0.086), smoothstep(-0.7, 0.55, n.y + 0.25 * n.x * n.x));
    c = mix(c, vec3f(0.80, 0.91, 0.93), smoothstep(0.30, 0.86, dot(n, vec2f(0.42, -0.90))) * smoothstep(1.02, 0.80, r));
    c = mix(c, vec3f(0.05, 0.14, 0.16), smoothstep(0.78, 1.0, r) * 0.6);
    return mix(c, vec3f(0.98, 1.0, 1.0), smoothstep(0.36, 0.20, length((n - vec2f(-0.36, 0.40)) * vec2f(1.0, 0.75))));
  }
`;
// Breath on cold glass: fine droplets, solid in the middle, at the edge fewer and fewer. th: how thick it lies there.
const MIST = `
  fn dew(p: vec2f, size: f32, th: f32, k: f32) -> vec4f { // drops of one size: their light and their cover
    let q = p / size; let i = floor(q); let h = hash22(i + k); let g = hash21(i * 1.7 + k);
    let r = 0.10 + 0.22 * g * g; let n = (q - i - 0.5 - (h - 0.5) * (0.96 - 2.0 * r)) / r; let l = length(n); let w = 0.5 / (r * size);
    let on = (1.0 - smoothstep(1.0 - w, 1.0 + w, l)) * step(fract(g * 13.0 + h.x) + 0.004, smoothstep(-0.20, 0.10, th));
    let c = mix(vec3f(0.66, 0.77, 0.81), vec3f(0.98, 1.0, 1.0), smoothstep(-0.6, 0.7, dot(n, vec2f(-0.5, 0.75))));
    return vec4f(c, on);
  }
  fn mist(p: vec2f, th: f32, seed: f32) -> vec4f {
    let grain = 0.45 * noise(p * 1.3) + 0.55 * noise(p * 2.9 + 3.0);
    let body = smoothstep(0.0, 0.20, th + (grain - 0.5) * 0.24);
    let lie = fbm(p * vec2f(0.014, 0.030) + seed * 3.0, 3) - 0.5;
    var c = mix(vec3f(0.77, 0.855, 0.885), vec3f(0.945, 0.972, 0.978), smoothstep(0.0, 0.46, th + lie * 0.65));
    c *= 0.955 + 0.075 * grain;
    let a = dew(p, 3.7, th, 1.0); let b = dew(rot(p, 0.6), 7.9, th - 0.02, 5.0);
    var o = vec4f(a.rgb, a.a * 0.78); o = over(o, vec4f(b.rgb, b.a * 0.85 * (1.0 - body)));
    return over(o, vec4f(c, body));
  }
  fn smax(a: f32, b: f32, k: f32) -> f32 { return -smin(-a, -b, k); }
`;

export default function ({ THREE, kit }) {
  let state = 20481;
  const rnd = () => (state = (state * 16807) % 2147483647) / 2147483647;
  const { clamp, ease } = kit, song = kit.song, end = Math.max(1, song.duration);
  // a song without words: now and then a breath with nothing written in it
  const lines = song.lines.length ? song.lines : Array.from({ length: Math.floor(end / 24) }, (_, i) => ({ i, text: " ", start: 9 + i * 24, end: 15 + i * 24, chars: [] }));
  const flat = kit.layer();

  // ---- when the frost leaves the glass: the choruses. Of the song this was made for they are known.
  const known = Math.abs(end - 303) < 6 && lines.length > 12 ? [[63.5, 92.6], [156.4, 184.4], [227.7, 257.6]] : null;
  const choruses = known ?? song.sections.filter((x) => x.kind === "chorus").map((x) => [x.start, x.end]);
  if (!choruses.length) choruses.push([end * 0.62, end * 0.80]);
  /** how far the frost is out over the desk, how much of it has gone again, how much snow falls there */
  const beyond = (t) => {
    const i = choruses.findIndex(([a, b]) => t >= a - 0.5 && t < b + 6);
    if (i < 0) return { far: 0, gone: 1, snow: 0 };
    const [a, b] = choruses[i], far = choruses.length < 2 ? 1 : 0.44 + 0.56 * (i / (choruses.length - 1)) ** 1.3;
    return { far: far * ease.out((t - a + 0.5) / Math.min(14, (b - a) * 0.75)), gone: ease.smooth((t - b) / 6), snow: far * clamp((t - a) / 2.5) * clamp((b + 4 - t) / 4) };
  };

  // ---- the maker's note, etched low in the glass; the frost keeps off it
  const ETCHED = { font: "mincho", size: 15.5, weight: 600, color: "#c9dcdf" }, notes = kit.layer(), front = kit.layer();
  const title = kit.text(notes, song.title || " ", ETCHED), artist = kit.text(notes, song.artist || " ", { ...ETCHED, size: 11.5, weight: 400, spacing: 0.06, color: "#8fb0b6" });
  if (title.w > 196) title.scale.setScalar(196 / title.w);
  const noteW = Math.max(60, Math.min(196, title.w), Math.min(196, artist.w)), noteAt = [NOTE.x + noteW / 2, NOTE.y];
  title.position.set(NOTE.x + Math.min(196, title.w) / 2, NOTE.y + 9, 0);
  let note = "";

  // ---- the frost on the pane: laid out once, shown as far as the song has come
  const within = (x, y) => { let c = false; PANE.forEach((a, i) => { const b = next(i); if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c; }); return c; };
  const wiped = (x, y) => Math.hypot(Math.max(0, Math.abs(x - noteAt[0]) - noteW / 2 + 2), Math.max(0, Math.abs(y - noteAt[1]) - 8)) < 13 + Math.sin(x * 0.11) * 2 + Math.sin(x * 0.037 + y * 0.2) * 3;
  const along = (every, make) => PANE.flatMap((a, i) => {
    const b = next(i), e = [b[0] - a[0], b[1] - a[1]], len = Math.hypot(...e), n = Math.max(1, Math.round(len / every)), inn = Math.atan2(-e[0], e[1]);
    return Array.from({ length: n }, (_, k) => { const u = (k + 0.2 + rnd() * 0.6) / n; return make(a[0] + e[0] * u, a[1] + e[1] * u, inn, i); });
  });
  const seeds = along(18, (x, y, inn) => { const big = rnd(); return { x: x + Math.cos(inn) * 2, y: y + Math.sin(inn) * 2, a: inn + (rnd() - 0.5) * 2.5, wide: 9 + 47 * big ** 1.6, step: 3.0 + 2.0 * big, late: -0.24 * big ** 2 + 0.10 * rnd(), max: 40 + 280 * big }; });
  const needles = ferns({ w: FROST.w, h: FROST.h, rnd, seeds, fill: 12000, free: (x, y) => within(x, y) && !wiped(x, y), when: (x, y) => 1 - Math.min(1, outward(x, y)) ** 2 });
  const born = needles.map((n) => n[0]);
  const marks = (list, w, h, k) => kit.marks(list.length, (i) => { const [b, x, y, a, len, wide, tone, bow, spine] = list[i]; return [x / w + 0.5, y / h + 0.5, a, len / h, wide / h / 1.25, clamp(b), bow, spine ? tone * 0.09 : 0.12 + 0.85 * ((tone + 1) % 1) + 0.02 * kit.hash(i)]; }, { w: w * k, h: h * k, mark: NEEDLE });
  const frost = marks(needles, FROST.w, FROST.h, FROST.k);
  const small = ferns({ w: HOAR, h: HOAR, rnd, free: () => true, when: rnd, fill: 5000, seeds: Array.from({ length: 34 }, () => ({ x: (rnd() - 0.5) * HOAR, y: (rnd() - 0.5) * HOAR, a: rnd() * 6.283, wide: 9 + 11 * rnd(), step: 2.7, max: 90, kids: false })) });
  const hoar = marks(small, HOAR, HOAR, 3); hoar.show(small.length);

  const glass = kit.shade(flat, GLASS + ICE + `
    fn flakes(p: vec2f, size: f32, fall: f32, r: f32, k: f32) -> f32 { // snow far behind the glass, out of focus
      let q = p / size + vec2f(sin(u.now * 0.21 + k) * 0.25, u.now * fall + k * 7.3);
      let i = floor(q); let h = hash22(i + k * 31.0);
      let c = 0.25 + 0.5 * h; let rr = r * (0.55 + 0.75 * fract(h.x * 17.0)) / size;
      let d = length(q - i - c) / rr;
      return (1.0 - smoothstep(0.30, 1.0, d)) * step(0.42, fract(h.y * 23.0)) * (0.35 + 0.65 * fract(h.y * 9.0));
    }
    fn night(p: vec2f) -> vec3f { // a dark hill against a sky that is hardly lighter, and snow on the ground
      let ridge = 84.0 + 20.0 * sin(p.x * 0.012 + 1.2) + 12.0 * noise(vec2f(p.x * 0.055, 2.0)) + 9.0 * noise(vec2f(p.x * 0.16, 5.0));
      var c = mix(vec3f(0.066, 0.146, 0.170), vec3f(0.020, 0.060, 0.076), smoothstep(70.0, 236.0, p.y));
      c = mix(c, vec3f(0.019, 0.055, 0.067), smoothstep(ridge + 7.0, ridge - 7.0, p.y));
      return mix(c, vec3f(0.080, 0.165, 0.188), smoothstep(78.0, -235.0, p.y + 10.0 * sin(p.x * 0.017)));
    }
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let h = hand(p);
      let d = pane(h); let whole = inside(block(h));
      let on = inside(d);
      if (max(on, whole) <= 0.0) { return vec4f(0.0); }
      // ---- through the glass: rolled long ago, so what is behind it swims a little
      let wave = vec2f(noise(p * vec2f(0.021, 0.008)), noise(p * vec2f(0.017, 0.010) + 7.0)) - 0.5;
      // a drop runs down it: the night stands on its head in there
      let track = u.run.x + (noise(vec2f(p.y * 0.045, u.run.w)) - 0.5) * 11.0;
      let bead = vec2f(p.x - (u.run.x + (noise(vec2f(u.run.y * 0.045, u.run.w)) - 0.5) * 11.0), (p.y - u.run.y) * 0.80) / 4.6;
      let trail = smoothstep(1.7, 0.7, abs(p.x - track)) * step(u.run.y, p.y) * smoothstep(u.run.z, u.run.z - 40.0, p.y) * u.wet;
      let q = p + wave * 26.0 + vec2f((p.x - track) * 6.0 * trail, 0.0);
      var c = night(q);
      let lamp = sdBox(rot(q - LAMP, 0.03), vec2f(4.4, 6.6), 2.0);
      let glow = smoothstep(3.0, -2.6, lamp);
      c = mix(c, vec3f(1.0, 0.74, 0.38), glow) + vec3f(0.40, 0.19, 0.06) * exp(-max(lamp, 0.0) * 0.15) * (1.0 - glow);
      let s = p + wave * 9.0;
      c += vec3f(0.50, 0.62, 0.66) * (flakes(s, 19.0, 0.44, 1.7, 1.0) * 0.42 + flakes(s, 41.0, 0.36, 4.0, 2.0) * 0.36 + flakes(s, 97.0, 0.25, 11.0, 3.0) * 0.17);
      // what the glass has of its own: a sheen that breaks on its waves
      let slant = p.x + p.y * 0.42 + wave.x * 46.0;
      let sheen = smoothstep(62.0, 0.0, abs(slant - 86.0)) * smoothstep(-0.30, 0.25, wave.y) + 0.55 * smoothstep(20.0, 0.0, abs(slant - 176.0));
      c += vec3f(0.040, 0.062, 0.066) * sheen * (0.55 + 0.45 * noise(p * vec2f(0.33, 0.010)));
      c = mix(c, c * 0.8 + vec3f(0.26, 0.35, 0.37) * smoothstep(0.1, 1.3, p.x - track), trail * 0.6);
      // ---- the frost: first a film of grains, then the ferns
      let inn = 1.0 / hit(LAMP, p - LAMP).x;                        // 1 at the edge, 0 at the light
      let age = u.grown - (1.0 - inn * inn);
      let keep = smoothstep(-3.0, 9.0, sdBox(p - u.note.xy, u.note.zw, 12.0) + 16.0 * (noise(p * vec2f(0.03, 0.34)) - 0.5) + 1.5 * u.shut);
      let grain = noise(p * 1.7);
      let g2 = 1.0 - abs(fract(p / ${HOAR * 2}.0 + 0.3) * 2.0 - 1.0); let fine = 1.0 / ${HOAR * 3}.0;     // the same small ferns, mirrored on and on
      let f = tex.hoar(g2);
      let fs = vec2f(tex.hoar(g2 + vec2f(fine, 0.0)).g - tex.hoar(g2 - vec2f(fine, 0.0)).g, tex.hoar(g2 + vec2f(0.0, fine)).g - tex.hoar(g2 - vec2f(0.0, fine)).g);
      let film = smoothstep(0.0, 0.50, age + (f.b / max(f.a, 0.01) - 0.5) * 0.20) * keep;
      let rime = smoothstep(0.93 - 0.42 * u.grown, 1.02, inn + (noise(p * 0.05) - 0.5) * 0.14) * keep;                    // thickest along the edge
      c = mix(c, mix(vec3f(0.54, 0.69, 0.74), vec3f(0.735, 0.845, 0.88), u.shut) * (0.86 + 0.2 * grain), film * (0.20 + 0.68 * u.shut) + rime * 0.42 * (1.0 - 0.5 * u.shut));
      c = mix(c, ice(f, fs * 0.8, u.look) * (0.88 + 0.12 * u.shut), f.a * (0.20 + 0.45 * f.g) * max(film, rime));
      let texel = 1.0 / vec2f(${FROST.w * FROST.k}.0, ${FROST.h * FROST.k}.0);
      let at = p / vec2f(${FROST.w}.0, ${FROST.h}.0) + 0.5;
      let t = tex.frost(at);
      let slope = vec2f(tex.frost(at + vec2f(texel.x, 0.0)).g - tex.frost(at - vec2f(texel.x, 0.0)).g, tex.frost(at + vec2f(0.0, texel.y)).g - tex.frost(at - vec2f(0.0, texel.y)).g);
      // the ferns stand up from the film and throw a shadow on it
      let shaded = tex.frost(at + vec2f(-1.5, 1.9) / vec2f(${FROST.w}.0, ${FROST.h}.0)).a * 0.6 + tex.frost(at + vec2f(-3.2, 4.0) / vec2f(${FROST.w}.0, ${FROST.h}.0)).a * 0.4;
      c = mix(c, c * vec3f(0.40, 0.56, 0.62), shaded * (0.45 + 0.25 * u.shut) * smoothstep(-0.02, 0.2, u.grown - 1.0 + inn * inn));
      let old = smoothstep(-0.02, 0.35, u.grown - t.b / max(t.a, 0.01));
      var crust = ice(t, slope, u.look);
      crust *= 1.0 + 0.16 * u.shut;
      crust += vec3f(0.55, 0.26, 0.06) * exp(-length(p - LAMP) * 0.045) * (1.0 - t.g) * u.lit;   // the lamp shines through
      c = mix(c, crust, t.a * mix(0.50 + 0.40 * smoothstep(0.05, 0.6, t.g), 1.0, 0.45 * old + 0.3 * t.g));
      // the drop itself
      let on2 = smoothstep(0.5, -0.5, (length(bead) - 1.0) * 4.6) * u.wet;
      let nb = clamp(bead, vec2f(-1.0), vec2f(1.0));
      c = mix(c, mix(vec3f(0.02, 0.06, 0.07), vec3f(0.50, 0.66, 0.70), smoothstep(0.2, 1.0, dot(nb, vec2f(0.45, -0.88)))) + 0.9 * smoothstep(0.34, 0.12, length(nb - vec2f(-0.35, 0.42))), on2);
      // ---- where it broke: shells and splinters along the edge
      var bd = 1e9;
      for (var i = ${BROKEN[0]}; i <= ${BROKEN[1]}; i++) { bd = min(bd, sdSegment(h, V_pane[i], V_pane[i + 1])); }
      let turn = atan2(h.y - 215.0, h.x - 190.0);
      let shell = bd / (6.0 + 13.0 * noise(vec2f(turn * 8.0, 1.0)));
      let ring = 0.5 + 0.5 * sin(bd * mix(0.75, 1.5, noise(vec2f(turn * 5.0, 4.0))) + 9.0 * noise(h * 0.045));
      let splint = pow(noise(vec2f(turn * 90.0, bd * 0.05)), 3.0);
      let chip = mix(vec3f(0.13, 0.31, 0.29), vec3f(0.62, 0.84, 0.80), pow(ring, 4.0) * 0.55 * noise(h * 0.09 + 3.0) * 1.5 + 0.5 * splint) + 0.45 * smoothstep(0.80, 0.97, shell);
      c = mix(c, chip, smoothstep(1.02, 0.95, shell) * (0.80 - 0.45 * shell));
      // the edge is taken off all round and catches the light
      let lip = smoothstep(-2.4, -1.4, d);
      c = mix(c, vec3f(0.74, 0.90, 0.86) * (0.62 + 0.5 * noise(p * 0.12)), lip * 0.85);

      // ---- the ground side of the pane, thick and green
      let e = hit(h, -DEEP); let into = clamp(e.x, 0.0, 1.0);
      let broken = step(${f1(BROKEN[0] - 0.5)}, e.z) * step(e.z, ${f1(BROKEN[1] + 0.5)}); let foot = step(${f1(FOOT - 0.5)}, e.z) * step(e.z, ${f1(FOOT + 0.5)});
      let long = 0.6 * noise(vec2f(e.y * 0.07, into * 4.0 + e.z * 7.0)) + 0.4 * noise(vec2f(e.y * 0.45, into * 9.0));
      var side = mix(vec3f(0.47, 0.71, 0.65), vec3f(0.07, 0.25, 0.23), smoothstep(0.0, 0.42, into));
      side = mix(side, vec3f(0.27, 0.54, 0.48), smoothstep(0.55, 0.96, into)) * (0.66 + 0.66 * long);
      side = mix(side, mix(vec3f(0.05, 0.19, 0.18), vec3f(0.70, 0.92, 0.87), pow(noise(vec2f(e.y * 0.30 + into * 3.0, into * 2.0 + e.z)), 2.0)), broken * 0.75);
      // its foot is ground dull; the part of the song that has gone by has wetted it
      let gone = 1.0 - e.y / ${f1(Math.round(Math.hypot(PANE[9][0] - PANE[8][0], PANE[9][1] - PANE[8][1])))};
      let dull = vec3f(0.60, 0.74, 0.70) * (0.66 + 0.30 * noise(p * 2.9) + 0.22 * noise(rot(p, 0.8) * 1.6) + 0.08 * long) * (1.0 - 0.30 * into);
      let wet = mix(vec3f(0.025, 0.135, 0.128), vec3f(0.13, 0.42, 0.385), smoothstep(0.40, 1.0, into) * (0.5 + long)) + vec3f(0.80, 0.93, 0.90) * smoothstep(0.10, 0.03, abs(into - 0.27)) * (0.7 + 0.5 * long);
      side = mix(side, mix(dull, wet, smoothstep(0.0015, -0.0015, gone - u.progress)), foot);
      return vec4f(mix(side, c, on), max(on, whole));
    }`, { w: 420, h: 530, uniforms: { look: [0, 0], grown: 0, lit: 1, shut: 0, note: [noteAt[0], noteAt[1], noteW / 2 + 8, 18], run: [0, 0, 0, 0], wet: 0 }, textures: { frost: frost.texture, hoar: hoar.texture } });

  // ---- in the chorus it grows on, over the edge of the glass and out over the desk
  const out = along(22, (x, y, inn, i) => { const big = rnd(), tall = Math.abs(Math.cos(inn)) > 0.7 || (i >= BROKEN[0] && i <= BROKEN[1]); return { x: x + Math.cos(inn) * 3, y: y + Math.sin(inn) * 3, a: inn + Math.PI + (rnd() - 0.5) * 1.1, wide: tall ? 26 + 44 * big : 16 + 8 * big, step: 3.6 + 2.0 * big, late: -0.12 * big, max: tall ? 90 + 230 * big ** 1.3 : 40 }; });
  const reach = (x, y) => { let d = 1e9; PANE.forEach((a, i) => { const b = next(i), e = [b[0] - a[0], b[1] - a[1]], k = clamp(((x - a[0]) * e[0] + (y - a[1]) * e[1]) / (e[0] ** 2 + e[1] ** 2)); d = Math.min(d, Math.hypot(x - a[0] - e[0] * k, y - a[1] - e[1] * k)); }); return d / 250; };
  const wild = ferns({ w: 960, h: 540, rnd, seeds: out, free: (x, y) => outward(x, y) > 0.965 && Math.abs(x) < 446 && Math.abs(y) < 252, room: (x, y) => clamp((438 + 18 * Math.sin(y * 0.03) - Math.abs(x)) / 70) ** 0.7 * clamp((247 + 5 * Math.sin(x * 0.07) - Math.abs(y)) / 46) ** 0.7, when: reach });
  const wildBorn = wild.map((n) => n[0]), overgrown = marks(wild, 960, 540, 2);
  const count = (list, v) => { let a = 0, b = list.length; while (a < b) { const c = (a + b) >> 1; if (list[c] <= v) a = c + 1; else b = c; } return a; };
  const spill = kit.shade(flat, ICE + `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let t = tex.frost(uv); let e = vec2f(1.0 / 1920.0, 1.0 / 1080.0);
      let slope = vec2f(tex.frost(uv + vec2f(e.x, 0.0)).g - tex.frost(uv - vec2f(e.x, 0.0)).g, tex.frost(uv + vec2f(0.0, e.y)).g - tex.frost(uv - vec2f(0.0, e.y)).g);
      let left = u.upto - t.b / max(t.a, 0.01) + (noise(p * 0.5) - 0.5) * 0.05;   // what melts goes from the tips
      return vec4f(ice(t, slope, u.look), smoothstep(0.02, 0.60, t.a) * (0.66 + 0.34 * smoothstep(0.05, 0.4, t.g)) * smoothstep(-0.03, 0.03, left));
    }`, { uniforms: { look: [0, 0], upto: 2 }, textures: { frost: overgrown.texture } });

  // ---- snow in front of the pane, over the desk
  const flake = kit.canvas(32, 32, (g) => { // a few crystals that caught on each other
    for (let i = 0; i < 16; i++) { const h = (n) => kit.hash(i * 3.7 + n), a = h(1) * 7, r = 9 * h(2) ** 0.8, x = 16 + Math.cos(a) * r, y = 16 + Math.sin(a) * r * 0.8, s = 2 + 3.4 * h(3), c = g.createRadialGradient(x - 0.8, y - 1, 0.2, x, y, s); c.addColorStop(0, "rgba(255,255,255,1)"); c.addColorStop(0.55, "rgba(222,235,240,0.85)"); c.addColorStop(1, "rgba(150,178,188,0)"); g.fillStyle = c; g.beginPath(); g.arc(x, y, s, 0, 7); g.fill(); }
  }, 2);
  let snow = 0;
  const falling = kit.particles(flat, 170, { shape: flake }, (p, i, m, first) => {
    if (first) { p.near = kit.hash(i + 0.3) ** 2; p.x = (kit.hash(i) - 0.5) * 900; p.y = (kit.hash(i + 0.7) - 0.5) * 520; p.size = 3.5 + 9 * p.near; p.spin = kit.hash(i + 0.1) - 0.5; }
    if (p.y < -262) { p.y = 262; p.x = (kit.hash(i + Math.floor(m.now)) - 0.5) * 900; }
    p.vy = -(26 + 44 * p.near); p.vx = Math.sin(m.now * 0.7 + p.seed * 9) * 11 - 5;
    p.alpha = clamp(snow * 170 - i) * clamp((448 - Math.abs(p.x)) / 40) * clamp((250 - Math.abs(p.y)) / 40) * clamp(Math.hypot(Math.max(0, Math.abs(p.x - noteAt[0]) - noteW / 2), Math.max(0, Math.abs(p.y - noteAt[1]) - 16)) / 12) * (0.95 - 0.25 * p.near);
  });

  // ---- the words. Someone breathes on the glass and writes with a fingertip; it dries before anybody has read it.
  // a text nobody sees, at a quarter of the size, says where each letter goes
  const ruler = kit.text(front, " ", { font: "hand", size: WORDS.size / 4, weight: 600, spacing: 0.05, max: WORDS.max / 4, lineHeight: 1.36 });
  ruler.visible = false;
  const HAND = '"Klee", "HanziPen SC", "ThreeTunes Hand", "Hiragino Mincho ProN", serif', N = 12;
  let page = { chars: [], half: [190, 30], k: 1 };
  const strokes = (g, k) => { for (const c of page.chars) { g.save(); g.translate((WORDS.w / 2 + c.x) * k, (WORDS.h / 2 - c.y) * k); g.rotate(c.rot); g.font = `600 ${c.size * k}px ${HAND}`; g.lineWidth = 2.9 * k * page.k; g.fillText(c.c, 0, c.size * k * 0.37); g.strokeText(c.c, 0, c.size * k * 0.37); g.restore(); } };
  const pen = (g, w, h) => { g.fillStyle = "#000"; g.fillRect(0, 0, w, h); g.textAlign = "center"; g.textBaseline = "alphabetic"; g.lineJoin = g.lineCap = "round"; g.fillStyle = g.strokeStyle = "#f00"; };
  // red: the letters; green: when in the line each of them is sung, running across it
  const sheet = kit.canvas(WORDS.w, WORDS.h, (g, w, h) => {
    pen(g, w, h);
    for (const c of page.chars) {
      const x = w / 2 + c.x - c.w / 2 - 1.5, y = h / 2 - c.y - c.high / 2, ramp = g.createLinearGradient(x, 0, x + c.w + 3, 0);
      ramp.addColorStop(0, `rgb(0,${Math.round(c.from * 255)},0)`); ramp.addColorStop(1, `rgb(0,${Math.round(c.to * 255)},0)`);
      g.fillStyle = ramp; g.fillRect(x, y, c.w + 3, c.high);
    }
    g.fillStyle = "#f00"; g.globalCompositeOperation = "lighter";
    strokes(g, 1);
  });
  sheet.colorSpace = THREE.NoColorSpace;
  // a small copy tells where the lowest ink is: water gathers there and runs down
  let ink = null;
  const probe = kit.canvas(WORDS.w / 4, WORDS.h / 4, (g, w, h) => { pen(g, w, h); strokes(g, 0.25); ink = g.getImageData(0, 0, w, h); }, 1);
  probe.redraw(); probe.redraw();   // a canvas that has been read a few times is kept where reading is quick
  const beads = kit.keep(new THREE.DataTexture(new Uint16Array(N * 4), N, 1, THREE.RGBAFormat, THREE.HalfFloatType));
  beads.minFilter = beads.magFilter = THREE.LinearFilter;
  const drops = Array.from({ length: N }, () => ({ x: 0, y: 0, at: 9, len: 0, loud: 0, r: 0 }));
  const write = (l) => {
    ruler.set(l.text); ruler.visible = false;
    const wide = ruler.w * 4, tall = ruler.h * 4, k = Math.min(1, 764 / wide, 172 / tall), whole = Math.max(0.1, l.end - l.start), high = WORDS.size * 1.36 * k;
    let at = -1;
    page = { k, half: l.chars.length ? [wide * k / 2, tall * k / 2] : [150, 24], chars: [] };
    if (l.chars.length) ruler.chars.forEach((c, i) => {
      do at++; while (at < l.chars.length - 1 && l.chars[at].c !== c.c);
      const s = l.chars[Math.min(at, l.chars.length - 1)], h = (n) => kit.hash(l.i * 37 + i * 3.1 + n) - 0.5;
      page.chars.push({ c: c.c, x: c.home.x * 4 * k + h(1) * 1.6, y: c.home.y * 4 * k + h(2) * 3, w: c.w * 4 * k, high, rot: h(3) * 0.07, size: WORDS.size * k * (1 + h(4) * 0.07), from: 0.02 + 0.94 * (s.start - l.start) / whole, to: 0.02 + 0.94 * (s.end - l.start) / whole });
    });
    sheet.redraw(); probe.redraw();
    const { width: w, height: h, data } = ink, span = page.half[0] * 2;
    drops.forEach((d, i) => {
      const x0 = Math.floor((WORDS.w / 2 - page.half[0] + (span * (i + 0.12)) / N) / 4), x1 = Math.floor(x0 + (span / N) * 0.19);
      let best = -1, bx = 0;
      for (let y = h - 1; y >= 0 && best < 0; y--) for (let x = x0; x <= x1; x++) if (data[(y * w + x) * 4] > 130) { best = y; bx = x; break; }
      if (!l.chars.length) { best = h * (0.4 + 0.2 * kit.hash(l.i * 3 + i)); bx = x0; }
      d.r = best < 0 || kit.hash(l.i * 11 + i) < 0.2 ? 0 : 3.7 + 1.5 * kit.hash(l.i * 5 + i * 3);
      d.x = bx * 4 + 2 - WORDS.w / 2; d.y = WORDS.h / 2 - best * 4 - 1;
      const c = page.chars.length && page.chars.reduce((a, b) => (Math.abs(b.x - d.x) + Math.abs(b.y - d.y) * 0.7 < Math.abs(a.x - d.x) + Math.abs(a.y - d.y) * 0.7 ? b : a), page.chars[0]);
      d.at = l.start + (c ? c.to : 0) * whole;
    });
  };
  // when each line is breathed, and when it dries: as much time as the song leaves
  const plan = lines.map((l, i) => {
    const before = l.start - (lines[i - 1]?.end ?? -20), after = (lines[i + 1]?.start ?? end + 20) - l.end, stays = after < 0.9;
    return { l, from: l.start - (before < 0.9 ? 0.25 : Math.min(1.25, before * 0.40)), joined: before < 0.9, stays, dry: l.end + Math.min(1.1, after * 0.14), takes: Math.min(2.6, after * 0.42) };
  });
  const breathAt = (t) => {
    let i = -1;
    while (i + 1 < plan.length && plan[i + 1].from <= t) i++;
    if (i < 0) return null;
    const p = plan[i], lead = p.l.start - p.from;
    return { ...p, i, spread: p.joined ? 1 : ease.out((t - p.from) / (lead * 0.95)), dry: p.stays ? 0 : (t - p.dry) / p.takes, ink: clamp((t - p.from) / lead * (p.joined ? 1 : 1.7) - (p.joined ? 0 : 0.55)), sung: 0.02 + 0.94 * (t - p.l.start) / Math.max(0.1, p.l.end - p.l.start), next: plan[i + 1] };
  };
  const BOX = { w: 920, h: 350, dy: -45 };
  const breath = kit.shade(front, WATER + MIST + `
    fn paint(p0: vec2f, uv: vec2f) -> vec4f {
      let p = p0 + vec2f(0.0, ${f1(BOX.dy)});                       // from the middle of the words
      let q = p / (u.words + vec2f(116.0, 42.0));
      let r = pow(pow(abs(q.x), 2.7) + pow(abs(q.y), 2.2), 0.42);
      let lobes = fbm(p * vec2f(0.011, 0.017) + u.seed * 5.3, 3) - 0.5;
      var th = 1.0 - r + lobes * 1.05 + 0.02 - 0.012 * max(0.0, abs(p.y) - u.words.y - 44.0);
      th = smax(th, 0.36 - sdBox(p, u.words + vec2f(2.0, -4.0), 30.0) / 100.0, 0.25);   // enough of it wherever there is a letter
      // it comes as a round puff that widens, and dries from the rim inwards and in patches
      let far = length(p * vec2f(1.0, 1.5)) / (u.words.x + 116.0);
      th = min(th, (u.spread * 1.35 - far) * 1.8 + lobes * 0.9 * (1.0 - u.spread));
      th -= u.dry * (0.35 + 0.75 * far + 0.95 * fbm(p * 0.026 + u.seed, 2) + 0.35 * r);
      var o = vec4f(0.0);
      if (th > -0.30) { o = mist(p, th, u.seed); }
      o = vec4f(mix(o.rgb, vec3f(0.935, 0.966, 0.973), smoothstep(26.0, -4.0, sdBox(p, u.words + vec2f(2.0, 0.0), 12.0)) * 0.75), o.a);
      // ---- the letters: wiped with a wet finger, a small ridge of water left along each stroke
      let jag = vec2f(noise(p * 0.21) - 0.5, noise(p * 0.21 + 8.0) - 0.5) * 0.7;
      let at = (p + jag) / vec2f(${WORDS.w}.0, ${WORDS.h}.0) + 0.5; let e = vec2f(1.1 / ${WORDS.w}.0, 1.1 / ${WORDS.h}.0);
      let t = tex.words(at).rg;
      let letter = smoothstep(0.30, 0.70, t.r);
      let near = tex.words(at, 2.3).r;
      let hill = vec2f(tex.words(at - vec2f(e.x, 0.0), 1.8).r - tex.words(at + vec2f(e.x, 0.0), 1.8).r, tex.words(at - vec2f(0.0, e.y), 1.8).r - tex.words(at + vec2f(0.0, e.y), 1.8).r);
      let lean = dot(hill, vec2f(-0.6, 0.8));                       // over 0 where the ground falls away from the light
      let there = smoothstep(t.g * 0.72, t.g * 0.72 + 0.28, u.ink);
      let sung = smoothstep(t.g - 0.012, t.g + 0.022, u.sung);
      let ridge = smoothstep(0.03, 0.30, near) * (1.0 - letter) * there * o.a;
      var c = o.rgb;
      c = mix(c, c * mix(0.90, 0.80, sung), ridge * 0.6);
      c += (vec3f(1.0) - c) * clamp(lean * 2.2, 0.0, 1.0) * ridge * mix(0.5, 1.0, sung) - vec3f(0.24, 0.17, 0.15) * clamp(-lean * 1.2, 0.0, 1.0) * ridge * mix(0.3, 0.8, sung);
      let rub = 0.5 * noise(vec2f(p.x * 0.5, p.y * 0.5) + u.seed) + 0.5 * noise(p * 1.4);
      let pale = mix(vec3f(0.47, 0.605, 0.66), vec3f(0.56, 0.69, 0.735), rub);
      let lees = dew(p, 3.4, 0.0, 9.0);                             // small drops the finger has left behind
      let dusk = smoothstep(0.45, 0.85, noise(p * vec2f(0.06, 0.045) + u.seed));
      var deep = mix(vec3f(0.022, 0.082, 0.102), vec3f(0.060, 0.165, 0.190), dusk) * (0.86 + 0.28 * rub);
      deep = mix(deep, vec3f(0.40, 0.55, 0.60), lees.a * step(0.72, noise(p * 0.21 + 3.0)) * 0.7);
      deep += vec3f(0.42, 0.55, 0.58) * clamp(-lean * 2.0 - 0.10, 0.0, 1.0) * smoothstep(0.98, 0.62, near);
      c = mix(c, mix(pale, deep, sung), letter * there);
      o = vec4f(c, o.a);
      // ---- it gathers under the strokes and runs down
      for (var i = 0; i < ${N}; i++) {
        let b = tex.beads(vec2f((f32(i) + 0.5) / ${N}.0, 0.5));
        let y = b.y - p.y;
        if (b.w < 0.1 || b.z < 0.5 || abs(p.x - b.x) > 11.0 || y < 0.0 || y > b.z + 9.0) { continue; }
        let k = f32(i) * 5.0 + u.seed;
        let cx = p.x - b.x - (noise(vec2f(y * 0.055, k)) - 0.5) * 5.0 * smoothstep(0.0, 16.0, y);
        let cz = p.x - b.x - (noise(vec2f(b.z * 0.055, k)) - 0.5) * 5.0 * smoothstep(0.0, 16.0, b.z);
        let wide = mix(1.5, 0.5 * b.w, pow(clamp(y / b.z, 0.0, 1.0), 2.0)) * (0.8 + 0.4 * noise(vec2f(y * 0.16, k + 3.0)));
        let nt = vec2f(cx / wide, 0.0); let nd = vec2f(cz, (b.z - y) * select(0.62, 1.0, y > b.z)) / b.w;
        let trail = smoothstep(wide + 0.45, wide - 0.45, abs(cx)) * step(y, b.z) * smoothstep(0.0, 3.0, y);
        let drop = smoothstep(1.0 + 0.45 / b.w, 1.0 - 0.45 / b.w, length(nd));
        o = over(o, vec4f(mix(vec3f(0.09, 0.21, 0.24), vec3f(0.74, 0.86, 0.89), smoothstep(-0.1, 0.9, nt.x)) + 0.5 * smoothstep(0.35, 0.1, abs(nt.x + 0.5)), trail * 0.9));
        o = over(o, vec4f(water(clamp(nd, vec2f(-1.0), vec2f(1.0))), drop));
      }
      return o;
    }`, { w: BOX.w, h: BOX.h, y: WORDS.y + BOX.dy, uniforms: { words: [200, 30], spread: 1, dry: 0, ink: 0, sung: 0, seed: 0 }, textures: { words: sheet, beads } });

  // ---- a breath that stays, with the play sign wiped into it
  const sign = kit.shade(front, WATER + MIST + `
    fn paint(p0: vec2f, uv: vec2f) -> vec4f {
      let p = p0 / (1.06 + 0.10 * u.over);
      let lobes = fbm(p * 0.05 + 3.0, 2) - 0.5;
      let o = mist(p, 1.02 - length(p * vec2f(0.94, 1.04)) / 31.0 + lobes * 0.55, 2.0);
      let j = p + (vec2f(noise(p * 0.16), noise(p * 0.16 + 5.0)) - 0.5) * 1.1;
      // two strokes of a finger, or a triangle rubbed clear
      let bars = min(sdSegment(j, vec2f(-6.3, -8.6), vec2f(-6.7, 8.8)), sdSegment(j, vec2f(6.6, -8.8), vec2f(6.2, 8.4))) - 3.5;
      let k = j - vec2f(-1.6, 0.0);
      let tri = max(-k.x - 7.0, max(dot(k, vec2f(0.52, 0.854)) - 6.6, dot(k, vec2f(0.52, -0.854)) - 6.6)) - 1.4;
      let d = mix(tri, bars, u.on);
      let a = smoothstep(0.7, -0.7, d); let ridge = smoothstep(3.4, 0.6, d) * (1.0 - a);
      let lit = dot(normalize(p + vec2f(0.001)), vec2f(-0.6, 0.8));
      var c = mix(o.rgb, o.rgb * 0.70, ridge * 0.7) + vec3f(0.5) * ridge * clamp(-lit, 0.0, 1.0) * 0.6;
      c = mix(c, mix(vec3f(0.018, 0.070, 0.088), vec3f(0.045, 0.125, 0.145), noise(p * vec2f(0.8, 0.12))), a);
      return vec4f(c, o.a);
    }`, { w: 92, h: 92, x: PLAY.x, y: PLAY.y, uniforms: { on: 0, over: 0 } });

  // ---- the drop that rides along the foot of the pane
  const rider = kit.shade(front, WATER + `
    fn paint(p0: vec2f, uv: vec2f) -> vec4f {
      let p = p0 / (1.0 + 0.16 * u.over) + vec2f(0.0, -2.0);
      let neck = smoothstep(-2.0, 13.0, p.y);
      let n = vec2f(p.x / mix(7.4, 3.2, neck), select(p.y / 7.8, p.y / 14.0, p.y > 0.0));
      let d = length(n) - 1.0;
      return vec4f(water(n / max(1.0, length(n))), smoothstep(0.08, -0.08, d));
    }`, { w: 44, h: 48, uniforms: { over: 0 } });
  const A = PANE[9], B = PANE[8], footAt = (p) => [kit.lerp(A[0] + 4, B[0] + 4, p), kit.lerp(A[1], B[1], p) + DEEP[1] - 2];

  kit.controls({ play: PLAY, seek: { from: footAt(0), to: footAt(1), reach: 15 } });
  kit.post({ shadow: 0.36 });

  const look = [0, 0], half = THREE.DataUtils.toHalfFloat;
  let written = -1, over = 0, seek = 0, on = 0, cycle = -1, run = null;
  return {
    frame(m) {
      // ---- the frost has grown as far as the song has come, and closes with its last note
      const p = clamp(m.t / (end - 1.2)), k = Math.min(needles.length, Math.floor(needles.length * (0.19 + 0.81 * p)));
      frost.show(k);
      look[0] = kit.follow(look[0], m.pointer.inside ? m.pointer.x / 300 : 0, 0.25, m.dt); look[1] = kit.follow(look[1], m.pointer.inside ? m.pointer.y / 270 : 0, 0.25, m.dt);
      glass.set({ look, grown: (born[k - 1] ?? 0) + 0.9 * clamp((p - 0.95) / 0.05), lit: 1 - clamp((p - 0.97) / 0.03), shut: ease.smooth((p - 0.95) / 0.05) });

      const b = beyond(m.t);
      spill.visible = b.far > 0 && b.gone < 1; snow = b.snow; falling.mesh.visible = snow > 0;
      if (spill.visible) { overgrown.show(count(wildBorn, b.far)); spill.set({ look, upto: b.gone > 0 ? b.far * (1 - b.gone * 1.1) : 2 }); }

      // ---- in the clear glass a drop runs down now and then, until it comes to the frost
      const c = Math.floor(m.t / 9);
      if (c !== cycle) {
        cycle = c; const x = LIGHT[0] + (kit.hash(c + 0.9) < 0.3 ? -48 - 26 * kit.hash(c) : 48 + 105 * kit.hash(c)), clean = (y) => within(x, y) && outward(x, y) < 0.94 && 1 - outward(x, y) ** 2 > (born[k - 1] ?? 0) + 0.04;
        let y0 = 200, y1; while (y0 > -120 && !clean(y0)) y0 -= 4; y1 = y0; while (y1 > -130 && clean(y1 - 4)) y1 -= 4;
        run = y0 - y1 > 50 && p < 0.85 ? { x, y0, y1, seed: kit.hash(c + 0.5) * 40, at: 0.5 + 2 * kit.hash(c + 0.2) } : null;
      }
      if (run) { const a = clamp((m.t - cycle * 9 - run.at) / 4.6), go = a + 0.05 * Math.sin(a * 19) * (1 - a) * a * 4; glass.set({ run: [run.x, kit.lerp(run.y0, run.y1, clamp(go) ** 1.4), run.y0 + 10 - 120 * clamp((m.t - cycle * 9 - 6) / 2.5), run.seed], wet: clamp(a * 12) * clamp((9 - m.t + cycle * 9) / 1.2) }); }
      else glass.set({ wet: 0 });

      // ---- the words
      const w = breathAt(m.t);
      breath.visible = !!w && w.dry < 1;
      if (breath.visible) {
        if (w.i !== written) { written = w.i; write(w.l); for (const d of drops) d.len = 0; }
        breath.set({ words: page.half.map((v, i) => (i ? v : Math.max(186, v))), spread: w.spread, dry: ease.smooth(w.dry), ink: w.next && w.stays ? w.ink * clamp((w.next.from - m.t) / 0.12) : w.ink, sung: w.sung, seed: (w.i * 7) % 23 });
        const data = beads.image.data;
        drops.forEach((d, i) => {
          const loud = clamp(m.spectrum[2 + Math.floor((i / N) * 22)] * 1.15), room = Math.min(108, d.y + WORDS.y + 150);
          d.loud = kit.follow(d.loud, loud, loud > d.loud ? 0.07 : 0.5, m.dt);
          const long = d.r ? clamp((m.t - d.at) / 1.4) * room * (0.14 + 0.86 * d.loud * (0.7 + 0.3 * kit.hash(i + 0.4))) * (1 - clamp(w.dry * 1.3)) : 0;
          d.len = Math.min(room, kit.follow(d.len, long, long > d.len ? 0.10 : 0.45, m.dt));
          data[i * 4] = half(d.x); data[i * 4 + 1] = half(d.y); data[i * 4 + 2] = half(d.len); data[i * 4 + 3] = half(d.r * (0.8 + 0.3 * d.loud) * clamp(d.len / 5) * clamp(1.15 - w.dry * 2.2));
        });
        beads.needsUpdate = true;
      }

      // ---- the controls
      over = kit.follow(over, m.hover === "play" ? 1 : 0, 0.08, m.dt); seek = kit.follow(seek, m.hover === "seek" ? 1 : 0, 0.08, m.dt);
      on = m.playing ? 1 : 0;
      sign.set({ on, over }); rider.set({ over: seek });
      const [x, y] = footAt(m.p); rider.position.set(x, y, 0);
      const says = m.pointer.inside ? `${kit.time(m.t)} / ${kit.time(m.duration)}` : song.artist || " ";
      if (says !== note) { note = says; artist.set(says); artist.scale.setScalar(Math.min(1, 196 / artist.w)); artist.position.set(NOTE.x + Math.min(196, artist.w) / 2, NOTE.y - 11, 0); }
    },
  };
}
