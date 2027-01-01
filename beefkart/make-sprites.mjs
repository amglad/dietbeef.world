// Draws every BEEFKART picture. Nothing here runs on the website: after changing
// a cow, a kart or a farm building, run "node beefkart/make-sprites.mjs" (about a
// minute). It writes sprites.png, sprites.js, the homepage's cow
// (images/beefkart.png), and one picture in karts/ for each cow in each kart. To
// redo only some of those, name them: "node beefkart/make-sprites.mjs patty burger"
// draws every pairing with Patty or the burger in it ("none" skips them all).
//
// Each thing is a small 3D model made of balls, cylinders and blocks. It gets
// turned to every angle and drawn at pixel size with a few flat shades and a dark
// outline, the way some 16-bit games made their sprites.
//
// Model directions: x = right, y = forward, z = up. One unit = one pixel.
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const here = new URL('.', import.meta.url);

// ---- Colors ----
const hex = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
const snap = (c) => c.map((v) => Math.max(0, Math.min(248, Math.round(v / 8) * 8))); // 16-bit consoles had 32 steps per color
const mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
// Five shades from dark (purplish) to light (yellowish)
const ramp = (h) => {
  const c = hex(h);
  return [mix(c, [30, 12, 50], 0.62), mix(c, [40, 15, 60], 0.36), mix(c, [50, 20, 60], 0.14), c, mix(c, [255, 250, 215], 0.38)].map(snap);
};
const C = {
  white: ramp('#f4f0e8'), black: ramp('#3a3644'), pink: ramp('#f2a0a4'), cream: ramp('#f0dfae'),
  tire: ramp('#3c3a48'), metal: ramp('#b4bccc'), dark: ramp('#28202c'), ink: [0, 0, 0, 0, 0].map(() => [16, 8, 24]),
  eye: [0, 0, 0, 0, 0].map(() => [248, 248, 248]), gold: ramp('#f0b828'), wood: ramp('#b07c48'), straw: ramp('#e6bc50'),
  red: ramp('#d83028'), blue: ramp('#2c68e0'), green: ramp('#38a848'), yellow: ramp('#f4c81c'), purple: ramp('#8c48d0'),
  orange: ramp('#f07c20'), teal: ramp('#20b0b0'), hotpink: ramp('#f05c9c'), leaf: ramp('#3c9038'), trunk: ramp('#805030'),
  barn: ramp('#c43428'), roof: ramp('#6c6478'), silo: ramp('#c0c8d4'), paint: ramp('#f4f0e8'), glass: ramp('#40587c'),
  tan: ramp('#cc9458'), ginger: ramp('#c86428'), rust: ramp('#a04424'), grey: ramp('#a8a4b0'), rose: ramp('#f4b8c4'), berry: ramp('#d8507c'), hoof: ramp('#7a6a64'),
  bun: ramp('#e09848'), patty: ramp('#7c4428'), lettuce: ramp('#70c83c'), ember: ramp('#f86820'),
};
const OUTLINE = [24, 12, 28];

// ---- 3D helpers ----
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const D = Math.PI / 180, TAU = Math.PI * 2;
// Three axes for a shape turned by rx, ry, rz degrees
const axes = (rx = 0, ry = 0, rz = 0) => {
  const turn = ([x, y, z]) => {
    let c = Math.cos(rx * D), s = Math.sin(rx * D);
    [y, z] = [y * c - z * s, y * s + z * c];
    c = Math.cos(ry * D); s = Math.sin(ry * D);
    [x, z] = [x * c + z * s, -x * s + z * c];
    c = Math.cos(rz * D); s = Math.sin(rz * D);
    return [x * c - y * s, x * s + y * c, z];
  };
  return [turn([1, 0, 0]), turn([0, 1, 0]), turn([0, 0, 1])];
};
// A shape: its center, three axes, half-size along each, and its color. The
// color is a ramp, or a function of the spot on the model.
const ball = (at, size, color, turn = []) => ({ kind: 'ball', at, size, color, ax: axes(...turn) });
const block = (at, size, color, turn = [], cuts = []) => ({ kind: 'block', at, size, color, ax: axes(...turn), cuts });
const tube = (a, b, r, color, r2 = r) => { // from point a to point b
  const z = unit(sub(b, a));
  const x = unit(cross(Math.abs(z[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1], z));
  return { kind: 'tube', at: a.map((v, k) => (v + b[k]) / 2), size: [r, r, Math.hypot(...sub(b, a)) / 2], taper: r2 / r, color, ax: [x, cross(z, x), z] };
};
// A flat cutout facing the viewer: corners are [x, z], y is how far back it is
const cutout = (corners, y, color) => ({ kind: 'cutout', at: [0, y, 32], size: [40, 1, 40], corners, color });
// Resize a set of shapes about the ground, or about a point
const scaled = (shapes, s, o = [0, 0, 0]) => shapes.map((p) => ({ ...p, at: p.at.map((v, k) => o[k] + (v - o[k]) * s), size: p.size.map((v) => v * s) }));

// Where a line (from o along d) first enters a shape: [distance, normal]
const hit = (p, o, d) => {
  if (p.kind === 'cutout') {
    const t = (p.at[1] - o[1]) / d[1], x = o[0] + d[0] * t, z = o[2] + d[2] * t;
    const inside = p.corners.reduce((odd, [ax, az], k) => { const [bx, bz] = p.corners.at(k - 1); return (az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax ? !odd : odd; }, false);
    return inside ? [t, unit([0, -0.9, 0.4])] : null;
  }
  const rel = sub(o, p.at);
  const oo = p.ax.map((a, k) => dot(rel, a) / p.size[k]);
  const dd = p.ax.map((a, k) => dot(d, a) / p.size[k]);
  let t = Infinity, n = null;
  if (p.kind === 'ball') {
    const a = dot(dd, dd), b = dot(oo, dd), c = dot(oo, oo) - 1, q = b * b - a * c;
    if (q < 0) return null;
    t = (-b - Math.sqrt(q)) / a;
    n = oo.map((v, k) => v + dd[k] * t);
  } else {
    let near = -Infinity, far = Infinity;
    const slab = (nx, limit) => { // the half-space nx·p <= limit
      const v = dot(nx, dd), dist = limit - dot(nx, oo);
      if (Math.abs(v) < 1e-9) { if (dist < 0) far = -Infinity; return; }
      const at = dist / v;
      if (v < 0) { if (at > near) { near = at; n = nx; } } else far = Math.min(far, at);
    };
    slab([0, 0, 1], 1); slab([0, 0, -1], 1);
    if (p.kind === 'block') {
      slab([1, 0, 0], 1); slab([-1, 0, 0], 1); slab([0, 1, 0], 1); slab([0, -1, 0], 1);
    }
    for (const [nx, limit] of p.cuts || []) slab(nx, limit);
    if (p.kind === 'tube') { // tube, maybe narrowing: radius = m + k * z
      const m = (1 + p.taper) / 2, k = (p.taper - 1) / 2;
      const R = m + k * oo[2], K = k * dd[2];
      const a = dd[0] ** 2 + dd[1] ** 2 - K * K, b = oo[0] * dd[0] + oo[1] * dd[1] - R * K, c = oo[0] ** 2 + oo[1] ** 2 - R * R;
      const q = b * b - a * c, enter = (t1) => { if (t1 > near) { near = t1; const h = oo.map((v, j) => v + dd[j] * t1); n = [h[0], h[1], -k * (m + k * h[2])]; } };
      if (a > 1e-9) {
        if (q < 0) return null;
        enter((-b - Math.sqrt(q)) / a);
        far = Math.min(far, (-b + Math.sqrt(q)) / a);
      } else if (a < -1e-9) { // looking almost straight down a narrowing tube: it's inside before the first crossing, or after the second
        if (q >= 0) {
          const first = (-b + Math.sqrt(q)) / a, second = (-b - Math.sqrt(q)) / a;
          if (near <= first) far = Math.min(far, first); else enter(second);
        }
      } else if (Math.abs(b) < 1e-9) { if (c > 0) return null; } else if (b > 0) far = Math.min(far, -c / b / 2); else enter(-c / b / 2);
    }
    if (near > far || !n) return null;
    t = near;
  }
  const w = [0, 0, 0];
  for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) w[j] += n[k] / p.size[k] * p.ax[k][j];
  return [t, unit(w)];
};

// Draw a model: turned right by "yaw" degrees, seen from "pitch" degrees above.
// The picture is w x h pixels; "base" = pixels under the model's ground point.
const draw = (shapes, { w, h, yaw = 0, pitch = 16, zoom = 1, base = 6, fine = 4, edge = OUTLINE }) => {
  const cy = Math.cos(yaw * D), sy = Math.sin(yaw * D), cp = Math.cos(pitch * D), sp = Math.sin(pitch * D);
  const spin = ([x, y, z]) => [x * cy - y * sy, x * sy + y * cy, z]; // from the camera's directions to the model's
  const d = spin([0, cp, -sp]), up = spin([0, sp, cp]), right = spin([1, 0, 0]);
  const light = unit(spin([-0.5, -0.45, 0.85]));
  const cells = new Array(w * h).fill(null);
  // Only test shapes near each pixel: this is how far each one reaches
  const boxes = shapes.map((p) => {
    const r = p.kind === 'ball' ? Math.max(...p.size) : p.kind === 'tube' ? Math.hypot(p.size[0] * Math.max(1, p.taper), p.size[2]) : Math.hypot(...p.size);
    return [dot(p.at, right) - r, dot(p.at, right) + r, dot(p.at, up) - r, dot(p.at, up) + r];
  });
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const votes = new Map();
    let count = 0;
    const u0 = (x - w / 2) / zoom, v0 = (h - base - y - 1) / zoom, pad = 1 / zoom;
    const close = shapes.map((p, k) => [p, boxes[k]]).filter((_, k) => boxes[k][0] < u0 + pad && boxes[k][1] > u0 && boxes[k][2] < v0 + pad && boxes[k][3] > v0);
    if (!close.length) continue;
    for (let j = 0; j < fine; j++) for (let i = 0; i < fine; i++) {
      const u = u0 + (i + 0.5) / fine / zoom, v = v0 + (j + 0.5) / fine / zoom;
      const o = [0, 1, 2].map((k) => right[k] * u + up[k] * v - d[k] * 500);
      let best = null, shape = null;
      for (const [p, box] of close) {
        if (u < box[0] || u > box[1] || v < box[2] || v > box[3]) continue;
        const r = hit(p, o, d);
        if (r && (!best || r[0] < best[0])) { best = r; shape = p; }
      }
      if (!best) continue;
      count++;
      const spot = o.map((v2, k) => v2 + d[k] * best[0]);
      const color = typeof shape.color === 'function' ? shape.color(spot, best[1]) : shape.color;
      const vote = votes.get(color) || { n: 0, shade: 0, depth: 0 };
      vote.n++; vote.shade += dot(best[1], light); vote.depth += best[0];
      votes.set(color, vote);
    }
    if (count < fine * fine / 2) continue;
    const [color, vote] = [...votes].sort((a, b) => b[1].n - a[1].n)[0];
    const s = vote.shade / vote.n;
    cells[y * w + x] = { color, level: s > 0.86 ? 4 : s > 0.42 ? 3 : s > 0.02 ? 2 : 1, depth: vote.depth / vote.n * zoom };
  }
  const out = new Uint8Array(w * h * 4);
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? null : cells[y * w + x]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = at(x, y), around = [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)];
    let rgb = null;
    if (c) {
      // A crease where something sits well in front of this pixel
      const crease = around.some((n) => n && c.depth - n.depth > 5);
      rgb = c.color[crease ? Math.max(0, c.level - 2) : c.level];
    } else if (around.some(Boolean)) rgb = edge;
    if (rgb) out.set([...rgb, 255], (y * w + x) * 4);
  }
  return { w, h, data: out };
};

// ---- Cows ----
// Blotches, the same every time for the same seed
const blotch = (p, seed, size) => {
  const h = (x, y, z) => { const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 53.3) * 43758.5453; return n - Math.floor(n); };
  const q = p.map((v) => v / size + 40), i = q.map(Math.floor), f = q.map((v, k) => { const t = v - i[k]; return t * t * (3 - 2 * t); });
  let sum = 0;
  for (let k = 0; k < 8; k++) {
    const b = [k & 1, k >> 1 & 1, k >> 2 & 1];
    sum += h(i[0] + b[0], i[1] + b[1], i[2] + b[2]) * b.reduce((m, v, j) => m * (v ? f[j] : 1 - f[j]), 1);
  }
  return sum;
};
const spots = (a, b, seed, amount = 0.5, size = 8) => (p) => (blotch(p, seed, size) > 1 - amount ? b : a);

// Every racer. drives = its kart when the computer plays it, size = whole kart,
// coat = body color, head = head color if different, kart and trim = kart colors
const RACERS = [
  { name: 'DIET BEEF', file: 'dietbeef', drives: 'classic', size: 1, coat: spots(C.white, C.black, 4, 0.5), kart: C.red, trim: C.white, horns: 'short', extra: 'bell' },
  { name: 'SIR LOIN', file: 'sirloin', drives: 'tractor', size: 1.16, coat: C.black, kart: C.purple, trim: C.gold, horns: 'bull', snout: C.grey, extra: 'ring', wide: 1.12 },
  { name: 'CHUCK', file: 'chuck', drives: 'hay', size: 1.08, coat: C.ginger, kart: C.green, trim: C.cream, horns: 'long', extra: 'fringe', wide: 1.06 },
  { name: 'PATTY', file: 'patty', drives: 'milk', size: 0.92, coat: spots(C.rose, C.berry, 9, 0.46), kart: C.hotpink, trim: C.white, horns: 'short', extra: 'bow' },
  { name: 'T-BONE', file: 'tbone', drives: 'grill', size: 1.04, coat: C.rust, head: C.white, kart: C.blue, trim: C.yellow, horns: 'short', extra: 'cowboy' },
  { name: 'BRISKET', file: 'brisket', drives: 'classic', size: 1, coat: (p) => (p[2] > 14 && p[2] < 25 ? C.white : C.black), head: C.black, kart: C.orange, trim: C.black, horns: 'none', extra: 'shades' },
  { name: 'SLIDER', file: 'slider', drives: 'burger', size: 0.76, coat: spots(C.cream, C.tan, 2, 0.5), kart: C.yellow, trim: C.red, horns: 'nubs', extra: 'cap', headSize: 1.14 },
  { name: 'MIGNON', file: 'mignon', drives: 'milk', size: 0.98, coat: C.tan, kart: C.teal, trim: C.white, horns: 'short', extra: 'straw', snout: C.cream },
];

// ---- Karts ----
// Each takes the cow's two colors. "lift" is how much higher than usual the cow sits.
const wheel = (x, y, r, wide, hub, tire = C.tire) => [-1, 1].flatMap((m) => [
  tube([m * (x - wide), y, r], [m * x, y, r], r, tire), tube([m * (x - 2), y, r], [m * (x + 0.6), y, r], r * 0.47, hub),
]);
const exhausts = (y, z) => [-1, 1].flatMap((m) => [
  tube([m * 5, y, z], [m * 6, y - 8, z + 3], 2.4, C.metal, 3), tube([m * 6, y - 7.6, z + 2.9], [m * 6.05, y - 8.4, z + 3.2], 2, C.ink),
]);
const steering = (z = 20) => tube([0, 9.4, z], [0, 10.6, z + 1], 5.5, C.metal);
const seat = (body, trim, z = 16) => block([0, -11, z], [10.5, 2.6, 8], (p) => (p[2] > z + 5 ? trim : body), [-10]);
const grain = (p, a, b, size, amount) => (blotch(p, 3, size) > 1 - amount ? b : a);

const KARTS = [
  { name: 'BEEFKART', file: 'classic', build: (body, trim) => [
    ...wheel(23, -15, 8.5, 9, trim), ...wheel(21, 17, 7, 7, trim), ...exhausts(-20, 11), steering(), seat(body, trim),
    ball([-14, 1, 9], [6, 12, 5], body), ball([14, 1, 9], [6, 12, 5], body), block([0, 0, 7], [13, 20, 3], body),
    ball([0, 20, 10], [10, 12, 6], (p) => (Math.abs(p[0]) < 2.6 ? trim : body)), tube([-13, 30, 7], [13, 30, 7], 2.4, C.metal),
    block([0, -19, 11], [9, 4.5, 4], C.metal), tube([-12, -24, 7], [12, -24, 7], 2, trim),
  ] },
  { name: 'TRACTOR', file: 'tractor', lift: 4, build: (body, trim) => [
    ...wheel(24, -11, 13, 9, trim), ...wheel(18, 21, 7, 6, trim), steering(25), seat(body, trim, 20),
    block([0, -4, 11], [11, 15, 4], body), block([0, 19, 15], [7.5, 13, 6.5], (p, n) => (n[1] > 0.8 ? (Math.abs(p[0]) < 5.6 && p[2] > 10 && p[2] < 20 && p[2] % 3 < 1.5 ? C.dark : C.metal) : Math.abs(p[2] - 15) < 1.3 ? trim : body)),
    ball([-5, 32, 19.5], [2.2, 1.4, 2.2], C.yellow), ball([5, 32, 19.5], [2.2, 1.4, 2.2], C.yellow),
    tube([-6, 25, 20], [-6, 25, 33], 1.6, C.metal), tube([-6, 25, 33], [-6, 24, 36], 1.7, C.dark),
    block([-19, -11, 26], [5, 9, 1.4], body), block([19, -11, 26], [5, 9, 1.4], body), block([0, -18, 12], [8, 3, 4], C.metal),
  ] },
  { name: 'BIG BUN', file: 'burger', lift: 3, build: (body, trim) => {
    const top = (p) => { const s = blotch([p[0] * 1.3, p[1], 0], 8, 2.6); return s > 0.8 ? C.cream : C.bun; };
    return [
      ...wheel(24, -15, 8.5, 7, body), ...wheel(22, 17, 7, 6, body), ...exhausts(-21, 8), steering(24),
      block([0, 0, 5], [15, 20, 2], body), ball([0, 1, 9], [18, 25, 5.5], C.bun),
      ball([0, 1, 13], [21, 27.5, 2.2], (p) => (blotch(p, 2, 4) > 0.55 ? C.lettuce : C.green)), ball([0, 1, 15.5], [19, 26, 3], C.patty),
      block([0, 2, 18], [14, 14, 0.8], C.yellow, [0, 0, 45]), ball([0, 17, 19], [13, 11, 7], top), ball([0, -15, 20], [14, 7.5, 9], top),
      tube([-6, 28, 17.5], [6, 28, 17.5], 1.5, C.red),
    ];
  } },
  { name: 'MILK ROCKET', file: 'milk', lift: 2, build: (body, trim) => [
    ...wheel(22, -15, 8.5, 8, trim), ...wheel(19, 16, 7, 7, trim), steering(23), seat(body, trim, 19),
    tube([0, -21, 12], [0, 20, 12], 11, (p) => (Math.abs(p[1] - 15) < 2 || Math.abs(p[1] + 17) < 2 ? body : C.metal)),
    tube([0, 20, 12], [0, 27, 12], 11, C.metal, 6.5), tube([0, 27, 12], [0, 31, 12], 8, body), ball([0, 31, 12], [6.5, 1.6, 6.5], trim),
    tube([0, -21, 12], [0, -26, 12], 7, C.dark, 9), tube([0, -25.4, 12], [0, -26.6, 12], 6.4, C.ember),
    block([-14, -19, 17], [1.4, 6, 8], body, [-24, -30]), block([14, -19, 17], [1.4, 6, 8], body, [-24, 30]),
  ] },
  { name: 'HAY RIDE', file: 'hay', lift: 3, build: (body, trim) => {
    const hay = (p) => (Math.abs(Math.abs(p[1]) - 12) < 1.1 ? body : grain([p[0], p[1], p[2] * 2.5], C.straw, C.wood, 3.4, 0.3));
    const spokes = (y, r) => (p) => { const a = Math.atan2(p[2] - r, p[1] - y), d = Math.hypot(p[1] - y, p[2] - r); return d > r * 0.72 || d < r * 0.25 || Math.abs(Math.sin(a * 3)) < 0.42 ? C.wood : C.trunk; };
    return [
      ...wheel(22, -14, 9.5, 5, trim, spokes(-14, 9.5)), ...wheel(20, 18, 8, 5, trim, spokes(18, 8)), steering(24),
      block([0, 1, 6], [14, 25, 1.8], C.trunk), block([0, 1, 13], [13, 22, 6], hay),
      ball([0, -13, 21], [12, 6, 8], (p) => grain(p, C.straw, C.wood, 3, 0.36)), ball([-7, 18, 19], [6, 5, 3], C.straw), ball([6, 19, 19], [6, 5, 3.4], C.straw),
      tube([-14, 26, 9], [14, 26, 9], 2.2, C.wood), block([0, 27.6, 14], [6, 0.8, 4], (p) => (Math.abs(p[0]) > 4.6 || Math.abs(p[2] - 14) > 2.8 ? trim : body)),
      tube([-13, -24, 8], [13, -24, 8], 1.8, C.wood),
    ];
  } },
  { name: 'SMOKER', file: 'grill', lift: 3, build: (body, trim) => [
    ...wheel(23, -15, 8.5, 8, trim), ...wheel(21, 18, 7, 7, trim), steering(24), block([0, -2, 7], [13, 19, 3], C.dark),
    ball([0, 8, 15], [15.5, 18, 10], (p) => (p[2] > 13.4 && p[2] < 15.4 ? C.metal : body), []), tube([0, 13, 17], [0, 13, 24.6], 11.5, (p, n) => (n[2] > 0.8 ? (((p[0] % 3.2) + 3.2) % 3.2 < 1.5 ? C.dark : C.ember) : C.metal)),
    ball([-5, 17, 26], [4, 4.6, 1.8], C.patty), ball([5, 18, 26], [4, 4.4, 1.8], C.patty), ball([0, 9.6, 26], [3.4, 3, 1.6], C.red),
    ball([0, -14, 21], [14, 5.5, 13], (p) => (p[2] < 13 ? C.metal : body)), tube([-4, -20.5, 25], [4, -20.5, 25], 1.7, trim), tube([8, -15, 30], [8, -15, 38], 1.8, C.metal),
    block([0, -19, 9], [8, 4, 3], C.metal),
  ] },
];

const cowHead = (r) => {
  const coat = r.head || r.coat, s = [];
  s.push(ball([0, 1, 40], [10, 9, 9.5], coat));
  s.push(ball([0, 10.5, 36], [8, 6, 5.8], r.snout || C.pink));
  for (const m of [-1, 1]) {
    s.push(ball([m * 3.2, 16, 37.4], [1.3, 1, 1.5], C.ink));
    s.push(ball([m * 4.6, 8.4, 43], [3, 2, 3.8], C.eye), ball([m * 4.1, 10.1, 42.6], [1.6, 0.9, 2.4], C.ink));
    s.push(ball([m * 14, -0.5, 42], [6, 2.2, 3.6], coat, [0, m * 14, 0]), ball([m * 14, 1.2, 42], [4.2, 1.2, 2.2], C.pink, [0, m * 14, 0]));
    if (r.horns === 'short') s.push(tube([m * 5.5, 0, 47], [m * 9.5, 0, 55], 2.3, C.cream, 0.7));
    if (r.horns === 'nubs') s.push(ball([m * 5, 0, 49], [1.8, 1.8, 2.4], C.cream));
    if (r.horns === 'bull') s.push(tube([m * 7, 0, 46], [m * 15, 1, 50], 2.9, C.cream, 2.2), tube([m * 14.6, 1, 49.4], [m * 17, 2, 58], 2.3, C.cream, 0.6));
    if (r.horns === 'long') s.push(tube([m * 7, 0, 46], [m * 19, 0, 48], 2.5, C.cream, 2.1), tube([m * 18.4, 0, 47.4], [m * 25, 0, 57], 2.2, C.cream, 0.6));
  }
  if (r.extra === 'ring') s.push(tube([-2.6, 17, 34], [2.6, 17, 34], 1.3, C.gold), tube([-2.4, 17, 36], [-2.4, 17, 33.4], 0.9, C.gold), tube([2.4, 17, 36], [2.4, 17, 33.4], 0.9, C.gold));
  if (r.extra === 'fringe') for (const x of [-6, -2, 2, 6]) s.push(ball([x, 7.4, 45.5 - Math.abs(x) * 0.2], [2.8, 3, 5.4], C.ginger, [16, x, 0]), ball([x, -1, 49], [3, 5, 2.6], C.ginger));
  if (r.extra === 'bow') s.push(ball([-6, 1, 51], [5, 2, 3.6], C.red, [0, 20]), ball([6, 1, 51], [5, 2, 3.6], C.red, [0, -20]), ball([0, 1.4, 51], [2, 2.4, 2.2], C.white));
  if (r.extra === 'shades') s.push(block([-4.8, 10.2, 43], [4, 1, 3], C.ink), block([4.8, 10.2, 43], [4, 1, 3], C.ink), block([0, 10, 44.6], [10, 0.8, 1], C.ink), block([0, 3, 44.6], [10.4, 7, 0.9], C.ink), block([-5.6, 11.2, 44.2], [1.4, 0.3, 0.8], C.eye), block([4, 11.2, 44.2], [1.4, 0.3, 0.8], C.eye));
  if (r.extra === 'cowboy') s.push(ball([0, 0, 48.4], [15, 12, 1.7], C.trunk), ball([-13, 0, 50], [2.6, 9, 2.4], C.trunk), ball([13, 0, 50], [2.6, 9, 2.4], C.trunk), tube([0, 0, 48], [0, 0, 58], 8, (p) => (p[2] < 51.4 ? C.dark : C.trunk), 6));
  if (r.extra === 'straw') s.push(ball([0, 0, 48], [15.5, 14, 1.8], C.straw), ball([0, 0, 49], [8.5, 8.5, 7.5], (p) => (p[2] < 51.4 ? C.red : C.straw)));
  if (r.extra === 'cap') s.push(ball([0, -0.5, 45], [10.4, 9.4, 6.6], C.red), ball([0, -11, 45.4], [7.5, 6, 1.5], C.red), ball([0, -0.5, 51.8], [1.6, 1.6, 1], C.white)); // worn backwards
  if (r.extra !== 'cap' && r.extra !== 'cowboy' && r.extra !== 'straw' && r.extra !== 'bow') s.push(ball([0, 3, 49], [3.4, 4, 2.6], r.extra === 'bell' ? C.black : coat));
  return s;
};

const cowBody = (r) => {
  const wide = r.wide || 1, coat = r.coat, tuft = r.extra === 'fringe' ? C.ginger : C.dark;
  const cow = [ball([0, -2, 20], [11 * wide, 9, 13], coat)];
  for (const m of [-1, 1]) {
    cow.push(tube([m * 10 * wide, 0, 27], [m * 8.5, 7, 21.5], 3.6, coat, 3), ball([m * 10 * wide, 0, 27], [4.2, 4.2, 4.2], coat), tube([m * 8.5, 7, 21.5], [m * 6.6, 11.5, 21.5], 3, C.hoof, 3.2));
  }
  cow.push(tube([4, -12, 17], [12, -17, 25], 1.5, coat), ball([13, -17.5, 28], [2.6, 2.4, 4], tuft, [0, 20])); // tail
  if (r.extra === 'bell') cow.push(ball([0, 0, 31.5], [8, 8.4, 1.8], C.red), ball([0, 9, 28.5], [3, 2.4, 3.4], C.gold));
  return [...cow, ...scaled(cowHead(r), r.headSize || 1, [0, 0, 33])];
};
// Move shapes up or down, and their markings with them
const raised = (shapes, z) => shapes.map((p) => ({
  ...p, at: [p.at[0], p.at[1], p.at[2] + z], color: typeof p.color === 'function' ? (q, n) => p.color([q[0], q[1], q[2] - z], n) : p.color,
}));
const racer = (r, k) => scaled([...k.build(r.kart, r.trim), ...raised(cowBody(r), k.lift || 0)], r.size);
// Sitting on its own, with legs out in front, for the cow select screen
const sitting = (r) => scaled(raised([...cowBody(r), ...[-1, 1].flatMap((m) => [
  tube([m * 6, 0, 10], [m * 9, 11, 9.5], 4.6, r.coat, 4), tube([m * 9, 11, 9.5], [m * 9.8, 15, 9.6], 4.2, C.hoof, 4.4),
])], -6), r.size);

// ---- Farm things ----
const grazing = (coat, headDown) => {
  const s = [ball([0, 0, 24], [10, 19, 10], coat), ball([0, -13, 26], [9, 7, 8], coat), ball([0, -9, 14.5], [4, 4.5, 3.4], C.pink)];
  for (const x of [-6, 6]) for (const y of [-13, 12]) s.push(tube([x, y, 0], [x, y, 20], 2.5, (p) => (p[2] < 4 ? C.dark : p[2] < 10 ? C.white : coat({ 0: x, 1: y, 2: p[2], map: Array.prototype.map })), 3.2));
  const h = headDown ? [0, 27, 13] : [0, 25, 34];
  s.push(tube([0, 13, 27], [h[0], h[1] - 3, h[2]], 6.5, coat, 5), ball(h, [5.6, 7, 5.6], C.white), ball([0, h[1] + 6, h[2] - 2.4], [4.6, 4.4, 3.8], C.pink));
  for (const m of [-1, 1]) s.push(ball([m * 8, h[1] - 3, h[2] + 3], [4.4, 1.5, 2.2], C.black), tube([m * 3, h[1] - 3, h[2] + 4], [m * 5.6, h[1] - 3, h[2] + 9], 1.3, C.cream, 0.6), ball([m * 4.4, h[1] + 2.4, h[2] + 1.6], [1.5, 1.5, 1.7], C.ink));
  s.push(tube([0, -19, 30], [0, -22, 13], 1, C.white), ball([0, -22, 12], [1.9, 1.9, 3.2], C.black));
  return s;
};
const barn = () => {
  const L = 44, W = 31, H = 36;
  const walls = (p, n) => {
    if (n[2] > 0.3) return ((p[1] % 9) + 9) % 9 < 1.2 || Math.abs(p[1]) > L - 2 ? C.dark : C.roof;
    const front = Math.abs(n[1]) > 0.8, x = Math.abs(p[0]), z = p[2];
    // White trim along the edges of the front, under the roof and at the corners
    const top = x > W * 0.62 ? 36.96 + (W - x) * 1.046 : 49.28 + (W * 0.62 - x) * 0.35;
    if ((front && (z > top - 2.4 || x > W - 2.2)) || (!front && (Math.abs(p[1]) > L - 2.2 || z > 34.6))) return C.paint;
    if (front) {
      if (x < 11 && z < 24) return x > 9 || z > 22 || Math.abs(x - z * 9 / 22) < 1.2 || Math.abs(x - 9 + z * 9 / 22) < 1.2 ? C.paint : C.barn;
      if (x < 6 && z > 33 && z < 45) return x > 4.4 || z < 34.6 || z > 43.4 ? C.paint : C.dark;
    } else if (z > 14 && z < 25) {
      const y = Math.abs(((p[1] + 66) % 22) - 11);
      if (y < 6) return y > 4.4 || z < 15.6 || z > 23.4 || y < 0.8 ? C.paint : C.glass;
    }
    const along = front ? p[0] : p[1];
    return (((along % 5) + 5) % 5) < 0.9 ? C.rust : C.barn;
  };
  // Gable walls and a two-slope roof: a block with its top corners sliced off
  const gable = (w, l, top, color) => block([0, 0, top / 2], [w, l, top / 2], color, [], [-1, 1].flatMap((m) => {
    const line = (x1, z1, x2, z2) => { const a = z2 - z1, b = x1 - x2; return [[m * a, 0, b], a * x1 + b * z1]; };
    return [line(1, 0.32, 0.62, 0.76), line(0.62, 0.76, 0, 1.0)];
  }));
  const s = [gable(W, L, H + 20, walls)];
  s.push(tube([0, 0, 56], [0, 0, 66], 5, C.paint), tube([0, 0, 66], [0, 0, 74], 6.5, C.roof, 0.6));
  return s;
};
const silo = () => [
  tube([0, 0, 0], [0, 0, 84], 15, (p) => (p[2] % 12 < 1.6 ? C.roof : C.silo)),
  ball([0, 0, 84], [15.5, 15.5, 13], C.barn), tube([13, -8, 4], [13, -8, 84], 1.6, C.roof),
];
const tree = (seed) => {
  const s = [tube([0, 0, 0], [0, 0, 26], 4.4, C.trunk, 3)];
  const blobs = seed ? [[0, 0, 44, 17], [-12, 2, 35, 12], [12, -2, 37, 13], [2, -8, 33, 12], [-4, 0, 56, 11]] : [[0, 0, 38, 16], [-11, -3, 33, 11], [11, -3, 32, 11], [3, -4, 50, 11]];
  for (const [x, y, z, r] of blobs) s.push(ball([x, y, z], [r, r, r * 0.88], (p) => (blotch(p, 7 + seed, 4) > 0.66 ? C.green : C.leaf)));
  return s;
};
const bale = () => [tube([-11, 0, 12], [11, 0, 12], 12, (p, n) => {
  const r = Math.hypot(p[1], p[2] - 12);
  return Math.abs(n[0]) > 0.7 ? (r % 4 < 1.4 ? C.wood : C.straw) : (Math.abs(Math.abs(p[0]) - 5) < 0.9 ? C.wood : C.straw);
})];
const windmill = (turn) => {
  const s = [];
  for (const x of [-1, 1]) for (const y of [-1, 1]) s.push(tube([x * 11, y * 11, 0], [x * 2, y * 2, 84], 1.5, C.metal));
  for (const z of [22, 44, 64]) { const r = 11 - z * 9 / 84; for (const m of [-1, 1]) s.push(tube([-r, m * r, z], [r, m * r, z], 1, C.metal), tube([m * r, -r, z], [m * r, r, z], 1, C.metal)); }
  for (let k = 0; k < 10; k++) { const a = (k * 36 + turn) * D; s.push(block([Math.cos(a) * 13, -5, 88 + Math.sin(a) * 13], [8, 0.8, 2.6], k % 2 ? C.paint : C.red, [0, -(k * 36 + turn), 0])); }
  s.push(ball([0, -6, 88], [3.4, 2, 3.4], C.gold), tube([0, -4, 88], [0, 14, 88], 1.4, C.metal), block([0, 17, 89], [0.8, 6, 6], C.red));
  return s;
};
const milkCan = () => [tube([0, 0, 0], [0, 0, 17], 7, C.metal), tube([0, 0, 17], [0, 0, 22], 7, C.metal, 4.4), tube([0, 0, 22], [0, 0, 26], 5.4, C.metal), ball([0, 0, 26], [5, 5, 1.6], C.metal)];
const corn = () => {
  const s = [tube([0, 0, 0], [0, 0, 40], 1.8, C.green, 1.2), ball([0, 0, 42], [2, 2, 5], C.straw)];
  for (const [m, z] of [[-1, 10], [1, 15], [-1, 22], [1, 28]]) s.push(ball([m * 7, -1, z + 3], [8, 1.6, 2.4], C.green, [0, m * -32, 0]));
  s.push(ball([3.4, -2, 23], [2.6, 2.6, 5.4], C.yellow));
  return s;
};
const tractor = () => {
  const s = [block([0, 12, 21], [8, 18, 8], C.green), block([0, -12, 20], [10, 10, 7], C.green), block([0, 31, 21], [6.5, 1, 6.5], C.yellow), tube([5, 18, 28], [5, 18, 44], 1.8, C.dark)];
  for (const m of [-1, 1]) s.push(tube([m * 11, -14, 17], [m * 20, -14, 17], 17, C.tire), tube([m * 18, -14, 17], [m * 20.8, -14, 17], 9, C.yellow), tube([m * 9, 22, 9], [m * 15, 22, 9], 9, C.tire), tube([m * 14, 22, 9], [m * 15.8, 22, 9], 4.4, C.yellow), tube([m * 9, -20, 26], [m * 9, -20, 50], 1.3, C.dark), tube([m * 9, -3, 26], [m * 9, -3, 50], 1.3, C.dark));
  s.push(block([0, -12, 51], [12, 12, 1.6], C.green), block([0, -17, 30], [6, 2, 6], C.yellow));
  return s;
};

// ---- Words painted on models: 5x7 letters, one number per column ----
const FONT = { A: [124, 18, 17, 18, 124], B: [127, 73, 73, 73, 54], C: [62, 65, 65, 65, 34], E: [127, 73, 73, 73, 65], F: [127, 9, 9, 9, 1], K: [127, 8, 20, 34, 65], L: [127, 64, 64, 64, 64], M: [127, 2, 12, 2, 127], N: [127, 4, 8, 16, 127], O: [62, 65, 65, 65, 62], P: [127, 9, 9, 9, 6], S: [70, 73, 73, 73, 49], T: [1, 1, 127, 1, 1], U: [63, 64, 64, 64, 63], G: [62, 65, 65, 81, 114], I: [0, 65, 127, 65, 0], H: [127, 8, 8, 8, 127] };
// Is a spot on one of the letters? u = right from the word's middle, v = down from its top
const inWord = (word, u, v, size) => {
  const col = Math.floor(u / size + (word.length * 6 - 1) / 2), row = Math.floor(v / size);
  return col >= 0 && row >= 0 && row < 7 && (FONT[word[Math.floor(col / 6)]]?.[col % 6] >> row & 1) === 1;
};
const flatColor = (h) => { const c = snap(hex(h)); return [c, c, c, c, c]; }; // lit from inside: no shading
const mod = (a, b) => ((a % b) + b) % b;

// ---- Picnic Park: things on a picnic table, seen by very small cows ----
const bottle = (body, label, word) => [
  tube([0, 0, 0], [0, 0, 6], 20, body, 22), tube([0, 0, 6], [0, 0, 62], 22, (p) => {
    if (p[2] < 16 || p[2] > 48) return body;
    return p[2] < 19 || p[2] > 45 ? C.gold : inWord(word, p[0], 39 - p[2], 1.9) && p[1] < 0 ? body : label;
  }),
  tube([0, 0, 62], [0, 0, 78], 22, body, 9), tube([0, 0, 77], [0, 0, 86], 11, C.white), tube([0, 0, 86], [0, 0, 104], 6.5, C.white, 2),
];
const soda = () => [
  tube([0, 0, 0], [0, 0, 4], 18, C.metal, 21), tube([0, 0, 4], [0, 0, 62], 21, (p) => {
    if (p[1] < 0 && (inWord('BEEF', p[0], 48 - p[2], 1.5) || inWord('COLA', p[0], 34 - p[2], 1.5))) return C.white;
    return Math.abs(p[2] - 15 - Math.sin(p[0] / 7) * 4) < 3 ? C.white : C.blue;
  }),
  tube([0, 0, 62], [0, 0, 67], 21, C.metal, 18), tube([0, 0, 67], [0, 0, 68.4], 18, C.metal), ball([0, -4, 69], [5, 6, 1.4], C.dark), tube([0, -2, 68], [0, 34, 104], 2.6, (p) => (mod(p[2], 9) < 4.5 ? C.red : C.white)),
];
const hamburger = () => [
  ball([0, 0, 9], [36, 36, 9], C.bun), ball([0, 0, 17], [40, 40, 4], (p) => (blotch(p, 2, 6) > 0.52 ? C.lettuce : C.green)), ball([0, 0, 22], [38, 38, 6], C.patty),
  block([0, 0, 27], [27, 27, 1.2], C.yellow, [0, 0, 20]), ball([0, 0, 29], [36, 36, 3.4], C.red),
  ball([0, 0, 33], [37, 37, 21], (p) => (blotch([p[0] * 1.2, p[1] * 1.2, p[2]], 8, 4) > 0.79 ? C.cream : C.bun)),
  tube([0, 0, 50], [0, 0, 78], 1.2, C.wood), ball([0, 0, 76], [5, 5, 5], C.green),
];
const hotdog = () => [
  ball([-9, 0, 11], [9, 36, 11], C.bun), ball([9, 0, 11], [9, 36, 11], C.bun), ball([0, 0, 7], [13, 35, 7], C.bun),
  ...Array.from({ length: 9 }, (_, k) => ball([0, -34 + k * 8.5, 17], [7, 8, 7], C.barn)),
  ...Array.from({ length: 13 }, (_, k) => tube([k % 2 ? 4 : -4, -31 + k * 4.8, 24], [k % 2 ? -4 : 4, -26.2 + k * 4.8, 24], 1.9, C.yellow)),
];
const cob = () => [
  ball([0, 2, 13], [12, 34, 12], (p) => { const a = Math.atan2(p[2] - 13, p[0]); return mod(a * 5.7, 2) < 0.34 || mod(p[1], 5.4) < 1.2 ? C.orange : C.yellow; }),
  ...[-1, 1].map((m) => ball([m * 9, -26, 8], [6, 17, 5], C.green, [0, 0, m * 22])), ball([0, -30, 11], [8, 13, 7], C.lettuce),
  tube([0, 34, 13], [0, 48, 13], 3.4, C.white), ball([0, -1, 25], [7, 7, 1.8], C.cream, [0, 0, 10]),
];
const melon = () => [
  { ...tube([-7, 0, 2], [7, 0, 2], 42, (p) => { const r = Math.hypot(p[1], p[2] - 2); return r > 38.6 ? C.leaf : r > 34.6 ? C.lettuce : r > 33 ? C.white : r > 12 && r < 30 && blotch([p[1] * 1.3, p[2] * 1.3, 0], 3, 5) > 0.76 ? C.ink : C.red; }), cuts: [[[0, -1, 0], 0]] }, // (a round slab, with everything below the table cut off)
];
const party = () => [tube([0, 0, 0], [0, 0, 52], 15, (p) => (mod(p[2], 13) < 1.6 ? C.barn : C.red), 21), tube([0, 0, 52], [0, 0, 55], 22.4, C.white), tube([0, 0, 54], [0, 0, 55.6], 19.6, C.cream)];
const shaker = () => [
  tube([0, 0, 0], [0, 0, 44], 17, (p) => (p[2] < 26 + Math.sin(p[0] / 5) * 2 ? C.white : C.silo), 12), tube([0, 0, 44], [0, 0, 52], 13, C.metal), ball([0, 0, 52], [13, 13, 9], (p) => (p[2] > 55 && mod(p[0], 5) < 2 && mod(p[1], 5) < 2 ? C.ink : C.metal)),
];
const ant = () => [ // carrying off a crumb
  ball([0, -13, 13], [7, 10, 7], C.rust), ball([0, 0, 12], [4.4, 6, 4.4], C.rust), ball([0, 11, 15], [6.4, 6.4, 6], C.rust), ball([0, 6, 29], [10, 9, 7], C.cream),
  ...[-1, 1].flatMap((m) => [
    ...[-6, 0, 6].flatMap((y) => [tube([m * 3, y * 0.7, 11], [m * 10, y * 1.4, 15], 1.1, C.dark), tube([m * 10, y * 1.4, 15], [m * 14, y * 1.8, 0], 1.1, C.dark)]),
    ball([m * 3.6, 15.4, 17.4], [2.2, 1.8, 2.8], C.eye), ball([m * 3.4, 16.8, 17], [1.1, 0.8, 1.6], C.ink), tube([m * 5, 4, 14], [m * 8, 6, 25], 1.1, C.dark),
  ]),
];
const basket = () => { // wicker, packed for a long afternoon
  const wicker = (p, n) => { const u = Math.abs(n[0]) > 0.7 ? p[1] : p[0]; return p[2] > 44 ? C.wood : (Math.floor(u / 7 + 100) + Math.floor(p[2] / 6)) % 2 ? C.wood : C.tan; };
  const cloth = (p) => ((Math.floor(p[0] / 7 + 100) + Math.floor(p[1] / 7 + 100)) % 2 ? C.red : C.white);
  const s = [block([0, 0, 25], [58, 36, 25], wicker), block([0, 0, 50], [60, 38, 3], C.trunk), ball([0, 0, 52], [52, 31, 9], cloth), block([-30, 37, 38], [14, 1.4, 14], cloth), block([30, -37, 38], [14, 1.4, 14], cloth)];
  for (let k = 0; k < 14; k++) { const at = (j) => { const a = j / 14 * Math.PI; return [Math.cos(a) * 56, 0, 46 + Math.sin(a) * 58]; }; s.push(tube(at(k), at(k + 1), 4, k % 2 ? C.wood : C.trunk)); }
  s.push(tube([-34, 6, 48], [-52, 10, 92], 8, (p) => (mod(p[2], 11) < 2 ? C.cream : C.bun), 6.4), ball([-52, 10, 92], [7, 7, 7], C.bun)); // a baguette
  s.push(tube([30, 6, 50], [34, 8, 80], 8, C.white), tube([34, 8, 80], [35, 8.6, 92], 8, C.white, 4), tube([35, 8.6, 92], [35.4, 8.8, 97], 5, C.blue)); // milk, of course
  s.push(ball([4, -14, 62], [10, 10, 9.4], C.red), ball([18, -16, 60], [9.4, 9.4, 9], C.green), ball([-14, -12, 62], [12, 9, 9], C.yellow));
  return s;
};
const fruit = () => {
  const s = [tube([0, 0, 0], [0, 0, 5], 24, C.white), tube([0, 0, 5], [0, 0, 34], 26, (p) => (Math.abs(p[2] - 25) < 3 ? C.blue : C.white), 52), tube([0, 0, 33], [0, 0, 36], 54, C.white)];
  for (const [x, y, z, r2, c] of [[-28, -20, 42, 15, C.red], [2, -30, 42, 15, C.orange], [31, -16, 43, 15, C.green], [-34, 12, 44, 15, C.orange], [0, 0, 56, 16, C.red], [32, 16, 46, 15, C.red], [2, 30, 46, 15, C.green]]) s.push(ball([x, y, z], [r2, r2, r2 * 0.94], c), tube([x, y, z + r2 * 0.8], [x + 2, y, z + r2 + 5], 1.4, C.trunk));
  for (let k = 0; k < 16; k++) s.push(ball([-30 + mod(k * 7, 22), -30 - mod(k * 5, 13), 56 - (k >> 2) * 6], [5.6, 5.6, 5.6], C.purple)); // grapes, over the rim
  for (const y of [-6, 4, 14]) for (let k = 0; k < 5; k++) { const at = (j) => [12 + j * 9, y - 8 + j * 1.5, 66 + Math.sin(j / 5 * Math.PI) * 11 - j * 2]; s.push(tube(at(k), at(k + 1), k ? 6 : 4, k === 0 || k === 4 ? C.wood : C.yellow, k === 4 ? 2.4 : 6)); } // bananas
  return s;
};
const chips = () => {
  const s = [tube([0, 0, 0], [0, 0, 28], 24, (p) => (mod(p[2], 9) < 1.4 ? C.trunk : C.wood), 44), tube([0, 0, 27], [0, 0, 30], 45.5, C.trunk)];
  for (let k = 0; k < 34; k++) { const a = k * 2.4, d = 38 * Math.sqrt(1 - k / 34); s.push(ball([Math.cos(a) * d, Math.sin(a) * d, 31 + k * 0.62], [10, 8.4, 1.8], k % 4 ? C.straw : C.gold, [k * 37 % 50 - 25, k * 53 % 60 - 30, k * 40])); }
  return s;
};
const ribs = () => [
  block([0, 0, 9], [40, 25, 6], (p, n) => (n[2] > 0.6 ? (mod(p[0], 11) < 2.4 ? C.dark : blotch(p, 4, 7) > 0.66 ? C.ember : C.barn) : mod(p[0], 11) < 4 ? C.cream : C.rust), [5]),
  ...Array.from({ length: 7 }, (_, k) => tube([-33 + k * 11, -31, 8], [-33 + k * 11, 31, 8], 2.6, C.cream)), ...Array.from({ length: 14 }, (_, k) => ball([-33 + (k >> 1) * 11, k % 2 ? 31 : -31, 8], [3.4, 3, 3.4], C.white)),
];
const steak = () => [ // a T-bone, straight off the grill
  ball([-9, 0, 8], [30, 24, 8], (p) => (mod(p[0] + p[1], 13) < 3 ? C.dark : C.patty)), ball([19, 4, 7], [21, 17, 7], (p) => (mod(p[0] + p[1], 13) < 3 ? C.dark : C.patty)),
  ball([-9, 0, 6], [32.6, 26.6, 5], C.cream), ball([19, 4, 5.6], [23.6, 19.6, 4.4], C.cream), tube([7, -22, 13], [9, 20, 13], 3, C.white), tube([-4, -20, 13.4], [19, -17, 12], 3, C.white), block([-14, 5, 17], [6, 6, 2], C.yellow, [0, 0, 24]),
];
const pitcher = () => [ // lemonade
  tube([0, 0, 0], [0, 0, 4], 25, C.silo), tube([0, 0, 4], [0, 0, 58], 25, (p, n) => ([[-9, 24], [10, 40], [-4, 50], [14, 16]].some(([x, z]) => Math.hypot(p[0] - x, p[2] - z) < 7 && p[1] < 0) ? ([[-9, 24], [10, 40], [-4, 50], [14, 16]].some(([x, z]) => Math.hypot(p[0] - x, p[2] - z) < 5 && p[1] < 0) ? C.cream : C.yellow) : LEMON), 28), tube([0, 0, 58], [0, 0, 72], 28, C.silo, 30), tube([0, 0, 71], [0, 0, 74], 31, C.white),
  ball([-10, -4, 74], [8, 8, 6], C.white), ball([9, 3, 74], [9, 8, 6], C.silo), ball([-27, 0, 73], [7, 7, 4], C.white),
  ...Array.from({ length: 7 }, (_, k) => { const at = (j) => [26 + Math.sin(j / 7 * Math.PI) * 18, 0, 16 + j * 7.4]; return tube(at(k), at(k + 1), 3.6, C.silo); }),
];
const LEMON = ramp('#f0e078');
const pie = () => [
  tube([0, 0, 0], [0, 0, 11], 31, C.metal, 38), tube([0, 0, 10], [0, 0, 13], 41, (p) => (mod(Math.atan2(p[1], p[0]) * 7, 2) < 1 ? C.bun : C.tan)),
  ball([0, 0, 11], [36, 36, 9], (p) => (mod(p[0] + p[1], 17) < 8 || mod(p[0] - p[1], 17) < 8 ? C.bun : C.barn)),
];

// Food on a plate, ready to be set down
const serving = (food, by = 0.82) => [tube([0, 0, 0], [0, 0, 2], 32, C.white), tube([0, 0, 2], [0, 0, 5], 44, (p) => { const d = Math.hypot(p[0], p[1]); return d > 36 && d < 40 ? C.blue : C.white; }), ...raised(scaled(food, by), 5)];
// A giant hand reaching down from above, holding on (or letting go). The arm carries on
// past the top of the picture: the game draws the rest of it
const hand = (skin, sleeve, cuff, open) => {
  const pale = [skin[2], skin[3], skin[4], skin[4], C.cream[4]], out = open ? 1.42 : 1, up = open ? 14 : 0;
  const s = [ball([0, 4, 74], [27, 17, 17], skin), ball([0, 5, 92], [19, 14, 20], skin), tube([0, 5, 92], [0, 5, 132], 14, skin, 15), tube([0, 5, 124], [0, 5, 134], 22, cuff), tube([0, 5, 132], [0, 5, 330], 23, sleeve, 27)];
  for (const [x, long] of [[-21, 4], [-7.4, 0], [6.4, 1], [19.6, 7]]) {
    const a = [x, -7, 72], b = [x * 1.16 * (open ? 1.25 : 1), -22 * out, 48 + long + up], c = [x * 1.1 * (open ? 1.4 : 1), -18 * out, 23 + long + up * 1.5];
    s.push(ball(a, [7.8, 7.8, 7.8], skin), tube(a, b, 7, skin, 6.8), ball(b, [6.9, 6.9, 6.9], skin), tube(b, c, 6.6, skin, 5.8), ball(c, [5.9, 5.9, 6.6], skin), ball([c[0], c[1] - 4.4, c[2] - 0.6], [3.7, 2.6, 4.6], pale));
  }
  const a = [23, 0, 76], b = [39 * out, -5, 56 + up], c = [33 * out, -12, 33 + up * 1.4]; // the thumb
  s.push(tube(a, b, 8.4, skin, 7.8), ball(b, [7.8, 7.8, 7.8], skin), tube(b, c, 7.6, skin, 6.4), ball(c, [6.5, 6.5, 7.4], skin));
  return s;
};
const plaid = (a, b, c) => (p) => (mod(p[2], 22) < 5 ? c : mod(Math.atan2(p[1] - 5, p[0]) * 23, 16) < 4 ? b : a);
const HANDS = [[ramp('#f0b898'), plaid(C.blue, C.white, C.teal), C.white], [ramp('#8c5434'), plaid(C.yellow, C.orange, C.white), C.orange], [ramp('#c88858'), plaid(C.green, C.leaf, C.cream), C.cream]];

// ---- Neo Beef City: a city that never sleeps ----
const N8 = { pink: flatColor('#f850a0'), cyan: flatColor('#50e0f8'), lamp: flatColor('#f8e8a0'), lit: flatColor('#f8c850'), lit2: flatColor('#f89848'), red: flatColor('#f84048'), white: flatColor('#f8f0f8'), green: flatColor('#60f890'),
  pane: ramp('#0c1020'), roof: ramp('#1c1c30'), kerb: ramp('#444a64') };
const streetLamp = () => [
  tube([0, 0, 0], [0, 0, 6], 4.6, N8.roof), tube([0, 0, 4], [0, 0, 92], 1.9, N8.kerb), tube([-20, 0, 96], [20, 0, 96], 1.5, N8.kerb),
  ...[-1, 1].flatMap((m) => [ball([m * 20, 0, 93.6], [7, 4.4, 3], N8.kerb), ball([m * 20, 0, 91.4], [5.8, 3.6, 2.6], N8.lamp)]),
];
// Ordinary cars, a good bit bigger than a kart. (Forward is +y, as for the karts)
const car = (paint, taxi = false) => {
  const body = (p) => (taxi && p[2] > 11 && p[2] < 14 && Math.abs(p[0]) > 12.6 ? (mod(p[1] + (p[2] > 12.5 ? 3 : 0), 6) < 3 ? C.ink : C.white) : paint);
  const s = [block([0, 0, 10.5], [13.4, 27, 4.6], body), ball([0, 25, 10.5], [13.2, 4.4, 4.6], paint), ball([0, -25, 10.5], [13.2, 4.4, 4.6], paint), block([0, 13, 14.6], [12, 12, 1.4], paint), block([0, -19, 14.8], [12, 7, 1.4], paint), block([0, 0, 6], [13.8, 27.6, 1.4], C.dark)];
  s.push(block([0, -3, 19.4], [10.6, 11.6, 4.8], (p, n) => (Math.abs(n[2]) > 0.6 || p[2] > 22.6 || (Math.abs(n[0]) > 0.6 && Math.abs(p[1] + 3) < 1.2) || Math.abs(Math.abs(n[0]) > 0.6 ? Math.abs(p[1] + 3) - 11 : Math.abs(p[0]) - 10) < 0.9 ? paint : C.glass)));
  for (const x of [-12.4, 12.4]) for (const y of [-16, 16]) s.push(tube([x - 1.6, y, 5.4], [x + 1.6, y, 5.4], 5.4, (p) => (Math.hypot(p[1] - y, p[2] - 5.4) < 2.6 ? C.metal : C.tire)));
  for (const m of [-1, 1]) s.push(ball([m * 9, 28.4, 11], [2.8, 1.8, 2.4], C.yellow), ball([m * 9, 29.4, 11], [1.7, 1.4, 1.5], C.white), ball([m * 9.4, -28.6, 11.4], [3, 1.5, 1.8], C.red));
  s.push(block([0, 29, 8], [5, 0.8, 1.6], C.dark), block([0, -29, 8.6], [4, 0.8, 1.8], C.white));
  if (taxi) s.push(block([0, -3, 26], [5, 2.4, 2], C.white));
  return s;
};
const foodCart = () => [
  block([0, 0, 19], [22, 13, 10], (p, n) => (n[1] > 0.7 && inWord('BUNS', -p[0], 25.4 - p[2], 1.6) ? C.red : p[2] > 27 ? C.metal : C.yellow)), block([0, 0, 30], [24, 15, 1.4], C.metal),
  ...[-1, 1].map((m) => tube([m * 23, -4, 9], [m * 19, -4, 9], 9, (p) => (Math.hypot(p[1] + 4, p[2] - 9) < 4 ? C.red : C.tire))), tube([-16, -13, 24], [-16, -30, 26], 1.6, C.metal), tube([16, -13, 24], [16, -30, 26], 1.6, C.metal),
  tube([0, 0, 30], [0, 0, 66], 1.5, C.metal), tube([0, 0, 60], [0, 0, 74], 31, (p) => (mod(Math.atan2(p[1], p[0]) / TAU * 8, 2) < 1 ? C.red : C.white), 3),
  ball([-10, 4, 34], [5, 7, 3.6], C.bun), ball([4, 4, 34], [5, 7, 3.6], C.bun), tube([15, 4, 31], [15, 4, 41], 3, C.red, 1.4),
];
const umbrellaCow = () => [
  ...grazing(spots(C.white, C.black, 11, 0.5), false), tube([0, 2, 30], [0, 2, 78], 1.3, C.metal),
  tube([0, 2, 58], [0, 2, 78], 32, (p) => (mod(Math.atan2(p[1] - 2, p[0]) / TAU * 8, 2) < 1 ? C.red : C.barn), 3), ball([0, 2, 79], [2, 2, 3], C.metal),
];

const beefSide = () => { // half a cow on a hook: ribs and red meat on one side, fat on the other
  const inside = (p, n) => (n[1] < -0.2 ? (p[2] > 34 && p[2] < 72 && mod(p[2] + Math.abs(p[0]) * 0.4, 7) < 2.4 ? C.cream : blotch(p, 4, 6) > 0.7 ? C.berry : C.red) : blotch(p, 6, 7) > 0.68 ? C.berry : C.cream);
  return [
    ball([0, 0, 82], [11, 9, 22], inside), ball([1, 0, 55], [16, 10, 25], inside), ball([-1, 0, 28], [14, 10, 18], inside), ball([9, 0, 16], [5, 5, 15], inside, [0, -14]),
    tube([0, 0, 100], [0, 0, 116], 3, C.cream), tube([0, 0, 112], [0, 0, 136], 1.4, C.metal),
  ];
};

// ---- Milky Way Raceway: up in space ----
const S = { cheese: ramp('#f4c440'), hole: ramp('#cc8c20'), meat: ramp('#a4583c'), meat2: ramp('#78382c'), onion: ramp('#e8c0f0'), hull: ramp('#a8b8d8'), dome: ramp('#78e8d8'), rim: ramp('#7c58c8') };
const HOLES = [[-26, -46, 24, 15], [22, -52, 10, 12], [4, -50, -34, 14], [-44, -34, -12, 12], [40, -36, 34, 13], [44, -34, -20, 10], [-8, -40, 48, 11], [-34, -28, -44, 9], [-12, -60, -6, 7]];
const cheeseMoon = () => [ball([0, 0, 62], [60, 60, 60], (p) => {
  for (const [x, y, z, r] of HOLES) { const l = Math.hypot(x, y, z) / 60, d = Math.hypot(p[0] - x / l, p[1] - y / l, p[2] - 62 - z / l); if (d < r) return d > r - 2.6 && p[2] - 62 - z / l < 0 ? C.cream : S.hole; }
  return S.cheese;
})];
const planet = () => { // a meatball with an onion ring around it
  const s = [ball([0, 0, 50], [36, 36, 36], (p) => (blotch(p, 5, 11) > 0.62 ? S.meat2 : blotch(p, 9, 5) > 0.82 ? C.rust : S.meat))], a = (k) => [Math.cos(k * TAU / 30) * 66, Math.sin(k * TAU / 30) * 66, 50 + Math.cos(k * TAU / 30) * 17];
  for (let k = 0; k < 30; k++) s.push(tube(a(k), a(k + 1.1), 6, k % 5 ? S.onion : C.white));
  return s;
};
const meteor = (seed) => [ball([0, 0, 20], [17, 16, 15], (p) => (blotch(p, seed, 6) > 0.6 ? S.meat2 : S.meat)), ...[[-10, -6, 26, 9], [10, -8, 14, 8], [3, -9, 29, 7]].map(([x, y, z, r]) => ball([seed % 2 ? x : -x, y, z], [r, r, r], (p) => (blotch(p, seed + 3, 5) > 0.64 ? S.meat2 : S.meat)))];
const ufo = (beat) => [
  ball([0, 0, 24], [44, 44, 9], S.hull), tube([0, 0, 22.6], [0, 0, 25.4], 45.5, S.rim), ball([0, 0, 28], [20, 20, 17], S.dome), ball([0, 0, 15], [17, 17, 5], N8.green),
  ...Array.from({ length: 12 }, (_, k) => ball([Math.cos(k * TAU / 12) * 36, Math.sin(k * TAU / 12) * 36, 19.4], [3.4, 3.4, 3.4], (k + beat) % 3 ? N8.lit : N8.red)),
  ball([0, -13, 33], [5, 4, 6], N8.white), ball([-2, -16.6, 34], [1.6, 1, 2.4], C.ink), ball([2.4, -16.6, 34], [1.6, 1, 2.4], C.ink),
];
const star = () => { // five points, and a friendly face
  const s = [ball([0, 0, 24], [9, 5, 9], C.yellow)];
  for (let k = 0; k < 5; k++) { const a = (90 + k * 72) * D; s.push(tube([0, 0, 24], [Math.cos(a) * 21, 0, 24 + Math.sin(a) * 21], 8.4, C.yellow, 1)); }
  for (const y of [-1, 1]) for (const m of [-1, 1]) s.push(ball([m * 3.6, y * 7.4, 26], [1.3, 1.6, 2.8], C.ink));
  return s;
};
const comet = (beat) => { // a meatball straight out of the pan, with a tail of fire and sauce
  const s = [], tail = [ramp('#f8e070'), ramp('#f89030'), ramp('#d83c24'), ramp('#8c2438')];
  for (let k = 13; k > 0; k--) { const u = k / 13, wag = Math.sin(k * 1.1 + beat * 2.1) * 3.4 * u; const r = 12 * (1 - u) ** 1.35 + 2; s.push(ball([8 + u * 56 + wag, k * 0.8, 17 + u * 74 - wag], [r, r, r], tail[Math.min(3, Math.floor(u * 3.4 + ((k + beat) % 3) * 0.3))])); }
  const meat = (seed) => (p) => (blotch(p, seed, 6) > 0.6 ? S.meat2 : blotch(p, seed + 9, 5) > 0.76 ? tail[2] : S.meat);
  s.push(ball([0, 0, 16], [15.5, 15.5, 15.5], meat(5)), ...[[-9, -7, 22, 8], [8, -9, 12, 7.5], [2, -8, 25, 6.5], [-7, -10, 9, 6]].map(([x, y, z, r], k) => ball([x, y, z], [r, r, r], meat(6 + k))));
  return s;
};
const milkRocket = () => [
  tube([0, 0, 16], [0, 0, 62], 15, (p) => (Math.hypot(p[0], p[2] - 46) < 7 && p[1] < 0 ? (Math.hypot(p[0], p[2] - 46) < 5 ? C.glass : C.metal) : Math.abs(p[2] - 26) < 4 ? C.blue : C.white)), tube([0, 0, 62], [0, 0, 80], 15, C.white, 7), tube([0, 0, 80], [0, 0, 88], 8, C.red), ball([0, 0, 88], [8, 8, 3], C.red),
  ...[0, 120, 240].map((a) => block([Math.sin(a * D) * 18, -Math.cos(a * D) * 18, 16], [1.6, 8, 12], C.red, [0, 0, a])), tube([0, 0, 10], [0, 0, 16], 11, C.dark, 8), tube([0, 0, 0], [0, 0, 10], 1, N8.lit, 8),
];

// ---- Items ----
const crate = () => { // a blue milk crate: moulded plastic full of square holes, a hand hole and a question mark on every side, four bottles inside
  const mark = ['.###.', '##.##', '...##', '..##.', '..##.', '.....', '..##.'], plastic = ramp('#2c68d8'), deep = ramp('#143478'), paint = ramp('#f8f4ec');
  const half = 11, thick = 1.3, z = 13;
  const wall = (p, n) => {
    if (Math.abs(n[2]) > 0.7) return plastic;
    const front = Math.abs(n[1]) > 0.7, inside = Math.abs(p[front ? 1 : 0]) < half - thick / 2;
    const u = (front ? -p[0] * Math.sign(n[1]) : p[1] * Math.sign(n[0])) * (inside ? -1 : 1), v = p[2] - z, a = Math.abs(u);
    if (!inside && mark[Math.floor((5 - v) / 1.7)]?.[Math.floor((u + 4.25) / 1.7)] === '#') return paint;
    if (!inside && a < 4.9 && v < 6.2 && v > -8.2) return plastic; // the flat plate behind the question mark
    if (v > 6.6) return v < 9 && a < 4.4 ? deep : plastic; // the rim, with its hand hole
    if (a > half - 1.8 || v < -half + 1.8) return plastic;
    return mod(u + 1.4, 2.8) > 0.85 && mod(v + half - 1.8, 2.8) > 0.85 ? deep : plastic;
  };
  const s = [block([0, 0, 3], [half - thick, half - thick, 1], deep)];
  for (const m of [1, -1]) {
    s.push(block([0, m * (half - thick / 2), z], [half, thick / 2, half], wall), block([m * (half - thick / 2), 0, z], [thick / 2, half, half], wall));
    s.push(block([0, m * (half + 0.1), 23.2], [half + 0.6, 0.6, 0.9], plastic), block([m * (half + 0.1), 0, 23.2], [0.6, half + 0.6, 0.9], plastic)); // the lip
  }
  for (const x of [-4.8, 4.8]) for (const y of [-4.8, 4.8]) s.push(tube([x, y, 4], [x, y, 23], 4.2, C.white), tube([x, y, 23], [x, y, 26], 4.2, C.white, 2.3), tube([x, y, 26], [x, y, 28], 2.7, C.red));
  return s;
};
// A burger patty: a round, flat disc with a darker side and grill marks on top
const patty = () => {
  const top = ramp('#9c5830'), grilled = (p) => { const u = p[0] * 0.8 + p[1] * 0.6, v = p[1] * 0.8 - p[0] * 0.6; return Math.hypot(u, v) < 9.4 && (mod(u + 1, 5.4) < 2 || Math.abs(v - 4) < 0.9) ? C.dark : top; };
  return [tube([0, 0, 4.8], [0, 0, 8.6], 11.4, C.patty), tube([0, 0, 8.6], [0, 0, 9.6], 11.4, grilled, 10.6)];
};
// A bull at full gallop, head down: legs stretched out, or gathered under it
const bull = (step) => {
  const hide = ramp('#8c3820'), s = [ball([0, -3, 25], [10.5, 18, 10], hide), ball([0, 9, 28], [12, 11, 12.5], hide), ball([0, -15, 26], [9.4, 8, 9], hide)];
  for (const x of [-6, 6]) for (const y of [-14, 11]) { const reach = (y > 0 ? 1 : -1) * (step ? 9 : -7); s.push(tube([x, y, 20], [x, y + reach * 0.5, 10], 3.6, hide, 2.8), tube([x, y + reach * 0.5, 10], [x, y + reach, 2.6], 2.6, C.dark), ball([x, y + reach, 2], [2.8, 3.2, 2], C.ink)); }
  s.push(tube([0, 14, 29], [0, 24, 22], 8, hide, 6.4), ball([0, 26, 20], [6.8, 7.4, 6.6], hide), ball([0, 32, 16.4], [5, 4, 4.2], C.pink));
  s.push(tube([-2.2, 36, 14.6], [2.2, 36, 14.6], 1.2, C.gold));
  for (const m of [-1, 1]) s.push(tube([m * 5, 24, 25], [m * 12, 26, 28], 2.4, C.cream, 1.9), tube([m * 12, 26, 28], [m * 13.4, 32, 33], 1.9, C.cream, 0.5), ball([m * 8.6, 21, 22], [4, 1.5, 2.2], hide), ball([m * 5, 30.4, 22.4], [1.6, 1.4, 1.6], C.yellow));
  s.push(tube([0, -21, 32], [0, -30, step ? 38 : 32], 1.2, hide), ball([0, -31, step ? 39 : 32], [2.2, 2.6, 2.6], C.ink));
  return s;
};
// A butcher's cleaver, held level with its edge down, and the drone that carries it by the back of the blade
const cleaver = () => [
  block([-5, 0, 10], [13, 1.2, 9], (p) => (p[2] < 4.4 ? C.white : Math.hypot(p[0] + 14.4, p[2] - 15.4) < 1.5 ? C.dark : C.metal)), block([-5, 0, 18.6], [13, 1.7, 1], C.metal),
  tube([8, 0, 15.6], [12, 0, 15.6], 1.9, C.metal), tube([11.4, 0, 15.6], [25, 0, 14.8], 2.7, C.wood, 3.1), ball([25, 0, 14.8], [2.6, 3.1, 3.3], C.wood), ...[15, 20.6].map((x) => ball([x, -2.8, 15.3], [0.9, 0.7, 0.9], C.gold)),
];
const drone = (beat, open = false) => [
  ball([0, 0, 13], [13, 11, 7], C.red), tube([0, 0, 12], [0, 0, 14.4], 13.4, C.white), ball([0, -9, 11], [4.4, 4, 4.4], C.ink), ball([-1, -12.4, 12.4], [1.6, 1.2, 1.6], C.red), 
  // two claws: around the back of the blade, or let go
  ...[-1, 1].flatMap((m) => { const o = open ? 5 : 0; return [tube([m * 6, 0, 9], [m * (9 + o * 0.7), 0, 5], 1.7, C.metal), ball([m * (9 + o * 0.7), 0, 5], [2.2, 2.2, 2.2], C.dark), ...[-2.4, 2.4].flatMap((y) => [tube([m * (9 + o * 0.7), y, 5], [m * (9 + o), y * 1.3, 1], 1.6, C.dark), tube([m * (9 + o), y * 1.3, 1], [m * (7 + o), y * 1.1, -1.6], 1.5, C.dark, 0.9)])]; }),
  ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].flatMap(([x, y], k) => { const a = (beat * 60 + k * 25) * D, c = Math.cos(a) * 11, z = Math.sin(a) * 11, at = [x * 23, y * 14, 19]; return [tube([x * 8, y * 6, 14], [at[0], at[1], 15], 2, C.dark), tube([at[0], at[1], 13], [at[0], at[1], 19], 2.6, C.metal), tube([at[0] - c, at[1] - z, 20], [at[0] + c, at[1] + z, 20], 1.3, C.white)]; }),
];
// A hot sauce bottle: a round body with a big label, sloping shoulders, a long neck and a ball for a cap.
// glass and band = the color at a point on the body and on the neck
const hotBottle = (glass, band, cap) => [
  tube([0, 0, 0], [0, 0, 1], 4.7, glass, 5.2), tube([0, 0, 1], [0, 0, 9], 5.2, glass), tube([0, 0, 9], [0, 0, 11], 5.2, glass, 4.2), tube([0, 0, 11], [0, 0, 12.6], 4.2, glass, 2.7),
  tube([0, 0, 12.6], [0, 0, 16.2], 2.7, band, 2.1), ...cap,
];
const sauce = (inside = ramp('#c8401c')) => hotBottle((p) => (p[1] < 0 && p[2] > 2.4 && p[2] < 8.6 && Math.abs(p[0]) < 4.4 ? (Math.abs(p[2] - 5.2) < 1.2 && Math.abs(p[0]) < 3 ? C.red : C.yellow) : inside), (p) => (p[2] < 14 ? C.red : C.yellow), [[16.2, 17.6, 2.1, 3.3], [17.6, 19.6, 3.3, 3.3], [19.6, 21, 3.3, 2.2]].map(([from, to, r, r2]) => tube([0, 0, from], [0, 0, to], r, ramp('#d8b080'), r2)));
const three = (shapes, s, spots) => spots.flatMap((o) => shapes.map((p) => ({ ...p, at: p.at.map((v, k) => o[k] + v * s), size: p.size.map((v) => v * s), color: typeof p.color === 'function' ? (q, n) => p.color(q.map((v, k) => (v - o[k]) / s), n) : p.color })));
const ITEMS = {
  milk: [tube([0, 0, 0], [0, 0, 12], 5.6, (p) => (p[2] > 3.4 && p[2] < 9 ? (Math.abs(p[2] - 6.2) < 1.2 ? C.white : C.blue) : C.white)), tube([0, 0, 12], [0, 0, 16], 5.6, C.white, 2.8), tube([0, 0, 16], [0, 0, 18.6], 2.8, C.white), tube([0, 0, 18], [0, 0, 20.4], 3.5, C.red)],
  patty: patty(),
  sauce: sauce(),
  lasso: [...Array.from({ length: 14 }, (_, k) => { const at = (j) => [Math.cos(j * TAU / 14) * 8, -1, 11 + Math.sin(j * TAU / 14) * 7.4]; return tube(at(k), at(k + 1), 2, k % 2 ? C.tan : C.straw); }), tube([-6, -2, 6], [-9, -2, 0.6], 2, C.tan), ball([5, -2, 16.4], [2.8, 2.8, 2.8], C.trunk)],
  bell: (() => { // all gold, polished: a bright streak down one side, a paler rim
    const gold = ramp('#f8c020'), pale = ramp('#ffe070'), deep = ramp('#c88410'), streak = (p) => { const wide = 9 - (p[2] - 2.4) * 0.31, m = p[0] / wide; return p[1] < 0 && m > -0.62 && m < -0.34 && p[2] > 4.6 ? C.white : gold; };
    return [tube([0, 0, 2.4], [0, 0, 14], 9, streak, 5.4), tube([0, 0, 1.4], [0, 0, 3.6], 9.8, pale), ball([0, 0, 14], [5.4, 5.4, 2.4], gold), ball([0, -1, 1], [2.6, 2.6, 2.4], deep), block([0, 0, 18], [4.4, 1.6, 2.6], (p) => (Math.abs(p[0]) < 2.4 && p[2] < 19 ? C.dark : pale))];
  })(),
  herd: [ // three heads, shoulder to shoulder, coming at you through the dust
    ...[[ramp('#8c4426'), ramp('#d89878'), 0.56, [6.4, -9, 8.6]], [ramp('#c8a070'), ramp('#f0d0b0'), 0.56, [-6.4, -9, 8.6]], [ramp('#40384c'), ramp('#a098a8'), 0.7, [0, 5, -0.8]]].flatMap(([coat, snout, size, at]) => three([
      ball([0, 0, 9], [6.6, 5, 7.4], coat), ball([0, 4, 4.4], [4.6, 4, 4], snout), ...[-1, 1].flatMap((m) => [tube([m * 5, 0, 13], [m * 9, 0, 14], 2.1, C.cream, 1.8), tube([m * 9, 0, 14], [m * 9.8, 0, 19], 1.8, C.cream, 0.6), ball([m * 2.8, 5, 10.6], [1.7, 1, 1.4], C.white), ball([m * 2.4, 5.8, 10.4], [0.9, 0.7, 1], C.ink), ball([m * 1.8, 7.8, 4.8], [0.8, 0.6, 0.9], C.ink)]),
    ], size, [at])), ...[-1, 1].map((m) => ball([m * 8.6, 8, 2], [2.8, 2, 2], C.white)),
  ],
  bull: three([ // face on: a heavy brow, wide horns, a gold ring, and steaming
    ball([0, 0, 22], [12, 10, 11], ramp('#a04424')), ball([0, 4, 31], [8, 6, 4], ramp('#5c2014')), ball([0, 9, 12], [8.4, 7, 7], C.pink), tube([-2.6, 16.4, 9], [2.6, 16.4, 9], 1.5, C.gold), tube([-2.6, 16.4, 9], [-2, 16.4, 5.6], 1.3, C.gold), tube([2.6, 16.4, 9], [2, 16.4, 5.6], 1.3, C.gold), tube([-2, 16.4, 5.4], [2, 16.4, 5.4], 1.3, C.gold),
    ...[-1, 1].flatMap((m) => [tube([m * 8, 0, 28], [m * 19, 1, 29], 4, C.cream, 3.4), tube([m * 19, 1, 29], [m * 22, 3, 40], 3.4, C.cream, 0.8), ball([m * 14.4, -1, 21.6], [5.4, 2, 3], ramp('#a04424')),
      ball([m * 5.2, 9, 23], [3.2, 2, 3], C.white), ball([m * 4.4, 10.8, 22.4], [1.5, 1, 1.8], C.ink), block([m * 5.4, 10, 26.4], [4.6, 2, 1.5], C.ink, [0, m * 24]), ball([m * 3.4, 15.4, 13], [1.5, 1, 1.7], C.ink), ball([m * 14, 14, 8], [4, 2, 2.6], C.white), ball([m * 18.6, 14, 6], [2.6, 2, 1.9], C.white)]),
  ], 0.54, [[0, 0, 0]]),
  drone: [...three(drone(0), 0.36, [[0, 0, 12.4]]), ...three(cleaver(), 0.44, [[0, 0, 1.4]])],
  patties2: three(patty(), 0.68, [[-3.6, 3, 5], [3.6, -3, 0]]),
  sauces2: three(sauce(), 0.86, [[-5.4, 2, 2], [5.4, -2, 0]]),
  patties: three(patty(), 0.58, [[0, 5, 6], [-5.6, -3, 0], [5.6, -3, 0]]),
  sauces: three(sauce(), 0.74, [[0, 4, 4], [-6.6, -2, 0], [6.6, -2, 0]]),
  gas: [ // toot: a fat green puff, a smaller one and a tiny one, drifting off
    ...[[-3.4, 1, 7.4, 6.2], [-8, 0, 4.6, 3.6], [2.2, 0, 4.4, 3.8], [-4, -4, 3.6, 3.4], [5.2, 0, 14.6, 3.6], [8, 0, 13.4, 2.6], [8.4, 0, 20.6, 1.9]].map(([x, y, z, size]) => ball([x, y, z], [size, size, size * 0.88], ramp('#b0c830'))),
  ],
  clang: [ // a plain old cowbell: four flat sides, on a leather strap
    ...[0, 1, 2, 3, 4, 5, 6].map((n) => block([0, 0, 3 + n * 1.8], [7.7 - n * 0.6, 4 - n * 0.3, 0.95], ramp('#a8683c'))), block([0, 0, 2], [8.6, 4.7, 0.9], ramp('#e0a868')), block([0, 0, 15.6], [4.5, 2.5, 0.8], ramp('#e0a868')),
    ball([0, -1, 0.4], [2.4, 2.4, 2], C.dark), ...[-1, 1].map((m) => block([m * 3.4, 0, 18], [1, 1, 2], ramp('#5c3a24'))), block([0, 0, 20.2], [4.4, 1, 1], ramp('#5c3a24')),
  ],
  goldsauce: sauce(ramp('#38323e')), // the extra hot one: the same bottle in black (game.js puts flames behind it)
};

// ---- Flat pictures: letters ----
// Bold round letters made of thick strokes (x 0-10, y 0-14, from the top left)
const STROKES = {
  B: [[0, 0, 0, 14], [0, 0, 6, 0], [6, 0, 8, 3], [8, 3, 6, 6.6], [0, 6.6, 6, 6.6], [6, 6.6, 9, 10], [9, 10, 6.4, 14], [0, 14, 6.4, 14]],
  E: [[0, 0, 0, 14], [0, 0, 8, 0], [0, 7, 6.6, 7], [0, 14, 8, 14]],
  F: [[0, 0, 0, 14], [0, 0, 8, 0], [0, 7, 6.6, 7]],
  K: [[0, 0, 0, 14], [8.6, 0, 0.8, 7.4], [2.6, 6, 9, 14]],
  A: [[0, 14, 4.6, 0], [4.6, 0, 9.2, 14], [2, 9.6, 7.2, 9.6]],
  R: [[0, 0, 0, 14], [0, 0, 6, 0], [6, 0, 8.4, 3.6], [8.4, 3.6, 6, 7.2], [0, 7.2, 6, 7.2], [4, 7.2, 9, 14]],
  T: [[0, 0, 10, 0], [5, 0, 5, 14]],
};
// Letters cut like steaks: marbled red meat, a rim of fat, a dark outline
const meatText = (text, size, thick, w, h, arch, veins) => {
  const out = new Uint8Array(w * h * 4), put = (x, y, c) => out.set([...c, 255], (y * w + x) * 4);
  const pitchX = (w - 14 - 9 * size) / (text.length - 1);
  const dist = (x, y) => {
    let best = 99;
    [...text].forEach((ch, k) => {
      const lift = arch * (1 - ((k - (text.length - 1) / 2) / (text.length / 2)) ** 2);
      const ox = 7 + k * pitchX, oy = h - 9 - 14 * size - lift;
      if (Math.abs(x - ox - 5 * size) > 9 * size + 8) return;
      for (const [x1, y1, x2, y2] of STROKES[ch]) {
        const ax = ox + x1 * size, ay = oy + y1 * size, bx = (x2 - x1) * size, by = (y2 - y1) * size;
        const t = Math.max(0, Math.min(1, ((x - ax) * bx + (y - ay) * by) / (bx * bx + by * by)));
        best = Math.min(best, Math.hypot(x - ax - bx * t, y - ay - by * t));
      }
    });
    return best;
  };
  const meat = ramp('#d42c34'), fat = ramp('#fce4cc');
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = dist(x, y);
    if (d <= thick - 1.9) {
      const vein = veins && Math.abs(blotch([x, y * 1.5, 3], 5, 7) - 0.5) < 0.026;
      const lit = dist(x - 1, y - 2) > thick - 1.9, dim = dist(x + 1, y + 2) > thick - 1.9;
      put(x, y, vein ? fat[3] : meat[lit ? 4 : dim ? 1 : y / h > 0.62 ? 2 : 3]);
    } else if (d <= thick) put(x, y, dist(x + 1, y + 1.5) > thick ? fat[2] : fat[4]);
    else if (d <= thick + 1.4 || dist(x, y - 3) <= thick + 1.4) put(x, y, OUTLINE);
  }
  return { w, h, data: out };
};
const sign = () => { // a roadside board for the farm
  const art = draw([block([0, 0, 34], [38, 2, 17], (p) => (Math.abs(p[0]) > 35 || Math.abs(p[2] - 34) > 14 ? C.wood : C.cream)), tube([-27, 1, 0], [-27, 1, 20], 2.6, C.wood), tube([27, 1, 0], [27, 1, 20], 2.6, C.wood)], { w: 84, h: 64, base: 5, pitch: 4 });
  const word = meatText('BEEF', 1.32, 3.6, 66, 34, 0, false);
  for (let y = 0; y < word.h; y++) for (let x = 0; x < word.w; x++) {
    const k = (y * word.w + x) * 4, j = ((y + 7) * 84 + x + 9) * 4;
    if (word.data[k + 3]) art.data.set(word.data.subarray(k, k + 4), j);
  }
  return art;
};

// ---- Files ----
const png = ({ w, h, data }) => {
  const colors = new Map();
  for (let k = 0; k < data.length; k += 4) { const c = data[k + 3] ? data[k] << 16 | data[k + 1] << 8 | data[k + 2] : -1; if (!colors.has(c)) colors.set(c, colors.size); }
  const small = colors.size <= 256, size = small ? 1 : 4;
  const raw = Buffer.alloc((w * size + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = (y * w + x) * 4, j = y * (w * size + 1) + 1 + x * size;
    if (small) raw[j] = colors.get(data[k + 3] ? data[k] << 16 | data[k + 1] << 8 | data[k + 2] : -1);
    else raw.set(data.subarray(k, k + 4), j);
  }
  const chunk = (type, body) => {
    const b = Buffer.concat([Buffer.from(type), body]), o = Buffer.alloc(b.length + 8);
    o.writeUInt32BE(body.length, 0); b.copy(o, 4); o.writeUInt32BE(crc32(b), b.length + 4);
    return o;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = small ? 3 : 6;
  const parts = [Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head)];
  if (small) {
    const list = [...colors.keys()];
    parts.push(chunk('PLTE', Buffer.from(list.flatMap((c) => (c < 0 ? [0, 0, 0] : [c >> 16, c >> 8 & 255, c & 255])))), chunk('tRNS', Buffer.from(list.map((c) => (c < 0 ? 0 : 255)))));
  }
  parts.push(chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)));
  return Buffer.concat(parts);
};
const enlarge = ({ w, h, data }, n) => {
  const out = new Uint8Array(w * n * h * n * 4);
  for (let y = 0; y < h * n; y++) for (let x = 0; x < w * n; x++) { const k = (Math.floor(y / n) * w + Math.floor(x / n)) * 4; out.set(data.subarray(k, k + 4), (y * w * n + x) * 4); }
  return { w: w * n, h: h * n, data: out };
};

// Pack rows of same-size pictures into one big sheet. Each thing is drawn at full,
// half and quarter size, so it stays crisp far away.
const SHEET = 2048;
// The farm shares its sheet with everything every race needs. The other tracks'
// scenery has a sheet each, loaded when someone goes there.
const info = {}, sheets = {};
let onSheet = 'main';
const put = (art, name = onSheet) => {
  const sheet = sheets[name] ||= { placed: [], x: 0, y: 0, rowH: 0 };
  if (sheet.x + art.w > SHEET) { sheet.x = 0; sheet.y += sheet.rowH; sheet.rowH = 0; }
  const spot = [sheet.x, sheet.y];
  sheet.placed.push([art, ...spot]);
  sheet.x += art.w; sheet.rowH = Math.max(sheet.rowH, art.h);
  return spot;
};
const jobs = []; // every picture to draw
const add = (name, frames, { w, h, base = 6, pitch = 16, zoom = 1, sizes = [1, 0.5, 0.25], edge }) => { // (zoom: more pixels than the model has units)
  const from = onSheet;
  info[name] = { ...(from === 'main' ? {} : { sheet: from }), sizes: sizes.map((z) => {
    const size = { w: Math.round(w * z), h: Math.round(h * z), base: Math.max(1, Math.round(base * z)), at: [] };
    frames.forEach(({ shapes, yaw }, k) => jobs.push({ keep: (art) => { size.at[k] = put(art, from); }, run: () => draw(shapes, { ...size, yaw, pitch, edge, zoom: z * zoom, fine: z < 0.5 ? 6 : 4 }) }));
    return size;
  }) };
};
const turns = (shapes, n) => Array.from({ length: n }, (_, k) => ({ shapes, yaw: k * 360 / n }));

for (const r of RACERS) add(r.file, turns(sitting(r), 16), { w: 60, h: 78, base: 8, pitch: 8, sizes: [1] });
// Little faces for the map and the results
for (const r of RACERS) add(`${r.file}-face`, [{ shapes: raised(cowHead(r), -29), yaw: 180 }], { w: 58, h: 38, base: 2, pitch: 4, sizes: [0.38] });
// For the time trials button. (y is toward the back, so the dial is at the front)
const stopwatch = () => [
  tube([0, -3, 14], [0, 3, 14], 13, C.gold), tube([0, -4, 14], [0, -3, 14], 10.4, (p) => { const a = Math.atan2(p[0], p[2] - 14), d = Math.hypot(p[0], p[2] - 14); return d > 7.6 && Math.abs(mod(a / TAU * 4 + 0.5, 1) - 0.5) < 0.09 ? C.ink : C.white; }),
  tube([0, -5, 14], [4.6, -5, 20], 1.1, C.red), tube([0, -5, 14], [-3, -5, 14], 1.1, C.red), ball([0, -5, 14], [1.8, 1.4, 1.8], C.red),
  tube([0, 0, 26], [0, 0, 29.4], 2, C.gold), tube([0, 0, 29], [0, 0, 32], 4, C.red), tube([8.6, 0, 23], [11, 0, 25.4], 2, C.gold),
];
add('stopwatch', [{ shapes: stopwatch(), yaw: 0 }], { w: 34, h: 38, base: 2, pitch: 0 });
for (const [name, shapes] of Object.entries(ITEMS)) add(`item-${name}`, [{ shapes, yaw: ['herd', 'bull'].includes(name) ? 180 : 0 }], { w: 26, h: 26, base: name.startsWith('patt') ? 7 : 3, pitch: name === 'patty' ? 48 : name.startsWith('patties') ? 40 : 10, sizes: ['milk', 'sauce'].includes(name) ? [1, 0.5] : [1] });
add('puff', [0, 1, 2].map((k) => ({ shapes: [[0, 0, 15, 13], [-11, 2, 11, 9], [11, -2, 11, 9.6], [-5, 4, 21, 8.6], [7, 2, 21, 8]].map(([x, y, z, size]) => ball([x, y, z], [size, size, size * 0.92], ramp('#b0c830'))), yaw: k * 63 })), { w: 56, h: 40, base: 4, pitch: 14, edge: [116, 140, 28], sizes: [1, 0.5, 0.25] }); // one puff of a gas cloud
add('bull', [...turns(bull(0), 16), ...turns(bull(1), 16)], { w: 80, h: 58, base: 12 });
add('drone', [false, true].flatMap((open) => [0, 1, 2].map((beat) => ({ shapes: drone(beat, open), yaw: 0 }))), { w: 74, h: 50, base: 15, pitch: 6, sizes: [1, 0.5] });
add('cleaver', [{ shapes: three(cleaver(), 1, [[5, 0, 0]]), yaw: 0 }], { w: 72, h: 30, base: 4, pitch: 4, sizes: [1, 0.5] });
add('flying-patty', turns(patty(), 12), { w: 32, h: 26, base: 6, pitch: 32, sizes: [1, 0.5] }); // spinning like a frisbee
// Trophies: a cup with horns for handles
const trophy = (metal, base, horn = C.cream) => [
  tube([0, 0, 0], [0, 0, 6], 11, base, 9.6), block([0, -9.8, 3.4], [4.6, 1, 1.8], metal), tube([0, 0, 6], [0, 0, 9], 7, metal, 3.4), tube([0, 0, 9], [0, 0, 18], 2.6, metal), ball([0, 0, 18], [4, 4, 2], metal),
  tube([0, 0, 19], [0, 0, 27], 5.4, metal, 11), tube([0, 0, 27], [0, 0, 38], 11, metal, 12.4), tube([0, 0, 37.4], [0, 0, 39.6], 13.6, metal), tube([0, 0, 39], [0, 0, 40], 11, C.trunk),
  ball([0, -11, 31], [3.4, 2.6, 4.2], C.red), ...[-1, 1].flatMap((m) => [tube([m * 11, 0, 29], [m * 18, 0, 32], 2.6, horn, 2.1), tube([m * 17.6, 0, 31.6], [m * 20, 0, 42], 2.2, horn, 0.6)]),
];
// The special one, for winning every race: blue diamond and gold, with a star on it
add('trophy-star', [{ shapes: [...trophy(ramp('#68d0f8'), C.gold, C.gold).filter((s) => s.color !== C.red), ...Array.from({ length: 5 }, (_, k) => { const a = (90 + k * 72) * D; return tube([0, -12.6, 31], [Math.cos(a) * 7.4, -12.6, 31 + Math.sin(a) * 7.4], 2.9, C.yellow, 0.8); }), ball([0, -12.6, 31], [3.4, 2.4, 3.4], C.yellow)], yaw: 0 }], { w: 48, h: 50, base: 4, pitch: 10, sizes: [1, 0.5] });
for (const [name, metal] of [['gold', C.gold], ['silver', C.metal], ['bronze', ramp('#c8783c')]]) add(`trophy-${name}`, [{ shapes: trophy(metal, C.wood), yaw: 0 }], { w: 48, h: 50, base: 4, pitch: 10, sizes: [1, 0.5] });
// The cups' emblems: an icon on a badge. A cow's hoof on a round one, and a bull's horns on a shield
const chain = (spots, color) => spots.flatMap(([x, z, r, c = color], k) => [ball([x, -12, z], [r, r, r], c), ...(k ? [tube([spots[k - 1][0], -12, spots[k - 1][1]], [x, -12, z], spots[k - 1][2], c, r)] : [])]); // (far enough in front of the badge to get a dark edge)
const twice = (spots, color) => [-1, 1].flatMap((m) => chain(spots.map(([x, ...rest]) => [x * m, ...rest]), color));
const rays = (light, dark, z) => (p) => (Math.floor((Math.atan2(p[2] - z, p[0]) / TAU + 1) * 16 + 0.5) % 2 ? light : dark);
const RIM = [ramp('#ffd848'), C.gold, ramp('#c88818')], rim = (p) => RIM[p[2] - p[0] > 52 ? 0 : p[2] - p[0] < 12 ? 2 : 1];
const shield = (r, y, color) => ({ ...block([0, y, 32], [r, 2, r], color), cuts: [[16, 0.99], [30, 0.97], [45, 0.98], [60, 1.01], [76, 1.03]].flatMap(([a, far]) => [-1, 1].map((m) => [[m * Math.sin(a * D), 0, -Math.cos(a * D)], far])) });
// A cow's foot, traced from a photo (Mitch's): corners are in the photo's pixels
const foot = () => {
  const X = (x) => (x - 350) * 0.07, Z = (y) => 32 - (y - 285) * 0.07, trace = (list, y, color) => cutout(list.map(([a, b]) => [X(a), Z(b)]), y, (p) => color(p[0] / 0.07 + 350, (32 - p[2]) / 0.07 + 285));
  const [shine, horn, heel, fur, shade] = ['#e0a088', '#a85c44', '#5c3434', '#f4f0e8', '#ccc0b8'].map(ramp);
  return [
    trace([[540, 215], [596, 165], [626, 220], [618, 252], [580, 248]], -12, () => heel),
    trace([[186, 262], [150, 350], [105, 435], [84, 488], [96, 508], [130, 518], [152, 506], [205, 415], [246, 330], [250, 280]], -12, (x, y) => (x + y * 0.5 < 352 ? shine : horn)),
    trace([[274, 290], [255, 380], [212, 452], [172, 500], [170, 520], [186, 534], [240, 545], [340, 545], [430, 524], [490, 482], [515, 430], [547, 350], [548, 290]], -24, (x, y) => { const u = x + Math.max(0, y - 340) * 0.62; return u < 335 ? shine : u < 470 + (y - 400) * 0.35 ? horn : heel; }),
    trace([[300, -80], [295, 5], [275, 80], [235, 170], [190, 245], [182, 280], [215, 300], [248, 312], [262, 268], [282, 318], [340, 330], [420, 334], [500, 330], [550, 312], [538, 235], [560, 200], [598, 165], [595, 80], [586, -80]].map(([x, y]) => { const a = X(x), b = Z(y) - 32, r = Math.hypot(a, b); return b > 0 && r > 24.5 ? [350 + a / r * 24.5 / 0.07, 285 - b / r * 24.5 / 0.07] : [x, y]; }), -36, (x, y) => (x > 500 - Math.max(0, y - 200) * 0.25 || (y > 185 && Math.abs(x - 278 + (y - 215) * 0.2) < 14) ? shade : fur)),
  ];
};
const hoofCup = () => [
  tube([0, 0, 32], [0, 4, 32], 30, rim), tube([0, -1, 32], [0, 0, 32], 25, rays(C.green, ramp('#58c058'), 32)),
  ...foot(),
];
const hornCup = () => [
  shield(30, 2, rim), shield(24, -1, rays(C.blue, ramp('#4c8cf0'), 32)),
  ...twice([[3, 27, 6.2], [9, 26.6, 6], [14.4, 30, 5.2], [17, 36, 4.2], [16.4, 42.4, 2.9, C.tan], [13.4, 48.4, 1.1, C.trunk]], C.white),
  tube([-5, -12, 27], [5, -12, 27], 7, C.rust), ...[-1, 1].map((m) => tube([m * 4.6, -12, 27], [m * 7.4, -12, 27], 7.8, C.gold)), // (held together by a leather grip)
];
add('cup-hoof', [{ shapes: hoofCup(), yaw: 0 }], { w: 68, h: 68, base: 2, pitch: 0, sizes: [1, 0.5] });
add('cup-horn', [{ shapes: hornCup(), yaw: 0 }], { w: 68, h: 68, base: 2, pitch: 0, sizes: [1, 0.5] });
add('box', Array.from({ length: 16 }, (_, k) => ({ shapes: crate(), yaw: k * 11.25 })), { w: 60, h: 62, base: 8, zoom: 1.7, sizes: [1, 0.84, 0.7, 0.58, 0.48, 0.4, 0.33, 0.27, 0.22, 0.17] }); // (many sizes, so the holes stay crisp all the way in)

// Every cow in every kart, 32 angles each. Each pairing is its own small file, so
// the game only loads the ones it needs. All are laid out alike: 8 to a row at full
// size, then 16 to a row at half size, then 32 to a row at quarter size.
const CELL = { w: 88, h: 96, base: 14 };
const wanted = isMainThread ? process.argv.slice(2) : workerData.wanted;
const pairs = RACERS.flatMap((r) => KARTS.filter((k) => !wanted.length || wanted.includes(r.file) || wanted.includes(k.file)).map((k) => ({ file: `${r.file}-${k.file}`, shapes: racer(r, k), arts: [] })));
for (const pair of pairs) for (const [n, z] of [1, 0.5, 0.25].entries()) for (let k = 0; k < 32; k++) {
  const size = { w: CELL.w * z, h: CELL.h * z, base: Math.round(CELL.base * z) };
  jobs.push({ keep: (art) => pair.arts.push([art, (k % (8 << n)) * size.w, CELL.h * [0, 4, 5][n] + Math.floor(k / (8 << n)) * size.h]), run: () => draw(pair.shapes, { ...size, yaw: k * 11.25, zoom: z, fine: z < 0.5 ? 6 : 4 }) });
}
add('barn', turns(barn(), 16), { w: 128, h: 104, base: 20, sizes: [1, 0.5] });
add('tractor', turns(tractor(), 16), { w: 84, h: 72, base: 14, sizes: [1, 0.5] });
const patched = spots(C.white, C.black, 11, 0.5), brown = spots(C.white, C.rust, 6, 0.55);
add('cow1', turns(grazing(patched, false), 16), { w: 72, h: 60, base: 12 });
add('cow2', turns(grazing(brown, true), 16), { w: 76, h: 52, base: 14 });
const once = (shapes) => [{ shapes, yaw: 0 }];
add('silo', once(silo()), { w: 40, h: 108, base: 8, sizes: [1, 0.5] });
add('tree1', once(tree(0)), { w: 52, h: 68 });
add('tree2', once(tree(1)), { w: 60, h: 76 });
add('bale', turns(bale(), 16), { w: 38, h: 34, base: 8 });
add('windmill', [0, 9, 18, 27].map((t) => ({ shapes: windmill(t * 2), yaw: 18 })), { w: 56, h: 122, base: 8, sizes: [1, 0.5] });
add('can', once(milkCan()), { w: 20, h: 34, base: 4 });
add('corn', once(corn()), { w: 36, h: 52, base: 4 });

onSheet = 'cookout';
add('ketchup', once(bottle(C.red, C.white, 'BEEF')), { w: 50, h: 118, base: 8 });
add('mustard', once(bottle(C.yellow, C.red, 'MOO')), { w: 50, h: 118, base: 8 });
add('soda', once(soda()), { w: 48, h: 122, base: 8 });
add('burger', once(hamburger()), { w: 86, h: 94, base: 13 });
add('hotdog', turns(hotdog(), 16), { w: 92, h: 48, base: 16 });
add('cob', turns(cob(), 16), { w: 104, h: 48, base: 18 });
add('melon', turns(melon(), 16), { w: 90, h: 62, base: 14 });
add('party', once(party()), { w: 50, h: 70, base: 8 });
add('shaker', once(shaker()), { w: 40, h: 72, base: 8 });
add('ant', turns(ant(), 16), { w: 52, h: 48, base: 9 });
add('basket', turns(basket(), 16), { w: 146, h: 130, base: 22, sizes: [1, 0.5] });
add('fruit', once(fruit()), { w: 116, h: 104, base: 17 });
add('chips', once(chips()), { w: 96, h: 74, base: 14 });
add('ribs', turns(ribs(), 16), { w: 92, h: 48, base: 18 });
add('steak', turns(steak(), 16), { w: 92, h: 48, base: 18 });
add('pitcher', once(pitcher()), { w: 100, h: 98, base: 12 });
add('pie', once(pie()), { w: 86, h: 48, base: 13 });
add('serving-burger', once(serving(hamburger())), { w: 100, h: 92, base: 16 });
add('serving-hotdog', once(serving(hotdog(), 0.95)), { w: 100, h: 60, base: 18 });
HANDS.forEach((look, k) => add(`hand${k}`, [false, true].map((open) => ({ shapes: hand(...look, open), yaw: 0 })), { w: 130, h: 200, base: 6, sizes: [1, 0.5] }));
onSheet = 'butcher';
add('lamp', turns(streetLamp(), 8), { w: 60, h: 106, base: 4 });
add('cart', turns(foodCart(), 16), { w: 70, h: 92, base: 14 });
for (const [name, paint, taxi] of [['taxi', ramp('#f0b020'), true], ['car-blue', ramp('#3868c8')], ['car-white', ramp('#d8d4dc')], ['car-red', ramp('#b83038')]]) add(name, turns(car(paint, taxi), 16), { w: 92, h: 62, base: 18, pitch: 16, zoom: 1.4 });
add('beef', turns(beefSide(), 8), { w: 48, h: 142, base: 4 });
add('raincow', turns(umbrellaCow(), 16), { w: 72, h: 100, base: 12 });
onSheet = 'milkyway';
add('moon', once(cheeseMoon()), { w: 126, h: 126, base: 2, sizes: [1, 0.5] });
add('planet', once(planet()), { w: 154, h: 104, base: 4, sizes: [1, 0.5] });
add('meteor1', once(meteor(1)), { w: 48, h: 46, base: 4 });
add('meteor2', once(meteor(2)), { w: 48, h: 46, base: 4 });
add('ufo', [0, 1, 2].map((beat) => ({ shapes: ufo(beat), yaw: 0 })), { w: 96, h: 62, base: 10 });
add('star', turns(star(), 16), { w: 48, h: 50, base: 3 });
add('comet', [0, 1, 2].map((beat) => ({ shapes: comet(beat), yaw: 0 })), { w: 164, h: 104, base: 3, pitch: 0 });
add('rocket', once(milkRocket()), { w: 52, h: 100, base: 4 });
onSheet = 'main';

// Share the drawing out over all of the computer's cores: each helper runs this
// same file, draws every n-th picture and sends them back
if (!isMainThread) {
  const { helper, helpers } = workerData;
  parentPort.postMessage(jobs.flatMap((job, k) => (k % helpers === helper ? [[k, job.run()]] : [])));
  process.exit();
}
const helpers = availableParallelism(), drawn = [];
await Promise.all(Array.from({ length: helpers }, (_, helper) => new Promise((done, fail) => {
  const worker = new Worker(new URL(import.meta.url), { workerData: { helper, helpers, wanted } });
  worker.on('message', (arts) => { for (const [k, art] of arts) drawn[k] = art; done(); });
  worker.on('error', fail);
})));
jobs.forEach((job, k) => job.keep(drawn[k]));

const flat = (name, art, base) => { info[name] = { ...(onSheet === 'main' ? {} : { sheet: onSheet }), sizes: [{ w: art.w, h: art.h, base, at: [put(art)] }] }; };
flat('sign', sign(), 5);
flat('logo', meatText('BEEFKART', 1.62, 4.5, 200, 60, 14, true), 0);

const assemble = (w, h, arts) => {
  const data = new Uint8Array(w * h * 4);
  for (const [art, x, y] of arts) for (let r = 0; r < art.h; r++) data.set(art.data.subarray(r * art.w * 4, (r + 1) * art.w * 4), ((y + r) * w + x) * 4);
  return { w, h, data };
};
// Neon arrows for the city's corners: three glowing chevrons on a dark board, lit in turn
const arrows = (way, beat) => {
  const w = 104, h = 82, art = draw([block([0, 0, 52], [48, 2, 22], N8.pane), tube([-30, 1, 0], [-30, 1, 34], 2.6, N8.kerb), tube([30, 1, 0], [30, 1, 34], 2.6, N8.kerb)], { w, h, base: 5, pitch: 2 });
  const [core, glow, dark, off] = way > 0 ? ['#d8f8f8', '#50e0f8', '#184860', '#183848'].map(hex) : ['#f8d8e8', '#f850a0', '#601848', '#401838'].map(hex);
  for (let y = 6; y < 48; y++) for (let x = 6; x < w - 6; x++) {
    const u = way > 0 ? x : w - 1 - x, v = Math.abs(y - 26);
    for (let k = 0; k < 3; k++) {
      const d = Math.abs(u - (36 + k * 25 - v)) * 0.71, on = k === beat, c = v > 14.5 ? null : d < 1.3 ? (on ? core : off) : d < 3 && on ? glow : d < 5.4 && on ? dark : null;
      if (c) art.data.set([...c, 255], (y * w + x) * 4);
    }
  }
  return art;
};
// Paper signs on toothpicks, for the turns on the picnic table
const turnSign = (way) => {
  const w = 92, h = 74, art = draw([block([0, 0, 46], [42, 1.6, 19], (p) => (Math.max(Math.abs(p[0]) - 38, Math.abs(p[2] - 46) - 15) > 0 ? C.red : C.white)), tube([-26, 2.4, 0], [-26, 2.4, 60], 2.2, C.wood), tube([26, 2.4, 0], [26, 2.4, 60], 2.2, C.wood)], { w, h, base: 5, pitch: 2 });
  for (let y = 6; y < 44; y++) for (let x = 8; x < w - 8; x++) {
    const u = way > 0 ? x : w - 1 - x, v = Math.abs(y - 23);
    if (v < 11) for (let k = 0; k < 3; k++) { const d = Math.abs(u - (31 + k * 21 - v)) * 0.71; if (d < 4) art.data.set([...hex(d < 2.8 ? '#d83028' : '#901820'), 255], (y * w + x) * 4); }
  }
  return art;
};
onSheet = 'cookout';
flat('turn-left', turnSign(-1), 5); flat('turn-right', turnSign(1), 5);
onSheet = 'butcher';
for (const [name, way] of [['arrow-left', -1], ['arrow-right', 1]]) info[name] = { sheet: onSheet, sizes: [{ w: 104, h: 82, base: 5, at: [0, 1, 2].map((beat) => put(arrows(way, beat))) }] };
for (const [name, { placed, y, rowH }] of Object.entries(sheets)) {
  const sheet = assemble(SHEET, y + rowH, placed);
  writeFileSync(new URL(name === 'main' ? 'sprites.png' : `sprites-${name}.png`, here), png(sheet));
  console.log(`${name}: ${sheet.w}x${sheet.h}`);
}
mkdirSync(new URL('karts/', here), { recursive: true });
for (const pair of pairs) writeFileSync(new URL(`karts/${pair.file}.png`, here), png(assemble(CELL.w * 8, CELL.h * 5.25, pair.arts)));
writeFileSync(new URL('sprites.js', here), `// Made by make-sprites.mjs: where each picture sits in sprites.png\nexport const RACERS = ${JSON.stringify(RACERS.map(({ name, file, drives, size }) => ({ name, file, drives, size })))};\nexport const KARTS = ${JSON.stringify(KARTS.map(({ name, file }) => ({ name, file })))};\nexport const CELL = ${JSON.stringify(CELL)}; // one full-size picture in karts/\nexport const SPRITES = ${JSON.stringify(info)};\n`);
// The homepage's cow, seen from the front corner. Each pixel is saved as a 9x9
// square, so browsers can shrink and tilt it without blurring.
const hero = draw(racer(RACERS[0], KARTS[0]), { w: 84, h: 72, yaw: 142, pitch: 14, base: 13, fine: 6 });
writeFileSync(new URL('../images/beefkart.png', here), png(enlarge(hero, 9)));
