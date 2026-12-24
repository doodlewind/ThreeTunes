// The whole app in headless Chrome against tools/dev.ts, picture by picture; its parts run side by side:
//   node tools/app.ts [look play make follow need web] [--out /tmp/orgel-app] [--fake <theme.js>] [--dpr 2]
import { mkdirSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Page } from "playwright-core";
import { root, serve } from "./dev.ts";
import { music } from "./fixtures/music.ts";

const argv = process.argv.slice(2), opt = (n: string, d?: string) => { const i = argv.indexOf("--" + n); return i < 0 ? d : argv[i + 1]; };
const out = opt("out", "/tmp/orgel-app")!, wrong: string[] = [];
mkdirSync(out, { recursive: true });
const folder = music(join(out, "music"), root);

interface Hand { page: Page; shot(name: string, wait?: number): Promise<void>; act(a: string): Promise<void>; press(o: string): Promise<void>; plays(title: string): Promise<unknown>; wears(id: string | null): Promise<unknown> }
type Step = [name: string, f: (h: Hand) => Promise<unknown>];
const until = (h: Hand, f: () => unknown, timeout = 30000) => h.page.waitForFunction(f, undefined, { timeout });
/** All three songs in the list, the first one playing. */
const fill: Step = ["songs", async (h) => { await h.wears(null); await h.press("songs"); await h.page.waitForSelector('[data-list="theirs"] .row'); await h.act("all"); await h.act("back"); await h.plays("Paper Lighthouse"); await h.wears(null); }];
const lemon: Step = ["its own theme", async (h) => { await h.press("next"); await h.plays("Window Seat"); await h.press("next"); await h.plays("Lemon"); await h.wears("example:lemon"); await h.shot("switched", 1500); }];

const PARTS: Record<string, { agents?: string; mac?: boolean; steps: Step[] }> = {
  look: { steps: [
    ["first", async (h) => { await h.wears(null); await h.shot("first", 1200); }],
    ["room", async (h) => { await h.press("themes"); await h.page.waitForSelector(".veil.up"); await h.shot("player"); await h.page.click(".tile.first"); await h.page.waitForSelector(".veil.up"); await h.shot("theme"); await h.page.mouse.move(700, 440); await h.page.mouse.wheel(0, 260); await h.shot("more"); await h.page.click(".tile[data-act=choose] >> nth=-1"); await h.page.waitForSelector(".veil.up"); await h.shot("last"); await h.page.mouse.move(700, 440); await h.page.mouse.wheel(0, -900); await h.page.click(".tile.first"); await h.page.waitForSelector(".veil.up"); }],
    ["example", async (h) => { await h.act("wear"); await until(h, () => (globalThis as any).devState().worn?.startsWith("example:")); await h.page.mouse.move(480, 300); await h.shot("example", 1200); }],
    ["other player", async (h) => { await h.press("themes"); await h.page.waitForSelector(".tile"); await h.page.click('.tile[data-i="1"]'); await h.act("use"); await h.wears(null); await h.shot("peek", 900); await h.press("offer"); await until(h, () => (globalThis as any).devState().worn?.startsWith("example:")); }],
  ] },
  play: { steps: [
    ["songs", async (h) => { await h.wears(null); await h.press("songs"); await h.page.waitForSelector('[data-list="theirs"] .row'); await h.shot("songs"); await h.act("all"); await h.shot("all"); await h.act("back"); await h.plays("Paper Lighthouse"); await h.wears(null); await h.shot("no-theme", 3000); }],
    lemon,
    ["list", async (h) => { await h.page.mouse.move(480, 300); await h.act("list"); await h.shot("list", 400); await h.act("shut-pane"); }],
    ["classic", async (h) => { await h.page.mouse.move(470, 300); await h.act("classic"); await h.wears(null); await h.shot("classic", 700); await h.press("offer"); await h.wears("example:lemon"); }],
    ["again", async (h) => { await h.page.waitForTimeout(1500); await h.page.reload(); await h.plays("Lemon"); await h.wears("example:lemon"); await h.shot("again", 1200); }],
  ] },
  make: { steps: [
    fill,
    ["form", async (h) => { await h.press("offer"); await h.page.waitForSelector(".make"); await h.page.fill("[data-in=wish]", "a street after the rain"); await h.shot("form"); }],
    ["making", async (h) => { await h.act("start"); await until(h, () => /Reading /.test(document.querySelector("[data-tape]")?.textContent ?? "")); await h.shot("reading", 100); await until(h, () => /writing/.test(document.querySelector("[data-step]")?.textContent ?? "")); await h.shot("writing", 300); await h.page.click(".watch .go"); await h.shot("hidden", 500); await h.press("offer"); await until(h, () => { const w = globalThis as any, s = document.querySelector<HTMLElement>("[data-shot]")?.style.backgroundImage; w.coverShown ??= s; return s !== w.coverShown; }, 60000); await h.shot("looking", 100); }],
    ["made", async (h) => { await until(h, () => { const w = (globalThis as any).devState().worn; return w && !w.startsWith("example:"); }, 60000); await h.shot("made", 1500); }],
    ["change", async (h) => { await h.page.mouse.move(470, 300); await h.act("change"); await h.page.fill("[data-in=ask]", "a brighter chorus"); await h.shot("change", 400); await h.act("shut-pane"); }],
    ["room", async (h) => { await h.press("themes"); await h.page.waitForSelector(".veil.up"); await h.shot("room"); }],
  ] },
  follow: { steps: [
    ["hear", async (h) => { await h.wears(null); await h.page.evaluate(() => (globalThis as any).devHear({ app: "spotify", title: "Lemon", artist: "Kenshi Yonezu", album: "Lemon", duration: 256, position: 60, playing: true, at: Date.now() })); await h.plays("Lemon"); await h.wears("example:lemon"); await h.shot("lemon", 1000); }],
    ["next there", async (h) => { await h.page.evaluate(() => (globalThis as any).devHear({ app: "spotify", title: "Slow Elevator", artist: "Kite & Harbour", album: "", duration: 231, position: 3, playing: true, at: Date.now() })); await h.plays("Slow Elevator"); await h.wears(null); await h.shot("other", 1000); await h.press("songs"); await h.shot("songs"); }],
  ] },
  need: { agents: "none", steps: [fill, ["how", async (h) => { await until(h, () => (globalThis as any).devState().offer?.action === "How"); await h.shot("offer", 300); await h.press("offer"); await h.page.waitForSelector(".need"); await h.shot("agents", 300); }]] },
  web: { mac: false, steps: [["first", async (h) => { await h.wears(null); await h.shot("first", 900); await h.press("next"); await until(h, () => (globalThis as any).devState().worn?.startsWith("example:")); await h.shot("next", 900); }]] },
};
const names = argv.filter((a) => a in PARTS), browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-unsafe-webgpu", "--use-angle=metal", "--enable-features=WebGPU", "--autoplay-policy=no-user-gesture-required"] });
await Promise.all((names.length ? names : Object.keys(PARTS)).map(async (part) => {
  const { steps, agents, mac } = PARTS[part], data = join(out, "data-" + part);
  rmSync(data, { recursive: true, force: true });
  for (const f of readdirSync(out)) if (f.startsWith(part + "-") && f.endsWith(".jpg")) rmSync(join(out, f));
  const s = await serve({ fake: opt("fake", join(root, "tools/fixtures/trial.js")), data, mac, agents, offline: true, music: folder });
  const page = await (await browser.newContext({ viewport: { width: 960, height: 540 }, deviceScaleFactor: +opt("dpr", "1.5")! })).newPage(), no = (what: string) => { wrong.push(what); console.log(`✗ ${part}: ${what}`); };
  page.setDefaultTimeout(15000);
  page.on("pageerror", (e) => no(e.stack?.slice(0, 600) ?? e.message));
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") { if (m.type() === "error") no(m.text().slice(0, 400)); else console.log(`${part}: ${m.text().slice(0, 300)}`); } });
  let n = 0;
  const h: Hand = {
    page, act: (a) => page.click(`[data-act="${a}"]`, { timeout: 5000 }), press: (o) => page.evaluate((o) => (globalThis as any).devPress(o), o),
    async shot(name, wait = 700) { await page.waitForTimeout(wait); await page.screenshot({ path: join(out, `${part}-${++n}-${name}.jpg`), type: "jpeg", quality: 88 }); },
    plays: (t) => page.waitForFunction((t) => (globalThis as any).devState?.().title === t, t), wears: (id) => page.waitForFunction((id) => { const s = (globalThis as any).devState?.(); return s?.dressed && s.worn === id; }, id, { timeout: 20000 }),
  };
  await page.goto(`http://localhost:${s.port}/`);
  for (const [name, f] of steps) try { await f(h); } catch (e) { no(`${name}: ${(e as Error).message.split("\n")[0]}`); await h.shot("wrong", 0); break; }
  await page.close(); s.close();
}));
await browser.close();
console.log(wrong.length ? `✗ ${wrong.length} problem(s)` : "✓ no errors", "→", out);
process.exitCode = wrong.length ? 1 : 0;
