// The thing alone, cut out, for shelves and posters.
import { cutOut } from "./desk.ts";
import { H, W, type Stage } from "./stage.ts";
import { canvasOf } from "./type.ts";

/** `box`: the solid part of the stage it shows, px from the top left: x0, y0, x1, y1. */
export interface Portrait { url: string; box: [number, number, number, number] }
/** A small picture of a theme on nothing, for the shelf, cut to the thing itself and to where it has been `seen`
 *  before: a data: URL short enough for the app. */
export async function portrait(stage: Stage, seen?: Portrait["box"]): Promise<Portrait> {
  const px = await stage.shot(W, H);
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (px[(y * W + x) * 4 + 3] > 170) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 <= x0 || y1 <= y0) { x0 = 180; y0 = 60; x1 = 780; y1 = 500; }
  if (seen) { x0 = Math.min(x0, seen[0]); y0 = Math.min(y0, seen[1]); x1 = Math.max(x1, seen[2] - 1); y1 = Math.max(y1, seen[3] - 1); }
  const whole = cutOut(px, W, H), w = x1 - x0 + 1, h = y1 - y0 + 1;
  for (let k = Math.min(1, 460 / w, 300 / h); ; k *= 0.85) {
    const c = canvasOf(w * k, h * k), g = c.getContext("2d")!;
    g.imageSmoothingQuality = "high"; g.drawImage(whole, x0, y0, w, h, 0, 0, c.width, c.height);
    const url = c.toDataURL("image/png");
    if (url.length < 190000 || k < 0.15) return { url, box: [x0, y0, x1 + 1, y1 + 1] };
  }
}
