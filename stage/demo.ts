// The song that comes with Orgel: a small tune for a music box, written for it (tools/tune.ts plays it into
// assets/tune.m4a). Tune and words are our own, so every theme can be shown without anyone else's recording.
import { timeLines, type Section, type Song } from "./song.ts";

export const BPM = 92;
export const BAR = (60 / BPM) * 4;
export const BARS = 21;
export const WORDS = ["夜の終わりに君を待つ", "青い窓に星が降る", "言葉にできない想いを", "小さな紙に描いてみた", "走り出した風の中で", "声がまだ聞こえている", "遠い海を渡って", "朝が君に届くように"];

export const DEMO: Song = {
  id: "demo", title: "夜明けの便り", artist: "Orgel", album: "", duration: Math.round(BARS * BAR * 100) / 100,
  lines: timeLines(WORDS.map((text, i) => ({ text, start: (2 + i * 2) * BAR + 0.02, end: (2 + i * 2) * BAR + BAR * 1.55 })), BARS * BAR),
};

/** More of our own words, for showing a theme to someone who has not brought its song. */
export const MORE = ["窓", "手紙", "雨の音", "まだ眠れない", "灯りをひとつ", "海まで歩こう", "白い息がほどけて", "名前を呼んでみる", "知らない駅で降りた", "鞄の底の古い地図", "屋根の上を渡る風", "きみの靴音が近づく", "忘れものを取りに帰る", "少しだけ遠回りをして", "鉛筆で描いた小さな月", "話の続きはまた明日にしよう", "ポケットの中で鍵が鳴っている", "雪がやんだら会いに行くと決めた"];

export interface Entry {
  id: string; title: string; artist: string; titles: string[]; artists: string[];
  duration: number; bpm: number; lines: [number, number][]; parts: [Section["kind"], number, number, number][];
  /** where the theme shows itself best (s) */
  best: number;
  /** the part of the stage it stands on (px from the top left: x0, y0, x1, y1) */
  box: [number, number, number, number];
}

/** A song with the times of the real one and none of its words. */
export function standIn(e: Pick<Entry, "id" | "title" | "artist" | "duration" | "bpm" | "lines" | "parts">): Song {
  const all = [...WORDS, ...MORE].sort((a, b) => a.length - b.length), used: string[] = [];
  const rows = e.lines.map(([start, end]) => {
    const want = Math.max(2, Math.min(16, (end - start) / 0.3));
    const text = all.filter((w) => !used.includes(w)).reduce((a, b) => (Math.abs(b.length - want) < Math.abs(a.length - want) ? b : a));
    used.push(text); if (used.length > 9) used.shift();
    return { text, start, end };
  });
  return { id: e.id, title: e.title, artist: e.artist, album: "", duration: e.duration, bpm: e.bpm, lines: timeLines(rows, e.duration), parts: e.parts.map(([kind, start, end, energy], index) => ({ index, kind, start, end, energy })) };
}

/** The room shows a theme from 3 s before its best moment to 9 s after it, and many a thing moves in that time. Take
 *  a portrait at each of these moments, the best one last. */
export const around = (best: number, duration: number) => [best - 3, best + 3, best + 6, best + 9, best].map((t) => Math.max(0, Math.min(duration, t)));
