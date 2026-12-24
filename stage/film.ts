// How bright light is brought into what a display can show. Light has no upper end, a display has: whatever is brighter
// is not cut off but bent into the room that is left, so that a flame, a lit wall and shining water keep their drawing.
//
// Colours up to `start` stay as they are. Above it the strongest of the three primaries follows a shoulder that nears
// `peak` and never gets there. The others go along with it, which keeps the hue, or by themselves, which turns a red
// flame golden in its middle as film and eyes do; a mixture of both is what looks right. What is far too bright also
// pales, and that in Oklab, where blue does not turn violet and orange not pink on the way to white.
// (Compared by eye on a flame, turquoise water, orange plaster and four show lamps: ACES makes water white and red
// orange, AgX is dull and changes all the colours below as well, Khronos' neutral curve turns candlelight pink.)

/** `amount` 0…1: how early the bending begins (1: at 73 % grey, 0.5: at 88 %). `peak`: how many times brighter than white the display gets. */
export const FILM = `fn film(c: vec3f, amount: f32, peak: f32) -> vec3f {
  let start = 1.0 - 0.5 * amount; let most = max(c.r, max(c.g, c.b));
  if (most <= start) { return c; }
  let room = peak - start; let top = peak - room * room / (most + room - start);
  let alone = select(peak - room * room / (max(c, vec3f(start)) + room - start), c, c <= vec3f(start));
  let bent = mix(c * (top / most), alone, 0.45);
  let pale = 1.0 - 1.0 / (0.1 * amount * (most - top) + 1.0);
  let l = pow(max(mat3x3f(0.4122214708, 0.2119034982, 0.0883024619, 0.5363325363, 0.6806995451, 0.2817188376, 0.0514459929, 0.1073969566, 0.6299787005) * bent, vec3f(0.0)), vec3f(1.0 / 3.0));
  let v = mix(l, vec3f(pow(top, 1.0 / 3.0)), pale);
  return clamp(mat3x3f(4.0767416621, -1.2684380046, -0.0041960863, -3.3077115913, 2.6097574011, -0.7034186147, 0.2309699292, -0.3413193965, 1.7076147010) * (v * v * v), vec3f(0.0), vec3f(peak));
}`;
