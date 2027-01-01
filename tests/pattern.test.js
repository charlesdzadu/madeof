import assert from 'node:assert/strict';
import test from 'node:test';
import { findRepeat } from '../src/pattern.js';

const N = 256;
const paint = (fn) => Float32Array.from({ length: N * N }, (_, i) => fn(i % N, Math.floor(i / N)));
// An uneven motif, so only whole repeats line up. Light and noise vary as in a photo.
const cloth = (w, h) =>
  paint((x, y) => {
    const [u, v] = [(x % w) / w, (y % h) / h];
    const motif = Math.hypot(u - 0.4, v - 0.5) < 0.25 || Math.hypot(u - 0.8, v - 0.2) < 0.1;
    return (motif ? 200 : 60) + x * 0.05 + ((x * 7919 + y * 104729) % 13);
  });
const off = (length, period) => Math.abs(length / period - Math.round(length / period)) * period;

// The photo must show each repeat about 1.5 times or more. With less, the joint
// is still blended but the spacing can be a few percent off.
test('the tile is a whole number of pattern repeats', () => {
  for (const [w, h] of [[40, 64], [57, 91], [110, 73], [150, 130]]) {
    const found = findRepeat(cloth(w, h), N);
    assert.ok(off(found.w, w) <= 1.01 && off(found.h, h) <= 1.01, `${w}x${h} gave ${found.w}x${found.h}`);
  }
});

test('a cloth without a repeat still gives a usable tile', () => {
  const { w, h } = findRepeat(paint((x, y) => (x * x + y * 31) % 255), N);
  for (const side of [w, h]) assert.ok(side >= N * 0.35 && side <= N * 0.9 + 1);
});

test('a live tile keeps its length while it still fits', () => {
  const gray = cloth(40, 64);
  const keep = { w: 120, h: 128 };
  assert.deepEqual(findRepeat(gray, N, { keep }), keep);
});
