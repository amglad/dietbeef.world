// The small 3D world that BEEFKART's tracks are drawn in. Most
// are one big painting of the ground, draped over hills if they have any (see "drape"). Neo Beef City adds its buildings
// and a tunnel to that (see city.js), and others are built piece by piece (see rodeo.js). Either way everything solid (road, walls, ceilings, stands, a giant bull) is made of triangles, and for every pixel on the screen we remember how
// near the closest one so far is. Whatever is farther is left out, pixel by pixel. So it doesn't
// matter what order things are drawn in, and a floor or a wall can never show what's behind it.
//
// The karts and items are still flat pictures. "hide" says which part of one is behind something.
import { LENS, SQUARE, clamp } from './tracks.js?v=150';

const NEAR = 3;      // nothing closer to the camera than this is drawn
const CELL = 640;    // the world is cut into squares this size, and only those in sight are drawn
const FACE = 16;     // numbers for each triangle: x, y, z, u, v for three corners, then how fine its picture is

// ---- Pictures that go on the triangles, with smaller copies for far away ----
// paint(x, y) gives a color for every pixel (0 = see-through). w and h must be powers of two.
// Each picture comes in a few strengths of light, made the first time one's needed
export const skin = (w, h, paint) => {
  const map = new Uint32Array(w * h);
  for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k++) map[k] = paint(x, y) || 0;
  const holes = map.includes(0), levels = [{ map, w, h }];
  while (levels.length < 6 && levels.at(-1).w > 4 && levels.at(-1).h > 4) {
    const { map: was, w: ww, h: hh } = levels.at(-1), w2 = ww >> 1, h2 = hh >> 1, now = new Uint32Array(w2 * h2);
    for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) {
      let r = 0, g = 0, b = 0, n = 0;
      for (const c of [was[y * 2 * ww + x * 2], was[y * 2 * ww + x * 2 + 1], was[(y * 2 + 1) * ww + x * 2], was[(y * 2 + 1) * ww + x * 2 + 1]]) if (c) { r += c & 255; g += c >>> 8 & 255; b += c >>> 16 & 255; n++; }
      now[y * w2 + x] = n > 1 || (n && !holes) ? (255 << 24 | b / n << 16 | g / n << 8 | r / n) >>> 0 : 0;
    }
    levels.push({ map: now, w: w2, h: h2 });
  }
  return { lit: { 8: levels }, levels, holes, w, h };
};
export const inLight = (art, light) => (art.lit[light] ||= art.levels.map(({ map, w, h }) => ({ w, h, map: map.map((c) => (c ? shine(c, light / 8) : 0)) })));
const shine = (c, much) => (255 << 24 | Math.min(255, (c >>> 16 & 255) * (much * 0.86 + 0.14)) << 16 | Math.min(255, (c >>> 8 & 255) * much) << 8 | Math.min(255, (c & 255) * much)) >>> 0; // (shadows are a little blue)

// Five flat shades of a color, dark to light, like the ones in make-sprites.mjs
export const shades = (hex) => {
  const c = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16)), mix = (o, t) => { const [r, g, b] = c.map((v, k) => (v + (o[k] - v) * t) & 0xf8); return (255 << 24 | b << 16 | g << 8 | r) >>> 0; };
  return Uint32Array.from([mix([30, 12, 50], 0.62), mix([40, 15, 60], 0.36), mix([50, 20, 60], 0.14), mix(c, 0), mix([255, 250, 215], 0.38)]);
};
const SUN = [-0.42, -0.5, 0.76]; // where the light on solid shapes comes from
const lightOn = (x, y, z) => clamp(2.5 + (x * SUN[0] + y * SUN[1] + z * SUN[2]) * 2.3, 0.05, 4.95);

// How many of a picture's pixels fit in one unit of the world: it says when to use a smaller copy
const fineness = (a, b, c, ta, tb, tc) => {
  const [x, y, z] = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]);
  return Math.sqrt(Math.abs((tb[0] - ta[0]) * (tc[1] - ta[1]) - (tc[0] - ta[0]) * (tb[1] - ta[1])) / (Math.hypot(x, y, z) || 1)) || 1;
};

// ---- Building it ----
// Collects triangles. quad and wall take corners as [x, y, z]; art = a picture (skin) or shades
export const builder = () => {
  const cells = new Map(), kinds = [], known = new Map();
  const kind = (art, light, two) => { // which picture, in which light, and whether it's seen from both sides
    if (!known.has(art)) known.set(art, new Map());
    const all = known.get(art), key = light * 2 + (two ? 1 : 0);
    if (!all.has(key)) { all.set(key, kinds.length); kinds.push(art instanceof Uint32Array ? { flat: art, two } : { art, levels: inLight(art, light), holes: art.holes, two }); }
    return all.get(key);
  };
  const same = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
  const triangle = (a, b, c, ta, tb, tc, which) => {
    if (same(a, b) || same(b, c) || same(a, c)) return; // (the tip of a cone, or the top of a ball)
    const x = (a[0] + b[0] + c[0]) / 3, y = (a[1] + b[1] + c[1]) / 3, key = Math.floor(x / CELL) * 4096 + Math.floor(y / CELL);
    if (!cells.has(key)) cells.set(key, { faces: [], kinds: [] });
    const cell = cells.get(key);
    cell.faces.push(a[0], a[1], a[2], ta[0], ta[1], b[0], b[1], b[2], tb[0], tb[1], c[0], c[1], c[2], tc[0], tc[1], fineness(a, b, c, ta, tb, tc));
    cell.kinds.push(which);
  };
  // Four corners, going around clockwise as seen from the front. at = where in the picture each one is, in its pixels
  const quad = (a, b, c, d, art, at, { light = 8, two = false } = {}) => {
    const which = kind(art, light, two);
    triangle(a, b, c, at[0], at[1], at[2], which); triangle(a, c, d, at[0], at[2], at[3], which);
  };
  const three = (a, b, c, ta, tb, tc, art, { light = 8, two = false } = {}) => triangle(a, b, c, ta, tb, tc, kind(art, light, two)); // (the same, with three)
  // An upright wall from a to b ([x, y]), seen with a on the left and b on the right, z1 up to z2
  const wall = (a, b, z1, z2, art, { from = 0, wide, high = art.h, more = {}, end = z2 } = {}) => {
    const long = wide ?? Math.hypot(b[0] - a[0], b[1] - a[1]);
    quad([a[0], a[1], z2], [b[0], b[1], end], [b[0], b[1], z1], [a[0], a[1], z1], art, [[from, 0], [from + long, 0], [from + long, high], [from, high]], more);
  };
  // Solid shapes of one color each (see "solid")
  const shape = (list) => { // (move gives each corner's place, and how brightly it's lit)
    for (const { mesh, color, move } of list) {
      const which = kind(color, 8, false), { spots, tris } = mesh, at = [];
      for (let k = 0; k < spots.length; k += 6) at.push(move(spots, k));
      for (let k = 0; k < tris.length; k += 3) { const [a, b, c] = [at[tris[k]], at[tris[k + 1]], at[tris[k + 2]]]; triangle(a, b, c, [a[3], 0], [b[3], 0], [c[3], 0], which); }
    }
  };
  const finish = () => ({ kinds, cells: [...cells.values()].map(({ faces, kinds: which }) => {
    const data = Float32Array.from(faces);
    let x1 = 1e9, x2 = -1e9, y1 = 1e9, y2 = -1e9, z1 = 1e9, z2 = -1e9;
    for (let k = 0; k < data.length; k += FACE) for (const j of [0, 5, 10]) { x1 = Math.min(x1, data[k + j]); x2 = Math.max(x2, data[k + j]); y1 = Math.min(y1, data[k + j + 1]); y2 = Math.max(y2, data[k + j + 1]); z1 = Math.min(z1, data[k + j + 2]); z2 = Math.max(z2, data[k + j + 2]); }
    return { data, which: Uint16Array.from(which), x: (x1 + x2) / 2, y: (y1 + y2) / 2, r: Math.hypot(x2 - x1, y2 - y1) / 2 };
  }) });
  return { quad, triangle: three, wall, shape, finish };
};

// ---- Solid shapes: balls, blocks and tubes ----
// Each corner has its place and which way it faces
const ballMesh = (across, down) => {
  const spots = [], tris = [];
  for (let j = 0; j <= down; j++) for (let i = 0; i < across; i++) { const a = i / across * Math.PI * 2, b = j / down * Math.PI, s = Math.sin(b); spots.push(Math.cos(a) * s, Math.sin(a) * s, Math.cos(b), Math.cos(a) * s, Math.sin(a) * s, Math.cos(b)); }
  for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) { const a = j * across + i, b = j * across + (i + 1) % across, c = a + across, d = b + across; if (j) tris.push(a, c, b); if (j < down - 1) tris.push(b, c, d); }
  return { spots: Float32Array.from(spots), tris: Uint16Array.from(tris) };
};
const tubeMesh = (around) => { // from z = -1 to 1. The second half of the corners are the ones that a taper moves
  const spots = [], tris = [];
  for (const [z, nz] of [[-1, 0], [1, 0], [-1, -1], [1, 1]]) for (let i = 0; i < around; i++) { const a = i / around * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); spots.push(c, s, z, nz ? 0 : c, nz ? 0 : s, nz); }
  for (let i = 0; i < around; i++) { const n = (i + 1) % around; tris.push(i, n, around + i, n, around + n, around + i); if (i > 1) { tris.push(around * 2, around * 2 + i, around * 2 + i - 1, around * 3, around * 3 + i - 1, around * 3 + i); } }
  return { spots: Float32Array.from(spots), tris: Uint16Array.from(tris) };
};
const blockMesh = (() => {
  const spots = [], tris = [];
  for (const [n, u, v] of [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]]]) {
    const at = spots.length / 6;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) spots.push(...n.map((c, k) => c + u[k] * a + v[k] * b), ...n);
    tris.push(at, at + 1, at + 2, at, at + 2, at + 3);
  }
  return { spots: Float32Array.from(spots), tris: Uint16Array.from(tris) };
})();
const wedgeMesh = (() => { // a wedge lying flat, with its point forward
  const spots = [], tris = [], [A, B, C] = [[1, 0], [-1, 1], [-1, -1]];
  const face = (corners, n) => { const at = spots.length / 6; for (const c of corners) spots.push(...c, ...n); for (let k = 2; k < corners.length; k++) tris.push(at, at + k - 1, at + k); };
  face([[...A, 1], [...B, 1], [...C, 1]], [0, 0, 1]); face([[...A, -1], [...C, -1], [...B, -1]], [0, 0, -1]);
  for (const [[a, b], [c, d], n] of [[A, B, [0.5, 1, 0]], [B, C, [-1, 0, 0]], [C, A, [0.5, -1, 0]]]) face([[a, b, -1], [c, d, -1], [c, d, 1], [a, b, 1]], n);
  return { spots: Float32Array.from(spots), tris: Uint16Array.from(tris) };
})();
const MESH = { wedge: wedgeMesh, ball: ballMesh(12, 8), small: ballMesh(8, 5), tube: tubeMesh(10), block: blockMesh };
const unit = ([x, y, z]) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// A shape: which mesh, its middle, three directions and its size along each. "move" puts a corner in place
const solid = (mesh, at, axes, size, color, taper = 1) => {
  const [X, Y, Z] = axes, [sx, sy, sz] = size;
  return { mesh: MESH[mesh], color, at, reach: Math.hypot(sx, sy, sz), move: (s, k) => {
    const t = s[k + 2] > 0 ? taper : 1, x = s[k] * sx * t, y = s[k + 1] * sy * t, z = s[k + 2] * sz, nx = s[k + 3] / sx, ny = s[k + 4] / sy, nz = s[k + 5] / sz;
    const a = X[0] * nx + Y[0] * ny + Z[0] * nz, b = X[1] * nx + Y[1] * ny + Z[1] * nz, c = X[2] * nx + Y[2] * ny + Z[2] * nz, l = Math.hypot(a, b, c) || 1;
    return [at[0] + X[0] * x + Y[0] * y + Z[0] * z, at[1] + X[1] * x + Y[1] * y + Z[1] * z, at[2] + X[2] * x + Y[2] * y + Z[2] * z, lightOn(a / l, b / l, c / l)];
  } };
};
const facing = (yaw = 0, pitch = 0, roll = 0) => { // forward, right and up. (pitch: nose up. roll: leaning right)
  const f = [Math.cos(yaw) * Math.cos(pitch), Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch)], side = [-Math.sin(yaw), Math.cos(yaw), 0], up = cross(f, side), c = Math.cos(roll), s = Math.sin(roll);
  return [f, side.map((v, k) => v * c - up[k] * s), up.map((v, k) => v * c + side[k] * s)];
};
export const wedge = (at, size, color, yaw, pitch, roll) => solid('wedge', at, facing(yaw, pitch, roll), size, color);
export const ball = (at, size, color, yaw, pitch, roll) => solid(Math.max(...size) > 14 ? 'ball' : 'small', at, facing(yaw, pitch, roll), size, color);
export const block = (at, size, color, yaw, pitch, roll) => solid('block', at, facing(yaw, pitch, roll), size, color);
export const tube = (a, b, r, color, r2 = r) => {
  const z = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), x = unit(cross(Math.abs(z[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1], z));
  return solid('tube', a.map((v, k) => (v + b[k]) / 2), [x, cross(z, x), z], [r, r, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 2], color, r2 / r);
};
export { facing };

// ---- Rolling ground ----
// A track that's one big painting, draped over its humps (track.land). Level parts are a few big squares
const painted = (levels, holes = false) => ({ lit: { 8: levels }, levels, holes, w: levels[0].w, h: levels[0].h });
export const groundSkin = (t) => painted(t.ground.map(({ map, size: s }) => ({ map, w: s, h: s })), Boolean(t.space));
// Past the edge of the painting: a pattern that repeats, as far as you can see
export const strayed = ({ ground, unit, size }, w, FAR, base = 0) => {
  const past = painted(ground.map(({ beyond, size: s }) => ({ map: beyond, w: s / 16, h: s / 16 }))), tiles = 1600;
  for (let y = -FAR; y < size + FAR; y = y < 0 ? y + tiles : y < size ? size : y + tiles) for (let x = -FAR; x < size + FAR; x = x < 0 ? x + tiles : x < size ? size : x + tiles) {
    const x2 = x < 0 ? x + tiles : x < size ? size : x + tiles, y2 = y < 0 ? y + tiles : y < size ? size : y + tiles;
    if (x === 0 && y === 0) continue;
    w.quad(...[[x, y], [x2, y], [x2, y2], [x, y2]].map(([a, b]) => [a, b, base]), past, [[x, y], [x2, y], [x2, y2], [x, y2]].map((p) => p.map((v) => v / unit)), { two: true });
  }
};
export const drape = (t) => {
  const { land: { n, high, bumpy, base }, unit, size } = t, w = builder(), BIG = 8, FAR = 6400, art = groundSkin(t);
  const piece = (i, j, many) => { // (never quite to the painting's last pixel: it would start again)
    const at = (a, b) => [Math.min(size, a * SQUARE), Math.min(size, b * SQUARE)], corners = [[i, j], [i + many, j], [i + many, j + many], [i, j + many]].map(([a, b]) => [Math.min(n, a), Math.min(n, b)]);
    w.quad(...corners.map(([a, b]) => [...at(a, b), high[b * (n + 1) + a]]), art, corners.map(([a, b]) => at(a, b).map((v) => Math.min(v / unit, size / unit - 0.02))), { two: true });
  };
  for (let j = 0; j < n; j += BIG) for (let i = 0; i < n; i += BIG) {
    let level = true;
    for (let b = j; b < Math.min(n, j + BIG); b++) for (let a = i; a < Math.min(n, i + BIG); a++) if (bumpy[b * n + a]) level = false;
    if (level) piece(i, j, BIG); else for (let b = j; b < Math.min(n, j + BIG); b++) for (let a = i; a < Math.min(n, i + BIG); a++) piece(a, b, 1);
  }
  if (!t.space) strayed(t, w, FAR, base); // (in space, there's nothing)
  Object.assign(t, { scene: w.finish(), view: createView(), reachAt: () => FAR });
};

// ---- Drawing it ----
export const createView = () => {
  let W = 0, H = 0, near = null, out = null, solidAt = null, image = null, canvas = null, pen = null, cy = 0, plain = false;
  let glow = null, over = false; // the lights that shine on top (see "lights"), on a sheet of their own, and whether that's what's being drawn
  const measure = (w, h) => {
    if (W === w && H === h) return;
    W = w; H = h;
    near = new Float32Array(w * h); solidAt = new Uint8Array(w * h); image = new ImageData(w, h); out = new Uint32Array(image.data.buffer);
    canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h; pen = canvas.getContext('2d'); glow = null;
  };
  const cut = new Float64Array(5 * 8), put = new Float64Array(5 * 8); // a triangle cut off at NEAR: side, far, z, u, v for each corner
  const steps = new Float64Array(6);
  // One triangle, already cut and in place on the screen: x, y, nearness, u, v for each corner. (u and v
  // are divided by the distance, which is what makes them add up right in between)
  const fill = (p, a, b, c, kind, model, fine) => {
    const ax = p[a], ay = p[a + 1], bx = p[b], by = p[b + 1], cx2 = p[c], cy2 = p[c + 1], area = (bx - ax) * (cy2 - ay) - (cx2 - ax) * (by - ay);
    if (area === 0 || (area < 0 && !kind.two)) return;
    const top = Math.min(ay, by, cy2), foot = Math.max(ay, by, cy2), y1 = Math.max(0, Math.ceil(top - 0.5)), y2 = Math.min(H - 1, Math.ceil(foot - 0.5) - 1);
    if (y1 > y2 || Math.max(ax, bx, cx2) < 0 || Math.min(ax, bx, cx2) > W) return;
    const ai = p[a + 2], bi = p[b + 2], ci = p[c + 2], au = p[a + 3], bu = p[b + 3], cu = p[c + 3], av = p[a + 4], bv = p[b + 4], cv = p[c + 4];
    const s1 = (cy2 - ay) / area, s2 = (by - ay) / area, t1 = (bx - ax) / area, t2 = (cx2 - ax) / area;
    const ix = (bi - ai) * s1 - (ci - ai) * s2, iy = (ci - ai) * t1 - (bi - ai) * t2, ux = (bu - au) * s1 - (cu - au) * s2, uy = (cu - au) * t1 - (bu - au) * t2, vx = (bv - av) * s1 - (cv - av) * s2, vy = (cv - av) * t1 - (bv - av) * t2;
    const least = Math.min(ai, bi, ci), most = Math.max(ai, bi, ci), { flat, levels, holes } = kind;
    if (!flat) { // from which distance on is each smaller copy used? It depends on how slanted the surface is too
      const slant = Math.max(1e-7, Math.abs(ix), Math.abs(iy));
      for (let k = 1; k < levels.length; k++) { const grain = 1.35 * 2 ** (k - 1) / fine, z = Math.min(grain * LENS, Math.sqrt(grain / slant / 0.42)); steps[k] = 1 / z; }
    }
    // Every side is worked out from its upper end to its lower one, whichever triangle it's for. So two
    // that share a side agree on it exactly: no gaps, and nothing drawn twice
    for (let y = y1; y <= y2; y++) {
      const m = y + 0.5;
      let left = 1e9, right = -1e9;
      const e1 = ay <= by ? (m > ay && m <= by ? ax + (bx - ax) * ((m - ay) / (by - ay)) : NaN) : m > by && m <= ay ? bx + (ax - bx) * ((m - by) / (ay - by)) : NaN;
      if (e1 === e1) { left = right = e1; }
      const e2 = by <= cy2 ? (m > by && m <= cy2 ? bx + (cx2 - bx) * ((m - by) / (cy2 - by)) : NaN) : m > cy2 && m <= by ? cx2 + (bx - cx2) * ((m - cy2) / (by - cy2)) : NaN;
      if (e2 === e2) { if (e2 < left) left = e2; if (e2 > right) right = e2; }
      const e3 = cy2 <= ay ? (m > cy2 && m <= ay ? cx2 + (ax - cx2) * ((m - cy2) / (ay - cy2)) : NaN) : m > ay && m <= cy2 ? ax + (cx2 - ax) * ((m - ay) / (cy2 - ay)) : NaN;
      if (e3 === e3) { if (e3 < left) left = e3; if (e3 > right) right = e3; }
      const x1 = Math.max(0, Math.ceil(left - 0.5)), x2 = Math.min(W, Math.ceil(right - 0.5));
      if (x1 >= x2) continue;
      const dx = x1 + 0.5 - ax, dy = m - ay;
      let i = ai + ix * dx + iy * dy, u = au + ux * dx + uy * dy, v = av + vx * dx + vy * dy, k = y * W + x1;
      const end = y * W + x2;
      if (flat) {
        for (; k < end; k++, i += ix, u += ux) {
          const j = i > most ? most : i < least ? least : i;
          if (j <= near[k]) continue;
          if (kind.thin) { if (k - y * W + y & 1) continue; } else near[k] = j;
          const s = u / j | 0; out[k] = flat[s < 0 ? 0 : s > 4 ? 4 : s]; if (!kind.thin) solidAt[k] = model;
        }
        continue;
      }
      let n = 0, copy = levels[0], { map, w, h } = copy;
      for (; k < end; k++, i += ix, u += ux, v += vx) {
        const j = i > most ? most : i < least ? least : i;
        if (over ? j < near[k] * 0.999999 : j <= near[k]) continue; // (near is a little rounded)
        while (n < levels.length - 1 && j < steps[n + 1]) { n++; copy = levels[n]; map = copy.map; w = copy.w; h = copy.h; }
        while (n > 0 && j >= steps[n]) { n--; copy = levels[n]; map = copy.map; w = copy.w; h = copy.h; }
        const c = map[((v / j >> n) & h - 1) * w + ((u / j >> n) & w - 1)];
        if (holes && !c) continue;
        if (over) { out[k] = glow.out[k] = c; continue; }
        if (kind.thin) { if (k - y * W + y & 1) out[k] = c; continue; }
        near[k] = j; out[k] = c; solidAt[k] = model;
      }
    }
  };
  // One triangle of the world: put in front of the camera, cut off if it's partly behind, then filled
  const face = (data, k, kind, cos, sin, cam, model) => {
    let behind = 0;
    for (let j = 0; j < 3; j++) {
      const dx = data[k + j * 5] - cam.x, dy = data[k + j * 5 + 1] - cam.y, o = j * 5;
      cut[o] = dy * cos - dx * sin; cut[o + 1] = dx * cos + dy * sin; cut[o + 2] = data[k + j * 5 + 2] + data[k + j * 5] * lean; cut[o + 3] = data[k + j * 5 + 3]; cut[o + 4] = data[k + j * 5 + 4];
      if (dive) { const flat = cut[o + 1], down = cam.z - cut[o + 2]; cut[o + 1] = flat * level + down * dive; cut[o + 2] = cam.z - down * level + flat * dive; } // (looking down: what's below is ahead too)
      if (cut[o + 1] < NEAR) behind++;
    }
    if (behind === 3) return;
    // Out of sight to the left or right? (LENS is the zoom, so the edges are at W / 2 / LENS)
    const e = cam.edge;
    if ((cut[0] > cut[1] * e && cut[5] > cut[6] * e && cut[10] > cut[11] * e) || (cut[0] < -cut[1] * e && cut[5] < -cut[6] * e && cut[10] < -cut[11] * e)) return;
    let count = 0;
    const corner = (s, f, z, u, v) => { const i = 1 / f, o = count++ * 5; put[o] = W / 2 + s * i * LENS; put[o + 1] = cy + (cam.z - z) * i * LENS; put[o + 2] = i; put[o + 3] = u * i; put[o + 4] = v * i; };
    for (let j = 0; j < 3; j++) {
      const a = j * 5, b = (j + 1) % 3 * 5, fa = cut[a + 1], fb = cut[b + 1];
      if (fa >= NEAR) corner(cut[a], fa, cut[a + 2], cut[a + 3], cut[a + 4]);
      if ((fa >= NEAR) !== (fb >= NEAR)) { // (always from the one in front, so a neighbor cuts at the same spot)
        const [p, q] = fa >= NEAR ? [a, b] : [b, a], t = (cut[p + 1] - NEAR) / (cut[p + 1] - cut[q + 1]);
        corner(cut[p] + (cut[q] - cut[p]) * t, NEAR, cut[p + 2] + (cut[q + 2] - cut[p + 2]) * t, cut[p + 3] + (cut[q + 3] - cut[p + 3]) * t, cut[p + 4] + (cut[q + 4] - cut[p + 4]) * t);
      }
    }
    fill(put, 0, 5, 10, kind, model, data[k + 15]);
    if (count === 4) fill(put, 0, 10, 15, kind, model, data[k + 15]);
  };
  // Everything solid, as the camera sees it. cam: x, y, z, angle. foot = the horizon's row.
  // lights = pieces of scenery exactly in front of others, which shine in the dark wherever those can be seen.
  // pitch = how far it looks down. open = only ground, no walls or ceilings. reach = how far to look. models = shapes that move, drawn afresh every time, with a dark outline
  // things = finished bodies (from "builder") that stand somewhere, with the same outline: { body, x, y, z, reach, lift, shadow, turn, lean, thin }. (shadow: how wide the one on the ground is. turn and lean: which way it's facing, and how steeply it goes up that way. thin: see-through? If that's left out, it's worked out here)
  let shining = null;
  let lean = 0; // how much the body that's being drawn rises, for each unit forward
  let dive = 0, level = 1; // how far the camera looks down (cam.pitch), as a sine and a cosine
  const draw = (world, cam, { w, h, foot, reach, models = [], things = [], fog, open = false, lights = [] }) => {
    measure(w, h); plain = open && !things.length;
    cy = foot; near.fill(0); out.fill(0); solidAt.fill(0);
    const cos = Math.cos(cam.angle), sin = Math.sin(cam.angle), edge = w / 2 / LENS, slope = Math.hypot(1, edge);
    cam.edge = edge * 1.01; dive = Math.sin(cam.pitch || 0); level = Math.cos(cam.pitch || 0);
    const inSight = [];
    for (const c of world.cells) {
      const dx = c.x - cam.x, dy = c.y - cam.y, far = dx * cos + dy * sin, side = dy * cos - dx * sin;
      if (!dive && (far < -c.r || far - c.r > reach || Math.abs(side) - far * edge > c.r * slope)) continue;
      c.far = far; inSight.push(c);
    }
    inSight.sort((a, b) => a.far - b.far); // (nearest first, so there's less to paint over)
    for (const c of inSight) for (let k = 0, n = 0; k < c.data.length; k += FACE, n++) face(c.data, k, world.kinds[c.which[n]], cos, sin, cam, 0);
    // Things that stand around. (First all of their shadows, on whatever ground can be seen)
    const close = things.map((o) => { const dx = o.x - cam.x, dy = o.y - cam.y; return { o, far: dx * cos + dy * sin, side: dy * cos - dx * sin }; }).filter(({ o, far, side }) => dive || (far > -o.reach && far < reach && Math.abs(side) - far * edge < o.reach * slope)).sort((a, b) => a.far - b.far);
    for (const { o, far, side } of close) if (o.shadow && far > 20) {
      const i = LENS / far, x = w / 2 + side * i, y = cy + (cam.z - o.z) * i, wide = o.shadow * i, tall = Math.max(1, wide * 0.3), most = 1 / Math.max(1, far - o.shadow - 9);
      for (let b = Math.max(0, Math.ceil(y - tall)); b <= Math.min(h - 1, y + tall); b++) { const half = wide * Math.sqrt(1 - ((b - y) / tall) ** 2); for (let a = Math.max(0, Math.round(x - half)), k = b * w + a; a < Math.min(w, x + half); a++, k++) if (near[k] && near[k] < most) { const c = out[k]; out[k] = (255 << 24 | (c >>> 16 & 255) * 0.66 << 16 | (c >>> 8 & 255) * 0.62 << 8 | (c & 255) * 0.66) >>> 0; } }
    }
    let flats = 2; // (flat things have a number each, and no lines within them: seen from low down, they'd be nothing but lines)
    for (const { o, far, side } of close) { // (see-through only when it's between you and your kart)
      const from = { ...cam, x: cam.x - o.x, y: cam.y - o.y, z: cam.z - o.z - (o.lift || 0) }, thin = o.thin ?? (!dive && far - Math.min(o.reach, 40) < 66 && Math.abs(side) - o.reach < Math.max(far, 20) * 0.45);
      let c = cos, s = sin;
      if (o.turn) { const a = Math.cos(o.turn), b = Math.sin(o.turn), { x, y } = from; c = cos * a + sin * b; s = sin * a - cos * b; from.x = x * a + y * b; from.y = y * a - x * b; } // (instead of turning the body, the camera goes around it)
      lean = o.lean || 0;
      for (const kind of o.body.kinds) kind.thin = thin;
      for (const { data, which } of o.body.cells) for (let k = 0, n = 0; k < data.length; k += FACE, n++) face(data, k, o.body.kinds[which[n]], c, s, from, o.flat ? flats : 1);
      if (o.flat) flats = flats < 255 ? flats + 1 : 2;
    }
    lean = 0;
    // Shapes that move
    const spot = new Float32Array(FACE);
    for (const { mesh, color, move, at, reach: r, part } of models) { // (part: the bigger shape it's a part of)
      const dx = at[0] - cam.x, dy = at[1] - cam.y, far = dx * cos + dy * sin, side = dy * cos - dx * sin;
      if (!dive && (far < -r || far > reach || Math.abs(side) - far * edge > r * slope)) continue;
      const { spots, tris } = mesh, moved = [], kind = { flat: color, two: false, thin: !dive && (part ? (part.at[0] - cam.x) * cos + (part.at[1] - cam.y) * sin - Math.min(part.reach, 40) : far - Math.min(r, 40)) < 68 }; // (right in front of the camera: see-through, so it can't cover your kart)
      for (let k = 0; k < spots.length; k += 6) moved.push(move(spots, k));
      for (let k = 0; k < tris.length; k += 3) {
        for (let j = 0; j < 3; j++) { const m = moved[tris[k + j]]; spot[j * 5] = m[0]; spot[j * 5 + 1] = m[1]; spot[j * 5 + 2] = m[2]; spot[j * 5 + 3] = m[3]; spot[j * 5 + 4] = 0; }
        face(spot, 0, kind, cos, sin, cam, 1);
      }
    }
    // A dark line around the moving ones, wherever something much farther starts
    if (models.length || close.length) for (let y = 1, k = w + 1; y < h - 1; y++, k += 2) for (let x = 1; x < w - 1; x++, k++) {
      if (!solidAt[k]) continue;
      const less = near[k] * 0.93, own = solidAt[k] > 1 ? solidAt[k] : -1;
      if ((near[k - 1] < less && solidAt[k - 1] !== own) || (near[k + 1] < less && solidAt[k + 1] !== own) || (near[k - w] < less && solidAt[k - w] !== own) || (near[k + w] < less && solidAt[k + w] !== own)) out[k] = 0xff1c0c18;
    }
    // Far away, everything fades into the haze, in a few steps (or smoothly)
    if (fog) {
      const { color: [r, g, b], from, to, most = 0.85, smooth } = fog, start = 1 / from;
      for (let k = 0; k < out.length; k++) {
        const i = near[k];
        if (!i || i >= start) continue;
        const t = Math.min(most, smooth ? (1 / i - from) / (to - from) : Math.floor((1 / i - from) / (to - from) * 10 + (k + (k / w | 0) & 1) * 0.5) / 10), c = out[k];
        if (t > 0) out[k] = (255 << 24 | ((c >>> 16 & 255) + (b - (c >>> 16 & 255)) * t) << 16 | ((c >>> 8 & 255) + (g - (c >>> 8 & 255)) * t) << 8 | ((c & 255) + (r - (c & 255)) * t)) >>> 0;
      }
    }
    // Lights go on last. "shining" is only them, for cutting them out of the dark
    shining = null;
    if (lights.length) {
      if (!glow) { const sheet = document.createElement('canvas'), pixels = new ImageData(w, h); sheet.width = w; sheet.height = h; glow = { sheet, brush: sheet.getContext('2d'), pixels, out: new Uint32Array(pixels.data.buffer) }; }
      glow.out.fill(0); over = true;
      for (const { kinds, cells } of lights) for (const c of cells) for (let k = 0, n = 0; k < c.data.length; k += FACE, n++) face(c.data, k, kinds[c.which[n]], cos, sin, cam, 0);
      over = false; glow.brush.putImageData(glow.pixels, 0, 0); shining = glow.sheet;
    }
    pen.putImageData(image, 0, 0);
    return canvas;
  };
  // Is a flat picture, this far away, behind something? x1 to x2, top to foot = where it is on the screen, and
  // ground = the row it stands on. Gives 'all', null (it's all in sight), or a list of [x, y, w, h] that can be seen
  // (slack: how much nearer something has to be to count. Cars and the like always count)
  const hide = (x1, x2, top, foot, ground, far, slack = 9) => {
    const a = Math.max(0, Math.floor(x1)), b = Math.min(W, Math.ceil(x2)), t = Math.max(0, Math.floor(top)), f = Math.min(H, Math.ceil(foot)), limit = 1 / Math.max(1, far - slack - far * 0.02), stand = clamp(Math.round(ground) - 1, t, H - 1);
    const tight = 1 / Math.max(1, far - Math.min(slack, 9) - far * 0.02), covered = (k) => near[k] > (solidAt[k] ? tight : limit);
    if (a >= b || t >= f) return 'all';
    // With nothing but ground, what's lower in the picture is always nearer. So if nothing's in front of its feet, it's all in sight
    if (plain) { let x = a; while (x < b && near[stand * W + x] <= limit) x++; if (x === b) return null; }
    let hidden = 0, all = 0;
    for (let y = t; y < f; y++) { const row = Math.min(y, stand) * W; for (let x = a; x < b; x++) { all++; if (covered(row + x)) hidden++; } }
    if (!hidden) return null;
    if (hidden === all) return 'all';
    const list = [], open = new Map(); // columns side by side with the same rows in sight make one box
    for (let x = a; x < b; x++) {
      const now = new Map();
      for (let y = t, run = -1; y <= f; y++) {
        const ok = y < f && !covered(Math.min(y, stand) * W + x);
        if (ok && run < 0) run = y;
        if (!ok && run >= 0) { const key = run * 4096 + y, was = open.get(key); if (was) { was[2]++; now.set(key, was); } else { const box = [x, run, 1, y - run]; list.push(box); now.set(key, box); } run = -1; }
      }
      open.clear(); for (const [key, box] of now) open.set(key, box);
    }
    return list;
  };
  return { draw, hide, get shining() { return shining; }, farAt: (x, y) => { const i = near?.[clamp(Math.round(y), 0, H - 1) * W + clamp(Math.round(x), 0, W - 1)]; return i ? 1 / i : Infinity; } };
};
