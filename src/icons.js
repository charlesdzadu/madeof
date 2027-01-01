import { Box, Camera, Check, Download, Maximize, Minimize, Minus, Pause, Plus, Redo2, Rotate3d, RotateCcw, Shuffle, Undo2, Upload, X } from 'lucide';

const lucide = {
  ar: Box, camera: Camera, check: Check, download: Download, expand: Maximize, shrink: Minimize, minus: Minus, pause: Pause,
  plus: Plus, redo: Redo2, spin: Rotate3d, reset: RotateCcw, shuffle: Shuffle, undo: Undo2, upload: Upload, close: X,
};
const draw = (nodes) => nodes.map(([tag, attributes]) => `<${tag} ${Object.entries(attributes).map(([k, v]) => `${k}="${v}"`).join(' ')}/>`).join('');

// Drawn for this bag.
const own = {
  body: '<path d="M4.5 9h15l-1.3 11.2a1 1 0 0 1-1 .8H6.8a1 1 0 0 1-1-.8Z"/><path d="M8.5 9V7a3.5 3.5 0 0 1 7 0v2" opacity=".45"/>',
  hem: '<path d="M4 7.5h16V12H4z"/><path d="M6 9.75h1.5M10 9.75h1.5M14 9.75h1.5M18 9.75h.2"/><path d="M5 12l1.1 9h11.8L19 12" opacity=".45"/>',
  handles: '<path d="M7 13V8.500a5 5 0 0 1 10 0V13"/><path d="M10 13V8.500a2 2 0 0 1 4 0V13"/><path d="M7 13h3M14 13h3"/><path d="M4.500 16h15l-.6 5H5.100Z" opacity=".45"/>',
  base: '<path d="M4.500 14.500c2.500 1.300 5 1.300 7.500 0s5-1.300 7.500 0l-.7 5.700a1 1 0 0 1-1 .8H6.200a1 1 0 0 1-1-.8Z"/><path d="M5 14 4.500 8h15L19 14M9 8V6.500a3 3 0 0 1 6 0V8" opacity=".45"/>',
  strap: '<path d="M5 13.500C5 6.500 8 3 12 3s7 3.500 7 10.500"/><path d="M8 13.500C8 8.500 9.500 6 12 6s4 2.500 4 7.500"/><path d="M5 13.500h3M16 13.500h3"/><path d="M4.500 16.500h15l-.6 4.500H5.100Z" opacity=".45"/>',
  flap: '<path d="M4.500 5h15v6.500a4 4 0 0 1-4 4h-7a4 4 0 0 1-4-4Z"/><path d="M12 11.500v1.700"/><path d="M4.500 13v6a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-6" opacity=".45"/>',
  pocket: '<rect x="7" y="12" width="10" height="6.500" rx="1.500"/><path d="M7.500 14.300h9"/><path d="M4.500 8a4 4 0 0 1 4-4h7a4 4 0 0 1 4 4v11a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2Z" opacity=".45"/>',
  ends: '<circle cx="16.500" cy="12" r="5"/><path d="M16.500 10v2"/><path d="M16.500 7H7.500a5 5 0 0 0 0 10h9" opacity=".45"/>',
  trim: '<path d="M4 9c0 6.600 3.600 11 8 11s8-4.400 8-11"/><path d="M4 9c1.200 2.800 4.200 4.500 8 4.500S18.800 11.800 20 9" stroke-dasharray="2 2.200"/><path d="M4 9c0-4 3.500-6 8-6s8 2 8 6" opacity=".45"/>',
  inside: '<ellipse cx="12" cy="8" rx="8" ry="3.500"/><path d="M4 8l1.400 11.200c.1 1 3 1.800 6.600 1.800s6.500-.8 6.600-1.800L20 8" opacity=".45"/><path d="M7.500 8.300c1 .8 2.700 1.200 4.500 1.200s3.500-.4 4.500-1.200"/>',
};

export const icon = (name) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.68" stroke-linecap="round" stroke-linejoin="round">${own[name] ?? draw(lucide[name])}</svg>`;
