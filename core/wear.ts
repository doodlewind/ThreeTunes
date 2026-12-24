// A theme for the recording that plays: its song in the theme's times, with the listener's own words.
import type { SongFacts, Times } from "../songs/format.ts";
import { standIn } from "../stage/demo.ts";
import type { Section, Song } from "../stage/song.ts";
import { fit, Warp } from "../stage/warp.ts";
import type { Known } from "./known.ts";

/** What the stage opens: `clock`: pairs of (time in the recording, time in the theme) when they differ. */
export interface Worn { song: Song; clock: [number, number][] | null }
const partsOf = (t: Times): Section[] => t.parts.map((p, index) => ({ index, ...p }));

export function wear(theme: { id: string; song: SongFacts; times: Times }, s: { title: string; artist: string; album: string; duration: number }, k: Known | null, offset?: number): Worn {
  const t = theme.times, parts = partsOf(t), bpm = theme.song.bpm ?? k?.study?.bpm;
  const mine: Song = { id: theme.id, title: s.title, artist: s.artist, album: s.album, duration: s.duration || theme.song.duration, lines: k?.words.lines ?? [], bpm, parts };
  if (offset !== undefined) {
    // the same recording: only its beginning lies elsewhere
    if (Math.abs(offset) < 0.03 && Math.abs(mine.duration - theme.song.duration) < 1.5) return { song: mine, clock: null };
    const clock = new Warp([[Math.max(0, offset), Math.max(0, -offset)], [Math.max(0, offset) + 60, Math.max(0, -offset) + 60]]), f = (x: number) => clock.to(x);
    return { song: { ...mine, duration: theme.song.duration, lines: mine.lines.map((l) => ({ ...l, start: f(l.start), end: f(l.end), chars: l.chars.map((c) => ({ c: c.c, start: f(c.start), end: f(c.end) })) })) }, clock: clock.points };
  }
  const f = fit(mine, { duration: theme.song.duration, lines: t.lines });
  return { song: { ...f.song, id: theme.id, bpm, parts }, clock: f.clock?.points ?? null };
}

/** The theme with the app's own words, for somebody who does not have its song. */
export const shown = (theme: { id: string; song: SongFacts; times: Times }): Song =>
  standIn({ id: theme.id, title: theme.song.title, artist: theme.song.artist, duration: theme.song.duration, bpm: theme.song.bpm ?? 0, lines: theme.times.lines, parts: theme.times.parts.map((p) => [p.kind, p.start, p.end, p.energy]) });
