export const about = {
  name: "A Slice of Light",
  note: "A slice of fruit lights up sac by sac as the song is sung, and all of it glows on the last note. The words are woven into a black mourning ribbon.",
  palette: ["#ffe01a", "#fff6b8", "#efe488", "#0c0b08"],
};

// ---- measures, in stage px. The slice stands on its edge, seen a little from the right and from above.
const R = 214, CX = -10, CY = 14, RIM = [21, 9], DEPTH = 44;
const HALF = 224;                    // the baked pictures of the cut reach this far from its middle
const RY = -114, RH = 47;            // the ribbon: its height on the stage, half its width
// where the walls between the segments stand, once round from twelve o'clock; the seeds: place on the way round, distance, lean, size
const CUTS = [0, 0.094, 0.203, 0.293, 0.407, 0.498, 0.602, 0.694, 0.807, 0.898, 1];
const SEEDS = [[0.052, 78, 0.10, 1], [0.232, 86, -0.10, 0.86], [0.268, 68, 0.16, 1], [0.448, 82, 0.12, 0.9], [0.652, 74, -0.1, 1.05], [0.856, 70, -0.06, 0.95]];
const YELLOW = "#ffe92e", OCHRE = "#94802a";

const TINT = `
  // with the light behind it: amber where it is thick, through clear yellow to nearly white
  fn ramp(x: f32) -> vec3f {
    var c = mix(vec3f(0.50, 0.36, 0.0), vec3f(0.72, 0.55, 0.0), smoothstep(0.0, 0.22, x));
    c = mix(c, vec3f(0.930, 0.755, 0.0), smoothstep(0.16, 0.44, x));
    c = mix(c, vec3f(1.0, 0.890, 0.030), smoothstep(0.38, 0.64, x));
    c = mix(c, vec3f(1.0, 0.960, 0.330), smoothstep(0.60, 0.86, x));
    return mix(c, vec3f(1.0, 0.995, 0.800), smoothstep(0.82, 1.15, x));
  }
  // the same flesh in the shade: fresh, cool and pale
  fn cool(x: f32) -> vec3f {
    var c = mix(vec3f(0.790, 0.710, 0.190), vec3f(0.905, 0.845, 0.370), smoothstep(0.10, 0.32, x));
    c = mix(c, vec3f(0.965, 0.930, 0.560), smoothstep(0.28, 0.52, x));
    return mix(c, vec3f(1.0, 0.995, 0.860), smoothstep(0.48, 0.80, x));
  }
  // the white under the peel, in the light and in the shade
  fn chalk(x: f32) -> vec3f { return mix(vec3f(0.93, 0.80, 0.30), vec3f(1.0, 0.985, 0.80), smoothstep(0.35, 0.95, x)); }
  fn milk(x: f32) -> vec3f { return mix(vec3f(0.68, 0.67, 0.50), vec3f(0.955, 0.955, 0.89), smoothstep(0.10, 0.88, x)); }
  // the outside of the peel
  fn rind(x: f32) -> vec3f { return mix(mix(vec3f(0.80, 0.670, 0.0), vec3f(1.0, 0.870, 0.040), smoothstep(0.0, 0.45, x)), vec3f(1.0, 0.965, 0.430), smoothstep(0.48, 0.95, x)); }
  // a drop of juice, v from -1 to 1 across it: dark where the light comes from, bright where it leaves
  fn juice(v: vec2f, x: f32) -> vec4f {
    let l = length(v); let s = dot(v, vec2f(0.56, -0.83));
    let k = x + 0.42 * smoothstep(0.10, 0.70, s) - 0.26 * smoothstep(0.10, 0.85, -s) - 0.34 * smoothstep(0.80, 1.0, l);
    let pane = smoothstep(0.05, -0.05, sdBox(rot(v - vec2f(-0.34, 0.44), 0.62), vec2f(0.21, 0.12), 0.07));
    let glint = max(pane, 0.8 * smoothstep(0.075, 0.03, abs(l - 0.77)) * smoothstep(0.52, 0.68, s));
    return vec4f(mix(ramp(k), vec3f(1.0, 0.998, 0.95), glint), mix(0.88, 0.98, smoothstep(0.35, 0.92, l)));
  }
`;
const FRUIT = `
  fn rim(a: f32) -> f32 { let t = a * TAU; return ${R}.0 + 1.7 * sin(2.0 * t + 1.0) + 1.1 * sin(3.0 * t + 0.4) + 0.6 * sin(7.0 * t + 2.0) + 0.35 * sin(17.0 * t); }
  fn turn(P: vec2f) -> f32 { return fract(atan2(P.x, P.y) / TAU + 1.0); }
`;
// ---- the cut face, painted once into two sheets: how it bends and how much light it lets through; when each sac lights up
const CUT = FRUIT + `
  const H = ${HALF}.0; const WIDE = 10.6; const LONG = 44.0;
  fn warp(P: vec2f) -> vec2f { return P + 9.0 * (vec2f(noise(P * 0.016 + 3.1), noise(P * 0.016 + 41.7)) - 0.5) + 2.4 * (vec2f(noise(P * 0.07 + 13.0), noise(P * 0.07 + 71.0)) - 0.5); }
  // inside a segment: how far from its wall (px), which one, the angle from its middle, how far out
  fn cut(P: vec2f) -> vec4f {
    var b = array<f32, 11>(${CUTS.map((x) => x.toFixed(3)).join(", ")});
    let r = length(P); let a = turn(P);
    var k = 0;
    for (var i = 0; i < 10; i++) { if (a >= b[i]) { k = i; } }
    let lo = b[k]; let hi = b[k + 1]; let f = (a - lo) / (hi - lo);
    let l = r * sin(min((a - lo) * TAU, 1.5)); let h = r * sin(min((hi - a) * TAU, 1.5));
    let wall = 187.0 + 3.0 * hash1(f32(k) + 0.5) - 5.0 * pow(abs(f * 2.0 - 1.0), 3.0) - r;
    var d = smin(smin(l, h, 6.0), wall, 30.0);
    d = smin(d, r - 34.0 - 4.0 * hash1(f32(k) + 7.5), 18.0);
    return vec4f(d, f32(k), (a - 0.5 * (lo + hi)) * TAU, r);
  }
  // juice sacs are long cells: how far from the wall (0 to 0.5), a number for each, where its heart is from here
  fn sacs(w: vec2f) -> vec4f {
    let i = floor(w); let f = w - i;
    var best = 9.0; var g0 = vec2f(0.0); var h0 = vec2f(0.0);
    for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
      let g = vec2f(f32(x), f32(y)); let h = g + 0.5 + 0.88 * (hash22(i + g) - 0.5) - f; let d = dot(h, h);
      if (d < best) { best = d; h0 = h; g0 = g; }
    } }
    var e = 9.0;
    for (var y = -2; y <= 2; y++) { for (var x = -2; x <= 2; x++) {
      let g = g0 + vec2f(f32(x), f32(y)); let h = g + 0.5 + 0.88 * (hash22(i + g) - 0.5) - f; let v = h - h0;
      if (dot(v, v) > 0.0001) { e = min(e, dot(0.5 * (h0 + h), normalize(v))); }
    } }
    return vec4f(e, hash21(i + g0 + 7.7), h0);
  }
  fn narrow(r: f32) -> f32 { return pow(max(r, 20.0) / 187.0, 0.55); }
  fn grid(P: vec2f, c: vec4f) -> vec2f {
    let bend = (noise(P * 0.03 + 5.0) - 0.5) * 0.9 + (noise(P * 0.011 + 19.0) - 0.5) * 2.0;
    return vec2f(c.z * 187.0 * narrow(c.w) / WIDE + bend + c.y * 31.0 + 60.0, c.w / LONG + 0.7 * noise(vec2f(c.z * 14.0 + c.y * 13.0, 3.0)));
  }
  // the nearest seed: how far from its skin (px), where across it
  fn seed(P: vec2f) -> vec2f {
    var s = array<vec4f, ${SEEDS.length}>(${SEEDS.map((s) => `vec4f(${s.map((x) => x.toFixed(3)).join(", ")})`).join(", ")});
    var d = 99.0; var side = 0.0;
    for (var i = 0; i < ${SEEDS.length}; i++) {
      let t = s[i].x * TAU; let q = rot(P - vec2f(sin(t), cos(t)) * s[i].y, t + s[i].z) / s[i].w; // y: outwards
      let e = (length(vec2f(q.x / max(8.0 * (1.0 + 0.030 * q.y), 2.0), q.y / 18.5)) - 1.0) * 8.0;
      if (e < d) { d = e; side = q.x; }
    }
    return vec2f(d, side);
  }
  // beads of juice standing on the cut; they enlarge what is under them
  fn bead(P: vec2f) -> vec4f {
    let w = P / 27.0; let i = floor(w); let h = hash22(i + 3.3); let k = hash21(i + 11.0);
    let s = select(0.0, 2.0 + 5.0 * pow(fract(k * 7.0), 2.0), k > 0.74); let c = (i + 0.5 + 0.5 * (h - 0.5)) * 27.0;
    return vec4f(c, s, length((P - c) / max(s, 0.01) * vec2f(1.0 + 0.1 * h.x, 1.0)));
  }
  fn high(P0: vec2f) -> f32 {
    let P = warp(P0); let c = cut(P); let r = length(P0); let fl = smoothstep(1.0, 4.5, c.x); let s = sacs(grid(P, c)); let R0 = rim(turn(P0));
    let x = 1.0 - clamp(s.x / 0.47, 0.0, 1.0); let dome = sqrt(max(1.0 - x * x, 0.0)) * 0.75 + 0.25 * (1.0 - x * x);
    var h = fl * (dome * (2.5 + 1.2 * s.y) + 0.35 * noise(P * 0.22) + 0.07 * noise(P * 0.9)) - 0.8 * fl + (1.0 - fl) * (0.45 * fbm(P * 0.45, 3) + 0.15 * noise(P * 1.3));
    let sd = seed(P0);
    h = mix(h, 0.35 * h + 3.6 * sqrt(clamp(-sd.x / 8.0, 0.0, 1.0)) + 1.0, smoothstep(1.2, -1.2, sd.x));
    return h - 3.0 * smoothstep(R0 - 4.0, R0 + 1.0, r); // the peel's edge falls away
  }
  fn skin(P0: vec2f) -> f32 { let R0 = rim(turn(P0)); return smoothstep(R0 - 9.5, R0 - 6.5, length(P0) + 1.5 * (noise(P0 * 0.4) - 0.5)); }
`;
const BENDS = CUT + `
  fn mark(q: vec2f, tone: f32, seed0: f32, load: f32) -> vec4f {
    let Q = (q - 0.5) * 2.0 * H; var P0 = Q;
    let b = bead(P0); let wet = b.w < 1.0 && b.z > 0.5 && length(P0) < 184.0 && length(P0) > 44.0;
    if (wet) { P0 = b.xy + (P0 - b.xy) * (0.45 + 0.4 * b.w * b.w); }
    let e = 0.4; let h = high(P0);
    var n = normalize(vec3f((h - high(P0 + vec2f(e, 0.0))) / e, (h - high(P0 + vec2f(0.0, e))) / e, 1.0));
    let P = warp(P0); let c = cut(P); let r = length(P0); let a = turn(P0); let R0 = rim(a); let g = grid(P, c);
    let s = sacs(g); let deep = sacs(g * vec2f(0.61, 0.72) + 17.3);
    // through the flesh, and the sacs behind it
    var T = 0.47 + 0.17 * smoothstep(0.0, 0.40, s.x) + 0.30 * (s.y - 0.5) + 0.13 * (smoothstep(0.0, 0.30, deep.x) - 0.7) + 0.26 * (deep.y - 0.5);
    T += 0.14 * dot(n.xy, normalize(P0 + 0.001)) - 0.04 * dot(n.xy, vec2f(-0.6, 0.8));
    T += 0.10 * exp(-pow((s.x - 0.085) / 0.03, 2.0)) - 0.11 * smoothstep(0.07, 0.01, s.x) - 0.12 * smoothstep(90.0, 186.0, r);
    // seeds: dark in the light, with sacs lying over them
    let sd = seed(P0);
    T = mix(T, 0.92, smoothstep(3.2, 0.8, sd.x) * 0.45);
    T = mix(T, 0.13 + 0.16 * smoothstep(-1.0, -7.0, sd.x) + 0.10 * (T - 0.5) + 0.03 * noise(vec2f(sd.y * 1.1, r * 0.06)), smoothstep(1.0, -1.4, sd.x) * 0.94);
    // walls, white core, white of the peel
    let pulp = 0.5 * fbm(P * 0.30, 4) + 0.5 * fbm(P0 / max(r, 1.0) * 41.4 + r * 0.05, 3);
    T = mix(T, 0.80 + 0.2 * (pulp - 0.5), smoothstep(5.5, 2.0, c.x) * 0.55);
    T = mix(T, 0.80 + 0.22 * (pulp - 0.5) + 0.05 * (noise(P * 1.7) - 0.5) - 0.05 * smoothstep(188.0, 206.0, r), smoothstep(3.4, 0.6, c.x));
    // the peel in section: oil glands in a row
    let gx = a * 190.0; let gi = floor(gx);
    let gland = length(vec2f((gx - gi - 0.5 - 0.3 * (hash1(gi) - 0.5)) * TAU * R0 / 190.0, r - (R0 - 4.4 - 1.2 * hash1(gi + 0.3)))) / (1.6 + 0.9 * hash1(gi + 0.7));
    T = mix(T, 0.44 + 0.36 * smoothstep(1.1, 0.7, gland) - 0.12 * smoothstep(R0 - 2.5, R0, r), skin(P0));
    if (wet) { let v = (Q - b.xy) / b.z; n = normalize(vec3f(v * 1.1, sqrt(max(1.0 - dot(v, v), 0.02)))); T += 0.24 * dot(v, vec2f(0.6, -0.7)); }
    return vec4f(n.xy * 0.5 + 0.5, clamp(T, 0.0, 1.0), 1.0);
  }`;
const TIMES = CUT + `
  fn mark(q: vec2f, tone: f32, seed0: f32, load: f32) -> vec4f {
    let P0 = (q - 0.5) * 2.0 * H; let P = warp(P0); let c = cut(P); let s = sacs(grid(P, c)); let z = skin(P0);
    let heart = turn(P) + s.z * WIDE / (187.0 * narrow(c.w)) / TAU;
    return vec4f(clamp(heart + (s.y - 0.5) * 0.028, 0.004, 0.982), smoothstep(3.0, 1.0, c.x) * (1.0 - z), max(z, smoothstep(0.7, -0.7, seed(P0).x)), 1.0);
  }`;
/** the outside of the peel, 768 × 64 px of it: pores in a waxy skin */
const PORES = `
  fn hide(P: vec2f) -> f32 {
    let v = voronoi(P / 5.4); let w = voronoi(P / 2.7 + 9.0);
    return -1.5 * exp(-pow(v.x / (0.26 + 0.12 * v.z), 2.0)) * step(0.18, v.z) - 0.35 * exp(-pow(w.x / 0.3, 2.0)) + 1.5 * fbm(P * 0.10, 3);
  }
  fn mark(q: vec2f, tone: f32, seed0: f32, load: f32) -> vec4f {
    let P = q * vec2f(768.0, 64.0); let h = hide(P); let e = 0.4; let v = voronoi(P / 5.4);
    let n = normalize(vec3f((h - hide(P + vec2f(e, 0.0))) / e, (h - hide(P + vec2f(0.0, e))) / e, 1.0));
    return vec4f(n.xy * 0.5 + 0.5, 0.5 + 0.35 * exp(-pow(v.x / 0.34, 2.0)) + 0.25 * (fbm(P * 0.06, 3) - 0.5), 1.0);
  }`;

export default function ({ THREE, kit }) {
  const { clamp, lerp, hash, ease } = kit, TAU = Math.PI * 2, song = kit.song;
  const bake = (w, h, mark, wide = 1) => { const s = kit.marks(1, () => [0.5, 0.5, 0, wide, 0.8, 0.5, 0.5, 0.5], { w, h, mark }); s.show(1); return s.texture; };
  const bends = bake(1280, 1280, BENDS), times = bake(1280, 1280, TIMES), pores = bake(1536, 128, PORES, 12);

  // ---- where the song is loudest: its own table where the times fit, the sections otherwise
  const known = Math.abs(song.duration - 256) < 5 && song.lines.length > 30;
  const choruses = known ? [[58.1, 86.9], [129.6, 158.6], [209.7, 243.6]].map(([start, end]) => ({ start, end })) : song.sections.filter((s) => s.kind === "chorus");
  const big = (c) => (c === choruses[choruses.length - 1] ? 1 : c === choruses[0] ? 0.55 : 0.72);

  const flat = kit.layer();

  // ---- juice on the desk: beads that land round the slice in a chorus and dry up after it
  const SPOTS = 40, spots = [];
  for (let k = 0; spots.length < SPOTS && k < 9000; k++) {
    const h = (n) => hash(k * 3.7 + n), a = h(1) * TAU, far = 12 + 226 * h(2) ** 1.3, x = CX + 8 + Math.sin(a) * (R + far), y = CY + 3 + Math.cos(a) * (R + far);
    const s = (6.2 + 4.0 * h(3) + (h(8) > 0.62 ? 6.5 * h(9) : 0)) * (1.10 - far / 800);
    if (Math.abs(x) > 446 - s || Math.abs(y) > 240 - s || spots.some((q) => Math.hypot(q.x - x, q.y - y) < q.s + s + 18)) continue;
    const turned = Math.PI / 2 - a + (h(5) - 0.5) * 0.4;
    spots.push({ x, y, s, when: far / 238 + 0.8 * h(6), m: [0.5 + x / 960, 0.5 + y / 540, turned, (2.2 * s * (1 + 0.16 * h(4))) / 540, (1.76 * s) / 540, h(7), 0.5, ((turned / TAU) % 1 + 1) % 1] });
  }
  spots.sort((a, b) => a.when - b.when);
  const landed = kit.marks(spots.length, (i) => spots[i].m, { w: 1920, h: 1080, mark: `
    fn mark(q: vec2f, tone: f32, seed: f32, load: f32) -> vec4f {
      let v = (q - 0.5) * 2.2; let f = atan2(v.y, v.x);
      let l = length(v) * (1.0 + 0.035 * sin(f * 2.0 + tone * 40.0) + 0.025 * sin(f * 3.0 + tone * 90.0));
      let n = rot(v / max(length(v), 0.001) * min(l, 1.0), load * TAU);
      return vec4f(n * 0.5 + 0.5, tone, smoothstep(1.0, 0.90, l));
    }` });
  const desk = kit.shade(flat, TINT + `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let t = tex.art(uv); let k = t / max(t.a, 0.004); let v = (k.xy - 0.5) * 2.0;
      let c = juice(v, 0.62 + 0.12 * (k.z - 0.5));
      // they dry from the edge
      return vec4f(c.rgb, c.a * smoothstep(0.35, 0.65, t.a) * smoothstep(0.0, 0.12, 1.0 - u.dry * 1.15 - length(v) * u.dry * 0.6));
    }`, { uniforms: { dry: 0 }, textures: { art: landed.texture } });

  // ---- the slice
  const WAVE = 64, echo = new Float32Array(WAVE), wave = kit.keep(new THREE.DataTexture(new Uint8Array(WAVE * 4), WAVE, 1));
  wave.minFilter = wave.magFilter = THREE.LinearFilter; wave.needsUpdate = true;
  const slice = kit.shade(flat, TINT + FRUIT + `
    const E = vec2f(${RIM[0]}.0, ${RIM[1]}.0);
    // 1 where the peel has let go of the rim, with a torn edge
    fn gone(a: f32) -> f32 {
      let j = 0.004 * (noise(vec2f(a * 260.0, 1.0)) - 0.5);
      return clamp(smoothstep(u.right.x - 0.002, u.right.x + 0.002, a + j) * smoothstep(u.right.y + 0.002, u.right.y - 0.002, a + j) + smoothstep(u.left.x - 0.002, u.left.x + 0.002, a + j) * smoothstep(u.left.y + 0.002, u.left.y - 0.002, a + j), 0.0, 1.0);
    }
    fn paint(p0: vec2f, uv: vec2f) -> vec4f {
      let light = normalize(vec3f(-0.50, 0.62, 0.60));
      var p = p0;
      // drops running down the cut bend what is behind them
      var d = array<vec4f, 4>(u.d0, u.d1, u.d2, u.at);
      var drop = vec4f(0.0); var trail = 0.0;
      for (var i = 0; i < 4; i++) {
        let q = p0 - d[i].xy; let s = max(d[i].z, 0.01);
        let v = vec2f(q.x * (1.0 + 0.22 * clamp(q.y / s, -1.0, 2.0) * step(f32(i), 2.5)), select(q.y, q.y * 0.72, q.y > 0.0 && i < 3)) / s;
        if (length(v) < 1.0 && d[i].z > 0.6) { drop = vec4f(v, 1.0, f32(i)); p = d[i].xy + q * (0.30 + 0.5 * dot(v, v)) * -0.9; }
        let w = 0.24 * s * (0.6 + 0.6 * noise(vec2f(q.y * 0.16, f32(i)))) * smoothstep(d[i].w, d[i].w * 0.75, q.y) * step(0.0, q.y) * step(f32(i), 2.5);
        trail = max(trail, smoothstep(w + 0.7, w - 0.7, abs(q.x + 1.6 * sin(q.y * 0.045 + f32(i)))) * step(0.3, w));
      }
      let r = length(p); let a = turn(p); let bare = gone(a); let R0 = rim(a) - 8.5 * bare;

      // the cut face
      let at = p / ${HALF * 2}.0 + 0.5; let e = 0.36 / 1280.0;
      let one = 0.25 * (tex.bends(at + vec2f(e, 2.0 * e)) + tex.bends(at + vec2f(-2.0 * e, e)) + tex.bends(at + vec2f(-e, -2.0 * e)) + tex.bends(at + vec2f(2.0 * e, -e)));
      let two = tex.times(at);
      var n = vec3f((one.xy * 2.0 - 1.0) * (1.0 - 0.6 * trail), 0.0); n.z = sqrt(max(1.0 - dot(n.xy, n.xy), 0.05));
      // the third value is the peel at the rim and the seeds further in
      let white = two.g; let zest = two.b * step(192.0, r); let pip = two.b * step(r, 180.0); let flesh = step(0.5, 1.0 - max(white, zest));
      // how far the light has come: sac by sac in the flesh, softly in the white, a little of it round the corner at twelve
      let corner = smoothstep(-7.0, 5.0, 14.0 * (noise(p * 0.035) - 0.5) + r * sin(clamp(select(a, a - 1.0, a > 0.5) * TAU, -1.5, 1.5))); let round = smoothstep(0.90, 0.985, u.lit);
      let soft = smoothstep(a - 0.012, a + 0.012, u.lit * 1.03 - 0.013) * mix(1.0, max(corner, round), step(a, 0.25)) + corner * step(0.75, a) * smoothstep(0.0, 0.02, u.lit) * (1.0 - round);
      let when = mix(a, two.r, flesh);
      let on = mix(clamp(soft, 0.0, 1.0), smoothstep(when - 0.002, when + 0.008, u.lit), flesh);
      let fresh = on * exp(-max(u.lit - when, 0.0) * 30.0);
      let diff = clamp(dot(n, light), 0.0, 1.0); let T = one.b;
      // a small lamp in the middle never goes out; the bass travels outwards from it, through the hearts of the sacs
      let beat = tex.wave(vec2f(clamp(r / ${R}.0, 0.01, 0.99), 0.5)).x;
      let ember = smoothstep(0.42, 0.62, T * 1.5 * exp(-max(r - 34.0, 0.0) / (24.0 + 34.0 * beat))) + 0.75 * u.flood * smoothstep(0.42, 0.60, T);
      let glow = max(on, clamp(ember, 0.0, 1.0) * flesh * (1.0 - pip));
      let lamp = 0.97 + 0.22 * exp(-r * r / 12000.0) + 0.12 * fresh + 0.12 * beat * on + 0.05 * u.flood + 0.06 * u.whole;
      // in the shade light falls on it; where the song has been, light comes through it
      let warm = ramp(mix(0.17 + 0.80 * T, 0.28 + 0.72 * T, u.whole) * lamp + 0.10 * (diff - 0.5));
      let shaded = mix(cool(0.12 + 0.66 * T + 0.42 * (diff - 0.58)), milk(0.55 + 0.75 * (diff - 0.55)), pip);
      var c = mix(shaded, warm, glow);
      let mid = smoothstep(42.0, 32.0, r);
      c = mix(c, mix(milk(0.70 + 0.75 * (T - 0.80) + 0.80 * (diff - 0.60)), chalk(0.80 + 0.90 * (T - 0.80) + 0.40 * (diff - 0.60) + 0.10 * beat), max(on, mid)), white);
      c = mix(c, rind(0.30 + 0.85 * (T - 0.44) + 0.55 * (diff - 0.45) + 0.22 * on), zest);
      // wet: a window up on the left stands in every sac
      let m = reflect(vec3f(0.0, 0.0, -1.0), normalize(vec3f(n.xy + u.look * 0.05, n.z)));
      let win = smoothstep(mix(0.24, 0.34, glow), mix(0.50, 0.66, glow), exp(-pow((m.x + 0.47) / 0.20, 2.0) - pow((m.y - 0.56) / 0.24, 2.0)));
      c = mix(c, vec3f(1.0, 1.0, 0.95), win * smoothstep(0.26, 0.40, T) * mix(0.92, 0.0, max(white, zest)));
      c = mix(c, c * 1.03, trail);

      // the button: pressed into the white middle
      let s0 = p / (1.0 + 0.10 * u.over);
      let s1 = vec2f(s0.x - 2.0, abs(s0.y)); let k0 = max(dot(s1, vec2f(0.5, 0.866)), -s1.x) - 7.6;
      let tri = select(k0, min(sdSegment(s1, vec2f(-7.6, 0.0), vec2f(-7.6, 13.2)), sdSegment(s1, vec2f(-7.6, 13.2), vec2f(15.2, 0.0))), k0 > 0.0) - 1.2;
      let bars = min(sdBox(s0 - vec2f(-7.6, 0.0), vec2f(4.6, 14.0), 0.8), sdBox(s0 - vec2f(7.6, 0.0), vec2f(4.6, 14.0), 0.8));
      let sign = mix(tri, bars, u.go) + 0.7 * (noise(p * 0.5) - 0.5);
      let dent = smoothstep(3.0, 0.0, sign) * smoothstep(-1.0, 0.6, sign);
      c = mix(c, c * (1.0 + 0.22 * dot(normalize(s0 + 0.001), vec2f(0.5, -0.7))), dent);
      c = mix(c, vec3f(0.115, 0.095, 0.012) * (0.85 + 0.5 * noise(p * 0.9)), smoothstep(0.6, -0.6, sign));

      // the peel round the side, or the white under it
      let A = dot(E, E); let B = dot(p, E); let q = B * B - A * (dot(p, p) - R0 * R0);
      let k = clamp((B - sqrt(max(q, 0.0))) / A, 0.0, 1.0); let out = normalize(p - E * k); let b = turn(out);
      let hide = tex.pores(vec2f(fract(b + 0.2) * 1.5, k * ${(DEPTH / 64).toFixed(3)} + 0.1));
      let along = vec2f(out.y, -out.x);
      let bump = normalize(vec3f(out * 0.96 + along * (hide.x * 2.0 - 1.0) * 0.9, 0.28 + (hide.y * 2.0 - 1.0) * 0.5));
      let shine = smoothstep(b - 0.012, b + 0.012, u.lit) * 0.16;
      let w = clamp(dot(bump, light), 0.0, 1.0);
      let bare2 = gone(b);
      var side = rind(0.04 + 0.70 * w + shine + 0.55 * (hide.z - 0.5) - 0.06 * k) + vec3f(0.9, 0.95, 0.80) * pow(clamp(dot(reflect(-light, bump), vec3f(0.25, 0.1, 0.96)), 0.0, 1.0), 24.0) * 0.6;
      side = mix(side, milk(0.55 + 0.45 * clamp(dot(vec3f(out, 0.3), light), 0.0, 1.0) + shine + 0.30 * (fbm(vec2f(b * 700.0, k * 9.0), 3) - 0.5) - 0.16 * k), bare2);
      let hull = length(p - E * clamp(dot(p, E) / A, 0.0, 1.0)) - R0;
      let face = r - R0;
      let cover = inside(face);
      c = mix(side * (1.0 - 0.22 * smoothstep(2.2, 0.0, face)), c, cover);
      var o = vec4f(c, max(cover, inside(hull)));

      // juice gathers under the slice, hangs and falls
      var f = array<vec4f, 3>(u.f0, u.f1, u.f2);
      for (var i = 0; i < 3; i++) {
        let s = max(f[i].z, 0.01); let v = vec2f(p0.x - f[i].x, (p0.y - f[i].y) * select(1.0, 0.70, p0.y > f[i].y)) / s;
        let joined = smin((length(v) - 1.0) * s, hull + 1.5, 8.0 * f[i].w + 0.01);
        let wet = smoothstep(0.6, -0.6, joined) * step(0.5, f[i].z) * step(length(v), 2.6) * step(-0.8, hull);
        let j = juice(v * min(1.0, 0.84 / max(length(v), 0.001)), 0.62);
        o = over(o, vec4f(j.rgb, wet * max(j.a, 0.85)));
      }

      // the drop itself
      if (drop.z > 0.5) {
        let j = juice(drop.xy, 0.62);
        let edge = smoothstep(1.0, 0.86, length(drop.xy));
        o = vec4f(mix(o.rgb, mix(c, j.rgb, select(0.55, 0.94, drop.w > 2.5)), edge), max(o.a, edge * step(2.5, drop.w)));
      }
      return o;
    }`, { w: 500, h: 540, x: CX, y: CY, uniforms: { f0: [0, 0, 0, 0], f1: [0, 0, 0, 0], f2: [0, 0, 0, 0], lit: 0, flood: 0, whole: 0, go: 0, over: 0, look: [0, 0], right: [2, 2], left: [2, 2], d0: [0, 0, 0, 0], d1: [0, 0, 0, 0], d2: [0, 0, 0, 0], at: [0, 0, 0, 0] }, textures: { bends, times, pores, wave } });

  // the maker's note, once, along the white of the peel
  const NOTE = { size: 12.5, font: "mincho", weight: 600, spacing: 0.10, color: "#1a1503" };
  const sign = kit.text(flat, " ", NOTE);
  sign.position.set(CX, CY, 0);
  const inscribe = (s) => {
    sign.set(s);
    const q = 193.2, k = Math.min(1, 280 / sign.w), middle = -0.79;
    for (const c of sign.chars) { const a = middle + (c.home.x * k) / q; c.x = q * Math.sin(a) - c.home.x; c.y = q * Math.cos(a) - c.home.y; c.rot = -a; c.scale = k; }
  };

  // ---- the peel: in a chorus it lets go of the rim and hangs down in a long curl. A strip with two faces and two edges.
  const N = 150;
  const curl = (mirror) => {
    const g = new THREE.BufferGeometry(), pos = new Float32Array((N + 1) * 8 * 3), uv = new Float32Array((N + 1) * 8 * 2), idx = [];
    for (let i = 0; i <= N; i++) for (let f = 0; f < 4; f++) for (let e = 0; e < 2; e++) { const v = i * 8 + f * 2 + e; uv[v * 2] = i / N; uv[v * 2 + 1] = f + (e ? 0.98 : 0.02); }
    for (let i = 0; i < N; i++) for (let f = 0; f < 4; f++) { const a = i * 8 + f * 2, b = a + 8; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    const frame = kit.keep(new THREE.DataTexture(new Uint16Array((N + 1) * 3 * 4), N + 1, 3, THREE.RGBAFormat, THREE.HalfFloatType));
    frame.minFilter = frame.magFilter = THREE.LinearFilter;
    const mesh = kit.shade(flat, TINT + `
      fn paint(p: vec2f, uv: vec2f) -> vec4f {
        let f = floor(uv.y); let v = uv.y - f; let x = (uv.x * ${N}.0 + 0.5) / ${N + 1}.0; let s = uv.x * u.long;
        let N0 = tex.frame(vec2f(x, 0.1667)).xyz; let T = tex.frame(vec2f(x, 0.5)).xyz; let B = tex.frame(vec2f(x, 0.8333)).xyz;
        let light = normalize(vec3f(-0.50, 0.62, 0.60)); let eye = normalize(vec3f(0.42, 0.18, 0.89));
        let hide = tex.pores(vec2f(clamp(s / 768.0, 0.0, 1.0), 0.08 + v * 0.6));
        let n = normalize(N0 + T * (hide.x * 2.0 - 1.0) * 0.8 + B * (hide.y * 2.0 - 1.0) * 0.8);
        let w = dot(n, light);
        let zest = rind(0.20 + 0.60 * max(w, 0.0) - 0.20 * max(-w, 0.0) + 0.60 * (hide.z - 0.5)) + vec3f(0.9, 0.95, 0.80) * pow(clamp(dot(reflect(-light, n), eye), 0.0, 1.0), 22.0) * 0.75;
        let fibre = fbm(vec2f(s * 0.10, v * 9.0), 3) + 0.4 * noise(vec2f(s * 0.7, v * 24.0));
        let b = -dot(N0, light);
        let white = milk(0.74 + 0.30 * max(b, 0.0) - 0.34 * max(-b, 0.0) + 0.26 * (fibre - 0.7) - 0.16 * pow(abs(v * 2.0 - 1.0), 4.0));
        // the edge: a thin line of peel, then the white
        let t = select(v, 1.0 - v, f > 2.5); let cut = mix(rind(0.30), milk(0.80 + 0.2 * (fibre - 0.7)), smoothstep(0.25, 0.42, t));
        return vec4f(select(select(cut, white, f > 1.5 && f < 2.5), zest, f < 0.5), 1.0);
      }`, { geometry: g, depth: true, uniforms: { long: 1 }, textures: { pores, frame } });
    mesh.visible = false;
    const half = THREE.DataUtils.toHalfFloat, data = frame.image.data;
    /** a0: where the peel was cut, a1: where it still holds (radians from the top, outwards); lift, aim: which way it grows at first, and at its end; arch: how slowly it bends (px) */
    return { mesh, hang(a0, a1, lift, aim, arch, sway, spring) {
      const free = R * (a1 - a0) * 1.95, long = Math.max(free, 1), step = long / N;
      let x = CX + R * Math.sin(a1), y = CY + R * Math.cos(a1), a = Math.atan2(Math.sin(a1), -Math.cos(a1)), phi = 0;
      const ax = [x, y], n = [0, 0, 0], t = [0, 0, 0], c = [0, 0, 0], last = [0, 0, 0];
      let first = true;
      for (let i = 0; i <= N; i++) {
        const s = i * step, bend = ease.smooth((s - 26) / 130), tip = clamp((long - s) / 70), rho = (31 - 9 * (1 - tip)) * bend * clamp(long / 260), om = (bend * (1 + 0.35 * (1 - tip)) * spring) / 38;
        a += ((lerp(lift, aim, ease.smooth((s - 90) / 170)) + sway - Math.max(0, ax[1] - 105) / 60 - Math.max(0, ax[0] - 338) / 34 - a) * step) / arch;
        const fwd = Math.sqrt(Math.max(0.12, 1 - (rho * om) ** 2)), dx = Math.cos(a), dy = Math.sin(a), ux = dy, uy = -dx, cs = Math.cos(phi), sn = Math.sin(phi);
        c[0] = ax[0] + rho * cs * ux; c[1] = ax[1] + rho * cs * uy; c[2] = -DEPTH / 2 + rho * sn;
        n[0] = cs * ux; n[1] = cs * uy; n[2] = sn;
        if (first) { t[0] = dx; t[1] = dy; t[2] = 0; first = false; } else { let q = 0; for (let k = 0; k < 3; k++) { t[k] = c[k] - last[k]; } q = t[0] * n[0] + t[1] * n[1] + t[2] * n[2]; for (let k = 0; k < 3; k++) t[k] -= q * n[k]; const m = Math.hypot(t[0], t[1], t[2]) || 1; for (let k = 0; k < 3; k++) t[k] /= m; }
        last[0] = c[0]; last[1] = c[1]; last[2] = c[2];
        const b = [t[1] * n[2] - t[2] * n[1], t[2] * n[0] - t[0] * n[2], t[0] * n[1] - t[1] * n[0]];
        const w = (DEPTH / 2) * lerp(1, 0.72, bend) * Math.sqrt(clamp((long - s) / 46)) * (1 + 0.06 * Math.sin(s * 0.09)), th = 5.5 * clamp((long - s) / 30 + 0.25);
        const put = (v, e, k) => { const X = c[0] + b[0] * w * e - n[0] * th * k, Y = c[1] + b[1] * w * e - n[1] * th * k, Z = c[2] + b[2] * w * e - n[2] * th * k; pos[v * 3] = (mirror ? 2 * CX - X : X) - (Z * RIM[0]) / DEPTH; pos[v * 3 + 1] = Y - (Z * RIM[1]) / DEPTH; pos[v * 3 + 2] = Z; };
        const v = i * 8;
        put(v, 1, 0); put(v + 1, -1, 0); put(v + 2, 1, 0); put(v + 3, 1, 1); put(v + 4, 1, 1); put(v + 5, -1, 1); put(v + 6, -1, 1); put(v + 7, -1, 0);
        [n, t, b].forEach((q, row) => { const o = (row * (N + 1) + i) * 4; data[o] = half(mirror ? -q[0] : q[0]); data[o + 1] = half(q[1]); data[o + 2] = half(q[2]); });
        ax[0] += dx * fwd * step; ax[1] += dy * fwd * step; phi += om * step;
      }
      g.attributes.position.needsUpdate = true; frame.needsUpdate = true; mesh.set({ long });
    } };
  };
  const right = curl(false), left = curl(true);

  // ---- oil bursts from the peel where it bends: a fine spray over the desk
  const drop = kit.canvas(64, 64, (g) => {
    g.beginPath(); g.arc(32, 32, 30, 0, 7); g.clip();
    const body = g.createLinearGradient(16, 8, 46, 56);
    body.addColorStop(0, "#e2ac00"); body.addColorStop(0.45, "#ffe00a"); body.addColorStop(0.8, "#fff796"); body.addColorStop(1, "#ffee50");
    g.fillStyle = body; g.fillRect(0, 0, 64, 64);
    g.lineWidth = 4; g.strokeStyle = "#b88a00"; g.beginPath(); g.arc(32, 32, 30, 2.4, 5.6); g.stroke();
    g.lineCap = "round"; g.lineWidth = 4.5; g.strokeStyle = "#fffef0"; g.beginPath(); g.arc(32, 32, 22, 0.45, 1.5); g.stroke();
    g.fillStyle = "#ffffff"; g.translate(22, 19); g.rotate(-0.62); g.beginPath(); g.roundRect(-8, -4.5, 16, 9, 3); g.fill();
  }, 2);
  const spray = 30;
  /** how far the peel has let go at a time (0 to 1) */
  const opened = (c, t) => ease.inOut((t - c.start) / Math.min(7, (c.end - c.start) * 0.5)) * (1 - ease.inOut((t - c.end) / 2.2));
  kit.particles(flat, spray, { shape: drop }, (p, i, m) => {
    const L = 0.8 + 0.9 * hash(i * 1.3), k = Math.floor((m.t - i * 0.37) / L), born = k * L + i * 0.37, age = m.t - born, c = choruses.find((x) => born >= x.start + 0.1 && born < x.end - 0.2), h = (n) => hash(k * 17.1 + i * 3.3 + n);
    p.alpha = 0;
    if (!c || h(0) > big(c) + 0.1) return;
    // most of it where the peel is just tearing off, the rest anywhere round the rim
    const size = big(c), side = size === 1 && i % 2 ? -1 : 1, at = i % 5 < 3 ? side * lerp(side > 0 ? 0.62 : 0.95, side > 0 ? lerp(1.25, 1.93, size) : 1.78, opened(c, born)) : h(1) * TAU, way = at + (h(2) - 0.5) * 1.5, v = (150 + 520 * h(3) ** 2) * (0.7 + 0.5 * size), T = 0.42, e = Math.exp(-age / T), g = 260;
    p.x = CX + Math.sin(at) * (R + 4) + Math.sin(way) * v * T * (1 - e); p.y = CY + Math.cos(at) * (R + 4) + Math.cos(way) * v * T * (1 - e) - 0.5 * g * age * age;
    p.size = (12 + 10 * h(4) ** 2) * clamp(0.8 + age * 4);
    p.alpha = clamp(age * 40) * clamp((L - age) * 24) * clamp((444 - Math.abs(p.x)) / 5) * clamp((250 - Math.abs(p.y)) / 5);
  });

  // ---- the words: a mourning ribbon, black satin, unrolled across the slice for every line
  const front = kit.layer(), wordless = !song.lines.length && !!song.title;
  // a song without words: its title is what the ribbon carries
  const lines = wordless ? [{ i: 0, text: song.title, start: 0.6, end: song.duration + 60 }] : song.lines;
  const RIBBON = `
    fn mid(x: f32) -> f32 { let o = max(abs(x) - 200.0, 0.0); return 2.2 * sin(x * 0.012 + u.now * 0.55 + u.seed) - o * o * 0.00055 + o * 0.030 * sin(x * 0.019 - u.now * 0.8 + u.seed * 1.7); }
    // the cloth: taut over the slice, in soft folds beyond it
    fn cloth(q: vec2f) -> f32 {
      let far = smoothstep(130.0, 380.0, abs(q.x)); let n = noise(vec2f(q.x * 0.008 + u.seed * 3.0, 4.0)); let k = noise(vec2f(q.x * 0.013 + 40.0, u.seed));
      return (2.6 + 9.5 * far) * sin(q.x * 0.026 + 0.75 * q.y + 3.0 * n + u.now * 0.40) + (0.9 + 3.4 * far) * sin(q.x * 0.058 - 1.05 * q.y + 3.0 * k - u.now * 0.55) - 5.0 * q.y * q.y + 1.2 * far * sin(q.y * 5.0 + q.x * 0.018 + u.seed);
    }
    fn satin(q: vec2f, y: f32) -> vec3f {
      let h = cloth(q); let hx = (cloth(q + vec2f(1.5, 0.0)) - h) / 1.5; let hy = (cloth(q + vec2f(0.0, 0.03)) - h) / (0.03 * ${RH}.0);
      // long threads: the shine runs in bands across them
      let T = normalize(vec3f(1.0, 0.0, hx)); let d = dot(T, normalize(vec3f(-0.34, 0.34, 1.0))); let k = max(1.0 - d * d, 0.0);
      let up = clamp(0.62 - hy * 1.9, 0.12, 1.5);
      let row = floor(y / 2.1); let thread = 0.5 + 0.5 * cos(y * TAU / 2.1); let run = fract(q.x / 13.0 + row * 0.38 + 0.2 * hash1(row));
      let weave = (0.70 + 0.30 * thread) * (0.84 + 0.16 * smoothstep(0.0, 0.12, run) * smoothstep(1.0, 0.86, run));
      return vec3f(0.034, 0.030, 0.020) + vec3f(0.56, 0.515, 0.335) * (pow(k, 40.0) * 0.72 + pow(k, 7.0) * 0.23) * up * weave;
    }
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let y = p.y - mid(p.x);
      let loose = smoothstep(200.0, 430.0, abs(p.x));
      let edge = ${RH}.0 * (1.0 - loose * (0.04 + 0.12 * noise(vec2f(p.x * 0.017 + u.seed, 1.0 + step(0.0, y) * 7.0))));
      let v = clamp(abs(y) / edge, 0.0, 1.0); let q = vec2f(p.x, y / ${RH}.0);
      // the left end is torn across, the right one cut to a swallow's tail; both are frayed
      let lane = floor(y / 1.3); let hair = hash21(vec2f(lane, u.seed)); let wild = 2.5 * sin(p.x * 0.35 + lane);
      let e0 = p.x - u.ends.x - 15.0 * (q.y + 1.0) - 5.0 * noise(vec2f(q.y * 3.0, u.seed)); let e1 = u.ends.y - 32.0 * (1.0 - v) - p.x;
      let threads = smoothstep(0.35, 0.65, 0.5 + 0.5 * cos((y + 0.25 * wild) * TAU / 1.3));
      let tail = max(smoothstep(-0.6, 0.6, min(e0, e1)), max(smoothstep(-0.6, 0.6, e0 + 13.0 * pow(hair, 2.5)) * step(e0, 0.0), smoothstep(-0.6, 0.6, e1 + 6.0 * pow(hair, 3.0)) * step(e1, 0.0)) * threads);
      let body = smoothstep(0.6, -0.6, abs(y) - edge - 0.22 * sin(p.x * 2.4));
      // unrolled from the left; taken up again from the left
      let from0 = u.span.x; let tip = u.span.y;
      let there = smoothstep(0.7, -0.7, p.x - tip) * smoothstep(-0.7, 0.7, p.x - from0);
      var c = satin(q, y);
      // the woven border: ribbed, and it catches the light
      let rib = 0.5 + 0.5 * cos(p.x * TAU / 2.4); let rim0 = smoothstep(edge - 3.6, edge - 2.8, abs(y));
      c = mix(c, c * 0.7 + vec3f(0.150, 0.136, 0.084) * (0.5 + 0.7 * rib) * (0.75 + 0.6 * step(0.0, y)), rim0 * 0.85);
      c = c * (1.0 - 0.5 * smoothstep(1.8, 0.4, abs(abs(y) - edge + 4.6)));
      c = c * (0.55 + 0.45 * smoothstep(0.0, 26.0, tip - p.x));
      var o = vec4f(c, body * tail * there);
      // the roll it comes from, and goes back to
      for (var i = 0; i < 2; i++) {
        let at = select(from0, tip, i == 0); let big = max(select(u.rolls.x, u.rolls.y, i == 0), 0.1); let on = step(3.0, big) * smoothstep(3.0, 6.0, big);
        let x = (p.x - at) / big; let d = max(abs(x) - 1.0, (abs(y) - ${RH + 1}.5) / big);
        let g = exp(-pow((x + 0.42) / 0.20, 2.0)) * 0.48 + exp(-pow((x - 0.58) / 0.12, 2.0)) * 0.14;
        o = over(o, vec4f(vec3f(0.030, 0.027, 0.018) + vec3f(0.62, 0.57, 0.38) * g * (0.8 + 0.2 * cos(y * TAU / 2.1)), smoothstep(0.7 / big, -0.7 / big, d) * on));
      }
      // its shadow on the slice
      let c0 = rot(p, u.tilt) + vec2f(0.0, ${RY}.0) - vec2f(${CX + 8}.0, ${CY + 3}.0);
      let onto = smoothstep(${R + 8}.0, ${R - 2}.0, length(c0)) * smoothstep(-6.0, 14.0, tip - p.x) * smoothstep(-6.0, 14.0, p.x - from0);
      let fall = exp(-max(abs(y + 5.0) - ${RH}.0, 0.0) / 4.5) * 0.50 * onto;
      return over(vec4f(0.30, 0.22, 0.0, fall), o);
    }`;
  const cloth = { h: 200, y: RY, w: 960, uniforms: { ends: [-400, 400], span: [-500, 500], rolls: [0, 0], seed: 0, tilt: 0 } };
  const under = kit.shade(front, RIBBON, cloth), band = kit.shade(front, RIBBON, cloth);

  const LEAD = 0.45, HOLD = 1.5, SIZE = 46, MAX = 742;
  /** as wide as its words need, and always well past the slice on both sides */
  const fit = (w) => Math.min(clamp(640 / w, 1, 1.17), MAX / w);
  const ends = (l) => { const wide = [...l.text].reduce((a, c) => a + (c.charCodeAt(0) < 256 ? 0.55 : 1) * SIZE * 1.03, 0), w = (wide * fit(wide)) / 2, k = hash(l.i + 0.5) * 22; return [-clamp(w + 74, 366 + k, 438), clamp(w + 74, 388 - k, 438)]; };
  const tilt = (l) => (hash(l.i * 1.7 + 3) - 0.5) * 0.05, seedOf = (l) => (l.i * 1.9) % 6.2;
  const laid = (l) => ({ ends: ends(l), seed: seedOf(l), tilt: tilt(l) });
  /** which line has the ribbon, how far it is unrolled, how much of it is taken up again: all from the song's time */
  const ribbon = (t) => {
    let l = null;
    for (const x of lines) { if (x.start - LEAD > t) break; l = x; }
    if (!l) return { l, drawn: 0, gone: 0 };
    const next = lines[l.i + 1], leaves = !next || next.start - l.end > HOLD + 1.0, prev = lines[l.i - 1];
    return { l, drawn: ease.inOut((t - l.start + LEAD) * 1.75), gone: leaves ? ease.inOut((t - l.end - HOLD) * 1.3) : 0, before: prev && l.start - prev.end <= HOLD + 1.0 ? prev : null };
  };
  /** the piece of it that lies there, and how thick the rolls at its two ends are; a new one takes up the one before it */
  const lying = () => {
    const [x0, x1] = ends(now.l), [y0, y1] = now.before ? ends(now.before) : [x0, x1];
    now.span = [now.gone > 0 ? lerp(x0 - 20, x1 + 10, now.gone) : -500, now.drawn < 1 ? lerp(Math.min(x0, y0) + 14, Math.max(x1, y1) + 20, now.drawn) : 500];
    now.rolls = [now.gone > 0 && now.gone < 1 ? (3 + 15 * now.gone) * clamp((1 - now.gone) * 14) : 0, now.drawn > 0 && now.drawn < 1 ? (3 + 18 * (1 - now.drawn)) * clamp((1 - now.drawn) * 14) * clamp(0.3 + now.drawn * 30) : 0];
  };
  let now = { l: null, drawn: 0, gone: 0 };
  const sway = (x, t, seed) => { const o = Math.max(0, Math.abs(x) - 200); return 2.2 * Math.sin(x * 0.012 + t * 0.55 + seed) - o * o * 0.00055 + o * 0.03 * Math.sin(x * 0.019 - t * 0.8 + seed * 1.7); };
  const LETTERS = {
    font: "headline", weight: 700, size: SIZE, spacing: 0.03, color: OCHRE, sungColor: YELLOW, rough: 0.35, relief: 0.7, lead: LEAD, hold: HOLD, tail: 0.8,
    place(text, l) { text.scale.setScalar(fit(text.w)); text.position.set(0, RY, 0); text.rotation.z = tilt(l); },
  };
  const lay = (c, text, line, t) => {
    const k = text.scale.x, x = c.home.x * k, seed = seedOf(line), w = c.w * k * 0.5;
    // a letter shows when the roll has left it, and is gone when the next one touches it
    const { span: [start, tip], rolls: [r0, r1] } = now.l ? now : { span: [0, 0], rolls: [0, 0] };
    c.alpha = line === now.l ? clamp((tip - r1 * 0.6 - x - w * 0.5) / 12) * clamp((x - w * 0.8 - start - r0) / 8) : now.l && line === now.before ? clamp((x - w * 0.8 - tip - r1) / 8) : 0;
    c.x = 0; c.y = sway(x, t, seed) / k; c.rot = (sway(x + 4, t, seed) - sway(x - 4, t, seed)) / 8; c.scale = 1;
  };
  kit.lyrics(front, LETTERS, (c, s) => lay(c, s.text, s.line, s.m.now));
  const title = wordless ? kit.text(front, song.title, { ...LETTERS, color: YELLOW }) : null;
  if (title) LETTERS.place(title, lines[0]);
  // the letters are woven in: threads and folds run on through them (only where letters can be, not on drops beyond the ends)
  const woven = kit.shade(front, `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let row = floor(p.y / 2.1); let f = fract(p.x / 7.0 + row * 0.38);
      let k = 0.80 + 0.20 * (0.5 + 0.5 * cos(p.y * TAU / 2.1)) - 0.10 * smoothstep(0.12, 0.0, min(f, 1.0 - f));
      return vec4f(vec3f(k), smoothstep(u.span.x, u.span.x + 24.0, p.x) * smoothstep(u.span.y, u.span.y - 24.0, p.x));
    }`, { w: 800, h: 76, y: RY, blend: "multiply", uniforms: { span: [0, 0] } });

  kit.controls({ play: { x: CX, y: CY, r: 36 }, seek: { x: CX, y: CY, r: 206, start: Math.PI / 2, turn: -TAU, reach: 17 } });
  kit.post({ shadow: 0.34 });

  let loud = 0, over = 0, grip = 0, note = "", shift = 0, wideOf = -1;
  const look = [0, 0];
  return {
    frame(m) {
      const t = m.t;
      loud = kit.follow(loud, Math.max(m.level, m.energy * 0.6) * m.play, 0.5, m.dt);
      over = kit.follow(over, m.hover === "play" ? 1 : 0, 0.08, m.dt); grip = kit.follow(grip, m.hover === "seek" ? 1 : 0, 0.08, m.dt);
      look[0] = kit.follow(look[0], m.pointer.inside ? m.pointer.x / 300 : 0, 0.25, m.dt); look[1] = kit.follow(look[1], m.pointer.inside ? m.pointer.y / 270 : 0, 0.25, m.dt);

      // the bass, travelling outwards: 0.55 s from the middle to the rim
      shift += (m.dt / 0.55) * WAVE;
      const n = Math.min(WAVE, Math.floor(shift)); shift -= Math.floor(shift);
      if (n) { echo.copyWithin(n, 0); echo.fill(m.bass, 0, n); for (let i = 0; i < WAVE; i++) wave.image.data[i * 4] = 255 * clamp(echo[i]); wave.needsUpdate = true; }

      // the chorus: how far the peel has let go, how much juice is on the desk
      const c = choruses.find((x) => t >= x.start - 0.2 && t < x.end + 2.4), size = c ? big(c) : 0;
      const open = c ? opened(c, t) : 0;
      const flood = c ? size * ease.smooth((t - c.start) / 1.2) * (1 - ease.smooth((t - c.end) / 2.2)) : 0;
      desk.visible = !!c;
      if (c) { landed.show(landed.n * size * ease.out((t - c.start) / Math.min(10, (c.end - c.start) * 0.75))); desk.set({ dry: clamp((t - c.end) / 2.3) }); }
      const FROM = 0.62, FROM2 = 0.95, TO = lerp(1.25, 1.93, size), swing = 0.05 * Math.sin(m.now * 1.1) + 0.03 * Math.sin(m.now * 2.3), bounce = 1 + 0.05 * m.bass;
      const holdR = lerp(FROM, TO, open), both = c && size === 1 ? open : 0, holdL = lerp(FROM2, 1.78, both);
      right.mesh.visible = open > 0.02; left.mesh.visible = both > 0.02;
      if (right.mesh.visible) right.hang(FROM, holdR, lerp(0.3, 1.25, open * size), -0.7, 70, swing, bounce);
      if (left.mesh.visible) left.hang(FROM2, holdL, 0.5, -0.9, 62, -swing * 0.8, bounce);

      // drops: one gathers high on the cut, holds, then runs
      const drops = [0, 1, 2].map((j) => {
        const T = 6.4 + j * 1.7, k = Math.floor((t + j * 2.9) / T), q = (t + j * 2.9) / T - k, a = (hash(k * 5.1 + j) - 0.5) * 2.2, far = 95 + 80 * hash(k * 3.3 + j), side = Math.sin(a) * far, x = Math.sign(side || 1) * Math.max(54 + 13 * j, Math.abs(side)), y0 = Math.cos(a) * far, floor = -Math.sqrt(Math.max(0, 200 * 200 - x * x));
        const s = (5.0 + 4.0 * hash(k + j * 9)) * clamp((loud - 0.22) * 3.2) * ease.out(q * 5) * (1 - ease.in((q - 0.9) * 10)), run = ease.in((q - 0.25) / 0.7) * 0.7 + 0.3 * ease.smooth((q - 0.2) / 0.5);
        return [x + 2.5 * Math.sin(q * 17 + j), lerp(y0, floor, run), s, 90 * run + 0.01];
      });
      const falling = [-34, 10, 47].map((x0, j) => {
        const T = 4.1 + j * 1.35, k = Math.floor((t + j * 1.7) / T), at = t + j * 1.7 - k * T, x = x0 + 16 * (hash(k * 3.1 + j) - 0.5), y0 = -Math.sqrt(R * R - x * x), s = (6 + 2.5 * hash(k * 7 + j)) * clamp((loud - 0.3) * 3), grow = ease.inOut(at / (T - 0.6)), fell = Math.max(0, at - T + 0.6);
        const y = y0 - s * (grow * 2.0 - 0.9) - 420 * fell * fell * 1.6;
        return [x, y, y < -258 ? 0 : s * grow, fell ? 0 : 1];
      });
      const along = m.p * TAU, last = song.duration - t;
      slice.set({
        lit: m.p, flood, whole: song.duration ? 1 - ease.smooth((last - 0.6) / 3.5) : 0, go: m.playing ? 1 : 0, over, look,
        right: open > 0.02 ? [FROM / TAU, holdR / TAU] : [2, 2], left: both > 0.02 ? [1 - holdL / TAU, 1 - FROM2 / TAU] : [2, 2],
        d0: drops[0], d1: drops[1], d2: drops[2], at: [Math.sin(along) * 207, Math.cos(along) * 207, 11.5 + 3 * grip, 0.01],
        f0: falling[0], f1: falling[1], f2: falling[2],
      });

      now = ribbon(t);
      if (now.l && now.l.i !== wideOf) { wideOf = now.l.i; band.set(laid(now.l)); band.rotation.z = woven.rotation.z = tilt(now.l); if (now.before) { under.set(laid(now.before)); under.rotation.z = tilt(now.before); } }
      if (now.l) { lying(); const { span, rolls } = now; band.set({ span, rolls }); const both = now.before && now.drawn < 1, [x0, x1] = ends(now.l), [y0, y1] = both ? ends(now.before) : [x0, x1]; woven.set({ span: [Math.max(span[0], Math.min(x0, y0) + 50), Math.min(both ? 500 : span[1], Math.max(x1, y1) - 50)] }); under.set({ span: [span[1], 500], rolls: [0, 0] }); }
      band.visible = woven.visible = !!now.l && now.gone < 1 && now.drawn > 0; under.visible = !!now.before && now.drawn < 1;

      if (title) for (const c of title.chars) lay(c, title, lines[0], m.now);

      const says = m.pointer.inside ? `${kit.time(t)} / ${kit.time(m.duration)}` : [wordless ? "" : song.title, song.artist].filter(Boolean).join("　") || " ";
      if (says !== note) { note = says; inscribe(says); }
    },
  };
}
