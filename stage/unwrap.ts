// A place of its own for every bit of surface: cuts triangles into flat pieces (charts) and lays the charts out on one
// sheet, so that light can be kept in a texture (stage/light.ts). Plain arithmetic, no GPU.
//
//   corners ─▶ chartsOf: neighbours that look the same way ─▶ sized: how many texels each gets ─▶ pack ─▶ raster: which
//   point of which triangle every texel stands for
//
// The sheet is made of cells of 4 × 4 texels, and a cell belongs to one chart only. So a chart may also be read at
// half or quarter size, and a texel next to its edge is always the chart's own: 1 texel of margin around each chart,
// 2 between any two.

export const CELL = 4;

export interface Charts {
  /** how many */ n: number;
  /** triangle → chart; -1: a triangle without area */ of: Int32Array;
  /** each corner's place in its chart, in units, from the chart's lower left: 6 per triangle */ uv: Float32Array;
  /** width, height of each chart */ size: Float32Array;
  /** per chart the directions of u, v and its axis: 9 */ frame: Float32Array;
  /** triangles by chart: those of chart c are list[start[c]] … list[start[c + 1] - 1] */ list: Uint32Array; start: Uint32Array;
}

/** `p`, `nrm`: corners and their unit normals, 9 per triangle, counter-clockwise from outside. */
export function chartsOf(p: Float32Array, nrm: Float32Array): Charts {
  const n = p.length / 9, geo = new Float32Array(n * 3), area = new Float32Array(n), of = new Int32Array(n).fill(-1);
  for (let t = 0, i = 0; t < n; t++, i += 9) {
    const ax = p[i + 3] - p[i], ay = p[i + 4] - p[i + 1], az = p[i + 5] - p[i + 2], bx = p[i + 6] - p[i], by = p[i + 7] - p[i + 1], bz = p[i + 8] - p[i + 2];
    const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.hypot(x, y, z);
    area[t] = l / 2;
    if (l > 1e-12) { geo[t * 3] = x / l; geo[t * 3 + 1] = y / l; geo[t * 3 + 2] = z / l; }
  }
  const mate = mates(p, nrm, geo, area);

  // the largest triangle first: it says which way its chart looks
  const seeds = new Uint32Array(n); for (let t = 0; t < n; t++) seeds[t] = t;
  seeds.sort((a, b) => area[b] - area[a]);
  const list = new Uint32Array(n), starts: number[] = [0], axes: number[] = [];
  let made = 0, c = 0, at = 0;
  const grid = new Int32Array(GRID * GRID);
  while (at < n) {
    const seed = seeds[at];
    if (of[seed] >= 0 || !(area[seed] > 1e-12)) { at++; continue; }
    const ax = geo[seed * 3], ay = geo[seed * 3 + 1], az = geo[seed * 3 + 2], first = made;
    of[seed] = c; list[made++] = seed;
    for (let k = first; k < made; k++) {
      const t = list[k];
      for (let e = 0; e < 3; e++) {
        const m = mate[t * 3 + e];
        if (m < 0) continue;
        const s = (m / 3) | 0;
        if (of[s] >= 0 || geo[s * 3] * ax + geo[s * 3 + 1] * ay + geo[s * 3 + 2] * az < 0.68) continue;
        of[s] = c; list[made++] = s;
      }
    }
    // a road that crosses above itself, a winding stair: what would lie on top of the rest goes into a chart of its own
    if (made - first >= 8) made = apart(p, list, first, made, of, ax, ay, az, grid);
    axes.push(ax, ay, az); starts.push(made); c++;
  }

  const uv = new Float32Array(n * 6), size = new Float32Array(c * 2), frame = new Float32Array(c * 9);
  for (let k = 0; k < c; k++) flatten(p, mate, of, list, starts[k], starts[k + 1], k, axes, uv, size, frame);
  return { n: c, of, uv, size, frame, list: list.slice(0, made), start: Uint32Array.from(starts) };
}

/** For each edge of each triangle the same edge of its neighbour, where the surface goes on without a corner; else -1. */
function mates(p: Float32Array, nrm: Float32Array, geo: Float32Array, area: Float32Array): Int32Array {
  const n = area.length, id = new Uint32Array(n * 3);
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < p.length; i++) { const v = p[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
  // corners at the same place are one corner
  const bits = Math.max(4, Math.ceil(Math.log2(n * 3 + 1)) + 1), cap = 1 << bits, mask = cap - 1, k = 200000 / Math.max(1e-9, hi - lo), slot = new Int32Array(cap).fill(-1);
  const qx = new Int32Array(n * 3), qy = new Int32Array(n * 3), qz = new Int32Array(n * 3);
  let ids = 0;
  const own = new Uint32Array(n * 3);
  for (let v = 0; v < n * 3; v++) {
    const x = Math.round((p[v * 3] - lo) * k), y = Math.round((p[v * 3 + 1] - lo) * k), z = Math.round((p[v * 3 + 2] - lo) * k);
    let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)); h = (h ^ (h >>> 15)) & mask;
    for (;;) {
      const s = slot[h];
      if (s < 0) { slot[h] = ids; qx[ids] = x; qy[ids] = y; qz[ids] = z; own[ids] = v; id[v] = ids++; break; }
      if (qx[s] === x && qy[s] === y && qz[s] === z) { id[v] = s; break; }
      h = (h + 1) & mask;
    }
  }
  // edges by their two ends, in the order the triangle runs along them; the neighbour runs the other way
  slot.fill(-1);
  const mate = new Int32Array(n * 3).fill(-1), next = (e: number) => (e % 3 === 2 ? e - 2 : e + 1);
  const hash = (a: number, b: number) => { const h = Math.imul(a, 0x9e3779b1) ^ Math.imul(b, 0x85ebca6b); return (h ^ (h >>> 13)) & mask; };
  for (let e = 0; e < n * 3; e++) { if (!(area[(e / 3) | 0] > 1e-12)) continue; let h = hash(id[e], id[next(e)]); while (slot[h] >= 0) h = (h + 1) & mask; slot[h] = e; }
  const same = (a: number, b: number) => nrm[a * 3] * nrm[b * 3] + nrm[a * 3 + 1] * nrm[b * 3 + 1] + nrm[a * 3 + 2] * nrm[b * 3 + 2] > 0.995;
  for (let e = 0; e < n * 3; e++) {
    if (mate[e] >= 0) continue;
    const a = id[e], b = id[next(e)], t = (e / 3) | 0;
    if (a === b) continue;
    for (let h = hash(b, a); slot[h] >= 0; h = (h + 1) & mask) {
      const m = slot[h];
      if (id[m] !== b || id[next(m)] !== a || mate[m] >= 0) continue;
      const s = (m / 3) | 0, bend = geo[t * 3] * geo[s * 3] + geo[t * 3 + 1] * geo[s * 3 + 1] + geo[t * 3 + 2] * geo[s * 3 + 2];
      // round (the same normals on both sides), or a crease so flat that light does not see it
      if (bend > 0.97 || (bend > 0.2 && same(e, next(m)) && same(next(e), m))) { mate[e] = m; mate[m] = e; }
      break;
    }
  }
  return mate;
}

/** For things too fine for a sheet (leaves, bars, tiles): light only at their corners. */
export interface Knots {
  /** how many */ n: number; /** corner of a triangle → knot */ of: Uint32Array;
  /** a triangle each belongs to */ tri: Uint32Array; /** which of its corners */ which: Uint8Array;
  /** where, a little inside of the triangles around it, and which way it looks */ p: Float32Array; nrm: Float32Array;
  /** the mean length of an edge */ edge: number;
}
/** Corners at the same place that look the same way are one knot; numbered as they come, so neighbours stay together. */
export function knotsOf(p: Float32Array, nrm: Float32Array): Knots {
  const m = p.length / 3, of = new Uint32Array(m), tri: number[] = [], which: number[] = [], bits = Math.max(4, Math.ceil(Math.log2(m + 1)) + 1), mask = (1 << bits) - 1, slot = new Int32Array(mask + 1).fill(-1), at = new Float32Array(m * 3), dir = new Float32Array(m * 3), parts = new Uint16Array(m), best = new Float32Array(m);
  let lo = Infinity, hi = -Infinity, edge = 0;
  for (let i = 0; i < p.length; i++) { const v = p[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
  const k = 200000 / Math.max(1e-9, hi - lo), key = new Int32Array(m * 4);
  for (let v = 0; v < m; v++) {
    const i = v * 3, t = ((v / 3) | 0) * 9, x = Math.round((p[i] - lo) * k), y = Math.round((p[i + 1] - lo) * k), z = Math.round((p[i + 2] - lo) * k), d = (Math.round(nrm[i] * 24) + 32) | ((Math.round(nrm[i + 1] * 24) + 32) << 8) | ((Math.round(nrm[i + 2] * 24) + 32) << 16);
    let h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791) ^ Math.imul(d, 0x9e3779b1); h = (h ^ (h >>> 15)) & mask;
    let s = slot[h];
    while (s >= 0 && !(key[s * 4] === x && key[s * 4 + 1] === y && key[s * 4 + 2] === z && key[s * 4 + 3] === d)) { h = (h + 1) & mask; s = slot[h]; }
    if (s < 0) { s = slot[h] = tri.length; tri.push((v / 3) | 0); which.push(v % 3); key[s * 4] = x; key[s * 4 + 1] = y; key[s * 4 + 2] = z; key[s * 4 + 3] = d; for (let a = 0; a < 3; a++) dir[s * 3 + a] = nrm[i + a]; }
    of[v] = s; parts[s]++;
    // the largest triangle speaks for it, for some have no area at all
    const ax = p[t + 3] - p[t], ay = p[t + 4] - p[t + 1], az = p[t + 5] - p[t + 2], bx = p[t + 6] - p[t], by = p[t + 7] - p[t + 1], bz = p[t + 8] - p[t + 2], area = Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx);
    if (area > best[s]) { best[s] = area; tri[s] = (v / 3) | 0; which[s] = v % 3; }
    // an eighth of the way to the middle of its triangles
    for (let a = 0; a < 3; a++) at[s * 3 + a] += p[i + a] * 0.875 + ((p[t + a] + p[t + 3 + a] + p[t + 6 + a]) / 3) * 0.125;
    const w = v % 3 === 2 ? i - 6 : i + 3; edge += Math.hypot(p[w] - p[i], p[w + 1] - p[i + 1], p[w + 2] - p[i + 2]);
  }
  const n = tri.length;
  for (let s = 0; s < n; s++) for (let a = 0; a < 3; a++) at[s * 3 + a] /= parts[s];
  return { n, of, tri: Uint32Array.from(tri), which: Uint8Array.from(which), p: at.slice(0, n * 3), nrm: dir.slice(0, n * 3), edge: edge / m };
}
/** Where the i-th of a row of texels lies in a block `cw` cells wide: 16 to a cell, 4 to a quarter of it. */
export function placed(i: number, cw: number): [number, number] {
  const c = i >> 4;
  return [(c % cw) * CELL + (i & 1) + ((i >> 1) & 2), ((c / cw) | 0) * CELL + ((i >> 1) & 1) + ((i >> 2) & 2)];
}

const GRID = 192;
/** Lays the chart on a grid; a triangle that covers what another one covers already is given back. Returns the chart's new end. */
function apart(p: Float32Array, list: Uint32Array, first: number, end: number, of: Int32Array, ax: number, ay: number, az: number, grid: Int32Array): number {
  const [ux, uy, uz, vx, vy, vz] = across(ax, ay, az);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let k = first; k < end; k++) for (let i = list[k] * 9, e = i + 9; i < e; i += 3) {
    const x = p[i] * ux + p[i + 1] * uy + p[i + 2] * uz, y = p[i] * vx + p[i + 1] * vy + p[i + 2] * vz;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  const s = (GRID - 1) / Math.max(x1 - x0, y1 - y0, 1e-9), w = Math.min(GRID, Math.ceil((x1 - x0) * s) + 1), h = Math.min(GRID, Math.ceil((y1 - y0) * s) + 1);
  grid.fill(0, 0, w * h);
  const cells = new Int32Array(w * h);
  let kept = first;
  // (plain numbers: the engine of the app takes ten times as long for small arrays and for Math.max(...them))
  for (let k = first; k < end; k++) {
    const t = list[k], i = t * 9;
    const xa = (p[i] * ux + p[i + 1] * uy + p[i + 2] * uz - x0) * s, xb = (p[i + 3] * ux + p[i + 4] * uy + p[i + 5] * uz - x0) * s, xc = (p[i + 6] * ux + p[i + 7] * uy + p[i + 8] * uz - x0) * s;
    const ya = (p[i] * vx + p[i + 1] * vy + p[i + 2] * vz - y0) * s, yb = (p[i + 3] * vx + p[i + 4] * vy + p[i + 5] * vz - y0) * s, yc = (p[i + 6] * vx + p[i + 7] * vy + p[i + 8] * vz - y0) * s;
    const ex = xb - xa, ey = yb - ya, fx = xc - xa, fy = yc - ya, det = ex * fy - fx * ey;
    const left = Math.max(0, Math.ceil(Math.min(xa, xb, xc))), right = Math.min(w - 1, Math.max(xa, xb, xc)), low = Math.max(0, Math.ceil(Math.min(ya, yb, yc))), high = Math.min(h - 1, Math.max(ya, yb, yc));
    let taken = false, m = 0;
    for (let y = low; y <= high && !taken; y++) for (let x = left; x <= right; x++) {
      const b1 = ((x - xa) * fy - fx * (y - ya)) / det, b2 = (ex * (y - ya) - (x - xa) * ey) / det;
      if (!(b1 > 1e-3 && b2 > 1e-3 && b1 + b2 < 0.999)) continue;
      if (grid[y * w + x]) { taken = true; break; }
      cells[m++] = y * w + x;
    }
    if (taken) { of[t] = -1; continue; }
    for (let q = 0; q < m; q++) grid[cells[q]] = 1;
    list[kept++] = t;
  }
  return kept;
}

function across(ax: number, ay: number, az: number): number[] {
  const s = Math.abs(ay) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let ux = s[1] * az - s[2] * ay, uy = s[2] * ax - s[0] * az, uz = s[0] * ay - s[1] * ax; const l = Math.hypot(ux, uy, uz);
  ux /= l; uy /= l; uz /= l;
  return [ux, uy, uz, ay * uz - az * uy, az * ux - ax * uz, ax * uy - ay * ux];
}

/** Lays one chart flat along its axis, turned so that it needs the smallest box, and never higher than wide. */
function flatten(p: Float32Array, mate: Int32Array, of: Int32Array, list: Uint32Array, first: number, end: number, c: number, axes: number[], uv: Float32Array, size: Float32Array, frame: Float32Array) {
  const ax = axes[c * 3], ay = axes[c * 3 + 1], az = axes[c * 3 + 2], [ux, uy, uz, vx, vy, vz] = across(ax, ay, az);
  for (let k = first; k < end; k++) { const t = list[k]; for (let j = 0; j < 3; j++) { const i = t * 9 + j * 3; uv[t * 6 + j * 2] = p[i] * ux + p[i + 1] * uy + p[i + 2] * uz; uv[t * 6 + j * 2 + 1] = p[i] * vx + p[i + 1] * vy + p[i + 2] * vz; } }
  // its longest outer edges are the directions to try
  const ways: { l: number; x: number; y: number }[] = [];
  let least = 0;
  for (let k = first; k < end; k++) for (let j = 0; j < 3; j++) {
    const t = list[k], m = mate[t * 3 + j];
    if (m >= 0 && of[(m / 3) | 0] === c) continue;
    const a = t * 6 + j * 2, b = t * 6 + ((j + 1) % 3) * 2, x = uv[b] - uv[a], y = uv[b + 1] - uv[a + 1], l = Math.hypot(x, y);
    if (l <= least) continue;
    const way = { l, x: x / l, y: y / l };
    if (ways.length < 8) ways.push(way); else { let w = 0; for (let i = 1; i < 8; i++) if (ways[i].l < ways[w].l) w = i; ways[w] = way; }
    if (ways.length === 8) { least = Infinity; for (const w of ways) if (w.l < least) least = w.l; }
  }
  ways.sort((a, b) => b.l - a.l); if (!ways.length) ways.push({ l: 1, x: 1, y: 0 });
  let best = Infinity, bx = 1, by = 0, box = [0, 0, 0, 0];
  for (const { x, y } of ways) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let k = first; k < end; k++) for (let i = list[k] * 6, e = i + 6; i < e; i += 2) { const a = uv[i] * x + uv[i + 1] * y, b = uv[i + 1] * x - uv[i] * y; if (a < x0) x0 = a; if (a > x1) x1 = a; if (b < y0) y0 = b; if (b > y1) y1 = b; }
    const v = (x1 - x0) * (y1 - y0);
    if (v < best * 0.98) { best = v; bx = x; by = y; box = [x0, x1, y0, y1]; }
  }
  if (box[3] - box[2] > box[1] - box[0]) { [bx, by] = [-by, bx]; box = [box[2], box[3], -box[1], -box[0]]; }
  for (let k = first; k < end; k++) for (let i = list[k] * 6, e = i + 6; i < e; i += 2) { const a = uv[i] * bx + uv[i + 1] * by - box[0], b = uv[i + 1] * bx - uv[i] * by - box[2]; uv[i] = a; uv[i + 1] = b; }
  size[c * 2] = box[1] - box[0]; size[c * 2 + 1] = box[3] - box[2];
  frame.set([ux * bx + vx * by, uy * bx + vy * by, uz * bx + vz * by, vx * bx - ux * by, vy * bx - uy * by, vz * bx - uz * by, ax, ay, az], c * 9);
}

/** Texels per unit along u and v for a chart `w` × `h` units large, near `d` per unit, and the cells it takes. A chart
 *  that would only just need one more row of cells is made a little smaller instead. */
export function sized(w: number, h: number, d: number): { ku: number; kv: number; cw: number; ch: number } {
  const one = (l: number) => {
    let s = l * d, c = Math.max(1, Math.ceil((s + 2) / CELL));
    const less = (c - 1) * CELL - 2;
    if (less > 0 && less > s * 0.86) { c--; s = less; }
    return [l > 0 ? s / l : d, c];
  };
  const [ku, cw] = one(w), [kv, ch] = one(h);
  return { ku, kv, cw, ch };
}

/** Which cells of its box a chart needs: rows of bits, or null for all of them. `x`, `y`: corners in texels, 6 per triangle. */
export function maskOf(at: Float32Array, list: Uint32Array, first: number, end: number, cw: number, ch: number): Uint32Array | null {
  if (cw * ch < 6) return null;
  const words = (cw + 31) >> 5, out = new Uint32Array(words * ch), R = CELL / 2 + 0.51;
  let full = 0;
  for (let k = first; k < end; k++) {
    const i = list[k] * 6, x0 = at[i], y0 = at[i + 1], x1 = at[i + 2], y1 = at[i + 3], x2 = at[i + 4], y2 = at[i + 5], s = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0) < 0 ? -1 : 1;
    const E = [[y0 - y1, x1 - x0, x0, y0], [y1 - y2, x2 - x1, x1, y1], [y2 - y0, x0 - x2, x2, y2]];
    const gx0 = Math.max(0, Math.floor((Math.min(x0, x1, x2) - 0.51) / CELL)), gx1 = Math.min(cw - 1, Math.floor((Math.max(x0, x1, x2) + 0.51) / CELL)), gy0 = Math.max(0, Math.floor((Math.min(y0, y1, y2) - 0.51) / CELL)), gy1 = Math.min(ch - 1, Math.floor((Math.max(y0, y1, y2) + 0.51) / CELL));
    for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) {
      const w = gy * words + (gx >> 5), b = 1 << (gx & 31);
      if (out[w] & b) continue;
      const cx = (gx + 0.5) * CELL, cy = (gy + 0.5) * CELL;
      let hit = true;
      for (const [a, c, px, py] of E) if (s * (a * (cx - px) + c * (cy - py)) < -(Math.abs(a) + Math.abs(c)) * R) { hit = false; break; }
      if (hit) { out[w] |= b; full++; }
    }
  }
  return full > cw * ch * 0.92 ? null : out;
}

export interface Piece { w: number; h: number; mask: Uint32Array | null }
/** Finds room for all pieces on a sheet `W` cells wide, the big ones first; returns where they are and how high it got,
 *  or null when they need more than `H` rows. */
export function pack(pieces: Piece[], W: number, H: number): { x: Int32Array; y: Int32Array; h: number } | null {
  const x = new Int32Array(pieces.length), y = new Int32Array(pieces.length), words = ((W + 31) >> 5) + 1, taken = new Uint32Array(words * (H + 1));
  // the room right of the sheet is taken
  for (let r = 0; r <= H; r++) for (let c = W; c < words * 32; c++) taken[r * words + (c >> 5)] |= 1 << (c & 31);
  const order = pieces.map((_, i) => i).sort((a, b) => pieces[b].h - pieces[a].h || pieces[b].w - pieces[a].w), seen = new Map<number, number>();
  let top = 0, low = 0;
  const free = new Int32Array(H + 1).fill(W);
  for (const i of order) {
    const { w, h, mask } = pieces[i], mw = (w + 31) >> 5, key = w * 4096 + h;
    if (w > W) return null;
    const tail = w & 31 ? (2 ** (w & 31) - 1) >>> 0 : 0xffffffff;
    // where a box of this size found no room before, there is none now
    let gy = mask ? low : Math.max(low, seen.get(key) ?? 0), found = false;
    for (; gy + h <= H && !found; gy++) {
      if (!mask && free[gy] < w) continue;
      for (let gx = 0; gx + w <= W; ) {
        const sh = gx & 31, wi = gx >> 5;
        let skip = 0;
        for (let r = 0; r < h && !skip; r++) {
          const row = (gy + r) * words + wi;
          for (let k = 0; k < mw; k++) {
            const m = mask ? mask[r * mw + k] : k === mw - 1 ? tail : 0xffffffff;
            const hit = (taken[row + k] & (m << sh)) | (sh ? taken[row + k + 1] & (m >>> (32 - sh)) : 0);
            if (!hit) continue;
            // a full box cannot begin before the end of what is in its way
            const both = taken[row + k] & (m << sh);
            skip = mask ? 1 : both ? 32 - Math.clz32(both) + k * 32 - sh : 32 - Math.clz32(hit) + (k + 1) * 32 - sh;
            break;
          }
        }
        if (skip) { gx += skip; continue; }
        for (let r = 0; r < h; r++) for (let k = 0; k < mw; k++) {
          const m = mask ? mask[r * mw + k] : k === mw - 1 ? tail : 0xffffffff, row = (gy + r) * words + wi + k;
          taken[row] |= m << sh; if (sh) taken[row + 1] |= m >>> (32 - sh);
        }
        if (!mask) for (let r = 0; r < h; r++) free[gy + r] -= w;
        x[i] = gx; y[i] = gy; top = Math.max(top, gy + h); found = true;
        break;
      }
      if (found) break;
    }
    if (!found) return null;
    if (!mask) seen.set(key, gy);
    while (low < H && fullRow(taken, low * words, W)) low++;
  }
  return { x, y, h: top };
}
function fullRow(taken: Uint32Array, at: number, W: number) { for (let k = 0; k < W >> 5; k++) if (taken[at + k] !== 0xffffffff) return false; return !(W & 31) || taken[at + (W >> 5)] === 0xffffffff; }

/** What a sheet's texels stand for: triangle (-1: nothing) and its second and third weights. */
export interface Texels { w: number; h: number; tri: Int32Array; b1: Float32Array; b2: Float32Array; far: Float32Array }
export const texels = (w: number, h: number): Texels => ({ w, h, tri: new Int32Array(w * h).fill(-1), b1: new Float32Array(w * h), b2: new Float32Array(w * h), far: new Float32Array(w * h).fill(9) });

/** Where on the way from a to b one passes within a texel of p, sideways and upwards: the middle of that piece, or -1. */
function through(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  let t0 = 0, t1 = 1;
  for (const [o, d] of [[ax - px, bx - ax], [ay - py, by - ay]]) {
    if (Math.abs(d) < 1e-12) { if (Math.abs(o) >= 1) return -1; continue; }
    const a = (-1 - o) / d, b = (1 - o) / d; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
  }
  return t1 > t0 ? (t0 + t1) / 2 : -1;
}
/** Writes one chart's triangles. A texel whose middle is on the chart stands for that point; one that is less than a
 *  texel beside it (a lookup near the edge reads it) for the nearest point on the chart, a hair inside of its edge.
 *  `at`: corners in texels of the sheet, 6 per triangle; `base` is added to the triangles' numbers. */
export function raster(at: Float32Array, list: Uint32Array, first: number, end: number, out: Texels, base = 0) {
  const { w, h, tri, b1, b2, far } = out;
  for (let k = first; k < end; k++) {
    const t = list[k], i = t * 6, x0 = at[i], y0 = at[i + 1], ex = at[i + 2] - x0, ey = at[i + 3] - y0, fx = at[i + 4] - x0, fy = at[i + 5] - y0, det = ex * fy - fx * ey;
    const ax = Math.max(0, Math.ceil(x0 + Math.min(0, ex, fx) - 1.5)), bx = Math.min(w - 1, Math.floor(x0 + Math.max(0, ex, fx) + 0.5)), ay = Math.max(0, Math.ceil(y0 + Math.min(0, ey, fy) - 1.5)), by = Math.min(h - 1, Math.floor(y0 + Math.max(0, ey, fy) + 0.5));
    // how far to go inside: a tenth of a texel, or less in a small triangle; and never far along a thin one
    const around = Math.hypot(ex, ey) + Math.hypot(fx, fy) + Math.hypot(ex - fx, ey - fy), into = Math.min(0.5, (0.1 * around) / Math.max(1e-6, Math.abs(det)), 1 / Math.max(1e-6, around));
    const flat = !(Math.abs(det) > 1e-9), ee = ex * ex + ey * ey, ff = fx * fx + fy * fy, gx = fx - ex, gy = fy - ey, gg = gx * gx + gy * gy;
    for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) {
      const o = y * w + x;
      if (far[o] === 0) continue;
      const px = x + 0.5 - x0, py = y + 0.5 - y0;
      let u = flat ? -1 : (px * fy - fx * py) / det, v = flat ? -1 : (ex * py - px * ey) / det, d = 0;
      if (u < 0 || v < 0 || u + v > 1) {
        // the nearest point on one of the three edges
        d = Infinity;
        const a = ee > 0 ? Math.min(1, Math.max(0, (px * ex + py * ey) / ee)) : 0, da = (px - a * ex) ** 2 + (py - a * ey) ** 2;
        d = da; u = a; v = 0;
        const b = ff > 0 ? Math.min(1, Math.max(0, (px * fx + py * fy) / ff)) : 0, db = (px - b * fx) ** 2 + (py - b * fy) ** 2;
        if (db < d) { d = db; u = 0; v = b; }
        const c = gg > 0 ? Math.min(1, Math.max(0, ((px - ex) * gx + (py - ey) * gy) / gg)) : 0, dc = (px - ex - c * gx) ** 2 + (py - ey - c * gy) ** 2;
        if (dc < d) { d = dc; u = 1 - c; v = c; }
        if (d >= 2) continue;
        if (Math.abs(px - u * ex - v * fx) >= 1 || Math.abs(py - u * ey - v * fy) >= 1) {
          // (the nearest one is too far to one side, but an edge may still pass by at a corner)
          const e = through(px, py, 0, 0, ex, ey), f = through(px, py, 0, 0, fx, fy), g = through(px, py, ex, ey, fx, fy);
          if (e >= 0) { u = e; v = 0; } else if (f >= 0) { u = 0; v = f; } else if (g >= 0) { u = 1 - g; v = g; } else continue;
        }
        d += 1e-6; u += (1 / 3 - u) * into; v += (1 / 3 - v) * into;
      }
      if (d < far[o]) { far[o] = d; tri[o] = base + t; b1[o] = u; b2[o] = v; }
    }
  }
}
