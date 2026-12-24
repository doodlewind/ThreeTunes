// A small music folder nobody owns, for trying the app: tones on the beat, with our own words beside them. One of the
// songs has the name and the times of an example, so that its theme comes on.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DEMO, standIn, type Entry } from "../../stage/demo.ts";
import type { Song } from "../../stage/song.ts";

const RATE = 16000, SCALE = [0, 3, 5, 7, 10, 12, 15, 17];
function wav(seconds: number, bpm: number, seed: number): Buffer {
  const n = Math.round(seconds * RATE), b = Buffer.alloc(44 + n * 2), beat = 60 / bpm;
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const t = i / RATE, k = Math.floor(t / beat), u = t - k * beat, h = Math.floor(t / (beat / 2)), v = t - (h * beat) / 2, loud = Math.floor(t / (beat * 32)) % 2 ? 1 : 0.6;
    const note = 220 * 2 ** (SCALE[(h * 5 + seed + (h >> 3)) % SCALE.length] / 12), kick = Math.sin(2 * Math.PI * (50 * u + 9 * (1 - Math.exp(-u * 30)))) * Math.exp(-u * 9);
    b.writeInt16LE(Math.round(32000 * Math.max(-1, Math.min(1, loud * (0.45 * kick + 0.22 * Math.sin(2 * Math.PI * note * t) * Math.exp(-v * 5) + 0.05 * Math.sin(2 * Math.PI * note * 3 * t) * Math.exp(-v * 12))))), 44 + i * 2);
  }
  return b;
}
const lrc = (s: Song) => s.lines.map((l) => { const m = Math.floor(l.start / 60), x = (l.start - m * 60).toFixed(2).padStart(5, "0"); return `[${String(m).padStart(2, "0")}:${x}]${l.text}`; }).join("\n");
export function music(folder: string, root: string) {
  mkdirSync(folder, { recursive: true });
  const read = (f: string) => JSON.parse(readFileSync(join(root, "themes/lemon", f), "utf8")), { song } = read("threert.json"), times = read("times.json");
  const lemon = { ...song, id: "lemon", lines: times.lines, parts: times.parts.map((p: any) => [p.kind, p.start, p.end, p.energy]) } as Entry;
  const put = (name: string, seconds: number, bpm: number, words?: Song) => { writeFileSync(join(folder, name + ".wav"), wav(seconds, bpm, name.length)); if (words) writeFileSync(join(folder, name + ".lrc"), lrc(words)); };
  put("Nora Vale - Paper Lighthouse", DEMO.duration, 92, DEMO);
  copyFileSync(join(root, "macos/icon.png"), join(folder, "Nora Vale - Paper Lighthouse.png"));
  put("米津玄師 - Lemon", lemon.duration, lemon.bpm, standIn(lemon));
  put("The Late Ferry - Window Seat", 41, 104);
  return folder;
}
