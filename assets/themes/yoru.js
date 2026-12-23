export const about = {
  name: "末班电车",
  note: "一节剖开的末班电车模型停在桌上，歌词是窗外掠过的霓虹招牌，副歌时整座城的灯光冲出车窗，落在它周围。",
  palette: ["#0b1d25", "#ffb648", "#e9ecdf", "#ff5a3c"],
};

// ---------- the journey, in song seconds ----------
const SPEED = [ // [time, px per second of the things nearest to the track]
  [0, 500], [15, 700], [17.5, 2200], [31, 1900], [60, 2200], [69, 2900], [75.3, 3000],
  [105, 2800], [118, 2000], [149, 2400], [160, 2300], [174, 2700], [186, 2600], [191.5, 1100],
  [203, 1100], [208.2, 3400], [237, 3200], [244, 2200], [255, 0], [600, 0],
];
const TUNNELS = [[68.5, 75.25], [186.3, 191.5], [202.9, 208.1]];
const CHORUS = [[75.3, 105.4], [191.6, 202.9], [208.1, 244]];
const STREETS = [[16.5, 68.6], [109, 186.4]]; // buildings close to the line
const STOPS = [0, 15.9, 31.4, 60.5, 75.3, 105.9, 118.4, 149.1, 160.8, 191.6, 208.2, 243.7];
const BEAT = 60 / 130;

// ---------- the car, in stage px ----------
const WIN = { x: -90, y: 8, hw: 270, hh: 74 };
const SIGN_Y = 2;
const MOVE = 0.32;   // seconds a sign takes to rush in or out
const TRAVEL = 600;  // and how far it goes
const ROW_MAX = 478; // widest row of words
const NEON = ["#ffb648", "#ff6a45", "#86ead0"];

// where the neon pieces come to rest: x, y, turn, size, pictogram
const LAND = [
  [50, 214, 0.10, 0.90, 0], [-430, 36, -0.22, 0.74, 1], [290, 206, -0.14, 0.86, 2],
  [430, 122, 0.20, 0.74, 3], [-310, 208, 0.16, 0.90, 4], [430, -118, -0.18, 0.74, 5],
  [-30, 218, -0.18, 0.80, 6], [-430, -128, 0.24, 0.74, 3], [210, 212, 0.18, 0.84, 1],
  [-110, 208, 0.08, 0.84, 5], [370, 200, 0.24, 0.80, 0],
  [130, 216, -0.10, 0.84, 7], [-396, 188, -0.20, 0.82, 7], [430, 40, 0.10, 0.74, 4],
  [-430, 116, 0.14, 0.72, 2], [430, -40, -0.24, 0.72, 7], [-430, -46, -0.10, 0.72, 0],
  [-424, -208, 0.18, 0.74, 6], [424, -200, 0.16, 0.74, 2], [-346, -216, -0.20, 0.62, 4],
  [350, -218, -0.12, 0.62, 3],
];
const FLIGHT = 1.05;
const RETURN = 0.9;
const PIECES = [11, 5, 21]; // how many leave the window in each chorus
const PANES = [40, 14, 84]; // and how many lit windows

export default function ({ THREE, TSL, kit }) {
  const dur = kit.song.duration || 259;
  const ramp = (t, a, b) => kit.ease.smooth(kit.clamp((t - a) / (b - a)));
  const within = (t, spans) => spans.findIndex(([a, b]) => t >= a && t < b);

  // distance travelled, an exact integral of SPEED, so seeking always lands on the right street
  const sums = [0];
  for (let i = 1; i < SPEED.length; i++) {
    const [a, va] = SPEED[i - 1], [b, vb] = SPEED[i];
    sums.push(sums[i - 1] + (b - a) * (va + vb) / 2);
  }
  const leg = (t) => {
    let i = 0;
    while (i < SPEED.length - 2 && t >= SPEED[i + 1][0]) i++;
    return i;
  };
  const speedAt = (t) => {
    const i = leg(t), [a, va] = SPEED[i], [b, vb] = SPEED[i + 1];
    return va + (vb - va) * kit.clamp((t - a) / (b - a));
  };
  const distAt = (t) => {
    const i = leg(t), [a, va] = SPEED[i], [b, vb] = SPEED[i + 1], x = t - a;
    return sums[i] + va * x + (vb - va) * x * x / (2 * (b - a));
  };

  const base = kit.layer();    // track, wheels
  const outside = kit.layer(); // the city, only behind the panes
  const signs = kit.layer();   // the words
  const cabin = kit.layer();   // the car itself
  const loose = kit.layer();   // what leaves the window

  // ---------- headlight beam, only in the choruses ----------
  const beam = kit.shade(base, `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let spread = 7.0 + uv.x * 30.0;
      let across = 1.0 - smoothstep(spread * 0.45, spread, abs(p.y + uv.x * 8.0));
      let along = pow(1.0 - uv.x, 1.4);
      return vec4f(1.0, 0.80, 0.42, across * along * 0.62 * u.on);
    }`, { w: 82, h: 90, x: 431, y: -62, uniforms: { on: 0 } });

  // ---------- a short piece of track, bogies, wheels ----------
  const chassis = kit.shade(base, `
    fn paint(local: vec2f, uv: vec2f) -> vec4f {
      let p = local + vec2f(0.0, -180.0);
      var r = vec4f(0.0);

      // ballast with a broken edge
      let wide = 414.0 + 18.0 * smoothstep(-198.0, -232.0, p.y);
      let rough = 7.0 * (noise(p * 0.16) - 0.5) + 3.0 * (noise(p * 0.55) - 0.5);
      let bed = sdBox(p - vec2f(0.0, -216.0), vec2f(wide, 16.0), 5.0) + rough;
      let v = voronoi(p / 7.5);
      var stone = mix(vec3f(0.30, 0.325, 0.31), vec3f(0.60, 0.61, 0.55), fract(v.z * 7.13));
      stone *= 0.55 + 0.45 * smoothstep(0.02, 0.22, v.y - v.x);
      stone *= 0.62 + 0.5 * smoothstep(-234.0, -200.0, p.y);
      stone *= 1.0 - 0.45 * smoothstep(-212.0, -200.0, p.y) * (1.0 - smoothstep(330.0, 405.0, abs(p.x)));
      stone += vec3f(1.0, 0.62, 0.26) * 0.20 * u.glow * (1.0 - smoothstep(180.0, 420.0, abs(p.x + 40.0)));
      r = over(r, vec4f(stone, inside(bed)));

      // sleepers seen from their ends
      let sx = (fract(p.x / 36.0) - 0.5) * 36.0;
      let sleeper = max(sdBox(vec2f(sx, p.y + 202.0), vec2f(10.0, 6.5), 1.5), abs(p.x) - 408.0);
      var wood = mix(vec3f(0.20, 0.155, 0.12), vec3f(0.44, 0.34, 0.25), smoothstep(-208.0, -196.0, p.y));
      wood *= 0.85 + 0.3 * noise(vec2f(p.x * 0.6, p.y * 1.4));
      r = over(r, vec4f(wood, inside(sleeper)));

      // the rail: foot, web, polished head
      let foot = sdBox(p - vec2f(2.0, -195.0), vec2f(420.0, 1.8), 0.6);
      let web = sdBox(p - vec2f(2.0, -192.0), vec2f(418.0, 3.0), 0.4);
      let head = sdBox(p - vec2f(2.0, -189.0), vec2f(420.0, 2.4), 1.0);
      r = over(r, vec4f(vec3f(0.33, 0.27, 0.23), inside(min(foot, web))));
      r = over(r, vec4f(mix(vec3f(0.42, 0.45, 0.45), vec3f(0.90, 0.92, 0.87), smoothstep(-190.0, -187.0, p.y)), inside(head)));

      // couplers at both ends
      let cq = vec2f(abs(p.x - 3.0), p.y + 139.0);
      let coup = min(sdBox(cq - vec2f(394.0, 0.0), vec2f(18.0, 4.0), 1.5), sdBox(cq - vec2f(411.0, 0.0), vec2f(6.0, 8.0), 2.0));
      r = over(r, vec4f(mix(vec3f(0.20, 0.23, 0.23), vec3f(0.56, 0.59, 0.55), smoothstep(-146.0, -132.0, p.y)), inside(coup)));

      // wheels, turning with the distance
      let bc = select(-259.0, 265.0, p.x > 3.0);
      let wc = bc + select(-38.0, 38.0, p.x > bc);
      let q = p - vec2f(wc, -161.5);
      let len = length(q);
      let ang = atan2(q.y, q.x) + u.spin;
      let a5 = (fract(ang / TAU * 5.0) - 0.5) * TAU / 5.0;
      let hole = length(len * vec2f(cos(a5), sin(a5)) - vec2f(12.5, 0.0)) - 3.6;
      var wheel = vec3f(0.27, 0.30, 0.30) + vec3f(0.14) * clamp((q.y - q.x) / 34.0, -0.8, 1.0);
      wheel = mix(wheel, vec3f(0.07, 0.09, 0.09), inside(hole));
      wheel = mix(wheel, vec3f(0.70, 0.73, 0.69) + vec3f(0.18) * clamp((q.y - q.x) / 34.0, -1.0, 1.0), inside(abs(len - 22.5) - 2.2));
      wheel = mix(wheel, vec3f(0.86, 0.32, 0.20), inside(len - 5.5));
      wheel = mix(wheel, vec3f(0.96, 0.72, 0.55), inside(length(q - vec2f(-1.5, 1.5)) - 1.6));
      r = over(r, vec4f(wheel, inside(len - 25.0)));

      // bogie frame with springs
      let bq = vec2f(abs(p.x - bc), p.y);
      var frame = sdBox(bq - vec2f(0.0, -152.0), vec2f(58.0, 5.5), 3.0);
      frame = min(frame, sdBox(bq - vec2f(0.0, -160.0), vec2f(15.0, 11.0), 3.0));
      let metal = mix(vec3f(0.17, 0.20, 0.20), vec3f(0.47, 0.51, 0.48), smoothstep(-170.0, -146.0, p.y));
      r = over(r, vec4f(metal, inside(frame)));
      let spring = sdBox(bq - vec2f(17.0, -141.0), vec2f(6.0, 7.0), 1.5);
      let coil = 0.62 + 0.38 * sin((p.y + bq.x * 0.25) * 2.0);
      r = over(r, vec4f(vec3f(0.92, 0.66, 0.26) * coil, inside(spring)));

      // underframe and its equipment boxes
      let sill = sdBox(p - vec2f(2.0, -131.0), vec2f(374.0, 6.0), 1.5);
      var box = sdBox(p - vec2f(-92.0, -149.0), vec2f(52.0, 17.0), 3.0);
      box = min(box, sdBox(p - vec2f(0.0, -145.0), vec2f(26.0, 13.0), 3.0));
      box = min(box, sdBox(p - vec2f(86.0, -148.0), vec2f(44.0, 14.0), 13.0));
      var kitCol = mix(vec3f(0.20, 0.235, 0.23), vec3f(0.50, 0.545, 0.51), smoothstep(-168.0, -134.0, p.y));
      let slit = inside(abs((fract(p.x / 8.0) - 0.5) * 8.0) - 1.1) * inside(sdBox(p - vec2f(-92.0, -150.0), vec2f(40.0, 9.0), 1.0));
      kitCol = mix(kitCol, vec3f(0.09, 0.11, 0.11), slit);
      kitCol *= 1.0 - 0.35 * smoothstep(-3.0, 0.0, box);
      r = over(r, vec4f(kitCol, inside(box)));
      r = over(r, vec4f(vec3f(0.15, 0.18, 0.18), inside(sill)));
      return r;
    }`, { w: 880, h: 130, y: -180, uniforms: { spin: 0, glow: 0 } });

  // ---------- the city ----------
  const city = kit.shade(outside, `
    fn aa(d: f32) -> f32 { return clamp(0.5 - d * 1.0, 0.0, 1.0); }

    // a box of width w smeared sideways over b px: motion blur without extra samples
    fn blurBox(x: f32, w: f32, b: f32) -> f32 {
      let e = max(b, 1.0);
      return clamp((0.5 * (w + e) - abs(x)) / min(w, e), 0.0, 1.0) * min(1.0, w / e);
    }

    fn lampCol(h: f32) -> vec3f {
      var c = vec3f(1.0, 0.75, 0.41);
      c = select(c, vec3f(0.96, 0.92, 0.78), h > 0.45);
      c = select(c, vec3f(0.72, 0.93, 0.86), h > 0.76);
      c = select(c, vec3f(1.0, 0.43, 0.27), h > 0.95);
      return c;
    }

    // distant towers whose upper floors dissolve into the night haze
    fn towers(under: vec3f, q: vec2f, sx: f32, cw: f32, seed: f32, lo: f32, hi: f32, win: vec2f, base: vec3f, lit: f32, blur: f32) -> vec3f {
      let x = q.x + sx;
      let id = floor(x / cw);
      let fx = x - (id + 0.5) * cw;
      let r = hash22(vec2f(id, seed));
      let hw = cw * (0.32 + 0.17 * r.x);
      let top = mix(lo, hi, r.y);
      let fade = 1.0 - smoothstep(top - 40.0, top, q.y);
      let body = aa(abs(fx) - hw) * fade;
      let g = vec2f(fx + hw, q.y + 200.0) / win;
      let f = fract(g) - vec2f(0.5);
      let h = hash22(floor(g) + vec2f(id * 13.0, seed * 7.0));
      let amount = lit * (0.72 + 0.5 * r.x);
      let on = smoothstep(h.x - 0.03, h.x + 0.03, amount);
      let pane = blurBox(f.x * win.x, win.x * 0.62, blur) * aa((abs(f.y) - 0.28) * win.y) * aa(abs(fx) - hw + 2.0);
      var c = mix(under, base * (0.85 + 0.35 * r.x), body * 0.95);
      c = mix(c, lampCol(h.y), pane * on * fade * (0.4 + 0.6 * fract(h.y * 7.3)));
      return c;
    }

    fn paint(local: vec2f, uv: vec2f) -> vec4f {
      let p = vec2f(local.x * 1.9 - 42.0, (local.y - 10.0) * 1.9 - 37.0 + u.sway);
      let day = u.dawn;
      let lit = u.lit * (1.0 - day * 0.86);

      // the river: everything beyond the bank is seen a second time, upside down and shaken
      let wet = aa(p.y - u.wl);
      let depth = max(0.0, u.wl - p.y);
      let n1 = noise(vec2f((p.x + u.d * 0.30) * 0.012, p.y * 0.22 + u.now * 0.9));
      let n2 = noise(vec2f((p.x + u.d * 0.55) * 0.022, p.y * 0.5 - u.now * 0.7));
      let rip = (n1 - 0.5) + (n2 - 0.5) * 0.6;
      let mirrored = vec2f(p.x + rip * (9.0 + depth * 0.20), u.wl + abs(depth * 0.95 + rip * 11.0));
      let q = select(p, mirrored, wet > 0.5);

      // sky
      let h = clamp((q.y + 100.0) / 230.0, 0.0, 1.0);
      let shut = mix(vec3f(0.085, 0.155, 0.170), vec3f(0.028, 0.070, 0.090), h);
      let clear = mix(vec3f(0.15, 0.42, 0.45), vec3f(0.035, 0.170, 0.270), sqrt(h));
      var c = mix(shut, clear, u.open);
      var morning = mix(vec3f(0.98, 0.85, 0.60), vec3f(0.63, 0.78, 0.76), smoothstep(0.0, 0.5, h));
      morning = mix(morning, vec3f(0.27, 0.49, 0.60), smoothstep(0.4, 1.0, h));
      c = mix(c, morning, day);
      c += vec3f(1.0, 0.62, 0.28) * exp(-h * 5.0) * (0.08 + 0.22 * lit) * (1.0 - day);

      let field = fbm(vec2f((q.x + u.d * 0.004) * 0.0035 + u.now * 0.003, q.y * 0.010), 4);
      let gap = u.open * max(0.12, 0.62 - 0.0008 * abs(q.x + 42.0));
      let cloud = smoothstep(0.42, 0.74, field + 0.20 - gap);
      let sc = floor(q / 24.0);
      let sh = hash22(sc);
      let sp = (fract(q / 24.0) - 0.2 - 0.6 * sh) * 24.0;
      let bright = step(0.52, hash21(sc + vec2f(7.0, 3.0)));
      let tw = 0.7 + 0.3 * sin(u.now * (1.0 + 2.0 * sh.x) + sh.y * TAU);
      let star = (1.0 - smoothstep(0.4, 1.6 + sh.x * (0.9 + 0.8 * u.big), length(sp))) * bright * tw * smoothstep(0.15, 0.6, h);
      c += vec3f(0.92, 0.97, 0.90) * star * u.open * (1.0 - cloud) * (1.0 - day);
      // last chorus: a pale river of stars, and the whole horizon glows
      let milky = exp(-pow((q.y - 74.0 - q.x * 0.10) / 34.0, 2.0)) * smoothstep(0.25, 0.75, field);
      c += (vec3f(0.30, 0.50, 0.48) * milky + vec3f(0.10, 0.30, 0.30) * exp(-h * 2.6)) * u.big * (1.0 - day);
      var cloudCol = mix(vec3f(0.27, 0.23, 0.17) * (0.5 + 0.6 * lit), vec3f(0.060, 0.100, 0.112), smoothstep(0.0, 0.7, h));
      cloudCol = mix(cloudCol, vec3f(0.93, 0.89, 0.76), day);
      c = mix(c, cloudCol, cloud * mix(0.85, 0.5, day));

      // far bank
      c = towers(c, q, u.d * 0.030, 46.0, 3.0, -45.0, 56.0, vec2f(6.0, 8.0),
        mix(vec3f(0.085, 0.155, 0.175), vec3f(0.60, 0.70, 0.70), day), lit * 0.85, u.v * 0.030);

      // the lit suspension bridge
      let bx = (fract((q.x + u.d * 0.065) / 1900.0) - 0.5) * 1900.0;
      let ab = abs(bx);
      let cable = select(52.0 - 118.0 * (ab - 230.0) / 290.0, -48.0 + 100.0 * (ab / 230.0) * (ab / 230.0), ab < 230.0);
      let span = aa(ab - 520.0);
      let steel = mix(vec3f(0.13, 0.20, 0.21) + vec3f(0.50, 0.56, 0.48) * lit, vec3f(0.50, 0.60, 0.60), day);
      let mast = aa(abs(ab - 230.0) - 4.5) * aa(q.y - 58.0);
      let deckB = span * aa(abs(q.y + 66.0) - 3.5);
      let hang = span * aa((abs(fract(bx / 23.0) - 0.5) * 23.0) - 0.2) * step(q.y, cable) * step(-66.0, q.y) * 0.35;
      c = mix(c, steel, clamp(max(mast, max(deckB, hang)), 0.0, 1.0));
      let bead = vec2f((fract(bx / 13.0) - 0.5) * 13.0, q.y - cable);
      c = mix(c, vec3f(1.0, 0.95, 0.80), span * (1.0 - smoothstep(1.0, 3.0, length(bead))) * clamp(lit * 1.3, 0.0, 1.0));

      c = towers(c, q, u.d * 0.100, 110.0, 11.0, -62.0, 54.0, vec2f(11.0, 12.0),
        mix(vec3f(0.050, 0.092, 0.108), vec3f(0.42, 0.54, 0.57), day), lit * 0.80, u.v * 0.100);

      // the sun is just behind the towers and spills around them
      let sun = length((q - vec2f(90.0, -50.0)) * vec2f(0.55, 1.0));
      c += vec3f(0.42, 0.30, 0.12) * day * exp(-sun / 75.0);

      // lamps along the bank, each on a long broken column of light in the water
      let shore = vec2f((fract((q.x + u.d * 0.12) / 52.0) - 0.5) * 52.0, q.y - u.wl - 5.0);
      c += vec3f(1.0, 0.70, 0.32) * exp(-dot(shore, shore) / 18.0) * (0.35 + 0.65 * lit) * (1.0 - day);
      let column = exp(-shore.x * shore.x / 16.0) * exp(-depth / 42.0) * smoothstep(0.25, 0.65, n2);
      c += vec3f(1.0, 0.66, 0.30) * column * wet * (0.18 + 0.55 * lit) * (1.0 - day);

      // buildings right across the street: they run out of the top of the window
      let bw = u.v * 0.30;
      let sx = u.d * 0.30;
      let id = floor((q.x + sx) / 340.0);
      let mid = (id + 0.5) * 340.0 - sx;
      let fx = q.x - mid;
      let r = hash22(vec2f(id, 41.0));
      let there = step(u.wall.x, mid) * step(mid, u.wall.y) * step(0.14, r.x);
      let hw = 340.0 * (0.34 + 0.13 * r.y);
      let body = there * blurBox(fx, hw * 2.0, bw);
      var face = mix(vec3f(0.075, 0.110, 0.115), vec3f(0.150, 0.140, 0.115), fract(r.x * 9.0));
      face *= 1.15 - 0.45 * smoothstep(-100.0, 160.0, q.y);
      let g = vec2f((fx + hw) / 38.0, (q.y + 210.0) / 44.0);
      let f = fract(g) - vec2f(0.5);
      let wh = hash22(floor(g) + vec2f(id * 17.0, 5.0));
      face *= 1.0 + 0.55 * aa((abs(f.y + 0.44) - 0.04) * 44.0);
      let pane = blurBox(f.x * 38.0, 23.0, bw) * aa(abs(f.y - 0.04) * 44.0 - 13.0) * aa(abs(fx) - hw + 5.0);
      let on = step(wh.x, 0.40 + 0.35 * u.lit);
      let blind = mix(1.0, 0.55, step(0.5 - wh.y, f.y) * step(0.4, wh.y));
      let glassCol = mix(vec3f(0.035, 0.060, 0.070), lampCol(wh.y) * (0.62 + 0.30 * fract(wh.x * 31.0)) * blind, on);
      face = mix(face, glassCol, pane);
      // blank neon blades on the corners
      let bladeY = q.y - mix(-30.0, 70.0, fract(r.y * 5.0));
      let bladeX = fx - hw + 24.0;
      let blade = blurBox(bladeX, 24.0, bw) * aa(abs(bladeY) - 58.0) * step(0.42, fract(r.x * 23.0));
      let strokes = aa(abs(fract(bladeY / 21.0) - 0.5) * 21.0 - 6.0) * blurBox(bladeX, 13.0, bw);
      let ink = select(vec3f(1.0, 0.36, 0.22), vec3f(0.35, 0.90, 0.76), fract(r.y * 13.0) > 0.55);
      face = mix(face, mix(ink * 0.28, ink, strokes), blade);
      c = mix(c, face, body);

      // colour of the water itself
      var water = c * mix(0.62, 0.86, day) + mix(vec3f(0.004, 0.022, 0.028), vec3f(0.03, 0.04, 0.03), day);
      water += vec3f(1.0, 0.78, 0.45) * pow(n2, 5.0) * (0.10 + 0.55 * lit) * smoothstep(0.0, 60.0, depth);
      c = mix(c, water, wet);

      // the elevated road
      let bv = u.v * 0.55;
      let sv = u.d * 0.55;
      let road = step(u.via.x, p.x) * step(p.x, u.via.y);
      let px = (fract((p.x + sv) / 460.0) - 0.5) * 460.0;
      c = mix(c, vec3f(0.070, 0.092, 0.095), road * blurBox(px, 40.0, bv) * aa(p.y + 126.0));
      let lx = (fract((p.x + sv) / 330.0) - 0.5) * 330.0;
      c = mix(c, vec3f(0.20, 0.22, 0.20), road * blurBox(lx, 4.0, bv) * aa(abs(p.y + 70.0) - 27.0));
      let deck = road * aa(abs(p.y + 115.0) - 14.0);
      var deckCol = mix(vec3f(0.095, 0.118, 0.118), vec3f(0.225, 0.225, 0.190), smoothstep(-129.0, -101.0, p.y));
      deckCol += vec3f(1.0, 0.65, 0.28) * 0.20 * exp(-lx * lx / 7000.0) * smoothstep(-129.0, -101.0, p.y);
      c = mix(c, deckCol, deck);
      let lampD = vec2f(max(0.0, abs(lx) - 9.0 - bv * 0.5), p.y + 43.0);
      let lampA = road * min(1.0, 26.0 / (18.0 + bv));
      c += vec3f(1.0, 0.66, 0.28) * lampA * (exp(-dot(lampD, lampD) / 9.0) * 1.1 + 0.28 * exp(-length(lampD) / 15.0));
      let carX = p.x + sv - u.now * 95.0;
      let carId = floor(carX / 215.0);
      let ch = hash22(vec2f(carId, 77.0));
      let carF = carX - (carId + 0.5) * 215.0 - (ch.x - 0.5) * 90.0;
      let car = road * step(0.3, ch.y) * blurBox(carF, 18.0, bv + 5.0) * exp(-(p.y + 98.0) * (p.y + 98.0) / 7.0);
      c += select(vec3f(1.0, 0.25, 0.14), vec3f(1.0, 0.95, 0.80), ch.y > 0.66) * car * 1.5;

      // beside the track: poles, signals, parapet
      let bn = u.v;
      let nx = p.x + u.d;
      let dark = mix(vec3f(0.025, 0.040, 0.044), vec3f(0.24, 0.31, 0.32), day);
      let pole = blurBox((fract(nx / 1500.0) - 0.5) * 1500.0, 17.0, bn);
      c = mix(c, dark, pole * 0.95);
      let sigId = floor(nx / 2300.0);
      let sigX = nx - (sigId + 0.5) * 2300.0 - 420.0;
      let go = step(0.45, hash1(sigId + 3.0));
      let sigY = p.y - 74.0;
      let sig = blurBox(sigX, 13.0, bn) * exp(-sigY * sigY / 26.0) + 0.3 * blurBox(sigX, 34.0, bn) * exp(-abs(sigY) / 11.0);
      c += mix(vec3f(1.0, 0.23, 0.14), vec3f(0.25, 1.0, 0.68), go) * sig * 1.7;

      // guard lights on the parapet, drawn out into streaks by the speed
      let gx = (fract(nx / 620.0) - 0.5) * 620.0;
      let gy = p.y + 154.0;
      let guard = blurBox(gx, 34.0, bn * 1.7) * (exp(-gy * gy / 6.0) + 0.22 * exp(-abs(gy) / 9.0));
      c += vec3f(1.0, 0.74, 0.40) * guard * (0.45 + 0.75 * lit) * (1.0 - day);

      let grit = noise(vec2f(nx * 0.010, p.y * 0.7));
      var wallCol = mix(vec3f(0.050, 0.070, 0.072), vec3f(0.36, 0.41, 0.39), day) * (0.75 + 0.5 * grit);
      let post = blurBox((fract(nx / 130.0) - 0.5) * 130.0, 12.0, bn);
      wallCol *= 1.0 + 0.6 * post;
      c = mix(c, wallCol, aa(p.y + 172.0));
      let rail = mix(vec3f(0.30, 0.32, 0.27) + vec3f(0.24, 0.17, 0.08) * lit, vec3f(0.78, 0.76, 0.64), day);
      c = mix(c, rail, aa(abs(p.y + 163.0) - 2.4));
      c = mix(c, rail * 0.6, post * aa(abs(p.y + 168.0) - 5.0));

      // the tunnel, over everything
      let inT = step(u.tun.x, p.x) * step(p.x, u.tun.y);
      let tx = p.x + u.d * 1.2;
      let soot = noise(vec2f(tx * 0.005, p.y * 0.07));
      var tc = vec3f(0.050, 0.066, 0.066) * (0.65 + 0.8 * soot);
      let tl = (fract(tx / 1300.0) - 0.5) * 1300.0;
      let bt = u.v * 1.2;
      let lampY = p.y - 84.0;
      tc += vec3f(0.95, 0.90, 0.68) * 0.085 * exp(-tl * tl / 60000.0) * exp(-abs(lampY) / 95.0);
      tc = mix(tc, vec3f(0.125, 0.140, 0.130), clamp(aa(abs(p.y + 122.0) - 3.0) + aa(abs(p.y + 136.0) - 2.0), 0.0, 1.0));
      tc = mix(tc, vec3f(0.030, 0.040, 0.040), 0.7 * blurBox((fract(tx / 420.0) - 0.5) * 420.0, 14.0, bt));
      tc += vec3f(1.0, 0.95, 0.76) * blurBox(tl, 130.0, bt) * (aa(abs(lampY) - 3.5) * 0.9 + 0.25 * exp(-abs(lampY) / 9.0));
      let rim = max(exp(-abs(p.x - u.tun.x) / 24.0), exp(-abs(p.x - u.tun.y) / 24.0));
      tc += vec3f(0.40, 0.38, 0.30) * rim;
      c = mix(c, tc, inT);

      return vec4f(clamp(c, vec3f(0.0), vec3f(1.0)), 1.0);
    }`, {
    w: 652, h: 190, x: -36, y: -2,
    uniforms: {
      d: 0, v: 0, sway: 0, wl: -92, lit: 0.2, open: 0, dawn: 0, big: 0,
      wall: [9000, 9001], via: [9000, 9001], tun: [9000, 9001],
    },
  });

  // ---------- signs that carry the words, clipped to the big window ----------
  const signCode = `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let d = sdBox(p, vec2f(u.bw, u.bh), 6.0);
      let body = inside(d);
      let clip = inside(abs(p.x + u.px + 90.0) - 275.0);
      let neon = 1.0 - step(0.5, u.style);
      let plate = step(0.5, u.style) * (1.0 - step(1.5, u.style));
      let tunnel = step(1.5, u.style);

      // two legs down to the trackside
      let lx = abs(p.x) - u.bw * 0.66;
      let legs = inside(max(abs(lx) - 3.5, p.y + u.bh - 2.0));
      let legCol = vec3f(0.12, 0.15, 0.15) + vec3f(0.14) * smoothstep(-3.0, 3.0, lx) + u.tint * 0.20 * u.on * exp((p.y + u.bh) / 45.0);

      // neon: black corrugated tin with a bent tube around it
      var a = vec3f(0.032, 0.056, 0.064) * (1.0 + 0.22 * sin(p.x * 1.1));
      let tube = abs(d + 7.0);
      a += u.tint * (0.08 + 0.42 * u.on) * exp(-tube / 4.0);
      // the sung part of the tubing lights the tin behind it
      let lead = mix(-u.bw + 18.0, u.bw - 18.0, u.sung);
      let warm = (1.0 - smoothstep(lead - 24.0, lead + 24.0, p.x)) * step(0.001, u.sung);
      a += u.tint * u.on * (0.03 + 0.12 * warm * exp(-pow(p.y / (u.bh * 0.6), 2.0)));
      a = mix(a, mix(u.tint * 0.42, mix(u.tint, vec3f(1.0), 0.45), u.on), 1.0 - smoothstep(0.8, 1.9, tube));

      // station plate: enamel with a lamp behind it; the coloured band fills as the line is sung
      var b = mix(vec3f(0.56, 0.62, 0.59), vec3f(0.955, 0.965, 0.905), u.on);
      b *= 1.0 - 0.10 * smoothstep(0.3, 1.0, abs(p.x) / u.bw);
      let band = inside(abs(p.y + u.bh - 9.5) - 3.5);
      let reached = step(p.x, mix(-u.bw, u.bw, u.sung));
      b = mix(b, mix(vec3f(0.36, 0.43, 0.41), u.tint * 0.93, reached), band);

      // tunnel board: green light box
      var g = mix(vec3f(0.030, 0.220, 0.165), vec3f(0.035, 0.345, 0.250), u.on);
      g = mix(g, vec3f(0.82, 0.93, 0.86) * (0.55 + 0.45 * u.on), 1.0 - smoothstep(0.6, 1.5, abs(d + 6.0)));

      var c = a * neon + b * plate + g * tunnel;
      c = mix(c, vec3f(0.24, 0.28, 0.28), 1.0 - smoothstep(1.2, 2.2, abs(d + 0.8)));
      let light = u.tint * neon + vec3f(0.93, 0.96, 0.86) * plate + vec3f(0.20, 0.75, 0.56) * tunnel;
      let halo = exp(-max(d, 0.0) / 12.0) * 0.34 * u.on;
      var res = vec4f(light, halo);
      res = over(res, vec4f(legCol, legs));
      res = over(res, vec4f(c, body));
      return vec4f(res.rgb, res.a * clip);
    }`;

  const slots = [0, 1].map(() => ({
    board: kit.shade(signs, signCode, {
      w: 620, h: 168,
      uniforms: { bw: 200, bh: 36, px: 0, style: 0, on: 0, sung: 0, tint: NEON[0] },
    }),
    k: -1, clock: [], rows: 1,
  }));
  for (const s of slots) {
    s.neon = [0, 1].map(() => kit.text(signs, " ", { font: "round", weight: 700, size: 40, color: "#ffffff", glow: 0, spacing: 0.02 }));
    s.plate = [0, 1].map(() => kit.text(signs, " ", { font: "gothic", weight: 700, size: 40, color: "#0f1c22", spacing: 0.02 }));
  }
  const hideSign = (s) => {
    s.board.visible = false;
    for (const x of [...s.neon, ...s.plate]) x.visible = false;
  };
  slots.forEach(hideSign);

  // long lines go on two rows, broken at a space or where a new word is likely to begin
  const kana = /[\u3041-\u309f]/;
  const closing = /[」』、。，．！？!?）)ー]/;
  function rowsOf(text) {
    const a = Array.from(text), n = a.length;
    if (n <= 14) return [text];
    let best = Math.round(n / 2), score = 1e9;
    for (let i = 4; i <= n - 4; i++) {
      let s = Math.abs(i - n / 2);
      if (/\s/.test(a[i])) s -= 8;
      else if (closing.test(a[i])) s += 20;
      else s += kana.test(a[i - 1]) && !kana.test(a[i]) ? -3 : 4;
      if (s < score) { score = s; best = i; }
    }
    return [a.slice(0, best).join("").trim(), a.slice(best).join("").trim()];
  }

  // when each sign rushes in and out; neighbours share one movement, so they never touch
  const lines = (kit.song.lines || []).filter((l) => l.text && l.text.trim());
  const plan = lines.map((line, i) => {
    const prev = lines[i - 1];
    let enter = line.start - 0.55;
    if (prev && prev.end > enter) enter = Math.max(enter, Math.min(prev.end - 0.04, line.start - 0.24));
    const chorus = within(line.start + 0.5, CHORUS) >= 0;
    const style = within(line.start + 0.5, TUNNELS) >= 0 ? 2 : chorus ? 0 : i % 2;
    const tint = style === 1 ? (i % 4 === 1 ? "#ff5a3c" : "#e79a24") : NEON[i % 3];
    return { line, rows: rowsOf(line.text.trim()), enter, leave: line.end + 1.4, chorus, style, tint };
  });
  plan.forEach((a, i) => {
    const b = plan[i + 1];
    if (b && b.enter < a.leave) a.leave = b.enter;
  });

  // a singing time for every drawn character
  function clockOf(chars, line) {
    const src = line.chars || [];
    const step = (line.end - line.start) / Math.max(1, chars.length);
    let j = 0;
    return chars.map((c, i) => {
      let q = j;
      while (q < src.length && src[q].c !== c.c) q++;
      if (q < src.length) { j = q + 1; return [src[q].start, src[q].end]; }
      return [line.start + step * i, line.start + step * (i + 1)];
    });
  }

  function showSign(s, k, t, sway) {
    const it = plan[k];
    const texts = it.style === 0 ? s.neon : s.plate;
    const rest = it.style === 0 ? s.plate : s.neon;
    const two = it.rows.length > 1;
    if (s.k !== k) {
      s.k = k;
      it.rows.forEach((r, i) => texts[i].set(r));
      s.clock = [];
      s.board.set({ style: it.style, tint: it.tint });
    }
    const used = two ? texts : [texts[0]];
    let total = 0, widest = 1;
    for (const x of used) { total += x.chars.length; widest = Math.max(widest, x.w); }
    if (s.clock.length !== total) s.clock = clockOf(used.flatMap((x) => Array.from(x.chars)), it.line);

    const size = Math.min(two ? 0.92 : it.chorus ? 1.18 : 1, ROW_MAX / widest);
    const rowGap = 46 * size;
    const hw = Math.max(80, widest * size / 2 + 22);
    const hh = 20 * size + (two ? rowGap / 2 : 0) + (it.style === 1 ? 17 : 14);
    const slack = kit.clamp(262 - hw, 0, 30);
    const go = (from) => kit.ease.out(kit.clamp((t - from) / MOVE)); // shared by both signs, so the gap holds
    const drift = kit.lerp(slack, -slack, kit.clamp((t - it.enter) / (it.leave - it.enter)));
    const x = WIN.x + drift + TRAVEL * (1 - go(it.enter)) - TRAVEL * go(it.leave);
    const y = SIGN_Y + sway;
    const seen = Math.abs(x - WIN.x) < WIN.hw + hw + 10;

    // the lamp catches with two short stutters, then holds
    const a = t - it.line.start + 0.05;
    const on = a < 0 ? 0 : a < 0.07 ? 0.7 : a < 0.12 ? 0.3 : kit.clamp(0.3 + (a - 0.12) * 6);
    s.board.position.set(x, y, 0);
    s.board.set({
      bw: hw, bh: hh, px: x, on,
      sung: kit.clamp((t - it.line.start) / Math.max(0.1, it.line.end - it.line.start)),
    });
    s.board.visible = seen;
    for (const r of rest) r.visible = false;
    texts[1].visible = false;

    const off = it.style === 0 ? "#93a8aa" : it.style === 1 ? "#33454a" : "#a9c9ba";
    const lit = it.style === 0 ? kit.mix(it.tint, "#ffffff", 0.5) : it.style === 1 ? "#08141a" : "#ffffff";
    let n = 0;
    used.forEach((text, row) => {
      text.visible = seen;
      text.position.set(x, y + (it.style === 1 ? 4 : 0) + (two ? (0.5 - row) * rowGap : 0), 0);
      text.scale.setScalar(size);
      for (const c of text.chars) {
        const [from, to] = s.clock[n++];
        const sung = kit.clamp((t - from) / Math.max(0.08, Math.min(0.3, to - from)));
        c.color = kit.mix(off, lit, sung);
        c.scale = 1 + 0.08 * Math.sin(Math.PI * sung);
        // a character ends where the window ends; the car hides the last few pixels
        c.alpha = kit.clamp((282 - Math.abs(x + c.home.x * size - WIN.x)) / 14);
      }
    });
  }

  // ---------- the car: shell, cut edge, inside, glass, pantograph ----------
  const car = kit.shade(cabin, `
    fn carD(p: vec2f) -> f32 {
      let b = sdBox(p - vec2f(3.0, 10.0), vec2f(389.0, 138.0), 24.0);
      let n = dot(p - vec2f(392.0, -20.0), vec2f(0.978, 0.2095));
      return -smin(-b, -n, 14.0);
    }
    fn cavD(p: vec2f) -> f32 { return sdBox(p - vec2f(-18.0, 21.0), vec2f(356.0, 115.0), 12.0); }

    fn paint(local: vec2f, uv: vec2f) -> vec4f {
      let p = local + vec2f(0.0, 54.0);
      let d = carD(p);
      let cav = cavD(p);
      let fine = noise(p * 1.3);
      var r = vec4f(0.0);

      // pantograph, folded when the train rests
      let up = u.lift;
      let ax = abs(p.x + 205.0);
      let knee = vec2f(56.0 - 12.0 * up, 164.0 + 24.0 * up);
      let ty = 162.0 + 58.0 * up;
      var arm = min(sdSegment(vec2f(ax, p.y), vec2f(28.0, 158.0), knee), sdSegment(vec2f(ax, p.y), knee, vec2f(9.0, ty))) - 2.0;
      arm = min(arm, sdSegment(vec2f(ax, p.y), vec2f(0.0, 158.0), vec2f(36.0, 158.0)) - 2.6);
      arm = min(arm, length(vec2f(ax, p.y) - knee) - 3.6);
      let shoe = min(sdSegment(vec2f(ax, p.y), vec2f(0.0, ty + 3.0), vec2f(34.0, ty + 3.0)), sdSegment(vec2f(ax, p.y), vec2f(34.0, ty + 3.0), vec2f(47.0, ty - 6.0))) - 2.6;
      let feet = sdBox(vec2f(ax - 26.0, p.y - 152.0), vec2f(5.0, 7.0), 1.5);
      r = over(r, vec4f(vec3f(0.80, 0.83, 0.76) * (0.72 + 0.28 * sin(p.y * 2.2)), inside(feet)));
      let armCol = mix(vec3f(0.93, 0.38, 0.25), vec3f(0.52, 0.15, 0.09), smoothstep(-1.8, 0.0, arm));
      r = over(r, vec4f(armCol, inside(arm)));
      let shoeCol = mix(vec3f(0.80, 0.83, 0.77), vec3f(0.30, 0.34, 0.34), smoothstep(-1.8, 0.0, shoe));
      r = over(r, vec4f(shoeCol, inside(shoe)));

      // things on the roof
      let ac = sdBox(p - vec2f(62.0, 153.0), vec2f(88.0, 14.0), 5.0);
      let vents = min(sdBox(p - vec2f(-322.0, 150.0), vec2f(26.0, 9.0), 4.0), sdBox(p - vec2f(258.0, 150.0), vec2f(34.0, 9.0), 4.0));
      let gear = min(ac, vents);
      var gc = mix(vec3f(0.36, 0.41, 0.39), vec3f(0.80, 0.83, 0.76), smoothstep(146.0, 168.0, p.y));
      let louvre = inside(abs((fract(p.x / 7.0) - 0.5) * 7.0) - 1.0) * inside(sdBox(p - vec2f(62.0, 156.0), vec2f(74.0, 5.0), 1.0));
      gc = mix(gc, vec3f(0.17, 0.20, 0.20), louvre);
      gc *= 1.0 - 0.3 * smoothstep(-1.6, 0.0, gear);
      r = over(r, vec4f(gc, inside(gear)));

      // painted skin: cream above, deep green below, an amber line between them
      var skin = mix(vec3f(0.66, 0.685, 0.61), vec3f(0.905, 0.915, 0.845), smoothstep(-110.0, 110.0, p.y));
      let rise = max(0.0, p.x - 346.0) * 0.95;
      let belt = p.y + 92.0 - rise;
      skin = mix(skin, vec3f(0.95, 0.66, 0.24), inside(belt - 5.0));
      let green = mix(vec3f(0.030, 0.145, 0.140), vec3f(0.070, 0.270, 0.245), smoothstep(-128.0, -94.0, p.y));
      skin = mix(skin, green, inside(belt));
      // the roof rolls away from us
      let roll = smoothstep(134.0, 149.0, p.y);
      skin = mix(skin, mix(vec3f(0.72, 0.755, 0.70), vec3f(0.42, 0.47, 0.45), roll), smoothstep(132.0, 134.0, p.y));
      skin += vec3f(0.17) * exp(-pow((p.y - 139.0) / 2.4, 2.0));
      // light from the upper left, shade on the far edges
      let lean = clamp(dot(p - vec2f(3.0, 10.0), vec2f(-0.0026, 0.0030)), -1.0, 1.0);
      skin += vec3f(0.20) * smoothstep(-4.0, -0.5, d) * max(lean, 0.0);
      skin *= 1.0 - 0.45 * smoothstep(-9.0, 0.0, d) * max(-lean, 0.0);
      skin *= 0.975 + 0.05 * fine;
      // rivets along the sill
      let rv = vec2f((fract(p.x / 24.0) - 0.5) * 24.0, p.y + 124.0);
      skin += vec3f(0.13) * inside(length(rv) - 1.2);
      // cab: side window, windscreen seen from its edge
      let quarter = max(d + 9.0, max(351.0 - p.x, abs(p.y - 60.0) - 34.0));
      let screen = max(-(d + 4.5), abs(p.y - 60.0) - 42.0);
      let cabGlass = mix(vec3f(0.055, 0.115, 0.130), vec3f(0.30, 0.43, 0.43), smoothstep(-6.0, 6.0, p.x * 0.6 + p.y - 296.0) * 0.6);
      skin = mix(skin, vec3f(0.24, 0.28, 0.27), inside(quarter - 2.5));
      skin = mix(skin, cabGlass, max(inside(quarter), inside(screen) * step(340.0, p.x)));

      // inside: laminate wall lit from the ceiling, in the shadow of the shell
      var c = mix(vec3f(0.27, 0.32, 0.30), vec3f(0.53, 0.57, 0.51), smoothstep(-100.0, 130.0, p.y));
      c *= 0.97 + 0.06 * fine;

      // seat backs in moquette
      let cell = vec2f((fract((p.x + 366.0) / 55.0) - 0.5) * 55.0, p.y + 96.0);
      let seat = max(sdBox(cell, vec2f(25.5, 23.0), 7.0), abs(p.x + 91.0) - 275.0);
      let weave = 0.84 + 0.16 * sin(p.x * 1.9) * sin(p.y * 1.9) + 0.22 * (fine - 0.5);
      var cloth = mix(vec3f(0.055, 0.235, 0.215), vec3f(0.150, 0.410, 0.350), smoothstep(-94.0, -73.0, p.y)) * weave;

      // the big window
      let w = p - vec2f(-90.0, 8.0);
      let wd = sdBox(w, vec2f(270.0, 74.0), 18.0);
      let frameCol = vec3f(0.60, 0.64, 0.60) * (0.66 + 0.5 * smoothstep(-90.0, 90.0, w.y - w.x * 0.1)) + vec3f(0.14) * (1.0 - smoothstep(0.4, 1.6, abs(wd - 6.5)));
      c *= 1.0 - 0.35 * exp(-max(wd - 8.0, 0.0) / 4.0);
      c = mix(c, frameCol, inside(wd - 8.0));
      c = mix(c, vec3f(0.022, 0.030, 0.032), inside(wd - 3.0));
      c = mix(c, cloth, inside(seat));

      // the door: two leaves that slide apart
      let dp = p - vec2f(240.0, -2.0);
      let lx = abs(dp.x) - 21.0 * u.open;
      let way = sdBox(dp, vec2f(46.0, 90.0), 3.0);
      let doorway = inside(way);
      c = mix(c, vec3f(0.030, 0.040, 0.042), inside(way - 3.0));
      var leaf = mix(vec3f(0.50, 0.545, 0.515), vec3f(0.74, 0.77, 0.715), smoothstep(-94.0, 90.0, p.y)) * (0.97 + 0.03 * sin(p.x * 3.0));
      let pane = sdBox(vec2f(lx - 23.0, dp.y - 22.0), vec2f(13.5, 48.0), 6.0);
      leaf = mix(leaf, vec3f(0.36, 0.40, 0.38), inside(pane - 3.5));
      leaf = mix(leaf, vec3f(0.022, 0.030, 0.032), inside(pane - 1.6));
      leaf = mix(leaf, vec3f(0.95, 0.66, 0.24), inside(abs(dp.y + 80.0) - 2.5));
      leaf = mix(leaf, vec3f(0.06, 0.075, 0.075), inside(lx - 1.6));
      c = mix(c, leaf, doorway);

      // shadows the cut shell throws inwards, from the upper left
      c *= 1.0 - 0.55 * smoothstep(-9.0, 3.0, cavD(p + vec2f(-6.0, 8.0)));
      c *= u.cab;
      c += vec3f(1.0, 0.72, 0.42) * 0.17 * u.city * exp(-max(wd, 0.0) / 20.0);
      c += vec3f(0.20, 0.17, 0.10) * u.dawn;

      // the cut itself is painted vermilion, as on a museum model
      var cut = mix(vec3f(0.73, 0.20, 0.11), vec3f(1.0, 0.43, 0.28), smoothstep(2.0, 5.0, cav));
      cut = mix(cut, vec3f(0.50, 0.12, 0.07), 1.0 - smoothstep(0.0, 1.4, cav));
      var shell = mix(skin, cut, inside(cav - 5.0));
      shell = mix(shell, c, inside(cav));
      r = over(r, vec4f(shell, inside(d)));

      // headlight and tail light stand a little proud of the skin
      let hl = (p - vec2f(388.0, -62.0)) * vec2f(1.35, 1.0);
      let hd = length(hl) - 11.0;
      let lens = mix(vec3f(0.72, 0.68, 0.55), vec3f(1.0, 0.92, 0.66), u.head);
      r = over(r, vec4f(vec3f(0.55, 0.59, 0.56) + vec3f(0.25) * clamp((hl.y - hl.x) / 14.0, -1.0, 1.0), inside(hd)));
      r = over(r, vec4f(mix(lens, vec3f(1.0), 0.6 * exp(-length(hl - vec2f(-2.0, 3.0)) / 3.0)), inside(hd + 3.2)));
      let tl = sdBox(p - vec2f(-386.0, -64.0), vec2f(4.0, 9.0), 2.5);
      r = over(r, vec4f(mix(vec3f(0.62, 0.10, 0.06), vec3f(1.0, 0.36, 0.22), smoothstep(-70.0, -56.0, p.y)), inside(tl)));

      // glass: ceiling tubes mirrored in it, and light from outside passing over
      let r1 = rot(w - vec2f(-40.0, 60.0), 0.020);
      let t1 = sdBox(r1, vec2f(190.0, 2.0), 2.0);
      var g = 0.26 * (1.0 - smoothstep(-1.0, 2.0, t1)) + 0.05 * exp(-max(t1, 0.0) / 7.0);
      let slant = p.x + p.y * 0.6;
      g += 0.035 * smoothstep(-322.0, -317.0, slant) * (1.0 - smoothstep(-246.0, -241.0, slant));
      g += 0.025 * smoothstep(-233.0, -229.0, slant) * (1.0 - smoothstep(-212.0, -208.0, slant));
      let passing = 0.06 * exp(-pow((slant - u.sweep) / 50.0, 2.0));
      let ga = clamp(g * u.refl + passing, 0.0, 0.5);
      let tone = mix(vec3f(0.90, 0.97, 0.88), vec3f(1.0, 0.76, 0.44), passing / (ga + 0.001));
      let rimD = max(wd, -80.0);
      let rim = 0.55 * smoothstep(-12.0, 0.0, rimD) * inside(wd) + 0.20 * smoothstep(-7.0, 3.0, sdBox(w + vec2f(-4.0, 6.0), vec2f(270.0, 74.0), 18.0)) * inside(wd);
      let glass = over(vec4f(0.01, 0.02, 0.022, clamp(rim, 0.0, 0.8)), vec4f(tone, ga));

      let gapHole = inside(-lx) * step(0.02, u.open);
      let hole = clamp(max(inside(wd), doorway * max(inside(pane), gapHole)), 0.0, 1.0);
      return vec4f(mix(r.rgb, glass.rgb, hole), mix(r.a, glass.a, hole));
    }`, {
    w: 860, h: 380, y: 54,
    uniforms: { lift: 1, open: 0, cab: 1, refl: 1, sweep: 0, city: 0, dawn: 0, head: 0 },
  });

  // hanging straps, short enough to stay above the signs
  const strapPic = kit.canvas(176, 304, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.scale(4, 4);
    g.fillStyle = "#a9b1a3";
    g.fillRect(17, 0, 10, 36);
    g.fillStyle = "#6c766c";
    g.fillRect(24, 0, 3, 36);
    g.fillStyle = "#2f3a37";
    g.fillRect(14.5, 28, 15, 11);
    g.lineWidth = 6.5;
    g.strokeStyle = "#c4c9b9";
    g.beginPath(); g.arc(22, 55, 15, 0, 7); g.stroke();
    g.lineWidth = 2;
    g.strokeStyle = "#f4f5e8";
    g.beginPath(); g.arc(22, 55, 16.4, 3.3, 5.6); g.stroke();
  });
  const straps = [-310, -165, -20, 125].map((x) => ({
    x, mesh: kit.picture(cabin, strapPic, { w: 20, h: 34, x, y: 76 }),
  }));

  // ---------- route map above window and door = progress ----------
  const MAP = { w: 662, h: 40, x: -35, y: 112, left: -350, right: 280, line: 115 };
  const mapX = (t) => MAP.left + (MAP.right - MAP.left) * kit.clamp(t / dur) - MAP.x + MAP.w / 2;
  const drawMap = (passed) => kit.canvas(MAP.w * 3, MAP.h * 3, (g) => {
    g.scale(3, 3);
    g.fillStyle = "#e6e9da";
    g.fillRect(0, 0, MAP.w, MAP.h);
    const y = MAP.y + MAP.h / 2 - MAP.line;
    // the river runs beside the line wherever the chorus is
    g.lineWidth = 1.8;
    g.strokeStyle = passed ? "#2b8f8c" : "#9db9b2";
    for (const [a, b] of CHORUS) {
      g.beginPath();
      for (let x = mapX(a); x <= mapX(b); x += 1) {
        const wy = y + 13 + Math.sin((x - mapX(a)) * 0.6) * 1.7;
        if (x === mapX(a)) g.moveTo(x, wy); else g.lineTo(x, wy);
      }
      g.stroke();
    }
    g.lineCap = "round";
    g.lineWidth = 6;
    g.strokeStyle = passed ? "#f0a02c" : "#7d8f8c";
    g.beginPath(); g.moveTo(mapX(0), y); g.lineTo(mapX(dur), y); g.stroke();
    // tunnels are drawn hollow
    g.lineCap = "butt";
    g.lineWidth = 2.8;
    g.strokeStyle = "#e6e9da";
    g.setLineDash([3, 2.5]);
    for (const [a, b] of TUNNELS) {
      g.beginPath(); g.moveTo(mapX(a), y); g.lineTo(mapX(b), y); g.stroke();
    }
    g.setLineDash([]);
    for (const t of [...STOPS, dur]) {
      const big = t === 75.3 || t === 208.2;
      g.fillStyle = "#f7f8ee";
      g.strokeStyle = big ? "#e2482c" : passed ? "#b86f0e" : "#4d605f";
      g.lineWidth = big ? 2.6 : 1.8;
      g.beginPath(); g.arc(mapX(t), y, big ? 6.4 : 4, 0, 7); g.fill(); g.stroke();
      if (big) {
        g.fillStyle = "#e2482c";
        g.beginPath(); g.arc(mapX(t), y, 2.6, 0, 7); g.fill();
      }
    }
  });
  const map = kit.shade(cabin, `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let ahead = tex.ahead(uv).rgb;
      let passed = tex.passed(uv).rgb;
      let mx = mix(-315.0, 315.0, u.progress);
      var c = mix(ahead, passed, step(p.x, mx));
      c *= u.b * (0.95 + 0.05 * uv.y);
      // the little train
      let q = p - vec2f(mx, 3.0);
      let grow = 1.0 + 0.22 * u.hot;
      let shape = sdBox(q / grow, vec2f(14.0, 6.5), 4.5) * grow;
      let win = sdBox(vec2f(abs(q.x / grow - 1.0) - 4.4, q.y / grow - 1.0), vec2f(3.0, 2.0), 0.8);
      let halo = exp(-max(shape, 0.0) / 4.0) * (0.25 + 0.25 * u.beat * u.play);
      c = mix(c, vec3f(1.0, 0.62, 0.35), halo * 0.6);
      c = mix(c, vec3f(0.97, 0.97, 0.92), inside(shape - 1.6));
      c = mix(c, vec3f(0.89, 0.24, 0.14), inside(shape));
      c = mix(c, vec3f(1.0, 0.94, 0.76), inside(win));
      // metal holder
      let e = sdBox(p, vec2f(331.0, 20.0), 4.0);
      c = mix(c, vec3f(0.34, 0.38, 0.37), 1.0 - smoothstep(1.2, 2.2, abs(e + 0.8)));
      return vec4f(c, inside(e));
    }`, {
    w: MAP.w, h: MAP.h, x: MAP.x, y: MAP.y,
    uniforms: { b: 0.94, hot: 0 },
    textures: { ahead: drawMap(false), passed: drawMap(true) },
  });

  // lettering on the green sill
  const SILL = -113;
  const title = kit.text(cabin, kit.song.title || " ", { font: "gothic", weight: 800, size: 21, color: "#f1f2e4", spacing: 0.12, y: SILL });
  const artist = kit.text(cabin, kit.song.artist || " ", { font: "gothic", weight: 600, size: 14, color: "#ffc164", spacing: 0.1, y: SILL });
  const clock = kit.text(cabin, " ", { font: "condensed", weight: 600, size: 16, color: "#dfe6d8", spacing: 0.05, y: SILL });
  let shownSecond = -1;

  // ---------- door button = play ----------
  const BTN = { x: 313, y: 6 };
  const button = kit.shade(cabin, `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let plate = sdBox(p, vec2f(21.0, 37.0), 6.0);
      let len = length(p);
      var c = mix(vec3f(0.48, 0.52, 0.50), vec3f(0.80, 0.83, 0.78), smoothstep(-37.0, 37.0, p.y)) * (0.97 + 0.03 * sin(p.y * 5.0));
      c = mix(c, vec3f(0.24, 0.27, 0.27), inside(length(vec2f(p.x, abs(p.y) - 29.0)) - 2.4));
      c *= u.cab;
      let led = mix(vec3f(1.0, 0.66, 0.22), vec3f(0.36, 0.95, 0.68), u.play);
      let glow = 0.74 + 0.2 * u.beat * u.play + 0.3 * u.hot;
      c = mix(c, vec3f(0.045, 0.060, 0.062), inside(len - 20.0));
      c += led * 0.28 * glow * exp(-abs(len - 17.5) / 2.5);
      c = mix(c, led * min(glow, 1.0), 1.0 - smoothstep(1.0, 2.0, abs(len - 17.5)));
      let cap = mix(vec3f(0.10, 0.135, 0.135), vec3f(0.23, 0.28, 0.27), smoothstep(-13.0, 13.0, p.y)) + vec3f(0.07) * u.hot;
      c = mix(c, cap, inside(len - 14.0));
      let q = p - vec2f(1.2, 0.0);
      let tri = max(-q.x, q.x * 0.5 + abs(q.y) * 0.866) - 4.2;
      let bars = sdBox(vec2f(abs(p.x) - 3.9, p.y), vec2f(1.9, 6.6), 0.8);
      c = mix(c, vec3f(0.97, 0.98, 0.91), mix(inside(tri), inside(bars), u.going));
      let shade = 0.40 * exp(-max(sdBox(p - vec2f(1.5, -2.0), vec2f(21.0, 37.0), 6.0), 0.0) / 2.5);
      return over(vec4f(0.0, 0.0, 0.0, shade), vec4f(c, inside(plate)));
    }`, { w: 52, h: 86, x: BTN.x, y: BTN.y, uniforms: { hot: 0, going: 0, cab: 1 } });

  kit.controls({
    play: { x: BTN.x, y: BTN.y, r: 25 },
    seek: { from: [MAP.left, MAP.line], to: [MAP.right, MAP.line], reach: 16 },
  });
  kit.post({ bloom: [0.14, 0.35, 0.88], grain: 0.05, shadow: 0.45 });

  // ---------- neon pieces: bent tubes on die-cut tin ----------
  const ICONS = [
    ["#ffb648", (g) => { // moon
      g.arc(0, 0, 20, Math.PI * 0.25, Math.PI * 1.55);
      g.quadraticCurveTo(-12, 5, 14.1, 14.1);
      g.closePath();
    }],
    ["#ff6a45", (g) => { // arrow
      g.moveTo(-20, -15); g.quadraticCurveTo(12, -19, 9, 16);
      g.moveTo(-3, 6); g.lineTo(9, 18); g.lineTo(20, 5);
    }],
    ["#5fe0c0", (g) => { // glass
      g.moveTo(-18, -18); g.lineTo(18, -18); g.lineTo(0, 3); g.closePath();
      g.moveTo(0, 3); g.lineTo(0, 19);
      g.moveTo(-10, 19); g.lineTo(10, 19);
    }],
    ["#ffb648", (g) => { // clock
      g.moveTo(20, 0); g.arc(0, 0, 20, 0, Math.PI * 2);
      g.moveTo(0, -12); g.lineTo(0, 0); g.lineTo(8, 5);
    }],
    ["#ff6a45", (g) => { // star
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 9.5 : 22;
        if (i) g.lineTo(Math.cos(a) * r, Math.sin(a) * r); else g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      g.closePath();
    }],
    ["#5fe0c0", (g) => { // note
      g.moveTo(-1, 13); g.arc(-7, 13, 6, 0, Math.PI * 2);
      g.moveTo(-1, 13); g.lineTo(-1, -19); g.quadraticCurveTo(4, -9, 14, -6);
    }],
    ["#ff6a45", (g) => { // umbrella
      g.moveTo(-20, 1); g.arc(0, 1, 20, Math.PI, Math.PI * 2); g.closePath();
      g.moveTo(0, 1); g.lineTo(0, 15); g.quadraticCurveTo(-1, 21, -8, 18);
    }],
    ["#ffc552", (g) => { // sun
      g.moveTo(9, 0); g.arc(0, 0, 9, 0, Math.PI * 2);
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        g.moveTo(Math.cos(a) * 15, Math.sin(a) * 15); g.lineTo(Math.cos(a) * 21, Math.sin(a) * 21);
      }
    }],
  ];
  const iconPics = ICONS.map(([tint, path]) => kit.canvas(288, 288, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.setTransform(3, 0, 0, 3, 144, 144);
    g.lineJoin = g.lineCap = "round";
    const stroke = (width, color, blur = 0) => {
      g.lineWidth = width;
      g.strokeStyle = color;
      g.shadowColor = blur ? tint : "transparent";
      g.shadowBlur = blur;
      g.beginPath(); path(g); g.stroke();
    };
    stroke(25, "#071013", 26);          // light that falls past the edge
    g.save(); g.translate(1.2, 2.4); stroke(25, "#04090b"); g.restore(); // thickness
    stroke(26, "#76858a");              // bright rim
    stroke(23, "#0d191e");
    g.fillStyle = "#0d191e";
    g.beginPath(); path(g); g.fill();
    stroke(5, tint, 24);
    stroke(4.4, tint, 10);
    stroke(1.7, "#fff6e2");
  }));

  // everything that leaves does so past the words: over the top edge, the rear edge or out of the door
  function throwTo(o, tx, ty) {
    o.tx = tx; o.ty = ty;
    if (ty > 165 && Math.abs(tx) < 398) {
      o.sx = kit.clamp(tx * 0.72 - 20, -345, 262); o.sy = 80;
      o.cx = (o.sx + tx) / 2; o.cy = ty + 58;
    } else if (tx < 0) {
      o.sx = -355; o.sy = kit.clamp(ty * 0.3, -50, 60);
      o.cx = -432; o.cy = Math.min(262, Math.max(ty + 120, 60));
    } else {
      o.sx = 240; o.sy = 78;
      o.cx = tx + 36; o.cy = Math.min(262, Math.max(ty + 130, 190));
    }
    return o;
  }
  const bez = (a, b, c, u) => (1 - u) * (1 - u) * a + 2 * u * (1 - u) * b + u * u * c;

  const TAIL = 24, PTAIL = 6, PANE_MAX = 84, PERIOD = 3.4;
  const PANE_COL = ["#ffb648", "#ff6a45", "#ffcf7d", "#5fd9bd", "#ffb648"];
  const pieces = LAND.map(([x, y, rot, size, icon], k) => throwTo({ k, rot, size, icon, tint: ICONS[icon][0] }, x, y));
  const panes = Array.from({ length: PANE_MAX }, (_, i) => ({ i, age: -1, sx: 0, sy: 0, cx: 0, cy: 0, tx: 0, ty: 0, n: null }));

  let show = -1, clockT = 0; // which chorus is out on the desk, and the time it is drawn for
  // 0 in the window … 1 on the desk
  const outAt = (k, t) => {
    if (show < 0 || k >= PIECES[show]) return 0;
    const [a, b] = CHORUS[show];
    const start = a + 0.1 + k * BEAT * (show === 0 ? 1.5 : show === 1 ? 2 : 1);
    const back = b - 0.2 + k * 0.05;
    if (t < start) return 0;
    if (t < back) return kit.ease.inOut(kit.clamp((t - start) / FLIGHT));
    return 1 - kit.ease.inOut(kit.clamp((t - back) / RETURN));
  };
  const landedAt = (k) => CHORUS[show][0] + 0.1 + k * BEAT * (show === 0 ? 1.5 : show === 1 ? 2 : 1) + FLIGHT;

  const paneU = (age) => kit.ease.out(kit.clamp(age / 1.2));
  const hide = (p) => { p.alpha = 0; p.size = 0.01; };

  // light drawn behind the pieces and behind the flying windows
  kit.particles(loose, pieces.length * TAIL + PANE_MAX * PTAIL, { shape: "dot", blend: "normal", color: "#ffb648", size: 8 }, (p, i, m, first) => {
    const own = i < pieces.length * TAIL;
    if (own) {
      const a = pieces[Math.floor(i / TAIL)], j = i % TAIL;
      if (first) p.color = a.tint;
      const u = outAt(a.k, clockT - (j + 1) * 0.014);
      if (u <= 0.001 || u >= 0.999) return hide(p);
      const f = 1 - (j + 1) / (TAIL + 1);
      p.x = bez(a.sx, a.cx, a.tx, u);
      p.y = bez(a.sy, a.cy, a.ty, u);
      p.size = 17 * a.size * f + 1;
      p.alpha = 0.7 * f;
      return;
    }
    const q = i - pieces.length * TAIL, a = panes[Math.floor(q / PTAIL)], j = q % PTAIL;
    if (first) p.color = PANE_COL[a.i % PANE_COL.length];
    const age = a.age - (j + 1) * 0.022;
    if (a.age < 0 || age <= 0 || age > 1.1) return hide(p);
    const u = paneU(age), f = 1 - (j + 1) / (PTAIL + 1);
    p.x = bez(a.sx, a.cx, a.tx, u);
    p.y = bez(a.sy, a.cy, a.ty, u);
    p.size = 6 * f + 1;
    p.alpha = 0.7 * f;
  });

  // single lit windows of the city
  kit.particles(loose, PANE_MAX, { shape: "square", blend: "normal", color: "#ffb648", size: 8 }, (p, i, m, first) => {
    const a = panes[i];
    if (first) p.color = PANE_COL[i % PANE_COL.length];
    if (a.age < 0) return hide(p);
    const u = paneU(a.age);
    const fade = 1 - kit.clamp((a.age - 2.3) / 0.9);
    p.x = bez(a.sx, a.cx, a.tx, u);
    p.y = bez(a.sy, a.cy, a.ty, u);
    p.rot = (kit.hash(i * 3.1) - 0.5) * 1.2 + (1 - u) * 5;
    p.size = (6 + 5 * kit.hash(i * 5.7)) * (0.5 + 0.5 * u) * (0.4 + 0.6 * fade);
    p.alpha = fade * Math.min(1, a.age * 12);
  });

  for (const a of pieces) {
    a.mesh = kit.picture(loose, iconPics[a.icon], { w: 96, h: 96 });
    a.mesh.visible = false;
  }

  function placeLoose(m, t) {
    clockT = t;
    show = CHORUS.findIndex(([a, b]) => t >= a && t < b + 2.4);
    for (const a of pieces) {
      const u = outAt(a.k, t);
      a.mesh.visible = u > 0.02;
      if (!a.mesh.visible) continue;
      const rest = t - landedAt(a.k);
      const hop = rest > 0 && u > 0.999 ? Math.abs(Math.sin(rest * 9)) * Math.exp(-rest * 5) : 0;
      const s = a.size * (0.22 + 0.78 * u) * (1 + 0.035 * m.beat * m.play * u - 0.10 * hop);
      a.mesh.position.set(bez(a.sx, a.cx, a.tx, u), bez(a.sy, a.cy, a.ty, u) + hop * 9, 0);
      a.mesh.rotation.z = a.rot + (1 - u) * (a.k % 2 ? 2.6 : -2.6) + Math.sin(m.now * 1.3 + a.k) * 0.02;
      a.mesh.scale.set(s, s, 1);
    }
    for (const a of panes) {
      a.age = -1;
      if (show < 0 || a.i >= PANES[show]) continue;
      const turn = t / PERIOD + kit.hash(a.i * 1.7 + 2);
      const n = Math.floor(turn), age = (turn - n) * PERIOD;
      const born = t - age, [from, to] = CHORUS[show];
      if (born < from || born > to - 0.4) continue;
      a.age = age;
      if (a.n !== n) {
        a.n = n;
        const h = kit.hash(a.i * 7.3 + n * 13.1), x = kit.hash(a.i * 3.7 + n * 5.9), y = kit.hash(a.i * 9.1 + n * 2.3);
        if (h < 0.56) throwTo(a, -390 + 770 * x, 182 + 62 * y);
        else if (h < 0.78) throwTo(a, -404 - 52 * x, -215 + 370 * y);
        else throwTo(a, 406 + 50 * x, -215 + 370 * y);
      }
    }
  }

  // ---------- every frame ----------
  let coast = 0;            // lets the train roll to a stop when paused
  let hotPlay = 0, hotSeek = 0;

  return {
    frame(m) {
      const t = m.t, now = m.now;
      const v = speedAt(t);
      const dt = Math.min(m.dt, 0.1);
      coast += v * dt * (m.playing ? m.play - 1 : m.play);
      coast *= Math.exp(-dt * 0.02);
      const road = distAt(t);
      const d = road + coast;

      // how the song looks at this moment
      const first = ramp(t, 75.2, 76.7) * (1 - ramp(t, 105.5, 112));
      const calm = ramp(t, 191.4, 193.4) * (1 - ramp(t, 203.5, 204.5));
      const last = ramp(t, 208.0, 209.7);
      const wake = 0.17 + 0.12 * ramp(t, 14, 18);
      const lit = Math.min(1, Math.max(wake, first * 0.86, calm * 0.52, last) + 0.05 * m.energy * m.play);
      const open = Math.max(first * 0.78, calm * 0.5, last);
      const dawn = ramp(t, 222, 252);
      const dark = Math.max(...TUNNELS.map(([a, b]) => ramp(t, a - 0.15, a + 0.25) * (1 - ramp(t, b - 0.1, b + 0.25))));
      const rush = kit.clamp(v / 2500);
      const sway = (Math.sin(now * 2.1) * 0.6 + Math.sin(now * 7.3) * 0.4 * rush) * m.play + m.bass * 0.6 * m.play;

      // which stretch of street and which tunnel we are near
      const street = STREETS[t < 90 ? 0 : 1];
      const edge = (at, k) => (distAt(at) - d) * k + 620;
      let tun = [9000, 9001];
      for (const [a, b] of TUNNELS) {
        if (t > a - 1.5 && t < b + 1.5) tun = [(distAt(a) - road) * 1.2, (distAt(b) - road) * 1.2];
      }
      city.set({
        d, v: v * m.play / 60, sway, lit, open, dawn, tun, big: last,
        wl: -92 + first * 6 - last * 14,
        wall: [edge(street[0], 0.30), edge(street[1], 0.30)],
        via: [edge(street[0], 0.55), edge(street[1], 0.55)],
      });

      // signs
      const want = [-1, -1];
      for (let k = 0; k < plan.length; k++) {
        if (t >= plan[k].enter && t < plan[k].leave + MOVE) want[k % 2] = k;
      }
      slots.forEach((s, i) => {
        if (want[i] >= 0) showSign(s, want[i], t, sway * 0.5);
        else hideSign(s);
      });

      // the car: its lamps go down when the city lights up; the doors open when it stands
      const cab = kit.lerp(1 - 0.18 * first - 0.08 * calm - 0.26 * last * (1 - dawn), 1, dark) * (0.98 + 0.02 * Math.sin(now * 1.3));
      const glow = Math.max(first, last, calm * 0.6) * (1 - dark);
      const arrived = ramp(t, 255.6, 257.6);
      car.set({
        cab, dawn, city: glow * (1 - 0.6 * dawn),
        lift: kit.lerp(0.22, 0.96, m.play) + (0.02 * Math.sin(now * 6.1) * rush + 0.02 * m.bass) * m.play,
        open: Math.max(arrived, kit.ease.smooth(1 - m.play)),
        refl: (0.8 - 0.4 * open + 0.6 * dark) * (1 - 0.6 * dawn),
        sweep: 700 - ((d * 0.4) % 1700 + 1700) % 1700,
        head: kit.clamp(0.35 + 0.65 * Math.max(glow, dark)),
      });
      beam.set({ on: Math.max(first, last) * (1 - 0.7 * dawn) * (1 - ramp(t, 243, 247)) * (0.9 + 0.1 * m.beat) });
      chassis.set({ spin: (d * 0.011) % (Math.PI * 2), glow });

      // straps swing with the carriage and lean when it speeds up
      const pull = (speedAt(t + 0.3) - speedAt(Math.max(0, t - 0.3))) / 0.6;
      const tilt = kit.clamp(pull / 6000, -0.12, 0.12) * m.play;
      straps.forEach((s, i) => {
        const a = tilt + Math.sin(now * 1.75 + i * 0.35) * (0.02 + 0.07 * m.play * (0.3 + 0.7 * rush))
          + Math.sin(now * 5.3 + i) * 0.012 * m.play;
        s.mesh.position.set(s.x + Math.sin(a) * 17, 94 - Math.cos(a) * 17, 0);
        s.mesh.rotation.z = a;
      });

      // map, button, lettering
      hotPlay = kit.follow(hotPlay, m.hover === "play" ? 1 : 0, 0.1, m.dt);
      hotSeek = kit.follow(hotSeek, m.hover === "seek" ? 1 : 0, 0.1, m.dt);
      map.set({ b: 0.95 - 0.06 * last * (1 - dawn), hot: hotSeek });
      button.set({ hot: hotPlay, going: m.playing ? 1 : 0, cab: Math.min(1, 0.25 + 0.75 * cab) });

      const left = -366, right = 332;
      const fit = Math.min(1, 330 / Math.max(1, title.w));
      title.scale.setScalar(fit);
      title.position.x = left + title.w * fit / 2;
      const small = Math.min(1, 200 / Math.max(1, artist.w));
      artist.scale.setScalar(small);
      artist.position.x = left + title.w * fit + 16 + artist.w * small / 2;
      const second = Math.floor(t);
      if (second !== shownSecond) {
        shownSecond = second;
        clock.set(kit.time(t) + " / " + kit.time(dur));
      }
      clock.position.x = right - clock.w / 2;

      placeLoose(m, t);
    },
  };
}
