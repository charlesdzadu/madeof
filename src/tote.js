import * as THREE from 'three';

// A tote generated in code. All dimensions are in centimetres.
// Only `materials.fabric` ever receives a print. Trim, handles, lining and
// metal have their own materials and are never touched by a fabric swap.

export const HEIGHT = 34;
export const TILE_CM = 20; // Illustrative width of one cropped patch on the bag.

const CORNER = 1.4;
const BASE_ROUND = 1.2;
const HALF_GIRTH = 21; // half width + half depth, constant so the print never shears

function section(y) {
  const t = THREE.MathUtils.clamp(y / HEIGHT, 0, 1);
  const depth = 6 - 2 * t; // the bag narrows towards the opening
  const k = Math.max(0, BASE_ROUND - y);
  const inset = BASE_ROUND - Math.sqrt(Math.max(0, BASE_ROUND ** 2 - k ** 2));
  return { t, a: HALF_GIRTH - depth - inset, b: depth - inset, r: CORNER - inset * 0.5 };
}

// Half of the outline, from the middle of the left side, across the front,
// to the middle of the right side. The back is the same path turned 180 degrees.
function halfOutline(f, a, b, r) {
  const side = b - r;
  const arc = (Math.PI * r) / 2;
  const front = 2 * (a - r);
  let d = f * (2 * side + 2 * arc + front);
  if (d <= side) return [-a, d];
  d -= side;
  if (d <= arc) {
    const g = d / r;
    return [-a + r - r * Math.cos(g), b - r + r * Math.sin(g)];
  }
  d -= arc;
  if (d <= front) return [-a + r + d, b];
  d -= front;
  if (d <= arc) {
    const g = d / r;
    return [a - r + r * Math.sin(g), b - r + r * Math.cos(g)];
  }
  d -= arc;
  return [a, b - r - d];
}

function softness(x, z, y) {
  const { t, a, b } = section(y);
  const swell = Math.sin(Math.PI * t);
  const across = Math.max(0, 1 - (x / a) ** 2);
  const along = Math.max(0, 1 - (z / b) ** 2);
  const slack = 0.12 * Math.sin(x * 0.42 + y * 0.19) * Math.sin(y * 0.27 + 0.8) * swell;
  return {
    x: x - Math.sign(x) * 0.6 * t * along ** 2, // gussets fold in slightly near the top
    z: z + Math.sign(z) * (0.9 * swell + slack) * across,
  };
}

function wallPoint(half, f, y, offset = 0) {
  const { a, b, r } = section(y);
  let [x, z] = halfOutline(f, a + offset, b + offset, Math.max(0.2, r + offset));
  if (half === 1) [x, z] = [-x, -z];
  const p = softness(x, z, y);
  return new THREE.Vector3(p.x, y, p.z);
}

export function frontZ(x, y) {
  return softness(x, section(y).b, y).z;
}

const halfLength = 2 * (HALF_GIRTH - 2 * CORNER) + Math.PI * CORNER;

// Two sewn halves, front and back. UVs are real distances divided by the patch
// size, with one patch centred on each face. The print can only break at the
// side seams, as it would on a sewn bag.
function wall(y0, y1, { offset = 0, rows = 60, cols = 160 } = {}) {
  const position = [];
  const uv = [];
  const index = [];
  for (let half = 0; half < 2; half++) {
    const start = position.length / 3;
    for (let j = 0; j <= rows; j++) {
      const y = y0 + ((y1 - y0) * j) / rows;
      for (let i = 0; i <= cols; i++) {
        const f = i / cols;
        position.push(...wallPoint(half, f, y, offset).toArray());
        uv.push(((f - 0.5) * halfLength) / TILE_CM + 0.5, (y - 15.5) / TILE_CM + 0.5);
      }
    }
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const p = start + j * (cols + 1) + i;
        const q = p + cols + 1;
        index.push(p, p + 1, q + 1, p, q + 1, q);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

function outline(y, offset, cols = 120) {
  const points = [];
  for (let half = 0; half < 2; half++) {
    for (let i = 0; i < cols; i++) points.push(wallPoint(half, i / cols, y, offset));
  }
  return points;
}

function geometryFrom(points, index) {
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  geometry.setIndex(index);
  geometry.setAttribute(
    'uv',
    new THREE.Float32BufferAttribute(points.flatMap((p) => [p.x / TILE_CM, p.z / TILE_CM]), 2),
  );
  geometry.computeVertexNormals();
  return geometry;
}

function cap(y, offset) {
  const ring = outline(y, offset);
  const index = [];
  for (let i = 0; i < ring.length; i++) index.push(0, i + 1, ((i + 1) % ring.length) + 1);
  return geometryFrom([new THREE.Vector3(0, y, 0), ...ring], index);
}

function rim(y, outer, inner) {
  const a = outline(y, outer);
  const b = outline(y, inner);
  const n = a.length;
  const index = [];
  for (let i = 0; i < n; i++) {
    const k = (i + 1) % n;
    index.push(i, k, n + k, i, n + k, n + i);
  }
  return geometryFrom([...a, ...b], index);
}

function strap(face) {
  const points = [];
  for (let y = 24; y <= HEIGHT; y += 2) {
    points.push(new THREE.Vector3(-7.5, y, frontZ(-7.5, y) + 0.42));
  }
  const z = points.at(-1).z;
  points.push(new THREE.Vector3(-7.1, 42, z - 0.4), new THREE.Vector3(-4.6, 50.5, z - 1.2));
  const right = points.map((p) => new THREE.Vector3(-p.x, p.y, p.z)).reverse();
  points.push(new THREE.Vector3(0, 54, z - 1.6), ...right);
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');

  const steps = 140;
  const w = 1.25;
  const h = 0.17;
  const corners = [[-w, h], [w, h], [w, -h], [-w, -h]];
  const position = [];
  const uv = [];
  const index = [];
  const rings = [];
  for (let i = 0; i <= steps; i++) {
    const c = curve.getPointAt(i / steps);
    const tangent = curve.getTangentAt(i / steps);
    const normal = new THREE.Vector3(0, 0, 1);
    normal.addScaledVector(tangent, -normal.dot(tangent)).normalize();
    const across = new THREE.Vector3().crossVectors(tangent, normal);
    rings.push(corners.map(([u, v]) => c.clone().addScaledVector(across, u).addScaledVector(normal, v)));
  }
  for (let s = 0; s < 4; s++) {
    const start = position.length / 3;
    rings.forEach((ring, i) => {
      position.push(...ring[s].toArray(), ...ring[(s + 1) % 4].toArray());
      uv.push(0, i / 10, 0.12, i / 10);
    });
    for (let i = 0; i < steps; i++) {
      const p = start + i * 2;
      index.push(p, p + 1, p + 3, p, p + 3, p + 2);
    }
  }
  for (const [ring, order] of [[rings[0], [0, 3, 2, 0, 2, 1]], [rings[steps], [0, 1, 2, 0, 2, 3]]]) {
    const start = position.length / 3;
    ring.forEach((p) => position.push(...p.toArray()));
    uv.push(0, 0, 0, 0, 0, 0, 0, 0);
    index.push(...order.map((k) => k + start));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  if (face < 0) geometry.rotateY(Math.PI);
  geometry.computeVertexNormals();
  return geometry;
}

export function weaveTexture() {
  const n = 64;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const over = ((x >> 3) + (y >> 3)) % 2 === 0;
      const thread = Math.sin((((over ? y : x) % 8) + 0.5) * (Math.PI / 8));
      const v = 90 + 150 * thread;
      data.set([v, v, v, 255], (y * n + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(data, n, n);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.repeat.setScalar(TILE_CM / 1.1);
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

export const PLAIN = 0xe9e0cf;

export function createTote() {
  const weave = weaveTexture();
  const cloth = (name, color) =>
    new THREE.MeshStandardMaterial({ name, color, roughness: 0.92, bumpMap: weave, bumpScale: 0.6 });
  const materials = {
    fabric: cloth('fabric', PLAIN),
    trim: cloth('trim', 0xb98a58),
    handle: cloth('handle', 0xb98a58),
    lining: cloth('lining', 0xcfc3ae),
    metal: new THREE.MeshStandardMaterial({ name: 'metal', color: 0xd8b36a, metalness: 0.65, roughness: 0.35 }),
  };
  materials.lining.side = THREE.DoubleSide;

  const group = new THREE.Group();
  const add = (name, geometry, material) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  add('body', wall(0, HEIGHT - 0.2), materials.fabric);
  add('base', cap(0.01, 0), materials.trim);
  add('hem', wall(HEIGHT - 2.2, HEIGHT, { offset: 0.14, rows: 6 }), materials.trim);
  add('rim', rim(HEIGHT, 0.14, -0.3), materials.trim);
  add('inner wall', wall(HEIGHT - 3, HEIGHT, { offset: -0.3, rows: 6 }), materials.lining);
  add('closure', cap(HEIGHT - 1.8, -0.3), materials.lining);

  const zipY = HEIGHT - 1.7;
  const tape = add('zip tape', new THREE.BoxGeometry(29, 0.12, 2), materials.trim);
  tape.position.y = zipY;
  const teeth = add('zip', new THREE.BoxGeometry(28.4, 0.22, 0.45), materials.metal);
  teeth.position.y = zipY + 0.08;
  const pull = add('zip pull', new THREE.BoxGeometry(2.2, 0.25, 0.8), materials.metal);
  pull.position.set(12.2, zipY + 0.25, 0);

  for (const face of [1, -1]) {
    add(face > 0 ? 'front handle' : 'back handle', strap(face), materials.handle);
    for (const x of [-7.5, 7.5]) {
      for (const y of [25.1, 30.4]) {
        const rivet = add('rivet', new THREE.CylinderGeometry(0.4, 0.46, 0.22, 28), materials.metal);
        rivet.rotation.x = (face * Math.PI) / 2;
        rivet.position.set(face * x, y, face * (frontZ(x, y) + 0.66));
      }
    }
  }

  return { group, materials };
}

// The only function that changes the print.
export function setFabric(materials, texture) {
  materials.fabric.map = texture;
  materials.fabric.color.set(texture ? 0xffffff : PLAIN);
  materials.fabric.needsUpdate = true;
}
