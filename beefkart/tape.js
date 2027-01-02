// ==== 7. Beef Tape: seven quick laps around a figure 8, on top of a cassette ====
// The cassette lies on the desk of a recording studio. The road goes around its two reels and crosses itself in the
// middle, all on one level, so there's always somebody coming the other way. Drawn by world.js, like Ribeye Rodeo.
//
// "buildStudio" makes the cassette and everything around it, and "stageStudio" is what moves. Whatever bounces
// along with the music gets it from sound.js ("pulse"): every channel on the mixing desk is one part of the song,
// and the keys that light up on the synths are the notes you hear. On the last lap somebody presses FAST FORWARD.
import { AROUND, LETTERS, STEP, TRACKS, clamp, newCanvas, ink, turnTo } from './tracks.js?v=131';
import { SONGS, channelOf, compile, listen } from './songs.js?v=131';
import { lerp, skinOf, soft } from './rodeo.js?v=131';
import { ball, block, builder, createView, skin, tube } from './world.js?v=131';

const TAU = Math.PI * 2;
const HALF = 130;                       // from the middle of the road to its edge
const X = 2048, Y = 1990;               // where the road crosses itself
const APART = 489, ROUND = 345;         // from there to the middle of each reel, and from a reel to the middle of the road around it
const TAPE = { x1: X - 1150, x2: X + 1150, y1: 1315, y2: 2785 }; // the cassette
const FOOT = { y: 2550, top: 690, low: 760, high: 30 };          // the thicker part along its bottom edge
const DESK = -276, HUB = 118;           // how far down the desk is, and how big the reels' hubs are
const WOUND = [204, 156], PACK = 24;    // how much tape is on each of them, and how high it stands out
const REELS = [[X - APART, Y], [X + APART, Y]];
const SKY = { many: 4, every: 2.6, first: 5, stay: 9 }; // boxes from the sky: how many there are, the seconds between them and before the first, and how long one lies there
const LAPS = 7, SPEEDUP = 0.1;          // how much faster the last lap is

// ---- Where the road goes ----
// Two straight lines through the middle, and most of a circle at each end
const course = (() => {
  const lean = Math.asin(ROUND / APART), long = Math.sqrt(APART ** 2 - ROUND ** 2), arc = (Math.PI + lean * 2) * ROUND, lap = long * 4 + arc * 2, EARLY = 40; // (EARLY: the start is a little before the first straight)
  const N = Math.round(lap / STEP), c = Math.cos(lean), s = Math.sin(lean);
  const spot = (d) => {
    d = ((d % lap) + lap) % lap;
    if (d < long * 2) { const v = d - long; return [X + c * v, Y - s * v]; }
    if ((d -= long * 2) < arc) { const a = -Math.PI / 2 - lean + d / ROUND; return [X + APART + Math.cos(a) * ROUND, Y + Math.sin(a) * ROUND]; }
    if ((d -= arc) < long * 2) { const v = d - long; return [X - c * v, Y - s * v]; }
    const a = -Math.PI / 2 + lean - (d - long * 2) / ROUND;
    return [X - APART + Math.cos(a) * ROUND, Y + Math.sin(a) * ROUND];
  };
  const index = (d) => (d + EARLY) / lap; // as a part of the lap
  return {
    spot, lap, c, s, middle: index(long), jumps: [], at: {}, end: N, lead: 0,
    turns: [index(long * 2 + arc / 2), index(long * 4 + arc * 1.5)], // the far end of each turn
    path() {
      const list = Array.from({ length: N }, (_, k) => { const [x, y] = spot(k / N * lap - EARLY); return { x, y, z: 0, half: HALF, room: [1e4, 1e4] }; }), at = (k) => list[(k + N) % N];
      list.forEach((p, k) => { p.angle = Math.atan2(at(k + 1).y - at(k - 1).y, at(k + 1).x - at(k - 1).x); });
      list.forEach((p, k) => { p.bend = turnTo(at(k + 6).angle - at(k - 6).angle) / (12 * STEP); });
      return list;
    },
  };
})();

// ---- Painting ----
// Everything here is painted with a canvas' own pen, then cut down to a 16-bit console's colors
const shrinkColors = (data) => { const all = new Uint32Array(data.buffer); for (let k = 0; k < all.length; k++) all[k] = all[k] >>> 24 < 128 ? 0 : (all[k] & 0xf8f8f8 | 0xff000000) >>> 0; return all; };
const paint = (w, h, draw) => { const [, pen] = newCanvas(w, h); draw(pen); const all = shrinkColors(pen.getImageData(0, 0, w, h).data); return skin(w, h, (x, y) => all[y * w + x]); };
const rect = (pen, x, y, w, h, color) => { pen.fillStyle = color; pen.fillRect(x, y, w, h); };
const disc = (pen, x, y, r, color) => { pen.fillStyle = color; pen.beginPath(); pen.arc(x, y, r, 0, TAU); pen.fill(); };
const ring = (pen, x, y, r, wide, color) => { pen.strokeStyle = color; pen.lineWidth = wide; pen.beginPath(); pen.arc(x, y, r, 0, TAU); pen.stroke(); };
const rounded = (pen, x, y, w, h, r, color) => { pen.fillStyle = color; pen.beginPath(); pen.moveTo(x + r, y); pen.arcTo(x + w, y, x + w, y + h, r); pen.arcTo(x + w, y + h, x, y + h, r); pen.arcTo(x, y + h, x, y, r); pen.arcTo(x, y, x + w, y, r); pen.fill(); };
const print = (pen, text, x, y, size, color) => { // the game's own letters. x = the middle
  pen.fillStyle = color; const left = x - (text.length * 6 - 1) * size / 2;
  [...text].forEach((ch, k) => (LETTERS[ch] || []).forEach((bits, i) => { for (let j = 0; j < 7; j++) if (bits >> j & 1) pen.fillRect(left + (k * 6 + i) * size, y + j * size, size, size); }));
};
// Written by hand with a felt tip: each letter is a few strokes, in a box 1 high
const INKED = {
  A: [[0, 1, 0.4, 0, 0.8, 1], [0.15, 0.65, 0.7, 0.6]], B: [[0, 0, 0, 1], [0, 0, 0.6, 0.05, 0.7, 0.25, 0.5, 0.45, 0, 0.48], [0, 0.48, 0.7, 0.52, 0.8, 0.78, 0.55, 1, 0, 1]], D: [[0, 0, 0, 1, 0.5, 0.9, 0.75, 0.5, 0.5, 0.1, 0, 0]],
  E: [[0.7, 0, 0, 0.03, 0, 1, 0.75, 0.96], [0, 0.5, 0.55, 0.47]], F: [[0.75, 0, 0, 0.03, 0, 1], [0, 0.5, 0.55, 0.46]], I: [[0.35, 0, 0.35, 1]], L: [[0, 0, 0, 1, 0.7, 0.97]], O: [[0.4, 0, 0.1, 0.15, 0, 0.5, 0.15, 0.9, 0.45, 1, 0.75, 0.75, 0.8, 0.4, 0.65, 0.1, 0.4, 0]],
  P: [[0, 0, 0, 1], [0, 0.02, 0.65, 0.08, 0.7, 0.35, 0, 0.5]], T: [[0, 0.05, 0.9, 0], [0.45, 0.03, 0.42, 1]], V: [[0, 0, 0.4, 1, 0.8, 0]], 1: [[0.1, 0.2, 0.4, 0, 0.4, 1]], '.': [[0.2, 0.94, 0.2, 1]], ' ': [],
};
const write = (pen, text, x, y, high, color, wide = high * 0.13) => {
  Object.assign(pen, { strokeStyle: color, lineWidth: wide, lineCap: 'round', lineJoin: 'round' });
  [...text].forEach((ch, k) => { const up = Math.sin(k * 2.3) * high * 0.05; for (const line of INKED[ch]) { pen.beginPath(); for (let j = 0; j < line.length; j += 2) pen.lineTo(x + (k * 0.98 + line[j] * 0.86) * high * 0.82, y + up + line[j + 1] * high); pen.stroke(); } });
};
// A picture that's painted again and again: "back" is what never changes. Whatever's drawn on it shows once it's "done"
const screen = (w, h, back) => {
  const art = paint(w, h, back), { levels } = art, { map } = levels[0], still = map.slice(), tint = new Map(), c = (color) => { if (!tint.has(color)) tint.set(color, ink(color)); return tint.get(color); };
  const p = {
    art, still, w, h,
    clear: () => map.set(still),
    rect: (x, y, a, b, color) => { const v = c(color), x2 = Math.min(w, Math.round(x + a)), y2 = Math.min(h, Math.round(y + b)); for (let j = Math.max(0, Math.round(y)); j < y2; j++) map.fill(v, j * w + Math.max(0, Math.round(x)), Math.max(j * w, j * w + x2)); },
    line: (x1, y1, x2, y2, color, wide = 2) => { const n = Math.ceil(Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1))) || 1; for (let k = 0; k <= n; k++) p.rect(x1 + (x2 - x1) * k / n - wide / 2, y1 + (y2 - y1) * k / n - wide / 2, wide, wide, color); },
    words: (text, x, y, size, color) => [...text].forEach((ch, k) => (LETTERS[ch] || []).forEach((bits, i) => { for (let j = 0; j < 7; j++) if (bits >> j & 1) p.rect(x + (k * 6 + i) * size, y + j * size, size, size, color); })),
    done: () => { // (and the smaller copies, for far away)
      for (let n = 1; n < levels.length; n++) {
        const from = levels[n - 1], to = levels[n], a = from.map, b = to.map;
        for (let y = 0, k = 0; y < to.h; y++) for (let x = 0, j = y * 2 * from.w; x < to.w; x++, k++, j += 2) { const q = a[j], r = a[j + 1], s = a[j + from.w], t = a[j + from.w + 1]; b[k] = ((q >>> 2 & 0x3f3f3f) + (r >>> 2 & 0x3f3f3f) + (s >>> 2 & 0x3f3f3f) + (t >>> 2 & 0x3f3f3f) | 0xff000000) >>> 0; }
      }
    },
  };
  return p;
};

// ---- The cassette, seen from above ----
const FINE = 1.125, TILE = 512; // how much of it one pixel covers, and how big the pieces are that it's cut into
const paintCassette = () => {
  const wide = TAPE.x2 - TAPE.x1, tall = TAPE.y2 - TAPE.y1, across = Math.ceil(wide / FINE / TILE), down = Math.ceil(tall / FINE / TILE), W = across * TILE, H = down * TILE, [, pen] = newCanvas(W, H);
  pen.scale(1 / FINE, 1 / FINE); pen.translate(-TAPE.x1, -TAPE.y1);
  // The shell, a groove around its edge, and a screw in each corner
  rect(pen, TAPE.x1, TAPE.y1, W * FINE, H * FINE, '#302c38');
  pen.strokeStyle = '#48424f'; pen.lineWidth = 5; pen.strokeRect(TAPE.x1 + 22, TAPE.y1 + 22, wide - 44, tall - 44);
  pen.strokeStyle = '#1c1820'; pen.lineWidth = 4; pen.strokeRect(TAPE.x1 + 27, TAPE.y1 + 27, wide - 54, tall - 54);
  for (const x of [TAPE.x1 + 210, TAPE.x2 - 290]) { rect(pen, x, TAPE.y1 + 4, 80, 26, '#0c0810'); rect(pen, x + 6, TAPE.y1 + 10, 68, 17, '#584e58'); } // the little tabs you break off, so nobody records over it
  // The paper label: stripes across it, lines to write on, and what's written there
  const L = { x: X - 1062, y: 1368, w: 2124, h: 1160 };
  pen.save(); rounded(pen, L.x, L.y, L.w, L.h, 96, '#f0e4c8'); pen.clip();
  [['#f0b030', 0], ['#e87828', 1], ['#c83828', 2], ['#78302c', 3]].forEach(([color, n]) => rect(pen, L.x, Y - 116 + n * 58, L.w, 58, color));
  rect(pen, L.x, L.y + L.h - 52, L.w, 52, '#c83828');
  for (const y of [1500, 1562]) rect(pen, L.x + 60, y, L.w - 120, 3, '#a89878');
  pen.restore();
  write(pen, 'BEEF TAPE VOL. 1', X - 560, 1400, 84, '#283878'); write(pen, 'DIET BEEF', X - 190, 1524, 46, '#283878');
  rounded(pen, X - 1010, 1396, 96, 96, 16, '#c83828'); print(pen, 'A', X - 962, 1411, 9.5, '#f8f0e0');
  print(pen, '60 MIN', X + 905, 1400, 5, '#78302c'); print(pen, 'STEREO', X + 905, 1446, 5, '#78302c');
  print(pen, 'HIGH BIAS', X - 888, 2432, 5, '#78302c'); print(pen, '70% LEAN EQ', X + 860, 2432, 5, '#78302c');
  print(pen, 'DIET BEEF TYPE II COWSSETTE', X, 2487, 4.4, '#f8f0e0'); print(pen, 'NR', X - 64, 2350, 6, '#78302c');
  pen.strokeStyle = '#78302c'; pen.lineWidth = 5; for (const x of [X - 20, X + 44]) pen.strokeRect(x, 2350, 40, 40); write(pen, 'V', X + 50, 2338, 42, '#283878', 8);
  // The window, with the tape wound up behind it: nearly all of it still on the left
  pen.strokeStyle = '#181418'; pen.lineCap = 'round'; pen.lineWidth = 470; pen.beginPath(); pen.moveTo(...REELS[0]); pen.lineTo(...REELS[1]); pen.stroke();
  pen.strokeStyle = '#584e58'; pen.lineWidth = 446; pen.stroke();
  REELS.forEach(([x, y], n) => {
    const much = WOUND[n];
    disc(pen, x, y, much, '#3c2018'); for (let r = much - 3; r > HUB; r -= 7) ring(pen, x, y, r, 3, r % 3 < 1 ? '#6c4030' : '#54301f');
    pen.fillStyle = 'rgb(255 220 190 / 0.14)'; for (const a of [-0.9, 2.24]) { pen.beginPath(); pen.moveTo(x, y); pen.arc(x, y, much, a, a + 0.42); pen.fill(); } // light on the tape
  });
  pen.fillStyle = 'rgb(255 255 255 / 0.1)'; for (const x of [X - 620, X + 330]) { pen.beginPath(); pen.moveTo(x, Y + 223); pen.lineTo(x + 90, Y + 223); pen.lineTo(x + 340, Y - 223); pen.lineTo(x + 250, Y - 223); pen.fill(); } // and on the window
  // The road is tape too, pulled out and laid around the reels, with a curb along both edges
  const way = (off = 0, from = 0, to = course.lap, step = 8) => { pen.beginPath(); for (let d = from; d <= to; d += step) { const [x, y] = course.spot(d), [x2, y2] = course.spot(d + 1), l = Math.hypot(x2 - x, y2 - y); pen.lineTo(x - (y2 - y) / l * off, y + (x2 - x) / l * off); } };
  const dash = course.lap / 140;
  Object.assign(pen, { lineCap: 'butt', lineJoin: 'round' });
  way(); pen.closePath(); pen.lineWidth = HALF * 2 + 14; pen.strokeStyle = '#201418'; pen.stroke();
  pen.lineWidth = HALF * 2; pen.strokeStyle = '#f4ece0'; pen.stroke(); pen.setLineDash([dash, dash]); pen.strokeStyle = '#d03028'; pen.stroke(); pen.setLineDash([]);
  pen.lineWidth = HALF * 2 - 30; pen.strokeStyle = '#4c3028'; pen.stroke();
  for (const [off, wide, color] of [[-88, 10, '#58392f'], [-52, 20, '#543529'], [-14, 7, '#5f4034'], [22, 16, '#452a23'], [60, 9, '#5a3b30'], [94, 12, '#432921']]) { way(off); pen.closePath(); pen.lineWidth = wide; pen.strokeStyle = color; pen.stroke(); } // the shine along it
  // Arrows, so it's plain to see that you go straight across: right after the start line, and again on the other side
  const long = Math.sqrt(APART ** 2 - ROUND ** 2), arc = course.lap / 2 - long * 2;
  const arrow = (d, color) => { const [x, y] = course.spot(d), [x2, y2] = course.spot(d + 2), a = Math.atan2(y2 - y, x2 - x); pen.save(); pen.translate(x, y); pen.rotate(a); pen.fillStyle = color; pen.beginPath(); for (const [i, j] of [[26, 0], [-12, 46], [-34, 46], [4, 0], [-34, -46], [-12, -46]]) pen.lineTo(i, j); pen.fill(); pen.restore(); };
  for (const half of [0, 1]) { const o = half * course.lap / 2; for (const d of [20, 76, 132, long * 2 - 140, long * 2 - 92]) arrow(o + d, '#f4ece0'); for (const part of [0.2, 0.34, 0.66, 0.8]) arrow(o + long * 2 + arc * part, '#f0b030'); }
  // The start line: cowhide, framed in black
  { const [x, y] = course.spot(-40), [x2, y2] = course.spot(-38); pen.save(); pen.translate(x, y); pen.rotate(Math.atan2(y2 - y, x2 - x)); rect(pen, -17, -HALF + 2, 34, HALF * 2 - 4, '#282430'); rect(pen, -13, -HALF + 2, 26, HALF * 2 - 4, '#f8f0e8'); pen.beginPath(); pen.rect(-13, -HALF + 2, 26, HALF * 2 - 4); pen.clip(); for (let k = 0; k < 13; k++) { pen.fillStyle = '#282430'; pen.beginPath(); pen.ellipse(Math.sin(k * 2.6) * 11, -HALF + 12 + k * 20, 9, 7 + k % 3 * 3, k, 0, TAU); pen.fill(); } pen.restore(); }
  for (const x of [TAPE.x1 + 58, TAPE.x2 - 58]) for (const y of [TAPE.y1 + 58, TAPE.y2 - 58]) { disc(pen, x, y, 31, '#141018'); disc(pen, x, y, 26, '#98a0ac'); disc(pen, x - 3, y - 3, 20, '#c8d0d8'); rect(pen, x - 18, y - 4, 36, 8, '#404450'); rect(pen, x - 4, y - 18, 8, 36, '#404450'); }
  const data = shrinkColors(pen.getImageData(0, 0, W, H).data), tiles = [];
  // (a little grain in the paper and the plastic, so they aren't perfectly flat up close)
  for (let y = 0, k = 0; y < H; y++) for (let x = 0; x < W; x++, k++) { let v = Math.imul(x, 374761393) ^ Math.imul(y, 668265263); v = Math.imul(v ^ v >>> 13, 1274126177); v = (v ^ v >>> 16) >>> 24 & 255; if (v > 236) { const c = data[k], r = c & 255, g = c >>> 8 & 255, b = c >>> 16 & 255; data[k] = ((Math.max(0, b - 8) << 16 | Math.max(0, g - 8) << 8 | Math.max(0, r - 8)) | 0xff000000) >>> 0; } }
  for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) tiles.push({ i, j, art: skin(TILE, TILE, (x, y) => data[(j * TILE + y) * W + i * TILE + x]) });
  return tiles;
};

// ---- Everything else ----
const CHANNELS = [['KICK', 'k'], ['SNARE', 'g'], ['HAT', 'h'], ['PERC', 'perc'], ['BASS', 'bass'], ['REESE', 'reese'], ['KEYS', 'keys'], ['STAB', 'lead'], ['SEQ', 'seq'], ['VOX', 'chop'], ['PAD', 'pad'], ['SYNTH', 'synth']];
const WHITE = [0, 2, 4, 5, 7, 9, 11], FIRST = 48, OCTAVES = 4; // the synths' keys: the lowest C they have, and how many octaves
const spin = (many, size, turn, draw) => Array.from({ length: many }, (_, n) => paint(size, size, (pen) => { pen.translate(size / 2, size / 2); pen.rotate(n / many * turn); draw(pen, size / 2); })); // pictures of something going around
const paintAll = () => {
  const art = {}, knob = (pen, x, y, r, color, a = -0.8) => { disc(pen, x, y + 1, r + 2, '#101018'); disc(pen, x, y, r, color); pen.strokeStyle = '#f8f8f8'; pen.lineWidth = Math.max(1.5, r * 0.3); pen.beginPath(); pen.moveTo(x, y); pen.lineTo(x + Math.sin(a) * r, y - Math.cos(a) * r); pen.stroke(); };
  art.side = paint(256, 64, (pen) => { rect(pen, 0, 0, 256, 64, '#302c38'); rect(pen, 0, 0, 256, 3, '#504a58'); rect(pen, 0, 30, 256, 2, '#141018'); rect(pen, 0, 32, 256, 1, '#484250'); for (let x = 20; x < 256; x += 64) rect(pen, x, 8, 24, 14, '#282430'); });
  art.foot = paint(1024, 256, (pen) => { rect(pen, 0, 0, 1024, 256, '#383440'); rect(pen, 0, 0, 1024, 5, '#5c5664'); for (const x of [180, 844]) { disc(pen, x, 140, 46, '#1c1820'); disc(pen, x, 143, 40, '#08060c'); } for (const x of [350, 674]) { rounded(pen, x - 36, 104, 72, 72, 16, '#1c1820'); rounded(pen, x - 30, 112, 60, 60, 12, '#08060c'); } disc(pen, 512, 130, 27, '#141018'); disc(pen, 512, 130, 23, '#a8b0bc'); rect(pen, 496, 127, 32, 7, '#404450'); rect(pen, 508, 114, 7, 32, '#404450'); });
  // The reels' hubs: a white ring with six teeth
  art.hub = spin(10, 128, TAU / 6, (pen, r) => { disc(pen, 0, 0, r, '#c8c4bc'); disc(pen, 0, 0, r - 3, '#f4f0e8'); ring(pen, 0, 0, r * 0.76, 2, '#c8c4bc'); for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; disc(pen, Math.cos(a) * r * 0.79, Math.sin(a) * r * 0.79, 4, '#a8a49c'); } disc(pen, 0, 0, r * 0.56, '#141018'); for (let k = 0; k < 6; k++) { pen.save(); pen.rotate(k / 6 * TAU); rect(pen, r * 0.33, -5, r * 0.27, 10, '#f4f0e8'); pen.restore(); } });
  art.white = paint(32, 32, (pen) => { rect(pen, 0, 0, 32, 32, '#d8d4cc'); rect(pen, 0, 0, 32, 6, '#f8f4ec'); rect(pen, 14, 0, 4, 32, '#a8a49c'); });
  art.wound = paint(32, 32, (pen) => { for (let y = 0; y < 32; y += 4) { rect(pen, 0, y, 32, 4, '#6c4030'); rect(pen, 0, y + 2, 32, 2, '#3c2018'); } rect(pen, 0, 0, 32, 3, '#a87050'); });
  art.pack = paint(128, 128, (pen) => { disc(pen, 64, 64, 64, '#3c2018'); for (let r = 62; r > 20; r -= 3) ring(pen, 64, 64, r, 1.5, r % 2 ? '#7c4c38' : '#5c3424'); pen.fillStyle = 'rgb(255 220 190 / 0.2)'; for (const a of [-0.9, 2.24]) { pen.beginPath(); pen.moveTo(64, 64); pen.arc(64, 64, 64, a, a + 0.42); pen.fill(); } });
  // The tape machine's big reels: three holes, with the tape behind them
  art.reel = spin(16, 128, TAU / 3, (pen, r) => { disc(pen, 0, 0, r, '#e0e4ec'); disc(pen, 0, 0, r - 2, '#a8b0bc'); disc(pen, 0, 0, r - 4, '#c8d0d8'); pen.fillStyle = '#4c2c20'; for (let k = 0; k < 3; k++) { const a = k / 3 * TAU; pen.beginPath(); pen.arc(0, 0, r * 0.86, a + 0.2, a + 1.55); pen.arc(0, 0, r * 0.4, a + 1.4, a + 0.35, true); pen.fill(); } disc(pen, 0, 0, r * 0.25, '#404450'); disc(pen, 0, 0, r * 0.12, '#d83028'); });
  art.desk = paint(256, 256, (pen) => { for (let y = 0; y < 256; y++) { const v = Math.sin(y * 0.21) + Math.sin(y * 0.083 + 1.7) * 1.4; rect(pen, 0, y, 256, 1, v > 1.1 ? '#885838' : v < -1.2 ? '#60381f' : '#744830'); } for (let k = 0; k < 40; k++) rect(pen, k * 97 % 256, k * 53 % 256, 30, 1, '#543018'); rect(pen, 0, 0, 2, 256, '#543018'); });
  // Walls: foam wedges, wooden slats; and the ceiling with its little lights
  art.foam = paint(128, 128, (pen) => { for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) for (let k = 0; k < 4; k++) { const color = ['#5c4c6c', '#403450', '#302840', '#241c30']; if ((i + j) % 2) { rect(pen, i * 64 + k * 16, j * 64, 6, 64, color[0]); rect(pen, i * 64 + k * 16 + 6, j * 64, 10, 64, color[2]); } else { rect(pen, i * 64, j * 64 + k * 16, 64, 6, color[0]); rect(pen, i * 64, j * 64 + k * 16 + 6, 64, 10, color[2]); } } for (const v of [0, 64]) { rect(pen, v, 0, 2, 128, '#181020'); rect(pen, 0, v, 128, 2, '#181020'); } });
  art.slats = paint(128, 64, (pen) => { rect(pen, 0, 0, 128, 64, '#241410'); for (let k = 0; k < 8; k++) { rect(pen, k * 16, 0, 11, 64, k % 3 ? '#a86c40' : '#b87c4c'); rect(pen, k * 16, 0, 2, 64, '#d09c68'); } });
  art.ceiling = paint(128, 128, (pen) => { rect(pen, 0, 0, 128, 128, '#282034'); rect(pen, 0, 0, 128, 2, '#18101f'); rect(pen, 0, 0, 2, 128, '#18101f'); disc(pen, 64, 64, 15, '#806040'); disc(pen, 64, 64, 11, '#f8d890'); disc(pen, 64, 64, 7, '#fff8e0'); });
  art.sign = paint(256, 64, (pen) => { rect(pen, 0, 0, 256, 64, '#181018'); pen.strokeStyle = '#f84838'; pen.lineWidth = 4; pen.strokeRect(5, 5, 246, 54); print(pen, 'RECORDING', 128, 18, 4, '#ff6050'); });
  // The mixing desk: a strip for each channel, with its knobs, buttons and fader
  art.mixer = paint(1024, 512, (pen) => {
    rect(pen, 0, 0, 1024, 512, '#3c4454');
    for (let n = 0; n < 24; n++) {
      const x = n * 1024 / 24, m = x + 21; rect(pen, x, 0, 2, 512, '#282c3a'); rect(pen, x + 2, 0, 1, 512, '#566074');
      ['#d83028', '#d83028', '#f0b030', '#f0b030', '#38a048', '#38a048', '#3c78d8', '#3c78d8', '#e8e4dc'].forEach((color, k) => knob(pen, m, 24 + k * 25, 8, color, Math.sin(n * 7 + k * 3) * 2));
      for (const k of [0, 1]) rounded(pen, m - 14 + k * 15, 240, 12, 10, 2, (n * 5 + k) % 3 ? '#9098a8' : k ? '#f84838' : '#f8d838');
      if (n % 2 === 0) { rect(pen, x + 3, 262, 79, 20, '#f0e8d0'); print(pen, CHANNELS[n / 2][0], x + 42, 268, CHANNELS[n / 2][0].length > 6 ? 1.6 : 2, '#283878'); }
      rect(pen, m - 3, 296, 6, 196, '#141820'); for (let k = 0; k < 10; k++) rect(pen, m - 15, 300 + k * 21, 9, 2, '#a8b0c0');
    }
  });
  art.bridge = paint(64, 64, (pen) => { rect(pen, 0, 0, 64, 64, '#2c3240'); rect(pen, 0, 0, 64, 3, '#566074'); });
  art.wood = paint(64, 64, (pen) => { for (let y = 0; y < 64; y++) rect(pen, 0, y, 64, 1, Math.sin(y * 0.5) > 0.3 ? '#a06038' : '#8c5030'); });
  art.panel = paint(256, 256, (pen) => { // the front of the tape machine, under its reels
    rect(pen, 0, 0, 256, 256, '#c0c8d0'); pen.strokeStyle = '#788090'; pen.lineWidth = 3; pen.strokeRect(3, 3, 250, 250);
    rounded(pen, 88, 138, 80, 30, 4, '#505868'); for (const x of [100, 122, 144]) { rect(pen, x, 143, 13, 20, '#e0e4ec'); rect(pen, x + 5, 143, 3, 20, '#404450'); } disc(pen, 48, 152, 9, '#788090'); disc(pen, 208, 152, 9, '#788090'); disc(pen, 48, 152, 5, '#e0e4ec'); disc(pen, 208, 152, 5, '#e0e4ec');
    pen.strokeStyle = '#4c2c20'; pen.lineWidth = 3; pen.beginPath(); pen.moveTo(16, 90); pen.lineTo(42, 158); pen.lineTo(100, 172); pen.lineTo(156, 172); pen.lineTo(214, 158); pen.lineTo(240, 90); pen.stroke();
    print(pen, 'STEWDER', 216, 234, 1.6, '#404450');
    ['#404450', '#404450', '#38a048', '#404450', '#d83028'].forEach((color, k) => { rounded(pen, 84 + k * 18, 228, 15, 17, 2, '#788090'); rounded(pen, 85 + k * 18, 228, 13, 14, 2, color); });
  });
  art.rack = paint(256, 256, (pen) => {
    rect(pen, 0, 0, 256, 256, '#201c28'); for (const x of [0, 246]) { rect(pen, x, 0, 10, 256, '#505868'); for (let y = 6; y < 256; y += 16) rect(pen, x + 3, y, 4, 6, '#101018'); }
    const unit = (y, h, color, words, light = '#f8f8f8') => { rect(pen, 10, y, 236, h, '#101018'); rect(pen, 11, y + 1, 234, h - 3, color); rect(pen, 11, y + 1, 234, 1, '#f8f8f8'); if (words) print(pen, words, 20 + words.length * 4.2, y + 6, 1.4, light); };
    unit(0, 80, '#14141c'); unit(82, 42, '#3050a0', 'MOO-76'); for (let k = 0; k < 6; k++) knob(pen, 36 + k * 21, 108, 7, '#181820', k - 2); unit(126, 34, '#a83c30', 'PASTURE-IZER'); for (let k = 0; k < 9; k++) knob(pen, 104 + k * 15, 144, 5, '#f0e8d8', Math.sin(k * 4) * 2); unit(162, 50, '#b8bcc4', '', '#202028');
    for (let j = 0; j < 2; j++) for (let k = 0; k < 20; k++) { disc(pen, 22 + k * 11.2, 176 + j * 20, 4, '#484c58'); disc(pen, 22 + k * 11.2, 176 + j * 20, 2, '#08060c'); } // the patch bay
    ['#d83028', '#f0b030', '#38a048', '#3c78d8', '#e878a8'].forEach((color, k) => { const a = 22 + (k * 3 + 1) * 11.2, b = 22 + (k * 2 + 10) * 11.2; pen.strokeStyle = color; pen.lineWidth = 3; pen.beginPath(); pen.moveTo(a, 176); pen.bezierCurveTo(a, 236 + k * 3, b, 236 + k * 3, b, 196); pen.stroke(); });
    unit(224, 30, '#282c38', 'SIRLOIN SPACE ECHO', '#58f0a8');
  });
  art.gold = ['BEEF TAPE', 'BEER', 'BIGMONO'].map((words, n) => paint(128, 128, (pen) => { rect(pen, 0, 0, 128, 128, '#5c3820'); rect(pen, 5, 5, 118, 118, '#201820'); disc(pen, 64, 53, 42, '#a87818'); disc(pen, 64, 53, 40, '#f0c038'); for (let r = 36; r > 15; r -= 4) ring(pen, 64, 53, r, 1, '#c89020'); pen.fillStyle = 'rgb(255 250 210 / 0.5)'; for (const a of [-1, 2.14]) { pen.beginPath(); pen.moveTo(64, 53); pen.arc(64, 53, 40, a, a + 0.4); pen.fill(); } disc(pen, 64, 53, 13, ['#c83828', '#e88828', '#2c8858'][n]); disc(pen, 64, 53, 2, '#201820'); rect(pen, 24, 102, 80, 15, '#e8c868'); print(pen, words, 64, 106, 1.2, '#402810'); }));
  art.mug = paint(256, 128, (pen) => { rect(pen, 0, 0, 256, 128, '#f4f0e8'); pen.fillStyle = '#282430'; for (const [x, y, a, b] of [[20, 40, 22, 17], [66, 96, 26, 18], [110, 30, 18, 24], [150, 100, 20, 15], [200, 44, 26, 20], [236, 104, 16, 14]]) { pen.beginPath(); pen.ellipse(x, y, a, b, x, 0, TAU); pen.fill(); } rect(pen, 0, 0, 256, 5, '#d8d4cc'); });
  // Three of Diet Beef's records, in their sleeves. (Just a color until the pictures are here)
  art.albums = ['#3868d8', '#58b0f8', '#a848b0'].map((color) => screen(256, 256, (pen) => rect(pen, 0, 0, 256, 256, color)));
  { const covers = new Image(); covers.src = new URL('./albums.webp?v=131', import.meta.url);
    covers.onload = () => art.albums.forEach((album, n) => { const [, pen] = newCanvas(256, 256); pen.drawImage(covers, n * -256, 0); album.still.set(shrinkColors(pen.getImageData(0, 0, 256, 256).data)); album.clear(); album.done(); }); }
  art.vinyl = ['#c83828', '#f0a030', '#38a8b8'].map((label) => paint(128, 128, (pen) => { rect(pen, 0, 0, 128, 128, '#16141c'); for (let r = 61; r > 22; r -= 3) ring(pen, 64, 64, r, 1, '#302c3a'); pen.fillStyle = 'rgb(200 210 240 / 0.28)'; for (const a of [-0.9, 2.24]) { pen.beginPath(); pen.moveTo(64, 64); pen.arc(64, 64, 62, a, a + 0.36); pen.fill(); } disc(pen, 64, 64, 21, label); disc(pen, 64, 64, 3, '#16141c'); }));
  art.card = paint(16, 16, (pen) => rect(pen, 0, 0, 16, 16, '#e8e4dc'));

  // ---- The ones that move with the music ----
  const needle = (pen, x, y, w, h) => { // the face of a VU meter
    rounded(pen, x, y, w, h, 5, '#101018'); rounded(pen, x + 4, y + 4, w - 8, h - 8, 3, '#f8dc98'); const cx = x + w / 2, cy = y + h * 1.02, r = h * 0.72;
    pen.lineWidth = 3; pen.strokeStyle = '#302020'; pen.beginPath(); pen.arc(cx, cy, r, -Math.PI * 0.8, -Math.PI * 0.38); pen.stroke(); pen.strokeStyle = '#d82820'; pen.lineWidth = 6; pen.beginPath(); pen.arc(cx, cy, r, -Math.PI * 0.38, -Math.PI * 0.2); pen.stroke();
    for (let k = 0; k <= 8; k++) { const a = -Math.PI * (0.8 - k * 0.075); pen.strokeStyle = k > 5 ? '#d82820' : '#302020'; pen.lineWidth = 2; pen.beginPath(); pen.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); pen.lineTo(cx + Math.cos(a) * r * 1.13, cy + Math.sin(a) * r * 1.13); pen.stroke(); } print(pen, 'VU', cx, y + h * 0.66, 2, '#302020');
  };
  art.vu = screen(1024, 128, (pen) => { rect(pen, 0, 0, 1024, 128, '#2c3240'); for (let k = 0; k < 5; k++) { needle(pen, 12 + k * 202, 6, 192, 104); print(pen, ['DRUMS', 'BASS', 'MASTER', 'KEYS', 'TUNE'][k], 108 + k * 202, 114, 1.6, '#c8d0d8'); } });
  art.ladders = screen(512, 64, (pen) => { rect(pen, 0, 0, 512, 64, '#181c28'); CHANNELS.forEach((_, n) => rect(pen, n * 42.66 + 7, 3, 28, 58, '#08080c')); });
  art.pair = screen(256, 64, (pen) => { rect(pen, 0, 0, 256, 64, '#c0c8d0'); needle(pen, 18, 2, 104, 60); needle(pen, 134, 2, 104, 60); });
  art.bars = screen(256, 64, (pen) => { rect(pen, 0, 0, 256, 64, '#101018'); rect(pen, 3, 3, 250, 58, '#04100c'); });
  art.wall = screen(256, 64, (pen) => { rect(pen, 0, 0, 256, 64, '#1c1428'); for (let x = 0; x < 256; x += 8) for (let y = 0; y < 64; y += 6) rect(pen, x + 1, y + 1, 6, 4, '#2c2038'); });
  art.steps = screen(256, 64, (pen) => { rect(pen, 0, 0, 256, 64, '#e0d8c8'); rect(pen, 0, 0, 256, 15, '#282430'); print(pen, 'MOO-808', 36, 4, 1.4, '#f88838'); print(pen, 'RHYTHM COMPOSTER', 190, 5, 1, '#f0e8d8'); for (let k = 0; k < 9; k++) knob(pen, 22 + k * 26.5, 28, 6, k % 3 ? '#404048' : '#e87828', Math.sin(k * 5) * 2); });
  // (two synths: the keys along the bottom, and the panel above them)
  const synth = (body, draw) => screen(512, 128, (pen) => { rect(pen, 0, 0, 512, 128, body); draw(pen); rect(pen, 8, 62, 496, 66, '#101018'); for (let k = 0; k < OCTAVES * 7; k++) rect(pen, 11 + k * 17.57, 64, 16, 62, '#f4f0e8'); });
  art.mini = synth('#282430', (pen) => { rect(pen, 0, 0, 8, 128, '#a06038'); rect(pen, 504, 0, 8, 128, '#a06038'); print(pen, 'MINIMOO', 58, 6, 2, '#f0e8d8'); for (let k = 0; k < 20; k++) knob(pen, 130 + (k % 10) * 26, 16 + (k > 9 ? 28 : 0), 8, '#787c88', Math.sin(k * 9) * 2.2); for (let k = 0; k < 4; k++) rect(pen, 24 + k * 20, 34, 12, 18, ['#e87828', '#3c78d8', '#f0e8d8', '#e87828'][k]); });
  art.poly = synth('#383c4c', (pen) => { rect(pen, 0, 0, 512, 5, '#c83828'); rect(pen, 0, 5, 512, 4, '#3c78d8'); print(pen, 'BEEF-106', 62, 16, 2, '#f8f8f8'); for (let k = 0; k < 14; k++) { rect(pen, 132 + k * 16, 14, 3, 38, '#101018'); rect(pen, 128 + k * 16, 18 + Math.abs(Math.sin(k * 3)) * 24, 11, 6, '#e0e4ec'); } for (let k = 0; k < 6; k++) rect(pen, 20 + k * 14, 40, 10, 12, k % 3 ? '#e0e4ec' : '#f0b030'); rect(pen, 372, 12, 118, 42, '#04100c'); });
  // The computer: the song going by, a strip for each channel, and a meter that only knows mono
  art.daw = screen(512, 256, (pen) => { rect(pen, 0, 0, 512, 256, '#202430'); rect(pen, 0, 0, 512, 18, '#383c4c'); print(pen, 'BEEF TAPE VOL. 1', 76, 5, 1.3, '#f0e8d8'); CHANNELS.forEach(([name], n) => { rect(pen, 4, 22 + n * 19, 62, 17, '#343a4a'); print(pen, name, 35, 27 + n * 19, 1.2, '#c8d0d8'); rect(pen, 69, 22 + n * 19, 295, 17, '#181c26'); }); rect(pen, 372, 24, 132, 132, '#383c48'); disc(pen, 438, 90, 62, '#101018'); disc(pen, 438, 90, 55, '#0c2818'); for (const k of [-36, -18, 0, 18, 36]) { rect(pen, 438 + k, 48, 1, 84, '#1c5030'); rect(pen, 396, 90 + k, 84, 1, '#1c5030'); } print(pen, 'BIGMONO', 438, 162, 1.6, '#c8d0d8'); });
  return art;
};

const buildStudio = (t) => {
  const art = paintAll(), w = builder(), solid = (list) => w.shape(list);
  // A flat picture between four corners (top left, top right, bottom right, bottom left, as you look at it), in pieces
  const face = (a, b, c, d, picture, { u = [0, picture.w - 0.02], v = [0, picture.h - 0.02], cut = 700, ...more } = {}) => {
    const size = (p, q) => Math.hypot(...p.map((n, k) => n - q[k])), I = Math.max(1, Math.ceil(size(a, b) / cut)), J = Math.max(1, Math.ceil(size(a, d) / cut));
    const at = (i, j) => a.map((_, k) => lerp(lerp(a[k], b[k], i), lerp(d[k], c[k], i), j)), on = (i, j) => [lerp(u[0], u[1], i), lerp(v[0], v[1], j)];
    for (let j = 0; j < J; j++) for (let i = 0; i < I; i++) { const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([m, n]) => [m / I, n / J]); w.quad(...q.map((p) => at(...p)), picture, q.map((p) => on(...p)), more); }
  };
  // Somewhere in the studio, as you see it from the cassette: away = farther from you, side = to the right
  const place = (x, y, yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw); return (away, side, z) => [x + c * away - s * side, y + s * away + c * side, z]; };
  const upright = (on, away, s1, s2, z1, z2, picture, more) => face(on(away, s1, z2), on(away, s2, z2), on(away, s2, z1), on(away, s1, z1), picture, more);
  const N = -Math.PI / 2, E = 0, S = Math.PI / 2, WEST = Math.PI;
  const box = (on, yaw, away, side, z1, z2, deep, wide, color) => solid([block(on(away + deep / 2, side, (z1 + z2) / 2), [deep / 2, wide / 2, (z2 - z1) / 2], skinOf(color), yaw)]);

  // ---- The cassette ----
  for (const { i, j, art: tile } of paintCassette()) {
    const x = TAPE.x1 + i * TILE * FINE, y = TAPE.y1 + j * TILE * FINE, a = Math.min(TAPE.x2, x + TILE * FINE), b = Math.min(TAPE.y2, y + TILE * FINE);
    face([x, y, 0], [a, y, 0], [a, b, 0], [x, b, 0], tile, { u: [0, (a - x) / FINE - 0.02], v: [0, (b - y) / FINE - 0.02], cut: 300 });
  }
  const { x1, x2, y1, y2 } = TAPE;
  for (const [a, b] of [[[x2, y1], [x1, y1]], [[x2, y2], [x2, y1]], [[x1, y2], [x2, y2]], [[x1, y1], [x1, y2]]]) for (let k = 0; k < 4; k++) { const p = a.map((v, n) => lerp(v, b[n], k / 4)), q = a.map((v, n) => lerp(v, b[n], (k + 1) / 4)); w.wall(p, q, DESK, 0, art.side, { wide: 255.9, high: 63.9 }); }
  for (const [x, y, a, b] of [[X, y1 + 5, 1150, 5], [X, y2 - 5, 1150, 5], [x1 + 5, 2050, 5, 725], [x2 - 5, 2050, 5, 725]]) solid([block([x, y, 4], [a, b, 6], skinOf('#484250'))]); // a low rim, so nobody drives off
  { const { y, top, low, high } = FOOT, a = [X - top, y], b = [X + top, y], c = [X + low, y2 - 10], d = [X - low, y2 - 10];
    face([...a, high], [...b, high], [...c, high], [...d, high], art.foot, { cut: 420 });
    for (const [p, q] of [[b, a], [c, b], [a, d]]) w.wall(p, q, 0, high, art.bridge, { wide: 63.9, high: 30 });
    t.pens.push([X - (top + low) / 2, y, X + (top + low) / 2, y2]); }
  // The two reels: the tape wound up on each, and a white hub with teeth standing out of it
  REELS.forEach(([x, y], n) => {
    const spot = (a, r, z) => [x + Math.cos(a) * r, y + Math.sin(a) * r, z], much = WOUND[n];
    for (let k = 0; k < 32; k++) {
      const a = k / 32 * TAU, b = (k + 1) / 32 * TAU, round = (r, z1, z2, side, top, out) => { const uv = (v, q) => [64 + Math.cos(v) * q / r * 63.5, 64 + Math.sin(v) * q / r * 63.5]; w.wall(spot(b, r, 0).slice(0, 2), spot(a, r, 0).slice(0, 2), z1, z2, side, { wide: 32, high: 31.9 }); if (out) w.quad(spot(a, out, z2), spot(a, r, z2), spot(b, r, z2), spot(b, out, z2), top, [uv(a, out), uv(a, r), uv(b, r), uv(b, out)]); else w.quad([x, y, z2], spot(a, r, z2), spot(b, r, z2), [x, y, z2], top, [[64, 64], uv(a, r), uv(b, r), [64, 64]]); };
      round(much, 0, PACK, art.wound, art.pack, HUB); round(HUB, PACK, PACK + 13, art.white, art.hub[0]);
    }
    t.solids.push({ x, y, r: much });
  });
  // Ribs along both ends, to hold it by, and a screw in each corner
  for (const m of [-1, 1]) for (let y = y1 + 150; y < y2 - 140; y += 62) solid([block([X + m * (1150 - 48), y, 5], [30, 13, 8], skinOf('#5c5664'))]);
  for (const x of [x1 + 58, x2 - 58]) for (const y of [y1 + 58, y2 - 58]) { solid([tube([x, y, 0], [x, y, 10], 30, skinOf('#98a0ac')), block([x, y, 10], [20, 4, 2], skinOf('#282430'), 0.6), block([x, y, 10], [4, 20, 2], skinOf('#282430'), 0.6)]); }
  // A filled-in circle of item boxes where the road crosses
  for (const n of [0, 1, 2]) for (let k = 0; k < Math.max(1, n * 6); k++) { const a = Math.PI / 12 + k / (n * 6 || 1) * TAU; t.boxes.push({ x: X + Math.cos(a) * n * 64, y: Y + Math.sin(a) * n * 64, gone: 0, low: false, z: 0 }); }
  for (let k = 0; k < SKY.many; k++) t.boxes.push({ x: X, y: Y, gone: 1e9, low: false, z: 0, sky: k }); // (and the ones that fall from the sky)
  // The start: a banner between two pencils' worth of posts
  { const a = t.beside(0, -HALF - 12), b = t.beside(0, HALF + 12), banner = paint(256, 32, (pen) => { for (let k = 0; k < 64; k++) rect(pen, (k % 32) * 16, (k >> 5) * 16, 16, 16, (k + (k >> 5)) % 2 ? '#f8f0e8' : '#282430'); rect(pen, 46, 0, 164, 32, '#282430'); rect(pen, 49, 3, 158, 26, '#c83828'); print(pen, 'BEEF TAPE', 128, 9, 2, '#f8f0e0'); });
    w.wall([a.x, a.y], [b.x, b.y], 112, 148, banner, { wide: 255.9, high: 31.9 }); w.wall([b.x, b.y], [a.x, a.y], 112, 148, banner, { wide: 255.9, high: 31.9 });
    for (const p of [a, b]) { solid([tube([p.x, p.y, 0], [p.x, p.y, 152], 5, skinOf('#f0b030')), ball([p.x, p.y, 154], [7, 7, 7], skinOf('#d03028'))]); t.solids.push({ x: p.x, y: p.y, r: 5 }); } }

  // ---- The desk and the room ----
  const ROOM = { x: 5600, y: 4900, low: -1500, high: 2700 };
  for (let y = -3200; y < 3200; y += 800) for (let x = -3600; x < 3600; x += 900) { const c = [[x, y], [x + 900, y], [x + 900, y + 800], [x, y + 800]]; w.quad(...c.map(([a, b]) => [X + a, 2050 + b, DESK]), art.desk, c.map(([a, b]) => [a * 0.4, b * 0.4])); }
  for (let y = -ROOM.y; y < ROOM.y; y += 1400) for (let x = -ROOM.x; x < ROOM.x; x += 1400) { const a = Math.min(ROOM.x, x + 1400), b = Math.min(ROOM.y, y + 1400), c = [[x, y], [a, y], [a, b], [x, b]]; w.quad(...c.map(([i, j]) => [X + i, 2050 + j, ROOM.low]), art.desk, c.map(([i, j]) => [i * 0.25, j * 0.25]), { light: 4 }); w.quad(...c.map(([i, j]) => [X + i, 2050 + j, ROOM.high]).reverse(), art.ceiling, c.map(([i, j]) => [i * 0.16, j * 0.16]).reverse()); }
  for (const [yaw, far, half] of [[N, ROOM.y, ROOM.x], [S, ROOM.y, ROOM.x], [E, ROOM.x, ROOM.y], [WEST, ROOM.x, ROOM.y]]) {
    const on = place(X, 2050, yaw), n = Math.round(half / 700), each = half * 2 / n; // bays of foam and wood, taking turns
    for (let k = 0; k < n; k++) { const s = -half + k * each, wood = (k + n) % 2; upright(on, far, s, s + each, ROOM.low, ROOM.high, wood ? art.slats : art.foam, { u: [0, each * (wood ? 0.14 : 0.16)], v: [0, 4200 * 0.16], cut: 1100, light: wood ? 6 : 7 }); }
  }

  // ---- North: the mixing desk, with its meters, and a wall of lights behind it ----
  { const on = place(X, 2050, N), wide = 1900, front = [1480, DESK + 130], back = [2480, 330];
    face(on(back[0], -wide, back[1]), on(back[0], wide, back[1]), on(front[0], wide, front[1]), on(front[0], -wide, front[1]), art.mixer, { cut: 640 });
    upright(on, front[0], -wide, wide, DESK, front[1], art.wood, { u: [0, 600], v: [0, 20] });
    for (const m of [-1, 1]) solid([block(on(2000, m * (wide + 50), 90), [560, 50, 370], skinOf('#8c5030'), N)]);
    upright(on, 2480, -wide, wide, 330, 560, art.ladders.art); upright(on, 2470, -wide, wide, 560, 1030, art.vu.art);
    box(on, N, 2490, 0, 200, 1050, 300, wide * 2 + 60, '#343a4a');
    upright(on, ROOM.y - 30, -3000, 3000, 1120, 2420, art.wall.art);
    upright(on, 2700, -520, 520, 1180, 1440, art.sign); box(on, N, 2712, 0, 1165, 1455, 60, 1070, '#282430'); solid([-400, 400].map((m) => tube(on(2740, m, 1455), on(2740, m, ROOM.high), 10, skinOf('#484c58'))));
    t.faders = CHANNELS.map((c, n) => (level) => { const v = 0.06 + level * 0.3, p = lerp(front[0], back[0], v), z = lerp(front[1], back[1], v); return on(p, (-1 + (n * 2 + 0.5) / 12) * wide, z + 14); }); }

  // ---- East: two synths on a stand ----
  { const on = place(X, 2050, E);
    const keys = (picture, half, a1, z1, a2, z2, color, thick) => { face(on(a2, -half, z2), on(a2, half, z2), on(a1, half, z1), on(a1, -half, z1), picture.art, { cut: 600 }); upright(on, a1, -half, half, z1 - thick, z1, art.bridge, { u: [0, 200], v: [0, 20] }); for (const m of [-1, 1]) w.quad(...(m < 0 ? [on(a1, -half, z1), on(a1, -half, z1 - thick), on(a2, -half, z2 - thick), on(a2, -half, z2)].reverse() : [on(a1, half, z1), on(a1, half, z1 - thick), on(a2, half, z2 - thick), on(a2, half, z2)]), color, [[0, 0], [0, 40], [63, 40], [63, 0]], { two: true }); upright(on, a2, half, -half, z2 - thick, z2, art.bridge, { u: [0, 200] }); };
    keys(art.mini, 1250, 1650, -60, 2230, 260, art.wood, 120); keys(art.poly, 1400, 2300, 330, 2860, 760, art.bridge, 110);
    for (const m of [-1, 1]) solid([tube(on(1750, m * 1100, DESK), on(2700, m * 1100, 620), 34, skinOf('#282430')), tube(on(2750, m * 1100, DESK), on(1950, m * 1100, 40), 34, skinOf('#282430')), tube(on(2750, m * 1100, DESK), on(2750, m * 1100, 640), 30, skinOf('#484c58'))]);
    art.gold.forEach((picture, n) => upright(on, ROOM.x - 30, -1500 + n * 1100 - 380, -1500 + n * 1100 + 380, 1250, 2010, picture)); }

  // ---- South: the tape machine, and a rack full of boxes ----
  { const on = place(X, 2050, S), m = -820, half = 700, top = 1080; t.tapeMachine = on;
    upright(on, 1750, m - half, m + half, DESK, top, art.panel, { cut: 860 }); box(on, S, 1755, m, DESK, top, 420, half * 2, '#a86c40');
    for (const side of [-1, 1]) { // (the reels are flat rounds, just off its front)
      const c = [m + side * 338, 720], r = 312, spot = (a, q) => on(1725, c[0] + Math.cos(a) * q, c[1] - Math.sin(a) * q);
      for (let k = 0; k < 24; k++) { const a = k / 24 * TAU, b = (k + 1) / 24 * TAU, uv = (v) => [64 + Math.cos(v) * 63.5, 64 + Math.sin(v) * 63.5]; w.quad(spot(0, 0), spot(a, r), spot(b, r), spot(0, 0), art.reel[0], [[64, 64], uv(a), uv(b), [64, 64]]); }
    }
    upright(on, 1738, m - 430, m + 430, -60, 155, art.pair.art);
    const r = 1100, wide = 640; upright(on, 1700, r - wide, r + wide, DESK, 1180, art.rack); box(on, S, 1705, r, DESK, 1220, 500, wide * 2 + 60, '#5c3820');
    upright(on, 1690, r - wide + 60, r + wide - 60, 740, 1150, art.bars.art); }

  // ---- West: the computer between two speakers ----
  { const on = place(X, 2050, WEST);
    upright(on, 2000, -760, 760, 130, 890, art.daw.art); box(on, WEST, 2006, 0, 95, 925, 60, 1590, '#181820'); solid([block(on(2060, 0, -60), [40, 110, 170], skinOf('#c0c8d0'), WEST), block(on(2040, 0, DESK + 12), [200, 330, 12], skinOf('#c0c8d0'), WEST)]);
    t.cones = [];
    for (const m of [-1, 1]) { const s = m * 1290; box(on, WEST, 1900, s, -40, 1130, 560, 740, '#202028'); box(on, WEST, 1960, s, DESK, -40, 440, 560, '#484c58'); solid([tube(on(1885, s, 900), on(1905, s, 900), 110, skinOf('#484c58')), ball(on(1880, s, 900), [60, 60, 30], skinOf('#181820'), WEST, 0), tube(on(1888, s, 380), on(1905, s, 380), 290, skinOf('#484c58'))]); t.cones.push((out) => [on(1880 - out, s, 380), on(1900, s, 380), on(1872 - out, s, 380)]); } }

  // ---- In the corners ----
  const steel = skinOf('#b8c0cc'), dark = skinOf('#282430');
  // A drum machine, a big microphone on its stand, and a mug
  { const on = place(X - 620, 2050 - 820, N); face(on(520, -620, 290), on(520, 620, 290), on(190, 620, -30), on(190, -620, -30), art.steps.art, { cut: 420 }); for (const m of [-1, 1]) solid([block(on(355, m * 640, 0), [170, 20, 276], skinOf('#484250'), N)]); upright(on, 190, -620, 620, DESK, -30, art.bridge, { u: [0, 300] }); }
  { const x = X + 1420, y = 2050 - 1100, pole = skinOf('#8890a0'), yaw = Math.atan2(y - Y, x - X), c = Math.cos(yaw), q = Math.sin(yaw), arm = (m, z) => [x - q * m * 128, y + c * m * 128, z];
    solid([tube([x, y, DESK], [x, y, DESK + 34], 230, dark, 200), tube([x, y, DESK + 30], [x, y, 250], 24, pole), tube([x, y, 40], [x, y, 90], 36, dark), // a heavy foot, a pole with a knob to set its height,
      tube(arm(-1, 262), arm(1, 262), 15, pole), ...[-1, 1].flatMap((m) => [tube(arm(m, 255), arm(m, 430), 15, pole), tube(arm(m * 1.12, 430), arm(m * 0.66, 430), 26, dark)]), // a fork that holds it on both sides,
      tube([x, y, 300], [x, y, 500], 88, steel), tube([x, y, 290], [x, y, 302], 70, dark), tube([x, y, 500], [x, y, 520], 94, skinOf('#d8a848')), tube([x, y, 520], [x, y, 650], 88, skinOf('#788090')), ball([x, y, 650], [88, 88, 52], skinOf('#788090')), ...[0, 1, 2, 3].map((k) => tube([x, y, 538 + k * 30], [x, y, 545 + k * 30], 91, steel))]); } // and the microphone
  const round = (x, y, r1, z1, z2, picture) => { for (let k = 0; k < 16; k++) { const [a, b] = [k, k + 1].map((v) => v / 16 * TAU), p = (v) => [x + Math.cos(v) * r1, y + Math.sin(v) * r1]; w.wall(p(b), p(a), z1, z2, picture, { from: 256 - (k + 1) * 16, wide: 15.9, high: 127.9 }); } };
  { const x = X - 1560, y = 2050 - 1000; round(x, y, 165, DESK, 190, art.mug); solid([tube([x, y, 150], [x, y, 168], 158, skinOf('#4c2c1c')), ...[0, 1, 2, 3, 4].map((k) => { const at = (v) => [x - Math.sin(v) * 130 * 0.7 - 150, y + Math.sin(v) * 20, -40 + Math.cos(v) * 130]; return tube(at(k * 0.62), at((k + 1) * 0.62), 22, skinOf('#f4f0e8')); })]); t.mug = [x, y, 200]; }
  // Another beer
  { const x = X + 1450, y = 2050 + 640; solid([tube([x, y, DESK], [x, y, DESK + 30], 120, skinOf('#e8f0f8')), tube([x, y, DESK + 30], [x, y, 170], 122, skinOf('#f09828'), 172), tube([x, y, 170], [x, y, 262], 176, skinOf('#f8f4e8'), 180), ...[0, 1, 2, 3, 4, 5].map((k) => ball([x + Math.cos(k * 1.05) * 100, y + Math.sin(k * 1.05) * 100, 264], [66, 66, 34], skinOf('#f8f4e8')))]); }
  // Records on display: each sleeve leans back on a little wooden stand, with its record sliding out on one side
  const record = (on, yaw, away, side, z, size, n, out = 1) => {
    const half = size / 2, thick = 26, at = (s, up, back = 0) => on(away + up * 0.2 + back, side + s, z + 44 + up), [cx, cy] = [out * size * 0.34, half], spin = (a) => at(cx + Math.cos(a) * size * 0.47, cy + Math.sin(a) * size * 0.47, thick / 2), uv = (a) => [64 + Math.cos(a) * 63, 64 - Math.sin(a) * 63];
    face(at(-half, size), at(half, size), at(half, 0), at(-half, 0), art.albums[n].art, { cut: 420 });
    w.quad(at(-half, size, thick), at(half, size, thick), at(half, size), at(-half, size), art.card, [[0, 0], [15, 0], [15, 15], [0, 15]]);
    for (const m of [-1, 1]) { const q = [at(m * half, size), at(m * half, size, thick), at(m * half, 0, thick), at(m * half, 0)]; w.quad(...(m < 0 ? q.reverse() : q), art.card, [[0, 0], [15, 0], [15, 15], [0, 15]]); }
    for (let k = 0; k < 24; k++) { const a = -k / 24 * TAU, b = -(k + 1) / 24 * TAU, c = at(cx, cy, thick / 2); w.quad(c, spin(a), spin(b), c, art.vinyl[n], [[64, 64], uv(a), uv(b), [64, 64]]); }
    const oak = skinOf('#8c5030'); solid([block(on(away + 40, side, z + 20), [110, half * 0.8, 20], oak, yaw), block(on(away - 52, side, z + 52), [14, half * 0.8, 20], oak, yaw)]);
  };
  { const yaw = Math.atan2(1, -1.15); record(place(X - 1330, 2050 + 960, yaw), yaw, 60, 0, DESK, 1180, 0); } // Beef Tape Vol. 1 has the best spot
  record(place(X + 1560, 2050 + 1440, 1.2), 1.2, 0, 0, DESK, 900, 1, -1); // Another Beer, next to the beer
  { const on = place(X - 190, 2050 + 1440, S); box(on, S, -90, 0, DESK, DESK + 120, 300, 900, '#5c3820'); record(on, S, 0, 0, DESK + 120, 900, 2, -1); } // and the dishwasher, between the tape machine and the rack
  // Headphones
  { const x = X + 640, y = 2050 - 1130, arch = (a) => [x + Math.cos(a) * 250, y + 40, 90 + Math.sin(a) * 330]; solid([...Array.from({ length: 9 }, (_, k) => tube(arch(k / 9 * Math.PI), arch((k + 1) / 9 * Math.PI), 26, k > 1 && k < 7 ? skinOf('#8c5030') : steel)), ...[-1, 1].flatMap((m) => [tube([x + m * 250, y + 40, 30], [x + m * 170, y + 40, 30], 150, dark), tube([x + m * 290, y + 40, 30], [x + m * 250, y + 40, 30], 110, skinOf('#c83828'))]), tube([x, y + 40, DESK], [x, y + 40, 400], 20, skinOf('#8c5030'))]); }

  t.scene = w.finish();
  const turning = (list) => { const kinds = t.scene.kinds.filter((k) => k.art === list[0]); return (n) => { const { levels } = list[((Math.floor(n * list.length) % list.length) + list.length) % list.length]; for (const k of kinds) k.levels = levels; }; };
  t.turnHubs = turning(art.hub); t.turnReels = turning(art.reel);
  t.pictures = art; t.view = createView();
};

// ---- What moves ----
const live = { crowd: 0, shake: 0, guide: null, rings: [], rockets: [], flash: null, spot: null, hurry: 1, rush: null }; // (what game.js looks at: see rodeo.js)
const GREEN = '#38e070', YELLOW = '#f8d838', HOT = '#ff3828';

// The song itself, for the computer's screen, the drum machine, and for when there's no sound to follow
const readSong = () => {
  const score = compile(SONGS.tape), notes = Object.fromEntries(CHANNELS.map(([, id]) => [id, []])), beats = Array.from({ length: score.steps / 16 }, () => new Array(16).fill(false)), { bpm } = SONGS.tape;
  for (const n of score.notes) { const id = channelOf(n); notes[id]?.push({ at: n.at, long: n.drum ? 0.7 : n.long, high: n.drum ? 0.5 : clamp((n.note - 36) / 50, 0, 1) }); if (id === 'k' || id === 'g') beats[n.at >> 4][n.at & 15] = true; }
  return { notes, beats, steps: score.steps, pretend: (time) => listen(score, (time * bpm / 15) % score.steps) };
};

const stageStudio = (t) => {
  const art = t.pictures, song = readSong();
  let clock = 20, wound = 0, tick = 0, music = song.pretend(20);
  const slow = {}, ease = (id, to, dt, up = 26, down = 6) => (slow[id] = lerp(slow[id] ?? 0, to, 1 - Math.exp(-dt * (to > (slow[id] ?? 0) ? up : down)))); // (needles and lights jump up and sink back)
  const level = (id) => clamp(music.parts[id] || 0, 0, 1);

  // ---- Every screen, painted from what the music is doing ----
  const point = (p, x, y, w, h, much) => { const a = -Math.PI * (0.8 - 0.6 * clamp(much, 0, 1)), cx = x + w / 2, cy = y + h * 1.02, r = h * 0.8; p.line(cx + Math.cos(a) * h * 0.14, cy + Math.sin(a) * h * 0.14 - 4, cx + Math.cos(a) * r, cy + Math.sin(a) * r, '#201018', 3); };
  const keysOn = (p, parts) => { // the keys that are held down right now, then the black ones on top
    const on = new Set(music.held.filter((n) => parts.includes(n.part)).map((n) => ((n.note - FIRST) % (OCTAVES * 12) + OCTAVES * 12) % (OCTAVES * 12)));
    for (let o = 0; o < OCTAVES; o++) { WHITE.forEach((n, k) => { if (on.has(o * 12 + n)) p.rect(11 + (o * 7 + k) * 17.57, 64, 16, 62, '#58d8f8'); }); for (const [n, k] of [[1, 0], [3, 1], [6, 3], [8, 4], [10, 5]]) p.rect(22 + (o * 7 + k) * 17.57, 64, 11, 38, on.has(o * 12 + n) ? '#f858a8' : '#181418'); }
  };
  const SCREENS = [
    [art.vu, (p, dt) => { const all = { drums: Math.max(level('k'), level('g')), bass: Math.max(level('bass'), level('reese')), master: music.loud, keys: Math.max(level('keys'), level('pad')), tune: Math.max(level('lead'), level('seq'), level('chop'), level('synth')) }; Object.entries(all).forEach(([id, v], k) => point(p, 12 + k * 202, 6, 192, 104, ease(`vu ${id}`, v * 0.95, dt, 16, 5))); }],
    [art.ladders, (p, dt) => CHANNELS.forEach(([, id], n) => { const v = ease(`led ${id}`, level(id), dt, 40, 7) * 11; for (let k = 0; k < 11; k++) if (v > k + 0.3) p.rect(n * 42.66 + 9, 56 - k * 5, 24, 4, k > 8 ? HOT : k > 6 ? YELLOW : GREEN); })],
    [art.bars, (p, dt) => music.bands.forEach((v, n) => { const high = ease(`bar ${n}`, v, dt, 40, 7) * 17, top = slow[`top ${n}`] = Math.max(high, (slow[`top ${n}`] || 0) - dt * 9); for (let k = 0; k < high; k++) p.rect(8 + n * 15.1, 56 - k * 3, 12, 2, k > 13 ? HOT : k > 9 ? YELLOW : '#38d8e8'); p.rect(8 + n * 15.1, 56 - Math.round(top) * 3, 12, 1, '#f8f8f8'); })],
    [art.daw, (p) => { // the song slides past the playhead
      CHANNELS.forEach(([, id], n) => { const y = 23 + n * 19, colors = ['#e85848', '#f08838', '#f0c038', '#a8d048', '#48c878', '#38c0c0', '#48a0e8', '#7880f0', '#a870e8', '#e068c0', '#e87898', '#b0b8c8']; for (const e of song.notes[id]) { let x = (e.at - music.step) * 4.6 + 150; const long = song.steps * 4.6; if (x < 60 - 80) x += long; if (x > 364 || x + e.long * 4.6 < 70) continue; const a = Math.max(70, x), b = Math.min(363, x + e.long * 4.6 - 1); p.rect(a, y + 2 + (1 - e.high) * 8, Math.max(2, b - a), 4, e.at <= music.step && e.at + e.long > music.step ? '#ffffff' : colors[n]); } });
      p.rect(149, 20, 2, 230, '#f8f8f8'); const tall = 8 + slow['vu master'] * 46, shake = Math.sin(clock * 47) * 2; p.rect(437, 90 - tall, 3, tall * 2, '#58ff98'); p.rect(436 + shake, 90 - tall * 0.5, 1, tall, '#a0ffc8');
      const beat = Math.floor(music.step / 4); p.words(`${String((beat >> 2) + 1).padStart(2, '0')}:${beat % 4 + 1}`, 384, 184, 4, '#f8d838'); p.words(live.rush === null ? 'PLAY' : 'FFWD', 390, 222, 4, live.rush === null ? GREEN : HOT);
    }],
    [art.mini, (p) => keysOn(p, ['lead', 'bass', 'reese', 'synth'])],
    [art.poly, (p) => { keysOn(p, ['keys', 'pad', 'seq', 'chop']); let was = 33; for (let x = 0; x < 114; x += 3) { const y = 33 + Math.sin(x * 0.16 + clock * 9) * 17 * (slow['vu tune'] || 0) + Math.sin(x * 0.43 + clock * 21) * 8 * (slow['vu keys'] || 0); p.line(374 + x - 3, x ? was : y, 374 + x, y, GREEN); was = y; } }],
    [art.steps, (p) => { const now = Math.floor(music.step) % 16; for (let k = 0; k < 16; k++) { const hit = song.beats[Math.floor(music.step / 16) % song.beats.length][k]; p.rect(6 + k * 15.4, 42, 13, 18, '#282430'); p.rect(7 + k * 15.4, 43, 11, 15, k === now ? '#ffffff' : ['#c83828', '#e87828', '#f0c038', '#f8f0e0'][k >> 2]); p.rect(10 + k * 15.4, 45, 5, 3, k === now || hit ? HOT : '#601810'); } }],
    [art.wall, (p, dt) => { const warm = live.rush === null ? ['#8848d8', '#c048c8', '#f05898', '#f89858', '#f8d868'] : ['#a82028', '#e03028', '#f86830', '#f8a838', '#f8f0a0']; for (let n = 0; n < 16; n++) { const v = ease(`wall ${n}`, music.bands[n], dt, 30, 5) * 11; for (const x of [128 + n * 8, 120 - n * 8]) for (let k = 0; k < v; k++) p.rect(x + 1, 61 - k * 6 - 4, 6, 4, warm[Math.min(4, k >> 1)]); } }],
    [art.pair, (p, dt) => { point(p, 18, 2, 104, 60, ease('left', Math.max(music.loud * 0.9, level('seq')), dt, 16, 5)); point(p, 134, 2, 104, 60, ease('right', Math.max(music.loud * 0.85, level('keys')), dt, 16, 5)); }],
  ];
  const waits = SCREENS.map(() => 0);

  const reset = () => { Object.assign(live, { shake: 0, guide: null, rush: null, hurry: 1 }); };
  const step = (dt, api) => {
    const { time, mode, field, hear, bounce, you, bits, lapOf, calm, pulse } = api, going = mode === 'race' || mode === 'finish';
    if (live.rush === null && mode === 'race' && field.some((k) => lapOf(k) >= LAPS)) { live.rush = time; hear('wind', you); } // whoever's first starts the last lap
    const fast = live.rush === null ? 0 : soft((time - live.rush) / 1.2);
    live.hurry = 1 + SPEEDUP * fast;
    clock += dt; wound += dt * (0.22 + 0.5 * fast);
    music = pulse || song.pretend(clock); // (before there's any sound, it keeps time by itself)
    t.turnHubs(calm ? 0 : wound * 6); t.turnReels(calm ? 0 : wound * 1.9);
    tick++;
    if (!calm || tick < 20) SCREENS.forEach(([p, draw], n) => { waits[n] += dt; if (tick > 20 && (tick + n) % 3) return; p.clear(); draw(p, waits[n]); p.done(); waits[n] = 0; }); // (a third of them each time)
    // Small arrows across both wrong ways out of the crossing, only on your own screen: before the start, and whenever you're about to cross
    const cross = [0, 1].find((n) => { const gap = (((you.at / t.path.length - course.middle - n / 2 + 0.5) % 1) + 1) % 1 - 0.5; return gap * course.lap > (you.at < course.middle * t.path.length ? -700 : -330) && gap * course.lap < 90; });
    const shown = cross !== undefined && (mode === 'race' || (mode === 'ready' && time > -3));
    if (shown && live.guide?.cross !== cross) live.guide = { cross, age: 0, away: 0 };
    if (live.guide) { live.guide.age += dt; if (!shown && (live.guide.away += dt) > 0.3) live.guide = null; }
    if (t.mug && Math.random() < dt * 5 && !calm) bits.push({ x: t.mug[0] + (Math.random() - 0.5) * 140, y: t.mug[1] + (Math.random() - 0.5) * 140, z: 0, up: t.mug[2], rise: 90 + Math.random() * 40, vx: 20, vy: 0, light: true, life: 1.6, size: 16 + Math.random() * 16, color: '#b0a0b0' });
    if (!going) return;
    for (const k of field) { // the rim around the cassette
      if (k.far || k.grab || k.rescue) continue;
      const r = 7 * k.size + 10, { x1, x2, y1, y2 } = TAPE;
      const e = r + 72; // (the ribs)
      if (k.x < x1 + e) bounce(k, 1, 0, x1 + e - k.x); else if (k.x > x2 - e) bounce(k, -1, 0, k.x - x2 + e);
      if (k.y < y1 + r) bounce(k, 0, 1, y1 + r - k.y); else if (k.y > y2 - r) bounce(k, 0, -1, k.y - y2 + r);
    }
  };

  const yellow = skinOf('#f0b030'), white = skinOf('#f0ece4'), dark = skinOf('#282430');
  const models = () => {
    const list = [], [px, py] = REELS[1], a = wound * TAU * 0.9;
    // A pencil in the right reel, winding it by hand: three flat blocks make a shape with six sides
    for (let k = 0; k < 3; k++) list.push(block([px, py, 250], [34, 34 * Math.tan(Math.PI / 6), 250], skinOf(['#f0b030', '#e8a020', '#f8c040'][k]), a + k * Math.PI / 3));
    list.push(tube([px, py, 500], [px, py, 548], 38, skinOf('#b8c0cc')), tube([px, py, 512], [px, py, 518], 40, skinOf('#788090')), tube([px, py, 530], [px, py, 536], 40, skinOf('#788090')), tube([px, py, 548], [px, py, 600], 36, skinOf('#f08898')));
    t.faders.forEach((at, n) => { const id = CHANNELS[n][1], [x, y, z] = at(ease(`fader ${id}`, level(id), 1 / 60, 9, 2)); list.push(block([x, y, z], [46, 32, 18], n % 4 === 3 ? skinOf('#d83028') : white, 0), block([x, y, z + 15], [6, 33, 5], dark, 0)); });
    const push = ease('cone', Math.max(level('k'), level('bass') * 0.6, level('reese') * 0.5), 1 / 60, 40, 9) * 34;
    if (live.guide) {
      const { cross, age, away } = live.guide, size = soft(age / 0.3) * (1 - soft(away / 0.3)), { c, s } = course, ahead = cross ? [-c, -s] : [c, -s], other = cross ? [c, -s] : [-c, -s];
      for (const m of [-1, 1]) for (const n of [-1, 0, 1]) {
        const lit = Math.floor(age * 4) % 3 === n + 1, color = skinOf(lit ? '#fff0a0' : '#f0b030'), at = (u, z) => [X + other[0] * m * 205 + ahead[0] * (n * 66 + u * size), Y + other[1] * m * 205 + ahead[1] * (n * 66 + u * size), 34 + z * size], tip = at(13, 0), thick = 4.5 * size + 0.1;
        for (const k of [-1, 1]) list.push(tube(at(-9, k * 20), tip, thick, color));
        list.push(ball(tip, [thick, thick, thick], color));
      }
    }
    for (const cone of t.cones) { const [front, back, cap] = cone(push); list.push(tube(back, front, 262, white, 236), ball(cap, [26, 92, 92], skinOf('#383840'))); }
    return list;
  };
  return { live, step, steer: (k, lane) => lane, models, shadows: () => [], cheer() {}, reset, RINGS: { reach: 1, time: 1 } };
};

const plain = (high) => () => { const [canvas] = newCanvas(AROUND, high); return canvas; }; // (no hills or clouds: it's all indoors)
const BEEFTAPE = {
  id: 'tape', name: 'BEEF TAPE', laps: LAPS, times: 'tape-2', boxRain: SKY, road: HALF, unit: 2, rough: 0.66, course, still: true,
  frenzy: true, // items come up quicker, and the computer's cows don't sit on theirs
  intro: { song: 'tapeIntro', long: 4.2, x: X, y: 2050, angle: -Math.PI / 2, wide: 2300 * 1.14, tall: 1470 * 1.3 }, // from above, before the countdown. (Online, relay.js waits for it too: INTROS)
  boxRows: course.turns, // one row at the far end of each turn. (And the circle in the middle: see buildStudio)
  dust: ['#8c6450', '#b08868', '#6c4838'], clods: ['#e8dcc0', '#c8b898', '#a89878'],
  sky: ['#241c30', '#241c30'], hills: plain(4), clouds: plain(4), earth: '#241c30',
  furnish() {},
  build(t) { buildStudio(t); t.stage = stageStudio(t); },
  fogAt: () => ({ color: [44, 28, 52], from: 3200, to: 9500, most: 0.5 }),
  reachAt: () => 9500,
};
TRACKS.push(BEEFTAPE);
