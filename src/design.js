import * as THREE from 'three';
import { BAGS, unitOf } from './bags.js';
import { PARTS as REAL, reliefs } from './realistic.js';
import { TILE_CM } from './tote.js';

// What the bag is made of. A design is plain data, so it can be undone or put in a link.

export const SLOTS = ['body', 'hem', 'handles', 'inside'];

export const SURFACES = {
  cloth: { name: 'Cloth', roughness: 0.9, relief: 'weave', depth: 0.8 },
  leather: { name: 'Leather', roughness: 0.52, relief: 'grain', depth: 0.7 },
  smooth: { name: 'Smooth', roughness: 0.24, relief: 'grain', depth: 0 },
};

export const copy = (design) => JSON.parse(JSON.stringify(design));
export const startOf = (bag) => ({ bag, ...copy(BAGS[bag].start) });

// Same materials on another bag: what was changed moves over, the rest starts as that bag does.
export function moveTo(design, bag) {
  const next = startOf(bag);
  const { start } = BAGS[design.bag];
  for (const slot of SLOTS) {
    if (JSON.stringify(design[slot]) !== JSON.stringify(start[slot])) next[slot] = { ...design[slot] };
  }
  return next;
}

// Short enough for an easy QR code: flower.e9e0cf.100.0.cloth~plain.232225.…
export const writeDesign = (design) =>
  SLOTS.map((id) => {
    const { material, color, size, turn, surface } = design[id];
    return [material, color.slice(1), size, turn, surface].join('.');
  }).join('~');

// A design from a link is not trusted: anything unexpected falls back to the start.
export function readDesign(text, known, bag = 'tote') {
  const design = startOf(Object.hasOwn(BAGS, bag) ? bag : 'tote');
  const pieces = String(text).split('~');
  const between = (value, low, high, other) => (/^-?\d{1,3}$/.test(value) ? Math.min(high, Math.max(low, Number(value))) : other);
  SLOTS.forEach((id, i) => {
    const [material, color, size, turn, surface] = (pieces[i] ?? '').split('.');
    const look = design[id];
    if (material === 'plain' || known.has(material)) look.material = material;
    if (/^[0-9a-f]{6}$/.test(color)) look.color = `#${color}`;
    look.size = between(size, 25, 300, look.size);
    look.turn = between(turn, -180, 180, look.turn);
    if (Object.hasOwn(SURFACES, surface ?? '')) look.surface = surface;
  });
  return design;
}

// Scales and turns a picture around the middle of the front panel.
export function placement({ size, turn }, unit, place = { repeat: [1, 1], offset: [0, 0] }) {
  const k = 100 / size;
  const angle = (turn * Math.PI) / 180;
  const matrix = new THREE.Matrix3()
    .makeScale(unit / TILE_CM, unit / TILE_CM)
    .premultiply(new THREE.Matrix3().makeTranslation(-0.5, -0.5))
    .premultiply(new THREE.Matrix3().makeRotation(-angle))
    .premultiply(new THREE.Matrix3().makeScale(k, k))
    .premultiply(new THREE.Matrix3().makeTranslation(0.5, 0.5))
    .premultiply(new THREE.Matrix3().makeScale(...place.repeat))
    .premultiply(new THREE.Matrix3().makeTranslation(...place.offset));
  return matrix;
}

// The first tote calls its pieces by other names.
const SIMPLE = { body: 'fabric', hem: 'trim', handles: 'handle', inside: 'lining' };

export function createDresser(bag, anisotropy, { simple, id: model = 'tote' } = {}) {
  const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  white.needsUpdate = true;
  const parts = Object.fromEntries(
    SLOTS.map((id) => {
      const { material } = REAL[id];
      const unit = simple ? TILE_CM : unitOf(model, id);
      const relief = reliefs(unit);
      relief.stain.matrixAutoUpdate = false;
      relief.stain.updateMatrix();
      const blank = white.clone();
      blank.needsUpdate = true;
      return [id, { material: bag.materials[simple ? SIMPLE[id] : material], unit, relief, blank, own: new Map() }];
    }),
  );

  return {
    parts,
    // `picture` is { id, canvas or texture, place }, or nothing for a plain colour.
    dress(id, look, picture) {
      const part = parts[id];
      const { material, relief, unit, own } = part;
      const surface = SURFACES[look.surface];
      let map = look.surface === 'leather' ? relief.stain : part.blank;
      if (picture) {
        map = picture.texture ?? own.get(picture.id);
        if (!map) {
          map = new THREE.CanvasTexture(picture.canvas);
          map.colorSpace = THREE.SRGBColorSpace;
          map.wrapS = map.wrapT = THREE.RepeatWrapping;
          map.anisotropy = anisotropy;
          own.set(picture.id, map);
        }
        map.matrixAutoUpdate = false;
        map.matrix.copy(placement(look, unit, picture.place));
      }
      if (!material.map !== !map || !material.bumpMap) material.needsUpdate = true;
      material.map = map;
      material.color.set(picture ? 0xffffff : look.color);
      material.roughness = surface.roughness;
      material.bumpMap = relief[surface.relief];
      material.bumpScale = surface.depth;
      return material;
    },
  };
}
