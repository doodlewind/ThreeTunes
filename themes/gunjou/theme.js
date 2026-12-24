export const about = {
  name: "One Tube of Blue",
  note: "A canvas on an easel and a single pigment. The picture is painted for as long as the song lasts, and is finished with its last note.",
  palette: ["#191bbe", "#0c0b6b", "#ecefF5", "#a9b2f5"],
};

// Everything is laid out on a sheet 780 wide, y down, as a painter would sketch it; S turns it into stage px.
const S = 0.79, CX = 379, CY = 326;
const LEDGE = { x0: 118, x1: 640, y: 455, end: 538 }, SWASH = { y: 468, h: 126 };
const X = (x) => (x - CX) * S, Y = (y) => (CY - y) * S;
const ULTRA = "#191bbe", DEEP = "#0c0b6b", MILK = "#ecefF5", THIN = "#a4adf8";

const COMMON = `
  const S = ${S}; const C = vec2f(${CX}.0, ${CY}.0);
  fn sheet(p: vec2f) -> vec2f { return vec2f(p.x / S + C.x, C.y - p.y / S); }
  fn cover(d: f32, w: f32) -> f32 { return 1.0 - smoothstep(-w, w, d); }
`;

export default function ({ THREE, kit }) {
  const pigments = { ultra: ULTRA, deep: DEEP, milk: MILK };

  // ---- the painting: a window over the sea and a low sun, in one pigment
  const study = (g, n) => {
    g.scale(n / 100, n / 100);
    const sky = g.createLinearGradient(0, 0, 0, 62);
    sky.addColorStop(0, "#3a3a3a"); sky.addColorStop(0.7, "#c4c4c4"); sky.addColorStop(1, "#f4f4f4");
    g.fillStyle = sky; g.fillRect(0, 0, 100, 62);
    g.fillStyle = "#fff"; g.beginPath(); g.arc(66, 44, 9, 0, 7); g.fill();
    g.fillStyle = "#e6e6e6";
    for (const [x, y, r] of [[18, 30, 9], [28, 26, 11], [40, 31, 8], [80, 20, 7], [89, 23, 8]]) { g.beginPath(); g.ellipse(x, y, r, r * 0.55, 0, 0, 7); g.fill(); }
    const sea = g.createLinearGradient(0, 60, 0, 100);
    sea.addColorStop(0, "#777"); sea.addColorStop(1, "#0a0a0a");
    g.fillStyle = sea; g.fillRect(0, 60, 100, 40);
    g.fillStyle = "#f2f2f2";
    for (let i = 0; i < 9; i++) g.fillRect(58 + i * 0.6 - (i % 3) * 3, 61.5 + i * 3.6, 17 - i * 1.1 + (i % 2) * 4, 1.1);
    g.fillStyle = "#141414"; g.fillRect(0, 0, 4, 100); g.fillRect(96, 0, 4, 100); g.fillRect(0, 0, 100, 3.5); g.fillRect(48.8, 0, 2, 100);
  };
  const strokes = kit.painter(study, { seed: 41 });
  const paint = kit.marks(strokes.length / 8, strokes);

  // ---- in the chorus the paint goes over the edge of the canvas and out over the desk
  const flat = kit.layer();
  const over = kit.marks(104, (i) => {
    const h = (k) => kit.hash(i * 7.3 + k), side = i % 5 === 0 ? 0 : i % 2 ? 1 : -1, a = h(1) - 0.5, out = h(2) ** 1.8;
    // around the canvas, which takes the middle 418 of the sheet's 900; the later the stroke, the further out
    const far = 0.225 + (0.02 + 0.07 * out) * (0.4 + 0.9 * i / 104), x = side ? side * far : a * 0.4, y = side ? a * 0.42 - 0.01 : 0.222;
    const tone = y > 0.09 ? 0.62 + 0.3 * h(3) : y > -0.03 ? 0.1 + 0.4 * h(3) : 0.7 + 0.3 * h(3);
    return [0.5 + x, 0.5 + y, (side ? side * (0.1 + a * 0.8) : 0) + (h(4) - 0.5) * 0.5 + (side < 0 ? Math.PI : 0), 0.09 + 0.15 * h(5) * (1 - out * 0.5), 0.016 + 0.036 * h(6) * (1 - out * 0.4), tone, h(7), 0.45 + 0.35 * h(8)];
  }, { w: 1280, h: 1280 });
  const beyond = kit.shade(flat, `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let px = 1.0 / 1280.0; let t = tex.art(uv);
      let hx = tex.art(uv + vec2f(px, 0.0)).g - tex.art(uv - vec2f(px, 0.0)).g; let hy = tex.art(uv + vec2f(0.0, px)).g - tex.art(uv - vec2f(0.0, px)).g;
      let n = normalize(vec3f(-hx * 2.6, -hy * 2.6, 1.0)); let k = t.r / max(t.a, 0.001);
      var c = mix(u.milk, mix(u.milk, u.ultra, 0.40), smoothstep(0.05, 0.42, k));
      c = mix(mix(c, u.ultra, smoothstep(0.36, 0.72, k)), u.deep, smoothstep(0.74, 1.0, k) * 0.8);
      c = c * (0.72 + 0.40 * dot(n, vec3f(-0.45, 0.62, 0.64))) + vec3f(0.34, 0.36, 0.42) * pow(clamp(n.y * 0.62 - n.x * 0.45 + n.z * 0.62, 0.0, 1.0), 34.0) * 0.5;
      return vec4f(c, smoothstep(0.35, 0.65, t.a) * smoothstep(u.gone - 0.12, u.gone, uv.x * 0.4 + uv.y * 0.3 + 0.3 * noise(p * 0.03) + 0.12));
    }`, { w: 900 * S, h: 900 * S, x: X(379), y: Y(244), uniforms: { ...pigments, gone: 0 }, textures: { art: over.texture } });
  const choruses = kit.song.sections.filter((x) => x.kind === "chorus"), last = choruses[choruses.length - 1];

  // ---- the easel, the canvas on it, the ledge
  const easel = kit.shade(flat, COMMON + `
    fn paint(p0: vec2f, uv0: vec2f) -> vec4f {
      let p = sheet(p0);
      let grain = hash21(floor(p * 2.0)) * 0.5 + noise(p * 1.3) * 0.5;
      var o = vec3f(0.0);
      var a = 0.0;
      let L = normalize(vec3f(-0.45, -0.62, 0.64));

      // raw wood washed white, shaded with the same blue
      let legs = array<vec4f, 3>(vec4f(376.0, 9.0, 380.0, 480.0), vec4f(226.0, 440.0, 152.0, 640.0), vec4f(534.0, 440.0, 610.0, 640.0));
      for (var i = 0; i < 3; i++) {
        let s = legs[i];
        let ab = s.zw - s.xy;
        let t = clamp(dot(p - s.xy, ab) / dot(ab, ab), 0.0, 1.0);
        let n = normalize(vec2f(-ab.y, ab.x));
        let d = dot(p - s.xy - ab * t, n);
        let l = length(p - s.xy - ab * t);
        let hw = select(8.0, 9.5, i == 0);
        let on = cover(max(abs(d), l * step(0.001, l - abs(d))) - hw, 0.7);
        let wood = fbm(vec2f(d * 0.35, t * 9.0 + f32(i) * 4.0), 3);
        var c = u.milk * (0.90 + 0.12 * wood);
        c = mix(c, mix(u.ultra, u.milk, 0.45), smoothstep(-0.2, 1.0, d / hw * select(1.0, -1.0, i == 1)) * (0.35 + 0.35 * wood));
        o = mix(o, c, on); a = max(a, on);
      }

      // where p is on the leaning canvas (inverse bilinear)
      let qa = vec4f(170.0, 50.0, 588.0, 34.0); let qb = vec4f(600.0, 452.0, 158.0, 449.0);
      let e = qa.zw - qa.xy; let f = qb.zw - qa.xy; let g = qa.xy - qa.zw + qb.xy - qb.zw; let h = p - qa.xy;
      let k2 = g.x * f.y - g.y * f.x; let k1 = e.x * f.y - e.y * f.x + h.x * g.y - h.y * g.x; let k0 = h.x * e.y - h.y * e.x;
      let w = sqrt(max(k1 * k1 - 4.0 * k0 * k2, 0.0));
      let v1 = (-k1 - w) / (2.0 * k2); let v2 = (-k1 + w) / (2.0 * k2);
      let v = select(v2, v1, v1 > -0.2 && v1 < 1.2);
      let den = e + g * v; let num = h - f * v;
      let uv = vec2f(select(num.y / den.y, num.x / den.x, abs(den.x) > abs(den.y)), v);
      let dq = max(max(-uv.x, uv.x - 1.0), max(-uv.y, uv.y - 1.0)) * 420.0;
      // its shadow on the easel, its stretcher's side
      let sp = (uv - 0.5) - vec2f(0.012, 0.03);
      let sh = exp(-pow(max(max(abs(sp.x), abs(sp.y)) * 420.0 - 203.7, 0.0) / 17.0, 1.2)) * 0.36;
      o = mix(o, vec3f(0.04, 0.045, 0.16) * a, sh * 0.8 * a);
      let side = cover(dq - 5.0, 0.7) * step(0.0, uv.x);
      o = mix(o, u.milk * (0.70 + 0.10 * grain), side); a = max(a, side);

      // the paint: tone, height, where there is any
      let at = vec2f(uv.x, 1.0 - uv.y); let px = 1.0 / 1024.0;
      let weave = 0.5 + 0.25 * sin(uv.x * 882.0) + 0.25 * sin(uv.y * 882.0);
      let t = tex.art(at);
      let hx = tex.art(at + vec2f(px, 0.0)).g - tex.art(at - vec2f(px, 0.0)).g;
      let hy = tex.art(at - vec2f(0.0, px)).g - tex.art(at + vec2f(0.0, px)).g;
      let bare = 1.0 - smoothstep(0.1, 0.6, t.b);
      let n = normalize(vec3f(-hx * 2.6 + u.look.x * 0.12, -hy * 2.6 + u.look.y * 0.12, 1.0));
      // one pigment: thin it is violet-white, thick it goes nearly black
      let k = t.r;
      var c = mix(u.milk, mix(u.milk, u.ultra, 0.40), smoothstep(0.05, 0.42, k));
      c = mix(c, u.ultra, smoothstep(0.36, 0.72, k));
      c = mix(c, u.deep, smoothstep(0.74, 1.0, k) * 0.8);
      // dry brush: the weave shows through where the paint is thin
      c = mix(c, u.milk, (1.0 - smoothstep(0.25, 0.75, t.g + 0.35 * weave)) * 0.35 * smoothstep(0.1, 0.6, k));
      c = mix(c, u.milk * (0.955 + 0.045 * weave) - vec3f(0.02, 0.02, 0.0) * fbm(uv * 6.0, 3), bare);
      let diff = 0.72 + 0.40 * dot(n, L);
      let spec = pow(clamp(dot(reflect(-L, n), normalize(vec3f(u.look * vec2f(0.4, 0.3), 1.0))), 0.0, 1.0), 34.0);
      c = c * mix(1.0, diff, 1.0 - bare * 0.7) + vec3f(0.80, 0.85, 1.0) * spec * 0.42 * (1.0 - bare);
      let on = cover(dq, 0.7);
      o = mix(o, c * (0.97 + 0.05 * grain), on); a = max(a, on);

      // the ledge, and on it the part of the song already painted
      let ld = sdBox(p - vec2f(379.0, 460.0), vec2f(261.0, 7.5), 1.5);
      let on3 = cover(ld, 0.6);
      let wood = fbm(vec2f(p.x * 0.03, p.y * 0.6), 3);
      var c3 = u.milk * (0.93 + 0.10 * wood);
      c3 = mix(c3, mix(u.ultra, u.milk, 0.40), smoothstep(457.0, 467.0, p.y) * 0.65);
      let done = step(p.x, mix(132.0, ${LEDGE.end}.0, u.progress)) * step(124.0, p.x);
      c3 = mix(c3, u.ultra * (0.92 + 0.2 * wood), done * cover(abs(p.y - 460.5 - (noise(vec2f(p.x * 0.1, 2.0)) - 0.5) * 1.6) - 1.6, 0.4));
      o = mix(o, c3, on3); a = max(a, on3);
      return vec4f(clamp(o, vec3f(0.0), vec3f(1.0)), a);
    }`, { w: 460, h: 540, uniforms: { ...pigments, look: [0, 0] }, textures: { art: paint.texture } });

  // the painter's note, in the lower left corner of the canvas
  const NOTE = { size: 19, font: "mincho", weight: 600, color: MILK, glow: 0.9, glowColor: DEEP };
  const title = kit.text(flat, kit.song.title || " ", NOTE), artist = kit.text(flat, kit.song.artist || " ", { ...NOTE, size: 12.5, weight: 400 });
  if (title.w > 200) title.scale.setScalar(200 / title.w);
  const noteAt = X(174), right = noteAt + Math.min(200, title.w) + 11;
  title.position.set(noteAt + Math.min(200, title.w) / 2, Y(434), 0);
  let note = "";

  // ---- lying on the ledge: a dab for each line, a tube of the pigment, the brush
  const lines = kit.song.lines, end = Math.max(1, kit.song.duration), ledgeX = (t) => kit.lerp(LEDGE.x0 + 14, LEDGE.end, kit.clamp(t / end));
  let sung = -2;
  const dabs = kit.canvas(540, 14, (g) => {
    g.fillStyle = ULTRA;
    lines.forEach((l, i) => { g.globalAlpha = i <= sung ? 1 : 0.35; g.beginPath(); g.ellipse(ledgeX(l.start) - 109, 8 - (i % 3) * 0.4, 1.9, i === sung ? 4.4 : 2.4, 0.2, 0, Math.PI * 2); g.fill(); });
  }, 2);
  if (lines.length) kit.picture(flat, dabs, { w: 540 * S, h: 14 * S, x: X(379), y: Y(454) });

  const TUBE = { x: 592, w: 46, h: 88 };
  const tube = [false, true].map((playing) => kit.canvas(TUBE.w, TUBE.h, (g, w, h) => {
    g.translate(w / 2, h - 1); g.scale(1.62, 1.62);
    const body = g.createLinearGradient(-12, 0, 12, 0);
    body.addColorStop(0, "#dfe3f3"); body.addColorStop(0.25, "#ffffff"); body.addColorStop(0.6, "#e4e7f4"); body.addColorStop(1, "#9aa0d6");
    g.fillStyle = body;
    g.beginPath(); g.moveTo(-12, -47); g.lineTo(12, -47); g.lineTo(9.5, -10); g.quadraticCurveTo(9, -7, 4, -6.5); g.lineTo(-4, -6.5); g.quadraticCurveTo(-9, -7, -9.5, -10); g.closePath(); g.fill();
    const label = g.createLinearGradient(-12, 0, 12, 0);
    label.addColorStop(0, "#1a1cc0"); label.addColorStop(0.25, "#3a3de0"); label.addColorStop(0.6, ULTRA); label.addColorStop(1, DEEP);
    g.fillStyle = label;
    g.beginPath(); g.moveTo(-11.4, -39); g.lineTo(11.4, -39); g.lineTo(9.9, -16); g.lineTo(-9.9, -16); g.closePath(); g.fill();
    g.fillStyle = DEEP; g.fillRect(-12.6, -50, 25.2, 4.4); g.beginPath(); g.roundRect(-5, -7, 10, 7.5, 1); g.fill();
    g.strokeStyle = "rgba(25,27,190,0.45)"; g.lineWidth = 0.7;
    for (const d of [-7, -2, 6]) { g.beginPath(); g.moveTo(d, -45); g.lineTo(d * 0.85, -40); g.stroke(); }
    g.fillStyle = MILK; g.beginPath();
    if (playing) { g.rect(-4.4, -32.5, 3, 10); g.rect(1.4, -32.5, 3, 10); } else { g.moveTo(-3.6, -33); g.lineTo(5.4, -27.5); g.lineTo(-3.6, -22); }
    g.fill();
  }, 4));
  const tubes = tube.map((t) => kit.picture(flat, t, { w: TUBE.w * S, h: TUBE.h * S, x: X(TUBE.x), y: Y(LEDGE.y - TUBE.h / 2 + 2) }));

  const LEAN = [0.34, -0.94], brush = kit.shade(flat, COMMON + `
    fn paint(p0: vec2f, uv: vec2f) -> vec4f {
      let ax = vec2f(${LEAN}); let bp = vec2f(p0.x, -p0.y) / S + ax * 63.0;
      let al = dot(bp, ax); let ac = dot(bp, vec2f(-ax.y, ax.x));
      let handle = max(abs(ac) - mix(3.3, 1.5, clamp((al - 34.0) / 92.0, 0.0, 1.0)) - 1.1 * exp(-pow((al - 48.0) / 16.0, 2.0)), max(34.0 - al, al - 126.0));
      let ferrule = max(abs(ac) - 3.7, max(20.0 - al, al - 36.0));
      let tip = max(abs(ac) - 5.4 * sqrt(clamp(al / 14.0, 0.0, 1.0)) * mix(1.0, 0.72, clamp((al - 14.0) / 8.0, 0.0, 1.0)), max(-al, al - 21.0));
      let away = max(abs(ac + 6.0) - 4.0, max(2.0 - al, al - 120.0));
      let round = clamp(ac / 4.0, -1.0, 1.0);
      var c = vec4f(0.04, 0.045, 0.16, (1.0 - smoothstep(-2.0, 6.0, away)) * 0.30);
      c = over(c, vec4f(mix(u.milk, mix(u.ultra, u.milk, 0.45), smoothstep(-0.3, 1.0, round)), cover(handle, 0.6)));
      c = over(c, vec4f(vec3f(0.70, 0.72, 0.80) * (0.72 + 0.5 * exp(-pow((round + 0.35) * 2.6, 2.0))), cover(ferrule, 0.6)));
      return over(c, vec4f(mix(u.ultra * 1.12, u.deep, smoothstep(-0.6, 1.0, round) * 0.7) + vec3f(0.35) * exp(-pow((round + 0.45) * 4.0, 2.0)) * 0.5, cover(tip, 0.7)));
    }`, { w: 80, h: 130, uniforms: pigments });

  // ---- the words: brushed across in white, on one wide stroke of blue that runs over the edge of everything
  const front = kit.layer(), wordsY = Y(SWASH.y + SWASH.h / 2 + 2);
  const STROKE = COMMON + `
    fn paint(p0: vec2f, uv: vec2f) -> vec4f {
      let p = sheet(p0 + vec2f(0.0, u.up));
      var o = vec4f(0.0);
      let size = vec2f(u.ends.y - u.ends.x, ${SWASH.h}.0);
      let s = (p - vec2f(u.ends.x, ${SWASH.y}.0)) / size;
      let sx = s.x * size.x / 700.0;

      // the sound runs down from it as wet paint
      let n = floor((size.x - 250.0) / 19.0);
      let at = (p.x - u.ends.x - 80.0) / 19.0;
      let i = floor(at); let r = hash22(vec2f(i, 5.0));
      let b = tex.bands(vec2f((i + 0.5) / n * 0.8, 0.5)).x;
      let len = (8.0 + 78.0 * b * (0.62 + 0.38 * r.x)) * smoothstep(s.x * 0.8, s.x * 0.8 + 0.2, u.drawn) * (1.0 - u.gone);
      let cx = (at - i - 0.5 - (r.y - 0.5) * 0.36) * 19.0;
      let y = p.y - ${SWASH.y + SWASH.h * 0.8};
      let wide = mix(3.4, 1.7, clamp(y / len, 0.0, 1.0)) * (0.75 + 0.6 * r.x);
      let bead = length(vec2f(cx, (y - len) * 0.86)) - 3.5 * (0.8 + 0.45 * r.y);
      let on = cover(min(max(abs(cx) - wide, max(-y, y - len)), bead), 0.6) * smoothstep(0.0, 6.0, y) * step(0.0, i) * step(i, n - 1.0);
      let round = clamp(cx / max(wide, 2.0), -1.0, 1.0);
      var c2 = mix(u.ultra * 1.08, u.deep, smoothstep(-0.4, 1.0, round) * 0.7);
      c2 += vec3f(0.42, 0.46, 0.55) * exp(-pow((round + 0.45) * 4.2, 2.0)) * 0.55;
      c2 += vec3f(0.75) * (1.0 - smoothstep(0.5, 1.4, length(vec2f(cx + 1.2, y - len + 0.8))));
      o = vec4f(c2, on);

      // the stroke: hairs along it, full where the brush lands, dry where it lifts
      let sv = (s.y - 0.5) * 2.0 + (s.x - 0.5) * (s.x - 0.5) * 0.42 - 0.04 + (noise(vec2f(sx * 6.0, 1.0 + u.seed)) - 0.5) * 0.10;
      let lane = sv * 11.0 + (noise(vec2f(sx * 4.0, 7.0 + u.seed)) - 0.5) * 0.8;
      let hair = 0.62 * noise(vec2f(sx * 5.0, lane * 1.5 + u.seed)) + 0.38 * noise(vec2f(sx * 13.0 + 4.0, lane * 4.2));
      let next = 0.62 * noise(vec2f(sx * 5.0, (lane + 0.16) * 1.5 + u.seed)) + 0.38 * noise(vec2f(sx * 13.0 + 4.0, (lane + 0.16) * 4.2));
      let edge = 1.0 - smoothstep(0.62, 0.92, abs(sv) + (hair - 0.5) * 0.45);
      let start = smoothstep(0.012, 0.05, sx + (hair - 0.5) * 0.07 - u.gone * 1.3 * size.x / 700.0);
      let lift = smoothstep(0.0, 0.28, (1.0 - s.x) * size.x / 700.0 - (0.5 - hair) * 0.42);
      let tip = u.drawn * 1.25;
      let drawn = smoothstep(tip, tip - 0.09, s.x + (0.5 - hair) * 0.10);
      let ink = smoothstep(0.16, 0.48, edge * start * lift) * drawn;
      let slope = (next - hair) * 1.7;
      let c = mix(u.ultra, u.deep, 0.30 + 0.45 * (hair - 0.4)) * (1.0 + slope * 0.5) + vec3f(0.30, 0.33, 0.42) * pow(clamp(slope * 1.8, 0.0, 1.0), 2.0) * 0.8;
      return over(o, vec4f(c, ink));
    }`;
  // two of them: a new line is brushed over the one before it
  const [under, swash] = [0, 1].map(() => kit.shade(front, STROKE, { h: 190, y: wordsY - 30, uniforms: { ...pigments, up: wordsY - 30, ends: [34, 734], drawn: 1, gone: 0, seed: 0 }, textures: { bands: kit.bands } }));

  const LEAD = 0.45, HOLD = 1.6, MAX = 750;
  let now = { l: null, drawn: 0, gone: 0 }, ends = [34, 734];
  /** as wide as its words, and more: the brush lands before them and runs dry after them */
  const EM = 44 * 1.04, reach = (l) => { const w = Math.max(640, Math.min(MAX, [...l.text].reduce((a, c) => a + (c.charCodeAt(0) < 256 ? 0.52 : 1) * EM, 0)) / S + 250); return [CX - w / 2 + 24, CX + w / 2 + 44]; };
  /** which line has the stroke, how far the brush has come, and how much of it is gone again: all from the song's time */
  const stroke = (t) => {
    let l = null;
    for (const x of lines) { if (x.start - LEAD > t) break; l = x; }
    if (!l) return { l, drawn: 0, gone: 0 };
    const next = lines[l.i + 1], leaves = !next || next.start - l.end > HOLD + 0.8;
    return { l, drawn: 1 - (1 - kit.clamp((t - l.start + LEAD) * 2.6)) ** 2, gone: leaves ? kit.ease.in((t - l.end - HOLD) * 1.4) : 0, before: lines[l.i - 1] && l.start - lines[l.i - 1].end <= HOLD + 0.8 ? lines[l.i - 1] : null };
  };
  kit.lyrics(front, {
    font: "hand", weight: 600, size: 44, spacing: 0.04, color: THIN, sungColor: "#fdfdff", rough: 0.9, relief: 0.8, lead: LEAD, hold: HOLD, tail: 0.7,
    place(text) { if (text.w > MAX) text.scale.setScalar(MAX / text.w); text.position.set(0, wordsY, 0); },
  }, (c, s) => {
    // a letter is there when the brush has passed, until the next stroke covers it
    const x = CX + (c.home.x * s.text.scale.x) / S, passed = kit.clamp((now.drawn * 1.25 - (x - ends[0]) / (ends[1] - ends[0]) - 0.1) * 9);
    c.alpha = s.line === now.l ? passed * kit.clamp(1 - (now.gone * 1.3 - (x - ends[0]) / 700) * 9) : now.l && s.line.i < now.l.i ? 1 - passed : 0;
    c.x = c.y = 0; c.rot = (s.seed - 0.5) * 0.05; c.scale = 1 + 0.05 * Math.sin(Math.PI * s.sung);
  });

  kit.controls({ play: { x: X(TUBE.x), y: Y(LEDGE.y - 42), r: 34 }, seek: { from: [X(LEDGE.x0 + 14), Y(460)], to: [X(LEDGE.end), Y(460)], reach: 14 } });
  kit.post({ shadow: 0.45 });

  const look = [0, 0];
  let hover = 0, wideOf = -1;
  return {
    frame(m) {
      // the last stroke falls a little before the last note; the first ones are there from the start
      paint.show(paint.n * kit.clamp(0.012 + 1.03 * m.p ** 0.82));
      const c = choruses.find((x) => m.t >= x.start && m.t < x.end + 1.6);
      beyond.visible = !!c;
      if (c) {
        over.show(over.n * (c === last ? 1 : 0.62) * kit.ease.out((m.t - c.start) / Math.min(9, (c.end - c.start) * 0.7)));
        beyond.set({ gone: 1.12 * kit.clamp((m.t - c.end) / 1.6) });
      }
      look[0] = kit.follow(look[0], m.pointer.inside ? m.pointer.x / 300 : 0, 0.25, m.dt);
      look[1] = kit.follow(look[1], m.pointer.inside ? -m.pointer.y / 270 : 0, 0.25, m.dt);
      easel.set({ look });

      now = stroke(m.t);
      if (now.l && now.l.i !== wideOf) { wideOf = now.l.i; ends = reach(now.l); swash.set({ ends, seed: (wideOf * 7) % 23 }); if (now.before) under.set({ ends: reach(now.before), seed: (now.before.i * 7) % 23 }); }
      swash.set({ drawn: now.drawn, gone: now.gone });
      swash.visible = !!now.l && now.gone < 1; under.visible = !!now.before && now.drawn < 1;

      brush.position.set(X(ledgeX(m.t) + LEAN[0] * 63 + Math.sin(m.now * 3.1) * 1.2 * m.play), Y(LEDGE.y + 5 + LEAN[1] * 63 + Math.sin(m.now * 4.3) * 0.8 * m.play), 0);
      const i = m.line ? m.line.i : -1;
      if (i !== sung) { sung = i; dabs.redraw(); }

      hover = kit.follow(hover, m.hover === "play" ? 1 : 0, 0.08, m.dt);
      tubes.forEach((t, k) => { t.visible = m.playing === !!k; t.scale.setScalar(1 + hover * 0.06); t.position.y = Y(LEDGE.y - TUBE.h / 2 + 2) + hover * 2; });

      const says = m.pointer.inside ? `${kit.time(m.t)} / ${kit.time(m.duration)}` : kit.song.artist || " ";
      if (says !== note) { note = says; artist.set(says); artist.position.set(right + artist.w / 2, Y(434) - 1, 0); }
    },
  };
}
