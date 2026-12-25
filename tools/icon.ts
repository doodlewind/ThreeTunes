// Draws the app's icon, macos/icon.png:   node tools/icon.ts [--size 1024] [--out file.png]
// The web page's is the same, smaller:             node tools/icon.ts --size 256 --out web/art/icon.png
// ThreeRT's mark as a record that turns. The mark (engine/brand/mark.ts) is three.js's triangle and the closed path of
// light inside it, which bounces three times. Around such a triangle go two circles: one through its corners, the edge
// of the record, and one through the three bounces, the edge of the label of a single. So nothing is put on top of
// anything. And when the mark moves, its bounces slide along the edges and the path leaves afterimages, as at the end
// of threert.dev: here it has just come round, and what is left of the turn still hangs over the grooves.
// Grooves reflect like a fan of narrow mirrors that lean towards or away from the middle, so a lamp becomes a streak
// across them; that is computed here, ray by ray. The rest is arithmetic too: no pictures, no fonts.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { crc32, deflateSync } from "node:zlib";
import { still } from "../engine/brand/draw.ts";
import { COLOR, inscribed, lightAxis, MARK, middle, pathOf, type Point, type Triangle } from "../engine/brand/mark.ts";

const argv = process.argv.slice(2), opt = (n: string, d: string) => { const i = argv.indexOf("--" + n); return i < 0 ? d : argv[i + 1]; };
const SIZE = +opt("size", "1024"), OUT = opt("out", join(import.meta.dirname, "../macos/icon.png")), GRID = +opt("grid", "4");
type V = [number, number, number]; type P = [number, number];
const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], times = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
const unit = (a: V): V => times(a, 1 / Math.hypot(...a)), mirror = (d: V, n: V): V => add(d, n, -2 * dot(d, n));
const mix = (a: V, b: V, k: number): V => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const clamp = (x: number) => Math.max(0, Math.min(1, x)), step = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const rgb = (hex: string): V => [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }) as V;
const noise = (i: number) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const wave = (x: number) => { const i = Math.floor(x), f = x - i; return noise(i) + (noise(i + 1) - noise(i)) * f * f * (3 - 2 * f); };
const film = (c: V): V => c.map((v) => { const x = Math.max(0, v) * 1.05; return (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14); }) as V;

// ---- The mark, about its middle, its corners at 1, y upwards
const RAD = Math.PI / 180, [MX, MY] = middle(MARK.mesh), R = Math.hypot(MARK.mesh[0][0] - MX, MARK.mesh[0][1] - MY);
const here = ([x, y]: Point): P => [(x - MX) / R, (MY - y) / R], shape = (t: Triangle) => t.map(here);
const LINE = 2.7 / 2 / R, RAY = 2.9 / 2 / R, THIN = 0.85 / 2 / R; // the mesh, the path, an afterimage
const MESH = shape(MARK.mesh), REST = shape(pathOf(MARK.mesh));
// Near the end of its turn, as ThreeRT draws it in a picture that cannot move.
const TURN = still(), PATH = shape(inscribed(MARK.mesh, TURN.u)), TRAIL = TURN.ghosts.map((g) => ({ line: shape(inscribed(MARK.mesh, g.u)), k: g.opacity }));
const BONE = rgb(COLOR.bone), EMBER = [COLOR.ember, COLOR.tungsten, COLOR.filament].map(rgb);
/** How far from the triangle's line. */
const from = (x: number, y: number, T: P[]) => {
  let near = 9;
  T.forEach(([ax, ay], i) => { const [bx, by] = T[(i + 1) % 3], dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)); near = Math.min(near, Math.hypot(x - ax - dx * t, y - ay - dy * t)); });
  return near;
};
/** The light of the path: from one bounce to the next it goes from ember to white. */
const [FROM, TO] = lightAxis(MARK.mesh).map(here), ALONG = [TO[0] - FROM[0], TO[1] - FROM[1]];
const light = (x: number, y: number): V => { const t = clamp(((x - FROM[0]) * ALONG[0] + (y - FROM[1]) * ALONG[1]) / (ALONG[0] ** 2 + ALONG[1] ** 2)); return t < 0.5 ? mix(EMBER[0], EMBER[1], t * 2) : mix(EMBER[1], EMBER[2], t * 2 - 1); };

// ---- The record: three tunes, smooth bands between them
const LABEL = 0.5 + RAY + 0.02, EDGE = 1 + LINE + 0.025, TUNES = [[0.6, 0.735], [0.755, 0.885], [0.905, EDGE - 0.03]];
// A lamp beyond each bounce, in the colour the path has there: how far around, its colour, its power.
const LAMPS = ([["#ff6a13", 8.8], ["#ffe9c6", 4.6], ["#ffae4a", 5.4]] as const).map(([c, power], i) => ({ around: Math.atan2(REST[i][1], REST[i][0]), color: rgb(c), power }));
const room = (d: V): V => {
  let c: V = mix([0.045, 0.042, 0.039], [0.13, 0.125, 0.12], clamp(d[2])); const up = Math.asin(Math.max(-1, Math.min(1, d[2]))) / RAD, around = Math.atan2(d[1], d[0]);
  for (const l of LAMPS) { const a = Math.abs(Math.atan2(Math.sin(around - l.around), Math.cos(around - l.around))) / RAD, k = (1 - step(1.5, 8, a * Math.cos(up * RAD))) * (1 - step(32, 44, Math.abs(up - 45))); if (k > 0) c = add(c, l.color, k * l.power); }
  return c;
};
const fresnel = (c: number) => 0.045 + 0.955 * (1 - Math.max(0, c)) ** 5;
function vinyl(x: number, y: number, r: number, d: V): V {
  const inTune = TUNES.reduce((k, [a, b]) => Math.max(k, step(a, a + 0.008, r) * (1 - step(b - 0.008, b, r))), 0);
  // how loud the tune is here: loud grooves lean further, and no two are alike
  const loud = inTune * (0.55 + 0.45 * wave(r * 55)) * (0.75 + 0.5 * wave(r * 260 + Math.sin(Math.atan2(y, x) * 2) * 0.4)), lean = 0.04 + 0.8 * loud, N = 24; let sum: V = [0, 0, 0], all = 0;
  for (let i = 0; i < N; i++) {
    const u = ((i + 0.5) / N) * 2 - 1, a = u * lean, w = 0.35 + 0.65 * Math.abs(u), n: V = [(x / r) * Math.sin(a), (y / r) * Math.sin(a), Math.cos(a)], see = -dot(d, n); if (see <= 0) continue;
    // (light comes from the middle here, so only the outer sides of the grooves have some)
    all += w; if (u > 0) sum = add(sum, room(mirror(d, n)), fresnel(see) * w);
  }
  return add([0.0085, 0.008, 0.0076], sum, ((0.65 + 0.35 * wave(r * 260 + 9)) * (0.3 + 0.7 * inTune)) / (all || 1));
}
/** What is at u, v, each -1..1 over the icon. */
function picture(u: number, v: number): V {
  const x = u / 0.8, y = v / 0.8, r = Math.hypot(x, y);
  if (r > EDGE) return times(rgb("#f1eadd"), 0.62 + 0.38 * step(1, 1.3, Math.hypot(x, y + 0.07))); // the table, darker under the record
  if (r < 0.05) return times(BONE, 0.02 + 0.16 * step(0.034, 0.042, r) * (1 - step(0.042, 0.05, r))); // the hole, and its edge
  let c: V = r < LABEL ? [0.006, 0.0055, 0.005] : film(vinyl(x, y, r, unit([u * 0.3, v * 0.3, -1])));
  const path = from(x, y, PATH), mesh = from(x, y, MESH), lit = light(x, y), cover = (d: number, line: number) => 1 - step(line - 0.006, line + 0.004, d);
  // the glow stays by the line: inside the path is the record, not light
  c = add(c, mix(lit, EMBER[1], 0.4), 0.42 * Math.exp(-Math.max(0, path - RAY) / 0.012));
  for (const g of TRAIL) c = mix(c, lit, g.k * cover(from(x, y, g.line), THIN));
  c = times(c, 1 - 0.45 * (1 - step(LINE, LINE + 0.04, mesh)));
  c = mix(c, BONE, cover(mesh, LINE));
  return mix(c, lit, cover(path, RAY));
}

// Apple's shape for icons: 824 of 1024, corners that begin gently, and a soft shadow below.
const HALF = 412 / 1024, CORNER = 0.245, squircle = (x: number, y: number) => { const u = Math.max(0, Math.abs(x) - HALF + CORNER), v = Math.max(0, Math.abs(y) - HALF + CORNER); return u && v ? (u ** 2.75 + v ** 2.75) ** (1 / 2.75) - CORNER : Math.max(Math.abs(x), Math.abs(y)) - HALF; };
const px = Buffer.alloc(SIZE * SIZE * 4), one = 1 / SIZE;
for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
  let c: V = [0, 0, 0], cover = 0;
  for (let s = 0; s < GRID * GRID; s++) {
    const x = (i + ((s % GRID) + 0.5) / GRID) / SIZE - 0.5, y = 0.5 - (j + (Math.floor(s / GRID) + 0.5) / GRID) / SIZE, e = squircle(x, y); if (e > 0) continue;
    const rim = step(-0.0045, 0, e) * (0.06 + 0.2 * step(-HALF, HALF, y)); // the edge catches light
    c = add(c, mix(picture(x / HALF, y / HALF), [1, 1, 1], rim).map((v) => Math.min(1, v)) as V); cover++;
  }
  const a = cover / GRID ** 2, o = (j * SIZE + i) * 4, drop = 0.24 * Math.exp(-((Math.max(0, squircle((i + 0.5) * one - 0.5, 0.5 - (j + 0.5) * one + 0.009)) / 0.016) ** 2)) * (1 - a), A = a + drop;
  for (let k = 0; k < 3; k++) { const v = cover ? c[k] / cover : 0, sr = v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055; px[o + k] = Math.round(255 * Math.min(1, A ? (sr * a) / A : 0)); }
  px[o + 3] = Math.round(255 * A);
}
const chunk = (name: string, data: Buffer) => { const b = Buffer.concat([Buffer.from(name), data]), h = Buffer.alloc(4), e = Buffer.alloc(4); h.writeUInt32BE(data.length); e.writeUInt32BE(crc32(b)); return Buffer.concat([h, b, e]); };
const head = Buffer.alloc(13); head.writeUInt32BE(SIZE); head.writeUInt32BE(SIZE, 4); head.set([8, 6, 0, 0, 0], 8);
const rows = Buffer.concat(Array.from({ length: SIZE }, (_, j) => Buffer.concat([Buffer.from([0]), px.subarray(j * SIZE * 4, (j + 1) * SIZE * 4)])));
const file = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(rows, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
writeFileSync(OUT, file); console.log(OUT);
