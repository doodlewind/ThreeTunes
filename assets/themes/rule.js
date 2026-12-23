export const about = {
  name: "废纸篓",
  note: "每唱完一句，就从那本自以为是的规则书上撕下一页，揉成团扔进废纸篓；到了副歌，篓子会把它们全炸出来。",
  palette: ["#ece5e4", "#17141a", "#b3122f", "#1fb6c4"],
};

export default function ({ THREE, kit }) {
  const BONE = "#ece5e4", INK = "#17141a", RED = "#b3122f", CYAN = "#1fb6c4", GREY = "#8f8896";
  const { clamp, lerp, ease, hash } = kit;
  const TAU = Math.PI * 2;
  const lines = kit.song.lines || [];
  const duration = kit.song.duration || 200;
  const BAR = 240 / 132;

  // ---------------------------------------------------------------- the song
  const PARTS = [
    { at: -9, kind: "intro" },
    { at: 7.5, kind: "cha" },
    { at: 21.95, kind: "book" },
    { at: 65.0, kind: "bye" },
    { at: 85.6, kind: "cha" },
    { at: 100.1, kind: "book" },
    { at: 143.2, kind: "bye" },
    { at: 178.5, kind: "cha" },
    { at: 195.5, kind: "outro" },
  ];
  const partAt = (t) => {
    let j = 0;
    while (j + 1 < PARTS.length && PARTS[j + 1].at <= t) j++;
    return PARTS[j];
  };
  // while one of these runs, the basket throws its paper over the desktop
  const SHOWS = [
    { at: 7.5, end: 21.95, last: false, amount: 0.45 },
    { at: 65.0, end: 100.1, last: false, amount: 0.6 },
    { at: 143.2, end: 195.5, last: true, amount: 0.78 },
  ];
  const RIP = 178.5;   // the rulebook comes apart
  const TOSS = 196.1;  // its title goes into the basket

  const modeOf = (line) => {
    const k = partAt(line.start + 0.05).kind;
    return k === "intro" ? "book" : k === "outro" ? "cha" : k;
  };
  const LEAD = 0.35, HOLD = 0.8, TAIL = 0.4;
  const modes = lines.map(modeOf);
  const gone = lines.map((l, i) =>
    Math.min(l.end + HOLD, lines[i + 1] ? lines[i + 1].start - LEAD : Infinity));

  // ---------------------------------------------------------------- layers, back to front
  const VIEW = { fov: 20, at: [0, 0, 1531], look: [0, 0, 0] };
  const behind = kit.layer(VIEW);    // far half of the basket
  const stemLayer = kit.layer();     // paper strips standing in the basket
  const room = kit.layer(VIEW);      // book, paper balls, near half of the basket, flying pages
  const bandLayer = kit.layer();     // the strips' written ends
  const paperLayer = kit.layer();    // cut-out scraps
  const wordLayer = kit.layer();     // letters
  const ui = kit.layer();            // ruler, cutter, stamp

  const light = (layer, shadows) => {
    const hemi = new THREE.HemisphereLight("#ffffff", "#c9c0cc", 1.15);
    hemi.position.set(0, 0, 1);
    const sun = new THREE.DirectionalLight("#fff8f2", 2.1);
    sun.position.set(-420, 520, 900);
    sun.target.position.set(0, -60, 0);
    if (shadows) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      Object.assign(sun.shadow.camera, { left: -520, right: 520, top: 420, bottom: -420, near: 100, far: 2000 });
      sun.shadow.bias = -0.0006;
      sun.shadow.normalBias = 1.2;
    }
    layer.add(hemi, sun, sun.target);
  };
  light(behind, false);
  light(room, true);
  // a tight depth range, so that thin sheets lying on each other stay apart
  [behind, room].forEach((layer) => {
    layer.camera.near = 700;
    layer.camera.far = 2600;
    layer.camera.updateProjectionMatrix();
  });

  const solid = (color, more = {}) => new THREE.MeshLambertMaterial({ color, ...more });
  const box = (parent, w, h, d, mats, x, y, z) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats);
    b.position.set(x, y, z);
    b.castShadow = b.receiveShadow = true;
    parent.add(b);
    return b;
  };

  // ---------------------------------------------------------------- printed matter
  const SERIF = '"Hiragino Mincho ProN", "Yu Mincho", "Songti SC", serif';

  // a page of the rulebook: article number, rules, small print nobody reads, one ink tear
  const drawPage = (g, w, h, no) => {
    g.fillStyle = BONE; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 700; i++) {
      g.fillStyle = `rgba(90,70,80,${hash(i) * 0.07})`;
      g.fillRect(hash(i + 1000) * w, hash(i + 2000) * h, 2 + hash(i + 3000) * 12, 1.5);
    }
    g.fillStyle = "rgba(179,18,47,0.55)"; g.fillRect(58, 0, 4, h);
    g.fillStyle = RED; g.textAlign = "left"; g.textBaseline = "alphabetic";
    g.font = `800 132px ${SERIF}`;
    g.fillText(no ? "第" + no + "条" : "规则", 92, 178);
    g.fillStyle = INK;
    g.fillRect(92, 222, w - 160, 9);
    g.fillRect(92, 240, w - 160, 3);
    for (let r = 0; r < 15; r++) {
      let x = 92;
      const y = 292 + r * 38, end = r % 5 === 4 ? 430 : w - 72;
      const struck = r === 3 || r === 7 || r === 12;
      g.fillStyle = struck ? INK : "rgba(23,20,26,0.4)";
      while (x < end) {
        const n = 24 + hash(r * 13 + Math.round(x)) * 90;
        g.fillRect(x, y - (struck ? 7 : 0), Math.min(n, end - x) + (struck ? 13 : 0), struck ? 27 : 13);
        x += n + 13;
      }
    }
    // the ink tear: a wet stain with a dark edge, running down the margin
    g.save();
    g.translate(w - 1200, 0);
    const W = 1200;
    const stain = (grow, color) => {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(W, 0); g.lineTo(1010 - grow, 0);
      g.bezierCurveTo(1040 - grow, 34 + grow, 1086, 22 + grow, 1112 - grow, 52 + grow);
      g.bezierCurveTo(1126 - grow, 76, 1122 - grow, 130, 1130 - grow, 190 + grow * 2);
      g.bezierCurveTo(1134, 204 + grow * 2, 1142, 200, 1142 + grow, 180);
      g.bezierCurveTo(1142 + grow, 130, 1144, 104, 1154 - grow, 104 + grow);
      g.bezierCurveTo(1164 - grow, 150, 1158 - grow, 330, 1163 - grow, 452 + grow * 3);
      g.bezierCurveTo(1166, 474 + grow * 3, 1177, 470, 1176 + grow, 446);
      g.bezierCurveTo(1172 + grow, 330, 1174 + grow, 190, 1182, 128 + grow);
      g.bezierCurveTo(1188, 108, 1194, 150, W, 170 + grow);
      g.closePath(); g.fill();
    };
    stain(7, "rgba(31,182,196,0.28)");
    stain(2, "rgba(20,110,130,0.85)");
    stain(-2, "#2aa5b4");
    g.fillStyle = "rgba(14,52,70,0.55)";
    g.beginPath(); g.moveTo(W, 0); g.lineTo(1090, 0);
    g.bezierCurveTo(1120, 26, 1150, 30, 1168, 78);
    g.bezierCurveTo(1176, 60, 1188, 70, W, 96); g.closePath(); g.fill();
    [[1098, 92, 6], [1086, 74, 3], [1118, 236, 4], [1150, 512, 6], [1178, 540, 4]].forEach(([x, y, r]) => {
      g.fillStyle = "#238c9c"; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    });
    g.restore();
  };
  let articleNo = 1;
  const looseTex = kit.canvas(944, 904, (g, w, h) => drawPage(g, w, h, 0));
  const pageTex = kit.canvas(944, 904, (g, w, h) => drawPage(g, w, h, articleNo));

  // the title page, black with a crimson spine
  const titleTex = kit.canvas(944, 904, (g, w, h) => {
    g.fillStyle = "#1d1921"; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) {
      g.fillStyle = `rgba(${hash(i) > 0.5 ? "255,240,250" : "0,0,0"},0.05)`;
      g.fillRect(hash(i + 4000) * w, hash(i + 6000) * h, 4, 3);
    }
    g.fillStyle = RED; g.fillRect(0, 0, 92, h);
    g.strokeStyle = BONE; g.lineWidth = 8; g.strokeRect(134, 44, w - 178, h - 88);
    g.lineWidth = 2.5; g.strokeRect(152, 62, w - 214, h - 124);
    g.fillStyle = BONE; g.textAlign = "center"; g.textBaseline = "middle";
    let size = 330;
    g.font = `800 ${size}px ${SERIF}`;
    const wide = g.measureText(kit.song.title).width;
    if (wide > 660) { size *= 660 / wide; g.font = `800 ${size}px ${SERIF}`; }
    g.fillText(kit.song.title, 523, 390);
    g.fillRect(403, 610, 240, 5);
    g.font = `600 100px ${SERIF}`;
    g.fillText(kit.song.artist, 523, 712);
  });
  const edgeTex = kit.canvas(64, 128, (g, w, h) => {
    g.fillStyle = "#d8d0d0"; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 42; i++) {
      g.fillStyle = `rgba(60,50,60,${0.15 + hash(i) * 0.4})`;
      g.fillRect(0, i * 3, w, 1);
      g.fillRect(i * 3, 0, 1, h);
    }
  });

  // ---------------------------------------------------------------- the rulebook, open, leaning on the basket
  const BOOK = { x: -95, y: -76, w: 236, h: 226, open: 0.3, thick: 34 };
  const edgeMat = solid("#ffffff", { map: edgeTex });
  const boardMat = solid("#a3142f");
  const book = new THREE.Group();
  book.position.set(BOOK.x, BOOK.y, 0);
  book.rotation.set(0.1, 0, 0.04);
  room.add(book);
  const makeHalf = (side, tex) => {
    const g = new THREE.Group();
    g.rotation.y = -side * BOOK.open;
    book.add(g);
    box(g, 246, 240, 6, boardMat, side * 123, 0, -37);
    const end = box(g, 234, 224, 5, solid("#cfc6c8"), side * 118, 0, -32.5);
    end.castShadow = false;
    const face = solid("#ffffff", { map: tex });
    const block = box(g, BOOK.w, BOOK.h, BOOK.thick, [edgeMat, edgeMat, edgeMat, edgeMat, face, edgeMat],
      side * 118, 0, -BOOK.thick / 2);
    return { g, block };
  };
  const leftHalf = makeHalf(-1, titleTex);
  const rightHalf = makeHalf(1, pageTex);
  const spine = box(book, 34, 240, 6, boardMat, 0, 0, -44);
  // index tabs sticking out of the top edge
  [[62, CYAN], [98, "#fbf7f6"], [134, RED]].forEach(([x, color]) => {
    box(rightHalf.g, 24, 30, 2, solid(color), x, 112, -28);
  });

  // ---------------------------------------------------------------- the basket
  const BIN = { x: 265, y: -78, tilt: 0.27, top: 122, low: 88, half: 100 };
  const wireMat = new THREE.MeshStandardMaterial({ color: "#5d5568", roughness: 0.42, metalness: 0 });
  const rimMat = new THREE.MeshStandardMaterial({ color: "#474050", roughness: 0.36, metalness: 0 });
  const farHalf = new THREE.Group(), nearHalf = new THREE.Group();
  [farHalf, nearHalf].forEach((g) => {
    g.position.set(BIN.x, BIN.y, 0);
    g.rotation.x = BIN.tilt;
  });
  behind.add(farHalf);
  room.add(nearHalf);
  {
    const WIRES = 26, TWIST = 0.62;
    const rods = { far: [], near: [] };
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < WIRES * 2; i++) {
      const twist = i % 2 ? TWIST : -TWIST;
      const a = (i >> 1) / WIRES * TAU, b = a + twist;
      const A = new THREE.Vector3(Math.cos(a) * BIN.top, BIN.half, Math.sin(a) * BIN.top);
      const B = new THREE.Vector3(Math.cos(b) * BIN.low, -BIN.half, Math.sin(b) * BIN.low);
      const d = B.clone().sub(A), len = d.length();
      const q = new THREE.Quaternion().setFromUnitVectors(up, d.normalize());
      const M = new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), q, new THREE.Vector3(1, len, 1));
      rods[Math.sin(a + twist / 2) > 0 ? "near" : "far"].push(M);
    }
    const rodGeo = new THREE.CylinderGeometry(1.5, 1.5, 1, 6);
    [[farHalf, rods.far, -1], [nearHalf, rods.near, 1]].forEach(([group, list, side]) => {
      const mesh = new THREE.InstancedMesh(rodGeo, wireMat, Math.max(1, list.length));
      list.forEach((M, i) => mesh.setMatrixAt(i, M));
      mesh.castShadow = side > 0;
      mesh.frustumCulled = false;
      group.add(mesh);
      [[BIN.top, 5.2, BIN.half, rimMat], [111, 1.9, 36, wireMat], [99.5, 1.9, -32, wireMat],
        [BIN.low, 4.2, -BIN.half, rimMat]].forEach(([r, tube, y, mat]) => {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, 48, Math.PI), mat);
        ring.rotation.x = side * Math.PI / 2;
        ring.position.y = y;
        ring.castShadow = side > 0;
        group.add(ring);
      });
    });
    const base = new THREE.Mesh(new THREE.CircleGeometry(BIN.low, 40), solid("#3a3442"));
    base.rotation.x = -Math.PI / 2;
    base.position.y = -BIN.half;
    farHalf.add(base);
    // a wire handle on the outside
    const handle = new THREE.Mesh(new THREE.TorusGeometry(21, 3.2, 8, 24, Math.PI), rimMat);
    handle.position.set(BIN.top - 3, BIN.half - 26, 0);
    handle.rotation.z = -Math.PI / 2 - 0.12;
    handle.castShadow = true;
    nearHalf.add(handle);
  }
  // offcuts that always stick out of the basket
  const slips = [[-56, 40, 0.26, BONE, 268], [2, 52, -0.05, RED, 280], [55, 36, -0.3, CYAN, 256]].map(
    ([x, y, rot, color, tall], n) => {
      const geo = new THREE.PlaneGeometry(27, tall, 1, 12);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const v = p.getY(i) / tall + 0.5;
        p.setX(i, p.getX(i) + Math.sin(v * 2.6 + n) * 9);
        p.setZ(i, v * v * (n === 1 ? -34 : 38));
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, solid(color, { side: THREE.DoubleSide }));
      mesh.position.set(x, y, -30);
      mesh.rotation.z = rot;
      farHalf.add(mesh);
      return { mesh, rot };
    });

  // ---------------------------------------------------------------- crumpled paper
  const ballGeo = new THREE.IcosahedronGeometry(1, 4);
  {
    const p = ballGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const f = Math.abs(Math.sin(x * 4.1 + y * 2.3 + 1)) * 0.17 + Math.abs(Math.sin(y * 5.3 - z * 3.7)) * 0.15
        + Math.abs(Math.sin(z * 6.1 + x * 5.2 + 2)) * 0.11;
      p.setXYZ(i, x * (1.08 - f), y * (1.08 - f), z * (1.08 - f));
    }
  }
  const crumple = (parent, n) => {
    const mesh = new THREE.InstancedMesh(ballGeo, solid("#e9e2e1", { flatShading: true }), n);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    parent.add(mesh);
    return mesh;
  };
  // one ball in the basket for every line that has been sung (basket's own coordinates)
  const BALLS = Math.max(1, Math.min(lines.length, 60));
  const balls = crumple(nearHalf, BALLS);
  const homes = Array.from({ length: BALLS }, (_, i) => {
    const layer = Math.min(7, Math.floor(i / 7)), slot = i % 7;
    const a = slot / 6 * TAU + layer * 0.55 + hash(i) * 0.25;
    const r = slot === 6 ? 6 : 54 + layer * 4;
    return [Math.cos(a) * r, -BIN.half + 27 + layer * 23 + (hash(i + 40) - 0.5) * 9 + (slot === 6 ? 8 : 0),
      Math.sin(a) * r];
  });
  const cosT = Math.cos(BIN.tilt), sinT = Math.sin(BIN.tilt);
  const toWorld = ([x, y, z]) => [BIN.x + x, BIN.y + y * cosT - z * sinT, y * sinT + z * cosT];

  // the sheet being torn off: a grid folded into a ball
  const sheetGeo = new THREE.PlaneGeometry(BOOK.w, BOOK.h, 22, 20);
  const flat = Float32Array.from(sheetGeo.attributes.position.array);
  const crushed = new Float32Array(flat.length);
  for (let i = 0; i < flat.length / 3; i++) {
    const a = (flat[i * 3] / BOOK.w + 0.5) * TAU * 1.1;
    const z = clamp(flat[i * 3 + 1] / BOOK.h + 0.5) * 2 - 1;
    const r = 23 + hash(i + 900) * 13, s = Math.sqrt(Math.max(0.03, 1 - z * z));
    crushed[i * 3] = Math.cos(a) * s * r;
    crushed[i * 3 + 1] = z * r;
    crushed[i * 3 + 2] = Math.sin(a) * s * r;
  }
  const sheet = new THREE.Mesh(sheetGeo, solid("#ffffff", { map: looseTex, flatShading: true, side: THREE.DoubleSide }));
  sheet.castShadow = true;
  sheet.frustumCulled = false;
  sheet.visible = false;
  room.add(sheet);

  // what bursts out in the choruses: pages and balls in the air, a few that stay lying around
  const SPOTS = [[-374, -28], [392, -146], [-380, -106], [396, -52], [-362, -146], [390, 36], [-366, 12],
    [386, -180], [-382, -66], [128, -168]];
  const LEAVES = 58, SHOTS = 20, LYING = SPOTS.length / 2;
  const leafGeo = new THREE.PlaneGeometry(82, 76, 8, 1);
  {
    const p = leafGeo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) / 41 * 2.2) * 9);
    leafGeo.computeVertexNormals();
  }
  const leaves = new THREE.InstancedMesh(leafGeo, solid("#ffffff", { map: looseTex, side: THREE.DoubleSide }),
    LEAVES + LYING);
  leaves.castShadow = true;
  leaves.frustumCulled = false;
  room.add(leaves);
  const shots = crumple(room, SHOTS + LYING);
  {
    const plain = new THREE.Color("#ffffff"), red = new THREE.Color("#d8203f"), cyan = new THREE.Color("#35cbd6");
    for (let i = 0; i < LEAVES + LYING; i++) leaves.setColorAt(i, i % 6 === 1 ? red : i % 6 === 4 ? cyan : plain);
    for (let i = 0; i < SHOTS + LYING; i++) shots.setColorAt(i, i % 7 === 2 ? red : i % 7 === 5 ? cyan : plain);
  }

  // ---------------------------------------------------------------- the words: how a line is laid out
  const em = (ch) => (ch === " " ? 0.6 : /[\x21-\x7e]/.test(ch) ? 0.55 : 1);
  const widthOf = (row) => Array.from(row).reduce((a, ch) => a + em(ch), 0);
  const rowsOf = (text, limit) => {
    const rows = [];
    text.trim().split(/\s+/).forEach((word) => {
      word.replace(/(は|を|た|なら|けの)/g, "$1\n").split("\n").filter(Boolean).forEach((piece, n) => {
        const gap = n === 0 ? " " : "", last = rows.length - 1;
        if (last >= 0 && rows[last].length + gap.length + piece.length <= limit) rows[last] += gap + piece;
        else rows.push(piece);
      });
    });
    return rows;
  };
  const PITCH = 1.03;
  // each row is one strip: it stands in the basket at x, folds over and runs to the left
  const planRow = (i) => {
    const text = lines[i].text, mode = modes[i];
    let rows = [text.trim()];
    if (/\s/.test(rows[0]) || rows[0].length > 12) {
      for (let limit = 6; limit < 60; limit++) {
        rows = rowsOf(text, limit);
        if (rows.length <= 2) break;
      }
    }
    const posts = rows.length === 1 ? [{ x: 290, room: 642 }] : [{ x: 330, room: 682 }, { x: 215, room: 567 }];
    const cap = mode === "book" ? 62 : mode === "bye" ? 84 : 78;
    const size = Math.min(cap, ...rows.map((r, k) => posts[k].room / (Math.max(1, widthOf(r)) * PITCH)));
    const h = size / 2 + 8;
    const spots = [];
    const strips = rows.map((row, r) => {
      const w = widthOf(row) * size * PITCH;
      let x = -h - 6 - w;
      Array.from(row).forEach((ch) => {
        const cw = em(ch) * size * PITCH;
        if (ch !== " ") spots.push({ r, x: x + cw / 2, w: cw });
        x += cw;
      });
      return { x: posts[r].x, y: 226 - h - (rows.length === 1 ? 30 : r * (h * 2 + 3)), h, len: h + 30 + w };
    });
    return { size, spots, strips, at: null };
  };
  const plans = lines.map((_, i) => planRow(i));

  // where a line's strips are at time t: rising, unrolled, pulled back
  const poseOf = (i, t) => {
    const a = t - (lines[i].start - LEAD), q = t - gone[i];
    return {
      rise: ease.out(clamp(a / 0.16)) * (1 - ease.inOut(clamp((q - 0.12) / 0.22))),
      roll: ease.out(clamp((a - 0.1) / 0.32)) * (1 - ease.inOut(clamp(q / 0.24))),
    };
  };
  const tiltOf = (i, r, m) => (hash(i * 3 + r + 5) - 0.5) * 0.014 + Math.sin(m.now * 0.8 + r * 2) * 0.003
    + (modes[i] === "book" ? 0 : (r ? 1 : -1) * m.beat * m.play * 0.005);

  // ---------------------------------------------------------------- the paper strips
  const TONE = `
    fn tone(c: vec3f, g: f32) -> vec3f {
      let body = mix(c * 0.8, c, smoothstep(0.42, 0.5, g));
      return mix(body, min(c * 1.12, vec3f(1.0)), smoothstep(0.57, 0.61, g));
    }`;
  const makeStem = () => kit.shade(stemLayer, `
    fn post(w: vec2f, s: vec3f) -> f32 {
      let depth = clamp((10.0 - w.y) / 150.0, 0.0, 1.0);
      let cx = mix(s.x, 265.0 + (s.x - 265.0) * 0.55, depth);
      let r = vec2f(w.x - cx, w.y - s.y);
      let side = abs(r.x) - s.z * mix(1.0, 0.84, depth) + (noise(vec2f(w.y * 0.06, s.x)) - 0.5) * 2.0;
      return max(max(side, (r.x + r.y) * 0.7071), -140.0 - w.y);
    }
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let w = p + vec2f(265.0, 25.0);
      let a = post(w, u.a);
      let b = post(w, u.b);
      let d = min(a, b);
      let depth = clamp((26.0 - w.y) / 110.0, 0.0, 1.0);
      var col = u.bone * (0.8 + 0.07 * paper(p));
      col = mix(col, u.bone, smoothstep(-4.0, -1.5, d));
      col = col * mix(1.0, 0.5, depth);
      return vec4f(col, inside(d));
    }`, { w: 280, h: 420, x: 265, y: 25, uniforms: { a: [330, -400, 40], b: [215, -400, 40], bone: BONE } });
  const makeBand = () => kit.shade(bandLayer, TONE + `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let q = p - vec2f(375.0, 0.0);
      let dy = abs(q.y) - u.tall + (noise(vec2f(q.x * 0.06 + u.seed, q.y * 0.02)) - 0.5) * 3.0;
      let run = q.x + u.len;
      let fold = (q.x + q.y) * 0.7071;
      let d = max(max(dy, -run), fold);
      let g = fbm(vec2f(q.x * 0.004 + u.seed, q.y * 0.045), 4);
      var col = tone(u.tint, g);
      let stroke = smoothstep(0.54, 0.6, fbm(vec2f(q.x * 0.005 + q.y * 0.01 + u.seed + 9.0, q.y * 0.035 - q.x * 0.004), 4));
      col = mix(col, u.splash * (0.85 + 0.25 * g), stroke * u.amount);
      col = col * (0.93 + 0.07 * paper(p));
      col = mix(col, u.bone, smoothstep(-4.6, -3.2, dy));
      col = col * (1.0 - 0.28 * smoothstep(-18.0, 0.0, fold));
      let curl = step(run, 18.0);
      let round = sin(clamp(run / 18.0, 0.0, 1.0) * PI);
      col = col * (1.0 - 0.4 * (1.0 - smoothstep(18.0, 32.0, run)));
      col = mix(col, u.bone * (0.52 + 0.46 * round), curl);
      return vec4f(min(col, vec3f(1.0)), inside(d));
    }`, { w: 880, h: 150, uniforms: { tall: 40, len: 100, seed: 1, tint: GREY, splash: INK, amount: 0, bone: BONE } });
  // two sets, so that one line can leave while the next arrives
  const sets = [0, 1].map(() => ({ stem: makeStem(), bands: [makeBand(), makeBand()] }));

  // ---------------------------------------------------------------- the scraps
  const jag = (color, edge) => kit.canvas(160, 160, (g) => {
    const shape = (dx, dy, grow) => {
      g.beginPath();
      for (let i = 0; i < 28; i++) {
        const side = Math.floor(i / 7), f = (i % 7) / 7, j = (hash(i * 3 + color.length + edge) - 0.5) * 5;
        const a = 18 - grow, b = 142 + grow;
        const pt = [[lerp(a, b, f), a + 5 * f + j], [b - 4 * f + j, lerp(a, b, f)],
          [lerp(b, a, f), b - 6 * f + j], [a + 5 * f + j, lerp(b, a, f)]][side];
        g.lineTo(pt[0] + dx, pt[1] + dy);
      }
      g.closePath(); g.fill();
    };
    g.fillStyle = "rgba(10,6,12,0.22)"; shape(6, 8, 3); shape(4, 6, 0);
    g.fillStyle = "#fdfaf9"; shape(0, 0, 3);
    g.fillStyle = color; shape(0, 0, -3);
  });
  const KINDS = [
    { tex: jag(BONE, 0), text: INK, n: 52 }, { tex: jag(INK, 1), text: BONE, n: 28 },
    { tex: jag(RED, 2), text: "#fff6f4", n: 28 }, { tex: jag("#35cbd6", 3), text: INK, n: 28 },
  ];
  KINDS.forEach((k) => {
    k.used = 0;
    k.pool = Array.from({ length: k.n }, () => {
      const pic = kit.picture(paperLayer, k.tex, { w: 100, h: 100, x: 0, y: 0 });
      pic.visible = false;
      return pic;
    });
  });
  const clearScraps = () => KINDS.forEach((k) => {
    k.used = 0;
    k.pool.forEach((pic) => { pic.visible = false; });
  });
  let stamp = -1;
  const scrap = (now, kind, x, y, size, narrow, rot) => {
    if (now !== stamp) { clearScraps(); stamp = now; }
    const k = KINDS[kind], pic = k.pool[k.used++];
    if (!pic) return;
    pic.visible = size > 1;
    pic.position.set(x, y, 0);
    pic.rotation.z = rot;
    pic.scale.set(size / 78 * narrow, size / 78, 1);
  };

  // letters cut out of the pages and stuck on the strips
  const cutOut = (mode, font, weight, more = {}) => kit.lyrics(wordLayer, {
    font, weight, size: 100, color: INK, lead: LEAD, hold: HOLD, tail: TAIL, ...more,
    place: (text) => text.position.set(0, 0, 0),
  }, (c, s) => {
    const i = s.line.i, plan = modes[i] === mode ? plans[i] : null;
    if (!plan) { c.alpha = 0; return; }
    if (!plan.at) {
      let n = 0;
      plan.at = [];
      s.text.chars.forEach((ch, k) => { if (ch.c && ch.c.trim()) plan.at[k] = plan.spots[n++]; });
    }
    const spot = plan.at[c.i];
    if (!spot) { c.alpha = 0; return; }
    const m = s.m, seed = s.seed, strip = plan.strips[spot.r];
    const len = strip.len * poseOf(i, m.t).roll;
    const a = clamp((len - 22 + spot.x) / (spot.w * 0.5));  // the strip has unrolled this far
    const pop = Math.sin(Math.PI * clamp(s.sung));
    const sung = s.sung > 0.35;
    let ly = 0, rot, size, kind = 0;
    if (mode === "book") {
      ly = pop * 3;
      rot = (seed - 0.5) * 0.07;
      size = 0.95 + pop * 0.06;
    } else {
      const step = (c.i + (m.beats || 0)) % 2 ? 1 : -1, bye = mode === "bye";
      ly = (seed - 0.5) * 5 + pop * (bye ? 4 : 11) + (step > 0 ? m.beat * m.play * (bye ? 2 : 5) : 0);
      rot = (seed - 0.5) * 0.2 + step * 0.05 * m.beat * m.play;
      size = 0.9 + seed * 0.12 + pop * 0.13;
      const pick = hash(c.i * 5 + i * 17);
      if (sung) kind = pick < 0.42 ? 1 : pick < 0.78 ? (bye ? 3 : 2) : 0;
      c.color = KINDS[kind].text;
    }
    size *= plan.size * Math.max(0, ease.back(a));
    if (a <= 0.02 || size < 2) { c.alpha = 0; return; }
    const th = tiltOf(i, spot.r, m), co = Math.cos(th), si = Math.sin(th);
    const x = strip.x + co * spot.x - si * ly, y = strip.y + si * spot.x + co * ly;
    rot += th;
    scrap(m.now, kind, x, y, size, spot.w < plan.size * 0.8 ? 0.62 : 1, rot);
    c.x = x - c.home.x;
    c.y = y - c.home.y;
    c.rot = rot;
    c.scale = size / 100 * 0.82;
    c.alpha = 1;
  });
  cutOut("book", "mincho", 800, { sungColor: RED });
  cutOut("bye", "headline", 900);
  cutOut("cha", "poster", 900);

  // ---------------------------------------------------------------- the player: ruler, cutter, stamp
  const X0 = -360, X1 = 425, RY = -215, RW = 807;
  const rulerTex = kit.canvas(RW * 3, 120, (g) => {
    g.scale(3, 3);
    g.fillStyle = "#8d8490"; g.fillRect(0, 0, RW, 40);
    g.fillStyle = "#ddd5d6"; g.fillRect(0, 0, RW, 35.5);
    g.fillStyle = "#f8f4f3"; g.fillRect(0, 0, RW, 4.5);
    g.fillStyle = "#f4efee"; g.fillRect(0, 0, 1.2, 35.5);
    g.fillStyle = "#b9b0b5"; g.fillRect(RW - 1.5, 0, 1.5, 35.5);
    g.fillStyle = INK; g.textAlign = "center"; g.textBaseline = "alphabetic";
    g.font = '600 9px "Helvetica Neue", Arial, sans-serif';
    for (let s = 0; s <= duration; s++) {
      const x = 11 + s / duration * (X1 - X0), big = s % 10 === 0, mid = s % 5 === 0;
      g.fillRect(x - 0.35, 5, big ? 1 : 0.6, big ? 12 : mid ? 9 : 5.5);
      if (big && x < RW - 30) g.fillText(String(s), x, 27.5);
    }
    g.fillStyle = RED;
    g.textAlign = "right";
    g.font = '700 10px "Helvetica Neue", Arial, sans-serif';
    g.fillText(kit.time(duration), RW - 7, 28);
  });
  kit.picture(ui, rulerTex, { w: RW, h: 40, x: 32.5, y: RY });
  kit.shade(ui, `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      return vec4f(0.76, 0.07, 0.2, step(uv.x, u.progress));
    }`, { w: X1 - X0, h: 4.5, x: (X0 + X1) / 2, y: RY + 17.7 });
  const cutterTex = kit.canvas(120, 210, (g) => {
    g.scale(3, 3);
    g.fillStyle = "#f7f3f2";
    g.beginPath(); g.moveTo(20, 69); g.lineTo(14, 52); g.lineTo(14, 34); g.lineTo(26, 34); g.lineTo(26, 52); g.fill();
    g.strokeStyle = "#8f8896"; g.lineWidth = 1; g.stroke();
    g.beginPath(); g.moveTo(14, 44); g.lineTo(26, 40); g.moveTo(14, 52); g.lineTo(26, 48); g.stroke();
    g.fillStyle = "#fbf7f6"; g.fillRect(10, 1, 20, 38);
    g.fillStyle = INK; g.fillRect(11.5, 2.5, 17, 35);
    g.fillStyle = "#4a4452"; g.fillRect(11.5, 2.5, 3, 35);
    g.fillStyle = CYAN; g.fillRect(17, 9, 8, 14);
  });
  const cutter = kit.picture(ui, cutterTex, { w: 34, h: 59.5, x: X0, y: RY + 48 });

  const PX = -407, PY = -205;
  const button = kit.shade(ui, `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let q = rot(p, 0.07);
      let face = sdBox(q, vec2f(27.0, 27.0), 2.0);
      let card = inside(face);
      let side = inside(sdBox(q - vec2f(1.5, -3.5), vec2f(27.0, 27.0), 2.0));
      let worn = 0.72 + 0.28 * smoothstep(0.25, 0.5, noise(p * 0.45));
      let ring = inside(abs(length(q) - 21.0) - 1.5 - u.over * 0.9);
      let tri = max(abs(q.y) * 0.866 + q.x * 0.5 - 5.5, -q.x - 6.0);
      let bars = sdBox(vec2f(abs(q.x) - 5.0, q.y), vec2f(2.5, 9.0), 0.0);
      let sign = inside(mix(tri, bars, step(0.5, u.on)));
      let ink = max(ring, sign) * worn;
      var col = mix(vec3f(0.93, 0.9, 0.895), vec3f(0.99, 0.98, 0.975), smoothstep(-2.5, -1.0, face));
      col = mix(col, vec3f(0.72, 0.06, 0.18), ink);
      col = mix(vec3f(0.55, 0.5, 0.56), col, card);
      return vec4f(col, max(card, side));
    }`, { w: 68, h: 68, x: PX, y: PY, uniforms: { on: 0, over: 0 } });
  kit.controls({
    play: { x: PX, y: PY, r: 30 },
    seek: { from: [X0, RY + 10], to: [X1, RY + 10], reach: 22 },
  });
  kit.post({ grain: 0.12, shadow: 0.45 });

  // ---------------------------------------------------------------- every frame
  const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion();
  const E = new THREE.Euler(), S = new THREE.Vector3();
  const put = (mesh, i, scale) => {
    Q.setFromEuler(E);
    M.compose(P, Q, S.setScalar(Math.max(0.001, scale)));
    mesh.setMatrixAt(i, M);
  };

  // thrown on the beat, over the desktop, gone before the edge of the stage
  const throwAll = (mesh, count, salt, size, t, show) => {
    for (let i = 0; i < count; i++) {
      let grow = 0;
      P.set(BIN.x, 0, 0);
      E.set(0, 0, 0);
      if (show) {
        const tau = t - show.at - (i % 4) / 4 * BAR - hash(i + salt) * 0.09;
        const k = Math.floor(tau / BAR), s = tau - k * BAR, born = t - s;
        const amount = show.last && born > RIP - 0.1 ? 1 : show.amount;
        if (k >= 0 && born < show.end - 0.2 && hash(i * 37 + salt) < amount) {
          const h1 = hash(i * 71 + k * 131 + salt), h2 = hash(i * 53 + k * 97 + salt + 7);
          const torn = show.last && i % 3 === 0;  // these come out of the book itself
          const x0 = torn ? BOOK.x + 40 + h2 * 80 : BIN.x + (h2 - 0.5) * 90, y0 = torn ? -30 : 25;
          const f = s / BAR, g = 580 + h2 * 230;
          const vy = (g * BAR * BAR / 2 - y0 - 245) / BAR;
          const z = (torn ? 60 : 0) + clamp(s * 4) * 110;
          const x = lerp(x0, lerp(-450, 450, h1), 1 - (1 - f) ** 1.6) + Math.sin(f * 9 + i) * 10 * f;
          const y = y0 + vy * s - g * s * s / 2;
          const near = 1531 / (1531 - z);
          grow = Math.min(1, s * 6, clamp((452 - Math.abs(x * near)) / 55), clamp((258 - Math.abs(y * near)) / 50));
          P.set(x, y, z);
          E.set(f * (4 + h1 * 6) + i, f * (3 + h2 * 5) + i * 2, (h1 - 0.5) * 8 * f);
        }
      }
      put(mesh, i, grow * size);
    }
  };
  // and a few that land and stay until the chorus is over
  const layDown = (t, show) => {
    SPOTS.forEach(([sx, sy], j) => {
      const isLeaf = j % 2 === 0, n = j >> 1;
      let grow = 0;
      P.set(sx, sy, 0);
      E.set(0, 0, 0);
      if (show) {
        const a = clamp((t - show.at - 0.5 - j * 1.05) / 0.95), out = clamp((t - show.end - hash(j) * 0.4) / 0.5);
        const land = 1 - a;
        grow = Math.min(1, a * 8) * (1 - ease.inOut(out));
        P.set(lerp(BIN.x, sx, a), lerp(25, sy, a * a) + Math.sin(Math.PI * a) * 120 + out * 34, 40 + clamp(a * 4) * 70);
        E.set(land * 7 - 0.25, land * 5 + (hash(j + 3) - 0.5) * 0.5, (hash(j + 9) - 0.5) * 1.5 + land * 3);
      }
      put(isLeaf ? leaves : shots, (isLeaf ? LEAVES : SHOTS) + n, grow * (isLeaf ? 0.86 : 25));
    });
  };

  let hover = 0;

  return {
    frame(m) {
      const t = m.t, part = partAt(t);
      const loud = part.kind === "bye" || part.kind === "cha";
      const knock = loud ? m.beat * m.play : 0;

      // the basket jumps a little with the beat; its offcuts sway
      farHalf.position.y = nearHalf.position.y = BIN.y + knock * 3;
      farHalf.rotation.z = nearHalf.rotation.z = loud ? Math.sin(m.now * 2.1) * 0.008 : 0;
      slips.forEach(({ mesh, rot }, n) => {
        mesh.rotation.z = rot + Math.sin(m.now * (0.7 + n * 0.17) + n * 2) * 0.03 + knock * (n - 1) * 0.03;
      });

      // paper balls: one for each line already thrown away
      let torn = -1, used = 0;
      for (let i = 0; i < BALLS; i++) {
        const h = homes[i], age = i < lines.length ? t - gone[i] : -1, page = modes[i] === "book";
        if (age >= 0) used++;
        if (page && age >= 0 && age < 0.86) torn = i;
        const f = page ? (age >= 0.86 ? 1 : 0) : clamp((age - 0.2) / 0.4);
        P.set(h[0], h[1] + (1 - f * f) * 130 + knock * hash(i + 60) * 5, h[2]);
        E.set(hash(i) * 6 + (1 - f) * 4, hash(i + 11) * 6, hash(i + 22) * 6);
        put(balls, i, f > 0 ? 28 + hash(i + 70) * 5 : 0);
      }
      balls.instanceMatrix.needsUpdate = true;

      // the page being torn off, crushed and thrown over the rim
      sheet.visible = torn >= 0;
      if (torn >= 0) {
        const age = t - gone[torn], h = toWorld(homes[torn]);
        const e = ease.inOut(clamp(age / 0.36));
        const f = ease.inOut(clamp((age - 0.16) / 0.42)), g = clamp((age - 0.56) / 0.3) ** 2;
        const arr = sheetGeo.attributes.position.array;
        const buckle = Math.sin(Math.PI * e) * 34;
        for (let i = 0; i < arr.length; i += 3) {
          arr[i] = lerp(flat[i], crushed[i], e);
          arr[i + 1] = lerp(flat[i + 1], crushed[i + 1], e);
          arr[i + 2] = lerp(0, crushed[i + 2], e) + buckle * hash(i + torn);
        }
        sheetGeo.attributes.position.needsUpdate = true;
        const x = lerp(BOOK.x + 113, BIN.x, f), y = lerp(BOOK.y, 96, f) + Math.sin(Math.PI * f) * 34;
        const z = lerp(42 + e * 60, 20, f);
        sheet.position.set(lerp(x, h[0], g), lerp(y, h[1], g), lerp(z, h[2], g));
        sheet.rotation.set(0.1 + f * 4, -BOOK.open + f * 3, 0.04 + e * 0.5 + f * 2);
      }

      // what the choruses throw about
      let show = null;
      SHOWS.forEach((s) => { if (t >= s.at && t < s.end + BAR) show = s; });
      // also between the choruses: everything shrinks to nothing there, and so do its shadows
      throwAll(leaves, LEAVES, 0, 1, t, show);
      throwAll(shots, SHOTS, 500, 24, t, show);
      layDown(t, show);
      leaves.instanceMatrix.needsUpdate = true;
      shots.instanceMatrix.needsUpdate = true;

      // the book gets thinner with every line; in the last chorus it is torn in two
      const rip = ease.back(clamp((t - RIP) / 0.45));
      const thin = (1 - 0.6 * used / BALLS) * (1 - 0.95 * ease.inOut(clamp((t - RIP) / 1.2)));
      rightHalf.block.visible = thin > 0.06;
      rightHalf.block.scale.z = Math.max(0.05, thin);
      rightHalf.block.position.z = -BOOK.thick + BOOK.thick / 2 * thin;
      spine.visible = t < RIP + 0.05;
      book.position.y = BOOK.y + knock * 1.5;
      // the emptied half stands on its corner, propped against the basket
      rightHalf.g.position.set(rip * 6, rip * 2, rip * 30);
      rightHalf.g.rotation.set(0, -BOOK.open, rip * 0.11 + knock * rip * 0.01);
      // the end: the title itself lands on top of the heap
      const toss = clamp((t - TOSS) / 0.7), go = ease.inOut(toss);
      leftHalf.g.position.set(lerp(rip * -30, 452, go), lerp(0, 184, go) + Math.sin(Math.PI * toss) * 34,
        lerp(0, 26, go) + Math.sin(Math.PI * toss) * 120);
      leftHalf.g.rotation.set(0, lerp(BOOK.open, 0.08, go), lerp(rip * 0.08, -0.1, go) + Math.sin(Math.PI * toss) * 0.5);
      leftHalf.g.scale.setScalar(lerp(1, 0.78, go));

      // article number on the page
      let n = 0;
      while (n + 1 < lines.length && lines[n + 1].start - LEAD <= t) n++;
      if (n + 1 !== articleNo) { articleNo = n + 1; pageTex.redraw(); }

      // the strips that carry the words
      const begun = lines.length > 0 && lines[0].start - LEAD <= t;
      sets.forEach((set, k) => {
        const i = !begun ? -1 : n % 2 === k ? n : n - 1;
        const on = i >= 0 && t < gone[i] + 0.36;
        set.stem.visible = on;
        set.bands.forEach((b) => { b.visible = false; });
        if (!on) return;
        const pose = poseOf(i, t), mode = modes[i], strips = plans[i].strips;
        const posts = [0, 1].map((r) => (strips[r]
          ? [strips[r].x, lerp(-70, strips[r].y, pose.rise), strips[r].h] : [265, -400, 30]));
        set.stem.set({ a: posts[0], b: posts[1] });
        const last = lines[i].start > RIP - 0.5;
        strips.forEach((strip, r) => {
          const band = set.bands[r];
          if (!band || pose.roll < 0.03) return;
          const th = tiltOf(i, r, m);
          band.visible = true;
          band.position.set(strip.x - 375 * Math.cos(th), strip.y - 375 * Math.sin(th), 0);
          band.rotation.z = th;
          band.set({
            tall: strip.h, len: strip.len * pose.roll, seed: hash(i * 2 + r) * 20,
            tint: mode === "bye" ? RED : mode === "cha" ? CYAN : GREY,
            splash: mode === "cha" && last ? RED : INK, // the last dance: crimson thrown into the cyan
            amount: mode === "bye" ? 0.85 : mode === "cha" ? (last ? 1 : 0.6) : 0.12,
          });
        });
      });

      if (Math.abs(m.now - stamp) > 0.12) clearScraps();

      // player
      hover = kit.follow(hover, m.hover === "play" ? 1 : 0, 0.1, m.dt);
      button.set({ on: m.playing ? 1 : 0, over: hover });
      button.scale.setScalar(1 + hover * 0.06);
      cutter.position.x = lerp(X0, X1, clamp(m.p)) + 1;
      cutter.position.y = RY + 48 + (m.hover === "seek" ? 4 : 0) + m.beat * m.play * 1.5;
      cutter.rotation.z = -0.1 * m.play;
    },
  };
}
