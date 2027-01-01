import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { BAGS, unitOf } from '../src/bags.js';
import { SLOTS } from '../src/design.js';
import { createLoader, PARTS, prepare } from '../src/realistic.js';

globalThis.self ??= globalThis;
const SIZES = { bucket: [29, 50, 27], backpack: [31, 44, 23], weekender: [50, 34, 28], quilted: [30, 41, 12], moon: [39, 49, 10] };

for (const id of Object.keys(BAGS).filter((name) => name !== 'tote')) {
  test(`${BAGS[id].name}: four parts, real size, print to scale and the right way round`, async () => {
    const file = await readFile(new URL(`../public/models/${id}.glb`, import.meta.url));
    await readFile(new URL(`../public/models/${id}.webp`, import.meta.url));
    const bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
    const { group, materials } = prepare(await createLoader().parseAsync(bytes, ''));
    const known = new Set(Object.values(materials));
    assert.ok(group.children.every((mesh) => known.has(mesh.material)), 'a mesh has no known material');

    const box = new THREE.Box3().setFromObject(group);
    const size = box.getSize(new THREE.Vector3()).toArray();
    SIZES[id].forEach((cm, i) => assert.ok(Math.abs(size[i] - cm) < 1.5, `size ${size.map((n) => n.toFixed(1))}`));
    assert.ok(Math.abs(box.min.y) < 0.1);

    for (const slot of SLOTS) {
      const meshes = group.children.filter((mesh) => mesh.material === materials[PARTS[slot].material]);
      assert.ok(meshes.length, `${slot} is missing`);
      const scale = [];
      const turned = [0, 0];
      for (const { geometry } of meshes) {
        const { position, uv } = geometry.attributes;
        const { index } = geometry;
        const p = (i) => new THREE.Vector3().fromBufferAttribute(position, i);
        const t = (i) => new THREE.Vector2().fromBufferAttribute(uv, i).multiplyScalar(unitOf(id, slot));
        for (let k = 0; k < index.count; k += 3) {
          const [a, b, c] = [0, 1, 2].map((n) => index.getX(k + n));
          const face = p(b).sub(p(a)).cross(p(c).sub(p(a))).length();
          const flat = t(b).sub(t(a)).cross(t(c).sub(t(a)));
          if (face < 0.02) continue;
          scale.push(Math.sqrt(Math.abs(flat) / face));
          turned[flat > 0 ? 0 : 1] += face;
        }
      }
      scale.sort((x, y) => x - y);
      const middle = scale[scale.length >> 1];
      console.log(`${id} ${slot}: scale ${middle.toFixed(2)}, mirrored ${((turned[1] / (turned[0] + turned[1])) * 100).toFixed(1)}%`);
      assert.ok(middle > 0.85 && middle < 1.15, `${slot} print scale ${middle}`);
      assert.ok(turned[1] / (turned[0] + turned[1]) < (slot === 'body' ? 0.01 : 0.35), `${slot} print is mirrored`);
    }
  });
}
