// Four of the BEEFKART tracks (the bull riding one has its own file, rodeo.js): where each one goes, what stands around it, and how its
// ground and horizon are painted. game.js calls buildTrack('farm') and so on.
//
// To add a track: write another entry like the ones below, put it in TRACKS, draw its
// scenery in make-sprites.mjs, then run make-previews.mjs for its picture on the
// track select screen.

const SIZE = 2048;  // every track's ground is a painting this many pixels wide and high.
// A track can be bigger than that: "unit" is how much ground one pixel covers (1 if left out)
export const SQUARE = 20; // rolling ground is made of squares this size
export const EDGE = 60;    // how far the outer fence is from the edge
export const STEP = 8;     // distance between points along the track
export const LENS = 200;   // the camera's zoom: bigger = more zoomed in
export const AROUND = Math.round(LENS * Math.PI * 2); // width of the scenery on the horizon, once around
export const SPACE = 600;  // height of the starry backdrop, half above the horizon and half below
const PIECE = 4;           // the tunnel is built of pieces this many track points long
// Item boxes across the road: six, or five where six would be closer together than BOX_APART
const SIX = [-0.76, -0.456, -0.152, 0.152, 0.456, 0.76], FIVE = [-0.72, -0.36, 0, 0.36, 0.72], BOX_APART = 22;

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
export const ink = (h) => { // "#rrggbb" to the number a canvas stores, in 16-bit-console colors
  const [r, g, b] = [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16) & 0xf8);
  return (255 << 24 | b << 16 | g << 8 | r) >>> 0;
};
const blend = (a, b, t) => { // a mix of two such numbers
  const part = (shift) => ((a >>> shift & 255) + ((b >>> shift & 255) - (a >>> shift & 255)) * t) & 0xf8;
  return (255 << 24 | part(16) << 16 | part(8) << 8 | part(0)) >>> 0;
};
const noise = Float32Array.from({ length: 256 * 256 }, randomFrom(3));
export const rough = (x, y, s) => { // soft random bumps, 0 to 1, about s wide
  const fx = x / s, fy = y / s, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
  const at = (a, b) => noise[((iy + b) & 255) << 8 | ((ix + a) & 255)];
  return (at(0, 0) * (1 - tx) + at(1, 0) * tx) * (1 - ty) + (at(0, 1) * (1 - tx) + at(1, 1) * tx) * ty;
};

// ---- Pixel lettering: each letter is 5 columns, one bit per pixel ----
export const LETTERS = Object.fromEntries(`A7c1211127c B7f49494936 C3e41414122 D7f4141413e E7f49494941 F7f09090901 G3e41415172 H7f0808087f I00417f4100 J2040413f01 K7f08142241 L7f40404040 M7f020c027f N7f0408107f O3e4141413e P7f09090906 Q3e4151215e R7f09192946 S4649494931 T01017f0101 U3f4040403f V1f2040201f W3f4038403f X6314081463 Y0304780403 Z6151494543 03e5149453e 100427f4000 52745454539 41814127f10 63c4a494930 70171090503 83649494936 9064949291e /2010080402 :0036360000 24261514946 32141454b31 ,0050300000 ?0201510906 !00005f0000 .0060600000 -0808080808 +08083e0808 ;0056360000 (001c224100 )0041221c00 $242a7f2a12 &3649552250 @324979413e "0007000700 '0005030000 _4040404040`
  .split(' ').map((s) => [s[0], s.slice(1).match(/../g).map((v) => parseInt(v, 16))]));

// ---- Laying out the road ----
// A smooth curve through a list of points. (A third number is how wide the road is there, on each side)
const curve = (points) => {
  const fine = [], n = points.length;
  for (let k = 0; k < n; k++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map((j) => points[(k + j + n) % n]);
    for (let s = 0; s < 60; s++) {
      const t = s / 60;
      fine.push(b.map((_, j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3)));
    }
  }
  return fine;
};
// Straight lines between the points, with rounded corners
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
// Round turns joined by straight lines: each turn is a circle [x, y, radius], plus for a turn
// to the right and minus for one to the left. "start" is a spot on the last straight
const rounds = (turns, start) => {
  const n = turns.length, lines = turns.map(([ax, ay, ar], k) => { // the straight from each turn to the next, touching both
    const [bx, by, br] = turns[(k + 1) % n], dx = bx - ax, dy = by - ay, long = Math.sqrt(dx * dx + dy * dy - (br - ar) ** 2), angle = Math.atan2(dy, dx) - Math.atan2(br - ar, long);
    return { angle, from: [ax + Math.sin(angle) * ar, ay - Math.cos(angle) * ar], to: [bx + Math.sin(angle) * br, by - Math.cos(angle) * br] };
  });
  return [start, ...turns.flatMap(([x, y, r], k) => {
    const a = lines[(k + n - 1) % n].angle, turn = ((lines[k].angle - a) * Math.sign(r) % TAU + TAU) % TAU * Math.sign(r);
    return Array.from({ length: 61 }, (_, j) => { const q = a + turn * j / 60; return [x + Math.sin(q) * r, y - Math.cos(q) * r]; });
  })];
};
// The road as evenly spaced points, each with its direction and how tight it bends (plus = right)
const evenly = (fine) => {
  const out = [];
  let left = 0;
  for (let k = 0; k < fine.length; k++) {
    const [ax, ay, wide] = fine[k], [bx, by] = fine[(k + 1) % fine.length], long = Math.hypot(bx - ax, by - ay);
    for (; left < long; left += STEP) out.push({ x: ax + (bx - ax) * left / long, y: ay + (by - ay) * left / long, wide });
    left -= long;
  }
  const at = (k) => out[(k + out.length) % out.length];
  out.forEach((p, k) => { p.angle = Math.atan2(at(k + 1).y - at(k - 1).y, at(k + 1).x - at(k - 1).x); });
  out.forEach((p, k) => { p.bend = turnTo(at(k + 6).angle - at(k - 6).angle) / (12 * STEP); });
  return out;
};

const layOut = (plan) => {
  const path = plan.course ? plan.course.path() : evenly(plan.route), N = path.length, { road, unit = 1 } = plan, size = SIZE * unit, cells = size / 4;
  const pathAt = (k) => path[((Math.round(k) % N) + N) % N];
  // A road can have wide and narrow parts, and a hole in the middle to go around. split = how
  // far a point is into going around one (0 to 1), and lane = the middle of the way past it
  const raw = path.map((p) => plan.widths?.(p) || p.wide || road), holes = path.map((p) => plan.hole?.(p) || 0);
  const deepest = Math.max(...holes);
  path.forEach((p, k) => {
    let sum = 0, gap = 99;
    for (let j = -14; j <= 14; j++) sum += raw[(k + j + N) % N];
    if (plan.hole) for (let j = -24; j <= 24; j++) if (holes[(k + j + N) % N]) gap = Math.min(gap, Math.abs(j));
    const near = clamp(1 - gap / 24, 0, 1);
    Object.assign(p, { half: sum / 29, hole: holes[k], split: near * near * (3 - 2 * near) });
    p.lane = p.split * (p.half + deepest) / 2;
  });
  // A part of the road can go down into a tunnel, under another part of it. It's in the open on
  // the ramps, from point "down" to "mouth" and from "exit" to "up", and has a roof in between
  let tunnel = null;
  if (plan.tunnel) {
    const near = ([x, y]) => path.reduce((best, p, k) => (Math.hypot(p.x - x, p.y - y) < Math.hypot(path[best].x - x, path[best].y - y) ? k : best), 0);
    const down = near(plan.tunnel.down), piece = (at) => down + Math.round((near(at) - down) / PIECE) * PIECE;
    tunnel = { ...plan.tunnel, down, mouth: piece(plan.tunnel.mouth), exit: piece(plan.tunnel.exit), up: piece(plan.tunnel.up), wall: road + 8 };
  }
  const roofed = (k) => !!tunnel && k > tunnel.mouth && k < tunnel.exit;
  // How far below the street the road is at this point (0 or less)
  const sink = (at) => {
    if (!tunnel) return 0;
    const k = ((at % N) + N) % N, { down, mouth, exit, up, deep } = tunnel;
    if (k <= down || k >= up) return 0;
    const part = k < mouth ? (k - down) / (mouth - down) : k > exit ? (up - k) / (up - exit) : 1;
    return -deep * part * part * (3 - 2 * part);
  };
  // The nearest track point to every 4x4 patch of ground (-1 = far from the track). The
  // tunnel and its ramps have a list of their own, as another part of the road can be above
  const nearest = new Int16Array(cells * cells).fill(-1), nearestLow = tunnel && new Int16Array(cells * cells).fill(-1);
  const find = (list, wanted, besides) => { const best = new Float32Array(cells * cells).fill(1e9); path.forEach((p, k) => {
    if (!wanted(k)) return;
    const cx = Math.floor(p.x / 4), cy = Math.floor(p.y / 4), reach = Math.ceil((Math.max(road, p.half) + 62) / 4);
    for (let y = Math.max(0, cy - reach); y <= Math.min(cells - 1, cy + reach); y++) for (let x = Math.max(0, cx - reach); x <= Math.min(cells - 1, cx + reach); x++) {
      if (besides) { const apart = Math.abs(besides[y * cells + x] - k); if (Math.min(apart, N - apart) < 70) continue; }
      const d = (x * 4 + 2 - p.x) ** 2 + (y * 4 + 2 - p.y) ** 2;
      if (d < best[y * cells + x]) { best[y * cells + x] = d; list[y * cells + x] = k; }
    }
  }); };
  find(nearest, (k) => !roofed(k));
  if (tunnel) find(nearestLow, (k) => k >= tunnel.down && k <= tunnel.up);
  // Where roads cross over each other, or wind up in a spiral ("levels" in the plan): the same again for the other
  // road at each spot, and "near" picks the one that's closest to a height. (Without one: the higher road)
  const other = plan.levels && new Int16Array(cells * cells).fill(-1);
  if (other) find(other, () => true, nearest);
  const near = (x, y, z) => {
    if (!(x >= 0 && y >= 0 && x < size && y < size)) return -1;
    const at = (y >> 2) * cells + (x >> 2), a = nearest[at], b = other ? other[at] : -1;
    if (b < 0) return a;
    const [p, q] = [path[a], path[b]], off = ({ x: px, y: py, half }) => Math.max(0, Math.hypot(x - px, y - py) - half - 12) * 4, high = (o) => (z === undefined ? -o.z : Math.abs(o.z - z));
    return off(p) + high(p) <= off(q) + high(q) ? a : b;
  };
  // Is something here down in the tunnel, or on one of its ramps? "was" = whether it was a moment
  // ago, which settles it where a road goes over the top. And how far below the street it is
  const lowAt = (x, y) => { const cx = x >> 2, cy = y >> 2; return tunnel && cx >= 0 && cy >= 0 && cx < cells && cy < cells ? nearestLow[cy * cells + cx] : -1; };
  const across = (k, x, y) => { const p = path[k]; return -(x - p.x) * Math.sin(p.angle) + (y - p.y) * Math.cos(p.angle); };
  const isLow = (x, y, was = false) => { const k = lowAt(x, y); return k > tunnel?.down && k < tunnel.up && Math.abs(across(k, x, y)) < tunnel.wall + 6 && (!roofed(k) || was); };
  const depthAt = (x, y) => { const k = lowAt(x, y); if (k < 0) return 0; const p = path[k]; return sink(k + ((x - p.x) * Math.cos(p.angle) + (y - p.y) * Math.sin(p.angle)) / STEP); };
  // A road that lies lower than the land around it ("valley" in the plan): it follows "heights" (even steps around the
  // lap) or "tops" (only its tops and bottoms: [part of the lap, height]), leaning into turns around its middle (at most
  // "steep"), and the grass rises by "lip" within "foot" of its edges. From there the land is stretched smoothly from one
  // part of the road to the next, and out to "base" at the painting's edge. level: round spots that stay flat (a pond, a
  // yard). high has the mounds in it already
  const lowRoad = (n, high) => {
    const { heights, tops, lip, foot, base, steep, tight, most, level } = plan.valley, M = n + 1, K = heights?.length, far = new Float32Array(M * M).fill(1e9), set = new Uint8Array(M * M), z = new Float32Array(M * M).fill(base);
    const ease = (u) => u * u * (3 - 2 * u), around = (reach, get) => { let sum = 0; for (let j = -reach; j <= reach; j++) sum += get(j); return sum / (reach * 2 + 1); };
    const rough = path.map((p, k) => {
      if (tops) { // (one smooth slope from each top or bottom to the next)
        const at = k / N, next = Math.max(0, tops.findIndex(([part]) => part > at)), [b, to] = tops[next], [a, from] = tops.at(next - 1), u = ease(((at - a + 1) % 1) / ((b - a + 1) % 1));
        return from * (1 - u) + to * u;
      }
      const t = k / N * K, i = Math.floor(t), u = t - i; return heights[i] * (1 - u) + heights[(i + 1) % K] * u;
    });
    path.forEach((p, k) => { p.rise = around(30, (j) => rough[(k + j + N) % N]); }); // (an even slope from one height to the next, with no steps in it)
    const bends = path.map((p, k) => around(14, (j) => pathAt(k + j).bend)), lean = path.map((p, k) => around(20, (j) => { const b = bends[(k + j + N) % N]; return clamp(b / tight, -1, 1) * steep; })); // (plus = a turn to the right)
    path.forEach((p, k) => {
      const cap = most / p.half / 2, slope = clamp(lean[k], -cap, cap), reach = p.half + foot;
      for (let j = Math.max(0, Math.ceil((p.y - reach) / SQUARE)); j <= Math.min(n, (p.y + reach) / SQUARE); j++) for (let i = Math.max(0, Math.ceil((p.x - reach) / SQUARE)); i <= Math.min(n, (p.x + reach) / SQUARE); i++) {
        const dx = i * SQUARE - p.x, dy = j * SQUARE - p.y, d = Math.hypot(dx, dy), at = j * M + i;
        if (d > reach || d >= far[at]) continue;
        const side = dy * Math.cos(p.angle) - dx * Math.sin(p.angle);
        far[at] = d; set[at] = 1; z[at] = p.rise - slope * clamp(side, -p.half, p.half) + lip * ease(clamp((d - p.half) / foot, 0, 1));
      }
    });
    for (let k = 0; k < M; k++) for (const at of [k, n * M + k, k * M, k * M + n]) set[at] = 1;
    const stretch = (rounds) => { for (let t = 0; t < rounds; t++) for (let j = 1; j < n; j++) for (let i = 1, at = j * M + 1; i < n; i++, at++) if (!set[at]) z[at] += ((z[at - 1] + z[at + 1] + z[at - M] + z[at + M]) / 4 - z[at]) * 1.85; };
    stretch(200);
    for (const { x, y, r, down = 0 } of level || []) {
      const flat = z[Math.round(y / SQUARE) * M + Math.round(x / SQUARE)] - down;
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) if (Math.hypot(i * SQUARE - x, j * SQUARE - y) < r && !set[j * M + i]) { z[j * M + i] = flat; set[j * M + i] = 1; }
    }
    stretch(120);
    z.forEach((v, at) => { high[at] += v; });
  };
  // Rolling ground, on a track that has "mounds" (an empty list = flat, for now). Each is a smooth hump: where its
  // middle is, how far it reaches (long = along its angle, wide = across it), how much of that is level on top
  // (0 to 1), and how high. "round" = a round one, "long" from its middle to its foot. The heights are worked out once, at the corners of little squares, and the picture is
  // made of exactly the same squares (see "drape" in world.js), so what you see is what you drive on
  const land = plan.mounds && (() => {
    const n = Math.ceil(size / SQUARE), high = new Float32Array((n + 1) ** 2), base = plan.valley?.base || 0;
    for (const { x, y, angle = 0, long, wide = long, flat = 0, high: top, round = false } of plan.mounds) {
      const cos = Math.cos(angle), sin = Math.sin(angle);
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
        const dx = i * SQUARE - x, dy = j * SQUARE - y, a = (round ? Math.hypot(dx, dy) : Math.abs(dx * cos + dy * sin)) / long, b = round ? 0 : Math.abs(dy * cos - dx * sin) / wide;
        if (a < 1 && b < 1) high[j * (n + 1) + i] += top * [a, b].reduce((v, d) => v * (d < flat ? 1 : (1 + Math.cos((d - flat) / (1 - flat) * Math.PI)) / 2), 1);
      }
    }
    if (plan.valley) lowRoad(n, high);
    const bumpy = new Uint8Array(n * n); // (squares that aren't level)
    for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) bumpy[k] = [0, 1, n + 1, n + 2].some((o) => high[j * (n + 1) + i + o] !== base) ? 1 : 0;
    return { n, high, bumpy, base, any: (x, y) => bumpy[Math.min(n - 1, Math.floor(y / SQUARE)) * n + Math.min(n - 1, Math.floor(x / SQUARE))], at: (x, y) => { // (each square is two triangles)
      const fx = clamp(x / SQUARE, 0, n - 0.001), fy = clamp(y / SQUARE, 0, n - 0.001), i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, k = j * (n + 1) + i;
      const a = high[k], b = high[k + 1], c = high[k + n + 2], d = high[k + n + 1];
      return u > v ? a + (b - a) * u + (c - b) * v : a + (c - d) * u + (d - a) * v;
    } };
  })();
  // How high the ground is here (0 on a track without hills)
  const heightAt = (x, y, z) => { // (z = about how high you are, for where there's more than one road)
    if (land) return land.at(x, y);
    if (!plan.course) return 0;
    const k = near(x, y, z);
    if (k < 0) return 0;
    const p = path[k], along = clamp(((x - p.x) * Math.cos(p.angle) + (y - p.y) * Math.sin(p.angle)) / STEP, -1, 1), next = path[(k + (along > 0 ? 1 : -1) + N) % N];
    return p.z + ((Math.hypot(next.x - p.x, next.y - p.y) < STEP * 2 ? next.z : p.z) - p.z) * Math.abs(along);
  };
  // How far a spot is from the middle of the track: plus = right of it
  const offTrack = (x, y, z) => {
    const k = near(x, y, z);
    if (k < 0) return 999;
    const p = path[k];
    return -(x - p.x) * Math.sin(p.angle) + (y - p.y) * Math.cos(p.angle);
  };
  // Is this spot on the road (or this far past its edge, or over the edge of a hole)?
  const onRoad = (x, y, over = 0) => {
    const off = Math.abs(offTrack(x, y));
    if (off > 900) return false;
    const { half, hole } = path[nearest[(y >> 2) * cells + (x >> 2)]];
    if (t.craters.some((c) => { const d = Math.hypot(x - c.x, y - c.y); return d < c.r * 1.25 && d < jagged(c, Math.atan2(y - c.y, x - c.x)) - over; })) return false;
    return off < half + over && (!hole || off > hole - over) && islands.every((i) => Math.hypot(x - i.x, y - i.y) > i.r - over);
  };
  // Round islands of grass in the road: where each one is along the track, and how far right of its middle
  const islands = (plan.islands || []).map(({ x, y, r }) => {
    const at = path.reduce((near, p, k) => (Math.hypot(p.x - x, p.y - y) < Math.hypot(path[near].x - x, path[near].y - y) ? k : near), 0);
    return { x, y, r, at, off: offTrack(x, y) };
  });
  const beside = (k, m) => { const p = pathAt(k); return { x: p.x - Math.sin(p.angle) * m, y: p.y + Math.cos(p.angle) * m }; };

  // A shortcut, where the plan has one: its own line of points, which leaves the track at
  // point "from" and is back on it at point "to"
  let short = null;
  if (plan.short) {
    const { x1, x2, y1, y2, y, west, east } = plan.short, near = (p) => path.reduce((best, q, k) => (Math.hypot(q.x - p.x, q.y - p.y) < Math.hypot(path[best].x - p.x, path[best].y - p.y) ? k : best), 0);
    const points = Array.from({ length: Math.floor((east - west) / STEP) }, (_, k) => ({ x: west + k * STEP, y, angle: 0, bend: 0 }));
    short = {
      ...plan.short, path: points, from: near(points[0]), to: near(points[points.length - 1]),
      indoors: (x, y) => x > x1 && x < x2 && y > y1 && y < y2,
      covers: (x, y) => x > west && x < east && y > y1 - 8 && y < y2 + 8, // (with the way in and out)
    };
  }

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
  const outerFence = () => fence([[EDGE, EDGE], [size - EDGE, EDGE], [size - EDGE, size - EDGE], [EDGE, size - EDGE], [EDGE, EDGE]]);
  const pen = (x1, y1, x2, y2) => { pens.push([x1, y1, x2, y2]); fence([[x1, y1], [x2, y1], [x2, y2], [x1, y2], [x1, y1]]); };
  // Spots around the outside of the tight corners, a little way off the road
  const outsides = (tight, every, off, put) => {
    for (let k = 0; k < N; k += every) {
      const p = path[k];
      if (Math.abs(p.bend) < tight) continue;
      const { x, y } = beside(k, -Math.sign(p.bend) * (road + off));
      if (Math.abs(offTrack(x, y)) > road + off - 6 && x > EDGE + 14 && y > EDGE + 14 && x < size - EDGE - 14 && y < size - EDGE - 14) put(x, y, p, k);
    }
  };
  // Where buildings line the road: how far a kart can go to the left and right of its middle.
  // (Two roads side by side meet halfway)
  if (plan.verge && !plan.course) path.forEach((p, k) => {
    p.room = [-1, 1].map((m) => {
      let d = p.half;
      for (; d < p.half + plan.verge; d += 2) { const { x, y } = beside(k, m * (d + 6)), at = nearest[(y >> 2) * cells + (x >> 2)]; if (at >= 0 && Math.min(Math.abs(at - k), N - Math.abs(at - k)) > 60 && !roofed(k)) break; }
      return d;
    });
  });
  const pastEdge = (x, y, z) => { const off = Math.abs(offTrack(x, y, z)); return off > 900 ? off : off - path[near(x, y, z)].half; };
  // Is there room here? (a circle this big, clear of the road, the finish line and everything else)
  const clear = (x, y, room) => {
    const d = Math.min(...[[0, 0], [room, 0], [-room, 0], [0, room], [0, -room]].map(([a, b]) => pastEdge(x + a, y + b)));
    return d > 14 && gate.every((g) => Math.hypot(g.x - x, g.y - y) > room + 30) && (!plan.pond || Math.hypot(x - plan.pond.x, y - plan.pond.y) > plan.pond.r + room) && things.every((t) => Math.hypot(t.x - x, t.y - y) > room + 16);
  };
  // The finish line's banner hangs between two posts, either side of path[0]
  const gate = plan.course ? [] : [-1, 1].map((m) => beside(0, m * (path[0].half + 9)));
  for (const g of gate) solids.push({ ...g, r: 4 });
  const boxes = plan.boxRows.flatMap((part) => {
    const k = Math.round(part * N), { half, hole } = pathAt(k), middle = (hole + half) / 2, apart = (half - hole) / 4;
    const spread = hole ? [-middle - apart, -middle + apart, middle - apart, middle + apart] : ((SIX[1] - SIX[0]) * half < BOX_APART ? FIVE : SIX).map((side) => side * half); // (two in the middle of each way around a hole)
    return spread.map((side) => ({ ...beside(k, side), gone: 0, low: sink(k) < 0, z: pathAt(k).z || 0 }));
  });
  const t = { ...plan, land, hilly: Boolean(land || plan.course), short, tunnel, roofed, sink, isLow, depthAt, heightAt, lowAt, across, unit, size, cells, path, N, pathAt, near, nearest, offTrack, onRoad, beside, pastEdge, islands, things, solids, fences, pens, gate, boxes, craters: [] }; // (craters: holes that open during the race)
  if (plan.pads) {
    const middle = (tunnel.mouth + tunnel.exit) / 2, { gap } = plan.pads;
    t.pads = { ...plan.pads, middle, panels: [[tunnel.mouth, middle - gap / 2], [middle + gap / 2, tunnel.exit]] };
    t.pads.spots = Array.from({ length: Math.floor((tunnel.exit - tunnel.mouth) / 12) }, (_, k) => tunnel.mouth + 6 + k * 12).filter((at) => Math.abs(at - middle) > gap / 2).flatMap((at) => [-1, 1].map((side) => ({ at, side, ...beside(at, side * (plan.pads.from + plan.pads.to) / 2), low: true, z: sink(at) })));
  }
  // Fences beside the road ("guards" in the plan). t.guards: each piece, and which way the road is from it
  t.guards = (plan.guards || []).flatMap(([from, to, side]) => {
    const spots = []; for (let k = from; k <= to; k += 4) spots.push(beside(k, side * (pathAt(k).half + 13)));
    fence(spots.map((p) => [p.x, p.y]));
    return spots.slice(1).map((b, n) => { const a = spots[n], long = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / long, uy = (b.y - a.y) / long; return { x: a.x, y: a.y, long, ux, uy, nx: uy * side, ny: -ux * side }; });
  });
  plan.furnish(t, { place, fence, outerFence, pen, outsides, clear, road });
  for (const o of boxes) o.z = heightAt(o.x, o.y, o.z);
  if (land) { for (const o of things) o.z = heightAt(o.x, o.y); for (const f of fences) f.push(heightAt(f[0], f[1]), heightAt(f[2], f[3])); }
  return t;
};

// ---- Painting the ground, seen from above ----
// Only the track in use is kept, and the next one is painted over it: big pictures
// add up quickly on a phone.
const SUNNY = ink('#f8f0a0'), SHADY = ink('#183048');
const ground = [];
for (let size = SIZE; size >= 128; size /= 2) ground.push({ size, map: new Uint32Array(size * size), beyond: new Uint32Array((size / 16) ** 2) });
const paintGround = (t) => {
  const { map, beyond } = ground[0], { path, nearest, unit, cells } = t;
  // (x and y are always places on the track. This finds a place's pixel in the painting)
  const dot = (x, y, c) => { const px = Math.round(x / unit), py = Math.round(y / unit); if (px >= 0 && py >= 0 && px < SIZE && py < SIZE) map[py * SIZE + px] = c; };
  // Every pixel: paint gets its place, and gives a color
  const all = (paint) => { for (let j = 0, k = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++, k++) map[k] = paint(i * unit, j * unit); };
  // Go over the road and what's beside it. paint gets: spot, distance right of the
  // middle, distance along, and the nearest track point. It gives a color, or nothing
  const along = (wide, paint) => {
    for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
      const x = i * unit, y = j * unit, k = nearest[(y >> 2) * cells + (x >> 2)];
      if (k < 0) continue;
      const p = path[k], cos = Math.cos(p.angle), sin = Math.sin(p.angle), dx = x - p.x, dy = y - p.y, side = dy * cos - dx * sin;
      if (Math.abs(side) > wide) continue;
      const c = paint(x, y, side, k * STEP + dx * cos + dy * sin, p, map[j * SIZE + i]);
      if (c !== undefined) map[j * SIZE + i] = c;
    }
  };
  // Something with a wobbly round edge: paint gets the distance from its middle, 1 = the rim
  const blob = (cx, cy, r, paint, wobble = 0.24) => {
    const far = Math.ceil(r * 1.4 / unit), ci = Math.round(cx / unit), cj = Math.round(cy / unit);
    for (let j = Math.max(0, cj - far); j < Math.min(SIZE, cj + far); j++) for (let i = Math.max(0, ci - far); i < Math.min(SIZE, ci + far); i++) {
      const x = i * unit, y = j * unit, c = paint(Math.hypot(x - cx, y - cy) / r + (rough(x, y, r * 0.5) - 0.5) * wobble, x, y, map[j * SIZE + i]);
      if (c !== undefined) map[j * SIZE + i] = c;
    }
  };
  // A turned rectangle, half as wide as w and half as high as h: paint gets the spot within it
  const panel = (cx, cy, w, h, angle, paint) => {
    const far = Math.ceil(Math.hypot(w, h) / unit), cos = Math.cos(angle), sin = Math.sin(angle), ci = Math.round(cx / unit), cj = Math.round(cy / unit);
    for (let j = Math.max(0, cj - far); j < Math.min(SIZE, cj + far); j++) for (let i = Math.max(0, ci - far); i < Math.min(SIZE, ci + far); i++) {
      const dx = i * unit - cx, dy = j * unit - cy, u = dx * cos + dy * sin, v = dy * cos - dx * sin;
      if (Math.abs(u) > w || Math.abs(v) > h) continue;
      const c = paint(u, v, map[j * SIZE + i]);
      if (c !== undefined) map[j * SIZE + i] = c;
    }
  };
  t.paint(map, { along, blob, panel, all, dot, t });
  // Slopes are lighter toward the sun, and darker away from it
  if (t.land) for (let j = 0, k = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++, k++) {
    const x = i * unit, y = j * unit, lean = t.land.any(x, y) ? (t.land.at(x + 9, y + 9) - t.land.at(x - 9, y - 9)) / 25 : 0;
    if (Math.abs(lean) > 0.02) map[k] = blend(map[k], lean > 0 ? SUNNY : SHADY, Math.min(0.34, Math.abs(lean) * 0.8));
  }
  // The start line: cowhide, framed in black
  const s = path[0], white = ink('#f8f0e8'), black = ink('#282430');
  for (let a = -16; a < 16; a += 0.5) for (let b = -s.half + 2; b < s.half - 2; b += 0.5) {
    const x = Math.round(s.x + Math.cos(s.angle) * a - Math.sin(s.angle) * b), y = Math.round(s.y + Math.sin(s.angle) * a + Math.cos(s.angle) * b);
    dot(x, y, Math.abs(a) > 13 ? black : rough(x + 9, y + 31, 11) > 0.53 ? black : white);
  }
  // What lies past the edge, over and over: a square of its own, or a corner of the map
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) beyond[y * 128 + x] = t.beyond ? t.beyond(x * unit, y * unit) : map[y * SIZE + x];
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

// The tunnel is painted unrolled (city.js builds it): long strips for its road, walls and ceiling, from the
// top of one ramp to the top of the other, with smaller copies for further away
const GRAIN = 2; // how much one pixel of a strip covers
const paintTunnel = (t) => {
  const { tunnel, sink } = t, long = (tunnel.up - tunnel.down) * STEP / GRAIN, { wall, deep } = tunnel, [wide, high] = [wall, deep / 2].map((v) => Math.round(v * 2 / GRAIN));
  const strip = (rows, paint) => { // paint gets the distance along from the first ramp, and across
    let w = 2 ** Math.ceil(Math.log2(long)), h = 2 ** Math.ceil(Math.log2(rows)), map = new Uint32Array(w * h); // (pictures in world.js have to be this big. The rest of it is never seen)
    for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) map[k] = paint((Math.min(i, long - 1) + 0.5) * GRAIN, (Math.min(j, rows - 1) + 0.5) * GRAIN);
    const sizes = [{ map, w, h }];
    while (sizes.length < 4) {
      const was = map, ww = w; w >>= 1; h >>= 1; map = new Uint32Array(w * h);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) map[j * w + i] = blend(blend(was[j * 2 * ww + i * 2], was[j * 2 * ww + i * 2 + 1], 0.5), blend(was[(j * 2 + 1) * ww + i * 2], was[(j * 2 + 1) * ww + i * 2 + 1], 0.5), 0.5);
      sizes.push({ map, w, h });
    }
    return { lit: { 8: sizes }, levels: sizes, holes: false, w: sizes[0].w, h: sizes[0].h };
  };
  const mouth = (tunnel.mouth - tunnel.down) * STEP, exit = (tunnel.exit - tunnel.down) * STEP, art = t.paintTunnel({ mouth, exit, wall, deep });
  tunnel.art = { floor: strip(wide, (at, v) => art.floor(at, v - wall)), left: strip(high, (at, v) => art.side(at, -v, -1)), right: strip(high, (at, v) => art.side(at, -v, 1)), roof: strip(wide, (at, v) => art.roof(at, v - wall)), each: PIECE * STEP / GRAIN, across: wide, tall: high };
  // Over the way in: lit letters on a dark board
  const [board, pen] = newCanvas(82, 11);
  for (const [color, ...box] of [['#343a50', 0, 0, 82, 11], ['#4c5268', 0, 0, 82, 1], ['#080a14', 2, 1, 78, 9]]) { pen.fillStyle = color; pen.fillRect(...box); }
  pen.fillStyle = '#f0c058'; [...'COW CROSSING'].forEach((ch, k) => (LETTERS[ch] || []).forEach((bits, x) => { for (let y = 0; y < 7; y++) if (bits >> y & 1) pen.fillRect(5 + k * 6 + x, 2 + y, 1, 1); }));
  tunnel.lintel = board;
  // Where each piece begins: its two corners
  tunnel.ribs = Array.from({ length: (tunnel.up - tunnel.down) / PIECE + 1 }, (_, k) => { const at = tunnel.down + k * PIECE, a = t.beside(at, -wall), b = t.beside(at, wall); return { ax: a.x, ay: a.y, bx: b.x, by: b.y, z: sink(at), roofed: at >= tunnel.mouth && at < tunnel.exit }; });
};

// The belts change all the time, so they're painted onto the tunnel's road again and again: long
// dark boards of neon chevrons like the city's corner signs, running forward on the green side
// (-1 = left) and backward on the red one. show = 'on' (lit in turn, softly, each fading after its
// go), or while they flash: 'off' and 'full' (all of them, white hot)
const NEON = { good: ['#e0ffe8', '#30f078', '#0c5830', '#50d888', '#22b060', '#0c4428', '#147040', '#123424'].map(ink), bad: ['#ffe8e0', '#ff3c38', '#681418', '#e86058', '#c83434', '#4c1218', '#84202a', '#381418'].map(ink), board: ink('#0e0c18'), rail: ink('#5c6274'), rail2: ink('#343848'), warn: ink('#f8b830') };
const APART = 84, SLANT = 1.4; // about how far from one chevron to the next, and how pointed they are
export const paintPads = (t, green, moved, show) => {
  const { tunnel, pads } = t, wide = pads.to - pads.from, reach = wide / 2 - 9;
  for (const [from, to] of pads.panels) {
    const start = (from - tunnel.down) * STEP, long = (to - from) * STEP, many = Math.round(long / APART), apart = long / many;
    tunnel.art.floor.levels.forEach(({ map, w }, n) => {
      const grain = GRAIN << n, x0 = Math.ceil(start / grain), x1 = Math.floor((start + long) / grain);
      for (const side of [-1, 1]) {
        const way = side === green ? 1 : -1, [hot, bright, glare, core, glow, halo, fading, off] = NEON[way > 0 ? 'good' : 'bad'], edge = tunnel.wall + side * (pads.from + pads.to) / 2 - wide / 2;
        for (let j = Math.ceil(edge / grain); (j + 0.5) * grain < edge + wide; j++) {
          const v = (j + 0.5) * grain - edge, rim = Math.min(v, wide - v), out = Math.abs(v - wide / 2);
          for (let i = x0; i < x1; i++) {
            const a = i * grain - start;
            let c = NEON.board;
            if (rim < 3 || a < 5 || a > long - 7) c = show === 'on' ? (a % 32 < 16 ? NEON.rail : NEON.rail2) : show === 'off' ? NEON.warn : NEON.rail;
            else if (out < reach) {
              const u = (way > 0 ? a : long - a) + (out - reach / 2) * SLANT, k = Math.floor(u / apart), d = Math.abs(u - (k + 0.5) * apart);
              if (k >= 0 && k < many) {
                const turn = show === 'on' ? (moved - k + 300) % 3 : 2;
                if (show === 'full') c = d < 7 ? hot : d < 19 ? bright : d < 27 ? glare : c;
                else if (turn === 0) c = d < 6 ? core : d < 17 ? glow : d < 24 ? halo : c;
                else if (turn === 1) c = d < 10 ? fading : d < 16 ? halo : c;
                else if (d < 6) c = off;
              }
            }
            map[j * w + i] = c;
          }
        }
      }
    });
  }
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

// ==== 1. Diet Meadows, the cow farm ====
// An easter egg: the cover of "Another Beer", with a beer shining in the sky, white doves,
// and a small man on a mountain with his arms out to it
const ALBUM = 445, TOP = 130; // how far around the horizon it is, and how tall the farm's scenery is
const BEER = ['.eeeeeeeee.', 'efffffffffe', 'eoaooooooqe', 'eoaooooooqe', 'eoaooooooqe', 'eoaooooooqe', 'eoaooooooqe', '.eoaooooqe.', '.eoaooooqe.', '.eyayyyyoe.', '.eyayyyyoe.', '.eyayyyyoe.', '..elallye..', '..elallye..', '..elallye..', '..eeeeeee..'];
const MAN = ['..........s', '.........kk', '...hh...kk.', '..shhk.kk..', '..sshkkk...', '...skkkk...', '..kwwkk....', 'skkwwkkk...', 'k..wwkkk...', '...kkkkk...', '...kkkk....', '...kkkk....', '...kk.kk...', '...kk.kk...', '...kk.kk...', '..kkk.kkk..'];
const DOVE = ['.w.....', '.ww...w', '..wwwww', '...www.', '..w....'];
const stamp = (pen, rows, colors, x, y) => rows.forEach((row, j) => [...row].forEach((c, i) => { if (colors[c]) { pen.fillStyle = colors[c]; pen.fillRect(x + i, y + j, 1, 1); } }));
const shineBeer = (pen, x, y) => {
  // Light, in flat steps like the rest of the sky: a halo, long thin rays, and a white middle
  const RAYS = 16, disc = (r, color) => { pen.fillStyle = color; for (let j = -r; j <= r; j++) { const w = Math.round(Math.sqrt(r * r - j * j)); pen.fillRect(x - w, y + j, w * 2 + 1, 1); } };
  disc(21, 'rgb(255 255 255 / 0.2)');
  for (let j = -40; j <= 40; j++) for (let i = -40; i <= 40; i++) {
    const d = Math.hypot(i, j), turn = (Math.atan2(j, i) / TAU + 1) * RAYS, n = Math.round(turn), long = [40, 25, 33, 25][n % 4], off = Math.abs(turn - n) / RAYS * TAU * d;
    if (d < 12 || d > long || off > (n % 2 ? 0.6 : 1.3) * (1 - d / long) + 0.45) continue;
    pen.fillStyle = `rgb(255 255 255 / ${d < long * 0.5 ? 0.6 : 0.35})`; pen.fillRect(x + i, y + j, 1, 1);
  }
  disc(16, 'rgb(255 255 255 / 0.4)'); disc(12, 'rgb(255 255 255 / 0.92)');
  stamp(pen, BEER, { e: '#e0a868', f: '#fff4e0', o: '#f08838', q: '#e07028', a: '#ffc890', y: '#f8a440', l: '#f8c850' }, x - 5, y - 8);
  for (const [i, j] of [[-78, -24], [-66, -16], [-88, -13], [-58, -29], [-73, -7]]) stamp(pen, DOVE, { w: '#ffffff' }, x + i, y + j);
};
const raisePeaks = (pen, x, foot) => {
  const column = (at, h, parts) => { let y = foot - h; for (const [color, tall] of parts) { pen.fillStyle = color; pen.fillRect(at, y, 1, Math.min(tall, foot - y)); y += tall; } };
  // Snowy peaks far off on the left
  for (let i = -135; i < 50; i++) {
    const h = Math.round(42 - Math.abs(i + 50) * (i < -50 ? 0.4 : 0.32) - Math.abs((i + 600) % 23 - 11) * 0.7 + Math.sin(i * 0.9));
    column(x + i, h, [['#e8f4ff', 4 + (i * 7 & 3)], [i & 4 ? '#b0d0f0' : '#c4e0f8', 6], ['#80a4d0', 60]]);
  }
  // The dark mountain he's standing on, with snow on top
  for (let i = -24; i < 134; i++) {
    const u = (i - 66) / (i < 66 ? 90 : 68), h = Math.round(50 * (1 - Math.abs(u) ** 1.7) + Math.sin(i * 0.4) * 1.2);
    if (h > 0) column(x + i, h, [['#f0f8ff', Math.max(1, Math.round(5 - Math.abs(u) * 6 + (i * 5 & 3)))], ['#7c98c0', 2 + (i * 3 & 3)], [(i + 200) % 17 < 5 ? '#5a7098' : '#4e648c', 12], ['#425880', 60]]);
  }
  stamp(pen, MAN, { h: '#201418', s: '#e8b088', k: '#14101c', w: '#f8f8f8' }, x + 61, foot - 65);
};
const farmHills = () => {
  const [canvas, pen] = newCanvas(AROUND, TOP), random = randomFrom(5);
  const layer = (base, parts, colors, calm = () => 1) => {
    for (let x = 0; x < AROUND; x++) {
      const h = Math.round(base + wave(x, parts) * calm(x));
      pen.fillStyle = colors[1]; pen.fillRect(x, TOP - h, 1, h);
      pen.fillStyle = colors[0]; pen.fillRect(x, TOP - h, 1, 2);
      // Fields on the hillsides, as slanted stripes
      pen.fillStyle = colors[2];
      if ((x + h) % 46 < 20) for (let y = 5; y < h; y += 5) pen.fillRect(x, TOP - h + y + ((x >> 3) & 1), 1, 1);
    }
  };
  shineBeer(pen, ALBUM, TOP - 64);
  layer(31, [[3, 8, 1], [7, 5, 2], [13, 2, 0]], ['#88b8d8', '#6898c8', '#5c8cbc'], (x) => clamp((Math.abs(x - ALBUM) - 60) / 120, 0.2, 1)); // (lower under the beer)
  raisePeaks(pen, ALBUM, TOP);
  layer(20, [[4, 5, 3], [9, 4, 5], [17, 1.5, 1]], ['#80c078', '#58a068', '#4c9060']);
  // Tiny barns and a row of trees
  for (const x of [150, 520, 905, 1130]) {
    const y = TOP - Math.round(20 + wave(x, [[4, 5, 3], [9, 4, 5], [17, 1.5, 1]])) + 3;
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
      pen.fillRect(x - w, TOP - 4 + dy, w * 2, 1);
    }
  }
  return canvas;
};

const FIELDS = [ // painted on the ground: ploughed soil, or rows of crops
  { x1: 480, y1: 150, x2: 1130, y2: 420, kind: 'crop' }, { x1: 1720, y1: 430, x2: 2100, y2: 700, kind: 'crop' },
  { x1: 1010, y1: 1590, x2: 1530, y2: 1830, kind: 'soil' }, { x1: 1540, y1: 2360, x2: 1900, y2: 2470, kind: 'soil' },
];
const YARD = { x: 1200, y: 985 }; // the barn's, right ahead as you come down to the wiggle
const FARM = {
  id: 'farm', times: 'farm-5', name: 'DIET MEADOWS', road: 66, unit: 1.25,
  rough: 0.5, // top speed off the road, compared to on it
  // Mitch's layout: a wide loop, a wiggle along the top, and islands of grass on the way home
  route: curve([
    [2223, 1335, 96], [2262, 1163, 94], [2298, 991, 93], [2327, 818, 92], [2332, 647, 89], [2297, 487, 82], [2197, 361, 76], [2045, 277, 75], [1879, 242, 76], [1705, 260, 81],
    [1555, 357, 78], [1480, 515, 74], [1368, 645, 70], [1198, 676, 68], [1026, 680, 68], [868, 756, 68], [699, 820, 70], [527, 766, 72], [360, 760, 88], [236, 880, 102],
    [219, 1067, 102], [296, 1228, 90], [406, 1368, 80], [447, 1544, 76], [403, 1718, 80], [359, 1888, 94], [363, 2061, 112], [471, 2190, 110], [640, 2223, 88], [815, 2247, 82],
    [992, 2239, 102], [1166, 2210, 168], [1335, 2159, 210], [1505, 2114, 183], [1686, 2077, 191], [1859, 2060, 168], [2004, 1968, 116], [2122, 1843, 115], [2169, 1675, 106], [2187, 1501, 100],
  ]),
  islands: [{ x: 1283, y: 2173, r: 100 }, { x: 1648, y: 2070, r: 78 }, { x: 1846, y: 2153, r: 52 }],
  boxRows: [0.09, 0.53], // where the two sets of item boxes are, as parts of a lap
  pond: { x: 800, y: 1590, r: 105 },
  dust: ['#dcac70', '#e8c890', '#b47c48'], clods: ['#3c8c2c', '#88cc48', '#805030'],
  rails: ['#48404c', '#f0e8e0', '#b8b0bc'],
  sky: ['#2058d8', '#2868e0', '#3078e8', '#4088f0', '#5098f0', '#68a8f0', '#80b8f8', '#a0c8f8', '#c0d8f8', '#d8e8f8'],
  hills: farmHills, clouds: () => paintClouds(), earth: '#50a432',
  // The road lies a little lower than the grass on both sides. How high it is, in even steps around the lap, is measured from
  // pictures Mitch sent: level past the start, down through the big turn, then slowly up through the wiggle and the left side
  // to the top at the bottom left corner, and down to the islands
  valley: {
heights: [58, 59, 58, 52, 42, 30, 18, 12, 10, 13, 18, 24, 29, 35, 41, 45, 49, 53, 60, 72, 83, 83, 64, 46, 37, 34, 35, 41, 47, 53],
    lip: 14, foot: 48, base: 50, steep: 0.12, tight: 0.0045, most: 25, pull: 190, level: [{ x: 800, y: 1590, r: 125, down: 5 }, { x: 1200, y: 985, r: 150 }],
  },
  // Fences right beside the road, around the outside of the turns (and inside the last big one), which karts bounce off:
  // from and to = points along the lap, side = 1 for the right of the road, -1 for the left
  guards: [[62, 222, 1], [236, 286, -1], [294, 336, 1], [342, 372, -1], [378, 474, 1], [482, 530, -1], [538, 648, 1], [556, 612, -1], [764, 846, 1]],
  mounds: [ // the islands are little mounds, and there's a low hill under the orchard
    { x: 1283, y: 2173, long: 104, high: 26, round: true }, { x: 1648, y: 2070, long: 82, high: 21, round: true }, { x: 1846, y: 2153, long: 58, high: 14, round: true },
    { x: 1500, y: 1400, long: 330, high: 20, round: true },
  ],
  furnish(t, { place, outerFence, pen, clear }) {
    const { path, N, size, solids, offTrack, pastEdge, islands } = t, random = randomFrom(12);
    const cow = (x, y, angle, more) => place(random() < 0.5 ? 'cow1' : 'cow2', x, y, { scale: 0.52, angle, ...more });
    outerFence();
    // The farmyard
    const { x: mx, y: my } = YARD;
    place('barn', mx - 60, my, { scale: 1.7, angle: 0.5 });
    for (const m of [-50, 0, 50]) solids.push({ x: mx - 60 + Math.cos(0.5) * m, y: my + Math.sin(0.5) * m, r: 52 });
    place('silo', mx + 75, my - 85, { scale: 1.5, solid: 27 });
    place('silo', mx + 122, my - 42, { scale: 1.3, solid: 24 });
    place('tractor', mx + 130, my + 110, { scale: 0.66, angle: 2.4, solid: 16 });
    for (const [x, y] of [[-190, 105], [-172, 116], [-182, 132]]) place('can', mx + x, my + y, { scale: 0.55, solid: 6 });
    t.mill = place('windmill', 1890, 930, { scale: 1.45, solid: 20 });
    // The islands: a big tree to steer by, a cow and her calf having lunch, and a hay bale
    const [first, second, third] = islands;
    place('tree1', first.x, first.y, { scale: 1.6, solid: 15 });
    cow(second.x - 14, second.y - 12, 0.5, { scale: 0.62, solid: 12 }); cow(second.x + 26, second.y + 20, 2.6, { scale: 0.42, solid: 9 });
    place('bale', third.x, third.y, { scale: 0.8, angle: 0.6, solid: 13 });
    // Cows in their pens, watching the race
    for (const [x1, y1, x2, y2, n] of [[530, 1010, 830, 1270, 9], [1770, 1190, 2050, 1440, 8]]) {
      pen(x1, y1, x2, y2);
      for (let k = 0; k < n; k++) cow(x1 + 40 + (k % 3 + random() * 0.5) * (x2 - x1 - 80) / 2.5, y1 + 36 + (Math.floor(k / 3) + random() * 0.5) * (y2 - y1 - 72) / 2.5, random() * TAU);
    }
    // More of them along the outer fence
    for (let k = 0; k < 20; k++) {
      const along = 200 + random() * (size - 400), side = k % 4, off = 22 + random() * 16;
      const [x, y] = [[along, off], [size - off, along], [along, size - off], [off, along]][side];
      cow(x, y, [Math.PI / 2, Math.PI, -Math.PI / 2, 0][side] + random() - 0.5);
    }
    // Hay bales around the outside of the tight corners
    for (let k = 0; k < N; k += 5) {
      const p = path[k];
      if (Math.abs(p.bend) < 0.0041) continue;
      const m = -Math.sign(p.bend) * (p.half + 26), x = p.x - Math.sin(p.angle) * m, y = p.y + Math.cos(p.angle) * m;
      if (pastEdge(x, y) > 20 && Math.abs(offTrack(x, y)) < 900 && Math.min(x, y, size - x, size - y) > EDGE + 14) place('bale', x, y, { scale: 0.62, angle: p.angle + Math.PI / 2, solid: 10 });
    }
    for (const [x, y] of [[2390, 260], [1420, 420], [150, 640], [560, 1440], [230, 2360], [2350, 1980], [2010, 1700]]) if (clear(x, y, 10)) place('sign', x, y, { scale: 0.85, solid: 14 });
    // Corn in the crop fields
    for (const f of FIELDS) if (f.kind === 'crop') for (let y = f.y1 + 14; y < f.y2; y += 32) for (let x = f.x1 + 12; x < f.x2; x += 28) if (pastEdge(x, y) > 14) place('corn', x, y, { scale: 0.72 });
    // An orchard in rows, then a line of trees inside the fence and another around the big field
    const tree = (x, y, wobble = 0) => {
      const tx = x + (random() - 0.5) * wobble, ty = y + (random() - 0.5) * wobble;
      if (clear(tx, ty, 26)) place(random() < 0.5 ? 'tree1' : 'tree2', tx, ty, { scale: 0.95, solid: 9 });
    };
    for (let y = 0; y < 3; y++) for (let x = 0; x < 5; x++) tree(1510 + x * 84 - y * 12, 800 + y * 84);
    for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) tree(1130 + x * 84, 1330 + y * 84);
    for (let y = 0; y < 2; y++) for (let x = 0; x < 5; x++) tree(1660 + x * 84, 1610 + y * 90);
    for (let along = 110; along < size - 100; along += 92) for (const [x, y] of [[along, 108], [size - 108, along], [size - along, size - 108], [108, size - along]]) tree(x, y, 34);
    for (let along = 0; along < 7; along++) tree(500 + along * 100, 470, 20);
    for (let k = 0; k < 7; k++) tree(YARD.x + Math.cos((k + 0.5) / 14 * TAU) * 310, YARD.y + Math.sin((k + 0.5) / 14 * TAU) * 260, 40); // (behind the barn)
  },
  paint(map, { along, blob, all, t }) {
    const { pond, islands, unit } = t, random = randomFrom(3);
    const grass = [ink('#5cb038'), ink('#50a432')], blade = ink('#3c8c2c'), tip = ink('#88cc48'), rim = ink('#387828');
    const dirt = ink('#c89058'), damp = ink('#b47c48'), dust = ink('#dcac70'), rut = ink('#a06c3c'), bank = ink('#805030');
    const white = ink('#f8f0e8'), black = ink('#282430');
    const soil = [ink('#8c5830'), ink('#744424')], crop = [ink('#a8b038'), ink('#7c9428')];
    const water = [ink('#3088d8'), ink('#2878c8')], shine = ink('#90d0f8'), mud = ink('#886038');
    const flowers = [ink('#f8f8f8'), ink('#f8d838'), ink('#f088b0')];
    const meadow = (x, y) => { // mown squares of two greens, with tufts drawn 2 pixels thick
      const i = Math.round(x / unit), j = Math.round(y / unit), speck = noise[((j >> 1) * 193 + (j >> 5) * 37 & 255) << 8 | (i >> 1) + (i >> 9) * 91 & 255];
      return speck > 0.965 ? blade : speck < 0.03 ? tip : grass[(x >> 6) + (y >> 6) & 1];
    };
    all((x, y) => {
      const f = FIELDS.find((f) => x >= f.x1 && x < f.x2 && y >= f.y1 && y < f.y2);
      if (!f) return meadow(x, y);
      return f.kind === 'crop' ? ((y - f.y1) % 32 < 20 ? soil[0] : crop[(x >> 2) & 1]) : soil[x % 16 < 9 ? 0 : 1];
    });
    // Trodden earth around the barn
    blob(YARD.x, YARD.y, 230, (d, x, y) => (d < 1 ? (d > 0.95 || rough(x, y, 5) > 0.74 ? damp : dirt) : undefined));
    blob(pond.x, pond.y, pond.r + 9, (d, x, y) => (d < 1 ? (d > 0.92 ? mud : rough(x, y * 3, 14) > 0.76 ? shine : water[(y >> 3) & 1]) : undefined), 0.12);
    for (let k = 0; k < 900; k++) { // little flowers
      const x = 4 + Math.floor(random() * (SIZE - 8)), y = 4 + Math.floor(random() * (SIZE - 8)), c = flowers[k % 3];
      if (!grass.includes(map[y * SIZE + x])) continue;
      for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) map[(y + b) * SIZE + x + a] = c;
    }
    // The dirt track, with the islands left out
    along(230, (x, y, side, far, p) => {
      const bump = (rough(x, y, 7) - 0.5) * 9;
      let d = Math.abs(side) - p.half;
      if (d > 14) return;
      for (const i of islands) d = Math.max(d, i.r - Math.hypot(x - i.x, y - i.y));
      d += bump;
      if (d > 5) return;
      if (d > 2) return rim;
      if (d > -2) return bank;
      const r = rough(x, y, 4), wear = rough(far, side, 26), lanes = p.half > 90 ? [-86, -58, -30, 30, 58, 86] : [-30, -14, 14, 30];
      let c = r > 0.8 ? damp : r < 0.17 ? dust : dirt;
      for (const lane of lanes) if (Math.abs(side - lane - (wear - 0.5) * 10) < 2.4 && rough(far, lane * 9, 13) > 0.36) c = rut;
      // Cowhide curbs on the inside of corners
      const inner = side * Math.sign(p.bend) - p.half;
      if (Math.abs(p.bend) > 0.003 && inner > -13) c = inner < -11 ? bank : rough(x + 77, y, 9) > 0.52 ? black : white;
      return c;
    });
  },
};

// ==== 2. Picnic Park: checkered cloth winding across a wooden picnic table ====
const cookoutHorizon = () => { // the garden on a sunny day: a white fence, with houses and trees behind it
  const [canvas, pen] = newCanvas(AROUND, 64), random = randomFrom(8);
  const trees = (base, parts, light, dark) => {
    for (let x = 0; x < AROUND; x++) {
      const h = Math.round(base + wave(x, parts) + Math.abs(Math.sin(x * 0.21)) * 3);
      pen.fillStyle = dark; pen.fillRect(x, 64 - h, 1, h);
      pen.fillStyle = light; pen.fillRect(x, 64 - h, 1, 3);
    }
  };
  trees(34, [[5, 5, 1], [11, 3, 2]], '#a0d0b0', '#80b8a0');
  for (const [x, wall, shade, roof] of [[150, '#f8f0d8', '#d8c8b0', '#b86050'], [780, '#c8e0f0', '#a0c0d8', '#687898']]) {
    pen.fillStyle = shade; pen.fillRect(x - 1, 24, 76, 40);
    pen.fillStyle = wall; pen.fillRect(x, 25, 70, 39);
    pen.fillStyle = roof; for (let j = 0; j < 20; j++) pen.fillRect(x - 6 + j * 1.5 | 0, 24 - j, 86 - j * 3, 1);
    pen.fillRect(x + 54, 0, 9, 18);
    for (const w of [10, 30, 50]) { pen.fillStyle = '#f8f8f8'; pen.fillRect(x + w, 31, 14, 12); pen.fillStyle = '#6898c0'; pen.fillRect(x + w + 1, 32, 12, 10); pen.fillStyle = '#f8f8f8'; pen.fillRect(x + w + 6, 32, 2, 10); }
  }
  for (let k = 0; k < 16; k++) { // bushes
    const x = random() * AROUND, r = 8 + random() * 7;
    for (let dy = -r; dy <= 20; dy++) { const w = dy < 0 ? Math.sqrt(r * r - dy * dy) : r; pen.fillStyle = dy < -r / 3 ? '#70b858' : '#509848'; pen.fillRect(Math.round(x - w), Math.round(50 + dy), Math.round(w * 2), 1); }
  }
  pen.fillStyle = '#58a048'; pen.fillRect(0, 54, AROUND, 10);
  for (let x = 0; x < AROUND; x++) { // the fence: pointed white pickets on two rails
    const at = x % 11;
    pen.fillStyle = '#d0d8e8'; pen.fillRect(x, 49, 1, 2); pen.fillRect(x, 58, 1, 2);
    if (at > 6) continue;
    const top = 42 + Math.abs(at - 3);
    pen.fillStyle = at === 6 ? '#b8c4d8' : '#f8f8f8'; pen.fillRect(x, top, 1, 64 - top);
  }
  // Someone's grilling
  const x = 545;
  pen.fillStyle = '#383040'; pen.fillRect(x - 11, 40, 22, 11); pen.fillRect(x - 9, 38, 18, 15); pen.fillRect(x - 8, 53, 2, 11); pen.fillRect(x + 6, 53, 2, 11);
  pen.fillStyle = '#d83830'; pen.fillRect(x - 10, 41, 20, 4); pen.fillRect(x - 8, 39, 16, 3); pen.fillStyle = '#a82828'; pen.fillRect(x - 10, 47, 20, 3); pen.fillRect(x - 7, 50, 14, 2);
  pen.fillStyle = '#e8e8f0'; pen.fillRect(x - 11, 45, 22, 1); pen.fillRect(x - 2, 36, 4, 2);
  for (let k = 0; k < 9; k++) { const r = 1.5 + k * 0.5; pen.fillStyle = k % 2 ? '#d8e0e8' : '#e8f0f0'; pen.fillRect(Math.round(x + 2 + Math.sin(k * 0.9) * 3 + k - r), Math.round(33 - k * 3.6 - r), Math.round(r * 2), Math.round(r * 2)); }
  return canvas;
};

// The table is set for a real meal. Guests sit at its edges, each with a plate, a napkin, a
// fork on the left, a knife and spoon on the right, and a drink. What they share is between
// them, a course to each part of the track: drinks and the basket along the start, sweet
// things in the first loop, condiments in the hairpin, and what's off the grill in the last loop
const GUESTS = [ // where their plate is, which way they face, and what they're having
  { x: 1000, y: 232, face: TAU / 4, r: 104, food: ['burger', 1.4, 46], drink: ['soda', 1.0, 22] },
  { x: 1868, y: 1050, face: TAU / 2, r: 92, food: ['hotdog', 1.4, 42], drink: ['party', 1.0, 23] },
  { x: 1034, y: 1862, face: -TAU / 4, r: 96, food: ['steak', 1.6, 50], drink: ['soda', 1.0, 22, -14] },
];
// Shared things. dish = what's painted on the wood (with its size, and the second size for long
// ones), food = what stands there: picture, spot, scale, and how much of it is solid
const SPREAD = [
  // Something to drink: a pitcher, with cups to fill and a cola for whoever doesn't want lemonade
  { x: 480, y: 545, food: [['pitcher', 0, -20, 1.6, 46], ['party', -86, 44, 1.0, 23], ['party', -40, 82, 1.0, 23], ['soda', 92, 50, 1.1, 24]] },
  { x: 470, y: 975, food: [['basket', 0, 0, 1.6, 0]], solid: [[-57, 0, 57], [57, 0, 57], [0, 0, 68]], angle: 1.45 },
  { x: 486, y: 1300, dish: 'plate', r: 104, food: [['melon', -34, -26, 1.1, 34], ['melon', 34, 28, 1.1, 34]] },
  { x: 490, y: 1590, dish: 'platter', r: 146, r2: 84, angle: 0, food: [['cob', -62, 0, 1.3, 36], ['cob', 4, 6, 1.3, 36], ['cob', 66, -4, 1.3, 36]] },
  // Fruit and pie
  { x: 1604, y: 425, dish: 'plate', r: 106, food: [['fruit', 0, 0, 1.45, 76]] },
  { x: 1580, y: 660, dish: 'plate', r: 88, food: [['pie', 0, 0, 1.15, 46]] },
  // Hot dogs, on the way from one to the other
  { x: 716, y: 770, dish: 'platter', r: 108, r2: 72, angle: 0.3, food: [['hotdog', -34, 0, 1.2, 34], ['hotdog', 38, 0, 1.2, 34]] },
  // Condiments, where everybody can reach them, next to the ribs
  { x: 1010, y: 1116, food: [['ketchup', -32, 4, 1.2, 26], ['mustard', 30, -10, 1.2, 26], ['shaker', 78, 18, 1.0, 20]] },
  { x: 1440, y: 1082, dish: 'platter', r: 128, r2: 74, angle: -0.08, food: [['ribs', 0, 0, 1.3, 50]] },
  // Chips and more burgers
  { x: 772, y: 1470, dish: 'plate', r: 88, food: [['chips', 0, 0, 1.35, 56]] },
  { x: 1090, y: 1440, dish: 'platter', r: 118, r2: 66, angle: 0, food: [['burger', -50, 0, 1.0, 34], ['burger', 48, 0, 1.0, 34]] },
  // Steaks, resting on the cutting board
  { x: 1570, y: 1545, dish: 'board', r: 186, r2: 112, food: [['steak', -74, 6, 1.7, 52], ['steak', 78, -6, 1.7, 52]] },
];
const SILVERWARE = [[1706, 662, 1.4, 2, 1.2], [1560, 1698, 0, 1, 1.5]]; // for the pie and the steaks: spot, direction, which (0 fork, 1 knife, 2 spoon), scale
const NAPKINS = [];
for (const { x, y, face, r, food: [name, scale, room], drink } of GUESTS) {
  const at = (right, on) => [x - Math.sin(face) * right + Math.cos(face) * on, y + Math.cos(face) * right + Math.sin(face) * on];
  SPREAD.push({ x, y, dish: 'plate', r, food: [[name, 0, 0, scale, room]] });
  const near = drink[3] ?? 30, [dx, dy] = at(r + near, r + 18 + Math.min(0, near) / 2); // (closer in, where the road is)
  SPREAD.push({ x: dx, y: dy, food: [[drink[0], 0, 0, drink[1], drink[2]]] });
  NAPKINS.push([...at(-r - 46, -6), face + TAU / 4]);
  SILVERWARE.push([...at(-r - 46, -6), face, 0, 1.15], [...at(r + 24, -14), face, 1, 1.15], [...at(r + 54, -14), face, 2, 1.15]);
}
const TURNED = ['hotdog', 'cob', 'melon', 'ribs', 'steak']; // these lie any which way
const SAUCES = [ // puddles on the road that make karts slide: part of a lap, side, size, sauce
  [0.274, -0.62, 25, 'ketchup'], [0.798, 0.62, 25, 'mustard'],
];
// On the last lap, giant hands set these down in front of you: part of a lap, side
// (past 1 = beside the track), picture, its scale, how much is solid, and where the
// hand holds it
const SERVED = {
  party: ['party', 0.85, 19, 2], soda: ['soda', 0.8, 17, 12], burger: ['serving-burger', 0.74, 32, -16], hotdog: ['serving-hotdog', 0.74, 32, -18], pie: ['pie', 0.72, 29, -20], shaker: ['shaker', 0.95, 17, 0],
};
const COURSES = [[0.135, 0.45, 'burger'], [0.188, 1.6, 'shaker'], [0.240, -0.5, 'party'], [0.330, -0.5, 'soda'], [0.405, 0.45, 'pie'], [0.455, -0.5, 'party'], [0.560, 0.45, 'hotdog'], [0.612, -1.6, 'soda'], [0.705, 0.45, 'burger'], [0.835, -0.5, 'party'], [0.930, 0.45, 'pie'], [0.975, -0.5, 'soda']]; // (all where you can see them coming)
const COOKOUT = {
  id: 'cookout', times: 'cookout-9', name: 'PICNIC PARK', road: 61, unit: 1, skip: 0.06, rough: 0.55, sheet: true,
  // Mitch's layout, clockwise from the left: two tall loops, a hairpin into the middle, and a bump on the way home
  route: curve([
    [200, 858, 74], [200, 694, 74], [201, 530, 74], [221, 367, 74], [312, 235, 76], [467, 190, 78], [616, 250, 70], [713, 381, 64],
    [794, 524, 64], [923, 620, 61], [1085, 631, 60], [1229, 561, 64], [1298, 413, 65], [1369, 267, 67], [1512, 193, 63], [1673, 214, 66],
    [1793, 322, 65], [1848, 476, 61], [1845, 639, 61], [1776, 785, 60], [1631, 857, 60], [1469, 884, 62], [1308, 912, 62], [1146, 940, 62],
    [984, 967, 62], [824, 1003, 62], [720, 1120, 62], [782, 1263, 62], [941, 1296, 62], [1104, 1289, 62], [1268, 1272, 62], [1431, 1255, 61],
    [1595, 1251, 60], [1749, 1301, 64], [1839, 1434, 62], [1842, 1597, 59], [1759, 1735, 61], [1612, 1804, 62], [1449, 1821, 60], [1292, 1781, 66],
    [1185, 1658, 69], [1034, 1608, 62], [886, 1672, 60], [763, 1781, 60], [623, 1864, 60], [461, 1887, 61], [316, 1819, 63], [241, 1675, 61],
    [209, 1514, 68], [200, 1350, 74], [200, 1186, 74], [200, 1022, 74],
  ]),
  boxRows: [0.055, 0.59],
  dust: ['#f8f0e8', '#e89890', '#d8c8b8'], clods: ['#f8f0e8', '#c83840', '#e89890'],
  sky: ['#3088e0', '#4098e8', '#50a8f0', '#68b8f0', '#80c8f8', '#98d8f8', '#b0e0f8', '#c8e8f8', '#d8f0f8'],
  hills: cookoutHorizon, clouds: () => paintClouds(), earth: '#60a840', mounds: [],
  // It's an old table, and its wood has warped a little. Only slight slopes, each one long: up to the middle of the first
  // diagonal, down around the top right corner, up to the turn after it, down into the hairpin (so you look into it from
  // above), up and over to the right side, and the bump on the way home. The start is level
  valley: {
    tops: [[0.03, 30], [0.09, 30], [0.185, 51], [0.29, 21], [0.4, 46], [0.505, 17], [0.615, 46], [0.715, 22], [0.8, 41], [0.885, 20], [0.97, 30]],
    lip: 6, foot: 34, base: 30, steep: 0.07, tight: 0.005, most: 12, pull: 190,
  },
  furnish(t, { place, road }) {
    const { N, path, beside, solids } = t, random = randomFrom(44);
    // The food is solid shapes (see food.js). What has a front faces you as you come up to it
    t.food = [];
    const set = (name, x, y, scale, angle) => t.food.push({ name, x, y, scale, angle });
    const ahead = (x, y) => { const k = path.reduce((best, p, j) => (Math.hypot(p.x - x, p.y - y) < Math.hypot(path[best].x - x, path[best].y - y) ? j : best), 0), from = t.pathAt(k - 26); return Math.atan2(y - from.y, x - from.x); };
    t.slicks = SAUCES.map(([part, side, r, sauce]) => ({ ...beside(part * N, side * t.pathAt(part * N).half), r, sauce }));
    for (const { x, y, angle = 0, food, solid = [] } of SPREAD) {
      const cos = Math.cos(angle), sin = Math.sin(angle), at = (a, b) => [x + a * cos - b * sin, y + a * sin + b * cos];
      food.forEach(([name, a, b, scale, room], k) => { const [fx, fy] = at(a, b); set(name, fx, fy, scale, name === 'basket' ? angle - TAU / 4 : TURNED.includes(name) ? k * 0.7 + x : ahead(fx, fy)); if (room) solids.push({ x: fx, y: fy, r: room }); });
      for (const [a, b, r] of solid) { const [sx, sy] = at(a, b); solids.push({ x: sx, y: sy, r }); }
    }
    // Ants, on their way to the pie
    for (let k = 0; k < 9; k++) set('ant', 1240 + k * 24, 762 - k * 6 + Math.sin(k * 0.7) * 8, 0.5, -0.24);
    // The hairpin is easier to read with a sign at the end of it
    const turn = t.path.reduce((most, p, k) => (Math.abs(p.bend) > Math.abs(t.path[most].bend) ? k : most), 0), spot = beside(turn - 14, t.path[turn].bend > 0 ? -road - 44 : road + 44);
    set(t.path[turn].bend > 0 ? 'turn-right' : 'turn-left', spot.x, spot.y, 0.8, ahead(spot.x, spot.y)); solids.push({ ...spot, r: 12 });
    t.drops = COURSES.map(([part, side, what]) => { const [name, scale, r, grip] = SERVED[what]; return { at: Math.round(part * N), plan: side, name, scale, r, grip }; });
    // A crowd at the start line
    for (const m of [-1, 1]) for (let k = 0; k < 5; k++) {
      const p = beside(-12 + k * 5, m * (t.path[0].half + 34 + random() * 22));
      if (t.pastEdge(p.x, p.y) > 20 && [...t.things, ...t.food].every((o) => Math.hypot(o.x - p.x, o.y - p.y) > 34)) place(k % 2 ? 'cow1' : 'cow2', p.x, p.y, { scale: 0.52, angle: t.path[0].angle - m * TAU / 4 + (random() - 0.5) });
    }
  },
  beyond: (x, y) => ink((x >> 5) + (y >> 5) & 1 ? '#60a840' : '#68b048'),
  paint(map, { along, blob, panel, all, t }) {
    const R = t.road, { size } = t;
    // The table: long planks, kept plain so the track stands out
    const planks = ['#d8a868', '#d0a060', '#e0b070', '#d4a464'].map(ink), grain = ['#c89858', '#c09050', '#d0a060', '#c49454'].map(ink), gap = ink('#885830'), lip = ink('#f0c890'), under = ink('#5c3820'), lawn = [ink('#68b048'), ink('#60a840')];
    all((x, y) => {
      const edge = Math.min(x, y, size - x, size - y), plank = Math.floor(y / 136), across = y - plank * 136;
      if (edge < 30) return lawn[(x >> 5) + (y >> 5) & 1];
      if (edge < 40) return under;
      if (across < 4) return gap;
      if (edge < 44 || across < 7) return lip;
      return rough(x + plank * 700, y * 14, 90) > 0.72 ? grain[plank * 7 % 4] : planks[plank * 7 % 4];
    });
    // Dishes
    const dark = ink('#7c4c28'), china = ink('#f4f4f8'), rim = ink('#4878c8'), dip = ink('#d0d4e4'), steel = ink('#b8c0d4'), steel2 = ink('#d8e0f0'), steel3 = ink('#8890a8'), board = [ink('#c88c50'), ink('#b87c44')], bark = ink('#885028'), juice = ink('#a04834');
    for (const d of SPREAD) {
      if (d.dish === 'plate') {
        blob(d.x + 6, d.y + 9, d.r, (v) => (v < 1 ? dark : undefined), 0);
        blob(d.x, d.y, d.r, (v) => (v > 1 ? undefined : v > 0.95 ? dip : v > 0.88 ? rim : v > 0.7 && v < 0.73 ? dip : china), 0);
      } else if (d.dish === 'platter') {
        panel(d.x + 7, d.y + 10, d.r, d.r2, d.angle, (u, v) => (Math.hypot(u / d.r, v / d.r2) < 1 ? dark : undefined));
        panel(d.x, d.y, d.r, d.r2, d.angle, (u, v) => { const o = Math.hypot(u / d.r, v / d.r2); return o > 1 ? undefined : o > 0.96 ? steel3 : o > 0.86 ? steel2 : o > 0.82 ? steel3 : (u + v) % 60 < 9 && (u + v) % 60 > 0 ? steel2 : steel; });
      } else if (d.dish === 'board') {
        const corner = (u, v, by) => { const a = Math.max(0, Math.abs(u) - d.r + 30 + by), b = Math.max(0, Math.abs(v) - d.r2 + 30 + by); return Math.hypot(a, b) < 30; };
        panel(d.x + 8, d.y + 11, d.r, d.r2, 0, (u, v) => (corner(u, v, 0) ? dark : undefined));
        panel(d.x, d.y, d.r, d.r2, 0, (u, v) => (!corner(u, v, 0) ? undefined : !corner(u, v, 5) || (!corner(u, v, 18) && corner(u, v, 14)) ? bark : Math.hypot(u + d.r - 34, v) < 12 ? dark : rough(u, v * 9, 40) > 0.62 ? board[1] : board[0]));
        for (const [, a, b] of d.food) blob(d.x + a, d.y + b, 64, (v, x, y, was) => (v < 1 ? blend(was, juice, 0.55) : undefined), 0.7);
      }
    }
    // What stands on the wood itself has a shadow
    for (const { x: cx, y: cy, dish, food, angle = 0 } of SPREAD) if (!dish) for (const [name, a, b, scale, room] of food) {
      const shade = (was) => blend(was, dark, 0.5);
      if (name === 'basket') panel(cx + 7, cy + 10, 62 * scale, 40 * scale, angle, (u, v, was) => shade(was)); else blob(cx + a + 5, cy + b + 7, room * 1.06, (v, x, y, was) => (v < 1 ? shade(was) : undefined), 0);
    }
    const paper = ink('#f8f8f8'), fold = ink('#c8d0e0'), blue = ink('#5888d0');
    for (const [x, y, a] of NAPKINS) {
      panel(x + 4, y + 6, 40, 56, a, () => dark);
      panel(x, y, 40, 56, a, (u, v) => (Math.abs(u) > 38 || Math.abs(v) > 54 || Math.abs(u) < 1.5 ? fold : Math.abs(v) > 40 && Math.abs(v) < 46 ? blue : paper));
    }
    // The track: a long checkered cloth with a white hem
    const cloth = [ink('#f8f4ec'), ink('#ec9890'), ink('#d84448')], hem = ink('#f8f8f8'), stitch = ink('#d04048');
    const check = (x, y) => (Math.floor(x / 48) & 1) + (Math.floor(y / 48) & 1);
    const plastic = ink('#f8f8f8'), dull = ink('#c0c8dc'), line = ink('#606c94');
    const cutlery = (u, v, kind) => { // how far inside its outline a spot is (minus = outside). u = along it, v = across
      const w = Math.abs(v), handle = Math.min(5.4 - w, u - 2, 66 - u);
      if (kind === 1) return Math.max(handle, u > 50 && u < 118 ? Math.min(v + 5.4, 8.4 - v - Math.max(0, u - 98) ** 2 / 30) : -9); // knife
      if (kind === 2) return Math.max(handle, (1 - Math.hypot((u - 92) / 25, v / 12)) * 12); // spoon
      const tines = u > 92 && w < 11 && Math.min(Math.abs(w - 3.6), 9) < 1.7 ? -1 : 9; // fork
      return Math.max(Math.min(3.6 - w, u - 40, 80 - u), handle, Math.min(11 - w - Math.max(0, 80 - u) * 0.7, u - 66, 118 - u, tines));
    };
    for (const [cx, cy, angle, kind, scale] of SILVERWARE) {
      const lay = (paint) => (u, v) => paint(cutlery(u / scale + 60, v / scale, kind), u / scale + 60, v / scale);
      panel(cx + 5, cy + 7, 72 * scale, 16 * scale, angle, lay((inside) => (inside > 0 ? dark : undefined)));
      panel(cx, cy, 72 * scale, 16 * scale, angle, lay((inside, u, v) => (inside > 1.4 ? ((v > 2 && inside < 3.6) || (u > 8 && u < 58 && Math.abs(v) < 1.2) ? dull : plastic) : inside > 0 ? line : undefined))); // (shaded on one side, with a groove down the handle)
    }
    along(R + 40, (x, y, side, far, p) => {
      const d = Math.abs(side) - p.half + R;
      if (d < R - 6) return cloth[check(x, y)];
      if (d < R + 3) return d > R - 3 && d < R - 0.5 && far % 16 < 9 ? stitch : hem;
      return d < R + 7 ? dark : undefined;
    });
    const paints = { ketchup: ['#7c1018', '#c81c20', '#f87058'], mustard: ['#a86810', '#f0b820', '#f8e890'] };
    for (const s of t.slicks) {
      const [line2, sauce, gleam] = paints[s.sauce].map(ink), a = randomFrom(Math.round(s.x));
      const paint = (d, x, y) => (d > 1.12 ? undefined : d > 1 ? line2 : rough(x, y * 2, 9) > 0.8 ? gleam : sauce);
      blob(s.x, s.y, s.r, paint, 0.5);
      for (let k = 0; k < 5; k++) { const at = a() * TAU, far = s.r * (1.25 + a() * 0.5); blob(s.x + Math.cos(at) * far, s.y + Math.sin(at) * far, 3 + a() * 3, paint, 0.2); }
    }
  },
};

// ==== 3. Neo Beef City: wide avenues between tall buildings, in the rain ====
const cityHorizon = () => {
  const [canvas, pen] = newCanvas(AROUND, 64), random = randomFrom(31);
  for (const [color, lit, low, high, chance] of [['#141a30', '#2c3450', 30, 32, 0.08], ['#0c1020', '#8c6c38', 12, 34, 0.09]]) for (let x = 0; x < AROUND;) {
    const w = Math.min(AROUND - x, 18 + Math.floor(random() * 26)), h = low + Math.floor(random() * high);
    pen.fillStyle = color; pen.fillRect(x, 64 - h, w - 1, h);
    if (random() < 0.4) pen.fillRect(x + (w >> 1), 64 - h - 6, 1, 6);
    for (let b = 64 - h + 3; b < 62; b += 4) for (let a = x + 2; a < x + w - 3; a += 3) if (random() < chance) { pen.fillStyle = lit; pen.fillRect(a, b, 1, 2); }
    x += w;
  }
  return canvas;
};
const TEXEL = 2; // how much building one pixel of its picture covers
// Pictures of building fronts, drawn flat. city.js puts them up.
// power = false: the same buildings with the lights out
const DOOR = { wide: 124, high: 88 }; // the way into the meat locker
const paintFronts = (power = true) => {
  const word = (pen, text, x, y, size, color, glow) => { // neon letters, centered on x
    const left = Math.round(x - (text.length * 6 - 1) * size / 2), dots = [...text].flatMap((ch, k) => (LETTERS[ch] || []).flatMap((bits, a) => [0, 1, 2, 3, 4, 5, 6].filter((b) => bits >> b & 1).map((b) => [left + (k * 6 + a) * size, y + b * size])));
    pen.fillStyle = glow; for (const [a, b] of dots) pen.fillRect(a - 2, b - 2, size + 4, size + 4);
    pen.fillStyle = color; for (const [a, b] of dots) pen.fillRect(a, b, size, size);
  };
  // wide and high in units. floors start above the ground floor, which "shop" draws
  const front = (seed, wide, high, wall, trim, { step = 17, rise = 25, lit = 0.13, brick = false, shop, sign, neon, only } = {}) => {
    const w = wide / TEXEL, h = high / TEXEL, [canvas, pen] = newCanvas(w, h), random = randomFrom(seed), ground = 44;
    const box = (color, x, y, a, b) => { pen.fillStyle = color; pen.fillRect(Math.round(x), Math.round(y), Math.round(a), Math.round(b)); };
    if (only) { neon({ pen, box, w, h, g: h - ground }, true); return canvas; } // (just the glowing parts)
    box(wall, 0, 0, w, h);
    if (brick) for (let y = 0; y < h; y += 4) for (let x = (y >> 2) % 2 * 4; x < w; x += 8) if (random() < 0.3) box(trim, x, y, 7, 1);
    for (let k = 0; k < 14; k++) { const x = random() * w; for (let y = 0; y < h; y += 3) if (random() < 0.5) box(trim, x, y, 1, 2); } // rain running down
    box(trim, 0, 0, w, 5); box('#080a14', 0, 5, w, 1); box(trim, 0, 0, 2, h); box('#080a14', w - 2, 0, 2, h);
    const across = Math.floor((w - 12) / step), left = (w - across * step) / 2 + step * 0.2;
    for (let y = 14; y < h - ground - rise + 6; y += rise) for (let k = 0; k < across; k++) {
      const x = left + k * step, a = Math.round(step * 0.6), b = Math.round(rise * 0.58), on = random() < lit && power;
      box('#080a14', x - 1, y - 1, a + 2, b + 2);
      box(on ? (random() < 0.3 ? '#c08040' : '#d8a850') : random() < 0.3 ? '#1c2844' : '#121a30', x, y, a, b);
      if (on) { box('#f0d080', x + 1, y + 1, a - 2, b * 0.4); if (random() < 0.3) box('#302018', x + a * 0.3, y + b * 0.4, a * 0.4, b * 0.6); } // (someone's home)
      box(wall, x + (a >> 1), y, 1, b); box(trim, x - 2, y + b + 1, a + 4, 2);
    }
    const g = h - ground;
    box('#080a14', 0, g - 3, w, 2); box(trim, 0, g - 1, w, 2);
    if (shop) shop({ pen, box, w, g, h, random });
    else { // a stoop, and shuttered windows
      const door = w * (0.3 + random() * 0.4);
      for (const x of [0.08, 0.72]) { box('#080a14', w * x, g + 9, w * 0.2, 24); for (let y = g + 11; y < g + 32; y += 3) box('#1c2238', w * x + 1, y, w * 0.2 - 2, 2); }
      box('#080a14', door - 1, g + 8, 18, 36); box('#241c2c', door, g + 9, 16, 35); box(power ? '#d8a850' : '#1c2844', door + 3, g + 11, 10, 5); box(trim, door - 4, g + 5, 24, 3);
    }
    if (sign) sign({ pen, box, w, h, g });
    if (neon) neon({ pen, box, w, h, g }, power);
    return canvas;
  };
  const butcher = ({ box, w, g }) => { // a lit window full of hams
    const [pane, bright] = power ? ['#c89848', '#f0cc78'] : ['#1a2036', '#20283e'];
    box('#080a14', 8, g + 14, w - 40, 26); box(pane, 9, g + 15, w - 42, 24); box(bright, 9, g + 15, w - 42, 9);
    for (let x = 16; x < w - 40; x += 13) { box('#402028', x + 2, g + 15, 1, 4); box('#8c2c34', x - 1, g + 19, 7, 11); box('#c85058', x, g + 20, 3, 7); box('#f0d8c0', x + 1, g + 30, 3, 4); }
    box('#080a14', w - 26, g + 12, 18, 32); box(pane, w - 24, g + 14, 14, 16); box('#302030', w - 24, g + 31, 14, 13);
    for (let x = 4; x < w - 4; x += 8) box((x >> 3) & 1 ? '#a89ca8' : '#7c2030', x, g + 6, 8, 6);
    box('#080a14', 6, g - 26, w - 12, 25);
  };
  const DEAD = ['#343a52', '#141828'];
  const name = (text, ...colors) => ({ pen, w, g }, on) => word(pen, text, w / 2, g - 21, 2, ...(on ? colors : DEAD));
  const dim = ({ box, w, g }) => { box('#080a14', 8, g + 12, w - 16, 28); for (let y = g + 14; y < g + 40; y += 3) box('#1a2036', 9, y, w - 18, 2); box('#30384c', w / 2 - 14, g + 26, 28, 5); };
  const PINK = ['#f888c8', '#701850'], CYAN = ['#90f0f8', '#105068'], RED = ['#f87870', '#701820'];
  const beef = ({ pen, w }, on) => ['B', 'E', 'E', 'F'].forEach((ch, k) => word(pen, ch, w / 2, 67 + k * 19, 2, ...(on ? RED : DEAD)));
  // The meat locker: shuttered until the power goes, then the one place with its lights on
  const locker = ({ box, w, g }) => {
    const x = (w - DOOR.wide / TEXEL) / 2, a = DOOR.wide / TEXEL;
    for (const side of [4, w - 26]) { box('#080a14', side, g + 10, 22, 26); for (let y = g + 12; y < g + 35; y += 3) box('#28304a', side + 1, y, 20, 2); }
    box('#080a14', x - 5, g - 5, a + 10, 49); box('#8090a8', x - 4, g - 4, a + 8, 48); box('#586880', x - 4, g + 20, 3, 24); box('#586880', x + a + 1, g + 20, 3, 24);
    box('#080a14', x - 1, g - 1, a + 2, 45); for (let y = g; y < g + 44; y += 4) { box('#4c5468', x, y, a, 3); box('#646c84', x, y, a, 1); }
    for (let k = 0; k < a; k++) box(k % 12 < 6 ? '#c8a038' : '#181a28', x + k, g + 40, 1, 4); // the striped edge that rolls up
    box('#080a14', 8, g - 68, w - 16, 60); box('#1c2438', 10, g - 66, w - 20, 56);
  };
  const lockerSign = ({ pen, box, w, g }, on) => {
    const [core, glow, red, red2] = on ? ['#c8f8f8', '#2088b0', '#f8a098', '#b01828'] : [...DEAD, ...DEAD], x = (w - DOOR.wide / TEXEL) / 2, a = DOOR.wide / TEXEL;
    word(pen, 'MEAT', w / 2, g - 62, 3, core, glow); word(pen, 'LOCKER', w / 2, g - 35, 3, red, red2);
    if (on) for (const [color, by] of [['#2088b0', 5], ['#c8f8f8', 3]]) { box(color, x - by, g - by, a + by * 2, 2); box(color, x - by, g - by, 2, 44 + by); box(color, x + a + by - 2, g - by, 2, 44 + by); } // light around the doorway
  };
  const doorLight = ({ box, w, g }) => { const x = (w - DOOR.wide / TEXEL) / 2, a = DOOR.wide / TEXEL; for (const [color, by] of [['#2088b0', 5], ['#c8f8f8', 3]]) { box(color, x - by, g - by, a + by * 2, 2); box(color, x - by, g - by, 2, 44 + by); box(color, x + a + by - 2, g - by, 2, 44 + by); } };
  const wayIn = (art) => { const [copy, pen] = newCanvas(art.width, art.height); pen.drawImage(art, 0, 0); pen.clearRect((art.width - DOOR.wide / TEXEL) / 2, art.height - DOOR.high / TEXEL, DOOR.wide / TEXEL, DOOR.high / TEXEL); return copy; };
  const rollDoor = (art) => { const [w, h] = [DOOR.wide / TEXEL, DOOR.high / TEXEL], [door, pen] = newCanvas(w, h); pen.drawImage(art, (art.width - w) / 2, art.height - h, w, h, 0, 0, w, h); return door; };
  // Inside: frosty panels, with ice along the top and snow drifted up below
  const frost = (seed, wide, hole) => {
    const [art, pen] = newCanvas(wide / TEXEL, 60), random = randomFrom(seed), w = art.width, box = (color, x, y, a, b) => { pen.fillStyle = color; pen.fillRect(Math.round(x), Math.round(y), Math.round(a), Math.round(b)); };
    box('#90b8d0', 0, 0, w, 60); box('#a8d0e0', 0, 0, w, 26);
    for (let x = 0; x < w; x += 26) { box('#6890b0', x, 0, 1, 60); box('#c8e8f0', x + 1, 0, 1, 60); }
    box('#6890b0', 0, 34, w, 1); box('#c8e8f0', 0, 35, w, 1);
    for (let k = 0; k < w / 5; k++) box('#c8e8f0', random() * w, random() * 60, 1 + random() * 4, 1);
    for (let x = 0; x < w; x += 3) { const long = 3 + random() * 10; box('#e8f8f8', x, 0, 2, long); box('#c8e8f0', x, long, 1, 2); const deep = 3 + Math.sin(x * 0.13) * 2 + random() * 2; box('#f0f8f8', x, 60 - deep, 3, deep); }
    if (hole) pen.clearRect(0, 60 - DOOR.high / TEXEL, w, 60);
    return art;
  };
  const shut = front(8, 260, 300, '#263044', '#3a465c', { step: 200, shop: locker, neon: lockerSign });
  // Whole buildings, in several widths, so none is ever cut to fit. Shops have signs, and only
  // stand where the street is straight
  const sizes = (seed, high, wall, trim, more, widths) => widths.map((wide, k) => ({ wide, high, art: front(seed + k * 20, wide, high, wall, trim, more) }));
  const shop = (seed, high, wall, trim, more, neon, colors, icon, at = 104) => ({
    wide: 260, high, at, glow: colors[0], art: front(seed, 260, high, wall, trim, { ...more, neon }), lit: () => front(seed, 260, high, '', '', { neon, only: true }),
    name: more.name, icon: hanging(icon, colors), roofs: more.roofs, ...(more.blinks ? { blink: front(seed, 260, high, wall, trim, { ...more, shop: more.blinks, neon }) } : {}),
  });
  // A little sign that hangs out over the pavement, so you can tell what's coming down the street
  const ICONS = {
    steak: ['....rrrrr....', '..rrRRRRRrr..', '.rRRRwRRRRRr.', '.rRRRwRRRRRr.', 'rRRRRwRRRRRr.', 'rRwwwwwwwRRr.', 'rRRRRwRRRRr..', '.rRRRwRRRr...', '.rRRRRRRr....', '..rrrrrr.....'],
    ham: ['.........ww..', '........www..', '.......wwo...', '...pppPp.....', '..pPPPPPp....', '.pPPPPPPp....', '.pPPPPPPp....', '.pPPPPPp.....', '..ppPpp......'],
    milk: ['....bbbb.....', '....wwww.....', '....wwww.....', '...wwwwww....', '..wwwwwwww...', '..wbbbbbbw...', '..wbwwwwbw...', '..wbbbbbbw...', '..wwwwwwww...', '..wwwwwwww...'],
    burger: ['...ooooooo...', '..oowooowoo..', '.ooooooooooo.', '.ggggggggggg.', '.RRRRRRRRRRR.', '.yyyyyyyyyyy.', '.RRRRRRRRRRR.', '.ooooooooooo.', '..ooooooooo..'],
    cup: ['...w..w......', '....w..w.....', '...w..w......', '.............', '.wwwwwwwww...', '.wooooooowww.', '.wwwwwwwww.w.', '.wwwwwwwwwww.', '..wwwwwww....', '...wwwww.....'],
    film: ['...yyyyyyy...', '..yy.yyy.yy..', '.yy...y...yy.', '.yyy.yyy.yyy.', '.yyyyy.yyyyy.', '.yyy.yyy.yyy.', '.yy...y...yy.', '..yy.yyy.yy..', '...yyyyyyyyyy'],
    record: ['....kkkkk....', '..kkkKkkkkk..', '.kkKkkkkkkkk.', '.kkkkrrrkkkk.', 'kkkkrrwrrkkkk', '.kkkkrrrkkkk.', '.kkkkkkkKkkk.', '..kkkkkKkkk..', '....kkkkk....'],
    horns: ['w...........w', 'ww.........ww', '.ww.......ww.', '..wwppppppw..', '...pppppppp..', '...pkppppkp..', '...pppppppp..', '....pppppp...', '....pPPPPp...', '.....PkkP....'],
    game: ['....c........', '...ccc.......', '....c........', '....w........', '....w........', '....w....r...', '.yyyyyyyyyyy.', '.yyyyyyyyyyy.', '.yyyyyyyyyyy.'],
  };
  const PAINT = { r: '#b03038', R: '#e85860', w: '#f8f0e0', p: '#f098a8', P: '#d86880', b: '#70c0f0', o: '#e0a050', g: '#58c060', y: '#f0c848', k: '#302c48', K: '#7870a0', c: '#f05880' };
  const hanging = (icon, [bright, glow]) => { // (17 wide and 24 high, on an arm)
    const [art, pen] = newCanvas(19, 26), box = (color, x, y, a, b) => { pen.fillStyle = color; pen.fillRect(x, y, a, b); };
    box('#080a14', 0, 1, 19, 2); box('#080a14', 3, 3, 1, 3); box('#080a14', 15, 3, 1, 3);
    box(power ? glow : DEAD[0], 0, 5, 19, 19); box(power ? bright : DEAD[0], 1, 6, 17, 17); box('#141226', 2, 7, 15, 15);
    const rows = ICONS[icon]; rows.forEach((row, j) => [...row].forEach((c, i) => { if (PAINT[c]) box(power ? PAINT[c] : '#3c4258', 3 + i, 9 + j + ((10 - rows.length) >> 1), 1, 1); }));
    return art;
  };
  const on = (color, off = '#1a2036') => (power ? color : off);
  const board = ({ box, w, g }, high = 25) => box('#080a14', 6, g - high - 1, w - 12, high);
  const door = ({ box, g }, x, wide, color) => { box('#080a14', x - 1, g + 9, wide + 2, 35); box(on(color), x, g + 10, wide, 22); box('#241c2c', x, g + 32, wide, 12); box('#080a14', x + (wide >> 1), g + 10, 1, 34); };
  const customer = ({ box }, x, y, color) => { box(color, x, y, 7, 7); box(color, x - 2, y - 2, 2, 3); box(color, x + 7, y - 2, 2, 3); box(color, x - 2, y + 7, 11, 9); }; // someone's horns and shoulders, against the light
  const awning = ({ box, w, g }, a, b) => { for (let x = 4; x < w - 4; x += 8) box((x >> 3) & 1 ? a : b, x, g + 1, 8, 7); };
  const milkBar = (s) => { // bottles along the shelves, and stools
    const { box, w, g } = s;
    board(s); awning(s, '#d8e0f0', '#4878b0'); box('#080a14', 8, g + 11, w - 44, 30); box(on('#88b8d8'), 9, g + 12, w - 46, 28); box(on('#b8e0f0', '#20283e'), 9, g + 12, w - 46, 8);
    for (const y of [g + 21, g + 32]) { for (let x = 13; x < w - 42; x += 7) { box(on('#f8f8f8', '#343a52'), x, y - 6, 4, 6); box(on('#f8f8f8', '#343a52'), x + 1, y - 8, 2, 2); box(on('#4878b0', '#28304a'), x, y - 4, 4, 2); } box('#28405c', 9, y, w - 46, 1); }
    door(s, w - 28, 18, '#88b8d8');
  };
  const diner = (s) => { // chrome, and somebody in every booth
    const { box, w, g } = s;
    board(s); for (let y = g + 1; y < g + 9; y += 2) { box('#8890a8', 4, y, w - 8, 1); box('#4c5268', 4, y + 1, w - 8, 1); }
    box('#080a14', 8, g + 11, w - 44, 25); box(on('#e0a858'), 9, g + 12, w - 46, 23); box(on('#f8d890', '#20283e'), 9, g + 12, w - 46, 7);
    for (let x = 14; x < w - 48; x += 26) { box(on('#a02c38', '#28304a'), x - 4, g + 26, 4, 9); box(on('#a02c38', '#28304a'), x + 14, g + 26, 4, 9); if (power) customer(s, x + 3, g + 20, '#382028'); }
    for (let y = g + 37; y < g + 44; y += 2) box('#6c7488', 4, y, w - 38, 1);
    door(s, w - 28, 18, '#e0a858');
  };
  const coffee = (s) => { // hanging lamps over a counter
    const { box, w, g } = s;
    board(s); awning(s, '#6c4838', '#c8a070'); box('#080a14', 34, g + 11, w - 44, 27); box(on('#b87840'), 35, g + 12, w - 46, 25);
    for (let x = 44; x < w - 16; x += 18) { box('#302018', x + 2, g + 12, 1, 4); box(on('#f8e8a8', '#343a52'), x, g + 16, 5, 3); }
    box(on('#58341c', '#141a30'), 35, g + 31, w - 46, 6); if (power) for (const x of [50, 88]) customer(s, x, g + 20, '#40241c'); box(on('#f8f0e0', '#28304a'), 70, g + 28, 4, 3); box(on('#f8f0e0', '#28304a'), 78, g + 28, 4, 3);
    door(s, 10, 18, '#b87840');
  };
  const arcade = (s) => { // a row of machines, every screen a different color
    const { box, w, g } = s;
    board(s); box('#080a14', 8, g + 5, w - 44, 38); box(on('#301c50'), 9, g + 6, w - 46, 36);
    ['#58d8f8', '#f8d838', '#f05890', '#70e080', '#f89040'].forEach((color, k) => { const x = 13 + k * 15; box('#141226', x, g + 12, 12, 30); box(on(color, '#28304a'), x + 1, g + 13, 10, 3); box(on(color, '#28304a'), x + 2, g + 19, 8, 7); box(on('#f8f8f8', '#343a52'), x + 4 + k % 3, g + 21, 2, 2); box('#584878', x + 1, g + 29, 10, 2); });
    door(s, w - 28, 18, '#8048a0');
  };
  const club = (s) => { // dancing, behind the blinds
    const { box, w, g } = s;
    board(s);
    for (const [x, color] of [[8, '#c03888'], [w - 44, '#7838c0']]) { box('#080a14', x, g + 9, 36, 26); box(on(color), x + 1, g + 10, 34, 24); if (power) { customer(s, x + 7, g + 17, '#200c28'); customer(s, x + 21, g + 19, '#200c28'); } for (let y = g + 12; y < g + 34; y += 4) box(on('#401848', '#141a30'), x + 1, y, 34, 1); }
    box('#080a14', w / 2 - 12, g + 5, 24, 39); box('#5c1c3c', w / 2 - 10, g + 7, 20, 37); for (let x = -8; x < 10; x += 4) box('#7c2848', w / 2 + x, g + 7, 2, 37); box(on('#f0c848', '#343a52'), w / 2 - 14, g + 3, 28, 2);
  };
  const cinema = (beat) => (s) => { // a marquee with bulbs that take turns
    const { box, w, g } = s;
    box('#080a14', 2, g - 28, w - 4, 38); box(on('#e8dcc0', '#28304a'), 4, g, w - 8, 9);
    for (let x = 12, k = 0; x < w - 14; x += 4, k++) if (k % 7 !== 5) box(on('#b03038', '#343a52'), x, g + 2, 3, 5); // tonight's films
    for (let x = 4, k = 0; x < w - 4; x += 5, k++) for (const y of [g - 27, g - 2]) box(on((k + beat) % 2 ? '#f8e8a0' : '#a06828', '#343a52'), x, y, 2, 2);
    door(s, w / 2 - 20, 18, '#d8a850'); door(s, w / 2 + 2, 18, '#d8a850');
    [['#b84c3c', '#f0c848'], ['#386898', '#f8f0e0'], ['#588048', '#f098a8'], ['#7848a0', '#f0c848']].forEach(([back, cow], k) => { const x = [6, 25, w - 43, w - 24][k]; box('#8c6c38', x, g + 13, 17, 26); box(on(back, '#20283e'), x + 1, g + 14, 15, 24); if (power) customer(s, x + 5, g + 20 + k % 2 * 3, cow); });
  };
  const records = (s) => { // sleeves in the window, and a big record
    const { box, w, g } = s;
    board(s, 47); box('#080a14', 8, g + 8, w - 44, 34); box(on('#c8b088'), 9, g + 9, w - 46, 32);
    ['#b84c3c', '#386898', '#f0c848', '#588048', '#e89850', '#7848a0', '#f098a8', '#302c48'].forEach((color, k) => { const x = 46 + (k & 3) * 11, y = g + 12 + (k >> 2) * 14; box(on(color, '#28304a'), x, y, 9, 9); box(on('#f8f0e0', '#343a52'), x + 3, y + 3, 3, 3); });
    for (let y = -13; y <= 13; y++) { const r = Math.round(Math.sqrt(169 - y * y)); box('#141226', 27 - r, g + 25 + y, r * 2, 1); } for (let y = -4; y <= 4; y++) { const r = Math.round(Math.sqrt(17 - y * y)); box(on('#d83028', '#343a52'), 27 - r, g + 25 + y, r * 2, 1); }
    door(s, w - 28, 18, '#c8b088');
  };
  const MINT = ['#a0f8c8', '#106048'], GOLD = ['#f8d878', '#785010'], VIOLET = ['#c8a0f8', '#482080'], BLUE = ['#a8d0f8', '#184890'], ORANGE = ['#f8b078', '#783010'];
  const label = ({ pen, w, g }, on) => { word(pen, 'DIET BEEF', w / 2, g - 44, 2, ...(on ? RED : DEAD)); word(pen, 'RECORDS', w / 2, g - 21, 2, ...(on ? GOLD : DEAD)); };
  // Things on the roofs. The pictures are see-through around them
  const tank = () => { // water? milk
    const [art, pen] = newCanvas(44, 62), box = (color, x, y, a, b) => { pen.fillStyle = color; pen.fillRect(x, y, a, b); };
    for (const x of [8, 20, 33]) box('#141826', x, 38, 3, 24); for (let k = 0; k < 24; k++) { box('#141826', 9 + k, 38 + k, 2, 1); box('#141826', 33 - k, 38 + k, 2, 1); }
    for (let k = 0; k < 10; k++) box('#2c3246', 22 - k * 2, k, k * 4, 1); box('#4c4048', 3, 10, 38, 29); for (let x = 3; x < 41; x += 5) box('#3a3038', x, 10, 1, 29); box('#64545c', 5, 10, 4, 29); for (const y of [15, 25, 35]) box('#201c28', 3, y, 38, 1);
    pen.globalAlpha = power ? 1 : 0.4; for (const [x, y, a, b] of [[13, 17, 9, 6], [24, 20, 11, 7], [16, 28, 7, 5], [29, 30, 6, 4]]) box('#c8bcb8', x, y, a, b);
    return art;
  };
  const garland = () => { // lamps on a wire from one side of the street to the other
    const [art, pen] = newCanvas(130, 30), box = (color, x, y, a, b) => { pen.fillStyle = color; pen.fillRect(x, y, a, b); }, sag = (x) => Math.round(2 + 17 * (1 - ((x - 64.5) / 64.5) ** 2));
    for (let x = 0; x < 130; x++) box('#2c3246', x, sag(x), 1, 1);
    for (let k = 0; k < 10; k++) { const x = 6 + k * 13, y = sag(x); box('#2c3246', x, y, 1, 3); box(on('#c07030', '#28304a'), x - 2, y + 3, 5, 4); box(on(k % 3 ? '#f8d890' : '#f8a068', '#343a52'), x - 1, y + 3, 3, 5); }
    return art;
  };
  const billboard = (lines, colors, icon) => () => {
    const [art, pen] = newCanvas(108, 62), box = (color, x, y, a, b) => { pen.fillStyle = color; pen.fillRect(x, y, a, b); };
    for (const x of [14, 52, 91]) box('#141826', x, 44, 3, 18); box('#141826', 0, 52, 108, 2);
    box('#080a14', 0, 2, 108, 46); box(power ? '#282040' : '#141828', 2, 4, 104, 42);
    lines.forEach((line, k) => word(pen, line, icon ? 68 : 54, 9 + k * 18, 2, ...(power ? colors[k] : DEAD)));
    if (icon) ICONS[icon].forEach((row, j) => [...row].forEach((c, i) => { if (PAINT[c]) box(power ? PAINT[c] : '#3c4258', 4 + i * 2, 15 + j * 2, 2, 2); }));
    for (const x of [18, 54, 90]) { box('#4c5268', x, 0, 1, 5); box(power ? '#f8e8a0' : '#343a52', x - 2, 3, 5, 1); }
    return art;
  };
  const bull = (up) => () => { // a neon bull, tossing its head
    const [art, pen] = newCanvas(92, 66), draw = (points, color, wide) => { for (let k = 1; k < points.length; k++) { const [a, b] = points[k - 1], [c, d] = points[k], n = Math.max(Math.abs(c - a), Math.abs(d - b), 1); pen.fillStyle = color; for (let j = 0; j <= n; j++) pen.fillRect(Math.round(a + (c - a) * j / n) - (wide >> 1), Math.round(b + (d - b) * j / n) - (wide >> 1), wide, wide); } };
    pen.fillStyle = '#141826'; for (const x of [20, 46, 70]) pen.fillRect(x, 52, 2, 14); pen.fillRect(8, 58, 78, 2);
    const y = up ? -5 : 0, body = [[24, 20], [40, 17], [56, 20], [70, 18], [76, 26], [75, 40], [77, 54], [70, 54], [68, 42], [44, 43], [42, 54], [35, 54], [34, 40], [26, 36]], head = [[24, 20], [15, 22 + y], [7, 32 + y], [10, 38 + y], [18, 37 + y], [26, 36]], horns = [[17, 21 + y], [10, 17 + y], [9, 9 + y]], tail = up ? [[76, 24], [84, 18], [82, 9]] : [[76, 24], [84, 30], [86, 40]];
    for (const [line, , glow] of [[body, ...RED], [head, ...RED], [horns, ...GOLD], [tail, ...RED]]) draw(line, power ? glow : DEAD[1], 4);
    for (const [line, bright] of [[body, ...RED], [head, ...RED], [horns, ...GOLD], [tail, ...RED]]) draw(line, power ? bright : DEAD[0], 2);
    draw([[14, 28 + y], [14, 28 + y]], power ? '#f8f8f8' : DEAD[0], 2);
    return art;
  };
  return {
    locker: { shut, door: rollDoor(shut), open: wayIn(shut), lit: front(8, 260, 300, '', '', { neon: lockerSign, only: true }), out: wayIn(front(9, 260, 300, '#263044', '#3a465c', { step: 200, shop: locker })), outLit: front(9, 260, 300, '', '', { neon: doorLight, only: true }), frost: [1, 2, 3, 4].map((k) => frost(k, 316)), frostEnd: frost(5, DOOR.wide, true) },
    shops: [
      shop(1, 204, '#30202c', '#443040', { brick: true, shop: butcher, roofs: ['rare'] }, name('MEATS', ...PINK), PINK, 'ham'),
      shop(31, 200, '#1c2c40', '#2c4058', { shop: milkBar, roofs: ['tank', 'drink'] }, name('MILK BAR', ...BLUE), BLUE, 'milk'),
      shop(32, 320, '#2c2434', '#3e3448', { shop: cinema(0), blinks: cinema(1) }, name('MOOVIES', ...GOLD), GOLD, 'film'),
      shop(4, 208, '#24283a', '#3a4056', { step: 21, rise: 27, shop: butcher, roofs: ['bull'] }, name('STEAKS', ...CYAN), CYAN, 'steak'),
      shop(33, 400, '#281c38', '#3a2c50', { brick: true, shop: club }, name('THE HERD', ...VIOLET), VIOLET, 'horns'),
      shop(34, 196, '#30303c', '#484858', { shop: diner, roofs: ['open'] }, name('PATTYS', ...ORANGE), ORANGE, 'burger'),
      shop(7, 460, '#222030', '#343048', { shop: dim, sign: ({ box, w }) => box('#080a14', w / 2 - 30, 62, 60, 84) }, beef, RED, 'steak', 250),
      shop(35, 340, '#342428', '#4c3638', { brick: true, shop: coffee }, name('COWFFEE', ...GOLD), GOLD, 'cup'),
      shop(36, 330, '#242030', '#383048', { brick: true, shop: records, name: 'records' }, label, RED, 'record'),
      shop(37, 370, '#1c2038', '#2c3454', { shop: arcade }, name('COWCADE', ...MINT), MINT, 'game'),
    ],
    garland: garland(),
    roof: { tank: [tank()], drink: [billboard(['DRINK', 'MILK'], [BLUE, ['#f8f8f8', '#5868a0']], 'milk')()], open: [billboard(['BURGERS', '24 HRS'], [ORANGE, GOLD], null)()], rare: [billboard(['EAT', 'RARE'], [RED, PINK], 'steak')()], bull: [bull(false)(), bull(true)()] },
    plain: [
      sizes(2, 440, '#1e2438', '#2e3650', { step: 15, rise: 21, lit: 0.1 }, WIDTHS), sizes(3, 380, '#2c2434', '#3e3448', { brick: true }, WIDTHS),
      sizes(5, 520, '#181e32', '#28304a', { step: 13, rise: 18, lit: 0.12 }, WIDTHS), sizes(6, 350, '#342428', '#48343a', { brick: true }, WIDTHS),
    ],
    towers: [sizes(11, 700, '#121828', '#1c2438', { step: 14, rise: 20, lit: 0.12 }, [340, 200]), sizes(12, 860, '#101422', '#1a2032', { step: 12, rise: 17, lit: 0.09 }, [340, 200]), sizes(13, 780, '#16182a', '#20243a', { step: 19, rise: 24, lit: 0.1 }, [340, 200])],
    side: { art: front(21, 60, 900, '#141826', '#1e2436', { step: 24, rise: 30, lit: 0.04, brick: true }), high: 900 },
  };
};
const WIDTHS = [260, 190, 140, 100, 70]; // of buildings
// The course, from Mitch's map. Turns are where the map has them, and how wide they go around
const ON_MAP = 4.95, onStreet = (x, y) => [Math.round((x - 400) * ON_MAP + 2176), Math.round((y - 385) * ON_MAP + 2176)];
const CITY = [
  [403, 262, -77],                                   // the broad first turn, after the bridge over the tunnel
  [297, 192, -57], [246, 300, 46],                   // around the hook
  [186, 172, 62], [296, 96, 62], [474, 66, -60],     // over the top
  [727, 86, 63],                                     // the big loop, then the long straight, which goes down into the tunnel
  [77, 566, -66],                                    // back up, and around
  [110, 682, 50], [220, 688, -59.5], [325.5, 680, 46], // the bump, which the meat locker goes straight across
  [418, 604, -62],                                   // and home
];
const PAVEMENT = 44; // from the road to the buildings
// The way through the meat locker: straight on (east) where the road turns off around the bump.
// x1 and x2 are its doors, and from "west" to "east" is all of it, with the pavement outside
export const LOCKER = (() => {
  const [x1, y] = onStreet(186.5, 632), x2 = onStreet(253, 0)[0];
  return { y, x1, x2, y1: y - 62, y2: y + 62, high: 120, west: onStreet(112, 0)[0], east: onStreet(322, 0)[0] };
})();
const BUTCHER = {
  id: 'butcher', times: 'butcher-10', short: LOCKER, blackout: true, name: 'NEO BEEF CITY', road: 87, unit: 2.125, rough: 0.75, sheet: true, rain: true, verge: PAVEMENT - 9, skip: 0.04,
  route: rounds(CITY.map(([x, y, r]) => [...onStreet(x, y), r * ON_MAP]), onStreet(480, 545)),
  tunnel: { down: onStreet(616, 214), mouth: onStreet(515.5, 265.8), exit: onStreet(196, 430.4), up: onStreet(95.7, 482.1), deep: 112, high: 90 },
  boxRows: [0.13, 0.32, 0.47, 0.6693, 0.87], // (the fourth is halfway through the tunnel, between the belts)
  dust: ['#506890', '#90a8d0', '#304060'], clods: ['#506890', '#7080a0', '#384060'],
  rails: ['#281c48', '#8880b0', '#585080'],
  sky: ['#04060e', '#050812', '#070a16', '#090c1a', '#0b0f20', '#0e1226', '#11162c', '#161a34', '#1c1e3c', '#242244'],
  hills: cityHorizon, clouds: () => paintClouds(['#0a0e1c', '#101628', '#161c32']),
  furnish(t, { place, fence, road }) {
    const { N, path, beside, pens, gate, tunnel, roofed, pastEdge } = t, walk = PAVEMENT, random = randomFrom(19), lane = road + walk;
    const fronts = paintFronts(), unlit = paintFronts(false);
    const { x1: front, x2: back, y: doorAt, west, east, high: ceiling } = LOCKER, byDoor = (x, y) => Math.abs(y - doorAt) < lane && x > west && x < east;
    const onRamp = (k) => k > tunnel.down - 6 && k < tunnel.up + 6; // (or down in the tunnel)
    t.walls = []; t.glints = []; t.town = [];
    // How far every spot is from the middle of the nearest street. (Past the edges of the map too)
    const CELL2 = 16, PAST = 480, across = Math.ceil((t.size + PAST * 2) / CELL2), field = new Float32Array(across * across).fill(1e6), reach = Math.ceil((lane + 260) / CELL2);
    for (let k = 0; k < N; k += 2) if (!roofed(k)) {
      const px = (path[k].x + PAST) / CELL2, py = (path[k].y + PAST) / CELL2, cx = Math.round(px), cy = Math.round(py);
      for (let y = Math.max(0, cy - reach); y <= Math.min(across - 1, cy + reach); y++) for (let x = Math.max(0, cx - reach); x <= Math.min(across - 1, cx + reach); x++) { const d = (x - px) ** 2 + (y - py) ** 2; if (d < field[y * across + x]) field[y * across + x] = d; }
    }
    for (let k = 0; k < field.length; k++) field[k] = Math.sqrt(field[k]) * CELL2;
    for (let y = 0; y < across; y++) for (let x = 0; x < across; x++) { const px = x * CELL2 - PAST, py = y * CELL2 - PAST; if ((px > west && px < front) || (px > back && px < east)) field[y * across + x] = Math.min(field[y * across + x], Math.abs(py - doorAt)); } // (the pavement up to the locker's doors)
    const distance = (x, y) => { const fx = clamp((x + PAST) / CELL2, 0, across - 1.01), fy = clamp((y + PAST) / CELL2, 0, across - 1.01), i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, at = (a, b) => field[(j + b) * across + i + a]; return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v; };
    // The lines exactly this far from the streets, as closed loops with the street on the right.
    // Buildings follow these, so a row never has a gap and never runs out into another street
    const outline = (level) => {
      const next = new Map(), spot = new Map(), IN = (x, y) => field[y * across + x] < level;
      const cut = (x1, y1, x2, y2) => { const a = field[y1 * across + x1], b = field[y2 * across + x2], u = (level - a) / (b - a), key = `${Math.min(x1, x2)},${Math.min(y1, y2)},${x1 === x2 ? 'v' : 'h'}`; spot.set(key, [(x1 + (x2 - x1) * u) * CELL2 - PAST, (y1 + (y2 - y1) * u) * CELL2 - PAST]); return key; };
      for (let y = 0; y < across - 1; y++) for (let x = 0; x < across - 1; x++) {
        const c = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]], inside = c.map(([a, b]) => IN(a, b));
        if (inside.every((v) => v === inside[0])) continue;
        const leave = [], enter = []; // sides of the square where, going around it, the street ends or starts
        for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; if (inside[k] !== inside[j]) (inside[k] ? leave : enter).push(cut(...c[k], ...c[j])); }
        leave.forEach((from, k) => next.set(from, enter[leave.length > 1 ? (k + 1) % 2 : 0]));
      }
      const loops = [];
      while (next.size) {
        const loop = [], first = next.keys().next().value;
        for (let key = first; next.has(key);) { loop.push(spot.get(key)); const to = next.get(key); next.delete(key); key = to; }
        // Evenly spaced, and smoothed a little
        const long = loop.map((p, k) => Math.hypot(p[0] - loop[(k + 1) % loop.length][0], p[1] - loop[(k + 1) % loop.length][1])), whole = long.reduce((a, b) => a + b), n = Math.round(whole / 8);
        if (n < 12) continue;
        let even = [], at = 0, k = 0;
        for (let j = 0; j < n; j++) { const want = j * whole / n; while (at + long[k] < want) at += long[k++]; const [a, b] = [loop[k], loop[(k + 1) % loop.length]], u = (want - at) / (long[k] || 1); even.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]); }
        for (let r = 0; r < 4; r++) even = even.map((p, j) => [0, 1].map((i) => (even[(j + n - 1) % n][i] + p[i] * 2 + even[(j + 1) % n][i]) / 4));
        loops.push(even);
      }
      return loops;
    };
    // A chain of points becomes straight pieces: as long as they can be without straying from it
    const bow = (chain, a, b) => { const [p, q] = [chain[a], chain[b]], long = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; let most = 0; for (let k = a + 1; k < b; k++) most = Math.max(most, Math.abs((chain[k][0] - p[0]) * (q[1] - p[1]) - (chain[k][1] - p[1]) * (q[0] - p[0])) / long); return most; };
    const pieces = (chain, size, stray) => {
      const out = [];
      for (let a = 0; a < chain.length - 1;) {
        let b = a + 1;
        while (b < chain.length - 1 && bow(chain, a, Math.min(chain.length - 1, b + 4)) < stray) b = Math.min(chain.length - 1, b + 4);
        if (chain.length - 1 - b < 5) b = chain.length - 1; // (no slivers at the end)
        const [p, q] = [chain[a], chain[b]], n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / size));
        for (let k = 0; k < n; k++) out.push([[p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n], [p[0] + (q[0] - p[0]) * (k + 1) / n, p[1] + (q[1] - p[1]) * (k + 1) / n]]);
        a = b;
      }
      return out;
    };
    let homes = 0, since = 0, roofs = 0;
    const opened = fronts.shops.map(() => []); // where each shop has its branches: the next one to open is whichever is farthest from its own others
    const RECORDS = fronts.shops.findIndex((kind) => kind.name === 'records'), grid = beside(-3, -lane), waiting = (x, y) => Math.hypot(x - grid.x, y - grid.y) < 130; // the record shop you look at while you wait for the start
    const branch = (x, y) => {
      if (waiting(x, y)) { opened[RECORDS].push([x, y]); return RECORDS; }
      const apart = opened.map((list) => Math.min(...list.map(([u, v]) => Math.hypot(u - x, v - y)))), n = apart.indexOf(Math.max(...apart));
      opened[n].push([x, y]); return n;
    };
    const build = (chain, tall) => {
      const plots = pieces(chain, tall ? 340 : 250, tall ? 14 : 6), k = tall ? -1 : plots.findIndex(([a, b]) => waiting((a[0] + b[0]) / 2, (a[1] + b[1]) / 2));
      if (k > 0 && k < plots.length - 1) { // that one stands a little farther up the street, where all of it fits on a phone
        const [a, b] = plots[k], w = Math.hypot(b[0] - a[0], b[1] - a[1]), on = t.pathAt(0).angle, ahead = Math.sign((b[0] - a[0]) * Math.cos(on) + (b[1] - a[1]) * Math.sin(on)), [dx, dy] = [(b[0] - a[0]) / w * 50 * ahead, (b[1] - a[1]) / w * 50 * ahead];
        plots[k] = [[a[0] + dx, a[1] + dy], [b[0] + dx, b[1] + dy]]; plots[k - 1] = [plots[k - 1][0], plots[k][0]]; plots[k + 1] = [plots[k][1], plots[k + 1][1]];
      }
      for (const [a, b] of plots) {
        if (tall && [a, b].some(([x, y]) => x > front - 150 && x < back + 150 && Math.abs(y - doorAt) < 260)) continue; // (that's where the locker is)
        const w = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / w, uy = (b[1] - a[1]) / w, nx = -uy, ny = ux; // n: facing the street
        const selling = !tall && w > 215 && since++ % 2 === 1, set = tall ? [fronts.towers, unlit.towers] : selling ? [fronts.shops, unlit.shops] : [fronts.plain, unlit.plain], n = selling ? branch((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) : homes++ % set[0].length;
        const fits = (list) => (selling ? list[n] : list[n].reduce((best, kind) => (Math.abs(Math.log(kind.wide / w)) < Math.abs(Math.log(best.wide / w)) ? kind : best)));
        const kind = fits(set[0]), dim = fits(set[1]), high = kind.high * (0.94 + random() * 0.12);
        // (pictures read left to right for whoever faces them)
        t.town.push({ a, b, n: [nx, ny], high, art: kind.art, dark: dim.art, blink: kind.blink, ...(kind.lit ? { lit: kind.lit(), flicker: 1 + random() * 9 } : {}) });
        if (kind.glow) t.glints.push({ x: (a[0] + b[0]) / 2 + nx * 8, y: (a[1] + b[1]) / 2 + ny * 8, high: kind.at, color: kind.glow, wide: 34 });
        const flat = (from, wide, tall, foot, [art, second], [off]) => t.town.push({ a: from[0], b: from[1], n: [nx, ny], high: foot + tall, foot, art, dark: off, blink: second });
        if (kind.icon) for (const u of [0.04, 0.96]) if (u > 0.5 || !waiting((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) { // a sign at each end of the shop, square to the street (at the start, the near one would hide the shop's name)
          const x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u;
          if (Math.abs(y - doorAt) < 200 && x > front - 110 && x < front) continue; // (it would hide the first letter of the locker's)
          flat([[x + nx * 2, y + ny * 2], [x + nx * 40, y + ny * 40]], 38, 52, 92, [kind.icon], [dim.icon]);
        }
        // The one-storey shops have something on the roof, low enough to see from the street
        if (kind.roofs) {
          const pick = kind.roofs[roofs++ % kind.roofs.length], art = fronts.roof[pick], wide = art[0].width * TEXEL, tallness = art[0].height * TEXEL, mid = [(a[0] + b[0]) / 2 - nx * 8, (a[1] + b[1]) / 2 - ny * 8];
          flat([[mid[0] - ux * wide / 2, mid[1] - uy * wide / 2], [mid[0] + ux * wide / 2, mid[1] + uy * wide / 2]], wide, tallness, high - 4, art, unlit.roof[pick]);
        }
        // Its sides show above a lower neighbour. Not so deep that they come out in another street
        const deep = [90, 60, 40, 24, 12].find((d) => [a, b].every(([x, y]) => distance(x - nx * d, y - ny * d) > lane + d * 0.6)) || 0;
        if (deep) for (const [p, s] of [[a, -1], [b, 1]]) t.town.push({ a: p, b: [p[0] - nx * deep, p[1] - ny * deep], n: [ux * s, uy * s], high: high - 1, part: deep / 90, art: fronts.side.art, dark: unlit.side.art, tall: fronts.side.high });
      }
    };
    // The locker's front and back have places of their own
    const kept = (x, y) => Math.abs(y - doorAt) < 130 && [front, back].find((line) => Math.abs(x - line) < 24);
    for (const loop of outline(lane)) {
      const n = loop.length, start = loop.findIndex((p, k) => !kept(...p) && kept(...loop[(k + n - 1) % n]));
      if (start < 0) { // begin where the loop turns most, so that no straight is split
        let most = 0, at = 0;
        loop.forEach((p, k) => { const [a, b] = [loop[(k + n - 6) % n], loop[(k + 6) % n]], turn = Math.abs(turnTo(Math.atan2(b[1] - p[1], b[0] - p[0]) - Math.atan2(p[1] - a[1], p[0] - a[0]))); if (turn > most) { most = turn; at = k; } });
        build([...loop.slice(at), ...loop.slice(0, at + 1)], false); continue;
      }
      let chain = [], before = loop[(start + n - 1) % n];
      const edge = ([x, y], [, y2]) => [kept(x, y), doorAt + (y2 > doorAt ? 130 : -130)];
      for (let k = 0; k <= n; k++) {
        const p = loop[(start + k) % n];
        if (k < n && !kept(...p)) { if (!chain.length) chain.push(edge(before, p)); chain.push(p); } else if (chain.length) { chain.push(edge(k < n ? p : before, chain[chain.length - 1])); if (chain.length > 2) build(chain, false); chain = []; }
        before = p;
      }
    }
    for (const loop of outline(lane + 170)) build([...loop, loop[0]], true);
    // Lamps strung over the home straight, and over the long one at the top
    for (const part of [0.022, 0.044, 0.066, 0.425, 0.447]) {
      const k = part * N, { angle } = t.pathAt(k), l = beside(k, 2 - lane), r = beside(k, lane - 2);
      t.town.push({ a: [l.x, l.y], b: [r.x, r.y], n: [-Math.cos(angle), -Math.sin(angle)], high: 222, foot: 162, art: fronts.garland, dark: unlit.garland });
    }
    // A railing around the ramps and over the way in, and along the bridge
    const rail = (points) => fence(points.map(({ x, y }) => [x, y]));
    for (const [from, to, end] of [[tunnel.down, tunnel.mouth, 1], [tunnel.exit, tunnel.up, 0]]) {
      const side = (m) => Array.from({ length: Math.floor((to - from) / 8) + 1 }, (_, k) => beside(from + k * 8, m * (tunnel.wall + 5)));
      const [l, r] = [side(-1), side(1)];
      rail(l); rail(r); rail(end ? [beside(to, -tunnel.wall - 5), beside(to, tunnel.wall + 5)] : [beside(from, -tunnel.wall - 5), beside(from, tunnel.wall + 5)]);
      // and guards that lead you off the pavement and onto the ramp
      for (const m of [-1, 1]) { const top = end ? from : to, out = end ? -12 : 12; rail([beside(top + out, m * lane), beside(top, m * (tunnel.wall + 5))]); }
    }
    // and wherever the street has no buildings beside it: along the bridge, above the way down
    for (const m of [-1, 1]) {
      let run = [];
      for (let k = 0; k <= N; k++) {
        const far = beside(k, m * (lane + 14)), bare = k < N && !onRamp(k) && !byDoor(far.x, far.y) && distance(far.x, far.y) < lane + 6;
        if (bare && k % 4 === 0) run.push(beside(k, m * (lane - 3)));
        if (!bare) { if (run.length > 1) rail(run); run = []; }
      }
    }
    // The meat locker: a way in on the west, a way out on the east, and a long cold room between.
    // (t.walls are only there once it's open, and only seen from their front. The fronts at the ends have a hole for the way in)
    const { locker } = unlit, at = (x, side) => [x, doorAt + side], wall = (a, b, n, high, art, more) => t.walls.push({ a, b, n, high, art, ...more });
    for (const [x, m] of [[front, 1], [back, -1]]) t.town.push({ a: at(x, -130 * m), b: at(x, 130 * m), n: [-m, 0], high: 300, art: fronts.locker.shut, shut: true }); // (while it's closed)
    wall(at(front, -130), at(front, 130), [-1, 0], 300, locker.open, { lit: locker.lit });
    wall(at(back, 130), at(back, -130), [1, 0], 300, locker.out, { lit: locker.outLit });
    // (a door in each way in, seen from both sides)
    t.rollers = [front, back].flatMap((x) => [1, -1].map((m) => ({ a: at(x, -62 * m), b: at(x, 62 * m), n: [-m, 0], high: DOOR.high, art: locker.door })));
    const long = back - front, room = long / 4;
    for (let k = 0; k < 4; k++) {
      const x = front + room * k, art = locker.frost[k];
      wall(at(x, -62), at(x + room, -62), [0, 1], ceiling, art); wall(at(x + room, 62), at(x, 62), [0, -1], ceiling, art);
    }
    wall(at(front, 62), at(front, -62), [1, 0], ceiling, locker.frostEnd); wall(at(back, -62), at(back, 62), [-1, 0], ceiling, locker.frostEnd);
    pens.push([front, doorAt - 122, back, doorAt - 62], [front, doorAt + 62, back, doorAt + 122]);
    t.shutters = [[front, doorAt - 62, back, doorAt + 62]];
    t.doors = [{ x: front, n: -1 }, { x: back, n: 1 }].map((d) => ({ ...d, y1: doorAt - 62, y2: doorAt + 62, high: DOOR.high }));
    t.glints.push({ x: front - 6, y: doorAt, high: 150, color: '#90f0f8', wide: 52, open: true }, { x: back + 6, y: doorAt, high: 60, color: '#90f0f8', wide: 52, open: true });
    // Sides of beef on hooks, first on one side and then the other
    t.beefs = Array.from({ length: 4 }, (_, k) => place('beef', front + 60 + k * (long - 120) / 3, doorAt + (k % 2 ? 36 : -36), { scale: 0.86, angle: k * 0.8, lift: 10, open: true, sway: 0, swing: 0 }));
    // Street lamps down both sides
    t.lamps = [];
    for (let k = 12; k < N - 8; k += 26) {
      if (Math.abs(path[k].bend) > 0.001 || onRamp(k)) continue;
      const m = k % 52 === 12 ? 1 : -1, { x, y } = beside(k, m * (road + 16));
      if (gate.some((g) => Math.hypot(g.x - x, g.y - y) < 60) || byDoor(x, y) || pastEdge(x, y) < 12) continue;
      place('lamp', x, y, { angle: path[k].angle, scale: 1.7, solid: 5 });
      t.lamps.push(beside(k, m * (road - 22)));
      t.glints.push({ x, y, high: 156, color: '#f0c880', wide: 9 });
    }
    // Neon arrows light up the outside of the tight corners
    for (let k = 0; k < N; k++) if (Math.abs(path[k].bend) > 0.0026 && Math.abs(path[(k + N - 1) % N].bend) <= 0.0026 && !onRamp(k)) {
      const m = Math.sign(path[k].bend), { x, y } = beside(k + 15, -m * (road + 34));
      if (pastEdge(x, y) < 24 || byDoor(x, y)) continue;
      place(m > 0 ? 'arrow-right' : 'arrow-left', x, y, { scale: 1.15, solid: 14, blink: 2.5 });
      t.glints.push({ x, y, high: 74, color: m > 0 ? '#50e0f8' : '#f850a0', wide: 34 });
    }
    // A few late customers under umbrellas, and somewhere to buy a snack
    for (const [part, m] of [[0.008, 1], [0.022, -1], [0.095, -1], [0.19, -1], [0.215, 1], [0.255, -1], [0.27, 1], [0.44, 1], [0.462, -1], [0.7, 1], [0.79, 1], [0.955, 1], [0.975, -1], [0.99, 1]]) {
      const k = Math.round(part * N), { x, y } = beside(k, m * (road + 24));
      if (Math.abs(path[k].bend) < 0.001 && !onRamp(k) && !byDoor(x, y) && t.things.every((o) => Math.hypot(o.x - x, o.y - y) > 40)) place('raincow', x, y, { scale: 0.62, angle: path[k].angle - m * TAU / 4 + (random() - 0.5) });
    }
    for (const [part, m] of [[0.2, 1], [0.45, -1], [0.965, 1]]) { const k = Math.round(part * N), { x, y } = beside(k, m * (road + 24)); if (Math.abs(path[k].bend) < 0.001 && !byDoor(x, y)) place('cart', x, y, { scale: 0.8, angle: path[k].angle - m * TAU / 4, solid: 14 }); }
    // Steam vents in the road: they blow every few seconds
    t.vents = [[0.045, 0.4], [0.2, -0.4], [0.262, 0.4], [0.43, -0.35], [0.8, 0.35], [0.945, -0.4]].map(([part, side], k) => ({ ...beside(part * N, side * road), r: 16, start: k * 1.3 }));
  },
  // Traffic: cars that keep driving around the city, both ways, on the right. Each is so far
  // around the lap when the race starts, and nothing ever stops them
  traffic: { lane: 44, speed: 88, each: 5, looks: ['taxi', 'car-blue', 'car-white', 'car-red'] },
  // Conveyor belts through the tunnel, two after another on each side, with a gap (in track points)
  // around the item boxes halfway. One side speeds you up, the other slows
  // you down, and they swap every so many seconds: 2 more than it takes to drive through at 150cc
  pads: { swap: 6.5, from: 10, to: 86, gap: 28 },
  // The tunnel's own look: warm lamps and cream tiles down there, and wet concrete on the ramps
  paintTunnel({ mouth, exit, wall, deep }) {
    const tar = ink('#12141f'), tar2 = ink('#1a1c2a'), dash = ink('#988048'), kerb = ink('#4c5268'), gutter = ink('#0a0c14'), wet = ink('#1a2236'), amber = ink('#f0a848'), black = ink('#080a14');
    const concrete = [ink('#343a50'), ink('#2c3246'), ink('#3e465e')], tile = [ink('#a08870'), ink('#94806a')], line = ink('#54463e'), stripe = ink('#8c2838'), low = [ink('#3c3438'), ink('#342e34')], roof = [ink('#2c2830'), ink('#262229')], beam = ink('#1c1a22'), lamp = ink('#f8e0a0'), pipe = ink('#54484c');
    const inside = (at) => at >= mouth && at < exit, light = (at) => 0.5 + 0.5 * Math.cos((at - mouth - 64) / 128 * TAU); // 1 right under a lamp
    const lit = (color, at, most, dim = 0.42) => { const l = light(at); return blend(blend(black, color, 1 - dim * (1 - l)), amber, most * l); };
    return {
      floor(at, side) {
        const d = Math.abs(side);
        let c = d > wall - 6 ? kerb : d > wall - 10 ? gutter : d < 2.6 && at % 64 < 32 ? dash : rough(at, side + 200, 4) > 0.74 ? tar2 : tar;
        if (!inside(at)) return d < wall - 10 && rough(at, side + 300, 40) > 0.62 ? wet : c;
        return lit(c, at, 0.3 * (1 - (d / wall) ** 2 * 0.5), 0.3);
      },
      side(at, z) {
        if (!inside(at)) { // big slabs, with the rain running down them
          if (z > -4) return concrete[2];
          return at % 96 < 2 ? gutter : z > -7 ? gutter : rough(at, z * 0.12 + 50, 5) > 0.7 ? concrete[1] : concrete[rough(at + 90, z, 30) > 0.6 ? 2 : 0];
        }
        const up = z + deep; // from the road
        if (up < 5) return gutter;
        if (up > 84) return lit(beam, at, 0.1);
        const c = up < 28 ? low[Math.floor(at / 64) % 2] : up < 34 ? stripe : at % 12 < 2 || up % 10 < 2 ? line : tile[rough(at, up, 14) > 0.5 ? 1 : 0];
        return lit(c, at, 0.24, 0.6);
      },
      roof(at, side) {
        const d = Math.abs(side), on = Math.abs((at - mouth) % 128 - 64);
        if (Math.abs(d - 40) < 5 && on < 26) return lamp;
        if (Math.abs(d - 40) < 8 && on < 29) return beam;
        if (Math.abs(d - 66) < 2) return pipe;
        return on > 60 ? beam : lit(roof[rough(at, side + 200, 20) > 0.5 ? 1 : 0], at, 0.16 * Math.max(0, 1 - Math.abs(d - 40) / 30));
      },
    };
  },
  beyond: () => ink('#080a14'),
  paint(map, { along, blob, panel, all, t }) {
    const slab = [ink('#262a3c'), ink('#20243a')], joint = ink('#141826'), R = t.road;
    all((x, y) => (x % 30 < 1.5 || y % 30 < 1.5 ? joint : slab[rough(x, y, 18) > 0.55 ? 1 : 0]));
    const tar = ink('#12141f'), tar2 = ink('#181a28'), dash = ink('#988048'), kerb = ink('#4c5268'), gutter = ink('#0a0c14'), red = ink('#8c2838'), white = ink('#a8a4b4');
    const wet = ink('#1a2236'), wet2 = ink('#212c44'), edge = ink('#2c3a54'), sheen = ink('#4c6080');
    along(R + 12, (x, y, side, far, p) => {
      const d = Math.abs(side), inner = side * Math.sign(p.bend);
      if (d > R + 6) return;
      if (d > R) return Math.abs(p.bend) > 0.0026 && inner > 0 ? (Math.floor(far / 16) & 1 ? red : white) : kerb;
      if (d > R - 4) return gutter;
      // Rain lying in the dips: dark, still water that catches a little of the sky
      const pool = rough(x, y, 58) * 0.8 + rough(x + 400, y, 17) * 0.2;
      if (pool > 0.6) return pool < 0.612 ? edge : rough(x * 0.5, y * 0.5, 7) > 0.84 ? sheen : pool > 0.7 ? wet2 : wet;
      if (d < 2.6 && far % 64 < 32) return dash;
      return rough(x, y, 4) > 0.74 ? tar2 : tar;
    });
    // The locker's floor: ice, scratched and cracked, and a steel ramp at each end
    const ice = [ink('#a0d0e8'), ink('#90c4e0')], crack = ink('#d8f0f8'), seam = ink('#78a8c8'), steel = ink('#3c445c'), steel2 = ink('#4c566e'), warn = ink('#b89030');
    const { x1, x2, y, west, east } = LOCKER;
    panel((x1 + x2) / 2, y, (x2 - x1) / 2, 62, 0, (v, u) => { const vein = Math.abs(rough(u + 70, v + 640, 46) - 0.5); return vein < 0.012 ? crack : (v + 640) % 80 < 2 ? seam : rough(u * 3, v + 640, 22) > 0.8 ? crack : ice[rough(u, v + 700, 30) > 0.5 ? 1 : 0]; });
    for (const [from, to] of [[west, x1], [x2, east]]) panel((from + to) / 2, y, (to - from) / 2, 62, 0, (v, u) => { const px = (from + to) / 2 + v, k = t.nearest[(y + u >> 2) * t.cells + (px >> 2)]; if (k >= 0 && Math.hypot(px - t.path[k].x, y + u - t.path[k].y) < R + 6) return; return Math.min(Math.abs(px - x1), Math.abs(px - x2)) < 14 ? ((u + v + 400) % 24 < 12 ? warn : gutter) : (u + 100) % 14 < 2 ? steel2 : steel; });
    const light = ink('#e0b868');
    for (const l of t.lamps) blob(l.x, l.y, 88, (d, x, y, was) => (d > 1 ? undefined : blend(was, light, d < 0.35 ? 0.2 : d < 0.68 ? 0.13 : 0.07)), 0.06);
    const iron = ink('#585c74'), slot = ink('#04040c');
    for (const v of t.vents) blob(v.x, v.y, 17, (d, x) => (d > 1 ? undefined : d > 0.85 ? kerb : (x - v.x + 60) % 7 < 3.4 && d < 0.72 ? slot : iron), 0);
  },
};

// ==== 4. Milky Way Raceway: a ribbon of milk through space, and nothing to stop you falling off ====
const FLAVORS = ['#f8acc6', '#f8ce9e', '#f8ee9e', '#aeedb6', '#a0d4f8', '#caacf8']; // strawberry, vanilla, banana, mint, blueberry, taro
const spaceBackdrop = () => { // stars and glowing clouds, all the way around and far below
  const [canvas, pen] = newCanvas(AROUND, SPACE), random = randomFrom(4), art = pen.createImageData(AROUND, SPACE), px = new Uint32Array(art.data.buffer);
  const deep = ['#04040e', '#070718', '#0c0a24', '#150e34', '#241448', '#381c5c'].map(ink), pink = ink('#4c2460'), foam = ink('#6c3474');
  const soft = (x, y, s) => { const ease = (v) => { const f = v - Math.floor(v); return Math.floor(v) + f * f * (3 - 2 * f); }; return rough(ease(x / s + 40), ease(y / s + 40), 1); }; // rounder bumps
  for (let y = 0; y < SPACE; y++) for (let x = 0; x < AROUND; x++) {
    // The Milky Way Raceway itself: a slanting band of brighter cloud. (x wraps around, so mix the two ends)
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
  return { canvas };
};
// On the last lap, meatballs from space crash through the road and take a piece of its edge
// with them: part of a lap, side, and the size of the hole
const COMETS = [[0.135, -0.62, 36], [0.205, 0.62, 36], [0.285, -0.61, 40], [0.385, 0.62, 34], [0.575, -0.65, 28], [0.655, 0.62, 33], [0.955, -0.62, 34]];
// The edge of a hole is jagged: how far it reaches in this direction
export const jagged = (c, angle) => c.r * (1 + 0.1 * Math.sin(angle * 3 + c.seed) + 0.07 * Math.sin(angle * 7 + c.seed * 2.3) + 0.04 * Math.sin(angle * 13 + c.seed * 5));
const GROWN = 1.1875, grown = (list) => list.map((v) => v * GROWN); // everything on this course was first drawn at 1, and is this much bigger
const MILKYWAY = {
  id: 'milkyway', times: 'milkyway-6', name: 'MILKY WAY RACEWAY', road: 62 * GROWN, unit: GROWN, rough: 0.8, sheet: true, fall: true,
  overhang: 9, // how far past the edge the middle of a kart can be before it drops: two wheels over is fine
  // One big loop of straights and corners, with a narrow bridge and a split around a hole on the way home
  route: streets([[170, 902], [170, 170], [1460, 170], [1460, 894], [650, 894], [650, 1333], [1850, 1333], [1850, 1851], [170, 1851]].map(grown), 165 * GROWN),
  // How wide the road is on each side of its middle, and the hole in it (it eases from one to the next)
  widths: (p) => {
    const x = p.x / GROWN, y = p.y / GROWN;
    if (y > 1800) return GROWN * (x > 1590 || x < 360 ? 62 : x > 1040 ? 42 : 104);
    return GROWN * (y < 240 ? 68 : Math.abs(x - 1460) < 40 && y < 800 ? 78 : Math.abs(x - 650) < 40 && y > 850 ? 78 : Math.abs(y - 1333) < 40 && x > 780 && x < 1720 ? 54 : 62);
  },
  hole: (p) => { const x = p.x / GROWN, end = p.y / GROWN > 1800 ? Math.min(x - 500, 880 - x) : 0; return end > 0 ? GROWN * 32 * Math.sqrt(1 - (1 - Math.min(1, end / 32)) ** 2) : 0; },
  boxRows: [0.17, 0.53, 0.82],
  dust: ['#f8f8f8', '#f8c0d0', '#c0e0f8'], clods: ['#f8f8f8', '#c0e0f8', '#d8c8f8'],
  space: spaceBackdrop,
  furnish(t, { place, outsides }) {
    const random = randomFrom(62), { path, road } = t;
    t.drops = COMETS.map(([part, side, r]) => ({ at: Math.round(part * t.N), plan: side, r, comet: true, seed: part * 60 }));
    // Two UFOs hang over the split near the end, one above each way round, and take turns picking
    // up whoever passes underneath. (at: where along the track. out: where they drop them again)
    const holed = path.reduce((all, p, k) => (p.hole ? [...all, k] : all), []), at = holed[0] + Math.round(holed.length * 0.62), out = holed[holed.length - 1] + 2;
    t.saucers = [-1, 1].map((side) => ({ ...t.beside(at, side * path[at].lane), at, out, side, r: 38, high: 60 }));
    const room = (x, y) => Math.min(...path.map((p) => Math.hypot(p.x - x, p.y - y) - p.half + road)), far = (x, y, r) => t.things.every((o) => Math.hypot(o.x - x, o.y - y) > r);
    // Little stars light the outside of the corners
    outsides(0.0034, 8, 14, (x, y, p, k) => place('star', x, y, { scale: 0.42, lift: 9, spin: 2, start: k }));
    place('moon', 820 * GROWN, 540 * GROWN, { scale: 2.6, lift: 30 });
    place('planet', 1180 * GROWN, 1560 * GROWN, { scale: 1.6, lift: 40 });
    place('planet', 1740 * GROWN, 560 * GROWN, { scale: 1.5, lift: 70 });
    place('moon', 1960 * GROWN, 1990 * GROWN, { scale: 2.4, lift: 70 });
    for (const [x, y] of [[420, 420], [400, 1120], [1180, 470], [1000, 1115], [1560, 1115], [1700, 260], [1620, 1590], [420, 1600]].map(grown)) if (room(x, y) > road + 34) place('ufo', x, y, { scale: 0.86, lift: 74, beam: random() * 5, bob: 4 });
    for (let k = 0, put = 0; k < 900 && put < 46; k++) {
      const x = -100 + random() * (t.size + 200), y = -100 + random() * (t.size + 200), name = ['meteor1', 'meteor2', 'meteor1', 'rocket'][put % 4];
      if (room(x, y) < road + 44 || !far(x, y, 110)) continue;
      put++;
      place(name, x, y, { scale: 0.7 + random() * 0.7, lift: 8 + random() * 90, bob: 3 + random() * 5 });
    }
  },
  beyond: () => 0, mounds: [],
  paint(map, { along, t }) {
    map.fill(0); // nothing at all
    const flavors = FLAVORS.map(ink), milk = ink('#f8f8f8'), glow = ink('#80c8f8'), haze = ink('#4060b8'), blue = ink('#a0c8f0'), R = t.road;
    along(116 * GROWN, (x, y, across, far, p) => {
      const side = across * R / p.half, d = R + Math.max(Math.abs(across) - p.half, p.hole ? p.hole - Math.abs(across) : -99) + Math.sin(far / 13) * 1.2; // (d is R at any edge)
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

// Break a piece out of the road, in every copy of the painting. It gives back what was there
export const breakOff = (t, c) => {
  const crust = [ink('#4a2438'), ink('#c89868'), ink('#f8f0e0')], sauce = ink('#e06030'), dark = ink('#b84420'), was = [];
  t.ground.forEach(({ map, size }, level) => {
    const scale = t.unit * (1 << level), far = Math.ceil(c.r * 1.7 / scale), ci = Math.round(c.x / scale), cj = Math.round(c.y / scale), pixels = [];
    for (let j = Math.max(0, cj - far); j < Math.min(size, cj + far); j++) for (let i = Math.max(0, ci - far); i < Math.min(size, ci + far); i++) {
      const x = i * scale - c.x, y = j * scale - c.y, k = j * size + i, near = Math.hypot(x, y);
      if (!map[k] || near > c.r * 1.7) continue;
      const d = near - jagged(c, Math.atan2(y, x));
      const v = d < 5 ? 0 : rough(x + c.x, y + c.y, 9), color = d < 0 ? 0 : d < 1.6 ? crust[0] : d < 3.6 ? crust[1] : d < 5 ? crust[2] : d < 4 + v * v * 24 && v > 0.5 ? (v > 0.8 ? dark : sauce) : undefined; // (a hole, the broken edge, and splashed sauce)
      if (color === undefined) continue;
      pixels.push(k, map[k]); map[k] = color;
    }
    was.push(pixels);
  });
  return was;
};
export const putBack = (t, was) => was.forEach((pixels, level) => { const { map } = t.ground[level]; for (let k = pixels.length - 2; k >= 0; k -= 2) map[pixels[k]] = pixels[k + 1]; });

export const TRACKS = [FARM, COOKOUT, BUTCHER, MILKYWAY]; // in order for the grand prix. (rodeo.js adds its own at the end)
export const buildTrack = (id) => {
  const t = layOut(TRACKS.find((plan) => plan.id === id));
  if (t.course) t.build(t); // (made of triangles instead: see world.js)
  else t.ground = paintGround(t);
  if (t.tunnel) paintTunnel(t);
  if (t.space) t.space = t.space();
  else { t.hills = t.hills(); t.clouds = t.clouds(); }
  return t;
};
