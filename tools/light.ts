// kit.light in the installed Chrome:
//   node tools/light.ts look <theme.js> [--times 1,3,10] [--out /tmp/th4/light] [--size 1024] [--paths 400] [--dpr 1.5]
//                                                    a theme as it opens, and with other lamps
//   node tools/light.ts lamps <theme.js>             how bright each lamp makes the place, at strength 1
//   node tools/light.ts speed <theme.js>             rays a second
//   node tools/light.ts check                        against known answers and slow paths
//   node tools/light.ts film                         how kit.post's film bends colours
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { bytes, open } from "./browser.ts";

const argv = process.argv.slice(2), opt = (n: string, d: string) => { const i = argv.indexOf("--" + n); return i < 0 ? d : argv[i + 1]; };
const [what, file] = argv, out = opt("out", "/tmp/th4/light");
mkdirSync(out, { recursive: true });
const chrome = await open({ dpr: +opt("dpr", "1.5"), entry: "tools/light-page.ts" }), page = await chrome.page();
let wrong: string[] = [];
if (what === "look") {
  const looks = [
    { look: { dusk: 0.5, moon: 0, arcade: 1, pool: 1, candle: 1 }, at: 3 }, { look: { dusk: 1, moon: 0, arcade: 0, pool: 0, candle: 0 }, at: 0 }, { look: { dusk: 0.12, moon: 1, arcade: 0, pool: 0, candle: 0 }, at: 0 },
    { look: { dusk: 0.03, moon: 0, arcade: 1, pool: 0, candle: 0 }, at: 0 }, { look: { dusk: 0.03, moon: 0, arcade: 0, pool: 1, candle: 0 }, at: 0 }, { look: { dusk: 0.03, moon: 0, arcade: 0, pool: 0, candle: 1 }, at: 1 }, { look: { dusk: 0.03, moon: 0, arcade: 0, pool: 0, candle: 1 }, at: 5.5 },
  ];
  // --looks '[{ "look": { … }, "at": 0, "eye": [[x, y, z], [x, y, z], fov], "post": { "film": 1 } }]'
  if (argv.includes("--looks")) looks.splice(0, 9, ...JSON.parse(opt("looks", "")));
  const times = opt("times", "1,3,10").split(",").map(Number), options = { ...(argv.includes("--size") ? { size: +opt("size", "1024") } : {}), ...(argv.includes("--paths") ? { paths: +opt("paths", "400") } : {}) };
  const r: { shots: string[]; log: string[]; errors: string[] } = await page.evaluate((a: any) => (globalThis as any).film(...a), [readFileSync(file, "utf8"), times, looks, options, +opt("w", "1440"), +opt("h", "810")] as any);
  r.shots.forEach((s, i) => writeFileSync(join(out, `${basename(file, ".js")}-${i < times.length ? `at${times[i]}s` : `look${i - times.length}`}.jpg`), bytes(s)));
  console.log(r.log.join("\n")); wrong = r.errors;
} else if (what === "speed" || what === "lamps") {
  const r = await page.evaluate((a: any) => (globalThis as any)[a.pop()](...a), [readFileSync(file, "utf8"), {}, what] as any); console.log(r.log.join("\n")); wrong = r.errors;
} else if (what === "check" || what === "film") {
  const r = await page.evaluate((w: string) => (globalThis as any)[w === "film" ? "curve" : "checks"](), what); console.log(r.log.join("\n")); wrong = [...r.errors, ...r.log.filter((l: string) => l.startsWith("✗"))];
} else console.log("node tools/light.ts look|lamps|speed <theme.js>, or check, or film");
if (wrong.length) { console.log("✗ " + wrong.join("\n✗ ")); process.exitCode = 1; }
await chrome.close();
