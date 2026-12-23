export const about = {
  name: "Cylinder and Comb",
  note: "A brass cylinder turns toward a steel comb, and every note adds one more pin. When the music ends, the whole song is standing on it.",
  palette: ["#c9953b", "#4a2c0e", "#262c33", "#efe6d0"],
};

// The movement lives in its own space, 1 unit about 1 stage px: x along the cylinder, y up, z towards us. The
// cylinder turns about x; the comb lies level in front of it, the tips of its teeth where the pins come down.
const TAU = Math.PI * 2;
const R = 130, PIN = 11, TEETH = 30, PITCH = 19.6, TIP = R + PIN - 0.6, FRONT = 372, PUSH = 5.6;
const toothX = (k) => (k - (TEETH - 1) / 2) * PITCH;
const rootZ = (k) => TIP + 50 + 62 * (1 - k / (TEETH - 1)) ** 1.2;
const SCALE = { z: 284, x0: -262, x1: 186 }, KNOB = { x: 244, z: 268, r: 33 };
const SCREWS = [-246, -90], SCREW_Z = 351;
const STRIP = { y: -184, h: 88 };

const LIGHT = `
const R: f32 = ${R}.0; const TAU: f32 = 6.2831853;
fn h11(n: f32) -> f32 { return fract(sin(n * 127.1) * 43758.5453); }
fn h21(p: vec2f) -> f32 { var q = fract(vec3f(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn n1(x: f32) -> f32 { let i = floor(x); let f = x - i; return mix(h11(i), h11(i + 1.0), f * f * (3.0 - 2.0 * f)); }
fn n2(p: vec2f) -> f32 { let i = floor(p); let f = p - i; let w = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2f(1.0, 0.0)), w.x), mix(h21(i + vec2f(0.0, 1.0)), h21(i + vec2f(1.0, 1.0)), w.x), w.y); }
fn band(x: f32, a: f32, b: f32, w: f32) -> f32 { return smoothstep(a - w, a + w, x) * (1.0 - smoothstep(b - w, b + w, x)); }
// What the metal sees: a tall window with four panes above on the left, a paler one further back, a dark room.
// blur: how rough the metal is along x and along z.
fn room(pos: vec3f, r: vec3f, blur: vec2f) -> vec3f {
  let t = (640.0 - pos.y) / max(r.y, 0.03);
  let h = pos.xz + r.xz * t - u_sun;
  var w = band(h.y, -170.0, 430.0, blur.y) * band(h.x, -560.0, 60.0, blur.x);
  w *= 1.0 - 0.72 * band(h.y, 112.0, 140.0, blur.y * 0.7 + 2.0);
  w *= 1.0 - 0.45 * band(h.x, -262.0, -238.0, blur.x * 0.4 + 2.0);
  w += 0.55 * band(h.y, -90.0, 300.0, blur.y * 1.6) * band(h.x, 400.0, 560.0, blur.x * 0.8);
  w *= smoothstep(0.04, 0.22, r.y);
  let far = band(h.y, -1050.0, -430.0, blur.y * 2.0 + 80.0) * band(h.x, -900.0, 240.0, blur.x + 200.0) * smoothstep(0.08, 0.35, r.y);
  let rim = smoothstep(0.1, -0.2, r.z) * exp(-pow((r.y - 0.15) / 0.11, 2.0));
  let walls = mix(0.035, 0.24, smoothstep(-0.45, 0.75, r.y)) * (1.0 + 0.5 * smoothstep(0.35, -0.6, r.x));
  return vec3f(1.0, 0.955, 0.87) * w * (1.95 + 2.9 * u_flare) + vec3f(1.0, 0.94, 0.84) * far * 0.72 + vec3f(0.92, 0.96, 1.0) * rim * 0.75 + vec3f(1.0, 0.90, 0.76) * walls;
}
fn tone(c: vec3f) -> vec4f { return vec4f(1.0 - exp(-c * 1.12), 1.0); }
const BRASS: vec3f = vec3f(0.94, 0.605, 0.195);
const DEEP: vec3f = vec3f(0.46, 0.235, 0.06);
// where little light falls it has gone from groove to groove, and is redder for it
fn gild(e: vec3f) -> vec3f { return mix(vec3f(0.95, 0.455, 0.090), BRASS, smoothstep(0.08, 0.80, e.y)); }
fn onDrum(x: f32, f: f32) -> vec2f { return vec2f((x + 320.0) / 640.0, fract(f / TAU)); }
`;

const DRUM = `
fn surface(pos: vec3f, nor: vec3f, aux: vec4f, t_pins: texture_2d<f32>, s_pins: sampler, t_map: texture_2d<f32>, s_map: sampler) -> vec4f {
  let v = normalize(u_eye - pos);
  let n0 = normalize(nor);
  let q = atan2(pos.y, pos.z);
  let f = q + u_spin;                    // the place on the drum itself, which turns
  let lx = pos.x - u_shift;
  let id = aux.y;
  let rad = vec3f(0.0, sin(q), cos(q));

  // the lathe's lines, and how deep the tool went where
  let depth = 0.45 + 0.8 * n2(vec2f(cos(f) * 1.7 + lx * 0.21, sin(f) * 1.7 + 4.0));
  let fine = (n1(lx * 1.9) - 0.5) * smoothstep(1.15, 0.50, fwidth(pos.x)); let mid = n1(lx * 0.57 + 40.0) - 0.5; let slow = n1(lx * 0.10 + 9.0) - 0.5;
  let cut = (fine * 0.30 + mid * 0.36 + slow * 0.20) * depth;

  if (id > 1.5 && id < 2.5) {
    // the turned end: light gathers in fans across the circles
    let rr = length(pos.yz);
    let ring = (n1(rr * 1.7) - 0.5) * 0.55 + (n1(rr * 0.4 + 7.0) - 0.5) * 0.5;
    let a = q - 0.95 + ring * 0.30;
    var e = 0.10 + 1.25 * exp(-pow(sin(a) / 0.30, 2.0)) * (0.55 + 0.45 * sign(cos(a))) + 0.55 * exp(-pow(sin(a - 1.25) / 0.16, 2.0));
    e *= 0.72 + 0.5 * n1(rr * 0.9 + 3.0);
    // two dowels go round with it
    var hole = 0.0; var lip = 0.0;
    for (var i = 0; i < 3; i++) { let c = u_spin * -1.0 + f32(i) * TAU / 3.0 + 0.4; let d = pos.yz - 76.0 * vec2f(sin(c), cos(c)); hole = max(hole, 1.0 - smoothstep(8.6, 9.8, length(d))); lip = max(lip, exp(-pow((length(d) - 9.6) / 1.3, 2.0)) * (0.5 - 0.5 * d.x / max(length(d), 0.1))); }
    let deep = smoothstep(112.0, 96.0, rr) * smoothstep(38.0, 52.0, rr);
    e = e * (0.45 + 0.55 * deep) * (1.0 - 0.86 * hole) + lip * 0.9;
    let old = smoothstep(0.42, 0.8, n2(vec2f(cos(f), sin(f)) * rr * 0.045 + 11.0));
    return tone(mix(BRASS, DEEP, 0.12 + 0.5 * old) * e);
  }

  let polish = select(1.0, 0.35, id > 0.5);
  let n = normalize(n0 + vec3f(cut * polish, 0.0, 0.0));
  let r = reflect(-v, n);
  let r0 = reflect(-v, n0);
  var e = room(pos, r, vec2f(64.0, 13.0)) * 0.70 + room(pos, r0, vec2f(300.0, 150.0)) * 0.30;

  e *= 1.0 + (fine * 0.30 + mid * 0.42 + slow * 0.30) * depth * polish;

  // below the horizon it sees the comb
  let t = -pos.y / min(r0.y, -0.05);
  let hz = pos.z + r0.z * t;
  let teeth = 1.0 - 0.5 * smoothstep(0.34, 0.47, abs(fract((pos.x + r0.x * t) / ${PITCH} + 0.5) - 0.5)) * smoothstep(300.0, 220.0, hz);
  e = mix(e, (vec3f(0.125, 0.105, 0.085) * teeth + vec3f(0.34, 0.20, 0.07) * smoothstep(190.0, 138.0, hz)) * (0.9 + 0.5 * fine), smoothstep(0.02, -0.16, r0.y) * smoothstep(-6.0, 2.0, pos.y) * step(0.0, r0.z) * smoothstep(${FRONT + 60}.0, ${FRONT - 60}.0, hz));

  if (id > 2.5) {                        // the steel arbor
    return tone(vec3f(0.60, 0.59, 0.57) * e * (0.8 + 0.4 * fine));
  }

  let uv = onDrum(lx, f);
  let map = textureSampleLevel(t_map, s_map, uv, 0.0);
  var ao = 0.0;
  if (id < 0.5) {
    // the shadows of the pins lie away from the window, their reflections come towards us
    let th = vec3f(0.0, cos(q), -sin(q));
    let l = normalize(vec3f(u_sun.x - 250.0, 640.0, u_sun.y + 130.0) - pos);
    let s = vec2f(l.x, dot(l, th) / R) / max(dot(l, n0), 0.42);
    let m = vec2f(r0.x, dot(r0, th) / R) / max(dot(r0, n0), 0.42);
    var sh = 0.0; var mi = 0.0;
    for (var i = 0; i < 9; i++) {
      let k = (f32(i) + 0.4) / 9.0;
      sh = max(sh, textureSampleLevel(t_pins, s_pins, onDrum(lx + s.x * k * ${PIN}, f + s.y * k * ${PIN}), 0.0).r * (1.0 - 0.5 * k));
      mi = max(mi, textureSampleLevel(t_pins, s_pins, onDrum(lx + m.x * k * ${PIN}, f + m.y * k * ${PIN}), 0.0).r * (1.0 - 0.6 * k));
    }
    ao = textureSampleLevel(t_pins, s_pins, uv, 0.0).g;
    e *= 1.0 - 0.80 * sh;
    e = mix(e, vec3f(0.10, 0.10, 0.10) + 0.25 * e, mi * 0.62);
    e *= 1.0 - 0.45 * ao;
    // the marks of the punch where pins will be
    let below = textureSampleLevel(t_map, s_map, onDrum(lx - 0.5, f + 0.9 / R), 0.0);
    e = e * (1.0 - 0.72 * map.r) + vec3f(0.55) * clamp(below.r - map.r, 0.0, 1.0) * 0.8;
  }
  // scratches catch light or lose it; brown stays where no cloth gets
  let sc = map.g;
  e = e * (1.0 - 0.45 * sc * step(0.5, fract(f * 3.0 + lx * 0.02))) + sc * vec3f(0.34) * smoothstep(-0.2, 0.9, r0.y);
  let old = clamp(0.62 * map.b + 0.55 * ao + clamp(-cut * 1.6, 0.0, 0.5) + 0.35 * smoothstep(280.0, 303.0, abs(pos.x)) * (1.0 - id), 0.0, 1.0);
  let shade = mix(1.0, smoothstep(-0.10, 0.42, q), step(abs(pos.x), 306.0) * step(q, 1.0) * step(0.0, pos.z));
  let edge = pow(1.0 - clamp(dot(n0, v), 0.0, 1.0), 4.0);
  return tone(mix(mix(gild(e), DEEP, old), vec3f(0.95, 0.85, 0.66), edge * 0.6) * e * (0.25 + 0.75 * shade));
}`;

const PINS = `
fn surface(pos: vec3f, nor: vec3f, aux: vec4f) -> vec4f {
  let v = normalize(u_eye - pos);
  let n = normalize(nor);
  let r = reflect(-v, n);
  let out = normalize(vec3f(0.0, pos.y, pos.z));
  var e = room(pos, r, vec2f(110.0, 70.0)) * 1.1;
  // near its foot it stands in the brass
  let low = 1.0 - smoothstep(0.0, 0.8, aux.x);
  e = mix(e, BRASS * (0.18 + 0.4 * e), smoothstep(0.15, -0.35, dot(r, out)) * 0.85);
  e *= 1.0 - 0.6 * low;
  e += vec3f(0.35, 0.33, 0.30) * smoothstep(0.9, 1.0, aux.x) * (0.4 + 0.6 * smoothstep(0.0, 0.9, out.y));
  return tone(vec3f(0.74, 0.715, 0.67) * e);
}`;

const STEEL = `
// ticks, numerals' feet and the long line of the scale: 1 where the graver went
fn scale(p: vec2f) -> f32 {
  let x = p.x - ${SCALE.x0}.0; let L = ${SCALE.x1 - SCALE.x0}.0;
  let on = step(-0.8, x) * step(x, L + 0.8);
  let k = round(x / u_tick.x); let at = abs(x - k * u_tick.x);
  let big = step(abs(k / u_tick.y - round(k / u_tick.y)), 0.01);
  let len = mix(6.0, 11.0, big);
  let z = ${SCALE.z}.0 - p.y;
  let ticks = (1.0 - smoothstep(0.35, 0.85, at)) * band(z, 3.0, 3.0 + len, 0.4);
  let ends = (1.0 - smoothstep(0.5, 1.0, min(abs(x), abs(x - L)))) * band(z, -5.0, 14.0, 0.4);
  return on * max(max(ticks, ends), 1.0 - smoothstep(1.2, 1.8, abs(z)));
}
fn surface(pos: vec3f, nor: vec3f, aux: vec4f, t_pins: texture_2d<f32>, s_pins: sampler) -> vec4f {
  let v = normalize(u_eye - pos);
  let n0 = normalize(nor);
  let top = smoothstep(0.93, 0.99, n0.y);
  let bed = step(2.5, aux.w);
  // ground along the teeth, and across the plate they grow from
  let px = fwidth(pos.xz);
  let along = (n1(pos.x * 2.3) - 0.5) * smoothstep(1.0, 0.45, px.x) + 0.6 * (n1(pos.x * 0.7 + 30.0) - 0.5);
  let across = (n2(vec2f(pos.x * 0.025, pos.z * 1.7)) - 0.5) * smoothstep(1.35, 0.65, px.y) + 0.7 * (n2(vec2f(pos.x * 0.011 + 5.0, pos.z * 0.6)) - 0.5);
  let tooth = smoothstep(0.0, 0.12, aux.y);
  let n = normalize(n0 + top * mix(vec3f(0.03 * across, 0.0, across * 0.10), vec3f(along * 0.16, 0.0, along * 0.02), tooth));
  let r = reflect(-v, n);
  var e = room(pos, r, vec2f(150.0, 120.0)) * 0.8 + room(pos, reflect(-v, n0), vec2f(320.0, 300.0)) * 0.2;

  // the cylinder in the polished steel
  let rs = reflect(-v, n0);
  let o = pos.yz; let d = rs.yz; let a = dot(d, d); let b = dot(o, d); let c = dot(o, o) - R * R;
  let disc = b * b - a * c;
  let hitT = (-b - sqrt(max(disc, 0.0))) / a;
  let hit = smoothstep(0.0, 2600.0, disc) * step(0.0, hitT) * top;
  let h = pos + rs * hitT;
  let hn = normalize(vec3f((n1((h.x - u_shift) * 0.57 + 40.0) - 0.5) * 0.3, h.y, h.z) * vec3f(R, 1.0, 1.0));
  let lit = room(h, reflect(rs, hn), vec2f(140.0, 90.0)) * (0.62 + 0.5 * along) + 0.05;
  let gold = gild(lit) * lit;
  let pin = textureSampleLevel(t_pins, s_pins, onDrum(h.x - u_shift, atan2(h.y, h.z) + u_spin), 0.0);
  e = mix(e, gold * (1.0 - 0.55 * pin.g) + vec3f(0.30) * pin.r, hit);

  let worn = 1.0 - top;
  var f = mix(vec3f(0.215, 0.245, 0.285), vec3f(0.66, 0.665, 0.65), worn * smoothstep(0.12, 0.6, n0.y));
  f = mix(f, vec3f(0.42, 0.42, 0.41), smoothstep(0.955, 1.0, aux.y) * 0.7);
  var col = f * e * (1.0 + 0.45 * top * mix(across, along, tooth));
  // dark between the teeth, and where the cylinder leans over them
  col *= mix(0.10 + 0.90 * smoothstep(-10.0, -0.5, pos.y), 1.0, top);
  col *= 1.0 - 0.45 * exp(-max(pos.z - ${TIP.toFixed(2)}, 0.0) / 9.0) * top;

  if (bed > 0.5) {
    // brass: its front edge sees the light on the desk, the rest is in the dark under the teeth
    let run = n1(pos.y * 2.1) * 0.5 + 0.35 * n2(vec2f(pos.x * 0.02, pos.y * 1.3)) + 0.25 * n1(pos.x * 0.013 + 3.0);
    let face = 0.12 + 0.40 * run * smoothstep(300.0, -260.0, pos.x) + 0.75 * smoothstep(-14.4, -13.4, pos.y) + 0.14 * smoothstep(-24.0, -30.0, pos.y);
    col = mix(BRASS * vec3f(0.05, 0.04, 0.03) * (0.3 + e), gild(vec3f(face)) * face, smoothstep(0.5, 0.9, abs(n0.z)));
  } else if (top > 0.5 && aux.y < 0.01) {
    // the graver's work: bright metal at the bottom, one wall in the light and one in the dark
    let p = pos.xz;
    let m = scale(p); let up = scale(p + vec2f(-0.7, -0.8)); let dn = scale(p + vec2f(0.7, 0.8));
    let x = clamp((p.x - ${SCALE.x0}.0) / ${SCALE.x1 - SCALE.x0}.0, 0.0, 1.0);
    let line = 1.0 - smoothstep(1.2, 1.8, abs(p.y - ${SCALE.z}.0));
    let done = line * step(x, u_progress) * step(${SCALE.x0}.0, p.x) * step(p.x, ${SCALE.x1}.0);
    col = mix(col, vec3f(0.30, 0.31, 0.31) * (0.6 + 0.5 * n1(p.x * 1.3)), m * 0.85);
    col += vec3f(0.22) * clamp(up - m, 0.0, 1.0); col *= 1.0 - 0.7 * clamp(dn - m, 0.0, 1.0);
    col = mix(col, BRASS * (0.95 + 0.7 * u_flare) * (0.85 + 0.3 * n1(p.x * 0.9)), done);
    // what stands on it presses a shadow into the shine
    let k = p - vec2f(${KNOB.x}.0, ${KNOB.z}.0);
    col *= 1.0 - 0.75 * exp(-max(length(k - vec2f(4.0, 3.0)) - ${KNOB.r}.0, 0.0) / 6.0);
    let near = min(abs(p.x - 2.5 - (${SCREWS[0]}.0)), abs(p.x - 2.5 - (${SCREWS[1]}.0)));
    col *= 1.0 - 0.7 * exp(-max(length(vec2f(near, p.y - ${SCREW_Z + 2}.0)) - 14.0, 0.0) / 3.5);
    let w = p - vec2f(mix(${SCALE.x0}.0, ${SCALE.x1}.0, u_progress), ${SCALE.z + 16}.0);
    col *= 1.0 - 0.6 * exp(-max(length((w - vec2f(2.0, 1.5)) * vec2f(1.0, 0.7)) - 5.0, 0.0) / 3.0);
  }
  return tone(col);
}`;

const KNOBS = `
fn sign(p: vec2f) -> f32 {               // the sign, cut into the head and filled with black
  let bars = max(abs(abs(p.x) - 6.6) - 3.5, abs(p.y) - 11.5);
  let q = vec2f(p.x + 1.5, abs(p.y));
  let play = max(-q.x - 7.0, dot(q, vec2f(0.5547, 0.8321)) - 7.8);
  return mix(play, bars, u_on);
}
fn surface(pos: vec3f, nor: vec3f, aux: vec4f) -> vec4f {
  let v = normalize(u_eye - pos);
  var n = normalize(nor);
  let c = pos.xz - vec2f(${KNOB.x}.0, ${KNOB.z}.0);
  let rr = length(c);
  let a = atan2(c.y, c.x);
  if (aux.y > 0.5 && aux.y < 1.5) { n = normalize(n + vec3f(-sin(a), 0.0, cos(a)) * sin(a * 64.0) * 0.55); }
  var e = room(pos, reflect(-v, n), vec2f(90.0, 60.0)) * 0.8 + 0.05;
  if (aux.y > 1.5) {
    // a turned face: fans of light across its circles
    let ring = (n1(rr * 2.3) - 0.5) * 0.6 + (n1(rr * 0.7) - 0.5) * 0.4;
    let s = a + 2.2 + ring * 0.35;
    e = vec3f(0.26 + 0.95 * exp(-pow(sin(s) / 0.42, 2.0)) + 0.35 * exp(-pow(sin(s + 1.3) / 0.25, 2.0))) * (0.82 + 0.36 * n1(rr * 1.4 + 5.0));
  }
  var col = BRASS * e * (1.0 + 0.25 * u_hover);
  if (aux.y > 1.5) {
    // the head stands so that the sign is upright for us
    let w = vec2f(dot(c, u_face.xy), dot(c, u_face.zw)) / 1.18;
    let d = sign(w); let up = sign(w + vec2f(1.0, 1.0));
    col += vec3f(0.5, 0.42, 0.25) * (1.0 - smoothstep(-0.4, 0.5, up)) * smoothstep(-0.4, 0.5, d);
    col = mix(col, vec3f(0.010, 0.008, 0.006) + vec3f(0.05, 0.045, 0.04) * smoothstep(-1.2, 0.2, d), 1.0 - smoothstep(-0.45, 0.45, d));
  }
  return tone(col);
}`;

const SCREW = `
fn surface(pos: vec3f, nor: vec3f, aux: vec4f) -> vec4f {
  let v = normalize(u_eye - pos); let c = pos.xz - vec2f(aux.z, ${SCREW_Z}.0); let rr = length(c); let turn = aux.w;
  let across = c.x * sin(turn) - c.y * cos(turn); let s = abs(across); let side = sign(across);
  let ring = (n1(rr * 2.6) - 0.5) * 0.7;
  let a = atan2(c.y, c.x) + 2.3 + ring * 0.4;
  var e = room(pos, reflect(-v, normalize(nor)), vec2f(90.0, 60.0)) * 0.7 + 0.06;
  if (aux.y > 1.5) { e = vec3f(0.20 + 0.85 * exp(-pow(sin(a) / 0.40, 2.0)) + 0.25 * exp(-pow(sin(a + 1.3) / 0.25, 2.0))); }
  let slot = 1.0 - smoothstep(1.5, 2.1, s);
  e = e * (1.0 - 0.93 * slot) + vec3f(0.55) * band(s, 2.0, 2.7, 0.25) * step(0.0, side);
  return tone(vec3f(0.56, 0.57, 0.575) * e);
}`;

// The strip: pos and nor in stage px, aux = place along and across it, how far it has turned, 1 on its thick edge.
const CARD = `
fn cream(p: vec2f) -> vec3f {
  let cloud = n2(p * 0.02) * 0.6 + n2(p * 0.07 + 5.0) * 0.4;
  let tooth = n2(p * vec2f(0.95, 0.80)) * 0.6 + n2(p * vec2f(2.1, 1.7) + 3.0) * 0.4;
  let c = floor(p / vec2f(23.0, 9.0)); let o = vec2f(h21(c), h21(c + 31.0)); let g = (fract(p / vec2f(23.0, 9.0)) - 0.2 - 0.6 * o) * vec2f(23.0, 9.0);
  let turn = (h21(c + 77.0) - 0.5) * 2.6; let l = vec2f(g.x * cos(turn) + g.y * sin(turn), g.y * cos(turn) - g.x * sin(turn) + 0.02 * g.x * g.x * (o.x - 0.5));
  let hair = (1.0 - smoothstep(0.15, 0.55, abs(l.y))) * (1.0 - smoothstep(1.5, 5.0, abs(l.x))) * step(0.45, o.y);
  var k = vec3f(0.850, 0.772, 0.600) * (0.93 + 0.10 * cloud) * (0.955 + 0.09 * tooth);
  return mix(k, select(vec3f(0.62, 0.50, 0.33), vec3f(0.96, 0.90, 0.76), o.x > 0.6), hair * 0.38);
}
fn dots(p: vec2f) -> f32 {               // the holes: rails along both edges, and the tune beside the words
  let x = p.x + u_run;
  let rail = length(vec2f((fract(x / 14.0) - 0.5) * 14.0, abs(p.y) - ${STRIP.h / 2 - 9}.0)) - 2.5;
  let g = vec2f(x / 14.0, p.y / 9.0 + 0.5); let c = floor(g);
  let tune = step(h21(c + vec2f(3.0, floor(u_seed * 13.0))), 0.17) * step(abs(c.y), 2.5) * step(u_free, abs((c.x + 0.5) * 14.0 - u_run - u_mid));
  return min(rail, mix(9.0, length((g - c - 0.5) * vec2f(14.0, 9.0)) - 3.1, tune));
}
fn surface(pos: vec3f, nor: vec3f, aux: vec4f) -> vec4f {
  let p = aux.xy;
  let torn = p.x - u_ends.x - 9.0 * (n1(p.y * 0.075 + u_seed) - 0.4) - 4.0 * (n1(p.y * 0.31 + u_seed) - 0.5) - 1.6 * (n1(p.y * 1.4) - 0.5);
  let snip = u_ends.y - p.x - 8.0 - 0.24 * p.y - 0.8 * n1(p.y * 0.2);
  let side = ${STRIP.h / 2}.0 - abs(p.y) - 0.7 * n1(p.x * 0.23 + sign(p.y) * 9.0) - 0.4 * n1(p.x * 1.1);
  let d = min(min(torn, snip), side);
  let hole = dots(p); let wall = dots(p + vec2f(1.0, -1.1));
  let edge = aux.w;
  let fd = max(fwidth(d), 0.02); let fh = max(length(vec2f(length(dpdx(p)), length(dpdy(p)))) * 0.7, 0.02);
  var a = clamp(0.5 + min(torn, snip) / fd, 0.0, 1.0);
  if (edge < 0.5) { a = min(clamp(0.5 + d / fd, 0.0, 1.0), clamp(0.5 + max(hole, wall) / fh, 0.0, 1.0)); }
  if (a < 0.02) { discard; }

  let v = normalize(vec3f(0.0, 190.0, 1389.0) - pos);
  let front = step(0.0, dot(nor, v));
  let n = normalize(nor) * (front * 2.0 - 1.0);
  let l = normalize(vec3f(-0.42, 0.60, 0.68));
  let nl = dot(n, l);
  var light = 0.52 + 0.50 * max(nl, 0.0) + 0.13 * max(-nl, 0.0);
  light *= 1.0 - 0.34 * smoothstep(0.6, 4.4, aux.z) * front;
  light *= 1.0 + 0.035 * sin(p.x * 0.013 + u_seed) + 0.022 * sin(p.x * 0.031 + u_seed * 2.0) + 0.03 * p.y / ${STRIP.h / 2}.0;
  // the curl shades the strip it rises from
  light *= 1.0 - 0.26 * u_curl.y * exp(-abs(u_curl.x + 14.0 - p.x) / 22.0);
  var c = cream(p + vec2f(u_seed * 40.0, front * 60.0));
  // pale lines the puncher goes by
  let grid = (1.0 - smoothstep(0.25, 0.75, abs(fract(p.y / 9.0 + 0.5) - 0.5) * 9.0)) * step(abs(p.y), 23.5) * smoothstep(u_free - 30.0, u_free + 20.0, abs(p.x - u_mid));
  c = mix(c, vec3f(0.50, 0.36, 0.20), grid * 0.22 * front);
  c = mix(c, vec3f(0.60, 0.46, 0.27), 0.30 * exp(-side / 5.0));
  c = mix(c, vec3f(0.97, 0.93, 0.83) * (0.86 + 0.2 * n1(p.y * 2.0 + p.x)), 1.0 - smoothstep(1.0, 4.5, torn));
  c *= 1.0 + 0.10 * (1.0 - smoothstep(0.4, 1.6, side)) * sign(p.y);
  c = mix(c, vec3f(0.42, 0.31, 0.18), (1.0 - smoothstep(-0.2, 0.3, hole)) * (1.0 - edge));
  c *= 1.0 - 0.22 * (1.0 - smoothstep(0.0, 1.3, hole)) * (1.0 - edge);
  if (edge > 0.5) { c = vec3f(0.80, 0.70, 0.50) * (0.85 + 0.25 * n1(p.x * 0.8)); light = mix(light, 0.86, 0.6); }
  return vec4f(c * light, a);
}`;

export default function ({ THREE, TSL: T, kit }) {
  const song = kit.song, lines = song.lines, end = song.duration > 5 ? song.duration : 180, clamp = kit.clamp, lerp = kit.lerp, hash = kit.hash, smooth = kit.ease.smooth;

  // ---- the big moments
  const parts = song.sections.length ? song.sections : [{ kind: "verse", start: 0, end, energy: 0.6 }];
  let peaks = parts.filter((s) => s.kind === "chorus").map((s) => ({ a: s.start, b: s.end }));
  if (!peaks.length) peaks = lines.length > 3 ? [{ a: lines[Math.floor(lines.length * 0.62)].start - 0.4, b: lines[lines.length - 1].end + 0.6 }] : [{ a: end * 0.6, b: end * 0.86 }];
  const peakAt = (t) => peaks.reduce((v, k, i) => Math.max(v, smooth((t - k.a + 0.3) / 2.4) * (1 - smooth((t - k.b) / 1.6)) * (i === peaks.length - 1 ? 1 : 0.72)), 0);
  const energyAt = (t) => (parts.find((s) => t >= s.start && t < s.end) ?? parts[0]).energy ?? 0.5;

  // ---- the score: which tooth sounds when. The words lead, a figure in broken chords goes under them.
  const turns = Math.round(clamp(end / 38, 3, 6)), period = end / turns, omega = TAU / period, LANES = 15;
  const beat = (() => { let b = 60 / (song.bpm > 30 ? song.bpm : 84); while (b > 0.9) b /= 2; while (b < 0.42) b *= 2; return b; })(), step = beat / 2;
  const notes = [], used = new Map();
  const note = (t, k, weight) => {
    k = Math.round(k); while (k < 0) k += 7; while (k >= TEETH) k -= 7;
    // a tooth needs time to come back up
    const key = Math.round(t / (step / 2)) * 64 + k;
    if (t < 0.1 || t > end - 0.4 || used.has(key)) return;
    used.set(key, 1); notes.push({ t, k, weight });
  };
  lines.forEach((l) => {
    const h = hash(l.i + 3), big = peakAt(l.start) > 0.3;
    l.chars.forEach((c, i) => {
      const k = 15 + Math.round(4.2 * Math.sin(i * (0.55 + h * 0.5) + h * 6) + 2 * Math.sin(i * 1.7 + l.i)) + (big ? 5 : 0);
      note(c.start, k, 3); if (i % 2 === 0) note(c.start, k - 7, 2); if (big) note(c.start, k + 4, 2);
    });
  });
  const ROOTS = [0, 4, 5, 2, 3, 0, 3, 4], FIGURE = [[0, 4, 7, 9, 11, 9, 7, 4], [0, 7, 4, 9, 7, 11, 9, 14], [0, 2, 4, 7, 9, 11, 14, 16]];
  for (let j = 0; j * step < end; j++) {
    const t = j * step, bar = Math.floor(j / 8), at = j % 8, root = ROOTS[bar % 8], loud = energyAt(t), figure = FIGURE[Math.floor(bar / 4) % 3];
    if (t < step * 7) continue;
    note(t, root + figure[at] + 2, 1);
    if (at % 4 === 0) { note(t, root, 2); note(t, root + 7, 1); }
    if (at % 2 === 0) note(t, root + figure[at] + 11, 1);
    if (at === 2 || at === 5 || at === 7) note(t, root + (at === 5 ? 4 : 2), 1);
    if (loud > 0.55) { note(t + step / 2, root + figure[(at + 1) % 8] + 9, 0); note(t, root + figure[at] + 16, 0); }
    if (bar % 4 === 1 && at > 3) for (let q = 0; q < 2; q++) note(t + q * step / 2, 24 - root - (at - 4) * 4 - q * 2, 0);
    if (bar % 4 === 3) { note(t, 4 + root + at * 2, 0); note(t + step / 2, 5 + root + at * 2, 0); }
    if (!lines.length && at % 2 === 0) note(t, 17 + 5 * Math.sin(j * 0.31) + 3 * Math.sin(j * 0.83), 3);
  }
  const MOST = 1600, thin = clamp((notes.length - MOST) / Math.max(1, notes.filter((n) => n.weight < 2).length));
  const score = notes.filter((n, i) => n.weight > 1 || hash(i * 1.7 + 5) >= thin).sort((a, b) => a.t - b.t);
  const played = Array.from({ length: TEETH }, () => []);
  for (const n of score) played[n.k].push(n.t);

  // A pin is let go by its tooth a little below the level of the comb. It is driven in just beyond the top of the drum.
  const LET_GO = -Math.asin(PUSH / (R + PIN)), angleOf = (t) => omega * t + LET_GO, shiftAt = (t) => LANES * (t / end - 0.5);
  const SET = ((112 * Math.PI) / 180) / omega, GROW = 0.7, placeOf = (n) => toothX(n.k) - shiftAt(n.t);
  const setBy = (t) => { let lo = 0, hi = score.length; while (lo < hi) { const c = (lo + hi) >> 1; if (score[c].t - SET <= t) lo = c + 1; else hi = c; } return lo; };

  // ---- the space it stands in
  const front = kit.layer({ fov: 18 }), camera = front.camera, stand = new THREE.Group();
  front.add(stand);
  const PITCHED = 0.765, YAW = 0.345, ROLL = -0.195;
  stand.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), ROLL)
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), PITCHED))
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), YAW));
  stand.position.set(10, 100, -60); stand.scale.setScalar(0.95);
  stand.updateMatrixWorld(true); camera.updateMatrixWorld(true);
  const eye = stand.worldToLocal(camera.position.clone());
  const onStage = (x, y, z) => { const p = new THREE.Vector3(x, y, z).applyMatrix4(stand.matrixWorld).project(camera); return [p.x * 480, p.y * 270]; };

  // ---- one way to make a metal: WGSL with the light above, uniforms by name, textures as parameters
  const U = {
    eye: T.uniform(eye), sun: T.uniform(new THREE.Vector2()), flare: T.uniform(0), spin: T.uniform(0), shift: T.uniform(0), progress: T.uniform(0), tick: T.uniform(new THREE.Vector2(10, 5)), on: T.uniform(0), hover: T.uniform(0), face: T.uniform(new THREE.Vector4()),
  };
  const KIND = { face: "vec4f", eye: "vec3f", sun: "vec2f", tick: "vec2f", ends: "vec2f", curl: "vec2f" };
  const make = (geometry, code, { uniforms = U, textures = {}, place = null, aux = T.attribute("aux", "vec4"), normal = T.attribute("normal", "vec3") } = {}) => {
    const all = LIGHT + code, names = Object.keys(uniforms).filter((n) => new RegExp(`\\bu_${n}\\b`).test(all)), pics = Object.keys(textures), kind = (n) => KIND[n] ?? "f32";
    // LIGHT speaks of the window; a shader that has none still needs the name
    const missing = ["sun", "flare", "eye"].filter((n) => !uniforms[n]);
    const source = `fn entry(pos: vec3f, nor: vec3f, aux: vec4f${names.map((n) => `, a_${n}: ${kind(n)}`).join("")}${pics.map((n) => `, t_${n}: texture_2d<f32>, s_${n}: sampler`).join("")}) -> vec4f {
      ${names.map((n) => `u_${n} = a_${n};`).join(" ")}
      return surface(pos, nor, aux${pics.map((n) => `, t_${n}, s_${n}`).join("")});
    }
    ${[...names, ...missing].map((n) => `var<private> u_${n}: ${kind(n)};`).join("\n")}\n${all}`;
    const where = place ?? T.positionGeometry, args = { pos: T.varying(where), nor: T.varying(normal), aux: T.varying(aux) };
    for (const n of names) args[`a_${n}`] = uniforms[n];
    for (const n of pics) { const node = T.texture(textures[n]); args[`t_${n}`] = node; args[`s_${n}`] = T.sampler(node); }
    const material = kit.keep(new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }));
    if (place) material.positionNode = place;
    material.fragmentNode = T.wgslFn(source)(args);
    const mesh = new THREE.Mesh(kit.keep(geometry), material);
    mesh.frustumCulled = false;
    return mesh;
  };
  const shape = (pos, nor, aux, index) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("aux", new THREE.Float32BufferAttribute(aux, 4));
    if (index) g.setIndex(index);
    return g;
  };
  /** Turned on the lathe: `profile` is a list of [along, radius, what] from one end to the other; what belongs to the piece that starts there. */
  const lathe = (profile, n, put, more = 0, last = 0) => {
    const pos = [], nor = [], aux = [], index = [];
    for (let j = 0; j + 1 < profile.length; j++) {
      const [x0, r0, id] = profile[j], [x1, r1] = profile[j + 1], l = Math.hypot(x1 - x0, r1 - r0) || 1, nx = -(r1 - r0) / l, nr = (x1 - x0) / l, first = pos.length / 3;
      for (let i = 0; i <= n; i++) { const a = (i / n) * TAU; for (const [x, r] of [[x0, r0], [x1, r1]]) { pos.push(...put(x, r * Math.sin(a), r * Math.cos(a))); nor.push(...put(nx, nr * Math.sin(a), nr * Math.cos(a), true)); aux.push(r, id, more, last); } }
      for (let i = 0; i < n; i++) { const k = first + i * 2; index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); }
    }
    return shape(pos, nor, aux, index);
  };

  // ---- the cylinder: what is scratched into it, the pins that stand on it so far, its body
  const map = kit.canvas(640, 804, (g, w, h) => {
    g.fillStyle = "#000"; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = "lighter";
    for (let i = 0; i < 90; i++) {
      const x = hash(i + 0.1) * w, y = hash(i + 0.2) * h, r = 14 + 70 * hash(i + 0.3) ** 2;
      for (const dy of [-h, 0, h]) { const s = g.createRadialGradient(x, y + dy, 0, x, y + dy, r); s.addColorStop(0, `rgba(0,0,255,${0.10 + 0.22 * hash(i + 0.4)})`); s.addColorStop(1, "rgba(0,0,255,0)"); g.fillStyle = s; g.fillRect(x - r, y + dy - r, r * 2, r * 2); }
    }
    for (let i = 0; i < 260; i++) {
      const x = hash(i + 10.1) * w, y = hash(i + 10.2) * h, a = (hash(i + 10.3) < 0.7 ? Math.PI / 2 : 0.4) + (hash(i + 10.4) - 0.5) * 1.1, l = 8 + 90 * hash(i + 10.5) ** 3;
      g.strokeStyle = `rgba(0,255,0,${0.25 + 0.75 * hash(i + 10.6) ** 2})`; g.lineWidth = 0.4 + 0.6 * hash(i + 10.7);
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + 3 * (hash(i + 10.8) - 0.5), y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    g.fillStyle = "rgb(255,0,0)";
    for (const n of score) { const y = h * (1 - (((angleOf(n.t) / TAU) % 1) + 1) % 1); for (const dy of [-h, 0, h]) if (Math.abs(y + dy - h / 2) < h / 2 + 3) { g.beginPath(); g.arc(placeOf(n) + 320, y + dy, 1.25, 0, 7); g.fill(); } }
  }, 2);
  map.colorSpace = THREE.NoColorSpace; map.wrapT = THREE.RepeatWrapping;
  const feet = [], upTo = [0];
  for (const n of score) {
    const v = (((angleOf(n.t) / TAU) % 1) + 1) % 1, m = [(placeOf(n) + 320) / 640, v, 0, 22 / 804, 22 / 804 / 1.25, 0.5, 0.5, 0.5];
    for (const dv of v < 0.02 ? [0, 1] : v > 0.98 ? [0, -1] : [0]) feet.push([m[0], v + dv, ...m.slice(2)]);
    upTo.push(feet.length);
  }
  const sheet = kit.marks(Math.max(1, feet.length), (i) => feet[i] ?? [-1, -1, 0, 0.01, 0.01, 0, 0, 0], {
    w: 1024, h: 1280,
    mark: `fn mark(q: vec2f, tone: f32, seed: f32, load: f32) -> vec4f { let d = length(q - 0.5) * 22.0; let foot = 1.0 - smoothstep(2.1, 3.3, d); let near = 0.85 * exp(-pow(max(d - 2.2, 0.0) / 3.2, 2.0)); return vec4f(foot, 1.0, 0.0, max(near, foot) * (1.0 - smoothstep(9.0, 11.0, d))); }`,
  });
  sheet.texture.wrapT = THREE.RepeatWrapping;

  const L = 303, drum = make(lathe([
    [-L - 70, 0, 3], [-L - 70, 13, 3], [-L - 66, 17, 3], [-L - 24, 17, 2], [-L - 24, 32, 1], [-L - 20, 36, 1], [-L - 12, 37, 2], [-L - 12, 112, 1], [-L - 21, 116, 2], [-L - 23, 118, 2], [-L - 23, 133, 1], [-L - 20, 137, 1], [-L - 9, 137, 1], [-L - 6, 134, 1], [-L - 5, 129, 1], [-L, 129, 1], [-L + 1, R, 0],
    [L - 1, R, 1], [L, 129, 1], [L + 5, 129, 1], [L + 6, 134, 1], [L + 9, 137, 1], [L + 20, 137, 1], [L + 23, 133, 2], [L + 23, 20, 3], [L + 25, 17, 3], [L + 62, 17, 3], [L + 66, 13, 3], [L + 66, 0, 3],
  ], 160, (x, y, z) => [x, y, z]), DRUM, { textures: { pins: sheet.texture, map } });
  stand.add(drum);

  // one pin, and all of them: each is driven out of the brass at its time
  const pinShape = (() => {
    const g = lathe([[-1.5, 2.75, 0], [PIN - 1.3, 2.5, 0], [PIN - 0.3, 1.7, 0], [PIN, 0, 0]], 10, (h, a, b) => [a, h, b]), i = new THREE.InstancedBufferGeometry();
    for (const n of ["position", "normal", "aux"]) i.setAttribute(n, g.getAttribute(n));
    i.setIndex(g.getIndex());
    i.setAttribute("pin", new THREE.InstancedBufferAttribute(Float32Array.from(score.length ? score.flatMap((n) => [placeOf(n), angleOf(n.t), n.t - SET, hash(n.t * 9 + n.k)]) : [0, 0, 1e9, 0]), 4));
    i.instanceCount = 1;
    return i;
  })();
  const now = T.uniform(0), PLACE = (what) => `fn pin${what}(p: vec3f, pin: vec4f, spin: f32, shift: f32, now: f32) -> vec3f {
    let a = pin.y - spin; let up = vec3f(0.0, sin(a), cos(a)); let on = vec3f(0.0, cos(a), -sin(a));
    let grown = smoothstep(0.0, ${GROW}, now - pin.z);
    ${what === "At" ? `return vec3f(pin.x + shift, 0.0, 0.0) + up * (${R}.0 + p.y - (1.0 - grown) * ${PIN + 1}) + vec3f(1.0, 0.0, 0.0) * p.x + on * p.z;` : "return vec3f(1.0, 0.0, 0.0) * p.x + up * p.y + on * p.z;"}
  }`;
  const pinArgs = (p) => ({ p, pin: T.attribute("pin", "vec4"), spin: U.spin, shift: U.shift, now });
  const pins = make(pinShape, PINS, { place: T.wgslFn(PLACE("At"))(pinArgs(T.positionGeometry)), normal: T.wgslFn(PLACE("Normal"))(pinArgs(T.attribute("normal", "vec3"))), aux: T.vec4(T.positionGeometry.y.div(PIN), 0, 0, 0) });
  stand.add(pins);

  // ---- the comb: one piece of steel, sawn into teeth, each of its own length
  const bend = T.uniformArray(new Array(TEETH).fill(0), "float");
  const comb = (() => {
    const s = new THREE.Shape(), w = 8.1, slot = (k) => (rootZ(clamp(k, 0, TEETH - 1)) + rootZ(clamp(k + 1, 0, TEETH - 1))) / 2, pts = [], left = toothX(0) - w, right = toothX(TEETH - 1) + w;
    pts.push([left - 5, FRONT - 5], [left, FRONT], [right, FRONT], [right + 5, FRONT - 5]);
    pts.push([right + 5, rootZ(TEETH - 1) + 2], [right, rootZ(TEETH - 1) - 1]);
    for (let k = TEETH - 1; k >= 0; k--) {
      const x = toothX(k), z = slot(k), y = slot(k - 1);
      if (k < TEETH - 1) pts.push([x + w + 0.9, z + 1.6], [x + w, z]);
      for (const f of [0.7, 0.4]) pts.push([x + w, lerp(TIP + 25, z, f)]);
      pts.push([x + w, TIP + 25], [x + 3.4, TIP + 7], [x + 2.5, TIP + 1.5], [x + 1.4, TIP], [x - 1.4, TIP], [x - 2.5, TIP + 1.5], [x - 3.4, TIP + 7], [x - w, TIP + 25]);
      for (const f of [0.4, 0.7]) pts.push([x - w, lerp(TIP + 25, y, f)]);
      if (k > 0) pts.push([x - w, y]);
    }
    pts.push([left, rootZ(0) - 1], [left - 5, rootZ(0) + 2]);
    pts.forEach(([x, z], i) => (i ? s.lineTo(x, -z) : s.moveTo(x, -z)));
    const g = new THREE.ExtrudeGeometry(s, { depth: 7.4, bevelEnabled: true, bevelThickness: 1.3, bevelSize: 1.3, bevelOffset: -1.3, bevelSegments: 1, curveSegments: 1 });
    const a = g.getAttribute("position"), nn = g.getAttribute("normal"), pos = [], nor = [], aux = [];
    for (let i = 0; i < a.count; i++) {
      const x = a.getX(i), z = -a.getY(i), y = a.getZ(i) - 8.7, k = clamp(Math.round(x / PITCH + (TEETH - 1) / 2), 0, TEETH - 1), along = clamp((rootZ(k) - 2 - z) / (rootZ(k) - 2 - TIP));
      pos.push(x, y, z); nor.push(nn.getX(i), nn.getZ(i), -nn.getY(i)); aux.push(k, along, rootZ(k) - TIP, 0);
    }
    g.dispose();
    const args = () => ({ p: T.positionGeometry, n: T.attribute("normal", "vec3"), a: T.attribute("aux", "vec4"), d: bend.element(T.int(T.attribute("aux", "vec4").x.add(0.5))) });
    return make(shape(pos, nor, aux), STEEL, {
      textures: { pins: sheet.texture },
      place: T.wgslFn("fn bent(p: vec3f, n: vec3f, a: vec4f, d: f32) -> vec3f { return p - vec3f(0.0, d * a.y * a.y * (3.0 - a.y) * 0.5, 0.0); }")(args()),
      normal: T.wgslFn("fn leant(p: vec3f, n: vec3f, a: vec4f, d: f32) -> vec3f { return normalize(n - vec3f(0.0, 0.0, 1.0) * n.y * d * (3.0 * a.y - 1.5 * a.y * a.y) / a.z * 1.6); }")(args()),
    });
  })();
  stand.add(comb);
  // the bed under it, dark between the teeth
  const bed = (() => {
    const g = new THREE.BoxGeometry(toothX(TEETH - 1) * 2 + 22, 18, FRONT - 92).toNonIndexed(), a = g.getAttribute("position"), n = g.getAttribute("normal"), pos = [], nor = [], aux = [];
    for (let i = 0; i < a.count; i++) { pos.push(a.getX(i), a.getY(i) - 21, a.getZ(i) + (FRONT + 92) / 2 - 3); nor.push(n.getX(i), n.getY(i), n.getZ(i)); aux.push(0, 0, 1, 3); }
    g.dispose();
    return make(shape(pos, nor, aux), STEEL, { textures: { pins: sheet.texture } });
  })();
  stand.add(bed);

  // ---- on the plate: the screw that is the button, the rider on the scale, the maker's note
  const knob = make(lathe([[0, KNOB.r - 1, 0], [1, KNOB.r, 1], [8, KNOB.r, 0], [10.5, KNOB.r - 3, 2], [10.5, 0.01, 2]], 96, (h, a, b, isN) => (isN ? [-a, h, -b].map((x, i) => (i === 1 ? x : -x)) : [a + KNOB.x, h, b + KNOB.z])), KNOBS);
  stand.add(knob);
  { const [o, a, b] = [[0, 0], [10, 0], [0, 10]].map(([x, z]) => onStage(KNOB.x + x, 10.5, KNOB.z + z)); U.face.value.set((a[0] - o[0]) / 9.5, (b[0] - o[0]) / 9.5, (o[1] - a[1]) / 6.7, (o[1] - b[1]) / 6.7); }
  // it is one of the screws that hold the comb to its bed; the strip hides the others while there are words
  SCREWS.forEach((x, i) => stand.add(make(lathe([[0, 14, 0], [2.2, 14, 0], [4.6, 11.5, 2], [5.2, 0.01, 2]], 48, (h, a, b, isN) => (isN ? [a, h, b] : [a + x, h, b + SCREW_Z]), x, 0.5 + i * 1.5), SCREW)));
  const rider = (() => {
    const s = new THREE.Shape([[0, 13], [4.9, -3], [4.9, -13], [-4.9, -13], [-4.9, -3]].map((p) => new THREE.Vector2(...p))), g = new THREE.ExtrudeGeometry(s, { depth: 5, bevelEnabled: true, bevelThickness: 1.8, bevelSize: 1.8, bevelOffset: -1.8, bevelSegments: 1 });
    const a = g.getAttribute("position"), n = g.getAttribute("normal"), pos = [], nor = [], aux = [];
    for (let i = 0; i < a.count; i++) { pos.push(a.getX(i), a.getZ(i) + 1.8, -a.getY(i)); nor.push(n.getX(i), n.getZ(i), -n.getY(i)); aux.push(0, 0, 0, 0); }
    g.dispose();
    return make(shape(pos, nor, aux), KNOBS.replace("var col = BRASS * e", "e += vec3f(0.35) * smoothstep(0.9, 1.0, n.y) * (0.7 + 0.6 * n1(pos.x * 2.0));\n  var col = BRASS * e"));
  })();
  const riderAt = T.uniform(new THREE.Vector3());
  rider.material.positionNode = T.positionGeometry.add(riderAt);
  stand.add(rider);
  U.tick.value.set((SCALE.x1 - SCALE.x0) / (end / (end < 100 ? 2 : 5)), end < 100 ? 5 : 6);

  const plate = new THREE.Group();
  stand.add(plate);
  const NOTE = { font: "mincho", weight: 600, color: "#c3c8c4", relief: -1, spacing: 0.06 };
  const title = kit.text(plate, song.title || " ", { ...NOTE, size: 18 }), artist = kit.text(plate, song.artist || " ", { ...NOTE, size: 12, weight: 500 });
  if (title.w > 190) title.scale.setScalar(190 / title.w);
  const noteX = 4;
  for (const t of [title, artist]) t.rotation.x = -Math.PI / 2;
  title.position.set(noteX + Math.min(190, title.w) / 2, 0.3, 237);
  const sign = (s) => { artist.set(s || " "); artist.position.set(noteX + 1 + artist.w / 2, 0.3, 258); };
  let says = null;

  // ---- the strip of card, and the shadow it throws on the metal
  const under = kit.layer(), cast = kit.shade(under, `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let d = sdBox(p - vec2f((u.flat.x + u.flat.y) * 0.5, 0.0), vec2f((u.flat.y - u.flat.x) * 0.5, ${STRIP.h / 2 - 4}.0), 4.0);
      return vec4f(0.05, 0.035, 0.03, 0.72 * (1.0 - smoothstep(-13.0, 15.0, d)) * u.on);
    }`, { w: 960, h: 170, x: 7, y: STRIP.y + 3, blend: "multiply", uniforms: { flat: [-380, 380], on: 0 } });
  const table = kit.layer({ fov: 22 });
  const bent = { k: 0, skew: 0 };
  const card = () => {
    const LEFT = 150, FLAT = 24, RIGHT = 230, n = LEFT + FLAT + RIGHT + 1, pos = new Float32Array(n * 18), nor = new Float32Array(n * 18), aux = new Float32Array(n * 24), index = [];
    for (let i = 0; i + 1 < n; i++) for (const k of [0, 2, 4]) { const a = i * 6 + k; index.push(a, a + 1, a + 6, a + 6, a + 1, a + 7); }
    const g = shape(pos, nor, aux, index), P = g.getAttribute("position"), N = g.getAttribute("normal"), A = g.getAttribute("aux");
    for (const x of [P, N, A]) x.setUsage(THREE.DynamicDrawUsage);
    const own = { ends: T.uniform(new THREE.Vector2()), run: T.uniform(0), free: T.uniform(0), mid: T.uniform(0), seed: T.uniform(0), curl: T.uniform(new THREE.Vector2()) };
    const mesh = make(g, CARD, { uniforms: own });
    mesh.material.transparent = true;
    table.add(mesh);
    const H = STRIP.h / 2, THICK = 0.8;
    const put = (i, s, p, t, w, m, turn) => {
      for (let k = 0; k < 6; k++) {
        const across = k === 0 || k === 2 || k === 3 ? H : -H, off = k < 2 ? 0 : k % 2 ? THICK : -THICK, j = i * 6 + k, sg = k < 2 ? 0 : k < 4 ? 1 : -1;
        P.array[j * 3] = p[0] + w[0] * across + m[0] * off; P.array[j * 3 + 1] = p[1] + w[1] * across + m[1] * off; P.array[j * 3 + 2] = p[2] + w[2] * across + m[2] * off;
        for (let q = 0; q < 3; q++) N.array[j * 3 + q] = sg ? w[q] * sg : m[q];
        A.array[j * 4] = s; A.array[j * 4 + 1] = across; A.array[j * 4 + 2] = turn; A.array[j * 4 + 3] = sg ? 1 : 0;
      }
    };
    /** A piece that leaves the flat part at `at` and goes on for `length`. how(d, turned) sets `bent`: how tightly it
     *  turns there, and how much askew. The axis it bends about always lies in the paper, so it stays paper. */
    const p = [0, 0, 0], t = [0, 0, 0], w = [0, 0, 0], q = [0, 0, 0], frame = [t, w, q], ax = [0, 0, 0];
    const tail = (count, at, dir, length, how, slot) => {
      p[0] = at; p[1] = p[2] = 0; t[0] = dir; t[1] = t[2] = 0; w[0] = w[2] = 0; w[1] = 1; q[0] = q[1] = 0; q[2] = 1;
      const ds = length / count;
      let turned = 0;
      for (let i = 1; i <= count; i++) {
        how((i - 0.5) * ds, turned);
        const c = Math.cos(bent.skew), s = Math.sin(bent.skew), sub = Math.max(1, Math.ceil((bent.k * ds) / 0.3)), e = ds / sub, a = bent.k * e, ca = Math.cos(a), sa = Math.sin(a);
        for (let g = 0; g < sub; g++) {
          for (let j = 0; j < 3; j++) { const x = (j + 1) % 3, y = (j + 2) % 3; ax[j] = (t[x] * q[y] - t[y] * q[x]) * c + t[j] * s; }
          for (let j = 0; j < 3; j++) p[j] += t[j] * e * 0.5;
          for (const u of frame) {
            const u0 = u[0], u1 = u[1], u2 = u[2], d = (ax[0] * u0 + ax[1] * u1 + ax[2] * u2) * (1 - ca);
            u[0] = u0 * ca + (ax[1] * u2 - ax[2] * u1) * sa + ax[0] * d; u[1] = u1 * ca + (ax[2] * u0 - ax[0] * u2) * sa + ax[1] * d; u[2] = u2 * ca + (ax[0] * u1 - ax[1] * u0) * sa + ax[2] * d;
          }
          for (let j = 0; j < 3; j++) p[j] += t[j] * e * 0.5;
          turned += a;
        }
        put(slot(i), at + dir * i * ds, p, t, w, q, turned);
      }
    };
    return {
      mesh, own,
      /** a…b lies flat; the paper goes on to `ends` on both sides */
      lay(a, b, ends, left, right) {
        for (let i = 0; i <= FLAT; i++) put(LEFT + i, lerp(a, b, i / FLAT), [lerp(a, b, i / FLAT), 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], 0);
        tail(LEFT, a, -1, Math.max(1, a - ends[0]), left, (i) => LEFT - i);
        tail(RIGHT, b, 1, Math.max(1, ends[1] - b), right, (i) => LEFT + FLAT + i);
        P.needsUpdate = N.needsUpdate = A.needsUpdate = true;
        own.ends.value.set(...ends);
      },
    };
  };
  const cards = [card(), card()];

  // ---- the words, pressed into it
  const letters = kit.layer(), LEAD = 0.5, HOLD = 1.6, SIZE = 47, MAX = 636;
  const words = { l: null, x: 0, a: 0, b: 0 }, going = { l: null, x: 0, a: 0, b: 0 };
  const wide = (l) => Math.min(MAX, [...l.text].reduce((a, c) => a + (c.charCodeAt(0) < 256 ? 0.55 : 1.03) * SIZE, 0)) / 2;
  const rest = (i) => [-370 - 8 * hash(i + 0.5), 374 + 8 * hash(i + 0.7)];
  const drift = (l, t) => 9 - 18 * clamp((t - l.start + 0.4) / (l.end - l.start + 1.4));
  const next = (l) => lines[l.i + 1], alone = (l) => !next(l) || next(l).start - l.end > HOLD + 0.8;
  // twice: the lower rim of the dent, which catches the light, and the ink in it
  for (const ink of [false, true]) kit.lyrics(letters, {
    font: "headline", weight: 700, size: SIZE, spacing: 0.03, color: ink ? "#93826a" : "#fffaf0", sungColor: ink ? "#120e0b" : "#fffaf0", rough: 0.5, relief: ink ? -0.12 : 0, lead: LEAD, hold: HOLD, tail: 0.6,
    place(text) { if (text.w > MAX) text.scale.setScalar(MAX / text.w); text.position.y = STRIP.y - (ink ? 0 : 1.1); },
  }, (c, s) => {
    const w = s.line === words.l ? words : s.line === going.l ? going : null, x = c.home.x * s.text.scale.x;
    if (!c.i) s.text.position.x = (w ? w.x : 0) + (ink ? 0 : 0.9);
    c.alpha = w ? (ink ? 1 : 0.8) * clamp((x + w.x - w.a) / 9) * clamp((w.b - x - w.x) / 9) : 0;
    c.rot = (s.seed - 0.5) * 0.018; c.y = (hash(s.seed * 91) - 0.5) * 1.2;
  });

  // ---- hands
  const seek = [onStage(SCALE.x0, 0, SCALE.z), onStage(SCALE.x1, 0, SCALE.z)], button = onStage(KNOB.x, 10, KNOB.z);
  kit.controls({ play: { x: button[0], y: button[1], r: 31 }, seek: { from: seek[0], to: seek[1], reach: 15 } });
  kit.post({ shadow: 0.5 });

  const look = [0, 0], deflect = bend.array;
  let hover = 0, on = 0, loud = 0;
  return {
    frame(m) {
      const t = m.t, big = peakAt(t);
      // ---- the cylinder has turned this far; the comb answers
      U.spin.value = (omega * t) % TAU; U.shift.value = shiftAt(t); U.progress.value = m.p; now.value = t;
      const set = setBy(t);
      pinShape.instanceCount = Math.max(1, set); pins.visible = set > 0; sheet.show(upTo[setBy(t - GROW * 0.5)]);
      const push = PUSH / (omega * (R + PIN));
      for (let k = 0; k < TEETH; k++) {
        const list = played[k];
        let lo = 0, hi = list.length;
        while (lo < hi) { const c = (lo + hi) >> 1; if (list[c] <= t) lo = c + 1; else hi = c; }
        const since = lo ? t - list[lo - 1] : 9, until = lo < list.length ? list[lo] - t : 9, pitch = 7 + 7 * (k / TEETH);
        deflect[k] = PUSH * (clamp(1 - until / push) + m.play * Math.cos(since * pitch * TAU) * Math.exp(-since / 0.2) * (since < 1.5 ? 1 : 0));
      }

      // ---- the light: it wanders a little, leans to the hand, and flares with the low notes
      look[0] = kit.follow(look[0], m.pointer.inside ? m.pointer.x : 0, 0.3, m.dt); look[1] = kit.follow(look[1], m.pointer.inside ? m.pointer.y : 0, 0.3, m.dt);
      loud = kit.follow(loud, m.bass, 0.05, m.dt);
      U.sun.value.set(look[0] * 0.55 + 70 * Math.sin(m.now * 0.23) + 24 * Math.sin(m.now * 0.61), -look[1] * 0.35 + 16 * Math.sin(m.now * 0.31 + 1));
      U.flare.value = loud * (0.22 + 0.78 * big) + 0.05 + 0.05 * Math.sin(m.now * 0.37 + 2);

      // ---- the strip: a new one rolls out behind the old one, which rolls up before it
      let l = null;
      for (const x of lines) { if (x.start - LEAD > t) break; l = x; }
      const sway = Math.sin(m.now * 0.9) * 0.5 + Math.sin(m.now * 1.7 + 1) * 0.3, pull = m.bass * big;
      const lay = (c, state, i, mid, half, x, wave, leaving) => {
        // wave: where the roll is that runs along the strip, from left to right
        const [r0, r1] = rest(i), ends = [r0 - 128 - big * (520 - 130 * hash(i + 0.9)), r1 + 134 + big * (505 - 150 * hash(i + 1.1))];
        const a = leaving ? Math.max(r0, wave) : r0, b = leaving ? r1 : Math.min(r1, wave), roll = leaving ? 0 : smooth((r1 - wave) / 60), rollLeft = leaving ? smooth((wave - r0) / 40) : 0;
        // Rolled up it is a tight roll. Let go, it springs up in a corkscrew: it bends about a line that leans, and once
        // half round, about one that stands.
        const way = (side, rolled) => (d, turn) => {
          const tight = 1 / (12 + d * 0.012), r = lerp(side < 0 ? 38 : 33, (side < 0 ? 38 : 33) + 6 * Math.sin(d * 0.011 + i), big) + 2 * sway, lean = lerp(0.10, 0.30, big) + 0.03 * sway + 0.05 * pull * Math.sin(m.now * 3 - d * 0.01);
          bent.k = lerp(smooth(d / 26) / r, tight, rolled);
          bent.skew = lerp(-side * lean * (1 + (side < 0 ? 1.3 : 1.08) * smooth((turn - 2.1) / 1.4)), 0, rolled);
        };
        c.mesh.visible = b - a > 1 || leaving || wave > r0 - 30;
        c.mesh.position.set(x, STRIP.y, 0);
        c.lay(a, Math.max(a + 0.5, b), ends, way(-1, rollLeft), way(1, roll));
        c.own.curl.value.set(b, leaving ? 0 : 1); c.own.free.value = half + 34; c.own.mid.value = mid; c.own.seed.value = (i * 3.7) % 17; c.own.run.value = 0;
        if (c.mesh.visible) shadow = shadow ? [Math.min(shadow[0], a + x), Math.max(shadow[1], b + x)] : [a + x, b + x];
        state.x = x; state.a = a + x + (leaving ? 14 : -20); state.b = b + x - (leaving ? -20 : 14);
      };
      words.l = going.l = null;
      let shadow = null;
      for (const c of cards) c.mesh.visible = false;
      if (!lines.length) { lay(cards[0], words, 1, 0, -60, 0, 999, false); cards[0].own.run.value = t * 9 + m.now * 1.5; }
      else if (l) {
        const come = kit.ease.inOut(clamp((t - l.start + LEAD) / 0.46) * 0.96 + 0.02), before = lines[l.i - 1];
        const gone = alone(l) ? kit.ease.inOut(clamp((t - l.end - HOLD) / 0.6)) : 0;
        if (gone < 1) {
          words.l = l;
          lay(cards[0], words, l.i, 0, wide(l), drift(l, t), gone ? lerp(-420, 420, gone) : lerp(-400, 410, come), gone > 0);
          if (gone > 0.9) cards[0].mesh.visible = false;
        }
        if (before && !alone(before) && come < 0.93) { going.l = before; lay(cards[1], going, before.i, 0, wide(before), drift(before, t), lerp(-400, 410, come) + 26, true); }
      }

      cast.visible = !!shadow;
      if (shadow) cast.set({ flat: shadow, on: clamp((shadow[1] - shadow[0]) / 60) });

      // ---- the rider, the button, the note
      riderAt.value.set(lerp(SCALE.x0, SCALE.x1, m.p), 0, SCALE.z + 14);
      on = kit.follow(on, m.playing ? 1 : 0, 0.05, m.dt); hover = kit.follow(hover, m.hover === "play" ? 1 : 0, 0.08, m.dt);
      U.on.value = on > 0.5 ? 1 : 0; U.hover.value = hover; knob.position.y = -2.4 * hover - (m.pointer.down ? 2 * hover : 0);
      const text = m.pointer.inside && m.hover ? `${kit.time(t)} / ${kit.time(m.duration)}` : song.artist;
      if (text !== says) { says = text; sign(text); }
    },
  };
}
