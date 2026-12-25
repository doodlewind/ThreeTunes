import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { copies } from "../engine/brand/find.ts";
import { MARK, middle, pathOf, type Triangle } from "../engine/brand/mark.ts";

const root = join(import.meta.dirname, "..");

test("ThreeRT's mark comes from engine/brand: nobody copies its numbers", () => {
  assert.deepEqual(copies(root, () => false), []);
});

test("the sign on the quiet player is that mark, and its light is a line", () => {
  const sign = /^ {4}mark: \(g\) => \{\n([\s\S]*?)^ {4}\},/m.exec(readFileSync(join(root, "players/quiet/theme.js"), "utf8"))![1];
  const drawn = [...sign.matchAll(/triangle\(\[([^\]]+)\]/g)].map((m) => m[1].split(",").map(Number));
  const [x, y] = middle(MARK.mesh), angles = (t: Triangle) => t.map(([a, b]) => ((Math.atan2(y - b, a - x) * 180) / Math.PI + 360) % 360).sort((a, b) => a - b);
  assert.equal(drawn.length, 2);
  [MARK.mesh, pathOf(MARK.mesh)].forEach((t, i) => angles(t).forEach((a, k) => assert.ok(Math.abs(a - drawn[i][k]) < 0.2, `${a} and ${drawn[i][k]}`)));
  assert.doesNotMatch(sign, /fill/);
});
