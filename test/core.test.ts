// The app without its windows and its stage: songs come, themes find them, collections are fetched, a theme is made.
import assert from "node:assert/strict";
import test from "node:test";
import { App } from "../core/app.ts";
import { songId } from "../core/library.ts";
import { quoted } from "../core/shelf.ts";
import { Fake, LONG, manifest, publish, THEME, TIMES } from "./host.ts";

const M = "/Users/me/Music";
async function start(set: (h: Fake) => void = () => {}, ready = true) {
  const h = new Fake();
  set(h);
  const app = new App(h, () => 0);
  h.app = app;
  const opening = app.open();
  await h.run();
  if (ready) app.heard({ op: "ready" });
  await opening; await h.run(0.1);
  return { h, app, act: async (name: string, a: any = {}, seconds = 0.1) => { app.act(name, a); await h.run(seconds); } };
}
const songs = (h: Fake) => { h.songs.set(`${M}/A/01 Harbour.mp3`, { title: "Harbour", artist: "The Quays", album: "Tide", duration: LONG }); h.songs.set(`${M}/A/02 Window.mp3`, { title: "Window", artist: "The Quays", album: "Tide", duration: 200 }); h.songs.set(`${M}/B/夜に駆ける.flac`, { title: "夜に駆ける", artist: "YOASOBI", album: "THE BOOK", duration: 258 }); };
const settings = (h: Fake) => JSON.parse(h.disk.get("settings.json")!);
const tidy = (h: Fake) => h.disk.set("settings.json", JSON.stringify({ library: { folders: ["~/Music"] } }));

test("an empty app plays its own tune in the classic player and asks for songs", async () => {
  const { h, act } = await start();
  assert.equal(h.told.now.kind, "tune"); assert.equal(h.shown.player, true); assert.match(h.shown.piece, /quiet/);
  assert.equal(h.player.path, "app:assets/tune.m4a"); assert.equal(h.player.playing, false);
  assert.equal(h.told.now.offer.action, "Add songs");
  await act("offer"); assert.equal(h.windows.at(-1)!.name, "songs");
  await act("toggle"); assert.equal(h.told.now.playing, true);
});

test("without songs, next and previous walk through the themes with the app's own tune, and round again", async () => {
  const { h, act } = await start(), all = h.told.shelf.themes.map((t: any) => t.id);
  assert.ok(all.length > 10);
  await act("toggle"); await act("next");
  assert.equal(h.told.now.kind, "try"); assert.equal(h.told.now.theme, all[0]); assert.equal(h.shown.player, false); assert.ok(h.player.playing); assert.equal(h.player.path, "app:assets/tune.m4a");
  await act("next"); assert.equal(h.told.now.theme, all[1]);
  await act("prev"); await act("prev"); assert.equal(h.told.now.kind, "tune"); assert.equal(h.shown.player, true);
  await act("prev"); assert.equal(h.told.now.theme, all.at(-1));
  await act("next"); assert.equal(h.told.now.kind, "tune");
});

test("songs come from folders; one that has a theme wears it, one that has none stays with the player", async () => {
  const { h, act } = await start((h) => { songs(h); tidy(h); });
  assert.equal(h.told.songs.length, 3);
  const [a, , c] = h.told.songs;
  assert.equal(c.theme, "examples/yoru"); assert.equal(c.why, "Title and artist"); assert.equal(a.theme, null);
  await act("play", { songs: [a.id, c.id], at: 0 });
  assert.equal(h.told.now.title, "Harbour"); assert.equal(h.shown.player, true); assert.equal(h.told.now.offer.action, "Make one"); assert.ok(h.player.playing);
  h.beat(true); await h.run(0.1);
  assert.equal(h.told.now.title, "夜に駆ける"); assert.equal(h.told.now.theme, "examples/yoru"); assert.match(h.shown.source, /themes\/yoru\/theme\.js$/);
  assert.equal(h.shown.song.title, "夜に駆ける");
  // only this once with the player; then the theme again
  await act("classic"); assert.equal(h.shown.player, true); assert.equal(h.told.now.offer.action, "Put it on");
  await act("themed"); assert.equal(h.shown.player, false);
  // for good
  await act("wear", { song: c.id, use: "player:ember" }); assert.equal(h.shown.player, true); assert.deepEqual(Object.values(settings(h).matching.songs), ["player:ember"]);
  await act("wear", { song: c.id, use: null }); assert.equal(h.shown.player, false); assert.deepEqual(settings(h).matching.songs, {});
});

test("rules: also the ones typed into settings.json while the app is open; what is wrong in it is named and kept", async () => {
  const { h, act } = await start((h) => { songs(h); tidy(h); });
  const [a, b] = h.told.songs;
  await act("settings", { matching: { rules: [{ when: { album: { is: "tide" }, title: { contains: "wind" } }, use: "examples/lemon" }] } });
  assert.equal(h.told.songs[1].theme, "examples/lemon"); assert.equal(h.told.songs[1].why, "Rule 1"); assert.equal(h.told.songs[0].theme, null);
  const s = settings(h); s.matching.rules.unshift({ when: { colour: { is: "red" } }, use: "player" }); s.matching.automatic = "off"; s.mine = "stays";
  h.disk.set("settings.json", JSON.stringify(s));
  await act("front");
  assert.equal(h.told.settings.problems.length, 1); assert.equal(h.told.songs[2].theme, null); assert.equal(h.told.songs[1].theme, "examples/lemon");
  await act("settings", { player: "ember" });
  assert.equal(settings(h).mine, "stays"); assert.equal(settings(h).player, "ember");
  assert.ok(a.id !== b.id);
});

test("a collection from GitHub: an album with a theme of somebody else in it", async () => {
  const { h, act } = await start((h) => {
    songs(h); tidy(h);
    publish(h, "ann/tide", "a".repeat(40), {
      "threert.json": JSON.stringify({ name: "Tide", author: "Ann", license: "CC-BY-4.0", contents: ["harbour", "broken", "github:bob/window@v1"], playlist: { format: 1, kind: "album", artist: "The Quays", tracks: [{ title: "Window", artist: "The Quays", theme: "github:bob/window@v1" }, { title: "Interlude", artist: "The Quays" }, { title: "Harbour", artist: "The Quays", theme: "harbour" }] } }),
      "harbour/threert.json": manifest("Harbour", "The Quays", { poster: "p.png" }), "harbour/theme.js": THEME, "harbour/times.json": TIMES, "harbour/p.png": "PNG",
      "broken/threert.json": manifest("Broken", "The Quays"), "broken/theme.js": "fetch('https://evil.example')", "broken/times.json": TIMES,
    });
    publish(h, "bob/window", "b".repeat(40), { "threert.json": manifest("Window", "The Quays"), "theme.js": THEME, "times.json": TIMES }, "v1");
  });
  await act("collect", { from: "https://github.com/ann/tide" });
  assert.deepEqual(h.told.work, []);
  const c = h.told.shelf.collections[1];
  assert.equal(c.name, "Tide"); assert.equal(c.album, true); assert.equal(c.problems.length, 1); assert.match(c.problems[0], /^broken: /);
  assert.deepEqual(c.themes, ["github:ann/tide/harbour", "github:bob/window"]);
  // the album's order, a song without a theme, and which of them are here
  assert.deepEqual(c.tracks.map((t: any) => [t.title, t.theme, !!t.song]), [["Window", "github:bob/window", true], ["Interlude", null, false], ["Harbour", "github:ann/tide/harbour", true]]);
  assert.equal(h.told.songs[0].theme, "github:ann/tide/harbour");
  assert.deepEqual(settings(h).collections, [{ from: "github:ann/tide" }]);
  assert.ok([...h.disk.keys()].some((k) => k === "Collections/ann--tide/themes/1/p.png"));
  assert.ok(![...h.disk.values()].some((v) => v.includes("evil.example")));
  // off: its songs lose it; on again; a newer version; gone
  await act("collection", { id: c.id, off: true }); assert.equal(h.told.songs[0].theme, null);
  await act("collection", { id: c.id, off: false }); assert.equal(h.told.songs[0].theme, "github:ann/tide/harbour");
  publish(h, "ann/tide", "c".repeat(40), { "threert.json": JSON.stringify({ name: "Tide II", contents: ["harbour"] }), "harbour/threert.json": manifest("Harbour", "The Quays"), "harbour/theme.js": THEME, "harbour/times.json": TIMES });
  await act("news"); assert.equal(h.told.shelf.collections[1].newer, true); assert.equal(h.told.shelf.collections[1].name, "Tide");
  await act("renew", { id: c.id }); assert.equal(h.told.shelf.collections[1].name, "Tide II"); assert.equal(h.told.shelf.collections[1].newer, false); assert.equal(h.told.songs[1].theme, null);
  await act("uncollect", { id: c.id }); assert.equal(h.told.shelf.collections.length, 2); assert.ok(![...h.disk.keys()].some((k) => k.startsWith("Collections/")));
});

test("an address that is none, a repository that is not there, one that cannot be used: said, and nothing left behind", async () => {
  const { h, act } = await start();
  await act("collect", { from: "hello" }); assert.match(h.told.work[0].error, /not a repository/); await act("dismiss", { id: "collect" }); assert.equal(h.told.work.length, 0);
  await act("collect", { from: "no/such" }); assert.match(h.told.work[0].error, /no public repository/);
  publish(h, "x/pet", "d".repeat(40), { "threert.json": JSON.stringify({ name: "Pet", entry: "main.ts" }) });
  await act("collect", { from: "x/pet" }); assert.match(h.told.work[0].error, /Nothing in it can be used/);
  assert.equal(h.told.shelf.collections.length, 2); assert.ok(![...h.disk.keys()].some((k) => k.startsWith("Collections/")));
});

test("the same recording: known by its sound, from another file with another name", async () => {
  const { h, act } = await start((h) => {
    h.songs.set(`${M}/track07.mp3`, { duration: LONG + 1.5, sounds: { "harbour/song.print": 1.5 } }); tidy(h);
    publish(h, "ann/tide", "a".repeat(40), { "threert.json": JSON.stringify({ name: "Tide", contents: ["harbour"] }), "harbour/threert.json": manifest("Harbour", "The Quays", {}, { recordings: [{ duration: LONG, print: "song.print" }] }), "harbour/theme.js": THEME, "harbour/times.json": TIMES, "harbour/song.print": "print" });
  });
  await act("collect", { from: "ann/tide" });
  // (the file fetched as harbour/song.print lies under the collection's folder: the fake compares by name)
  const s = h.songs.get(`${M}/track07.mp3`)!; s.sounds = { "themes/1/song.print": 1.5 };
  await act("play", { songs: [h.told.songs[0].id] }, 1);
  assert.equal(h.told.now.theme, "github:ann/tide/harbour"); assert.equal(h.told.now.why, "The same recording (by its sound)");
  // its clock begins later: the page is told both
  assert.deepEqual(h.shown.clock[0], [1.5, 0]);
});

test("a hash of the file finds its theme, and only files that could be it are read", async () => {
  const sum = "e".repeat(64);
  const { h, act } = await start((h) => {
    h.songs.set(`${M}/x.mp3`, { duration: LONG, hash: sum, ranges: [{ at: 0, length: 10 }] as any }); h.songs.set(`${M}/y.mp3`, { duration: 100, hash: sum, ranges: [{ at: 0, length: 10 }] as any }); tidy(h);
    publish(h, "ann/tide", "a".repeat(40), { "threert.json": manifest("Harbour", "The Quays", {}, { recordings: [{ duration: LONG, audio: ["sha256:" + sum] }] }), "theme.js": THEME, "times.json": TIMES });
  });
  await act("collect", { from: "ann/tide" });
  assert.deepEqual(h.told.songs.map((s: any) => [s.title, s.theme, s.why]), [["x", "github:ann/tide", "The same file"], ["y", null, ""]]);
});

test("a theme that fails gives way to the player; one that brought the app down is not shown at the next start", async () => {
  const { h, act } = await start((h) => { songs(h); tidy(h); h.bad.lemon = "TypeError: x is null"; });
  const [a] = h.told.songs;
  await act("wear", { song: a.id, use: "examples/lemon" }); await act("play", { songs: [a.id] });
  assert.equal(h.shown.player, true); assert.equal(h.told.now.offer.text, "This theme stopped with an error"); assert.match(h.told.shelf.themes.find((t: any) => t.id === "examples/lemon").broken, /x is null/);
  const again = await start((h) => { songs(h); tidy(h); h.disk.set("wearing.json", JSON.stringify({ theme: "examples/yoru" })); });
  await again.act("play", { songs: [again.h.told.songs[2].id] });
  assert.equal(again.h.shown.player, true); assert.match(again.h.told.shelf.themes.find((t: any) => t.id === "examples/yoru").broken, /stopped while/); assert.ok(!again.h.disk.has("wearing.json"));
  // the listener wants it nevertheless
  await again.act("try", { theme: "examples/yoru", song: again.h.told.songs[2].id }); assert.equal(again.h.shown.player, false);
});

test("a theme for a song that is not here is shown with the app's own tune, and then the list goes on", async () => {
  const { h, act } = await start((h) => { songs(h); tidy(h); });
  await act("play", { songs: [h.told.songs[0].id] });
  await act("try", { theme: "examples/gunjou" });
  assert.equal(h.told.now.kind, "try"); assert.equal(h.player.path, "app:assets/tune.m4a"); assert.ok(h.shown.song.lines.length); assert.equal(h.told.queue.at, -1);
  await act("next"); assert.equal(h.told.now.title, "Harbour"); assert.equal(h.told.queue.at, 0);
});

test("a theme is made, kept in a folder of the format, worn, changed, taken back and shared", async () => {
  const { h, act } = await start((h) => { songs(h); tidy(h); h.disk.set("notes", ""); });
  const [a] = h.told.songs, found = `<findings>{"song":"A song about leaving","background":"Written in a harbour","heart":"Leaving","sources":[{"title":"x","url":"https://example.com/a"}]}</findings>`;
  await act("play", { songs: [a.id] }, 1);
  h.lines = [found, found, `<concept>{"name":"Night Road","idea":"A road","palette":["#112233"]}</concept>\n<theme>\n${THEME}</theme>`, "<done/>"];
  await act("make", { song: a.id, wish: "with snow", agent: "claude" }, 5);
  assert.equal(h.told.making, null); assert.deepEqual(h.lines, []);
  assert.equal(h.told.now.theme, "mine/Harbour - The Quays"); assert.equal(h.told.now.made, true); assert.equal(h.told.now.themeName, "Night Road");
  const m = JSON.parse(h.disk.get("My Themes/Harbour - The Quays/threert.json")!);
  assert.equal(m.song.title, "Harbour"); assert.equal(m.song.recordings[0].print, "song.print"); assert.deepEqual(m.song.box, [200, 80, 700, 480]);
  assert.deepEqual(JSON.parse(h.disk.get("My Themes/threert.json")!).contents, ["Harbour - The Quays"]);
  // nothing private in what can be published
  assert.ok(!JSON.stringify(m).includes("snow")); assert.equal(JSON.parse(h.disk.get("made.json")!)["mine/Harbour - The Quays"].wish, "with snow");
  h.lines = [`<edit><old>A road at night</old><new>A road at noon</new></edit>`, "<done/>"];
  await act("make", { song: a.id, wish: "at noon", changing: "mine/Harbour - The Quays" }, 5);
  assert.match(h.disk.get("My Themes/Harbour - The Quays/theme.js")!, /noon/);
  await act("undo", { theme: "mine/Harbour - The Quays" }); assert.doesNotMatch(h.disk.get("My Themes/Harbour - The Quays/theme.js")!, /noon/);
  await act("share", { themes: ["mine/Harbour - The Quays"], to: "/Users/me/out", name: "Mine", by: "Me" });
  assert.equal(h.told.shared, "/Users/me/out"); assert.equal(JSON.parse(h.disk.get("/Users/me/out/threert.json")!).contents.length, 1); assert.equal(JSON.parse(h.disk.get("/Users/me/out/Harbour - The Quays/threert.json")!).author, "Me");
  // what was shared can be added by somebody else
  const files: Record<string, string> = {}; for (const [k, v] of h.disk) if (k.startsWith("/Users/me/out/")) files[k.slice(14)] = v;
  const other = await start((o) => { songs(o); tidy(o); publish(o, "me/mine", "f".repeat(40), files); });
  await other.act("collect", { from: "me/mine" }); assert.equal(other.h.told.songs[0].theme, "github:me/mine/Harbour - The Quays"); assert.deepEqual(other.h.told.shelf.collections[1].problems, []);
  await act("remove", { theme: "mine/Harbour - The Quays" }); assert.equal(h.told.songs[0].theme, null); assert.ok(h.trash.length > 3);
});

test("a song with marks on its letters keeps its theme: a Mac gives back ガ and é in other bytes than it was given", async () => {
  const { h, act } = await start((h) => { tidy(h); h.songs.set(`${M}/x.mp3`, { title: "ガラスの声", artist: "Édith", duration: 200 }); });
  const found = `<findings>{"song":"A song","background":"In a harbour","heart":"Glass","sources":[{"title":"x","url":"https://example.com/a"}]}</findings>`, name = "ガラスの声 - Édith".normalize("NFC");
  h.lines = [found, found, `<concept>{"name":"Night Road","idea":"A road","palette":["#112233"]}</concept>\n<theme>\n${THEME}</theme>`, "<done/>"];
  await act("make", { song: h.told.songs[0].id, wish: "", agent: "claude" }, 5);
  assert.equal(h.told.making?.error ?? "", ""); assert.equal(h.told.songs[0].theme, `mine/${name}`);
  assert.deepEqual(JSON.parse(h.disk.get("My Themes/threert.json")!).contents, [name]);
});

test("a theme that quotes the lyrics is not shared", () => {
  assert.equal(quoted("const a = 'We were leaving the harbour at dawn'", ["la la", "We were leaving the harbour at dawn"]), "We were leaving the harbour at dawn");
  assert.equal(quoted("const a = '\\u6c88\\u3080\\u3088\\u3046\\u306b\\u6eb6\\u3051'", ["沈むように溶け"]), "沈むように溶け"); assert.equal(quoted("const a = 'dawn'", ["We were leaving the harbour at dawn"]), null);
});

test("making that fails says why and can be tried again; it can be stopped", async () => {
  const { h, act } = await start((h) => { songs(h); tidy(h); });
  const [a] = h.told.songs;
  await act("make", { song: a.id, wish: "" }, 2); assert.match(h.told.making.error, /nothing more to say/);
  await act("stop"); assert.equal(h.told.making, null); assert.equal(h.told.songs[0].theme, null);
  h.agentsHere = [{ ...h.agentsHere[0], signedIn: false }]; await act("agents", { force: true });
  await act("play", { songs: [a.id] }); assert.match(h.told.now.offer.text, /Sign in to Claude Code/);
});

test("words and covers: from the file, else from the web, and never when the listener does not want it", async () => {
  const lrc = "[00:10.00]Hello harbour\n[00:15.00]Goodbye\n", set = (h: Fake) => { songs(h); tidy(h); h.pages.set("https://lrclib.net/api/search?track_name=Harbour&artist_name=The%20Quays", JSON.stringify([{ trackName: "Harbour", duration: LONG, syncedLyrics: lrc }])); };
  const { h, act } = await start(set);
  await act("play", { songs: [h.told.songs[0].id] }); assert.equal(h.told.now.words, "2 lines of lyrics, timed"); assert.equal(h.shown.song.lines[0].text, "Hello harbour");
  const quiet = await start((h) => { set(h); h.songs.get(`${M}/A/02 Window.mp3`)!.lyrics = lrc; h.disk.set("settings.json", JSON.stringify({ library: { folders: [M] }, lyrics: { online: false } })); });
  await quiet.act("play", { songs: quiet.h.told.songs.map((s: any) => s.id) }); assert.match(quiet.h.told.now.words, /No lyrics/); await quiet.act("next"); assert.match(quiet.h.told.now.words, /2 lines/); assert.deepEqual(quiet.h.asked, []);
});

test("the list: comes back at the next start, songs leave it, files that moved are named", async () => {
  const { h, act } = await start((h) => { songs(h); tidy(h); });
  const ids = h.told.songs.map((s: any) => s.id);
  await act("play", { songs: ids, at: 1 }); h.player.t = 42; h.beat(); await act("quit");
  const next = await start((n) => { for (const [k, v] of h.disk) n.disk.set(k, v); songs(n); n.songs.delete(`${M}/A/01 Harbour.mp3`); });
  assert.equal(next.h.told.now.title, "Window"); assert.equal(next.h.player.t, 42); assert.equal(next.h.told.now.playing, false);
  assert.equal(next.h.told.songs[0].lost, true);
  await next.act("forget", { songs: [ids[1]] }); assert.equal(next.h.told.songs.length, 2); assert.equal(next.h.told.queue.items.length, 2);
  await act("rename", { song: ids[0], title: "夜に駆ける", artist: "YOASOBI" }); assert.equal(h.told.songs[0].theme, "examples/yoru");
  assert.equal(songId({ title: "Harbour", artist: "The Quays", duration: 240 }), songId({ title: "harbour ", artist: "The  Quays", duration: 240.4 }));
});

test("from the stage only what a hand could do", async () => {
  const { h, app } = await start((h) => { songs(h); tidy(h); });
  for (const m of [null, 1, { op: "act", name: "remove" }, { op: "order", order: "format" }, { op: "seek", p: "x" }, { op: "pick", row: -4 }, { op: "slide", value: "eq99", x: 0.2 }, { op: "memo", memo: { a: { b: 1 }, c: 2 } }]) app.heard(m);
  await h.run(0.1);
  assert.deepEqual(JSON.parse(h.disk.get("players.json")!), { quiet: { c: 2 } }); assert.equal(h.told.now.kind, "tune");
  app.heard({ op: "slide", value: "volume", x: 7, done: true }); await h.run(0.1); assert.equal(h.player.volume, 1);
});
