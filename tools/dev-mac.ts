// The Mac app's services for a browser (app/services.ts), answered by tools/dev.ts.
const call = async (op: string, a: object = {}) => { const r = await fetch("/", { method: "POST", body: JSON.stringify({ op, ...a }) }); if (!r.ok) throw new Error(await r.text()); return r; };
const json = (op: string, a?: object) => call(op, a).then((r) => r.json()), bytes = (op: string, a?: object) => call(op, a).then(async (r) => (r.headers.get("content-type") === "application/json" ? null : r.arrayBuffer()));
const b64 = (d: ArrayBuffer | Uint8Array) => { const u = d instanceof Uint8Array ? d : new Uint8Array(d); let s = ""; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
const drops = new Set<(l: any[]) => void>();
(globalThis as any).devDrop = async () => { const l = await json("music.library"); drops.forEach((f) => f(l)); };
const hears = new Set<(p: any) => void>();
(globalThis as any).devHear = (p: any) => hears.forEach((f) => f(p));
(globalThis as any).AppHost = { open: async () => ({
  agent: { status: () => json("agent.status"), async open(o: any) { const session = await json("agent.open", o); return {
    close: () => void json("agent.close", { session }),
    async say(parts: any, onText?: (s: string) => void, onLook?: (l: any) => void) {
      const r = await call("agent.say", { session, parts }), reader = r.body!.getReader(), dec = new TextDecoder(); let rest = "", text = "";
      for (;;) { const { done, value } = await reader.read(); if (done) break; rest += dec.decode(value, { stream: true }); const rows = rest.split("\n"); rest = rows.pop()!; for (const x of rows) if (x) { const p = JSON.parse(x); if (p.look) onLook?.(p.look); else { text += p.text; onText?.(text); } } }
      if (!rest) throw new Error("the answer broke off"); return JSON.parse(rest).done;
    } }; } },
  music: { pick: () => json("music.pick"), library: () => json("music.library"), info: (file: string) => json("music.info", { file }), read: (file: string) => bytes("music.read", { file }), artwork: (file: string) => bytes("music.artwork", { file }), onDrop: (f: any) => { drops.add(f); return () => drops.delete(f); }, onDrag: () => () => {} },
  now: { watch(f: any) { hears.add(f); return () => hears.delete(f); }, get: () => json("now.get"), toggle: () => json("now.toggle"), seek: (seconds: number) => json("now.seek", { seconds }), next: () => json("now.next"), previous: () => json("now.previous") },
  files: { read: (path: string) => json("files.read", { path }), readBytes: (path: string) => bytes("files.bytes", { path }), write: (path: string, d: any) => json("files.write", typeof d === "string" ? { path, text: d } : { path, base64: b64(d) }), list: (path?: string) => json("files.list", { path }), remove: (path: string) => json("files.remove", { path }), reveal: (path?: string) => json("files.reveal", { path }) },
  fetch: async (url: string) => { const r = await json("fetch", { url }); return { ...r, body: Uint8Array.from(atob(r.base64), (c) => c.charCodeAt(0)).buffer }; },
}) };
