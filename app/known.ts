// What Orgel found out about a song: its words, its cover and how it sounds. Found once, then kept in the app's folder
// (songs/), so that the song has everything the moment it comes again, also without a network.
import { pack, unpack, type Analysis } from "../stage/analysis.ts";
import { key, type Song } from "../stage/song.ts";
import type { Item } from "./queue.ts";
import type { Mac } from "./services.ts";
import { findCover, findWords, NONE, wordsFrom, type Cover, type flacTags, type Words } from "./lookup.ts";

export interface Known { id: string; song: Song; words: Words; cover: Cover | null; table: Analysis | null }
interface Saved { version: 1; title: string; artist: string; album: string; duration: number; words: Words; cover?: string; at: number }

/** The same song in another length is another recording, with other times. */
export function idOf(title: string, artist: string, duration: number): string {
  let a = 0x811c9dc5, b = 0x9e3779b9;
  for (const c of `${key(title)}|${key(artist)}|${Math.round(duration / 3)}`) { const n = c.codePointAt(0)!; a = Math.imul(a ^ n, 0x01000193) >>> 0; b = Math.imul(b ^ n, 0x85ebca6b) >>> 0; }
  return a.toString(36) + b.toString(36);
}
const DAY = 86400_000;
const songOf = (it: Pick<Item, "title" | "artist" | "album">, duration: number, words: Words): Song => ({ id: "", title: it.title, artist: it.artist, album: it.album, duration, lines: words.lines });

export class Songs {
  private readonly mac: Mac; private readonly here = new Map<string, Known>();
  constructor(mac: Mac) { this.mac = mac; }

  /** What is known already. */
  async get(it: Item): Promise<Known | null> {
    const id = idOf(it.title, it.artist, it.duration), have = this.here.get(id);
    if (have || !this.mac.files || !it.duration) return have ?? null;
    try {
      const json = await this.mac.files.read(`songs/${id}.json`);
      if (!json) return null;
      const s = JSON.parse(json) as Saved;
      // nothing was found then: perhaps now
      if (!s.words.lines.length && Date.now() - s.at > 7 * DAY) return null;
      const [art, table] = await Promise.all([s.cover ? this.mac.files.readBytes(`songs/${id}.cover`) : null, this.mac.files.readBytes(`songs/${id}.table`)]);
      const k: Known = { id, song: songOf(s, s.duration, s.words), words: s.words, cover: art ? { bytes: art, mime: s.cover! } : null, table: table ? unpack(new Uint8Array(table)) : null };
      this.here.set(id, k);
      return k;
    } catch { return null; }
  }

  /** Looks it up: in the file and beside it, then with LRCLIB and the iTunes catalogue. `it` gets the names the file
   *  has, unless the listener wrote them (`named`). */
  async learn(it: Item, tags: ReturnType<typeof flacTags>, named = false): Promise<Known> {
    let words = NONE, cover: Cover | null = null;
    if (it.file && this.mac.music) {
      const info = await this.mac.music.info(it.file).catch(() => null);
      if (!named) { it.title = info?.title ?? tags.title ?? it.title; it.artist = info?.artist ?? tags.artist ?? it.artist; it.album = info?.album ?? tags.album ?? it.album; }
      const text = info?.lyrics ?? tags.lyrics;
      if (text) words = wordsFrom(text, it.duration);
      if (info?.artwork) { const a = await this.mac.music.artwork(it.file).catch(() => null); if (a) cover = { bytes: a, mime: new Uint8Array(a)[0] === 0x89 ? "image/png" : "image/jpeg" }; }
      cover ??= tags.cover ?? null;
    }
    let sure = true;
    const lost = <T,>(v: T) => () => { sure = false; return v; };
    const [w, c] = await Promise.all([words.timed ? words : findWords(this.mac, it.title, it.artist, it.duration).catch(lost(NONE)), cover ?? findCover(this.mac, it.title, it.artist).catch(lost(null))]);
    if (w.timed || !words.lines.length) words = w;
    const k: Known = { id: idOf(it.title, it.artist, it.duration), song: songOf(it, it.duration, words), words, cover: c, table: null };
    this.here.set(k.id, k);
    if (sure) await this.keep(k).catch(() => {});
    return k;
  }
  /** The listener put its names right. */
  forget(it: Item) { const id = idOf(it.title, it.artist, it.duration); this.here.delete(id); void this.mac.files?.remove(`songs/${id}.json`).catch(() => {}); }

  async keep(k: Known, table = false) {
    const f = this.mac.files, s = k.song;
    if (!f || !s.duration) return;
    if (table && k.table) await f.write(`songs/${k.id}.table`, pack(k.table));
    if (k.cover) await f.write(`songs/${k.id}.cover`, k.cover.bytes);
    await f.write(`songs/${k.id}.json`, JSON.stringify({ version: 1, title: s.title, artist: s.artist, album: s.album, duration: s.duration, words: k.words, cover: k.cover?.mime, at: Date.now() } satisfies Saved));
  }
}
