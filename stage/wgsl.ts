// kit.shade(): a fragment shader written as one WGSL function,
//
//   fn paint(p: vec2f, uv: vec2f) -> vec4f { … }
//
// where p is in stage pixels from the middle, y up, and uv runs 0..1, y up. Inside it, and inside any helper function
// next to it, `u.name` is a uniform (the music's, or one the theme passed) and `tex.name(uv)` samples a texture. This
// file turns that into something three.js accepts: it collects the names, passes them as parameters of the entry
// function, and adds the helpers of LIB that the source mentions.

/** Uniforms every shader may use without passing them. */
export const MUSIC = ["t", "now", "bass", "mid", "high", "level", "energy", "beat", "bar", "hit", "play", "progress"] as const;

const LIB: Record<string, string> = {
  TAU: "const TAU: f32 = 6.28318530718;",
  PI: "const PI: f32 = 3.14159265359;",
  hash1: "fn hash1(n: f32) -> f32 { return fract(sin(n * 127.1) * 43758.5453); }",
  hash21: "fn hash21(p: vec2f) -> f32 { var q = fract(vec3f(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }",
  hash22: "fn hash22(p: vec2f) -> vec2f { var q = fract(vec3f(p.xyx) * vec3f(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }",
  noise: "fn noise(p: vec2f) -> f32 { let i = floor(p); let f = fract(p); let w = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); return mix(mix(hash21(i), hash21(i + vec2f(1.0, 0.0)), w.x), mix(hash21(i + vec2f(0.0, 1.0)), hash21(i + vec2f(1.0, 1.0)), w.x), w.y); }",
  fbm: "fn fbm(p: vec2f, octaves: i32) -> f32 { var q = p; var a = 0.5; var s = 0.0; var n = 0.0; for (var i = 0; i < octaves; i++) { s += a * noise(q); n += a; q = mat2x2f(1.6, 1.2, -1.2, 1.6) * q + 17.3; a *= 0.5; } return s / n; }",
  voronoi: "fn voronoi(p: vec2f) -> vec3f { let i = floor(p); let f = fract(p); var a = 9.0; var b = 9.0; var id = 0.0; for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let g = vec2f(f32(x), f32(y)); let h = hash22(i + g); let d = length(g + h - f); if (d < a) { b = a; a = d; id = hash21(i + g + 7.7); } else if (d < b) { b = d; } } } return vec3f(a, b, id); }",
  rot: "fn rot(p: vec2f, a: f32) -> vec2f { let c = cos(a); let s = sin(a); return vec2f(c * p.x - s * p.y, s * p.x + c * p.y); }",
  sdBox: "fn sdBox(p: vec2f, half: vec2f, r: f32) -> f32 { let q = abs(p) - half + r; return length(max(q, vec2f(0.0))) + min(max(q.x, q.y), 0.0) - r; }",
  sdSegment: "fn sdSegment(p: vec2f, a: vec2f, b: vec2f) -> f32 { let v = b - a; let w = p - a; return length(w - v * clamp(dot(w, v) / dot(v, v), 0.0, 1.0)); }",
  smin: "fn smin(a: f32, b: f32, k: f32) -> f32 { let h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }",
  inside: "fn inside(d: f32) -> f32 { let w = max(fwidth(d), 0.0001); return clamp(0.5 - d / w, 0.0, 1.0); }",
  halftone: "fn halftone(p: vec2f, cell: f32, angle: f32, amount: f32) -> f32 { let q = rot(p, angle) / cell; let d = length(fract(q) - 0.5); let r = sqrt(clamp(amount, 0.0, 1.0)) * 0.72; let w = 0.75 * fwidth(q.x) + 0.02; return 1.0 - smoothstep(r - w, r + w, d); }",
  paper: "fn paper(p: vec2f) -> f32 { return 0.6 * fbm(p * 0.35, 4) + 0.25 * noise(p * vec2f(0.9, 0.06)) + 0.15 * noise(p * vec2f(0.05, 1.1)); }",
  over: "fn over(under: vec4f, top: vec4f) -> vec4f { let a = top.a + under.a * (1.0 - top.a); return vec4f((top.rgb * top.a + under.rgb * under.a * (1.0 - top.a)) / max(a, 0.0001), a); }",
  hsl: "fn hsl(h: f32, s: f32, l: f32) -> vec3f { let k = clamp(abs(fract(h + vec3f(0.0, 0.6666667, 0.3333333)) * 6.0 - 3.0) - 1.0, vec3f(0.0), vec3f(1.0)); return l + s * (k - 0.5) * (1.0 - abs(2.0 * l - 1.0)); }",
  luma: "fn luma(c: vec3f) -> f32 { return dot(c, vec3f(0.299, 0.587, 0.114)); }",
  remap: "fn remap(x: f32, a: f32, b: f32, c: f32, d: f32) -> f32 { return c + (d - c) * clamp((x - a) / (b - a), 0.0, 1.0); }",
};
LIB.screenOf = "fn screenOf(c: vec4f) -> vec4f { let l = max(c.rgb, vec3f(0.0)); return vec4f(select(1.055 * pow(l, vec3f(1.0 / 2.4)) - 0.055, l * 12.92, l <= vec3f(0.0031308)), c.a); }";
export const HELPERS = Object.keys(LIB);
/** The helpers a shader mentions, for shaders written outside kit.shade. */
export function withHelpers(code: string): string {
  const take = new Set<string>(), need = (text: string) => { for (const n of HELPERS) if (!take.has(n) && new RegExp(`\\b${n}\\b`).test(text)) { take.add(n); need(LIB[n]); } };
  need(code);
  return code + "\n" + [...take].map((n) => LIB[n]).join("\n");
}

export type Kind = "f32" | "vec2f" | "vec3f" | "vec4f";
export interface Shader { source: string; uniforms: { name: string; kind: Kind }[]; textures: string[] }

const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, "");

/** `screen`: the textures that hold colours; they are sampled in linear light and handed over as screen colours. */
export function compile(code: string, kinds: Record<string, Kind>, textures: string[], screen: string[] = []): Shader {
  let body = strip(code).trim();
  if (!/\bfn\s+paint\s*\(/.test(body)) {
    // a bare body is allowed: the inside of paint()
    if (/\bfn\s/.test(body)) throw new Error("kit.shade: the shader needs a function `fn paint(p: vec2f, uv: vec2f) -> vec4f`");
    body = `fn paint(p: vec2f, uv: vec2f) -> vec4f {\n${body}\n}`;
  }
  const used = [...new Set([...body.matchAll(/\bu\.([A-Za-z_]\w*)/g)].map((m) => m[1]))];
  for (const n of used) if (!kinds[n]) throw new Error(`kit.shade: u.${n} is not a uniform: pass it, or use one of ${MUSIC.join(", ")}`);
  const pics = [...new Set([...body.matchAll(/\btex\.([A-Za-z_]\w*)/g)].map((m) => m[1]))];
  for (const n of pics) if (!textures.includes(n)) throw new Error(`kit.shade: tex.${n} is not a texture you passed`);
  body = body.replace(/\bu\.([A-Za-z_]\w*)/g, "u_$1");

  // the theme's own functions and constants must not collide with the helpers it did not write
  const own = new Set([...body.matchAll(/\b(?:fn|const|var<private>)\s+([A-Za-z_]\w*)/g)].map((m) => m[1]));
  const take = new Set<string>();
  const need = (text: string) => { for (const n of HELPERS) if (!take.has(n) && !own.has(n) && new RegExp(`\\b${n}\\b`).test(text)) { take.add(n); need(LIB[n]); } };
  need(body);

  if (pics.length) {
    // textures cannot be module variables here: every function gets them as parameters, and passes them on
    const params = pics.map((n) => `t_${n}: texture_2d<f32>, s_${n}: sampler`).join(", "), args = pics.map((n) => `t_${n}, s_${n}`).join(", ");
    const fns = [...body.matchAll(/\bfn\s+([A-Za-z_]\w*)\s*\(/g)].map((m) => m[1]);
    for (const f of fns) body = body.replace(new RegExp(`(\\bfn\\s+)?\\b${f}\\s*\\(\\s*(\\))?`, "g"), (_, d, end) => (d ? `${d}${f}(${params}` : `${f}(${args}`) + (end ? ")" : ", "));
    body = body.replace(/\btex\.([A-Za-z_]\w*)\s*\(/g, (_, n) => `textureSampleLevel(t_${n}, s_${n}, `);
    // textureSampleLevel(t, s, uv) needs its level: the call ends at the matching bracket
    body = levels(body, screen);
    if (body.includes("screenOf(")) take.add("screenOf");
  }
  const uniforms = used.map((name) => ({ name, kind: kinds[name] }));
  const inputs = ["p: vec2f", "uv: vec2f", ...uniforms.map((u) => `a_${u.name}: ${u.kind}`), ...pics.flatMap((n) => [`t_${n}: texture_2d<f32>`, `s_${n}: sampler`])];
  const call = `paint(${pics.length ? pics.map((n) => `t_${n}, s_${n}`).join(", ") + ", " : ""}p, uv)`;
  // Screen colours in, linear light out: the layers are blended in linear light.
  const source = `fn orgelPaint(${inputs.join(", ")}) -> vec4f {
${uniforms.map((u) => `  u_${u.name} = a_${u.name};`).join("\n")}
  let c = ${call};
  let s = max(c.rgb, vec3f(0.0));
  return vec4f(select(pow((s + 0.055) / 1.055, vec3f(2.4)), s / 12.92, s <= vec3f(0.04045)), clamp(c.a, 0.0, 1.0));
}
${uniforms.map((u) => `var<private> u_${u.name}: ${u.kind};`).join("\n")}
${[...take].map((n) => LIB[n]).join("\n")}
${body}
`;
  return { source, uniforms, textures: pics };
}

function levels(s: string, screen: string[]): string {
  const word = "textureSampleLevel(t_";
  let out = "", at = 0;
  for (;;) {
    const i = s.indexOf(word, at);
    if (i < 0) return out + s.slice(at);
    let depth = 0, k = i + word.length - 3, commas = 0;
    for (; k < s.length; k++) {
      if (s[k] === "(") depth++;
      else if (s[k] === ")") { if (--depth === 0) break; }
      else if (s[k] === "," && depth === 1) commas++;
    }
    const inner = levels(s.slice(i + word.length - 2, k), screen), name = /^t_(\w+)/.exec(inner)?.[1] ?? "";
    const wrap = screen.includes(name);
    out += s.slice(at, i) + (wrap ? "screenOf(" : "") + "textureSampleLevel(" + inner + (commas < 3 ? ", 0.0" : "") + ")" + (wrap ? ")" : "");
    at = k + 1;
  }
}
