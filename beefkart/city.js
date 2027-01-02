// Neo Beef City, built out of triangles for world.js like every other track: the streets with a way
// down into the tunnel cut out of them, the tunnel itself, every building, sign and string of lamps,
// and the meat locker. tracks.js plans where it all goes (see BUTCHER), and this puts it up.
import { LOCKER, clamp } from './tracks.js?v=150';
import { builder, createView, groundSkin, skin, strayed } from './world.js?v=150';

const HAZE = [16, 22, 42], FAR = 6400, TILE = 160;

// A picture from a canvas, with room to spare: its size has to be a power of two. What's past its edges
// repeats the edge, so nothing else can ever show along the side of a building
const pictures = new Map();
const picture = (canvas) => {
  if (!pictures.has(canvas)) {
    const { width: w, height: h } = canvas, from = new Uint32Array(canvas.getContext('2d').getImageData(0, 0, w, h).data.buffer), up = (n) => 2 ** Math.ceil(Math.log2(n)), [w2, h2] = [up(w), up(h)];
    const edge = (v, n, n2) => (v < n ? v : v < (n + n2) / 2 ? n - 1 : 0);
    pictures.set(canvas, Object.assign(skin(w2, h2, (x, y) => { const c = from[edge(y, h, h2) * w + edge(x, w, w2)]; return c >>> 24 > 127 ? (c | 0xff000000) >>> 0 : 0; }), { wide: w, tall: h }));
  }
  return pictures.get(canvas);
};

// What's left of a flat shape when a piece is cut out of it, as a few smaller shapes. (Corners go around the
// same way in both, and neither has a dent in it)
const cutOut = (shape, hole) => {
  const out = [];
  for (let k = 0; k < hole.length && shape.length > 2; k++) {
    const [ax, ay] = hole[k], [bx, by] = hole[(k + 1) % hole.length], side = ([x, y]) => (bx - ax) * (y - ay) - (by - ay) * (x - ax), inside = [], outside = [];
    shape.forEach((p, j) => {
      const q = shape[(j + 1) % shape.length], [a, b] = [side(p), side(q)], flat = 1e-3 * Math.hypot(bx - ax, by - ay);
      if (a >= -flat) inside.push(p); if (a <= flat) outside.push(p);
      if ((a > flat && b < -flat) || (a < -flat && b > flat)) { const t = a / (a - b), cut = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; inside.push(cut); outside.push(cut); }
    });
    if (size(outside) > 0.01) out.push(outside);
    shape = size(inside) > 0.01 ? inside : [];
  }
  return out;
};
const size = (shape) => Math.abs(shape.reduce((sum, [x, y], k) => { const [x2, y2] = shape[(k + 1) % shape.length]; return sum + x * y2 - x2 * y; }, 0)) / 2;
const neat = (v) => Math.round(v * 64) / 64; // (so that two shapes that meet have exactly the same corner)

export const raiseCity = (t) => {
  pictures.clear();
  const { tunnel: T, ground, unit, size: wide } = t, w = builder();

  const ribs = T.ribs.map((r, n) => ({ ...r, n, l: [neat(r.ax), neat(r.ay)], r: [neat(r.bx), neat(r.by)] })), last = ribs.length - 1;
  const gates = [ribs.findIndex((r) => r.roofed), ribs.findLastIndex((r) => r.roofed) + 1]; // where the ceiling starts and ends

  // ---- The ground, with the ramps cut out of it ----
  const holes = [[0, gates[0]], [gates[1], last]].map(([a, b]) => [ribs[a].l, ribs[b].l, ribs[b].r, ribs[a].r]);
  const rims = ribs.filter(({ n }) => n <= gates[0] || n >= gates[1]).flatMap(({ l, r }) => [l, r]);
  const tiles = [], whole = [];
  for (let y = 0; y < wide; y += TILE) for (let x = 0; x < wide; x += TILE) {
    const [x2, y2] = [Math.min(wide, x + TILE), Math.min(wide, y + TILE)];
    let left = [[[x, y], [x2, y], [x2, y2], [x, y2]]];
    for (const hole of holes) { const turn = Math.sign(hole.reduce((sum, [a, b], k) => { const [c, d] = hole[(k + 1) % 4]; return sum + a * d - c * b; }, 0)); left = left.flatMap((shape) => cutOut(shape, turn > 0 ? hole : [...hole].reverse())); }
    const tile = left.map((shape) => shape.map((p) => p.map(neat)).filter((p, k, all) => { const q = all[(k + 1) % all.length]; return p[0] !== q[0] || p[1] !== q[1]; })).filter((shape) => shape.length > 2);
    (tile.length === 1 && tile[0].length === 4 && size(tile[0]) > (x2 - x) * (y2 - y) - 0.01 ? whole : tiles).push(...tile);
  }
  // Wherever one piece's corner is on another one's side, that one gets a corner there too. So there's never a crack between them
  const corners = [...new Map([...tiles.flat(), ...rims].map((p) => [p.join(), p])).values()], floor = groundSkin(t), on = (p) => p.map((v) => Math.min(v / unit, wide / unit - 0.02));
  const between = (a, b) => { // the corners on the way from a to b
    const dx = b[0] - a[0], dy = b[1] - a[1], long = Math.hypot(dx, dy);
    return corners.map((p) => [((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / long, Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / long, p]).filter(([at, off]) => off < 0.05 && at > 0.05 && at < long - 0.05).sort((p, q) => p[0] - q[0]).map(([, , p]) => p);
  };
  // A flat shape made of triangles that all meet at its first corner. uv gives each corner's place in the picture
  const fan = (shape, picture, uv) => { for (let k = 2; k < shape.length; k++) w.triangle(shape[0], shape[k - 1], shape[k], uv(shape[0]), uv(shape[k - 1]), uv(shape[k]), picture, { two: true }); };
  for (const shape of [...tiles, ...whole]) {
    const rim = shape.flatMap((a, k) => [a, ...between(a, shape[(k + 1) % shape.length])]), middle = [0, 1].map((j) => shape.reduce((sum, p) => sum + p[j], 0) / shape.length);
    fan((rim.length === 4 ? rim : [middle, ...rim, rim[0]]).map((p) => [...p, 0]), floor, on);
  }
  strayed(t, w, FAR);

  // ---- The tunnel, piece by piece ----
  const { art, deep, high } = T, roofs = -deep + high, [across, tall] = [art.across - 0.04, art.tall - 0.02];
  const breaks = ribs.filter(({ n, roofed }) => !roofed || !ribs[n - 1]?.roofed || !(n % 4)); // (it's level down there, so the pieces can be longer)
  breaks.slice(1).forEach((q, k) => {
    const p = breaks[k], at = (spot, z) => [...spot, z], top = p.roofed ? roofs : 0, [ax, ay] = p.l, long = Math.hypot(q.l[0] - ax, q.l[1] - ay), [cos, sin] = [(q.l[0] - ax) / long, (q.l[1] - ay) / long];
    const along = ([x, y]) => clamp((p.n + ((x - ax) * cos + (y - ay) * sin) / long * (q.n - p.n)) * art.each, 0.02, last * art.each - 0.02), over = (c) => [along(c), 0.02 + clamp(((c[1] - ay) * cos - (c[0] - ax) * sin) / Math.hypot(p.r[0] - ax, p.r[1] - ay), 0, 1) * across], down = (c) => [along(c), clamp(-c[2] / deep * art.tall, 0.02, tall)];
    const start = k ? [] : between(p.l, p.r), stop = k < breaks.length - 2 ? [] : between(q.r, q.l); // (where it meets the street)
    fan(stop.length ? [at(p.l, p.z), at(p.r, p.z), ...[q.r, ...stop, q.l].map((c) => at(c, q.z))] : [at(q.r, q.z), at(q.l, q.z), ...[p.l, ...start, p.r].map((c) => at(c, p.z))], art.floor, over);
    for (const [side, spot] of [['left', 'l'], ['right', 'r']]) {
      const edge = [p[spot], ...(top ? [] : between(p[spot], q[spot])), q[spot]].map((c) => at(c, top)), [a, b] = [at(p[spot], p.z), at(q[spot], q.z)];
      fan(p.z < q.z ? [a, ...edge, b] : [b, a, ...edge], art[side], down); // (from its deepest corner)
    }
    if (p.roofed) fan([at(p.l, top), at(q.l, top), at(q.r, top), at(p.r, top)], art.roof, over);
  });
  // Over each way in: lit letters on a dark board, from the street down to the ceiling
  const sign = picture(T.lintel);
  sign.levels.length = 1; // (always the sharpest copy, so it can be read from far off)
  gates.forEach((n, k) => {
    const [a, b] = k ? [ribs[n].r, ribs[n].l] : [ribs[n].l, ribs[n].r], long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    fan([[...a, roofs], ...[a, ...between(a, b), b].map((c) => [...c, 0]), [...b, roofs]], sign, (c) => [clamp(Math.hypot(c[0] - a[0], c[1] - a[1]) / long * sign.wide, 0.02, sign.wide - 0.02), c[2] < 0 ? sign.tall - 0.02 : 0]);
  });

  // ---- The buildings ----
  // a is on the left and b on the right, for whoever's looking at the front. foot, high = from and to how high
  const neon = [];
  const put = (to, { a, b, high: top, foot = 0, art: canvas, dark, blink, part = 1, tall: full, lit, flicker = 0, two = true }) => {
    const face = picture(canvas), from = full ? face.tall * (1 - (top - foot) / full) : 0, u = face.wide * part - 0.02, at = [[0.02, from + 0.02], [u, from + 0.02], [u, face.tall - 0.02], [0.02, face.tall - 0.02]];
    if (dark) face.dark = picture(dark);
    if (blink) face.blink = picture(blink);
    const spots = [[...a, top], [...b, top], [...b, foot], [...a, foot]];
    to.quad(...spots, face, at, { two });
    if (lit) { const over = builder(); over.quad(...spots, picture(lit), at); neon.push({ ...over.finish(), flicker, back: to !== w }); }
  };
  const [shut, open, door] = [builder(), builder(), builder()];
  for (const wall of t.town) put(wall.shut ? shut : w, wall);
  for (const wall of t.walls) put(open, { ...wall, two: false });
  const { x1, x2, y1, y2, high: ceiling } = LOCKER, panels = skin(128, 128, (x, y) => { // (100 along, and as wide as the room)
    const side = Math.abs(y + 0.5 - 64) * 62 / 64, in1 = (x + 0.5) * 100 / 128;
    return side < 9 && in1 < 62 ? 0xfff8f8f8 : side < 14 && in1 < 67 ? 0xfff8e8c8 : Math.abs(side - 36) < 2.5 ? 0xff685848 : in1 > 97 ? 0xffa88868 : 0xffc8a888; // tube lights, the rails the beef hangs from, and panels
  });
  const end = (x2 - x1) * 1.28;
  open.quad([x1, y1, ceiling], [x2, y1, ceiling], [x2, y2, ceiling], [x1, y2, ceiling], panels, [[0, 0.02], [end, 0.02], [end, 127.98], [0, 127.98]], { two: true });
  for (const roller of t.rollers) put(door, { ...roller, two: false });

  const scene = w.finish(), parts = [shut, open, door].map((b) => b.finish()), [closed, room, doors] = parts, streets = scene.cells;
  // (each part has its own list of pictures. All of them together, so it can be drawn as one)
  for (const part of parts) { const first = scene.kinds.length; scene.kinds.push(...part.kinds); for (const c of part.cells) c.which = c.which.map((n) => n + first); }
  const hung = doors.cells.map(({ data }) => data.slice());
  let up = -1, now = '';
  Object.assign(t, {
    scene, view: createView(), earth: '#080a14', reachAt: () => FAR,
    fogAt: (at, z) => ({ color: HAZE, from: 420, to: 2400, smooth: true, most: 0.62 * clamp(1 + z / 60, 0, 1) }), // (the far end of the street is hazy. Not down in the tunnel)
    // Before each picture: is the power out, do the bulbs that take turns have theirs, and how far up is the locker's
    // door? (storm: see game.js.) It gives the signs that still shine
    stir({ open: out, door: lifted, dark }, blinking, beat) {
      const state = [out, blinking, out && lifted === 1].join();
      if (state !== now) {
        now = state;
        for (const kind of scene.kinds) if (kind.art?.dark) kind.levels = (out ? kind.art.dark : (blinking && kind.art.blink) || kind.art).levels;
        scene.cells = [...streets, ...(out ? [...room.cells, ...(lifted < 1 ? doors.cells : [])] : closed.cells)];
      }
      if (out && lifted !== up) { // it rolls up: its foot rises, and its top part is gone
        up = lifted;
        doors.cells.forEach(({ data }, n) => { const was = hung[n], top = t.rollers[0].high, art2 = picture(t.rollers[0].art); for (let k = 0; k < data.length; k += 16) for (const j of [0, 5, 10]) { if (was[k + j + 2] < 1) data[k + j + 2] = top * up; else data[k + j + 4] = was[k + j + 4] + art2.tall * up; } });
      }
      return dark ? neon.filter(({ flicker, back }) => (back ? out : Math.sin(beat * 7 * flicker) + Math.sin(beat * 3.1 + flicker) > 0.5)) : [];
    },
  });
};
