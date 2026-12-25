// The sleeve of ThreeTunes' own tune, drawn here, so that players have a cover to show without anyone else's picture.
import { canvasOf } from "./type.ts";

export function sleeve(n = 640): HTMLCanvasElement {
  const c = canvasOf(n, n), g = c.getContext("2d")!, k = n / 640;
  g.scale(k, k);
  const sky = g.createLinearGradient(0, 0, 0, 640);
  for (const [at, col] of [[0, "#0e3b4c"], [0.42, "#3f8d95"], [0.62, "#f0c98a"], [0.72, "#ee8f63"], [0.721, "#123f4e"], [1, "#0a2733"]] as const) sky.addColorStop(at, col);
  g.fillStyle = sky; g.fillRect(0, 0, 640, 640);
  g.fillStyle = "#fff3d6"; g.beginPath(); g.arc(320, 461, 92, Math.PI, 0); g.fill();
  for (let i = 0; i < 11; i++) { const w = 184 * (1 - i / 13) + 26 * Math.sin(i * 2.1), y = 470 + i * 15; g.globalAlpha = 0.85 - i * 0.07; g.fillRect(320 - w / 2, y, w, 5); }
  g.globalAlpha = 1;
  // a letter, crossing the sky
  g.translate(372, 214); g.rotate(-0.2);
  g.fillStyle = "#fbf6ea"; g.fillRect(-92, -60, 184, 120);
  g.strokeStyle = "#c9b48f"; g.lineWidth = 3; g.beginPath(); g.moveTo(-92, -60); g.lineTo(0, 14); g.lineTo(92, -60); g.stroke();
  g.fillStyle = "#e0563f"; g.beginPath(); g.arc(0, 12, 15, 0, 7); g.fill();
  return c;
}
