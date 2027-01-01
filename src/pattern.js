// Finds where a fabric pattern repeats, then cuts a tile whose edges meet.

const BAND = 0.1; // share of the photo blended across each joint

export const bandOf = (n) => Math.round(n * BAND);

// How badly the fabric differs from itself when moved by `p` pixels.
function mismatch(gray, n, p, vertical) {
  // Compare everything that overlaps: a blank joint alone would fit anywhere.
  const band = n - p;
  const [along, across] = vertical ? [n, 1] : [1, n];
  let sum = 0;
  for (let i = 0; i < band; i++) {
    for (let j = 0; j < n; j++) {
      const k = i * along + j * across;
      sum += Math.abs(gray[k] - gray[k + p * along]);
    }
  }
  return sum / (band * n);
}

function soften(gray, n, radius) {
  let from = gray;
  for (const step of [1, n, 1, n]) {
    const to = new Float32Array(n * n);
    const line = step === 1 ? n : 1;
    for (let j = 0; j < n; j++) {
      let sum = 0;
      const at = (i) => from[j * line + Math.min(n - 1, Math.max(0, i)) * step];
      for (let i = -radius; i <= radius; i++) sum += at(i);
      for (let i = 0; i < n; i++) {
        to[j * line + i * step] = sum / (radius * 2 + 1);
        sum += at(i + radius + 1) - at(i - radius);
      }
    }
    from = to;
  }
  return from;
}

// Fine texture and uneven light both hide the repeat, so they are removed first.
function motifsOf(gray, n) {
  const shapes = soften(gray, n, Math.round(n / 80));
  const light = soften(gray, n, Math.round(n / 7));
  return shapes.map((value, i) => value - light[i]);
}

// `near` refines an earlier answer. `keep` is the length used for the last live
// frame: it only changes for a clearly better one, so the print does not jump.
function findLength(gray, n, vertical, { near, reach = 0, keep } = {}) {
  const limit = n - bandOf(n);
  const from = Math.max(Math.round(n * 0.35), near ? near - reach : 0);
  const to = Math.min(limit, near ? near + reach : limit);
  const costs = [];
  for (let p = from; p <= to; p++) costs.push(mismatch(gray, n, p, vertical));
  const best = Math.min(...costs);
  if (keep >= from && keep <= to && costs[keep - from] <= best * 1.35 + 2) return keep;
  if (near) return from + costs.indexOf(best);
  // A true repeat is a dip: better than every length close to it. An end of the
  // range is never one, since the real dip may lie just beyond it.
  const close = Math.round(n * 0.04);
  const dips = costs
    .map((cost, i) => ({ cost, p: from + i }))
    .filter(({ cost, p }) => p > from && p < to && costs.slice(Math.max(0, p - from - close), p - from + close + 1).every((c) => c >= cost));
  // Several repeats can fit. Use the longest good one, to show more of the fabric.
  const deepest = Math.min(...dips.map((dip) => dip.cost));
  const typical = [...costs].sort((x, y) => x - y)[costs.length >> 1];
  if (deepest < typical * 0.75) return dips.findLast((dip) => dip.cost <= deepest * 1.35 + 1).p;
  // No repeat in view, such as one large motif. Keep nearly all of the photo.
  const long = costs.slice(Math.round(n * 0.8) - from);
  return to - long.length + 1 + long.indexOf(Math.min(...long));
}

export function findRepeat(gray, n, { near, reach, keep } = {}) {
  const image = near ? gray : motifsOf(gray, n);
  const axis = (key, vertical) =>
    findLength(image, n, vertical, { near: near?.[key], reach, keep: keep?.[key] });
  return { w: axis('w', false), h: axis('h', true) };
}

function sheet(w, h, options) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d', options) };
}

export function createTiler(size) {
  const SMALL = 256;
  const small = sheet(SMALL, SMALL, { willReadFrequently: true });
  const full = sheet(size, size, { willReadFrequently: true });
  const row = sheet(size, size);
  const closed = sheet(size, size);
  const strip = sheet(size, size);
  const tile = sheet(size, size);

  const grayOf = ({ ctx }, n) => {
    const { data } = ctx.getImageData(0, 0, n, n);
    const gray = new Float32Array(n * n);
    for (let i = 0; i < gray.length; i++) gray[i] = data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11;
    return gray;
  };

  // Draws `source` from `start`, with the far side faded over the first band.
  const join = (target, source, start, length, vertical) => {
    const band = bandOf(size);
    const shift = (d) => (vertical ? [0, -d] : [-d, 0]);
    target.ctx.clearRect(0, 0, size, size);
    target.ctx.drawImage(source.canvas, ...shift(start));
    const { ctx } = strip;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(source.canvas, ...shift(start + length));
    const fade = vertical ? ctx.createLinearGradient(0, 0, 0, band) : ctx.createLinearGradient(0, 0, band, 0);
    fade.addColorStop(0, '#000');
    fade.addColorStop(1, 'transparent');
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, size, size);
    target.ctx.drawImage(strip.canvas, 0, 0);
  };

  let last;
  return {
    canvas: tile.canvas,
    full: full.canvas,
    reset: () => (last = undefined),
    // `draw(ctx, size)` paints the square photo. Returns how to place the tile
    // so the pattern stays where the person framed it.
    make(draw, { search = true, precise = false } = {}) {
      draw(full.ctx, size);
      if (search || !last) {
        small.ctx.drawImage(full.canvas, 0, 0, SMALL, SMALL);
        last = findRepeat(grayOf(small, SMALL), SMALL, { keep: last });
      }
      const k = size / SMALL;
      let found = { w: Math.round(last.w * k), h: Math.round(last.h * k) };
      if (precise) found = findRepeat(grayOf(full, size), size, { near: found, reach: Math.ceil(k) + 1 });
      const band = bandOf(size);
      const w = Math.min(found.w, size - band);
      const h = Math.min(found.h, size - band);
      const x = (size - w - band) >> 1;
      const y = (size - h - band) >> 1;
      join(row, full, x, w, false);
      // `row` is now w wide. Joining it again closes the top and bottom.
      join(closed, row, y, h, true);
      tile.ctx.drawImage(closed.canvas, 0, 0, w, h, 0, 0, size, size);
      return { repeat: [size / w, size / h], offset: [-x / w, 1 - (size - y) / h] };
    },
  };
}
