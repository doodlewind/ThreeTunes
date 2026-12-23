// What a player knows beyond the song that plays: the queue, the knobs, and the app's offer to make a theme. The app
// fills it in; a player (a theme with `about.player`) draws it and says where its buttons are. The author's side of
// this file is assets/players.md; keep the two together.

export interface Track {
  id: string; title: string; artist: string; album: string; duration: number;
  /** a theme of its own is installed: the player gives way to it when this song comes */
  themed: boolean;
}
/** One line from the app to the listener, with at most one button: how this song gets its theme, or why it cannot. */
export interface Offer { text: string; action: string | null; /** 0..1 while a theme is being made */ progress: number | null }
export type Repeat = "off" | "all" | "one";

/** The middles of the equaliser's bands. */
export const HERTZ = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];

export class Deck {
  list: Track[] = [];
  /** the one that plays; -1: nothing is loaded */
  at = -1;
  /** the first row the list shows, in rows, not always whole: it glides */
  scroll = 0;
  /** where the sound is: here, or in an app that is only followed (its list and equaliser are not ours) */
  source: "here" | "Spotify" | "Music" = "here";
  shuffle = false; repeat: Repeat = "all";
  volume = 0.9; muted = false;
  /** -1..1 for each of HERTZ (12 dB); `eqOn`: whether it is in the way of the sound */
  eq: number[] = HERTZ.map(() => 0); eqOn = true;
  pinned = false;
  offer: Offer | null = null;
  /** Grows whenever something a player prints has changed (songs, names, offer), so that it draws its canvases again only then. */
  version = 0;
  get track(): Track | null { return this.list[this.at] ?? null; }
  touch() { this.version++; }
}

export type Area = { x: number; y: number; r: number } | { x: number; y: number; w: number; h: number };
export type Order = "play" | "stop" | "prev" | "next" | "shuffle" | "repeat" | "mute" | "eq" | "songs" | "themes" | "offer" | "pin" | "size" | "close";
export type Button = Area & { do: Order | (() => void); /** what `m.hover` and `m.press` say; the order's name when left out */ name?: string };
/** `value`: "volume", or "eq0" … "eq9"; from: nothing, to: everything */
export interface Slider { value: string; from: [number, number]; to: [number, number]; reach?: number }
/** The list: its middle, its size, and how high one row is. The first row begins at the top edge. */
export interface Rows { x: number; y: number; w: number; h: number; row: number }

/** What the app does when a control is used. */
export interface Host { order(o: Order): void; seek(p: number): void; slide(value: string, x: number): void; pick(row: number): void }

export const inside = (a: Area, x: number, y: number, least = 0) => "r" in a ? Math.hypot(x - a.x, y - a.y) <= Math.max(least, a.r) : Math.abs(x - a.x) <= a.w / 2 && Math.abs(y - a.y) <= a.h / 2;
/** How far along a line a point is, 0..1; null when it is further than `reach` from it. */
export function between(from: [number, number], to: [number, number], x: number, y: number, reach: number): number | null {
  const dx = to[0] - from[0], dy = to[1] - from[1], c = Math.min(1, Math.max(0, ((x - from[0]) * dx + (y - from[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - from[0] - dx * c, y - from[1] - dy * c) > reach ? null : c;
}

/** Orgel's own list, for showing a player to someone who has not brought songs. No real songs in it. */
export const DEMO_LIST: Track[] = ([
  ["夜明けの便り", "Orgel", 55, true], ["Window Seat", "The Late Ferry", 214], ["青い自転車", "みなと写真館", 247, true], ["Paper Lighthouse", "Nora Vale", 189],
  ["屋上の温度", "午前三時の会", 263], ["Slow Elevator", "Kite & Harbour", 231], ["雨のち、地下鉄", "みなと写真館", 278], ["Second Cup", "Nora Vale", 176],
  ["遠い街の天気", "白線", 302, true], ["Postcards from the Moon", "The Late Ferry", 245], ["鍵のかからない部屋", "午前三時の会", 219], ["Last Tram Home", "Kite & Harbour", 254],
] as [string, string, number, boolean?][]).map(([title, artist, duration, themed], i) => ({ id: "demo" + i, title, artist, album: "", duration, themed: !!themed }));
/** The list at a moment in which everything on a player is in use: for its picture, and for the room. */
export const demoDeck = (): Deck => Object.assign(new Deck(), { list: DEMO_LIST, at: 6, shuffle: true, volume: 0.55, eq: [0.7, 0.55, 0.3, 0, -0.2, -0.25, 0, 0.25, 0.5, 0.6] });
