// Which theme a song wears. In this order, and the first answer counts:
//
//   1. what the listener chose for this one song
//   2. their rules, from the top
//   3. by itself, as far as they allow it:
//        the same file (a hash of its sound), the same recording by its ISRC or its fingerprint,
//        and then the same song by title and artist, whatever recording it is
//
// Among themes that fit equally well: one made here, then the collections in the listener's order, then the examples.
import { titleKey } from "../stage/warp.ts";
import { key } from "../stage/song.ts";
import type { SongFacts } from "./format.ts";

/** A theme's id ("mine/…", "examples/yoru", "github:…"), "player" for the classic player, "player:quiet" for a certain one. */
export type Use = string;
export const FIELDS = ["title", "artist", "album", "file", "folder"] as const;
export type Field = typeof FIELDS[number];
/** Every condition named has to hold. */
export type When = Partial<Record<Field, { is: string } | { contains: string }>>;
export interface Rule { when: When; use: Use; off?: boolean }
export interface Matching {
  /** "same": only a theme for this very recording; "any": also for another recording of the song */
  automatic: "same" | "any" | "off";
  rules: Rule[];
  /** by song (core/library.ts songId) */
  songs: Record<string, Use>;
}
export const MATCHING: Matching = { automatic: "any", rules: [], songs: {} };

export interface Wanted { id: string; title: string; artist: string; album: string; duration: number; file: string; folder: string; isrc?: string; audio?: string; /** fingerprints that are the same recording: theme id → where the theme's clock begins in this file (s) */ prints?: Record<string, number> }
export interface Offered { id: string; /** smaller is asked first */ rank: number; song: SongFacts }
export type Why = "chosen" | "rule" | "file" | "isrc" | "print" | "name";
export interface Match { /** null: the player */ theme: string | null; player?: string; why: Why | null; rule?: number; /** the theme's 0:00 in this recording, when the fingerprint knows it */ offset?: number }

const plain = (s: string) => s.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
/** Text as people compare it: case, width and spacing do not count. */
export const holds = (c: { is: string } | { contains: string }, value: string) => ("is" in c ? plain(value) === plain(c.is) : !!plain(c.contains) && plain(value).includes(plain(c.contains)));
export const fits = (w: When, s: Wanted) => FIELDS.some((f) => w[f]) && FIELDS.every((f) => !w[f] || holds(w[f]!, s[f]));

const sameArtist = (artist: string, s: SongFacts) => { const a = key(artist); return !a || [s.artist, ...(s.also?.artists ?? [])].some((x) => { const b = key(x); return !!b && (a.includes(b) || b.includes(a)); }); };
const lengths = (s: SongFacts) => [s.duration, ...(s.recordings ?? []).map((r) => r.duration)];
const off = (d: number, s: SongFacts) => (d ? Math.min(...lengths(s).map((x) => Math.abs(x - d))) : 0);

/** The themes, found by what a song has. Made once for a set of them; a library of thousands asks it song by song. */
export class Themes {
  readonly all: Map<string, Offered>;
  private readonly audio = new Map<string, Offered[]>(); private readonly isrc = new Map<string, Offered[]>(); private readonly title = new Map<string, Offered[]>();
  constructor(list: Offered[]) {
    this.all = new Map(list.map((o) => [o.id, o]));
    const put = (m: Map<string, Offered[]>, k: string, o: Offered) => { const l = m.get(k); if (!l) m.set(k, [o]); else if (!l.includes(o)) l.push(o); };
    for (const o of list) {
      for (const r of o.song.recordings ?? []) for (const a of r.audio ?? []) put(this.audio, a, o);
      for (const i of o.song.isrc ?? []) put(this.isrc, i, o);
      for (const t of [o.song.title, ...(o.song.also?.titles ?? [])]) put(this.title, titleKey(t), o);
    }
  }
  /** A theme names the hash of a file about this long: worth reading the whole file for. */
  hashed(duration: number) { for (const o of this.all.values()) for (const r of o.song.recordings ?? []) if (Math.abs(r.duration - duration) < 1.5 && r.audio?.some((a) => a.startsWith("sha256:"))) return true; return false; }

  /** The ones that fit by themselves, the best first. */
  candidates(w: Wanted): { id: string; why: Why; offset?: number }[] {
    const got = new Map<string, { o: Offered; g: number; why: Why }>(), take = (o: Offered | undefined, g: number, why: Why) => { if (o && (got.get(o.id)?.g ?? 9) > g) got.set(o.id, { o, g, why }); };
    if (w.audio) this.audio.get(w.audio)?.forEach((o) => take(o, 0, "file"));
    for (const id of Object.keys(w.prints ?? {})) take(this.all.get(id), 1, "print");
    if (w.isrc) this.isrc.get(w.isrc)?.forEach((o) => { if (off(w.duration, o.song) < 4) take(o, 1, "isrc"); });
    // (a file that names no artist has to be as long as the song)
    for (const o of this.title.get(titleKey(w.title)) ?? []) if (key(w.artist) ? sameArtist(w.artist, o.song) : off(w.duration, o.song) < 8) take(o, 2, "name");
    return [...got.values()].sort((a, b) => a.g - b.g || a.o.rank - b.o.rank || off(w.duration, a.o.song) - off(w.duration, b.o.song))
      .map(({ o, why }) => ({ id: o.id, why, ...(w.prints && o.id in w.prints ? { offset: w.prints[o.id] } : {}) }));
  }
}

export function match(w: Wanted, themes: Themes, m: Matching): Match {
  const use = (u: Use, why: Why, rule?: number): Match | null => {
    const more = rule === undefined ? {} : { rule };
    if (u === "player") return { theme: null, why, ...more };
    if (u.startsWith("player:")) return { theme: null, player: u.slice(7), why, ...more };
    // (a theme that is gone: as if nobody had named it)
    return themes.all.has(u) ? { theme: u, why, ...more, ...(w.prints && u in w.prints ? { offset: w.prints[u] } : {}) } : null;
  };
  const own = m.songs[w.id], first = own && use(own, "chosen");
  if (first) return first;
  for (const [i, r] of m.rules.entries()) if (!r.off && fits(r.when, w)) { const u = use(r.use, "rule", i); if (u) return u; }
  if (m.automatic !== "off") {
    const c = themes.candidates(w).find((x) => m.automatic === "any" || x.why !== "name");
    if (c) return { theme: c.id, why: c.why, ...(c.offset === undefined ? {} : { offset: c.offset }) };
  }
  return { theme: null, why: null };
}

/** Rules as somebody may have typed them into settings.json: what cannot be read is left out and named. */
export function readMatching(raw: any): { matching: Matching; problems: string[] } {
  const problems: string[] = [], m: Matching = { automatic: "any", rules: [], songs: {} };
  if (raw === undefined) return { matching: m, problems };
  if (!raw || typeof raw !== "object") return { matching: m, problems: ["matching must be an object"] };
  if (raw.automatic !== undefined) { if (["same", "any", "off"].includes(raw.automatic)) m.automatic = raw.automatic; else problems.push(`matching.automatic must be "same", "any" or "off"`); }
  if (Array.isArray(raw.rules)) raw.rules.forEach((r: any, i: number) => {
    const when: When = {};
    for (const [f, c] of Object.entries(r?.when ?? {}) as [Field, any][]) {
      const how = c && typeof c === "object" ? (["is", "contains"] as const).find((k) => typeof c[k] === "string" && c[k].trim()) : undefined;
      if (!FIELDS.includes(f) || !how) { problems.push(`matching.rules[${i}].when.${f}: the fields are ${FIELDS.join(", ")}, each with "is" or "contains"`); return; }
      when[f] = { [how]: c[how] } as any;
    }
    if (!Object.keys(when).length || typeof r?.use !== "string" || !r.use) { problems.push(`matching.rules[${i}] needs when and use`); return; }
    m.rules.push({ when, use: r.use, ...(r.off === true ? { off: true } : {}) });
  });
  else if (raw.rules !== undefined) problems.push("matching.rules must be a list");
  for (const [k, v] of Object.entries(raw.songs ?? {})) if (typeof v === "string" && v) m.songs[k] = v;
  return { matching: m, problems };
}
