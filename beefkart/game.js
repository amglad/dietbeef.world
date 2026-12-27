// BEEFKART. The homepage (index.html, id="beefkart") loads this the first time
// someone opens the game, and calls open() and close() as they come and go.
//
// How the picture is made: the farm is one big flat painting seen from above. For
// every row of the screen below the horizon we work out how far away that strip of
// ground is, and copy the matching line out of the painting, shrunk to fit. That's
// the 1992 trick known as "Mode 7". Karts, trees and barns are flat pictures
// standing on it, drawn bigger or smaller by distance.
import { CELL, KARTS, RACERS, SPRITES } from './sprites.js?v=8';
const VERSION = '?v=8'; // raise all three (here, the line above, and index.html) after changing the game or its art

// ---- Things to play with ----
const TOP_SPEED = 300;     // farm units per second (the farm is 2048 across)
const PICKUP = 210;        // how hard a kart accelerates
const GRASS = 0.5;         // top speed on grass, compared to dirt
const TURNING = 2.05;      // how sharply karts steer
const ROAD = 58;           // half the width of the track
// How each cow and kart differs, from -2 to 2: [speed, acceleration, handling]. Your cow
// and your kart add up. Heavier cows also shove harder.
const STATS = {
  dietbeef: [0, 0, 0], sirloin: [2, -2, 0], chuck: [1, -1, 0], patty: [-1, 1, 0], tbone: [1, 0, -1], brisket: [0, 1, -1], slider: [-2, 2, 0], mignon: [-1, -1, 2],
  classic: [0, 0, 0], tractor: [-1, 2, -1], burger: [-1, 1, 0], milk: [2, -1, -1], hay: [-1, -1, 2], grill: [1, -1, 0],
};
const PER_POINT = [0.012, 0.09, 0.05]; // how much one point changes speed, acceleration and handling
// engine = how fast everyone goes. cpu = the CPU cows' top speed compared to yours.
// chase = how far they'll slow down to wait for you, or hurry to catch you.
const CLASSES = [
  { name: '50CC', cut: 'RARE', engine: 0.8, cpu: 0.9, chase: [0.86, 1.04] },
  { name: '100CC', cut: 'MEDIUM', engine: 1, cpu: 0.955, chase: [0.9, 1.08] },
  { name: '150CC', cut: 'WELL DONE', engine: 1.2, cpu: 0.99, chase: [0.95, 1.1] },
];
const CPU_MIX = { sirloin: 0.01, chuck: -0.005, patty: 0.02, tbone: -0.015, brisket: 0.01, slider: -0.01, mignon: 0, dietbeef: 0.015 }; // some are a bit better than others
const LAPS = 3;
// Items. Each row is a place in the race, first to last: how likely each item is
// there. Leaders get things to defend with, the back of the pack gets the big stuff.
const ITEM_NAMES = ['milk', 'patty', 'sauce', 'lasso', 'bell', 'herd'];
const ODDS = [
  [75, 25, 0, 0, 0, 0],
  [45, 40, 15, 0, 0, 0],
  [25, 35, 25, 15, 0, 0],
  [10, 25, 35, 30, 0, 0],
  [0, 15, 40, 35, 10, 0],
  [0, 5, 35, 30, 25, 5],
  [0, 0, 25, 20, 35, 20],
  [0, 0, 15, 10, 40, 35],
];
const BOX_ROWS = [0.31, 0.72]; // where the two sets of item boxes are, as parts of a lap
const BOX_LANES = [-42, -21, 0, 21, 42];
const SPIN = 1.1;          // seconds a cow spins out for
const BELL_TIME = 7, HERD_TIME = 4.5, SAUCE_TIME = 1.7;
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
// The finish line's banner hangs between two posts, either side of path[0]
const GATE = [-1, 1].map((m) => ({ x: path[0].x - Math.sin(path[0].angle) * m * (ROAD + 9), y: path[0].y + Math.cos(path[0].angle) * m * (ROAD + 9) }));
for (const g of GATE) solids.push({ ...g, r: 4 });
const boxes = BOX_ROWS.flatMap((part) => BOX_LANES.map((side) => {
  const p = path[Math.round(part * N)];
  return { x: p.x - Math.sin(p.angle) * side, y: p.y + Math.cos(p.angle) * side, gone: 0 };
}));
let mill;
{
  const random = randomFrom(12);
  const clear = (x, y, room) => {
    const d = Math.min(...[[0, 0], [room, 0], [-room, 0], [0, room], [0, -room]].map(([a, b]) => Math.abs(offTrack(x + a, y + b))));
    return d > ROAD + 14 && GATE.every((g) => Math.hypot(g.x - x, g.y - y) > room + 30) && Math.hypot(x - POND.x, y - POND.y) > POND.r + room && things.every((t) => Math.hypot(t.x - x, t.y - y) > room + 16);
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
const LETTERS = Object.fromEntries(`A7c1211127c B7f49494936 C3e41414122 D7f4141413e E7f49494941 F7f09090901 G3e41415172 H7f0808087f I00417f4100 J2040413f01 K7f08142241 L7f40404040 M7f020c027f N7f0408107f O3e4141413e P7f09090906 Q3e4151215e R7f09192946 S4649494931 T01017f0101 U3f4040403f V1f2040201f W3f4038403f X6314081463 Y0304780403 Z6151494543 03e5149453e 100427f4000 52745454539 41814127f10 63c4a494930 70171090503 83649494936 9064949291e /2010080402 :0036360000 24261514946 32141454b31 !00005f0000 .0060600000 -0808080808`
  .split(' ').map((s) => [s[0], s.slice(1).match(/../g).map((v) => parseInt(v, 16))]));
const PLAIN = '#301828', RED = '#b01c20'; // letters for light buttons, with no outline
const words = new Map();
const lettering = (text, color, size) => {
  const key = `${text}|${color}|${size}`;
  if (words.has(key)) return words.get(key);
  const [canvas, pen] = newCanvas((text.length * 6 + 1) * size + 2, 9 * size + 2);
  const dots = [...text].flatMap((ch, k) => (LETTERS[ch] || []).flatMap((bits, x) => [0, 1, 2, 3, 4, 5, 6].filter((y) => bits >> y & 1).map((y) => [1 + (k * 6 + x + 1) * size - size + 1, 1 + y * size + 1])));
  pen.fillStyle = '#180c1c';
  if (color !== PLAIN && color !== RED) for (const [x, y] of dots) pen.fillRect(x - 1, y - 1, size + 2, size + 2 + (size > 1 ? size >> 1 : 0));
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
  sheet.src = new URL('./sprites.png' + VERSION, import.meta.url);
  await sheet.decode();
  // Cow-and-kart pictures load as they're needed: null until one is ready
  const pictures = new Map();
  const pairing = (cow, kart) => {
    const file = `${cow}-${kart}`;
    if (!pictures.has(file)) {
      const image = new Image();
      const loaded = new Promise((done) => { image.onload = done; image.onerror = () => { pictures.delete(file); done(); }; }); // (a failed one is tried again)
      pictures.set(file, { image, loaded });
      image.src = new URL(`./karts/${file}.png${VERSION}`, import.meta.url);
    }
    const { image } = pictures.get(file);
    return image.complete && image.naturalWidth ? image : null;
  };
  for (const r of RACERS) pairing(r.file, r.drives);
  await Promise.all([...pictures.values()].map((p) => p.loaded));
  const ground = paintGround(), hills = paintHills(), clouds = paintClouds();

  let W = 0, H = 0, horizon = 0, scale = 1;
  let floor = null, floorPixels = null, skyStrip = null;
  // The game's window: as big as fits with some sky around it and the "back to diet
  // beef" link below. Wide windows get an old TV's shape or a bit wider, upright
  // phones a tall one with room for the thumbs.
  const measure = () => {
    const ratio = devicePixelRatio || 1, style = getComputedStyle(section), link = section.querySelector('.back');
    const w = (section.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)) * ratio;
    const h = (section.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) - parseFloat(style.rowGap) - link.offsetHeight) * ratio;
    if (w <= 0 || h <= 0) return;
    // Every game pixel is a whole number of screen pixels, so they're all square and even
    const tall = h > w * 1.1;
    scale = Math.max(1, tall ? Math.round(w / 216) : Math.min(Math.round(h / 224), Math.floor(h / 200), Math.floor(w / 300)));
    if (tall) scale = Math.max(1, Math.min(scale, Math.floor(w / 208), Math.floor(h / 300)));
    H = Math.floor(h / scale); W = Math.floor(w / scale);
    if (tall) { W = Math.min(W, 260); H = Math.min(H, Math.round(W * 1.62)); } else { H = Math.min(H, 280); W = Math.min(W, Math.round(H * 1.5)); }
    canvas.width = W; canvas.height = H;
    canvas.style.width = W * scale / ratio + 'px';
    canvas.style.height = H * scale / ratio + 'px';
    // Start on a whole screen pixel too: centering can leave it half a pixel off.
    // (Worked out from the leftover space, as the page may be mid-zoom right now.)
    const half = (space, size) => { const v = space * ratio / 2 - size * scale / 2; return (Math.round(v) - v) / ratio; };
    canvas.style.translate = `${half(section.clientWidth + parseFloat(style.paddingLeft) - parseFloat(style.paddingRight), W)}px ${half(section.clientHeight + parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) - link.offsetHeight - parseFloat(style.rowGap), H)}px`;
    pen.imageSmoothingEnabled = false;
    horizon = Math.round(H * (tall ? 0.33 : 0.4));
    floor = new ImageData(W, H - horizon);
    floorPixels = new Uint32Array(floor.data.buffer);
    skyStrip = newCanvas(1, horizon);
    SKY.forEach((color, k) => { skyStrip[1].fillStyle = color; skyStrip[1].fillRect(0, Math.round(horizon * k / SKY.length), 1, horizon); });
  };

  // ---- Karts ----
  const karts = RACERS.map((r) => ({
    name: r.name, cow: r.file, kart: r.drives, size: r.size, weight: r.size ** 3,
    input: { steer: 0, gas: false, brake: false, hop: false },
  }));
  let you = karts[0]; // the kart the camera follows
  // What's been picked on the select screens
  const picks = { level: 1, cow: 0, kart: 0 };
  let level = CLASSES[1], topSpeed = TOP_SPEED;
  const points = (cow, kart) => STATS[cow].map((v, k) => v + STATS[kart][k]);
  const suitUp = () => { // hand out karts, and work out what each cow can do
    level = CLASSES[picks.level];
    topSpeed = TOP_SPEED * level.engine;
    you = karts[picks.cow];
    karts.forEach((k, n) => {
      k.player = k === you;
      k.kart = k.player ? KARTS[picks.kart].file : RACERS[n].drives;
      const [speed, pickup, turning] = points(k.cow, k.kart).map((v, j) => 1 + v * PER_POINT[j]);
      k.skill = k.player ? speed : (level.cpu + CPU_MIX[k.cow]) * (1 + (speed - 1) / 2);
      k.pickup = PICKUP * level.engine * pickup;
      k.turning = TURNING * turning * (0.5 + level.engine / 2);
    });
  };
  // Screens: title, level, cow, kart, then ready (counting down), race, finish, paused
  let mode = 'title';
  let resumeTo = 'race', clock = 0, raceTime = 0, order = [], news = null, wrongWay = 0, spills = [], flying = [], camera = { x: 0, y: 0, angle: 0 }, bits = [];
  const MENUS = ['level', 'cow', 'kart'];
  const lineUp = () => {
    // Two by two behind the start line, you at the back so you can see everyone
    [...karts.filter((k) => k !== you), you].forEach((k, place) => {
      const p = pathAt(-4 - place * 4), side = place % 2 ? 22 : -22;
      Object.assign(k, {
        x: p.x - Math.sin(p.angle) * side, y: p.y + Math.cos(p.angle) * side, angle: p.angle, vx: 0, vy: 0,
        steer: 0, up: 0, rise: 0, drift: 0, charge: 0, boost: 0, held: false, turned: 0, stuck: 0,
        at: -4 - place * 4, done: 0, lap: 1, popped: 9,
        item: null, roll: 0, wait: 0, spin: 0, safe: 0, bell: 0, herd: 0, lane: side, wander: place * 1.7,
      });
    });
    bits = []; spills = []; flying = []; raceTime = 0;
    for (const b of boxes) b.gone = 0; news = null; wrongWay = 0;
    rank();
    camera.angle = you.angle;
  };
  // Who's winning: finishers by time, then everyone else by how far they've come
  const progress = (k) => { const p = pathAt(k.at); return k.at + ((k.x - p.x) * Math.cos(p.angle) + (k.y - p.y) * Math.sin(p.angle)) / STEP; };
  const rank = () => {
    order = karts.map((k) => [k, k.done ? 1e9 - k.done : progress(k)]).sort((a, b) => b[1] - a[1]).map(([k]) => k);
  };
  const lapOf = (k) => clamp(Math.floor(k.at / N) + 1, 1, LAPS);
  const say = (text, color = '#f8d838', size = 2) => { news = { text, color, size, age: 0 }; }; // big words, for a moment
  const setBack = (k) => { // onto the track, where it last was, dropped from a little way up
    const q = pathAt(k.at);
    Object.assign(k, { x: q.x, y: q.y, angle: q.angle, vx: 0, vy: 0, stuck: 0, up: 26, rise: 0, drift: 0, boost: 0 });
  };
  const speedOf = (k) => k.vx * Math.cos(k.angle) + k.vy * Math.sin(k.angle);

  const BOOST = 0.9; // seconds
  const FIRE = ['#f8f8f8', '#f8e860', '#f8b020', '#f06820'];
  const sparks = (k, count) => { // a burst from the back wheels
    for (let n = 0; n < count; n++) {
      const a = k.angle + Math.PI + (Math.random() - 0.5) * 2.6, fast = 30 + Math.random() * 90, m = n % 2 ? 7 : -7;
      bits.push({ x: k.x - Math.cos(k.angle) * 6 - Math.sin(k.angle) * m, y: k.y - Math.sin(k.angle) * 6 + Math.cos(k.angle) * m, up: 2, rise: 25 + Math.random() * 50,
        vx: k.vx * 0.85 + Math.cos(a) * fast, vy: k.vy * 0.85 + Math.sin(a) * fast, life: 0.3 + Math.random() * 0.35, size: 1 + Math.random() * 1.4, color: FIRE[n % 4] });
    }
  };

  // ---- Items ----
  const tough = (k) => k.bell > 0 || k.herd > 0; // nothing can hurt it
  const spinOut = (k, colors = FIRE) => {
    if (tough(k) || k.safe > 0) return false;
    Object.assign(k, { spin: SPIN, safe: SPIN + 1.4, drift: 0, boost: 0, up: 0.01, rise: 50, vx: k.vx * 0.45, vy: k.vy * 0.45 });
    for (let n = 0; n < 22; n++) {
      const a = Math.random() * TAU, fast = 20 + Math.random() * 60;
      bits.push({ x: k.x, y: k.y, up: 3, rise: 30 + Math.random() * 50, vx: k.vx * 0.6 + Math.cos(a) * fast, vy: k.vy * 0.6 + Math.sin(a) * fast, life: 0.4 + Math.random() * 0.4, size: 1.5 + Math.random() * 1.5, color: colors[n % colors.length] });
    }
    return true;
  };
  const MILK = ['#f8f8f8', '#d8e8f8'], MEAT = ['#7c4428', '#b84c3c', '#f8d838'];
  const deal = (k) => { // an item to suit the cow's place
    const odds = ODDS[order.indexOf(k)];
    let n = Math.random() * odds.reduce((a, b) => a + b);
    return ITEM_NAMES[odds.findIndex((chance) => (n -= chance) < 0)] || 'sauce';
  };
  const useItem = (k) => {
    if (!k.item || k.roll > 0 || k.spin > 0 || k.herd > 0) return;
    const { item } = k, cos = Math.cos(k.angle), sin = Math.sin(k.angle);
    k.item = null;
    if (item === 'milk') spills.push({ x: k.x - cos * 20, y: k.y - sin * 20, r: 16, age: 0, by: k, seed: Math.random() * 9 });
    else if (item === 'patty') flying.push({ kind: 'patty', x: k.x + cos * 14, y: k.y + sin * 14, vx: cos * topSpeed * 1.75, vy: sin * topSpeed * 1.75, by: k, life: 2.6 });
    else if (item === 'sauce') { k.boost = SAUCE_TIME; k.popped = 0; sparks(k, 26); }
    else if (item === 'lasso') flying.push({ kind: 'lasso', x: k.x + cos * 10, y: k.y + sin * 10, by: k, target: order[order.indexOf(k) - 1] || null, vx: cos * 500, vy: sin * 500, life: 3 });
    else if (item === 'bell') { k.bell = BELL_TIME; sparks(k, 20); }
    else if (item === 'herd') { k.herd = HERD_TIME; k.drift = 0; k.boost = 0; sparks(k, 20); }
  };
  const moveItems = (dt) => {
    for (const k of karts) {
      for (const timer of ['spin', 'safe', 'bell']) k[timer] = Math.max(0, k[timer] - dt);
      if (k.roll > 0 && (k.roll -= dt) <= 0) { k.item = deal(k); k.wait = (0.6 + Math.random() * 2.5) / level.engine; }
      for (const b of boxes) if (b.gone <= 0 && Math.hypot(b.x - k.x, b.y - k.y) < 9 + 7 * k.size) {
        b.gone = 1.6;
        for (let n = 0; n < 14; n++) bits.push({ x: b.x, y: b.y, up: 6, rise: 20 + Math.random() * 50, vx: k.vx * 0.6 + (Math.random() - 0.5) * 90, vy: k.vy * 0.6 + (Math.random() - 0.5) * 90, life: 0.3 + Math.random() * 0.4, size: 1.6 + Math.random() * 1.6, color: ['#e6bc50', '#805030', '#d83028'][n % 3] });
        if (!k.item && k.roll <= 0 && k.herd <= 0 && !k.done) k.roll = 1.2; // one item at a time
      }
    }
    for (const b of boxes) b.gone -= dt;
    for (const s of spills) {
      s.age += dt;
      for (const k of karts) {
        if ((s.by === k && s.age < 1) || k.up > 5 || Math.hypot(s.x - k.x, s.y - k.y) > s.r + 4) continue;
        if (tough(k)) s.age = 99; // splashed away
        else if (spinOut(k, MILK)) s.age = Math.max(s.age, 99);
      }
    }
    spills = spills.filter((s) => s.age < 40);
    for (const f of flying) {
      f.life -= dt; f.age = (f.age || 0) + dt;
      if (f.kind === 'patty') {
        if (solids.some((s) => Math.hypot(s.x - f.x, s.y - f.y) < s.r + 4) || f.x < EDGE || f.y < EDGE || f.x > SIZE - EDGE || f.y > SIZE - EDGE) f.life = 0;
        for (const k of karts) if (f.life > 0 && !(k === f.by && f.age < 0.5) && Math.hypot(k.x - f.x, k.y - f.y) < 13) { spinOut(k, MEAT); f.life = 0; }
      } else {
        const go = f.target || f.by, fast = Math.max(topSpeed, Math.hypot(f.by.vx, f.by.vy)) + 330;
        if (f.target) {
          const dx = go.x - f.x, dy = go.y - f.y, d = Math.hypot(dx, dy) || 1;
          f.vx = dx / d * fast; f.vy = dy / d * fast;
          if (d < 16) {
            // Caught: the cow in front is yanked back, and the thrower pulled forward
            f.life = 0;
            if (spinOut(f.target, ['#e6bc50', '#cc9458'])) { f.by.boost = 1.3; f.by.popped = 0; sparks(f.by, 20); }
          }
        } else if (f.age > 0.7) f.life = 0;
      }
      f.x += f.vx * dt; f.y += f.vy * dt;
    }
    flying = flying.filter((f) => f.life > 0);
  };
  // When a CPU cow uses what it's holding
  const plot = (k, dt) => {
    if (!k.item || k.roll > 0 || k.done) return;
    k.wait -= dt;
    if (k.wait > 0) return;
    const cos = Math.cos(k.angle), sin = Math.sin(k.angle), place = order.indexOf(k);
    const near = (from, to, wide) => karts.some((o) => { // is anyone this far ahead (or behind, if minus), in line?
      const dx = o.x - k.x, dy = o.y - k.y, front = dx * cos + dy * sin;
      return o !== k && front > from && front < to && Math.abs(dy * cos - dx * sin) < wide;
    });
    const straight = [4, 12, 20, 28].every((j) => Math.abs(pathAt(k.at + j).bend) < 0.003), bored = k.wait < -9;
    const ready = { milk: near(-150, -15, 30), patty: near(25, 260, 9), sauce: straight, lasso: place > 0 && (order[place - 1].at - k.at) * STEP < 700, bell: true, herd: true }[k.item];
    if (ready || bored) useItem(k);
  };
  // Running with the herd: carried along the middle of the track
  const stampede = (k, dt) => {
    k.herd -= dt;
    const q = pathAt(k.at + 10), fast = Math.min(topSpeed * 1.5, Math.hypot(k.vx, k.vy) + 700 * dt);
    k.angle = turnTo(k.angle + turnTo(Math.atan2(q.y - k.y, q.x - k.x) - k.angle) * Math.min(1, dt * 8));
    k.vx = Math.cos(k.angle) * fast; k.vy = Math.sin(k.angle) * fast;
    k.x += k.vx * dt; k.y += k.vy * dt;
    Object.assign(k, { up: 0, rise: 0, drift: 0, steer: 0, onRoad: true, safe: 1 });
    followTrack(k);
    if (Math.random() < dt * 70) bits.push({ x: k.x + (Math.random() - 0.5) * 40, y: k.y + (Math.random() - 0.5) * 40, up: 1, rise: 25 + Math.random() * 30, vx: k.vx * 0.4, vy: k.vy * 0.4, life: 0.5 + Math.random() * 0.3, size: 2 + Math.random() * 2.5, color: ['#dcac70', '#e8c890', '#b47c48'][Math.floor(Math.random() * 3)] });
    if (k.herd <= 0) { k.boost = 0.6; k.popped = 0; }
  };
  const followTrack = (k) => {
    // Keep count of how far along the track the kart is
    for (let tries = 0; tries < 12; tries++) {
      const d = (j) => { const p = pathAt(j); return (p.x - k.x) ** 2 + (p.y - k.y) ** 2; };
      if (d(k.at + 1) < d(k.at)) k.at++; else if (d(k.at - 1) < d(k.at)) k.at--; else break;
    }
    if (k.onRoad && !k.up) {
      // Back on the track somewhere else. A little further along (or back) is fine;
      // cutting across the farm isn't
      const here = nearest[(k.y >> 2) * CELLS + (k.x >> 2)], p = pathAt(k.at);
      if (here >= 0 && Math.hypot(p.x - k.x, p.y - k.y) > ROAD + 40) {
        const skip = here - k.at - N * Math.round((here - k.at) / N);
        if (Math.abs(skip) < N * 0.17) k.at += skip;
        else { if (k === you && mode === 'race') say('NO SHORTCUTS!', '#f86048', 2); setBack(k); }
      }
    }
  };
  const STILL = { steer: 0, gas: false, brake: false, hop: false };

  const drive = (k, dt) => {
    if (k.herd > 0) return stampede(k, dt);
    const cos = Math.cos(k.angle), sin = Math.sin(k.angle), input = k.spin > 0 ? STILL : k.input;
    let ahead = k.vx * cos + k.vy * sin, slide = k.vy * cos - k.vx * sin;
    const wet = Math.hypot(k.x - POND.x, k.y - POND.y) < POND.r;
    k.onRoad = Math.abs(offTrack(k.x, k.y)) < ROAD + 3;
    let top = topSpeed * k.skill * (k.pace || 1) * (k.bell > 0 ? 1.16 : wet ? 0.28 : k.onRoad || k.up > 0 ? 1 : GRASS);
    k.popped = (k.popped ?? 9) + dt;
    if (k.boost > 0) { k.boost -= dt; top = Math.max(top, topSpeed * (k.onRoad ? 1.22 : 0.9)); }

    if (input.brake) ahead = Math.max(ahead - (ahead > 0 ? 430 : 160) * dt, -70);
    else if (input.gas) ahead += ahead < top ? Math.min(k.pickup * (k.boost > 0 ? 3 : 1) * (1.12 - ahead / top) * dt, top - ahead) : (top - ahead) * 2.6 * dt;
    else ahead -= ahead * 0.8 * dt;

    // Hop; land with the button still held while steering, and the kart drifts
    if (input.hop && !k.held && k.up === 0) { k.rise = 62; k.up = 0.01; }
    k.held = input.hop;
    if (k.up > 0) {
      k.rise -= 380 * dt; k.up += k.rise * dt;
      if (k.up <= 0) {
        k.up = 0;
        if (input.hop && Math.abs(input.steer) > 0.3 && ahead > topSpeed * 0.45) { k.drift = Math.sign(input.steer); k.charge = 0; }
      }
    }
    if (k.drift) {
      const before = k.charge;
      k.charge += dt * (k.onRoad ? 1 : 0.3);
      if (before <= 0.9 && k.charge > 0.9) sparks(k, 10); // fully charged: a pop of sparks says so
      if (!input.hop || ahead < topSpeed * 0.35) {
        if (!input.hop && k.charge > 0.9) { // a good long drift ends in a burst of speed
          k.boost = BOOST; k.popped = 0;
          sparks(k, 26);
        }
        k.drift = 0;
      }
    }
    k.steer += (input.steer - k.steer) * Math.min(1, dt * 10);
    const grip = Math.min(1, Math.abs(ahead) / 80) * Math.sign(ahead) * (1.2 - 0.3 * Math.max(0, ahead) / topSpeed);
    const turn = k.drift ? (k.drift * 1.15 + k.steer * 0.9) * k.turning / TURNING : k.steer * k.turning * grip;
    k.angle = turnTo(k.angle + turn * dt);
    k.turned = turn;
    // Dirt is slippery: sideways motion dies away, slower while drifting
    const kept = slide * Math.exp(-dt * (k.up > 0 ? 1 : k.drift ? 3 : 7));
    ahead += Math.abs(slide - kept) * (k.drift ? 0.45 : 0.2);
    // (the kart's nose has turned, but its motion hasn't yet)
    k.vx = cos * ahead - sin * kept; k.vy = sin * ahead + cos * kept;
    k.x += k.vx * dt; k.y += k.vy * dt;

    followTrack(k);
    // Dust, clods and sparks
    if (k.up === 0 && Math.abs(ahead) > 60 && Math.random() < dt * (k.drift && k.charge > 0.9 ? 110 : k.drift ? 60 : k.onRoad ? 12 : 26)) {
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
      if (tough(a) !== tough(b)) spinOut(tough(a) ? b : a); // a golden bell or a herd bowls others over
      // Heavy cows shove light ones
      const nx = dx / d, ny = dy / d, heavy = tough(a) === tough(b) ? a.weight / (a.weight + b.weight) : tough(a) ? 0.95 : 0.05, over = room - d;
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
    for (const s of spills) { // and around spilled milk, if they notice it in time
      const dx = s.x - k.x, dy = s.y - k.y, front = dx * cos + dy * sin, side = dy * cos - dx * sin;
      if (front > 0 && front < 40 + 60 * level.engine && Math.abs(side) < 20) lane += (side > 0 ? -1 : 1) * 24;
    }
    const p = pathAt(k.at + reach);
    lane = clamp(lane + clamp(p.bend * 2600, -16, 16), -ROAD + 16, ROAD - 16); // cut corners a bit
    const want = Math.atan2(p.y + Math.cos(p.angle) * lane - k.y, p.x - Math.sin(p.angle) * lane - k.x);
    k.input.steer = clamp(turnTo(want - k.angle) * 3.2, -1, 1);
    const bend = Math.max(...[4, 10, 16, 22].map((j) => Math.abs(pathAt(k.at + j).bend)));
    k.input.brake = going > 120 && going * bend > k.turning * 0.96;
    k.input.gas = true;
    // Nobody gets out of sight: those far ahead of you ease off, stragglers hurry
    k.pace = mode === 'title' || k === you ? 1 : clamp(1 - (k.at - you.at) * STEP / 7000, ...level.chase);
    // Wedged against something: get set back on the track
    k.stuck = Math.abs(going) < 25 && !k.spin ? k.stuck + dt : 0;
    if (k.stuck > 1.6) setBack(k);
    plot(k, dt);
  };

  // ---- Controls ----
  const keys = new Set(), fingers = new Map();
  let touch = matchMedia('(hover: none) and (pointer: coarse)').matches, choice = 0;
  const KEYS = { ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'hop', ShiftLeft: 'hop', ShiftRight: 'hop' };
  // Where things sit on the select screens, in game pixels
  const tall = () => H > W;
  const cowSpots = () => {
    const w = Math.min(64, Math.floor((W - 16) / 4)), h = tall() ? 60 : Math.min(64, Math.floor((H - 78) / 2)), x = Math.round((W - w * 4) / 2), y = tall() ? 40 : 28;
    return RACERS.map((_, k) => ({ id: 'cow', pick: k, x: x + (k % 4) * w + 1, y: y + (k >> 2) * h + 1, w: w - 2, h: h - 2 }));
  };
  const kartSpots = () => {
    const w = tall() ? Math.min(62, Math.floor((W - 16) / 3)) : 46, h = 42;
    const x = tall() ? Math.round((W - w * 3) / 2) : Math.round(W * 0.75 - w * 1.5 - 5), y = tall() ? H - 178 : 32;
    return KARTS.map((_, k) => ({ id: 'kart', pick: k, x: x + (k % 3) * w + 1, y: y + Math.floor(k / 3) * h + 1, w: w - 2, h: h - 2 }));
  };
  const levelSpots = () => {
    const w = tall() ? W - 32 : Math.min(270, W - 40), h = tall() ? 56 : 40, x = Math.round((W - w) / 2), y = Math.round(H / 2 - h * 1.5 - 4);
    return CLASSES.map((_, k) => ({ id: 'level', pick: k, x, y: y + k * (h + 4), w, h }));
  };
  const OPTIONS = { paused: ['RESUME', 'RESTART', 'MAIN MENU'], finish: ['RACE AGAIN', 'MAIN MENU'] };
  const resultsUp = () => clock > 3;
  // On-screen buttons
  const buttons = () => {
    if (mode === 'finish') {
      const y = H - (tall() ? 44 : 31), w = 78;
      return resultsUp() ? OPTIONS.finish.map((label, k) => ({ id: label, label, x: Math.round(W / 2) + (k ? 5 : -5 - w), y, w, h: 24, on: k === choice })) : [];
    }
    if (mode === 'paused') return OPTIONS.paused.map((label, k) => ({ id: label, label, x: Math.round(W / 2) - 45, y: Math.round(H * 0.4) + k * 30, w: 90, h: 24, on: k === choice }));
    if (MENUS.includes(mode)) return [{ id: 'back', label: 'BACK', x: 8, y: H - 30, w: 52, h: 22 }, { id: 'next', label: mode === 'kart' ? 'RACE!' : 'NEXT', x: W - 60, y: H - 30, w: 52, h: 22, on: true }];
    if (mode !== 'race' && mode !== 'ready') return [];
    const list = [{ id: 'pause', x: W - 28, y: 8, w: 20, h: 20 }];
    if (touch) {
      const b = tall() ? 46 : 42, y = H - b - (tall() ? 14 : 8);
      list.push({ id: 'left', x: 8, y, w: b, h: b }, { id: 'right', x: 8 + b + 8, y, w: b, h: b });
      list.push({ id: 'hop', label: 'DRIFT', x: W - 8 - b, y, w: b, h: b }, { id: 'item', x: W - 8 - b, y: y - 44, w: b, h: 36 }, { id: 'brake', label: 'BRAKE', x: 8, y: y - 32, w: b, h: 24 });
    }
    return list;
  };
  const under = (x, y, extra = 0, list = buttons()) => list.find((b) => x >= b.x - extra && y >= b.y - extra && x < b.x + b.w + extra && y < b.y + b.h + extra);
  const spot = (event) => {
    const box = canvas.getBoundingClientRect();
    return [(event.clientX - box.left) / box.width * W, (event.clientY - box.top) / box.height * H];
  };
  // Moving between screens
  const show = () => section.classList.toggle('driving', touch && (mode === 'race' || mode === 'ready')); // hides the link below while thumbs are busy
  const enter = (to) => {
    mode = to; clock = 0; keys.clear(); fingers.clear();
    // Fetch the pictures this screen, or the next one, is about to need
    if (to === 'cow' || to === 'kart') KARTS.forEach((k) => pairing(RACERS[picks.cow].file, k.file));
    show();
  };
  const go = () => { suitUp(); lineUp(); enter('ready'); };
  const pause = () => { if (mode === 'race' || mode === 'ready') { resumeTo = mode; mode = 'paused'; choice = 0; keys.clear(); fingers.clear(); show(); } };
  const pickPaused = (id) => { if (id === 'RESTART' || id === 'RACE AGAIN') go(); else if (id === 'MAIN MENU') reset(); else { mode = resumeTo; show(); } };
  const next = () => { if (mode === 'kart') go(); else enter(MENUS[MENUS.indexOf(mode) + 1]); };
  const back = () => { if (mode === 'level') reset(); else enter(MENUS[MENUS.indexOf(mode) - 1]); };
  const choose = (n) => { // on whichever select screen is showing
    if (picks[mode] === n) return;
    picks[mode] = n; clock = 0;
    if (mode === 'cow') KARTS.forEach((k) => pairing(RACERS[n].file, k.file));
  };
  const spots = () => ({ level: levelSpots, cow: cowSpots, kart: kartSpots })[mode]();
  canvas.addEventListener('pointerdown', (event) => {
    touch = event.pointerType === 'touch';
    pressed = mode;
    const at = spot(event);
    if (mode !== 'race' && mode !== 'ready') { pressAt = at; return; } // menus answer when the finger lifts
   
    if (under(...at)?.id === 'pause') return pause();
    if (mode === 'race' && (under(...at, 4)?.id === 'item' || (Math.abs(at[0] - W / 2) < 16 && at[1] < 38))) useItem(you); // the button, or the item itself
    if (touch) fingers.set(event.pointerId, at);
    show();
  });
  addEventListener('pointermove', (event) => { if (fingers.has(event.pointerId)) fingers.set(event.pointerId, spot(event)); });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, (event) => fingers.delete(event.pointerId));
  let pressed = ''; // the screen the press began on, so the tap that pauses doesn't also press what appears under it
  let pressAt = null;
  // iPhones start selecting things when a finger rests or slides on the page. Turning
  // off what the browser normally does with a touch stops that, anywhere on the page
  // while the game is open. It also stops clicks, so taps are handled below instead.
  // (The "back to diet beef" link still works as usual.)
  const onLink = (event) => event.target.closest?.('a');
  document.addEventListener('touchstart', (event) => { if (running && !onLink(event) && event.cancelable) event.preventDefault(); }, { passive: false });
  for (const type of ['selectstart', 'dragstart', 'contextmenu']) document.addEventListener(type, (event) => { if (running) event.preventDefault(); });
  let tapped = -1e9;
  canvas.addEventListener('pointerup', (event) => {
    if (event.pointerType !== 'touch' || !pressAt) return;
    const at = spot(event), moved = Math.hypot(at[0] - pressAt[0], at[1] - pressAt[1]);
    pressAt = null;
    tapped = performance.now();
    if (moved < 12) press(at);
  });
  canvas.addEventListener('click', (event) => { if (performance.now() - tapped > 700) press(spot(event)); });
  const press = (at) => {
    if (pressed !== mode) return;
    if (mode === 'title') enter('level');
    else if (OPTIONS[mode]) { const b = under(...at, 3); if (b) pickPaused(b.id); }
    else if (MENUS.includes(mode)) {
      const b = under(...at, 3), s = under(...at, 0, spots());
      if (b?.id === 'back') back();
      else if (b?.id === 'next') next();
      else if (s) { if (s.pick === picks[mode] && mode === 'level') next(); else choose(s.pick); }
    }
  };
  canvas.addEventListener('pointermove', (event) => { // a hand over anything clickable
    const at = spot(event);
    canvas.style.cursor = mode === 'title' || under(...at) || (MENUS.includes(mode) && under(...at, 0, spots())) ? 'pointer' : '';
  });
  addEventListener('keydown', (event) => {
    if (!running || event.metaKey || event.ctrlKey || event.altKey) return;
    const link = document.activeElement?.closest?.('a'), yes = event.code === 'Enter' || event.code === 'Space', no = event.code === 'Escape';
    if (link && yes) return; // the back link was picked with the keyboard
    const does = KEYS[event.code];
    if (does || yes) event.preventDefault();
    if (does) touch = false;
    if (mode === 'race' || mode === 'ready') {
      if (does) keys.add(does);
      if (!event.repeat && mode === 'race' && ['KeyX', 'KeyE', 'Enter'].includes(event.code)) useItem(you);
      if (!event.repeat && (no || event.code === 'KeyP')) pause();
      return;
    }
    if (event.repeat && yes) return;
    const move = { left: -1, right: 1, gas: -2, brake: 2 }[does] || 0;
    if (mode === 'title') { if (yes) enter('level'); }
    else if (mode === 'finish' && !resultsUp()) return;
    else if (OPTIONS[mode]) {
      const count = OPTIONS[mode].length;
      if (move) choice = (choice + Math.sign(move) + count) % count;
      if (yes) pickPaused(OPTIONS[mode][choice]);
      else if (mode === 'finish') return;
      else if (no || event.code === 'KeyP') pickPaused('RESUME');
    } else if (yes) next();
    else if (no || event.code === 'Backspace') back();
    else if (move) {
      if (mode === 'level') choose(clamp(picks.level + Math.sign(move), 0, 2));
      else { // the grid: left and right along the rows, up and down between them
        const across = mode === 'cow' ? 4 : 3, count = across * 2, now = picks[mode];
        choose(Math.abs(move) === 1 ? (now + move + count) % count : (now + across) % count);
      }
    }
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
    if (MENUS.includes(mode)) return;
    if (mode === 'ready' && clock > 3) { mode = 'race'; clock = 0; }
    if (mode !== 'ready') {
      for (const k of karts) if (k.player && mode === 'race') { steerYou(); k.pace = 1; } else think(k, dt);
      for (const k of karts) drive(k, dt);
      collide();
      moveItems(dt);
      if (mode === 'title') rank();
    }
    if (mode === 'race' || mode === 'finish') {
      raceTime += dt;
      for (const k of karts) if (!k.done && k.at >= N * LAPS) k.done = raceTime - Math.max(0, progress(k) - N * LAPS) * STEP / Math.max(60, speedOf(k)); // to the split second
      rank();
      if (mode === 'race') {
        const lap = lapOf(you);
        if (lap > you.lap) { you.lap = lap; if (lap === LAPS) say('FINAL LAP!'); else say(`LAP ${lap}`); }
        const p = pathAt(you.at), forward = you.vx * Math.cos(p.angle) + you.vy * Math.sin(p.angle);
        wrongWay = forward < -40 && Math.cos(you.angle - p.angle) < 0 ? wrongWay + dt : 0;
        if (you.done) { mode = 'finish'; clock = 0; choice = 0; you.pace = 1; news = null; keys.clear(); fingers.clear(); show(); }
      }
    }
    if (news && (news.age += dt) > 1.8) news = null;
    for (const b of bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.rise -= 90 * dt; b.up = Math.max(0, b.up + b.rise * dt); b.life -= dt; }
    bits = bits.filter((b) => b.life > 0);
    mill.frame = Math.floor(performance.now() / 90) % 4;
    // The camera swings around behind your kart a moment late
    const look = mode === 'title' ? you.angle + Math.PI + Math.sin(clock * 0.25) * 0.9 : mode === 'finish' ? you.angle + Math.PI * 0.86 : you.angle - you.drift * 0.12;
    camera.angle = mode === 'title' && clock < 0.1 ? look : turnTo(camera.angle + turnTo(look - camera.angle) * (1 - Math.exp(-dt * (mode === 'finish' ? 2.2 : you.drift ? 4.5 : 7))));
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
  // One cow in one kart. All those pictures share a layout (see make-sprites.mjs)
  const drawKart = (cow, kart, frame, x, y, zoom, lift = 0) => {
    const image = pairing(cow, kart);
    if (!image) return;
    const n = zoom <= 0.275 ? 2 : zoom <= 0.55 ? 1 : 0, part = 1 / 2 ** n, across = 8 << n, z = zoom / part;
    const w = CELL.w * part, h = CELL.h * part, below = Math.round(CELL.base * part);
    pen.drawImage(image, (frame % across) * w, CELL.h * [0, 4, 5][n] + Math.floor(frame / across) * h, w, h,
      Math.round(x - w * z / 2), Math.round(y - (h - below) * z - lift), Math.max(1, Math.round(w * z)), Math.max(1, Math.round(h * z)));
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
  // The banner over the finish line, painted flat once, then hung in place column by column
  const banner = (() => {
    const [art, brush] = newCanvas(268, 30);
    for (let y = 0; y < 30; y += 6) for (let x = 0; x < 268; x += 6) { brush.fillStyle = (x + y) / 6 % 2 ? '#f8f0e8' : '#282430'; brush.fillRect(x, y, 6, 6); }
    brush.fillStyle = '#180c1c'; brush.fillRect(76, 0, 116, 30); brush.fillStyle = '#d83028'; brush.fillRect(78, 1, 112, 28);
    const word = lettering('FINISH', '#f8f0e8', 2);
    brush.drawImage(word, 134 - Math.round(word.width / 2) - 1, 8);
    brush.fillStyle = '#180c1c'; brush.fillRect(0, 0, 268, 1); brush.fillRect(0, 29, 268, 1);
    return art;
  })();
  const drawGate = ([[ax, az], [bx, bz]]) => {
    const near = 14, half = W / 2, post = (x, z) => {
      if (z < near) return;
      const inv = LENS / z, sx = Math.round(half + x * inv), top = Math.round(horizon + (EYE - 62) * inv), foot = Math.round(horizon + EYE * inv), w = Math.max(1, Math.round(3.4 * inv)), band = Math.max(1, Math.round(6 * inv));
      pen.fillStyle = '#180c1c'; pen.fillRect(sx - (w >> 1) - 1, top - 1, w + 2, foot - top + 2);
      for (let y = top, k = 0; y < foot; y += band, k++) { pen.fillStyle = k % 2 ? '#f8f0e8' : '#d83028'; pen.fillRect(sx - (w >> 1), y, w, Math.min(band, foot - y)); }
    };
    let u1 = 0, u2 = banner.width, x1 = ax, z1 = az, x2 = bx, z2 = bz;
    post(ax, az); post(bx, bz);
    if (z1 < near) { const t = (near - z1) / (z2 - z1); x1 += (x2 - x1) * t; u1 += (u2 - u1) * t; z1 = near; }
    if (z2 < near) { const t = (near - z2) / (z1 - z2); x2 += (x1 - x2) * t; u2 += (u1 - u2) * t; z2 = near; }
    let a = { x: half + x1 * LENS / z1, i: 1 / z1, u: u1 }, b = { x: half + x2 * LENS / z2, i: 1 / z2, u: u2 };
    if (a.x > b.x) { [a, b] = [b, a]; a.u = banner.width - a.u; b.u = banner.width - b.u; } // from behind, the words still read the right way
    for (let x = Math.max(0, Math.ceil(a.x)); x < Math.min(W, b.x); x++) {
      const t = (x - a.x) / (b.x - a.x || 1), i = a.i + (b.i - a.i) * t, u = (a.u * a.i + (b.u * b.i - a.u * a.i) * t) / i;
      const top = Math.round(horizon + (EYE - 62) * i * LENS), foot = Math.round(horizon + (EYE - 47) * i * LENS);
      pen.drawImage(banner, clamp(Math.floor(u), 0, banner.width - 1), 0, 1, banner.height, x, top, 1, Math.max(1, foot - top));
    }
  };
  // Fire from the back of a boosting kart
  const drawFlames = (x, y, zoom, strong) => {
    const beat = Math.floor(performance.now() / 45);
    for (const m of [-1, 1]) for (const [color, size] of [['#e04818', 1], ['#f89820', 0.72], ['#f8e860', 0.46], ['#f8f8f8', 0.22]]) {
      const r = (6 + ((beat * 7 + (m > 0 ? 3 : 0)) % 4)) * size * zoom * strong, tail = r * (1.7 + ((beat * 5 + m) % 3) * 0.35);
      pen.fillStyle = color;
      for (let j = Math.round(-tail); j <= Math.round(r); j++) { // round below, licking up to a point
        const w = Math.round(j < 0 ? r * (1 + j / tail) : Math.sqrt(Math.max(0, r * r - j * j)));
        if (w) pen.fillRect(Math.round(x + m * 9 * zoom + (j < 0 ? m * j * -0.35 : 0)) - w, Math.round(y - 11 * zoom) + j, w * 2, 1);
      }
    }
  };
  // Streaks rushing in from the edges of the screen
  const drawStreaks = (strong) => {
    const random = randomFrom(Math.floor(performance.now() / 50));
    for (let n = 0; n < 26; n++) {
      const a = random() * TAU, cos = Math.cos(a), sin = Math.sin(a), rim = Math.min(W / 2 / Math.abs(cos || 1e-6), H / 2 / Math.abs(sin || 1e-6));
      const from = rim * (1 - (0.1 + random() * 0.22) * strong), thick = random() < 0.4 ? 2 : 1;
      pen.fillStyle = n % 3 ? '#f8f8f8' : '#f8e860';
      for (let d = from; d < rim + 4; d++) pen.fillRect(Math.round(W / 2 + cos * d), Math.round(H / 2 + sin * d), thick, thick);
    }
  };
  // The map: the track's outline, drawn once
  const MAP = 58, onMap = (v) => (v - 230) / 1650 * MAP;
  const mapArt = (() => {
    const [art, brush] = newCanvas(MAP + 8, MAP + 8);
    for (const [color, size] of [['#180c1c', 5], ['#f0e8e0', 3]]) { brush.fillStyle = color; for (const p of path) brush.fillRect(Math.round(onMap(p.x) + 4 - size / 2), Math.round(onMap(p.y) + 4 - size / 2), size, size); }
    brush.fillStyle = '#d83028'; brush.fillRect(Math.round(onMap(path[0].x)) + 1, Math.round(onMap(path[0].y)) + 3, 6, 2);
    return art;
  })();
  const drawFace = (k, x, y) => {
    const s = SPRITES[`${k.cow}-face`].sizes[0], [sx, sy] = s.at[0];
    pen.drawImage(sheet, sx, sy, s.w, s.h, Math.round(x - s.w / 2), Math.round(y - s.h / 2), s.w, s.h);
  };
  const drawMap = () => {
    const left = W - MAP - 16, top = 34;
    pen.drawImage(mapArt, left - 4, top - 4);
    for (const k of [...order].reverse()) if (k !== you) drawFace(k, left + onMap(k.x), top + onMap(k.y));
    // Yours goes on top, in a yellow ring
    const x = Math.round(left + onMap(you.x)), y = Math.round(top + onMap(you.y));
    for (const [color, r] of [['#180c1c', 9], ['#f8d838', 8]]) { pen.fillStyle = color; for (let j = -r; j <= r; j++) { const w = Math.round(Math.sqrt(r * r - j * j)); pen.fillRect(x - w, y + j, w * 2, 1); } }
    drawFace(you, x, y);
  };
  const PLACES = ['1ST', '2ND', '3RD', '4TH', '5TH', '6TH', '7TH', '8TH'], MEDALS = ['#f8d838', '#d0d8e8', '#e89850'];
  const drawIcon = (item, x, y) => {
    const s = SPRITES[`item-${item}`].sizes[0], [sx, sy] = s.at[0];
    pen.drawImage(sheet, sx, sy, s.w, s.h, Math.round(x - s.w / 2), Math.round(y - s.h / 2), s.w, s.h);
  };
  const drawSlot = () => { // what you're holding, top middle. It flickers through the items while choosing
    const x = Math.round(W / 2) - 15, y = 6, item = you.roll > 0 ? ITEM_NAMES[Math.floor(you.roll * 14) % 6] : you.item;
    pen.fillStyle = '#180c1c'; pen.fillRect(x + 1, y, 28, 30); pen.fillRect(x, y + 1, 30, 28);
    pen.fillStyle = you.item ? '#f8d838' : '#f0e8e0'; pen.fillRect(x + 1, y + 1, 28, 28);
    pen.fillStyle = '#5888c8'; pen.fillRect(x + 3, y + 3, 24, 24);
    if (item) drawIcon(item, x + 15, y + 15);
  };
  const drawSpill = (s, far, side) => { // milk on the ground, row by row like the ground itself
    const grow = Math.min(1, 0.3 + s.age * 4), r = s.r * grow;
    const from = Math.max(horizon + 1, Math.floor(horizon + EYE * LENS / (far + r))), to = Math.min(H, Math.ceil(horizon + EYE * LENS / Math.max(8, far - r)));
    for (const [color, part] of [['#a8b8d0', 1], ['#f8f8f8', 0.88]]) {
      pen.fillStyle = color;
      for (let y = from; y < to; y++) {
        const z = EYE * LENS / (y + 0.5 - horizon), d = (z - far) / (r * part);
        if (Math.abs(d) >= 1) continue;
        const w = Math.sqrt(1 - d * d) * r * part * (1 + 0.16 * Math.sin(d * 7 + s.seed)), scale2 = LENS / z;
        const x1 = Math.round(W / 2 + (side - w) * scale2), x2 = Math.round(W / 2 + (side + w * (1 + 0.12 * Math.cos(d * 9 + s.seed))) * scale2);
        pen.fillRect(x1, y, Math.max(1, x2 - x1), 1);
      }
    }
  };
  const drawLasso = (f, x, y, near, by) => { // a spinning loop, and the rope back to whoever threw it
    const [side, far] = by, loop = Math.max(2, 9 * near), cy = y - 16 * near;
    const dots = (color, size) => {
      pen.fillStyle = color;
      if (far > 16) {
        const x0 = W / 2 + side * LENS / far, y0 = horizon + (EYE - 16) * LENS / far, n = Math.min(400, Math.ceil(Math.max(Math.abs(x - x0), Math.abs(cy - y0))));
        for (let k = 0; k <= n; k++) pen.fillRect(Math.round(x0 + (x - x0) * k / n - size / 2), Math.round(y0 + (cy - y0) * k / n + Math.sin(k / n * Math.PI) * 5 - size / 2), size, size);
      }
      for (let a = 0; a < TAU; a += 0.5 / loop) pen.fillRect(Math.round(x + Math.cos(a) * loop - size / 2), Math.round(cy + Math.sin(a) * loop * 0.4 + Math.cos(a + f.age * 18) * loop * 0.12 - size / 2), size, size);
    };
    dots('#180c1c', 4); dots('#e6bc50', 2);
  };
  // The same kart picture, tinted gold for the cowbell
  const [goldArt, goldPen] = newCanvas(CELL.w, CELL.h);
  const drawGolden = (cow, kart, frame, x, y, zoom, lift) => {
    const image = pairing(cow, kart);
    if (!image) return;
    goldPen.globalCompositeOperation = 'source-over';
    goldPen.clearRect(0, 0, CELL.w, CELL.h);
    goldPen.drawImage(image, (frame % 8) * CELL.w, (frame >> 3) * CELL.h, CELL.w, CELL.h, 0, 0, CELL.w, CELL.h);
    goldPen.globalCompositeOperation = 'source-atop';
    goldPen.fillStyle = ['rgb(255 216 40 / 0.6)', 'rgb(255 250 200 / 0.6)', 'rgb(255 160 30 / 0.5)', 'rgb(255 216 40 / 0.35)'][calm ? 0 : Math.floor(performance.now() / 70) % 4];
    goldPen.fillRect(0, 0, CELL.w, CELL.h);
    pen.drawImage(goldArt, Math.round(x - CELL.w * zoom / 2), Math.round(y - (CELL.h - CELL.base) * zoom - lift), Math.max(1, Math.round(CELL.w * zoom)), Math.max(1, Math.round(CELL.h * zoom)));
  };
  const drawPlace = () => {
    const place = order.indexOf(you), color = MEDALS[place] || '#f8f8f8', number = lettering(PLACES[place][0], color, 5);
    pen.drawImage(number, 6, 7);
    pen.drawImage(lettering(PLACES[place].slice(1), color, 2), 36, 8);
    pen.drawImage(lettering(`LAP ${lapOf(you)}/${LAPS}`, '#f8f8f8', 1), 36, 30);
  };
  const timeText = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
  const drawResults = () => {
    pen.fillStyle = 'rgb(24 12 28 / 0.6)'; pen.fillRect(0, 0, W, H);
    const place = order.indexOf(you), row = tall() ? 25 : Math.min(19, Math.floor((H - 66) / 8)), wide = Math.min(W - 16, 200), left = Math.round((W - wide) / 2), top = tall() ? 64 : 31;
    write(place ? `${PLACES[place]} PLACE` : 'YOU WIN!', W / 2, tall() ? 24 : 7, { size: tall() ? 3 : 2, color: MEDALS[place] || '#f8f8f8' });
    order.forEach((k, n) => {
      const y = top + n * row, mine = k === you, color = mine ? PLAIN : '#f8f8f8', line = y + Math.round(row / 2) - 5;
      if (mine) { pen.fillStyle = '#f8d838'; pen.fillRect(left, y, wide, row - 1); }
      pen.drawImage(lettering(String(n + 1), mine ? PLAIN : MEDALS[n] || '#f8f8f8', 1), left + 5, line);
      drawFace(k, left + 28, y + row / 2 - 1);
      pen.drawImage(lettering(k.name, color, 1), left + 44, line);
      const time = lettering(k.done ? timeText(k.done) : '-:--.-', color, 1);
      pen.drawImage(time, left + wide - time.width - 4, line);
    });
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
    else if (b.id === 'item') { if (you.item && you.roll <= 0) drawIcon(you.item, cx, cy); else write('ITEM', cx, cy - 4, { color: PLAIN }); }
    else if (b.id === 'left' || b.id === 'right') { const m = b.id === 'left' ? -1 : 1; for (let j = 0; j < 12; j++) pen.fillRect(cx + (m > 0 ? j - 6 : 5 - j), cy - 11 + j, 1, 22 - j * 2); }
    else write(b.label, cx, cy - 4, { color: PLAIN });
  };

  // ---- The select screens ----
  // A picnic tablecloth slides by behind them
  const [cloth, clothPen] = newCanvas(32, 32);
  for (const [color, x, y, w, h] of [['#a82430', 0, 0, 32, 32], ['#c85050', 16, 0, 16, 16], ['#c85050', 0, 16, 16, 16], ['#e09890', 16, 16, 16, 16]]) { clothPen.fillStyle = color; clothPen.fillRect(x, y, w, h); }
  const box = (b, on) => {
    pen.fillStyle = '#180c1c';
    pen.fillRect(b.x + 1, b.y, b.w - 2, b.h); pen.fillRect(b.x, b.y + 1, b.w, b.h - 2);
    pen.fillStyle = on ? '#f8d838' : '#f0e8e0'; pen.fillRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
    pen.fillStyle = on ? '#fff0a0' : '#fffaf4'; pen.fillRect(b.x + 1, b.y + 1, b.w - 2, 1);
    pen.fillStyle = on ? '#c89018' : '#b0a4b0'; pen.fillRect(b.x + 1, b.y + b.h - 3, b.w - 2, 2);
  };
  const LABELS = ['SPEED', 'ACCELERATION', 'HANDLING'];
  const drawStats = (stats, x, y) => stats.forEach((v, k) => { // three rows of nine little blocks
    const label = lettering(LABELS[k], '#f8f8f8', 1);
    pen.drawImage(label, x, y + k * 11 - 1);
    for (let n = 0; n < 9; n++) {
      pen.fillStyle = '#180c1c'; pen.fillRect(x + 76 + n * 6, y + k * 11, 6, 8);
      pen.fillStyle = n < 5 + v ? ['#f86048', '#f8d838', '#70d048'][k] : '#604050'; pen.fillRect(x + 77 + n * 6, y + k * 11 + 1, 4, 6);
    }
  });
  const STATS_WIDTH = 130;
  const drawMenu = () => {
    const slide = calm ? 0 : Math.floor(performance.now() / 90) % 32;
    for (let y = slide - 32; y < H; y += 32) for (let x = slide - 32; x < W; x += 32) pen.drawImage(cloth, x, y);
    const middle = W / 2, spin = calm ? 0 : clock, cow = RACERS[picks.cow], kart = KARTS[picks.kart];
    const title = { level: 'PICK A SPEED', cow: 'PICK A COW', kart: 'PICK A KART' }[mode];
    write(title, middle, tall() ? 12 : 6, { size: 2, color: '#f8d838' });
    if (mode === 'level') {
      for (const s of levelSpots()) {
        const c = CLASSES[s.pick], on = s.pick === picks.level, y = s.y + s.h / 2;
        box(s, on);
        const name = lettering(c.name, PLAIN, 2);
        pen.drawImage(name, s.x + 10, Math.round(y - 8));
        write(c.cut, s.x + (tall() ? 106 : 118), y - 5, { color: RED });
        // Steaks: one, two or three
        for (let k = 0; k <= s.pick; k++) drawSteak(s.x + s.w - 14 - k * 11, y - 1, s.pick);
      }
    } else if (mode === 'cow') {
      const list = cowSpots();
      for (const s of list) box(s, s.pick === picks.cow);
      for (const s of list) {
        const on = s.pick === picks.cow, r = RACERS[s.pick];
        drawSprite(r.file, on ? (7 + Math.floor(spin * 9)) % 16 : 7, s.x + s.w / 2, s.y + s.h - 5, 1, on && !calm ? Math.abs(Math.sin(clock * 6)) * 3 : 0);
      }
      const below = list[7].y + list[7].h;
      if (tall()) {
        const y = H - 88;
        drawShadow(middle, y - 6, 36);
        drawSprite(cow.file, (7 + Math.floor(spin * 9)) % 16, middle, y, y - below > 104 ? 2 : 1);
        write(cow.name, middle, H - 80, { size: 1, color: '#f8d838' });
        drawStats(STATS[cow.file], Math.round(middle - STATS_WIDTH / 2), H - 67);
      } else {
        const y = below + Math.max(3, Math.round((H - below - 46) / 2));
        write(cow.name, middle, y, { color: '#f8d838' });
        drawStats(STATS[cow.file], Math.round(middle - STATS_WIDTH / 2), y + 12);
      }
    } else {
      const list = kartSpots();
      for (const s of list) box(s, s.pick === picks.kart);
      for (const s of list) drawKart(cow.file, KARTS[s.pick].file, 13, s.x + s.w / 2, s.y + s.h - 4, 0.5);
      // The live preview, turning on a patch of dirt
      const side = tall() ? middle : Math.round(W * 0.25) + 8, foot = tall() ? list[0].y - 16 : H - 52, room = foot - (tall() ? 30 : 24), big = room >= 120 ? 2 : 1;
      for (const [color, r, dy] of [['#180c1c', 45, 2], ['#805030', 44, 2], ['#c89058', 44, 0], ['#dcac70', 36, -1]]) {
        pen.fillStyle = color;
        const wide = r * big * 0.88, high = wide * 0.3;
        for (let j = -Math.floor(high); j <= high; j++) { const w = Math.round(wide * Math.sqrt(1 - (j / (high + 0.5)) ** 2)); pen.fillRect(side - w, foot - 8 + j + dy, w * 2, 1); }
      }
      drawShadow(side, foot - 6, 24 * big * cow.size);
      drawKart(cow.file, kart.file, (13 + Math.floor(spin * 12)) % 32, side, foot, big);
      const x = tall() ? Math.round(middle - STATS_WIDTH / 2) : Math.round(W * 0.75 - 5 - STATS_WIDTH / 2), y = list[5].y + list[5].h + 5;
      write(kart.name, x + STATS_WIDTH / 2, y, { color: '#f8d838' });
      drawStats(points(cow.file, kart.file), x, y + 13);
    }
    for (const b of buttons()) drawButton(b);
  };
  const drawSteak = (x, y, done) => { // a little T-bone, cooked to match
    const meat = ['#e85060', '#b84c3c', '#6c3824'][done];
    pen.fillStyle = '#180c1c'; pen.fillRect(x - 5, y - 5, 10, 11); pen.fillRect(x - 4, y - 6, 8, 13);
    pen.fillStyle = '#fce4cc'; pen.fillRect(x - 4, y - 5, 8, 11);
    pen.fillStyle = meat; pen.fillRect(x - 3, y - 3, 7, 8);
    pen.fillStyle = '#fce4cc'; pen.fillRect(x - 1, y - 3, 2, 6); pen.fillRect(x - 3, y - 4, 6, 2);
  };

  const draw = () => {
    if (!W) return;
    if (MENUS.includes(mode)) return drawMenu();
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
    // Items: spills lie flat, so they go under everything
    for (const s of spills) { const [side, far] = see(s.x, s.y); if (far > 14 && far < 900) drawSpill(s, far, side); }
    const spinning = performance.now() / 1000;
    for (const b of boxes) if (b.gone <= 0) { const [side, far] = see(b.x, b.y); if (far > 24 && far < 1300) list.push({ far, side, prop: { name: 'box', frame: calm ? 2 : Math.floor(spinning * 14) % 8, scale: 0.52, lift: 3 + Math.sin(spinning * 4 + b.x) * 1.5 } }); }
    for (const f of flying) { const [side, far] = see(f.x, f.y); if (far > 16) list.push(f.kind === 'patty' ? { far, side, prop: { name: 'item-patty', frame: 0, scale: 0.62, lift: 1 + Math.abs(Math.sin(f.age * 14)) * 5 } } : { far, side, rope: f }); }
    for (const s of spills) { const [side, far] = see(s.x, s.y); if (far > 24 && far < 900) list.push({ far, side, prop: { name: 'item-milk', frame: 0, scale: 0.42, lift: 0 } }); }
    // A herd runs around whoever called it, brown and black-and-white cows in a checkerboard
    for (const k of karts) if (k.herd > 0) for (const [front, wide, n] of [[20, -13, 0], [22, 12, 1], [2, -23, 2], [0, 23, 3], [-16, -15, 4], [-14, 17, 5]]) {
      const x = k.x + Math.cos(k.angle) * front - Math.sin(k.angle) * wide, y = k.y + Math.sin(k.angle) * front + Math.cos(k.angle) * wide, [side, far] = see(x, y);
      if (far > 34) list.push({ far, side, prop: { name: [0, 3, 4].includes(n) ? 'cow2' : 'cow1', turn: k.angle - Math.atan2(y - camera.y, x - camera.x), scale: 0.42, lift: Math.abs(Math.sin(spinning * 13 + n * 1.3)) * 5, shadow: 9 } });
    }
    const gate = GATE.map((g) => see(g.x, g.y)), gateFar = (gate[0][1] + gate[1][1]) / 2;
    if (Math.max(gate[0][1], gate[1][1]) > 14 && gateFar < 1500) list.push({ far: gateFar, gate });
    list.sort((a, b) => b.far - a.far);
    for (const { far, side, thing, fence: rail, gate: posts, kart, bit, prop, rope } of list) {
      if (posts) { drawGate(posts); continue; }
      if (rail) { drawFence(rail); continue; }
      const near = LENS / far, x = W / 2 + side * near, y = horizon + EYE * near;
      if (prop) {
        if (prop.shadow || prop.lift) drawShadow(x, y - 1, (prop.shadow || 6) * near);
        const frame = prop.turn === undefined ? prop.frame : ((Math.round(prop.turn / TAU * 16) % 16) + 16) % 16;
        drawSprite(prop.name, frame, x, y, near * prop.scale, prop.lift * near);
      } else if (rope) drawLasso(rope, x, y, near, see(rope.by.x, rope.by.y));
      else if (thing) {
        const n = SPRITES[thing.name].sizes[0].at.length;
        const toward = Math.atan2(thing.y - camera.y, thing.x - camera.x);
        const frame = thing === mill ? mill.frame || 0 : n > 1 ? ((Math.round((thing.angle - toward) / TAU * n) % n) + n) % n : 0;
        drawSprite(thing.name, frame, x, y, near * thing.scale);
      } else if (kart) {
        let zoom = near * KART;
        if (Math.abs(zoom - 1) < 0.07) zoom = 1; // your own kart, always pixel for pixel
        const toward = Math.atan2(kart.y - camera.y, kart.x - camera.x);
        const lean = kart.steer * 0.2 + kart.drift * 0.32 + (kart.spin > 0 ? (1 - (1 - kart.spin / SPIN) ** 0.6) * TAU * 2 : 0); // turns its nose further than it really goes, for show
        const frame = ((Math.round((kart.angle + lean - toward) / TAU * 32) % 32) + 32) % 32;
        const moving = Math.hypot(kart.vx, kart.vy) > 40 && kart.up === 0;
        const shake = moving ? (Math.floor(clock * (kart.onRoad ? 14 : 24) + kart.size * 9) & 1) * Math.max(1, zoom) * (kart.onRoad ? 0.5 : 1.2) : 0;
        drawShadow(x, y - 2 * zoom, 24 * zoom * kart.size);
        // Flickers for a moment after a spin-out, while nothing can hit it
        if (kart.safe > 0 && kart.spin <= 0 && kart.herd <= 0 && Math.floor(performance.now() / 60) % 3 === 0) continue;
        const golden = kart.bell > 0 && (kart.bell > 1.5 || Math.floor(kart.bell * 8) % 2); // blinks as it runs out
        (golden ? drawGolden : drawKart)(kart.cow, kart.kart, frame, x, y, zoom, kart.up * near + shake);
        const flames = () => drawFlames(x, y - kart.up * near, zoom, Math.min(1, kart.boost * 4) * (kart.popped < 0.15 ? 1.5 : 1));
        if (kart.boost > 0 && Math.cos(kart.angle - toward) > 0.3) flames();
      } else {
        const s = clamp(Math.round(bit.size * near), 1, 6);
        pen.fillStyle = bit.color;
        pen.fillRect(Math.round(x - s / 2), Math.round(y - bit.up * near - s), s, s);
      }
    }

    // Words and buttons
    if ((you.boost > 0 || you.herd > 0) && mode === 'race' && !calm) drawStreaks(Math.min(1, Math.max(you.boost, you.herd) * 3));
    if (mode === 'race' || mode === 'ready' || mode === 'paused') { drawPlace(); drawMap(); drawSlot(); }
    const newsAt = tall() ? 34 + MAP + 8 : horizon - 40; // clear of the map
    if (mode === 'race' && wrongWay > 0.8 && clock % 0.6 < 0.4) write('WRONG WAY!', W / 2, newsAt, { size: 2, color: '#f86048' });
    else if (news && mode === 'race') write(news.text, W / 2, newsAt, news);
    if (mode === 'finish') { if (resultsUp()) drawResults(); else write('FINISH!', W / 2, H * 0.12, { size: 4, color: '#f8d838' }); }
    if (mode === 'title') {
      const { w, h, at: [[sx, sy]] } = SPRITES.logo.sizes[0];
      pen.drawImage(sheet, sx, sy, w, h, Math.round((W - w) / 2), Math.round(H * (H > W ? 0.07 : 0.05)), w, h);
      if (calm || clock % 1 < 0.65) write(touch ? 'TAP TO START' : 'PRESS ENTER OR CLICK TO START', W / 2, H * (H > W ? 0.72 : 0.9), { color: '#f8d838' });
    } else if (mode === 'ready') {
      write(String(3 - Math.floor(Math.min(clock, 2.99))), W / 2, horizon - 46, { size: 5, color: '#f8d838' });
      if (!touch) { write('ARROW KEYS DRIVE', W / 2, H - 26); write('SPACE DRIFTS - X USES ITEMS', W / 2, H - 14); }
    }
    else if (mode === 'race' && clock < 1.1) write('MOOO!', W / 2, tall() ? 34 + MAP + 4 : horizon - 46, { size: tall() ? 4 : 5, color: '#f8f8f8' });
    if (mode === 'paused') { pen.fillStyle = 'rgb(24 12 28 / 0.55)'; pen.fillRect(0, 0, W, H); write('PAUSED', W / 2, H * 0.4 - 36, { size: 3, color: '#f8d838' }); }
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
    suitUp(); lineUp();
    enter('title');
    for (const k of karts) k.pace = 1;
    camera.angle = you.angle + Math.PI;
    update(0.001);
  };
  reset();
  return {
    open() { if (running) return; running = true; document.documentElement.classList.add('playing'); getSelection()?.removeAllRanges(); measure(); reset(); last = performance.now(); requestAnimationFrame(loop); },
    close() { running = false; document.documentElement.classList.remove('playing'); keys.clear(); fingers.clear(); canvas.style.cursor = ''; },
    // For testing from the browser's console
    debug: { karts, picks, boxes, useItem, get spills() { return spills; }, get flying() { return flying; }, camera, go, get order() { return order; }, get news() { return news; }, get you() { return you; }, path, ground, update, draw, get mode() { return mode; }, set mode(m) { mode = m; }, offTrack, stop() { running = false; } },
  };
};
