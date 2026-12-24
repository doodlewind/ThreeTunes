// The tree of boxes that lets a ray find the triangle it hits (stage/light.ts). Built once here, read by the shader.
//
// A node is 16 numbers, the boxes of its two children: [min a, a, max a, b, min b, –, max b, –], where `a` and `b` say
// (as whole numbers in the same bits) which node the child is, or for a leaf 2^31 | count << 24 | its first triangle.

export interface Tree { nodes: Float32Array; /** place in the leaves → triangle */ order: Uint32Array }
const BINS = 16, LEAF = 0x80000000;

/** `p`: corners, 9 per triangle. */
export function treeOf(p: Float32Array): Tree {
  const n = p.length / 9, lo = new Float32Array(n * 3), hi = new Float32Array(n * 3), mid = new Float32Array(n * 3), order = new Uint32Array(n);
  for (let t = 0; t < n; t++) {
    order[t] = t;
    for (let a = 0; a < 3; a++) { const x = p[t * 9 + a], y = p[t * 9 + 3 + a], z = p[t * 9 + 6 + a], l = Math.min(x, y, z), h = Math.max(x, y, z); lo[t * 3 + a] = l; hi[t * 3 + a] = h; mid[t * 3 + a] = (l + h) / 2; }
  }
  const nodes = new Float32Array(Math.max(2, n) * 16), ref = new Uint32Array(nodes.buffer);
  let made = 0;
  const cnt = new Uint32Array(BINS), bin = new Float32Array(BINS * 6), right = new Float32Array(BINS), box = new Float32Array(6), cen = new Float32Array(6), acc = new Float32Array(6);
  const clear = (b: Float32Array, o = 0) => { b[o] = b[o + 1] = b[o + 2] = Infinity; b[o + 3] = b[o + 4] = b[o + 5] = -Infinity; };
  const grow = (b: Float32Array, o: number, s: Float32Array, t: number, u: Float32Array) => { for (let a = 0; a < 3; a++) { if (s[t + a] < b[o + a]) b[o + a] = s[t + a]; if (u[t + a] > b[o + 3 + a]) b[o + 3 + a] = u[t + a]; } };
  const half = (b: Float32Array) => { const x = b[3] - b[0], y = b[4] - b[1], z = b[5] - b[2]; return x < 0 ? 0 : x * y + y * z + z * x; };

  /** Splits order[from…to) in two: where, or -1 for a leaf. */
  const split = (from: number, to: number, depth: number): number => {
    const k = to - from;
    if (k <= 2) return -1;
    clear(box); clear(cen);
    for (let i = from; i < to; i++) { const t = order[i] * 3; grow(box, 0, lo, t, hi); grow(cen, 0, mid, t, mid); }
    // a tree that gets too deep for the shader's stack goes on by halves
    let axis = 0, cut = 0, best = depth > 20 ? Infinity : k <= 4 ? half(box) * k : Infinity, found = false;
    if (depth <= 20) for (let a = 0; a < 3; a++) {
      const w = cen[3 + a] - cen[a];
      if (!(w > 1e-9)) continue;
      const s = (BINS * 0.9999) / w;
      cnt.fill(0); for (let b = 0; b < BINS; b++) clear(bin, b * 6);
      for (let i = from; i < to; i++) { const t = order[i] * 3, b = ((mid[t + a] - cen[a]) * s) | 0; cnt[b]++; grow(bin, b * 6, lo, t, hi); }
      clear(acc); let c = 0;
      for (let b = BINS - 1; b > 0; b--) { c += cnt[b]; for (let j = 0; j < 3; j++) { acc[j] = Math.min(acc[j], bin[b * 6 + j]); acc[3 + j] = Math.max(acc[3 + j], bin[b * 6 + 3 + j]); } right[b] = half(acc) * c; }
      clear(acc); c = 0;
      for (let b = 0; b < BINS - 1; b++) {
        c += cnt[b]; for (let j = 0; j < 3; j++) { acc[j] = Math.min(acc[j], bin[b * 6 + j]); acc[3 + j] = Math.max(acc[3 + j], bin[b * 6 + 3 + j]); }
        const cost = half(acc) * c + right[b + 1] + half(box) * 0.6;
        if (c && c < k && cost < best) { best = cost; axis = a; cut = cen[a] + (b + 1) / s; found = true; }
      }
    }
    if (found) {
      let i = from, j = to - 1;
      while (i <= j) { if (mid[order[i] * 3 + axis] < cut) i++; else { const x = order[i]; order[i] = order[j]; order[j--] = x; } }
      if (i > from && i < to) return i;
    }
    if (k <= 4) return -1;
    for (let a = 1; a < 3; a++) if (cen[3 + a] - cen[a] > cen[3 + axis] - cen[axis]) axis = a;
    order.subarray(from, to).sort((x, y) => mid[x * 3 + axis] - mid[y * 3 + axis]);
    return (from + to) >> 1;
  };

  /** Writes a child into half `side` of node `at`; returns the work left. */
  const todo: [from: number, to: number, at: number, side: number, depth: number][] = [];
  const child = (from: number, to: number, at: number, side: number, depth: number) => {
    clear(acc); for (let i = from; i < to; i++) grow(acc, 0, lo, order[i] * 3, hi);
    const o = at * 16 + side * 8;
    for (let a = 0; a < 3; a++) { const pad = 1e-5 * Math.max(1, Math.abs(acc[a]), Math.abs(acc[3 + a])); nodes[o + a] = acc[a] - pad; nodes[o + 4 + a] = acc[3 + a] + pad; }
    todo.push([from, to, at, side, depth]);
  };
  const leaf = (from: number, to: number) => (LEAF | ((to - from) << 24) | from) >>> 0;
  // the reference of child a is in number 3, of child b in number 7 (see boxes above)
  const link = (at: number, side: number, r: number) => { ref[at * 16 + (side ? 7 : 3)] = r; };
  if (n) {
    const s = split(0, n, 0), at = made++;
    if (s < 0) { child(0, n, at, 0, 1); todo.length = 0; link(at, 0, leaf(0, n)); nodes.fill(1e30, at * 16 + 8, at * 16 + 11); nodes.fill(-1e30, at * 16 + 12, at * 16 + 15); link(at, 1, LEAF); }
    else { child(0, s, at, 0, 1); child(s, n, at, 1, 1); }
  } else { nodes.fill(1e30, 0, 3); nodes.fill(-1e30, 4, 7); nodes.fill(1e30, 8, 11); nodes.fill(-1e30, 12, 15); link(made++, 0, LEAF); link(0, 1, LEAF); }
  while (todo.length) {
    const [from, to, at, side, depth] = todo.pop()!, s = split(from, to, depth);
    if (s < 0) { link(at, side, leaf(from, to)); continue; }
    const me = made++;
    link(at, side, me);
    child(from, s, me, 0, depth + 1); child(s, to, me, 1, depth + 1);
  }
  return { nodes: nodes.slice(0, made * 16), order };
}

export interface Hit { t: number; tri: number; u: number; v: number; /** seen from outside */ front: boolean }
/** The same search as the shader's, for tests. */
export function hit(tree: Tree, p: Float32Array, o: number[], d: number[], far = Infinity): Hit | null {
  const ref = new Uint32Array(tree.nodes.buffer, tree.nodes.byteOffset, tree.nodes.length), N = tree.nodes, inv = d.map((x) => 1 / (Math.abs(x) < 1e-9 ? 1e-9 : x)), stack = [0];
  let best: Hit | null = null;
  const near = (at: number) => { let a = 0, b = best ? best.t : far; for (let k = 0; k < 3; k++) { const x = (N[at + k] - o[k]) * inv[k], y = (N[at + 4 + k] - o[k]) * inv[k]; a = Math.max(a, Math.min(x, y)); b = Math.min(b, Math.max(x, y)); } return a <= b; };
  while (stack.length) {
    const r = stack.pop()!;
    if (r >= LEAF) {
      const first = r & 0xffffff, k = (r >>> 24) & 0x7f;
      for (let i = first; i < first + k; i++) { const h = triangle(p, tree.order[i], o, d); if (h && h.t < (best ? best.t : far)) best = h; }
      continue;
    }
    if (near(r * 16)) stack.push(ref[r * 16 + 3]);
    if (near(r * 16 + 8)) stack.push(ref[r * 16 + 7]);
  }
  return best;
}
export function triangle(p: Float32Array, tri: number, o: number[], d: number[]): Hit | null {
  const i = tri * 9, e = [p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]], f = [p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]], s = [o[0] - p[i], o[1] - p[i + 1], o[2] - p[i + 2]];
  const x = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const q = x(d, f), det = dot(e, q);
  if (Math.abs(det) < 1e-12) return null;
  const u = dot(s, q) / det, r = x(s, e), v = dot(d, r) / det, t = dot(f, r) / det;
  return u >= 0 && v >= 0 && u + v <= 1 && t > 0 ? { t, tri, u, v, front: det > 0 } : null;
}
