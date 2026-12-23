// Pictures of players (assets/players) in the states they have to look right in:
//   node tools/players.ts quiet [lagoon …] [--states 0,3] [--out /tmp/players] [--each] [--dpr 2]
//   node tools/players.ts --index      the pictures and the list the app shows them with
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { DEMO } from "../stage/demo.ts";
import { bytes, open, root } from "./browser.ts";

const argv = process.argv.slice(2), FLAGS = ["--each", "--index"];
const opt = (n: string, d?: string) => { const i = argv.indexOf("--" + n); return i < 0 ? d : argv[i + 1]; };
const ORDER = ["quiet", "lagoon", "mercury"], folder = join(root, "assets/players"), index = argv.includes("--index");
let names = argv.filter((a, i) => !a.startsWith("--") && !(argv[i - 1]?.startsWith("--") && !FLAGS.includes(argv[i - 1])));
if (index && !names.length) names = readdirSync(folder).filter((f) => f.endsWith(".js")).map((f) => f.slice(0, -3)).sort((a, b) => (ORDER.indexOf(a) + 99) % 99 - (ORDER.indexOf(b) + 99) % 99);
const make = { text: "This song has no theme of its own yet", action: "Make one", progress: null };
/** What the pictures show; the last ones are what is easily forgotten. */
export const STATES = [
  { t: 15.2, playing: true, deck: { at: 3, offer: make } },
  { t: 34, playing: true, deck: { at: 2, scroll: 1, offer: { text: "Claude is writing it · 214 lines", action: "Watch", progress: 0.42 } }, press: "next" },
  { t: 41.5, playing: true, deck: { at: 6, shuffle: true, repeat: "one", volume: 0.55, eq: [0.7, 0.55, 0.3, 0, -0.2, -0.25, 0, 0.25, 0.5, 0.6], offer: null }, hover: "play" },
  { t: 22, playing: false, deck: { at: 8, scroll: 4, muted: true, eqOn: false, offer: make }, press: "offer" },
  { t: 0, playing: false, song: "none", list: 0, deck: { at: -1, offer: { text: "Nothing to play yet", action: "Add songs", progress: null } } },
  { t: 71, playing: true, song: "wordless", list: 1, deck: { at: 0, source: "Spotify", list: [{ id: "x", title: "夜の終わりに君を待つ、とても長い名前の歌 (Remastered Special Edition)", artist: "午前三時の会 feat. The Late Ferry", album: "", duration: 278, themed: false }], offer: { text: "A theme is made by Claude Code, Codex or Antigravity; none is on this Mac", action: "How", progress: null } }, hover: "rows", row: 0 },
];
const out = opt("out", "/tmp/orgel-players")!, pick = opt("states")?.split(",").map(Number) ?? STATES.map((_, i) => i), table = [...readFileSync(join(root, "assets/tune.table"))];
mkdirSync(out, { recursive: true });
const chrome = await open({ dpr: +opt("dpr", "1.5")! }), page = await chrome.page(), list: unknown[] = [];
let failed = 0;
for (const n of names) {
  const file = existsSync(n) ? n : join(folder, n + ".js"), id = basename(file).replace(/\.js$/, ""), source = readFileSync(file, "utf8");
  const r = await chrome.player(page, source, DEMO, table, index ? [{ ...STATES[2], hover: undefined }] : pick.map((i) => STATES[i]), index);
  if (r.errors.length) { failed++; console.log(`✗ ${id}\n  ${r.errors.join("\n  ")}`); }
  if (index && r.cut && !r.errors.length) { writeFileSync(join(folder, id + ".png"), bytes(r.cut.url)); list.push({ id, box: r.cut.box }); console.log(`✓ ${id}`); continue; }
  if (r.shots.length) {
    writeFileSync(join(out, id + ".jpg"), bytes(await chrome.sheet(page, r.shots)));
    if (argv.includes("--each")) r.shots.forEach((s, i) => writeFileSync(join(out, `${id}-${pick[i]}.jpg`), bytes(s)));
  }
  console.log(`${r.errors.length ? "✗" : "✓"} ${id}: states ${pick.join(" ")}, CPU ${r.ms.toFixed(1)} ms, GPU ${r.gpu.toFixed(1)} ms a frame${r.notes.map((x) => "\n  note: " + x).join("")} → ${join(out, id + ".jpg")}`);
}
// one drawn again: the others stay as they are
const were: { id: string }[] = index && existsSync(join(folder, "index.json")) ? JSON.parse(readFileSync(join(folder, "index.json"), "utf8")) : [];
const all = [...were.filter((e) => !list.some((x: any) => x.id === e.id) && existsSync(join(folder, e.id + ".js"))), ...list as { id: string }[]].sort((a, b) => (ORDER.indexOf(a.id) + 99) % 99 - (ORDER.indexOf(b.id) + 99) % 99);
if (index && !failed) writeFileSync(join(folder, "index.json"), "[\n" + all.map((e) => "  " + JSON.stringify(e)).join(",\n") + "\n]\n");
await chrome.close();
process.exitCode = failed ? 1 : 0;
