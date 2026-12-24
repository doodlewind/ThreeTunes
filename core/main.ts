// The core in the app: macos/App/Core.swift runs this script in a JavaScriptCore context of its own, without a page, and
// gives it `native`. Swift calls the functions of `core`.
import { App } from "./app.ts";
import { errorText } from "../stage/load.ts";
import type { AgentId, Host, Limits, Look, Said } from "./host.ts";

declare const native: {
  home: string;
  call(name: string, args: string, done: (error: string | null, value: string | null) => void): void;
  send(name: string, args: string): void;
  url(path: string): string;
};
const send = (name: string, args: object = {}) => native.send(name, JSON.stringify(args));
const call = <T,>(name: string, args: object = {}) => new Promise<T>((done, stop) => native.call(name, JSON.stringify(args), (error, value) => (error === null ? done(value === null ? (null as T) : JSON.parse(value)) : stop(new Error(error)))));

const show = (a: unknown[]) => a.map((x) => (x instanceof Error ? errorText(x) : typeof x === "string" ? x : JSON.stringify(x))).join(" ");
(globalThis as any).console = Object.fromEntries(["log", "info", "debug", "warn", "error"].map((level) => [level, (...a: unknown[]) => send("log", { level, text: show(a) })]));

let next = 1;
const timers = new Map<number, () => void>(), talks = new Map<number, { text(s: string): void; look?(l: Look): void }>();
const host: Host = {
  home: native.home, now: () => Date.now(), url: (path) => native.url(path),
  after(seconds, f) { const id = next++; timers.set(id, f); send("after", { id, seconds }); return () => { timers.delete(id); }; },
  tell: (part, value) => send("tell", { part, value }), stage: (message) => send("stage", message),
  files: {
    read: (path) => call("files.read", { path }), write: (path, text) => call("files.write", { path, text }), writeBytes: (path, base64) => call("files.write", { path, base64 }), copy: (from, to) => call("files.copy", { from, to }),
    remove: (path, trash) => call("files.remove", { path, trash: !!trash }), move: (from, to) => call("files.move", { from, to }), list: (path) => call("files.list", { path }),
  },
  music: {
    find: (paths) => call("music.find", { paths }), facts: (path) => call("music.facts", { path }), hash: (path, ranges) => call("music.hash", { path, ranges }), extract: (path, part, to) => call("music.extract", { path, part, to }),
    study: (path, lines, out) => call("music.study", { path, lines, out }), compare: (mine, theirs) => call("music.compare", { mine, theirs }), picture: (path, most) => call("music.picture", { path, most }),
  },
  sound: {
    open: (path, o) => call("sound.open", { path, ...o }), play: () => send("sound.play"), pause: () => send("sound.pause"), seek: (t) => send("sound.seek", { t }), volume: (value) => send("sound.volume", { value }), equalise: (bands, on) => send("sound.equalise", { bands, on }), close: () => send("sound.close"),
  },
  web: { text: (url) => call("web.text", { url }), file: (url, to, most) => call("web.file", { url, to, most }) },
  agents: {
    status: () => call("agents.status"),
    async open(o: { with: AgentId; system: string; model?: string; effort?: string }) {
      const id = await call<number>("agents.open", o);
      return {
        async say(parts: Said[], onText, onLook) { talks.set(id, { text: onText, look: onLook }); try { return await call<{ text: string; limits: Limits | null }>("agents.say", { id, parts }); } finally { talks.delete(id); } },
        close: () => send("agents.close", { id }),
      };
    },
  },
};
const app = new App(host);

(globalThis as any).core = {
  open: () => { app.open().catch((e) => console.error(e)); },
  fire: (id: number) => { const f = timers.get(id); timers.delete(id); f?.(); },
  act: (name: string, args: string) => app.act(name, JSON.parse(args)),
  heard: (message: string) => app.heard(JSON.parse(message)),
  sound: (t: number, playing: boolean, ended: boolean) => app.sound({ t, playing, ended }),
  said: (id: number, kind: "text" | "look", value: string) => { const t = talks.get(id); if (kind === "text") t?.text(value); else t?.look?.(JSON.parse(value)); },
  /** for checks */
  state: (part: string) => JSON.stringify(app.state(part) ?? null),
};
