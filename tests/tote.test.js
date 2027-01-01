import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createTote, setFabric, TILE_CM } from '../src/tote.js';

const { group, materials } = createTote();
const body = group.getObjectByName('body');

test('only the body uses the fabric material', () => {
  const printed = group.children.filter((mesh) => mesh.material === materials.fabric);
  assert.deepEqual(printed.map((mesh) => mesh.name), ['body']);
});

test('a fabric swap leaves every other material unchanged', () => {
  const others = Object.entries(materials).filter(([name]) => name !== 'fabric');
  const snapshot = () => others.map(([, m]) => [m.color.getHex(), m.map, m.version]);
  const before = snapshot();
  setFabric(materials, new THREE.Texture());
  assert.deepEqual(snapshot(), before);
  setFabric(materials, null);
});

test('the print is stretched by less than 8% across the visible walls', () => {
  const { position, uv } = body.geometry.attributes;
  const { index } = body.geometry;
  const p = (i) => new THREE.Vector3().fromBufferAttribute(position, i);
  const t = (i) => new THREE.Vector2().fromBufferAttribute(uv, i).multiplyScalar(TILE_CM);
  let min = Infinity;
  let max = 0;
  for (let k = 0; k < index.count; k += 3) {
    const [a, b, c] = [0, 1, 2].map((n) => index.getX(k + n));
    if (Math.min(p(a).y, p(b).y, p(c).y) < 1.3) continue; // rounded base edge
    for (const [m, n] of [[a, b], [b, c], [c, a]]) {
      const ratio = p(m).distanceTo(p(n)) / t(m).distanceTo(t(n));
      min = Math.min(min, ratio);
      max = Math.max(max, ratio);
    }
  }
  console.log(`stretch range: ${min.toFixed(3)} to ${max.toFixed(3)}`);
  assert.ok(min > 0.92 && max < 1.08);
});

test('normals face outwards', () => {
  const { position, normal } = body.geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) < 2) continue;
    assert.ok(position.getX(i) * normal.getX(i) + position.getZ(i) * normal.getZ(i) > 0);
  }
});
