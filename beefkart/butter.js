// ==== 8. Butter Canyon: three easy laps between cliffs of carved butter ====
// The road is a long griddled pancake at the bottom of a canyon. One height for every spot on the map, so it's
// built the simple way: PLATEAU says how high the top of the butter is anywhere, and the road is cut into it. Where
// the road's the higher of the two, it stands on a bank instead. Drawn by world.js, like Ribeye Rodeo.
//
// A lap: 1 the home straight, toward four carved cows, 2 three bumps, 3 a waffle bridge over the syrup river, 4 up
// behind the syrup falls (they pour out of a giant jug), 5 over the top of a pancake stack and off its edge, 6 the
// narrow part, where blueberries roll across from one cave to another. On the last lap it all melts: streams of
// butter run down the road, very fast to drive on, and lumps of it come off the cliffs.
import { AROUND, STEP, TRACKS, clamp, ink, newCanvas, randomFrom, rough } from './tracks.js?v=142';
import { easel, fan, grit, inks, layCourse, lerp, skinOf, soft } from './rodeo.js?v=142';
import { ball, block, builder, createView, facing, inLight, skin, tube } from './world.js?v=142';

const TAU = Math.PI * 2;
const HALF = 112, SIDE = 146;  // from the middle of the road to its edge, and to the foot of the cliffs
const PAD = 12;                // how long the boost pad before the jump is, in points
const CAKE = { x: 2944, y: 1060, r: 430, high: 330, many: 7 }; // the pancakes you drive over
const RIVER = [[4110, 1440], [3935, 2080], [3880, 2440], [4060, 2860], [3900, 3420], [3480, 3760]], BANK = 205, LAKE = [3420, 3780, 400], SPAN = [[4270, 3014], [3840, 2727]], DEEP = -120, LEVEL = -70; // the syrup: its middle, half its width, its bed and its surface
// Each corner or spot: x, y, how round the corner is, how high. lip: see rodeo.js
const COURSE = [
  [1900, 4700, 0, 0, { name: 'start' }], [3900, 4700, 620, 0, { name: 'cows' }],
  [4108, 4335, 0, 0, { name: 'bumps' }], [4153, 4257, 0, 46], [4198, 4179, 0, 0], [4243, 4101, 0, 0], [4288, 4022, 0, 46], [4332, 3944, 0, 0], [4377, 3866, 0, 0], [4422, 3788, 0, 46], [4464, 3713, 0, 0],
  [4700, 3300, 460, 0], [4326, 3051, 0, 8, { name: 'bridge' }], [3785, 2690, 0, 8, { name: 'over' }], [3500, 2500, 430, 20, { name: 'falls' }],
  [3593, 2174, 0, 46], [3757, 1600, 0, 170, { name: 'past' }], [3900, 1100, 400, 290], [3392, 1078, 0, CAKE.high, { name: 'cake' }],
  [2536, 1043, 0, CAKE.high, { lip: 180, name: 'drop' }], [1950, 1020, 0, 145], [1300, 995, 520, 130, { name: 'slot' }],
  [900, 2350, 430, 60, { name: 'caves' }], [2150, 3150, 330, 20, { name: 'hairpin' }], [850, 4040, 400, 0, { name: 'last' }], [850, 4700, 420, 0],
];
const course = layCourse(COURSE, HALF, true);

// How far a spot is from a line of points
const fromLine = (line, x, y) => {
  let best = 1e9;
  for (let n = 1; n < line.length; n++) { const [ax, ay] = line[n - 1], [bx, by] = line[n], u = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2), 0, 1); best = Math.min(best, Math.hypot(ax + (bx - ax) * u - x, ay + (by - ay) * u - y)); }
  return best;
};
const wetAt = (x, y) => Math.min(fromLine(RIVER, x, y) - BANK, Math.hypot(x - LAKE[0], y - LAKE[1]) - LAKE[2]); // how far outside the river's banks
const plateau = (x, y) => {
  let z = 345 + (rough(x + 900, y + 300, 620) - 0.5) * 210;
  z = lerp(20, z, soft((Math.hypot(x - CAKE.x, y - CAKE.y) - CAKE.r - 120) / 150)); // the stack stands in a hollow of its own
  return lerp(DEEP, z, Math.min(soft(wetAt(x, y) / 80 + 0.2), soft((fromLine(SPAN, x, y) - SIDE - 20) / 110))); // (the gorge is as wide as the bridge is long)
};

// ---- Pictures ----
const FRAMES = 8;
// Butter in the shade is a deeper, warmer yellow (only darker, it'd look green). So each picture of it comes in a few tones
const TONES = [[255, 250, 210, 0.2], [0, 0, 0, 0], [208, 132, 20, 0.16], [200, 116, 16, 0.3], [184, 96, 16, 0.44], [164, 80, 16, 0.56]];
const toned = (c, [r, g, b, much]) => (c ? (255 << 24 | ((c >>> 16 & 255) + (b - (c >>> 16 & 255)) * much) << 16 | ((c >>> 8 & 255) + (g - (c >>> 8 & 255)) * much) << 8 | ((c & 255) + (r - (c & 255)) * much)) >>> 0 : 0);
const warm = (...list) => Uint32Array.from(list.map(ink)); // (the same for solid shapes: five colors, dark to light)
const paintAll = () => {
  const art = {}, butter = inks('#f4d458', '#f8e078', '#e8c044'), deep = ink('#c8942c'), pale = ink('#fcf0b0'), crust = ink('#dcb03c');
  // The cliffs: layer upon layer, scraped by a knife. Heights are true, so the layers are level wherever the road climbs
  const layers = [[0, 0], [30, 1], [44, 0], [86, 2], [96, 0], [128, 1], [166, 0], [176, 2], [214, 1], [226, 0]];
  const cliff = (x, y) => {
    const v = (y + Math.round((rough(x % 128 < 64 ? x % 128 : 128 - x % 128, 7, 17) - 0.5) * 12) + 256) % 256, [top, tone] = layers.findLast(([t]) => t <= v), d = v - top;
    if (d < 2 && top % 4 === 2) return deep;
    if (d < 1) return crust;
    const scrape = rough((x % 128) * 0.9, y * 0.05 + top, 3);
    return tone === 0 && scrape > 0.78 ? butter[1] : tone === 1 ? (scrape > 0.8 ? pale : scrape < 0.25 ? butter[0] : butter[1]) : scrape < 0.22 ? butter[2] : tone === 2 ? (scrape > 0.6 ? butter[0] : butter[2]) : butter[0];
  };
  const shine = ink('#fff8d0'), wet = ink('#f8c830'), edge = ink('#e0a020');
  const drips = Array.from({ length: 9 }, (_, k) => ({ x: 6 + k * 14 + (k * 5 % 7), wide: 2 + k % 3, off: k * 97 % 256, long: 70 + k * 31 % 90 }));
  const melting = (n) => (x, y) => { // (dry, and then melting)
    for (const o of drips) { const d = Math.abs(x - o.x), down = (((y - n * 32 * (o.wide > 2 ? 2 : 1) - o.off) % 256) + 256) % 256, wide = o.wide + (down > o.long - 10 && down < o.long ? 1.6 : 0); if (down < o.long && d <= wide) return d > wide - 1 ? edge : x < o.x ? shine : wet; }
    return cliff(x, y);
  };
  const MELTS = 4; art.cliff = TONES.map((tone) => [cliff, ...Array.from({ length: MELTS }, (_, n) => melting(n * FRAMES / MELTS))].map((f) => skin(128, 256, (x, y) => toned(f(x, y), tone))));
  const top = (x, y) => { const v = (y + Math.round(Math.sin(x / 128 * TAU) * 5) + 128) % 32; return v < 2 ? pale : v > 29 ? butter[2] : grit([butter[1], butter[1], butter[0]], x, y, 14); }; art.top = TONES.map((tone) => skin(128, 128, (x, y) => toned(top(x, y), tone))); // (curls left by the knife)
  // The road: a pancake, browned in the middle and paler at its rim, with a dribble of syrup down the middle
  const brown = inks('#b87838', '#c08040', '#b07030'), rim = inks('#e4b870', '#ecc884', '#d8a860'), syrup = inks('#7c3410', '#984818', '#5c2408'), glint = ink('#f0b060'), amber = inks('#8c4818', '#a46024');
  const wave = (y) => 9 + Math.sin(y / 256 * TAU) * 3 + Math.sin(y / 128 * TAU + 1) * 2;
  art.road = skin(256, 256, (x, y) => {
    const d = Math.min(x, 255 - x), e = wave(y);
    if (d < e) return grit(rim, x, y, 5);
    if (d < e + 3) return brown[1];
    const m = Math.abs(x - 128 - Math.sin(y / 128 * TAU) * 7), long = 1.7 + Math.sin(y / 256 * TAU * 3) * 0.5; // (one long thin wiggle of it)
    if (m < long) return amber[0]; if (m < long + 1.2) return amber[1];
    return rough(x, y, 3.2) > 0.93 ? brown[2] : grit(brown, x, y, 30);
  });
  art.verge = skin(64, 128, (x, y) => { const r = rough(x, y, 5); return r > 0.84 ? pale : r < 0.13 ? deep : grit(butter, x, y, 9); });
  art.curb = skin(64, 32, (x, y) => (y < 3 ? pale : x < 2 ? deep : x < 32 ? butter[1] : ink('#f8f4e4')));
  // The bridge: a waffle
  const waf = inks('#d89848', '#e0a858', '#c88438'), pit = ink('#9c5c24'), pit2 = ink('#b87030');
  const waffle = (x, y) => { const a = x % 32, b = y % 32; return a < 9 || b < 9 ? (a === 8 || b === 8 ? waf[2] : a < 2 || b < 2 ? waf[1] : waf[0]) : a < 13 || b < 13 ? pit : pit2; };
  art.bridge = skin(256, 256, (x, y) => (Math.min(x, 255 - x) < 8 ? waf[1] : waffle(x, y)));
  art.waffle = skin(64, 64, waffle);
  // Syrup: on the move, and falling. (Falls have gaps in them, so you can see out from behind)
  art.river = Array.from({ length: FRAMES }, (_, n) => skin(128, 128, (x, y) => { const v = rough((x + 64 * Math.sin(y / 128 * TAU) * 0.12) % 128 * 0.9, ((y - n * 16 + 128) % 128) * 0.35, 9); return v > 0.83 ? glint : v > 0.66 ? syrup[1] : v < 0.2 ? syrup[2] : syrup[0]; }));
  const streams = Array.from({ length: 10 }, (_, k) => ({ x: k * 12.8 + 6, wide: 4.6 + k % 4 * 0.9, off: k * 53 }));
  art.fall = Array.from({ length: FRAMES }, (_, n) => skin(128, 256, (x, y) => {
    for (const s of streams) { const v = (y - n * 32 + s.off + 512) % 256, mid = s.x + Math.sin(v / 256 * TAU * 2) * 1.4, d = Math.abs(x - mid), wide = s.wide + Math.sin(v / 256 * TAU * 3) * 1.1; if (d < wide) return d > wide - 1.2 ? syrup[2] : x < mid - wide * 0.3 && v % 64 < 40 ? glint : v % 128 < 50 ? syrup[1] : syrup[0]; }
    return 0;
  }));
  art.foam = Array.from({ length: 2 }, (_, n) => skin(64, 64, (x, y) => { const d = Math.hypot(x - 32, y - 32) / 32, r = rough(x + n * 40, y, 5); return d < 1 && r > 0.3 + d * 0.4 ? (r > 0.75 ? pale : glint) : 0; }));
  // Pancakes: the side of one, and the top
  const dough = inks('#f0d090', '#f8dca0', '#e4c07c'), toast = inks('#b06c34', '#bc7c40', '#9c5c2c');
  art.cakeSide = skin(256, 64, (x, y) => { const v = y + (rough(x < 128 ? x : 256 - x, 3, 9) - 0.5) * 8; return v < 15 || v > 50 ? grit(toast, x, y, 7) : v < 18 || v > 47 ? dough[2] : grit(dough, x, y * 2, 6); });
  art.cakeTop = skin(256, 256, (x, y) => { const d = Math.hypot(x - 128, y - 128) / 128 + (rough(x, y, 20) - 0.5) * 0.05; return d > 0.95 ? grit(dough, x, y, 5) : d > 0.9 ? dough[2] : grit(toast, x, y, 26); });
  art.drip = skin(256, 128, (x, y) => { const k = Math.floor(x / 32), d = Math.abs(x % 32 - 16), long = 34 + k * 37 % 80, wide = y < 14 ? 17 - y * 0.35 : 8 + k % 3 * 1.5; return y > long + Math.sqrt(Math.max(0, wide * wide - d * d)) - wide * 0.4 || d > wide ? 0 : d > wide - 2 ? syrup[2] : x % 32 < 14 && d < 6 && d > 2 ? glint : syrup[0]; });
  // Boost pads, as on the other tracks
  const lit = ink('#58f090'), dark = ink('#186840'), ends = [ink('#f8f0e8'), ink('#282430')];
  art.pads = Array.from({ length: FRAMES }, (_, n) => skin(256, 64, (x, y) => { const d = Math.min(x, 255 - x); if (d < 10) return ends[y >> 4 & 1]; const v = (((y + Math.abs(x - 128) * 0.9 - n * 8) % 64) + 64) % 64; return v > 26 ? grit(brown, x, y, 22) : v > 5 && v < 20 ? lit : dark; }));
  // The last lap's streams of melted butter: nothing at first, then spreading, then running
  const none = skin(8, 8, () => 0); // (see-through)
  const melt = (grown, n) => skin(128, 128, (x, y) => { const d = Math.abs(x - 64) / 64 + (rough(3, y < 64 ? y : 128 - y, 11) - 0.5) * 0.24; if (d > grown * 0.9) return 0; if (d > grown * 0.9 - 0.07) return deep; const v = rough(x, ((y - n * 16 + 128) % 128) * 0.3, 7), a = (((y - n * 16 + Math.abs(x - 64) * 0.7) % 64) + 64) % 64; return a < 9 && d < 0.55 ? shine : v > 0.72 ? pale : v < 0.24 ? wet : ink('#fcdc50'); });
  art.melt = [none, melt(0.35, 0), melt(0.65, 1), ...Array.from({ length: FRAMES }, (_, n) => melt(1, n))];
  art.puddle = skin(128, 128, (x, y) => { const a = Math.atan2(y - 64, x - 64), d = Math.hypot(x - 64, y - 64) / 62 * (1.12 + Math.sin(a * 3 + 1) * 0.09 + Math.sin(a * 5) * 0.05); return d > 1 ? 0 : d > 0.93 ? syrup[2] : d > 0.6 && d < 0.68 && a < -1.2 && a > -2.6 ? glint : Math.hypot(x - 84, y - 80) < 5 ? glint : d > 0.8 ? syrup[1] : syrup[0]; });
  // Where the blueberries come from and go: an arch in the cliff
  art.cave = skin(128, 128, (x, y) => { const d = y < 64 ? Math.hypot(x - 64, y - 64) : Math.abs(x - 64), e = d + (rough(x, y, 9) - 0.5) * 7; return e > 63 ? 0 : e > 54 ? pale : e > 49 ? deep : e > 40 ? ink('#704018') : ink('#381c14'); });
  // Words: the banner over the start, and wrapped sticks of butter with their tablespoons marked
  art.line = skin(256, 32, (x, y) => ((x >> 4) + (y >> 4) & 1 ? ink('#f8f0e8') : ink('#4c2810')));
  art.banner = easel(512, 64, (p) => { p.all((x, y) => grit(butter, x, y, 9)); p.frame(0, 0, 512, 64, 4, '#a06820'); p.frame(4, 4, 504, 56, 2, '#fcf0b0'); p.words('BIG BUTTER CANYON', 256, 18, 4, '#7c3410', '#fcf0b0'); });
  art.wrap = easel(512, 128, (p) => { p.all((x, y) => (y < 10 || y > 117 ? '#3868c0' : grit(inks('#f8f4e8', '#fcfaf2', '#ece6d8'), x, y, 30))); p.rect(0, 12, 512, 2, '#3868c0'); for (let k = 1; k < 8; k++) { p.rect(k * 64, 84, 2, 34, '#d83028'); p.words(`${k} TBSP`, k * 64, 74, 1, '#d83028'); } p.words('DIET BUTTER', 256, 24, 6, '#3868c0'); });
  art.wrapEnd = easel(128, 128, (p) => { p.all((x, y) => (x + y) % 128 < 4 || (x - y + 128) % 128 < 4 ? '#c8c0b0' : '#f4efe2'); p.disc(64, 64, 34, '#3868c0'); p.disc(64, 64, 30, '#f8f4e8'); p.words('1/4', 64, 46, 2, '#3868c0'); p.words('LB', 64, 66, 2, '#3868c0'); });
  art.wrapTop = easel(64, 64, (p) => p.all((x, y) => (x % 64 < 2 ? '#d8d0c0' : '#f8f4e8')));
  art.crowd = [0, 1, 2].map((beat) => easel(512, 64, (p) => { for (let k = 0; k < 16; k++) { const n = k * 9 + 4 + (k % 2 ? 0 : 1) * 9, up = (k * 5 + beat * 3) % 7 < (beat ? 3 : 1); if (k % 5 !== 3) fan(p, 16 + k * 32 + (n % 5) - 2, 63, n, up); } }));
  art.arrows = [-1, 1].map((way) => easel(128, 64, (p) => { p.all((x, y) => { const u = way > 0 ? x : 127 - x, d = (u + Math.abs(y - 32) * 0.9) % 42; return d < 20 ? '#a04818' : '#fcf0b0'; }); p.frame(0, 0, 128, 64, 4, '#5c2408'); }));
  return art;
};
const BUTTER = warm('#a86818', '#cc9428', '#ecc040', '#f8dc68', '#fcf0b4'), RICH = warm('#985810', '#b87c1c', '#d8a430', '#ecc448', '#f8e084'), PALE = warm('#b87c24', '#dcac40', '#f4d468', '#fcec98', '#fffcdc'), GROOVE = warm('#804810', '#985c14', '#b87820', '#c89030', '#d8a848'), TOAST = '#b87440', GLASS = '#a85820';

// Syrup puddles, in the corners: where (part of the way between two names), how far right, how big
const PUDDLES = () => { const { at } = course; return [[at.over + 20, 62, 34], [at.past + 26, -58, 36], [at.slot + 6, -62, 36], [at.last - 4, 58, 34]].map(([k, m, r]) => ({ at: k, m, r })); };
// Blueberries: where they cross, which way, and when. They take so many seconds from cave to cave, every so often
const CROSSINGS = () => { const { at } = course; return [{ at: at.caves + 52, way: 1, late: 0 }, { at: at.hairpin + 52, way: -1, late: 0.45 }, { at: at.hairpin + 92, way: 1, late: 0.1 }]; };
const BERRY = { r: 36, every: 6.4, ride: 3.1, from: 236 };
// The last lap: streams down the road (from, to, how far right, half as wide as), and lumps that come down
const STREAMS = () => { const { at } = course, N = at.end; return [[at.start + 26, at.start + 120, 0, 40], [at.bumps + 4, at.bumps + 84, 46, 34], [at.drop + 64, at.slot - 34, -44, 34], [at.caves - 92, at.caves - 48, 44, 34], [at.hairpin + 108, at.hairpin + 128, 0, 34], [at.last + 92, N - 20, 42, 38]].map(([from, to, m, wide]) => ({ from, to, m, wide })); };
const LUMPS = () => { const { at } = course; return [[at.start + 142, 64], [at.start + 176, -60], [at.bumps + 128, -56], [at.slot + 62, 62], [at.caves + 20, -58], [at.last + 40, 60]].map(([k, m], n) => ({ at: k, m, n, r: 44, turn: n * 1.3 })); };

// ---- Building it ----
const buildCanyon = (t) => {
  const art = paintAll(), w = builder(), random = randomFrom(12), { path, N, course: { at } } = t, point = (k) => path[((k % N) + N) % N], sparse = path.filter((_, k) => k % 4 === 0);
  at.end = N;
  const on = (k, m, up = 0) => { const p = point(Math.floor(k)), more = (k - Math.floor(k)) * STEP, c = Math.cos(p.angle), s = Math.sin(p.angle); return [p.x + c * more - s * m, p.y + s * more + c * m, p.z + up]; };
  const roadAt = (x, y) => sparse.reduce((best, p) => Math.min(best, (p.x - x) ** 2 + (p.y - y) ** 2), 1e12) ** 0.5; // how far the nearest road is
  path.forEach((p) => { p.room = [SIDE, SIDE]; });
  t.onRoad = (x, y, over, z) => Math.abs(t.offTrack(x, y, z)) < HALF + (over || 0) + 4;
  t.jumps = [{ lip: at.drop, land: at.drop + 62, pad: at.drop - PAD, safe: true }]; // (safe: there's road under all of it)
  const strip = (from, to, lines, skins) => { // (as in rodeo.js)
    const cuts = new Set([to]);
    for (let k = from; k < to; k++) if ((k - from) % 4 === 0 || point(k).lip || point(k - 1).lip) cuts.add(k);
    const list = [...cuts].sort((a, b) => a - b), rib = (k) => lines(k).map(([m, up]) => on(k, m, up));
    let was = rib(from);
    for (let n = 1; n < list.length; n++) {
      const now = rib(list[n]), v1 = list[n - 1] * STEP, v2 = list[n] * STEP;
      skins.forEach((s, j) => { if (s) { const { art: a, across: [u1, u2], turned, ...more } = s; w.quad(was[j], now[j], now[j + 1], was[j + 1], a, turned ? [[u1, v1], [u1, v2], [u2, v2], [u2, v1]] : [[v1, u1], [v2, u1], [v2, u2], [v1, u2]], more); } });
      was = now;
    }
  };
  // A cut face of butter, lit by which way it looks
  const cut = (a, b, c, d, u1, u2, flat) => {
    const e = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], f = [d[0] - b[0], d[1] - b[1], d[2] - b[2]], n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n) || 1;
    const tone = clamp(Math.round(1.9 - (n[0] * -0.55 + n[1] * -0.45 + n[2] * 0.7) / l * 3.4), 0, 5);
    if (flat ?? Math.abs(n[2]) / l > 0.7) w.quad(a, b, c, d, art.top[1], [a, b, c, d].map(([x, y]) => [x + 512, y + 512]));
    else w.quad(a, b, c, d, art.cliff[tone][0], [[u1, 1024 - a[2]], [u2, 1024 - b[2]], [u2, 1024 - c[2]], [u1, 1024 - d[2]]]);
  };

  // ---- The canyon's sides ----
  const inBridge = (k) => k >= at.bridge && k < at.over, atFalls = (k) => k >= at.falls && k < at.past, onCake = (k) => k >= at.cake && k < at.drop + 1;
  const SLAB = 5;
  const noise = (k, side, n) => rough(k * 0.62 + n * 31 + 200, side * 40 + 90 + n * 17, 9) - 0.5;
  const profile = (k, side) => { // from the foot of the cliff to the top and some way past it, as [x, y, z]
    const z = point(k).z, rim = on(k, side * (SIDE + 62)), top = plateau(rim[0], rim[1]), h = top - z, j = (n, much) => noise(k, side, n) * much * clamp(Math.abs(h) / 120, 0, 1);
    const list = [[SIDE + 2, 0], [SIDE + 16 + j(1, 20), h * 0.34], [SIDE + 32 + j(2, 18), h * 0.37], [SIDE + 40 + j(3, 20), h * 0.7], [SIDE + 54 + j(4, 14), h * 0.73], [SIDE + 62 + j(5, 12), h]].map(([m, up]) => on(k, side * m, up));
    let far = list[5];
    for (const e of [280, 220, 160, 110, 80]) { const p = on(k, side * (SIDE + e)); if (roadAt(p[0], p[1]) > SIDE + Math.min(e, 90) - 12) { far = [p[0], p[1], plateau(p[0], p[1])]; break; } }
    return { list: [...list, far], h };
  };
  for (const side of [-1, 1]) {
    let was = null;
    const stops = [...new Set([...Array.from({ length: Math.ceil(N / SLAB) }, (_, n) => n * SLAB), at.bridge, at.over, at.falls, at.past, at.cake, at.drop + 2, N])].sort((a, b) => a - b); let a = 0;
    for (const at2 of stops) {
      const now = profile(at2 % N, side);
      if (was && !inBridge(a) && !inBridge(at2 - 1) && !(a >= at.cake && a < at.drop + 2)) for (let j = 0; j < 6; j++) {
        if (side > 0 && atFalls(a) && j > 4) continue;
        const [p, q, r, s] = side > 0 ? [was.list[j], now.list[j], now.list[j + 1], was.list[j + 1]] : [now.list[j], was.list[j], was.list[j + 1], now.list[j + 1]];
        cut(p, q, r, s, side > 0 ? a * STEP : at2 * STEP, side > 0 ? at2 * STEP : a * STEP, j === 5 ? true : undefined);
      }
      was = now; a = at2;
    }
  }
  // Where the sides stop (at the bridge), you see the butter cut through
  for (const k of [at.bridge, at.over]) for (const side of [-1, 1]) {
    const { list, h } = profile(k, side), out = list[6], z = list[0][2]; if (h < 8) continue;
    for (let j = 0; j < 5; j++) { const [p, q] = [list[j], list[j + 1]], u = (v) => Math.hypot(v[0] - out[0], v[1] - out[1]); w.quad(p, [out[0], out[1], p[2]], [out[0], out[1], q[2]], q, art.cliff[2][0], [[u(p), 1024 - p[2]], [0, 1024 - p[2]], [0, 1024 - q[2]], [u(q), 1024 - q[2]]], { two: true }); }
    w.quad(list[0], [out[0], out[1], z], [out[0], out[1], DEEP], [list[0][0], list[0][1], DEEP], art.cliff[3][0], [[200, 1024 - z], [0, 1024 - z], [0, 1024 - DEEP], [200, 1024 - DEEP]], { two: true });
  }
  const low = (k, side) => profile(((k % N) + N) % N, side).h < 70;
  // ---- The road ----
  const road = (from, to, top) => strip(from, to, () => [[-SIDE - 3, 2], [-HALF, 0], [HALF, 0], [SIDE + 3, 2]], [{ art: art.verge, across: [0, 40], turned: true }, { art: top, across: [0, 255], turned: true }, { art: art.verge, across: [0, 40], turned: true }]);
  const pad = at.drop - PAD;
  road(0, at.bridge, art.road); road(at.over, pad, art.road); road(pad, at.drop, art.pads[0]); road(at.drop + 1, N, art.road);
  strip(at.bridge, at.over, () => [[-SIDE - 10, -40], [-SIDE - 10, 15], [-SIDE + 2, 15], [-SIDE + 2, 0], [SIDE - 2, 0], [SIDE - 2, 15], [SIDE + 10, 15], [SIDE + 10, -40], [-SIDE - 10, -40]],
    [{ art: art.waffle, across: [63, 0] }, { art: art.waffle, across: [0, 8] }, { art: art.waffle, across: [0, 23] }, { art: art.bridge, across: [0, 255], turned: true }, { art: art.waffle, across: [23, 0] }, { art: art.waffle, across: [0, 8] }, { art: art.waffle, across: [0, 63] }, { art: art.waffle, across: [0, 255], turned: true, light: 5 }]);
  for (const [k, way] of [[at.bridge, 1], [at.over, -1]]) { const a = on(k, way * (SIDE + 64)), b = on(k, -way * (SIDE + 64)); w.wall(a, b, DEEP, a[2] - 0.5, art.cliff[3][0], { high: 130 }); }
  for (let k = at.bridge + 9; k < at.over - 4; k += 17) for (const m of [-1, 1]) { const [x, y, z] = on(k, m * (SIDE - 24)); w.shape([tube([x, y, DEEP], [x, y, z - 38], 24, skinOf('#d89848'), 30)]); }
  // A curb of butter pats wherever there's no cliff to hold you in
  for (const side of [-1, 1]) for (let k = 0; k < N; k += 4) {
    if (inBridge(k) || inBridge(k + 3) || onCake(k) || k === at.drop + 1 || !(low(k, side) || low(k + 4, side))) continue;
    const e = k < at.drop && k + 4 > at.drop ? at.drop : k + 4, list = [k, e].map((q) => [[SIDE, 0], [SIDE, 20], [SIDE + 16, 20], [SIDE + 16, -12]].map(([m, up]) => on(q, side * m, up)));
    for (let j = 0; j < 3; j++) { const [a, b] = list, u = k * STEP, v = e * STEP, rows = [[31, 0], [2, 8], [0, 31]][j]; const c = side > 0 ? [a[j], b[j], b[j + 1], a[j + 1]] : [b[j], a[j], a[j + 1], b[j + 1]], [u1, u2] = side > 0 ? [u, v] : [v, u]; w.quad(...c, art.curb, [[u1, rows[0]], [u2, rows[0]], [u2, rows[1]], [u1, rows[1]]]); }
  }

  // ---- The top of the butter, and the river ----
  const CELL2 = 100, FINE = 25, size = t.size, zs = new Map(), high = (x, y) => { const key = (x + 2000) * 16384 + y; if (!zs.has(key)) zs.set(key, { z: plateau(x, y) - 3, off: roadAt(x, y), wet: wetAt(x, y) }); return zs.get(key); };
  const spans = path.filter((_, k) => (k > at.bridge - 30 && k < at.over + 30) || (k > at.cake - 30 && k < at.cake + 12) || (k > at.drop - 12 && k < at.drop + 40)), byBridge = (x, y) => spans.some((p) => Math.hypot(p.x - x, p.y - y) < SIDE + 330);
  const roadZ = (x, y) => { let best = 1e12, z = 0; for (const p of sparse) { const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < best) { best = d; z = p.z; } } return z; };
  const ground = (x, y, s, clear) => { // one square of it
    const c = [[x, y], [x + s, y], [x + s, y + s], [x, y + s]], v = c.map(([a, b]) => high(a, b)), zz = v.map((o) => o.z);
    if (v.every((o) => o.z < LEVEL - 20) || v.some((o, n) => o.off < clear && o.z > roadZ(...c[n]) - 70)) return; // (it can pass beneath a bridge)
    const corners = c.map(([a, b], n) => [a, b, zz[n]]);
    if (Math.max(...zz) - Math.min(...zz) > s * 0.9) { // (steep: the cliffs along the river)
      const along = (p) => p[0] + p[1]; for (const tri of [[0, 1, 2], [0, 2, 3]]) { const [a, b, d] = tri.map((n) => corners[n]); w.quad(a, b, d, d, art.cliff[2 + (Math.floor(x / 100) + Math.floor(y / 100) & 1)][0], [a, b, d, d].map((p) => [along(p) * 0.7 + 400, 1024 - p[2]])); }
    } else w.quad(...corners, art.top[1], corners.map(([a, b]) => [a + 512, b + 512]));
  };
  for (let y = -900; y < size + 900; y += CELL2) for (let x = -900; x < size + 900; x += CELL2) {
    const c = [[x, y], [x + CELL2, y], [x + CELL2, y + CELL2], [x, y + CELL2]], close = byBridge(x + 50, y + 50);
    if (close || c.some(([a, b]) => high(a, b).wet < 60 || high(a, b).off < SIDE + 74)) w.quad(...c.map(([a, b]) => [a, b, LEVEL]), art.river[0], c.map(([a, b]) => [a * 0.9 + 400, 4000 + b * 0.9]));
    if (close) for (let j = 0; j < CELL2; j += FINE) for (let i = 0; i < CELL2; i += FINE) ground(x + i, y + j, FINE, SIDE + 14); else ground(x, y, CELL2, SIDE + 74);
  }

  // ---- Pancakes ----
  const stack = (x, y, z, r, many, { thick = 46, around = 20, pat = true, drip = true, neat = 1 } = {}) => {
    const spot = (cx, cy, a, rr, up) => [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, up];
    const hang = Math.min(128, many * thick * (many * thick < 60 ? 0.65 : 1)); let cx = x, cy = y, rr = r;
    for (let j = 0; j < many; j++) {
      const last = j === many - 1; cx = x + (last ? 0 : (random() - 0.5) * r * 0.09 * neat); cy = y + (last ? 0 : (random() - 0.5) * r * 0.09 * neat); rr = r * (last ? 1 : 0.97 + random() * 0.07);
      const low2 = z + j * thick, up = low2 + thick;
      for (let n = 0; n < around; n++) {
        const a = n / around * TAU, b = (n + 1) / around * TAU, u1 = n * 1024 / around, u2 = (n + 1) * 1024 / around, light = clamp(Math.round(7.2 + Math.cos((a + b) / 2 - 3.8) * 1.5), 5, 9);
        for (const [z1, z2, r1, r2, v1, v2] of [[low2, low2 + thick / 2, 0.97, 1, 63, 32], [low2 + thick / 2, up, 1, 0.97, 32, 0]]) w.quad(spot(cx, cy, b, rr * r2, z2), spot(cx, cy, a, rr * r2, z2), spot(cx, cy, a, rr * r1, z1), spot(cx, cy, b, rr * r1, z1), art.cakeSide, [[u2, v2], [u1, v2], [u1, v1], [u2, v1]], { light });
        if (thick > 20 && j) w.quad(spot(cx, cy, a, rr * 0.97, low2), spot(cx, cy, b, rr * 0.97, low2), spot(cx, cy, b, rr * 0.7, low2), spot(cx, cy, a, rr * 0.7, low2), art.cakeSide, [[u1, 62], [u2, 62], [u2, 40], [u1, 40]], { light: 4, two: true }); // (its underside, where it sticks out)
        const uv = (q, d) => [128 + Math.cos(q) * d, 128 + Math.sin(q) * d];
        w.quad([cx, cy, up], spot(cx, cy, a, rr * 0.97, up), spot(cx, cy, b, rr * 0.97, up), [cx, cy, up], art.cakeTop, [[128, 128], uv(a, 127), uv(b, 127), [128, 128]]);
        if (last && drip) w.quad(spot(cx, cy, b, rr * 1.012, up + 1), spot(cx, cy, a, rr * 1.012, up + 1), spot(cx, cy, a, rr * 1.03, up - hang), spot(cx, cy, b, rr * 1.03, up - hang), art.drip, [[u2 * 0.5, 0], [u1 * 0.5, 0], [u1 * 0.5, 127], [u2 * 0.5, 127]]);
      }
    }
    const top = z + many * thick;
    if (pat) { const s = r * 0.24, yaw = random() * 3; w.shape([ball([x, y, top], [s * 2, s * 1.8, 5], BUTTER, yaw), block([x, y, top + s * 0.3], [s, s, s * 0.3], PALE, yaw)]); }
  };
  stack(CAKE.x, CAKE.y, CAKE.high - 3 - CAKE.many * 47, CAKE.r, CAKE.many, { thick: 47, around: 36, pat: false, neat: 0.6 });
  t.cake = { k1: at.cake, k2: at.drop };
  // What goes on top of pancakes. A blueberry has its little crown, turned toward whoever's driving; a strawberry stands on its tip, leaves up
  const BLUE = skinOf('#4058b8'), BLOOM = skinOf('#8098e0'), INKY = skinOf('#20285c'), RED = skinOf('#d83038'), LEAF = skinOf('#48a040'), SEED = skinOf('#f8d870'), CREAM = skinOf('#fcf4e0');
  const blueberry = (x, y, z, r, yaw) => { // (yaw: which way its crown looks)
    const n = [Math.cos(yaw) * 0.8, Math.sin(yaw) * 0.8, 0.6], c = [x, y, z + r * 0.92], q = (far) => c.map((v, k) => v + n[k] * r * far);
    const side = [-Math.sin(yaw), Math.cos(yaw), 0], up = [n[1] * side[2] - n[2] * side[1], n[2] * side[0] - n[0] * side[2], n[0] * side[1] - n[1] * side[0]];
    const star = [0, 1, 2, 3, 4].map((m) => { const b = m / 5 * TAU, out = (far, wide) => c.map((v, k) => v + (n[k] * far + (side[k] * Math.sin(b) + up[k] * Math.cos(b)) * wide) * r); return tube(out(0.93, 0.2), out(0.99, 0.6), r * 0.2, BLOOM, r * 0.03); });
    w.shape([ball(c, [r, r, r * 0.92], BLUE, yaw), ...star, tube(q(0.85), q(1.07), r * 0.27, INKY, r * 0.24)]);
  };
  const strawberry = (x, y, z, r) => {
    const top = z + r * 1.7, parts = [tube([x, y, z], [x, y, top - r * 0.2], r * 0.35, RED, r * 0.98), ball([x, y, top - r * 0.2], [r, r, r * 0.55], RED), tube([x, y, top + r * 0.36], [x, y, top + r * 0.75], r * 0.14, LEAF, r * 0.1)];
    for (let n = 0; n < 5; n++) { const b = n / 5 * TAU; parts.push(tube([x, y, top + r * 0.4], [x + Math.cos(b) * r * 1.1, y + Math.sin(b) * r * 1.1, top + r * 0.12], r * 0.32, LEAF, r * 0.05)); }
    for (let n = 0; n < 8; n++) { const b = n / 8 * TAU, h = n % 2 ? 0.55 : 1.05, m = (0.35 + 0.63 * h / 1.5) * r; parts.push(block([x + Math.cos(b) * m, y + Math.sin(b) * m, z + h * r], [r * 0.12, r * 0.12, r * 0.15], SEED, b)); }
    w.shape(parts);
  };
  const cream = (x, y, z, r) => w.shape([ball([x, y, z + r * 0.2], [r, r, r * 0.42], CREAM), ball([x, y, z + r * 0.62], [r * 0.7, r * 0.7, r * 0.34], CREAM), tube([x, y, z + r * 0.8], [x, y, z + r * 1.35], r * 0.42, CREAM, r * 0.04)]);
  // Along both sides of the road up here: little stacks, cream with a strawberry in it, and handfuls of blueberries
  for (const m of [-1, 1]) { for (let k = at.cake + 5, n = m > 0 ? 0 : 2; k < at.drop - 3; k += 7, n++) {
    const put = (along, out) => on(k + along / STEP, m * (SIDE + out)), back = point(k).angle + Math.PI + m * 0.6;
    if (n % 4 === 0) { const [x, y, z] = put(0, 26); stack(x, y, z - 1, 27, 4, { thick: 9, around: 10, pat: false }); w.shape([block([x, y, z + 39], [10, 10, 4], PALE, k)]); }
    else if (n % 4 === 2) { const [x, y, z] = put(0, 24); cream(x, y, z, 25); strawberry(x, y, z + 12, 15); }
    else for (const [along, out, r, up] of [[-15, 17, 14.5, 0], [14, 19, 15, 0], [0, 38, 15, 0], [0, 25, 14.5, 21]]) blueberry(...put(along, out).map((v, i) => (i === 2 ? v + up : v)), r, back + along * 0.03);
  }
    const c = on((at.cake + at.drop) / 2, m * 290); w.shape([ball([c[0], c[1], CAKE.high], [130, 110, 6], BUTTER, 0.3), block([c[0], c[1], CAKE.high + 26], [66, 66, 26], PALE, 0.4 * m)]); }
  const free = (x, y, r) => roadAt(x, y) > SIDE + r + 60 && wetAt(x, y) > r + 40 && Math.hypot(x - CAKE.x, y - CAKE.y) > CAKE.r + 260 + r;
  t.stacks = [];
  for (const [x, y, r, many] of [[2900, 4160, 190, 9], [2300, 4220, 130, 6], [3050, 2300, 250, 10], [1900, 2050, 260, 9], [2650, 3550, 170, 7], [1450, 3300, 130, 8], [4980, 4260, 200, 7], [5120, 2900, 230, 9], [4700, 1000, 240, 11], [2300, 5180, 170, 8], [3500, 5220, 210, 6], [420, 1700, 200, 9], [300, 3300, 200, 7], [1900, 480, 190, 8], [4900, 2000, 200, 6], [2350, 2700, 150, 5], [3000, 420, 200, 7]]) {
    const z = Math.min(...[0, 1, 2, 3].map((n) => plateau(x + Math.cos(n * TAU / 4) * r, y + Math.sin(n * TAU / 4) * r))) - 8;
    if (!free(x, y, r)) continue;
    stack(x, y, z, r, many, { around: 14 }); t.stacks.push([x, y, z + many * 46]);
  }
  { const [x, y] = [3560, 3820]; stack(x, y, LEVEL - 20, 150, 4, { around: 14 }); t.stacks.push([x, y, 100]); } // an island in the lake

  // ---- The falls ----
  // The road goes behind them, under a shelf of butter. The syrup comes over its edge from a jug lying up on top
  const SHELF = 126, OUT = SIDE + 62, brow = (k) => point(k).z + SHELF, crown = Math.max(...[at.falls, at.past].map((k) => brow(k))) + 90;
  for (let k = at.falls; k < at.past; k += 4) {
    const e = Math.min(at.past, k + 4), u1 = k * STEP, u2 = e * STEP, R = (q, m, z) => { const p = on(q, m); return [p[0], p[1], z]; }, h1 = brow(k), h2 = brow(e);
    w.quad(R(e, -SIDE - 60, h2), R(k, -SIDE - 60, h1), R(k, OUT - 6, h1 + 18), R(e, OUT - 6, h2 + 18), art.top[4], [[u2, 0], [u1, 0], [u1, 400], [u2, 400]].map(([a, b]) => [b, a])); // its underside
    w.quad(R(k, OUT - 6, h1 + 18), R(e, OUT - 6, h2 + 18), R(e, OUT - 6, crown), R(k, OUT - 6, crown), art.cliff[2][0], [[u1, 1024 - h1], [u2, 1024 - h2], [u2, 1024 - crown], [u1, 1024 - crown]], { two: true }); // its edge
    w.quad(R(k, -SIDE - 220, crown), R(e, -SIDE - 220, crown), R(e, OUT - 6, crown), R(k, OUT - 6, crown), art.top[1], [[u1, 0], [u2, 0], [u2, 480], [u1, 480]]);
    w.quad(R(k, OUT, crown + 4), R(e, OUT, crown + 4), R(e, OUT + 10, LEVEL), R(k, OUT + 10, LEVEL), art.fall[0], [[u1, 0], [u2, 0], [u2, crown - LEVEL], [u1, crown - LEVEL]], { two: true });
    w.quad(R(k, OUT - 30, crown + 3), R(e, OUT - 30, crown + 3), R(e, OUT, crown + 4), R(k, OUT, crown + 4), art.river[0], [[u1, 0], [u2, 0], [u2, 30], [u1, 30]]);
    w.quad(R(k, OUT - 24, LEVEL + 3), R(e, OUT - 24, LEVEL + 3), R(e, OUT + 60, LEVEL + 3), R(k, OUT + 60, LEVEL + 3), art.foam[0], [[u1, 0], [u2, 0], [u2, 64], [u1, 64]]);
  }
  for (const [k, way] of [[at.falls, 1], [at.past, -1]]) { // the shelf's two ends: an arch of butter to drive through
    const face = (m1, m2, z1, z2) => { const a = on(k, m1 * way), b = on(k, m2 * way); w.wall(a, b, z1, z2, art.cliff[way > 0 ? 2 : 3][0], { high: z2 - z1 }); }, h = brow(k);
    face(-OUT + 6, OUT - 6, h, crown);
    const left = on(k, -SIDE - 220), edge2 = on(k, -OUT + 6), [a, b] = way > 0 ? [left, edge2] : [edge2, left]; w.wall(a, b, h - 200, crown, art.cliff[way > 0 ? 2 : 3][0], { high: crown - h + 200 });
    const post = on(k + way * 2, OUT - 28); w.shape([tube([post[0], post[1], DEEP], [post[0], post[1], h + 30], 20, RICH, 27)]); // and a pillar at the edge
  }
  { const k = Math.round((at.falls + at.past) / 2); for (const q of [-18, 18]) { const post = on(k + q, OUT - 28); w.shape([tube([post[0], post[1], DEEP], [post[0], post[1], brow(k + q) + 24], 17, RICH, 24)]); }
    const p = point(k), R = (m, f, up) => { const q = on(k, m); return [q[0] + Math.cos(p.angle) * f, q[1] + Math.sin(p.angle) * f, crown + up]; }, glass = skinOf(GLASS), cap = skinOf('#d83028'), white = skinOf('#f8f0dc');
    w.shape([tube(R(-230, 0, 190), R(20, 0, 128), 118, glass), ball(R(-230, 0, 190), [60, 116, 116], glass, p.angle + Math.PI / 2), tube(R(20, 0, 128), R(118, 0, 74), 118, glass, 44), tube(R(118, 0, 74), R(168, 0, 50), 42, glass), tube(R(164, 0, 52), R(184, 0, 42), 50, cap),
      tube(R(-150, 0, 172), R(-50, 0, 147), 121, white), tube(R(-120, 0, 166), R(-80, 0, 156), 122.5, cap), tube(R(60, 0, 190), R(70, 0, 262), 15, glass), tube(R(70, 0, 262), R(-60, 0, 300), 15, glass), tube(R(-60, 0, 300), R(-90, 0, 262), 15, glass), ball(R(-120, -130, 10), [90, 60, 50], BUTTER), ball(R(-120, 130, 10), [90, 60, 50], BUTTER)]);
    t.spout = R(184, 0, 40); t.brink = R(OUT - 4, 0, 2); }

  // And thinner ones, running down the cliffs from ledge to ledge on the outside of the corners
  for (const [k0, wide] of [[at.cows - 14, 14], [at.cows + 20, 8], [at.slot + 30, 16], [at.slot + 62, 8], [at.caves + 46, 14], [at.hairpin + 52, 16], [at.last + 70, 12]]) {
    const side = point(k0 + 4).bend > 0 ? -1 : 1;
    for (let k = k0; k < k0 + wide; k += 2) {
      const [p, q] = [k, k + 2].map((e) => profile(e % N, side).list.slice(0, 6).map((v, j) => { const c = on(e, 0), d = Math.hypot(v[0] - c[0], v[1] - c[1]), m = 1 - (j === 5 ? 6 : 13) / d; return [c[0] + (v[0] - c[0]) * m, c[1] + (v[1] - c[1]) * m, v[2] + (j === 5 ? 5 : 3)]; }));
      for (let j = 0, run = 0; j < 5; j++) { const long = Math.hypot(p[j][0] - p[j + 1][0], p[j][1] - p[j + 1][1], p[j][2] - p[j + 1][2]), u = (k - k0) * STEP, v1 = 1024 - run, v2 = v1 - long; run += long; w.quad(p[j + 1], q[j + 1], q[j], p[j], art.fall[0], [[u, v2], [u + 16, v2], [u + 16, v1], [u, v1]], { two: true }); }
    }
    const [x, y, z] = on(k0 + wide / 2, side * (SIDE + 2)), pool = ball([x, y, z + 2], [wide * 5, 24, 3], skinOf('#7c3410'), point(k0 + (wide >> 1)).angle); w.shape([pool]);
  }

  // ---- Carved cows ----
  const face = (x, y, z, yaw, s, kind) => { // a cow's head, this big, coming out of the cliff
    const [f, r] = facing(yaw), q = (a, m, up) => [x + (f[0] * a + r[0] * m) * s, y + (f[1] * a + r[1] * m) * s, z + up * s], b = BUTTER, l = PALE, d = GROOVE, S = (...v) => v.map((n) => n * s);
    w.shape([ball(q(0, 0, 0), S(70, 62, 78), b, yaw), ball(q(-50, 0, -60), S(70, 92, 110), b, yaw), tube(q(20, 0, -14), q(84, 0, -40), 46 * s, b, 38 * s), ball(q(88, 0, -42), S(24, 46, 34), l, yaw), ball(q(18, 0, 66), S(34, 32, 20), l, yaw), block(q(88, 0, -66), S(14, 26, 4), d, yaw)]);
    for (const m of [-1, 1]) {
      w.shape([ball(q(-6, m * 84, 18), S(14, 40, 20), b, yaw, 0, m * 0.35), ball(q(4, m * 84, 17), S(8, 26, 12), d, yaw, 0, m * 0.35), ball(q(54, m * 34, 16), S(14, 13, 15), l, yaw), ball(q(64, m * 35, 14), S(7, 7, 9), d, yaw), ball(q(109, m * 17, -38), S(5, 9, 8), d, yaw), block(q(54, m * 34, 36), S(14, 17, 4), b, yaw, 0, m * 0.25)]);
      if (kind !== 2) w.shape([tube(q(-4, m * 44, 58), q(-2, m * 80, 78), 13 * s, l, 11 * s), tube(q(-2, m * 78, 76), q(8, m * 92, 120), 11 * s, l, 3 * s)]);
    }
    if (kind === 1) w.shape([tube(q(-8, 0, 62), q(-8, 0, 70), 82 * s, b), tube(q(-8, 0, 70), q(-8, 0, 124), 50 * s, b, 42 * s), tube(q(-8, 0, 70), q(-8, 0, 84), 51 * s, d)]); // one in a cowboy hat
    if (kind === 3) for (const m of [-1, 1]) w.shape([tube(q(70, m * 33, 14), q(73, m * 33, 14), 24 * s, d), tube(q(73, m * 33, 14), q(75, m * 33, 14), 18 * s, l)]); // and one in glasses
    if (kind === 2) for (let n = 0; n < 5; n++) w.shape([ball(q(-6, -44 + n * 22, 76 + (n % 2) * 12), S(24, 20, 22), l)]); // one with a perm
  };
  { const x = 4330, yaw = Math.PI + 0.06; for (let n = 0; n < 4; n++) { const y = 4430 + n * 205, z = plateau(x, y) + 84 + [0, 24, 8, 18][n]; w.shape([ball([x + 90, y, z - 110], [130, 120, 150], BUTTER)]); face(x, y, z, yaw + (n - 1.5) * 0.1, 1.18, n); } }

  // ---- Odds and ends ----
  const stick = (x, y, z, yaw, long, s = 1) => { // a stick of butter, still in its wrapper, half unwrapped at one end
    const [f, r] = facing(yaw), q = (a, m, up) => [x + f[0] * a + r[0] * m, y + f[1] * a + r[1] * m, z + up], wide = 62 * s, tall = 124 * s, ring = [[-long, -wide], [long, -wide], [long, wide], [-long, wide]];
    ring.forEach((c, n) => { const e = ring[(n + 1) % 4]; w.wall(q(...e, 0), q(...c, 0), z, z + tall, n % 2 ? art.wrapEnd : art.wrap, { wide: n % 2 ? 127.9 : 511.9, high: 127.9, more: { light: [7, 6, 8, 8][n] } }); });
    w.quad(...ring.map((c) => q(...c, tall)), art.wrapTop, [[0, 0], [long * 2, 0], [long * 2, 124], [0, 124]]);
    w.shape([block(q(long + 40 * s, 0, tall * 0.46), [44 * s, wide * 0.94, tall * 0.46], BUTTER, yaw)]);
  };
  const rimAt = (k, side, out = 130) => { const p = on(k, side * (SIDE + out)); return [p[0], p[1], plateau(p[0], p[1]) - 4]; };
  for (const [k, side, s] of [[at.start + 66, -1, 1.25], [at.last + 30, -1, 1], [at.slot + 110, 1, 1.1], [at.bumps + 40, -1, 1]]) { const [x, y, z] = rimAt(k, side, 150); stick(x, y, z, point(k).angle + (side < 0 ? 0 : Math.PI) + 0.05, 250 * s, s); }
  const knife = (x, y, z, yaw, lean, s = 1) => { const [, , up] = facing(yaw, lean), q = (d, n = 0) => [x + up[0] * d * s, y + up[1] * d * s, z + up[2] * d * s + n]; w.shape([block(q(110), [9 * s, 46 * s, 150 * s], skinOf('#c8d0dc'), yaw, lean), ball(q(262), [9 * s, 44 * s, 20 * s], skinOf('#c8d0dc'), yaw, lean), tube(q(262), q(300), 20 * s, skinOf('#98a0b0')), tube(q(298), q(520), 25 * s, skinOf('#8c3c20'), 32 * s), ...[340, 410, 480].map((d) => tube(q(d), q(d + 9), 33 * s, skinOf('#e0c080')))]); }; // stuck in the top of a cliff
  for (const [k, side, yaw, lean, s] of [[at.start + 178, -1, 1.2, 0.3, 0.9], [at.caves - 66, 1, 2.6, -0.28, 0.8], [at.last + 84, 1, 0.4, 0.3, 0.8]]) { const [x, y, z] = rimAt(k, side, 170); knife(x, y, z, yaw, lean, s); }
  // People and cows up on the rim, come to watch, near the start and over the narrow part
  t.watching = [[at.end - 92, -1, 9], [at.start + 20, 1, 9], [at.start + 112, 1, 7], [at.caves + 26, 1, 7], [at.last + 24, 1, 7]];
  for (const [k0, side, many] of t.watching) for (let n = 0; n < many; n++) { const [k, e] = [k0 + n * 4, k0 + n * 4 + 4], spot = (q) => on(q, side * (SIDE + 72)), [p, q] = side < 0 ? [spot(k), spot(e)] : [spot(e), spot(k)], u = (side < 0 ? n : many - n) * 48 + k0 * 32, z1 = plateau(p[0], p[1]) - 8, z2 = plateau(q[0], q[1]) - 8; w.quad([p[0], p[1], z1 + 66], [q[0], q[1], z2 + 66], [q[0], q[1], z2], [p[0], p[1], z1], art.crowd[(n >> 2) % 3], [[u, 0], [u + 48, 0], [u + 48, 63.9], [u, 63.9]], { two: true }); }
  // Crumbs at the foot of the cliffs, and now and then some topping that slid off: blueberries and a strawberry, in a spoonful of cream
  for (let k = 14, n = 0; k < N; k += 13) for (const side of [-1, 1]) {
    if (inBridge(k - 6) || inBridge(k + 6) || (k > at.cake - 8 && k < at.drop + 8) || (side > 0 && atFalls(k)) || low(k, side)) continue;
    if (++n % 15 === 7 && !CROSSINGS().some((o) => Math.abs(o.at - k) < 16)) {
      const put = (along, out) => on(k + along / STEP, side * (SIDE + out)), back = point(k).angle + Math.PI + side * 0.6, [x, y, z] = put(0, 2);
      w.shape([ball([x, y, z + 1], [34, 24, 7], CREAM, point(k).angle), ball([...put(12, 8).slice(0, 2), z + 5], [18, 15, 10], CREAM)]); strawberry(...put(14, 4).slice(0, 2), z + 8, 13);
      for (const [along, out, r] of [[-20, 0, 12], [-3, -10, 11], [-6, 9, 12]]) blueberry(...put(along, out).slice(0, 2), z + 5, r, back); continue;
    }
    if (random() < 0.62) continue;
    const [x, y, z] = on(k, side * (SIDE - 1 + random() * 8)), r = 9 + random() * 9;
    if (random() < 0.7) w.shape([block([x, y, z + r * 0.5], [r * 1.5, r * 1.2, r * 0.9], random() < 0.5 ? PALE : RICH, random() * 3, 0.2), block([x + 18, y + 12, z + 4], [8, 7, 7], BUTTER, random() * 3)]);
    else w.shape([block([x, y, z + r * 0.4], [r, r * 0.8, r * 0.6], skinOf(TOAST), random() * 3, 0.3)]);
  }
  // Arrows on the outside of the corners
  for (let k = 0, run = -1; k <= N; k++) {
    const sharp = k < N && Math.abs(point(k).bend) > 0.0017;
    if (sharp && run < 0) run = k;
    if (!sharp && run >= 0) { for (let j = run + 12; j < k - 6; j += 17) { if (j > at.cake - 30 && j < at.drop) continue; const p = point(j), way = p.bend > 0 ? 1 : -1, m = -way * (SIDE - 2), c = on(j, m), cx = Math.cos(p.angle) * 42, cy = Math.sin(p.angle) * 42, [a, b] = way > 0 ? [[c[0] - cx, c[1] - cy], [c[0] + cx, c[1] + cy]] : [[c[0] + cx, c[1] + cy], [c[0] - cx, c[1] - cy]]; w.wall(a, b, c[2] + 24, c[2] + 66, art.arrows[way > 0 ? 1 : 0], { wide: 127.9, high: 63.9, more: { two: true } }); w.shape([a, b].map(([x, y]) => tube([x, y, c[2] - 4], [x, y, c[2] + 72], 4, skinOf('#8c5424')))); } run = -1; }
  }
  // The start: the canyon's name between two sticks of butter, and the line
  { const a = on(0, -SIDE + 4), b = on(0, SIDE - 4), z = a[2]; for (const [p, q] of [[a, b], [b, a]]) w.wall(p, q, z + 150, z + 186, art.banner, { wide: 511.9, high: 63.9 }); w.shape([a, b].flatMap(([x, y]) => [block([x, y, z + 92], [13, 13, 104], BUTTER), block([x, y, z + 200], [18, 18, 7], PALE)]));
    w.quad(on(-2, -HALF, 0.8), on(2, -HALF, 0.8), on(2, HALF, 0.8), on(-2, HALF, 0.8), art.line, [[0, 31], [0, 0], [255, 0], [255, 31]]); }

  // ---- Flat on the road ----
  t.puddles = PUDDLES().map((o) => ({ ...o, ...t.beside(o.at, o.m) }));
  const starts = [0, at.over, at.drop + 1, N + 1], rib = (k) => { const n = starts.findIndex((v) => v > k) - 1, a = starts[n] + Math.floor((k - starts[n]) / 4) * 4; return [a, Math.min(a + 4, starts[n + 1] - 1)]; }; // (the road's made of flat pieces, four points long: whatever lies on it has to bend where they do, or it sinks in on a slope)
  const flatOn = (k, m, up) => { const [a, b] = rib(k), p = on(a, m, up), q = on(b, m, up), f = b > a ? (k - a) / (b - a) : 0; return p.map((v, n) => lerp(v, q[n], f)); };
  const lay = (k1, k2, m1, m2, picture, u, v, up = 0.9) => { for (let k = k1; k < k2 - 1e-6;) { const e = Math.min(k2, rib(k)[1] > k ? rib(k)[1] : k + 1), a = (k - k1) / (k2 - k1), b = (e - k1) / (k2 - k1); w.quad(flatOn(k, m1, up), flatOn(e, m1, up), flatOn(e, m2, up), flatOn(k, m2, up), picture, v ? [[0, a * v], [0, b * v], [u, b * v], [u, a * v]] : [[0, k * STEP], [0, e * STEP], [u, e * STEP], [u, k * STEP]]); k = e; } };
  for (const o of t.puddles) { const d = o.r / STEP; lay(o.at - d, o.at + d, o.m - o.r, o.m + o.r, art.puddle, 127.9, 127.9); }
  t.streams = STREAMS();
  for (const o of t.streams) lay(o.from, o.to, o.m - o.wide, o.m + o.wide, art.melt[0], 127.9, 0, 1.1);
  for (const o of CROSSINGS()) for (const side of [-1, 1]) { // the blueberries' caves
    const k = o.at, r = 62, a = on(k - r / STEP, side * (SIDE + 1)), b = on(k + r / STEP, side * (SIDE + 1)), z = point(Math.round(k)).z; const [p, q] = side < 0 ? [a, b] : [b, a];
    w.wall(p, q, z, z + r * 2, art.cave, { wide: 127.9, high: 127.9 });
  }

  // ---- What changes as it moves ----
  t.scene = w.finish();
  const frames = (list) => { const kinds = t.scene.kinds.filter((k) => k.art === list[0]).map((kind) => ({ kind, light: Number(Object.entries(list[0].lit).find(([, v]) => v === kind.levels)[0]) })); const all = kinds.map(({ light }) => list.map((a) => inLight(a, light))); return (n) => kinds.forEach(({ kind }, j) => { kind.levels = all[j][n]; kind.holes = list[n].holes; }); };
  t.show = { cliff: (() => { const all = art.cliff.map((list) => frames(list)); return (n) => all.forEach((f) => f(n)); })(), river: frames(art.river), fall: frames(art.fall), foam: frames(art.foam), pads: frames(art.pads), melt: frames(art.melt) };
  const crowd = t.scene.kinds.filter((k) => art.crowd.includes(k.art)).map((kind) => ({ kind, n: art.crowd.indexOf(kind.art) }));
  t.show.crowd = (n) => { for (const c of crowd) c.kind.levels = art.crowd[(c.n + n) % 3].levels; };
  t.place = (k) => { const lap = ((k % N) + N) % N; return lap > at.falls - 6 && lap < at.past + 4 ? 'falls' : lap > at.cake - 16 && lap < at.drop + 30 ? 'mesa' : 'canyon'; }; // (the song changes with it)
  t.view = createView();
};

// ---- What moves ----
const QUICK = 0.06;        // how much faster everyone is once it's melting (the streams are much faster than that)
const MELT = ['#f8d848', '#fcf0b0', '#e8b030'], SYRUP = ['#7c3410', '#984818', '#f0b060'];
const live = { crowd: 0, shake: 0, guide: null, rings: [], rockets: [], flash: null, spot: null, hurry: 1, rush: null }; // (what game.js looks at: see rodeo.js)
const stageCanyon = (t) => {
  const { N } = t, { at } = t.course, point = t.pathAt, lapped = (k) => ((k % N) + N) % N;
  const where = (k, m, up = 0) => { const n = Math.floor(k), f = k - n, a = point(n), b = point(n + 1); return { x: lerp(a.x, b.x, f) - Math.sin(a.angle) * m, y: lerp(a.y, b.y, f) + Math.cos(a.angle) * m, z: lerp(a.z, b.z, f) + up, angle: a.angle }; };
  const crossings = CROSSINGS(), lumps = LUMPS();
  let clock = 0, berries = [], fallen = [], cruise = 300;
  // A blueberry on its way across (or null, in between)
  const berryAt = (o, c) => { const u = (((c / BERRY.every + o.late) % 1) + 1) % 1 * BERRY.every; if (u > BERRY.ride) return null; const m = o.way * lerp(-BERRY.from, BERRY.from, u / BERRY.ride); return { ...where(o.at, m), m, at: o.at, way: o.way, u }; };
  // A lump comes down a moment before whoever's first would get there, lies on the road, and melts away
  const FALL = 0.9, WARN = 1.3, STAY = 16;
  const lumpAt = (o, time) => {
    if (live.rush === null) return null;
    const lands = live.rush + Math.max(1.6, o.at * STEP / (cruise * 1.02) - 1.5), age = time - lands;
    if (age < -WARN || age > STAY) return null;
    const p = where(o.at, o.m), part = clamp(age / STAY, 0, 1), size = o.r * (age < 0 ? 1 : 1 - part ** 2 * 0.6), drop = age < 0 ? Math.max(0, -age / FALL) : 0;
    return { ...o, ...p, age, r: size, tall: size * (1 - part * 0.55), up: drop < 1 ? 300 * (1 - (1 - drop) ** 2) : 300, side: Math.sign(o.m) * Math.min(1, drop) * 60, soon: clamp(1 + age / WARN, 0, 1) };
  };
  const splash = (bits, x, y, z, many, colors, fast = 110) => { for (let n = 0; n < many; n++) { const a = Math.random() * TAU, v = 30 + Math.random() * fast; bits.push({ x, y, z, up: 4 + Math.random() * 18, rise: 30 + Math.random() * 70, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.4 + Math.random() * 0.4, size: 2 + Math.random() * 4, color: colors[n % colors.length] }); } };

  const reset = () => { Object.assign(live, { shake: 0, rush: null, hurry: 1 }); for (const o of lumps) o.down = false; };
  const step = (dt, api) => {
    const { time, mode, field, tough, spinOut, hear, bounce, you, bits, lapOf, calm, top = 300 } = api, going = mode === 'race' || mode === 'finish';
    clock = time; cruise = top;
    live.shake = Math.max(0, live.shake - live.shake * 7 * dt - dt);
    if (live.rush === null && mode === 'race' && field.some((k) => lapOf(k) >= 3)) { live.rush = time; hear('melt', you); } // whoever's first starts the last lap
    live.hurry = live.rush === null ? 1 : 1 + QUICK * soft((time - live.rush) / 1.5);
    berries = crossings.map((o) => berryAt(o, clock)).filter(Boolean);
    fallen = lumps.map((o) => lumpAt(o, time)).filter(Boolean);
    for (const o of fallen) if (o.age >= 0 && !lumps[o.n].down) { lumps[o.n].down = true; hear('splat', o, 900); splash(bits, o.x, o.y, o.z, 22, MELT); live.shake = Math.max(live.shake, clamp(1 - Math.hypot(you.x - o.x, you.y - o.y) / 700, 0, 1) * 3); }
    // Steam off the pancakes, and spray where the falls come down
    if (!calm && dt > 0) {
      for (const [x, y, z] of t.stacks) if (Math.abs(you.x - x) + Math.abs(you.y - y) < 2400 && Math.random() < dt * 2.5) bits.push({ x: x + (Math.random() - 0.5) * 130, y: y + (Math.random() - 0.5) * 130, z, up: 30, rise: 60 + Math.random() * 40, vx: 24, vy: 8, light: true, life: 1.5, size: 16 + Math.random() * 20, color: '#fcf4dc' });
      const lap = lapped(you.at); if (lap > at.bridge - 90 && lap < at.past && Math.random() < dt * 20) { const p = where(lerp(at.falls, at.past, Math.random()), SIDE + 150); bits.push({ x: p.x, y: p.y, z: LEVEL, up: 6, rise: 50 + Math.random() * 60, vx: (Math.random() - 0.5) * 60, vy: (Math.random() - 0.5) * 60, life: 0.7, size: 5 + Math.random() * 8, color: SYRUP[Math.floor(Math.random() * 3)] }); }
    }
    if (!going) return;
    for (const k of field) {
      if (k.far || k.fall || k.rescue || k.grab) continue;
      const r = 7 * k.size, lap = lapped(k.at), off = t.offTrack(k.x, k.y);
      // Syrup's sticky: it holds on to you for as long as you're in it
      if (k.up === 0 && !tough(k)) for (const o of t.puddles) if (Math.hypot(k.x - o.x, k.y - o.y) < o.r * 0.86) {
        if (!o.met?.has(k)) { (o.met ||= new Set()).add(k); hear('squish', k, 300); }
        if (!(k.boost > 0)) { const keep = Math.exp(-dt * 2.1); if (Math.hypot(k.vx, k.vy) > top * 0.5) { k.vx *= keep; k.vy *= keep; } }
        if (Math.random() < dt * 30) splash(bits, k.x, k.y, k.z, 1, SYRUP, 50);
      } else o.met?.delete(k);
      // Melted butter: nothing's faster, if you can stay on it
      if (live.rush !== null && time - live.rush > 0.8 && k.up === 0 && k.spin <= 0) for (const o of t.streams) if (lap >= o.from && lap <= o.to && Math.abs(off - o.m) < o.wide - 3) {
        if (!(k.belt > 0)) hear('glide', k, 260);
        k.belt = Math.max(k.belt || 0, 0.35); k.slick = Math.max(k.slick, 0.05); k.sauce = 'mustard';
      }
      for (const b of berries) {
        if (k.up > BERRY.r * 1.5 || Math.abs((k.z || 0) - b.z) > 70) continue;
        const dx = k.x - b.x, dy = k.y - b.y, d = Math.hypot(dx, dy) || 1;
        if (d > BERRY.r * 0.86 + r) continue;
        if (tough(k)) { if (!(k.squashed > time - 1)) { k.squashed = time; hear('berryhit', k); splash(bits, b.x, b.y, b.z, 24, ['#3c50a8', '#283068', '#8878d0']); } continue; }
        if (spinOut(k, ['#3c50a8', '#8878d0', '#283068'], 'berryhit', null, b)) continue;
        bounce(k, dx / d, dy / d, BERRY.r * 0.86 + r - d);
      }
      for (const o of fallen) {
        if (o.age < -0.16 || k.up > o.tall * 1.3) continue;
        const dx = k.x - o.x, dy = k.y - o.y, d = Math.hypot(dx, dy) || 1, over = o.r * 0.95 + r - d;
        if (over <= 0) continue;
        if (tough(k)) { if (!(k.squashed > time - 0.5)) { k.squashed = time; hear('splat', k); splash(bits, k.x, k.y, k.z, 12, MELT); } continue; }
        if (o.age < 0.1) { spinOut(k, MELT, 'splathit', null, null); continue; }
        const nx = dx / d, ny = dy / d, into = -(k.vx * nx + k.vy * ny);
        bounce(k, nx, ny, over); if (into > 150 && o.r > 24) spinOut(k, MELT, 'splathit', null, null);
      }
    }
  };
  // What the CPU cows steer around, and what they steer for
  const steer = (k, lane, reach, sharp = 1) => {
    const lap = lapped(k.at), list = [], speed = Math.max(120, Math.hypot(k.vx, k.vy)), sees = (n) => ((k.size * 731 + n * 0.37 + Math.floor(k.at / N) * 0.61) % 1) < sharp;
    const room = (spot) => { let far = spot - lap; if (far < -N / 2) far += N; return far > -5 && far < reach * 2.6 ? far : null; };
    for (const o of t.puddles) if (room(o.at) !== null && sees(o.m)) list.push([o.m, o.r + 14]);
    for (const [n, o] of crossings.entries()) { const far = room(o.at); if (far === null || !sees(n + 5)) continue; const b = berryAt(o, clock + Math.max(0, far) * STEP / speed); if (b && Math.abs(b.m) < SIDE) list.push([b.m + o.way * 14, BERRY.r + 26]); }
    for (const o of fallen) if (room(o.at) !== null && o.age < STAY - 3 && sees(o.n + 11)) list.push([o.m, o.r + 24]);
    if (live.rush !== null) for (const o of t.streams) if (lap > o.from - reach && lap < o.to - reach * 0.6) lane = o.m + clamp(lane * 0.15, -12, 12);
    if (!list.length) return lane;
    let best = lane, cost = 1e9;
    for (let m = -92; m <= 92; m += 12) { let c = Math.abs(m - lane) * 0.5; for (const [side, wide] of list) c += Math.max(0, wide - Math.abs(m - side)) * 3; if (c < cost) { cost = c; best = m; } }
    return best;
  };
  const berry = skinOf('#3c50a8'), crownOf = skinOf('#283068'), syrup = skinOf('#7c3410'), light = skinOf('#a85820');
  const models = (near) => {
    const list = [];
    for (const b of berries) if (near(b.x, b.y, 2400)) { // rolling: its little crown goes around with it
      const a = (b.m / BERRY.r), s = [-Math.sin(b.angle), Math.cos(b.angle)], c = [b.x, b.y, b.z + BERRY.r], dir = (q) => [s[0] * Math.sin(q), s[1] * Math.sin(q), Math.cos(q)], body = ball(c, [BERRY.r, BERRY.r, BERRY.r], berry, b.angle), d = dir(a);
      const tip = tube(c.map((v, n) => v + d[n] * BERRY.r * 0.9), c.map((v, n) => v + d[n] * BERRY.r * 1.08), 11, crownOf, 16); tip.part = body; list.push(body, tip);
    }
    for (const o of fallen) if (o.up < 299 && near(o.x, o.y, 2200)) {
      const a = o.turn + o.up * 0.006, [, s] = facing(o.angle), x = o.x + s[0] * o.side, y = o.y + s[1] * o.side, body = block([x, y, o.z + o.up + o.tall * 0.5], [o.r * 0.84, o.r * 0.8, o.tall * 0.55], BUTTER, a, o.up * 0.002);
      list.push(body); if (o.age >= 0) { const pool = ball([x, y, o.z + 1], [o.r * 1.3, o.r * 1.2, 2.5], BUTTER, a); pool.part = body; list.push(pool); }
    }
    const [x, y, z] = t.spout, [bx, by, bz] = t.brink; // syrup, out of the jug and over the edge
    if (near(x, y, 3400)) for (let n = 0; n < 2; n++) { const sway = Math.sin(clock * 3 + n * 2) * 4; list.push(tube([x, y, z], [lerp(x, bx, 0.6), lerp(y, by, 0.6) + sway, lerp(z, bz, 0.35)], 26 - n * 8, n ? light : syrup, 22 - n * 6), tube([lerp(x, bx, 0.6), lerp(y, by, 0.6) + sway, lerp(z, bz, 0.35)], [bx, by, bz - 4], 22 - n * 6, n ? light : syrup, 40)); }
    return list;
  };
  const shadows = () => [...berries.filter((b) => Math.abs(b.m) < SIDE).map((b) => [b.x, b.y, BERRY.r * 0.9, 0.8, b.z]), ...fallen.filter((o) => o.age < 0).map((o) => [o.x, o.y, o.r, o.soon, o.z])];
  const cheer = (beat, calm) => {
    const n = (rate) => (calm ? 0 : Math.floor(beat * rate) % FRAMES), melted = live.rush === null ? 0 : clock - live.rush;
    t.show.river(n(9)); t.show.fall(n(14)); t.show.pads(n(24)); t.show.foam(calm ? 0 : Math.floor(beat * 6) % 2); t.show.crowd(calm ? 0 : Math.floor(beat * 2) % 3);
    t.show.cliff(live.rush === null ? 0 : 1 + (calm ? 0 : Math.floor(beat * 4) % 4)); t.show.melt(!melted ? 0 : melted < 0.4 ? 1 : melted < 0.8 ? 2 : 3 + n(16));
  };
  return { live, step, steer, models, shadows, cheer, reset, RINGS: { reach: 1, time: 1 } };
};

// ---- The horizon: pancake mesas, a long way off, and whipped cream for clouds ----
const mesas = () => {
  const HIGH = 74, [canvas, pen] = newCanvas(AROUND, HIGH), random = randomFrom(5), dot = (x, y, a, b, c) => { pen.fillStyle = c; for (const o of [0, -AROUND, AROUND]) pen.fillRect(x + o, y, a, b); };
  for (let x = 0; x < AROUND; x++) { const h = Math.round(13 + Math.sin(x / AROUND * TAU * 3) * 4 + Math.sin(x / AROUND * TAU * 8 + 2) * 3); dot(x, HIGH - h, 1, h, '#f0d480'); dot(x, HIGH - h, 1, 1, '#f8e8a8'); }
  for (let k = 0; k < 15; k++) {
    const x = Math.round(k * AROUND / 15 + random() * 30), wide = 34 + Math.floor(random() * 50), many = 3 + Math.floor(random() * 6), near = k % 3 === 0, [side, rim, top] = near ? ['#ecc890', '#c08850', '#cc9860'] : ['#f0d8a8', '#d4ac78', '#dcb888'];
    for (let j = 0; j < many; j++) { const off = Math.round((random() - 0.5) * 5), w = wide - (j % 3), y = HIGH - 8 - (j + 1) * 7; dot(x + off, y, w, 7, side); dot(x + off - 1, y, w + 2, 2, rim); dot(x + off, y + 5, w, 2, rim); if (j === many - 1) { dot(x + off + 3, y - 1, w - 6, 1, top); for (let d = 0; d < 4; d++) dot(x + off + 4 + Math.floor(d * w / 4), y, 4, 5 + Math.floor(random() * 12), near ? '#a05c28' : '#b87c48'); dot(x + off + (w >> 1) - 5, y - 5, 11, 4, '#fcec98'); dot(x + off + (w >> 1) - 5, y - 2, 11, 1, '#e8c860'); } }
  }
  for (let x = 0; x < AROUND; x++) { const h = Math.round(7 + Math.sin(x / AROUND * TAU * 5 + 1) * 3 + Math.sin(x / AROUND * TAU * 13) * 2); dot(x, HIGH - h, 1, h, '#f4dc70'); dot(x, HIGH - h, 1, 1, '#fcf0a8'); }
  return canvas;
};
const cream = () => {
  const [canvas, pen] = newCanvas(AROUND, 90), random = randomFrom(31), disc = (x, y, r, c) => { pen.fillStyle = c; for (let j = -r; j <= r; j++) { const w = Math.round(Math.sqrt(r * r - j * j)); for (const o of [0, -AROUND, AROUND]) pen.fillRect(x - w + o, y + Math.round(j * 0.6), w * 2, 1); } };
  for (let k = 0; k < 9; k++) { const x = Math.round(k * AROUND / 9 + random() * 50), y = 24 + Math.floor(random() * 42), s = 0.7 + random() * 0.6; for (const [c, up] of [['#d0e4f4', 2], ['#fffcf4', 0]]) for (const [dx, dy, r] of [[-24, 6, 9], [-10, 3, 13], [6, 4, 12], [22, 7, 8], [-3, -5, 9], [3, -11, 5]]) disc(Math.round(x + dx * s), Math.round(y + dy * s + up), Math.round(r * s), c); }
  return canvas;
};

const CANYON = {
  id: 'butter', name: 'BIG BUTTER CANYON', times: 'butter-1', road: HALF, unit: 2.75, rough: 0.72, course, verge: SIDE - HALF, skip: 0.03, still: true,
  boxRows: [0.13, 0.4, 0.7],
  dust: ['#d8a860', '#f0d090', '#b87440'], clods: ['#f8e078', '#f4d458', '#fcf0b0'],
  sky: ['#4c9ce8', '#64acf0', '#80bcf4', '#a0d0f8', '#c4e4f8'], hills: mesas, clouds: cream, earth: '#f0d068',
  furnish() {},
  build(t) { buildCanyon(t); t.stage = stageCanyon(t); },
  fogAt: () => ({ color: [248, 232, 184], from: 1900, to: 6000, most: 0.5 }),
  reachAt: () => 5200,
};
TRACKS.push(CANYON);
