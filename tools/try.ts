// The built app (tools/macos.ts) used by script, part by part, each with a folder and songs of its own; nothing is heard:
//   node tools/try.ts [first songs themes matching collection windows …] [--out /tmp/player-try] [--app <.app>] [--wait 600]
// It opens windows, so it runs while nobody uses the Mac and closes everything when they come back. Behind the lock screen
// it runs too: there the windows are drawn from a copy of the app without the glass, which cannot be drawn there.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { free, Gone, locked, Run, type State } from "../engine/macos/Widget/tests/run.ts";
import { music } from "./fixtures/music.ts";

const root = join(import.meta.dirname, ".."), argv = process.argv.slice(2), opt = (n: string, d: string) => { const i = argv.indexOf("--" + n); return i < 0 ? d : argv[i + 1]; };
const name = JSON.parse(readFileSync(join(root, "app.json"), "utf8")).name as string, out = opt("out", "/tmp/player-try"), behind = locked();
let app = opt("app", join(root, `.build/${name}.app`));
if (!await free(+opt("wait", "0"), true)) { console.log("somebody uses this Mac; nothing was opened"); process.exit(9); }
mkdirSync(out, { recursive: true });
if (behind) {
  const copy = join(out, basename(app));
  rmSync(copy, { recursive: true, force: true }); execFileSync("ditto", [app, copy]);
  execFileSync("plutil", ["-replace", "UIDesignRequiresCompatibility", "-bool", "YES", join(copy, "Contents/Info.plist")]);
  execFileSync("codesign", ["--force", "--sign", "-", "--timestamp=none", "--preserve-metadata=entitlements", copy], { stdio: "ignore" });
  app = copy;
}

interface Now { kind: string; song: string | null; title: string; theme: string | null; themeName: string; why: string; playing: boolean; time: number; at: number; volume: number; muted: boolean; shuffle: boolean; repeat: string; offer: { text: string; action?: string } | null; notice: string | null; classic: boolean }
interface Song { id: string; title: string; artist: string; album: string; theme: string | null; themeName: string; why: string; chosen: string | null; lost: boolean }
interface S extends State { now: Now; songs: Song[]; queue: { items: string[]; at: number }; shelf: { collections: { id: string; name: string; kind: string; themes: string[]; problems: string[] }[]; themes: { id: string; name: string }[] }; settings: any; making: any; work: { id: string; text: string; error?: string }[]; loud: number; where: { piece?: string; n?: number; buttons?: Record<string, [number, number]>; play?: [number, number] }; windows: Record<string, number> }

class Player extends Run<S> {
  readonly songs: string;
  constructor(part: string, data?: string) {
    const folder = join(out, part);
    if (!data) rmSync(folder, { recursive: true, force: true });
    mkdirSync(folder, { recursive: true });
    super(app, folder, { THREERT_AGENTS: join(root, "tools/fixtures/agents"), ...(behind ? { THREERT_LOCKED: "1" } : {}) }, data);
    this.songs = join(folder, "music");
    if (!existsSync(this.songs)) music(this.songs, root);
  }
  act(name: string, args: object = {}) { this.do({ type: "act", name, args }); }
  up() { return this.until("the first picture", (s) => s.widget.shown && s.where.piece, 20); }
  async give(...names: string[]) { const n = (this.state?.songs.length ?? 0) + names.length; this.do({ type: "drop", files: names.map((f) => join(this.songs, f)) }); return this.until("the songs", (s) => s.songs.length >= n && !s.work.length, 20); }
  song(title: string) { const s = this.state!.songs.find((s) => s.title === title); assert.ok(s, `no song ${title}`); return s; }
  /** A button of the player, pressed on the picture. */
  async press(button: string) { const at = (s: S) => (button === "play" ? s.where.play : s.where.buttons?.[button]), s = await this.until(`the button "${button}"`, at); await this.click(...at(s)!); }
  /** The stage shows this theme or player. */
  shows(piece: string, seconds = 15) { return this.until(`${piece} on the stage`, (s) => s.where.piece?.startsWith(piece), seconds); }
  async picture(window: string, label = window, wait = 500) {
    await this.wait(wait);
    const to = join(this.folder, `${label}.png`);
    rmSync(to, { force: true });
    if (!behind) {
      const id = window === "widget" ? this.state!.widget.number : this.state!.windows[window];
      if (id) execFileSync("screencapture", ["-x", "-o", `-l${id}`, to]);
    } else if (window !== "widget") { this.do({ type: "snap", window, to }); await this.until("a picture", () => existsSync(to), 4); }
    return to;
  }
  async open(window: string) { this.do({ type: "window", name: window }); await this.until(`the window ${window}`, (s) => s.windows[window], 5); }
}

const pace = (s: S) => `${s.frames * 4} pictures a second, ` + `${(s.busyMs / Math.max(1, s.frames)).toFixed(1)} ms each`;
const PAPER = "Nora Vale - Paper Lighthouse.wav", FERRY = "The Late Ferry - Window Seat.wav", LEMON = "米津玄師 - Lemon.wav";
const parts: Record<string, () => Promise<Player>> = {
  // Before anybody brought a song: the tune that comes with it, in a player that answers to clicks.
  async first() {
    const r = new Player("first"), s = await r.up();
    console.log(`  first picture after ${s.toFirstPicture.toFixed(1)} s`);
    assert.equal(s.now.kind, "tune"); assert.equal(s.now.playing, false); assert.equal(s.now.classic, true); assert.ok(s.now.offer);
    await r.picture("widget", "player");
    await r.press("play"); await r.until("sound", (s) => s.now.playing && s.loud > 0.001);
    const f = await r.until("it moves", (s) => s.frames > 8, 5); console.log(`  ${pace(f)}`);
    await r.press("play"); await r.until("a pause", (s) => !s.now.playing);
    await r.until("rest", (s) => s.frames === 0 && s.busyMs < 3, 12);
    await r.press("shuffle"); await r.until("shuffle", (s) => s.now.shuffle);
    await r.press("mute"); await r.until("mute", (s) => s.now.muted);
    // No songs yet: Next shows what they can wear.
    await r.press("next"); const t = await r.until("a theme to look at", (s) => s.now.kind === "try" && !!s.now.theme, 8); await r.shows(t.now.theme!);
    r.do({ type: "strip", on: true }); await r.wait(400); await r.picture("strip"); await r.picture("widget", "tour");
    return r;
  },
  // Songs, and the theme one of them has.
  async songs() {
    const r = new Player("songs"); await r.up();
    await r.give(PAPER); await r.until("it plays", (s) => s.now.playing && s.now.title === "Paper Lighthouse" && s.now.theme === null && s.loud > 0.001);
    await r.give(LEMON, FERRY);
    assert.equal(r.song("Lemon").theme, "examples/lemon");
    r.act("play", { songs: [r.song("Lemon").id, r.song("Window Seat").id], at: 0 });
    await r.until("its theme", (s) => s.now.theme === "examples/lemon" && s.now.playing, 5); await r.shows("examples/lemon");
    r.act("seek", { t: 228 }); await r.until("the place", (s) => s.now.time >= 227); await r.wait(2500);
    const f = r.state!; console.log(`  the theme: ${pace(f)}`);
    await r.picture("widget", "theme");
    await r.open("library"); await r.picture("library");
    r.do({ type: "strip", on: true }); await r.wait(400); await r.picture("strip");
    r.act("next"); await r.until("the next, in the player", (s) => s.now.title === "Window Seat" && s.now.theme === null, 5); await r.shows("quiet");
    r.act("pause"); await r.until("a pause", (s) => !s.now.playing);
    // All of it is there again the next time.
    const data = join(r.folder, "data"); await r.close();
    assert.deepEqual(["songs.json", "queue.json", "place.json"].filter((f) => !existsSync(join(data, f))), []);
    const again = new Player("songs", data), s = await again.up();
    assert.equal(s.songs.length, 3); assert.equal(s.now.title, "Window Seat"); assert.equal(s.now.playing, false);
    return again;
  },
  // Every theme that comes with it, one after the other, with sound: none may hold the app up.
  async themes() {
    const r = new Player("themes"), s = await r.up(), took: [number, string][] = [];
    for (const id of s.shelf.collections.find((c) => c.kind === "examples")!.themes) {
      const t = Date.now(); r.act("try", { theme: id }); await r.shows(id, 25);
      took.push([(Date.now() - t) / 1000, id.split("/")[1]]);
      await r.until(`${id} is heard`, (s) => s.now.playing && s.loud > 0.001, 5);
    }
    console.log("  s until it is there: " + took.sort((a, b) => b[0] - a[0]).map(([s, id]) => `${id} ${s.toFixed(1)}`).join(", "));
    return r;
  },
  // Which song gets which theme: by itself, by rules, by hand.
  async matching() {
    const r = new Player("matching"); await r.up(); await r.give(PAPER, LEMON, FERRY);
    const worn = (title: string, theme: string | null) => r.until(`${title}: ${theme}`, (s) => s.songs.find((x) => x.title === title)?.theme === theme, 5), rule = (matching: object) => r.act("settings", { matching });
    rule({ automatic: "off", rules: [], songs: {} }); await worn("Lemon", null);
    rule({ automatic: "off", rules: [{ when: { artist: { contains: "ferry" } }, use: "examples/shanqiu" }], songs: {} }); await worn("Window Seat", "examples/shanqiu");
    rule({ automatic: "any", rules: [{ when: { title: { is: "Lemon" } }, use: "player:mercury" }], songs: {} }); await worn("Lemon", null); await worn("Window Seat", null);
    r.act("wear", { song: r.song("Lemon").id, use: "examples/viva" }); await worn("Lemon", "examples/viva");
    await r.open("settings"); r.do({ type: "tab", window: "settings", at: 1 }); await r.picture("settings", "matching");
    r.act("wear", { song: r.song("Lemon").id, use: null }); await worn("Lemon", null);
    rule({ automatic: "any", rules: [], songs: {} }); await worn("Lemon", "examples/lemon");
    // Written so that a person can read and change it.
    await r.until("settings.json", () => { try { return JSON.parse(readFileSync(join(r.folder, "data/settings.json"), "utf8")).matching.automatic === "any"; } catch { return false; } }, 5);
    return r;
  },
  // Somebody else's playlist in a folder: its theme knows the recording, whatever the file is called.
  async collection() {
    const r = new Player("collection"), repo = join(r.folder, "their-playlist"); await r.up();
    mkdirSync(join(repo, "harbour"), { recursive: true });
    for (const f of ["theme.js", "poster.png", "times.json"]) cpSync(join(root, "themes/shanqiu", f), join(repo, "harbour", f));
    await r.give(PAPER);
const known = "sha256:" + createHash("sha256").update(readFileSync(join(r.songs, PAPER)).subarray(44)).digest("hex");
    const { song, ...rest } = JSON.parse(readFileSync(join(root, "themes/shanqiu/threert.json"), "utf8"));
    writeFileSync(join(repo, "harbour/threert.json"), JSON.stringify({ ...rest, name: "Harbour", song: { ...song, title: "Quite Another Name", artist: "Nobody", also: undefined, recordings: [{ duration: 54.78, audio: [known] }] } }));
    writeFileSync(join(repo, "threert.json"), JSON.stringify({ name: "Songs for the Pier", description: "For walking home.", license: "MIT", contents: ["harbour"], playlist: { format: 1, kind: "playlist", tracks: [{ title: "Quite Another Name", artist: "Nobody", theme: "harbour" }, { title: "Lemon", artist: "米津玄師" }] } }));
    r.act("collect", { from: repo });
    const s = await r.until("its theme on the song", (s) => s.songs[0].themeName === "Harbour", 8); console.log(`  ${s.songs[0].why}`);
    await r.shows(s.songs[0].theme!);
    await r.open("library"); r.do({ type: "look", page: s.shelf.collections.find((c) => c.name === "Songs for the Pier")!.id }); await r.picture("library", "collection");
    r.do({ type: "look", page: "examples" }); await r.picture("library", "examples", 900);
    r.do({ type: "look", page: "players" }); await r.picture("library", "players");
    r.do({ type: "asks" }); await r.picture("library", "add", 900);
    return r;
  },
  // A theme is made (by a stand-in), worn, changed back, and shared.
  async make() {
    // (With marks on its letters, which a Mac gives back in other bytes than it was given.)
    const r = new Player("make"), marks = "Zoé Vale - ガラスの灯台.wav"; cpSync(join(r.songs, PAPER), join(r.songs, marks)); await r.up(); await r.give(marks);
    r.act("agents"); r.act("make", { song: r.state!.songs[0].id, wish: "a music box", agent: "claude" });
    await r.open("make"); await r.until("it looks things up", (s) => s.making?.looked?.length, 15); await r.picture("make", "researching", 100);
    let last = ""; const steps: string[] = [];
    const s = await r.until("the theme", (s) => { if (s.making && s.making.step !== last) steps.push(last = s.making.step); if (s.making?.error) throw new Error(s.making.error); return s.songs[0].theme; }, 60);
    console.log(`  ${steps.join(" → ")}`);
    assert.match(s.songs[0].theme!, /^mine\//); assert.equal(s.songs[0].themeName, "Cylinder and Comb");
    await r.shows(s.songs[0].theme!); await r.picture("make", "made", 800);
    const at = join(r.folder, "data/My Themes", s.songs[0].theme!.slice(5)), files = ["poster.png", "song.print", "theme.js", "threert.json", "times.json"];
    assert.deepEqual(files.filter((f) => !existsSync(join(at, f))), []);
    cpSync(join(at, "poster.png"), join(r.folder, "poster.png"));
    const { song } = JSON.parse(readFileSync(join(at, "threert.json"), "utf8")); assert.match(song.recordings[0].audio[0], /^sha256:/); assert.ok(song.box[2] - song.box[0] > 100);
    await r.open("library"); r.do({ type: "look", page: "mine" }); await r.picture("library", "mine");
    return r;
  },
  // Every window once.
  async windows() {
    const r = new Player("windows"); await r.up(); await r.open("library"); await r.picture("library", "empty");
    await r.give(PAPER, LEMON); r.do({ type: "look", page: "next" }); await r.picture("library", "next");
    await r.open("make"); await r.picture("make", "make", 3000);
    await r.open("settings"); await r.picture("settings", "general"); r.do({ type: "tab", window: "settings", at: 2 }); await r.picture("settings", "making");
    return r;
  },
};

const chosen = argv.filter((a, i) => a in parts && !argv[i - 1]?.startsWith("--")), list = chosen.length ? chosen : Object.keys(parts), running = new Set<Player>();
/** What was waited for, and the parts of the state that say why it did not come. */
function short(e: Error): string {
  const [head, state] = e.message.split(/; (?=\{)/), line = e.stack?.match(/try\.ts:(\d+)/g)?.at(-1) ?? "";
  try { const s = JSON.parse(state) as S; return `${head} (${line})\n  ${JSON.stringify({ now: s.now, where: { ...s.where, buttons: undefined }, songs: s.songs.map((x) => [x.title, x.theme]), work: s.work, windows: s.windows, frames: s.frames, busyMs: s.busyMs }).slice(0, 1200)}`; } catch { return `${e.message.slice(0, 600)} (${line})`; }
}
async function run(name: string) {
  const t = Date.now(); let r: Player | undefined;
  try { r = await parts[name](); running.add(r); console.log(`✓ ${name} · ${((Date.now() - t) / 1000).toFixed(1)} s`); }
  catch (e) {
    if (e instanceof Gone) { console.log("they are back, closed"); process.exitCode = 9; }
    else { console.log(`✗ ${name}: ${short(e as Error)}`); process.exitCode ||= 1; }
  }
  // (a part that failed left its app open)
  if (r) await r.close(); else { const pid = (() => { try { return JSON.parse(readFileSync(join(out, name, "state.json"), "utf8")).pid as number; } catch { return 0; } })(); if (pid) try { process.kill(pid); } catch { /* it is gone */ } }
  const log = join(out, name, "log.txt"), bad = existsSync(log) ? readFileSync(log, "utf8").split("\n").filter((l) => /core:|error|Fatal|exception/i.test(l) && !/"errors":0/.test(l)) : [];
  if (bad.length) console.log(bad.slice(0, 6).map((l) => "  " + l.slice(0, 400)).join("\n"));
}
// Two at a time: more would only measure how they wait for the graphics.
const rest = [...list]; await Promise.all([0, 1].map(async () => { for (let n; (n = rest.shift()) && !process.exitCode; ) await run(n); }));
console.log(out);
