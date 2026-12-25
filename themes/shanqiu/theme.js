export const about = {
  name: "Carved in Spruce",
  note: "Hills carved from one plank of guitar wood; a walker no longer young crosses them with a guitar case and sits down to play when the sun goes.",
  palette: ["#e2ab62", "#4a2418", "#4fa79c", "#f4ead6"],
};

const clip = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, soft = (t) => { const x = clip(t); return x * x * (3 - 2 * x); }, ramp = (t, a, b) => soft((t - a) / (b - a));
const chance = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; }, smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };

// ---- the land, in walkers: x to the right, y up, w along the way; D is how far before the eye something lies
const XH = 15, NX = 240;
const EYE = { fov: 38.4, y: 4.3, pitch: 0.262, x: 0 }, DW = 12.6;      // the walker is this far before us
const APRON = { d: 8.55, y: -0.36, up: 0.56, k: 0.55 }, FAR = 84, THICK = 0.86;
const TALL = 1.40, STEP = 0.30, PACE = STEP * TALL, RAW = 2.62;        // RAW: how high the plank is where nobody has cut yet

/**
 * What happens when. `tops`: the first line of every refrain, there he comes to the top of a hill; `cut`: the long part without words, there the next hill is made;
 * `wonder`: he stops and scratches his head; `rests`: he sits down on the last ridge. `way(t)`: how far we have come; `still(t)`: 1 while he stands
 */
const plot = (song, end) => {
  const L = song.lines, key = (l) => l.text.replace(/\s/g, ""), parts = song.sections ?? [], loud = parts.filter((p) => p.kind === "chorus");
  const within = loud.map((c) => L.filter((l) => l.start >= c.start - 0.5 && l.start < c.end - 1)), head = within.flat().find((l) => within.filter((x) => x.some((y) => key(y) === key(l))).length > 1);
  let tops = head ? L.filter((l) => key(l) === key(head)).map((l) => l.start) : loud.map((c, i) => within[i][0]?.start ?? c.start);
  tops = tops.filter((t) => t > 12 && t < end - 14).reduce((a, t) => (a.length && t - a[a.length - 1] < 22 ? a : [...a, t]), []); if (!tops.length) tops = end > 100 ? [0.28, 0.52, 0.74].map((k) => k * end) : [0.55 * end];
  if (tops.length > 5) tops = [...tops.slice(0, 3), ...tops.slice(-2)];
  const before = (t) => { const l = L.filter((l) => l.start < t - 0.1).pop(); return L.length ? t - (l ? l.end : 0) : 28; }, big = tops.filter((t) => t > 30).sort((a, b) => before(b) - before(a) || b - a)[0], made = big && before(big) >= 9 ? big : tops[tops.length - 1], prev = Math.max(0, ...tops.filter((t) => t < made));
  const room = Math.min(before(made) >= 9 ? before(made) - 0.4 : 13, 32, (made - prev) * 0.6), cut = room > 9 ? { t0: made - room, t1: made - 0.8, top: made, calm: before(made) >= 9 } : null;
  const over = L.length ? L[L.length - 1].end : end * 0.84, last = tops[tops.length - 1]; let rests = end - over > 14 ? over + Math.min(16, (end - over) * 0.27) : end - 10; rests = Math.min(Math.max(rests, last + 17), end - 6);
  const l0 = L.length === 54 ? L[9] : L.length ? L.reduce((a, l) => (Math.abs(l.start - end * 0.2) < Math.abs(a.start - end * 0.2) ? l : a)) : { start: end * 0.2 }, wonder = l0.start + 0.4;
  const calm = Math.min(6.4, end * 0.05), stops = [...tops.map((t) => ({ t, until: t + calm, kind: "top" })), ...(cut ? [{ t: cut.t0 + 1.4, until: cut.t0 + Math.max(2.4, Math.min(room * 0.44, room - 9.4)), kind: "cut" }] : []), { t: rests, until: end + 999, kind: "rest" }];
  if (wonder > 9 && stops.every((s) => wonder > s.until + 6 || wonder < s.t - 13)) stops.push({ t: wonder, until: wonder + 6.2, kind: "wonder" });
  stops.sort((a, b) => a.t - b.t);
  // he sets a foot down on every beat, or on every other one if the song is fast
  let beat = (song.bpm > 40 ? song.bpm : 90) / 60; while (beat > 1.95) beat /= 2; while (beat < 0.98) beat *= 2; const v0 = Math.min(beat, 330 / end / PACE) * PACE, R = 0.9, legs = []; let from = 0, s = 0;
  for (const p of stops) {      // every leg ends where he stands right over one foot
    const T = Math.max(1.9, p.t - from), a = from ? R : 0, n = Math.max(1, Math.round((s + v0 * (T - (a + R) / 2)) / PACE - 0.62)), to = (n + 0.62) * PACE; legs.push({ from, T, a, s, to, v: (to - s) / (T - (a + R) / 2), until: p.until, kind: p.kind }); s = to; from = p.until;
  }
  const leg = (t) => { let i = legs.length - 1; while (i > 0 && t < legs[i].from) i--; return legs[i]; };
  const way = (t) => { const g = leg(t), x = clip(t - g.from, g.from ? 0 : -9, g.T), a = !g.a ? x : x < g.a ? x * x / (2 * g.a) : x - g.a / 2, b = Math.max(0, x - g.T + R); return g.s + g.v * (a - b * b / (2 * R)); };
  const still = (t) => { const g = leg(t), x = t - g.from; return x >= g.T ? 1 : Math.max(g.a ? 1 - ramp(x, 0, 0.16) : 0, ramp(x, g.T - 0.16, g.T)); };
  return { tops, cut, wonder: stops.find((p) => p.kind === "wonder"), rests, way, still, over, stops, beat };
};

/** the land itself: hills in turn from the left (the way goes over their shoulder) and from the right, the river round their feet; behind every top lies another land */
const country = (plan, LEN) => {
  const at = (t) => plan.way(t) + DW, tw = plan.tops.map(at), last = at(plan.rests), w0 = plan.cut ? at(plan.cut.t0 + 2) + 2.3 : 1e9, made = plan.cut ? at(plan.cut.top) : 1e9;
  const HILLS = [], big = [13.4, ...tw, last].filter((w, i, a) => !i || w - a[i - 1] > 9); let id = 0;
  const hill = (w, side, main, near) => { const i = id++, h = (n) => chance(i * 7.3 + n), o = { w, side, main, high: main ? 2.62 + 0.15 * h(2) : 2.55 + 0.8 * h(2), lean: 0.30 + 0.25 * h(3), bow: main ? 0.7 : 0.8 + 0.8 * h(4), at: h(5) * 6.28, near: near ?? 4.9 + 1.2 * h(6), far: main ? 6.2 : 4.4 + 1.6 * h(7), nose: side < 0 ? 4.4 + 0.5 * h(8) : 1.9 + 0.5 * h(8), off: 0 }; HILLS.push(o); if (main) o.off = w - crest(o, pathX(w)); return o; };
  big.forEach((w, i) => { hill(w, -1, i > 0, i ? Math.min(8.6, (w - big[i - 1]) * 0.42, w === made ? w - w0 - 0.7 : 9) : undefined); const next = big[i + 1] ?? LEN + 20, gap = next - w, n = big[i + 1] ? 2 * Math.max(1, Math.round(gap / 17.2)) : 2 * Math.ceil(gap / 17.2); for (let k = 1; k < n; k++) hill(w + gap * k / n + (chance(id * 3.7) - 0.5) * 1.8, k % 2 ? 1 : -1, false); });
  // three other lands: round domes; a lake with islands; and valleys cut down to the rosewood
  const lands = tw.map((w, i) => ({ from: w + 4, to: i + 1 < tw.length ? Math.min(tw[i + 1] - 8, w0 + 60) : last - 9, kind: i === tw.length - 1 ? 3 : i ? 2 : 1 })), DOMES = [], lake = lands.find((l) => l.kind === 2), pool = lake && lake.to - lake.from > 14 ? { w: lake.from + 12.5, x: 6.9, a: 5.1, b: 8.8, isles: [[4.1, 1.6, 0.62], [5.6, -3.4, 0.95], [3.9, -5.2, 0.42]] } : null, rose = lands.find((l) => l.kind === 3);
  for (const l of lands) if (l.kind === 1) for (let w = l.from; w < l.to; w += 4.3) for (let k = -2; k <= 2; k++) { const i = DOMES.length, h = (n) => chance(i * 5.9 + n + 77); DOMES.push({ x: k * 4.5 + 2.2 * (Math.round(w / 4.3) % 2) + (h(1) - 0.5) * 1.6, w: w + (h(2) - 0.5) * 1.8, r: 2.1 + 0.9 * h(3), high: 0.75 + 0.75 * h(4) }); }
  const inLand = (w, kind) => { const l = lands.find((x) => x.kind === kind); return l ? ramp(w, l.from, l.from + 5) * (1 - ramp(w, l.to - 5, l.to)) : 0; };
  let hint = 0; const phase = (w) => { let i = clip(hint, 0, HILLS.length - 2); while (i > 0 && w < HILLS[i].w) i--; while (i < HILLS.length - 2 && w > HILLS[i + 1].w) i++; hint = i; return i + (w - HILLS[i].w) / (HILLS[i + 1].w - HILLS[i].w); };
  const river = (w) => 3.55 + (1.95 + 0.45 * inLand(w, 1)) * Math.cos(Math.PI * phase(w)) + 0.25 * Math.sin(w * 0.31), bank = (w) => 0.62 + 0.14 * Math.sin(w * 0.37 + 1);
  /** how far it is to the water, on it less than 0 */
  const shore = (x, w, rx = river(w), slope = (river(w + 0.1) - river(w - 0.1)) / 0.2) => {
    let d = (Math.abs(x - rx) - bank(w)) / Math.hypot(1, slope);
    if (pool && Math.abs(w - pool.w) < 16) { const e = (Math.hypot((x - pool.x) / pool.a, (w - pool.w) / pool.b) - 1 + 0.05 * Math.sin(w * 1.1) + 0.04 * Math.sin(w * 2.3 + x)) * pool.a; d = smin(d, e, 1.2); for (const [a, b, r] of pool.isles) d = Math.max(d, r - Math.hypot(x - a, (w - pool.w - b) * 0.8)); }
    return d;
  };
  const heightAt = (x, w, wet = shore(x, w)) => {
    let y = 0; const p = Math.floor(phase(w)), dome = inLand(w, 1);
    for (let i = Math.max(0, p - 1); i <= Math.min(HILLS.length - 1, p + 2); i++) y = smax(y, hillAt(HILLS[i], x, w) * (HILLS[i].main ? 1 : 1 - 0.45 * dome), 0.35);
    if (dome > 0) for (const o of DOMES) { if (Math.abs(o.w - w) > o.r || Math.abs(o.x - x) > o.r) continue; const d = 1 - ((o.x - x) ** 2 + (o.w - w) ** 2) / (o.r * o.r); if (d > 0) y = smax(y, dome * o.high * d * d * (3 - 2 * d), 0.4); }
    y = y * ramp(wet, -0.1, pool && Math.abs(w - pool.w) < 9 ? 1.3 : 1.9) + 0.10 * Math.sin(x * 0.9 + w * 0.35) * ramp(wet, 0, 2);
    if (w > w0) y = Math.min(y, RAW - 0.04);
    // a low stump beside the way on the last ridge, as high as a stool
    const e = Math.hypot(x - seat[0], w - seat[1]); return e < 0.62 ? mix(y, seat[2], 1 - ramp(e, 0.22, 0.37)) : y;
  };
  let seat = [0, -99, 0]; { const x = pathX(last) + SEAT.back * TALL * Math.sin(SEAT.turn), w = last - SEAT.back * TALL * Math.cos(SEAT.turn); const y = heightAt(pathX(last), last); seat = [x, w, y + SEAT.high * TALL]; }
  return { HILLS, tw, last, w0, made, rose, pool, lands, river, bank, shore, heightAt, seat };
};
const pathX = (w) => -0.25 + 0.5 * Math.sin(w * 0.13) + 0.25 * Math.sin(w * 0.29 + 2);
const crest = (h, x) => h.w + h.off + h.side * h.lean * x + h.bow * Math.sin(x * 0.42 + h.at) + 0.34 * Math.sin(x * 1.25 + h.at * 3) - 0.25 * Math.max(0, h.side * x);
const hillAt = (h, x, w) => {
  const d = w - crest(h, x), a = d < 0 ? h.near : h.far, u = 1 - (Math.sqrt(d * d + 0.012) - 0.11) / a;
  if (u <= 0) return 0;
  const out = h.side < 0 ? h.nose - x : x - h.nose;                       // from its foot at the river outwards
  if (out <= 0) return 0;
  const e = h.main ? ramp(out, 0, 4.4) * 0.80 + ramp(out, 4.6, 9) * 0.24 - ramp(out, 10.5, 17) * 0.5 : h.side < 0 ? ramp(out, 0, 5.2) * 0.46 + ramp(out, 4.2, 9.6) * 0.62 - ramp(out, 10.5, 17) * 0.55 + 0.05 * Math.sin(out * 1.1 + h.at) : ramp(out, 0, 5.5) * 1.02 - ramp(out, 5.5, 11.5) * 0.55;
  return h.high * e * (0.55 * u * u * (3 - 2 * u) + 0.45 * u ** 1.5);
};
/** the far end of the plank comes up, so that one looks over it; while he climbs it falls away behind the hill */
const BEND = { up: 0.00082, tilt: 0 }, bend = (D) => { const a = Math.max(0, D - 14); return BEND.up * a * a - BEND.tilt * a * a / (a + 4); };
const apron = (D) => APRON.y + (D - APRON.d) * APRON.up;
/** the outline from above, like the side of a guitar: [D, left, right] */
const PLAN = [[8.55, 5.5, 5.35], [9.6, 6.1, 6.0], [10.8, 6.15, 6.3], [12.2, 5.1, 6.15], [14.0, 4.45, 5.6], [16.4, 5.3, 5.2], [19.5, 8.1, 6.3], [23, 9.9, 9.0], [28, 11.0, 11.2], [35, 11.7, 12.6], [44, 12.4, 13.4], [56, 13.4, 13.8], [70, 13.8, 13.2], [84, 12.6, 11.6]];
/** the front is round as the lower end of a guitar: how much further off the skin begins towards the sides */
const round = (u, D) => 2.3 * Math.abs(u) ** 3.7 * (1 - ramp(D, APRON.d, 17));
const planAt = (D) => { let i = 0; while (i < PLAN.length - 2 && D > PLAN[i + 1][0]) i++; const P = (k) => PLAN[clip(k, 0, PLAN.length - 1)], a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2), f = clip((D - b[0]) / (c[0] - b[0])), g = (k) => { const m0 = (c[k] - a[k]) / (c[0] - a[0] || 1) * (c[0] - b[0]), m1 = (d[k] - b[k]) / (d[0] - b[0] || 1) * (c[0] - b[0]), f2 = f * f, f3 = f2 * f; return (2 * f3 - 3 * f2 + 1) * b[k] + (f3 - 2 * f2 + f) * m0 + (3 * f2 - 2 * f3) * c[k] + (f3 - f2) * m1; }; return [g(1), g(2)]; };

// <walker>
// ---- the walker, a hand high, cut from maple with a knife: lengths in his own height, x to his right as we see him from behind, y up, z towards us
const V = { add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mix: (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), len: (a) => Math.hypot(...a), norm: (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); }, cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] };
/** a joint between two ends, bent towards `way` */
const joint = (a, b, l1, l2, way) => { const d = V.sub(b, a), l = Math.min(V.len(d), (l1 + l2) * 0.9995), u = V.norm(d), k = (l1 * l1 - l2 * l2 + l * l) / (2 * l), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)), s = V.norm(V.add(way, u, -V.dot(way, u))); return V.add(V.add(a, u, k), s, h); };
const square = (a, to) => V.norm(V.add(a, to, -V.dot(a, to)));                                  // a, made upright on `to`
const SEAT = { turn: -2.30, back: 0.30, high: 0.16, box: [-0.62, 0.06], lies: -1.85 };                                              // where he sits in the end: turned to us and to the evening sun, a little behind the place where he stood, on something low
const BONES = { thigh: 0.245, shin: 0.235, upper: 0.165, fore: 0.150 }, MID = 0.31, DOWN = 0.62;    // a foot is on the ground for DOWN of a double step; at MID he stands right over it
/**
 * How he stands at a point of his walk. `turns`: how many double steps he has made; `ground(x, z)`: the height of the wood around him (his height = 1);
 * `track(z)`: how far the way has gone sideways there; `yaw`: where the way goes; `look`: how much his body turns away from it; `step`: length of one step;
 * `slope`: how steep it goes up before him; `rest` 0…1: he stands, his weight on one leg; `scratch` 0…1: he wonders; `spring`: how light his step is; `sit`: seconds since he began to sit down
 */
const gait = ({ turns, ground, track = () => 0, yaw, look = 0, step, slope, rest = 0, scratch = 0, spring = 0, sit = -1, beat = 0, done = 0 }) => {
  const swivel = ramp(sit, 1.2, 2.9); if (sit >= 0) { yaw = mix(yaw, SEAT.turn, swivel); look = mix(look, 0, swivel); }      // before he sits he turns round, with three small steps
  const turned = (a) => { const c = Math.cos(a), s = Math.sin(a); return (x, y, z) => [x * c + z * s, y, -x * s + z * c]; }, along = turned(yaw), body = yaw + look, out = turned(body);
  const phase0 = ((turns % 1) + 1) % 1, on = Math.abs(phase0 - MID) < 0.25 ? -1 : 1;                 // which leg carries him when he stands
  const climb = clip(slope, -0.6, 0.6), foot = (side) => {
    const f = (((turns + (side > 0 ? 0.5 : 0)) % 1) + 1) % 1; let z, up = 0, pitch = 0;
    if (f < DOWN) { const k = f / DOWN; z = mix(-1, 1, k) * step * DOWN; pitch = -0.40 * (1 - ramp(k, 0, 0.15)) + 0.80 * ramp(k, 0.72, 1); up = 0.026 * ramp(k, 0.76, 1); }
    else { const k = (f - DOWN) / (1 - DOWN), e = k * k * (3 - 2 * k); z = mix(1, -1, e) * step * DOWN; up = 0.026 * (1 - k) + (0.066 + 0.10 * Math.max(0, climb) + 0.05 * spring) * Math.sin(Math.PI * Math.min(1, k * 1.06)); pitch = mix(0.80, -0.40, ramp(k, 0.05, 0.85)); }
    const free = side !== on ? rest : 0; z = z * (1 - rest) - 0.035 * free; up *= 1 - rest; if (sit >= 0) up += 0.050 * Math.max(0, side * Math.sin(Math.PI * 3 * swivel)); pitch *= 1 - rest;
    const s = along(side * (0.058 + 0.026 * free), 0, 0), at = [track(z) + s[0], 0, z + s[2] - 0.01], g = ground(at[0], at[2]), toe = V.add(along(side * (0.024 + 0.030 * free), 0, -0.10), [0, 0, 0]), g2 = ground(at[0] + toe[0], at[2] + toe[2]) - g;
    const heel = [at[0], g + up + 0.026, at[2]], tip = V.norm([toe[0], g2 * (1 - Math.min(1, up * 8)) - 0.105 * Math.tan(pitch), toe[2]]);
    if (pitch > 0) heel[1] += 0.095 * Math.sin(pitch) * 0.9;
    return { heel, ankle: V.add(heel, [0, 0.042, 0]), toe: V.add(heel, tip, 0.092), g };
  };
  const L = foot(-1), R = foot(1), w = (turns - 0.06) * Math.PI * 2, walks = 1 - rest, sway = Math.sin(w) * walks - on * rest * 1.15, bob = Math.cos(2 * w - 0.35) * walks;       // sway > 0: over his left leg
  const low = Math.min(L.g, R.g) * 0.62 + Math.max(L.g, R.g) * 0.38, lean = 0.10 + 0.52 * Math.max(0, climb) + 0.16 * Math.min(0, climb) - 0.075 * rest;
  const hip = V.add(out(-0.027 * sway, 0, 0.02 + 0.10 * lean), [0, low + 0.490 + 0.012 * spring * Math.abs(Math.sin(w)) - 0.017 * bob - 0.03 * Math.abs(climb), 0]);
  const spine = V.norm(out(0.045 * sway, 1, -Math.tan(lean))), twist = body + 0.15 * Math.sin(w) * walks, side = square([Math.cos(twist), (0.06 * walks + 0.075 * rest) * sway, -Math.sin(twist)], spine), back = V.norm(V.cross(side, spine));
  const chest = V.add(hip, spine, 0.300), hipSide = out(1, -0.13 * sway, -0.12 * Math.sin(w) * walks), hl = V.add(hip, hipSide, -0.056), hr = V.add(hip, hipSide, 0.056), fwd = out(0, 0.15, -1);
  const kneeL = joint(hl, L.ankle, BONES.thigh, BONES.shin, V.add(fwd, out(-0.22, 0, 0))), kneeR = joint(hr, R.ankle, BONES.thigh, BONES.shin, V.add(fwd, out(0.22, 0, 0)));
  const shL = V.add(chest, side, -0.112), shR = V.add(chest, side, 0.112), swing = Math.sin(w + 0.4) * walks;
  // the right hand hangs and swings; the left one holds the strap
  const crown = V.add(V.add(V.add(chest, spine, 0.140), back, -0.022 - 0.012 * bob), side, 0.016 * scratch);
  let handR = V.add(shR, out(0.050, -0.286 + 0.018 * Math.abs(swing), -0.02 + 0.120 * swing)), handL = V.add(V.add(chest, side, -0.070), V.add(back, spine, 0.55), -0.090);
  if (scratch > 0) handR = V.mix(handR, V.add(V.add(V.add(crown, side, 0.056), spine, 0.052 + 0.012 * beat), back, 0.030), scratch);
  const elR = joint(shR, handR, BONES.upper, BONES.fore, V.add(out(0.75 + 0.6 * scratch, -0.1 + 0.25 * scratch, 0), back, 0.7 * (1 - scratch))), elL = joint(shL, handL, BONES.upper, BONES.fore, V.add(out(-0.9, -0.5, 0), back, 0.5));
  // the coat is heavy: its hem comes after the hips by a third of a step. The case hangs slantwise on it, its neck beside his right shoulder
  const late = Math.sin(w - 1.0) * walks - on * rest * 0.5, under = V.mix(V.mix(kneeL, kneeR, 0.5), hip, 0.30), hem = V.add(under, out(-0.022 * late, -0.012 - 0.008 * Math.cos(2 * w - 1.6) * walks, 0.030));
  const rock = 0.70 + 0.050 * Math.sin(w - 1.1) * walks, neck = V.norm(V.add(V.add(spine, side, Math.tan(rock)), back, -0.03)), wide = square(side, neck);
  const p = { hip, chest, spine, side, back, hem, crown, hl, hr, kneeL, kneeR, ankL: L.ankle, ankR: R.ankle, heelL: L.heel, heelR: R.heel, toeL: L.toe, toeR: R.toe, shL, shR, elL, elR, handL, handR, caseAt: V.add(V.add(V.add(hip, spine, 0.200), side, -0.038), back, 0.128), caseUp: neck, caseWide: wide };
  p.lute = p.caseAt; p.luteUp = neck; p.luteWide = wide;
  if (sit < 0) return p;
  // ---- he sits down: the case comes off and lies beside him, he turns to the evening and sits, opens it, and takes the instrument on his knee
  const off = ramp(sit, 0.0, 1.4), down = ramp(sit, 2.7, 4.2), taken = ramp(sit, 5.0, 6.7), reach = Math.sin(Math.PI * taken), q = {}, O = turned(SEAT.turn), away = (x, y, z) => O(x, y, z + SEAT.back), floor = (x, z) => { const a = away(x, 0, z); return ground(a[0], a[2]); }, seat = floor(0, 0), at = (x, y, z) => { const a = away(x, 0, z); return [a[0], seat + y, a[2]]; };
  { const [x, z] = SEAT.box, dx = Math.sin(SEAT.lies), dz = -Math.cos(SEAT.lies), g = ground(x, z), slope = (ground(x + 0.2 * dx, z + 0.2 * dz) - ground(x - 0.2 * dx, z - 0.2 * dz)) / 0.4; q.caseUp = V.norm([dx, slope, dz]); q.caseWide = square([-dz, 0, dx], q.caseUp); q.caseAt = [x, g + 0.040, z]; }
  q.hip = at(0, 0.078, 0.02); q.spine = V.norm(O(0.03 + 0.42 * reach * 0.8, 1, -0.24 - 0.02 * Math.sin(beat * 3.1))); q.side = square(O(1, 0, 0), q.spine); q.back = V.norm(V.cross(q.side, q.spine)); q.chest = V.add(q.hip, q.spine, 0.290);
  q.crown = V.add(V.add(V.add(q.chest, q.spine, 0.135), q.back, -0.046 + 0.040 * done), q.side, -0.024 * (1 - done)); q.hl = V.add(q.hip, q.side, -0.060); q.hr = V.add(q.hip, q.side, 0.060);
  // his right leg lies out in front of him, the left knee is up and carries the instrument's waist
  for (const [k, x, z, out] of [["L", -0.085, -0.215, 0.9], ["R", 0.110, -0.365, 1.5]]) { const a = away(x, 0, z), g = floor(x, z), t = away(x * (1 + 0.25 * out), 0, z - 0.090), g2 = floor(x * (1 + 0.25 * out), z - 0.090), up = k === "R" ? 0.045 : 0; q["heel" + k] = [a[0], g + 0.026, a[2]]; q["toe" + k] = [t[0], g2 + 0.026 + up, t[2]]; q["ank" + k] = [a[0], g + 0.066, a[2]]; q["knee" + k] = joint(k === "L" ? q.hl : q.hr, q["ank" + k], BONES.thigh, BONES.shin, O(k === "L" ? -0.12 : 0.30, 1, -0.4)); }
  q.shL = V.add(q.chest, q.side, -0.112); q.shR = V.add(q.chest, q.side, 0.112); q.hem = V.add(V.add(q.hip, q.back, 0.022), [0, -0.062, 0]);
  q.lute = V.add(V.add(V.add(q.hip, q.spine, 0.155), q.back, -0.172), q.side, 0.030); q.luteUp = V.norm(V.add(V.add(q.side.map((x) => -x), q.spine, 0.42), q.back, 0.02)); q.luteWide = square(V.add(q.spine, q.back, 0.16), q.luteUp);
  const r = {}; for (const k in q) r[k] = V.mix(p[k], q[k], k.startsWith("case") ? off : down);
  r.caseAt = V.add(r.caseAt, [0, 0.05, 0], Math.sin(Math.PI * off)); r.spine = V.norm(r.spine); r.side = square(r.side, r.spine); r.back = V.norm(V.cross(r.side, r.spine)); r.caseUp = V.norm(r.caseUp); r.caseWide = square(r.caseWide, r.caseUp);
  r.lute = V.add(V.mix(r.caseAt, q.lute, taken), [0, 0.16, 0], reach); r.luteUp = V.norm(V.mix(r.caseUp, q.luteUp, taken)); r.luteWide = square(V.mix(r.caseWide, q.luteWide, taken), r.luteUp);
  // both hands are on it: the left one goes along the neck, the right one plucks over the hole
  const face = V.norm(V.cross(r.luteUp, r.luteWide)), front = V.dot(face, r.back) < 0 ? 1 : -1, near = (sh, a) => { const d = V.sub(a, sh), l = V.len(d); return V.add(sh, d, Math.min(1, 0.308 / l)); }, hold = ramp(sit, 4.4, 5.2);
  const lap = [V.add(V.mix(r.hl, r.kneeL, 0.8), r.spine, 0.075), V.add(V.mix(r.hr, r.kneeR, 0.7), r.spine, 0.075)], onNeck = V.add(V.add(r.lute, r.luteUp, 0.285 + 0.034 * Math.sin(beat * 0.9)), face, front * 0.014), onHole = V.add(V.add(V.add(r.lute, r.luteUp, -0.045), face, front * 0.056), r.luteWide, 0.020 * Math.cos(beat * 6.283) * taken - 0.004);
  r.handL = near(r.shL, V.mix(V.mix(p.handL, lap[0], down), onNeck, hold)); r.handR = near(r.shR, V.mix(V.mix(p.handR, lap[1], down), onHole, hold));
  r.elL = joint(r.shL, r.handL, BONES.upper, BONES.fore, V.add(V.add(V.mix(r.side, r.side, 1).map((x) => -x * 0.8), r.spine, -0.9), r.back, 0.1)); const over = V.add(V.add(V.add(r.lute, r.luteUp, -0.165), r.luteWide, 0.135), face, front * 0.030), bent = joint(r.shR, r.handR, BONES.upper, BONES.fore, V.add(V.add(r.side, r.spine, 0.05), r.back, 0.75)); r.elR = V.mix(bent, V.add(r.shR, V.norm(V.sub(over, r.shR)), 0.185), hold * taken);
  r.down = down; r.open = ramp(sit, 4.0, 5.2);
  return r;
};
const PARTS = ["hip", "chest", "spine", "side", "back", "hem", "crown", "hl", "hr", "kneeL", "kneeR", "ankL", "ankR", "heelL", "heelR", "toeL", "toeR", "shL", "shR", "elL", "elR", "handL", "handR", "caseAt", "caseUp", "caseWide", "lute", "luteUp", "luteWide"];
const FIGURE = `
  fn cone3(p: vec3f, a: vec3f, b: vec3f, ra: f32, rb: f32) -> f32 { let v = b - a; let w = p - a; let h = clamp(dot(w, v) / dot(v, v), 0.0, 1.0); return length(w - v * h) - mix(ra, rb, h); }
  /** a limb that is fuller before its middle, as a calf is */
  fn limb(p: vec3f, a: vec3f, b: vec3f, ra: f32, rb: f32, full: f32) -> f32 { let v = b - a; let w = p - a; let h = clamp(dot(w, v) / dot(v, v), 0.0, 1.0); return (length(w - v * h) - mix(ra, rb, h) - full * exp(-pow((h - 0.30) * 4.0, 2.0))) * 0.94; }
  fn blob(p: vec3f, r: vec3f) -> f32 { let k = length(p / r); return (k - 1.0) * min(r.x, min(r.y, r.z)); }
  fn near2(a: vec2f, b: vec2f) -> vec2f { return select(b, a, a.x < b.x); }
  /** his guitar in its case, seen from behind: width across, height along the neck */
  fn body0(q: vec2f) -> f32 { return smin(length(vec2f(q.x, (q.y + 0.125) * 1.06)) - 0.124, length(vec2f(q.x, (q.y - 0.062) * 1.02)) - 0.092, 0.070); }
  fn outline0(q: vec2f) -> f32 { let neck = sdBox(q - vec2f(0.0, 0.25), vec2f(0.028 + 0.03 * (q.y - 0.25), 0.15), 0.012); return smin(body0(q), smin(neck, sdBox(q - vec2f(0.0, 0.375), vec2f(0.038, 0.046), 0.016), 0.02), 0.035); }
  /** distance, and what it is: 1 coat, 2 trousers, 3 shoes, 4 hair, 5 skin, 6 case, 7 its rim, 8 the instrument, 9 its neck */
  fn man(p: vec3f) -> vec2f {
    var d = vec2f(limb(p, u.hl, u.kneeL, 0.066, 0.050, 0.004), 2.0); d = near2(vec2f(limb(p, u.kneeL, u.ankL, 0.048, 0.042, 0.010), 2.0), d); d = near2(vec2f(limb(p, u.hr, u.kneeR, 0.066, 0.050, 0.004), 2.0), d); d = near2(vec2f(limb(p, u.kneeR, u.ankR, 0.048, 0.042, 0.010), 2.0), d);
    let hemL = u.ankL + (u.kneeL - u.ankL) * 0.10; let hemR = u.ankR + (u.kneeR - u.ankR) * 0.10; d = near2(vec2f(min(cone3(p, hemL, u.ankL, 0.044, 0.046), cone3(p, hemR, u.ankR, 0.044, 0.046)), 2.0), d);
    d = near2(vec2f(min(cone3(p, u.heelL, u.toeL, 0.033, 0.026), cone3(p, u.heelR, u.toeR, 0.033, 0.026)), 3.0), d);
    // the coat, from the hem up to the shoulders: a bell of thick cloth, one deep fold down the back
    let top = u.chest + u.spine * 0.045; let ax = top - u.hem; let len0 = length(ax); let up = ax / len0; let w = p - u.hem; let t = dot(w, up) / len0; let x0 = normalize(u.side - up * dot(u.side, up)); let z0 = cross(x0, up);
    let tt = clamp(t, 0.0, 1.0); let belly = tt * tt * (3.0 - 2.0 * tt); let waist = exp(-pow((tt - 0.56) * 4.4, 2.0)); let shoulder = smoothstep(0.84, 1.05, t);
    let ra = mix(mix(0.158, 0.122, u.down), 0.142, belly) - 0.030 * waist - 0.108 * shoulder; let rb = mix(mix(0.138, 0.104, u.down), 0.086, belly) - 0.014 * waist - 0.045 * shoulder;
    let q2 = vec2f(dot(w, x0), dot(w, z0)); let low = 1.0 - smoothstep(0.0, 0.62, tt); let behind = step(0.0, q2.y); let vent = q2.x - 0.016 + 0.020 * tt;
    let fold = low * behind * (0.030 * exp(-abs(vent) * 46.0) - 0.013 * smoothstep(0.0, 0.010, vent) * exp(-max(vent, 0.0) * 20.0)) + 0.009 * low * sin(q2.x * 34.0 + 0.6) * (1.0 - exp(-abs(vent) * 22.0));
    let e = (length(q2 / vec2f(ra, rb)) - 1.0) * min(ra, rb) * 0.82 + fold * 0.8;
    var coat = max(e, max(-t * len0, (t - 1.0) * len0));
    coat = smin(coat, min(cone3(p, u.shL, u.elL, 0.054, 0.046), cone3(p, u.shR, u.elR, 0.054, 0.046)), 0.032); coat = min(coat, min(cone3(p, u.elL, mix(u.elL, u.handL, 0.84), 0.046, 0.039), cone3(p, u.elR, mix(u.elR, u.handR, 0.84), 0.046, 0.039)));
    d.x = max(d.x, min(t * len0 - 0.008, 0.050 - e));       // his legs end under the coat
    if (u.down > 0.02) {      // when he sits, its skirts lie over his thighs and behind him on the wood
      let wd = u.down; coat = smin(coat, min(cone3(p, u.hl, mix(u.hl, u.kneeL, 0.60), 0.074 * wd, 0.070 * wd), cone3(p, u.hr, mix(u.hr, u.kneeR, 0.56), 0.074 * wd, 0.068 * wd)), 0.022);
      coat = smin(coat, cone3(p, u.hip + u.back * 0.040 - vec3f(0.0, 0.020, 0.0), u.hip + u.back * 0.100 - vec3f(0.0, 0.046, 0.0), 0.075 * wd, 0.050 * wd), 0.050);
    }
    coat = min(coat, cone3(p, u.chest + u.spine * 0.034, u.chest + u.spine * 0.070, 0.062, 0.050));       // the collar
    d = near2(vec2f(coat, 1.0), d);
    let skin0 = min(cone3(p, u.handL, u.handL + normalize(u.handL - u.elL) * 0.030, 0.027, 0.022), cone3(p, u.handR, u.handR + normalize(u.handR - u.elR) * 0.034, 0.027, 0.021));
    let h = p - u.crown; let hq = vec3f(dot(h, u.side), dot(h, u.spine), dot(h, u.back));
    d = near2(vec2f(min(skin0, blob(hq - vec3f(0.0, -0.004, -0.006), vec3f(0.053, 0.070, 0.062))), 5.0), d); d = near2(vec2f(blob(vec3f(abs(hq.x) - 0.056, hq.y + 0.008, hq.z + 0.002), vec3f(0.012, 0.021, 0.015)), 5.0), d); d = near2(vec2f(cone3(p, u.chest + u.spine * 0.05, u.crown + u.back * 0.008, 0.037, 0.037), 5.0), d);
    // short hair, cropped at the neck and round the ears
    let crop = 0.0035 * sin(atan2(hq.z, hq.x) * 13.0 + hq.y * 40.0); let ears = 0.030 - length(vec2f(hq.y + 0.012, hq.z + 0.006)); let hair = max(blob(hq - vec3f(0.0, 0.008, 0.004), vec3f(0.060, 0.070, 0.069)) - crop, max(-0.036 - hq.y, max(-0.030 - hq.z - hq.y * 0.7, select(-1.0, ears, abs(hq.x) > 0.034)))); d = near2(vec2f(hair, 4.0), d);
    let c = p - u.caseAt; let cn = cross(u.caseWide, u.caseUp); let g = vec2f(dot(c, u.caseWide), dot(c, u.caseUp)); let o = outline0(g); let z = dot(c, cn); let ex = vec2f(o + 0.014, abs(z) - 0.030); let box = min(max(ex.x, ex.y), 0.0) + length(max(ex, vec2f(0.0))) - 0.014;
    if (u.open < 0.01) { d = near2(vec2f(box, select(6.0, 7.0, abs(abs(z) - 0.030) < 0.0060 && o > -0.012)), d); }
    else {      // the case lies open: a shell with green cloth in it, and its lid
      let up0 = select(-1.0, 1.0, cn.y > 0.0); let zz = z * up0;
      let hollow = max(o + 0.013, -(zz + 0.026)); let s1 = max(max(o, abs(zz + 0.014) - 0.022), -hollow);
      let hx = u.hinge * 0.128; let an = u.open * 1.85; let a1 = (g.x - hx) * -sign(u.hinge); let b1 = zz - 0.009; let a2 = a1 * cos(an) + b1 * sin(an); let b2 = b1 * cos(an) - a1 * sin(an); let g2 = vec2f(hx - sign(u.hinge) * a2, g.y); let o2 = outline0(g2);
      let s2 = max(max(o2, abs(b2 - 0.013) - 0.013), -max(o2 + 0.013, b2 - 0.019));
      d = near2(vec2f(s1 * 0.9, select(select(6.0, 10.0, o < -0.0115), 7.0, zz > 0.0055)), d); d = near2(vec2f(s2 * 0.9, select(select(6.0, 10.0, o2 < -0.0115 && b2 < 0.0215), 7.0, b2 < 0.0025)), d);
    }
    if (u.sits > 0.5) {
      let l = p - u.lute; let ln = cross(u.luteWide, u.luteUp); let s = vec2f(dot(l, u.luteWide), dot(l, u.luteUp)) * 0.94; let zl = dot(l, ln); let bo = vec2f(body0(s) + 0.012, abs(zl) - 0.028); d = near2(vec2f(min(max(bo.x, bo.y), 0.0) + length(max(bo, vec2f(0.0))) - 0.004, 8.0), d);
      let zn = abs(zl * select(-1.0, 1.0, dot(ln, u.back) < 0.0) - 0.024) - 0.012; let nk = min(sdBox(s - vec2f(0.0, 0.20), vec2f(0.0135, 0.190), 0.003), sdBox(s - vec2f(0.0, 0.410), vec2f(0.021 + 0.05 * (s.y - 0.41), 0.040), 0.005)); d = near2(vec2f(max(nk, zn), 9.0), d);
    }
    return d;
  }
  fn grey(p: vec3f, k: f32) -> vec3f { let e = vec2f(k, -k); return normalize(e.xyy * man(p + e.xyy).x + e.yyx * man(p + e.yyx).x + e.yxy * man(p + e.yxy).x + e.xxx * man(p + e.xxx).x); }
  fn paint(p: vec2f, uv: vec2f) -> vec4f {
    let j = u.dot * 0.25; let a = look0(p + vec2f(-j, -j * 0.4)); let b = look0(p + vec2f(j * 0.4, -j)); let c = look0(p + vec2f(j, j * 0.4)); let d = look0(p + vec2f(-j * 0.4, j)); let k = a.a + b.a + c.a + d.a;
    return vec4f((a.rgb * a.a + b.rgb * b.a + c.rgb * c.a + d.rgb * d.a) / max(k, 0.001), k * 0.25);
  }
  fn look0(p: vec2f) -> vec4f {
    let sc = 1.0 / u.size; let mid = vec3f(u.box.x, 0.52, 0.0); let o = mid + (u.camR * p.x + u.camU * p.y) * sc - u.camF * 0.9; let px = u.dot * sc;
    var t = 0.30; var best = 9.0; var tb = 0.0; var hit = false;
    if (sdBox(vec2f(p.x * sc, p.y * sc), vec2f(u.box.y, 0.64), 0.1) > 0.0) { return vec4f(0.0); }
    for (var i = 0; i < 38; i++) { let d = man(o + u.camF * t).x; if (d < best) { best = d; tb = t; } if (d < 0.0012) { hit = true; break; } t += d * 0.94; if (t > 1.65) { break; } }
    let a = select(clamp(1.0 - best / px, 0.0, 1.0), 1.0, hit); if (a <= 0.004) { return vec4f(0.0); }
    let q = o + u.camF * tb; let m = man(q).y; let n0 = grey(q, 0.004); let n1 = grey(q, 0.018);
    // the knife leaves planes, not curves
    let k = select(2.1, 2.9, m == 4.0 || m == 6.0); let n = normalize(mix(n0, normalize(round(n1 * k + 0.23) / k + 0.0001), 0.55));
    var sh = 1.0; var s = 0.03; for (var i = 0; i < 9; i++) { let e = man(q + n0 * 0.012 + u.sun * s).x; sh = min(sh, 0.35 + e / (s * 0.22)); s += clamp(e, 0.018, 0.09); } sh = clamp(sh, 0.0, 1.0) * u.lit;
    let l = max(dot(n, u.sun), 0.0) * sh; let hv = normalize(u.sun - u.camF); let sp = pow(max(dot(n, hv), 0.0), 22.0) * sh;
    let line = noise(vec2f(q.x * 95.0 + q.z * 60.0, q.y * 11.0)); let low = clamp((q.y) * 2.2, 0.0, 1.0);
    let crease = clamp(man(q + n0 * 0.030).x / 0.030, 0.0, 1.0);      // folds and corners hold a little dark
    var c = vec3f(0.86, 0.735, 0.545); c = select(c, vec3f(0.215, 0.120, 0.066), m == 2.0); c = select(c, vec3f(0.050, 0.022, 0.014), m == 3.0); c = select(c, vec3f(0.335, 0.315, 0.295), m == 4.0); c = select(c, vec3f(0.76, 0.460, 0.270), m == 5.0); c = select(c, vec3f(0.115, 0.024, 0.016), m == 6.0); c = select(c, vec3f(0.80, 0.700, 0.500), m == 7.0); c = select(c, vec3f(0.060, 0.026, 0.016), m == 9.0); c = select(c, vec3f(0.050, 0.170, 0.125), m == 10.0);
    if (m == 8.0) { let l0 = q - u.lute; let s0 = vec2f(dot(l0, u.luteWide), dot(l0, u.luteUp)); let z1 = dot(l0, cross(u.luteWide, u.luteUp)); c = select(vec3f(0.210, 0.050, 0.024), vec3f(0.88, 0.560, 0.240), abs(z1) > 0.026); let up1 = step(0.026, abs(z1)); c = mix(c, vec3f(0.018, 0.009, 0.007), step(length(s0 - vec2f(0.0, 0.012)), 0.034) * up1); c = mix(c, vec3f(0.070, 0.028, 0.016), step(max(abs(s0.x) - 0.045, abs(s0.y + 0.130) - 0.010), 0.0) * up1); c = mix(c, vec3f(0.86, 0.76, 0.56), step(-0.010, body0(s0 * 0.94) + 0.012) * up1); }
    c *= 0.86 + 0.26 * line; let sky = 0.5 + 0.5 * n.y;
    var r = c * (mix(u.shade * vec3f(1.0, 0.92, 0.8), u.shade * vec3f(1.95, 1.95, 1.75), sky) * (0.55 + 0.45 * low) * (0.45 + 0.55 * crease) + u.warm * l * 0.94 * (0.75 + 0.25 * crease)); r += vec3f(1.0, 0.88, 0.68) * sp * select(0.08, 0.22, m == 6.0 || m == 3.0);
    let e = vec3f(1.0) - exp(-r * 1.25); return vec4f(pow(clamp(e / (1.0 - exp(-1.4)), vec3f(0.0), vec3f(1.0)), vec3f(0.4545)), a);
  }`;
// </walker>
export default function ({ THREE, TSL, kit }) {
  const T = TSL, song = kit.song, lines = song.lines, end = Math.max(1, song.duration);
  const plan = plot(song, end), way = plan.way, LEN = Math.ceil(way(end) + FAR + 14), NW = Math.min(4096, LEN * 8), land3 = country(plan, LEN), { river, bank, shore, heightAt } = land3;

  // ---- the whole way, baked once: height, its two slopes, distance to the river's bank
  const h = new Float32Array(NX * NW), dw = LEN / NW, dx = 2 * XH / NX, half4 = (data, w, h) => { const t = kit.keep(new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.HalfFloatType)); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }, f16 = THREE.DataUtils.toHalfFloat, land = (() => {
    const out = new Uint16Array(NX * NW * 4), wet = new Float32Array(NX * NW);
    for (let j = 0; j < NW; j++) { const w = (j + 0.5) * dw, rx = river(w), sl = (river(w + 0.1) - river(w - 0.1)) / 0.2; for (let i = 0; i < NX; i++) { const x = -XH + (i + 0.5) * dx, d = shore(x, w, rx, sl); wet[j * NX + i] = d; h[j * NX + i] = heightAt(x, w, d); } }
    for (let j = 0; j < NW; j++) for (let i = 0; i < NX; i++) {
      const k = j * NX + i, a = h[j * NX + Math.max(0, i - 1)], b = h[j * NX + Math.min(NX - 1, i + 1)], u = h[Math.max(0, j - 1) * NX + i], v = h[Math.min(NW - 1, j + 1) * NX + i];
      out[k * 4] = f16(h[k]); out[k * 4 + 1] = f16((b - a) / (2 * dx)); out[k * 4 + 2] = f16((v - u) / (2 * dw)); out[k * 4 + 3] = f16(wet[k]);
    }
    return half4(out, NX, NW);
  })();

  // ---- the plank ahead that nobody has cut yet. A gouge goes over it twice, stroke by stroke in the beat: when each place is cut, how much wood lies on it now, and how much after the first time
  const cut = (() => {
    const c = plan.cut, j0 = c ? Math.max(0, Math.floor((land3.w0 - 0.6) / dw)) : 0, rows = c ? Math.min(NW - j0, Math.ceil((FAR + 4) / dw)) : 1, v = new Float32Array(NX * rows * 4), out = new Uint16Array(NX * rows * 4), strokes = new Map(), long = c ? c.t1 - c.t0 : 1, ticks = Math.max(8, Math.round(long * plan.beat * 2)), D = 0.42 / long;
    if (c) {
      const layer = (x, w, turn, L, W, salt, tau) => {
        const cs = Math.cos(turn), sn = Math.sin(turn), a = x * cs + w * sn, b = w * cs - x * sn, j = Math.floor(b / W), s = chance(j * 3.1 + salt) * L, i = Math.floor((a + s) / L), id = chance(i * 12.7 + j * 5.3 + salt), ac = (i + 0.5) * L - s, bc = (j + 0.5) * W, xc = ac * cs - bc * sn, wc = ac * sn + bc * cs, t = Math.floor(tau(Math.max(0, wc - land3.w0) + 0.16 * Math.abs(xc) + 1.5 * (id - 0.5)) * ticks) / ticks, name = ((j + 4000) * 8192 + i + 4000) * 8 + salt;
        if (!strokes.has(name)) strokes.set(name, { t, x: xc, w: wc, dx: cs * L / 2, dw: sn * L / 2, big: W, id });
        return [t + 0.34 / long * ((a + s) / L - i), (b / W - j) * 2 - 1];
      };
      const first = (k) => (k < 15 ? 0.05 + 0.47 * Math.max(0, k) / 15 : 0.52 + 0.36 * Math.min(1, (k - 15) / 70)), second = (k) => (k < 15 ? 0.22 + 0.52 * Math.max(0, k) / 15 : 0.74 + 0.20 * Math.min(1, (k - 15) / 70));
      for (let j = 0; j < rows; j++) for (let i = 0; i < NX; i++) {
        const x = -XH + (i + 0.5) * dx, w = (j0 + j + 0.5) * dw, k = (j * NX + i) * 4, a0 = Math.max(0, RAW - h[(j0 + j) * NX + i]) * ramp(w, land3.w0, land3.w0 + 0.24), far = w > land3.w0 + 26;
        const [t1, v1] = layer(x, w, 0.44, far ? 5 : 3.3, far ? 1.5 : 0.98, far ? 3 : 1, first), [t2, v2] = layer(x, w, -0.52, far ? 4 : 2.3, far ? 1.2 : 0.66, far ? 4 : 2, second);
        v[k] = t1; v[k + 1] = Math.max(t2, t1 + 0.04); v[k + 2] = a0; v[k + 3] = clip(a0 * 0.42 + 0.17 - 0.22 * (1 - v1 * v1), 0, a0); }
      // a blade leaves clean flanks: the borders between two strokes are drawn out a little
      const line = new Float32Array(Math.max(NX, rows)); for (const [q, turns] of [[0, 2], [1, 2], [3, 1]]) for (let n = 0; n < turns; n++) for (const [many, len, a, b] of [[rows, NX, NX * 4, 4], [NX, rows, 4, NX * 4]]) for (let j = 0; j < many; j++) { for (let i = 0; i < len; i++) line[i] = v[j * a + i * b + q]; for (let i = 0; i < len; i++) v[j * a + i * b + q] = (line[Math.max(0, i - 2)] + 2 * line[Math.max(0, i - 1)] + 3 * line[i] + 2 * line[Math.min(len - 1, i + 1)] + line[Math.min(len - 1, i + 2)]) / 9; }
      for (let k = 0; k < v.length; k++) { if (k % 4 === 3) v[k] = Math.min(v[k], v[k - 1]); out[k] = f16(v[k]); }
    }
    const S0 = [...strokes.values()].filter((s) => s.w < land3.w0 + 17 && Math.abs(s.x) < 6.5 && s.w > land3.w0 - 0.4).sort((a, b) => a.t - b.t);
    /** how much wood still lies on a place of the grid */
    const on = (k, tau) => { const a = v[k + 2]; if (a <= 0) return 0; const p = ramp(tau, v[k], v[k] + D), q = ramp(tau, v[k + 1], v[k + 1] + D); return mix(mix(a, v[k + 3], p), 0, q); };
    return { texture: half4(out, NX, rows), strokes: S0, long, D, j0, rows, tau: (t) => (c ? (t - c.t0) / long : 2), state: { tau: 2 }, on, w0: j0 * dw, w1: (j0 + rows) * dw };
  })();
  const S = T.uniform(0), Y = T.uniform(0), TAU0 = T.uniform(2), TILT = T.uniform(0);
  const lift = (x, w) => {
    const a = clip((x + XH) / (2 * XH) * NX - 0.5, 0, NX - 1.001), b = clip(w / LEN * NW - 0.5, 0, NW - 1.001), i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, k = j * NX + i; let y = (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + NX] * (1 - u) + h[k + NX + 1] * u) * v;
    const tau = cut.state.tau, r = j - cut.j0; if (tau < 1 && r >= 0 && r < cut.rows - 1) { const q = (r * NX + i) * 4, n = NX * 4; y += (cut.on(q, tau) * (1 - u) + cut.on(q + 4, tau) * u) * (1 - v) + (cut.on(q + n, tau) * (1 - u) + cut.on(q + n + 4, tau) * u) * v; }
    return y;
  };
  const bare = (x, w) => { const t = cut.state.tau; cut.state.tau = 2; const y = lift(x, w); cut.state.tau = t; return y; };
  const at = { s: 0, y: 0 }, surface = (x, D) => smin(lift(x, at.s + D) - at.y + bend(D), apron(D), APRON.k);

  // ---- the words. A line is drawn once, and how deep a knife goes in every stroke is measured: a groove is as deep as it is wide
  const PAGE = { w: 1408, h: 352, per: 168, mid: 9.50, rows: [0.47, -0.47], one: 0.0 }, STEEP = Math.hypot(1, APRON.up);
  const zh = !/[ぁ-んァ-ヶ]/.test(lines.map((l) => l.text).join("")), SERIF = zh ? '"Songti SC", "Songti TC", "Hiragino Mincho ProN", "Noto Serif CJK SC", serif' : '"Hiragino Mincho ProN", "Songti SC", "ThreeTunes Mincho", "Noto Serif CJK JP", serif', HEAVY = zh ? 900 : 600;
  const breakAt = (c) => {
    let best = 0, cost = Infinity; const whole = new Set([0]); if (typeof Intl !== "undefined" && Intl.Segmenter) { let n = 0; for (const w of new Intl.Segmenter(zh ? "zh" : "ja", { granularity: "word" }).segment(c.join(""))) whole.add(n += [...w.segment].length); }      // rather not in the middle of a word
    for (let i = 2; i < c.length - 1; i++) {
      if (/[、。，．！？!?」』）)ー〜っゃゅょぁぃぅぇぉッャュョァィゥェォ…\s]/.test(c[i]) || /[「『（(]/.test(c[i - 1])) continue;
      const here = Math.abs(i / c.length - 0.5) * 8 + (/\s/.test(c[i - 1]) ? -3 : /[a-z]/i.test(c[i - 1]) && /[a-z]/i.test(c[i]) ? 9 : /[ぁ-ん]/.test(c[i - 1]) && !/[ぁ-ん]/.test(c[i]) ? 0.6 : 2.2) + (!zh ? 0 : /[是在還还卻却也就但而又都把被讓让給给與与和跟]/.test(c[i]) ? -0.9 : 0) + (!zh ? 0 : /[的了著着過过得地]/.test(c[i]) ? 6 : /[一不沒没這这那每幾几兩两個个上下是在]/.test(c[i - 1]) ? 1.5 : 0) + (whole.size > 1 && !whole.has(i) ? 4 : 0);
      if (here < cost) { cost = here; best = i; }
    }
    return best;
  };
  let pen = null; kit.canvas(PAGE.w, PAGE.h, (g) => { pen = g; }, 1);
  const across = new Float32Array(PAGE.w * PAGE.h), px = new Uint8Array(PAGE.w * PAGE.h);
  const take = (d, o) => { for (let i = 0; i < d.length / 4; i++) px[o + i] = d[i * 4 + 3]; };
  /** how far it is to the edge of a letter along the row, */
  const along = (y0, y1) => { const { w } = PAGE; for (let y = y0; y < y1; y++) {
    let d = 0; const o = y * w;
    for (let x = 0; x < w; x++) { const a = px[o + x] / 255; d = a < 0.5 ? a : Math.min(99, d + 1); across[o + x] = a < 0.5 ? 0 : d - 0.5; }
    d = 0; for (let x = w - 1; x >= 0; x--) { const a = px[o + x] / 255; d = a < 0.5 ? a : Math.min(99, d + 1); if (a >= 0.5) across[o + x] = Math.min(across[o + x], d - 0.5); }
  } };
  /** and then in every direction: the letter's cover and its depth go into the picture */
  const deep = (bytes, y0, y1) => { const { w, h } = PAGE; for (let y = y0; y < y1; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, a = px[i], k = ((h - 1 - y) * w + x) * 4; let best = 0;
    if (a >= 128) {
      best = across[i] ** 2;
      for (let s = 1; s < 15 && (s - 0.5) ** 2 < best; s++) for (let j = y - s; j <= y + s; j += 2 * s) { if (j < 0 || j >= h) continue; const q = j * w + x, e = across[q], v = px[q] < 128 ? (s - 0.5 + px[q] / 255 * 0.5) ** 2 : e * e + s * s; if (v < best) best = v; }
      best = Math.sqrt(best);
    }
    bytes[k] = a; bytes[k + 1] = Math.min(255, best * 17); bytes[k + 3] = 255;
  } };
  /** the same in small steps, a few thousandths of a second each: a line is made ready while the one before it is sung. In the end it says where each letter stands: [row, left, right] in units of the land */
  const engrave = function* (text, bytes) {
    const { w, h, per } = PAGE, c = [...text], em = 150, g = pen, ends = [];
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); g.fillStyle = "#fff"; g.strokeStyle = "#fff"; g.lineJoin = "round"; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.font = `${HEAVY} ${em}px ${SERIF}`;
    const wide = c.map((x) => (/\s/.test(x) ? 0.42 : g.measureText(x).width / em + 0.06)), sum = (a, b) => wide.slice(a, b).reduce((p, x) => p + x, 0), cut = sum(0) > 9.2 ? breakAt(c) : 0, parts = cut ? [[0, cut], [cut, c.length]] : [[0, c.length]];
    if (cut) while (parts[0][1] > 1 && /\s/.test(c[parts[0][1] - 1])) parts[0][1]--;
    for (const [k, [a, b]] of parts.entries()) {
      const all = sum(a, b), size = Math.min(cut ? (k ? 0.63 : 0.67) : 0.70, (cut && k ? 5.05 : 7.0) / all), v = cut ? PAGE.rows[k] : PAGE.one; let x = -all * size / 2;
      for (let i = a; i < b; i++) {
        const mid = x + wide[i] * size / 2; g.setTransform(size * per / em, 0, 0, size * per * 1.26 / em, w / 2 + mid * per, h / 2 - v * per); g.lineWidth = zh ? 5 : 6; g.fillText(c[i], 0, em * 0.36); g.strokeText(c[i], 0, em * 0.36);
        ends[i] = [k, x, x + wide[i] * size]; x += wide[i] * size;
        if (i % 4 === 3) { g.getImageData(0, 0, 1, 1); yield; }      // the reading makes it draw what it has so far
      }
    }
    for (let y = 0; y < h; y += h / 4) { yield; take(g.getImageData(0, y, w, h / 4).data, y * w); }
    for (let y = 0; y < h; y += h / 4) { yield; along(y, y + h / 4); }
    for (let y = 0; y < h; y += h / 11) { yield; deep(bytes, y, y + h / 11); }
    return ends;
  };
  const slip = () => { const b = new Uint8Array(PAGE.w * PAGE.h * 4), t = kit.keep(new THREE.DataTexture(b, PAGE.w, PAGE.h)); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return { b, t, text: "", ends: [], line: null, work: null }; };
  const slips = [slip(), slip()];
  slips.forEach((s, i) => { const l = lines[i]; if (!l) return; s.line = l; s.text = l.text; const work = engrave(l.text, s.b); let q = work.next(); while (!q.done) q = work.next(); s.ends = q.value; });      // the first two are ready before the song begins
  /** how far along its two rows a line has been sung, in units of the land */
  const sungTo = (s, t) => { const to = [-9, -9]; if (!s.line) return to; s.ends.forEach(([k, a, b], i) => { const c = s.line.chars[i]; if (c && t >= c.start) to[k] = mix(a, b, clip((t - c.start) / Math.max(0.05, c.end - c.start))); }); if (s.ends.length && s.ends[s.ends.length - 1]?.[0] === 1 && to[1] > -9) to[0] = 9; return to; };

  // the sun goes over the land in the course of the song: [share of the song, direction, its colour, the colour of the shade]
  const DAY = [[0, [-0.90, 0.36, -0.10], [1.90, 1.66, 1.38], [0.154, 0.126, 0.114]], [0.26, [-0.86, 0.42, -0.06], [1.90, 1.64, 1.30], [0.148, 0.119, 0.106]], [0.46, [-0.93, 0.31, -0.16], [2.05, 1.66, 1.20], [0.104, 0.082, 0.082]], [0.60, [-0.88, 0.36, -0.18], [2.00, 1.62, 1.18], [0.116, 0.090, 0.088]], [0.66, [0.80, 0.44, -0.12], [1.95, 1.54, 1.06], [0.130, 0.098, 0.090]], [0.86, [0.92, 0.30, -0.14], [2.25, 1.40, 0.72], [0.124, 0.080, 0.080]], [0.93, [0.94, 0.25, -0.12], [2.36, 1.32, 0.60], [0.128, 0.078, 0.080]], [1, [0.97, 0.125, -0.06], [2.60, 1.20, 0.44], [0.150, 0.082, 0.086]]];
  const SUN = [0, 1, 0], day = (p, climb = 0, crown = 0, front = 0) => { let i = 0; while (i < DAY.length - 2 && p > DAY[i + 1][0]) i++; const a = DAY[i], b = DAY[i + 1], k = clip((p - a[0]) / (b[0] - a[0])); const d0 = V.mix(a[1], b[1], k); V.norm([d0[0], d0[1] - 0.10 * climb + 0.10 * crown, d0[2] - 0.11 * climb + 0.62 * front]).forEach((v, j) => { SUN[j] = v; }); const lies = (SUN[1] + SUN[2] * APRON.up) / Math.hypot(1, APRON.up), dim = Math.min(1, 0.66 / (Math.max(0.05, lies) * mix(a[2][0], b[2][0], k))); return { sun: [...SUN], warm: V.mix(a[2], b[2], k).map((x) => x * dim * (1 - 0.10 * climb + 0.08 * crown)), shade: V.mix(a[3], b[3], k) }; };
  day(0);
  const LIT = { eye: [EYE.x, EYE.y, 0], sun: [0, 1, 0], warm: [1, 1, 1], shade: [0.1, 0.1, 0.1], old: 0, fresh: 0, tau: 2, tilt: 0, dusk: [-99, 0, 0] }, duskN = T.uniform(new THREE.Vector3(-99, 0, 0)), sunN = T.uniform(new THREE.Vector3()), warmN = T.uniform(new THREE.Vector3()), shadeN = T.uniform(new THREE.Vector3());
  /** the line up to which the shadow of the land behind us to the right has come */
  const NIGHT = `fn noon(q: vec3f, k: vec3f) -> f32 { let a = max(0.0, -q.z - 14.0); let edge = k.x + k.y * q.x + ${BEND.up} * a * a + 0.13 * sin(q.z * 0.62 + q.x * 0.20) + 0.07 * sin(q.z * 1.45 - q.x * 0.33 + 1.0); return smoothstep(-0.07, 0.07, q.y - edge); }`;
  const v3 = (a) => `vec3f(${a.map((x) => x.toFixed(4)).join(", ")})`;
  const SURFACE = `
    fn bend(D: f32) -> f32 { let a = max(0.0, D - 14.0); return ${BEND.up} * a * a - u.tilt * a * a / (a + 4.0); }
    fn apron(D: f32) -> f32 { return ${APRON.y} + (D - ${APRON.d}) * ${APRON.up.toFixed(3)}; }`;
  const world = kit.layer({ fov: EYE.fov, at: [EYE.x, EYE.y, 0], look: [EYE.x, EYE.y - Math.tan(EYE.pitch), -1], near: 2, far: 140 });

  const LIGHT = `
    ${SURFACE}
    ${NIGHT}
    fn ground(x: f32, w: f32) -> vec4f { return tex.land(vec2f(x / ${(2 * XH).toFixed(1)} + 0.5, w / ${LEN}.0)); }
    /** the wood that still lies on the land: how much, and how far the cutting has come: 0 raw, 1 cut once, 2 done */
    fn uncut(x: f32, w: f32) -> vec2f {
      if (u.tau > 1.0 || w < ${cut.w0.toFixed(4)} || w > ${cut.w1.toFixed(4)}) { return vec2f(0.0, 2.0); }
      let v = tex.cuts(vec2f(x / ${(2 * XH).toFixed(1)} + 0.5, (w - ${cut.w0.toFixed(4)}) / ${(cut.w1 - cut.w0).toFixed(4)})); let a = smoothstep(v.x, v.x + ${cut.D.toFixed(5)}, u.tau); let b = smoothstep(v.y, v.y + ${cut.D.toFixed(5)}, u.tau);
      return vec2f(mix(mix(v.z, v.w, a), 0.0, b), select(2.0, a + b, v.z > 0.02));
    }
    fn high(x: f32, D: f32) -> f32 { let a = ground(x, u.s + D).x + uncut(x, u.s + D).x - u.y + bend(D); let b = apron(D); let h = max(${APRON.k} - abs(a - b), 0.0) / ${APRON.k}; return min(a, b) - h * h * ${(APRON.k * 0.25).toFixed(4)}; }
    /** the carved skin at a place: height and its slopes along x and D */
    fn skin(x: f32, D: f32) -> vec3f {
      var g = ground(x, u.s + D).xyz; if (u.tau <= 1.0 && u.s + D > ${(cut.w0 - 0.1).toFixed(3)}) { let w = u.s + D; let e = 0.09 + D * 0.0010; g += vec3f(uncut(x, w).x, (uncut(x + e, w).x - uncut(x - e, w).x) / (2.0 * e), (uncut(x, w + e).x - uncut(x, w - e).x) / (2.0 * e)); }
      let a = g.x - u.y + bend(D); let b = apron(D); let h = max(${APRON.k} - abs(a - b), 0.0) / ${APRON.k};
      let share = select(0.5 * h, 1.0 - 0.5 * h, a < b); let k = max(0.0, D - 14.0);
      return vec3f(min(a, b) - h * h * ${(APRON.k * 0.25).toFixed(4)}, g.y * share, (g.z + ${(2 * BEND.up).toFixed(5)} * k - u.tilt * (k * k + 8.0 * k) / ((k + 4.0) * (k + 4.0))) * share + ${APRON.up.toFixed(3)} * (1.0 - share));
    }
    fn shade0(q: vec3f, j: f32) -> f32 {
      var lit = 1.0; var s = 0.42 + 0.10 * j;
      for (var i = 0; i < 16; i++) { let c = q + u.sun * s; let e = c.y - high(c.x, -c.z); lit = min(lit, 0.5 + 0.5 * e / (s * 0.055 + 0.01)); s = s * 1.17 + 0.10; }
      return smoothstep(0.0, 1.0, lit);
    }
    // ---- wood. Two halves of one plank, opened like a book and glued along the middle; the rings are leaning shells in it
    fn rings(q: vec3f) -> f32 {          // q: x, height in the plank, along the grain. How many years from the heart
      let a = abs(q.x + 0.35); let wave = (noise(vec2f(q.x * 0.16 + 4.0, q.z * 0.050)) - 0.5) * 1.5 + (noise(vec2f(q.x * 0.55, q.z * 0.17 + 9.0)) - 0.5) * 0.30;
      return (q.y * 0.86 + a * 0.36 + 0.018 * a * a + wave) * 11.0;
    }
    fn spruce(q: vec3f, r: f32, fr: f32, px: f32, calm: f32, old0: f32) -> vec4f {      // rgb, and how dark the year is here (late wood)
      let n = floor(r); let f = r - n; let h = hash1(n + 3.0); let edge0 = 0.50 + 0.22 * h;
      let late = smoothstep(edge0 - 0.30, 0.93, f) * (1.0 - smoothstep(0.955 - fr, 0.985 + fr, f)); let many = noise(vec2f(r * 0.17, 5.0)); let old = noise(vec2f(r * 0.61, 1.0));
      let line = mix(late * (0.55 + 0.75 * h), 0.36, smoothstep(0.30, 0.85, fr));
      let fibre = noise(vec2f(q.x * 46.0 + q.y * 31.0, q.z * 1.9)) * 0.6 + noise(vec2f(q.x * 121.0 + q.y * 83.0, q.z * 4.0)) * 0.4;
      let cloud = noise(vec2f(q.x * 0.8 + q.y, q.z * 0.21));
      var c = mix(mix(vec3f(0.95, 0.710, 0.405), vec3f(0.80, 0.430, 0.135), old0), mix(vec3f(0.85, 0.565, 0.270), vec3f(0.60, 0.265, 0.062), old0), clamp(0.9 * many + 0.5 * cloud - 0.2, 0.0, 1.0));
      c = mix(c, mix(vec3f(0.420, 0.180, 0.050), vec3f(0.230, 0.060, 0.012), old0), line * (0.30 + 0.62 * old) * (1.0 - 0.45 * calm));
      c *= 1.0 + (fibre - 0.5) * 0.34 * smoothstep(0.030, 0.006, px);
      return vec4f(c, line);
    }
    fn tone(c: vec3f) -> vec3f { let e = vec3f(1.0) - exp(-c * 1.25); return pow(clamp(e / (1.0 - exp(-1.25 * 1.12)), vec3f(0.0), vec3f(1.0)), vec3f(0.4545)); }
    fn pearl(p: vec2f, v: vec3f, l: f32, lit: f32, px: f32) -> vec3f {
      let near0 = smoothstep(0.045, 0.012, px); let piece = voronoi(p * vec2f(1.15, 0.62)); let id = piece.z * 17.0; let q = rot(p, piece.z * 3.0) + id;
      let warp = vec2f(noise(q * 1.7), noise(q * 1.7 + 7.0)) * 1.5; let grow = noise(q * vec2f(0.9, 2.2) + warp); let silk = noise(q * vec2f(26.0, 3.0) + warp * 6.0); let fine = noise(q * vec2f(3.4, 11.0) + warp * 3.0);
      let look = dot(v.xz, vec2f(2.6, 1.2)) * (0.6 + piece.z) + piece.z * 5.0; let film = grow * 3.4 + look + 0.25 * fine;
      let a = 0.5 + 0.5 * sin(TAU * film); let b = 0.5 + 0.5 * sin(TAU * (film * 0.5 + 0.2)); let layer = grow * 9.0 + fine * 0.8; let growth = smoothstep(0.10 + 0.10 * (1.0 - near0), 0.0, abs(fract(layer) - 0.5)) * near0;
      var c = mix(vec3f(0.010, 0.070, 0.100), vec3f(0.050, 0.330, 0.290), a); c = mix(c, vec3f(0.018, 0.105, 0.330), smoothstep(0.55, 1.0, b) * 0.70); c = mix(c, vec3f(0.250, 0.520, 0.260), smoothstep(0.80, 1.0, a) * 0.45);
      let rose = smoothstep(0.945, 1.0, 0.5 + 0.5 * sin(TAU * (film * 0.5 + 0.62))); c = mix(c, vec3f(0.66, 0.190, 0.250), rose * 0.62); c *= 1.0 - 0.72 * growth;
      let flash = pow(0.5 + 0.5 * sin(TAU * (look * 0.8 + grow * 1.2)), 7.0) * (0.35 + 0.85 * silk); let seam = smoothstep(0.010, 0.010 + px * 1.5 + 0.02, piece.y - piece.x);
      return (c * (0.40 + 0.80 * l) * (0.78 + 0.44 * silk) + vec3f(0.42, 0.92, 0.78) * flash * (0.06 + 0.46 * lit)) * (0.45 + 0.55 * seam);
    }
    /** strokes of a gouge: shallow hollows side by side. The two slopes, and how near the ridge between two of them is */
    fn gouge(p: vec2f) -> vec3f {
      let i = floor(p); let f = p - i; var a = 9.0; var b = 9.0; var v = vec2f(0.0);
      for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let g = vec2f(f32(x), f32(y)); let o = g + vec2f(0.5) + (hash22(i + g) - 0.5) * vec2f(0.55, 0.9) - f; let d = dot(o, o); if (d < a) { b = a; a = d; v = o; } else if (d < b) { b = d; } } }
      return vec3f(v, sqrt(b) - sqrt(a));
    }`;

  // ---- six strings: from their pins over a nut of bone on the rim, over a bridge on the shoulder of the front, and then from hill to hill. They are taut: straight in the air, and they break only over bone
  const HUB = [4.10, 9.97, 0.335], NUT = { x: -4.05, gap: 0.165, in: 0.030, high: 0.150 }, frontAt = (x) => { const [l, r] = planAt(APRON.d); return APRON.d + round(2 * (x + l) / (l + r) - 1, APRON.d); };
  const BRIDGE = { D: 11.15, x: -3.02, gap: 0.150 }, RIDGES = land3.HILLS.filter((h) => h.side < 0).map((h) => { const x = -2.15 + 0.15 * Math.sin(h.w * 0.4), w = crest(h, x) - 0.05; return { x, w, h }; });
  const cords = (() => {
    const N = 128, half = new Uint16Array(N * 4), t = half4(half, N, 1), M = 150, F = 16, all = F + M + 1;
    const pos = new Float32Array(6 * all * 2 * 3), uv = new Float32Array(6 * all * 2 * 2), idx = [], g = kit.keep(new THREE.BufferGeometry()), lane = Array.from({ length: M }, (_, j) => BRIDGE.D * (83.7 / BRIDGE.D) ** (j / (M - 1)));
    for (let i = 0; i < 6; i++) for (let j = 1; j < all; j++) { const a = (i * all + j - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2).setUsage(THREE.DynamicDrawUsage)); g.setIndex(idx);
    const flat = (p) => p.y - bend(p.D) - 0.0016 * p.D * p.D, slant = (x, D) => surface(x + 0.5, D) - surface(x - 0.5, D);      // a string gives way a little over every saddle, so the upper hull is taken on ground that is bowed a little
    const hull = (P) => { const out = []; for (const p of P) { while (out.length > 1) { const a = out[out.length - 2], b = out[out.length - 1]; if ((b.q - a.q) * (p.D - a.D) > (p.q - a.q) * (b.D - a.D)) break; out.pop(); } out.push(p); } return out; };
    /** how high a saddle has to be for all six strings to pass over the ground round about it */
    const over = (x, D, gap, tilt, least) => { let y = surface(x, D) + least; if (D < 34) for (const o of [-2.5, 0, 2.5]) for (const e of [-0.8, -0.4, 0, 0.4, 0.8]) y = Math.max(y, surface(x + o * gap, D + e) - tilt * o * gap + 0.13 * (1 - Math.abs(e) * 0.25)); return y; };
    /** a saddle that comes to the cut front goes down with the shoulder between the two */
    const down = (x, D) => { if (D > 13.8) return D; let e = Math.max(D, 9), a = lift(x, at.s + e) - at.y - apron(e); while (a > 0 && e < 14.5) { const n = lift(x, at.s + e + 0.15) - at.y - apron(e + 0.15); if (n <= 0) return Math.max(D, e + 0.15 * a / (a - n)); a = n; e += 0.15; } return Math.max(D, e > 9 ? e : D); };
    let calm = 9; const holds = () => {
      const D0 = frontAt(NUT.x) + NUT.in, nut = { D: D0, x: NUT.x, y: apron(D0) + NUT.high, gap: NUT.gap, tilt: 0 }, B = { D: BRIDGE.D, x: BRIDGE.x, y: over(BRIDGE.x, BRIDGE.D, BRIDGE.gap, slant(BRIDGE.x, BRIDGE.D), 0.40), gap: BRIDGE.gap, tilt: slant(BRIDGE.x, BRIDGE.D), bone: 1 }, P = [];
      for (const r of RIDGES) { let D = r.w - at.s, on = 1, x = r.x; if (D < B.D - 4 || D > 81) continue; if (D < B.D + 6) for (let k = 0; k < 4; k++) { on = ramp(D, B.D, B.D + 3.2); x = mix(B.x, r.x, on); D = down(x, crest(r.h, x) - 0.05 - at.s); } if (D <= B.D + 0.02) continue; const gap = mix(B.gap, 0.135, on), tilt = slant(x, D); P.push({ D, x, y: over(x, D, gap, tilt, mix(0.40, 0.33, on)), gap, tilt, bone: 1 }); }
      if (cut.state.tau < 1) for (let j = 0; j < 6; j++) { const w = land3.w0 + 0.42 + j * 1.7, e = w - at.s; if (e <= B.D + 0.02 || e > 81) continue; const x = mix(B.x, -2.15, ramp(e, B.D, B.D + 3.2)), k = clip((lift(x, w) - bare(x, w)) / 0.8); P.push({ D: e, x, y: surface(x, e) + 0.31 * k, gap: 0.135, tilt: 0, bone: k, spare: 1 }); }      // on the raw plank a bone for a while, until the wood under it is cut
      P.push({ D: 83.7, x: -2.15, y: surface(-2.15, 83.7) + 0.22, gap: 0.135, tilt: 0, bone: 1 }); P.sort((a, b) => a.D - b.D); for (const p of [B, ...P]) p.q = flat(p);
      let H = hull([B, ...P]);
      // the posts stand as high as the strings need to pass over the wood between them
      const clear = (a, b, fast) => { for (let j = 1; j < 14; j++) { const k = j / 14, D = mix(a.D, b.D, k), x = mix(a.x, b.x, k), gap = mix(a.gap, b.gap, k); for (const o of [-2.5, 0, 2.5]) { const v = surface(x + o * gap, D) + 0.05 - mix(a.y + a.tilt * o * a.gap, b.y + b.tilt * o * b.gap, k); if (v <= 0) continue; if (fast) b.y += v / Math.max(0.3, k); else { const w = k * k + (1 - k) ** 2; a.y += v * (1 - k) / w; b.y += v * k / w; } } } };
      for (let turn = 0; turn < 2; turn++) { clear(nut, B, true); clear(B, H[1]); if (H[2] && H[1].D < 30) clear(H[1], H[2]); clear(nut, B, true); for (const p of H) p.q = flat(p); H = hull([B, ...P]); }
      calm = Math.abs(B.y - calm) > 0.7 ? B.y : kit.follow(calm, B.y, 0.10, NOW.dt); B.y = calm;
      const line = (D) => { let i = 0; while (i < H.length - 2 && D > H[i + 1].D) i++; const a = H[i], b = H[i + 1]; return mix(a.y - bend(a.D), b.y - bend(b.D), (D - a.D) / (b.D - a.D)) + bend(D); };
      for (const p of P) p.bone *= 1 - clip((line(p.D) - p.y) / 0.25); H.forEach((p, i) => { if (p.spare && H[i + 1]) { const a = H[i - 1], b = H[i + 1]; p.bone *= ramp((p.y - a.y) / (p.D - a.D) - (b.y - p.y) / (b.D - p.D), 0.02, 0.10); } }); for (const p of P) if (p.spare && !H.includes(p)) p.bone = 0;
      return { nut, H, bones: [B, ...P].filter((p) => p.D < 84 && p.bone > 0.02) };
    };
    const lay = (swing, modes) => {
      const { nut, H, bones } = holds(), S = [nut, ...H], eye = LIT.eye; let k = 0, n = 0;
      const where = (D) => { let i = 0; while (i < S.length - 2 && D > S[i + 1].D) i++; return i; };
      for (let j = 0; j < N; j++) { const D = Math.max(APRON.d * (FAR / APRON.d) ** ((j + 0.5) / N), nut.D), i = where(D), a = S[i], b = S[i + 1], f = (D - a.D) / (b.D - a.D); half[j * 4] = f16(mix(a.x, b.x, f)); half[j * 4 + 1] = f16(mix(a.y - bend(a.D), b.y - bend(b.D), f) + bend(D)); half[j * 4 + 2] = f16(mix(a.gap, b.gap, f)); }
      t.needsUpdate = true;
      const Ds = [...lane]; for (const h of H.slice(1)) { if (h.D > 83) continue; let b = 1; for (let j = 1; j < M - 1; j++) if (Math.abs(lane[j] - h.D) < Math.abs(lane[b] - h.D)) b = j; Ds[b] = h.D; }
      for (let i = 0; i < 6; i++) {
        const o0 = i - 2.5, nx = NUT.x + o0 * NUT.gap, nD = frontAt(nx) + NUT.in, first = { ...nut, x: NUT.x, D: nD, y: apron(nD) + NUT.high }, pts = [[nx, APRON.y - 0.60, frontAt(nx) - 0.05, 0]];
        for (let j = 0; j < F + M; j++) {
          const D = j < F ? mix(nD, BRIDGE.D, j / F) : Ds[j - F], s = j < F ? 0 : Math.max(1, where(D)), a = s ? S[s] : first, b = S[s + 1], f = clip((D - a.D) / (b.D - a.D)), o = o0 * mix(a.gap, b.gap, f);
          pts.push([mix(a.x, b.x, f) + o, mix(a.y - bend(a.D) + a.tilt * o0 * a.gap, b.y - bend(b.D) + b.tilt * o0 * b.gap, f) + bend(D), D, Math.min(swing[i] * Math.min(1, 0.30 + (b.D - a.D) / 9) / (1 + Math.max(0, D - 12) / 6), 0.36 * mix(a.gap, b.gap, f)) * Math.abs(Math.sin(Math.PI * f * (s && a.D < 19 && b.D - a.D > 4.5 ? modes[i] : 1)))]);
        }
        for (let j = 0; j < all; j++) {
          const p = pts[j], a = pts[Math.max(0, j - 1)], b = pts[Math.min(all - 1, j + 1)], tx = b[0] - a[0], ty = b[1] - a[1], tz = a[2] - b[2], ex = eye[0] - p[0], ey = eye[1] - p[1], ez = p[2], far = Math.hypot(ex, ey, ez);
          let sx = ty * ez - tz * ey, sy = tz * ex - tx * ez, sz = tx * ey - ty * ex; const l = Math.hypot(sx, sy, sz) || 1, thin = Math.max(0.012 + 0.0024 * (5 - i), 0.66 * far / 775), W = 1 + p[3] / thin, wide = thin * W / l; sx *= wide; sy *= wide; sz *= wide;
          pos[k++] = p[0] - sx; pos[k++] = p[1] - sy; pos[k++] = -p[2] - sz; pos[k++] = p[0] + sx; pos[k++] = p[1] + sy; pos[k++] = -p[2] + sz;
          uv[n++] = -W; uv[n++] = i * 64 + W; uv[n++] = W; uv[n++] = i * 64 + W;
        }
      }
      g.attributes.position.needsUpdate = g.attributes.uv.needsUpdate = true; return bones;
    };
    return { texture: t, geometry: g, lay };
  })();

  // ---- the hills
  const NCOL = 220, NROW = 400;
  const EDGE = (() => { const pts = [], N = 70; for (let j = N; j > 0; j--) { const D = APRON.d * 2.1 ** (j / N); pts.push([-planAt(D)[0], D + round(1, D)]); } const [l, r] = planAt(APRON.d); for (let i = 0; i <= 90; i++) pts.push([mix(-l, r, i / 90), APRON.d + round(i / 45 - 1, APRON.d)]); for (let j = 1; j <= N; j++) { const D = APRON.d * 2.1 ** (j / N); pts.push([planAt(D)[1], D + round(1, D)]); } return pts; })();
  const toEdge = (x, D) => { let best = 0.35; for (let i = 0; i + 1 < EDGE.length; i++) { const a = EDGE[i], b = EDGE[i + 1]; if (Math.min(a[0], b[0]) - 0.35 > x || Math.max(a[0], b[0]) + 0.35 < x || Math.min(a[1], b[1]) - 0.35 > D || Math.max(a[1], b[1]) + 0.35 < D) continue; const vx = b[0] - a[0], vy = b[1] - a[1], f = clip(((x - a[0]) * vx + (D - a[1]) * vy) / (vx * vx + vy * vy)); best = Math.min(best, Math.hypot(x - a[0] - vx * f, D - a[1] - vy * f)); } return best; };
  const sheet = (() => {
    const pos = new Float32Array((NCOL + 1) * (NROW + 1) * 3), idx = new Uint32Array(NCOL * NROW * 6); let k = 0, n = 0; const rimmed = new Float32Array((NCOL + 1) * (NROW + 1) * 2);      // uv.x: how far it is to the edge
    for (let j = 0; j <= NROW; j++) { const D = APRON.d * (FAR / APRON.d) ** (j / NROW), [l, r] = planAt(D), [l1, r1] = planAt(D * 1.01), cl = 1 / Math.hypot(1, (l1 - l) / D * 100), cr = 1 / Math.hypot(1, (r1 - r) / D * 100); for (let i = 0; i <= NCOL; i++) { const x = mix(-l, r, i / NCOL), off = D + round(2 * i / NCOL - 1, D); const side = Math.min((x + l) * cl, (r - x) * cr, 0.35), k0 = ramp(D, 14.4, 16.4); rimmed[k / 3 * 2] = k0 < 1 && (D < 11.2 || x + l < 1.2 || r - x < 1.2) ? mix(toEdge(x, off), side, k0) : side; pos[k++] = x; pos[k++] = off; pos[k++] = 0; } }
    for (let j = 0; j < NROW; j++) for (let i = 0; i < NCOL; i++) { const a = j * (NCOL + 1) + i, b = a + 1, c = a + NCOL + 1, d = c + 1; idx.set([a, b, c, b, d, c], n); n += 6; }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.BufferAttribute(rimmed, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1)); return g;
  })();
  const place = T.wgslFn(`fn place(q: vec3f, s: f32, y: f32, tau: f32, tilt: f32, land: texture_2d<f32>, smp: sampler, cuts: texture_2d<f32>, smp2: sampler, low: f32) -> vec3f {
    let D = q.y; let a = max(0.0, D - 14.0); let up = ${BEND.up} * a * a - tilt * a * a / (a + 4.0); let w = s + D; var g = textureSampleLevel(land, smp, vec2f(q.x / ${(2 * XH).toFixed(1)} + 0.5, w / ${LEN}.0), 0.0).x - y + up; let b = ${APRON.y} + (D - ${APRON.d}) * ${APRON.up.toFixed(3)};
    if (tau <= 1.0 && w > ${cut.w0.toFixed(4)} && w < ${cut.w1.toFixed(4)}) { let v = textureSampleLevel(cuts, smp2, vec2f(q.x / ${(2 * XH).toFixed(1)} + 0.5, (w - ${cut.w0.toFixed(4)}) / ${(cut.w1 - cut.w0).toFixed(4)}), 0.0); g += mix(mix(v.z, v.w, smoothstep(v.x, v.x + ${cut.D.toFixed(5)}, tau)), 0.0, smoothstep(v.y, v.y + ${cut.D.toFixed(5)}, tau)); }
    let h = max(${APRON.k} - abs(g - b), 0.0) / ${APRON.k}; let top = min(g, b) - h * h * ${(APRON.k * 0.25).toFixed(4)};
    return vec3f(q.x, mix(top, ${(APRON.y - THICK).toFixed(3)} + up, low), -D);
  }`);
  const landNode = T.texture(land), cutNode = T.texture(cut.texture), placed = (low) => place({ q: T.positionGeometry, s: S, y: Y, tau: TAU0, tilt: TILT, land: landNode, smp: T.sampler(landNode), cuts: cutNode, smp2: T.sampler(cutNode), low });
  const hills = kit.shade(world, `
    ${LIGHT}
    fn bar(q: vec3f, a: vec3f, b: vec3f, r: f32) -> f32 {      // how much light goes past a limb: 0 behind it
      let v0 = b - a; let w0 = q - a; let vv = dot(v0, v0); let vs = dot(v0, u.sun); let k = clamp((dot(w0, v0) - dot(w0, u.sun) * vs) / max(vv - vs * vs, 0.0001), 0.0, 1.0);
      let c = a + v0 * k; let s = max(dot(c - q, u.sun), 0.0); return smoothstep(0.82, 1.20 + 0.10 * s, length(q + u.sun * s - c) / r);
    }
    fn shadows(q: vec3f, D: f32, px: f32) -> f32 {
      var s = 1.0; let m = q - u.man;
      if (abs(m.z) < 2.0 && abs(m.x) < 5.0) { s = min(min(bar(m, u.b0, u.b1, 0.19), bar(m, u.b2, u.b3, 0.13)), min(min(bar(m, u.b0 - vec3f(0.06, 0.0, 0.0), u.b4, 0.055), bar(m, u.b0 + vec3f(0.06, 0.0, 0.0), u.b5, 0.055)), bar(m, u.b1, u.b6, 0.080))); }
      if (abs(q.z - u.sad0.z) < 1.6 && q.x < 5.0) { s = min(s, bar(q, u.sad0, u.sad1, 0.09)); }
      if (D < 46.0) {
        let c = tex.cord(vec2f(log(D / ${APRON.d}) / ${Math.log(FAR / APRON.d).toFixed(4)}, 0.5)); let up = c.y - q.y; let k = up / u.sun.y; let x = (q.x + u.sun.x * k - c.x) / c.z + 2.5; let near0 = clamp(round(x), 0.0, 5.0);
        let soft0 = px * 0.9 + 0.005 + 0.010 * max(up, 0.0); s *= 1.0 - 0.62 * smoothstep(0.016 + soft0, 0.016 - soft0 * 0.3, abs(x - near0) * c.z) * min(1.0, 0.030 / soft0) * step(-0.05, up);
      }
      return s;
    }
    fn ink(at: vec2f, i: i32) -> vec4f { if (i == 0) { return tex.wordsA(at); } return tex.wordsB(at); }
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let D = p.y; let k = skin(p.x, D); let q = vec3f(p.x, k.x, -D);
      let w = u.s + D; let px = length(q - u.eye) / 775.0; let g = ground(p.x, w); let rest0 = uncut(p.x, w); let front0 = smoothstep(0.10, 0.75, g.x + rest0.x - u.y + bend(D) - apron(D));
      let plank = vec3f(p.x, k.x + u.y - bend(D), w); let r = rings(plank); let fr = fwidth(r); let made0 = clamp(rest0.y - 1.0, 0.0, 1.0); let raw0 = clamp(1.0 - rest0.y, 0.0, 1.0);
      // the tool: long hollows along the slope on the hills, planed smooth where the words are
      let turn = rot(vec2f(p.x + 0.5 * sin(w * 0.5), w), 0.35); let gs = vec2f(3.9, 0.80); let t0 = gouge(turn * gs); let steep = clamp(length(k.yz) * 1.6, 0.0, 1.0);
      let e1 = g.w + 3.0 * smoothstep(13.0, 12.0, D);
      let bite = 0.21 * smoothstep(0.10, 0.030, px) * (0.25 + 0.75 * steep) * (1.0 - front0) * smoothstep(0.0, 0.35, e1) * made0 * (1.0 - 0.80 * smoothstep(11.3, 10.3, D) * smoothstep(5.0, 4.0, abs(p.x))); let rough0 = 0.40 * smoothstep(26.0, 46.0, D) * smoothstep(0.0, 0.8, g.w) * (0.4 + 0.6 * steep) * made0;
      let t1 = gouge(turn * gs * 0.40 + 31.0); var dv = rot(t0.xy * bite * 2.0 * smoothstep(0.0, px * 9.0, t0.z) + t1.xy * rough0 * 2.0 * smoothstep(0.0, px * 4.0, t1.z), -0.35);
      // his track: for every step one short cut of the gouge along the way
      let mk = round((w - ${DW}) / ${PACE.toFixed(4)} - 0.62); let wm = ${DW} + (mk + 0.62) * ${PACE.toFixed(4)}; let xm = -0.25 + 0.5 * sin(wm * 0.13) + 0.25 * sin(wm * 0.29 + 2.0) + select(-0.081, 0.081, fract(mk * 0.5) > 0.25); let sl = 0.065 * cos(wm * 0.13) + 0.0725 * cos(wm * 0.29 + 2.0);
      let fd = vec2f(p.x - xm - sl * (w - wm), w - wm + 0.03); let leaf = 0.040 * (1.0 - fd.y * fd.y / 0.0225) * (1.0 + 1.6 * fd.y); let trodden = clamp(0.5 + (leaf - abs(fd.x)) / (px * 1.6), 0.0, 1.0) * step(mk, u.trod) * step(0.0, mk) * smoothstep(10.5, 11.4, D) * made0; dv = mix(dv, vec2f(-fd.x / 0.040 * 0.30, fd.y * 1.4), trodden);
      let scoop = 0.34 * smoothstep(0.35, 0.85, rest0.y) * (1.0 - made0) * smoothstep(9.0, 1.5, length(k.yz)); dv += rot(t1.xy * scoop * 2.0 * smoothstep(0.0, px * 6.0, t1.z), -0.35);
      let n = normalize(vec3f(-k.y + dv.x, 1.0, k.z - dv.y));
      let jit = hash21(floor(p * 640.0));
      let lit = mix(shade0(q + n * 0.03, jit), 1.0, 0.38 * max(u.inkA.x, u.inkB.x) * smoothstep(11.2, 10.4, D) * smoothstep(4.9, 3.9, abs(p.x))) * smoothstep(0.0, 0.16, dot(n, u.sun)) * noon(q, u.dusk);
      let l = max(dot(n, u.sun), 0.0) * lit * shadows(q, D, px);
      let v = normalize(u.eye - q); let deep = vec2f(p.x + 0.0, (D - ${PAGE.mid}) * ${STEEP.toFixed(4)}); let words0 = front0 * smoothstep(5.2, 4.2, abs(p.x));
      let fresh = u.fresh * smoothstep(${(land3.w0 - 0.1).toFixed(2)}, ${(land3.w0 + 0.1).toFixed(2)}, w); var wood = spruce(plank, r, fr, px, words0, clamp(u.old + 0.10 * (noise(vec2f(p.x * 0.7, w * 0.23)) - 0.5) - fresh, 0.0, 1.0));
      // further on the valleys go down to the rosewood under the spruce, with a line of glue between the two
      let lev = ${land3.rose ? `mix(-0.6, 0.60, smoothstep(${(land3.rose.from + 1).toFixed(2)}, ${(land3.rose.from + 15).toFixed(2)}, w)) + 0.10 * sin(p.x * 0.8 + w * 0.5)` : "-9.0"}; let rw = max(fwidth(g.x), 0.002); let lev1 = lev - 1.6 * smoothstep(11.4, 10.1, D) * smoothstep(5.6, 3.4, abs(p.x)); let rw1 = max(fwidth(lev1 - g.x), 0.002); let fw0 = max(fwidth(front0), 0.004); let under = clamp(0.5 + (lev1 - g.x) / rw1, 0.0, 1.0) * clamp(0.5 + (0.30 - front0) / fw0, 0.0, 1.0) * made0; let glue = clamp(1.2 - abs(abs(lev1 - g.x) - 0.012) / max(rw1, 0.012), 0.0, 1.0) * clamp(0.5 + (0.30 - front0) / fw0, 0.0, 1.0) * made0 * step(-8.0, lev);
      let vein = noise(vec2f(p.x * 5.5 + 1.6 * noise(vec2f(p.x * 1.3, w * 0.35)), w * 0.42)); let pore = smoothstep(0.66, 0.88, noise(vec2f(p.x * 95.0, w * 3.2))) * smoothstep(0.03, 0.012, px);
      let rosewood = mix(vec3f(0.225, 0.054, 0.026), vec3f(0.045, 0.012, 0.010), smoothstep(0.40, 0.62, vein)) * (1.0 - 0.5 * pore);
      wood = mix(wood, vec4f(rosewood, 0.2), under); wood = mix(wood, vec4f(0.030, 0.012, 0.008, 1.0), glue * 0.8);
      // the raw plank: marks of the saw, and the hills drawn on it with a pencil before anybody cuts
      let sawn = 0.5 + 0.5 * sin(w * 38.0 + 5.0 * sin(p.x * 0.16)); let hq = g.x / 0.36; let hw = max(fwidth(hq), 0.0001); let bankw = max(fwidth(g.w), 0.0001); let lead0 = 0.62 + 0.5 * noise(vec2f(p.x * 21.0, w * 21.0));
      let drawn = max(smoothstep(1.5, 0.5, abs(fract(hq - 0.5) - 0.5) / hw) * smoothstep(0.55, 0.25, hw) * smoothstep(0.45, 0.60, g.x), smoothstep(1.7, 0.7, abs(g.w) / bankw)) * lead0 * smoothstep(${(land3.w0 + 0.2).toFixed(2)}, ${(land3.w0 + 0.4).toFixed(2)}, w); let level0 = smoothstep(0.25, 0.10, length(k.yz));
      wood = vec4f(mix(wood.rgb * (1.0 - 0.10 * raw0 * sawn * smoothstep(0.06, 0.02, px)), vec3f(0.050, 0.040, 0.042), 0.85 * drawn * raw0 * level0), wood.w);
      // light in the wood: the fibres lie along the way and dip in and out of the surface; the band of light across them wanders with the eye
      let dip = (noise(vec2f(p.x * 1.1 + 3.0, w * 0.9)) - 0.5) * 0.55 + (noise(vec2f(p.x * 3.7, w * 2.6)) - 0.5) * 0.22; let along = normalize(vec3f(0.10 * dip, k.z + dip, -1.0));
      let hv = normalize(u.sun + v); let th = dot(along, hv); let silk = pow(max(1.0 - th * th, 0.0), 9.0); let nh = max(dot(n, hv), 0.0);
      let open = 0.72 + 0.28 * n.y; let foot = mix(mix(0.80, 0.52, smoothstep(12.0, 34.0, D)), 1.0, smoothstep(-0.1, 1.5, g.x + rest0.x)); let fres = pow(1.0 - max(dot(n, v), 0.0), 4.0);
      var c = wood.rgb * (u.shade * open + u.warm * l * (0.72 + 0.62 * silk)) * mix(foot, 1.0, front0);
      c += vec3f(1.0, 0.86, 0.62) * lit * (0.10 * pow(nh, 18.0) + 0.05 * silk * l) * (1.0 - 0.5 * wood.w); c += vec3f(0.30, 0.34, 0.40) * 0.16 * fres;
      c *= 1.0 - 0.22 * smoothstep(0.10, 0.0, t0.z) * bite / 0.21; c *= 1.0 - (0.20 + 0.14 * smoothstep(0.02, -0.04, fd.x * sign(u.sun.x) * -1.0)) * trodden;
      // the river: abalone, laid in piece by piece, with the purfling of a rosette along its banks
      let near1 = max(0.0, (12.9 - D) / 1.9); let tip = abs(p.x - u.tip.x - u.tip.y * (D - 13.8)) * u.tip.w - u.tip.z * sin(1.5708 * clamp((D - 11.10) / 2.90, -1.0, 1.0)); let e0 = mix(mix(tip, g.w, smoothstep(13.0, 14.3, D)), g.w + 1.25 * near1 * sqrt(near1), u.pool); let over0 = made0 * smoothstep(0.10, 0.03, rest0.x); let aa = px * 1.1; let ab = max(aa, min(fwidth(e0), px * 5.0)); let shell = over0 * clamp(0.5 - e0 / ab, 0.0, 1.0);      // in front it ends in a point, as an inlay does
      let lineA = over0 * clamp(0.5 - (e0 - max(0.040, px)) / ab, 0.0, 1.0); let lineB = over0 * clamp(0.5 - (e0 - max(0.085, px * 1.6)) / ab, 0.0, 1.0); let lineC = over0 * clamp(0.5 - (e0 - max(0.125, px * 2.6)) / ab, 0.0, 1.0);
      c = mix(c, vec3f(0.030, 0.011, 0.007) * (0.5 + 1.2 * l), lineC); c = mix(c, vec3f(0.80, 0.70, 0.52) * (0.22 + 0.95 * l), lineB); c = mix(c, vec3f(0.030, 0.011, 0.007) * (0.5 + 1.2 * l), lineA);
      c = mix(c, pearl(vec2f(p.x, w), v, max(l, 0.75 * u.glow), max(lit, 0.60 * u.glow), px) * (1.0 + 0.35 * u.glow), shell);
      // bone and ebony along the edge, as round the top of a guitar
      c = mix(c, vec3f(0.022, 0.008, 0.005) * (0.5 + 1.2 * l), clamp(0.5 - (uv.x - 0.098) / aa, 0.0, 1.0)); c = mix(c, vec3f(0.82, 0.71, 0.52) * (u.shade * vec3f(2.4, 2.1, 1.6) + u.warm * 0.60 * l), clamp(0.5 - (uv.x - 0.066) / aa, 0.0, 1.0));
      // the round of pearl with the sign for play in it
      let hub = vec2f(p.x - ${HUB[0]}, (D - ${HUB[1]}) * ${STEEP.toFixed(4)}); let hr = length(hub) - ${HUB[2]}; if (hr < 0.2) {
        c = mix(c, vec3f(0.030, 0.011, 0.007) * (0.5 + 1.2 * l), clamp(0.5 - (hr - 0.105) / aa, 0.0, 1.0)); c = mix(c, vec3f(0.80, 0.70, 0.52) * (1.0 + 0.45 * u.hot) * (0.22 + 0.95 * l), clamp(0.5 - (hr - 0.075) / aa, 0.0, 1.0)); c = mix(c, vec3f(0.030, 0.011, 0.007) * (0.5 + 1.2 * l), clamp(0.5 - (hr - 0.035) / aa, 0.0, 1.0));
        c = mix(c, pearl(hub * 1.5 + 40.3, v, max(l, 0.5 * u.dusk.z), lit, px) * (0.85 + 0.55 * u.hot), clamp(0.5 - hr / aa, 0.0, 1.0));
        let hs = vec2f(hub.x - hub.y * ${(HUB[0] / 11.6).toFixed(3)}, hub.y) / ${HUB[2]} / vec2f(1.0, 1.12); let tri = max(-hs.x - 0.34, abs(hs.y) * 0.866 + hs.x * 0.5 - 0.30); let bars = max(abs(abs(hs.x) - 0.225) - 0.115, abs(hs.y) - 0.46); let sg = mix(tri, bars, u.going) * ${HUB[2]};
        c = mix(c, vec3f(0.012, 0.007, 0.006), clamp(0.5 - sg / aa, 0.0, 1.0) * step(hr, 0.0)); c += vec3f(0.5, 0.42, 0.3) * lit * clamp(0.5 - (abs(sg - 0.006) - 0.004) / aa, 0.0, 1.0) * step(0.0, sg) * step(hr, 0.0) * 0.5;
      }
      // the words: scribed with a pencil, then cut with a knife and filled with ebony, the walls of the cut still showing
      for (var i = 0; i < 2; i++) {
        let on = select(u.inkA, u.inkB, i == 1); let e = vec2f(1.0 / ${PAGE.w}.0, 1.0 / ${PAGE.h}.0); let uv0 = deep * ${PAGE.per}.0 * e + 0.5;
        if (on.x > 0.003 && abs(uv0.x - 0.5) < 0.499 && abs(uv0.y - 0.5) < 0.495) {
          let t = ink(uv0, i); let dx = ink(uv0 + vec2f(e.x * 1.2, 0.0), i).g - ink(uv0 - vec2f(e.x * 1.2, 0.0), i).g; let dy = ink(uv0 + vec2f(0.0, e.y * 1.2), i).g - ink(uv0 - vec2f(0.0, e.y * 1.2), i).g;
          let depth = t.g * 15.0; let cover = smoothstep(0.30, 0.70, t.r); let done = smoothstep(0.05, -0.05, deep.x - select(on.z, on.y, deep.y > 0.0 || on.w < 0.5));
          let lead = 0.72 + 0.5 * noise(deep * 70.0); let dark = smoothstep(0.42, 0.16, dot(c, vec3f(0.30, 0.59, 0.11))); let stroke = cover * smoothstep(4.6, 2.4, depth) + 0.42 * (1.0 - dark) * cover * (0.62 + 0.38 * sin((deep.x + deep.y) * 95.0));
          let pencil = mix(c * (1.0 + 0.55 * dark * cover) + vec3f(0.060, 0.042, 0.022) * dark * cover, vec3f(0.036, 0.026, 0.028) * (1.0 - 0.6 * dark), clamp(stroke * lead, 0.0, 1.0) * 0.88);
          let gn = normalize(vec3f(dx * 5.2, 1.0, -dy * 5.2)); let gl = max(dot(gn, u.sun), 0.0) * (0.35 + 0.65 * lit); let gh = pow(max(dot(gn, hv), 0.0), 26.0);
          let ebony = vec3f(0.010, 0.006, 0.005) + vec3f(0.070, 0.036, 0.022) * gl + vec3f(1.0, 0.86, 0.66) * (0.16 * gh * lit); let lip = smoothstep(0.05, 0.30, t.r) * (1.0 - cover);
          let cutout = mix(mix(c, c * 0.45, lip), ebony, cover);
          c = mix(c, mix(pencil, cutout, done), on.x);
        }
      }
      return vec4f(tone(c), 1.0);
    }`, { geometry: sheet, depth: true, uniforms: { s: 0, y: 0, inkA: [0, -9, -9, 0], inkB: [0, -9, -9, 0], man: [0, 0, 0], b0: [0, 0, 0], b1: [0, 1, 0], b2: [0, 0, 0], b3: [0, 1, 0], b4: [0, 0, 0], b5: [0, 0, 0], b6: [0, 1, 0], hot: 0, going: 1, trod: 0, glow: 0, tip: [5, 0, 0.6, 1], pool: 0, sad0: [0, 0, 0], sad1: [0, 0, 0], ...LIT }, textures: { land, cuts: cut.texture, cord: cords.texture, wordsA: slips[0].t, wordsB: slips[1].t } });
  hills.material.positionNode = placed(T.float(0));

  // ---- a maker's brand, burnt into the end of the plank, and where the parts of the song begin
  const WAY = [-2.72, 4.62], NAME = { x: -2.72, w: 6.8, h: 0.285 };
  const names = kit.canvas(1536, 64, (g, w, h) => {
    g.textBaseline = "alphabetic"; g.fillStyle = "#000"; let x = 4;
    const put = (str, px, font, gap) => { g.font = font(px); let k = 1; const wide = () => [...str].reduce((a, c) => a + g.measureText(c).width + px * gap, 0); if (x + wide() > w - 8) k = Math.max(0.6, (w - 8 - x) / wide()); while (str.length > 2 && x + wide() * k > w - 8) str = str.slice(0, -2) + "…"; g.font = font(px * k); for (const c of str) { g.fillText(c, x, 50); x += g.measureText(c).width + px * gap * k; } };
    put(String(song.title ?? "").trim(), 54, (px) => `${HEAVY} ${px}px ${SERIF}`, 0.14); x += 34; put(String(song.artist ?? "").trim(), 42, (px) => `600 ${px}px ${SERIF}`, 0.12);
  }, 1);
  const dots = (() => { // how far it is to the next dot, for every place of the song
    const at0 = song.sections.map((x) => x.start / end).filter((x) => x > 0.015 && x < 0.985), n = 512, half = new Uint16Array(n * 4); for (let i = 0; i < n; i++) { const p = (i + 0.5) / n, d = at0.reduce((a, x) => Math.min(a, Math.abs(p - x)), 1); half[i * 4] = THREE.DataUtils.toHalfFloat(d); }
    const t = kit.keep(new THREE.DataTexture(half, n, 1, THREE.RGBAFormat, THREE.HalfFloatType)); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
  })();

  // ---- what the saw left: the sides and the front
  const rim = (() => {
    const pts = [], N = 260;
    for (let j = N; j >= 0; j--) { const D = APRON.d * (FAR / APRON.d) ** (j / N); pts.push([-planAt(D)[0], D + round(1, D)]); }
    for (let i = 1; i < 160; i++) pts.push([mix(-planAt(APRON.d)[0], planAt(APRON.d)[1], i / 160), APRON.d + round(i / 80 - 1, APRON.d)]);
    for (let j = 0; j <= N; j++) { const D = APRON.d * (FAR / APRON.d) ** (j / N); pts.push([planAt(D)[1], D + round(1, D)]); }
    const pos = [], uv = [], idx = [];
    pts.forEach(([x, D], i) => { for (const low of [0, 1]) { pos.push(x, D, low); uv.push(low, i / pts.length); } if (i) { const a = i * 2 - 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } });
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
  })();
  const sides = kit.shade(world, `
    ${LIGHT}
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let D = p.y; let top = skin(p.x, D).x; let low = ${(APRON.y - THICK).toFixed(3)} + bend(D); let y = mix(top, low, uv.x);
      let q = vec3f(p.x, y, -D); let n = normalize(cross(dpdx(q), dpdy(q)));
      let m = select(-n, n, n.z > 0.0);
      let plank = vec3f(p.x, y + u.y - bend(D), u.s + D); let px = length(q - u.eye) / 775.0; let r = rings(plank); let w = spruce(plank.xzy * vec3f(1.0, 0.4, 3.0), r, fwidth(r), px * 0.5, 0.0, clamp(u.old + 0.12, 0.0, 1.0));
      let l = max(dot(m, u.sun), 0.0) * noon(q, u.dusk); var c = w.rgb * 0.92 * (u.shade * 2.3 + u.warm * 0.70 * l);
      let below = y - low;
      let front0 = step(D, 12.0); let nm = vec2f((p.x - ${NAME.x}) / ${NAME.w}, (top - y - 0.085) / ${NAME.h}); let burnt = tex.names(clamp(vec2f(nm.x, 1.0 - nm.y), vec2f(0.0), vec2f(1.0)), 0.6).a * step(0.0, nm.x) * step(nm.x, 1.0) * step(0.0, nm.y) * step(nm.y, 1.0) * front0;
      c = mix(c, vec3f(0.030, 0.010, 0.005) * (0.5 + l), burnt); let run = uv.y * 60.0; let aa = px * 1.2; let up = below - 0.40;       c = mix(c, vec3f(0.022, 0.008, 0.005), clamp(0.5 - (top - y - 0.075) / aa, 0.0, 1.0)); c = mix(c, vec3f(0.82, 0.71, 0.52) * (u.shade * vec3f(2.6, 2.25, 1.7) + u.warm * 0.62 * l), clamp(0.5 - (top - y - 0.052) / aa, 0.0, 1.0));
      // over the glue: a line of bone between two dark ones; under it rosewood, and a second line of bone round the lower edge
      let vein = noise(vec2f(run * 0.35, below * 26.0 + 3.0 * noise(vec2f(run * 0.8, below * 3.0)))); let pore = smoothstep(0.62, 0.86, noise(vec2f(run * 3.0, below * 90.0))); let saw = 0.5 + 0.5 * sin(run * 34.0 + 5.0 * noise(vec2f(run, below * 4.0)));
      let rose = mix(vec3f(0.125, 0.030, 0.016), vec3f(0.020, 0.006, 0.006), smoothstep(0.35, 0.65, vein)) * (1.0 - 0.6 * pore) * (0.92 + 0.10 * saw);
      c = mix(c, vec3f(0.020, 0.008, 0.006), clamp(0.5 - (up - 0.075) / aa, 0.0, 1.0)); c = mix(c, vec3f(0.84, 0.74, 0.56) * (0.30 + 0.95 * l), clamp(0.5 - (up - 0.050) / aa, 0.0, 1.0)); c = mix(c, rose * (0.55 + 2.2 * l) + vec3f(0.05, 0.045, 0.045) * pow(max(dot(m, normalize(u.sun + normalize(u.eye - q))), 0.0), 20.0), clamp(0.5 - up / aa, 0.0, 1.0));
      // the edge of a fret board: pearl dots where the parts of the song begin; what has been played is laid in with pearl, and a clip of brass goes along
      let go = (p.x - ${WAY[0]}) / ${WAY[1] - WAY[0]}; let inWay = step(0.0, go) * step(go, 1.0) * front0;
      let strip0 = clamp(0.5 - (up - 0.050) / aa, 0.0, 1.0) * clamp(0.5 + up / aa, 0.0, 1.0); c = mix(c, pearl(vec2f(p.x * 2.0, y * 2.0 + 9.0), normalize(u.eye - q), 0.8, 0.9, px) * (1.25 + 0.55 * u.grab), strip0 * inWay * step(go, u.p));
      let dot0 = tex.dots(vec2f(clamp(go, 0.0, 1.0), 0.5)).r * ${WAY[1] - WAY[0]}; let dd = length(vec2f(dot0, below - 0.225)) - 0.046; c = mix(c, pearl(vec2f(p.x * 3.0, y * 3.0), normalize(u.eye - q), 0.8, 0.9, px) * 1.2, clamp(0.5 - dd / aa, 0.0, 1.0) * inWay);
      let cl = sdBox(vec2f(p.x - (${WAY[0]} + u.p * ${WAY[1] - WAY[0]}), up - 0.0), vec2f(0.062 + 0.018 * u.grab, 0.135 + 0.030 * u.grab), 0.026); let shade1 = sdBox(vec2f(p.x - 0.035 - (${WAY[0]} + u.p * ${WAY[1] - WAY[0]}), up + 0.03), vec2f(0.066, 0.135), 0.03); c *= 1.0 - 0.6 * smoothstep(0.04, -0.03, shade1) * front0;
      let bx = (p.x - (${WAY[0]} + u.p * ${WAY[1] - WAY[0]})) / 0.074; let turned = sqrt(max(1.0 - bx * bx, 0.0)); let brass = mix(vec3f(0.200, 0.085, 0.015), vec3f(0.86, 0.50, 0.140), turned) * (0.55 + 0.35 * smoothstep(0.8, -0.8, bx)) + vec3f(1.0, 0.82, 0.48) * 0.75 * exp(-pow((bx + 0.32) * 4.5, 2.0)); let ringed = smoothstep(0.010, 0.004, abs(abs(up) - 0.088));
      c = mix(c, brass * (1.0 - 0.55 * ringed) * (0.92 + 0.16 * noise(vec2f(p.x * 30.0, y * 160.0))), clamp(0.5 - cl / aa, 0.0, 1.0) * front0);
      // the pins that hold the strings, and the strings' shadows
      let tx = (p.x - 0.050 - ${NUT.x}) / ${NUT.gap} + 2.5; c *= 1.0 - 0.5 * front0 * smoothstep(0.030, 0.012, abs(tx - clamp(round(tx), 0.0, 5.0)) * ${NUT.gap}) * smoothstep(${(APRON.y - 0.63).toFixed(3)}, ${(APRON.y - 0.60).toFixed(3)}, y);
      let sx = (p.x - ${NUT.x}) / ${NUT.gap} + 2.5; let sn = clamp(round(sx), 0.0, 5.0); let pin = length(vec2f((sx - sn) * ${NUT.gap}, y - ${(APRON.y - 0.60).toFixed(3)})) - 0.050; c = mix(c, c * 0.25, clamp(0.5 - (pin - 0.016) / aa, 0.0, 1.0) * front0); c = mix(c, vec3f(0.86, 0.76, 0.58) * (0.45 + 0.9 * smoothstep(0.05, -0.05, (sx - sn) * ${NUT.gap} - (y - ${(APRON.y - 0.60).toFixed(3)}))), clamp(0.5 - pin / aa, 0.0, 1.0) * front0);
      c = mix(c, vec3f(0.020, 0.008, 0.006), clamp(0.5 - (below - 0.098) / aa, 0.0, 1.0)); c = mix(c, vec3f(0.80, 0.70, 0.52) * (0.26 + 0.90 * l) * (0.70 + 0.30 * smoothstep(0.03, 0.07, below)), clamp(0.5 - (below - 0.080) / aa, 0.0, 1.0)); c = mix(c, vec3f(0.020, 0.008, 0.006), clamp(0.5 - (below - 0.026) / aa, 0.0, 1.0));
      return vec4f(tone(c), 1.0);
    }`, { geometry: rim, depth: true, uniforms: { s: 0, y: 0, p: 0, grab: 0, ...LIT }, textures: { land, cuts: cut.texture, names, dots } });
  sides.material.positionNode = placed(T.positionGeometry.z);

  // ---- on the hills: the saddles, the strings, the walker
  const night = T.wgsl(NIGHT);
  const bone = (() => {
    const a = new THREE.Shape(); a.moveTo(-0.60, -0.12); a.lineTo(-0.60, 0.10); a.bezierCurveTo(-0.55, 0.30, -0.30, 0.335, 0, 0.335); a.bezierCurveTo(0.30, 0.335, 0.55, 0.30, 0.60, 0.10); a.lineTo(0.60, -0.12); a.lineTo(0.42, -0.12); a.lineTo(0.40, 0.03); a.bezierCurveTo(0.30, 0.15, -0.30, 0.15, -0.40, 0.03); a.lineTo(-0.42, -0.12); a.closePath();
    const g = kit.keep(new THREE.ExtrudeGeometry(a, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.018, bevelSegments: 2, curveSegments: 14 })); g.translate(0, 0, -0.035);
    const paint = (low) => { const m = kit.keep(new THREE.MeshBasicNodeMaterial()); m.fragmentNode = T.wgslFn(`fn bone(n: vec3f, q: vec3f, low: f32, sun: vec3f, warm: vec3f, shade: vec3f, at: vec3f, dusk: vec3f) -> vec4f { let k = normalize(n); let day = noon(at, dusk); let l = max(dot(k, sun), 0.0) * day; let sp = pow(max(dot(k, normalize(sun + vec3f(0.0, 0.27, 0.96))), 0.0), 30.0) * day; let vein = 0.93 + 0.07 * sin(q.x * 44.0 + sin(q.y * 31.0) * 2.0); let c = vec3f(0.92, 0.87, 0.75) * vein * (shade * vec3f(3.7, 3.25, 2.45) * (0.75 + 0.25 * k.y) + warm * 0.95 * l) * mix(1.0, 0.55 + 0.45 * smoothstep(-0.02, 0.14, q.y), low) + vec3f(0.35) * sp; let e = (vec3f(1.0) - exp(-c * 1.25)) / (1.0 - exp(-1.4)); return vec4f(clamp(e, vec3f(0.0), vec3f(1.0)), 1.0); }`, [night])({ n: T.varying(T.normalWorld), q: T.positionGeometry, low: T.float(low), sun: sunN, warm: warmN, shade: shadeN, at: T.positionWorld, dusk: duskN }); return m; }, m = paint(1);
    // and the nut on the rim, bent as the rim is
    { const nut = kit.keep(new THREE.BoxGeometry(6 * NUT.gap + 0.16, 0.20, 0.13, 20, 4, 2)), p = nut.attributes.position, y0 = apron(frontAt(NUT.x) + NUT.in); for (let i = 0; i < p.count; i++) { const x = p.getX(i), v = p.getY(i) + 0.10, D = frontAt(NUT.x + x) + NUT.in - p.getZ(i) * (v > 0.17 ? 0.55 : 1), n = (x / NUT.gap + 2.5) % 1; p.setXYZ(i, x, v - 0.055 + apron(frontAt(NUT.x + x) + NUT.in) - y0, -D); } nut.computeVertexNormals(); const x = new THREE.Mesh(nut, paint(0)); x.position.set(NUT.x, y0, 0); x.frustumCulled = false; world.add(x); }
    return Array.from({ length: 11 }, () => { const x = new THREE.Mesh(g, m); x.frustumCulled = false; world.add(x); return x; });
  })();
  /** the refrains: how long the wind blows on a top, how many shavings it takes, and which way */
  const gust = plan.tops.map((t, i, a) => { const next = plan.stops.find((s) => s.t > t + 1), to = Math.min(t + 44, next ? next.t - 1 : end); return { t, to, n: Math.round(mix(64, 150, a.length > 1 ? i / (a.length - 1) : 1)), way: i % 2 ? -1 : 1 }; });
  // shavings, left lying in the hollows
  const curls = (() => {
    const list = []; let k = 0;
    for (let w = DW + 3; w < LEN - 4; w += 1.5 + 2.6 * chance(k * 3.1)) { k++; let best = 1e9, at0 = 0; for (let j = 0; j < 9; j++) { const x = mix(-5.6, 6.2, chance(k * 11.7 + j)), r = shore(x, w), flat = Math.abs(lift(x + 0.3, w) - lift(x - 0.3, w)) + Math.abs(lift(x, w + 0.3) - lift(x, w - 0.3)) + (r < 0.42 ? 9 : 0) + (Math.abs(x - pathX(w)) < 0.75 ? 9 : 0) + 0.12 * Math.abs(x - 1); if (flat < best) { best = flat; at0 = x; } } if (best < 0.8 && !(Math.abs(w - land3.last) < 2 && Math.abs(at0 - pathX(w)) < 2.4)) list.push({ x: at0, w, turn: (chance(k * 5.3) - 0.5) * 1.7 + (k % 2 ? 3.14 : 0), size: 0.62 + 0.70 * chance(k * 9.1) ** 2, kind: k % 3 }); }
    const make = (turns, r0, r1, wide, pitch) => { const n = 54, pos = [], uv = [], idx = []; for (let i = 0; i <= n; i++) { const t = i / n, a = -Math.PI / 2 + t * turns * 6.283, r = mix(r0, r1, t ** 0.8), wd = wide * (0.55 + 0.45 * Math.sin(Math.PI * clip(t * 1.15 + 0.08))); for (const e of [-0.5, 0.5]) { pos.push(pitch * (t - 0.5) + e * wd + 0.012 * Math.sin(t * 40 + e * 3), r0 + r * Math.sin(a), r * Math.cos(a)); uv.push(t, e + 0.5); } if (i) { const b = i * 2 - 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } } const g = kit.keep(new THREE.BufferGeometry()); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g; };
    const m = kit.keep(new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }));
    m.fragmentNode = T.wgslFn(`fn curl(n: vec3f, uv: vec2f, sun: vec3f, warm: vec3f, shade: vec3f, face: f32, at: vec3f, dusk: vec3f) -> vec4f { let k = normalize(n) * face; let day = noon(at, dusk); let l = max(dot(k, sun), 0.0) * day; let through = max(-dot(k, sun), 0.0) * day; let grain = 0.90 + 0.10 * sin(uv.y * 34.0 + sin(uv.x * 9.0)); let c = vec3f(0.90, 0.640, 0.330) * grain * (shade * 1.9 * (0.6 + 0.4 * k.y) + warm * (0.92 * l + 0.30 * through)) * (1.0 - 0.45 * uv.x); let e = (vec3f(1.0) - exp(-c * 1.25)) / (1.0 - exp(-1.4)); return vec4f(clamp(e, vec3f(0.0), vec3f(1.0)), 1.0); }`, [night])({ n: T.varying(T.normalWorld), uv: T.uv(), sun: sunN, warm: warmN, shade: shadeN, face: T.faceDirection, at: T.positionWorld, dusk: duskN });
    const under = kit.keep(new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false })); { const q = T.uv().sub(0.5).mul(2), d = T.length(q); under.fragmentNode = T.vec4(0.05, 0.016, 0.004, T.smoothstep(1.0, 0.25, d).mul(0.62)); }
    const N = 14, sets = [make(1.9, 0.19, 0.075, 0.26, 0.24), make(1.3, 0.24, 0.13, 0.30, 0.12), make(3.1, 0.13, 0.055, 0.20, 0.62)].map((g) => { const x = new THREE.InstancedMesh(g, m, N); x.frustumCulled = false; x.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return x; });
    const quad = kit.keep(new THREE.PlaneGeometry(1, 1)); quad.rotateX(-Math.PI / 2); const spots = new THREE.InstancedMesh(quad, under, N * 3); spots.frustumCulled = false; spots.renderOrder = 0.5; hills.renderOrder = 0; world.add(spots, ...sets);
    const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), P = new THREE.Vector3(), K = new THREE.Vector3(), N3 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
    // ---- and those in the air: a stroke of the gouge throws two or three; on the tops the wind carries them off over the edge of the plank
    const FLY = 72, wing = sets.map((s) => { const x = new THREE.InstancedMesh(s.geometry, m, FLY); x.frustumCulled = false; x.instanceMatrix.setUsage(THREE.DynamicDrawUsage); world.add(x); return x; }), AX = new THREE.Vector3(), n2 = [0, 0, 0];
    const put = (kind, x, y, D, size, i, spin) => {
      if (n2[kind] >= FLY || size < 0.02 || D < 4.5) return; const e = seen([x, y, D]), k = size * (1 - ramp(Math.max(Math.abs(e[0]) / 468, Math.abs(e[1]) / 258), 0.84, 0.97)); if (k < 0.02) return;
      AX.set(chance(i * 1.7) - 0.5, chance(i * 2.9) - 0.5, chance(i * 4.3) - 0.5).normalize(); Q.setFromAxisAngle(AX, spin); P.set(x, y, -D); K.setScalar(k); wing[kind].setMatrixAt(n2[kind]++, M4.compose(P, Q, K));
    };
    const air = () => {
      n2.fill(0); const t = NOW.t, tau = cut.state.tau;
      if (tau > -0.01 && tau < 1.08) for (let i = 0; i < cut.strokes.length; i++) {
        const s = cut.strokes[i], age = (tau - s.t) * cut.long; if (age < 0) break; if (age > 1.9) continue;
        const dir = s.id > 0.5 ? 1 : 1, go = clip(age / 0.34), x = s.x + s.dx * dir * mix(-1, 1, go), w = s.w + s.dw * dir * mix(-1, 1, go), D = w - at.s, y = surface(x, D) + 0.10;
        if (D < 10 || D > 40) continue; if (age < 0.34) put(0, x, y + 0.10 * go, D, (0.35 + 1.0 * go) * s.big ** 0.5, i, -age * 9);
        else for (let q = 0; q < 3; q++) { const c = (n) => chance(i * 3.3 + q * 17.1 + n), a = age - 0.34, vy = 2.2 + 2.0 * c(1), px = x + (s.x > 0 ? 1 : -1) * a * (0.5 + 1.9 * c(2)) + (c(3) - 0.5) * a, pD = D - a * (0.5 + 1.8 * c(4)), py = y + vy * a - 2.9 * a * a; put(q, px, Math.max(py, surface(px, pD) + 0.05), pD, (q ? 0.55 + 0.5 * c(5) : 1.05) * s.big ** 0.5 * (1 - ramp(a, 1.1, 1.5)), i * 3 + q, a * (5 + 6 * c(6))); }
      }
      for (const g of gust) { if (t < g.t - 0.2 || t > g.to + 6) continue; for (let i = 0; i < g.n; i++) {
        const c = (n) => chance(i * 7.7 + n + g.t), span = 4.6 + 2.6 * c(1), turn = Math.floor((t - g.t) / span - c(2) * 0.85), born = g.t + (turn + c(2) * 0.85) * span; if (turn < 0 || born > g.to) continue;
        const hush = 0.34 + 0.66 * Math.exp(-Math.max(0, born - g.t - 2) / 5) + 0.25 * ramp(born, g.to - 9, g.to - 5); if (c(turn * 3.1 + 4) > hush) continue;
        const a = t - born, z = (n) => c(turn * 5.3 + n + 9), D0 = mix(11.8, 24, z(1) ** 1.3), x0 = mix(-6.5, 6.5, z(2)), x = x0 + g.way * (0.25 * a + 0.30 * a * a) * (0.7 + 0.8 * z(3)) + 0.25 * Math.sin(a * 1.9 + i), D = D0 - a * (0.35 + 0.75 * z(4)) - (at.s - way(born)), y0 = surface(x0, Math.max(9, D0)), y = y0 + 0.05 + 0.20 * a + (0.16 + 0.20 * z(5)) * a * a * (1 - 0.05 * a) + 0.22 * Math.sin(a * 2.3 + i * 2) * soft(a);
        put(i % 3, x, y, D, (0.42 + 0.62 * z(6)) * ramp(a, 0, 0.5) * (1 - ramp(a, span - 0.7, span)), i, a * (1.4 + 2.2 * z(7)));
      } }
      wing.forEach((x, i) => { x.count = n2[i]; x.instanceMatrix.needsUpdate = true; });
    };
    return () => {
      const n = [0, 0, 0]; let all = 0;
      for (const c of list) {
        const D = c.w - at.s; if (D < 10.6 || (cut.state.tau < 1 && c.w > land3.w0 - 0.6) || D > 32 || n[c.kind] >= N || D < 10.85) continue; const [l, r] = planAt(D); if (c.x < 0.3 - l || c.x > r - 0.3) continue;
        const y = surface(c.x, D), k = c.size * ramp(D, 10.6, 11.6) * (1 - ramp(D, 27, 32)); N3.set(-(surface(c.x + 0.15, D) - surface(c.x - 0.15, D)) / 0.3, 1, (surface(c.x, D + 0.15) - surface(c.x, D - 0.15)) / 0.3).normalize(); Q.setFromUnitVectors(UP, N3); Q2.setFromAxisAngle(UP, c.turn);
        P.set(c.x + 0.10 * k * (SUN[0] < 0 ? 1 : -1), y, -D).addScaledVector(N3, 0.012); K.set(0.85 * k, 1, 0.55 * k); spots.setMatrixAt(all++, M4.compose(P, Q, K)); Q.multiply(Q2); P.set(c.x, y - 0.012, -D); K.setScalar(k); sets[c.kind].setMatrixAt(n[c.kind]++, M4.compose(P, Q, K));
      }
      sets.forEach((x, i) => { x.count = n[i]; x.instanceMatrix.needsUpdate = true; }); spots.count = all; spots.instanceMatrix.needsUpdate = true; air();
    };
  })();
  const cordsSeen = kit.shade(world, `
    ${NIGHT}
    fn wire(x: f32, wound: f32) -> vec3f { let c0 = mix(vec3f(0.80, 0.82, 0.86), vec3f(0.84, 0.47, 0.18), wound); return c0 * (0.13 + 0.72 * smoothstep(1.0, -0.4, x)) + vec3f(1.0, 0.95, 0.85) * exp(-pow((x + 0.28) * 3.4, 2.0)) * 0.80; }
    // a string that sounds is a spindle: it is seen where it turns round, as two fine lines, and between them as a pale veil of itself
    fn paint(p: vec2f, uv: vec2f) -> vec4f {
      let i = floor(uv.y / 64.0); let W = uv.y - i * 64.0; let wound = step(i, 2.5); let e = max(W - 1.0, 0.0); let wide = smoothstep(0.5, 2.6, e); let far = abs(uv.x);
      let line = clamp((1.0 - abs(far - e)) / 0.45, 0.0, 1.0) * mix(1.0, 0.70, wide); let veil = mix(1.0, 0.30 + 0.14 * pow(min(far / max(e, 0.01), 1.0), 3.0), wide) * step(far, e);
      let k = max(line, veil); let x = mix(uv.x / max(W, 1.0), far - e, wide);
      let day = mix(1.0, smoothstep(-0.9, 0.3, p.y - u.dusk.x - u.dusk.y * p.x), u.dusk.z); let pale = mix(vec3f(0.95, 0.93, 0.88), vec3f(0.92, 0.66, 0.38), wound) * 0.80;
      let c = mix(pale, wire(x, wound), mix(1.0, clamp(line * 1.5 - 0.1, 0.0, 1.0), wide)) * mix(vec3f(1.0), mix(vec3f(0.46, 0.38, 0.37), vec3f(1.30, 0.98, 0.62), day), u.dusk.z);
      return vec4f(pow(clamp(vec3f(1.0) - exp(-c * 1.5), vec3f(0.0), vec3f(1.0)), vec3f(0.4545)), k);
    }`, { geometry: cords.geometry, depth: true, uniforms: { dusk: [-99, 0, 0] } });
  cordsSeen.material.depthWrite = false;
  const camF = V.norm([0, -Math.tan(EYE.pitch), -1]), camU = V.norm(V.cross([1, 0, 0], camF));
  const man = kit.shade(world, FIGURE, { w: 1.86, h: 1.50, depth: true, uniforms: { ...Object.fromEntries(PARTS.map((n) => [n, [0, 0, 0]])), size: 1, dot: 0.01, sits: 0, down: 0, open: 0, hinge: 1, box: [0, 0.42], camR: [1, 0, 0], camU, camF, sun: SUN, warm: LIT.warm, shade: LIT.shade, lit: 1 } });
  kit.post({ shadow: 0.4 });
  let hot = 0, grab = 0, paused = 0, ahead = 0, busy = null; const swing = [0, 0, 0, 0, 0, 0], MODES = [1, 2, 3, 1, 2, 4];
  /** where a place of the land is on the stage */
  const spotOn = new THREE.Vector3(), seen = ([x, y, D]) => { spotOn.set(x, y, -D).project(world.camera); return [spotOn.x * 480, spotOn.y * 270]; };
  const basis = new THREE.Matrix4(), AIM = [EYE.x, EYE.y - Math.tan(EYE.pitch) * 13, -13]; let sway = [0, 0];
  const sunAt = (q) => { let lit = 1; for (let i = 0, k = 0.6; i < 12; i++, k *= 1.28) { const c = V.add(q, SUN, k); lit = Math.min(lit, 0.5 + (c[1] - surface(c[0], -c[2])) / (k * 0.12)); } return clip(lit); };
  /** which line stands there at a time */
  const lineAt = (t) => { let k = -1; for (let i = 0; i < lines.length && t >= lines[i].start - 0.40; i++) k = i; return k; }, stands = (i, t) => i >= 0 && t < lines[i].end + 1.4 && t < gone(lines[i]) + 0.16;
  const gone = (x) => { const next = lines[x.i + 1]; return next ? Math.min(x.end + 1.1, Math.max(next.start - 0.48, Math.min(x.end - 0.06, next.start - 0.26))) : x.end + 1.1; };
  const words = (t) => {
    const k = lineAt(t), want = [k >= 0 && t < lines[k].end + 1.4 ? lines[k] : null, lines[k + 1] ?? null], old = lines[k - 1];
    // a slip that nobody reads any more takes the next line
    for (const l of want) if (l && !slips.some((s) => s.line === l)) { const s = slips.find((s) => !want.includes(s.line) && !(s.line && s.line === old && stands(k - 1, t))); if (s) { s.line = l; if (s.text !== l.text) { s.text = l.text; s.ends = []; s.work = engrave(l.text, s.b); } } }
    // one step of the engraving a frame, two if the line is wanted now
    const job = slips.find((s) => s.work && s.line === want[0]) ?? slips.find((s) => s.work); if (job && busy && busy !== job && busy.work) busy.work = engrave(busy.text, busy.b); busy = job;
    if (job) for (let n = job.line === want[0] ? 2 : 1; n > 0 && job.work; n--) { const q = job.work.next(); if (q.done) { job.ends = q.value; job.work = null; job.t.needsUpdate = true; } }
    slips.forEach((s, i) => {
      const x = s.line, next = x && lines[x.i + 1], out = x ? gone(x) : 0, come = x ? Math.max(x.start - 0.34, x.i ? gone(lines[x.i - 1]) + 0.11 : -9) : 0, a = x && !s.work ? ramp(t, come, come + 0.17) * (1 - ramp(t, out, out + 0.12)) : 0, to = sungTo(s, t);
      hills.set({ [i ? "inkB" : "inkA"]: [a, to[0], to[1], s.ends.some((e) => e?.[0]) ? 1 : 0] });
    });
  };
  /** how near the next top is: 1 while he climbs towards it, 0 when the land beyond has come up */
  const climbs = (t) => { let k = 0; for (const s of plan.stops) if (s.kind === "top" || s.kind === "rest") k = Math.max(k, ramp(t, s.t - 14, s.t - 7) * (1 - ramp(t, s.t - 0.8, s.t + 2.6)) * (s.kind === "top" ? 1 : 0.7)); return k; };
  const NOW = { t: 0, dt: 0 }, haste = Math.max(1, 9 / Math.max(3.5, (end - plan.rests) * 0.6));
  /** how far we have come, and how high the land is held: the way keeps its height on the stage, and the ground under the words never lies much below the front slope */
  const stand = (t, climb, cuts) => {
    at.s = way(t); at.y = 0; for (let i = -3; i <= 3; i++) at.y += bare(pathX(at.s + DW + i * 1.5), at.s + DW + i * 1.5) * [1, 2, 3, 3, 3, 2, 1][i + 3] / 15; at.y = at.y * 0.66 - 0.74 + (plan.cut?.calm ? 0.42 : 0.10) * cuts;
    let low = 0; for (const x of [-2.6, 0, 2.6]) for (const D of [9.6, 10.3]) low = smax(low, apron(D) + 0.30 - bare(x, at.s + D) + at.y, 0.25); at.y -= Math.min(1.15, low);
    BEND.tilt = 0.115 * climb + 0.006;
  };
  /** on a top all six are struck, and then once in every bar as long as the refrain goes on */
  const bar = 4 / plan.beat, strum = (t) => gust.reduce((a, g) => { const x = t - g.t; return x < 0 || t > g.to ? a : Math.max(a, (x < bar ? 1 : 0.55) * Math.exp(-(x % bar) / 1.25)); }, 0);
  return {
    frame(m) {
      NOW.dt = m.dt; const t = NOW.t = m.t, tau = cut.state.tau = plan.cut ? cut.tau(t) : 2, climb = climbs(t), c0 = plan.cut, stop = plan.stops.find((s) => t >= s.t - 0.2 && t < s.until), rest = plan.stops.find((s) => s.kind === "cut"), cuts = c0 ? ramp(t, c0.t0 - 1, c0.t0 + 2.5) * (1 - ramp(t, rest.until - 1, rest.until + 7)) : 0;
      stand(t, climb, cuts);
      S.value = at.s; Y.value = at.y; TAU0.value = tau; TILT.value = BEND.tilt; words(t);
      sway = sway.map((v, i) => kit.follow(v, m.pointer.inside ? [m.pointer.x / 480, m.pointer.y / 270][i] : 0, 0.45, m.dt));
      const eye = LIT.eye = [EYE.x + sway[0] * 0.55, EYE.y + sway[1] * 0.28, 0]; world.camera.position.set(...eye); world.camera.lookAt(...AIM); world.camera.updateMatrixWorld();
      // the light of the hour; while he climbs it stands low behind the hill, and on the top it breaks over the ridge
      const crown = plan.tops.reduce((a, x) => (t > x - 0.5 ? Math.max(a, ramp(t, x - 0.5, x + 1.2) * Math.exp(-Math.max(0, t - x - 2) / 7)) : a), 0), light = day(m.p, climb, crown, cuts), look1 = { eye, ...light, s: at.s, y: at.y, tau, tilt: BEND.tilt, old: clip(m.p * 1.12 - 0.04) ** 1.15, fresh: c0 ? 0.42 * (1 - ramp(t, c0.t1 + 6, c0.t1 + 70)) : 0, dusk: [-99, 0, 0] };
      // in the end the sun goes down behind the land to the right: the shadow comes up from the right front corner to the ridge where he sits
      const eve = clip((t - plan.rests - 4) / Math.max(4, end - plan.rests - 7)); if (eve > 0) { const ridge = surface(pathX(at.s + DW), DW), lean = mix(0.20, 0.07, eve); look1.dusk = [mix(-1.3 - lean * 6.6, ridge - 0.10, eve), lean, ramp(eve, 0, 0.25)]; look1.warm = V.mix(light.warm, [3.2, 1.55, 0.58], eve); look1.shade = V.mix(light.shade, [0.215, 0.128, 0.112], eve); light.warm = look1.warm; light.shade = look1.shade; }
      duskN.value.set(...look1.dusk); cordsSeen.set({ dusk: look1.dusk }); hills.set({ glow: ramp(t, end - 20, end - 5) * ramp(eve, 0.3, 0.6) });
      sunN.value.set(...light.sun); warmN.value.set(...light.warm); shadeN.value.set(...light.shade);
      for (const x of [hills, sides]) x.set(look1);
      const sit = t > plan.rests + 0.5 ? (t - plan.rests - 0.5) * haste : -1;
      // the strings: the low ones with the bass, the high ones with the treble; loud on the tops, and at the very end one after the other comes to rest
      const loud = 0.30 + 0.70 * plan.tops.reduce((a, x) => Math.max(a, ramp(t, x - 0.2, x + 0.3) * (1 - ramp(t, x + 36, x + 44)) * (0.62 + 0.38 * Math.exp(-Math.max(0, t - x) / 8))), 0), beat = t * plan.beat, plays = ramp(sit, 6.6, 7.6);
      swing.forEach((v, i) => { const own = (i < 2 ? m.bass : i < 4 ? m.mid : m.high) * (0.55 + 0.45 * m.beat), b = Math.floor(beat * 2 - i * 0.37), plucked = Math.exp(-((beat * 2 - i * 0.37) - b) * 0.55) * (chance(b * 1.3 + i * 5) > 0.55 ? 1 : 0.35), rests = end - 13 + i * 1.6, last = t > end - 5.2 && i === 5 ? 0.95 * Math.exp((end - 5.2 - t) / 2.6) * ramp(end - t, 0, 0.5) : 0, to = Math.max(last, mix(Math.max(own * loud, strum(t - i * 0.045)), 0.75 * plucked, plays) * (1 - ramp(t, rests, rests + 1.5))) * m.play; swing[i] = kit.follow(v, to * 0.10, to * 0.10 > v ? 0.04 : 0.30, m.dt); });
      curls(); const B = cords.lay(swing, MODES);
      bone.forEach((b, i) => { const h = B[i]; b.visible = !!h; if (h) { const y = surface(h.x, h.D), tall = Math.max(0.02, (h.y - y) / 0.33) * h.bone; b.position.set(h.x, y - 0.012, -h.D); b.rotation.set(0, 0, Math.atan(h.tilt)); b.scale.set(1, tall, 1); } });
      // he goes with the wood, a step to a beat. When the music is stopped he ends his step and waits
      const n0 = Math.ceil(at.s / PACE - 0.62 - 0.001), toEnd = (n0 + 0.62) * PACE - at.s; paused = kit.follow(paused, m.playing ? 0 : 1, m.playing ? 0.12 : 0.30, m.dt); ahead = m.playing ? Math.max(0, ahead - 0.22 * m.dt) : kit.follow(ahead, toEnd, 0.20, m.dt);
      const wa = at.s + ahead, Dm = DW + ahead, wx = pathX(wa + DW), along = Math.atan(pathX(wa + DW + 0.5) - pathX(wa + DW - 0.5)), foot = surface(wx, Dm), rise = (surface(wx, Dm + 0.35) - surface(wx, Dm - 0.35)) / 0.7, still = Math.max(plan.still(t), ramp(paused, 0.55, 0.98)), since = stop ? t - stop.t : 0;
      const wonder = stop?.kind === "wonder" ? ramp(since, 1.0, 1.8) * (1 - ramp(since, 4.7, 5.4)) : 0, w1 = plan.wonder?.until ?? 1e9, light1 = ramp(t, w1, w1 + 0.5) * (1 - ramp(t, w1 + 5, w1 + 7)), gaze = stop?.kind === "top" ? 0.42 * Math.sin(clip((since - 0.8) / 4.6) * 6.2832) : 0;
      const g = gait({ turns: wa / PACE / 2, ground: (x, z) => (surface(wx + x * TALL, Dm - z * TALL) - foot) / TALL, track: (z) => (pathX(wa + DW - z * TALL) - wx) / TALL, yaw: -along, look: -0.24 + gaze, step: STEP, slope: rise, rest: still, scratch: wonder, spring: light1, sit, beat: sit < 0 ? Math.sin(t * 13) : Math.min(t, end - 3.6) * plan.beat, done: ramp(t, end - 3.4, end - 1.6) });
      const spot = [wx, foot, -Dm], from0 = V.add(spot, [0, 0.52 * TALL, 0]), look = V.norm(V.sub(from0, eye)), far = V.len(V.sub(from0, eye));
      const camR = V.norm(V.cross(look, [0, 1, 0])), camU = V.cross(camR, look); man.quaternion.setFromRotationMatrix(basis.makeBasis(new THREE.Vector3(...camR), new THREE.Vector3(...camU), new THREE.Vector3(...look).negate())); const box = sit >= 0 ? [-0.14, 0.92] : [0, 0.42]; man.position.set(...V.add(V.add(from0, look, -0.42), camR, box[0] * TALL * (far - 0.42) / far)); man.scale.setScalar(TALL * (far - 0.42) / far);
      man.set({ ...Object.fromEntries(PARTS.map((n) => [n, g[n]])), camR, camU, camF: look, ...light, sits: (g.open ?? 0) > 0.01 ? 1 : 0, down: g.down ?? 0, open: g.open ?? 0, box, dot: far / 775 / TALL / 2, lit: Math.max(sit >= 0 ? 0.9 : 0, sunAt(V.add(spot, [0, 0.8, 0]))) });
      const up = (p) => p.map((x) => x * TALL), sad = B[0]; hills.set({ man: spot, b0: up(g.hem), b1: up(V.add(g.chest, g.spine, 0.02)), b2: up(V.add(g.caseAt, g.caseUp, -0.13)), b3: up(V.add(g.caseAt, g.caseUp, 0.38)), b4: up(V.add(g.heelL, [0, -0.02, 0])), b5: up(V.add(g.heelR, [0, -0.02, 0])), b6: up(g.crown), tip: (() => { const w = at.s + 13.8, k = clip((river(w + 0.3) - river(w - 0.3)) / 0.6, -0.62, 0.62); return [river(w), k, bank(w), 1 / Math.hypot(1, k)]; })(), pool: land3.pool ? 1 - ramp(Math.abs(at.s + 12 - land3.pool.w), 9.5, 12) : 0, going: m.playing ? 1 : 0, trod: wa / PACE - 0.62 + 0.4, sad0: sad ? [sad.x - 0.52, sad.y - 0.09, -sad.D] : [0, 0, 99], sad1: sad ? [sad.x + 0.52, sad.y - 0.09, -sad.D] : [1, 0, 99], hot: (hot = kit.follow(hot, m.hover === "play" ? 1 : 0, 0.08, m.dt)) });
      sides.set({ p: m.p, grab: (grab = kit.follow(grab, m.hover === "seek" ? 1 : 0, 0.08, m.dt)) });
      { const h = seen([HUB[0], apron(HUB[1]), HUB[1]]); kit.controls({ play: { x: h[0], y: h[1], r: 30 }, seek: { path: Array.from({ length: 33 }, (_, i) => { const x = mix(WAY[0], WAY[1], i / 32); return seen([x, APRON.y - THICK + 0.42, frontAt(x)]); }), reach: 14 } }); }
    },
  };
}
