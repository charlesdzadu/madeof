import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// The studio: renderer, camera moves, and finding which part was tapped.

export const VIEWS = { front: 0, angle: 35, side: 90, back: 180 };
const LEVEL = Math.PI * 0.44;

export function createStage(box) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  box.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;

  const camera = new THREE.PerspectiveCamera(28, 1, 1, 900);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 23, 0);
  controls.enablePan = false;
  controls.minPolarAngle = Math.PI * 0.16;
  controls.maxPolarAngle = Math.PI * 0.5;

  const stage = { renderer, scene, camera, controls, bag: null, onTap: null, onMove: null };
  let base = 100;
  let frame = { tall: 37, wide: 25 };
  let moving = 0;
  let spinning = 0;

  const render = () => {
    if (renderer.xr.isPresenting) return;
    stage.bag?.follow?.(controls.getAzimuthalAngle());
    renderer.render(scene, camera);
  };
  stage.render = render;
  controls.addEventListener('change', render);

  const put = (theta, phi, distance) => {
    camera.position.setFromSphericalCoords(distance, phi, theta).add(controls.target);
    controls.update();
    render();
  };
  const now = () => ({ theta: controls.getAzimuthalAngle(), phi: controls.getPolarAngle(), distance: controls.getDistance() });

  // Resizing changes the distance only. The viewing angle and zoom are kept.
  const fit = () => {
    const { clientWidth: w, clientHeight: h } = box;
    if (!w || !h || renderer.xr.isPresenting) return;
    const { theta, phi, distance } = now();
    const zoom = distance / base;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const half = Math.tan((camera.fov * Math.PI) / 360);
    base = Math.max(frame.tall / half, frame.wide / (half * camera.aspect)) + 6;
    controls.minDistance = base * 0.5;
    controls.maxDistance = base * 1.5;
    put(theta, phi, base * zoom);
  };
  stage.fit = fit;

  // Frames a bag of this size, keeping the viewing angle.
  stage.show = (bag, [x, y, z]) => {
    if (stage.bag) scene.remove(stage.bag.root);
    stage.bag = bag;
    scene.add(bag.root);
    const { theta, phi, distance } = now();
    const zoom = distance / base;
    frame = { tall: y / 2 + 10.5, wide: Math.hypot(x, z * 0.5) / 2 + 5.5 };
    controls.target.set(0, Math.max(8, y / 2 - 3.5), 0);
    put(theta, phi, base * zoom);
    fit();
  };

  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  stage.calm = calm;
  const glide = (goal) => {
    cancelAnimationFrame(moving);
    const from = now();
    const to = { ...from, ...goal };
    to.theta = from.theta + Math.atan2(Math.sin(to.theta - from.theta), Math.cos(to.theta - from.theta));
    const began = performance.now();
    const step = (time) => {
      const t = calm.matches ? 1 : Math.min(1, Math.max(0, (time - began) / 550));
      const k = 1 - (1 - t) ** 3;
      put(from.theta + (to.theta - from.theta) * k, from.phi + (to.phi - from.phi) * k, from.distance + (to.distance - from.distance) * k);
      if (t < 1) moving = requestAnimationFrame(step);
    };
    step(began);
  };

  stage.look = (view) => {
    stage.spin(false);
    glide({ theta: (VIEWS[view] * Math.PI) / 180, phi: LEVEL });
  };
  stage.zoom = (factor) => glide({ distance: Math.min(controls.maxDistance, Math.max(controls.minDistance, controls.getDistance() * factor)) });
  // Looking into the bag needs a higher eye. Leaving the inside comes back down.
  let raised = false;
  stage.peek = (inside) => {
    if (inside && controls.getPolarAngle() > Math.PI * 0.3) {
      raised = true;
      glide({ phi: Math.PI * 0.2 });
    } else if (!inside && raised) {
      raised = false;
      if (controls.getPolarAngle() < Math.PI * 0.3) glide({ phi: LEVEL });
    }
  };
  stage.spin = (on = !spinning) => {
    cancelAnimationFrame(spinning);
    spinning = 0;
    if (on) {
      let last = performance.now();
      const step = (time) => {
        spinning = requestAnimationFrame(step);
        const { theta, phi, distance } = now();
        put(theta + Math.min(50, time - last) * 0.0005, phi, distance);
        last = time;
      };
      spinning = requestAnimationFrame(step);
    }
    stage.onSpin?.(Boolean(on));
  };

  camera.position.setFromSphericalCoords(100, LEVEL, 0.35).add(controls.target);
  controls.update();
  fit();
  new ResizeObserver(fit).observe(box);

  const canvas = renderer.domElement;
  const touches = new Set();
  let start;
  canvas.addEventListener('pointerdown', (event) => {
    cancelAnimationFrame(moving);
    touches.add(event.pointerId);
    start = touches.size === 1 ? { x: event.clientX, y: event.clientY } : null;
  });
  const caster = new THREE.Raycaster();
  canvas.addEventListener('pointerup', (event) => {
    touches.delete(event.pointerId);
    if (!start || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 7 || !stage.bag) return;
    const area = canvas.getBoundingClientRect();
    const spot = new THREE.Vector2(((event.clientX - area.left) / area.width) * 2 - 1, 1 - ((event.clientY - area.top) / area.height) * 2);
    caster.setFromCamera(spot, camera);
    const [hit] = caster.intersectObject(stage.bag.group, true);
    if (hit) stage.onTap?.(hit.object);
  });
  canvas.addEventListener('pointercancel', (event) => touches.delete(event.pointerId));
  controls.addEventListener('start', () => spinning && stage.spin(false));
  return stage;
}
