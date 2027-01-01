// ==== 5. Ribeye Rodeo: from the parking lot, through a stadium, to a very large bull ====
// Unlike the other tracks this one goes from one end to the other: three legs instead of three
// laps, with a checkpoint between them. It's also built out of triangles (see world.js), so it
// can go up and down: ramps, crests to fly off, ceilings and stands.
//
// COURSE is where it goes and how high. "build" makes everything along it, and "stage" is what
// moves: dropped drinks, the cowboys who dropped them, and the bull.
import { LETTERS, STEP, TRACKS, clamp, ink, newCanvas, randomFrom, rough, turnTo, AROUND } from './tracks.js?v=119';
import { ball, block, builder, createView, facing, shades, skin, tube } from './world.js?v=119';

const TAU = Math.PI * 2;
const HALF = 105, SIDE = 150;   // from the middle of the road to its edge, and to the wall or fence beyond
const PIT = { x: 5800, y: 4150, r: 430 };                  // where the bull is
const RING = { x1: 4370, x2: 7330, y1: 2950, y2: 5230 };   // the arena, wall to wall
const SHELL = { x1: 2560, x2: 8800, y1: 1130, y2: 6680, high: 900 }; // the stadium, from outside
const PAD = 12;                 // how long the boost pads before the jumps are, in points
const NOTCH = [5590, 6160];     // the gap in the south stands, where the chute is
// Each corner or spot: x, y, how round the corner is (0 = straight on), and how high the road is there.
// lip = the road ends in mid-air here, and goes on this much lower. gap = and there's nothing but fans from
// here to the next spot. name = for the rest of this file
const COURSE = [
  [8800, 8500, 0, 0], [8250, 8500, 0, 0, { name: 'start' }], [7150, 8500, 0, 0, { name: 'truck1' }],
  [5300, 8500, 320, 0], [5300, 8180, 0, 0], [5300, 8000, 0, 62], [5300, 7900, 0, 62], [5300, 7720, 0, 0], [5300, 7400, 320, 0],
  [4960, 7400, 0, 0, { name: 'ramp' }], [4620, 7400, 0, 118, { name: 'bed' }], [4100, 7400, 0, 118, { lip: 118, name: 'drop' }], [3300, 7400, 340, 0],
  [3300, 8500, 340, 0], [2830, 8500, 0, 0], [2700, 8500, 0, 42], [2560, 8500, 0, 0], [2420, 8500, 0, 42], [2280, 8500, 0, 0], [2140, 8500, 0, 42], [2000, 8500, 0, 0],
  [1150, 8500, 520, 0], [1150, 7350, 0, 0, { name: 'truck2' }], [1150, 6850, 0, 0], [1150, 6620, 0, 74], [1150, 6500, 0, 74, { lip: 74 }],
  [1150, 5300, 380, 0], [1950, 5300, 380, 10], [1950, 4760, 0, 20, { name: 'causeway' }], [1950, 3920, 0, 170], [1950, 3500, 380, 170],
  [2560, 3500, 0, 170, { name: 'gate' }], [2990, 3500, 300, 170], [2990, 3030, 0, 170], [2990, 2600, 0, 70], [2990, 1900, 0, 70],
  [2990, 1500, 380, 80], [3520, 1500, 0, 90], [4060, 1500, 0, 205], [4400, 1500, 500, 210], [4900, 1720, 500, 214], [5200, 1720, 0, 214], [5680, 1720, 0, 336],
  [5900, 1720, 500, 340], [6400, 1500, 500, 344], [6680, 1500, 0, 346], [7200, 1500, 0, 470], [7900, 1500, 420, 470],
  [7900, 2640, 0, 470, { name: 'stands' }], [7900, 2860, 0, 470], [7900, 3080, 0, 540, { lip: 70, gap: true }], [7900, 3420, 0, 470], [7900, 4490, 0, 470], [7900, 4726, 0, 545, { lip: 75, gap: true }], [7900, 5066, 0, 470],
  [7900, 5800, 700, 440], [7190, 5800, 0, 425], [7036, 5800, 0, 462, { lip: 120, gap: true }], [6700, 5800, 0, 336], [6160, 5800, 0, 255, { name: 'aisle' }], [5800, 5800, 340, 212], [5800, 5450, 0, 165], [5800, 5250, 0, 92, { lip: 92, name: 'chute' }],
  // The arena: three times through the bull's ring, from three sides, like a star. Every way in is a sixth of the circle from the next
  [5800, 5130, 0, 0, { name: 'arena' }], [5800, 4150, 0, 0, { name: 'bull1' }], [5800, 3130, 330, 0], [6250, 3130, 0, 0], [6390, 3130, 0, 46], [6530, 3130, 0, 0], [7150, 3130, 330, 0],
  [7150, 3560, 0, 0], [7150, 3800, 0, 60], [7150, 3900, 0, 60, { lip: 60 }], [7150, 4929, 330, 0], [5800, 4150, 0, 0, { name: 'bull2' }],
  [4550, 3428, 300, 0], [4550, 4010, 0, 0], [4550, 4150, 0, 46], [4550, 4290, 0, 0], [4550, 4872, 300, 0], [5800, 4150, 0, 0, { name: 'bull3' }], [6320, 3850, 0, 0, { name: 'finish' }], [6830, 3555.5, 0, 0],
];
// (round = it comes back to where it starts, which is its first spot. cheese.js uses this too)
export const layCourse = (COURSE, half, round = false) => {
  let made = null;
  const lay = () => {
    // Straight lines with round corners, then a point every STEP along them
    const line = [], spots = [];
    COURSE.forEach(([x, y, r, z, more = {}], k) => {
      const spot = { z, ...more };
      spots.push(spot);
      if (!r) { spot.on = line.length; line.push([x, y]); return; }
      const [px, py] = COURSE.at(k - 1), [nx, ny] = COURSE[(k + 1) % COURSE.length], a = Math.atan2(y - py, x - px), turn = turnTo(Math.atan2(ny - y, nx - x) - a), way = Math.sign(turn), back = r * Math.tan(Math.abs(turn) / 2);
      const sx = x - Math.cos(a) * back, sy = y - Math.sin(a) * back, mx = sx - Math.sin(a) * r * way, my = sy + Math.cos(a) * r * way, n = Math.ceil(Math.abs(turn) * 24);
      spot.on = line.length + (n >> 1);
      for (let j = 0; j <= n; j++) { const q = a + turn * j / n; line.push([mx + Math.sin(q) * r * way, my - Math.cos(q) * r * way]); }
    });
    if (round) line.push([...line[0]]);
    const far = [0];
    for (let k = 1; k < line.length; k++) far.push(far[k - 1] + Math.hypot(line[k][0] - line[k - 1][0], line[k][1] - line[k - 1][1]));
    const N = Math.floor(far.at(-1) / STEP), gap = round ? far.at(-1) / N : STEP, points = []; // (gap: a round one has to come out even)
    for (let k = 0, j = 0; k < N; k++) { while (far[j + 1] < k * gap) j++; const t = (k * gap - far[j]) / (far[j + 1] - far[j]); points.push({ x: line[j][0] + (line[j + 1][0] - line[j][0]) * t, y: line[j][1] + (line[j + 1][1] - line[j][1]) * t }); }
    // How high each one is. Slopes start and end gently, except where the road just stops
    const names = {}, raw = new Float32Array(N), lips = [], jumps = [];
    spots.forEach((s) => { s.at = Math.round(far[s.on] / gap); if (s.name) names[s.name] = s.at; if (s.lip) lips.push(s.at); });
    spots.forEach((s, n) => { if (s.gap) jumps.push({ lip: s.at, land: spots[n + 1].at }); });
    spots.forEach((s, n) => { const next = spots[n + 1] || (round && { z: spots[0].z, at: N }); if (next) for (let k = s.at; k < Math.min(N, next.at); k++) { const from = s.lip && k > s.at ? s.z - s.lip : s.z; raw[k] = from + (next.z - from) * (k - s.at) / (next.at - s.at); } else for (let k = s.at; k < N; k++) raw[k] = s.z; });
    const near = (k) => (round ? (k + N) % N : clamp(k, 0, N - 1));
    points.forEach((p, k) => {
      let sum = 0, n = 0;
      for (let j = -5; j <= 5; j++) { const i = near(k + j); if (lips.some((l) => (k <= l) !== (i <= l))) continue; sum += raw[i]; n++; }
      p.z = lips.includes(k) ? raw[k] : sum / n; p.lip = lips.includes(k); p.lands = jumps.some((j) => j.land === k);
      const a = points[near(k - 1)], b = points[near(k + 1)];
      p.angle = Math.atan2(b.y - a.y, b.x - a.x); p.half = half;
    });
    points.forEach((p, k) => { const a = near(k - 6), b = near(k + 6); p.bend = turnTo(points[b].angle - points[a].angle) / ((round ? 12 : b - a) * STEP); });
    // The first point has to be the starting line. What's before it goes at the end, so counting back from
    // the start still works
    const lead = names.start, turned = (k) => k - lead;
    made = { path: [...points.slice(lead), ...points.slice(0, lead)], at: Object.fromEntries(Object.entries(names).map(([k, v]) => [k, turned(v)])), jumps: jumps.map((j) => ({ lip: turned(j.lip), land: turned(j.land) })), end: N - lead - 1, lead };
    return made;
  };
  return { path: () => lay().path.map((p) => ({ ...p })), get at() { return (made || lay()).at; }, get jumps() { return (made || lay()).jumps; }, get end() { return (made || lay()).end; }, get lead() { return (made || lay()).lead; } };
};
const course = layCourse(COURSE, HALF);

// ---- Pictures for the walls and floors ----
// A little sheet to paint on: every color is "#rrggbb"
export const easel = (w, h, paint) => {
  const map = new Uint32Array(w * h), tint = new Map(), c = (color) => { if (typeof color === 'number') return color; if (!tint.has(color)) tint.set(color, ink(color)); return tint.get(color); };
  const p = {
    w, h, c,
    dot: (x, y, color) => { x = ((Math.round(x) % w) + w) % w; y = Math.round(y); if (y >= 0 && y < h) map[y * w + x] = color ? c(color) : 0; },
    all: (f) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = f(x, y, map[y * w + x]); if (v !== undefined) map[y * w + x] = v ? c(v) : 0; } },
    rect: (x, y, a, b, color) => { for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) p.dot(x + i, y + j, color); },
    disc: (x, y, r, color, tall = 1) => { for (let j = -Math.ceil(r * tall); j <= r * tall; j++) for (let i = -Math.ceil(r); i <= r; i++) if (i * i + (j / tall) ** 2 <= r * r) p.dot(x + i, y + j, color); },
    frame: (x, y, a, b, t, color) => { p.rect(x, y, a, t, color); p.rect(x, y + b - t, a, t, color); p.rect(x, y, t, b, color); p.rect(x + a - t, y, t, b, color); },
    words: (text, x, y, size, color, edge) => { // x = the middle
      const left = Math.round(x - (text.length * 6 - 1) * size / 2), each = (put) => [...text].forEach((ch, k) => (LETTERS[ch] || []).forEach((bits, i) => { for (let j = 0; j < 7; j++) if (bits >> j & 1) put(left + (k * 6 + i) * size, y + j * size); }));
      if (edge) each((a, b) => p.rect(a - size / 2 | 0, b - size / 2 | 0, size + Math.max(1, size | 0), size + Math.max(1, size | 0), edge));
      each((a, b) => p.rect(a, b, size, size, color));
    },
  };
  paint(p);
  return skin(w, h, (x, y) => map[y * w + x]);
};
export const grit = (list, x, y, s = 5) => { const r = rough(x, y, s); return r > 0.8 ? list[1] : r < 0.18 ? list[2] : list[0]; };
export const inks = (...list) => list.map(ink);
// Someone in the crowd, standing at x with their seat at y: a hat, a face, a shirt, and sometimes both arms up
const HATS = ['#d8b070', '#f0e8e0', '#503428', '#b03028', '#282430', '#a87848'], SHIRTS = ['#d83028', '#2c68d8', '#f0e8e0', '#38a048', '#f0b030', '#8848a8', '#e07898', '#30a0a8'], FACES = ['#f0c098', '#c88858', '#885838', '#e8b088'];
export const fan = (p, x, y, k, up) => {
  const hat = HATS[k * 7 % 6], shirt = SHIRTS[k * 5 % 8], face = FACES[k * 3 % 4], dark = '#301828', n = up ? 5 : 0, cow = k % 9 === 4;
  if (up) for (const m of [-1, 1]) { p.rect(x + m * 13 - 3, y - 62, 6, 34, shirt); p.disc(x + m * 13, y - 64, 3.6, face); }
  p.rect(x - 13, y - 36 - n, 26, 40 + n, dark); p.rect(x - 12, y - 35 - n, 24, 39 + n, shirt); p.rect(x - 12, y - 12, 24, 16, k % 2 ? '#38508c' : '#4c3c50');
  if (!up) for (const m of [-1, 1]) p.rect(x + m * 11 - 2, y - 32, 4, 22, dark);
  if (cow) { p.disc(x, y - 43 - n, 9, '#f0e8e0'); p.disc(x - 5, y - 46 - n, 4, '#383040'); p.rect(x - 6, y - 41 - n, 12, 6, '#f0a0a4'); p.rect(x - 14, y - 49 - n, 6, 3, '#f0a0a4'); p.rect(x + 8, y - 49 - n, 6, 3, '#f0a0a4'); }
  else { p.disc(x, y - 43 - n, 8, face); p.rect(x - 4, y - 44 - n, 2, 2, dark); p.rect(x + 3, y - 44 - n, 2, 2, dark); p.rect(x - 3, y - 39 - n, 6, up ? 3 : 1, dark); }
  p.rect(x - 14, y - 51 - n, 28, 3, dark); p.rect(x - 13, y - 51 - n, 26, 2, hat); p.rect(x - 8, y - 58 - n, 16, 8, hat); p.rect(x - 8, y - 53 - n, 16, 2, dark);
};
const paintAll = () => {
  const art = {};
  const tar = inks('#46424e', '#524e5a', '#3a3642'), yellow = ink('#f0b830'), chalk = ink('#e8e0d8');
  // The roads. x = across, 0 to 256 for the whole width; y = along it
  const lane = (body, edge) => skin(256, 256, (x, y) => { const d = Math.min(x, 255 - x); return d > 5 && d < 13 ? edge(x, y) : body(x, y); });
  art.tar = lane((x, y) => (Math.abs(x - 128) < 4 && y % 128 < 70 ? yellow : grit(tar, x, y, 4)), (x, y) => (rough(x, y, 5) > 0.2 ? yellow : tar[2]));
  const lot = inks('#5c5460', '#665e6a', '#504854');
  art.lot = skin(256, 256, (x, y) => (x % 128 < 4 && y > 40 && y < 216 && rough(x, y, 6) > 0.22 ? chalk : grit(lot, x, y, 6)));
  const plank = inks('#b07c48', '#c49058', '#8c5c34'), seam = ink('#5c3820'), nail = ink('#3c3038');
  art.planks = lane((x, y) => (y % 32 < 2 ? seam : y % 32 > 13 && y % 32 < 17 && (x % 84) < 4 ? nail : plank[rough(x * 0.16, y, 4) > 0.72 ? 1 : rough(x * 0.16, y, 4) < 0.22 ? 2 : 0]), (x, y) => ((x + y) % 32 < 16 ? ink('#f0b830') : ink('#282430')));
  const tile = [inks('#a84440', '#b04c48', '#9c3c38'), inks('#dcc4a0', '#e4d0ac', '#d0b690')], grout = ink('#6c3430');
  art.tiles = skin(256, 256, (x, y) => (x % 64 < 1 || y % 64 < 1 ? grout : grit(tile[(x >> 6) + (y >> 6) & 1], x, y, 7)));
  const deck = inks('#7c8498', '#8c94a8', '#687084');
  art.deck = lane((x, y) => (y % 64 < 2 ? deck[2] : (x + y * 2) % 16 < 2 && (x >> 3) % 2 ? deck[1] : grit(deck, x, y, 9)), (x, y) => (y % 32 < 16 ? ink('#d83028') : ink('#f0e8e0')));
  // Boost pads: chevrons running toward the jump (a few pictures of them, taking turns)
  const glow = inks('#1c8848', '#48e080'), rim = [ink('#f8f0e8'), ink('#282430')];
  art.pads = [0, 1, 2, 3].map((n) => skin(256, 128, (x, y) => { const d = Math.min(x, 255 - x); if (d < 10) return rim[y >> 4 & 1]; const v = (((y + Math.abs(x - 128) * 0.9 - n * 16) % 64) + 64) % 64; return v > 28 ? grit(deck, x, y, 9) : glow[v > 6 && v < 22 ? 1 : 0]; }));
  art.deckPlain = skin(64, 64, (x, y) => (y % 64 < 2 ? deck[2] : grit(deck, x, y, 9)));
  const dirt = inks('#b47c50', '#c89060', '#9c6840'), rut = ink('#8c5a38');
  const print = (x, y) => { const i = x % 64 - 32, j = y % 64 - 32, d = Math.hypot(i * 1.3, j); return d > 7 && d < 11 && j > -7 && rough(x >> 6, y >> 6, 0.7) > 0.45; }; // hoofprints
  art.track = lane((x, y) => ([58, 92, 164, 198].some((l) => Math.abs(x - l - (rough(l, y, 24) - 0.5) * 9) < 3.4) ? rut : grit(dirt, x, y, 5)), (x, y) => (rough(x, y, 7) > 0.24 ? chalk : dirt[0]));
  const earth = inks('#a47048', '#b07c50', '#94623c');
  art.dirt = skin(256, 256, (x, y) => (print(x, y) ? ink('#84543a') : grit(earth, x, y, 9)));
  art.bank = skin(128, 128, (x, y) => (y < 5 ? ink('#c89060') : grit(inks('#94623c', '#a47048', '#7c5034'), x, y, 5)));
  // Fences, curbs and rails
  art.curb = skin(64, 32, (x, y) => (y < 3 ? ink('#f8f0e8') : x < 32 ? ink('#d83028') : ink('#e8e0d8')));
  art.curbTop = skin(64, 16, (x) => (x < 32 ? ink('#e84c40') : ink('#f8f8f0')));
  art.rail = easel(64, 64, (p) => { for (const y of [2, 18, 34, 50]) { p.rect(0, y, 64, 7, '#a8b0c4'); p.rect(0, y, 64, 2, '#e0e8f0'); p.rect(0, y + 6, 64, 1, '#585c74'); } p.rect(0, 0, 7, 64, '#8890a8'); p.rect(0, 0, 2, 64, '#d8e0ec'); p.rect(6, 0, 1, 64, '#484c64'); });
  art.steel = skin(64, 64, (x, y) => (x < 2 ? ink('#40465c') : y < 4 ? ink('#c0c8d8') : grit(inks('#6c7488', '#788094', '#606878'), x, y * 0.2, 8)));
  art.woodwall = skin(64, 64, (x, y) => (y < 3 ? ink('#d8a468') : x % 16 < 1 ? seam : plank[rough(x, y * 0.15, 3) > 0.7 ? 1 : 0]));
  art.concrete = skin(128, 128, (x, y) => (x < 2 || y % 64 < 2 ? ink('#7c7480') : grit(inks('#a49ca4', '#aea6ae', '#988f99'), x, y, 12)));
  // The stands: steps, and everyone on them (three pictures of each, for cheering)
  art.step = skin(64, 32, (x, y) => (y < 4 ? ink('#c8c0c8') : y > 28 ? ink('#48404c') : grit(inks('#847c88', '#8c8490', '#7c7480'), x, y, 8)));
  art.tread = skin(64, 64, (x, y) => (y < 6 ? ink('#d8b850') : grit(inks('#6c6470', '#746c78', '#645c68'), x, y, 8)));
  art.crowd = [0, 1, 2].map((beat) => easel(512, 64, (p) => { for (let k = 0; k < 16; k++) { const n = k * 11 + 3, up = (k * 5 + beat * 3) % 7 < (beat ? 3 : 1); if (n % 13 !== 5) fan(p, 16 + k * 32 + (n % 5) - 2, 63 - (up ? 0 : n % 3), n, up); } }));
  // Inside: places to eat. Each is 256 wide, and the wall is 128 high
  const stand = (name, back, trim, sign, lettersIn, goods) => easel(256, 128, (p) => {
    p.all((x, y) => (y > 100 ? grit(inks('#8c3c34', '#984840', '#7c342c'), x, y, 6) : y > 96 ? '#f0e8e0' : (x >> 4) % 2 ? '#d8c8b0' : '#cbb99f'));
    p.rect(14, 8, 228, 24, '#180c1c'); p.rect(16, 10, 224, 20, sign); p.frame(16, 10, 224, 20, 1, lettersIn); p.words(name, 128, 13, 2, lettersIn);
    p.rect(20, 34, 216, 62, '#180c1c'); p.rect(22, 36, 212, 58, back); p.rect(22, 36, 212, 7, '#f8e8b0'); p.rect(22, 43, 212, 3, trim);
    goods(p);
    for (let k = 0; k < 14; k++) p.rect(20 + k * 16, 33, 8, 7, trim), p.rect(28 + k * 16, 33, 8, 7, '#f8f0e8'), p.disc(24 + k * 16, 40, 3.8, trim), p.disc(32 + k * 16, 40, 3.8, '#f8f0e8');
    p.rect(16, 84, 224, 5, '#e8c890'); p.rect(16, 89, 224, 16, trim); for (let k = 0; k < 7; k++) p.rect(20 + k * 32, 92, 24, 10, '#f8f0e8');
  });
  const cup = (p, x, y, c) => { p.rect(x - 5, y - 16, 10, 16, '#f8f0e8'); p.rect(x - 5, y - 12, 10, 6, c); p.rect(x - 6, y - 18, 12, 2, '#d8d0d8'); p.rect(x + 1, y - 24, 2, 7, '#d83028'); };
  const clerk = (p, x, shirt, face) => { p.rect(x - 10, 62, 20, 22, shirt); p.disc(x, 55, 7, face); p.rect(x - 8, 46, 16, 5, shirt); p.rect(x - 4, 54, 2, 2, '#301828'); p.rect(x + 3, 54, 2, 2, '#301828'); };
  art.stands = [
    stand('BEEF DOGS', '#583430', '#d83028', '#b02820', '#f8e8b0', (p) => { clerk(p, 70, '#f0e8e0', FACES[0]); for (let k = 0; k < 5; k++) { p.rect(110 + k * 22, 76, 18, 7, '#e8a858'); p.rect(108 + k * 22, 73, 22, 5, '#b04830'); p.rect(112 + k * 22, 74, 14, 1, '#f8d838'); } p.rect(110, 52, 104, 14, '#8890a0'); for (let k = 0; k < 6; k++) p.rect(114, 53 + k * 2, 96, 1, '#a84830'); }),
    stand('COLD MILK', '#304c78', '#2c68d8', '#e8f0f8', '#2858b8', (p) => { clerk(p, 186, '#58a0e0', FACES[2]); for (let k = 0; k < 6; k++) { p.rect(34 + k * 22, 64, 10, 20, '#f8f8f8'); p.rect(36 + k * 22, 57, 6, 8, '#f8f8f8'); p.rect(35 + k * 22, 55, 8, 3, '#d83028'); } }),
    stand('NACHOS', '#684018', '#f0a020', '#38904c', '#f8f0c0', (p) => { clerk(p, 128, '#38904c', FACES[1]); for (const x of [46, 82, 176, 212]) { p.rect(x - 14, 76, 28, 8, '#d83028'); for (let k = 0; k < 6; k++) p.disc(x - 11 + k * 4.4, 73 - (k % 3) * 3, 4, k % 2 ? '#f0b830' : '#f8d060'); } }),
    stand('SODA', '#483058', '#d83028', '#282040', '#58e0f8', (p) => { clerk(p, 52, '#d83028', FACES[3]); for (let k = 0; k < 7; k++) cup(p, 90 + k * 20, 84, ['#d83028', '#38a048', '#f08020'][k % 3]); }),
    stand('HATS', '#5c4030', '#a86830', '#704820', '#f8d868', (p) => { for (let k = 0; k < 10; k++) { const x = 40 + (k % 5) * 44, y = 60 + (k > 4 ? 22 : 0), c = HATS[k % 6]; p.rect(x - 14, y, 28, 3, c); p.rect(x - 7, y - 8, 14, 9, c); p.rect(x - 7, y - 3, 14, 2, '#301828'); } }),
  ];
  const brick = inks('#a85844', '#b46450', '#984c3c'), mortar = ink('#6c3830');
  const bricks = (x, y) => (y % 16 < 1 || (x + (y >> 4) % 2 * 16) % 32 < 1 ? mortar : grit(brick, x, y, 9));
  art.poster = easel(256, 128, (p) => { // bare wall, with posters
    p.all((x, y) => (y > 100 ? grit(inks('#8c3c34', '#984840', '#7c342c'), x, y, 6) : y > 96 ? '#f0e8e0' : (x >> 4) % 2 ? '#d8c8b0' : '#cbb99f'));
    for (const [x, a, b, back] of [[60, 'BIG', 'BULL', '#c83028'], [188, 'HOLD', 'ON', '#285898']]) { p.rect(x - 34, 20, 68, 72, '#180c1c'); p.rect(x - 32, 22, 64, 68, '#f0e0b8'); p.rect(x - 29, 25, 58, 40, back); p.disc(x, 48, 13, '#4c2c28', 0.8); p.rect(x - 24, 34, 8, 4, '#f0e8d0'); p.rect(x + 16, 34, 8, 4, '#f0e8d0'); p.rect(x - 18, 37, 36, 4, '#4c2c28'); p.rect(x - 6, 50, 12, 7, '#d89888'); p.words(a, x, 68, 1, '#301828'); p.words(b, x, 78, 1, '#c83028'); }
  });
  art.ceiling = easel(256, 128, (p) => { p.all((x, y) => (y % 64 < 3 ? '#38303c' : x % 64 < 2 ? '#48404c' : grit(inks('#5c5460', '#645c68', '#544c58'), x, y, 8))); for (const x of [70, 186]) { p.rect(x - 15, 20, 30, 64, '#b09868'); p.rect(x - 12, 23, 24, 58, '#fff0c0'); } p.rect(120, 0, 12, 128, '#a84038'); p.rect(121, 0, 3, 128, '#d06050'); });
  art.brick = skin(128, 128, bricks);
  // The stadium from outside: brick arches with lit windows
  art.shell = easel(256, 256, (p) => {
    p.all(bricks); p.rect(0, 0, 256, 14, '#e8d8b8'); p.rect(0, 14, 256, 3, '#583038'); p.rect(0, 120, 256, 8, '#e8d8b8');
    for (const x of [64, 192]) for (const [y, tall] of [[34, 78], [142, 100]]) { p.disc(x, y + 26, 34, '#e8d8b8'); p.rect(x - 34, y + 26, 68, tall - 26, '#e8d8b8'); p.disc(x, y + 27, 28, '#402038'); p.rect(x - 28, y + 27, 56, tall - 27, '#402038'); p.disc(x, y + 29, 24, '#f8b850'); p.rect(x - 24, y + 29, 48, tall - 29, '#f8b850'); p.rect(x - 24, y + tall * 0.62, 48, tall * 0.38, '#f8d880'); p.rect(x - 2, y + 4, 4, tall - 4, '#402038'); p.rect(x - 24, y + tall * 0.6, 48, 3, '#402038'); }
  });
  const board = (text, w, back, color, edge) => easel(w, 64, (p) => { p.all(() => back); p.frame(0, 0, w, 64, 3, '#180c1c'); p.frame(4, 4, w - 8, 56, 2, color); p.words(text, w / 2, 18, 4, color, edge); });
  art.title = easel(512, 128, (p) => { // the big sign, with bulbs around it
    p.all(() => '#301028'); p.frame(0, 0, 512, 128, 6, '#f0b030'); p.words('RIBEYE', 256, 14, 7, '#f84838', '#601018'); p.words('RODEO', 256, 70, 7, '#f8e070', '#784018');
    for (let x = 8; x < 512; x += 16) for (const y of [2, 124]) p.rect(x, y, 4, 3, '#fff8d8'); for (let y = 8; y < 128; y += 14) for (const x of [1, 507]) p.rect(x, y, 4, 4, '#fff8d8');
  });
  art.boards = [board('DIET BEEF', 256, '#d83028', '#f8f0e8'), board('MOOO!', 256, '#f0e8e0', '#b02820'), board('BEEFKART', 256, '#2858b8', '#f8e070'), board('RIBEYE', 256, '#f0b830', '#602018')];
  // Banners over the road
  const banner = (text, back, color) => easel(256, 32, (p) => { p.all((x, y) => ((x >> 3) + (y >> 3) & 1 ? '#f8f0e8' : '#282430')); const w = text.length * 12 + 20; p.rect(128 - w / 2, 0, w, 32, '#180c1c'); p.rect(130 - w / 2, 2, w - 4, 28, back); p.words(text, 128, 9, 2, color); p.rect(0, 0, 256, 1, '#180c1c'); p.rect(0, 31, 256, 1, '#180c1c'); });
  art.banners = { start: banner('START', '#38904c', '#f8f0e8'), check: banner('CHECKPOINT', '#2858b8', '#f8e070'), finish: banner('FINISH', '#d83028', '#f8f0e8') };
  art.pole = skin(16, 32, (x, y) => (y < 16 ? ink('#d83028') : ink('#f8f0e8')));
  art.line = skin(64, 32, (x, y) => ((x >> 3) + (y >> 3) & 1 ? ink('#f8f0e8') : ink('#282430')));
  art.hide = skin(256, 32, (x, y) => (y < 3 || y > 28 ? ink('#282430') : rough(x + 9, y + 31, 11) > 0.53 ? ink('#282430') : ink('#f8f0e8')));
  // An arrow board for the tight corners
  art.arrows = [-1, 1].map((way) => easel(128, 64, (p) => { p.all((x, y) => { const u = way > 0 ? x : 127 - x, d = (u + Math.abs(y - 32) * 0.9) % 42; return d < 20 ? '#d83028' : '#f8f0e8'; }); p.frame(0, 0, 128, 64, 4, '#282430'); }));
  return art;
};

// ---- Building everything ----
const buildRodeo = (t) => {
  const art = paintAll(), w = builder(), random = randomFrom(77), { path, N, course: { at, end } } = t, point = (k) => path[((k % N) + N) % N];
  const FIRST = -t.course.lead, paint = Object.fromEntries(['#d83028', '#2c68d8', '#f0e8e0', '#38904c', '#f0b030', '#484050', '#8c4030', '#58a0b8'].map((c) => [c, shades(c)]));
  const TIRE = shades('#383440'), CHROME = shades('#c0c8d8'), GLASS = shades('#40587c'), LAMP = Uint32Array.from([0, 0, 0, 0, 0].map(() => ink('#fff0b8'))), TAIL = shades('#e03020'), POST = shades('#686078'), STRAW = shades('#e0b450'), RED = shades('#d83028'), WHITE = shades('#f0e8e0'), ORANGE = shades('#f07c20');
  // A strip along the road: "lines" are [how far right, how high] for each point k, and between each two
  // of them goes a picture (or nothing), its width stretched over "across" pixels
  const strip = (from, to, lines, skins) => {
    const cuts = [];
    for (let k = from; k < to; k += 4) { cuts.push(k); for (let j = k; j < Math.min(k + 4, to); j++) { if (point(j).lip) cuts.push(j, j + 1); if (point(j).lands) cuts.push(j); } }
    cuts.push(to);
    const list = [...new Set(cuts)].sort((a, b) => a - b), rib = (k) => { const p = point(k), s = Math.sin(p.angle), c = Math.cos(p.angle); return lines(p, k).map(([m, z]) => [p.x - s * m, p.y + c * m, z]); };
    let was = rib(from);
    for (let n = 1; n < list.length; n++) {
      const now = rib(list[n]), v1 = (list[n - 1] - FIRST) * STEP, v2 = (list[n] - FIRST) * STEP;
      skins.forEach((s, j) => {
        if (!s) return;
        const { art: a, across: [u1, u2], along = 1, turned, skip, ...more } = s;
        if (skip?.(list[n - 1], list[n], was[j], was[j + 1])) return;
        const x1 = v1 * along, x2 = v2 * along;
        w.quad(was[j], now[j], now[j + 1], was[j + 1], a, turned ? [[u1, x1], [u1, x2], [u2, x2], [u2, x1]] : [[x1, u1], [x2, u1], [x2, u2], [x1, u2]], more);
      });
      was = now;
    }
  };
  const inPit = (x, y, more = 0) => Math.hypot(x - PIT.x, y - PIT.y) < PIT.r + more;
  // How far a kart can go to each side
  path.forEach((p, k) => {
    p.room = [SIDE, SIDE];
    if (k > at.ramp + 30 && k < at.drop + 2) p.room = [122, 122];
    const d = Math.hypot(p.x - PIT.x, p.y - PIT.y);
    if (d < PIT.r) p.room = p.room.map((v) => Math.max(v, Math.sqrt(PIT.r ** 2 - d * d)));
  });
  // It's all road, from wall to wall
  t.onRoad = (x, y) => inPit(x, y) || Math.abs(t.offTrack(x, y)) < SIDE + 12;
  t.open = (x, y) => inPit(x, y, 60);
  // The times through the ring, and its six openings: where each one comes in and goes out
  t.passes = [at.bull1, at.bull2, at.bull3].map((k) => ({ at: k, out: point(k).angle }));
  t.doors = t.passes.flatMap(({ out }) => [out, out + Math.PI]);

  // ---- The parking lot ----
  const { x1: sx1, x2: sx2, y1: sy1, y2: sy2, high: tall } = SHELL, BIG = 512;
  for (let y = -1024; y < 10240; y += BIG) for (let x = -1024; x < 10240; x += BIG) {
    if (x >= sx1 && x + BIG <= sx2 && y >= sy1 && y + BIG <= sy2) continue;
    w.quad([x, y, -3], [x + BIG, y, -3], [x + BIG, y + BIG, -3], [x, y + BIG, -3], art.lot, [[0, 0], [BIG, 0], [BIG, BIG], [0, BIG]]);
  }
  const curb = (z) => z + 15, road = (a, more) => ({ art: a, across: [0, 255], turned: true, along: 1, ...more });
  const lot = (from, to, surface, slope) => strip(from, to, ({ z }) => { const o = slope ? Math.max(0, z) * 0.7 : 0; return [[-SIDE - 14 - o, -4], [-SIDE - 14, curb(z)], [-SIDE, curb(z)], [-SIDE, z], [SIDE, z], [SIDE, curb(z)], [SIDE + 14, curb(z)], [SIDE + 14 + o, -4]]; },
    [{ art: slope === 0 ? art.brick : art.bank, across: [128, 0] }, { art: art.curbTop, across: [15, 0] }, { art: art.curb, across: [0, 31] }, road(surface), { art: art.curb, across: [31, 0] }, { art: art.curbTop, across: [0, 15] }, { art: slope === 0 ? art.brick : art.bank, across: [0, 128] }]);
  lot(FIRST, at.ramp, art.tar, 1);
  // A trailer: up its ramp, along the bed and off the end
  strip(at.ramp, at.drop, ({ z }) => { const s = Math.min(16, z * 0.5); return [[-124, Math.max(-4, z - 26)], [-124, z + s], [-116, z + s], [-116, z], [116, z], [116, z + s], [124, z + s], [124, Math.max(-4, z - 26)], [-124, Math.max(-4, z - 26)]]; },
    [{ art: art.woodwall, across: [40, 0] }, { art: art.steel, across: [8, 0] }, { art: art.woodwall, across: [0, 16] }, road(art.planks), { art: art.woodwall, across: [16, 0] }, { art: art.steel, across: [0, 8] }, { art: art.woodwall, across: [0, 40] }, { art: art.steel, across: [0, 200], light: 3 }]);
  { const p = point(at.drop), a = Math.sin(p.angle), c = Math.cos(p.angle), side = (m) => [p.x - a * m, p.y + c * m]; w.wall(side(124), side(-124), p.z - 26, p.z, art.steel); // its end, seen from the landing
    for (const k of [at.bed + 6, at.bed + 26, at.drop - 16]) for (const m of [-1, 1]) { const q = t.beside(k, m * 92); w.shape([tube([q.x - Math.sin(p.angle) * -14, q.y + c * -14, 34], [q.x - a * 14, q.y + c * 14, 34], 36, TIRE), tube([q.x + a * 16, q.y - c * 16, 34], [q.x - a * 16, q.y + c * 16, 34], 15, CHROME)]); }
    strip(at.ramp, at.drop + 1, () => [[-SIDE - 14, -4], [-SIDE - 14, 15], [-SIDE, 15], [-SIDE, -1], [SIDE, -1], [SIDE, 15], [SIDE + 14, 15], [SIDE + 14, -4]], [{ art: art.bank, across: [20, 0] }, { art: art.curbTop, across: [15, 0] }, { art: art.curb, across: [0, 31] }, { art: art.lot, across: [0, 255], turned: true }, { art: art.curb, across: [31, 0] }, { art: art.curbTop, across: [0, 15] }, { art: art.bank, across: [0, 20] }]); }
  lot(at.drop + 1, at.causeway, art.tar, 1);
  lot(at.causeway, at.gate, art.tar, 0);
  // Pickups the size of houses. Along the road for the ones you go under: it's between their wheels
  const pickup = (x, y, yaw, color, lights) => {
    const [f, s] = facing(yaw), to = (a, b, z) => [x + f[0] * a + s[0] * b, y + f[1] * a + s[1] * b, z], box = (a, b, z, l, d, h, c) => block(to(a, b, z), [l, d, h], c, yaw), body = paint[color], list = [];
    list.push(box(-20, 0, 150, 385, 138, 42, body), box(270, 0, 205, 100, 132, 16, body), box(60, 0, 250, 118, 126, 66, GLASS), box(60, 0, 322, 104, 122, 9, body)); // body, hood, windows and roof
    for (const m of [-1, 1]) {
      list.push(box(-256, m * 130, 214, 150, 9, 24, body), box(60, m * 124, 250, 6, 5, 66, body), box(176, m * 124, 246, 6, 5, 62, body), box(-52, m * 124, 250, 8, 5, 66, body), box(60, m * 141, 150, 330, 4, 7, CHROME));
      for (const a of [-240, 240]) list.push(tube(to(a, m * 96, 78), to(a, m * 146, 78), 78, TIRE), tube(to(a, m * 100, 78), to(a, m * 149, 78), 40, CHROME));
      list.push(box(366, m * 104, 172, 5, 22, 17, lights ? LAMP : CHROME), box(-406, m * 116, 172, 4, 12, 26, TAIL), box(150, m * 154, 226, 8, 14, 16, body));
    }
    list.push(box(-404, 0, 190, 6, 126, 46, body), box(368, 0, 168, 4, 78, 20, CHROME), box(378, 0, 122, 12, 142, 13, CHROME), box(-416, 0, 122, 12, 142, 13, CHROME));
    w.shape(list);
  };
  const p1 = point(at.truck1), p2 = point(at.truck2);
  pickup(p1.x, p1.y, p1.angle + Math.PI / 2, '#d83028', true); pickup(p2.x, p2.y, p2.angle - Math.PI / 2, '#2c68d8', true);
  // More of them all over the lot, parked in rows, wherever there's room
  const roadside = (x, y, r) => Math.min(...path.filter((_, k) => k % 6 === 0).map((p) => Math.hypot(p.x - x, p.y - y))) > r;
  const parked = [], colors = Object.keys(paint);
  for (const [x, y, yaw] of [[7650, 8010, 1.57], [6700, 7980, 1.57], [6330, 7980, 1.57], [5960, 7980, 1.57], [7100, 9020, -1.57], [6200, 9020, -1.57], [5840, 9020, -1.57], [4650, 7960, 0], [4300, 8060, -1.57], [3920, 8060, -1.57], [4300, 8800, 1.57], [4780, 8380, 3.14],
    [2700, 7960, 1.57], [2320, 7960, 1.57], [1900, 7900, 1.57], [2600, 9100, -1.57], [2150, 9100, -1.57], [520, 7900, 0], [520, 7450, 0], [520, 6950, 3.14], [520, 6500, 0], [1800, 7250, 3.14], [1800, 6820, 3.14], [1800, 6400, 0], [520, 5700, 0], [1500, 4600, 1.57], [1120, 4640, 1.57], [780, 4640, 1.57], [2280, 7400, 0], [8500, 7950, 1.57], [8050, 7950, 1.57]]) {
    if (!roadside(x, y, 350)) continue;
    parked.push([x, y]); pickup(x, y, yaw, colors[parked.length * 3 % 8], parked.length % 3 === 0);
  }
  // Light poles, hay, coolers and barrels
  const pole = (x, y, high = 640) => { w.shape([tube([x, y, -4], [x, y, high], 11, POST, 7), block([x, y, high], [60, 14, 9], POST, random() * 3), ...[-38, 0, 38].map((m) => ball([x + m, y, high - 12], [17, 17, 9], LAMP))]); };
  for (const [x, y] of [[7400, 8120], [6000, 8740], [4780, 7120], [3750, 7800], [2950, 8080], [1680, 8180], [700, 8400], [1480, 6120], [800, 5000], [2300, 4900], [1560, 3900], [7900, 8780]]) if (roadside(x, y, 200)) pole(x, y);
  const hay = (x, y, z, yaw) => block([x, y, z + 24], [40, 26, 24], STRAW, yaw), barrel = (x, y, z, c = RED) => [tube([x, y, z - 2], [x, y, z + 58], 22, c), tube([x, y, z + 18], [x, y, z + 38], 22.6, WHITE), tube([x, y, z + 57], [x, y, z + 60], 19, POST)];
  for (let k = FIRST + 10; k < at.causeway; k += 26) for (const m of [-1, 1]) {
    if (random() < 0.45) continue;
    const { x, y } = t.beside(k, m * (215 + random() * 40));
    if (!roadside(x, y, 200) || !roadside(x + 70, y + 30, 205) || parked.some(([a, b]) => Math.hypot(a - x, b - y) < 460) || [p1, p2].some((p) => Math.hypot(p.x - x, p.y - y) < 470)) continue;
    const kind = Math.floor(random() * 3), yaw = random() * 3;
    w.shape(kind === 0 ? [hay(x, y, 0, yaw), hay(x + 70, y + 30, 0, yaw + 0.4), hay(x + 34, y + 16, 48, yaw + 0.2)] : kind === 1 ? barrel(x, y, 0, random() < 0.5 ? RED : ORANGE) : [block([x, y, 26], [42, 28, 28], paint['#2c68d8'], yaw), block([x, y, 58], [44, 30, 5], WHITE, yaw)]);
  }
  // Arrow boards on the outside of the corners
  const arrows = (from, to, z = null) => { // a few along one corner
    for (let k = from; k < to; k += 9) {
      const p = point(k), m = -Math.sign(p.bend) * (SIDE + 22), a = t.beside(k, m), c = Math.cos(p.angle) * 44, s = Math.sin(p.angle) * 44, high = z ?? p.z, way = p.bend > 0 ? 1 : -1, [l, r] = way > 0 ? [[a.x - c, a.y - s], [a.x + c, a.y + s]] : [[a.x + c, a.y + s], [a.x - c, a.y - s]];
      w.wall(l, r, high + 26, high + 74, art.arrows[way > 0 ? 1 : 0], { wide: 128, more: { two: true } });
      for (const [x, y] of [l, r]) w.shape([tube([x, y, high - 6], [x, y, high + 76], 3, POST)]);
    }
  };
  // Every corner, by where the road bends enough
  const corners = [];
  for (let k = 0, run = -1; k <= end; k++) { const b = Math.abs(point(k).bend) > 0.0017; if (b && run < 0) run = k; if (!b && run >= 0) { corners.push([run, k]); run = -1; } }
  for (const [a, b] of corners) if (b < at.gate || a > at.arena) arrows(a + 14, b - 6);
  // The stadium's outside walls, with a gate in the west one
  const shell = (a, b, more) => w.wall(a, b, -4, tall, art.shell, { high: 512, wide: Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 256) * 256 * 0.6, more });
  const gy = point(at.gate).y, gz = point(at.gate).z;
  shell([sx1, sy2], [sx2, sy2]); shell([sx2, sy2], [sx2, sy1]); shell([sx2, sy1], [sx1, sy1]);
  shell([sx1, sy1], [sx1, gy - SIDE]); shell([sx1, gy + SIDE], [sx1, sy2]);
  w.wall([sx1, gy - SIDE], [sx1, gy + SIDE], gz + 230, tall, art.brick, { high: 500 }); w.wall([sx1, gy - SIDE], [sx1, gy + SIDE], -4, gz, art.brick, { high: 174 });
  w.wall([sx1 - 12, gy - 420], [sx1 - 12, gy + 420], gz + 290, gz + 500, art.title, { wide: 512 });
  w.wall([4250, sy2 + 12], [6450, sy2 + 12], 330, 860, art.title, { wide: 512 }); // and a big one you can see from the start
  t.floods = [[sx2 - 200, sy1 + 200], [sx1 + 200, sy1 + 200], [sx1 + 200, sy2 - 200], [sx2 - 200, sy2 - 200], [5680, sy2 - 60], [sx1 + 60, 4800]];
  for (const [x, y] of t.floods) { // floodlights
    const yaw = Math.atan2(PIT.y - y, PIT.x - x);
    w.shape([tube([x, y, 700], [x, y, 1330], 26, POST, 16), block([x, y, 1370], [12, 150, 62], POST, yaw)]);
    for (let r = 0; r < 2; r++) for (let n = -2; n <= 2; n++) for (const out of [-14, 14]) w.shape([ball([x - Math.sin(yaw) * n * 56 + Math.cos(yaw) * out, y + Math.cos(yaw) * n * 56 + Math.sin(yaw) * out, 1344 + r * 52], [10, 22, 20], LAMP, yaw)]);
  }

  // ---- The concourse: a long hall that climbs around the outside ----
  const roof = 230;
  strip(at.gate, at.stands, ({ z }) => [[-SIDE, z + roof], [-SIDE, z], [SIDE, z], [SIDE, z + roof], [-SIDE, z + roof]],
    [null, road(art.tiles, { along: 256 / (SIDE * 2) }), null, { art: art.ceiling, across: [0, 255], turned: true, along: 0.8 }]);
  // The walls, one shop after another. (Each is as long as its picture)
  for (const side of [-1, 1]) for (let k = at.gate, n = side > 0 ? 2 : 0; k < at.stands; n++) {
    const stop = Math.min(at.stands, k + 52), bare = Math.abs(point(k + 26).bend) > 0.0012 || n % 4 === 3, picture = bare ? art.poster : art.stands[(n * 2 + (side > 0 ? 1 : 0)) % 5];
    for (let j = k; j < stop; j += 4) {
      const e = Math.min(stop, j + 4), a = t.beside(j, side * SIDE), b = t.beside(e, side * SIDE), za = point(j).z, zb = point(e).z, u1 = (j - k) / 52 * 256, u2 = (e - k) / 52 * 256;
      if (side < 0) w.quad([a.x, a.y, za + roof], [b.x, b.y, zb + roof], [b.x, b.y, zb], [a.x, a.y, za], picture, [[u1, 0], [u2, 0], [u2, 127.9], [u1, 127.9]]);
      else w.quad([b.x, b.y, zb + roof], [a.x, a.y, za + roof], [a.x, a.y, za], [b.x, b.y, zb], picture, [[256 - u2, 0], [256 - u1, 0], [256 - u1, 127.9], [256 - u2, 127.9]]);
    }
    k = stop;
  }
  // Where it comes out: the front of the building in the corner
  const fz = point(at.stands).z, fx = point(at.stands).x, fy = point(at.stands).y, bx = 7480;
  w.wall([fx + SIDE, fy], [sx2, fy], 0, tall, art.brick, { high: 900 }); w.wall([bx, fy], [fx - SIDE, fy], 0, tall, art.brick, { high: 900 });
  w.wall([fx - SIDE, fy], [fx + SIDE, fy], fz + roof, tall, art.brick, { high: 200 }); w.wall([fx - SIDE, fy], [fx + SIDE, fy], 0, fz, art.brick, { high: 470 });
  { let hk = at.stands; while (point(hk).x > bx) hk--; const hy = point(hk).y, hz = point(hk).z, side = (y1, y2, z1, z2) => w.wall([bx, y1], [bx, y2], z1, z2, art.brick, { from: y1 - sy1, high: z2 - z1, more: { two: true } }); // (the hall goes through this one: it's built around it)
    side(sy1, hy - SIDE, 0, tall); side(hy + SIDE, fy, 0, tall); side(hy - SIDE, hy + SIDE, 0, hz - 4); side(hy - SIDE, hy + SIDE, hz + roof + 4, tall); }
  w.wall([fx - 330, fy + 8], [fx + 330, fy + 8], fz + 262, fz + 400, art.title, { wide: 512 });

  // ---- The stands: all the way around the arena ----
  // A ring this far (d) out from the arena's wall, as [x, y] for each step along it, with round corners
  const RIM = 130, DEEP = 420, WALK = [DEEP, DEEP + SIDE * 2], ROWS = 6, UP = 7, ROW = 84;
  const ring = [], lineTo = (ax, ay, bx2, by2, nx, ny) => { const long = Math.hypot(bx2 - ax, by2 - ay), n = Math.ceil(long / 64); for (let k = 0; k < n; k++) ring.push({ x: ax + (bx2 - ax) * k / n, y: ay + (by2 - ay) * k / n, nx, ny }); }, bendTo = (cx, cy, from) => { for (let k = 0; k < 14; k++) { const a = from + k / 14 * Math.PI / 2; ring.push({ x: cx + Math.cos(a) * RIM, y: cy + Math.sin(a) * RIM, nx: Math.cos(a), ny: Math.sin(a) }); } };
  const { x1: ax, x2: ex, y1: ay, y2: ey } = RING;
  lineTo(ax + RIM, ay, ex - RIM, ay, 0, -1); bendTo(ex - RIM, ay + RIM, -Math.PI / 2); lineTo(ex, ay + RIM, ex, ey - RIM, 1, 0); bendTo(ex - RIM, ey - RIM, 0);
  lineTo(ex - RIM, ey, ax + RIM, ey, 0, 1); bendTo(ax + RIM, ey - RIM, Math.PI / 2); lineTo(ax, ey - RIM, ax, ay + RIM, -1, 0); bendTo(ax + RIM, ay + RIM, Math.PI);
  // How high its walkway is there: the same as the road, where the road runs along it
  let long = 0;
  ring.forEach((r, k) => {
    const x = r.x + r.nx * 570, y = r.y + r.ny * 570, best = (() => { let near = 1e9, z = 0; for (let j = at.stands; j < at.aisle + 14; j++) { const p = point(j), d = Math.hypot(p.x - x, p.y - y); if (d < near) { near = d; z = p.lip ? p.z : p.z; } } return near < 60 ? z : null; })();
    r.level = best; r.long = long;
    const next = ring[(k + 1) % ring.length]; long += Math.hypot(next.x - r.x, next.y - r.y) + (Math.abs(next.nx - r.nx) + Math.abs(next.ny - r.ny)) * 400;
  });
  ring.forEach((r) => { r.free = r.level === null; r.level ??= r.y > ey - 10 ? clamp(250 + (NOTCH[0] - r.x) * 0.22, 250, 460) : 460; });
  const spot = (r, d, z) => [r.x + r.nx * d, r.y + r.ny * d, z];
  ring.forEach((r, k) => {
    const q = ring[(k + 1) % ring.length], u1 = r.long, u2 = r.long + Math.hypot(q.x - r.x, q.y - r.y) + (Math.abs(q.nx - r.nx) + Math.abs(q.ny - r.ny)) * 400, middle = (r.x + q.x) / 2;
    const south = r.ny > 0.99 && q.ny > 0.99, notch = south && middle > NOTCH[0] && middle < NOTCH[1], corner = r.x > ex - RIM - 1 && r.y < ay + RIM;
    const flat = (d1, z1, d2, z2, a, v1, v2, more) => w.quad(spot(r, d2, z2[0]), spot(q, d2, z2[1]), spot(q, d1, z1[1]), spot(r, d1, z1[0]), a, [[u1, v1], [u2, v1], [u2, v2], [u1, v2]], more); // d2 is farther out
    // The arena's wall
    if (!notch) { flat(0, [0, 0], 0.01, [92, 92], art.boards[Math.floor(r.long / 512) % 4], 0, 63.9); flat(0, [92, 92], 16, [92, 92], art.curbTop, 0, 15); }
    // Rows from there up to the walkway
    const top = [r.level - 26, q.level - 26], z = (j) => top.map((v) => 70 + (v - 70) * j / ROWS), deep = (DEEP - 16) / ROWS;
    if (!notch) for (let j = 0; j < ROWS; j++) {
      const low = z(j), high = z(j + 1), d = 16 + j * deep;
      flat(d, low, d + deep, low, art.tread, 63, 0); flat(d + deep, low, d + deep + 0.01, high, art.step, 0, 31);
      const beat = Math.floor(r.long / 640) % 3, seat = d + deep * 0.55;
      if ((Math.floor(r.long / 128) + j) % 11 !== 5) w.quad(spot(r, seat, low[0] + 98), spot(q, seat, low[1] + 98), spot(q, seat, low[1]), spot(r, seat, low[0]), art.crowd[beat], [[u1 * 0.66 + j * 90, 0], [u2 * 0.66 + j * 90, 0], [u2 * 0.66 + j * 90, 63.9], [u1 * 0.66 + j * 90, 63.9]], { two: true, light: 5 + j * 0.4 });
    }
    // Along the walkway: a low rail on the inside, and the walkway itself wherever the road isn't
    const base = [r.level, q.level];
    if (!notch) { flat(DEEP, top, DEEP + 0.01, base.map((v) => v + 22), art.steel, 0, 48, {}); }
    if (r.free && !notch) flat(WALK[0], base, WALK[1], base, art.deckPlain, 300, 0);
    // And more rows behind it, up to the top
    if (corner && Math.max(r.x + r.nx * WALK[1], q.x + q.nx * WALK[1]) > bx - 30) return; // (the door's there)
    flat(WALK[1], base, WALK[1] + 0.01, base.map((v) => v + 46), art.woodwall, 0, 46);
    for (let j = 0; j < UP; j++) {
      const low = base.map((v) => v + 46 + j * 56), d = WALK[1] + j * ROW, high = low.map((v) => v + 56);
      flat(d, low, d + ROW, low, art.tread, 63, 0); flat(d + ROW, low, d + ROW + 0.01, high, art.step, 0, 31);
      const beat = (Math.floor(r.long / 640) + j) % 3, seat = d + ROW * 0.5;
      if ((Math.floor(r.long / 128) + j * 3) % 13 !== 5) w.quad(spot(r, seat, low[0] + 98), spot(q, seat, low[1] + 98), spot(q, seat, low[1]), spot(r, seat, low[0]), art.crowd[beat], [[u1 * 0.66 + j * 70, 0], [u2 * 0.66 + j * 70, 0], [u2 * 0.66 + j * 70, 63.9], [u1 * 0.66 + j * 70, 63.9]], { light: 7 - j * 0.4 });
    }
  });
  // The ends of the rows on both sides of the chute, closed off
  for (const [x, way] of [[NOTCH[0], 1], [NOTCH[1], -1]]) {
    const r = ring.filter((o) => o.ny > 0.99).sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0];
    const a = [r.x, ey], b = [r.x, ey + DEEP + 0.01], high = r.level + 24;
    if (way > 0) w.quad([...a, 92], [...b, high], [...b, 0], [...a, 0], art.concrete, [[0, 0], [420, 0], [420, 256], [0, 256]], { two: true }); else w.quad([...b, high], [...a, 92], [...a, 0], [...b, 0], art.concrete, [[0, 0], [420, 0], [420, 256], [0, 256]], { two: true });
  }
  // And where the upper rows begin, next to the door: a floor, and the side of every row
  w.quad([fx + SIDE, fy, fz - 0.5], [sx2, fy, fz - 0.5], [sx2, ay + RIM, fz - 0.5], [fx + SIDE, ay + RIM, fz - 0.5], art.deckPlain, [[0, 0], [750, 0], [750, 440], [0, 440]]);
  for (let j = 0; j < UP; j++) { const x = ex + WALK[1] + j * ROW; w.wall([x + ROW, ay + RIM], [x, ay + RIM], fz - 1, t.heightAt(fx, ay + RIM) + 46 + j * 56, art.concrete, { from: j * ROW, high: 47 + j * 56 }); }
  { let k = at.stands; while (point(k).y < ay + RIM) k++; strip(at.stands, k, ({ z }) => [[-SIDE, z + 46], [-SIDE, z - 1]], [{ art: art.woodwall, across: [0, 46] }]); } // (and the wall along the road, up to there)
  w.quad([5500, ey, 40], [6260, ey, 40], [6260, 5960, 40], [5500, 5960, 40], art.concrete, [[0, 0], [760, 0], [760, 730], [0, 730]], { light: 5 });
  // The road along the walkway, and down the aisle to the chute
  // It stops three times, with a boost pad up to the edge, and you fly over a pit full of fans
  t.jumps = t.course.jumps.map((j) => ({ ...j, pad: j.lip - PAD }));
  const level = ({ z }) => [[-SIDE, z], [SIDE, z]], stops = [at.stands, ...t.jumps.flatMap((j) => [j.pad, j.land]), at.aisle];
  for (let n = 0; n < stops.length; n += 2) strip(stops[n], stops[n + 1], level, [road(art.deck)]);
  t.jumps.forEach(({ pad, lip, land }, n) => {
    strip(pad, lip, level, [road(art.pads[0], { along: 128 / (PAD * STEP) })]);
    const floor = point(land).z - 116, side = (k, m) => { const q = t.beside(k, m * SIDE); return [q.x, q.y]; }, rows = 6, long = land - lip;
    w.wall(side(lip, 1), side(lip, -1), floor, point(lip).z, art.steel); // (the two ends, then the sides and the floor)
    w.wall(side(land, -1), side(land, 1), point(land).z - 16, point(land).z, art.curb, { high: 31.9 });
    w.wall(side(land, -1), side(land, 1), floor, point(land).z - 16, art.boards[(n * 2 + 1) % 4], { wide: 256, high: 63.9 });
    strip(lip + 1, land, ({ z }) => [[1 - SIDE, z + 46], [1 - SIDE, z], [1 - SIDE, floor], [SIDE - 1, floor], [SIDE - 1, z], [SIDE - 1, z + 22]], [{ art: art.woodwall, across: [0, 46] }, { art: art.concrete, across: [0, 127] }, road(art.tread), { art: art.concrete, across: [127, 0] }, { art: art.steel, across: [22, 0] }]);
    for (let j = 0; j < rows; j++) { const k = lip + long * (j + 0.6) / rows, [a, b] = [side(k, -0.985), side(k, 0.985)], z = floor + j % 2 * 7, u = j * 110 + n * 50; w.quad([...a, z + 98], [...b, z + 98], [...b, z], [...a, z], art.crowd[(j + n) % 3], [[u, 0], [u + 196, 0], [u + 196, 63.9], [u, 63.9]], { two: true, light: 7 }); }
  });
  strip(at.aisle, at.chute, ({ z }) => [[-SIDE - 16, 0], [-SIDE - 16, z + 56], [-SIDE, z + 56], [-SIDE, z], [SIDE, z], [SIDE, z + 56], [SIDE + 16, z + 56], [SIDE + 16, 0]],
    [{ art: art.concrete, across: [255, 0] }, { art: art.curbTop, across: [15, 0] }, { art: art.woodwall, across: [0, 56] }, road(art.planks), { art: art.woodwall, across: [56, 0] }, { art: art.curbTop, across: [0, 15] }, { art: art.concrete, across: [0, 255] }]);
  { const p = point(at.chute); w.wall([p.x + SIDE + 16, p.y], [p.x - SIDE - 16, p.y], 0, p.z, art.woodwall, { high: 64 });
    for (const m of [-1, 1]) { const x = p.x + m * (SIDE + 8); w.wall([x + 8, p.y], [x - 8, p.y], p.z, p.z + 56, art.steel, { high: 56 }); w.shape([tube([x, p.y, 0], [x, p.y, 260], 10, RED)]); }
    w.wall([p.x - SIDE - 10, p.y + 2], [p.x + SIDE + 10, p.y + 2], 212, 262, art.hide, { wide: 256, high: 31.9 }); // (plain: words pop up in front of it)
    w.wall([p.x + SIDE + 10, p.y - 2], [p.x - SIDE - 10, p.y - 2], 212, 262, art.boards[0], { wide: 256 }); }

  // ---- The arena ----
  for (let y = ay; y < ey; y += 380) for (let x = ax; x < ex; x += 370) w.quad([x, y, -2.5], [x + 370, y, -2.5], [x + 370, y + 380, -2.5], [x, y + 380, -2.5], art.dirt, [[x - ax, y - ay], [x - ax + 370, y - ay], [x - ax + 370, y - ay + 380], [x - ax, y - ay + 380]]);
  const others = (x, y, k) => path.some((p, j) => j % 3 === 0 && j > at.arena - 20 && j < end && Math.abs(j - k) > 60 && Math.hypot(p.x - x, p.y - y) < SIDE + 26);
  const drop = (a, b) => inPit((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, -18);
  strip(at.chute + 1, end, ({ z }) => { const s = z * 0.8; return [[-SIDE - s, -4], [-SIDE, z], [SIDE, z], [SIDE + s, -4]]; },
    [{ art: art.bank, across: [40, 0], skip: (j, k, a, b) => a[2] < -3 && b[2] < 1 }, road(art.track, { skip: (j, k, a, b) => drop(a, b) }), { art: art.bank, across: [0, 40], skip: (j, k, a, b) => a[2] < 1 && b[2] < -3 }]);
  for (let k = 0; k < 40; k++) { const a = k / 40 * TAU, b = (k + 1) / 40 * TAU, at2 = (q, r) => [PIT.x + Math.cos(q) * r, PIT.y + Math.sin(q) * r, 0.7], uv = (q, r) => [600 + Math.cos(q) * r, 600 + Math.sin(q) * r]; w.quad(at2(a, 0), at2(a, PIT.r + 4), at2(b, PIT.r + 4), at2(b, 0), art.dirt, [uv(a, 0), uv(a, PIT.r + 4), uv(b, PIT.r + 4), uv(b, 0)]); }
  // Hay bales along both sides, wherever nothing else crosses
  for (const m of [-1, 1]) for (let k = at.arena + 6; k < end - 8; k += 7) {
    const p = point(k), a = t.beside(k, m * (SIDE + 14)), e = t.beside(k + 7, m * (SIDE + 14));
    if (inPit(a.x, a.y, 24) || inPit(e.x, e.y, 24) || others(a.x, a.y, k) || others(e.x, e.y, k) || a.y > ey - 16 || a.y < ay + 14 || a.x < ax + 14 || a.x > ex - 14) continue;
    const half = Math.hypot(e.x - a.x, e.y - a.y) / 2, yaw = Math.atan2(e.y - a.y, e.x - a.x), z = Math.max(0, (p.z + point(k + 7).z) / 2 * 0.86);
    w.shape([block([(a.x + e.x) / 2, (a.y + e.y) / 2, (z + 24) / 2 - 3], [half - 1.5, 13, (z + 24) / 2 + 3], k % 21 === 0 ? RED : STRAW, yaw)]);
  }
  // A filled-in circle of item boxes in the middle of it, which looks the same from all three ways in
  for (const n of [0, 1, 2]) for (let k = 0; k < Math.max(1, n * 6); k++) { const a = Math.PI / 6 + k / (n * 6 || 1) * TAU; t.boxes.push({ x: PIT.x + Math.cos(a) * n * 80, y: PIT.y + Math.sin(a) * n * 80, gone: 0, low: false, z: 0 }); }
  // The bull's ring: steel panels, open where the road goes through
  for (let k = 0; k < 64; k++) {
    const a = k / 64 * TAU, b = (k + 1) / 64 * TAU, m = (a + b) / 2, gap = Math.min(...t.doors.map((d) => Math.abs(turnTo(m - d))));
    if (gap < Math.asin((SIDE + 4) / PIT.r)) continue;
    const [p, q] = [a, b].map((v) => [PIT.x + Math.cos(v) * (PIT.r + 6), PIT.y + Math.sin(v) * (PIT.r + 6)]);
    w.wall(p, q, -3, 64, art.rail, { more: { two: true }, wide: 64, high: 63.9 });
  }
  for (const [x, y] of [[4900, 3560], [5180, 3700], [4980, 4640], [5200, 4500], [6360, 3800], [6440, 4560], [6620, 4700], [6300, 4740], [6860, 4640], [5000, 3820]]) if (roadside(x, y, SIDE + 60) && !inPit(x, y, 60)) w.shape(barrel(x, y, 0, random() < 0.5 ? RED : ORANGE));

  // ---- The start, the checkpoints and the finish ----
  const over = (k, banner, high = 130, reach = SIDE - 5) => {
    const p = point(k), a = t.beside(k, -reach), b = t.beside(k, reach), z = p.z;
    w.wall([a.x, a.y], [b.x, b.y], z + high - 34, z + high, banner, { wide: 256, high: 31.9 });
    w.wall([b.x, b.y], [a.x, a.y], z + high - 34, z + high, banner, { wide: 256, high: 31.9 });
    for (const q of [a, b]) { const c = Math.cos(p.angle) * 5, s = Math.sin(p.angle) * 5; for (const [e, f] of [[[q.x - s, q.y + c], [q.x + s, q.y - c]], [[q.x + s, q.y - c], [q.x - s, q.y + c]]]) w.wall(e, f, z - 4, z + high + 4, art.pole, { wide: 16, high: 128 }); t.solids.push({ x: q.x, y: q.y, r: 5 }); }
  };
  const line = (k, picture) => { const p = point(k), c = Math.cos(p.angle) * 15, s = Math.sin(p.angle) * 15, a = t.beside(k, -SIDE + 1), b = t.beside(k, SIDE - 1), z = p.z + 0.8; w.quad([a.x + c, a.y + s, z], [b.x + c, b.y + s, z], [b.x - c, b.y - s, z], [a.x - c, a.y - s, z], picture, [[0, 0], [255, 0], [255, 31.9], [0, 31.9]]); };
  over(0, art.banners.start, 190); line(0, art.hide);
  over(at.gate + 3, art.banners.check); line(at.gate + 3, art.line);
  over(at.aisle + 1, art.banners.check); line(at.aisle + 1, art.line); // (where the road turns to wood)
  over(at.finish, art.banners.finish); line(at.finish, art.hide);
  t.place = (k) => (k < at.gate ? 'lot' : k < at.stands ? 'hall' : 'stands'); // (the song changes with it)
  t.marks = [at.gate + 3, at.aisle + 1, at.finish];

  // Is this triangle's part of the crowd cheering? Its three pictures take turns (see "stage")
  t.scene = w.finish();
  t.crowds = t.scene.kinds.filter((k) => art.crowd.includes(k.art)).map((k) => ({ kind: k, n: art.crowd.indexOf(k.art) }));
  t.crowds.forEach((c) => { c.light = Number(Object.entries(c.kind.art.lit).find(([, v]) => v === c.kind.levels)[0]); });
  t.cheers = Object.fromEntries([...new Set(t.crowds.map((c) => c.light))].map((l) => [l, art.crowd.map((a) => a.lit[l])]));
  t.chase = t.scene.kinds.filter((k) => k.art === art.pads[0]); t.chevrons = art.pads.map((a) => a.levels);
  t.view = createView();
};

// ---- What moves ----
// Everything here only depends on the race's clock, so it's the same on every screen and in every
// time trial
const BEAT = 0.92;                        // seconds from one stomp to the next
const LONG = 250, WIDE = 62;              // from the bull's front hooves to its back ones, and from left to right
const SHAPE = {};
export const skinOf = (hex) => (SHAPE[hex] ||= shades(hex));
export const lerp = (a, b, t) => a + (b - a) * t;
export const between = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
export const soft = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// Where its feet go. Every beat it stands on one pair and throws the other somewhere else, so it
// bucks and spins its way around the middle of the ring
const danceSteps = () => {
  const random = randomFrom(8), steps = [];
  let front = [PIT.x + LONG / 2, PIT.y], back = [PIT.x - LONG / 2, PIT.y];
  for (let n = 0; n < 420; n++) {
    const kick = n % 2 === 1, still = kick ? front : back, was = kick ? back : front, now = Math.atan2(was[1] - still[1], was[0] - still[0]);
    let best = null, least = 1e9;
    for (let tries = 0; tries < 6; tries++) {
      const a = now + (random() < 0.5 ? -1 : 1) * (0.45 + random() * 0.85), to = [still[0] + Math.cos(a) * LONG, still[1] + Math.sin(a) * LONG], out = Math.hypot((to[0] + still[0]) / 2 - PIT.x, (to[1] + still[1]) / 2 - PIT.y), cost = Math.max(0, out - 95) + random() * 40;
      if (cost < least) { least = cost; best = to; }
    }
    steps.push({ kick, still, was, to: best });
    if (kick) back = best; else front = best;
  }
  return steps;
};

const HAIL = 7.5, SHOW = 7; // seconds: how long the crowd cheers for you coming out of the hall, and how long fireworks go up
export const FUSE = 0.45, FIREWORKS = [['#ffffff', '#f8d838', '#e08828'], ['#ffffff', '#58f0f8', '#3890d0'], ['#ffffff', '#a8f858', '#48a848'], ['#ffffff', '#ff90d0', '#d048a0']]; // how long one climbs, and their colors: bright, full and fading
const stageRodeo = (t) => {
  const { at } = t.course, dance = danceSteps(), point = t.pathAt;
  const live = { bull: null, rings: [], shake: 0, flash: null, spot: null, guide: null, gate: 0, cups: [], folk: [], rockets: [], swept: new Set() };
  const where = (k, m) => { const n = Math.floor(k), f = k - n, a = point(n), b = point(n + 1), ang = a.angle + turnTo(b.angle - a.angle) * f; return { x: lerp(a.x, b.x, f) - Math.sin(ang) * m, y: lerp(a.y, b.y, f) + Math.cos(ang) * m, z: b.lip || a.lip ? a.z : lerp(a.z, b.z, f), angle: ang }; };

  // What the cowboys drop: bottles, cans and cups of beer, and now and then a soda, rolling down the hall toward you
  const CUPS = { to: at.gate + 150, speed: 165, every: 11.5 };
  const DRINKS = { bottle: { r: 17, wide: 46 }, can: { r: 19, wide: 30 }, beer: { r: 23, wide: 32 }, soda: { r: 25, wide: 34 } };
  const ORDER = ['can', 'beer', 'can', 'can', 'bottle', 'can', 'beer', 'can', 'soda', 'can', 'bottle', 'can', 'beer'];
  // When each one is dropped, by whom, worked out ahead for a whole race. They all roll equally fast, so two that come down level
  // with each other stay side by side: nobody drops one unless there's this much hall (in points) in front of it and behind it
  const APART = 105;
  // Each one rolls dead straight, along one of these lines (by who dropped it): wherever it meets the other cowboys on
  // its way, there's room for a kart beside it. (Those from further up have more of them to pass, so they keep to the middle)
  const LANES = [[-88, 62, -30, 20], [-92, 6, -50, -14], [14, -14, 2], [-12, 12, 0]], TOSS = 0.7; // TOSS = seconds in the air, on the way from the hand to there
  const drops = () => {
    const list = [], last = WALKERS.map((_, w) => -75 + w * 2.3);
    for (let then = -70; then < 1200; then += 0.25) WALKERS.forEach((o, w) => {
      if (then - last[w] < CUPS.every * 0.9) return;
      const hand = stroll(o, w, then), line = hand.k + then * CUPS.speed / STEP;
      for (let k = list.length - 1; k >= 0 && list[k].then > then - 60; k--) if (Math.abs(list[k].line - line) < APART) return;
      last[w] = then;
      const n = list.length; list.push({ then, line, hand, n, kind: ORDER[n % ORDER.length], lane: LANES[w][Math.round(then * 4) % LANES[w].length] });
    });
    return list;
  };
  let dropped = null;
  const rollCups = (time) => {
    live.cups = [];
    for (const { then, line, hand, n, kind, lane } of dropped ||= drops()) {
      if (then > time) break;
      const age = time - then, k = line - time * CUPS.speed / STEP, { r, wide } = DRINKS[kind];
      if (k < CUPS.to) continue;
      const m = lerp(hand.m, lane, Math.min(1, age / TOSS)), p = where(k, m), fell = age < TOSS ? 130 * (1 - (age / TOSS) ** 2) : Math.abs(Math.sin((age - TOSS) * 3)) * (6 + 26 * Math.exp(-(age - TOSS) * 2));
      live.cups.push({ ...p, at: k, m, r, wide, kind, turn: -age * CUPS.speed / r, hop: fell, n, small: Math.min(1, (k - CUPS.to) / 6), vx: -Math.cos(p.angle) * CUPS.speed, vy: -Math.sin(p.angle) * CUPS.speed });
    }
  };
  const drawCup = (c, list) => {
    const s = c.small, side = [-Math.sin(c.angle), Math.cos(c.angle), 0], fwd = [Math.cos(c.angle), Math.sin(c.angle), 0], o = [c.x, c.y, c.z + c.r * s + c.hop], out = (m, a = 0, r = 0) => [0, 1, 2].map((k) => o[k] + side[k] * m * s + (fwd[k] * Math.cos(a) + (k === 2 ? Math.sin(a) : 0)) * r * s);
    const can = (from, to, wide, color, end = wide) => tube(out(from), out(to), wide * s, skinOf(color), end * s);
    if (c.kind === 'bottle') list.push(can(-44, 8, 16, '#9c5420'), can(-32, -4, 16.8, '#f4e8c8'), can(-23, -13, 17.3, '#d83028'), can(8, 22, 16, '#9c5420', 7), can(22, 42, 6.5, '#9c5420'), can(42, 47, 8, '#f0c850'));
    else if (c.kind === 'can') { const look = ['#d83028', '#2c68d8', '#f0b030'][c.n % 3]; list.push(can(-30, -25, 15, '#d0d4e0', 19), can(-25, 25, 19, look), can(-8, 8, 19.6, '#f4f0e8'), can(25, 30, 19, '#d0d4e0', 15)); for (const a of [0, 3.14]) list.push(ball(out(0, c.turn + a, 17), [5 * s, 5 * s, 5 * s], skinOf(look))); }
    else if (c.kind === 'beer') { list.push(can(-32, 18, 18, '#f0a828', 22), can(18, 30, 22.6, '#fff4dc', 24)); for (const a of [0, 2.1, 4.2]) list.push(ball(out(30, c.turn + a, 11), [10 * s, 10 * s, 10 * s], skinOf('#fff4dc'))); }
    else {
      list.push(can(-34, -12, 19, '#f4f0e8', 21), can(-12, 14, 21.4, '#d83028', 23.4), can(14, 30, 23, '#f4f0e8', 25), can(30, 35, 27, '#d0d4e0'), tube(out(35, c.turn, 9), out(62, c.turn, 9), 3.2 * s, skinOf('#e85048')));
      for (const a of [0, 2.1, 4.2]) list.push(ball(out(1, c.turn + a, 21), [6 * s, 6 * s, 6 * s], skinOf('#f8f0e0')));
    }
  };

  // Cowboys on the way back to their seats, walking up and down the hall (they never leave it), each along one wall. Their boots are what you see most of
  const STRIDE = 150, PACE = 1.05; // how far a step goes, and how long it takes
  const WALKERS = [{ from: at.gate + 170, to: at.gate + 300, m: 94, shirt: '#38508c', hat: '#d8b070', pants: '#4868a0', boots: '#8c4c2c' }, { from: at.gate + 400, to: at.gate + 540, m: -94, shirt: '#b03038', hat: '#383040', pants: '#54445c', boots: '#a87838' }, { from: at.gate + 630, to: at.gate + 750, m: 94, shirt: '#d8a030', hat: '#f0e8e0', pants: '#3c5480', boots: '#6c3440' }, { from: at.stands - 165, to: at.stands - 55, m: -94, shirt: '#38904c', hat: '#8c5838', pants: '#5c5468', boots: '#c08848' }];
  const PAUSE = 3; // (steps' worth of turning around at each end, on the spot: feet, body and all)
  // Where one is at some moment: how far along the hall, which way around (0 = down the road, 1 = turned back, 2 = and around again)
  const stroll = (o, n, time) => {
    const steps = Math.floor((o.to - o.from) * STEP / STRIDE), lap = steps + PAUSE, t2 = (time + 60 + n * 5.3) / PACE, c = ((t2 % (lap * 2)) + lap * 2) % (lap * 2), back = c >= lap, q = back ? c - lap : c;
    const turned = (back ? 1 : 0) + soft((q - steps - 1) / (PAUSE - 1)), spotAt = (s) => { const r = ((s % (lap * 2)) + lap * 2) % (lap * 2), b = r >= lap, v = Math.min(b ? r - lap : r, steps); return b ? o.to - v * STRIDE / STEP : o.from + v * STRIDE / STEP; };
    const yaw = turned * Math.PI, step = Math.floor(t2);
    return { t2, turned, yaw, spotAt, k: (spotAt(step) + spotAt(step + 1)) / 2, m: o.m + Math.cos(yaw) * 38 };
  };
  const walk = (time) => {
    live.folk = WALKERS.map((o, n) => {
      const { t2, yaw, turned, spotAt } = stroll(o, n, time), step = Math.floor(t2), part = t2 - step, turning = turned % 1 > 0;
      // Each foot is down for one step and swings two places forward on the next
      const feet = [0, 1].map((f) => {
        const moving = ((step + f) % 2 + 2) % 2 === 0, a = spotAt(moving ? step - 1 : step), b = spotAt(moving ? step + 1 : step), going = moving && Math.abs(a - b) > 0.01, side = f ? 27 : -27;
        const m = o.m + side * Math.cos(yaw), k = -side * Math.sin(yaw) / STEP, p = where(lerp(a, b, going ? soft(part) : 0) + k, m);
        return { ...p, angle: p.angle + yaw, up: going ? Math.sin(part * Math.PI) * 34 : turning ? Math.max(0, Math.sin(t2 * Math.PI * 2 + f * Math.PI)) * 7 : 0, down: going && part > 0.62, moving: going, toe: going ? (part < 0.5 ? -0.5 : 0.45) * Math.sin(part * Math.PI) : 0, at: b, m, land: where(b, m), left: (1 - part) * PACE };
      });
      return { ...o, n, feet };
    });
  };
  const drawFolk = (o, list) => {
    const [a, b] = o.feet, x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, z = Math.min(a.z, b.z), yaw = a.angle, [f, s] = facing(yaw), spot = (p, fw, sd, up) => [p[0] + f[0] * fw + s[0] * sd, p[1] + f[1] * fw + s[1] * sd, p[2] + up], hip = [x, y, z + 118], boots = skinOf(o.boots), pants = skinOf(o.pants), shirt = skinOf(o.shirt), hat = skinOf(o.hat), face = skinOf('#e0a880');
    for (const [k, p] of [a, b].entries()) {
      const g = [p.x, p.y, p.z + p.up], m = (Math.sin(yaw) * -(p.x - x) + Math.cos(yaw) * (p.y - y)) > 0 ? 15 : -15, ankle = [g[0], g[1], g[2] + 40], top = spot(hip, 0, m, 0), knee = between(ankle, top, 0.5).map((v, j) => v + f[j] * 12);
      list.push(ball(spot(g, 15, 0, 11), [30, 13, 11], boots, yaw, p.toe), block(spot(g, -11, 0, 8), [9, 11, 9], skinOf('#3c2830'), yaw), tube(spot(g, -5, 0, 12), ankle, 13, boots, 15), tube(ankle, knee, 14, k ? pants : pants, 17), tube(knee, top, 17, pants, 20), ball(spot(g, -20, 0, 14), [5, 5, 5], skinOf('#f0c850')));
    }
    const swing = Math.sin((a.up - b.up) * 0.045), chest = spot(hip, 0, 0, 44);
    list.push(ball(hip, [21, 27, 17], pants, yaw), ball(chest, [21, 31, 36], shirt, yaw), ball(spot(hip, 0, 0, 14), [22, 28, 5], skinOf('#5c3828'), yaw), ball(spot(hip, 21, 0, 14), [4, 8, 6], skinOf('#f0c850'), yaw), ball(spot(hip, 3, 0, 88), [15, 14, 17], face, yaw), ball(spot(hip, -4, 0, 87), [14, 15, 16], skinOf('#4c2c20'), yaw), ball(spot(hip, 17, 0, 81), [4, 10, 3.5], skinOf('#4c2c20'), yaw), ball(spot(hip, 18, 0, 86), [4, 3, 3], face), ball(spot(hip, 16, -6, 91), [2.5, 2.5, 3], skinOf('#282028')), ball(spot(hip, 16, 6, 91), [2.5, 2.5, 3], skinOf('#282028')), ball(spot(hip, 10, 0, 72), [13, 15, 6], skinOf('#d83028'), yaw), tube(spot(hip, 2, 0, 95), spot(hip, 2, 0, 98), 31, hat), tube(spot(hip, 2, 0, 97), spot(hip, 2, 0, 113), 17, hat, 14));
    for (const m of [-1, 1]) { const shoulder = spot(hip, 0, m * 29, 64), hand = spot(hip, m > 0 ? 34 : swing * 30, m * 38, m > 0 ? 40 : 14); list.push(tube(shoulder, hand, 10, shirt, 8), ball(hand, [8, 8, 8], face)); if (m > 0) { const held = (from, to, wide, color, end = wide) => tube([hand[0], hand[1], hand[2] + from], [hand[0], hand[1], hand[2] + to], wide, skinOf(color), end); if (o.n % 2) list.push(held(-6, 22, 10, '#d83028'), held(22, 24, 10, '#d0d4e0', 8)); else list.push(held(-8, 18, 8, '#9c5420'), held(-3, 11, 8.5, '#f4e8c8'), held(18, 26, 8, '#9c5420', 3.5), held(26, 38, 3.5, '#9c5420')); } }
  };

  // ---- The bull ----
  // In the ring: which feet are down, and where the others are on their way to
  const bucking = (time) => {
    const t2 = Math.max(0, time) / BEAT + 1, n = Math.floor(t2) % dance.length, part = t2 - Math.floor(t2), { kick, still, was, to } = dance[n];
    const from = Math.atan2(was[1] - still[1], was[0] - still[0]), turn = turnTo(Math.atan2(to[1] - still[1], to[0] - still[0]) - from), a = from + turn * soft(part / 0.86), other = [still[0] + Math.cos(a) * LONG, still[1] + Math.sin(a) * LONG], up = part < 0.86 ? Math.sin(Math.min(1, part / 0.86) * Math.PI) ** 0.8 : 0;
    const front = kick ? still : other, back = kick ? other : still, end2 = from + turn, yaw = Math.atan2(front[1] - back[1], front[0] - back[0]), landYaw = kick ? end2 + Math.PI : end2;
    const feet = (o, y, lifted) => [-1, 1].map((m) => ({ x: o[0] - Math.sin(y) * WIDE * m, y: o[1] + Math.cos(y) * WIDE * m, up: lifted ? up * (kick ? 190 : 120) : 0, out: lifted && kick ? -up * 150 : lifted ? up * 34 : 0 }));
    return { n, part, kick, yaw, front: feet(front, yaw, !kick), back: feet(back, yaw, kick), rise: kick ? 0 : up, buck: kick ? up : 0, land: [-1, 1].map((m) => ({ x: to[0] - Math.sin(landYaw) * WIDE * m, y: to[1] + Math.cos(landYaw) * WIDE * m })), left: (0.86 - part) * BEAT, rider: 1 };
  };
  const HIDE = '#6c3c34', BELLY = '#9c6048', HOOF = '#383038', HORN = '#f0e4c8';
  const drawBull = (b, list) => {
    const f = [Math.cos(b.yaw), Math.sin(b.yaw), 0], s = [-Math.sin(b.yaw), Math.cos(b.yaw), 0], lift = b.lift || 0, hide = skinOf(HIDE), light = skinOf(BELLY), hoof = skinOf(HOOF), horn = skinOf(HORN);
    const mid = (a) => [(a[0].x + a[1].x) / 2, (a[0].y + a[1].y) / 2], [mf, mb] = [mid(b.front), mid(b.back)], add = (o, fw, sd, up) => [o[0] + f[0] * fw + s[0] * sd, o[1] + f[1] * fw + s[1] * sd, o[2] + up];
    // Shoulders over the front feet and hips over the back ones, as high as the leap throws them
    const chest = [mf[0] - f[0] * (18 + 26 * b.rise), mf[1] - f[1] * (18 + 26 * b.rise), 236 + lift + b.rise * 118 - b.buck * 34], hips = [mb[0] + f[0] * (16 + 36 * b.buck), mb[1] + f[1] * (16 + 36 * b.buck), 230 + lift + b.buck * 176 - b.rise * 44], tip = Math.atan2(chest[2] - hips[2], Math.hypot(chest[0] - hips[0], chest[1] - hips[1])), body = between(hips, chest, 0.5), long = Math.hypot(...chest.map((v, k) => v - hips[k])) / 2;
    const along = facing(b.yaw, tip), on = (o, fw, sd, up) => [0, 1, 2].map((k) => o[k] + along[0][k] * fw + along[1][k] * sd + along[2][k] * up);
    list.push(ball(body, [long + 76, 84, 88], hide, b.yaw, tip), ball(on(chest, 8, 0, 12), [94, 90, 96], hide, b.yaw, tip), ball(on(chest, -22, 0, 78), [66, 46, 42], hide, b.yaw, tip), ball(on(hips, -6, 0, 6), [82, 80, 84], hide, b.yaw, tip), ball(on(body, 4, 0, -44), [long + 40, 60, 48], light, b.yaw, tip));
    // Neck and head: down when it kicks, up when it rears
    const nod = -b.buck * 0.9 + b.rise * 0.45 - 0.25, neck = on(chest, 88, 0, 22), head = add(neck, Math.cos(nod + tip * 0.4) * 88, 0, Math.sin(nod + tip * 0.4) * 88 + 4), look = nod * 0.8 + tip * 0.4 - 0.3, H = facing(b.yaw, look), at3 = (fw, sd, up) => [0, 1, 2].map((k) => head[k] + H[0][k] * fw + H[1][k] * sd + H[2][k] * up);
    list.push(tube(on(chest, 30, 0, 22), head, 66, hide, 46), ball(head, [54, 42, 44], hide, b.yaw, look), ball(at3(48, 0, -10), [38, 30, 28], light, b.yaw, look), ball(at3(78, 0, -10), [13, 25, 19], skinOf('#d89888'), b.yaw, look), ball(at3(16, 0, 36), [28, 26, 18], skinOf('#4c2828'), b.yaw, look));
    for (const m of [-1, 1]) {
      list.push(tube(at3(4, m * 28, 32), at3(8, m * 86, 40), 14, horn, 11), tube(at3(8, m * 84, 39), at3(26, m * 112, 84), 11, horn, 2.5), ball(at3(-12, m * 60, 14), [10, 28, 13], hide, b.yaw, look), ball(at3(36, m * 30, 13), [10, 8, 10], skinOf('#f8f0e0'), b.yaw, look), ball(at3(43, m * 33, 12), [6, 5, 6], skinOf('#e03020'), b.yaw, look), ball(at3(88, m * 11, -7), [5, 6, 6], skinOf('#301828')));
    }
    list.push(tube(at3(86, -9, -24), at3(92, 0, -36), 3.4, skinOf('#f0c850')), tube(at3(92, 0, -36), at3(86, 9, -24), 3.4, skinOf('#f0c850')));
    // Legs: from the shoulder to the knee to the hoof
    for (const [feet, top, bendy, reach] of [[b.front, chest, 1, 8], [b.back, hips, -1, -12]]) feet.forEach((foot, k) => {
      const m = k ? 1 : -1, ground = foot.up, h = [foot.x + f[0] * foot.out, foot.y + f[1] * foot.out, ground], shoulder = on(top, reach, m * 58, -34), ankle = [h[0] - f[0] * 5, h[1] - f[1] * 5, ground + 40], knee = between(ankle, shoulder, 0.48).map((v, j) => v + f[j] * bendy * 26), tilt = foot.out < -20 ? -0.9 * Math.min(1, -foot.out / 90) : 0;
      list.push(tube(knee, shoulder, 29, hide, 46), ball(knee, [29, 27, 30], hide), tube(ankle, knee, 20, hide, 27), ball(ankle, [22, 21, 20], light), tube([h[0], h[1], ground - 2], add([h[0], h[1], ground], -3, 0, 34), 30, hoof, 22), ball(add([h[0], h[1], ground], 12, 0, 11), [22, 24, 12], hoof, b.yaw, tilt));
    });
    // Its tail, and its rider, holding on with one hand
    const root = on(hips, -84, 0, 34), whip = Math.sin((b.sway || 0) * 7) * 40, t1 = add(root, -46, whip * 0.4, 34 - b.buck * 10), t3 = add(t1, -58, whip, -30 + b.buck * 70);
    list.push(tube(root, t1, 10, hide, 7), tube(t1, t3, 7, hide, 5), ball(t3, [15, 13, 20], skinOf('#301820')));
    list.push(tube(on(body, 40, -78, -30), on(body, 40, 78, -30), 6, skinOf('#e0b050')));
    if (b.rider) {
      const jolt = b.buck * 0.75 - b.rise * 0.5, seat = on(body, 34, 0, 88), R = facing(b.yaw, jolt * 0.4), up = [0, 1, 2].map((k) => R[2][k] - f[k] * jolt), to = (u, sd, fw = 0) => seat.map((v, k) => v + up[k] * u + s[k] * sd + f[k] * fw);
      drawRider(to, b.yaw, b.sway || 0, list);
    }
  };
  const drawRider = (to, yaw, sway, list) => {
    const jeans = skinOf('#3c5890'), shirt = skinOf('#e04038'), face = skinOf('#e8b088'), hat = skinOf('#f0e8e0'), chaps = skinOf('#a86c38'), wave = Math.sin(sway * 9) * 14;
    list.push(ball(to(8, 0), [24, 27, 20], jeans, yaw), ball(to(44, 0), [21, 28, 34], shirt, yaw), ball(to(88, 0), [16, 15, 18], face, yaw), tube(to(96, 0), to(100, 0), 32, hat), tube(to(99, 0), to(118, 0), 17, hat, 14), tube(to(64, 26), to(116, 60 + wave, -10), 9, shirt, 8), ball(to(122, 64 + wave, -10), [9, 9, 9], face), tube(to(62, -26), to(8, -8, 40), 9, shirt, 8));
    for (const m of [-1, 1]) list.push(tube(to(4, m * 20), to(-18, m * 72, 28), 16, chaps, 13), tube(to(-18, m * 72, 28), to(-68, m * 82, 10), 13, chaps, 11), ball(to(-76, m * 84, 22), [22, 10, 10], skinOf('#5c3428'), yaw));
  };

  const reset = () => { Object.assign(live, { rings: [], shake: 0, gate: 0, stomped: null, spot: null, guide: null, crowd: 0, swell: 0, hail: 0, rockets: [], next: 0, out: 0, won: false }); };
  // A pair of hooves comes down: dust, a jolt, and anyone right under them is flattened
  const stomp = (land, api, strong = 1) => {
    const x = (land[0].x + land[1].x) / 2, y = (land[0].y + land[1].y) / 2, z = t.heightAt(x, y), { you, hear, field, spinOut, tough, bits } = api, far = Math.hypot(you.x - x, you.y - y);
    hear('stomp', { x, y }, 1900);
    live.shake = Math.max(live.shake, strong * clamp(1 - far / 1900, 0, 1) ** 1.5 * 7);
    live.rings.push({ x, y, z, age: 0, met: new Set() });
    for (const h of land) {
      for (let n = 0; n < 14; n++) { const a = n / 14 * TAU, fast = 50 + Math.random() * 80; bits.push({ x: h.x + Math.cos(a) * 22, y: h.y + Math.sin(a) * 22, up: 2, rise: 30 + Math.random() * 50, vx: Math.cos(a) * fast, vy: Math.sin(a) * fast, life: 0.4 + Math.random() * 0.4, size: 3 + Math.random() * 5, color: t.dust[n % 3] }); }
      for (const k of field) if (!k.far && !k.done && Math.hypot(k.x - h.x, k.y - h.y) < 34 + 6 * k.size && k.up < 40) { if (tough(k)) continue; spinOut(k, t.dust, 'stomphit', null, null); }
    }
  };
  const RINGS = { reach: 235, time: 0.62 };
  const step = (dt, api) => {
    const { time, mode, field, tough, spinOut, hear, bounce, you } = api, going = mode === 'race' || mode === 'finish';
    live.shake = Math.max(0, live.shake - live.shake * 7 * dt - dt);
    rollCups(time); walk(time);
    const leader = field.reduce((a, b) => (b.at > a.at ? b : a));
    // The chute's gate swings open as the first one comes down to it
    if (leader.at > at.chute - 95) { if (!live.gate) hear('chute', point(at.chute), 1500); live.gate = Math.min(1, live.gate + dt * 1.7); }
    // Everyone's floodlights flash as they come into the arena
    if (live.flash !== null) live.flash += dt; else if (going && you.at > at.chute - 6) { live.flash = 0; live.swell = 1; hear('lights', you, 5000); }
    // The crowd: you hear it out on the stands, it's all around you in the arena, and it goes wild at the end
    // (It only ever swells and settles: as you come in, each time you make it out from under the bull, and at the finish)
    const out = t.passes.filter((p) => you.at > p.at + 50).length;
    if (out > live.out || (going && leader.at >= at.finish && !live.won)) live.swell = 1;
    if (you.up > 15 && t.jumps.some((j) => you.at > j.lip && you.at < j.land)) live.swell = Math.max(live.swell, 0.9); // (and they love a jump)
    live.out = out; live.won = leader.at >= at.finish; live.swell = Math.max(0, live.swell - dt / 3);
    // Coming out of the hall, everyone's on their feet for you, and there are fireworks past the stadium. (It starts
    // a moment before the way out, so you hear them from inside. hail = how long ago that was)
    if (going && you.at > at.stands - 34) live.hail += dt;
    const loud = (you.at < at.aisle ? 0.3 : live.spot ? 0.75 : 0.65) + 0.25 * soft(live.swell), hail = live.hail ? 1.3 * soft((HAIL - live.hail) / 3) : 0;
    if (live.hail && live.hail < SHOW && live.hail > live.next) {
      const n = live.rockets.length;
      live.next = live.hail + (n < 3 ? 0.28 : 0.45 + Math.random() * 0.4);
      live.rockets.push({ angle: you.angle + (n % 2 ? 1 : -1) * (0.08 + Math.random() * 0.34), high: 0.45 + Math.random() * 0.25, wide: 0.9 + Math.random() * 0.6, color: n % FIREWORKS.length, turn: Math.random() * TAU, age: 0, heard: false });
    }
    for (const o of live.rockets) { o.age += dt; if (!o.heard && o.age > FUSE + 0.12) { o.heard = true; hear('firework', you, 5000); } }
    live.crowd = !going || you.at < at.stands - 34 ? 0 : live.crowd + (Math.max(loud, hail) - live.crowd) * (1 - Math.exp(-dt * 2.5)); // (gently: a sudden swell sounds like a whoosh)
    // As first place leaves the ring for the second time, a spotlight finds whoever's in first place, and stays on them
    const first = field.reduce((a, b) => ((b.done ? 1e9 - b.done : b.at) > (a.done ? 1e9 - a.done : a.at) ? b : a));
    if (going && first.at > at.bull2 + 52) {
      const s = live.spot ||= { x: PIT.x, y: PIT.y, on: 0 }, ease = 1 - Math.exp(-dt * 7);
      s.on = Math.min(1, s.on + dt * 1.6); s.x += (first.x + first.vx * 0.13 - s.x) * ease; s.y += (first.y + first.vy * 0.13 - s.y) * ease;
    }
    // Which way through the ring is yours: arrows across the other ways out (only on your own screen)
    const pass = mode === 'race' && t.passes.find((p) => you.at > p.at - 54 - 80 && you.at < p.at + 50);
    if (pass && live.guide?.pass !== pass) live.guide = { pass, age: 0, away: 0 };
    if (live.guide) { live.guide.age += dt; if (!pass && (live.guide.away += dt) > 0.3) live.guide = null; }
    live.bull = { ...bucking(time), sway: time };
    { const { n, part } = live.bull, down = part >= 0.86 ? n : n - 1;
      if (live.stomped !== down) { if (live.stomped !== null && live.stomped !== undefined) stomp(part >= 0.86 ? live.bull.land : bucking((down - 1 + 0.9) * BEAT).land, api); live.stomped = down; } }
    // Dust rings run out from every stomp, and knock whoever's on the ground outwards. Hop, and they go under you
    for (const r of live.rings) {
      const was = r.age; r.age += dt;
      const a = RINGS.reach * Math.min(1, was / RINGS.time), b = RINGS.reach * Math.min(1, r.age / RINGS.time) + 6;
      for (const k of field) {
        if (k.far || k.fall || k.herd > 0 || r.met.has(k)) continue;
        const dx = k.x - r.x, dy = k.y - r.y, d = Math.hypot(dx, dy) || 1;
        if (d > b || d < a - 20) continue;
        r.met.add(k);
        if (k.up > 3 || tough(k) || k.spin > 0) continue;
        const push = 150 * (1 - d / (RINGS.reach * 1.35)); k.vx += dx / d * push; k.vy += dy / d * push; k.up = 0.01; k.rise = 38 + push * 0.3; k.drift = 0; hear('bump', k, 260);
      }
    }
    live.rings = live.rings.filter((r) => r.age < RINGS.time);
    if (!going) return;
    // Running into things: planted hooves and boots are like posts, and swinging ones and cups knock you over
    const feet = [...live.bull.front, ...live.bull.back];
    for (const k of field) {
      if (k.far || k.fall || k.rescue || k.grab) continue;
      const r = 7 * k.size;
      for (const f of feet) { const fx = f.x + Math.cos(live.bull.yaw) * f.out, fy = f.y + Math.sin(live.bull.yaw) * f.out, d = Math.hypot(k.x - fx, k.y - fy) || 1; if (f.up - (k.z || 0) < 26 + k.up && d < 27 + r) bounce(k, (k.x - fx) / d, (k.y - fy) / d, 27 + r - d); }
      for (const c of live.cups) {
        const dx = k.x - c.x, dy = k.y - c.y;
        if (Math.abs(dx) > 70 || Math.abs(dy) > 70 || Math.abs(k.z - c.z) > 60 || k.up > 34 || c.hop > 50) continue;
        const along = dx * Math.cos(c.angle) + dy * Math.sin(c.angle), side = dy * Math.cos(c.angle) - dx * Math.sin(c.angle);
        if (Math.abs(along) < c.r * 0.8 + r && Math.abs(side) < c.wide + r * 0.7 && !tough(k)) spinOut(k, c.kind === 'soda' ? ['#7c3828', '#f8f0e8', '#b86040'] : ['#f0a828', '#fff4dc', '#f8c860'], 'cuphit', null, null);
      }
      for (const o of live.folk) for (const f of o.feet) {
        const dx = k.x - f.x - Math.cos(f.angle) * 6, dy = k.y - f.y - Math.sin(f.angle) * 6, d = Math.hypot(dx, dy) || 1;
        if (d > 25 + r || f.up > 24 + k.up || Math.abs(k.z - f.z) > 60) continue;
        if (f.moving && f.down && !tough(k) && f.up > k.up - 6) spinOut(k, t.dust, 'boothit', null, null); else bounce(k, dx / d, dy / d, 25 + r - d);
      }
    }
    for (const o of live.folk) for (const [k, f] of o.feet.entries()) { const key = o.n * 2 + k; if (f.moving) live.swept.add(key); else if (live.swept.delete(key)) hear('boot', f, 460); }
  };

  // What the CPU cows steer around: [how far along, how far right, how wide], a little ahead of now
  const ahead = (k, reach, sharp) => { // (sharp: how many of them it notices, 0 to 1)
    const list = [], lap = k.at, sees = (n) => ((k.size * 731 + n * 0.37) % 1) < sharp;
    for (const c of live.cups) if (c.at > lap && c.at - lap < reach * 3 && sees(c.n)) list.push([c.at, c.m, c.wide + 16]);
    for (const o of live.folk) for (const f of o.feet) if (f.at > lap - 2 && f.at - lap < reach * 1.6 && sees(o.n + 20)) list.push([f.at, f.m, 40]);
    if (live.bull && lap > at.arena) for (const h of [...live.bull.land, ...live.bull.front, ...live.bull.back]) {
      const p = point(lap), dx = h.x - p.x, dy = h.y - p.y, far = (dx * Math.cos(p.angle) + dy * Math.sin(p.angle)) / STEP, side = dy * Math.cos(p.angle) - dx * Math.sin(p.angle);
      if (far > 1 && far < reach && Math.abs(side) < 170) list.push([lap + far, side, 44]);
    }
    return list;
  };
  const steer = (k, lane, reach, sharp = 1) => { // the nearest lane to this one with room to get by
    const list = ahead(k, reach, sharp);
    if (!list.length) return lane;
    let best = lane, cost = 1e9;
    for (let m = -84; m <= 84; m += 12) { let c = Math.abs(m - lane) * 0.5; for (const [, side, wide] of list) c += Math.max(0, wide - Math.abs(m - side)) * 3; if (c < cost) { cost = c; best = m; } }
    return best;
  };

  const models = (near) => {
    const list = [];
    for (const c of live.cups) if (near(c.x, c.y, 1500)) drawCup(c, list);
    for (const o of live.folk) if (near(o.feet[0].x, o.feet[0].y, 1700)) drawFolk(o, list);
    if (live.bull && near(PIT.x, PIT.y, 3600)) {
      drawBull(live.bull, list);
      const g = live.gate, p = point(at.chute), a = Math.PI * 0.985 * soft(g); // the gate, hinged on its left: it ends up flat against the arena's wall
      const hinge = [p.x - SIDE - 6, p.y - 27], tip = [hinge[0] + Math.cos(-a) * SIDE * 2, hinge[1] + Math.sin(-a) * SIDE * 2];
      for (const z of [18, 48, 78]) list.push(tube([...hinge, z], [...tip, z], 5, skinOf('#c0c8d8')));
      for (const u of [0.02, 0.33, 0.66, 0.98]) list.push(tube([lerp(hinge[0], tip[0], u), lerp(hinge[1], tip[1], u), 6], [lerp(hinge[0], tip[0], u), lerp(hinge[1], tip[1], u), 84], 5, skinOf('#d83028')));
    }
    if (live.guide) { // three big arrows across each wrong way out, pointing around to the right one
      const { pass, age, away } = live.guide, size = soft(age / 0.3) * (1 - soft(away / 0.3)), r = PIT.r - 4;
      for (const door of t.doors) {
        const off = turnTo(pass.out - door);
        if (Math.abs(off) < 0.1 || Math.abs(off) > 3) continue;
        const way = Math.sign(off), side = [-Math.sin(door) * way, Math.cos(door) * way];
        for (const n of [-1, 0, 1]) {
          const lit = Math.floor(age * 5) % 3 === n + 1, color = skinOf(lit ? '#fff0a0' : '#f8b820'), spotAt = (u, z) => [PIT.x + Math.cos(door) * r + side[0] * (n * 88 + u * size), PIT.y + Math.sin(door) * r + side[1] * (n * 88 + u * size), 70 + z * size], tip = spotAt(30, 0);
          for (const m of [-1, 1]) list.push(tube(spotAt(-20, m * 52), tip, 12 * size + 0.1, color));
          list.push(ball(tip, [12 * size + 0.1, 12 * size + 0.1, 12 * size + 0.1], color));
        }
      }
    }
    return list;
  };
  // Where hooves and boots are about to land: [x, y, how big, how soon (1 = now)]
  const shadows = () => {
    const list = [];
    if (live.bull?.left > 0) for (const h of live.bull.land) list.push([h.x, h.y, 38, 1 - clamp(live.bull.left / BEAT, 0, 1)]);
    for (const o of live.folk) for (const f of o.feet) if (f.moving) list.push([f.land.x, f.land.y, 24, 1 - f.left / PACE]);
    for (const c of live.cups) list.push([c.x, c.y, 30, 0.8]);
    return list;
  };
  const cheer = (time, calm) => { const n = calm ? 0 : Math.floor(time * (live.spot ? 5 : 2.6)); for (const c of t.crowds) { const levels = t.cheers[c.light][(c.n + n) % 3]; if (levels) c.kind.levels = levels; } for (const k of t.chase) k.levels = t.chevrons[calm ? 0 : Math.floor(time * 12) % 4]; };
  return { live, step, steer, models, shadows, cheer, reset, RINGS };
};

// ---- The sky: the end of a hot day, over flat-topped hills ----
const HILL = 90;
const duskHills = () => {
  const [canvas, pen] = newCanvas(AROUND, HILL), random = randomFrom(5);
  for (const [color, light, base, tall, n, seed] of [['#a85070', '#c06478', 26, 34, 7, 1], ['#783c60', '#904868', 12, 26, 9, 4]]) {
    const tops = Array.from({ length: n }, (_, k) => ({ at: (k + random() * 0.6 + seed * 0.1) / n * AROUND, wide: 40 + random() * 70, high: tall * (0.5 + random() * 0.5) }));
    for (let x = 0; x < AROUND; x++) {
      let h = base + Math.sin(x / AROUND * TAU * 5 + seed) * 4 + Math.sin(x / AROUND * TAU * 13 + seed * 3) * 2;
      for (const o of tops) { const d = Math.abs(((x - o.at) % AROUND + AROUND * 1.5) % AROUND - AROUND / 2); h = Math.max(h, base + o.high * clamp((o.wide - d) / 11, 0, 1)); }
      h = Math.round(h);
      pen.fillStyle = color; pen.fillRect(x, HILL - h, 1, h); pen.fillStyle = light; pen.fillRect(x, HILL - h, 1, 3);
    }
  }
  return canvas;
};
const duskClouds = () => {
  const [canvas, pen] = newCanvas(AROUND, 130), random = randomFrom(9);
  for (let k = 0; k < 46; k++) { pen.fillStyle = k % 3 ? '#f8e0d0' : '#ffffff'; pen.fillRect(Math.floor(random() * AROUND), Math.floor(random() * 44), 1, 1); } // the first stars
  for (let k = 0; k < 11; k++) { const x = (k + random()) / 11 * AROUND, y = 50 + random() * 66, w = 40 + random() * 90; for (const [color, dy, less] of [['#b05878', 3, 0], ['#f09070', 0, 8], ['#f8c088', -2, 22]]) { pen.fillStyle = color; for (const lap of [-AROUND, 0, AROUND]) pen.fillRect(Math.round(x + less / 2 + lap), Math.round(y + dy), Math.round(Math.max(6, w - less)), 3); } }
  return canvas;
};

const HAZE = { lot: { color: [200, 104, 112], from: 2600, to: 7000, most: 0.6 }, hall: { color: [40, 24, 36], from: 700, to: 2400, most: 0.8 }, stands: { color: [104, 60, 88], from: 2000, to: 5200, most: 0.5 } };
const RODEO = {
  id: 'rodeo', finale: 'arena', times: 'rodeo-4', name: 'RIBEYE RODEO', road: HALF, unit: 4.5, rough: 0.62, course, verge: SIDE - HALF, skip: 0.03, still: true,
  get boxRows() { return [180, 593, 1032, 1548, 2167, 2683, 3173].map((k) => k / (course.end + course.lead + 1)); }, // (and a big circle of them in the bull's ring)
  dust: ['#c89060', '#e0b080', '#a06c44'], clods: ['#8c7468', '#a08878', '#6c5850'],
  sky: ['#382050', '#482858', '#5c3060', '#743868', '#90446c', '#ac5070', '#c86470', '#e07c6c', '#f0986c', '#f8b878'],
  hills: duskHills, clouds: duskClouds,
  furnish() {},
  build(t) { buildRodeo(t); t.stage = stageRodeo(t); },
  earth: '#5c3c58', // what's under the horizon, past the end of everything
  // Haze, and how far you can see, by where the camera is: outside, in the hall, or in the open air of the stands
  fogAt: (k) => {
    const { gate, stands } = course.at, inside = clamp((k - gate + 30) / 50, 0, 1), [a, b, t] = k < stands - 70 ? [HAZE.lot, HAZE.hall, inside] : [HAZE.hall, HAZE.stands, clamp((k - stands + 70) / 70, 0, 1)], mix = (u, v) => u + (v - u) * t;
    return { color: a.color.map((v, n) => mix(v, b.color[n])), from: mix(a.from, b.from), to: mix(a.to, b.to), most: mix(a.most, b.most) };
  },
  reachAt: (k) => (k < course.at.gate - 6 ? 7200 : k < course.at.stands - 80 ? 5200 : 4200),
};
TRACKS.push(RODEO);
