// The app in a browser, with this computer behind it as in the ThreeRT client (a stand-in for ThreeRT.local):
//   node tools/dev.ts [--port 8840] [--fake <theme.js>] [--data /tmp/orgel-data] [--music <folder>]
// --fake answers with a finished theme in place of asking Claude, to look at the screens without using anyone's plan.
import { build } from "esbuild";
import { createServer } from "node:http";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, existsSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { claude } from "./claude.ts";

export const root = join(import.meta.dirname, "..");
const MIME: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".md": "text/plain; charset=utf-8", ".jpg": "image/jpeg", ".png": "image/png", ".m4a": "audio/mp4", ".woff2": "font/woff2" };
export interface DevOptions { port?: number; fake?: string; data?: string; music?: string; mac?: boolean; now?: object | null }

export async function serve(o: DevOptions = {}) {
  const data = resolve(o.data ?? "/tmp/orgel-data"), music = resolve(o.music ?? join(root, "private/music")), sessions = new Map<number, ReturnType<typeof claude> | null>();
  mkdirSync(data, { recursive: true });
  const js = await build({ entryPoints: [join(root, "app/main.ts")], bundle: true, write: false, format: "esm", target: "es2022", sourcemap: "inline", logLevel: "error" });
  const mac = o.mac === false ? "" : (await build({ entryPoints: [join(root, "tools/dev-mac.ts")], bundle: true, write: false, format: "iife", target: "es2022", logLevel: "error" })).outputFiles[0].text;
  const songs = () => (existsSync(music) ? readdirSync(music).filter((f) => /\.(m4a|mp3|flac|wav)$/i.test(f)) : []).map((name) => { const [artist, title] = name.replace(/\.\w+$/, "").split(" - "); return { id: name, name, title: title ?? artist, artist: title ? artist : undefined, bytes: statSync(join(music, name)).size, kind: "audio", duration: 0 }; });
  let n = 0;
  const ops: Record<string, (a: any) => any> = {
    "claude.status": () => ({ installed: true, version: "dev", signedIn: true }),
    "claude.open": (a) => { sessions.set(++n, o.fake ? null : claude(a.system, a)); return n; },
    "claude.close": (a) => { sessions.get(a.session)?.close(); sessions.delete(a.session); },
    "music.library": songs, "music.pick": () => songs().slice(0, 1),
    "music.info": (a) => { const lrc = join(music, a.file.replace(/\.\w+$/, ".lrc")); return { ...songs().find((s) => s.id === a.file), artwork: false, lyrics: existsSync(lrc) ? readFileSync(lrc, "utf8") : undefined }; },
    "music.read": (a) => readFileSync(join(music, basename(a.file))), "music.artwork": () => null,
    "now.get": () => o.now ?? null, "now.toggle": () => null, "now.seek": () => null,
    "files.read": (a) => (existsSync(join(data, a.path)) ? readFileSync(join(data, a.path), "utf8") : null), "files.bytes": (a) => (existsSync(join(data, a.path)) ? readFileSync(join(data, a.path)) : null),
    "files.write": (a) => { mkdirSync(dirname(join(data, a.path)), { recursive: true }); writeFileSync(join(data, a.path), a.text ?? Buffer.from(a.base64, "base64")); },
    "files.list": (a) => { const d = join(data, a.path ?? ""); return existsSync(d) ? readdirSync(d).map((name) => { const s = statSync(join(d, name)); return { name, folder: s.isDirectory(), bytes: s.size, changed: s.mtimeMs }; }) : []; },
    "files.remove": (a) => rmSync(join(data, a.path), { recursive: true }), "files.reveal": () => null,
    fetch: async (a) => { const r = await fetch(a.url); return { status: r.status, type: r.headers.get("content-type"), base64: Buffer.from(await r.arrayBuffer()).toString("base64") }; },
  };
  const server = createServer(async (q, r) => {
    const path = decodeURIComponent(new URL(q.url!, "http://x").pathname);
    try {
      if (q.method === "POST") {
        const body: Buffer[] = []; for await (const c of q) body.push(c as Buffer);
        const a = JSON.parse(Buffer.concat(body).toString());
        if (a.op === "claude.say") {
          r.setHeader("content-type", "application/x-ndjson");
          const s = sessions.get(a.session);
          if (!s) {
            const first = JSON.stringify(a.parts).includes("Make the player for this song"), code = readFileSync(o.fake!, "utf8");
            const all = first ? `<concept>${JSON.stringify({ name: "A Trial", idea: "Words to look at the interface with: the rain has stopped outside, one lamp after the other comes on, and in the chorus the whole street is awake.", palette: ["#c2dcd9", "#f3d3e6", "#fbd24e", "#10292f"] })}</concept>\n<theme>\n${code}</theme>` : "已经够好了。<done/>";
            for (let i = 0; i < all.length; i += 900) { r.write(JSON.stringify({ text: all.slice(i, i + 900) }) + "\n"); await new Promise((f) => setTimeout(f, 60)); }
            return r.end(JSON.stringify({ done: { text: all, tokens: 1, limits: { seven_day: { used: 0.31 } } } }));
          }
          let sent = 0;
          const text = await s.say(a.parts, (t) => { r.write(JSON.stringify({ text: t.slice(sent) }) + "\n"); sent = t.length; });
          return r.end(JSON.stringify({ done: { text, tokens: s.used.output, limits: null } }));
        }
        const v = await ops[a.op]?.(a);
        if (Buffer.isBuffer(v)) { r.setHeader("content-type", "application/octet-stream"); return r.end(v); }
        r.setHeader("content-type", "application/json"); return r.end(JSON.stringify(v ?? null));
      }
      if (path === "/" || path === "/index.html") { r.setHeader("content-type", MIME[".html"]); return r.end(readFileSync(join(root, "app/index.html"), "utf8").replace("</body>", `${mac ? "<script src=mac.js></script>" : ""}<script type=module src=main.js></script></body>`)); }
      if (path === "/main.js") { r.setHeader("content-type", MIME[".js"]); return r.end(js.outputFiles[0].text); }
      if (path === "/mac.js") { r.setHeader("content-type", MIME[".js"]); return r.end(mac); }
      if (path.startsWith("/assets/") && !path.includes("..")) { r.setHeader("content-type", MIME[extname(path)] ?? "application/octet-stream"); return r.end(readFileSync(join(root, path))); }
      r.statusCode = 404; r.end();
    } catch (e) { r.statusCode = 500; r.end(String((e as Error).message)); }
  }).listen(o.port ?? 0);
  return { port: (server.address() as any).port as number, close: () => { server.close(); server.closeAllConnections(); for (const s of sessions.values()) s?.close(); } };
}

if (process.argv[1] === import.meta.filename) {
  const opt = (n: string) => { const i = process.argv.indexOf("--" + n); return i < 0 ? undefined : process.argv[i + 1]; };
  const s = await serve({ port: +(opt("port") ?? 8840), fake: opt("fake"), data: opt("data"), music: opt("music") });
  console.log(`http://localhost:${s.port}`);
  if (process.argv.includes("--open")) execFileSync("open", [`http://localhost:${s.port}`]);
}
