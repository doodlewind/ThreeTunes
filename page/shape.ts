// Where the thing is, for the desktop around it: what can be held and moved, what is a button, and what is not there at
// all (ThreeRT.widget.shape). Read from the picture itself, small, a few times a second.
import type { Play, Stage } from "../stage/stage.ts";

const W = 96, H = 54, MOVE = "1", PRESS = "2";

export class Shape {
  /** how long each part has been solid: what only flies by must not catch the mouse */
  private readonly solid = new Float32Array(W * H);
  private reading = false; private of: Play | null = null; private was = "";
  private readonly stage: Stage; private readonly widget: { shape(g: { columns: number; rows: number; cells: string }): void };
  constructor(stage: Stage, widget: Shape["widget"]) { this.stage = stage; this.widget = widget; }

  private async look(play: Play) {
    if (this.reading) return;
    this.reading = true;
    try {
      const m = await this.stage.mask(), first = this.of !== play;
      if (this.stage.play !== play) return;
      this.of = play;
      for (let i = 0; i < m.cells.length; i++) { const s = m.cells[i] > 100 ? 1 : 0; this.solid[i] = first ? s : this.solid[i] + (s - this.solid[i]) * 0.18; }
    } catch { /* the next look may see it */ } finally { this.reading = false; }
  }
  tell() {
    const play = this.stage.play;
    if (!play) return;
    void this.look(play);
    if (this.of !== play) return;
    let cells = "";
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) cells += play.hit(x * 10 + 5 - 480, 270 - y * 10 - 5) ? PRESS : this.solid[y * W + x] > 0.6 ? MOVE : "0";
    if (cells !== this.was) this.widget.shape({ columns: W, rows: H, cells: (this.was = cells) });
  }
}
