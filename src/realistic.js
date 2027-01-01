import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { PLAIN, TILE_CM, weaveTexture } from './tote.js';

// Our own bags, made in Blender (see the blender folder). Four parts of each can
// be made of something else.

// How dark the baked crease shading may get. Threads sit in tiny gaps, so
// their raw values are too dark to use as they are.
const DARKEST = { fabric: 0.42, hem: 0.42, lining: 0.12, leather: 0.45, 'cotton thread': 0.75, 'leather thread': 0.75, metal: 0.6, zip: 0.5 };

// Repeating noise, used for leather grain and its uneven stain.
function noiseTexture(cells, low, high) {
  const n = 256;
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const grid = Array.from({ length: cells * cells }, random);
  const at = (x, y) => grid[(y % cells) * cells + (x % cells)];
  const smooth = (t) => t * t * (3 - 2 * t);
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const [u, v] = [(x / n) * cells, (y / n) * cells];
      const [i, j] = [Math.floor(u), Math.floor(v)];
      const [a, b] = [smooth(u - i), smooth(v - j)];
      const top = at(i, j) * (1 - a) + at(i + 1, j) * a;
      const bottom = at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a;
      const value = low + (high - low) * (top * (1 - b) + bottom * b);
      data.set([value, value, value, 255], (y * n + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(data, n, n);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

const grain = noiseTexture(64, 60, 255);
const stain = noiseTexture(5, 185, 255);

// Which material covers which slot.
export const PARTS = {
  body: { material: 'fabric' },
  hem: { material: 'hem' },
  handles: { material: 'leather' },
  inside: { material: 'lining' },
};

// Fine relief at its real size, whichever part it covers.
export function reliefs(unit) {
  const sized = (texture, cm) => {
    const copy = texture.clone();
    copy.repeat.setScalar(unit / cm);
    copy.needsUpdate = true;
    return copy;
  };
  return { weave: sized(weaveTexture(), 1.1), grain: sized(grain, 8), stain: sized(stain, 8) };
}

function createMaterials() {
  const weave = weaveTexture();
  const make = (name, color, roughness, extra = {}) =>
    new THREE.MeshStandardMaterial({ name, color, roughness, vertexColors: true, ...extra });
  return {
    fabric: make('fabric', PLAIN, 0.9, { bumpMap: weave, bumpScale: 0.8 }),
    hem: make('hem', PLAIN, 0.9, { bumpMap: weave, bumpScale: 0.8 }),
    lining: make('lining', 0xc4b69c, 0.95, { bumpMap: weave, bumpScale: 0.8 }),
    leather: make('leather', 0xa8683a, 0.52, { map: stain, bumpMap: grain, bumpScale: 0.7 }),
    'cotton thread': make('cotton thread', 0xe6dcc6, 0.8),
    'leather thread': make('leather thread', 0xe2cda6, 0.7),
    metal: make('metal', 0xe2b468, 0.3, { metalness: 0.72, envMapIntensity: 2.6 }),
    zip: make('zip', 0x24242a, 0.85),
  };
}

export function prepare(gltf) {
  const materials = createMaterials();
  const group = new THREE.Group();
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((source) => {
    if (!source.isMesh) return;
    // The folded hem is its own mesh, so it can differ from the body.
    const name = /hem/i.test(source.name) && source.material.name === 'fabric' ? 'hem' : source.material.name;
    const old = source.geometry.attributes;
    const count = old.position.count;
    const geometry = new THREE.BufferGeometry();
    geometry.setIndex(source.geometry.index);

    const position = new Float32Array(count * 3);
    const normal = new Float32Array(count * 3);
    const color = new Float32Array(count * 3);
    const uv = new Float32Array(count * 2);
    const p = new THREE.Vector3();
    const turn = new THREE.Matrix3().getNormalMatrix(source.matrixWorld);
    for (let i = 0; i < count; i++) {
      p.fromBufferAttribute(old.position, i).applyMatrix4(source.matrixWorld).multiplyScalar(100).toArray(position, i * 3);
      p.fromBufferAttribute(old.normal, i).applyMatrix3(turn).normalize().toArray(normal, i * 3);
      color.fill(THREE.MathUtils.lerp(DARKEST[name], 1, old.color.getX(i)), i * 3, i * 3 + 3);
      // glTF counts V from the top; the page's textures count from the bottom.
      if (old.uv) uv.set([old.uv.getX(i), 1 - old.uv.getY(i)], i * 2);
    }
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));

    const mesh = new THREE.Mesh(geometry, materials[name]);
    mesh.name = `${source.name} ${name}`;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  });
  return { group, materials };
}

export const createLoader = () => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

export async function loadBagFile(url) {
  return prepare(await createLoader().loadAsync(url));
}
