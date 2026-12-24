// What a sound file says about itself: title, artist, words, cover, ISRC, and which part of it is the sound. The hash of that
// part names the recording whatever is written into its tags later:
//
//   flac-md5:…   FLAC: the MD5 of the samples, which the file carries
//   sha256:…     MP3, M4A, WAV, AIFF: over the bytes of the sound alone, without tags (`ranges`)
//
// Pure: the caller reads the bytes and knows the old encodings of East Asian tags.
export interface Source {
  size: number;
  /** Fewer bytes at the end of the file. */
  read(at: number, n: number): Uint8Array;
  /** null: the bytes are not that ("utf-8", "utf-16le", "utf-16be", "shift_jis", "gb18030", "latin1") */
  text(bytes: Uint8Array, encoding: string): string | null;
}
export interface Part { at: number; length: number }
export interface Facts { kind: "flac" | "mp3" | "mp4" | "wav" | "aiff" | "other"; title?: string; artist?: string; album?: string; isrc?: string; lyrics?: string; bpm?: number; cover?: Part & { mime: string }; /** known without reading the sound */ audio?: string; /** what to hash */ ranges?: Part[] }

const ascii = (b: Uint8Array, at = 0, n = 4) => String.fromCharCode(...b.subarray(at, at + n));
const be = (b: Uint8Array, at: number, n = 4) => { let v = 0; for (let i = 0; i < n; i++) v = v * 256 + (b[at + i] ?? 0); return v; };
const le = (b: Uint8Array, at: number) => ((b[at + 3] ?? 0) * 2 ** 24) + ((b[at + 2] ?? 0) << 16 | (b[at + 1] ?? 0) << 8 | (b[at] ?? 0));
const safe = (b: Uint8Array, at: number) => (b[at] & 127) * 2 ** 21 + ((b[at + 1] & 127) << 14) + ((b[at + 2] & 127) << 7) + (b[at + 3] & 127);
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
const image = (b: Uint8Array) => (b[0] === 0x89 && b[1] === 0x50 ? "image/png" : b[0] === 0xff && b[1] === 0xd8 ? "image/jpeg" : ascii(b, 8) === "WEBP" ? "image/webp" : "");
export const isrcOf = (s: string | undefined) => { const x = s?.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^ISRC/, ""); return x && /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(x) ? x : undefined; };
const tidy = (s: string | null | undefined) => s?.replace(/\0+$/, "").replace(/^\ufeff/, "").split("\0")[0].trim() || undefined;

/** Tags that say "latin1" and are not: written on computers that meant Shift-JIS or GBK. */
export function guess(s: Source, b: Uint8Array): string | null {
  if (!b.some((x) => x > 127)) return s.text(b, "latin1");
  const utf = s.text(b, "utf-8");
  if (utf !== null) return utf;
  const high = b.reduce((n, x) => n + (x > 127 ? 1 : 0), 0), jis = s.text(b, "shift_jis"), gb = s.text(b, "gb18030");
  if (high < 2 || high < b.length * 0.25) return s.text(b, "latin1"); // "Beyoncé"
  const kana = (t: string | null) => (t ? [...t].filter((c) => /[ぁ-んァ-ヶー]/.test(c)).length : 0);
  if (jis !== null && kana(jis) > 0 && kana(jis) >= kana(gb)) return jis;
  return gb ?? jis ?? s.text(b, "latin1");
}

function flac(s: Source, from: number): Facts {
  const out: Facts = { kind: "flac" };
  for (let at = from + 4; at + 4 <= s.size; ) {
    const h = s.read(at, 4), type = h[0] & 127, size = be(h, 1, 3), body = at + 4;
    if (body + size > s.size) break;
    if (type === 0) { const md5 = hex(s.read(body + 18, 16)); if (/[1-9a-f]/.test(md5)) out.audio = "flac-md5:" + md5; }
    else if (type === 4) {
      const b = s.read(body, size); let p = 4 + le(b, 0); const n = le(b, p); p += 4;
      for (let i = 0; i < n && p + 4 <= b.length; i++) {
        const l = le(b, p), t = s.text(b.subarray(p + 4, p + 4 + l), "utf-8") ?? "", q = t.indexOf("="), k = t.slice(0, q).toLowerCase(), v = t.slice(q + 1).trim();
        p += 4 + l;
        if (!v) continue;
        if (k === "title" || k === "artist" || k === "album") out[k] ??= v;
        else if (k === "albumartist" || k === "album artist") out.artist ??= v;
        else if (k === "isrc") out.isrc ??= isrcOf(v);
        else if (k === "lyrics" || k === "unsyncedlyrics" || k === "syncedlyrics") out.lyrics = k === "syncedlyrics" ? v : out.lyrics ?? v;
        else if (k === "bpm") out.bpm = +v || undefined;
      }
    } else if (type === 6 && !out.cover) {
      const b = s.read(body, Math.min(size, 4096)), m = be(b, 4), d = be(b, 8 + m), at2 = 12 + m + d + 16, length = be(b, at2);
      if (at2 + 4 + length <= size) out.cover = { at: body + at2 + 4, length, mime: ascii(b, 8, m) };
    }
    at = body + size;
    if (h[0] & 128) break;
  }
  return out;
}

/** ID3v2.2 to 2.4 at `at`; where it ends, or `at`. */
function id3(s: Source, at: number, out: Facts): number {
  const h = s.read(at, 10);
  if (h.length < 10 || ascii(h, 0, 3) !== "ID3" || h[3] < 2 || h[3] > 4) return at;
  const v = h[3], size = safe(h, 6), end = at + 10 + size + (h[5] & 16 ? 10 : 0), whole = (h[5] & 128) !== 0 && v < 4;
  // (undoing "unsynchronisation" moves everything: then the cover's place in the file is not known)
  const undo = (b: Uint8Array) => { const o: number[] = []; for (let i = 0; i < b.length; i++) { o.push(b[i]); if (b[i] === 0xff && b[i + 1] === 0) i++; } return Uint8Array.from(o); };
  const body = whole ? undo(s.read(at + 10, Math.min(size, 8 << 20))) : null, get = (p: number, n: number) => (body ? body.subarray(p, p + n) : s.read(at + 10 + p, Math.min(n, size - p)));
  const total = body ? body.length : size, short = v === 2, head = short ? 6 : 10;
  let p = h[5] & 64 && !short ? (v === 4 ? safe(get(0, 4), 0) : be(get(0, 4), 0) + 4) : 0;
  const text = (b: Uint8Array): string | null => {
    const t = b.subarray(1);
    if (b[0] === 1) return s.text(t.subarray(t[0] === 0xff || t[0] === 0xfe ? 2 : 0), t[0] === 0xfe ? "utf-16be" : "utf-16le");
    return b[0] === 2 ? s.text(t, "utf-16be") : b[0] === 3 ? s.text(t, "utf-8") : guess(s, t.at(-1) === 0 ? t.subarray(0, t.length - 1) : t);
  };
  /** Behind a description that ends in a zero, one byte or two wide. */
  const past = (b: Uint8Array, i: number, wide: boolean) => { if (!wide) { while (i < b.length && b[i]) i++; return i + 1; } while (i + 1 < b.length && (b[i] || b[i + 1])) i += 2; return i + 2; };
  while (p + head <= total) {
    const f = get(p, head), id = ascii(f, 0, short ? 3 : 4), n = short ? be(f, 3, 3) : v === 4 ? safe(f, 4) : be(f, 4);
    if (!/^[A-Z0-9]+$/.test(id) || n <= 0 || p + head + n > total) break;
    const at2 = p + head, tag = ({ TT2: "TIT2", TP1: "TPE1", TAL: "TALB", TRC: "TSRC", TBP: "TBPM", ULT: "USLT", PIC: "APIC" } as Record<string, string>)[id] ?? id, plain = short || !(f[9] & (v === 4 ? 0x0f : 0xe0));
    if (plain && n < 1 << 20 && /^(TIT2|TPE1|TALB|TSRC|TBPM)$/.test(tag)) {
      const t = tidy(text(get(at2, n)));
      if (t) { if (tag === "TIT2") out.title ??= t; else if (tag === "TPE1") out.artist ??= t; else if (tag === "TALB") out.album ??= t; else if (tag === "TSRC") out.isrc ??= isrcOf(t); else out.bpm ??= +t || undefined; }
    } else if (plain && tag === "USLT" && n < 1 << 20 && !out.lyrics) {
      const b = get(at2, n), i = past(b, 4, b[0] === 1 || b[0] === 2);
      out.lyrics = text(Uint8Array.from([b[0], ...b.subarray(i)]))?.replace(/\0+$/, "").trim() || undefined;
    } else if (plain && tag === "APIC" && !out.cover && !body) {
      const b = get(at2, Math.min(n, 1024)), i = short ? 5 : past(b, 1, false) + 1, j = past(b, i, b[0] === 1 || b[0] === 2), mime = image(get(at2 + j, 12));
      if (mime) out.cover = { at: at + 10 + at2 + j, length: n - j, mime };
    }
    p = at2 + n;
  }
  return end;
}

function mp3(s: Source, from: number, out: Facts): Facts {
  let end = s.size;
  const old = s.read(s.size - 128, 128);
  if (s.size > 128 && ascii(old, 0, 3) === "TAG") {
    end -= 128;
    const field = (a: number, n: number) => { const b = old.subarray(a, a + n), z = b.indexOf(0); return tidy(guess(s, z < 0 ? b : b.subarray(0, z))); };
    out.title ??= field(3, 30); out.artist ??= field(33, 30); out.album ??= field(63, 30);
  }
  const ape = s.read(end - 32, 32);
  if (ascii(ape, 0, 8) === "APETAGEX") end -= le(ape, 12) + (ape[23] & 128 ? 32 : 0);
  return { ...out, kind: "mp3", ranges: [{ at: from, length: Math.max(0, end - from) }] };
}

/** The atoms from `at` to `end`. */
function* atoms(s: Source, at: number, end: number): Generator<{ type: string; at: number; end: number }> {
  while (at + 8 <= end) {
    const h = s.read(at, 16), n = be(h, 0), size = n === 1 ? be(h, 8, 8) : n === 0 ? end - at : n, head = n === 1 ? 16 : 8;
    if (size < head || at + size > end) return;
    yield { type: ascii(h, 4), at: at + head, end: at + size };
    at += size;
  }
}
function mp4(s: Source): Facts {
  const out: Facts = { kind: "mp4", ranges: [] };
  const find = (at: number, end: number, path: string[]): { at: number; end: number } | null => { for (const a of atoms(s, at, end)) if (a.type === path[0]) { const from = path[0] === "meta" ? a.at + 4 : a.at; return path.length === 1 ? { at: from, end: a.end } : find(from, a.end, path.slice(1)); } return null; };
  for (const a of atoms(s, 0, s.size)) if (a.type === "mdat") out.ranges!.push({ at: a.at, length: a.end - a.at });
  const list = find(0, s.size, ["moov", "udta", "meta", "ilst"]);
  if (!list) return out;
  const data = (a: { at: number; end: number }) => { for (const d of atoms(s, a.at, a.end)) if (d.type === "data") return { at: d.at + 8, length: d.end - d.at - 8 }; return null; };
  const say = (a: { at: number; end: number }) => { const d = data(a); return d && d.length < 1 << 20 ? s.text(s.read(d.at, d.length), "utf-8")?.trim() || undefined : undefined; };
  for (const a of atoms(s, list.at, list.end)) switch (a.type) {
    case "\xa9nam": out.title = say(a); break;
    case "\xa9ART": out.artist = say(a); break;
    case "aART": out.artist ??= say(a); break;
    case "\xa9alb": out.album = say(a); break;
    case "\xa9lyr": out.lyrics = say(a); break;
    case "tmpo": { const d = data(a); if (d) out.bpm = be(s.read(d.at, 2), 0, 2) || undefined; break; }
    // the iTunes Store's own: "SonyMusic:isrc:JPU901900001"
    case "xid ": out.isrc ??= isrcOf(/:isrc:(\w+)/i.exec(say(a) ?? "")?.[1]); break;
    case "covr": { const d = data(a); if (d) { const mime = image(s.read(d.at, 12)); if (mime) out.cover = { ...d, mime }; } break; }
    case "----": { let name = ""; for (const x of atoms(s, a.at, a.end)) if (x.type === "name") name = ascii(s.read(x.at + 4, Math.min(64, x.end - x.at - 4)), 0, 64); if (/^isrc/i.test(name)) out.isrc ??= isrcOf(say(a)); break; }
  }
  return out;
}

function chunks(s: Source, wav: boolean): Facts {
  const out: Facts = { kind: wav ? "wav" : "aiff", ranges: [] };
  for (let at = 12; at + 8 <= s.size; ) {
    const h = s.read(at, 8), id = ascii(h), n = Math.min(wav ? le(h, 4) : be(h, 4), s.size - at - 8), body = at + 8;
    if (id === (wav ? "data" : "SSND")) out.ranges!.push({ at: body, length: n });
    else if (/^id3 $/i.test(id)) id3(s, body, out);
    else if (id === "LIST" && ascii(s.read(body, 4)) === "INFO") for (let p = body + 4; p + 8 <= body + n; ) {
      const k = s.read(p, 8), l = le(k, 4), t = tidy(guess(s, s.read(p + 8, Math.min(l, 1 << 16)))), name = ascii(k);
      if (t) { if (name === "INAM") out.title ??= t; else if (name === "IART") out.artist ??= t; else if (name === "IPRD") out.album ??= t; else if (name === "ISRC") out.isrc ??= isrcOf(t); }
      p += 8 + l + (l & 1);
    }
    at = body + n + (n & 1);
  }
  return out;
}

export function readFacts(s: Source): Facts {
  const tags: Facts = { kind: "other" };
  let at = 0;
  // (some files have two)
  for (let next = id3(s, 0, tags); next > at; next = id3(s, at, tags)) at = next;
  const h = s.read(at, 12), kind = ascii(h);
  if (kind === "fLaC") return { ...tags, ...flac(s, at) };
  if (ascii(h, 4) === "ftyp") return mp4(s);
  if (kind === "RIFF" && ascii(h, 8) === "WAVE") return chunks(s, true);
  if (kind === "FORM" && /^AIF/.test(ascii(h, 8))) return chunks(s, false);
  // the zeros some programs leave between the tag and the first frame are not sound
  while (at < s.size && at < 1 << 24) { const b = s.read(at, 4096), i = b.findIndex((x) => x !== 0); if (i >= 0) { at += i; break; } at += b.length; }
  const f = s.read(at, 2);
  return f[0] === 0xff && (f[1] & 0xe0) === 0xe0 ? mp3(s, at, tags) : tags;
}

/** "Artist - Title.mp3", "01 Title.flac" … */
export function fromName(name: string): { title: string; artist: string } {
  const s = name.replace(/\.[^.]+$/, "").replace(/_/g, " ").replace(/^\s*\d{1,3}\s*[-.、)]?\s+(?=\S)/, "").trim(), p = s.split(/\s+[-–—]\s+/);
  return p.length > 1 ? { artist: p[0].trim(), title: p.slice(1).join(" - ").trim() } : { artist: "", title: s };
}
