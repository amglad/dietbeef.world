// ==== BEEFKART's sound: every instrument, effect and moo is made here, with no recordings ====
// Works like a 16-bit console: short waves made up front, played back at different speeds,
// through one shared echo. The songs themselves are in songs.js.
import { SONGS, compile, listen } from './songs.js?v=135'; // (raise this along with the others: see the top of game.js)

const RATE = 32000, TAU = Math.PI * 2, LOW = 0.0001;
const hz = (note) => 440 * 2 ** ((note - 69) / 12);

// ---- Waves ----
// One cycle built from harmonics, read by one or more slightly out of tune voices ([cycles off, how loud]) for a second. It loops without a click.
const cycles = (freq, partials, voices = [0]) => {
  const table = new Float32Array(2048), out = new Float32Array(RATE);
  partials.forEach((level, h) => { if (level) for (let n = 0; n < 2048; n++) table[n] += level * Math.sin((TAU * (h + 1) * n) / 2048 + h * h * 0.7); });
  voices.forEach((voice, v) => { const [off, loud = 1] = [voice].flat(), step = ((freq + off) / RATE) * 2048; for (let n = 0, at = v * 700; n < RATE; n++, at += step) { const i = at & 2047, f = at - Math.floor(at); out[n] += (table[i] + (table[(i + 1) & 2047] - table[i]) * f) * loud; } });
  return out;
};
const falling = (count, power, shape = () => 1) => Array.from({ length: count }, (_, n) => shape(n + 1) / (n + 1) ** power);
const near = (h, f, peaks) => peaks.reduce((sum, [at, wide, much]) => sum + much * Math.exp(-(((h * f - at) / wide) ** 2)), 0.12); // a body or a mouth, louder around some pitches
// A plucked string: a burst of noise going round and round, a little duller each time
const pluck = (freq, seconds, { bright = 0.5, keep = 0.996, snap = 0 } = {}) => {
  const out = new Float32Array(RATE * seconds), exact = RATE / freq - 0.5, size = Math.floor(exact), frac = exact - size, line = new Float32Array(size + 1);
  let soft = 0;
  for (let n = 0; n <= size; n++) { soft += (Math.random() * 2 - 1 - soft) * bright; line[n] = soft; }
  for (let n = 0, at = 0, last = 0; n < out.length; n++) {
    const a = line[at], b = line[(at + 1) % (size + 1)], now = b + (a - b) * frac;
    out[n] = now + (n < 200 ? snap * (Math.random() * 2 - 1) * (1 - n / 200) : 0);
    line[at] = ((now + last) / 2) * keep; last = now; at = (at + 1) % (size + 1);
  }
  return out;
};
// Something struck: sine waves dying away. Each is [times the pitch, how loud, seconds to fade]
const struck = (freq, seconds, tones, knock = 0) => {
  const out = new Float32Array(RATE * seconds);
  for (const [times, level, fade] of tones) for (let n = 0; n < out.length; n++) out[n] += level * Math.sin((TAU * freq * times * n) / RATE) * Math.exp((-n / RATE / fade) * 2.5);
  for (let n = 0; n < 160; n++) out[n] += knock * (Math.random() * 2 - 1) * (1 - n / 160);
  return out;
};
const tidy = (data, fadeEnd = true) => { // same loudness for all, and no clicks at the ends
  let top = 0;
  for (const v of data) top = Math.max(top, Math.abs(v));
  for (let n = 0; n < data.length; n++) data[n] /= top || 1;
  if (fadeEnd) for (let n = 0; n < 400 && n < data.length; n++) data[data.length - 1 - n] *= n / 400;
  return data;
};

// ---- Instruments ----
// make: the wave for a note. bases: the notes it's made at. env: [fade in, fall, level held, let go].
// sweep: a filter that opens then closes, [start, peak, end, seconds]. vibrato: how much, in half steps
const vowel = (peaks) => (f) => falling(24, 0.6, (h) => near(h, f, peaks));
const INSTRUMENTS = {
  brass: { bases: [60, 74], loop: true, make: (f) => cycles(f, falling(16, 0.95), [0, [1, 0.35]]), env: [0.018, 0.12, 0.75, 0.07], sweep: [700, 5200, 2600, 0.14], vibrato: 0.14, vol: 0.68 },
  trombone: { bases: [55], loop: true, make: (f) => cycles(f, falling(18, 0.9)), env: [0.05, 0.1, 0.85, 0.1], sweep: [350, 2400, 1100, 0.25], vibrato: 0.35, glide: 0.94, vol: 0.52 },
  tuba: { bases: [40], loop: true, make: (f) => cycles(f, falling(10, 1.25)), env: [0.02, 0.15, 0.7, 0.06], sweep: [300, 1100, 700, 0.1], vol: 0.60 },
  strings: { bases: [60, 74], loop: true, make: (f) => cycles(f, falling(16, 1.1), [-2, 0, 1, 3]), env: [0.07, 0.2, 0.85, 0.22], vibrato: 0.12, vol: 0.69 },
  choir: { bases: [60, 72], loop: true, make: (f) => cycles(f, vowel([[750, 260, 1], [1200, 260, 0.6], [2700, 500, 0.25]])(f), [-2, 0, 2]), env: [0.09, 0.2, 0.9, 0.25], vibrato: 0.2, vol: 0.65 },
  fiddle: { bases: [67, 79], loop: true, make: (f) => cycles(f, falling(16, 0.75, (h) => near(h, f, [[500, 250, 1], [1100, 500, 0.9], [2900, 900, 0.8]])), [0, [1, 0.35]]), env: [0.03, 0.1, 0.85, 0.06], glide: 0.975, vibrato: 0.28, vol: 0.55 },
  harmonica: { bases: [72, 84], loop: true, make: (f) => cycles(f, falling(14, 0.6, (h) => near(h, f, [[1200, 700, 1], [3000, 800, 0.7]])), [0, [5, 0.5]]), env: [0.04, 0.1, 0.9, 0.08], glide: 0.96, vibrato: 0.2, vol: 0.55 },
  flute: { bases: [84], loop: true, make: (f) => cycles(f, [1, 0.28, 0.12, 0.03]).map((v) => v + (Math.random() - 0.5) * 0.07), env: [0.04, 0.1, 0.8, 0.1], vibrato: 0.22, vol: 0.41 },
  whistle: { bases: [84], loop: true, make: (f) => cycles(f, [1, 0.04, 0.02]).map((v) => v + (Math.random() - 0.5) * 0.09), env: [0.04, 0.08, 0.9, 0.08], glide: 0.95, vibrato: 0.35, vol: 0.32 },
  clarinet: { bases: [67], loop: true, make: (f) => cycles(f, [1, 0.04, 0.55, 0.05, 0.3, 0.05, 0.14, 0.03, 0.07]), env: [0.035, 0.1, 0.85, 0.08], vibrato: 0.2, vol: 0.40 },
  organ: { bases: [60], loop: true, make: (f) => cycles(f, [1, 0.7, 0.5, 0.35, 0, 0.2, 0, 0.2], [0, [1, 0.35]]), env: [0.005, 0.05, 0.8, 0.03], vol: 0.55 },
  synthbass: { bases: [40], loop: true, make: (f) => cycles(f, falling(16, 0.9)), env: [0.004, 0.2, 0.6, 0.04], sweep: [1800, 1500, 380, 0.16], vol: 0.81 },
  pulse: { bases: [72], loop: true, make: (f) => cycles(f, falling(20, 1, (h) => Math.sin(h * Math.PI * 0.25) * 1.4)), env: [0.002, 0.08, 0.5, 0.03], vol: 0.45 },
  tap: { bases: [72, 84], loop: true, make: (f) => cycles(f, falling(9, 1.25, (h) => Math.sin(h * Math.PI * 0.25) * 1.4)), env: [0.006, 0.07, 0.4, 0.05], vol: 0.45 }, // a rounder pulse, for the menus
  marimba: { bases: [60, 72, 84], make: (f) => struck(f, 0.8, [[1, 1, 0.5], [3.98, 0.35, 0.12], [9.9, 0.12, 0.05]], 0.15), vol: 0.75 },
  bell: { bases: [76, 90], make: (f) => struck(f, 1.5, [[1, 1, 1.1], [2, 0.4, 0.8], [3.01, 0.25, 0.5], [4.2, 0.2, 0.3], [6.8, 0.1, 0.12]], 0.05), vol: 0.44 },
  cowbell: { bases: [76], make: (f) => struck(f, 0.7, [[1, 1, 0.34], [1.48, 0.7, 0.26], [2.27, 0.3, 0.16], [2.74, 0.34, 0.12], [3.86, 0.2, 0.07], [5.4, 0.1, 0.04]], 0.18), vol: 0.6 }, // a real one, off a cow: hollow, a bit sour, and soon over
  epiano: { bases: [64], make: (f) => { const out = new Float32Array(RATE * 1.6); for (let n = 0; n < out.length; n++) { const t = n / RATE; out[n] = Math.sin(TAU * f * t + 1.3 * Math.exp(-t * 5) * Math.sin(TAU * f * t) + 0.35 * Math.exp(-t * 22) * Math.sin(TAU * f * 14 * t)) * Math.exp(-t * 2.4); } return out; }, vol: 0.45 },
  pluck: { bases: [72, 84], make: (f) => { const c = cycles(f, falling(14, 0.9), [0, 2]).slice(0, RATE * 0.5); for (let n = 0, soft = 0; n < c.length; n++) { const t = n / c.length; soft += (c[n] - soft) * (0.75 * (1 - t) ** 3 + 0.08); c[n] = soft * (1 - t) ** 2.4; } return c; }, vol: 0.82 },
  // (a plucked wave that gets duller as it fades)
  twang: { bases: [64, 76], make: (f) => { const c = cycles(f, falling(16, 0.75, (h) => near(h, f, [[900, 500, 1], [2600, 900, 0.8]])), [0, [1, 0.35]]); return c.map((v, n) => { const t = n / RATE; return v * Math.exp(-t * 2.6) * (0.86 + 0.14 * Math.sin(TAU * 6.5 * t)); }); }, env: [0.003, 0.1, 1, 0.1], sweep: [5200, 4200, 900, 0.5], glide: 0.985, vol: 0.62 },
  clav: { bases: [60], loop: true, make: (f) => cycles(f, falling(18, 0.8, (h) => Math.sin(h * Math.PI * 0.18) * 1.5)), env: [0.002, 0.09, 0.12, 0.03], sweep: [4200, 3600, 700, 0.1], vol: 0.6 },
  kalimba: { bases: [72], make: (f) => struck(f, 1.1, [[1, 1, 0.8], [2, 0.18, 0.4], [5.4, 0.22, 0.09], [8.9, 0.08, 0.04]], 0.1), vol: 0.75 },
  glass: { bases: [76, 88], make: (f) => { const g = struck(f, 1.6, [[1, 1, 1.3], [2.01, 0.25, 0.8], [3.98, 0.2, 0.35]]); for (let n = 0; n < 500; n++) g[n] *= n / 500; return g; }, vol: 0.6 },
  sub: { bases: [40], loop: true, make: (f) => cycles(f, [1, 0.42, 0.2, 0.1, 0.05]), env: [0.008, 0.25, 0.65, 0.06], glide: 0.94, vol: 0.95 },
  finger: { bases: [40], loop: true, make: (f) => cycles(f, falling(9, 1.2)), env: [0.004, 0.35, 0.4, 0.05], sweep: [1500, 1300, 420, 0.25], vol: 0.8 },
  ooh: { bases: [60, 70], loop: true, make: (f) => cycles(f, vowel([[380, 200, 1], [820, 220, 0.4], [2500, 400, 0.06]])(f), [0, [1, 0.35]]), env: [0.025, 0.1, 0.85, 0.09], glide: 0.96, vibrato: 0.12, vol: 0.62 },
  reed: { bases: [70, 82], loop: true, make: (f) => cycles(f, falling(18, 0.7, (h) => near(h, f, [[650, 350, 1], [1500, 500, 0.8], [2900, 700, 0.35]])), [0, [1, 0.3]]), env: [0.03, 0.15, 0.85, 0.1], sweep: [1200, 4600, 3000, 0.25], glide: 0.965, vibrato: 0.28, vol: 0.6 }, // a breathy electronic sax
  vhs: { bases: [72, 84], loop: true, make: (f) => cycles(f, falling(16, 1, (h) => (h % 2 ? 1 : 0.35)), [0, [3, 0.7], [-2, 0.4]]), env: [0.02, 0.3, 0.75, 0.3], sweep: [1100, 4400, 2200, 0.4], glide: 0.95, vibrato: 0.3, vol: 0.58 }, // a synth off a worn-out video
  haze: { bases: [60, 72], loop: true, make: (f) => cycles(f, falling(12, 1.05), [-3, -1, [0, 0.8], 2, 4]), env: [0.12, 0.4, 0.85, 0.45], vol: 0.62 }, // a wide wall of old synths
  chop: { bases: [67, 79], loop: true, make: (f) => cycles(f, vowel([[820, 260, 1], [1300, 300, 0.7], [2900, 500, 0.3]])(f), [0, [2, 0.5]]), env: [0.008, 0.1, 0.8, 0.05], glide: 0.9, vibrato: 0.3, vol: 0.62 }, // a snippet of somebody singing "ah", cut up
  star: { bases: [72, 84], loop: true, make: (f) => cycles(f, falling(14, 1.05, (h) => (h % 2 ? 1 : 0.55)), [0, [-1, 0.35], [2, 0.3]]), env: [0.012, 0.15, 0.8, 0.12], sweep: [1600, 5200, 3200, 0.2], glide: 0.96, vibrato: 0.2, vol: 0.55 },
  uke: { bases: [60, 70], make: (f) => pluck(f, 0.8, { bright: 0.45, keep: 0.985 }), vol: 1.07 },
  banjo: { bases: [67, 77], make: (f) => pluck(f, 0.7, { bright: 0.95, keep: 0.984, snap: 0.3 }), vol: 1.23 },
  upright: { bases: [40], make: (f) => struck(f, 0.9, [[1, 1, 0.8], [2, 0.6, 0.45], [3, 0.3, 0.25], [4, 0.14, 0.14], [5, 0.08, 0.1]], 0.12), env: [0.003, 0.1, 1, 0.06], vol: 0.85 },
  // For a beat tape
  drive: { bases: [36, 43], make: (f) => { const out = new Float32Array(RATE * 1.5); for (let n = 0, phase = 0; n < out.length; n++) { const t = n / RATE; phase += f * (1 + 1.1 * Math.exp(-t * 45)) / RATE; out[n] = Math.tanh(Math.sin(TAU * phase) * (1 + 3.4 * Math.exp(-t * 1.5)) + 0.16) * Math.exp(-t * 1.3); } return out; }, env: [0.003, 0.1, 1, 0.05], vol: 0.85 }, // a long booming bass drum, turned up until it breaks up
  reese: { bases: [40], loop: true, make: (f) => cycles(f, falling(22, 0.95), [-2, 0, 1]), env: [0.012, 0.2, 0.9, 0.06], sweep: [500, 2300, 1000, 0.5], vol: 0.85 }, // three saws pulling against each other
  stab: { bases: [58, 64], make: (f) => { const out = new Float32Array(RATE * 0.9); for (const [times, loud] of [[1, 1], [1.1892, 0.8], [1.4983, 0.85], [1.7818, 0.7]]) cycles(f * times, falling(Math.min(16, Math.floor(5500 / f / times)), 1), [-1.3, [0, 0.9], 1.7]).forEach((v, n) => { if (n < out.length) out[n] += v * loud; }); return out.map((v, n) => v * Math.exp(-n / RATE * 2.2)); }, env: [0.006, 0.16, 0.6, 0.14], sweep: [900, 2300, 650, 0.24], vol: 0.85 }, // a whole minor chord, sampled off an old record: every key plays the same one, higher or lower
  glow: { bases: [60, 72], loop: true, make: (f) => cycles(f, falling(18, 0.95, (h) => near(h, f, [[500, 400, 1], [1500, 500, 0.7], [3100, 700, 0.5]])), [-3, [-1, 0.8], [0, 0.7], 2, [4, 0.8]]), env: [0.16, 0.5, 0.9, 0.5], sweep: [450, 4200, 1100, 1.1], vibrato: 0.08, vol: 0.62 }, // a wide pad that opens up and closes again with every chord
  acid: { bases: [72, 84], loop: true, make: (f) => cycles(f, falling(18, 0.95), [0, [2, 0.5]]), env: [0.003, 0.08, 0.35, 0.05], sweep: [900, 4800, 700, 0.11], vol: 0.55 }, // a little bubbling synth
  slap: { bases: [40], make: (f) => { const p = pluck(f, 0.9, { bright: 0.8, keep: 0.993, snap: 0.6 }), s = struck(f, 0.9, [[1, 0.9, 0.7], [2, 0.35, 0.4]]); return p.map((v, n) => v * 0.8 + s[n]); }, env: [0.002, 0.1, 1, 0.04], vol: 0.95 },
};
const hiss = (seconds, fade, tone = 0) => { // noise dying away. Tone above 0 = duller, below 0 = brighter
  const out = new Float32Array(RATE * seconds);
  for (let n = 0, soft = 0; n < out.length; n++) { const v = Math.random() * 2 - 1; soft += (v - soft) * (tone > 0 ? 1 - tone : -tone || 1); out[n] = (tone < 0 ? v - soft : soft) * Math.exp((-n / RATE / fade) * 3); }
  return out;
};
const mix = (...waves) => { const out = new Float32Array(Math.max(...waves.map(([w]) => w.length))); for (const [w, level] of waves) for (let n = 0; n < w.length; n++) out[n] += w[n] * level; return out; };
const thump = (from, to, seconds, fall = 28) => { const out = new Float32Array(RATE * seconds); for (let n = 0, phase = 0; n < out.length; n++) { const t = n / RATE; phase += (to + (from - to) * Math.exp(-t * fall)) / RATE; out[n] = Math.sin(TAU * phase) * Math.exp((-t / seconds) * 3.2); } return out; };
const oldSnare = (fast) => mix([thump(330 * fast, 190 * fast, 0.15 / fast), 1], [struck(420 * fast, 0.14, [[1, 1, 0.09], [1.58, 0.6, 0.06], [2.3, 0.3, 0.04]]), 0.45], [hiss(0.19 / fast, 0.15 / fast, -0.72), 0.55], [hiss(0.34 / fast, 0.34 / fast, 0.35), 0.4]);
const DRUMS = {
  k: [() => mix([thump(190, 48, 0.28), 1], [hiss(0.012, 0.008), 0.3]), 0.95],
  // A break off an old record: a cracking snare with the room around it, the same one sped up and slowed down, and a ride
  a: [() => oldSnare(1), 0.8],
  e: [() => oldSnare(1.42), 0.62],
  j: [() => oldSnare(0.7), 0.8],
  d: [() => mix([struck(3150, 0.34, [[1, 0.5, 0.3], [1.34, 0.4, 0.24], [1.79, 0.35, 0.2]]), 0.35], [hiss(0.3, 0.26, -0.45), 0.5]), 0.17],
  s: [() => mix([thump(260, 170, 0.12), 0.55], [hiss(0.2, 0.15, -0.6), 0.8]), 0.62],
  h: [() => hiss(0.045, 0.035, -0.35), 0.24],
  o: [() => hiss(0.22, 0.2, -0.35), 0.22],
  c: [() => { const out = new Float32Array(RATE * 0.2); for (const late of [0, 0.011, 0.023]) { const one = hiss(0.16, late === 0.023 ? 0.14 : 0.02, -0.75); for (let n = 0; n < one.length; n++) out[n + Math.floor(late * RATE)] += one[n]; } return out; }, 0.5],
  r: [() => mix([struck(1700, 0.05, [[1, 1, 0.03], [1.5, 0.5, 0.02]]), 0.5], [hiss(0.07, 0.05, -0.5), 0.8]), 0.36],
  w: [() => struck(960, 0.09, [[1, 1, 0.06], [2.4, 0.4, 0.03]], 0.1), 0.4],
  b: [() => { const out = new Float32Array(RATE * 0.22); for (let n = 0; n < out.length; n++) { const t = n / RATE; out[n] = (Math.sign(Math.sin(TAU * 587 * t)) + 0.8 * Math.sign(Math.sin(TAU * 845 * t))) * (0.75 * Math.exp(-t * 60) + 0.25 * Math.exp(-t * 14)); } return out; }, 0.2],
  t: [() => hiss(0.06, 0.05, -0.2), 0.2],
  f: [() => mix([hiss(0.09, 0.05, -0.35), 0.8], [struck(1500, 0.06, [[1, 1, 0.03], [1.7, 0.6, 0.02]]), 0.7]), 0.42], // a finger snap
  q: [() => { const out = new Float32Array(RATE * 0.12); for (let n = 0, phase = 0; n < out.length; n++) { const t = n / RATE; phase += (520 + 9000 * t) / RATE; out[n] = Math.sin(TAU * phase) * Math.exp(-t * 32); } return out; }, 0.4], // a drip
  g: [() => { const tail = hiss(0.26, 1.4, 0.35); return mix([thump(240, 165, 0.16), 0.9], [hiss(0.05, 0.04, -0.6), 0.35], [tail.map((v, n) => v * Math.min(1, (tail.length - n) / 700)), 0.75]); }, 0.62], // a big 80s snare in a big room, cut off short
  v: [() => { const out = hiss(2.4, 1e9, 0.2).map((v) => v * 0.05); for (let k = 0; k < 26; k++) { const at = Math.floor(Math.random() * (out.length - 400)), loud = 0.25 + Math.random() ** 3 * 0.75; for (let n = 0; n < 60; n++) out[at + n] += loud * (Math.random() * 2 - 1) * Math.exp(-n / 9); } return out; }, 0.4], // a dusty record
  u: [() => mix([thump(250, 95, 0.4, 9), 1], [hiss(0.03, 0.02), 0.2]), 0.6], // an electric tom
  y: [() => mix([thump(420, 330, 0.16, 40), 1], [hiss(0.01, 0.01), 0.3]), 0.5], // bongos: the small one
  z: [() => mix([thump(290, 225, 0.22, 40), 1], [hiss(0.01, 0.01), 0.25]), 0.55], // and the big one
  x: [() => hiss(1.3, 1.1, -0.4), 0.34],
  m: [() => mix([thump(115, 82, 0.6, 9), 1], [hiss(0.02, 0.02, 0.5), 0.2]), 0.9],
};

// ---- Cow voices ----
// Built like a real voice: a buzzing throat through a mouth that changes shape.
// pitch in Hz. mouth: below 1 = a bigger head. rough = gravel. air = breath. wobble = [how much, how fast].
// pace: above 1 = slower. tune: the notes it cheers. laugh: the notes it gloats. yodel: the voice cracks upwards.
const VOICES = {
  dietbeef: { pitch: 168, mouth: 1, rough: 0.1, air: 0.05, wobble: [0.015, 5], pace: 1, tune: [0, 4, 7], laugh: [4, 2, 0] },
  sirloin: { pitch: 88, mouth: 0.8, rough: 0.08, air: 0.03, wobble: [0.045, 5.5], pace: 1.35, tune: [0, 5, 12], laugh: [0, 0, -2, -5] },
  chuck: { pitch: 112, mouth: 0.9, rough: 0.75, air: 0.18, wobble: [0.01, 4], pace: 1.05, tune: [0, 0, 5], laugh: [0, 3, 0] },
  patty: { pitch: 292, mouth: 1.28, rough: 0, air: 0.07, wobble: [0.02, 6.5], pace: 0.85, tune: [0, 4, 7, 12], laugh: [7, 4, 7, 4] },
  tbone: { pitch: 176, mouth: 0.98, rough: 0.15, air: 0.05, wobble: [0.02, 5], pace: 1.1, tune: [0, 7, 4, 12], laugh: [0, 7, 0, 7], yodel: true },
  brisket: { pitch: 128, mouth: 0.95, rough: 0.35, air: 0.08, wobble: [0.03, 24], pace: 1, tune: [0, -2, 3], laugh: [3, 1, -2], nose: 0.9 },
  slider: { pitch: 410, mouth: 1.5, rough: 0, air: 0.1, wobble: [0.035, 9], pace: 0.62, tune: [0, 2, 4, 7, 12], laugh: [7, 9, 7, 9, 12] },
  mignon: { pitch: 232, mouth: 1.14, rough: 0, air: 0.2, wobble: [0.06, 6.8], pace: 1.2, tune: [0, 7, 9, 7], laugh: [12, 9, 7, 4] },
};
//           throat and mouth resonances, and how loud each one is
const MOUTH = { m: [[240, 1], [900, 0.07], [2100, 0.02]], u: [[310, 1], [760, 0.3], [2250, 0.05]], o: [[450, 1], [840, 0.6], [2400, 0.1]], a: [[740, 1], [1220, 0.75], [2550, 0.25]], e: [[560, 1], [1780, 0.6], [2500, 0.3]] };
// Each call of a mood: [starts at, lasts, pitch at the start, middle and end (in half steps), mouth shapes, how loud]
const MOODS = {
  pick: () => [[0, 0.5, -2, 2, -1, 'moou']],
  moo: () => [[0, 1, -3, 1, -5, 'moaou']],
  go: () => [[0, 0.75, 0, 5, 2, 'moao']],
  win: (v) => v.tune.map((n, i, all) => (i < all.length - 1 ? [i * 0.21, 0.19, n - 1, n, n, 'mo', 0.85] : [i * 0.21, 0.95, n - 1, n + 0.5, n - 2, 'maaou'])),
  lose: () => [[0, 0.4, 1, 1, -1, 'mou', 0.8], [0.47, 1.25, -1, -3, -11, 'moouu']],
  hurt: () => [[0, 0.55, 8, 10, -3, 'aeao']],
  taunt: (v) => v.laugh.map((n, i, all) => [i * 0.15, i < all.length - 1 ? 0.12 : 0.34, n + 3, n + 2, n - 1, 'ao']),
  boost: () => [[0, 0.42, 2, 7, 8, 'oa']],
  fall: () => [[0, 1.3, 9, 5, -10, 'eaou']],
};
const voice = (cow, mood) => {
  const v = VOICES[cow], calls = MOODS[mood](v), out = new Float32Array(Math.ceil(RATE * (Math.max(...calls.map((c) => c[0] + c[1])) * v.pace + 0.05)));
  for (const [starts, lasts, a, b, c, shapes, loud = 1] of calls) {
    const from = Math.floor(starts * v.pace * RATE), count = Math.floor(lasts * v.pace * RATE), state = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], coef = [];
    let phase = 0, growl = 1, freq = v.pitch;
    for (let n = 0; n < count; n++) {
      const p = n / count, t = n / RATE;
      if (n % 64 === 0) {
        const bend = p < 0.35 ? a + (b - a) * Math.sin((p / 0.35) * Math.PI / 2) : b + (c - b) * ((p - 0.35) / 0.65) ** 1.5;
        const crack = v.yodel && lasts > 0.4 && p > 0.3 && p < 0.72 ? 7 : 0;
        freq = v.pitch * 2 ** ((bend + crack) / 12) * (1 + v.wobble[0] * Math.min(1, p * 3) * Math.sin(TAU * v.wobble[1] * t));
        const place = Math.min(p * 1.25, 0.999) * (shapes.length - 1), i = Math.floor(place), f = place - i, s1 = MOUTH[shapes[i]], s2 = MOUTH[shapes[i + 1]];
        for (let k = 0; k < 3; k++) { const at = (s1[k][0] + (s2[k][0] - s1[k][0]) * f) * v.mouth, r = Math.exp((-Math.PI * (60 + at * 0.07)) / RATE); coef[k] = [2 * r * Math.cos((TAU * at) / RATE), -r * r, (1 - r) * (s1[k][1] + (s2[k][1] - s1[k][1]) * f) * 6]; }
        if (v.nose) { const r = Math.exp((-Math.PI * 90) / RATE); coef[3] = [2 * r * Math.cos((TAU * 1080) / RATE), -r * r, (1 - r) * v.nose * 4]; }
      }
      phase += freq / RATE;
      if (phase >= 1) { phase -= 1; growl = 1 - v.rough * Math.random() * 0.9; }
      const buzz = (phase < 0.6 ? Math.sin((phase / 0.6) * Math.PI) ** 2 - 0.3 : -0.3) * growl + (phase < 0.02 ? 0.5 * growl : 0) + (Math.random() - 0.5) * v.air;
      let sum = 0;
      for (let k = 0; k < coef.length; k++) { const s = state[k], y = buzz * coef[k][2] + coef[k][0] * s[0] + coef[k][1] * s[1]; s[1] = s[0]; s[0] = y; sum += y; }
      out[from + n] += sum * loud * Math.min(1, n / 900, (count - n) / 2600);
    }
  }
  return tidy(out);
};

// ---- Sounds that keep going: made to loop ----
const looped = (seconds, sample) => { const count = Math.floor(RATE * seconds), out = new Float32Array(count); for (let n = 0; n < count; n++) out[n] = sample(n / RATE, n); return out; };
const smooth = (data, over = 3000) => { const out = data.slice(0, data.length - over); for (let n = 0; n < over; n++) { const f = n / over; out[n] = data[n] * Math.sqrt(f) + data[out.length + n] * Math.sqrt(1 - f); } return out; }; // blends the end into the start
const rumble = (seconds, soft) => { let v = 0; return looped(seconds, () => (v += (Math.random() * 2 - 1 - v) * soft)); };
const beats = (seconds, hits) => { const out = new Float32Array(RATE * seconds); for (const [at, wave, level] of hits) for (let n = 0, from = Math.floor(at * RATE); n < wave.length; n++) out[(from + n) % out.length] += wave[n] * level; return out; };
// A crowd: lots of people shouting "yeah" and "woo" at once, each with their own pitch, which swoops up and back down, over
// the soft roar of everyone farther away. It goes around, so the end runs into the beginning. Everything in it is smooth:
// claps, or anything else short and sharp, sound like crackling once there are enough of them
const crowd = (seconds, people) => { // (made at half the detail, which is plenty for a crowd and takes half as long)
  const HALF = RATE / 2, out = new Float32Array(HALF * seconds), size = out.length, mouths = [[[700, 260, 1], [1250, 300, 0.7], [2600, 500, 0.2]], [[420, 180, 1], [900, 220, 0.4]]], pitches = [150, 210, 290, 390];
  const tables = pitches.map((f) => mouths.map((mouth) => { const t = new Float32Array(1025); for (let h = 1; h <= Math.min(20, 3600 / f); h++) { const loud = near(h, f, mouth) / h ** 0.7, off = h * h * 0.7; for (let n = 0; n <= 1024; n++) t[n] += loud * Math.sin((TAU * h * n) / 1024 + off); } return t; }));
  for (let n = 0; n < people; n++) {
    const tone = n % 4, table = tables[tone][n % 3 ? 0 : 1], f = pitches[tone] * (0.85 + Math.random() * 0.35), long = Math.floor(HALF * (0.7 + Math.random() * 1.3)), from = Math.floor(Math.random() * size), loud = 0.3 + Math.random() * 0.5, up = 0.08 + Math.random() * 0.22, shake = 4 + Math.random() * 3;
    for (let k = 0, at = Math.random() * 1024; k < long; k++) {
      const t = k / long; at = (at + f * (1 + up * Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.8)) * (1 + 0.015 * Math.sin(k / HALF * TAU * shake)) / HALF * 1024) % 1024;
      const a = Math.floor(at); out[(from + k) % size] += (table[a] + (table[a + 1] - table[a]) * (at - a)) * loud * Math.sin(Math.PI * t) ** 1.5;
    }
  }
  // Everyone farther away: a low, soft rush of air, swelling a little (twice around, so that it joins up with itself)
  let a = 0, b = 0, c = 0;
  for (let k = 0; k < size * 2; k++) { a += (Math.random() * 2 - 1 - a) * 0.22; b += (a - b) * 0.22; c += (b - c) * 0.06; const join = Math.min(1, (k % size) / 4000); out[k % size] += (b - c) * 2.5 * (k < size ? Math.sqrt(1 - join) * (k < 4000 ? 1 : 0) : 1) * (k >= size ? Math.sqrt(join) : 1); }
  return Float32Array.from({ length: size * 2 }, (_, k) => (k & 1 ? (out[k >> 1] + out[((k >> 1) + 1) % size]) / 2 : out[k >> 1]));
};
const LOOPS = {
  crowd: [() => crowd(5, 150), 1, 3400],
  engine: [() => looped(0.5, (t) => { const p = (t * 60) % 1, q = (t * 30) % 1; return Math.exp(-p * 5) * (q < 0.5 ? 1 : 0.65) * (1 + 0.5 * Math.sin(TAU * 420 * t)) + 0.28 * Math.sin(TAU * 120 * t) + 0.12 * Math.sin(TAU * 240 * t) - 0.2; }), 1, 1900], // putt putt putt
  dirt: [() => smooth(rumble(1.2, 0.09)), 1, 900],
  skid: [() => { // tires scrubbing sideways: a low, gritty rasp that catches and slips many times a second, and no clear note to it
    let slow = 0, body = 0, ring = 0, edge = 0, turn = 0, grip = 0, beat = 0;
    return smooth(looped(1.5, () => {
      const noise = Math.random() * 2 - 1;
      if ((beat -= 1 / RATE) <= 0) { beat = 0.026 + Math.random() * 0.012; grip = 1; } // (each time it lets go)
      grip *= 0.9984; slow += (Math.random() * 2 - 1) * 0.02 - slow * 0.0006;
      ring += 0.15 * (noise - ring * 0.42 - body); body += 0.15 * ring; // a rush of air around 750 Hz
      edge += (noise - edge) * 0.3;
      turn += (290 * (1 + 0.12 * slow + 0.25 * grip)) / RATE;
      return (body * 1.1 + edge * 0.55 + 0.3 * (((turn % 1) * 2 - 1))) * (0.35 + 0.65 * grip);
    }));
  }, 1, 2600],
  rain: [() => { const r = smooth(rumble(3, 0.55)); for (let n = 0; n < 260; n++) { const at = Math.floor(Math.random() * (r.length - 300)), much = Math.random() * 0.8; for (let k = 0; k < 200; k++) r[at + k] += much * Math.sin(k * (0.35 + much * 0.4)) * Math.exp(-k / 40); } return r; }, 1, 6500],
  hooves: [() => beats(1.2, Array.from({ length: 22 }, (_, n) => [(n / 22) * 1.2 + Math.random() * 0.03, thump(130 + Math.random() * 60, 55, 0.11), 0.5 + Math.random() * 0.5])), 1, 700],
  buzz: [() => looped(1, (t) => ((t * 118) % 1 - 0.5) + 0.7 * ((t * 123) % 1 - 0.5) + 0.3 * Math.sin(TAU * 236 * t)), 1, 1500], // the drone's propellers
  beam: [() => looped(1, (t) => Math.sin(TAU * 520 * t + 20 * Math.sin(TAU * 7 * t)) + 0.4 * Math.sin(TAU * 783 * t + 30 * Math.sin(TAU * 7 * t))), 1, 3000],
  freezer: [() => looped(1, (t) => Math.sin(TAU * 60 * t) + 0.6 * Math.sin(TAU * 120 * t) + 0.25 * Math.sin(TAU * 240 * t) + 0.35 * Math.sin(TAU * 361 * t) * (0.6 + 0.4 * Math.sin(TAU * 3 * t))), 1, 1200],
};

// ---- The effects ----
// play.tone = a beep that can slide, play.noise = a whoosh or a crunch, play.note = an instrument.
// The first number is when, in seconds
const run = (play, notes, gap, on, vol, long = 0.12) => notes.forEach((n, i) => n && play.note(i * gap, on, n, long, vol));
const EFFECTS = {
  // Menus
  move: (p) => { p.note(0, 'tap', 79, 0.03, 0.3); p.note(0.03, 'tap', 84, 0.03, 0.22); },
  pick: (p) => { run(p, [72, 79, 84], 0.045, 'tap', 0.36, 0.05); p.note(0.09, 'bell', 96, 0.3, 0.22); },
  back: (p) => run(p, [79, 72, 67], 0.045, 'tap', 0.3, 0.05),
  on: (p) => { p.note(0, 'marimba', 76, 0.1, 0.6); p.note(0.07, 'marimba', 83, 0.2, 0.6); },
  off: (p) => { p.note(0, 'marimba', 83, 0.1, 0.6); p.note(0.07, 'marimba', 76, 0.2, 0.6); },
  nope: (p) => { p.tone(0, { f: 150, to: 135, time: 0.09, vol: 0.2 }); p.tone(0.11, { f: 130, to: 110, time: 0.14, vol: 0.2 }); },
  erase: (p) => { p.noise(0, { f: 3000, to: 300, time: 0.35, vol: 0.4 }); run(p, [76, 71, 66, 61, 54], 0.06, 'tap', 0.28, 0.06); p.drum(0.36, 'k', 0.7); },
  start: (p) => { run(p, [67, 72, 76, 79, 84], 0.07, 'kalimba', 0.6, 0.3); p.note(0.35, 'glass', 88, 0.6, 0.35); },
  pause: (p) => { p.note(0, 'marimba', 84, 0.1, 0.7); p.note(0.09, 'marimba', 79, 0.1, 0.7); p.note(0.18, 'marimba', 84, 0.1, 0.7); },
  resume: (p) => { p.note(0, 'marimba', 79, 0.1, 0.7); p.note(0.09, 'marimba', 84, 0.2, 0.7); },
  tick: (p) => p.note(0, 'tap', 88, 0.03, 0.2),
  tally: (p) => { p.note(0, 'bell', 84, 0.3, 0.45); p.note(0.07, 'bell', 91, 0.4, 0.45); },
  // The race
  count: (p) => { p.note(0, 'pulse', 67, 0.2, 0.5); p.note(0, 'marimba', 67, 0.3, 0.8); p.drum(0, 'w', 0.7); p.drum(0, 'k', 0.6); },
  green: (p) => { for (const [n, v] of [[79, 0.5], [84, 0.42], [88, 0.36]]) p.note(0, 'brass', n, 0.55, v); p.note(0, 'pulse', 91, 0.4, 0.3); p.note(0, 'bell', 96, 0.5, 0.3); },
  lap: (p) => { run(p, [79, 84, 88], 0.08, 'bell', 0.6, 0.3); p.drum(0, 'b', 0.6); },
  final: (p) => { // its own little fanfare: the song waits for it, then comes back faster
    run(p, [72, 72, 72, 76, 0, 72, 76, 79], 0.085, 'brass', 0.55, 0.08); run(p, [67, 67, 67, 72, 0, 67, 72, 76], 0.085, 'brass', 0.36, 0.08);
    for (const [n, v] of [[84, 0.55], [79, 0.4], [76, 0.4]]) p.note(0.72, 'brass', n, 0.5, v);
    for (let n = 0; n < 8; n++) p.drum(n * 0.085, 's', 0.35 + n * 0.06);
    for (const at of [0.72, 0.9, 1.08]) p.drum(at, 'b', 0.8); p.drum(0.72, 'x', 0.8); p.drum(0.72, 'k', 1);
  },
  finish: (p) => { p.drum(0, 'x', 1); p.drum(0, 'k', 1); for (let n = 0; n < 7; n++) p.noise(0.05 + n * 0.09, { f: 1000 + n * 160, to: 1500, time: 0.4, vol: 0.12, q: 1.5 }); }, // a crowd going haaaa
  wrong: (p) => { p.tone(0, { f: 208, time: 0.16, vol: 0.2 }); p.tone(0.2, { f: 156, time: 0.24, vol: 0.2 }); },
  record: (p) => { run(p, [79, 84, 88, 91, 96, 100], 0.07, 'bell', 0.6, 0.5); run(p, [79, 84, 88, 91, 96, 100], 0.07, 'pulse', 0.2, 0.06); },
  trophy: (p) => { run(p, [72, 76, 79, 84, 88, 91, 96], 0.06, 'bell', 0.55, 0.6); p.drum(0.4, 'x', 0.7); },
  // Driving
  hop: (p) => p.tone(0, { f: 260, to: 620, time: 0.11, vol: 0.14 }),
  land: (p) => { p.drum(0, 'k', 0.35); p.noise(0, { f: 700, to: 250, time: 0.09, vol: 0.25 }); },
  charged: (p) => { p.note(0, 'pulse', 84, 0.04, 0.3); p.note(0.045, 'pulse', 91, 0.09, 0.3); p.note(0.045, 'bell', 96, 0.3, 0.3); },
  boost: (p) => { p.noise(0, { f: 700, to: 5200, time: 0.7, vol: 0.55, q: 0.7, a: 0.05 }); run(p, [79, 84, 88, 91, 96], 0.032, 'pulse', 0.32, 0.05); p.tone(0, { f: 260, to: 1040, time: 0.5, vol: 0.1, wave: 'sawtooth', low: 3000, a: 0.03 }); }, // fwoosh, and a little zip upwards
  bump: (p) => { p.drum(0, 'k', 0.6); p.tone(0, { f: 420, to: 190, time: 0.12, vol: 0.25, wave: 'triangle' }); },
  crash: (p) => { p.drum(0, 'k', 0.9); p.noise(0, { f: 1100, to: 200, time: 0.2, vol: 0.6 }); p.drum(0.02, 'w', 0.6); },
  putback: (p) => run(p, [60, 64, 67, 72, 76], 0.05, 'marimba', 0.5, 0.1),
  smash: (p) => { p.noise(0, { f: 5200, to: 2400, time: 0.25, vol: 0.5 }); run(p, [98, 93, 101, 95, 90], 0.035, 'bell', 0.4, 0.15); p.drum(0, 'k', 0.6); }, // crockery
  squish: (p) => { p.noise(0, { f: 420, to: 1500, time: 0.22, vol: 0.5, q: 3 }); p.tone(0, { f: 240, to: 560, time: 0.2, vol: 0.16, wave: 'sine', wave2: 24 }); },
  // Butter Canyon
  melt: (p) => { p.noise(0, { f: 300, to: 1300, time: 1.1, vol: 0.5, q: 1.2, a: 0.3 }); p.tone(0, { f: 520, to: 150, time: 1, vol: 0.2, wave: 'sine', wave2: 6 }); for (const [at, f] of [[0.5, 700], [0.72, 560], [0.9, 820], [1.06, 640]]) p.tone(at, { f, to: f * 1.9, time: 0.06, vol: 0.2, wave: 'sine' }); }, // the whole canyon goes soft, and starts to drip
  splat: (p) => { p.drum(0, 'm', 0.9); p.noise(0, { f: 800, to: 200, time: 0.24, vol: 0.7, q: 0.9 }); p.tone(0.04, { f: 330, to: 120, time: 0.2, vol: 0.2, wave: 'sine' }); }, // a soft lump landing
  glide: (p) => { p.noise(0, { f: 500, to: 2600, time: 0.5, vol: 0.4, q: 1.4, a: 0.08 }); p.tone(0, { f: 330, to: 880, time: 0.42, vol: 0.14, wave: 'sine', a: 0.05 }); },
  berryhit: (p) => { p.drum(0, 'k', 0.9); p.tone(0, { f: 190, to: 620, time: 0.26, vol: 0.3, wave: 'sine', wave2: 16 }); p.noise(0.03, { f: 1200, to: 400, time: 0.2, vol: 0.5, q: 1.5 }); }, // boing, and some juice
  splathit: (p) => { p.noise(0, { f: 1000, to: 220, time: 0.4, vol: 0.7, q: 0.8 }); p.tone(0, { f: 620, to: 160, time: 0.45, vol: 0.26, wave: 'sine', wave2: 10 }); p.drum(0, 'm', 0.8); },
  splash: (p) => { p.noise(0, { f: 1500, to: 600, time: 0.4, vol: 0.5, q: 0.8 }); for (let n = 0; n < 3; n++) p.tone(0.08 + n * 0.09, { f: 500 + n * 120, to: 1000 + n * 150, time: 0.06, vol: 0.2, wave: 'sine' }); },
  // Item boxes
  box: (p) => { p.noise(0, { f: 5000, to: 1500, time: 0.18, vol: 0.4 }); run(p, [84, 88, 91, 96], 0.03, 'bell', 0.4, 0.2); },
  spin: (p, n = 0) => p.note(0, 'marimba', [72, 76, 79, 84, 81, 77][n % 6] + 7, 0.05, 0.42),
  got: (p) => { p.note(0, 'pulse', 79, 0.05, 0.36); p.note(0.06, 'pulse', 84, 0.05, 0.36); p.note(0.12, 'pulse', 91, 0.16, 0.36); p.note(0.12, 'bell', 91, 0.4, 0.35); },
  // Using each item, and what it does to whoever it hits
  milk: (p) => { for (let n = 0; n < 5; n++) p.tone(n * 0.07, { f: 300 + (n % 2) * 90, to: 620 + n * 40, time: 0.06, vol: 0.4, wave: 'sine' }); p.noise(0.34, { f: 900, to: 350, time: 0.25, vol: 0.5 }); }, // glug glug splat
  milkhit: (p) => { p.noise(0, { f: 2600, to: 350, time: 0.35, vol: 0.65, q: 0.8 }); p.tone(0, { f: 900, to: 180, time: 0.5, vol: 0.3, wave: 'sine', wave2: 9 }); p.tone(0.3, { f: 500, to: 900, time: 0.08, vol: 0.2, wave: 'sine' }); },
  patty: (p) => { for (let n = 0; n < 5; n++) p.noise(n * 0.085, { f: 1700 - n * 130, to: 700, time: 0.08, vol: 0.5 - n * 0.07, q: 2.5 }); p.tone(0, { f: 300, to: 900, time: 0.14, vol: 0.14 }); }, // fwip fwip fwip
  pattyhit: (p) => { p.noise(0, { f: 700, to: 180, time: 0.18, vol: 0.9, q: 0.7 }); p.drum(0, 'k', 1); p.noise(0.08, { f: 6500, to: 5000, time: 0.7, vol: 0.26, q: 0.7 }); }, // slap, then a sizzle
  sauce: (p) => { p.tone(0, { f: 340, to: 150, time: 0.12, vol: 0.22, wave: 'sawtooth', low: 1400 }); p.noise(0.1, { f: 400, to: 3800, time: 0.9, vol: 0.75, q: 0.6, a: 0.05 }); p.tone(0.1, { f: 110, to: 440, time: 0.8, vol: 0.2, wave: 'sawtooth', low: 1800 }); },
  lasso: (p) => { for (let n = 0; n < 4; n++) p.noise(n * 0.12, { f: 800, to: 2400, time: 0.11, vol: 0.42, q: 3, a: 0.05 }); run(p, [67, 72, 76, 79], 0.07, 'banjo', 0.6, 0.2); }, // wuh wuh wuh
  lassohit: (p) => { p.noise(0, { f: 4200, to: 1200, time: 0.07, vol: 0.9, q: 0.7 }); p.drum(0, 's', 0.8); p.tone(0.05, { f: 200, to: 900, time: 0.28, vol: 0.26, wave: 'triangle', wave2: 22 }); }, // crack, boing
  cowbell: (p) => { p.drum(0, 'b', 1.4); p.drum(0.1, 'b', 1.1); p.drum(0.2, 'b', 1.5); run(p, [72, 76, 79, 84, 88, 91], 0.05, 'bell', 0.45, 0.3); },
  bellhit: (p) => { // KLONG: a deep thump under a big bell, ringing just for a moment
    p.drum(0, 'k', 1.5); p.drum(0, 'm', 1.3); p.drum(0, 'b', 2.2); p.tone(0, { f: 230, to: 52, time: 0.24, vol: 0.75, wave: 'sine' });
    for (const [f, v, time] of [[392, 0.3, 0.34], [587, 0.26, 0.3], [845, 0.2, 0.24], [1410, 0.12, 0.16]]) p.tone(0.004, { f, to: f * 0.985, time, vol: v, wave: 'triangle' });
    p.tone(0.05, { f: 420, to: 1500, time: 0.16, vol: 0.16, wave: 'triangle' });
  },
  herd: (p) => { run(p, [67, 67, 67, 72, 0, 67, 72], 0.09, 'brass', 0.5, 0.09); p.note(0.63, 'brass', 76, 0.4, 0.5); p.drum(0, 'm', 1); p.drum(0.27, 'm', 1); p.drum(0.63, 'm', 1); }, // the charge
  herdhit: (p) => { for (let n = 0; n < 5; n++) p.drum(n * 0.05, 'm', 1 - n * 0.12); p.noise(0, { f: 500, to: 180, time: 0.35, vol: 0.8 }); },
  bull: (p) => { p.noise(0, { f: 900, to: 300, time: 0.3, vol: 0.6, q: 1.2 }); p.tone(0.05, { f: 210, to: 95, time: 0.6, vol: 0.34, wave: 'sawtooth', low: 900, wave2: 9 }); for (let n = 0; n < 4; n++) p.drum(0.3 + n * 0.09, 'm', 0.6 + n * 0.1); }, // a snort, a bellow, and off it goes
  bullhit: (p) => { p.drum(0, 'm', 1.2); p.drum(0, 'k', 1); p.noise(0, { f: 600, to: 170, time: 0.25, vol: 0.8 }); p.tone(0.05, { f: 240, to: 1300, time: 0.5, vol: 0.2, wave: 'triangle', wave2: 12 }); }, // thud, and up you go
  drone: (p) => { p.tone(0, { f: 90, to: 330, time: 0.8, vol: 0.2, wave: 'sawtooth', low: 1600, a: 0.1 }); for (const at of [0, 0.12, 0.24]) p.note(at, 'pulse', 88, 0.05, 0.3); },
  aim: (p) => p.note(0, 'pulse', 93, 0.05, 0.36),
  locked: (p) => { for (const at of [0, 0.09, 0.18]) p.note(at, 'pulse', 100, 0.06, 0.45); p.tone(0.2, { f: 1700, to: 500, time: 0.5, vol: 0.16, wave: 'triangle' }); }, // and the cleaver whistling down
  cleaver: (p) => { p.drum(0, 'k', 1.2); p.noise(0, { f: 5200, to: 1800, time: 0.12, vol: 0.7 }); p.note(0.01, 'bell', 83, 0.5, 0.5); p.note(0.01, 'bell', 90, 0.4, 0.3); }, // shunk
  cleaverhit: (p) => { p.drum(0, 'm', 1.1); p.tone(0.05, { f: 900, to: 180, time: 0.5, vol: 0.24, wave: 'triangle', wave2: 14 }); },
  gas: (p) => { for (const [at, f, to, time] of [[0, 150, 118, 0.16], [0.15, 126, 104, 0.12], [0.27, 138, 74, 0.5]]) { p.tone(at, { f, to, time, vol: 0.34, wave: 'sawtooth', low: 1000, wave2: 21 }); p.tone(at, { f: f * 2.02, to: to * 2.02, time, vol: 0.12, wave: 'square', low: 1300, wave2: 21 }); } }, // pbbbt
  stink: (p) => { p.tone(0, { f: 520, to: 250, time: 0.55, vol: 0.24, wave: 'triangle', wave2: 7 }); p.tone(0.05, { f: 390, to: 190, time: 0.55, vol: 0.16, wave: 'triangle', wave2: 8 }); }, // a queasy slide down
  clang: (p, n = 0) => p.note(0, 'cowbell', n % 2 ? 75.6 : 76, 0.6, 0.8 * 0.85 ** n), // clonk, clonk, clonk, as it swings
  clanghit: (p) => { p.drum(0, 'm', 1); p.tone(0.03, { f: 300, to: 760, time: 0.24, vol: 0.24, wave: 'triangle', wave2: 13 }); },
  clanged: (p) => { p.drum(0, 'k', 1); p.drum(0.02, 'b', 1.4); p.tone(0.02, { f: 760, to: 150, time: 0.35, vol: 0.24, wave: 'triangle' }); }, // whatever was coming at you, knocked out of the air
  // Traffic, and the pads in the tunnel
  honk: (p) => { for (const [at, time] of [[0, 0.12], [0.18, 0.3]]) for (const f of [349, 440]) p.tone(at, { f, time, vol: 0.2, wave: 'sawtooth', low: 1700, a: 0.01 }); },
  carhit: (p) => { p.drum(0, 'k', 1.3); p.drum(0, 'm', 1); p.noise(0, { f: 900, to: 200, time: 0.22, vol: 0.7 }); p.tone(0.04, { f: 330, to: 120, time: 0.35, vol: 0.24, wave: 'triangle' }); },
  pad: (p) => { run(p, [76, 83, 88], 0.045, 'pulse', 0.34, 0.06); p.noise(0, { f: 700, to: 4200, time: 0.45, vol: 0.45, q: 0.7, a: 0.03 }); },
  bog: (p) => p.tone(0, { f: 330, to: 90, time: 0.35, vol: 0.26, wave: 'sawtooth', low: 1100, wave2: 12 }),
  swap: (p) => { p.note(0, 'pulse', 72, 0.05, 0.3); p.note(0.08, 'pulse', 79, 0.08, 0.3); },
  // Things that happen on the tracks
  thunder: (p) => { for (let n = 0; n < 4; n++) p.noise(0.08 + n * 0.3 + Math.random() * 0.1, { type: 'lowpass', f: 620 - n * 80, to: 110, time: 2 - n * 0.2, vol: 1.3 - n * 0.2, q: 0.6, a: 0.14 }); },
  rumbles: (p) => { for (let n = 0; n < 3; n++) p.noise(n * 0.3 + Math.random() * 0.1, { type: 'lowpass', f: 330, to: 100, time: 2, vol: 0.9 - n * 0.2, q: 0.6, a: 0.3 }); }, // far away
  powerdown: (p) => { p.tone(0.25, { f: 440, to: 28, time: 1.4, vol: 0.24, wave: 'sawtooth', low: 1600 }); p.tone(0.25, { f: 223, to: 20, time: 1.5, vol: 0.16 }); p.drum(0.2, 'm', 0.9); },
  shutter: (p) => { // a motor hauls the door up, its slats rolling past, then it stops with a clunk and cold air pours out
    p.drum(0, 'm', 0.8); p.note(0, 'bell', 64, 0.3, 0.25);
    p.tone(0.05, { f: 62, to: 118, time: 1.35, vol: 0.34, wave: 'sawtooth', low: 700, a: 0.12 }); p.tone(0.05, { f: 124.6, to: 237, time: 1.35, vol: 0.12, wave: 'sawtooth', low: 1100, a: 0.12 });
    for (let n = 0; n < 15; n++) p.noise(0.12 + n * 0.09, { f: 520 + n * 26, to: 300, time: 0.07, vol: 0.55, q: 1.6 });
    p.drum(1.46, 'k', 1.2); p.drum(1.46, 'm', 1); p.note(1.46, 'bell', 57, 0.5, 0.35);
    p.noise(1.2, { f: 1800, to: 700, time: 1.3, vol: 0.4, q: 0.5, a: 0.35 });
  },
  vent: (p) => { p.noise(0, { f: 2800, to: 5200, time: 0.7, vol: 0.5, q: 0.5, a: 0.03 }); },
  // The rodeo: hooves coming down, the chute's gate, boots, and the crowd as the rider comes off
  stomp: (p) => { p.drum(0, 'm', 1.5); p.drum(0.015, 'k', 1.1); p.tone(0, { f: 74, to: 34, time: 0.5, vol: 0.5 }); p.noise(0.02, { type: 'lowpass', f: 420, to: 110, time: 0.4, vol: 0.9, q: 0.6 }); },
  stomphit: (p) => { p.drum(0, 'm', 1.3); p.noise(0, { f: 420, to: 160, time: 0.22, vol: 0.7 }); p.tone(0.05, { f: 700, to: 140, time: 0.5, vol: 0.24, wave: 'triangle', wave2: 14 }); },
  cuphit: (p) => { p.drum(0, 'z', 1.1); p.tone(0.02, { f: 300, to: 620, time: 0.2, vol: 0.22, wave: 'triangle' }); p.noise(0.05, { f: 1100, to: 420, time: 0.35, vol: 0.5, q: 0.8 }); },
  boothit: (p) => { p.drum(0, 'z', 1.3); p.drum(0, 'k', 0.9); p.tone(0.04, { f: 520, to: 190, time: 0.35, vol: 0.24, wave: 'triangle', wave2: 12 }); },
  boot: (p) => { p.drum(0, 'z', 0.8); p.drum(0, 'k', 0.5); p.note(0.03, 'bell', 91, 0.08, 0.07); }, // (with a little jingle)
  chute: (p) => { p.drum(0, 'm', 0.9); p.note(0, 'bell', 62, 0.4, 0.3); p.tone(0.05, { f: 210, to: 340, time: 0.5, vol: 0.1, wave: 'sawtooth', low: 900, a: 0.1 }); p.drum(0.58, 'k', 1); p.note(0.58, 'bell', 57, 0.4, 0.3); },
  // The cheese factory: presses coming down, blocks set down, running into one, and the machines with opinions
  press: (p) => { p.noise(0, { f: 2400, to: 900, time: 0.16, vol: 0.25, q: 0.7 }); p.drum(0.02, 'm', 1.4); p.drum(0.02, 'k', 1.1); p.note(0.02, 'bell', 47, 0.5, 0.35); p.noise(0.12, { f: 3200, to: 1500, time: 0.5, vol: 0.22, q: 0.6, a: 0.06 }); }, // (and a hiss of air)
  thud: (p) => { p.drum(0, 'z', 1); p.drum(0, 'm', 0.5); p.noise(0, { type: 'lowpass', f: 500, to: 160, time: 0.14, vol: 0.5 }); },
  cheesehit: (p) => { p.drum(0, 'z', 1.2); p.noise(0, { f: 700, to: 260, time: 0.2, vol: 0.7, q: 1.2 }); p.tone(0.03, { f: 380, to: 150, time: 0.3, vol: 0.24, wave: 'triangle', wave2: 11 }); },
  presshit: (p) => { p.drum(0, 'm', 1.3); p.noise(0, { f: 420, to: 160, time: 0.22, vol: 0.7 }); p.tone(0.05, { f: 800, to: 120, time: 0.55, vol: 0.24, wave: 'triangle', wave2: 16 }); },
  slice: (p) => { p.tone(0, { f: 620, to: 840, time: 0.5, vol: 0.12, wave: 'triangle', low: 1800, a: 0.12 }); p.noise(0, { f: 2600, to: 1800, time: 0.5, vol: 0.12, q: 2, a: 0.15 }); }, // a blade going by, whirring
  slicehit: (p) => { p.drum(0, 'z', 1.2); p.note(0, 'bell', 79, 0.25, 0.3); p.tone(0.04, { f: 700, to: 170, time: 0.4, vol: 0.24, wave: 'triangle', wave2: 14 }); },
  weighed: (p) => { p.note(0, 'bell', 84, 0.25, 0.5); p.note(0.09, 'bell', 91, 0.35, 0.5); },
  heavy: (p) => { p.note(0, 'pulse', 55, 0.16, 0.5); p.note(0.2, 'pulse', 50, 0.3, 0.5); },
  wind: (p) => { p.drum(0, 'w', 0.9); p.drum(0.05, 'k', 0.6); for (let n = 0; n < 9; n++) p.tone(0.1 + n * 0.075, { f: 420 * 1.14 ** n, to: 560 * 1.15 ** n, time: 0.07, vol: 0.12, wave: 'triangle', low: 3600, a: 0.012 }); }, // a button going down, and tape winding up to speed
  alarm: (p) => { for (let n = 0; n < 3; n++) { p.tone(n * 0.52, { f: 520, to: 780, time: 0.26, vol: 0.2, low: 2200, a: 0.03 }); p.tone(n * 0.52 + 0.26, { f: 780, to: 520, time: 0.24, vol: 0.2, low: 2200, a: 0.02 }); } },
  firework: (p) => { p.drum(0, 'm', 0.5); p.drum(0.07, 'k', 0.35); }, // a soft thud, from far away
  lights: (p) => { p.drum(0, 'k', 1); p.drum(0, 'm', 0.8); p.drum(0.3, 'k', 0.8); }, // the floodlights slam on
  launch: (p) => { p.tone(0, { f: 200, to: 1300, time: 0.35, vol: 0.18 }); p.noise(0, { f: 900, to: 5000, time: 0.5, vol: 0.5, q: 0.7 }); },
  beef: (p) => { p.drum(0, 'm', 0.9); p.noise(0, { f: 420, to: 170, time: 0.2, vol: 0.8 }); p.note(0.03, 'bell', 71, 0.2, 0.2); }, // a swinging side of beef, on a chain
  dinner: (p) => { for (let n = 0; n < 9; n++) p.note(n * 0.085, 'bell', n % 2 ? 88 : 84, 0.4, 0.62); }, // the dinner triangle
  reach: (p) => { p.noise(0, { f: 280, to: 1300, time: 1.35, vol: 0.55, q: 1.4, a: 0.8 }); p.tone(0, { f: 700, to: 210, time: 1.4, vol: 0.12, wave: 'triangle', a: 0.2 }); },
  served: (p) => { p.drum(0, 'k', 1.2); p.noise(0, { f: 500, to: 160, time: 0.2, vol: 0.8 }); p.note(0.01, 'bell', 91, 0.3, 0.5); p.note(0.05, 'bell', 86, 0.3, 0.35); p.note(0.11, 'bell', 91, 0.2, 0.2); }, // a plate landing
  comet: (p) => p.tone(0, { f: 1900, to: 320, time: 1.35, vol: 0.16, wave: 'triangle', a: 0.3 }),
  impact: (p) => { p.noise(0, { type: 'lowpass', f: 1500, to: 80, time: 0.8, vol: 1.1, q: 0.7 }); p.drum(0, 'm', 1.1); p.tone(0.05, { f: 420, to: 900, time: 0.12, vol: 0.25, wave: 'sine' }); p.tone(0.16, { f: 500, to: 1100, time: 0.1, vol: 0.18, wave: 'sine' }); },
  shower: (p) => { run(p, [100, 96, 93, 91, 88, 84, 81, 79], 0.07, 'bell', 0.42, 0.5); p.noise(0, { f: 6000, to: 900, time: 1, vol: 0.3, a: 0.1 }); },
  falling: (p) => p.tone(0, { f: 1500, to: 130, time: 1.1, vol: 0.2, wave: 'triangle', wave2: 7 }),
  rescue: (p) => { p.tone(0, { f: 2100, to: 800, time: 0.4, vol: 0.12, wave: 'sine', a: 0.03, wave2: 14 }); p.tone(1.25, { f: 480, to: 2600, time: 0.5, vol: 0.14, wave: 'sine', a: 0.05, wave2: 16 }); }, // a saucer swoops in, and zips off again (its hum in between is the beam)
  // The two UFOs over the split: one powers up, it pulls someone in, and throws them out again
  saucer: (p) => { for (let n = 0; n < 6; n++) p.tone(n * 0.3 - n * n * 0.012, { f: 620 + n * 70, to: 760 + n * 90, time: 0.1, vol: 0.12, wave: 'sine' }); },
  abduct: (p) => { p.tone(0, { f: 260, to: 1900, time: 0.8, vol: 0.2, wave: 'sine', a: 0.03, wave2: 15 }); p.tone(0, { f: 130, to: 950, time: 0.8, vol: 0.1, wave: 'triangle', a: 0.03, wave2: 15 }); p.note(0.8, 'marimba', 84, 0.1, 0.4); },
  spat: (p) => { p.noise(0, { f: 500, to: 1700, time: 0.12, vol: 0.5, q: 1.2 }); p.tone(0, { f: 1100, to: 240, time: 0.5, vol: 0.16, wave: 'triangle' }); },
};
const LEVELS = { // evens them out: how loud each one should be in the game
  stomp: 0.6, stomphit: 0.95, cuphit: 2, boothit: 1.4, boot: 1, chute: 0.9, firework: 0.5, lights: 0.9,
  melt: 1.2, splat: 0.85, glide: 1.3, berryhit: 1.1, splathit: 0.85,
  press: 0.75, thud: 1.4, cheesehit: 2.1, presshit: 1, slice: 0.9, slicehit: 1.2, weighed: 0.9, heavy: 2, alarm: 0.8, wind: 0.8,
  gas: 1.5, stink: 1.3, clang: 1.3, clanghit: 0.9, clanged: 1,
  honk: 1.1, carhit: 0.9, pad: 2.1, bog: 1.3, swap: 1.9,
  bull: 0.65, bullhit: 0.8, drone: 1.9, aim: 2.9, locked: 2.2, cleaver: 1.1, cleaverhit: 1.1,
  saucer: 1.9, abduct: 2, spat: 2.2, tick: 6.84, move: 4.57, pick: 1.78, back: 2.88, nope: 1.19, on: 0.7, off: 0.76, erase: 1.05, start: 0.68, pause: 0.62, resume: 0.58, tally: 0.81, hop: 2.07, land: 1.58, charged: 1.58, boost: 1.52, bump: 1.62, crash: 1.78, putback: 0.63, box: 0.98, spin: 0.95, got: 1.7, milk: 1.05, milkhit: 1.19, patty: 3.8, pattyhit: 1.86, sauce: 1.84, lasso: 1.4, lassohit: 2.19, cowbell: 0.98, bellhit: 1.3, herd: 0.76, herdhit: 0.58, thunder: 2.09, rumbles: 2.24, powerdown: 0.64, shutter: 0.8, vent: 1.4, launch: 1.64, beef: 1.0, dinner: 0.63, reach: 1.57, served: 1.08, comet: 0.97, impact: 0.88, shower: 0.72, falling: 1.14, rescue: 1.9, count: 1.07, green: 1.38, lap: 0.73, final: 0.91, finish: 1.33, wrong: 1.16, record: 0.66, trophy: 0.66, smash: 1.6, squish: 1.6, splash: 1.6,
};
const HEAD_START = 0.03; // an effect begins this long after it's asked for (seconds), so a phone has time to get it ready
const QUIET = { spin: 0.03, bump: 0.12, crash: 0.2, box: 0.05, land: 0.1 }; // the least time between two of the same, in seconds

export const createSound = (settings, given) => {
  let key = 0, ringing = 0, chores = [], ctx = given || null, out, music, effects, echo, duck, noises, wobbler, asked = -1e9, timer = 0, song = null, muffled = false, doubtful = false, moved = [0, 0], asleep = 0;
  const made = new Map(), last = {}, loops = {};
  const once = (key, build) => { if (!made.has(key)) made.set(key, build()); return made.get(key); };
  const buffer = (data) => { const b = ctx.createBuffer(1, data.length, RATE); b.getChannelData(0).set(data); return b; };
  const gain = (level, to) => { const g = ctx.createGain(); g.gain.value = level; g.connect(to); return g; };
  const panned = (pan, to) => { if (!pan || !ctx.createStereoPanner) return to; const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(to); return p; };

  const FULL = 0.72;
  const build = () => {
    ctx.onstatechange = () => { if (ctx?.state === 'interrupted') doubtful = true; }; // (a phone call, another app's sound)
    const squash = ctx.createDynamicsCompressor(); // keeps a loud moment from crackling
    Object.assign(squash.threshold, { value: -14 }); squash.ratio.value = 5; squash.attack.value = 0.004; squash.release.value = 0.16;
    // Peaks the squash was too slow for are rounded off rather than cut flat, which would crackle
    const round = ctx.createWaveShaper(), soft = (x) => Math.sign(x) * (Math.abs(x) < 0.75 ? Math.abs(x) : 0.75 + 0.23 * Math.tanh((Math.abs(x) - 0.75) / 0.23));
    round.curve = Float32Array.from({ length: 4097 }, (_, n) => soft((n / 2048 - 1) * 2)); round.connect(ctx.destination); // (reads up to twice full loudness)
    squash.connect(gain(0.5, round));
    out = gain(FULL, squash);
    duck = ctx.createBiquadFilter(); duck.type = 'lowpass'; duck.frequency.value = 18000; duck.connect(out);
    music = gain(settings.music ? 0.62 : 0, duck);
    effects = gain(settings.effects ? 0.9 : 0, out);
    // The echo: what goes in comes back quieter and duller, a few times
    const makeEcho = (to) => { const send = ctx.createGain(), delay = ctx.createDelay(1), dull = ctx.createBiquadFilter(), again = ctx.createGain(); delay.delayTime.value = 0.21; dull.type = 'lowpass'; dull.frequency.value = 2600; again.gain.value = 0.34; send.connect(delay); delay.connect(dull); dull.connect(again); again.connect(delay); dull.connect(gain(0.6, to)); return send; };
    echo = { music: makeEcho(music), effects: makeEcho(effects) };
    noises = buffer(hiss(2, 1e9));
    wobbler = ctx.createOscillator(); wobbler.frequency.value = 5.6; wobbler.start();
  };

  // A slow phone can be late with a note. Then it starts now, from silence: joining it partway is a click
  const soon = (due) => Math.max(due, ctx.currentTime + 0.004);
  // One note on an instrument
  const note = (to, due, name, pitch, seconds, vol, wail) => {
    const kind = INSTRUMENTS[name], base = kind.bases.reduce((a, b) => (Math.abs(b - pitch) < Math.abs(a - pitch) ? b : a));
    const f = kind.loop ? Math.round(hz(base)) : hz(base), wave = once(`${name}${base}`, () => buffer(tidy(kind.make(f), !kind.loop))), when = soon(due);
    const source = ctx.createBufferSource(), level = ctx.createGain(), speed = hz(pitch) / f, [rise, fall, held, let_go] = kind.env || [0.002, 0.1, 1, 0.12], end = when + Math.max(seconds, rise + 0.01), peak = vol * kind.vol;
    source.buffer = wave; source.loop = !!kind.loop;
    source.playbackRate.setValueAtTime(speed * (kind.glide || 1), when);
    if (wail && seconds > 0.28) { source.playbackRate.setValueAtTime(speed * 0.72, when); source.playbackRate.linearRampToValueAtTime(speed * 1.1, when + 0.11); source.playbackRate.linearRampToValueAtTime(speed, when + 0.24); }
    else if (kind.glide) source.playbackRate.exponentialRampToValueAtTime(speed, when + 0.06);
    if (kind.vibrato && seconds > 0.28) { const depth = ctx.createGain(); depth.gain.value = 0; depth.gain.setValueAtTime(0, when + 0.16); depth.gain.linearRampToValueAtTime(speed * kind.vibrato * 0.0595, when + 0.4); const from = wobbler; from.connect(depth); depth.connect(source.playbackRate); source.onended = () => from.disconnect(depth); }
    const g = level.gain, stop = kind.loop || kind.env ? end + let_go : when + wave.duration / speed;
    g.value = 0; g.setValueAtTime(0, when); g.linearRampToValueAtTime(peak, when + rise);
    if (kind.loop || kind.env) { const now = end - when < rise + fall ? peak + (peak * held - peak) * ((end - when - rise) / fall) : peak * held; g.linearRampToValueAtTime(now, Math.min(end, when + rise + fall)); g.setValueAtTime(now, end); g.linearRampToValueAtTime(0, stop); }
    if (kind.sweep) { const filter = ctx.createBiquadFilter(), [a, b, c, time] = kind.sweep; filter.type = 'lowpass'; filter.Q.value = 1.2; filter.frequency.setValueAtTime(a, when); filter.frequency.linearRampToValueAtTime(b, when + rise + 0.015); filter.frequency.exponentialRampToValueAtTime(c, when + rise + 0.015 + time); source.connect(filter); filter.connect(level); } else source.connect(level);
    level.connect(to); source.start(when); source.stop(stop + 0.02);
  };
  const drum = (to, when, name, vol, speed = 1) => { const source = ctx.createBufferSource(); source.playbackRate.value = speed; source.buffer = once(`drum ${name}`, () => buffer(tidy(DRUMS[name][0]()))); source.connect(gain(vol * DRUMS[name][1], to)); source.start(when); };

  // ---- Music ----
  // Notes are handed over a moment before they're due, so layers, speed and key can change on the way
  const scoreOf = (name) => { const s = compile(SONGS[name]), steps = Array.from({ length: s.steps }, () => []); for (const n of s.notes) steps[n.at].push(n); return { ...s, steps }; };
  // An old tape: two slow waves in how fast it turns, and the very highest sounds worn off
  const oldTape = (to) => {
    const late = ctx.createDelay(0.1), worn = ctx.createBiquadFilter(), waves = [[0.55, 0.0011], [4.7, 0.00006]].map(([speed, much]) => { const o = ctx.createOscillator(); o.frequency.value = speed; o.connect(gain(much, late.delayTime)); o.start(); return o; });
    late.delayTime.value = 0.012; worn.type = 'lowpass'; worn.frequency.value = 8500; worn.Q.value = 0.5; late.connect(worn); worn.connect(to);
    return { in: late, stop: () => waves.forEach((o) => o.stop()) };
  };
  // A big concrete room: what's left of a clap in it, a little different in each ear
  const room = () => once(`room ${ctx.sampleRate}`, () => { const rate = ctx.sampleRate, b = ctx.createBuffer(2, rate * 1.3, rate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let n = 0, soft = 0; n < d.length; n++) { const t = n / rate; soft += (Math.random() * 2 - 1 - soft) * (0.5 * Math.exp(-t * 2) + 0.08); d[n] = t < 0.012 ? 0 : soft * Math.exp(-t * 4.6); } } return b; });
  // Where on the track you are. The sound of the room eases over, and the next notes are played by that place's instruments
  const place = (name) => {
    if (!ctx || !song?.rooms || song.place === name) return;
    const { tone = 18000, room: wet = 0, echo: much = 1, door } = SONGS[song.name].places[name] || {}, r = song.rooms, now = ctx.currentTime, shut = door && song.place ? 0.25 : 0; // (the doorway closes over the sound a little, for a moment)
    song.place = name;
    r.tone.cancelScheduledValues(now); if (shut) r.tone.setTargetAtTime(door, now, 0.08);
    r.tone.setTargetAtTime(tone, now + shut, 0.4); r.wet.setTargetAtTime(wet, now, 0.4); r.echoes.gain.setTargetAtTime(much, now, 0.4);
  };
  const startSong = (name, { delay = 0.05, from = 0, through } = {}) => { // (through: played from a place on the track instead)
    const score = once(`song ${name}`, () => scoreOf(name));
    const bus = gain(SONGS[name].gain, through || music), parts = {}, tape = SONGS[name].tape && !through ? oldTape(bus) : null, pump = gain(1, tape?.in || bus);
    // A song with places goes through a filter and a room, which change along the way
    let rooms = null;
    if (SONGS[name].places && !through) {
      const tone = ctx.createBiquadFilter(), walls = ctx.createConvolver(), wet = gain(0, music), echoes = gain(1, echo.music);
      tone.type = 'lowpass'; tone.frequency.value = 18000; tone.Q.value = 0.6; walls.buffer = room();
      bus.disconnect(); bus.connect(tone); tone.connect(music); tone.connect(walls); walls.connect(wet); rooms = { tone: tone.frequency, wet: wet.gain, echoes };
    }
    for (const [id, part] of Object.entries(SONGS[name].parts)) { const g = ctx.createGain(); g.gain.value = 0; const to = through ? bus : panned(part.pan, part.pump ? pump : tape?.in || bus); if (part.dirt) { const push = ctx.createWaveShaper(), lean = ctx.createBiquadFilter(), crisp = ctx.createBiquadFilter(); lean.type = 'lowshelf'; lean.frequency.value = 260; lean.gain.value = -10; crisp.type = 'highshelf'; crisp.frequency.value = 2400; crisp.gain.value = 1; push.curve = Float32Array.from({ length: 1025 }, (_, n) => Math.tanh((n / 512 - 1) * part.dirt) / Math.tanh(part.dirt)); g.connect(lean); lean.connect(push); push.connect(crisp); crisp.connect(to); } else g.connect(to); if (part.echo && !through) g.connect(gain(part.echo, rooms?.echoes || echo.music)); parts[id] = g; }
    return { name, score, bus, parts, tape, pump, rooms, step: from ? score.loop : 0, next: ctx.currentTime + delay, layer: 99, speed: 1, shift: 0 };
  };
  const setLayers = (s, quick) => { for (const [id, g] of Object.entries(s.parts)) { const { vol, layer = 0 } = SONGS[s.name].parts[id], level = layer <= s.layer ? vol : 0; if (quick) g.gain.value = level; else g.gain.setTargetAtTime(level, ctx.currentTime, 0.18); } };
  let passer = null; // someone else's golden cowbell, going past
  let special = null; // plays instead of the song for a while. The song goes on silently underneath
  const feed = (until) => { for (const s of [song, special, passer]) if (s) feedOne(s, until); };
  const feedOne = (s, until) => {
    const passing = s === passer, lead = passing && song ? song : s, about = SONGS[lead.name];
    if (lead !== s && s.along !== song) { s.along = song; s.next = song.next; s.step = song.step % 16; } // a bell going past rings in time with the song
    if (s.next < ctx.currentTime - 0.3) s.next = ctx.currentTime + 0.05; // the page was asleep
    while (s.next < until) {
      const sixteenth = 15 / (about.bpm * lead.speed), late = (about.swing && s.step % 2 ? (about.swing - 0.5) * 2 : about.shuffle ? (about.shuffle - 0.5) * [0, 2, 4, 2][s.step % 4] : 0) * sixteenth;
      if (settings.music && !(special && s === song) && !(s === passer && s.vol < 0.01)) for (const n of s.score.steps[s.step]) {
        if (passing) { if (n.drum === 'b') drum(s.parts[n.part], s.next + late, 'b', n.loud * 5, 2 ** ((s.bend || 0) / 12)); continue; } // (only the bell: the song keeps playing)
        if ((about.parts[n.part].layer || 0) > s.layer) continue;
        if (n.drum === 'k') { const g = s.pump.gain, at = Math.max(s.next + late, ctx.currentTime); g.setTargetAtTime(0.3, at, 0.012); g.setTargetAtTime(1, at + 0.07, 0.11); }
        const here = about.places?.[s.place];
        if (n.drum) for (const [name, loud] of here?.hits?.[n.drum] || [[n.drum, 1]]) drum(s.parts[n.part], s.next + late, name, n.loud * loud);
        else for (const [on, loud, up = 0] of here?.as?.[n.part] || [[about.parts[n.part].on, 1]]) note(s.parts[n.part], s.next + late, on, n.note + up + s.shift + (s.bend || 0), n.long * sixteenth * 0.92, n.loud * loud, about.parts[n.part].wail);
      }
      if (s === song && ringing > 0.03 && !settings.music && settings.effects && s.step % 2 === 0) drum(gain(ringing * (s.step % 8 ? 0.8 : 1.3), effects), s.next, 'b', 1); // (with the music off, a golden cowbell is only a cowbell)
      s.next += sixteenth;
      if (++s.step >= s.score.steps.length) s.step = s.score.loop;
    }
  };
  const drop = (s, seconds) => { const g = s.bus.gain; g.cancelScheduledValues(ctx.currentTime); g.setTargetAtTime(0, ctx.currentTime, seconds / 3); setTimeout(() => { s.bus.disconnect(); s.tape?.stop(); }, seconds * 1000 + 600); };
  let wanted = null;
  const playSong = (name, { layer = 99, speed = 1, shift = 0, again = false, delay, from, fade = 0.25, quiet = false } = {}) => {
    wanted = name && { name, layer, speed, shift, from };
    if (!ctx) return;
    if (song && (song.name !== name || again)) { drop(song, fade); song = null; }
    if (!name) return;
    const fresh = !song;
    song ||= startSong(name, { delay, from });
    key = SONGS[name].key || 0;
    Object.assign(song, { layer, speed, shift });
    setLayers(song, fresh);
    if (!quiet) feed(ctx.currentTime + 0.2);
  };

  const instead = (name) => {
    if (!ctx || (special?.name || null) === name) return;
    if (special) drop(special, 0.2);
    special = name ? startSong(name, { delay: 0.12 }) : null;
    if (special) setLayers(special, true);
    makeRoom();
  };
  const makeRoom = () => { // the song steps back for your own golden cowbell
    if (!song) return;
    const level = special ? 0 : 1;
    if (Math.abs(level - (song.level ?? 1)) < 0.03 && !(level === 1 && song.level < 1)) return;
    song.level = level; song.bus.gain.setTargetAtTime(SONGS[song.name].gain * level, ctx.currentTime, 0.08);
  };
  // Set again for every picture: how loud it is from here, which side it's on, whether it's
  // behind you, and how fast it's coming closer (its pitch drops as it goes by, like a siren's)
  const passBy = (heard) => {
    if (!ctx) return;
    if (!heard) { if (passer) { drop(passer, 0.3); passer = null; } return; }
    const now = ctx.currentTime, { vol, pan, behind, closing } = heard;
    if (!passer) {
      const level = gain(0, music), side = ctx.createStereoPanner ? ctx.createStereoPanner() : gain(1, level), dull = ctx.createBiquadFilter();
      dull.type = 'lowpass'; dull.frequency.value = 400; dull.connect(side); if (ctx.createStereoPanner) side.connect(level);
      passer = Object.assign(startSong('golden', { delay: 0.05, through: dull }), { out: level.gain, side: side.pan, dull: dull.frequency, vol: 0 });
      setLayers(passer, true);
    }
    passer.vol = vol; passer.bend = closing;
    passer.out.setTargetAtTime(vol, now, 0.05); passer.side?.setTargetAtTime(pan, now, 0.05);
    passer.dull.setTargetAtTime((350 + 11000 * vol ** 1.6) * (behind ? 0.6 : 1), now, 0.06); // far away, it's duller
  };

  // ---- Effects ----
  const awake = () => ctx && (ctx.state === 'running' || performance.now() - asked < 500 || given);
  const player = (to, start, up) => ({ // (in the key of whatever's playing)
    note: (at, name, pitch, seconds, vol) => note(to, start + at, name, pitch + up, seconds, vol),
    drum: (at, name, vol) => drum(to, start + at, name, vol),
    tone: (at, { f, to: end = f, time, vol, wave = 'square', a = 0.004, low, wave2 }) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = soon(start + at);
      o.type = wave; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(end, t + time);
      g.gain.value = 0; g.gain.setValueAtTime(LOW, t); g.gain.exponentialRampToValueAtTime(vol, t + a); g.gain.setValueAtTime(vol, t + Math.max(a, time * 0.5)); g.gain.exponentialRampToValueAtTime(LOW, t + time);
      if (wave2) { const shake = ctx.createOscillator(), much = gain(f * 0.12, o.frequency); shake.frequency.value = wave2; shake.connect(much); shake.start(t); shake.stop(t + time); } // a wobbling pitch
      if (low) { const l = ctx.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = low; o.connect(l); l.connect(g); } else o.connect(g);
      g.connect(to); o.start(t); o.stop(t + time + 0.02);
    },
    noise: (at, { type = 'bandpass', f, to: end = f, time, vol, q = 1, a = 0.004 }) => {
      const n = ctx.createBufferSource(), l = ctx.createBiquadFilter(), g = ctx.createGain(), t = soon(start + at);
      n.buffer = noises; n.loop = true; l.type = type; l.Q.value = q; l.frequency.setValueAtTime(f, t); l.frequency.exponentialRampToValueAtTime(end, t + time);
      g.gain.value = 0; g.gain.setValueAtTime(LOW, t); g.gain.exponentialRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(LOW, t + time);
      n.connect(l); l.connect(g); g.connect(to); n.start(t, Math.random()); n.stop(t + time + 0.02);
    },
  });
  const effect = (name, { vol = 1, pan = 0, n, delay = 0 } = {}) => {
    if (!awake() || !settings.effects || vol < 0.03) return;
    const now = ctx.currentTime;
    if (now + delay - (last[name] ?? -9) < (QUIET[name] || 0.02)) return;
    last[name] = now + delay;
    const to = gain(vol * LEVELS[name], panned(pan, effects)); to.connect(gain(0.16, echo.effects));
    EFFECTS[name](player(to, now + HEAD_START + delay, key + (song?.shift || 0)), n);
  };
  const moo = (cow, mood, { vol = 1, pan = 0, delay = 0 } = {}) => {
    if (!awake() || !settings.effects || vol < 0.05 || !VOICES[cow]) return;
    const now = ctx.currentTime, mouth = `moo ${cow}`;
    if (now + delay < (last[mouth] ?? -9)) return; // one thing at a time
    const wave = once(`${cow} ${mood}`, () => buffer(voice(cow, mood))), source = ctx.createBufferSource(), to = gain(vol * 0.66, panned(pan, effects));
    last[mouth] = now + delay + wave.duration * 0.7;
    source.buffer = wave; source.playbackRate.value = 0.97 + Math.random() * 0.06;
    source.connect(to); to.connect(gain(0.22, echo.effects)); source.start(now + HEAD_START + delay);
  };
  // A sound that keeps going, set again every frame: how loud, how fast
  const hold = (id, vol, speed = 1, pan = 0) => { // (several of the same: 'engine 1', 'engine 2')
    const name = id.split(' ')[0];
    if (!ctx || (!loops[id] && vol < 0.01)) return;
    let l = loops[id];
    if (!l) {
      const source = ctx.createBufferSource(), dull = ctx.createBiquadFilter(), g = gain(0, effects);
      source.buffer = once(`loop ${name}`, () => buffer(tidy(LOOPS[name][0](), false))); source.loop = true; dull.type = 'lowpass'; dull.frequency.value = LOOPS[name][2];
      const side = id !== name && ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      source.connect(dull); if (side) { dull.connect(side); side.connect(g); } else dull.connect(g);
      source.start(0, Math.random() * 0.4); l = loops[id] = { source, g, side, vol: 0, speed: 1, pan: 0 };
    }
    if (Math.abs(vol - l.vol) > 0.004 || (!vol && l.vol)) { l.vol = vol; l.g.gain.setTargetAtTime(vol, ctx.currentTime, 0.05); }
    if (Math.abs(speed - l.speed) > 0.008) { l.speed = speed; l.source.playbackRate.setTargetAtTime(speed, ctx.currentTime, 0.05); }
    if (l.side && Math.abs(pan - l.pan) > 0.03) { l.pan = pan; l.side.pan.setTargetAtTime(pan, ctx.currentTime, 0.05); }
    if (!vol && !l.quiet) l.quiet = ctx.currentTime; else if (vol) l.quiet = 0;
    if (l.quiet && ctx.currentTime - l.quiet > 1) { l.source.stop(); l.g.disconnect(); delete loops[id]; } // done with it
  };

  // Making a sound for the first time takes a moment, so what a race needs is made ahead, bit by bit
  const chore = () => { const job = chores.shift(); if (job && ctx) job(); };
  const wave = (on, base) => () => { const kind = INSTRUMENTS[on], f = kind.loop ? Math.round(hz(base)) : hz(base); once(`${on}${base}`, () => buffer(tidy(kind.make(f), !kind.loop))); };
  const readyMenus = (cows) => { chores = [...['tap', 'marimba', 'bell'].flatMap((on) => INSTRUMENTS[on].bases.map((b) => wave(on, b))), ...['pick', 'go'].flatMap((mood) => cows.map((cow) => () => once(`${cow} ${mood}`, () => buffer(voice(cow, mood)))))]; };
  const readyUp = (name, cows, finale) => { // (finale: the song for the last stretch, where there is one)
    const songs = finale ? [name, finale] : [name];
    chores = [...songs.map((s) => () => once(`song ${s}`, () => scoreOf(s))), ...songs.flatMap((s) => [...Object.values(SONGS[s].parts).map((p) => p.on), ...Object.values(SONGS[s].places || {}).flatMap((p) => Object.values(p.as || {}).flat().map(([on]) => on))]).filter(Boolean).flatMap((on) => INSTRUMENTS[on].bases.map((b) => wave(on, b))), ...(SONGS[name].places ? [room] : []),
      ...Object.keys(DRUMS).map((d) => () => once(`drum ${d}`, () => buffer(tidy(DRUMS[d][0]())))), ...(finale ? [() => once('loop crowd', () => buffer(tidy(LOOPS.crowd[0](), false)))] : []), ...['hurt', 'taunt'].flatMap((mood) => cows.map((cow) => () => once(`${cow} ${mood}`, () => buffer(voice(cow, mood)))))];
  };

  // After the page has been away, iPhones can leave the old sound system silent for good, even
  // though it says it's running. So the next tap swaps in a new one, and the song carries on from
  // where it was. The old one gets to finish the notes it already has
  const renew = () => {
    const Context = window.AudioContext || window.webkitAudioContext, old = ctx, was = song, left = was ? Math.max(0.05, Math.min(0.25, was.next - old.currentTime)) : 0;
    let fresh;
    try { fresh = new Context(); } catch { return; } // (the old one will have to do)
    old.onstatechange = null; setTimeout(() => old.close().catch(() => {}), 400);
    for (const name in loops) { try { loops[name].source.stop(); } catch { /* already over */ } delete loops[name]; }
    for (const name in last) delete last[name];
    ctx = fresh; song = special = passer = null; doubtful = false; moved = [0, performance.now()];
    build(); api.adjust();
    if (wanted) { playSong(wanted.name, { ...wanted, delay: left, quiet: true }); if (was?.name === wanted.name) song.step = was.step; }
  };
  const stuck = () => { // says it's running, but its clock stands still
    if (ctx.currentTime !== moved[0]) moved = [ctx.currentTime, performance.now()];
    else if (performance.now() - moved[1] > 700) doubtful = true;
  };

  if (given) build();
  const api = {
    // Browsers only allow sound after a tap or a key, so this is called on every one
    wake(ready) {
      if (!ctx) {
        const Context = window.AudioContext || window.webkitAudioContext;
        if (!ready && !Context) return;
        try { ctx = ready || new Context(); build(); } catch { ctx = null; return; }
        if (wanted) playSong(wanted.name, wanted);
      } else if (doubtful && (navigator.userActivation?.isActive ?? true)) renew();
      if (asleep) { clearTimeout(asleep); asleep = 0; out.gain.setTargetAtTime(FULL, ctx.currentTime, 0.02); }
      if (ctx.state !== 'running') { asked = performance.now(); ctx.resume().catch(() => {}); }
      if (!timer) moved[1] = performance.now(), timer = setInterval(() => { if (ctx.state !== 'running') return; stuck(); feed(ctx.currentTime + 0.2); chore(); }, 30);
    },
    sleep(away) { // (away: the whole page is out of sight, so there may be no time left to fade)
      clearInterval(timer); timer = 0;
      if (!ctx) return;
      if (away) doubtful = true;
      for (const name in loops) hold(name, 0);
      clearTimeout(asleep);
      const old = ctx, rest = () => { old.suspend().catch(() => {}); };
      out.gain.setTargetAtTime(0, ctx.currentTime, 0.012); asleep = setTimeout(rest, 90);
      if (away) rest();
    },
    // After a switch in the settings, or when the game is paused
    adjust(pausing = muffled) {
      muffled = pausing;
      if (!ctx) return;
      const now = ctx.currentTime;
      music.gain.setTargetAtTime(settings.music ? (muffled ? 0.34 : 0.62) : 0, now, 0.06);
      effects.gain.setTargetAtTime(settings.effects ? 0.9 : 0, now, 0.03);
      duck.frequency.setTargetAtTime(muffled ? 750 : 18000, now, 0.08);
    },
    // What's being heard right now, for meters and lights that move along with it (see "listen" in songs.js). Null without sound
    pulse() {
      const s = special || song;
      if (!s || ctx?.state !== 'running') return null;
      const sixteenth = 15 / (SONGS[s.name].bpm * s.speed), step = s.step - (s.next - ctx.currentTime) / sixteenth;
      return { song: s.name, ...listen(s.score, step < 0 ? step + s.score.steps.length : step, s.shift) };
    },
    music: playSong, place, effect, moo, hold, readyUp, readyMenus,
    tune(name) { key = SONGS[name].key || 0; }, // the key for effects before a song has begun
    instead, passBy,
    ring(vol) { ringing = vol; },
    hush() { ringing = 0; for (const name in loops) hold(name, 0); },
    get state() { return { context: ctx?.state, song: song && { name: song.name, place: song.place, step: song.step, layer: song.layer, speed: song.speed, shift: song.shift }, special: special?.name, passer: passer && { vol: passer.vol, bend: passer.bend, level: song?.level }, ringing, key, loops: Object.fromEntries(Object.entries(loops).map(([k, l]) => [k, +l.vol.toFixed(2)])), wanted }; },
    test: { feed, solo: (id) => { for (const k in song.parts) if (k !== id) song.parts[k].disconnect(); }, names: { songs: Object.keys(SONGS), effects: Object.keys(EFFECTS), cows: Object.keys(VOICES), moods: Object.keys(MOODS), loops: Object.keys(LOOPS), instruments: Object.keys(INSTRUMENTS) }, note: (...a) => note(effects, ...a) },
  };
  return api;
};
