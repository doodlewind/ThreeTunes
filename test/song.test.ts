import assert from "node:assert/strict";
import test from "node:test";
import { flacTags, fromName, plainTitle, wordsFrom } from "../app/lookup.ts";
import { DEMO, standIn, WORDS } from "../stage/demo.ts";
import { parseLrc, timeLines, type Song } from "../stage/song.ts";
import { fit, sameTitle, Warp } from "../stage/warp.ts";

test("lrc: times, offsets, repeated lines, word times; credits are not sung", () => {
  const l = parseLrc("[ar:x]\n[offset:500]\n[00:10.50]窓を開けて\n[00:20.5][01:20.50]またね\n[00:01.00]作詞：だれか\n[00:30.00]<00:30.00>朝<00:31.00>が来る\n[00:40.00]")!;
  assert.deepEqual(l.map((x) => [x.start, x.text]), [[10, "窓を開けて"], [20, "またね"], [29.5, "朝が来る"], [39.5, ""], [80, "またね"]]);
  assert.equal(l[2].chars![1].start, 30.5);
  assert.equal(parseLrc("no times here"), null);
});

test("every character gets its time, in order, inside its line", () => {
  const lines = timeLines([{ text: "夜の終わりに", start: 5 }, { text: "", start: 9 }, { text: "ちょっと遠い", start: 12, end: 15 }], 20);
  assert.equal(lines.length, 2);
  assert.ok(lines[0].end <= 9);
  for (const l of lines) { let at = l.start; for (const c of l.chars) { assert.ok(c.start >= at - 1e-9 && c.end >= c.start && c.end <= l.end + 1e-9); at = c.start; } }
});

test("words without times are spread, and say so", () => {
  const w = wordsFrom("一行目\n\n[Chorus]\n二行目です", 100);
  assert.deepEqual([w.timed, w.lines.map((l) => l.text)], [false, ["一行目", "二行目です"]]);
  assert.equal(wordsFrom("", 100).from, "none");
});

test("titles and file names", () => {
  assert.ok(sameTitle("Lemon", "lemon (Live)"));
  assert.ok(!sameTitle("Lemon", "Lemonade"));
  assert.equal(plainTitle("届かない恋 -live at campus fes-"), "届かない恋");
  assert.deepEqual(fromName("03 Someone - A Song - Live.mp3"), { artist: "Someone", title: "A Song - Live" });
  assert.deepEqual(fromName("01. Title.flac"), { artist: "", title: "Title" });
  assert.deepEqual(flacTags(new ArrayBuffer(100)), {});
});

test("another recording of a song bends to the theme's times", () => {
  const w = new Warp([[0, 0], [10, 20], [20, 30]]);
  assert.deepEqual([w.to(5), w.to(15), w.to(25), w.from(20)], [10, 25, 35, 10]);
  const song = (shift: number, d: number): Song => ({ id: "s", title: "t", artist: "", album: "", duration: d, lines: timeLines([{ text: "あいう", start: 10 + shift, end: 12 + shift }, { text: "えおか", start: 30 + shift, end: 32 + shift }], d) });
  const shape = { duration: 60, lines: [[10, 12], [30, 32]] as [number, number][] };
  assert.equal(fit(song(0.2, 60), shape).clock, null);
  const f = fit(song(4, 66), shape);
  assert.ok(Math.abs(f.clock!.to(14) - 10) < 0.01 && Math.abs(f.song.lines[1].start - 30) < 0.01);
});

test("the demo words are the only ones a stand-in shows", () => {
  const s = standIn({ id: "x", title: "t", artist: "a", duration: 40, bpm: 90, lines: [[1, 4], [5, 9], [10, 11]], parts: [["verse", 0, 40, 0.5]] });
  assert.equal(s.lines.length, 3);
  assert.equal(DEMO.lines.length, WORDS.length);
});
