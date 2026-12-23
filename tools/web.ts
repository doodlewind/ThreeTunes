// The web page → dist/:   node tools/web.ts [--stills] [--serve 8850] [--shots <folder>]
// --stills draws the pictures again (the players on nothing, the desktop picture, docs/poster.jpg); it wants Chrome.
import { build } from "esbuild";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join } from "node:path";
import { chromium, type Page } from "playwright-core";
import { BPM, DEMO, standIn, type Entry } from "../stage/demo.ts";
import { loadTheme } from "../stage/load.ts";
import { partsOf } from "../stage/parts.ts";
import { sweep } from "../stage/tint.ts";
import { bytes, open, root } from "./browser.ts";

const has = (n: string) => process.argv.includes("--" + n), arg = (n: string) => { const i = process.argv.indexOf("--" + n); return i < 0 ? null : process.argv[i + 1]; };
const at = (...p: string[]) => join(root, ...p), read = (f: string) => readFileSync(at(f), "utf8"), dist = at("dist"), art = at("web/art");
const index: Entry[] = JSON.parse(read("assets/themes/index.json"));

if (has("stills") || !existsSync(join(art, "stills/yours.json"))) await pictures();
// Orgel's own theme takes the last place, for the reader's song
const yours = { id: "workbench", title: "", artist: "", titles: [], artists: [], duration: DEMO.duration, bpm: BPM, lines: [], parts: [], best: 0, ...JSON.parse(readFileSync(join(art, "stills/yours.json"), "utf8")) } as Entry;
rmSync(dist, { recursive: true, force: true }); mkdirSync(join(dist, "themes"), { recursive: true });
const out = await build({ entryPoints: [at("web/main.ts")], bundle: true, minify: true, format: "esm", target: "es2022", outfile: join(dist, "main.js"), metafile: true, logLevel: "error" });
for (const id of [...index.map((e) => e.id), "workbench"]) cpSync(at("assets/themes", id + ".js"), join(dist, "themes", id + ".js"));
writeFileSync(join(dist, "themes/index.json"), JSON.stringify([...index, yours].map((e) => ({ ...e, about: loadTheme(read(`assets/themes/${e.id}.js`)).about }))));
for (const f of ["tune.m4a", "tune.table"]) cpSync(at("assets", f), join(dist, f));
cpSync(art, dist, { recursive: true }); rmSync(join(dist, "stills/yours.json")); cpSync(at("docs/poster.jpg"), join(dist, "poster.jpg")); cpSync(at("web/index.html"), join(dist, "index.html"));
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
  const wide = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: "zh-CN" }); watch(wide); await wide.goto(url); await live(wide); await wide.waitForTimeout(2600);
  await wide.screenshot({ path: join(dir, "0.png") });
  const count = await wide.evaluate("orgel.count") as number;
  for (let i = 1; i < count; i++) {
    await wide.evaluate(([i]) => { const o = (globalThis as any).orgel; o.goto(i, i % 2 ? 0.35 : 0.8, false); }, [i]); await wide.waitForTimeout(700); await live(wide); await wide.waitForTimeout(2300);
    await wide.screenshot({ path: join(dir, `${i}.png`) });
  }
  // the page follows the hand, the song goes on by itself, the play button stops it, with and without sound
  const t = () => wide.evaluate("orgel.t") as Promise<number>;
  await wide.evaluate("orgel.goto(1, 0.2, false)"); await wide.waitForTimeout(3500); const a = await t(); await wide.waitForTimeout(1000); const b = await t(); if (Math.abs(b - a - 1) > 0.15) wrong.push(`1 s took ${(b - a).toFixed(2)} s`);
  await wide.mouse.move(700, 300); await wide.mouse.wheel(0, 500); await wide.waitForTimeout(2600); const c = await t(); if (c < b + 20) wrong.push(`scrolled 500 px: ${b} → ${c}`);
  await wide.click("#sound"); await wide.waitForTimeout(900); const d = await t(); await wide.waitForTimeout(1000); const e = await t(); if (Math.abs(e - d - 1) > 0.15) wrong.push(`with sound, 1 s took ${(e - d).toFixed(2)} s`);
  await wide.click("#tiles li:nth-child(3) button"); await wide.waitForFunction("orgel.shown !== undefined && orgel.live", null, { timeout: 9000 }); await wide.waitForTimeout(2500);
  await wide.click("#tongue"); await wide.waitForTimeout(500); await wide.screenshot({ path: join(dir, "en.png") });
  await wide.evaluate("scrollTo({ top: document.getElementById('show').offsetHeight, behavior: 'instant' })"); await wide.waitForTimeout(700); await wide.screenshot({ path: join(dir, "info.png"), clip: { x: 0, y: 0, width: 1440, height: 900 } });
  const tall = await browser.newPage({ viewport: { width: 1440, height: 2600 }, locale: "zh-CN" }); watch(tall); await tall.goto(url + "?still=1"); await tall.waitForTimeout(500); await tall.evaluate("scrollTo({ top: 1e6, behavior: 'instant' })"); await tall.waitForTimeout(900); await tall.screenshot({ path: join(dir, "main.png") });
  const small = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "zh-CN" }); watch(small); await small.goto(url + "#rule"); await live(small); await small.waitForTimeout(3000); await small.screenshot({ path: join(dir, "phone.png") });
  const plain = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: "en-US" }); watch(plain); await plain.goto(url + "?still=1&at=yumetourou"); await plain.waitForTimeout(1500); await plain.screenshot({ path: join(dir, "still.png") });
  console.log(wrong.length ? "✗ " + [...new Set(wrong)].slice(0, 8).join("\n✗ ") : "✓ no errors"); process.exitCode = wrong.length ? 1 : 0;
  await browser.close(); server.close();
}

/** web/art: the players on nothing, and some of them on a desktop. */
async function pictures() {
  mkdirSync(join(art, "stills"), { recursive: true });
  const chrome = await open({ dpr: 2 }), page = await chrome.page(), table = [...readFileSync(at("assets/tune.table"))], url: Record<string, string> = {};
  const mine = { ...DEMO, title: "你的歌", artist: "", parts: partsOf(DEMO.lines, DEMO.duration) };
  for (const [id, file, song, t] of [...index.map((e) => [e.id, e.id, standIn(e), e.best] as const), ["yours", "workbench", mine, 41] as const]) {
    const source = read(`assets/themes/${file}.js`);
    url[id] = await page.evaluate((a: any) => (globalThis as any).still(...a), [source, song, table, t, 1440, 810] as any);
    writeFileSync(join(art, "stills", id + ".webp"), bytes(url[id])); console.log(`${id}: ${(bytes(url[id]).length / 1024).toFixed(0)} KB`);
    const cut = (await chrome.run(page, source, song, table, null, [t], true)).cut!;
    writeFileSync(join(art, "stills", id + "-small.webp"), bytes(await page.evaluate(async (u) => { const i = new Image(); i.src = u; await i.decode(); const k = Math.min(1, 200 / i.width, 130 / i.height), c = document.createElement("canvas"); c.width = i.width * k; c.height = i.height * k; const g = c.getContext("2d")!; g.imageSmoothingQuality = "high"; g.drawImage(i, 0, 0, c.width, c.height); return c.toDataURL("image/webp", 0.9); }, cut.url)));
    if (id === "yours") writeFileSync(join(art, "stills/yours.json"), JSON.stringify({ box: cut.box, best: t }) + "\n");
  }
  const p = await chrome.page();
  const thing = (id: string, x: number, y: number, w: number) => `<img src="${url[id]}" style="position:absolute;left:${x}px;top:${y}px;width:${w}px">`;
  await p.setViewportSize({ width: 1600, height: 1000 });
  await p.setContent(desktop([thing("todokanai", -10, 66, 640), thing("yoru", 860, 520, 700), thing("lemon", 1010, 70, 560), thing("yumetourou", 250, 560, 560)].join("")));
  await p.waitForTimeout(400);
  const png = (await p.screenshot({ type: "png" })).toString("base64");
  writeFileSync(join(art, "desktop.webp"), bytes(await p.evaluate(async (s) => { const i = new Image(); i.src = "data:image/png;base64," + s; await i.decode(); const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; c.getContext("2d")!.drawImage(i, 0, 0); return c.toDataURL("image/webp", 0.86); }, png)));
  // for the ThreeRT library, the README and links
  await p.setViewportSize({ width: 1280, height: 720 });
  const gunjou = index.find((e) => e.id === "gunjou")!;
  await p.setContent(`<style>*{margin:0}body{width:1280px;height:720px;background:${sweep(loadTheme(read("assets/themes/gunjou.js")).about.palette)};position:relative;overflow:hidden;font-family:-apple-system,"PingFang SC",sans-serif;color:#1d1d1f}b{position:absolute;left:72px;top:262px;font-size:76px;font-weight:600;line-height:1;letter-spacing:-.02em}u{position:absolute;left:76px;top:356px;font-size:25px;line-height:1.5;color:#1d1d1fb0;text-decoration:none}</style>${thing(gunjou.id, 286, 80, 990)}<b>Orgel</b><u>A player made<br>for one song only</u>`);
  await p.waitForTimeout(300); writeFileSync(at("docs/poster.jpg"), await p.screenshot({ type: "jpeg", quality: 90 }));
  await chrome.close();
}
/** Nobody's desktop: hills at dusk, a text and a table somebody is working on. */
function desktop(things: string) {
  const line = (w: number, c = "#8c8a84") => `<i style="display:block;height:7px;width:${w}%;background:${c};margin:0 0 13px;border-radius:2px"></i>`;
  const win = (x: number, y: number, w: number, h: number, body: string, dark = false) => `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-radius:11px;background:${dark ? "#23272a" : "#fbfaf7"};box-shadow:0 0 0 .5px #0006,0 18px 40px #0007;overflow:hidden"><div style="height:34px;background:${dark ? "#2e3337" : "#ebe9e4"};display:flex;gap:8px;align-items:center;padding-left:14px">${["#ff5f57", "#febc2e", "#28c840"].map((c) => `<s style="width:12px;height:12px;border-radius:6px;background:${c}"></s>`).join("")}</div><div style="padding:26px 30px">${body}</div></div>`;
  const hill = (y: number, c: string, k: number) => { let d = "M0 1000"; for (let x = 0; x <= 1600; x += 20) d += `L${x} ${y + Math.sin(x * 0.0037 + k) * 60 + Math.sin(x * 0.011 + k * 3) * 16}`; return `<path d="${d}L1600 1000Z" fill="${c}"/>`; };
  return `<style>*{margin:0;box-sizing:border-box}body{width:1600px;height:1000px;position:relative;overflow:hidden;background:#d8b48c}</style>
<svg width=1600 height=1000 style="position:absolute"><defs><linearGradient id=s x2=0 y2=1><stop offset=0 stop-color="#6f8f8c"/><stop offset=.55 stop-color="#e3b98a"/></linearGradient></defs><rect width=1600 height=1000 fill="url(#s)"/><circle cx=1130 cy=430 r=64 fill="#f6dcae"/>${hill(560, "#8d9a7c", 0)}${hill(660, "#5f7a66", 2)}${hill(780, "#3b5a4c", 4)}${hill(890, "#24403a", 1)}</svg>
<div style="position:absolute;left:0;right:0;top:0;height:28px;background:#fff5;backdrop-filter:blur(8px)"></div>
${win(590, 110, 520, 560, `<i style="display:block;height:20px;width:46%;background:#4a4843;margin:4px 0 30px;border-radius:3px"></i>${[94, 88, 97, 91, 60, 0, 92, 96, 85, 90, 97, 44, 0, 95, 87, 93].map((w) => (w ? line(w, "#cfccc4") : line(0) + "<br>")).join("")}`)}
<div style="position:absolute;left:560px;bottom:12px;width:480px;height:64px;border-radius:19px;background:#fff6;display:flex;gap:13px;align-items:center;justify-content:center">${["#c96a45", "#5e8f7e", "#d3b252", "#a6483d", "#4f7484", "#e8e2d2", "#39423f"].map((c) => `<s style="width:45px;height:45px;border-radius:11px;background:${c};box-shadow:0 1px 3px #0005"></s>`).join("")}</div>${things}`;
}
