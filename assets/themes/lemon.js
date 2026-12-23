export const about = {
  name: "雾窗留字",
  note: "一扇起雾的小窗立在桌上，用手指写下的话；一颗柠檬替不在的人亮着。",
  palette: ["#BCCBCC", "#EBE5D4", "#FBD24E", "#10292F"],
};

// The song's shape, set by hand: two choruses at night, the last one in full light.
const NIGHTS = [[58.1, 86.9], [129.8, 158.6]];
const SUN = [209.8, 243.6];
const BRIDGE = [160, 201];
const CUT_AT = 232.5;

const MOUTH = [170, 25];      // the twig leans here, on the lip of the bottle
const HANG = [298, 158];      // the end of the twig
const LEMON = [310, 66];      // the middle of the lemon, at rest
const CORE = [-205, 42];      // the great slice behind the pane
const CORE_R = 200;
const X0 = -330, X1 = 340;    // the peel on the sill
const WORDS_X = -92, WORDS_Y = 22, WORDS_H = 350;
const TAG = [296, -152], TILT = 0.05;

// The outline of the little window: a box under a shallow arch.
const SASH_SHAPE = `
  fn sash(p: vec2f) -> f32 {
    let b = sdBox(p - vec2f(-65.0, 22.0), vec2f(225.0, 210.0), 3.0);
    return max(b, length(p - vec2f(-65.0, -489.0)) - 721.0);
  }
`;

// A cut lemon: the great one behind the pane and the small one on the branch.
const SLICE = `
  fn slice(q: vec2f, R: f32) -> vec4f {
    let r = length(q);
    let s = (atan2(q.y, q.x) + PI) / TAU * 10.0;
    let loc = (fract(s) - 0.5) * TAU / 10.0;
    let dm = (PI / 10.0 - abs(loc)) * r - R * 0.013;
    let edge = min(R * 0.86 - r, r - R * 0.055);
    let ds = -smin(dm, edge, R * 0.05);
    let v = noise(vec2f(s * 5.0, r / R * 9.0));
    let v2 = noise(vec2f(s * 13.0 + 7.0, r / R * 20.0));
    let k = clamp(r / R * 0.75 + (v - 0.5) * 0.55, 0.0, 1.0);
    let flesh = mix(vec3f(1.0, 0.92, 0.52), vec3f(0.98, 0.77, 0.22), k) + vec3f((v2 - 0.5) * 0.12);
    var c = mix(vec3f(1.0, 0.965, 0.84), flesh, inside(ds));
    c = mix(c, vec3f(0.97, 0.71, 0.17), smoothstep(R * 0.945, R * 0.96, r));
    return vec4f(c, inside(r - R));
  }
`;

// Drops, in stage coordinates: the same water runs on the pane and out over the desktop.
const WATER = `
  fn beads(p: vec2f, cell: f32, t: f32) -> vec3f {
    let g = floor(p / cell);
    let f = fract(p / cell) - vec2f(0.5);
    let h = hash22(g + vec2f(cell, 3.0));
    let h2 = hash21(g * 1.7 + vec2f(9.1, cell));
    let life = fract(t * 0.02 * (0.5 + h2) + h.x);
    let r = (0.07 + 0.2 * h2 * h2) * smoothstep(0.0, 0.08, life) * (1.0 - smoothstep(0.85, 1.0, life));
    let q = f - (h - vec2f(0.5)) * 0.5;
    let d = length(q * vec2f(1.0, 0.86));
    let k = (1.0 - smoothstep(r * 0.8, r + 0.012, d)) * step(0.01, r) * step(0.4, h.y);
    return vec3f(q / max(r, 0.01) * k, k);
  }
  fn runner(p: vec2f, t: f32) -> vec4f {
    let col = floor(p.x / 58.0);
    let h = hash1(col * 7.3 + 1.0);
    let h2 = hash1(col * 3.1 + 8.0);
    let ph = fract(t * (0.03 + 0.045 * h) + h2);
    let y = 300.0 - ph * 660.0 + sin(ph * 30.0) * 9.0;
    let cx = (col + 0.5) * 58.0 + (h - 0.5) * 20.0 + sin(p.y * 0.035 + h * 20.0) * 4.0;
    let q = p - vec2f(cx, y);
    let d = length(q * vec2f(1.0, select(0.85, 0.5, q.y > 0.0)));
    let on = step(0.3, h2);
    let k = (1.0 - smoothstep(4.0, 5.2, d)) * on;
    let tr = (1.0 - smoothstep(1.0, 2.6, abs(q.x))) * smoothstep(0.0, 6.0, q.y) * (1.0 - smoothstep(60.0, 260.0, q.y)) * on;
    return vec4f(q / 5.0 * k, k, tr);
  }
`;

// Chorus at night: the water leaves the pane and stands on the desktop.
const WET = SASH_SHAPE + WATER + `
  fn paint(p: vec2f, uv: vec2f) -> vec4f {
    let d = sash(p);
    let reach = u.spill * 400.0;
    let rim = smoothstep(8.0, 60.0, min(480.0 - abs(p.x), 270.0 - abs(p.y)));
    let m = (1.0 - smoothstep(reach - 110.0, reach, d)) * rim * smoothstep(0.0, 0.1, u.spill);
    let b0 = beads(p + vec2f(5.0, 9.0), 62.0, u.now * 1.5);
    let b1 = beads(p, 34.0, u.now);
    let b2 = beads(p + vec2f(17.0, 5.0), 15.0, u.now * 1.3);
    let rn = runner(p, u.now * 1.4);
    let k = clamp(b0.z + b1.z + b2.z * 0.7 + rn.z, 0.0, 1.0);
    let n = clamp(b0.xy + b1.xy + b2.xy * 0.6 + rn.xy, vec2f(-1.0), vec2f(1.0));
    // a lens: dark above, light gathered at the foot, one bright spark
    var c = mix(vec3f(0.66, 0.79, 0.8), vec3f(0.12, 0.27, 0.31), smoothstep(-0.65, 0.75, n.y));
    let warm = exp(-length(p - u.lem) / 170.0);
    c = mix(c, vec3f(1.0, 0.77, 0.3), warm * 0.65 * smoothstep(0.7, -0.6, n.y));
    let spark = k * smoothstep(0.42, 0.72, n.y * 0.75 - n.x * 0.55);
    c = mix(c, vec3f(0.97, 1.0, 0.98), spark);
    let trail = rn.w * 0.3 * (1.0 - k);
    c = mix(c, vec3f(0.42, 0.58, 0.61), step(k, 0.01));
    return vec4f(c, max(k * 0.82, trail) * m);
  }`;

// The lamp-light of the lemon on whatever is behind it.
const GLOW = `
  fn paint(p: vec2f, uv: vec2f) -> vec4f {
    let r = length(p);
    let a = exp(-max(r - 30.0, 0.0) / 48.0) * (1.0 - smoothstep(90.0, 160.0, r));
    return vec4f(1.0, 0.79, 0.27, a * u.night * (0.62 + 0.08 * u.beat));
  }`;

// The last chorus: the cut fruit rises behind the window and its light passes the frame.
const SUNRISE = SLICE + `
  fn paint(p: vec2f, uv: vec2f) -> vec4f {
    let q = p - u.core;
    let r = length(q);
    let rq = rot(q, u.spin);
    let R = max(u.size, 1.0);
    let s = (atan2(rq.y, rq.x) + PI) / TAU * 10.0;
    let fan = pow(0.5 - 0.5 * cos(s * TAU), 1.6);
    let rim = smoothstep(4.0, 80.0, min(480.0 - abs(p.x), 270.0 - abs(p.y)));
    let fall = exp(-max(r - R, 0.0) / 170.0);
    var o = vec4f(mix(vec3f(1.0, 0.74, 0.2), vec3f(1.0, 0.88, 0.45), fan), fall * (0.16 + 0.5 * fan) * rim * u.sun);
    let on = smoothstep(0.0, 0.08, u.sun);
    // the thickness of the cut
    o = over(o, vec4f(0.78, 0.5, 0.1, inside(length(q - vec2f(5.0, -5.0)) - R) * on));
    var sl = slice(rq, R);
    let gleam = 0.07 * smoothstep(-0.4, 1.0, dot(q / R, vec2f(-0.7, 0.7)));
    return clamp(over(o, vec4f(sl.rgb + vec3f(gleam), sl.a * on)), vec4f(0.0), vec4f(1.0));
  }`;

const WEDGE = `
  fn paint(p: vec2f, uv: vec2f) -> vec4f {
    let q = p + vec2f(0.0, 19.0);
    let r = length(q);
    let disc = r - 39.0;
    let d = -smin(-disc, q.y, 5.0);
    let q2 = q - vec2f(3.0, -3.5);
    let under = -smin(39.0 - length(q2), q2.y, 5.0);
    let s = atan2(max(q.y, 0.001), q.x) / PI * 4.0;
    let loc = (fract(s) - 0.5) * PI / 4.0;
    let ribs = (PI / 8.0 - abs(loc)) * r - 1.0;
    let flesh = -smin(ribs, min(32.0 - r, q.y - 2.2), 3.0);
    let v = noise(vec2f(s * 6.0, r * 0.22));
    var c = vec3f(1.0, 0.96, 0.83);
    c = mix(c, mix(vec3f(1.0, 0.9, 0.47), vec3f(0.98, 0.75, 0.2), clamp(r / 44.0 + (v - 0.5) * 0.7, 0.0, 1.0)), inside(flesh));
    c = mix(c, vec3f(0.97, 0.7, 0.16), smoothstep(35.6, 36.6, r));
    let o = vec4f(0.76, 0.48, 0.1, inside(under));
    return clamp(over(o, vec4f(c, inside(d))), vec4f(0.0), vec4f(1.0));
  }`;

// The sill: a short sawn piece of old board, painted once.
const SILL = `
  fn pip(p: vec2f, x: f32) -> f32 {
    let q = p - vec2f(x, -193.5);
    return length(q * vec2f(0.55, 1.0 + q.x * 0.05)) - 2.7;
  }
  fn paint(p0: vec2f, uv: vec2f) -> vec4f {
    let p = p0 + vec2f(0.0, -208.0);
    let isTop = smoothstep(-212.6, -211.4, p.y);
    let back = clamp((p.y + 212.0) / 34.0, 0.0, 1.0) * 12.0;
    let jagL = (noise(vec2f(p.y * 0.3, 3.0)) - 0.5) * 11.0;
    let jagR = (noise(vec2f(p.y * 0.26, 17.0)) - 0.5) * 9.0;
    let ends = max(-384.0 + back + jagL - p.x, p.x - 396.0 + back + jagR);
    let low = -237.0 + (noise(vec2f(p.x * 0.04, 5.0)) - 0.5) * 3.0;
    let d = max(ends, max(p.y + 178.0, low - p.y));

    let grain = noise(vec2f(p.x * 0.012, p.y * 0.55)) * 0.6 + noise(vec2f(p.x * 0.05 + 9.0, p.y * 1.3)) * 0.4;
    let day = mix(vec3f(0.93, 0.9, 0.85), vec3f(1.0, 0.94, 0.77), u.sun);
    let coat = mix(day, vec3f(0.33, 0.41, 0.42), u.night);
    let bare = mix(vec3f(0.63, 0.49, 0.36), vec3f(0.29, 0.25, 0.21), u.night);
    let worn = noise(vec2f(p.x * 0.028, p.y * 0.16)) * 0.7 + grain * 0.3 + 0.2 * (1.0 - smoothstep(0.0, 16.0, -ends));
    // the paint is whole where the times are written
    let plate = (1.0 - smoothstep(24.0, 36.0, min(abs(p.x + 346.0), abs(p.x - 356.0)))) * (1.0 - isTop);
    let chip = smoothstep(0.69, 0.715, worn) * (1.0 - plate);
    var c = mix(coat, bare * (0.8 + 0.4 * grain), chip);
    c *= mix(0.77, 1.0, isTop) * (0.93 + 0.13 * grain);
    c = mix(c, c * 0.74, smoothstep(0.72, 0.8, grain) * 0.4);
    c += vec3f(0.08) * (1.0 - smoothstep(0.0, 1.7, abs(p.y + 211.0)));
    c *= 1.0 - 0.25 * (1.0 - smoothstep(0.0, 9.0, p.y - low)) * (1.0 - isTop);
    c *= 1.0 - 0.18 * (1.0 - smoothstep(0.0, 5.0, 396.0 - back - jagR - p.x));
    // the window stands here and keeps the light off
    let stand = smoothstep(-296.0, -286.0, p.x) * (1.0 - smoothstep(164.0, 178.0, p.x));
    c *= 1.0 - 0.42 * stand * exp(-max(-186.0 - p.y, 0.0) / 6.0) * isTop;

    let away = (p.x - u.lx) / 150.0;
    c += vec3f(0.5, 0.33, 0.09) * exp(-away * away) * mix(0.35, 1.0, isTop) * u.night;
    // light that came through the water, beside the bottle
    let cx = (p.x - 78.0 - (p.y + 208.0) * 0.5) / 30.0;
    let ripple = 1.0 - abs(noise(vec2f(p.x * 0.07 + p.y * 0.05, p.y * 0.12 - u.now * 0.22)) * 2.0 - 1.0);
    c += vec3f(0.62, 0.42, 0.13) * exp(-cx * cx) * (0.25 + 0.75 * smoothstep(0.7, 1.0, ripple)) * isTop * u.night;

    // groove still to be rolled over
    let gr = max(abs(p.y + 203.0) - 0.9, max(-330.0 - p.x, p.x - 340.0));
    c = mix(c, mix(vec3f(0.38, 0.48, 0.48), vec3f(0.68, 0.74, 0.66), u.night), inside(gr) * 0.8);

    // three pips, where the choruses are
    let dp = min(pip(p, u.pips.x), min(pip(p, u.pips.y), pip(p, u.pips.z)));
    let ps = p + vec2f(-1.5, 2.0);
    let dps = min(pip(ps, u.pips.x), min(pip(ps, u.pips.y), pip(ps, u.pips.z)));
    c = mix(c, c * 0.6, (1.0 - smoothstep(-1.0, 2.0, dps)) * 0.6);
    c = mix(c, vec3f(0.93, 0.8, 0.52), inside(dp));

    // the peel left behind
    let yc = -203.0 + sin(p.x * 0.045) * 2.0;
    let hw = 4.9 + sin(p.x * 0.083 + 1.0) * 1.1;
    let tips = max(-330.0 - p.x, p.x - u.px + 3.0);
    let pe = max(abs(p.y - yc) - hw, tips);
    c = mix(c, c * 0.55, (1.0 - smoothstep(-2.0, 4.0, max(abs(p.y - yc + 3.0) - hw, tips))) * 0.6);
    var pc = mix(vec3f(0.98, 0.8, 0.25), vec3f(0.97, 0.63, 0.38), smoothstep(0.5, 0.8, noise(p * vec2f(0.12, 0.5))));
    pc *= 0.93 + 0.1 * smoothstep(-3.0, 4.0, p.y - yc);
    pc = mix(pc, vec3f(1.0, 0.96, 0.82), smoothstep(-hw + 2.6, -hw + 1.6, p.y - yc));
    c = mix(c, pc * mix(1.0, 0.88, u.night), inside(pe));
    return clamp(vec4f(c, inside(d)), vec4f(0.0), vec4f(1.0));
  }`;

// The window: painted wood with an arch, two hinges, and one pane with breath on it.
const WINDOW = SASH_SHAPE + SLICE + WATER + `
  fn roofs(p: vec2f, w: f32, base: f32, seed: f32) -> f32 {
    var d = p.y - base + w * 0.12;
    let cell = floor(p.x / w);
    for (var i = -1; i <= 1; i++) {
      let id = cell + f32(i);
      let h = hash1(id * 3.7 + seed);
      let h2 = hash1(id * 5.3 + seed + 2.0);
      let x = abs(p.x - (id + 0.5 + (h2 - 0.5) * 0.3) * w);
      let hw = w * (0.4 + 0.2 * h);
      let eave = base + h2 * w * 0.35;
      let top = eave + w * (0.2 + 0.16 * h) * min(1.0, (1.0 - x / hw) * 1.6);
      let wall = max(x - hw * 0.87, p.y - eave);
      let roof = max(max(x - hw, (p.y - top) * 0.85), eave - 6.0 - p.y);
      d = min(d, min(wall, roof));
    }
    return d;
  }
  fn wire(p: vec2f) -> f32 {
    let x = p.x + 150.0;
    return abs(p.y - 112.0 - 0.00032 * x * x);
  }
  fn dawn(p: vec2f, a: f32, soft: f32) -> vec3f {
    var c = mix(u.cream, u.mist, smoothstep(-130.0, 210.0, p.y + (a - 0.5) * 300.0));
    c = mix(c, u.slate, smoothstep(0.5, 0.74, a) * 0.2);
    // where a wash dried, its edge stays
    c *= 1.0 - 0.05 * (1.0 - smoothstep(0.0, 0.014, abs(a - 0.55)));
    c = mix(c, u.slate, (1.0 - smoothstep(0.6, 3.4, wire(p))) * 0.4);
    c = mix(c, mix(u.mist, u.slate, 0.55), (1.0 - smoothstep(-soft, soft, roofs(p, 92.0, -84.0, 3.0))) * 0.55);
    c = mix(c, u.slate, (1.0 - smoothstep(-soft * 0.8, soft * 0.8, roofs(p, 150.0, -146.0, 11.0))) * 0.6);
    return c;
  }
  fn garden(p: vec2f, t: f32, glow: f32) -> vec3f {
    var c = mix(vec3f(0.055, 0.145, 0.175), vec3f(0.13, 0.29, 0.34), smoothstep(-200.0, 240.0, p.y));
    c = mix(c, vec3f(0.03, 0.09, 0.11), (1.0 - smoothstep(0.5, 1.8, wire(p))) * 0.85);
    c = mix(c, vec3f(0.05, 0.13, 0.155), 1.0 - smoothstep(-3.0, 3.0, roofs(p, 92.0, -84.0, 3.0)));
    c = mix(c, vec3f(0.028, 0.078, 0.095), 1.0 - smoothstep(-2.0, 2.0, roofs(p, 150.0, -146.0, 11.0)));
    let qx = p.x + p.y * 0.12;
    let id = floor(qx / 9.0);
    let hh = hash1(id * 1.37 + 4.0);
    let yy = fract(p.y / 280.0 + t * (1.3 + hh) + hh * 7.0);
    let streak = 1.0 - smoothstep(0.4, 1.3, abs(fract(qx / 9.0) - 0.5) * 9.0);
    c += vec3f(0.5, 0.62, 0.6) * streak * smoothstep(0.8, 0.98, yy) * step(0.45, hh) * 0.24;
    let d = length(p - u.lem);
    c += vec3f(1.0, 0.72, 0.2) * (exp(-d / 95.0) * 0.6 + exp(-d / 240.0) * 0.2) * glow;
    return c;
  }
  fn paint(p0: vec2f, uv: vec2f) -> vec4f {
    let p = p0 + vec2f(-62.0, 22.0);
    let d = sash(p);
    let hole = max(d + 17.0, -162.0 - p.y);
    let e = -hole;

    // ---- the pane
    let wq = (p - vec2f(-92.0, 22.0)) / vec2f(125.0, 215.0);
    let quiet = exp(-dot(wq, wq) * 1.1);
    let calm = 1.0 - 0.7 * quiet;
    let b1 = beads(p, 34.0, u.now);
    let b2 = beads(p + vec2f(17.0, 5.0), 15.0, u.now * 1.3);
    let rn = runner(p, u.now * 1.4) * u.rain;
    let n = b1.xy + b2.xy * 0.6 + rn.xy;
    let k = clamp(b1.z + b2.z * 0.7 + rn.z, 0.0, 1.0) * calm * (0.4 + 0.6 * u.rain);

    let a = fbm(p * 0.007 + vec2f(3.0, 1.0), 4);
    var fog = dawn(p + n * 12.0, a, 15.0 + 11.0 * u.bridge - 8.0 * u.after);
    fog = mix(fog, u.mist, u.bridge * 0.4);
    fog = mix(fog, u.cream, u.after * 0.25);
    fog = mix(fog, vec3f(0.93, 0.955, 0.945), quiet * 0.5);
    fog += vec3f((noise(p * 0.55) - 0.5) * 0.045);
    fog = mix(fog, vec3f(0.97, 0.985, 0.99), u.breath * quiet);

    // it clears outward from the lemon
    let dl = length(p - u.lem);
    let clearing = smoothstep(-130.0, 50.0, u.night * 1150.0 - 140.0 - dl - (fbm(p * 0.011, 3) - 0.5) * 260.0) * smoothstep(0.0, 0.1, u.night);
    let seen = garden(p + n * 34.0, u.now, u.night * (0.9 + 0.12 * u.beat));
    let dim = mix(fog, fog * vec3f(0.42, 0.52, 0.56), u.night);
    var c = mix(dim, seen, clamp(clearing + rn.w * 0.25 * calm * (1.0 - u.sun), 0.0, 1.0));

    // the great slice, seen through the glass
    let R = max(u.size, 1.0);
    let dc = length(p - u.core);
    let sl = slice(rot(p + n * 22.0 - u.core, u.spin), R);
    c = mix(c, vec3f(1.0, 0.9, 0.58), (0.35 + 0.55 * exp(-max(dc - R, 0.0) / 110.0)) * u.sun);
    c = mix(c, sl.rgb + vec3f(0.05), sl.a * smoothstep(0.0, 0.08, u.sun));
    c = mix(c, vec3f(1.0, 0.97, 0.82), quiet * 0.28 * u.sun);

    // each drop: a dark lens above, a bright foot below
    c = mix(c, c * mix(0.62, 1.25, smoothstep(0.7, -0.7, n.y)), k * 0.75);
    let warm = mix(vec3f(1.0), vec3f(1.0, 0.86, 0.45), u.night);
    let spark = k * smoothstep(0.35, 0.8, n.y * 0.8 - n.x * 0.5);
    c += warm * spark * mix(0.3, 0.34 * exp(-dl / 300.0) + 0.1, u.night);

    // one broad reflection, and the shadow the frame lays on the glass
    let band = p.x * 0.8 - p.y * 0.55;
    c += vec3f(0.05) * (smoothstep(-290.0, -286.0, band) * (1.0 - smoothstep(-248.0, -244.0, band)) + smoothstep(-236.0, -233.0, band) * (1.0 - smoothstep(-226.0, -223.0, band)));
    let lee = min(p.x + 273.0, 704.0 - length(p - vec2f(-65.0, -489.0)));
    c *= 1.0 - 0.3 * (1.0 - smoothstep(0.0, 10.0, lee));
    c = mix(c, vec3f(0.9, 0.97, 0.95), (1.0 - smoothstep(0.4, 1.8, abs(e - 2.6))) * 0.4);
    // the breath does not reach the rim of the glass
    let thin = 1.0 - smoothstep(2.0, 24.0, e + (a - 0.5) * 34.0);
    let paneA = mix(0.985, mix(0.74, 0.9, max(u.night, u.sun)), thin);

    // ---- the wood
    let stile = step(208.0, abs(p.x + 65.0));
    let gq = mix(vec2f(p.x * 0.02, p.y * 0.6), vec2f(p.x * 0.6, p.y * 0.02), stile);
    let grain = noise(gq) * 0.6 + noise(gq * 2.7 + vec2f(5.0)) * 0.4;
    let worn = noise(p * vec2f(0.05, 0.035)) * 0.62 + noise(p * 0.19) * 0.3 + 0.12 * smoothstep(40.0, -190.0, p.y);
    let chip = smoothstep(0.66, 0.68, worn);
    let day = mix(vec3f(0.93, 0.91, 0.86), vec3f(1.0, 0.94, 0.77), u.sun);
    let coat = mix(day, vec3f(0.34, 0.43, 0.44), u.night);
    let bare = mix(vec3f(0.62, 0.48, 0.35), vec3f(0.29, 0.25, 0.21), u.night) * (0.78 + 0.44 * grain);
    var w = mix(coat * (0.93 + 0.1 * grain), bare, chip);
    w = mix(w, w * 0.8, (smoothstep(0.63, 0.66, worn) - chip) * 0.8);
    let facing = (sash(p + vec2f(-1.4, 1.4)) - d) / 2.0;
    w *= 1.0 + 0.16 * facing * (1.0 - smoothstep(0.0, 4.5, -d));
    w *= 1.0 - 0.3 * facing * (1.0 - smoothstep(0.0, 4.5, hole)) * step(0.0, hole);
    w *= 1.0 - 0.3 * (1.0 - smoothstep(0.4, 1.4, abs(abs(p.x + 65.0) - 208.0))) * step(0.0, hole);
    let lamp = exp(-length(p - u.lem) / 130.0) * u.night;
    w += vec3f(0.95, 0.62, 0.17) * lamp;

    // the depth of the frame: its top catches light, its right side is in shade
    let deep = max(min(sash(p - vec2f(4.0, 3.0)), sash(p - vec2f(8.0, 6.0))), -(d + 10.0));
    let side = smoothstep(158.0, 160.5, p.x);
    var sc = coat * mix(1.04, 0.6, side) * (0.92 + 0.12 * grain);
    sc += vec3f(1.0, 0.66, 0.2) * lamp * side * 1.3;
    var o = vec4f(sc, inside(deep));

    // two old hinges
    let hy = select(-104.0, 126.0, p.y > 10.0);
    let hq = p - vec2f(-292.0, hy);
    let hd = sdBox(hq, vec2f(6.5, 20.0), 3.0);
    let front = mix(w, c, inside(hole));
    o = over(o, vec4f(front, inside(d) * mix(1.0, paneA, inside(hole))));
    var brass = mix(vec3f(0.42, 0.31, 0.14), vec3f(0.86, 0.69, 0.36), smoothstep(6.0, -3.5, abs(hq.x + 2.0)));
    brass *= 1.0 - 0.45 * (1.0 - smoothstep(0.5, 1.4, abs(abs(hq.y) - 7.0)));
    brass *= mix(1.0, 0.62, u.night);
    o = over(o, vec4f(brass, inside(hd)));
    return clamp(o, vec4f(0.0), vec4f(1.0));
  }`;

// A bottle half full of water on the sill, and a lemon twig leaning in it.
// Painted in stage coordinates (w), like a print in a few inks.
const BOTTLE = SASH_SHAPE + SLICE + `
  fn leaf(p: vec2f, a: vec2f, b: vec2f, w: f32, bend: f32) -> vec3f {
    let ax = b - a;
    let L = length(ax);
    let dir = ax / L;
    let x = dot(p - a, dir) / L;
    let xc = clamp(x, 0.0, 1.0);
    let y = dot(p - a, vec2f(-dir.y, dir.x)) - bend * 4.0 * xc * (1.0 - xc);
    let hw = w * pow(max(sin(PI * pow(xc, 0.75)), 0.0), 0.8);
    return vec3f(max(abs(y) - hw, max(-x, x - 1.0) * L), x, y / w);
  }
  fn turned(p: vec2f, c: vec2f, a: f32) -> vec2f {
    let q = p - c;
    return c + vec2f(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a));
  }
  // the bottle's outline: body, shoulder, neck, lip
  fn vessel(w: vec2f) -> f32 {
    let k = clamp((w.y + 62.0) / 50.0, 0.0, 1.0);
    let hw = mix(52.0, 17.0, k * k * (3.0 - 2.0 * k)) + 3.5 * smoothstep(14.0, 17.0, w.y);
    let slope = 4.2 * k * (1.0 - k);
    let side = (abs(w.x - 160.0) - hw) / sqrt(1.0 + slope * slope);
    return max(-smin(-side, w.y + 200.0, 14.0), w.y - 28.0);
  }
  fn fruit(q: vec2f) -> f32 {
    return smin(length(q * vec2f(1.1, 1.0)) - 44.0, length(q - vec2f(2.0, -45.0)) - 6.5, 12.0);
  }
  fn stalk(q: vec2f) -> f32 { return sdSegment(q, vec2f(132.0, -186.0), vec2f(170.0, 25.0)) - 2.8; }
  fn twig(q: vec2f) -> f32 {
    var d = min(stalk(q), sdSegment(q, vec2f(170.0, 25.0), vec2f(190.0, 92.0)) - 2.8);
    d = min(d, sdSegment(q, vec2f(190.0, 92.0), vec2f(230.0, 148.0)) - 2.5);
    d = min(d, sdSegment(q, vec2f(230.0, 148.0), vec2f(272.0, 167.0)) - 2.1);
    d = min(d, sdSegment(q, vec2f(272.0, 167.0), vec2f(298.0, 158.0)) - 1.8);
    d = min(d, sdSegment(q, vec2f(298.0, 158.0), vec2f(309.0, 108.0)) - 1.6);
    return smin(d, length(q - vec2f(190.0, 92.0)) - 3.6, 4.0);
  }
  // two greens printed over each other, a pale midrib left open
  fn wash(l: vec3f, dark: vec3f, light: vec3f, n: vec3f) -> vec3f {
    var c = mix(dark, light, smoothstep(0.3, 0.7, n.z + l.z * 0.3));
    c = mix(c, light * 1.25, smoothstep(0.62, 0.76, n.x) * 0.4);
    c = mix(c, dark * 0.75, smoothstep(0.62, 0.78, n.y) * 0.4);
    let vein = smoothstep(0.9, 1.0, sin((l.y * 7.0 - abs(l.z) * 1.3) * TAU));
    c = mix(c, light * 1.3, vein * 0.35);
    c *= mix(0.7, 1.0, smoothstep(0.0, 5.0, -l.x));
    return mix(c, vec3f(0.62, 0.72, 0.52), (1.0 - smoothstep(0.03, 0.08, abs(l.z))) * 0.75);
  }
  fn paint(p: vec2f, uv: vec2f) -> vec4f {
    let w = p + vec2f(260.0, 25.0);
    let n = vec3f(noise(w * 0.62), noise(w * 0.55 + vec2f(40.0, 9.0)), noise(w * 0.035));
    let q = turned(w, vec2f(170.0, 25.0), -u.sway.x);
    let f = turned(q, vec2f(298.0, 158.0), -u.sway.y) - vec2f(310.0, 66.0);
    let df = fruit(f);
    let x = w.x - 160.0;
    let gd = vessel(w);
    let body = inside(gd);
    let rim = 1.0 - smoothstep(0.0, 10.0, -gd);
    // how much of the lemon's light arrives here
    let lit = clamp(exp(-length(w - u.lem) / 190.0) * 1.6, 0.0, 1.0) * u.night;

    // what it throws on the window behind it
    let sq = q + vec2f(-11.0, 10.0);
    let thrown = min(min(leaf(sq, vec2f(190.0, 92.0), vec2f(104.0, 160.0), 25.0, -10.0).x, twig(sq)), vessel(w + vec2f(-9.0, 7.0)) + 3.0);
    var o = vec4f(0.05, 0.14, 0.16, (1.0 - smoothstep(-5.0, 6.0, thrown)) * 0.24 * inside(sash(w)));

    // standing on the sill
    let foot = length((w - vec2f(163.0, -197.0)) * vec2f(1.0, 7.0)) - 48.0;
    o = over(o, vec4f(0.05, 0.14, 0.16, (1.0 - smoothstep(-14.0, 16.0, foot)) * 0.38));

    // the empty part of the glass is only a tint; what stands behind shows through
    let level = -116.0 + sin(u.now * 1.1 + x * 0.05) * 0.5;
    let el = clamp(x / 48.0, -1.0, 1.0);
    let arc = sqrt(max(1.0 - el * el, 0.0)) * 6.0;
    let wet = step(w.y, level);
    var b = mix(mix(vec3f(0.84, 0.91, 0.9), vec3f(1.0, 0.95, 0.76), u.sun), vec3f(0.3, 0.37, 0.35), u.night);
    b += vec3f(0.6, 0.4, 0.1) * lit * smoothstep(-20.0, 50.0, x) * 0.6;

    // water: a wash, darker toward the wall, with threads of light moving in it
    let deep = clamp((level - w.y) / 84.0, 0.0, 1.0);
    var wc = mix(vec3f(0.66, 0.8, 0.79), vec3f(0.46, 0.64, 0.65), deep);
    wc = mix(wc, mix(vec3f(1.0, 0.92, 0.6), vec3f(0.96, 0.78, 0.34), deep), u.sun * 0.85);
    wc = mix(wc, vec3f(0.24, 0.27, 0.2), u.night);
    wc *= 1.0 - 0.3 * el * el * el * el;
    wc *= 0.94 + 0.12 * n.z;
    let cv = noise(vec2f(w.x * 0.075 + w.y * 0.03, w.y * 0.045 - u.now * 0.22) + vec2f(n.z * 1.5));
    let ridge = 1.0 - abs(cv * 2.0 - 1.0);
    let thread = smoothstep(0.86, 0.99, ridge) * (0.35 + 0.65 * deep);
    wc += mix(vec3f(0.12), vec3f(0.8, 0.56, 0.2), u.night) * thread;
    // the round of water gathers the light on the side away from the lemon
    let gx = x + 26.0 - deep * 8.0;
    let gather = exp(-gx * gx / 260.0) * smoothstep(0.1, 0.9, deep);
    let fill = 0.3 + 0.3 * smoothstep(-40.0, 48.0, x) + 0.55 * gather;
    wc += vec3f(1.0, 0.68, 0.2) * fill * u.night * (0.6 + 0.05 * u.beat);
    wc += vec3f(0.12, 0.12, 0.1) * gather * (1.0 - u.night);

    // the stalk under water: shifted, thicker, with air clinging to it
    let qw = vec2f(160.0 + (q.x - 160.0) / 1.5, q.y);
    let sw = stalk(qw);
    let bark = mix(vec3f(0.33, 0.4, 0.24), vec3f(0.52, 0.5, 0.3), smoothstep(0.35, 0.7, n.x));
    let barkWet = mix(bark * 0.92, vec3f(0.62, 0.47, 0.16), u.night * 0.6);
    wc = mix(wc, barkWet * (1.0 - 0.25 * smoothstep(-2.5, 0.0, sw)), inside(sw * 1.4) * 0.88);
    let cellY = floor(w.y / 11.0);
    let hb = hash1(cellY * 2.3 + 5.0);
    let lineX = 160.0 + (132.0 + (w.y + 186.0) * 0.18 - 160.0) * 1.5;
    let air = length(vec2f(w.x - lineX - (hb - 0.5) * 13.0, (fract(w.y / 11.0) - 0.5) * 11.0)) - (0.9 + hb);
    wc = mix(wc, mix(vec3f(0.97, 0.99, 0.97), vec3f(1.0, 0.88, 0.52), u.night), (1.0 - smoothstep(0.2, 1.1, abs(air))) * 0.7 * step(-184.0, w.y));
    b = mix(b, wc, wet);

    // the surface: a flat ellipse, small rings where the stalk goes in
    let face = max(abs(w.y - level) - arc, abs(x) - 48.0);
    let onFace = inside(face);
    let inner = inside(gd + 4.0);
    var sc = mix(b, mix(vec3f(0.94, 0.96, 0.93), vec3f(0.42, 0.42, 0.28), u.night), 0.5);
    let rr = length(vec2f(x + 15.0, (w.y - level) * 8.0));
    sc += vec3f(0.16, 0.15, 0.11) * smoothstep(0.6, 1.0, sin(rr * 0.5 - u.now * 1.6)) * exp(-rr / 24.0);
    let gl = vec2f(x - 21.0, (w.y - level) * 6.0);
    sc += vec3f(1.0, 0.76, 0.28) * exp(-dot(gl, gl) / 240.0) * u.night * 0.8;
    b = mix(b, sc, onFace * inner);
    let bow = 1.0 - smoothstep(0.5, 1.7, abs(w.y - level + arc));
    let under = 1.0 - smoothstep(0.6, 2.2, abs(w.y - level + arc + 2.4));
    let back = 1.0 - smoothstep(0.3, 1.2, abs(w.y - level - arc));
    b = mix(b, b * 0.62, under * inner * 0.6);
    b = mix(b, mix(vec3f(0.99, 1.0, 0.97), vec3f(1.0, 0.86, 0.44), u.night), max(bow * 0.9, back * 0.45) * inner);

    // thick foot of the glass
    let heel = 1.0 - smoothstep(-192.0, -187.0, w.y - el * el * 3.0);
    b = mix(b, mix(b * 0.74, vec3f(0.72, 0.52, 0.2), u.night * 0.5), heel * 0.7);
    b = mix(b, vec3f(1.0, 0.97, 0.86), (1.0 - smoothstep(0.4, 1.6, abs(w.y + 189.0 - el * el * 3.0))) * mix(0.6, 0.4, u.night) * inner);
    o = over(o, vec4f(b, body * mix(mix(0.24, 0.72, rim), 0.9, max(wet, onFace))));

    // twig above the water, then the leaves
    let bk = bark * (0.86 + 0.24 * n.y);
    let dt = twig(q);
    o = over(o, vec4f(bk * mix(0.75, 1.0, smoothstep(0.0, 2.0, -dt)), inside(dt) * step(level, w.y)));
    let lB = leaf(q, vec2f(230.0, 148.0), vec2f(196.0, 232.0), 22.0, 8.0);
    o = over(o, vec4f(wash(lB, vec3f(0.1, 0.27, 0.24), vec3f(0.2, 0.4, 0.33), n), inside(lB.x)));
    let lA = leaf(q, vec2f(190.0, 92.0), vec2f(104.0, 160.0), 25.0, -10.0);
    o = over(o, vec4f(wash(lA, vec3f(0.09, 0.25, 0.2), vec3f(0.2, 0.41, 0.29), n), inside(lA.x)));
    let lC = leaf(q, vec2f(272.0, 167.0), vec2f(372.0, 196.0), 22.0, 14.0);
    o = over(o, vec4f(wash(lC, vec3f(0.12, 0.29, 0.21), vec3f(0.25, 0.44, 0.28), n), inside(lC.x)));
    let lD = leaf(q, vec2f(206.0, 114.0), vec2f(250.0, 30.0), 17.0, 8.0);
    o = over(o, vec4f(wash(lD, vec3f(0.08, 0.23, 0.21), vec3f(0.17, 0.36, 0.29), n), inside(lD.x)));

    // away from the lemon, twig and leaves darken at night (the glass has its own light)
    let near = exp(-max(df, 0.0) / 60.0);
    let shade = mix(vec3f(1.0), vec3f(0.66, 0.76, 0.78) + vec3f(1.4, 1.0, 0.3) * near, u.night);
    let leafy = max(max(inside(lA.x), inside(lB.x)), max(max(inside(lC.x), inside(lD.x)), inside(dt) * step(level, w.y)));
    o = vec4f(mix(o.rgb, o.rgb * shade, leafy), o.a);

    // lines of the glass, over what stands in it
    let lw = 0.7 + 0.9 * noise(w * 0.07);
    let right = smoothstep(-34.0, 50.0, x);
    let ink = mix(vec3f(0.25, 0.41, 0.44), mix(vec3f(0.36, 0.5, 0.5), vec3f(1.0, 0.82, 0.4), clamp(lit * (0.4 + right), 0.0, 1.0)), u.night);
    let pale = mix(vec3f(0.99, 0.99, 0.96), vec3f(1.0, 0.88, 0.52), u.night);
    o = over(o, vec4f(ink, (1.0 - smoothstep(lw, lw + 1.1, abs(gd + 1.2))) * 0.85 * body));
    o = over(o, vec4f(pale, (1.0 - smoothstep(0.3, 1.4, abs(gd + 4.4))) * 0.5 * body));
    let mx = clamp(x / 20.0, -1.0, 1.0);
    let lip = abs(abs(w.y - 24.0) - 3.2 * sqrt(1.0 - mx * mx));
    o = over(o, vec4f(ink, (1.0 - smoothstep(0.4, 1.4, lip)) * 0.65 * body));
    // unprinted paper for the highlights
    let rough = (n.x - 0.5) * 3.0;
    let h1 = sdSegment(w, vec2f(121.0, -170.0), vec2f(121.0, -76.0)) - 2.6 + rough;
    let h2 = sdSegment(w, vec2f(201.0, -158.0), vec2f(201.0, -84.0)) - 1.3 + rough * 0.6;
    let h3 = sdSegment(w, vec2f(149.0, -10.0), vec2f(149.0, 12.0)) - 1.5 + rough * 0.5;
    o = over(o, vec4f(pale, inside(min(h1, h3)) * mix(0.8, 0.35, u.night)));
    o = over(o, vec4f(pale, inside(h2) * mix(0.5, 0.85, u.night)));

    // the lemon: flat yellow, ochre dots for the shadow, bare paper for the light
    let r = length(f) / 44.0;
    let turnAway = smoothstep(16.0, 44.0, 30.0 - f.y * 0.8 + f.x * 0.55 + (n.z - 0.5) * 24.0);
    let dots = halftone(w, 4.2, 0.5, turnAway * 0.75);
    var c = mix(vec3f(0.98, 0.83, 0.28), vec3f(0.95, 0.72, 0.2), turnAway * 0.6);
    c = mix(c, vec3f(0.8, 0.55, 0.13), dots * 0.5);
    c = mix(c, vec3f(1.0, 0.92, 0.55), smoothstep(0.62, 0.8, n.y) * 0.4);
    let hl = length((f - vec2f(-14.0, 17.0)) * vec2f(1.0, 0.8)) + (n.x - 0.5) * 7.0;
    c = mix(c, vec3f(1.0, 0.97, 0.8), (1.0 - smoothstep(7.0, 11.0, hl)) * 0.75);
    c *= mix(1.0, mix(0.78, 1.0, smoothstep(0.0, 5.0, -df)), 1.0 - u.night);
    c *= 1.0 - 0.35 * (1.0 - smoothstep(1.0, 9.0, length(f - vec2f(0.0, 43.0))));
    c = mix(c, vec3f(1.0, 0.86, 0.36) + vec3f(0.0, 0.1, 0.24) * clamp(1.0 - r, 0.0, 1.0), u.night * 0.72);
    o = over(o, vec4f(c, inside(df)));

    let opened = slice(f, 38.0);
    o = over(o, vec4f(opened.rgb, opened.a * smoothstep(0.0, 10.0, u.cut * 100.0 - 50.0 - f.x)));
    return clamp(o, vec4f(0.0), vec4f(1.0));
  }`;

// A paper tag, tied to the neck of the bottle, for the name of the song.
const LABEL = `
  fn paint(p0: vec2f, uv: vec2f) -> vec4f {
    let p = p0 + vec2f(265.0, -92.0);
    let v = p - u.at;
    let q = vec2f(v.x * cos(u.tilt) + v.y * sin(u.tilt), v.y * cos(u.tilt) - v.x * sin(u.tilt));
    let shape = max(sdBox(q, vec2f(65.0, 38.0), 2.0), (-q.x + abs(q.y) - 88.0) * 0.707);
    let eye = length(q - vec2f(-53.0, 0.0));
    let thick = max(sdBox(q - vec2f(2.0, -2.0), vec2f(65.0, 38.0), 2.0), (-q.x + 2.0 + abs(q.y + 2.0) - 88.0) * 0.707);
    var o = vec4f(0.05, 0.13, 0.15, (1.0 - smoothstep(-6.0, 6.0, length((p - vec2f(300.0, -190.0)) * vec2f(1.0, 9.0)) - 62.0)) * 0.35);
    let gloom = mix(vec3f(1.0), vec3f(0.93, 0.78, 0.5), u.night);
    o = over(o, vec4f(vec3f(0.7, 0.62, 0.48) * gloom, inside(thick)));
    var c = mix(vec3f(0.955, 0.93, 0.86), vec3f(1.0, 0.95, 0.78), u.sun) * (0.93 + 0.08 * paper(q));
    c = mix(c, vec3f(0.86, 0.78, 0.62), smoothstep(0.55, 0.8, noise(q * 0.045 + vec2f(3.0))) * 0.35);
    c *= 1.0 + 0.05 * smoothstep(-3.0, 0.0, shape) * step(0.0, q.y);
    c *= gloom * (1.0 - 0.12 * u.night * smoothstep(30.0, -38.0, q.y));
    c = mix(c, vec3f(0.96, 0.75, 0.25), inside(abs(eye - 6.0) - 2.2));
    o = over(o, vec4f(c, inside(shape) * (1.0 - inside(eye - 3.4))));
    // twine
    let a = vec2f(177.0, 3.0);
    let b = vec2f(208.0, -84.0);
    let e = u.at + vec2f(-53.0 * cos(u.tilt), -53.0 * sin(u.tilt));
    var s = smin(sdSegment(p, a, b), sdSegment(p, b, e), 5.0) - 1.1;
    s = min(s, sdSegment(p, vec2f(143.0, 4.0), a) - 1.7);
    s = min(s, sdSegment(p, a, vec2f(188.0, -13.0)) - 0.9);
    let twist = 0.82 + 0.3 * step(0.5, fract((p.x + p.y) * 0.22));
    o = over(o, vec4f(vec3f(0.72, 0.58, 0.38) * twist * mix(1.0, 0.85, u.night), inside(s)));
    return clamp(o, vec4f(0.0), vec4f(1.0));
  }`;

// The small lemon, rolling out of its skin; it passes in front of the bottle.
const ROLL = `
  fn paint(p: vec2f, uv: vec2f) -> vec4f {
    let R = 15.0 + 1.6 * u.hov;
    let q = p - vec2f(0.0, R - 15.0);
    let th = (u.px + 330.0) / 15.0;
    let w = vec2f(q.x * cos(th) - q.y * sin(th), q.x * sin(th) + q.y * cos(th));
    let turn = (atan2(w.y, w.x) + PI) / TAU;
    var lc = mix(vec3f(0.99, 0.81, 0.25), vec3f(0.98, 0.64, 0.36), smoothstep(0.5, 0.8, noise(w * 0.35 + vec2f(20.0))));
    lc = mix(lc, vec3f(1.0, 0.95, 0.8), 1.0 - smoothstep(u.progress - 0.03, u.progress, turn));
    lc = mix(lc, vec3f(0.9, 0.66, 0.27), (1.0 - smoothstep(1.0, 2.6, length(w))) * 0.7);
    lc *= 1.0 - 0.3 * smoothstep(-2.0, -17.0, q.y - q.x * 0.3);
    lc += vec3f(0.1) * (1.0 - smoothstep(0.0, 8.0, length(q - vec2f(-4.0, 6.0))));
    let sh = length((p - vec2f(0.0, -16.0)) * vec2f(1.0, 3.4)) - 15.0;
    var o = vec4f(0.05, 0.12, 0.14, (1.0 - smoothstep(-6.0, 5.0, sh)) * 0.35);
    o = over(o, vec4f(lc, inside(length(q) - R)));
    return clamp(o, vec4f(0.0), vec4f(1.0));
  }`;

const MARK = `
  fn paint(p: vec2f, uv: vec2f) -> vec4f {
    let q = p + (vec2f(noise(p * 0.09), noise(p * 0.09 + vec2f(20.0))) - vec2f(0.5)) * 4.0;
    let a = atan2(q.y, q.x);
    let ring = abs(length(q) - 24.0 - a * 0.5) - 1.7;
    let gap = smoothstep(2.75, 2.95, abs(a));
    var tri = sdSegment(q, vec2f(-6.0, 10.0), vec2f(-6.0, -10.0));
    tri = min(tri, sdSegment(q, vec2f(-6.0, -10.0), vec2f(11.0, 0.0)));
    tri = min(tri, sdSegment(q, vec2f(11.0, 0.0), vec2f(-6.0, 10.0))) - 2.3;
    let bars = min(sdSegment(q, vec2f(-6.0, 9.0), vec2f(-6.0, -9.0)), sdSegment(q, vec2f(6.0, 9.0), vec2f(6.0, -9.0))) - 2.5;
    let sign = mix(inside(tri), inside(bars), u.play);
    let k = max(sign, inside(ring) * (1.0 - gap) * (0.65 + 0.35 * u.hov));
    return vec4f(u.ink, k * 0.95);
  }`;

// The other half, traced with a finger while nobody sings.
const SKETCH = `
  fn paint(p: vec2f, uv: vec2f) -> vec4f {
    let q = p + (vec2f(noise(p * 0.035), noise(p * 0.035 + vec2f(20.0))) - vec2f(0.5)) * 4.5;
    let r = length(q);
    let a = (atan2(q.y, q.x) + PI) / TAU;
    let body = smin(length(q * vec2f(1.04, 1.0)) - 70.0, length(q - vec2f(3.0, -73.0)) - 8.0, 16.0);
    let stroke = min(abs(body) - 2.3, abs(r - 57.0) - 1.4);
    let s = a * 8.0;
    let id = floor(s);
    let spoke = max(abs(fract(s) - 0.5) * TAU / 8.0 * r - 1.9, max(9.0 - r, r - 49.0));
    let k1 = inside(stroke) * (1.0 - smoothstep(u.draw * 2.0 - 0.01, u.draw * 2.0, a));
    let k2 = inside(spoke) * step((id + r / 54.0) / 8.0, u.draw * 2.0 - 1.0);
    let k = max(k1, k2);
    let rim = 1.0 - smoothstep(0.0, 5.0, min(stroke, spoke));
    let c = mix(vec3f(0.95, 0.98, 0.97), vec3f(0.11, 0.27, 0.31), k);
    return vec4f(c, max(k * 0.85, rim * 0.25 * smoothstep(0.9, 1.0, u.draw)) * u.a);
  }`;

const DRIP = `
  fn paint(p: vec2f, uv: vec2f) -> vec4f {
    let y = 45.0 - p.y;
    let x = p.x + sin(y * 0.11) * 0.8;
    let body = max(abs(x) - 1.0, max(-y, y - u.len));
    let head = length(vec2f(x, (y - u.len) * 0.8)) - 2.8;
    return vec4f(0.05, 0.18, 0.21, max(inside(body) * 0.75, inside(head)) * u.a);
  }`;

export default function ({ kit }) {
  const { clamp, lerp } = kit;
  const song = kit.song;
  const ramp = (t, a, b) => kit.ease.smooth(clamp((t - a) / (b - a)));
  const span = (t, [a, b], up, down) => ramp(t, a - 0.5, a + up) * (1 - ramp(t, b, b + down));
  const isNight = (line) => NIGHTS.some(([a, b]) => line.start >= a - 0.8 && line.start < b);
  const isSun = (line) => line.start >= SUN[0] - 0.8 && line.start < SUN[1];

  const stage = kit.layer();

  // ==== what comes out over the desktop, all of it behind the thing itself
  const sunrise = kit.shade(stage, SUNRISE, { uniforms: { sun: 0, size: 1, spin: 0, core: CORE } });
  const wet = kit.shade(stage, WET, { uniforms: { spill: 0, lem: LEMON } });
  const glow = kit.shade(stage, GLOW, { x: LEMON[0], y: LEMON[1], w: 330, h: 330, uniforms: { night: 0 } });
  sunrise.visible = wet.visible = glow.visible = false;

  // segments of the great slice: where each comes to rest, its angle and size
  const wedges = [
    [-414, -112, 2.5, 0.95], [-424, 205, 0.8, 0.8], [408, -66, -2.2, 0.95],
    [424, 74, -1.1, 0.72], [414, 222, -0.5, 0.66],
  ].map(([x, y, rot, scale], i) => {
    const mesh = kit.shade(stage, WEDGE, { w: 100, h: 60 });
    mesh.visible = false;
    return { mesh, x, y, rot, scale, delay: 0.5 + i * 0.28 };
  });

  // drops thrown off the pane, landing beside it
  const bead = kit.canvas(64, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const body = g.createLinearGradient(0, 6, 0, 58);
    body.addColorStop(0, "#1f454d");
    body.addColorStop(0.55, "#6f969b");
    body.addColorStop(1, "#d3e4e2");
    g.fillStyle = body;
    g.beginPath();
    g.arc(32, 32, 26, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#fbfffd";
    g.beginPath();
    g.ellipse(23, 21, 7, 5, -0.7, 0, Math.PI * 2);
    g.fill();
  });
  let spill = 0;
  kit.particles(stage, 44, { shape: bead, blend: "normal", size: 10, color: "#ffffff" }, (p, i, m) => {
    const turn = m.t / (1.7 + kit.hash(i) * 1.4) + kit.hash(i + 50);
    const k = Math.floor(turn), f = turn - k;
    const h = (n) => kit.hash(i * 71 + k * 137 + n);
    const side = i % 2 ? 1 : -1;
    const x0 = side < 0 ? -282 : 152;
    const x1 = x0 + side * lerp(45, side < 0 ? 160 : 280, h(1));
    const y0 = lerp(-70, 180, h(2));
    const y1 = Math.min(y0 - 50, lerp(-228, -20, h(3)));
    const a = clamp(f / 0.55), rest = clamp((f - 0.55) / 0.45);
    p.vx = p.vy = p.vz = 0;
    p.x = lerp(x0, x1, a);
    p.y = lerp(y0, y1, a * a) + 28 * Math.sin(Math.PI * a) - rest * rest * 8;
    p.size = (7 + 8 * h(4)) * (1 + 0.35 * kit.ease.out(clamp(rest * 5)));
    p.alpha = spill * Math.min(1, f * 10) * (1 - rest * rest) * 0.9;
  });

  // ==== the thing: sill, window
  const px = (t) => lerp(X0, X1, clamp(t / song.duration));
  const sill = kit.shade(stage, SILL, {
    y: -208, w: 880, h: 90,
    uniforms: { night: 0, sun: 0, px: X0, lx: LEMON[0], pips: [px(NIGHTS[0][0]), px(NIGHTS[1][0]), px(SUN[0])] },
  });

  const pane = kit.shade(stage, WINDOW, {
    x: -62, y: 22, w: 500, h: 450,
    uniforms: {
      cream: "#ebe5d4", mist: "#bccbcc", slate: "#8fa6a9",
      night: 0, sun: 0, size: 1, spin: 0, rain: 1, bridge: 0, breath: 0, after: 0, lem: LEMON, core: CORE,
    },
  });

  const sketch = kit.shade(stage, SKETCH, { x: WORDS_X, y: 34, w: 220, h: 190, uniforms: { draw: 0, a: 0 } });

  // ---- how a line is set: two columns, broken at a space or where a phrase begins,
  // the second one starting lower, as one writes by hand
  const STEP = 1.05, GAP = 1.95, DROP = 0.8;
  const layouts = new Map();
  function layout(line, size) {
    const key = line.i + ":" + size;
    if (layouts.has(key)) return layouts.get(key);
    const chars = Array.from(line.text);
    const n = chars.length;
    const blank = (c) => /\s/.test(c);
    const kana = (c) => /[\u3040-\u309f]/.test(c);
    let cut = n, best = Infinity;
    if (n > 7) {
      for (let i = 2; i < n - 1; i++) {
        let cost = Math.abs(i - n / 2);
        if (blank(chars[i])) cost -= 20;
        else if (kana(chars[i - 1]) && !kana(chars[i])) cost -= 2.5;
        if (cost < best) { best = cost; cut = i; }
      }
    }
    const cols = [[], []];
    chars.forEach((c, i) => { if (!blank(c)) cols[i < cut ? 0 : 1].push(i); });
    const two = cols[1].length > 0;
    const rows = Math.max(cols[0].length, two ? cols[1].length + DROP : 0, 1);
    const height = rows * STEP * size;
    const spots = chars.map(() => null);
    cols.forEach((list, col) => list.forEach((i, row) => {
      spots[i] = {
        x: two ? (0.5 - col) * GAP * size : 0,
        y: height / 2 - (row + 0.5 + col * DROP) * STEP * size,
        col, last: row === list.length - 1,
      };
    }));
    const made = { spots, height };
    layouts.set(key, made);
    return made;
  }

  // ---- drips under the written columns, never past the foot of the pane
  const COLS = 2;
  const drips = Array.from({ length: COLS * 2 }, () => {
    const mesh = kit.shade(stage, DRIP, { w: 14, h: 90, uniforms: { len: 0, a: 0 } });
    mesh.visible = false;
    return { mesh, seen: -1 };
  });

  function drip(spot, s) {
    if (!spot.last) return;
    const times = s.line.chars[s.i];
    const since = s.m.t - (times ? times.end : s.line.end);
    if (since <= 0) return;
    const k = s.text.scale.x;
    const top = s.text.position.y + (spot.y - 18) * k;
    const room = top + 156;
    if (room < 6) return;
    const d = drips[(s.line.i % 2) * COLS + spot.col];
    d.seen = s.m.now;
    d.mesh.position.x = s.text.position.x + spot.x * k + (s.seed - 0.5) * 12;
    d.mesh.position.y = top - 45;
    d.mesh.set({ len: Math.min(room, 4 + (14 + s.seed * 24) * (1 - Math.exp(-since / 1.4))), a: 1 - s.leave });
  }

  // ---- words wiped into the fog
  kit.lyrics(stage, {
    font: "hand", weight: 700, size: 42, vertical: true, max: 352, spacing: 0.04, lineHeight: 1.45,
    color: "#2c5960", sungColor: "#08262c", outline: 1.5, outlineColor: "#eef7f4",
    lead: 0.5, tail: 0.6, hold: 1.8,
    place(text, line) {
      const big = isSun(line);
      text.scale.setScalar(Math.min(big ? 1.15 : 1, WORDS_H / layout(line, 42).height));
      text.position.x = WORDS_X + (big ? 0 : (kit.hash(line.i + 3) - 0.5) * 18);
      text.position.y = WORDS_Y;
    },
  }, (c, s) => {
    const spot = layout(s.line, 42).spots[s.i];
    if (isNight(s.line) || !spot) { c.alpha = 0; return; }
    const a = kit.ease.out(clamp(s.enter * 1.8 - (s.i / s.n) * 0.8));
    c.x = spot.x - c.home.x + (s.seed - 0.5) * 3;
    c.y = spot.y - c.home.y + (1 - a) * 7 - s.leave * s.leave * 10;
    c.rot = (s.seed - 0.5) * 0.07;
    c.scale = 0.94 + 0.06 * a + 0.05 * Math.sin(Math.PI * s.sung);
    c.alpha = a * (1 - s.leave);
    drip(spot, s);
  });

  // ---- words of light on the dark pane
  kit.lyrics(stage, {
    font: "hand", weight: 700, size: 45, vertical: true, max: 380, spacing: 0.04, lineHeight: 1.45,
    color: "#d5e3d6", sungColor: "#ffe04a", outline: 1.5, outlineColor: "#0a1e23",
    glow: 0.25, glowColor: "#f7b52c", lead: 0.5, tail: 0.6, hold: 1.8,
    place(text, line) {
      text.scale.setScalar(Math.min(1.05, WORDS_H / layout(line, 45).height));
      text.position.x = WORDS_X + (kit.hash(line.i + 3) - 0.5) * 14;
      text.position.y = WORDS_Y;
    },
  }, (c, s) => {
    const spot = layout(s.line, 45).spots[s.i];
    if (!isNight(s.line) || !spot) { c.alpha = 0; return; }
    const a = kit.ease.out(clamp(s.enter * 1.8 - (s.i / s.n) * 0.8));
    const fall = clamp(s.leave * 1.5 - s.seed * 0.5);
    c.x = spot.x - c.home.x;
    c.y = spot.y - c.home.y + (1 - a) * 12 - fall * fall * 40;
    c.rot = (s.seed - 0.5) * 0.05;
    c.scale = 1 + 0.09 * Math.sin(Math.PI * s.sung);
    c.sy = 1 + fall * 0.5;
    c.alpha = a * (1 - fall);
  });

  const mark = kit.shade(stage, MARK, { x: -231, y: -121, w: 76, h: 76, uniforms: { ink: "#10323a", hov: 0 } });

  // ==== in front of the window: bottle, tag, rolling lemon
  const bottle = kit.shade(stage, BOTTLE, {
    x: 260, y: 25, w: 400, h: 470,
    uniforms: { night: 0, sun: 0, cut: 0, lem: LEMON, sway: [0, 0] },
  });

  const label = kit.shade(stage, LABEL, {
    x: 265, y: -92, w: 260, h: 220,
    uniforms: { night: 0, sun: 0, at: TAG, tilt: TILT },
  });
  const onTag = (text, x, y, widest) => {
    if (text.w > widest) text.scale.setScalar(widest / text.w);
    text.position.x = TAG[0] + x * Math.cos(TILT) - y * Math.sin(TILT);
    text.position.y = TAG[1] + x * Math.sin(TILT) + y * Math.cos(TILT);
    text.rotation.z = TILT;
  };
  onTag(kit.text(stage, song.title, { font: "didot", italic: true, size: 33, color: "#10323a" }), 9, 10, 96);
  onTag(kit.text(stage, song.artist, { font: "mincho", weight: 600, size: 15, spacing: 0.18, color: "#10323a" }), 9, -17, 96);

  const roll = kit.shade(stage, ROLL, { x: X0, y: -188, w: 60, h: 50, uniforms: { px: X0, hov: 0 } });

  const clock = kit.text(stage, "0:00", { font: "didot", weight: 700, size: 17, x: -346, y: -225, color: "#10292f" });
  const total = kit.text(stage, kit.time(song.duration), { font: "didot", weight: 700, size: 17, x: 356, y: -225, color: "#10292f" });

  kit.controls({
    play: { x: -231, y: -121, r: 31 },
    seek: { from: [X0, -198], to: [X1, -198], reach: 20 },
  });

  const turn = ([x, y], [cx, cy], a) => [
    cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a),
    cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a),
  ];

  let shown = "", bloomWas = -1, hovPlay = 0, hovSeek = 0;

  return {
    frame(m) {
      const t = m.t;
      const night = Math.max(...NIGHTS.map((w) => span(t, w, 1.9, 3.2)));
      spill = Math.max(...NIGHTS.map(([a, b]) => ramp(t, a, a + 2.8) * (1 - ramp(t, b - 0.5, b + 3.5))));
      const sink = ramp(t, SUN[1], SUN[1] + 3.6);
      const sun = ramp(t, SUN[0] - 0.4, SUN[0] + 0.3) * (1 - sink);
      const grow = kit.ease.out(clamp((t - SUN[0] + 0.4) / 2.4));
      const after = ramp(t, SUN[1], SUN[1] + 5);
      const bridge = span(t, BRIDGE, 3, 6);

      // the twig gives a little on the lip of the bottle, the lemon swings from its end
      const bend = Math.sin(m.now * 0.62) * 0.007 + Math.sin(m.now * 0.27 + 1) * 0.005;
      const swing = Math.sin(m.now * 0.9 + 0.6) * 0.03
        + Math.sin((m.beats + 1 - m.beat) * Math.PI / 2) * 0.02 * m.play * (0.4 + m.energy);
      const lem = turn(turn(LEMON, HANG, swing), MOUTH, bend);

      // the great slice, and the segments that leave it
      const size = Math.max(1, (lerp(30, CORE_R, grow) + m.beat * 3) * (1 - sink));
      const spin = (t - SUN[0]) * 0.022;
      sunrise.visible = sun > 0.001;
      if (sunrise.visible) sunrise.set({ sun, size, spin });
      for (const w of wedges) {
        const out = kit.ease.out(clamp((t - SUN[0] - w.delay) / 1.9)) * (1 - ramp(t, SUN[1] - 0.6, SUN[1] + 2));
        w.mesh.visible = out > 0.01 && sun > 0;
        if (!w.mesh.visible) continue;
        w.mesh.position.x = lerp(CORE[0], w.x, out);
        w.mesh.position.y = lerp(CORE[1], w.y, out) + Math.sin(m.now * 0.8 + w.x) * 2.5;
        w.mesh.rotation.z = w.rot + (1 - out) * 3 + Math.sin(m.now * 0.5 + w.y) * 0.07;
        w.mesh.scale.setScalar(w.scale * (0.4 + 0.6 * out) * (1 + 0.04 * m.beat));
      }

      wet.visible = spill > 0.001;
      if (wet.visible) wet.set({ spill, lem });
      glow.visible = night > 0.001;
      glow.position.x = lem[0];
      glow.position.y = lem[1];
      glow.set({ night });

      pane.set({
        night, sun, bridge, after, size, spin, lem,
        rain: 1 - ramp(t, SUN[1] - 2, SUN[1] + 4),
        breath: bridge * (0.5 + 0.5 * Math.sin(m.now * 1.1)) * 0.5,
      });
      bottle.set({ night, sun, lem, sway: [bend, swing], cut: ramp(t, CUT_AT, CUT_AT + 1.3) });
      label.set({ night, sun });

      // the finger drawing: two breaks, then the ending, where it stays
      const draws = [[89, 92.2, 95.8], [202.2, 205.4, 208.2], [245.4, 249.6, 1e6]];
      const d = draws.find(([a, , c]) => t >= a && t < c + 1.1);
      sketch.visible = !!d;
      if (d) sketch.set({ draw: clamp((t - d[0]) / (d[1] - d[0])), a: 1 - ramp(t, d[2], d[2] + 1) });

      hovPlay = kit.follow(hovPlay, m.hover === "play" ? 1 : 0, 0.12, m.dt);
      hovSeek = kit.follow(hovSeek, m.hover === "seek" ? 1 : 0, 0.12, m.dt);
      const at = lerp(X0, X1, clamp(m.p));
      sill.set({ night, sun, px: at, lx: lem[0] });
      roll.position.x = at;
      roll.set({ px: at, hov: hovSeek });

      mark.set({ ink: kit.mix("#10323a", "#f4e3a0", night), hov: hovPlay });
      mark.scale.setScalar(1 + 0.08 * hovPlay);
      const small = kit.mix("#10292f", "#f3ebc4", night);
      clock.color = small;
      total.color = small;
      const now = kit.time(t);
      if (now !== shown) clock.set((shown = now));

      for (const d of drips) d.mesh.visible = d.seen >= 0 && Math.abs(m.now - d.seen) < 0.08;

      const bloom = Math.round(night * 20) / 20;
      if (bloom !== bloomWas) {
        bloomWas = bloom;
        kit.post({ bloom: [0.16 * bloom, 0.35, 0.8], grain: 0.1, shadow: 0.42 });
      }
    },
  };
}
