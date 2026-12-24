// The format of a song's theme and of a repository of them (docs/SONGS.md): a folder with a threert.json that has a
// `song` part, and a threert.json with `contents` over many of those. Reads and checks both. Pure: files come from the
// caller. Themes made here, examples, and what comes from GitHub all go through this file.
import type { HostContract } from "../engine/contracts/host.ts";
import { isCollection, validateCollection, type Collection } from "../engine/contracts/project.ts";
import { parseRef, type Ref } from "../engine/contracts/ref.ts";
import { checkSections, explain, resolve } from "../engine/contracts/resolve.ts";
import { checkSchema, sentence, type JsonSchema } from "../engine/contracts/schema.ts";
import contract from "../threert.host.json" with { type: "json" };
import songSchema from "../schema/song.json" with { type: "json" };
import timesSchema from "../schema/times.json" with { type: "json" };
import playerSchema from "../schema/player.json" with { type: "json" };
import playlistSchema from "../schema/playlist.json" with { type: "json" };
import type { Section } from "../stage/song.ts";

export const HOST = contract as unknown as HostContract;
const SECTIONS = { song: songSchema, player: playerSchema, playlist: playlistSchema } as unknown as Record<string, JsonSchema>;

export type Box = [number, number, number, number];
export interface Recording { name?: string; duration: number; /** `flac-md5:…`, `sha256:…` (songs/file.ts) */ audio?: string[]; /** a fingerprint's file (songs/print.ts) */ print?: string }
export interface SongFacts {
  format: 1; title: string; artist: string; album?: string;
  also?: { titles?: string[]; artists?: string[] };
  isrc?: string[]; duration: number; bpm?: number; recordings?: Recording[];
  times: string; best?: number; box?: Box; colors?: string[];
}
export interface Times { lines: [number, number][]; parts: { kind: Section["kind"]; start: number; end: number; energy: number }[] }
interface Common { name: string; description?: string; version?: string; author?: string | { name: string; url?: string }; license?: string; entry: string; poster?: string; hosts?: string[]; requires?: string[]; enhances?: string[] }
export interface SongManifest extends Common { song: SongFacts }
export interface PlayerManifest extends Common { player: { format: 1; best?: number; box?: Box } }
export interface Track { title: string; artist: string; album?: string; duration?: number; isrc?: string; /** one of `contents` */ theme?: string }
export interface Playlist { format: 1; kind: "album" | "playlist"; artist?: string; tracks?: Track[] }
export type SongCollection = Collection & { playlist?: Playlist };

export const WHOLE: Box = [180, 60, 780, 500];
const EMBEDDED = new Set(["$schema", "id", "name", "shortName", "author", "version", "build", "entry", "description", "poster", "icon", "license", "renderer", "hosts", "viewport", "requires", "enhances", "input"]);
/** A file of this folder and no other place. */
const beside = (p: unknown) => typeof p === "string" && parseRef(p)?.kind === "folder";
const text = (m: Record<string, unknown>, k: string, most: number, needed = false) => (m[k] === undefined ? (needed ? [`${k} is missing`] : []) : typeof m[k] === "string" && (m[k] as string).trim() && [...(m[k] as string)].length <= most ? [] : [`${k} must be 1 to ${most} characters`]);

/** A theme's or a player's threert.json; `problems` in words when it cannot be used. */
export function readProject(raw: unknown): { ok: true; manifest: SongManifest | PlayerManifest; notes: string[] } | { ok: false; problems: string[] } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, problems: ["threert.json must be an object"] };
  const m = raw as Record<string, unknown>;
  if (isCollection(raw)) return { ok: false, problems: ["this is a collection, not a theme"] };
  const problems = [...text(m, "name", 60, true), ...text(m, "description", 400), ...text(m, "license", 80)];
  for (const k of Object.keys(m)) if (!EMBEDDED.has(k) && !(k in HOST.sections!)) problems.push(`unknown field ${k}`);
  if (!beside(m.entry)) problems.push("entry must be a file of this folder");
  if (m.poster !== undefined && !beside(m.poster)) problems.push("poster must be a file of this folder");
  const r = resolve(m as any, HOST, SECTIONS);
  if (!r.ok) problems.push(...r.diagnostics.filter((d) => d.level === "error").map(explain));
  if (problems.length) return { ok: false, problems };
  return { ok: true, manifest: raw as SongManifest | PlayerManifest, notes: r.ok ? r.plan.notes.map(explain) : [] };
}
export const isSong = (m: SongManifest | PlayerManifest): m is SongManifest => "song" in m;

/** The files a theme consists of, beside its threert.json. */
export function filesOf(m: SongManifest | PlayerManifest): string[] {
  const s = isSong(m) ? [m.song.times, ...(m.song.recordings ?? []).map((r) => r.print)] : [];
  return [...new Set([m.entry, m.poster, ...s].filter((f): f is string => !!f))];
}

export function readTimes(raw: unknown): Times {
  const wrong = checkSchema(raw, timesSchema as unknown as JsonSchema);
  if (wrong.length) throw new Error(`times: ${sentence(wrong[0])}`);
  const t = raw as Times;
  return { lines: t.lines.filter(([a, b]) => b >= a), parts: t.parts.filter((p) => p.end > p.start) };
}

export function readCollection(raw: unknown): { ok: true; collection: SongCollection; contents: Ref[] } | { ok: false; problems: string[] } {
  const problems = validateCollection(raw, ["playlist"]);
  if (!problems.length) problems.push(...checkSections(raw as Record<string, unknown>, HOST, SECTIONS, "collection").map(sentence));
  if (problems.length) return { ok: false, problems };
  const collection = raw as SongCollection;
  return { ok: true, collection, contents: collection.contents.map((c) => parseRef(c)!) };
}
export { isCollection };
export const authorOf = (a: Common["author"]): string => (typeof a === "string" ? a : a?.name ?? "");
