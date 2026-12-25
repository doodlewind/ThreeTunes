export const about = {
  name: "The Tide Line",
  note: "A whole city of sand stands golden at the edge of the sea; the tide takes it wall by wall, and leaves a clean beach and the morning.",
  palette: ["#e2b46c", "#fbf6ea", "#1f9d95", "#b5142c"],
};

const TAU = Math.PI * 2,
  clip = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)),
  mix = (a, b, t) => a + (b - a) * t,
  soft = (t) => {
    const x = clip(t);
    return x * x * (3 - 2 * x);
  },
  ramp = (t, a, b) => soft((t - a) / (b - a));
// `square`: the direction square to a patch, from its neighbours across and along; `far`: distance on the ground
const square = (a, b, c, d) => {
  const g = a.map((v, i) => v - b[i]),
    h = c.map((v, i) => v - d[i]),
    m = [g[1] * h[2] - g[2] * h[1], g[2] * h[0] - g[0] * h[2], g[0] * h[1] - g[1] * h[0]],
    l = Math.hypot(...m) || 1;
  return m.map((v) => v / l);
};
const far = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const many = (n, f) => Array.from({ length: n }, f),
  chance = (n) => {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
const h3 = (x, y, z) => {
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 - 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
const noise3 = (x, y, z) => {
  const i = Math.floor(x),
    j = Math.floor(y),
    k = Math.floor(z),
    f = x - i,
    g = y - j,
    h = z - k,
    u = f * f * (3 - 2 * f),
    v = g * g * (3 - 2 * g),
    w = h * h * (3 - 2 * h);
  const a = mix(mix(h3(i, j, k), h3(i + 1, j, k), u), mix(h3(i, j + 1, k), h3(i + 1, j + 1, k), u), v),
    b = mix(mix(h3(i, j, k + 1), h3(i + 1, j, k + 1), u), mix(h3(i, j + 1, k + 1), h3(i + 1, j + 1, k + 1), u), v);
  return mix(a, b, w);
};
/** a table [at, value …] as a smooth curve */
const along = (rows, x) => {
  let i = 0;
  while (i < rows.length - 2 && x > rows[i + 1][0]) i++;
  const a = rows[i], b = rows[i + 1], f = soft((x - a[0]) / (b[0] - a[0]));
  return a.slice(1).map((v, k) => mix(v, b[k + 1], f));
};
const spline = (pts, n) => {
  const out = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    for (let j = 0; j < n; j++) {
      const P = (k) => pts[Math.max(0, Math.min(pts.length - 1, k))], a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2), f = j / n;
      out.push(
        b.map((_, k) =>
          0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f ** 3)
        ),
      );
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
};

// ---- the eye: low over the sand; the horizon lies at HZ, upright things stay upright
const F = 700,
  HZ = 140,
  TALL = 1.10,
  deepAt = (y) => F * TALL / (HZ - y),
  flat = ([x, y]) => {
    const d = deepAt(y);
    return [x * d / F, -d];
  };

// ---- the beach. Its edge was cut by hand: front, right, left and back, in stage px
const CUT = {
  front: [[-414, -166], [-356, -188], [-262, -197], [-120, -203], [10, -206], [130, -204], [250, -207], [350, -201], [432, -182]],
  right: [[432, -182], [436, -140], [430, -94], [433, -46], [420, -2], [400, 28], [366, 50]],
  left: [[-414, -166], [-430, -128], [-437, -84], [-412, -36], [-420, 4], [-390, 34], [-344, 50]],
  back: [[-344, 50], [-200, 58], [0, 62], [200, 59], [366, 50]],
};
const SHORE = [[1.8, 0.80], [2.2, 0.98], [3, 1.27], [4, 1.80], [5, 2.18], [7, 3.0], [10, 4.2]], shoreAt = (d) => along(SHORE, d)[0];
const MOUND = { x: -0.42, z: -5.35, rx: 2.10, rz: 1.78, h: 0.37 },
  hillU = (x, z) => 1 - Math.hypot((x - MOUND.x) / MOUND.rx, (z - MOUND.z) / MOUND.rz),
  hump = (u) => MOUND.h * soft(u / 0.62);
const beachAt = (x, z) => {
  const s = x - shoreAt(-z) - 0.05 * Math.sin(z * 2.6 + 1) - 0.03 * Math.sin(z * 6.1);
  return (s > 0 ? -0.115 * (1 - Math.exp(-s * 3.4)) : 0.030 * (1 - Math.exp(s * 6)) + 0.016 * (1 - Math.exp(s * 0.8))) +
    (noise3(x * 1.7, 3, z * 1.7) - 0.5) * 0.016 + (noise3(x * 5, 9, z * 5) - 0.5) * 0.006;
};
/** the ground as it lies, and with the lane cut into it */
const laneHigh = (x, z) => beachAt(x, z) + hump(hillU(x, z));
const groundAt = (x, z) => {
  const g = laneHigh(x, z);
  if (x < -0.8 || x > 0.95 || z < -5.15 || z > -3.25) return g;
  const [d, v] = laneAt(x, z);
  if (d > 0.18) return g;
  const i = v * (LANE.length - 1),
    k = Math.min(LANE.length - 2, Math.floor(i)),
    f = i - k,
    y = laneHigh(mix(LANE[k][0], LANE[k + 1][0], f), mix(LANE[k][1], LANE[k + 1][1], f));
  return mix(Math.min(g, y - 0.016), g, soft((d - 0.085) / 0.07));
};

/** Collects a mesh. a: atlas u, v, depth, texels per unit; b: shade, dryness, kind, seed; c: middle, foot and height of the building */
class Sand {
  constructor() {
    this.p = [];
    this.n = [];
    this.a = [];
    this.b = [];
    this.c = [];
    this.ix = [];
    this.f = [];
    this.c0 = [0, 0, 0, 1];
    this.f0 = [999, 1, 0, 1];
    this.slant = this.grow = null;
    this.kind = 0;
    this.seed = 0;
    this.wob = 1;
  }
  get count() {
    return this.p.length / 3;
  }
  /** whose it is from now on; `t` when it falls, `dur` how long, `way` 0 slumps, 1 undercut, topples, 2 a wall leans over, 3 one side slides; `to` whereto */
  own(x, z, r, h, o = {}) {
    const e = Math.hypot(x - 1.5, (z + 3.9) * 0.9),
      wave = hourOf(x),
      t = o.t ??
        (e > 2.45 ? wave : Math.min(wave, along([[0, 102], [0.9, 124], [1.5, 144], [2.1, 166], [2.5, 180]], e)[0] + 7 * chance(x * 13 + z * 7))) +
          (o.late ?? 0) - (o.early ?? 0),
      to = o.to ?? 2.9 + 1.6 * (chance(x * 5 + z * 3) - 0.5);
    this.c0 = [x, z, o.base ?? groundAt(x, z), h];
    this.f0 = [t, o.dur ?? 6, (o.way ?? 0) + ((to / TAU) % 1 + 1) % 1 * 0.999, r];
  }
  dot(p, n, a, dry = 0, whose) {
    const c = whose?.[0] ?? this.c0, f = whose?.[1] ?? this.f0;
    if (this.slant) {
      const [kx, kz, y0] = this.slant;
      p = [p[0] + kx * (p[1] - y0), p[1], p[2] + kz * (p[1] - y0)];
    }
    if (this.grow) {
      const [x, y, z, k] = this.grow;
      p = [x + (p[0] - x) * k, y + (p[1] - y) * k, z + (p[2] - z) * k];
    }
    this.f.push(...f);
    this.c.push(...c);
    this.p.push(p[0], p[1], p[2]);
    this.n.push(n[0], n[1], n[2]);
    this.a.push(a[0], a[1], a[2], a[3]);
    this.b.push(1, dry, this.kind, this.seed);
  }
  /** a sheet of rows × cols points, f(i, j) → [point, uv …] */
  sheet(rows, cols, f, side = 1, dryAt = () => 0) {
    const base = this.count, P = [], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) P.push(f(i, j));
    const at = (i, j) => P[clip(i, 0, rows - 1) * cols + clip(j, 0, cols - 1)][0], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < cols; j++) {
        const n = cross(sub(at(i, j + 1), at(i, j - 1)), sub(at(i + 1, j), at(i - 1, j))), l = (Math.hypot(...n) || 1) * side, q = P[i * cols + j];
        this.dot(q[0], n.map((v) => v / l), q[1] ?? PLAIN, dryAt(i, j), q[2]);
      }
    }
    this.weave(base, rows, cols, side);
  }
  weave(base, rows, cols, side = 1) {
    for (let i = 0; i + 1 < rows; i++) {
      for (let j = 0; j + 1 < cols; j++) {
        const a = base + i * cols + j, b = a + 1, c = a + cols, d = c + 1;
        side > 0 ? this.ix.push(a, b, c, b, d, c) : this.ix.push(a, c, b, b, c, d);
      }
    }
  }
  /** A body from a mould: rows [y, half width, half depth, roundness 2 … 12, shift x, z]; faces: reliefs for front, right, back, left */
  loft(fr, rows, o = {}) {
    const cs = Math.cos(fr.r ?? 0), sn = Math.sin(fr.r ?? 0), cols = o.cols ?? 5, faces = o.faces ?? [], ys = [0];
    for (let i = 1; i < rows.length; i++) {
      ys.push(
        ys[i - 1] +
          (o.slope
            ? Math.hypot(rows[i][0] - rows[i - 1][0], rows[i][1] - rows[i - 1][1], rows[i][2] - rows[i - 1][2])
            : Math.abs(rows[i][0] - rows[i - 1][0])),
      );
    }
    const all = ys[ys.length - 1] || 1, amp = (o.wob ?? 0.010) * this.wob, K = o.drip;
    for (let k = 0; k < 4; k++) {
      const tile = faces[k], base = this.count, wide = (k % 2 ? rows[0][2] : rows[0][1]) * 2 * (o.round ? 0.7854 : 1);
      for (let i = 0; i < rows.length; i++) {
        const up = rows[Math.min(rows.length - 1, i + 1)], down = rows[Math.max(0, i - 1)], [y, hw, hd, p = 8, ox = 0, oz = 0] = rows[i];
        for (let j = 0; j <= cols; j++) {
          const t = j / cols * 2 - 1,
            s = p < 3 ? Math.tan(t * Math.PI / 4) : Math.sign(t) * (1 - (1 - Math.abs(t)) ** 1.5),
            dir = k === 0 ? [s, 1] : k === 1 ? [1, -s] : k === 2 ? [-s, -1] : [-1, s];
          const on = ([, w, d, q = 8, sx = 0, sz = 0]) => {
            const l = (Math.abs(dir[0]) ** q + Math.abs(dir[1]) ** q) ** (-1 / q);
            return [dir[0] * l * w + sx, dir[1] * l * d + sz];
          };
          const [x, z] = on([y, hw, hd, p, ox, oz]),
            l = (Math.abs(dir[0]) ** p + Math.abs(dir[1]) ** p) ** (-1 / p),
            gx = Math.sign(dir[0]) * Math.abs(dir[0] * l) ** (p - 1) / Math.max(hw, 1e-4),
            gz = Math.sign(dir[1]) * Math.abs(dir[1] * l) ** (p - 1) / Math.max(hd, 1e-4),
            gl = Math.hypot(gx, gz) || 1;
          const nx = gx / gl, nz = gz / gl, A = on(up), B = on(down), dr = (A[0] - B[0]) * nx + (A[1] - B[1]) * nz, dy = up[0] - down[0];
          let ny = -dr, nh = dy;
          const nl = Math.hypot(ny, nh) || 1;
          ny /= nl;
          nh /= nl;
          if (nh < 0 && !o.inner) nh = Math.abs(nh) * 0.2;
          let X = fr.x + x * cs + z * sn, Z = fr.z - x * sn + z * cs, Y = fr.y + y;
          const NX = (nx * cs + nz * sn) * nh, NZ = (-nx * sn + nz * cs) * nh;
          if (K) {
            const b = K * (0.65 * noise3(X * 26, Y * 34, Z * 26) + 0.55 * noise3(X * 60, Y * 70, Z * 60) - 0.55);
            X += NX * b;
            Z += NZ * b;
            Y += b * 0.4;
          }
          if (o.slide && i < 4) {
            const b = (noise3(X * 9 + 3, 2, Z * 9) - 0.32) * o.slide * [1.7, 1.5, 0.9, 0.35][i];
            X += NX * b;
            Z += NZ * b;
            Y += i ? Math.max(0, b) * 0.35 : 0;
          }
          const e = this.seed * 7.3, w1 = amp * 2.4, w2 = amp * 1.0;
          X += (noise3(X * 6 + e, Y * 6, Z * 6) - 0.5) * w1 + (noise3(X * 31, Y * 31 + e, Z * 31) - 0.5) * w2;
          Z += (noise3(X * 6, Y * 6 + e, Z * 6 + 40) - 0.5) * w1 + (noise3(X * 31 + 9, Y * 31 + e, Z * 31) - 0.5) * w2;
          Y += (noise3(X * 9 + 5, 0.5, Z * 9 + e) - 0.5) * w1 * clip(y * 6);
          const u = o.round
              ? (t + 1) / 2
              : clip(((k % 2 ? (k === 1 ? -(z - oz) / rows[0][2] : (z - oz) / rows[0][2]) : (k ? -(x - ox) : x - ox) / rows[0][1]) + 1) / 2),
            v = ys[i] / all;
          this.dot(
            [X, Y, Z],
            [NX, ny, NZ],
            tile ? tile.at(o.round && o.wrap ? (((k + 3) % 4) + u) / 4 : u, v, wide * (o.round && o.wrap ? 4 : 1), o.deep ?? 0.05) : PLAIN,
            Math.max(o.dry ?? 0, 0.5 * clip(y / Math.max(0.05, rows[rows.length - 1][0]))),
          );
        }
      }
      this.weave(base, rows.length, cols + 1);
    }
  }
  /** a piece of wall along a way: profile [across, up] from the outer foot to the inner; `tall` its height at every point */
  wall(way, profile, tile, unit, o) {
    let len = o.from;
    const L = way.map((p, i) => (i ? (len += Math.hypot(p[0] - way[i - 1][0], p[1] - way[i - 1][1])) : len)),
      dir = way.map((_, i) => {
        const w = o.whole, k = i + o.lead, a = w[Math.max(0, k - 1)], b = w[Math.min(w.length - 1, k + 1)], l = far(a, b) || 1;
        return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
      });
    const spot = (i, j) => {
      const [w, y] = profile[i],
        [x, z] = way[j],
        [dx, dz] = dir[j],
        h = o.tall[j],
        g = groundAt(x, z),
        slip = i < 3 ? (noise3(x * 7, 4, z * 7) - 0.35) * [0.15, 0.13, 0.06][i] : 0,
        n = slip + (noise3(x * 8, y * 2, z * 8) - 0.5) * 0.016 + (noise3(x * 30, y * 8, z * 30) - 0.5) * 0.010,
        f = L[j] / unit;
      return [
        [x - dz * (w + n), g + (y < 0 ? y : y * h * (1 + (noise3(x * 5, 1, z * 5) - 0.5) * 0.16)), z + dx * (w + n)],
        tile.at(f - Math.floor(f * 0.99999), clip(y * Math.min(1, h / 0.27)), unit, 0.045),
      ];
    };
    this.sheet(profile.length, way.length, spot, 1, (i) => 0.5 * clip(profile[i][1]));
    const n = profile.length;
    for (const j of [0, way.length - 1]) this.sheet(n / 2, 2, (i, k) => [spot(k ? n - 1 - i : i, j)[0], PLAIN], j ? 1 : -1, () => 0.1);
  }
}
let PLAIN = [0, 0, 0, 300];

// ---- what the knife cut: elevations in greys, middle grey is the wall, darker is deeper
const ATLAS = 2048,
  grey = (d) => {
    const v = Math.round(128 + 127 * clip(d, -1, 1));
    return `rgb(${v},${v},${v})`;
  };
const knife = (g, seed) => {
  let s = seed * 97;
  const rnd = (a = 1, b = 0) => b + (a - b) * chance(++s),
    fill = (d) => {
      g.fillStyle = grey(d);
      g.fill();
    };
  const K = {
    rnd,
    box(x, y, w, h, d) {
      g.fillStyle = grey(d);
      g.fillRect(x, y, w, h);
    },
    gothic(x, y, w, h, d) {
      const r = Math.min(h, w * 0.95);
      g.beginPath();
      g.moveTo(x - w / 2, y);
      g.lineTo(x - w / 2, y + h - r);
      g.quadraticCurveTo(x - w / 2, y + h - r * 0.36, x, y + h);
      g.quadraticCurveTo(x + w / 2, y + h - r * 0.36, x + w / 2, y + h - r);
      g.lineTo(x + w / 2, y);
      fill(d);
    },
    round(x, y, w, h, d) {
      g.beginPath();
      g.moveTo(x - w / 2, y);
      g.lineTo(x - w / 2, y + h - w / 2);
      g.arc(x, y + h - w / 2, w / 2, Math.PI, 0, true);
      g.lineTo(x + w / 2, y);
      fill(d);
    },
    disc(x, y, r, d) {
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      fill(d);
    },
    line(pts, w, d) {
      g.strokeStyle = grey(d);
      g.lineWidth = w;
      g.lineCap = "round";
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.stroke();
    },
    /** a window: a raised frame, a step, the dark */
    pane(x, y, w, h, o = {}) {
      const f = o.f ?? w * 0.22, S = o.round ? K.round : K.gothic;
      S(x, y - f * 0.6, w + 2 * f, h + f * 1.6, o.frame ?? 0.26);
      S(x, y, w, h, -0.30);
      S(x, y + w * 0.06, w * 0.70, h * 0.93 - w * 0.06, -0.95);
      if (w > 4.4) {
        K.box(x - 0.28, y, 0.56, h * 0.80, -0.25);
        K.disc(x, y + h * 0.72, w * 0.16, -0.95);
      }
      K.box(x - w / 2 - f * 1.3, y - f * 1.6, w + f * 2.6, f, 0.34);
    },
    /** rows of stones, scratched freehand */
    ashlar(w, h, row = 3, d = -0.20) {
      for (let y = row, k = 0; y < h; y += row * rnd(1.15, 0.85), k++) {
        let x = 0;
        while (x < w) {
          const l = rnd(14, 3), a = rnd();
          if (a < 0.50) {
            K.line([[x, y + rnd(0.2, -0.2)], [x + l * 0.5, y + rnd(0.3, -0.3)], [x + l, y + rnd(0.2, -0.2)]], rnd(0.5, 0.25), d * rnd(0.75, 0.2));
          }
          if (a < 0.22) K.line([[x, y], [x + rnd(0.3, -0.3), y + row * rnd(1, 0.6)]], 0.32, d * rnd(0.6, 0.2));
          x += l;
        }
      }
      K.scratch(w, h, w * h * 0.035);
    },
    band(y, w, t, d = 0.36) {
      K.box(0, y, w, t, d);
      K.box(0, y - t * 0.55, w, t * 0.55, -0.22);
    },
    arches(x0, x1, y, h, n, d = -0.55) {
      const u = (x1 - x0) / n;
      for (let i = 0; i < n; i++) {
        K.round(x0 + (i + 0.5) * u, y, u * 0.72, h, 0.18);
        K.round(x0 + (i + 0.5) * u, y, u * 0.50, h - u * 0.12, d);
      }
    },
    portal(x, w, h) {
      for (let k = 0; k < 6; k++) K.gothic(x, 0, w * (1 - k * 0.125), h * (1 - k * 0.075), [0.42, 0.02, 0.24, -0.28, -0.10, -0.98][k]);
      K.box(x - 0.35, 0, 0.7, h * 0.44, -0.3);
    },
    rose(x, y, r) {
      K.disc(x, y, r * 1.18, 0.40);
      K.disc(x, y, r, -0.10);
      K.disc(x, y, r * 0.90, -0.42);
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * TAU, c = Math.cos(a), s = Math.sin(a);
        g.save();
        g.translate(x + c * r * 0.56, y + s * r * 0.56);
        g.rotate(a);
        g.beginPath();
        g.ellipse(0, 0, r * 0.27, r * 0.105, 0, 0, TAU);
        fill(-1);
        g.restore();
        const b = a + TAU / 24;
        K.disc(x + Math.cos(b) * r * 0.76, y + Math.sin(b) * r * 0.76, r * 0.075, -1);
      }
      K.disc(x, y, r * 0.20, 0.05);
      K.disc(x, y, r * 0.11, -1);
    },
    scratch(w, h, n) {
      for (let i = 0; i < n; i++) {
        const x = rnd(w), y = rnd(h), a = rnd(0.5, -0.5) + (rnd() < 0.3 ? 1.5 : 0), l = rnd(9, 2);
        K.line([[x, y], [x + Math.cos(a) * l, y + Math.sin(a) * l]], rnd(0.7, 0.2), rnd(0.14, -0.16));
      }
    },
  };
  return K;
};
/** [name, texels wide, high, cm wide, high, how it is cut] */
const DRAWINGS = [
  ["plain", 160, 160, 40, 40, (k) => k.scratch(40, 40, 60)],
  ["wall", 2000, 200, 460, 44, (k) => {
    k.ashlar(460, 44, 3.4, -0.24);
    for (let x = 9; x < 460; x += 17.5) {
      const w = k.rnd(12.6, 11);
      k.round(x, 7, w, 24, 0.20);
      k.round(x, 7, w - 2.6, 22.4, -0.26);
      k.round(x, 12, 2.3, 12, 0.02);
      k.round(x, 12.6, 1.5, 10.8, -1);
      k.box(x - 2.4, 17, 4.8, 1.3, -1);
    }
    k.band(33.5, 460, 1.9);
    k.box(0, 0, 460, 4.6, 0.30);
  }],
  ["inner", 1500, 180, 320, 40, (k) => {
    k.ashlar(320, 40, 3.0, -0.22);
    for (let x = 7; x < 320; x += 12.6) {
      k.pane(x, 14, 4.2, 12, { round: 1 });
      k.box(x + 5.6, 3, 1.4, 30, 0.26);
    }
    k.band(31, 320, 1.8);
    k.band(8.5, 320, 1.4);
  }],
  ["round1", 400, 300, 84, 62, (k) => {
    k.ashlar(84, 62, 3.2);
    k.band(41, 84, 2);
    for (let i = 0; i < 9; i++) {
      const x = 4 + i * 9.4;
      k.pane(x, 10 + i * 6.3 % 27, 2.6, 7, { round: 1 });
    }
    k.arches(0, 84, 44, 8, 18);
    k.box(0, 0, 84, 6, 0.24);
  }],
  ["round2", 400, 300, 84, 62, (k) => {
    for (let x = 1; x < 84; x += 4.2) {
      k.box(x, 6, 1.5, 32, -0.28);
      k.box(x + 1.5, 6, 0.7, 32, 0.20);
    }
    k.band(38, 84, 2.4);
    k.band(45, 84, 1.2);
    for (let x = 5; x < 84; x += 10.5) {
      k.disc(x, 41.7, 1.7, 0.3);
      k.disc(x, 41.7, 1.05, -1);
    }
    for (let x = 5; x < 84; x += 10.5) k.pane(x, 18, 3, 9);
    k.box(0, 0, 84, 5, 0.3);
  }],
  ["round3", 400, 300, 84, 62, (k) => {
    k.ashlar(84, 62, 2.7, -0.26);
    for (const y of [14, 28, 42]) k.band(y, 84, 1.7);
    for (let x = 5; x < 84; x += 14) {
      k.pane(x, 18, 3.4, 7.4);
      k.pane(x + 7, 32, 3, 7);
      k.pane(x, 45, 2.6, 6, { round: 1 });
    }
  }],
  ["keep", 520, 440, 126, 92, (k) => {
    k.ashlar(126, 92, 3.4);
    for (let i = 0; i < 9; i++) {
      k.pane(7 + i * 14, 16, 5, 14);
      k.pane(7 + i * 14, 44, 4.6, 11, { round: 1 });
    }
    k.band(36, 126, 2.4);
    k.band(62, 126, 2.4);
    k.arches(0, 126, 66, 10, 22);
    k.box(0, 0, 126, 8, 0.28);
  }],
  ["front", 360, 370, 62, 62, (k) => {
    k.ashlar(62, 62, 2.5, -0.16);
    for (const x of [0, 18.4, 40.2, 58.6]) {
      k.box(x, 0, 3.4, 62, 0.42);
      k.gothic(x + 1.7, 40, 2.0, 14, -0.2);
      k.gothic(x + 1.7, 6, 2.0, 16, -0.2);
    }
    k.portal(31, 17.5, 27);
    k.portal(11, 12, 19.5);
    k.portal(51, 12, 19.5);
    k.band(29.4, 62, 1.4);
    k.arches(3.4, 58.6, 31.2, 4.6, 14, -0.7);
    k.band(37, 62, 1.4);
    k.rose(31, 48.6, 8.8);
    for (const x of [8, 13.6, 48.4, 54]) k.pane(x, 40, 3.4, 16);
    k.band(59.4, 62, 2.0);
  }],
  ["gable", 200, 90, 62, 20, (k) => {
    k.ashlar(62, 20, 2.4, -0.14);
    k.rose(31, 8, 4.4);
    for (const x of [20, 42]) k.pane(x, 2, 2.4, 5.6);
  }],
  ["tower", 180, 640, 28, 100, (k) => {
    k.ashlar(28, 100, 2.6, -0.17);
    k.pane(14, 6, 7, 21);
    k.pane(9, 35, 5, 16);
    k.pane(19, 35, 5, 16);
    for (const x of [6.8, 14, 21.2]) k.pane(x, 61, 4.4, 17);
    k.arches(3, 25, 84, 10, 5, -0.7);
    for (const y of [29.5, 55.5, 81, 96.5]) k.band(y, 28, 2.0);
    for (const x of [0, 24.8]) k.box(x, 0, 3.2, 100, 0.36);
  }],
  ["aisle", 520, 140, 124, 31, (k) => {
    k.ashlar(124, 31, 2.4, -0.16);
    for (let i = 0; i < 7; i++) k.pane(8.9 + i * 17.7, 9, 7.6, 16);
    k.band(27.5, 124, 1.6);
    k.box(0, 0, 124, 4.5, 0.3);
  }],
  ["clere", 520, 130, 124, 27, (k) => {
    k.ashlar(124, 27, 2.4, -0.16);
    for (let i = 0; i < 7; i++) {
      k.pane(5.6 + i * 17.7, 5, 5, 15);
      k.pane(12.2 + i * 17.7, 5, 5, 15);
    }
    k.band(23.4, 124, 1.6);
  }],
  ...[0, 1, 2, 3, 4, 5].map((n) => ["house" + n, 128, 128, 20, 20, (k) => {
    k.ashlar(20, 20, 2.4, -0.12);
    k.box(0, 0, 20, 2, 0.24);
    k.band(10.2, 20, 0.8, 0.24);
    const door = [5, 10, 15, 5, 15, 10][n];
    k.round(door, 0, 4.4, 7.4, 0.3);
    k.round(door, 0, 3.0, 6.5, -0.95);
    for (const x of [5, 10, 15]) {
      if (Math.abs(x - door) > 3) k.pane(x, 3.4, 2.2, 3.8, { round: n % 2 });
      if (n !== 2 || x !== 10) k.pane(x, 12, n % 3 ? 2.2 : 2.6, 4.6, { round: n % 2 });
    }
  }]),
  ["roof", 200, 128, 30, 18, (k) => {
    for (let y = 17, r = 0; y > -1; y -= 1.7, r++) {
      for (let x = (r % 2) * 0.8 - 1; x < 32; x += 1.6) {
        k.round(x, y - 0.7, 1.55, 2.4, 0.16 + 0.12 * k.rnd());
        k.line([[x - 0.78, y - 0.6], [x + 0.78, y - 0.6]], 0.42, -0.42);
      }
    }
  }],
  ["spire", 256, 200, 60, 40, (k) => {
    for (let y = 39, r = 0; y > -1; y -= 2.3, r++) {
      k.line([[0, y], [60, y]], 0.6, -0.42);
      for (let x = (r % 2) * 1.5; x < 60; x += 3) k.line([[x, y], [x, y - 2.3]], 0.45, -0.26);
    }
  }],
  ["gallery", 640, 280, 105, 45.2, (k) => {
    k.ashlar(105, 45, 2.6, -0.2);
    k.band(38.4, 105, 1.3, 0.5);
    k.band(42.4, 105, 2.2, 0.7);
    for (let i = 0; i < 27; i++) k.box(1.2 + i * 3.9, 39.9, 1.7, 2.0, 0.4);
    for (let i = 0; i <= 4; i++) {
      const x = i * 26.3;
      k.disc(x, 32.6, 3.4, 0.45);
      k.disc(x, 32.6, 2.6, -0.5);
      k.disc(x, 32.6, 1.0, 0.3);
    }
  }],
];
/** where each drawing lies on the sheet */
const TILES = (() => {
  const at = {};
  let x = 4, y = 4, tall = 0;
  for (const [name, w, h] of [...DRAWINGS].sort((a, b) => b[2] - a[2])) {
    if (x + w + 6 > ATLAS) {
      x = 4;
      y += tall + 8;
      tall = 0;
    }
    const t = { x, y, w, h };
    t.at = (
      u,
      v,
      wide,
      deep,
    ) => [(t.x + clip(u, 0.004, 0.996) * w) / ATLAS, 1 - (t.y + (1 - clip(v, 0.006, 0.994)) * h) / ATLAS, deep, w / Math.max(0.01, wide)];
    at[name] = t;
    x += w + 8;
    tall = Math.max(tall, h);
  }
  return at;
})();
const sheet = (g) => {
  g.fillStyle = grey(0);
  g.fillRect(0, 0, ATLAS, ATLAS);
  DRAWINGS.forEach(([name, w, h, cw, ch, cut], i) => {
    const t = TILES[name];
    g.save();
    g.beginPath();
    g.rect(t.x - 3, t.y - 3, w + 6, h + 6);
    g.clip();
    g.translate(t.x, t.y + h);
    g.scale(w / cw, -h / ch);
    cut(knife(g, i + 1));
    g.restore();
  });
};

// ---- what is pressed into the beach, seen from above, in the same greys
const FLOOR = { x: -2.3, z: -4.1, w: 3.6, h: 2.2, px: 2048, py: 1252 }, WALK = 0.0016;
const traces = (song, spots) => (g) => {
  const u = FLOOR.px / FLOOR.w, X = (x) => (x - FLOOR.x) * u, Z = (z) => (z - FLOOR.z) * u;
  g.fillStyle = grey(0);
  g.fillRect(0, 0, FLOOR.px, FLOOR.py);
  const dent = (x, z, rx, rz, a, d, lip = 0.22) => {
    g.save();
    g.translate(X(x), Z(z));
    g.rotate(a);
    g.scale(rx * u, rz * u);
    for (let k = 0; k <= 12; k++) {
      const f = k / 12, q = 1.22 - 0.62 * f;
      g.fillStyle = grey(f < 0.3 ? lip * f / 0.3 : mix(lip, -d, soft((f - 0.3) / 0.7)));
      g.beginPath();
      g.arc(0, 0, q, 0, TAU);
      g.fill();
    }
    g.restore();
  };
  const foot = (x, z, a, s, side) => {
    const c = Math.cos(a), n = Math.sin(a), on = (p, q) => [x + (p * c - q * n) * s, z + (p * n + q * c) * s];
    dent(...on(0.02 * side, 0.36), 0.115 * s, 0.135 * s, a, 0.75);
    dent(...on(0.07 * side, 0.10), 0.075 * s, 0.20 * s, a, 0.42, 0);
    dent(...on(0, -0.16), 0.155 * s, 0.150 * s, a, 0.85);
    for (let i = 0; i < 5; i++) {
      dent(...on(side * (-0.125 + i * 0.068), -0.385 + 0.018 * i * i), (0.052 - i * 0.006) * s, (0.058 - i * 0.006) * s, a, 0.9, 0.12);
    }
  };
  foot(-1.02, -2.86, 0.34, 0.24, 1);
  for (let i = 0; i < 15; i++) {
    const f = i / 14, s = i % 2 ? 1 : -1;
    foot(mix(-0.12, -0.24, f) + 0.020 * s, mix(-3.46, -2.72, f), Math.PI + 0.15, 0.115, s);
  }
  dent(...flat([-366, -166]), 0.112, 0.070, 0, 0.12, 0.50);
  spots.forEach(([x, z], i) => dent(x, z, 0.018 * (0.7 + 0.6 * chance(i * 3.3)), 0.015 * (0.7 + 0.6 * chance(i * 9.1)), chance(i) * 3, 0.42, 0.14));
  g.textAlign = "left";
  g.textBaseline = "alphabetic";
  g.lineJoin = "round";
  [[song.title, -84, 24, 700, 168], [song.artist, -109, 18, 600, 138]].forEach(([t, y, size, weight, wide]) => {
    let str = String(t ?? "").trim();
    const d = deepAt(y), em = size * d / F * u, deep = d / TALL * 0.92;
    g.save();
    g.translate(X(-416 * d / F), Z(-d));
    g.transform(1, 0, 320 / F * 0.9, 1, 0, 0);
    g.scale(1, deep * 0.80);
    g.font = `${weight} ${em}px "Didot", "Bodoni 72", "Hiragino Mincho ProN", "Songti SC", serif`;
    g.letterSpacing = `${em * 0.035}px`;
    const room = wide * d / F * u, k = Math.max(0.58, Math.min(1, room / Math.max(1, g.measureText(str).width)));
    while (str.length > 2 && g.measureText(str).width * k > room) str = str.replace(/…$/, "").slice(0, -1).trimEnd() + "…";
    g.scale(k, k);
    for (const [w, v] of [[0.34, 0.12], [0.26, 0.34], [0.18, 0.40], [0.12, 0], [0.075, -0.5]]) {
      g.lineWidth = w * em;
      g.strokeStyle = grey(v);
      g.strokeText(str, 0, 0);
    }
    g.fillStyle = grey(-1);
    g.fillText(str, 0, 0);
    g.restore();
  });
};

// ---- the city
/** when the great wave stands over x */
const CREST = [[172, 2.05], [178, 1.45], [184, 0.25], [190, -1.25], [195, -2.7]],
  crestAt = (s) => along(CREST, s)[0],
  SLANT = 0.46,
  hourOf = (x) => {
    let a = 172, b = 195;
    for (let i = 0; i < 18; i++) {
      const m = (a + b) / 2;
      crestAt(m) > x ? a = m : b = m;
    }
    return a;
  };
/** the way the water takes later, from the harbour to the cathedral door */
const LANE = spline([
  [0.64, -3.46],
  [0.62, -3.62],
  [0.56, -3.80],
  [0.32, -3.93],
  [0.11, -4.04],
  [0.10, -4.20],
  [0.30, -4.33],
  [0.33, -4.48],
  [0.10, -4.60],
  [-0.20, -4.63],
  [-0.44, -4.74],
  [-0.52, -4.90],
], 10);
const laneAt = (x, z) => {
  let best = 9, at = 0;
  for (let i = 1; i < LANE.length; i++) {
    const a = LANE[i - 1],
      b = LANE[i],
      ux = b[0] - a[0],
      uz = b[1] - a[1],
      f = clip(((x - a[0]) * ux + (z - a[1]) * uz) / (ux * ux + uz * uz)),
      d = Math.hypot(x - a[0] - ux * f, z - a[1] - uz * f);
    if (d < best) {
      best = d;
      at = (i - 1 + f) / (LANE.length - 1);
    }
  }
  return [best, at];
};
const build = () => {
  const S = new Sand(),
    T = TILES,
    here = (x, z, r = 0, dy = 0) => ({ x, z, y: groundAt(x, z) + dy, r }),
    at = (f, x, z, r = 0, y = 0) => {
      const c = Math.cos(f.r), s = Math.sin(f.r);
      return { x: f.x + x * c + z * s, z: f.z - x * s + z * c, y: f.y + y, r: f.r + r };
    };
  const flags = [],
    salt = [],
    drapes = [],
    dense = (rows, step) =>
      rows.flatMap((r, i) => {
        if (!i) return [r];
        const a = rows[i - 1], n = Math.max(1, Math.ceil((r[0] - a[0]) / step));
        return many(n, (_, k) => r.map((v, j) => mix(a[j] ?? 0, v ?? 0, (k + 1) / n)));
      });
  const merlon = (f, w, h, d) => {
    const luck = chance(f.x * 91.3 + f.z * 47.7), k = luck < 0.08 ? 0.25 : luck < 0.24 ? 0.7 : 1;
    S.loft(f, [[-0.006, w * 1.08, d * 1.08, 4], [h * 0.6 * k, w * 0.96, d * 0.98, 4], [h * 0.90 * k, w * 0.82, d * 0.84, 3.4], [
      h * 1.03 * k,
      w * 0.25,
      d * 0.25,
      3,
    ]], { cols: 2, wob: 0.007, dry: 0.7 });
  };
  /** a round tower: a foot of slid sand, a shaft, a gallery, a crown */
  const tower = (x, z, r, h, o = {}) => {
    const f = here(x, z, chance(x * 9 + z) * 3), tile = T[o.face ?? "round1"], up = o.lip ?? 1.12;
    S.seed = chance(x * 31 + z * 17);
    if (!o.on) S.own(x, z, r, h + (o.roof ?? 0) * 0.6, o);
    S.slant = o.lean ? [...o.lean, f.y] : null;
    S.loft(
      f,
      dense([
        [-0.05, r * 1.75, r * 1.75, 2],
        [0.0, r * 1.42, r * 1.42, 2],
        [0.022, r * 1.20, r * 1.20, 2],
        [0.055, r * 1.07, r * 1.07, 2],
        [h * 0.25, r * 1.01, r * 1.01, 2],
        [h * 0.5, r * 0.97, r * 0.97, 2],
        [h * 0.82, r * 0.93, r * 0.93, 2],
        [h * 0.855, r * 0.97, r * 0.97, 2],
        [h * 0.88, r * up, r * up, 2],
        [h * 0.985, r * (up + 0.01), r * (up + 0.01), 2],
        [h, r * (up - 0.03), r * (up - 0.03), 2],
        [h + 0.003, r * (up - 0.12), r * (up - 0.12), 2],
      ], 0.075),
      { faces: [tile, tile, tile, tile], round: 1, wrap: 1, cols: 7, wob: 0.013, slide: 0.075 },
    );
    const roof = o.roof ?? 0, n = Math.round(TAU * r * up / 0.054);
    S.loft(at(f, 0, 0, 0, h), [[0.003, r * (up - 0.10), r * (up - 0.10), 2], [-0.016, r * (up - 0.15), r * (up - 0.15), 2], [
      -0.018,
      0.002,
      0.002,
      2,
    ]], { round: 1, cols: 5, inner: 1 });
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU, R = r * (up - 0.055);
      if (o.worn && chance(i * 3.3 + x) < o.worn) continue;
      merlon(at(f, Math.sin(a) * R, Math.cos(a) * R, a, h), 0.0145, 0.034 * (0.86 + 0.26 * chance(i + x * 50)), 0.0095);
    }
    if (roof) {
      const q = r * 0.80, tl = T.spire;
      S.loft(
        at(f, 0, 0, 0, h - 0.018),
        dense([
          [0, q * 0.96, q * 0.96, 2],
          [0.030, q * 0.96, q * 0.96, 2],
          [0.032, q * 1.12, q * 1.12, 2],
          [0.042, q * 1.13, q * 1.13, 2],
          [roof * 0.42, q * 0.66, q * 0.66, 2],
          [roof * 0.80, q * 0.22, q * 0.22, 2],
          [roof * 0.93, q * 0.085, q * 0.085, 2],
          [roof * 0.965, q * 0.10, q * 0.10, 2],
          [roof, 0.002, 0.002, 2],
        ], 0.06),
        { faces: [tl, tl, tl, tl], round: 1, wrap: 1, cols: 5, deep: 0.035 },
      );
    }
    if (o.flag) {
      const y = h + (roof ? roof - 0.03 : -0.02), l = o.lean ?? [0, 0];
      flags.push([f.x + l[0] * y, f.y + y, f.z + l[1] * y, o.flag, S.c0, S.f0]);
    }
    S.slant = null;
    return f;
  };
  /** a house with a gable: its ridge runs along its own x */
  const house = (x, z, w, d, h, roof, r, n) => {
    const f = here(x, z, r);
    S.seed = chance(n * 3.7 + 1);
    S.own(x, z, Math.max(w, d) * 0.62, h + roof, { way: n % 5 === 0 ? 1 : n % 3 ? 3 : 0 });
    const H = (k) => T["house" + (k + n) % 6];
    S.loft(f, [[-0.05, w * 0.66, d * 0.66, 6], [0.0, w * 0.56, d * 0.57, 7], [0.016, w * 0.515, d * 0.52, 8], [h * 0.35, w * 0.50, d * 0.50, 9], [
      h * 0.7,
      w * 0.49,
      d * 0.49,
      9,
    ], [h, w * 0.49, d * 0.49, 9]], { faces: [H(0), H(1), H(2), H(3)], cols: 4, wob: 0.011, slide: 0.03 });
    S.loft(at(f, 0, 0, 0, h), [
      [-0.004, w * 0.48, d * 0.48, 9],
      [-0.003, w * 0.53, d * 0.57, 9],
      [0.007, w * 0.53, d * 0.57, 9],
      [roof * 0.5, w * 0.522, d * 0.29, 9],
      [roof * 0.95, w * 0.515, d * 0.045, 9],
      [roof, w * 0.50, 0.002, 9],
    ], { faces: [T.roof, T.plain, T.roof, T.plain], cols: 4, wob: 0.010, slope: 1, deep: 0.032 });
    if (n % 3 === 0) {
      S.loft(at(f, w * 0.28, d * 0.16, 0, h + roof * 0.35), [[0, 0.013, 0.013, 6], [roof * 0.62, 0.011, 0.011, 6], [roof * 0.64, 0.015, 0.015, 6], [
        roof * 0.76,
        0.014,
        0.014,
        6,
      ], [roof * 0.77, 0.002, 0.002, 6]], { cols: 2, wob: 0.004 });
    }
  };
  /** wet sand let run through the fingers */
  const drip = (x, z, r, h, seed, o = {}) => {
    S.seed = seed;
    const f = here(x, z, seed * 9), rows = [[-0.05, r * 1.7, r * 1.7, 2]], n = Math.round(h / 0.019);
    S.own(x, z, r * 1.1, h, { way: 0, ...o });
    for (let i = 0; i <= n; i++) {
      const v = i / n,
        q = Math.max(0.004, r * (1.22 * (1 - v) ** 0.95 + 0.05) * (0.84 + 0.28 * noise3(i * 0.55, seed * 40, 1)) * (1 + 0.5 * (1 - soft(v * 8))));
      rows.push([v * h, q, q, 2, (noise3(i * 0.18, seed * 20, 5) - 0.5) * r * 0.55 * v, (noise3(i * 0.18, seed * 20, 9) - 0.5) * r * 0.55 * v]);
    }
    rows.push([h + 0.012, 0.001, 0.001, 2, rows[rows.length - 1][4], rows[rows.length - 1][5]]);
    S.loft(f, rows, { round: 1, cols: 5, drip: 0.030 * clip(r * 9, 0.4, 1), wob: 0.004 });
  };
  /** a row of arches from a to b; without piers the salt carries it */
  const arcade = (a, b, y0, spring, top, n, thick, o = {}) => {
    const len = far(a, b),
      ux = (b[0] - a[0]) / len,
      uz = (b[1] - a[1]) / len,
      bay = len / n,
      pier = o.pier ?? 0.14,
      xs = [],
      R = bay * (1 - pier) / 2;
    for (let i = 0; i < n; i++) {
      for (let k = -1; k <= 13; k++) {
        const v = clip(k / 12), x = (i + pier / 2 + v * (1 - pier)) * bay, c = Math.abs(v * 2 - 1), foot = k < 0 || k > 12;
        xs.push([
          foot ? (k < 0 ? i * bay : (i + 1) * bay) : x,
          foot && o.solid
            ? 0
            : spring + (foot ? 0 : (o.pointed ? Math.sqrt(Math.max(0, 1 - ((c + 0.5) / 1.5) ** 2)) / 0.9428 * 1.25 : Math.sqrt(1 - c * c)) * R),
          foot,
          i,
        ]);
        if (o.solid && (k === -1 || k === 13)) {
          const e = k < 0 ? (i + pier / 2) * bay : (i + 1 - pier / 2) * bay;
          k < 0 ? xs.push([e, 0, 1, i], [e, spring, 1, i]) : xs.splice(xs.length - 1, 0, [e, spring, 1, i], [e, 0, 1, i]);
        }
      }
    }
    const P = (x, y, side) => {
        const w = (noise3(x * 9, y * 9, side) - 0.5) * 0.010;
        return [a[0] + ux * x - uz * side * (thick / 2 + w), y0 + y + w * 0.5, a[1] + uz * x + ux * side * (thick / 2 + w)];
      },
      tl = T.plain,
      dr = () => 0.4,
      who = o.bays;
    const each = (rows, cols, f, side, dry) => {
      if (!who) return S.sheet(rows, cols.length, (i, j) => f(i, cols[j]), side, dry);
      for (let b = 0; b < n; b++) {
        who(b);
        const c = cols.filter((x) => x[3] === b);
        S.sheet(rows, c.length, (i, j) => f(i, c[j]), side, dry);
      }
    };
    for (const side of [1, -1]) {
      each(
        4,
        xs,
        (i, [x, y]) => {
          const v = i / 3;
          return [
            P(x, mix(y, top, v), side),
            o.face ? T[o.face].at(x / len, mix(y, top, v) / top, len, 0.05) : tl.at(x / len * 0.98 % 1, v * 0.4, len, 0.03),
          ];
        },
        side,
        dr,
      );
    }
    each(2, xs, (i, [x, y]) => [P(x, y, i ? -1 : 1), PLAIN], -1, () => 0);
    const lid = [];
    for (let b = 0; b < n; b++) for (let j = 0; j < 5; j++) lid.push([(b + j / 4) * bay, 0, 0, b]);
    each(2, lid, (i, [x]) => [P(x, top, i ? -1 : 1), PLAIN], 1, () => 0.6);
    if (o.ring) {
      for (let i = 0; i < n; i++) {
        who?.(i);
        const cx = (i + 0.5) * bay;
        S.sheet(
          4,
          15,
          (a, b) => {
            const w = Math.PI * (1 - b / 14),
              q = R + [0, 0, o.ring, o.ring][a],
              out = [0, 0.011, 0.011, 0][a],
              p = P(cx + Math.cos(w) * q, spring + Math.sin(w) * q, 1);
            return [[p[0] - uz * out, p[1], p[2] + ux * out], PLAIN];
          },
          1,
          () => 0.8,
        );
      }
    }
    return { ux, uz, len, bay, at: (x, y = 0) => [a[0] + ux * x, y0 + y, a[1] + uz * x] };
  };

  // ---- the ring wall: high on the left, falling away towards the sea, where the way up begins
  const cross = (
    h,
    w,
  ) => [
    [w * 1.9, -0.05],
    [w * 1.35, 0.0],
    [w * 1.08, 0.03],
    [w * 1.0, h * 0.3],
    [w * 0.93, h * 0.6],
    [w * 0.90, h * 0.80],
    [w * 1.12, h * 0.84],
    [w * 1.12, h * 0.98],
    [w * 1.0, h],
    [w * 0.70, h + 0.002],
    [w * 0.66, h - 0.022],
    [-w * 0.7, h - 0.024],
    [-w * 0.72, h],
    [-w * 0.9, h],
    [-w * 0.95, h * 0.5],
    [-w * 1.5, -0.03],
  ];
  /** a wall in pieces, each with its own fate */
  const rampart = (pts, heights, w, face, unit, o = {}) => {
    const way = spline(pts, 9), tall = way.map((_, i) => along(heights, i / (way.length - 1))[0]);
    let left = 0.03, run = 0;
    for (let i = 0; i + 1 < way.length; i += 3) {
      const e = Math.min(way.length - 1, i + 3),
        m = way[Math.min(way.length - 1, i + 1)],
        h = tall[Math.min(way.length - 1, i + 1)],
        a = way[i],
        b = way[e],
        l = far(a, b) || 1,
        out = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
      S.seed = chance(m[0] * 7 + m[1]);
      S.own(m[0], m[1], 0.10, h, { way: 2, to: Math.atan2(out[1], out[0]), dur: 5, late: 3 * chance(i + m[0]), ...o });
      S.wall(way.slice(i, e + 1), cross(1, w), T[face], unit, {
        tall: tall.slice(i, e + 1),
        from: run,
        whole: way.slice(Math.max(0, i - 1), e + 2),
        lead: i ? 1 : 0,
      });
      for (let k = i + 1; k <= e; k++) {
        const p = way[k - 1], q = way[k], d = Math.hypot(q[0] - p[0], q[1] - p[1]), dx = (q[0] - p[0]) / d, dz = (q[1] - p[1]) / d;
        while (left < d) {
          const x = mix(p[0], q[0], left / d), z = mix(p[1], q[1], left / d), hh = mix(tall[k - 1], tall[k], left / d);
          if (hh > 0.10 || chance(x * 77) > 0.35) {
            merlon(
              { x: x - dz * w * 0.88, z: z + dx * w * 0.88, y: groundAt(x, z) + hh, r: -Math.atan2(dz, dx) },
              0.0165,
              0.036 * (0.85 + 0.3 * chance(x * 40)),
              0.0095,
            );
          }
          left += 0.062;
        }
        left -= d;
        run += d;
      }
    }
  };
  const RING = [[-2.06, -5.40], [-1.95, -4.68], [-1.54, -4.06], [-1.07, -3.80]],
    FRONT = [[-0.64, -3.71], [-0.28, -3.68], [0.12, -3.69], [0.50, -3.67]],
    SIDE = [[0.76, -3.68], [1.04, -3.96], [1.28, -4.40], [1.44, -4.90], [1.52, -5.40]];
  rampart(RING, [[0, 0.24], [0.5, 0.27], [1, 0.29]], 0.056, "wall", 4.6);
  rampart(FRONT, [[0, 0.25], [0.35, 0.15], [0.62, 0.075], [1, 0.085]], 0.050, "wall", 4.6);
  rampart(SIDE, [[0, 0.10], [0.4, 0.15], [0.7, 0.13], [1, 0.09]], 0.050, "wall", 4.6, { dur: 6 });
  tower(-2.05, -5.32, 0.125, 0.42, { face: "round3", roof: 0.24, way: 0 });
  tower(-1.93, -4.62, 0.145, 0.43, { face: "round2", flag: 1, way: 3 });
  tower(-1.50, -4.05, 0.122, 0.60, { face: "round1", roof: 0.25, lean: [-0.155, 0.05], way: 1, to: 2.85, dur: 7 }); // the one that leans
  // the gate: two towers, an arch between them
  const gates = [
    tower(-1.05, -3.79, 0.108, 0.47, { face: "round3", flag: 1, way: 0 }),
    tower(-0.67, -3.70, 0.108, 0.47, { face: "round3", flag: 1, way: 3 }),
  ];
  for (const g of gates) {
    const a = Math.atan2(-g.x, -g.z), q = 0.108 * 1.15 + 0.008, i = gates.indexOf(g);
    drapes.push([g.x + Math.sin(a) * q, g.y + 0.428, g.z + Math.cos(a) * q, 0.030, 0.23, a, ...flags.slice(-2)[i].slice(4)]);
  }
  {
    const g = groundAt(-0.86, -3.72) - 0.01;
    S.own(-0.86, -3.74, 0.13, 0.32, { way: 0, dur: 3.4 });
    arcade([-0.99, -3.75], [-0.74, -3.69], g, 0.145, 0.33, 1, 0.13, { solid: 1, pier: 0.24, pointed: 1 });
    for (let i = 0; i < 4; i++) merlon({ x: -0.95 + i * 0.058, z: -3.685 + i * 0.014, y: g + 0.325, r: 0.2 }, 0.014, 0.034, 0.010);
  }
  // the harbour
  const PORT = [0.62, -3.665];
  tower(PORT[0] - 0.125, PORT[1], 0.050, 0.235, { face: "round1", way: 1, to: 2.6, t: 121, dur: 6 });
  tower(PORT[0] + 0.125, PORT[1] - 0.01, 0.052, 0.215, { face: "round1", way: 3, t: 109, dur: 6, flag: 1 });
  S.own(PORT[0], PORT[1], 0.11, 0.24, { way: 2, to: 1.3, t: 104, dur: 4 });
  arcade([PORT[0] - 0.125, PORT[1]], [PORT[0] + 0.125, PORT[1]], groundAt(...PORT) - 0.01, 0.135, 0.205, 1, 0.055, { solid: 1, pier: 0.30 });
  // towards the sea
  tower(1.13, -4.16, 0.105, 0.34, { face: "round1", roof: 0.21, way: 1, to: 0.5, t: 97, dur: 8 });
  tower(1.40, -4.78, 0.118, 0.36, { face: "round3", way: 0, t: 62, dur: 12, flag: 1 });
  tower(1.52, -5.40, 0.10, 0.27, { face: "round2", way: 1, to: 0.2, t: 33, dur: 9, worn: 0.4 });

  // the second ring, higher up
  rampart([[-1.32, -5.25], [-1.22, -4.78], [-0.98, -4.46]], [[0, 0.20], [1, 0.22]], 0.044, "inner", 3.3);
  rampart([[0.62, -4.78], [0.92, -4.92], [1.08, -5.35]], [[0, 0.12], [0.5, 0.19], [1, 0.16]], 0.044, "inner", 3.3, { t: 141 });
  tower(-1.24, -4.90, 0.105, 0.44, { face: "round2", roof: 0.25, way: 0 });
  tower(-0.94, -4.42, 0.090, 0.34, { face: "round1", flag: 1, way: 1, to: 1.9 });
  tower(0.95, -4.90, 0.100, 0.36, { face: "round3", roof: 0.20, way: 3, to: 0.3, t: 128, dur: 9 });
  // the keep, lower than God's house
  tower(0.74, -5.52, 0.185, 0.60, { face: "keep", lip: 1.10, way: 0, t: 157, dur: 14 });
  {
    const o = S.c0;
    o[3] = 0.98;
  }
  tower(0.74, -5.52, 0.105, 0.78, { on: 1, face: "round2", roof: 0.20 });

  // ---- the cathedral: every part has its own hour, the bell tower the last
  const C = { x: -0.44, z: -5.10, y: MOUND.h + 0.03, r: -0.46 },
    front = (w, h, d) =>
      dense(
        [[-0.12, w * 1.12, d * 1.4, 9], [0, w * 1.04, d * 1.2, 9], [0.02, w, d, 10], [h * 0.97, w * 0.99, d, 10], [h, w * 0.99, d * 0.98, 10]],
        0.09,
      );
  S.grow = [C.x, C.y, C.z, 1.05];
  const part = (f, r, h, o) => {
    const k = 1.05;
    S.own(C.x + (f.x - C.x) * k, C.z + (f.z - C.z) * k, r * k, h * k, { base: C.y + (f.y - C.y) * k, ...o });
  };
  S.seed = 0.77;
  part(C, 0.30, 0.86, { way: 1, to: 2.0, t: 206, dur: 11 });
  S.loft(at(C, 0, 0), front(0.31, 0.62, 0.075), { faces: [T.front, T.plain, T.plain, T.plain], cols: 8, wob: 0.005, deep: 0.060 });
  S.loft(at(C, 0, 0, 0, 0.62), [
    [0, 0.300, 0.07, 10],
    [0.004, 0.318, 0.082, 10],
    [0.014, 0.318, 0.082, 10],
    [0.016, 0.300, 0.070, 10],
    [0.09, 0.180, 0.068, 10],
    [0.16, 0.070, 0.066, 10],
    [0.205, 0.004, 0.06, 10],
  ], { faces: [T.gable, T.plain, T.gable, T.plain], cols: 6, wob: 0.004, slope: 0 });
  const pinnacle = (f, w, h) =>
    S.loft(f, [
      [0, w, w, 8],
      [h * 0.40, w * 0.92, w * 0.92, 8],
      [h * 0.42, w * 1.25, w * 1.25, 8],
      [h * 0.50, w * 0.8, w * 0.8, 6],
      [h * 0.78, w * 0.40, w * 0.40, 5],
      [h * 0.93, w * 0.16, w * 0.16, 3],
      [h * 0.955, w * 0.30, w * 0.30, 2],
      [h, 0.001, 0.001, 2],
    ], { cols: 2, wob: 0.003, dry: 0.5 });
  for (const x of [-0.29, -0.11, 0.11, 0.29]) pinnacle(at(C, x, 0.03, 0, Math.abs(x) > 0.2 ? 0.60 : 0.72), 0.020, 0.16);
  // the bell tower, left of it
  const B = at(C, -0.45, -0.03), bw = 0.140, BH = 0.85;
  part(B, 0.15, 1.40, { way: 1, to: 2.55, t: 203, dur: 20 });
  S.loft(
    B,
    dense([
      [-0.12, bw * 1.3, bw * 1.3, 9],
      [0, bw * 1.12, bw * 1.12, 10],
      [0.02, bw * 1.03, bw * 1.03, 10],
      [0.26, bw, bw, 11],
      [0.50, bw * 0.985, bw * 0.985, 11],
      [0.70, bw * 0.97, bw * 0.97, 11],
      [BH - 0.05, bw * 0.96, bw * 0.96, 11],
      [BH - 0.035, bw * 1.10, bw * 1.10, 11],
      [BH - 0.01, bw * 1.10, bw * 1.10, 11],
      [BH, bw * 1.04, bw * 1.04, 11],
      [BH + 0.004, 0.002, 0.002, 11],
    ], 0.09),
    { faces: [T.tower, T.tower, T.tower, T.tower], cols: 5, wob: 0.005, deep: 0.055 },
  );
  { // the belfry
    const q = 0.118, c = [[-q, q], [q, q], [q, -q], [-q, -q]].map(([x, z]) => at(B, x, z));
    for (let k = 0; k < 4; k++) {
      const a = c[k], b = c[(k + 1) % 4];
      arcade([a.x, a.z], [b.x, b.z], B.y + BH, 0.115, 0.245, 1, 0.034, { solid: 1, pier: 0.34, pointed: 1 });
    }
    for (const p of c) pinnacle({ ...p, y: B.y + BH - 0.01 }, 0.024, 0.40);
    S.loft(at(B, 0, 0, 0, BH + 0.24), [
      [0, q * 1.18, q * 1.18, 10],
      [0.012, q * 1.22, q * 1.22, 10],
      [0.022, q * 1.10, q * 1.10, 9],
      [0.06, q * 0.80, q * 0.80, 6],
      [0.16, q * 0.52, q * 0.52, 5],
      [0.26, q * 0.27, q * 0.27, 4],
      [0.335, q * 0.09, q * 0.09, 3],
      [0.345, q * 0.16, q * 0.16, 2],
      [0.365, 0.001, 0.001, 2],
    ], { faces: [T.spire, T.spire, T.spire, T.spire], cols: 5, wob: 0.004, deep: 0.030, slope: 1 });
  }
  const tolls = { c: S.c0, f: S.f0 };
  // the stair tower, the nave, aisles, piers and flying arches
  const E = at(C, 0.385, -0.02);
  part(E, 0.08, 0.95, { way: 1, to: 0.35, t: 199, dur: 8 });
  S.loft(
    E,
    dense([
      [-0.12, 0.10, 0.10, 3],
      [0, 0.082, 0.082, 3],
      [0.02, 0.074, 0.074, 3],
      [0.40, 0.070, 0.070, 3],
      [0.74, 0.068, 0.068, 3],
      [0.75, 0.080, 0.080, 3],
      [0.775, 0.080, 0.080, 3],
      [0.78, 0.064, 0.064, 3],
      [0.90, 0.036, 0.036, 2.5],
      [0.985, 0.010, 0.010, 2],
      [1.0, 0.001, 0.001, 2],
    ], 0.10),
    { faces: [T.round1, T.round1, T.round1, T.round1], round: 1, wrap: 1, cols: 3, wob: 0.004, deep: 0.035 },
  );
  const LEN = 1.24,
    N = at(C, 0, -0.06 - LEN / 2),
    BAY = LEN / 3,
    bay = (i) => at(N, 0, LEN / 2 - (i + 0.5) * BAY),
    tile = (t, i, side) => ({ at: (u, v, w, d) => t.at(side ? (u + 2 - i) / 3 : (u + i) / 3, v, LEN, d) });
  for (let i = 0; i < 3; i++) {
    const M = bay(i),
      L = BAY / 2,
      body = (w, y0, h, t, deep) =>
        S.loft(at(M, 0, 0, 0, y0), [[-0.02, w * 1.02, L, 14], [0.02, w, L, 14], [h * 0.35, w, L, 14], [h * 0.68, w, L, 14], [h - 0.012, w, L, 14], [
          h - 0.010,
          w * 1.05,
          L,
          14,
        ], [h, w * 1.05, L, 14]], { faces: [T.plain, tile(t, i, 0), T.plain, tile(t, i, 1)], cols: 4, wob: 0.004, deep });
    part(M, 0.30, 0.78, { way: i === 1 ? 3 : 0, to: 0.6, t: 210 - i * 4.5, dur: 9 });
    body(0.300, 0, 0.31, T.aisle, 0.05);
    S.loft(at(M, 0, 0, 0, 0.31), [[0, 0.315, L, 14], [0.06, 0.24, L, 14], [0.11, 0.165, L, 14]], {
      faces: [T.plain, tile(T.roof, i, 0), T.plain, tile(T.roof, i, 1)],
      cols: 4,
      wob: 0.005,
      slope: 1,
      deep: 0.03,
    });
    body(0.165, 0.34, 0.27, T.clere, 0.045);
    S.loft(at(M, 0, 0, 0, 0.61), [[0, 0.178, L, 14], [0.008, 0.180, L, 14], [0.09, 0.098, L, 14], [0.17, 0.018, L, 14], [0.186, 0.002, L, 14]], {
      faces: [T.plain, tile(T.roof, i, 0), T.plain, tile(T.roof, i, 1)],
      cols: 4,
      wob: 0.006,
      slope: 1,
      deep: 0.03,
    });
  }
  for (const side of [1, -1]) {
    for (let i = 0; i < 7; i++) {
      const z = LEN / 2 - 0.02 - i * 0.177 - 0.0, p = at(N, side * 0.355, z);
      part(p, 0.05, 0.5, { way: 0, t: 196 + 5 * chance(i * 3.7 + side) + (6 - i) * 0.3, dur: 5 });
      S.loft(p, [[-0.10, 0.045, 0.030, 8], [0, 0.036, 0.022, 8], [0.20, 0.032, 0.019, 8], [0.21, 0.026, 0.018, 8], [0.42, 0.024, 0.017, 8], [
        0.43,
        0.030,
        0.022,
        8,
      ], [0.445, 0.030, 0.022, 8]], { cols: 2, wob: 0.003 });
      pinnacle(at(N, side * 0.355, z, 0, 0.44), 0.016, 0.13);
      const way = many(9, (_, k) => {
        const v = k / 8;
        return [0.345 - v * 0.185, 0.375 + 0.165 * Math.sin(v * 1.45)];
      });
      S.sheet(
        9,
        5,
        (a, b) => {
          const [x, y] = way[a], c = b / 4 * TAU + 0.785, w = at(N, side * x, z + Math.cos(c) * 0.013, 0, y + Math.sin(c) * 0.018);
          return [[w.x, w.y, w.z], PLAIN];
        },
        side,
        () => 0.4,
      );
    }
  }
  // the dome over the crossing
  {
    const D = at(N, 0, -0.34, 0, 0.60), q = 0.175, tl = T.round1;
    part({ ...D, y: N.y }, 0.19, 1.10, { way: 0, t: 201, dur: 10 });
    S.loft(D, [[0, q, q, 2], [0.075, q, q, 2], [0.15, q, q, 2], [0.155, q * 1.10, q * 1.10, 2], [0.18, q * 1.10, q * 1.10, 2], [
      0.185,
      q * 1.0,
      q * 1.0,
      2,
    ]], { faces: [tl, tl, tl, tl], round: 1, wrap: 1, cols: 6, wob: 0.004 });
    const rows = [];
    for (let i = 0; i <= 8; i++) {
      const a = i / 8 * 1.45;
      rows.push([0.185 + Math.sin(a) * 0.205, q * 0.98 * Math.cos(a), q * 0.98 * Math.cos(a), 2]);
    }
    S.loft(D, rows, { faces: [T.spire, T.spire, T.spire, T.spire], round: 1, wrap: 1, cols: 6, wob: 0.004, deep: 0.02 });
    S.loft(at(D, 0, 0, 0, 0.385), [[0, 0.036, 0.036, 2], [0.07, 0.033, 0.033, 2], [0.075, 0.046, 0.046, 2], [0.085, 0.044, 0.044, 2], [
      0.12,
      0.020,
      0.020,
      2,
    ], [0.17, 0.001, 0.001, 2]], { round: 1, cols: 3, wob: 0.002 });
  }
  S.grow = null;

  // ---- the lane, with steps where it is steep
  {
    const W = 0.066,
      across = [
        [-1.50, -0.030],
        [-1.32, 0.016],
        [-1.08, 0.018],
        [-0.98, 0.001],
        [-0.5, -0.002],
        [0, -0.003],
        [0.5, -0.002],
        [0.98, 0.001],
        [1.08, 0.018],
        [1.32, 0.016],
        [1.50, -0.030],
      ],
      way = spline(LANE, 2),
      high = way.map((p) => laneHigh(...p)),
      STEP = 0.021;
    S.seed = 0.31;
    S.kind = 1;
    let run = 0;
    const L = way.map((p, i) => (i ? (run += Math.hypot(p[0] - way[i - 1][0], p[1] - way[i - 1][1])) : 0));
    S.sheet(
      way.length,
      across.length,
      (i, j) => {
        const a = way[Math.max(0, i - 1)],
          b = way[Math.min(way.length - 1, i + 1)],
          l = far(a, b) || 1,
          [u, up] = across[j],
          w = W * u * (1 + 0.22 * noise3(L[i] * 6, u > 0 ? 3 : 7, 1)),
          x = way[i][0] - (b[1] - a[1]) / l * w,
          z = way[i][1] + (b[0] - a[0]) / l * w,
          k = high[i] / STEP,
          y = (Math.floor(k) + soft((k - Math.floor(k) - 0.72) / 0.28)) * STEP + 0.006;
        const kerb = up > 0.01 ? (noise3(L[i] * 22, j, 2) - 0.35) * 0.022 : 0;
        S.own(way[i][0], way[i][1], 0.09, 0.05, { t: 176 + 6 * i / way.length, dur: 6, way: 0 });
        return [[x, y + up + kerb, z], [u * W, L[i], 0, 0], [S.c0, S.f0]];
      },
      -1,
      (i, j) => (across[j][1] > 0.01 ? 0.7 : 0.35),
    );
    S.kind = 0;
  }

  // houses; none may stand before the lane
  const HOUSES = [],
    look = (x, y, z) => [F * x / -z, HZ + F * (y - TALL) / -z],
    road = LANE.map(([x, z]) => [...look(x, laneHigh(x, z) + 0.01, z), z]),
    walls = [RING, FRONT, SIDE, [[-1.32, -5.25], [-1.22, -4.78], [-0.98, -4.46]], [[0.62, -4.78], [0.92, -4.92], [1.08, -5.35]]].flatMap((w) =>
      spline(w, 6)
    ),
    POSTS = [
      [-1.5, -4.05, 0.2],
      [-1.05, -3.79, 0.17],
      [-0.67, -3.7, 0.17],
      [1.13, -4.16, 0.17],
      [1.40, -4.78, 0.18],
      [-1.24, -4.9, 0.17],
      [-0.94, -4.42, 0.16],
      [0.95, -4.9, 0.17],
      [0.74, -5.52, 0.29],
      [0.50, -4.90, 0.15],
      [-0.86, -3.95, 0.16],
    ];
  for (let i = 0; i < 2600 && HOUSES.length < 62; i++) {
    const a = chance(i * 1.7) * TAU,
      q = Math.sqrt(chance(i * 2.3 + 5)),
      x = -0.24 + Math.cos(a) * 1.72 * q,
      z = -4.85 + Math.sin(a) * 1.35 * q,
      w = 0.14 + 0.09 * chance(i + 0.5),
      s = w * 0.62,
      lx = (x - C.x) * Math.cos(C.r) - (z - C.z) * Math.sin(C.r),
      lz = (x - C.x) * Math.sin(C.r) + (z - C.z) * Math.cos(C.r);
    if (
      z < -6.2 || z > -3.90 || x > 1.36 || x < -1.8 || (lx > -0.76 && lx < 0.56 && lz > -1.55 && lz < 0.44) || POSTS.some(([b, c, r]) =>
        Math.hypot(x - b, z - c) < r + s * 0.6
      ) || walls.some(([b, c]) => Math.hypot(b - x, c - z) < 0.16) || laneAt(x, z)[0] < 0.10 + s ||
      HOUSES.some(([b, c, r]) => Math.hypot(b - x, c - z) < r + s)
    ) continue;
    let h = 0.13 + 0.10 * chance(i + 3), roof = 0.07 + 0.05 * chance(i + 9);
    const [X, Y] = look(x, groundAt(x, z), z), half = F * w * 0.62 / -z;
    let ok = 1;
    for (const [a, b, c] of road) {
      if (c < z && Math.abs(a - X) < half + 6 && b > Y - 4) {
        const room = (b - 3 - Y) * -z / F;
        if (room < h + roof) {
          const k = room / (h + roof);
          if (k < 0.55) ok = 0;
          h *= k;
          roof *= k;
        }
      }
    }
    if (!ok) continue;
    HOUSES.push([x, z, s]);
    house(x, z, w, w * (0.66 + 0.2 * chance(i + 7)), h, roof, Math.atan2(x + 0.24, z + 4.95) + (chance(i + 11) - 0.5) * 0.7 + (i % 2) * 1.57, i);
  }
  // spires run from a wet hand
  drip(0.50, -4.90, 0.085, 0.80, 0.37, { t: 148, dur: 10 });
  [[-2.50, -5.30, 0.13, 0.60], [-2.34, -4.92, 0.11, 0.40], [-2.60, -4.94, 0.08, 0.27], [-2.30, -4.52, 0.075, 0.21], [-2.17, -5.75, 0.12, 0.52]]
    .forEach(([x, z, r, h], i) => drip(x, z, r, h, chance(i + 0.3)));

  // an arcade out into the sea, on blocks of halite
  const A0 = [0.92, -3.52],
    A1 = [1.80, -3.94],
    gy = 0.030,
    hours = [112, 104, 99, 88].map((t, i) => ({ t, dur: 5, way: i % 2 ? 1 : 2, to: [1.2, 0.8, 1.7, 0.3][i] })),
    G = arcade(A0, A1, gy, 0.205, 0.345, 4, 0.115, {
      pier: 0.22,
      ring: 0.020,
      face: "gallery",
      bays: (i) => {
        S.seed = 0.3 + i * 0.1;
        const v = (i + 0.5) / 4;
        S.own(mix(A0[0], A1[0], v), mix(A0[1], A1[1], v), 0.13, 0.36, { base: groundAt(mix(A0[0], A1[0], v), mix(A0[1], A1[1], v)), ...hours[i] });
      },
    }),
    ang = -Math.atan2(A1[1] - A0[1], A1[0] - A0[0]),
    bayOwn = (x) => {
      const i = Math.min(3, Math.floor(x / G.bay)), v = (i + 0.5) / 4, X = mix(A0[0], A1[0], v), Z = mix(A0[1], A1[1], v);
      S.own(X, Z, 0.13, 0.36, { base: groundAt(X, Z), ...hours[i] });
    };
  for (let i = 0; i < 17; i++) {
    const x = (i + 0.5) / 17 * G.len, p = G.at(x, 0.342);
    bayOwn(x);
    merlon({ x: p[0] - G.uz * 0.046, z: p[2] + G.ux * 0.046, y: p[1], r: ang }, 0.016, 0.034, 0.009);
  }
  for (let i = 0; i <= 4; i++) {
    const x = clip(i * G.bay, 0.026, G.len - 0.026), p = G.at(x), g = groundAt(p[0], p[2]);
    bayOwn(Math.max(0.01, x - 0.05));
    S.loft({ x: p[0], z: p[2], y: gy + 0.182, r: ang }, [
      [-0.004, 0.002, 0.002, 7],
      [0.0, 0.034, 0.040, 8],
      [0.007, 0.042, 0.050, 8],
      [0.018, 0.047, 0.060, 9],
      [0.032, 0.047, 0.060, 9],
      [0.035, 0.002, 0.002, 9],
    ], { cols: 3, wob: 0.004 });
    salt.push([p[0], g - 0.012, p[2], 0.190 + gy - g + 0.010, i, S.c0, S.f0]);
  }
  // crumbs at the foot of everything
  S.seed = 0.5;
  for (let i = 0; i < 230; i++) {
    const k = chance(i * 3.1),
      way = k < 0.4 ? RING : k < 0.7 ? FRONT : SIDE,
      v = chance(i + 0.7) * (way.length - 1.001),
      j = Math.floor(v),
      a = way[j],
      b = way[j + 1],
      f = v - j,
      l = far(a, b),
      out = 0.09 + 0.20 * chance(i * 5.3) ** 2.2,
      x = mix(a[0], b[0], f) - (b[1] - a[1]) / l * out,
      z = mix(a[1], b[1], f) + (b[0] - a[0]) / l * out,
      r = 0.005 + 0.013 * chance(i * 7.7) ** 3;
    if (Math.hypot(x - PORT[0], (z + 3.5) * 0.6) < 0.12) continue;
    S.own(x, z, r * 2, r * 2, { way: 0, dur: 2, early: 12 });
    S.loft({ x, z, y: groundAt(x, z), r: k * 40 }, [[-r, r, r * 0.9, 3], [r * 0.3, r * 1.05, r, 3], [r * 0.95, r * 0.6, r * 0.6, 3], [
      r * 1.1,
      0.0005,
      0.0005,
      3,
    ]], { cols: 2, wob: 0.004 });
  }
  return {
    S,
    flags,
    drapes,
    salt,
    bell: ((p) => ({ x: C.x + (p.x - C.x) * 1.05, y: C.y + (p.y - C.y) * 1.05, z: C.z + (p.z - C.z) * 1.05 }))(at(B, 0, 0, 0, BH + 0.18)),
    grown: C,
    tolls,
    port: PORT,
  };
};

// ---- the king, looking along +x. kind: 0 shirt, 1 cloak, 2 skin, 3 brass, 4 wood, 5 twigs, 6 trousers
class Figure {
  constructor() {
    this.p = [];
    this.n = [];
    this.k = [];
    this.ix = [];
    this.first = true;
  }
  begin() {
    this.c = 0;
  }
  put(p, n, kind, u, v) {
    const i = this.c * 3, j = this.c * 4;
    this.p[i] = p[0];
    this.p[i + 1] = p[1];
    this.p[i + 2] = p[2];
    this.n[i] = n[0];
    this.n[i + 1] = n[1];
    this.n[i + 2] = n[2];
    if (this.first) {
      this.k[j] = kind;
      this.k[j + 1] = u;
      this.k[j + 2] = v;
      this.k[j + 3] = this.tone ?? 0;
      if (this.h) this.h.push(...this.hinge);
    }
    this.c++;
  }
  /** a skin over rings [middle, axis a, axis b], smooth from ring to ring */
  loft(rings, kind, sides = 12, fine = 3, open = 0) {
    const n = rings.length - 1, rows = n * fine + 1, base = this.c, at = [], P = (i, k, m) => rings[clip(i, 0, n)][k][m];
    for (let i = 0; i < rows; i++) {
      const x = Math.min(i / fine, n - 1e-6),
        j = Math.floor(x),
        f = x - j,
        q = [0, 1, 2].map((k) =>
          [0, 1, 2].map((m) => {
            const a = P(j - 1, k, m), b = P(j, k, m), c = P(j + 1, k, m), d = P(j + 2, k, m);
            return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3);
          })
        );
      at.push(q);
    }
    const spot = (i, j) => {
      const q = at[clip(i, 0, rows - 1)], w = open ? open + (TAU - 2 * open) * j / (sides - 1) : j / sides * TAU, c = Math.cos(w), s = Math.sin(w);
      return [0, 1, 2].map((m) => q[0][m] + q[1][m] * c + q[2][m] * s);
    };
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < sides; j++) {
        const p = spot(i, j), a = spot(i, j + 1), b = spot(i, j - 1), c = spot(i + 1, j), d = spot(i - 1, j);
        this.put(p, square(a, b, c, d), kind, j / sides, i / (rows - 1));
      }
    }
    if (this.first) {
      for (let i = 0; i + 1 < rows; i++) {
        for (let j = 0; j < (open ? sides - 1 : sides); j++) {
          const a = base + i * sides + j, b = base + i * sides + (j + 1) % sides;
          this.ix.push(a, b, a + sides, b, b + sides, a + sides);
        }
      }
    }
  }
  limb(pts, r, kind, sides = 8, fine = 3) {
    const n = pts.length - 1,
      rings = [],
      cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      unit = (a) => {
        const l = Math.hypot(...a) || 1;
        return a.map((v) => v / l);
      };
    pts.forEach((p, i) => {
      const d = unit(pts[Math.min(n, i + 1)].map((v, k) => v - pts[Math.max(0, i - 1)][k])),
        u = unit(cross(d, [0.02, 0.1, 1])),
        w = cross(d, u),
        ring = (o, q) => rings.push([p.map((v, k) => v + d[k] * o), u.map((v) => v * q), w.map((v) => v * q)]);
      if (!i) {
        ring(-r[0] * 0.95, r[0] * 0.05);
        ring(-r[0] * 0.6, r[0] * 0.8);
      }
      ring(0, r[i]);
      if (i === n) {
        ring(r[n] * 0.6, r[n] * 0.8);
        ring(r[n] * 0.95, r[n] * 0.05);
      }
    });
    this.loft(rings, kind, sides, fine);
  }
}
const knee = (a, b, l1, l2, way) => {
  const v = b.map((x, i) => x - a[i]),
    d = clip(Math.hypot(...v), 1, l1 + l2 - 0.4),
    u = v.map((x) => x / Math.hypot(...v)),
    x = (l1 * l1 + d * d - l2 * l2) / (2 * d),
    h = Math.sqrt(Math.max(0, l1 * l1 - x * x)),
    k = way[0] * u[0] + way[1] * u[1] + way[2] * u[2],
    s = way.map((q, i) => q - u[i] * k),
    l = Math.hypot(...s) || 1;
  return [a.map((q, i) => q + u[i] * x + s[i] / l * h), a.map((q, i) => q + u[i] * d)];
};
/** his poses, as rings and joints: `sweep` (v −1 … 1 where the broom is in its stroke, lift as it goes back), `walk` (v = part of two steps),
    `build` (on one knee, patting sand with both hands). Returns where head and stick are */
const pose = (B, what, v, lift, air, t) => {
  B.begin();
  const V = (x, y, z) => [x, y, z],
    s = Math.sin(v * TAU),
    c = Math.cos(v * TAU),
    K = what === "sweep"
      ? {
        hip: V(-2 + 2.5 * v, 88 - 1.2 * Math.abs(v), 1.5 * v),
        chest: V(13 + 4.5 * v, 131 - 1.5 * v, 1 + 2 * v),
        neck: V(19 + 5 * v, 146 - 1.8 * v, 1.5 + 2 * v),
        head: V(26 + 5 * v, 158 - 2 * v, 2 + 2 * v),
        nod: 0.42,
        feet: [V(16, 7, -9), V(-24, 9.5, 9)],
        ways: [V(1, 0.1, 0), V(1, 0.1, 0)],
        tip: V(66 + 4 * v - 8 * lift, 9 + 9 * lift, 30 * v + 6),
        top: V(27 + 3 * v, 129 + 2 * lift, -7 - 7 * v),
        grip: [0.96, 0.62],
      }
      : what === "walk"
      ? {
        hip: V(0, 90 - 1.6 * Math.cos(v * 2 * TAU), 0),
        chest: V(4, 134 - 1.6 * Math.cos(v * 2 * TAU), 0),
        neck: V(6, 150 - 1.6 * Math.cos(v * 2 * TAU), 0),
        head: V(10, 163 - 1.8 * Math.cos(v * 2 * TAU), 0),
        nod: 0.10,
        feet: [V(27 * c, 7 + 11 * Math.max(0, -s), -8), V(-27 * c, 7 + 11 * Math.max(0, s), 8)],
        ways: [V(1, 0.1, 0), V(1, 0.1, 0)],
        tip: V(24 + 6 * c, 6 + 8 * Math.max(0, -s), -27),
        top: V(18 + 5 * c, 138, -23),
        grip: [0.70, 0],
        free: V(4 - 17 * c, 86, 25),
      }
      : {
        hip: V(-6, 50, 0),
        chest: V(12 + 1.5 * s, 90, 0),
        neck: V(19 + 1.5 * s, 104, 0),
        head: V(28 + 1.5 * s, 115 + s, 0),
        nod: 0.55,
        feet: [V(20, 7, -14), V(-42, 6, 10)],
        ways: [V(1, 0.6, 0), V(0.6, -1, 0)],
        tip: V(0, 0, 0),
        top: V(0, 1, 0),
        hands: [V(47 + 3 * c, 33 + lift + 7 * Math.max(0, s), -14), V(47 - 3 * c, 27 + lift + 7 * Math.max(0, -s), 14)],
      };
  const { hip, chest, neck, head, nod, feet, tip, top } = K,
    stick = (q) => tip.map((a, i) => mix(a, top[i], q)),
    hips = [V(hip[0] + 1, hip[1], hip[2] - 8), V(hip[0] - 1, hip[1], hip[2] + 8)];
  feet.forEach((f, i) => {
    const [k, e] = knee(hips[i], f, 43, 42, K.ways[i]);
    B.limb([hips[i], k.map((q, m) => mix(hips[i][m], q, 0.5)), k, e.map((q, m) => mix(k[m], q, 0.5)), e], [9.5, 8.6, 7.2, 6.6, 5.6], 6, 9, 3);
    const planted = f[1] < 8 ? 1 : 0;
    B.limb(
      [
        V(f[0] - 5, f[1] - 3, f[2]),
        V(f[0] + 3, f[1] - 3.2, f[2]),
        V(f[0] + 13, 3.4 + (1 - planted) * (f[1] - 7) * 0.7, f[2] + (i ? 1.5 : -2)),
        V(f[0] + 18, 2.8 + (1 - planted) * (f[1] - 7) * 0.5, f[2] + (i ? 2 : -3)),
      ],
      [4.4, 4.8, 4.0, 2.6],
      2,
      8,
      2,
    );
  });
  // body and shirt
  const up = [chest[0] - hip[0], chest[1] - hip[1], 0],
    L = Math.hypot(...up),
    fx = up[1] / L,
    fy = -up[0] / L,
    ring = (c, a, b) => [c, V(fx * a, fy * a, 0), V(0, 0, b)],
    on = (q, o = 0) => V(mix(hip[0], neck[0], q) + fx * o - 5 * Math.sin(q * 3.1), mix(hip[1], neck[1], q) + fy * o, mix(hip[2], neck[2], q));
  B.loft(
    [
      ring(on(-0.26, 2), 15, 20),
      ring(on(-0.10, 1), 14.5, 19),
      ring(on(0.08), 11.8, 15.5),
      ring(on(0.28), 11, 14.5),
      ring(on(0.50), 12.2, 17),
      ring(on(0.72), 12.6, 19.5),
      ring(on(0.88), 10, 18.5),
      ring(on(0.97), 6.5, 11),
      ring(on(1.04), 5.2, 5.8),
    ],
    0,
    14,
    3,
  );
  const sh = [on(0.84, -1).map((q, i) => q + [1, 0, -18][i]), on(0.84, -1).map((q, i) => q + [-1, 0, 18][i])],
    hold = K.hands ?? [stick(K.grip[0]), K.free ?? stick(K.grip[1])],
    bend = K.hands ? [V(-0.5, -1, -0.5), V(-0.5, -1, 0.5)] : [V(-0.4, -1, -0.7), V(-0.5, -1, 0.8)];
  hold.forEach((h, i) => {
    const [e, hand] = knee(sh[i], h, 30, 28, bend[i]), m = (a, b, f) => a.map((q, k) => mix(q, b[k], f));
    B.limb([m(sh[i], on(0.8), 0.25), sh[i], m(sh[i], e, 0.55), e, m(e, hand, 0.45)], [6.5, 6.8, 5.8, 5.2, 5.0], 0, 9, 3);
    B.limb([m(e, hand, 0.42), m(e, hand, 0.8), hand], [3.5, 3.0, 3.4], 2, 7, 2);
  });
  // the head
  const cs = Math.cos(nod),
    sn = Math.sin(nod),
    H = (x, y, z) => V(head[0] + x * cs + y * sn, head[1] - x * sn + y * cs, head[2] + z),
    R = (y, x, a, b) => [H(x, y, 0), V(a * cs, -a * sn, 0), V(0, 0, b)];
  B.limb([on(0.96), H(-2.5, -9, 0)], [5.6, 5.2], 2, 8, 2);
  B.loft(
    [
      R(-13, 4.5, 0.6, 0.5),
      R(-12, 4, 4.6, 3.8),
      R(-8, 2.4, 7.2, 6.0),
      R(-3, 1, 9.2, 7.2),
      R(2, 0.2, 10, 7.8),
      R(7, -0.4, 9.2, 7.4),
      R(11, -0.8, 6, 5),
      R(12.6, -0.9, 0.5, 0.5),
    ],
    2,
    12,
    3,
  );
  B.limb([H(9.4, 1.6, 0), H(12, -2.4, 0), H(10, -3.6, 0)], [1.2, 1.7, 1.2], 2, 6, 2);
  B.loft([R(-3.5, 5.2, 5.4, 6.4), R(-8, 5.6, 6.0, 6.2), R(-13, 5.4, 4.8, 4.8), R(-18, 5.0, 2.4, 2.6), R(-20.5, 5.4, 0.3, 0.3)], 7, 10, 3);
  B.loft([R(-9, -5.5, 3.4, 5.6), R(-4, -4.2, 6.6, 8.0), R(2, -2.8, 8.6, 8.6), R(6.5, -2.0, 9.0, 8.6), R(8, -1.8, 8.8, 8.2)], 7, 12, 2);
  // the cloak, and the wind in it
  const floorAt = 3, long = 76;
  {
    const rows = 11,
      cols = 13,
      base = B.c,
      pt = (i, j) => {
        const w = i / (rows - 1),
          f = j / (cols - 1) * 2 - 1,
          down = clip((w - 0.34) / 0.66),
          q = on(0.97 - Math.min(w, 0.34) * 1.9),
          a = f * (1.62 - 0.30 * down),
          bl = air * down ** 1.3,
          wave = (Math.sin(down * 5 - t * 3.4 + f * 1.3) * 3.4 * (0.4 + air) + Math.cos(f * 8 + down) * 2.4) * down,
          back = [6, 15.5][+(w > 0.08)] + 5 * down,
          side = mix(8, 21, soft(w * 7)) + 4 * down;
        let x = q[0] - Math.cos(a) * back * fx - 30 * bl - 5 * down + wave * 0.5,
          y = q[1] - Math.cos(a) * back * fy * (1 - down) - long * down + 9 * bl + (w < 0.05 ? 3 : 0);
        if (y < floorAt) {
          x -= (floorAt - y) * 0.9;
          y = floorAt + 1.2 * Math.sin(f * 7 + down * 9);
        }
        return [x, y, q[2] + Math.sin(a) * side + wave * 0.7];
      };
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < cols; j++) {
        const p = pt(i, j), a = pt(i, j + 1), b = pt(i, j - 1), q = pt(i + 1, j), d = pt(i - 1, j);
        B.put(p, square(a, b, q, d), 1, j / cols, i / rows);
        if (B.first && i && j) {
          const e = base + i * cols + j;
          B.ix.push(e, e - 1, e - cols, e - 1, e - cols - 1, e - cols);
        }
      }
    }
  }
  return { tip, top, crown: H(-0.8, 6.0, 0), nod };
};

/** how much of the sky a point sees, from a map of the heights */
const skyOf = (S) => {
  const X0 = -3.2,
    Z0 = -7.3,
    C = 0.0125,
    W = 400,
    D = 336,
    map = new Float32Array(W * D).fill(-9),
    p = S.p,
    put = (x, y, z) => {
      const i = Math.floor((x - X0) / C), j = Math.floor((z - Z0) / C);
      if (i >= 0 && j >= 0 && i < W && j < D && y > map[j * W + i]) map[j * W + i] = y;
    };
  for (let k = 0; k < S.ix.length; k += 3) {
    const [a, b, c] = [S.ix[k] * 3, S.ix[k + 1] * 3, S.ix[k + 2] * 3],
      n = Math.min(
        24,
        1 +
          Math.ceil(
            Math.max(
              Math.hypot(p[a] - p[b], p[a + 2] - p[b + 2]),
              Math.hypot(p[a] - p[c], p[a + 2] - p[c + 2]),
              Math.hypot(p[c] - p[b], p[c + 2] - p[b + 2]),
            ) / C * 1.1,
          ),
      );
    for (let i = 0; i <= n; i++) {
      for (let j = 0; j <= n - i; j++) {
        const u = i / n, v = j / n, w = 1 - u - v;
        put(p[a] * w + p[b] * u + p[c] * v, p[a + 1] * w + p[b + 1] * u + p[c + 1] * v, p[a + 2] * w + p[b + 2] * u + p[c + 2] * v);
      }
    }
  }
  const FAR = [0.016, 0.034, 0.062, 0.11, 0.19, 0.32, 0.52],
    WAYS = Array.from({ length: 10 }, (_, i) => [Math.cos(i / 10 * TAU + 0.3), Math.sin(i / 10 * TAU + 0.3)]);
  return (x, y, z, nx, ny, nz) => {
    let sum = 0, all = 0;
    x += nx * 0.016;
    y += ny * 0.012 + 0.002;
    z += nz * 0.016;
    const lean = Math.hypot(nx, nz);
    for (const [dx, dz] of WAYS) {
      const w = lean > 0.05 ? 0.30 + dx * nx + dz * nz : 1;
      if (w <= 0) continue;
      let m = 0;
      for (const r of FAR) {
        const i = Math.floor((x + dx * r - X0) / C), j = Math.floor((z + dz * r - Z0) / C);
        if (i >= 0 && j >= 0 && i < W && j < D) {
          const h = (map[j * W + i] - y) / r;
          if (h > m) m = h;
        }
      }
      sum += w * (1 - m / Math.sqrt(1 + m * m));
      all += w;
    }
    return all ? sum / all : 1;
  };
};

// ---- shaders. All light is linear here; `film` brings it to the screen
const LAND = { x: -3.6, z: -10.2, w: 8.2, d: 8.4, n: 330 };
const BASE = `
fn ss(a: f32, b: f32, x: f32) -> f32 { return smoothstep(a, b, x); }
fn dm(a: vec3f, b: vec3f) -> f32 { return max(dot(a, b), 0.0); }
fn hash21(p: vec2f) -> f32 { var q = fract(vec3f(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn hash22(p: vec2f) -> vec2f { var q = fract(vec3f(p.xyx) * vec3f(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33);
return fract((q.xx + q.yz) * q.zy); }
fn noise(p: vec2f) -> f32 { let i = floor(p); let f = fract(p); let w = f * f * (3.0 - 2.0 * f);
return mix(mix(hash21(i), hash21(i + vec2f(1.0, 0.0)), w.x), mix(hash21(i + vec2f(0.0, 1.0)), hash21(i + vec2f(1.0, 1.0)), w.x), w.y); }
fn bump(p: vec2f, e: f32) -> vec2f { return vec2f(noise(p + vec2f(e, 0.0)), noise(p + vec2f(0.0, e))) - noise(p); }
/** xy: the way to the nearest grain, z: its number, w: how far the gap is */
fn grains(q: vec2f) -> vec4f {
  let i = floor(q); let f = q - i; var a = 9.0; var b = 9.0; var o = vec2f(0.0); var id = vec2f(0.0);
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let g = vec2f(f32(x), f32(y)); let v = g + 0.14 + 0.72 * hash22(i + g) - f;
  let d = dot(v, v); if (d < a) { b = a; a = d; o = v; id = i + g; } else if (d < b) { b = d; } } }
  return vec4f(o, hash21(id + 5.3), sqrt(b) - sqrt(a));
}
/** the light of the hour, golden first, a clear morning at the end. SUNC the sun's colour, SKYC the sky's, WARM what the lit beach gives back */
var<private> SUN: vec3f; var<private> SUNC: vec3f; var<private> SKYC: vec3f; var<private> WARM: vec3f; var<private> DAWN: f32;
fn light(d: vec3f, day: vec2f) { SUN = d; DAWN = day.x; SUNC = mix(vec3f(2.35, 1.62, 0.92), vec3f(1.96, 1.72, 1.40), day.x) * day.y;
SKYC = mix(vec3f(0.215, 0.315, 0.435), vec3f(0.34, 0.47, 0.56), day.x); WARM = mix(vec3f(0.60, 0.350, 0.155), vec3f(0.48, 0.35, 0.21), day.x); }
fn skyOf(y: f32) -> vec3f { return mix(mix(vec3f(0.88, 0.66, 0.44), vec3f(0.90, 0.80, 0.64), DAWN),
    mix(vec3f(0.24, 0.50, 0.62), vec3f(0.12, 0.45, 0.68), DAWN), ss(0.0, 0.46, y)); }
const CREAM = vec3f(0.900, 0.665, 0.375); const DRY = vec3f(0.790, 0.485, 0.205); const DAMP = vec3f(0.285, 0.145, 0.052);
var<private> g_dry: vec3f = vec3f(0.790, 0.485, 0.205);
fn film(c: vec3f) -> vec3f { let x = (vec3f(1.0) - exp(-c * 1.25)) / 0.80; let y = clamp(x, vec3f(0.0), vec3f(1.0));
  // nothing here is violet: where red and blue both stand above green, the weaker of them comes down to it
  if (y.r > y.b) { return vec3f(y.rg, min(y.b, max(y.g, 0.22 * y.r))); } return vec3f(min(y.r, y.g), y.gb); }
fn unfilm(c: vec3f) -> vec3f { return -log(max(vec3f(1.0) - 0.80 * c, vec3f(0.04))) / 1.25; }
/** sand of single grains; the tilt of this one goes to g_tilt */
var<private> g_tilt: vec2f; var<private> g_glint: f32;
fn sand(q: vec2f, fw: f32, damp: f32, cell: f32) -> vec3f {
  let g = grains(q / cell); let far = ss(0.30, 1.15, fw / cell); let k = fract(g.z * 57.31); let body = noise(q * 24.0);
  let clump = noise(q * 71.0 + 9.0);
  var c = mix(g_dry, DAMP, damp) * (0.86 + 0.16 * body + 0.14 * clump);
  var one = c * (0.80 + 0.40 * k);
  one = mix(one, vec3f(0.92, 0.86, 0.74) * (1.0 - 0.45 * damp), step(0.945, g.z)); one = mix(one, c * vec3f(0.42, 0.38, 0.38), step(g.z, 0.026));
  one = mix(one, c * vec3f(0.72, 0.42, 0.34), step(0.050, g.z) * step(g.z, 0.095));
  one *= 0.66 + 0.38 * ss(0.02, 0.34, g.w);
  g_tilt = -g.xy * 1.25 * (1.0 - far); g_glint = step(0.90, k) * (1.0 - far);
  return mix(one, c * 0.955, far);
}
/** the same, no grain smaller than one can see */
fn sands(q: vec2f, fw: f32, damp: f32, cell: f32) -> vec3f {
  let l = log2(max(fw / (0.78 * cell), 1.0)); let k = floor(l); let f = ss(0.25, 0.75, l - k); let a = sand(q, fw, damp, cell * exp2(k));
  let ta = g_tilt; let ga = g_glint; let b = sand(q + 3.7, fw, damp, cell * exp2(k + 1.0));
  g_tilt = mix(ta, g_tilt, f); g_glint = mix(ga, g_glint, f); return mix(a, b, f);
}
/** the shadow the city throws */
fn dark(t: texture_2d<f32>, at: vec3f) -> f32 {
  let n = f32(textureDimensions(t).x); let p = vec2f(at.x * 0.5 + 0.5, 0.5 - at.y * 0.5) * n - 0.5; let i = floor(p); let f = p - i; var s = 0.0;
  var all = 0.0;
  for (var y = -1; y <= 2; y++) { for (var x = -1; x <= 2; x++) { let o = vec2f(f32(x), f32(y));
  let w0 = clamp(1.5 - abs(o - f), vec2f(0.0), vec2f(1.0)); let w = w0.x * w0.y;
  let c = textureLoad(t, vec2i(clamp(i + o, vec2f(0.0), vec2f(n - 1.0))), 0); s += w * step(0.5, c.g) * step(at.z, c.r); all += w; } }
  return s / max(all, 0.001) * step(max(abs(at.x), abs(at.y)), 1.0);
}`;
/** the hill under the city, and how the sea takes it from its foot upwards */
const HILL = `
fn hump(u: f32, cut: f32) -> f32 { let b = clamp((u - cut) / 0.62, 0.0, 1.0); return ${MOUND.h.toFixed(3)} * b * b * (3.0 - 2.0 * b); }
fn hillU(q: vec2f) -> f32 { return 1.0 - length((q - vec2f(${MOUND.x.toFixed(3)}, ${MOUND.z.toFixed(3)})) / vec2f(${MOUND.rx.toFixed(3)}, ${
  MOUND.rz.toFixed(3)
})); }`;
/** how a building of sand dies. c: its middle, foot and height; f: hour, how long, way + direction, half width; st: hour now, the hill's loss, how clean the beach is.
    ask 0: where the point is now, 1: which way it looks, 2: melted, time, how high it is wet, since when it lies */
const FALLEN = `fn fallen(p: vec3f, n: vec3f, c: vec4f, f: vec4f, st: vec4f, ask: f32) -> vec4f {
  let now = settle(p, c, f, st); if (ask < 0.5) { return now; }
  if (ask > 1.5) { return vec4f(now.w, clamp((st.x - f.x) / f.y, 0.0, 1.0), 0.05 + 0.13 * smoothstep(-20.0, -1.0, st.x - f.x), st.x - f.x - f.y); }
  if (st.x <= f.x) { return vec4f(n, 0.0); }
  // its edges go first: the normals of a box turn into those of a lump
  let w = worn(c, f, st); let H = max(c.w, 0.03); let R = max(f.w, 0.015); let o = p - vec3f(c.x, c.z, c.y); let r = length(o.xz);
  let high = clamp((o.y / H - 0.42) / 0.58, -0.3, 1.0);
  let lump = vec3f(o.x / max(r, 0.0001) * min(r / R, 1.2), 1.1 * high * abs(high) + 0.12, o.z / max(r, 0.0001) * min(r / R, 1.2));
  let m0 = normalize(mix(n, normalize(lump), 0.92 * w)); let a = normalize(select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(m0.y) > 0.8));
  let t1 = normalize(cross(a, m0)); let t2 = cross(m0, t1);
  let e = 0.006;
  let m = cross(settle(p + t1 * e, c, f, st).xyz - now.xyz, settle(p + t2 * e, c, f, st).xyz - now.xyz);
  return vec4f(m / max(length(m), 0.0000001), 0.0);
}
/** how far a small building has lost its edges; the great ones keep theirs until they lie */
fn worn(c: vec4f, f: vec4f, st: vec4f) -> f32 {
  let q = clamp((st.x - f.x) / f.y, 0.0, 1.0); return max(smoothstep(0.02, 0.45, q) * smoothstep(0.80, 0.46, c.w),
    smoothstep(0.62, 0.95, q + 0.20 * smoothstep(0.20, 0.28, f.w))); }
fn turned(v: vec3f, k: vec3f, a: f32) -> vec3f { return v * cos(a) + cross(k, v) * sin(a) + k * dot(k, v) * (1.0 - cos(a)); }
fn rnd3(p: vec3f) -> f32 { var q = fract(p * vec3f(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.x + q.y) * q.z); }
fn lumps(p: vec3f) -> f32 { let i = floor(p); let f = fract(p); let w = f * f * (3.0 - 2.0 * f);
return mix(mix(mix(rnd3(i), rnd3(i + vec3f(1.0, 0.0, 0.0)), w.x), mix(rnd3(i + vec3f(0.0, 1.0, 0.0)), rnd3(i + vec3f(1.0, 1.0, 0.0)), w.x), w.y),
    mix(mix(rnd3(i + vec3f(0.0, 0.0, 1.0)), rnd3(i + vec3f(1.0, 0.0, 1.0)), w.x),
    mix(rnd3(i + vec3f(0.0, 1.0, 1.0)), rnd3(i + vec3f(1.0, 1.0, 1.0)), w.x), w.y), w.z); }
fn settle(p: vec3f, c: vec4f, f: vec4f, st: vec4f) -> vec4f {
  let u0 = hillU(c.xy); let drop = hump(u0, st.y) - hump(u0, 0.0); let q = clamp((st.x - f.x) / f.y, 0.0, 1.0);
  let foot = step(p.y - c.z, 0.03); let under = min(hump(hillU(p.xz), st.y) - hump(hillU(p.xz), 0.0) - drop, 0.0) * foot;   // no foot hangs in the air
  if (q <= 0.0) { return vec4f(p.x, p.y + drop + under, p.z, 0.0); }
  let way = floor(f.z + 0.0005); let an = (f.z - way) * 6.2831853; let d = vec2f(cos(an), sin(an)); let H = max(c.w, 0.03); let R = max(f.w, 0.015);
  var rest = vec3f(p.x - c.x, p.y - c.z, p.z - c.y); let a = clamp(rest.y / H, 0.0, 1.0);
  // corners wear off, and lumps come away
  let w = worn(c, f, st); let out = length(rest.xz) / R; let less = mix(1.0, 1.12 / sqrt(1.0 + 0.55 * out * out), w);
  let loose = (vec3f(lumps(p * 13.0), lumps(p * 13.0 + 5.0), lumps(p * 13.0 + 9.0)) - 0.5) * 0.34 * min(R, 0.10) * w;
  rest = vec3f(rest.x * less, rest.y * (1.0 - 0.26 * w * a * min(out * out, 1.6)), rest.z * less) + loose; var l = rest; let r = length(rest.xz);
  let dir = rest.xz / max(r, 0.0001); let rough = lumps(p * 17.0) - 0.5; let big = lumps(p * 6.0 + 9.0) - 0.5; let facing = dot(dir, d);
  // what is left: a soft mound
  let hm = 0.14 * H + 0.26 * R; let wide = 1.8 * R + 0.10 * H; let rho = wide * pow(1.0 - a, 0.62) * clamp(r / R + 0.12, 0.30, 1.12);
  let k = 1.0 - min(rho * rho / (1.21 * wide * wide), 1.0);
  var goal = vec3f(dir.x * rho, hm * k * k * (1.0 + 0.35 * big) + 0.012 * rough - 0.006, dir.y * rho); var v = 0.0;
  if (way < 0.5) {            // it slumps from the top
    v = smoothstep(0.0, 1.0, clamp(q * 1.95 - 0.95 * (1.0 - a) + 0.22 * big, 0.0, 1.0)); let sag = 4.0 * v * (1.0 - v);
    let creep = smoothstep(0.0, 0.7, q) * (1.0 - a) * (1.0 - a);
    l = vec3f(l.x * (1.0 + 0.30 * creep), l.y, l.z * (1.0 + 0.30 * creep)); l = mix(l, goal, v); l.y -= 0.07 * H * sag * (0.6 + rough + big);
  } else if (way < 1.5) {     // its foot is eaten: it goes over and lies down as a ridge
    let gnaw = smoothstep(0.34, 0.0, a) * max(facing, 0.0) * smoothstep(0.0, 0.30, q) * (1.0 + 1.2 * rough) * R * 0.75;
    l = vec3f(l.x - d.x * gnaw, l.y, l.z - d.y * gnaw);
    let g = smoothstep(0.05, 0.74, q);
    let down = clamp(atan((hump(u0, st.y) - hump(hillU(c.xy + d * (R * 0.6 + H * 0.8)), st.y)) / H), 0.0, 0.6);   // as far as the hill falls away
    let lean = (1.42 + down) * g * g * (0.35 + 0.65 * g); let hinge = vec3f(d.x * R * 0.62, 0.02, d.y * R * 0.62);
    l = hinge + turned(l - hinge, normalize(vec3f(d.y, 0.0, -d.x)), lean + 0.10 * lean * a); l.y -= 0.35 * R * smoothstep(0.15, 0.8, q);
    let stump = smoothstep(0.34, 0.02, a) * smoothstep(0.10, 0.45, q); l = mix(l, vec3f(rest.x * 1.12, 0.45 * min(rest.y, 0.10), rest.z * 1.12), stump);
    let far = R * 0.35 + a * H * 0.86; let side = dot(rest.xz, vec2f(-d.y, d.x)) * 1.55 * (1.15 - 0.4 * a); let wr = 1.75 * R;
    let m = 1.0 - min(side * side / (wr * wr), 1.0); let body = clamp(0.5 - 0.5 * dot(rest.xz, d) / R, 0.0, 1.0);
    goal = vec3f(d.x * far - d.y * side, (0.11 * H + 0.22 * R) * m * smoothstep(-0.02, 0.20, a) * (1.0 - 0.55 * a) * (1.0 + 0.7 * big)
        * (0.35 + 0.65 * body) + 0.010 * rough - 0.006, d.y * far + d.x * side);
    v = smoothstep(0.0, 0.16, q - 0.66 - 0.08 * a + 0.06 * big); l = mix(l, goal, v);
  } else if (way < 2.5) {     // a wall leans outwards
    let g = clamp(q * 1.55, 0.0, 1.0); let lean = 1.40 * g * g * g; let hinge = vec3f(d.x * 0.05, 0.0, d.y * 0.05);
    l = turned(l - hinge, vec3f(0.0, 1.0, 0.0), 0.5 * (fract(f.x * 7.3) - 0.5) * g * g); l = hinge + turned(l, normalize(vec3f(d.y, 0.0, -d.x)), lean);
    l.y -= 0.03 * g;
    let along = dot(rest.xz, vec2f(-d.y, d.x)) * 1.5; let far = 0.02 + a * H * 0.72 + 0.25 * dot(rest.xz, d); let x = far / (H * 0.62) - 0.35;
    goal = vec3f(d.x * far - d.y * along, (0.13 * H + 0.012) * max(1.0 - x * x * 1.6, 0.0) * (1.0 + 0.9 * big) + 0.010 * rough - 0.008
        - 0.012 * clamp(dot(rest.xz, d) * 50.0, -1.0, 1.0), d.y * far + d.x * along);
    v = smoothstep(0.55, 1.0, q + 0.25 * big); l = mix(l, goal, v);
  } else {                    // one side slides away, the rest stands a while
    let side = smoothstep(-0.35, 0.85, facing); goal = vec3f(goal.x + d.x * R * 0.75 * (0.35 + 0.65 * side), goal.y, goal.z
        + d.y * R * 0.75 * (0.35 + 0.65 * side));
    v = smoothstep(0.0, 1.0, clamp(q * 2.25 - 1.05 * (1.0 - side) - 0.45 * (1.0 - a) + 0.25 * big, 0.0, 1.0)); l = mix(l, goal, v);
    l.y -= 0.06 * H * 4.0 * v * (1.0 - v) * (0.7 + rough);
  }
  // the sea smooths it and takes it back, first what is small or far out
  let since = st.x - f.x - f.y; let low = 1.0 - 0.62 * smoothstep(1.0, 17.0, since) * v;
  let sunk = 0.09 * max(smoothstep(0.85, 1.0, c.x) * smoothstep(-4.35, -4.25, c.y) * smoothstep(-0.1 * f.y, 5.0, since),
      smoothstep(0.38, 0.34, H) * smoothstep(-0.12 * f.y, 5.0, since)) * v; let at = c.xy + l.xz; let slope = hump(hillU(at), st.y) - hump(u0, st.y);
  return vec4f(at.x, c.z + drop + l.y * low * (1.0 - st.z) - 0.16 * st.z - sunk + slope * v + under * (1.0 - v), at.y, v);
}
${HILL}`;
/** how deep the water stands. l: ground, hill, how far out; tide: level, reach on the beach, along the walls, how high it climbs; wash: the sheet over the words */
const TIDE = `
fn swell(p: vec2f, t: f32) -> f32 { return 0.0045 * sin(p.x * 7.0 - t * 1.3 + 1.6 * sin(p.y * 1.7 + t * 0.2))
    + 0.0032 * sin(p.x * 13.0 + p.y * 4.0 - t * 1.9) + 0.0020 * sin(p.y * 16.0 - p.x * 9.0 + t * 1.5)
    + 0.0014 * sin(p.x * 31.0 + p.y * 11.0 - t * 2.6); }
fn sheetEnd(z: f32, wash: vec4f) -> f32 { let k = (z - wash.z) / wash.w;
return wash.x + 0.55 * k * k + 0.05 * sin(z * 9.0 + 2.0) + 0.02 * sin(z * 23.0); }
fn hem(q: vec2f, l: vec4f, st: vec4f, main: f32, walls: f32, climb: f32) -> f32 {
  let ragged = 0.035 * sin(q.y * 4.1 + 1.0) + 0.022 * sin(q.y * 9.7 + q.x * 5.0) + 0.012 * sin(q.y * 21.0 - q.x * 13.0);
let line = -3.60 + 0.055 * sin(q.x * 3.7 + 1.0) + 0.035 * sin(q.x * 8.9 + 2.0) + 0.015 * sin(q.x * 23.0) - 0.22 * smoothstep(-0.75, -1.15, q.x)
    + 0.012 * walls; return max(l.z + main, min(l.z + walls, 0.26 + 3.6 * (line - q.y))) + ragged - 7.0 * max(hump(l.y, st.y) - climb, 0.0); }
fn filmOf(q: vec2f, l: vec4f, st: vec4f, tide: vec4f, wash: vec4f) -> f32 { let e = hem(q, l, st, tide.y, tide.z, tide.w);
let w = q.x - sheetEnd(q.y, wash); return max(clamp(e * 0.09, 0.0, 0.020),
    clamp(w * 0.05, 0.0, 0.0075) * wash.y * smoothstep(1.35, 1.0, abs(q.y - wash.z) / wash.w)); }`;
const landOf = `
fn landOf(t: texture_2d<f32>, smp: sampler, q: vec2f) -> vec4f { return textureSampleLevel(t, smp, (q - vec2f(${LAND.x.toFixed(2)}, ${
  LAND.z.toFixed(2)
})) / vec2f(${LAND.w.toFixed(2)}, ${LAND.d.toFixed(2)}), 0.0); }
fn groundNow(l: vec4f, st: vec4f) -> f32 { return l.x + hump(l.y, st.y) - hump(l.y, 0.0) + l.w * st.w; }`;
/** the world upside down, as wet sand and still water show it */
const GLASS = `
/** the sky with a few clouds, seen only in the water */
fn heaven(R: vec3f) -> vec3f { let p = R.xz / (max(R.y, 0.02) + 0.16) * vec2f(2.3, 1.7) + 3.0;
let r = vec2f(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8);
let f = 0.30 * noise(r) + 0.26 * noise(p * 1.4 + 9.0) + 0.24 * noise(r * 2.6 + 4.0) + 0.14 * noise(p * 5.6) + 0.08 * noise(r * 12.0);
let clear = mix(skyOf(R.y), vec3f(0.200, 0.440, 0.580), 0.66 * ss(0.12, 0.24, DAWN) * ss(1.0, 0.6, DAWN) * ss(0.05, 0.34, R.y));
return mix(clear, mix(vec3f(0.56, 0.68, 0.76), vec3f(1.36, 1.29, 1.14), ss(0.58, 0.72, f)), ss(0.570, 0.680, f) * ss(0.06, 0.22, R.y)); }
fn glassAt(mir: texture_2d<f32>, smp: sampler, wp: vec3f, n: vec3f, sky: vec3f, dull: f32) -> vec3f {
  let d = -wp.z; let at = vec2f((${F}.0 * wp.x / d + 480.0) / 960.0, (270.0 - ${HZ}.0 - ${F}.0 * (wp.y - ${TALL}) / d) / 540.0);
  let o = vec2f(n.x * 0.16, -n.z * 0.30); var s = vec4f(0.0);
  for (var i = 0; i < 4; i++) { let k = f32(i) - 1.5;
  s += textureSampleLevel(mir, smp, clamp(at + o + vec2f(0.0011 * k * dull, 0.0075 * k * dull), vec2f(0.001), vec2f(0.999)), 0.0); }
  s = s * 0.25; return sky * (1.0 - s.a) + unfilm(s.rgb / max(s.a, 0.001)) * s.a;
}`;
const CASTLE =
  `fn castle(wp: vec3f, rp: vec3f, nv: vec3f, a: vec4f, b: vec4f, c0: vec4f, m0: vec4f, sc: vec3f, eye: vec3f, low: f32, st: vec4f, sun: vec3f,
    day: vec2f, atlas: texture_2d<f32>, smp: sampler, shade: texture_2d<f32>) -> vec4f {
  light(sun, day); let dx = dpdx(a.xy); let dy = dpdy(a.xy); let wide = fwidth(rp); let small = ss(0.80, 0.46, c0.w);
  let whole = (1.0 - ss(0.02, 0.35, m0.x)) * (1.0 - small * ss(0.06, 0.42, m0.y));
  let gone = ss(0.35, 0.60, m0.x); let fw = length(mix(wide, fwidth(wp), gone)) * 0.55;
  var N = normalize(nv); N = select(N, -N, gone > 0.4 && N.y < 0.0); let V = normalize(eye - wp);
  if (m0.y > 0.0) { N = normalize(N - 2.0 * min(dot(N, V), 0.0) * V); } // where a falling wall folds, its skin would look away
  let T = normalize(vec3f(N.z + 0.0001, 0.0, -N.x));
  let B = cross(N, T);
  // ---- what the knife cut
  let e = max(1.0 / ${ATLAS}.0, 0.5 * max(length(dx), length(dy))); let deep = a.z * 2.0 * whole; let perM = a.w / ${ATLAS}.0; var uv = a.xy;
  let first = cut0(atlas, smp, uv, dx, dy) - 0.5; let vt = vec2f(dot(V, T), dot(V, B)) / max(dot(V, N), 0.35);
  uv = uv + vt * min(first, 0.1) * deep * perM * 0.8;
  let h = cut0(atlas, smp, uv, dx, dy); let hx = cut0(atlas, smp, uv + vec2f(e, 0.0), dx, dy) - cut0(atlas, smp, uv - vec2f(e, 0.0), dx, dy);
  let hy = cut0(atlas, smp, uv + vec2f(0.0, e), dx, dy) - cut0(atlas, smp, uv - vec2f(0.0, e), dx, dy);
  let round0 = cut0(atlas, smp, uv, dx * 7.0 + vec2f(0.0030, 0.0), dy * 7.0 + vec2f(0.0, 0.0030)); if (wp.y < low) { discard; }
  let cut = step(0.0001, a.z) * whole; let slope = vec2f(hx, hy) * deep * perM / (2.0 * e) * cut;
  let Ln = dot(SUN, N); let lt = vec2f(dot(SUN, T), dot(SUN, B)); let ll = max(length(lt), 0.001); var hid = 0.0;
  for (var k = 1; k <= 6; k++) { let d = 0.0030 * f32(k) * (0.7 + 0.3 * f32(k)); let hs = cut0(atlas, smp, uv + lt / ll * d * perM, dx, dy);
  hid = max(hid, (hs - h) * deep - d * max(Ln, 0.05) / ll); }
  let own = 1.0 - ss(0.0004, 0.0030, hid) * cut * ss(0.02, 0.22, Ln); let hole = ss(0.20, 0.05, h) * cut;
  let cav = clamp((round0 - h) * 3.2, -1.0, 1.0) * cut;
  // ---- the sand itself
  let face = normalize(cross(dpdx(rp), dpdy(rp)) + vec3f(0.0, 0.0, 0.0000001)); let gp = mix(rp, wp, gone); let an = abs(mix(face, N, gone));
  var q = select(vec2f(gp.z, gp.y), vec2f(gp.x, gp.y), an.z > an.x);
  q = select(q, gp.xz, an.y > max(an.x, an.z)); q += b.w * 13.0; let paved = step(0.5, b.z);
  let l0 = noise(q * 31.0); let lump = bump(q * 31.0, 0.35) * 1.15 * (1.0 - 0.5 * paved); let m1 = noise(q * 118.0);
  let mid = bump(q * 118.0, 0.4) * 0.95;
  let up = rp.y - c0.z; let foot = up + 0.055 * (noise(q * 7.0) - 0.5) + 0.02 * (noise(q * 26.0) - 0.5);
  let act = 4.0 * m0.y * (1.0 - m0.y) * step(0.0001, m0.y);
  let lick = ss(m0.z + 0.020, m0.z - 0.030, foot + 0.4 * paved); let edge = ss(0.012, 0.0, abs(foot - m0.z)) * 0.5;
  let wound = ss(0.03, 0.18, m0.x + 0.10 * (noise(q * 19.0) - 0.5)) * (1.0 - 0.25 * gone);
  let stone = grains(vec2f(a.x * 46.0, a.y * 46.0)); let gutter = paved * (1.0 - ss(0.05, 0.30, stone.w));
  let damp = clamp(max(0.98 * lick, 0.92 * wound) + 0.45 * max(cav, 0.0) + 0.16 * (1.0 - b.y) - 0.25 * max(-cav, 0.0) * (1.0 - lick) - 0.10
      - 0.16 * edge + 0.22 * (hash21(vec2f(b.w * 17.0, 3.0)) - 0.5) + paved * (0.22 * gutter - 0.10) + ss(0.42, 0.10, up) * 0.20, 0.0, 1.0);
  g_dry = mix(DRY, CREAM, clamp(ss(0.10, 0.62, rp.y - 0.04 + 0.10 * (noise(q * 3.0) - 0.5)) * 0.85 + 0.30 * max(-cav, 0.0) + 0.15 * max(N.y, 0.0)
      + 0.45 * paved, 0.0, 1.0));
  var alb = sand(q, fw, damp, 0.0038 * clamp(length(vec2f(c0.x, c0.y)) / 3.5, 1.0, 2.1));
  let layer = noise(vec2f(rp.y * 92.0 + 1.6 * noise(rp.xz * 4.0), b.w * 40.0)); alb *= 0.90 + 0.20 * layer * (1.0 - gone);
  alb *= 1.0 + 0.26 * max(-cav, 0.0); alb = mix(alb, alb * vec3f(0.36, 0.29, 0.24), hole); alb *= 1.0 - 0.24 * gutter;
  // ---- threads of dry sand run down in the wound
  let line = vec2f(dot(gp.xz, vec2f(T.x, T.z)) * 62.0 + 1.5 * noise(gp.xy * 9.0), gp.y * 5.0 + st.x * 1.9);
  let pour = act * small; // over a small one it runs like a veil
  let run = act * ss(0.60 - 0.34 * pour, 0.82 - 0.26 * pour, noise(line)) * ss(0.15, 0.6, 1.0 - N.y + 0.4 * pour);
  let r2 = act * (noise(line + vec2f(0.5, 0.0)) - noise(line - vec2f(0.5, 0.0)));
  let fine0 = clamp(0.0022 / max(fw, 0.0001), 0.0, 1.0);
  alb = mix(alb, mix(CREAM, DRY, 0.25) * (0.88 + 0.34 * fine0 * (noise(q * 210.0 + vec2f(0.0, st.x * 30.0)) - 0.5)), 0.62 * run);
  let tilt = (lump + mid) * (1.0 - 0.45 * lick) + g_tilt * (0.46 - 0.22 * lick) - slope * 0.9 + vec2f(r2 * 0.8 * fine0, 0.0) - paved * stone.xy * 0.55;
  let n = normalize(N + T * tilt.x + B * tilt.y);
  // ---- light
  let shadow = dark(shade, sc); let sunny = ss(-0.02, 0.14, Ln) * own * (1.0 - shadow); let dir = pow(dm(n, SUN), 0.85) * sunny;
  let ao = mix(b.x, 0.92, max(gone, 0.6 * ss(0.0, 1.0, m0.y))) * (1.0 - 0.62 * max(cav, 0.0)) * (1.0 - 0.55 * hole);
  let back = max(clamp(0.50 - 0.45 * n.y + 0.50 * dot(n.xz, vec2f(-0.25, 0.75)), 0.0, 1.2) * mix(0.45, 1.0, ss(0.75, 0.05, up)), 0.28);
  let see = 0.12 + 0.88 * ao;
  var c = alb * (SUNC * dir + (SKYC * (0.58 + 0.42 * n.y) * 1.05 + WARM * back) * see + WARM * 0.22 * (1.0 - see) * ss(0.0, 0.5, see));
  let H = normalize(SUN + V); let gl = clamp(max(lick, wound * 0.8), 0.0, 1.0) * (1.0 - hole) * (1.0 - 0.75 * gone);
  let n2 = normalize(N + T * tilt.x * 0.45 + B * tilt.y * 0.45);
  c += SUNC * pow(dm(n2, H), 22.0) * gl * sunny * 0.22 + skyOf(reflect(-V, n2).y) * (0.03 + 0.97 * pow(1.0 - dm(n2, V), 5.0)) * gl * see * 0.42;
  c += vec3f(1.0, 0.92, 0.78) * g_glint * pow(dm(normalize(n + vec3f(g_tilt, 0.0) * 0.5), H), 40.0) * sunny * 1.6;
  return vec4f(film(c), 1.0);
}
fn cut0(t: texture_2d<f32>, s: sampler, p: vec2f, x: vec2f, y: vec2f) -> f32 { return textureSampleGrad(t, s, p, x, y).r; }
${BASE}`;
const GROUND =
  `fn beach(wp: vec3f, nv: vec3f, a: vec4f, sc: vec3f, eye: vec3f, st: vec4f, licked: vec4f, wash: vec4f, name: vec4f, turn0: vec4f, rowA: vec4f,
    rowB: vec4f, rowC: vec4f, rowD: vec4f, sung: vec4f, sun: vec3f, day: vec2f, words: texture_2d<f32>, traces: texture_2d<f32>, land: texture_2d<f32>,
    mir: texture_2d<f32>, smp: sampler, shade: texture_2d<f32>) -> vec4f {
  light(sun, day); let fw = max(sqrt(length(dpdx(wp.xz)) * length(dpdy(wp.xz))), 0.0001); let N = normalize(nv); let V = normalize(eye - wp);
  let q = wp.xz; let l = landOf(land, smp, q);
  // ---- the words: before the sheet of water the old line, behind it the new one
  let old = step(0.5, turn0.z) * step(q.x, sheetEnd(q.y, vec4f(turn0.x, wash.y, wash.z, wash.w))); let second = q.y > mix(sung.z, sung.w, old);
  let r = select(select(rowA, rowB, second), select(rowC, rowD, second), old > 0.5);
  let shown = select(turn0.w * ss(turn0.y, turn0.y - 0.03, q.x), 1.0, old > 0.5);
  let wv = vec2f(q.x / r.x, (q.y - r.z) / r.y); let on = step(abs(wv.x), 1020.0) * step(abs(wv.y), 78.0) * step(0.0, r.w) * shown;
  let ws = vec2f(2048.0, 640.0);
  let wu = vec2f(0.5 + wv.x / ws.x, 1.0 - ((r.w + 0.5) * 160.0 + wv.y) / ws.y); let lod = clamp(log2(max(fw / r.x, 1.0)) , 0.0, 3.0);
  let we = 1.6 / ws; let done = max(ss(0.012, -0.012, q.x - select(sung.x, sung.y, second)), old);
  let w0 = look(words, smp, wu, lod) * on; let wx = (look(words, smp, wu + vec2f(we.x, 0.0), lod) - look(words, smp, wu - vec2f(we.x, 0.0), lod)) * on;
  let wy = (look(words, smp, wu - vec2f(0.0, we.y), lod) - look(words, smp, wu + vec2f(0.0, we.y), lod)) * on;
  let depth = mix(0.45, 1.0, done); let gx = (wx.g * 0.55 - wx.r * depth) * 1.5; let gz = (wy.g * 0.55 - wy.r * depth) * 1.5;
  let ink = ss(0.30, 0.62, w0.r);
  // ---- what is pressed into it
  let fs = vec2f(${FLOOR.w}, ${FLOOR.h}); let fu = vec2f((q.x - (${FLOOR.x})) / fs.x, 1.0 - (q.y - (${FLOOR.z})) / fs.y);
  var inF = step(0.002, fu.x) * step(fu.x, 0.998) * step(0.002, fu.y) * step(fu.y, 0.998); let fl = clamp(log2(max(fw * ${
    (FLOOR.px / FLOOR.w).toFixed(1)
  }, 1.0)), 0.0, 5.0); let fe = vec2f(1.2 / ${FLOOR.px}.0, 1.2 / ${FLOOR.py}.0);
  let trail = step(-3.55, q.y) * step(q.y, -2.60) * step(abs(q.x + 0.20), 0.30);
  inF *= mix(1.0 - step(q.x, -0.85) * step(q.y, -2.92) * step(name.x, q.x), step(q.y, name.y), trail);
  let mark = (look(traces, smp, fu, fl).r - 0.5) * inF;
  let mx = (look(traces, smp, fu + vec2f(fe.x, 0.0), fl).r - look(traces, smp, fu - vec2f(fe.x, 0.0), fl).r) * inF * 9.0;
  let mz = (look(traces, smp, fu - vec2f(0.0, fe.y), fl).r - look(traces, smp, fu + vec2f(0.0, fe.y), fl).r) * inF * 9.0;
  let press = ss(0.10, 0.80 - 0.25 * st.w, -mark * 2.0); let raised = ss(0.02, 0.22, mark) * step(q.x, -0.85) * step(q.y, -2.92);
  // ---- the sand; where the sea has been it shines
  let l0 = noise(q * 17.0); let lump = bump(q * 17.0, 0.3) * 0.55; let m1 = noise(q * 83.0); let mid = bump(q * 83.0, 0.4) * 0.60;
  let been = ss(-0.03, 0.10 + 0.22 * st.z, hem(q, l, st, licked.x, licked.y, licked.z) + 0.05 * (noise(q * 9.0) - 0.5));
  let near = ss(-3.62, -3.28, q.y) * 0.80; let calm = max(near * 0.80, been); let fresh = been * licked.w;
  let rq = q.y * 26.0 + q.x * 9.0 + 3.0 * noise(q * 2.2) + 1.2 * noise(q * 6.0);
  let rp = cos(rq) * (0.6 + 0.4 * sin(rq)) * 0.20 * ss(0.35, 0.65, noise(q * 1.3 + 11.0));
  let rim = clamp((w0.g - w0.r) * 1.2, 0.0, 1.0) * ss(0.25, 0.75, noise(q * 60.0));
  let damp = clamp(max(0.92 * been, near * 0.72 + 0.20 * (noise(q * 5.0) - 0.5) + 0.10 * (noise(q * 1.7) - 0.5)) + 0.08 - 0.40 * rim + 0.60 * press
      - 0.4 * max(mark * 2.0, 0.0), 0.0, 1.0);
  g_dry = mix(DRY, CREAM, 0.60 + 0.3 * noise(q * 2.0));
  var alb = mix(mix(g_dry, DAMP, damp) * (0.90 + 0.20 * noise(q * 41.0)), sands(q, fw, damp, 0.0030), 0.62);
  alb *= 0.93 + 0.14 * noise(q * vec2f(3.0, 9.0));
  let tilt = (lump + mid + vec2f(0.33, 1.0) * rp) * (1.0 - calm) + g_tilt * (0.36 - 0.22 * been);
  var n = normalize(N + vec3f(tilt.x - gx - mx, 0.0, tilt.y - gz - mz));
  let sh = 1.0 - dark(shade, sc); let Ln = dot(N, SUN); let dir = dm(n, SUN) * ss(-0.02, 0.10, Ln) * sh;
  let ao = mix(a.x, 1.0, ss(a.y - 1.0, a.y + 6.0, st.x));
  alb *= 1.0 - 0.82 * press; alb = mix(alb, mix(CREAM * (0.86 + 0.28 * noise(q * 260.0)), DAMP * vec3f(0.17, 0.14, 0.14), done), ink);
  alb *= 1.0 - 0.22 * DAWN * (1.0 - been); var c = alb * (SUNC * dir * 1.12 + (SKYC * (0.6 + 0.4 * n.y) * 1.05 + WARM * 0.32) * (0.08 + 0.92 * ao));
  // wet sand is a mirror, the fresher the clearer
  let tone = noise(q * vec2f(2.4, 7.0) + 5.0); let flatN = normalize(N + vec3f(tilt.x, 0.0, tilt.y) * 0.10 + vec3f(lump.x, 0.0, lump.y) * 0.05 * been);
  let R = reflect(-V, flatN); let fres = 0.03 + 0.97 * pow(1.0 - dm(flatN, V), 4.2);
  let gloss = max(fresh * (0.80 + 0.20 * tone), max(0.55 * been, 0.34 * near)) * (1.0 - ink) * (1.0 - press) * (1.0 - 0.90 * raised) * (1.0 - 0.6 * ss(0.02, 0.09, hump(l.y, st.y)));
  let slant = ss(0.02, 0.09, hump(l.y, st.y)); let seen0 = mix(glassAt(mir, smp, wp, flatN - N, heaven(R), 1.0 - 0.75 * fresh), skyOf(R.y), slant);
  c = mix(c, c * (1.0 - 0.85 * fresh) + seen0 * mix(fres, 0.92, 0.80 * ss(0.10, 0.92, fresh)), gloss);
  // sand and sky together must not turn mauve: green is never less than red and blue
  let grey = ss(0.45, 0.85, c.b / max(c.r, 0.01)); c.g = max(c.g, mix(c.g, mix(0.40, 0.50, grey) * c.r + mix(0.56, 0.53, grey) * c.b, been));
  let still = done * ss(0.55, 0.95, w0.r); let glide = 0.35 + 0.65 * noise(vec2f(q.x * 3.2 - q.y * 2.0, q.y * 6.0));
  let water0 = vec3f(0.010, 0.026, 0.028) + glassAt(mir, smp, wp, vec3f(0.02 * (noise(q * 24.0) - 0.5), 0.0, 0.0),
      skyOf(0.5) * vec3f(0.30, 0.55, 0.60), 0.3) * 0.20 * (0.5 + glide); c = mix(c, water0, still * 0.92);
  c += vec3f(0.40, 0.60, 0.62) * done * ink * (1.0 - still) * ss(0.1, -0.6, gz) * 0.40;
  c += vec3f(1.0, 0.92, 0.78) * g_glint * (1.0 - max(done * ink, 0.7 * been)) * step(0.985, fract(dot(V.xy, vec2f(31.0, 17.0)) + g_tilt.x * 3.0)) * sh
      * 1.2;
  return vec4f(film(c), 1.0);
}
fn look(t: texture_2d<f32>, s: sampler, p: vec2f, l: f32) -> vec2f { return textureSampleLevel(t, s, p, l).rg; }
${GLASS}${landOf}${TIDE}${HILL}${BASE}`;

const EDGE = `fn cutface(wp: vec3f, nv: vec3f, a: vec4f, eye: vec3f, sun: vec3f, day: vec2f) -> vec4f {
  light(sun, day);  let wide = fwidth(wp); let fw = length(wide) * 0.55; let N0 = normalize(nv); let u = a.x; let y = a.y; let q = vec2f(u, y);
  let T = normalize(vec3f(N0.z + 0.0001, 0.0, -N0.x)); let B = cross(N0, T);
  let bend = 0.010 * noise(vec2f(u * 2.2, 1.0)) + 0.006 * noise(vec2f(u * 9.0, 5.0)); let d = -y + bend;
  let l0 = noise(q * vec2f(26.0, 34.0)); let lump = bump(q * vec2f(26.0, 34.0), 0.35) * 0.9; let m0 = noise(q * 95.0);
  let mid = bump(q * 95.0, 0.4) * 1.1;
  let damp = clamp(0.35 + ss(0.02, 0.10, d) * 0.65, 0.0, 1.0); var alb = sand(q, fw, damp, 0.0038);
  let bed = noise(vec2f(u * 1.3, d * 150.0)); alb *= 0.78 + 0.40 * bed;
  let seam = ss(0.006, 0.0, abs(d - 0.038 - 0.004 * noise(vec2f(u * 14.0, 2.0)))); let sh = grains(q * vec2f(42.0, 78.0));
  let shell = step(0.30, sh.z) * ss(0.05, 0.16, sh.w) * ss(0.013, 0.007, abs(d - 0.040));
  alb = mix(alb, mix(vec3f(0.88, 0.80, 0.68), vec3f(0.78, 0.44, 0.33), step(0.86, sh.z)) * (0.7 + 0.4 * noise(q * 300.0)), shell);
  alb *= 1.0 - 0.35 * seam * (1.0 - shell);
  alb *= mix(vec3f(1.0), vec3f(0.50, 0.46, 0.42), ss(0.070, 0.074, d + 0.006 * noise(vec2f(u * 30.0, 7.0))));
  let run = ss(0.62, 0.80, noise(vec2f(u * 34.0, y * 2.5))) * ss(0.05, 0.09, d); alb *= 1.0 - 0.35 * run;
  let n = normalize(N0 + T * (lump.x + mid.x + g_tilt.x * 0.6 - shell * sh.x) + B * (lump.y + mid.y + g_tilt.y * 0.6 - shell * sh.y));
  let dir = dm(n, SUN) * ss(-0.12, 0.15, dot(N0, SUN));
  var c = alb * (SUNC * dir * 0.95 + SKYC * (0.75 + 0.25 * n.y) + WARM * (0.75 - 0.35 * n.y)) * (1.0 - 0.45 * ss(0.08, 0.16, d));
  let V = normalize(eye - wp); c += vec3f(0.7, 0.85, 0.9) * run * pow(dm(n, normalize(vec3f(-0.3, 0.5, 0.8))), 24.0) * 0.5;
  return vec4f(film(c), 1.0);
}
${BASE}`;
const WATER =
  `fn water(wp: vec3f, side: f32, eye: vec3f, st: vec4f, tide: vec4f, wash: vec4f, t: f32, thump: f32, crest: vec2f, sun: vec3f, day: vec2f,
    sc: vec3f, land: texture_2d<f32>, mir: texture_2d<f32>, smp: sampler, shade: texture_2d<f32>) -> vec4f {
  light(sun, day); let q = wp.xz; let l = landOf(land, smp, q); let g = groundNow(l, st); let level = tide.x + swell(q, t);
  let skin = filmOf(q, l, st, tide, wash); let come = hem(q, l, st, tide.y, tide.z, tide.w);
  let deep = max((level - g) * ss(-0.03, 0.01, come), skin); let fw = max(length(fwidth(wp)), 0.0001); let V = normalize(eye - wp);
  let thin = ss(0.022, -0.016, level - g);
  let wall = (level - g + 0.020) * ss(0.010, 0.034, level - g); // the cut side of the sea runs out to a point
  if (select(deep, wall - (level - wp.y), side > 0.5) <= 0.0002) { discard; }
  let e = 0.012; let s0 = swell(q, t); let calm = 1.0 - 0.55 * thin;
  let away = ss(0.010, 0.040, fw); let still0 = 1.0 - 0.72 * away;
  var n = vec3f((s0 - swell(q + vec2f(e, 0.0), t)) * still0, e, (s0 - swell(q + vec2f(0.0, e), t)) * still0); let go = vec2f(t * 0.5, t * 0.3);
  let q8 = vec2f(q.x * 0.8 - q.y * 0.6, q.x * 0.6 + q.y * 0.8) * 34.0 + 1.3 * noise(q * 13.0) + go; let f1 = noise(q8);
  n += vec3f(f1 - noise(q8 + vec2f(0.3, 0.0)), 0.0, f1 - noise(q8 + vec2f(0.0, 0.3))) * e * (0.35 + 0.5 * thump) * clamp(0.012 / fw, 0.0, 1.0) * (1.0 - away);
  n = normalize(vec3f(n.x * calm, n.y, n.z * calm));
  let path = deep / max(V.y, 0.25); let thick = 1.0 - exp(-path * 9.0);
  let body = mix(vec3f(0.115, 0.50, 0.43), vec3f(0.006, 0.170, 0.168), ss(0.02, 0.24, path)); let sh = 1.0 - 0.75 * dark(shade, sc);
  var c = body * (0.50 + 0.60 * sh) * (0.75 + 0.25 * day.y); var al = clamp(thick * 0.94 + 0.10 * thin, 0.0, 0.96);
  let fres = 0.02 + 0.98 * pow(1.0 - dm(n, V), 4.6); let R = reflect(-V, n);
  let mirror = glassAt(mir, smp, vec3f(wp.x, 0.035, wp.z), n - vec3f(0.0, 1.0, 0.0), heaven(R), 0.25);
  let w2 = clamp(fres * mix(1.1, 1.9, thin), 0.0, 0.88) * (1.0 - side); c = mix(c, mirror, w2 / max(w2 + al * (1.0 - w2), 0.001));
  al = w2 + al * (1.0 - w2);
  let glit = pow(dm(n, normalize(SUN + V)), 260.0); c += SUNC * glit * 0.8 * sh;
  // foam
  let fq = q * 17.0 + 1.5 * vec2f(noise(q * 7.0 + t * 0.1), noise(q * 7.0 + 7.0)) + 0.5 * vec2f(noise(q * 31.0), noise(q * 31.0 + 5.0));
  let l1 = grains(fq); let l2 = grains(fq * 2.7 + 3.0); let l3 = noise(fq * 9.0 + 1.0); let far = clamp(fw * 40.0, 0.0, 1.0);
  let full = 0.34 + 0.30 * noise(q * 5.0 + 30.0); let lace = max(ss(full, full + 0.13 + far * 0.2, length(l1.xy)),
      0.75 * ss(full + 0.08, full + 0.25, length(l2.xy)) * ss(0.35, 0.7, noise(q * 11.0))) * (0.72 + 0.40 * l3);
  let k = mix(1.0, 0.30, thin); let lip = ss(0.013 * k, 0.003 * k, deep + 0.004 * k * noise(q * 30.0));
  let band = ss(0.050 * k, 0.012 * k, deep) * ss(0.30, 0.62, noise(q * 3.3 + vec2f(0.0, 4.0)) + 0.25 * ss(0.03 * k, 0.01 * k, deep));
  let line2 = ss(0.016, 0.0, abs(deep - 0.074 + 0.022 * (noise(q * 2.6) - 0.5))) * ss(0.40, 0.60, noise(q * 2.3 + 20.0));
  let after = tide.w * 5.0 * ss(0.40, 0.75, noise(q * 2.1 + vec2f(t * 0.03, 3.0))) * ss(176.0, 184.0, st.x) * ss(214.0, 196.0, st.x) * lace;
  // when the great wave has broken: a flat sheet of foam runs over the sand, thick at its front, torn behind
  let rush = ss(184.2, 185.8, st.x) * ss(191.6, 188.6, st.x); let ahead = q.x - (crest.x + crest.y * (q.y + 4.4));
  let front = ss(1.9, 0.0, come) * step(-3.75, q.y); let boil = ss(0.95, 0.1, abs(ahead - 0.20)) * ss(188.6, 186.4, st.x);
  let run = vec2f(tide.y * 1.05, tide.y * 0.35); let torn = (q + run) * vec2f(11.0, 17.0) + 1.3 * vec2f(noise((q + run) * 8.0), noise((q + run) * 8.0 + 7.0));
  let hole = grains(torn); let small = grains(torn * 2.7 + 7.0); let tiny = noise(torn * 11.0);
  let cover = rush * max(front, boil) * (0.62 + 0.62 * noise((q + run) * vec2f(1.9, 3.4) + 2.0)); let gap = mix(0.95, 0.10, clamp(cover, 0.0, 1.0));
  let sheet = max(ss(gap, gap + 0.16, length(hole.xy)), 0.9 * ss(gap + 0.16, gap + 0.34, length(small.xy))) * ss(0.02, 0.16, cover) * (0.80 + 0.30 * tiny);
  let foam = clamp(lip * (0.62 + 0.5 * l3) + (band * mix(1.0, 0.45, thin) + line2 * (1.0 - away)) * lace + after + sheet, 0.0, 1.0) * (1.0 - side);
  let fc = vec3f(0.88, 0.91, 0.88) * (0.45 + 0.62 * sh) * (0.80 + 0.34 * l3) * (1.0 - 0.22 * sheet * ss(0.75, 0.30, length(small.xy)))
      * mix(vec3f(1.0, 0.93, 0.82), vec3f(1.0), DAWN);
  c = mix(c, fc, foam / max(foam + al * (1.0 - foam), 0.001)); al = foam + al * (1.0 - foam);
  // the cut side of the sea, like thick glass
  let glass = mix(vec3f(0.20, 0.62, 0.55), vec3f(0.020, 0.235, 0.230), ss(0.0, 0.085, tide.x - wp.y)); let line0 = ss(0.0070, 0.0020, level - wp.y);
  c = mix(c, glass * (0.9 + 0.25 * noise(vec2f(q.x * 9.0 + q.y * 6.0, wp.y * 60.0 + t * 0.2))) + vec3f(0.75, 0.90, 0.86) * line0 * 0.8, side);
  al = mix(al, 0.90, side);
  return vec4f(film(c), al);
}
${GLASS}${landOf}${TIDE}${HILL}${BASE}`;
/** the water in the lane: v along it, u across; `head` how far it has come */
const RILL = `fn rill(wp: vec3f, uv: vec4f, head: vec2f, eye: vec3f, t: f32, sun: vec3f, day: vec2f, sc: vec3f, shade: texture_2d<f32>) -> vec4f {
  light(sun, day); let u = uv.x; let v = uv.y; let V = normalize(eye - wp); let p = vec2f(u * 0.066, v * uv.z); let e = 0.06;
  let flow = p * vec2f(60.0, 26.0) + vec2f(0.0, t * 1.1); let h0 = noise(flow) + 0.5 * noise(flow * 2.3);
  let n = normalize(vec3f((h0 - noise(flow + vec2f(e, 0.0)) - 0.5 * noise((flow + vec2f(e, 0.0)) * 2.3)) * 1.8, 1.0,
      (h0 - noise(flow + vec2f(0.0, e)) - 0.5 * noise((flow + vec2f(0.0, e)) * 2.3)) * 1.8));
  let front = head.x - v - 0.05 * u * u + 0.03 * (noise(vec2f(u * 3.0, 4.0 + t * 0.2)) - 0.5);
  let brim = 0.98 - abs(u) + 0.10 * (noise(vec2f(v * 90.0, u)) - 0.5); let d = min(front * uv.z * 7.0, brim);
  if (d <= 0.0 || head.y <= 0.0) { discard; }
  let sh = 1.0 - 0.7 * dark(shade, sc); let fres = 0.05 + 0.95 * pow(1.0 - dm(n, V), 3.4); let R = reflect(-V, n);
  let l3 = grains(p * vec2f(150.0, 110.0) + vec2f(0.0, t * 1.6));
  let foam = clamp(ss(0.30, 0.05, front * uv.z * 7.0) + 0.75 * ss(0.22, 0.02, brim) * ss(0.35, 0.6, noise(vec2f(v * 60.0 + t, u * 2.0)))
      + ss(0.72, 0.86, noise(flow * vec2f(0.8, 0.5))) * 0.7, 0.0, 1.0) * (0.65 + 0.45 * ss(0.1, 0.45, length(l3.xy)));
  var c = mix(vec3f(0.030, 0.215, 0.205) * (0.55 + 0.6 * sh), mix(skyOf(R.y), vec3f(0.62, 0.42, 0.22), 0.35), clamp(fres * 1.3, 0.0, 0.8));
  c = mix(c, vec3f(0.90, 0.92, 0.88) * (0.5 + 0.55 * sh), foam); c += SUNC * pow(dm(n, normalize(SUN + V)), 120.0) * 0.7 * sh;
  return vec4f(film(c), clamp(0.80 + foam, 0.0, 1.0) * head.y * ss(0.0, 0.05, d));
}
${BASE}`;
/** the great wave: g.x along its crest, g.y from its back over the lip to its foot. big: hour, height, curl, spent */
const BREAKER = `fn breaker(g: vec2f, big: vec4f, t: f32, line: vec2f, ask: f32) -> vec4f {
  let p = ridge(g, big, t, line); if (ask < 0.5) { return p; }
  let a = ridge(g + vec2f(0.006, 0.0), big, t, line).xyz - ridge(g - vec2f(0.006, 0.0), big, t, line).xyz;
  let b = ridge(g + vec2f(0.0, 0.008), big, t, line).xyz - ridge(g - vec2f(0.0, 0.008), big, t, line).xyz; let m = cross(b, a);
  return vec4f(m / max(length(m), 0.000001), p.w);
}
fn bent(k: f32, a: vec2f, b: vec2f, c: vec2f, d: vec2f) -> vec2f {
  return 0.5 * (2.0 * b + (c - a) * k + (2.0 * a - 5.0 * b + 4.0 * c - d) * k * k + (3.0 * b - a - 3.0 * c + d) * k * k * k); }
fn ridge(g: vec2f, big: vec4f, t: f32, line: vec2f) -> vec4f {
  var A = array<vec2f, 12>(vec2f(1.05, -0.12), vec2f(0.82, 0.10), vec2f(0.52, 0.40), vec2f(0.24, 0.80), vec2f(0.02, 1.00), vec2f(-0.08, 0.98),
      vec2f(-0.17, 0.89), vec2f(-0.24, 0.76), vec2f(-0.31, 0.58), vec2f(-0.40, 0.34), vec2f(-0.55, 0.10), vec2f(-0.95, -0.03));
  var B = array<vec2f, 12>(vec2f(1.05, -0.12), vec2f(0.80, 0.12), vec2f(0.46, 0.48), vec2f(0.16, 0.90), vec2f(-0.16, 1.05), vec2f(-0.46, 0.95),
      vec2f(-0.62, 0.66), vec2f(-0.40, 0.82), vec2f(-0.15, 0.68), vec2f(-0.06, 0.34), vec2f(-0.25, 0.06), vec2f(-0.95, -0.03));
  let z = mix(-7.6, -2.45, g.x); let x = clamp(g.y, 0.0, 1.0) * 10.999; let i = i32(floor(x)); let k = x - floor(x);
  let wob = sin(z * 3.1 + t * 0.7) * 0.5 + sin(z * 7.3 - t * 0.5) * 0.3; let end0 = smoothstep(-7.6, -6.3, z) * (1.0 - smoothstep(-4.0, -2.9, z));
  let curl = clamp(big.z * (0.55 + 0.75 * end0) + 0.12 * wob * big.z, 0.0, 1.0);
  let i0 = max(i - 1, 0); let i2 = min(i + 1, 11); let i3 = min(i + 2, 11);
  let s = mix(bent(k, A[i0], A[i], A[i2], A[i3]), bent(k, B[i0], B[i], B[i2], B[i3]), curl); let high = big.y * end0 * (1.0 + 0.10 * wob);
  let wide = 0.16 + 0.80 * max(high, 0.62 * min(big.w, 1.0) * end0); // spent, it stays as broad as it was
  let rag = 0.036 * high * (sin(z * 13.0 + t * 1.3 + 2.0 * sin(z * 5.0)) + 0.8 * sin(z * 29.0 - t + 1.7 * sin(z * 11.0)) + 0.4 * sin(z * 61.0))
      * exp(-18.0 * (g.y - 0.55) * (g.y - 0.55) * 4.0);
  return vec4f(line.x + line.y * (z + 4.4) + 0.05 * wob + s.x * wide + rag, 0.020 + s.y * high + rag * 0.5, z + s.x * wide * -0.42, high);
}`;
const SURGE =
  `fn surge(wp: vec3f, nv: vec3f, g: vec2f, high: f32, big: vec4f, t: f32, eye: vec3f, low: f32, sun: vec3f, day: vec2f, sc: vec3f,
    shade: texture_2d<f32>) -> vec4f {
  light(sun, day); let V = normalize(eye - wp); var N = normalize(nv); N = N * sign(dot(N, V) + 0.00001); let out = abs(${F}.0 * wp.x / wp.z) - 431.0;
  if (high < 0.012 || out > 0.0 || wp.y < low) { discard; }
  let y = clamp((wp.y - 0.02) / max(high, 0.02), 0.0, 1.1); let along = g.x * 5.2; let lipAt = g.y - 0.545; let front = ss(0.46, 0.52, g.y);
  let rip = vec2f(along * 7.0 + 3.0 * noise(vec2f(along * 3.0, g.y * 9.0)), g.y * 30.0 - t * 0.8); let r0 = noise(rip) + 0.5 * noise(rip * 2.7);
  let n = normalize(N + vec3f(r0 - noise(rip + vec2f(0.3, 0.0)) - 0.5 * noise(rip * 2.7 + vec2f(0.8, 0.0)), 0.0, r0 - noise(rip + vec2f(0.0, 0.3))
      - 0.5 * noise(rip * 2.7 + vec2f(0.0, 0.8))) * mix(0.75 * ss(0.05, 0.30, g.y), 0.42, front));
  let sh = 1.0 - 0.55 * dark(shade, sc); let thin = ss(0.35, 1.0, y); let glow = thin * (0.45 + 0.55 * dm(-N, SUN)) + 0.25 * dm(N, SUN);
  var c = mix(vec3f(0.004, 0.120, 0.128), vec3f(0.070, 0.500, 0.420), clamp(glow * 0.95 + 0.12 * y, 0.0, 1.0)) * (0.65 + 0.55 * sh)
      * (0.7 + 0.3 * day.y); c *= 0.78 + 0.44 * noise(vec2f(along * 4.0 + 1.5 * noise(vec2f(along * 9.0, g.y * 12.0)), g.y * 11.0 - t * 0.2));
  c = mix(c, vec3f(0.33, 0.235, 0.120), ss(0.42, 0.02, y + 0.20 * (noise(vec2f(along * 5.0, g.y * 5.0)) - 0.5)) * 0.62 * front);
  let fres = 0.03 + 0.97 * pow(1.0 - dm(n, V), 4.6); c = mix(c, skyOf(reflect(-V, n).y * 0.8 + 0.15), clamp(fres, 0.0, 0.85));
  c += SUNC * pow(dm(n, normalize(SUN + V)), 400.0) * 0.3 * sh;
  // foam
  let pull = noise(vec2f(along * 21.0 + 2.0 * noise(vec2f(along * 6.0, g.y * 7.0)), g.y * 6.0 + t * 0.35));
  let warp = 1.6 * vec2f(noise(vec2f(along * 8.0, g.y * 11.0)), noise(vec2f(along * 9.0 + 5.0, g.y * 12.0)));
  let cell = grains(vec2f(along * 19.0, g.y * 30.0 - t * 0.6) + warp); let fine = noise(vec2f(along * 120.0, g.y * 150.0 - t * 1.3));
  let lace = max(ss(0.22, 0.02, cell.w) * ss(0.28, 0.58, noise(vec2f(along * 4.0 + 7.0, g.y * 9.0))),
      big.w * ss(0.30, 0.62, 0.6 * noise(vec2f(along * 24.0, g.y * 34.0 - t)) + 0.45 * noise(vec2f(along * 71.0, g.y * 90.0 - t * 1.6))))
      * (0.7 + 0.45 * fine);
  let threads = ss(0.62, 0.78, pull) * ss(0.10, 0.85, y) * 0.85;
  let lip = ss(0.100, 0.022, abs(lipAt) + 0.045 * (noise(vec2f(along * 14.0, 3.0 + t * 0.4)) - 0.5));
  let toe = ss(0.80, 0.97, g.y + 0.10 * (noise(vec2f(along * 10.0, t * 0.6)) - 0.5));
  let broken = big.w * ss(0.30, 0.75, noise(vec2f(along * 4.0, g.y * 6.0)) + 0.6 * big.w);
  let foam = clamp(lip * (0.75 + 0.4 * lace) * big.z + threads * (0.25 + 0.75 * lace) * big.z + (toe + broken) * (0.35 + 0.75 * lace), 0.0, 1.0);
  c = mix(c, vec3f(0.92, 0.94, 0.90) * (0.40 + 0.62 * sh * (0.55 + 0.45 * dm(N, SUN))) * (0.80 + 0.32 * fine)
      * mix(vec3f(1.0, 0.93, 0.82), vec3f(1.0), DAWN), foam);
  let al = max(mix(0.95, 0.98, front), foam) * ss(0.012, 0.05, high) * ss(0.0, mix(0.03, 0.10, front), y + foam * 0.2)
      * ss(1.3 * big.w - 1.5, 1.3 * big.w - 1.2, 0.6 * noise(vec2f(along * 13.0, g.y * 16.0)) + 0.4 * noise(vec2f(along * 47.0, g.y * 60.0)));
  return vec4f(film(c), clamp(al, 0.0, 1.0));
}
${BASE}`;
/** rock salt: milky inside, clear at the edges */
const SALT =
  `fn saltAt(wp: vec3f, nv: vec3f, u0: vec4f, k: vec2f, eye: vec3f, sc: vec3f, low: f32, sun: vec3f, day: vec2f, shade: texture_2d<f32>) -> vec4f {
  light(sun, day); let N = normalize(nv); let V = normalize(eye - wp); let size = k.y; let ex = u0.z - abs(u0.x); let ey = u0.w - abs(u0.y);
  let e = min(ex, ey); let w = max(fwidth(u0.x), fwidth(u0.y)); if (wp.y < low) { discard; }
  let gx = dpdx(wp); let gy = dpdy(wp); let ux = vec2f(dpdx(u0.x), dpdx(u0.y)); let uy = vec2f(dpdy(u0.x), dpdy(u0.y));
  let det = ux.x * uy.y - uy.x * ux.y; let safe = select(det, 0.0000001, abs(det) < 0.0000001); let ax = normalize((gx * uy.y - gy * ux.y) / safe);
  let ay = normalize((gy * ux.x - gx * uy.x) / safe);
  let bevel = ss(max(size * 0.05, w * 1.3), 0.0, e); let n = normalize(N
      + (ax * sign(u0.x) * step(ex, ey) + ay * sign(u0.y) * step(ey, ex)) * 0.75 * bevel
      + (ax * (noise(u0.xy * 190.0 + k.x * 9.0) - 0.5) + ay * (noise(u0.yx * 170.0 + k.x * 7.0) - 0.5)) * 0.16);
  // the core is milk, and the milk thins out towards the edges, where one looks through
  let own = fract(k.x * 53.7 + 0.13); let I = refract(-V, n, 0.65); let deep = clamp(e / max(min(u0.z, u0.w), 0.0001), 0.0, 1.0);
  let at = u0.xy / max(size, 0.0001); let cloud = noise(at * 1.9 + own * 50.0) * 0.62 + noise(at * 5.3 + own * 20.0) * 0.38;
  let milk = clamp(ss(-0.10, 0.80, deep + 1.15 * (cloud - 0.5)) * (0.78 + 0.22 * fract(k.x * 19.0)), 0.0, 1.0) * ss(0.0008, 0.0070, size) + 0.05;
  let sh = 1.0 - dark(shade, sc); let lit = dm(n, SUN); let bed = mix(vec3f(0.42, 0.33, 0.22), vec3f(0.92, 0.74, 0.50), sh);
  let clear = mix(bed, skyOf(0.30 + 0.4 * abs(I.x)) * 1.12, ss(-0.70, 0.05, I.y) * 0.72) * vec3f(0.90, 0.95, 0.91) * (0.74 + 0.40 * sh);
  // light goes round inside: no face is quite dark
  let glow = SUNC * (0.13 + 0.50 * lit + 0.12 * dm(-N, SUN)) * (0.50 + 0.50 * sh) + SKYC * (0.86 + 0.50 * n.y) + WARM * 0.34 * (1.0 - n.y);
  var c = mix(clear, vec3f(0.95, 0.95, 0.93) * glow, milk);
  let fres = 0.045 + 0.955 * pow(1.0 - dm(n, V), 5.0); let M = reflect(-V, n); c = mix(c, skyOf(M.y) * 1.2, fres * 0.9);
  // planes of cleavage: a step of light across the face
  let split = fract(dot(u0.xy, vec2f(0.55 + own, 1.3 - own)) * (26.0 + 30.0 * own) + own * 9.0);
  c *= 1.0 + 0.10 * (step(0.62, split) - 0.4) * ss(0.10, 0.30, deep);
  let flash = step(0.76, own) * ss(0.15, 0.75, 0.5 + 0.35 * u0.x / max(u0.z, 0.0001) - 0.30 * u0.y / max(u0.w, 0.0001) + 0.5 * (cloud - 0.5));
  c += SUNC * 1.30 * flash * (0.40 + 0.60 * sh) * mix(0.45, 1.0, step(0.0, dot(N, SUN)));
  c += SUNC * (pow(dm(M, SUN), 50.0) + 0.55 * bevel * pow(dm(M, SUN), 3.0) + 0.16 * bevel * lit) * sh;
  return vec4f(film(c), 1.0);
}
${BASE}`;
const SHELL =
  `fn shell(wp: vec3f, nv: vec3f, k: vec4f, here: f32, eye: vec3f, sc: vec3f, sun: vec3f, day: vec2f, near: f32, shade: texture_2d<f32>) -> vec4f {
  light(sun, day);  let V = normalize(eye - wp); var N = normalize(nv); let rib = sin(k.x * 69.0); let ring = noise(vec2f(k.y * 9.0, k.w * 30.0));
  var alb = mix(vec3f(0.92, 0.84, 0.74), mix(vec3f(0.86, 0.52, 0.42), vec3f(0.80, 0.62, 0.40), step(0.5, k.w)),
      ss(0.35, 0.65, ring) * 0.62 * step(0.25, k.w));
  alb = mix(alb, alb * (0.80 + 0.20 * rib), step(k.z, 0.5));
  let peb = mix(vec3f(0.115, 0.135, 0.135), vec3f(0.62, 0.60, 0.55), step(0.55, k.w)) * (0.8 + 0.4 * noise(wp.xz * 900.0));
  alb = mix(alb, peb, step(0.5, k.z) * step(k.z, 2.5));
  let sh = 1.0 - dark(shade, sc); let l = dm(N, SUN) * sh;
  var c = alb * (SUNC * l * 1.05 + SKYC * (0.6 + 0.4 * N.y) + WARM * 0.7) * (0.55 + 0.45 * clamp(N.y + 0.5, 0.0, 1.0));
  c += vec3f(1.0, 0.95, 0.88) * pow(dm(N, normalize(SUN + V)), 50.0) * 0.5 * sh; c *= 1.0 + 0.45 * near;
  c = mix(DAMP * (0.5 + 0.9 * l) * 0.95, c, clamp(0.16 + 0.84 * here + 0.35 * near, 0.0, 1.0)); return vec4f(film(c), 1.0);
}
${BASE}`;
const MAN = `fn man(wp: vec3f, nv: vec3f, k: vec4f, eye: vec3f, sc: vec3f, low: f32, sun: vec3f, day: vec2f, shade: texture_2d<f32>) -> vec4f {
  light(sun, day); if (wp.y < low) { discard; }  let V = normalize(eye - wp); var N = normalize(nv); N = N * sign(dot(N, V) + 0.0001);
  let g = noise(k.yz * vec2f(60.0, 90.0));
  var alb = vec3f(0.66, 0.60, 0.49); alb = select(alb, vec3f(0.400, 0.008, 0.024), k.x > 0.5); alb = select(alb, vec3f(0.46, 0.24, 0.13), k.x > 1.5);
  alb = select(alb, vec3f(0.86, 0.46, 0.075), k.x > 2.5);
  alb = select(alb, mix(vec3f(0.34, 0.20, 0.095), vec3f(0.62, 0.43, 0.23), k.w) * (0.78 + 0.34 * noise(vec2f(k.y * 38.0, k.z * 3.0))), k.x > 3.5);
  alb = select(alb, vec3f(0.42, 0.27, 0.11) * (0.45 + 0.9 * step(0.45, fract(k.y * 14.0 + k.z * 0.6))), k.x > 4.5);
  alb = select(alb, vec3f(0.110, 0.085, 0.070), k.x > 5.5); alb = select(alb, vec3f(0.33, 0.29, 0.25), k.x > 6.5);
  let sh = 1.0 - dark(shade, sc); let l = dm(N, SUN); let thin = select(0.0, 0.35 * dm(-N, SUN), k.x > 0.5 && k.x < 1.5);
  var c = alb * (0.88 + 0.24 * g) * (SUNC * (l * sh + thin) + SKYC * (0.62 + 0.38 * N.y) + WARM * (0.75 - 0.30 * N.y));
  if (k.x > 2.5 && k.x < 3.5) { let y = reflect(-V, N).y;
  c = vec3f(0.95, 0.56, 0.165) * (mix(vec3f(0.26, 0.17, 0.10), skyOf(y) * 1.5, ss(-0.12, 0.16, y)) * 0.8 + SUNC * 0.42 * l * sh)
      + vec3f(1.0, 0.88, 0.60) * pow(dm(N, normalize(SUN + V)), 40.0) * 1.2 * sh; }
  return vec4f(film(c), 1.0);
}
${BASE}`;
const COIN =
  `fn coin(q: vec2f, wp: vec3f, nv: vec3f, tx0: vec3f, ty0: vec3f, going: f32, hot: f32, eye: vec3f, sc: vec3f, sun: vec3f, day: vec2f,
    shade: texture_2d<f32>) -> vec4f {
  light(sun, day); g_dry = mix(DRY, CREAM, 0.5);  let r = length(q); let V = normalize(eye - wp); var N = normalize(nv);
  let top = step(r, 0.985) * step(0.5, dot(N, cross(tx0, ty0))); let w = fwidth(q.x) + fwidth(q.y);
  // the height of its face
  let e = max(0.02, w); let h0 = face(q, going); let slope = vec2f(face(q + vec2f(e, 0.0), going) - face(q - vec2f(e, 0.0), going),
      face(q + vec2f(0.0, e), going) - face(q - vec2f(0.0, e), going)) / (2.0 * e) * 0.115 * top; let dent = (noise(q * 5.0 + 3.0) - 0.5) * 0.09;
  N = normalize(N - tx0 * (slope.x + dent * top) - ty0 * (slope.y + dent * 0.7 * top)); let sh = 1.0 - dark(shade, sc); let R = reflect(-V, N);
  let low = (1.0 - ss(0.15, 0.7, h0)) * top; let old = clamp(low * 0.72 + 0.34 * (noise(q * 3.1 + 5.0) - 0.45) + 0.10 * (noise(q * 14.0) - 0.5), 0.0,
      1.0);
  let brass = mix(vec3f(0.90, 0.565, 0.200), vec3f(0.180, 0.120, 0.058), old);
  let world = mix(mix(vec3f(0.34, 0.22, 0.12), vec3f(1.0, 0.93, 0.80), ss(-0.10, 0.22, R.y)), vec3f(0.42, 0.58, 0.66), ss(0.30, 0.85, R.y));
  var c = brass * (world * 0.80 + SUNC * dm(N, SUN) * 0.50 * sh) + vec3f(1.0, 0.88, 0.60) * pow(dm(N, normalize(SUN + V)), 34.0) * 0.9 * sh
      * (1.0 - 0.8 * old); c *= 1.0 + 0.28 * hot;
  // sand has stuck to its foot
  let lodged = ss(-0.60, -0.92, q.y + 0.20 * (noise(q * 7.0) - 0.5))
      + 0.9 * low * ss(0.10, -0.25, q.y + 0.5 * q.x + 0.5 * (noise(q * 6.0 + 8.0) - 0.5)) * ss(0.60, 0.72, r) * step(r, 0.9);
  let grit = sand(q * 0.11, w * 0.055, 0.45, 0.0040);
  c = mix(c, grit * (SUNC * dm(normalize(nv), SUN) * sh + SKYC + WARM * 0.5), clamp(lodged, 0.0, 1.0)); return vec4f(film(c), 1.0);
}
fn face(q: vec2f, going: f32) -> f32 {
  let r = length(q); let rim = ss(0.79, 0.87, r) * ss(1.0, 0.93, r); let a = atan2(q.y, q.x) * 36.0 / 6.2831853;
  let bead = ss(0.034, 0.012, length(vec2f((fract(a) - 0.5) * 6.2831853 * 0.735 / 36.0, r - 0.735)));
  let tri = max(-q.x - 0.27, abs(q.y) * 0.866 + q.x * 0.5 - 0.25); let bars = max(abs(abs(q.x) - 0.20) - 0.095, abs(q.y) - 0.37);
  let d = mix(tri, bars, going); return max(max(rim, bead * 0.7), ss(0.035, -0.065, d));
}
${BASE}`;
const CLOTH = `fn cloth(wp: vec3f, nv: vec3f, k: vec4f, sc: vec3f, low: f32, sun: vec3f, day: vec2f, shade: texture_2d<f32>) -> vec4f {
  light(sun, day); if (wp.y < low) { discard; }  let N = normalize(nv); let red = vec3f(0.370, 0.006, 0.020); let wood = vec3f(0.36, 0.22, 0.11);
  let sh = 1.0 - dark(shade, sc); let fold = step(0.5, k.w) * (0.16 * sin(k.y * 19.0 + 2.0 * k.x) * (0.4 + 0.6 * k.x));
  let l = clamp(abs(dot(N, SUN)) + fold, 0.0, 1.0);
  let hem = step(0.5, k.w) * max(step(abs(abs(k.y - 0.5) - 0.40), 0.035), step(abs(k.x + 0.14 * (0.5 - abs(k.y - 0.5)) - 0.90), 0.012));
  let alb = mix(mix(red * (0.86 + 0.28 * noise(k.xy * vec2f(34.0, 60.0))), vec3f(0.62, 0.36, 0.10), hem), wood, step(0.5, k.z));
  let c = alb * (SUNC * (0.25 + 0.80 * l) * (0.25 + 0.75 * sh) + SKYC * 0.8 + WARM * 0.5); return vec4f(film(c), 1.0);
}
${BASE}`;
const WIND =
  `fn wind(p: vec3f, k: vec4f, d: vec3f, t: f32, w: f32) -> vec3f { let s = k.x; if (k.w > 0.5) {
let b = (0.4 + 0.6 * sin(t * (1.1 + w) + d.z) + 0.5 * sin(s * 5.0 - t * (2.0 + 3.0 * w) + d.z)) * s * (0.006 + 0.034 * w * w);
return p + vec3f(d.x, 0.0, d.y) * max(b, -0.004 * s) + vec3f(0.35 * b, 0.0, 0.0); } let hang = (1.0 - w) * s;
let a = sin(s * 7.0 - t * (3.0 + 4.0 * w) + d.z * 9.0) * 0.022 * s * (0.4 + w);
return p + vec3f(d.x * s * (1.0 - 0.55 * hang) , -0.075 * hang * s + a * 0.4, d.y * s) + vec3f(0.0, 0.0, a); }`;
/** grains and drops. b: hour, life, kind (0 sand, 1 spray), size in px; v: how it starts */
const FLY = `fn fly(o: vec3f, b: vec4f, v: vec3f, c: vec2f, s: f32) -> vec4f {
  let age = (s - b.x) / b.y; if (age <= 0.0 || age >= 1.0) { return vec4f(0.0, -5.0, -6.0, 0.0); } let t = age * b.y;
  let g = select(0.80, 0.42, b.z > 0.5); var p = o + v * t + vec3f(0.0, -0.5 * g * t * t, 0.0); p.y = max(p.y, 0.012);
  let px = b.w * (1.0 - 0.4 * age); return vec4f(p.x + c.x * px * -p.z / ${F}.0, p.y + c.y * px * -p.z / ${F}.0, p.z, age);
}`;
const SPECK = `fn speck(c: vec2f, b: vec4f, age: f32, wp: vec3f, sun: vec3f, day: vec2f, sc: vec3f, shade: texture_2d<f32>) -> vec4f {
  light(sun, day); let r = length(c); if (r > 1.0) { discard; } let sh = 1.0 - 0.7 * dark(shade, sc); let k = fract(b.x * 37.7 + b.w * 11.0);
  let grain = mix(CREAM, mix(DRY, DAMP, 0.5), k) * (SUNC * 0.55 * sh + SKYC * 0.7);
  let drop = vec3f(0.90, 0.95, 0.94) * (0.42 + 0.55 * sh * (0.7 - 0.3 * c.x));
  return vec4f(film(mix(grain, drop, step(0.5, b.z))), mix(1.0, 0.85, step(0.5, b.z)) * ss(1.0, 0.82, age) * ss(1.0, 0.7, r));
}
${BASE}`;

// ---- the tale: tables [second, value …], in the seconds of the song it was made for
const TALE = {
  level: [[0, -0.006], [60, 0.0], [168, 0.012], [172, -0.022], [178, 0.030], [190, 0.034], [196, 0.014], [224, 0.010], [234, -0.010], [242, -0.012]],
  beach: [
    [0, 0],
    [13, 0.02],
    [60, 0.14],
    [96, 0.22],
    [104, 0.42],
    [110, 0.28],
    [138, 0.34],
    [168, 0.40],
    [172, -0.10],
    [178, 1.2],
    [182, 1.75],
    [185, 1.90],
    [187, 2.62],
    [189, 4.2],
    [190.4, 5.0],
    [191.2, 5.0],
    [193.6, 0.75],
    [197, 0.45],
    [222, 0.40],
    [226, 0.55],
    [234, 0.05],
    [242, 0.0],
  ],
  walls: [
    [0, 0],
    [94, 0.2],
    [99, 0.9],
    [110, 1.25],
    [124, 1.9],
    [138, 2.7],
    [150, 3.2],
    [168, 3.5],
    [172, 2.4],
    [180, 4.2],
    [187, 5.0],
    [216, 5.0],
    [225, 4.4],
    [234, 0.10],
    [242, 0.0],
  ],
  climb: [[0, 0.006], [100, 0.010], [138, 0.030], [168, 0.050], [182, 0.12], [190, 0.17], [200, 0.09], [210, 0.045], [216, 0.035], [226, 0.02], [242, 0.0]],
  cut: [[0, 0], [150, 0], [178, 0.06], [192, 0.24], [204, 0.32], [214, 0.52], [222, 0.72], [230, 1.0], [242, 1.0]],
  clean: [[0, 0], [221, 0], [231, 1], [242, 1]],
  fresh: [[0, 0.10], [100, 0.22], [168, 0.42], [190, 0.72], [224, 0.72], [232, 1.0], [242, 1.0]],
  rill: [[0, 0], [96, 0], [99, 0.22], [104, 0.30], [112, 0.38], [138, 0.70], [160, 0.86], [170, 0.93], [178, 1.1]],
  door: [[0, 0.06], [96.4, 0.06], [98.0, 1.9], [99.4, 1.65], [104, 1.75]],
  dawn: [[0, 0], [60, 0.05], [168, 0.12], [186, 0.22], [205, 0.45], [224, 0.72], [236, 1], [242, 1]],
  sun: [[0, -0.920, 0.330, 0.270], [100, -0.920, 0.345, 0.280], [180, -0.900, 0.370, 0.300], [224, -0.840, 0.450, 0.320], [
    242,
    -0.780,
    0.520,
    0.380,
  ]],
  wave: [[0, 0], [171, 0], [175, 0.30], [179.5, 0.74], [183.2, 0.71], [185.0, 0.36], [186.3, 0.07], [187, 0]],
  curl: [[0, 0], [175, 0], [179.5, 0.85], [183.4, 1], [186, 0.3], [194, 0]],
  spent: [[0, 0], [181.5, 0], [184.4, 0.6], [185.4, 1], [186.9, 2]],
};
const tell = (name, s) => along(TALE[name], clip(s, 0, 242)),
  CHORUS = [[68.7, 92.8], [138.5, 168], [195, 223.8]],
  sings = (s) => Math.max(...CHORUS.map(([a, b]) => ramp(s, a - 1.2, a + 0.8) * (1 - ramp(s, b - 0.6, b + 1.6))));

export default function ({ THREE, TSL, kit }) {
  const T = TSL,
    song = kit.song,
    lines = song.lines,
    end = song.duration || 242,
    V3 = (...a) => T.uniform(new THREE.Vector3(...a)),
    V4 = (...a) => T.uniform(new THREE.Vector4(...a));
  /** any other song tells the tale in its own length */
  const tale = (t) => (Math.abs(end - 242) < 4 ? t : clip(t / end) * 242);
  const scene = kit.layer({ fov: 2 * Math.atan(270 / F) * 180 / Math.PI, at: [0, TALL, 0], look: [0, TALL, -1], near: 0.4, far: 30 }),
    eye = V3(0, TALL, 0),
    time = T.uniform(0),
    gust = T.uniform(0.5),
    thump = T.uniform(0);
  const st = V4(0, 0, 0, 0),
    tide = V4(0, 0, 0, 0),
    licked = V4(0, 0, 0, 0),
    wash = V4(9, 0, -2.72, 0.50),
    name = V4(9, -9, 0, 0),
    crest = T.uniform(new THREE.Vector2(0, 0)), // the great wave: where its crest crosses, how much it slants
    turn = V4(-9, 9, 0, 0),
    sun = V3(-0.9, 0.3, 0.2),
    day = T.uniform(new THREE.Vector2(0, 1));
  const seen = (x, y, z) => [F * x / -z, HZ + F * (y - TALL) / -z];
  scene.camera.setViewOffset(960, 540, 0, HZ, 960, 540);

  // ---- the city as one mesh
  const city = build(), S = city.S, sky = skyOf(S);
  for (let i = 0; i < S.count; i++) S.b[i * 4] = sky(S.p[i * 3], S.p[i * 3 + 1], S.p[i * 3 + 2], S.n[i * 3], S.n[i * 3 + 1], S.n[i * 3 + 2]);
  const geo = (p, n, more, index) => {
    const g = kit.keep(new THREE.BufferGeometry());
    for (const [as, a, k] of [["position", p, 3], ["normal", n || p, 3], ...more]) g.setAttribute(as, new THREE.Float32BufferAttribute(a, k));
    g.setIndex(index);
    return g;
  };
  const cityGeo = geo(S.p, S.n, [["aCut", S.a, 4], ["aPlace", S.b, 4], ["aRoot", S.c, 4], ["aFate", S.f, 4]], S.ix);

  // ---- what the sun sees: heights along its rays
  const sunX = V3(1, 0, 0),
    sunY = V3(0, 1, 0),
    fitA = V3(0, 0, 0),
    fitB = V3(1, 1, 1),
    toSun = (p, bias) => {
      const q = T.vec3(p.dot(sunX), p.dot(sunY), p.dot(sun)).sub(fitA).div(fitB);
      return T.vec3(q.x, q.y, q.z.add(bias));
    };
  const CASTS = [];
  for (let i = 0; i < S.p.length; i += 3 * 61) CASTS.push(S.p[i], S.p[i + 1], S.p[i + 2]);
  for (const [x, y] of [[-400, -165], [250, -196], [-300, -80], [240, -80]]) {
    const [a, b] = flat([x, y]);
    CASTS.push(a, 0.0, b, a, 0.25, b);
  }
  let sunIs = -1;
  const turnSun = (s) => {
    if (Math.abs(s - sunIs) < 1e-4) return;
    sunIs = s;
    const v = tell("sun", s),
      l = Math.hypot(...v),
      a = v.map((x) => x / l),
      h = Math.hypot(a[0], a[2]),
      X = [a[2] / h, 0, -a[0] / h],
      Y = [a[1] * X[2] - a[2] * X[1], a[2] * X[0] - a[0] * X[2], a[0] * X[1] - a[1] * X[0]];
    sun.value.set(...a);
    sunX.value.set(...X);
    sunY.value.set(...Y);
    [X, Y, a].forEach((d, k) => {
      let lo = 1e9, hi = -1e9;
      for (let i = 0; i < CASTS.length; i += 3) {
        const q = d[0] * CASTS[i] + d[1] * CASTS[i + 1] + d[2] * CASTS[i + 2];
        if (q < lo) lo = q;
        if (q > hi) hi = q;
      }
      const c = "xyz"[k];
      fitA.value[c] = (lo + hi) / 2;
      fitB.value[c] = (hi - lo) / 2 * 1.03;
    });
  };
  const pass = (world, cam, w, h, filter) => {
    const shot = T.pass(world, cam, { samples: 1 }), rt = shot.renderTarget;
    shot.updateBeforeType = "render";
    shot.setSize = () => rt.setSize(w, h);
    shot.setSize();
    rt.texture.minFilter = rt.texture.magFilter = filter;
    const m = kit.keep(new THREE.MeshBasicNodeMaterial({ transparent: true }));
    m.fragmentNode = shot.getTextureNode().mul(0);
    const x = new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(0.001, 0.001)), m);
    x.position.set(0, 0.6, -6);
    x.frustumCulled = false;
    x.renderOrder = -9;
    scene.add(x);
    return rt.texture;
  };
  const dim = new THREE.Scene(),
    upside = new THREE.Scene(),
    PLANE = 0.036,
    shade = pass(dim, new THREE.OrthographicCamera(-1, 1, 1, -1, -1.2, 1.2), 2048, 2048, THREE.NearestFilter),
    mirror = pass(upside, scene.camera, 960, 540, THREE.LinearFilter);
  const lay = (world, g, place, frag, o = {}) => {
    const m = kit.keep(new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, transparent: !!o.clear, depthWrite: !o.clear || !!o.solid }));
    if (place) m.positionNode = place;
    m.fragmentNode = frag;
    const x = new THREE.Mesh(g, m);
    x.frustumCulled = false;
    x.renderOrder = o.order ?? 0;
    world.add(x);
    return x;
  };
  /** a thing, its shadow, and itself upside down for the wet sand. look(eye, low) → its colour */
  const things = (g, place, look, o = {}) => {
    const out = [lay(scene, g, place, look(eye, T.float(-9)), o)];
    if (o.shadow !== false) {
      const q = T.varying(toSun(place, 0));
      out.push(lay(dim, g, toSun(place, 0), T.vec4(q.z, 1, 0, 1)));
    }
    if (o.mirror) {
      out.push(
        lay(upside, g, T.vec3(place.x, T.float(2 * PLANE).sub(place.y), place.z), look(T.vec3(0, 2 * PLANE - TALL, 0), T.float(PLANE)), {
          clear: o.clear,
          solid: 1,
        }),
      );
    }
    return { show: (v) => out.forEach((x) => (x.visible = v)) };
  };
  const P = T.positionGeometry,
    Nn = T.normalGeometry,
    attr = (n, k = "vec4") => T.varying(T.attribute(n, k)),
    tx = (t) => T.texture(t),
    sm = (t) => T.sampler(T.texture(t)),
    vy = (n) => T.varying(n),
    lit = (at, bias) => ({ wp: vy(at), sc: vy(toSun(at, bias)), sun, day, shade: tx(shade) });
  const atlas = kit.canvas(ATLAS, ATLAS, sheet, 1);
  atlas.colorSpace = THREE.NoColorSpace;
  atlas.anisotropy = 4;
  const fallen = T.wgslFn(FALLEN),
    castle = T.wgslFn(CASTLE),
    falls = (p, n, c, f, ask) => fallen({ p, n, c, f, st, ask: T.float(ask) }),
    ROOT = T.attribute("aRoot", "vec4"),
    FATE = T.attribute("aFate", "vec4");
  {
    const at = falls(P, Nn, ROOT, FATE, 0).xyz, look = (n) => vy(falls(P, Nn, ROOT, FATE, 1).xyz), told = vy(falls(P, Nn, ROOT, FATE, 2));
    things(
      cityGeo,
      at,
      (e, low) =>
        castle({
          ...lit(at, 0.006),
          rp: vy(P),
          nv: look(),
          a: attr("aCut"),
          b: attr("aPlace"),
          c0: attr("aRoot"),
          m0: told,
          eye: e,
          low,
          st,
          atlas: tx(atlas),
          smp: sm(atlas),
        }),
      { mirror: 1 },
    );
  }

  // ---- the beach: a sheet between its four edges
  const edges = Object.fromEntries(
    Object.entries(CUT).map(([n, pts]) => {
      const fine = spline(pts, 14), N = fine.length - 1, m = n === "front" || n === "back" ? 300 : 120, len = [0];
      for (let i = 1; i <= N; i++) len.push(len[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
      let k = 1;
      return [
        n,
        many(m + 1, (_, i) => {
          const L = i / m * len[N];
          while (k < N && len[k] < L) k++;
          const f = (L - len[k - 1]) / (len[k] - len[k - 1] || 1),
            sx = mix(fine[k - 1][0], fine[k][0], f),
            sy = mix(fine[k - 1][1], fine[k][1], f),
            e = Math.min(i, m - i) / 3,
            j = clip(e) * (n === "back" ? 0.3 : 1);
          const q = n === "right" ? 0.15 : 1;
          return flat([
            sx + ((noise3(i * 0.10, n.length, 1) - 0.5) * 7 + (noise3(i * 0.31, n.length, 1) - 0.5) * 2.2) * j * q,
            sy +
            ((noise3(i * 0.055, n.length, 3) - 0.5) * 6 + (noise3(i * 0.22, n.length, 8) - 0.5) * 1.8 + (noise3(i * 0.7, n.length, 8) - 0.5) * 0.7) *
              j * (n === "front" ? 1 : 0.4),
          ]);
        }),
      ];
    }),
  );
  const NU = 132,
    NV = 84,
    at2 = (u, v) => {
      const p = (l, t) => {
          const x = t * (l.length - 1), i = Math.min(l.length - 2, Math.floor(x));
          return [mix(l[i][0], l[i + 1][0], x - i), mix(l[i][1], l[i + 1][1], x - i)];
        },
        f = p(edges.front, u),
        b = p(edges.back, u),
        l = p(edges.left, v),
        r = p(edges.right, v),
        c = [edges.front[0], edges.front[300], edges.back[0], edges.back[300]];
      return [0, 1].map((k) =>
        (1 - v) * f[k] + v * b[k] + (1 - u) * l[k] + u * r[k] - (1 - u) * (1 - v) * c[0][k] - u * (1 - v) * c[1][k] - (1 - u) * v * c[2][k] -
        u * v * c[3][k]
      );
    };
  const plan = many((NU + 1) * (NV + 1), (_, i) => at2((i % (NU + 1)) / NU, (Math.floor(i / (NU + 1)) / NV) ** 1.35)),
    net = (nu, nv) => {
      const ix = [];
      for (let j = 0; j < nv; j++) {
        for (let i = 0; i < nu; i++) {
          const a = j * (nu + 1) + i;
          ix.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1);
        }
      }
      return ix;
    };
  const lipOf = (i, j) => 0.012 * (1 - soft(Math.min(i, NU - i, j * 1.0) / 1.5)) ** 2;
  const shoreOff = (x, z) => x - shoreAt(-z) - 0.05 * Math.sin(z * 2.6 + 1) - 0.03 * Math.sin(z * 6.1),
    landAt = (x, z) => {
      const g = groundAt(x, z);
      return [g, hillU(x, z), shoreOff(x, z), laneHigh(x, z) - g];
    };
  const DEATHS = [];
  {
    const known = new Set();
    for (let i = 0; i < S.count; i += 9) {
      const k = S.c[i * 4] + "," + S.c[i * 4 + 1];
      if (!known.has(k) && S.c[i * 4 + 3] > 0.07) {
        known.add(k);
        DEATHS.push([S.c[i * 4], S.c[i * 4 + 1], S.f[i * 4] + S.f[i * 4 + 1], S.f[i * 4 + 3]]);
      }
    }
  }
  {
    const p = [], n = [], a = [], h = [];
    plan.forEach(([x, z], k) => {
      const i = k % (NU + 1),
        j = Math.floor(k / (NU + 1)),
        q = landAt(x, z),
        e = 0.02,
        gx = (groundAt(x + e, z) - groundAt(x - e, z)) / (2 * e),
        gz = (groundAt(x, z + e) - groundAt(x, z - e)) / (2 * e),
        l = Math.hypot(gx, 1, gz);
      let free = 20;
      for (const [b, c, t, r] of DEATHS) if (t > free && Math.hypot(b - x, c - z) < 0.22 + r) free = t;
      p.push(x, q[0] - lipOf(i, j), z);
      n.push(-gx / l, 1 / l, -gz / l);
      a.push(sky(x, q[0], z, 0, 1, 0), free);
      h.push(...q);
    });
    var beachGeo = geo(p, n, [["aGround", a, 2], ["aLand", h, 4]], net(NU, NV));
  }
  const land = (() => {
    const n = LAND.n, d = new Uint16Array(n * n * 4);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        landAt(LAND.x + (i + 0.5) / n * LAND.w, LAND.z + (j + 0.5) / n * LAND.d).forEach((
          v,
          k,
        ) => (d[(j * n + i) * 4 + k] = THREE.DataUtils.toHalfFloat(v)));
      }
    }
    const t = kit.keep(new THREE.DataTexture(d, n, n, THREE.RGBAFormat, THREE.HalfFloatType));
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  })();
  // the way along the edge, evenly in the song's time
  const TRAIL = spline([[-318, -184], [-230, -189.5], [-110, -194], [20, -196.5], [130, -195.5], [220, -196], [299, -193]], 12),
    WAY = (() => {
      const len = [0];
      for (let i = 1; i < TRAIL.length; i++) len.push(len[i - 1] + Math.hypot(TRAIL[i][0] - TRAIL[i - 1][0], TRAIL[i][1] - TRAIL[i - 1][1]));
      return (v) => {
        let i = 1;
        const L = clip(v) * len[len.length - 1];
        while (i < len.length - 1 && len[i] < L) i++;
        const f = (L - len[i - 1]) / (len[i] - len[i - 1]);
        return flat([mix(TRAIL[i - 1][0], TRAIL[i][0], f), mix(TRAIL[i - 1][1], TRAIL[i][1], f)]);
      };
    })();
  const BEADS = many(49, (_, i) => WAY(i / 48)), past = T.uniform(0), prints = kit.canvas(FLOOR.px, FLOOR.py, traces(song, BEADS), 1);
  prints.colorSpace = THREE.NoColorSpace;
  const rows4 = [0, 1, 2, 3].map(() => V4(1, 1, 0, -1)), sung = V4(-9, -9, 0, 0);

  // ---- the words, drawn in the sand with a stick
  const EM = 112, STRIP = { w: 2048, h: 160 }, FACE = '"Didot", "Bodoni 72", "Hiragino Mincho ProN", "Songti SC", "Songti TC", "ThreeTunes Mincho", serif';
  let written = [];
  const breakAt = (c) => {
    let best = 0, cost = Infinity;
    for (let i = 2; i < c.length - 1; i++) {
      if (/[、。，．！？!?」』）)ー〜っゃゅょぁぃぅぇぉッャュョァィゥェォ…们們的了\s]/.test(c[i]) || /[「『（(]/.test(c[i - 1])) continue;
      const here = Math.abs(i / c.length - 0.5) * 9 +
        (/[,，、;]\s?$/.test(c.slice(0, i).join("")) ? -3.4 : /\s/.test(c[i - 1]) ? -2 : /[a-z']/i.test(c[i - 1]) && /[a-z']/i.test(c[i]) ? 9 : 2.2);
      if (here < cost) {
        cost = here;
        best = i;
      }
    }
    return best;
  };
  const words = kit.canvas(STRIP.w, STRIP.h * 4, (g, w, h) => {
    g.fillStyle = "#000";
    g.fillRect(0, 0, w, h);
    g.textAlign = "left";
    g.textBaseline = "alphabetic";
    g.lineJoin = g.lineCap = "round";
    g.globalCompositeOperation = "lighter";
    for (const o of written) {
      for (const [k, r] of o.rows.entries()) {
        g.font = `600 ${r.px}px ${FACE}`;
        r.xs.forEach((x, i) => {
          const c = o.chars[r.a + i];
          if (!c.trim()) return;
          const X = w / 2 + x, Y = ((o.slot * 2 + k) + 0.5) * STRIP.h + r.px * 0.34;
          for (const wd of [21, 18, 15]) {
            g.lineWidth = wd;
            g.strokeStyle = "rgb(0,85,0)";
            g.strokeText(c, X, Y);
          }
          for (const wd of [10, 7.5, 5, 2.5]) {
            g.lineWidth = wd;
            g.strokeStyle = "rgb(52,0,0)";
            g.strokeText(c, X, Y);
          }
          g.fillStyle = "rgb(255,255,0)";
          g.fillText(c, X, Y);
        });
      }
    }
  }, 1);
  words.colorSpace = THREE.NoColorSpace;
  const pen = words.image.getContext("2d"), ROWS = { one: [-134], two: [-107, -153] };
  /** a line: its rows, and where each letter begins and ends */
  const compose = (line, slot) => {
    const chars = [...line.text];
    pen.font = `600 ${EM}px ${FACE}`;
    const wide = (a, b) => pen.measureText(chars.slice(a, b).join("")).width + (b - a) * EM * 0.035,
      whole = wide(0, chars.length),
      cut = whole > EM * 12.4 ? breakAt(chars) : 0,
      parts = cut ? [[0, cut], [cut, chars.length]] : [[0, chars.length]];
    const ys = cut ? ROWS.two : ROWS.one;
    const rows = parts.map(([a, b], k) => {
      while (b > a + 1 && /\s/.test(chars[b - 1])) b--;
      const all = wide(a, b),
        y = ys[k],
        d = deepAt(y),
        size = Math.min(cut ? 46 : 50, (cut && !k ? 505 : 552) / (all / EM)),
        px = Math.min(EM, (STRIP.w - 60) / (all / EM)),
        xs = [],
        ends = [];
      for (let i = a; i < b; i++) {
        const x0 = wide(a, i) - all / 2, x1 = wide(a, i + 1) - all / 2;
        xs.push(x0 * px / EM);
        ends.push([x0, x1, line.chars[i]?.start ?? line.start, line.chars[i]?.end ?? line.end]);
      }
      const world = size * d / F, deep = size * 1.02 * d * d / (F * TALL);
      return {
        a,
        px,
        xs,
        at: [world / px, deep / px, -d, slot * 2 + k],
        marks: ends.map(([x0, x1, s, e]) => [x0 / EM * world, x1 / EM * world, s, e]),
      };
    });
    return { line, slot, chars, rows, split: cut ? -deepAt(ys[0] * 0.41 + ys[1] * 0.59) : -1 };
  };
  /** when each line is there: in the flow a sheet of water takes the old one and leaves the next; after a pause the stick writes it */
  const SHEET = 0.34,
    turns = lines.map((l, i) => {
      const before = lines[i - 1], flow = before && l.start - before.end < 1.6;
      return {
        flow,
        at: flow ? Math.max(before.end - 0.14, l.start - 0.36) : Math.max(0, l.start - 1.25, (before?.end ?? -9) + 0.6),
        gone: lines[i + 1] && lines[i + 1].start - l.end < 1.6 ? 1e9 : l.end + 0.7,
      };
    });
  const lies = T.wgslFn(
      `fn lies(p: vec3f, n: vec3f, l: vec4f, st: vec4f, ask: f32) -> vec3f { if (ask < 0.5) { return vec3f(p.x, p.y + lost(p.xz, st.y) + l.w * st.w, p.z); }
let e = 0.03; let a = lost(p.xz, st.y); let k = 1.0 - 0.94 * st.z;
return normalize(vec3f((n.x / n.y - (lost(p.xz + vec2f(e, 0.0), st.y) - a) / e) * k, 1.0,
    (n.z / n.y - (lost(p.xz + vec2f(0.0, e), st.y) - a) / e) * k)); }
fn lost(q: vec2f, cut: f32) -> f32 { let u = hillU(q); return hump(u, cut) - hump(u, 0.0); }${HILL}`,
    ),
    LANDED = T.attribute("aLand", "vec4"),
    lie = (ask) => lies({ p: P, n: Nn, l: LANDED, st, ask: T.float(ask) }),
    bed = lie(0);
  lay(
    scene,
    beachGeo,
    bed,
    T.wgslFn(GROUND)({
      ...lit(bed, 0.004),
      nv: vy(lie(1)),
      a: vy(T.vec4(T.attribute("aGround", "vec2"), 0, 0)),
      eye,
      st,
      licked,
      wash,
      name,
      turn0: turn,
      rowA: rows4[0],
      rowB: rows4[1],
      rowC: rows4[2],
      rowD: rows4[3],
      sung,
      words: tx(words),
      traces: tx(prints),
      land: tx(land),
      mir: tx(mirror),
      smp: sm(words),
    }),
  );

  const pointAt = V3(9, 0, 0);
  { // shells and pebbles, as many as the song is old
    const p = [], n = [], k = [], c = [], ix = [];
    const LITTER = many(110, (_, i) => {
      const [x, z] = flat([-425 + 760 * chance(i * 1.31), -70 - 126 * chance(i * 2.17) ** 1.4]);
      return [x, z, i];
    }).filter(([x, z]) =>
      !(z > -3.35 && z < -2.15 && Math.abs(x) < 1.10) && !(x < -1.0 && z > -3.6 && z < -2.35) && x < shoreAt(-z) - 0.05 && z > -3.6
    );
    [...BEADS, ...LITTER].forEach(([x, z, loose], i) => {
      const v = loose === undefined ? i / (BEADS.length - 1) : -1,
        y = groundAt(x, z),
        s = loose !== undefined ? 0.004 + 0.009 * chance(i * 3.3) ** 3 : 0.0215 * (0.72 + 0.5 * chance(i * 3.3)) * (i % 8 === 0 ? 1.4 : 1),
        kind = i % 8 === 0 ? 0 : [0, 1, 2, 0, 3, 1, 0, 2][Math.floor(chance(i * 7.7) * 8)],
        yaw = (chance(i * 1.9) - 0.5) * 2.4,
        cs = Math.cos(yaw),
        sn = Math.sin(yaw),
        base = p.length / 3,
        NA = 13,
        NR = 6,
        pts = [];
      for (let a = 0; a < NA; a++) {
        for (let b = 0; b < NR; b++) {
          const A = a / (NA - 1), B = b / (NR - 1);
          let q;
          if (kind === 0) {
            const w = (A - 0.5) * 2.5, e = 1 + 0.05 * Math.cos(w * 11), o = Math.min(B * 1.0, 1);
            q = [
              Math.sin(w) * o * e * 1.05,
              0.52 * Math.sin(Math.PI * Math.min(0.96, 0.12 + 0.86 * o) ** 0.8) * (0.78 + 0.22 * Math.cos(w * 1.1)) + 0.05 * Math.cos(w * 11) * o -
              0.06,
              0.62 - Math.cos(w) * o * e * 1.25,
            ];
          } else if (kind === 3) {
            const w = A * TAU, h = B, o = (1 - h) ** 0.8 * 0.55 * (1 + 0.16 * Math.cos(h * 26));
            q = [Math.cos(w) * o, 0.35 + Math.sin(w) * o * 0.9 - 0.25 * h, 0.9 - h * 2.1];
          } else {
            const w = A * TAU, e = B * Math.PI / 2, o = Math.cos(e), wob = 1 + 0.16 * Math.sin(w * 2 + i) + 0.07 * Math.sin(w * 3 + i * 2);
            q = [Math.cos(w) * o * wob * 0.92, Math.sin(e) * 0.50 - 0.05, Math.sin(w) * o * wob * 0.74];
          }
          pts.push([(q[0] * cs + q[2] * sn) * s, q[1] * s, (-q[0] * sn + q[2] * cs) * s]);
          k.push(A, B, kind, chance(i * 5.1));
          c.push(x, y, z, v);
        }
      }
      const at = (a, b) => pts[clip(a, 0, NA - 1) * NR + clip(b, 0, NR - 1)];
      for (let a = 0; a < NA; a++) {
        for (let b = 0; b < NR; b++) {
          const [q, w, e, o] = [at(a + 1, b), at(a - 1, b), at(a, b + 1), at(a, b - 1)], m = square(q, w, e, o), sg = m[1] < 0 ? -1 : 1;
          n.push(...m.map((f) => f * sg));
          p.push(...at(a, b));
          if (a && b) {
            const j = base + a * NR + b;
            ix.push(j, j - 1, j - NR, j - 1, j - NR - 1, j - NR);
          }
        }
      }
    });
    // under the pointer they lift a little
    const g = geo(p, n, [["aShell", k, 4], ["aSpot", c, 4]], ix),
      spot = T.attribute("aSpot", "vec4"),
      here = T.smoothstep(spot.w.sub(0.004), spot.w.add(0.004), past.add(0.002)),
      near = T.smoothstep(0.16, 0.02, T.abs(spot.x.sub(pointAt.x))).mul(pointAt.y).mul(T.step(0, spot.w)),
      place = P.mul(here.mul(0.55).add(0.45).add(near.mul(0.45))).add(spot.xyz).add(
        T.vec3(0, here.sub(1).mul(0.0045).mul(near.oneMinus()).add(near.mul(0.010)), 0),
      ),
      shell = T.wgslFn(SHELL);
    things(g, place, () => shell({ ...lit(place, 0.004), nv: vy(Nn), k: attr("aShell"), here: vy(here), eye, near: vy(near) }));
  }

  // the cut: layers of the beach, down to where the spade went
  const rim = [
      ...edges.left.slice().reverse().map((p) => [...p, 0]),
      ...edges.front.slice(1).map((p) => [...p, 1]),
      ...edges.right.slice(1).map((p) => [...p, 2]),
    ],
    outs = rim.map((p, i) => {
      const a = rim[Math.max(0, i - 2)], b = rim[Math.min(rim.length - 1, i + 2)], l = far(a, b) || 1;
      return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    });
  {
    const C = new Sand(), R = 20;
    let run = 0;
    const L = rim.map((p, i) => (i ? (run += Math.hypot(p[0] - rim[i - 1][0], p[1] - rim[i - 1][1])) : 0));
    C.sheet(R, rim.length, (r, i) => {
      const v = 1 - r / (R - 1),
        [x, z] = rim[i],
        g = groundAt(x, z) - 0.012,
        low = -0.122 - 0.026 * noise3(L[i] * 2.2, 3, 3) - 0.016 * noise3(L[i] * 9, 5, 3) - 0.010 * noise3(L[i] * 40, 5, 3),
        y = mix(g, low, v),
        sunk = clip((g + 0.03) / 0.03, 0.25, 1),
        torn = Math.max(0, noise3(L[i] * 3.1, 8, 1) - 0.52) * 2,
        k = 0.034 * (noise3(L[i] * 2.7, y * 5, 2) - 0.5) + 0.026 * (noise3(L[i] * 11, y * 16, 7) - 0.5) +
          0.013 * (noise3(L[i] * 37, y * 45, 9) - 0.5) + 0.007 * (noise3(L[i] * 90, y * 100, 4) - 0.5),
        o = (k - 0.05 * torn * soft((v - 0.45) * 5) - 0.022 * v * v) * soft(v * 9) * sunk;
      return [[x + outs[i][0] * o, y, z + outs[i][1] * o], [L[i], y, 0, 0]];
    }, 1);
    lay(scene, geo(C.p, C.n, [["aCut", C.a, 4]], C.ix), null, T.wgslFn(EDGE)({ wp: vy(P), nv: vy(Nn), a: attr("aCut"), eye, sun, day }));
  }

  // ---- salt: thick cubes grown into each other, smaller ones between them, a crust at the foot
  {
    const p = [], n = [], u = [], k = [], c0 = [], f0 = [], ix = [];
    let own = null;
    const box = (c, s, r, seed, size) => {
      const R = [Math.cos(r[0]), Math.sin(r[0]), Math.cos(r[1]), Math.sin(r[1])],
        spin = ([x, y, z]) => {
          const a = x * R[0] + z * R[1], b = -x * R[1] + z * R[0];
          return [a * R[2] - y * R[3], a * R[3] + y * R[2], b];
        };
      for (const [ax, sg] of [[0, 1], [0, -1], [1, 1], [2, 1], [2, -1]]) {
        const base = p.length / 3, N = [0, 0, 0], a1 = (ax + 1) % 3, a2 = (ax + 2) % 3;
        N[ax] = sg;
        const nn = spin(N);
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          const q = [0, 0, 0];
          q[ax] = sg * s[ax];
          q[a1] = a * s[a1];
          q[a2] = b * s[a2];
          const w = spin(q);
          p.push(c[0] + w[0], c[1] + w[1], c[2] + w[2]);
          n.push(...nn);
          u.push(a * s[a1], b * s[a2], s[a1], s[a2]);
          k.push((seed * 7.31 + ax * 0.37 + sg * 0.11 + 9) % 1, size);
          c0.push(...own[0]);
          f0.push(...own[1]);
        }
        ix.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    };
    /** a cube with the plates that have grown on its faces */
    const cube = (c, s, r, seed, plates = 1) => {
      box(c, [s, s, s], r, seed, s);
      for (let j = 0; j < plates; j++) {
        const e = [0.66, 0.40][j] * (0.8 + 0.4 * chance(seed * 9 + j)),
          h = 1 + [0.10, 0.26][j],
          off = [0, 1].map((a) => (chance(seed * 17 + j * 3 + a) - 0.5) * 1.9 * s * (1 - e));
        box([c[0] + off[0], c[1], c[2] + off[1] * 0.3], [s * e, s * e, s * h], r, seed + 0.1 * j + 0.03, s * e);
        box([c[0], c[1] + off[0], c[2] + off[1] * 0.3], [s * h, s * e, s * e], r, seed + 0.1 * j + 0.05, s * e);
        if (j === 0) box([c[0] + off[1] * 0.3, c[1], c[2] + off[0] * 0.3], [s * e, s * h, s * e], r, seed + 0.07, s * e);
      }
    };
    for (const [x, y, z, h, i, c, f] of city.salt) {
      const R = (q) => chance(i * 31.7 + q * 3.13), r0 = 0.42 + (R(0) - 0.5) * 0.35;
      own = [c, f];
      let at = 0, j = 0;
      while (at < h) {
        const s = [0.056, 0.032, 0.047, 0.027, 0.041][j % 5] * (0.90 + 0.24 * R(j + 2)), up = Math.min(at + s * 0.92, h - s + 0.006);
        cube(
          [x + (R(j + 9) - 0.5) * 0.026, y + up, z + (R(j + 14) - 0.5) * 0.016],
          s,
          [r0 + (R(j + 19) - 0.5) * 0.70, (R(j + 25) - 0.5) * 0.12],
          R(j + 31),
        );
        at += s * 1.55;
        j++;
      }
      for (let q = 0; q < 9; q++) {
        const a = R(q + 40) * TAU, s = 0.012 + 0.020 * R(q + 55) ** 1.4, v = R(q + 70) ** 1.5, d = 0.036 + 0.012 * R(q + 85);
        cube(
          [x + Math.cos(a) * d, y + s * 0.6 + v * (h - s * 2.2), z + Math.abs(Math.sin(a)) * d],
          s,
          [r0 + (R(q + 100) - 0.5) * 0.8, (R(q + 115) - 0.5) * 0.35],
          R(q + 130),
          1,
        );
      }
      for (let q = 0; q < 58; q++) {
        const a = R(q + 200) * TAU, d = 0.040 + 0.105 * R(q + 260) ** 1.9, s = (0.0035 + 0.0125 * R(q + 320) ** 2.6) * (1.25 - d * 4);
        box(
          [x + Math.cos(a) * d, y + 0.011 + s * 0.55, z + Math.sin(a) * d * 0.8],
          [s, s * (0.8 + 0.5 * R(q + 380)), s],
          [R(q + 440) * 3, (R(q + 500) - 0.5) * 0.7],
          R(q + 560),
          s,
        );
      }
    }
    const g = geo(p, n, [["aSalt", u, 4], ["aSeed", k, 2], ["aRoot", c0, 4], ["aFate", f0, 4]], ix),
      at = falls(P, Nn, ROOT, FATE, 0).xyz.sub(T.vec3(0, falls(P, Nn, ROOT, FATE, 2).y.smoothstep(0.25, 1).mul(0.2), 0)),
      salt = T.wgslFn(SALT);
    things(
      g,
      at,
      (e, low) => salt({ ...lit(at, 0.012), nv: vy(falls(P, Nn, ROOT, FATE, 1).xyz), u0: attr("aSalt"), k: attr("aSeed", "vec2"), eye: e, low }),
      { mirror: 1 },
    );
  }

  // ---- the little flags. When their tower goes they go with it
  const wind = T.wgslFn(WIND),
    cloth = T.wgslFn(CLOTH),
    HEAD = V3(0, 0, 0),
    flagsAt = (list, moves) => {
      const p = [],
        n = [],
        k = [],
        d = [],
        b = [],
        c0 = [],
        f0 = [],
        ix = [],
        put = (at, N, K, D, o) => {
          p.push(...at);
          n.push(...N);
          k.push(...K);
          d.push(...D);
          b.push(...o[0]);
          c0.push(...(o[1] ?? [0, 0, 0, 1]));
          f0.push(...(o[2] ?? [999, 1, 0, 1]));
        };
      for (const [i, [x, y, z, size, c1, f1]] of list.entries()) {
        const o = [[x, y, z], c1, f1];
        const h = [0.088, 0.17, 0.26][size], l = [0.062, 0.13, 0.20][size], tall = [0.036, 0.058, 0.085][size], thin = [0.0022, 0.0032, 0.0036][size];
        for (let j = 0; j < 2; j++) {
          const base = p.length / 3, a = j * 1.57 + 0.4, c = Math.cos(a) * thin, s = Math.sin(a) * thin;
          for (const [e, v] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) put([c * e, v * h, s * e], [-0.4, 0.2, 0.9], [0, 0, 1, 0], [0, 0, 0], o);
          ix.push(base, base + 1, base + 2, base, base + 2, base + 3);
        }
        const base = p.length / 3;
        for (let a = 0; a <= 10; a++) {
          for (let e = 0; e <= 2; e++) {
            const s = a / 10;
            put([0, h - 0.004 - tall * (0.5 + (e / 2 - 0.5) * (1 - s * 0.24)), 0], [-0.35, 0.15, 0.9], [e === 1 ? s * 0.70 : s, e / 2, 0, 0], [
              l * 1.1,
              l * 0.24,
              i,
            ], o);
          }
        }
        for (let a = 0; a < 10; a++) {
          for (const e of [0, 1]) {
            const q = base + a * 3 + e;
            ix.push(q, q + 3, q + 1, q + 1, q + 3, q + 4);
          }
        }
      }
      if (!moves) {
        for (const [x, y, z, w, l, yaw, c1, f1] of city.drapes) {
          const base = p.length / 3, c = Math.cos(yaw), e = Math.sin(yaw), o = [[x, y, z], c1, f1];
          for (let a = 0; a <= 14; a++) {
            for (let q = 0; q <= 4; q++) {
              const s = a / 14,
                u = q / 2 - 1,
                v = s * (Math.abs(u) < 0.1 ? 0.86 : Math.abs(u) < 0.6 ? 0.93 : 1),
                r = -0.010 * u * u * (1 - s) + 0.0035 * Math.cos(u * 5 + x * 40) * s;
              put([c * u * w + e * r, -v * l, -e * u * w + c * r], [e + c * 0.16 * u, 0.05, c - e * 0.16 * u], [v, q / 4, 0, 1], [e, c, x * 9], o);
            }
          }
          for (let a = 0; a < 14; a++) {
            for (let q = 0; q < 4; q++) {
              const r = base + a * 5 + q;
              ix.push(r, r + 1, r + 5, r + 1, r + 6, r + 5);
            }
          }
        }
      }
      const g = geo(p, n, [["aFlag", k, 4], ["aWay", d, 3], ["aBase", b, 3], ["aRoot", c0, 4], ["aFate", f0, 4]], ix),
        blown = wind({ p: P, k: T.attribute("aFlag", "vec4"), d: T.attribute("aWay", "vec3"), t: time, w: gust }),
        base = T.attribute("aBase", "vec3"),
        foot = moves ? HEAD : falls(base, T.vec3(0, 1, 0), ROOT, FATE, 0).xyz,
        told = falls(base, T.vec3(0, 1, 0), ROOT, FATE, 2),
        lying = moves ? T.float(0) : told.y,
        k0 = lying.mul(1.15),
        tip = moves ? blown : T.vec3(
          blown.x.mul(T.cos(k0)).sub(blown.y.mul(T.sin(k0))),
          blown.x.mul(T.sin(k0)).add(blown.y.mul(T.cos(k0))).mul(lying.mul(-0.85).add(1)),
          blown.z,
        ),
        place = tip.mul(moves ? 1 : T.smoothstep(13, 7, told.w)).add(foot);
      things(g, place, (e, low) => cloth({ ...lit(place, 0.01), nv: vy(Nn), k: attr("aFlag"), low }), { mirror: 1 });
    };
  flagsAt(city.flags);
  flagsAt([[0, 0, 0, 0]], true);

  // ---- the coin the sea has given back
  const COINS = { at: flat([-366, -164]), r: 0.100, lean: 0.84, turn: 0.30 },
    going = T.uniform(1),
    hot = T.uniform(0),
    coinMid = [COINS.at[0], groundAt(...COINS.at) + COINS.r * 0.62, COINS.at[1]];
  {
    const cl = Math.cos(COINS.lean),
      sl = Math.sin(COINS.lean),
      ct = Math.cos(COINS.turn),
      sn = Math.sin(COINS.turn),
      tilted = ([x, y, z]) => {
        const Y = y * sl + z * cl, Z = -y * cl + z * sl;
        return [x * ct + Z * sn, Y, -x * sn + Z * ct];
      },
      p = [],
      n = [],
      u = [],
      ix = [],
      ringsAt = [[0.001, 0.5, 0], [0.5, 0.5, 0], [0.93, 0.5, 0], [0.975, 0.42, 0.5], [1.0, 0.18, 1], [1.0, -0.2, 1], [0.97, -0.45, 1.6]];
    for (const [q, h, tip] of ringsAt) {
      for (let i = 0; i <= 48; i++) {
        const a = i / 48 * TAU,
          w = 1 + 0.012 * Math.sin(a * 3 + 1) + 0.008 * Math.sin(a * 7),
          c = Math.cos(a) * q * w,
          s = Math.sin(a) * q * w,
          v = tilted([c * COINS.r, s * COINS.r, h * 0.022]);
        p.push(coinMid[0] + v[0], coinMid[1] + v[1], coinMid[2] + v[2]);
        n.push(...tilted([Math.cos(a) * Math.sin(tip), Math.sin(a) * Math.sin(tip), Math.cos(tip)]));
        u.push(c, s);
      }
    }
    for (let r = 0; r + 1 < ringsAt.length; r++) {
      for (let i = 0; i < 48; i++) {
        const a = r * 49 + i;
        ix.push(a, a + 49, a + 1, a + 1, a + 49, a + 50);
      }
    }
    const g = geo(p, n, [["aFace", u, 2]], ix), coin = T.wgslFn(COIN), rise = P.add(T.vec3(0, hot.mul(0.007), 0));
    things(
      g,
      rise,
      () =>
        coin({
          q: attr("aFace", "vec2"),
          ...lit(rise, 0.012),
          nv: vy(Nn),
          tx0: T.vec3(...tilted([1, 0, 0])),
          ty0: T.vec3(...tilted([0, 1, 0])),
          going,
          hot,
          eye,
        }),
    );
  }

  // ---- the king, his crown, his broom
  const man = T.wgslFn(MAN),
    him = new Figure(),
    step1 = (what, v, lift, air, t) => {
      const o = pose(him, what, v, lift, air, t);
      return { p: Float32Array.from(him.p), n: Float32Array.from(him.n), ...o };
    };
  pose(him, "sweep", 0, 0, 0.3, 0);
  him.first = false;
  const MOVES = {
    sweep: many(32, (_, i) => {
      const f = i / 32, w = f < 0.62 ? 1 - 2 * soft(f / 0.62) : -1 + 2 * soft((f - 0.62) / 0.38);
      return step1("sweep", w, f < 0.62 ? 0 : Math.sin(Math.PI * (f - 0.62) / 0.38), 0.32 + 0.10 * Math.sin(f * TAU), f * TAU / 3.4);
    }),
    walk: many(24, (_, i) => step1("walk", i / 24, 0, 0.30 + 0.06 * Math.sin(i / 24 * TAU), i / 24 * TAU / 3.4)),
    build: many(24, (_, i) => step1("build", i / 24, 0, 0.12, i / 24 * TAU / 3.4)),
  };
  const manGeo = geo(him.p, him.n, [["aKind", him.k, 4]], him.ix), manP = manGeo.attributes.position, manN = manGeo.attributes.normal;
  manP.setUsage(THREE.DynamicDrawUsage);
  manN.setUsage(THREE.DynamicDrawUsage);
  const hisSpot = V3(0, 0, 0),
    hisTurn = T.uniform(new THREE.Vector2(1, 0)),
    rigid = (g, o) => {
      const m = [V4(1, 0, 0, 0), V4(0, 1, 0, 0), V4(0, 0, 1, 0)],
        at = T.vec3(...m.map((r) => T.vec4(P, 1).dot(r))),
        nn = T.vec3(...m.map((r) => T.vec4(Nn, 0).dot(r))).normalize();
      things(g, at, (e, low) => man({ ...lit(at, 0.006), nv: vy(nn), k: attr("aKind"), eye: e, low }), { mirror: 1, ...o });
      return (M) => m.forEach((r, i) => r.value.set(M.elements[i], M.elements[4 + i], M.elements[8 + i], M.elements[12 + i]));
    };
  {
    const spinBy = (v) => T.vec3(v.x.mul(hisTurn.x).add(v.z.mul(hisTurn.y)), v.y, v.x.mul(hisTurn.y).negate().add(v.z.mul(hisTurn.x))),
      place = spinBy(P).mul(WALK).add(hisSpot);
    things(manGeo, place, (e, low) => man({ ...lit(place, 0.006), nv: vy(spinBy(Nn)), k: attr("aKind"), eye: e, low }), { mirror: 1 });
  }
  const crownTo = (() => {
    const C = new Figure();
    C.begin();
    const n = 32, rows = [[0, 9.8, 0], [0, 10.6, 0], [3.2, 10.8, 0], [3.8, 10.9, 1], [3.2, 9.9, 1], [0, 9.6, 1]];
    rows.forEach(([y, q, inn], r) => {
      for (let j = 0; j < n; j++) {
        const a = j / n * TAU, spike = (r === 2 || r === 3 || r === 4) ? (j % 4 === 0 ? 13 : j % 4 === 2 ? 3.0 : 4.6) : 0, w = q + spike * 0.14;
        C.put(
          [Math.cos(a) * w, y + spike, Math.sin(a) * w],
          [Math.cos(a) * (inn ? -1 : 1), r === 3 ? 0.8 : 0.15, Math.sin(a) * (inn ? -1 : 1)],
          3,
          j / n,
          r / 5,
        );
      }
    });
    for (let r = 0; r < 5; r++) {
      for (let j = 0; j < n; j++) {
        const a = r * n + j, b = r * n + (j + 1) % n;
        C.ix.push(a, b, a + n, b, b + n, a + n);
      }
    }
    for (let j = 0; j < 8; j++) {
      const a = j / 8 * TAU;
      C.limb([[Math.cos(a) * 12.4, 17.2, Math.sin(a) * 12.4], [Math.cos(a) * 12.5, 18.0, Math.sin(a) * 12.5]], [1.5, 1.5], 3, 6, 1);
    }
    return rigid(geo(C.p, C.n, [["aKind", C.k, 4]], C.ix));
  })();
  const broomTo = (() => {
    const B = new Figure();
    B.begin();
    const L = 127, V = (x, y, z) => [x, y, z];
    B.limb([V(0, 14, 0), V(0, L * 0.5, 0), V(0, L * 1.04, 0)], [1.7, 1.6, 1.6], 4, 6, 1);
    B.loft(
      [
        [V(0, 31, 0), V(2, 0, 0), V(0, 0, 2)],
        [V(0, 28, 0), V(3.0, 0, 0), V(0, 0, 3.6)],
        [V(0, 23, 0), V(3.2, 0, 0), V(0, 0, 4.0)],
        [V(0, 12, 0), V(4.0, 0, 0), V(0, 0, 8)],
        [V(0, 3, 0), V(4.4, 0, 0), V(0, 0, 11.5)],
        [V(0, -1, 0), V(4.4, 0, 0), V(0, 0, 13)],
      ],
      5,
      12,
      3,
    );
    return rigid(geo(B.p, B.n, [["aKind", B.k, 4]], B.ix));
  })();
  const M4 = () => new THREE.Matrix4(),
    v3f = () => new THREE.Vector3(),
    body4 = M4(),
    tmpA = v3f(),
    tmpB = v3f(),
    tmpC = v3f(),
    quat = new THREE.Quaternion(),
    quatB = new THREE.Quaternion(),
    UP = new THREE.Vector3(0, 1, 0),
    one = v3f(),
    made = M4();
  const laneSpot = (v) => {
    const i = clip(v) * (LANE.length - 1), k = Math.min(LANE.length - 2, Math.floor(i)), f = i - k;
    return [mix(LANE[k][0], LANE[k + 1][0], f), mix(LANE[k][1], LANE[k + 1][1], f)];
  };
  /** his day: [from second, what he does, from where, to where, which way he looks]; a place is a part of the lane or a spot on the beach */
  const HOME = [-0.24, -2.66],
    DAY = [
      [0, "sweep", 0.30, 0.30, [0.92, 0.40]],
      [93.5, "walk", 0.30, 0.545],
      [104, "sweep", 0.545, 0.545, [0.80, 0.60]],
      [138.6, "walk", 0.545, 0.885],
      [151, "sweep", 0.885, 0.885, [0.85, 0.52]],
      [170, "stand", 0.885, 0.885, [0.96, 0.25]],
      [191.5, "walk", 0.885, 0.545],
      [201, "walk", 0.545, [-0.12, -3.52]],
      [209, "stand", [-0.12, -3.52], [-0.12, -3.52], [-0.90, -0.42]],
      [223.2, "walk", [-0.12, -3.52], HOME],
      [231.6, "build", HOME, HOME, [0.95, 0.30]],
      [260, "build", HOME, HOME, [0.95, 0.30]],
    ];
  const spotOf = (
    a,
    b,
    f,
  ) => (typeof a === "number" && typeof b === "number"
    ? laneSpot(mix(a, b, f))
    : ((p, q) => [mix(p[0], q[0], f), mix(p[1], q[1], f)])(typeof a === "number" ? laneSpot(a) : a, typeof b === "number" ? laneSpot(b) : b));
  const groundNow = (x, z, cut, fill) => {
      const g = groundAt(x, z), u = hillU(x, z);
      return g + hump(u - cut) - hump(u) + (laneHigh(x, z) - g) * fill;
    },
    TOY = [HOME[0] + 0.098, HOME[1] + 0.030],
    CROWN = [0.36, -2.46];
  let phase = 0, was = null;
  const hisDay = (s, t, m) => {
    let i = 0;
    while (i + 1 < DAY.length && s >= DAY[i + 1][0]) i++;
    const [a, what, p, q, look] = DAY[i],
      b = DAY[i + 1]?.[0] ?? 999,
      f = clip((s - a) / (b - a)),
      [x, z] = spotOf(p, q, what === "walk" ? f : 0),
      y = groundNow(x, z, st.value.y, st.value.w) + (typeof p === "number" && st.value.z < 0.5 && s < 178 ? 0.012 : 0) * (1 - ramp(s, 205, 208));
    let d = look;
    if (what === "walk") {
      const [x1, z1] = spotOf(p, q, Math.min(1, f + 0.02)), [x0, z0] = spotOf(p, q, Math.max(0, f - 0.02));
      d = [x1 - x0, z1 - z0];
      const e = ramp(f, 0.86, 1), next = DAY[i + 1][4];
      if (next && e) {
        const l = Math.hypot(...d) || 1;
        d = [mix(d[0] / l, next[0], e), mix(d[1] / l, next[1], e)];
      }
    }
    const turnTo = Math.atan2(-d[1], d[0]);
    hisTurn.value.set(Math.cos(turnTo), Math.sin(turnTo));
    hisSpot.value.set(x, y, z);
    const set = MOVES[what === "stand" ? "walk" : what],
      beat = 60 / (song.bpm || 120),
      len = () => {
        let l = 0;
        for (let k = 1; k <= 12; k++) {
          const u = spotOf(p, q, (k - 1) / 12), v = spotOf(p, q, k / 12);
          l += Math.hypot(u[0] - v[0], u[1] - v[1]);
        }
        return l / WALK / 108;
      };
    if (what === "walk" && was !== i) phase = len();
    was = i;
    const at = what === "walk" ? (0.25 + Math.round(phase) * f) % 1 : what === "stand" ? 0.25 : (Math.max(0, t) / (beat * 4)) % 1,
      k = at * set.length,
      k0 = Math.floor(k) % set.length,
      g = k - Math.floor(k),
      A = set[k0],
      B = set[(k0 + 1) % set.length];
    for (const [to, u, v] of [[manP.array, A.p, B.p], [manN.array, A.n, B.n]]) for (let j = 0; j < to.length; j++) to[j] = u[j] + (v[j] - u[j]) * g;
    manP.needsUpdate = manN.needsUpdate = true;
    body4.makeRotationY(turnTo).scale(one.set(WALK, WALK, WALK)).setPosition(x, y, z);
    // the crown; at the end it stands half in the sand
    const hat = (r) => tmpA.set(mix(A.crown[0], B.crown[0], g), mix(A.crown[1], B.crown[1], g), mix(A.crown[2], B.crown[2], g)).applyMatrix4(r),
      off = ramp(s, 225.0, 226.6);
    hat(body4);
    quat.setFromAxisAngle(UP, turnTo).multiply(quatB.setFromAxisAngle(tmpB.set(0, 0, 1), -mix(A.nod, B.nod, g) - 0.06));
    if (off > 0) {
      tmpC.set(CROWN[0], groundNow(...CROWN, 1, 1) - 0.012, CROWN[1]);
      tmpA.lerp(tmpC, off);
      tmpA.y += 0.16 * Math.sin(Math.PI * off);
      quatB.setFromEuler(new THREE.Euler(0.42, 0.4, -0.46));
      quat.slerp(quatB, off);
    }
    crownTo(made.compose(tmpA, quat, one.set(1, 1, 1).multiplyScalar(WALK * mix(1.06, 1.50, off))));
    // the broom: in his hands, and then lying on the beach
    tmpA.set(...[0, 1, 2].map((j) => mix(A.tip[j], B.tip[j], g))).applyMatrix4(body4);
    tmpB.set(...[0, 1, 2].map((j) => mix(A.top[j], B.top[j], g))).applyMatrix4(body4);
    const down = what === "build" ? 1 : ramp(s, 228.6, 230.2);
    if (down > 0) {
      const gx = -0.74, gz = -3.02;
      tmpC.set(gx, groundNow(gx, gz, 1, 1) + 0.005, gz);
      what === "build" ? tmpA.copy(tmpC) : tmpA.lerp(tmpC, down);
      tmpC.set(gx + 0.185, groundNow(gx, gz, 1, 1) + 0.004, gz + 0.07);
      what === "build" ? tmpB.copy(tmpC) : tmpB.lerp(tmpC, down);
    }
    tmpC.subVectors(tmpB, tmpA);
    const L = tmpC.length() || 1;
    quat.setFromUnitVectors(UP, tmpC.divideScalar(L));
    broomTo(made.compose(tmpA, quat, one.set(WALK, WALK, WALK)));
  };
  // what he begins at the end
  const toyUp = T.uniform(0);
  {
    const C = new Sand(), f = { x: TOY[0], z: TOY[1], y: 0, r: 0.4 };
    C.seed = 0.42;
    C.own(TOY[0], TOY[1], 0.05, 0.2, { base: 0.03, t: 999 });
    C.loft(f, [
      [-0.02, 0.088, 0.080, 2],
      [0.006, 0.074, 0.068, 2],
      [0.018, 0.050, 0.048, 2],
      [0.030, 0.040, 0.040, 2],
      [0.06, 0.037, 0.037, 2],
      [0.085, 0.036, 0.036, 2],
      [0.090, 0.043, 0.043, 2],
      [0.108, 0.043, 0.043, 2],
      [0.110, 0.034, 0.034, 2],
      [0.122, 0.020, 0.020, 2],
      [0.146, 0.004, 0.004, 2],
      [0.150, 0.0005, 0.0005, 2],
    ], { round: 1, cols: 6, wob: 0.010, slide: 0.03 });
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * TAU;
      C.loft({ x: f.x + Math.sin(a) * 0.037, z: f.z + Math.cos(a) * 0.037, y: 0.107, r: a }, [
        [-0.004, 0.0085, 0.006, 4],
        [0.010, 0.0078, 0.0056, 4],
        [0.014, 0.004, 0.003, 3],
        [0.0145, 0.0004, 0.0004, 3],
      ], { cols: 2, wob: 0.003 });
    }
    for (let i = 0; i < 26; i++) {
      const a = chance(i) * TAU, q = 0.08 + 0.07 * chance(i * 2.3), r = 0.004 + 0.008 * chance(i * 5.1) ** 2;
      C.loft({ x: f.x + Math.sin(a) * q, z: f.z + Math.cos(a) * q, y: -0.002, r: i }, [[-r, r, r, 3], [r * 0.3, r, r, 3], [r, 0.001, 0.001, 3]], {
        cols: 2,
        wob: 0.003,
      });
    }
    for (let i = 0; i < C.count; i++) {
      C.b[i * 4] = 0.9;
      C.b[i * 4 + 1] = 0.2;
    }
    const g = geo(C.p, C.n, [["aCut", C.a, 4], ["aPlace", C.b, 4], ["aRoot", C.c, 4]], C.ix),
      place = T.vec3(P.x, P.y.mul(toyUp).add(T.mix(-0.03, 0.034, T.smoothstep(0, 0.10, toyUp))), P.z),
      m0 = T.vec4(0, 0, 0.30, 0);
    things(
      g,
      place,
      (e, low) =>
        castle({
          ...lit(place, 0.006),
          rp: vy(P),
          nv: vy(Nn),
          a: attr("aCut"),
          b: attr("aPlace"),
          c0: attr("aRoot"),
          m0,
          eye: e,
          low,
          st,
          atlas: tx(atlas),
          smp: sm(atlas),
        }),
      { mirror: 1 },
    );
  }

  // ---- the harbour door, a dozen lolly sticks, and the bell
  const props = new Figure(), door = T.uniform(0.06), ring = T.uniform(0);
  props.h = [];
  props.begin();
  {
    const [X, Z] = city.port,
      g = groundAt(X, Z),
      Zd = Z - 0.012,
      half = 0.086,
      V = (...a) => a,
      stick = (x, w, y0, y1, z) => {
        props.tone = chance(x * 91 + y1 * 37);
        props.loft(
          [
            [V(x, y0, z), V(w, 0, 0), V(0, 0, 0.0024)],
            [V(x, mix(y0, y1, 0.5), z), V(w, 0, 0), V(0, 0, 0.0024)],
            [V(x, y1 - w * 0.7, z), V(w, 0, 0), V(0, 0, 0.0024)],
            [V(x, y1 - w * 0.2, z), V(w * 0.75, 0, 0), V(0, 0, 0.0024)],
            [V(x, y1, z), V(w * 0.1, 0, 0), V(0, 0, 0.002)],
          ],
          4,
          8,
          1,
        );
      };
    for (const side of [-1, 1]) {
      props.hinge = [X + side * half, 0, Zd, 2 + side];
      for (let i = 0; i < 4; i++) {
        const c = (i + 0.5) / 4, x = X + side * half * (1 - c);
        stick(x, half / 8.4, g + 0.004, g + 0.125 + 0.065 * Math.sin(Math.acos(1 - c)) + 0.010 * (chance(i + side) - 0.5), Zd + 0.002 * (i % 2));
      }
      for (const [y, t] of [[0.045, 0.008], [0.105, -0.006]]) {
        const x0 = X + side * half * 0.97, x1 = X + side * half * 0.06;
        props.tone = chance(y * 77 + side);
        props.loft(
          [[V(x0, g + y, Zd + 0.006), V(0, 0.0075, 0), V(0, 0, 0.0022)], [
            V((x0 + x1) / 2, g + y + t / 2, Zd + 0.006),
            V(0, 0.0075, 0),
            V(0, 0, 0.0022),
          ], [V(x1, g + y + t, Zd + 0.006), V(0, 0.0075, 0), V(0, 0, 0.0022)]],
          4,
          8,
          1,
        );
      }
    }
    const own = [], N1 = props.c, b = city.bell, C = city.tolls;
    props.hinge = [b.x, b.y, b.z, 9];
    props.tone = 0;
    const R = (y, q) => [V(b.x, b.y - y, b.z), V(q, 0, 0), V(0, 0, q)];
    props.loft(
      [
        R(0.0, 0.004),
        R(0.012, 0.007),
        R(0.018, 0.022),
        R(0.034, 0.030),
        R(0.066, 0.036),
        R(0.092, 0.047),
        R(0.102, 0.055),
        R(0.106, 0.052),
        R(0.100, 0.040),
      ],
      3,
      16,
      2,
    );
    props.loft([R(0.085, 0.004), R(0.105, 0.010), R(0.120, 0.009), R(0.124, 0.001)], 3, 8, 2);
    props.limb([V(b.x - 0.075, b.y + 0.002, b.z + 0.04), V(b.x + 0.075, b.y + 0.002, b.z - 0.04)], [0.006, 0.006], 4, 6, 1);
    const c0 = [], f0 = [];
    for (let i = 0; i < props.c; i++) {
      c0.push(...(i < N1 ? [X, Z, g, 0.24] : C.c));
      f0.push(...(i < N1 ? [106, 5, 1.2, 0.10] : C.f));
    }
    const pg = geo(props.p, props.n, [["aKind", props.k, 4], ["aHinge", props.h, 4], ["aRoot", c0, 4], ["aFate", f0, 4]], props.ix),
      turned = T.wgslFn(
        `fn hinged(p: vec3f, h: vec4f, door: f32, ring: f32, about: f32) -> vec3f { let q = p - h.xyz * about;
let a = select(select(-door, door, h.w < 2.0), 0.0, h.w > 5.0); let b = select(0.0, ring, h.w > 5.0);
let y = vec3f(q.x * cos(a) + q.z * sin(a), q.y, -q.x * sin(a) + q.z * cos(a));
return vec3f(y.x * cos(b) - y.y * sin(b), y.x * sin(b) + y.y * cos(b), y.z) + h.xyz * about; }`,
      ),
      H = T.attribute("aHinge", "vec4"),
      swung = turned({ p: P, h: H, door, ring, about: T.float(1) }),
      look = turned({ p: Nn, h: H, door, ring, about: T.float(0) }),
      place = falls(swung, look, ROOT, FATE, 0).xyz;
    things(pg, place, (e, low) => man({ ...lit(place, 0.008), nv: vy(falls(swung, look, ROOT, FATE, 1).xyz), k: attr("aKind"), eye: e, low }), {
      mirror: 1,
    });
  }

  // ---- the sea, its cut side, the water in the lane
  {
    const h = [...beachGeo.attributes.aLand.array],
      p = [...beachGeo.attributes.position.array],
      k = plan.flatMap(() => [0, 0]),
      ix = net(NU, NV),
      base = p.length / 3;
    rim.forEach(([x, z], i) => {
      const g = groundAt(x, z) - 0.012;
      for (const v of [0, 1]) {
        p.push(x, g, z);
        k.push(1, v);
        h.push(...landAt(x, z));
      }
      if (i) {
        const a = base + i * 2 - 2;
        ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    });
    const g = geo(p, 0, [["aSide", k, 2], ["aLand", h, 4]], ix),
      place = T.wgslFn(
        `fn level(p: vec3f, k: vec2f, l: vec4f, st: vec4f, tide: vec4f, wash: vec4f, t: f32) -> vec3f {
  let y = tide.x + swell(p.xz, t);
  let low = p.y + hump(l.y, st.y) - hump(l.y, 0.0) + l.w * st.w; let film = filmOf(p.xz, l, st, tide, wash);
  let bend = l.x - p.y; let deep = y - low - bend; // at the edge the sand bends down; a thin film goes with it, the deep sea is cut
  let top = mix(max(y, low + bend + film - select(0.004, 0.0, film > 0.0)), low + 0.002, clamp(bend / 0.011, 0.0, 1.0) * (1.0 - smoothstep(0.024, 0.060, deep)));
  return vec3f(p.x, select(top, select(low, max(y, low), k.y > 0.5), k.x > 0.5), p.z); }${TIDE}${HILL}`,
      )({ p: P, k: T.attribute("aSide", "vec2"), l: LANDED, st, tide, wash, t: time });
    lay(
      scene,
      g,
      place,
      T.wgslFn(WATER)({
        ...lit(place, 0.004),
        side: attr("aSide", "vec2").x,
        eye,
        st,
        tide,
        wash,
        t: time,
        thump,
        crest,
        land: tx(land),
        mir: tx(mirror),
        smp: sm(words),
      }),
      { clear: 1, order: 5 },
    );
  }
  const head = T.uniform(new THREE.Vector2(0, 1));
  {
    const way = spline(LANE, 2), p = [], k = [], c0 = [], f0 = [], ix = [], NC = 7;
    let run = 0;
    const L = way.map((q, i) => (i ? (run += Math.hypot(q[0] - way[i - 1][0], q[1] - way[i - 1][1])) : 0));
    way.forEach(([x, z], i) => {
      const a = way[Math.max(0, i - 1)], b = way[Math.min(way.length - 1, i + 1)], l = far(a, b) || 1, g = laneHigh(x, z) + 0.0145;
      for (let j = 0; j < NC; j++) {
        const u = (j / (NC - 1) * 2 - 1) * 1.02, w = 0.066 * u * 1.12;
        p.push(x - (b[1] - a[1]) / l * w, g, z + (b[0] - a[0]) / l * w);
        k.push(u, i / (way.length - 1), run, 0);
        c0.push(x, z, groundAt(x, z), 0.05);
        f0.push(178, 6, 0, 0.09);
        if (i && j) {
          const e = i * NC + j;
          ix.push(e, e - 1, e - NC, e - 1, e - NC - 1, e - NC);
        }
      }
    });
    for (let i = 2; i < k.length; i += 4) k[i] = run;
    const g = geo(p, 0, [["aRill", k, 4], ["aRoot", c0, 4], ["aFate", f0, 4]], ix), at = falls(P, T.vec3(0, 1, 0), ROOT, FATE, 0).xyz;
    var rill = lay(scene, g, at, T.wgslFn(RILL)({ ...lit(at, 0.012), uv: attr("aRill"), head, eye, t: time }), { clear: 1, order: 6 });
  }

  // ---- the great wave
  const big = V4(0, 0, 0, 0);
  let wave;
  {
    const nu = 150, nv = 46, p = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) p.push(i / nu, j / nv, 0);
    const g = geo(p, 0, [], net(nu, nv)),
      breaker = T.wgslFn(BREAKER),
      at = breaker({ g: P.xy, big, t: time, line: crest, ask: T.float(0) }),
      nn = breaker({ g: P.xy, big, t: time, line: crest, ask: T.float(1) }).xyz,
      surge = T.wgslFn(SURGE);
    wave = things(g, at.xyz, (e, low) => surge({ ...lit(at.xyz, 0.03), nv: vy(nn), g: vy(P.xy), high: vy(at.w), big, t: time, eye: e, low }), {
      mirror: 1,
      clear: 1,
      solid: 1,
      order: 7,
      shadow: false,
    });
  }

  // ---- grains that run and fall, drops from the wave
  {
    const p = [],
      b = [],
      v = [],
      c = [],
      ix = [],
      add = (o, w, k) => {
        const e = p.length / 3;
        for (const q of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          p.push(...o);
          b.push(...w);
          v.push(...k);
          c.push(...q);
        }
        ix.push(e, e + 1, e + 2, e, e + 2, e + 3);
      };
    const R = (n) => chance(n * 1.37 + 0.71);
    let q = 0;
    const seenOf = new Map();
    for (let i = 0; i < S.count; i++) {
      const o = i * 4;
      if (S.c[o + 3] < 0.09) continue;
      const key = S.c[o] + "," + S.c[o + 1];
      (seenOf.get(key) ?? seenOf.set(key, []).get(key)).push(i);
    }
    for (const list of seenOf.values()) {
      const o = list[0] * 4, [t0, dur, , r] = S.f.slice(o, o + 4), h = S.c[o + 3];
      for (let k = 0, n = Math.round(8 + 46 * Math.min(1, h * r * 6)); k < n; k++) {
        const i = list[Math.floor(R(++q) * list.length)] * 3, y = S.p[i + 1], a = clip((y - S.c[o + 2]) / h);
        add([S.p[i] + S.n[i] * 0.01, y, S.p[i + 2] + S.n[i + 2] * 0.01], [
          t0 + dur * (0.02 + 0.20 * R(++q) + 0.10 * (1 - a)),
          0.5 + 0.9 * R(++q),
          0,
          0.7 + 0.9 * R(++q),
        ], [S.n[i] * 0.05 + 0.03 * (R(++q) - 0.5), 0.02 * R(++q), S.n[i + 2] * 0.05 + 0.03 * (R(++q) - 0.5)]);
      }
    }
    for (let k = 0; k < 900; k++) {
      const s = 176 + 14 * R(++q),
        z = mix(-6.7, -3.3, R(++q)),
        high = tell("wave", s)[0] * ramp(z, -7.6, -6.3) * (1 - ramp(z, -4.1, -2.55)),
        wide = 0.16 + 0.8 * high;
      add([crestAt(s) + SLANT * (z + 4.4) - 0.40 * wide, high * (0.92 + 0.12 * R(++q)), z + 0.17 * wide], [
        s,
        0.6 + 1.2 * R(++q),
        1,
        0.7 + 1.5 * R(++q) ** 2,
      ], [-0.10 - 0.30 * R(++q), 0.05 + 0.26 * R(++q) ** 2, 0.14 * (R(++q) - 0.4)]);
    }
    for (let k = 0; k < 420; k++) {
      const a = R(++q) * TAU, x = city.grown.x - 0.05 + 0.46 * Math.cos(a), z = city.grown.z + 0.05 + 0.40 * Math.sin(a);
      add([x, 0.34 + 0.12 * R(++q), z], [184.2 + 5 * R(++q) - x * 0.8, 0.8 + 1.0 * R(++q), 1, 0.8 + 1.5 * R(++q) ** 2], [
        0.24 * (R(++q) - 0.65),
        0.18 + 0.34 * R(++q),
        0.16 * (R(++q) - 0.2),
      ]);
    }
    const g = geo(p, 0, [["aBorn", b, 4], ["aGo", v, 3], ["aCorner", c, 2]], ix),
      at = T.wgslFn(FLY)({ o: P, b: T.attribute("aBorn", "vec4"), v: T.attribute("aGo", "vec3"), c: T.attribute("aCorner", "vec2"), s: st.x });
    lay(scene, g, at.xyz, T.wgslFn(SPECK)({ c: attr("aCorner", "vec2"), b: attr("aBorn"), age: vy(at.w), ...lit(at.xyz, 0.01) }), {
      clear: 1,
      order: 8,
    });
  }

  kit.post({ shadow: 0.42 });
  const front = (r, t) => {
    if (!r) return -9;
    let x = r.marks[0][0] - 0.05;
    for (const [a, b, s, e] of r.marks) if (t >= s) x = mix(a, b, clip((t - s) / Math.max(0.05, e - s)));
    return x;
  };
  let shown = [-2, -2], made2 = [null, null];
  return {
    frame(m) {
      const t = m.t, s = tale(t), sing = sings(s);
      time.value = t;
      past.value = m.p;
      thump.value = m.bass * m.play;
      // ---- the hour
      turnSun(Math.round(s * 2) / 2);
      const v = (n) => tell(n, s)[0];
      day.value.set(v("dawn"), 1 + 0.16 * sing - 0.10 * ramp(s, 169, 176) * (1 - ramp(s, 192, 197)));
      gust.value = 0.42 + 0.46 * sing + 0.35 * ramp(s, 170, 176) * (1 - ramp(s, 190, 196)) - 0.14 * ramp(s, 226, 234);
      // ---- the water: with every line a wave runs up
      let run = 0;
      for (const l of lines) {
        if (l.start > t) break;
        const a = t - l.start;
        if (a < 3.4) run += ramp(a, 0, 0.9) * (1 - ramp(a, 1.1, 3.4)) * (0.45 + 0.45 * chance(l.i ?? 1));
      }
      const push = 0.13 * run * ramp(s, 10, 30) * (1 - ramp(s, 168, 171)) + 0.02 * Math.sin(t * 0.7);
      st.value.set(s, v("cut"), v("clean"), ramp(s, 180, 190));
      // while there are words the sea keeps to its side of the beach
      let talk = 0;
      for (const l of lines) {
        if (t > l.start - 2 && t < l.end + 2) {
          talk = Math.max(talk, ramp(t, l.start - 1.8, l.start - 0.4) * (1 - ramp(t, l.end + 0.4, l.end + 1.8)));
        }
      }
      const reach = v("beach");
      name.value.set(
        mix(-2.3, -0.9, 1 - ramp(s, 186.9, 188.9) + ramp(s, 194.5, 197.5)),
        s > 223.2 ? mix(-3.52, HOME[1] - 0.09, ramp(s, 223.2, 231.6)) : -9,
        0,
        0,
      );
      tide.value.set(v("level"), mix(reach, Math.min(reach, 0.06), talk) + push * 0.35, v("walls") + push, v("climb"));
      const farthest = (n) => {
        let x = -9;
        for (const [a, b] of TALE[n]) if (a <= s) x = Math.max(x, b);
        return Math.max(x, v(n));
      };
      licked.value.set(farthest("beach") + 0.10, farthest("walls") + 0.06, farthest("climb") + 0.012, v("fresh"));
      head.value.set(v("rill"), 1 - ramp(s, 174, 180));
      rill.visible = s > 95 && s < 181;
      const W = [v("wave"), v("curl"), v("spent")];
      big.value.set(s, ...W);
      crest.value.set(crestAt(clip(s, 172, 195)), SLANT);
      wave.show(W[0] > 0.01);
      door.value = v("door") + (s > 98.5 && s < 107 ? 0.05 * Math.sin(t * 5) : 0);
      ring.value = (0.62 * sing + 0.05) * Math.sin(t * TAU / (4 * 60 / (song.bpm || 120)));
      // ---- the words: which line stands in the sand, and which the water is taking
      let i = turns.length - 1;
      while (i >= 0 && turns[i].at > t) i--;
      const now = turns[i],
        a = now ? t - now.at : 0,
        lost = now ? t - now.gone : -1,
        taking = now?.flow && a < SHEET,
        here = now && lost < SHEET ? i : -1,
        before = taking ? i - 1 : -1;
      if (here !== shown[0] || (before >= 0 && shown[1] !== before)) {
        const keep = shown[1];
        shown = [here, here >= 0 ? (now.flow ? i - 1 : -1) : keep];
        made2 = shown.map((k) => (k >= 0 ? compose(lines[k], ((k % 2) + 2) % 2) : null));
        if (here >= 0) {
          written = made2.filter(Boolean);
          words.redraw();
        }
      }
      const A = here >= 0 ? made2[0] : null,
        B = before >= 0 ? made2[1] : null,
        leaves = now && !now.flow === false && lost < 0 ? a : lost >= 0 ? lost : now?.flow ? a : 9,
        sheetX = (x) => (x < 0 ? 9 : x < SHEET ? mix(1.35, -1.75, x / SHEET) : mix(-1.75, 1.9, 1 - (1 - ramp(x, SHEET, SHEET + 0.95)) ** 1.5)),
        X = sheetX(leaves);
      wash.value.set(X, 1 - ramp(leaves, SHEET + 0.4, SHEET + 0.95), -2.74, 0.52);
      const gonePart = lost >= 0 && lost < SHEET;
      const put = (k, r) => rows4[k].value.set(...(r?.at ?? [1, 1, 0, -1]));
      put(0, gonePart ? null : A?.rows[0]);
      put(1, gonePart ? null : A?.rows[1] ?? A?.rows[0]);
      const O = gonePart ? A : B;
      put(2, O?.rows[0]);
      put(3, O?.rows[1] ?? O?.rows[0]);
      turn.value.set(taking || gonePart ? X : -9, now && !now.flow ? mix(-1.4, 1.5, clip(a / 0.8)) : 9, O ? 1 : 0, A && !gonePart ? 1 : 0);
      sung.value.set(front(A?.rows[0], t), front(A?.rows[1] ?? A?.rows[0], t), A?.split ?? 0, O?.split ?? 0);
      // ---- the king, the traveller, the hand
      hisDay(s, t, m);
      toyUp.value = ramp(s, 232.4, 240.6);
      const [hx, hz] = WAY(m.p);
      HEAD.value.set(hx, groundAt(hx, hz) - 0.004, hz);
      going.value = m.playing ? 1 : 0;
      hot.value = kit.follow(hot.value, m.hover === "play" ? 1 : 0, 0.08, m.dt);
      pointAt.value.y = kit.follow(pointAt.value.y, m.hover === "seek" ? 1 : 0, 0.08, m.dt);
      if (m.hover === "seek") pointAt.value.x = m.pointer.x * deepAt(-192) / F;
      const [cx, cy] = seen(...coinMid);
      kit.controls({
        play: { x: cx, y: cy, r: 32 },
        seek: {
          path: many(33, (_, k) => {
            const [x, z] = WAY(k / 32);
            return seen(x, 0.03, z);
          }),
          reach: 14,
        },
      });
    },
  };
}
