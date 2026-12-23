// The whole app in headless Chrome against tools/dev.ts, picture by picture:
//   node tools/app.ts [--out /tmp/orgel-app] [--fake <theme.js>] [--web] [--dpr 2]
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { root, serve } from "./dev.ts";

const opt = (n: string, d?: string) => { const i = process.argv.indexOf("--" + n); return i < 0 ? d : process.argv[i + 1]; };
const out = opt("out", "/tmp/orgel-app")!, data = join(out, "data"), mac = !process.argv.includes("--web");
rmSync(data, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
const s = await serve({ fake: opt("fake", join(root, "assets/themes/workbench.js")), data, mac });
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-unsafe-webgpu", "--use-angle=metal", "--enable-features=WebGPU", "--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: +opt("dpr", "1.5")!, locale: opt("locale", "en-US") }), wrong: string[] = [];
page.setDefaultTimeout(15000);
page.on("response", (r) => { if (r.status() >= 400) console.log(r.status(), r.url()); });
page.on("pageerror", (e) => { wrong.push(e.message); console.log("✗", e.stack?.slice(0, 600)); });
page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") { console.log(m.type(), m.text().slice(0, 400)); if (m.type() === "error") wrong.push(m.text()); } });
let n = 0;
const shot = async (name: string, wait = 700) => { await page.waitForTimeout(wait); await page.screenshot({ path: join(out, `${String(++n).padStart(2, "0")}-${name}.jpg`), type: "jpeg", quality: 88 }); };
const act = (a: string) => page.click(`[data-act="${a}"]`, { timeout: 4000 });
const step = async (name: string, f: () => Promise<unknown>) => { try { await f(); } catch (e) { wrong.push(name); console.log(`✗ ${name}: ${(e as Error).message.split("\n")[0]}`); await shot("wrong-" + name); } };
await page.goto(`http://localhost:${s.port}/`);
await step("home", async () => { await page.waitForSelector(".tile b"); await shot("home", 2500); });
await step("example", async () => { await act("listen"); await shot("example", 1500); await page.mouse.move(300, 300); await shot("example-bar", 400); await page.keyboard.press("Escape"); });
if (mac) {
  await step("heard", async () => { await page.evaluate(() => (globalThis as any).devHear({ app: "spotify", title: "Lemon", artist: "Kenshi Yonezu", album: "Lemon", duration: 256, position: 60, playing: true, at: Date.now() })); await shot("heard"); });
  await step("pick", async () => { await act("new"); await shot("pick", 900); });
  await step("sheet", async () => { await act("song"); await page.waitForFunction(() => !document.querySelector("[data-words]")?.textContent?.includes("Looking"), undefined, { timeout: 20000 }); await shot("sheet"); });
  await step("work", async () => { await page.fill("[data-in=wish]", "a street after the rain"); await act("start"); await shot("work-1", 1200); await page.waitForFunction(() => /Writing/.test(document.querySelector("[data-step]")?.textContent ?? ""), undefined, { timeout: 60000 }); await shot("work-2", 1300); });
  await step("made", async () => { await page.waitForSelector(".player", { timeout: 90000 }); await shot("made", 2500); });
  await step("change", async () => { await page.mouse.move(200, 200); await act("ask"); await page.fill("[data-in=ask]", "a brighter chorus"); await shot("ask"); await page.keyboard.press("Escape"); });
  await step("shelf", async () => { await page.mouse.move(210, 220); await act("home"); await shot("shelf", 1500); });
  await step("again", async () => { await page.reload(); await page.waitForSelector(".tile.new"); await shot("again", 2500); });
}
await browser.close(); s.close();
console.log(wrong.length ? `✗ ${wrong.length} problem(s)` : "✓ no errors", "→", out);
process.exitCode = wrong.length ? 1 : 0;
