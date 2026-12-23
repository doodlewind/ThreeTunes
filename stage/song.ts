// A song as the stage sees it: who made it, how long it is, and when each character of each line is sung.

export interface Char { c: string; start: number; end: number }
export interface Line { i: number; text: string; start: number; end: number; chars: Char[] }
export interface Section { index: number; start: number; end: number; energy: number; kind: "intro" | "verse" | "chorus" | "break" | "outro" }
export interface Song {
  id: string; title: string; artist: string; album: string; duration: number;
  /** when it is known from somewhere else than the recording */
  bpm?: number;
  /** the parts a theme was made with; without them the recording's, or a guess from the lines */
  parts?: Section[];
  lines: Line[];
}

const SMALL = /[ゃゅょぁぃぅぇぉゎャュョァィゥェォヮ]/;
const SILENT = /[\s　、。，．,.!！?？「」『』（）()…・〜～"“”'’\-—]/;
const HAN = /\p{Script=Han}/u;

/** How long a character takes to sing, in morae: a kana one, a kanji about two in Japanese and one in Chinese. */
function weights(text: string): number[] {
  const chars = [...text];
  const kana = /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text);
  return chars.map((c, i) => {
    if (SILENT.test(c) || SMALL.test(c)) return 0;
    if (HAN.test(c)) return kana ? 1.8 : 1;
    if (/\p{Script=Latin}/u.test(c)) return /[aeiouy]/i.test(c) && !/[aeiouy]/i.test(chars[i - 1] ?? "") ? 1 : 0.12;
    return 1;
  });
}

/** The slowest a mora is sung before the rest of the gap must be a pause (s). */
const SLOWEST = 0.34;

export interface Timed { text: string; start: number; end?: number; chars?: { c: string; start: number }[] }

/** Lines with a start each → lines whose characters are timed. `duration` bounds the last one. */
export function timeLines(raw: Timed[], duration: number): Line[] {
  const sorted = raw.filter((l) => Number.isFinite(l.start)).sort((a, b) => a.start - b.start);
  const out: Line[] = [];
  sorted.forEach((l, k) => {
    const text = l.text.replace(/\s+/g, " ").trim();
    if (!text) return; // an empty line only ends the one before it
    const next = sorted[k + 1]?.start ?? (duration || l.start + 6);
    const gap = Math.max(0.4, next - l.start);
    const w = weights(text), total = w.reduce((a, b) => a + b, 0) || 1;
    const sing = l.end ? Math.max(0.3, l.end - l.start) : Math.min(gap * 0.95, total * SLOWEST + 0.4);
    let at = 0;
    const chars = [...text].map((c, i) => {
      const start = l.start + (at / total) * sing;
      at += w[i];
      return { c, start, end: l.start + (at / total) * sing };
    });
    if (l.chars?.length) {
      // word-timed lyrics: each piece starts where the file says
      let i = 0;
      for (let p = 0; p < l.chars.length; p++) {
        const piece = [...l.chars[p].c], from = l.chars[p].start, to = l.chars[p + 1]?.start ?? l.start + sing;
        for (let j = 0; j < piece.length && i < chars.length; j++) {
          if (chars[i].c !== piece[j]) { if (/\s/.test(piece[j])) continue; while (i < chars.length && chars[i].c !== piece[j]) i++; if (i >= chars.length) break; }
          chars[i].start = from + ((to - from) * j) / piece.length;
          chars[i].end = from + ((to - from) * (j + 1)) / piece.length;
          i++;
        }
      }
    }
    out.push({ i: out.length, text, start: l.start, end: l.start + sing, chars });
  });
  return out;
}

const STAMP = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
const CREDIT = /^(作词|作詞|词|詞|作曲|曲|编曲|編曲|制作人|混音|母带|lyrics?|composer|arrange[rd]?|music|written|produced)\s*(by)?\s*[:：]/i;

/** LRC, with or without <mm:ss.xx> word times. `null` when the text has no times. */
export function parseLrc(text: string): Timed[] | null {
  const out: Timed[] = [];
  const seconds = (m: string, s: string, f?: string) => +m * 60 + +s + (f ? +f / 10 ** f.length : 0);
  let offset = 0;
  for (const row of text.replace(/\r/g, "").split("\n")) {
    const o = /^\[offset:\s*([+-]?\d+)\s*\]/i.exec(row);
    if (o) { offset = +o[1] / 1000; continue; }
    const starts = [...row.matchAll(STAMP)].map((m) => seconds(m[1], m[2], m[3]));
    if (!starts.length) continue;
    const body = row.replace(STAMP, "").trim();
    if (CREDIT.test(body)) continue;
    const words = [...body.matchAll(/<(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?>([^<]*)/g)].map((m) => ({ c: m[4], start: seconds(m[1], m[2], m[3]) }));
    const plain = body.replace(/<\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?>/g, "");
    for (const s of starts) out.push({ text: plain, start: Math.max(0, s - offset), ...(words.length && starts.length === 1 ? { chars: words.map((w) => ({ ...w, start: w.start - offset })) } : {}) });
  }
  return out.length ? out.sort((a, b) => a.start - b.start) : null;
}

/** Lyrics without times: spread over the singable part of the song by their length. Better than nothing, and said so. */
export function spreadLines(text: string, duration: number): Timed[] {
  const rows = text.replace(/\r/g, "").split("\n").map((s) => s.trim()).filter((s) => s && !/^\[.*\]$/.test(s));
  if (!rows.length || !duration) return [];
  const from = duration * 0.07, to = duration * 0.94;
  const w = rows.map((r) => 2 + weights(r).reduce((a, b) => a + b, 0)), total = w.reduce((a, b) => a + b, 0);
  let at = 0;
  return rows.map((r, i) => { const start = from + ((to - from) * at) / total; at += w[i]; return { text: r, start }; });
}

export const key = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, "");
