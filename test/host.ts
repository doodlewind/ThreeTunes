// A computer for the core, in memory: files, songs, a clock that only moves when a test says so, a web of a few pages,
// a stage that shows whatever it is told, and an agent that says what the test wrote down.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import type { Agent, Entry, FileFacts, Host, Said, Study } from "../core/host.ts";

const ROOT = new URL("..", import.meta.url).pathname;
export type SongFile = Partial<FileFacts> & { duration: number; hash?: string; /** themes' fingerprints it answers to: file → offset */ sounds?: Record<string, number> };
export const LONG = 240;

export class Fake implements Host {
  home = "/Users/me"; time = 1_700_000_000_000;
  disk = new Map<string, string>(); songs = new Map<string, SongFile>(); pages = new Map<string, string | { status: number; text: string }>();
  told: Record<string, any> = {}; windows: { name: string; about: string | null }[] = []; staged: any[] = []; asked: string[] = []; trash: string[] = [];
  player = { path: "", t: 0, playing: false, loop: 0 as number | undefined, volume: 1, eq: [] as number[] };
  agentsHere: Agent[] = [{ id: "claude", name: "Claude Code", installed: true, signedIn: true, get: "", signIn: "" }];
  /** what the agent answers, one after the other */
  lines: string[] = []; said: Said[][] = [];
  /** what the stage answers to a trial */
  trial: (m: any) => any = () => ({ errors: [], notes: [], shots: [{ t: 10, data: "QUJD" }] });
  /** which stage messages fail: piece → error */
  bad: Record<string, string> = {};
  app: { heard(m: any): void; sound(e: { t: number; playing: boolean; ended?: boolean }): void } | null = null;
  private timers: { at: number; f: () => void }[] = [];
  now = () => this.time;
  after = (s: number, f: () => void) => { const t = { at: this.time + s * 1000, f }; this.timers.push(t); return () => { this.timers = this.timers.filter((x) => x !== t); }; };
  /** Lets everything happen that is under way, and `seconds` go by. */
  async run(seconds = 0) {
    const end = this.time + seconds * 1000, still = () => new Promise((r) => setImmediate(r));
    for (;;) {
      for (let i = 0; i < 12; i++) await still();
      const next = this.timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      this.timers = this.timers.filter((t) => t !== next); this.time = Math.max(this.time, next.at); next.f();
    }
    this.time = end;
  }
  tell = (part: string, v: unknown) => { const x = JSON.parse(JSON.stringify(v)); if (part === "window") this.windows.push(x); else this.told[part] = x; };
  stage = (m: any) => {
    this.staged.push(m);
    const answer = (x: object) => setImmediate(() => this.app?.heard(x));
    if (m.op === "show") { const why = Object.entries(this.bad).find(([k]) => m.piece.includes(k))?.[1]; answer({ op: "shown", n: m.n, ok: !why, error: why }); }
    if (m.op === "try") answer({ op: "tried", n: m.n, tried: this.trial(m) });
    if (m.op === "portrait") answer({ op: "portrait", n: m.n, portrait: { data: "QUJD", box: [200, 80, 700, 480], name: "Night Road", note: "A road at night", palette: ["#112233"] } });
  };
  /** the last thing the stage was told to show */
  get shown() { return this.staged.filter((m) => m.op === "show").at(-1); }
  url = (p: string) => "file:" + p;
  private at(p: string) { return p.startsWith("app:") ? ROOT + p.slice(4) : p; }
  private under(p: string) { return p.replace(/\/$/, "") + "/"; }
  files: Host["files"] = {
    read: async (p) => this.disk.get(p) ?? (p.startsWith("app:") && existsSync(this.at(p)) ? readFileSync(this.at(p), "utf8") : null),
    write: async (p, t) => void this.disk.set(p, t), writeBytes: async (p, b) => void this.disk.set(p, "bytes:" + b),
    copy: async (a, b) => { const t = await this.files.read(a); if (t === null) throw new Error(`${a} is missing`); this.disk.set(b, t); },
    remove: async (p, trash) => { for (const k of [...this.disk.keys()]) if (k === p || k.startsWith(this.under(p))) { this.disk.delete(k); if (trash) this.trash.push(k); } },
    move: async (a, b) => { for (const [k, v] of [...this.disk]) if (k === a || k.startsWith(this.under(a))) { this.disk.delete(k); this.disk.set(b + k.slice(a.length), v); } },
    // (A Mac gives names with their accents apart, whatever they were written as.)
    list: async (p) => { const out = new Map<string, Entry>(); for (const [k, v] of this.disk) if (k.startsWith(this.under(p))) { const rest = k.slice(this.under(p).length), name = rest.split("/")[0]; out.set(name, { name: name.normalize("NFD"), folder: rest.includes("/"), bytes: v.length, changed: this.time }); } return [...out.values()]; },
  };
  private song(p: string) { const s = this.songs.get(p); if (!s) throw new Error("no such file"); return s; }
  music: Host["music"] = {
    find: async (l) => [...this.songs].filter(([p]) => l.some((x) => p === x || p.startsWith(this.under(x)))).map(([path, s]) => ({ path, bytes: 1000 + Math.round(s.duration), changed: 1 })),
    facts: async (path) => ({ path, ...this.song(path) }),
    hash: async (p) => this.song(p).hash ?? createHash("sha256").update(p).digest("hex"),
    extract: async (p, _, to) => void this.disk.set(to, "cover of " + p),
    study: async (p, _, out) => { const s = this.song(p); this.disk.set(out + ".table", "table"); this.disk.set(out + ".print", "print of " + p); return { bpm: 120, sections: [], energy: Array(60).fill(0.5) } satisfies Study & { x?: typeof s }; },
    compare: async (mine, theirs) => { const s = this.song(this.disk.get(mine)!.slice("print of ".length)), out: Record<string, number> = {}; for (const [id, l] of Object.entries(theirs)) for (const f of l) { const k = Object.keys(s.sounds ?? {}).find((x) => f.includes(x)); if (k) out[id] = s.sounds![k]; } return out; },
    picture: async () => "QUJD",
  };
  sound: Host["sound"] = {
    open: async (path, o) => { if (!path.startsWith("app:")) this.song(path); Object.assign(this.player, { path, t: o.at, playing: o.play, loop: o.loop }); this.beat(); return path.startsWith("app:") ? 55 : this.song(path).duration; },
    play: () => { this.player.playing = true; this.beat(); }, pause: () => { this.player.playing = false; this.beat(); }, seek: (t) => { this.player.t = t; this.beat(); },
    volume: (v) => { this.player.volume = v; }, equalise: (b, on) => { this.player.eq = on ? [...b] : []; }, close: () => { this.player.path = ""; this.player.playing = false; },
  };
  beat(ended = false) { this.app?.sound({ t: this.player.t, playing: this.player.playing && !ended, ended }); }
  web: Host["web"] = {
    text: async (url) => { this.asked.push(url); const p = this.pages.get(url); return p === undefined ? { status: 404, text: "" } : typeof p === "string" ? { status: 200, text: p } : p; },
    file: async (url, to) => { this.asked.push(url); const p = this.pages.get(url); if (typeof p !== "string") return { status: 404, type: "", bytes: 0, sha256: "" }; this.disk.set(to, p); return { status: 200, type: "image/jpeg", bytes: p.length, sha256: "" }; },
  };
  agents: Host["agents"] = {
    status: async () => this.agentsHere,
    open: async () => ({ say: async (parts, onText) => { this.said.push(parts); const text = this.lines.shift(); if (text === undefined) throw new Error("The agent has nothing more to say"); onText(text); return { text, limits: null }; }, close: () => {} }),
  };
}

/** A repository on the fake GitHub. */
export function publish(h: Fake, repo: string, sha: string, files: Record<string, string>, at = "HEAD") {
  h.pages.set(`https://api.github.com/repos/${repo}/commits/${at}`, JSON.stringify({ sha }));
  for (const [f, t] of Object.entries(files)) h.pages.set(`https://raw.githubusercontent.com/${repo}/${sha}/${f.split("/").map(encodeURIComponent).join("/")}`, t);
}
export const THEME = `export const about = { name: "Night Road", idea: "A road at night", palette: ["#112233"] };\nexport default async function ({ THREE }) { const scene = new THREE.Scene(); return { frame(m) {} }; }\n`;
export const manifest = (title: string, artist: string, more: any = {}, song: any = {}) => JSON.stringify({ name: `For ${title}`, version: "1.0", author: "Somebody", license: "CC-BY-4.0", entry: "theme.js", hosts: ["song-player"], ...more, song: { format: 1, title, artist, duration: LONG, times: "times.json", ...song } });
export const TIMES = JSON.stringify({ lines: [[10, 14], [15, 19], [60, 65]], parts: [{ kind: "intro", start: 0, end: 10, energy: 0.2 }, { kind: "verse", start: 10, end: 60, energy: 0.5 }, { kind: "chorus", start: 60, end: 240, energy: 0.9 }] });
