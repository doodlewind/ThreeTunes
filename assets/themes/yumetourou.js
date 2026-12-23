export const about = {
  name: "The Turning Lantern",
  note: "A paper lantern begins with a spark, and its light climbs as far as the song has been sung. Each line is a strip of the same paper, soaked with ink.",
  palette: ["#d9481a", "#f6b04e", "#f1e2bf", "#140b07"],
};

const CREAM = "#f1e2bf", SUMI = "#140b07", WASH = "#8b6646", SEAL = "#cf3013";
const TOP = 230, BOT = -202, FLAME = 6; // the lantern's rim and foot, where the flame stands
const BAND = { y: -103, h: 98 }, FUSE = { x0: -236, x1: 236, y: -240 };
const GROUND = -46; // where the cut-outs stand
const TILE = 512, STRIP = { w: 754, h0: -170, h1: 210 }; // one sheet of washi; the cut-outs, unrolled

// What the lantern, the strips and the scraps have in common: the light of a flame through paper.
const PAPER = `
  const TOP = ${TOP}.0; const BOT = ${BOT}.0;
  fn cover(d: f32, w: f32) -> f32 { return 1.0 - smoothstep(-w, w, d); }
  // the thicker the paper and the further the flame, the less of it comes through, and the redder
  fn through(light: f32, tau: f32) -> vec3f { return 1.0 - exp(-2.0 * light * exp(-tau * vec3f(0.16, 1.02, 2.45))); }
  fn girth(v: f32) -> f32 { return 82.0 + 38.0 * smoothstep(-0.10, 0.42, v) - 42.0 * smoothstep(0.38, 1.08, v); }
`;

export default function ({ THREE, TSL, kit }) {
  const { clamp, lerp, hash, ease } = kit, song = kit.song, lines = song.lines, end = Math.max(1, song.duration);
  const H = (seed) => { let k = seed * 17.3; return (a = 0, b = 1) => a + (b - a) * hash((k += 1.37)); };

  // ---- one sheet of handmade paper: red the long fibres, green how thick the pulp lies, blue bits of bark. It tiles.
  const washi = kit.canvas(TILE, TILE, (g) => {
    const r = H(3);
    g.fillStyle = "#000"; g.fillRect(0, 0, TILE, TILE);
    g.globalCompositeOperation = "lighter"; g.lineCap = "round";
    // whatever reaches over an edge comes in again on the other side
    const tiled = (x, y, reach, draw) => { for (const X of [x - TILE, x, x + TILE]) for (const Y of [y - TILE, y, y + TILE]) if (X + reach > 0 && X - reach < TILE && Y + reach > 0 && Y - reach < TILE) draw(X, Y); };
    for (let i = 0; i < 260; i++) {
      const x = r(0, TILE), y = r(0, TILE), R = r(14, 84), k = r(0.05, 0.16);
      tiled(x, y, R, (X, Y) => { const c = g.createRadialGradient(X, Y, 0, X, Y, R); c.addColorStop(0, `rgba(0,255,0,${k})`); c.addColorStop(1, "rgba(0,255,0,0)"); g.fillStyle = c; g.fillRect(X - R, Y - R, R * 2, R * 2); });
    }
    const fibre = (n, len, wide, strong) => {
      for (let i = 0; i < n; i++) {
        const x = r(0, TILE), y = r(0, TILE), a = r(-0.9, 0.9) + (r() < 0.25 ? 1.4 : 0), l = r(...len), b = r(-0.35, 0.35) * l, c = Math.cos(a), s = Math.sin(a), b2 = b * r(-0.5, 1);
        g.strokeStyle = `rgba(255,0,0,${r(...strong)})`; g.lineWidth = r(...wide);
        tiled(x, y, l, (X, Y) => { g.beginPath(); g.moveTo(X, Y); g.bezierCurveTo(X + c * l * 0.33 - s * b, Y + s * l * 0.33 + c * b, X + c * l * 0.66 + s * b2, Y + s * l * 0.66 - c * b2, X + c * l, Y + s * l); g.stroke(); });
      }
    };
    fibre(900, [12, 50], [0.35, 0.8], [0.08, 0.26]);
    fibre(420, [50, 150], [0.5, 1.1], [0.14, 0.42]);
    fibre(46, [110, 240], [1.0, 1.9], [0.45, 0.8]);
    for (let i = 0; i < 70; i++) { const x = r(4, TILE - 14), y = r(8, TILE - 8), a = r(-1, 1), l = r(2, 8); g.strokeStyle = `rgba(0,0,255,${r(0.35, 0.95)})`; g.lineWidth = r(0.5, 1.5); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  }, 2);
  washi.wrapS = washi.wrapT = THREE.RepeatWrapping;

  // ---- the cut-outs that turn inside: red reeds and water, green the town, blue birds
  const cut = kit.canvas(STRIP.w, STRIP.h1 - STRIP.h0, (g, w, h) => {
    const r = H(8), Y = (y) => STRIP.h1 - y;
    const ink = (c) => { g.fillStyle = g.strokeStyle = c; };
    const poly = (p) => { g.beginPath(); p.forEach(([x, y], i) => g[i ? "lineTo" : "moveTo"](x, Y(y))); g.closePath(); g.fill(); };
    const line = (x0, y0, x1, y1, wide, sag = 0) => { g.lineWidth = wide; g.beginPath(); g.moveTo(x0, Y(y0)); g.quadraticCurveTo((x0 + x1) / 2, Y((y0 + y1) / 2 - sag * 2), x1, Y(y1)); g.stroke(); };
    const round = (draw) => { for (const x of [-w, 0, w]) { g.save(); g.translate(x, 0); draw(); g.restore(); } };
    g.fillStyle = "#000"; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = "lighter"; g.lineCap = "round"; g.lineJoin = "round";

    // the bank, the water under it in broken strokes, the reeds
    ink("#f00");
    round(() => {
      g.beginPath(); g.moveTo(0, Y(GROUND - 13));
      for (let x = 0; x <= w; x += 6) g.lineTo(x, Y(GROUND + 5 + 7 * Math.sin((x / w) * 12.566 + 1) + 3 * Math.sin((x / w) * 37.7) + 1.5 * hash(x)));
      for (let x = w; x >= 0; x -= 9) g.lineTo(x, Y(GROUND - 14 - 4 * hash(x + 0.5)));
      g.fill();
    });
    for (let i = 0; i < 150; i++) {
      const d = r() ** 1.5, x = r(0, w), y = GROUND - 19 - d * 96, l = r(10, 60) * (1 - d * 0.55), t = r(1.2, 3.6) * (1 - d * 0.5);
      round(() => { g.beginPath(); g.ellipse(x, Y(y), l, t, 0, 0, 7); g.fill(); });
    }
    const reed = (x, tall, bend) => {
      const tx = x + bend, ty = GROUND + tall, mx = x + bend * 0.15, my = GROUND + tall * 0.62;
      g.lineWidth = r(0.9, 1.7); g.beginPath(); g.moveTo(x, Y(GROUND)); g.quadraticCurveTo(mx, Y(my), tx, Y(ty)); g.stroke();
      if (r() < 0.62) for (let k = 0; k < 26; k++) { // the plume, combed to one side by the wind
        const q = k / 26, px = lerp(tx, mx + (tx - mx) * 0.35, q), py = lerp(ty, my + (ty - my) * 0.35, q), l = 5 + 15 * Math.sin(Math.PI * (0.12 + q * 0.8));
        g.lineWidth = 0.8; g.beginPath(); g.moveTo(px, Y(py)); g.quadraticCurveTo(px + l * 0.5, Y(py + 2), px + l, Y(py - l * r(0.35, 0.75))); g.stroke();
      }
      if (r() < 0.7) { const q = r(0.25, 0.5), bx = lerp(x, tx, q * q), by = GROUND + tall * q; g.lineWidth = 1.4; g.beginPath(); g.moveTo(bx, Y(by)); g.quadraticCurveTo(bx + 10, Y(by + 20), bx + r(18, 36), Y(by + r(2, 14))); g.stroke(); }
    };
    for (const [x, n, wide, tall] of [[60, 15, 66, 118], [196, 6, 34, 78], [372, 18, 84, 134], [560, 9, 46, 90], [668, 6, 30, 66]]) for (let i = 0; i < n; i++) { const q = r(-1, 1), X = x + q * wide * 0.5, T = tall * r(0.5, 1) * (1 - Math.abs(q) * 0.35), B = r(6, 30); round(() => reed(X, T, B)); }

    // the town: roofs, a flight of steps, poles with their wires; what is cut out of them again lets the light through
    const open = (draw) => { g.save(); g.globalCompositeOperation = "multiply"; ink("#f0f"); draw(); g.restore(); ink("#0f0"); };
    const roof = (kind, x, wide, eaves, tall, hang) => {
      const top = eaves + tall, mid = x + wide / 2;
      if (kind === 2) { poly([[x - hang, eaves - 3], [mid, top], [x + wide + hang, eaves - 3], [x + wide + hang - 1, eaves - 6], [mid, top - 5.5], [x - hang + 1, eaves - 6]]); poly([[x, eaves - 4], [mid, top - 3], [x + wide, eaves - 4]]); return; }
      const in0 = kind ? 0.03 : 0.22;
      g.beginPath(); g.moveTo(x - hang, Y(eaves - 2)); g.quadraticCurveTo(x + wide * in0 * 0.6, Y(eaves + tall * 0.42), x + wide * in0, Y(top)); g.lineTo(x + wide * (1 - in0), Y(top));
      g.quadraticCurveTo(x + wide * (1 - in0 * 0.6), Y(eaves + tall * 0.42), x + wide + hang, Y(eaves - 2)); g.lineTo(x + wide + hang - 1, Y(eaves - 4.4)); g.lineTo(x - hang + 1, Y(eaves - 4.4)); g.fill();
      g.fillRect(x + wide * in0 - 1.5, Y(top + 2), wide * (1 - in0 * 2) + 3, 3);
      open(() => { for (let k = 1; k < 4; k++) g.fillRect(x + wide * in0 * (1 - k / 4) + 3, Y(eaves + tall * (1 - k * 0.25)), wide * (1 - in0 * 2 * (1 - k / 4)) - 6, 0.55); }); // the courses of its tiles
    };
    const house = (kind, x, wide, tall, rf, win, hang = 6) => {
      ink("#0f0"); g.fillRect(x, Y(GROUND + tall), wide, tall + 8); roof(kind, x, wide, GROUND + tall, rf, hang);
      for (const [wx, wy, a, b] of win) open(() => { const n = Math.max(1, Math.round(a / 7)), m = b > 14 ? 3 : 2; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) g.fillRect(x + wx + (i * a) / n, Y(GROUND + wy + ((j + 1) * b) / m), a / n - 1, b / m - 1); });
    };
    const pole = (x, tall) => {
      ink("#0f0"); poly([[x - 1.9, GROUND - 6], [x - 1.2, GROUND + tall], [x + 1.2, GROUND + tall], [x + 1.9, GROUND - 6]]);
      for (const [d, l] of [[6, 16], [16, 12]]) { g.fillRect(x - l, Y(GROUND + tall - d), l * 2, 1.7); for (const q of [-1, -0.45, 0.45, 1]) g.fillRect(x + q * (l - 1.5) - 0.9, Y(GROUND + tall - d + 3.6), 1.8, 4); }
      g.beginPath(); g.roundRect(x + 3, Y(GROUND + tall - 23), 7, 12, 1.5); g.fill(); g.fillRect(x + 1, Y(GROUND + tall - 26), 5, 1.2);
      for (let k = 0; k < 7; k++) g.fillRect(x - 3.4, Y(GROUND + 20 + k * 8), 6.8, 0.9);
    };
    const pine = (x, y, tall) => { ink("#0f0"); g.lineWidth = 2.6; g.beginPath(); g.moveTo(x, Y(y)); g.bezierCurveTo(x + 6, Y(y + tall * 0.3), x - 7, Y(y + tall * 0.6), x + 5, Y(y + tall)); g.stroke();
      for (const [dx, q, l] of [[4, 1, 11], [-11, 0.84, 13], [12, 0.74, 14], [-13, 0.58, 12], [10, 0.5, 9]]) for (let k = 0; k < 34; k++) { const a = Math.PI * r(0.02, 0.98), cx = x + dx + r(-l, l) * 0.8, cy = y + tall * q + r(-1.5, 1.5); g.lineWidth = 0.9; g.beginPath(); g.moveTo(cx, Y(cy)); g.lineTo(cx + Math.cos(a) * 5, Y(cy + Math.sin(a) * 6)); g.stroke(); } };
    round(() => {
      house(0, 4, 56, 32, 22, [[8, 9, 15, 15], [33, 9, 15, 15]]); house(1, 70, 40, 24, 15, [[11, 7, 18, 11]], 5);
      house(1, 124, 74, 50, 20, [[8, 28, 22, 13], [42, 28, 22, 13], [12, 5, 30, 14]], 7);
      // the steps: a flank of stones with a rail, up to a lamp and a pine
      ink("#0f0");
      const S = { x: 236, n: 17, a: 6.4, b: 5.6 }, stair = [[S.x - 8, GROUND - 6]];
      for (let k = 0; k < S.n; k++) stair.push([S.x + k * S.a, GROUND + k * S.b], [S.x + k * S.a, GROUND + (k + 1) * S.b]);
      const tx = S.x + S.n * S.a, ty = GROUND + S.n * S.b;
      stair.push([tx + 40, ty], [tx + 47, ty - 7], [tx + 56, ty - 40], [tx + 78, ty - 62], [tx + 96, GROUND - 6]); poly(stair);
      open(() => { for (let k = 0; k < 7; k++) { const y = GROUND + 6 + k * 11.5, x0 = S.x + (y - GROUND) / S.b * S.a + 9, x1 = tx + 40 + (ty - y) * 0.42; for (let x = x0 + hash(k) * 9; x < x1 - 8; x += 17) { const l = Math.min(15 * (0.7 + 0.3 * hash(x)), x1 - x - 2); g.fillRect(x, Y(y), l, 0.8); if (k) g.fillRect(x + l * 0.5, Y(y) + 1, 0.7, 9.5); } } });
      line(S.x + 4, GROUND + 22, tx + 4, ty + 21, 1.5); for (let k = 0; k <= S.n; k += 3) line(S.x + 4 + k * S.a, GROUND + k * S.b, S.x + 4 + k * S.a, GROUND + 21 + k * S.b, 1.1);
      line(tx + 4, ty + 21, tx + 38, ty + 21, 1.5); for (const q of [15, 27, 38]) line(tx + q, ty, tx + q, ty + 21, 1.1);
      line(tx + 9, ty, tx + 9, ty + 50, 1.9); line(tx + 9, ty + 50, tx + 23, ty + 49, 1.4, -3); poly([[tx + 17, ty + 49], [tx + 20, ty + 53], [tx + 27, ty + 53], [tx + 30, ty + 49]]);
      house(2, 446, 44, 36, 24, [[9, 12, 26, 14]], 5); house(0, 502, 72, 40, 25, [[9, 17, 22, 13], [41, 17, 22, 13]]);
      line(520, GROUND + 58, 520, GROUND + 92, 1.1); for (const [d, l] of [[3, 11], [8, 9], [13, 10], [18, 7]]) line(520 - l, GROUND + 90 - d, 520 + l, GROUND + 91 - d, 0.9); // an aerial
      house(1, 632, 48, 26, 16, [[12, 7, 22, 12]], 5); house(2, 692, 50, 34, 27, [[8, 12, 14, 13], [28, 12, 14, 13]], 6);
      const poles = [[112, 122], [216, 134], [426, 128], [608, 140], [112 + w, 122]];
      poles.forEach(([x, t], i) => { if (i < 4) pole(x, t); if (i) { const [a, b] = poles[i - 1]; ink("#0f0"); for (const [d, l] of [[2.5, -15], [2.5, -7], [2.5, 7], [2.5, 15], [12.5, -11], [12.5, 11]]) line(a + l, GROUND + b - d, x + l, GROUND + t - d, 1.1, 8 + (l + 15) * 0.2); } });
    });
    pine(236 + 17 * 6.4 + 32, GROUND + 17 * 5.6, 62);

    // birds, each with its own beat of the wings
    const bird = (x, y, s, a, up) => {
      g.save(); g.translate(x, Y(y)); g.rotate(a); g.scale(s, s); ink("#00f");
      g.beginPath(); g.moveTo(11, -1); g.quadraticCurveTo(6, -4.4, 0, -2.6); g.quadraticCurveTo(-7, -1.6, -15, -3.4); g.lineTo(-13, 0); g.lineTo(-15.5, 2.4); g.quadraticCurveTo(-5, 3.6, 3, 2.4); g.quadraticCurveTo(8, 1.6, 11, -1); g.fill();
      for (const [k, l] of [[1, 1], [0.72, 0.9]]) { const u = up * k; g.beginPath(); g.moveTo(5, -2); g.bezierCurveTo(3, -9 * u, -1, -15 * u, -9 * l, -24 * u); g.quadraticCurveTo(-8, -17 * u, -10, -13 * u); g.quadraticCurveTo(-8, -10 * u, -10.5, -7 * u); g.quadraticCurveTo(-7, -4 * u, -5, 0); g.fill(); }
      g.restore();
    };
    for (let i = 0; i < 26; i++) { const c = [90, 270, 400, 560, 690][i % 5], x = c + r(-70, 70), y = [66, 92, 58, 98, 74][i % 5] + r(-26, 34), s = r(0.42, 0.9), a = r(-0.35, 0.12), u = r() < 0.3 ? -r(0.5, 0.8) : r(0.55, 1.15); round(() => bird(x, y, s, a, u)); }
  }, 2.4);
  cut.wrapS = THREE.RepeatWrapping;

  // ---- how the song goes: the light climbs all the way through; three times it rises above itself
  const own = Math.abs(end - 132) < 8 && lines.length > 12, marked = song.sections.filter((x) => x.kind === "chorus");
  const RISES = own ? [[53.6, 62.6, 0.55], [90, 105.6, 0.75], [105.6, 129, 1]] : marked.map((x, i) => [x.start, x.end, i === marked.length - 1 ? 1 : 0.65]);
  const rise = (t) => RISES.reduce((a, [s, e, k]) => Math.max(a, k * ease.smooth((t - s + 0.2) / 1.4) * (1 - ease.smooth((t - e) / 2.5))), 0);
  // begins so that the roofs stand before the flame when the song ends and all of it is lit
  const turns = (t) => t * 0.085 + RISES.reduce((a, [s, e, k]) => a + k * 0.12 * clamp(t - s, 0, e - s), 0), turned = (t) => 22.486 - turns(end) + turns(t);
  const comes = (p, a, b) => ease.smooth((p - a) / (b - a));

  const behind = kit.layer(), flat = kit.layer(), front = kit.layer();

  // ---- the lantern
  const lantern = kit.shade(flat, PAPER + `
    fn rings(v: f32, th: f32) -> f32 { return 17.0 * (v + 0.028 * sin(v * 9.0 + 1.0) + 0.007 * sin(v * 23.0)) + 0.13 * sin(th + v * 11.0) + 0.05 * sin(th * 3.0 + v * 31.0); }
    fn rimAt(th: f32) -> f32 { return TOP - 6.0 + 9.0 * noise(vec2f(th * 2.3 + 9.0, 1.0)) + 3.0 * noise(vec2f(th * 11.0, 4.0)) - 7.0 * smoothstep(0.55, 0.9, noise(vec2f(th * 3.3 + 31.0, 7.0))); }
    // the cut-outs as the flame throws them on the paper: soft, softer the further they are from it
    fn shadows(at: vec2f, soft: f32) -> vec3f {
      let one = vec2f(${STRIP.w}.0, ${STRIP.h1 - STRIP.h0}.0); let g = ${GROUND}.0; let b = vec2f(0.0, ${STRIP.h0}.0);
      var s = vec3f(0.0);
      for (var i = 0; i < 5; i++) {
        let f = f32(i) - 2.0; let o = vec2f(f * 0.5, f * 1.1) * soft; let l = 0.5 + soft * 0.42; let q = at + o;
        s.x += tex.cut((vec2f(q.x + u.turn * 120.0, (q.y - g) / 1.12 + g) - b) / one, l).r;
        s.y += tex.cut((vec2f((q.x + u.turn * 92.0) / 1.5 + 210.0, (q.y - g) / 1.5 + g + (1.0 - u.kinds.y) * 110.0) - b) / one, l).g;
        s.z += tex.cut((vec2f((at.x + o.x * 0.5 + u.turn * 150.0) / 1.55 + 60.0, (at.y + o.y * 0.5 - g) / 1.55 + g) - b) / one, l).b;
      }
      return s * 0.2 * vec3f(smoothstep(0.0, 0.3, u.kinds.x), smoothstep(0.0, 0.3, u.kinds.y), u.kinds.z);
    }
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let x = p.x - 4.0 * sin(p.y * 0.0125 + 0.5);
      // where on the paper: the lantern is seen from a little above
      var h = p.y; var r = 0.0; var z = 0.0;
      for (var i = 0; i < 4; i++) { let q = clamp((h - BOT) / (TOP - BOT), 0.0, 1.0); r = girth(q); z = sqrt(max(r * r - x * x, 0.0)); h = p.y + mix(0.30, 0.19, q) * z; }
      let v = (h - BOT) / (TOP - BOT); let th = asin(clamp(x / r, -1.0, 1.0)); let mu = z / r;
      let k = rings(v, th); let s = fract(k); let ring = floor(k + 0.5);
      let cell = 432.0 / (17.0 * (1.0 + 0.252 * cos(v * 9.0 + 1.0) + 0.161 * cos(v * 23.0)));
      let dr = min(s, 1.0 - s) * cell;
      let hang = 1.0 - pow(abs(2.0 * s - 1.0), 1.5); // between the ribs the paper hangs in

      // the sheet
      let at = vec2f(th * 112.0, h);
      let W = tex.washi(at / ${TILE}.0); let W2 = tex.washi((at + vec2f(0.8, -0.8)) / ${TILE}.0);
      let gore = (th + 0.42) / 0.8976; let gi = floor(gore); let gf = fract(gore) + (W.g - 0.5) * 0.03;
      let seam = smoothstep(0.0, 0.012, gf) * (1.0 - smoothstep(0.055, 0.075, gf));
      let pinch = exp(-dr / 5.0);
      let pa = noise(vec2f(th * 24.0 + ring * 7.7, ring * 3.1)); let pb = noise(vec2f(th * 24.0 + 0.18 + ring * 7.7, ring * 3.1));
      let wr = noise(at * 0.05); let wx = noise((at + vec2f(3.0, 0.0)) * 0.05) - wr; let wy = noise((at + vec2f(0.0, 3.0)) * 0.05) - wr;
      let slip = sdBox(p - vec2f(52.0, 62.0) - vec2f((W.r - 0.3) * 1.6, 0.0), vec2f(18.5, 60.0), 0.5);
      let slipOn = cover(slip, 0.6);
      var tau = 1.02 + 0.85 * (W.g - 0.42) + 0.62 * W.r + 0.42 * seam + 0.26 * (hash1(gi + 5.0) - 0.5) + 0.70 * pinch * (pa - 0.45) + 0.9 * W.b;

      // the flame behind it
      let F = u.flame.xy; let dy = h - F.y;
      let wide = 1.0 / (1.0 + pow(abs(dy) / u.reach, 2.6));
      let up = (p.y - F.y) / 50.0; let bend = u.flame.z * clamp(up + 0.2, 0.0, 1.6) * 15.0;
      let qx = (x - F.x - bend) / 25.0 * (1.0 + 0.85 * clamp(up, -0.2, 1.6));
      let core = exp(-(qx * qx + up * up * select(3.0, 0.95, up > 0.0)) / u.big);
      let lit = wide * mix(0.55, 1.0, mu);
      let light = u.flame.w * (1.75 * lit * u.reach / (u.reach + 26.0) + 1.1 * exp(-(x * x + dy * dy) / 5600.0 / u.big) * u.big + 4.4 * core);
      tau = tau * mix(2.6, 1.0, smoothstep(0.0, 0.9, mu)) + 0.95 * (1.0 - wide) + 0.30 * smoothstep(0.0, 220.0, abs(dy));

      // the turning shadows
      let sh = vec2f(th * 120.0 + F.x * 0.42, h + (F.y - ${FLAME}.0) * 0.42);
      let S = shadows(sh, 0.75 + abs(dy) / 120.0 + slipOn * 1.2);
      let dark = 1.0 - (1.0 - 0.80 * S.x) * (1.0 - 0.92 * S.y) * (1.0 - 0.86 * S.z);
      var glow = through(light * (1.0 - 0.62 * dark), tau + 0.55 * dark) * vec3f(1.0, 0.965, 0.83) * mix(vec3f(1.0), vec3f(0.74, 0.50, 0.32), dark);
      // stars: pinholes in a thin sky
      let sq = vec2f(th * 120.0 + u.turn * 60.0, h) / 19.0; let si = floor(sq); let sr = hash22(si + 7.0);
      let sd = length(sq - si - 0.2 - 0.6 * sr) * 19.0; let there = step(0.38, hash21(si + 3.0)) * smoothstep(60.0, 120.0, h) * u.stars * (1.0 - slipOn) * (1.0 - dark);
      glow *= 1.0 - vec3f(0.20, 0.46, 0.62) * smoothstep(30.0, 190.0, h) * u.stars * (1.0 - 0.45 * smoothstep(0.94, 1.0, u.progress));
      glow = 1.0 - (1.0 - glow) * (1.0 - there * wide * vec3f(1.0, 0.90, 0.62) * exp(-pow(sd / (1.15 + 1.7 * sr.x * sr.x), 2.0)) * (0.75 + 0.25 * sin(u.now * (1.0 + sr.y * 3.0) + sr.x * 40.0)));

      // the ribs, and the paper drawn in over them
      glow *= 1.0 - vec3f(0.44, 0.56, 0.62) * exp(-pow(dr / (0.95 + 0.5 * hash1(ring)), 2.0)) - 0.10 * pinch;
      let n = normalize(vec3f(x / r + 1.9 * pinch * (pa - pb) - wx * 1.5 - (W2.r - W.r) * 0.5, (0.5 - s) * 0.80 - wy * 1.5 - (W2.r - W.r) * 0.5, mu + 0.25));
      let diff = clamp(dot(n, normalize(vec3f(-0.55, 0.62, 0.56))), 0.0, 1.0);
      glow *= 0.90 + 0.20 * diff;
      // the outside in the last daylight: warm and dim until the flame gets there
      let skin = u.cream * (0.95 + 0.20 * (W.r - 0.3) - 0.14 * (W.g - 0.4)) * (1.0 - vec3f(0.35, 0.5, 0.6) * W.b);
      let day = 1.0 - smoothstep(0.0, 0.5, lit * u.flame.w * u.reach / (u.reach + 40.0));
      let dusk = skin * mix(vec3f(0.42, 0.20, 0.115), vec3f(1.04, 0.935, 0.835) * mix(vec3f(0.80, 0.62, 0.52), vec3f(1.0), diff), day) * mix(0.44 + 0.62 * diff, 0.58 + 0.42 * diff, day) * (1.0 - 0.30 * exp(-dr / 1.1));
      var c = 1.0 - (1.0 - dusk) * (1.0 - glow);
      // the slip is newer and whiter, and lies on the outside
      let sideLine = exp(-max(sdBox(p - vec2f(53.6, 60.4), vec2f(18.5, 60.0), 0.5), 0.0) / 1.8) * (1.0 - slipOn);
      c *= 1.0 - 0.45 * sideLine;
      let label = u.cream * vec3f(1.0, 0.975, 0.92) * (0.80 + 0.17 * diff + 0.05 * (W.r - 0.3) - 0.10 * (W.g - 0.42)) * mix(vec3f(0.92), vec3f(1.10, 0.98, 0.80), smoothstep(0.1, 0.9, glow.r));
      c = mix(c, label * (1.0 - 0.07 * exp(-dr / 1.2)), slipOn * 0.97);

      // the rim, scorched by the heat
      let rim = rimAt(th) + (W.r - 0.3) * 3.4;
      let burnt = rim - h + (fbm(at * 0.09, 3) - 0.5) * 24.0;
      c *= mix(vec3f(1.0), vec3f(0.55, 0.30, 0.16), 1.0 - smoothstep(2.0, 26.0, burnt));
      c = mix(c, vec3f(0.07, 0.04, 0.03), 1.0 - smoothstep(0.0, 6.0, burnt - 0.5));
      let cinder = smoothstep(0.66, 0.80, noise(vec2f(th * 14.0, u.now * 0.8))) * exp(-pow((rim - h - 1.2) / 1.5, 2.0)) * u.flame.w * wide;
      c = 1.0 - (1.0 - c) * (1.0 - vec3f(1.0, 0.36, 0.06) * cinder);
      let hoop = 1.0 - smoothstep(4.2, 5.4, h - BOT);
      c = mix(c, mix(vec3f(0.12, 0.06, 0.035), vec3f(0.56, 0.33, 0.17), diff * diff) * (0.75 + 0.5 * noise(vec2f(th * 9.0, h * 1.6))), hoop);
      let on = cover(max(abs(x) - r + hang * 3.2 - 1.0, max(BOT - h, h - rim)), 0.6);

      // looking in: the far wall, lit straight by the flame, and the thickness of the sheet at the rim
      let rr = girth(1.0); let zz = sqrt(max(rr * rr - x * x, 0.0)); let tb = 3.14159 - asin(clamp(x / rr, -1.0, 1.0));
      let hb = p.y - 0.19 * zz; let rimB = rimAt(tb) + (tex.washi(vec2f(tb * 112.0, hb) / ${TILE}.0).r - 0.3) * 3.0;
      let deep = rimB - hb; let kb = fract(rings((hb - BOT) / (TOP - BOT), tb));
      let well = through(u.flame.w * (0.25 + 1.9 / (1.0 + pow(abs(hb - F.y) / (u.reach * 1.15), 2.4))), 0.75 + 1.1 * (1.0 - zz / rr) + 1.3 * exp(-deep / 9.0));
      var ci = u.cream * vec3f(0.16, 0.10, 0.075) + well;
      ci *= 1.0 - 0.4 * exp(-pow(min(kb, 1.0 - kb) * 15.0 / 1.2, 2.0));
      ci = mix(ci, vec3f(0.07, 0.04, 0.03), 1.0 - smoothstep(0.5, 5.5, deep + (noise(vec2f(tb * 9.0, 3.0)) - 0.5) * 7.0));
      let lip = cover(h - rim - 1.9, 0.5) * step(rim - 1.0, h) * cover(abs(x) - r + 1.0, 0.6);
      ci = mix(ci, mix(vec3f(0.24, 0.13, 0.075), u.cream * 0.72, noise(vec2f(th * 20.0, 2.0))), lip);
      let inn = max(cover(max(abs(x) - rr + 0.5, hb - rimB), 0.6), lip * cover(abs(x) - r, 0.6)) * step(190.0, p.y);
      return over(vec4f(ci, inn), vec4f(c, on));
    }`, { w: 300, h: 520, y: 0, uniforms: { cream: CREAM, flame: [0, FLAME, 0, 1], reach: 60, big: 1, turn: 0, kinds: [1, 1, 1], stars: 1 }, textures: { washi, cut } });

  // ---- pasted on it: a slip with the maker's words, and over its lower end the seal, which is the play button
  const SIGN = { font: "mincho", weight: 600, vertical: true, color: SUMI, rough: 0.5 }, PLAY = { x: 55, y: -21 };
  const title = kit.text(flat, song.title || " ", { ...SIGN, size: 18, spacing: 0.06 }), artist = kit.text(flat, song.artist || " ", { ...SIGN, size: 9.5, weight: 600, spacing: 0.02 }), clock = kit.text(flat, " ", { font: "mincho", weight: 600, size: 11, lineHeight: 1.6, color: SUMI });
  const fit = (t, x, top, max) => { const k = Math.min(1, max / Math.max(1, t.h)); t.scale.setScalar(k); t.position.set(x, top - (t.h * k) / 2, 0); };
  fit(title, 59, 114, 96); fit(artist, 42.5, 104, 84);

  const seal = kit.shade(flat, `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let j = vec2f(noise(p * 0.35) - 0.5, noise(p * 0.35 + 7.0) - 0.5) * 1.3 + vec2f(noise(p * 1.3) - 0.5, noise(p * 1.3 + 3.0) - 0.5) * 0.6;
      let q = p + j;
      let block = sdBox(q, vec2f(22.5, 23.0), 3.0);
      let frame = abs(sdBox(q, vec2f(18.6, 19.0), 1.5)) - 0.6;
      let bars = sdBox(vec2f(abs(p.x) - 5.9, p.y) + j * 0.35, vec2f(2.8, 10.2), 0.4);
      let k = p + j * 0.35; let tri = max(-k.x - 7.0, dot(vec2f(abs(k.y), k.x) - vec2f(0.0, 11.4), vec2f(0.8480, 0.5299)));
      let sign = select(tri, bars, u.playing > 0.5);
      let dab = fbm(p * 0.16 + 4.0, 3); let speck = noise(p * 1.7) * smoothstep(1.0, 5.0, sign);
      let ink = (1.0 - smoothstep(-0.6, 0.6, block)) * (1.0 - 0.85 * smoothstep(0.70, 0.86, speck * 0.55 + dab * 0.62));
      let clear = max(1.0 - smoothstep(-0.55, 0.55, frame), 1.0 - smoothstep(-0.5, 0.5, sign));
      var c = u.seal * (0.86 + 0.34 * dab) * (1.0 + 0.35 * u.lit + 0.18 * u.hover);
      c = mix(c, c * 0.72, smoothstep(-2.4, -0.2, block) * 0.6);
      return vec4f(mix(c, mix(u.cream, vec3f(1.0, 0.93, 0.74), u.lit), clear), ink * mix(0.95, 0.92, clear));
    }`, { w: 52, h: 52, x: PLAY.x, y: PLAY.y, uniforms: { seal: SEAL, cream: CREAM, playing: 0, hover: 0, lit: 1 } });
  seal.rotation.z = -0.05;

  // ---- the fuse: a narrow strip of the same paper that burns as long as the song lasts
  const ticks = kit.canvas(500, 24, (g) => { // a dab of ink for every line
    g.fillStyle = "#000"; g.fillRect(0, 0, 500, 24); g.fillStyle = "#fff";
    for (const l of lines) { const x = 250 + lerp(FUSE.x0, FUSE.x1, l.start / end), k = 0.5 + 0.5 * clamp((l.end - l.start) / 5); g.beginPath(); g.ellipse(x, 12 + 2 * (hash(l.i) - 0.5), 1.25, 5.6 * k, 0.12 + 0.3 * (hash(l.i + 9) - 0.5), 0, 7); g.fill(); }
  }, 3);
  const fuse = kit.shade(flat, PAPER + `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let W = tex.washi((p * 0.9 + vec2f(300.0, 90.0)) / ${TILE}.0);
      let mid = 1.4 * sin(p.x * 0.019 + 1.0) - 6.0; let y = p.y - mid;
      let tall = 8.6 + 2.2 * (noise(vec2f(p.x * 0.03, 3.0 + step(0.0, y) * 5.0)) - 0.5) + 1.2 * (noise(vec2f(p.x * 0.3, 6.0 + step(0.0, y) * 5.0)) - 0.5) + (W.r - 0.3) * 2.0;
      let front = u.at + (noise(vec2f(y * 0.25, floor(u.at * 0.12))) - 0.5) * 7.0 + 1.5 * sin(y * 0.4);
      let e = p.x - front;
      let raw = p.x - ${FUSE.x1 + 14}.0 + (W.r * 0.8 + noise(vec2f(y * 0.35, 2.0))) * 8.0;
      let strip = max(abs(y) - tall, max(${FUSE.x0 - 12}.0 - p.x + noise(vec2f(y * 0.35, 5.0)) * 5.0, raw));
      let under = exp(-pow(p.x / 110.0, 2.0)) * u.lit * smoothstep(-14.0, 10.0, y);
      var c = u.cream * vec3f(1.0, 0.97, 0.91) * (0.90 + 0.10 * W.r - 0.10 * (W.g - 0.42) + 0.05 * sin(p.x * 0.05 + 2.0)) * (0.90 + 0.10 * smoothstep(-8.0, 6.0, y)) * (1.0 - 0.4 * W.b);
      c *= mix(vec3f(1.0), vec3f(1.08, 0.88, 0.62), under);
      c = mix(c, vec3f(1.0, 0.97, 0.90), 0.5 * smoothstep(-2.6, 0.0, strip));
      let dab = tex.ticks(vec2f(p.x / 500.0 + 0.5, y / 24.0 + 0.5) + (vec2f(noise(p * 0.9), noise(p * 0.9 + 5.0)) - 0.5) * vec2f(0.0016, 0.03)).r;
      c = mix(c, vec3f(0.09, 0.055, 0.04), smoothstep(0.3, 0.7, dab) * 0.92);
      let hot = 1.0 - smoothstep(2.0, 30.0, e + (noise(p * 0.2) - 0.5) * 14.0);
      c *= mix(vec3f(1.0), vec3f(0.62, 0.34, 0.15), hot);
      c = mix(c, vec3f(0.07, 0.04, 0.03), 1.0 - smoothstep(1.0, 6.5, e + (noise(p * 0.5) - 0.5) * 3.0));
      let live = 0.65 + 0.35 * noise(vec2f(p.y * 0.4, u.now * 5.0)) + 0.5 * u.hit;
      c = mix(c, mix(vec3f(0.92, 0.20, 0.03), vec3f(1.0, 0.80, 0.36), exp(-abs(e) / 1.2) * live), exp(-pow(e / 1.9, 2.0)));
      var o = vec4f(c, cover(strip, 0.6) * cover(-e, 0.7) * (1.0 - 0.35 * smoothstep(-1.6, 0.4, strip)));
      // what is left of it: a line of ash, whole pieces first, then crumbs
      let back = -e; let fold = noise(vec2f(p.x * 0.085, 5.0));
      let thick = 0.35 + 5.0 * exp(-back / 11.0) + 3.6 * smoothstep(0.46, 0.80, fold) * mix(0.55, 1.0, exp(-back / 90.0)) + 1.0 * (noise(vec2f(p.x * 0.5, 2.0)) - 0.5);
      let ash = abs(y + 4.6 - thick * 0.5 + 1.0 * sin(p.x * 0.045)) - thick;
      var g = mix(vec3f(0.10, 0.075, 0.065), vec3f(0.50, 0.45, 0.41), smoothstep(0.40, 0.85, noise(p * vec2f(0.22, 0.8) + vec2f(0.0, p.x * 0.1))));
      g = mix(g, vec3f(0.95, 0.28, 0.05), smoothstep(0.60, 0.80, noise(vec2f(p.x * 0.30 + p.y * 0.2, u.now * 1.3))) * exp(-back / 24.0));
      o = over(vec4f(g, cover(ash, 0.6) * step(0.0, back) * smoothstep(${FUSE.x0 - 14}.0, ${FUSE.x0 - 6}.0, p.x)), o);
      // the small flame that eats along it
      let fu = p.y - mid - 6.0; let f = vec2f(p.x - u.at + 0.5 - 0.010 * fu * fu * (0.7 * u.lean + 0.5 * sin(u.now * 7.0)), fu); let tallF = (19.0 * (0.72 + 0.35 * u.high + 0.16 * sin(u.now * 13.0)) * u.play + 5.0) * u.burning;
      let t = clamp(f.y / max(tallF, 0.1), 0.0, 1.0); let w = 4.8 * pow(t + 0.05, 0.42) * pow(max(1.0 - t, 0.0), 0.85);
      let fl = max(abs(f.x) - w, max(-f.y - 1.0, f.y - tallF));
      let fc = mix(vec3f(0.96, 0.34, 0.05), vec3f(1.0, 0.88, 0.50), smoothstep(0.0, 3.0, -fl));
      return over(o, vec4f(fc, cover(fl, 0.9) * 0.94 * u.burning));
    }`, { w: 540, h: 64, y: FUSE.y + 6, uniforms: { cream: CREAM, at: 0, lit: 1, lean: 0, burning: 1 }, textures: { washi, ticks } });

  // ---- the words: a strip torn from the roll for every line, the lantern shining through it
  const INK = { w: 800, h: 88 }, MAX = 752, LEAD = 0.5, HOLD = 1.5, FACE = (px) => `900 ${px}px "Kaiti SC", "YuKyokasho", "Orgel Hand", "Hiragino Mincho ProN", serif`;
  const BANDCODE = PAPER + `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let px = p.x; let y = p.y - 2.2 * sin(px * 0.0085 + u.seed);
      let at = vec2f(px + u.seed * 97.0, y + u.seed * 41.0) * 0.86;
      let W = tex.washi(at / ${TILE}.0); let W2 = tex.washi((at + vec2f(0.8, -0.8)) / ${TILE}.0);
      // torn: along the sides nearly straight, at the ends as it came
      let side = (noise(vec2f(px * 0.010, u.seed + step(0.0, y) * 9.0)) - 0.5) * 8.0 + (noise(vec2f(px * 0.10, u.seed + 3.0 + step(0.0, y) * 9.0)) - 0.5) * 2.6;
      let hairs = (W.r - 0.28) * 6.0;
      let raw = (noise(vec2f(y * 0.06, u.seed + 20.0)) - 0.5) * 44.0 + (noise(vec2f(y * 0.3, u.seed + 23.0)) - 0.5) * 9.0;
      let lie = min(px - u.ends.x + raw + y * 0.22, u.ends.y - px + raw * 0.8 + y * 0.30);
      let d = max(abs(y) - ${BAND.h / 2}.0 - side, -lie) - hairs;

      // light from behind: strong before the lantern, and beyond it what the paper carries on
      let ly = p.y + ${BAND.y}.0; let r = girth((ly - BOT) / (TOP - BOT));
      let body = 1.0 - smoothstep(-20.0, 16.0, abs(px) - r); let past = max(abs(px) - r, 0.0);
      let near = exp(-pow(abs(px - u.flame.x) / 90.0, 2.0)); let spill = exp(-past / 170.0) * (1.0 - body);
      let tau = 0.56 + 0.95 * (W.g - 0.42) + 0.46 * W.r + 1.2 * W.b;
      let glow = through(u.flame.w * (0.62 * body + 0.75 * near + 0.42 * spill) * (1.0 + 0.16 * (y / 50.0)), tau + 0.35 * (1.0 - body) + 0.9 * (1.0 - exp(-past / 200.0)));
      let wr = noise(at * 0.02); let wx = noise((at + vec2f(5.0, 0.0)) * 0.02) - wr; let wy = noise((at + vec2f(0.0, 5.0)) * 0.02) - wr;
      let n = normalize(vec3f(-wx * 1.1 - (W2.r - W.r) * 0.22, -wy * 1.1 - (W2.r - W.r) * 0.22, 1.0));
      let diff = dot(n, normalize(vec3f(-0.45, 0.62, 0.64)));
      let sheen = u.cream * vec3f(1.0, 0.965, 0.90) * (0.56 + 0.60 * diff) * (1.0 + 0.07 * (W.r - 0.3) - 0.10 * (W.g - 0.42)) * (1.0 - vec3f(0.35, 0.5, 0.6) * W.b);
      let warm = clamp(u.flame.w * spill, 0.0, 1.0);
      var c = mix(sheen * mix(vec3f(1.0), vec3f(1.04, 0.86, 0.60), warm), sheen * (0.30 + 0.80 * glow) + 0.10 * glow, 0.90 * clamp(u.flame.w, 0.0, 1.0) * body);
      // the ribs of the lantern show through, very faintly
      let kr = fract(17.0 * ((ly + 26.0 * sqrt(max(1.0 - px * px / (r * r), 0.0)) - BOT) / (TOP - BOT)) + 0.2);
      c *= 1.0 - vec3f(0.05, 0.09, 0.13) * body * exp(-pow(min(kr, 1.0 - kr) * 20.0 / 2.6, 2.0));
      // towards the tear the sheet gets thin and woolly
      let wool = smoothstep(-9.0, 0.0, d);
      c = mix(c, vec3f(1.0, 0.965, 0.88) * (0.86 + 0.14 * W.r + 0.06 * glow), wool * 0.55);

      // sumi: it was brushed on thin; sung, it is flooded, and the fibres draw it out
      let one = vec2f(${INK.w}.0, ${INK.h}.0); let iu = vec2f(px / u.fit, p.y / u.fit) / one + 0.5;
      let jag = vec2f(noise(p * 0.55) - 0.5, noise(p * 0.55 + 9.0) - 0.5) * 0.6 / one;
      let sharp = tex.ink(iu + jag, 0.0).r; let soft = tex.ink(iu + jag * 2.0, 2.3).r;
      let flood = 1.0 - smoothstep(-7.0, 7.0, px - u.sung + (noise(p * 0.12) - 0.5) * 20.0);
      let soaked = 1.0 - smoothstep(-60.0, 60.0, px - u.dry);
      let draw = (W.r - 0.24) * mix(0.06, 0.16 + 0.14 * soaked, flood) + (noise(p * 0.5) - 0.5) * 0.06;
      let line = smoothstep(0.32, 0.54, mix(sharp, soft, 0.30) + draw * smoothstep(0.02, 0.5, soft) + 0.07 * flood);
      let pool = clamp(1.5 * (sharp - soft) + 0.5, 0.0, 1.0); let brush = noise(vec2f(p.x * 0.10 + p.y * 0.34, p.y * 0.10 - p.x * 0.05));
      let wick = noise(vec2f(p.x * 0.55 + p.y * 0.2, p.y * 0.55 - p.x * 0.2)); let halo = smoothstep(0.14, 0.52, soft + (W.r - 0.3) * 0.5 + (wick - 0.5) * 0.28 + 0.06 * soaked) * smoothstep(0.03, 0.2, soft) * (1.0 - line);
      c *= mix(vec3f(1.0), vec3f(0.34, 0.23, 0.16), halo * mix(0.10, 0.50 + 0.22 * soaked, flood));
      let thin = mix(c * u.wash, u.wash, 0.75) * (1.16 - 0.40 * (1.0 - pool) - 0.18 * brush);
      let fresh = flood * (1.0 - soaked);
      let full = u.sumi * (1.0 + 0.9 * brush) + vec3f(0.34, 0.26, 0.18) * fresh * pow(clamp(1.0 - pool, 0.0, 1.0), 3.0) * 0.8;
      c = mix(c, mix(thin, full, flood), line * mix(0.93, 1.0, flood));

      // it comes off the roll from the left …
      let edge = mix(u.ends.x - 14.0, u.ends.y + 24.0, u.drawn); let ro = px - edge; let rolling = 1.0 - smoothstep(0.93, 1.0, u.drawn);
      let round = clamp(ro / 9.0, -1.0, 1.0);
      let rollC = u.cream * (0.50 + 0.55 * sqrt(max(1.0 - round * round, 0.0)) - 0.20 * round) * (0.92 + 0.14 * W.r);
      let rollA = cover(max(abs(ro) - 9.0, abs(y) - ${BAND.h / 2 + 3}.0 - side * 0.4), 0.7) * rolling;
      let castA = 0.34 * exp(-max(ro - 9.0, 0.0) / 9.0) * step(9.0, ro) * cover(abs(y) - 49.0, 4.0) * rolling;
      var a = cover(d, 0.75) * (1.0 - 0.45 * smoothstep(-3.5, 0.5, d)) * mix(1.0, cover(ro, 0.7), step(u.drawn, 0.999));
      // … and at the end of a verse it burns away from both its ends
      let e = lie - u.gone * (u.ends.y - u.ends.x) * 0.60 + (noise(vec2f(px * 0.05, y * 0.06) + u.seed) - 0.5) * 44.0 * min(1.0, u.gone * 9.0);
      let lit = step(0.0001, u.gone);
      c *= mix(vec3f(1.0), vec3f(0.55, 0.30, 0.14), lit * (1.0 - smoothstep(4.0, 40.0, e)));
      c = mix(c, vec3f(0.06, 0.035, 0.03), lit * (1.0 - smoothstep(3.0, 11.0, e)));
      c = mix(c, mix(vec3f(0.95, 0.24, 0.04), vec3f(1.0, 0.82, 0.40), exp(-abs(e - 1.0) / 1.4)), lit * exp(-pow((e - 1.0) / 2.4, 2.0)));
      a *= mix(1.0, cover(-e, 0.8), lit);
      return over(over(vec4f(0.05, 0.02, 0.01, castA), vec4f(c, a)), vec4f(rollC, rollA));
    }`;
  const bands = [0, 1].map(() => {
    const b = { line: null, at: [], fit: 1 };
    b.ink = kit.canvas(INK.w, INK.h, (g, w, h) => {
      g.fillStyle = "#000"; g.fillRect(0, 0, w, h);
      if (!b.line) return;
      const chars = [...b.line.text], n = chars.length, size = n <= 5 ? 62 : n <= 12 ? 56 : 51, kana = /[ぁ-ヿ]/;
      const put = chars.map((c) => { const s = size * (kana.test(c) ? 0.93 : 1.03); g.font = FACE(s); return { c, s, w: (/\s/.test(c) ? size * 0.42 : g.measureText(c).width) + size * 0.03 }; });
      const all = put.reduce((a, x) => a + x.w, 0), k = Math.min(1, 776 / all);
      let x = w / 2 - (all * k) / 2;
      g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "alphabetic";
      b.at = put.map((q, i) => { const r = hash(b.line.i * 31 + i), cx = x + (q.w * k) / 2; g.save(); g.translate(cx, h / 2 + (r - 0.5) * 3.4); g.rotate((hash(i * 7 + b.line.i) - 0.5) * 0.07); g.font = FACE(q.s * k); g.fillText(q.c, 0, q.s * k * 0.37); g.restore(); x += q.w * k; return [cx - (q.w * k) / 2 - w / 2, cx + (q.w * k) / 2 - w / 2]; });
      b.wide = all * k;
    }, 2.5);
    b.mesh = kit.shade(front, BANDCODE, { w: 930, h: 136, y: BAND.y, uniforms: { cream: CREAM, sumi: SUMI, wash: WASH, ends: [-420, 420], drawn: 1, gone: 0, seed: 0, sung: -500, dry: -500, fit: 1, flame: [0, 0, 0, 1] }, textures: { washi, ink: b.ink } });
    b.mesh.rotation.z = 0.016;
    return b;
  });
  /** which line has the strip, how far it is unrolled, how much of it is burnt: all from the song's time */
  const strip = (t) => {
    let l = null;
    for (const x of lines) { if (x.start - LEAD > t) break; l = x; }
    if (!l) return null;
    const next = lines[l.i + 1], leaves = !next || next.start - l.end > HOLD + 1.2, was = lines[l.i - 1];
    return { l, drawn: ease.smooth((t - l.start + LEAD) / 0.42), gone: leaves ? clamp((t - l.end - HOLD) / 0.95) ** 1.3 : 0, was: was && l.start - was.end <= HOLD + 1.2 ? was : null };
  };
  const wear = (b, l) => {
    if (b.line === l) return;
    b.line = l; b.ink.redraw(); b.fit = Math.min(1.0, MAX / Math.max(1, b.wide));
    const w = clamp(b.wide * b.fit + 250, 700, 858), off = (hash(l.i * 3 + 1) - 0.5) * (872 - w);
    b.mesh.set({ ends: [off - w / 2, off + w / 2], seed: 1 + ((l.i * 5) % 17) * 1.31, fit: b.fit });
  };
  /** where the ink has got to at a time, px */
  const inkAt = (b, t) => {
    const cs = b.line.chars;
    if (t <= b.line.start) return -500;
    for (let i = 0; i < cs.length; i++) if (t < cs[i].end) { const [x0, x1] = b.at[i] ?? [0, 0]; return lerp(x0, x1, clamp((t - cs[i].start) / Math.max(0.03, cs[i].end - cs[i].start))) * b.fit; }
    return 520;
  };

  // ---- in the chorus scraps of the paper come loose and rise over the desk, burning up as they go
  const N = 120, scraps = (() => {
    const g = kit.keep(new THREE.InstancedBufferGeometry()), T = TSL;
    g.setIndex([0, 1, 2, 2, 1, 3]);
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, 1, 0, 1, 1, 0, -1, -1, 0, 1, -1, 0]), 3));
    g.instanceCount = N;
    const [a, b] = ["scrapA", "scrapB"].map((n) => { const x = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); x.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, x); return x; });
    const A = T.attribute("scrapA", "vec4"), B = T.attribute("scrapB", "vec4"), q = T.positionGeometry.xy, l = q.mul(T.vec2(A.w.mul(T.abs(B.z).mul(0.8).add(0.2)), A.w)), s = T.sin(A.z), c = T.cos(A.z);
    const m = kit.keep(new THREE.MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide })), now = T.uniform(0);
    m.positionNode = T.vec3(l.x.mul(c).sub(l.y.mul(s)).add(A.x), l.x.mul(s).add(l.y.mul(c)).add(A.y), 0);
    m.fragmentNode = T.wgslFn(`fn scrap(q: vec2f, b: vec4f, now: f32) -> vec4f {
        let s = b.x * 61.0;
        // a torn piece: long or broad, with a fold in it and often a rib's line across
        let slim = 1.0 + 1.9 * fract(b.x * 7.0); let y = q.y - 0.24 * sin(q.x * 2.2 + s);
        let shape = max(abs(q.x + 0.5 * q.y * (b.x - 0.5)) - 0.76, abs(y) * slim - 0.62) + 0.46 * (sn(q * 1.6 + s) - 0.45) + 0.20 * (sn(q * 4.6 + s) - 0.5) + 0.09 * (sn(q * 13.0 + s) - 0.5) + 0.05 * (sn(q * 31.0 + s) - 0.5);
        let e = -shape - b.y * 1.15 + 0.55 * b.y * (sn(q * 2.6 + s + 9.0) - 0.5);
        let fd = q.x * cos(s) + q.y * sin(s) + 0.25 * (b.x - 0.5); let fold = smoothstep(-0.03, 0.03, fd);
        let fib = smoothstep(0.62, 0.95, sn(vec2f(q.x * 2.0 + q.y * 14.0, q.y * 2.0 - q.x * 3.0) + s)) + smoothstep(0.66, 0.95, sn(vec2f(q.x * 13.0 - q.y * 6.0, q.y * 2.0 + q.x) + s));
        let pulp = sn(q * 3.1 + s * 1.7);
        let heat = 0.50 + 0.34 * fold * (0.6 + 0.4 * b.z) - 0.10 * (1.0 - fold) + 0.30 * q.x * sin(s * 3.0) + 0.20 * (pulp - 0.5) - 0.30 * b.y + 0.07 * sin(now * 9.0 + s);
        let tau = 0.25 + 0.45 * fib + 2.3 * clamp(1.0 - heat, 0.0, 1.0);
        var c = (1.0 - exp(-3.1 * exp(-tau * vec3f(0.12, 0.86, 2.2)))) * vec3f(1.0, 0.97, 0.86);
        let rib = abs(y - 0.16 + 0.5 * (fract(b.x * 13.0) - 0.5) + 0.12 * q.x * q.x); c *= 1.0 - vec3f(0.45, 0.60, 0.66) * exp(-rib * rib / 0.0009) * step(0.4, fract(b.x * 29.0));
        c *= 1.0 - 0.16 * exp(-fd * fd / 0.0016);
        c = mix(c, c * vec3f(0.82, 0.38, 0.14), (1.0 - smoothstep(0.0, 0.30, e + 0.34 * (sn(q * 3.4 + s) - 0.5))) * 0.9);
        c = mix(c, vec3f(0.12, 0.05, 0.03), 1.0 - smoothstep(0.0, 0.05, e + 0.09 * (sn(q * 8.0 + s) - 0.6)));
        let spark = exp(-pow((e - 0.02) / 0.03, 2.0)) * smoothstep(0.34, 0.62, sn(q * 4.0 + vec2f(now * 1.7, s)) + 0.35 * b.y);
        c = mix(c, vec3f(1.0, 0.55, 0.14), spark);
        let lin = pow(clamp(c, vec3f(0.0), vec3f(1.0)), vec3f(2.2));
        return vec4f(lin, smoothstep(-0.02, 0.02, e) * b.w);
      }
      fn sh(p: vec2f) -> f32 { var k = fract(vec3f(p.xyx) * 0.1031); k += dot(k, k.yzx + 33.33); return fract((k.x + k.y) * k.z); }
      fn sn(p: vec2f) -> f32 { let i = floor(p); let f = fract(p); let w = f * f * (3.0 - 2.0 * f); return mix(mix(sh(i), sh(i + vec2f(1.0, 0.0)), w.x), mix(sh(i + vec2f(0.0, 1.0)), sh(i + vec2f(1.0, 1.0)), w.x), w.y); }`)({ q: T.varying(q), b: T.varying(B), now });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; behind.add(mesh);
    return {
      at(t, play) {
        let k = -1; RISES.forEach(([s, e], i) => { if (t >= s && t < e + 5) k = i; });
        const w = k < 0 ? null : RISES[k];
        mesh.visible = !!w; now.value = play;
        if (!w) return;
        const before = RISES[k - 1] && t < RISES[k - 1][1] + 5 ? RISES[k - 1] : null;
        for (let i = 0; i < N; i++) {
          let c = w; // the last ones of the rise before are still in the air
          if (before && i % 3 === 0 && t < w[0] + 4.5) c = before;
          const span = c[1] - c[0], h = (n) => hash(i * 5.31 + n * 1.7 + c[0]), life = 3.4 + 2.6 * h(1), every = life + 0.4;
          const first = c[0] + h(2) ** 1.3 * every * 0.8, turn = Math.floor((t - first) / every), born = first + turn * every, age = (t - born) / life;
          const on = turn >= 0 && born < c[1] - 0.2 && age < 1 && i < N * (0.30 + 0.70 * c[2]) && span > 0;
          const H2 = (n) => hash(i * 9.17 + n * 2.3 + turn * 3.9 + c[0]), side = (i + turn) % 2 ? 1 : -1, spread = (i * 0.618 + H2(5) * 0.2) % 1, top = H2(2) < 0.55, y0 = top ? 214 : lerp(-20, 190, H2(3)), x0 = side * (top ? 40 * H2(4) : 74), far = 0.35 + 0.65 * c[2];
          const x1 = side * (top ? 120 + 330 * spread * far : 165 + 275 * spread * far), y1 = top ? lerp(110, 226, H2(6)) : Math.min(226, y0 + 40 + 150 * H2(6)), q = clamp(age), o = 1 - (1 - q) ** 1.8;
          const x = lerp(x0, x1, o) + 13 * Math.sin(q * 9 + i) * q, y = lerp(y0, y1, q ** 1.15) + (top ? 24 * Math.sin(Math.PI * Math.min(1, q * 1.9)) * (1 - q) : -16 * Math.sin(Math.PI * q)) + 5 * Math.sin(q * 13 + i * 2);
          const P = a.array, Q = b.array, k4 = i * 4;
          P[k4] = x; P[k4 + 1] = y; P[k4 + 2] = i + q * (3 + 5 * H2(7)) * side; P[k4 + 3] = (6 + 22 * H2(8) ** 2.2) * (0.8 + 0.35 * c[2]);
          Q[k4] = h(5); Q[k4 + 1] = clamp((q - 0.38) / 0.62) ** 1.3; Q[k4 + 2] = Math.cos(q * (6 + 7 * H2(9)) + i); Q[k4 + 3] = on ? clamp(q * 30) : 0;
        }
        a.needsUpdate = b.needsUpdate = true;
      },
    };
  })();

  kit.controls({ play: { x: PLAY.x, y: PLAY.y, r: 26 }, seek: { from: [FUSE.x0, FUSE.y], to: [FUSE.x1, FUSE.y], reach: 13 } });
  kit.post({ shadow: 0.42 });

  const flame = [0, FLAME, 0, 1];
  let power = 0.3, hover = 0, says = "";
  return {
    frame(m) {
      const t = m.t, p = m.p, up = rise(t), n = m.now, beat = m.bass * 0.10 + m.hit * 0.16;
      // from a spark to a flame that fills the whole lantern
      const lit = ease.out(t / 2.4), climb = 14 + 62 * ease.out(p / 0.13) + 95 * ease.smooth((p - 0.08) / 0.4) + 110 * ease.smooth((p - 0.4) / 0.45) + 260 * ease.smooth((p - 0.78) / 0.2) + 60 * up;
      const want = (0.30 + 0.70 * lit) * (0.62 + 0.38 * ease.smooth(p / 0.16)) * (0.98 + 0.34 * up + 0.24 * ease.smooth((p - 0.8) / 0.18)) * (0.80 + 0.20 * m.play) + (beat + 0.05 * Math.sin(n * 11.3) * Math.sin(n * 4.1)) * m.play * lit;
      power = kit.follow(power, want, want > power ? 0.05 : 0.16, m.dt);
      flame[2] = kit.follow(flame[2], (Math.sin(n * 1.3) * 0.45 + Math.sin(n * 2.9 + 1) * 0.3) * (0.35 + 1.1 * m.mid) + m.hit * 0.5 * Math.sin(n * 7), 0.12, m.dt);
      flame[0] = flame[2] * 7; flame[1] = FLAME + (m.bass * 7 + 2 * Math.sin(n * 8.7)) * lit; flame[3] = power;
      const turn = turned(t) + 0.02 * Math.sin(n * 0.7);
      lantern.set({ flame, reach: climb * (0.96 + 0.10 * m.level), big: (0.10 + 0.90 * ease.out(p / 0.15)) * (0.9 + 0.25 * m.bass + 0.35 * up), turn, kinds: [comes(p, 0.03, 0.12), comes(p, 0.22, 0.36), comes(p, 0.12, 0.2)], stars: comes(p, 0.42, 0.6) });

      const now = strip(t), [A, B] = now && now.l.i % 2 ? [bands[1], bands[0]] : bands;
      for (const b of bands) b.mesh.visible = false;
      if (now) {
        const show = (b, l, drawn, gone) => { wear(b, l); b.mesh.visible = gone < 1; b.mesh.renderOrder = l.i + 1; b.mesh.set({ drawn, gone, flame, sung: inkAt(b, t), dry: inkAt(b, t - 1.1) }); };
        if (now.was && now.drawn < 1) show(B, now.was, 1, 0.16 * ease.smooth((now.drawn - 0.72) / 0.28)); // its longer ends are gone before the new one lies still
        show(A, now.l, now.drawn, now.gone);
      }

      const atX = lerp(FUSE.x0, FUSE.x1, p);
      fuse.set({ at: atX, lit: clamp(power), lean: flame[2], burning: 1 - ease.smooth((p - 0.992) / 0.008) });
      scraps.at(t, n);

      hover = kit.follow(hover, m.hover === "play" ? 1 : 0, 0.08, m.dt);
      seal.set({ playing: m.playing ? 1 : 0, hover, lit: clamp(power * 0.9) }); seal.scale.setScalar(1 + 0.07 * hover);
      const over = m.hover === "seek" ? `${kit.time(t)}\n${kit.time(m.duration)}` : "";
      if (over !== says) { says = over; if (over) clock.set(over); clock.position.set(52, 92, 0); }
      clock.visible = !!says; title.visible = artist.visible = !says;
    },
  };
}
