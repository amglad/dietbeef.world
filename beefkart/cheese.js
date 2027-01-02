// ==== 6. Cheese Factory: three laps up on the conveyor belts of a cheese factory ====
// Nobody ever touches the floor. The belts cross over each other and wind up a spiral, so some spots have
// two roads, one above the other ("levels": see "near" in tracks.js). Drawn by world.js, like Ribeye Rodeo.
//
// COURSE is where the belts go and how high. "build" makes the factory, and "stage" is what moves: the workers
// setting down cheese and taking it off again, the presses, the slicers, and everything in the background. A lap
// goes the way the cheese does: 1 fresh wheels, 2 pressed and sliced into blocks, 3 the heat tunnel, 4 into boxes,
// 5 a belt that runs sideways and drops the boxes into bigger ones (the other way each lap, see CROSS). On
// the last lap the alarm goes, and the whole factory speeds up, belts and all.
import { AROUND, STEP, TRACKS, clamp, newCanvas, randomFrom, ink, rough } from './tracks.js?v=146';
import { easel, fan, grit, inks, layCourse, lerp, skinOf, soft } from './rodeo.js?v=146';
import { ball, block, builder, createView, facing, skin, tube, wedge } from './world.js?v=146';

const TAU = Math.PI * 2;
const HALF = 124, RAIL = 138, DEEP = 46; // from the middle of a belt to its edge, to the outside of its rails, and how thick it is
const ROOM = { x1: 320, x2: 5800, y1: 640, y2: 4560, high: 1480 };
const PAD = 12;                          // how long the boost pad before the gap is, in points
// Each corner or spot: x, y, how round the corner is, how high (the floor is 0). lip, gap: see rodeo.js
const COURSE = [
  [2550, 3200, 0, 740, { name: 'start' }], [3950, 3200, 600, 740], [4500, 2900, 600, 728], [5300, 2900, 330, 715],
  [5300, 2440, 0, 712], [5300, 2300, 0, 735, { lip: 175, gap: true, name: 'leap' }], [5300, 1960, 0, 560, { name: 'landing' }], [5300, 1100, 330, 548, { name: 'bend' }],
  [4940, 1100, 0, 548, { name: 'press' }], [3800, 1100, 0, 548], [3500, 1100, 300, 560], [3500, 1600, 0, 560], [3500, 1800, 0, 574], [3500, 1900, 0, 604, { lip: 404, name: 'drop' }], [3500, 2400, 0, 200, { name: 'under' }],
  [3500, 3800, 320, 200], [3150, 3800, 0, 190, { name: 'low' }], [2050, 3800, 0, 190, { name: 'ship' }], [1450, 3800, 0, 200, { name: 'spiral' }],
  [1150, 3800, 300, 247], [1150, 3200, 300, 340], [1750, 3200, 300, 433], [1750, 3800, 300, 527], [1150, 3800, 300, 620], [1150, 3200, 300, 713], [1450, 3200, 0, 760, { name: 'top' }], [1900, 3200, 0, 740],
];
const course = layCourse(COURSE, HALF, true);

// ---- Pictures for the belts, walls and machines ----
const FRAMES = 8; // how many pictures a moving belt has
const paintAll = () => {
  const art = {}, white = inks('#e4e8ec', '#f8f8f8', '#ccd2da'), steel = inks('#98a0ac', '#a8b0bc', '#888f9c');
  // The belts. x = across, 0 to 256 for the whole width; y = along. Each has a few pictures, one a little further on than the last
  const belt = (paint) => Array.from({ length: FRAMES }, (_, n) => skin(256, 64, (x, y) => paint(x, (y - n * 4 + 64) % 32, y)));
  const blue = inks('#2c5cb8', '#4478d4', '#1c4490'), dark = ink('#143470');
  art.blue = belt((x, y) => { const v = y % 16, odd = y > 15 ? 6 : 0; return v < 1 ? dark : v < 2 ? blue[1] : v > 6 && v < 11 && (x + odd) % 12 < 4 ? blue[2] : blue[0]; }); // the blue links, full of little holes
  const roll = [ink('#ecece8'), ink('#dcdcd8'), ink('#c8cacc'), ink('#9ca0a8')];
  art.rollers = belt((x, y) => { const v = y % 16; return v < 4 ? roll[3] : x % 128 < 3 ? roll[3] : v < 7 ? roll[1] : v < 12 ? roll[0] : roll[2]; });
  const mesh = [ink('#7c828e'), ink('#8c929e'), ink('#646a78')];
  art.mesh = belt((x, y) => { const a = (x + y) % 16, b = (x - y + 256) % 16; return a < 3 || b < 3 ? mesh[a < 1 || b < 1 ? 1 : 0] : mesh[2]; });
  const climb = inks('#3c8c68', '#48a078', '#2c7050'), ridge = ink('#98e0b0');
  art.climb = belt((x, y) => (y < 5 ? (y < 2 ? ridge : climb[1]) : x % 64 < 2 ? climb[2] : climb[y < 8 ? 2 : 0])); // ridges, to hold on to the cheese
  const lit = ink('#58f090'), deep = ink('#186840'), rim = [ink('#f8c820'), ink('#282430')];
  art.pads = Array.from({ length: FRAMES }, (_, n) => skin(256, 64, (x, y) => { const d = Math.min(x, 255 - x); if (d < 12) return rim[x + y >> 3 & 1]; const v = (((y + Math.abs(x - 128) * 0.9 - n * 8) % 64) + 64) % 64; return v > 26 ? blue[2] : v > 5 && v < 20 ? lit : deep; }));
  // Rails, and the steel sides with their bolts and slots
  art.rail = skin(64, 32, (x, y) => (y < 3 ? white[1] : y > 24 ? ink('#98a0ac') : x < 1 ? white[2] : white[0]));
  art.railTop = skin(64, 16, (x, y) => (y < 2 || y > 13 ? white[2] : white[1]));
  art.side = easel(128, 64, (p) => { p.all((x, y) => (y < 3 ? '#e0e6ee' : y > 59 ? '#484c58' : grit(steel, x, y * 0.3, 8))); p.rect(0, 30, 128, 1, '#70788a'); p.rect(0, 0, 2, 64, '#687080'); for (const x of [30, 94]) { p.rect(x - 9, 38, 18, 7, '#404450'); p.rect(x - 9, 45, 18, 1, '#d0d8e0'); } for (const x of [8, 56, 72, 120]) p.rect(x, 12, 3, 3, '#5c6474'); });
  art.belly = skin(64, 64, (x, y) => (y % 32 < 4 ? ink('#5c6474') : x % 32 < 3 ? ink('#484c5c') : ink('#363a48')));
  art.stripes = skin(64, 32, (x, y) => ((x + y) % 32 < 16 ? ink('#f8c820') : ink('#282430')));
  art.steel = easel(128, 128, (p) => { p.all((x, y) => (y < 2 || x < 2 ? '#c8d0d8' : y > 125 || x > 125 ? '#5c6474' : grit(inks('#8c94a0', '#98a0ac', '#808894'), x * 0.2, y, 7))); for (const [x, y] of [[8, 8], [117, 8], [8, 117], [117, 117]]) p.rect(x, y, 4, 4, '#505868'); });
  art.grille = easel(128, 128, (p) => { p.all((x, y) => (y < 2 || x < 2 ? '#c8d0d8' : y > 125 || x > 125 ? '#5c6474' : grit(inks('#8c94a0', '#98a0ac', '#808894'), x * 0.2, y, 7))); for (let j = 0; j < 9; j++) for (const x of [16, 68]) { p.rect(x, 22 + j * 10, 42, 5, '#383c4c'); p.rect(x, 27 + j * 10, 42, 1, '#c0c8d4'); } });
  art.oven = easel(64, 128, (p) => { p.all((x, y) => grit(inks('#5c2c28', '#6c3430', '#4c2428'), x, y, 7)); for (const y of [18, 50, 82]) { p.rect(0, y - 3, 64, 13, '#a83818'); p.rect(0, y, 64, 7, '#f87828'); p.rect(0, y + 2, 64, 3, '#f8e078'); } });
  // The belt that runs sideways, its arrows pointing the way it goes: one set of pictures for each way
  const night = inks('#26262e', '#2e2e38', '#1e1e26'), arrow = [ink('#f0b030'), ink('#a87818')];
  art.cross = [1, -1].flatMap((way) => Array.from({ length: FRAMES }, (_, n) => skin(256, 64, (x, y) => { const v = (((x - way * (n * 8 - Math.abs(y - 32))) % 64) + 64) % 64; return v < 9 && y > 9 && y < 55 ? arrow[v < 7 ? 0 : 1] : v % 16 < 1 ? night[2] : y % 32 < 1 ? night[2] : night[v % 16 < 3 ? 1 : 0]; })));
  // The back wall where the trucks pull up
  art.dock = easel(256, 128, (p) => {
    p.all((x, y) => (y < 26 ? '#2c5cb8' : x < 6 || x > 249 || Math.abs(x - 128) < 7 ? '#f8c820' : '#38384a')); p.words('SHIPPING', 128, 7, 2, '#f8f8f8');
    for (const x of [6, 135]) { p.rect(x, 26, 115, 9, '#a0a8b4'); p.rect(x, 30, 115, 1, '#5c6474'); p.rect(x + 9, 35, 97, 93, '#e8ecf0'); p.rect(x + 15, 41, 85, 87, '#484c5c');
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if (i + j > (x > 9 ? 2 : 0)) { const a = x + 16 + i * 21, b = 44 + j * 21; p.rect(a, b, 20, 20, '#b8844c'); p.frame(a, b, 20, 20, 1, '#845830'); p.rect(a + 8, b, 4, 20, '#d8b078'); } }
  });
  // The floor: dark red, hosed down, with drains and the odd bit of cheese
  const red = inks('#803c34', '#8a443a', '#74342e'), shiny = ink('#9c5c50');
  art.floor = easel(256, 256, (p) => { p.all((x, y) => (rough(x, y * 0.6, 40) > 0.74 && rough(x, y, 5) > 0.3 ? shiny : grit(red, x, y, 11))); p.rect(118, 118, 22, 22, '#40282c'); for (let k = 0; k < 4; k++) p.rect(121, 121 + k * 5, 16, 2, '#98a0ac'); for (const [x, y] of [[30, 60], [37, 66], [190, 30], [214, 180], [70, 220], [76, 214]]) p.rect(x, y, 4, 2, '#f0b830'); });
  art.lane = skin(64, 64, (x, y) => (rough(x, y, 7) > 0.2 ? ink('#e8b828') : red[0]));
  // Walls: cream panels over a dark red curb
  const cream = inks('#e4d8b8', '#ece2c4', '#dccfac');
  art.wall = easel(256, 256, (p) => { p.all((x, y) => (y > 232 ? '#74342e' : y > 228 ? '#b0a488' : x % 64 < 1 ? '#a89c80' : x % 64 < 3 ? '#f4ecd4' : grit(cream, x, y, 30))); p.rect(0, 70, 256, 7, '#b04038'); p.rect(0, 70, 256, 2, '#e07060'); p.rect(0, 92, 256, 5, '#98a0ac'); p.rect(0, 92, 256, 1, '#dce4ec'); });
  art.ceiling = easel(256, 256, (p) => { p.all((x, y) => (x % 64 < 2 || y % 64 < 2 ? '#a09888' : grit(inks('#c4bca8', '#ccc4b0', '#bcb4a0'), x, y, 20))); for (const x of [32, 160]) { p.rect(x - 6, 66, 76, 60, '#98a0ac'); p.rect(x - 2, 70, 68, 52, '#fffdf0'); } });
  // The people up in the viewing gallery, behind glass (two pictures: they wave)
  art.gallery = [0, 1].map((beat) => easel(512, 128, (p) => {
    p.all((x, y) => (y < 16 ? '#c8bc9c' : y > 112 ? '#685848' : rough(x, y, 30) > 0.5 ? '#e0b878' : '#d8ac6c'));
    for (let k = 0; k < 14; k++) { const n = k * 13 + 5; if (n % 11 !== 4) fan(p, 22 + k * 36 + (n % 7), 104 - (n % 3) * 3, n, (k * 3 + beat * 2) % 5 === 1); }
    for (let x = 0; x < 512; x += 128) { p.rect(x, 0, 6, 128, '#5c6474'); p.rect(x, 0, 2, 128, '#a8b0bc'); for (let j = 0; j < 40; j++) { p.rect(x + 90 - j, 24 + j * 2, 3, 2, '#f0e0b8'); p.rect(x + 98 - j, 24 + j * 2, 1, 2, '#f0e0b8'); } }
    p.rect(0, 108, 512, 6, '#98a0ac'); p.rect(0, 108, 512, 2, '#e0e8f0'); p.rect(0, 0, 512, 6, '#5c6474');
  }));
  // The round signs that hang over everything, each with an arrow at what it's about
  art.signs = {};
  // A wedge of cheese with its holes, and one painted big on the walls
  const slice = (p, x, y, size) => {
    const at = (a, b) => [x + a * size, y + b * size], HOLES = [[0.3, 0.68, 0.1], [0.58, 0.58, 0.075], [0.78, 0.78, 0.11], [0.5, 0.84, 0.06], [0.84, 0.5, 0.05]];
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      const u = i / size, v = j / size, top = 0.42 - u * 0.3 + Math.max(0, u - 0.8) * 1.2, rim = 2.5 / size; // (the top slopes away to the rind)
      if (v > 0.95 || v < top || u > 0.97) continue;
      const face = v > 0.42, edge = v < top + rim * 1.4 || v > 0.95 - rim || u < rim || u > 0.97 - rim || Math.abs(v - 0.42) < rim * 0.7;
      const hole = face && HOLES.find(([a, b, c]) => Math.hypot(u - a, v - b) < c);
      p.dot(Math.round(x + i), Math.round(y + j), edge ? '#a85c10' : hole ? (Math.hypot(u - hole[0] - 0.015, v - hole[1] - 0.02) < hole[2] * 0.78 ? '#c87c14' : '#a86010') : face ? '#f8b828' : '#f8d868');
    }
  };
  art.mural = easel(256, 128, (p) => { p.all((x, y) => (y < 4 || y > 123 || x < 4 || x > 251 ? '#a85c10' : grit(inks('#f0e4c4', '#f4eacc', '#ece0bc'), x, y, 20))); slice(p, 14, 18, 92); p.words('DIET BEEF', 180, 22, 2, '#2c58b8'); p.words('CHEESE', 180, 44, 3, '#a03020'); p.words('FACTORY', 180, 72, 3, '#a03020'); p.rect(120, 102, 120, 3, '#f0a028'); });
  for (const words of ['STEP 1/FRESH CHEESE', 'STEP 2/PRESS + SLICE', 'STEP 3/HEAT TUNNEL', 'STEP 4/BOX IT UP', 'STEP 5/SHIP IT', 'CHECK/WEIGHER', 'MIND/THE GAP', 'BLUE OCTOPUS/VACUUM SEALER', 'SORTING', 'AGING/ROOM', 'CURD/VATS', 'BIG/DROP'])
    art.signs[words] = easel(256, 256, (p) => {
      p.disc(128, 128, 126, '#a8a498'); p.disc(128, 126, 123, '#f8f6ee'); p.disc(128, 126, 112, '#282830'); p.disc(128, 126, 108, '#f8f6ee');
      const lines = words.split('/'), sizes = lines.map((l) => Math.min(6, Math.floor(196 / (l.length * 6)))), tall = sizes.reduce((a, s) => a + s * 7 + 14, -14);
      let y = 110 - tall / 2; lines.forEach((l, n) => { p.words(l, 128, Math.round(y), sizes[n], '#202028'); y += sizes[n] * 7 + 14; });
      for (let j = 0; j < 44; j++) { const w = 34 * (1 - j / 44), cut = j < 15 ? 34 * (1 - j / 15) : 0; for (let i = -Math.ceil(w); i <= w; i++) if (Math.abs(i) >= cut * 0.95) p.dot(128 + i, 172 + j, Math.abs(Math.abs(i) - w) < 3 || j < 2 ? '#282830' : '#f0a028'); }
    });
  const screen = (text, color, more) => easel(256, 64, (p) => { p.all((x, y) => ((x >> 1) + (y >> 1) & 1 ? '#180c14' : '#20101a')); p.frame(0, 0, 256, 64, 5, '#707888'); p.words(text, 128, 18, text.length > 9 ? 3 : 4, color); more?.(p); });
  art.scale = [screen('STEP ON UP', '#f8b020'), screen('PERFECT!', '#58f090'), screen('TOO BEEFY!', '#f84838')]; // what the check weigher thinks
  art.order = [screen('CHEDDAR', '#f8b020', (p) => { slice(p, 10, 14, 34); slice(p, 212, 14, 34); })]; // what's being made today
  art.monitor = easel(64, 64, (p) => { p.all(() => '#383c4c'); p.rect(5, 5, 54, 46, '#1c4c88'); for (let k = 0; k < 6; k++) p.rect(9 + k * 8, 46 - (k * 5 % 23) - 6, 5, (k * 5 % 23) + 6, k % 3 ? '#78d0f8' : '#f8c030'); p.rect(9, 9, 30, 3, '#d0f0f8'); });
  art.banner = easel(512, 64, (p) => { p.all((x, y) => ((x >> 4) + (y >> 4) & 1 ? '#f8f0e8' : '#282430')); p.rect(76, 0, 360, 64, '#180c1c'); p.rect(80, 4, 352, 56, '#f0b028'); for (const [x, y, r] of [[92, 14, 7], [416, 48, 8], [420, 14, 5], [92, 50, 6], [300, 52, 5], [190, 12, 4]]) p.disc(x, y, r, '#c88818'); p.words('DIET BEEF CHEESE FACTORY', 256, 25, 2, '#601818'); });
  art.line = skin(256, 32, (x, y) => ((x >> 4) + (y >> 4) & 1 ? ink('#f8f0e8') : ink('#282430')));
  art.curds = skin(128, 128, (x, y) => { const v = rough(x, y, 6); return v > 0.62 ? ink('#f8e8b0') : v > 0.4 ? ink('#f0d488') : ink('#dcb860'); });
  art.carton = easel(64, 64, (p) => { p.all((x, y) => grit(inks('#b8844c', '#c08c54', '#ac7844'), x, y, 9)); p.frame(0, 0, 64, 64, 2, '#845830'); p.rect(27, 0, 10, 64, '#d0a468'); });
  return art;
};

const CHEESE = '#f4b428', HOLE = '#c07c14', WAX = '#c83828', CARD = '#b8844c', TAPE = '#e0bc88', STEEL = '#a0a8b4', DARK = '#5c6474';
const BLOCK = [37, 31, 23]; // a block of cheese: half its length, width and height
// Where workers set blocks down and where others take them off again: from and to = how far along (in points), m = how far
// right of the middle, late = seconds into their turn they are when the race starts. (The worker stands on the same side as the block)
const LINES = () => { const { at } = course; return [
  { from: at.start + 78, to: at.start + 156, m: 70, late: 0, kind: 'wheel' }, { from: at.start + 180, to: at.start + 254, m: -70, late: 1.7, kind: 'wheel' },
  { from: at.low + 2, to: at.low + 58, m: -70, late: 0.8, kind: 'open' }, { from: at.low + 70, to: at.low + 122, m: 70, late: 2.9, kind: 'box' },
]; };
const PRESSES = () => [0, 1, 2].map((n) => ({ at: course.at.press + 18 + n * 29, m: n % 2 ? -64 : 64, late: n * 0.5 + (n > 1 ? 0.22 : 0) }));
// The slicer: a round blade that goes from the cheese on a little belt alongside, across the road and back
const SLICERS = () => [{ at: course.at.press + 120, late: 0 }];
const SLICE = { every: 6.6, hurry: 1.15, r: 50, up: 46, from: -205, to: 74 }, ASIDE = 202;
// The belt that runs sideways: from and to, how hard it pushes (next to how fast a kart's going, so it's as hard at any speed), and the boxes that come down
// on it: where, how far apart in time, how fast they ride. It has no rails: off its end is a big shipping box
const CROSS = () => ({ from: course.at.ship + 10, to: course.at.ship + 68 }), PUSH = 0.22;
const DROPS = { at: [16, 43], every: 3.7, fall: 0.5, speed: 100, side: 102, edge: 150 };
const OCTOPUS = { x: 4420, y: 2020, z: 470 }, VATS = [[1500, 1350], [2420, 1350]], TOWER = { x: 1450, y: 3500 };
// The other belts, just for cheese: from, to, and how fast
const OTHERS = [
  [[3060, 700, 1090], [3060, 4500, 1090], 90], [[420, 820, 360], [4800, 820, 360], 110], [[3900, 1500, 300], [3900, 2780, 300], 80], [[4980, 1560, 250], [4980, 2700, 250], -80],
  [[2200, 3480, 430], [3330, 3480, 430], 90], [[3760, 3560, 330], [5700, 3560, 330], -100], [[5660, 760, 330], [5660, 4300, 330], 120], [[820, 2420, 300], [3260, 2420, 470], 90], [[2000, 4180, 420], [5600, 4180, 420], 110],
  [[3900, 2780, 960], [5740, 2200, 960], 100], [[4700, 700, 930], [4150, 3000, 930], -90],
  [[4290, 1100 + ASIDE, 556], [3790, 1100 + ASIDE, 556], 60, 'slice'], // (past the slicers: wheels go in, blocks come out)
];

// A wedge of cheese lying down, with holes in its two cut sides and a rind around the back
const slab = (at, [long, wide, high], yaw) => {
  const [f, s] = facing(yaw), spot = (a, m, up) => [at[0] + f[0] * a + s[0] * m, at[1] + f[1] * a + s[1] * m, at[2] + up], lean = Math.atan2(wide, long * 2);
  return [wedge(at, [long, wide, high], skinOf(CHEESE), yaw), block(spot(-long, 0, 0), [long * 0.06, wide * 1.02, high * 1.02], skinOf(WAX), yaw),
    ...[-1, 1].flatMap((m) => [[-0.55, 0.25, 0.3], [0.05, -0.3, 0.34], [-0.2, 0.55, 0.2]].map(([a, up, r]) => ball(spot(a * long, m * wide * (1 - a) / 2, up * high), [r * high, high * 0.06, r * high], skinOf(HOLE), yaw - m * lean)))];
};

// ---- Building the factory ----
const buildFactory = (t) => {
  const art = paintAll(), w = builder(), random = randomFrom(41), { path, N, course: { at } } = t, point = (k) => path[((k % N) + N) % N];
  const on = (k, m, up = 0) => { const p = point(Math.floor(k)), more = (k - Math.floor(k)) * STEP, c = Math.cos(p.angle), s = Math.sin(p.angle); return [p.x + c * more - s * m, p.y + s * more + c * m, p.z + up]; };
  const steel = skinOf(STEEL), dark = skinOf(DARK), yellow = skinOf(CHEESE), black = skinOf('#383848'), redBin = skinOf('#d83028'), whiteBin = skinOf('#ece8e0'), blueBin = skinOf('#2c58b8'), warn = skinOf('#f8c820');
  const cross = CROSS(), open = (k) => k > cross.from && k < cross.to;
  t.onRoad = (x, y, over, z) => Math.abs(t.offTrack(x, y, z)) < HALF + 24;
  path.forEach((p, k) => { p.room = open(k) ? [HALF + 90, HALF + 90] : [HALF, HALF]; });
  t.jumps = [...course.jumps.map((j) => ({ ...j, pad: j.lip - PAD })), { lip: at.drop, land: at.drop + 80, pad: at.drop - PAD, safe: true }]; // (safe: there's a belt under all of the big drop)
  t.edges = { ...cross, wide: RAIL + 2 }; // (nothing to hold you in)
  const strip = (from, to, lines, skins) => { // (as in rodeo.js)
    const cuts = new Set([to]);
    for (let k = from; k < to; k++) { if ((k - from) % 4 === 0 || point(k).lip || point(k - 1).lip || point(k).lands) cuts.add(k); }
    const list = [...cuts].sort((a, b) => a - b), rib = (k) => lines(k).map(([m, up]) => on(k, m, up));
    let was = rib(from);
    for (let n = 1; n < list.length; n++) {
      const now = rib(list[n]), v1 = list[n - 1] * STEP, v2 = list[n] * STEP;
      skins.forEach((s, j) => { if (s) { const { art: a, across: [u1, u2], turned, ...more } = s; w.quad(was[j], now[j], now[j + 1], was[j + 1], a, turned ? [[u1, v1], [u1, v2], [u2, v2], [u2, v1]] : [[v1, u1], [v2, u1], [v2, u2], [v1, u2]], more); } });
      was = now;
    }
  };
  // ---- The road ----
  const conveyor = (from, to, top, trim = art.rail) => strip(from, to, () => [[-RAIL, -DEEP], [-RAIL, 20], [-HALF, 20], [-HALF, 0], [HALF, 0], [HALF, 20], [RAIL, 20], [RAIL, -DEEP], [-RAIL, -DEEP]],
    [{ art: art.side, across: [63, 0] }, { art: art.railTop, across: [0, 15] }, { art: trim, across: [0, 27] }, { art: top, across: [0, 255], turned: true }, { art: trim, across: [27, 0] }, { art: art.railTop, across: [0, 15] }, { art: art.side, across: [0, 63] }, { art: art.belly, across: [0, 244], turned: true, light: 6 }]);
  const end = (k, face, a = -1) => { const p = on(k, a * face * RAIL), q = on(k, -a * face * RAIL); w.wall([p[0], p[1]], [q[0], q[1]], p[2] - DEEP, p[2], art.stripes); w.shape([tube(on(k, -HALF, -14), on(k, HALF, -14), 15, steel)]); }; // where a belt stops in mid-air: its last roller
  const [{ lip, land, pad }] = t.jumps, beds = [[0, pad, art.blue], [pad, lip, art.pads], [land, at.press, art.blue], [at.press, at.press + 148, art.mesh], [at.press + 148, at.drop - PAD, art.rollers], [at.drop - PAD, at.drop, art.pads], [at.drop + 1, at.low, art.blue], [at.low, cross.from, art.rollers], [cross.to, at.spiral, art.mesh], [at.spiral, at.top, art.climb], [at.top, N, art.blue]];
  strip(cross.from, cross.to, () => [[-RAIL, -DEEP], [-RAIL, 0], [RAIL, 0], [RAIL, -DEEP], [-RAIL, -DEEP]], [{ art: art.side, across: [63, 0] }, { art: art.cross[0], across: [0, 255], turned: true }, { art: art.side, across: [0, 63] }, { art: art.belly, across: [0, 244], turned: true, light: 6 }]);
  for (const [from, to, top] of beds) conveyor(from, to, top[0], top === art.pads ? art.stripes : art.rail);
  end(lip, 1, 1); end(land, 1); end(at.drop, 1, 1); end(at.drop + 1, 1);
  // What holds it up. (Not through another belt further down)
  const freight = [cross.from, cross.to].map((k) => point(k)), inFreight = (x, y, r) => x > freight[1].x - r && x < freight[0].x + r && Math.abs(y - freight[0].y) < 440 + r; // (where the big shipping boxes are)
  const clearBelow = (x, y, z) => !(inFreight(x, y, 10) && Math.abs(y - freight[0].y) > RAIL) && path.every((p) => p.z > z - 90 || Math.hypot(p.x - x, p.y - y) > RAIL + 30);
  const leg = (x, y, z, thick = 8) => { if (clearBelow(x, y, z)) w.shape([block([x, y, z / 2], [thick, thick, z / 2], steel), block([x, y, 5], [thick * 2.2, thick * 2.2, 5], dark)]); };
  for (let k = 8; k < N; k += 32) { if (k > lip - 3 && k < land + 3) continue; const p = point(k); for (const m of [-1, 1]) { const [x, y] = on(k, m * (RAIL - 12)); leg(x, y, p.z - DEEP); } w.shape([tube(on(k, -RAIL + 12, -DEEP - 50), on(k, RAIL - 12, -DEEP - 50), 5, dark)]); }
  // The start: a banner between two posts, and the line
  { const a = on(0, -RAIL - 8), b = on(0, RAIL + 8), z = a[2]; w.wall(a, b, z + 150, z + 210, art.banner, { wide: 512, high: 63.9 }); w.wall(b, a, z + 150, z + 210, art.banner, { wide: 512, high: 63.9 }); w.shape([a, b].map(([x, y]) => block([x, y, z + 88], [6, 6, 134], steel)));
    const c = [on(-2, -HALF, 0.8), on(2, -HALF, 0.8), on(2, HALF, 0.8), on(-2, HALF, 0.8)]; w.quad(...c, art.line, [[0, 31], [0, 0], [255, 0], [255, 31]]); }

  // ---- The room ----
  const { x1, x2, y1, y2, high } = ROOM, BIG = 510;
  for (let y = y1; y < y2; y += BIG) for (let x = x1; x < x2; x += BIG) {
    const a = Math.min(x2, x + BIG), b = Math.min(y2, y + BIG), c = [[x, y], [a, y], [a, b], [x, b]];
    w.quad(...c.map(([i, j]) => [i, j, 0]), art.floor, c);
    w.quad(...c.map(([i, j]) => [i, j, high]).reverse(), art.ceiling, c.map(([i, j]) => [i * 0.6, j * 0.6]).reverse());
  }
  const sides = [[[x1, y1], [x2, y1]], [[x2, y1], [x2, y2]], [[x2, y2], [x1, y2]], [[x1, y2], [x1, y1]]];
  sides.forEach(([a, b], n) => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]), spot = (d, out = 0) => { const c = (b[0] - a[0]) / long, s = (b[1] - a[1]) / long; return [a[0] + c * d - s * out, a[1] + s * d + c * out]; };
    for (let d = 0; d < long; d += 640) w.wall(spot(d), spot(Math.min(long, d + 640)), 0, high, art.wall, { from: d * 0.35, wide: Math.min(640, long - d) * 0.35, high: 256 });
    const wide = n % 2 ? 2400 : 3300, from = (long - wide) / 2; // everyone on the tour, looking down
    w.wall(spot(from, 6), spot(from + wide, 6), 830, 1190, art.gallery[0], { wide: wide / 360 * 128, high: 127.9 });
    if (n % 2 === 0) for (const d of [from / 2, long - from / 2]) { const half = Math.min(440, from / 2 - 40); w.wall(spot(d - half, 5), spot(d + half, 5), 620, 620 + half, art.mural, { wide: 255.9, high: 127.9 }); }
    if (n === 3) w.wall(spot(430, 5), spot(1330, 5), 0, 450, art.dock, { wide: 255.9, high: 127.9 });
    w.shape([block([...spot(long / 2, 14), 818], [(n % 2 ? 14 : wide / 2), (n % 2 ? wide / 2 : 14), 12], steel)]);
  });
  // Yellow lines on the floor, girders and pipes under the ceiling
  for (const [a, b, c, d] of [[900, 2120, 3200, 2150], [3760, 2860, 4900, 2890], [2150, 3980, 3200, 4010]]) w.quad([a, b, 1], [c, b, 1], [c, d, 1], [a, d, 1], art.lane, [[0, 0], [c - a, 0], [c - a, d - b], [0, d - b]]);
  for (let y = y1 + 320; y < y2; y += 640) w.shape([block([(x1 + x2) / 2, y, 1330], [(x2 - x1) / 2, 13, 26], skinOf('#a8b8c8')), block([(x1 + x2) / 2, y, 1300], [(x2 - x1) / 2, 24, 4], skinOf('#c0ccd8'))]);
  for (const [y, z, r, c] of [[960, 1250, 15, '#c03830'], [1010, 1268, 11, '#c8d0d8'], [1900, 1255, 20, '#c8d0d8'], [2560, 1270, 13, '#c03830'], [2620, 1262, 16, '#c8d0d8'], [4060, 1262, 18, '#c8d0d8']]) w.shape([tube([x1, y, z], [x2, y, z], r, skinOf(c))]);
  for (const [x, c] of [[1200, '#c8d0d8'], [2760, '#70808c'], [4060, '#c8d0d8'], [5500, '#70808c']]) w.shape([tube([x, y1, 1290], [x, y2, 1290], 14, skinOf(c))]);

  // ---- The signs ----
  const overhead = (x, y, z) => path.reduce((low, p) => (p.z - DEEP > z && Math.hypot(p.x - x, p.y - y) < RAIL + 12 ? Math.min(low, p.z - DEEP) : low), high); // the ceiling, or the underside of a belt
  const sign = (words, [x, y, z], yaw, size = 92) => { // hung from the ceiling, seen from both sides. yaw = the way you drive toward it
    const c = -Math.sin(yaw) * size, s = Math.cos(yaw) * size, a = [x - c, y - s], b = [x + c, y + s];
    w.wall(a, b, z - size, z + size, art.signs[words], { wide: 255.9, high: 255.9 }); w.wall(b, a, z - size, z + size, art.signs[words], { wide: 255.9, high: 255.9 });
    w.shape([-0.5, 0.5].map((m) => tube([x + c * m, y + s * m, z + size * 0.82], [x + c * m, y + s * m, overhead(x + c * m, y + s * m, z + size * 0.82)], 2.5, black)));
  };
  const over = (words, k, up = 285, m = 0) => sign(words, on(k, m, up), point(k).angle);
  over('STEP 1/FRESH CHEESE', 34, 300); over('CHECK/WEIGHER', at.leap - 84); over('MIND/THE GAP', at.leap - 4, 270); over('STEP 2/PRESS + SLICE', at.press + 2, 330); over('BIG/DROP', at.drop - 14, 285); over('STEP 3/HEAT TUNNEL', at.under + 46, 310); over('STEP 4/BOX IT UP', at.low - 4, 310); over('STEP 5/SHIP IT', cross.from - 8, 325);
  sign('BLUE OCTOPUS/VACUUM SEALER', [OCTOPUS.x, OCTOPUS.y, 1060], Math.PI / 2, 120); sign('CURD/VATS', [1960, 1350, 760], Math.PI, 110); sign('SORTING', [2760, 3480, 690], 0, 80); sign('AGING/ROOM', [4460, 3560, 700], 0, 100);

  // ---- Machines on the road ----
  const box = (k1, k2, m1, m2, low, top, picture, more) => strip(k1, k2, () => [[m1, low], [m1, top], [m2, top], [m2, low]], [{ art: picture, across: [127, 0], ...more }, { art: art.steel, across: [0, 127] }, { art: picture, across: [0, 127], ...more }]);
  { // the heat shrink tunnel: you drive right through it, past the glowing coils
    const k1 = at.under + 50, k2 = at.under + 96;
    strip(k1, k2, () => [[-184, -70], [-184, 196], [184, 196], [184, -70]], [{ art: art.grille, across: [255, 0] }, { art: art.steel, across: [0, 255] }, { art: art.grille, across: [0, 255] }]);
    strip(k1, k2, () => [[148, 20], [148, 172], [-148, 172], [-148, 20]], [{ art: art.oven, across: [110, 0] }, { art: art.oven, across: [0, 127], light: 6 }, { art: art.oven, across: [0, 110] }]);
    for (const [k, way] of [[k1, 1], [k2, -1]]) { const face = (m1, m2, z1, z2) => { const a = on(k, m1 * way), b = on(k, m2 * way), z = a[2]; w.wall(a, b, z + z1, z + z2, art.steel); }; face(-184, -138, -70, 196); face(138, 184, -70, 196); face(-138, 138, 148, 196); const [a, b] = [on(k - way * 0.3, -138 * way), on(k - way * 0.3, 138 * way)]; w.wall(a, b, a[2] + 148, a[2] + 166, art.stripes); }
  }
  for (const { at: k } of PRESSES()) { // the presses' frames. (Their plates are in "stage")
    const { angle } = point(k);
    for (const d of [-9, 9]) { for (const m of [-160, 160]) w.shape([block(on(k + d, m, 130), [9, 9, 196], steel, angle)]); w.shape([block(on(k + d, 0, 316), [11, 170, 14], steel, angle)]); }
    w.shape([block(on(k, 0, 352), [92, 176, 26], skinOf('#7888a0'), angle), block(on(k, 0, 322), [96, 180, 5], warn, angle)]);
    for (const m of [-64, 64]) w.shape([tube(on(k, m, 372), on(k, m, 440), 26, steel), tube(on(k, m, 440), on(k, m, 452), 32, dark)]);
  }
  for (const { at: k } of SLICERS()) { // the slicers' frames, and the slots their blades run along. (The blades are in "stage")
    const { angle } = point(k);
    for (const m of [-292, 164]) w.shape([block(on(k, m, 110), [10, 10, 220], steel, angle)]);
    w.shape([block(on(k, -64, 320), [15, 240, 15], skinOf('#2c5cb8'), angle), block(on(k, -64, 300), [6, 226, 6], dark, angle)]);
    for (const [d, wide, color] of [[0, 1.5, '#f8c820'], [0, 0.7, '#282430']]) { const up = wide > 1 ? 0.8 : 1.4, flat = skin(8, 8, () => ink(color)); w.quad(on(k - wide + d, -HALF, up), on(k + wide + d, -HALF, up), on(k + wide + d, HALF, up), on(k - wide + d, HALF, up), flat, [[0, 0], [7, 0], [7, 7], [0, 7]]); }
  }
  { // the sideways belt: what the boxes come out of, posts where the rails stop, and the big boxes they end up in
    const { from, to } = cross, middle = (from + to) / 2, long = (to - from) * STEP / 2, { angle, z } = point(Math.round(middle)), card = skinOf('#a87440');
    for (const k of [from, to]) for (const m of [-1, 1]) w.shape([block(on(k, m * (RAIL + 2), 20), [9, 9, 40], warn, angle), block(on(k, m * (RAIL + 2), 34), [9.5, 9.5, 7], black, angle)]);
    for (const m of [-1, 1]) {
      w.shape([block(on(middle, m * DROPS.side, 234), [long, 12, 8], steel, angle), ...[from, to].map((k) => block(on(k, m * (RAIL + 22), 100), [8, 8, 142], steel, angle)), ...[from, to].map((k) => block(on(k, m * (RAIL - 4), 234), [8, 36, 7], steel, angle))]);
      for (const d of DROPS.at) w.shape([block(on(from + d, m * DROPS.side, 206), [46, 40, 20], skinOf('#2c5cb8'), angle), block(on(from + d, m * DROPS.side, 185), [48, 42, 3], warn, angle)]);
      for (const half of [-1, 1]) { // two big boxes on each side, full of little ones
        const a = half * long * 0.5, b = m * (RAIL + 150), size = [long * 0.47, 132], top = z - 22, c = on(middle, b), [f] = facing(angle), side = [-Math.sin(angle), Math.cos(angle)], spot = (i, j, up) => [c[0] + f[0] * (a + i * size[0]) + side[0] * j * size[1], c[1] + f[1] * (a + i * size[0]) + side[1] * j * size[1], up];
        const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
        ring.forEach(([i, j], n) => { const [i2, j2] = ring[(n + 1) % 4], p = spot(i, j, 0), q = spot(i2, j2, 0); w.wall(q, p, 0, top, art.carton, { wide: 63.9, high: 63.9 }); w.wall(p, q, 0, top, art.carton, { wide: 63.9, high: 63.9 });
          const o = (v, u) => (v === u ? v * 1.14 : v), rise = j === j2 && j === -m ? -34 : 30, flap = [spot(i, j, top), spot(i2, j2, top), spot(o(i2, i), o(j2, j), top + rise), spot(o(i, i2), o(j, j2), top + rise)]; // (the one by the belt hangs down)
          w.quad(...flap, art.carton, [[0, 0], [63, 0], [63, 20], [0, 20]], { two: true }); });
        w.quad(...ring.map(([i, j]) => spot(i, j, top - 58)), art.carton, [[0, 0], [63, 0], [63, 63], [0, 63]], { two: true });
        for (let n = 0; n < 7; n++) { const q = spot(-0.68 + (n % 4) * 0.45, n > 3 ? 0.45 : -0.4, top - 36 + (n * 5 % 3) * 9); w.shape([block(q, [34, 28, 21], skinOf(n % 3 ? '#b8844c' : '#c89458'), angle + n * 0.8)]); }
        w.shape([block(spot(0, 0, 4), [size[0], size[1], 4], card, angle)]);
      }
    }
  }
  { // the check weigher: a plate in the road, and a screen over the far end of it
    const k = at.leap - 66, c = [on(k - 5, -HALF, 1), on(k + 5, -HALF, 1), on(k + 5, HALF, 1), on(k - 5, HALF, 1)];
    w.quad(...c, art.steel, [[0, 0], [80, 0], [80, 255], [0, 255]].map(([a, b]) => [b, a]));
    const a = on(k + 16, -128), b = on(k + 16, 128), z = a[2]; w.wall(a, b, z + 128, z + 184, art.scale[0], { wide: 255.9, high: 63.9 }); w.wall(b, a, z + 128, z + 184, art.steel); w.shape([-148, 148].map((m) => block(on(k + 16, m, 74), [7, 7, 120], steel)));
    t.scales = k;
  }
  // Screens with what's being made today, on the way around
  for (const k of [120]) { const a = on(k, -166), b = on(k, 166), z = a[2]; w.wall(a, b, z + 215, z + 290, art.order[0], { wide: 255.9, high: 63.9 }); w.wall(b, a, z + 215, z + 290, art.steel); w.shape([-166, 166].map((m) => block(on(k, m, 130), [6, 6, 176], dark))); }

  // ---- Where the workers stand ----
  t.crew = [];
  const deck = (k, side, { stack = 0, pile = 70, kind = 'box' } = {}) => { // a steel platform beside the road, and a pallet of cheese on it
    const { angle, z } = point(k), low = z - 272, c = on(k, side * 250), [fx, fy] = facing(angle)[0];
    w.shape([block([c[0], c[1], low - 9], [190, 108, 9], dark, angle)]);
    const edge = (a, m, up) => { const p = on(k, side * (m + 14)); return [p[0] + fx * a, p[1] + fy * a, low + up]; };
    for (const a of [-180, 180]) for (const m of [140, 334]) { const [x, y] = edge(a, m, 0); leg(x, y, low - 18, 7); }
    for (const up of [90, 170]) w.shape([tube(edge(-186, 338, up), edge(186, 338, up), 4, warn), tube(edge(-186, 150, up), edge(-186, 338, up), 4, warn), tube(edge(186, 150, up), edge(186, 338, up), 4, warn)]);
    for (const a of [-186, 0, 186]) w.shape([tube(edge(a, 338, 0), edge(a, 338, 170), 4, warn)]);
    if (stack) { w.shape([block(edge(pile + 50, 270, 8), [66, 56, 8], skinOf('#b08850'), angle)]); for (let j = 0; j < stack; j++) for (const d of [-31, 31]) w.shape([kind === 'wheel' ? tube(edge(pile + 50, 270 + d * 0.9, 17 + j * 46), edge(pile + 50, 270 + d * 0.9, 61 + j * 46), 31, j % 2 ? skinOf(WAX) : yellow) : block(edge(pile + 50, 270 + d * 0.9, 40 + j * 46), [BLOCK[0] + 8, 26, 22], kind === 'open' ? yellow : skinOf(CARD), angle)]); }
    return { k, side, angle, base: [c[0], c[1], low] };
  };
  t.lines = LINES().map((l, n) => ({ ...l, n, giver: deck(l.from, Math.sign(l.m), { stack: 4, kind: l.kind }), taker: deck(l.to, Math.sign(l.m), { stack: 2, kind: l.kind === 'open' ? 'box' : l.kind }) }));

  // ---- Everything in the background ----
  for (const [[ax, ay, az], [bx, by, bz]] of OTHERS) { // belts for cheese only
    const long = Math.hypot(bx - ax, by - ay), c = (bx - ax) / long, s = (by - ay) / long, rib = (d, lines) => lines.map(([m, up]) => [ax + c * d - s * m, ay + s * d + c * m, az + (bz - az) * d / long + up]);
    const lines = [[-60, -30], [-60, 10], [-50, 10], [-50, 0], [50, 0], [50, 10], [60, 10], [60, -30], [-60, -30]], pics = [[art.side, 63, 0], [art.railTop, 0, 15], [art.rail, 0, 12], [art.blue[0], 0, 127, 1], [art.rail, 12, 0], [art.railTop, 0, 15], [art.side, 0, 63], [art.belly, 0, 120, 1]];
    for (let d = 0; d < long; d += 320) { const e = Math.min(long, d + 320), p = rib(d, lines), q = rib(e, lines); pics.forEach(([a, u1, u2, turned], j) => w.quad(p[j], q[j], q[j + 1], p[j + 1], a, turned ? [[u1, d], [u1, e], [u2, e], [u2, d]] : [[d, u1], [e, u1], [e, u2], [d, u2]])); }
    if (az > 800) for (let d = 160; d < long; d += 480) for (const [x, y, z] of rib(d, [[-60, 0], [60, 0]])) w.shape([tube([x, y, z], [x, y, high], 4, steel)]); // (the high ones hang)
    else for (let d = 130; d < long; d += 400) for (const [x, y, z] of rib(d, [[-50, -30], [50, -30]])) leg(x, y, z, 6);
  }
  const free = (x, y, r, z = 999) => path.every((p) => Math.hypot(p.x - x, p.y - y) > RAIL + r || p.z > z + 110);
  for (const [x, y] of VATS) { // milk turning into cheese
    w.shape([tube([x, y, 0], [x, y, 60], 300, dark), tube([x, y, 50], [x, y, 400], 352, steel), tube([x, y, 392], [x, y, 412], 364, skinOf('#d0d8e0')), tube([x, y, 200], [x, y, 226], 357, skinOf('#2c5cb8'))]);
    for (let n = 0; n < 20; n++) { const [a, b] = [n, n + 1].map((v) => v / 20 * TAU), [p, q] = [a, b].map((v) => [x + Math.cos(v) * 336, y + Math.sin(v) * 336, 414]); w.quad([x, y, 414], p, q, [x, y, 414], art.curds, [[336, 336], [336 + Math.cos(a) * 336, 336 + Math.sin(a) * 336], [336 + Math.cos(b) * 336, 336 + Math.sin(b) * 336], [336, 336]]); }
    w.shape([block([x, y, 560], [380, 20, 18], skinOf('#a8b8c8')), block([x - 380, y, 290], [16, 20, 290], steel), block([x + 380, y, 290], [16, 20, 290], steel), tube([x, y, 578], [x, y, 660], 44, skinOf('#2c5cb8'))]);
    w.shape([tube([x + 150, y1, 900], [x + 150, y - 190, 900], 20, steel), tube([x + 150, y - 190, 912], [x + 150, y - 190, 520], 20, steel)]); // milk coming in
  }
  { const { x, y, z } = OCTOPUS; w.shape([tube([x, y, 0], [x, y, z - 60], 190, dark, 150), tube([x, y, z - 62], [x, y, z - 36], 345, steel), tube([x, y, z - 36], [x, y, z - 28], 320, skinOf('#d0d8e0'))]); }
  { const { x, y } = TOWER; w.shape([tube([x, y, 0], [x, y, 1050], 78, steel), tube([x, y, 1050], [x, y, 1080], 110, skinOf('#2c5cb8')), tube([x, y, 0], [x, y, 30], 130, dark), ...[200, 420, 640, 860].map((z) => tube([x, y, z], [x, y, z + 14], 84, skinOf('#2c5cb8')))]); // the spiral's middle, with an arm out to the belt here and there
    for (let k = at.spiral + 12; k < at.top - 4; k += 22) { const p = point(k), a = on(k, HALF, -DEEP + 8); w.shape([tube([x + (a[0] - x) * 0.3, y + (a[1] - y) * 0.3, p.z - DEEP + 8], a, 8, dark)]); } }
  const cabinet = (x, y, a, b, tall, picture, lamp) => { const c = [[x - a, y - b], [x + a, y - b], [x + a, y + b], [x - a, y + b]]; for (let n = 0; n < 4; n++) w.wall(c[(n + 1) % 4], c[n], 0, tall, picture, { wide: n % 2 ? b * 2 : a * 2, high: 127.9 * Math.max(1, Math.round(tall / 160)) }); w.quad(...c.map((p) => [...p, tall]), art.steel, c); if (lamp) w.shape([tube([x + a * 0.7, y, tall], [x + a * 0.7, y, tall + 50], 7, dark), tube([x + a * 0.7, y, tall + 50], [x + a * 0.7, y, tall + 70], 12, skinOf('#38c860')), tube([x + a * 0.7, y, tall + 70], [x + a * 0.7, y, tall + 90], 12, skinOf('#f8c820')), tube([x + a * 0.7, y, tall + 90], [x + a * 0.7, y, tall + 110], 12, skinOf('#e03828'))]); };
  for (const [x, y, a, b, tall, lamp] of [[2760, 3480, 130, 110, 590, 1], [4980, 2150, 90, 110, 400, 1], [4300, 820, 160, 90, 500, 1]]) cabinet(x, y, a, b, tall, art.grille, lamp);
  // Racks of cheese wheels, getting old in peace
  const rack = (x, y, a, b, tall) => {
    w.shape([[-a, -b], [a, -b], [a, b], [-a, b]].map(([i, j]) => block([x + i, y + j, tall / 2], [7, 7, tall / 2], dark)));
    for (let z = 40, j = 0; z < tall; z += 112, j++) {
      w.shape([block([x, y, z], [a + 8, b + 8, 6], skinOf('#b08850'))]);
      if (z < tall - 60) for (let i = -a + 52, n = 0; i <= a - 46; i += 100, n++) { const c = (n + j * 2) % 4; if (c === 3) w.shape(slab([x + i, y, z + 36], [46, 38, 30], n * 2 + j)); else w.shape([tube([x + i, y, z + 6], [x + i, y, z + 64], 46, skinOf(c === 1 ? WAX : c === 2 ? '#e09020' : CHEESE))]); }
    }
  };
  for (const [x, y, a, b, tall] of [[2000, 2420, 250, 58, 600], [1120, 2420, 170, 58, 490], [3900, 2450, 90, 58, 380], [4700, 4180, 300, 58, 600], [2100, 820, 260, 58, 600], [4460, 3560, 260, 58, 600], [5200, 3560, 120, 58, 490]]) rack(x, y, a, b, tall);
  // Bins of cheese, pallets of boxes, and screens
  const bin = (x, y, color, up = 0, full = true) => { const c = skinOf(color); w.shape([block([x, y, up + 26], [52, 38, 26], c), block([x, y, up + 53], [58, 44, 4], c)]); if (full) for (let n = 0; n < 4; n++) w.shape([block([x - 26 + n * 17, y + (n % 2 ? 12 : -12), up + 62], [13, 15, 11], yellow, n * 0.7)]); };
  const pallet = (x, y, high2, cheese) => { w.shape([block([x, y, 9], [96, 80, 9], skinOf('#b08850'))]); for (let j = 0; j < high2; j++) for (const [a, b] of [[-46, -38], [46, -38], [-46, 38], [46, 38]]) if (cheese) w.shape(high2 > 2 ? [tube([x + a, y + b, 18 + j * 50], [x + a, y + b, 66 + j * 50], 37, skinOf((j + (a > 0 ? 1 : 0)) % 2 ? WAX : '#e89c20')), ...(j === high2 - 1 ? [tube([x + a, y + b, 66 + j * 50], [x + a, y + b, 68 + j * 50], 31, yellow)] : [])] : [block([x + a, y + b, 42 + j * 48], [43, 35, 23], yellow)]); else { const c = [[x + a - 44, y + b - 36], [x + a + 44, y + b - 36], [x + a + 44, y + b + 36], [x + a - 44, y + b + 36]], z = 18 + j * 72; for (let n = 0; n < 4; n++) w.wall(c[(n + 1) % 4], c[n], z, z + 71, art.carton, { wide: 63.9, high: 63.9 }); w.quad(...c.map((p) => [...p, z + 71]), art.carton, [[0, 0], [63, 0], [63, 63], [0, 63]]); } };
  for (let n = 0; n < 90; n++) {
    const x = x1 + 130 + random() * (x2 - x1 - 260), y = y1 + 130 + random() * (y2 - y1 - 260), what = random();
    if (!free(x, y, 120) || inFreight(x, y, 90) || Math.hypot(x - OCTOPUS.x, y - OCTOPUS.y) < 480 || VATS.some(([a, b]) => Math.hypot(a - x, b - y) < 520) || OTHERS.some(([[ax, ay, az], [bx, by]]) => { const u = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2), 0, 1); return az < 700 && Math.hypot(ax + (bx - ax) * u - x, ay + (by - ay) * u - y) < 190; })) continue;
    if (what < 0.3) pallet(x, y, 2 + Math.floor(random() * 4), false); else if (what < 0.55) pallet(x, y, 2 + Math.floor(random() * 3), true);
    else if (what < 0.85) { const c = ['#d83028', '#ece8e0', '#2c58b8'][Math.floor(random() * 3)], many = 1 + Math.floor(random() * 4); w.shape([block([x, y, 100], [70, 52, 6], steel), ...[[-60, -42], [60, -42], [60, 42], [-60, 42]].map(([a, b]) => block([x + a, y + b, 50], [5, 5, 50], dark))]); for (let j = 0; j < many; j++) bin(x, y, c, 106 + j * 26, j === many - 1); }
    else { w.shape([block([x, y, 120], [8, 8, 120], dark)]); w.wall([x - 60, y + 9], [x + 60, y + 9], 230, 330, art.monitor, { wide: 63.9, high: 63.9 }); w.wall([x + 60, y - 9], [x - 60, y - 9], 230, 330, art.monitor, { wide: 63.9, high: 63.9 }); w.shape([block([x, y, 280], [64, 8, 54], black)]); }
  }
  // Workers on the floor, each busy at something: where, and which way they look
  t.hands = [[2460, 3640, -Math.PI / 2], [3200, 3640, -Math.PI / 2], [3740, 2250, 0], [4150, 2650, Math.PI], [4820, 1800, 0], [1500, 2260, Math.PI / 2], [2600, 2600, -Math.PI / 2], [1500, 980, -Math.PI / 2], [3000, 980, -Math.PI / 2], [4100, 3720, -Math.PI / 2], [5520, 3100, 0], [3900, 4020, Math.PI / 2], [2500, 1830, -Math.PI / 2]].map(([x, y, yaw], n) => ({ base: [x, y, 0], yaw, n }));

  // ---- What changes as it moves ----
  t.scene = w.finish();
  const moving = [art.blue, art.rollers, art.mesh, art.climb, art.pads, art.cross, art.gallery, art.scale].map((list) => ({ list, kinds: t.scene.kinds.filter((k) => k.art === list[0]) }));
  const [light] = [8]; t.show = (list, n) => { for (const m of moving) if (m.list === list) for (const k of m.kinds) k.levels = list[n].lit[light]; };
  t.pictures = art;
  t.view = createView();
};

// ---- What moves ----
// Everything goes by the race's clock, so it's the same on every screen. On the last lap the factory's own clock runs faster
const TURN = 5.2, BELT = 84;      // seconds from one block to the next, and how fast a belt carries them
const GRAB = 0.34, SET = 0.62;    // how far into a turn a worker has a block above the belt, and when it's down
const PRESS = { every: 3.5, warn: 1.0, fall: 1.65, down: 1.78, lift: 2.5, high: 168 };
const BOXES = ['#b8844c', '#d8b078', '#845830'];
const HURRY = 1.5, QUICK = 0.18;  // how much faster it all runs on the last lap, and how much faster the belts carry everyone
const live = { crowd: 0, shake: 0, rings: [], rockets: [], flash: null, spot: null, hurry: 1, rush: null }; // (what game.js looks at: see rodeo.js)

const stageFactory = (t) => {
  const point = t.pathAt, { N } = t, presses = PRESSES(), gone = new Set();
  const lapped = (k) => ((k % N) + N) % N;
  const where = (k, m, up = 0) => { const n = Math.floor(k), f = k - n, a = point(n), b = point(n + 1); return { x: lerp(a.x, b.x, f) - Math.sin(a.angle) * m, y: lerp(a.y, b.y, f) + Math.cos(a.angle) * m, z: lerp(a.z, b.z, f) + up, angle: a.angle }; };
  let clock = 0, slice = 0, scale = 0, blocks = [], plates = [], phase = [];
  const clockAt = (time, hurry = HURRY) => time + (live.rush === null ? 0 : Math.max(0, time - live.rush) * (hurry - 1));

  // A press: how high its plate is (0 = down), and whether it's about to come down
  const pressAt = (o, c) => { const u = (((c / PRESS.every + o.late) % 1) + 1) % 1 * PRESS.every; return { u, high: u < PRESS.fall ? 1 : u < PRESS.down ? 1 - ((u - PRESS.fall) / (PRESS.down - PRESS.fall)) ** 2 : u < PRESS.lift ? 0 : soft((u - PRESS.lift) / (PRESS.every - PRESS.lift)), warn: u > PRESS.warn && u < PRESS.down }; };
  // A slicer: where its blade is across the road. It stays a while at the cheese, and a moment at the far side
  const sliceAt = (o, c) => { const u = (((c / SLICE.every + o.late) % 1) + 1) % 1, go = u < 0.3 ? 0 : u < 0.62 ? soft((u - 0.3) / 0.32) : u < 0.68 ? 1 : 1 - soft((u - 0.68) / 0.32); return lerp(SLICE.from, SLICE.to, go); };
  const slicers = SLICERS(), cross = CROSS();
  // The boxes on the sideways belt when it runs this way (1 = to the right, as you drive)
  const shipping = (way, c) => DROPS.at.flatMap((d, n) => [0, 1].flatMap((old) => {
    const v = c / DROPS.every + n * 0.37 + (way < 0 ? 0.5 : 0), turn = Math.floor(v) - old, age = (v - turn) * DROPS.every, ride = Math.max(0, age - DROPS.fall) * DROPS.speed, m = ride - DROPS.side, past = Math.max(0, m - DROPS.edge) / DROPS.speed;
    if (past > 0.55) return [];
    const up = BLOCK[2] + (age < DROPS.fall ? 165 * (1 - (age / DROPS.fall) ** 2) : 0) - past * past * 420, p = where(cross.from + d, way * m, up);
    return [{ ...p, road: p.z - up, at: cross.from + d, m: way * m, kind: 'box', soon: age < DROPS.fall ? 0.3 + 0.7 * age / DROPS.fall : 0, falling: age < DROPS.fall, over: past > 0 }];
  }));
  const wayOf = (lap) => (lap % 2 ? 1 : -1);
  let boats = { 1: [], [-1]: [] }, blades = [], turned = 1;
  // The blocks on a line: every turn one is set down, carried along, and picked up again. Each is { at, m, up, state }
  const TRIP = (l) => (l.to - l.from) * STEP / BELT;
  const onLine = (l, c) => {
    const list = [], first = Math.ceil((c - l.late - TRIP(l)) / TURN - SET - 1), last = Math.floor((c - l.late) / TURN);
    for (let n = first; n <= last; n++) {
      const down = (n + SET) * TURN + l.late, age = c - down, part = (c - l.late) / TURN - n, side = Math.sign(l.m), key = `${l.n} ${n}`;
      if (gone.has(key)) continue;
      const pile = where(l.from, side * 276, -120), over = where(l.from, l.m, 128), on = where(l.from, l.m, BLOCK[2]), fwd = [Math.cos(pile.angle) * 120, Math.sin(pile.angle) * 120];
      if (age < 0) { // in someone's hands
        const a = soft((part - 0.06) / (GRAB - 0.06)), b = clamp((part - GRAB - 0.12) / (SET - GRAB - 0.12), 0, 1) ** 2;
        if (part < 0.06) continue;
        list.push({ l, n, kind: l.kind, key, x: lerp(pile.x + fwd[0], over.x, a), y: lerp(pile.y + fwd[1], over.y, a), z: lerp(lerp(pile.z, over.z, a) + Math.sin(a * Math.PI) * 60, on.z, b), road: on.z - BLOCK[2], angle: on.angle, held: 'down', soon: part > GRAB * 0.7 ? clamp((part - GRAB * 0.7) / (SET - GRAB * 0.7), 0, 1) : 0, at: l.from, m: l.m });
      } else if (age < TRIP(l)) { const k = l.from + age * BELT / STEP, p = where(k, l.m, BLOCK[2]); list.push({ l, n, kind: l.kind, key, ...p, road: p.z - BLOCK[2], at: k, m: l.m }); }
      else {
        const v = (age - TRIP(l)) / TURN, a = soft(v / 0.14), b = soft((v - 0.14) / 0.3), from = where(l.to, l.m, BLOCK[2]), to = where(l.to, side * 276, -150);
        if (v < 0.44) list.push({ l, n, kind: l.kind, key, x: lerp(from.x, to.x + Math.cos(to.angle) * 120, b), y: lerp(from.y, to.y + Math.sin(to.angle) * 120, b), z: lerp(from.z + a * 110, to.z, b), road: from.z - BLOCK[2], angle: from.angle, held: 'up', at: l.to, m: l.m });
      }
    }
    return list;
  };

  // ---- People ----
  const SHIRT = '#5878a8', SLEEVE = '#dce4ec', NET = '#f0f4f8', FACES = ['#f0c098', '#c88858', '#885838', '#e8b088'];
  // Somebody, 540 high, standing at base and facing yaw. hands = where theirs are ([x, y, z] each). look = a turn of the head
  const person = ({ base: [x, y, z], yaw, n }, hands, list, { lean = 0, look = 0, plain = false } = {}) => {
    const [f, s] = facing(yaw), to = (fw, sd, up) => [x + f[0] * fw + s[0] * sd, y + f[1] * fw + s[1] * sd, z + up], shirt = skinOf(n % 5 === 3 ? '#384058' : SHIRT), pants = skinOf('#303444'), face = skinOf(FACES[n % 4]), glove = skinOf(n % 3 ? '#3c70d0' : '#5a8ce0'), sleeve = skinOf(SLEEVE);
    for (const m of [-1, 1]) list.push(tube(to(0, m * 30, 14), to(0, m * 27, 270), 23, pants, 33), ball(to(14, m * 31, 12), [36, 18, 14], skinOf('#f0f0ec'), yaw));
    const chest = to(10 + lean, 0, 372), neck = to(18 + lean * 1.3, 0, 440), head = to(26 + lean * 1.5, 0, 488);
    list.push(tube(to(0, 0, 262), chest, 50, shirt, 62), ball(chest, [46, 72, 66], shirt, yaw), ball(to(3, 0, 268), [44, 54, 26], pants, yaw), tube(neck, head, 20, face));
    list.push(ball(head, [37, 33, 43], face, yaw + look), ball([head[0] - f[0] * 5, head[1] - f[1] * 5, head[2] + 15], [42, 41, 38], skinOf(NET), yaw + look));
    const [hf, hs] = facing(yaw + look), eye = (fw, sd, up) => [head[0] + hf[0] * fw + hs[0] * sd, head[1] + hf[1] * fw + hs[1] * sd, head[2] + up];
    if (!plain) { list.push(ball(eye(38, 0, -7), [9, 7, 8], face), ball(eye(34, -12, 2), [4, 4.5, 6], skinOf('#202028')), ball(eye(34, 12, 2), [4, 4.5, 6], skinOf('#202028')), tube(eye(34, -9, -22), eye(34, 9, -22), 3, skinOf('#a84c48')));
      if (n % 3 === 1) for (const m of [-1, 1]) list.push(ball(eye(0, m * 40, 2), [12, 9, 16], skinOf('#f8d020'), yaw + look)); // (ear muffs, for the noise)
      else if (n % 3 === 2) list.push(ball(eye(24, 0, -25), [18, 23, 17], skinOf(NET), yaw + look)); // (a net for his beard, too)
      list.push(block(to(55 + lean, 27, 400), [3, 15, 7], skinOf('#f8f8f8'), yaw)); }
    for (const [k, m] of [[0, -1], [1, 1]]) {
      const shoulder = to(12 + lean, m * 72, 416), hand = hands[k], d = Math.hypot(...hand.map((v, j) => v - shoulder[j])), bend = Math.max(8, 110 - d * 0.35), elbow = shoulder.map((v, j) => (v + hand[j]) / 2 + (j < 2 ? s[j] * m * bend * 0.55 : -bend * 0.7));
      list.push(tube(shoulder, elbow, 25, shirt, 20), ball(elbow, [20, 20, 20], sleeve), tube(elbow, hand, 20, sleeve, 15), ball(hand, [18, 18, 16], glove));
    }
  };
  // Wheels at first, and boxes by the end
  const cheeseAt = (b, list) => {
    const [f, s] = facing(b.angle), on = (a, m, up) => [b.x + f[0] * a + s[0] * m, b.y + f[1] * a + s[1] * m, b.z + up];
    if (b.kind === 'box' || b.kind === 'open') { // in cardboard: still open, with the cheese showing, or taped shut
      const body = block([b.x, b.y, b.z], BLOCK, skinOf(CARD), b.angle), lid = b.kind === 'open' ? [block(on(0, 0, BLOCK[2]), [BLOCK[0] - 7, BLOCK[1] - 7, 5], skinOf(CHEESE), b.angle), ...[[-12, 8, 6], [13, -7, 7]].map(([a, m, r]) => ball(on(a, m, BLOCK[2] + 5), [r, r, 1.5], skinOf(HOLE), b.angle)), ...[-1, 1].map((m) => block(on(0, m * (BLOCK[1] + 9), BLOCK[2] - 5), [BLOCK[0], 10, 1.5], skinOf('#d0a068'), b.angle, 0, m * 0.6)), ...[-1, 1].map((m) => ball(on(m * BLOCK[0], 0, 2), [1.5, 12, 10], skinOf(CHEESE), b.angle))] : [block([b.x, b.y, b.z], [BLOCK[0] + 0.8, 5, BLOCK[2] + 0.8], skinOf(TAPE), b.angle), ...[-1, 1].map((m) => ball(on(m * BLOCK[0], -16, 2), [1.5, 8, 8], skinOf(CHEESE), b.angle))];
      for (const o of lid) o.part = body;
      list.push(body, ...lid); return;
    }
    const wheel = b.kind === 'wheel', body = wheel ? tube(on(0, 0, -BLOCK[2] + 6), on(0, 0, BLOCK[2] - 6), 35, skinOf(CHEESE)) : block([b.x, b.y, b.z], BLOCK, skinOf(CHEESE), b.angle), more = [], hole = (a, m, up, size, yaw = b.angle) => more.push(ball(on(a, m, up), size, skinOf(HOLE), yaw));
    for (const [a, m, r] of wheel ? [[14, 11, 6], [-14, 6, 8], [6, -14, 6]] : [[-20, 12, 8], [8, -14, 9], [22, 14, 6], [-10, -12, 5]]) hole(a, m, BLOCK[2], [r, r, 1.5]);
    if (wheel) { // (the wax is around its two edges)
      for (const up of [-BLOCK[2], BLOCK[2] - 7]) more.push(tube(on(0, 0, up), on(0, 0, up + 7), 37, skinOf(b.n % 2 ? WAX : '#d88c18')));
      more.push(tube(on(0, 0, BLOCK[2]), on(0, 0, BLOCK[2] + 1), 30, skinOf(CHEESE)));
      for (let n = 0; n < 7; n++) { const a = n / 7 * TAU + 0.3, r = 5 + n * 3 % 4; hole(Math.cos(a) * 33.5, Math.sin(a) * 33.5, n % 2 ? 5 : -5, [2, r, r], b.angle + a); }
    } else {
      for (const end of [-1, 1]) for (const [m, up, r] of [[-15, 7, 8], [9, -6, 9], [18, 12, 5]]) hole(end * BLOCK[0], m, up, [1.5, r, r]);
      for (const side of [-1, 1]) for (const [a, up, r] of [[-18, -5, 8], [14, 5, 9]]) hole(a, side * BLOCK[1], up, [r, 1.5, r]);
    }
    for (const o of more) o.part = body;
    list.push(body, ...more);
  };
  // The two on each line: their hands are on the block whenever they've got it, and go back for the next one in between
  const workers = (l, list, near) => {
    const mine = blocks.filter((b) => b.l === l), side = Math.sign(l.m);
    for (const [o, what] of [[l.giver, 'down'], [l.taker, 'up']]) {
      if (!near(o.base[0], o.base[1], 2400)) continue;
      const yaw = o.angle - side * Math.PI / 2, held = mine.find((b) => b.held === what), [f, s] = facing(yaw), rest = [-1, 1].map((m) => [o.base[0] + f[0] * 92 + s[0] * m * 56, o.base[1] + f[1] * 92 + s[1] * m * 56, o.base[2] + 318 + Math.sin(clock * 2.4 + m + l.n) * 12]);
      let hands = rest, lean = 0;
      if (held) { const grip = [-1, 1].map((m) => [held.x + s[0] * m * BLOCK[0], held.y + s[1] * m * BLOCK[0], held.z + 4]); hands = grip; lean = clamp(((held.x - o.base[0]) * f[0] + (held.y - o.base[1]) * f[1]) * 0.28, -20, 52); }
      o.hands = (o.hands || rest).map((h, k) => h.map((v, j) => lerp(v, hands[k][j], held ? 0.6 : 0.16))); if (held) o.hands = hands; // (they let go, and drift back)
      o.lean = lerp(o.lean || 0, lean, 0.25);
      person({ base: o.base, yaw, n: l.n * 2 + (what === 'up' ? 1 : 0) }, o.hands, list, { lean: o.lean, look: held ? 0 : Math.sin(clock * 0.8 + l.n) * 0.5 });
    }
  };

  const reset = () => { Object.assign(live, { shake: 0, rush: null, hurry: 1 }); gone.clear(); phase = []; scale = 0; };
  const crumbs = (bits, x, y, z, many, vx = 0, vy = 0) => { for (let n = 0; n < many; n++) { const a = Math.random() * TAU, fast = 40 + Math.random() * 110; bits.push({ x, y, z, up: 8 + Math.random() * 24, rise: 30 + Math.random() * 70, vx: vx + Math.cos(a) * fast, vy: vy + Math.sin(a) * fast, life: 0.45 + Math.random() * 0.4, size: 2 + Math.random() * 3.5, color: t.dust[n % 3] }); } };
  const step = (dt, api) => {
    const { time, mode, field, tough, spinOut, hear, bounce, you, bits, lapOf, calm, top = 300 } = api, going = mode === 'race' || mode === 'finish';
    live.shake = Math.max(0, live.shake - live.shake * 7 * dt - dt);
    // The alarm goes off when whoever's first starts the last lap
    if (live.rush === null && mode === 'race' && field.some((k) => lapOf(k) >= 3)) { live.rush = time; hear('alarm', you); }
    live.hurry = live.rush === null ? 1 : 1 + QUICK * soft((time - live.rush) / 1.5);
    clock = clockAt(time); slice = clockAt(time, SLICE.hurry); // (the slicer hardly speeds up on the last lap)
    blocks = t.lines.flatMap((l) => onLine(l, clock));
    plates = presses.map((o, n) => {
      const now = pressAt(o, clock), p = where(o.at, o.m), before = phase[n];
      phase[n] = now.u;
      if (before !== undefined && before < PRESS.down && now.u >= PRESS.down && before > PRESS.warn) { // BANG
        hear('press', p, 1300); const far = Math.hypot(you.x - p.x, you.y - p.y); live.shake = Math.max(live.shake, clamp(1 - far / 900, 0, 1) ** 1.5 * 5);
        if (far < 1400) for (let j = 0; j < 16; j++) { const a = j / 16 * TAU; bits.push({ x: p.x + Math.cos(a) * 50, y: p.y + Math.sin(a) * 50, z: p.z, up: 2, rise: 16 + Math.random() * 20, light: true, vx: Math.cos(a) * 90, vy: Math.sin(a) * 90, life: 0.3 + Math.random() * 0.25, size: 3 + Math.random() * 3, color: ['#f8f8f8', '#d8dce8'][j % 2] }); }
      }
      return { ...o, ...now, ...p, n };
    });
    blades = slicers.map((o, n) => { const m = sliceAt(o, slice), p = where(o.at, m), was = blades[n]; if (was && was.m < 0 && m >= 0) hear('slice', p, 700); return { ...o, ...p, m, n, going: was ? Math.sign(m - was.m) : 0 }; });
    boats = { 1: shipping(1, clock), [-1]: shipping(-1, clock) }; turned = wayOf(lapOf(you));
    for (const b of blocks) if (b.held === 'down' && b.soon > 0.97 && !b.l.thud) { b.l.thud = true; hear('thud', b, 520); } else if (b.held === 'down' && b.soon < 0.5) b.l.thud = false;
    if (scale > 0) scale -= dt;
    if (live.rush !== null && going && !calm && Math.random() < dt * 55) { const a = you.angle + (Math.random() - 0.5) * 1.3, d = 60 + Math.random() * 420; bits.push({ x: you.x + Math.cos(a) * d, y: you.y + Math.sin(a) * d, z: you.z, up: 110 + Math.random() * 60, rise: -20, vx: (Math.random() - 0.5) * 50 + you.vx * 0.3, vy: (Math.random() - 0.5) * 50 + you.vy * 0.3, life: 1.1, size: 1.4 + Math.random() * 1.6, color: t.dust[Math.floor(Math.random() * 3)] }); } // shredded cheese, flying everywhere
    if (!going) return;
    for (const k of field) {
      const lap = lapped(k.at);
      if (Math.abs(lap - t.scales) < 3 && k.checked !== t.scales) { k.checked = t.scales; scale = 1.3; live.verdict = k.weight > 1.12 ? 2 : 1; hear(live.verdict > 1 ? 'heavy' : 'weighed', k, 380); } else if (Math.abs(lap - t.scales) > 9) k.checked = null;
      if (k.far || k.fall || k.rescue || k.grab) continue;
      const r = 7 * k.size;
      // Something flat coming down, or already there: squashed if you're under it, and otherwise it's a wall
      const against = (o, long, wide, falling, bottom) => {
        const c = Math.cos(o.angle), s = Math.sin(o.angle), dx = k.x - o.x, dy = k.y - o.y, a = dx * c + dy * s, m = dy * c - dx * s, pa = long + r - Math.abs(a), pm = wide + r - Math.abs(m);
        if (pa <= 0 || pm <= 0 || Math.abs((k.z || 0) - o.road) > 60 || bottom > k.up + 20) return null;
        if (falling) return Math.min(pa, pm) > r * 0.9 ? 'under' : null;
        if (k.up > 2 * BLOCK[2]) return null;
        return pa < pm ? { nx: c * Math.sign(a), ny: s * Math.sign(a), push: pa, end: true } : { nx: -s * Math.sign(m), ny: c * Math.sign(m), push: pm };
      };
      const way = wayOf(lapOf(k)), moving = lap > cross.from && lap < cross.to;
      if (moving && k.up === 0 && k.spin <= 0 && !tough(k)) { const { angle } = point(lap), push = way * clamp(Math.hypot(k.vx, k.vy), top * 0.25, top * 1.2) * PUSH * dt; k.x -= Math.sin(angle) * push; k.y += Math.cos(angle) * push; } // carried along, unless you steer against it
      if (moving) for (const b of boats[way]) {
        const hit = b.over ? null : against(b, BLOCK[0], BLOCK[1], b.falling, b.z - BLOCK[2] - b.road);
        if (!hit) continue;
        if (tough(k)) continue; // (the cows that drive themselves are let off now and then: they're not as quick at this as you)
        if (b.falling && !k.cpu) spinOut(k, BOXES, 'presshit', null, null); else { const into = -(k.vx * hit.nx + k.vy * hit.ny); bounce(k, hit.nx, hit.ny, hit.push); if (hit.end && into > 130 && !(k.cpu && (k.size * 731 + Math.floor(k.at / N) * 0.61) % 1 < 0.6) && spinOut(k, BOXES, 'cheesehit', null, null)) crumbs(bits, k.x, k.y, k.z, 8); }
      }
      for (const o of blades) if (!tough(k) && k.up < 70) {
        const dx = k.x - o.x, dy = k.y - o.y, c = Math.cos(o.angle), s = Math.sin(o.angle);
        if (Math.abs(dx * c + dy * s) < 8 + r && Math.abs(dy * c - dx * s) < SLICE.r - 8 + r * 0.7 && Math.abs((k.z || 0) - o.z) < 60 && spinOut(k, t.dust, 'slicehit', null, null)) crumbs(bits, k.x, k.y, k.z, 12);
      }
      for (const o of plates) {
        if (o.high > 0.35) continue;
        const coming = o.u < PRESS.down + 0.1, hit = against({ ...o, road: o.z }, 62, 52, coming, o.high * PRESS.high);
        if (!hit) continue;
        if (hit === 'under' || hit.push > 26) { if (!tough(k) && spinOut(k, t.dust, 'presshit', null, null)) crumbs(bits, k.x, k.y, k.z, 10); } else if (!tough(k) && o.u < PRESS.lift + 0.2) bounce(k, hit.nx, hit.ny, hit.push);
      }
      for (const b of blocks) {
        if (b.held === 'up' && b.z - BLOCK[2] - b.road > 20) continue;
        const coming = b.held === 'down', hit = against(b, BLOCK[0], BLOCK[1], coming, b.z - BLOCK[2] - b.road);
        if (!hit) continue;
        const fast = Math.hypot(k.vx, k.vy);
        if (tough(k)) { gone.add(b.key); hear('cheesehit', b); crumbs(bits, b.x, b.y, b.road, 30, k.vx * 0.5, k.vy * 0.5); continue; } // straight through it
        if (coming) { spinOut(k, t.dust, 'presshit', null, null); continue; }
        const into = -(k.vx * hit.nx + k.vy * hit.ny);
        bounce(k, hit.nx, hit.ny, hit.push);
        if (hit.end && into > 130 && fast > 130 && spinOut(k, t.dust, 'cheesehit', null, null)) crumbs(bits, k.x, k.y, k.z, 14);
      }
    }
  };

  // What the CPU cows steer around
  const steer = (k, lane, reach, sharp = 1) => {
    const lap = lapped(k.at), list = [], speed = Math.max(120, Math.hypot(k.vx, k.vy)), sees = (n) => ((k.size * 731 + n * 0.37 + Math.floor(k.at / N) * 0.61) % 1) < sharp;
    const room = (at) => { const far = at - lap; return far > -5 && far < reach * 2.6 ? far : null; };
    for (const b of blocks) { const far = room(b.at); if (far !== null && b.held !== 'up' && !(b.held && b.soon < 0.1) && sees(b.l.n)) list.push([b.m, BLOCK[1] + 24]); }
    for (const o of plates) { const far = room(o.at); if (far === null || far < -7 || !sees(o.n + 9)) continue; const u = (o.u + Math.max(0, far) * STEP / speed * (live.rush === null ? 1 : HURRY)) % PRESS.every; if (u > PRESS.fall - 0.4 && u < PRESS.lift + 0.45) list.push([o.m, 76]); }
    const quick = live.rush === null ? 1 : HURRY, way = wayOf(clamp(Math.floor(k.at / N) + 1, 1, 3));
    for (const o of slicers) { const far = room(o.at); if (far !== null && far > -3 && sees(o.n || 3)) { const m = sliceAt(o, slice + Math.max(0, far) * STEP / speed * (live.rush === null ? 1 : SLICE.hurry)); list.push([m, SLICE.r + 18]); } }
    if (lap > cross.from - 60 && lap < cross.to) { // the sideways belt: keep to the side it comes from, and out of the boxes' way
      lane = clamp(lane, -40, 40) - way * 42;
      for (const d of DROPS.at) { const far = cross.from + d - lap; if (far > -4) for (const b of shipping(way, clock + Math.max(0, far) * STEP / speed * quick)) if (b.at === cross.from + d && !b.over) list.push([b.m, BLOCK[1] + 22]); } // (where they'll be by then)
    }
    if (!list.length) return lane;
    let best = lane, cost = 1e9;
    for (let m = -96; m <= 96; m += 12) { let c = Math.abs(m - lane) * 0.5; for (const [side, wide] of list) c += Math.max(0, wide - Math.abs(m - side)) * 3; if (c < cost) { cost = c; best = m; } }
    return lap > cross.from - 2 && lap < cross.to ? clamp(best - way * 38, -84, 84) : best; // (leaning into it, or they'd be carried along)
  };

  const beacons = [60, 150, 236, course.at.landing + 30, course.at.press - 6, course.at.press + 150, course.at.drop - 30, course.at.under + 50, course.at.low - 6, course.at.low + 66, course.at.spiral - 12, course.at.spiral + 90, course.at.spiral + 200, course.at.spiral + 300, course.at.top + 50];
  const models = (near) => {
    const list = [], rush = live.rush !== null, blink = (n) => Math.floor(clock * 4 + n) % 2 === 0;
    for (const b of blocks) if (near(b.x, b.y, 2600)) cheeseAt(b, list);
    for (const l of t.lines) workers(l, list, near);
    for (const o of plates) if (near(o.x, o.y, 2600)) {
      const shake = o.warn && o.high === 1 ? Math.sin(clock * 60) * 2.5 : 0, z = o.z + o.high * PRESS.high + 16 + shake;
      list.push(block([o.x, o.y, z], [58, 51, 14], skinOf('#c0c8d4'), o.angle), block([o.x, o.y, z + 4], [60, 53, 6], skinOf('#f8c820'), o.angle), block([o.x, o.y, z + 24], [40, 36, 12], skinOf('#7888a0'), o.angle), tube([o.x, o.y, z + 30], [o.x, o.y, o.z + 330], 15, skinOf('#d8e0e8')));
      const lamp = where(o.at - 11, o.m, 300); list.push(ball([lamp.x, lamp.y, lamp.z], [15, 15, 15], skinOf(o.warn || o.high < 0.9 ? '#f83828' : '#38c860')));
    }
    for (const [n, k] of beacons.entries()) for (const m of [-1, 1]) { const p = where(k, m * (RAIL + 8)); if (near(p.x, p.y, 1900)) list.push(tube([p.x, p.y, p.z - 20], [p.x, p.y, p.z + 52], 4, skinOf(DARK)), ball([p.x, p.y, p.z + 62], rush && blink(n * 0.5) ? [17, 17, 19] : [12, 12, 14], skinOf(!rush ? '#f0a030' : blink(n * 0.5) ? '#ff2814' : '#781410'))); }
    for (const o of blades) if (near(o.x, o.y, 2600)) { // a round blade, spinning, with teeth you can see
      const spin = slice * 6, [f, s] = facing(o.angle), spot = (a, m, up) => [o.x + f[0] * a + s[0] * m, o.y + f[1] * a + s[1] * m, o.z + up], face = (a) => spot(a, 0, SLICE.up);
      list.push(tube(face(-3), face(3), SLICE.r, skinOf('#dce4ec')), tube(face(-5), face(5), SLICE.r * 0.62, skinOf('#a8b4c0')), tube(face(-9), face(9), 13, skinOf('#d83028')), block(spot(0, 0, SLICE.up + 140), [7, 9, 128], skinOf('#f8c820'), o.angle), block(spot(0, 0, 304), [20, 30, 17], skinOf('#d83028'), o.angle));
      for (let n = 0; n < 8; n++) { const a = spin + n / 8 * TAU; list.push(ball(spot(0, Math.cos(a) * SLICE.r, SLICE.up + Math.sin(a) * SLICE.r), [3, 8, 8], skinOf('#f0f4f8'), o.angle)); }
    }
    for (const b of boats[turned]) if (near(b.x, b.y, 2200)) cheeseAt(b, list);
    for (const d of DROPS.at) for (const m of [-1, 1]) { const p = where(cross.from + d, m * (DROPS.side - 42), 206); if (near(p.x, p.y, 1600)) list.push(ball([p.x, p.y, p.z], [9, 9, 9], skinOf(m === -turned ? '#58f090' : '#5c3030'))); }
    { // the blue octopus, going around: eight heads, each on its own hose
      const { x, y, z } = OCTOPUS;
      if (near(x, y, 3000)) {
        const turn = clock * 0.5, hose = skinOf('#2868e0'), dome = skinOf('#c8d0d8');
        list.push(tube([x, y, z - 30], [x, y, z + 210], 52, dome, 40), tube([x, y, z + 210], [x, y, z + 232], 74, skinOf('#d82820')), ball([x, y, z + 236], [30, 30, 18], skinOf('#f8d020')));
        for (let n = 0; n < 8; n++) { const a = turn + n / 8 * TAU, c = Math.cos(a), s = Math.sin(a), spot = (r, up) => [x + c * r, y + s * r, z + up], up = Math.max(0, Math.sin(a * 2)) * 36; list.push(tube(spot(40, 216), spot(130, 262), 13, hose), tube(spot(130, 262), spot(222, 210), 13, hose), tube(spot(222, 210), spot(250, 56 + up), 13, hose), tube(spot(250, 4 + up), spot(250, 52 + up), 54, dome, 46), block(spot(250, -12), [34, 28, 16], skinOf(CHEESE), a)); }
      }
    }
    for (const [x, y] of VATS) if (near(x, y, 2600)) { const a = clock * 0.7, c = Math.cos(a), s = Math.sin(a); list.push(tube([x, y, 420], [x, y, 545], 16, skinOf('#d8e0e8'))); for (const m of [-1, 1]) { list.push(tube([x, y, 470], [x + c * m * 290, y + s * m * 290, 470], 9, skinOf(STEEL))); for (const r of [110, 200, 285]) list.push(tube([x + c * m * r, y + s * m * r, 470], [x + c * m * r, y + s * m * r, 405], 7, skinOf(STEEL))); } }
    for (const [n, [[ax, ay, az], [bx, by, bz], speed, job]] of OTHERS.entries()) { // cheese on the other belts
      const long = Math.hypot(bx - ax, by - ay), c = (bx - ax) / long, s = (by - ay) / long, gap = 230 + n * 13, yaw = Math.atan2(s, c);
      const passed = Math.floor(clock * speed / gap);
      for (let d = (((clock * speed) % gap) + gap) % gap + 40, j = 0; d < long - 40; d += gap, j++) {
        const x = ax + c * d, y = ay + s * d, z = az + (bz - az) * d / long, kind = (((passed - j) % 3) + 3) % 3; // (each keeps its shape as it goes)
        if (!near(x, y, 2100)) continue;
        if (job) { // whole up to the first blade, in blocks past it
          if (d < (Math.abs(blades[0].x - ax))) list.push(tube([x, y, z], [x, y, z + 46], 46, skinOf(CHEESE)), tube([x, y, z], [x, y, z + 7], 48, skinOf(WAX)));
          else for (const [i, j] of [[-20, -19], [20, -19], [-20, 19], [20, 19]]) list.push(block([x + i, y + j, z + 20], [16, 15, 20], skinOf(CHEESE), yaw));
        } else if (kind === 1) list.push(tube([x, y, z], [x, y, z + 40], 34, skinOf(n % 2 ? WAX : '#e89c20')), tube([x, y, z + 40], [x, y, z + 42], 28, skinOf(CHEESE)));
        else if (kind === 2) list.push(...slab([x, y, z + 22], [44, 36, 22], yaw + 2.2 + n));
        else list.push(block([x, y, z + 20], [32, 26, 20], skinOf(CHEESE), yaw));
      }
    }
    for (const o of t.hands) if (near(o.base[0], o.base[1], 2100)) { const [f, s] = facing(o.yaw), v = clock * 1.6 + o.n * 2; person(o, [-1, 1].map((m) => [o.base[0] + f[0] * (110 + Math.sin(v + m) * 26) + s[0] * m * (50 + Math.cos(v) * 20), o.base[1] + f[1] * (110 + Math.sin(v + m) * 26) + s[1] * m * (50 + Math.cos(v) * 20), o.base[2] + 330 + Math.sin(v * 1.3 + m * 1.5) * 24]), list, { lean: 14, look: Math.sin(clock * 0.5 + o.n) * 0.7, plain: !near(o.base[0], o.base[1], 1300) }); }
    return list;
  };
  // Where blocks and presses are about to come down
  const shadows = () => [...blocks.filter((b) => b.held === 'down' && b.soon).map((b) => { const p = where(b.at, b.m); return [p.x, p.y, 46, b.soon, p.z]; }), ...boats[turned].filter((b) => b.falling).map((b) => [where(b.at, b.m).x, where(b.at, b.m).y, 42, b.soon, b.road]), ...plates.filter((o) => o.u > PRESS.warn - 0.5 && o.high > 0.1 && o.u < PRESS.down).map((o) => [o.x, o.y, 62, clamp((o.u - PRESS.warn + 0.5) / 1.2, 0, 1), o.z])];
  const { pictures: art } = t;
  const cheer = (beat, calm) => {
    const n = calm ? 0 : Math.floor((((clock * BELT / 4) % FRAMES) + FRAMES)) % FRAMES;
    for (const list of [art.blue, art.rollers, art.mesh, art.climb]) t.show(list, n);
    t.show(art.cross, (calm ? 0 : Math.floor((((clock * DROPS.speed / 8.6) % FRAMES) + FRAMES)) % FRAMES) + (turned > 0 ? 0 : FRAMES));
    t.show(art.pads, calm ? 0 : Math.floor(beat * 24) % FRAMES); t.show(art.gallery, calm ? 0 : Math.floor(beat * 2) % 2);
    t.show(art.scale, scale > 0 ? live.verdict : 0);
  };
  return { live, step, steer, models, shadows, cheer, reset, RINGS: { reach: 1, time: 1 } };
};

const plain = (high) => () => { const [canvas] = newCanvas(AROUND, high); return canvas; }; // (no hills or clouds: it's all indoors)
const WORKS = {
  id: 'cheese', name: 'CHEESE FACTORY', road: HALF, unit: 3, rough: 1, course, levels: true, verge: 6, skip: 0.03, still: true,
  times: 'cheese-3', boxRows: [0.032, 0.36, 0.58, 0.742], // (the last is where the spiral starts)
  dust: ['#f8c838', '#f8e080', '#e09c20'], clods: ['#f8c838', '#f8e080', '#e09c20'],
  sky: ['#dcd0b0', '#dcd0b0'], hills: plain(4), clouds: plain(4), earth: '#803c34',
  furnish() {},
  build(t) { buildFactory(t); t.stage = stageFactory(t); },
  // Warm air, a long way off. On the last lap the alarm lights it up red
  fogAt: () => { const red = live.rush === null ? 0 : 0.5 + 0.5 * Math.sin(performance.now() / 260); return { color: [232 - red * 4, 214 - red * 168, 176 - red * 146], from: 1700 - red * 1300, to: 5600 - red * 1200, most: 0.5 + red * 0.16 }; },
  reachAt: () => 5600,
};
TRACKS.push(WORKS);
