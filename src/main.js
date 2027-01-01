import * as THREE from 'three';
import { appleFile, applePhone, enterRoom, isApple, webxr } from './ar.js';
import { BAGS } from './bags.js';
import { cameraProblem, drawSquare, openCamera } from './camera.js';
import { createCropper } from './crop.js';
import { copy, createDresser, moveTo, readDesign, SLOTS, startOf, SURFACES, writeDesign } from './design.js';
import { icon } from './icons.js';
import { firstLight, studioLight } from './lighting.js';
import { createTiler } from './pattern.js';
import { checkPrint, diamondPrint, dotPrint, flowerPrint, leafPrint, scallopPrint, stripePrint, terrazzoPrint } from './prints.js';
import { loadBagFile } from './realistic.js';
import { addReveal } from './reveal.js';
import { createStage, VIEWS } from './stage.js';
import { createTote } from './tote.js';
import './style.css';

const $ = (selector) => document.querySelector(selector);
const params = new URLSearchParams(location.search);
const options = $('#options');
const partName = (slot) => BAGS[design.bag].parts[slot][0];

for (const button of document.querySelectorAll('[data-icon]')) button.insertAdjacentHTML('afterbegin', icon(button.dataset.icon));

let toastTimer;
function toast(text, keep = false) {
  clearTimeout(toastTimer);
  $('#toast').textContent = text;
  $('#toast').classList.toggle('show', Boolean(text));
  if (text && !keep) toastTimer = setTimeout(() => $('#toast').classList.remove('show'), 3200);
}

let stage;
try {
  stage = createStage($('#stage'));
} catch (error) {
  $('#stage').textContent = 'This browser cannot show 3D. Try a recent version of Chrome, Safari or Firefox.';
  throw error;
}
const { renderer, render } = stage;

/* Materials */

const library = new Map();
function addMaterial(id, name, canvas, { picture = canvas, place, own = false } = {}) {
  const small = document.createElement('canvas');
  small.width = small.height = 176;
  small.getContext('2d').drawImage(picture, 0, 0, 176, 176);
  library.set(id, { id, name, canvas, place, own, thumb: small.toDataURL('image/jpeg', 0.85) });
}
for (const [id, name, print] of [
  ['flower', 'Flower', flowerPrint], ['scallop', 'Scallop', scallopPrint], ['leaf', 'Leaves', leafPrint], ['terrazzo', 'Terrazzo', terrazzoPrint],
  ['diamond', 'Diamond', diamondPrint], ['check', 'Check', checkPrint], ['stripe', 'Stripe', stripePrint], ['dot', 'Dots', dotPrint],
]) addMaterial(id, name, print());
const builtIn = new Set(library.keys());

const COLORS = [['Canvas', '#e9e0cf'], ['Black', '#232225'], ['Tan', '#a8683a'], ['Cocoa', '#63392e'], ['Terracotta', '#b65d42'], ['Blush', '#dbaaa2'], ['Sage', '#8b9a83'], ['Midnight', '#293850']];

/* The bag */

let bag;
let dresser;
let reveals = {};
const SIMPLE = params.get('bag') === 'a';

function simpleBag() {
  return { ...createTote(), light: firstLight(), simple: true };
}

// Each bag is loaded once, when it is first chosen.
const loading = new Map();
function loadBag(id) {
  if (!loading.has(id)) {
    const load = async () => {
      let made;
      if (SIMPLE && id === 'tote') made = simpleBag();
      else {
        try {
          made = { ...(await loadBagFile(`${import.meta.env.BASE_URL}models/${id}.glb`)), light: studioLight(BAGS[id].foot), simple: false };
        } catch (error) {
          if (id !== 'tote') throw error;
          console.error(error);
          toast('The detailed bag could not load, so this is the simple version.');
          made = simpleBag();
        }
      }
      const root = new THREE.Group();
      const size = new THREE.Box3().setFromObject(made.group).getSize(new THREE.Vector3()).toArray();
      root.add(made.group, made.light.rig);
      const ready = { ...made, id, root, size, follow: made.light.follow };
      ready.dresser = createDresser(ready, renderer.capabilities.getMaxAnisotropy(), ready);
      ready.reveals = ready.simple ? {} : Object.fromEntries(SLOTS.map((slot) => [slot, addReveal(ready.dresser.parts[slot].material)]));
      return ready;
    };
    loading.set(id, load().catch((error) => {
      loading.delete(id); // so it can be tried again
      throw error;
    }));
  }
  return loading.get(id);
}

function putBag(next) {
  cancelAnimationFrame(revealing);
  cancelAnimationFrame(pulsing);
  bag = next;
  ({ dresser, reveals } = next);
  stage.scene.environmentIntensity = next.light.environment;
  stage.show(next, next.size);
}

/* Design, undo and redo */

const linked = () => new URLSearchParams(location.hash.slice(1)).get('d');
const link = linked();
const linkedBag = () => new URLSearchParams(location.hash.slice(1)).get('b') ?? 'tote';
let design = link ? readDesign(link, builtIn, linkedBag()) : startOf(Object.hasOwn(BAGS, params.get('bag') ?? '') ? params.get('bag') : 'tote');
if (builtIn.has(params.get('fabric'))) design.body.material = design.hem.material = params.get('fabric');
let past = [];
let future = [];
let saved = JSON.stringify(design);
let part = 'body';
let revealing = 0;
let pulsing = 0;

// Dresses the given parts. With `flow`, the change spreads from the viewer's side.
function dress(ids, { flow = false, live } = {}) {
  cancelAnimationFrame(revealing);
  for (const { spread } of Object.values(reveals)) spread.value = 1000;
  for (const id of ids) {
    const { material } = dresser.parts[id];
    const reveal = reveals[id];
    if (flow && reveal && material.map) {
      reveal.oldMap.value = material.map;
      reveal.oldPlace.value.copy(material.map.matrix);
      reveal.oldTint.value.copy(material.color);
    }
    dresser.dress(id, design[id], live ?? library.get(design[id].material));
  }
  const active = flow && !stage.calm.matches ? ids.map((id) => reveals[id]).filter(Boolean) : [];
  if (!active.length) return render();
  const turn = stage.controls.getAzimuthalAngle();
  for (const reveal of active) reveal.spreadFrom.value.set(Math.sin(turn) * 15, 20, Math.cos(turn) * 7);
  const began = performance.now();
  const step = (now) => {
    const t = Math.min(1, Math.max(0, (now - began) / 1000));
    for (const { spread } of active) spread.value = t < 1 ? 52 * t * t * (3 - 2 * t) : 1000;
    render();
    if (t < 1) revealing = requestAnimationFrame(step);
  };
  step(began);
}

function changed(before, after) {
  return SLOTS.filter((id) => JSON.stringify(before[id]) !== JSON.stringify(after[id]));
}

// Shows the current design after a step that may also change the bag.
let asked = 0;
async function show(before) {
  const turn = ++asked;
  showPanel();
  if (design.bag === bag.id) {
    dress(before.bag === bag.id ? changed(before, design) : SLOTS, { flow: before.bag === bag.id });
    return;
  }
  const wanted = design.bag;
  const slow = setTimeout(() => toast(`Loading the ${BAGS[wanted].name.toLowerCase()}…`, true), 150);
  document.body.classList.add('swapping');
  try {
    const next = await loadBag(wanted);
    if (turn !== asked) return;
    putBag(next);
    dress(SLOTS);
    toast('');
  } catch (error) {
    console.error(error);
    if (turn !== asked) return;
    design = copy({ ...design, bag: bag.id });
    saved = JSON.stringify(design);
    dress(SLOTS);
    showPanel();
    toast('This bag could not load. Check your connection and try again.');
  } finally {
    clearTimeout(slow);
    if (turn === asked) document.body.classList.remove('swapping');
  }
}

function chooseBag(id) {
  if (id === design.bag) return;
  cancelLive();
  const before = design;
  design = moveTo(design, id);
  commit();
  show(before);
}

function commit() {
  const now = JSON.stringify(design);
  if (now === saved) return;
  past = [...past.slice(-49), saved];
  future = [];
  saved = now;
  showUndo();
}

function travel(from, to) {
  if (!from.length) return;
  cancelLive();
  const before = design;
  to.push(saved);
  saved = from.pop();
  design = JSON.parse(saved);
  showUndo();
  show(before);
}

function showUndo() {
  $('[data-act=undo]').disabled = !past.length;
  $('[data-act=redo]').disabled = !future.length;
}

function change(values, flow = true) {
  cancelLive();
  Object.assign(design[part], values);
  dress([part], { flow });
  commit();
  showPanel();
}

/* Panel */

const range = (key, label, min, max, unit) => {
  const value = design[part][key];
  return `<div class="adjust"><div class="row"><label for="${key}">${label}</label><output id="${key}-value" for="${key}">${value}${unit}</output></div>
    <input type="range" id="${key}" data-key="${key}" data-range="${key}" data-unit="${unit}" min="${min}" max="${max}" step="5" value="${value}" style="--part:${((value - min) / (max - min)) * 100}%" /></div>`;
};

const card = ({ id, name, thumb }) => {
  const on = design[part].material === id;
  return `<button type="button" class="option" data-key="m-${id}" data-material="${id}" aria-pressed="${on}"><span class="swatch" style="background-image:url(${thumb})">${on ? icon('check') : ''}</span>${name}</button>`;
};

function showPanel() {
  const look = design[part];
  const all = [...library.values()];
  const mine = all.filter(({ own }) => own).reverse();
  const bare = look.material === 'plain';
  const color = COLORS.find(([, value]) => value === look.color);
  const custom = bare && !color;
  const light = (value) => new THREE.Color(value).getHSL({}).l > 0.55;
  const focus = document.activeElement?.dataset?.key;

  $('#bagname').textContent = BAGS[design.bag].name;
  $('#models').innerHTML = Object.entries(BAGS).map(([id, { name, short }]) => `<button type="button" data-key="b-${id}" data-bag="${id}" aria-pressed="${id === design.bag}" aria-label="${name}"><img src="${import.meta.env.BASE_URL}models/${id}.webp" alt="" width="96" height="96" draggable="false" />${short}</button>`).join('');
  $('#tabs').innerHTML = Object.entries(BAGS[design.bag].parts).map(([id, [name, drawing]]) => `<button type="button" data-key="p-${id}" data-part="${id}" aria-pressed="${id === part}">${icon(drawing)}${name}</button>`).join('');
  options.innerHTML = `
    <section>
      <h3>Make it from anything<span>${bare ? '' : library.get(look.material).name}</span></h3>
      <div class="sources">
        <button type="button" class="primary" data-key="camera" data-act="camera">${icon('camera')}Use camera</button>
        <button type="button" class="outline" data-key="upload" data-act="upload">${icon('upload')}Add a photo</button>
      </div>
      ${mine.length ? `<div class="cards">${mine.map(card).join('')}</div>` : ''}
    </section>
    <section>
      <h3>Color<span>${bare ? color?.[0] ?? look.color.toUpperCase() : ''}</span></h3>
      <div class="colors">
        ${COLORS.map(([name, value]) => {
          const on = bare && value === look.color;
          return `<button type="button" class="dot" data-key="c-${value}" data-color="${value}" style="--sw:${value};color:${light(value) ? '#252321' : '#fff'}" title="${name}" aria-label="${name}" aria-pressed="${on}">${on ? icon('check') : ''}</button>`;
        }).join('')}
        <label class="dot rainbow" title="Any color" aria-pressed="${custom}">${icon('plus')}<input type="color" data-key="custom" aria-label="Any color" value="${look.color}" /></label>
      </div>
    </section>
    <section>
      <h3>Prints</h3>
      <div class="cards">${all.filter(({ own }) => !own).map(card).join('')}</div>
    </section>
    ${bare ? '' : `<section><h3>Fit</h3>${range('size', 'Pattern size', 25, 300, '%')}${range('turn', 'Turn', -180, 180, '°')}</section>`}
    <section>
      <h3>Surface</h3>
      <div class="choices">${Object.entries(SURFACES).map(([id, { name }]) => `<button type="button" data-key="s-${id}" data-surface="${id}" aria-pressed="${look.surface === id}">${name}</button>`).join('')}</div>
    </section>
    <button type="button" class="reset" data-key="reset" data-act="reset">${icon('reset')}Reset ${partName(part).toLowerCase()}</button>
    <p class="note">Your photos stay on your device. Color and size are approximate.</p>`;
  if (focus) document.querySelector(`[data-key="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
}

function pulse(id) {
  cancelAnimationFrame(pulsing);
  for (const { material } of Object.values(dresser.parts)) material.emissive?.setScalar(0);
  const { material } = dresser.parts[id];
  const began = performance.now();
  const step = (now) => {
    const t = Math.min(1, Math.max(0, (now - began) / 600));
    material.emissive.setScalar(0.16 * Math.sin(Math.PI * t));
    render();
    if (t < 1) pulsing = requestAnimationFrame(step);
    else material.emissive.setScalar(0);
  };
  step(began);
}

function choosePart(id) {
  if (id !== part) cancelLive();
  part = id;
  stage.peek(partName(id) === 'Inside');
  pulse(id);
  showPanel();
}

stage.onTap = (mesh) => {
  const found = SLOTS.find((id) => dresser.parts[id].material === mesh.material);
  if (found) choosePart(found);
  else if (/handle/i.test(mesh.name)) choosePart('handles');
  else if (/hem/i.test(mesh.name)) choosePart('hem');
};
stage.onSpin = (on) => $('[data-act=spin]').setAttribute('aria-pressed', String(on));

$('#models').addEventListener('click', (event) => {
  const id = event.target.closest('button')?.dataset.bag;
  if (id) chooseBag(id);
});
$('#tabs').addEventListener('click', (event) => {
  const id = event.target.closest('button')?.dataset.part;
  if (id) choosePart(id);
});

options.addEventListener('click', (event) => {
  const { material, color, surface } = event.target.closest('button')?.dataset ?? {};
  if (material) change({ material });
  // Choosing the same color again is still a way back from a photo.
  if (color) change({ material: 'plain', color });
  if (surface) change({ surface }, false);
});
options.addEventListener('input', ({ target }) => {
  const key = target.dataset.range;
  if (key) {
    design[part][key] = Number(target.value);
    $(`#${key}-value`).textContent = `${target.value}${target.dataset.unit}`;
    target.style.setProperty('--part', `${((target.value - target.min) / (target.max - target.min)) * 100}%`);
    dress([part]);
  } else if (target.type === 'color') {
    cancelLive();
    Object.assign(design[part], { material: 'plain', color: target.value });
    dress([part]);
  }
});
options.addEventListener('change', ({ target }) => {
  commit();
  if (target.type === 'color') showPanel();
});

/* Camera and photos */

let uploads = 0;
// Keeps one framed square as a material whose edges meet.
function keepMaterial(draw) {
  const tiler = createTiler(1024);
  const place = tiler.make(draw, { precise: true });
  uploads += 1;
  const id = `own-${uploads}`;
  addMaterial(id, `Yours ${uploads}`, tiler.canvas, { picture: tiler.full, place, own: true });
  change({ material: id });
  toast(`${partName(part)}: made of your ${uploads > 1 ? 'new ' : ''}material.`);
}

const video = $('#finder video');
const liveTiler = createTiler(512);
const liveTexture = new THREE.CanvasTexture(liveTiler.canvas);
liveTexture.colorSpace = THREE.SRGBColorSpace;
liveTexture.wrapS = liveTexture.wrapT = THREE.RepeatWrapping;
let live;
let opening = false;

function closeLive() {
  cancelAnimationFrame(live.frame);
  live.close();
  live = undefined;
  document.body.classList.remove('live');
  toast('');
}

function cancelLive() {
  if (!live) return;
  closeLive();
  dress([part], { flow: true });
}

async function startLive() {
  if (live || opening) return;
  opening = true;
  toast('Starting the camera…', true);
  let opened;
  try {
    opened = await openCamera(video);
  } catch (error) {
    toast(cameraProblem(error));
    return;
  } finally {
    opening = false;
  }
  live = opened;
  live.track.addEventListener('ended', cancelLive);
  liveTiler.reset();
  $('#finderpart').textContent = partName(part);
  document.body.classList.add('live');
  toast('Fill the small square with any material.');
  let searched = 0;
  let drawn = -1;
  let first = true;
  const frame = (now) => {
    live.frame = requestAnimationFrame(frame);
    if (video.readyState < 2 || video.currentTime === drawn) return;
    drawn = video.currentTime;
    const search = now - searched > 350;
    if (search) searched = now;
    const place = liveTiler.make((ctx, size) => drawSquare(video, ctx, size), { search });
    liveTexture.needsUpdate = true;
    const picture = { id: 'live', texture: liveTexture, place };
    if (first) dress([part], { flow: true, live: picture });
    else {
      dresser.dress(part, design[part], picture);
      render();
    }
    first = false;
  };
  live.frame = requestAnimationFrame(frame);
}

function keepLive() {
  if (!live || video.readyState < 2) return;
  const still = document.createElement('canvas');
  still.width = still.height = 1024;
  drawSquare(video, still.getContext('2d'), 1024);
  closeLive();
  keepMaterial((ctx, size) => ctx.drawImage(still, 0, 0, size, size));
}
document.addEventListener('visibilitychange', () => document.hidden && cancelLive());

const crop = createCropper($('#crop'));
$('#photo').addEventListener('change', async ({ target }) => {
  const [file] = target.files;
  target.value = '';
  if (!file) return;
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    toast('This photo could not be opened. Try a JPG or PNG.');
    return;
  }
  const patch = await crop(bitmap);
  bitmap.close();
  if (patch) keepMaterial((ctx, size) => ctx.drawImage(patch, 0, 0, size, size));
});

/* Pictures */

function snapshot() {
  render();
  const { domElement } = renderer;
  const canvas = document.createElement('canvas');
  const [w, h] = [(canvas.width = domElement.width), (canvas.height = domElement.height)];
  const ctx = canvas.getContext('2d');
  const wall = ctx.createRadialGradient(w / 2, h * 0.44, 0, w / 2, h * 0.44, Math.hypot(w, h) * 0.6);
  wall.addColorStop(0, '#fafaf9');
  wall.addColorStop(1, '#f0efec');
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(domElement, 0, 0);
  return canvas;
}

function savePicture() {
  const canvas = snapshot();
  const ctx = canvas.getContext('2d');
  ctx.font = `${Math.round(canvas.width * 0.022)}px Georgia, serif`;
  ctx.fillStyle = '#756f6a';
  ctx.textAlign = 'center';
  ctx.fillText('madeof.dzadu.dev', canvas.width / 2, canvas.height * 0.965);
  canvas.toBlob(async (blob) => {
    const file = new File([blob], 'made-of.png', { type: 'image/png' });
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] }).catch(() => {});
      return;
    }
    const anchor = document.createElement('a');
    anchor.href = URL.createObjectURL(blob);
    anchor.download = file.name;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(anchor.href), 10_000);
  });
}

/* In the room */

const room = $('#room');
let roomFile;
let canWebXR = false;
webxr().then((yes) => (canWebXR = yes));

const roomDialog = (title, body) => {
  room.innerHTML = `<div class="row"><h2 id="room-title">${title}</h2><button type="button" class="x" data-act="closeroom" aria-label="Close">${icon('close')}</button></div>${body}`;
  if (!room.open) room.showModal();
};
room.addEventListener('close', () => {
  if (roomFile) URL.revokeObjectURL(roomFile);
  roomFile = undefined;
});

async function showInRoom() {
  cancelLive();
  stage.spin(false);
  if (canWebXR) {
    try {
      const { root, light } = bag;
      await enterRoom({ renderer, scene: stage.scene, camera: stage.camera, root, rig: light.rig, overlay: $('#overlay') });
    } catch (error) {
      console.error(error);
      toast('The camera view could not start. Check that camera access is allowed.');
    }
    stage.fit();
    return;
  }
  if (applePhone()) {
    roomDialog('Place it in your room', `<p>Point your phone at a table. Drag to move the bag, use two fingers to turn or resize it.</p><div class="pic"><img src="${snapshot().toDataURL('image/jpeg', 0.9)}" alt="Your bag" /></div><button type="button" class="primary" disabled>Preparing your bag…</button>`);
    await new Promise((resolve) => setTimeout(resolve, 60)); // lets the message appear first
    try {
      const url = URL.createObjectURL(await appleFile(bag, dresser, design));
      if (!room.open) return URL.revokeObjectURL(url);
      roomFile = url;
      // Safari opens its viewer only from a link whose first child is an image.
      const anchor = document.createElement('a');
      anchor.rel = 'ar';
      anchor.href = url;
      anchor.download = 'made-of.usdz'; // Chrome on iPhone knows the file by this name
      anchor.append(room.querySelector('img'));
      room.querySelector('.pic').append(anchor);
      const button = room.querySelector('.primary');
      button.disabled = false;
      button.innerHTML = `${icon('ar')}Open the camera`;
      button.addEventListener('click', () => anchor.click());
    } catch (error) {
      console.error(error);
      room.close();
      toast('The bag could not be prepared. Try again.');
    }
    return;
  }
  const phone = matchMedia('(pointer: coarse)').matches;
  const shared = copy(design);
  const personal = SLOTS.some((id) => library.get(design[id].material)?.own);
  for (const id of SLOTS) if (library.get(shared[id].material)?.own) shared[id] = copy(BAGS[design.bag].start[id]);
  const url = `${location.origin}/#b=${design.bag}&d=${writeDesign(shared)}`;
  if (phone) {
    const app = isApple() ? 'Safari' : 'Chrome';
    roomDialog(`Open it in ${app}`, `<p>${isApple() ? 'This app' : 'This browser or phone'} can’t place the bag in your room. Copy the link, then paste it in ${app}.</p><button type="button" class="primary" data-act="copylink">Copy the link</button>`);
    room.dataset.link = url;
    return;
  }
  const { default: qrcode } = await import('qrcode-generator');
  const qr = qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  roomDialog('Scan it with your phone', `<p>Your bag opens on your phone. Then tap “In your room” and point at a table.${personal ? ' Your own photos stay on this device, so add them again there.' : ''}</p><div class="qr">${qr.createSvgTag({ scalable: true, margin: 0 })}</div>`);
}

/* Buttons */

const pick = (list) => list[Math.floor(Math.random() * list.length)];
function shuffle() {
  cancelLive();
  const before = copy(design);
  const prints = [...library.keys()];
  const [, accent] = pick(COLORS);
  Object.assign(design.body, { material: pick(prints.filter((id) => id !== before.body.material)), turn: 0, size: pick([75, 100, 130]), surface: 'cloth' });
  const { hem, inside } = BAGS[design.bag].start;
  Object.assign(design.hem, hem.surface === 'cloth' && Math.random() < 0.5 ? { ...design.body } : { material: 'plain', color: accent, surface: hem.surface });
  Object.assign(design.handles, { material: 'plain', color: pick(['#a8683a', '#232225', '#63392e', accent]), surface: 'leather' });
  Object.assign(design.inside, { material: 'plain', color: pick([accent, pick(COLORS)[1]]), surface: inside.surface });
  dress(changed(before, design), { flow: true });
  commit();
  showPanel();
}

const acts = {
  undo: () => travel(past, future),
  redo: () => travel(future, past),
  ar: showInRoom,
  picture: savePicture,
  spin: () => stage.spin(),
  zoomin: () => stage.zoom(0.82),
  zoomout: () => stage.zoom(1.22),
  shuffle,
  camera: startLive,
  keep: keepLive,
  stop: cancelLive,
  upload: () => $('#photo').click(),
  reset: () => change(copy(BAGS[design.bag].start[part])),
  closeroom: () => room.close(),
  copylink: () => navigator.clipboard.writeText(room.dataset.link).then(() => toast('Link copied.'), () => toast(room.dataset.link)),
  expand() {
    const big = $('#stage').classList.toggle('big');
    const button = $('[data-act=expand]');
    button.innerHTML = icon(big ? 'shrink' : 'expand');
    button.title = big ? 'Shrink the view' : 'Expand the view';
  },
};
document.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (button?.dataset.act) acts[button.dataset.act]?.();
  if (button?.dataset.view) stage.look(button.dataset.view);
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && $('#stage').classList.contains('big')) acts.expand();
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z' && !document.querySelector('dialog[open]')) {
    event.preventDefault();
    acts[event.shiftKey ? 'redo' : 'undo']();
  }
});

addEventListener('hashchange', () => {
  const text = linked();
  if (!text || !dresser) return;
  cancelLive();
  const before = design;
  design = readDesign(text, builtIn, linkedBag());
  commit();
  show(before);
});

/* Start */

toast('Loading the bag…', true);
showPanel();
// Visible at once, usable when the bag is there.
const waiting = [$('#panel'), $('.actions'), $('.tools'), $('#viewbar')];
for (const area of waiting) area.inert = true;
let first;
try {
  first = await loadBag(design.bag);
} catch (error) {
  console.error(error);
  design = moveTo(design, 'tote');
  saved = JSON.stringify(design);
  first = await loadBag('tote');
}
putBag(first);
dress(SLOTS);
for (const area of waiting) area.inert = false;
if (params.get('view') in VIEWS) stage.look(params.get('view'));
render();
showPanel();
if (!bag.simple || SIMPLE) toast('Tap a part of the bag to change it.');

if (import.meta.env.DEV) window.demo = { THREE, stage, library, now: () => ({ bag, dresser, reveals, design }), chooseBag, appleFile: () => appleFile(bag, dresser, design) };
