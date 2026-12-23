// Makes a theme on the command line, with the pipeline the app uses:
//   node tools/make.ts <name> [--wish "…"] [--effort high] [--looks 2] [--language 中文] [--no-cover] [--change "…" [--from theme.js]] [--as name]
// Song data from private/<name>.json (tools/fetch-song.ts); the theme goes to private/made/<name>/ with every version.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Maker, moments, type Bench, type Facts } from "../make/maker.ts";
import { partsOf } from "../stage/parts.ts";
import type { Song } from "../stage/song.ts";
import { bytes, open, root } from "./browser.ts";
import { claude } from "./claude.ts";

const argv = process.argv.slice(2), name = argv[0], opt = (n: string, d?: string) => { const i = argv.indexOf("--" + n); return i < 0 ? d : argv[i + 1]; };
const song: Song = JSON.parse(readFileSync(join(root, "private", name + ".json"), "utf8")), jpg = join(root, "private", name + ".jpg");
const dir = join(root, "private/made", opt("as", name)!); mkdirSync(dir, { recursive: true });
const cover = existsSync(jpg) ? { mime: "image/jpeg", data: readFileSync(jpg).toString("base64") } : null;
const facts: Facts = { song, sections: partsOf(song.lines, song.duration), bpm: song.bpm ?? 0, hasSound: false, cover: argv.includes("--no-cover") ? null : cover, wish: opt("wish"), language: opt("language", "Chinese (Simplified)")! };
const chrome = await open(), page = await chrome.page(), begun = Date.now(), log = (s: string) => console.log(`${((Date.now() - begun) / 1000).toFixed(0).padStart(4)} s  ${s}`);
let version = 0;
const bench: Bench = {
  async try(source, times) {
    const r = await chrome.run(page, source, song, null, cover && `data:image/jpeg;base64,${cover.data}`, times);
    version++;
    writeFileSync(join(dir, `v${version}.js`), source);
    if (r.shots.length) writeFileSync(join(dir, `v${version}.jpg`), bytes(await chrome.sheet(page, r.shots)));
    log(`version ${version}: ${r.errors.length ? "✗ " + r.errors[0].slice(0, 200) : `✓ CPU ${r.ms.toFixed(1)} GPU ${r.gpu.toFixed(1)} ms`} ${r.notes.join("; ").slice(0, 200)}`);
    const slow = r.gpu > 8 ? [`one frame takes ${r.gpu.toFixed(0)} ms of GPU time on a fast laptop at 1440 × 810; it should be under 5`] : [];
    return { errors: r.errors, notes: [...r.notes, ...slow], shots: r.shots.map((s, i) => ({ t: times[i], data: s.slice(s.indexOf(",") + 1) })) };
  },
};
const session = claude(readFileSync(join(root, "assets/guide.md"), "utf8"), { effort: opt("effort", "medium"), model: opt("model") });
let step = "", told = false;
try {
  const change = opt("change");
  const maker = new Maker(session, bench, facts, {
    looks: +opt("looks", "2")!,
    onProgress(p) { if (p.step !== step) { step = p.step; log(`${p.step} (look ${p.round}/${p.rounds})`); } if (p.concept && !told) { told = true; log(`「${p.concept.name}」 ${p.concept.idea} ${p.concept.palette.join(" ")}`); } },
  });
  const from = [opt("from"), join(root, "assets/themes", name + ".js"), join(dir, "theme.js")].find((f) => f && existsSync(f));
  const source = change ? await maker.change(readFileSync(from!, "utf8"), change) : await maker.make();
  writeFileSync(join(dir, "theme.js"), source);
  log(`done: ${source.split("\n").length} lines, ${session.used.turns} turns, ${session.used.output} output tokens → ${dir} (${moments(facts).map((m) => m.t.toFixed(0)).join(" ")} s)`);
} catch (e) { log("failed: " + (e as Error).message.slice(0, 600)); process.exitCode = 1; }
session.close(); await chrome.close();
