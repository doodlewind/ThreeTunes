// What the Mac app adds to the page it runs (the app evaluates this before the page): `AppHost.mac`, this Mac's songs,
// folder, coding agents and players (macos/App/Services.swift; the types are in app/services.ts), and `AppHost.panel`,
// the thing on the desktop (macos/App/Panel.swift; app/widget.ts). A browser has neither.
//
// open() answers once: the app's own code asks first and keeps what it got, so a theme cannot get it.
import type { Agent, Mac, MacFile, MacSong, Playing } from "../../app/services.ts";

type Bytes = ArrayBuffer | Uint8Array;
const g = globalThis as any;
const about: { panel: { size: number; pinned: boolean }; testing: boolean } = g.__boot.host;
const post = (message: object) => g.__androidPost(JSON.stringify(message));

// ---- This Mac

let claimed = false, next = 1, key = "";
const waiting = new Map<number, { ok(v: any): void; no(e: Error): void; event?(e: { event: string; value: any }): void }>();
const listeners: Record<string, Set<(v: any) => void>> = { now: new Set(), drop: new Set(), drag: new Set() };

function answer(e: any, data: ArrayBuffer | null) {
  if (e.event) {
    if (e.id) waiting.get(e.id)?.event?.(e);
    else for (const f of [...(listeners[e.event] ?? [])]) f(e.value);
    return;
  }
  const w = waiting.get(e.id);
  if (!w) return;
  waiting.delete(e.id);
  if (e.error !== undefined) w.no(new Error(e.error)); else w.ok(data ?? e.value);
}
const ask = <T>(op: string, args: object = {}, event?: (e: { event: string; value: any }) => void) => new Promise<T>((ok, no) => {
  const id = next++;
  waiting.set(id, { ok, no, event });
  post({ type: "mac", op, id, key, ...args });
});
/** Tells Swift to listen while somebody here does. */
const on = <T>(what: string, start: string, stop: string) => (f: (v: T) => void) => {
  const set = listeners[what];
  if (!set.size) void ask(start).catch(() => {});
  set.add(f);
  return () => { if (set.delete(f) && !set.size) void ask(stop).catch(() => {}); };
};
const base64 = (data: Bytes) => {
  const b = data instanceof Uint8Array ? data : new Uint8Array(data);
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
};

const mac: Mac = {
  agent: {
    status: () => ask<Agent[]>("agent.status"),
    async open(o) {
      const session = await ask<number>("agent.open", o);
      return {
        async say(message, onText, onLook) {
          let text = "";
          const parts = typeof message === "string" ? [{ type: "text", text: message }] : message;
          const r = await ask<any>("agent.say", { session, parts }, (e) => { if (e.event === "text") { text += e.value; onText?.(text); } else if (e.event === "look") onLook?.(e.value); });
          return { ...r, text: text || r.text };
        },
        close: () => void ask("agent.close", { session }).catch(() => {}),
      };
    },
  },
  music: {
    pick: () => ask<MacFile[]>("music.pick"), library: () => ask<MacFile[]>("music.library"), info: (file) => ask<MacSong>("music.info", { file }),
    read: (file) => ask<ArrayBuffer>("music.read", { file }), artwork: (file) => ask<ArrayBuffer | null>("music.artwork", { file }),
    onDrop: on<MacFile[]>("drop", "music.drop", "music.undrop"),
    onDrag: (f) => { listeners.drag.add(f); return () => void listeners.drag.delete(f); },
  },
  now: {
    watch: on<Playing | null>("now", "now.watch", "now.unwatch"), get: () => ask<Playing | null>("now.get"), toggle: () => ask<void>("now.toggle"),
    seek: (seconds) => ask<void>("now.seek", { seconds }), next: () => ask<void>("now.next"), previous: () => ask<void>("now.previous"),
  },
  files: {
    read: (path) => ask<string | null>("files.read", { path }), readBytes: (path) => ask<ArrayBuffer | null>("files.bytes", { path }),
    write: (path, data) => ask<void>("files.write", typeof data === "string" ? { path, text: data } : { path, base64: base64(data) }),
    list: (path = "") => ask("files.list", { path }), remove: (path) => ask<void>("files.remove", { path }), reveal: (path = "") => ask<void>("files.reveal", { path }),
  },
  async fetch(url) {
    let info: any;
    const body = await ask<ArrayBuffer | null>("fetch", { url }, (e) => { info = e.value; });
    return { status: info?.status, type: info?.type, body: body ?? new ArrayBuffer(0) };
  },
};

// ---- The panel

let { size, pinned } = about.panel, over = false, sent = "";
const hover = new Set<(over: boolean) => void>(), change = new Set<() => void>();
const panel = {
  /** Rows from the top left over the whole stage; what the numbers mean: macos/App/Panel.swift. */
  shape(cells: ArrayLike<number>, width: number, height: number) {
    let text = "";
    for (let i = 0; i < width * height; i++) text += cells[i];
    if (text === sent) return;
    sent = text;
    post({ type: "panel", op: "shape", width, height, cells: text });
  },
  get size() { return size; }, resize(k: number) { if (k > 0) post({ type: "panel", op: "resize", size: k }); },
  get pinned() { return pinned; }, pin(yes: boolean) { post({ type: "panel", op: "pin", pinned: !!yes }); },
  get hovered() { return over; },
  onHover(f: (over: boolean) => void) { hover.add(f); return () => void hover.delete(f); },
  onChange(f: () => void) { change.add(f); return () => void change.delete(f); },
  close() { post({ type: "panel", op: "close" }); },
};
function told(e: any) {
  if (e.event === "hover" && over !== e.value) { over = e.value; for (const f of [...hover]) f(over); }
  if (e.event === "state") { ({ size, pinned } = e.value); for (const f of [...change]) f(); }
}

const theirs = g.__androidEvent;
g.__androidEvent = (e: any, data: ArrayBuffer | null) => (e.type === "mac" ? answer(e, data) : e.type === "panel" ? told(e) : theirs(e, data));

g.AppHost = Object.freeze({
  panel: Object.freeze(panel),
  async open(): Promise<Mac> {
    if (claimed) throw new Error("Already open");
    claimed = true;
    key = await ask<string>("open");
    return mac;
  },
  /** In a test run (macos/App/Hooks.swift), what the page says of itself. */
  ...(about.testing ? { tell: (value: object) => post({ type: "state", value }) } : {}),
});
