// What the app says in sentences. The labels of the windows stand in the windows (macos/App).
import app from "../app.json" with { type: "json" };
import type { Making } from "./making.ts";
import type { Match } from "../songs/match.ts";

export const NAME: string = app.name;
export const T = {
  nothing: "Nothing to play yet", addSongs: "Add songs", ownTune: "Our own tune. Next shows what songs can wear",
  noTheme: "This song has no theme of its own yet", makeOne: "Make one", hasTheme: (n: string) => `“${n}” is made for this song`, putOn: "Put it on",
  noAgent: "A theme is made by Claude Code, Codex or Antigravity; none is on this Mac", signIn: (n: string) => `Sign in to ${n} to make a theme for this song`, how: "How",
  forOther: (t: string, s: string) => `“${t}”: ${s}`, watch: "Watch", failed: "The theme did not work out", why: "Why", finished: (t: string) => `“${t}” has a theme of its own now`,
  broke: "This theme stopped with an error", repair: "Let it be repaired", crashed: `${NAME} stopped while it showed this theme`,
  gone: "This song's file is not where it was", cannot: "This file cannot be played here", locked: "Sold with a lock on it; it cannot be played here",
  wordsTimed: (n: number) => `${n} lines of lyrics, timed`, wordsPlain: (n: number) => `${n} lines of lyrics, times estimated`, wordsNone: "No lyrics found; an .lrc beside the song would help",
};

const site = (url: string) => { const m = /^https?:\/\/(?:www\.)?([^/]+)/.exec(url); return m ? m[1] : url; };
export function stepOf(m: Making): string {
  const p = m.progress, who = m.order.agent.name;
  if (!p || p.step === "researching") { const l = p?.looked.at(-1); return !l ? `${who} is reading up on the song…` : l.kind === "search" ? `Searching: ${l.what}` : `Reading ${site(l.what)}`; }
  if (p.step === "thinking") return `${who} is imagining it…`;
  if (p.step === "writing") return `${who} is writing it · ${m.lines} lines`;
  if (p.step === "fixing") return `${who} is repairing it…`;
  if (p.step === "looking") return p.code ? `${who} is improving it · ${p.round}/${p.rounds}` : `${who} is looking at pictures of it · ${Math.max(1, p.round)}/${p.rounds}`;
  return "Playing it through…";
}
export const whyOf = (m: Match): string => m.why === null ? "" : { chosen: "You chose it", rule: `Rule ${(m.rule ?? 0) + 1}`, file: "The same file", isrc: "The same recording (ISRC)", print: "The same recording (by its sound)", name: "Title and artist" }[m.why];
