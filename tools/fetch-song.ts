// Song data for making a theme on this machine: node tools/fetch-song.ts <name> "<title>" "<artist>" [seconds] ["<title in the shop>" <country>]
// Lyrics (lrclib.net) and cover (iTunes) go to private/, which git ignores: they are other people's work.
import { mkdirSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { key, parseLrc, timeLines, type Song } from "../stage/song.ts";
import { analyse } from "../stage/analysis.ts";

const [name, title, artist, secs, storeTitle = title, country = "jp"] = process.argv.slice(2), dir = join(import.meta.dirname, "../private");
mkdirSync(dir, { recursive: true });
const get = async (u: string) => { for (let i = 0; ; i++) try { const r = await fetch(u, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(`${r.status} ${u}`); return r; } catch (e) { if (i > 3) throw e; } };
const [found, store] = await Promise.all([
  get(`https://lrclib.net/api/search?track_name=${encodeURIComponent(title)}&artist_name=${encodeURIComponent(artist)}`).then((r) => r.json()) as Promise<any[]>,
  get(`https://itunes.apple.com/search?term=${encodeURIComponent(`${storeTitle} ${artist}`)}&country=${country}&entity=song&limit=20`).then((r) => r.json()) as Promise<any>,
]);
const near = (d: number) => (secs ? Math.abs(d - +secs) : 0);
const l = found.filter((x) => x.syncedLyrics).sort((a, b) => near(a.duration) - near(b.duration))[0];
if (!l) throw new Error(`no timed lyrics among ${found.length}`);
const it = store.results.filter((x: any) => (key(x.artistName).includes(key(artist)) || key(artist).includes(key(x.artistName))) && (key(x.trackName).includes(key(storeTitle)) || key(storeTitle).includes(key(x.trackName)))).sort((a: any, b: any) => Math.abs(a.trackTimeMillis / 1000 - l.duration) - Math.abs(b.trackTimeMillis / 1000 - l.duration))[0];
const song: Song = { id: name, title: storeTitle === title ? it?.trackName ?? l.trackName : title, artist: it?.artistName ?? l.artistName, album: it?.collectionName ?? l.albumName, duration: l.duration, lines: timeLines(parseLrc(l.syncedLyrics)!, l.duration) };
if (it) {
  writeFileSync(join(dir, name + ".jpg"), Buffer.from(await (await get(it.artworkUrl100.replace("100x100", "800x800"))).arrayBuffer()));
  if (it.previewUrl) {
    // the shop's half-minute sample, only to measure the tempo
    const m = join(dir, name + ".sample.m4a"), w = join(dir, name + ".sample.wav");
    writeFileSync(m, Buffer.from(await (await get(it.previewUrl)).arrayBuffer()));
    execFileSync("afconvert", ["-f", "WAVE", "-d", "LEF32@44100", "-c", "1", m, w]);
    const { readFileSync, unlinkSync } = await import("node:fs"), b = readFileSync(w);
    const at = b.indexOf("data") + 8, x = new Float32Array(b.buffer.slice(b.byteOffset + at, b.byteOffset + at + Math.floor((b.length - at) / 4) * 4));
    song.bpm = Math.round((await analyse([x], 44100, [])).bpm * 10) / 10;
    unlinkSync(w); unlinkSync(m);
  }
}
writeFileSync(join(dir, name + ".json"), JSON.stringify(song));
console.log(`${name}: ${song.title} / ${song.artist} / ${song.album} · ${song.duration} s · ${song.bpm} BPM · ${song.lines.length} lines (${l.trackName} / ${l.artistName} / ${l.albumName})`);
