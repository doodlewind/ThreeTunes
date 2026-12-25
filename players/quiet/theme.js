export const about = {
  player: true,
  name: "Silver Quartet",
  note: "Four small silver windows snapped together, and the words turn amber as they are sung.",
  palette: ["#c3d2e0", "#0c2740", "#9fe6ff"],
};

export default function ({ THREE, kit }) {
  const { deck, memo, song } = kit;
  memo.eq ??= true; memo.list ??= true; memo.left ??= false;
  const layer = kit.layer();
  kit.post({ shadow: 0.42 });

  // ---- the grid: everything ends on whole pixels of the screen. K px of the screen are one of the stage; T is a hairline.
  const K = kit.canvas(1000, 4, () => {}).image.width / 1000, S = (v) => Math.round(v * K) / K, T = Math.max(1, Math.round(K)) / K;
  const FACE = 'Tahoma, Verdana, "PingFang SC", "Hiragino Sans", sans-serif';
  const AMBER = "#ffb733", INK = "#1f3c58";
  const none = !song.title && !song.duration, wordless = !song.lines.length;

  // ---- the four windows, px from the top left of the stage. The equaliser is as high as MORE rows of the playlist: when it
  // is shut, the playlist glides up to the deck and shows that many more.
  const ROW = S(16), ROWS = 9, MORE = 8, listHigh = (n) => S(22) + n * ROW + S(25);
  const WIN = { main: { w: S(360), h: S(160) }, eq: { w: S(360), h: MORE * ROW }, list: { w: S(360), h: listHigh(ROWS + MORE) }, words: { w: S(412), h: 0 } };
  { const x = S(94), y = S(30), low = y + WIN.main.h; Object.assign(WIN.main, { x, y }); Object.assign(WIN.eq, { x, y: low }); Object.assign(WIN.list, { x, y: low }); Object.assign(WIN.words, { x: x + WIN.main.w, y, h: WIN.main.h + WIN.list.h }); }
  const HZ = ["31", "62", "125", "250", "500", "1k", "2k", "4k", "8k", "16k"], FADER = { x: 74, step: 29, up: 64, down: 103 };
  const SEEK = { x0: 18, x1: 342, y: 109 }, VOL = { x0: 194, x1: 250, y: 137 };
  const GLASS = { list: { x: 10, y: 22, w: 340 }, words: { x: 10, y: 25, w: 392, h: WIN.words.h - 70 }, eq: { x: 58, y: 23, w: 292, h: 31 } };
  const FOOT = WIN.words.h - S(44);
  let shows = memo.eq ? ROWS : ROWS + MORE, high = listHigh(shows); // rows of the playlist, and how high its window is now

  // ---- drawing with a 2D context, y down

  const outline = (g, x, y, w, h, r) => { // r: one radius, or [top, bottom]
    const x0 = S(x), y0 = S(y), x1 = S(x + w), y1 = S(y + h), m = Math.min(x1 - x0, y1 - y0) / 2, a = Math.max(0, Math.min(m, r[0] ?? r)), b = Math.max(0, Math.min(m, r[1] ?? r)), q = Math.PI / 2;
    g.beginPath(); g.moveTo(x0 + a, y0); g.lineTo(x1 - a, y0); g.arc(x1 - a, y0 + a, a, -q, 0); g.lineTo(x1, y1 - b); g.arc(x1 - b, y1 - b, b, 0, q); g.lineTo(x0 + b, y1); g.arc(x0 + b, y1 - b, b, q, 2 * q); g.lineTo(x0, y0 + a); g.arc(x0 + a, y0 + a, a, 2 * q, 3 * q); g.closePath();
  };
  const slab = (g, x, y, w, h, r, fill) => { if (w <= 0 || h <= 0) return; outline(g, x, y, w, h, r); g.fillStyle = fill; g.fill(); };
  const bar = (g, x, y, w, h, fill) => { const a = S(x), b = S(y); g.fillStyle = fill; g.fillRect(a, b, Math.max(1 / K, S(x + w) - a), Math.max(1 / K, S(y + h) - b)); };
  const fade = (g, y0, y1, ...stops) => { const f = g.createLinearGradient(0, y0, 0, y1); stops.forEach((s, i) => (Array.isArray(s) ? f.addColorStop(s[0], s[1]) : f.addColorStop(i / (stops.length - 1), s))); return f; };
  const type = (g, size, weight = 400) => { g.font = `${weight} ${size}px ${FACE}`; };
  const print = (g, text, x, y, fill, align = "left") => { g.textAlign = align; g.textBaseline = "alphabetic"; g.fillStyle = fill; g.fillText(text, S(x), S(y)); };
  /** letters engraved in metal */
  const etch = (g, text, x, y, align = "left", ink = INK) => { print(g, text, x, y + T, "rgba(255,255,255,0.75)", align); print(g, text, x, y, ink, align); };
  const fit = (g, text, w) => { if (g.measureText(text).width <= w) return text; const c = [...text]; let a = 0, b = c.length; while (a < b) { const m = (a + b + 1) >> 1; if (g.measureText(c.slice(0, m).join("").trimEnd() + "…").width <= w) a = m; else b = m - 1; } return c.slice(0, a).join("").trimEnd() + "…"; };

  // brushed metal: rows of hair, each as long as a stroke of the brush
  const hair = kit.canvas(460, 444, (g, w, h) => {
    let seed = 1;
    const r = () => kit.hash(seed++ * 0.731);
    for (let y = 0; y < h; y += 1 / K) { g.fillStyle = r() < 0.5 ? `rgba(255,255,255,${0.16 * r()})` : `rgba(28,58,90,${0.085 * r()})`; g.fillRect(0, y, w, 1 / K); }
    for (let i = 0; i < 1500; i++) { g.fillStyle = r() < 0.5 ? `rgba(255,255,255,${0.2 * r()})` : `rgba(28,58,90,${0.09 * r()})`; g.fillRect(r() * w - 60, S(r() * h), 30 + r() * 150, 1 / K); }
  });

  /** A window's body: a dark edge, a light one inside it, the brushed plate, and its title bar with ribs to hold it by. */
  const body = (g, w, h, head, title, ribs) => {
    slab(g, 0, 0, w, h, [7, 5], fade(g, 0, h, "#58738c", "#2f485f", "#1d3247"));
    slab(g, T, T, w - 2 * T, h - 2 * T, [7 - T, 5 - T], fade(g, 0, h, "#ffffff", "#e8f0f7", "#8aa2b8"));
    g.save(); outline(g, 2 * T, 2 * T, w - 4 * T, h - 4 * T, [7 - 2 * T, 5 - 2 * T]); g.clip();
    g.fillStyle = fade(g, 0, h, [0, "#e2ecf5"], [0.2, "#cbdaea"], [0.6, "#b4c8dc"], [1, "#99b2ca"]); g.fillRect(0, 0, w, h);
    g.drawImage(hair.image, 0, 0, Math.round(w * K), Math.round(h * K), 0, 0, w, h);
    const side = g.createLinearGradient(0, 0, w, 0); side.addColorStop(0, "rgba(255,255,255,0.42)"); side.addColorStop(0.05, "rgba(255,255,255,0)"); side.addColorStop(0.95, "rgba(24,52,82,0)"); side.addColorStop(1, "rgba(24,52,82,0.2)");
    g.fillStyle = side; g.fillRect(0, 0, w, h);
    // the title bar
    g.fillStyle = fade(g, 2 * T, head, [0, "rgba(252,254,255,0.95)"], [0.46, "rgba(222,234,244,0.85)"], [0.5, "rgba(164,190,213,0.85)"], [1, "rgba(206,223,236,0.75)"]); g.fillRect(0, 0, w, S(head));
    bar(g, 0, head, w, T, "rgba(52,80,108,0.55)"); bar(g, 0, head + T, w, T, "rgba(255,255,255,0.8)");
    for (let i = -1; i <= 1; i++) { const y = S(head / 2 + 0.5) + i * 3 * T; bar(g, ribs[0], y, ribs[1] - ribs[0], T, "rgba(48,78,108,0.42)"); bar(g, ribs[0], y + T, ribs[1] - ribs[0], T, "rgba(255,255,255,0.85)"); }
    g.restore();
    type(g, 11, 700); etch(g, title, ribs[2], head / 2 + 5);
  };
  /** Night-blue glass, let into the metal. */
  const glass = (g, x, y, w, h, r = 4) => {
    slab(g, x - T, y - T, w + 2 * T, h + 2 * T, r + T, fade(g, y, y + h, "rgba(28,52,78,0.75)", "rgba(70,100,130,0.3)", "rgba(255,255,255,0.95)"));
    slab(g, x, y, w, h, r, "#030a12");
    g.save(); outline(g, x + T, y + T, w - 2 * T, h - 2 * T, r - T); g.clip();
    g.fillStyle = fade(g, y, y + h, [0, "#06121f"], [0.4, "#0a2034"], [1, "#0f3149"]); g.fillRect(x, y, w, h);
    for (let a = S(y); a < y + h; a += 3 * T) { g.fillStyle = "rgba(130,214,246,0.035)"; g.fillRect(x, a, w, T); }
    g.fillStyle = fade(g, y, y + 9, "rgba(0,4,10,0.7)", "rgba(0,4,10,0)"); g.fillRect(x, y, w, 9);
    const l = g.createLinearGradient(x, 0, x + 7, 0); l.addColorStop(0, "rgba(0,4,10,0.45)"); l.addColorStop(1, "rgba(0,4,10,0)"); g.fillStyle = l; g.fillRect(x, y, 7, h);
    bar(g, x, y + h - 2 * T, w, T, "rgba(140,222,255,0.2)");
    g.restore();
  };
  /** A slot milled into the metal. */
  const slot = (g, x, y, w, h) => {
    slab(g, x - T, y - T, w + 2 * T, h + 2 * T, 99, fade(g, y - T, y + h + T, "rgba(24,46,70,0.7)", "rgba(60,90,118,0.3)", "rgba(255,255,255,1)"));
    slab(g, x, y, w, h, 99, fade(g, y, y + h, "#050e18", "#0e2a40"));
  };

  // a key: its seat in the metal, a dark rim, a line of light, and the glossy body, which turns over when it is pressed
  const SILVER = [["#fbfdff", "#dbe6f0", "#b5c8da", "#e2ecf4"], ["#ffffff", "#e6f6ff", "#aadcf6", "#ecfaff"], ["#8199b0", "#9cb3c8", "#aec3d5", "#cddce8"]];
  const BLUE = [["#c9f1ff", "#55b4de", "#1a76aa", "#74dcfb"], ["#eafaff", "#7dd3f5", "#2492cc", "#a6efff"], ["#0f5681", "#176894", "#1f7aa8", "#3fa3cd"]];
  const key = (g, x, y, w, h, r, s, tone = SILVER) => {
    const c = tone[s];
    slab(g, x - T, y - T, w + 2 * T, h + 2 * T, r + T, fade(g, y - T, y + h + T, "rgba(24,46,70,0.36)", "rgba(40,66,92,0.14)", "rgba(255,255,255,1)"));
    slab(g, x, y, w, h, r, fade(g, y, y + h, tone === BLUE ? "#1f5f86" : "#7890a8", tone === BLUE ? "#082f4a" : "#3a546e"));
    slab(g, x + T, y + T, w - 2 * T, h - 2 * T, r - T, s === 2 ? "rgba(10,28,46,0.35)" : "#ffffff");
    slab(g, x + T, y + 2 * T, w - 2 * T, h - 3 * T, r - T, fade(g, y + T, y + h - T, [0, c[0]], [0.47, c[1]], [0.53, c[2]], [1, c[3]]));
    if (s === 2 || r < 9 || w > 2 * r) return;
    // a ball: darker towards its rim, and the light of the window on its upper half
    const cx = x + w / 2, f = g.createRadialGradient(cx, y + h * 0.52, r * 0.55, cx, y + h * 0.5, r); f.addColorStop(0, "rgba(20,48,78,0)"); f.addColorStop(1, tone === BLUE ? "rgba(0,34,60,0.42)" : "rgba(20,48,78,0.26)");
    slab(g, x + T, y + T, w - 2 * T, h - 2 * T, r - T, f);
    g.fillStyle = fade(g, y + 1.5, y + h * 0.52, "rgba(255,255,255,0.95)", "rgba(255,255,255,0.12)"); g.beginPath(); g.ellipse(cx, y + h * 0.29, r * 0.76, r * 0.5, 0, 0, Math.PI * 2); g.fill();
  };
  const lamp = (g, x, y, on, d = 6) => {
    slab(g, x - T, y - T, d + 2 * T, d + 2 * T, 99, fade(g, y - T, y + d + T, "rgba(20,40,62,0.6)", "rgba(255,255,255,0.9)"));
    if (on) { const f = g.createRadialGradient(x + d / 2, y + d / 2, d * 0.5, x + d / 2, y + d / 2, d * 1.5); f.addColorStop(0, "rgba(255,176,40,0.55)"); f.addColorStop(1, "rgba(255,176,40,0)"); g.fillStyle = f; g.fillRect(x - d, y - d, d * 3, d * 3); }
    slab(g, x, y, d, d, 99, on ? fade(g, y, y + d, "#fff3c4", "#ffb52e", "#d97a00") : fade(g, y, y + d, "#2a4358", "#4d6a83"));
  };

  // pictograms, around the middle (0, 0), y down
  const poly = (g, ...p) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
  const rect = (g, x, y, w, h) => { const a = S(x), b = S(y); g.fillRect(a, b, S(x + w) - a, S(y + h) - b); };
  const stroke = (g, w, ...p) => { g.lineWidth = w; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
  const SIGN = {
    play: (g) => poly(g, [-4, -7], [-4, 7], [8, 0]),
    pause: (g) => { rect(g, -6, -6, 4, 12); rect(g, 2, -6, 4, 12); },
    prev: (g) => { rect(g, -5, -4, 2, 8); poly(g, [4.5, -4.5], [4.5, 4.5], [-2.5, 0]); },
    next: (g) => { rect(g, 3, -4, 2, 8); poly(g, [-4.5, -4.5], [-4.5, 4.5], [2.5, 0]); },
    stop: (g) => rect(g, -4, -4, 8, 8),
    songs: (g) => { poly(g, [-5.5, 1], [5.5, 1], [0, -5]); rect(g, -5, 3, 10, 2); },
    sound: (g) => { poly(g, [-7, -2], [-4.5, -2], [-1, -5.5], [-1, 5.5], [-4.5, 2], [-7, 2]); g.lineWidth = 1.3; for (const r of [3, 6]) { g.beginPath(); g.arc(0, 0, r, -0.85, 0.85); g.stroke(); } },
    silent: (g) => { poly(g, [-7, -2], [-4.5, -2], [-1, -5.5], [-1, 5.5], [-4.5, 2], [-7, 2]); stroke(g, 1.5, [2, -2.5], [7, 2.5]); stroke(g, 1.5, [7, -2.5], [2, 2.5]); },
    shirt: (g) => { g.beginPath(); g.moveTo(-2.4, -5); g.quadraticCurveTo(0, -2.8, 2.4, -5); g.lineTo(6.6, -2.4); g.lineTo(5, 0.8); g.lineTo(3.4, 0); g.lineTo(3.4, 5); g.lineTo(-3.4, 5); g.lineTo(-3.4, 0); g.lineTo(-5, 0.8); g.lineTo(-6.6, -2.4); g.closePath(); g.fill(); },
    close: (g) => { stroke(g, 1.7, [-3, -3], [3, 3]); stroke(g, 1.7, [3, -3], [-3, 3]); },
    size: (g) => { const t = T; for (const [x, y, w, h] of [[-4, -1, 6, 5], [-1, -4, 5, 5]]) { rect(g, x, y, w, t); rect(g, x, y, t, h); rect(g, x + w - t, y, t, h); rect(g, x, y + h - t, w, t); } },
    pin: (g) => { rect(g, -2, -4, 4, 4); rect(g, -3.5, 0, 7, 1.2); rect(g, -0.6, 1, 1.2, 4); },
    shuffle: (g) => { g.lineWidth = 1.4; for (const k of [1, -1]) { g.beginPath(); g.moveTo(-6.5, 3 * k); g.bezierCurveTo(-1, 3 * k, -1.5, -3 * k, 3, -3 * k); g.stroke(); poly(g, [3, -3 * k - 2.6], [7, -3 * k], [3, -3 * k + 2.6]); } },
    repeat: (g) => { g.lineWidth = 1.4; g.beginPath(); g.moveTo(2, -3); g.lineTo(-3.4, -3); g.arc(-3.4, 0, 3, -Math.PI / 2, Math.PI / 2, true); g.lineTo(3.4, 3); g.arc(3.4, 0, 3, Math.PI / 2, -0.2, true); g.stroke(); poly(g, [1, -5.8], [5, -3], [1, -0.2]); },
    // ThreeTunes' mark (tools/icon.ts): a record, the triangle that ends on its edge, the path of light in it (a line:
    // it is never filled). The angles are ThreeRT's; test/mark.test.ts holds them to engine/brand/mark.ts.
    mark: (g) => {
      const triangle = (angles, r) => { g.beginPath(); for (const a of angles) g.lineTo(r * Math.cos(a * Math.PI / 180), -r * Math.sin(a * Math.PI / 180)); g.closePath(); g.stroke(); };
      g.lineJoin = "round"; g.lineWidth = 0.9; g.beginPath(); g.arc(0, 0, 6.6, 0, 7); g.stroke();
      triangle([13.9, 133.9, 253.9], 6.2);
      g.lineWidth = 1; triangle([73.9, 193.9, 313.9], 3.2);
    },
  };
  const sign = (g, name, x, y, ink, light = null, k = 1) => { for (const [c, d] of light ? [[light, T], [ink, 0]] : [[ink, 0]]) { g.save(); g.translate(S(x), S(y + d)); g.scale(k, k); g.fillStyle = g.strokeStyle = c; SIGN[name](g); g.restore(); } };
  const EMBOSS = "rgba(255,255,255,0.8)", INKS = [INK, "#0b4c78", "#12293f"];
  const keySign = (g, name, x, y, s, k = 1) => sign(g, name, x, y + (s === 2 ? T : 0), INKS[s], s === 2 ? "rgba(255,255,255,0.35)" : EMBOSS, k);

  // the seven strokes of a figure
  const LIT = { 0: "abcdef", 1: "bc", 2: "abged", 3: "abgcd", 4: "fgbc", 5: "afgcd", 6: "afgedc", 7: "abc", 8: "abcdefg", 9: "abcdfg", "-": "g" };
  const figure = (g, c, x, y, fill, w = 14, h = 25, t = 3.4) => {
    const m = h / 2, e = 0.45, a = t / 2;
    const flat = (cy) => poly(g, [a + e, cy], [t + e, cy - a], [w - t - e, cy - a], [w - a - e, cy], [w - t - e, cy + a], [t + e, cy + a]);
    const tall = (cx, y0, y1) => poly(g, [cx, y0 + e], [cx + a, y0 + a + e], [cx + a, y1 - a - e], [cx, y1 - e], [cx - a, y1 - a - e], [cx - a, y0 + a + e]);
    g.save(); g.translate(x + 1.5, y); g.transform(1, 0, -0.07, 1, 0, 0); g.fillStyle = fill;
    for (const s of LIT[c] ?? "") ({ a: () => flat(a), g: () => flat(m), d: () => flat(h - a), f: () => tall(a, a, m), b: () => tall(w - a, a, m), e: () => tall(a, m, h - a), c: () => tall(w - a, m, h - a) })[s]();
    g.restore();
  };
  const CLOCK = { x: 86, y: 49, w: 80, h: 28 }, PLACES = [0, 17, 42, 59];
const clockFace = (g, text, x, y, fill) => { // "0415"; from a hundred minutes on "12034", narrower
    g.save(); g.translate(x, y); if (text.length > 4) { figure(g, text[0], 0, 0, fill, 10); g.translate(14, 0); g.scale(0.83, 1); text = text.slice(1); }
    [...text].forEach((c, i) => figure(g, c, PLACES[i], 0, fill)); g.fillStyle = fill; for (const d of [7, 16]) g.fillRect(S(37 - d * 0.07), S(d), S(3), S(3)); g.restore();
  };

  // ---- the keys of each window, px from its top left: { id, do, x, y, w, h, draw(g, state) }; state 0 at rest, 1 under the pointer, 2 pressed

  const on = { get eq() { return deck.eqOn; } };
  const round = (id, cx, cy, r, what = id) => ({ id, do: what, x: cx - r, y: cy - r, w: r * 2, h: r * 2, draw(g, s) { key(g, this.x, this.y, this.w, this.h, r, s); keySign(g, id === "mute" ? (deck.muted ? "silent" : "sound") : what, cx, cy, s); } });
  const small = (id, x, name = id) => ({ id, do: id, x, y: 4, w: 17, h: 14, draw(g, s) { key(g, x, 4, 17, 14, 3, s); if (id === "pin" && deck.pinned) slab(g, x + 2 * T, 4 + 2 * T, 17 - 4 * T, 14 - 4 * T, 2, "rgba(255,176,40,0.6)"); keySign(g, name, x + 8.5, 11, s); } });
  const toggle = (id, x, y, w, text, lit, act) => ({ id, do: act, x, y, w, h: 17, draw(g, s) { key(g, x, y, w, 17, 4, s); lamp(g, x + 6, y + 5.5 + (s === 2 ? T : 0), lit()); type(g, 10, 700); etch(g, text, x + 16, y + 12.5 + (s === 2 ? T : 0), "left", INKS[s]); } });
  const light = (id, x, name) => ({ id, do: id, x: x - 12, y: 79, w: 24, h: 16, draw(g, s) {
    const lit = id === "shuffle" ? deck.shuffle : deck.repeat !== "off";
    if (s) slab(g, x - 11, 80, 22, 14, 3, s === 2 ? "rgba(120,215,250,0.32)" : "rgba(120,215,250,0.16)");
    const one = id === "repeat" && deck.repeat === "one";
    sign(g, name, x - (one ? 3 : 0), 87, lit ? AMBER : s ? "#8fd4ec" : "#3c7088");
    if (one) { type(g, 10, 700); print(g, "1", x + 8.5, 91, AMBER, "center"); }
  } });
  const KEYS = {
    main: [
      { id: "themes", do: "themes", x: 206, y: 4, w: 72, h: 14, draw(g, s) { key(g, this.x, 4, 72, 14, 3, s); keySign(g, "shirt", this.x + 12, 11, s, 0.86); type(g, 10, 700); etch(g, "Themes", this.x + 23, 14.5 + (s === 2 ? T : 0), "left", INKS[s]); } },
      small("size", 292), small("pin", 312), small("close", 332),
      { id: "time", do: () => { memo.left = !memo.left; total.redraw(); }, ...CLOCK, draw(g, s) { if (s) slab(g, CLOCK.x - 1, CLOCK.y - 2, CLOCK.w + 2, CLOCK.h + 2, 3, "rgba(120,215,250,0.1)"); } },
      light("shuffle", 304, "shuffle"), light("repeat", 329, "repeat"),
      round("prev", 24, 137, 11), { id: "play", do: null, x: 40, y: 120, w: 34, h: 34, draw(g, s) {
        key(g, 40, 120, 34, 34, 17, s, BLUE);
        sign(g, playing ? "pause" : "play", 57, 137 + (s === 2 ? T : 0), "#ffffff", null); } },
      round("stop", 90, 137, 11), round("next", 115, 137, 11), round("songs", 140, 137, 11), round("mute", 172, 137, 10),
      toggle("panel eq", 262, 128.5, 39, "EQ", () => memo.eq, () => { memo.eq = !memo.eq; }),
      toggle("panel list", 305, 128.5, 45, "LIST", () => memo.list, () => { memo.list = !memo.list; }),
    ],
    eq: [
      { id: "shut eq", do: () => { memo.eq = false; }, x: 332, y: 2, w: 17, h: 14, draw(g, s) { key(g, 332, 3, 17, 12, 3, s); keySign(g, "close", 340.5, 9, s, 0.8); } },
      toggle("eq", 10, 30, 39, "ON", () => on.eq, "eq"),
    ],
    list: [
      { id: "shut list", do: () => { memo.list = false; }, x: 332, y: 2, w: 17, h: 14, draw(g, s) { key(g, 332, 3, 17, 12, 3, s); keySign(g, "close", 340.5, 9, s, 0.8); } },
      { id: "add", do: "songs", x: 10, y: 0, w: 82, h: 15, draw(g, s) { const y = this.y; key(g, 10, y, 82, 15, 7, s); const d = s === 2 ? T : 0; g.fillStyle = INKS[s]; rect(g, 19, y + 7 + d, 7, 1.5); rect(g, 21.75, y + 4.25 + d, 1.5, 7); type(g, 10, 700); etch(g, "Add songs", 30, y + 11.5 + d, "left", INKS[s]); } },
    ],
    foot: [{ id: "offer", do: "offer", x: 0, y: 0, w: 0, h: 0, draw(g, s) { if (!this.w) return; key(g, this.x, this.y, this.w, this.h, 10, s, BLUE); type(g, 12, 700); const y = this.y + 14.5 + (s === 2 ? T : 0); print(g, deck.offer.action, this.x + this.w / 2, y + T, "rgba(4,34,56,0.7)", "center"); print(g, deck.offer.action, this.x + this.w / 2, y, "#ffffff", "center"); } }],
  };

  // ---- what each window prints besides its keys

  let playing = false;
  const FACES = {
    main(g) {
      const { w, h } = WIN.main;
      body(g, w, h, 21, "ThreeTunes", [66, 200, 28]);
      sign(g, "mark", 17, 11, INK, EMBOSS, 0.95);
      glass(g, 10, 25, 340, 74, 5);
      slab(g, 15, 30, 64, 64, 2, "#020810"); // where the cover lies
      clockFace(g, "8888", CLOCK.x, CLOCK.y, "rgba(120,215,250,0.06)");
      slot(g, SEEK.x0 - 4, SEEK.y - 3, SEEK.x1 - SEEK.x0 + 8, 6);
      // the volume's wedge
      const v = VOL, wedge = (d) => { g.beginPath(); g.moveTo(v.x0 - 2 - d, v.y + 5 + d); g.lineTo(v.x0 - 2 - d, v.y + 3 - d); g.lineTo(v.x1 + 2 + d, v.y - 5 - d); g.lineTo(v.x1 + 2 + d, v.y + 5 + d); g.closePath(); };
      g.save(); g.translate(0, T); wedge(T / 2); g.fillStyle = "rgba(255,255,255,0.95)"; g.fill(); g.restore();
      wedge(T / 2); g.fillStyle = "#46607a"; g.fill(); wedge(-T / 2); g.fillStyle = fade(g, v.y - 5, v.y + 5, "#050e18", "#0e2a40"); g.fill();
    },
    eq(g) {
      const { w, h } = WIN.eq, G = GLASS.eq;
      body(g, w, h, 18, "Equaliser", [74, 326, 11]);
      glass(g, G.x, G.y, G.w, G.h, 3);
      type(g, 9); for (const [t, v] of [["+12", 1], ["0", 0], ["−12", -1]]) etch(g, t, 52, kit.lerp(FADER.down, FADER.up, (v + 1) / 2) + 3, "right", "#3a5874");
      for (let i = 0; i < 10; i++) {
        const x = FADER.x + i * FADER.step;
        for (let k = 0; k <= 4; k++) { const y = S(kit.lerp(FADER.up, FADER.down, k / 4)); for (const d of [-10, 6]) { bar(g, x + d, y, 4, T, k === 2 ? "rgba(30,58,86,0.75)" : "rgba(30,58,86,0.35)"); bar(g, x + d, y + T, 4, T, "rgba(255,255,255,0.7)"); } }
        slot(g, x - 2, FADER.up - 5, 4, FADER.down - FADER.up + 10);
        type(g, 10); etch(g, HZ[i], x, 122, "center", "#2b4a67");
      }
    },
    list(g) {
      const w = WIN.list.w, G = GLASS.list, n = deck.list.length, sum = deck.list.reduce((a, t) => a + (t.duration || 0), 0);
      body(g, w, high, 18, "Playlist", [63, 326, 11]);
      glass(g, G.x, G.y, G.w, shows * ROW + 2, 4);
      KEYS.list[1].y = high - 19;
      type(g, 11); etch(g, n ? `${String(n).replace(/\B(?=(\d{3})+$)/g, ",")} ${n === 1 ? "song" : "songs"}${sum ? "  ·  " + long(sum) : ""}` : "no songs", w - 11, high - 7.5, "right", "#2b4a67");
    },
    foot(g) {
      const o = deck.offer, k = KEYS.foot[0], G = { x: 10, y: 3, w: 392, h: 33 };
      g.save(); g.translate(0, -FOOT); body(g, WIN.words.w, WIN.words.h, 21, "", [0, 0, 0]); g.restore();
      glass(g, G.x, G.y, G.w, G.h, 5);
      k.w = 0;
      if (!o) return;
      if (o.action) { type(g, 12, 700); k.w = Math.ceil(g.measureText(o.action).width) + 26; k.h = 21; k.x = G.x + G.w - k.w - 6; k.y = G.y + 6; }
      const wide = (o.action ? k.x : G.x + G.w) - G.x - 24, x = G.x + 12;
      type(g, 13);
      if (o.progress !== null) { type(g, 12); print(g, fit(g, o.text, wide), x, G.y + 16, "#d6f5ff"); return; }
      if (g.measureText(o.text).width <= wide) { print(g, o.text, x, G.y + 21, "#d6f5ff"); return; }
      type(g, 12);
      const [a, b] = halve(g, o.text, wide);
      print(g, fit(g, a, wide), x, G.y + 14, "#d6f5ff"); print(g, fit(g, b, wide), x, G.y + 28, "#d6f5ff");
    },
  };
  const long = (s) => (s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor((s / 60) % 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}` : kit.time(s));
  /** A text in two rows about as long as each other, broken at a space or between two characters that allow it. */
  const halve = (g, text, wide) => {
    const c = [...text];
    let best = null, least = Infinity;
    for (let i = 1; i < c.length; i++) {
      const space = c[i - 1] === " ", wideChar = /[\u3000-\u9fff\uf900-\ufaff]/;
      if (!space && !(wideChar.test(c[i - 1]) && wideChar.test(c[i])) || /[、。，．！？」』）ーっゃゅょッャュョ]/.test(c[i])) continue;
      const a = c.slice(0, i).join("").trimEnd(), b = c.slice(i).join(""), x = g.measureText(a).width, y = g.measureText(b).width, cost = Math.max(x, y) + 1.5 * Math.max(0, Math.max(x, y) - wide) + (space ? 0 : /[、。，．！？!?」』）)]/.test(c[i - 1]) ? 12 : 100) + (y > x ? 6 : 0);
      if (cost < least) { least = cost; best = [a, b, i]; }
    }
    return best ?? [text, "", c.length];
  };

  // ---- a window (or a part of one) on the stage: three drawings side by side, one for each state of its keys
  // A window that is growing (from the top; its foot stands) keeps its head and its foot and stretches in between.
  const SKIN = `
    fn within(q: vec2f, b: vec4f) -> f32 { return step(b.x, q.x) * step(q.x, b.z) * step(b.y, q.y) * step(q.y, b.w); }
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let down = u.size.y * 0.5 - p.y - (u.size.y - u.high.x); let grown = 60.0 + (down - 60.0) * (u.high.y - 110.0) / max(u.high.x - 110.0, 1.0);
      let q = vec2f(p.x + u.size.x * 0.5, select(select(grown, u.high.y - u.high.x + down, down > u.high.x - 50.0), down, down < 60.0)); let v = 1.0 - q.y / u.size.y;
      let a = tex.skin(vec2f(uv.x / 3.0, v)); let b = tex.skin(vec2f((uv.x + 1.0) / 3.0, v)); let c = tex.skin(vec2f((uv.x + 2.0) / 3.0, v));
      let whole = mix(mix(a, b, within(q, u.near) * u.over), c, within(q, u.held) * u.press);
      return vec4f(whole.rgb, whole.a * step(0.0, down));
    }`;
  const put = (win, x, y, w, h) => { const a = S(x), b = S(y); w = S(x + w) - a; h = S(y + h) - b; return { w, h, x: win.x + a + w / 2 - 480, y: 270 - win.y - b - h / 2 }; };
  const groups = { main: [], eq: [], list: [], words: [] };
  const add = (id, mesh) => { groups[id].push(mesh); return mesh; };
  const pane = (id, win, part, y = 0, h = WIN[win].h) => {
    const at = put(WIN[win], 0, y, WIN[win].w, h), keys = KEYS[part];
    const skin = kit.canvas(at.w * 3, at.h, (g) => { for (let s = 0; s < 3; s++) { g.save(); g.translate(at.w * s, 0); g.beginPath(); g.rect(0, 0, at.w, at.h); g.clip(); FACES[part](g); for (const k of keys) k.draw(g, s); g.restore(); } });
    const mesh = add(id, kit.shade(layer, SKIN, { ...at, uniforms: { size: [at.w, at.h], near: [0, 0, 0, 0], held: [0, 0, 0, 0], over: 0, press: 0, high: [at.h, at.h] }, textures: { skin } }));
    let over = 0, down = 0;
    return { mesh, keys, skin, answer(m) {
      const k = keys.find((k) => k.id === m.hover), h = k && m.press === k.id;
      if (k) mesh.set({ near: [k.x - 2, k.y - 2, k.x + k.w + 2, k.y + k.h + 2] });
      if (h) mesh.set({ held: [k.x - 2, k.y - 2, k.x + k.w + 2, k.y + k.h + 2] });
      over = kit.follow(over, k ? 1 : 0, k ? 0.03 : 0.09, m.dt); down = kit.follow(down, h ? 1 : 0, h ? 0.015 : 0.06, m.dt);
      mesh.set({ over, press: down });
    } };
  };

  // what the shaders read every frame: 32 bands, their peaks, and the equaliser, a byte each
  const feed = kit.keep(new THREE.DataTexture(new Uint8Array(32 * 4), 32, 1)); feed.minFilter = feed.magFilter = THREE.LinearFilter;
  const GLOSS = `
    fn shine(q: vec2f, size: vec2f) -> f32 { let y = q.y / size.y; let x = q.x / size.x; let low = 0.40 - 0.16 * x - 0.05 * sin(x * 3.1); return (1.0 - smoothstep(low - 0.012, low + 0.012, y)) * mix(0.05, 0.02, clamp(y / max(low, 0.01), 0.0, 1.0)); }
    fn band(i: f32) -> vec4f { return tex.feed(vec2f((i + 0.5) / 32.0, 0.5)); }`;

  /** Lettering that glows a little: a canvas with coloured letters on nothing. */
  const glowing = (id, map, at, o = {}) => add(id, kit.shade(layer, `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let t = tex.map(uv); let soft = (tex.map(uv, 2.0).a * 0.55 + tex.map(uv, 3.0).a * 0.45) * u.halo; let a = max(t.a, soft);
      return vec4f(mix(u.light, t.rgb, clamp(t.a / max(a, 0.001), 0.0, 1.0)), a * u.show);
    }`, { ...at, uniforms: { halo: o.halo ?? 0.3, light: o.light ?? "#3fc4f0", show: 1 }, textures: { map } }));

  // ======== the lyrics window
  const wordsFace = kit.canvas(WIN.words.w, WIN.words.h, (g, w, h) => { body(g, w, h, 21, "Lyrics", [55, w - 11, 11]); glass(g, GLASS.words.x, GLASS.words.y, GLASS.words.w, GLASS.words.h, 5); });
  add("words", kit.picture(layer, wordsFace, put(WIN.words, 0, 0, WIN.words.w, WIN.words.h)));
  const foot = pane("words", "words", "foot", FOOT, WIN.words.h - FOOT);

  // all lines on one long strip, in columns; the shader glides over it
  const WIDE = S(190) * 2, TALL = 1600, PITCH = 35, sheet = [];
  let end = 6;
  kit.canvas(8, 8, (g) => { // no picture, only a ruler
    const lay = (text, size, weight, pitch, line = null) => {
      const max = line ? 344 : 364, all = [...text];
      type(g, size, weight);
      const cut = g.measureText(text).width > max * 1.06 ? halve(g, text, max) : [text, "", all.length], most = Math.max(...cut.slice(0, 2).map((t) => g.measureText(t).width));
      const it = { size: most > max ? (size * max) / most : size, weight, rows: [], line, grow: Math.min(1.12, 372 / Math.min(most, max)) };
      type(g, it.size, weight);
      for (const [r, t] of cut.slice(0, 2).entries()) if (t) {
        const first = r ? cut[2] : 0, n = r ? all.length - cut[2] : cut[2], wide = g.measureText(t).width, x = S((WIDE - wide) / 2), edges = [x];
        for (let i = 1; i <= n; i++) edges.push(x + Math.min(wide, g.measureText(all.slice(first, first + i).join("")).width));
        it.rows.push({ text: t, x, x1: x + wide, edges, first });
      }
      const two = it.rows.length > 1;
      it.pitch = S(two ? size * 1.4 : pitch); it.y = S(end + (two ? 5 : 0)); it.h = it.pitch * it.rows.length; it.mid = S(it.y + it.h / 2);
      end = it.y + it.h + (two ? 5 : 0);
      sheet.push(it);
    };
    if (none) lay(" ", 60, 400, 90); // the mark is drawn there
    else { lay(song.title, 20, 700, 32); if (song.artist) lay(song.artist, 14, 400, 24); if (song.album) lay(song.album, 13, 400, 22); }
    end += 28;
    for (const l of song.lines) lay(l.text, 18, 500, PITCH, l);
  });
  const HEAD = none ? 1 : 1 + !!song.artist + !!song.album, headMid = S((sheet[0].y + sheet[HEAD - 1].y + sheet[HEAD - 1].h) / 2);
  const COLS = Math.max(1, Math.ceil(end / TALL)), DEEP = COLS > 1 ? TALL : Math.ceil(end + 8);
  const words = kit.canvas(WIDE * COLS, DEEP, (g) => {
    g.textAlign = "left"; g.textBaseline = "alphabetic"; g.fillStyle = "#ffffff";
    for (let c = 0; c < COLS; c++) {
      g.save(); g.beginPath(); g.rect(c * WIDE, 0, WIDE, DEEP); g.clip(); g.translate(c * WIDE, -c * TALL);
      for (const it of sheet) {
        if (it.y + it.h < c * TALL || it.y > (c + 1) * TALL) continue;
        type(g, it.size, it.weight); g.globalAlpha = it.line || it === sheet[0] ? 1 : 0.85;
        if (none) { g.globalAlpha = 0.4; sign(g, "comb", WIDE / 2 + 1, it.y + it.h / 2, "#ffffff", null, 5); g.globalAlpha = 1; continue; }
        it.rows.forEach((r, i) => g.fillText(r.text, r.x, S(it.y + it.pitch * (i + 0.5) + it.size * 0.365)));
      }
      g.restore();
    }
  });
  // the line being sung stands a little larger than the others: it and the one before it, drawn at that size
  const SLOT = S(76), ROOM = SLOT / 2;
  let sung = [];
  const large = kit.canvas(WIDE, SLOT * 2, (g) => {
    g.textAlign = "left"; g.textBaseline = "alphabetic"; g.fillStyle = "#ffffff";
    for (const it of sung) { type(g, it.size * it.grow, it.weight); it.rows.forEach((r, i) => g.fillText(r.text, S(WIDE / 2 + (r.x - WIDE / 2) * it.grow), S(it.slot * SLOT + ROOM + (i - (it.rows.length - 1) / 2) * it.pitch * it.grow + it.size * it.grow * 0.365))); }
  });
  const W = put(WIN.words, GLASS.words.x + 1, GLASS.words.y + 1, GLASS.words.w - 2, GLASS.words.h - 2);

  // a song without words: its bands stand on the floor of the glass
  if (wordless) add("words", kit.shade(layer, `${GLOSS}
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let q = vec2f(p.x + 192.0, p.y + u.rise); let i = floor(q.x / 12.0); let on = step(0.0, i) * step(i, 31.0) * step(q.x - i * 12.0, 12.0 - u.gap);
      let b = band(i); let y = abs(q.y); let cell = floor(y / 4.0); let lit = step(cell * 4.0 + 2.0, b.r * u.high) * step(y - cell * 4.0, 4.0 - u.gap);
      let top = step(abs(cell - floor(b.g * u.high / 4.0)), 0.1) * step(y - cell * 4.0, 4.0 - u.gap) * step(0.012, b.g) * step(0.0, q.y);
      let k = clamp(y / u.high, 0.0, 1.0); let up = step(0.0, q.y);
      let base = step(cell, 0.5) * step(y, 4.0 - u.gap);
      let c = mix(vec3f(0.07, 0.42, 0.58), vec3f(0.62, 0.93, 1.0), k);
      let a = max(max(lit * (0.45 + 0.5 * k), top * 0.95), base * 0.28) * on;
      return vec4f(mix(c, vec3f(0.86, 0.98, 1.0), top), a * mix(0.26 * exp(-y / 14.0), 1.0, up));
    }`, { ...put(WIN.words, 6, FOOT - 212, 400, 200), uniforms: { gap: T, high: 150, rise: 58 }, textures: { feed } }));

  const lyric = add("words", kit.shade(layer, `${GLOSS}
    fn strip(q: vec2f, level: f32) -> f32 {
      let col = clamp(floor(q.y / u.tall), 0.0, u.cols - 1.0);
      return tex.words(vec2f((q.x + col * u.wide) / (u.wide * u.cols), 1.0 - (q.y - col * u.tall) / u.deep), level).a * step(0.0, q.x) * step(q.x, u.wide) * step(0.0, q.y) * step(q.y, u.all);
    }
    fn grown(c: vec2f, slot: f32, level: f32) -> f32 { return tex.large(vec2f(c.x / u.wide + 0.5, 1.0 - (slot + 0.5 + c.y / u.slot) * 0.5), level).a * step(abs(c.x), u.wide * 0.5) * step(abs(c.y), u.slot * 0.5 - 1.0); }
    // a line that is sung, or fades back among the others. l: its middle, half its height, its scale, how much it stands out; s: how far the voice is in its two rows, its slot
    fn voice(q: vec2f, l: vec4f, s: vec3f, rest: vec4f) -> vec4f {
      let c = (q - vec2f(u.wide * 0.5, l.x)) / l.z; let x = select(s.x, s.y, c.y > 0.0); let done = 1.0 - smoothstep(x - 1.2, x + 1.2, c.x);
      let ink = mix(rest, vec4f(mix(u.white, u.amber, done), 1.0), l.w); let halo = (grown(c, s.z, 2.0) * 0.5 + grown(c, s.z, 3.2) * 0.6) * l.w;
      return over(vec4f(mix(vec3f(0.16, 0.62, 0.82), vec3f(1.0, 0.52, 0.06), done), halo * 0.36), vec4f(ink.rgb, ink.a * grown(c, s.z, 0.0))) * vec4f(1.0, 1.0, 1.0, step(0.001, l.w));
    }
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let q = vec2f(p.x + u.wide * 0.5, u.scroll - p.y + u.lift); let far = abs(p.y - u.lift) / (u.size.y * 0.5);
      let rest = vec4f(u.dim, mix(0.86, 0.20, smoothstep(0.10, 1.0, far))); let head = step(u.head.x, q.y) * step(q.y, u.head.y) * u.head.z;
      let taken = max(step(abs(q.y - u.cur.x), u.cur.y) * step(0.001, u.cur.w), step(abs(q.y - u.old.x), u.old.y) * step(0.001, u.old.w));
      let a = strip(q, 0.0) * (1.0 - taken); let c = mix(rest, vec4f(mix(u.dim, u.white, step(q.y, u.head.w)), 1.0), head);
      var out = over(vec4f(0.16, 0.62, 0.82, (strip(q, 2.0) * 0.5 + strip(q, 3.2) * 0.6) * head * 0.36), vec4f(c.rgb, c.a * a));
      out = over(out, voice(q, u.old, u.was, rest)); out = over(out, voice(q, u.cur, u.at, rest));
      out.a = out.a * smoothstep(0.0, 34.0, min(uv.y, 1.0 - uv.y) * u.size.y);
      // three lamps count the seconds down to a line after a rest
      for (var i = 0; i < 3; i++) {
        let d = length(q - u.count.xy - vec2f(f32(i) * 11.0, 0.0)); let lit = clamp(u.count.z - f32(i), 0.0, 1.0);
        out = over(out, vec4f(u.amber, (clamp(3.4 - d, 0.0, 1.0) * (0.16 + 0.84 * lit) + 0.4 * lit * exp(-d * d / 26.0)) * u.count.w));
      }
      return over(out, vec4f(0.55, 0.82, 1.0, shine(vec2f(p.x + u.size.x * 0.5, u.size.y * 0.5 - p.y), u.size) * 0.7));
    }`, { ...W, uniforms: { size: [W.w, W.h], wide: WIDE, tall: TALL, cols: COLS, deep: DEEP, all: end, slot: SLOT, scroll: 0, lift: 0, head: [0, 0, 0, 0], cur: [0, 0, 1, 0], old: [0, 0, 1, 0], at: [0, 0, 0], was: [0, 0, 0], count: [0, 0, 0, 0], dim: "#93d2ea", white: "#f2fdff", amber: "#ffbe48" }, textures: { words, large, feed } }));

  // the offer's progress, and what the strip shows while there is no offer: how loud the lows and the highs are
  const strip = add("words", kit.shade(layer, `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let q = vec2f(p.x + u.size.x * 0.5, u.size.y * 0.5 - p.y); let end = u.size.x;
      let full = sdBox(p, vec2f(end * 0.5, 2.5), 2.5); let part = sdBox(p - vec2f(end * 0.5 * (u.part - 1.0), 0.0), vec2f(max(end * 0.5 * u.part, 2.5), 2.5), 2.5);
      let wave = 0.5 + 0.5 * sin((q.x + q.y - u.now * 14.0) * TAU / 11.0); let stripe = smoothstep(0.35, 0.65, wave);
      var c = mix(vec3f(0.96, 0.60, 0.12), vec3f(1.0, 0.80, 0.38), stripe); c = mix(c, vec3f(1.0, 0.95, 0.78), smoothstep(0.4, 2.0, p.y) * 0.5);
      let bar = over(vec4f(0.35, 0.80, 0.98, 0.16 * inside(full)), vec4f(c, inside(part)));
      return vec4f(bar.rgb, bar.a * u.show);
    }`, { ...put(WIN.words, 22, FOOT + 25, 290, 6), uniforms: { size: [290, 6], part: 0, show: 0 } }));
  const meter = add("words", kit.shade(layer, `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let q = vec2f(p.x + u.size.x * 0.5, u.size.y * 0.5 - p.y); let row = floor(q.y / 9.0); let i = floor(q.x / 6.0); let n = floor(u.size.x / 6.0);
      let on = step(q.x - i * 6.0, 6.0 - u.gap) * step(q.y - row * 9.0, 6.0) * step(row, 1.5); let v = select(u.loud.x, u.loud.y, row > 0.5); let k = i / n;
      let lit = step(k, v - 0.004); let c = mix(mix(vec3f(0.10, 0.50, 0.68), vec3f(0.66, 0.94, 1.0), smoothstep(0.0, 0.75, k)), vec3f(1.0, 0.72, 0.2), step(0.82, k) * lit);
      return vec4f(c, on * mix(0.13, 0.95, lit) * u.show);
    }`, { ...put(WIN.words, 52, FOOT + 12, 342, 16), uniforms: { size: [342, 16], gap: T, loud: [0, 0], show: 0 } }));
  const meterNames = add("words", kit.picture(layer, kit.canvas(28, 20, (g) => { type(g, 9); print(g, "low", 24, 7, "#5fa9c4", "right"); print(g, "high", 24, 16, "#5fa9c4", "right"); }), put(WIN.words, 18, FOOT + 11, 28, 20)));

  // ======== the deck
  const main = pane("main", "main", "main");
  const cover = kit.canvas(62, 62, (g, w, h) => {
    if (none) { sign(g, "comb", 31, 31, "#1d4a62", null, 2.6); return; }
    const i = kit.cover.image; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high"; g.drawImage(i, 0, 0, i.width, i.height, 0, 0, w, h);
  });
  add("main", kit.picture(layer, cover, put(WIN.main, 16, 31, 62, 62)));
  // the title on a strip that moves when it is longer than its window
  const NAME = { x: 81, y: 29, w: 262, h: 18 }; // it begins 6 px early, for the glow
  let nameWide = 0;
  kit.canvas(8, 8, (g) => { type(g, 13, 700); nameWide = g.measureText(song.title || " ").width; type(g, 13); if (song.artist) nameWide += g.measureText("  –  " + song.artist).width; });
  nameWide = Math.min(1500, Math.ceil(nameWide));
  const moves = nameWide > NAME.w - 8, nameStrip = kit.canvas(S(nameWide + 40), NAME.h, (g) => { type(g, 13, 700); const w = g.measureText(song.title || " ").width; print(g, none ? "" : song.title, 6, 13, "#e6faff"); type(g, 13); if (song.artist) print(g, "  –  " + song.artist, w + 6, 13, "#79c3dd"); });
  const N = put(WIN.main, NAME.x, NAME.y, NAME.w, NAME.h);
  const name = add("main", kit.shade(layer, `
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let x = p.x + u.size.x * 0.5 + u.off; let at = vec2f(fract(x / u.wide), uv.y); let t = tex.name(at); let soft = tex.name(at, 2.6).a * 0.24; let a = max(t.a, soft);
      let ends = mix(1.0, smoothstep(5.0, 16.0, p.x + u.size.x * 0.5 + 16.0 * step(u.off, 0.001)) * smoothstep(0.0, 14.0, u.size.x * 0.5 - p.x), u.moves);
      return vec4f(mix(vec3f(0.25, 0.77, 0.94), t.rgb, clamp(t.a / max(a, 0.001), 0.0, 1.0)), a * ends * mix(step(x, u.wide), 1.0, u.moves));
    }`, { ...N, uniforms: { size: [N.w, N.h], wide: S(nameWide + 40), off: 0, moves: moves ? 1 : 0 }, textures: { name: nameStrip } }));

  let clockText = "", hintText = "";
  const clock = kit.canvas(CLOCK.w + 8, CLOCK.h + 4, (g) => { if (clockText) clockFace(g, clockText, 4, 2, fade(g, 2, 28, "#dcf8ff", "#8fe2fb")); });
  const clockLight = glowing("main", clock, put(WIN.main, CLOCK.x - 4, CLOCK.y - 2, CLOCK.w + 8, CLOCK.h + 4), { halo: 0.36 });
  const total = kit.canvas(44, 12, (g) => { type(g, 11); if (song.duration) print(g, memo.left ? "left" : long(song.duration), 0, 10, "#6fbcd6"); });
  add("main", kit.picture(layer, total, put(WIN.main, 170, 64, 44, 12)));
  const hint = kit.canvas(200, 15, (g) => { type(g, 11); print(g, fit(g, hintText, 198), 0, 11, "#8fd0e6"); });
  add("main", kit.picture(layer, hint, put(WIN.main, 87, 80, 200, 15)));
  add("main", kit.shade(layer, `${GLOSS}
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let q = vec2f(p.x + u.size.x * 0.5, p.y + u.size.y * 0.5); let i = floor(q.x / u.step.x); let b = band(i); let cell = floor(q.y / u.step.y);
      let on = step(q.x - i * u.step.x, u.step.x - u.gap - 0.001) * step(q.y - cell * u.step.y, u.step.y - u.gap - 0.001) * step(i, 31.5); let n = floor(u.size.y / u.step.y);
      let k = cell / n; let lit = step(k + 0.04, b.r); let top = step(abs(cell - floor(b.g * n)), 0.1) * step(0.02, b.g) * step(cell, n - 0.5);
      let c = mix(vec3f(0.12, 0.55, 0.74), vec3f(0.70, 0.95, 1.0), k);
      return vec4f(mix(c, vec3f(0.92, 0.99, 1.0), top), max(max(lit * 0.95, top), 0.07) * on);
    }`, { ...put(WIN.main, 214, 50, S(4) * 32, S(3) * 9), uniforms: { size: [S(4) * 32, S(3) * 9], step: [S(4), S(3)], gap: T }, textures: { feed } }));
  const D = put(WIN.main, 11, 26, 338, 72);
  add("main", kit.shade(layer, `${GLOSS.replace(/fn band[^\n]*/, "")}
    fn paint(p: vec2f, uv: vec2f) -> vec4f { return vec4f(0.62, 0.86, 1.0, shine(vec2f(p.x + u.size.x * 0.5, u.size.y * 0.5 - p.y), u.size) * 1.25); }`, { ...D, uniforms: { size: [D.w, D.h] } }));

  // knobs of turned metal, in three states side by side
  const knob = (w, h, r, upright) => { const W1 = S(w), H1 = S(h); return { w: W1, h: H1, map: kit.canvas(W1 * 3, H1, (g) => { for (let s = 0; s < 3; s++) {
    g.save(); g.translate(W1 * s, 0);
    slab(g, 0, T, W1, H1 - T, r, "rgba(6,18,32,0.5)");
    slab(g, 0, 0, W1, H1 - T, r, fade(g, 0, H1, "#6d879f", "#24394f"));
    slab(g, T, T, W1 - 2 * T, H1 - 3 * T, r - T, "#ffffff");
    slab(g, T, 2 * T, W1 - 2 * T, H1 - 4 * T, r - T, fade(g, T, H1 - 2 * T, [0, SILVER[s][0]], [0.48, SILVER[s][1]], [0.54, SILVER[s][2]], [1, SILVER[s][3]]));
    const cx = S(W1 / 2 - T / 2), cy = S((H1 - T) / 2 - T / 2);
    if (upright) { bar(g, 3, cy, W1 - 6, T, s ? "#0d86bd" : "#2d6f97"); bar(g, 3, cy + T, W1 - 6, T, "rgba(255,255,255,0.95)"); }
    else for (const d of w > 14 ? [-3, 0, 3] : [0]) { bar(g, cx + d * T, 3, T, H1 - T - 6, "rgba(38,66,94,0.7)"); bar(g, cx + d * T + T, 3, T, H1 - T - 6, "rgba(255,255,255,0.95)"); }
    g.restore();
  } }) }; };
  const KNOB = `fn grip(q: vec2f, size: vec2f, state: f32) -> vec4f { let a = q / size; let k = tex.knob(vec2f((clamp(a.x, 0.0, 1.0) + state) / 3.0, 1.0 - a.y)); return vec4f(k.rgb, k.a * step(0.0, a.x) * step(a.x, 1.0) * step(0.0, a.y) * step(a.y, 1.0)); }`;
  /** A line one drags along: lit up to its knob. `wedge`: the lit part grows from left to right. */
  const rail = (id, r, k, wedge) => {
    const x = r.x0 - 14, h = S(20), at = put(WIN[id], x, r.y - 10, r.x1 - r.x0 + 28, 20);
    const mesh = add(id, kit.shade(layer, `${KNOB}
      fn paint(p: vec2f, uv: vec2f) -> vec4f {
        let q = vec2f(p.x + u.size.x * 0.5, u.size.y * 0.5 - p.y); let mid = u.left + u.knob.x * 0.5; let y = q.y - u.size.y * 0.5;
        let a = clamp((q.x - 14.0) / (u.size.x - 28.0), 0.0, 1.0);
        let level = sdBox(vec2f(q.x - (12.0 + mid) * 0.5, y), vec2f(max((mid - 12.0) * 0.5, 2.0), 2.0), 2.0);
        let rise = max(max(y - 4.0, -(y + 4.0 * (2.0 * a - 1.0) + 0.2)), max(12.8 - q.x, q.x - mid));
        let d = mix(level, rise, u.wedge); let k = clamp((y + 4.0) / 8.0, 0.0, 1.0);
        let c = mix(vec3f(0.90, 0.99, 1.0), vec3f(0.16, 0.62, 0.84), smoothstep(0.18, 0.85, k));
        let line = vec4f(mix(c, vec3f(0.36, 0.46, 0.55) * (0.5 + 0.6 * c.r), u.off), clamp(0.5 - d * u.sharp, 0.0, 1.0) * u.show);
        let g = grip(q - vec2f(u.left, u.lift), u.knob, u.state);
        return over(line, vec4f(g.rgb, g.a * u.grips));
      }`, { ...at, uniforms: { size: [at.w, at.h], knob: [k.w, k.h], left: 0, lift: S(h / 2 - k.h / 2), wedge: wedge ? 1 : 0, off: 0, state: 0, show: 1, grips: 1, sharp: K }, textures: { knob: k.map } }));
    return { set(v, state, o) { const mid = r.x0 + v * (r.x1 - r.x0) - S(x); mesh.set({ left: S(mid - k.w / 2), state, ...o }); } };
  };
  const seek = rail("main", SEEK, knob(20, 13, 3), false), volume = rail("main", VOL, knob(9, 16, 3), true);

  // ======== the equaliser
  const eq = pane("eq", "eq", "eq");
  const C = put(WIN.eq, GLASS.eq.x + 1, GLASS.eq.y + 1, GLASS.eq.w - 2, GLASS.eq.h - 2);
  const curve = add("eq", kit.shade(layer, `${GLOSS}
    fn gain(i: f32) -> f32 { return band(clamp(i, 0.0, 9.0)).b * 2.0 - 1.0; }
    fn along(x: f32) -> f32 { let i = floor(x); let f = x - i; let a = gain(i - 1.0); let b = gain(i); let c = gain(i + 1.0); let d = gain(i + 2.0); return b + 0.5 * f * (c - a + f * (2.0 * a - 5.0 * b + 4.0 * c - d + f * (3.0 * (b - c) + d - a))); }
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let q = vec2f(p.x + u.size.x * 0.5, p.y); let high = u.size.y * 0.5 - 4.0; let x = (q.x - u.first) / u.step;
      let y = along(x) * high; let slope = (along(x + 0.04) - along(x - 0.04)) * high / (0.08 * u.step); let d = abs(q.y - y) / sqrt(1.0 + slope * slope);
      let i = floor(q.x / u.size.x * 32.0); let b = band(i); let gap = step(q.x / u.size.x * 32.0 - i, 0.86);
      var c = vec4f(0.16, 0.60, 0.80, step(p.y + u.size.y * 0.5, b.r * u.size.y * 0.9) * gap * 0.26);
      let grid = max(step(abs(fract(x + 0.5) - 0.5) * u.step, 0.5) * step(-0.5, x) * step(x, 9.5) * 0.13, step(abs(q.y), 0.5) * 0.30);
      c = over(c, vec4f(0.45, 0.85, 1.0, grid));
      let under = step(min(y, 0.0), q.y) * step(q.y, max(y, 0.0)) * 0.20;
      c = over(c, vec4f(mix(vec3f(0.45, 0.80, 0.95), u.hue, u.lit), under * u.lit));
      c = over(c, vec4f(u.hue, exp(-d * d * 0.16) * 0.30 * u.lit));
      c = over(c, vec4f(mix(vec3f(0.40, 0.62, 0.72), u.hue, u.lit), clamp(1.35 - d, 0.0, 1.0)));
      return over(c, vec4f(0.62, 0.86, 1.0, shine(vec2f(q.x, u.size.y * 0.5 - p.y), u.size)));
    }`, { ...C, uniforms: { size: [C.w, C.h], first: FADER.x - GLASS.eq.x - 1, step: FADER.step, hue: "#ffc258", lit: 1 }, textures: { feed } }));
  const fk = knob(17, 10, 3, true), F = put(WIN.eq, FADER.x - 14, FADER.up - 7, FADER.step * 9 + 28, FADER.down - FADER.up + 14);
  const faders = add("eq", kit.shade(layer, `${KNOB}
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let q = vec2f(p.x + u.size.x * 0.5, u.size.y * 0.5 - p.y); let i = clamp(floor(q.x / u.step), 0.0, 9.0); let v = tex.feed(vec2f((i + 0.5) / 32.0, 0.5)).b;
      let mid = i * u.step + 14.0; let at = floor((7.0 + u.way * (1.0 - v) - u.knob.y * 0.5) * u.k + 0.5) / u.k; let left = floor((mid - u.knob.x * 0.5) * u.k + 0.5) / u.k;
      let zero = 7.0 + u.way * 0.5; let y = at + u.knob.y * 0.5;
      let lit = step(abs(q.x - mid), 1.0) * step(min(zero, y), q.y) * step(q.y, max(zero, y)) * u.lit;
      let state = select(0.0, u.near.y, abs(i - u.near.x) < 0.5);
      return over(vec4f(1.0, 0.76, 0.34, lit), grip(q - vec2f(left, at), u.knob, state));
    }`, { ...F, uniforms: { size: [F.w, F.h], step: FADER.step, way: FADER.down - FADER.up, knob: [fk.w, fk.h], k: K, lit: 1, near: [-9, 0] }, textures: { knob: fk.map, feed } }));

  // ======== the playlist
  const list = pane("list", "list", "list");
  const SPAN = 48, L = put(WIN.list, GLASS.list.x + 1, S(GLASS.list.y) + S(1), GLASS.list.w - 2, (ROWS + MORE) * ROW);
  let base = 0;
  const rows = kit.canvas(L.w, SPAN * ROW, (g, w) => {
    type(g, 12);
    const num = Math.max(24, 9 + Math.ceil(g.measureText(deck.list.length + ".").width)); // where the numbers end
    for (let i = base; i < Math.min(base + SPAN, deck.list.length); i++) {
      const t = deck.list[i], y = (i - base) * ROW + 12, now = i === deck.at, end = w - 16;
      type(g, 12, now ? 700 : 400);
      const time = t.duration ? kit.time(t.duration) : "";
      print(g, time, end, y, now ? "#f2fdff" : "#8cc4d8", "right");
      if (!now) print(g, `${i + 1}.`, num, y, "#5f9db5", "right");
      if (t.themed) sign(g, "shirt", end - 46, (i - base) * ROW + ROW / 2, AMBER, null, 0.72);
      print(g, fit(g, t.title + (t.artist ? "  –  " + t.artist : ""), end - 56 - num - 6), num + 6, y, now ? "#f2fdff" : "#a8dbec");
    }
    if (!deck.list.length) { type(g, 12); print(g, "Songs you add are listed here", w / 2, ROW * 4 + 11, "#5f9db5", "center"); }
  });
  const table = add("list", kit.shade(layer, `${GLOSS.replace(/fn band[^\n]*/, "")}
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let q = vec2f(p.x + u.size.x * 0.5, u.size.y * 0.5 - p.y - u.above); let y = q.y + u.scroll; let i = floor(y / u.row); let r = y - i * u.row; let k = r / u.row;
      let now = step(abs(i - u.at), 0.5); let near = step(abs(i - u.near.x), 0.5) * u.near.y; let real = step(i, u.count - 0.5) * step(-0.5, i);
      var c = vec4f(0.45, 0.85, 1.0, 0.035 * step(0.5, fract(i * 0.5)) * real);
      c = over(c, vec4f(0.40, 0.82, 1.0, near * (0.20 - 0.06 * k)));
      c = over(c, vec4f(mix(mix(vec3f(0.36, 0.76, 0.93), vec3f(0.10, 0.46, 0.67), smoothstep(0.0, 0.5, k)), vec3f(0.16, 0.57, 0.78), smoothstep(0.5, 1.0, k)), now * (0.78 + 0.12 * near)));
      c = over(c, vec4f(0.75, 0.96, 1.0, now * step(r, u.gap) * 0.7));
      let t = tex.rows(vec2f(uv.x, 1.0 - (y - u.base * u.row) / u.deep)) * step(0.0, y - u.base * u.row) * step(y - u.base * u.row, u.deep);
      c = over(c, t);
      // three little columns dance where the playing row has no number
      let b = floor((q.x - 7.0) / 4.0); let level = select(select(u.high, u.mid, b < 1.5), u.bass, b < 0.5); let tall = 2.0 + floor(level * 8.0);
      let dance = step(0.0, b) * step(b, 2.0) * step(q.x - 7.0 - b * 4.0, 3.0) * step(u.row - 4.0 - tall, r) * step(r, u.row - 4.0);
      c = over(c, vec4f(1.0, 0.78, 0.34, dance * now));
      let side = step(abs(q.x - u.size.x + 6.0), 1.5) * u.thumb.z;
      c = over(c, vec4f(0.50, 0.86, 1.0, side * mix(0.12, 0.62, step(u.thumb.x, q.y) * step(q.y, u.thumb.y))));
      c = over(c, vec4f(0.62, 0.86, 1.0, shine(q, vec2f(u.size.x, u.size.y - u.above)) * 0.8));
      return vec4f(c.rgb, c.a * step(0.0, q.y));
    }`, { ...L, uniforms: { size: [L.w, L.h], above: 0, row: ROW, scroll: 0, at: -1, near: [-1, 0], count: 0, base: 0, deep: SPAN * ROW, gap: T, thumb: [0, 0, 0] }, textures: { rows } }));

  // ---- where the controls are

  const top = (win) => WIN[win].y + (win === "list" ? WIN.list.h - high : 0);
  const area = (win, k, y = 0) => ({ x: WIN[win].x + k.x + k.w / 2 - 480, y: 270 - top(win) - y - k.y - k.h / 2, w: k.w, h: k.h, do: k.do, name: k.id });
  function place() {
    const at = (win, x, y) => [WIN[win].x + x - 480, 270 - top(win) - y], p = KEYS.main.find((k) => k.id === "play"), c = area("main", p);
    kit.controls({
      play: { x: c.x, y: c.y, r: 18 },
      seek: { from: at("main", SEEK.x0, SEEK.y), to: at("main", SEEK.x1, SEEK.y), reach: 8 },
      buttons: [
        ...KEYS.main.filter((k) => k !== p).map((k) => area("main", k)), ...(memo.eq ? KEYS.eq.map((k) => area("eq", k)) : []), ...(memo.list ? KEYS.list.map((k) => area("list", k)) : []),
        ...KEYS.foot.filter((k) => k.w).map((k) => area("words", k, FOOT)),
      ],
      sliders: [{ value: "volume", from: at("main", VOL.x0, VOL.y), to: at("main", VOL.x1, VOL.y), reach: 10 }, ...(memo.eq ? HZ.map((_, i) => ({ value: "eq" + i, from: at("eq", FADER.x + i * FADER.step, FADER.down), to: at("eq", FADER.x + i * FADER.step, FADER.up), reach: 12 })) : [])],
      rows: memo.list ? { x: L.x, y: L.y - (L.h - shows * ROW) / 2, w: L.w, h: shows * ROW, row: ROW } : undefined,
    });
  }

  // the playlist on its way up or down. The equaliser lies under it, and goes only when it is covered.
  let going = 1, start = high, now = high, open = memo.eq;
  const show = () => { for (const [id, all] of Object.entries(groups)) for (const o of all) o.visible = id === "eq" ? memo.eq || (memo.list && going < 1) : id === "list" ? memo.list : true; };
  const glide = (dt) => {
    if (open !== memo.eq) { open = memo.eq; start = now; going = memo.list ? 0 : 1; shows = open ? ROWS : ROWS + MORE; high = listHigh(shows); if (!going) kit.controls({}); list.skin.redraw(); }
    else if (going < 1) { going = Math.min(1, going + dt / 0.18); if (going === 1) place(); }
    now = going < 1 ? S(kit.lerp(start, high, kit.ease.inOut(going))) : high;
    list.mesh.set({ high: [now, high] });
    show();
  };

  // ---- every frame

  const standing = () => [playing, deck.shuffle, deck.repeat, deck.muted, deck.pinned, memo.eq, memo.list].join(), tuning = () => String(deck.eqOn);
  const lines = sheet.slice(HEAD).map((it, i, all) => { // when the page turns to each line, and how fast
    const l = it.line, before = i ? all[i - 1].line.end : 0, rest = l.start - before, go = !i ? l.start - Math.min(3.4, l.start * 0.5) : rest > 3 ? before + 1 : l.start - 0.3;
    return { ...it, go, rest, dur: Math.min(0.5, Math.max(0.2, (all[i + 1]?.line.start ?? 1e9) - l.start)) };
  });
  const sweep = (it, t, r) => { // how far the voice has come in row r, px
    const row = it.rows[r]; if (!row) return -99;
    const c = it.line.chars, n = row.edges.length - 1;
    if (t <= (c[row.first]?.start ?? it.line.start)) return row.x - 4;
    for (let i = 0; i < n; i++) { const k = c[row.first + i]; if (!k) break; if (t < k.end) return kit.lerp(row.edges[i], row.edges[i + 1], kit.clamp((t - k.start) / Math.max(0.02, k.end - k.start))); }
    return row.x1 + 4;
  };
  const peak = new Float32Array(32), fall = new Float32Array(32), knobs = new Float32Array(10).fill(0.5), loud = [0, 0];
  let voiced = -1, printed = standing(), tuned = tuning(), listed = "", seen = -1, vol = deck.volume;
  const say = (m) => { // the small line in the display: what the hand is on, or how things stand
    const h = m.press ?? m.hover, i = /^eq(\d)$/.exec(h ?? "")?.[1], db = (v) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v * 12).toFixed(1)} dB`;
    if (i !== undefined) return `${HZ[i].replace("k", " k")}${HZ[i].includes("k") ? "Hz" : " Hz"}   ${db(deck.eq[i])}`;
    const says = {
      play: playing ? "Pause" : "Play", prev: "Previous song", next: "Next song", stop: "Stop", songs: "Add songs", add: "Add songs", mute: deck.muted ? "Sound on" : "Mute", volume: `Volume ${Math.round(deck.volume * 100)}%`,
      shuffle: `Shuffle: ${deck.shuffle ? "on" : "off"}`, repeat: `Repeat: ${deck.repeat}`, themes: "Themes and players", pin: deck.pinned ? "On top of other windows" : "Keep on top", size: "Another size", close: "Close",
      time: memo.left ? "Show the time played" : "Show the time left", "panel eq": memo.eq ? "Shut the equaliser" : "Open the equaliser", "panel list": memo.list ? "Shut the playlist" : "Open the playlist", "shut eq": "Shut the equaliser", "shut list": "Shut the playlist",
      eq: `Equaliser ${deck.eqOn ? "on" : "off"}`, offer: deck.offer?.action, seek: `Go to ${kit.time(hand(m) * song.duration)}`,
    };
    if (h && says[h] && !(none && h === "seek")) return says[h];
    if (none) return "Ready";
    return `${playing ? "Playing" : "Paused"}  ${deck.at + 1} of ${deck.list.length}` + (deck.muted ? "  ·  muted" : "");
  };
  const hand = (m) => kit.clamp((m.pointer.x + 480 - WIN.main.x - SEEK.x0) / (SEEK.x1 - SEEK.x0));

  place(); show();
  return {
    frame(m) {
      // the drawings that change with the deck
      playing = m.playing;
      if (standing() !== printed) { printed = standing(); main.skin.redraw(); if (going === 1) place(); }
      if (tuning() !== tuned) { tuned = tuning(); eq.skin.redraw(); place(); }
      glide(m.dt);
      if (deck.version !== seen) { if (seen >= 0) { foot.skin.redraw(); list.skin.redraw(); place(); } seen = deck.version; listed = ""; }
      for (const p of [main, foot, eq, list]) p.answer(m);

      // bands, their falling peaks, the equaliser's knobs
      const d = feed.image.data;
      for (let i = 0; i < 32; i++) {
        const v = m.spectrum[i];
        if (v >= peak[i]) { peak[i] = v; fall[i] = -0.25; } else { fall[i] += m.dt * 1.6; peak[i] = Math.max(v, peak[i] - Math.max(0, fall[i]) * m.dt); }
        d[i * 4] = v * 255; d[i * 4 + 1] = peak[i] * 255;
        if (i < 10) { knobs[i] = kit.follow(knobs[i], (deck.eq[i] + 1) / 2, m.press ? 0.02 : 0.08, m.dt); d[i * 4 + 2] = Math.round(knobs[i] * 255); }
      }
      feed.needsUpdate = true;

      // the display
      const left = memo.left && song.duration, s = Math.max(0, left ? song.duration - m.t : m.t), min = Math.floor(s / 60), text = none ? "----" : (min > 99 ? String(Math.floor(min / 100) % 10) : "") + String(min % 100).padStart(2, "0") + String(Math.floor(s % 60)).padStart(2, "0");
      if (text !== clockText) { clockText = text; clock.redraw(); }
      clockLight.set({ show: m.playing || none ? 1 : 0.55 + 0.45 * (Math.sin(m.now * 4) > -0.4 ? 1 : 0) });
      const tell = say(m); if (tell !== hintText) { hintText = tell; hint.redraw(); }
      if (moves) { const w = nameWide + 40, round = w / 32 + 3, at = m.now % round; name.set({ off: S(at < 3 ? 0 : (at - 3) * 32) }); }
      const held = m.press === "seek", at = held ? hand(m) : m.p;
      seek.set(none ? 0 : at, held ? 2 : m.hover === "seek" ? 1 : 0, { show: none ? 0 : 1, grips: none ? 0 : 1 });
      vol = kit.follow(vol, deck.volume, 0.04, m.dt);
      volume.set(vol, m.press === "volume" ? 2 : m.hover === "volume" ? 1 : 0, { off: deck.muted ? 1 : 0 });

      if (memo.eq || going < 1) {
        const name = /^eq(\d)$/.exec(m.press ?? m.hover ?? "")?.[1];
        curve.set({ lit: on.eq ? 1 : 0 }); faders.set({ lit: on.eq ? 1 : 0, near: [name === undefined ? -9 : +name, m.press ? 2 : 1] });
      }

      if (memo.list) {
        const n = deck.list.length, first = deck.scroll, wants = `${deck.version}|${deck.at}`, out = first < base || first + ROWS + MORE + 1 > base + SPAN;
        if (wants !== listed || out) { const fresh = out ? Math.max(0, Math.floor(first) - 14) : base; if (wants !== listed || fresh !== base) { base = fresh; listed = wants; rows.redraw(); } }
        const above = WIN.list.h - now, seen = L.h - above, part = Math.min(1, (shows * ROW) / Math.max(1, n * ROW)), tall = Math.max(14, part * (seen - 6)), from = 3 + (seen - 6 - tall) * kit.clamp(first / Math.max(1, n - shows));
        table.set({ above, scroll: S(first * ROW), base, at: deck.at, count: n, near: [m.row, m.hover === "rows" ? (m.press === "rows" ? 1.8 : 1) : 0], thumb: [from, from + tall, n > shows ? 1 : 0] });
      }

      // the words
      let k = -1; while (k + 1 < lines.length && lines[k + 1].go <= m.t) k++;
      const a = lines[k], b = lines[k - 1], e = a ? kit.ease.inOut((m.t - a.go) / a.dur) : 1, was = b ? b.mid : headMid, to = a ? a.mid : headMid, pos = kit.lerp(was, to, e);
      if (k !== voiced) { voiced = k; sung = [a, b].filter(Boolean); if (a) a.slot = k % 2; if (b) b.slot = (k + 1) % 2; if (a) large.redraw(); }
      const stand = (it, w) => (it ? [it.mid, it.h / 2, kit.lerp(1 / it.grow, 1, w), w] : [0, 0, 1, 0]), far = (it, r) => (sweep(it, m.t, it.rows[r] ? r : 0) - WIDE / 2) * it.grow, voice = (it) => (it ? [far(it, 0), far(it, 1), it.slot] : [0, 0, 0]);
      const wait = a ? a.line.start - m.t : 99, rest = a && a.rest > 3 && wait > 0 ? kit.clamp((m.t - a.go) * 2) * kit.clamp(wait * 6) : 0;
      lyric.set({
        scroll: S(pos), lift: S(wordless ? 92 : 14), head: [sheet[0].y, sheet[HEAD - 1].y + sheet[HEAD - 1].h, k < 0 ? 1 : k === 0 ? 1 - e : 0, none ? 0 : sheet[0].y + sheet[0].h],
        cur: stand(a, e), old: stand(b, 1 - e), at: voice(a), was: voice(b),
        count: a ? [WIDE / 2 + (a.rows[0].x - WIDE / 2) * a.grow + 5, a.mid - (a.rows.length > 1 ? 36 : 22), Math.min(3, wait), rest] : [0, 0, 0, 0],
      });
      const o = deck.offer;
      strip.set({ part: o?.progress ?? 0, show: o && o.progress !== null ? 1 : 0 });
      loud[0] = m.bass; loud[1] = m.high;
      meter.set({ loud, show: o ? 0 : 1 }); meterNames.visible = !o;
    },
  };
}
