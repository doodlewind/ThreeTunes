// The listener's songs: files where they are, never copied or changed. songs.json keeps what was read out of them.
import { fromName } from "../songs/file.ts";
import { key } from "../stage/song.ts";
import type { Wanted } from "../songs/match.ts";
import type { FileFacts, Host } from "./host.ts";

export interface Song {
  /** by its place on this computer */
  id: string; path: string; bytes: number; changed: number; added: number;
  title: string; artist: string; album: string; duration: number;
  isrc?: string; audio?: string; ranges?: FileFacts["ranges"]; locked?: boolean;
  /** the listener put its names right: the file's do not count any more */
  named?: boolean;
  /** the file is not where it was */
  lost?: boolean;
  /** themes that are this recording by their fingerprint, and where they begin in it */
  prints?: Record<string, number>;
}
export const NAMES = ["title", "artist", "album"] as const;

const hash = (text: string) => { let a = 0x811c9dc5, b = 0x9e3779b9; for (const c of text) { const n = c.codePointAt(0)!; a = Math.imul(a ^ n, 0x01000193) >>> 0; b = Math.imul(b ^ n, 0x85ebca6b) >>> 0; } return a.toString(36) + b.toString(36); };
/** Under this the app keeps what it knows of a song, and what the listener chose for it: the same after the file moved
 *  or was made anew. The same song in another length is another recording, with other times. */
export const songId = (s: Pick<Song, "title" | "artist" | "duration">) => hash(`${key(s.title) || s.title}|${key(s.artist)}|${Math.round(s.duration / 3)}`);
const split = (path: string) => { const i = path.lastIndexOf("/"); return { folder: path.slice(0, i), file: path.slice(i + 1) }; };
export const wanted = (s: Song): Wanted => ({ id: songId(s), title: s.title, artist: s.artist, album: s.album, duration: s.duration, ...split(s.path), isrc: s.isrc, audio: s.audio, prints: s.prints });

export class Library {
  readonly songs = new Map<string, Song>();
  private readonly host: Host; private readonly changed: () => void;
  private saving: (() => void) | null = null;
  constructor(host: Host, changed: () => void) { this.host = host; this.changed = changed; }

  async open() {
    try { for (const s of JSON.parse((await this.host.files.read("songs.json")) ?? "[]") as Song[]) if (typeof s?.path === "string") this.songs.set(s.id, s); } catch { /* it is read out of the files again */ }
  }
  save() {
    this.saving?.();
    this.saving = this.host.after(0.8, () => void this.flush());
  }
  flush() { this.saving?.(); this.saving = null; return this.host.files.write("songs.json", JSON.stringify([...this.songs.values()])).catch(() => {}); }

  /** Songs from these files and folders; those that are known and have not changed are not read again. In the order they were found. */
  async add(paths: string[], progress?: (done: number, of: number) => void): Promise<Song[]> {
    const found = await this.host.music.find(paths), out: Song[] = [];
    let done = 0, next = 0;
    const one = async () => {
      while (next < found.length) {
        const i = next++, f = found[i], id = hash(f.path), have = this.songs.get(id);
        if (have && have.bytes === f.bytes && have.changed === f.changed) { have.lost = undefined; out[i] = have; }
        else {
          const x = await this.host.music.facts(f.path).catch(() => null);
          if (x) {
            const name = fromName(split(f.path).file), old = have?.named ? { title: have.title, artist: have.artist, album: have.album, named: true } : null;
            const s: Song = { id, ...f, added: have?.added ?? this.host.now(), title: x.title ?? name.title, artist: x.artist ?? (x.title ? "" : name.artist), album: x.album ?? "", duration: x.duration, isrc: x.isrc, audio: x.audio, ranges: x.ranges, locked: x.locked || undefined, ...old };
            this.songs.set(id, s); out[i] = s;
          }
        }
        done++;
        if (done % 25 === 0 || done === found.length) { progress?.(done, found.length); this.changed(); }
      }
    };
    await Promise.all(Array.from({ length: 6 }, one));
    this.save(); this.changed();
    return out.filter(Boolean);
  }
  /** The folders the listener named, as they are now: new songs come, and what is gone is marked. */
  async look(folders: string[], progress?: (done: number, of: number) => void) {
    if (!folders.length) return;
    const here = new Set((await this.add(folders, progress)).map((s) => s.id));
    for (const s of this.songs.values()) if (!here.has(s.id) && folders.some((f) => s.path.startsWith(f.replace(/\/$/, "") + "/"))) s.lost = true;
    this.save(); this.changed();
  }
  rename(id: string, names: Partial<Record<typeof NAMES[number], string>>) {
    const s = this.songs.get(id);
    if (!s) return;
    for (const k of NAMES) if (typeof names[k] === "string") s[k] = names[k]!.trim();
    s.named = true; this.save(); this.changed();
  }
  remove(ids: string[]) { for (const id of ids) this.songs.delete(id); this.save(); this.changed(); }
  /** The hash of its sound, read once. */
  async heard(s: Song): Promise<string | undefined> {
    if (!s.audio && s.ranges?.length) { try { s.audio = "sha256:" + (await this.host.music.hash(s.path, s.ranges)); this.save(); } catch { /* the file is gone */ } }
    return s.audio;
  }
}
