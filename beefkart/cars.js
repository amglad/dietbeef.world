// Neo Beef City's traffic, in real 3D: an ordinary sedan, and a taxi with checkers on its doors and a
// sign on its roof. world.js draws them, turned whichever way they're driving.
//
// Model directions: x = forward, y = right, z = up. It stands on z = 0
import { LETTERS, clamp } from './tracks.js?v=149';
import { builder, shades, skin } from './world.js?v=149';

const SIZE = 1.18; // the whole car's, in units of the world
const DARK = shades('#282030'), TIRE = shades('#302c38'), METAL = shades('#b0b8c8'), GLASS = shades('#7090b0'), LAMP = shades('#f8e078'), RED = shades('#e83030'), PLATE = shades('#e8e4dc');
const INK = 0xff201418, CREAM = 0xffd8f0f8;
const WIDE = 13.4, LONG = 28.4, SILL = 5.4, CREASE = 12.6, AXLE = 17, WHEEL = 5.4, ARCH = 6.6;

const checkers = () => skin(32, 8, (i, j) => ((i >> 1) + (j >> 1) & 1 ? INK : CREAM));
const sign = () => skin(32, 16, (i, j) => {
  const u = i - 5, letter = LETTERS['TAXI'[Math.floor(u / 6)]], v = j - 2;
  return u >= 0 && u % 6 < 5 && v >= 0 && v < 7 && letter?.[u % 6] >> v & 1 ? INK : CREAM;
});

const model = (paint, taxi) => {
  const w = builder();
  // Four corners in order, either way around. out = roughly which way it faces. The light is the same from
  // the left and the right, so it stays right as the car turns
  const side = (c, out, art, { more = 0, marks } = {}) => {
    const [p, q] = [[0, 2], [1, 3]].map(([a, b]) => c[b].map((v, k) => v - c[a][k])), n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], l = Math.hypot(...n) || 1;
    const right = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] > 0, by = right ? 1 / l : -1 / l, lit = clamp(2.5 + n[2] * by * 1.25 + Math.abs(n[0]) / l * 0.55 + more, 0.05, 4.95);
    const at = c.map((v) => v.map((x) => x * SIZE)), to = marks || [0, 1, 2, 3].map(() => [lit, 0]);
    if (right) w.quad(...at, art, to); else w.quad(...at.reverse(), art, [...to].reverse());
  };
  const box = ([x1, x2], [y1, y2], [z1, z2], art, more = 0) => {
    for (const [x, d] of [[x1, -1], [x2, 1]]) side([[x, y1, z1], [x, y2, z1], [x, y2, z2], [x, y1, z2]], [d, 0, 0], art, { more });
    for (const [y, d] of [[y1, -1], [y2, 1]]) side([[x1, y, z1], [x2, y, z1], [x2, y, z2], [x1, y, z2]], [0, d, 0], art, { more });
    side([[x1, y1, z2], [x2, y1, z2], [x2, y2, z2], [x1, y2, z2]], [0, 0, 1], art, { more });
  };
  box([-LONG + 1, LONG - 1], [-9.6, 9.6], [3, 12.2], DARK, -2); // (what's behind the wheels)
  // The body: outlines from the back to the front, with the wheel arches cut out of its sides
  const outline = (x) => {
    const end = Math.max(0, Math.abs(x) - LONG + 3) / 3, wide = WIDE * (1 - 0.1 * end * end), off = Math.abs(Math.abs(x) - AXLE), sill = off < ARCH ? WHEEL + Math.sqrt(ARCH * ARCH - off * off) : SILL;
    const deck = x > 8 ? 16 - (x - 8) * 0.085 - end * 0.5 : 16.2 - end * 0.7;
    return [[wide * 0.95 + (sill - SILL) * 0.09, sill], [wide, CREASE], [wide * 0.96, 14.4 - end * 0.4], [wide * 0.84, deck], [0, deck + 0.5]];
  };
  const stops = [-LONG, -LONG + 1.2, -LONG + 3, ...[-1, 1].flatMap((m) => Array.from({ length: 9 }, (_, k) => m * AXLE - Math.cos(k / 8 * Math.PI) * ARCH)), LONG - 3, LONG - 1.2, LONG];
  const rings = stops.map((x) => outline(x).map(([y, z]) => [x, y, z]));
  const over = ([x, y, z]) => [x, -y, z];
  for (let k = 1; k < rings.length; k++) for (let j = 0; j < 4; j++) {
    const c = [rings[k - 1][j], rings[k][j], rings[k][j + 1], rings[k - 1][j + 1]], more = j === 1 ? 0.8 : 0;
    side(c, j < 3 ? [0, 1, 0.5] : [0, 0, 1], paint, { more }); side(c.map(over), j < 3 ? [0, -1, 0.5] : [0, 0, 1], paint, { more });
  }
  for (const [ring, d] of [[rings[0], -1], [rings.at(-1), 1]]) for (let j = 0; j < 4; j++) side([ring[j], ring[j + 1], over(ring[j + 1]), over(ring[j])], [d, 0, 0], paint);
  // Wheels
  for (const x of [-AXLE, AXLE]) for (const m of [-1, 1]) {
    const spot = (k, r, y) => [x + Math.cos(k / 12 * Math.PI * 2) * r, m * y, WHEEL + Math.sin(k / 12 * Math.PI * 2) * r];
    for (let k = 0; k < 12; k++) {
      side([spot(k, WHEEL, 9), spot(k + 1, WHEEL, 9), spot(k + 1, WHEEL, 13), spot(k, WHEEL, 13)], [spot(k + 0.5, 1, 0)[0] - x, 0, spot(k + 0.5, 1, 0)[2] - WHEEL], TIRE, { more: -1.2 });
      side([spot(k, 3, 13), spot(k + 1, 3, 13), spot(k + 1, WHEEL, 13), spot(k, WHEEL, 13)], [0, m, 0], TIRE);
      if (k % 2 === 0) side([spot(k, 3, 13), spot(k + 1, 3, 13), spot(k + 2, 3, 13), spot(k + 1, 0, 13)], [0, m, 0], METAL, { more: k % 4 ? -0.6 : 0.6 });
    }
  }
  // The cabin. Each of its sides is a frame with glass in it: cuts = where the frame starts and stops, 0 to 1
  const pane = ([a, b, c, d], out, across, up, glass) => {
    const spot = (u, v) => a.map((_, k) => (a[k] * (1 - u) + b[k] * u) * (1 - v) + (d[k] * (1 - u) + c[k] * u) * v), us = [0, ...across, 1], vs = [0, ...up, 1];
    for (let i = 1; i < us.length; i++) for (let j = 1; j < vs.length; j++) {
      const clear = j === 2 && glass.includes(i), c2 = [spot(us[i - 1], vs[j - 1]), spot(us[i], vs[j - 1]), spot(us[i], vs[j]), spot(us[i - 1], vs[j])];
      side(c2, out, clear ? GLASS : paint, clear ? { marks: [2.2, 2.2, 3.9, 3.9].map((v) => [v, 0]) } : {});
    }
  };
  const foot = [[-19, 11.6], [9.5, 11.6]], roof = [[-13, 9.4], [1.5, 9.4]], BELT = 15.4, TOP = 24.2;
  const low = (x, y) => [x, y, BELT], high = (x, y) => [x, y, TOP], [[b1, y1], [f1]] = foot, [[b2, y2], [f2]] = roof;
  for (const m of [-1, 1]) pane([low(b1, m * y1), low(f1, m * y1), high(f2, m * y2), high(b2, m * y2)], [0, m, 0.3], [0.12, 0.46, 0.52, 0.9], [0.17, 0.87], [2, 4]);
  for (const [x, t, d] of [[b1, b2, -1], [f1, f2, 1]]) pane([low(x, -y1), low(x, y1), high(t, y2), high(t, -y2)], [d, 0, 0.3], [0.08, 0.92], [0.17, 0.9], [2]);
  const inner = [[b2 + 2, -y2 + 1.8], [f2 - 2, -y2 + 1.8], [f2 - 2, y2 - 1.8], [b2 + 2, y2 - 1.8]].map((p) => [...p, TOP + 0.9]), outer = [[b2, -y2], [f2, -y2], [f2, y2], [b2, y2]].map((p) => [...p, TOP]);
  side(inner, [0, 0, 1], paint);
  for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; side([outer[k], outer[n], inner[n], inner[k]], [0, 0, 1], paint, { more: 0.5 }); }
  // Lamps, bumpers, grille, plate and mirrors
  for (const m of [-1, 1]) {
    const span = (a, b) => (m > 0 ? [a, b] : [-b, -a]);
    box([LONG - 1, LONG + 0.7], span(6.8, 11.4), [9.8, 13], LAMP, 1.6); box([-LONG - 0.6, -LONG + 1], span(6.6, 11.6), [10.2, 13], RED, 0.6);
    box([5.4, 7], span(11, 14.2), [16.4, 18.6], paint);
  }
  for (const m of [-1, 1]) box(m > 0 ? [LONG - 2, LONG + 1.6] : [-LONG - 1.6, -LONG + 2], [-12.9, 12.9], [5.2, 8.6], DARK, 0.5);
  box([LONG - 1, LONG + 0.4], [-5.4, 5.4], [9.8, 12.6], DARK, 0); box([-LONG - 0.5, -LONG + 1], [-3.6, 3.6], [9.8, 12.6], PLATE, 0.4);
  if (taxi) {
    const art = checkers(), name = sign(), at = (z) => WIDE * 0.95 + (z - SILL) / (CREASE - SILL) * WIDE * 0.05 + 0.15;
    for (const m of [-1, 1]) side([[-9.6, m * at(8.4), 8.4], [9.6, m * at(8.4), 8.4], [9.6, m * at(11.6), 11.6], [-9.6, m * at(11.6), 11.6]], [0, m, 0], art, { marks: [[0, 4], [24, 4], [24, 0], [0, 0]] });
    box([-7.4, -4.2], [-6.4, 6.4], [TOP + 0.5, TOP + 5], PLATE, 0.4);
    for (const m of [-1, 1]) { const x = -5.8 + m * 1.7, z = TOP + 0.8; side([[x, -m * 6.4, z], [x, m * 6.4, z], [x, m * 6.4, z + 4.2], [x, -m * 6.4, z + 4.2]], [m, 0, 0], name, { marks: [[32, 10.5], [0, 10.5], [0, 0], [32, 0]] }); }
  }
  return w.finish();
};
const PAINT = { taxi: '#f0b020', blue: '#3868c8', white: '#d8d4dc', red: '#b83038' };
const made = new Map();
export const carBody = (look) => { if (!made.has(look)) made.set(look, model(shades(PAINT[look]), look === 'taxi')); return made.get(look); };
