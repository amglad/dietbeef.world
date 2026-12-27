// BEEFKART. The homepage (index.html, id="beefkart") loads this the first time
// someone opens the game, and calls open() and close() as they come and go.
//
// How the picture is made: the farm is one big flat painting seen from above. For
// every row of the screen below the horizon we work out how far away that strip of
// ground is, and copy the matching line out of the painting, shrunk to fit. That's
// the 1992 trick known as "Mode 7". Karts, trees and barns are flat pictures
// standing on it, drawn bigger or smaller by distance.
import { RACERS, SPRITES } from './sprites.js';

// ---- Things to play with ----
const TOP_SPEED = 300;     // farm units per second (the farm is 2048 across)
const PICKUP = 210;        // how hard a kart accelerates
const GRASS = 0.5;         // top speed on grass, compared to dirt
const TURNING = 2.05;      // how sharply karts steer
const ROAD = 58;           // half the width of the track
const CPU_SKILL = [0.965, 0.95, 0.985, 0.94, 0.975, 0.93, 0.955]; // CPU top speeds compared to yours
// The track: points along its middle, joined by a smooth curve. The race starts
// on the left side, going up.
const COURSE = [
  [290, 1240], [290, 900], [290, 560], [410, 310], [680, 230], [890, 370], [970, 600], [1150, 690], [1310, 540],
  [1400, 310], [1630, 230], [1810, 410], [1790, 700], [1590, 900], [1530, 1120], [1730, 1320], [1780, 1590],
  [1560, 1800], [1290, 1730], [1130, 1500], [900, 1400], [710, 1540], [600, 1750], [410, 1800], [290, 1600],
];
const SIZE = 2048;         // the farm's width and height
const EDGE = 60;           // how far the outer fence is from the farm's edge

// ---- The camera ----
const LENS = 200;          // bigger = more zoomed in
const EYE = 34;            // height above the ground
const BEHIND = 70;         // distance behind your kart
const KART = 0.35;         // farm units per kart pixel (LENS / BEHIND * KART = 1: your kart is drawn pixel for pixel)
const AROUND = Math.round(LENS * Math.PI * 2); // width of the scenery on the horizon, once around

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const turnTo = (a) => a - TAU * Math.round(a / TAU); // the same angle, between half a turn left and right
const randomFrom = (seed) => () => { // the same "random" numbers every time
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const newCanvas = (w, h) => {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  return [canvas, canvas.getContext('2d')];
};

// ---- The track as a list of evenly spaced points ----
const path = (() => {
  const fine = [], n = COURSE.length;
  for (let k = 0; k < n; k++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map((j) => COURSE[(k + j + n) % n]);
    for (let s = 0; s < 60; s++) {
      const t = s / 60;
      fine.push([0, 1].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3)));
    }
  }
  const step = 8, out = [];
  let left = 0;
  for (let k = 0; k < fine.length; k++) {
    const [ax, ay] = fine[k], [bx, by] = fine[(k + 1) % fine.length], long = Math.hypot(bx - ax, by - ay);
    for (; left < long; left += step) out.push({ x: ax + (bx - ax) * left / long, y: ay + (by - ay) * left / long });
    left -= long;
  }
  const at = (k) => out[(k + out.length) % out.length];
  out.forEach((p, k) => { p.angle = Math.atan2(at(k + 1).y - at(k - 1).y, at(k + 1).x - at(k - 1).x); });
  out.forEach((p, k) => { p.bend = turnTo(at(k + 6).angle - at(k - 6).angle) / (12 * step); }); // how tight, plus = right
  return out;
})();
const N = path.length, STEP = 8;
const pathAt = (k) => path[((Math.round(k) % N) + N) % N];
// The nearest track point to every 4x4 patch of farm (-1 = far from the track)
const CELLS = SIZE / 4;
const nearest = new Int16Array(CELLS * CELLS).fill(-1);
{
  const best = new Float32Array(CELLS * CELLS).fill(1e9), reach = 30;
  path.forEach((p, k) => {
    const cx = Math.floor(p.x / 4), cy = Math.floor(p.y / 4);
    for (let y = Math.max(0, cy - reach); y <= Math.min(CELLS - 1, cy + reach); y++) for (let x = Math.max(0, cx - reach); x <= Math.min(CELLS - 1, cx + reach); x++) {
      const d = (x * 4 + 2 - p.x) ** 2 + (y * 4 + 2 - p.y) ** 2;
      if (d < best[y * CELLS + x]) { best[y * CELLS + x] = d; nearest[y * CELLS + x] = k; }
    }
  });
}
// How far a spot is from the middle of the track: plus = right of it
const offTrack = (x, y) => {
  if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return 999;
  const k = nearest[(y >> 2) * CELLS + (x >> 2)];
  if (k < 0) return 999;
  const p = path[k];
  return -(x - p.x) * Math.sin(p.angle) + (y - p.y) * Math.cos(p.angle);
};

// ---- What stands where ----
const POND = { x: 1080, y: 1190, r: 84 };
const things = [];   // pictures standing on the ground
const solids = [];   // round things karts bounce off
const fences = [];   // fence pieces, post to post
const pens = [];     // fenced rectangles karts can't enter
const place = (name, x, y, { scale = 1, angle = 0, solid = 0 } = {}) => {
  const thing = { name, x, y, scale, angle };
  things.push(thing);
  if (solid) solids.push({ x, y, r: solid });
  return thing;
};
const fence = (points) => {
  for (let k = 1; k < points.length; k++) {
    const [ax, ay] = points[k - 1], [bx, by] = points[k], n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 34));
    for (let j = 0; j < n; j++) fences.push([ax + (bx - ax) * j / n, ay + (by - ay) * j / n, ax + (bx - ax) * (j + 1) / n, ay + (by - ay) * (j + 1) / n]);
  }
};
const pen = (x1, y1, x2, y2) => { pens.push([x1, y1, x2, y2]); fence([[x1, y1], [x2, y1], [x2, y2], [x1, y2], [x1, y1]]); };
const FIELDS = [ // painted on the ground: ploughed soil, or rows of crops
  { x1: 470, y1: 480, x2: 760, y2: 700, kind: 'crop' }, { x1: 1060, y1: 90, x2: 1240, y2: 420, kind: 'crop' },
  { x1: 1860, y1: 800, x2: 1980, y2: 1200, kind: 'soil' }, { x1: 1330, y1: 1300, x2: 1560, y2: 1520, kind: 'soil' },
  { x1: 780, y1: 1650, x2: 1060, y2: 1960, kind: 'crop' }, { x1: 1500, y1: 440, x2: 1660, y2: 660, kind: 'crop' },
];
let mill;
{
  const random = randomFrom(12);
  const clear = (x, y, room) => {
    const d = Math.min(...[[0, 0], [room, 0], [-room, 0], [0, room], [0, -room]].map(([a, b]) => Math.abs(offTrack(x + a, y + b))));
    return d > ROAD + 14 && Math.hypot(x - POND.x, y - POND.y) > POND.r + room && things.every((t) => Math.hypot(t.x - x, t.y - y) > room + 16);
  };
  fence([[EDGE, EDGE], [SIZE - EDGE, EDGE], [SIZE - EDGE, SIZE - EDGE], [EDGE, SIZE - EDGE], [EDGE, EDGE]]);
  // The farmyard in the middle
  place('barn', 760, 900, { scale: 1.45, angle: 0.5 });
  for (const m of [-42, 0, 42]) solids.push({ x: 760 + Math.cos(0.5) * m, y: 900 + Math.sin(0.5) * m, r: 44 });
  place('silo', 872, 830, { scale: 1.35, solid: 24 });
  place('silo', 912, 866, { scale: 1.15, solid: 21 });
  mill = place('windmill', 1290, 960, { scale: 1.25, solid: 18 });
  place('tractor', 930, 1010, { scale: 0.62, angle: 2.4, solid: 16 });
  for (const [x, y] of [[640, 990], [656, 1000], [648, 1014]]) place('can', x, y, { scale: 0.55, solid: 6 });
  // Cows in their pens, watching the race
  pen(490, 1090, 790, 1290);
  pen(1090, 780, 1330, 890);
  for (const [x, y, w, h, n] of [[490, 1090, 300, 200, 9], [1090, 780, 240, 110, 5]]) for (let k = 0; k < n; k++) {
    place(random() < 0.5 ? 'cow1' : 'cow2', x + 25 + random() * (w - 50), y + 22 + random() * (h - 44), { scale: 0.52, angle: random() * TAU });
  }
  // More of them along the outer fence
  for (let k = 0; k < 16; k++) {
    const along = 200 + random() * (SIZE - 400), side = k % 4, off = 22 + random() * 16;
    const [x, y] = [[along, off], [SIZE - off, along], [along, SIZE - off], [off, along]][side];
    place(random() < 0.5 ? 'cow1' : 'cow2', x, y, { scale: 0.52, angle: [Math.PI / 2, Math.PI, -Math.PI / 2, 0][side] + random() - 0.5 });
  }
  // Hay bales around the outside of the tight corners
  for (let k = 0; k < N; k += 5) {
    const p = path[k];
    if (Math.abs(p.bend) < 0.0052) continue;
    const m = -Math.sign(p.bend) * (ROAD + 26), x = p.x - Math.sin(p.angle) * m, y = p.y + Math.cos(p.angle) * m;
    if (Math.abs(offTrack(x, y)) > ROAD + 20 && x > EDGE + 14 && y > EDGE + 14 && x < SIZE - EDGE - 14 && y < SIZE - EDGE - 14) place('bale', x, y, { scale: 0.62, angle: p.angle + Math.PI / 2, solid: 10 });
  }
  for (const [x, y] of [[205, 700], [1010, 290], [1900, 1420], [1200, 1330], [800, 1300]]) if (clear(x, y, 10)) place('sign', x, y, { scale: 0.85, solid: 14 });
  // Corn in the crop fields, and trees anywhere there's room
  for (const f of FIELDS) if (f.kind === 'crop') for (let y = f.y1 + 14; y < f.y2; y += 32) for (let x = f.x1 + 12; x < f.x2; x += 26) if (clear(x, y, 4) || Math.abs(offTrack(x, y)) > ROAD + 14) place('corn', x, y, { scale: 0.72 });
  const inside = (x, y, [x1, y1, x2, y2]) => x > x1 - 20 && x < x2 + 20 && y > y1 - 20 && y < y2 + 20;
  for (let k = 0, planted = 0; k < 3000 && planted < 85; k++) {
    const x = 90 + random() * (SIZE - 180), y = 90 + random() * (SIZE - 180);
    if (!clear(x, y, 26) || pens.some((p) => inside(x, y, p)) || FIELDS.some((f) => inside(x, y, [f.x1, f.y1, f.x2, f.y2])) || Math.hypot(x - 840, y - 930) < 190) continue;
    place(random() < 0.5 ? 'tree1' : 'tree2', x, y, { scale: 0.95, solid: 9 });
    planted++;
  }
}

// ---- Painting the ground ----
const ink = (h) => { // "#rrggbb" to the number a canvas stores, in 16-bit-console colors
  const [r, g, b] = [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16) & 0xf8);
  return (255 << 24 | b << 16 | g << 8 | r) >>> 0;
};
const paintGround = () => {
  const levels = [new Uint32Array(SIZE * SIZE)], map = levels[0];
  const random = randomFrom(3), noise = Float32Array.from({ length: 256 * 256 }, random);
  const rough = (x, y, s) => { // soft random bumps, 0 to 1, about s wide
    const fx = x / s, fy = y / s, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
    const at = (a, b) => noise[((iy + b) & 255) << 8 | ((ix + a) & 255)];
    return (at(0, 0) * (1 - tx) + at(1, 0) * tx) * (1 - ty) + (at(0, 1) * (1 - tx) + at(1, 1) * tx) * ty;
  };
  const grass = [ink('#5cb038'), ink('#50a432')], blade = ink('#3c8c2c'), tip = ink('#88cc48'), rim = ink('#387828');
  const dirt = ink('#c89058'), damp = ink('#b47c48'), dust = ink('#dcac70'), rut = ink('#a06c3c'), bank = ink('#805030');
  const white = ink('#f8f0e8'), black = ink('#282430');
  const soil = [ink('#8c5830'), ink('#744424')], crop = [ink('#a8b038'), ink('#7c9428')];
  const water = [ink('#3088d8'), ink('#2878c8')], shine = ink('#90d0f8'), mud = ink('#886038');
  const flowers = [ink('#f8f8f8'), ink('#f8d838'), ink('#f088b0')];
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    // Mown squares of two greens, with tufts drawn 2 pixels thick
    let c = grass[(x >> 6) + (y >> 6) & 1];
    const speck = noise[((y >> 1) * 193 + (y >> 5) * 37 & 255) << 8 | (x >> 1) + (x >> 9) * 91 & 255];
    if (speck > 0.965) c = blade; else if (speck < 0.03) c = tip;
    map[y * SIZE + x] = c;
  }
  for (const f of FIELDS) for (let y = f.y1; y < f.y2; y++) for (let x = f.x1; x < f.x2; x++) {
    const on = f.kind === 'crop' ? y % 32 < 20 : x % 16 < 9;
    map[y * SIZE + x] = (f.kind === 'crop' ? (on ? soil[0] : crop[(x >> 2) & 1]) : soil[on ? 0 : 1]);
  }
  // Trodden earth around the barn
  for (let y = 740; y < 1090; y++) for (let x = 590; x < 1010; x++) {
    const d = Math.hypot((x - 800) / 200, (y - 915) / 165) + rough(x, y, 18) * 0.28;
    if (d < 1) map[y * SIZE + x] = d > 0.95 ? damp : rough(x, y, 5) > 0.74 ? damp : dirt;
  }
  for (let y = POND.y - 120; y < POND.y + 120; y++) for (let x = POND.x - 120; x < POND.x + 120; x++) {
    const d = Math.hypot(x - POND.x, y - POND.y) + rough(x, y, 20) * 14 - 7;
    if (d < POND.r + 9) map[y * SIZE + x] = d > POND.r ? mud : rough(x, y * 3, 14) > 0.76 ? shine : water[(y >> 3) & 1];
  }
  for (let k = 0; k < 900; k++) { // little flowers
    const x = 4 + Math.floor(random() * (SIZE - 8)), y = 4 + Math.floor(random() * (SIZE - 8)), c = flowers[k % 3];
    if (!grass.includes(map[y * SIZE + x])) continue;
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) map[(y + b) * SIZE + x + a] = c;
  }
  // The dirt track
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const k = nearest[(y >> 2) * CELLS + (x >> 2)];
    if (k < 0) continue;
    const p = path[k], cos = Math.cos(p.angle), sin = Math.sin(p.angle), dx = x - p.x, dy = y - p.y;
    const side = dy * cos - dx * sin, along = k * STEP + dx * cos + dy * sin;
    const d = Math.abs(side) + (rough(x, y, 7) - 0.5) * 9;
    if (d > ROAD + 5) continue;
    let c;
    if (d > ROAD + 2) c = rim;
    else if (d > ROAD - 2) c = bank;
    else {
      const r = rough(x, y, 4), wear = rough(along, side, 26);
      c = r > 0.8 ? damp : r < 0.17 ? dust : dirt;
      for (const lane of [-30, -14, 14, 30]) if (Math.abs(side - lane - (wear - 0.5) * 10) < 2.4 && rough(along, lane * 9, 13) > 0.36) c = rut;
      // Cowhide curbs on the inside of corners
      const inner = side * Math.sign(p.bend);
      if (Math.abs(p.bend) > 0.0042 && inner > ROAD - 13) c = inner < ROAD - 11 ? bank : rough(x + 77, y, 9) > 0.52 ? black : white;
    }
    map[y * SIZE + x] = c;
  }
  // The start line: cowhide too, framed in white
  const s = path[0];
  for (let a = -16; a < 16; a += 0.5) for (let b = -ROAD + 2; b < ROAD - 2; b += 0.5) {
    const x = Math.round(s.x + Math.cos(s.angle) * a - Math.sin(s.angle) * b), y = Math.round(s.y + Math.sin(s.angle) * a + Math.cos(s.angle) * b);
    map[y * SIZE + x] = Math.abs(a) > 13 ? black : rough(x + 9, y + 31, 11) > 0.53 ? black : white;
  }
  // Smaller copies for far-away ground, so it doesn't sparkle
  for (let size = SIZE / 2; size >= 128; size /= 2) {
    const from = levels.at(-1), to = new Uint32Array(size * size), w = size * 2;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const a = from[y * 2 * w + x * 2], b = from[y * 2 * w + x * 2 + 1], c = from[(y * 2 + 1) * w + x * 2], d = from[(y * 2 + 1) * w + x * 2 + 1];
      const avg = (shift) => ((a >>> shift & 255) + (b >>> shift & 255) + (c >>> shift & 255) + (d >>> shift & 255)) >> 2;
      to[y * size + x] = (255 << 24 | avg(16) << 16 | avg(8) << 8 | avg(0)) >>> 0;
    }
    levels.push(to);
  }
  return levels;
};

// ---- The horizon: hills and clouds, painted once around ----
const paintHills = () => {
  const [canvas, pen] = newCanvas(AROUND, 64), random = randomFrom(5);
  const wave = (x, parts) => parts.reduce((sum, [n, size, start]) => sum + Math.sin(x / AROUND * TAU * n + start) * size, 0);
  const layer = (base, parts, colors) => {
    for (let x = 0; x < AROUND; x++) {
      const h = Math.round(base + wave(x, parts));
      pen.fillStyle = colors[1]; pen.fillRect(x, 64 - h, 1, h);
      pen.fillStyle = colors[0]; pen.fillRect(x, 64 - h, 1, 2);
      // Fields on the hillsides, as slanted stripes
      pen.fillStyle = colors[2];
      if ((x + h) % 46 < 20) for (let y = 5; y < h; y += 5) pen.fillRect(x, 64 - h + y + ((x >> 3) & 1), 1, 1);
    }
  };
  layer(31, [[3, 8, 1], [7, 5, 2], [13, 2, 0]], ['#88b8d8', '#6898c8', '#5c8cbc']);
  layer(20, [[4, 5, 3], [9, 4, 5], [17, 1.5, 1]], ['#80c078', '#58a068', '#4c9060']);
  // Tiny barns and a row of trees
  for (const x of [150, 520, 905, 1130]) {
    const y = 64 - Math.round(20 + wave(x, [[4, 5, 3], [9, 4, 5], [17, 1.5, 1]])) + 3;
    pen.fillStyle = '#b83028'; pen.fillRect(x, y, 13, 8);
    pen.fillStyle = '#585068'; pen.fillRect(x - 1, y - 2, 15, 3); pen.fillRect(x + 1, y - 4, 11, 2);
    pen.fillStyle = '#f0e8e0'; pen.fillRect(x + 5, y + 3, 3, 5);
    pen.fillStyle = '#c0c0d0'; pen.fillRect(x + 16, y - 5, 4, 13);
  }
  for (let x = 0; x < AROUND; x += 3 + Math.floor(random() * 5)) {
    const r = 3 + Math.floor(random() * 4);
    for (let dy = -r; dy <= r + 6; dy++) {
      const w = dy < 0 ? Math.round(Math.sqrt(r * r - dy * dy)) : r;
      pen.fillStyle = dy < -r / 3 ? '#50a03c' : '#30702c';
      pen.fillRect(x - w, 60 + dy, w * 2, 1);
    }
  }
  return canvas;
};
const SKY = ['#2058d8', '#2868e0', '#3078e8', '#4088f0', '#5098f0', '#68a8f0', '#80b8f8', '#a0c8f8', '#c0d8f8', '#d8e8f8'];
const paintClouds = () => {
  const [canvas, pen] = newCanvas(AROUND, 130), random = randomFrom(21);
  for (let k = 0; k < 15; k++) {
    const cx = (k + random() * 0.7) / 15 * AROUND, cy = 14 + random() * 88, size = 0.6 + random() * 0.8;
    const puffs = Array.from({ length: 7 }, (_, j) => [(j - 3) * 8 * size + random() * 4, -Math.cos((j - 3) / 2.4) * 5 * size, (4 + random() * 6) * size]);
    for (const [color, dy, shrink] of [['#a8c8f0', 2, 0], ['#d8e8f8', 0, 0], ['#f8f8f8', -2, 1.5]]) for (const [x, y, r] of puffs) for (let j = -Math.ceil(r); j <= r * 0.45; j++) {
      const w = Math.round(Math.sqrt(Math.max(0, (r - shrink) ** 2 - j * j)));
      pen.fillStyle = color;
      for (const lap of [-AROUND, 0, AROUND]) if (w) pen.fillRect(Math.round(cx + x) - w + lap, Math.round(cy + y + j + dy), w * 2, 1);
    }
  }
  return canvas;
};

// ---- Pixel lettering: each letter is 5 columns, one bit per pixel ----
const LETTERS = Object.fromEntries(`A7c1211127c B7f49494936 C3e41414122 D7f4141413e E7f49494941 F7f09090901 G3e41415172 H7f0808087f I00417f4100 J2040413f01 K7f08142241 L7f40404040 M7f020c027f N7f0408107f O3e4141413e P7f09090906 Q3e4151215e R7f09192946 S4649494931 T01017f0101 U3f4040403f V1f2040201f W3f4038403f X6314081463 Y0304780403 Z6151494543 100427f4000 24261514946 32141454b31 !00005f0000 .0060600000 -0808080808`
  .split(' ').map((s) => [s[0], s.slice(1).match(/../g).map((v) => parseInt(v, 16))]));
const PLAIN = '#301828'; // dark letters for light buttons, with no outline
const words = new Map();
const lettering = (text, color, size) => {
  const key = `${text}|${color}|${size}`;
  if (words.has(key)) return words.get(key);
  const [canvas, pen] = newCanvas((text.length * 6 + 1) * size + 2, 9 * size + 2);
  const dots = [...text].flatMap((ch, k) => (LETTERS[ch] || []).flatMap((bits, x) => [0, 1, 2, 3, 4, 5, 6].filter((y) => bits >> y & 1).map((y) => [1 + (k * 6 + x + 1) * size - size + 1, 1 + y * size + 1])));
  pen.fillStyle = '#180c1c';
  if (color !== PLAIN) for (const [x, y] of dots) pen.fillRect(x - 1, y - 1, size + 2, size + 2 + (size > 1 ? size >> 1 : 0));
  pen.fillStyle = color;
  for (const [x, y] of dots) pen.fillRect(x, y, size, size);
  words.set(key, canvas);
  return canvas;
};

// ---- The game ----
export const mount = async (section) => {
  const canvas = section.querySelector('canvas'), pen = canvas.getContext('2d', { alpha: false });
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sheet = new Image();
  sheet.src = new URL('./sprites.png', import.meta.url);
  await sheet.decode();
  const ground = paintGround(), hills = paintHills(), clouds = paintClouds();

  let W = 0, H = 0, horizon = 0, scale = 1, safe = 0;
  let floor = null, floorPixels = null, skyStrip = null;
  const measure = () => {
    const ratio = devicePixelRatio || 1, w = section.clientWidth * ratio, h = section.clientHeight * ratio;
    if (!w || !h) return;
    // Every game pixel is a whole number of screen pixels, so they're all square and even
    scale = Math.max(1, Math.round(h > w ? w / 216 : Math.min(h / 224, w / 300)));
    W = Math.ceil(w / scale); H = Math.ceil(h / scale);
    canvas.width = W; canvas.height = H;
    canvas.style.width = W * scale / ratio + 'px';
    canvas.style.height = H * scale / ratio + 'px';
    pen.imageSmoothingEnabled = false;
    horizon = Math.round(H * (h > w ? 0.33 : 0.42));
    floor = new ImageData(W, H - horizon);
    floorPixels = new Uint32Array(floor.data.buffer);
    skyStrip = newCanvas(1, horizon);
    SKY.forEach((color, k) => { skyStrip[1].fillStyle = color; skyStrip[1].fillRect(0, Math.round(horizon * k / SKY.length), 1, horizon); });
    safe = parseFloat(getComputedStyle(section).paddingBottom) * ratio / scale || 0;
  };

  // ---- Karts ----
  const karts = RACERS.map((r, k) => ({
    name: r.name, player: k === 0, size: r.size, skill: k ? CPU_SKILL[k - 1] : 1,
    input: { steer: 0, gas: false, brake: false, hop: false },
  }));
  const you = karts[0];
  let mode = 'title'; // title, ready (counting down), race, paused
  let resumeTo = 'race', clock = 0, camera = { x: 0, y: 0, angle: 0 }, bits = [];
  const lineUp = () => {
    // Two by two behind the start line, you at the back so you can see everyone
    const order = [...karts.slice(1), you];
    order.forEach((k, place) => {
      const p = pathAt(-4 - place * 4), side = place % 2 ? 22 : -22;
      Object.assign(k, {
        x: p.x - Math.sin(p.angle) * side, y: p.y + Math.cos(p.angle) * side, angle: p.angle, vx: 0, vy: 0,
        steer: 0, up: 0, rise: 0, drift: 0, charge: 0, boost: 0, held: false, turned: 0, stuck: 0,
        at: -4 - place * 4, lane: side, wander: place * 1.7,
      });
    });
    bits = [];
    camera.angle = you.angle;
  };
  const speedOf = (k) => k.vx * Math.cos(k.angle) + k.vy * Math.sin(k.angle);

  const drive = (k, dt) => {
    const cos = Math.cos(k.angle), sin = Math.sin(k.angle), { input } = k;
    let ahead = k.vx * cos + k.vy * sin, slide = k.vy * cos - k.vx * sin;
    const wet = Math.hypot(k.x - POND.x, k.y - POND.y) < POND.r;
    k.onRoad = Math.abs(offTrack(k.x, k.y)) < ROAD + 3;
    let top = TOP_SPEED * k.skill * (k.pace || 1) * (wet ? 0.28 : k.onRoad || k.up > 0 ? 1 : GRASS);
    if (k.boost > 0) { k.boost -= dt; top = Math.max(top, TOP_SPEED * (k.onRoad ? 1.22 : 0.9)); }

    if (input.brake) ahead = Math.max(ahead - (ahead > 0 ? 430 : 160) * dt, -70);
    else if (input.gas) ahead += ahead < top ? Math.min(PICKUP * (k.boost > 0 ? 3 : 1) * (1.12 - ahead / top) * dt, top - ahead) : (top - ahead) * 2.6 * dt;
    else ahead -= ahead * 0.8 * dt;

    // Hop; land with the button still held while steering, and the kart drifts
    if (input.hop && !k.held && k.up === 0) { k.rise = 62; k.up = 0.01; }
    k.held = input.hop;
    if (k.up > 0) {
      k.rise -= 380 * dt; k.up += k.rise * dt;
      if (k.up <= 0) {
        k.up = 0;
        if (input.hop && Math.abs(input.steer) > 0.3 && ahead > TOP_SPEED * 0.45) { k.drift = Math.sign(input.steer); k.charge = 0; }
      }
    }
    if (k.drift) {
      k.charge += dt * (k.onRoad ? 1 : 0.3);
      if (!input.hop || ahead < TOP_SPEED * 0.35) {
        if (!input.hop && k.charge > 0.9) k.boost = 0.75; // a good long drift ends in a burst of speed
        k.drift = 0;
      }
    }
    k.steer += (input.steer - k.steer) * Math.min(1, dt * 10);
    const grip = Math.min(1, Math.abs(ahead) / 80) * Math.sign(ahead) * (1.2 - 0.3 * Math.max(0, ahead) / TOP_SPEED);
    const turn = k.drift ? k.drift * 1.15 + k.steer * 0.9 : k.steer * TURNING * grip;
    k.angle = turnTo(k.angle + turn * dt);
    k.turned = turn;
    // Dirt is slippery: sideways motion dies away, slower while drifting
    const kept = slide * Math.exp(-dt * (k.up > 0 ? 1 : k.drift ? 3 : 7));
    ahead += Math.abs(slide - kept) * (k.drift ? 0.45 : 0.2);
    // (the kart's nose has turned, but its motion hasn't yet)
    k.vx = cos * ahead - sin * kept; k.vy = sin * ahead + cos * kept;
    k.x += k.vx * dt; k.y += k.vy * dt;

    // Keep count of how far along the track the kart is
    for (let tries = 0; tries < 12; tries++) {
      const d = (j) => { const p = pathAt(j); return (p.x - k.x) ** 2 + (p.y - k.y) ** 2; };
      if (d(k.at + 1) < d(k.at)) k.at++; else if (d(k.at - 1) < d(k.at)) k.at--; else break;
    }
    // Dust, clods and sparks
    if (k.up === 0 && Math.abs(ahead) > 60 && Math.random() < dt * (k.drift ? 60 : k.onRoad ? 12 : 26)) {
      const m = Math.random() < 0.5 ? -1 : 1, hot = k.drift && k.charge > 0.9;
      const colors = wet ? ['#90d0f8', '#f8f8f8'] : hot ? ['#f8d838', '#f88020'] : k.onRoad ? ['#dcac70', '#e8c890', '#b47c48'] : ['#3c8c2c', '#88cc48', '#805030'];
      bits.push({ x: k.x - cos * 7 - sin * 7 * m, y: k.y - sin * 7 + cos * 7 * m, up: 1, rise: 18 + Math.random() * 26, vx: k.vx * 0.35 + (Math.random() - 0.5) * 30, vy: k.vy * 0.35 + (Math.random() - 0.5) * 30, life: 0.45 + Math.random() * 0.25, size: hot ? 1.4 : 1.6 + Math.random() * 2, color: colors[Math.floor(Math.random() * colors.length)] });
    }
  };

  const bounce = (k, nx, ny, push) => { // off something solid, along the direction n
    k.x += nx * push; k.y += ny * push;
    const into = k.vx * nx + k.vy * ny;
    if (into < 0) { k.vx -= nx * into * 1.45; k.vy -= ny * into * 1.45; k.vx *= 0.9; k.vy *= 0.9; if (into < -60) k.drift = 0; }
  };
  const collide = () => {
    for (const k of karts) {
      const r = 7 * k.size, lo = EDGE + r, hi = SIZE - EDGE - r;
      if (k.x < lo) bounce(k, 1, 0, lo - k.x); else if (k.x > hi) bounce(k, -1, 0, k.x - hi);
      if (k.y < lo) bounce(k, 0, 1, lo - k.y); else if (k.y > hi) bounce(k, 0, -1, k.y - hi);
      for (const s of solids) {
        const dx = k.x - s.x, dy = k.y - s.y, room = s.r + r;
        if (Math.abs(dx) > room || Math.abs(dy) > room) continue;
        const d = Math.hypot(dx, dy) || 1;
        if (d < room) bounce(k, dx / d, dy / d, room - d);
      }
      for (const [x1, y1, x2, y2] of pens) {
        const gaps = [k.x - (x1 - r), x2 + r - k.x, k.y - (y1 - r), y2 + r - k.y], least = Math.min(...gaps);
        if (least > 0) bounce(k, ...[[-1, 0], [1, 0], [0, -1], [0, 1]][gaps.indexOf(least)], least);
      }
    }
    for (let i = 0; i < karts.length; i++) for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j], dx = b.x - a.x, dy = b.y - a.y, room = 7.4 * (a.size + b.size), d = Math.hypot(dx, dy) || 1;
      if (d >= room || Math.abs(a.up - b.up) > 9) continue;
      // Heavy cows shove light ones
      const nx = dx / d, ny = dy / d, heavy = a.size ** 3 / (a.size ** 3 + b.size ** 3), over = room - d;
      a.x -= nx * over * (1 - heavy); a.y -= ny * over * (1 - heavy);
      b.x += nx * over * heavy; b.y += ny * over * heavy;
      const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (closing <= 0) continue;
      const hit = closing * 1.5 + 12;
      a.vx -= nx * hit * (1 - heavy); a.vy -= ny * hit * (1 - heavy);
      b.vx += nx * hit * heavy; b.vy += ny * hit * heavy;
    }
  };

  // CPU cows look a little way down the track and steer for it
  const think = (k, dt) => {
    const going = speedOf(k), reach = 7 + going / 26;
    k.wander += dt * 0.35;
    let lane = k.lane + Math.sin(k.wander) * 14;
    const cos = Math.cos(k.angle), sin = Math.sin(k.angle);
    for (const o of karts) { // go around anyone close in front
      if (o === k) continue;
      const dx = o.x - k.x, dy = o.y - k.y, front = dx * cos + dy * sin, side = dy * cos - dx * sin;
      if (front > 4 && front < 60 && Math.abs(side) < 18 && speedOf(o) < going + 15) lane += (side > 0 ? -1 : 1) * 26 * (1 - front / 70);
    }
    const p = pathAt(k.at + reach);
    lane = clamp(lane + clamp(p.bend * 2600, -16, 16), -ROAD + 16, ROAD - 16); // cut corners a bit
    const want = Math.atan2(p.y + Math.cos(p.angle) * lane - k.y, p.x - Math.sin(p.angle) * lane - k.x);
    k.input.steer = clamp(turnTo(want - k.angle) * 3.2, -1, 1);
    const bend = Math.max(...[4, 10, 16, 22].map((j) => Math.abs(pathAt(k.at + j).bend)));
    k.input.brake = going > 120 && going * bend > TURNING * 0.98;
    k.input.gas = true;
    // Nobody gets out of sight: those far ahead of you ease off, stragglers hurry
    k.pace = mode === 'title' ? 1 : clamp(1 - (k.at - you.at) * STEP / 7000, 0.9, 1.1);
    // Wedged against something: get set back on the track
    k.stuck = Math.abs(going) < 25 ? k.stuck + dt : 0;
    if (k.stuck > 1.6) {
      const q = pathAt(k.at);
      Object.assign(k, { x: q.x, y: q.y, angle: q.angle, vx: 0, vy: 0, stuck: 0, up: 26, rise: 0 });
    }
  };

  // ---- Controls ----
  const keys = new Set(), fingers = new Map();
  let touch = matchMedia('(hover: none) and (pointer: coarse)').matches, choice = 0;
  const KEYS = { ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'hop', ShiftLeft: 'hop', ShiftRight: 'hop' };
  // On-screen buttons, in game pixels
  const buttons = () => {
    if (mode === 'paused') return ['RESUME', 'RESTART'].map((label, k) => ({ id: label, label, x: Math.round(W / 2) - 45, y: Math.round(H * 0.42) + k * 32, w: 90, h: 24, on: k === choice }));
    if (mode !== 'race' && mode !== 'ready') return [];
    const list = [{ id: 'pause', x: W - 28, y: 8 + (H > W ? 20 : 0), w: 20, h: 20 }];
    if (touch) {
      const b = H > W ? 46 : 42, y = Math.round(H - safe - b - (H > W ? 40 : 12));
      list.push({ id: 'left', x: 10, y, w: b, h: b }, { id: 'right', x: 10 + b + 8, y, w: b, h: b });
      list.push({ id: 'hop', label: 'DRIFT', x: W - 10 - b, y, w: b, h: b }, { id: 'brake', label: 'BRAKE', x: W - 10 - b, y: y - 34, w: b, h: 26 });
    }
    return list;
  };
  const under = (x, y, extra = 0) => buttons().find((b) => x >= b.x - extra && y >= b.y - extra && x < b.x + b.w + extra && y < b.y + b.h + extra);
  const spot = (event) => {
    const box = canvas.getBoundingClientRect();
    return [(event.clientX - box.left) / box.width * W, (event.clientY - box.top) / box.height * H];
  };
  const go = () => { lineUp(); mode = 'ready'; clock = 0; keys.clear(); show(); };
  const pause = () => { if (mode === 'race' || mode === 'ready') { resumeTo = mode; mode = 'paused'; choice = 0; keys.clear(); fingers.clear(); show(); } };
  const pick = (id) => { if (id === 'RESTART') go(); else { mode = resumeTo; show(); } };
  // The page's "back to diet beef" link shows on the title and pause screens only
  const show = () => section.classList.toggle('driving', mode === 'race' || mode === 'ready');
  section.addEventListener('pointerdown', (event) => {
    if (event.target.closest('a')) return;
    touch = event.pointerType === 'touch';
    const at = spot(event), button = under(...at);
    if (mode === 'title') return; // starts when the finger lifts (see click)
    if (mode === 'paused') return;
    if (button?.id === 'pause') return pause();
    if (touch) fingers.set(event.pointerId, at);
  });
  addEventListener('pointermove', (event) => { if (fingers.has(event.pointerId)) fingers.set(event.pointerId, spot(event)); });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, (event) => fingers.delete(event.pointerId));
  section.addEventListener('click', (event) => {
    if (event.target.closest('a')) return;
    if (mode === 'title') go();
    else if (mode === 'paused') { const b = under(...spot(event), 3); if (b) pick(b.id); }
  });
  section.addEventListener('contextmenu', (event) => event.preventDefault()); // long presses
  addEventListener('keydown', (event) => {
    if (!running || event.metaKey || event.ctrlKey || event.altKey) return;
    const link = document.activeElement?.closest?.('a'), enter = event.code === 'Enter' || event.code === 'Space';
    if (link && enter) return; // the back link was picked with the keyboard
    if (KEYS[event.code]) { event.preventDefault(); touch = false; keys.add(KEYS[event.code]); }
    if (event.repeat) return;
    if (mode === 'title') { if (enter) { event.preventDefault(); go(); } }
    else if (mode === 'paused') {
      if (KEYS[event.code] === 'gas' || KEYS[event.code] === 'brake') choice = 1 - choice;
      if (enter) { event.preventDefault(); pick(['RESUME', 'RESTART'][choice]); }
      if (event.code === 'Escape' || event.code === 'KeyP') pick('RESUME');
    } else if (event.code === 'Escape' || event.code === 'KeyP') pause();
  });
  addEventListener('keyup', (event) => {
    const does = KEYS[event.code];
    if (does) keys.delete(does);
  });
  addEventListener('blur', () => { if (running) pause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && running) pause(); });

  const steerYou = () => {
    const held = new Set(keys);
    if (touch) { for (const at of fingers.values()) { const b = under(...at, 6); if (b) held.add(b.id); } if (!held.has('brake')) held.add('gas'); }
    you.input = { steer: (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0), gas: held.has('gas'), brake: held.has('brake'), hop: held.has('hop') };
  };

  // ---- One moment of the game ----
  const update = (dt) => {
    clock += dt;
    if (mode === 'ready' && clock > 3) { mode = 'race'; clock = 0; }
    if (mode !== 'ready') {
      for (const k of karts) if (k.player && mode === 'race') { steerYou(); k.pace = 1; } else think(k, dt);
      for (const k of karts) drive(k, dt);
      collide();
    }
    for (const b of bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.rise -= 90 * dt; b.up = Math.max(0, b.up + b.rise * dt); b.life -= dt; }
    bits = bits.filter((b) => b.life > 0);
    mill.frame = Math.floor(performance.now() / 90) % 4;
    // The camera swings around behind your kart a moment late
    const look = mode === 'title' ? you.angle + Math.PI + Math.sin(clock * 0.25) * 0.9 : you.angle - you.drift * 0.12;
    camera.angle = mode === 'title' && clock < 0.1 ? look : turnTo(camera.angle + turnTo(look - camera.angle) * (1 - Math.exp(-dt * (you.drift ? 4.5 : 7))));
    camera.x = you.x - Math.cos(camera.angle) * BEHIND;
    camera.y = you.y - Math.sin(camera.angle) * BEHIND;
  };

  // ---- Drawing ----
  const drawFloor = (cos, sin) => {
    const rows = H - horizon, half = W / 2;
    for (let row = 0; row < rows; row++) {
      const far = EYE * LENS / (row + 0.5), wide = far / LENS; // distance, and farm units per pixel
      // Which copy of the painting suits this distance
      let level = 0;
      for (let grain = Math.max(wide, far * wide / EYE * 0.3); grain > 1.4 && level < ground.length - 1; grain /= 2) level++;
      const map = ground[level], size = SIZE >> level, shrink = 1 / (1 << level);
      let x = (camera.x + cos * far + sin * (half - 0.5) * wide) * shrink, y = (camera.y + sin * far - cos * (half - 0.5) * wide) * shrink;
      const dx = -sin * wide * shrink, dy = cos * wide * shrink, tile = 127 >> level; // past the edge: repeat a corner of plain grass
      let k = row * W;
      for (const end = k + W; k < end; k++, x += dx, y += dy) {
        const ix = Math.floor(x), iy = Math.floor(y);
        floorPixels[k] = ix >= 0 && iy >= 0 && ix < size && iy < size ? map[iy * size + ix] : map[(iy & tile) * size + (ix & tile)];
      }
    }
    pen.putImageData(floor, 0, horizon);
  };
  const drawSprite = (name, frame, x, y, zoom, lift = 0) => { // zoom = screen pixels per picture pixel
    const { sizes } = SPRITES[name];
    let pickSize = 0;
    while (pickSize < sizes.length - 1 && zoom <= 0.55 / 2 ** pickSize) pickSize++;
    const s = sizes[pickSize], [sx, sy] = s.at[frame % s.at.length], z = zoom * sizes[0].w / s.w;
    const w = Math.max(1, Math.round(s.w * z)), h = Math.max(1, Math.round(s.h * z));
    pen.drawImage(sheet, sx, sy, s.w, s.h, Math.round(x - w / 2), Math.round(y - (s.h - s.base) * z - lift), w, h);
  };
  const drawShadow = (x, y, r) => {
    pen.fillStyle = 'rgb(40 20 30 / 0.4)';
    const tall = Math.max(1, Math.round(r * 0.3));
    for (let j = -tall; j <= tall; j++) { const w = Math.round(r * Math.sqrt(1 - (j / (tall + 0.5)) ** 2)); pen.fillRect(Math.round(x) - w, Math.round(y) + j, w * 2, 1); }
  };
  // One piece of fence: a post and two rails, drawn column by column
  const drawFence = ([ax, az, bx, bz]) => {
    const near = 14, half = W / 2, px = ax, pz = az;
    if (az < near) { const t = (near - az) / (bz - az); ax += (bx - ax) * t; az = near; }
    if (bz < near) { const t = (near - bz) / (az - bz); bx += (ax - bx) * t; bz = near; }
    let x1 = half + ax * LENS / az, x2 = half + bx * LENS / bz, i1 = 1 / az, i2 = 1 / bz;
    if (x1 > x2) [x1, x2, i1, i2] = [x2, x1, i2, i1];
    const from = Math.max(0, Math.floor(x1)), to = Math.min(W, Math.ceil(x2));
    for (const high of [6, 11.5]) {
      let run = from, last = null;
      for (let x = from; x <= to; x++) {
        let line = null;
        if (x < to) {
          const inv = (i1 + (i2 - i1) * clamp((x - x1) / (x2 - x1 || 1), 0, 1)) * LENS;
          line = [Math.round(horizon + (EYE - high) * inv), Math.max(1, Math.round(2.6 * inv))];
        }
        if (last && (!line || line[0] !== last[0] || line[1] !== last[1])) {
          const [y, h] = last;
          if (h > 1) { pen.fillStyle = '#48404c'; pen.fillRect(run, y - 1, x - run, h + 2); }
          pen.fillStyle = '#f0e8e0'; pen.fillRect(run, y, x - run, h);
          if (h > 3) { pen.fillStyle = '#b8b0bc'; pen.fillRect(run, y + h - 1, x - run, 1); }
          run = x;
        }
        last = line;
      }
    }
    if (pz < near) return;
    const inv = LENS / pz, x = Math.round(half + px * inv), top = Math.round(horizon + (EYE - 15) * inv), foot = Math.round(horizon + EYE * inv), w = Math.max(1, Math.round(3 * inv));
    if (w > 1) { pen.fillStyle = '#48404c'; pen.fillRect(x - 1, top - 1, w + 2, foot - top + 1); }
    pen.fillStyle = '#f8f0e8'; pen.fillRect(x, top, w, foot - top);
    if (w > 2) { pen.fillStyle = '#b8b0bc'; pen.fillRect(x + w - 1, top, 1, foot - top); }
  };
  const write = (text, x, y, { color = '#f8f8f8', size = 1 } = {}) => {
    const art = lettering(text, color, size);
    pen.drawImage(art, Math.round(x - art.width / 2), Math.round(y));
  };
  const drawButton = (b) => {
    const down = b.on || (b.id !== 'pause' && [...fingers.values()].some((at) => under(...at, 6)?.id === b.id));
    pen.fillStyle = '#180c1c';
    pen.fillRect(b.x + 1, b.y, b.w - 2, b.h); pen.fillRect(b.x, b.y + 1, b.w, b.h - 2);
    pen.fillStyle = down ? '#f8d838' : '#f0e8e0'; pen.fillRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
    pen.fillStyle = down ? '#c89018' : '#b0a4b0'; pen.fillRect(b.x + 1, b.y + b.h - 4, b.w - 2, 3);
    pen.fillStyle = '#d83028';
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2 - 1;
    if (b.id === 'pause') { pen.fillRect(cx - 4, cy - 4, 3, 8); pen.fillRect(cx + 1, cy - 4, 3, 8); }
    else if (b.id === 'left' || b.id === 'right') { const m = b.id === 'left' ? -1 : 1; for (let j = 0; j < 12; j++) pen.fillRect(cx + (m > 0 ? j - 6 : 5 - j), cy - 11 + j, 1, 22 - j * 2); }
    else write(b.label, cx, cy - 4, { color: PLAIN });
  };

  const draw = () => {
    if (!W) return;
    const cos = Math.cos(camera.angle), sin = Math.sin(camera.angle);
    // Sky, clouds and hills turn with the camera
    pen.drawImage(skyStrip[0], 0, 0, W, horizon);
    const around = (art, y, drift) => {
      let x = -Math.round((((camera.angle / TAU * AROUND + drift - W / 2) % AROUND) + AROUND) % AROUND);
      for (; x < W; x += AROUND) pen.drawImage(art, x, y);
    };
    around(clouds, horizon - 150 + Math.max(0, 110 - horizon) * 0.4 | 0, calm ? 0 : performance.now() / 700);
    around(hills, horizon - 62, 0);
    drawFloor(cos, sin);

    // Everything standing up, far to near
    const list = [];
    const see = (x, y) => { const dx = x - camera.x, dy = y - camera.y; return [dy * cos - dx * sin, dx * cos + dy * sin]; }; // sideways, distance
    for (const t of things) {
      const [side, far] = see(t.x, t.y);
      if (far > 30 && far < 1700 && Math.abs(side) < far * W / 2 / LENS + 110) list.push({ far, side, thing: t });
    }
    for (const f of fences) {
      const [ax, az] = see(f[0], f[1]), [bx, bz] = see(f[2], f[3]);
      if ((az < 14 && bz < 14) || az > 1500) continue;
      const edge = (z) => Math.max(z, 14) * W / 2 / LENS + 4;
      if ((ax > edge(az) && bx > edge(bz)) || (ax < -edge(az) && bx < -edge(bz))) continue;
      list.push({ far: (az + bz) / 2, fence: [ax, az, bx, bz] });
    }
    for (const k of karts) { const [side, far] = see(k.x, k.y); if (far > 16) list.push({ far, side, kart: k }); }
    for (const b of bits) { const [side, far] = see(b.x, b.y); if (far > 45) list.push({ far, side, bit: b }); }
    list.sort((a, b) => b.far - a.far);
    for (const { far, side, thing, fence: rail, kart, bit } of list) {
      if (rail) { drawFence(rail); continue; }
      const near = LENS / far, x = W / 2 + side * near, y = horizon + EYE * near;
      if (thing) {
        const n = SPRITES[thing.name].sizes[0].at.length;
        const toward = Math.atan2(thing.y - camera.y, thing.x - camera.x);
        const frame = thing === mill ? mill.frame || 0 : n > 1 ? ((Math.round((thing.angle - toward) / TAU * n) % n) + n) % n : 0;
        drawSprite(thing.name, frame, x, y, near * thing.scale);
      } else if (kart) {
        let zoom = near * KART;
        if (Math.abs(zoom - 1) < 0.07) zoom = 1; // your own kart, always pixel for pixel
        const toward = Math.atan2(kart.y - camera.y, kart.x - camera.x);
        const lean = kart.steer * 0.2 + kart.drift * 0.32; // turns its nose further than it really goes, for show
        const frame = ((Math.round((kart.angle + lean - toward) / TAU * 32) % 32) + 32) % 32;
        const moving = Math.hypot(kart.vx, kart.vy) > 40 && kart.up === 0;
        const shake = moving ? (Math.floor(clock * (kart.onRoad ? 14 : 24) + kart.size * 9) & 1) * Math.max(1, zoom) * (kart.onRoad ? 0.5 : 1.2) : 0;
        drawShadow(x, y - 2 * zoom, 24 * zoom * kart.size);
        drawSprite(kart.name, frame, x, y, zoom, kart.up * near + shake);
      } else {
        const s = clamp(Math.round(bit.size * near), 1, 6);
        pen.fillStyle = bit.color;
        pen.fillRect(Math.round(x - s / 2), Math.round(y - bit.up * near - s), s, s);
      }
    }

    // Words and buttons
    if (mode === 'title') {
      const { w, h, at: [[sx, sy]] } = SPRITES.logo.sizes[0], big = W > 460 && H > 230 ? 2 : 1;
      pen.drawImage(sheet, sx, sy, w, h, Math.round((W - w * big) / 2), Math.round(H * (H > W ? 0.13 : 0.06)), w * big, h * big);
      if (calm || clock % 1 < 0.65) write(touch ? 'TAP TO START' : 'PRESS ENTER TO START', W / 2, H * (H > W ? 0.66 : 0.82), { color: '#f8d838' });
      if (!touch) write('ARROW KEYS DRIVE. HOLD SPACE TO DRIFT', W / 2, H * 0.82 + 13);
    } else if (mode === 'ready') write(String(3 - Math.floor(Math.min(clock, 2.99))), W / 2, horizon - 46, { size: 5, color: '#f8d838' });
    else if (mode === 'race' && clock < 1.1) write('MOOO!', W / 2, horizon - 46, { size: 5, color: '#f8f8f8' });
    if (mode === 'paused') { pen.fillStyle = 'rgb(24 12 28 / 0.55)'; pen.fillRect(0, 0, W, H); write('PAUSED', W / 2, H * 0.42 - 44, { size: 3, color: '#f8d838' }); }
    for (const b of buttons()) drawButton(b);
  };

  // ---- Running ----
  let running = false, last = 0, dirty = true;
  const loop = (now) => {
    if (!running) return;
    const passed = clamp((now - last) / 1000, 0, 0.1);
    last = now;
    if (mode !== 'paused' && !(mode === 'title' && calm)) {
      const steps = Math.max(1, Math.ceil(passed * 60)); // slow screens still get small steps
      for (let k = 0; k < steps; k++) update(passed / steps);
    }
    draw();
    requestAnimationFrame(loop);
  };
  new ResizeObserver(() => { measure(); if (running) draw(); }).observe(section);
  const reset = () => { // the title screen: everyone already out on the track, driving themselves
    lineUp();
    mode = 'title'; clock = 0;
    for (const k of karts) k.pace = 1;
    camera.angle = you.angle + Math.PI;
    show();
    update(0.001);
  };
  reset();
  return {
    open() { if (running) return; running = true; measure(); reset(); last = performance.now(); requestAnimationFrame(loop); },
    close() { running = false; keys.clear(); fingers.clear(); },
    // For testing from the browser's console
    debug: { karts, camera, path, ground, update, draw, get mode() { return mode; }, set mode(m) { mode = m; }, offTrack, stop() { running = false; } },
  };
};
