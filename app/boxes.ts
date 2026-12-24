// What is installed: the players that play everything, the example themes that come with Orgel, and the themes made
// here. A made one is a folder with plain files in it (theme.js, box.json, cover, poster), named after its song, so
// that it can be looked at, kept and changed.
import type { Mac } from "./services.ts";
import type { Cover } from "./lookup.ts";
import type { Findings } from "../make/maker.ts";
import { loadTheme, type Loaded } from "../stage/load.ts";
import { pack, unpack, type Analysis } from "../stage/analysis.ts";
import { standIn, type Entry } from "../stage/demo.ts";
import type { Known } from "./known.ts";
import { fit, sameTitle, type Warp } from "../stage/warp.ts";
import { key, type Song } from "../stage/song.ts";

export interface Box {
  id: string;
  /** made here, or an example that comes with Orgel */
  made: boolean; entry?: Entry;
  theme: Loaded; note: string; name: string;
  /** what the theme is shown with: the person's song, or the example's stand-in */
  song: Song; own: boolean; clock: Warp | null;
  /** the person's recording */
  audio?: string;
  table: Analysis | null; cover: Cover | null;
  /** the thing alone, and the part of the stage it takes (px from the top left: x0, y0, x1, y1) */
  poster: string; box: [number, number, number, number];
  /** where it looks its best (s, in the theme's time) */
  best: number; wish?: string; /** what the agent found out about the song before it made the theme, and where */ findings?: Findings | null;
}
/** A player for every song. */
export interface Skin { id: string; theme: Loaded; name: string; note: string; poster: string; box: Box["box"]; best: number }
interface Saved { version: 1; song: Song; audio?: string; best: number; box?: Box["box"]; wish?: string; findings?: Findings | null; cover?: string; made: string }

const get = async (path: string) => { const r = await fetch(path); if (!r.ok) throw new Error(`${r.status} ${path}`); return r; };
export const assets = { text: async (p: string) => (await get("assets/" + p)).text(), bytes: async (p: string) => (await get("assets/" + p)).arrayBuffer(), json: async (p: string) => (await get("assets/" + p)).json() };
export const dataUrl = (b: ArrayBuffer | Uint8Array, mime: string) => { const u = b instanceof Uint8Array ? b : new Uint8Array(b); let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return `data:${mime};base64,${btoa(s)}`; };

export async function examples(): Promise<Box[]> {
  const list: Entry[] = await assets.json("themes/index.json");
  return Promise.all(list.map(async (entry) => {
    const [source, poster] = await Promise.all([assets.text(`themes/${entry.id}.js`), assets.bytes(`themes/${entry.id}.png`)]), theme = loadTheme(source);
    return { id: "example:" + entry.id, made: false, entry, theme, name: theme.about.name, note: theme.about.note, song: standIn(entry), own: false, clock: null, table: null, cover: null, poster: dataUrl(poster, "image/png"), box: entry.box, best: entry.best } satisfies Box;
  }));
}

export async function skins(): Promise<Skin[]> {
  const list: { id: string; box: Box["box"] }[] = await assets.json("players/index.json");
  return Promise.all(list.map(async ({ id, box }) => {
    const [source, poster] = await Promise.all([assets.text(`players/${id}.js`), assets.bytes(`players/${id}.png`)]), theme = loadTheme(source);
    return { id, theme, name: theme.about.name, note: theme.about.note, poster: dataUrl(poster, "image/png"), box, best: 41 };
  }));
}

/** The example made for this song, if there is one. */
export const exampleFor = (boxes: Box[], title: string, artist: string) => boxes.find((b) => b.entry && b.entry.titles.some((t) => sameTitle(t, title)) && b.entry.artists.some((a) => key(artist).includes(key(a))));
export const boxFor = (boxes: Box[], title: string, artist: string) => boxes.find((b) => (b.made || b.own) && sameTitle(b.song.title, title) && (!key(artist) || !key(b.song.artist) || key(artist).includes(key(b.song.artist)) || key(b.song.artist).includes(key(artist)))) ?? exampleFor(boxes, title, artist);

/** A theme for the recording that plays: another cut of the song bends the clock, an example gets the real words.
 *  null: the words are not known yet, and it cannot do without them. */
export function wear(b: Box, k: Known | null, duration: number): Box | null {
  if (b.made && (!duration || Math.abs(duration - b.song.duration) < 1.5)) return { ...b, table: k?.table ?? b.table };
  if (!k) return null;
  const e = b.entry, f = fit(k.song, e ? { duration: e.duration, lines: e.lines } : { duration: b.song.duration, lines: b.song.lines.map((l) => [l.start, l.end]) });
  return { ...b, own: true, song: { ...f.song, id: b.id, bpm: k.song.bpm ?? b.song.bpm, parts: e ? standIn(e).parts : b.song.parts }, clock: f.clock, table: k.table, cover: k.cover };
}

const folder = (s: Song) => `${s.title} - ${s.artist || "?"}`.normalize("NFC").replace(/[\/:\\\0-\x1f]/g, " ").replace(/^\.+/, "").replace(/\s+/g, " ").trim().slice(0, 60) || "song";

export async function freeId(mac: Mac, s: Song) {
  const names = new Set((await mac.files!.list()).map((f) => f.name.toLowerCase())), base = folder(s);
  for (let i = 1; ; i++) { const n = i === 1 ? base : `${base} ${i}`; if (!names.has(n.toLowerCase())) return n; }
}

export async function save(mac: Mac, b: Box, o: { real: Song; theme?: string; poster?: string; table?: Analysis | null }) {
  const f = mac.files!;
  const cover = b.cover ? `cover.${b.cover.mime.includes("png") ? "png" : "jpg"}` : undefined;
  if (o.theme !== undefined) {
    // the version before stays, one step back
    const old = await f.read(`${b.id}/theme.js`);
    if (old && old !== o.theme) await f.write(`${b.id}/theme.before.js`, old);
    await f.write(`${b.id}/theme.js`, o.theme);
  }
  if (b.cover && cover) await f.write(`${b.id}/${cover}`, b.cover.bytes);
  if (o.poster) await f.write(`${b.id}/poster.png`, Uint8Array.from(atob(o.poster.slice(o.poster.indexOf(",") + 1)), (c) => c.charCodeAt(0)));
  if (o.table) await f.write(`${b.id}/sound.table`, pack(o.table));
  const saved: Saved = { version: 1, song: o.real, audio: b.audio, best: b.best, box: b.box, wish: b.wish, findings: b.findings ?? undefined, cover, made: new Date().toISOString().slice(0, 10) };
  await f.write(`${b.id}/box.json`, JSON.stringify(saved, null, 1));
}

/** The themes made here, the newest first. A folder that does not work is left alone and named. */
export async function shelf(mac: Mac): Promise<{ boxes: Box[]; broken: { name: string; why: string }[] }> {
  if (!mac.files) return { boxes: [], broken: [] };
  const f = mac.files, broken: { name: string; why: string }[] = [], own: { b: Box; at: number }[] = [];
  await Promise.all((await f.list()).filter((x) => x.folder && x.name !== "songs").map(async ({ name }) => {
    try {
      const [json, source, poster, table] = await Promise.all([f.read(`${name}/box.json`), f.read(`${name}/theme.js`), f.readBytes(`${name}/poster.png`), f.readBytes(`${name}/sound.table`)]);
      if (!json) return;
      const s = JSON.parse(json) as Saved, art = s.cover ? await f.readBytes(`${name}/${s.cover}`) : null;
      const cover = art ? { bytes: art, mime: s.cover!.endsWith("png") ? "image/png" : "image/jpeg" } : null, sound = table ? unpack(new Uint8Array(table)) : null;
      if (!source) return;
      const theme = loadTheme(source);
      own.push({ at: Date.parse(s.made) || 0, b: { id: name, made: true, theme, name: theme.about.name, note: theme.about.note, song: s.song, own: true, clock: null, audio: s.audio, table: sound, cover, poster: poster ? dataUrl(poster, "image/png") : "", box: s.box ?? [180, 60, 780, 500], best: s.best, wish: s.wish, findings: s.findings } });
    } catch (e) { broken.push({ name, why: (e as Error).message }); }
  }));
  own.sort((a, b) => b.at - a.at);
  return { boxes: own.map((x) => x.b), broken };
}
