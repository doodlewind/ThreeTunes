// Pictures of players (players/) in the states they have to look right in:
//   node tools/players.ts quiet [lagoon …] [--states 0,3] [--out /tmp/players] [--each] [--dpr 2]
//   node tools/players.ts --posters [quiet …]      their poster.png, and the part of the stage they stand on
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { DEMO } from "../stage/demo.ts";
import { bytes, open, root } from "./browser.ts";
import { folderOf, isTheme, players, read, write } from "./themes.ts";

const argv = process.argv.slice(2), FLAGS = ["--each", "--posters"];
const opt = (n: string, d?: string) => { const i = argv.indexOf("--" + n); return i < 0 ? d : argv[i + 1]; };
const posters = argv.includes("--posters");
let names = argv.filter((a, i) => !a.startsWith("--") && !(argv[i - 1]?.startsWith("--") && !FLAGS.includes(argv[i - 1])));
if (!names.length) names = players().map((p) => p.id);
const make = { text: "This song has no theme of its own yet", action: "Make one", progress: null };
/** What the pictures show; the last ones are what is easily forgotten. */
export const STATES = [
  { t: 15.2, playing: true, deck: { at: 3, offer: make } },
  { t: 34, playing: true, deck: { at: 2, scroll: 1, offer: { text: "Claude is writing it · 214 lines", action: "Watch", progress: 0.42 } }, press: "next" },
  { t: 41.5, playing: true, deck: { at: 6, shuffle: true, repeat: "one", volume: 0.55, eq: [0.7, 0.55, 0.3, 0, -0.2, -0.25, 0, 0.25, 0.5, 0.6], offer: null }, hover: "play" },
  { t: 22, playing: false, deck: { at: 8, scroll: 4, muted: true, eqOn: false, offer: make }, press: "offer" },
  { t: 0, playing: false, song: "none", list: 0, deck: { at: -1, offer: { text: "Nothing to play yet", action: "Add songs", progress: null } } },
  { t: 71, playing: true, song: "wordless", list: 1, deck: { at: 0, list: [{ id: "x", title: "夜の終わりに君を待つ、とても長い名前の歌 (Remastered Special Edition)", artist: "午前三時の会 feat. The Late Ferry", album: "", duration: 278, themed: false }], offer: { text: "A theme is made by Claude Code, Codex or Antigravity; none is on this Mac", action: "How", progress: null } }, hover: "rows", row: 0 },
];
const out = opt("out", "/tmp/threetunes-players")!, pick = opt("states")?.split(",").map(Number) ?? STATES.map((_, i) => i), table = [...readFileSync(join(root, "assets/tune.table"))];
mkdirSync(out, { recursive: true });
const chrome = await open({ dpr: +opt("dpr", "1.5")! }), page = await chrome.page();
let failed = 0;
for (const n of names) {
  const p = n.endsWith(".js") ? null : read(folderOf(n)), id = p?.id ?? basename(n, ".js"), source = p?.source ?? readFileSync(n, "utf8");
  const r = await chrome.player(page, source, DEMO, table, posters ? [{ ...STATES[2], hover: undefined }] : pick.map((i) => STATES[i]), posters);
  if (r.errors.length) { failed++; console.log(`✗ ${id}\n  ${r.errors.join("\n  ")}`); }
  if (posters && p && !isTheme(p) && r.cut && !r.errors.length) { writeFileSync(join(p.at, "poster.png"), bytes(r.cut.url)); write(join(p.at, "threert.json"), { ...p.manifest, poster: "poster.png", player: { ...p.manifest.player, box: r.cut.box } }); console.log(`✓ ${id}`); continue; }
  if (r.shots.length) {
    writeFileSync(join(out, id + ".jpg"), bytes(await chrome.sheet(page, r.shots)));
    if (argv.includes("--each")) r.shots.forEach((s, i) => writeFileSync(join(out, `${id}-${pick[i]}.jpg`), bytes(s)));
  }
  console.log(`${r.errors.length ? "✗" : "✓"} ${id}: states ${pick.join(" ")}, CPU ${r.ms.toFixed(1)} ms, GPU ${r.gpu.toFixed(1)} ms a frame${r.notes.map((x) => "\n  note: " + x).join("")} → ${join(out, id + ".jpg")}`);
}
await chrome.close();
process.exitCode = failed ? 1 : 0;
