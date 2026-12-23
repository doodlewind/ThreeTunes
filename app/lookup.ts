// Finding a song's words and cover: what the file says, then LRCLIB (free, open lyrics) and the iTunes catalogue.
import type { Mac } from "./services.ts";
import { key, parseLrc, spreadLines, timeLines, type Line } from "../stage/song.ts";
import { sameTitle } from "../stage/warp.ts";

export interface Words { lines: Line[]; timed: boolean; from: "file" | "lrclib" | "none" }
export const NONE: Words = { lines: [], timed: false, from: "none" };

export function wordsFrom(text: string, duration: number, from: Words["from"] = "file"): Words {
  const timed = parseLrc(text), lines = timed ? timeLines(timed, duration) : timeLines(spreadLines(text, duration), duration);
  return lines.length ? { lines, timed: !!timed, from } : NONE;
}

const json = async (mac: Mac, url: string): Promise<any> => {
  if (!mac.fetch) return null;
  const r = await mac.fetch(url);
  return r.status === 200 ? JSON.parse(new TextDecoder().decode(r.body)) : null;
};
const near = (a: string, b: string) => { const x = key(a), y = key(b); return !x || !y || x.includes(y) || y.includes(x); };
export const plainTitle = (s: string) => s.replace(/[(（\[【].*?[)）\]】]/g, " ").replace(/\s[-–—~～].*$/, "").replace(/\s+/g, " ").trim() || s;

export async function findWords(mac: Mac, title: string, artist: string, duration: number): Promise<Words> {
  const ask = async (t: string, a: string) => (await json(mac, `https://lrclib.net/api/search?track_name=${encodeURIComponent(t)}${a ? `&artist_name=${encodeURIComponent(a)}` : ""}`)) as any[] | null;
  let all = (await ask(title, artist)) ?? [];
  if (!all.length && plainTitle(title) !== title) all = (await ask(plainTitle(title), artist)) ?? [];
  // artists are written many ways (米津玄師, Kenshi Yonezu): then the length decides
  if (!all.length) all = ((await ask(plainTitle(title), "")) ?? []).filter((x) => duration && Math.abs(x.duration - duration) < 3);
  const good = all.filter((x) => sameTitle(x.trackName ?? "", title) || near(x.trackName ?? "", plainTitle(title)));
  const off = (x: any) => (duration ? Math.abs(x.duration - duration) : 0);
  const timed = good.filter((x) => x.syncedLyrics && off(x) < 12).sort((a, b) => off(a) - off(b))[0];
  if (timed) return wordsFrom(timed.syncedLyrics, duration || timed.duration, "lrclib");
  const plain = good.filter((x) => x.plainLyrics).sort((a, b) => off(a) - off(b))[0];
  return plain ? wordsFrom(plain.plainLyrics, duration || plain.duration, "lrclib") : NONE;
}

export interface Cover { bytes: ArrayBuffer; mime: string }
export async function findCover(mac: Mac, title: string, artist: string): Promise<Cover | null> {
  const r = await json(mac, `https://itunes.apple.com/search?term=${encodeURIComponent(`${plainTitle(title)} ${artist}`)}&country=jp&entity=song&limit=10`);
  const hit = r?.results?.find((x: any) => near(x.artistName, artist) && near(x.trackName, plainTitle(title))) ?? r?.results?.find((x: any) => near(x.trackName, plainTitle(title)));
  const url = hit?.artworkUrl100?.replace(/100x100/, "800x800");
  if (!url || !mac.fetch) return null;
  const a = await mac.fetch(url);
  return a.status === 200 ? { bytes: a.body, mime: a.type || "image/jpeg" } : null;
}

/** "Artist - Title.mp3", "01 Title.flac" … */
export function fromName(name: string): { title: string; artist: string } {
  const s = name.replace(/\.[^.]+$/, "").replace(/_/g, " ").replace(/^\s*\d{1,3}\s*[-.、)]?\s+(?=\S)/, "").trim();
  const p = s.split(/\s+[-–—]\s+/);
  return p.length > 1 ? { artist: p[0].trim(), title: p.slice(1).join(" - ").trim() } : { artist: "", title: s };
}

/** Title, artist, words and cover inside a FLAC file, which macOS does not read out. */
export function flacTags(data: ArrayBuffer): { title?: string; artist?: string; album?: string; lyrics?: string; cover?: Cover } {
  const b = new Uint8Array(data), v = new DataView(data), out: ReturnType<typeof flacTags> = {};
  if (b.length < 42 || v.getUint32(0) !== 0x664c6143) return out;
  for (let at = 4; at + 4 <= b.length; ) {
    const head = b[at], size = (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3], from = at + 4, end = from + size;
    if (end > b.length) break;
    if ((head & 127) === 4) {
      let p = from + 4 + v.getUint32(from, true);
      const n = v.getUint32(p, true); p += 4;
      for (let i = 0; i < n && p + 4 <= end; i++) {
        const l = v.getUint32(p, true), s = new TextDecoder().decode(b.subarray(p + 4, p + 4 + l)), q = s.indexOf("="), k = s.slice(0, q).toLowerCase(), x = s.slice(q + 1);
        if (k === "title" || k === "artist" || k === "album") out[k] ??= x;
        else if (/^(unsynced)?lyrics$/.test(k)) out.lyrics ??= x;
        p += 4 + l;
      }
    } else if ((head & 127) === 6 && !out.cover) {
      let p = from + 4; const m = v.getUint32(p); const mime = new TextDecoder().decode(b.subarray(p + 4, p + 4 + m)); p += 4 + m;
      p += 4 + v.getUint32(p) + 16;
      const l = v.getUint32(p);
      if (/^image\//.test(mime) && p + 4 + l <= end) out.cover = { mime, bytes: data.slice(p + 4, p + 4 + l) };
    }
    at = end;
    if (head & 128) break;
  }
  return out;
}
