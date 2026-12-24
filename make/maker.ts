// Makes a theme for one song: tells a coding agent about the song, has it find out more on the web, runs what it writes, hands
// back errors and pictures, and applies its corrections. It knows neither the app nor how the agent is reached: `Session` talks, `Bench` runs themes.
import type { Section, Song } from "../stage/song.ts";
import { lint } from "../stage/load.ts";

export type Part = { type: "text"; text: string } | { type: "image"; mime: string; data: string };
/** What the agent looks up while it answers: the words of a search, or the address of a page. */
export interface Look { kind: "search" | "page"; what: string }
export interface Session {
  /** One turn. `onText` gets the answer as it grows; the promise resolves to all of it. */
  say(parts: Part[], onText: (soFar: string) => void, onLook?: (l: Look) => void): Promise<string>;
}
export interface Shot { t: number; data: string }
export interface Tried { errors: string[]; notes: string[]; shots: Shot[] }
export interface Bench {
  /** Opens the theme, plays up to each time, and takes a picture there (JPEG, base64). */
  try(source: string, times: number[]): Promise<Tried>;
}
export interface Concept { name: string; idea: string; palette: string[] }
/** What the agent found out about the song before it thought of a theme. `searched`: how often it looked something up. */
export interface Findings { song: string; background: string; heart: string; sources: { title: string; url: string }[]; searched: number }
export interface Facts { song: Song; sections: Section[]; bpm: number; hasSound: boolean; energy?: number[]; cover?: { mime: string; data: string } | null; colors?: string[]; wish?: string }
export type Step = "researching" | "thinking" | "writing" | "trying" | "fixing" | "looking" | "done";
export interface Progress { step: Step; round: number; rounds: number; concept: Concept | null; findings: Findings | null; /** what it has looked up, the last one at the end */ looked: Look[]; says: string; code: string }

export class MakeError extends Error {
  readonly kind: "session" | "theme";
  constructor(message: string, kind: "session" | "theme") { super(message); this.kind = kind; }
}

const stamp = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0")}`;

/** What is asked of it first, and what then. tools/dev.ts knows the two by these words. */
export const RESEARCH = "First find out about this song, before you think of any picture. Search the web now, in the song's own language and in English, as the guide describes: what it was made for and where it is heard, what its makers said, what its words mean. Then answer with <findings> only, without a concept and without code.";
export const MAKE = "Now the player: the <concept>, then the module in <theme>. Build it on what you found out, not on what the title or the cover suggest.";
const AGAIN = "You have not searched the web, or the findings could not be read. Search now, at least three times, then answer with <findings> as the guide shows it. If the search does not work or finds nothing, say so in it.";

/** What the agent is told about the song. */
export function dossier(f: Facts): string {
  const { song } = f;
  const rows = [
    `Title: ${song.title}`, `Artist: ${song.artist || "unknown"}`, song.album && `Album: ${song.album}`,
    `Length: ${stamp(song.duration)} (${song.duration.toFixed(1)} s)`, f.bpm ? `Tempo: ${f.bpm.toFixed(1)} BPM` : "",
    f.hasSound ? "The recording is on this computer: m carries its real beats, spectrum and loudness." : "The recording plays in a streaming app: m only moves gently, and the sections below are guessed from the lyrics.",
    f.colors?.length ? `Colours of the cover (a hint, not an order): ${f.colors.join(" ")}` : "",
  ].filter(Boolean);
  const parts = f.sections.map((s) => `${s.start.toFixed(1)}–${s.end.toFixed(1)} ${s.kind} (energy ${s.energy.toFixed(2)})`).join("\n");
  const curve = f.energy?.length ? `\nLoudness, one figure every ${(song.duration / f.energy.length).toFixed(1)} s (0–9): ${f.energy.map((e) => Math.min(9, Math.round(e * 9))).join("")}\n` : "";
  const words = song.lines.length ? song.lines.map((l) => `[${l.start.toFixed(1)}–${l.end.toFixed(1)}] ${l.text}`).join("\n") : "(none found; the theme should do without words, or show the title large)";
  return `This is the song.

${rows.join("\n")}

Sections (seconds):
${parts}
${curve}
Lyrics with their times in seconds, so that you know what the song says and where (do not copy any of it into the module):
<lyrics>
${words}
</lyrics>
${f.wish?.trim() ? `\nThe listener asks for this, which counts more than anything above:\n<wish>\n${f.wish.trim()}\n</wish>\n` : ""}
Write to the listener in English, whatever language the song or the request is in.${f.cover ? " The cover is attached; what the song says counts more." : ""}`;
}

/** Moments worth looking at: the middle of a line in each kind of section, the opening, the last chorus, the end. */
export function moments(f: Pick<Facts, "song" | "sections">, n = 6): { t: number; what: string }[] {
  const { song, sections } = f, d = song.duration || 60;
  const mid = (s: Section) => {
    const ls = song.lines.filter((l) => l.start >= s.start - 0.5 && l.end <= s.end + 1), l = ls.reduce<(typeof ls)[number] | null>((a, b) => (!a || [...b.text].length > [...a.text].length ? b : a), null);
    return l ? l.start + (l.end - l.start) * 0.62 : s.start + (s.end - s.start) * 0.55;
  };
  const out: { t: number; what: string }[] = [];
  const add = (s: Section | undefined, what: string) => { if (!s) return; const t = Math.min(d - 1, Math.max(1, mid(s))); if (out.every((o) => Math.abs(o.t - t) > 4)) out.push({ t, what }); };
  const of = (k: Section["kind"]) => sections.filter((s) => s.kind === k);
  add(of("intro")[0], "intro"); add(of("verse")[0], "first verse"); add(of("chorus")[0], "first chorus"); add(of("break")[0], "break");
  if (sections.length > 3) add(of("verse").at(-1), "later verse"); add(of("chorus").at(-1), "last chorus"); add(of("outro")[0], "ending");
  for (let i = 1; out.length < n && i < 12; i++) { const t = (d * ((i * 5) % 12)) / 12, l = song.lines.find((x) => x.start <= t && x.end >= t); const at = l ? l.start + (l.end - l.start) * 0.6 : t; if (out.every((o) => Math.abs(o.t - at) > d / 14)) out.push({ t: at, what: "in between" }); }
  while (out.length > n) out.splice(out.findIndex((o) => o.what === "later verse" || o.what === "intro") >= 0 ? out.findIndex((o) => o.what === "later verse" || o.what === "intro") : 1, 1);
  return out.sort((a, b) => a.t - b.t);
}

/** When the thing stands there by itself: a line of the first verse, before anything has left it. */
export const calm = (f: Pick<Facts, "song" | "sections">): number => { const m = moments(f); return (m.find((x) => x.what === "first verse") ?? m.find((x) => x.what === "in between") ?? m[0])?.t ?? 5; };

const between = (s: string, tag: string): string | null => { const a = s.lastIndexOf(`<${tag}>`); if (a < 0) return null; const from = a + tag.length + 2, b = s.indexOf(`</${tag}>`, from); return b < 0 ? null : s.slice(from, b); };
const unfence = (s: string) => s.replace(/^\s*```[a-z]*\n/i, "").replace(/\n```\s*$/, "").trim() + "\n";

export function readConcept(answer: string): Concept | null {
  const raw = between(answer, "concept");
  if (!raw) return null;
  try { const c = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1)); return { name: String(c.name ?? ""), idea: String(c.idea ?? ""), palette: (Array.isArray(c.palette) ? c.palette : []).map(String).filter((x: string) => /^#[0-9a-f]{6}$/i.test(x)).slice(0, 6) }; } catch { return null; }
}

export function readFindings(answer: string, searched = 0): Findings | null {
  const raw = between(answer, "findings");
  if (!raw) return null;
  try {
    const f = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1)), text = (x: unknown) => String(x ?? "").trim().slice(0, 2000);
    const sources = (Array.isArray(f.sources) ? f.sources : []).map((s: any) => ({ title: text(s?.title).slice(0, 160), url: text(s?.url) })).filter((s: { url: string }) => /^https?:\/\/[^\s<>"]+$/.test(s.url)).slice(0, 10);
    return text(f.song) || text(f.background) ? { song: text(f.song), background: text(f.background), heart: text(f.heart), sources, searched } : null;
  } catch { return null; }
}
const recall = (f: Findings | null | undefined) => (f ? `\n\nWhat was found out about the song when the player was made:\n${[f.song, f.background, f.heart].filter(Boolean).join("\n")}` : "");

/** The new module, or why the answer does not give one. */
export function applyAnswer(current: string, answer: string): { source: string; wrong: string[]; changed: boolean } {
  const whole = between(answer, "theme");
  if (whole !== null) { const source = unfence(whole); return { source, wrong: [], changed: source !== current }; }
  if (/<theme>/.test(answer)) return { source: current, wrong: ["The answer stopped before </theme>: send the module again, shorter."], changed: false };
  let source = current;
  const wrong: string[] = [], edits = [...answer.matchAll(/<edit>\s*<old>([\s\S]*?)<\/old>\s*<new>([\s\S]*?)<\/new>\s*<\/edit>/g)];
  edits.forEach((e, k) => {
    const old = e[1].replace(/^\n/, "").replace(/\n[ \t]*$/, ""), fresh = e[2].replace(/^\n/, "").replace(/\n[ \t]*$/, "");
    if (!old.trim()) { wrong.push(`Edit ${k + 1}: <old> is empty.`); return; }
    const at = find(source, old);
    if (!at) wrong.push(`Edit ${k + 1}: its <old> text (“${old.trim().slice(0, 90)}…”) ${source.includes(old) ? "occurs more than once" : "is not in the module"}.`);
    else source = source.slice(0, at[0]) + fresh + source.slice(at[1]);
  });
  return { source, wrong, changed: source !== current };
}
/** Where `old` is, once; spaces at the ends of lines and their indentation may differ. */
function find(source: string, old: string): [number, number] | null {
  const i = source.indexOf(old);
  if (i >= 0) return source.indexOf(old, i + 1) < 0 ? [i, i + old.length] : null;
  const want = old.split("\n").map((l) => l.trim()).filter(Boolean), rows = source.split("\n");
  if (!want.length) return null;
  const starts: number[] = []; let n = 0;
  for (const r of rows) { starts.push(n); n += r.length + 1; }
  let hit: [number, number] | null = null;
  for (let a = 0; a < rows.length; a++) {
    if (rows[a].trim() !== want[0]) continue;
    let b = a, k = 0;
    while (b < rows.length && k < want.length) { const r = rows[b].trim(); if (r) { if (r !== want[k]) break; k++; } b++; }
    if (k === want.length) { if (hit) return null; hit = [starts[a], starts[b - 1] + rows[b - 1].length]; }
  }
  return hit;
}

export interface MakeOptions { looks?: number; fixes?: number; onProgress?(p: Progress): void; /** each version that runs */ onTheme?(source: string, tried: Tried): void }

export class Maker {
  private readonly state: Progress;
  private readonly session: Session; private readonly bench: Bench; private readonly facts: Facts; private readonly o: MakeOptions;
  constructor(session: Session, bench: Bench, facts: Facts, o: MakeOptions = {}) {
    this.session = session; this.bench = bench; this.facts = facts; this.o = o;
    this.state = { step: "researching", round: 0, rounds: o.looks ?? 2, concept: null, findings: null, looked: [], says: "", code: "" };
  }
  private report(p: Partial<Progress>) { Object.assign(this.state, p); this.o.onProgress?.({ ...this.state }); }

  private async say(parts: Part[], step: Step): Promise<string> {
    this.report({ step, says: "", code: "" });
    const answer = await this.session.say(parts, (s) => {
      const c = readConcept(s), a = s.indexOf("<theme>"), code = a >= 0 ? s.slice(a + 7) : s.includes("<edit>") ? s.slice(s.indexOf("<edit>")).replace(/<\/?(edit|old|new)>/g, "") : "";
      const says = s.replace(/<(concept|findings)>[\s\S]*?(<\/\1>|$)/g, "").split(/<(?:theme|edit|done)/)[0].trim();
      this.report({ step: code ? (step === "thinking" ? "writing" : step) : step, concept: c ?? this.state.concept, code: code.replace(/<\/theme>[\s\S]*$/, ""), says });
    }, (look) => this.report({ looked: [...this.state.looked, look] }));
    return answer;
  }

  /** What the song is about, looked up on the web. Asked for a second time if it was not; after that the words have to do. */
  private async research(): Promise<Findings | null> {
    const parts: Part[] = [{ type: "text", text: `${dossier(this.facts)}\n\n${RESEARCH}` }];
    if (this.facts.cover) parts.push({ type: "image", mime: this.facts.cover.mime, data: this.facts.cover.data });
    for (let k = 0; ; k++) {
      const answer = await this.say(k ? [{ type: "text", text: AGAIN }] : parts, "researching"), searched = this.state.looked.length, found = readFindings(answer, searched);
      if (k || (found && searched)) { this.report({ findings: found }); return found; }
    }
  }

  private shots(tried: Tried, at: { t: number; what: string }[], intro: string): Part[] {
    const parts: Part[] = [{ type: "text", text: intro }];
    for (const s of tried.shots) { const w = at.reduce((a, b) => (Math.abs(b.t - s.t) < Math.abs(a.t - s.t) ? b : a)); parts.push({ type: "text", text: `At ${s.t.toFixed(1)} s (${w.what}):` }, { type: "image", mime: "image/jpeg", data: s.data }); }
    return parts;
  }

  /** From nothing to a theme. */
  async make(): Promise<string> {
    await this.research();
    const answer = await this.say([{ type: "text", text: MAKE }], "thinking"), got = applyAnswer("", answer);
    if (!got.source) throw new MakeError(answer.trim().slice(0, 400) || "no theme came back", "theme");
    const at = moments(this.facts);
    let good = await this.untilItRuns(got.source, got.wrong, at);
    for (let r = 1; r <= (this.o.looks ?? 2); r++) {
      this.report({ round: r });
      const last = r === (this.o.looks ?? 2);
      const intro = r === 1 ? "It runs. These are screenshots of it at several moments of the song. Judge them strictly, then improve the theme." : `This is how it looks now.${last ? " This is the last round: fix what is still wrong, do not start anything new." : ""} Improve it, or answer <done/>.`;
      const better = await this.improve(good, this.shots(good.tried, at, intro + this.noted(good.tried)), at);
      if (!better) break;
      good = better;
    }
    this.report({ step: "done" });
    return good.source;
  }

  /** A change the listener asks for, on a theme that exists. */
  async change(source: string, wish: string, known?: Findings | null): Promise<string> {
    const at = moments(this.facts);
    this.report({ step: "looking" });
    const tried = await this.bench.try(source, at.map((x) => x.t));
    const head: Part[] = [{ type: "text", text: `${dossier({ ...this.facts, wish: undefined })}${recall(known)}\n\nThe player exists already. Its module:\n<theme>\n${source}</theme>` }];
    if (this.facts.cover) head.push({ type: "image", mime: this.facts.cover.mime, data: this.facts.cover.data });
    const parts = [...head, ...this.shots(tried, at, "How it looks:"), { type: "text", text: `The listener asks for this change:\n<wish>\n${wish}\n</wish>\nMake it, and leave the rest as it is.${this.noted(tried)}` } as Part];
    const got = await this.improve({ source, tried }, parts, at);
    if (!got) return source;
    let now = got;
    for (let r = 1; r < (this.o.looks ?? 2); r++) {
      this.report({ round: r });
      const next = await this.improve(now, this.shots(now.tried, at, `This is how it looks now. If the listener's wish is fulfilled, nothing broke and nothing is measured below, answer <done/>. Otherwise improve it.${this.noted(now.tried)}`), at);
      if (!next) break;
      now = next;
    }
    this.report({ step: "done" });
    return now.source;
  }

  private noted(t: Tried) { return t.notes.length ? `\nMeasured:\n${t.notes.map((n) => "- " + n).join("\n")}` : ""; }

  private async improve(good: { source: string; tried: Tried }, parts: Part[], at: { t: number; what: string }[]) {
    const answer = await this.say(parts, "looking"), next = applyAnswer(good.source, answer);
    if (!next.changed && !next.wrong.length) return null;
    try { return await this.untilItRuns(next.source, next.wrong, at); }
    catch (e) { if (e instanceof MakeError && e.kind === "theme") return null; throw e; }
  }

  private async untilItRuns(source: string, wrong: string[], at: { t: number; what: string }[]): Promise<{ source: string; tried: Tried }> {
    const fixes = this.o.fixes ?? 3;
    for (let k = 0; ; k++) {
      this.report({ step: "trying" });
      const errors = [...wrong, ...lint(source)];
      const tried = errors.length ? { errors, notes: [], shots: [] } : await this.bench.try(source, at.map((x) => x.t));
      if (!tried.errors.length) { this.o.onTheme?.(source, tried); return { source, tried }; }
      if (k >= fixes) throw new MakeError(tried.errors.join("\n"), "theme");
      const answer = await this.say([{ type: "text", text: `${wrong.length ? "Some of it could not be applied (the other edits were)." : "It does not run yet."} Errors:\n${tried.errors.slice(0, 6).join("\n\n")}\n\nCorrect it with edits against the module as it is now, or send the whole module again.` }], "fixing");
      ({ source, wrong } = applyAnswer(source, answer));
    }
  }
}
