// The built app (tools/macos.ts) in its own window, by scripted clicks, picture by picture:
//   node tools/try.ts [player own room skins make keys away …] [--out /tmp/orgel-try] [--app <.app>] [--wait 600]
// With a folder of its own, away from the listener's songs and themes, and Spotify and Music left alone. It shows windows,
// so it only runs while nobody uses the Mac (and the screen is not locked), and closes the app when they come back. Nothing is heard.
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { music } from "./fixtures/music.ts";

const root = join(import.meta.dirname, ".."), argv = process.argv.slice(2), opt = (n: string, d: string) => { const i = argv.indexOf("--" + n); return i < 0 ? d : argv[i + 1]; };
const name = JSON.parse(readFileSync(join(root, "threert.json"), "utf8")).name as string, app = opt("app", join(root, `.build/${name}.app`)), out = opt("out", "/tmp/orgel-try");
mkdirSync(out, { recursive: true });
const examples = JSON.parse(readFileSync(join(root, "assets/themes/index.json"), "utf8")).length as number;
const songs = music(join(out, "music"), root), rest = (ms: number) => new Promise((f) => setTimeout(f, ms));
const idle = () => +execFileSync("ioreg", ["-c", "IOHIDSystem"], { encoding: "utf8" }).match(/"HIDIdleTime" = (\d+)/)![1] / 1e9;
/** Behind the lock screen WebKit draws nothing and, after some seconds, passes on no clicks: the forms and the progress line are dead there. */
const locked = () => /"CGSSessionScreenIsLocked"=Yes/.test(execFileSync("ioreg", ["-n", "Root", "-d1"], { encoding: "utf8" }));

class Gone extends Error {}
interface State { pid: number; t: number; toFirstPicture: number; failure: string | null; typing: boolean; frames: number; msInFrame: number; slowestMs: number; panel: any; page?: any }
class Run {
  private readonly folder: string; private readonly begun = Date.now(); n = 0; slowest = 0;
  /** `after`: goes on with the folder another part left. */
  constructor(part: string, o: { song?: string; after?: string }) {
    this.folder = join(out, part);
    const data = join(out, o.after ?? part, "data");
    rmSync(this.folder, { recursive: true, force: true }); mkdirSync(this.folder, { recursive: true }); mkdirSync(data, { recursive: true });
    writeFileSync(join(this.folder, "drive"), ""); rmSync(join(this.folder, "state.json"), { force: true });
    const env = { APP_DATA: data, APP_DRIVE: join(this.folder, "drive"), APP_STATE: join(this.folder, "state.json"), ...(o.song ? { APP_SONG: join(songs, o.song) } : {}) };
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
  /** A slider or the progress line pressed at `p`, 0..1, and moved to `to`. */
  async slide(what: string, p: number, to = p) {
    const s = await this.until(`a line "${what}"`, (s) => s.page?.lines?.[what]), line = s.page.lines[what] as [number, number][];
    const at = (q: number) => { const i = Math.min(line.length - 2, Math.floor(q * (line.length - 1))), k = q * (line.length - 1) - i; return line[i].map((v, j) => v + (line[i + 1][j] - v) * k); }, [x, y] = at(p), [tx, ty] = at(to);
    this.do({ type: "click", x, y, ...(to !== p ? { drag: [tx - x, ty - y] } : {}) });
    await this.wait(400);
  }
  give(...names: string[]) { this.do({ type: "give", files: names.map((n) => join(songs, n)) }); }
  async shot(label: string, wait = 0) {
    if (wait) await this.wait(wait);
    const s = this.state()!;
    execFileSync("screencapture", ["-x", "-o", `-l${s.panel.number}`, join(this.folder, `${++this.n}-${label}.png`)]);
  }
  async close() { this.do({ type: "quit" }); await rest(900); const pid = this.state()?.pid; try { if (pid) process.kill(pid); } catch { /* it is gone */ } }
  get log() { return existsSync(join(this.folder, "log.txt")) ? readFileSync(join(this.folder, "log.txt"), "utf8") : ""; }
}
const plays = (title: string) => (s: State) => s.page?.title === title && s.page.playing;
const fits = (worn: RegExp | null) => (s: State) => s.page?.dressed && (worn ? worn.test(s.page.worn ?? "") : !s.page.worn);

const PAPER = "Nora Vale - Paper Lighthouse.wav", LEMON = "米津玄師 - Lemon.wav", SEAT = "The Late Ferry - Window Seat.wav";
const near = (a: number, b: number, by = 0.06) => Math.abs(a - b) < by;

const PARTS: Record<string, { song?: string; after?: string; /** only when it is named: it uses the plan of whoever is signed in */ asks?: boolean; f: (r: Run) => Promise<void> }> = {
  // the first look, a song without a theme, then the list
  player: { song: PAPER, f: async (r) => {
    const s = await r.until("the player", fits(null)); console.log(`  first picture after ${s.toFirstPicture.toFixed(1)} s`);
    await r.shot("first", 1200);
    await r.click("songs"); await r.shot("songs", 500); await r.click("file"); await r.until("the song", plays("Paper Lighthouse")); await r.click("back"); await r.until("the player", fits(null)); await r.shot("song", 2500);
    const a = r.state()!.page.time; await r.wait(1500); if (!(r.state()!.page.time > a + 1)) throw new Error("the song does not go on");
    await r.until("a sound", (s) => s.page.loud > 0.01);
  } },
  // a song with a theme is shown in it, by itself; its tags; the classic player and back
  own: { song: LEMON, f: async (r) => {
    await r.until("the player", fits(null)); await r.click("songs"); await r.click("file"); await r.until("the song", plays("Lemon")); await r.click("back"); await r.until("its theme", fits(/lemon/)); await r.shot("theme", 1500);
    r.do({ type: "cursor", x: 480, y: 300 }); await r.shot("tags", 700); await r.click("classic"); await r.until("the player", fits(null)); await r.shot("classic", 1000); await r.click("offer"); await r.until("its theme", fits(/lemon/));
  } },
  // songs dropped on it; volume, equaliser, the progress line, next; typing in the search field
  hand: { f: async (r) => {
    await r.until("the player", fits(null)); r.give(PAPER, SEAT, LEMON); await r.until("the song", plays("Paper Lighthouse")); await r.until("three songs", (s) => s.page.list === 3);
    await r.slide("volume", 0.9, 0.4); await r.until("the volume", (s) => near(s.page.volume, 0.4)); await r.slide("eq2", 0.5, 0.9); await r.slide("eq8", 0.5, 0.2); await r.shot("equaliser", 600); await r.click("eq"); await r.until("the equaliser off", (s) => !s.page.eq);
    await r.slide("seek", 0.5); await r.until("half of it", (s) => near(s.page.time, 27, 3)); await r.click("next"); await r.until("the next", plays("Window Seat")); await r.click("next"); await r.until("the next", plays("Lemon")); await r.until("its theme", fits(/lemon/));
    r.do({ type: "cursor", x: 480, y: 300 }); await r.wait(700); await r.click("list"); await r.until("the list", (s) => s.page.pane === "list"); await r.shot("list", 400); await r.click("shut-pane"); await r.click("songs").catch(() => r.click("themes")); await r.shot("where", 500);
    await r.wait(2500); // the list is kept a moment after it changed
  } },
  // the same folder, opened again: the list, the place and the volume are there
  again: { after: "hand", f: async (r) => { await r.until("the list", (s) => s.page?.list === 3 && s.page.title === "Lemon" && near(s.page.volume, 0.4)); await r.until("its theme", fits(/lemon/)); await r.shot("again", 1200); } },
  // covered or on another Space: nothing is drawn, the song goes on, and the next one comes
  away: { f: async (r) => {
    await r.until("the player", fits(null)); r.give(PAPER, SEAT); await r.until("the song", plays("Paper Lighthouse")); await r.until("its length", (s) => s.page.time > 1 && fits(null)(s)); await r.slide("seek", 0.93); await r.wait(300);
    r.do({ type: "hide" }); await r.wait(1500); const s = r.state()!; if (s.frames > 3 || s.page.loud < 0.005) throw new Error(`hidden: ${s.frames} frames in 0.25 s, loudness ${s.page.loud}`);
    await r.until("the next song, unseen", plays("Window Seat")); await r.until("its sound", (s) => s.page.loud > 0.005 && s.page.time > 1); r.do({ type: "unhide" }); await r.shot("back", 1200); if (!(r.state()!.frames > 8)) throw new Error("it does not draw again");
  } },
  type: { f: async (r) => { await r.until("the player", fits(null)); r.give(PAPER); await r.until("the song", plays("Paper Lighthouse")); await r.click("offer"); await r.click("wish"); await r.until("the keyboard", (s) => s.typing); r.do({ type: "type", text: "a lamp, please" }); await r.shot("typed", 900); await r.click("shut-pane"); await r.until("the player", (s) => !s.page.pane); } },
  // a real agent is asked for a theme and looks the song up on the web (nobody ever sang this one); stopped before it writes
  research: { asks: true, f: async (r) => {
    await r.until("the player", fits(null)); r.give(PAPER); await r.until("the song", plays("Paper Lighthouse")); await r.click("offer"); await r.click("start"); await r.until("a search", (s) => s.page.making?.looked.length, 60); await r.shot("reading", 1500);
    const m = (await r.until("what it found", (s) => s.page.making?.findings || s.page.making?.error, 240)).page.making; if (m.error) throw new Error(m.error); console.log(`  ${m.looked.length} look-ups; ${m.findings.background.slice(0, 300)}`); await r.shot("found", 700); await r.click("stop-making"); await r.until("stopped", (s) => !s.page.making);
  } },
  // the other two players
  skins: { f: async (r) => {
    await r.until("the player", fits(null)); r.give(PAPER, SEAT); await r.until("the song", plays("Paper Lighthouse"));
    for (const [i, id] of [[1, "lagoon"], [2, "mercury"]] as const) { await r.click("themes"); await r.click(`choose:${i}`); await r.until("the player in the room", (s) => s.page.up); await r.click("use"); await r.until(id, (s) => s.page.skin === id && fits(null)(s)); await r.shot(id, 2200); }
  } },
  room: { f: async (r) => { await r.until("the player", fits(null)); await r.click("themes"); await r.until("the room", (s) => s.page.up); await r.shot("player", 900); for (let i = 3; i < 3 + examples; i++) { await r.click(`choose:${i}`); await r.until("the theme", (s) => s.page.up); await r.shot(`theme-${i}`, 1600); } } },
};
const names = argv.filter((a) => a in PARTS), wait = +opt("wait", "0"), until = Date.now() + wait * 1000;
let wrong = 0;
for (const part of names.length ? names : Object.keys(PARTS).filter((k) => !PARTS[k].asks)) {
  while (idle() < 45 || locked()) { if (Date.now() > until) { console.log(locked() ? "the screen is locked; nothing was opened" : "somebody uses this Mac; nothing was opened"); process.exit(9); } await rest(3000); }
  const r = new Run(part, PARTS[part]), t = Date.now();
  try { await PARTS[part].f(r); console.log(`${part}: ok, ${((Date.now() - t) / 1000).toFixed(1)} s, slowest frame ${r.slowest.toFixed(0)} ms`); }
  catch (e) { if (e instanceof Gone) { await r.close(); console.log(`${part}: they are back, closed`); process.exit(9); } wrong++; console.log(`✗ ${part}: ${(e as Error).message}`); try { await r.shot("wrong"); } catch { /* no window */ } }
  await r.close();
  for (const l of new Set(r.log.split("\n").filter((l) => /error|warn|panic/i.test(l) && !/"type":"diagnostic"/.test(l)))) console.log("  " + l.slice(0, 300));
}
process.exit(wrong ? 1 : 0);
