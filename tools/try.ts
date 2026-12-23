// The built app (tools/macos.ts) in its own window, by scripted clicks, picture by picture:
//   node tools/try.ts [player own room skins make keys away …] [--out /tmp/orgel-try] [--app <.app>] [--wait 600]
// With a folder of its own, away from the listener's songs and themes, and Spotify and Music left alone. It shows windows,
// so it only runs while nobody uses the Mac, and closes the app when they come back. Nothing is heard.
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { music } from "./fixtures/music.ts";

const root = join(import.meta.dirname, ".."), argv = process.argv.slice(2), opt = (n: string, d: string) => { const i = argv.indexOf("--" + n); return i < 0 ? d : argv[i + 1]; };
const name = JSON.parse(readFileSync(join(root, "threert.json"), "utf8")).name as string, app = opt("app", join(root, `.build/${name}.app`)), out = opt("out", "/tmp/orgel-try");
mkdirSync(out, { recursive: true });
const songs = music(join(out, "music"), root), rest = (ms: number) => new Promise((f) => setTimeout(f, ms));
const idle = () => +execFileSync("ioreg", ["-c", "IOHIDSystem"], { encoding: "utf8" }).match(/"HIDIdleTime" = (\d+)/)![1] / 1e9;

class Gone extends Error {}
interface State { t: number; toFirstPicture: number; failure: string | null; typing: boolean; frames: number; msInFrame: number; slowestMs: number; panel: any; page?: any }
class Run {
  private readonly part: string; private readonly folder: string; private readonly begun = Date.now(); n = 0; slowest = 0;
  constructor(part: string, o: { song?: string; keep?: boolean }) {
    this.part = part; this.folder = join(out, part);
    if (!o.keep) rmSync(this.folder, { recursive: true, force: true });
    mkdirSync(join(this.folder, "data"), { recursive: true });
    writeFileSync(join(this.folder, "drive"), ""); rmSync(join(this.folder, "state.json"), { force: true });
    const env = { APP_DATA: join(this.folder, "data"), APP_DRIVE: join(this.folder, "drive"), APP_STATE: join(this.folder, "state.json"), ...(o.song ? { APP_SONG: join(songs, o.song) } : {}) };
    execFileSync("open", ["-n", "-g", "--stdout", join(this.folder, "log.txt"), "--stderr", join(this.folder, "log.txt"), ...Object.entries(env).flatMap(([k, v]) => ["--env", `${k}=${v}`]), app]);
  }
  state(): State | null { try { return JSON.parse(readFileSync(join(this.folder, "state.json"), "utf8")); } catch { return null; } }
  do(e: object) { appendFileSync(join(this.folder, "drive"), JSON.stringify(e) + "\n"); }
  /** Waits until it is so; throws when it takes too long, when the app stopped, or when somebody came back. */
  async until(what: string, f: (s: State) => unknown, seconds = 15): Promise<State> {
    for (const t = Date.now(); ; await rest(120)) {
      if (idle() < (Date.now() - this.begun) / 1000 - 3) throw new Gone();
      const s = this.state();
      if (s) this.slowest = Math.max(this.slowest, s.slowestMs);
      if (s?.failure) throw new Error(`the page stopped: ${s.failure}`);
      if (s && f(s)) return s;
      if (Date.now() - t > seconds * 1000) throw new Error(`${what}: not after ${seconds} s; ${JSON.stringify({ ...s?.page, where: undefined, html: undefined })}`);
    }
  }
  async wait(ms: number) { const t = Date.now(); await this.until("wait", () => Date.now() - t > ms, 999); }
  /** A click on what is called so, on the canvas or in the HTML. */
  async click(what: string, o: object = {}) {
    const s = await this.until(`a place for "${what}"`, (s) => s.page?.html?.[what] ?? s.page?.where?.[what]), [x, y] = s.page.html[what] ?? s.page.where[what];
    this.do({ type: "click", x, y, ...o });
    await this.wait(400);
  }
  async shot(label: string, wait = 0) {
    if (wait) await this.wait(wait);
    const s = this.state()!;
    execFileSync("screencapture", ["-x", "-o", `-l${s.panel.number}`, join(this.folder, `${++this.n}-${label}.png`)]);
  }
  async close() { this.do({ type: "quit" }); await rest(700); try { execFileSync("pkill", ["-f", `APP_DATA=${this.folder}`]); } catch { /* it is gone */ } }
  get log() { return existsSync(join(this.folder, "log.txt")) ? readFileSync(join(this.folder, "log.txt"), "utf8") : ""; }
}
const plays = (title: string) => (s: State) => s.page?.title === title && s.page.playing;
const fits = (worn: RegExp | null) => (s: State) => s.page?.dressed && (worn ? worn.test(s.page.worn ?? "") : !s.page.worn);

const PARTS: Record<string, { song?: string; f: (r: Run) => Promise<void> }> = {
  // the first look, a song without a theme, then the list
  player: { song: "Nora Vale - Paper Lighthouse.wav", f: async (r) => {
    const s = await r.until("the player", fits(null)); console.log(`  first picture after ${s.toFirstPicture.toFixed(1)} s`);
    await r.shot("first", 1200);
    await r.click("songs"); await r.shot("songs", 500); await r.click("file"); await r.until("the song", plays("Paper Lighthouse")); await r.click("back"); await r.until("the player", fits(null)); await r.shot("song", 2500);
    const a = r.state()!.page.time; await r.wait(1500); if (!(r.state()!.page.time > a + 1)) throw new Error("the song does not go on");
    await r.until("a sound", (s) => s.page.loud > 0.01);
  } },
  // a song with a theme is shown in it, by itself; its tags; the classic player and back
  own: { song: "米津玄師 - Lemon.wav", f: async (r) => {
    await r.until("the player", fits(null)); await r.click("songs"); await r.click("file"); await r.until("the song", plays("Lemon")); await r.click("back"); await r.until("its theme", fits(/lemon/)); await r.shot("theme", 1500);
    r.do({ type: "cursor", x: 480, y: 300 }); await r.shot("tags", 700); await r.click("classic"); await r.until("the player", fits(null)); await r.shot("classic", 1000); await r.click("offer"); await r.until("its theme", fits(/lemon/));
  } },
  room: { f: async (r) => { await r.until("the player", fits(null)); await r.click("themes"); await r.until("the room", (s) => s.page.up); await r.shot("player", 900); for (const i of [3, 4, 5, 6, 7, 8]) { await r.click(`choose:${i}`); await r.until("the theme", (s) => s.page.up); await r.shot(`theme-${i}`, 1600); } } },
};
const names = argv.filter((a) => a in PARTS), wait = +opt("wait", "0"), until = Date.now() + wait * 1000;
let wrong = 0;
for (const part of names.length ? names : Object.keys(PARTS)) {
  while (idle() < 45) { if (Date.now() > until) { console.log("somebody uses this Mac; nothing was opened"); process.exit(9); } await rest(3000); }
  const r = new Run(part, PARTS[part]), t = Date.now();
  try { await PARTS[part].f(r); console.log(`${part}: ok, ${((Date.now() - t) / 1000).toFixed(1)} s, slowest frame ${r.slowest.toFixed(0)} ms`); }
  catch (e) { if (e instanceof Gone) { await r.close(); console.log(`${part}: they are back, closed`); process.exit(9); } wrong++; console.log(`✗ ${part}: ${(e as Error).message}`); try { await r.shot("wrong"); } catch { /* no window */ } }
  await r.close();
  for (const l of new Set(r.log.split("\n").filter((l) => /error|warn|panic/i.test(l)))) console.log("  " + l.slice(0, 300));
}
process.exit(wrong ? 1 : 0);
