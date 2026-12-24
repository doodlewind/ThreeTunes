// What kit.light works out before the GPU gets it: a place for every surface, and the tree of triangles. (What the GPU
// makes of it: node tools/light.ts check.)
import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three/webgpu";
import { hit, treeOf } from "../stage/bvh.ts";
import { Light } from "../stage/light.ts";

const layerWith = (...things: THREE.Object3D[]) => { const s = new THREE.Scene() as any; s.camera = new THREE.PerspectiveCamera(40, 16 / 9, 10, 3000); s.camera.position.set(100, 200, 700); s.camera.lookAt(0, 0, 0); s.add(...things); return s; };
const mat = (o = {}) => new THREE.MeshStandardMaterial({ color: "#c08060", ...o });
const at = <M extends THREE.Object3D>(m: M, x: number, y: number, z: number, turn = 0) => { m.position.set(x, y, z); m.rotation.set(turn, turn * 2, 0); return m; };
function many() {
  const wall = new THREE.Shape([[-60, 0], [60, 0], [60, 80], [-60, 80]].map(([x, y]) => new THREE.Vector2(x, y))), arch = new THREE.Path(); arch.moveTo(-20, 5); arch.lineTo(-20, 40); arch.absarc(0, 40, 20, Math.PI, 0, true); arch.lineTo(20, 5); wall.holes.push(arch);
  const tiles = new THREE.InstancedMesh(new THREE.CylinderGeometry(4, 5, 20, 8, 1, true, 0, Math.PI), mat({ side: THREE.DoubleSide }), 30); for (let i = 0; i < 30; i++) tiles.setMatrixAt(i, new THREE.Matrix4().makeRotationX(0.3 + i * 0.01).setPosition(i * 9 - 130, 120, 0));
  const mirrored = at(new THREE.Mesh(new THREE.TorusGeometry(20, 6, 10, 20), mat()), -100, 40, 60, 0.4); mirrored.scale.x = -1;
  const leaves = at(new THREE.Mesh(new THREE.LatheGeometry([[0.01, 0], [16, 0], [24, 18], [11, 58]].map(([x, y]) => new THREE.Vector2(x, y)), 14), mat({ side: THREE.DoubleSide })), 120, 0, 60); leaves.userData.light = "coarse";
  return [at(new THREE.Mesh(new THREE.BoxGeometry(300, 6, 200), mat()), 0, -4, 0), new THREE.Mesh(new THREE.ExtrudeGeometry(wall, { depth: 14, bevelEnabled: true, bevelSize: 1, bevelThickness: 1 }), mat()), at(new THREE.Mesh(new THREE.SphereGeometry(22, 24, 16), mat()), 90, 22, 60), at(new THREE.Mesh(new THREE.TorusKnotGeometry(18, 5, 80, 8), mat()), -40, 40, 70), tiles, mirrored, leaves];
}

test("every surface has a place of its own on the sheet, with a margin", () => {
  const things = many(), light = new Light(layerWith(...things), { lamps: { sky: { sky: ["#8090a0", "#ffd0a0"] }, walk: { way: [[0, 20, 50], [50, 20, 50]], r: 2 } }, size: 1024 }), { w, h } = light.plan, { spot, kind, idx, geo } = light.tables;
  assert.ok(light.density > 0.3 && light.density <= 1);
  const chart = (o: number) => (kind[o * 2] === 0xffffffff ? -1 : idx[(kind[o * 2] & 0xffffff) * 6 + 3]);
  // a cell of 4 × 4 holds one chart, or nothing
  for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) { const all = new Set<number>(); for (let k = 0; k < 16; k++) { const c = chart((y + (k >> 2)) * w + x + (k & 3)); if (c >= 0) all.add(c); } assert.ok(all.size < 2, `cell ${x} ${y}: ${[...all]}`); }
  for (let o = 0; o < w * h; o++) if (kind[o * 2] !== 0xffffffff) for (let a = 0; a < 3; a++) assert.ok(Number.isFinite(spot[o * 4 + a]));
  // wherever the picture looks, all four texels it mixes are of that chart, and near to the point that is drawn
  const v = new THREE.Vector3(), corners = [0, 1, 2].map(() => new THREE.Vector3());
  let looked = 0, far = 0;
  for (const m of things as THREE.Mesh[]) {
    const g = m.geometry, uv = g.attributes.lightUv, p = g.attributes.position, inst = (m as any).isInstancedMesh as boolean, move = g.attributes.lightAt, M = new THREE.Matrix4();
    assert.ok(uv, "it has a place");
    if (m.userData.light === "coarse") { for (let i = 0; i < uv.count; i++) { const o = Math.floor(uv.getY(i)) * w + Math.floor(uv.getX(i)); v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); assert.ok(chart(o) >= 0 && v.distanceTo(new THREE.Vector3(spot[o * 4], spot[o * 4 + 1], spot[o * 4 + 2])) < 6); } continue; }
    for (let k = 0; k < (inst ? (m as any).count : 1); k += 7) {
      if (inst) { (m as any).getMatrixAt(k, M); M.premultiply(m.matrixWorld); } else M.copy(m.matrixWorld);
      for (let t = 0; t < uv.count / 3; t++) {
        corners.forEach((c, i) => c.fromBufferAttribute(p, t * 3 + i).applyMatrix4(M));
        if (new THREE.Triangle(...(corners as [THREE.Vector3, THREE.Vector3, THREE.Vector3])).getArea() < 1e-3) continue;
        for (const [a, b] of [[0, 0], [1, 0], [0, 1], [0.5, 0], [0, 0.5], [0.5, 0.5], [0.3, 0.3]]) {
          const c = 1 - a - b, x = uv.getX(t * 3) * c + uv.getX(t * 3 + 1) * a + uv.getX(t * 3 + 2) * b + (move ? move.getX(k) : 0), y = uv.getY(t * 3) * c + uv.getY(t * 3 + 1) * a + uv.getY(t * 3 + 2) * b + (move ? move.getY(k) : 0);
          v.set(0, 0, 0).addScaledVector(corners[0], c).addScaledVector(corners[1], a).addScaledVector(corners[2], b);
          const x0 = Math.floor(x - 0.5), y0 = Math.floor(y - 0.5), all = [0, 1, 2, 3].map((q) => (y0 + (q >> 1)) * w + x0 + (q & 1));
          const own = chart(all[0]); looked++;
          assert.ok(own >= 0 && all.every((o) => chart(o) === own), `${g.type}, triangle ${t} at ${x.toFixed(2)} ${y.toFixed(2)}: ${all.map(chart)}`);
          for (const o of all) if (v.distanceTo(new THREE.Vector3(spot[o * 4], spot[o * 4 + 1], spot[o * 4 + 2])) > 5) far++;
        }
      }
    }
  }
  // (a tube that winds behind itself may lie beside itself on the sheet)
  assert.ok(looked > 5000 && far < looked * 0.002, `${far} of ${looked} look at a place far from them`);
});

test("no two surfaces share a texel", () => {
  const light = new Light(layerWith(...many()), { lamps: { sky: { sky: ["#8090a0", "#ffd0a0"] } }, probes: 0 }), { w } = light.plan, { idx, kind, geo } = light.tables, bits = new Uint32Array(geo.buffer), seen = new Map<number, number>();
  // the middle of every triangle as its record says, and the triangle that owns the texel there
  let n = 0;
  for (let r = 0; r < light.stats.triangles; r++) {
    const flags = idx[r * 6 + 4]; if (flags & 0x40000000) continue;
    const q = [0, 1, 2].map((a) => [(idx[r * 6 + a] & 0xffff) / 16, (idx[r * 6 + a] >>> 16) / 16]), area = Math.abs((q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1])) / 2;
    if (area < 4) continue;
    const x = Math.floor((q[0][0] + q[1][0] + q[2][0]) / 3), y = Math.floor((q[0][1] + q[1][1] + q[2][1]) / 3), o = y * w + x, owner = kind[o * 2] & 0xffffff;
    assert.equal(idx[owner * 6 + 3], idx[r * 6 + 3], "the chart that is there is its own");
    assert.ok(!seen.has(o) || seen.get(o) === idx[r * 6 + 3]); seen.set(o, idx[r * 6 + 3]); n++;
    assert.equal(bits[(light.plan.tris + (flags & 0x1fffffff) * 3) * 4 + 3], r, "the tree's triangle knows its record");
  }
  assert.ok(n > 200);
});

test("the tree finds what one finds by asking every triangle", () => {
  let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, p = new Float32Array(3000 * 9);
  for (let i = 0; i < 3000; i++) { const c = [rnd() * 100, rnd() * 100, rnd() * 100]; for (let k = 0; k < 9; k++) p[i * 9 + k] = c[k % 3] + (rnd() - 0.5) * 8; }
  // some without any area, some all at one place
  p.copyWithin(0, 9, 18); p.fill(3, 27, 36);
  const tree = treeOf(p), one = p.slice(0, 9);
  for (let i = 0; i < 150; i++) {
    const o = [rnd() * 100, rnd() * 100, rnd() * 100] as [number, number, number], d = [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5] as [number, number, number], got = hit(tree, p, o, d);
    let best = Infinity;
    for (let t = 0; t < 3000; t++) { one.set(p.subarray(t * 9, t * 9 + 9)); const h = hit({ nodes: treeOf(one).nodes, order: Uint32Array.of(0) } as any, one, o, d); if (h && h.t < best) best = h.t; }
    assert.ok(got ? Math.abs(got.t - best) < 1e-3 : best === Infinity, `ray ${i}: ${got?.t} and ${best}`);
  }
});

test("lamps that do not fit are named", () => {
  const box = () => new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), mat());
  assert.throws(() => new Light(layerWith(box()), { lamps: {} }), /no lamps/);
  assert.throws(() => new Light(layerWith(box()), { lamps: { a: { at: [0, 0, 0] } as any } }), /"a" needs a radius/);
  assert.throws(() => new Light(layerWith(box()), { lamps: { a: { mesh: box() } } }), /mesh of "a"/);
  const l = new Light(layerWith(box()), { lamps: { a: { sky: ["#ffffff"] } } });
  assert.throws(() => l.set({ b: 1 }), /no lamp "b"/); assert.throws(() => l.set({ a: NaN }), /a is NaN/);
  l.set({ a: "#ff0000" }); l.set({ a: [0.5, "#00ff00"] }); l.move({ a: 3 });
});
