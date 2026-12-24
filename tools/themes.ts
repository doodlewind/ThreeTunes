// The themes and players in this repository (or in any folder of that format), for the tools and the web page.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { filesOf, isSong, readCollection, readProject, readTimes, type PlayerManifest, type SongCollection, type SongManifest, type Times } from "../songs/format.ts";
import { type Entry } from "../stage/demo.ts";

export const root = join(import.meta.dirname, "..");
export const json = (f: string) => JSON.parse(readFileSync(f, "utf8"));
/** Short lists stay on one line, as a person would write them. */
export const pretty = (v: unknown) => JSON.stringify(v, null, 2).replace(/\[\n\s+([^[\]{}]*?)\n\s*\]/g, (all, inner: string) => { const one = `[${inner.replace(/\s*\n\s*/g, " ")}]`; return one.length <= 110 ? one : all; }) + "\n";
export const write = (f: string, v: unknown) => writeFileSync(f, pretty(v));

interface Common { id: string; at: string; source: string; poster: string | null }
export interface Theme extends Common { manifest: SongManifest; times: Times; entry: Entry }
export interface Player extends Common { manifest: PlayerManifest }

/** What stands in a folder; throws in words when it cannot be used. */
export function read(at: string): Theme | Player {
  const id = basename(at);
  if (!existsSync(join(at, "threert.json"))) throw new Error(`${id}: there is no threert.json`);
  const r = readProject(json(join(at, "threert.json")));
  if (!r.ok) throw new Error(`${id}: ${r.problems.join("; ")}`);
  const m = r.manifest, missing = filesOf(m).filter((f) => !existsSync(join(at, f)));
  if (missing.length) throw new Error(`${id}: ${missing.join(", ")} is missing`);
  const common = { id, at, source: readFileSync(join(at, m.entry), "utf8"), poster: m.poster ? join(at, m.poster) : null };
  if (!isSong(m)) return { ...common, manifest: m };
  const times = readTimes(json(join(at, m.song.times))), s = m.song;
  return { ...common, manifest: m, times, entry: { id, title: s.title, artist: s.artist, duration: s.duration, bpm: s.bpm ?? 0, lines: times.lines, parts: times.parts.map((p) => [p.kind, p.start, p.end, p.energy]), best: s.best ?? s.duration / 2, box: s.box ?? [0, 0, 960, 540] } };
}
export const isTheme = (t: Theme | Player): t is Theme => "times" in t;
export function collection(at: string): { collection: SongCollection; folders: string[] } {
  const r = readCollection(json(join(at, "threert.json")));
  if (!r.ok) throw new Error(`${basename(at)}: ${r.problems.join("; ")}`);
  return { collection: r.collection, folders: r.contents.flatMap((c) => (c.kind === "folder" ? [join(at, c.path)] : [])) };
}
export const examples = () => collection(join(root, "themes")).folders.map(read) as Theme[];
export const players = () => collection(join(root, "players")).folders.map(read) as Player[];
/** "lemon", "quiet", or a folder. */
export const folderOf = (name: string) => [resolve(name), join(root, "themes", name), join(root, "players", name)].find((f) => existsSync(join(f, "threert.json"))) ?? resolve(name);
