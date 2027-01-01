import { TILE_CM } from './tote.js';

// Every bag has the same four slots, so a material can move from one bag to the
// next. What a slot is called, and how it starts, depends on the bag.

const plain = (color, surface = 'cloth', size = 100) => ({ material: 'plain', color, size, turn: 0, surface });
const print = (material, size = 100) => ({ ...plain('#e9e0cf'), material, size });
const [CANVAS, BLACK, TAN, COCOA, TERRACOTTA, SAGE, MIDNIGHT] = ['#e9e0cf', '#232225', '#a8683a', '#63392e', '#b65d42', '#8b9a83', '#293850'];

// `foot` is half the width and depth of what touches the floor, in centimetres.
export const BAGS = {
  tote: {
    name: 'Canvas tote',
    short: 'Tote',
    strapUnit: 8,
    foot: [13, 4],
    parts: { body: ['Body', 'body'], hem: ['Hem', 'hem'], handles: ['Handles', 'handles'], inside: ['Inside', 'inside'] },
    start: { body: plain(CANVAS), hem: plain(CANVAS), handles: plain(TAN, 'leather', 50), inside: plain('#c4b69c') },
  },
  bucket: {
    name: 'Drawstring bucket',
    short: 'Bucket',
    foot: [7, 7],
    parts: { body: ['Body', 'body'], hem: ['Base', 'base'], handles: ['Strap', 'strap'], inside: ['Inside', 'inside'] },
    start: { body: plain(CANVAS), hem: plain(COCOA, 'leather'), handles: plain(TAN, 'leather', 50), inside: plain(TERRACOTTA) },
  },
  backpack: {
    name: 'Flap backpack',
    short: 'Backpack',
    foot: [11, 4],
    parts: { body: ['Body', 'body'], hem: ['Flap', 'flap'], handles: ['Straps', 'strap'], inside: ['Pocket', 'pocket'] },
    start: { body: plain(MIDNIGHT), hem: plain(TAN, 'leather'), handles: plain(COCOA, 'leather', 50), inside: print('stripe', 75) },
  },
  weekender: {
    name: 'Weekender',
    short: 'Weekend',
    foot: [20, 6],
    parts: { body: ['Body', 'body'], hem: ['Trim', 'base'], handles: ['Handles', 'handles'], inside: ['Ends', 'ends'] },
    start: { body: print('check', 130), hem: plain(COCOA, 'leather'), handles: plain(TAN, 'leather', 50), inside: plain(SAGE) },
  },
  quilted: {
    name: 'Quilted chain bag',
    short: 'Quilted',
    foot: [9, 1.5],
    parts: { body: ['Body', 'body'], hem: ['Flap', 'flap'], handles: ['Strap', 'strap'], inside: ['Trim', 'trim'] },
    start: { body: plain(TERRACOTTA, 'leather'), hem: plain(TERRACOTTA, 'leather'), handles: plain(BLACK, 'leather', 50), inside: plain(BLACK, 'leather') },
  },
  moon: {
    name: 'Half-moon bag',
    short: 'Moon',
    foot: [5, 1.5],
    parts: { body: ['Body', 'body'], hem: ['Trim', 'trim'], handles: ['Strap', 'strap'], inside: ['Gusset', 'ends'] },
    start: { body: print('leaf', 75), hem: plain(COCOA, 'leather'), handles: plain(TAN, 'leather', 50), inside: plain(TERRACOTTA) },
  },
};

// How many centimetres one step of the texture coordinates covers.
export const unitOf = (id, slot) => (slot === 'handles' ? BAGS[id].strapUnit ?? TILE_CM : TILE_CM);
