import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { BAGS } from '../src/bags.js';
import { moveTo, placement, readDesign, SLOTS, startOf, writeDesign } from '../src/design.js';

const known = new Set(['flower']);
const at = (matrix, x, y) => new THREE.Vector2(x, y).applyMatrix3(matrix).toArray().map((n) => Number(n.toFixed(6)));

test('a design survives being put in a link', () => {
  const design = startOf('tote');
  Object.assign(design.handles, { material: 'flower', size: 140, turn: -30, surface: 'smooth' });
  assert.deepEqual(readDesign(writeDesign(design), known), design);
});

test('a broken or hostile link gives a safe design', () => {
  for (const text of ['', 'null', '~~~', '<img>.red;.1e9.x.constructor', 'own-1.#fff.NaN..toString~']) {
    const design = readDesign(text, known);
    assert.deepEqual(Object.keys(design), Object.keys(startOf('tote')));
    assert.equal(design.body.material, 'plain');
    assert.equal(design.body.color, BAGS.tote.start.body.color);
    assert.equal(design.body.surface, 'cloth');
    assert.ok(design.body.size <= 300);
  }
});

test('size and turn keep the middle of the front in place', () => {
  const look = { size: 200, turn: 90 };
  assert.deepEqual(at(placement(look, 20), 0.5, 0.5), [0.5, 0.5]);
  // Twice as big means half as much picture over the same cloth.
  const [a, b] = [at(placement(look, 20), 0.5, 0.5), at(placement(look, 20), 1, 0.5)];
  assert.ok(Math.abs(Math.hypot(b[0] - a[0], b[1] - a[1]) - 0.25) < 1e-6);
});

test('pictures keep one real size on every part', () => {
  const look = { size: 100, turn: 0 };
  const perCm = (unit) => at(placement(look, unit), 1 / unit, 0)[0] - at(placement(look, unit), 0, 0)[0];
  assert.ok(Math.abs(perCm(20) - perCm(8)) < 1e-6);
});

test('a link keeps its bag, and an unknown bag becomes the tote', () => {
  for (const bag of Object.keys(BAGS)) {
    const known = new Set(SLOTS.map((slot) => BAGS[bag].start[slot].material));
    assert.deepEqual(readDesign(writeDesign(startOf(bag)), known, bag), startOf(bag));
  }
  for (const bag of ['nope', 'constructor', '__proto__', '']) assert.equal(readDesign('', known, bag).bag, 'tote');
});

test('changed materials follow you to the next bag, the rest starts fresh', () => {
  const design = startOf('tote');
  design.body = { material: 'flower', color: '#e9e0cf', size: 80, turn: 15, surface: 'cloth' };
  const next = moveTo(design, 'moon');
  assert.equal(next.bag, 'moon');
  assert.deepEqual(next.body, design.body);
  assert.deepEqual(next.hem, BAGS.moon.start.hem);
  next.body.size = 10;
  assert.equal(design.body.size, 80);
});
