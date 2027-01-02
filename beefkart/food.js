// What's on Picnic Park's table, in real 3D: solid shapes that stay put however you drive around them. Each thing is
// made of balls, tubes and blocks, and its markings (labels, sesame seeds, grill marks) are painted onto little
// pictures that are wrapped around them, shading and all.
//
// Model directions: x = right, y = forward (away from whoever's looking), z = up. It stands on z = 0
import { LETTERS, clamp } from './tracks.js?v=149';
import { builder, shades, skin } from './world.js?v=149';

const TAU = Math.PI * 2;
const C = Object.fromEntries(Object.entries({
  white: '#f4f0e8', cream: '#f0dfae', metal: '#b4bccc', dark: '#28202c', gold: '#f0b828', wood: '#b07c48', straw: '#e6bc50', red: '#d83028', blue: '#2c68e0', green: '#38a848',
  yellow: '#f4c81c', purple: '#8c48d0', orange: '#f07c20', leaf: '#3c9038', trunk: '#805030', barn: '#c43428', silo: '#c0c8d4', tan: '#cc9458', rust: '#a04424',
  bun: '#e09848', patty: '#7c4428', lettuce: '#70c83c', ember: '#f86820', ink: '#100818', eye: '#f8f8f8',
}).map(([name, hex]) => [name, shades(hex)]));

// ---- Shapes ----
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// How light a side is, 0 to 5. (Softer than on the other tracks: food should look good from behind too)
const lightOn = (x, y, z) => 3 + (-0.42 * x - 0.5 * y + 0.76 * z) * 1.4;
const mod = (a, b) => ((a % b) + b) % b;
const axes = (rx = 0, ry = 0, rz = 0) => { // turned by this many degrees around each direction
  const turn = ([x, y, z]) => {
    for (const [angle, k] of [[rx, 0], [ry, 1], [rz, 2]]) { const c = Math.cos(angle / 360 * TAU), s = Math.sin(angle / 360 * TAU); if (k === 0) [y, z] = [y * c - z * s, y * s + z * c]; else if (k === 1) [x, z] = [x * c + z * s, z * c - x * s]; else [x, y] = [x * c - y * s, x * s + y * c]; }
    return [x, y, z];
  };
  return [turn([1, 0, 0]), turn([0, 1, 0]), turn([0, 0, 1])];
};
// Each shape: its middle, half its size along each of its axes, and its color: shades, or a function of the spot and
// which way it faces there
const ball = (at, size, color, turn = []) => ({ kind: 'ball', at, size, color, ax: axes(...turn) });
const block = (at, size, color, turn = []) => ({ kind: 'block', at, size, color, ax: axes(...turn) });
const tube = (a, b, r, color, r2 = r) => {
  const z = unit(b.map((v, k) => v - a[k])), x = unit(cross(Math.abs(z[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1], z));
  return { kind: 'tube', at: a.map((v, k) => (v + b[k]) / 2), size: [r, r, Math.hypot(...b.map((v, k) => v - a[k])) / 2], taper: r2 / r, color, ax: [x, cross(z, x), z] };
};
const blotch = (p, seed, size) => { // soft random blotches, 0 to 1, the same every time for the same seed
  const x = p[0] / size + 40, y = p[1] / size + 40, z = p[2] / size + 40, i = Math.floor(x), j = Math.floor(y), l = Math.floor(z), ease = (t) => t * t * (3 - 2 * t), u = ease(x - i), v = ease(y - j), w = ease(z - l);
  let sum = 0;
  for (let k = 0; k < 8; k++) { const a = k & 1, b = k >> 1 & 1, c = k >> 2, n = Math.sin((i + a) * 127.1 + (j + b) * 311.7 + (l + c) * 74.7 + seed * 53.3) * 43758.5453; sum += (n - Math.floor(n)) * (a ? u : 1 - u) * (b ? v : 1 - v) * (c ? w : 1 - w); }
  return sum;
};
// Is a spot on one of the letters? u = right from the word's middle, v = down from its top
const inWord = (word, u, v, size) => {
  const col = Math.floor(u / size + (word.length * 6 - 1) / 2), row = Math.floor(v / size);
  return col >= 0 && row >= 0 && row < 7 && col % 6 < 5 && col < word.length * 6 && (LETTERS[word[Math.floor(col / 6)]][col % 6] >> row & 1) === 1;
};
const around = (p, many, r) => { const part = TAU / many; return (mod(Math.atan2(p[0], -p[1]) + part / 2, part) - part / 2) * r; }; // (for words that go around something, this many times)

// ---- The food ----
const bottle = (body, label, word) => [
  tube([0, 0, 0], [0, 0, 6], 20, body, 22), tube([0, 0, 6], [0, 0, 62], 22, (p) => {
    if (p[2] < 16 || p[2] > 48) return body;
    return p[2] < 19 || p[2] > 45 ? C.gold : inWord(word, around(p, 2, 22), 39 - p[2], 1.9) ? body : label;
  }),
  tube([0, 0, 62], [0, 0, 78], 22, body, 9), tube([0, 0, 77], [0, 0, 86], 11, C.white), tube([0, 0, 86], [0, 0, 104], 6.5, C.white, 2),
];
const soda = () => [
  tube([0, 0, 0], [0, 0, 4], 18, C.metal, 21), tube([0, 0, 4], [0, 0, 62], 21, (p) => {
    if (inWord('BEEF', around(p, 3, 21), 48 - p[2], 1.5) || inWord('COLA', around(p, 3, 21), 34 - p[2], 1.5)) return C.white;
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
  { ...tube([-7, 0, 2], [7, 0, 2], 42, (p) => { const r = Math.hypot(p[1], p[2] - 2); return r > 38.6 ? C.leaf : r > 34.6 ? C.lettuce : r > 33 ? C.white : r > 12 && r < 30 && blotch([p[1] * 1.3, p[2] * 1.3, 0], 3, 5) > 0.76 ? C.ink : C.red; }), half: true }, // (the top half of a round slab)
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
const LEMON = shades('#f0e078');
const pie = () => [
  tube([0, 0, 0], [0, 0, 11], 31, C.metal, 38), tube([0, 0, 10], [0, 0, 13], 41, (p) => (mod(Math.atan2(p[1], p[0]) * 7, 2) < 1 ? C.bun : C.tan)),
  ball([0, 0, 11], [36, 36, 9], (p) => (mod(p[0] + p[1], 17) < 8 || mod(p[0] - p[1], 17) < 8 ? C.bun : C.barn)),
];

// Food on a plate, ready to be set down
const serving = (food, by = 0.82) => [tube([0, 0, 0], [0, 0, 2], 32, C.white), tube([0, 0, 2], [0, 0, 5], 44, (p) => { const d = Math.hypot(p[0], p[1]); return d > 36 && d < 40 ? C.blue : C.white; }), ...food.map((p) => ({ ...p, by, up: 5 }))];
// A paper sign on toothpicks, for a sharp turn
const turnSign = (way) => [
  block([0, 0, 46], [42, 1.6, 19], (p, n) => {
    if (Math.max(Math.abs(p[0]) - 38, Math.abs(p[2] - 46) - 15) > 0) return C.red;
    const u = 46 + p[0] * way, v = Math.abs(p[2] - 46), d = Math.min(...[0, 1, 2].map((k) => Math.abs(u - (31 + k * 21 - v)) * 0.71));
    return n[1] < -0.5 && v < 11 && d < 4 ? (d < 2.8 ? C.red : C.barn) : C.white;
  }), tube([-26, 2.4, 0], [-26, 2.4, 60], 2.2, C.wood), tube([26, 2.4, 0], [26, 2.4, 60], 2.2, C.wood),
];
const MODELS = {
  ketchup: () => bottle(C.red, C.white, 'BEEF'), mustard: () => bottle(C.yellow, C.red, 'MOO'), soda, burger: hamburger, hotdog, cob, melon, party, shaker, ant, basket, fruit, chips, ribs, steak, pitcher, pie,
  'serving-burger': () => serving(hamburger()), 'serving-hotdog': () => serving(hotdog(), 0.95), 'turn-left': () => turnSign(-1), 'turn-right': () => turnSign(1),
};

// ---- Building it ----
// The sides of a shape, each as a function of two numbers from 0 to 1: the spot (along the shape's axes, 1 = its edge) and
// which way it faces there. And how many pieces it's made of, and how big its picture is
const sides = ({ kind, size: [sx, sy, sz], taper = 1, half }, scale, plain) => {
  const big = Math.max(sx, sy, sz) * scale > 16, px = (v) => 2 ** clamp(Math.round(Math.log2(v * scale)), 3, 7);
  if (kind === 'ball') return [{ at: (u, v) => { const a = u * TAU, b = v * Math.PI, s = Math.sin(b), q = [Math.cos(a) * s, Math.sin(a) * s, Math.cos(b)]; return [q, q]; }, nu: big || !plain ? 16 : 8, nv: big || !plain ? 10 : 5, w: px(sx * 6), h: px(Math.max(sx, sz) * 3) }];
  if (kind === 'block') return [[0, 1, 2], [1, 2, 0], [2, 0, 1]].flatMap(([n, a, b]) => [-1, 1].map((m) => ({
    at: (u, v) => { const q = [0, 0, 0], f = [0, 0, 0]; q[n] = f[n] = m; q[a] = u * 2 - 1; q[b] = v * 2 - 1; return [q, f]; }, nu: 1, nv: 1, w: px([sx, sy, sz][a] * 2), h: px([sx, sy, sz][b] * 2),
  })));
  const round = half ? TAU / 2 : TAU, nu = Math.max(sx, sx * taper) * scale < 4 ? 6 : 18, lean = sx * (1 - taper) / 2 / sz, wide = Math.max(sx, sx * taper);
  return [
    { at: (u, v) => { const a = u * round, r = 1 + (taper - 1) * v; return [[Math.cos(a) * r, Math.sin(a) * r, v * 2 - 1], [Math.cos(a), Math.sin(a), lean * sz / sx]]; }, nu, nv: 1, w: px(wide * 6), h: px(sz * 2), open: half },
    ...[-1, 1].map((m) => ({ at: (u, v) => { const a = u * round, r = v * (m > 0 ? taper : 1); return [[Math.cos(a) * r, Math.sin(a) * r, m], [0, 0, m]]; }, nu, nv: 1, w: px(wide * 6), h: px(wide), open: half })),
  ];
};
// One thing, turned to face "angle", this much bigger than its model. slope = how the ground rises along x and along y:
// it leans along with that, so it sits flat on it
const build = (name, angle, scale, slope) => {
  const w = builder(), cos = Math.cos(angle), sin = Math.sin(angle);
  let r = 0;
  for (const shape of MODELS[name]()) {
    const { at: mid, size, ax, color, by = 1, up = 0 } = shape, plain = typeof color !== 'function';
    const spot = ([a, b, c]) => { const u = a * size[0], v = b * size[1], w2 = c * size[2]; return [mid[0] + ax[0][0] * u + ax[1][0] * v + ax[2][0] * w2, mid[1] + ax[0][1] * u + ax[1][1] * v + ax[2][1] * w2, mid[2] + ax[0][2] * u + ax[1][2] * v + ax[2][2] * w2]; };
    const way = ([a, b, c]) => { // (worked out for every pixel of every picture, so it's written to be quick. So's "spot")
      const u = a / size[0], v = b / size[1], w2 = c / size[2], x = ax[0][0] * u + ax[1][0] * v + ax[2][0] * w2, y = ax[0][1] * u + ax[1][1] * v + ax[2][1] * w2, z = ax[0][2] * u + ax[1][2] * v + ax[2][2] * w2, l = Math.sqrt(x * x + y * y + z * z) || 1;
      return [x / l, y / l, z / l];
    };
    const turned = ([x, y, z]) => [y * cos - x * sin, y * sin + x * cos, z];
    const put = (p) => { const [x, y, z] = turned(p).map((v) => v * by * scale); r = Math.max(r, Math.hypot(x, y)); return [x, y, z + up * scale + slope[0] * x + slope[1] * y]; };
    for (const { at, nu, nv, w: wide, h: high, open } of sides(shape, scale * by, plain)) {
      const art = plain ? color : skin(wide, high, (i, j) => { const [q, f] = at((i + 0.5) / wide, (j + 0.5) / high), n = way(f); return color(spot(q), n)[Math.floor(lightOn(n[1] * cos - n[0] * sin, n[1] * sin + n[0] * cos, n[2]))]; });
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
        const uv = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => [a / nu, b / nv]), both = uv.map(([u, v]) => at(u, v)), c = both.map(([q]) => put(spot(q)));
        const to = both.map(([, f]) => turned(way(f))), marks = uv.map(([u, v], k) => (plain ? [lightOn(...to[k]), 0] : [open || nu === 1 ? Math.min(u * wide, wide - 0.02) : u * wide, Math.min(v * high, high - 0.02)]));
        if (to.every((n) => n[2] < -0.8) && (to[0][2] < -0.99 || shape.at[2] < 12)) continue; // (nobody sees what's underneath)
        const front = cross(c[2].map((v, k) => v - c[0][k]), c[3].map((v, k) => v - c[1][k])), out = to.reduce((sum, n) => sum + n[0] * front[0] + n[1] * front[1] + n[2] * front[2], 0) > 0;
        if (out) w.quad(...c, art, marks); else w.quad(...[...c].reverse(), art, [...marks].reverse());
      }
    }
  }
  return { body: w.finish(), reach: r };
};
// Everything in the track's t.food (and t.drops, which the hands bring later): what it is, where, its scale and its angle
export const setTable = (t) => {
  for (const d of t.drops) Object.assign(d, t.beside(d.at, d.plan * t.pathAt(d.at).half), { angle: t.pathAt(d.at - 14).angle });
  const made = new Map(); // (two that are the same share one model)
  for (const o of [...t.food, ...t.drops]) {
    const rise = (x, y) => (t.heightAt(o.x + x, o.y + y) - t.heightAt(o.x - x, o.y - y)) / 40;
    const slope = [rise(20, 0), rise(0, 20)].map((v) => Math.round(v * 50) / 50), key = [o.name, o.angle, o.scale, slope].join();
    if (!made.has(key)) made.set(key, build(o.name, o.angle, o.scale, slope));
    Object.assign(o, made.get(key), { z: t.heightAt(o.x, o.y) });
  }
};
