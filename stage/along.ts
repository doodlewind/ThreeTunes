// The progress line of a theme: a straight line, an arc, or any curve, in stage px.
export type Seek = { from: [number, number]; to: [number, number]; reach?: number }
  | { x: number; y: number; r: number; start?: number; turn?: number; reach?: number }
  /** points in the order of the song, spaced evenly in its time, or each with the part of it (0..1) it stands for */
  | { path: [x: number, y: number, p?: number][]; reach?: number };

/** The place in the song a point stands for, 0..1; null away from the line. `loose`: while dragging, however far away. */
export function along(s: Seek | undefined, x: number, y: number, loose = false): number | null {
  if (!s) return null;
  const reach = s.reach ?? 14;
  if ("r" in s) {
    const d = Math.hypot(x - s.x, y - s.y);
    if (!loose && Math.abs(d - s.r) > reach) return null;
    const start = s.start ?? Math.PI / 2, turn = s.turn ?? -Math.PI * 2;
    let a = Math.atan2(y - s.y, x - s.x) - start;
    const dir = Math.sign(turn) || 1;
    a = (((a * dir) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const q = a / Math.abs(turn);
    return q <= 1 ? q : loose ? (a - Math.abs(turn) < Math.PI * 2 - a ? 1 : 0) : null;
  }
  const path = "path" in s ? s.path : [s.from, s.to] as [number, number, number?][], part = (i: number) => path[i][2] ?? i / Math.max(1, path.length - 1);
  let best = Infinity, at = 0;
  for (let i = 0; i + 1 < path.length; i++) {
    // the app asks this of 5000 places, eight times a second: no destructuring, and nothing for the parts that are far away
    const a = path[i], b = path[i + 1], ax = a[0], ay = a[1], bx = b[0], by = b[1];
    if (!loose && ((x < ax - reach && x < bx - reach) || (x > ax + reach && x > bx + reach) || (y < ay - reach && y < by - reach) || (y > ay + reach && y > by + reach))) continue;
    const dx = bx - ax, dy = by - ay, c = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(x - ax - dx * c, y - ay - dy * c);
    if (d < best) { best = d; at = part(i) + (part(i + 1) - part(i)) * c; }
  }
  return best < Infinity && (loose || best <= reach) ? at : null;
}

/** Where on the stage a part of the song (0..1) lies. */
export function pointAt(s: Seek, p: number): [number, number] {
  if ("r" in s) { const a = (s.start ?? Math.PI / 2) + (s.turn ?? -Math.PI * 2) * p; return [s.x + s.r * Math.cos(a), s.y + s.r * Math.sin(a)]; }
  const path = "path" in s ? s.path : [s.from, s.to] as [number, number, number?][], part = (i: number) => path[i][2] ?? i / Math.max(1, path.length - 1);
  for (let i = 0; i + 1 < path.length; i++) if (p <= part(i + 1) || i + 2 === path.length) { const k = (p - part(i)) / (part(i + 1) - part(i) || 1), [ax, ay] = path[i], [bx, by] = path[i + 1]; return [ax + (bx - ax) * k, ay + (by - ay) * k]; }
  return [path[0][0], path[0][1]];
}
