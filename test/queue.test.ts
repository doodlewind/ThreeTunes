import assert from "node:assert/strict";
import { test } from "node:test";
import { Queue, type Item } from "../app/queue.ts";
import { idOf } from "../app/known.ts";

const song = (id: string): Item => ({ id, kind: "file", title: id, artist: "", album: "", duration: 100, file: "f" + id });
const queue = (n: number) => { let k = 0; const q = new Queue(() => (k = (k * 7 + 3) % 10) / 10); q.add(Array.from({ length: n }, (_, i) => song("s" + i))); q.at = 0; return q; };

test("songs follow each other, and the list ends or goes round", () => {
  const q = queue(3);
  assert.equal(q.next(false, "off", true), 1);
  q.at = 2;
  assert.equal(q.next(false, "off", true), -1);
  assert.equal(q.next(false, "off"), 0); // somebody pressed next
  assert.equal(q.next(false, "all", true), 0);
  assert.equal(q.next(false, "one", true), 2);
  assert.equal(q.next(false, "one"), 0);
  q.at = 0;
  assert.equal(q.prev(false), 2);
  assert.equal(new Queue().next(false, "all"), -1);
});

test("shuffle plays every song once before any comes again, and goes back the way it came", () => {
  const q = queue(8), seen = [q.item!.id];
  for (let i = 0; i < 7; i++) { q.at = q.next(true, "off", true); seen.push(q.item!.id); }
  assert.equal(new Set(seen).size, 8);
  assert.equal(q.next(true, "off", true), -1);
  q.at = q.prev(true);
  assert.equal(q.item!.id, seen[6]);
  assert.notEqual(q.next(true, "all", true), -1);
});

test("adding again changes nothing; taking one out keeps the one that plays", () => {
  const q = queue(4);
  q.at = 2;
  assert.equal(q.add([song("s1"), song("x")]), 1);
  assert.equal(q.items.length, 5);
  q.remove(0);
  assert.equal(q.item!.id, "s2");
  q.remove(1);
  assert.equal(q.item!.id, "s3");
  assert.deepEqual(Queue.items(JSON.parse(JSON.stringify(q))).map((x) => x.id), ["s1", "s3", "x"]);
  assert.deepEqual(Queue.items({ items: [{ id: 1 }, null, "x"] }), []);
});

test("a song is known by its names and its length", () => {
  assert.equal(idOf("Lemon", "米津玄師", 256), idOf("lemon", "米津玄師", 256.4));
  assert.notEqual(idOf("Lemon", "米津玄師", 256), idOf("Lemon", "米津玄師", 302));
});
