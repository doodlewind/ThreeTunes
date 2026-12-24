// Themes in the installed Chrome, headless: the bench for tools/shots.ts and tools/make.ts.
import { build } from "esbuild";
import { createServer } from "node:http";
import { join } from "node:path";
import { chromium, type Page } from "playwright-core";
import type { Portrait } from "../stage/portrait.ts";
import type { Song } from "../stage/song.ts";

export const root = join(import.meta.dirname, "..");
export interface Run { shots: string[]; /** with `bare`: the thing alone, at the last time */ cut: Portrait | null; errors: string[]; notes: string[]; ms: number; gpu: number }

/** `entry`: the page's script; it is there when it has put a function `ready` on the window. */
export async function open(o: { dpr?: number; entry?: string; args?: string[] } = {}) {
  const js = await build({ entryPoints: [join(root, o.entry ?? "tools/harness.ts")], bundle: true, write: false, format: "esm", target: "es2022", logLevel: "error" });
  const server = createServer((q, r) => {
    if (q.url === "/h.js") { r.setHeader("content-type", "text/javascript"); return r.end(js.outputFiles[0].text); }
    r.setHeader("content-type", "text/html; charset=utf-8"); r.end('<!doctype html><meta charset=utf-8><canvas></canvas><script type=module src="/h.js"></script>');
  }).listen(0);
  const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-unsafe-webgpu", "--use-angle=metal", "--enable-features=WebGPU", ...(o.args ?? [])] });
  return {
    async page() { const p = await browser.newPage({ viewport: { width: 1000, height: 600 } }); await p.goto(`http://localhost:${(server.address() as any).port}/?dpr=${o.dpr ?? 1.5}`); await p.waitForFunction("typeof run === 'function' || typeof ready === 'function'"); return p; },
    run: (p: Page, source: string, song: Song, table: number[] | null, cover: string | null, times: number[], bare = false, scale = 1): Promise<Run> => p.evaluate((a: any) => (globalThis as any).run(...a), [source, song, table, cover, times, bare, scale] as any),
    player: (p: Page, source: string, song: Song, table: number[], states: unknown[], bare = false): Promise<Run> => p.evaluate((a: any) => (globalThis as any).runPlayer(...a), [source, song, table, states, bare] as any),
    sheet: (p: Page, list: string[]): Promise<string> => p.evaluate(async (list: string[]) => {
      const w = 960, h = 540, cols = list.length > 1 ? 2 : 1, c = document.createElement("canvas"); c.width = w * cols; c.height = h * Math.ceil(list.length / cols);
      const g = c.getContext("2d")!;
      for (let i = 0; i < list.length; i++) { const im = new Image(); im.src = list[i]; await im.decode(); g.drawImage(im, (i % cols) * w, Math.floor(i / cols) * h, w, h); }
      return c.toDataURL("image/jpeg", 0.88);
    }, list),
    async close() { await browser.close(); server.close(); },
  };
}
export const bytes = (url: string) => Buffer.from(url.slice(url.indexOf(",") + 1), "base64");
