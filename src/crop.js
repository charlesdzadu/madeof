// Square crop with drag, zoom and straighten. The photo never leaves the browser.

const OUTPUT = 1024;

export function createCropper(dialog) {
  const canvas = dialog.querySelector('canvas');
  const zoom = dialog.querySelector('[name=zoom]');
  const angle = dialog.querySelector('[name=angle]');
  let image;
  let centre;
  let finish;

  const view = () => {
    const theta = (Number(angle.value) * Math.PI) / 180;
    const spread = Math.abs(Math.cos(theta)) + Math.abs(Math.sin(theta));
    // Side of the crop square in photo pixels. At zoom 1 it always fits inside the photo.
    const side = Math.min(image.width, image.height) / spread / Number(zoom.value);
    return { theta, side, reach: (side * spread) / 2 };
  };

  const clamp = () => {
    const { reach } = view();
    centre.x = Math.min(image.width - reach, Math.max(reach, centre.x));
    centre.y = Math.min(image.height - reach, Math.max(reach, centre.y));
  };

  const paint = (target) => {
    const { theta, side } = view();
    const ctx = target.getContext('2d');
    const scale = target.width / side;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, target.width, target.height);
    ctx.translate(target.width / 2, target.height / 2);
    ctx.rotate(theta);
    ctx.scale(scale, scale);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, -centre.x, -centre.y);
  };

  const update = () => {
    clamp();
    paint(canvas);
    for (const slider of [zoom, angle]) {
      const part = (slider.value - slider.min) / (slider.max - slider.min);
      slider.style.setProperty('--part', `${part * 100}%`);
    }
  };

  const move = (dx, dy) => {
    const { theta, side } = view();
    const k = side / canvas.clientWidth;
    centre.x -= (dx * Math.cos(theta) + dy * Math.sin(theta)) * k;
    centre.y -= (-dx * Math.sin(theta) + dy * Math.cos(theta)) * k;
    update();
  };

  zoom.addEventListener('input', update);
  angle.addEventListener('input', update);
  let last;
  canvas.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary) return;
    canvas.setPointerCapture(event.pointerId);
    last = event;
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!event.isPrimary || !canvas.hasPointerCapture(event.pointerId)) return;
    move(event.clientX - last.clientX, event.clientY - last.clientY);
    last = event;
  });
  canvas.addEventListener('keydown', (event) => {
    const step = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[event.key];
    if (!step) return;
    event.preventDefault();
    move(...step);
  });
  dialog.addEventListener('close', () => {
    if (dialog.returnValue !== 'apply') return finish(null);
    const output = document.createElement('canvas');
    output.width = output.height = OUTPUT;
    paint(output);
    finish(output);
  });

  return (bitmap) => {
    image = bitmap;
    centre = { x: image.width / 2, y: image.height / 2 };
    zoom.value = 1;
    angle.value = 0;
    dialog.returnValue = '';
    dialog.showModal();
    update();
    return new Promise((resolve) => (finish = resolve));
  };
}
