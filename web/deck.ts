// The list the players on the web page show: ThreeTunes' tune, the songs whose themes are on the page, and the reader's.
import type { Entry } from "../stage/demo.ts";
import { DEMO } from "../stage/demo.ts";
import type { Deck, Offer, Track } from "../stage/deck.ts";

export type Listed = Pick<Entry, "id" | "title" | "artist" | "duration">;
export const listOf = (songs: Listed[], yours: string): Track[] => [
  { id: "player", title: DEMO.title, artist: DEMO.artist, album: "", duration: DEMO.duration, themed: false },
  ...songs.map((e) => ({ id: e.id, title: e.title, artist: e.artist, album: "", duration: e.duration, themed: true })),
  { id: "yours", title: yours, artist: "", album: "", duration: 0, themed: false },
];
export const deckOf = (list: Track[], at: number, offer: Offer | null): Partial<Deck> => ({ list, at, offer, volume: 0.8, eq: [0.45, 0.35, 0.2, 0, -0.12, -0.15, 0, 0.18, 0.32, 0.4] });
