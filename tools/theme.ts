// For people who write themes (docs/SONGS.md). A theme is a folder; name one by its path, or by its name in this repository.
//
//   node tools/theme.ts check [folder …]                 are they in order? Without a name: everything in themes/ and players/
//   node tools/theme.ts poster <folder …> [--words <song.json>]   draws poster.png and measures the part of the stage it stands on
//   node tools/theme.ts new <folder> --title … --artist … (--sound <file> | --times <song.json>)   the threert.json and times.json for a theme.js
//   node tools/theme.ts recording <sound file or folder …> [--for <folder>] [--name "Live 2019"]
//        tells a theme by which recordings it is known: hash, length, ISRC and a fingerprint of the sound. Without --for, every
//        file goes to the theme here with its title and artist.
//   node tools/theme.ts which <sound file or folder …>    the theme each of these would get, and why
//        (both ask the examples, or with --in <folder> the themes of another collection)
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import { same, study } from "../core/worker.ts";
import type { Recording, SongManifest } from "../songs/format.ts";
import { match, MATCHING, Themes, type Wanted } from "../songs/match.ts";
import { around, standIn } from "../stage/demo.ts";
import { lint, loadTheme } from "../stage/load.ts";
import { partsOf } from "../stage/parts.ts";
import { parseLrc, spreadLines, timeLines, type Song } from "../stage/song.ts";
import { moments } from "../make/maker.ts";
import { bytes, open } from "./browser.ts";
import { decode, facts, type Sound } from "./sound.ts";
import { collection, examples, folderOf, isTheme, json, read, root, write, type Theme } from "./themes.ts";

const [what, ...rest] = process.argv.slice(2), VALUED = ["--words", "--title", "--artist", "--album", "--sound", "--times", "--for", "--name", "--in"];
const opt = (n: string) => { const i = rest.indexOf("--" + n); return i < 0 ? undefined : rest[i + 1]; }, names = rest.filter((a, i) => !a.startsWith("--") && !VALUED.includes(rest[i - 1]));
const those = () => (opt("in") ? collection(resolve(opt("in")!)).folders.map(read).filter(isTheme) : examples());
const r2 = (x: number) => Math.round(x * 100) / 100, KINDS = /\.(mp3|flac|m4a|aac|wav|aiff?|caf)$/i;
let bad = 0;
const no = (s: string) => { bad++; console.log("✗ " + s); };
const sounds = (list: string[]): string[] => list.flatMap((p) => (statSync(p).isDirectory() ? (readdirSync(p, { recursive: true, encoding: "utf8" }).filter((f) => KINDS.test(f) && !basename(f).startsWith(".")).sort().map((f) => join(p, f))) : [resolve(p)]));
/** Lines that a person wrote do not travel in a theme: neither in its code nor in its description. */
const quoted = (t: { source: string }, lines: string[]) => { const plain = t.source.replace(/\s/g, ""); return lines.map((l) => l.replace(/\s/g, "")).filter((l) => l.length > 3 && plain.includes(l)); };

const work: Record<string, () => Promise<void> | void> = {
  check() {
    const lists = names.length ? names.map(folderOf) : [join(root, "themes"), join(root, "players")];
    for (const at of lists.flatMap((at) => { if (!json(join(at, "threert.json")).contents) return [at]; try { const c = collection(at); console.log(`${c.collection.name}: ${c.collection.contents.length}`); return c.folders; } catch (e) { no((e as Error).message); return []; } })) {
      try {
        const t = read(at), wrong = lint(t.source);
        if (wrong.length) throw new Error(`${t.id}: ${wrong.join("; ")}`);
        loadTheme(t.source);
        const words = join(root, "private", t.id + ".json"), q = isTheme(t) && existsSync(words) ? quoted(t, (json(words) as Song).lines.map((l) => l.text)) : [];
        if (q.length) throw new Error(`${t.id}: it quotes ${q.length} line(s) of the lyrics`);
        console.log(`✓ ${t.id}: ${t.manifest.name}${isTheme(t) ? ` · ${t.times.lines.length} lines, ${t.manifest.song.recordings?.length ?? 0} recording(s)` : ""}`);
      } catch (e) { no((e as Error).message); }
    }
  },
  async poster() {
    const chrome = await open({ dpr: 1.5 }), page = await chrome.page(), table = [...readFileSync(join(root, "assets/tune.table"))];
    for (const n of names) {
      const t = read(folderOf(n));
      if (!isTheme(t)) { no(`${t.id}: players are drawn by tools/players.ts --posters`); continue; }
      const song = opt("words") ? json(opt("words")!) : standIn(t.entry), run = await chrome.run(page, t.source, song, table, null, around(t.entry.best, t.entry.duration), true);
      if (run.errors.length || !run.cut) { no(`${t.id}: ${run.errors[0] ?? "nothing was drawn"}`); continue; }
      writeFileSync(join(t.at, "poster.png"), bytes(run.cut.url));
      const about = loadTheme(t.source).about;
      write(join(t.at, "threert.json"), { ...t.manifest, poster: "poster.png", song: { ...t.manifest.song, box: run.cut.box, ...(about.palette.length ? { colors: about.palette } : {}) } });
      console.log(`✓ ${t.id}: at ${t.entry.best} s, ${run.cut.box.join(" ")}`);
    }
    await chrome.close();
  },
  async new() {
    const at = resolve(names[0] ?? "."), code = join(at, "theme.js");
    if (!existsSync(code)) return no(`${code} is missing: write the theme first (assets/guide.md)`);
    if (existsSync(join(at, "threert.json"))) return no(`${at} has a threert.json already`);
    let song: Song, sound: Sound | null = null;
    if (opt("times")) song = json(opt("times")!);
    else if (opt("sound")) {
      sound = facts(opt("sound")!);
      const timed = sound.lyrics ? parseLrc(sound.lyrics) ?? spreadLines(sound.lyrics, sound.duration) : [], lines = timeLines(timed, sound.duration), s = await study(...listen(sound), lines);
      song = { id: basename(at), title: sound.title, artist: sound.artist, album: sound.album ?? "", duration: sound.duration, bpm: s.study.bpm, lines, parts: s.study.sections };
    } else return no("say where its times are: --sound <file> (with its .lrc beside it) or --times <song.json>");
    const about = loadTheme(readFileSync(code, "utf8")).about, parts = song.parts ?? partsOf(song.lines, song.duration), m = moments({ song, sections: parts }), title = opt("title") ?? song.title, artist = opt("artist") ?? song.artist, src = readFileSync(code, "utf8");
    if (!title || !artist) return no("--title and --artist are missing");
    write(join(at, "times.json"), { lines: song.lines.map((l) => [r2(l.start), r2(l.end)]), parts: parts.map(({ kind, start, end, energy }) => ({ kind, start: r2(start), end: r2(end), energy: r2(energy) })) });
    write(join(at, "threert.json"), {
      name: about.name || title, ...(about.note ? { description: about.note } : {}), version: "1.0", license: "MIT", entry: "theme.js", hosts: ["song-player"], requires: ["song.clock"],
      enhances: ["song.words", "song.sound", ...(/kit\.cover/.test(src) ? ["song.cover"] : []), ...(/kit\.light/.test(src) ? ["song.light"] : [])],
      song: { format: 1, title, artist, ...(opt("album") ? { album: opt("album") } : {}), duration: r2(song.duration), ...(song.bpm && song.bpm >= 20 ? { bpm: r2(song.bpm) } : {}), times: "times.json", best: r2((m.find((x) => x.what === "last chorus") ?? m.find((x) => x.what === "first chorus") ?? m[Math.floor(m.length / 2)])?.t ?? song.duration / 2), ...(about.palette.length ? { colors: about.palette } : {}) },
    });
    if (sound) await know(read(at) as Theme, sound);
    console.log(`✓ ${basename(at)}: ${song.lines.length} lines, ${parts.length} parts. Now: node tools/theme.ts poster ${names[0]}`);
  },
  async recording() {
    const themes = opt("for") ? [read(folderOf(opt("for")!)) as Theme] : those();
    for (const f of sounds(names)) {
      const s = facts(f), id = opt("for") ? themes[0].id : by(themes, { ...s, isrc: undefined, audio: undefined })?.theme, t = themes.find((x) => x.id === id);
      if (!t) { no(`${basename(f)}: no theme here for "${s.title}" by ${s.artist || "nobody"} (--for <folder> names one)`); continue; }
      await know(read(t.at) as Theme, s);
    }
  },
  async which() {
    const themes = those();
    for (const f of sounds(names)) {
      const s = facts(f), near = themes.filter((t) => t.manifest.song.recordings?.some((r) => r.print && Math.abs(r.duration - s.duration) < 20));
      const prints = near.length ? same((await study(...listen(s), [])).print, Object.fromEntries(near.map((t) => [t.id, t.manifest.song.recordings!.filter((r) => r.print).map((r) => new Uint8Array(readFileSync(join(t.at, r.print!))))]))) : undefined, m = by(themes, { ...s, prints });
      console.log(`${m.theme ? "✓" : "–"} ${basename(f)} · ${s.title} · ${s.artist || "?"} · ${s.duration.toFixed(1)} s · ${s.audio?.slice(0, 20) ?? "no hash"} → ${m.theme ? `${m.theme} (${{ file: "the same file", isrc: "ISRC", print: `the same sound${m.offset ? `, ${Math.abs(m.offset).toFixed(2)} s ${m.offset < 0 ? "cut off" : "added"} at the beginning` : ""}`, name: "title and artist", rule: "a rule", chosen: "chosen" }[m.why!]})` : "the player"}`);
    }
  },
};
const listen = (s: Sound): [Float32Array[], number] => { const d = decode(s.path); return [d.channels, d.rate]; };
const by = (themes: Theme[], s: Partial<Wanted> & Sound) => match({ id: s.path, title: s.title, artist: s.artist, album: s.album ?? "", duration: s.duration, file: basename(s.path), folder: "", isrc: s.isrc, audio: s.audio, prints: s.prints }, new Themes(themes.map((t, rank) => ({ id: t.id, rank, song: t.manifest.song }))), MATCHING);
/** Writes down by what this recording is known. */
async function know(t: Theme, s: Sound) {
  const m: SongManifest = structuredClone(t.manifest), list = (m.song.recordings ??= []), had = list.find((r) => s.audio && r.audio?.includes(s.audio));
  const { print } = await study(...listen(s), []), old = had ?? list.find((r) => r.print && Math.abs(r.duration - s.duration) < 1 && same(print, { a: [new Uint8Array(readFileSync(join(t.at, r.print)))] }).a !== undefined);
  // (another file of a recording that is known already: only its hash is new)
  const r: Recording = old ?? { ...(opt("name") ? { name: opt("name") } : {}), duration: r2(s.duration) };
  if (s.audio && !r.audio?.includes(s.audio)) r.audio = [...(r.audio ?? []), s.audio];
  if (!r.print) { let n = 1; while (existsSync(join(t.at, n > 1 ? `song-${n}.print` : "song.print"))) n++; r.print = n > 1 ? `song-${n}.print` : "song.print"; writeFileSync(join(t.at, r.print), print); }
  if (!old) list.push(r);
  if (s.isrc && !m.song.isrc?.includes(s.isrc)) m.song.isrc = [...(m.song.isrc ?? []), s.isrc];
  write(join(t.at, "threert.json"), order(m));
  console.log(`✓ ${t.id}: ${basename(s.path)} (${s.duration.toFixed(1)} s, ${extname(s.path).slice(1)}) ${had ? "was known" : old ? "is another file of a recording it knows" : `is recording ${list.length}`}`);
}
/** The fields in the order of docs/SONGS.md. */
function order(m: SongManifest): SongManifest {
  const at = ["format", "title", "artist", "album", "also", "isrc", "duration", "bpm", "recordings", "times", "best", "box", "colors"];
  return { ...m, song: Object.fromEntries(Object.entries(m.song).sort(([a], [b]) => at.indexOf(a) - at.indexOf(b))) as unknown as SongManifest["song"] };
}

if (!work[what]) { console.log(readFileSync(import.meta.filename, "utf8").split("\n").filter((l, i, a) => l.startsWith("//") && i < a.findIndex((x) => !x.startsWith("//"))).map((l) => l.slice(3)).join("\n")); process.exitCode = 1; }
else { await work[what](); if (bad) process.exitCode = 1; }
