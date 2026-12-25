// Draws the app's icon, macos/icon.png:   node tools/icon.ts [--size 1024] [--out file.png]
// The web page's is the same, smaller:             node tools/icon.ts --size 256 --out web/art/icon.png
// A record with three tunes on it, under three lamps, and on its label the number of the side that records do not
// have. Grooves reflect like a fan of narrow mirrors that all lean towards or away from the middle, so each lamp
// becomes a streak across the disc; that is computed here, ray by ray. The rest is arithmetic too: no pictures, no fonts.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { crc32, deflateSync } from "node:zlib";

const argv = process.argv.slice(2), opt = (n: string, d: string) => { const i = argv.indexOf("--" + n); return i < 0 ? d : argv[i + 1]; };
const SIZE = +opt("size", "1024"), OUT = opt("out", join(import.meta.dirname, "../macos/icon.png")), GRID = +opt("grid", "4");
type V = [number, number, number];
const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V): V => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix = (a: V, b: V, k: number): V => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const step = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const rgb = (hex: string): V => [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }) as V;
const noise = (i: number) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const wave = (x: number) => { const i = Math.floor(x), f = x - i; return noise(i) + (noise(i + 1) - noise(i)) * f * f * (3 - 2 * f); };

// The lamps: long boxes of light around the disc. `at` where they hang (degrees around, degrees up), `wide` and `tall` half their size.
const LAMPS = [
  { at: [135, 40], wide: 2.5, tall: 34, color: rgb("#fff1dc"), power: 54 },
  { at: [30, 38], wide: 2.5, tall: 34, color: rgb("#ffa21f"), power: 58 },
  { at: [-14, 38], wide: 2.5, tall: 34, color: rgb("#0fc4a6"), power: 58 },
].map((l) => ({ ...l, around: (l.at[0] * Math.PI) / 180, up: (l.at[1] * Math.PI) / 180, wide: (l.wide * Math.PI) / 180, tall: (l.tall * Math.PI) / 180 }));
const room = (d: V): V => {
  let c: V = d[2] > 0 ? mix([0.03, 0.028, 0.026], [0.10, 0.097, 0.094], d[2]) : [0.02, 0.02, 0.02];
  const up = Math.asin(Math.max(-1, Math.min(1, d[2]))), around = Math.atan2(d[1], d[0]);
  for (const l of LAMPS) { let a = Math.abs(around - l.around); if (a > Math.PI) a = 2 * Math.PI - a; const k = (1 - step(l.wide * 0.7, l.wide * 1.25, a * Math.cos(up))) * (1 - step(l.tall * 0.8, l.tall * 1.1, Math.abs(up - l.up))); if (k > 0) c = add(c, l.color, k * l.power); }
  return c;
};

// The disc, radius 1, in the plane z = 0. Three tunes, two smooth bands between them.
const LABEL = 0.36, TUNES = [[0.455, 0.6], [0.625, 0.775], [0.8, 0.955]];
const eye: V = [0.12, -1.62, 1.62], aim: V = [0.1, 0.13, 0], fov = 0.36;
const F = unit(add(aim, eye, -1)), R = unit(cross(F, [0, 0, 1])), U = cross(R, F);

const fresnel = (c: number) => 0.045 + 0.955 * (1 - Math.max(0, c)) ** 5;
const mirror = (d: V, n: V): V => add(d, n, -2 * dot(d, n));
/** How far a point is from the stroke of a 3: two bowls, open to the left. */
const three = (x: number, y: number) => {
  const bowl = (cy: number, r: number, from: number, to: number) => { let a = Math.atan2(y - cy, x); if (a < from) a += 2 * Math.PI; if (a > from + 2 * Math.PI) a -= 2 * Math.PI; if (a <= to) return Math.abs(Math.hypot(x, y - cy) - r); return Math.min(...[from, to].map((e) => Math.hypot(x - r * Math.cos(e), y - cy - r * Math.sin(e)))); };
  return Math.min(bowl(0.088, 0.075, -Math.PI / 2, Math.PI * 0.86), bowl(-0.075, 0.088, -Math.PI * 0.86, Math.PI / 2));
};
const PAPER = rgb("#e9482b"), INK = rgb("#fff4e2");

function disc(x: number, y: number, d: V): V {
  const r = Math.hypot(x, y), out: V = [x / r, y / r, 0];
  if (r < LABEL) {
    if (r < 0.017) return [0.004, 0.004, 0.004];
    const ring = Math.abs(r - LABEL * 0.93) < 0.0035, t = three(x + 0.012, y), ink = Math.max(1 - step(0.0235, 0.026, t), ring ? 0.85 : 0);
    const lit = 0.62 + 0.42 * step(-0.4, 0.4, x * -0.55 + y * 0.83), sheen = room(mirror(d, unit([out[0] * 0.05, out[1] * 0.05, 1])));
    const paper = mix(PAPER, INK, ink * step(0.026, 0.03, r)), c = add([paper[0] * lit, paper[1] * lit, paper[2] * lit], sheen, 0.004);
    return mix(c, [c[0] * 0.45, c[1] * 0.45, c[2] * 0.45], step(LABEL - 0.012, LABEL, r));
  }
  const inTune = TUNES.reduce((k, [a, b]) => Math.max(k, step(a, a + 0.006, r) * (1 - step(b - 0.006, b, r))), 0);
  // how loud the tune is here: loud grooves lean further, and no two are alike
  const loud = inTune * (0.55 + 0.45 * wave(r * 70)) * (0.72 + 0.56 * wave(r * 420 + Math.sin(Math.atan2(y, x) * 2) * 0.4));
  const lean = 0.05 + 0.80 * loud, N = 28; let sum: V = [0, 0, 0], all = 0;
  for (let i = 0; i < N; i++) {
    const u = ((i + 0.5) / N) * 2 - 1, a = u * lean, w = 0.35 + 0.65 * Math.abs(u), n: V = [out[0] * Math.sin(a), out[1] * Math.sin(a), Math.cos(a)], see = -dot(d, n); if (see <= 0) continue;
    const c = room(mirror(d, n)), f = fresnel(see) * w; sum = add(sum, c, f); all += w;
  }
  const shade = (0.72 + 0.28 * wave(r * 420 + 9)) * (0.3 + 0.7 * inTune);
  return add([0.0075, 0.0072, 0.007], sum, shade / (all || 1));
}
/** The table: warm and pale, darker under the disc's edge. */
const table = (x: number, y: number): V => { const r = Math.hypot(x + 0.03, y + 0.04), k = 0.30 + 0.70 * step(0.98, 1.32, r); return mix([0, 0, 0], rgb("#f0e6d4"), k); };
const film = (v: number) => { const x = Math.max(0, v) * 1.05; return (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14); };

// Apple's shape for icons: 824 of 1024, corners that begin gently, and a soft shadow below.
const HALF = 412 / 1024, CORNER = 0.245, squircle = (x: number, y: number) => { const u = Math.max(0, Math.abs(x) - HALF + CORNER), v = Math.max(0, Math.abs(y) - HALF + CORNER); return u && v ? (u ** 2.75 + v ** 2.75) ** (1 / 2.75) - CORNER : Math.max(Math.abs(x), Math.abs(y)) - HALF; };
const px = Buffer.alloc(SIZE * SIZE * 4), one = 1 / SIZE;
for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
  let c: V = [0, 0, 0], cover = 0;
  for (let s = 0; s < GRID * GRID; s++) {
    const x = (i + ((s % GRID) + 0.5) / GRID) / SIZE - 0.5, y = 0.5 - (j + (Math.floor(s / GRID) + 0.5) / GRID) / SIZE, e = squircle(x, y); if (e > 0) continue;
    const d = unit(add(add(F, R, (x / HALF) * fov), U, (y / HALF) * fov)), t = -eye[2] / d[2], X = eye[0] + d[0] * t, Y = eye[1] + d[1] * t;
    let p = Math.hypot(X, Y) < 1 ? disc(X, Y, d) : table(X, Y);
    const rim = step(-0.0045, 0, e) * (0.10 + 0.25 * step(-HALF, HALF, y)); p = mix(p, [1, 1, 1], rim); // the edge catches light
    c = add(c, p); cover++;
  }
  const n = GRID * GRID, a = cover / n, o = (j * SIZE + i) * 4, drop = 0.24 * Math.exp(-((Math.max(0, squircle((i + 0.5) * one - 0.5, 0.5 - (j + 0.5) * one + 0.009)) / 0.016) ** 2)) * (1 - a), A = a + drop;
  for (let k = 0; k < 3; k++) { const v = cover ? film(c[k] / cover) : 0, sr = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.min(1, v) ** (1 / 2.4) - 0.055; px[o + k] = Math.round(255 * Math.min(1, A ? (sr * a) / A : 0)); }
  px[o + 3] = Math.round(255 * A);
}
const chunk = (name: string, data: Buffer) => { const b = Buffer.concat([Buffer.from(name), data]), h = Buffer.alloc(4), e = Buffer.alloc(4); h.writeUInt32BE(data.length); e.writeUInt32BE(crc32(b)); return Buffer.concat([h, b, e]); };
const head = Buffer.alloc(13); head.writeUInt32BE(SIZE); head.writeUInt32BE(SIZE, 4); head.set([8, 6, 0, 0, 0], 8);
const rows = Buffer.concat(Array.from({ length: SIZE }, (_, j) => Buffer.concat([Buffer.from([0]), px.subarray(j * SIZE * 4, (j + 1) * SIZE * 4)])));
const file = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(rows, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
writeFileSync(OUT, file); console.log(OUT);
