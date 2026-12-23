// A desk to try themes on: they will stand on wallpapers and beside windows nobody knows, light and dark ones.
import { canvasOf } from "./type.ts";

export function drawDesk(g: CanvasRenderingContext2D, w: number, h: number, dark: boolean) {
  const k = w / 960, box = (x: number, y: number, a: number, b: number, r: number) => { g.beginPath(); g.roundRect(x * k, y * k, a * k, b * k, r * k); };
  g.fillStyle = dark ? "#22302c" : "#c9d3d2"; g.fillRect(0, 0, w, h);
  const hills = dark ? ["#1b2824", "#15201d", "#0f1715"] : ["#b4c3bd", "#9db1a6", "#7f988a"];
  hills.forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= 960; x += 12) g.lineTo(x * k, (300 + i * 80 + Math.sin(x * 0.006 + i * 2) * 34 + Math.sin(x * 0.017 + i) * 12) * k); g.lineTo(w, h); g.fill(); });
  // somebody's window, half under the thing
  g.fillStyle = dark ? "#1d1f22" : "#ffffff"; box(560, 60, 520, 330, 10); g.fill();
  g.fillStyle = dark ? "#2b2e33" : "#ececec"; box(560, 60, 520, 26, 10); g.fill(); g.fillRect(560 * k, 74 * k, 520 * k, 12 * k);
  ["#ff5f57", "#febc2e", "#28c840"].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc((575 + i * 16) * k, 73 * k, 5 * k, 0, 7); g.fill(); });
  g.fillStyle = dark ? "#5b616a" : "#9a9a9a";
  for (let i = 0; i < 15; i++) g.fillRect(580 * k, (104 + i * 18) * k, (180 + ((i * 97) % 160)) * k, 4 * k);
  g.fillStyle = dark ? "#ffffff18" : "#ffffff70"; box(250, 494, 460, 40, 12); g.fill();
  for (let i = 0; i < 9; i++) { g.fillStyle = ["#d98c5f", "#6f9a8d", "#cdb35c", "#b5605a", "#5f7f97"][i % 5]; box(264 + i * 49, 500, 30, 30, 7); g.fill(); }
}

let desks: [HTMLCanvasElement, HTMLCanvasElement] | null = null;
/** A theme's picture (RGBA, premultiplied) on the light or the dark desk, or on `ground`. */
export function onDesk(px: Uint8Array, w: number, h: number, dark: boolean | string): HTMLCanvasElement {
  const c = canvasOf(w, h), g = c.getContext("2d", { willReadFrequently: true })!;
  if (typeof dark === "string") { g.fillStyle = dark; g.fillRect(0, 0, w, h); }
  else {
    if (!desks || desks[0].width !== w) desks = [false, true].map((d) => { const t = canvasOf(w, h); drawDesk(t.getContext("2d")!, w, h, d); return t; }) as typeof desks;
    g.drawImage(desks![dark ? 1 : 0], 0, 0);
  }
  const under = g.getImageData(0, 0, w, h), d = under.data;
  for (let i = 0; i < d.length; i += 4) { const k = 1 - px[i + 3] / 255; d[i] = px[i] + d[i] * k; d[i + 1] = px[i + 1] + d[i + 1] * k; d[i + 2] = px[i + 2] + d[i + 2] * k; d[i + 3] = 255; }
  g.putImageData(under, 0, 0);
  return c;
}
/** The same picture alone, on nothing. */
export function cutOut(px: Uint8Array, w: number, h: number): HTMLCanvasElement {
  const c = canvasOf(w, h), out = new ImageData(w, h), d = out.data;
  for (let i = 0; i < d.length; i += 4) { const a = px[i + 3], k = a ? 255 / a : 0; d[i] = px[i] * k; d[i + 1] = px[i + 1] * k; d[i + 2] = px[i + 2] * k; d[i + 3] = a; }
  c.getContext("2d")!.putImageData(out, 0, 0);
  return c;
}
