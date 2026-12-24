// What the app knows of a sound file, for the tools: the same readers (songs/file.ts, core/worker.ts) on Node. macOS decodes.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { fromName, readFacts, type Facts, type Source } from "../songs/file.ts";

export interface Sound extends Facts { path: string; title: string; artist: string; duration: number; audio?: string }
const decoders: Record<string, TextDecoder> = Object.fromEntries(["utf-8", "utf-16le", "utf-16be", "shift_jis", "gb18030", "latin1"].map((e) => [e, new TextDecoder(e, { fatal: true })]));
export const source = (d: Uint8Array): Source => ({ size: d.length, read: (at, n) => d.subarray(Math.max(0, at), Math.min(d.length, at + n)), text: (b, e) => { try { return decoders[e].decode(b); } catch { return null; } } });

export function facts(path: string): Sound {
  const d = readFileSync(path), f = readFacts(source(d)), name = fromName(basename(path)), seconds = +(execFileSync("afinfo", ["-b", path], { encoding: "utf8" }).match(/([\d.]+) sec/)?.[1] ?? 0);
  const lrc = path.replace(/\.[^.]+$/, ".lrc");
  let audio = f.audio;
  if (!audio && f.ranges?.length) { const h = createHash("sha256"); for (const r of f.ranges) h.update(d.subarray(r.at, r.at + r.length)); audio = "sha256:" + h.digest("hex"); }
  return { ...f, path, title: f.title ?? name.title, artist: f.artist ?? (f.title ? "" : name.artist), duration: Math.round(seconds * 1000) / 1000, audio, ...(existsSync(lrc) ? { lyrics: readFileSync(lrc, "utf8") } : {}) };
}
/** The samples, two channels at 44.1 kHz. */
export function decode(path: string): { channels: Float32Array[]; rate: number } {
  const dir = mkdtempSync(join(tmpdir(), "sound-")), wav = join(dir, "a.wav");
  try {
    execFileSync("afconvert", ["-f", "WAVE", "-d", "LEF32@44100", path, wav], { stdio: ["ignore", "ignore", "pipe"] });
    const d = readFileSync(wav);
    let at = 12, n = 1;
    while (d.toString("latin1", at, at + 4) !== "data") { if (d.toString("latin1", at, at + 4) === "fmt ") n = d.readUInt16LE(at + 10); at += 8 + d.readUInt32LE(at + 4); }
    const length = Math.floor(Math.min(d.readUInt32LE(at + 4), d.length - at - 8) / 4 / n), all = new Float32Array(d.buffer.slice(d.byteOffset + at + 8, d.byteOffset + at + 8 + length * n * 4));
    return { rate: 44100, channels: Array.from({ length: Math.min(2, n) }, (_, c) => { const o = new Float32Array(length); for (let i = 0; i < length; i++) o[i] = all[i * n + c]; return o; }) };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
