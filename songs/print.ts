// A recording's fingerprint: what it sounds like in 32 yes-or-no answers for every 46 ms, after Haitsma and Kalker (2002). Two
// files of one recording agree in most of them, whatever format, loudness or tags they have; two recordings of one song do
// not. It also says where in one file the other begins, so that a theme's clock is right to the frame. Nothing can be
// heard from it.
const RATE = 5512.5, SIZE = 2048, HOP = 256, BITS = 32;
/** Seconds from one answer to the next. */
export const STEP = HOP / RATE;
export type Print = Uint32Array;

/** Mono at 5.5 kHz: a windowed sinc, so that nothing above folds into what is counted. */
function lower(channels: Float32Array[], rate: number): Float32Array {
  const k = rate / RATE, n = channels[0].length, half = Math.ceil(8 * k), many = Number.isInteger(k) ? 1 : 64, out = new Float32Array(Math.floor(n / k));
  // one set of weights for each place between two samples
  const sets = Array.from({ length: many }, (_, q) => Float32Array.from({ length: 2 * half + 1 }, (_, j) => {
    const d = j - half - q / many, x = Math.PI * 0.9 * (d / k);
    return Math.abs(d) > half ? 0 : ((Math.abs(x) < 1e-9 ? 1 : Math.sin(x) / x) * (0.54 + 0.46 * Math.cos((Math.PI * d) / half)) * 0.9) / k;
  }));
  for (const c of channels) for (let i = 0; i < out.length; i++) {
    const at = Math.round(i * k * many), w = sets[at % many], from = Math.floor(at / many) - half;
    let s = 0;
    for (let j = Math.max(0, -from), end = Math.min(w.length, n - from); j < end; j++) s += c[from + j] * w[j];
    out[i] += s / channels.length;
  }
  return out;
}

/** In place, |x| = SIZE. */
function fft(re: Float32Array, im: Float32Array, cos: Float32Array, sin: Float32Array, rev: Uint16Array) {
  const n = re.length;
  for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) {
    const h = len >> 1, s = n / len;
    for (let i = 0; i < n; i += len) for (let j = 0, k = 0; j < h; j++, k += s) {
      const a = i + j, b = a + h, x = re[b] * cos[k] + im[b] * sin[k], y = im[b] * cos[k] - re[b] * sin[k];
      re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
    }
  }
}

export function print(channels: Float32Array[], rate: number): Print {
  const x = lower(channels.slice(0, 2), rate), n = Math.max(0, Math.floor((x.length - SIZE) / HOP) + 1), out = new Uint32Array(Math.max(0, n - 1));
  const re = new Float32Array(SIZE), im = new Float32Array(SIZE), win = new Float32Array(SIZE), cos = new Float32Array(SIZE / 2), sin = new Float32Array(SIZE / 2), rev = new Uint16Array(SIZE);
  for (let i = 0; i < SIZE; i++) { win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE); let r = 0; for (let b = 1, v = i; b < SIZE; b <<= 1, v >>= 1) r = (r << 1) | (v & 1); rev[i] = r; }
  for (let i = 0; i < SIZE / 2; i++) { cos[i] = Math.cos((2 * Math.PI * i) / SIZE); sin[i] = Math.sin((2 * Math.PI * i) / SIZE); }
  // 33 bands of equal width to the ear from 300 to 2000 Hz
  const edge = Array.from({ length: BITS + 2 }, (_, i) => Math.round((300 * (2000 / 300) ** (i / (BITS + 1))) / (RATE / SIZE)));
  let last = new Float64Array(BITS + 1), now = new Float64Array(BITS + 1);
  for (let f = 0; f < n; f++) {
    for (let i = 0; i < SIZE; i++) { re[i] = x[f * HOP + i] * win[i]; im[i] = 0; }
    fft(re, im, cos, sin, rev);
    for (let b = 0; b <= BITS; b++) { let e = 0; for (let i = edge[b]; i < Math.max(edge[b] + 1, edge[b + 1]); i++) e += re[i] * re[i] + im[i] * im[i]; now[b] = e; }
    if (f) { let bits = 0; for (let b = 0; b < BITS; b++) if (now[b] - now[b + 1] - (last[b] - last[b + 1]) > 0) bits |= 1 << b; out[f - 1] = bits >>> 0; }
    [last, now] = [now, last];
  }
  return out;
}

const ones = (v: number) => { v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };
/** The share of answers in which `b`, moved by `shift` steps, differs from `a`. Silence says nothing and does not count. */
function differ(a: Print, b: Print, shift: number, every: number): { share: number; n: number } {
  let bad = 0, n = 0;
  for (let i = Math.max(0, shift), end = Math.min(a.length, b.length + shift); i < end; i += every) { const x = a[i], y = b[i - shift]; if (!x && !y) continue; bad += ones(x ^ y); n++; }
  return { share: n ? bad / (n * BITS) : 1, n };
}
/** Different music agrees in half of them. */
const SAME = 0.33;
/** Whether both are one recording; `offset`: where `theirs` begins in `mine`, in seconds. */
export function compare(mine: Print, theirs: Print, within = 20): { offset: number; share: number } | null {
  if (mine.length < 100 || theirs.length < 100) return null;
  const most = Math.round(within / STEP), least = Math.min(mine.length, theirs.length) * 0.5;
  let best = { shift: 0, share: 1 };
  // first a few answers at every place, then all of them where it looked best
  const rough: { shift: number; share: number }[] = [];
  for (let s = -most; s <= most; s++) { const d = differ(mine, theirs, s, 16); if (d.n * 16 >= least) rough.push({ shift: s, share: d.share }); }
  rough.sort((a, b) => a.share - b.share);
  for (const r of rough.slice(0, 6)) { const d = differ(mine, theirs, r.shift, 1); if (d.share < best.share) best = { shift: r.shift, share: d.share }; }
  if (best.share > SAME) return null;
  // between two steps: it lies nearer to the side that agrees better
  const l = differ(mine, theirs, best.shift - 1, 1).share, r = differ(mine, theirs, best.shift + 1, 1).share, bend = l + r - 2 * best.share;
  return { offset: (best.shift + (bend > 0 ? Math.max(-0.5, Math.min(0.5, (l - r) / (2 * bend))) : 0)) * STEP, share: best.share };
}

/** As a file: "PRN1", the number of answers, the answers, all little-endian. */
export function packPrint(p: Print): Uint8Array {
  const out = new Uint8Array(8 + p.length * 4), v = new DataView(out.buffer);
  out.set([0x50, 0x52, 0x4e, 0x31]); v.setUint32(4, p.length, true);
  p.forEach((x, i) => v.setUint32(8 + i * 4, x, true));
  return out;
}
export function unpackPrint(d: Uint8Array): Print | null {
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength);
  if (d.length < 8 || v.getUint32(0) !== 0x50524e31 || d.length !== 8 + v.getUint32(4, true) * 4) return null;
  return Uint32Array.from({ length: v.getUint32(4, true) }, (_, i) => v.getUint32(8 + i * 4, true));
}
