export const about = {
  name: "八音盒机芯",
  note: "一只掀开盖子的木八音盒：摇柄转动，歌词印在横过盒前的打孔纸带上，高潮时圆纸屑飞落桌面。",
  palette: ["#c79a4b", "#4a2a18", "#eee3c6", "#17382c", "#8c1a22"],
};

export default function ({ THREE, TSL, kit }) {
  const {
    vec2, vec3, vec4, float, uniform, texture, attribute, positionLocal, positionGeometry, positionWorld,
    normalWorld, modelWorldMatrix, mx_noise_float, smoothstep, mix, normalize, reflect,
    dot, abs, pow, sin, exp, length, fract, select, clamp,
  } = TSL;
  const TAU = Math.PI * 2;
  const song = kit.song;
  const lines = song.lines || [];
  const sections = song.sections || [];
  const dur = song.duration > 1 ? song.duration : 240;
  const spb = 60 / (song.bpm > 30 ? song.bpm : 88);

  // ───────── the big moments: choruses, or else the last lines of the song
  const peaks = sections.filter((s) => s.kind === "chorus").map((s) => ({ a: s.start, b: s.end, w: 0.62 }));
  if (!peaks.length) {
    if (lines.length >= 4) {
      peaks.push({ a: lines[Math.floor(lines.length * 0.75)].start - 0.5, b: lines[lines.length - 1].end + 0.8, w: 1 });
    } else peaks.push({ a: dur * 0.62, b: dur * 0.88, w: 1 });
  }
  peaks[peaks.length - 1].w = 1;
  // how long the paper dots stay on the desk after each of them
  peaks.forEach((k, i) => { k.rest = peaks[i + 1] ? kit.clamp(peaks[i + 1].a - k.b - 0.8, 0.1, 5) : 5; });
  const peakAt = (t) => {
    let v = 0;
    for (const k of peaks) {
      const e = kit.ease.smooth(kit.clamp((t - k.a + 0.8) / 2)) * (1 - kit.ease.smooth(kit.clamp((t - k.b) / 2.5)));
      v = Math.max(v, e * k.w);
    }
    return v;
  };
  // the time spent in big moments so far: crank and paper gain speed from it, and seeking stays exact
  const BSTEP = 0.25, boost = [0];
  for (let i = 1; i < (dur + 12) / BSTEP; i++) boost.push(boost[i - 1] + peakAt((i - 0.5) * BSTEP) * BSTEP);
  const boostAt = (t) => {
    const x = kit.clamp(t / BSTEP, 0, boost.length - 1.001), i = Math.floor(x);
    return kit.lerp(boost[i], boost[i + 1] ?? boost[i], x - i);
  };
  const energyAt = (t) => {
    for (const s of sections) if (t >= s.start && t < s.end) return s.energy ?? 0.5;
    return 0.5;
  };

  // ───────── the world: x right, y to the back, z up from the desk; the camera looks down from the front
  const PHI = (42 * Math.PI) / 180, SIN = Math.sin(PHI), COS = Math.cos(PHI);
  const DIST = 270 / Math.tan((9 * Math.PI) / 180), LOOK_Z = 130;
  const main = kit.layer({ fov: 18, at: [0, -DIST * SIN, LOOK_Z + DIST * COS], look: [0, 0, LOOK_Z] });
  const cam = main.camera;
  cam.near = 200;
  cam.far = 4000;
  cam.updateProjectionMatrix();

  const BOX = { w: 262, y0: -112, y1: 112, h: 116 };
  const LID = { h: 178, lean: (6 * Math.PI) / 180, depth: 26 };
  const STRIP = { y: -156, z: 28.9, h: 60, tilt: (56 * Math.PI) / 180, flat: 372 };
  const RAIL = { x: 228, y: -102, z: 117 };
  const BUTTON = { x: 190, z: 70 };

  // the movement keeps its own measures and is set into the box at a smaller scale
  const mech = new THREE.Group();
  mech.position.set(0, -41, 84);
  mech.scale.setScalar(0.58);
  main.add(mech);
  const CYL = { x: 37, y: 55, z: 52, r: 58, len: 450 };
  const TEETH = 32, PITCH = 13.6, TIP_Y = CYL.y + CYL.r + 6;
  const BARREL = { x: -318, y: 60 };
  const trackX = (k) => CYL.x + (k - 15.5) * PITCH;
  const rootY = (x) => kit.lerp(182, 152, (x + 186) / 446);

  // ───────── surface textures
  const data = (tex) => {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  };
  const brushTex = data(kit.canvas(512, 512, (g, w, h) => {
    g.fillStyle = "rgb(128,128,128)";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2200; i++) {
      const y = kit.rand(0, h), x = kit.rand(0, w), l = kit.rand(90, 500);
      g.fillStyle = (kit.rand() < 0.5 ? "rgba(255,255,255," : "rgba(0,0,0,") + kit.rand(0.04, 0.24) + ")";
      const th = kit.rand(0.5, 1.7);
      g.fillRect(x, y, l, th);
      g.fillRect(x - w, y, l, th);
    }
  }));
  const wearTex = data(kit.canvas(512, 512, (g, w, h) => {
    g.fillStyle = "rgb(128,128,128)";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) {
      const x = kit.rand(0, w), y = kit.rand(0, h), r = kit.rand(30, 110);
      const tone = kit.rand() < 0.6 ? "0,0,0" : "255,255,255", a = kit.rand(0.05, 0.16);
      for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
        const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        gr.addColorStop(0, `rgba(${tone},${a})`);
        gr.addColorStop(1, `rgba(${tone},0)`);
        g.fillStyle = gr;
        g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
      }
    }
    for (let i = 0; i < 70; i++) {
      const x = kit.rand(20, w - 20), y = kit.rand(20, h - 20), a = kit.rand(0, TAU), l = kit.rand(8, 60);
      g.strokeStyle = (kit.rand() < 0.65 ? "rgba(255,255,255," : "rgba(0,0,0,") + kit.rand(0.12, 0.4) + ")";
      g.lineWidth = kit.rand(0.5, 1.1);
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + 3, y + Math.sin(a) * l * 0.5 - 3, x + Math.cos(a) * l, y + Math.sin(a) * l);
      g.stroke();
    }
  }));

  // ───────── what the metal reflects: a warm light, a cool one, dark between them
  const U = { dawn: uniform(0), sway: uniform(0) };
  const lin = (hex) => { const c = new THREE.Color(hex); return vec3(c.r, c.g, c.b); };
  const glints = (r, soft) => {
    const q = r.xy.div(r.z.max(0.08));
    const box = (cx, cy, hx, hy) => {
      const ax = abs(q.x.sub(U.sway).sub(cx)), ay = abs(q.y.sub(cy));
      return float(1).sub(smoothstep(float(hx - soft), float(hx + soft), ax))
        .mul(float(1).sub(smoothstep(float(hy - soft), float(hy + soft), ay)));
    };
    const d = q.x.mul(0.8).add(q.y.mul(0.6)).sub(U.sway).add(0.08);
    const band = exp(d.mul(d).mul(-22));
    return mix(vec3(0.02, 0.014, 0.01), vec3(0.17, 0.12, 0.08), smoothstep(float(-0.1), float(0.9), r.z))
      .add(vec3(1.45, 1.08, 0.68).mul(box(-0.4, 0.46, 0.62, 0.2)))
      .add(vec3(0.4, 0.58, 0.82).mul(box(0.5, -0.52, 0.62, 0.12)))
      .add(vec3(0.34, 0.27, 0.19).mul(band))
      .mul(mix(vec3(1, 1, 1), vec3(1.16, 0.96, 0.7), U.dawn));
  };

  // finish: "x" drawn along x, "y" along y, "lathe" turned about local y, "turn" turned disc, "perlage" circular grain
  // front: the piece sits on the front of the box and faces the viewer instead of the ceiling
  function metal({ color, rough = 0.38, metalness = 0.6, gain = 0.9, soft = 0.12, finish = "x", grain = 0.12, front = false }) {
    const mat = new THREE.MeshStandardNodeMaterial({ roughness: rough, metalness });
    const face = (v) => (front ? vec3(v.x, v.z, v.y.negate()) : v);
    const base = lin(color);
    const pl = positionLocal;
    const rad = length(pl.xy.add(0.001));
    let at, push;
    if (finish === "y") at = vec2(pl.y.div(1400), pl.x.div(230));
    else if (finish === "turn") at = vec2(pl.x.div(900), rad.div(210));
    else at = vec2(pl.x.div(1400), pl.y.div(230));
    const b = texture(brushTex, at).x.sub(0.5);
    const wear = texture(wearTex, pl.xy.div(430)).x.sub(0.5);
    const rel = face(positionWorld.sub(modelWorldMatrix.mul(vec4(0, 0, 0, 1)).xyz)).xy.add(0.001);
    const rd = normalize(rel);
    if (finish === "y" || finish === "lathe") push = vec3(b, 0, 0);
    else if (finish === "turn") push = vec3(rd.mul(b), 0);
    else push = vec3(0, b, 0);
    const nw = face(normalWorld);
    const n = normalize(nw.add(push.mul(grain * 2)).add(vec3(wear, wear, 0).mul(0.05)));
    const ray = normalize(face(positionWorld).sub(front ? vec3(0, 40, 1002) : vec3(0, -110, 1002)));
    let shine = glints(reflect(ray, n), soft);
    const up = clamp(nw.z, 0, 1);
    if (finish === "turn") {
      const s1 = pow(abs(dot(rd, vec2(-0.64, 0.77))), 14), s2 = pow(abs(dot(rd, vec2(0.86, 0.5))), 18);
      shine = shine.add(vec3(0.62, 0.48, 0.3).mul(s1).add(vec3(0.2, 0.3, 0.42).mul(s2)).mul(up).mul(b.mul(1.4).add(1)));
    }
    if (finish === "perlage") {
      const f = fract(pl.xy.div(13)).sub(0.5).add(0.001);
      const e = float(1).sub(smoothstep(float(0.36), float(0.5), length(f)));
      const s = pow(abs(dot(normalize(f), vec2(-0.6, 0.8))), 4);
      shine = shine.add(vec3(0.3, 0.23, 0.14).mul(s).mul(e).mul(up));
    }
    mat.colorNode = base.mul(b.mul(0.55).add(wear.mul(0.9)).add(0.95));
    mat.emissiveNode = shine.mul(base).mul(b.mul(0.7).add(wear.mul(0.8)).add(1)).mul(gain);
    return mat;
  }

  const brass = metal({ color: "#c99c4e", finish: "x" });
  const brassTurned = metal({ color: "#cfa155", finish: "turn", gain: 0.8 });
  const brassPlate = metal({ color: "#8c6a35", finish: "perlage", gain: 0.8, rough: 0.5 });
  const brassLathe = metal({ color: "#d2a558", finish: "lathe", gain: 1.0, grain: 0.09, rough: 0.34 });
  const brassFront = metal({ color: "#c99c4e", finish: "x", front: true });
  const turnedFront = metal({ color: "#cfa155", finish: "turn", gain: 0.8, front: true });
  const steelFront = metal({ color: "#a9b0b5", finish: "x", gain: 0.85, front: true });
  const steel = metal({ color: "#a9b0b5", finish: "x", gain: 0.85 });
  const combSteel = metal({ color: "#7d878e", finish: "x", gain: 0.8, rough: 0.42 });
  const steelY = metal({ color: "#a9b0b5", finish: "y" });
  const blued = metal({ color: "#46586f", finish: "turn", gain: 0.95, rough: 0.42 });
  const enamel = new THREE.MeshStandardMaterial({ color: "#8c1a22", roughness: 0.45, metalness: 0 });
  const dark = new THREE.MeshStandardMaterial({ color: "#17100b", roughness: 0.9 });
  const ruby = new THREE.MeshStandardMaterial({ color: "#a01226", roughness: 0.12, emissive: "#3a0208" });

  // the engraved rings around the cylinder, one per tooth
  {
    const f = abs(fract(positionLocal.y.div(PITCH).add(0.5)).sub(0.5));
    const ring = smoothstep(float(0.0), float(0.07), f).mul(0.3).add(0.7);
    brassLathe.colorNode = brassLathe.colorNode.mul(ring);
    brassLathe.emissiveNode = brassLathe.emissiveNode.mul(ring);
  }

  const walnut = new THREE.MeshStandardNodeMaterial({ roughness: 0.42, metalness: 0 });
  {
    const pl = positionLocal;
    const across = pl.y.add(pl.z);
    const side = abs(pl.x).greaterThan(248).and(abs(pl.y).lessThan(98));
    const p = select(side, vec2(pl.y, pl.x.add(pl.z)), vec2(pl.x, across));
    const n1 = mx_noise_float(vec3(p.x.mul(0.0045), p.y.mul(0.022), 2.3));
    const n2 = mx_noise_float(vec3(p.x.mul(0.016), p.y.mul(0.14), 7.1));
    const rings = sin(p.y.mul(0.21).add(n1.mul(10)).add(n2.mul(1.6))).mul(0.5).add(0.5);
    const pore = texture(brushTex, vec2(p.x.div(480), p.y.div(200))).x;
    walnut.colorNode = mix(lin("#33190d"), lin("#84502f"), clamp(rings.mul(0.5).add(pore.mul(0.7)).add(n2.mul(0.25)).sub(0.12), 0, 1));
    const n = normalize(normalWorld.add(vec3(0, pore.sub(0.5).mul(0.05), 0)));
    const ray = normalize(positionWorld.sub(vec3(0, -110, 1002)));
    walnut.emissiveNode = glints(reflect(ray, n), 0.16).mul(vec3(0.075, 0.068, 0.06));
  }

  // ───────── building helpers
  const add = (mesh, parent = mech, cast = true) => {
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const rrect = (x0, y0, x1, y1, r, S = THREE.Shape) => {
    const s = new S();
    s.moveTo(x0 + r, y0);
    s.lineTo(x1 - r, y0); s.quadraticCurveTo(x1, y0, x1, y0 + r);
    s.lineTo(x1, y1 - r); s.quadraticCurveTo(x1, y1, x1 - r, y1);
    s.lineTo(x0 + r, y1); s.quadraticCurveTo(x0, y1, x0, y1 - r);
    s.lineTo(x0, y0 + r); s.quadraticCurveTo(x0, y0, x0 + r, y0);
    return s;
  };
  const circle = (r, S = THREE.Shape, x = 0, y = 0) => { const s = new S(); s.absarc(x, y, r, 0, TAU, false); return s; };
  // an extruded piece whose top lies at z = top
  const slab = (shape, depth, top, mat, { parent = mech, x = 0, y = 0, bevel = 1.2, seg = 24, cast = true } = {}) => {
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: depth - bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: seg,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, top - depth);
    return add(mesh, parent, cast);
  };
  const gearShape = (r, teeth, h = 5) => {
    const s = new THREE.Shape();
    for (let i = 0; i < teeth; i++) {
      const a = (i / teeth) * TAU, w = TAU / teeth;
      for (const [da, rr] of [[-0.3, r - h / 2], [-0.15, r + h / 2], [0.15, r + h / 2], [0.3, r - h / 2]]) {
        const x = Math.cos(a + da * w) * rr, y = Math.sin(a + da * w) * rr;
        if (i === 0 && da === -0.3) s.moveTo(x, y); else s.lineTo(x, y);
      }
    }
    s.closePath();
    return s;
  };
  const spokes = (shape, n, r0, r1, bar) => {
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * TAU, a1 = ((i + 1) / n) * TAU, h = new THREE.Path();
      const o = bar / r1, k = bar / r0;
      h.absarc(0, 0, r1, a0 + o, a1 - o, false);
      h.absarc(0, 0, r0, a1 - k, a0 + k, true);
      h.closePath();
      shape.holes.push(h);
    }
    return shape;
  };
  const rod = (r, len, mat, axis, x, y, z, parent = mech) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 28), mat);
    if (axis === "x") m.rotation.z = Math.PI / 2;
    if (axis === "z") m.rotation.x = Math.PI / 2;
    m.position.set(x, y, z);
    return add(m, parent);
  };
  const between = (a, b, r, mat) => {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 16), mat);
    m.position.copy(A).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    return add(m, main);
  };
  const jewel = (x, y, z, r = 4.4) => {
    slab(circle(r + 2.6), 3, z, brassTurned, { x, y, bevel: 0.7 });
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 12), ruby);
    m.scale.z = 0.45;
    m.position.set(x, y, z);
    add(m, mech, false);
  };
  const screws = [];
  const screw = (x, y, z, r, a = kit.rand(0, Math.PI)) => screws.push({ x, y, z, r, a });

  // ───────── light, from the upper left in front
  const hemi = new THREE.HemisphereLight("#e6eaee", "#4a3220", 0.8);
  hemi.position.set(0, -300, 700);
  main.add(hemi);
  const key = new THREE.DirectionalLight("#fff0d8", 2.4);
  key.position.set(-420, -620, 900);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -500, right: 500, top: 420, bottom: -420, near: 300, far: 2200 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 1;
  key.shadow.radius = 4;
  main.add(key);
  const fill = new THREE.DirectionalLight("#9fbbe0", 0.5);
  fill.position.set(520, -260, 480);
  main.add(fill);
  // a warm light out of the movement, only in the big moments
  const glow = new THREE.PointLight("#ffb25e", 0, 0, 0);
  glow.position.set(0, -10, 190);
  main.add(glow);
  const warmA = new THREE.Color("#fff0d8"), warmB = new THREE.Color("#ffd9a6");

  // ───────── the box: walnut and felt
  const feltTex = kit.canvas(512, 512, (g, w, h) => {
    g.fillStyle = "#2f6b53";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      const x = kit.rand(0, w), y = kit.rand(0, h), a = kit.rand(0, TAU), l = kit.rand(2, 9);
      g.strokeStyle = kit.pick(["rgba(16,46,34,.35)", "rgba(92,150,120,.28)", "rgba(44,100,77,.5)", "rgba(150,190,160,.14)"]);
      g.lineWidth = kit.rand(0.5, 1.3);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      g.stroke();
    }
  });
  feltTex.wrapS = feltTex.wrapT = THREE.RepeatWrapping;
  feltTex.repeat.set(2.8, 1);
  const feltMat = new THREE.MeshStandardMaterial({ map: feltTex, roughness: 1 });
  const felt = new THREE.Mesh(new THREE.PlaneGeometry(500, 194), feltMat);
  felt.position.set(0, 3, 69);
  add(felt, main, false);

  {
    const body = rrect(-BOX.w, BOX.y0, BOX.w, BOX.y1, 9);
    body.holes.push(rrect(-248, -92, 248, 98, 6, THREE.Path));
    slab(body, BOX.h, BOX.h, walnut, { parent: main, bevel: 3 });
    const foot = rrect(-BOX.w - 8, BOX.y0 - 6, BOX.w + 8, BOX.y1 + 4, 11);
    slab(foot, 13, 13, walnut, { parent: main, bevel: 3 });
    // a brass line let into the front
    const line = new THREE.Mesh(new THREE.BoxGeometry(504, 1, 1.8), brassFront);
    line.position.set(0, BOX.y0 - 0.2, 107);
    add(line, main, false);
  }

  // ───────── the lid, tipped back, with its lining and the tune card
  const lid = new THREE.Group();
  lid.position.set(0, BOX.y1, BOX.h);
  lid.rotation.x = Math.PI / 2 - LID.lean;
  main.add(lid);
  const lidPoint = (x, y, z) => [
    x,
    BOX.y1 + y * Math.sin(LID.lean) - z * Math.cos(LID.lean),
    BOX.h + y * Math.cos(LID.lean) + z * Math.sin(LID.lean),
  ];
  const CARD = { w: 452, h: 122, y: 89 };
  {
    const rim = rrect(-BOX.w, 0, BOX.w, LID.h, 18);
    rim.holes.push(rrect(-248, 14, 248, LID.h - 14, 9, THREE.Path));
    slab(rim, LID.depth, 0, walnut, { parent: lid, bevel: 3 });
    slab(rrect(-BOX.w + 1, 1, BOX.w - 1, LID.h - 1, 17), 7, -LID.depth + 6, walnut, { parent: lid, bevel: 1 });
    const lining = new THREE.Mesh(new THREE.PlaneGeometry(500, LID.h - 24), feltMat);
    lining.position.set(0, LID.h / 2, -17);
    add(lining, lid, false);

    const cardTex = kit.canvas(CARD.w * 3, CARD.h * 3, (g, w, h) => {
      g.fillStyle = "#f1e7cd";
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) {
        g.fillStyle = kit.pick(["rgba(150,115,60,.06)", "rgba(255,255,255,.16)", "rgba(120,90,50,.05)"]);
        g.fillRect(kit.rand(0, w), kit.rand(0, h), kit.rand(6, 60), kit.rand(0.8, 2));
      }
      g.strokeStyle = "#8c1a22";
      g.lineWidth = 5;
      g.strokeRect(15, 15, w - 30, h - 30);
      g.lineWidth = 1.8;
      g.strokeRect(25, 25, w - 50, h - 50);
      g.fillStyle = "#17382c";
      for (const x of [25, w - 25]) for (const y of [25, h - 25]) {
        g.beginPath(); g.arc(x, y, 9, 0, TAU); g.fill();
      }
      // a small printed comb of thirty-two teeth
      const x0 = song.hasCover ? 392 : w / 2 - 31 * 4.5;
      g.fillStyle = "#a57b35";
      g.fillRect(x0 - 5, 288, 31 * 9 + 13, 6);
      for (let i = 0; i < TEETH; i++) g.fillRect(x0 + i * 9 - 1, 294, 4, 32 - i * 0.7);
    });
    cardTex.anisotropy = 4;
    const card = new THREE.Mesh(new THREE.PlaneGeometry(CARD.w, CARD.h), new THREE.MeshStandardMaterial({ map: cardTex, roughness: 0.9 }));
    card.position.set(0, CARD.y, -14);
    add(card, lid);
    if (song.hasCover) {
      const pic = new THREE.Mesh(new THREE.PlaneGeometry(94, 94), new THREE.MeshStandardMaterial({ map: kit.cover, roughness: 0.7 }));
      pic.position.set(-164, CARD.y, -13);
      add(pic, lid);
    }
    for (const x of [-150, 150]) {
      rod(4, 44, brass, "x", x, BOX.y1 + 1, BOX.h + 2, main);
      rod(4.8, 12, steel, "x", x, BOX.y1 + 1, BOX.h + 2, main);
    }
    for (const s of [-1, 1]) {
      between([s * 255, 34, BOX.h], lidPoint(s * 255, 96, 1), 1.9, brass);
      for (const at of [[s * 255, 34, BOX.h + 1], lidPoint(s * 255, 96, 1)]) {
        const knob = new THREE.Mesh(new THREE.SphereGeometry(4.2, 18, 12), brass);
        knob.position.set(...at);
        add(knob, main);
      }
    }
  }
  const print = (str, opt, y) => {
    if (!str) return;
    const t = kit.text(main, str, opt), room = song.hasCover ? 298 : 400;
    const sc = Math.min(1, room / Math.max(1, t.w));
    t.scale.set(sc, sc * 1.14, 1);
    t.rotation.x = Math.PI / 2 - LID.lean;
    t.position.set(...lidPoint(song.hasCover ? -96 + (t.w * sc) / 2 : 0, y, -12.5));
  };
  print(song.title, { font: "mincho", weight: 700, size: 33, spacing: 0.08, color: "#2b1a10" }, 109);
  print(song.artist, { font: "mincho", weight: 700, size: 18, spacing: 0.12, color: "#8c1a22" }, 75);

  // ───────── bedplate, bearings
  slab(rrect(-226, -30, 414, 224, 18), 14, 0, brassPlate, { bevel: 2 });
  for (const [x, y] of [[-210, 208], [-208, -16], [296, 208], [402, 211], [402, -18], [296, -18]]) screw(x, y, 0, 7);
  for (const x of [-212, 281]) {
    slab(rrect(x - 8, 14, x + 8, 96, 5), 64, 64, brass, { bevel: 1.6 });
    screw(x, 27, 64, 5);
    screw(x, 83, 64, 5);
  }
  rod(6, 508, steel, "x", 35, CYL.y, CYL.z);

  // ───────── the cylinder and its pins
  const drum = new THREE.Group();
  drum.position.set(CYL.x, CYL.y, CYL.z);
  mech.add(drum);
  {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(CYL.r, CYL.r, CYL.len, 128, 1), brassLathe);
    body.rotation.z = Math.PI / 2;
    add(body, drum);
    const gear = new THREE.ExtrudeGeometry(gearShape(CYL.r + 6, 44, 6), { depth: 8, bevelEnabled: true, bevelSize: 0.6, bevelThickness: 0.6, bevelSegments: 1 });
    const g = new THREE.Mesh(gear, brass);
    g.rotation.y = Math.PI / 2;
    g.position.x = -CYL.len / 2 - 9;
    add(g, drum);
    const lip = new THREE.Mesh(new THREE.CylinderGeometry(CYL.r + 2.5, CYL.r + 2.5, 4, 96), steel);
    lip.rotation.z = Math.PI / 2;
    lip.position.x = CYL.len / 2;
    add(lip, drum);
  }

  // kind 0 = beat, 1 = a sung character, 2 = the start of a line
  const pins = [];
  const pin = (t, k, kind) => pins.push({ t, k: Math.round(kit.clamp(k, 0, TEETH - 1)), kind });
  const h = (a, b = 0) => kit.hash(a * 7.13 + b * 101.7 + 3.1);
  for (let n = 0, end = Math.min(14000, dur / (spb / 4)); n < end; n++) {
    const t = n * spb / 4, d = 0.85 + energyAt(t) * 0.5 + peakAt(t) * 0.7, q = n % 4;
    if (q === 0) {
      const root = 1 + h(Math.floor(n / 16), 1) * 5;
      pin(t, root + (h(n, 2) < 0.5 ? 0 : 4), 0);
      if (n % 16 === 0) { pin(t, root + 7, 0); pin(t, root + 11, 0); }
      if (h(n, 3) < d * 0.7) pin(t, 9 + h(n, 4) * 12, 0);
      if (h(n, 13) < d * 0.5) pin(t, 18 + h(n, 14) * 13, 0);
    } else if (q === 2) {
      if (h(n, 5) < d * 0.75) pin(t, 8 + h(n, 6) * 14, 0);
      if (h(n, 7) < d * 0.3) pin(t, 20 + h(n, 8) * 11, 0);
    } else {
      if (h(n, 9) < d * 0.55) pin(t, 13 + h(n, 10) * 18, 0);
      if (h(n, 15) < d * 0.25) pin(t, 2 + h(n, 16) * 12, 0);
    }
  }
  lines.forEach((ln, i) => {
    let k = 15 + h(i, 11) * 9;
    const letters = [...(ln.text || "")];
    const chars = ln.chars?.length ? ln.chars
      : letters.map((c, j) => ({ c, start: ln.start + ((ln.end - ln.start) * j) / letters.length }));
    let first = true, last = -9;
    chars.forEach((ch, j) => {
      if (!ch.c?.trim() || ch.start - last < 0.09) return;
      last = ch.start;
      pin(ch.start, k, first ? 2 : 1);
      if (first) { pin(ch.start, k - 5, 2); pin(ch.start, k - 9, 2); }
      first = false;
      k = kit.clamp(k + (h(i * 50 + j, 12) - 0.5) * 9, 10, 31);
    });
  });
  pins.sort((a, b) => a.t - b.t);

  const OMEGA = kit.clamp(TAU / (16 * spb), 0.3, 0.8);
  const MAXP = 600;
  const pinMat = new THREE.MeshStandardMaterial({ color: "#ffffff", metalness: 0.35, roughness: 0.25 });
  const pinMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(2.3, 3, 10, 10), pinMat, MAXP);
  pinMesh.frustumCulled = false;
  const pinColors = [new THREE.Color("#f3e2b4"), new THREE.Color("#ffffff"), new THREE.Color("#a81f2a")];
  const O = new THREE.Object3D();
  for (let i = 0; i < MAXP; i++) pinMesh.setColorAt(i, pinColors[0]);
  add(pinMesh);

  // ───────── the comb
  {
    const s = new THREE.Shape();
    s.moveTo(-186, rootY(-186)); s.lineTo(260, rootY(260)); s.lineTo(260, 218); s.lineTo(256, 222); s.lineTo(-182, 222); s.lineTo(-186, 218);
    s.closePath();
    slab(s, 9, 57, combSteel, { bevel: 1.2 });
    slab(rrect(-180, 186, 254, 220, 3), 48, 48, brass, { bevel: 1 });
    for (const [x, y] of [[-140, 204], [37, 199], [214, 193]]) {
      slab(circle(14), 3, 60, brassTurned, { x, y, bevel: 0.8 });
      screw(x, y, 60, 10.5);
    }
  }
  const toothGeo = new THREE.BoxGeometry(10.8, 1, 5, 1, 8, 1);
  toothGeo.translate(0, -0.5, 0);
  {
    const a = toothGeo.attributes.position;
    for (let i = 0; i < a.count; i++) {
      const y = -a.getY(i);
      a.setX(i, a.getX(i) * (1 - 0.34 * kit.clamp((y - 0.72) / 0.28)));
    }
  }
  const glowAttr = new THREE.InstancedBufferAttribute(new Float32Array(TEETH), 1);
  glowAttr.setUsage(THREE.DynamicDrawUsage);
  toothGeo.setAttribute("aGlow", glowAttr);
  const toothMat = metal({ color: "#747f88", finish: "y", gain: 0.85, rough: 0.36 });
  {
    const tip = smoothstep(float(0.05), float(1), positionGeometry.y.negate());
    toothMat.emissiveNode = toothMat.emissiveNode.add(vec3(1.0, 0.72, 0.38).mul(attribute("aGlow", "float")).mul(tip.mul(0.85).add(0.1)));
  }
  const comb = new THREE.InstancedMesh(toothGeo, toothMat, TEETH);
  comb.frustumCulled = false;
  add(comb);
  const ages = new Float32Array(TEETH), rise = new Float32Array(TEETH);

  // ───────── the spring barrel: it runs down with the song
  const barrel = new THREE.Group();
  barrel.position.set(BARREL.x, BARREL.y, 0);
  mech.add(barrel);
  slab(circle(60), 30, -8, brass, { parent: barrel });
  const barrelGear = slab(gearShape(91, 73, 6), 14, 10, brassTurned, { parent: barrel, bevel: 0.8 });
  {
    const wall = circle(84);
    wall.holes.push(circle(66, THREE.Path));
    slab(wall, 40, 48, brassTurned, { parent: barrel, bevel: 1.8, seg: 64 });
    slab(circle(66), 4, 14, blued, { parent: barrel, bevel: 0, seg: 48 });
    slab(circle(12), 34, 46, steelY, { parent: barrel, bevel: 1.5 });
  }
  {
    const N = 60, ticks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1.6), dark, N);
    for (let i = 0; i < N; i++) {
      const a = Math.PI / 2 - (i / N) * TAU, long = i % 5 === 0;
      O.position.set(Math.cos(a) * 75, Math.sin(a) * 75, 48.2);
      O.rotation.set(0, 0, a);
      O.scale.set(long ? 14 : 9, long ? 4 : 2.4, 1);
      O.updateMatrix();
      ticks.setMatrixAt(i, O.matrix);
    }
    add(ticks, barrel, false);
  }
  const hand = new THREE.Group();
  hand.position.z = 56;
  barrel.add(hand);
  {
    const s = new THREE.Shape();
    s.moveTo(-3.2, -16); s.lineTo(3.2, -16); s.lineTo(1.6, 60); s.lineTo(-1.6, 60);
    s.closePath();
    slab(s, 2.4, 0, blued, { parent: hand, bevel: 0.5 });
    const t = new THREE.Shape();
    t.moveTo(-5, 58); t.lineTo(5, 58); t.lineTo(0, 80);
    t.closePath();
    slab(t, 3, 0.6, enamel, { parent: hand, bevel: 0.6 });
    slab(circle(7.5), 4, 1.5, brassTurned, { parent: hand, bevel: 1 });
  }

  // the mainspring: wound tight at the start, resting against the wall at the end
  const SN = 420;
  const spring = new THREE.BufferGeometry();
  const sPos = new Float32Array(SN * 12), sNor = new Float32Array(SN * 12), sIdx = [];
  for (let i = 0; i < SN - 1; i++) for (let j = 0; j < 3; j++) {
    const a = i * 4 + j, b = a + 4;
    sIdx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  spring.setAttribute("position", new THREE.BufferAttribute(sPos, 3));
  spring.setAttribute("normal", new THREE.BufferAttribute(sNor, 3));
  spring.setIndex(sIdx);
  const springMat = metal({ color: "#8794a6", finish: "turn", gain: 1.1, rough: 0.28 });
  springMat.side = THREE.DoubleSide;
  const springMesh = new THREE.Mesh(spring, springMat);
  springMesh.frustumCulled = false;
  add(springMesh, barrel);
  const section = [[-1.1, 18, -1, 0], [-0.8, 37, -0.5, 0.86], [0.8, 37, 0.5, 0.86], [1.1, 18, 1, 0]];
  function windSpring(p) {
    const e = kit.lerp(2.5, 0.55, p), turns = kit.lerp(9, 6, p);
    for (let i = 0; i < SN; i++) {
      const u = i / (SN - 1), r = 14 + 50 * Math.pow(u, e), a = 2.2 - (1 - u) * turns * TAU;
      const cx = Math.cos(a), cy = Math.sin(a);
      for (let j = 0; j < 4; j++) {
        const [dr, z, nr, nz] = section[j], o = (i * 4 + j) * 3;
        sPos[o] = cx * (r + dr); sPos[o + 1] = cy * (r + dr); sPos[o + 2] = z;
        sNor[o] = cx * nr; sNor[o + 1] = cy * nr; sNor[o + 2] = nz;
      }
    }
    spring.attributes.position.needsUpdate = true;
    spring.attributes.normal.needsUpdate = true;
  }
  windSpring(0);

  // ───────── gear train and air brake
  const G1 = { x: 362, y: 125, r: 50, n: 40 }, G2 = { x: 380, y: 47, r: 30, n: 24 }, G3 = { x: 363.5, y: 8, r: 12.5, n: 10 };
  const wheel = (g, holes) => {
    const s = gearShape(g.r, g.n, 5);
    if (holes) spokes(s, holes, g.r * 0.32, g.r * 0.76, 3);
    rod(4, 26, steel, "z", g.x, g.y, 12);
    return slab(s, 6, 20, brassTurned, { x: g.x, y: g.y, bevel: 0.7 });
  };
  const w1 = wheel(G1, 5), w2 = wheel(G2, 4), w3 = wheel(G3, 0);
  const meshWith = (A, a, b) => {
    const phi = Math.atan2(b.y - a.y, b.x - a.x);
    return phi + Math.PI - Math.PI / b.n + ((phi - A) * a.n) / b.n;
  };
  jewel(G1.x, G1.y, 27);
  slab(rrect(369, 37, 416, 57, 9), 7, 36, brass, { bevel: 1.3 });
  slab(rrect(400, 38, 415, 56, 4), 30, 30, brass);
  jewel(G2.x, G2.y, 38, 3.6);
  screw(406, 47, 36, 6);
  const fan = new THREE.Group();
  fan.position.set(G3.x, G3.y, 48);
  mech.add(fan);
  for (const side of [-1, 1]) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(25, 15, 1.4), brass);
    blade.position.x = side * 21;
    blade.rotation.x = side * 0.55;
    add(blade, fan);
  }
  rod(2.4, 24, steel, "x", 0, 0, 0, fan);
  rod(5.5, 12, brassTurned, "z", 0, 0, 0, fan);
  rod(2.6, 44, steel, "z", G3.x, G3.y, 34);

  // ───────── the crank on the right side
  const crank = new THREE.Group();
  crank.position.set(0, -10, 66);
  main.add(crank);
  {
    rod(13, 5, brass, "x", 264, -10, 66, main);
    rod(4.5, 38, steel, "x", 277, 0, 0, crank);
    rod(9, 11, brass, "x", 292, 0, 0, crank);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(6, 11, 52), brass);
    arm.position.set(292, 0, 26);
    add(arm, crank);
    rod(7.5, 8, brass, "x", 292, 0, 52, crank);
    const outline = [[0.01, 0], [6, 0], [8.5, 5], [6.5, 13], [9.5, 27], [8, 36], [4, 40], [0.01, 41]];
    const knob = new THREE.Mesh(new THREE.LatheGeometry(outline.map(([r, y]) => new THREE.Vector2(r, y)), 28), enamel);
    knob.rotation.z = -Math.PI / 2;
    knob.position.set(297, 0, 52);
    add(knob, crank);
  }

  // ───────── the paper strip in front of the box
  const TILE = 512;
  const stripTex = kit.canvas(TILE * 3, STRIP.h * 3, (g, w, hh) => {
    const gr = g.createLinearGradient(0, 0, 0, hh);
    gr.addColorStop(0, "#ebdfc0"); gr.addColorStop(0.18, "#f6edd6"); gr.addColorStop(0.8, "#f3e9cf"); gr.addColorStop(1, "#e2d4b0");
    g.fillStyle = gr;
    g.fillRect(0, 0, w, hh);
    for (let i = 0; i < 500; i++) {
      g.fillStyle = kit.pick(["rgba(150,115,60,.05)", "rgba(255,255,255,.12)", "rgba(120,90,50,.04)"]);
      g.fillRect(kit.rand(0, w), kit.rand(0, hh), kit.rand(20, 200), kit.rand(0.6, 2));
    }
    g.fillStyle = "rgba(140,26,34,.4)";
    g.fillRect(0, 25, w, 1.6);
    g.fillRect(0, hh - 26.6, w, 1.6);
    const hole = (x, y, r, l = 0) => {
      const cap = (c, rr, dy) => {
        g.strokeStyle = c; g.lineWidth = rr * 2; g.lineCap = "round";
        g.beginPath(); g.moveTo(x, y + dy); g.lineTo(x + l + 0.01, y + dy); g.stroke();
      };
      cap("rgba(255,252,238,.95)", r + 1.4, 1.2);
      cap("#22392e", r, 0);
    };
    for (let i = 0; i < 24; i++) { hole(i * 64 + 32, 13, 5.2); hole(i * 64 + 32, hh - 13, 5.2); }
    if (!lines.length) {
      let row = 4;
      for (let i = 0; i < 30; i++) {
        row = kit.clamp(row + Math.round((kit.hash(i + 5) - 0.5) * 5), 0, 8);
        hole(24 + i * 50, 44 + row * 11.5, 5, kit.hash(i + 90) < 0.35 ? 26 : 0);
      }
    }
  });
  stripTex.wrapS = THREE.RepeatWrapping;
  stripTex.anisotropy = 4;

  const strip = new THREE.Group();
  strip.position.set(0, STRIP.y, STRIP.z);
  strip.rotation.x = STRIP.tilt;
  main.add(strip);
  // flat in the middle; both ends roll up towards the viewer, the inner turns sliding out a little
  const CN = 72, TURN = 2.2 * TAU, COLS = 2 * (CN + 1);
  const pPos = new Float32Array(COLS * 6), pNor = new Float32Array(COLS * 6), pUv = new Float32Array(COLS * 4);
  const paper = new THREE.BufferGeometry();
  paper.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
  paper.setAttribute("normal", new THREE.BufferAttribute(pNor, 3));
  paper.setAttribute("uv", new THREE.BufferAttribute(pUv, 2));
  {
    const idx = [];
    for (let i = 0; i < COLS - 1; i++) { const a = i * 2, b = a + 2; idx.push(a, b, b + 1, a, b + 1, a + 1); }
    paper.setIndex(idx);
  }
  function rollEnd(side, R) {
    let s = STRIP.flat;
    for (let j = 0; j <= CN; j++) {
      const a = (TURN * j) / CN, r = R * (1 - (0.5 * j) / CN);
      if (j) s += (r * TURN) / CN;
      const col = side < 0 ? CN - j : CN + 1 + j;
      for (let w = 0; w < 2; w++) {
        const v = col * 2 + w, o = v * 3;
        pPos[o] = side * (STRIP.flat + r * Math.sin(a));
        pPos[o + 1] = (w ? 0.5 : -0.5) * STRIP.h + a * 1.3;
        pPos[o + 2] = R - r * Math.cos(a);
        pNor[o] = -side * Math.sin(a); pNor[o + 1] = 0; pNor[o + 2] = Math.cos(a);
        pUv[v * 2] = (side * s) / TILE; pUv[v * 2 + 1] = w;
      }
    }
  }
  function rollPaper(left, right) {
    rollEnd(-1, left);
    rollEnd(1, right);
    paper.attributes.position.needsUpdate = true;
    paper.attributes.normal.needsUpdate = true;
    paper.attributes.uv.needsUpdate = true;
  }
  rollPaper(13, 25);
  {
    const mesh = new THREE.Mesh(paper, new THREE.MeshStandardMaterial({ map: stripTex, roughness: 0.75, side: THREE.DoubleSide }));
    mesh.frustumCulled = false;
    add(mesh, strip);
  }
  const rollers = [];
  for (const x of [-246, 246]) {
    rollers.push(rod(7, 74, brassLathe, "y", x, 0, -8.5, strip));
    for (const y of [-35, 35]) rod(8.5, 5, steel, "y", x, y, -8.5, strip);
    rod(3.4, 24, brass, "y", x, -121, 54, main);
    rod(8, 3, brass, "y", x, -113, 54, main);
  }

  // where the strip stands at any time, so that each line is in front of the box while it is sung
  const VIEW = 640, SIZE = 36;
  const widths = lines.map((l) => {
    const w = [...(l.text || "")].reduce((s, c) => s + (c.charCodeAt(0) > 0x2e7f ? 1.06 : 0.58), 0) * SIZE;
    return w * kit.clamp(VIEW / Math.max(1, w), 0.76, 1);
  });
  // in the big moments the paper runs further while a line is sung
  const reachOf = lines.map((l) => 30 + 60 * peakAt(l.start + 1));
  const drift = (i) => (widths[i] < VIEW ? Math.min(reachOf[i], (VIEW + 20 - widths[i]) / 2) : (widths[i] - VIEW) / 2);
  const LONG = 6, spots = [];
  lines.forEach((l, i) => {
    if (!i) { spots.push(0); return; }
    const wide = Math.max(widths[i], widths[i - 1]) / 2 + Math.max(drift(i), drift(i - 1));
    spots.push(spots[i - 1] + 395 + wide + 260 * peakAt(l.start) + (l.start - lines[i - 1].end > LONG ? 760 : 0));
  });
  const glide = (a, b, x) => kit.lerp(a, b, kit.ease.inOut(kit.clamp(x)));
  function scrollAt(t) {
    if (!lines.length) return t * 46 + boostAt(t) * 60;
    let i = -1;
    while (i + 1 < lines.length && lines[i + 1].start <= t) i++;
    if (i < 0) {
      const enter = lines[0].start - 1, blank = -400 - widths[0] / 2;
      return t < enter ? blank - (enter - t) * 8 : glide(blank, -drift(0), t - enter);
    }
    const L = lines[i], N = lines[i + 1], a = drift(i), X = spots[i];
    const run = (x) => X - a + 2 * a * kit.clamp((x - L.start) / Math.max(0.1, L.end - L.start)) + Math.max(0, x - L.end) * 8;
    if (!N || N.start - L.end > LONG) {
      const off = L.end + 2.4;
      if (t < off) return run(t);
      const enter = N ? N.start - 1 : Infinity, v = N ? Math.min(8, 200 / (enter - off)) : 8;
      const parked = (x) => glide(run(off), X + 400 + widths[i] / 2, (x - off) / 1.4) + Math.max(0, x - off - 1.4) * v;
      return t < enter ? parked(t) : glide(parked(enter), spots[i + 1] - drift(i + 1), t - enter);
    }
    const go = Math.max(L.start, Math.min(L.end, N.start - 0.45), N.start - 1);
    return t < go ? run(t) : glide(run(go), spots[i + 1] - drift(i + 1), (t - go) / Math.max(0.05, N.start - go));
  }
  let scroll = 0;

  // stretches of strip without words carry a punched melody instead
  const blanks = [];
  lines.forEach((l, i) => {
    if (!i) blanks.push([-Infinity, -400]);
    const next = lines[i + 1];
    if (!next) blanks.push([spots[i] + 410, Infinity]);
    else if (next.start - l.end > LONG) blanks.push([spots[i] + 410, spots[i + 1] - 410]);
  });
  const STEP = 19, HOLES = 40;
  const punched = new THREE.InstancedMesh(new THREE.CircleGeometry(2.7, 20), new THREE.MeshStandardMaterial({ color: "#1f3a2e", roughness: 1 }), HOLES);
  punched.frustumCulled = false;
  add(punched, strip, false);
  function punch() {
    const j0 = Math.ceil((scroll - 345) / STEP);
    for (let q = 0; q < HOLES; q++) {
      const j = j0 + q, X = j * STEP, x = X - scroll;
      const on = x < 345 && kit.hash(j + 4000) < 0.82 && blanks.some(([a, b]) => X > a && X < b);
      const row = Math.round(Math.sin(j * 0.43) * 2.2 + Math.sin(j * 1.27 + 1) * 1.6);
      O.position.set(x, row * 4.2, 0.7);
      O.rotation.set(0, 0, 0);
      O.scale.setScalar(on ? 1 : 0);
      O.updateMatrix();
      punched.setMatrixAt(q, O.matrix);
    }
    punched.instanceMatrix.needsUpdate = true;
  }

  kit.lyrics(main, {
    font: "mincho", weight: 700, size: SIZE, spacing: 0.05, max: 6000,
    color: "#2b1a10", sungColor: "#980f1d", lead: 1, tail: 0.9, hold: 3.4,
    place(text, line) {
      const sc = kit.clamp(VIEW / Math.max(1, text.w), 0.76, 1);
      text.scale.setScalar(sc);
      text.rotation.x = STRIP.tilt;
      widths[line.i] = text.w * sc;
      text.position.set(spots[line.i] - scroll, STRIP.y - Math.sin(STRIP.tilt), STRIP.z + Math.cos(STRIP.tilt));
    },
  }, (c, s) => {
    const x = spots[s.line.i] - scroll;
    if (s.i === 0) s.text.position.x = x;
    const at = Math.abs(x + c.home.x * s.text.scale.x);
    c.x = 0;
    c.y = Math.sin(Math.PI * s.sung) * 1.6;
    c.rot = 0;
    c.scale = 1;
    c.alpha = kit.clamp((350 - at) / 20) * (1 - s.leave ** 4);
  });

  // ───────── on the front of the box: clock plate, lock, button (local y = up, local z = towards the viewer)
  const front = new THREE.Group();
  front.position.set(0, BOX.y0, 0);
  front.rotation.x = Math.PI / 2;
  main.add(front);
  const PLATE = { x0: -232, x1: -104, y0: 53, y1: 91 };
  slab(rrect(PLATE.x0, PLATE.y0, PLATE.x1, PLATE.y1, 6), 5, 4, brassFront, { parent: front, bevel: 1.2 });
  const clock = [["#fff0c4", 0.7, -0.9, 0.55], ["#24140a", 0, 0, 1]].map(([color, dx, dy, alpha]) => {
    const t = kit.text(main, "0:00", { font: "didot", weight: 600, size: 23, spacing: 0.04, color });
    t.alpha = alpha;
    t.rotation.x = Math.PI / 2;
    t.position.set((PLATE.x0 + PLATE.x1) / 2 + dx, BOX.y0 - 4.6, 72 + dy);
    return t;
  });
  let clockText = "";

  slab(circle(13), 4, 3, turnedFront, { parent: front, x: 0, y: 76, bevel: 1.2, seg: 40 });
  slab(circle(3.4), 1, 3.6, dark, { parent: front, x: 0, y: 79, bevel: 0, cast: false });
  slab(rrect(-1.5, 69, 1.5, 79, 0.6), 1, 3.6, dark, { parent: front, bevel: 0, cast: false });

  slab(circle(31), 5, 2.5, steelFront, { parent: front, x: BUTTON.x, y: BUTTON.z, bevel: 1.4, seg: 48 });
  slab(circle(27.5), 1, 3, dark, { parent: front, x: BUTTON.x, y: BUTTON.z, bevel: 0, seg: 48, cast: false });
  const button = new THREE.Group();
  button.position.set(BUTTON.x, BUTTON.z, 12);
  front.add(button);
  slab(gearShape(25, 60, 1.8), 12, 0, brassFront, { parent: button, bevel: 0.8 });
  slab(circle(22.5), 4, 2, turnedFront, { parent: button, bevel: 1.6, seg: 48 });
  const tri = new THREE.Shape();
  tri.moveTo(-7.5, 12.5); tri.lineTo(-7.5, -12.5); tri.lineTo(12.5, 0); tri.closePath();
  const signPlay = slab(tri, 2, 3, enamel, { parent: button, bevel: 0.5, cast: false });
  const signPause = new THREE.Group();
  button.add(signPause);
  for (const x of [-9.5, 3]) slab(rrect(x, -12, x + 6.5, 12, 1), 2, 3, enamel, { parent: signPause, bevel: 0.5, cast: false });

  // ───────── the progress scale let into the front rim, with a slider
  slab(rrect(-RAIL.x - 9, RAIL.y - 5.5, RAIL.x + 9, RAIL.y + 5.5, 5), 4, RAIL.z, brass, { parent: main, bevel: 0.8 });
  {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(RAIL.x * 2 + 4, 4, 0.8), dark);
    slot.position.set(0, RAIL.y, RAIL.z + 0.1);
    add(slot, main, false);
    const N = 41, ticks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 0.8), dark, N);
    for (let i = 0; i < N; i++) {
      O.position.set(-RAIL.x + (i / (N - 1)) * RAIL.x * 2, RAIL.y + 3.4, RAIL.z + 0.1);
      O.rotation.set(0, 0, 0);
      O.scale.set(i % 5 ? 0.9 : 1.8, 2.6, 1);
      O.updateMatrix();
      ticks.setMatrixAt(i, O.matrix);
    }
    add(ticks, main, false);
  }
  const doneMat = new THREE.MeshStandardMaterial({ color: "#c01826", roughness: 0.4, emissive: "#4a0208" });
  const done = new THREE.Mesh(new THREE.BoxGeometry(1, 4, 1.6), doneMat);
  add(done, main, false);
  const slider = new THREE.Group();
  main.add(slider);
  slab(rrect(-6, -8.5, 6, 8.5, 2.5), 9, 9, brass, { parent: slider, bevel: 1.4 });
  slab(rrect(-1.3, -7, 1.3, 7, 0.6), 1.5, 10, enamel, { parent: slider, bevel: 0.2, cast: false });

  // ───────── all screws of the movement at once
  {
    const headGeo = new THREE.CylinderGeometry(0.9, 1, 1, 28);
    headGeo.rotateX(Math.PI / 2);
    const heads = new THREE.InstancedMesh(headGeo, steel, screws.length);
    const slots = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), dark, screws.length);
    screws.forEach((s, i) => {
      const d = 2 + s.r * 0.25;
      O.position.set(s.x, s.y, s.z + d / 2);
      O.rotation.set(0, 0, s.a);
      O.scale.set(s.r, s.r, d);
      O.updateMatrix();
      heads.setMatrixAt(i, O.matrix);
      O.position.z = s.z + d - 0.2;
      O.scale.set(s.r * 1.74, s.r * 0.24, 0.8);
      O.updateMatrix();
      slots.setMatrixAt(i, O.matrix);
    });
    heads.frustumCulled = slots.frustumCulled = false;
    add(heads);
    add(slots, mech, false);
  }

  // ───────── the punched-out dots: thrown up on the beat, they land on the desk on both sides of the box
  const BITS = 340;
  const bitGeo = new THREE.CylinderGeometry(1, 1, 0.14, 18);
  bitGeo.rotateX(Math.PI / 2);
  const bitMesh = new THREE.InstancedMesh(bitGeo, new THREE.MeshStandardMaterial({ roughness: 0.85 }), BITS);
  bitMesh.frustumCulled = false;
  add(bitMesh, main);
  // the point of the desk that is seen at a place of the stage
  const onDesk = (sx, sy) => {
    const y = (sy * (DIST + LOOK_Z * COS) + DIST * LOOK_Z * SIN) / (DIST * COS - sy * SIN);
    return [(sx * (DIST + y * SIN + LOOK_Z * COS)) / DIST, y];
  };
  const bitColors = ["#f3e8cc", "#f3e8cc", "#e3cf9f", "#a81f2a", "#2f6b53", "#d2a558"].map((c) => new THREE.Color(c));
  const bits = [];
  for (let i = 0; i < BITS; i++) {
    const r = (k) => kit.hash(i * 3.71 + k * 57.3 + 11);
    const side = i % 2 ? 1 : -1;
    const [x, y] = onDesk(side * (300 + 152 * r(1)), -212 + 430 * r(2));
    bits.push({
      x, y, x0: side * r(3) * 150, h: 90 + 105 * r(4), T: 1.3 + 1.1 * r(5), size: 4.2 + 3.4 * r(6),
      sx: (r(7) - 0.5) * 26, sy: (r(8) - 0.5) * 26, sway: r(9) * TAU, z: 0.7 + r(10) * 1.6,
      when: (i + r(11)) / BITS, late: r(12) * 0.2, stay: 0.3 + 0.7 * r(13), rank: r(14),
    });
    bitMesh.setColorAt(i, bitColors[Math.floor(r(15) * bitColors.length) % bitColors.length]);
  }
  function throwBits(t, off) {
    let k = null;
    for (const q of peaks) if (t >= q.a - 0.3 && t < q.b + q.rest + 1) k = q;
    bitMesh.visible = !!k;
    if (!k) return;
    for (let i = 0; i < BITS; i++) {
      const b = bits[i];
      const birth = Math.round((k.a + b.when * (k.b - k.a)) / spb) * spb + b.late + off;
      const age = t - birth;
      let size = 0;
      if (age > 0 && b.rank < k.w) {
        const u = Math.min(1, age / b.T), air = 1 - u;
        O.position.set(
          kit.lerp(b.x0, b.x, 1 - Math.pow(air, 1.6)) + Math.sin(age * 5 + b.sway) * 7 * air * u,
          kit.lerp(-9, b.y, u * u),
          kit.lerp(140, b.z, u) + 4 * b.h * u * air,
        );
        O.rotation.set(b.sx * air, b.sy * air, 0);
        const gone = kit.clamp((t - k.b - k.rest * b.stay) / 0.9);
        size = b.size * Math.min(1, age / 0.12) * (1 - kit.ease.smooth(gone));
      }
      O.scale.setScalar(size);
      O.updateMatrix();
      bitMesh.setMatrixAt(i, O.matrix);
    }
    bitMesh.instanceMatrix.needsUpdate = true;
  }

  kit.post({ bloom: [0.08, 0.3, 0.96], grain: 0.06, shadow: 0.5 });

  // ───────── player parts, found through the camera
  const V = new THREE.Vector3();
  const project = (x, y, z) => { V.set(x, y, z).project(cam); return [V.x * 480, V.y * 270]; };
  let placed = "";
  function placeControls() {
    cam.updateMatrixWorld();
    const [bx, by] = project(BUTTON.x, BOX.y0 - 11, BUTTON.z);
    const a = project(-RAIL.x, RAIL.y, RAIL.z), b = project(RAIL.x, RAIL.y, RAIL.z);
    const id = [bx, by, ...a, ...b].map((v) => Math.round(v)).join();
    if (id === placed) return;
    placed = id;
    kit.controls({ play: { x: bx, y: by, r: 30 }, seek: { from: a, to: b, reach: 14 } });
  }

  let beatOff = 0, lastBeat = -1, springAt = -1, hoverPlay = 0, hoverSeek = 0, press = 0;

  return {
    frame(m) {
      const t = m.t || 0, p = kit.clamp(m.p || 0), dawn = peakAt(t);

      // light
      placeControls();
      U.dawn.value = dawn;
      U.sway.value = Math.sin(m.now * 0.35) * 0.035 + (p - 0.5) * 0.12;
      key.intensity = 2.3 + 0.15 * m.energy + 0.2 * dawn;
      key.color.lerpColors(warmA, warmB, dawn);
      fill.intensity = kit.lerp(0.55, 0.35, dawn);
      glow.intensity = dawn * (0.55 + 0.25 * m.beat * m.play);

      // keep the beat pins in phase with the beat we hear
      if (m.beats !== lastBeat) {
        if (m.playing && m.beats === lastBeat + 1) {
          let d = (t - beatOff) % spb;
          if (d > spb / 2) d -= spb;
          if (d < -spb / 2) d += spb;
          beatOff = kit.clamp(beatOff + d * 0.25, -spb, spb);
        }
        lastBeat = m.beats;
      }

      // pins over the drum, and the teeth they lift
      drum.rotation.x = -OMEGA * t;
      ages.fill(9);
      rise.fill(0);
      let lo = 0, hi = pins.length;
      const begin = t - 1.4 - spb, stop = t + 3.3 / OMEGA;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (pins[mid].t < begin) lo = mid + 1; else hi = mid; }
      let n = 0;
      for (let i = lo; i < pins.length && pins[i].t < stop + spb; i++) {
        const e = pins[i], d = e.t + (e.kind === 0 ? beatOff : 0) - t, a = OMEGA * d;
        if (d <= 0) ages[e.k] = Math.min(ages[e.k], -d);
        else if (d < 0.16) rise[e.k] = Math.max(rise[e.k], 1 - d / 0.16);
        if (a > -0.6 && a < 3.3 && n < MAXP) {
          O.position.set(trackX(e.k), CYL.y + Math.cos(a) * (CYL.r + 1.5), CYL.z + Math.sin(a) * (CYL.r + 1.5));
          O.rotation.set(a, 0, 0);
          O.scale.setScalar(e.kind === 0 ? 1 : 1.25);
          O.updateMatrix();
          pinMesh.setMatrixAt(n, O.matrix);
          pinMesh.setColorAt(n, pinColors[e.kind]);
          n++;
        }
      }
      pinMesh.count = Math.max(1, n);
      if (!n) { O.scale.setScalar(0); O.updateMatrix(); pinMesh.setMatrixAt(0, O.matrix); }
      pinMesh.instanceMatrix.needsUpdate = true;
      pinMesh.instanceColor.needsUpdate = true;

      for (let k = 0; k < TEETH; k++) {
        const band = (m.spectrum?.[k] || 0) * m.play, age = ages[k];
        const ring = Math.exp(-age * 5.5);
        const bend = 0.13 * rise[k] ** 2 + 0.13 * ring * Math.cos(age * 40) + 0.012 * band * Math.sin(m.now * 46 + k * 1.7);
        const x = trackX(k), y = rootY(x) + 3;
        O.position.set(x, y, 52);
        O.rotation.set(-bend, 0, 0);
        O.scale.set(1, y - TIP_Y, 1);
        O.updateMatrix();
        comb.setMatrixAt(k, O.matrix);
        glowAttr.array[k] = ring * (0.5 + 0.4 * band + 0.25 * dawn + 0.15 * m.hit) + band * 0.1;
      }
      comb.instanceMatrix.needsUpdate = true;
      glowAttr.needsUpdate = true;

      // wheels and crank
      const A1 = -t * 1.15, A2 = meshWith(A1, G1, G2), A3 = meshWith(A2, G2, G3);
      w1.rotation.z = A1;
      w2.rotation.z = A2;
      w3.rotation.z = A3;
      fan.rotation.z = A3;
      barrelGear.rotation.z = t * 0.12;
      crank.rotation.x = 0.7 - (TAU / (4 * spb)) * (t + boostAt(t));

      // strip: one roll gives, the other takes
      scroll = scrollAt(t);
      punch();
      stripTex.offset.x = (((scroll % TILE) + TILE) % TILE) / TILE;
      for (const r of rollers) r.rotation.y = -scroll / 7;
      const breath = Math.sin(m.now * 1.3) * 0.7, kick = m.beat * m.play * dawn * 1.4;
      rollPaper(kit.lerp(14, 24, p) + breath + kick, kit.lerp(24, 14, p) - breath + kick);

      throwBits(t, beatOff);

      // progress
      hoverSeek = kit.follow(hoverSeek, m.hover === "seek" ? 1 : 0, 0.12, m.dt);
      hand.rotation.z = -p * TAU;
      const run = Math.max(0.5, p * RAIL.x * 2);
      done.scale.x = run;
      done.position.set(-RAIL.x + run / 2, RAIL.y, RAIL.z + 0.3);
      slider.position.set(-RAIL.x + p * RAIL.x * 2, RAIL.y, RAIL.z + hoverSeek * 3);
      slider.scale.setScalar(1 + hoverSeek * 0.15);
      if (Math.abs(p - springAt) > 0.0015) { springAt = p; windSpring(p); }

      // clock and button
      const now = `${kit.time(t)} / ${kit.time(m.duration || dur)}`;
      if (now !== clockText) {
        clockText = now;
        for (const c of clock) {
          c.set(now);
          const sc = Math.min(1, 112 / Math.max(1, c.w));
          c.scale.set(sc, sc * 1.15, 1);
        }
      }
      hoverPlay = kit.follow(hoverPlay, m.hover === "play" ? 1 : 0, 0.1, m.dt);
      press = kit.follow(press, m.playing ? 1 : 0, 0.08, m.dt);
      button.position.z = 13 - press * 5 + hoverPlay * 2.5;
      button.scale.setScalar(1 + hoverPlay * 0.05);
      signPlay.visible = !m.playing;
      signPause.visible = !!m.playing;
    },
  };
}
