// Theme source → function. A theme is an ES module with one default export:
//
//   export const about = { name: "…", note: "…", palette: ["#…", …] };
//   export default function ({ THREE, TSL, kit }) { …; return { frame(m) { … } }; }
//
// It gets three.js and the kit and nothing else. The check below is not a jail for hostile code (Orgel only runs
// themes it ships and themes made here, for this person); it keeps a made theme inside its job: no page, no network,
// no timers, no reaching for the app's own services.
import type { ThemeFn } from "./kit.ts";

export interface About { name: string; note: string; palette: string[] }
export interface Loaded { about: About; fn: ThemeFn; source: string }

const NO = [
  "window", "document", "globalThis", "fetch", "XMLHttpRequest", "WebSocket", "EventSource", "importScripts", "localStorage", "sessionStorage", "indexedDB", "navigator",
  "eval", "Function", "setTimeout", "setInterval", "setImmediate", "requestAnimationFrame", "queueMicrotask", "postMessage", "Worker", "SharedWorker", "ThreeRT", "webkit", "require",
];
/** Parameters nobody passes: undefined inside. The second list are words a theme may well use for things of its own. */
const HIDDEN = [...NO.filter((n) => n !== "eval"), "self", "top", "parent", "frames", "caches", "location", "history", "alert", "prompt", "confirm", "open", "process", "THREE", "TSL"];

/** Comments and the insides of strings blanked, so that words in them do not count. */
export function bare(source: string): string {
  let out = "", i = 0;
  const n = source.length, stack: number[] = [];
  let depth = 0;
  while (i < n) {
    const c = source[i], d = source[i + 1];
    if (c === "/" && d === "/") { while (i < n && source[i] !== "\n") { out += " "; i++; } continue; }
    if (c === "/" && d === "*") { const e = source.indexOf("*/", i + 2), z = e < 0 ? n : e + 2; out += source.slice(i, z).replace(/[^\n]/g, " "); i = z; continue; }
    if (c === '"' || c === "'") { out += c; i++; while (i < n && source[i] !== c && source[i] !== "\n") { if (source[i] === "\\") { out += " "; i++; } out += " "; i++; } if (i < n) { out += source[i]; i++; } continue; }
    if (c === "`" || (c === "}" && stack.length && stack[stack.length - 1] === depth)) {
      if (c === "}") stack.pop();
      out += c; i++;
      while (i < n && source[i] !== "`") {
        if (source[i] === "\\") { out += "  "; i += 2; continue; }
        if (source[i] === "$" && source[i + 1] === "{") { stack.push(depth); out += "${"; i += 2; break; }
        out += source[i] === "\n" ? "\n" : " "; i++;
      }
      if (source[i] === "`") { out += "`"; i++; }
      continue;
    }
    if (c === "{") depth++; else if (c === "}") depth--;
    out += c; i++;
  }
  return out;
}

export function lint(source: string): string[] {
  const b = bare(source), out: string[] = [];
  const line = (at: number) => b.slice(0, at).split("\n").length;
  if (source.length > 120_000) out.push("The theme is longer than 120,000 characters");
  for (const m of b.matchAll(/\bimport\b/g)) out.push(`line ${line(m.index)}: import is not available; use THREE, TSL and kit`);
  for (const n of NO) for (const m of b.matchAll(new RegExp(`(?<![.\\w$])${n}\\b(?!\\s*:)`, "g"))) out.push(`line ${line(m.index)}: ${n} is not available to a theme`);
  for (const m of b.matchAll(/\.\s*(constructor|__proto__|prototype)\b/g)) out.push(`line ${line(m.index)}: .${m[1]} is not allowed in a theme`);
  if (!/\bexport\s+default\b/.test(b)) out.push("The theme needs `export default function ({ THREE, TSL, kit }) { … }`");
  return out.slice(0, 12);
}

export function loadTheme(source: string): Loaded {
  const wrong = lint(source);
  if (wrong.length) throw new Error(wrong.join("\n"));
  const code = source.replace(/\bexport\s+default\b/, "__out.fn =").replace(/\bexport\s+(?=const|let|function|class)/g, "") + "\n;try { __out.about = about; } catch {}";
  const out: { fn?: ThemeFn; about?: Partial<About> } = {};
  // in a block, so that the theme may declare a name that is hidden
  new Function("__out", ...HIDDEN, `"use strict"; {\n${code}\n}\n//# sourceURL=theme.js`)(out);
  if (typeof out.fn !== "function") throw new Error("The theme's default export is not a function");
  const a = out.about ?? {};
  return { source, fn: out.fn, about: { name: String(a.name ?? "").slice(0, 60), note: String(a.note ?? "").slice(0, 240), palette: (Array.isArray(a.palette) ? a.palette : []).map(String).filter((c) => /^#[0-9a-f]{6}$/i.test(c)).slice(0, 6) } };
}
