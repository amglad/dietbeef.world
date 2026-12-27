// The four BEEFKART tracks: where each one goes, what stands around it, and how its
// ground and horizon are painted. game.js calls buildTrack('farm') and so on.
//
// To add a track: write another entry like the ones below, put it in TRACKS, draw its
// scenery in make-sprites.mjs, then run make-previews.mjs for its picture on the
// track select screen.

export const SIZE = 2048;  // every track is this wide and high
export const EDGE = 60;    // how far the outer fence is from the edge
export const STEP = 8;     // distance between points along the track
export const CELLS = SIZE / 4;
export const LENS = 200;   // the camera's zoom: bigger = more zoomed in
export const AROUND = Math.round(LENS * Math.PI * 2); // width of the scenery on the horizon, once around
export const SPACE = 600;  // height of the starry backdrop, half above the horizon and half below
const BOX_LANES = [-0.72, -0.36, 0, 0.36, 0.72]; // five item boxes across the road

const TAU = Math.PI * 2;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const turnTo = (a) => a - TAU * Math.round(a / TAU); // the same angle, between half a turn left and right
export const randomFrom = (seed) => () => { // the same "random" numbers every time
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export const newCanvas = (w, h) => {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  return [canvas, canvas.getContext('2d')];
};
const ink = (h) => { // "#rrggbb" to the number a canvas stores, in 16-bit-console colors
  const [r, g, b] = [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16) & 0xf8);
  return (255 << 24 | b << 16 | g << 8 | r) >>> 0;
};
const blend = (a, b, t) => { // a mix of two such numbers
  const part = (shift) => ((a >>> shift & 255) + ((b >>> shift & 255) - (a >>> shift & 255)) * t) & 0xf8;
  return (255 << 24 | part(16) << 16 | part(8) << 8 | part(0)) >>> 0;
};
const noise = Float32Array.from({ length: 256 * 256 }, randomFrom(3));
const rough = (x, y, s) => { // soft random bumps, 0 to 1, about s wide
  const fx = x / s, fy = y / s, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
  const at = (a, b) => noise[((iy + b) & 255) << 8 | ((ix + a) & 255)];
  return (at(0, 0) * (1 - tx) + at(1, 0) * tx) * (1 - ty) + (at(0, 1) * (1 - tx) + at(1, 1) * tx) * ty;
};

// ---- Laying out the road ----
// A smooth curve through a list of points
const curve = (points) => {
  const fine = [], n = points.length;
  for (let k = 0; k < n; k++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map((j) => points[(k + j + n) % n]);
    for (let s = 0; s < 60; s++) {
      const t = s / 60;
      fine.push([0, 1].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3)));
    }
  }
  return fine;
};
// City streets: straight lines between the points, with rounded corners
const streets = (points, round) => {
  const n = points.length;
  return points.flatMap((p, k) => {
    const [from, to] = [points[(k + n - 1) % n], points[(k + 1) % n]].map(([x, y]) => { const l = Math.hypot(x - p[0], y - p[1]); return [(x - p[0]) / l, (y - p[1]) / l]; });
    if (Math.abs(from[0] * to[1] - from[1] * to[0]) < 0.01) return [p]; // straight on
    // A quarter circle that touches both streets
    const middle = [p[0] + (from[0] + to[0]) * round, p[1] + (from[1] + to[1]) * round];
    return Array.from({ length: 41 }, (_, j) => { const a = j / 40 * Math.PI / 2; return [0, 1].map((i) => middle[i] - to[i] * Math.cos(a) * round - from[i] * Math.sin(a) * round); });
  });
};
// The road as evenly spaced points, each with its direction and how tight it bends (plus = right)
const evenly = (fine) => {
  const out = [];
  let left = 0;
  for (let k = 0; k < fine.length; k++) {
    const [ax, ay] = fine[k], [bx, by] = fine[(k + 1) % fine.length], long = Math.hypot(bx - ax, by - ay);
    for (; left < long; left += STEP) out.push({ x: ax + (bx - ax) * left / long, y: ay + (by - ay) * left / long });
    left -= long;
  }
  const at = (k) => out[(k + out.length) % out.length];
  out.forEach((p, k) => { p.angle = Math.atan2(at(k + 1).y - at(k - 1).y, at(k + 1).x - at(k - 1).x); });
  out.forEach((p, k) => { p.bend = turnTo(at(k + 6).angle - at(k - 6).angle) / (12 * STEP); });
  return out;
};

const layOut = (plan) => {
  const path = evenly(plan.route), N = path.length, { road } = plan;
  const pathAt = (k) => path[((Math.round(k) % N) + N) % N];
  // The nearest track point to every 4x4 patch of ground (-1 = far from the track)
  const nearest = new Int16Array(CELLS * CELLS).fill(-1), best = new Float32Array(CELLS * CELLS).fill(1e9), reach = 30;
  path.forEach((p, k) => {
    const cx = Math.floor(p.x / 4), cy = Math.floor(p.y / 4);
    for (let y = Math.max(0, cy - reach); y <= Math.min(CELLS - 1, cy + reach); y++) for (let x = Math.max(0, cx - reach); x <= Math.min(CELLS - 1, cx + reach); x++) {
      const d = (x * 4 + 2 - p.x) ** 2 + (y * 4 + 2 - p.y) ** 2;
      if (d < best[y * CELLS + x]) { best[y * CELLS + x] = d; nearest[y * CELLS + x] = k; }
    }
  });
  // How far a spot is from the middle of the track: plus = right of it
  const offTrack = (x, y) => {
    if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return 999;
    const k = nearest[(y >> 2) * CELLS + (x >> 2)];
    if (k < 0) return 999;
    const p = path[k];
    return -(x - p.x) * Math.sin(p.angle) + (y - p.y) * Math.cos(p.angle);
  };
  const beside = (k, m) => { const p = pathAt(k); return { x: p.x - Math.sin(p.angle) * m, y: p.y + Math.cos(p.angle) * m }; };

  const things = [];   // pictures standing on the ground
  const solids = [];   // round things karts bounce off
  const fences = [];   // fence pieces, post to post
  const pens = [];     // rectangles karts can't enter
  const place = (name, x, y, { scale = 1, angle = 0, solid = 0, ...more } = {}) => {
    const thing = { name, x, y, scale, angle, ...more };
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
  const outerFence = () => fence([[EDGE, EDGE], [SIZE - EDGE, EDGE], [SIZE - EDGE, SIZE - EDGE], [EDGE, SIZE - EDGE], [EDGE, EDGE]]);
  const pen = (x1, y1, x2, y2) => { pens.push([x1, y1, x2, y2]); fence([[x1, y1], [x2, y1], [x2, y2], [x1, y2], [x1, y1]]); };
  // Spots around the outside of the tight corners, a little way off the road
  const outsides = (tight, every, off, put) => {
    for (let k = 0; k < N; k += every) {
      const p = path[k];
      if (Math.abs(p.bend) < tight) continue;
      const { x, y } = beside(k, -Math.sign(p.bend) * (road + off));
      if (Math.abs(offTrack(x, y)) > road + off - 6 && x > EDGE + 14 && y > EDGE + 14 && x < SIZE - EDGE - 14 && y < SIZE - EDGE - 14) put(x, y, p, k);
    }
  };
  // Is there room here? (a circle this big, clear of the road, the finish line and everything else)
  const clear = (x, y, room) => {
    const d = Math.min(...[[0, 0], [room, 0], [-room, 0], [0, room], [0, -room]].map(([a, b]) => Math.abs(offTrack(x + a, y + b))));
    return d > road + 14 && gate.every((g) => Math.hypot(g.x - x, g.y - y) > room + 30) && (!plan.pond || Math.hypot(x - plan.pond.x, y - plan.pond.y) > plan.pond.r + room) && things.every((t) => Math.hypot(t.x - x, t.y - y) > room + 16);
  };
  // The finish line's banner hangs between two posts, either side of path[0]
  const gate = [-1, 1].map((m) => beside(0, m * (road + 9)));
  for (const g of gate) solids.push({ ...g, r: 4 });
  const boxes = plan.boxRows.flatMap((part) => BOX_LANES.map((side) => ({ ...beside(Math.round(part * N), side * road), gone: 0 })));
  const t = { ...plan, path, N, pathAt, nearest, offTrack, beside, things, solids, fences, pens, gate, boxes };
  plan.furnish(t, { place, fence, outerFence, pen, outsides, clear, road });
  return t;
};

// ---- Painting the ground, seen from above ----
// Only the track in use is kept, and the next one is painted over it: big pictures
// add up quickly on a phone.
const ground = [];
for (let size = SIZE; size >= 128; size /= 2) ground.push({ size, map: new Uint32Array(size * size), beyond: new Uint32Array((size / 16) ** 2) });
const paintGround = (t) => {
  const { map, beyond } = ground[0], { path, nearest, road } = t;
  // Go over the road and what's beside it. paint gets: spot, distance right of the
  // middle, distance along, and the nearest track point. It gives a color, or nothing
  const along = (wide, paint) => {
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const k = nearest[(y >> 2) * CELLS + (x >> 2)];
      if (k < 0) continue;
      const p = path[k], cos = Math.cos(p.angle), sin = Math.sin(p.angle), dx = x - p.x, dy = y - p.y, side = dy * cos - dx * sin;
      if (Math.abs(side) > wide) continue;
      const c = paint(x, y, side, k * STEP + dx * cos + dy * sin, p);
      if (c !== undefined) map[y * SIZE + x] = c;
    }
  };
  // Something with a wobbly round edge: paint gets the distance from its middle, 1 = the rim
  const blob = (cx, cy, r, paint, wobble = 0.24) => {
    const far = Math.ceil(r * 1.4);
    for (let y = Math.max(0, Math.round(cy - far)); y < Math.min(SIZE, cy + far); y++) for (let x = Math.max(0, Math.round(cx - far)); x < Math.min(SIZE, cx + far); x++) {
      const c = paint(Math.hypot(x - cx, y - cy) / r + (rough(x, y, r * 0.5) - 0.5) * wobble, x, y, map[y * SIZE + x]);
      if (c !== undefined) map[y * SIZE + x] = c;
    }
  };
  t.paint(map, { along, blob, t });
  // The start line: cowhide, framed in black
  const s = path[0], white = ink('#f8f0e8'), black = ink('#282430');
  for (let a = -16; a < 16; a += 0.5) for (let b = -road + 2; b < road - 2; b += 0.5) {
    const x = Math.round(s.x + Math.cos(s.angle) * a - Math.sin(s.angle) * b), y = Math.round(s.y + Math.sin(s.angle) * a + Math.cos(s.angle) * b);
    map[y * SIZE + x] = Math.abs(a) > 13 ? black : rough(x + 9, y + 31, 11) > 0.53 ? black : white;
  }
  // What lies past the edge, over and over: a square of its own, or a corner of the map
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) beyond[y * 128 + x] = t.beyond ? t.beyond(x, y) : map[y * SIZE + x];
  // Smaller copies for far-away ground, so it doesn't sparkle. (0 is a hole: empty space)
  const shrink = (from, to, size) => {
    const w = size * 2;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const all = [from[y * 2 * w + x * 2], from[y * 2 * w + x * 2 + 1], from[(y * 2 + 1) * w + x * 2], from[(y * 2 + 1) * w + x * 2 + 1]];
      if (all[0] && all[1] && all[2] && all[3]) {
        const [a, b, c, d] = all;
        to[y * size + x] = (255 << 24 | ((a >>> 16 & 255) + (b >>> 16 & 255) + (c >>> 16 & 255) + (d >>> 16 & 255) >> 2) << 16 | ((a >>> 8 & 255) + (b >>> 8 & 255) + (c >>> 8 & 255) + (d >>> 8 & 255) >> 2) << 8 | ((a & 255) + (b & 255) + (c & 255) + (d & 255) >> 2)) >>> 0;
      } else {
        const some = all.filter(Boolean);
        to[y * size + x] = some.length > 1 ? some[(x + y) % some.length] : 0;
      }
    }
  };
  for (let k = 1; k < ground.length; k++) { shrink(ground[k - 1].map, ground[k].map, ground[k].size); shrink(ground[k - 1].beyond, ground[k].beyond, ground[k].size / 16); }
  return ground;
};

// ---- Things for the horizon ----
const paintClouds = (colors = ['#a8c8f0', '#d8e8f8', '#f8f8f8']) => {
  const [canvas, pen] = newCanvas(AROUND, 130), random = randomFrom(21);
  for (let k = 0; k < 15; k++) {
    const cx = (k + random() * 0.7) / 15 * AROUND, cy = 14 + random() * 88, size = 0.6 + random() * 0.8;
    const puffs = Array.from({ length: 7 }, (_, j) => [(j - 3) * 8 * size + random() * 4, -Math.cos((j - 3) / 2.4) * 5 * size, (4 + random() * 6) * size]);
    for (const [color, dy, shrink] of [[colors[0], 2, 0], [colors[1], 0, 0], [colors[2], -2, 1.5]]) for (const [x, y, r] of puffs) for (let j = -Math.ceil(r); j <= r * 0.45; j++) {
      const w = Math.round(Math.sqrt(Math.max(0, (r - shrink) ** 2 - j * j)));
      pen.fillStyle = color;
      for (const lap of [-AROUND, 0, AROUND]) if (w) pen.fillRect(Math.round(cx + x) - w + lap, Math.round(cy + y + j + dy), w * 2, 1);
    }
  }
  return canvas;
};

const wave = (x, parts) => parts.reduce((sum, [n, size, start]) => sum + Math.sin(x / AROUND * TAU * n + start) * size, 0);

// ==== 1. The cow farm ====
const farmHills = () => {
  const [canvas, pen] = newCanvas(AROUND, 64), random = randomFrom(5);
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

const FIELDS = [ // painted on the ground: ploughed soil, or rows of crops
  { x1: 470, y1: 480, x2: 760, y2: 700, kind: 'crop' }, { x1: 1060, y1: 90, x2: 1240, y2: 420, kind: 'crop' },
  { x1: 1860, y1: 800, x2: 1980, y2: 1200, kind: 'soil' }, { x1: 1330, y1: 1300, x2: 1560, y2: 1520, kind: 'soil' },
  { x1: 780, y1: 1650, x2: 1060, y2: 1960, kind: 'crop' }, { x1: 1500, y1: 440, x2: 1660, y2: 660, kind: 'crop' },
];
const FARM = {
  id: 'farm', name: 'COW FARM', road: 58,
  rough: 0.5, // top speed off the road, compared to on it
  route: curve([
    [290, 1240], [290, 900], [290, 560], [410, 310], [680, 230], [890, 370], [970, 600], [1150, 690], [1310, 540],
    [1400, 310], [1630, 230], [1810, 410], [1790, 700], [1590, 900], [1530, 1120], [1730, 1320], [1780, 1590],
    [1560, 1800], [1290, 1730], [1130, 1500], [900, 1400], [710, 1540], [600, 1750], [410, 1800], [290, 1600],
  ]),
  boxRows: [0.31, 0.72], // where the two sets of item boxes are, as parts of a lap
  pond: { x: 1080, y: 1190, r: 84 },
  dust: ['#dcac70', '#e8c890', '#b47c48'], clods: ['#3c8c2c', '#88cc48', '#805030'],
  rails: ['#48404c', '#f0e8e0', '#b8b0bc'],
  sky: ['#2058d8', '#2868e0', '#3078e8', '#4088f0', '#5098f0', '#68a8f0', '#80b8f8', '#a0c8f8', '#c0d8f8', '#d8e8f8'],
  hills: farmHills, clouds: () => paintClouds(),
  furnish(t, { place, outerFence, pen, clear, road }) {
    const { path, N, solids, pens, offTrack } = t;
    const random = randomFrom(12);
    outerFence();
    // The farmyard in the middle
    place('barn', 760, 900, { scale: 1.45, angle: 0.5 });
    for (const m of [-42, 0, 42]) solids.push({ x: 760 + Math.cos(0.5) * m, y: 900 + Math.sin(0.5) * m, r: 44 });
    place('silo', 872, 830, { scale: 1.35, solid: 24 });
    place('silo', 912, 866, { scale: 1.15, solid: 21 });
    t.mill = place('windmill', 1290, 960, { scale: 1.25, solid: 18 });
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
      const m = -Math.sign(p.bend) * (road + 26), x = p.x - Math.sin(p.angle) * m, y = p.y + Math.cos(p.angle) * m;
      if (Math.abs(offTrack(x, y)) > road + 20 && x > EDGE + 14 && y > EDGE + 14 && x < SIZE - EDGE - 14 && y < SIZE - EDGE - 14) place('bale', x, y, { scale: 0.62, angle: p.angle + Math.PI / 2, solid: 10 });
    }
    for (const [x, y] of [[205, 700], [1010, 290], [1900, 1420], [1200, 1330], [800, 1300]]) if (clear(x, y, 10)) place('sign', x, y, { scale: 0.85, solid: 14 });
    // Corn in the crop fields, and trees anywhere there's room
    for (const f of FIELDS) if (f.kind === 'crop') for (let y = f.y1 + 14; y < f.y2; y += 32) for (let x = f.x1 + 12; x < f.x2; x += 26) if (clear(x, y, 4) || Math.abs(offTrack(x, y)) > road + 14) place('corn', x, y, { scale: 0.72 });
    const inside = (x, y, [x1, y1, x2, y2]) => x > x1 - 20 && x < x2 + 20 && y > y1 - 20 && y < y2 + 20;
    for (let k = 0, planted = 0; k < 3000 && planted < 85; k++) {
      const x = 90 + random() * (SIZE - 180), y = 90 + random() * (SIZE - 180);
      if (!clear(x, y, 26) || pens.some((p) => inside(x, y, p)) || FIELDS.some((f) => inside(x, y, [f.x1, f.y1, f.x2, f.y2])) || Math.hypot(x - 840, y - 930) < 190) continue;
      place(random() < 0.5 ? 'tree1' : 'tree2', x, y, { scale: 0.95, solid: 9 });
      planted++;
    }
  },
  paint(map, { along, t }) {
    const pond = FARM.pond, ROAD = t.road, random = randomFrom(3);
    for (let k = 0; k < 65536; k++) random(); // (keeps the flowers where they've always been)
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
    for (let y = pond.y - 120; y < pond.y + 120; y++) for (let x = pond.x - 120; x < pond.x + 120; x++) {
      const d = Math.hypot(x - pond.x, y - pond.y) + rough(x, y, 20) * 14 - 7;
      if (d < pond.r + 9) map[y * SIZE + x] = d > pond.r ? mud : rough(x, y * 3, 14) > 0.76 ? shine : water[(y >> 3) & 1];
    }
    for (let k = 0; k < 900; k++) { // little flowers
      const x = 4 + Math.floor(random() * (SIZE - 8)), y = 4 + Math.floor(random() * (SIZE - 8)), c = flowers[k % 3];
      if (!grass.includes(map[y * SIZE + x])) continue;
      for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) map[(y + b) * SIZE + x + a] = c;
    }

    // The dirt track
    along(ROAD + 12, (x, y, side, along, p) => {
      const d = Math.abs(side) + (rough(x, y, 7) - 0.5) * 9;
      if (d > ROAD + 5) return;
      if (d > ROAD + 2) return rim;
      if (d > ROAD - 2) return bank;
      let c;
      const r = rough(x, y, 4), wear = rough(along, side, 26);
      c = r > 0.8 ? damp : r < 0.17 ? dust : dirt;
      for (const lane of [-30, -14, 14, 30]) if (Math.abs(side - lane - (wear - 0.5) * 10) < 2.4 && rough(along, lane * 9, 13) > 0.36) c = rut;
      // Cowhide curbs on the inside of corners
      const inner = side * Math.sign(p.bend);
      if (Math.abs(p.bend) > 0.0042 && inner > ROAD - 13) c = inner < ROAD - 11 ? bank : rough(x + 77, y, 9) > 0.52 ? black : white;

      return c;
    });
  },
};

// ==== 2. Backyard Cookout: racing across a giant picnic table at sunset ====
const cookoutHorizon = () => { // the garden fence, with houses and trees behind it
  const [canvas, pen] = newCanvas(AROUND, 64), random = randomFrom(8);
  for (let x = 0; x < AROUND; x++) { // far trees
    const h = Math.round(35 + wave(x, [[5, 6, 1], [11, 4, 2], [23, 2, 0]]));
    pen.fillStyle = '#583060'; pen.fillRect(x, 64 - h, 1, h);
    pen.fillStyle = '#804068'; pen.fillRect(x, 64 - h, 1, 2);
  }
  for (const [x, wall, roof] of [[90, '#b86868', '#582848'], [390, '#c88868', '#483058'], [700, '#a86080', '#502848'], [1010, '#c87860', '#583050']]) {
    pen.fillStyle = '#381838'; pen.fillRect(x - 1, 24, 76, 40);
    pen.fillStyle = wall; pen.fillRect(x, 25, 74, 39);
    pen.fillStyle = roof; for (let j = 0; j < 20; j++) pen.fillRect(x - 6 + j * 1.5 | 0, 24 - j, 86 - j * 3, 1);
    pen.fillRect(x + 54, 0, 9, 18);
    for (const w of [10, 30, 50]) { pen.fillStyle = '#381838'; pen.fillRect(x + w, 31, 14, 12); pen.fillStyle = '#f8d868'; pen.fillRect(x + w + 1, 32, 12, 10); pen.fillStyle = wall; pen.fillRect(x + w + 6, 32, 2, 10); }
  }
  for (let k = 0; k < 26; k++) { // bushes
    const x = random() * AROUND, r = 7 + random() * 8;
    for (let dy = -r; dy <= 20; dy++) { const w = dy < 0 ? Math.sqrt(r * r - dy * dy) : r; pen.fillStyle = dy < -r / 3 ? '#786048' : '#504040'; pen.fillRect(Math.round(x - w), Math.round(50 + dy), Math.round(w * 2), 1); }
  }
  for (let x = 0; x < AROUND; x++) { // the fence: pointed planks
    const at = x % 11, top = 41 + Math.max(0, Math.abs(at - 5) - 2) * 2;
    if (at === 10) { pen.fillStyle = '#48283c'; pen.fillRect(x, 48, 1, 16); continue; }
    pen.fillStyle = at < 2 ? '#e09868' : at > 7 ? '#98584c' : '#c07858'; pen.fillRect(x, top, 1, 64 - top);
    pen.fillStyle = '#48283c'; pen.fillRect(x, top - 1, 1, 1);
  }
  return canvas;
};
const SAUCES = [ // puddles on the road that make karts slide: part of a lap, side, size, sauce
  [0.13, 0.4, 24, 'ketchup'], [0.225, -0.45, 22, 'mustard'], [0.36, 0.1, 25, 'ketchup'], [0.475, 0.5, 22, 'mustard'], [0.585, -0.4, 25, 'ketchup'], [0.665, 0.35, 22, 'mustard'], [0.86, -0.3, 25, 'ketchup'],
];
const COOKOUT = {
  id: 'cookout', name: 'BACKYARD COOKOUT', road: 58, rough: 0.52, sheet: true,
  route: curve([
    [1760, 1250], [1760, 850], [1720, 480], [1480, 270], [1180, 300], [960, 470], [700, 330], [430, 260], [250, 460], [330, 730], [600, 820], [880, 760], [1180, 740],
    [1400, 900], [1360, 1180], [1080, 1270], [760, 1180], [440, 1150], [250, 1360], [310, 1660], [590, 1790], [900, 1700], [1150, 1560], [1420, 1650], [1650, 1760], [1780, 1560],
  ]),
  boxRows: [0.29, 0.77],
  dust: ['#f8f0e8', '#e89890', '#d8c8b8'], clods: ['#d89858', '#a86838', '#f0c888'],
  rails: ['#58301c', '#e8b878', '#a87040'],
  sky: ['#402868', '#583078', '#783880', '#984880', '#b85878', '#d86c68', '#f08858', '#f8a858', '#f8c868', '#f8e090'],
  hills: cookoutHorizon, clouds: () => paintClouds(['#a04878', '#e07878', '#f8b088']),
  furnish(t, { place, outerFence, outsides, clear }) {
    const random = randomFrom(44), { N, beside } = t;
    outerFence();
    t.slicks = SAUCES.map(([part, side, r, sauce]) => ({ ...beside(part * N, side * t.road), r, sauce }));
    // The grill, smoking away in the middle
    t.smoke = { ...place('grill', 1130, 1010, { scale: 1.3 }), up: 170 };
    for (const [x, y] of [[-50, 26], [50, 26], [0, -48]]) t.solids.push({ x: 1130 + x, y: 1010 + y, r: 26 });
    t.solids.push({ x: 1130, y: 1010, r: 52 });
    // Big things to steer around, close to the road
    const big = [['ketchup', 1.15, 26], ['burger', 1.05, 42], ['soda', 1.1, 25], ['mustard', 1.15, 26], ['cob', 1.05, 30], ['party', 1.1, 24], ['hotdog', 1.1, 32], ['melon', 1.15, 36], ['shaker', 1.05, 20]];
    let n = 0;
    outsides(0.0042, 9, 52, (x, y) => {
      const [name, scale, solid] = big[n++ % big.length];
      if (clear(x, y, solid - 6)) place(name, x, y, { scale, angle: random() * TAU, solid });
    });
    for (let k = 0; k < 4000 && n < 62; k++) {
      const x = 110 + random() * (SIZE - 220), y = 110 + random() * (SIZE - 220), [name, scale, solid] = big[n % big.length];
      if (Math.hypot(x - 1130, y - 1010) < 150 || !clear(x, y, solid + 22)) continue;
      place(name, x, y, { scale, angle: random() * TAU, solid }); n++;
    }
    // Ants marching past with crumbs, and cows who came for the food
    for (let k = 0; k < 9; k++) place('ant', 690 + k * 34, 560 + Math.sin(k * 0.7) * 22, { scale: 0.5, angle: 0.2 });
    for (let k = 0; k < 9; k++) place('ant', 560 + k * 34, 1420 + Math.sin(k * 0.8) * 24, { scale: 0.5, angle: 0 });
    for (let k = 0, put = 0; k < 900 && put < 24; k++) {
      const { x, y } = beside(random() * N, (random() < 0.5 ? -1 : 1) * (t.road + 26 + random() * 30));
      if (x > 90 && y > 90 && x < SIZE - 90 && y < SIZE - 90 && clear(x, y, 8)) { put++; place(random() < 0.5 ? 'cow1' : 'cow2', x, y, { scale: 0.5, angle: random() * TAU }); }
    }
  },
  paint(map, { along, blob, t }) {
    const wood = ['#b87440', '#c08048', '#b06c3c', '#c48850'].map(ink), seam = ink('#6c3c24'), grain = ink('#a06034'), shine = ink('#d89c60'), lawn = [ink('#507838'), ink('#486c34')];
    for (let y = 0; y < SIZE; y++) {
      const plank = y >> 6, shift = plank * 397 % 700;
      for (let x = 0; x < SIZE; x++) {
        let c;
        if (x < 40 || y < 40 || x >= SIZE - 40 || y >= SIZE - 40) c = Math.min(x, y, SIZE - x, SIZE - y) > 32 ? seam : lawn[(x >> 5) + (y >> 5) & 1];
        else if (y % 64 < 2 || (x + shift) % 700 < 2) c = seam;
        else {
          const v = rough(x / 9, y + plank * 31, 3.2);
          c = v > 0.74 ? grain : v < 0.16 ? shine : wood[(plank * 7 + ((x + shift) / 700 | 0) * 3) & 3];
        }
        map[y * SIZE + x] = c;
      }
    }
    // Plates and napkins, laid flat
    const china = ink('#f4f0f0'), rim = ink('#5078c8'), dip = ink('#d8d4e0'), dark = ink('#8c5030'), fat = ink('#f8dcc0'), meat = ink('#a04430'), char = ink('#6c2c24');
    const { path } = t, free = (x, y, r) => path.every((p) => Math.hypot(p.x - x, p.y - y) > r + t.road + 12);
    for (const [x, y] of [[1480, 560], [500, 560], [560, 980], [1560, 1330], [620, 1480], [1180, 1840], [1580, 1000]]) {
      const r = [110, 95, 80, 66].find((v) => free(x, y, v));
      if (!r) continue;
      blob(x + 5, y + 7, r, (d) => (d < 1 ? dark : undefined), 0);
      blob(x, y, r, (d, px, py) => (d > 1 ? undefined : d > 0.95 ? dip : d > 0.86 ? rim : d > 0.68 && d < 0.71 ? dip : china), 0);
      blob(x, y, r * 0.5, (d, px, py) => (d > 1 ? undefined : d > 0.86 ? fat : (px + py) % 22 < 5 ? char : meat), 0.5);
    }
    const cloth = [ink('#5888c8'), ink('#90b4e0')];
    for (const [x, y] of [[1590, 640], [860, 980], [1000, 1420], [470, 1690], [130, 900]]) if (free(x, y, 70)) for (let b = -50; b < 50; b++) for (let a = -50; a < 50; a++) map[(y + b) * SIZE + x + a] = Math.max(Math.abs(a), Math.abs(b)) > 47 ? cloth[1] : cloth[(a + 50 >> 3) % 3 === 0 || (b + 50 >> 3) % 3 === 0 ? 1 : 0];
    // The road is a red checked tablecloth with a lace edge
    const checks = [ink('#f8f0e8'), ink('#e48c84'), ink('#c83840')], lace = ink('#f8f4f0'), hole = ink('#d0b8b0'), under = ink('#7c4428'), R = t.road;
    along(R + 12, (x, y, side, far) => {
      const d = Math.abs(side), edge = R + 1 + Math.abs(Math.sin(far * Math.PI / 14)) * 5;
      if (d > edge + 3) return;
      if (d > edge) return under;
      if (d > R - 7) return d > R - 3 && Math.hypot((far % 14) - 7, d - R) < 2.2 ? hole : d < R - 5.6 ? hole : lace;
      const on = (Math.floor((side + 1000) / 14.5) + 1 & 1) + (Math.floor(far / 14.5) & 1);
      const c = checks[on];
      return rough(x, y, 3) > 0.86 ? blend(c, hole, 0.5) : c;
    });
    const paints = { ketchup: ['#7c1018', '#c81c20', '#f87058'], mustard: ['#a86810', '#f0b820', '#f8e890'] };
    for (const s of t.slicks) {
      const [line, sauce, gleam] = paints[s.sauce].map(ink), a = randomFrom(Math.round(s.x));
      const paint = (d, x, y) => (d > 1.12 ? undefined : d > 1 ? line : rough(x, y * 2, 9) > 0.8 ? gleam : sauce);
      blob(s.x, s.y, s.r, paint, 0.5);
      for (let k = 0; k < 5; k++) { const at = a() * TAU, far = s.r * (1.25 + a() * 0.5); blob(s.x + Math.cos(at) * far, s.y + Math.sin(at) * far, 3 + a() * 3, paint, 0.2); }
    }
  },
};

// ==== 3. Midnight Butcher: neon, wet streets and tight corners ====
const cityHorizon = () => {
  const [canvas, pen] = newCanvas(AROUND, 64), random = randomFrom(31);
  for (const [color, lit, low, high, chance] of [['#302868', '#7868b0', 26, 34, 0.1], ['#1c1c48', '#f8c850', 10, 32, 0.3]]) for (let x = 0; x < AROUND;) {
    const w = Math.min(AROUND - x, 13 + Math.floor(random() * 20)), h = low + Math.floor(random() * high);
    pen.fillStyle = color; pen.fillRect(x, 64 - h, w - 1, h);
    if (random() < 0.4) pen.fillRect(x + (w >> 1), 64 - h - 6, 1, 6);
    for (let b = 64 - h + 3; b < 62; b += 4) for (let a = x + 2; a < x + w - 3; a += 3) if (random() < chance) { pen.fillStyle = random() < 0.12 ? '#f850a0' : random() < 0.12 ? '#50e0f8' : lit; pen.fillRect(a, b, 1, 2); }
    x += w;
  }
  return canvas;
};
const nightSky = () => { // stars, and a moon with a cow's spots
  const [canvas, pen] = newCanvas(AROUND, 130), random = randomFrom(77);
  for (let k = 0; k < 150; k++) { pen.fillStyle = ['#f8f8f8', '#a898e0', '#7868b8'][k % 3]; pen.fillRect(random() * AROUND | 0, random() * 100 | 0, k % 17 ? 1 : 2, k % 17 ? 1 : 2); }
  const cx = 330, cy = 40, r = 21;
  for (let y = -r - 3; y <= r + 3; y++) for (let x = -r - 3; x <= r + 3; x++) {
    const d = Math.hypot(x, y);
    if (d > r + 2.5) continue;
    pen.fillStyle = d > r ? '#58489c' : rough(x + 60, y + 60, 10) > 0.56 ? '#585070' : d > r - 2 && x + y > 0 ? '#c8c0d8' : '#f8f4e8';
    pen.fillRect(cx + x, cy + y, 1, 1);
  }
  return canvas;
};
const BUTCHER = {
  id: 'butcher', name: 'MIDNIGHT BUTCHER', road: 56, rough: 0.62, sheet: true, still: true, // (still: the sky doesn't drift)
  route: streets([[250, 1000], [250, 300], [800, 300], [800, 750], [1250, 750], [1250, 250], [1790, 250], [1790, 1050], [1350, 1050], [1350, 1400], [1790, 1400], [1790, 1790], [700, 1790], [700, 1300], [250, 1300]], 112),
  boxRows: [0.235, 0.705],
  dust: ['#90b8e8', '#c8d8f8', '#f878c0'], clods: ['#a098c0', '#787098', '#c8c0e0'],
  rails: ['#281c48', '#8880b0', '#585080'],
  sky: ['#100c30', '#141038', '#181440', '#201848', '#281c58', '#342064', '#442870', '#58307c', '#703884', '#884088'],
  hills: cityHorizon, clouds: nightSky,
  furnish(t, { place, outsides }) {
    const random = randomFrom(19), { N, path, beside, offTrack, pens, gate, road } = t;
    // Buildings: line both sides of every street, then fill in one row behind
    const half = 47, walk = 30, built = [];
    // How close a building here would be to the middle of the road (-1 = too close or too far to matter)
    const gap = (x, y, close, far) => {
      let least = 1e9;
      const from = (k) => Math.hypot(Math.max(0, Math.abs(path[k].x - x) - half), Math.max(0, Math.abs(path[k].y - y) - half));
      for (let k = 0; k < N; k += 12) { const d = from(k); if (d < close) return -1; if (d < least) least = d; } // (a quick look first)
      if (least > far + 60) return -1;
      for (let k = 0; k < N; k += 2) { const d = from(k); if (d < close) return -1; if (d < least) least = d; }
      return least > far ? -1 : least;
    };
    for (const reach of [6, 100]) for (let y = 40; y < SIZE - 20; y += 6) for (let x = 40; x < SIZE - 20; x += 6) {
      if (built.some((b) => Math.abs(b.x - x) < half * 2 + 3 && Math.abs(b.y - y) < half * 2 + 3)) continue;
      if (gap(x, y, road + walk, road + walk + reach) < 0) continue;
      built.push({ x, y, near: reach === 6 });
    }
    built.forEach((b, k) => {
      const p = path.reduce((a, q) => (Math.hypot(q.x - b.x, q.y - b.y) < Math.hypot(a.x - b.x, a.y - b.y) ? q : a));
      const angle = Math.round(Math.atan2(p.y - b.y, p.x - b.x) / (TAU / 4)) * TAU / 4; // facing the street
      const kind = b.near ? ['shop', 'brick', 'shop', 'tower', 'brick'][Math.floor(random() * 5)] : ['tower', 'brick', 'tower'][k % 3];
      place(kind, b.x, b.y, { scale: kind === 'shop' ? 1.08 : 1.18, angle });
      pens.push([b.x - half + 2, b.y - half + 2, b.x + half - 2, b.y + half - 2]);
    });
    // Street lamps, each with a pool of light under it
    t.lamps = [];
    for (let k = 9; k < N - 6; k += 19) {
      if (Math.abs(path[k].bend) > 0.002) continue;
      const m = k % 2 ? 1 : -1, { x, y } = beside(k, m * (road + 9));
      if (gate.some((g) => Math.hypot(g.x - x, g.y - y) < 40)) continue;
      place('lamp', x, y, { angle: path[k].angle, solid: 3 });
      t.lamps.push(beside(k, m * (road - 14)));
    }
    // A neon sign and some cones at every corner
    const free = (x, y, room) => t.things.every((o) => Math.hypot(o.x - x, o.y - y) > (['shop', 'brick', 'tower'].includes(o.name) ? 40 : room));
    outsides(0.0086, 5, 16, (x, y) => { if (free(x, y, 20)) place('cone', x, y, { scale: 0.62 }); });
    for (let k = 0; k < N; k++) if (Math.abs(path[k].bend) > 0.0085 && Math.abs(path[(k + N - 1) % N].bend) <= 0.0085) {
      const { x, y } = beside(k + 9, -Math.sign(path[k].bend) * (road + 24));
      place('neon', x, y, { scale: 0.72, solid: 12 });
    }
    // Everything else on the pavements
    for (let k = 0, put = 0; k < 1500 && put < 64; k++) {
      const at = Math.floor(random() * N), m = (random() < 0.5 ? -1 : 1) * (road + 17), { x, y } = beside(at, m);
      if (Math.abs(offTrack(x, y)) < road + 14 || gate.some((g) => Math.hypot(g.x - x, g.y - y) < 50) || !free(x, y, 30)) continue;
      const name = ['cow1', 'cart', 'cow2', 'dumpster', 'cow1', 'hydrant', 'cow2'][put++ % 7], cow = name.startsWith('cow');
      place(name, x, y, { scale: cow ? 0.5 : name === 'cart' ? 0.66 : 0.6, angle: path[at].angle + (m > 0 ? -1 : 1) * TAU / 4 + (cow ? (random() - 0.5) * 2 : 0), solid: cow ? 0 : name === 'hydrant' ? 4 : 11 });
    }
    // Steam vents in the road: they blow every few seconds
    t.vents = [[0.1, 0.35], [0.165, -0.3], [0.345, 0], [0.47, 0.4], [0.53, -0.35], [0.8, 0.3], [0.86, -0.35], [0.95, 0.1]].map(([part, side], k) => ({ ...beside(part * N, side * road), angle: path[Math.round(part * N)].angle, r: 15, start: k * 1.3 }));
  },
  beyond: () => ink('#141030'),
  paint(map, { along, blob, t }) {
    const slab = [ink('#4c4870'), ink('#444068')], joint = ink('#2c2848'), R = t.road;
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) map[y * SIZE + x] = x % 20 < 1 || y % 20 < 1 ? joint : slab[rough(x, y, 14) > 0.55 ? 1 : 0];
    const tar = ink('#20203c'), tar2 = ink('#282848'), wet = ink('#343868'), dash = ink('#f0c848'), kerb = ink('#a8a0c8'), gutter = ink('#141428'), red = ink('#d83848'), white = ink('#f0e8f0');
    const glows = ['#c83c90', '#38a0c8', '#d89840', '#7848c0'].map(ink);
    along(R + 8, (x, y, side, far, p) => {
      const d = Math.abs(side), inner = side * Math.sign(p.bend);
      if (d > R + 5) return;
      if (d > R) return Math.abs(p.bend) > 0.0042 && inner > 0 ? (Math.floor(far / 12) & 1 ? red : white) : far % 24 < 1.4 ? gutter : kerb;
      if (d > R - 3) return gutter;
      if (d < 2.2 && far % 44 < 22) return dash;
      // Neon signs shining in the puddles
      const pool = rough(x, y, 36) + rough(x, y, 9) * 0.22;
      if (pool > 0.72) {
        const c = glows[Math.floor(rough(x + 300, y + 90, 120) * 8) & 3], shine = rough(x, y, 5);
        return pool > 0.78 && shine > 0.42 ? (shine > 0.66 ? blend(c, white, 0.3) : c) : blend(wet, c, 0.35);
      }
      return rough(x, y, 3) > 0.76 ? tar2 : tar;
    });
    const light = ink('#f8d890');
    for (const l of t.lamps) blob(l.x, l.y, 46, (d, x, y, was) => (d > 1 ? undefined : blend(was, light, d < 0.55 ? 0.24 : 0.12)), 0.1);
    const iron = ink('#787498'), slot = ink('#080818');
    for (const v of t.vents) for (let a = -15; a <= 15; a++) for (let b = -15; b <= 15; b++) if (Math.hypot(a, b) < 15.5) map[Math.round(v.y + b) * SIZE + Math.round(v.x + a)] = Math.hypot(a, b) > 13 ? kerb : (a + 60) % 6 < 3 && Math.hypot(a, b) < 11 ? slot : iron;
  },
};

// ==== 4. Milky Way: a ribbon of milk through space, and nothing to stop you falling off ====
const FLAVORS = ['#f8c0d0', '#f8dcc0', '#f8f4c0', '#c8f0c8', '#c0e0f8', '#d8c8f8']; // strawberry, vanilla, banana, mint, blueberry, taro
const spaceBackdrop = () => { // stars and glowing clouds, all the way around and far below
  const [canvas, pen] = newCanvas(AROUND, SPACE), random = randomFrom(4), art = pen.createImageData(AROUND, SPACE), px = new Uint32Array(art.data.buffer);
  const deep = ['#080818', '#0c0c24', '#141034', '#201448', '#341c60', '#4c2878'].map(ink), pink = ink('#743880'), foam = ink('#a05098');
  const soft = (x, y, s) => { const ease = (v) => { const f = v - Math.floor(v); return Math.floor(v) + f * f * (3 - 2 * f); }; return rough(ease(x / s + 40), ease(y / s + 40), 1); }; // rounder bumps
  for (let y = 0; y < SPACE; y++) for (let x = 0; x < AROUND; x++) {
    // The Milky Way itself: a slanting band of brighter cloud. (x wraps around, so mix the two ends)
    const at = (u) => soft(u, y, 74) * 0.52 + soft(u + 500, y + 200, 31) * 0.28 + soft(u + 900, y + 700, 12) * 0.2, near = x > AROUND - 120 ? (x - AROUND + 120) / 120 : 0;
    const cloud = at(x) * (1 - near) + at(x - AROUND) * near, line = Math.abs(y - 240 - Math.sin(x / AROUND * TAU) * 170) / 130;
    const v = (cloud * 1.55 - line * 0.6 + 0.1) * 5 + ((x + y & 1) ? 0.22 : 0); // the checkered dots soften each step
    px[y * AROUND + x] = v > 4.9 ? foam : v > 4.3 ? pink : deep[clamp(Math.floor(v + 0.6), 0, 5)];
  }
  const dots = ['#f8f8f8', '#b8c8f8', '#f8e8a8', '#8878b8', '#8878b8'].map(ink);
  for (let k = 0; k < 1500; k++) {
    const x = random() * AROUND | 0, y = 3 + random() * (SPACE - 6) | 0, c = dots[k % 5];
    px[y * AROUND + x] = c;
    if (k % 40 === 0) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) px[(y + b) * AROUND + (x + a + AROUND) % AROUND] = c;
  }
  pen.putImageData(art, 0, 0);
  return { canvas, pixels: px };
};
const MILKYWAY = {
  id: 'milkyway', name: 'MILKY WAY', road: 62, rough: 0.8, sheet: true, fall: true,
  route: curve([
    [1300, 1780], [1000, 1800], [650, 1780], [320, 1640], [240, 1330], [420, 1100], [700, 1080], [860, 900], [760, 660], [480, 600], [270, 420], [420, 230], [760, 230], [1080, 330],
    [1230, 560], [1250, 860], [1180, 1150], [1330, 1380], [1560, 1300], [1600, 1020], [1560, 720], [1530, 440], [1680, 250], [1840, 400], [1850, 800], [1840, 1200], [1780, 1560], [1580, 1760],
  ]),
  boxRows: [0.3, 0.76],
  dust: ['#f8f8f8', '#f8c0d0', '#c0e0f8'], clods: ['#f8f8f8', '#c0e0f8', '#d8c8f8'],
  space: spaceBackdrop,
  furnish(t, { place, outsides }) {
    const random = randomFrom(62), { path, road } = t;
    const room = (x, y) => Math.min(...path.map((p) => Math.hypot(p.x - x, p.y - y))), far = (x, y, r) => t.things.every((o) => Math.hypot(o.x - x, o.y - y) > r);
    // Little stars light the outside of the corners
    outsides(0.0034, 8, 14, (x, y, p, k) => place('star', x, y, { scale: 0.42, lift: 9, spin: 2, start: k }));
    place('moon', 1000, 1480, { scale: 2.3, lift: 30 });
    place('planet', 1010, 640, { scale: 1.5, lift: 50 });
    place('planet', 130, 860, { scale: 1.3, lift: 90 });
    place('moon', 1960, 1960, { scale: 2.6, lift: 60 });
    for (const [x, y] of [[560, 1400], [1430, 200], [550, 420], [1700, 640], [1000, 1010], [1420, 1580], [120, 1120], [1720, 900]]) if (room(x, y) > road + 34) place('ufo', x, y, { scale: 0.86, lift: 74, beam: random() * 5, bob: 4 });
    for (let k = 0, put = 0; k < 900 && put < 46; k++) {
      const x = -100 + random() * (SIZE + 200), y = -100 + random() * (SIZE + 200), name = ['meteor1', 'meteor2', 'meteor1', 'rocket'][put % 4];
      if (room(x, y) < road + 44 || !far(x, y, 110)) continue;
      put++;
      place(name, x, y, { scale: 0.7 + random() * 0.7, lift: 8 + random() * 90, bob: 3 + random() * 5 });
    }
  },
  beyond: () => 0,
  paint(map, { along, t }) {
    map.fill(0); // nothing at all
    const flavors = FLAVORS.map(ink), milk = ink('#f8f8f8'), glow = ink('#80c8f8'), haze = ink('#4060b8'), blue = ink('#a0c8f0'), R = t.road;
    along(R + 9, (x, y, side, far) => {
      const d = Math.abs(side) + Math.sin(far / 13) * 1.2;
      if (d > R + 7) return;
      if (d > R + 4) return x + y & 1 ? haze : undefined;
      if (d > R + 1) return glow;
      if (d > R - 5) return milk;
      if (d > R - 7) return blue;
      // Six flavors of milk side by side, swirling a little
      const s = side + Math.sin(far / 37) * 5 + (rough(x, y, 16) - 0.5) * 8, k = clamp(Math.floor((s + R) / (R / 3)), 0, 5), c = flavors[k];
      const swirl = rough(far * 0.35, side, 6);
      return swirl > 0.8 ? milk : swirl < 0.13 ? blend(c, blue, 0.5) : (far % 64 < 5 ? blend(c, milk, 0.6) : c);
    });
  },
};

export const TRACKS = [FARM, COOKOUT, BUTCHER, MILKYWAY]; // in order for the grand prix
export const buildTrack = (id) => {
  const t = layOut(TRACKS.find((plan) => plan.id === id));
  t.ground = paintGround(t);
  if (t.space) t.space = t.space();
  else { t.hills = t.hills(); t.clouds = t.clouds(); }
  return t;
};
