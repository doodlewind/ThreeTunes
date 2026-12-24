export const about = {
  player: true,
  name: "Deep Lagoon",
  note: "A wide machine of blue lacquer and silver, with a black screen full of light and one big button that wants to be pressed.",
  palette: ["#0c3f8c", "#2cc3f6", "#e3ebf3", "#ffb43a"],
};

// All places in stage px, y up. Edges of printed things lie on even px, so that they stay sharp at 1, 1.5 and 2 dots a px.
const PLAY = { x: -146, y: -194, r: 40.5, ring: 51 };
const GLASS = { x: -143, y: 40, w: 522, h: 296, split: -80 };           // the screen; below `split` its status strip
const VIEW = { x: -143, y: 54, w: 522, h: 276 };                         // where the light plays
const PANEL = { x: 273, y: 24, w: 270, h: 332 };
const LIST = { x: 273, w: 254, top: 86, row: 21, n: 9 };
const SEEK = { x: -146, y: -132, r: 4200, half: 244 };                   // a very wide arc, hanging a little in the middle
const VOLUME = { a: [-8, -173], b: [96, -157] };
const EQ = { x: 160, step: 25, low: -66, high: 70 };
const HZ = ["31", "62", "125", "250", "500", "1k", "2k", "4k", "8k", "16k"];
const VIEWS = ["Whirl", "Crystal", "Deep"];
const ICE = "#d9ecff", WARM = "#ffb43a";
const n = (x) => x.toFixed(3), v2 = (x, y) => `vec2f(${n(x)}, ${n(y)})`;

// ---- the forms, shared by the shaders that need them
const FORM = `
  fn circ(p: vec2f, c: vec2f, r: f32) -> f32 { return length(p - c) - r; }
  fn smax(a: f32, b: f32, k: f32) -> f32 { return -smin(-a, -b, k); }
  // a box with four different corners: top left, top right, bottom right, bottom left
  fn cornered(p: vec2f, b: vec2f, r: vec4f) -> f32 {
    let s = select(select(r.w, r.z, p.x > 0.0), select(r.x, r.y, p.x > 0.0), p.y > 0.0);
    let q = abs(p) - b + s;
    return length(max(q, vec2f(0.0))) + min(max(q.x, q.y), 0.0) - s;
  }
  fn glass(p: vec2f) -> f32 {
    let q = p - ${v2(GLASS.x, GLASS.y)}; let k = q.x / ${n(GLASS.w / 2)};
    return cornered(vec2f(q.x, q.y / (1.0 + 0.03 * (1.0 - k * k))), ${v2(GLASS.w / 2, GLASS.h / 2)}, vec4f(58.0, 26.0, 26.0, 36.0));
  }
  fn panel(p: vec2f) -> f32 { return cornered(p - ${v2(PANEL.x, PANEL.y)}, ${v2(PANEL.w / 2, PANEL.h / 2)}, vec4f(16.0, 48.0, 44.0, 20.0)); }
`;
const BODY = `
  fn body(p: vec2f) -> f32 {
    let above = smin(circ(p, vec2f(-120.0, -2784.0), 3000.0), circ(p, vec2f(262.0, -78.0), 330.0), 70.0);
    let below = smin(circ(p, vec2f(20.0, 2822.0), 3000.0), circ(p, vec2f(-146.0, 77.0), 330.0), 70.0);
    let ends = max(circ(p, vec2f(469.0, 60.0), 900.0), circ(p, vec2f(-469.0, 10.0), 900.0));
    return smax(smax(above, below, 40.0), ends, 62.0);
  }
`;
/** What polished silver shows of the room around it, by the way it faces. */
const SILVER = `
  fn silver(m: vec2f) -> vec3f {
    let y = m.y * 0.92 - m.x * 0.40;
    var c = mix(vec3f(0.13, 0.20, 0.31), vec3f(0.66, 0.74, 0.84), smoothstep(-1.0, -0.30, y));
    c = mix(c, vec3f(0.34, 0.43, 0.56), smoothstep(-0.26, -0.04, y));
    c = mix(c, vec3f(0.84, 0.90, 0.96), smoothstep(0.02, 0.36, y));
    return mix(c, vec3f(1.0), smoothstep(0.40, 0.72, y));
  }
`;

export default function ({ THREE, kit }) {
  const { deck, song, memo } = kit;
  memo.view ??= 0; memo.page ??= "list";
  const back = kit.layer(), front = kit.layer();

  // ---- printing
  const kana = /[\u3040-\u30ff]/;
  const face = (s, px, bold) => `${bold ? "bold " : ""}${px}px ${kana.test(s) ? 'Tahoma, Verdana, "Hiragino Sans", "PingFang SC", sans-serif' : 'Tahoma, Verdana, "PingFang SC", "Hiragino Sans", sans-serif'}`;
  /** prints `s` from x on (or up to x: align "right"), cut with an ellipsis where it is longer than `max`; gives its width */
  const print = (g, s, x, y, { px = 12, bold = false, color = ICE, max = Infinity, align = "left" } = {}) => {
    g.font = face(s, px, bold); g.fillStyle = color; g.textAlign = align; g.textBaseline = "alphabetic";
    let w = g.measureText(s).width;
    if (w > max) { const c = [...s]; while (c.length && (w = g.measureText(c.join("").trimEnd() + "…").width) > max) c.pop(); s = c.join("").trimEnd() + "…"; }
    g.fillText(s, x, y);
    return w;
  };
  let ruler = null; kit.canvas(2, 2, (g) => { ruler = g; }, 1);
  const measure = (s, px, bold) => { ruler.font = face(s, px, bold); return ruler.measureText(s).width; };
  /** at most two rows no wider than `max` */
  const rows = (g, s, max) => {
    if (g.measureText(s).width <= max) return [s];
    const parts = s.match(/[\p{Script=Latin}\p{N}'’.,;:!?()&-]+\s*|\s+|./gu) ?? [s];
    let a = "", i = 0;
    while (i < parts.length && g.measureText((a + parts[i]).trimEnd()).width <= max) a += parts[i++];
    return a ? [a.trimEnd(), parts.slice(i).join("").trimStart()] : [s];
  };

  // ================================================================ the body
  kit.shade(back, FORM + BODY + SILVER + `
    fn holes(p: vec2f) -> f32 { return min(glass(p), panel(p)); }
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let px = fwidth(p.x);
      let ex = vec2f(0.8, 0.0); let ey = vec2f(0.0, 0.8);
      let g0 = vec2f(body(p + ex) - body(p - ex), body(p + ey) - body(p - ey)) / 1.6; let l0 = max(length(g0), 0.4);
      let d = body(p) / l0; let o = g0 / l0; let s = -d;                     // s: how far inside, o: the way out
      let h0 = holes(p); let gh = vec2f(holes(p + ex) - holes(p - ex), holes(p + ey) - holes(p - ey)) / 1.6; let i = gh / max(length(gh), 0.4);

      // lacquer over metal: it rises fast from the edge, then lies almost flat, a little domed around the big button
      let x = clamp((s - 4.0) / 34.0, 0.0, 1.0);
      let tilt = 0.95 * pow(1.0 - x, 1.8);
      let q = p - ${v2(PLAY.x, PLAY.y + 22)}; let dome = exp(-dot(q, q) / 16000.0);
      let nn = o * tilt + vec2f(p.x / 1500.0, p.y / 760.0) + q / 150.0 * dome * 0.55 + i * 0.12 * (1.0 - smoothstep(6.0, 22.0, h0));
      let y = nn.y * 0.92 - nn.x * 0.40;
      var c = mix(vec3f(0.004, 0.055, 0.150), vec3f(0.015, 0.215, 0.470), smoothstep(-0.50, 0.36, y));
      c = mix(c, vec3f(0.030, 0.400, 0.720), smoothstep(0.12, 0.60, y) * 0.8);
      c += vec3f(0.55, 0.84, 1.0) * 0.62 * smoothstep(0.27, 0.40, y) * (1.0 - smoothstep(0.50, 0.88, y));      // the window, in the shoulder of the bulge
      c += vec3f(0.01, 0.40, 0.62) * smoothstep(-0.22, -0.66, y) * 0.85;                                         // the sea below, thrown back
      let sweep = circ(p, vec2f(-146.0, 77.0), 330.0) + 17.0;                                                  // one broad light across the chin, behind the buttons
      let broad = smoothstep(1.4, -1.4, sweep) * exp(min(sweep, 0.0) / 34.0) * exp(-pow((p.x + 236.0) / 150.0, 2.0)) * smoothstep(-96.0, -140.0, p.y);
      c = 1.0 - (1.0 - c) * (1.0 - vec3f(0.22, 0.50, 0.68) * broad);
      c += (hash21(floor(p * 2.0)) - 0.5) * 0.022;                                                               // metal under the lacquer

      // the silver edge all around, and the joint between it and the lacquer
      let edge = silver(o * mix(1.0, -0.72, clamp(s / 4.2, 0.0, 1.0)));
      c = mix(c, vec3f(0.0, 0.03, 0.10), (1.0 - smoothstep(0.5, 1.6, abs(s - 4.9))) * 0.8);
      c = mix(edge, c, smoothstep(4.2 - px * 0.5, 4.2 + px * 0.5, s));

      // the rims of the screen and of the panel
      let lip = 7.0;
      c = mix(c, vec3f(0.0, 0.02, 0.08), (1.0 - smoothstep(0.0, 5.0, h0 - lip)) * (0.35 - 0.25 * i.y));          // it stands on the lacquer
      let t = clamp(h0 / lip, 0.0, 1.0);
      let bead = silver(i * mix(-1.0, 0.86, t)) * (1.0 - 0.35 * smoothstep(0.32, 0.0, t));
      c = mix(c, bead, 1.0 - smoothstep(lip - px * 0.5, lip + px * 0.5, h0));
      c = mix(c, vec3f(0.0, 0.015, 0.04), 1.0 - smoothstep(-px * 0.5, px * 0.5, h0));

      // its side: the whole thing is thick
      let deep = body(p + vec2f(0.0, 5.0));
      let wall = mix(vec3f(0.02, 0.10, 0.24), vec3f(0.16, 0.42, 0.72), smoothstep(-2.6, -0.6, deep) * (1.0 - smoothstep(-0.8, 0.0, deep)));
      return vec4f(mix(wall, c, inside(d)), inside(min(d, deep)));
    }`, { w: 900, h: 524 });

  // ================================================================ the screen
  const cut = `inside(glass(p + ${v2(VIEW.x, VIEW.y)}))`;
  const past = new Uint8Array(32 * 64 * 4), pastMap = kit.keep(new THREE.DataTexture(past, 32, 64));
  pastMap.minFilter = pastMap.magFilter = THREE.LinearFilter; pastMap.wrapT = THREE.RepeatWrapping; pastMap.needsUpdate = true;
  const caps = new Uint8Array(32 * 4), capsMap = kit.keep(new THREE.DataTexture(caps, 32, 1)); capsMap.minFilter = capsMap.magFilter = THREE.LinearFilter; capsMap.needsUpdate = true;

  /** How the lights end: tamed, dimmed where words stand, and nothing outside the glass. */
  const END = `
    fn done(p: vec2f, light: vec3f) -> vec4f {
      let words = 1.0 - 0.62 * u.words * smoothstep(-34.0, -78.0, p.y) ;
      let c = 1.0 - exp(-light * words * u.on);
      return vec4f(c, ${cut} * smoothstep(${n(GLASS.split - VIEW.y - 0.5)}, ${n(GLASS.split - VIEW.y + 0.5)}, p.y) * u.on);
    }`;
  const lights = { w: VIEW.w + 8, h: VIEW.h + 16, x: VIEW.x, y: VIEW.y };

  // ---- 1: filaments of light and sparks, drawn into a whirl
  const whirl = kit.shade(back, FORM + END + `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let px = max(fwidth(p.x), 0.35);
      let q = rot(p - vec2f(-6.0, 26.0), 0.20) * vec2f(1.0, 1.55);           // the disc leans away from us
      let r = length(q) + 0.4; let a = atan2(q.y, q.x); let l = log(r / 60.0);
      let radial = q / r; let around = vec2f(-radial.y, radial.x);
      var c = mix(vec3f(0.004, 0.030, 0.075), vec3f(0.0, 0.006, 0.02), smoothstep(20.0, 330.0, r));
      c += vec3f(0.01, 0.10, 0.22) * exp(-r / 70.0) * (0.7 + 0.6 * u.level);
      let near = smoothstep(5.0, 24.0, r) * (1.0 - smoothstep(150.0, 330.0, r) * 0.85);
      for (var f = 0; f < 4; f++) {
        let k = f32(f);
        let w = 1.9 + 0.27 * k; let ph = u.flow * (0.52 + 0.11 * k) + k * 1.9;
        let lane = k * 1.5708 + u.spin - 1.45 * l + 0.46 * sin(l * w + ph);
        let slope = -1.45 + 0.46 * w * cos(l * w + ph);
        let wide = 0.10 + 0.58 * sin(l * 1.45 - u.flow * 0.61 + k * 2.3);     // where it goes through zero the ribbon turns over
        let g = (around - slope * radial) / sqrt(1.0 + slope * slope) * vec2f(1.0, 1.55);
        let to = r / sqrt(1.0 + slope * slope) / length(g);
        var tint = mix(vec3f(0.05, 0.42, 1.0), vec3f(0.04, 0.95, 0.86), 0.5 + 0.5 * sin(u.flow * 0.17 + k * 1.3));
        tint = mix(tint, vec3f(1.0, 0.56, 0.12), select(0.0, 0.85, f == 2));
        for (var j = 0; j < 11; j++) {
          let m = f32(j) / 10.0 - 0.5;
          let loud = tex.bands(vec2f((f32(j) + 0.5 + k * 0.25) / 15.0, 0.5)).x;
          var e = a - lane - m * wide - 0.05 * sin(l * 5.0 + m * 7.0 - u.flow);
          e = abs(e - TAU * round(e / TAU)) * to;
          let thick = 0.32 + 0.5 * loud;
          let line = 1.0 - smoothstep(thick - px * 0.3, thick + px * 0.8, e);
          let halo = 0.10 / (1.0 + e * e * 0.11);
          c += (mix(tint, vec3f(0.85, 0.97, 1.0), 0.42 * loud + 0.12) * line * (0.35 + 1.5 * loud) + tint * halo * (0.35 + 1.1 * loud)) * near * (0.55 + 0.45 * abs(m) * 2.0);
        }
      }
      // sparks on their way to the middle
      for (var f = 0; f < 2; f++) {
        let k = f32(f); let cells = 22.0 + 16.0 * k; let long = 3.2 + 2.0 * k;
        let at = vec2f((a + 1.45 * l - u.spin * 1.2) / TAU * cells, l * long + u.flow * (0.75 + 0.4 * k));
        let id = floor(at); let h = hash22(vec2f(id.x - cells * floor(id.x / cells), id.y) + k * 31.0);
        let v = (fract(at) - 0.2 - 0.6 * h) * vec2f(TAU / cells * r, r / long);
        let e = length(vec2f(v.x + v.y * 1.45, v.y * 0.55));
        let size = 0.55 + 0.9 * h.x * h.x + 0.5 * u.hit;
        c += vec3f(0.62, 0.92, 1.0) * (1.0 - smoothstep(size, size + px, e)) * step(0.45, h.y) * (0.5 + 0.9 * u.level) * smoothstep(8.0, 40.0, r) * (1.0 - smoothstep(210.0, 320.0, r));
      }
      // the eye, and a ring that runs outward with every beat
      c += vec3f(0.55, 0.90, 1.0) * (exp(-r / 6.0) * 1.8 + exp(-r / 22.0) * 0.35) * (0.45 + 0.75 * u.level + 0.7 * u.beat);
      let ring = abs(r - 26.0 - 230.0 * pow(1.0 - u.beat, 1.4));
      c += vec3f(0.20, 0.62, 1.0) * (1.0 - smoothstep(0.4, 1.5, ring)) * u.beat * 0.7;
      return done(p, c * 1.25);
    }`, { ...lights, uniforms: { on: 1, words: 0, flow: 0, spin: 0 }, textures: { bands: kit.bands } });

  // ---- 2: columns of glass over still water, caps that fall, and one calm ribbon behind them
  const crystal = kit.shade(back, FORM + END + `
    fn on(d: f32, px: f32) -> f32 { return clamp(0.5 - d / px, 0.0, 1.0); }
    /** light, and how much of what is behind it hides */
    fn column(p: vec2f, px: f32) -> vec4f {
      let i = clamp(floor(p.x / 29.0 + 8.0), 0.0, 15.0); let x = p.x - (i - 7.5) * 29.0; let at = vec2f((i + 0.5) / 16.0, 0.5);
      let h = 4.0 + 128.0 * tex.bands(at).x; let k = clamp(p.y / 132.0, 0.0, 1.0); let s = x / 10.0;
      let d = sdBox(vec2f(x, p.y - h * 0.5), vec2f(10.0, h * 0.5), 1.6); let body = on(d, px);
      var c = mix(vec3f(0.0, 0.13, 0.50), vec3f(0.01, 0.46, 1.0), smoothstep(0.0, 0.55, k)); c = mix(c, vec3f(0.10, 1.10, 1.45), smoothstep(0.40, 1.0, k));
      c = c * (0.36 + 0.95 * exp(-pow((s - 0.25) * 1.5, 2.0)));                                        // the light stands in the middle of the glass
      c += vec3f(0.10, 0.55, 0.95) * smoothstep(-2.2, -0.9, d) * 0.75;                                 // its walls
      c += vec3f(0.55, 0.92, 1.10) * on(max(abs(x + 5.6) - 1.3, max(4.0 - p.y, p.y - h + 6.0)), px) * (0.25 + 0.55 * k);   // the window on it
      c = mix(c, vec3f(1.6, 2.6, 3.0), on(max(abs(x) - 9.0, abs(p.y - h + 1.4) - 0.9), px));
      let top = 4.0 + 128.0 * tex.caps(at).x + 5.0; let e = sdBox(vec2f(x, p.y - top), vec2f(10.0, 2.6), 1.3); let lid = on(e, px);
      var g = mix(vec3f(1.5, 0.55, 0.05), vec3f(3.0, 1.30, 0.30), smoothstep(-2.0, 1.4, p.y - top)); g = mix(g, vec3f(3.2, 2.4, 1.2), on(max(abs(x) - 8.0, abs(p.y - top - 1.4) - 0.5), px));
      return vec4f(mix(c * body, g * (0.30 + 0.70 * u.play), lid), max(body, lid));
    }
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let px = max(fwidth(p.x), 0.35); let q = p - vec2f(0.0, -26.0);
      var c = mix(vec3f(0.0, 0.055, 0.125), vec3f(0.0, 0.006, 0.02), smoothstep(0.0, 135.0, abs(q.y)));
      let x = q.x; let ends = smoothstep(262.0, 90.0, abs(x)); let high = (14.0 + 44.0 * u.mid + 16.0 * u.level);
      for (var j = 0; j < 7; j++) {
        let k = f32(j) / 6.0 - 0.5; let ph = x * 0.0145 + u.flow * 0.55 + k * 0.5; let turn = 34.0 * sin(x * 0.0105 - u.flow * 0.32);
        let y = 74.0 + ends * high * sin(ph) + k * turn; let slope = ends * high * 0.0145 * cos(ph) + k * 34.0 * 0.0105 * cos(x * 0.0105 - u.flow * 0.32);
        let e = abs(q.y - y) / sqrt(1.0 + slope * slope);
        c += mix(vec3f(0.02, 0.34, 0.95), vec3f(0.04, 0.95, 0.90), k + 0.5) * (on(e - 0.55, px) * 0.75 + 0.06 / (1.0 + e * e * 0.06)) * (0.45 + 0.8 * u.level) * (0.25 + 0.75 * ends) * step(0.0, q.y);
      }
      if (q.y >= 0.0) { let g = column(q, px); c = c * (1.0 - 0.88 * g.a) + g.rgb; }
      else { let g = column(vec2f(q.x, -q.y * 1.55), px); c = mix(c, g.rgb * 0.42, g.a) * exp(q.y / 40.0); }
      c += vec3f(0.25, 0.80, 1.10) * on(abs(q.y) - 0.5, px) * 0.8 * (0.3 + 0.7 * ends);
      return done(p, c);
    }`, { ...lights, uniforms: { on: 1, words: 0, flow: 0 }, textures: { bands: kit.bands, caps: capsMap } });

  // ---- 3: down a shaft walled with the cover; what was just heard runs along it
  const deep = kit.shade(back, FORM + END + `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let px = max(fwidth(p.x), 0.35);
      let q = p - vec2f(26.0 * sin(u.flow * 0.31), 24.0 + 12.0 * sin(u.flow * 0.43));
      let r = length(q * vec2f(1.0, 1.12)) + 0.5; let z = 150.0 / r;
      let a = atan2(q.y, q.x) / TAU + 0.5 + 0.035 * z + u.spin * 0.05;
      let at = vec2f(a * 24.0, z * 2.7 + u.flow * 2.0); let id = floor(at); let f = fract(at) - 0.5;
      let turn = id.x - 24.0 * floor(id.x / 24.0); let mirror = abs(turn / 24.0 * 2.0 - 1.0);
      let h = hash21(vec2f(turn, id.y));
      let age = clamp((id.y + 0.5 - u.flow * 2.0) / 2.7 * 0.085, 0.0, 0.9);
      let loud = tex.past(vec2f(0.03 + mirror * 0.8, u.row - age)).x;
      let cell = vec2f(TAU * r / 24.0, r / z / 2.7); let e = (0.5 - abs(f)) * cell - 0.6; let near = min(e.x, e.y);
      let slab = smoothstep(0.0, px, near);
      // the cover, a piece to each tile, ten rings to its height, in its own colours but stronger; the sea's where there is none
      let v = 1.0 - fract(id.y * 0.1);
      let art = tex.cover(vec2f(mirror * 0.88 + 0.06, v * 0.88 + 0.06), 4.6).rgb; let most = max(art.r, max(art.g, art.b));
      var hue = art / max(most, 0.10); let vivid = 1.0 - min(hue.r, min(hue.g, hue.b));
      hue = clamp(mix(vec3f(luma(hue)), hue, 1.0 + 0.9 * smoothstep(0.0, 0.35, vivid)), vec3f(0.0), vec3f(1.1));
      hue = mix(vec3f(0.42, 0.78, 1.0), hue, smoothstep(0.10, 0.30, vivid));                              // white and grey become ice
      hue = mix(mix(vec3f(0.0, 0.35, 1.0), vec3f(0.05, 0.95, 0.90), 0.5 + 0.5 * sin(id.y * 0.63 + mirror * 3.0)), hue, u.art);
      hue = mix(vec3f(0.01, 0.24, 0.66), hue, 0.25 + 0.75 * smoothstep(0.05, 0.42, most));
      let glow = 0.07 + 0.06 * h + 1.7 * loud * loud * (0.55 + 0.75 * h);
      let bent = 1.0 - 0.55 * pow(abs(f.x) * 2.0, 2.0);                                                 // each one is a little domed
      var c = hue * glow * (0.35 + 1.15 * (0.5 - f.y)) * bent;
      c += (hue * 0.8 + vec3f(0.06, 0.16, 0.20)) * smoothstep(2.0, 0.9, near) * (0.16 + 1.1 * loud);         // a polished edge
      c += (hue + vec3f(0.3)) * smoothstep(0.075, 0.05, abs(f.x + 0.30 + f.y * 0.10)) * smoothstep(0.42, 0.36, abs(f.y)) * (0.03 + 0.30 * loud * loud);   // and the light along it
      c = c * (1.0 - 0.35 * smoothstep(120.0, 300.0, r));
      c = c * slab * smoothstep(9.0, 46.0, r);
      c += vec3f(0.35, 0.80, 1.0) * (exp(-r / 9.0) * 1.7 + exp(-r / 30.0) * 0.5) * (0.4 + 0.7 * u.level + 0.6 * u.beat);
      return done(p, c * 1.15);
    }`, { ...lights, uniforms: { on: 1, words: 0, flow: 0, spin: 0, row: 0, art: song.hasCover ? 1 : 0 }, textures: { past: pastMap, cover: kit.cover } });
  const views = [whirl, crystal, deep], shown = views.map((_, i) => (i === memo.view % VIEWS.length ? 1 : 0));

  // ---- the status strip, in the same glass
  kit.shade(back, FORM + `
    fn paint(p0: vec2f, uv: vec2f) -> vec4f {
      let p = p0 + ${v2(GLASS.x, GLASS.split - 16)}; let y = p.y - ${n(GLASS.split)};
      var c = mix(vec3f(0.050, 0.170, 0.300), vec3f(0.012, 0.055, 0.115), smoothstep(0.0, -30.0, y));
      c = mix(c, vec3f(0.24, 0.58, 0.82), (1.0 - smoothstep(0.5, 0.9, abs(y + 1.5))) * 0.55 * smoothstep(262.0, 120.0, abs(p0.x)));
      let mark = abs(p.x + 265.5); let at = smoothstep(-5.0, -9.0, y) * smoothstep(-25.0, -21.0, y);
      c = mix(c, vec3f(0.0, 0.02, 0.05), (1.0 - smoothstep(0.4, 0.9, mark)) * at); c = mix(c, vec3f(0.25, 0.45, 0.62), (1.0 - smoothstep(0.4, 0.9, abs(mark - 1.0))) * at * 0.5 * step(-265.5, p.x));
      return vec4f(c, inside(glass(p)) * step(y, 0.0));
    }`, { w: GLASS.w + 8, h: 44, x: GLASS.x, y: GLASS.split - 16 });

  // ================================================================ words over the light
  const words = kit.layer(), hasWords = song.lines.length > 0, japanese = song.lines.some((l) => kana.test(l.text));
  const LINE = { x: VIEW.x, y: -30, max: 470 }, script = { font: japanese ? "gothic" : "tahoma", weight: japanese ? 600 : 700, outline: 2.2, outlineColor: "#010914", glow: 0.85, glowColor: "#010914" };
  // One row, or two about as long as each other; what is longer still gets smaller letters, never a third row.
  const wide = (text) => { const w = measure(text, 26, true) + [...text].length * 0.6; return w < LINE.max * 1.15 ? w + 40 : Math.max(LINE.max, w * 0.56); };
  const sung = {
    ...script, size: 26, spacing: 0.02, color: "#f4faff", sungColor: WARM, max: LINE.max, lineHeight: 1.2, lead: 0.4, tail: 0.3, hold: 5,
    place(text) { const k = Math.min(1, LINE.max / text.w); text.scale.setScalar(k); text.position.set(LINE.x, LINE.y + Math.max(0, (text.h * k - 26) / 2), 0); },
  };
  let coming = null;
  /** the kit reads `sung` when it makes a line, so its width is set for the line that is about to be made */
  const ready = (t) => { let l = null; for (const x of song.lines) { if (x.start - sung.lead > t) break; l = x; } if (l && l !== coming) { coming = l; sung.max = wide(l.text); } };
  kit.lyrics(words, sung, (c, s) => { // the old line is gone before the new one stands there
    const next = song.lines[s.line.i + 1], b = Math.max(kit.clamp(s.leave * 2.4), next ? kit.clamp((s.m.t - next.start + 0.24) / 0.12) : 0), a = kit.ease.out((s.age + 0.11) / 0.24);
    c.alpha = a * (1 - b); c.y = (a - 1) * 14 + b * 10;
  });
  const after = kit.text(words, " ", { ...script, size: 15, color: "#b7d6ee", outline: 1.6, x: LINE.x, y: -63 });
  let afterOf = null, afterIn = 0;

  // the front of the glass: the rim's shadow on it, and the window it mirrors
  const pane = kit.layer();
  kit.shade(pane, FORM + `
    fn paint(p0: vec2f, uv: vec2f) -> vec4f {
      let p = p0 + ${v2(GLASS.x, GLASS.y)}; let d = glass(p); let up = glass(p + vec2f(-1.5, 5.0));
      var o = vec4f(0.0, 0.01, 0.03, 0.75 * smoothstep(-9.0, 1.0, up) + 0.25 * smoothstep(-3.0, 0.0, d));
      let arc = length(p - vec2f(-300.0, 760.0)) - 664.0;                                   // the lower edge of the reflection
      let light = inside(arc) * inside(d + 4.0) * (0.005 + 0.026 * pow(smoothstep(70.0, 190.0, p.y), 1.4)) * smoothstep(120.0, -260.0, p.x + (190.0 - p.y) * 0.6);
      o = over(o, vec4f(0.80, 0.92, 1.0, light));
      let low = (1.0 - smoothstep(0.4, 1.3, abs(d + 2.4))) * smoothstep(0.0, -120.0, p0.y);
      o = over(o, vec4f(0.45, 0.80, 1.0, low * 0.30));
      return vec4f(o.rgb, o.a * inside(d));
    }`, { w: GLASS.w + 4, h: GLASS.h + 14, x: GLASS.x, y: GLASS.y });
  let said = "", saidFor = 0;
  const toast = kit.canvas(160, 20, (g) => print(g, said, 0, 15, { px: 13, bold: true, color: "#eaf6ff" })), toastAt = kit.picture(pane, toast, { w: 160, h: 20, x: -294, y: 160, alpha: 0 });

  // ================================================================ the panel
  kit.shade(front, FORM + `
    fn paint(p0: vec2f, uv: vec2f) -> vec4f {
      let p = p0 + ${v2(PANEL.x, PANEL.y)}; let d = panel(p);
      var c = mix(vec3f(0.016, 0.062, 0.128), vec3f(0.050, 0.150, 0.270), smoothstep(-140.0, 190.0, p.y));
      c = c * (1.0 - 0.7 * smoothstep(-8.0, 0.5, panel(p + vec2f(-1.5, 5.0))));
      c += vec3f(0.10, 0.26, 0.40) * (1.0 - smoothstep(0.3, 1.2, abs(d + 1.4))) * smoothstep(0.0, -150.0, p0.y);
      return vec4f(c, inside(d));
    }`, { w: PANEL.w + 4, h: PANEL.h + 4, x: PANEL.x, y: PANEL.y });
  const page = { list: new THREE.Group(), eq: new THREE.Group() };
  front.add(page.list, page.eq);

  // ---- what plays: its cover in a frame, its names
  const quaver = kit.canvas(84, 84, (g) => { // for a song without a cover, and for no song
    g.translate(42, 42); g.fillStyle = "#fff";
    g.fillRect(-10, -18, 4, 32); g.fillRect(14, -22, 4, 32); g.beginPath(); g.moveTo(-10, -18); g.lineTo(18, -24); g.lineTo(18, -15); g.lineTo(-10, -9); g.closePath(); g.fill();
    for (const [x, y] of [[-13, 15], [11, 11]]) { g.save(); g.translate(x, y); g.rotate(-0.35); g.beginPath(); g.ellipse(0, 0, 7.4, 5.4, 0, 0, 7); g.fill(); g.restore(); }
  });
  kit.shade(page.list, `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let d = max(abs(p.x), abs(p.y)) - 42.0; let at = clamp(p / 84.0 + 0.5, vec2f(0.0), vec2f(1.0)); let e = 1.0 / 84.0;
      var c = mix(vec3f(0.0, 0.02, 0.05), vec3f(0.30, 0.52, 0.70), step(0.0, -p.y + p.x) * 0.55 * step(1.0, d));
      var a = tex.cover(at, 2.0).rgb;
      // dark glass with a sign cut into it: its upper edge in the shade, its lower one in the light
      var g = mix(vec3f(0.012, 0.060, 0.120), vec3f(0.055, 0.170, 0.290), smoothstep(-42.0, 42.0, p.y + p.x * 0.25));
      let sign = tex.quaver(at).a; let shade = tex.quaver(at + vec2f(-e, 1.6 * e)).a; let light = tex.quaver(at + vec2f(e * 0.6, e)).a;
      g = mix(g, vec3f(0.36, 0.62, 0.82), tex.quaver(at + vec2f(-0.4 * e, e)).a * 0.55); g = mix(g, mix(vec3f(0.0, 0.018, 0.045), vec3f(0.03, 0.12, 0.21), shade), sign * (0.55 + 0.45 * light));
      a = mix(g, a, u.art);
      let gloss = inside(length(p - vec2f(-60.0, 150.0)) - 150.0) * (0.08 + 0.18 * smoothstep(-10.0, 42.0, p.y)) * mix(0.55, 1.0, u.art);
      c = mix(c, mix(a, vec3f(1.0), gloss), step(d, 0.0));
      c = mix(c, vec3f(1.0), 0.35 * step(d, 0.0) * step(41.0, p.y) * mix(0.5, 1.0, u.art));
      return vec4f(c, step(d, 2.0));
    }`, { w: 90, h: 90, x: 190, y: 136, uniforms: { art: song.hasCover ? 1 : 0 }, textures: { cover: kit.cover, quaver } });
  const name = kit.canvas(162, 84, (g) => {
    if (!song.title) { print(g, "No song", 0, 16, { px: 14, bold: true, max: 158 }); print(g, "Bring your music here", 0, 34, { px: 12, color: "#9cc3e0", max: 158 }); return; }
    g.font = face(song.title, 14, true);
    const two = rows(g, song.title, 158);
    two.forEach((s, i) => print(g, s, 0, 15 + i * 18, { px: 14, bold: true, color: "#ffffff", max: 158 }));
    let y = 15 + two.length * 18;
    print(g, song.artist, 0, y, { px: 12, color: "#a9d0ec", max: 158 });
    if (song.album && two.length < 2) print(g, song.album, 0, (y += 17), { px: 12, color: "#7da5c4", max: 158 });
    print(g, deck.source !== "here" ? `from ${deck.source}` : `${deck.at + 1} of ${deck.list.length}`, 0, 80, { px: 11, color: "#7da5c4" });
  });
  const flatText = (map, w, h, x, y, parent) => kit.shade(parent, `fn paint(p: vec2f, uv: vec2f) -> vec4f { return tex.map(uv); }`, { w, h, x, y, textures: { map } });
  flatText(name, 162, 84, 323, 136, page.list);

  // ---- the list. The canvas holds one row more than fits, from the first visible row on.
  const LH = LIST.row * LIST.n, tall = LH + LIST.row;
  let first = 0;
  const sheet = kit.canvas(LIST.w, tall, (g) => {
    for (let i = 0; i <= LIST.n; i++) {
      const s = deck.list[first + i];
      if (!s) break;
      const y = i * LIST.row + 15, on = first + i === deck.at, time = s.duration ? kit.time(s.duration) : "";
      print(g, time, LIST.w - 12, y, { px: 11, color: on ? "#ffffff" : "#8db6d5", align: "right" });
      const room = LIST.w - 16 - 50, w = print(g, s.title, 16, y, { px: 12.5, bold: on, color: on ? "#ffffff" : "#dcedfb", max: room });
      if (room - w > 34) print(g, s.artist, 16 + w + 8, y, { px: 11, color: on ? "#c5e4fa" : "#7299b8", max: room - w - 8 });
      if (s.themed) { // a gem: this song has a theme
        g.save(); g.translate(8, i * LIST.row + 10.5); g.rotate(Math.PI / 4);
        g.fillStyle = "#c9780c"; g.fillRect(-3, -3, 6, 6); g.fillStyle = "#ffc65c"; g.fillRect(-3, -3, 5, 5); g.fillStyle = "#fff3cf"; g.fillRect(-3, -3, 2, 2);
        g.restore();
      }
    }
  });
  const list = kit.shade(page.list, `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let y = ${n(LH / 2)} - p.y; let r = (y + u.off) / ${n(LIST.row)}; let i = floor(r); let f = fract(r) * ${n(LIST.row)};
      let x = abs(p.x) - ${n(LIST.w / 2)};
      var c = vec4f(0.0, 0.02, 0.05, 0.42);
      let rule = clamp(1.0 - (i - u.count) / 3.6, 0.0, 1.0);
      c = over(c, vec4f(0.16, 0.34, 0.50, 0.55 * rule * step(f, 1.0) * step(0.5, r)));                        // a cut, and the light on its lower edge
      c = over(c, vec4f(0.0, 0.0, 0.02, 0.6 * rule * step(${n(LIST.row - 1)}, f)));
      c = over(c, vec4f(0.22, 0.60, 0.90, 0.22 * (1.0 + u.held) * step(abs(i - u.over), 0.5)));
      // the one that plays: a bar of blue gel
      let k = 1.0 - f / ${n(LIST.row)};
      var bar = mix(vec3f(0.02, 0.28, 0.66), vec3f(0.06, 0.42, 0.86), k); bar = mix(bar, vec3f(0.45, 0.76, 1.0), smoothstep(0.52, 0.56, k) * (0.18 + 0.5 * (k - 0.5)));
      bar = mix(bar, vec3f(0.62, 0.88, 1.0), step(f, 1.0) * 0.7); bar = mix(bar, vec3f(0.0, 0.10, 0.32), step(${n(LIST.row - 1)}, f));
      bar += vec3f(0.05, 0.10, 0.10) * (1.0 - 2.0 * u.held) * step(abs(i - u.over), 0.5);
      c = over(c, vec4f(bar, step(abs(i - u.at), 0.5)));
      c = over(c, tex.map(vec2f(uv.x, 1.0 - (y + u.off) / ${n(tall)})));
      // where in the list we are
      let thumb = max(abs(p.x - ${n(LIST.w / 2 - 4)}) - 1.0, abs(y - u.thumb.x) - u.thumb.y);
      c = over(c, vec4f(0.30, 0.62, 0.86, step(thumb, 0.0) * u.thumb.z));
      return vec4f(c.rgb, c.a * step(x, 0.0));
    }`, { w: LIST.w, h: LH, x: LIST.x, y: LIST.top - LH / 2, uniforms: { off: 0, at: -9, over: -9, held: 0, count: 99, thumb: [0, 0, 0] }, textures: { map: sheet } });

  // ---- the equaliser
  const marks = kit.canvas(254, 16, (g) => HZ.forEach((s, i) => print(g, s, EQ.x - 146 + i * EQ.step, 12, { px: 10, color: "#9cc3e0", align: "center" })));
  flatText(marks, 254, 16, 273, -84, page.eq);
  const state = kit.canvas(220, 22, (g) => {
    print(g, deck.source !== "here" ? "At rest" : deck.eqOn ? "On" : "Off", 0, 16, { px: 13, bold: true, color: deck.eqOn && deck.source === "here" ? "#ffffff" : "#9cc3e0" });
    if (deck.source !== "here") print(g, `the sound is in ${deck.source}`, 58, 16, { px: 11, color: "#7da5c4", max: 150 });
  });
  flatText(state, 220, 22, 288, 166, page.eq);
  const EQH = EQ.high - EQ.low;
  const faders = kit.shade(page.eq, SILVER + `
    fn on(d: f32, px: f32) -> f32 { return clamp(0.5 - d / px, 0.0, 1.0); }
    fn level(i: i32) -> f32 { let k = clamp(i, 0, 9); if (k < 4) { return u.a[k]; } if (k < 8) { return u.b[k - 4]; } return u.c[k - 8]; }
    fn curve(x: f32) -> f32 {
      let i = i32(floor(x)); let f = x - floor(x); let a = level(i - 1); let b = level(i); let c = level(i + 1); let d = level(i + 2);
      return b + 0.5 * f * (c - a + f * (2.0 * a - 5.0 * b + 4.0 * c - d + f * (3.0 * (b - c) + d - a)));
    }
    fn paint(p0: vec2f, uv: vec2f) -> vec4f {
      let p = p0 + vec2f(273.0, 36.0); let px = fwidth(p.x);
      let x = (p.x - ${n(EQ.x)}) / ${n(EQ.step)}; let live = mix(0.35, 1.0, u.on);
      var o = vec4f(0.0);
      // the little glass above: the curve they make, over the sound
      let w = sdBox(p - vec2f(273.0, 121.0), vec2f(125.0, 28.0), 6.0);
      o = over(o, vec4f(mix(vec3f(0.30, 0.55, 0.75), vec3f(0.0, 0.02, 0.05), smoothstep(90.0, 130.0, p.y)), 0.8 * inside(w - 1.2)));
      var g = mix(vec3f(0.0, 0.03, 0.07), vec3f(0.01, 0.07, 0.14), smoothstep(150.0, 92.0, p.y));
      g += vec3f(0.05, 0.16, 0.26) * (1.0 - smoothstep(0.4, 0.9, abs(p.y - 121.0)));
      let bx = (p.x - 149.0) / 8.0; let cell = fract(bx) * 8.0; let loud = tex.bands(vec2f((clamp(floor(bx), 0.0, 30.0) + 0.5) / 31.0, 0.5)).x;
      g = mix(g, mix(vec3f(0.02, 0.20, 0.42), vec3f(0.05, 0.38, 0.62), smoothstep(95.0, 140.0, p.y)), on(p.y - 95.0 - 46.0 * loud, px) * step(1.0, cell) * step(cell, 7.0) * step(0.0, bx) * step(bx, 31.0) * mix(0.35, 0.8, u.on));
      let y = 121.0 + 22.0 * curve(x) * u.on; let slope = 22.0 * (curve(x + 0.04) - curve(x - 0.04)) / 0.08 / ${n(EQ.step)} * u.on;
      let e = abs(p.y - y) / sqrt(1.0 + slope * slope);
      g += vec3f(0.35, 0.88, 1.0) * live * ((1.0 - smoothstep(0.6, 0.6 + px, e)) + 0.35 / (1.0 + e * e * 0.12));
      g = mix(g, vec3f(0.75, 0.90, 1.0), 0.07 * on(128.0 + (p.x - 273.0) * 0.03 - p.y, px));
      o = over(o, vec4f(min(g, vec3f(1.0)), inside(w)));
      // ten slots with pearls in them
      let i = clamp(round(x), 0.0, 9.0); let q = vec2f(p.x - ${n(EQ.x)} - i * ${n(EQ.step)}, p.y); let v = level(i32(i)); let at = mix(${n(EQ.low)}, ${n(EQ.high)}, v * 0.5 + 0.5);
      let tick = fract((q.y - 0.5 - ${n(EQ.low)}) / ${n(EQH / 8)} + 0.5) - 0.5; let main = step(abs(q.y - ${n((EQ.low + EQ.high) / 2)}), 4.0);
      o = over(o, vec4f(0.35, 0.58, 0.76, (0.35 + 0.5 * main) * step(abs(tick) * ${n(EQH / 8)}, 0.5) * step(5.0, abs(q.x)) * step(abs(q.x), 9.0) * step(${n(EQ.low - 1)}, q.y) * step(q.y, ${n(EQ.high + 1)})));
      let s = sdBox(q - vec2f(0.0, ${n((EQ.low + EQ.high) / 2)}), vec2f(2.6, ${n(EQH / 2 + 4)}), 2.6);
      o = over(o, vec4f(mix(vec3f(0.0, 0.02, 0.05), vec3f(0.40, 0.64, 0.82), smoothstep(-1.0, 3.2, q.x)), 0.85 * on(s - 1.0, px)));
      let zero = ${n((EQ.low + EQ.high) / 2)}; let part = step(min(at, zero), q.y) * step(q.y, max(at, zero));
      o = over(o, vec4f(mix(vec3f(0.0, 0.025, 0.06), mix(vec3f(0.04, 0.42, 0.90), vec3f(0.50, 0.95, 1.0), exp(-pow((q.x + 0.7) / 1.3, 2.0))) * live, part), on(s, px)));
      let k = length(q - vec2f(0.0, at)) ; let hot = step(abs(i - u.over), 0.5);
      o = over(o, vec4f(0.0, 0.0, 0.02, 0.55 * (1.0 - smoothstep(5.0, 11.0, length(q - vec2f(1.0, at - 3.0))))));
      let m = (q - vec2f(0.0, at)) / 8.0;
      var c = mix(vec3f(0.42, 0.55, 0.70), vec3f(0.97, 0.98, 1.0), smoothstep(-0.9, 0.55, m.y * 0.9 - m.x * 0.4)); c = mix(c, vec3f(1.0), exp(-dot(m - vec2f(-0.3, 0.38), m - vec2f(-0.3, 0.38)) * 14.0));
      c = mix(c, c * vec3f(0.62, 0.92, 1.10), smoothstep(0.55, 1.0, k / 8.0) * 0.8) * mix(0.72, 1.0, u.on) + vec3f(0.06, 0.12, 0.14) * hot;
      return over(o, vec4f(c, on(k - 8.0, px)));
    }`, { w: 262, h: 244, x: 273, y: 36, uniforms: { a: [0, 0, 0, 0], b: [0, 0, 0, 0], c: [0, 0], on: 1, over: -9 }, textures: { bands: kit.bands } });

  // ================================================================ buttons
  const live = [];                                                          // what follows the pointer, every frame
  const feel = (name) => { const s = { hover: 0, press: 0 }; return (m) => { s.hover = kit.follow(s.hover, m.hover === name || m.press === name ? 1 : 0, 0.07, m.dt); s.press = kit.follow(s.press, m.press === name ? 1 : 0, 0.035, m.dt); return s; }; };

  // ---- round ones. `gel`: dark glass with a sign that lights up (what can be on), else polished silver (what acts at once)
  const ROUND = SILVER + `
    fn plate(p: vec2f) -> f32 { return -smin(-(length(p) - u.r), -(u.nest.z - length(p - u.nest.xy)), 5.0); }
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let px = fwidth(p.x); let d = plate(p); let g = vec2f(plate(p + vec2f(0.6, 0.0)) - plate(p - vec2f(0.6, 0.0)), plate(p + vec2f(0.0, 0.6)) - plate(p - vec2f(0.0, 0.6))) / 1.2; let o = g / max(length(g), 0.3);
      // the well it sits in: dark above, light below
      var c = vec4f(mix(vec3f(0.42, 0.74, 1.0), vec3f(0.0, 0.02, 0.07), smoothstep(-0.55, 0.35, o.y - o.x * 0.4)), 0.85 * inside(d - 1.8));
      let bev = clamp(1.0 + (d + 1.0) / (u.r * 0.34), 0.0, 1.0); let m = o * bev * bev * 0.95 * (1.0 - 0.3 * u.press) + p / u.r * 0.22 * (1.0 - 1.7 * u.press);
      var s = silver(m); let y = m.y * 0.92 - m.x * 0.4;
      s = mix(s, mix(vec3f(0.60, 0.69, 0.80), vec3f(0.95, 0.975, 1.0), smoothstep(-0.32, 0.30, y)), 1.0 - bev * bev);
      s = s * (1.0 - 0.16 * u.press) + vec3f(0.05, 0.08, 0.10) * u.hover * (1.0 - u.press);
      var b = mix(vec3f(0.02, 0.10, 0.24), vec3f(0.06, 0.32, 0.62), smoothstep(0.2, -0.9, p.y / u.r));
      b = mix(b, vec3f(0.62, 0.84, 1.0), 0.26 * inside(length((p - vec2f(0.0, u.r * 0.62)) / vec2f(1.0, 0.72)) - u.r * 0.78) * smoothstep(-0.1, 1.0, p.y / u.r) * (1.0 - 0.5 * u.press));
      let fine = smoothstep(0.9, 0.55, px);                                        // the rim is a bead where there are dots enough to show one
      b = mix(b, silver(o * mix(0.62, mix(-0.7, 1.0, clamp((d + 2.0) / 1.8, 0.0, 1.0)), fine)) * mix(0.90, 1.0, fine), clamp(0.5 + (d + 1.9) / px, 0.0, 1.0)) + vec3f(0.02, 0.10, 0.16) * u.hover;
      s = mix(s, b, u.gel);
      let at = (p + vec2f(0.0, u.press)) / (2.0 * u.r) + 0.5; let one = 0.5 / u.r;
      let sign = tex.sign(at).a; let light = tex.sign(at + vec2f(-one * 0.4, one)).a;
      s = mix(s, vec3f(1.0), light * 0.75 * (1.0 - u.gel));
      let ink = mix(mix(vec3f(0.03, 0.17, 0.38), vec3f(0.0, 0.36, 0.72), u.hover), mix(mix(vec3f(0.74, 0.90, 1.0), vec3f(1.0), u.hover), vec3f(1.0, 0.77, 0.31), u.lit), u.gel);
      s = mix(s, ink, sign);
      return over(c, vec4f(s, inside(d)));
    }`;
  const buttons = [];
  /** `sign(g, r)` draws its sign in white around the middle */
  const round = (parent, { x, y, r, act, name = act, gel = 0, nest = [0, 0, -999], sign, lit }) => {
    const art = kit.canvas(r * 2, r * 2, (g) => { g.translate(r, r); g.fillStyle = g.strokeStyle = "#fff"; g.lineJoin = "miter"; g.lineCap = "butt"; sign(g, r); });
    const s = kit.shade(parent, ROUND, { w: r * 2 + 8, h: r * 2 + 8, x, y, uniforms: { r, nest, gel, hover: 0, press: 0, lit: 0 }, textures: { sign: art } }), f = feel(name);
    let on = 0;
    live.push((m) => { const k = f(m); on = kit.follow(on, lit?.() ? 1 : 0, 0.08, m.dt); s.set({ hover: k.hover, press: k.press, lit: on }); });
    buttons.push({ x, y, r, do: act, name: typeof act === "string" ? undefined : name });
    return art;
  };
  const tri = (g, x, y, w, h) => { g.beginPath(); g.moveTo(x, y - h); g.lineTo(x + w, y); g.lineTo(x, y + h); g.closePath(); g.fill(); };
  const path = (g, ...p) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); };

  // ---- pills with words on them
  const PILL = `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let b = vec2f(u.wide, 10.0); let d = sdBox(p, b, 10.0); let y = p.y / 10.0;
      var o = vec4f(mix(vec3f(0.42, 0.70, 0.92), vec3f(0.0, 0.01, 0.04), smoothstep(-0.8, 0.4, y)), 0.7 * inside(d - 1.3));
      var c = mix(u.deep, u.tone, smoothstep(0.7, -1.0, y)); 
      c = mix(c, u.shine, 0.75 * inside(sdBox(p - vec2f(0.0, 4.6), vec2f(u.wide - 3.0, 4.6), 4.6)) * smoothstep(-0.5, 1.0, y) * (1.0 - 0.6 * u.press));
      c = mix(c, u.deep * 0.45, smoothstep(-1.6, -0.2, d) * (0.65 + 0.3 * y));
      c = c * (1.0 + 0.16 * u.hover - 0.22 * u.press);
      o = over(o, vec4f(c, inside(d)));
      let at = uv + vec2f(0.0, u.press / 26.0);
      let under = tex.label(at + vec2f(0.0, u.edge / 26.0)); 
      o = over(o, vec4f(mix(vec3f(0.0, 0.04, 0.12), vec3f(1.0, 0.94, 0.80), step(0.0, u.edge)), under.a * 0.5 * inside(d)));
      return over(o, tex.label(at));
    }`;
  const TONES = {
    blue: { deep: "#0a3a86", tone: "#2f9bea", shine: "#d5efff", ink: "#ffffff", edge: -1 },
    warm: { deep: "#c06a06", tone: "#ffc552", shine: "#fff3d2", ink: "#3a1d00", edge: 1 },
  };
  const pill = (parent, { x, y, w, act, name = act, tone, label }) => {
    const t = TONES[tone], art = kit.canvas(140, 26, (g) => { const s = label(); if (s) print(g, s, 70, 17, { px: 12, bold: true, color: t.ink, align: "center", max: 124 }); });
    const s = kit.shade(parent, PILL, { w: 140, h: 26, x, y, uniforms: { wide: w / 2, deep: t.deep, tone: t.tone, shine: t.shine, edge: t.edge, hover: 0, press: 0 }, textures: { label: art } }), f = feel(name);
    live.push((m) => { const k = f(m); s.set({ hover: k.hover, press: k.press }); });
    return { art, s };
  };

  // ---- the strip's own: another light, the time, the offer
  round(front, {
    x: -374, y: -94, r: 12, act: () => { memo.view = (memo.view + 1) % VIEWS.length; said = VIEWS[memo.view]; saidFor = 2.4; toast.redraw(); }, name: "view", gel: 1,
    sign: (g) => { for (const [x, h] of [[-7, 2], [-3, 5], [1, 3], [5, 4]]) g.fillRect(x, -h, 2, h * 2); },
  });
  let second = "";
  const clock = kit.canvas(86, 24, (g) => { const w = print(g, second, 0, 17, { px: 14, bold: true, color: "#7fe2ff" }); if (song.duration) print(g, "/ " + kit.time(song.duration), w + 5, 17, { px: 11, color: "#7fb0d0" }); });
  flatText(clock, 86, 24, -311, -94, front);
  const ask = { text: "", action: "", w: 0, room: 0 };
  const span = () => { const all = deck.list.reduce((a, s) => a + (s.duration || 0), 0) / 60, h = Math.floor(all / 60); return h ? `${h} h ${Math.floor(all % 60)} min` : `${Math.round(all)} min`; };
  const notice = kit.canvas(362, 28, (g) => {
    const o = deck.offer;
    if (!o) { // at rest it says what goes on
      const w = print(g, !song.title ? "Ready" : memo.playing ? "Playing" : "Paused", 0, 18, { px: 12.5, color: "#a9d0ec" });
      if (song.title) print(g, deck.source !== "here" ? `in ${deck.source}` : `${deck.list.length} ${deck.list.length === 1 ? "song" : "songs"}, ${span()}`, w + (deck.source !== "here" ? 4 : 10), 18, { px: 12.5, color: "#6b9abd" });
      return;
    }
    g.font = face(o.text, 12.5, false);
    if (g.measureText(o.text).width <= ask.room) { print(g, o.text, 0, 18, { px: 12.5, color: "#eef8ff" }); return; }
    g.font = face(o.text, 11, false);
    rows(g, o.text, ask.room).forEach((r, i) => print(g, r, 0, 12 + i * 13, { px: 11, color: "#eef8ff", max: ask.room }));
  });
  flatText(notice, 362, 28, -75, -94, front);
  const offer = pill(front, { x: 0, y: -94, w: 72, act: "offer", tone: "warm", label: () => deck.offer?.action });
  const gauge = kit.shade(front, `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let d = sdBox(p, vec2f(36.0, 4.0), 4.0);
      var o = vec4f(mix(vec3f(0.35, 0.62, 0.82), vec3f(0.0, 0.01, 0.03), smoothstep(-3.0, 3.0, p.y)), 0.8 * inside(d - 1.0));
      let on = step(p.x, -36.0 + 72.0 * u.k); let sweep = exp(-pow((fract(u.now * 0.45) * 110.0 - 55.0 - p.x) / 9.0, 2.0));
      var c = mix(vec3f(0.0, 0.03, 0.07), mix(vec3f(0.90, 0.48, 0.04), vec3f(1.0, 0.84, 0.44), smoothstep(-3.0, 2.0, p.y)) + 0.25 * sweep, on);
      return over(o, vec4f(min(c, vec3f(1.0)), inside(d)));
    }`, { w: 80, h: 14, y: -94, uniforms: { k: 0 } });

  // ================================================================ the transport
  // ---- the line of the song: a groove on a wide arc, light in it, a pearl on it
  const seek = kit.shade(front, `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let c0 = vec2f(0.0, ${n(SEEK.r)}); let w = p - c0;
      let q = vec2f(atan2(w.x, -w.y) * ${n(SEEK.r)}, ${n(SEEK.r)} - length(w)); let reach = ${n(SEEK.half)};
      let d = sdBox(q, vec2f(reach + 5.0, 4.6), 4.6); let at = -reach + 2.0 * reach * u.k;
      var o = vec4f(0.12, 0.66, 1.0, 0.42 * exp(-max(d, 0.0) / 3.4) * smoothstep(at + 3.0, at - 6.0, q.x) * u.lit);
      o = over(o, vec4f(mix(vec3f(0.55, 0.82, 1.0), vec3f(0.0, 0.02, 0.07), smoothstep(-3.0, 3.0, q.y)), 0.85 * inside(d - 1.4)));
      var c = mix(vec3f(0.015, 0.085, 0.17), vec3f(0.0, 0.015, 0.045), smoothstep(-4.0, 3.0, q.y));
      var f = mix(vec3f(0.0, 0.38, 0.84), vec3f(0.14, 0.80, 1.0), smoothstep(-reach, reach * 0.6, q.x)); f = f * (0.72 + 0.5 * smoothstep(4.0, -4.0, q.y));
      f = mix(f, vec3f(0.92, 1.0, 1.0), 0.75 * exp(-pow((q.y - 1.5) / 1.1, 2.0))); f = mix(f, vec3f(0.85, 1.0, 1.0), 0.5 * smoothstep(at - 40.0, at, q.x));
      c = mix(c, f, step(q.x, at) * u.lit);
      o = over(o, vec4f(c, inside(d)));
      // the pearl
      let r = 8.0 + 1.2 * u.hover; let m = (q - vec2f(at, 0.0)) / r; let k = length(m);
      o = over(o, vec4f(0.0, 0.02, 0.08, 0.6 * (1.0 - smoothstep(0.75, 1.5, length(m - vec2f(0.08, -0.30))))));
      o = over(o, vec4f(0.40, 0.88, 1.0, 0.65 * u.hover * (1.0 - smoothstep(1.0, 1.55, k))));
      let y = m.y * 0.9 - m.x * 0.42;
      var s = mix(vec3f(0.46, 0.60, 0.74), vec3f(0.96, 0.975, 0.985), smoothstep(-0.95, 0.35, y));
      s = mix(s, vec3f(1.0, 0.955, 0.88), 0.55 * exp(-dot(m - vec2f(0.30, -0.10), m - vec2f(0.30, -0.10)) * 5.0)); s = mix(s, vec3f(0.70, 0.93, 1.0), 0.55 * smoothstep(0.62, 0.96, k) * smoothstep(0.2, -0.8, y));
      s = mix(s, vec3f(1.0), exp(-dot(m - vec2f(-0.32, 0.40), m - vec2f(-0.32, 0.40)) * 16.0));
      s = s * (1.0 - 0.35 * smoothstep(0.86, 1.0, k));
      return over(o, vec4f(s, inside((k - 1.0) * r) * u.lit));
    }`, { w: 530, h: 48, x: SEEK.x, y: SEEK.y, uniforms: { k: 0, hover: 0, lit: 1 } }), seekFeel = feel("seek");

  // ---- the volume: a groove that swells
  const A = VOLUME.a, B = VOLUME.b, vx = (A[0] + B[0]) / 2, vy = (A[1] + B[1]) / 2;
  const volume = kit.shade(front, `
    fn paint(p0: vec2f, uv: vec2f) -> vec4f {
      let a = ${v2(A[0] - vx, A[1] - vy)}; let b = ${v2(B[0] - vx, B[1] - vy)}; let l = length(b - a); let e = (b - a) / l;
      let q = vec2f(dot(p0 - a, e), dot(p0 - a, vec2f(-e.y, e.x))); let t = clamp(q.x / l, -0.05, 1.05);
      let d = length(vec2f(q.x - clamp(q.x, 0.0, l), q.y)) - (1.6 + 5.6 * t); let at = l * u.k;
      var o = vec4f(0.12, 0.66, 1.0, 0.38 * exp(-max(d, 0.0) / 3.0) * smoothstep(at + 2.0, at - 6.0, q.x) * u.lit);
      o = over(o, vec4f(mix(vec3f(0.55, 0.82, 1.0), vec3f(0.0, 0.02, 0.07), smoothstep(-4.0, 4.0, q.y)), 0.85 * inside(d - 1.4)));
      var c = mix(vec3f(0.015, 0.085, 0.17), vec3f(0.0, 0.015, 0.045), smoothstep(-5.0, 4.0, q.y));
      let y = q.y / (1.6 + 5.6 * t);
      var f = mix(vec3f(0.02, 0.36, 0.88), vec3f(0.16, 0.80, 1.0), t) * (0.72 + 0.45 * smoothstep(1.0, -1.0, y)); f = mix(f, vec3f(0.93, 1.0, 1.0), 0.72 * exp(-pow((y - 0.40) / 0.26, 2.0)));
      f = mix(f, vec3f(0.24, 0.36, 0.48), 1.0 - u.lit);
      c = mix(c, f, step(q.x, at));
      o = over(o, vec4f(c, inside(d)));
      let r = 9.0 + u.hover; let m = (q - vec2f(at, 0.0)) / r; let k = length(m);
      o = over(o, vec4f(0.0, 0.02, 0.08, 0.6 * (1.0 - smoothstep(0.75, 1.5, length(m - vec2f(0.08, -0.30))))));
      o = over(o, vec4f(0.40, 0.88, 1.0, 0.65 * u.hover * (1.0 - smoothstep(1.0, 1.5, k))));
      let z = m.y * 0.9 - m.x * 0.42;
      var s = mix(vec3f(0.46, 0.60, 0.74), vec3f(0.96, 0.975, 0.985), smoothstep(-0.95, 0.35, z));
      s = mix(s, vec3f(1.0, 0.955, 0.88), 0.55 * exp(-dot(m - vec2f(0.30, -0.10), m - vec2f(0.30, -0.10)) * 5.0));
      s = mix(s, vec3f(1.0), exp(-dot(m - vec2f(-0.32, 0.40), m - vec2f(-0.32, 0.40)) * 16.0)) * (1.0 - 0.35 * smoothstep(0.86, 1.0, k));
      return over(o, vec4f(s, inside((k - 1.0) * r)));
    }`, { w: 144, h: 48, x: vx, y: vy, uniforms: { k: 1, hover: 0, lit: 1 } }), volumeFeel = feel("volume");

  // ---- the small ones beside the big one
  const at = (x, y) => ({ x: PLAY.x + x, y: PLAY.y + y }), nest = (x, y) => [-x, -y, PLAY.ring + 1.5];
  // (signs lie on whole px, so that they are sharp on every screen)
  round(front, { ...at(-64, 4), r: 26, act: "prev", nest: nest(-64, 4), sign: (g) => { g.translate(-4, 0); g.fillRect(-10, -7, 3, 14); g.scale(-1, 1); tri(g, -1, 0, 8, 7); tri(g, -9, 0, 8, 7); } });
  round(front, { ...at(64, 4), r: 26, act: "next", nest: nest(64, 4), sign: (g) => { g.translate(4, 0); g.fillRect(7, -7, 3, 14); tri(g, -9, 0, 8, 7); tri(g, -1, 0, 8, 7); } });
  round(front, { ...at(-108, 14), r: 16, act: "stop", sign: (g) => g.fillRect(-5, -5, 10, 10) });
  const speaker = round(front, { ...at(108, 14), r: 16, act: "mute", gel: 1, lit: () => deck.muted, sign: (g) => {
    g.fillRect(-10, -3, 4, 6); path(g, [-6, -3], [-1, -7], [-1, 7], [-6, 3]); g.closePath(); g.fill(); g.lineWidth = 2;
    if (deck.muted) { path(g, [2, -4], [9, 4]); g.stroke(); path(g, [9, -4], [2, 4]); g.stroke(); }
    else for (const r of [4, 8]) { g.beginPath(); g.arc(-1, 0, r, -0.9, 0.9); g.stroke(); }
  } });
  round(front, { ...at(-144, 26), r: 14, act: "shuffle", gel: 1, lit: () => deck.shuffle, sign: (g) => {
    g.translate(-1, 0); g.lineWidth = 2; g.lineJoin = "round"; path(g, [-9, -4], [-5, -4], [1, 4], [5, 4]); g.stroke(); path(g, [-9, 4], [-5, 4], [-3.2, 1.6]); g.stroke(); path(g, [-0.8, -1.6], [1, -4], [5, -4]); g.stroke(); tri(g, 5, -4, 5, 4); tri(g, 5, 4, 5, 4);
  } });
  const again = round(front, { ...at(-176, 36), r: 14, act: "repeat", gel: 1, lit: () => deck.repeat !== "off", sign: (g) => {
    const one = deck.repeat === "one";                                      // smaller arrows leave room for the figure
    for (const k of [1, -1]) { g.save(); g.scale(k, k); g.fillRect(-9, -6, one ? 13 : 10, 2); g.fillRect(-9, -6, 2, 7); if (one) tri(g, 4, -5, 4, 3); else tri(g, 1, -5, 6, 4); g.restore(); }
    if (one) { g.fillRect(-1, -3, 2, 6); g.fillRect(-2, -3, 1, 2); }
  } });

  // ---- the big one: a ring of silver, a ring of light, a dome of blue gel
  const big = [false, true].map((playing) => kit.canvas(80, 80, (g) => {
    g.translate(40, 40); g.fillStyle = "#fff"; g.beginPath();
    if (playing) { g.roundRect(-13, -15, 9.5, 30, 1.6); g.roundRect(3.5, -15, 9.5, 30, 1.6); }
    else { g.moveTo(-9.6, -15.2); g.quadraticCurveTo(-9.6, -17.6, -7.4, -16.4); g.lineTo(17.6, -1.4); g.quadraticCurveTo(19.8, 0, 17.6, 1.4); g.lineTo(-7.4, 16.4); g.quadraticCurveTo(-9.6, 17.6, -9.6, 15.2); g.closePath(); }
    g.fill();
  }));
  const play = kit.shade(front, SILVER + `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let l = length(p); let o = p / max(l, 0.01); let R = ${n(PLAY.ring)};
      var c = vec4f(0.0, 0.02, 0.09, 0.62 * (1.0 - smoothstep(R - 6.0, R + 9.0, length(p - vec2f(1.0, -4.0)))));     // it throws a shadow
      // silver, turned like a ring
      let t = clamp((l - 44.4) / (R - 44.4), 0.0, 1.0);
      c = over(c, vec4f(silver(o * mix(-0.95, 1.0, t)) * (1.0 - 0.4 * smoothstep(0.9, 1.0, t)), inside(l - R)));
      // light in the groove, and what it throws on the silver
      let lamp = u.glow * (0.80 + 0.20 * sin(atan2(p.y, p.x) * 2.0 - u.now * 0.9));
      c = over(c, vec4f(0.30, 0.90, 1.0, 0.75 * lamp * exp(-max(l - 44.4, 0.0) / 1.7) * inside(l - R)));
      var g = mix(vec3f(0.01, 0.12, 0.26), vec3f(0.22, 0.86, 1.0), smoothstep(0.0, 0.7, lamp)); g = mix(g, vec3f(0.92, 1.0, 1.0), smoothstep(0.55, 1.0, lamp) * exp(-pow((l - 42.6) / 1.0, 2.0)));
      c = over(c, vec4f(g, inside(l - 44.4)));
      // the dome
      let r = 40.5 - 0.8 * u.press; let q = p / r; let k = length(q); let y = q.y;
      var b = mix(vec3f(0.010, 0.170, 0.500), vec3f(0.030, 0.460, 0.920), smoothstep(0.70, -0.45, y));
      let low = length((q - vec2f(0.0, -1.0)) / vec2f(1.15, 0.92));
      b = mix(b, vec3f(0.36, 0.95, 1.0), smoothstep(1.0, 0.05, low) * (0.85 + 0.15 * u.hover));                      // the light gathers at its foot
      b = b * (1.0 - 0.60 * smoothstep(0.78, 1.0, k) * smoothstep(-0.9, 0.2, y));
      b = b * (1.0 + 0.20 * u.hover - 0.24 * u.press);
      // the window in the dome
      let cap = max(length((q - vec2f(0.0, 0.33)) / vec2f(0.86, 0.60)) - 1.0, -(length(q - vec2f(0.0, -1.70)) - 1.74)) * 22.0;
      b = 1.0 - (1.0 - min(b, vec3f(1.0))) * (1.0 - vec3f(0.78, 0.92, 0.97) * inside(cap) * (0.20 + 0.74 * smoothstep(-0.05, 0.86, y)) * (1.0 - 0.35 * u.press));
      // the sign, let into it
      let at = (p + vec2f(0.0, 1.0 * u.press)) / 80.0 + 0.5; let sh = max(tex.go(at + vec2f(-0.012, 0.022)).a * (1.0 - u.playing), tex.wait(at + vec2f(-0.012, 0.022)).a * u.playing);
      let sign = tex.go(at).a * (1.0 - u.playing) + tex.wait(at).a * u.playing;
      b = mix(b, vec3f(0.0, 0.08, 0.28), sh * 0.60);
      b = mix(b, mix(vec3f(0.74, 0.92, 1.0), vec3f(1.0), smoothstep(-0.42, 0.05, y)), sign);
      b = mix(b, vec3f(0.70, 0.96, 1.0), (1.0 - smoothstep(0.4, 1.2, abs(l - r + 1.4))) * (0.22 + 0.55 * smoothstep(0.1, -0.9, y)));
      c = over(c, vec4f(b, inside(l - r)));
      return c;
    }`, { w: 128, h: 128, x: PLAY.x, y: PLAY.y, uniforms: { hover: 0, press: 0, glow: 0.5, playing: 0 }, textures: { go: big[0], wait: big[1] } }), playFeel = feel("play");

  // ---- on the shoulder: the window's own
  round(front, { x: 314, y: 224, r: 12, act: "pin", gel: 1, lit: () => deck.pinned, sign: (g) => { g.fillRect(-3, -7, 6, 2); g.fillRect(-2, -5, 4, 4); g.fillRect(-5, -1, 10, 2); g.fillRect(-1, 1, 2, 6); } });
  round(front, { x: 342, y: 218, r: 12, act: "size", gel: 1, sign: (g) => { g.fillRect(-7, -6, 14, 2); g.fillRect(-7, 4, 14, 2); g.fillRect(-7, -4, 2, 8); g.fillRect(5, -4, 2, 8); g.fillRect(-4, -1, 5, 4); } });
  round(front, { x: 368, y: 208, r: 12, act: "close", gel: 1, sign: (g) => { g.lineWidth = 2.4; path(g, [-5, -5], [5, 5]); g.stroke(); path(g, [5, -5], [-5, 5]); g.stroke(); } });

  // ---- tabs, and what stands at the panel's foot
  const TAB = SILVER + `
    fn form(p: vec2f) -> f32 { let q = vec2f(abs(p.x), p.y); return max(sdBox(q - vec2f(0.0, -12.0), vec2f(38.0, 23.0), 9.0), -15.0 - p.y); }
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let d = form(p); let g = vec2f(form(p + vec2f(0.6, 0.0)) - form(p - vec2f(0.6, 0.0)), form(p + vec2f(0.0, 0.6)) - form(p - vec2f(0.0, 0.6))) / 1.2;
      let foot = smoothstep(-8.0, -7.0, p.y);
      // closed: raised lacquer; open: dark, one with the panel
      var a = mix(vec3f(0.03, 0.20, 0.48), vec3f(0.16, 0.48, 0.86), smoothstep(-8.0, 11.0, p.y)) * (1.0 + 0.22 * u.hover - 0.3 * u.press); a = mix(a, vec3f(0.80, 0.92, 1.0), 0.34 * step(1.5, p.y));
      let b = mix(vec3f(0.050, 0.150, 0.270), vec3f(0.075, 0.215, 0.375), smoothstep(-13.0, 10.0, p.y));
      var c = mix(a, b, u.open);
      c = mix(c, vec3f(0.35, 0.85, 1.0), u.open * (1.0 - smoothstep(0.5, 1.0, abs(p.y - 8.2))) * step(abs(p.x), 30.0) * 0.9);
      let t = tex.label(uv + vec2f(0.0, u.press / 28.0)); c = mix(c, t.rgb * mix(0.92, 1.0, u.open), t.a);
      let px = fwidth(p.x); let rim = silver(g * mix(0.66, mix(-0.8, 1.0, clamp((d + 2.6) / 2.6, 0.0, 1.0)), smoothstep(0.9, 0.55, px)));
      var o = vec4f(0.0, 0.02, 0.08, 0.45 * (1.0 - smoothstep(0.0, 4.0, d)));
      o = over(o, vec4f(mix(c, rim, clamp(0.5 + (d + 2.7) / px, 0.0, 1.0)), inside(d)));
      return vec4f(o.rgb, o.a * mix(foot, step(-14.0, p.y) * mix(foot, 1.0, step(d, -2.6)), u.open));
    }`;
  const tabs = [["Playing", "list", 186], ["Equaliser", "eq", 266]].map(([label, id, x]) => {
    const art = kit.canvas(84, 28, (g) => print(g, label, 42, 17, { px: 12, bold: true, color: "#ffffff", align: "center" }));
    const s = kit.shade(front, TAB, { w: 84, h: 28, x, y: 202, uniforms: { open: 0, hover: 0, press: 0 }, textures: { label: art } }), f = feel(label);
    live.push((m) => { const k = f(m); s.set({ open: memo.page === id ? 1 : 0, hover: k.hover, press: k.press }); });
    return { x, y: 203, w: 76, h: 22, name: label, do: () => { memo.page = id; place(); } };
  });
  pill(front, { x: 220, y: -122, w: 96, act: "songs", tone: "blue", label: () => "Add songs" });
  pill(front, { x: 322, y: -122, w: 92, act: "themes", tone: "blue", label: () => "Themes" });
  const lamp = []; { const k = buttons.length; round(page.eq, { x: 160, y: 166, r: 12, act: "eq", gel: 1, lit: () => deck.eqOn && deck.source === "here", sign: (g) => { g.lineWidth = 2; g.beginPath(); g.arc(0, 1, 5, -0.95, Math.PI + 0.95); g.stroke(); g.fillRect(-1, -7, 2, 7); } }); lamp.push(...buttons.splice(k)); }

  // ================================================================ where everything is
  const place = () => {
    const eq = memo.page === "eq";
    page.list.visible = !eq; page.eq.visible = eq;
    kit.controls({
      play: { x: PLAY.x, y: PLAY.y, r: PLAY.ring },
      seek: { x: SEEK.x, y: SEEK.y + SEEK.r, r: SEEK.r, start: -Math.PI / 2 - SEEK.half / SEEK.r, turn: (2 * SEEK.half) / SEEK.r, reach: 10 },
      buttons: [
        ...tabs, ...buttons, { x: 220, y: -122, w: 96, h: 22, do: "songs" }, { x: 322, y: -122, w: 92, h: 22, do: "themes" },
        ...(deck.offer?.action ? [{ x: 104 - ask.w / 2, y: -94, w: ask.w, h: 22, do: "offer" }] : []), ...(eq ? lamp : []),
      ],
      sliders: [{ value: "volume", from: A, to: B, reach: 11 }, ...(eq ? HZ.map((_, i) => ({ value: "eq" + i, from: [EQ.x + i * EQ.step, EQ.low], to: [EQ.x + i * EQ.step, EQ.high], reach: 11 })) : [])],
      ...(eq ? {} : { rows: { x: LIST.x, y: LIST.top - LH / 2, w: LIST.w, h: LH, row: LIST.row } }),
    });
  };
  const settle = () => { // the offer has changed: how much room its words have, and where its button stands
    const o = deck.offer;
    ask.w = o?.action ? Math.ceil((measure(o.action, 12, true) + 26) / 4) * 4 : 0;
    ask.room = 360 - (ask.w ? ask.w + 10 : 0) - (o && o.progress !== null ? 86 : 0);
    offer.s.visible = !!ask.w; offer.s.position.x = 104 - ask.w / 2; offer.s.set({ wide: ask.w / 2 });
    gauge.visible = !!o && o.progress !== null; gauge.position.x = 104 - ask.w - 10 - 38;
    offer.art.redraw(); notice.redraw(); place();
  };
  settle();
  toastAt.renderOrder = 9999;

  let version = deck.version, row = 0, clockRow = 0, was = "", offered = JSON.stringify(deck.offer), flow = song.duration ? 7 : 3, spin = 0, eqLit = deck.eqOn && deck.source === "here" ? 1 : 0;
  const dim = hasWords ? 1 : 0;
  const cap = new Float32Array(32), fall = new Float32Array(32);
  kit.post({ shadow: 0.5 });

  return {
    frame(m) {
      // ---- what is printed, only when it has changed
      const say = `${deck.at}|${deck.source}|${deck.repeat}|${deck.muted}|${deck.eqOn}|${m.playing}`;
      if (deck.version !== version || say !== was) {
        version = deck.version; was = say; memo.playing = m.playing;
        name.redraw(); sheet.redraw(); state.redraw(); speaker.redraw(); again.redraw(); notice.redraw();
      }
      const o = deck.offer, asks = o ? o.text + o.action + (o.progress !== null) : "";
      if (asks !== offered) { offered = asks; settle(); }
      if (o && o.progress !== null) gauge.set({ k: kit.clamp(o.progress) });
      const now = song.duration ? kit.time(m.press === "seek" ? m.duration * along(m.pointer) : Math.min(m.t, m.duration)) : "0:00";
      if (now !== second) { second = now; clock.redraw(); }

      // ---- the list glides
      const most = Math.max(0, deck.list.length - LIST.n), at = kit.clamp(deck.scroll, 0, most), f = Math.floor(at + 1e-4);
      if (f !== first) { first = f; sheet.redraw(); }
      list.set({ off: (at - f) * LIST.row, at: deck.at - f, over: m.row >= 0 ? m.row - f : -9, held: m.press === "rows" ? 1 : 0, count: deck.list.length - f, thumb: most ? [(LH - 8) * (at + LIST.n / 2) / deck.list.length + 4, ((LH - 8) * LIST.n) / deck.list.length / 2, 0.8] : [0, 0, 0] });
      if (memo.page === "eq") {
        const here = deck.source === "here", e = deck.eq.map((x) => (here ? x : 0)), h = m.press ?? m.hover;
        eqLit = kit.follow(eqLit, here && deck.eqOn ? 1 : 0, 0.1, m.dt);
        faders.set({ a: e.slice(0, 4), b: e.slice(4, 8), c: e.slice(8, 10), on: eqLit, over: h?.startsWith("eq") && h.length === 3 ? +h[2] : -9 });
      }

      // ---- the lights
      flow += m.dt * (0.10 + m.play * (0.55 + 1.5 * m.level)); spin += m.dt * (0.03 + m.play * (0.14 + 0.55 * m.energy + 0.5 * m.bass));
      clockRow += m.dt * 30;
      if (clockRow >= 1) { clockRow %= 1; row = (row + 1) % 64; for (let i = 0; i < 32; i++) past[(row * 32 + i) * 4] = m.spectrum[i] * 255; pastMap.needsUpdate = true; }
      for (let i = 0; i < 32; i++) { // a cap is pushed up, rests a moment, and falls faster and faster
        const v = m.spectrum[i];
        if (v >= cap[i]) { cap[i] = v; fall[i] = -0.22; } else { fall[i] += m.dt * 0.9; cap[i] = Math.max(v, cap[i] - Math.max(0, fall[i]) * m.dt); }
        caps[i * 4] = cap[i] * 255;
      }
      capsMap.needsUpdate = true;
      views.forEach((s, i) => {
        shown[i] = kit.follow(shown[i], i === memo.view % VIEWS.length ? 1 : 0, 0.18, m.dt); s.visible = shown[i] > 0.01;
        const u = { on: shown[i] > 0.99 ? 1 : shown[i], words: dim, flow };
        if (i !== 1) u.spin = spin; if (i === 2) u.row = (row + 0.5) / 64;
        s.set(u);
      });
      saidFor = Math.max(0, saidFor - m.dt); toastAt.material.opacity = kit.clamp(saidFor * 2.5);

      ready(m.t);
      // ---- the line that comes next, small, under the one being sung
      const next = m.next;
      if (next !== afterOf) { afterOf = next; afterIn = 0; after.set(next ? next.text : " "); after.scale.setScalar(Math.min(1, LINE.max / Math.max(1, after.w))); }
      afterIn = kit.follow(afterIn, next && m.until > 0.4 ? 1 : 0, m.until > 0.4 ? 0.25 : 0.05, m.dt);
      after.alpha = afterIn * 0.95; after.position.y = -63 + (1 - afterIn) * (m.until > 0.4 ? -6 : 8);

      // ---- what the hand touches
      for (const f of live) f(m);
      const s = seekFeel(m), v = volumeFeel(m), b = playFeel(m);
      seek.set({ k: m.press === "seek" ? along(m.pointer) : kit.clamp(m.p), hover: s.hover, lit: song.duration ? 1 : 0 });
      volume.set({ k: deck.volume, hover: v.hover, lit: deck.muted ? 0 : 1 });
      play.set({ hover: b.hover, press: b.press, playing: m.playing ? 1 : 0, glow: kit.clamp(0.46 + 0.22 * m.play + 0.32 * m.beat + 0.25 * b.hover) });
    },
  };
  function along(p) { return kit.clamp((p.x - SEEK.x + SEEK.half) / (2 * SEEK.half)); }
}
