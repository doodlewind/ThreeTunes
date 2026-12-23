export const about = {
  name: "晨光画室",
  note: "一座木画架立在桌面上，空白画布随着歌一笔一笔铺满群青，副歌时颜料刷出画布，落到四周。",
  palette: ["#1f35c4", "#111a66", "#e9ebe6", "#f0c25c"],
};

// ───────────── shared WGSL: thick brush strokes on a jittered grid ─────────────
const PAINT = `
  fn flow(c: vec2f, L: vec2f) -> vec2f {
    let d = c - L;
    let r = length(d) + 1.0;
    let wave = normalize(vec2f(1.0, 0.75 * sin(c.x * 0.0085 + c.y * 0.012 + 0.6) + 0.25 * sin(c.x * 0.021 - 1.0)));
    let turn = vec2f(-d.y, d.x) / r;
    return normalize(mix(wave, turn, exp(-r / 110.0)) + vec2f(0.002, 0.001));
  }
  fn spot(ci: vec2f, cell: f32, seed: f32) -> vec2f {
    return (ci + 0.5 + (hash22(ci + seed) - 0.5) * 0.7) * cell;
  }
  fn aim(c: vec2f, h: f32, L: vec2f) -> vec2f {
    let d = flow(c, L);
    return normalize(d + (h - 0.5) * 0.7 * vec2f(-d.y, d.x));
  }
  fn pick(p: vec2f, cell: f32, seed: f32, cover: f32, order: vec2f, reach: vec2f, L: vec2f, wid: f32) -> vec4f {
    let g = floor(p / cell);
    var best = vec4f(0.0, 9.0, 0.0, 0.0);
    var top = -1.0;
    var hits = 0.0;
    for (var j = -1; j <= 1; j++) {
      for (var i = -1; i <= 1; i++) {
        let ci = g + vec2f(f32(i), f32(j));
        let c = spot(ci, cell, seed);
        let h = hash21(ci + seed * 1.7 + 3.1);
        let r = clamp(length(c / reach) * 0.7, 0.0, 1.0);
        let th = order.x + order.y * (0.7 * r + 0.3 * h);
        let grow = clamp((cover - th) / 0.014, 0.0, 1.0);
        if (grow > 0.0) {
          let d = aim(c, h, L);
          let q = p - c;
          let a = dot(q, d) / (cell * 1.1);
          let b = dot(q, vec2f(-d.y, d.x)) / (cell * wid) + 0.25 * (a * a - 0.3) * (h * 2.0 - 1.0);
          let rag = 0.05 * sin(b * 6.0 + h * 40.0) + 0.035 * sin(b * 23.0 + h * 90.0 + 2.0 * sin(b * 9.0)) + 0.03 * sin(b * 61.0 + h * 50.0);
          let side = 1.0 - 0.06 - 0.06 * sin(a * 7.0 + h * 30.0);
          if (abs(b) < side && a > -0.88 + rag * 0.6 && a < -1.0 + 2.0 * grow - 0.12 + rag) {
            hits += 1.0;
            if (th > top) {
              top = th;
              best = vec4f(a, b / side, ci);
            }
          }
        }
      }
    }
    // +10 on x says: wet paint of the same coat lies underneath
    return best + vec4f(10.0 * step(1.5, hits), 0.0, 0.0, 0.0);
  }
  fn tone(c: vec2f, h: f32, glow: f32, L: vec2f) -> vec3f {
    let r = length((c - L) * vec2f(1.0, 1.25));
    let wave = 0.5 + 0.5 * sin(c.x * 0.012 - c.y * 0.021 + 1.4 * sin(c.y * 0.013 + c.x * 0.004));
    let near = glow * exp(-r / (58.0 + 68.0 * glow));
    let k = wave * 0.42 + h * 0.34 - 0.04 + near * 0.95;
    var col = mix(vec3f(0.055, 0.085, 0.38), vec3f(0.10, 0.18, 0.71), smoothstep(0.0, 0.34, k));
    col = mix(col, vec3f(0.20, 0.35, 0.86), smoothstep(0.38, 0.62, k));
    col = mix(col, vec3f(0.45, 0.66, 0.93), smoothstep(0.64, 0.88, k));
    col = mix(col, vec3f(0.90, 0.91, 0.87), smoothstep(0.92, 1.25, k));
    let gold = step(0.72, h) * smoothstep(0.23, 0.26, near);
    return mix(col, vec3f(0.95, 0.76, 0.36), gold);
  }
  // one coat of strokes, already lit by a raking light: rgb + coverage
  fn coat(p: vec2f, px: f32, cell: f32, seed: f32, cover: f32, order: vec2f, reach: vec2f, L: vec2f, wid: f32, glow: f32, sun: vec2f) -> vec4f {
    var k = pick(p, cell, seed, cover, order, reach, L, wid);
    if (k.y > 2.0) { return vec4f(0.0); }
    let under = step(5.0, k.x);
    k.x = k.x - 10.0 * under;
    let c = spot(k.zw, cell, seed);
    let h = hash21(k.zw + seed * 1.7 + 3.1);
    let h2 = fract(h * 37.7);
    let d = aim(c, h, L);
    let n = vec2f(-d.y, d.x);
    let s = vec2f(k.x * cell * 0.024 + h * 50.0, k.y * cell * wid * 0.34 + h * 91.0);
    let b0 = noise(s);
    let b1 = noise(s + vec2f(0.0, 0.45));
    let w0 = noise(s * vec2f(1.6, 0.22) + 17.0);
    let w1 = noise(s * vec2f(1.6, 0.22) + vec2f(17.0, 17.25));
    let e = abs(k.y);
    let ridge = sign(k.y) * (smoothstep(0.66, 0.84, e) - 2.1 * smoothstep(0.86, 0.97, e));
    let load = 1.0 - 0.55 * smoothstep(-0.4, 0.9, k.x);
    let slope = ((b1 - b0) * 1.5 + (w1 - w0) * 1.6) * load + ridge * 0.55;
    let lit = clamp(dot(-n * slope, sun), -0.9, 0.9);
    var col = tone(c, h, glow, L);
    // gold is only streaked with gold, blue only with blue
    let warm = step(0.72, h);
    let streak = tone(c + vec2f(60.0, 45.0) * (1.0 - warm), mix(min(h2, 0.70), 0.73 + 0.27 * h2, warm), glow, L);
    col = mix(col, streak, 0.55 * smoothstep(0.52, 0.78, w0));
    col = col * (1.0 + lit * 0.62 + (b0 - 0.5) * 0.14) + vec3f(0.80, 0.88, 1.0) * pow(max(lit, 0.0), 2.0) * 0.42;
    let dry = -0.25 + 0.62 * h2 * smoothstep(-0.1, 0.95, k.x) + 0.1 * smoothstep(0.7, 1.0, e);
    var al = smoothstep(dry - 0.10, dry + 0.10, b0);
    al *= clamp((1.0 - e) * cell * wid / px, 0.0, 1.0);
    // over wet paint a dry gap shows darker blue, never bare linen
    col = mix(col, col * mix(0.72, 1.0, al), under);
    al = max(al, under);
    return vec4f(clamp(col, vec3f(0.0), vec3f(1.0)), al);
  }
`;

// painted in its own units, 720 × 380.6, whatever its size on the stage
const CANVAS = PAINT + `
  // a palette-knife swipe. s: y, half width, growth, half height. k: fade, tilt, white, seed
  fn knife(p: vec2f, px: f32, s: vec4f, k: vec4f) -> vec4f {
    let o = p - vec2f(0.0, s.x);
    let q = vec2f(o.x + o.y * k.y, o.y - o.x * k.y);
    let e1 = q.y - s.w - (noise(vec2f(q.x * 0.018 + k.w, k.w * 3.0)) - 0.5) * 9.0;
    let e2 = -q.y - s.w - (noise(vec2f(q.x * 0.023 + k.w, 7.0 + k.w)) - 0.5) * 9.0;
    let grain = noise(vec2f(q.x * 0.013 + k.w, q.y * 0.8));
    let rag = (noise(vec2f(q.y * 0.33, k.w)) - 0.5) * 28.0;
    let x0 = -s.y - 24.0;
    let x1 = x0 + (2.0 * s.y + 48.0) * s.z;
    let d = max(max(e1, e2), max(x0 + rag * 0.5 - q.x, q.x - x1 - rag));
    var al = clamp(0.5 - d / px, 0.0, 1.0) * step(0.001, s.z);
    al *= smoothstep(k.x * 1.3 - 0.25, k.x * 1.3, grain + 0.05);
    let r1 = smoothstep(-6.0, -2.0, e1);
    let r2 = smoothstep(-6.0, -2.0, e2);
    let i1 = smoothstep(-11.0, -6.0, e1) * (1.0 - r1);
    let i2 = smoothstep(-11.0, -6.0, e2) * (1.0 - r2);
    let lit = 0.75 * r1 - 0.35 * i1 - 0.65 * r2 + 0.5 * i2;
    var col = mix(vec3f(0.075, 0.115, 0.47), vec3f(0.94, 0.95, 0.93), k.z);
    col = col * (1.0 + lit * mix(0.55, 0.16, k.z) + (grain - 0.5) * mix(0.22, 0.07, k.z));
    col += vec3f(0.7, 0.8, 1.0) * max(lit, 0.0) * 0.2 * (1.0 - k.z);
    return vec4f(clamp(col, vec3f(0.0), vec3f(1.0)), al);
  }
  fn paint(pp: vec2f, uv: vec2f) -> vec4f {
    let p0 = pp / u.unit;
    let px = max(length(dpdx(p0)), length(dpdy(p0))) + 0.0001;
    let edge = inside(sdBox(pp, u.size, 1.5));
    let sun = vec2f(-0.75, 0.66);
    let L = vec2f(170.0, 85.0);
    let reach = vec2f(360.0, 190.0);
    // in the chorus the wet paint stirs a little
    let sway = vec2f(sin(p0.y * 0.014 + u.now * 0.55), cos(p0.x * 0.011 + u.now * 0.45));
    let p = p0 + sway * u.stir * 4.0;

    // primed linen: threads over and under
    let per = 3.6;
    let cc = floor(p0 / per);
    let f = fract(p0 / per) - 0.5;
    let par = fract((cc.x + cc.y) * 0.5) * 2.0;
    let across = select(vec2f(f.x, 0.0), vec2f(0.0, f.y), par > 0.5);
    let show = smoothstep(1.8, 4.2, per / px);
    let thread = (dot(across, sun) * 0.34 - 0.10 * smoothstep(0.32, 0.5, max(abs(f.x), abs(f.y)))) * show;
    let slub = noise(p0 * vec2f(0.02, 0.5)) * 0.5 + noise(p0 * vec2f(0.5, 0.02)) * 0.5;
    var col = vec3f(0.905, 0.90, 0.875) * (0.94 + 0.10 * slub + thread);

    // thin wash, then three coats, large to small
    let r = clamp(length(p / reach) * 0.7, 0.0, 1.0);
    let wash = smoothstep(0.14, 0.56, u.cover - r * 0.32 + (fbm(p * 0.018, 2) - 0.5) * 0.34);
    col = mix(col, vec3f(0.16, 0.25, 0.72) * (0.92 + thread * 1.3 + 0.15 * slub), wash * 0.94);
    let c0 = coat(p, px, 118.0, 11.0, u.cover, vec2f(0.012, 0.50), reach, L, 0.40, u.glow, sun);
    col = mix(col, c0.rgb * (1.0 + thread * 0.5), c0.a);
    let c1 = coat(p, px, 66.0, 23.0, u.cover, vec2f(0.16, 0.62), reach, L, 0.36, u.glow, sun);
    col = mix(col, c1.rgb, c1.a);
    let c2 = coat(p, px, 36.0, 41.0, u.cover, vec2f(0.36, 0.60), reach, L, 0.30, u.glow, sun);
    col = mix(col, c2.rgb, c2.a);

    // the light that is found in the picture
    let lr = length((p - L) * vec2f(1.0, 1.2));
    col += vec3f(0.95, 0.70, 0.28) * min(u.glow, 1.0) * exp(-lr / 95.0) * (0.07 + 0.06 * u.beat);

    // knife swipes that carry the words
    let kb = knife(p0, px, u.sb, u.kb);
    col = mix(col, kb.rgb, kb.a);
    let ka = knife(p0, px, u.sa, u.ka);
    col = mix(col, ka.rgb, ka.a);

    // the stretched cloth turns over its frame: a lit edge above and left
    let rim = max(smoothstep(-354.0, -359.0, p0.x), smoothstep(185.0, 189.5, p0.y));
    let low = max(smoothstep(354.0, 359.0, p0.x), smoothstep(-185.0, -189.5, p0.y));
    col = col * (1.0 + 0.12 * rim - 0.22 * low);
    return vec4f(clamp(col * u.lum * (1.04 - 0.10 * uv.x), vec3f(0.0), vec3f(1.0)), edge);
  }
`;

// one loaded brush stroke on the desktop, drawn from its left end to its right end
const STROKE = `
  fn paint(p: vec2f, uv: vec2f) -> vec4f {
    let k = u.seed * 13.7;
    let ax = p.x / u.hl;
    let q = vec2f(p.x, p.y + u.bow * (ax * ax - 0.35));
    let b0 = noise(vec2f(q.x * 0.018 + k, q.y * 0.42 + k * 3.0));
    let b1 = noise(vec2f(q.x * 0.018 + k, q.y * 0.42 + k * 3.0 + 0.45));
    let w0 = noise(vec2f(q.x * 0.024 + k, q.y * 0.10 + k * 5.0));
    let w1 = noise(vec2f(q.x * 0.024 + k, q.y * 0.10 + k * 5.0 + 0.25));
    let lane = noise(vec2f(q.y * 0.30 + k * 7.0, 3.0));
    let hairs = noise(vec2f(q.y * 1.1 + k, 11.0));
    let xs = -u.hl + lane * 11.0 + hairs * 3.0;
    let xe = mix(-u.hl, u.hl, u.grow) - lane * 26.0 - hairs * 9.0;
    let hw = u.hw - 3.5 * noise(vec2f(q.x * 0.035 + k, 5.0 + 4.0 * step(0.0, q.y)));
    let d = max(abs(q.y) - hw, max(xs - q.x, q.x - xe));
    var al = inside(d);

    // the brush runs dry towards the end
    let s = ax * 0.5 + 0.5;
    let dry = 0.66 * smoothstep(0.50, 1.0, s);
    al *= smoothstep(dry - 0.10, dry + 0.10, b0 + 0.20);
    al *= smoothstep(u.fade * 1.3 - 0.25, u.fade * 1.3, b0 * 0.6 + w0 * 0.4 + 0.05);

    // bristle grooves and the lip of paint pushed out at both sides
    let e = clamp(abs(q.y) / hw, 0.0, 1.0);
    let ridge = sign(q.y) * (smoothstep(0.62, 0.82, e) - 2.1 * smoothstep(0.85, 0.97, e));
    let load = 1.0 - 0.5 * smoothstep(0.3, 1.0, s);
    let slope = ((b1 - b0) * 1.6 + (w1 - w0) * 1.7) * load + ridge * 0.6;
    var lit = -slope * u.sun.y;
    lit += -u.sun.x * 0.6 * smoothstep(9.0, 2.0, q.x - xs);
    lit = clamp(lit, -0.9, 0.9);
    var col = mix(u.ca, u.cb, 0.75 * smoothstep(0.50, 0.76, w0));
    col = col * (1.0 + lit * 0.62 + (b0 - 0.5) * 0.16) + vec3f(0.80, 0.88, 1.0) * pow(max(lit, 0.0), 2.0) * 0.42;

    // a few drops thrown off beside it
    var dd = 99.0;
    for (var i = 0; i < 3; i++) {
      let h = hash22(vec2f(f32(i) * 3.1 + 1.0, u.seed));
      let c = vec2f(u.hl * (h.x * 1.3 - 0.4), (u.hw + 5.0 + 3.0 * h.y) * select(-1.0, 1.0, h.y > 0.5));
      dd = min(dd, length((p - c) * vec2f(0.85, 1.0)) - (1.4 + 2.4 * h.x));
    }
    let drop = inside(dd) * smoothstep(0.7, 0.95, u.grow) * (1.0 - smoothstep(0.2, 0.8, u.fade));
    let under = vec4f(u.ca * 1.08, drop);
    let res = over(under, vec4f(col, al));
    return vec4f(clamp(res.rgb, vec3f(0.0), vec3f(1.0)), res.a);
  }
`;

// front of the ledge: the stroke that is the progress, the brush, the tin lid
const TOOLS = `
  fn paint(p: vec2f, uv: vec2f) -> vec4f {
    var c = vec4f(0.0);
    let x0 = u.xs.x;
    let x1 = u.xs.y;
    let head = mix(x0, x1, u.progress);
    let lidP = p - vec2f(u.xs.z, 0.0);
    let lr = length(lidP);
    let bat = sdBox(p, vec2f(250.0, 11.0), 2.0);
    // wooden face of the ledge
    let g = noise(p * vec2f(0.018, 0.55));
    var wood = mix(vec3f(0.74, 0.58, 0.39), vec3f(0.57, 0.41, 0.26), g);
    wood *= 1.0 + 0.20 * smoothstep(7.5, 10.0, p.y) - 0.28 * smoothstep(-7.5, -10.5, p.y);
    wood *= 1.0 - 0.45 * smoothstep(31.0, 20.0, length(lidP - vec2f(3.0, -4.0)));
    c = over(c, vec4f(wood * u.lum, inside(bat)));
    // shallow groove the paint runs in
    let groove = sdBox(p - vec2f((x0 + x1) * 0.5, 0.0), vec2f((x1 - x0) * 0.5 + 3.0, 6.5), 5.0);
    let gl = 0.80 - 0.14 * smoothstep(1.0, 6.0, p.y) + 0.10 * smoothstep(-2.0, -6.0, p.y);
    c = over(c, vec4f(wood * gl * u.lum, inside(groove)));
    // the stroke that has been drawn so far
    let br = noise(vec2f(p.x * 0.03, p.y * 1.1));
    let br2 = noise(vec2f(p.x * 0.03, p.y * 1.1 + 0.5));
    let thick = 6.0 + 0.9 * u.hov + (noise(vec2f(p.x * 0.05, 2.0)) - 0.5) * 2.4;
    let trail = max(abs(p.y) - thick, max(x0 - p.x - br * 5.0, p.x - head));
    let lit = (br - br2) * 0.9 + 0.35 * smoothstep(2.0, 5.0, p.y) - 0.35 * smoothstep(-2.0, -5.0, p.y);
    let blue = vec3f(0.10, 0.18, 0.72) * (1.0 + lit * 0.7) + vec3f(0.6, 0.7, 0.9) * max(lit, 0.0) * 0.35;
    c = over(c, vec4f(clamp(blue, vec3f(0.0), vec3f(1.0)), inside(trail)));
    // flat brush at the present moment
    let q = p - vec2f(head - 2.0, 1.0 + 2.0 * u.hov);
    let ax = vec2f(0.72, 0.694);
    let s = dot(q, ax);
    let w = dot(q, vec2f(-ax.y, ax.x));
    let hair = max(abs(w) - 3.2 - 0.14 * s, max(-s, s - 15.0));
    let hairC = mix(vec3f(0.11, 0.19, 0.74), vec3f(0.48, 0.35, 0.24), smoothstep(6.0, 13.0, s)) * (0.85 + 0.35 * noise(vec2f(w * 1.6, s * 0.06)));
    let ferr = max(abs(w) - 5.0 + 0.10 * (s - 14.0), max(14.0 - s, s - 27.0));
    let shine = 0.62 + 0.36 * smoothstep(3.5, 0.0, abs(w - 1.5)) - 0.2 * smoothstep(0.8, 0.0, abs(s - 23.0));
    let hand = max(abs(w) - 3.6 + 0.035 * (s - 27.0), max(27.0 - s, s - 63.0));
    let handC = mix(vec3f(0.93, 0.76, 0.40), vec3f(0.70, 0.47, 0.17), smoothstep(2.0, -3.0, w));
    c = over(c, vec4f(handC * u.lum, inside(hand)));
    c = over(c, vec4f(vec3f(0.92, 0.94, 0.97) * shine, inside(ferr)));
    c = over(c, vec4f(hairC, inside(hair)));
    // tin lid with paint in it: the play button
    let ang = dot(normalize(lidP + vec2f(0.001, 0.0)), vec2f(-0.75, 0.66));
    let rim = vec3f(0.68, 0.71, 0.76) * (0.80 + 0.36 * ang);
    c = over(c, vec4f(rim * u.lum, inside(lr - 23.0)));
    c = over(c, vec4f(vec3f(0.36, 0.39, 0.46), inside(abs(lr - 20.0) - 0.7)));
    let skin = noise(lidP * 0.16 + 4.0);
    let paintC = vec3f(0.10, 0.17, 0.68) * (0.86 + 0.34 * skin - 0.25 * ang * smoothstep(13.0, 19.0, lr)) * (1.0 + 0.35 * u.hovp);
    c = over(c, vec4f(paintC, inside(lr - 19.4)));
    let tri = max(-(lidP.x + 5.0), lidP.x * 0.5 + abs(lidP.y) * 0.866 - 4.6);
    let two = sdBox(vec2f(abs(lidP.x) - 4.5, lidP.y), vec2f(2.2, 7.6), 0.6);
    let sign0 = mix(inside(tri), inside(two), u.running);
    c = over(c, vec4f(0.97, 0.95, 0.88, sign0));
    return c;
  }
`;

const TAPE = `
  fn paint(p: vec2f, uv: vec2f) -> vec4f {
    let torn = (noise(vec2f(p.y * 0.6, 3.0 + step(0.0, p.x) * 9.0)) - 0.5) * 7.0;
    let d = max(abs(p.x) - 86.0 - torn, abs(p.y + p.x * 0.012) - 21.0);
    let cr = noise(p * vec2f(0.30, 0.05)) * 0.6 + paper(p) * 0.4;
    var col = vec3f(0.94, 0.895, 0.77) * (0.90 + 0.12 * cr);
    // it bends over the edges of the bar underneath
    col *= 1.0 + 0.05 * smoothstep(3.0, 0.0, abs(p.y - 10.0)) - 0.09 * smoothstep(-9.0, -15.0, p.y);
    col *= 1.0 + 0.06 * smoothstep(18.0, 20.5, p.y);
    return vec4f(clamp(col * u.lum, vec3f(0.0), vec3f(1.0)), inside(d));
  }
`;

// ───────────── the shape of the song ─────────────
// yaw, pitch: where the eye stands, in degrees, from → to; stir: wet paint moves; big: largest scale of a line
const SHOTS = [
  { t: 0,     yaw: [-15, -12],  pitch: [8.5, 7.5], stir: 0,   big: 1.0 },
  { t: 25.2,  yaw: [-9, -11],   pitch: [7, 7],     stir: 0.4, big: 1.08 },
  { t: 38.5,  yaw: [-11, -7],   pitch: [7, 8],     stir: 0.8, big: 1.08 },
  { t: 66.9,  yaw: [-14, -16],  pitch: [9, 9],     stir: 0,   big: 1.0 },
  { t: 75.0,  yaw: [-16, -11],  pitch: [9, 7.5],   stir: 0,   big: 1.0 },
  { t: 102.5, yaw: [-8, -11],   pitch: [7, 7.5],   stir: 0.8, big: 1.08 },
  { t: 128.2, yaw: [-15, -12],  pitch: [8, 8],     stir: 0.2, big: 1.0 },
  { t: 168.8, yaw: [-12, -9],   pitch: [8, 7],     stir: 0.5, big: 1.0 },
  { t: 182.5, yaw: [-8, -10],   pitch: [7, 7.5],   stir: 1,   big: 1.08 },
  { t: 215.3, yaw: [-10, -6],   pitch: [7.5, 7],   stir: 1,   big: 1.18 },
  { t: 243.6, yaw: [-12, -14],  pitch: [8, 8.5],   stir: 0,   big: 1.0 },
];
const COVER = [[0, 0], [25, 0.2], [39, 0.37], [66, 0.6], [103, 0.7], [128, 0.82], [169, 0.9], [216, 1]];
const DAY = [[0, 0], [66, 0.25], [128, 0.4], [170, 0.5], [214, 0.7], [222, 0.95], [248, 1]];
const GLOW = [[38, 0], [44, 0.22], [66, 0.22], [104, 0.3], [128, 0.34], [168, 0.3], [175, 0.6], [184, 0.85], [214, 0.95], [219, 1.3], [243, 1.4], [248, 1.0]];

// strokes on the desktop: x, y, length, width, angle, colour. The gold ones wait for the last chorus.
const STROKES = [
  [-372, 60, 150, 44, 62, "b"],
  [330, 150, 190, 46, 24, "b"],
  [-345, -150, 180, 42, -20, "d"],
  [345, 85, 170, 40, 14, "l"],
  [-385, 150, 130, 38, 75, "l"],
  [-250, -190, 190, 40, -8, "b"],
  [300, 203, 170, 36, 10, "d"],
  [-400, -30, 150, 40, 84, "b"],
  [386, 20, 120, 36, -30, "b"],
  [-250, 210, 190, 34, 6, "b"],
  [150, -192, 160, 38, 6, "l"],
  [408, -60, 120, 36, 80, "d"],
  [-386, -90, 140, 38, 50, "l"],
  [60, 220, 200, 28, -3, "b"],
  [362, 184, 150, 34, 32, "g"],
  [-392, 100, 130, 32, 58, "g"],
  [-400, 198, 90, 30, 38, "b"],
  [396, 118, 110, 30, 48, "w"],
  [-330, -200, 150, 30, -14, "g"],
  [352, 52, 150, 30, -12, "g"],
  [-402, 10, 120, 30, 70, "w"],
  [255, 217, 130, 24, 8, "g"],
  [-410, -150, 100, 28, 66, "g"],
  [410, -130, 110, 30, 72, "g"],
  [-130, 220, 150, 24, -5, "g"],
  [215, -212, 150, 28, -6, "b"],
  [396, -5, 100, 28, -38, "g"],
  [-60, -212, 180, 28, 4, "l"],
];
const PAINTS = {
  b: ["#1c33c6", "#3558ee"],
  d: ["#14208c", "#2a45dc"],
  l: ["#3f6bea", "#8fb8f6"],
  w: ["#e6eaee", "#a9c6f4"],
  g: ["#eeb945", "#ffdc86"],
};
// when they land: strokes a … b−1, one every so many beats, gone after end
const WAVES = [
  { t: 25.6,  end: 66.4,  a: 0,  b: 7,  every: 2, fade: 3.0 },
  { t: 39.3,  end: 66.4,  a: 7,  b: 11, every: 2, fade: 3.0 },
  { t: 103.3, end: 128.4, a: 0,  b: 14, every: 1, fade: 3.5 },
  { t: 183.2, end: 243.0, a: 0,  b: 14, every: 1, fade: 4.0 },
  { t: 215.7, end: 243.0, a: 14, b: 28, every: 1, fade: 4.0 },
];

// ───────────── measures of the thing ─────────────
const CX = -50, CY = 62, CANVAS_W = 560, CANVAS_H = 296, UNIT = CANVAS_W / 720;
const FLOOR_Y = -232, LEDGE_Y = CY - CANVAS_H / 2 - 12, LEDGE_Z = 34, BAR_Y = -178;
const RUN = [-200, 232], LID = -232; // along the ledge, from its middle
const SLOTS = [58, 3, -52];
const EYE = 1270; // at this distance 1 unit = 1 stage px
const DARK_UNTIL = 25.3; // before this the words are blue on white, afterwards white on blue
const SIZE = 44, LEAD = 0.45, FIT = 512;

export default function ({ THREE, TSL, kit }) {
  const { song, ease, clamp, lerp } = kit;
  const lines = song.lines;
  const bpm = song.bpm || 136;

  const key = (t, table) => {
    if (t <= table[0][0]) return table[0][1];
    for (let i = 1; i < table.length; i++) {
      if (t < table[i][0]) {
        const [a, va] = table[i - 1], [b, vb] = table[i];
        return lerp(va, vb, (t - a) / (b - a));
      }
    }
    return table[table.length - 1][1];
  };
  const shotAt = (t) => {
    let k = 0;
    while (k < SHOTS.length - 1 && t >= SHOTS[k + 1].t) k++;
    return k;
  };

  // ── layers: the desktop strokes lie flat, everything else is seen by one eye ──
  const desk = kit.layer();
  const view = () => kit.layer({ fov: 24, at: [0, 0, EYE], look: [0, 0, 0] });
  const behind = view(), picture = view(), front = view(), ui = view(), words = view();
  const eyes = [behind, picture, front, ui, words];

  // ── strokes that land around the easel ──
  const strokes = STROKES.map(([x, y, len, wid, deg, kind], i) => {
    let a = (deg * Math.PI) / 180;
    // always brushed away from the canvas
    if (Math.cos(a) * (x - CX) + Math.sin(a) * (y - CY) < 0) a += Math.PI;
    const ca = Math.cos(a), sa = Math.sin(a);
    const lx = ca * -0.75 + sa * 0.66, ly = sa * 0.75 + ca * 0.66;
    const [c1, c2] = PAINTS[kind];
    const mesh = kit.shade(desk, STROKE, {
      w: len + 16, h: wid + 44, x, y,
      uniforms: {
        hl: len / 2, hw: wid / 2, seed: i + 1.37, bow: (kit.hash(i + 40) - 0.5) * wid * 0.6,
        grow: 0, fade: 0, ca: c1, cb: c2,
        sun: [lx, (ly < 0 ? -1 : 1) * Math.max(Math.abs(ly), 0.55)],
      },
    });
    mesh.rotation.z = a;
    mesh.visible = false;
    return mesh;
  });
  const paintDesk = (t) => {
    for (let i = 0; i < strokes.length; i++) {
      let grow = 0, fade = 0;
      for (const w of WAVES) {
        if (i < w.a || i >= w.b || t < w.t) continue;
        const born = w.t + ((i - w.a) * w.every * 60) / bpm;
        const f = clamp((t - w.end - kit.hash(i + 7) * 0.8) / w.fade);
        if (t < born || f >= 1) continue;
        grow = ease.out(clamp((t - born) / 0.38));
        fade = f;
      }
      const mesh = strokes[i];
      mesh.visible = grow > 0.01;
      if (mesh.visible) mesh.set({ grow, fade });
    }
  };

  // ── light and materials ──
  const lamps = [behind, front].map((layer) => {
    const hemi = new THREE.HemisphereLight("#dfe8f6", "#5a4c44", 1.7);
    const sun = new THREE.DirectionalLight("#fff1d8", 2.2);
    sun.position.set(-500, 620, 700);
    layer.add(hemi, sun);
    return { hemi, sun };
  });
  const caster = lamps[1].sun;
  caster.castShadow = true;
  Object.assign(caster.shadow.camera, { left: -460, right: 460, top: 420, bottom: -420, near: 100, far: 2200 });
  caster.shadow.camera.updateProjectionMatrix();
  caster.shadow.mapSize.set(1024, 1024);
  caster.shadow.bias = -0.002;
  caster.shadow.normalBias = 1.5;

  const woodTex = (base, dark, light, seed) => kit.canvas(128, 512, (g, w, h) => {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      const x = kit.hash(seed + i) * w, y = kit.hash(seed + i + 200) * h, l = 90 + 260 * kit.hash(seed + i + 400);
      g.globalAlpha = 0.12 + 0.25 * kit.hash(seed + i + 600);
      g.strokeStyle = i % 3 ? dark : light;
      g.lineWidth = 1 + 2.5 * kit.hash(seed + i + 800);
      g.beginPath();
      g.moveTo(x, y - l / 2);
      g.bezierCurveTo(x + 4, y - l / 6, x - 4, y + l / 6, x + 1, y + l / 2);
      g.stroke();
    }
    // old paint, never quite wiped off
    g.globalAlpha = 0.9;
    for (let i = 0; i < 9; i++) {
      g.fillStyle = i % 4 === 3 ? "#e9ebe6" : "#1f35c4";
      g.beginPath();
      g.ellipse(kit.hash(seed + i + 31) * w, kit.hash(seed + i + 61) * h, 3 + 7 * kit.hash(seed + i + 91), 2 + 3 * kit.hash(seed + i + 121), 0, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  });
  const mat = (color, roughness = 0.8, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const wood = (texture) => new THREE.MeshStandardMaterial({ map: texture, roughness: 0.75 });
  const beech = wood(woodTex("#bd9160", "#8d6338", "#d9b484", 10));
  const beechDark = wood(woodTex("#96693f", "#6a4524", "#b58a5a", 1500));
  const linen = mat("#d8d3c6"), steel = mat("#b4bbc5", 0.35, 0.3);
  const ultra = mat("#1f35c4", 0.35), cream = mat("#e9e6dc", 0.6), ochre = mat("#d9a441", 0.5), hair = mat("#4b3a2c", 0.9);

  const put = (layer, geo, material, x, y, z) => {
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(x, y, z);
    if (layer === front) mesh.castShadow = mesh.receiveShadow = true;
    layer.add(mesh);
    return mesh;
  };
  const UP = new THREE.Vector3(0, 1, 0);
  const beam = (layer, a, b, w, d, material, round = false) => {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
    const len = A.distanceTo(B);
    const geo = round ? new THREE.CylinderGeometry(w, d, len, 14) : new THREE.BoxGeometry(w, len, d);
    const mesh = put(layer, geo, material, 0, 0, 0);
    mesh.position.copy(A).add(B).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(UP, B.sub(A).normalize());
    return mesh;
  };

  // ── easel ──
  beam(behind, [CX, 190, -46], [CX, FLOOR_Y, -185], 17, 15, beechDark);
  beam(behind, [CX, -196, -34], [CX, 236, -34], 25, 16, beech);
  beam(behind, [CX - 158, FLOOR_Y, 12], [CX - 40, 227, -40], 20, 16, beech);
  beam(behind, [CX + 158, FLOOR_Y, 12], [CX + 40, 227, -40], 20, 16, beech);
  beam(behind, [CX - 160, BAR_Y, 8], [CX + 160, BAR_Y, 8], 20, 14, beechDark);
  for (const s of [-1, 1]) {
    const bolt = put(behind, new THREE.CylinderGeometry(5, 5, 8, 16), steel, CX + s * 146, BAR_Y, 19);
    bolt.rotation.x = Math.PI / 2;
  }
  put(behind, new THREE.BoxGeometry(CANVAS_W - 1, CANVAS_H - 1, 28), linen, CX, CY, -14.5);
  // ledge and clamp hold the canvas from the front
  beam(front, [CX - 250, LEDGE_Y, 8], [CX + 250, LEDGE_Y, 8], 22, 50, beech);
  put(front, new THREE.BoxGeometry(46, 20, 34), beechDark, CX, CY + CANVAS_H / 2 + 7, -8);
  const knob = put(front, new THREE.CylinderGeometry(7, 7, 12, 18), steel, CX, CY + CANVAS_H / 2 + 7, 13);
  knob.rotation.x = Math.PI / 2;

  // ── stool with jar, brushes and squeezed tubes ──
  const SX = 318, SZ = 40, SY = -128, TOP = SY + 6;
  put(front, new THREE.CylinderGeometry(56, 54, 12, 44), beech, SX, SY, SZ);
  const legs = [];
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.6, c = Math.cos(a), s = Math.sin(a);
    beam(front, [SX + c * 35, SY - 5, SZ + s * 35], [SX + c * 50, FLOOR_Y, SZ + s * 50], 4.8, 4.2, beechDark, true);
    legs.push([SX + c * 43.5, -188, SZ + s * 43.5]);
  }
  beam(front, legs[0], legs[2], 2.8, 2.8, beechDark, true);
  beam(front, legs[1], legs[3], 2.8, 2.8, beechDark, true);

  const JX = SX - 16, JZ = SZ - 8;
  put(front, new THREE.CylinderGeometry(21, 19, 48, 28), cream, JX, TOP + 24, JZ);
  put(front, new THREE.CylinderGeometry(21.6, 21.2, 13, 28), ultra, JX, TOP + 42, JZ);
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4, len = 82 + 26 * kit.hash(i + 3), lean = 13 + 11 * kit.hash(i + 20);
    const foot = [JX + Math.cos(a) * 8, TOP + 42, JZ + Math.sin(a) * 8];
    const tip = [JX + Math.cos(a) * lean, TOP + 22 + len, JZ + Math.sin(a) * lean];
    beam(front, foot, tip, 2.2, 1.8, i % 3 ? ochre : beechDark, true);
    const dir = tip.map((v, k) => (v - foot[k]) / len);
    const e1 = tip.map((v, k) => v + dir[k] * 11), e2 = tip.map((v, k) => v + dir[k] * 28);
    beam(front, tip, e1, 3.3, 2.6, steel, true);
    beam(front, e1, e2, 1.3, 3.7, i % 2 ? ultra : hair, true);
  }
  // a tube: flattened body along x, folded end, bare neck
  const tube = (x, z, turn, band) => {
    const g = new THREE.Group();
    const add = (geo, material, px, sx, sy) => {
      const m = new THREE.Mesh(geo, material);
      m.position.x = px;
      m.scale.set(sx, 1, sy);
      m.rotation.z = -Math.PI / 2;
      m.castShadow = m.receiveShadow = true;
      g.add(m);
    };
    add(new THREE.CylinderGeometry(7, 8, 30, 20), cream, 0, 0.8, 1);
    add(new THREE.CylinderGeometry(7.5, 7.8, 12, 20), band, -1, 0.86, 1.04);
    add(new THREE.CylinderGeometry(8, 9, 6, 20), steel, -18, 0.25, 1.1);
    add(new THREE.CylinderGeometry(3, 6.5, 4, 16), steel, 17, 0.8, 1);
    add(new THREE.CylinderGeometry(2.8, 2.8, 5, 14), steel, 21, 1, 1);
    g.position.set(x, TOP + 6.4, z);
    g.rotation.y = turn;
    front.add(g);
  };
  tube(SX + 25, SZ + 16, 0, ultra);
  tube(SX - 6, SZ + 38, 0.22, ochre);
  const squeeze = (points, radius, material) => {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    put(front, new THREE.TubeGeometry(curve, 28, radius, 10), material, 0, 0, 0);
    const end = points[points.length - 1];
    put(front, new THREE.SphereGeometry(radius * 1.35, 14, 10), material, end[0], end[1], end[2]);
  };
  // blue runs over the edge of the seat, ochre curls up on it
  squeeze([[SX + 47, TOP + 6, SZ + 16], [SX + 54, TOP + 4, SZ + 17], [SX + 59, TOP - 4, SZ + 18], [SX + 59.5, TOP - 16, SZ + 18], [SX + 59, TOP - 30, SZ + 18]], 3.2, ultra);
  squeeze([[SX + 15, TOP + 6, SZ + 33], [SX + 21, TOP + 3, SZ + 35], [SX + 27, TOP + 3, SZ + 39], [SX + 23, TOP + 4, SZ + 43], [SX + 18, TOP + 6, SZ + 40]], 2.6, ochre);

  // ── the picture ──
  const art = kit.shade(picture, CANVAS, {
    w: CANVAS_W + 2, h: CANVAS_H + 2, x: CX, y: CY, z: 0,
    uniforms: {
      unit: UNIT, size: [CANVAS_W / 2, CANVAS_H / 2],
      cover: 0, stir: 0, glow: 0, lum: [0.92, 0.94, 0.98],
      sa: [0, 100, 0, 30], ka: [0, 0, 1, 0], sb: [0, 100, 0, 30], kb: [0, 0, 1, 0],
    },
  });

  // ── player: ledge, brush, tin lid; the title on masking tape ──
  const tools = kit.shade(ui, TOOLS, {
    w: 620, h: 120, x: CX, y: LEDGE_Y, z: LEDGE_Z,
    uniforms: { lum: [0.95, 0.96, 0.98], xs: [RUN[0], RUN[1], LID], hov: 0, hovp: 0, running: 0 },
  });
  const tape = kit.shade(ui, TAPE, { w: 200, h: 56, x: CX, y: BAR_Y, z: 24, uniforms: { lum: [0.95, 0.96, 0.98] } });
  const title = kit.text(ui, song.title, { x: CX, y: BAR_Y + 7, z: 25, size: 21, font: "brush", weight: 700, spacing: 0.12, color: "#17207a" });
  const artist = kit.text(ui, song.artist, { x: CX, y: BAR_Y - 11, z: 25, size: 12, font: "hand", spacing: 0.12, color: "#2b3040" });
  for (const x of [title, artist]) {
    if (x.w > 156) x.scale.setScalar(156 / x.w);
    x.rotation.z = -0.012;
  }

  // ── words: pencilled first, painted when sung, scraped off afterwards ──
  const setting = lines.map((line, i) => {
    const big = SHOTS[shotAt(line.start + 0.1)].big;
    let w = 0;
    for (const ch of line.text) w += ch.charCodeAt(0) < 256 ? SIZE * 0.5 : SIZE * 1.03;
    return {
      w, big, y: SLOTS[i % 3], tilt: (kit.hash(i + 70) - 0.5) * 0.03,
      dark: line.start < DARK_UNTIL, scale: Math.min(big, FIT / Math.max(w, 1)),
    };
  });

  const write = (options, dx, dy, mine, strength, trace) => kit.lyrics(words, {
    font: "brush", size: SIZE, weight: 700, spacing: 0.03, lead: LEAD, tail: 1.9, hold: 1.6,
    place(text, line) {
      const s = setting[line.i];
      if (!s) return;
      s.w = text.w;
      s.scale = Math.min(s.big, FIT / Math.max(text.w, 1));
      text.scale.setScalar(s.scale);
      text.rotation.z = s.tilt;
      text.position.set(CX + dx * s.scale, CY + s.y + dy * s.scale, 1);
    },
    ...options,
  }, (c, s) => {
    const set = setting[s.line.i];
    if (!set || !mine(set)) { c.alpha = 0; return; }
    const come = clamp(s.enter * 2.4 - (s.i / Math.max(s.n, 1)) * 1.4);
    const press = Math.sin(Math.PI * s.sung);
    const gone = clamp(s.leave * 5);
    c.x = ease.out(s.leave) * (10 + 16 * s.seed);
    c.y = (s.seed - 0.5) * 4 - press * 1.5;
    c.rot = (s.seed - 0.5) * 0.09;
    c.skew = -0.25 * gone;
    c.sx = 1 + 0.25 * gone;
    c.sy = 1 - 0.06 * gone;
    c.scale = 1 + 0.09 * press;
    c.alpha = come * strength * lerp(1, trace, gone) * (1 - s.leave);
  });
  // thickness of the paint, then the paint itself
  write({ color: "#070c38", sungColor: "#050a30" }, 1.6, -2.0, (s) => !s.dark, 0.75, 0);
  write({ color: "#8e949c", sungColor: "#7a8290" }, 1.2, -1.5, (s) => s.dark, 0.5, 0);
  write({ color: "#424a5e", sungColor: "#14209a" }, 0, 0, (s) => s.dark, 1, 0.2);
  write({ color: "#b4c5f4", sungColor: "#fff6dc" }, 0, 0, (s) => !s.dark, 1, 0.2);

  const current = (t) => {
    let k = -1;
    while (k < lines.length - 1 && t >= lines[k + 1].start - LEAD - 0.12) k++;
    return k;
  };
  const NONE_S = [0, 100, 0, 30], NONE_K = [0, 0, 1, 0];
  const swipe = (i, t, fadeAt, fadeFor) => {
    const s = setting[i];
    if (!s) return [NONE_S, NONE_K];
    const grow = ease.out(clamp((t - lines[i].start + LEAD + 0.12) / 0.42));
    return [
      [s.y / UNIT, (s.w * s.scale) / 2 / UNIT, grow, (0.5 * SIZE * s.scale + 8) / UNIT],
      [clamp((t - fadeAt) / fadeFor), s.tilt, s.dark ? 1 : 0, (i * 3.7) % 50],
    ];
  };

  // ── the eye, and where the player parts are seen from it ──
  const angle = (k, t, name) => {
    const s = SHOTS[k], end = k < SHOTS.length - 1 ? SHOTS[k + 1].t : song.duration;
    return lerp(s[name][0], s[name][1], ease.smooth(clamp((t - s.t) / Math.max(end - s.t, 1))));
  };
  const spots = [LID, RUN[0], RUN[1]].map((x) => ({ x: CX + x, sx: 1e4, sy: 1e4 }));
  const V = new THREE.Vector3();
  const register = (camera) => {
    camera.updateMatrixWorld();
    let moved = false;
    for (const s of spots) {
      V.set(s.x, LEDGE_Y, LEDGE_Z).project(camera);
      const x = V.x * 480, y = V.y * 270;
      if (Math.abs(x - s.sx) + Math.abs(y - s.sy) > 0.8) moved = true;
      s.nx = x;
      s.ny = y;
    }
    if (!moved) return;
    for (const s of spots) { s.sx = s.nx; s.sy = s.ny; }
    kit.controls({
      play: { x: spots[0].sx, y: spots[0].sy, r: 26 },
      seek: { from: [spots[1].sx, spots[1].sy], to: [spots[2].sx, spots[2].sy], reach: 16 },
    });
  };

  kit.post({ bloom: 0, grain: 0.06, shadow: 0.45 });
  let hov = 0, hovp = 0;

  return {
    frame(m) {
      const t = m.t;
      const k = shotAt(t), j = Math.max(k - 1, 0);
      const e = k === 0 ? 1 : ease.inOut(clamp((t - SHOTS[k].t) / 1.6));
      const stir = lerp(SHOTS[j].stir, SHOTS[k].stir, e);

      // the eye walks a little around the easel and breathes, also while paused
      const yaw = ((lerp(angle(j, t, "yaw"), angle(k, t, "yaw"), e) + Math.sin(m.now * 0.31) * 0.5) * Math.PI) / 180;
      const pitch = ((lerp(angle(j, t, "pitch"), angle(k, t, "pitch"), e) + Math.cos(m.now * 0.27) * 0.3) * Math.PI) / 180;
      for (const layer of eyes) {
        const c = layer.camera;
        c.position.set(EYE * Math.sin(yaw) * Math.cos(pitch), EYE * Math.sin(pitch), EYE * Math.cos(yaw) * Math.cos(pitch));
        c.lookAt(0, 0, 0);
      }
      register(ui.camera);

      // the hand works in time: progress is pushed forward on each beat
      const bt = (t * bpm) / 60, whole = Math.floor(bt);
      const tq = ((whole + ease.smooth(clamp((bt - whole) * 1.6))) * 60) / bpm;
      const day = key(t, DAY);
      const lum = [lerp(0.91, 1.0, day), lerp(0.94, 0.985, day), lerp(0.99, 0.95, day)];

      const i = current(t);
      const endA = i >= 0 ? lines[i].end + 1.6 : 0;
      const [sa, ka] = swipe(i, t, endA, 1.4);
      const [sb, kb] = swipe(i - 1, t, Math.min(i > 0 ? lines[i - 1].end + 1.6 : 0, i >= 0 ? lines[i].start - LEAD : 0), 1.5);
      art.set({ cover: key(tq, COVER), stir, glow: key(t, GLOW), lum, sa, ka, sb, kb });

      paintDesk(t);

      for (const { hemi, sun } of lamps) {
        hemi.intensity = lerp(1.6, 1.75, day);
        sun.intensity = lerp(1.9, 2.3, day);
        sun.color.set(kit.mix("#dfe9fb", "#ffeccb", day));
      }

      hov = kit.follow(hov, m.hover === "seek" ? 1 : 0, 0.12, m.dt);
      hovp = kit.follow(hovp, m.hover === "play" ? 1 : 0, 0.12, m.dt);
      tools.set({ lum, hov, hovp, running: m.playing ? 1 : 0 });
      tape.set({ lum });
    },
  };
}
