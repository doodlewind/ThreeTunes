// A film of Orgel, with its own tune and words: a player, then the song changes and the theme with it, and so on.
//   node tools/reel.ts <out.mp4> [id:from:seconds …]      ids of assets/themes and assets/players; needs ffmpeg
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BAR, DEMO, standIn, type Entry } from "../stage/demo.ts";
import { partsOf } from "../stage/parts.ts";
import { deckOf, listOf } from "../web/deck.ts";
import { T } from "../web/words.ts";
import { bytes, open, root } from "./browser.ts";

const [file, ...list] = process.argv.slice(2), FPS = 30, W = 1280, H = 720;
if (!file) { console.log("node tools/reel.ts <out.mp4> [id:from:seconds …]"); process.exit(1); }
const index: Entry[] = JSON.parse(readFileSync(join(root, "assets/themes/index.json"), "utf8")), table = [...readFileSync(join(root, "assets/tune.table"))];
// a player between two themes, as it is when songs with and without one follow each other
const best = (id: string) => `${id}:${index.find((e) => e.id === id)!.best - 2}:${2 * BAR}`;
const clips = (list.length ? list : [`quiet:16:${1.5 * BAR}`, best("gunjou"), best("yumetourou"), `lagoon:26:${1.5 * BAR}`, best("lemon"), best("yoru"), `mercury:37:${1.5 * BAR}`, best("rule"), best("todokanai")]).map((s) => { const [id, from, long] = s.split(":"); return { id, from: +from, frames: Math.round(+long * FPS) }; });
let begin = 0; const starts = clips.map((c) => { const b = begin; begin += c.frames; return b; });
// three at a time, each in its own page; written in order
const chrome = await open({ dpr: 1.34 }), done: Buffer[][] = clips.map(() => []), wrong: string[] = [], queue = clips.map((_, i) => i);
await Promise.all(Array.from({ length: Math.min(3, clips.length) }, async () => {
  const page = await chrome.page();
  for (let i = queue.shift(); i !== undefined; i = queue.shift()) {
    const c = clips[i], e = index.find((x) => x.id === c.id), song = e ? standIn(e) : { ...DEMO, parts: partsOf(DEMO.lines, DEMO.duration) };
    const deck = e ? null : deckOf(listOf(index, T.yours), 0, i === clips.length - 1 ? { text: T.offer, action: T.offerGo, progress: null } : { text: T.nextOffer, action: T.nextGo, progress: null });
    // the film's bars and the song's fall together
    const at = Math.round((c.from - starts[i] / FPS) / BAR) * BAR + starts[i] / FPS;
    for (let k = 0; k < c.frames; k += 15) {
      const r = await page.evaluate((a: any) => (globalThis as any).clip(...a), [k ? null : { source: readFileSync(join(root, e ? "assets/themes" : "assets/players", c.id + ".js"), "utf8"), song, table, from: at, deck }, Math.min(15, c.frames - k), FPS, i % 2 === 1, W, H] as any);
      done[i].push(...r.frames.map(bytes)); wrong.push(...r.errors);
    }
    console.log(`${c.id}: ${c.frames} frames from ${at.toFixed(1)} s`);
  }
}));
await chrome.close();
const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(FPS), "-i", "-", "-i", join(root, "assets/tune.m4a"), "-t", String(begin / FPS), "-c:v", "libx264", "-crf", "18", "-preset", "medium", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-af", `afade=t=out:st=${begin / FPS - 1.5}:d=1.5`, "-movflags", "+faststart", file], { stdio: ["pipe", "inherit", "inherit"] });
for (const b of done.flat()) if (!ff.stdin.write(b)) await new Promise((r) => ff.stdin.once("drain", r));
ff.stdin.end(); await new Promise((r) => ff.on("close", r));
console.log(wrong.length ? "✗ " + [...new Set(wrong)].join("\n✗ ") : `✓ ${(begin / FPS).toFixed(1)} s → ${file}`);
process.exitCode = wrong.length ? 1 : 0;
