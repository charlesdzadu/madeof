import * as THREE from 'three';

// Each version keeps its own light, so version A still looks as first tested.

function directional(color, intensity, position) {
  const light = new THREE.DirectionalLight(color, intensity);
  light.position.set(...position);
  return light;
}

function castShadow(light, radius) {
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  light.shadow.radius = radius;
  light.shadow.bias = -0.0006;
  light.shadow.normalBias = 0.12;
  Object.assign(light.shadow.camera, { left: -75, right: 75, top: 80, bottom: -80, near: 5, far: 260 });
}

function shadowFloor(opacity) {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.ShadowMaterial({ opacity }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  return floor;
}

export function firstLight() {
  const rig = new THREE.Group();
  const sun = directional(0xfffaf2, 1.65, [-26, 80, 66]);
  castShadow(sun, 6);
  rig.add(sun, directional(0xffffff, 0.45, [70, 40, 10]), shadowFloor(0.11));
  return { rig, environment: 0.55 };
}

// A soft shadow drawn once. It gets wider and fainter with height, as under a
// large studio lamp. With no direction, it is only the dark contact patch.
function softShadow({ half, towards = [0, 0], strength }) {
  const [n, width, depth] = [256, 180, 140];
  const data = new Uint8Array(n * n * 4);
  for (let row = 0; row < n; row++) {
    for (let col = 0; col < n; col++) {
      const x = ((col + 0.5) / n - 0.5) * width;
      const z = (0.5 - (row + 0.5) / n) * depth;
      let dark = 0;
      for (let k = 0; k <= 12; k++) {
        const height = k / 12;
        const dx = Math.max(0, Math.abs(x - towards[0] * height) - half[0]);
        const dz = Math.max(0, Math.abs(z - towards[1] * height) - half[1]);
        const fade = Math.max(0, 1 - Math.hypot(dx, dz) / (7 + 22 * height));
        dark = Math.max(dark, fade * fade * (3 - 2 * fade) * strength * (1 - height) ** 1.3);
      }
      data[(row * n + col) * 4 + 3] = 255 * dark;
    }
  }
  const map = new THREE.DataTexture(data, n, n);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const patch = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
  );
  patch.rotation.x = -Math.PI / 2;
  patch.position.y = -0.02;
  return patch;
}

// Low light from the left, so it rakes across the creases as in the studio renders.
export function studioLight([wide, deep] = [13, 4]) {
  const rig = new THREE.Group();
  const turning = new THREE.Group();
  const key = directional(0xfff1de, 2.5, [-80, 78, 50]);
  castShadow(key, 10);
  turning.add(key, directional(0xeaf2ff, 0.5, [60, 45, 80]), directional(0xffffff, 0.7, [40, 60, -70]));
  turning.add(softShadow({ half: [wide * 0.6, deep + 1], towards: [30, -20], strength: 0.24 }));
  const contact = softShadow({ half: [wide, deep], strength: 0.4 });
  contact.position.y = -0.01;
  rig.add(turning, contact);
  // The lamps stay with the viewer, as if the bag turned on a table, so no side is left dark.
  const follow = (azimuth) => turning.rotation.set(0, azimuth - 0.08, 0);
  return { rig, environment: 0.4, follow };
}
