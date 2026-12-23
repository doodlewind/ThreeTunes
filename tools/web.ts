// The web page → dist/:   node tools/web.ts [--stills] [--serve 8850] [--shots <folder>]
// --stills draws the pictures again (the players on nothing, the desktop picture, docs/poster.jpg); it wants Chrome.
import { build } from "esbuild";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join } from "node:path";
import { chromium, type Page } from "playwright-core";
import { DEMO, standIn, type Entry } from "../stage/demo.ts";
import { loadTheme } from "../stage/load.ts";
import { partsOf } from "../stage/parts.ts";
import { sweep } from "../stage/tint.ts";
import { deckOf, listOf } from "../web/deck.ts";
import { T } from "../web/words.ts";
import { bytes, open, root } from "./browser.ts";

const has = (n: string) => process.argv.includes("--" + n), arg = (n: string) => { const i = process.argv.indexOf("--" + n); return i < 0 ? null : process.argv[i + 1]; };
const at = (...p: string[]) => join(root, ...p), read = (f: string) => readFileSync(at(f), "utf8"), dist = at("dist"), art = at("web/art");
// 群青 first: the player turns into an easel
const index: Entry[] = JSON.parse(read("assets/themes/index.json")).sort((a: Entry, b: Entry) => +(b.id === "gunjou") - +(a.id === "gunjou"));
const players: { id: string; box: Entry["box"] }[] = JSON.parse(read("assets/players/index.json"));

if (has("stills") || !existsSync(join(art, "desktop-1.webp"))) await pictures();
rmSync(dist, { recursive: true, force: true }); for (const d of ["themes", "players"]) mkdirSync(join(dist, d), { recursive: true });
const out = await build({ entryPoints: [at("web/main.ts")], bundle: true, minify: true, format: "esm", target: "es2022", outfile: join(dist, "main.js"), metafile: true, logLevel: "error" });
const look = (folder: string) => <E extends { id: string }>(e: E) => { const file = `${folder}/${e.id}`; cpSync(at("assets", file + ".js"), join(dist, file + ".js")); return { ...e, file, about: loadTheme(read(`assets/${file}.js`)).about }; };
writeFileSync(join(dist, "index.json"), JSON.stringify({ songs: index.map(look("themes")), players: players.map(look("players")) }));
for (const f of ["tune.m4a", "tune.table"]) cpSync(at("assets", f), join(dist, f));
cpSync(art, dist, { recursive: true }); cpSync(at("docs/poster.jpg"), join(dist, "poster.jpg")); cpSync(at("web/index.html"), join(dist, "index.html"));
if (existsSync(at("web/fonts"))) { cpSync(at("web/fonts"), join(dist, "fonts"), { recursive: true }); cpSync(at("web/fonts/fonts.css"), join(dist, "fonts.css")); }
console.log(`dist: main.js ${(Object.values(out.metafile.outputs)[0].bytes / 1024).toFixed(0)} KB`);

const MIME: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".webp": "image/webp", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".m4a": "audio/mp4", ".woff2": "font/woff2" };
const serve = (port: number) => createServer((q, r) => {
  const path = decodeURIComponent(new URL(q.url!, "http://x").pathname), f = join(dist, path === "/" ? "index.html" : path);
  if (!f.startsWith(dist) || !existsSync(f)) { r.statusCode = 404; return r.end(); }
  r.setHeader("content-type", MIME[extname(f)] ?? "application/octet-stream"); r.end(readFileSync(f));
}).listen(port);

if (arg("serve")) { serve(+arg("serve")!); console.log(`http://localhost:${arg("serve")}/`); }
if (arg("shots")) {
  const dir = arg("shots")!, server = serve(0), url = `http://localhost:${(server.address() as any).port}/`; mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-unsafe-webgpu", "--use-angle=metal", "--autoplay-policy=no-user-gesture-required"] }), wrong: string[] = [];
  const watch = (p: Page) => { p.on("pageerror", (e) => wrong.push(String(e))); p.on("console", (m) => { if (m.type() === "error" || /WGSL|TSL/.test(m.text())) wrong.push(m.text()); }); };
  const live = (p: Page) => p.waitForFunction("globalThis.orgel?.live && orgel.frames > 30", null, { timeout: 30000 });
  const page = async (hash = "", o: Parameters<typeof browser.newPage>[0] = {}) => { const p = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, ...o }); watch(p); await p.goto(url + hash); return p; };
  const shot = (p: Page, name: string) => p.screenshot({ path: join(dir, name + ".png") });
  // every place, in two pages
  const tour = async (odd: number) => {
    const p = await page(); await live(p);
    for (let i = odd; i < places; i += 2) { await p.evaluate(([i]) => (globalThis as any).orgel.goto(i, i % 4 < 2 ? 0.35 : 0.8, false), [i]); await p.waitForTimeout(700); await live(p); await p.waitForTimeout(2300); await shot(p, String(i)); }
  };
  // the page follows the hand, the song goes on by itself, with and without sound
  const time = async () => {
    const p = await page(), t = () => p.evaluate("orgel.t") as Promise<number>; await live(p);
    await p.evaluate("orgel.goto(1, 0.2, false)"); await p.waitForTimeout(3500); const a = await t(); await p.waitForTimeout(1000); const b = await t(); if (Math.abs(b - a - 1) > 0.15) wrong.push(`1 s took ${(b - a).toFixed(2)} s`);
    await p.mouse.move(700, 300); await p.mouse.wheel(0, 500); await p.waitForTimeout(2600); const c = await t(); if (c < b + 20) wrong.push(`scrolled 500 px: ${b} → ${c}`);
    await p.click("#sound"); await p.waitForTimeout(900); const d = await t(); await p.waitForTimeout(1000); const e = await t(); if (Math.abs(e - d - 1) > 0.15) wrong.push(`with sound, 1 s took ${(e - d).toFixed(2)} s`);
  };
  // the players: another one by its tile, Next on it leads to the first theme, Make one on the last place to how it is made
  const hands = async () => {
    const p = await page(); await live(p);
    const to = async (id: string) => { try { await p.waitForFunction((id) => { const o = (globalThis as any).orgel; return o.shown === id && o.live; }, id, { timeout: 9000 }); await p.waitForTimeout(900); } catch { wrong.push(`did not get to ${id}`); } };
    const press = async (name: string) => { const at = await p.evaluate((n) => (globalThis as any).orgel.control(n), name) as [number, number] | null; if (at) await p.mouse.click(at[0], at[1]); else wrong.push(`no ${name} on it`); };
    for (const [k, l] of players.entries()) { await p.click(`#tiles li:nth-child(${k + 1}) button`); await to("player"); await p.waitForFunction((id) => (globalThis as any).orgel.face === id, l.id); await p.waitForTimeout(1500); await shot(p, "player-" + l.id); }
    await press("next"); await to(index[0].id);
    await p.evaluate("orgel.goto(orgel.count - 1, 0.1, false)"); await to("yours"); await press("offer"); await p.waitForTimeout(1500);
    if (!(await p.evaluate("Math.abs(document.getElementById('making').getBoundingClientRect().top) < 200"))) wrong.push("Make one led nowhere");
  };
  const rest = async () => {
    const small = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
    const a = await page("#rule", small), b = await page("", small); await live(a); await live(b); await a.waitForTimeout(2500); await shot(a, "phone"); await shot(b, "phone-first");
    const c = await page("?still=1&at=yumetourou"); await c.waitForTimeout(1200); await shot(c, "still");
    await c.evaluate("for (const i of document.images) i.loading = 'eager'; document.getElementById('show').style.display = 'none'"); await c.waitForTimeout(800); await c.screenshot({ path: join(dir, "main.png"), fullPage: true });
  };
  const places = index.length + 2;
  await Promise.all([tour(0), tour(1), time(), hands(), rest()]);
  console.log(wrong.length ? "✗ " + [...new Set(wrong)].slice(0, 8).join("\n✗ ") : "✓ no errors"); process.exitCode = wrong.length ? 1 : 0;
  await browser.close(); server.close();
}

/** web/art: everything on nothing, and the change on a desktop; docs/poster.jpg. */
async function pictures() {
  rmSync(join(art, "stills"), { recursive: true, force: true }); mkdirSync(join(art, "stills"), { recursive: true });
  const chrome = await open({ dpr: 2 }), page = await chrome.page(), table = [...readFileSync(at("assets/tune.table"))], url: Record<string, string> = {};
  const deck = deckOf(listOf(index, T.yours), 0, { text: T.nextOffer, action: T.nextGo, progress: null }), tune = { ...DEMO, parts: partsOf(DEMO.lines, DEMO.duration) };
  for (const [id, folder, song, t, d] of [...index.map((e) => [e.id, "themes", standIn(e), e.best, null] as const), ...players.map((p) => [p.id, "players", tune, 41, deck] as const)]) {
    url[id] = await page.evaluate((a: any) => (globalThis as any).still(...a), [read(`assets/${folder}/${id}.js`), song, table, t, 1440, 810, d] as any);
    writeFileSync(join(art, "stills", id + ".webp"), bytes(url[id])); console.log(`${id}: ${(bytes(url[id]).length / 1024).toFixed(0)} KB`);
    const small = "data:image/png;base64," + readFileSync(at(`assets/${folder}/${id}.png`)).toString("base64");
    writeFileSync(join(art, "stills", id + "-small.webp"), bytes(await page.evaluate(async (u) => { const i = new Image(); i.src = u; await i.decode(); const k = Math.min(1, 200 / i.width, 130 / i.height), c = document.createElement("canvas"); c.width = i.width * k; c.height = i.height * k; const g = c.getContext("2d")!; g.imageSmoothingQuality = "high"; g.drawImage(i, 0, 0, c.width, c.height); return c.toDataURL("image/webp", 0.9); }, small)));
  }
  const p = await chrome.page();
  const thing = (id: string, x: number, y: number, w: number) => `<img src="${url[id]}" style="position:absolute;left:${x}px;top:${y}px;width:${w}px">`;
  await p.setViewportSize({ width: 1200, height: 800 });
  for (const [n, id] of [[1, "lagoon"], [2, "yoru"]] as const) {
    await p.setContent(desktop(thing(id, 90, 236, 840))); await p.waitForTimeout(400);
    const png = (await p.screenshot({ type: "png" })).toString("base64");
    writeFileSync(join(art, `desktop-${n}.webp`), bytes(await p.evaluate(async (s) => { const i = new Image(); i.src = "data:image/png;base64," + s; await i.decode(); const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; c.getContext("2d")!.drawImage(i, 0, 0); return c.toDataURL("image/webp", 0.88); }, png)));
  }
  // for the ThreeRT library, the README and links
  await p.setViewportSize({ width: 1280, height: 720 });
  await p.setContent(`<style>*{margin:0}body{width:1280px;height:720px;background:${sweep(["#7d8f9a"])};position:relative;overflow:hidden;font-family:system-ui,sans-serif;color:#1d1d1f}b{position:absolute;left:64px;top:56px;font-size:64px;font-weight:600;line-height:1;letter-spacing:-.02em}u{position:absolute;left:67px;top:134px;font-size:24px;line-height:1.4;color:#1d1d1fb0;text-decoration:none}</style>${thing("mercury", 474, 6, 800)}${thing("yumetourou", 30, 250, 800)}<b>Orgel</b><u>A music player that<br>changes with the song</u>`);
  await p.waitForTimeout(300); writeFileSync(at("docs/poster.jpg"), await p.screenshot({ type: "jpeg", quality: 90 }));
  await chrome.close();
}
/** Nobody's desktop: hills at dusk, a text and a table somebody is working on. */
function desktop(things: string) {
  const line = (w: number, c = "#8c8a84") => `<i style="display:block;height:7px;width:${w}%;background:${c};margin:0 0 13px;border-radius:2px"></i>`;
  const win = (x: number, y: number, w: number, h: number, body: string, dark = false) => `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-radius:11px;background:${dark ? "#23272a" : "#fbfaf7"};box-shadow:0 0 0 .5px #0006,0 18px 40px #0007;overflow:hidden"><div style="height:34px;background:${dark ? "#2e3337" : "#ebe9e4"};display:flex;gap:8px;align-items:center;padding-left:14px">${["#ff5f57", "#febc2e", "#28c840"].map((c) => `<s style="width:12px;height:12px;border-radius:6px;background:${c}"></s>`).join("")}</div><div style="padding:26px 30px">${body}</div></div>`;
  const hill = (y: number, c: string, k: number) => { let d = "M0 800"; for (let x = 0; x <= 1200; x += 20) d += `L${x} ${y + Math.sin(x * 0.0037 + k) * 60 + Math.sin(x * 0.011 + k * 3) * 16}`; return `<path d="${d}L1200 800Z" fill="${c}"/>`; };
  return `<style>*{margin:0;box-sizing:border-box}body{width:1200px;height:800px;position:relative;overflow:hidden;background:#d8b48c}</style>
<svg width=1200 height=800 style="position:absolute"><defs><linearGradient id=s x2=0 y2=1><stop offset=0 stop-color="#6f8f8c"/><stop offset=.55 stop-color="#e3b98a"/></linearGradient></defs><rect width=1200 height=800 fill="url(#s)"/><circle cx=930 cy=330 r=52 fill="#f6dcae"/>${hill(430, "#8d9a7c", 0)}${hill(520, "#5f7a66", 2)}${hill(620, "#3b5a4c", 4)}${hill(720, "#24403a", 1)}</svg>
<div style="position:absolute;left:0;right:0;top:0;height:28px;background:#fff5;backdrop-filter:blur(8px)"></div>
${win(560, 74, 560, 560, `<i style="display:block;height:20px;width:46%;background:#4a4843;margin:4px 0 30px;border-radius:3px"></i>${[94, 88, 97, 91, 60, 0, 92, 96, 85, 90, 97, 44, 0, 95, 87, 93].map((w) => (w ? line(w, "#cfccc4") : line(0) + "<br>")).join("")}`)}
<div style="position:absolute;left:360px;bottom:10px;width:480px;height:64px;border-radius:19px;background:#fff6;display:flex;gap:13px;align-items:center;justify-content:center">${["#c96a45", "#5e8f7e", "#d3b252", "#a6483d", "#4f7484", "#e8e2d2", "#39423f"].map((c) => `<s style="width:45px;height:45px;border-radius:11px;background:${c};box-shadow:0 1px 3px #0005"></s>`).join("")}</div>${things}`;
}
