// Text a theme can animate a character at a time. The characters of one text are drawn once into a canvas (red: the
// letter, green: its outline, blue: a soft halo) and shown as one instanced mesh; `chars[i]` moves, turns, scales and
// colours each of them.
import * as THREE from "three/webgpu";
import * as TSL from "three/tsl";
import { withHelpers } from "./wgsl.ts";

/** What a font name in a theme means here. The first family that exists is used. */
export const FONTS: Record<string, string> = {
  mincho: '"Hiragino Mincho ProN", "Songti SC", "ThreeTunes Mincho", "Yu Mincho", "Noto Serif CJK JP", serif',
  gothic: '"Hiragino Sans", "PingFang SC", "ThreeTunes Gothic", "Yu Gothic", "Noto Sans CJK JP", sans-serif',
  round: '"Hiragino Maru Gothic ProN", "Yuanti SC", "ThreeTunes Round", "Noto Sans CJK JP", sans-serif',
  hand: '"Klee", "HanziPen SC", "ThreeTunes Hand", "Hiragino Mincho ProN", serif',
  brush: '"Kaiti SC", "YuKyokasho", "ThreeTunes Hand", "Hiragino Mincho ProN", serif',
  poster: '"Toppan Bunkyu Midashi Gothic", "Hiragino Sans", "ThreeTunes Poster", "Yu Gothic", sans-serif',
  headline: '"Toppan Bunkyu Midashi Mincho", "Hiragino Mincho ProN", "ThreeTunes Mincho", serif',
  didot: 'Didot, "Bodoni 72", "Hiragino Mincho ProN", "ThreeTunes Mincho", serif',
  futura: 'Futura, "Avenir Next", "Hiragino Sans", "ThreeTunes Gothic", sans-serif',
  condensed: '"DIN Condensed", "Avenir Next Condensed", "Hiragino Sans", "ThreeTunes Gothic", sans-serif',
  typewriter: '"American Typewriter", "Courier New", "Klee", "ThreeTunes Hand", monospace',
  tahoma: 'Tahoma, Verdana, "PingFang SC", "Hiragino Sans", "ThreeTunes Gothic", sans-serif',
  mono: 'Menlo, "SF Mono", "Hiragino Sans", "ThreeTunes Gothic", monospace',
};

export interface TextOptions {
  font?: string; size?: number; weight?: number; italic?: boolean; vertical?: boolean;
  /** extra space between characters, in ems */
  spacing?: number;
  /** rows longer than this wrap (px; the height of a column when vertical) */
  max?: number; lineHeight?: number; align?: "left" | "center" | "right";
  color?: string; sungColor?: string;
  outline?: number; outlineColor?: string;
  /** 0..1: a halo around the letters */
  glow?: number; glowColor?: string;
  /** letters made of something: `rough` px of ragged edge (paint, chalk, ink on felt), `relief` 0..1 of thickness lit
   *  from the upper left (thick paint, cut paper, engraving when negative) */
  rough?: number; relief?: number;
}
export interface Glyph {
  c: string; i: number; n: number;
  /** its place in the text, from the text's middle (px), and the size of its box */
  readonly home: { x: number; y: number }; readonly w: number; readonly h: number;
  /** offsets from home, turn (radians), scale, 0..1 opacity */
  x: number; y: number; z: number; rot: number; scale: number; sx: number; sy: number; skew: number; alpha: number;
  color: string | null; sungColor: string | null;
  /** 0..1: how far the sung colour has crossed it */
  sung: number;
  start: number; end: number;
}
export type Text = THREE.Mesh & {
  text: string; chars: Glyph[]; w: number; h: number; alpha: number; color: string; sungColor: string; glow: number;
  set(text: string): void; reset(): void; update(): void; dispose(): void;
};

const colors = new Map<string, [number, number, number]>();
/** A CSS colour in linear light. */
export function linear(css: string): [number, number, number] {
  let c = colors.get(css);
  if (!c) { const k = new THREE.Color(css); c = [k.r, k.g, k.b]; if (colors.size > 4000) colors.clear(); colors.set(css, c); }
  return c;
}

const TURN = /[ー〜～…—–\-（）()「」『』【】［］\[\]〈〉《》＝=~]/;
const CORNER = /[、。，．]/;
const TINY = /[ゃゅょぁぃぅぇぉっゎャュョァィゥェォッヮ]/;
const NOSTART = /[、。，．！？!?」』）)】ー〜っゃゅょぁぃぅぇぉッャュョァィゥェォ…]/;

let scratch: CanvasRenderingContext2D | null = null;
const measurer = () => (scratch ??= canvasOf(8, 8).getContext("2d") as CanvasRenderingContext2D);
export function canvasOf(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
}

interface Placed { c: string; x: number; y: number; w: number; h: number; turn: boolean; ox: number; oy: number }

/** What it costs to begin a row with `b` after `a`, 0..1; Infinity where a row must not begin. */
function breaking(a: string, b: string): number {
  if (NOSTART.test(b) || /[「『（(【]/.test(a)) return Infinity;
  if (/\s/.test(a) || /[、。，．！？!?」』）)…]/.test(a)) return 0;
  if (/\s/.test(b)) return Infinity; // the space stays at the end of the row before
  if (/[\p{Script=Latin}\d'’]/u.test(a) && /[\p{Script=Latin}\d'’]/u.test(b)) return 9;
  // a new phrase usually begins where kana turn into kanji or katakana
  if (/\p{Script=Hiragana}/u.test(a) && /[\p{Script=Han}\p{Script=Katakana}]/u.test(b)) return 0.12;
  return /\p{Script=Han}/u.test(a) && /\p{Script=Han}/u.test(b) ? 0.7 : 0.9;
}
/** Rows no longer than `max`, as few as possible, about as long as each other, and broken where the words allow it. */
function wrap(cells: { c: string; w: number }[], max: number, gap: number): { c: string; w: number }[][] {
  const n = cells.length, at = [0];
  for (const x of cells) at.push(at[at.length - 1] + x.w + gap);
  if (at[n] - gap <= max || !n) return [cells];
  const best = new Float64Array(n + 1).fill(Infinity), back = new Int32Array(n + 1);
  best[0] = 0;
  for (let j = 1; j <= n; j++) {
    const cut = j === n ? 0 : breaking(cells[j - 1].c, cells[j].c);
    if (cut === Infinity) continue;
    for (let i = j - 1; i >= 0; i--) {
      const w = at[j] - at[i] - gap - (/\s/.test(cells[j - 1].c) ? cells[j - 1].w : 0);
      if (w > max && i < j - 1) break;
      const c = best[i] + 1 + ((max - w) / max) ** 2 * 1.4 + cut * 1.7;
      if (c < best[j]) { best[j] = c; back[j] = i; }
    }
  }
  if (best[n] === Infinity) return [cells];
  const rows: { c: string; w: number }[][] = [];
  for (let j = n; j > 0; j = back[j]) { const row = cells.slice(back[j], j); while (row.length > 1 && /\s/.test(row[row.length - 1].c)) row.pop(); rows.unshift(row); }
  return rows;
}

function layout(text: string, o: Required<Pick<TextOptions, "size" | "spacing" | "lineHeight" | "align">> & TextOptions, font: string): { cells: Placed[]; w: number; h: number } {
  const g = measurer();
  g.font = font;
  const em = o.size, gap = o.spacing * em, max = o.max ?? Infinity;
  const width = (c: string) => (o.vertical ? (/\s/.test(c) ? em * 0.5 : /[\p{Script=Latin}\d]/u.test(c) ? em * 0.86 : em) : g.measureText(c).width);
  const rows = text.split("\n").flatMap((p) => wrap([...p].map((c) => ({ c, w: width(c) })), max, gap));
  const widths = rows.map((r) => r.reduce((s, x) => s + x.w + gap, 0));
  const len = widths.map((w) => Math.max(0, w - gap)), long = Math.max(...len, 1), pitch = em * o.lineHeight;
  const cells: Placed[] = [];
  rows.forEach((row, r) => {
    let at = o.align === "left" ? 0 : o.align === "right" ? long - len[r] : (long - len[r]) / 2;
    for (const { c, w } of row) {
      if (o.vertical) {
        const turn = TURN.test(c), corner = CORNER.test(c), tiny = TINY.test(c);
        cells.push({ c, x: ((rows.length - 1) / 2 - r) * pitch, y: long / 2 - at - w / 2, w: em, h: w || em, turn, ox: corner ? em * 0.58 : tiny ? em * 0.1 : 0, oy: corner ? em * 0.55 : tiny ? em * 0.1 : 0 });
      } else cells.push({ c, x: at + w / 2 - long / 2, y: ((rows.length - 1) / 2 - r) * pitch, w, h: em, turn: false, ox: 0, oy: 0 });
      at += w + gap;
    }
  });
  const block = rows.length * pitch - (pitch - em);
  return o.vertical ? { cells, w: block, h: long } : { cells, w: long, h: block };
}

/** Blue: two soft copies of the letters (red), a wide one and a narrow one. By hand and at a quarter of the size: the
 *  canvas's own shadows take CoreGraphics 30 ms a letter. */
function halos(canvas: HTMLCanvasElement, g: CanvasRenderingContext2D, em: number) {
  const w = Math.max(1, Math.ceil(canvas.width / 4)), h = Math.max(1, Math.ceil(canvas.height / 4)), small = canvasOf(w, h), s = small.getContext("2d", { willReadFrequently: true })!;
  s.drawImage(canvas, 0, 0, w, h);
  const px = s.getImageData(0, 0, w, h), d = px.data, ink = new Float32Array(w * h), sum = new Float32Array(w * h);
  for (let i = 0; i < ink.length; i++) ink[i] = d[i * 4];
  for (const sigma of [em * 0.064, em * 0.024]) {
    // three box blurs make a bell
    const r = Math.max(1, Math.round((Math.sqrt(4 * sigma * sigma + 1) - 1) / 2));
    let a = ink.slice(), b = new Float32Array(w * h);
    for (let pass = 0; pass < 3; pass++) { box(a, b, w, h, r, 1, w); box(b, a, h, w, r, w, 1); }
    for (let i = 0; i < sum.length; i++) sum[i] += a[i];
  }
  for (let i = 0; i < sum.length; i++) { d[i * 4] = d[i * 4 + 1] = 0; d[i * 4 + 2] = Math.min(255, sum[i]); d[i * 4 + 3] = 255; }
  s.putImageData(px, 0, 0);
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
  g.drawImage(small, 0, 0, w * 4, h * 4);
}
/** A running mean over 2r+1 cells along rows of `n` cells `step` apart; there are `m` rows, `row` apart. */
function box(a: Float32Array, b: Float32Array, n: number, m: number, r: number, step: number, row: number) {
  const k = 1 / (2 * r + 1);
  for (let j = 0; j < m; j++) {
    const o = j * row;
    let s = 0;
    for (let i = 0; i <= r && i < n; i++) s += a[o + i * step];
    for (let i = 0; i < n; i++) {
      b[o + i * step] = s * k;
      if (i + r + 1 < n) s += a[o + (i + r + 1) * step];
      if (i - r >= 0) s -= a[o + (i - r) * step];
    }
  }
}

export function makeText(text: string, options: TextOptions, density: number): Text {
  const o = { size: 40, weight: 400, spacing: 0, lineHeight: 1.45, align: "center" as const, color: "#ffffff", ...options };
  const family = FONTS[o.font ?? "mincho"] ?? `${o.font}, ${FONTS.gothic}`;
  const css = (px: number) => `${o.italic ? "italic " : ""}${o.weight} ${px}px ${family}`;
  const mesh = new THREE.Mesh() as unknown as Text;
  let texture: THREE.CanvasTexture | null = null;
  let geometry: THREE.InstancedBufferGeometry | null = null;
  let attr: Record<string, THREE.InstancedBufferAttribute> = {};
  let pad = 0;

  const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide });
  const outline = TSL.uniform(new THREE.Color(o.outlineColor ?? "#000000")), halo = TSL.uniform(new THREE.Color(o.glowColor ?? o.color));
  const glow = TSL.uniform(o.glow ?? 0), whole = TSL.uniform(1), stroke = TSL.uniform(o.outline ? 1 : 0);
  const tex = TSL.texture(new THREE.Texture());
  {
    const { attribute, varying, vec2, vec3, vec4, float, mix, positionGeometry, smoothstep, max, sin, cos } = TSL as any;
    const pos = attribute("aPos", "vec4"), box = attribute("aBox", "vec4"), at = attribute("aUv", "vec4"), ca = attribute("aColor", "vec4"), cb = attribute("aSung", "vec4"), more = attribute("aMore", "vec4");
    const corner = positionGeometry.xy; // -0.5..0.5
    const local = vec2(corner.x.mul(box.x).add(corner.y.mul(box.y).mul(more.y)), corner.y.mul(box.y));
    const s = sin(pos.w), c = cos(pos.w);
    material.positionNode = vec3(local.x.mul(c).sub(local.y.mul(s)).add(pos.x), local.x.mul(s).add(local.y.mul(c)).add(pos.y), pos.z);
    const uv = varying(vec2(at.x.add(corner.x.add(0.5).mul(at.z)), at.y.add(float(0.5).sub(corner.y).mul(at.w))));
    // how far across the letter this pixel is, 0..1 in the singing direction, without the padding
    const along = varying(o.vertical ? float(0.5).sub(corner.y.mul(box.w)) : corner.x.mul(box.z).add(0.5));
    const a = varying(ca), b = varying(cb), sung = varying(more.x);
    let ink = (tex as any).sample(uv), edge: any = null;
    if (o.rough || o.relief) {
      // px of the stage → texture, and where on the letter the grain is
      const px = varying(vec2(at.z.div(box.x), at.w.div(box.y))), where = varying(vec2(pos.x.add(corner.x.mul(box.x)), pos.y.add(corner.y.mul(box.y))));
      const t = (TSL as any).wgslFn(`fn letter(tx: texture_2d<f32>, sm: sampler, uv: vec2f, px: vec2f, at: vec2f, rough: f32, relief: f32) -> vec4f {
        let jag = vec2f(noise(at * 0.62) - 0.5 + 0.6 * (noise(at * 1.9) - 0.5), noise(at * 0.62 + 9.0) - 0.5 + 0.6 * (noise(at * 1.9 + 5.0) - 0.5)) * rough;
        let u0 = uv + jag * px;
        let a = textureSample(tx, sm, u0);
        let b = textureSample(tx, sm, u0 + vec2f(-0.9, -1.1) * px * sign(relief)).r;
        return vec4f(a.rgb, (a.r - b) * abs(relief));
      }\n${withHelpers("noise").slice(6)}`);
      ink = t({ tx: tex, sm: (TSL as any).sampler(tex), uv, px, at: where, rough: float(o.rough ?? 0), relief: float(o.relief ?? 0) });
      edge = ink.w;
    }
    const k = smoothstep(along.sub(0.04), along.add(0.04), sung.mul(1.08).sub(0.04));
    const fill = mix(a.rgb, b.rgb, k);
    const body = max(ink.r, ink.g.mul(stroke)), light = ink.b.mul(glow);
    let rgb = mix(mix(halo, outline, ink.g.mul(stroke).div(max(body, 1e-3)).clamp(0, 1)), fill, ink.r.div(max(max(body, light), 1e-3)).clamp(0, 1));
    let solid = max(body, light);
    if (edge) { // the side in the light, the side in the shade, and the shadow it throws
      const shade = edge.negate().clamp(0, 1).mul(0.55);
      rgb = rgb.mul(edge.clamp(0, 1).mul(0.35).add(1)).add(edge.clamp(0, 1).mul(0.06)).mul(body.div(max(max(body, shade), 1e-3)).clamp(0, 1));
      solid = max(solid, shade);
    }
    material.fragmentNode = vec4(rgb, solid.mul(mix(a.a, b.a, k)).mul(whole));
  }
  mesh.material = material;
  mesh.frustumCulled = false;
  (mesh as any).isKitText = true;

  const build = (value: string) => {
    texture?.dispose(); geometry?.dispose();
    const { cells, w, h } = layout(value, o, css(o.size));
    mesh.text = value; mesh.w = w; mesh.h = h;
    pad = Math.ceil(o.size * 0.16 + (o.outline ?? 0) + (o.glow !== undefined ? o.size * 0.45 : 0));
    const k = Math.min(density, 1800 / (o.size * 4));
    // cells of one size in a grid
    const cw = Math.ceil((Math.max(o.size, ...cells.map((c) => c.w)) + pad * 2) * k), ch = Math.ceil((o.size * 1.25 + pad * 2) * k);
    const cols = Math.max(1, Math.min(cells.length, Math.floor(2048 / cw))), rows = Math.max(1, Math.ceil(cells.length / cols));
    const canvas = canvasOf(cols * cw, Math.min(4096, rows * ch)), g = canvas.getContext("2d")!;
    g.fillStyle = "#000"; g.fillRect(0, 0, canvas.width, canvas.height);
    g.font = css(o.size * k); g.textAlign = "center"; g.textBaseline = "alphabetic"; g.lineJoin = "round";
    g.globalCompositeOperation = "lighter";
    const n = cells.length;
    const pos = new Float32Array(n * 4), box = new Float32Array(n * 4), uv = new Float32Array(n * 4), ca = new Float32Array(n * 4), cb = new Float32Array(n * 4), more = new Float32Array(n * 4);
    cells.forEach((c, i) => {
      const cx = (i % cols) * cw + cw / 2, cy = Math.floor(i / cols) * ch + ch / 2;
      g.save();
      g.beginPath(); g.rect(cx - cw / 2, cy - ch / 2, cw, ch); g.clip();
      g.translate(cx + c.ox * k, cy - c.oy * k);
      if (c.turn) { g.rotate(Math.PI / 2); if (/[ー〜～~]/.test(c.c)) g.scale(1, -1); }
      const base = o.size * k * 0.37;
      if (o.outline) { g.strokeStyle = "rgb(0,255,0)"; g.lineWidth = o.outline * 2 * k; g.strokeText(c.c, 0, base); }
      g.fillStyle = "rgb(255,0,0)"; g.fillText(c.c, 0, base);
      g.restore();
      uv.set([((i % cols) * cw) / canvas.width, (Math.floor(i / cols) * ch) / canvas.height, cw / canvas.width, ch / canvas.height], i * 4);
    });
    if (o.glow !== undefined) halos(canvas, g, o.size * k);
    texture = new THREE.CanvasTexture(canvas);
    texture.flipY = false; texture.colorSpace = THREE.NoColorSpace; texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter; texture.anisotropy = 4;
    (tex as any).value = texture;
    geometry = new THREE.InstancedBufferGeometry();
    geometry.setIndex([0, 1, 2, 2, 1, 3]);
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-0.5, 0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, -0.5, 0]), 3));
    geometry.instanceCount = n;
    attr = {};
    for (const [name, data] of Object.entries({ aPos: pos, aBox: box, aUv: uv, aColor: ca, aSung: cb, aMore: more })) {
      const a = new THREE.InstancedBufferAttribute(data, 4);
      if (name !== "aUv") a.setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute(name, a); attr[name] = a;
    }
    mesh.geometry = geometry;
    const W = cw / k, H = ch / k;
    mesh.chars = cells.map((c, i) => ({
      c: c.c, i, n, home: { x: c.x, y: c.y }, w: c.w, h: c.h, x: 0, y: 0, z: 0, rot: 0, scale: 1, sx: 1, sy: 1, skew: 0, alpha: 1, color: null, sungColor: null, sung: 0, start: 0, end: 0,
      box: [W, H, W / Math.max(1, c.w), H / Math.max(1, c.h)],
    }) as Glyph & { box: number[] });
    mesh.visible = n > 0;
  };

  Object.assign(mesh, {
    alpha: 1, color: o.color, sungColor: o.sungColor ?? o.color, glow: o.glow ?? 0,
    set(value: string) { if (String(value) !== mesh.text) build(String(value)); },
    reset() { for (const c of mesh.chars) Object.assign(c, { x: 0, y: 0, z: 0, rot: 0, scale: 1, sx: 1, sy: 1, skew: 0, alpha: 1, color: null, sungColor: null }); },
    update() {
      if (!mesh.chars.length) return;
      whole.value = Math.max(0, Math.min(1, mesh.alpha)); glow.value = mesh.glow;
      const p = attr.aPos.array, b = attr.aBox.array, ca = attr.aColor.array, cb = attr.aSung.array, m = attr.aMore.array;
      const base = linear(mesh.color), sung = linear(mesh.sungColor);
      for (const c of mesh.chars as (Glyph & { box: number[] })[]) {
        const i = c.i * 4;
        p[i] = c.home.x + c.x; p[i + 1] = c.home.y + c.y; p[i + 2] = c.z; p[i + 3] = c.rot;
        b[i] = c.box[0] * c.scale * c.sx; b[i + 1] = c.box[1] * c.scale * c.sy; b[i + 2] = c.box[2]; b[i + 3] = c.box[3];
        const k = c.color ? linear(c.color) : base, s = c.sungColor ? linear(c.sungColor) : c.color && !options.sungColor ? k : sung, a = Math.max(0, Math.min(1, c.alpha));
        ca[i] = k[0]; ca[i + 1] = k[1]; ca[i + 2] = k[2]; ca[i + 3] = a;
        cb[i] = s[0]; cb[i + 1] = s[1]; cb[i + 2] = s[2]; cb[i + 3] = a;
        m[i] = c.sung; m[i + 1] = c.skew;
      }
      for (const n of ["aPos", "aBox", "aColor", "aSung", "aMore"]) attr[n].needsUpdate = true;
    },
    dispose() { texture?.dispose(); geometry?.dispose(); material.dispose(); },
  });
  build(text);
  mesh.update();
  return mesh;
}
