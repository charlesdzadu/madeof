import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { createLoader, PARTS, prepare } from '../src/realistic.js';
import { setFabric, TILE_CM } from '../src/tote.js';

globalThis.self ??= globalThis;
const file = await readFile(new URL('../public/models/tote.glb', import.meta.url));
const bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
const { group, materials } = prepare(await createLoader().parseAsync(bytes, ''));
const printed = group.children.filter((mesh) => mesh.material === materials.fabric);
const made = (part) => group.children.filter((mesh) => mesh.material === materials[PARTS[part].material]).map((mesh) => mesh.name.toLowerCase());

test('each part covers its own pieces of the bag, and thread is left alone', () => {
  assert.equal(group.children.length, 7);
  assert.equal(made('body').length, 1);
  assert.match(made('body')[0], /body/);
  assert.equal(made('hem').length, 1);
  assert.match(made('hem')[0], /hem/);
  assert.equal(made('handles').length, 2);
  assert.ok(made('handles').every((name) => /handle/.test(name)));
  assert.equal(made('inside').length, 1);
  const thread = group.children.filter((mesh) => /thread/.test(mesh.material.name));
  assert.equal(thread.length, 2);
});

test('a fabric swap leaves every other material unchanged', () => {
  const others = Object.entries(materials).filter(([name]) => name !== 'fabric');
  const snapshot = () => others.map(([, m]) => [m.color.getHex(), m.map, m.version]);
  const before = snapshot();
  setFabric(materials, new THREE.Texture());
  assert.deepEqual(snapshot(), before);
  setFabric(materials, null);
});

test('the bag has a real size, in centimetres, and stands on the floor', () => {
  const box = new THREE.Box3().setFromObject(group);
  const size = box.getSize(new THREE.Vector3());
  console.log(`size: ${size.toArray().map((n) => n.toFixed(1)).join(' x ')} cm`);
  assert.ok(size.x > 30 && size.x < 45 && size.y > 48 && size.y < 58);
  assert.ok(Math.abs(box.min.y) < 0.5);
});

test('the print keeps its scale and is not mirrored on the front', () => {
  const { geometry } = printed.find((mesh) => /body/i.test(mesh.name));
  const { position, uv, normal } = geometry.attributes;
  const { index } = geometry;
  const p = (i) => new THREE.Vector3().fromBufferAttribute(position, i);
  const t = (i) => new THREE.Vector2().fromBufferAttribute(uv, i).multiplyScalar(TILE_CM);
  const panels = { face: [], side: [] };
  let mirrored = 0;
  let front = 0;
  for (let k = 0; k < index.count; k += 3) {
    const [a, b, c] = [0, 1, 2].map((n) => index.getX(k + n));
    if (Math.min(p(a).y, p(b).y, p(c).y) < 1.5) continue;
    for (const [m, n] of [[a, b], [b, c], [c, a]]) {
      const flat = t(m).distanceTo(t(n));
      if (flat <= 0.2) continue;
      // The front and back are 30 cm wide. The rest is the bag's side.
      const panel = Math.abs(uv.getX(m) - 0.5) * TILE_CM < 14.5 ? 'face' : 'side';
      panels[panel].push(p(m).distanceTo(p(n)) / flat);
    }
    if (normal.getZ(a) < 0.7) continue;
    front += 1;
    if (t(b).sub(t(a)).cross(t(c).sub(t(a))) < 0) mirrored += 1;
  }
  const range = (list) => {
    list.sort((x, y) => x - y);
    return [0.01, 0.5, 0.99].map((q) => list[Math.floor(q * (list.length - 1))]);
  };
  const [face, side] = [range(panels.face), range(panels.side)];
  const show = (r) => r.map((n) => n.toFixed(3)).join(' / ');
  console.log(`print scale, low / middle / high: front and back ${show(face)}, sides ${show(side)}`);
  assert.ok(face[0] > 0.92 && face[2] < 1.08);
  // The cloth bunches up on the narrow sides, so the print is tighter there.
  assert.ok(side[0] > 0.65 && side[1] > 0.9 && side[2] < 1.15);
  assert.ok(front > 1000 && mirrored === 0, `${mirrored} of ${front} mirrored`);
});
