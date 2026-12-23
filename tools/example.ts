// Puts finished themes among the examples:  node tools/example.ts [lemon rule …]
// From tools/examples.json (what each is called), private/<song>.json (its times; the words stay out) and
// private/made/<as>/theme.js → assets/themes/<id>.js, <id>.png (the thing alone, with stand-in words and no cover) and index.json.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { standIn, type Entry } from "../stage/demo.ts";
import { partsOf } from "../stage/parts.ts";
import { calm, moments } from "../make/maker.ts";
import type { Song } from "../stage/song.ts";
import { bytes, open, root } from "./browser.ts";

interface About { id: string; as?: string; title: string; artist: string; titles: string[]; artists: string[]; best?: number; en: { name: string; note: string } }
const about: About[] = JSON.parse(readFileSync(join(root, "tools/examples.json"), "utf8")), only = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const at = (f: string) => join(root, "assets/themes", f), r2 = (x: number) => Math.round(x * 100) / 100;
const was: Entry[] = existsSync(at("index.json")) ? JSON.parse(readFileSync(at("index.json"), "utf8")) : [];
const chrome = await open({ dpr: 1.5 }), page = await chrome.page(), index: Entry[] = [], table = [...readFileSync(join(root, "assets/tune.table"))];
let bad = 0;
for (const a of about) {
  const old = was.find((x) => x.id === a.id), song = join(root, "private", a.id + ".json"), made = join(root, "private/made", a.as ?? a.id, "theme.js");
  if ((only.length && !only.includes(a.id)) || !existsSync(song) || !existsSync(made)) { if (old) index.push(old); else console.log(`- ${a.id}: nothing to take`); continue; }
  const s: Song = JSON.parse(readFileSync(song, "utf8")), source = readFileSync(made, "utf8"), sections = partsOf(s.lines, s.duration), m = moments({ song: s, sections });
  // Lines someone else wrote must not travel in a theme.
  const theirs = s.lines.map((l) => l.text.replace(/\s/g, "")).filter((t) => t.length > 3), plain = source.replace(/\s/g, ""), found = theirs.filter((t) => plain.includes(t));
  if (found.length) { console.log(`✗ ${a.id}: the theme quotes ${found.length} line(s) of the lyrics`); bad++; continue; }
  const e: Entry = {
    id: a.id, title: a.title, artist: a.artist, titles: a.titles, artists: a.artists, duration: r2(s.duration), bpm: s.bpm ?? 0,
    lines: s.lines.map((l) => [r2(l.start), r2(l.end)]), parts: sections.map((p) => [p.kind, r2(p.start), r2(p.end), r2(p.energy)]),
    best: r2(a.best ?? (m.find((x) => x.what === "last chorus") ?? m.find((x) => x.what === "first chorus") ?? m[Math.floor(m.length / 2)]).t), en: a.en, box: [0, 0, 960, 540],
  };
  const run = await chrome.run(page, source, standIn(e), table, null, [e.best, calm({ song: s, sections })], true);
  if (run.errors.length) { console.log(`✗ ${a.id}: ${run.errors[0]}`); bad++; continue; }
  writeFileSync(at(a.id + ".js"), source); writeFileSync(at(a.id + ".png"), bytes(run.cut!.url)); index.push({ ...e, box: run.cut!.box });
  console.log(`✓ ${a.id}: ${source.split("\n").length} lines, best at ${e.best} s`);
}
writeFileSync(at("index.json"), "[\n" + index.map((e) => "  " + JSON.stringify(e)).join(",\n") + "\n]\n");
await chrome.close();
process.exitCode = bad ? 1 : 0;
