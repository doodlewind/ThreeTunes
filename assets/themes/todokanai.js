export const about = {
  name: "放学后的谱架",
  note: "一座亮着小灯的谱架，三条旋律从同一份乐谱上升起，一再靠近，却始终没有碰到。",
  palette: ["#efdfc0", "#4f7fb8", "#d9994f", "#a8452f"],
};

// ---- the song's shape (seconds) -------------------------------------------
const CHORUS = [
  { a: 63.5, b: 92.0, amp: 0.7 },
  { a: 156.4, b: 184.0, amp: 0.85 },
  { a: 227.7, b: 257.5, amp: 1.0 },
];
const LAST = 227.7;

// ---- measures, in stage px at z = 0 ----------------------------------------
// Everything on the desk of the stand is placed relative to its own middle;
// the desk stands at REST and slides down its pole by SINK in a chorus.
const REST = 22, SINK = 34;
const FLOOR = -212;
const SHEET = { x: -20, w: 620, h: 272 };
const STAVES = [74, 34, -6];            // three parts
const WORDS_Y = -56;
const BAR = { x0: -236, x1: 270, y: -108 };
const PLAY = { x: -282, y: -108 };
const LAMP = [-262, 184, 34];
const INKS = ["#d8902f", "#4f82c0", "#cb4c3c"];

export default function ({ THREE, kit }) {
  const { clamp, lerp, hash } = kit;
  const ramp = (t, a, b) => { const x = clamp((t - a) / (b - a)); return x * x * (3 - 2 * x); };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  // ---- layers, from the back to the front
  const behind = kit.layer();             // notes and snow falling behind the thing
  const rear = kit.layer({ fov: 38 });    // stand and loose pages
  const page = kit.layer();               // the open score and all that is written on it
  const over = kit.layer();               // the three melodies
  const fore = kit.layer({ fov: 38 });    // lamp and microphone
  const front = kit.layer();              // a few near snowflakes

  const deskRear = new THREE.Group(), deskFore = new THREE.Group();
  rear.add(deskRear);
  fore.add(deskFore);

  // =============================================================== materials
  const suns = [];
  for (const l of [rear, fore]) {
    const sun = new THREE.DirectionalLight("#ffe0b8", 1.9);
    sun.position.set(-420, 520, 480);
    const cold = new THREE.DirectionalLight("#a9c2e6", 1.1);
    cold.position.set(520, 260, -120);
    l.add(new THREE.HemisphereLight("#dbe3ef", "#7a5638", 1.0), sun, cold);
    suns.push(sun);
  }
  const mat = (color, roughness = 0.6, metalness = 0, more = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...more });
  const steel = mat("#4a403b", 0.42, 0.25);
  const dark = mat("#2c2523", 0.5, 0.1);
  const chrome = mat("#a99c8e", 0.32, 0.3);
  const brass = mat("#c08a42", 0.35, 0.3);

  const put = (parent, geometry, material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const tube = (parent, points, r, material, n = 40) =>
    put(parent, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), n, r, 12), material);
  const rod = (parent, r, y0, y1, x, z, material, r2 = r) =>
    put(parent, new THREE.CylinderGeometry(r, r2, y1 - y0, 24), material, x, (y0 + y1) / 2, z);

  // =============================================================== the stand
  {
    // desk: a bent steel plate with round corners
    const w = 330, top = 132, low = -148, r = 30;
    const s = new THREE.Shape();
    s.moveTo(-w, low);
    s.lineTo(-w, top - r);
    s.quadraticCurveTo(-w, top, -w + r, top);
    s.lineTo(w - r, top);
    s.quadraticCurveTo(w, top, w, top - r);
    s.lineTo(w, low);
    s.closePath();
    const plate = new THREE.ExtrudeGeometry(s, {
      depth: 5, bevelEnabled: true, bevelSize: 2.5, bevelThickness: 2.5, bevelSegments: 3, curveSegments: 12,
    });
    put(deskRear, plate, steel, SHEET.x, 0, -28);
    // short enough to stay inside the outer tube when the desk slides down
    rod(deskRear, 5, -181, -130, SHEET.x, -26, chrome);

    // the outer tube stays, the inner one slides in it
    const x = SHEET.x, z = -26;
    rod(rear, 8, FLOOR + 14, -152, x, z, steel);
    rod(rear, 11.5, -166, -148, x, z, dark);
    const screw = put(rear, new THREE.CylinderGeometry(6, 6, 20, 18), brass, x + 18, -157, z);
    screw.rotation.z = Math.PI / 2;
    rod(rear, 13, -194, -176, x, z, dark, 11);
    for (const [fx, fz] of [[-136, 34], [136, 34], [18, -110]]) {
      tube(rear, [V(x, -183, z), V(x + fx * 0.35, -188, z + (fz - z) * 0.35), V(x + fx * 0.85, FLOOR + 5, z + (fz - z) * 0.85), V(x + fx, FLOOR, fz)], 5, steel, 24);
      const foot = put(rear, new THREE.CapsuleGeometry(7, 13, 6, 14), dark, x + fx, FLOOR, fz);
      foot.rotation.z = Math.PI / 2 - Math.sign(fx) * 0.1;
    }
  }

  // ============================== loose pages, waiting behind the open score
  const pageTex = kit.canvas(690, 870, (g, w, h) => {
    g.fillStyle = "#efe0c2"; g.fillRect(0, 0, w, h);
    g.strokeStyle = "rgba(92,74,60,.65)";
    g.fillStyle = "#4a3f38";
    for (let sys = 0; sys < 4; sys++) for (let part = 0; part < 3; part++) {
      const y = 62 + sys * 202 + part * 58;
      g.lineWidth = 1.8;
      for (let l = 0; l < 5; l++) { g.beginPath(); g.moveTo(48, y + l * 8); g.lineTo(w - 48, y + l * 8); g.stroke(); }
      for (let b = 0; b < 5; b++) { const x = 48 + b * (w - 96) / 4; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 32); g.stroke(); }
      let pitch = 4;
      for (let n = 0; n < 15; n++) {
        const id = sys * 100 + part * 31 + n;
        pitch = clamp(pitch + Math.round((hash(id) - 0.5) * 5), 0, 8);
        const x = 84 + n * 38 + hash(id + 9) * 8, ny = y + pitch * 4;
        g.beginPath(); g.ellipse(x, ny, 6.5, 4.6, -0.35, 0, 7); g.fill();
        g.lineWidth = 2.2;
        const up = pitch > 3 ? -1 : 1;
        g.beginPath(); g.moveTo(x - up * 5, ny); g.lineTo(x - up * 5, ny + up * 26); g.stroke();
      }
    }
  });
  const bent = new THREE.PlaneGeometry(230, 290, 12, 10);
  {
    const a = bent.attributes.position;
    for (let i = 0; i < a.count; i++) {
      const x = a.getX(i) / 115, y = a.getY(i) / 145;
      a.setZ(i, 30 * x * x + 24 * Math.sin(y * 2.2 + x * 0.9) - 10);
    }
    bent.computeVertexNormals();
  }
  const pages = Array.from({ length: 10 }, (_, i) => {
    const material = mat("#ffffff", 0.92, 0, {
      map: pageTex, side: THREE.DoubleSide, transparent: true,
      emissive: "#ffffff", emissiveMap: pageTex, emissiveIntensity: 0.14,
    });
    const mesh = put(deskRear, bent, material);
    mesh.frustumCulled = false;
    return {
      mesh, material, i,
      side: i % 2 ? 1 : -1,
      x: SHEET.x + [-180, 175, -60, 130, -120, 60, -190, 185, -90, 20][i],
      y: 6 + hash(i + 40) * 9,
      r: (hash(i + 60) - 0.5) * 0.07,
      go: LAST + 0.2 + i * 2.4,
    };
  });
  const bez = (a, b, c, d, f) => {
    const g = 1 - f;
    return g * g * g * a + 3 * g * g * f * b + 3 * g * f * f * c + f * f * f * d;
  };
  // up from behind the score, over to one side, down beside the stand
  const flyPages = (t) => {
    for (const p of pages) {
      const f = (t - p.go) / 7, { mesh, i } = p;
      mesh.visible = f < 1;
      if (f >= 1) continue;
      const e = Math.max(0, f), wild = ramp(e, 0, 0.3);
      const landX = p.side * (388 + 16 * hash(i + 7)), landY = -60 - 70 * hash(i + 11);
      mesh.position.set(
        bez(p.x, p.x + p.side * 20, landX, landX, e) + 8 * Math.sin(e * 13 + i) * wild,
        bez(p.y, 205, 180, landY, e),
        -7 - i * 0.5 - 53 * ramp(e, 0.1, 0.4));
      mesh.rotation.set(
        wild * 0.7 * Math.sin(e * 7 + i * 1.7),
        wild * 0.8 * Math.sin(e * 5 + i * 2.3),
        p.r + wild * 0.5 * Math.sin(e * 6 + i));
      const size = lerp(1, 0.54, ramp(e, 0, 0.34));
      mesh.scale.set(size, size, size * lerp(0.02, 1, wild));
      p.material.opacity = 1 - ramp(e, 0.8, 1);
    }
  };

  // ============================================================== the score
  // red channel: printed lines; green: pencilled notes; blue: red pencil
  const S = 2.8;
  const ink = kit.canvas(SHEET.w * S, SHEET.h * S, (g, w, h) => {
    g.fillStyle = "#000"; g.fillRect(0, 0, w, h);
    g.translate((SHEET.w / 2 - SHEET.x) * S, (SHEET.h / 2) * S);
    g.scale(S, S);
    g.globalCompositeOperation = "lighter";
    g.lineCap = g.lineJoin = "round";
    const line = (x0, y0, x1, y1) => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
    const R = "#f00", G = "#0f0", B = "#00f";
    const BARS = 7, L = -278, E = 274, first = -228, bar = (E - first) / BARS;

    // printed staves and bar lines
    g.strokeStyle = R;
    for (const sy of STAVES) {
      g.lineWidth = 0.8;
      for (let l = -2; l <= 2; l++) line(L, -sy + l * 5.6, E, -sy + l * 5.6);
    }
    g.lineWidth = 1;
    for (let b = 1; b <= BARS; b++) for (const sy of STAVES) line(first + b * bar, -sy - 11.2, first + b * bar, -sy + 11.2);
    line(L, -STAVES[0] - 11.2, L, -STAVES[2] + 11.2);
    g.lineWidth = 3;
    line(L - 5, -STAVES[0] - 13, L - 5, -STAVES[2] + 13);

    // the empty staff at the foot: the length of the song
    g.lineWidth = 0.6;
    for (let l = -2; l <= 2; l++) line(BAR.x0, -BAR.y + l * 4, BAR.x1, -BAR.y + l * 4);
    g.lineWidth = 1;
    const dur = kit.song.duration || 1;
    for (const s of kit.song.sections || []) {
      const x = lerp(BAR.x0, BAR.x1, clamp(s.start / dur));
      line(x, -BAR.y - 8, x, -BAR.y + 8);
    }
    line(BAR.x1, -BAR.y - 8, BAR.x1, -BAR.y + 8);

    // clefs and names of the parts, by hand
    g.strokeStyle = G; g.fillStyle = G;
    g.font = "italic 12px Georgia, serif";
    g.textAlign = "right"; g.textBaseline = "middle";
    ["Vo.", "Pf.", "Gt."].forEach((n, i) => g.fillText(n, L - 10, -STAVES[i]));
    for (const sy of STAVES) {
      g.save();
      g.translate(L + 17, -sy); g.scale(5.5, 5.5);
      g.lineWidth = 0.28;
      g.beginPath();
      g.moveTo(0.1, 1.3);
      g.bezierCurveTo(-0.9, 1.5, -1.1, 0, 0.3, -0.1);
      g.bezierCurveTo(1.7, -0.1, 1.7, 2.1, 0.2, 2.1);
      g.bezierCurveTo(-2.0, 2.1, -2.2, -0.2, -0.6, -1.4);
      g.bezierCurveTo(0.9, -2.6, 1.0, -3.7, 0.4, -3.8);
      g.bezierCurveTo(-0.4, -3.8, -0.4, -2.2, 0, 0);
      g.bezierCurveTo(0.3, 1.8, 0.6, 2.9, 0.4, 3.2);
      g.bezierCurveTo(0.1, 3.7, -0.9, 3.5, -0.6, 2.9);
      g.stroke();
      g.restore();
    }

    // three hand-written parts
    STAVES.forEach((sy, part) => {
      let pitch = 0;
      for (let b = 0; b < BARS; b++) {
        const n = 2 + Math.floor(hash(part * 50 + b + 3) * 3);
        const beam = n === 4 || hash(part * 20 + b) > 0.72;
        const notes = [];
        for (let k = 0; k < n; k++) {
          const id = part * 211 + b * 13 + k;
          pitch = clamp(pitch + Math.round((hash(id) - 0.5) * 5), -4, 4);
          notes.push([first + b * bar + 11 + (k * (bar - 14)) / n + hash(id + 5) * 2, -sy + pitch * 2.8]);
        }
        const up = notes.reduce((s, v) => s + v[1], 0) / n > -sy ? -1 : 1;
        notes.forEach(([x, y], k) => {
          const open = !beam && n === 2 && k === 0;
          g.beginPath(); g.ellipse(x, y, 3.9, 2.8, -0.38, 0, 7);
          g.lineWidth = 1.2;
          if (open) g.stroke(); else g.fill();
          g.lineWidth = 1.15;
          line(x - up * 3.4, y, x - up * 3.4, y + up * 15);
        });
        if (beam) {
          g.lineWidth = 2.5;
          for (let k = 0; k + 1 < n; k += 2) {
            const [a, c] = [notes[k], notes[k + 1]];
            line(a[0] - up * 3.4, a[1] + up * 15, c[0] - up * 3.4, c[1] + up * 15);
          }
        }
      }
    });

    // what somebody marked in red during practice
    g.strokeStyle = B; g.fillStyle = B; g.lineWidth = 1.3;
    g.beginPath(); g.ellipse(first + bar * 4.5, -STAVES[1], bar * 0.56, 17, -0.04, 0.3, 6.75); g.stroke();
    line(first + bar * 5.4, -54, first + bar * 6.7, -58);
    line(first + bar * 5.4, -54, first + bar * 6.7, -50);
    g.font = "italic 11px Georgia, serif"; g.textAlign = "left";
    g.fillText("cresc.", first + bar * 2.2, -54);
  });

  const sheet = kit.shade(page, `
    fn rise(x: f32) -> f32 {
      let s = clamp(abs(x) / 310.0, 0.0, 1.0);
      return 9.0 * sin(PI * pow(s, 0.55)) - 5.0 * (1.0 - smoothstep(0.0, 0.12, s));
    }
    fn leaf(p: vec2f, more: f32) -> f32 {
      let r = rise(p.x);
      let top = 136.0 + r - more * 0.4;
      let low = -136.0 + r * 0.45 - more * 0.5;
      return max(abs(p.x) - 310.0 - more, max(p.y - top, low - p.y));
    }
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let r = rise(p.x);
      // the printed lines bend with the paper, most of all near its top
      let q = vec2f(p.x, p.y - r * 0.6 * smoothstep(-40.0, 120.0, p.y));
      let k = tex.ink(clamp(q / vec2f(620.0, 272.0) + 0.5, vec2f(0.0), vec2f(1.0)));
      let grain = noise(p * 1.15);
      var c = u.sheet * (0.965 + 0.045 * paper(p));
      // the little lamp, upper left
      let d = distance(p, vec2f(-242.0, 150.0));
      let pool = 1.0 - smoothstep(30.0, 640.0, d);
      c = c * mix(vec3f(0.82, 0.80, 0.81), vec3f(1.035, 1.015, 0.975), pool * u.lamp);
      // the fold, the bulge of each page, and the outer edges
      c = c * (1.0 - 0.24 * exp(-abs(p.x) / 13.0) * select(0.55, 1.0, p.x > 0.0));
      c = c * (1.0 + 0.035 * exp(-pow((p.x + 85.0) / 60.0, 2.0)));
      let d0 = leaf(p, 0.0);
      c = c * (0.90 + 0.10 * smoothstep(0.0, 16.0, -d0));
      c = mix(c, vec3f(1.0, 0.965, 0.89), smoothstep(-2.0, -0.6, d0) * smoothstep(20.0, 130.0, p.y) * 0.7);
      c = c * (1.0 + 0.035 * u.wind * sin(p.x * 0.021 - u.now * 2.6 + p.y * 0.008));
      c = c * mix(vec3f(1.0), vec3f(0.93, 0.915, 0.92), u.dim);

      let sx = p.x - 20.0;
      let read = 1.0 - smoothstep(u.scan - 24.0, u.scan + 24.0, sx);
      let clef = 1.0 - smoothstep(-244.0, -240.0, sx);
      let pencil = max(u.notes * mix(0.66, 0.96, read), clef * 0.8);
      c = mix(c, vec3f(0.43, 0.34, 0.28), k.r * 0.62);
      c = mix(c, vec3f(0.20, 0.17, 0.155), k.g * pencil * (0.78 + 0.22 * grain));
      c = mix(c, vec3f(0.68, 0.25, 0.18), k.b * (0.5 + 0.3 * grain));

      // pages lying underneath show at the sides
      let d1 = leaf(p, 3.0);
      let d2 = leaf(p, 6.0);
      let d3 = leaf(p, 9.0);
      var cu = u.sheet * 0.66;
      cu = mix(cu, u.sheet * 0.50, smoothstep(2.0, 0.0, d2));
      cu = mix(cu, u.sheet * 0.76, inside(d2));
      cu = mix(cu, u.sheet * 0.56, smoothstep(2.0, 0.0, d1) * (1.0 - inside(d1)));
      cu = mix(cu, u.sheet * 0.85, inside(d1));
      cu = mix(cu, u.sheet * 0.62, smoothstep(2.0, 0.0, d0) * (1.0 - inside(d0)));

      // the lower right corner is turned up from much use
      let cx = 310.0 - p.x;
      let cy = p.y + 136.0 - r * 0.45;
      let cut = inside((cx + cy - u.curl) * 0.707);
      let flap = max(max(cx - u.curl, cy - u.curl), (u.curl - cx - cy) * 0.707);
      c = c * (1.0 - 0.22 * (1.0 - smoothstep(0.0, 9.0, flap)));
      var res = mix(cu, c, inside(d0) * (1.0 - cut));
      let bend = clamp((cx + cy - u.curl) / u.curl, 0.0, 1.0);
      let flapCol = u.sheet * mix(0.98, 0.74, bend);
      res = mix(res, flapCol, inside(flap));
      return vec4f(res, inside(d3));
    }`, {
    w: 660, h: 320, x: SHEET.x, y: 0,
    textures: { ink },
    uniforms: { sheet: "#f3e5c9", dim: 0, wind: 0, notes: 1, scan: -250, lamp: 1, curl: 22 },
  });

  // the lip of the stand with its two page holders; snow settles here
  const lip = kit.shade(page, `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let b = sdBox(p - vec2f(0.0, 2.0), vec2f(326.0, 9.0), 4.0);
      let arm = sdBox(vec2f(abs(p.x) - 156.0, p.y - 15.0), vec2f(3.2, 11.0), 3.0);
      let warm = exp(-(p.x + 326.0) / 300.0);
      var c = mix(vec3f(0.20, 0.17, 0.165), vec3f(0.44, 0.32, 0.23), warm * 0.6);
      c = c * (1.0 - 0.35 * smoothstep(4.0, -7.0, p.y));
      c = c + vec3f(0.62, 0.48, 0.34) * (1.0 - smoothstep(0.0, 1.8, abs(p.y - 8.8))) * (0.35 + 0.5 * warm);
      var ac = mix(vec3f(0.62, 0.45, 0.24), vec3f(0.93, 0.76, 0.48), smoothstep(2.5, -2.5, abs(p.x) - 156.0));
      c = mix(c, ac, inside(arm));
      let top = 11.0 + u.snow * (1.0 + 9.0 * noise(vec2f(p.x * 0.035, 4.0)));
      let s = max(max(p.y - top, 8.0 - p.y), abs(p.x) - 320.0);
      let si = inside(s) * step(0.02, u.snow);
      let sc = mix(vec3f(0.72, 0.79, 0.88), vec3f(0.95, 0.965, 0.985), smoothstep(8.0, 14.0, p.y));
      c = mix(c, sc, si);
      return vec4f(c, max(max(inside(b), inside(arm)), si));
    }`, { w: 680, h: 60, x: SHEET.x, y: -146, uniforms: { snow: 0 } });

  // title and artist, as one heads a score
  const title = kit.text(page, kit.song.title, { font: "hand", size: 24, weight: 600, color: "#352c27", x: 28, y: 113, spacing: 0.03 });
  if (title.w > 280) title.scale.setScalar(280 / title.w);
  const artist = kit.text(page, kit.song.artist, { font: "hand", size: 15, weight: 500, color: "#54463c", y: 104, spacing: 0.04 });
  if (artist.w > 98) artist.scale.setScalar(98 / artist.w);
  artist.position.x = 276 - Math.min(artist.w, 98) / 2;

  // ----------------------------------------------- play sign and song length
  const sign = kit.shade(page, `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let an = atan2(p.y, p.x);
      let wob = noise(vec2f(an * 1.3 + 4.0, 2.0)) * 2.4;
      let ring = abs(length(p) - 14.5 - wob - u.hover * 1.2) - 0.8 - 0.35 * u.hover;
      let tri = max(-p.x - 5.0, dot(vec2f(p.x - 9.0, abs(p.y)), vec2f(0.496, 0.868)));
      let bars = sdBox(vec2f(abs(p.x) - 4.4, p.y), vec2f(1.5, 7.5), 0.6);
      let m = mix(inside(tri), inside(bars), u.on);
      let g = 0.76 + 0.24 * noise(p * 1.4);
      let c = mix(vec3f(0.21, 0.175, 0.155), vec3f(0.66, 0.27, 0.185), u.hover);
      return vec4f(c, max(inside(ring) * 0.85, m) * g);
    }`, { w: 48, h: 48, x: PLAY.x, y: PLAY.y, uniforms: { on: 0, hover: 0 } });

  const LEN = BAR.x1 - BAR.x0;
  const drawn = kit.shade(page, `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let x = p.x + ${(LEN / 2).toFixed(1)};
      let y = p.y - (noise(vec2f(x * 0.035, 7.0)) - 0.5) * 3.2;
      let d = abs(y) - 1.85 - 0.6 * u.hover;
      let a = inside(d) * step(0.0, x) * step(x, u.at) * (0.74 + 0.26 * noise(p * 1.3));
      return vec4f(0.20, 0.165, 0.15, a);
    }`, { w: LEN + 10, h: 20, x: (BAR.x0 + BAR.x1) / 2, y: BAR.y, uniforms: { at: 0, hover: 0 } });

  // =============================================================== the words
  kit.lyrics(page, {
    font: "hand", size: 30, weight: 600, spacing: 0,
    color: "#746658", sungColor: "#1d1714",
    lead: 0.95, tail: 0.6, hold: 1.5,
    place(text) {
      const k = Math.min(1, 568 / text.w);
      text.scale.setScalar(k);
      const w = text.w * k;
      text.position.x = w > 510 ? -18 : -282 + w / 2;
      text.position.y = WORDS_Y;
    },
  }, (c, s) => {
    const at = s.n > 1 ? s.i / (s.n - 1) : 0;
    const written = clamp(s.enter * 2 - at);
    const rubbed = clamp(s.leave * 2 - at);
    const press = Math.sin(Math.PI * clamp(s.sung));
    c.x = rubbed * 7 - (1 - written) * 3;
    c.y = (s.seed - 0.5) * 2.4 - press * 1.6 + (1 - written) * 4;
    c.rot = (s.seed - 0.5) * 0.07 + rubbed * 0.08;
    c.scale = 1 + 0.045 * press;
    c.alpha = written * (1 - rubbed);
  });

  const PENCIL = 92, TILT = 0.3;
  const pencil = kit.shade(page, `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let x = p.x + 46.0;
      let hw = min(x * 0.29, 4.3);
      let d = max(abs(p.y) - hw, x - 91.0);
      var c = mix(vec3f(0.66, 0.27, 0.185), vec3f(0.84, 0.42, 0.28), smoothstep(0.8, 1.6, p.y));
      c = mix(c, vec3f(0.44, 0.165, 0.12), 1.0 - smoothstep(-2.2, -1.4, p.y));
      c = mix(vec3f(0.86, 0.68, 0.46), c, smoothstep(14.6, 15.4, x + sin(p.y * 2.1)));
      c = mix(vec3f(0.15, 0.13, 0.13), c, smoothstep(5.0, 5.8, x));
      c = mix(c, vec3f(0.80, 0.64, 0.36), smoothstep(77.0, 77.8, x));
      c = mix(c, vec3f(0.93, 0.86, 0.76), smoothstep(82.6, 83.4, x));
      let sh = max(abs(p.y + 5.0) - hw, x - 89.0);
      let shadow = (1.0 - smoothstep(-3.0, 3.0, sh)) * 0.24 * smoothstep(0.0, 26.0, x);
      return over(vec4f(0.22, 0.13, 0.08, shadow), vec4f(c, inside(d)));
    }`, { w: PENCIL + 4, h: 30 });

  // ------------------------------------ three melodies that never touch
  // Coloured cores with a cream edge, so they read on any desktop.
  const strands = kit.shade(over, `
    fn height(x: f32, i: f32, t: f32) -> f32 {
      let s = smoothstep(-256.0, -84.0, x) * u.lift;
      let middle = 188.0 + (6.0 * sin(x * 0.009 - t * 0.62) + 4.0 * sin(x * 0.019 + t * 0.41)) * u.amp;
      let g1 = 15.0 + 26.0 * u.amp * (0.5 + 0.5 * sin(x * 0.0105 - t * 0.52 + 0.9 * sin(t * 0.19)));
      let g2 = 15.0 + 26.0 * u.amp * (0.5 + 0.5 * sin(x * 0.0092 + t * 0.44 + 2.1 + 0.8 * sin(t * 0.23)));
      let air = middle + select(0.0, g1, i < 0.5) - select(0.0, g2, i > 1.5);
      return mix(74.0 - 40.0 * i + u.dy, air, s);
    }
    fn strand(p: vec2f, i: f32, t: f32, col: vec3f) -> vec4f {
      let y = height(p.x, i, t);
      let slope = (height(p.x + 2.0, i, t) - y) * 0.5;
      var d = abs(p.y - y) / sqrt(1.0 + slope * slope) - 1.5;
      // notes carried along the line
      let gap = 74.0;
      let off = i * 25.0 + t * 15.0;
      let hx = round((p.x - off) / gap) * gap + off;
      let hy = height(hx, i, t);
      let q = rot(p - vec2f(hx, hy), -0.36);
      let size = vec2f(7.0, 4.9) * (1.0 + 0.10 * u.beat);
      d = min(d, (length(q / size) - 1.0) * 4.9);
      // stems point away from the neighbours
      let up = select(1.0, -1.0, i > 1.5);
      let room = select(17.0, (height(hx, 0.0, t) - hy) * 0.42, abs(i - 1.0) < 0.5);
      let sx = hx + 5.8 * up;
      d = min(d, sdSegment(p, vec2f(sx, hy), vec2f(sx, hy + up * min(room, 17.0))) - 0.9);
      let ends = smoothstep(-262.0, -222.0, p.x)
        * (1.0 - smoothstep(mix(225.0, 385.0, u.lift), mix(272.0, 466.0, u.lift), p.x));
      let core = 1.0 - smoothstep(-0.4, 0.4, d);
      let edge = 1.0 - smoothstep(1.3, 2.3, d);
      let c = over(vec4f(1.0, 0.955, 0.87, edge * 0.95), vec4f(col, core));
      return vec4f(c.rgb, c.a * ends);
    }
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      var c = strand(p, 2.0, u.t, u.c2);
      c = over(c, strand(p, 1.0, u.t, u.c1));
      c = over(c, strand(p, 0.0, u.t, u.c0));
      let fade = 1.0 - smoothstep(254.0, 266.0, p.y);
      return vec4f(c.rgb, c.a * smoothstep(0.0, 0.14, u.lift) * fade);
    }`, {
    w: 960, h: 540,
    uniforms: { lift: 0, amp: 1, dy: REST, c0: INKS[0], c1: INKS[1], c2: INKS[2] },
  });

  // ================================================== the lamp on the score
  {
    const [x, y, z] = LAMP;
    // clip over the top edge
    put(deskFore, new THREE.BoxGeometry(34, 22, 12), dark, x + 34, 134, 2);
    put(deskFore, new THREE.BoxGeometry(26, 5, 15), brass, x + 34, 126, 3);
    const neck = [V(x + 34, 142, 0), V(x + 50, 160, -2), V(x + 50, 186, 2), V(x + 30, 200, 12), V(x + 8, 198, 22), V(x, y + 8, z - 8)];
    tube(deskFore, neck, 3.2, chrome, 48);
    const head = new THREE.Group();
    head.position.set(x, y, z);
    head.rotation.set(-0.7, 0, -0.05);
    deskFore.add(head);
    const tin = mat("#c1863c", 0.4, 0.2, { side: THREE.DoubleSide, emissive: "#6a3309", emissiveIntensity: 0.45 });
    const pipe = put(head, new THREE.CylinderGeometry(18, 18, 104, 30, 1, true, 0, Math.PI), tin);
    pipe.rotation.z = Math.PI / 2;
    for (const s of [-1, 1]) {
      const cap = put(head, new THREE.CircleGeometry(18, 24, 0, Math.PI), tin, s * 52, 0, 0);
      cap.rotation.y = s * Math.PI / 2;
    }
    const light = put(head, new THREE.CapsuleGeometry(5.5, 82, 6, 14), new THREE.MeshBasicMaterial({ color: "#ffe9b8" }), 0, 1, 2);
    light.rotation.z = Math.PI / 2;
  }
  const halo = kit.shade(deskFore, `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let d = length(vec2f(p.x * 0.66, p.y * select(1.0, 2.4, p.y > 0.0)));
      let fade = 1.0 - smoothstep(24.0, 92.0, d);
      return vec4f(1.0, 0.74, 0.42, exp(-d / 34.0) * 0.24 * fade * u.lamp);
    }`, { w: 400, h: 260, x: LAMP[0], y: LAMP[1] - 6, z: LAMP[2] + 24, blend: "add", uniforms: { lamp: 1 } });
  halo.renderOrder = 5;

  // ========================================================= the microphone
  const MX = 390;
  const mound = (() => {
    const mesh = kit.canvas(256, 256, (g, w, h) => {
      g.fillStyle = "#6e675f"; g.fillRect(0, 0, w, h);
      g.lineWidth = 3;
      for (let i = -32; i < 64; i++) {
        g.strokeStyle = "#e4dacb";
        g.beginPath(); g.moveTo(i * 10, 0); g.lineTo(i * 10 + h, h); g.stroke();
        g.strokeStyle = "#b9ad9d";
        g.beginPath(); g.moveTo(i * 10, h); g.lineTo(i * 10 + h, 0); g.stroke();
      }
    });
    const mic = new THREE.Group();
    mic.position.set(MX - 6, 70, 8);
    mic.rotation.z = 0.5;
    fore.add(mic);
    put(mic, new THREE.SphereGeometry(22, 32, 24), mat("#ffffff", 0.45, 0.2, { map: mesh }), 0, 64, 0).scale.y = 1.12;
    put(mic, new THREE.CylinderGeometry(22.6, 21.6, 6, 32), chrome, 0, 58, 0);
    put(mic, new THREE.CylinderGeometry(20, 13, 20, 32), steel, 0, 45, 0);
    put(mic, new THREE.CylinderGeometry(13, 9, 96, 28), mat("#3d3431", 0.4, 0.2), 0, -12, 0);
    put(mic, new THREE.CylinderGeometry(15.5, 14.5, 24, 24), dark, 0, -8, 0);
    put(mic, new THREE.BoxGeometry(5, 12, 3), brass, 0, 20, 12);

    // two sliding tubes on a cast foot
    rod(fore, 3.8, -60, 62, MX, 0, chrome);
    rod(fore, 6, FLOOR, -52, MX, 0, steel);
    rod(fore, 9, -66, -40, MX, 0, dark);
    rod(fore, 11, FLOOR + 2, FLOOR + 14, MX, 0, dark, 14);
    rod(fore, 41, FLOOR - 5, FLOOR + 3, MX, 0, steel, 44);

    // the cable runs down and lies on the desk
    tube(fore, [
      V(MX + 23, 17, 8), V(MX + 34, -6, 10), V(MX + 31, -58, 14), V(MX + 12, -112, 16), V(MX + 20, -168, 26),
      V(MX + 8, -206, 48), V(MX - 34, -213, 54), V(MX - 74, -212, 36), V(MX - 112, -213, 46), V(MX - 140, -212, 40),
    ], 2.6, dark, 110);
    const plug = put(fore, new THREE.CylinderGeometry(4.6, 4.6, 24, 16), chrome, MX - 151, -211, 39);
    plug.rotation.z = Math.PI / 2;

    // snow on the foot, in the end
    const snow = put(fore, new THREE.SphereGeometry(37, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat("#eef3fa", 0.95), MX, FLOOR + 3, 0);
    return snow;
  })();

  // =========================================== what falls onto the desktop
  let chorus = 0, snowing = 0;
  const noteTex = kit.canvas(128, 128, (g) => {
    g.fillStyle = g.strokeStyle = "#fff";
    g.lineCap = "round";
    g.beginPath(); g.ellipse(48, 96, 21, 15, -0.38, 0, 7); g.fill();
    g.lineWidth = 7;
    g.beginPath(); g.moveTo(66, 92); g.lineTo(66, 18); g.stroke();
    g.beginPath(); g.moveTo(66, 18); g.bezierCurveTo(70, 42, 100, 44, 92, 74); g.stroke();
  });
  // notes slip off the melodies, land beside the stand and stay a moment
  kit.particles(behind, 22, { shape: noteTex, color: "#ffffff", size: 28 }, (p, i, m) => {
    const h1 = hash(i + 0.5), h2 = hash(i + 301), h3 = hash(i + 607), h4 = hash(i + 911);
    const a = (m.now / (7 + 4 * h1) + h2) % 1;
    const fall = clamp(a / 0.7), left = i % 2 === 0;
    p.vx = p.vy = 0;
    p.x = (left ? lerp(-446, -366, h3) : lerp(322, 448, h3)) + 11 * Math.sin(fall * 9 + i) * (1 - fall);
    p.y = lerp(212, lerp(-226, -96, h4), Math.pow(fall, 1.5));
    p.rot = (h1 - 0.5) * 1.2 + (1 - fall) * Math.sin(fall * 7 + i) * 0.8;
    p.size = 24 + 12 * h2;
    p.color = INKS[i % 3];
    p.alpha = chorus * Math.min(1, a * 7, (1 - a) * 6);
  });

  const flakeTex = kit.canvas(128, 128, (g) => {
    g.translate(64, 64);
    g.lineCap = "round";
    // a blue-grey rim keeps the white crystal visible on a white desktop
    for (const [color, width] of [["#7f9cc2", 15], ["#ffffff", 7.5]]) {
      g.strokeStyle = color; g.lineWidth = width;
      for (let k = 0; k < 6; k++) {
        g.save();
        g.rotate(k * Math.PI / 3);
        g.beginPath();
        g.moveTo(0, 0); g.lineTo(0, -50);
        g.moveTo(0, -28); g.lineTo(-13, -41);
        g.moveTo(0, -28); g.lineTo(13, -41);
        g.stroke();
        g.restore();
      }
    }
  });
  const flake = (near) => (p, i, m) => {
    const h1 = hash(i + 1.5 + near * 77), h2 = hash(i + 401), h3 = hash(i + 707 + near * 31), h4 = hash(i + 1011);
    const a = (m.now / (near ? 6 + 3 * h1 : 9 + 5 * h1) + h2) % 1;
    p.vx = p.vy = 0;
    // the near ones pass beside the score, never over the words
    const x = near ? (i % 2 ? lerp(322, 446, h3) : lerp(-446, -362, h3)) : (h3 - 0.5) * 890;
    p.x = x + (near ? 9 : 16) * Math.sin(m.now * 0.7 + i);
    p.y = lerp(256, -256, a);
    p.rot = m.now * (h4 - 0.5) * 1.2 + i;
    p.size = near ? 17 + 9 * h4 : 8 + 11 * h4 * h4;
    p.alpha = snowing * Math.min(1, a * 9, (1 - a) * 9) * (near ? 1 : 0.9);
  };
  kit.particles(behind, 170, { shape: flakeTex, color: "#ffffff", size: 12 }, flake(0));
  kit.particles(front, 30, { shape: flakeTex, color: "#ffffff", size: 20 }, flake(1));

  kit.post({ bloom: 0, grain: 0.08, shadow: 0.42 });

  // ============================================================== every frame
  let scan = -250, hoverPlay = 0, hoverSeek = 0, lastY = 1e9;

  return {
    frame(m) {
      const t = m.t;
      // where we are in the song
      let c = 0, amp = CHORUS[0].amp;
      for (const s of CHORUS) {
        const v = ramp(t, s.a - 1.6, s.a + 2.6) * (1 - ramp(t, s.b + 0.4, s.b + 3.6));
        if (t > s.a - 2) amp = s.amp;
        c = Math.max(c, v);
      }
      const finale = ramp(t, LAST - 0.6, LAST + 3.5);
      const after = ramp(t, 260, 276);
      const settled = ramp(t, LAST + 5, 268);
      chorus = c * amp;
      snowing = finale * (1 - 0.6 * after);

      // the desk slides down its pole and makes room for the melodies
      const y = REST - SINK * c;
      deskRear.position.y = deskFore.position.y = page.position.y = y;

      // light: switched on at the start, turned low at the end
      const lamp = lerp(0.45, 1, ramp(t, 0, 4)) * lerp(1, 0.5, ramp(t, 290, 302))
        * (0.95 + 0.05 * m.energy + 0.02 * Math.sin(m.now * 1.7));
      for (const s of suns) s.intensity = 1.55 + 0.35 * lamp;
      halo.set({ lamp });

      // the score
      const target = m.line ? lerp(-250, 290, clamp(m.line.p)) : -250;
      scan = kit.follow(scan, target, 0.25, m.dt);
      const notes = t > LAST ? lerp(1, 0.13, c > 0 && t < 240 ? c : 1) : 1 - 0.87 * c;
      const curl = 21 + 2 * Math.sin(m.now * 0.8) + 5 * c;
      sheet.set({ dim: c, wind: Math.max(0.5 * c, finale * (1 - after)), notes, scan, lamp, curl });
      lip.set({ snow: settled });
      mound.visible = settled > 0.02;
      mound.scale.y = Math.max(0.01, 0.2 * settled);
      strands.set({ lift: c, amp, dy: y });
      strands.visible = c > 0.001;
      flyPages(t);

      // player
      hoverPlay = kit.follow(hoverPlay, m.hover === "play" ? 1 : 0, 0.1, m.dt);
      hoverSeek = kit.follow(hoverSeek, m.hover === "seek" ? 1 : 0, 0.1, m.dt);
      sign.set({ on: m.play, hover: hoverPlay });
      const at = LEN * clamp(m.p);
      drawn.set({ at, hover: hoverSeek });
      const tilt = TILT + 0.05 * hoverSeek + 0.018 * m.beat * m.play + 0.008 * Math.sin(m.now * 1.1);
      pencil.rotation.z = tilt;
      pencil.position.x = BAR.x0 + at + Math.cos(tilt) * PENCIL / 2;
      pencil.position.y = BAR.y + 1 + Math.sin(tilt) * PENCIL / 2;

      if (Math.abs(lastY - y) > 0.5) {
        lastY = y;
        kit.controls({
          play: { x: PLAY.x, y: PLAY.y + y, r: 23 },
          seek: { from: [BAR.x0, BAR.y + y], to: [BAR.x1, BAR.y + y], reach: 15 },
        });
      }
    },
  };
}
