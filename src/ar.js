import * as THREE from 'three';
import { SURFACES } from './design.js';

// Two ways to put the bag in a room. iPhones open a file in Apple's viewer.
// Android phones place it from this page with WebXR.

// Safari says it can open Apple's viewer. Chrome, Edge, Firefox and DuckDuckGo on
// iPhone can too, but do not say so, so they are known by name.
const IPHONE_BROWSERS = /CriOS\/|EdgiOS\/|FxiOS\/|DuckDuckGo\/|Ddg\//;
export const isApple = (agent = navigator.userAgent) => /iPhone|iPad|iPod/.test(agent);
export const applePhone = (agent = navigator.userAgent, says = document.createElement('a').relList?.supports?.('ar') ?? false) =>
  says || (isApple(agent) && IPHONE_BROWSERS.test(agent));
export const webxr = async () => (await navigator.xr?.isSessionSupported?.('immersive-ar').catch(() => false)) ?? false;

// The viewer knows nothing of our shaders, so colours go into pictures and
// picture placement goes into the geometry. Sizes become metres.
export async function appleFile(bag, dresser, design) {
  const { USDZExporter } = await import('three/addons/exporters/USDZExporter.js');
  const looks = new Map();
  for (const [id, part] of Object.entries(dresser.parts)) looks.set(part.material, { look: design[id] });
  const flat = (color) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 8;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = `#${color.getHexString()}`;
    ctx.fillRect(0, 0, 8, 8);
    return canvas;
  };
  const made = new Map();
  const materialFor = (source) => {
    if (made.has(source)) return made.get(source);
    const photo = source.map?.isCanvasTexture && source.map.image.width > 8;
    const map = new THREE.CanvasTexture(photo ? source.map.image : flat(source.color));
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.userData.mimeType = 'image/jpeg';
    const roughness = looks.has(source) ? SURFACES[looks.get(source).look.surface].roughness : source.roughness;
    const result = { material: new THREE.MeshStandardMaterial({ map, roughness, metalness: source.metalness }), matrix: photo ? source.map.matrix : null };
    made.set(source, result);
    return result;
  };
  const scene = new THREE.Scene();
  bag.group.updateMatrixWorld(true);
  const p = new THREE.Vector3();
  const t = new THREE.Vector2();
  for (const mesh of bag.group.children) {
    const { material, matrix } = materialFor(mesh.material);
    const geometry = new THREE.BufferGeometry();
    const old = mesh.geometry.attributes;
    const count = old.position.count;
    const position = new Float32Array(count * 3);
    const uv = new Float32Array(count * 2);
    mesh.updateMatrix();
    for (let i = 0; i < count; i++) {
      p.fromBufferAttribute(old.position, i).applyMatrix4(mesh.matrix).multiplyScalar(0.01).toArray(position, i * 3);
      t.fromBufferAttribute(old.uv, i);
      if (matrix) t.applyMatrix3(matrix);
      t.toArray(uv, i * 2);
    }
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('normal', old.normal);
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geometry.setIndex(mesh.geometry.index);
    const piece = new THREE.Mesh(geometry, material);
    piece.name = mesh.name;
    scene.add(piece);
  }
  scene.updateMatrixWorld(true);
  const bytes = await new USDZExporter().parseAsync(scene, { quickLookCompatible: true });
  for (const { material } of made.values()) {
    material.map.dispose();
    material.dispose();
  }
  return new Blob([bytes], { type: 'model/vnd.usdz+zip' });
}

const HINTS = {
  find: 'Point your phone at a table and move it slowly',
  place: 'Tap to put the bag down',
  handle: 'Drag to move. Use two fingers to turn or resize',
};

// Puts `root` (in centimetres) in the room until the person is done.
export async function enterRoom({ renderer, scene, camera, root, overlay, rig }) {
  const session = await navigator.xr.requestSession('immersive-ar', {
    requiredFeatures: ['hit-test'],
    optionalFeatures: ['dom-overlay'],
    domOverlay: { root: overlay },
  });
  const hint = overlay.querySelector('#hint');
  const before = { near: camera.near, far: camera.far, position: camera.position.clone(), quaternion: camera.quaternion.clone() };
  const lamps = [];
  rig.traverse((light) => light.isLight && light.castShadow && lamps.push(light));
  const REAL = 0.01;
  let size = 1;
  let turn = 0;
  let placed = false;
  let found = false;
  let source;

  const say = (key) => {
    if (hint.textContent !== HINTS[key]) hint.textContent = HINTS[key];
  };
  const settle = () => {
    root.scale.setScalar(REAL * size);
    root.rotation.set(0, turn, 0);
  };
  const eye = () => renderer.xr.getCamera();

  // Where a touch meets the height the bag stands at.
  const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0));
  const ray = new THREE.Ray();
  const under = ({ x, y }) => {
    const view = eye().cameras[0] ?? eye();
    ray.origin.setFromMatrixPosition(view.matrixWorld);
    ray.direction
      .set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0.5)
      .applyMatrix4(view.projectionMatrixInverse)
      .applyMatrix4(view.matrixWorld)
      .sub(ray.origin)
      .normalize();
    floor.constant = -root.position.y;
    const spot = ray.intersectPlane(floor, new THREE.Vector3());
    return spot && spot.distanceTo(ray.origin) < 6 ? spot : null;
  };

  const fingers = new Map();
  let grip;
  const hold = () => {
    const [a, b] = [...fingers.values()];
    if (b) grip = { gap: Math.hypot(b.x - a.x, b.y - a.y), angle: Math.atan2(b.y - a.y, b.x - a.x), size, turn };
    else if (a) {
      const spot = under(a);
      grip = spot && { shift: root.position.clone().sub(spot) };
    }
  };
  const stop = new AbortController();
  const on = (type, run) => overlay.addEventListener(type, run, { signal: stop.signal });
  on('pointerdown', (event) => {
    if (event.target.closest('button')) return;
    if (!placed) {
      if (!found) return;
      placed = true;
      say('handle');
      return;
    }
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    hold();
  });
  on('pointermove', (event) => {
    if (!fingers.has(event.pointerId)) return;
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const [a, b] = [...fingers.values()];
    if (b && grip?.gap) {
      size = Math.min(3, Math.max(0.3, (grip.size * Math.hypot(b.x - a.x, b.y - a.y)) / grip.gap));
      turn = grip.turn - (Math.atan2(b.y - a.y, b.x - a.x) - grip.angle);
      settle();
    } else if (grip?.shift) {
      const spot = under(a);
      if (spot) root.position.set(spot.x + grip.shift.x, root.position.y, spot.z + grip.shift.z);
    }
  });
  const release = (event) => fingers.delete(event.pointerId) && hold();
  on('pointerup', release);
  on('pointercancel', release);
  on('click', (event) => {
    const act = event.target.closest('button')?.dataset.ar;
    if (act === 'close') session.end();
    if (act === 'size') {
      size = 1;
      settle();
    }
    if (act === 'move') placed = false;
  });
  // Without it, a tap on the page would also reach the headset or phone as "select".
  on('beforexrselect', (event) => event.preventDefault());

  const ended = new Promise((resolve) => session.addEventListener('end', resolve, { once: true }));
  const restore = () => {
    renderer.setAnimationLoop(null);
    renderer.xr.enabled = false;
    stop.abort();
    source?.cancel();
    overlay.hidden = true;
    root.visible = true;
    root.position.set(0, 0, 0);
    root.rotation.set(0, 0, 0);
    root.scale.setScalar(1);
    for (const lamp of lamps) lamp.castShadow = true;
    camera.near = before.near;
    camera.far = before.far;
    camera.position.copy(before.position);
    camera.quaternion.copy(before.quaternion);
    camera.updateProjectionMatrix();
  };
  try {
    // Shadow maps are set up in centimetres. The drawn floor shadow scales with the bag.
    for (const lamp of lamps) lamp.castShadow = false;
    camera.near = 0.02;
    camera.far = 20;
    camera.updateProjectionMatrix();
    overlay.hidden = false;
    say('find');
    root.visible = false;
    settle();
    renderer.xr.enabled = true;
    renderer.xr.setReferenceSpaceType('local');
    await renderer.xr.setSession(session);
    source = await session.requestHitTestSource({ space: await session.requestReferenceSpace('viewer') });
    const pose = new THREE.Matrix4();
    const up = new THREE.Vector3();
    renderer.setAnimationLoop((_, frame) => {
      if (frame && !placed) {
        const hit = frame.getHitTestResults(source)[0]?.getPose(renderer.xr.getReferenceSpace());
        if (hit) {
          pose.fromArray(hit.transform.matrix);
          up.setFromMatrixColumn(pose, 1);
          // Only flat surfaces: a bag does not stand on a wall.
          if (up.y > 0.8) {
            found = true;
            root.position.setFromMatrixPosition(pose);
            const from = new THREE.Vector3().setFromMatrixPosition(eye().matrixWorld).sub(root.position);
            turn = Math.atan2(from.x, from.z);
            settle();
          }
        }
        root.visible = found;
        say(found ? 'place' : 'find');
      }
      renderer.render(scene, camera);
    });
    await ended;
  } catch (error) {
    await session.end().catch(() => {});
    throw error;
  } finally {
    restore();
  }
}
