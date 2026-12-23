// The colour a theme is shown on: a light, neutral backdrop with a breath of the theme's own colour.
export type RGB = [number, number, number];
const rgb = (hex: string): RGB => { const n = parseInt(hex.replace("#", "").slice(0, 6), 16) || 0; return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
/** The colour a theme is remembered by: the most vivid of its palette. */
export function tintOf(palette: readonly string[]): RGB {
  let best: RGB = [0.6, 0.6, 0.6], most = 0.02;
  for (const h of palette) { const c = rgb(h), v = (Math.max(...c) - Math.min(...c)) * (0.5 + 0.5 * Math.max(...c)); if (v > most) { most = v; best = c; } }
  return best;
}
const css = (t: RGB, base: RGB, k: number) => `rgb(${t.map((v, i) => Math.round(255 * (base[i] + (v - base[i]) * k))).join(" ")})`;
const HIGH: RGB = [0.968, 0.966, 0.96], LOW: RGB = [0.85, 0.846, 0.838];
/** For a small picture of it. */
export const backdrop = (palette: readonly string[]) => { const t = tintOf(palette); return `radial-gradient(90% 80% at 46% 26%,${css(t, [1, 1, 1], 0.05)},transparent),linear-gradient(${css(t, HIGH, 0.06)},${css(t, LOW, 0.2)})`; };
/** For a whole page: a wall that bends into the floor without an edge, under one soft lamp. */
export const sweep = (palette: readonly string[]) => { const t = tintOf(palette); return `radial-gradient(56% 62% at 58% 36%,rgb(255 255 255/.8),transparent),linear-gradient(${css(t, HIGH, 0.03)} 0%,${css(t, LOW, 0.12)} 76%,${css(t, HIGH, 0.07)} 100%)`; };
