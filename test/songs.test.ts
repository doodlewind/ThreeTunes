import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { isSong, readCollection, readProject, readTimes, type SongFacts } from "../songs/format.ts";
import { fromName, isrcOf, readFacts, type Source } from "../songs/file.ts";
import { match, MATCHING, readMatching, Themes, type Wanted } from "../songs/match.ts";
import { readSettings } from "../core/settings.ts";
import { compare, packPrint, print, STEP, unpackPrint } from "../songs/print.ts";
import { validateHost } from "../engine/contracts/host.ts";
import { resolve } from "../engine/contracts/resolve.ts";

const root = join(import.meta.dirname, ".."), json = (p: string) => JSON.parse(readFileSync(join(root, p), "utf8"));

// ---- The format

test("the examples and the players are what the format says", () => {
  for (const [folder, n] of [["themes", 15], ["players", 3]] as const) {
    const c = readCollection(json(`${folder}/threert.json`));
    assert.ok(c.ok);
    assert.equal(c.contents.length, n);
    assert.deepEqual(readdirSync(join(root, folder), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort(), [...c.collection.contents].sort());
    for (const id of c.collection.contents) {
      const r = readProject(json(`${folder}/${id}/threert.json`));
      assert.ok(r.ok, `${id}: ${!r.ok && r.problems}`);
      assert.deepEqual(r.notes, []);
      if (isSong(r.manifest)) { const t = readTimes(json(`${folder}/${id}/${r.manifest.song.times}`)); assert.ok(t.lines.length && t.parts.length); }
    }
  }
});
test("the window the stage is in does what the stage needs, and a theme cannot close it", () => {
  const h = json("page/threert.host.json"), r = resolve(json("page/threert.json"), h);
  assert.deepEqual(validateHost(h), []);
  assert.ok(r.ok);
  // (only a "widget" can be closed by its page)
  assert.equal(h.form, "embedded");
  assert.deepEqual(h.capabilities.filter((id: string) => /menu|drop|near|storage|audio|html/.test(id)), []);
});
test("a project that cannot be used says why", () => {
  const good = json("themes/yoru/threert.json"), wrong = (o: object) => { const r = readProject({ ...good, ...o }); return r.ok ? [] : r.problems; };
  assert.deepEqual(wrong({}), []);
  assert.match(wrong({ entry: "../../other.js" })[0], /entry must be a file/);
  assert.match(wrong({ hosts: ["macos-widget"] })[0], /made for macos-widget/);
  assert.match(wrong({ requires: ["song.smell"] })[0], /song\.smell is known neither/);
  assert.match(wrong({ song: { ...good.song, times: "/etc/passwd.json" } })[0], /song\.times must be the path/);
  assert.match(wrong({ song: { ...good.song, recordings: [{ duration: 1, audio: ["md5:1"] }] } })[0], /flac-md5/);
  assert.match(wrong({ song: undefined })[0], /needs song or player/);
  assert.match(wrong({ colour: 1 })[0], /unknown field colour/);
  const c = readCollection({ name: "x", contents: ["a", "github:o/r/b@v1", "../c"] });
  assert.match(!c.ok ? c.problems[0] : "", /contents\[2\]/);
});

// ---- Which theme

const song = (o: Partial<SongFacts> & { title: string; artist: string }): SongFacts => ({ format: 1, duration: 200, times: "times.json", ...o });
const want = (o: Partial<Wanted>): Wanted => ({ id: "s", title: "", artist: "", album: "", duration: 200, file: "", folder: "", ...o });
const all = new Themes([
  { id: "mine/a", rank: 0, song: song({ title: "Harbour", artist: "Nora Vale" }) },
  { id: "github:o/r/h", rank: 1, song: song({ title: "Harbour", artist: "Nora Vale", duration: 231, isrc: ["GBAAA2000001"], recordings: [{ name: "Live", duration: 231, audio: ["flac-md5:" + "a".repeat(32)] }] }) },
  { id: "examples/m", rank: 2, song: song({ title: "港", artist: "みなと写真館", also: { titles: ["Minato"], artists: ["Minato Photo Studio"] } }) },
]);
test("a theme by the sound, by ISRC, by name", () => {
  const m = (o: Partial<Wanted>, x = {}) => { const r = match(want(o), all, { ...MATCHING, ...x }); return [r.theme, r.why]; };
  assert.deepEqual(m({ title: "Harbour", artist: "Nora Vale" }), ["mine/a", "name"]);
  assert.deepEqual(m({ title: "harbour (Live)", artist: "NORA VALE feat. X" }), ["mine/a", "name"]);
  assert.deepEqual(m({ title: "track 01", audio: "flac-md5:" + "a".repeat(32) }), ["github:o/r/h", "file"]);
  assert.deepEqual(m({ title: "Harbour", artist: "Nora Vale", isrc: "GBAAA2000001", duration: 230 }), ["github:o/r/h", "isrc"]);
  assert.deepEqual(m({ title: "??", prints: { "examples/m": 1.5 } }), ["examples/m", "print"]);
  assert.deepEqual(m({ title: "Minato", artist: "minato photo studio" }), ["examples/m", "name"]);
  assert.deepEqual(m({ title: "Harbour", artist: "Someone Else" }), [null, null]);
  assert.deepEqual([m({ title: "Harbour", duration: 202 }), m({ title: "Harbour", duration: 300 })], [["mine/a", "name"], [null, null]]);
  assert.deepEqual(m({ title: "Harbour", artist: "Nora Vale" }, { automatic: "same" }), [null, null]);
  assert.deepEqual(m({ title: "track", audio: "flac-md5:" + "a".repeat(32) }, { automatic: "off" }), [null, null]);
  assert.deepEqual(all.candidates(want({ title: "Harbour", artist: "Nora Vale", duration: 231 })).map((c) => c.id), ["mine/a", "github:o/r/h"]);
  assert.equal(match(want({ prints: { "examples/m": 1.5 } }), all, MATCHING).offset, 1.5);
});
test("what the listener says comes first: the one song, then the rules from the top", () => {
  const s = want({ id: "7", title: "Harbour", artist: "Nora Vale", folder: "/Music/Live", file: "03 Harbour.flac" });
  const rules = [{ when: { folder: { contains: "live" }, title: { is: "HARBOUR" } }, use: "github:o/r/h" }, { when: { artist: { contains: "nora" } }, use: "player:lagoon" }];
  assert.deepEqual(match(s, all, { automatic: "any", rules, songs: {} }), { theme: "github:o/r/h", why: "rule", rule: 0 });
  assert.deepEqual(match({ ...s, folder: "/Music" }, all, { automatic: "any", rules, songs: {} }), { theme: null, player: "lagoon", why: "rule", rule: 1 });
  assert.deepEqual(match(s, all, { automatic: "any", rules, songs: { 7: "player" } }), { theme: null, why: "chosen" });
  assert.equal(match(s, all, { automatic: "any", rules: [], songs: { 7: "github:gone/away" } }).theme, "mine/a");
  assert.equal(match(s, all, { automatic: "any", rules: [{ ...rules[0], off: true }], songs: {} }).theme, "mine/a");
});
test("rules typed by hand: what cannot be read is named and left out", () => {
  const r = readMatching({ automatic: "sometimes", rules: [{ when: { artist: { contains: "x" } }, use: "player" }, { when: { mood: { is: "sad" } }, use: "player" }, { when: {}, use: "a" }], songs: { a: "b", c: 1 } });
  assert.deepEqual([r.matching.automatic, r.matching.rules.length, r.matching.songs, r.problems.length], ["any", 1, { a: "b" }, 3]);
  assert.match(r.problems[1], /rules\[1\]\.when\.mood/);
});

// ---- Files

const bytes = (...x: (string | number | Uint8Array | number[])[]) => Buffer.concat(x.map((v) => (typeof v === "string" ? Buffer.from(v, "latin1") : typeof v === "number" ? Buffer.from([v]) : Buffer.from(v as Uint8Array))));
const n32 = (n: number) => [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255], l32 = (n: number) => n32(n).reverse(), sync = (n: number) => [(n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127];
const source = (b: Buffer): Source => ({ size: b.length, read: (at, n) => new Uint8Array(b.subarray(Math.max(0, at), Math.max(0, at) + n)), text: (x, e) => { try { return new TextDecoder(e === "latin1" ? "windows-1252" : e, { fatal: true }).decode(x); } catch { return null; } } });
const JPEG = bytes([0xff, 0xd8, 0xff, 0xe0], "0123456789abcdef"), sound = bytes([0xff, 0xfb, 0x90, 0x44], Buffer.alloc(500, 7));
const frame = (id: string, body: Buffer, v = 3) => bytes(id, v === 4 ? sync(body.length) : n32(body.length), [0, 0], body);
const id3 = (v: number, ...frames: Buffer[]) => { const b = Buffer.concat(frames); return bytes("ID3", [v, 0, 0], sync(b.length + 20), b, Buffer.alloc(20)); };
const cut = (b: Buffer, r: { at: number; length: number }) => b.subarray(r.at, r.at + r.length);

test("mp3: tags of every age, and the same sound under all of them", () => {
  const a = bytes(id3(3, frame("TIT2", bytes(1, [0xff, 0xfe], Buffer.from("夜の港", "utf16le"))), frame("TPE1", bytes(3, Buffer.from("みなと", "utf8"))), frame("TSRC", bytes(0, "JP-AB1-23-00045")), frame("USLT", bytes(0, "jpn", "words\0", "[00:01.00]la")), frame("APIC", bytes(0, "image/jpeg\0", 3, "front\0", JPEG))), sound);
  const f = readFacts(source(a));
  assert.deepEqual([f.kind, f.title, f.artist, f.isrc, f.lyrics, f.cover!.mime], ["mp3", "夜の港", "みなと", "JPAB12300045", "[00:01.00]la", "image/jpeg"]);
  assert.deepEqual(cut(a, f.cover!), JPEG);
  assert.deepEqual(cut(a, f.ranges![0]), sound);
  // an old tag at the end, in Shift-JIS that calls itself latin1; GBK in a 2.4 one
  const jis = [0x96, 0xe9, 0x82, 0xcc, 0x8d, 0x60], old = Buffer.alloc(128); old.write("TAG"); Buffer.from(jis).copy(old, 3);
  const b = bytes(sound, old), g = readFacts(source(b));
  assert.equal(g.title, "夜の港"); assert.deepEqual(cut(b, g.ranges![0]), sound);
  const h = readFacts(source(bytes(id3(4, frame("TIT2", bytes(0, [0xc6, 0xdf, 0xc0, 0xef, 0xcf, 0xe3]), 4), frame("TPE1", bytes(0, "Beyonc", 0xe9), 4)), sound)));
  assert.deepEqual([h.title, h.artist], ["七里香", "Beyoncé"]);
});
test("flac, m4a and wav", () => {
  const c = (s: string) => { const b = Buffer.from(s, "utf8"); return bytes(l32(b.length), b); }, block = (t: number, b: Buffer, last = false) => bytes(t | (last ? 128 : 0), n32(b.length).slice(1), b);
  const md5 = createHash("md5").update("x").digest(), info = Buffer.concat([Buffer.alloc(18, 1), md5]);
  const pic = bytes(n32(3), n32(10), "image/jpeg", n32(0), Buffer.alloc(16), n32(JPEG.length), JPEG);
  const f = bytes("fLaC", block(0, info), block(4, bytes(c("ref"), l32(3), c("TITLE=港"), c("Artist=Nora"), c("ISRC=GBAAA2000001"))), block(6, pic, true), sound), r = readFacts(source(f));
  assert.deepEqual([r.kind, r.audio, r.title, r.artist, r.isrc], ["flac", "flac-md5:" + md5.toString("hex"), "港", "Nora", "GBAAA2000001"]);
  assert.deepEqual(cut(f, r.cover!), JPEG);
  const atom = (t: string, ...b: Buffer[]) => { const x = Buffer.concat(b); return bytes(n32(x.length + 8), t, x); }, data = (b: Buffer | string) => atom("data", bytes(n32(1), n32(0), typeof b === "string" ? Buffer.from(b, "utf8") : b));
  const m = bytes(atom("ftyp", bytes("M4A ", n32(0))), atom("moov", atom("udta", atom("meta", bytes(n32(0)), atom("ilst", atom("\xa9nam", data("港")), atom("\xa9ART", data("Nora")), atom("xid ", data("Label:isrc:GBAAA2000001")), atom("covr", data(JPEG)))))), atom("mdat", sound)), q = readFacts(source(m));
  assert.deepEqual([q.kind, q.title, q.artist, q.isrc], ["mp4", "港", "Nora", "GBAAA2000001"]);
  assert.deepEqual([cut(m, q.cover!), cut(m, q.ranges![0])], [JPEG, sound]);
  const w = bytes("RIFF", l32(4 + 8 + sound.length), "WAVE", "data", l32(sound.length), sound), p = readFacts(source(w));
  assert.deepEqual([p.kind, cut(w, p.ranges![0])], ["wav", sound]);
  assert.deepEqual([readFacts(source(Buffer.from("nothing to hear"))).kind, readFacts(source(Buffer.alloc(0))).kind, isrcOf("x")], ["other", "other", undefined]);
  assert.deepEqual([fromName("03 Someone - A Song - Live.mp3"), fromName("01. Title.flac")], [{ artist: "Someone", title: "A Song - Live" }, { artist: "", title: "Title" }]);
});

// ---- Fingerprints

/** Notes from a seed: 40 s of something like music. */
function music(seed: number, rate = 44100, seconds = 40, o: { late?: number; loud?: number; noise?: number } = {}): Float32Array {
  const { late = 0, loud = 1, noise = 0 } = o, out = new Float32Array(Math.round(rate * seconds));
  let r = seed; const next = () => (r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  for (let t = 0; t < seconds + 2; t += 0.18 + next() * 0.3) {
    const f = 110 * 2 ** (Math.floor(next() * 40) / 12), long = 0.3 + next() * 1.2, a = (0.05 + next() * 0.15) * loud;
    for (let i = Math.max(0, Math.round((t + late) * rate)), e = Math.min(out.length, Math.round((t + late + long) * rate)); i < e; i++) { const x = i / rate - t - late, w = 2 * Math.PI * f * x; out[i] += a * Math.exp(-3 * x) * (Math.sin(w) + 0.5 * Math.sin(2 * w) + 0.33 * Math.sin(3 * w)); }
  }
  if (noise) for (let i = 0; i < out.length; i++) out[i] += (next() - 0.5) * noise;
  return out;
}
test("a fingerprint knows a recording in another file, and where it begins", () => {
  const a = print([music(5)], 44100), same = compare(print([music(5, 48000, 40, { late: 0.7, loud: 0.4, noise: 0.02 })], 48000), a), other = compare(print([music(6)], 44100), a);
  assert.ok(same && Math.abs(same.offset - 0.7) < 0.03, JSON.stringify(same));
  assert.equal(other, null);
  assert.ok(compare(a, a)!.share === 0 && Math.abs(compare(a, a)!.offset) < STEP);
  assert.deepEqual(unpackPrint(packPrint(a)), a);
  assert.equal(unpackPrint(new Uint8Array(9)), null);
});

test("what the documents show is what the format takes", () => {
  const blocks = (f: string) => [...readFileSync(join(root, "docs", f), "utf8").matchAll(/```json\n([\s\S]*?)```/g)].map((m) => JSON.parse(m[1].replace("9c9a…", "9c9a".repeat(8)).replace("d966…", "d966".repeat(16)))), songs = blocks("SONGS.md");
  assert.equal(songs.length, 3);
  for (const m of songs) { const r = m.contents ? readCollection(m) : readProject(m); assert.ok(r.ok, "problems" in r ? r.problems.join("; ") : ""); }
  for (const s of blocks("SETTINGS.md")) { const r = readSettings(JSON.stringify(s)); assert.deepEqual(r.problems, []); assert.deepEqual(r.settings, s); }
});
