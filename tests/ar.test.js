import assert from 'node:assert/strict';
import test from 'node:test';
import { applePhone } from '../src/ar.js';

const iphone = (app) => `Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ${app} Mobile/15E148 Safari/604.1`;

test('iPhone browsers open Apple’s viewer, others do not', () => {
  assert.ok(applePhone(iphone('Version/18.6'), true));
  for (const app of ['CriOS/143.0.7499.92', 'EdgiOS/143.0.3650.80', 'FxiOS/146.0', 'Ddg/18.6']) assert.ok(applePhone(iphone(app), false), app);
  for (const app of ['Instagram 400.0', 'GSA/390.0']) assert.ok(!applePhone(iphone(app), false), app);
  assert.ok(!applePhone('Mozilla/5.0 (Linux; Android 16; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36', false));
  assert.ok(!applePhone('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36', false));
});
