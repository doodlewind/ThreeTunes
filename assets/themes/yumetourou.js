export const about = {
  name: "一绳两灯",
  note: "桌上一盏会转的纸灯笼，每唱一句转过一面，红绳从它脚下牵向另一盏小灯。",
  palette: ["#1c2733", "#587b96", "#f8dca0", "#d63a35"],
};

export default function ({ THREE, kit }) {
  const song = kit.song;
  const lines = song.lines || [];
  const { clamp, lerp } = kit;

  // ---------------------------------------------------------------- the song's shape
  // keyframes [time, value], eased between
  const track = (t, keys) => {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      const [t1, v1] = keys[i];
      if (t < t1) {
        const [t0, v0] = keys[i - 1];
        const x = (t - t0) / (t1 - t0);
        return lerp(v0, v1, x * x * (3 - 2 * x));
      }
    }
    return keys[keys.length - 1][1];
  };
  const OPEN = [[0, 0.1], [20, 0.2], [53.5, 0.2], [57, 0.6], [61, 0.6], [64, 0.1], [88, 0.2], [92, 0.85], [110, 0.9], [112.6, 1], [117, 1], [126, 0.2]];
  const RAIN = [[63, 0], [66.5, 1], [75.4, 1], [77.3, 0]];
  // the comet: how much of it there is, how wide its tail opens, where its head is (x)
  const COMET = [[54, 0], [55.6, 0.9], [60.8, 0.9], [63, 0], [89.4, 0], [91.4, 1], [117.5, 1], [124, 0]];
  const FAN = [[54, 0.2], [60, 0.4], [63, 0.4], [80, 0.3], [90, 0.35], [103, 0.8], [112.6, 1]];
  const HEAD = [[54, 400], [62.6, -390], [66, -390], [80, 400], [89.4, 400], [104, 60], [113, -400]];
  const SPLIT = [[92.5, 0], [101, 1]];
  const SPLIT_ON = [[92.5, 0], [94, 1], [104, 1], [106.5, 0]];
  const LAMPS = [[54, 0], [55, 1], [61.5, 1], [64, 0], [89.5, 0], [90.5, 1], [120, 1], [125, 0]];

  // ---------------------------------------------------------------- where things stand
  const W = 246, H = 300;
  const CENTER = { x: -200, y: -20, z: -W / 2 };
  const YAW = -0.2;
  const EYE = 270 / Math.tan(Math.PI / 12); // distance of the camera of the 3D layer
  const SEEK = { a: 0, b: 318, y: -200 };
  const PLAY = { x: 372, y: -158 };

  // ---------------------------------------------------------------- the spilled water under both lanterns
  const back = kit.layer();
  const puddle = kit.shade(back, `
    fn blob(q: vec2f, c: vec2f, r: vec2f, seed: f32) -> f32 {
      let d = (q - c) / r;
      let a = normalize(d + vec2f(0.0001, 0.0));
      return length(d) + 0.26 * (noise(a * 1.7 + seed) - 0.5) + 0.08 * (noise(q * 0.06 + seed) - 0.5);
    }
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let k = min(blob(p, vec2f(-190.0, 0.0), vec2f(212.0, 40.0), 3.0), blob(p, vec2f(370.0, -16.0), vec2f(58.0, 19.0), 11.0));
      let a = 1.0 - smoothstep(0.84, 1.0, k);
      let n1 = noise(vec2f(p.x * 0.026, p.y * 0.20 + u.now * 0.45));
      let n2 = noise(vec2f(p.x * 0.055 + 40.0, p.y * 0.42 - u.now * 0.6));
      let wave = n1 * 0.6 + n2 * 0.4;
      var c = mix(vec3f(0.09, 0.20, 0.29), vec3f(0.23, 0.42, 0.54), smoothstep(0.30, 0.78, wave));

      // the wood, then the lit paper, upside down in the water
      let dx = (p.x + 200.0 + (n1 - 0.5) * 30.0) / 128.0;
      let under = 1.0 - smoothstep(-24.0, -14.0, p.y);
      let bands = 0.40 + 0.75 * smoothstep(0.35, 0.70, wave);
      let warm = exp(-dx * dx * dx * dx) * bands * u.flame;
      c = mix(c, vec3f(0.14, 0.10, 0.09), exp(-dx * dx * dx * dx) * (1.0 - under) * 0.7);
      c = mix(c, vec3f(0.98, 0.70, 0.36), clamp(warm * under * 0.85, 0.0, 0.92));
      let ex = (p.x - 370.0) / 32.0;
      c = mix(c, vec3f(0.98, 0.68, 0.34), exp(-ex * ex) * bands * 0.6 * step(p.y, -10.0));
      // what the comet leaves on the water
      let ribbon = smoothstep(0.52, 0.74, n2) * u.comet * (1.0 - under * 0.6);
      c = mix(c, mix(vec3f(0.42, 0.80, 0.96), vec3f(0.72, 0.36, 0.70), smoothstep(-120.0, -20.0, p.x)), ribbon * 0.6);

      // rain, only here
      var rings = 0.0;
      for (var i = 0; i < 9; i++) {
        let s = f32(i) * 5.17;
        let tt = u.t * 1.1 + hash1(s);
        let id = floor(tt);
        let f = fract(tt);
        let at = vec2f(-190.0 + 370.0 * (hash1(s + id * 1.7) - 0.5), 62.0 * (hash1(s + id * 2.9 + 4.0) - 0.5));
        let dist = length((p - at) * vec2f(1.0, 2.7));
        rings += (1.0 - smoothstep(0.4, 2.2, abs(dist - f * 28.0))) * (1.0 - f);
      }
      c = mix(c, vec3f(0.80, 0.91, 0.96), clamp(rings * u.rain, 0.0, 0.85));

      // the swollen edge catches the light
      let lip = smoothstep(0.76, 0.87, k) * (1.0 - smoothstep(0.90, 0.99, k));
      c = mix(c, vec3f(0.66, 0.82, 0.90), lip * (0.30 + 0.35 * smoothstep(-10.0, 25.0, p.y)));
      return vec4f(c, a * 0.94);
    }`, { w: 880, h: 116, x: 0, y: -186, uniforms: { flame: 1, comet: 0, rain: 0 } });

  // ---------------------------------------------------------------- the comet over the desktop
  // painted, not only light, so that it also shows on a white document
  const comet = kit.shade(back, `
    fn tint(v: f32) -> vec3f {
      var c = mix(vec3f(0.72, 0.92, 1.0), vec3f(0.25, 0.68, 0.93), smoothstep(0.0, 0.14, v));
      c = mix(c, vec3f(0.69, 0.27, 0.66), smoothstep(0.24, 0.40, v));
      c = mix(c, vec3f(0.12, 0.60, 0.62), smoothstep(0.50, 0.64, v));
      c = mix(c, vec3f(0.14, 0.31, 0.72), smoothstep(0.74, 0.92, v));
      return c;
    }
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let bend = p.x - 260.0;
      let y0 = 214.0 - 0.00019 * bend * bend;
      let slope = 0.00038 * bend;
      let n = (y0 - p.y) / sqrt(1.0 + slope * slope);
      let s = p.x - u.head;
      let sp = max(s, 0.0);
      let w = 3.0 + 205.0 * u.fan * (1.0 - exp(-sp * 0.0024));
      let v = n / w;
      let front = smoothstep(-3.0, 6.0, s);
      let flow = s * 0.006 - u.t * 0.12;
      let g1 = noise(vec2f(v * 11.0, flow));
      let g2 = noise(vec2f(v * 38.0 + 7.0, flow * 1.8));
      let g3 = noise(p * 0.10);
      let brush = g1 * 0.55 + g2 * 0.30 + g3 * 0.15;
      let across = smoothstep(-0.10, 0.05, v) * (1.0 - smoothstep(0.62, 1.12, v + (brush - 0.5) * 0.5));
      let along = exp(-sp / 760.0) * smoothstep(0.0, 60.0, s);
      var a = across * along * smoothstep(0.22, 0.62, brush + 0.16 * (1.0 - v)) * 0.90;
      var c = tint(clamp(v + (g1 - 0.5) * 0.12, 0.0, 1.0)) * (0.86 + 0.28 * g2);

      // grains of ice
      let dq = vec2f(s, n) / 8.0;
      let dr = hash21(floor(dq) + 17.0);
      let dd = length(fract(dq) - 0.25 - 0.5 * hash22(floor(dq) + 5.0)) * 8.0;
      let dust = (1.0 - smoothstep(0.5, 1.1 + dr, dd)) * step(0.80, dr) * across * front * smoothstep(20.0, 140.0, s);
      c = mix(c, vec3f(0.86, 0.97, 1.0), dust * 0.9);
      a = max(a, dust * 0.9 * along);

      // the bright spine and the head
      let spine = exp(-abs(n) / (1.8 + sp * 0.007)) * front * exp(-sp / 520.0);
      let blue = exp(-abs(n) / (5.0 + sp * 0.014)) * front * exp(-sp / 420.0);
      let d = length(vec2f(s, n));
      let glow = exp(-d / 10.0);
      // where only this light is visible, its colour is clean blue, without the brush marks of the tail
      let shine = max(blue * 0.9, clamp(glow * 1.7, 0.0, 1.0));
      c = mix(c, vec3f(0.30, 0.70, 0.96), clamp(shine / (shine + a * 0.8 + 0.0001), 0.0, 1.0));
      c = mix(c, vec3f(0.93, 0.99, 1.0), clamp(spine * 1.1 + (1.0 - smoothstep(2.5, 6.5, d)), 0.0, 1.0));
      a = max(a, max(blue * 0.9, max(spine, clamp(glow * 1.7, 0.0, 1.0))));

      // the piece that breaks away
      let k = clamp((250.0 - s) / 190.0, 0.0, 1.0);
      let path = 84.0 * u.split * k * k;
      let piece = (1.0 - smoothstep(0.9, 2.3, abs(n - path) / (1.0 + k))) * step(60.0, s) * step(s, 250.0) * k;
      let ember = 1.0 - smoothstep(2.0, 6.0, length(vec2f(s - 60.0, n - 84.0 * u.split)));
      c = mix(c, vec3f(0.30, 0.60, 0.96), piece * u.piece);
      c = mix(c, vec3f(0.94, 0.28, 0.20), ember * u.piece);
      a = max(a, max(piece, ember) * u.piece);

      // gone before the stage ends
      let edge = (1.0 - smoothstep(375.0, 462.0, abs(p.x) + (g1 - 0.5) * 50.0)) * (1.0 - smoothstep(222.0, 258.0, abs(p.y)));
      let west = 1.0 - smoothstep(420.0, 462.0, abs(p.x));
      return vec4f(c, clamp(a * select(edge, west, p.x < 0.0) * u.amount, 0.0, 1.0));
    }`, { uniforms: { head: 400, fan: 0.3, split: 0, piece: 0, amount: 0 } });

  // ---------------------------------------------------------------- the little lanterns that rise
  const lampTexture = kit.canvas(192, 192, (g) => {
    const halo = g.createRadialGradient(96, 104, 20, 96, 104, 84);
    halo.addColorStop(0, "rgba(255,160,70,0.34)");
    halo.addColorStop(1, "rgba(255,130,50,0)");
    g.fillStyle = halo;
    g.fillRect(0, 0, 192, 192);
    g.strokeStyle = "#4a2c1c";
    g.lineWidth = 5;
    g.beginPath();
    g.arc(96, 58, 25, Math.PI, 0);
    g.stroke();
    const body = g.createLinearGradient(0, 62, 0, 144);
    body.addColorStop(0, "#f0a04c");
    body.addColorStop(0.65, "#fff0c2");
    body.addColorStop(1, "#ffd080");
    g.fillStyle = body;
    g.fillRect(62, 62, 60, 82);
    g.fillStyle = "#d98f45";
    g.fillRect(122, 62, 11, 80);
    g.fillStyle = "#4a2c1c";
    g.fillRect(59, 60, 5, 86);
    g.fillRect(119, 60, 5, 86);
    g.fillRect(131, 60, 3, 82);
    g.fillRect(52, 56, 88, 8);
    g.fillStyle = "#6d452c";
    g.fillRect(53, 143, 86, 8);
    g.fillStyle = "#cf352f";
    g.fillRect(94, 150, 3, 10);
    g.beginPath();
    g.moveTo(92, 158);
    g.lineTo(99, 158);
    g.lineTo(103, 180);
    g.lineTo(88, 180);
    g.closePath();
    g.fill();
  });
  // [launch time, where it drifts to, size]
  const rising = [];
  for (let i = 0; i < 36; i++) {
    const at = i < 4 ? 54.8 + i * 1.2 : i < 24 ? 90.4 + (i - 4) * 1.08 : 111.8 + (i - 24) * 0.24;
    const left = i % 4 === 3;
    const x = left ? -404 + 14 * (kit.hash(i * 2.3) - 0.5) : 66 + 335 * ((i * 0.618 + 0.2 * kit.hash(i)) % 1);
    rising.push({ at, x, size: left ? 50 : 52 + 32 * kit.hash(i * 5.1 + 2) });
  }
  const LIFE = 9.5;
  let lampGate = 0;
  kit.particles(back, rising.length, { shape: lampTexture, blend: "normal", color: "#ffffff", size: 60 }, (p, i, m) => {
    const r = rising[i];
    const age = (m.t - r.at) / LIFE;
    const on = age > 0 && age < 1;
    const a = clamp(age);
    const out = kit.ease.out(clamp(a * 1.7));
    p.vx = p.vy = p.vz = 0;
    p.spin = 0;
    p.z = 0;
    p.x = lerp(-190, r.x, out) + Math.sin(m.now * 0.8 + i * 1.9) * 5 * out;
    p.y = lerp(-60, 226, Math.pow(a, 1.15));
    p.rot = Math.sin(m.now * 1.1 + i) * 0.07;
    p.size = r.size * (0.75 + 0.25 * out);
    p.alpha = on ? clamp(a * 25) * (1 - clamp((a - 0.78) / 0.2)) * lampGate : 0;
  });

  // the warm light it throws in the chorus
  const halo = kit.shade(back, `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let d = max(sdBox(p, vec2f(120.0, 145.0), 30.0), 0.0);
      let a = exp(-d / 40.0) * (1.0 - smoothstep(45.0, 105.0, d));
      return vec4f(vec3f(0.95, 0.60, 0.32), a * 0.22 * u.flame);
    }`, { w: 470, h: 520, x: -200, y: -10, blend: "add", uniforms: { flame: 1 } });

  // ---------------------------------------------------------------- the red cord: progress
  const CORD_X = 120;
  const cord = kit.shade(back, `
    fn line(x: f32) -> f32 {
      let still = 1.0 - smoothstep(140.0, 205.0, x);
      return (3.6 * sin(x * 0.024 + u.now * 0.6) + 1.6 * sin(x * 0.053 - u.now * 0.8)) * still + 19.0 * (1.0 - smoothstep(-205.0, -125.0, x));
    }
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let y = p.y - line(p.x);
      let done = 1.0 - smoothstep(u.at - 1.0, u.at + 1.0, p.x);
      let thick = mix(2.9, 4.0, done) + u.hover * 0.7;
      let body = inside(max(abs(y) - thick, p.x - 228.0));
      let braid = abs(fract((p.x + abs(y) * 1.6) / 8.0) - 0.5) * 2.0;
      var c = mix(vec3f(0.56, 0.19, 0.20), vec3f(0.88, 0.23, 0.20), done);
      c = mix(c * 0.66, c, smoothstep(0.12, 0.45, braid));
      c = mix(c, vec3f(0.98, 0.80, 0.52), done * smoothstep(0.86, 0.96, braid) * 0.8);
      c *= 0.84 + 0.24 * clamp(y / 3.0, -1.0, 1.0);
      var o = vec4f(c, body);

      // the knot: two loops and a wrapped heart
      let k = (p - vec2f(u.at, line(u.at))) / (1.15 + 0.16 * u.hover + 0.07 * u.beat * u.play);
      let l1 = abs(length((k - vec2f(-8.0, 6.0)) * vec2f(0.85, 1.15)) - 6.2) - 2.0;
      let l2 = abs(length((k - vec2f(8.0, 6.0)) * vec2f(0.85, 1.15)) - 6.2) - 2.0;
      let t1 = sdSegment(k, vec2f(0.0, 0.0), vec2f(-6.0, -13.0)) - 1.7;
      let t2 = sdSegment(k, vec2f(0.0, 0.0), vec2f(6.0, -14.0)) - 1.7;
      let bow = min(min(l1, l2), min(t1, t2));
      o = over(o, vec4f(0.34, 0.07, 0.08, inside(bow - 1.1)));
      o = over(o, vec4f(vec3f(0.93, 0.27, 0.22) * (0.94 + 0.10 * clamp(k.y / 8.0, -1.0, 1.0)), inside(bow)));
      let heart = sdBox(k - vec2f(0.0, 1.0), vec2f(4.6, 4.6), 2.4);
      o = over(o, vec4f(0.34, 0.07, 0.08, inside(heart - 1.2)));
      o = over(o, vec4f(1.0, 0.86, 0.58, inside(heart)));
      return o;
    }`, { w: 480, h: 80, x: CORD_X, y: SEEK.y, uniforms: { at: 0, hover: 0 } });

  // ---------------------------------------------------------------- the small lantern: play
  const button = kit.shade(back, `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let q = p / 1.3;
      let box = sdBox(q, vec2f(23.0, 27.0), 1.0);
      let lit = 0.84 + 0.08 * u.play + 0.10 * u.hover + 0.03 * sin(u.now * 5.0) * u.play;
      var o = vec4f(1.0, 0.58, 0.24, exp(-max(box, 0.0) / 7.0) * (0.12 + 0.26 * u.hover) * (1.0 - smoothstep(4.0, 24.0, box)));
      let wood = vec3f(0.30, 0.18, 0.12);
      let ink = vec3f(0.72, 0.13, 0.12);

      // handle with a red grip
      let hq = (q - vec2f(0.0, 36.0)) * vec2f(1.0, 0.92);
      let bow = max(abs(length(hq) - 18.0) - 1.8, -hq.y);
      o = over(o, vec4f(wood * (1.0 + 0.5 * smoothstep(17.0, 19.5, length(hq))), inside(bow)));
      let grip = max(abs(length(hq) - 18.0) - 2.5, abs(hq.x) - 7.0);
      o = over(o, vec4f(0.84, 0.22, 0.19, inside(max(grip, -hq.y))));

      // side and front paper
      let side = sdBox(q - vec2f(27.5, 0.5), vec2f(4.0, 25.5), 0.2);
      o = over(o, vec4f(vec3f(0.80, 0.50, 0.25) * lit, inside(side)));
      let g = length((q - vec2f(0.0, -7.0)) / vec2f(27.0, 38.0));
      let sheet = mix(vec3f(1.0, 0.94, 0.76), vec3f(0.95, 0.68, 0.36), clamp(g, 0.0, 1.0)) * lit * (0.95 + 0.05 * paper(p * 2.0));
      o = over(o, vec4f(sheet, inside(box)));
      let posts = min(sdBox(vec2f(abs(q.x) - 23.0, q.y), vec2f(1.7, 29.0), 0.4), sdBox(q - vec2f(31.5, 0.0), vec2f(1.1, 28.0), 0.2));
      let rims = sdBox(vec2f(q.x, abs(q.y) - 26.5), vec2f(23.0, 1.3), 0.2);
      o = over(o, vec4f(wood, inside(min(posts, rims))));

      // lid and foot
      let roof = sdBox(q - vec2f(3.0, 34.5), vec2f(25.0 , 2.4), 1.0);
      let lid = sdBox(q - vec2f(2.5, 30.5), vec2f(33.0, 2.6), 0.8);
      let foot = sdBox(q - vec2f(2.5, -32.0), vec2f(34.0, 5.0), 1.0);
      o = over(o, vec4f(wood * 0.85, inside(roof)));
      o = over(o, vec4f(wood * (1.05 + 0.7 * smoothstep(31.0, 33.0, q.y)), inside(lid)));
      o = over(o, vec4f(mix(wood * 0.8, vec3f(0.56, 0.38, 0.25), smoothstep(-33.0, -31.5, q.y)), inside(foot)));

      // two tassels
      let tq = vec2f(abs(q.x - 2.5) - 30.0, q.y);
      let thread = sdBox(tq - vec2f(0.0, 23.0), vec2f(0.7, 5.0), 0.1);
      let skirt = sdBox(tq - vec2f(0.0, 10.0), vec2f(2.2 + 0.09 * (18.0 - tq.y), 8.0), 0.8);
      o = over(o, vec4f(0.82, 0.21, 0.18, inside(min(thread, skirt))));

      let tri = max(-q.x - 7.0, abs(q.y) * 0.86 + q.x * 0.5 - 5.6);
      let bars = sdBox(vec2f(abs(q.x) - 5.6, q.y), vec2f(2.5, 10.0), 0.6);
      o = over(o, vec4f(ink, inside(tri) * (1.0 - u.play)));
      o = over(o, vec4f(ink, inside(bars) * u.play));
      return o;
    }`, { w: 130, h: 170, x: PLAY.x, y: PLAY.y, uniforms: { hover: 0 } });
  kit.controls({
    play: { x: PLAY.x, y: PLAY.y + 2, r: 44 },
    seek: { from: [SEEK.a, SEEK.y], to: [SEEK.b, SEEK.y], reach: 20 },
  });

  // ---------------------------------------------------------------- the big lantern
  // shell: lid, handle, tassels and foot stand still; drum: the paper box turns inside them
  const stage = kit.layer({ fov: 30 });
  stage.add(new THREE.HemisphereLight("#a9c3d6", "#c8743a", 1.7));
  const moon = new THREE.DirectionalLight("#e2eef5", 2.1);
  moon.position.set(-420, 520, 460);
  stage.add(moon);

  const shell = new THREE.Group();
  const drum = new THREE.Group();
  stage.add(shell, drum);

  const washi = [0, 1].map((k) => kit.canvas(512, 640, (g, w, h) => {
    const r = (n) => kit.hash(n + k * 1000);
    g.fillStyle = "#f3bd74";
    g.fillRect(0, 0, w, h);
    const fire = g.createRadialGradient(w / 2, h * 0.6, 20, w / 2, h * 0.54, h * 0.62);
    fire.addColorStop(0, "#fff3d0");
    fire.addColorStop(0.45, "#fde6b2");
    fire.addColorStop(0.8, "#f6c983");
    fire.addColorStop(1, "rgba(236,164,88,0.9)");
    g.fillStyle = fire;
    g.fillRect(0, 0, w, h);
    // long fibres in the paper
    for (let i = 0; i < 240; i++) {
      const x = r(i) * w, y = r(i + 300) * h, a = r(i + 600) * 6.3, l = 12 + r(i + 900) * 46;
      g.strokeStyle = i % 3 ? "rgba(255,250,228,0.34)" : "rgba(170,100,48,0.14)";
      g.lineWidth = 0.7 + r(i + 77) * 1.1;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + r(i + 40) * 14 - 7, y + Math.sin(a) * l * 0.5, x + Math.cos(a + 0.4) * l, y + Math.sin(a + 0.4) * l);
      g.stroke();
    }
    // printed waves along the foot
    g.lineWidth = 2;
    for (let row = 0; row < 3; row++) {
      for (let i = -1; i < 10; i++) {
        const x = i * 58 + (row % 2) * 29, y = h - 34 + row * 17;
        for (let ring = 0; ring < 3; ring++) {
          g.strokeStyle = `rgba(150,62,38,${0.36 - ring * 0.08})`;
          g.beginPath();
          g.arc(x, y, 28 - ring * 8, Math.PI, 0);
          g.stroke();
        }
      }
    }
    // the shade of the frame and of the lid on the paper
    for (const [x0, y0, x1, y1] of [[0, 0, 34, 0], [w, 0, w - 34, 0], [0, 0, 0, 46]]) {
      const s = g.createLinearGradient(x0, y0, x1, y1);
      s.addColorStop(0, "rgba(110,48,20,0.5)");
      s.addColorStop(1, "rgba(110,48,20,0)");
      g.fillStyle = s;
      g.fillRect(0, 0, w, h);
    }
  }));
  const sheet = new THREE.PlaneGeometry(W - 6, H);
  const faces = [0, 1, 2, 3].map((k) => {
    const mat = new THREE.MeshBasicMaterial({ map: washi[k % 2] });
    const mesh = new THREE.Mesh(sheet, mat);
    const a = k * Math.PI / 2;
    mesh.position.set(Math.sin(a) * (W / 2 - 4), 0, Math.cos(a) * (W / 2 - 4));
    mesh.rotation.y = a;
    drum.add(mesh);
    return { mat, a };
  });

  const grain = kit.canvas(512, 128, (g, w, h) => {
    g.fillStyle = "#e6dcd2";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      const y = kit.hash(i + 5000) * h, b = (kit.hash(i + 5100) - 0.5) * 12;
      g.strokeStyle = i % 4 ? `rgba(70,40,24,${0.08 + 0.2 * kit.hash(i + 5200)})` : "rgba(255,246,232,0.4)";
      g.lineWidth = 0.6 + kit.hash(i + 5300) * 1.8;
      g.beginPath();
      g.moveTo(0, y);
      g.bezierCurveTo(w * 0.3, y + b, w * 0.7, y - b, w, y + b * 0.4);
      g.stroke();
    }
  });
  const wood = new THREE.MeshStandardMaterial({ color: "#6b432d", roughness: 0.7, map: grain });
  const dark = new THREE.MeshStandardMaterial({ color: "#4d2f21", roughness: 0.65, map: grain });
  const pale = new THREE.MeshStandardMaterial({ color: "#a0714b", roughness: 0.8, map: grain });
  const brass = new THREE.MeshStandardMaterial({ color: "#d2a460", roughness: 0.45, metalness: 0.15 });
  const add = (parent, geometry, material, x, y, z) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const box = (parent, w, h, d, x, y, z, mat = wood) => add(parent, new THREE.BoxGeometry(w, h, d), mat, x, y, z);

  // the turning frame
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) box(drum, 11, H + 4, 11, sx * (W / 2 - 4), 0, sz * (W / 2 - 4));
    for (const y of [H / 2 - 4, -H / 2 + 4]) {
      box(drum, W - 8, 8, 8, 0, y, sx * (W / 2 - 4));
      box(drum, 8, 8, W - 8, sx * (W / 2 - 4), y, 0);
    }
  }
  // foot
  box(shell, 280, 12, 280, 0, -159, 0, pale);
  box(shell, 256, 11, 256, 0, -170, 0, dark);
  // lid, low roof, the beam that carries the paper tag
  box(shell, 284, 13, 284, 0, 159, 0, wood);
  const roof = add(shell, new THREE.CylinderGeometry(96, 184, 24, 4, 1), dark, 0, 177, 0);
  roof.rotation.y = Math.PI / 4;
  box(shell, 384, 10, 12, 25, 172, 0, wood);
  for (const x of [-168, 218]) box(shell, 5, 13, 15, x, 172, 0, brass);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(shell, 22, 15, 22, sx * 132.5, 159, sz * 132.5, brass);

  // handle: a bent branch with a grip of red cord
  const v3 = (x, y) => new THREE.Vector3(x, y, 0);
  const arch = new THREE.CatmullRomCurve3([v3(-106, 168), v3(-103, 206), v3(-70, 246), v3(0, 262), v3(70, 246), v3(103, 206), v3(106, 168)]);
  add(shell, new THREE.TubeGeometry(arch, 56, 6, 10), wood, 0, 0, 0);
  for (const x of [-106, 106]) add(shell, new THREE.CylinderGeometry(10, 11, 14, 14), brass, x, 184, 0);
  const wrap = kit.canvas(256, 32, (g, w, h) => {
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "rgba(70,0,0,0.55)";
    g.lineWidth = 3;
    for (let x = -32; x < w + 32; x += 16) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + 8, h);
      g.stroke();
    }
  });
  const redWrap = new THREE.MeshStandardMaterial({ color: "#cf352f", roughness: 0.8, map: wrap });
  const grip = new THREE.CatmullRomCurve3([v3(-36, 257.5), v3(0, 262), v3(36, 257.5)]);
  add(shell, new THREE.TubeGeometry(grip, 20, 9, 12), redWrap, 0, 0, 0);

  // tassels at the two front corners
  const silk = kit.canvas(128, 64, (g, w, h) => {
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 4) {
      g.fillStyle = `rgba(60,0,0,${0.15 + 0.45 * kit.hash(x + 9000)})`;
      g.fillRect(x, 0, 2, h);
    }
  });
  const red = new THREE.MeshStandardMaterial({ color: "#cf352f", roughness: 0.7 });
  const thread = new THREE.MeshStandardMaterial({ color: "#d63a35", roughness: 0.8, map: silk });
  const tassels = [-1, 1].map((sx) => {
    const g = new THREE.Group();
    g.position.set(sx * 137, 152, 137);
    shell.add(g);
    add(g, new THREE.CylinderGeometry(1.5, 1.5, 28, 8), red, 0, -14, 0);
    add(g, new THREE.SphereGeometry(7, 16, 12), red, 0, -31, 0);
    add(g, new THREE.CylinderGeometry(5, 5, 6, 16), brass, 0, -40, 0);
    add(g, new THREE.CylinderGeometry(5, 9.5, 48, 18), thread, 0, -67, 0);
    return g;
  });

  // ---------------------------------------------------------------- one line, one side
  // Each line turns the paper by a quarter; after the last one it turns once more, to the title.
  const lastEnd = lines.length ? lines[lines.length - 1].end : 0;
  const cues = lines.map((l) => l.start);
  if (lines.length) cues.push(lastEnd + 2.4);
  const turnsAt = (t) => {
    let n = 0;
    for (let i = 0; i < cues.length; i++) {
      const long = i === cues.length - 1 ? 1.6 : 0.62;
      const x = (t - cues[i] + 0.5) / long;
      if (x <= 0) break;
      n += kit.ease.inOut(clamp(x));
    }
    return n;
  };
  let turns = 0, sway = YAW, bob = 0;
  const visible = (angle) => {
    const c = Math.cos(angle);
    return Math.abs(angle) > Math.PI / 2 ? 0 : clamp((c - 0.12) / 0.3);
  };
  const lay = (text, angle, x, y) => {
    const a = angle + sway, r = W / 2 + 1;
    text.position.set(
      CENTER.x + Math.sin(a) * r + Math.cos(a) * x,
      CENTER.y + bob + y,
      CENTER.z + Math.cos(a) * r - Math.sin(a) * x,
    );
    text.rotation.y = a;
  };

  kit.lyrics(stage, {
    font: "brush", weight: 700, size: 38, vertical: true, max: 256, spacing: 0.04, lineHeight: 1.34,
    color: "#3b2820", sungColor: "#b11a1c", lead: 0.5, tail: 0.5, hold: 1.2,
    place(text) {
      text.scale.setScalar(Math.min(1, 194 / text.w, 258 / text.h));
    },
  }, (c, s) => {
    const angle = (s.line.i + 1 - turns) * Math.PI / 2;
    lay(s.text, angle, 0, 9);
    c.x = 0;
    c.y = 0;
    c.rot = (s.seed - 0.5) * 0.05;
    c.scale = 1 + 0.09 * Math.sin(Math.PI * s.sung);
    c.alpha = visible(angle) * (1 - s.leave);
  });

  // two folded paper cranes as shadows on the paper while nobody sings, one red cord between them
  const crane = (mirrored) => kit.canvas(320, 400, (g) => {
    // in profile, facing right; soft at the edge like a cast shadow
    if (mirrored) {
      g.translate(320, 0);
      g.scale(-1, 1);
    }
    g.lineCap = g.lineJoin = "round";
    const fold = (color, pts) => {
      g.fillStyle = g.strokeStyle = g.shadowColor = color;
      g.shadowBlur = 5;
      g.lineWidth = 3;
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
      g.fill();
      g.stroke();
    };
    const stroke = (color, width, pts) => {
      g.strokeStyle = color;
      g.shadowBlur = 0;
      g.lineWidth = width;
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.stroke();
    };
    fold("#96562f", [[128, 250], [206, 256], [190, 58]]); // far wing, one sheet thinner
    fold("#64270f", [[14, 158], [122, 254], [160, 322]]); // tail
    fold("#64270f", [[160, 324], [178, 246], [258, 132], [272, 146]]); // neck
    fold("#64270f", [[256, 130], [276, 142], [308, 186], [262, 158]]); // head and beak
    fold("#64270f", [[104, 262], [160, 324], [214, 258], [160, 232]]); // body
    fold("#73331a", [[100, 262], [212, 262], [96, 30]]); // near wing
    // creases let a little light through
    stroke("rgba(255,214,150,0.38)", 2.5, [[96, 34], [152, 262], [160, 320]]);
    stroke("rgba(255,214,150,0.30)", 2.5, [[102, 263], [210, 263]]);
    // the end of the cord, tied round the neck
    stroke("#c01f1a", 9, [[207, 195], [238, 210]]);
    stroke("#c01f1a", 5, [[238, 210], [250, 232], [232, 236], [238, 210], [226, 246]]);
  });
  const shade = (texture, w, h, order) => {
    const mat = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false, opacity: 0 });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.renderOrder = order;
    stage.add(mesh);
    return mesh;
  };
  const cranes = [false, true].map((mirrored) => shade(crane(mirrored), 104, 130, 5));
  // its ends are 224 px apart in the texture and 48 px above the middle
  const tie = shade(kit.canvas(256, 128, (g) => {
    g.strokeStyle = "#c01f1a";
    g.lineWidth = 9;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(16, 16);
    g.quadraticCurveTo(128, 190, 240, 16);
    g.stroke();
  }), 256, 128, 6);
  const KNOT = { x: 25.4, y: -3.2 }; // where the cord leaves the neck, from the middle of a crane
  const SHADOWS = [[55.2, 0], [56.8, 1], [61.4, 1], [62.6, 0], [87.2, 0], [88, 1], [88.8, 1], [89.5, 0]];
  const APART = [[55, 60], [62.5, 54], [87, 58], [89.5, 52]];

  // title and artist on the paper before and after the words
  const letters = Math.max(1, [...song.title].length);
  const bigTitle = kit.text(stage, song.title, {
    font: "brush", weight: 700, vertical: true, size: clamp(220 / letters, 30, 66), max: 226, spacing: 0.06, color: "#33211a",
  });
  const bigArtist = kit.text(stage, song.artist, { font: "mincho", weight: 600, size: 19, spacing: 0.2, color: "#a31b1c" });
  bigTitle.scale.setScalar(Math.min(1, 200 / bigTitle.w, 214 / bigTitle.h));
  bigArtist.scale.setScalar(Math.min(1, 196 / bigArtist.w));

  // ---------------------------------------------------------------- the paper tag on the beam
  // While the words are sung it shows the title; when the lantern carries the title, it turns to the cover.
  const front = kit.layer();
  const TAG = { w: 100, h: 270, top: 18, half: 86 };
  const tag = kit.shade(front, `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let wide = max(abs(u.face), 0.05);
      let q = vec2f(p.x / wide, p.y);
      let c0 = vec2f(0.0, 31.0);
      let r = q - c0;
      // cut corners at the top
      var d = sdBox(r, vec2f(32.0, 86.0), 1.5);
      d = max(d, (abs(r.x) + r.y - 104.0) * 0.707);
      let red = vec3f(0.84, 0.22, 0.19);

      // thread, and the tassel below
      var o = vec4f(red, inside(sdSegment(p, vec2f(0.0, 135.0), vec2f(0.0, 106.0)) - 1.3));
      let drop = sdSegment(p, vec2f(0.0, -54.0), vec2f(0.0, -72.0)) - 1.2;
      let bead = length(p - vec2f(0.0, -72.0)) - 5.0;
      let skirt = sdBox(p - vec2f(0.0, -96.0), vec2f(3.6 + 0.09 * (-76.0 - p.y), 20.0), 1.0);
      let hair = 0.78 + 0.30 * noise(vec2f(p.x * 1.3, p.y * 0.05));
      o = over(o, vec4f(red * hair, inside(min(drop, skirt))));
      o = over(o, vec4f(red * (0.95 + 0.04 * (p.y + 72.0)), inside(bead)));
      o = over(o, vec4f(0.82, 0.64, 0.38, inside(sdBox(p - vec2f(0.0, -78.5), vec2f(4.4, 1.8), 0.4))));

      // thickness, then the sheet
      let lower = sdBox(r - vec2f(1.6, -1.8), vec2f(32.0, 86.0), 1.5);
      o = over(o, vec4f(0.68, 0.53, 0.36, inside(max(lower, (abs(r.x) + r.y - 104.0) * 0.707))));
      var c = vec3f(0.97, 0.91, 0.78) * (0.93 + 0.07 * paper(p));
      c = mix(c, vec3f(0.72, 0.20, 0.17), inside(abs(d + 4.5) - 0.6) * 0.75);
      let crop = vec2f(0.60 + r.x / 172.0 * 0.95, 0.5 + r.y / 172.0 * 0.95);
      let picture = tex.cover(crop).rgb;
      let cover = mix(c, picture, inside(d + 7.0));
      c = mix(cover, c, step(0.0, u.face));
      c = mix(c, vec3f(1.0, 0.98, 0.92), inside(d) * smoothstep(-2.4, -0.6, d) * step(r.x, 0.0) * 0.7);
      c *= 0.80 + 0.20 * wide;
      o = over(o, vec4f(c, inside(d)));
      o = over(o, vec4f(red * 0.8, inside(length(r - vec2f(0.0, 77.0)) - 3.6)));
      return o;
    }`, { w: TAG.w, h: TAG.h, uniforms: { face: -1 }, textures: { cover: kit.cover } });
  const smallTitle = kit.text(front, song.title, {
    font: "mincho", weight: 700, vertical: true, size: 28, max: 140, spacing: 0.08, color: "#33211a",
  });
  const smallArtist = kit.text(front, song.artist, { font: "mincho", weight: 600, size: 14, spacing: 0.1, color: "#a31b1c" });
  const titleFit = Math.min(1, 34 / smallTitle.w, 138 / smallTitle.h);
  const artistFit = Math.min(1, 130 / smallArtist.w);

  // put something on the hanging tag: x, y from the hook, y down is negative
  const hang = (thing, hook, swing, x, y) => {
    const c = Math.cos(swing), s = Math.sin(swing);
    thing.position.set(hook.x + x * c - y * s, hook.y + x * s + y * c, 0);
  };

  // ---------------------------------------------------------------- every frame
  let hoverPlay = 0, hoverSeek = 0;
  return {
    frame(m) {
      const t = m.t;
      const open = track(t, OPEN);
      const amount = track(t, COMET);
      lampGate = track(t, LAMPS);

      const flame = 0.90 + 0.035 * Math.sin(m.now * 2.3) + 0.02 * Math.sin(m.now * 7.1 + 1)
        + 0.05 * m.beat * m.play + 0.06 * open;

      puddle.set({ flame, comet: amount, rain: track(t, RAIN) });
      comet.visible = amount > 0.002;
      comet.set({
        amount,
        fan: track(t, FAN),
        head: track(t, HEAD),
        split: track(t, SPLIT),
        piece: track(t, SPLIT_ON),
      });
      halo.set({ flame: flame * 1.3 * Math.max(0, open - 0.2) }); // dark in the verses, light in the chorus

      // the paper turns inside the standing frame
      turns = turnsAt(t);
      const spin = turnsAt(t + 0.05) - turnsAt(t - 0.15);
      sway = YAW + 0.022 * Math.sin(m.now * 0.55);
      bob = 0.8 * Math.sin(m.now * 0.8) + 0.8 * m.bass * m.play;
      shell.position.set(CENTER.x, CENTER.y + bob, CENTER.z);
      shell.rotation.y = sway;
      drum.position.copy(shell.position);
      drum.rotation.y = sway - turns * Math.PI / 2;
      for (const f of faces) {
        const facing = Math.max(0, Math.cos(f.a + drum.rotation.y));
        const lit = Math.min(0.96, flame * (0.62 + 0.38 * facing));
        f.mat.color.setRGB(lit, lit * 0.94, lit * 0.80);
      }
      tassels.forEach((g, i) => {
        g.rotation.z = 0.045 * Math.sin(m.now * 1.25 + i * 1.7) - 0.28 * spin + 0.03 * m.beat * m.play;
        g.rotation.x = 0.03 * Math.sin(m.now * 0.95 + i);
      });

      const shadow = lines.length ? track(t, SHADOWS) : 0;
      const apart = track(t, APART);
      const paperAngle = (Math.round(turns) - turns) * Math.PI / 2;
      const craneX = [-1, 1].map((side, i) => side * (apart + 1.2 * Math.sin(m.now * 1.1 + i)));
      cranes.forEach((mesh, i) => lay(mesh, paperAngle, craneX[i], 4));
      tie.scale.set((craneX[1] - craneX[0] - 2 * KNOT.x) / 224, 0.35, 1);
      lay(tie, paperAngle, (craneX[0] + craneX[1]) / 2, 4 + KNOT.y - 48 * 0.35);
      for (const mesh of [...cranes, tie]) {
        mesh.visible = shadow > 0.002;
        mesh.material.opacity = shadow * (0.86 + 0.04 * Math.sin(m.now * 2.3));
      }

      // which side carries the title now
      const after = lines.length > 0 && t > lastEnd;
      const angle = ((after ? lines.length + 1 : 0) - turns) * Math.PI / 2;
      const shown = visible(angle);
      lay(bigTitle, angle, 0, 28);
      lay(bigArtist, angle, 0, -102);
      bigTitle.alpha = bigArtist.alpha = shown;
      bigTitle.visible = bigArtist.visible = shown > 0.001;

      // the tag hangs from the end of the beam
      const bx = CENTER.x + 207 * Math.cos(sway);
      const bz = CENTER.z - 207 * Math.sin(sway);
      const near = EYE / (EYE - bz);
      const hook = { x: bx * near, y: (CENTER.y + bob + 168) * near };
      const swing = 0.022 * Math.sin(m.now * 0.9 + 1) - 0.07 * spin;
      const face = Math.cos(Math.PI * shown);
      tag.set({ face });
      hang(tag, hook, swing, 0, -TAG.h / 2);
      tag.rotation.z = swing;
      const readable = face > 0.06;
      const wide = Math.max(face, 0.06);
      smallTitle.visible = smallArtist.visible = readable;
      const sheetTop = -TAG.top;
      hang(smallTitle, hook, swing, 9 * wide, sheetTop - 26 - smallTitle.h * titleFit / 2);
      smallTitle.rotation.z = swing;
      smallTitle.scale.set(titleFit * wide, titleFit, 1);
      hang(smallArtist, hook, swing, -16 * wide, sheetTop - TAG.half * 2 + 14 + smallArtist.w * artistFit / 2);
      smallArtist.rotation.z = swing - Math.PI / 2;
      smallArtist.scale.set(artistFit, artistFit * wide, 1);

      // player
      hoverPlay = kit.follow(hoverPlay, m.hover === "play" ? 1 : 0, 0.12, m.dt);
      hoverSeek = kit.follow(hoverSeek, m.hover === "seek" ? 1 : 0, 0.12, m.dt);
      button.position.y = PLAY.y + Math.sin(m.now * 0.9 + 2) * 0.8;
      button.set({ hover: hoverPlay });
      cord.set({ at: lerp(SEEK.a, SEEK.b, m.p) - CORD_X, hover: hoverSeek });

      kit.post({ bloom: [0.05 + 0.10 * open, 0.3, 0.95], grain: 0.06, shadow: 0.4 });
    },
  };
}
