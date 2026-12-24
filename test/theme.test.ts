import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { exampleFor, freeId, save, shelf, type Box } from "../app/boxes.ts";
import { applyAnswer, calm, MAKE, Maker, moments, readConcept, readFindings, RESEARCH, type Bench, type Facts, type Session } from "../make/maker.ts";
import { unpack } from "../stage/analysis.ts";
import { DEMO, standIn, type Entry } from "../stage/demo.ts";
import { bare, lint, loadTheme } from "../stage/load.ts";
import { partsOf } from "../stage/parts.ts";
import { pins } from "../stage/score.ts";
import { along, pointAt, type Seek } from "../stage/along.ts";

const root = join(import.meta.dirname, ".."), read = (f: string) => readFileSync(join(root, f), "utf8");
const index: Entry[] = JSON.parse(read("assets/themes/index.json"));

test("a theme gets three.js and the kit, and nothing of the page", () => {
  const ok = 'export const about = { name: "a", note: "window.top fetch()", palette: ["#112233", "red"] };\nexport default function ({ THREE, kit }) { const open = 1; /* document */ return { frame() {} }; }';
  assert.deepEqual(lint(ok), []);
  const t = loadTheme(ok);
  assert.deepEqual([t.about.name, t.about.palette], ["a", ["#112233"]]);
  for (const bad of ["fetch('x')", "window.x", "new Function('')", "(0).constructor", "setTimeout(f)", "globalThis", "import('x')", "`${document.title}`"]) assert.ok(lint(`export default function () { ${bad} }`).length, bad);
  assert.ok(lint("export const about = {};").length);
  const shader = (wgsl: string) => lint(`export default function ({ kit }) { const from = 1, cast = { target: from }; kit.shade(l, \`${wgsl}\`); }`);
  assert.deepEqual(shader("fn cover(p: vec2f) -> f32 { let shade = 1.0; return shade; } return vec4f(cover(p));"), []);
  for (const bad of ["let cast = 1.0;", "var filter = 1.0;", "fn get(p: vec2f) -> f32 { return 1.0; }", "fn a(p: vec2f, target: f32) -> f32 { return 1.0; }"]) assert.equal(shader(bad).length, 1, bad);
  assert.equal(bare('a("fetch") // fetch').includes("fetch"), false);
});

test("the examples load, name themselves and carry a picture and the times of their song, not its words", () => {
  assert.ok(index.length >= 15);
  for (const e of index) {
    const t = loadTheme(read(`assets/themes/${e.id}.js`));
    assert.ok(t.about.name && t.about.note && t.about.palette.length >= 3, e.id);
    assert.ok(existsSync(join(root, "assets/themes", e.id + ".png")));
    assert.ok(e.titles.length && e.artists.length && e.best < e.duration);
    assert.ok(e.lines.every((l) => l.length === 2 && l.every(Number.isFinite)), "only times");
    const m = moments({ song: standIn(e), sections: standIn(e).parts! });
    assert.ok(m.length >= 4 && m.every((x) => x.t > 0 && x.t < e.duration));
  }
  loadTheme(read("tools/fixtures/trial.js"));
  assert.ok(calm({ song: DEMO, sections: partsOf(DEMO.lines, DEMO.duration) }) > 0);
});

test("the tune's table and score fit its length", () => {
  const t = unpack(new Uint8Array(readFileSync(join(root, "assets/tune.table"))))!;
  assert.ok(t.beats.length > 60);
  assert.ok(pins().every((p) => p.t >= 0 && p.t < DEMO.duration));
});

test("answers: a whole module, edits, edits that do not fit, half an answer", () => {
  assert.equal(applyAnswer("", "<theme>\n```js\nlet a = 1;\n```\n</theme>").source, "let a = 1;\n");
  const was = "let a = 1;\n  let b = 2;\nlet c = 3;\n";
  assert.equal(applyAnswer(was, "<edit><old>let b = 2;</old><new>let b = 5;</new></edit>").source, "let a = 1;\n  let b = 5;\nlet c = 3;\n");
  const no = applyAnswer(was, "<edit><old>let z = 0;</old><new>x</new></edit>");
  assert.deepEqual([no.changed, no.wrong.length], [false, 1]);
  assert.equal(applyAnswer(was, "<theme>let").wrong.length, 1);
  assert.equal(applyAnswer(was, "Fine. <done/>").changed, false);
  assert.equal(readConcept('<concept>{"name":"n","idea":"i","palette":["#aabbcc","x"]}</concept>')!.palette.length, 1);
});

test("making: a version that fails is repaired, then looked at", async () => {
  const theme = (n: number) => `export const about = { name: "n", note: "", palette: [] };\nexport default function () { return ${n}; }\n`;
  const found = '<findings>{"song":"s","background":"written for a film","heart":"h","sources":[{"title":"t","url":"https://a.example/x"},{"title":"no","url":"javascript:1"}]}</findings>';
  const heard: string[] = [], answers = [found, found, `<concept>{"name":"n","idea":"","palette":[]}</concept><theme>${theme(1)}</theme>`, "<edit><old>return 1;</old><new>return 2;</new></edit>", "<edit><old>return 2;</old><new>return 3;</new></edit>", "<done/>"];
  const session: Session = { say: async (parts, on, look) => { heard.push(parts.map((p) => (p.type === "text" ? p.text : "[picture]")).join("\n")); const a = answers.shift()!; if (heard.length === 2) look?.({ kind: "search", what: "q" }); on?.(a); return a; } } as Session;
  const bench: Bench = { try: async (source, times) => (source.includes("return 1") ? { errors: ["it broke"], notes: [], shots: [] } : { errors: [], notes: ["too small"], shots: times.map((t) => ({ t, data: "" })) }) } as Bench;
  const steps = new Set<string>(), runs: string[] = [];
  const facts = { song: DEMO, sections: partsOf(DEMO.lines, DEMO.duration) } as Facts;
  let known: any = null;
  const out = await new Maker(session, bench, facts, { looks: 2, onProgress: (p) => { steps.add(p.step); known = p.findings; }, onTheme: (s) => runs.push(s) }).make();
  assert.ok(out.includes("return 3;"));
  assert.equal(runs.length, 2);
  // it is sent to the web first, and again if it answers without having looked; the theme comes only then
  assert.ok(heard[0].includes(RESEARCH)); assert.match(heard[1], /You have not searched the web/); assert.equal(heard[2], MAKE);
  assert.deepEqual([known.background, known.searched, known.sources], ["written for a film", 1, [{ title: "t", url: "https://a.example/x" }]]);
  assert.match(heard[3], /it broke/); assert.match(heard[4], /too small/); assert.match(heard[4], /\[picture\]/);
  for (const s of ["researching", "thinking", "trying", "fixing", "looking", "done"]) assert.ok(steps.has(s), s);
});

test("findings: from the web or not at all, and a theme is made without them too", async () => {
  assert.equal(readFindings("nothing"), null); assert.equal(readFindings("<findings>{oops</findings>"), null); assert.equal(readFindings('<findings>{"sources":[]}</findings>'), null);
  const theme = 'export const about = { name: "n", note: "", palette: [] };\nexport default function () { return 1; }\n', answers = ["I know this song.", "The search does not work here.", `<theme>${theme}</theme>`, "<done/>"], heard: string[] = [];
  const session = { say: async (parts: any[]) => { heard.push(parts[0].text); return answers.shift()!; } } as Session, bench = { try: async () => ({ errors: [], notes: [], shots: [] }) } as Bench;
  assert.equal(await new Maker(session, bench, { song: DEMO, sections: partsOf(DEMO.lines, DEMO.duration) } as Facts).make(), theme);
  assert.equal(heard.length, 4);
  // a change later is told what was known
  answers.push("<done/>");
  await new Maker(session, bench, { song: DEMO, sections: partsOf(DEMO.lines, DEMO.duration) } as Facts).change(theme, "larger words", { song: "s", background: "written for a film", heart: "", sources: [], searched: 3 });
  assert.match(heard[4], /written for a film/);
});

test("boxes are plain files that come back, one step of undo included", async () => {
  const disk = new Map<string, string | Uint8Array>();
  const files = {
    read: async (p: string) => (disk.has(p) ? String(disk.get(p)) : null), readBytes: async (p: string) => { const b = disk.get(p); return b instanceof Uint8Array ? b.buffer : null; },
    write: async (p: string, d: string | Uint8Array) => void disk.set(p, d), remove: async (p: string) => { for (const k of [...disk.keys()]) if (k === p || k.startsWith(p + "/")) disk.delete(k); },
    list: async () => [...new Set([...disk.keys()].map((k) => k.split("/")[0]))].map((name) => ({ name, folder: true, bytes: 0, changed: 0 })), reveal: async () => {},
  };
  const mac = { files } as any, source = read("assets/themes/lemon.js"), song = { ...DEMO, title: "../A/B:", artist: "me" };
  const id = await freeId(mac, song);
  assert.ok(!/[\/:]/.test(id) && !id.startsWith("."));
  const b = { id, made: true, best: 3, box: [1, 2, 3, 4], cover: null } as unknown as Box;
  await save(mac, b, { real: song, theme: source });
  await save(mac, b, { real: song, theme: source + "\n" });
  assert.equal(disk.get(`${id}/theme.before.js`), source);
  assert.notEqual(await freeId(mac, song), id);
  disk.set("broken/box.json", "{"); disk.set("broken/theme.js", "x");
  const s = await shelf(mac);
  assert.deepEqual([s.boxes.length, s.boxes[0].song.artist, s.boxes[0].box, s.broken.map((x) => x.name)], [1, "me", [1, 2, 3, 4], ["broken"]]);
  assert.deepEqual(index.map((e) => e.id + ".js").filter((f) => !readdirSync(join(root, "assets/themes")).includes(f)), []);
});

test("the example for a song is found under its other names", () => {
  const boxes = index.map((e) => ({ id: e.id, entry: e })) as unknown as Box[];
  assert.equal(exampleFor(boxes, "Lemon", "Kenshi Yonezu")?.id, "lemon");
  assert.equal(exampleFor(boxes, "届かない恋 (Valentine Live)", "小木曽雪菜")?.id, "todokanai");
  assert.equal(exampleFor(boxes, "Lemon", "Somebody Else"), undefined);
});

test("a progress line may be any curve", () => {
  const bow: Seek = { path: [[0, 0], [100, 0], [100, 100]] };
  assert.equal(along(bow, 50, 4), 0.25); assert.equal(along(bow, 104, 50), 0.75); assert.equal(along(bow, 0, 60), null); assert.equal(along(bow, 300, 300, true), 1);
  assert.equal(along({ from: [0, 0], to: [200, 0] }, 50, 9), 0.25); assert.equal(along({ x: 0, y: 0, r: 100, start: 0, turn: Math.PI }, 0, 100), 0.5);
  assert.equal(along({ path: [[0, 0, 0], [100, 0, 0.8], [100, 100, 1]] }, 50, 0), 0.4);
  for (const s of [bow, { from: [0, 0], to: [200, 40] }, { x: 10, y: 0, r: 100, start: 2, turn: -4 }, { path: [[0, 0, 0], [100, 0, 0.8], [100, 100, 1]] }] as Seek[])
    for (const p of [0.02, 0.3, 0.77, 0.98]) assert.ok(Math.abs(along(s, ...pointAt(s, p))! - p) < 1e-9);
});
