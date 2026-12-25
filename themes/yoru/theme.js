export const about = {
  name: "City After Rain",
  note: "A slab of wet road mirrors a whole city at night and runs towards you on the beat, until the first gold of the morning lies on it from end to end.",
  palette: ["#0a2338", "#ffd89a", "#7fe6de", "#ff7a93"],
};

const WHITE = "#fff6e6", PINK = "#ff7a93";

// ---- the road's line in space, in metres: [length, turn, climb, bank], each eased into the next
const EYE = { f: 480, h: 4.2, pitch: 0.46, x: -26, y: 12 }, HALF = 4.1, THICK = 0.42, STEP = 0.05;
const LINE = { at: [0, 0, 3.35], yaw: 0.035, soft: 2.5, parts: [[6, 0.0735, 0, 0], [21, -0.105, 0.0022, 0.12], [24, 0.105, 0.0030, -0.12], [55, 0, 0.0012, -0.1]] };
const cp = Math.cos(EYE.pitch), sp = Math.sin(EYE.pitch);
/** Where a point in space is seen on the stage, and how far away it is. */
const seen = (p) => { const y = p[1] - EYE.h, d = p[2] * cp - y * sp; return [EYE.f * p[0] / d + EYE.x, EYE.f * (y * cp + p[2] * sp) / d + EYE.y, d]; };
/** All upright lines run together at the point under the eye; so do the reflections of lights in wet ground. */
const NADIR = [EYE.x, EYE.y - EYE.f * cp / sp];
const rows = (() => {
  const out = [], parts = LINE.parts, total = parts.reduce((a, x) => a + x[0], 0);
  let p = LINE.at, yaw = LINE.yaw, pit = 0, turn = 0, climb = 0, bank = 0, i = 0, end = parts[0][0];
  for (let s = 0; s < total; s += STEP) {
    while (s > end && i < parts.length - 1) end += parts[++i][0];
    const e = 1 - Math.exp(-STEP / LINE.soft);
    turn += (parts[i][1] - turn) * e; climb += (parts[i][2] - climb) * e; bank += (parts[i][3] - bank) * e;
    yaw += turn * STEP; pit += climb * STEP;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cq = Math.cos(pit), sq = Math.sin(pit), cb = Math.cos(bank), sb = Math.sin(bank);
    const r0 = [cy, 0, -sy], n0 = [-sy * sq, cq, -cy * sq], go = [sy * cq, sq, cy * cq];
    out.push({ s, p, go, r: r0.map((v, k) => v * cb + n0[k] * sb), n: n0.map((v, k) => v * cb - r0[k] * sb) });
    p = p.map((v, k) => v + go[k] * STEP);
  }
  return out;
})();
const rowAt = (s) => rows[Math.max(0, Math.min(rows.length - 1, Math.round(s / STEP)))];
/** A point of the road (s metres along, x -1…1 across, h metres above it), and `on` metres straight on from there. */
const point = (s, x, h = 0, on = 0) => { const r = rowAt(s), l = on + Math.min(0, s); return r.p.map((v, k) => v + r.r[k] * x * HALF + r.n[k] * h + r.go[k] * l); };
const spot = (s, x, h = 0) => seen(point(s, x, h));

export default function ({ THREE, kit }) {
  const song = kit.song, lines = song.lines, end = Math.max(1, song.duration), bpm = song.bpm > 50 ? song.bpm : 120, hash = kit.hash, clamp = kit.clamp, smooth = kit.ease.smooth;

  // ---- where the song opens up: its own choruses; without them, the passages whose lines come again later in other words
  const CHORUS = (() => {
    const own = song.sections.filter((x) => x.kind === "chorus").map((x) => [x.start, x.end]);
    if (own.length) return own;
    const pairs = lines.map((l) => { const c = [...l.text.replace(/\s/g, "")]; return new Set(c.slice(1).map((x, i) => c[i] + x)); });
    const like = (a, b) => { let n = 0; for (const x of a) if (b.has(x)) n++; return a.size > 2 && b.size > 2 ? 2 * n / (a.size + b.size) : 0; };
    const again = lines.map((l, i) => lines.some((o, j) => Math.abs(o.start - l.start) > 25 && like(pairs[i], pairs[j]) > 0.42)), out = [];
    for (let i = 0; i < lines.length; i++) {
      if (!again[i]) continue;
      let last = i;
      for (let j = i + 1; j < lines.length && j - last < 3 && lines[j].start - lines[j - 1].end < 4; j++) if (again[j]) last = j;
      if (last === i || lines[last].end - lines[i].start < 7) { i = last; continue; }
      let stop = last;
      while (stop + 1 < lines.length && lines[stop + 1].start - lines[stop].end < 3 && lines[stop + 1].end - lines[last].end < 18) stop++;
      const p = out[out.length - 1], span = [lines[i].start - 0.2, lines[stop].end + 0.6];
      if (p && span[0] - p[1] < 4) p[1] = Math.max(p[1], span[1]); else out.push(span);
      i = last;
    }
    return out.length ? out : [[0.30, 0.42], [0.70, 0.92]].map((x) => x.map((v) => v * end));
  })();
  const LAST = CHORUS[CHORUS.length - 1];
  /** 0…1: how much this is a chorus; and how near the next one is */
  const chorusAt = (t) => { let v = 0; for (const [a, b] of CHORUS) v = Math.max(v, smooth((t - a + 0.35) / 0.7) * (1 - smooth((t - b) / 1.8))); return v; };
  const tightAt = (t) => { let v = 0; for (const [a] of CHORUS) if (t < a + 0.3) v = Math.max(v, smooth((t - a + 8) / 7.5)); return v; };

  /** the wave in which the windows go on: it starts with a chorus and takes about two seconds from left to right */
  const opened = (t) => { let v = -3; for (const [a, b] of CHORUS) if (t >= a - 0.1 && t < b + 2) v = -1.1 + 2.9 * clamp((t - a) / 2.2); return v; };
  const CITY = 1.4;                                                               // how much faster than the road the houses come

  // ---- how far the road has run by now: one dash a beat, two in the chorus, at a stand with the last note
  const DASH = 6, BRAKE = Math.min(9, end * 0.16);
  const pace = (t) => (1 + chorusAt(t) + 0.3 * tightAt(t) * (1 - chorusAt(t))) * (0.2 + 0.8 * smooth(t / 1.6)) * (1 - smooth((t - end + BRAKE) / (BRAKE - 0.4)));
  const run = [0];
  for (let i = 0; i < end * 20; i++) run.push(run[i] + pace(i / 20) * DASH * bpm / 1200);
  const travel = (t) => { const k = clamp(t * 20, 0, run.length - 1.001), i = Math.floor(k); return run[i] + (run[i + 1] - run[i]) * (k - i); };

  // ---- the slab as triangles on the stage, far ones first: uv = (across, metres from the near edge)
  const shape = (() => {
    const top = rows.findIndex((r) => Math.max(spot(r.s, -1)[1], spot(r.s, 1)[1]) > 244), far = top > 0 ? top : rows.length - 1, picks = [far];
    for (let i = far, last = spot(rows[far].s, 0); i >= 0; i--) { const q = spot(rows[i].s, 0); if (i === 0 || Math.hypot(q[0] - last[0], q[1] - last[1]) > 3.2) { picks.push(i); last = q; } }
    const pos = [], uv = [], index = [];
    const quad = (...c) => { const k = pos.length / 3; for (const [q, a, b] of c) { pos.push(q[0], q[1], 0); uv.push(a, b); } index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); };
    for (let j = 0; j + 1 < picks.length; j++) {
      const a = rows[picks[j]].s, b = rows[picks[j + 1]].s, n = b < 14 ? 16 : 6;
      for (const [x, code] of [[-1, 20], [1, 30]]) quad([spot(a, x), code, a], [spot(a, x, -THICK), code + 1, a], [spot(b, x), code, b], [spot(b, x, -THICK), code + 1, b]);
      for (let i = 0; i < n; i++) { const x = -1 + 2 * i / n, y = x + 2 / n; quad([spot(a, x), x, a], [spot(a, y), y, a], [spot(b, x), x, b], [spot(b, y), y, b]); }
    }
    for (let i = 0; i < 16; i++) { const x = -1 + i / 8, y = x + 1 / 8; quad([spot(0, x), x + 10, 0], [spot(0, y), y + 10, 0], [spot(0, x, -THICK), x + 10, 1], [spot(0, y, -THICK), y + 10, 1]); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
    return g;
  })();

  // ---- the words, set in road paint: two sheets, one for the line that comes and one for the line that goes
  const SHEET = { w: 2048, h: 640, wide: 7.5, near: 0.50, span: 3.4 }, ROOM = 6.95, ONE = [1.72], TWO = [2.72, 1.22];
  const FONT = '"Hiragino Sans", "PingFang SC", "ThreeTunes Gothic", "Yu Gothic", "Noto Sans CJK JP", sans-serif';
  const X = SHEET.w / SHEET.wide, Y = SHEET.h / SHEET.span;
  /** how much longer than wide a letter must be painted here to look upright from where we stand */
  const stretch = (s) => { const a = spot(s, 0), b = spot(s + 0.1, 0), l = spot(s, -0.5), r = spot(s, 0.5); return Math.hypot(r[0] - l[0], r[1] - l[1]) / HALF / (Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1); };
  /** a long line is broken once, near its middle, where the words allow it */
  const breakAt = (c) => {
    let best = 0, cost = Infinity;
    for (let i = 2; i < c.length - 1; i++) {
      const a = c[i - 1], b = c[i];
      if (/[、。，．！？!?」』）)ー〜っゃゅょぁぃぅぇぉッャュョァィゥェォ…\s]/.test(b) || /[「『（(]/.test(a)) continue;
      const here = Math.abs(i / c.length - 0.5) * 8 + (/\s/.test(a) ? 0 : /[a-z]/i.test(a) && /[a-z]/i.test(b) ? 9 : /[ぁ-ん]/.test(a) && !/[ぁ-ん]/.test(b) ? 0.6 : 2.2);
      if (here < cost) { cost = here; best = i; }
    }
    return best;
  };
  const sheets = [0, 1].map(() => {
    const s = { line: null, rows: [] };
    s.map = kit.canvas(SHEET.w, SHEET.h, (g, w, h) => {
      g.fillStyle = "#000"; g.fillRect(0, 0, w, h);
      if (!s.line) return;
      g.font = `900 100px ${FONT}`; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.lineJoin = "round"; g.globalCompositeOperation = "lighter";
      const chars = s.line.chars, wide = chars.map((c) => g.measureText(c.c).width * 1.03 / 100), sum = (a, b) => wide.slice(a, b).reduce((p, c) => p + c, 0);
      const cut = sum(0) > ROOM / 0.635 ? breakAt(chars.map((c) => c.c)) : 0, parts = cut ? [[0, cut], [cut, chars.length]] : [[0, chars.length]];
      while (cut && parts[0][1] > 1 && /\s/.test(chars[parts[0][1] - 1].c)) parts[0][1]--;
      const size = Math.min(cut ? 0.74 : 0.86, ...parts.map(([a, b]) => ROOM / sum(a, b)));
      s.rows = parts.map(([a, b], k) => {
        const at = (cut ? TWO : ONE)[k], tall = size * stretch(at) * (cut ? 1.12 : 1.06), marks = [];
        let x = -sum(a, b) * size / 2;
        for (let i = a; i < b; i++) {
          const l = wide[i] * size;
          g.save(); g.translate(w / 2 + (x + l / 2) * X, h - (at - SHEET.near) * Y); g.scale(size * X / 100, tall * Y / 100);
          g.strokeStyle = "rgb(0,255,0)"; g.lineWidth = 17; g.strokeText(chars[i].c, 0, 37);
          g.fillStyle = "rgb(255,0,0)"; g.fillText(chars[i].c, 0, 37); g.restore();
          marks.push([x / SHEET.wide + 0.5, (x + l) / SHEET.wide + 0.5, chars[i].start, chars[i].end]);
          x += l;
        }
        return marks;
      });
    }, 1);
    return s;
  });

  // ---- the road
  const flat = kit.layer(), LIGHTS = 17, MOON = [52, 16];
  const road = kit.shade(flat, `
    const HALF = ${HALF}; const N = vec2f(${NADIR[0].toFixed(1)}, ${NADIR[1].toFixed(1)});
    const WARM = vec3f(1.0, 0.847, 0.604); const AMBER = vec3f(1.0, 0.706, 0.369); const AQUA = vec3f(0.498, 0.902, 0.871); const PINK = vec3f(1.0, 0.478, 0.576);
    fn night(sl: f32) -> vec3f {
      return mix(vec3f(0.075, 0.262, 0.345), vec3f(0.030, 0.105, 0.185), smoothstep(0.10, 1.05, sl)) + vec3f(0.10, 0.085, 0.055) * exp(-sl * 7.0);
    }
    /** how much of a pixel falls on the lit part of a row of windows */
    fn pulse(x: f32, part: f32, fp: f32) -> f32 {
      let a = clamp((part * 0.5 - abs(fract(x) - 0.5)) / max(fp, 0.02) + 0.5, 0.0, 1.0);
      return mix(a, part, smoothstep(0.55, 1.2, fp));
    }
    /** c: in windows and floors; soft: every column of windows drawn out into one line of light */
    fn windows(c: vec2f, fp: vec2f, id: f32, soft: f32, many: f32) -> vec3f {
      let k = floor(c); let h = hash22(k + vec2f(id * 17.0, id * 5.0)); let col = hash22(vec2f(k.x, id * 3.0 + 11.0));
      let blur = smoothstep(0.7, 1.5, max(fp.x, fp.y));
      let one = mix(smoothstep(many + 0.02, many - 0.02, h.x), many, blur) * pulse(c.y, 0.58, fp.y) * pulse(c.x, 0.62, fp.x);
      let line = many * (0.25 + 1.5 * col.x * col.x) * mix(exp(-pow((fract(c.x) - 0.5) * 3.4, 2.0)), 0.5, blur) * 0.75;
      let t = mix(h.y, col.y, soft);
      var tone = mix(AMBER, vec3f(1.0, 0.90, 0.72), fract(t * 5.0));
      tone = mix(tone, vec3f(0.72, 0.93, 0.92), step(0.90, t) * (1.0 - blur));
      return tone * mix(one * (0.55 + 0.55 * fract(h.y * 9.0)), line, soft);
    }
    /** The city as the water shows it: upside down, its roofs towards us. q: a point of the stage. rgb and how much of the sky it hides */
    fn city(q: vec2f, soft: f32) -> vec4f {
      let az = (q.x + 20.0) / (430.0 * (1.0 + q.y / 1250.0)); let sl = (300.0 - q.y) / 430.0;
      let hand = select(-1.0, 1.0, az > 0.0); let aa = max(abs(az), 0.0004);
      // in a chorus the windows go on in a wave from left to right
      let front = u.wave - az * 1.1; let many = mix(0.40, 0.84, smoothstep(0.0, 0.22, front) * u.awake); let surge = exp(-pow((front - 0.10) / 0.13, 2.0)) * u.awake;
      let there = 1.0 - smoothstep(-95.0, -150.0, q.x) * smoothstep(75.0, 105.0, q.y);      // the far bends see the far towers only
      let gain = 1.0 + 0.30 * u.awake + 0.9 * surge;
      var c = vec3f(0.0); var a = 0.0;
      let at = u.city / 30.0; let first = floor(at); let part = at - first;
      let zb = 900.0 * (1.0 - fract(u.city / 900.0 + 0.62)) + 24.0; var bridge = 1.0;
      for (var i = 0; i < 12; i++) {
        let near = i < 10;
        let zk = select(340.0 + 230.0 * f32(i - 10), (f32(i) + 1.0 - part) * 30.0, near);
        // the railway bridge over the street, when it is nearer than the next house
        if (bridge > 0.5 && zb < zk) {
          bridge = 0.0; let fp = zb / 430.0; let y = sl * zb - 3.0; let x = az * zb;
          let away = smoothstep(330.0, 290.0, zb);
          let deck = clamp((y - 39.0) / fp + 0.5, 0.0, 1.0) * clamp((42.0 - y) / fp + 0.5, 0.0, 1.0);
          let pier = clamp((1.2 - abs(abs(x) - 27.0)) / fp + 0.5, 0.0, 1.0) * clamp((40.0 - y) / fp + 0.5, 0.0, 1.0);
          let tx = x + 190.0 - 300.0 * (330.0 - zb) / 300.0;
          let train = clamp((84.0 - abs(tx)) / fp + 0.5, 0.0, 1.0) * clamp((y - 42.0) / fp + 0.5, 0.0, 1.0) * clamp((48.6 - y) / mix(fp, 5.0, soft) + 0.5, 0.0, 1.0);
          let pane = pulse(tx / 3.4, 0.76, fp / 3.4) * clamp((1.45 - abs(y - 45.8)) / mix(fp, 2.5, soft) + 0.5, 0.0, 1.0) * mix(1.0, step(0.07, fract(tx / 24.0)), 1.0 - soft);
          let cov = max(max(deck, pier), train) * away;
          let body = mix(vec3f(0.020, 0.070, 0.115), vec3f(0.16, 0.30, 0.35), train * 0.8) * (1.0 - 0.6 * soft) + vec3f(1.0, 0.89, 0.66) * pane * train * 0.92 + AQUA * 0.55 * clamp((0.22 - abs(y - 41.7)) / fp + 0.5, 0.0, 1.0) * (1.0 - soft);
          c += (1.0 - a) * cov * body; a += (1.0 - a) * cov;
        }
        let fp = zk / 430.0; let y = sl * zk - 3.0; let x = select(az * zk + 700.0 + 60.0 * f32(i) + u.turn * 40.0, aa * zk, near);
        let id = select(floor(x / 25.0) + 300.0 * f32(i), first + f32(i), near);
        let h = hash22(vec2f(id, hand * 3.0 * select(0.0, 1.0, near) + 5.0)); let g = hash22(vec2f(id + 70.0, hand * select(0.0, 1.0, near) + 2.0));
        let x0 = select(25.0 * floor(x / 25.0) + 4.0 * h.x, 18.0 + 20.0 * h.x * h.x, near);
        let wd = select(23.0 - 8.0 * g.y, 12.0 + 15.0 * h.y, near); let ht = select(58.0 + 125.0 * g.x * g.x + 62.0 * f32(i - 10), 32.0 + 62.0 * g.x, near);
        let fx = x - x0; let roof = mix(fp, 26.0, soft);
        // towers step back once under the roof; some carry a mast
        let tier = ht * (0.74 + 0.16 * h.x); let step1 = wd * 0.17 * step(0.35, h.y) * step(tier, y);
        var cov = clamp((fx - step1) / fp + 0.5, 0.0, 1.0) * clamp((wd - step1 - fx) / fp + 0.5, 0.0, 1.0) * clamp((ht - y) / roof + 0.5, 0.0, 1.0);
        let mast = ht * (0.10 + 0.12 * h.x) * select(1.0, 0.45, near) * step(0.42, g.y); let top = ht + mast;
        cov = max(cov, clamp((0.30 - abs(fx - wd * 0.42)) / fp + 0.5, 0.0, 1.0) * step(ht, y) * clamp((top - y) / fp + 0.5, 0.0, 1.0) * (1.0 - soft));
        let wall = mix(vec3f(0.020, 0.072, 0.122), vec3f(0.040, 0.150, 0.210), smoothstep(40.0, 420.0, zk)) * (1.0 - 0.60 * soft);
        let many2 = many * (0.60 + 0.75 * h.y); let close = smoothstep(10.0, 30.0, zk);
        let pitch = select(vec2f(2.7, 3.5), vec2f(1.9, 2.5), near);
        var body = wall + windows(vec2f(fx, y) / pitch, vec2f(fp) / pitch, id + hand * 40.0, soft, many2) * gain * close * step(y, ht - 0.8);
        // a sign near the roof: a disc or an upright bar, without a word on it
        let sx = fx - wd * 0.5; let sy = mix(y - ht + 9.0, 0.0, soft);
        let bar = max(abs(sx) - 2.0 + 0.9 * soft, abs(sy) - 6.0); let disc = length(vec2f(sx, sy)) - 4.4 + 2.8 * soft;
        let shape = mix(clamp(0.5 - select(bar, disc, g.y > 0.86) / fp, 0.0, 1.0), exp(-sx * sx * 0.9), soft) * step(0.72, g.y) * close;
        body = mix(body, select(AQUA, mix(PINK, vec3f(0.80, 0.52, 0.47), soft), fract(g.y * 31.0) > 0.62) * (1.0 - 0.40 * soft) * (0.62 + 0.38 * smoothstep(0.3, 0.9, -select(bar, disc, g.y > 0.86))), shape);
        // the wall along the street
        let zs = x0 / aa;
        if (near && zs > zk && zs < zk + 13.0 + 9.0 * h.y) {
          let ys = sl * zs - 3.0; let fs = zs / 430.0; let fz = min(zs * zs / (x0 * 430.0), 30.0);
          cov = clamp((zk + 13.0 + 9.0 * h.y - zs) / fz + 0.5, 0.0, 1.0) * clamp((select(ht, tier, h.y > 0.35) - ys) / mix(fs, 26.0, soft) + 0.5, 0.0, 1.0);
          body = wall * 0.72 + windows(vec2f((zs - zk) / 2.6, ys / 2.5), vec2f(fz / 2.6, fs / 2.5), id + hand * 90.0, soft, many2) * gain * 0.85 * close;
        }
        let come = select(1.0, there * smoothstep(300.0, 262.0, zk) * smoothstep(0.0, 12.0, zk), near);   // houses come and go without a jump
        cov = cov * come;
        // a lamp on the roof
        let lp = length(vec2f(fx - wd * 0.42, y - top - 0.5)) / max(0.9, fp * 1.6);
        c += (1.0 - a) * select(WARM, vec3f(1.0, 0.42, 0.40), h.x > 0.45) * (1.0 - smoothstep(0.55, 1.15, lp)) * (0.62 + 0.6 * u.beat) * step(0.42, g.y) * (1.0 - soft) * come;
        c += (1.0 - a) * cov * body; a += (1.0 - a) * cov;
        if (a > 0.985) { break; }
      }
      return vec4f(c, a);
    }
    fn gravel(q: vec2f, cell: f32, many: f32) -> vec2f {   // crushed stone: how bright, and where there is one
      let v = voronoi(q * cell + 0.35 * noise(q * cell * 2.3));
      return vec2f(fract(v.z * 7.3), smoothstep(0.03, 0.17, v.y - v.x) * step(v.z, many));
    }
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let mpp = max(fwidth(uv.x) * HALF, 0.0005); let along = max(fwidth(uv.y), 0.0005);
      let code = floor(uv.x / 10.0 + 0.25);
      if (code > 0.5) {
        // the saw cut: a wet skin, dense black asphalt, crushed grey stone
        let front = code < 1.5;
        let d = select(fract(uv.x / 10.0) * 10.0, uv.y, front) * ${THICK};
        let l = select(uv.y + u.grit, (uv.x - 10.0) * HALF, front);
        let rush = select(u.fast, 0.0, front); let fine = select(clamp(1.3 - along * 9.0, 0.0, 1.0), 1.0, front);
        let q = vec2f(l * mix(1.0, 0.10, rush), d);
        let bed = 0.128 + 0.014 * (noise(vec2f(l * 5.0, 3.0)) - 0.5) + 0.012 * (noise(vec2f(l * 23.0, 8.0)) - 0.5);
        let a = gravel(q, 52.0, 0.55); let b = gravel(q + 3.0, 25.0, 0.62); let c1 = gravel(q + 9.0, 58.0, 0.85);
        let dust = noise(q * 130.0);
        var tar = vec3f(0.046, 0.049, 0.056) + vec3f(0.030) * dust;
        tar = mix(tar, vec3f(0.19, 0.196, 0.206) * (0.45 + 0.9 * a.x), a.y * 0.60 * fine);
        var rock = vec3f(0.36, 0.365, 0.372) * (0.80 + 0.36 * dust);
        rock = mix(rock, vec3f(0.52, 0.525, 0.53) * (0.70 + 0.60 * c1.x), c1.y * 0.80 * fine);
        rock = mix(rock, vec3f(0.66, 0.667, 0.672) * (0.62 + 0.58 * b.x) * (0.92 + 0.16 * dust), b.y * fine);
        var c = mix(tar, rock, smoothstep(bed - 0.006, bed + 0.006, d));
        c = c * (0.93 + 0.14 * noise(vec2f(l * 0.8 + d * 5.0, d * 150.0)));                       // the marks of the blade
        c = c * (1.10 - 0.85 * d) * select(0.46, 1.0, front);
        c = mix(c, select(vec3f(0.42, 0.44, 0.46), vec3f(0.84, 0.87, 0.89), front), smoothstep(0.022, 0.012, d) * (0.7 + 0.3 * dust));
        c = mix(c, c * vec3f(1.20, 1.04, 0.84), smoothstep(u.day, u.day + 9.0, select(uv.y, 0.0, front)) * u.dawn * 0.8);
        return vec4f(c, 1.0);
      }
      let x = uv.x; let s = uv.y; let r = s + u.run; let m = vec2f(x * HALF, r); let z = s + u.grit; let n = vec2f(m.x, z);

      // the stone: grains at rest, streaks at speed, longer ones at double speed
      let lod = clamp(1.45 - mpp * 24.0, 0.0, 1.0);
      let stones = noise(n * 36.0) * 0.55 + noise(n * 78.0) * 0.45;
      let hurry = mix(noise(vec2f(m.x * 40.0, z * 2.8)), noise(vec2f(m.x * 43.0, z * 0.8 + 5.0)), u.power) * 0.6 + noise(vec2f(m.x * 88.0, z * 3.6 + 9.0)) * 0.4;
      let g = mix(stones, hurry, u.fast * 0.86);
      let bite = mix(0.5, g, lod);
      let near = u.band * smoothstep(4.4, 3.2, s) * smoothstep(0.25, 0.55, s);

      // ---- the water: smooth, a little uneasy; rings where the beat hits
      var ring = 0.0;
      for (var i = 0; i < 3; i++) {
        let hh = hash22(vec2f(u.count, f32(i) * 9.0 + 2.0)); let far1 = hash21(vec2f(u.count, f32(i) + 77.0));
        let d = length(vec2f(m.x - (hh.x - 0.5) * 6.6, (s - 1.0 - 9.0 * hh.y) * 0.9)); let big = u.ring * (1.3 + 1.6 * far1);
        ring += (exp(-pow((d - big) / (0.045 + mpp), 2.0)) - 0.7 * exp(-pow((d - big + 0.15) / (0.06 + mpp), 2.0)) + 0.30 * exp(-pow((d - big + 0.30) / (0.05 + mpp), 2.0))) * (1.0 - u.ring) * smoothstep(0.0, 0.12, u.ring);
      }
      let swim = vec2f(noise(vec2f(m.x * 1.5, r * mix(0.70, 0.36, u.power))) - 0.5, noise(vec2f(m.x * 0.8 + 9.0, r * 0.5)) - 0.5) * (1.0 + 4.0 * u.bass) * (0.45 + 0.022 / mpp) * u.stir;
      let q = p + swim + vec2f(0.35, 1.0) * ring * (1.0 + 0.040 / mpp);

      // ---- the city in it: sharp where the water is far enough away, drawn out into long lines of light in front of us
      let sl = (300.0 - q.y) / 430.0; let sky = night(sl);
      let pull = 1.0 - smoothstep(-115.0, 30.0, p.y);
      let town = city(q, 0.0);
      var c = sky * (1.0 - town.a) + town.rgb;
      // the moon, over the open end of the street
      let mo = q - vec2f(${MOON}); let disc = length(mo) - 12.5;
      let seas = 1.0 - 0.14 * smoothstep(0.45, 0.70, noise(mo * 0.17 + 5.0));
      c = mix(c, vec3f(1.0, 0.955, 0.84) * seas, smoothstep(0.9, -0.6, disc) * (1.0 - town.a));
      if (p.y < 130.0) {
        let soon = smoothstep(130.0, 60.0, p.y); let one = city(q + vec2f(0.0, 34.0), 1.0); let two = city(q + vec2f(0.0, 104.0), 1.0);
        let long1 = one.rgb * 0.62 + two.rgb * 0.50;
        c = mix(c, sky * (1.0 - 0.40 * one.a) + town.rgb * 0.22 * smoothstep(-215.0, -90.0, p.y), smoothstep(0.0, 0.9, pull));
        let run1 = long1 * (0.16 * soon + 0.84 * pull);
        c = c * (1.0 - clamp(max(run1.r, max(run1.g, run1.b)) * 1.2, 0.0, 0.92)) + run1;
        let mm = p.x - ${MOON[0]}.0 - (p.y - ${MOON[1]}.0) * 0.08 + swim.x * 1.4; let mw = 7.5 + 0.045 * max(${MOON[1]}.0 - p.y, 0.0);
        let md = max(${MOON[1]}.0 - 9.0 - p.y, 0.0);
        c = c + vec3f(1.0, 0.94, 0.80) * exp(-mm * mm / (mw * mw)) * exp(-md / 105.0) * smoothstep(0.0, 9.0, md) * 0.50 * smoothstep(10.0, 14.0, length(p - vec2f(${MOON})) );
      }

      // ---- lamps and cars: long smooth columns that run down towards us
      var L = array<vec4f, ${LIGHTS}>(${Array.from({ length: LIGHTS }, (_, i) => "u.l" + i).join(", ")});
      var tones = array<vec3f, 5>(vec3f(1.0, 0.97, 0.91), WARM, AMBER, AQUA, vec3f(1.0, 0.44, 0.45));
      var shine = vec3f(0.0);
      for (var i = 0; i < ${LIGHTS}; i++) {
        let a = L[i]; let kind = floor(a.w / 10.0); let gain = a.w - kind * 10.0; let t = p.y - a.y;
        let mid = a.x + (a.x - N.x) / (a.y - N.y) * t;
        let w = (a.z * (0.75 + 0.0035 * max(-t, 0.0)) + 0.5) * select(1.0, 0.72, kind > 3.5);
        let dx = (p.x - mid + swim.x * 1.3) / w;
        let len = 60.0 + 0.55 * max(a.y + 230.0, 0.0);
        let fall = select(exp(-t * t / (26.0 + a.z * a.z)), exp(-pow(max(-t, 0.0) / len, 1.35)), t < 0.0);
        let tone = tones[i32(kind)];
        shine += (tone * exp(-dx * dx * 0.55) * 0.80 + (vec3f(1.0, 0.98, 0.94) - tone * 0.35) * exp(-dx * dx * 4.5) * fall) * fall * gain;
      }
      let lit = u.lights * (1.0 - 0.55 * near);
      let cover = clamp(max(shine.r, max(shine.g, shine.b)) * lit * 1.15, 0.0, 0.94);
      c = c * (1.0 - 0.26 * near) * (1.0 - cover) + shine * lit;

      // the stone under the water: just enough of it to be a road
      let grit = bite - 0.5;
      c = c * (1.0 + 0.20 * grit) + vec3f(0.030, 0.050, 0.062) * grit * 1.6;
      c = c * (1.0 - 0.38 * smoothstep(0.86, 1.0, abs(x)));
      c = c + vec3f(0.55, 0.72, 0.76) * max(ring, 0.0) * 0.26;

      // a street lamp goes over us once a bar: every wet grain answers once
      let wave = exp(-pow((s - u.lamp) / (1.1 + 0.10 * u.lamp), 2.0)) * (1.0 - u.dawn);
      let cell = n * vec2f(9.0, mix(9.0, 3.2, u.fast)); let seed = hash22(floor(cell)); let star = step(0.90, seed.x) * (0.4 + 0.6 * seed.y) * smoothstep(1.0, 0.25, length((fract(cell) - 0.5) / vec2f(0.11 + mpp * 7.0, 0.13)));
      c = c + vec3f(1.0, 0.93, 0.80) * wave * (0.050 + 0.75 * star * lod) * (1.0 - 0.6 * near);
      c = c + mix(WARM, AQUA, step(0.7, seed.y)) * star * lod * (0.05 + 0.45 * u.high) * (1.0 - near) * (1.0 - u.dawn);

      // ---- first light: it lies on the water from the far end on, and comes nearer
      let dawn = smoothstep(u.day, u.day + 7.0 + 0.2 * max(u.day, 0.0), s + 1.6 * (noise(m * vec2f(0.5, 0.2)) - 0.5)) * u.dawn;
      let high = smoothstep(-225.0, 215.0, p.y); let drift = p.y + swim.y * 1.5;
      var morning = mix(vec3f(0.98, 0.785, 0.565), vec3f(0.985, 0.80, 0.545), smoothstep(0.0, 0.40, high));
      morning = mix(morning, vec3f(0.99, 0.815, 0.55), smoothstep(0.24, 0.70, high)); morning = mix(morning, vec3f(1.0, 0.93, 0.77), smoothstep(0.70, 1.0, high));
      // long thin clouds, lit from below
      let warp = vec2f(p.x * 0.0036 + 0.9 * noise(vec2f(p.x * 0.007, drift * 0.03)), drift * 0.062 + 0.5 * noise(vec2f(p.x * 0.011 + 9.0, drift * 0.02)));
      let cloud = 0.54 * noise(warp) + 0.29 * noise(warp * vec2f(2.7, 2.2) + 7.0) + 0.17 * noise(warp * vec2f(7.0, 4.6) + 3.0);
      let below = 0.54 * noise(warp - vec2f(0.0, 0.17)) + 0.29 * noise((warp - vec2f(0.0, 0.17)) * vec2f(2.7, 2.2) + 7.0) + 0.17 * noise(warp * vec2f(7.0, 4.6) + 3.0);
      morning = morning * (1.0 - vec3f(0.13, 0.17, 0.19) * smoothstep(0.44, 0.62, cloud)) + vec3f(0.34, 0.22, 0.10) * smoothstep(0.02, 0.14, cloud - below) * smoothstep(0.40, 0.52, cloud) * smoothstep(0.0, 0.45, high);
      // the same city, now only its outline
      morning = mix(morning, vec3f(0.235, 0.370, 0.440) * (0.82 + 0.40 * high), town.a * mix(0.34, 0.72, smoothstep(-190.0, 40.0, p.y))) + vec3f(0.32, 0.20, 0.07) * smoothstep(0.35, 0.9, luma(town.rgb));
      // the sun has just come up: its path on the water, broken into flat bits
      let path = abs(p.x - 40.0 - (p.y - 70.0) * 0.075); let wide = 5.0 + 0.125 * max(170.0 - p.y, 0.0);
      let flat1 = noise(vec2f(p.x * 0.045, drift * 0.52)) * 0.6 + noise(vec2f(p.x * 0.11 + 5.0, drift * 1.1)) * 0.4;
      let spark = smoothstep(0.0, 0.10, flat1 - 0.14 - 0.62 * path / wide * smoothstep(190.0, 60.0, p.y)) * smoothstep(wide * 1.3, wide * 0.7, path) * (0.65 + 0.35 * smoothstep(-225.0, 0.0, p.y));
      morning = morning * (1.0 - 0.035 * smoothstep(0.50, 0.72, bite) * lod);
      morning = mix(morning, vec3f(1.0, 0.95, 0.78), spark);
      c = mix(c, morning, dawn * (0.96 - 0.50 * near));

      // ---- paint on the stone: edge lines, one dash a beat
      let aa = mpp / HALF; let flash = clamp(wave * 1.2 + 0.25 * u.power, 0.0, 1.0);
      let chip = smoothstep(0.24, 0.40, bite + 0.25 * noise(m * vec2f(6.0, 1.5)));
      let edge = 1.0 - smoothstep(0.017, 0.017 + aa * 1.4, abs(abs(x) - 0.935));
      let f = fract(r / ${DASH}.0); let blur = 0.010 + 0.022 * u.fast + 0.03 * u.power;
      let dash = (1.0 - smoothstep(0.019, 0.019 + aa * 1.4, abs(x))) * smoothstep(0.0, blur, f) * (1.0 - smoothstep(0.46, 0.46 + blur, f)) * (1.0 - u.band * smoothstep(4.6, 3.9, s));
      c = mix(c, mix(vec3f(0.60, 0.68, 0.73), u.white, max(0.25 + 0.75 * flash, dawn)) * (0.90 + 0.12 * bite), edge * mix(chip, 1.0, 0.35 + 0.4 * u.fast));
      c = mix(c, u.white * (0.86 + 0.14 * bite), dash * mix(chip, 1.0, 0.6));

      // ---- the words: thick paint with glass beads in it; worn while it waits, blazing when it is sung
      for (var k = 0; k < 2; k++) {
        let w = select(u.lineB, u.lineA, k == 0);   // how far off, sung to in the far row, in the near row, there
        let t = vec2f(x * HALF / ${SHEET.wide} + 0.5, (s - ${SHEET.near} - w.x) / ${SHEET.span});
        let on = step(0.0, t.x) * step(t.x, 1.0) * step(0.0, t.y) * step(t.y, 1.0) * w.w;
        let a = select(tex.wordsB(t).rg, tex.wordsA(t).rg, k == 0) * on;
        let e = t + vec2f(-0.0011, 0.0075);
        let b = select(tex.wordsB(e).r, tex.wordsA(e).r, k == 0) * on;
        let sung = select(w.z, w.y, t.y > 0.44);
        let lit2 = 1.0 - smoothstep(sung - 0.005, sung + 0.005, t.x);
        // what is sung shines in the water in front of it: one thin amber edge, softly gone
        var under = 0.0;
        for (var j = 1; j < 9; j++) { let v = t + vec2f(0.0, f32(j) * 0.0042); under += select(tex.wordsB(v).r, tex.wordsA(v).r, k == 0) * (0.34 - f32(j) * 0.036); }
        c = mix(c, vec3f(0.018, 0.070, 0.118), a.g * 0.86);
        c = c + vec3f(1.0, 0.64, 0.34) * min(under, 1.0) * on * lit2 * (1.0 - a.r) * 0.95;
        let wear = smoothstep(0.13, 0.26, stones * 0.75 + 0.35 * noise(vec2f(x * 17.0, s * 5.0)));
        let bead = hash21(floor(vec2f(x * HALF, s) * vec2f(62.0, 46.0))); let twinkle = smoothstep(0.80, 1.0, fract(bead * 9.0 + u.now * (0.3 + bead)));
        let dull = vec3f(0.520, 0.625, 0.700) * (0.90 + 0.20 * stones) + 0.06 * flash;
        let blaze = u.white * (0.955 + 0.045 * stones) + vec3f(0.3) * step(0.72, bead) * twinkle;
        let ink = smoothstep(0.40, 0.60, a.r);
        var paintC = mix(dull, blaze, lit2) + vec3f(0.14) * clamp(a.r - b, 0.0, 1.0);
        paintC = paintC * (1.0 - 0.32 * clamp(1.0 - a.r, 0.0, 1.0));
        c = mix(c, paintC, ink * mix(wear, 1.0, lit2 * 0.94));
      }

      // ---- the line across the near edge: how much of the song has been driven, and a cat's eye where we are
      let bar = vec2f(x * HALF, s - 0.33); let to = mix(-0.80, 0.80, u.progress) * HALF;
      let ld = abs(bar.y) - 0.055 + 0.005 * (noise(vec2f(bar.x * 14.0, 2.0)) - 0.5);
      let on = smoothstep(along, -along * 0.3, ld) * step(abs(x), 0.80);
      let past = step(bar.x, to);
      let coat = mix(vec3f(0.36, 0.45, 0.52) * (0.88 + 0.24 * stones), mix(AMBER, vec3f(0.92, 0.45, 0.19), dawn) * (0.95 + 0.08 * stones), past) + vec3f(0.16) * smoothstep(0.02, 0.05, bar.y);
      c = mix(c, coat, on * mix(smoothstep(0.20, 0.32, stones), 1.0, 0.4 + 0.6 * past));
      let k = bar - vec2f(to, 0.0); let box = sdBox(k, vec2f(0.165, 0.115), 0.04);
      c = mix(c, vec3f(0.02), smoothstep(0.05, 0.0, sdBox(k + vec2f(-0.02, 0.05), vec2f(0.165, 0.115), 0.04)) * 0.7);
      c = mix(c, mix(vec3f(0.30, 0.31, 0.32), vec3f(0.82, 0.84, 0.85), smoothstep(-0.05, 0.10, k.y)), smoothstep(mpp, 0.0, box));
      let lens = sdBox(vec2f(abs(k.x) - 0.075, k.y + 0.012), vec2f(0.052, 0.050), 0.02);
      let ray = 0.72 + 0.28 * u.eye;
      c = mix(c, mix(AMBER, vec3f(1.0, 0.97, 0.90), smoothstep(-0.012, -0.040, lens) * ray), smoothstep(mpp, 0.0, lens));
      return vec4f(clamp(c, vec3f(0.0), vec3f(1.0)), 1.0);
    }`, {
    geometry: shape, textures: { wordsA: sheets[0].map, wordsB: sheets[1].map },
    uniforms: { white: WHITE, run: 0, grit: 0, fast: 1, power: 0, stir: 1, lights: 1, lamp: 0, turn: 0, city: 0, wave: -3, awake: 0, count: 0, ring: 1, band: 0, dawn: 0, day: 60, eye: 0, lineA: [0, 0, 0, 0], lineB: [0, 0, 0, 0], ...Object.fromEntries(Array.from({ length: LIGHTS }, (_, i) => ["l" + i, [0, 0, 1, 0]])) },
  });

  // ---- light that does not take the bend: long exposures of everything that passes, in the chorus
  const fan = (() => {
    const pos = [], uv = [], index = [];
    const trail = (x, h, a, b, out, wide, away, id) => {
      const way = b > a ? 1 : -1, pts = [];
      for (let s = a; way > 0 ? s < b : s > b; s += 0.4 * way) pts.push(seen(point(s, x, h)));
      for (let l = 0; l <= out; l += 0.4) pts.push(seen(point(b, x, h, way * l)));
      const base = pos.length / 3, n = pts.length, code = id * 4 + (away ? 2000 : 0);
      pts.forEach((q, i) => {
        const u = pts[Math.max(0, i - 1)], v = pts[Math.min(n - 1, i + 1)], l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1, w = Math.max(0.90, wide * EYE.f / Math.max(2, q[2]));
        const nx = -(v[1] - u[1]) / l * w, ny = (v[0] - u[0]) / l * w;
        pos.push(q[0] + nx, q[1] + ny, 0, q[0] - nx, q[1] - ny, 0); uv.push(code + 1, i / (n - 1), code - 1, i / (n - 1));
        if (i) index.push(base + i * 2 - 2, base + i * 2 - 1, base + i * 2, base + i * 2, base + i * 2 - 1, base + i * 2 + 1);
      });
    };
    // cars in pairs of lamps, each pair at its own height, and a few high ones: lorries, buses
    for (let i = 0; i < 54; i++) {
      const h = (k) => hash(i * 3.7 + k), up = i % 6 === 0 ? 1.0 + 0.6 * h(1) : 0.2 + 0.7 * h(1) ** 1.6, lane = 0.16 + 0.56 * h(2), fine = i % 6 === 0 ? 0.026 + 0.014 * h(3) : 0.009 + 0.009 * h(3);
      for (const [k, side] of [-0.09, 0.09].entries()) {
        trail(lane + side, up, 38 + 5 * h(4), 21.2 - 4.4 * h(5), 14 + 6 * h(6), fine, false, i * 2 + k);
        trail(-lane - side, up, 4.8 + 5 * h(7), 32.5 - 8 * h(8), 15 + 10 * h(9), fine * 1.25, true, i * 2 + k);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
    return g;
  })();
  const trails = kit.shade(flat, `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let away = step(1000.0, uv.x); let code = uv.x - away * 2000.0; let id = floor((code + 2.0) / 4.0); let w = abs(code - id * 4.0);
      let car = floor(id / 2.0); let h = hash22(vec2f(car, away * 5.0 + 1.0)); let v = uv.y;
      // each car draws its line, the shutter stays open for two bars, then the line runs out after it
      let turn = u.beats / 8.0 + h.x; let ph = fract(turn); let lot = hash21(vec2f(floor(turn), car + 90.0 * away));
      let head = ph / 0.13; let tail = (ph - 0.72) / 0.20;
      let on = smoothstep(head, head - 0.03, v) * smoothstep(tail - 0.02, tail + 0.10, v) * step(lot, u.many);
      let bright = 0.62 + 0.38 * noise(vec2f(v * 26.0 - u.beats * 1.7, id));
      // a bouquet: warm white, amber, aqua, pink; each with a white-hot middle and a deeper edge of its own colour
      let pick = hash21(vec2f(car * 3.0 + 1.0, away * 7.0 + 2.0)) + 0.16 * away;
      var tone = vec3f(1.0, 0.90, 0.70); var deep = vec3f(0.88, 0.60, 0.26);
      if (pick > 0.30) { tone = vec3f(1.0, 0.68, 0.30); deep = vec3f(0.86, 0.40, 0.08); }
      if (pick > 0.55) { tone = vec3f(0.36, 0.90, 0.86); deep = vec3f(0.05, 0.56, 0.58); }
      if (pick > 0.84) { tone = vec3f(1.0, 0.44, 0.55); deep = vec3f(0.86, 0.17, 0.34); }
      let c = mix(mix(deep, tone, smoothstep(0.95, 0.55, w)), vec3f(1.0, 0.985, 0.95), smoothstep(0.42, 0.05, w) * smoothstep(0.70, 0.95, bright) * 0.9);
      let rim = min(452.0 - abs(p.x), 246.0 - abs(p.y));
      let a = on * smoothstep(1.0, 0.45, w) * smoothstep(0.0, 110.0, rim + 30.0 * (h.y - 0.5)) * smoothstep(0.0, 0.12, v) * (1.0 - smoothstep(0.90, 1.0, v));
      return vec4f(c, a * bright * u.show);
    }`, { geometry: fan, uniforms: { beats: 0, many: 1, show: 0 } });

  // ---- the road sign on the shoulder: play, and whose song it is
  const FOOT = spot(4.1, 0.972), DISC = { x: FOOT[0] + 5, y: 112, r: 28 }, SIGN = { w: 160, h: DISC.y - FOOT[1] + 56 }, black = "#15181b";
  const name = kit.text(flat, song.title || " ", { font: "gothic", weight: 700, size: 13.5, lineHeight: 1.16, max: 176, color: black });
  const by = kit.text(flat, song.artist || " ", { font: "gothic", weight: 600, size: 9.5, color: "#3a4046" });
  const fit = (t) => t.scale.setScalar(Math.min(1, 118 / Math.max(1, t.w)));
  fit(name); fit(by);
  const PLATE = { w: clamp(Math.max(name.w * name.scale.x, by.w * by.scale.x, 74) + 16, 80, 134), h: 21.5 + name.h * name.scale.y };
  PLATE.y = DISC.y - DISC.r - 7.5 - PLATE.h / 2;
  name.position.set(DISC.x, PLATE.y + PLATE.h / 2 - 5.4 - name.h * name.scale.y / 2, 0); by.position.set(DISC.x, PLATE.y - PLATE.h / 2 + 8.9, 0);
  name.renderOrder = by.renderOrder = 999;
  const sign = kit.shade(flat, `
    fn paint(p0: vec2f, uv: vec2f) -> vec4f {
      let p = p0 + vec2f(0.0, ${((DISC.y + FOOT[1]) / 2 + 6 - DISC.y).toFixed(2)});     // from the middle of the disc
      let foot = ${(FOOT[1] - DISC.y).toFixed(2)};
      // the post: galvanised tube, standing in a steel shoe
      let bend = p.x + 5.0 * clamp(p.y / foot, 0.0, 1.0);
      let r = clamp(bend / 2.7, -1.0, 1.0);
      let zinc = 0.86 + 0.16 * voronoi(p * vec2f(0.5, 0.22)).z;
      var steel = mix(vec3f(0.80, 0.82, 0.83), vec3f(0.27, 0.285, 0.30), smoothstep(-0.55, 1.0, r)) * zinc;
      steel += vec3f(0.22) * exp(-pow((r + 0.45) * 3.4, 2.0)) + vec3f(0.35, 0.39, 0.42) * u.flash * (0.5 - 0.5 * r);
      var o = vec4f(steel, inside(max(abs(bend) - 2.7, max(p.y - 4.0, foot - p.y))));
      let shoe = sdBox(p - vec2f(-5.0, foot + 2.5), vec2f(6.5, 3.2), 1.4);
      o = over(o, vec4f(mix(vec3f(0.30, 0.315, 0.33), vec3f(0.74, 0.76, 0.78), smoothstep(2.0, 5.5, p.y - foot)), inside(shoe)));
      // reflecting sheet: a honeycomb of beads that throws the light back where it came from
      let hex = voronoi(p * 0.42).y - voronoi(p * 0.42).x; let cell = 0.90 + 0.10 * smoothstep(0.02, 0.14, hex);
      let sweep = exp(-pow((p.x * 0.8 + p.y * 0.35 - (1.0 - u.sweep) * 90.0 + 45.0) / 13.0, 2.0)) * u.flash;
      // the plate under it
      let pl = sdBox(p - vec2f(0.0, ${(PLATE.y - DISC.y).toFixed(2)}), vec2f(${(PLATE.w / 2).toFixed(2)}, ${(PLATE.h / 2).toFixed(2)}), 3.0);
      var sheet = vec3f(0.905, 0.920, 0.930) * (0.975 + 0.05 * (cell - 0.9) * 10.0 * 0.5) * (0.95 + 0.05 * p0.y / 100.0) + 0.10 * sweep;
      sheet = mix(sheet, vec3f(0.085, 0.095, 0.105), inside(abs(pl + 3.1) - 0.55));
      o = over(o, vec4f(mix(vec3f(0.42, 0.44, 0.46), sheet, inside(pl + 0.9)), inside(pl)));
      // the disc
      let d = length(p) - ${DISC.r}.0 * u.big;
      var c = mix(vec3f(0.024, 0.085, 0.140), vec3f(0.050, 0.150, 0.215), smoothstep(-28.0, 28.0, p.y - p.x * 0.6)) * cell;
      c = mix(c, u.pink * cell * (1.0 + 0.10 * u.flash), inside(abs(d + 5.6) - 2.3));
      let bar = min(sdBox(p - vec2f(-5.9, 0.0), vec2f(3.1, 10.2), 0.8), sdBox(p - vec2f(5.9, 0.0), vec2f(3.1, 10.2), 0.8));
      let q = p - vec2f(1.8, 0.0); let tri = max(-q.x - 7.6, abs(q.y) * 0.866 + q.x * 0.5 - 6.1);
      c = mix(c, vec3f(0.97, 0.985, 0.99) * (0.96 + 0.4 * (cell - 0.9)), inside(mix(tri, bar, u.going)));
      c = c + vec3f(0.55, 0.62, 0.66) * sweep * (0.35 + 0.65 * luma(c)) + vec3f(0.05) * u.over;
      c = mix(c, mix(vec3f(0.92, 0.94, 0.95), vec3f(0.52, 0.55, 0.57), smoothstep(12.0, -20.0, p.y - p.x)), inside(abs(d + 0.8) - 0.8));
      // two bolts
      let bolt = length(vec2f(p.x, abs(p.y) - 19.0 * u.big)) - 1.3;
      c = mix(c, vec3f(0.62, 0.65, 0.67) - 0.25 * smoothstep(-1.0, 1.0, p.x - p.y + 19.0 * sign(p.y)), inside(bolt) * 0.9);
      return over(o, vec4f(c, inside(d)));
    }`, { w: SIGN.w, h: SIGN.h, x: DISC.x, y: (DISC.y + FOOT[1]) / 2 + 6, uniforms: { pink: PINK, flash: 0, sweep: 0, big: 1, going: 0, over: 0 } });

  const a0 = spot(0.33, -0.8), a1 = spot(0.33, 0.8);
  kit.controls({ play: { x: DISC.x, y: DISC.y, r: 34 }, seek: { from: [a0[0], a0[1]], to: [a1[0], a1[1]], reach: 14 } });
  kit.post({ shadow: 0.45 });

  // ---- the lights: where each one stands beside the road now, and where the water shows it
  const lamp = (s, x, h, wide, gain) => { const q = seen(point(s, x, -h)); return q[2] < 1.2 || gain === 0 ? [0, 0, 1, 0] : [q[0], q[1], Math.max(0.7, wide * EYE.f / q[2]), gain * clamp((s + 1) / 3)]; };
  const PURE = 0, GLOW = 1, HONEY = 2, SEA = 3, ROSE = 4;                        // the colours of light, as the shader counts them
  const lights = (T, power, dark, beat, flash) => {
    const out = {}, put = (i, kind, v) => { out["l" + i] = [v[0], v[1], v[2], kind * 10 + Math.min(9, v[3] * dark)]; };
    // street lamps, one a beat, left and right in turn
    for (let i = 0; i < 4; i++) { const k = Math.floor(T / 12) + i + 1; put(i, k % 3 ? GLOW : HONEY, lamp(k * 12 - T, k % 2 ? 1.08 : -1.08, 7.2, 0.15, (0.80 + 0.25 * power) * (1 + 0.35 * beat))); }
    // signals and signs
    for (let i = 0; i < 4; i++) { const k = Math.floor(T / 15.5) + i + 1, h = (n) => hash(k * 5.3 + n), hue = [SEA, HONEY, GLOW, SEA, HONEY, GLOW][Math.floor(h(5) * 6)]; put(4 + i, hue, lamp(k * 15.5 - T, (h(1) > 0.5 ? 1 : -1) * (0.62 + 0.9 * h(2)), 2.4 + 3.4 * h(3), 0.10 + 0.20 * h(4), 0.72 + 0.25 * power)); }
    // cars that come towards us, two lamps each; the second only when it is busy
    for (let i = 0; i < 2; i++) { const k = (T * 2.1 + i * 37) / 74, s = 66 * (1 - k % 1) - 1, x = 0.40 + 0.18 * hash(Math.floor(k) * 3 + i); for (const d of [0, 1]) put(8 + i * 2 + d, PURE, lamp(s, x + (d ? 0.10 : -0.10), 0.62, 0.10, 1.05 * (i ? 0.30 + 0.70 * power : 1))); }
    // the one in front of us
    { const s = 12.5 + 3.5 * Math.sin(T / 61) + 2 * Math.sin(T / 23); for (const d of [0, 1]) put(12 + d, ROSE, lamp(s, -0.44 + (d ? 0.10 : -0.10), 0.75, 0.05, 0.50 + 0.25 * beat)); }
    // far off, over the crossing
    put(14, SEA, lamp(27, -2.2 + 0.5 * Math.sin(T / 300), 9, 0.40, 0.30)); put(15, HONEY, lamp(24, 2.6 + 0.6 * Math.sin(T / 260 + 2), 10, 0.40, 0.32));
    put(16, ROSE, [FOOT[0] - 3, FOOT[1] - 24, 2.4, 0.35 + 0.5 * flash]);
    return out;
  };

  const LEAD = 0.42, HOLD = 1.4, NONE = [0, 0, 0, 0];
  const place = (sheet, l, t) => {
    const next = lines[l.i + 1], out = Math.min(l.end + HOLD, next ? next.start - LEAD * 0.75 : Infinity), a = clamp((t - l.start + LEAD) / LEAD), b = Math.max(0, t - out);
    if (t < l.start - LEAD || b > 0.5) return NONE;
    const sung = sheet.rows.map((marks) => { let to = 0; for (const [x0, x1, s0, s1] of marks) if (t >= s0) to = kit.lerp(x0, x1, clamp((t - s0) / Math.max(0.03, s1 - s0))); return to; });
    const creep = 0.10 - 0.20 * clamp((t - l.start) / Math.max(0.5, l.end - l.start));
    return [30 * (1 - a) ** 2.4 + creep * a - 34 * b * b - 3 * b, sung[0] ?? 0, sung[sung.length - 1] ?? 0, 1];
  };
  const quiet = lines.length ? lines[lines.length - 1].end + 0.8 : LAST[1];   // from here on nothing has to be read
  const rest = -(run[run.length - 1] + 12 + 2.7) / DASH;                     // the last dash comes to rest where it is seen whole
  let hover = 0, seek = 0, note = "", lock = 0, band = 0;
  return {
    frame(m) {
      const t = m.t, power = chorusAt(t), v = pace(t) * m.play, beats = m.bar * 4;
      // the dashes fall on the beat that is heard
      const want = (((beats * (power > 0.5 ? 2 : 1) - travel(t) / DASH) % 1) + 1.5) % 1 - 0.5;
      if (m.playing && t < end - BRAKE && (power === 0 || power === 1)) lock = Math.abs(want - lock) > 0.5 ? want : kit.follow(lock, want, 1.2, m.dt);
      if (t >= end - BRAKE) lock = kit.follow(lock, rest - Math.round(rest - lock), 1.2, m.dt);
      const T = travel(t) + lock * DASH + 12;

      let i = -1;
      for (const l of lines) { if (l.start - LEAD > t) break; i = l.i; }
      for (const k of [i, i - 1]) if (k >= 0 && sheets[k % 2].line !== lines[k]) { sheets[k % 2].line = lines[k]; sheets[k % 2].map.redraw(); }
      const now = sheets.map((s) => (s.line && (s.line.i === i || s.line.i === i - 1) ? place(s, s.line, t) : NONE));

      band = kit.follow(band, now.some((q) => q[3] > 0) ? 1 : 0, 0.12, m.dt);

      // night until the last chorus; then the morning comes down the road, and all of it with the last note
      const d0 = LAST[0], d1 = Math.max(d0 + 1, Math.min(quiet, end - 2)), dawn = smooth((t - d0) / 6);
      const day = t < d1 ? kit.lerp(62, 5, clamp((t - d0) / (d1 - d0)) ** 0.8) : kit.lerp(5, -14, smooth((t - d1) / Math.max(0.5, end - 0.8 - d1)));
      const dark = 1 - 0.95 * smooth((t - d1) / Math.max(0.5, (end - d1) * 0.6));

      const bar = 24, over = bar - (T % bar), sweep = clamp((9 - over) / 9), flash = Math.sin(Math.PI * sweep) * dark;
      hover = kit.follow(hover, m.hover === "play" ? 1 : 0, 0.08, m.dt); seek = kit.follow(seek, m.hover === "seek" ? 1 : 0, 0.08, m.dt);
      road.set({
        run: T % 7200, grit: T % 480, fast: clamp(v), power, stir: 0.25 + 0.75 * clamp(v), lights: (0.86 + 0.14 * tightAt(t) + 0.30 * power) * (0.35 + 0.65 * dark), lamp: over - 2, turn: T / 900, city: (T * CITY) % 45000, wave: opened(t), awake: power, count: Math.floor(t * bpm / 60 + 1e-3) % 512, ring: beats % 1,
        band, dawn, day, eye: Math.max(m.beat, seek), lineA: now[0], lineB: now[1], ...lights(T, power, dark, m.beat, flash),
      });
      const show = CHORUS.some((x) => t >= x[0] - 0.4 && t < x[1] + 1.8);
      trails.visible = show;
      if (show) trails.set({ beats: t * bpm / 60, many: t >= LAST[0] - 0.4 ? 1 : 0.72, show: power });

      sign.set({ flash, sweep, going: m.playing ? 1 : 0, over: hover, big: 1 + 0.05 * hover });
      const says = m.pointer.inside ? `${kit.time(t)} / ${kit.time(m.duration)}` : song.artist || " ";
      if (says !== note) { note = says; by.set(says); fit(by); }
    },
  };
}
