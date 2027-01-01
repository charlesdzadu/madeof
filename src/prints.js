// Our own invented prints, not copies of real designs. Every one repeats cleanly.

const SIZE = 1024;

function tile(draw) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  draw(canvas.getContext('2d'));
  return canvas;
}

function petal(ctx, x, y, length, width, angle, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, -length * 0.16);
  ctx.bezierCurveTo(width, -length * 0.45, width, -length * 0.85, 0, -length);
  ctx.bezierCurveTo(-width, -length * 0.85, -width, -length * 0.45, 0, -length * 0.16);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = length * 0.035;
  ctx.strokeStyle = '#c98a1e';
  ctx.stroke();
  ctx.restore();
}

function flower(ctx, x, y, radius, accent) {
  for (let i = 0; i < 8; i++) {
    const color = accent && i === 1 ? '#f26a12' : '#232a5c';
    petal(ctx, x, y, radius, radius * 0.36, (i * Math.PI) / 4, color);
  }
  ctx.beginPath();
  ctx.arc(x, y, radius * 0.1, 0, Math.PI * 2);
  ctx.fillStyle = '#232a5c';
  ctx.fill();
}

export const flowerPrint = () =>
  tile((ctx) => {
    ctx.fillStyle = '#c98a1e';
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.fillStyle = '#f5e3b5';
    const step = SIZE / 16;
    for (let i = 0; i < 16; i++) {
      for (let j = 0; j < 16; j++) {
        ctx.beginPath();
        ctx.arc((i + (j % 2 ? 0.75 : 0.25)) * step, (j + 0.5) * step, 10, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    for (const x of [0, SIZE]) for (const y of [0, SIZE]) flower(ctx, x, y, 190, false);
    flower(ctx, SIZE / 2, SIZE / 2, 400, true);
  });

export const diamondPrint = () =>
  tile((ctx) => {
    ctx.fillStyle = '#0d6b63';
    ctx.fillRect(0, 0, SIZE, SIZE);
    const stripes = [[0, 40, '#f0e6cf'], [40, 40, '#b5202f'], [SIZE - 40, 40, '#f0e6cf']];
    for (const [x, w, color] of stripes) {
      ctx.fillStyle = color;
      ctx.fillRect(x, 0, w, SIZE);
    }
    const c = SIZE / 2 + 20;
    const diamond = (r, color) => {
      ctx.beginPath();
      ctx.moveTo(c, SIZE / 2 - r * 1.2);
      ctx.lineTo(c + r, SIZE / 2);
      ctx.lineTo(c, SIZE / 2 + r * 1.2);
      ctx.lineTo(c - r, SIZE / 2);
      ctx.fillStyle = color;
      ctx.fill();
    };
    diamond(380, '#f0e6cf');
    diamond(310, '#b5202f');
    diamond(220, '#f0e6cf');
    diamond(140, '#0d6b63');
    ctx.fillStyle = '#f2b51d';
    ctx.beginPath();
    ctx.arc(c + 235, 170, 62, 0, Math.PI * 2);
    ctx.fill();
  });

// Draws a shape again across the edges, so the tile joins itself.
function wrapped(x, y, reach, draw) {
  for (const dx of [-SIZE, 0, SIZE]) {
    for (const dy of [-SIZE, 0, SIZE]) {
      const [cx, cy] = [x + dx, y + dy];
      if (cx > -reach && cx < SIZE + reach && cy > -reach && cy < SIZE + reach) draw(cx, cy);
    }
  }
}

const fill = (ctx, color) => {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, SIZE, SIZE);
};

export const scallopPrint = () =>
  tile((ctx) => {
    fill(ctx, '#f1e4d3');
    const r = SIZE / 8;
    for (let row = -1; row <= 17; row++) {
      for (let col = -1; col <= 5; col++) {
        const [x, y] = [col * 2 * r + (row % 2 ? r : 0), (row * r) / 2 + r / 2];
        [['#b65d42', 1], ['#f1e4d3', 0.82], ['#d98f6c', 0.64], ['#f1e4d3', 0.42], ['#792d3c', 0.24]].forEach(([color, k]) => {
          ctx.beginPath();
          ctx.arc(x, y + r / 2, r * k, 0, Math.PI * 2);
          ctx.fillStyle = color;
          ctx.fill();
        });
      }
    }
  });

export const checkPrint = () =>
  tile((ctx) => {
    fill(ctx, '#f4efe4');
    const step = SIZE / 8;
    ctx.fillStyle = 'rgb(58 84 63 / 0.55)';
    for (let i = 0; i < 8; i += 2) {
      ctx.fillRect(i * step, 0, step, SIZE);
      ctx.fillRect(0, i * step, SIZE, step);
    }
    ctx.fillStyle = 'rgb(200 92 54 / 0.8)';
    for (let i = 1; i < 8; i += 2) {
      ctx.fillRect((i + 0.45) * step, 0, step * 0.1, SIZE);
      ctx.fillRect(0, (i + 0.45) * step, SIZE, step * 0.1);
    }
  });

export const stripePrint = () =>
  tile((ctx) => {
    fill(ctx, '#f2eadb');
    const unit = SIZE / 32;
    for (const [at, width, color] of [[1, 5, '#293850'], [7, 1, '#c98a1e'], [10, 1, '#293850'], [13, 1, '#293850'], [17, 5, '#293850'], [23, 1, '#c98a1e'], [26, 3, '#b65d42']]) {
      ctx.fillStyle = color;
      ctx.fillRect(at * unit, 0, width * unit, SIZE);
    }
  });

export const terrazzoPrint = () =>
  tile((ctx) => {
    fill(ctx, '#ece6db');
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const colors = ['#b65d42', '#293850', '#8b9a83', '#dbaaa2', '#63392e', '#c9a25e'];
    for (let i = 0; i < 190; i++) {
      const [x, y, size, turn] = [random() * SIZE, random() * SIZE, 12 + random() ** 2 * 46, random() * 6];
      const corners = Array.from({ length: 5 }, (_, k) => [turn + (k * Math.PI * 2) / 5 + random() * 0.7, size * (0.6 + random() * 0.5)]);
      ctx.fillStyle = colors[i % colors.length];
      wrapped(x, y, 70, (cx, cy) => {
        ctx.beginPath();
        for (const [angle, far] of corners) ctx.lineTo(cx + Math.cos(angle) * far, cy + Math.sin(angle) * far);
        ctx.fill();
      });
    }
  });

export const leafPrint = () =>
  tile((ctx) => {
    fill(ctx, '#20382f');
    const leaf = (x, y, length, angle, color) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(0, length / 2);
      ctx.bezierCurveTo(length * 0.38, length * 0.1, length * 0.24, -length * 0.3, 0, -length / 2);
      ctx.bezierCurveTo(-length * 0.24, -length * 0.3, -length * 0.38, length * 0.1, 0, length / 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = '#20382f';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, length / 2);
      ctx.lineTo(0, -length * 0.38);
      for (const t of [-0.18, 0, 0.18]) {
        ctx.moveTo(0, length * (t + 0.1));
        ctx.lineTo(length * 0.16, length * (t - 0.05));
        ctx.moveTo(0, length * (t + 0.1));
        ctx.lineTo(-length * 0.16, length * (t - 0.05));
      }
      ctx.stroke();
      ctx.restore();
    };
    const colors = ['#8b9a83', '#d8c9a3', '#5f8a6b', '#c98a1e'];
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        const [x, y] = [(i + (j % 2 ? 0.75 : 0.25)) * (SIZE / 4), (j + 0.5) * (SIZE / 4)];
        wrapped(x, y, 200, (cx, cy) => leaf(cx, cy, 262, ((i * 3 + j * 5) % 8) * 0.785, colors[(i + j * 3) % 4]));
      }
    }
  });

export const dotPrint = () =>
  tile((ctx) => {
    fill(ctx, '#792d3c');
    for (let i = 0; i < 8; i++) {
      for (let j = 0; j < 8; j++) {
        ctx.beginPath();
        ctx.arc((i + (j % 2 ? 0.75 : 0.25)) * (SIZE / 8), (j + 0.5) * (SIZE / 8), (i + j) % 2 ? 20 : 36, 0, Math.PI * 2);
        ctx.fillStyle = (i + j) % 2 ? '#f1e4d3' : '#dbaaa2';
        ctx.fill();
      }
    }
  });
