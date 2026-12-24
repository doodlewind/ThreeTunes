// What the app found out about a song: its words, its cover and how it sounds. Found once and kept in known/, so that the
// song has everything the moment it comes again, also without a network. Words and covers never leave this computer.
import { key, parseLrc, spreadLines, timeLines, type Line, type Section } from "../stage/song.ts";
import { sameTitle } from "../stage/warp.ts";
import type { Host, Study } from "./host.ts";
import { songId, type Song } from "./library.ts";

export interface Words { lines: Line[]; timed: boolean; from: "file" | "lrclib" | "none" }
export const NONE: Words = { lines: [], timed: false, from: "none" };
/** `cover`, `table`, `print`: files */
export interface Known { id: string; words: Words; cover: string | null; study: Study | null; table: string | null; print: string | null }
interface Saved { version: 2; words: Words; cover?: string; study?: Study; at: number; /** the search had an answer */ asked: boolean }

export function wordsFrom(text: string, duration: number, from: Words["from"] = "file"): Words {
  const timed = parseLrc(text), lines = timed ? timeLines(timed, duration) : timeLines(spreadLines(text, duration), duration);
  return lines.length ? { lines, timed: !!timed, from } : NONE;
}
const near = (a: string, b: string) => { const x = key(a), y = key(b); return !x || !y || x.includes(y) || y.includes(x); };
export const plainTitle = (s: string) => s.replace(/[(（\[【].*?[)）\]】]/g, " ").replace(/\s[-–—~～].*$/, "").replace(/\s+/g, " ").trim() || s;

type Web = Pick<Host, "web">;
const json = async (h: Web, url: string): Promise<any> => { const r = await h.web.text(url); return r.status === 200 ? JSON.parse(r.text) : null; };
/** LRCLIB: free, open lyrics. */
export async function findWords(h: Web, title: string, artist: string, duration: number): Promise<Words> {
  const ask = async (t: string, a: string) => ((await json(h, `https://lrclib.net/api/search?track_name=${encodeURIComponent(t)}${a ? `&artist_name=${encodeURIComponent(a)}` : ""}`)) as any[] | null) ?? [];
  let all = await ask(title, artist);
  if (!all.length && plainTitle(title) !== title) all = await ask(plainTitle(title), artist);
  // artists are written many ways (米津玄師, Kenshi Yonezu): then the length decides
  if (!all.length) all = (await ask(plainTitle(title), "")).filter((x) => duration && Math.abs(x.duration - duration) < 3);
  const good = all.filter((x) => sameTitle(x.trackName ?? "", title) || near(x.trackName ?? "", plainTitle(title)));
  const off = (x: any) => (duration ? Math.abs(x.duration - duration) : 0);
  const timed = good.filter((x) => x.syncedLyrics && off(x) < 12).sort((a, b) => off(a) - off(b))[0];
  if (timed) return wordsFrom(timed.syncedLyrics, duration || timed.duration, "lrclib");
  const plain = good.filter((x) => x.plainLyrics).sort((a, b) => off(a) - off(b))[0];
  return plain ? wordsFrom(plain.plainLyrics, duration || plain.duration, "lrclib") : NONE;
}
/** The iTunes catalogue. */
export async function findCover(h: Web, title: string, artist: string): Promise<string | null> {
  const r = await json(h, `https://itunes.apple.com/search?term=${encodeURIComponent(`${plainTitle(title)} ${artist}`)}&country=jp&entity=song&limit=10`);
  const hit = r?.results?.find((x: any) => near(x.artistName, artist) && near(x.trackName, plainTitle(title))) ?? (artist ? null : r?.results?.find((x: any) => sameTitle(x.trackName, title)));
  return hit?.artworkUrl100?.replace(/100x100/, "800x800") ?? null;
}

const WEEK = 7 * 86400_000;
export class Knowledge {
  private readonly host: Host; private readonly here = new Map<string, Known>(); private readonly busy = new Map<string, Promise<Known>>();
  /** Whether the web may be asked. */
  online = true;
  constructor(host: Host) { this.host = host; }

  async get(s: Song): Promise<Known | null> {
    const id = songId(s), have = this.here.get(id);
    if (have) return have;
    try {
      const v = JSON.parse((await this.host.files.read(`known/${id}.json`)) ?? "null") as Saved | null;
      if (v?.version !== 2) return null;
      // nothing was found then: perhaps now
      if (!v.words.lines.length && this.online && (!v.asked || this.host.now() - v.at > WEEK)) return null;
      const k: Known = { id, words: v.words, cover: v.cover ?? null, study: v.study ?? null, table: v.study ? `known/${id}.table` : null, print: v.study ? `known/${id}.print` : null };
      this.here.set(id, k);
      return k;
    } catch { return null; }
  }
  /** Looks it up: in the file and beside it, then on the web. */
  learn(s: Song): Promise<Known> {
    const id = songId(s), going = this.busy.get(id);
    if (going) return going;
    const work = this.find(s, id).finally(() => this.busy.delete(id));
    this.busy.set(id, work);
    return work;
  }
  private async find(s: Song, id: string): Promise<Known> {
    const f = await this.host.music.facts(s.path).catch(() => null), old = this.here.get(id);
    let words = f?.lyrics ? wordsFrom(f.lyrics, s.duration) : NONE, cover: string | null = old?.cover ?? null, asked = this.online;
    if (f?.cover && !cover) { const to = `known/${id}.cover`; await this.host.music.extract(s.path, f.cover, to).then(() => { cover = to; }, () => {}); }
    if (this.online) {
      const lost = <T,>(v: T) => () => { asked = false; return v; };
      const [w, c] = await Promise.all([words.timed ? words : findWords(this.host, s.title, s.artist, s.duration).catch(lost(NONE)), cover ? null : findCover(this.host, s.title, s.artist).catch(lost(null))]);
      if (w.timed || !words.lines.length) words = w;
      if (c) { const to = `known/${id}.cover`, r = await this.host.web.file(c, to, 8 << 20).catch(() => null); if (r?.status === 200 && /^image\//.test(r.type)) cover = to; }
    }
    const k: Known = { id, words, cover, study: old?.study ?? null, table: old?.table ?? null, print: old?.print ?? null };
    this.here.set(id, k);
    await this.keep(k, asked);
    return k;
  }
  /** Listens to the whole recording. */
  async study(s: Song, k: Known): Promise<Known> {
    if (k.study) return k;
    k.study = await this.host.music.study(s.path, k.words.lines, `known/${k.id}`);
    k.table = `known/${k.id}.table`; k.print = `known/${k.id}.print`;
    await this.keep(k, true);
    return k;
  }
  private keep(k: Known, asked: boolean) { return this.host.files.write(`known/${k.id}.json`, JSON.stringify({ version: 2, words: k.words, cover: k.cover ?? undefined, study: k.study ?? undefined, at: this.host.now(), asked } satisfies Saved)).catch(() => {}); }
  /** The names or the words beside the file have changed. */
  async forget(s: Song) { const id = songId(s); this.here.delete(id); for (const e of ["json", "cover"]) await this.host.files.remove(`known/${id}.${e}`).catch(() => {}); }
}
export type { Section };
