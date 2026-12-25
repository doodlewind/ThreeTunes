// Pictures of themes, in the installed Chrome:
//   node tools/shots.ts lemon rule [--times 3,20,40] [--song private/lemon.json] [--out /tmp/shots] [--each] [--dpr 2]
// A name in themes/, a folder, or a .js file. Without --song, the demo song with its real analysis. With --own, each theme with private/<name>.json at its moments.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, basename } from "node:path";
import { DEMO } from "../stage/demo.ts";
import { moments } from "../make/maker.ts";
import { partsOf } from "../stage/parts.ts";
import { bytes, open, root } from "./browser.ts";
import { folderOf } from "./themes.ts";

const argv = process.argv.slice(2), FLAGS = ["--each", "--own", "--table"];
const opt = (n: string, d?: string) => { const i = argv.indexOf("--" + n); return i < 0 ? d : argv[i + 1]; };
const names = argv.filter((a, i) => !a.startsWith("--") && !(argv[i - 1]?.startsWith("--") && !FLAGS.includes(argv[i - 1])));
const out = opt("out", "/tmp/threetunes-shots")!, own = argv.includes("--own");
const image = (f?: string) => (f && existsSync(f) ? `data:image/jpeg;base64,${readFileSync(f).toString("base64")}` : null);
mkdirSync(out, { recursive: true });
const chrome = await open({ dpr: +opt("dpr", "1.5")! }), queue = [...names];
let failed = 0;
await Promise.all(Array.from({ length: Math.min(3, queue.length) }, async () => {
  const page = await chrome.page();
  for (let n = queue.shift(); n; n = queue.shift()) {
    const file = n.endsWith(".js") ? n : join(folderOf(n), "theme.js"), id = n.endsWith(".js") ? basename(n, ".js") : basename(folderOf(n));
    const path = own ? join(root, "private", id + ".json") : opt("song"), song = path ? JSON.parse(readFileSync(path, "utf8")) : DEMO;
    const table = song === DEMO || argv.includes("--table") ? [...readFileSync(join(root, "assets/tune.table"))] : null;
    const times = opt("times")?.split(",").map(Number) ?? (song === DEMO ? [2.5, 14, 29, 41] : moments({ song, sections: partsOf(song.lines, song.duration) }).map((m) => m.t));
    const r = await chrome.run(page, readFileSync(file, "utf8"), song, table, image(opt("cover") ?? path?.replace(/\.json$/, ".jpg")), times, false, argv.includes("--each") ? +opt("dpr", "1")! : 1);
    if (r.errors.length) { failed++; console.log(`✗ ${id}\n  ${r.errors.join("\n  ")}`); }
    if (r.shots.length) {
      writeFileSync(join(out, id + ".jpg"), bytes(await chrome.sheet(page, r.shots)));
      if (argv.includes("--each")) r.shots.forEach((s, i) => writeFileSync(join(out, `${id}-${i}.jpg`), bytes(s)));
    }
    console.log(`${r.errors.length ? "✗" : "✓"} ${id}: ${r.shots.length} pictures at ${times.map((t) => t.toFixed(0)).join(" ")} s, CPU ${r.ms.toFixed(1)} ms, GPU ${r.gpu.toFixed(1)} ms a frame${r.notes.map((x) => "\n  note: " + x).join("")} → ${join(out, id + ".jpg")}`);
  }
}));
await chrome.close();
process.exitCode = failed ? 1 : 0;
