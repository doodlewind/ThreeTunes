// The page tools/light.ts drives: kit.light looked at, measured and checked.
import * as THREE from "three/webgpu";
import { Stage } from "../stage/stage.ts";
import { Light, type LightOptions } from "../stage/light.ts";
import { FILM } from "../stage/film.ts";
import { loadTheme } from "../stage/load.ts";
import type { Post } from "../stage/kit.ts";
import { onDesk } from "../stage/desk.ts";
import { DEMO } from "../stage/demo.ts";

const errors: string[] = [], G = globalThis as any;
for (const k of ["error", "warn"] as const) { const f = console[k].bind(console); console[k] = (...a: unknown[]) => { if (k === "error" || /WGSL|shader|pipeline|THREE\.(TSL|Node|WebGPU)/i.test(String(a[0]))) errors.push(a.map(String).join(" ").slice(0, 1500)); f(...a); }; }
const canvas = document.querySelector("canvas")!;
let stage: Stage, renderer: THREE.WebGPURenderer;
const begun = (async () => {
  renderer = new THREE.WebGPURenderer({ canvas, antialias: false, alpha: true });
  renderer.setPixelRatio(+(new URLSearchParams(location.search).get("dpr") ?? 1.5)); renderer.setSize(960, 540, false);
  await renderer.init();
  (renderer.backend as any).device?.addEventListener("uncapturederror", (e: any) => errors.push(String(e.error?.message).slice(0, 1500)));
  stage = new Stage(renderer);
})();
const queue = () => (renderer.backend as any).device.queue as GPUQueue, rest = (ms: number) => new Promise((f) => setTimeout(f, ms));

/** A theme as it would run, about 60 frames a second; pictures at these seconds after it was opened. Then other settings of its lamps. */
G.film = async (source: string, times: number[], looks: { look: Record<string, number>; at: number; eye?: unknown; post?: Post }[], options: object, w: number, h: number) => {
  await begun; errors.length = 0;
  const shots: string[] = [], log: string[] = [], memo: any = { look: looks[0].look, at: looks[0].at, light: options }, wait: number[] = [], busy: number[] = [];
  const shoot = async () => { shots.push(onDesk(await stage.shot(w, h), w, h, true).toDataURL("image/jpeg", 0.93)); };
  try {
    const t0 = performance.now(), play = stage.open(loadTheme(source).fn, DEMO, null, { memo }), built = performance.now() - t0, light = memo.made as Light;
    log.push(`built in ${built.toFixed(0)} ms (${Object.entries(light.stats.cpu).map(([k, v]) => `${k} ${v}`).join(", ")}): ${light.stats.triangles} triangles, ${light.stats.charts} charts, sheet ${light.stats.w} × ${light.stats.h}, ${light.stats.texels} texels at ${light.density.toFixed(2)} of what was asked, ${light.stats.layers} lamps and stations, ${light.stats.small} small`);
    let n = 0, frames = 0, clean = 0, usable = 0;
    const from = performance.now(), last = Math.max(...times);
    while (n < times.length || (light.baking && performance.now() - from < 60000)) {
      const a = performance.now(); stage.frame(5, 1 / 60, true); frames++;
      busy.push(light.stats.busy);
      await queue().onSubmittedWorkDone();
      const b = performance.now(); wait.push(b - a);
      const s = (b - from) / 1000;
      if (!usable && light.ready >= 0.07) usable = s; if (!clean && light.ready >= 1) clean = s;
      if (n < times.length && s >= times[n]) { await shoot(); log.push(`${s.toFixed(2)} s: ready ${light.ready.toFixed(3)}, ${(light.stats.rays / 1e6).toFixed(1)} M rays in ${light.stats.gpu.toFixed(0)} ms measured, ${frames} frames`); n++; }
      else await rest(Math.max(0, 16 - (b - a)));
      if (light.ready >= 1 && s > last) break;
    }
    const mid = (l: number[]) => l.slice().sort((a, b) => a - b)[l.length >> 1] ?? 0, high = (l: number[]) => l.slice().sort((a, b) => a - b)[Math.floor(l.length * 0.95)] ?? 0;
    log.push(`usable after ${usable.toFixed(2)} s, clean after ${clean.toFixed(1)} s; a frame while baking ${mid(wait).toFixed(1)} ms (95 %: ${high(wait).toFixed(1)}), JavaScript for the light ${mid(busy).toFixed(2)} ms (95 %: ${high(busy).toFixed(2)}); ${(light.stats.peak / 1e6).toFixed(0)} MB while baking, ${(light.stats.after / 1e6).toFixed(0)} afterwards`);
    const cost = async (change: boolean) => { await queue().onSubmittedWorkDone(); const a = performance.now(); for (let i = 0; i < 60; i++) { if (change) { memo.at = (i / 60) * 7; memo.look = { ...looks[0].look, dusk: 0.3 + i / 200 }; } stage.frame(5, 1 / 60, true); } await queue().onSubmittedWorkDone(); return (performance.now() - a) / 60; };
    log.push(`afterwards a frame takes ${(await cost(false)).toFixed(2)} ms, ${(await cost(true)).toFixed(2)} ms while lamps change; again ${(await cost(false)).toFixed(2)}, ${(await cost(true)).toFixed(2)}`);
    for (const l of looks) { memo.look = l.look; memo.at = l.at; memo.eye = l.eye; if (l.post) play.kit.post(l.post); stage.frame(5, 1 / 60, true); stage.frame(5, 1 / 60, true); await shoot(); }
    { const P = await light.picture(); let bad = 0, none = 0, most = 0; for (let i = 0; i < P.length; i += 4) { if (!(Number.isFinite(P[i]) && Number.isFinite(P[i + 1]) && Number.isFinite(P[i + 2]))) bad++; else most = Math.max(most, P[i], P[i + 1], P[i + 2]); if (P[i + 3] === 0) none++; } log.push(`the sheet: ${bad} texels are not numbers, ${none} empty, the brightest ${most.toFixed(1)}`); }
  } catch (e) { errors.push(String((e as Error).stack ?? e).slice(0, 2000)); }
  return { shots, log, errors: [...new Set(errors)] };
};
/** How bright each lamp makes the place at full strength, and where the most: to choose powers by. */
G.lamps = async (source: string, options: object) => {
  await begun; errors.length = 0; Light.keep = true; const log: string[] = [];
  try {
    const memo: any = { light: options }, play = stage.open(loadTheme(source).fn, DEMO, null, { memo }); await stage.bake(play);
    for (const light of play.kit.lights) for (const g of light.lamps) for (let k = 0; k < g.n; k++) {
      const s = await light.sheet(g.low, g.first + k), T = light.tables, { w, h } = light.plan, seen: [number, number][] = [], side = g.low ? 2 : 1;
      for (let y = 0; y < h; y += side) for (let x = 0; x < w; x += side) { const o = y * w + x, i = ((y / side) * (w / side) + x / side) * 3; if (T.kind[o * 2] === 0xffffffff || T.idx[(T.kind[o * 2] & 0xffffff) * 6 + 4] & 0x20000000) continue; seen.push([Math.max(s[i], s[i + 1], s[i + 2]), o]); }
      seen.sort((a, b) => a[0] - b[0]);
      const at = (f: number) => seen[Math.floor((seen.length - 1) * f)], top = at(1)[1], many = (v: number) => (100 * (1 - seen.findIndex((q) => q[0] > v) / seen.length) * (at(1)[0] > v ? 1 : 0)).toFixed(1);
      log.push(`${g.name}${g.n > 1 ? " " + k : ""}: half of the surface below ${at(0.5)[0].toFixed(4)}, a tenth above ${at(0.9)[0].toFixed(3)}, ${many(1)} % brighter than white; the most ${at(1)[0].toFixed(1)} at ${[0, 1, 2].map((a) => T.spot[top * 4 + a].toFixed(0)).join(" ")}`);
    }
    G.last = play.kit.lights[0];
  } catch (e) { errors.push(String((e as Error).stack ?? e)); }
  return { shots: [], log, errors };
};
/** How fast rays are: pieces of growing size of a round of each kind, by the clock on the wall. */
G.speed = async (source: string, options: object) => {
  await begun; errors.length = 0; Light.keep = true; const log: string[] = [];
  try {
    const memo: any = { light: options }; stage.open(loadTheme(source).fn, DEMO, null, { memo }); const light = memo.made as Light;
    light.render(renderer); await rest(1500);
    const g = (light as any).gpu, lists = light.work.lists, T = light.tables, P = light.plan; let bad = 0, small = 0;
    for (let i = 0; i < lists.n; i++) { const o = T.idx[lists.fine + i]; for (let a = 0; a < 3; a++) if (!Number.isFinite(T.spot[o * 4 + a])) { if (!bad) log.push(`spot ${T.spot.slice(o * 4, o * 4 + 3)} record ${(T.kind[o * 2] & 0xffffff)}`); bad++; break; } const r = (T.kind[o * 2] & 0xffffff) * 6, tri = P.tris + (T.idx[r + 4] & 0x1fffffff) * 3, e = T.geo.subarray(tri * 4 + 4, tri * 4 + 7), f = T.geo.subarray(tri * 4 + 8, tri * 4 + 11), fr = (P.frames + T.idx[r + 3] * 2) * 4; if (Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]) < 1e-3) small++; for (let a = 0; a < 7; a++) if (!Number.isFinite(T.geo[fr + a])) { if (!bad) log.push(`frame ${T.geo.slice(fr, fr + 8)}`); bad++; break; } }
    log.push(`bad ${bad}, on tiny triangles ${small}`);
    for (const step of [g.steps[0], g.steps[20], g.steps[21], g.steps[40]]) for (const n of [256, 4096, 32768, 131072]) {
      const m = Math.min(n, step.list === "coarse" ? lists.cells : lists.n);
      await queue().onSubmittedWorkDone(); const a = performance.now(); g.gather(step, step.list === "coarse" ? lists.coarse : lists.fine, m, undefined, 1); await queue().onSubmittedWorkDone(); const ms = performance.now() - a;
      log.push(`${step.list} ${step.rays} rays, ${m} texels: ${ms.toFixed(1)} ms, ${((m * step.rays) / ms / 1000).toFixed(1)} M rays/s and ${light.stats.layers} lamps each`);
    }
    // every part of a round, to find places that take long
    const slow: string[] = []; for (const step of [g.steps[3], g.steps[21]]) { const all = step.list === "coarse" ? lists.cells : lists.n, from = step.list === "coarse" ? lists.coarse : lists.fine; for (let at = 0; at < all; at += 16384) { const a = performance.now(); g.gather(step, from + at, Math.min(16384, all - at), undefined, 1); await queue().onSubmittedWorkDone(); const ms = performance.now() - a; if (ms > 6) slow.push(`${step.list} ${at}: ${ms.toFixed(0)}`); } }
    if (slow.length) { const step = g.steps[21]; let at = +slow[slow.length - 1].split(/[ :]/)[1], n = 16384; while (n > 64) { n /= 2; const a = performance.now(); g.gather(step, lists.fine + at, n, undefined, 1); await queue().onSubmittedWorkDone(); if (performance.now() - a < 12) at += n; }
      for (let i = 0; i < 64; i++) { const a = performance.now(); g.gather(step, lists.fine + at + i, 1, undefined, 1); await queue().onSubmittedWorkDone(); if (performance.now() - a > 8) { const o = T.idx[lists.fine + at + i], r = (T.kind[o * 2] & 0xffffff) * 6, leaf = T.idx[r + 4], tri = (P.tris + (leaf & 0x1fffffff) * 3) * 4, fr = (P.frames + T.idx[r + 3] * 2) * 4; log.push(`texel ${o % P.w} ${Math.floor(o / P.w)}: at ${T.spot.slice(o * 4, o * 4 + 3)}, normal ${T.spot[o * 4 + 3]} ${new Uint32Array(T.spot.buffer)[o * 4 + 3].toString(16)}, leaf ${leaf.toString(16)}, corners ${T.geo.slice(tri, tri + 12)}, frame ${T.geo.slice(fr, fr + 8)}`); } } }
    log.push(`slow pieces: ${slow.join(", ") || "none"}`);
  } catch (e) { errors.push(String((e as Error).stack ?? e)); }
  return { shots: [], log, errors };
};
/** Known answers. Each check says what it found; a line with ✗ is a failure. */
/** stage/film.ts by itself: `[r, g, b, peak]` in, colours out. */
const filmed = async (list: number[][], amount: number) => {
  const d: GPUDevice = (renderer.backend as any).device, U = GPUBufferUsage, size = list.length * 16, src = d.createBuffer({ size, usage: U.STORAGE | U.COPY_DST }), dst = d.createBuffer({ size, usage: U.STORAGE | U.COPY_SRC }), back = d.createBuffer({ size, usage: U.MAP_READ | U.COPY_DST });
  d.queue.writeBuffer(src, 0, new Float32Array(list.flat()));
  const pipe = d.createComputePipeline({ layout: "auto", compute: { module: d.createShaderModule({ code: `@group(0) @binding(0) var<storage, read> a: array<vec4f>; @group(0) @binding(1) var<storage, read_write> b: array<vec4f>;\n${FILM}\n@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) i: vec3u) { if (i.x < arrayLength(&a)) { b[i.x] = vec4f(film(a[i.x].rgb, ${amount.toFixed(3)}, a[i.x].w), 1.0); } }` }) } });
  const e = d.createCommandEncoder(), c = e.beginComputePass(); c.setPipeline(pipe); c.setBindGroup(0, d.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [src, dst].map((buffer, binding) => ({ binding, resource: { buffer } })) })); c.dispatchWorkgroups(Math.ceil(list.length / 64)); c.end();
  e.copyBufferToBuffer(dst, 0, back, 0, size); d.queue.submit([e.finish()]); await back.mapAsync(GPUMapMode.READ);
  const f = new Float32Array(back.getMappedRange().slice(0)); for (const b of [src, dst, back]) b.destroy(); return list.map((_, i) => [f[i * 4], f[i * 4 + 1], f[i * 4 + 2]]);
};
/** Lightness, how colourful, hue in degrees (Oklab). */
const seen = (c: number[]) => { const [l, m, s] = [[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]].map((r) => Math.cbrt(r[0] * c[0] + r[1] * c[1] + r[2] * c[2])), a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, b = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s; return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(a, b), (Math.atan2(b, a) * 180) / Math.PI]; };
G.curve = async () => {
  await begun; errors.length = 0; const log: string[] = [], say = (ok: boolean, what: string) => log.push(`${ok ? "✓" : "✗"} ${what}`);
  try {
    const hues: Record<string, number[]> = { white: [1, 1, 1], flame: [1, 0.45, 0.13], "candlelit plaster": [0.79, 0.2, 0.025], turquoise: [0.03, 0.745, 0.63], blue: [0.051, 0.117, 1], red: [1, 0.014, 0.005], pink: [1, 0.045, 0.162], green: [0.05, 1, 0.1] }, light = Array.from({ length: 160 }, (_, i) => 0.02 * 1.06 ** i);
    for (const amount of [1, 0.5]) for (const peak of [1, 4]) {
      const start = 1 - 0.5 * amount; let moved = 0, over = 0, back = 0, rows: string[] = [];
      for (const [name, c] of Object.entries(hues)) {
        const top = Math.max(...c), list = light.map((x) => [...c.map((v) => (v / top) * x), peak]), got = await filmed(list, amount); let last = -1;
        got.forEach((g, i) => { if (light[i] <= start) moved = Math.max(moved, ...g.map((v, a) => Math.abs(v - list[i][a]))); over = Math.max(over, ...g); const L = seen(g)[0]; if (!(L >= last - 1e-4)) back++; last = L; });
        const at = (x: number) => { const i = light.findIndex((v) => v >= x), a = seen(list[i]), b = seen(got[i]); return a[1] < 0.02 ? "–" : `${((((b[2] - a[2] + 540) % 360) - 180)).toFixed(0)}° ${((b[1] / b[0] / (a[1] / a[0])) * 100).toFixed(0)} %`; };
        rows.push(`    ${name}: ${[1, 2, 5, 20].map((x) => `${x}× ${at(x)}`).join(", ")}`);
      }
      say(moved < 1e-6 && over <= peak + 1e-5 && back === 0, `film ${amount}, peak ${peak}: below ${start} changed by ${moved.toExponential(1)}, brightest ${over.toFixed(3)}, ${back} steps where more light looks darker`);
      if (amount === 1) log.push("    turned by, and how colourful it still is, when the strongest primary is so many times white", ...rows);
    }
  } catch (e) { errors.push(String((e as Error).stack ?? e).slice(0, 2000)); }
  return { log, errors: [...new Set(errors)] };
};
G.checks = async () => {
  await begun; errors.length = 0; Light.keep = true; const log: string[] = [];
  const room = (fill: (put: (g: THREE.BufferGeometry, m: object, x?: number, y?: number, z?: number, ry?: number) => THREE.Mesh) => LightOptions["lamps"], o: Partial<LightOptions> = {}) => {
    const layer: any = new THREE.Scene(); layer.camera = new THREE.PerspectiveCamera(40, 16 / 9, 10, 2000); layer.camera.position.set(0, 50, 260); layer.camera.lookAt(0, 50, 0);
    const lamps = fill((g, m, x = 0, y = 0, z = 0, ry = 0) => { const q = new THREE.Mesh(g, new THREE.MeshStandardMaterial(m as any)); q.position.set(x, y, z); q.rotation.y = ry; layer.add(q); return q; });
    return new Light(layer, { lamps, size: 512, paths: 800, ...o });
  };
  const bake = async (l: Light) => { for (const end = performance.now() + 25000; l.baking && performance.now() < end; ) { l.render(renderer, 40); await l.settled(); await rest(0); } if (l.baking) throw new Error("not ready after 25 s"); };
  const used = (l: Light) => { const T = l.tables, out: number[] = []; for (let i = 0; i < l.plan.w * l.plan.h; i++) if (T.kind[i * 2] !== 0xffffffff && !(T.idx[(T.kind[i * 2] & 0xffffff) * 6 + 4] & 0x20000000)) out.push(i); return out; };
  const say = (ok: boolean, what: string) => log.push(`${ok ? "✓" : "✗"} ${what}`), wide = (l: number[]) => { const s = l.slice().sort((a, b) => a - b); return `median ${s[s.length >> 1].toFixed(3)}, 1 % ${s[Math.floor(s.length * 0.01)].toFixed(3)}, 99 % ${s[Math.floor(s.length * 0.99)].toFixed(3)}`; };
  try {
    // a closed room whose walls shine: e / (1 - ρ) everywhere, by any number of bounces
    for (const rho of [0.5, 0.8]) {
      const c = new THREE.Color().setRGB(rho, rho, rho), l = room((put) => ({ walls: { mesh: put(new THREE.BoxGeometry(100, 100, 100), { color: c, side: THREE.BackSide }), power: 1 } }));
      await bake(l); const s = await l.sheet(false, 0), v = used(l).map((i) => s[i * 3]), want = 1 / (1 - rho), m = v.slice().sort((a, b) => a - b)[v.length >> 1];
      say(Math.abs(m / want - 1) < 0.02, `a closed room of ${rho * 100} % white that shines by itself: ${wide(v)}; it must be ${want.toFixed(3)}`); l.dispose();
    }
    // a ball under a sky that is 1 everywhere
    { const l = room((put) => { put(new THREE.SphereGeometry(30, 40, 24), { color: "#808080" }, 0, 50); return { sky: { sky: ["#ffffff", "#ffffff", "#ffffff"] } }; }); await bake(l); const s = await l.sheet(false, 0), v = used(l).map((i) => s[i * 3]); say(Math.abs(v.reduce((a, b) => a + b) / v.length - 1) < 0.01, `a ball under a white sky: ${wide(v)}; it must be 1`); l.dispose(); }
    // a box with a red and a green wall, two blocks, one lamp of each kind, against slow paths one by one (these look at
    // a point, the sheet at a texel or, for a lamp that moves, at four: at the edge of a shadow that is not the same)
    const lamps = (put: any): LightOptions["lamps"] => {
      const white = { color: "#c0b8a8" };
      put(new THREE.BoxGeometry(100, 4, 100), white, 0, -2); put(new THREE.BoxGeometry(100, 4, 100), white, 0, 102); put(new THREE.BoxGeometry(108, 108, 4), white, 0, 50, -52); put(new THREE.BoxGeometry(4, 108, 100), { color: "#b03020" }, -52, 50); put(new THREE.BoxGeometry(4, 108, 100), { color: "#309040" }, 52, 50);
      put(new THREE.BoxGeometry(28, 60, 28), white, -18, 30.01, -18, 0.3); put(new THREE.CylinderGeometry(14, 14, 30, 32), white, 20, 15.01, 16);
      const panel = put(new THREE.PlaneGeometry(26, 26).rotateX(Math.PI / 2), { color: "#202020" }, 0, 99);
      return { ball: { at: [[24, 70, 0], [-30, 80, 30]], r: 5, power: 60 }, panel: { mesh: panel, power: 8 }, sun: { sun: [0.25, 0.5, 1], soft: 0.05, power: 2 }, sky: { sky: ["#4080ff", "#ffc080"], power: 1 }, walk: { way: [[-30, 20, 30], [30, 60, 30]], r: 4, power: 80 } };
    };
    const l = room(lamps); await bake(l);
    log.push(`the box: ${l.stats.triangles} triangles, ${l.stats.texels} texels, ${l.density.toFixed(2)}`);
    const names = ["ball", "panel", "sun", "sky", "walk 0", "walk 1"], sheets = [await l.sheet(false, 0), await l.sheet(false, 1), await l.sheet(false, 2), await l.sheet(false, 3), await l.sheet(true, 0), await l.sheet(true, 1)], all = used(l), W = l.plan.w;
    let nan = 0, black = 0; for (const s of sheets) for (const v of s) if (!Number.isFinite(v)) nan++;
    for (const i of all) if (!sheets.slice(0, 4).some((s) => s[i * 3])) black++;
    say(nan === 0, `${nan} values are not numbers`); log.push(`  ${black} of ${all.length} texels are black for every lamp`);
    const { reference } = await import("./light-reference.ts"), T = l.tables, off: [number, number][][] = names.map(() => []), rows: string[] = [];
    let seed = 7; const pick = () => { for (;;) { seed = (seed * 16807) % 2147483647; const i = all[seed % all.length], p = [T.spot[i * 4], T.spot[i * 4 + 1], T.spot[i * 4 + 2]]; if (p.every((v, a) => v > [-49, 1, -49][a] && v < [49, 99, 49][a]) || (Math.abs(p[0]) < 49 && p[2] < 40 && Math.abs(p[1]) < 0.01 && Math.abs(p[2]) < 40)) return i; } };
    for (let k = 0; k < 30; k++) {
      // eight times over, so that one knows how sure the slow way is itself
      const i = pick(), runs = Array.from({ length: 8 }, () => reference(l, i, 8000).map((c) => (c[0] + c[1] + c[2]) / 3)), half = ((Math.floor(i / W) >> 1) * (W >> 1)) + ((i % W) >> 1);
      names.forEach((_, n) => {
        const s = sheets[n], o = (n < 4 ? i : half) * 3, got = (s[o] + s[o + 1] + s[o + 2]) / 3, want = runs.reduce((a, r) => a + r[n], 0) / 8, sure = Math.sqrt(runs.reduce((a, r) => a + (r[n] - want) ** 2, 0) / 56) / want;
        if (want < 0.05) return;
        const e = got / want - 1, ok = Math.abs(e) < 0.05 + 2 * sure; off[n].push([e, ok ? 1 : 0]);
        if (!ok) rows.push(`    ${names[n]} at ${[0, 1, 2].map((a) => T.spot[i * 4 + a].toFixed(0)).join(" ")}: ${got.toFixed(3)}, by paths ${want.toFixed(3)} ± ${(sure * want).toFixed(3)}`);
      });
    }
    names.forEach((n, j) => { const e = off[j], mean = e.reduce((a, b) => a + b[0], 0) / e.length, right = e.filter((x) => x[1]).length; say(Math.abs(mean) < 0.03 && right >= e.length * 0.75, `${n}: ${right} of ${e.length} points within 5 % (and what the slow way is unsure of), on the average ${(mean * 100).toFixed(1)} % off`); });
    log.push(...rows);
    // each lamp alone gives what it gives among the others
    { const one = room((put) => { const a = lamps(put) as any; return { ball: a.ball }; }); await bake(one); const s = await one.sheet(false, 0); let a = 0, b = 0; for (const i of used(one)) { a += s[i * 3 + 1]; b += sheets[0][i * 3 + 1]; } say(Math.abs(a / b - 1) < 0.01, `the ball lamp alone gives ${((a / b) * 100).toFixed(2)} % of what it gives among the others`); one.dispose(); }
    // mixed: the sum of the lamps, each times its strength and colour
    { l.set({ ball: 0.5, panel: [2, "#ff8040"], sun: 0, sky: 1, walk: 1 }); l.move({ walk: 0.25 }); l.render(renderer); l.render(renderer); await l.settled(); const got = await l.picture(), c = new THREE.Color("#ff8040"); let worst = 0, sum = 0, n = 0; for (const i of all) { const half = ((Math.floor(i / W) >> 1) * (W >> 1)) + ((i % W) >> 1), o = i * 3; [c.r, c.g, c.b].forEach((k, a) => { const w = 0.5 * sheets[0][o + a] + 2 * k * sheets[1][o + a] + sheets[3][o + a] + 0.75 * sheets[4][half * 3 + a] + 0.25 * sheets[5][half * 3 + a]; if (w > 0.05) { const e = Math.abs(got[i * 4 + a] / w - 1); sum += e; n++; if (e > worst) worst = e; } }); } say(sum / n < 0.02, `mixed lamps are the sum of the lamps within ${((sum / n) * 100).toFixed(2)} % on the average (the small ones are read smoothly here, plainly there)`); }
    l.dispose();
  } catch (e) { errors.push(String((e as Error).stack ?? e).slice(0, 2000)); }
  return { log, errors: [...new Set(errors)] };
};
G.ready = () => begun;
