// BEEFKART. The homepage (index.html, id="beefkart") loads this the first time
// someone opens the game, and calls open() and close() as they come and go.
//
// How the picture is made: most tracks (see tracks.js) are one big painting seen from above, which world.js
// drapes over the ground. Neo Beef City still has a simpler way of its own: for
// every row of the screen below the horizon we work out how far away that strip of
// ground is, and copy the matching line out of the painting, shrunk to fit. That's
// the 1992 trick known as "Mode 7". Karts, trees and barns are flat pictures
// standing on it, drawn bigger or smaller by distance.
import { CELL, KARTS, RACERS, SPRITES } from './sprites.js?v=146';
import { createSound } from './sound.js?v=146';
import { KEYPAD, deleteTime, join, newRoom, sendTime, worldGhost, worldTimes } from './online.js?v=146';
import { AROUND, EDGE, LENS, LETTERS, PIECE, SPACE, STEP, TRACKS, breakOff, buildTrack, clamp, jagged, newCanvas, paintPads, putBack, randomFrom, turnTo } from './tracks.js?v=146';
import { drape } from './world.js?v=146';
import { FIREWORKS, FUSE } from './rodeo.js?v=146'; // (and it adds its track to TRACKS)
import './cheese.js?v=146'; // (so does this one)
import './tape.js?v=146'; // (and this one)
import './butter.js?v=146'; // (and this one)
const VERSION = '?v=146'; // raise them all (here, the nine lines above, sound.js, world.js, rodeo.js, cheese.js, tape.js, butter.js and index.html) after changing the game or its art

// ---- Things to play with ----
const TOP_SPEED = 300;     // units per second (a track is 2048 across)
const PICKUP = 210;        // how hard a kart accelerates
const TURNING = 2.05;      // how sharply karts steer
// How each cow and kart differs, from -2 to 2: [speed, acceleration, handling]. Your cow
// and your kart add up. Heavier cows also shove harder.
const STATS = {
  dietbeef: [0, 0, 0], sirloin: [2, -2, 0], chuck: [1, -1, 0], patty: [-1, 1, 0], tbone: [1, 0, -1], brisket: [0, 1, -1], slider: [-2, 2, 0], mignon: [-1, -1, 2],
  classic: [0, 0, 0], tractor: [-1, 2, -1], burger: [-1, 1, 0], milk: [2, -1, -1], hay: [-1, -1, 2], grill: [1, -1, 0],
};
const PER_POINT = [0.012, 0.09, 0.05]; // how much one point changes speed, acceleration and handling
// engine = how fast everyone goes. cpu = the CPU cows' top speed compared to yours.
// chase = how far they'll slow down to wait for you, or hurry to catch you.
const CLASSES = [
  { name: '50CC', cut: 'RARE', engine: 0.8, cpu: 0.9, chase: [0.86, 1.04] },
  { name: '100CC', cut: 'MEDIUM', engine: 1, cpu: 0.955, chase: [0.9, 1.08] },
  { name: '150CC', cut: 'WELL DONE', engine: 1.2, cpu: 0.99, chase: [0.95, 1.1] },
];
const CPU_MIX = { sirloin: 0.01, chuck: -0.005, patty: 0.02, tbone: -0.015, brisket: 0.01, slider: -0.01, mignon: 0, dietbeef: 0.015 }; // some are a bit better than others
const LAPS = 3; // (a track can have its own number: laps)
const COUNTS = [1, 2, 4, 8, 12, 16]; // how many races a quick race can be
// Items. Each row is a place in the race, first to last: how likely each item is
// there. Leaders get things to defend with, the back of the pack gets the big stuff.
const ITEM_NAMES = ['milk', 'patty', 'sauce', 'lasso', 'bell', 'herd', 'patties', 'sauces', 'goldsauce', 'bull', 'drone', 'gas', 'clang']; // (bell: the golden one. clang: a plain cowbell)
const PLAINER = { patties: 'patty', sauces: 'sauce', goldsauce: 'sauce' }; // what one of these does, each time it's used
const ODDS = [
  [40, 20, 10, 0, 0, 0, 0, 0, 0, 0, 0, 18, 12], // (the hot sauce and the cowbell are for getting out from under the drone)
  [28, 22, 12, 0, 0, 0, 5, 0, 0, 11, 0, 13, 10],
  [16, 16, 15, 12, 0, 0, 9, 3, 0, 13, 0, 8, 9],
  [6, 9, 15, 18, 0, 0, 14, 12, 0, 14, 2, 4, 8],
  [0, 6, 16, 20, 9, 0, 13, 16, 3, 13, 4, 0, 0],
  [0, 2, 10, 18, 18, 5, 8, 18, 8, 8, 5, 0, 0],
  [0, 0, 4, 11, 26, 17, 2, 16, 14, 3, 7, 0, 0],
  [0, 0, 0, 4, 30, 28, 0, 12, 19, 0, 7, 0, 0],
];
// A quick race's own rules (a grand prix always has the first two). FRANTIC: big items for everyone,
// often, with hardly a wait
const FRANTIC = [
  [14, 8, 8, 0, 0, 0, 22, 16, 4, 0, 0, 16, 12],
  [8, 6, 6, 6, 3, 0, 20, 18, 8, 14, 2, 10, 8],
  [4, 4, 6, 8, 8, 3, 18, 18, 12, 16, 6, 6, 6],
  [0, 2, 4, 10, 12, 6, 14, 18, 16, 14, 8, 3, 5],
  [0, 0, 3, 10, 18, 12, 10, 16, 18, 10, 10, 0, 0],
  [0, 0, 0, 8, 22, 18, 6, 14, 20, 6, 10, 0, 0],
  [0, 0, 0, 4, 26, 24, 2, 10, 20, 3, 12, 0, 0],
  [0, 0, 0, 0, 30, 32, 0, 6, 22, 0, 12, 0, 0],
];
const EVERY = 2 ** ITEM_NAMES.length - 1; // every item: one bit for each
const CPUS = [ // how fast they are next to a grand prix's, how much more they hurry to catch you (or less), and how often they dodge
  { name: 'EASY', speed: -0.05, chase: -0.04, wits: 0.25 },
  { name: 'NORMAL', speed: 0, chase: 0, wits: 0.6 },
  { name: 'HARD', speed: 0.035, chase: 0.03, wits: 0.9 },
];
const ITEM_RULES = ['NORMAL', 'FRANTIC', 'CUSTOM'];
const ITEM_WORDS = { milk: 'MILK', patty: 'PATTY', sauce: 'HOT/SAUCE', lasso: 'LASSO', bell: 'GOLDEN/BELL', herd: 'STAMPEDE', patties: 'TRIPLE/PATTIES', sauces: 'TRIPLE/SAUCE', goldsauce: 'EXTRA/HOT', bull: 'LOOSE/BULL', drone: 'CLEAVER/DRONE', gas: 'GAS/CLOUD', clang: 'COWBELL' };
const SPIN = 1.1;          // seconds a cow spins out for
const SHAKEN = 1.4;        // seconds more that nothing can hurt it, while it flickers
const PASSING = SPIN + SHAKEN; // seconds everyone can drive straight through a cow that's been hit
const ROPED = 3;           // the same, for whoever threw the lasso that caught it
// Off the edge in space: seconds spent falling, then being lowered back by a UFO
const FALL_TIME = 0.8, RESCUE_TIME = 1.3;
const POINTS = [10, 8, 6, 5, 4, 3, 2, 1]; // for each place in a grand prix race
const CUPS = [{ name: 'HOOF CUP', art: 'cup-hoof', tracks: [0, 1, 2, 3] }, { name: 'HORN CUP', art: 'cup-horn', tracks: [7, 5, 6, 4] }]; // each cup's tracks, by their place in TRACKS (add new ones at the end; null = not made yet, so there's no grand prix there)
const VENT = 3.6, VENT_ON = 1.3; // steam vents: seconds between blasts, and how long each lasts
const BELL_TIME = 7, HERD_TIME = 3.2, SAUCE_TIME = 1.7;
const GOLD_TIME = 5.6;      // seconds of golden hot sauce, from the first squirt
// The butcher's drone, in seconds: flying to whoever's in front, hovering while its target shrinks
// onto them, then the cleaver's fall, which is when hot sauce gets them out from under it. (EARLY:
// how long before that still counts.) At most one drone every so often
const FLAT = 0.4;          // seconds a cow is squashed under it, before it's thrown in the air
const LIFTOFF = 0.9;       // of its flight, this long is spent rising up in front of whoever sent it
const FLIGHT = [1.6, 4.5];  // then this long at least and at most to fly down the road, over everyone's heads: longer the further it has to go
const  AIMING = 2.2, FALLING = 0.75, EARLY = 0.15, DRONE_REST = 20;
const BELT = [1.17, 0.6];  // how fast the tunnel's belts are, with you and against you (hot sauce is 1.22)
const CARRY = 1.2;         // the green belt's boost lasts this long after you're off it, and the red one can't slow you until it's over
const WARNING = 2;         // they flash this long before they swap
// The gas cloud: how big, how many seconds it hangs there, and how long it troubles whoever drives in
const GAS = 30, GAS_TIME = 10, WOOZY = 2.2;
const CLANG = 85, CLANG_TIME = 0.35; // how far a cowbell's ring reaches, and how fast it gets there
const SWING = 0.4, SWINGS = 4; // it swings from side to side, clanging at each end: seconds between, and how many clangs
const HANG = 7.7;         // how far below it the cleaver hangs
const HOVER = 40;          // how high it flies
const RING = 17;          // how far out a triple item circles your kart

// ---- The camera ----
let EYE = 34;              // height above the ground
const TILT = 22;           // the most the view tips up or down on a slope, in pixels
const BEHIND = 70;         // distance behind your kart
const KART = 0.35;         // farm units per kart pixel (LENS / BEHIND * KART = 1: your kart is drawn pixel for pixel)
const TAU = Math.PI * 2;

// ---- Pixel lettering ----
const PLAIN = '#301828', RED = '#b01c20', SOFT = '#745010'; // letters for light buttons, with no outline
const words = new Map();
const lettering = (text, color, size, bold = 0) => { // bold = 1 for thicker letters
  const key = `${text}|${color}|${size}|${bold}`, step = 6 + bold;
  if (words.has(key)) return words.get(key);
  const [canvas, pen] = newCanvas((text.length * step + 1) * size + 2, 9 * size + 2);
  const dots = [...text].flatMap((ch, k) => (LETTERS[ch] || []).flatMap((bits, x) => [0, 1, 2, 3, 4, 5, 6].filter((y) => bits >> y & 1).flatMap((y) => [0, bold].slice(0, 1 + bold).map((more) => [1 + (k * step + x + more + 1) * size - size + 1, 1 + y * size + 1]))));
  pen.fillStyle = '#180c1c';
  if (![PLAIN, RED, SOFT].includes(color)) for (const [x, y] of dots) pen.fillRect(x - 1, y - 1, size + 2, size + 2 + (size > 1 ? size >> 1 : 0));
  pen.fillStyle = color;
  for (const [x, y] of dots) pen.fillRect(x, y, size, size);
  words.set(key, canvas);
  return canvas;
};

// ---- The game ----
export const mount = async (section) => {
  const canvas = section.querySelector('canvas'), pen = canvas.getContext('2d', { alpha: false });
  let calm = matchMedia('(prefers-reduced-motion: reduce)').matches; // less motion (can be changed in the settings)
  const picture = async (file) => { const image = new Image(); image.src = new URL(`./${file}${VERSION}`, import.meta.url); await image.decode(); return image; };
  const [sheet, previews] = await Promise.all([picture('sprites.png'), picture('previews.png')]);
  // Each track's own scenery loads the first time it's needed
  const sheets = { main: sheet }, asked = {};
  const fetchSheet = ({ id, sheet: own }) => {
    if (!own || sheets[id] || asked[id]) return;
    asked[id] = true;
    picture(`sprites-${id}.png`).then((image) => { sheets[id] = image; }).catch(() => setTimeout(() => { asked[id] = false; }, 1500)); // (a failed one is tried again)
  };
  // Cow-and-kart pictures load as they're needed: null until one is ready
  const pictures = new Map();
  const pairing = (cow, kart) => {
    const file = `${cow}-${kart}`;
    if (!pictures.has(file)) {
      const image = new Image();
      const loaded = new Promise((done) => { image.onload = done; image.onerror = () => { pictures.delete(file); done(); }; }); // (a failed one is tried again)
      pictures.set(file, { image, loaded });
      image.src = new URL(`./karts/${file}.png${VERSION}`, import.meta.url);
    }
    const { image } = pictures.get(file);
    return image.complete && image.naturalWidth ? image : null;
  };
  for (const r of RACERS) pairing(r.file, r.drives);
  await Promise.all([...pictures.values()].map((p) => p.loaded));

  // ---- The track ----
  const MAP = 58; // how big the little map is
  let track = null, N = 1, boxes = [], mapArt = null, onMap = null;
  const lapCount = () => track.laps || LAPS;
  const pathAt = (k) => track.pathAt(k), offTrack = (x, y, z) => track.offTrack(x, y, z);
  const useTrack = (id) => {
    if (track?.id === id) return;
    track = null; // (lets go of the old one first, to save memory)
    track = buildTrack(id);
    if (track.land) drape(track);
    N = track.N;
    // The little map: the track's outline, drawn once to fit
    const { path } = track, xs = path.map((p) => p.x), ys = path.map((p) => p.y), left = Math.min(...xs), top = Math.min(...ys), wide = Math.max(...xs) - left, high = Math.max(...ys) - top, most = Math.max(wide, high);
    onMap = ({ x, y }) => [(x - left + (most - wide) / 2) / most * MAP, (y - top + (most - high) / 2) / most * MAP];
    const [art, brush] = newCanvas(MAP + 8, MAP + 8), dot = (p, color, w, h) => { const [x, y] = onMap(p); brush.fillStyle = color; brush.fillRect(Math.round(x + 4 - w / 2), Math.round(y + 4 - h / 2), w, h); };
    for (const [color, size] of [['#180c1c', 5], ['#8890b0', 3]]) path.forEach((p, k) => { if (track.roofed(k) && (size > 3 || k % 14 < 8)) dot(p, color, size, size); }); // (a tunnel is a dashed line, under the rest)
    for (const [color, size] of [['#180c1c', 5], ['#f0e8e0', 3]]) path.forEach((p, k) => { if (!track.roofed(k)) dot(p, color, size, size); });
    const across = Math.abs(Math.cos(path[0].angle)) > 0.7;
    dot(path[0], '#d83028', across ? 2 : 6, across ? 6 : 2);
    for (const m of track.marks || []) { const p = path[m], wide = Math.abs(Math.cos(p.angle)) > 0.7; dot(p, m === track.marks[2] ? '#d83028' : '#58a0f8', wide ? 2 : 6, wide ? 6 : 2); }
    mapArt = art;
    if (skyStrip) paintSky();
  };
  // Neo Beef City changes as the race goes on. The rain gets heavier each lap. When
  // you start the last one, lightning cuts the power: only headlights and a few
  // flickering signs are left. As the first racer gets close to the meat locker, its door
  // rolls up: it's a shortcut. (storm.door: 0 = shut, 1 = all the way up)
  const storm = {};
  const ROLL_UP = 1.4, HEADS_UP = 1.2; // seconds it takes, and how long before someone gets there it starts
  const calmStorm = () => {
    Object.assign(storm, { open: false, door: 0, rolling: false, dark: 0, flash: 0, again: 0, next: 4, rain: 0.45, inside: 0, under: 0, bolt: null });
    for (const b of track.beefs || []) b.sway = b.swing = 0;
    // Picnic Park's last lap. (In a race, each thing lands on either side. In a time
    // trial they're always the same, to keep it fair)
    for (const d of [...track.craters].reverse()) putBack(track, d.was);
    track.craters.length = 0;
    const luck = online ? randomFrom(online.at % 1e6) : Math.random; // (online, the same for everybody)
    for (const d of track.drops || []) { d.side = d.plan * (field.length > 1 && Math.abs(d.plan) < 1 && luck() < 0.5 ? -1 : 1); Object.assign(d, track.beside(d.at, d.side * pathAt(d.at).half), { time: -1, gone: false }); }
  };
  // Giant hands come down and set the table while you race on it
  const DOWN = 1.45, LET_GO = 0.3, AWAY = 1.1; // seconds
  const landed = (d) => d.time >= DOWN && !d.gone;
  const obstacles = () => (track.drops && storm.open && !track.space ? [...track.solids, ...track.drops.filter(landed)] : track.solids);
  const knock = (d, k) => { // a herd or a golden cow goes right through
    if (!k.far) shout('knock', karts.indexOf(k), track.drops.indexOf(d));
    d.gone = true;
    hear('smash', d);
    for (let n = 0; n < 26; n++) bits.push({ x: d.x, y: d.y, up: 8 + Math.random() * 20, rise: 40 + Math.random() * 70, vx: k.vx * 0.7 + (Math.random() - 0.5) * 160, vy: k.vy * 0.7 + (Math.random() - 0.5) * 160, life: 0.5 + Math.random() * 0.4, size: 2 + Math.random() * 2.5, color: ['#f8f8f8', '#d83028', '#e6bc50', '#70c83c'][n % 4] });
  };
  // Milky Way Raceway's last lap: a shower of meatballs. The ones aimed at the road go
  // right through it and leave a hole, and others streak past it into space
  let shower = [], nextStreak = 0;
  const splash = (d) => {
    hear('impact', d, 900);
    d.was = breakOff(track, d); track.craters.push(d);
    for (let n = 0; n < 40; n++) { const a = n / 34 * TAU, fast = 40 + Math.random() * 70; bits.push({ x: d.x + Math.cos(a) * d.r * 0.6, y: d.y + Math.sin(a) * d.r * 0.6, up: 2, rise: 50 + Math.random() * 90, vx: Math.cos(a) * fast, vy: Math.sin(a) * fast, life: 0.5 + Math.random() * 0.4, size: 2 + Math.random() * (n % 4 ? 2.6 : 4.5), color: ['#f8f0e0', '#e06030', '#a0d4f8', '#a4583c', '#f8acc6'][n % 5] }); }
  };
  const streaks = (dt) => {
    if (!track.space) return;
    for (const c of shower) c.time += dt;
    shower = shower.filter((c) => c.time < 1.5);
    if (!storm.open || calm || front() || (nextStreak -= dt) > 0) return;
    nextStreak = 0.35 + Math.random() * 0.5;
    const p = pathAt(you.at + 40 + Math.random() * 90), m = (Math.random() < 0.5 ? -1 : 1) * (track.road + 110 + Math.random() * 300), x = p.x - Math.sin(p.angle) * m, y = p.y + Math.cos(p.angle) * m;
    if (Math.abs(offTrack(x, y)) > track.road + 70) shower.push({ x, y, time: 0, scale: 0.35 + Math.random() * 0.3 });
  };
  const serve = (dt) => {
    streaks(dt);
    if (!track.drops) return;
    const first = field.reduce((a, b) => (b.at > a.at ? b : a)); // (it's all aimed at whoever's in front, player or CPU)
    if (mode === 'race' && lapOf(first) >= lapCount()) storm.open = true;
    if (!storm.open) return;
    const come = N * (lapCount() - 1) - topSpeed / STEP * (track.space ? 2.9 : 2.4); // each one starts down when they're this far from it
    for (const d of track.drops) {
      if (d.time < 0) {
        if (first.at < come + d.at) continue;
        d.time = 0;
        if (d.comet) d.missed = field.filter((k) => k !== you && Math.random() < 0.13); // (now and then someone isn't looking)
        if (d === track.drops[0]) tap(d.comet ? 'shower' : 'dinner');
        hear(d.comet ? 'comet' : 'reach', d, 1500);
        if (d === track.drops[0] && !d.comet) say('DINNER IS SERVED!', '#f8d838', tall() ? 1 : 2);
      }
      const before = d.time;
      d.time += dt;
      if (d.comet) {
        if (before < DOWN && landed(d)) splash(d);
      } else if (before < DOWN && d.time >= DOWN) {
        hear('served', d, 900);
        for (let n = 0; n < 16; n++) { const a = n / 16 * TAU; bits.push({ x: d.x + Math.cos(a) * d.r, y: d.y + Math.sin(a) * d.r, up: 1, rise: 14 + Math.random() * 16, vx: Math.cos(a) * 60, vy: Math.sin(a) * 60, life: 0.35 + Math.random() * 0.2, size: 2.4, color: track.dust[n % 3] }); }
        for (const k of field) if (Math.hypot(k.x - d.x, k.y - d.y) < d.r + 4 && !k.far) { if (tough(k)) knock(d, k); else spinOut(k, track.dust, 'crash'); }
      }
    }
  };
  // The two UFOs over Milky Way Raceway's split take turns. One flickers to say it's next, pulls
  // up whoever's below it for a moment, then it's the other one's turn. The warning is longer
  // than it takes to drive from the fork to the beam, so the other side is always safe to pick
  const WARN = 2.1, PULL = 1.7, LIFT = 0.75, ABOARD = 0.3, TOSS = 0.65; // seconds
  const beaming = (u, time = raceTime) => { // 0 = resting, up to 1 = about to, 2 = pulling
    const turn = WARN + PULL, now = time % (turn * 2) - (u.side > 0 ? turn : 0);
    return now < 0 || now >= turn ? 0 : now < WARN ? Math.max(0.001, now / WARN) : 2;
  };
  const abduct = () => {
    for (const u of track.saucers || []) {
      const now = beaming(u), was = u.now;
      u.now = now;
      if (now && !was) hear('saucer', u, 620);
      if (now === 2) for (const k of field) if (!k.far && !k.grab && !k.fall && !k.rescue && !(k.safe > 0) && !tough(k) && k.up < 30 && Math.hypot(k.x - u.x, k.y - u.y) < u.r) {
        hear('abduct', k, 700); speak(k, 'fall', { delay: 0.1 });
        Object.assign(k, { grab: 0.001, by: u, spin: 0, boost: 0, drift: 0, rise: 0, vx: 0, vy: 0, steer: 0, out: u.side * (0.75 + Math.random() * 0.5) });
      }
    }
  };
  const aboard = (k) => { // how it looks on the way: spinning and shrinking, out of sight, then back
    const t = k.grab / LIFT, out = clamp((k.grab - LIFT - ABOARD) / TOSS, 0, 1);
    Object.assign(k, t < 1 ? { whirl: t * t * TAU * 1.5, shrink: 1 - 0.7 * t * t } : !out ? { shrink: 0 } : { whirl: (1 - out) ** 1.5 * TAU, shrink: Math.min(1, 0.3 + out * 1.6) });
  };
  const ride = (k, dt) => { // up the beam, a moment on board, and thrown out past the end of the split
    const u = k.by, start = k.at - k.at % N, was = k.grab, end = lineAt({ via: null, at: start + u.out }, 0), m = k.out * 52;
    k.grab += dt; k.held = k.input.hop;
    k.angle += turnTo(end.angle - k.angle) * Math.min(1, dt * 6);
    if (k.grab < LIFT) { const t = k.grab / LIFT, pull = Math.min(1, dt * 7); k.x += (u.x - k.x) * pull; k.y += (u.y - k.y) * pull; k.up = u.high * t ** 1.7; aboard(k); return; }
    if (k.grab < LIFT + ABOARD) { Object.assign(k, { x: u.x, y: u.y, up: u.high }); aboard(k); return; }
    if (was < LIFT + ABOARD) hear('spat', k, 700);
    const t = Math.min(1, (k.grab - LIFT - ABOARD) / TOSS);
    k.x = u.x + (end.x - Math.sin(end.angle) * m - u.x) * t; k.y = u.y + (end.y + Math.cos(end.angle) * m - u.y) * t;
    k.up = u.high * (1 - t) + 70 * t * (1 - t); aboard(k);
    k.at = Math.max(k.at, Math.round(start + u.at + (u.out - u.at) * t));
    if (t < 1) return;
    hear('land', k); // and off you go again, still rolling
    Object.assign(k, { grab: 0, by: null, up: 0, rise: 0, whirl: 0, shrink: 1, safe: 1, vx: Math.cos(end.angle) * topSpeed * 0.75, vy: Math.sin(end.angle) * topSpeed * 0.75, angle: end.angle });
    settle(k, false);
  };
  const strike = (strong) => { // lightning. (none for people who've asked for less motion, only the thunder)
    tap(strong > 0.5 ? 'thunder' : 'rumbles');
    if (calm) return;
    storm.flash = strong; storm.again = 0.2;
    storm.bolt = { angle: camera.angle + (Math.random() - 0.5) * 0.4, seed: Math.floor(Math.random() * 1e6), strong };
  };
  const weather = (dt) => {
    if (!track.blackout) return;
    const lap = Math.max(...field.map(lapOf)), racing = mode === 'race' || mode === 'finish';
    storm.rain += ((racing ? [0.45, 1, 1.8][lap - 1] : 0.45) - storm.rain) * Math.min(1, dt * 0.8);
    if (racing && lap === lapCount() && !storm.open) { storm.open = true; strike(1); storm.next = 5; tap('powerdown'); }
    if (storm.open && !storm.rolling && mode === 'race') { // is anyone on the last lap nearly there?
      const { from, x1: x, y } = track.short, there = N * (lapCount() - 1) + from;
      if (field.some((k) => !k.done && k.at < there && k.at > there - HEADS_UP * topSpeed / STEP)) { storm.rolling = true; hear('shutter', { x, y }, 2800); }
    }
    if (storm.rolling) storm.door = Math.min(1, storm.door + dt / ROLL_UP);
    storm.dark = storm.open ? Math.min(1, storm.dark + dt * 1.6) : 0;
    storm.flash *= Math.exp(-dt * 4.5);
    if (storm.again > 0 && (storm.again -= dt) <= 0 && storm.bolt) storm.flash = Math.max(storm.flash, storm.bolt.strong * 0.8); // it flickers once
    if (racing && lap > 1 && (storm.next -= dt) < 0) { strike(storm.open ? 0.75 + Math.random() * 0.25 : 0.4); storm.next = (storm.open ? 3.5 : 6) + Math.random() * 4; }
    // Eyes get used to the bright room, and to the dark again
    storm.inside = clamp(storm.inside + (indoors(you) ? dt : -dt) * 3.5, 0, 1);
    storm.under = clamp(storm.under + (camera.roofed ? dt : -dt) * 4, 0, 1); // (it isn't raining in the tunnel)
    // Sides of beef swing, and swing more when someone drives into them
    if (storm.open) for (const b of track.beefs) {
      b.swing += (-b.sway * 26 - b.swing * 0.9) * dt; b.sway += b.swing * dt;
      for (const k of field) if (k.up < 20 && Math.abs(b.x - k.x) < 11 && Math.abs(b.y + b.sway - k.y) < 13 + 6 * k.size && !(k.bumped > beat - 0.4)) {
        hear('beef', k);
        k.bumped = beat; b.swing += Math.sign(b.y - k.y || 1) * 110;
        if (!tough(k)) { k.vx *= 0.86; k.vy *= 0.86; k.vy -= Math.sign(b.y - k.y) * 30; }
        for (let n = 0; n < 6; n++) bits.push({ x: b.x, y: b.y, up: 22, rise: 20 + Math.random() * 30, vx: k.vx * 0.5 + (Math.random() - 0.5) * 60, vy: k.vy * 0.5 + (Math.random() - 0.5) * 60, life: 0.4, size: 1.6, color: ['#f8f8f8', '#c8e8f0', '#d85060'][n % 3] });
      }
    }
  };
  // Neo Beef City's cars. Where they are only depends on the time, so they're the same on every
  // screen, and in every time trial
  let cars = [];
  const CAR = { long: 34, wide: 16, high: 25 };
  const roadTime = () => (mode === 'ready' ? clock - 3 : front() ? beat : raceTime);
  const drive2 = () => {
    if (!track.traffic) { cars = []; return; }
    const { lane, speed, each, looks } = track.traffic;
    if (cars.length !== each * 2) cars = Array.from({ length: each * 2 }, (_, n) => ({ n, way: n % 2 ? -1 : 1, look: looks[(n * 3 + (n >> 2)) % looks.length], honked: -9 }));
    for (const c of cars) {
      const at = (((Math.floor(c.n / 2) + (c.way > 0 ? 0.55 : 0.4)) / each * N + c.way * speed * roadTime() / STEP) % N + N) % N, k = Math.floor(at), p = pathAt(k), q = pathAt(k + 1), part = at - k, m = c.way * lane, angle = p.angle + turnTo(q.angle - p.angle) * part;
      Object.assign(c, { at, m, x: p.x + (q.x - p.x) * part - Math.sin(angle) * m, y: p.y + (q.y - p.y) * part + Math.cos(angle) * m, angle: turnTo(angle + (c.way < 0 ? Math.PI : 0)), z: track.sink(at) });
      c.low = c.z < 0; c.vx = Math.cos(c.angle) * speed; c.vy = Math.sin(c.angle) * speed;
    }
  };
  const inCar = (c, o, r) => { // is this inside the car (or this close)? How far along and across it
    const dx = o.x - c.x, dy = o.y - c.y;
    if (Math.abs(dx) > 60 || Math.abs(dy) > 60) return null;
    const cos = Math.cos(c.angle), sin = Math.sin(c.angle), along = dx * cos + dy * sin, across = dy * cos - dx * sin;
    return Math.abs(along) < CAR.long + r && Math.abs(across) < CAR.wide + r && level2(c, o) ? { along, across, cos, sin } : null;
  };
  const crashes = () => { // a car knocks over whoever it meets, and never notices
    for (const c of cars) for (const k of field) {
      if (k.far || k.up > CAR.high || k.fall || k.rescue || k.grab || k.herd > 0) continue;
      const r = 6.5 * k.size, hit = inCar(c, k, r);
      if (!hit) { // it honks at anyone in its way
        const dx = k.x - c.x, dy = k.y - c.y, ahead = dx * Math.cos(c.angle) + dy * Math.sin(c.angle);
        if (k === you && ahead > 40 && ahead < 240 && Math.abs(dy * Math.cos(c.angle) - dx * Math.sin(c.angle)) < 20 && level2(c, k) && beat - c.honked > 4 && Math.cos(k.angle - c.angle) < 0) { c.honked = beat; hear('honk', c, 420); }
        continue;
      }
      if (k.safe > 0 && !tough(k)) continue;
      if (tough(k)) { // a golden cow scrapes past along its side
        const side = Math.sign(hit.across) || 1, push = Math.min(CAR.wide + r - Math.abs(hit.across), 5) * side;
        k.x -= hit.sin * push; k.y += hit.cos * push;
        if (beat - (k.scraped ?? -9) > 0.5) { k.scraped = beat; hear('crash', k, 260); }
      } else spinOut(k, null, 'carhit', null, c);
    }
  };
  // The tunnel's belts: which side is the good one right now (-1 = left), and how long until they swap?
  const goodSide = (time = roadTime()) => (Math.floor((time + 30) / track.pads.swap) % 2 ? 1 : -1);
  let padsShown = '';
  const showPads = () => {
    if (!track.pads || (!camera.low && Math.hypot(camera.x - track.pads.spots[0].x, camera.y - track.pads.spots[0].y) > 2600)) return;
    const { swap } = track.pads, time = roadTime() + 30, since = time % swap, left = swap - since;
    // The arrows run along, flash for the last two seconds (faster and faster, all of them), and swap with a blaze
    const flash = left < WARNING, dark = flash && (calm ? left * 1.5 : (WARNING - left) * (2.5 + (WARNING - left) * 1.2)) % 1 < 0.5;
    const show = dark ? 'off' : flash || (since < 0.16 && !calm) ? 'full' : 'on', moved = calm ? 0 : Math.floor(time * 5) % 3, now = [goodSide(), show === 'on' ? moved : 0, show].join();
    if (now !== padsShown) { padsShown = now; paintPads(track, goodSide(), moved, show); }
  };
  const onPads = () => {
    if (!track.pads) return;
    const { from, to, swap, panels } = track.pads, turn = Math.floor((roadTime() + 30) / swap);
    if (turn !== track.pads.was) { track.pads.was = turn; if (you.low) hear('swap'); }
    for (const k of field) {
      if (k.far) k.belt = Math.max(0, CARRY - (beat - k.onBelt)); // (nothing else counts it down for them)
      if (!k.low || k.up > 0 || k.fall || k.herd > 0 || k.spin > 0) continue;
      const at = track.lowAt(k.x, k.y);
      if (!panels.some(([a, b]) => at >= a && at < b)) continue;
      const off = track.across(at, k.x, k.y), side = Math.sign(off), good = side === goodSide();
      if (Math.abs(off) < from - 3 || Math.abs(off) > to + 4 || (!good && (k.far || k.belt > 0 || smooth(k)))) continue;
      if (good) { k.belt = CARRY; k.bogged = 0; } else { k.bogged = 0.12; k.boost = 0; }
      const kind = good ? 'pad' : 'bog'; // (heard when it changes, or after a while off the belts)
      if (!k.far && (k.padded !== kind || beat - k.onBelt > 0.6)) { k.padded = kind; hear(kind, k, 300); if (good) sparks(k, 10); }
      k.onBelt = beat;
    }
  };
  // Shortcuts: a kart on one has "via", how far along the shortcut's own line it is
  const indoors = (k) => !!track.short && storm.open && track.short.indoors(k.x, k.y);
  const lineAt = (k, ahead) => { // the point this far ahead on the kart's way round
    if (k.via === null) return pathAt(track.marks ? Math.min(k.at + ahead, track.course.end) : k.at + ahead);
    const { path, to } = track.short, j = Math.round(k.via + ahead);
    return j < path.length ? path[Math.max(0, j)] : pathAt(k.at - k.at % N + to + j - path.length);
  };
  const ventOn = (v) => (beat + v.start) % VENT < VENT_ON;

  let W = 0, H = 0, horizon = 0, scale = 1;
  let eye = EYE, tilt = 0; // how high the camera is above what's being drawn, and how far the view is tipped
  let floor = null, floorPixels = null, skyStrip = null, beat = 0;
  const paintSky = () => {
    skyStrip = newCanvas(1, horizon);
    (track.sky || []).forEach((color, k, all) => { skyStrip[1].fillStyle = color; skyStrip[1].fillRect(0, Math.round(horizon * k / all.length), 1, horizon); });
  };
  // The game's window: as big as fits with some sky around it and the "back to diet
  // beef" link below. Wide windows get an old TV's shape or a bit wider, upright
  // phones a tall one with room for the thumbs.
  const measure = () => {
    const ratio = devicePixelRatio || 1, style = getComputedStyle(section), link = section.querySelector('.back');
    const w = (section.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)) * ratio;
    const h = (section.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) - parseFloat(style.rowGap) - link.offsetHeight) * ratio;
    if (w <= 0 || h <= 0) return;
    // Every game pixel is a whole number of screen pixels, so they're all square and even
    const tall = h > w * 1.1;
    scale = Math.max(1, tall ? Math.round(w / 216) : Math.min(Math.round(h / 224), Math.floor(h / 200), Math.floor(w / 300)));
    if (tall) scale = Math.max(1, Math.min(scale, Math.floor(w / 208), Math.floor(h / 300)));
    H = Math.floor(h / scale); W = Math.floor(w / scale);
    if (tall) { W = Math.min(W, 260); H = Math.min(H, Math.round(W * 1.62)); } else { H = Math.min(H, 280); W = Math.min(W, Math.round(H * 1.5)); }
    canvas.width = W; canvas.height = H;
    canvas.style.width = W * scale / ratio + 'px';
    canvas.style.height = H * scale / ratio + 'px';
    // Start on a whole screen pixel too: centering can leave it half a pixel off.
    // (Worked out from the leftover space, as the page may be mid-zoom right now.)
    const half = (space, size) => { const v = space * ratio / 2 - size * scale / 2; return (Math.round(v) - v) / ratio; };
    canvas.style.translate = `${half(section.clientWidth + parseFloat(style.paddingLeft) - parseFloat(style.paddingRight), W)}px ${half(section.clientHeight + parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) - link.offsetHeight - parseFloat(style.rowGap), H)}px`;
    pen.imageSmoothingEnabled = false;
    horizon = Math.round(H * (tall ? 0.33 : 0.4));
    floor = new ImageData(W, H - horizon + TILT);
    floorPixels = new Uint32Array(floor.data.buffer);
    paintSky();
  };

  // ---- Karts ----
  const karts = RACERS.map((r) => ({
    name: r.name, cow: r.file, kart: r.drives, size: r.size, weight: r.size ** 3,
    input: { steer: 0, gas: false, brake: false, hop: false },
  }));
  let you = karts[0]; // the kart the camera follows
  let field = karts;  // everyone in this race: only you, in a time trial
  // What's been picked on the select screens
  const picks = { type: 0, level: 1, count: 0, cow: 0, kart: 0, track: 0, cup: 0, pack: 0 }; // (pack: the cup to pick one track from)
  const quick = { cpu: 1, items: 0, set: EVERY }; // a quick race's rules: which of CPUS and ITEM_RULES, and the items picked for a custom one
  const rules = () => (online ? online.rules : type() === 'quick' && !front() ? quick : { cpu: 1, items: 0, set: EVERY });
  const TYPES = [
    { id: 'quick', name: 'QUICK RACE', steps: ['type', 'level', 'count', 'items', 'cow', 'kart', 'pack', 'track'] }, // (items: only for custom ones)
    { id: 'cup', name: 'GRAND PRIX', steps: ['type', 'level', 'cow', 'kart', 'cup'] },
    { id: 'trial', name: 'TIME TRIALS', note: '150CC', steps: ['type', 'cow', 'kart', 'pack', 'track'] },
  ];
  const type = () => (party && picks.type !== 1 ? 'quick' : TYPES[picks.type].id); // (no time trials with other people)
  const trophyFor = (n, level) => (n ? `${n}-${level}` : level); // where a cup's trophies are saved (n: its place in CUPS)
  let cup = null; // the grand prix being raced: which race, and everyone's points
  // Best times and trophies, kept in this browser
  const saved = (() => { try { return JSON.parse(localStorage.getItem('beefkart')) || {}; } catch { return {}; } })();
  saved.times ||= {}; saved.cups ||= {}; saved.perfect ||= {};
  // The settings (sound.js looks at these too)
  const settings = saved.settings = { effects: true, music: true, map: true, calm, swap: false, ...saved.settings };
  calm = settings.calm;
  // ---- Sound (made in sound.js) ----
  // Things on the track are quieter further from you, and come from their own side
  const sound = createSound(settings);
  const racing = () => mode === 'race' || mode === 'ready' || mode === 'finish';
  const from = (o, reach) => {
    if (!racing()) return { vol: 0 };
    if (o === you) return { vol: 1 };
    const dx = o.x - you.x, dy = o.y - you.y, d = Math.hypot(dx, dy) || 1;
    return { vol: 0.85 * clamp(1 - d / reach, 0, 1) ** 1.3, pan: (dy * Math.cos(camera.angle) - dx * Math.sin(camera.angle)) / d * Math.min(1, d / 90) * 0.8 };
  };
  const hear = (name, o = you, reach = 420, more) => sound.effect(name, { ...from(o, reach), ...more });
  const speak = (k, mood, { delay = 0, least = 0 } = {}) => { const at = from(k, 380); sound.moo(k.cow, mood, { ...at, vol: racing() ? Math.max(at.vol, least) : 1, delay }); };
  const tap = (name) => sound.effect(name); // menus
  const MENU_LAYER = { type: 0, settings: 0, reset: 0, name: 0, level: 1, count: 1, items: 1, room: 4, leaving: 4, cow: 2, kart: 3, pack: 4, track: 4, cup: 4, records: 4, delete: 4, confirm: 5 }; // the menu music fills up along the way
  // Sounds that keep going, set again for every picture
  const PURR = { classic: 1, tractor: 0.76, burger: 0.92, milk: 1.24, hay: 0.86, grill: 1.08 }; // how high each kart's engine sounds
  let ticked = 0;
  const hum = () => {
    if (mode === 'standings') { // points ticking up
      const most = Math.max(...POINTS), now = clamp(Math.floor((clock - 0.7) * 12), 0, most);
      if (now > ticked) tap(now === most ? 'tally' : 'tick');
      ticked = now;
    }
    if (!racing()) { if (mode !== 'paused') { sound.instead(null); sound.passBy(null); } return sound.hush(); }
    const fast = Math.abs(speedOf(you)) / topSpeed, down = you.up === 0 && !you.fall && !you.rescue && !you.grab, rolling = down && !you.spin, loudest = (test) => Math.max(0, ...field.filter(test).map((k) => from(k, 420).vol));
    const revs = mode === 'ready' ? 0.62 + (keys.has('gas') || fingers.size ? 0.35 : 0) + Math.sin(clock * 21) * 0.02 : 0.62 + fast * 1.35 + (you.boost > 0 ? 0.3 : you.belt > 0 ? 0.2 : 0) + (you.up > 0 ? 0.15 : 0);
    sound.hold('engine', you.fall || you.grab || you.herd > 0 ? 0 : (mode === 'finish' ? 0.1 : 0.26) * (mode === 'ready' ? clamp(1 + clock / 1.5, 0, 1) : 1), revs * PURR[you.kart]);
    for (const k of field) if (k !== you) { // everyone else's, as they come past
      const { vol, pan } = from(k, 460);
      sound.hold(`engine ${k.cow}`, k.fall || k.grab || k.herd > 0 || vol < 0.05 ? 0 : 0.34 * vol, (mode === 'ready' ? 0.62 : 0.62 + Math.abs(speedOf(k)) / topSpeed * 1.35 + (k.boost > 0 ? 0.3 : k.belt > 0 ? 0.2 : 0)) * PURR[k.kart], pan);
    }
    sound.hold('skid', rolling && you.drift ? (you.charge > 0.9 ? 0.46 : 0.4) * Math.min(1, 0.4 + fast) : 0, 0.92 + 0.16 * Math.max(0, 1 - (you.charge || 0) * 5) + Math.min(1, you.charge || 0) * 0.16); // (it bites, settles, then climbs until the boost is ready)
    sound.hold('dirt', rolling && !you.onRoad && !smooth(you) && fast > 0.12 ? 0.5 * Math.min(1, fast * 1.6) : 0, 0.7 + fast * 0.7);
    sound.hold('rain', track.blackout ? 0.2 * storm.rain * (1 - Math.max(storm.inside, storm.under) * 0.8) : 0);
    sound.hold('freezer', track.blackout ? storm.inside * 0.16 : 0);
    sound.hold('beam', you.rescue > 0 && track.fall ? 0.2 : 0, 0.7 + 0.8 * you.rescue / RESCUE_TIME); // (sinks as it lowers you)
    for (const u of track.saucers || []) { const { vol, pan } = from(u, 520), now = beaming(u); sound.hold(`beam ${u.side}`, now === 2 ? 0.22 * vol : 0, 1.25, pan); }
    const wild = (kind, reach) => Math.max(0, ...flying.filter((f) => f.kind === kind && !f.done).map((f) => from(f, reach).vol));
    sound.hold('hooves', Math.max(0.6 * loudest((k) => k.herd > 0), 0.75 * wild('bull', 700)));
    if (track.place) sound.place(track.place(you.at));
    sound.hold('crowd', track.stage ? 0.85 * track.stage.live.crowd * (mode === 'finish' ? 0.6 : 1) : 0);
    sound.hold('buzz', 0.4 * wild('drone', 600));
    sound.ring(0.8 * loudest((k) => k.bell > 0 && k !== you));
    sound.instead(you.bell > 0 && mode === 'race' ? 'golden' : null);
    // Someone else's plays from their kart, so you can hear them coming
    const rival = mode === 'race' && !you.bell && field.filter((k) => k !== you && k.bell > 0).sort((a, b) => Math.hypot(a.x - you.x, a.y - you.y) - Math.hypot(b.x - you.x, b.y - you.y))[0];
    if (rival) {
      const dx = rival.x - you.x, dy = rival.y - you.y, d = Math.hypot(dx, dy) || 1, near = clamp(1 - (d - 30) / 1000, 0, 1);
      sound.passBy({ vol: near ** 2.2, pan: from(rival, 1000).pan, behind: dx * Math.cos(camera.angle) + dy * Math.sin(camera.angle) < 0, closing: clamp(((you.vx - rival.vx) * dx + (you.vy - rival.vy) * dy) / d / topSpeed * 7, -1.5, 1.5) });
    } else sound.passBy(null);
  };
  let unsaved = false; // the last save didn't work: what's in memory is all there is
  const store = (key, what) => { try { localStorage.setItem(key, JSON.stringify(what)); return true; } catch { return false; } }; // (no room, or a private window: they last until it closes)
  const keep = () => { unsaved = !store('beefkart', saved); };
  const timesFor = (id) => `${TRACKS.find((t) => t.id === id).times || id}-150cc`; // (a track that's been redrawn starts a new list)
  const bestTimes = (id) => saved.times[timesFor(id)] || [];
  // Ghosts: how each of those runs was driven. Every tenth of a second, 7 bytes: x and y
  // (2 each, in sixteenths, or eighths on a big track, or sevenths on a huge one), the way the kart is seen to face, its height, and whether
  // it's boosting (1) or out of sight (2). Kept as text, under the id its row has. After a "." there's
  // more, for replays: 2 bytes each time, for the buttons that were down and what was going on (see film).
  // Ghosts from before v138 don't have that part
  const TICK = 0.1, FRAME = 7, LONGEST = 6000 * FRAME; // (nobody needs the ghost of a ten minute nap)
  const ghosts = (() => { try { return JSON.parse(localStorage.getItem('beefkart-ghosts')) || {}; } catch { return {}; } })();
  // Every time on a list has its ghost, and every ghost its time: they're saved together (ghosts
  // first), and deleted together. "tidy" drops whatever doesn't add up: a time without a ghost, a
  // ghost that's damaged or without a time, and the lists of tracks that have changed since
  const keepRuns = () => { const kept = store('beefkart-ghosts', ghosts); keep(); unsaved ||= !kept; };
  const tapes = new Map(); // ghosts from the global leaderboard, by id
  const unpack = (row, part = 0) => { // a row's tape, or null if it can't be raced. (part 1: the extra for replays)
    try {
      const tape = Uint8Array.from(atob((row.id ? tapes.get(row.id) || ghosts[row.id] : ghosts[row.ghost]).split('.')[part]), (c) => c.charCodeAt(0));
      if (part) return tape;
      return tape.length >= FRAME * 2 && tape.length % FRAME === 0 ? tape : null;
    } catch { return null; }
  };
  const tidy = () => {
    const before = JSON.stringify([saved.times, Object.keys(ghosts)]), times = {}, used = new Set();
    for (const { id } of TRACKS) {
      const rows = saved.times[timesFor(id)];
      if (!Array.isArray(rows)) continue;
      const good = rows.filter((r) => r && Number.isFinite(r.time) && r.time > 0 && Array.isArray(r.laps) && r.laps.every(Number.isFinite) && RACERS.some((c) => c.file === r.cow) && KARTS.some((k) => k.file === r.kart) && !used.has(r.ghost) && unpack(r) && used.add(r.ghost));
      if (good.length) times[timesFor(id)] = good.sort((a, b) => a.time - b.time).slice(0, 10);
    }
    const listed = new Set(Object.values(times).flat().map((r) => r.ghost));
    for (const id of Object.keys(ghosts)) if (!listed.has(id)) delete ghosts[id];
    saved.times = times;
    if (JSON.stringify([saved.times, Object.keys(ghosts)]) !== before) keepRuns();
  };
  const reread = () => { // the game may be open in another tab too, with runs of its own
    if (unsaved) return;
    try {
      const now = JSON.parse(localStorage.getItem('beefkart')), tapes = JSON.parse(localStorage.getItem('beefkart-ghosts'));
      if (!now?.times || !tapes) return;
      Object.assign(saved, { times: now.times, cups: now.cups || {}, perfect: now.perfect || {} });
      for (const id of Object.keys(ghosts)) delete ghosts[id];
      Object.assign(ghosts, tapes);
      tidy();
    } catch { /* unreadable: go with what's in memory */ }
  };
  const fine = () => (track.size > 8191 ? 7 : track.size > 4095 ? 8 : 16);
  const airy = () => (track.levels ? 0.6 : 2); // (a tape's heights only go up to 255: enough for a hop, or for a drop to another level)
  let tape = [], extra = []; // the run being driven now
  const HELD = { left: 1, right: 2, hop: 4, brake: 8 }; // the buttons, as they're kept
  const FELL = 1, CAUGHT = 2, GRABBED = 3, TUMBLED = 4, SQUASHED = 5, SPUN = 6, LEFT = 8, RIGHT = 16, CHARGED = 32; // and what was going on
  let ghost = null; // the one being raced: its row, its tape, and the kart it's shown as
  const shownAngle = (k) => k.angle + k.steer * 0.2 + k.drift * 0.32 + (k.spin > 0 && k.tumble === null ? (1 - (1 - k.spin / SPIN) ** 0.6) * TAU * 2 : 0) + (k.whirl || 0); // a kart turns its nose further than it really goes, for show
  const film = () => {
    for (let t; (t = tape.length / FRAME * TICK) <= raceTime && tape.length < LONGEST;) {
      const late = raceTime - t, x = clamp(Math.round((you.x - you.vx * late) * fine()), 0, 65535), y = clamp(Math.round((you.y - you.vy * late) * fine()), 0, 65535);
      tape.push(x >> 8, x & 255, y >> 8, y & 255, Math.round(shownAngle(you) / TAU * 256) & 255, clamp(Math.round(you.up * airy()), 0, 255), (you.boost > 0 ? 1 : 0) + (you.fall > 0 || you.rescue > 0 || (you.grab > 0 && !you.shrink) ? 2 : 0));
      const { steer, hop, brake } = you.input;
      extra.push((steer < 0 ? HELD.left : steer > 0 ? HELD.right : 0) + (hop ? HELD.hop : 0) + (brake ? HELD.brake : 0),
        (you.fall > 0 ? FELL : you.rescue > 0 ? CAUGHT : you.grab > 0 ? GRABBED : you.flat > 0 ? SQUASHED : you.spin > 0 ? (you.tumble === null ? SPUN : TUMBLED) : 0) + (you.drift < 0 ? LEFT : you.drift > 0 ? RIGHT : 0) + (you.drift && you.charge > 0.9 ? CHARGED : 0));
    }
  };
  const raise = (row) => { // gets a row's ghost ready to race
    const tape = unpack(row), size = RACERS.find((c) => c.file === row.cow)?.size;
    replay = null;
    ghost = tape && size ? { row, tape, kart: { ...fresh(), cow: row.cow, kart: row.kart, size, onRoad: true } } : null;
    return Boolean(ghost);
  };
  const reel = (tape) => { // the two moments on a tape that now is between, and how far (part)
    const last = tape.length / FRAME - 1, now = raceTime / TICK, n = Math.min(Math.floor(now), last - 1);
    const at = (k) => { const it = tape.subarray(clamp(k, 0, last) * FRAME); return { x: (it[0] << 8 | it[1]) / fine(), y: (it[2] << 8 | it[3]) / fine(), turn: it[4], up: it[5] / airy(), flags: it[6] }; };
    return { a: at(n), b: at(n + 1), before: at(n - 1), after: at(n + 2), n, part: now - n };
  };
  const leapt = (a, b) => Math.hypot(b.x - a.x, b.y - a.y) > 90; // (put back on the track: no gliding there)
  const place = (k, { a, b }, u, x, y) => { // on the ground there, at the height it was
    Object.assign(k, { x, y, up: a.up + (b.up - a.up) * Math.min(u, 1) });
    settle(k);
    if (track.hilly) k.up = Math.max(0, (track.heightAt(a.x, a.y, k.z) + a.up) * (1 - Math.min(u, 1)) + (track.heightAt(b.x, b.y, k.z) + b.up) * Math.min(u, 1) - k.z); // (off the end of a ramp, the ground drops away under it)
    if (!a.up && !b.up && k.up < 1) k.up = 0;
  };
  const facing = ({ a, b }, u) => (a.turn + (((b.turn - a.turn + 384) & 255) - 128) * Math.min(u, 1)) / 256 * TAU;
  const haunt = () => { // where the ghost is now, and how solid it looks (0 = gone)
    const { tape, kart } = ghost, now = reel(tape), { a, b, part } = now, u = leapt(a, b) ? Math.round(Math.min(part, 1)) : part;
    Object.assign(kart, { angle: facing(now, u), boost: a.flags & 1 ? 0.25 : 0, vx: (b.x - a.x) / TICK, vy: (b.y - a.y) / TICK });
    place(kart, now, u, a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u);
    return a.flags & 2 ? 0 : clamp(1 - (part - 1) / 8, 0, 1); // rolls on over the line and fades away
  };
  // ---- Replays ----
  // A ghost's run, shown as if it were being driven right now: its kart is "you", but it's "far" (as in an
  // online race: nothing here drives it, or decides what hits it) until it's over the line
  let replay = null; // its row, its tape, the extra part of that, and the buttons that are down now
  const mimic = (k, dt) => {
    const { tape, extra } = replay, now = reel(tape), { a, b, before, after, n, part } = now, jump = leapt(a, b), u = jump ? Math.round(Math.min(part, 1)) : part;
    const even = !jump && part <= 1 && !leapt(before, a) && !leapt(b, after); // a smooth curve through the moments, where it can be
    const [x, y, vx, vy] = ['x', 'y'].map((v) => {
      const p = a[v], q = b[v], m = (q - before[v]) / 2, w = (after[v] - p) / 2;
      return even ? [p + u * (m + u * (3 * (q - p) - 2 * m - w + u * (2 * (p - q) + m + w))), (m + (w - m) * u) / TICK] : [p + (q - p) * u, jump ? 0 : (q - p) / TICK];
    }).reduce((all, [at, fast], j) => { all[j] = at; all[j + 2] = fast; return all; }, []);
    Object.assign(k, { vx, vy });
    place(k, now, u, x, y);
    // What was going on. (Older ghosts only know when they were out of sight)
    const known = n * 2 + 1 < extra.length, doing = known ? extra[n * 2 + 1] : 0, state = known ? doing & 7 : a.flags & 2 ? CAUGHT : 0, was = k.state, began = state !== was;
    const shown = facing(now, u), swing = ((b.turn - a.turn + 384) & 255) - 128, going = Math.hypot(vx, vy);
    replay.held = known ? extra[n * 2] : Math.abs(swing) > 2 && Math.abs(swing) < 14 && going > 40 ? (swing < 0 ? HELD.left : HELD.right) : 0; // (a guess, for those, from which way it's turning)
    k.state = state;
    k.fall = state !== FELL ? 0 : began ? 0.001 : k.fall + dt;
    k.rescue = state !== CAUGHT ? 0 : began ? RESCUE_TIME : Math.max(0.01, k.rescue - dt);
    if (began && state === FELL) { hear('falling', k); speak(k, 'fall'); k.pit = holeAt(x, y); }
    if (began && state === CAUGHT && known) hear(track.jumps ? 'launch' : 'rescue', k);
    if (k.fall) k.up = 20 * k.fall - 130 * k.fall * k.fall;
    if (began && (state === TUMBLED || (state === SQUASHED && was !== TUMBLED))) {
      const flat = state === SQUASHED;
      if (was !== SQUASHED) { hear(flat ? 'stomphit' : 'carhit', k); speak(k, 'hurt', { delay: 0.08 }); Object.assign(k, { flat: flat ? FLAT : 0, spin: SPIN + (flat ? FLAT * 0.6 : 0), safe: PASSING, tumble: Math.atan2(vy, vx) }); }
    }
    // Which way it's pointing, for the camera: how it was seen to face, less what's only for show. (If it was
    // spinning, or nobody knows how it was steered: the way it's moving)
    const drift = doing & LEFT ? -1 : doing & RIGHT ? 1 : 0, steer = (replay.held & HELD.right ? 1 : 0) - (replay.held & HELD.left ? 1 : 0), sure = known && state !== SPUN && state !== GRABBED;
    k.steer = known ? k.steer + ((state ? 0 : steer) - k.steer) * Math.min(1, dt * 10) : 0;
    const lean = drift * 0.32 + k.steer * 0.2, back = Math.cos(shown - Math.atan2(vy, vx)) < -0.5 && going < 90;
    const toward = sure ? shown - lean : going > (known ? 20 : 60) && !back ? Math.atan2(vy, vx) : known ? k.angle : shown - lean;
    k.angle = was === null || jump ? turnTo(shown - lean) : turnTo(k.angle + turnTo(toward - k.angle) * (1 - Math.exp(-dt * (sure ? 30 : 12))));
    k.whirl = turnTo(shown - lean - k.angle);
    if (state === GRABBED) { if (began) { hear('abduct', k, 700); speak(k, 'fall', { delay: 0.1 }); } k.grab = began ? 0.001 : k.grab + dt; aboard(k); } else Object.assign(k, { grab: 0, shrink: 1 });
    if (drift && doing & CHARGED && !(k.charge > 0.9)) { sparks(k, 10); hear('charged'); }
    k.charge = !drift ? 0 : doing & CHARGED ? 1 : Math.min(0.9, (k.drift === drift ? k.charge : 0) + dt); k.drift = drift;
    const boost = a.flags & 1 && !k.spin && !state;
    if (boost && !k.boost) { hear('boost', k, 220); sparks(k, 26); k.popped = 0; }
    k.boost = boost ? 0.25 : 0; k.popped += dt;
    k.onRoad = k.low || track.onRoad(k.x, k.y, track.overhang || 3, k.z) || (storm.open && track.short?.covers(k.x, k.y));
    if (!state) { followTrack(k); dust(k, going, dt); }
  };
  const watch = (row) => {
    const tape = unpack(row);
    if (!tape) return tap('nope');
    replay = { row, tape, extra: unpack(row, 1) || [], held: 0 }; ghost = null;
    begin();
  };
  let record = null; // the time trial just finished: its row in the list, and whether it's the best
  let level = CLASSES[1], topSpeed = TOP_SPEED;
  const points = (cow, kart) => STATS[cow].map((v, k) => v + STATS[kart][k]);
  // ---- Racing other people ----
  // party is the line to the room you're in (see online.js), and crew is who's there: { place, cow,
  // kart, vote, ready, racing }, the host first. plan is what the host has set up: { count, level, cup, race,
  // points, won, wins, stage }, where cup is which grand prix (-1 for quick races), race is which one's next
  // (from 0), points, won (in the last race) and wins go by cow, and stage is 'vote' or 'scores' (all done).
  // online is the race going on, if there is one. Every device drives its own kart and tells the others
  // where it is 20 times a second. Everyone else's kart (k.far) is drawn where it should be by now, going
  // by the last thing its device said. One device, the lead, also drives the CPU cows, and the karts of
  // people who've dropped out: it's the first in the room who's still racing and still being heard from
  let party = null, plan = null, crew = [], said = '', busy = false, typed = '', online = null, told = 0, quitting = 0;
  const me = () => crew.find((p) => p.place === party?.place);
  const hosting = () => Boolean(party && crew[0]?.place === party.place);
  const look = () => party.look(picks.cow, picks.kart); // tells everyone what you've picked
  const partyOver = (why = '') => { // out of the room, for whatever reason
    const inside = Boolean(crew.length);
    party?.leave(); party = plan = null; crew = []; busy = false; said = why; typed = ''; choice = 0;
    if (!inside) return;
    restage(); enter('online');
  };
  const joinParty = (code) => {
    said = ''; busy = true;
    const mine = party = join(code, { ...picks, name: saved.name || '' }, {
      crew: (list) => {
        if (mine !== party) return;
        const arriving = !crew.length;
        if (crew.length && list.length > crew.length) tap('pick'); else if (list.length < crew.length) tap('back');
        crew = list; busy = false; rename();
        for (const p of list) pairing(RACERS[p.cow].file, KARTS[p.kart].file);
        if (me() && mode !== 'cow') picks.cow = me().cow; // (someone else may have had yours)
        if (arriving) { choice = 0; enter('room'); }
      },
      plan: (next) => {
        if (mine !== party || JSON.stringify(next) === JSON.stringify(plan)) return;
        plan = next;
        if (plan) for (const t of TRACKS) fetchSheet(t);
        if (['room', 'leaving', 'count', 'items', 'cup', 'standings'].includes(mode)) catchUp();
      },
      kart: (place, karts) => { if (mine === party && online) { online.last.set(place, party.now()); for (const it of karts) if (typeof it[0] === 'string') overheard(it); else listen(it); } },
      race: (race) => { if (mine === party) race.players.some((p) => p.place === mine.place) && raceOthers(race); },
      over: (why) => { if (mine === party) { tap('nope'); partyOver({ 'no room': 'NO ROOM HAS THAT CODE', full: 'THAT ROOM IS FULL', lost: 'THE CONNECTION WAS LOST', old: 'ONLINE RACING IS BEING UPDATED' }[why] || 'THAT DID NOT WORK'); } },
    });
  };
  const makeParty = async () => {
    if (busy) return;
    tap('pick'); said = ''; busy = true;
    try { const code = await newRoom(); if (mode === 'online' && busy) joinParty(code); } catch { if (mode === 'online' && busy) { busy = false; said = 'COULD NOT CONNECT. TRY AGAIN'; tap('nope'); } }
  };
  const type1 = (letter) => { // on the room code screen
    if (busy || typed.length > 3) return;
    tap('move'); said = ''; typed += letter;
    if (typed.length > 3) joinParty(typed);
  };
  const erase = () => { if (busy) return; tap('back'); said = ''; typed = typed.slice(0, -1); };
  const catchUp = () => { // to wherever the host's plan has got to
    if (!plan) return;
    const over = plan.stage === 'scores', prix = plan.cup >= 0;
    if (!over && !plan.race) { // the first race is next
      if (!prix) return enter('pack');
      enter('room');
      if (hosting() && ready()) nextInCup();
      return;
    }
    const byCow = (list) => Object.fromEntries(RACERS.map((r, n) => [r.file, list[n]])), points = byCow(plan.points), won = byCow(plan.won);
    cup = {
      ...(prix ? CUPS[plan.cup] : { name: 'QUICK RACE', quick: true, tracks: Array(plan.count).fill(0) }), party: true, race: over ? plan.count - 1 : plan.race - 1,
      points, won, wins: plan.wins[picks.cow], table: [...karts].sort((a, b) => points[b.cow] - points[a.cow] || won[b.cow] - won[a.cow]),
    };
    if (prix) { picks.cup = plan.cup; award(plan.level); }
    choice = 0; enter('standings');
  };
  const nextInCup = () => { tap('start'); party.start(CUPS[plan.cup].tracks[plan.race], plan.level); };
  // Whoever has typed in a name goes by that, not their cow's
  const QWERTY = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'], SYMBOLS = ['1234567890', `-/:;()$&@"`, ".,?!'"]; // an iPhone's keyboard, and what its 123 key opens
  const NAME_KEYS = [...QWERTY, ...SYMBOLS, ' '].join(''), LONGEST_NAME = 9;
  let symbols = false; // whether the 123 side is showing
  let naming = '', nameFrom = 'settings'; // what's been typed so far, and what for: 'settings', or 'create' or 'join' on the way into a room
  const rename = () => karts.forEach((k, n) => { k.name = (party ? (online?.players || crew).find((p) => p.cow === n)?.name : k === you && (replay ? replay.row.name : saved.name)) || RACERS[n].name; });
  const needsName = () => nameFrom !== 'settings' && !naming.trim(); // (it can only be left blank from the settings)
  const editName = (why) => { nameFrom = why; naming = saved.name || ''; symbols = false; tap('pick'); choice = 0; enter('name'); };
  const typeName = (letter) => { if (naming.length >= LONGEST_NAME || (letter === ' ' && !naming)) return tap('nope'); tap('move'); naming += letter; if (letter === ' ') symbols = false; }; // (a space goes back to the letters, as on an iPhone)
  const eraseName = () => { if (!naming) return; tap('back'); naming = naming.slice(0, -1); };
  const saveName = () => {
    if (needsName()) return tap('nope');
    saved.name = naming.trim(); keep(); rename(); choice = 0;
    if (nameFrom === 'create') { enter('online'); return makeParty(); }
    tap('pick');
    if (nameFrom === 'join') { said = typed = ''; enter('code'); } else enter(nameFrom);
  };
  const ready = () => crew.length > 1 && !crew.some((p) => p.racing);
  const raceOthers = ({ at, track: n, level: speed, players }) => {
    online = { rules: plan && plan.cup < 0 ? { cpu: plan.cpu ?? 1, items: plan.items ?? 0, set: plan.set || EVERY } : { cpu: 1, items: 0, set: EVERY }, since: () => (party.now() - at) / 1000, at, players, speed, round: plan?.race, last: new Map(), news: [], made: 0, drowsy: 0, lead: null };
    told = -1; quitting = 0; cup = null; series = null; ghost = null; replay = null; heading = n;
    if (track.id === TRACKS[n].id) return gridUp();
    fetchSheet(TRACKS[n]); enter('loading');
  };
  const gridUp = () => { // everyone in their karts, CPU cows in front
    const { players, speed } = online;
    level = CLASSES[speed]; topSpeed = TOP_SPEED * level.engine; boxes = track.boxes;
    field = [...karts.filter((_, n) => !players.some((p) => p.cow === n)), ...players.map((p) => karts[p.cow])];
    you = karts[players.find((p) => p.place === party.place).cow];
    karts.forEach((k, n) => {
      const p = players.find((p) => p.cow === n);
      Object.assign(k, { player: k === you, place: p?.place, cpu: !p, far: k !== you, heard: null, off: null, pace: 1, kart: p ? KARTS[p.kart].file : RACERS[n].drives });
      fitOut(k);
    });
    rename(); lineUp(); enter('ready');
  };
  const quiet = (place) => (party.now() - Math.max(online.at, online.last.get(place) || 0)) / 1000; // seconds since we last heard from them
  const gone = (place) => place !== party.place && (!crew.some((p) => p.place === place && p.racing) || quiet(place) > 5);
  const tend = (dt) => { // who drives what
    online.drowsy = Math.max(0, online.drowsy - dt);
    const awake = (p) => (p.place === party.place ? !online.drowsy : p.racing && quiet(p.place) < 3);
    const { place } = crew.find(awake) || {};
    online.lead = place;
    for (const k of field) {
      const far = k !== you && !(place === party.place && (k.cpu || gone(k.place)));
      if (far && !k.far) k.heard = null;
      k.far = far;
    }
  };
  const movedOn = (round) => Boolean(plan) && (plan.race !== round || plan.stage === 'scores'); // the host has, from that race
  const afterRace = () => {
    const { round } = online, scored = hosting() && plan?.stage === 'vote' && plan.race === round && mode === 'finish';
    if (scored) { // the host adds up the points, and moves everyone on
      const won = karts.map((k) => POINTS[order.indexOf(k)]), points = plan.points.map((v, n) => v + won[n]), wins = plan.wins.map((v, n) => v + (order[0] === karts[n] ? 1 : 0));
      party.plan(plan.race < plan.count - 1 ? { ...plan, race: plan.race + 1, points, won, wins } : plan.count > 1 ? { ...plan, points, won, wins, stage: 'scores' } : null);
    }
    online = null; restage(); choice = 0; party.back(); enter('room');
    if (!scored && movedOn(round)) catchUp();
  };
  const quitRace = () => { // it takes two taps
    if (quitting > 0) { tap('back'); return afterRace(); }
    quitting = 2.5; tap('pick'); say('AGAIN TO LEAVE', '#f86048');
  };
  const tell = () => { // where your kart is, and any others you're driving, for everyone else
    if (raceTime - told < 0.05 || online.drowsy) return;
    told = raceTime;
    const r = (v, to = 10) => Math.round(v * to) / to;
    const all = field.filter((k) => !k.far).map((k) => [karts.indexOf(k), r(raceTime, 1000), r(k.x), r(k.y), r(k.vx), r(k.vy), r(k.angle, 1000), r(k.turned || 0, 100), r(k.steer, 100), k.drift, r(k.charge || 0), r(k.up), r(k.rise), k.boost > 0 ? 1 : 0, k.at, r(k.done, 1000), r(k.fall, 100), r(k.rescue, 100), r(k.safe), r(k.spin, 100), r(k.bell), r(k.herd), r(k.grab, 100), k.via ?? -1, ringOf(k)]);
    party.send([...all, ...online.news.splice(0, 5)]); // (a few at a time, if there's ever a lot)
  };
  // Things that happen once go along with that: an item used, a hit, a box broken
  const shout = (...what) => { if (online) online.news.push(what); };
  const overheard = ([what, n, ...more]) => {
    const k = karts[n];
    if (!k?.far) return;
    const drop = (id) => { if (!id) return; spills = spills.filter((s) => s.id !== id); clouds = clouds.filter((c) => c.id !== id); flying = flying.filter((f) => f.id !== id); };
    if (what === 'use') { const [item, time, x, y, angle, target, id] = more; launch(k, ITEM_NAMES[item], { x, y, cos: Math.cos(angle), sin: Math.sin(angle), target: karts[target] || null, id, late: clamp(raceTime - time, 0, 0.5) }); }
    else if (what === 'hit') { const [hit, by, id, toward] = more; drop(id); hurt(k, null, hit, karts[by] || null, toward ?? null); }
    else if (what === 'clear') drop(more[0]);
    else if (what === 'spent') { const o = karts[more[0]]; if (o && !o.far && o.item === 'patties') spend(o); }
    else if (what === 'box' && boxes[more[0]]) crack(boxes[more[0]], k);
    else if (what === 'knock') { const d = track.drops?.[more[0]]; if (d && !d.gone) knock(d, k); }
  };
  const listen = ([n, time, x, y, vx, vy, angle, turned, steer, drift, charge, up, rise, boost, at, done, fall, rescue, safe, spin, bell, herd, grab, via, ring = 0]) => { // where someone else's is
    const k = karts[n];
    if (!k || !field.includes(k) || (k.heard && time <= k.heard.time)) return;
    if (k === you) { if (online.drowsy) Object.assign(you, { x, y, vx, vy, angle, at, up, rise, done, via: via < 0 ? null : via }); return; } // (somebody drove yours while you were away)
    if (!k.far) return;
    const was = { x: k.x, y: k.y, angle: k.angle };
    k.heard = { time, x, y, vx, vy, angle, turned, up, rise };
    if (fall && !k.fall) { hear('falling', k); speak(k, 'fall'); k.pit = holeAt(x, y); }
    if (grab && !k.grab) { hear('abduct', k, 700); speak(k, 'fall', { delay: 0.1 }); }
    if (!grab) Object.assign(k, { whirl: 0, shrink: 1 });
    Object.assign(k, { steer, drift, charge, at, boost: boost ? 0.25 : 0, done, fall, rescue, safe, spin, bell, herd, grab, via: via < 0 ? null : via, ring });
    // It isn't quite where we'd guessed: start from there, and slide over to the right place
    const now = guess(k), gap = Math.hypot(was.x - now.x, was.y - now.y);
    k.off = gap > 120 ? { x: 0, y: 0, angle: 0 } : { x: was.x - now.x, y: was.y - now.y, angle: turnTo(was.angle - now.angle) };
  };
  const guess = ({ heard: s }, time = raceTime) => { // where a kart must be by now. (After half a second of silence it just waits)
    const late = clamp(time - s.time, 0, 0.5), bend = s.turned * late, cos = Math.cos(bend / 2), sin = Math.sin(bend / 2);
    return { x: s.x + (s.vx * cos - s.vy * sin) * late, y: s.y + (s.vx * sin + s.vy * cos) * late, angle: s.angle + bend, up: Math.max(0, s.up > 0 ? s.up + s.rise * late - 190 * late * late : 0) };
  };
  const follow = (k, dt) => {
    if (!k.heard) return;
    const now = guess(k, raceTime + dt), fade = Math.exp(-dt * 9), quiet = raceTime - k.heard.time > 0.5;
    for (const part of ['x', 'y', 'angle']) k.off[part] *= fade;
    Object.assign(k, { x: now.x + k.off.x, y: now.y + k.off.y, angle: turnTo(now.angle + k.off.angle), up: now.up, fall: k.fall && k.fall + dt, rescue: Math.max(0, k.rescue - dt), vx: quiet ? 0 : k.heard.vx, vy: quiet ? 0 : k.heard.vy });
    k.z = track.levels ? pathAt(k.at).z : k.z; k.onRoad = track.onRoad(k.x, k.y, 3, k.z);
    k.herd = Math.max(0, k.herd - dt);
    if (k.grab > 0) { k.grab += dt; aboard(k); }
    if (k.via !== null) return;
    const d = (j) => { const p = pathAt(j); return (p.x - k.x) ** 2 + (p.y - k.y) ** 2; };
    for (let tries = 0; tries < 12; tries++) if (d(k.at + 1) < d(k.at)) k.at++; else if (d(k.at - 1) < d(k.at)) k.at--; else break;
  };
  // Everyone's race runs on the relay's clock, so a slow screen or a trip to another app doesn't put it out of step
  const inStep = (passed) => {
    if (!online || !(mode === 'ready' || mode === 'race' || mode === 'finish')) return passed;
    const behind = online.since() - (mode === 'ready' ? clock - 3 : raceTime);
    if (behind > 1 && mode !== 'ready') { raceTime += behind; online.drowsy = 1; return 0; } // (been away: hear how things stand before joining in)
    return clamp(behind, 0, 0.1);
  };
  const LATEST = 45; // seconds after the first finisher that the race is called off for the rest
  const tooLate = () => Boolean(online) && field.some((k) => !k.cpu && k.done && raceTime - k.done > LATEST);
  const overOnline = () => field.every((k) => k.cpu || k.done || gone(k.place)); // everyone's in, or gone
  const fitOut = (k) => { // what a kart can do, from its cow, its kart and the speed
    const [speed, pickup, turning] = points(k.cow, k.kart).map((v, j) => 1 + v * PER_POINT[j]);
    k.skill = k.cpu ? (level.cpu + CPUS[rules().cpu].speed + CPU_MIX[k.cow]) * (1 + (speed - 1) / 2) : speed;
    k.pickup = PICKUP * level.engine * pickup;
    k.turning = TURNING * turning * (0.5 + level.engine / 2);
  };
  const suitUp = (alone = false) => { // hand out karts, and work out what each cow can do
    level = CLASSES[alone ? 2 : picks.level]; // time trials are always 150cc, so times can be compared
    topSpeed = TOP_SPEED * level.engine;
    you = karts[replay ? RACERS.findIndex((c) => c.file === replay.row.cow) : picks.cow];
    field = alone ? [you] : karts;
    boxes = alone ? [] : track.boxes;
    karts.forEach((k, n) => {
      k.player = k === you; k.far = k.player && Boolean(replay);
      k.kart = k.player ? (replay ? replay.row.kart : KARTS[picks.kart].file) : RACERS[n].drives;
      k.cpu = !k.player;
      fitOut(k);
    });
    rename();
  };
  // Screens: title; type, level, cow, kart, track (the menus); loading, ready (counting
  // down), race, finish, paused; and in a grand prix: standings, then podium
  let mode = 'title';
  let begun = false; // has the song for the view from above started?
  let resumeTo = 'race', clock = 0, raceTime = 0, order = [], news = null, wrongWay = 0, spills = [], clouds = [], clangs = [], flying = [], lastDrone = 0, camera = { x: 0, y: 0, angle: 0 }, bits = [];
  const MENUS = ['type', 'level', 'cow', 'kart', 'pack', 'track', 'cup'];
  // Then, once a track is picked: its best times (time trials), and "ready to race?"
  const PAGES = ['count', 'items', 'records', 'delete', 'confirm', 'settings', 'reset', 'home', 'online', 'code', 'room', 'name', 'leaving'];
  // The first few have the CPU cows racing behind them
  const front = () => ['title', 'home', 'online', 'code', 'name', 'settings', 'reset'].includes(mode); // over the CPU cows' race
  let chosen = 0; // which of the best times is picked
  let onTimes = false; // on the keyboard, on the best times page: the arrows are in the list, not on the buttons
  // Everything there is to know about a kart that hasn't moved yet. A ghost starts from this too, so
  // whatever the game looks at on a kart, a ghost has it
  const fresh = () => ({
    vx: 0, vy: 0, vz: 0, steer: 0, up: 0, rise: 0, drift: 0, charge: 0, boost: 0, held: false, turned: 0, stuck: 0,
    done: 0, lap: 1, popped: 9, via: null, asked: 0, bumped: -9,
    item: null, left: 0, golden: 0, sauced: 9, flat: 0, bogged: 0, belt: 0, padded: '', onBelt: -9, roll: 0, wait: 0, spin: 0, safe: 0, bell: 0, herd: 0, gassed: 0, fall: 0, rescue: 0, grab: 0, through: new Map(), state: null, tumble: null, whirl: 0, shrink: 1, slick: 0, laps: [],
  });
  const lineUp = () => {
    // Two by two behind the start line, you at the back so you can see everyone
    const others = field.filter((k) => k !== you).map((k) => [Math.random(), k]).sort((a, b) => a[0] - b[0]).map(([, k]) => k); // (in a new order every race)
    (online ? field : [...others, you]).forEach((k, place) => {
      const p = pathAt(-4 - place * 4), side = field.length < 2 ? 0 : place % 2 ? 22 : -22;
      Object.assign(k, {
        ...fresh(), x: p.x - Math.sin(p.angle) * side, y: p.y + Math.cos(p.angle) * side, angle: p.angle,
        at: -4 - place * 4, z: p.z, lane: side, wander: place * 1.7,
      });
      settle(k, false);
    });
    bits = []; spills = []; clouds = []; clangs = []; flying = []; shower = []; lastDrone = 0; raceTime = 0; record = null; tape = []; extra = []; calmStorm();
    skyLuck = online ? online.at % 1e6 : Math.floor(Math.random() * 1e6); for (const b of boxes) { b.gone = b.sky === undefined ? 0 : 1e9; b.round = -1; settle(b); } news = null; wrongWay = 0;
    rank(); if (camera.rest) land();
    Object.assign(camera, { angle: you.angle, x: you.x - Math.cos(you.angle) * BEHIND, y: you.y - Math.sin(you.angle) * BEHIND });
    track.stage?.reset(); stageTime = -3;
    dip();
  };
  // The camera goes down into the tunnel after you, and tips a little on the way
  const dip = (dt = 0) => {
    if (track.hilly) return crane(dt);
    Object.assign(camera, { low: false, roofed: false, past: 0, z: 0, tilt: 0 });
    const T = track.tunnel;
    if (!T || you.via !== null) return;
    const p = pathAt(you.at), along = Math.cos(camera.angle - p.angle);
    let at = (((progress(you) - along * BEHIND / STEP) % N) + N) % N;
    if (!you.low && !track.isLow(camera.x, camera.y)) return;
    const spot = track.lowAt(camera.x, camera.y); // where it is along the tunnel, exactly
    if (spot >= 0) { const q = pathAt(spot); at = spot + ((camera.x - q.x) * Math.cos(q.angle) + (camera.y - q.y) * Math.sin(q.angle)) / STEP; }
    camera.at = at;
    if (at > T.down && at < T.up) {
      const off = track.across(((Math.round(at) % N) + N) % N, camera.x, camera.y);
      camera.low = true; camera.roofed = at > T.mouth && at < T.exit;
      camera.past = Math.abs(off) > T.wall - 2 ? Math.sign(off) : 0; // (it can swing out behind a wall, and then sees through it)
    }
    camera.z = (you.z || 0) * 0.6 + track.sink(at) * 0.4;
    const now = progress(you); // (a gentle nod where the slope starts and ends)
    if (!calm) camera.tilt = clamp(Math.round((track.sink(now + 9) - track.sink(now - 9)) / (18 * STEP) * along * LENS * 0.45), -TILT, TILT);
  };
  // On a track with hills it follows yours up and down, a little behind. It keeps to the road (so it's
  // never in a wall), well above the ground, and tips so your kart stays about where it always is
  const crane = (dt) => {
    Object.assign(camera, { low: false, roofed: false, past: 0 });
    const d = (j) => { const p = pathAt(j); return (p.x - camera.x) ** 2 + (p.y - camera.y) ** 2; };
    let at = you.at;
    for (let tries = 0; tries < 40; tries++) if (d(at - 1) < d(at)) at--; else if (d(at + 1) < d(at)) at++; else break;
    const n = ((at % N) + N) % N, p = path1(n), off = track.across(n, camera.x, camera.y), room = track.land ? Infinity : p.room[off < 0 ? 0 : 1] - 9;
    if (Math.abs(off) > room) { const m = Math.sign(off) * room - off; camera.x -= Math.sin(p.angle) * m; camera.y += Math.cos(p.angle) * m; }
    camera.at = at;
    const ground = track.heightAt(camera.x, camera.y, p.z), body = (you.z || 0) + Math.max(0, you.up - 14), ease = (fast) => (dt ? 1 - Math.exp(-dt * fast) : 1);
    camera.z = Math.max((camera.z || 0) + (Math.max(body * 0.7 + ground * 0.3, body - 20) - (camera.z || 0)) * ease(14), ground - 16); // (never far below it, even high in the air)
    const tip = clamp((calm ? 0.35 : 0.6) * (EYE * LENS / BEHIND - (EYE + camera.z - body) * LENS / (BEHIND + (camera.back || 0))), -46, 46);
    camera.tip = (camera.tip || 0) + (tip - (camera.tip || 0)) * ease(9);
    camera.tilt = Math.round(camera.tip + (calm ? 0 : Math.sin(beat * 46) * (track.stage?.live.shake || 0)));
  };
  const path1 = (n) => track.path[n];
  // Who's winning: finishers by time, then everyone else by how far they've come
  const alongShort = (k) => { const { path, from, to } = track.short; return k.at - k.at % N + from + k.via / path.length * (to - from); };
  const progress = (k) => { if (k.via !== null) return alongShort(k); const p = pathAt(k.at); return k.at + ((k.x - p.x) * Math.cos(p.angle) + (k.y - p.y) * Math.sin(p.angle)) / STEP; };
  const rank = () => {
    order = field.map((k) => [k, k.done ? 1e9 - k.done : progress(k)]).sort((a, b) => b[1] - a[1]).map(([k]) => k);
  };
  // Most tracks go around three times. One that goes from one end to the other has three legs instead,
  // and track.marks says where each one ends
  const mark = (laps) => (track.marks ? track.marks[laps - 1] : N * laps);
  const lapOf = (k) => (track.marks ? 1 + (k.at >= mark(1)) + (k.at >= mark(2)) : clamp(Math.floor(k.at / N) + 1, 1, lapCount()));
  const whichLap = () => `${track.marks ? 'LEG' : 'LAP'} ${lapOf(you)}/${lapCount()}`;
  const say = (text, color = '#f8d838', size = 2) => { news = { text, color, size, age: 0 }; }; // big words, for a moment
  // Around the islands of grass in a road, for a kart heading for this point and this far right of
  // the middle: on the side it's already on, once it's close
  const skirt = (k, at, lane) => {
    const from = (a, i) => Math.abs(((a - i.at) % N + N * 1.5) % N - N / 2) * STEP;
    for (const i of track.islands) {
      const room = i.r + 20, { half } = pathAt(at);
      if (from(at, i) > i.r + 70 && from(k.at, i) > i.r + 10) continue;
      let side = Math.sign((from(k.at, i) < i.r + 70 ? offTrack(k.x, k.y, k.z) : lane) - i.off) || 1;
      if (side * i.off + room > half - 34) side = -side; // (too tight on that side)
      lane = side > 0 ? Math.max(lane, i.off + room) : Math.min(lane, i.off - room);
    }
    return lane;
  };
  const aside = (k, p, ahead = 0) => (p.lane ? p.lane * (offTrack(k.x, k.y, k.z) < 0 ? -1 : 1) : skirt(k, k.at + ahead, 0)); // which way around a hole in the road, or an island
  // Down in the tunnel or up on the street, and how far below the street that is
  const settle = (o, was = o.low) => { if (track.hilly) { o.low = false; o.z = track.heightAt(o.x, o.y, o.z); return; } o.low = track.isLow(o.x, o.y, was); o.z = o.low ? track.depthAt(o.x, o.y) : 0; };
  const sink = (o, was, dt) => { if (track.hilly && was !== undefined) o.z = Math.max(o.z, was - 260 * dt); }; // (things that fly off the end of a ramp come down, they don't just appear there)
  const level2 = (a, b) => (!track.levels && Boolean(a.low) === Boolean(b.low)) || Math.abs((a.z || 0) - (b.z || 0)) < 30; // on the same level, so they can meet
  // The holes the meatballs leave
  const holeAt = (x, y) => track.craters.find((c) => Math.hypot(x - c.x, y - c.y) < jagged(c, Math.atan2(y - c.y, x - c.x))) || null;
  const dodge = (k, lane, ahead, room, human = false) => { // this lane, or as near to it as leaves room beside any hole coming up
    for (const c of track.drops || []) {
      const far = c.at - ((k.at % N) + N) % N;
      if (!c.comet || c.time < 0 || far < -7 || far > ahead || (human && c.missed.includes(k))) continue;
      const { half } = pathAt(c.at), m = Math.sign(c.side), open = Math.abs(c.side) * half - c.r * 1.1; // (from here to the other edge)
      lane = m * Math.min(m * lane, Math.max(open - room, (open - half) / 2));
    }
    return lane;
  };
  // A road with gaps in it (see Ribeye Rodeo): is this kart over one? For everything else the ground just carries on across
  const thisLap = (at) => (track.marks ? at : ((at % N) + N) % N); // how far around, whichever lap it is
  const offSide = (k, at) => Boolean(track.edges) && at > track.edges.from && at < track.edges.to && Math.abs(offTrack(k.x, k.y, k.z)) > track.edges.wide; // (track.edges: a stretch with nothing along its sides)
  const overGap = (k) => { if (!track.jumps || k.herd) return false; const at = thisLap(k.at), now = thisLap(progress(k)); return track.jumps.some((j) => !j.safe && at >= j.lip && at <= j.land && now > j.lip + 0.8 && now < j.land - 0.8) || offSide(k, at); };
  const gapAt = (x, y, z) => { const at = track.jumps ? track.near(x, y, z) : -1; return track.jumps?.find((j) => !j.safe && at > j.lip - 3 && at < j.land + 2); };
  const dropAt = (x, y, z) => { // where something let go of here ends up: not in a gap, but before the boost pad
    const j = gapAt(x, y, z);
    if (!j) return { x, y, z };
    const q = track.beside(j.pad - 5, offTrack(x, y, z));
    return { ...q, z: pathAt(j.pad - 5).z };
  };
  // The boost pad shoots you off its edge, exactly hard enough to come down past the far side at the speed you're going
  const CLEAR = 120; // (this far past it)
  const leap = (k) => {
    const now = thisLap(progress(k)), was = k.ran ?? now;
    k.ran = now;
    for (const j of track.jumps) if (was < j.lip && now >= j.lip && now - was < 8 && k.z + k.up - pathAt(j.lip).z < 40 && k.spin <= 0) {
      const p = pathAt(j.lip), cos = Math.cos(p.angle), sin = Math.sin(p.angle);
      let fast = k.vx * cos + k.vy * sin;
      if (fast < topSpeed) { fast = topSpeed; k.vx = cos * fast; k.vy = sin * fast; }
      const time = ((j.land - j.lip) * STEP + CLEAR) / fast, high = k.z + k.up - pathAt(j.land).z;
      k.rise = clamp(190 * time - high / time, 30, j.safe ? 150 : 1e9); k.up = Math.max(k.up, 0.5); k.boost = Math.max(k.boost, BOOST, time); k.leap = fast; // (leap: only being hit can stop you getting there)
    }
  };
  const setBack = (k) => { // onto the track, where it last was, dropped from a little way up
    const at = thisLap(k.at), gap = track.jumps?.find((j) => !j.safe && at >= j.pad && at <= j.land), { edges } = track;
    if (gap) k.at += gap.pad - 12 - at; else if (edges && at > edges.from && at < edges.to) k.at += edges.from - 10 - at;
    const q = lineAt(k, 0), m = dodge(k, aside(k, q), 12, 24);
    Object.assign(k, { x: q.x - Math.sin(q.angle) * m, y: q.y + Math.cos(q.angle) * m, angle: q.angle, z: q.z, vx: 0, vy: 0, vz: 0, stuck: 0, up: 26, rise: 0, drift: 0, boost: 0 });
    settle(k, track.roofed(((k.at % N) + N) % N));
  };
  const speedOf = (k) => k.vx * Math.cos(k.angle) + k.vy * Math.sin(k.angle);

  const BOOST = 0.9; // seconds
  const FIRE = ['#f8f8f8', '#f8e860', '#f8b020', '#f06820'];
  const sparks = (k, count) => { // a burst from the back wheels
    for (let n = 0; n < count; n++) {
      const a = k.angle + Math.PI + (Math.random() - 0.5) * 2.6, fast = 30 + Math.random() * 90, m = n % 2 ? 7 : -7;
      bits.push({ x: k.x - Math.cos(k.angle) * 6 - Math.sin(k.angle) * m, y: k.y - Math.sin(k.angle) * 6 + Math.cos(k.angle) * m, up: 2, rise: 25 + Math.random() * 50,
        vx: k.vx * 0.85 + Math.cos(a) * fast, vy: k.vy * 0.85 + Math.sin(a) * fast, life: 0.3 + Math.random() * 0.35, size: 1 + Math.random() * 1.4, color: FIRE[n % 4] });
    }
  };

  // ---- Items ----
  const smooth = (k) => k.bell > 0 || (k.boost > 0 && k.sauced < 2); // a golden bell or hot sauce: off the road is as fast as on it
  const tough = (k) => k.bell > 0 || k.herd > 0; // nothing can hurt it
  const HURT = { milkhit: ['#f8f8f8', '#d8e8f8'], pattyhit: ['#7c4428', '#b84c3c', '#f8d838'], lassohit: ['#e6bc50', '#cc9458'], bullhit: ['#c08858', '#f8f8f8', '#8c5838'], cleaverhit: ['#f8f8f8', '#a8b4c8', '#d83028'], carhit: ['#f8e8a0', '#f8f8f8', '#8898b8'], clanghit: ['#f8e8a0', '#f8f8f8', '#c89858'], gas: ['#a8d048', '#78a830', '#d0e878'], stomphit: ['#c89060', '#e0b080', '#a06c44'], cuphit: ['#7c3828', '#f8f0e8', '#b86040'], boothit: ['#8c4c2c', '#f8f0e8', '#a87838'], presshit: ['#f8c030', '#f8e080', '#d08818'], slicehit: ['#f8c030', '#f8e080', '#d08818'], cheesehit: ['#f8c030', '#f8e080', '#d08818'] };
  const TOSS_UP = { bullhit: 150, cleaverhit: 125, carhit: 110 }; // how hard these throw a cow into the air
  const spinOut = (k, colors, hit = 'milkhit', by = null, thing = null) => { // (thing: what hit it, if that was thrown or spilled)
    if (k.far || tough(k) || k.safe > 0 || k.fall > 0 || k.grab > 0) return false; // (only its own device says a kart's been hit)
    const toward = thrown(k, hit, by, thing);
    shout('hit', karts.indexOf(k), hit, karts.indexOf(by), thing?.id || 0, toward === null ? null : Math.round(toward * 100) / 100);
    hurt(k, colors, hit, by, toward);
    return true;
  };
  // A patty sends a cow head over heels, the way it was going. A golden bell or a herd knocks it
  // away from whoever hit it, and off to one side. (Anything else just spins it around: null)
  const thrown = (k, hit, by, thing) => {
    if (hit === 'pattyhit') { k.vx *= 1.35; k.vy *= 1.35; return k.angle; } // (it rolls on a bit further, and loses its speed on the way: see drive)
    if (hit === 'carhit') { // off to the side of the car it's already on (or toward the middle of the road)
      const cos = Math.cos(thing.angle), sin = Math.sin(thing.angle), across = (k.y - thing.y) * cos - (k.x - thing.x) * sin, side = Math.abs(across) > 6 ? Math.sign(across) : -1, x = -sin * side * 240, y = cos * side * 240;
      k.vx = k.vx * 0.5 + x; k.vy = k.vy * 0.5 + y;
      return Math.atan2(y, x);
    }
    if (hit === 'clanghit') { // straight away from the bell (but never over the edge, into space)
      const away = Math.hypot(k.x - by.x, k.y - by.y) > 1 ? Math.atan2(k.y - by.y, k.x - by.x) : by.angle, much = [230, 120, 50].find((v) => stays(k, Math.cos(away) * v * 0.4, Math.sin(away) * v * 0.4)) || 0;
      k.vx = k.vx * 0.8 + Math.cos(away) * much; k.vy = k.vy * 0.8 + Math.sin(away) * much;
      return away;
    }
    if (TOSS_UP[hit]) { // straight up, and on a bit (but never over the edge, into space)
      const air = TOSS_UP[hit] / 190 * 0.45, slow = [1, 0.6, 0.3].find((v) => !track.fall || track.onRoad(k.x + k.vx * v * air, k.y + k.vy * v * air, -6, k.z)) || 0;
      k.vx *= slow; k.vy *= slow;
      return k.angle;
    }
    if (!by || !['bellhit', 'herdhit'].includes(hit)) return null;
    const cos = Math.cos(by.angle), sin = Math.sin(by.angle), dx = k.x - by.x, dy = k.y - by.y, d = Math.hypot(dx, dy) || 1;
    const ahead = (dx * cos + dy * sin) / d, across = (dy * cos - dx * sin) / d;
    const side = Math.abs(across) > 0.12 ? Math.sign(across) : -Math.sign(offTrack(k.x, k.y, k.z)) || 1; // (hit dead on: towards the middle of the road)
    const push = (much) => { const a = ahead * 110, b = side * Math.max(80, Math.abs(across) * 190) * much; return [cos * a - sin * b, sin * a + cos * b]; };
    const [x, y] = [1, 0.5, 0, -0.5].map(push).find(([x, y]) => stays(k, x * 0.6, y * 0.6)) || push(0); // (never over the edge, into space)
    k.vx += x; k.vy += y;
    return Math.atan2(y, x);
  };
  const stays = (k, dx, dy) => !track.fall || k.low || track.onRoad(k.x + k.vx * 0.27 + dx, k.y + k.vy * 0.27 + dy, -4);
  const hurt = (k, colors, hit, by, tumble = null) => {
    colors ||= HURT[hit] || FIRE;
    hear(hit, k); speak(k, 'hurt', { delay: 0.08 });
    if (by && by !== k) speak(by, 'taunt', { delay: 0.55, least: k === you ? 0.6 : 0 }); // it enjoyed that
    Object.assign(k, { spin: SPIN, safe: PASSING, tumble, drift: 0, boost: 0, belt: 0, up: 0.01, rise: (TOSS_UP[hit] || (tumble === null ? 50 : 95)) + (k.vz || 0), vx: k.vx * 0.45, vy: k.vy * 0.45 });
    if (['cleaverhit', 'stomphit', 'presshit'].includes(hit)) Object.assign(k, { flat: FLAT, spin: SPIN + FLAT * 0.6, up: 0, rise: 0 });
    for (const o of field) if (o !== k) k.through.set(o, o === by && hit === 'lassohit' ? ROPED : PASSING); // nobody's held up by it
    for (let n = 0; n < 22; n++) {
      const a = Math.random() * TAU, fast = 20 + Math.random() * 60;
      bits.push({ x: k.x, y: k.y, up: 3, rise: 30 + Math.random() * 50, vx: k.vx * 0.6 + Math.cos(a) * fast, vy: k.vy * 0.6 + Math.sin(a) * fast, life: 0.4 + Math.random() * 0.4, size: 1.5 + Math.random() * 1.5, color: colors[n % colors.length] });
    }
    if (hit === 'lassohit' && by) { // the cow in front is yanked back, and the thrower pulled forward
      if (!by.far) { by.boost = 1.3; by.popped = 0; }
      sparks(by, 20);
    }
  };
  const deal = (k) => { // an item to suit the cow's place
    const { items, set } = rules(), row = (items === 1 ? FRANTIC : ODDS)[order.indexOf(k)], odds = row.map((v, n) => (items < 2 || set & (1 << n) ? v : 0));
    if (raceTime - lastDrone < (items === 1 ? DRONE_REST / 2 : DRONE_REST) || field.some((o) => o.item === 'drone')) odds[ITEM_NAMES.indexOf('drone')] = 0;
    if (!odds.some(Boolean)) odds.forEach((_, n) => { if (set & (1 << n) && (ITEM_NAMES[n] !== 'drone' || set === 1 << n)) odds[n] = 1; }); // (nothing picked that suits this place: any of them will do)
    let n = Math.random() * odds.reduce((a, b) => a + b);
    return ITEM_NAMES[odds.findIndex((chance) => (n -= chance) < 0)] || 'sauce';
  };
  const hold = (k, item) => { k.item = item; k.left = ['patties', 'sauces'].includes(item) ? 3 : 1; k.golden = 0; };
  const spend = (k) => { if (--k.left <= 0) { k.item = null; k.left = 0; } };
  // Three of something circle the kart that has them: which, and how many are left. (Other people's
  // devices send it as one number: 1 to 3 patties, 11 to 13 sauces)
  const ringOf = (k) => (k.far ? k.ring || 0 : k.item === 'patties' ? k.left : k.item === 'sauces' ? 10 + k.left : 0);
  const circling = (k) => {
    const ring = ringOf(k), n = ring % 10;
    return Array.from({ length: n }, (_, j) => { const a = beat * 3.6 + j * TAU / n, out = RING * k.size; return { x: k.x + Math.cos(a) * out, y: k.y + Math.sin(a) * out, name: ring > 10 ? 'sauce' : 'patty', on: k }; });
  };
  const useItem = (k) => {
    if (!k.item || k.roll > 0 || k.spin > 0 || k.herd > 0 || k.fall > 0 || k.rescue > 0 || k.grab > 0) return;
    const { item } = k, cos = Math.cos(k.angle), sin = Math.sin(k.angle);
    if (item === 'goldsauce') { // as many squirts as you like, until it runs out
      if (k.golden > 0 && k.boost > 0.85) return; // (not quite so fast)
      k.golden ||= GOLD_TIME;
    } else spend(k);
    const target = item === 'lasso' || item === 'bull' ? order[order.indexOf(k) - 1] || null : item === 'drone' ? order.find((o) => o !== k && !o.done) || null : null, id = online ? ++online.made * 8 + party.place : 0;
    launch(k, item, { x: k.x, y: k.y, cos, sin, target, id });
    shout('use', karts.indexOf(k), ITEM_NAMES.indexOf(item), Math.round(raceTime * 1000) / 1000, Math.round(k.x), Math.round(k.y), Math.round(k.angle * 1000) / 1000, karts.indexOf(target), id);
  };
  const launch = (k, item, { x, y, cos, sin, target, id, late = 0 }) => { // (late: how long ago it really was, if someone else's device did it)
    const squirt = item === 'goldsauce';
    item = PLAINER[item] || item;
    hear(item === 'bell' ? 'cowbell' : item, k);
    if (k === you && !squirt && ['sauce', 'bell', 'herd'].includes(item)) speak(k, 'boost', { delay: 0.12 });
    if (item === 'milk') spills.push({ id, ...dropAt(x - cos * 20, y - sin * 20, k.z), r: 16, age: late, by: k, seed: Math.random() * 9, low: k.low });
    else if (item === 'patty') flying.push({ id, kind: 'patty', x: x + cos * (14 + topSpeed * 1.75 * late), y: y + sin * (14 + topSpeed * 1.75 * late), vx: cos * topSpeed * 1.75, vy: sin * topSpeed * 1.75, by: k, age: late, life: 2.6 - late, low: k.low, z: k.z });
    else if (item === 'sauce') { k.boost = squirt ? 1 : SAUCE_TIME; k.popped = 0; k.sauced = 0; sparks(k, 26); }
    else if (item === 'lasso') flying.push({ id, kind: 'lasso', x: k.x + cos * 10, y: k.y + sin * 10, by: k, target, vx: cos * 500, vy: sin * 500, life: 3, low: k.low, z: k.z });
    else if (item === 'gas') { clouds.push({ id, ...dropAt(x - cos * 38, y - sin * 38, k.z), r: GAS, age: late, by: k, seed: karts.indexOf(k) * 2.3 + x % 7, low: k.low }); puff({ x: x - cos * 12, y: y - sin * 12, vx: k.vx, vy: k.vy }, HURT.gas, 14); }
    else if (item === 'clang') clangs.push({ by: k, age: late, x: k.x, y: k.y, z: k.z, r: 0 });
    else if (item === 'bell') { k.bell = BELL_TIME; sparks(k, 20); }
    else if (item === 'herd') { k.herd = HERD_TIME; k.late = 0; k.drift = 0; k.boost = 0; sparks(k, 20); }
    else if (item === 'bull') {
      const f = { id, kind: 'bull', x: x + cos * 16, y: y + sin * 16, angle: Math.atan2(sin, cos), at: k.at, via: null, by: k, target, age: 0, life: 9, vx: 0, vy: 0, low: k.low, z: k.z };
      flying.push(f);
      for (let t = 0; t < late; t += 1 / 60) charge(f, 1 / 60);
    } else if (item === 'drone') { lastDrone = raceTime; if (target) flying.push({ id, kind: 'drone', coming: LIFTOFF + clamp(Math.abs(target.at - k.at) * STEP / (topSpeed * 1.1), ...FLIGHT), x, y, from: { x, y }, by: k, target, age: late, life: 12, vx: 0, vy: 0, low: k.low, z: k.z, lift: 0 }); }
  };
  // A loose bull runs along the road, and once it's close straight at whoever was in front of the
  // cow that let it out. (With nobody in front, it just runs, into whoever's in the way)
  const charge = (f, dt) => {
    const fast = topSpeed * 1.6, to = f.target, near = to && !to.fall && !to.grab && level2(to, f) && Math.hypot(to.x - f.x, to.y - f.y) < 100;
    let toward;
    if (near) toward = Math.atan2(to.y - f.y, to.x - f.x);
    else {
      const q = lineAt(f, 10), narrow = q.half ?? track.road;
      let lane = aside(f, q, 10);
      if (track.drops && storm.open && !track.space) for (const d of track.drops) { const ahead = d.at - f.at % N; if (d.time >= 0 && !d.gone && Math.abs(d.side) < 1 && ahead > -3 && ahead < 30) lane = -Math.sign(d.side) * narrow * 0.45; }
      for (const c of cars) { const ahead = ((c.at - f.at) % N + N) % N; if (ahead < 45 && !q.split) lane = -c.m * 0.3; } // (past any cars)
      lane = dodge(f, lane, 50, 16);
      toward = Math.atan2(q.y + Math.cos(q.angle) * lane - f.y, q.x - Math.sin(q.angle) * lane - f.x);
    }
    f.angle = turnTo(f.angle + turnTo(toward - f.angle) * Math.min(1, dt * (near ? 14 : 8)));
    f.vx = Math.cos(f.angle) * fast; f.vy = Math.sin(f.angle) * fast;
    f.x += f.vx * dt; f.y += f.vy * dt;
    const d = (j) => { const p = pathAt(j); return (p.x - f.x) ** 2 + (p.y - f.y) ** 2; };
    for (let tries = 0; tries < 12; tries++) if (d(f.at + 1) < d(f.at)) f.at++; else break;
    const was = f.z; settle(f); sink(f, was, dt);
    const gap = gapAt(f.x, f.y, f.z), part = gap ? clamp((thisLap(f.at) - gap.lip + 3) / (gap.land - gap.lip + 6), 0, 1) : 0;
    f.hop = 4 * 60 * part * (1 - part); // (it jumps, too)
  };
  const puff = (o, colors, count = 18) => { for (let n = 0; n < count; n++) { const a = n / count * TAU, fast = 30 + Math.random() * 50; bits.push({ x: o.x, y: o.y, up: 3 + Math.random() * 10, rise: 20 + Math.random() * 45, vx: (o.vx || 0) * 0.3 + Math.cos(a) * fast, vy: (o.vy || 0) * 0.3 + Math.sin(a) * fast, life: 0.4 + Math.random() * 0.35, size: 2 + Math.random() * 2.5, color: colors[n % colors.length] }); } };
  const runBull = (f, dt) => {
    charge(f, dt);
    if (Math.random() < dt * 45) bits.push({ x: f.x, y: f.y, up: 1, rise: 20 + Math.random() * 30, vx: f.vx * 0.3 + (Math.random() - 0.5) * 40, vy: f.vy * 0.3 + (Math.random() - 0.5) * 40, life: 0.4 + Math.random() * 0.3, size: 2 + Math.random() * 2, color: track.dust[Math.floor(Math.random() * 3)] });
    if (!f.by.far) for (const s of spills) if (f.life > 0 && s.age < 40 && level2(s, f) && Math.hypot(s.x - f.x, s.y - f.y) < s.r + 3) { // it slips on spilled milk
      f.life = 0; s.age = 99; hear('milkhit', f); puff(f, HURT.milkhit);
      shout('clear', karts.indexOf(f.by), s.id); shout('clear', karts.indexOf(f.by), f.id);
    }
    for (const o of field) if (f.life > 0 && !o.far && !(o === f.by && f.age < 1.5) && ringOf(o) % 10 && ringOf(o) < 10 && level2(o, f) && circling(o).some((c) => Math.hypot(c.x - f.x, c.y - f.y) < 17)) { // it runs into a circling patty instead, and that's the end of both
      spend(o); f.life = 0; shout('clear', karts.indexOf(o), f.id); hear('pattyhit', f); puff(f, [...HURT.pattyhit, ...track.dust], 24);
    }
    for (const k of field) if (f.life > 0 && !(k === f.by && f.age < 1.5) && Math.hypot(k.x - f.x, k.y - f.y) < 11 + 5 * k.size && k.up < 16 && level2(k, f)) {
      if (k.far) { f.life = Math.min(f.life, 0.5); continue; } // (its own device says if it's been hit)
      if (!spinOut(k, null, 'bullhit', f.by, f)) { shout('clear', karts.indexOf(k), f.id); puff(f, track.dust); }
      f.life = 0;
    }
    if (f.life <= 0 && f.age > 8) puff(f, track.dust);
  };
  const alongRoad = (at) => { const n = Math.floor(at), part = at - n, a = pathAt(n), b = pathAt(n + 1); return { x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part }; }; // (in between two points, too)
  // A cowbell's ring, spreading out from whoever rang it: it knocks everyone near away, and smashes
  // or blows away anything coming at them
  const ringOut = (c, dt) => {
    const { by } = c, own = !by.far, clear = (o) => { if (own) shout('clear', karts.indexOf(by), o.id); };
    const clanged = Math.floor(c.age / SWING);
    c.age += dt; c.x = by.x; c.y = by.y; c.low = by.low; c.z = by.z; c.r = CLANG * Math.min(1, c.age / CLANG_TIME);
    if (Math.floor(c.age / SWING) > clanged && c.age < SWING * SWINGS) hear('clang', by, 420, { n: Math.floor(c.age / SWING) });
    const caught = (o, more = 0) => Math.hypot(o.x - c.x, o.y - c.y) < c.r + more && level2(o, c);
    for (const k of field) if (k !== by && !k.far && k.up < 30 && caught(k)) spinOut(k, null, 'clanghit', by);
    for (const f of flying) if (f.life > 0 && !f.done && (f.by !== by || f.target === by) && caught(f)) {
      f.life = 0; clear(f); hear('clanged', f);
      puff({ x: f.x, y: f.y }, f.kind === 'drone' ? ['#f8f8f8', '#a8b4c8', '#483c50', '#f8b020'] : f.kind === 'bull' ? [...HURT.bullhit, ...track.dust] : HURT[`${f.kind}hit`], 26);
    }
    for (const s of spills) if (s.age < 40 && s.age > 0.5 && caught(s)) { s.age = 99; clear(s); puff(s, HURT.milkhit, 12); }
    for (const g of clouds) if (g.age < GAS_TIME - 0.6 && g.age > 0.5 && caught(g, 10)) { g.age = GAS_TIME - 0.6; puff(g, HURT.gas, 16); }
  };
  // The butcher's drone. Its timing is the same on every screen
  const locked = (f) => f.age >= f.coming + AIMING;
  const flyDrone = (f, dt) => {
    const { target: to } = f, wasZ = f.z, was = f.age - dt, drop = f.coming + AIMING, land = drop + FALLING, landed = f.age >= land;
    if (!f.missed && !f.done) {
      if (f.age < f.coming) { // up in front of whoever sent it, keeping pace with them, then off down the road, faster and faster
        const { by } = f, up = Math.min(1, f.age / LIFTOFF), t = Math.max(0, f.age - LIFTOFF) / (f.coming - LIFTOFF), part = t * t * (3 - 2 * t), out = 16 + 34 * up;
        const start = alongRoad(by.at), end = alongRoad(to.at), here = alongRoad(by.at + (to.at - by.at) * part);
        f.x = here.x + (by.x + Math.cos(by.angle) * out - start.x) * (1 - part) + (to.x - end.x) * part;
        f.y = here.y + (by.y + Math.sin(by.angle) * out - start.y) * (1 - part) + (to.y - end.y) * part;
        if (t <= 0 || t > 0.95) { const from = t <= 0 ? by : to; f.low = from.low; f.z = from.z || 0; } else settle(f);
      } else { f.x = to.x; f.y = to.y; f.low = to.low; f.z = to.z || 0; }
      if (locked(f) && to.sauced < f.age - drop + EARLY) f.missed = true; // it's off, and the cleaver stays where it was aimed
    }
    const high = f.low || (indoors(to) && f.age > f.coming - 1) ? 26 : HOVER + 14 * clamp((f.coming - f.age) * 1.5, 0, 1); // (higher on the way, so everyone sees it go over)
    f.lift = f.age < f.coming ? Math.min(high, 3 + 51 * Math.min(1, f.age / LIFTOFF) ** 1.4) : landed ? f.lift + 110 * dt : high;
    if (!locked(f) || f.held === undefined) f.held = f.lift + (calm ? 0 : Math.sin(f.age * 5) * 1.5 * Math.min(1, f.age)); // how high it lets go from
    if (f.age >= f.coming && !locked(f)) { // beeping faster and faster
      const beeps = (age) => { const t = Math.max(0, age - f.coming) / AIMING; return Math.floor(t * 4 + t * t * 7); };
      if (beeps(f.age) > beeps(was) || was < f.coming) hear('aim', to, 300);
    }
    if (locked(f) && was < drop) { hear('locked', to, 420); if (to === you) say('LOCKED ON!', '#f86048', tall() ? 1 : 2); }
    if (landed && !f.done) {
      f.done = true; f.on = null; hear('cleaver', f, 600);
      puff(f, [...track.dust, '#f8f8f8'], 24);
      for (const k of field) if (!k.far && !(f.missed && k === to) && level2(k, f) && Math.hypot(k.x - f.x, k.y - f.y) < (k === to ? 60 : 26)) spinOut(k, null, 'cleaverhit', f.by);
      f.life = 1.8;
    }
    // It stays on top of whoever it lands on, then bounces off behind them as they pop up
    const under = f.done && !f.missed && to.flat > 0;
    if (under) { f.on = to; f.x = to.x; f.y = to.y; f.low = to.low; f.z = to.z || 0; } else if (f.on) { f.on = null; f.off = 0; }
    if (f.off !== undefined) f.off += dt;
    sink(f, wasZ, dt);
  };
  const crack = (b, k) => { // an item box
    b.gone = b.sky === undefined ? 1.36 : 1e9; // seconds until it's back. (One from the sky is only good once)
    hear('box', k, 300);
    for (let n = 0; n < 14; n++) bits.push({ x: b.x, y: b.y, up: 6, rise: 20 + Math.random() * 50, vx: k.vx * 0.6 + (Math.random() - 0.5) * 90, vy: k.vy * 0.6 + (Math.random() - 0.5) * 90, life: 0.3 + Math.random() * 0.4, size: 1.6 + Math.random() * 1.6, color: ['#2c68d8', '#f8f4ec', '#d83028'][n % 3] }); // plastic, milk and caps
  };
  // Boxes that drop out of the sky (track.boxRain), a few at a time, each somewhere else on the road every time.
  // It all follows from the race's clock and one number, so online they're in the same places for everybody
  let skyLuck = 0;
  const FALL = 1.15, rainBoxes = () => {
    const { many, every, first, stay } = track.boxRain;
    for (const b of boxes) if (b.sky !== undefined) {
      const since = raceTime - first - b.sky * every, round = Math.floor(since / (many * every)), age = since - round * many * every;
      if (round < 0) continue;
      if (b.round !== round) {
        const random = randomFrom(skyLuck + b.sky * 977 + round * 7919);
        for (let tries = 0; tries < 12; tries++) { const p = pathAt(Math.floor(random() * N)), side = (random() * 2 - 1) * (p.half - 28); b.x = p.x - Math.sin(p.angle) * side; b.y = p.y + Math.cos(p.angle) * side; if (!boxes.some((o) => o !== b && o.gone < 9 && Math.hypot(o.x - b.x, o.y - b.y) < 110)) break; } // (not on top of the others)
        Object.assign(b, { round, gone: 0, down: false }); settle(b);
      }
      const t = age - FALL;
      b.up = t < 0 ? 460 * (1 - (age / FALL) ** 2) : 20 * Math.abs(Math.sin(t * 7)) * Math.exp(-t * 3.5); // down it comes, and bounces
      if (t >= 0 && !b.down) { b.down = true; if (b.gone <= 0) { hear('land', b, 420); for (let n = 0; n < 8; n++) { const a = n / 8 * TAU; bits.push({ x: b.x, y: b.y, z: b.z, up: 2, rise: 14 + Math.random() * 14, vx: Math.cos(a) * 55, vy: Math.sin(a) * 55, life: 0.4, size: 2.2, color: track.dust[n % 3] }); } } }
      if (age > stay) b.gone = 1e9; else b.blink = age > stay - 1.5; // (nobody wanted it)
    }
  };
  const moveItems = (dt) => {
    if (track.boxRain && (mode === 'race' || mode === 'finish')) rainBoxes();
    for (const k of field) {
      k.sauced += dt;
      if (k.flat > 0 && (k.flat -= dt) <= 0) { // out from under the cleaver, and up it goes
        k.flat = 0;
        if (!k.far && k.spin > 0) { k.up = 0.01; k.rise = TOSS_UP.cleaverhit; }
      }
      for (const timer of ['spin', 'safe', 'bell', 'gassed']) k[timer] = Math.max(0, k[timer] - dt);
      if (k === you && k.roll > 0 && Math.floor(k.roll * 11) !== Math.floor((k.roll - dt) * 11)) hear(k.roll > dt ? 'spin' : 'got', you, 0, { n: Math.floor(k.roll * 11) });
      if (k.far) continue; // (its own device sees to the rest)
      if (k.golden > 0 && (k.golden -= dt) <= 0) Object.assign(k, { item: null, left: 0, golden: 0 });
      // Brushing against someone's circling patties hits you with one of them
      for (const o of field) if (o !== k && ringOf(o) > 0 && ringOf(o) < 10 && Math.hypot(o.x - k.x, o.y - k.y) < 50 && level2(o, k) && k.up < 12 && circling(o).some((c) => Math.hypot(c.x - k.x, c.y - k.y) < 8 * k.size) && !phasing(o, k) && spinOut(k, null, 'pattyhit', o)) {
        if (o.far) { o.ring--; shout('spent', karts.indexOf(k), karts.indexOf(o)); } else spend(o);
      }
      if (k.roll > 0 && (k.roll -= dt) <= 0) { hold(k, deal(k)); k.wait = (0.6 + Math.random() * 2.5) / level.engine * (track.frenzy ? 0.5 : 1); }
      for (const b of boxes) if (b.gone <= 0 && !(b.up > 34) && Math.hypot(b.x - k.x, b.y - k.y) < 9 + 7 * k.size && level2(b, k)) {
        crack(b, k);
        shout('box', karts.indexOf(k), boxes.indexOf(b));
        if (!k.item && k.roll <= 0 && k.herd <= 0 && !k.done) k.roll = rules().items === 1 || track.frenzy ? 0.8 : 1.2; // one item at a time
      }
    }
    for (const b of boxes) b.gone -= dt;
    for (const s of spills) {
      s.age += dt;
      for (const k of field) {
        if (k.far || (s.by === k && s.age < 1) || k.up > 5 || Math.hypot(s.x - k.x, s.y - k.y) > s.r + 4 || !level2(s, k)) continue;
        if (tough(k)) { s.age = 99; shout('clear', karts.indexOf(k), s.id); } // splashed away
        else if (spinOut(k, null, 'milkhit', s.by, s)) s.age = Math.max(s.age, 99);
      }
    }
    spills = spills.filter((s) => s.age < 40);
    // A gas cloud hangs around for everyone, not just the first to find it. (Each device can see for
    // itself who's in it, so there's nothing to tell the others)
    for (const c of clouds) {
      c.age += dt;
      if (c.age < GAS_TIME - 0.6) for (const k of field) {
        if ((c.by === k && c.age < 1.5) || k.up > 14 || k.fall || k.grab || k.rescue || k.safe > 0 || tough(k) || !level2(c, k) || Math.hypot(c.x - k.x, c.y - k.y) > c.r * Math.min(1, 0.4 + c.age * 2)) continue;
        if (k.gassed <= 0) { hear('stink', k); speak(k, 'hurt', { delay: 0.15 }); }
        k.gassed = WOOZY;
      }
    }
    clouds = clouds.filter((c) => c.age < GAS_TIME);
    for (const c of clangs) ringOut(c, dt);
    clangs = clangs.filter((c) => c.age < SWING * SWINGS);
    for (const k of field) if (k.gassed > 0 && k !== you && Math.random() < dt * 14) bits.push({ x: k.x, y: k.y, up: 8 + Math.random() * 8, rise: 25, vx: k.vx * 0.8 + (Math.random() - 0.5) * 20, vy: k.vy * 0.8 + (Math.random() - 0.5) * 20, life: 0.5, size: 2.4, color: HURT.gas[Math.floor(Math.random() * 3)] });
    for (const f of flying) {
      f.life -= dt; f.age = (f.age || 0) + dt;
      if (f.kind === 'bull') { runBull(f, dt); continue; }
      if (f.kind === 'drone') { flyDrone(f, dt); continue; }
      if (f.kind === 'patty') {
        const was = f.z; settle(f); sink(f, was, dt);
        if ((f.low ? Math.abs(track.across(track.lowAt(f.x, f.y), f.x, f.y)) > track.tunnel.wall - 4 : track.verge && track.pastEdge(f.x, f.y, f.z) > track.verge && !track.open?.(f.x, f.y) && !track.short?.covers(f.x, f.y)) || obstacles().some((s) => !f.low && Math.hypot(s.x - f.x, s.y - f.y) < s.r + 4) || f.x < EDGE || f.y < EDGE || f.x > track.size - EDGE || f.y > track.size - EDGE) f.life = 0;
        if (f.life > 0 && cars.some((c) => inCar(c, f, 3))) { f.life = 0; hear('pattyhit', f); puff(f, HURT.pattyhit, 12); } // (splat, on the side of a car)
        for (const k of field) if (f.life > 0 && !k.far && !(k === f.by && f.age < 0.5) && Math.hypot(k.x - f.x, k.y - f.y) < 13 && level2(k, f)) { if (!spinOut(k, null, 'pattyhit', f.by, f)) shout('clear', karts.indexOf(k), f.id); f.life = 0; }
      } else {
        const to = f.target || f.by, part = clamp(Math.hypot(f.x - f.by.x, f.y - f.by.y) / (Math.hypot(to.x - f.by.x, to.y - f.by.y) || 1), 0, 1);
        f.z = (f.by.z || 0) * (1 - part) + (to.z || 0) * part; f.low = part < 0.5 ? f.by.low : to.low;
        const go = f.target || f.by, fast = Math.max(topSpeed, Math.hypot(f.by.vx, f.by.vy)) + 330;
        if (f.target) {
          const dx = go.x - f.x, dy = go.y - f.y, d = Math.hypot(dx, dy) || 1;
          f.vx = dx / d * fast; f.vy = dy / d * fast;
          if (d < 16) {
            if (f.target.far) f.life = Math.min(f.life, 0.5); // (caught, if its own device says so)
            else { f.life = 0; spinOut(f.target, null, 'lassohit', f.by, f); }
          }
        } else if (f.age > 0.7) f.life = 0;
      }
      f.x += f.vx * dt; f.y += f.vy * dt;
    }
    flying = flying.filter((f) => f.life > 0);
  };
  // When a CPU cow uses what it's holding
  const plot = (k, dt) => {
    if (!k.item || k.roll > 0 || k.done) return;
    k.wait -= dt;
    const kind = PLAINER[k.item] || k.item;
    if (kind === 'sauce') for (const f of flying) if (f.kind === 'drone' && f.target === k && locked(f) && !f.done && f.dare === undefined && f.age > f.coming + AIMING + 0.3) { f.dare = Math.random() < CPUS[rules().cpu].wits; if (f.dare) return useItem(k); } // (most of them know how to dodge it)
    if (kind === 'clang' && flying.some((f) => f.target === k && !f.done && Math.hypot(f.x - k.x, f.y - k.y) < 60 && (f.kind === 'bull' || (f.kind === 'drone' && f.age > f.coming + 0.8)))) { if (k.dared === undefined) k.dared = Math.random() < CPUS[rules().cpu].wits; if (k.dared) { k.dared = undefined; return useItem(k); } } else k.dared = undefined; // (or to ring a cowbell at it)
    if (k.wait > 0) return;
    const cos = Math.cos(k.angle), sin = Math.sin(k.angle), place = order.indexOf(k);
    const near = (from, to, wide) => field.some((o) => { // is anyone this far ahead (or behind, if minus), in line?
      const dx = o.x - k.x, dy = o.y - k.y, front = dx * cos + dy * sin;
      return o !== k && front > from && front < to && Math.abs(dy * cos - dx * sin) < wide;
    });
    const straight = [4, 12, 20, 28].every((j) => Math.abs(lineAt(k, j).bend) < 0.003), bored = k.wait < (track.frenzy ? -3.5 : -9);
    const ready = { milk: near(-150, -15, 30), gas: near(-190, -25, 40), clang: near(-55, 45, 45), patty: near(25, 260, 9), sauce: straight && place > 0, lasso: place > 0 && (order[place - 1].at - k.at) * STEP < 700, bull: place > 0 && (order[place - 1].at - k.at) * STEP < 1500, drone: place > 0, bell: true, herd: true }[kind];
    if (ready || bored) { useItem(k); if (k.item) k.wait = kind === 'patty' ? 0.7 : k.golden ? 0.8 : SAUCE_TIME; } // (a moment before the next, if there are more)
  };
  // Running with the herd: carried along the middle of the track
  const stampede = (k, dt) => {
    k.herd = Math.max(0.001, k.herd - dt);
    const q = lineAt(k, 10), fast = Math.min(topSpeed * 1.5, Math.hypot(k.vx, k.vy) + 700 * dt), m = dodge(k, aside(k, q, 10), 50, 16);
    k.angle = turnTo(k.angle + turnTo(Math.atan2(q.y + Math.cos(q.angle) * m - k.y, q.x - Math.sin(q.angle) * m - k.x) - k.angle) * Math.min(1, dt * 8));
    k.vx = Math.cos(k.angle) * fast; k.vy = Math.sin(k.angle) * fast;
    k.x += k.vx * dt; k.y += k.vy * dt;
    if (track.hilly && k.up > 0) { k.rise -= 380 * dt; k.up = Math.max(0, k.up + k.rise * dt); } else k.up = k.rise = 0; // (off a ramp, all together)
    Object.assign(k, { drift: 0, steer: 0, onRoad: true, safe: 1 });
    followTrack(k);
    if (Math.random() < dt * 70) bits.push({ x: k.x + (Math.random() - 0.5) * 40, y: k.y + (Math.random() - 0.5) * 40, up: 1, rise: 25 + Math.random() * 30, vx: k.vx * 0.4, vy: k.vy * 0.4, life: 0.5 + Math.random() * 0.3, size: 2 + Math.random() * 2.5, color: track.dust[Math.floor(Math.random() * 3)] });
    if (k.herd > 0.001) return;
    k.late += dt;
    // Time's up, but the herd only lets go where the road ahead is straight enough to
    // take over. If that's a long way off, a gentle bend will do.
    const eased = k.late > (track.fall && level.engine > 1 ? 5 : 2), room = Math.round(46 * Math.max(1, level.engine)), bend = (from, to) => { let most = 0; for (let j = from; j < to; j++) most = Math.max(most, Math.abs(lineAt(k, j).bend)); return most; };
    const curvy = eased && k.late > 3 && !track.fall, safe = curvy ? bend(-2, 16) < 0.0045 && bend(16, 32) < 0.0075 : eased ? bend(-2, 16) < 0.0035 && bend(16, 40) < 0.0056 : bend(-2, room) < (track.fall ? 0.0022 : 0.0027);
    const blocked = k.late < 4 && storm.open && track.drops?.some((d) => !d.gone && Math.abs(d.side) < 1 && d.at - k.at % N > (d.comet ? -8 : 0) && d.at - k.at % N < (d.comet ? 20 : room)); // (nor right in front of something)
    if (!safe || blocked || lineAt(k, 0).split || lineAt(k, 30).split || skirt(k, k.at, 0) || skirt(k, k.at + 30, 0) || Math.abs(turnTo(lineAt(k, 4).angle - k.angle)) > 0.09) return;
    const calmer = Math.min(1, topSpeed / fast); // back to a speed you can steer at
    Object.assign(k, { herd: 0, vx: k.vx * calmer, vy: k.vy * calmer, safe: 1.5 });
  };
  const followTrack = (k) => {
    if (k.via === null && indoors(k)) { // just drove in
      const { path } = track.short;
      k.via = path.reduce((best, p, j) => (Math.hypot(p.x - k.x, p.y - k.y) < Math.hypot(path[best].x - k.x, path[best].y - k.y) ? j : best), 0);
    }
    if (k.via !== null) {
      const { path } = track.short, d = (j) => (path[j] ? (path[j].x - k.x) ** 2 + (path[j].y - k.y) ** 2 : 1e9);
      for (let tries = 0; tries < 12; tries++) if (d(k.via + 1) < d(k.via)) k.via++; else if (d(k.via - 1) < d(k.via)) k.via--; else break;
      k.at = Math.round(alongShort(k));
      // Out the other end, or not taking it after all
      if (k.via >= path.length - 1 || (!indoors(k) && (k.player || d(k.via) > 130 ** 2))) k.via = null; else return;
    }
    // Keep count of how far along the track the kart is
    for (let tries = 0; tries < 12; tries++) {
      const d = (j) => { const p = pathAt(j); return (p.x - k.x) ** 2 + (p.y - k.y) ** 2; };
      if (d(k.at + 1) < d(k.at)) k.at++; else if (d(k.at - 1) < d(k.at)) k.at--; else break;
    }
    if (k.onRoad && !k.up && !k.low && !track.open?.(k.x, k.y)) { // (in the bull's ring you can go where you like)
      // Back on the track somewhere else. A little further along (or back) is fine;
      // cutting across the farm isn't
      const here = track.near(k.x, k.y, k.z), p = pathAt(k.at);
      if (here >= 0 && Math.hypot(p.x - k.x, p.y - k.y) > track.road + 40) {
        const skip = here - k.at - N * Math.round((here - k.at) / N);
        if (Math.abs(skip) < N * (track.skip || 0.17)) k.at += skip;
        else { if (k === you && mode === 'race') { say('NO SHORTCUTS!', '#f86048', 2); hear('wrong'); sound.effect('putback', { delay: 0.35 }); } setBack(k); }
      }
    }
  };
  // On a track with hills: the ground goes up and down under a kart, and it takes off wherever that drops away
  // faster than it falls. ("up" is how high it is above the ground, "vz" how fast the ground is rising)
  const climb = (k, dt) => {
    const was = k.z || 0;
    settle(k);
    if (k.z - was > 26 + k.up && !k.rescue) { // backing into the end of a ramp: that's a wall
      k.x -= k.vx * dt * 1.6; k.y -= k.vy * dt * 1.6; k.vx *= -0.35; k.vy *= -0.35; settle(k);
      if (k.z - was > 26 + k.up) k.up = 0.001;
    }
    const by = k.z - was, falls = k.vz * dt - 190 * dt * dt;
    if (k.fall || k.grab || k.rescue || !dt) { k.ran = undefined; return; }
    if (k.up > 0) { k.up -= by; if (k.up <= 0) { k.up = 1e-3; k.rise = Math.min(k.rise, -20); } }
    else if (by < falls - 0.25) { k.rise = Math.min(k.vz, 125) - 380 * dt; k.up = falls - by; }
    k.vz += (clamp(by / dt, -140, 140) - k.vz) * Math.min(1, dt * 30);
    if (track.jumps) leap(k);
  };
  const STILL = { steer: 0, gas: false, brake: false, hop: false };

  const drive = (k, dt) => {
    if (k.herd > 0) return stampede(k, dt);
    if (k.grab > 0) return ride(k, dt);
    if (k.fall > 0) { // over the edge, tumbling into space
      k.fall += dt; k.rise -= 260 * dt; k.up += k.rise * dt;
      if (k.pit) { // down through a hole, clear of its sides
        const slow = Math.exp(-dt * 7), pull = Math.min(1, dt * 5);
        k.vx *= slow; k.vy *= slow; k.x += (k.pit.x - k.x) * pull; k.y += (k.pit.y - k.y) * pull;
      }
      k.x += k.vx * dt * 0.6; k.y += k.vy * dt * 0.6;
      if (k.fall > FALL_TIME && track.jumps) { // the fans pass it back up onto the road
        const { x, y } = k, z = k.z + k.up;
        setBack(k); hear('launch', k, 260); Object.assign(k, { toss: { x, y, z, x2: k.x, y2: k.y }, fall: 0, spin: 0, rescue: RESCUE_TIME, safe: RESCUE_TIME + 1, bell: 0, drift: 0, x, y });
        settle(k); k.up = z - k.z;
      } else if (k.fall > FALL_TIME) { setBack(k); if (k === you) hear('rescue'); Object.assign(k, { fall: 0, up: 44, rescue: RESCUE_TIME, safe: RESCUE_TIME + 1, bell: 0, drift: 0 }); }
      return;
    }
    if (k.rescue > 0) { // a UFO caught you, and lowers you onto the road
      if (k.toss) {
        const { x, y, z, x2, y2 } = k.toss, left = Math.max(0, k.rescue - dt), t = 1 - left / RESCUE_TIME, end = pathAt(k.at).z;
        k.x = x + (x2 - x) * t; k.y = y + (y2 - y) * t; settle(k);
        Object.assign(k, { rescue: left, up: Math.max(0, z + (end - z) * t + 420 * t * (1 - t) - k.z), steer: 0, held: k.input.hop });
        if (!left) { k.toss = null; k.up = 0; }
        return;
      }
      k.rescue = Math.max(0, k.rescue - dt); k.up = 44 * (k.rescue / RESCUE_TIME) ** 1.5; k.steer = 0; k.held = k.input.hop;
      return;
    }
    const cos = Math.cos(k.angle), sin = Math.sin(k.angle), input = k.spin > 0 ? STILL : k.input;
    let ahead = k.vx * cos + k.vy * sin, slide = k.vy * cos - k.vx * sin;
    const wet = track.pond && Math.hypot(k.x - track.pond.x, k.y - track.pond.y) < track.pond.r;
    if (k === you && wet && !k.wet) hear('splash');
    k.wet = wet;
    k.onRoad = k.low || track.onRoad(k.x, k.y, track.overhang || 3, k.z) || (storm.open && track.short?.covers(k.x, k.y));
    const ice = indoors(k);
    if (k.up === 0 && ((track.fall && !k.onRoad) || overGap(k))) { hear('falling', k); speak(k, 'fall'); Object.assign(k, { fall: 0.001, rise: 20, spin: 0, boost: 0, drift: 0, pit: holeAt(k.x, k.y) }); return; }
    // Sauce on the road: no grip for a moment
    k.slick = Math.max(0, k.slick - dt);
    for (const s of track.slicks || []) if (k.up === 0 && !tough(k) && Math.hypot(k.x - s.x, k.y - s.y) < s.r + 3) { if (k === you && k.slick <= 0) hear('squish'); k.slick = 0.45; k.sauce = s.sauce; }
    let top = topSpeed * k.skill * (k.pace || 1) * (track.stage?.live.hurry || 1) * (k.bell > 0 ? 1.16 : smooth(k) ? 1 : wet ? 0.28 : k.onRoad || k.up > 0 ? 1 : track.rough);
    if (k.gassed > 0) top *= 0.88;
    if (track.hilly && k.up === 0) top *= clamp(1 - k.vz / Math.max(80, Math.abs(ahead)) * 0.4, 0.86, 1.12); // (slower uphill, faster down)
    k.popped = (k.popped ?? 9) + dt;
    if (k.bogged > 0) { k.bogged -= dt; if (!smooth(k)) top = Math.min(top, topSpeed * BELT[1]); } // (on the red belt)
    if (k.belt > 0) { k.belt -= dt; if (k.onRoad) top = Math.max(top, topSpeed * BELT[0]); }
    const pad = track.jumps && k.spin <= 0 && k.up < 30 && track.jumps.some((j) => thisLap(k.at) >= j.pad && thisLap(k.at) <= j.lip);
    if (pad && ahead > 0) { if (!k.padding) { k.popped = 0; hear('boost', k, 220); sparks(k, 20); } k.boost = Math.max(k.boost, BOOST); ahead = Math.max(ahead, Math.min(topSpeed * 1.15, ahead + 1100 * dt)); }
    k.padding = pad;
    if (k.up === 0 || k.spin > 0) k.leap = 0;
    if (k.boost > 0) { k.boost -= dt; top = Math.max(top, topSpeed * (track.stage?.live.hurry || 1) * (k.onRoad || smooth(k) ? 1.22 : 0.9)); }

    if (input.brake) ahead = Math.max(ahead - (ahead > 0 ? 430 : 160) * dt, -70);
    else if (input.gas) ahead += ahead < top ? Math.min(k.pickup * (k.boost > 0 ? 3 : k.belt > 0 ? 2.2 : 1) * (1.12 - ahead / top) * dt, top - ahead) : (top - ahead) * (k.bogged > 0 ? 4 : 2.6) * dt;
    else ahead -= ahead * (k.flat > 0 ? 5 : k.spin > 0 && k.tumble !== null ? 1.7 : 0.8) * dt;

    if (k.leap) ahead = Math.max(ahead, k.leap * 0.93);

    // Hop; land with the button still held while steering, and the kart drifts
    if (input.hop && !k.held && k.up === 0) { k.rise = 62 + k.vz; k.up = 0.01; if (k === you) hear('hop'); }
    k.fresh = input.hop && (k.fresh || !k.held); // (each press is good for one drift: coming off a slope or a bump can't start another)
    k.held = input.hop;
    if (k.up > 0) {
      k.rise -= 380 * dt; k.up += k.rise * dt;
      if (k.up <= 0) {
        if (k === you && k.rise < -90) hear('land'); // (from higher than a hop)
        k.up = 0;
        if (k.spin > 0.45 && k.tumble !== null && k.onRoad && !overGap(k)) { // still tumbling: it bounces
          k.up = 0.01; k.rise = 48 + k.vz; hear('land', k);
          for (let n = 0; n < 10; n++) bits.push({ x: k.x, y: k.y, up: 1, rise: 20 + Math.random() * 30, vx: k.vx * 0.5 + (Math.random() - 0.5) * 80, vy: k.vy * 0.5 + (Math.random() - 0.5) * 80, life: 0.35 + Math.random() * 0.3, size: 1.6 + Math.random() * 2, color: track.dust[n % 3] });
        }
        if (!k.drift && k.fresh && Math.abs(input.steer) > 0.3 && ahead > topSpeed * 0.45) { // (one that's already going carries on, whichever way you're steering when a slope drops away under you)
          k.drift = Math.sign(input.steer); k.charge = 0; k.fresh = false; }
      }
    }
    if (k.drift) {
      const before = k.charge;
      k.charge += dt * (k.onRoad || smooth(k) ? 1 : 0.3);
      if (before <= 0.9 && k.charge > 0.9) { sparks(k, 10); if (k === you) hear('charged'); } // fully charged: a pop of sparks says so
      if (!input.hop || ahead < topSpeed * 0.35) {
        if (!input.hop && k.charge > 0.9) { // a good long drift ends in a burst of speed
          k.boost = BOOST; k.popped = 0;
          hear('boost', k, 220); if (k === you && Math.random() < 0.3) speak(k, 'boost');
          sparks(k, 26);
        }
        k.drift = 0;
      }
    }
    k.steer += (input.steer - k.steer) * Math.min(1, dt * 10);
    const woozy = k.gassed > 0 && !tough(k) ? Math.min(1, k.gassed) * Math.sin(raceTime * 5.2 + karts.indexOf(k)) * (track.fall ? 0.9 : 1.6) : 0; // (weaving about, after a gas cloud)
    const grip = Math.min(1, Math.abs(ahead) / 80) * Math.sign(ahead) * (1.2 - 0.3 * Math.max(0, ahead) / topSpeed);
    const turn = k.drift ? (k.drift * 1.15 + k.steer * 0.9) * k.turning / TURNING : k.steer * k.turning * grip * (k.slick > 0 ? 0.8 : 1) * (ice ? 0.92 : 1) + woozy * Math.max(0, grip);
    k.angle = turnTo(k.angle + turn * dt);
    k.turned = turn;
    if (track.valley && k.up === 0) { // the ground leans: it pulls you sideways, back down toward the road
      const x = -sin * 8, y = cos * 8;
      slide -= clamp((track.heightAt(k.x + x, k.y + y) - track.heightAt(k.x - x, k.y - y)) / 16, -0.6, 0.6) * track.valley.pull * dt * Math.min(1, Math.abs(ahead) / 60);
    }
    // Dirt is slippery: sideways motion dies away, slower while drifting
    const kept = slide * Math.exp(-dt * (k.up > 0 ? 1 : k.slick > 0 ? 0.9 : ice ? 2.2 : k.drift ? 3 : 7));
    ahead += Math.abs(slide - kept) * (k.drift ? 0.45 : 0.2);
    // (the kart's nose has turned, but its motion hasn't yet)
    k.vx = cos * ahead - sin * kept; k.vy = sin * ahead + cos * kept;
    k.x += k.vx * dt; k.y += k.vy * dt;

    followTrack(k);
    dust(k, ahead, dt, wet, ice);
  };
  const dust = (k, ahead, dt, wet = false, ice = indoors(k)) => { // and clods, and sparks
    const cos = Math.cos(k.angle), sin = Math.sin(k.angle);
    if (k.up === 0 && Math.abs(ahead) > 60 && Math.random() < dt * (k.slick > 0 ? 70 : k.drift && k.charge > 0.9 ? 110 : k.drift ? 60 : k.onRoad ? 12 : 26)) {
      const m = Math.random() < 0.5 ? -1 : 1, hot = k.drift && k.charge > 0.9;
      const colors = wet ? ['#90d0f8', '#f8f8f8'] : ice && !hot ? ['#f8f8f8', '#d0f0f8', '#a8d8f0'] : hot ? ['#f8d838', '#f88020'] : k.slick > 0 ? (k.sauce === 'mustard' ? ['#f0b820', '#f8e890'] : ['#c81c20', '#f87058']) : k.onRoad ? track.dust : track.clods;
      bits.push({ x: k.x - cos * 7 - sin * 7 * m, y: k.y - sin * 7 + cos * 7 * m, up: 1, rise: 18 + Math.random() * 26, vx: k.vx * 0.35 + (Math.random() - 0.5) * 30, vy: k.vy * 0.35 + (Math.random() - 0.5) * 30, life: 0.45 + Math.random() * 0.25, size: hot ? 1.4 : 1.6 + Math.random() * 2, color: colors[Math.floor(Math.random() * colors.length)] });
    }
  };

  const bounce = (k, nx, ny, push) => { // off something solid, along the direction n
    k.x += nx * push; k.y += ny * push;
    const into = k.vx * nx + k.vy * ny;
    if (into < 0) { k.vx -= nx * into * 1.45; k.vy -= ny * into * 1.45; k.vx *= 0.9; k.vy *= 0.9; if (into < -60) { k.drift = 0; hear('crash', k, 260); } }
  };
  // City streets have buildings all along both sides, and the tunnel has its walls
  const wallIn = (k, r) => {
    if (!track.verge || k.via !== null || (storm.open && !k.low && track.short?.covers(k.x, k.y))) return;
    const at = ((k.at % N) + N) % N, p = pathAt(at), off = track.across(at, k.x, k.y), T = track.tunnel, open = p.room[off < 0 ? 0 : 1];
    const near = T ? Math.max(0, T.down - at, at - T.up) : 99, inside = T && at > T.down - 12 && at < T.up + 12;
    const over = Math.abs(off) + r - (inside ? T.wall + (open - T.wall) * Math.min(1, near / 12) : open); // (it narrows onto the ramps)
    if (over > 0 && track.short && k.x > track.short.west && k.x < track.short.east && Math.abs(k.y - track.short.y) < track.road + 60) { // the pavement outside the meat locker
      const past = Math.abs(k.y - track.short.y) + r - track.road - track.verge;
      if (past > 0) bounce(k, 0, -Math.sign(k.y - track.short.y), Math.min(past, over));
    } else if (over > 0) bounce(k, Math.sign(off) * Math.sin(p.angle), -Math.sign(off) * Math.cos(p.angle), over);
  };
  // A cow that's been hit slows down right in front of whoever hit it. So everyone goes straight
  // through it instead of pushing it along: until they're past it, or for a while, and never
  // ending inside each other. ("through" is who can, and for how much longer)
  const phasing = (a, b) => a.through.has(b) || b.through.has(a);
  const letBy = (dt) => {
    for (const k of field) for (const [by, time] of k.through) {
      const dx = by.x - k.x, dy = by.y - k.y, apart = Math.hypot(dx, dy) > 7.4 * (k.size + by.size) + 4;
      if (apart && (time <= dt || (k.spin <= 0 && dx * Math.cos(by.angle) + dy * Math.sin(by.angle) > 30))) k.through.delete(by); else k.through.set(by, time - dt);
    }
  };
  const collide = (dt) => {
    const solid = obstacles();
    for (const k of field) {
      if (k.fall > 0 || k.grab > 0 || k.far) continue;
      const r = 7 * k.size, lo = EDGE + r, hi = track.size - EDGE - r;
      if (k.x < lo) bounce(k, 1, 0, lo - k.x); else if (k.x > hi) bounce(k, -1, 0, k.x - hi);
      if (k.y < lo) bounce(k, 0, 1, lo - k.y); else if (k.y > hi) bounce(k, 0, -1, k.y - hi);
      wallIn(k, r);
      if (!k.low) for (const s of solid) {
        const dx = k.x - s.x, dy = k.y - s.y, room = s.r + r;
        if (Math.abs(dx) > room || Math.abs(dy) > room) continue;
        const d = Math.hypot(dx, dy) || 1;
        if (d >= room || s.gone) continue;
        if (s.time && tough(k)) knock(s, k); else bounce(k, dx / d, dy / d, room - d);
      }
      for (const w of track.guards) { // (a little thick, so nobody's fast enough to get through)
        const dx = k.x - w.x, dy = k.y - w.y, along = dx * w.ux + dy * w.uy, out = dx * w.nx + dy * w.ny;
        if (along < 0 || along > w.long || Math.abs(out + 6) >= r + 6) continue;
        if (out > -6) bounce(k, w.nx, w.ny, r - out); else bounce(k, -w.nx, -w.ny, out + 12 + r);
      }
      if (!k.low) for (const [x1, y1, x2, y2] of storm.door > 0.6 || !track.shutters ? track.pens : [...track.pens, ...track.shutters]) {
        const gaps = [k.x - (x1 - r), x2 + r - k.x, k.y - (y1 - r), y2 + r - k.y], least = Math.min(...gaps);
        if (least > 0) bounce(k, ...[[-1, 0], [1, 0], [0, -1], [0, 1]][gaps.indexOf(least)], least);
      }
    }
    for (const k of field) if (track.hilly && !k.far) climb(k, dt); else settle(k);
    for (let i = 0; i < field.length; i++) for (let j = i + 1; j < field.length; j++) {
      const a = field[i], b = field[j], dx = b.x - a.x, dy = b.y - a.y, room = 7.4 * (a.size + b.size), d = Math.hypot(dx, dy) || 1;
      if (d >= room || Math.abs(a.up - b.up + (track.hilly ? a.z - b.z : 0)) > 9 || a.fall || b.fall || a.rescue || b.rescue || a.grab || b.grab || phasing(a, b) || !level2(a, b)) continue;
      if (tough(a) !== tough(b) || a.herd > 0 || b.herd > 0) { // a golden bell or a herd bowls others over, and carries on through
        const [by, k] = tough(a) && !(tough(b) && b.herd > 0) ? [a, b] : [b, a];
        if (!spinOut(k, FIRE, by.herd > 0 ? 'herdhit' : 'bellhit', by) && !k.far) k.through.set(by, 0.3); // (even if it can't be hurt just now)
        continue;
      }
      // Heavy cows shove light ones
      const nx = dx / d, ny = dy / d, heavy = a.weight / (a.weight + b.weight), over = room - d;
      // (someone else's kart isn't ours to move: their own device does their half)
      if (!a.far) { a.x -= nx * over * (1 - heavy); a.y -= ny * over * (1 - heavy); }
      if (!b.far) { b.x += nx * over * heavy; b.y += ny * over * heavy; }
      const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (closing <= 0) continue;
      if (closing > 14) hear('bump', a === you || b === you ? you : a, 260);
      // Running into the back of someone knocks the two of you apart sideways, so you can get past
      // instead of pushing them along in front of you
      const [back, front] = a.vx * nx + a.vy * ny > -b.vx * nx - b.vy * ny ? [a, b] : [b, a], cos = Math.cos(back.angle), sin = Math.sin(back.angle);
      const fx = front.x - back.x, fy = front.y - back.y, behind = Math.cos(front.angle - back.angle) > 0.5 && speedOf(back) > 60 ? clamp(((fx * cos + fy * sin) / d - 0.5) * 2, 0, 1) : 0;
      const side = Math.sign(fy * cos - fx * sin) || 1, slip = behind * (30 + closing * 0.7) * side;
      const hit = (closing * 1.5 + 12) * (1 - behind * 0.35);
      for (const [k, part, way] of [[a, 1 - heavy, -1], [b, heavy, 1]]) if (!k.far) {
        const m = slip * part * (k === front ? 1 : -1), give = !m || stays(k, -sin * m * 0.2, cos * m * 0.2) ? m : 0;
        k.vx += nx * hit * part * way - sin * give; k.vy += ny * hit * part * way + cos * give;
      }
    }
  };

  // CPU cows look a little way down the track and steer for it
  const think = (k, dt) => {
    const going = speedOf(k), reach = 7 + going / 26;
    k.wander += dt * 0.35;
    let lane = k.lane + Math.sin(k.wander) * 14;
    const cos = Math.cos(k.angle), sin = Math.sin(k.angle);
    for (const o of field) { // go around anyone close in front
      if (o === k || phasing(o, k) || !level2(o, k)) continue;
      const dx = o.x - k.x, dy = o.y - k.y, front = dx * cos + dy * sin, side = dy * cos - dx * sin;
      if (front > 4 && front < 60 && Math.abs(side) < 18 && speedOf(o) < going + 15) lane += (side > 0 ? -1 : 1) * 26 * (1 - front / 70);
    }
    for (const s of [...spills, ...track.slicks || [], ...(track.vents || []).filter(ventOn)]) { // and around spills and steam, if they notice in time
      if (!level2(s, k)) continue;
      const dx = s.x - k.x, dy = s.y - k.y, front = dx * cos + dy * sin, side = dy * cos - dx * sin;
      if (front > 0 && front < 40 + 60 * level.engine && Math.abs(side) < 20) lane += (side > 0 ? -1 : 1) * 24;
    }
    if (track.boxRain && !k.item && k.roll <= 0) for (const b of boxes) if (b.sky !== undefined && b.gone <= 0 && b.up < 120) { // and they go for a box that fell nearby
      const dx = b.x - k.x, dy = b.y - k.y, front = dx * cos + dy * sin, side = dy * cos - dx * sin;
      if (front > 10 && front < 240 && Math.abs(side) < 90) { lane += side; break; }
    }
    for (const c of clouds) { // half of them see a gas cloud coming
      const dx = c.x - k.x, dy = c.y - k.y, front = dx * cos + dy * sin, side = dy * cos - dx * sin;
      if ((karts.indexOf(k) + Math.floor(c.seed)) % 2 && level2(c, k) && front > 0 && front < 150 && Math.abs(side) < c.r + 6) lane += (side > 0 ? -1 : 1) * 36;
    }
    // Some of them take the shortcut, once there is one
    if (storm.door > 0.2 && track.short && k.via === null && k.asked !== k.at - k.at % N + 1) {
      const past = k.at % N - track.short.from;
      if (past >= 0 && past < 8) { k.asked = k.at - k.at % N + 1; if (Math.random() < 0.6 && !k.herd) k.via = past; }
    }
    // Keep to the open side of whatever the hands are setting down, or squeeze past the
    // other side if already there
    let squeeze = null;
    if (track.drops && storm.open && !track.space) for (const d of track.drops) {
      const ahead = d.at - ((k.at % N) + N) % N, spare = Math.abs(d.side * pathAt(d.at).half) - d.r - 13;
      if (d.time >= 0 && !d.gone && Math.abs(d.side) < 1 && ahead > -3 && ahead < 34) {
        const m = Math.sign(d.side), at = Math.abs(d.side * pathAt(d.at).half);
        lane = m > 0 ? Math.min(lane, spare) : Math.max(lane, -spare);
        if (ahead < 9 && offTrack(k.x, k.y) * m > at) squeeze = m * (at + d.r + 12);
      }
    }
    if (k.via !== null) lane *= 0.4;
    const p = lineAt(k, reach);
    const narrow = Math.min(p.half ?? track.road, pathAt(k.at).half), rim = track.fall ? Math.min(26, narrow * 0.55) : 16; // (well clear of the edge, if there's nothing beyond it)
    lane = clamp(lane + clamp(p.bend * 2600, -16, 16), -narrow + rim, narrow - rim); // cut corners a bit
    if (p.split || pathAt(k.at).split) { // around a hole, on the side it's already on
      const now = pathAt(k.at), lap = k.at - k.at % N;
      if (track.saucers && k.fork?.lap !== lap) { // which way will be clear when they get to the beams? (Now and then someone doesn't look up)
        const like = Math.sign(k.lane) || 1, eta = raceTime + (track.saucers[0].at - k.at % N) * STEP / Math.max(120, going), risky = (side) => { const u = track.saucers.find((o) => o.side === side); return [-0.3, 0, 0.3].some((t) => beaming(u, eta + t) === 2); };
        k.fork = { lap, side: risky(like) && !risky(-like) && Math.random() < 0.6 ? -like : like };
      }
      const side = now.split > 0.5 ? Math.sign(offTrack(k.x, k.y)) || 1 : k.fork?.lap === lap ? k.fork.side : Math.sign(k.lane) || 1;
      lane = side * p.lane + lane * (1 - Math.max(p.split, now.split)) + clamp(lane, -12, 12) * p.split;
    }
    if (k.via === null) lane = skirt(k, k.at + Math.round(reach), lane);
    if (squeeze !== null) lane = squeeze;
    if (track.space && storm.open) lane = dodge(k, lane, 60, 20, true);
    const now = ((k.at % N) + N) % N;
    if (track.pads) { // most of them go for the side that will be green when they get there
      const { mouth, exit } = track.tunnel, lap = k.at - k.at % N;
      if (k.keen?.lap !== lap) k.keen = { lap, on: Math.random() < 0.75 };
      // (the sharp ones cross over while it's still flashing, the rest once they're being slowed)
      if (now > mouth - 42 && now < exit) lane = skirt(k, k.at + Math.round(reach), goodSide(roadTime() + Math.max(0, mouth - now) * STEP / Math.max(120, going) + (k.keen.on ? 0.4 : -0.6)) * (Math.abs(now + 6 - track.pads.middle) < 24 ? (karts.indexOf(k) % 2 ? 31 : 63) : 46)); // (toward an item box, halfway)
    }
    if (k.via === null) for (const c of cars) { // around cars, on whichever side is nearer: between the lanes, or past the outside
      const ahead = ((c.at - now) % N + N) % N, soon = (going - c.way * track.traffic.speed) * 1.7 / STEP;
      if (ahead > soon + 6 && ahead < N - 4) continue;
      const off = offTrack(k.x, k.y), here = Math.abs(off) > 900 ? track.across(now, k.x, k.y) : off, out = Math.sign(c.m);
      if (Math.abs(lane - c.m) < 32) lane = (here - c.m) * out > 12 ? c.m + out * 30 : c.m - out * 37;
    }
    if (track.stage && !tough(k)) lane = track.stage.steer(k, lane, reach, CPUS[rules().cpu].wits + 0.3);
    const want = Math.atan2(p.y + Math.cos(p.angle) * lane - k.y, p.x - Math.sin(p.angle) * lane - k.x);
    k.input.steer = clamp(turnTo(want - k.angle) * 3.2, -1, 1);
    const bend = Math.max(...[4, 10, 16, 22].map((j) => Math.abs(lineAt(k, j).bend)));
    k.input.brake = going > 120 && going * bend > k.turning * 0.96;
    k.input.gas = true;
    if (track.marks && k.done) { // over the line, and it isn't a lap: pull up, one behind the other
      const left = track.marks[2] + 60 - Math.max(0, order.indexOf(k)) * 6 - k.at;
      k.input.gas = left > 0 && going < 20 + left * 7; k.input.brake = going > 8 && going > 20 + left * 9;
      if (left <= 0 && going < 20) { k.input.steer = 0; k.input.brake = going > 4; }
      k.stuck = 0; k.pace = 1;
      return;
    }
    // Nobody gets out of sight: those far ahead of you ease off, stragglers hurry
    k.pace = front() || k === you ? 1 : clamp(1 - (k.at - (online ? Math.max(...field.filter((o) => !o.cpu).map((o) => o.at)) : you.at)) * STEP / 7000, ...level.chase.map((v) => v + CPUS[rules().cpu].chase));
    // Wedged against something: get set back on the track
    k.stuck = Math.abs(going) < 25 && !k.spin && !k.fall && !k.rescue && !k.grab ? k.stuck + dt : 0;
    if (k.stuck > 1.6) setBack(k);
    plot(k, dt);
  };

  // ---- Controls ----
  const keys = new Set(), fingers = new Map();
  let touch = matchMedia('(hover: none) and (pointer: coarse)').matches, choice = 0;
  const KEYS = { ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'hop', ShiftLeft: 'hop', ShiftRight: 'hop' };
  // At most one thing on a menu is yellow. With a mouse it's whatever is under the pointer
  // (often nothing), with the keyboard it's where the arrows are, and with a finger there's
  // never one. The picked cow and kart have a red frame instead, whatever you play with.
  let keyed = false, mouse = null, rest = null; // on the keyboard; where the pointer is in the game; and on the page, when it last lay still
  let focus = null; // the button the arrows are on in a menu: back, next or settings (null: they're on the boxes)
  let cursor = 0; // the cow or kart the arrows are on. Enter picks it, and Enter again goes on
  const using = (what) => { touch = what === 'touch'; keyed = what === 'keys'; };
  // On these a click or tap picks and goes on. (Cows and karts are looked at first, so those have a NEXT)
  const goesOn = () => !['cow', 'kart'].includes(mode);
  // Where things sit on the select screens, in game pixels
  const tall = () => H > W;
  const cowSpots = () => {
    const w = Math.min(64, Math.floor((W - 16) / 4)), h = tall() ? clamp(Math.floor((H - 252) / 2), 60, 66) : Math.min(67, Math.floor((H - 78) / 2)), x = Math.round((W - w * 4) / 2), y = tall() ? 40 : 28;
    return RACERS.map((_, k) => ({ id: 'cow', pick: k, x: x + (k % 4) * w + 1, y: y + (k >> 2) * h + 1, w: w - 2, h: h - 2 }));
  };
  const kartSpots = () => {
    const w = tall() ? Math.min(62, Math.floor((W - 16) / 3)) : 46, h = tall() || H >= 212 ? 46 : 42;
    const x = tall() ? Math.round((W - w * 3) / 2) : Math.round(W * 0.75 - w * 1.5 - 5), y = tall() ? H - 186 : 32;
    return KARTS.map((_, k) => ({ id: 'kart', pick: k, x: x + (k % 3) * w + 1, y: y + Math.floor(k / 3) * h + 1, w: w - 2, h: h - 2 }));
  };
  const rowSpots = (id, count) => {
    const w = tall() ? W - 12 : Math.min(270, W - 40), h = tall() ? 56 : 40, x = Math.round((W - w) / 2), y = Math.round(H / 2 - h * 1.5 - 4);
    return Array.from({ length: count }, (_, k) => ({ id, pick: k, x, y: y + k * (h + 4), w, h }));
  };
  const trackSpots = () => { // the four of the cup that's been picked. (off: still to come)
    const across = tall() ? 1 : 2, h = tall() ? Math.min(66, Math.floor((H - 74) / 4)) : Math.min(82, (H - 60) >> 1), w = tall() ? W - 20 : 136, x = Math.round((W - w * across - 4 * (across - 1)) / 2), y = tall() ? 32 : 25;
    return CUPS[picks.pack].tracks.map((n, k) => ({ id: 'track', pick: n ?? -2 - k, off: n === null, x: x + (k % across) * (w + 4), y: y + Math.floor(k / across) * (h + 2), w, h }));
  };
  const cupSpots = () => {
    const n = CUPS.length, top = tall() ? 34 : 28, room = H - top - 34, h = Math.min(tall() ? 134 : 90, Math.floor((room + 4) / n) - 4), w = tall() ? W - 12 : Math.min(300, W - 16), x = Math.round((W - w) / 2), y = top + Math.max(0, Math.round((room - n * (h + 4) + 4) * 0.4));
    return CUPS.map(({ tracks }, k) => ({ id: mode, pick: k, off: mode === 'cup' && tracks.includes(null), x, y: y + k * (h + 4), w, h }));
  };
  // The choices when the race is stopped or over
  const REPLAY = ['WATCH FROM BEGINNING', 'RACE THIS GHOST', 'BACK TO LEADERBOARD'];
  const options = () => ({
    paused: replay ? ['RESUME', ...REPLAY] : cup ? ['RESUME', 'SETTINGS', 'MAIN MENU'] : ['RESUME', 'RESTART', 'SETTINGS', 'MAIN MENU'],
    finish: replay ? REPLAY : online ? (hosting() && plan && !overOnline() ? [] : [plan?.count > 1 ? 'NEXT' : 'BACK TO ROOM']) : cup || series ? ['NEXT'] : [type() === 'trial' ? 'TRY AGAIN' : 'RACE AGAIN', 'NEW TRACK', 'MAIN MENU'],
    standings: !cup ? [] : cup.race >= cup.tracks.length - 1 ? ['TROPHIES'] : !cup.party ? ['NEXT RACE', ...(cup.quick ? ['MAIN MENU'] : [])]
      : cup.quick ? [hosting() ? 'NEXT RACE' : 'VOTE'] : hosting() && ready() ? ['NEXT RACE'] : crew.length < 2 ? ['BACK TO ROOM'] : [],
    podium: cup?.party ? ['BACK TO ROOM'] : cup?.quick ? ['RACE AGAIN', 'MAIN MENU'] : ['MAIN MENU'],
  })[mode];
  const pauseTop = () => Math.round(H * (tall() ? 0.4 : 0.35));
  const resultsUp = () => clock > (mode === 'finish' ? 3 : 0.5);
  // The best times: a table, with what you can do with the picked one on its right. On
  // a phone held upright there's no room beside it, so that goes underneath
  const table = () => {
    const high = tall(), top = high ? 50 : 41, x = high ? 6 : 4, // (the tabs are just above it)
      w = high ? W - 12 : W - 102, h = high ? Math.min(28, Math.floor((H - top - 66) / 10)) : Math.floor((H - top - 34) / 10);
    return { x, y: top, w, h };
  };
  const rowsOnShow = () => { const { x, y, w, h } = table(); return listed().map((_, k) => ({ pick: k, x, y: y + k * h, w, h })); };
  const ask = (row) => { if (row && !raise(row)) { tap('nope'); tidy(); return; } tap('pick'); if (!row) ghost = replay = null; choice = 0; enter('confirm'); };
  const forget = () => {
    if (board === 'global') { const { id } = TRACKS[picks.track], row = listed()[chosen]; tap('erase'); choice = 0; if (row) inTurn(id, (list) => deleteTime(list, row.id, ownerKey())); return enter('records'); }
    tap('erase'); const list = bestTimes(TRACKS[picks.track].id), [row] = list.splice(chosen, 1); if (row) delete ghosts[row.ghost]; ghost = null; chosen = Math.max(0, Math.min(chosen, list.length - 1)); keepRuns(); choice = 0; enter('records'); };
  // Settings, from the gear on the first menu
  let adjusting = false; // whether they're open in the pause menu
  const settingRows = () => [['effects', 'SOUND EFFECTS'], ['music', 'MUSIC'], ['map', 'MINIMAP'], ['calm', 'LESS MOTION'], ...(touch ? [['swap', 'SWAP BUTTON SIDES']] : [])];
  const flip = (id) => { settings[id] = !settings[id]; calm = settings.calm; keep(); sound.adjust(); tap(settings[id] ? 'on' : 'off'); };
  const switches = (y, h) => { // a button for each setting, from y down
    const w = tall() ? W - 24 : 230;
    return settingRows().map(([id, label], k) => ({ id, label, value: settings[id], x: Math.round((W - w) / 2), y: y + k * h, w, h: h - 3, act: () => { choice = k; flip(id); } }));
  };
  const adjust = (open) => { tap(open ? 'pick' : 'back'); adjusting = open; choice = open ? 0 : options().indexOf('SETTINGS'); };
  const pauseSwitches = () => {
    const h = tall() ? 32 : 25, list = switches(tall() ? Math.round(H * 0.4) - 60 : 36, h), last = list.at(-1);
    list.push({ id: 'done', label: 'BACK', x: Math.round(W / 2) - 45, y: last.y + h + (tall() ? 6 : 2), w: 90, h: 24, act: () => adjust(false) });
    return list;
  };
  const hasData = () => [saved.times, saved.cups, saved.perfect, ghosts].some((o) => Object.keys(o).length);
  const resetData = () => { // everything but the settings
    tap('erase');
    Object.assign(saved, { times: {}, cups: {}, perfect: {} });
    for (const id of Object.keys(ghosts)) delete ghosts[id];
    record = ghost = null; chosen = 0;
    keepRuns(); choice = 0; enter('settings');
  };
  const keyboard = (rows, type, erase, flip) => { // laid out like an iPhone's. (flip: the 123 key, if there is one, and a space bar with it)
    const high = tall(), w = Math.min(30, Math.floor((W - 6) / 10)), h = high ? 36 : 24, left = Math.round(W / 2 - w * 5), top = H - (high ? 46 : 36) - h * 4;
    const key = (from, row, wide) => ({ x: Math.round(left + from * w) + 1, y: top + row * h + 1, w: Math.round(wide * w) - 2, h: h - 2 });
    const list = rows.flatMap((letters, row) => { const wide = letters.length === 5 ? 1.4 : 1; return [...letters].map((letter, k) => ({ id: `key ${letter}`, label: letter, act: () => type(letter), ...key(5 + (k - letters.length / 2) * wide, row, wide) })); });
    list.push({ ...erase, ...(high ? key(7.5, 3, 2.5) : key(8.5, 2, 1.5)) }); // (the word doesn't fit in its usual place on a phone held upright, so there it's just below)
    if (flip) list.push({ ...flip, ...key(0, 3, 2.5) }, { id: 'key  ', label: 'SPACE', act: () => type(' '), ...key(2.5, 3, high ? 5 : 7.5) });
    return list;
  };
  const keypad = () => { // for room codes, laid out like a phone's: nothing like the keyboard for names
    const high = tall(), w = high ? 62 : 58, h = high ? 44 : Math.min(30, Math.floor((H - 96) / 4)), left = Math.round(W / 2 - w * 1.5), top = H - (high ? 42 : 6) - h * 4;
    const key = (n) => ({ x: left + (n % 3) * w + 1, y: top + Math.floor(n / 3) * h + 1, w: w - 2, h: h - 2 });
    return [...[...KEYPAD].map((digit, k) => ({ id: `key ${digit}`, label: digit, size: 2, act: () => type1(digit), ...key(k < 9 ? k : 10) })), { id: 'erase', label: 'DELETE', off: !typed, act: erase, ...key(11) }];
  };
  const randomize = () => { // three to eight of them, and never the same ones twice in a row
    const was = quick.set;
    while (quick.set === was) {
      const left = ITEM_NAMES.map((_, k) => k); quick.set = 0;
      for (let n = 3 + Math.floor(Math.random() * 6); n > 0; n--) quick.set |= 1 << left.splice(Math.floor(Math.random() * left.length), 1)[0];
    }
    for (let n = 0; n < 4; n++) sound.effect('spin', { n: Math.floor(Math.random() * 6), delay: n * 0.055 });
  };
  const pageButtons = () => {
    const back = { id: 'back', label: 'BACK', x: 8, y: H - 30, w: 52, h: 22, act: () => leave() }, middle = Math.round(W / 2);
    let list;
    if (mode === 'count') { // a long button for each rule, with arrows to go through what it can be
      const high = tall(), w = high ? W - 12 : Math.min(320, W - 24), h = high ? 46 : 38, x = Math.round((W - w) / 2), y = Math.round((H - 6) / 2 - h * 1.5 - 4), room = high ? 86 : 100, wide = Math.min(high ? 28 : 32, Math.floor((w - 72 - room) / 2)); // (room: for the longest word, FRANTIC. The arrows get narrower before the words get smaller)
      list = [['RACES', COUNTS.length, picks.count, (n) => { picks.count = n; }, String(COUNTS[picks.count])], ['CPU', CPUS.length, quick.cpu, (n) => { quick.cpu = n; }, CPUS[quick.cpu].name], ['ITEMS', ITEM_RULES.length, quick.items, (n) => { quick.items = n; }, ITEM_RULES[quick.items]]]
        .flatMap(([label, many, now, set, says], k) => {
          const b = { id: label, label, says, x, y: y + k * (h + 4), w, h }, turn = (by) => () => { choice = k; set((now + by + many) % many); tap('move'); };
          b.act = turn(1); b.turn = turn;
          b.arrows = [-1, 1].map((way) => ({ id: `${label} ${way}`, way, arrow: true, act: turn(way), x: way < 0 ? x + w - wide * 2 - 3 - room : x + w - wide - 3, y: b.y + 3, w: wide, h: h - 7 }));
          return [...b.arrows, b];
        });
      list.push({ id: 'next', label: 'NEXT', x: W - 60, y: H - 30, w: 52, h: 22, act: next });
    } else if (mode === 'items') { // which ones there are in the race
      const high = tall(), across = high ? 4 : 7, w = Math.min(high ? 60 : 58, Math.floor((W - 8) / across)), rows = Math.ceil(ITEM_NAMES.length / across), top = high ? 34 : 25, h = Math.min(high ? 66 : 82, Math.floor((H - top - (high ? 74 : 36)) / rows));
      list = ITEM_NAMES.map((item, k) => {
        const row = Math.floor(k / across), many = Math.min(across, ITEM_NAMES.length - row * across);
        return { id: `item ${item}`, item, picked: Boolean(quick.set & (1 << k)), x: Math.round(W / 2 - many * w / 2 + (k % across) * w) + 1, y: top + row * h + 1, w: w - 2, h: h - 2, act: () => { choice = k; quick.set ^= 1 << k; tap(quick.set & (1 << k) ? 'on' : 'off'); } };
      });
      list.push({ id: 'random', label: 'RANDOMIZE', x: high ? 8 : middle - 60, y: H - (high ? 64 : 30), w: high ? W - 16 : 120, h: high ? 30 : 22, act: randomize }, { id: 'next', label: 'NEXT', off: !quick.set, x: W - 60, y: H - 30, w: 52, h: 22, act: next });
    } else if (mode === 'home' || mode === 'online') {
      const labels = mode === 'home' ? [['SINGLE PLAYER', () => { tap('pick'); enter('type'); }], ['MULTIPLAYER', () => { tap('pick'); choice = 0; said = ''; enter('online'); }], ['SETTINGS', openSettings]]
        : [['CREATE A ROOM', () => editName('create')], ['JOIN A ROOM', () => editName('join')]];
      const w = tall() ? 150 : 140, h = tall() ? 34 : 25, y = tall() ? Math.round(H * 0.56) : H - 12 - 3 * (h + 4);
      list = labels.map(([label, act], k) => ({ id: label, label, act, off: busy, x: middle - w / 2, y: y + k * (h + 4), w, h }));
    } else if (mode === 'code') {
      list = keypad().map((b) => ({ ...b, off: busy || b.off }));
    } else if (mode === 'name') {
      const flip = { id: 'flip', label: symbols ? 'ABC' : '123', act: () => { tap('move'); symbols = !symbols; } };
      list = keyboard(symbols ? SYMBOLS : QWERTY, typeName, { id: 'erase', label: 'DELETE', off: !naming, act: eraseName }, flip);
      list.push({ id: 'save', label: nameFrom === 'create' || nameFrom === 'join' ? 'NEXT' : 'SAVE', off: needsName(), act: saveName, x: W - 60, y: H - 30, w: 52, h: 22 });
    } else if (mode === 'room') {
      const planned = plan?.stage === 'vote', prix = planned && plan.cup >= 0, voting = planned && !prix, high = tall(), mine = me();
      const w = high ? W - 16 : 116, left = Math.round((W - w) / 2), half = (w - 4) >> 1, readies = !voting, races = hosting() || voting;
      const change = { id: 'change', label: 'EDIT COW AND KART', act: () => { tap('pick'); if (me()?.ready) party.ready(false); enter('cow'); }, off: planned && plan.race > 0, ...(high ? { x: left, y: H - 104, w, h: 30 } : races && readies && W < 390 ? { x: 56, y: H - 30, w: Math.min(w, W - 192), h: 22 } : { x: left, y: H - 30, w, h: 22 }) };
      const [label, act, off] = voting ? [hosting() ? 'TRACKS' : 'VOTE', () => { tap('pick'); enter('pack'); }] : ['RACE!', prix ? nextInCup : () => { tap('pick'); if (picks.type > 1) picks.type = 0; enter('type'); }, !ready()];
      const row = high ? { y: H - 70, h: 34 } : { y: H - 30, h: 22 };
      list = [
        ...(readies ? [{ id: 'ready', label: mine?.ready ? 'NOT READY' : 'READY!', off: !party.up || !mine, act: () => { tap(me().ready ? 'back' : 'pick'); party.ready(!me().ready); }, ...row, ...(high ? { x: left, w: races ? half : w } : { x: races ? W - 132 : W - 68, w: 60 }) }] : []),
        ...(races ? [{ id: 'race', label, off, act, ...row, ...(high ? { x: readies ? left + half + 4 : left, w: readies ? half : w } : { x: W - 68, w: 60 }) }] : []),
        change,
      ];
      back.label = 'LEAVE'; if (!high && change.x < 64) back.w = 44;
    } else if (mode === 'confirm') { const w = tall() ? 120 : 100; list = [{ id: 'race', label: 'RACE!', x: middle - w / 2, y: H - (tall() ? 72 : 34), w, h: tall() ? 32 : 26, act: begin }]; }
    else if (mode === 'delete' || mode === 'reset' || mode === 'leaving') {
      const y = Math.round(H / 2) + 18, [label, act] = mode === 'leaving' ? ['LEAVE', () => { tap('back'); partyOver(); }] : mode === 'delete' ? ['DELETE', forget] : ['RESET', resetData];
      list = [{ id: 'keep', label: 'CANCEL', x: middle - 80, y, w: 78, h: 24, act: () => leave(true) }, { id: mode, label, x: middle + 2, y, w: 78, h: 24, act }];
    } else if (mode === 'settings') {
      const rows = settingRows().length + 1, h = tall() ? 34 : Math.min(25, Math.floor((H - 62) / rows));
      list = switches(tall() ? 44 : 30 + Math.max(0, Math.floor((H - 66 - rows * h) / 2)), h);
      list.push({ ...list.at(-1), value: undefined, id: 'name', label: saved.name ? `NAME - ${saved.name}` : 'ADD YOUR NAME', y: list.at(-1).y + h, act: () => editName('settings') });
      delete list.at(-1).value;
      list.push({ id: 'wipe', label: 'RESET ALL GAME DATA', x: W - 138, y: H - 30, w: 130, h: 22, off: !hasData(), act: () => { tap('pick'); choice = 0; enter('reset'); } });
    } else {
      const row = listed()[chosen], off = !row, t = table(), high = tall(), under = t.y + t.h * 10 + 5, solo = Math.round((W - 16) * 0.4), half = (W - 72) >> 1, wait = (why, label) => (fetching?.why === why ? 'LOADING...' : label);
      const at = high ? [[6, under, solo, 24], [10 + solo, under, W - 16 - solo, 24], [W - 6 - half, H - 30, half, 22], [W - 8 - half * 2, H - 30, half, 22]] : [[W - 94, H - 92, 86, 24], [W - 94, H - 66, 86, 32], [W - 94, H - 32, 86, 24], [W - 184, H - 31, 86, 22]];
      const wide = (t.w - 3) >> 1, tab = (id, n) => ({ id: `tab ${id}`, tab: id, label: id.toUpperCase(), x: t.x + n * (wide + 3), y: t.y - 18, w: wide, h: 17, act: showBoard(id) });
      list = [tab('global', 0), tab('local', 1), ...[['solo', 'RACE SOLO', () => ask(null)], ['ghost', wait('ghost', high ? 'RACE AGAINST GHOST' : 'RACE AGAINST/GHOST'), withTape('ghost', ask), off], ['watch', wait('watch', high ? 'WATCH' : 'WATCH GHOST'), withTape('watch', watch), off],
        ...(board === 'local' || ownerKey() ? [['forget', high ? 'DELETE' : 'DELETE GHOST', () => { tap('pick'); choice = 0; enter('delete'); }, off]] : [])]
        .map(([id, label, act, off = false], k) => ({ id, label, act, off, x: at[k][0], y: at[k][1], w: at[k][2], h: at[k][3] }))];
    }
    if (!['delete', 'reset', 'leaving', 'home'].includes(mode)) list.unshift(back);
    choice = clamp(choice, 0, Math.max(0, reach(list).length - 1));
    return list;
  };
  const beside = (list, move) => { // the nearest button that way from the yellow one (1 is right, 2 is down), or -1
    const here = list[choice], sideways = Math.abs(move) === 1, middle = (b) => [b.x + b.w / 2, b.y + b.h / 2];
    const [x, y] = middle(here), far = list.map((b) => {
      const dx = (middle(b)[0] - x) * Math.sign(move), dy = (middle(b)[1] - y) * Math.sign(move), row = b.y < here.y + here.h && here.y < b.y + b.h;
      return b === here || row !== sideways || (sideways ? dx : dy) <= 0 ? Infinity : sideways ? dx : dy * 3 + Math.abs(dx);
    }), least = Math.min(...far);
    return least < Infinity ? far.indexOf(least) : -1;
  };
  // The arrows (or Enter, move = 0) on the best times page. On a wide screen the times are left of the
  // buttons, with BACK under them. On a tall one they're above all the buttons. The tabs are above the times
  const browse = (list, move) => {
    const rows = rowsOnShow().length, find = (id) => list.findIndex((b) => b.id === id), high = tall();
    const land = (n) => { if (n < 0) return; onTimes = false; choice = n; tap('move'); };
    if (onTimes) {
      if (!move || move === 1) land(find('ghost'));
      else if (move === 2 && chosen === rows - 1) land(find(high ? 'solo' : 'back'));
      else if (move === -2 && !chosen) land(find(`tab ${board}`));
      else if (Math.abs(move) === 2) { chosen += Math.sign(move); tap('move'); }
      return;
    }
    const here = list[choice].id, to = beside(list, move);
    if (list[choice].tab && move === 2 && rows) { onTimes = true; chosen = 0; tap('move'); }
    else if (rows && !list[choice].tab && (high ? move === -2 && (to < 0 || list[to].tab) : move === -2 ? here === 'back' || here === 'forget' : move === -1 && to < 0 && here !== 'back')) { onTimes = true; if (move === -2) chosen = rows - 1; tap('move'); }
    else land(to < 0 && !rows && Math.abs(move) === 1 ? find(here === 'back' ? 'solo' : 'back') : to); // (without any times there's just RACE SOLO and BACK)
  };
  const reach = (list) => [...list.filter((b) => b.id !== 'back' && !b.off && !b.arrow), ...list.filter((b) => b.id === 'back')]; // what the arrows go through, in order
  // On-screen buttons
  const layOut = () => {
    if (PAGES.includes(mode)) return pageButtons();
    if (replay && (mode === 'paused' || mode === 'finish')) return mode === 'finish' && !resultsUp() ? [] : options().map((label, k) => ({ id: label, label, x: Math.round(W / 2) - 76, y: (mode === 'paused' ? pauseTop() : Math.round(H * 0.5)) + k * 28, w: 152, h: 24 }));
    if (mode === 'finish' || mode === 'standings' || mode === 'podium') {
      const list = options(), y = H - (tall() ? 44 : 29), w = list.length > 1 ? 66 : 78, x = Math.round(W / 2 - (w * list.length + 2 * (list.length - 1)) / 2);
      return resultsUp() ? list.map((label, k) => ({ id: label, label, x: x + k * (w + 2), y, w, h: 24 })) : [];
    }
    if (mode === 'paused' && adjusting) return pauseSwitches();
    if (mode === 'paused') return options().map((label, k) => ({ id: label, label, x: Math.round(W / 2) - 45, y: pauseTop() + k * 30, w: 90, h: 24 }));
    if (MENUS.includes(mode)) return [{ id: 'back', label: mode === 'pack' && series ? 'QUIT' : 'BACK', x: 8, y: H - 30, w: 52, h: 22 }, ...(goesOn() ? [] : [{ id: 'next', label: 'NEXT', x: W - 60, y: H - 30, w: 52, h: 22 }])];
    if (mode !== 'race' && mode !== 'ready') return [];
    const list = [{ id: 'pause', label: 'X', x: W - 28, y: 8, w: 20, h: 20 }]; // (online it's an X: nobody can stop everyone else's race, only leave it)
    if (touch) {
      const start = list.length, b = tall() ? 46 : 42, y = H - b - (tall() ? 14 : 8);
      list.push({ id: 'left', x: 8, y, w: b, h: b }, { id: 'right', x: 8 + b + 8, y, w: b, h: b });
      list.push({ id: 'hop', label: 'DRIFT', x: W - 8 - b, y, w: b, h: b }, ...(field.length > 1 ? [{ id: 'item', x: W - 8 - b, y: y - 44, w: b, h: 36 }] : []), { id: 'brake', label: 'BRAKE', x: 8, y: y - 32, w: b, h: 24 });
      if (settings.swap) for (const b of list.slice(start)) b.x = b.id === 'left' ? W - 24 - b.w * 2 : b.id === 'right' ? W - 8 - b.w : W - b.x - b.w; // (steering on the right)
    }
    return list;
  };
  const buttons = () => { // the same, with the yellow one marked
    const list = layOut(), over = !touch && !keyed && mouse && aim(mouse);
    const hot = keyed ? (MENUS.includes(mode) ? list.find((b) => b.id === focus) : options() || (PAGES.includes(mode) && mode !== 'code' && mode !== 'name' && !onTimes) ? reach(list)[choice] : null) : over && list.find((b) => b.id === over.id);
    if (hot) hot.on = true;
    return list;
  };
  const under = (x, y, extra = 0, list = layOut()) => list.find((b) => x >= b.x - extra && y >= b.y - extra && x < b.x + b.w + extra && y < b.y + b.h + extra);
  const aim = (at) => { // what a click there would press: a button, a box on a menu, or one of the best times
    const b = under(...at, mode === 'race' || mode === 'ready' ? 0 : 3);
    if (b) return b.off ? null : b;
    if (MENUS.includes(mode)) { const s = under(...at, 0, spots()); return s && !s.off ? s : null; }
    return mode === 'records' ? under(...at, 0, rowsOnShow()) : null;
  };
  const litBox = () => { // which box on a menu (or best time, for the mouse) is yellow, or -1
    if (keyed) return MENUS.includes(mode) && !focus ? (goesOn() ? picks[mode] : cursor) : -1;
    return (!touch && mouse && aim(mouse)?.pick) ?? -1;
  };
  const spot = (event) => {
    const box = canvas.getBoundingClientRect();
    return [(event.clientX - box.left) / box.width * W, (event.clientY - box.top) / box.height * H];
  };
  // Moving between screens
  const show = () => section.classList.toggle('driving', touch && (mode === 'race' || mode === 'ready')); // hides the link below while thumbs are busy
  const enter = (to) => {
    if (to === 'track' && !CUPS[picks.pack].tracks.includes(picks.track)) picks.track = CUPS[picks.pack].tracks.find((n) => n !== null);
    mode = to; clock = to === 'ready' && track.intro ? -track.intro.long : 0; focus = null; begun = false; fetching = null; if (to === 'count' || to === 'items') choice = 0; cursor = picks[to] ?? 0; keys.clear(); fingers.clear();
    sound.adjust(false); ticked = 0;
    if (front()) { sound.music('title'); if (to === 'title') sound.readyMenus(RACERS.map((r) => r.file)); }
    else if (to in MENU_LAYER) sound.music('menu', { layer: MENU_LAYER[to] });
    else if (to === 'loading' || to === 'ready') sound.music(null, { fade: 0.5 });
    if (to === 'ready') { sound.tune(track.id); sound.readyUp(track.id, field.map((k) => k.cow), track.finale); }
    if (to === 'podium') { // each of the three cheers as the march begins
      const place = cup.table.indexOf(you);
      sound.music('podium', { layer: place ? 1 : 2, speed: perfect() ? 1.06 : 1 });
      if (place < 3) sound.effect('trophy', { delay: 0.3 });
      [2, 1, 0].forEach((n, k) => sound.moo(cup.table[n].cow, n ? 'pick' : 'win', { delay: 1 + k * 0.85, vol: 0.9 }));
    }
    // Fetch the pictures this screen, or the next one, is about to need
    if (to === 'track') fetchSheet(TRACKS[picks.track]);
    onTimes = false;
    if (to === 'records') { reread(); chosen = Math.max(0, Math.min(chosen, listed().length - 1)); choice = 2; sync(TRACKS[picks.track].id); } // (choice: RACE SOLO, after the tabs)
    if (to === 'records') for (const row of listed()) pairing(row.cow, row.kart);
    if (to === 'cow' || to === 'kart') KARTS.forEach((k) => pairing(RACERS[picks.cow].file, k.file));
    show();
  };
  const stepsOf = () => TYPES[picks.type].steps.filter((step) => step !== 'items' || quick.items === 2);
  const steps = () => (!party ? stepsOf() : mode === 'cow' || mode === 'kart' ? ['room', 'cow', 'kart', 'room'] : mode === 'pack' || mode === 'track' ? ['room', 'pack', 'track'] : ['room', ...stepsOf().filter((step) => !['cow', 'kart', 'pack', 'track'].includes(step))]);
  // Racing: the track is painted first if it's a new one, behind a "loading" screen
  let heading = 0; // which track is next
  const startRace = () => {
    suitUp(type() === 'trial'); lineUp(); enter('ready');
    if (ghost) haunt();
    if (replay) mimic(you, 0);
    if (field.length < 2) beat = 6; // (time trials always start at the same moment, as in an online race, so the steam's the same in every one)
    if (cup && cup.race < cup.tracks.length - 1) fetchSheet(TRACKS[cup.tracks[cup.race + 1]]);
  };
  const go = () => {
    heading = cup ? cup.tracks[cup.race] : picks.track;
    if (track.id === TRACKS[heading].id) return startRace();
    fetchSheet(TRACKS[heading]);
    enter('loading');
  };
  // A quick race of more than one: back to the track screen after each, and everyone's points add up
  let series = null; // which race it is (from 0), and the points so far
  const tally = () => { // as in a grand prix, but these trophies aren't kept
    order.forEach((k, place) => { series.won[k.cow] = POINTS[place]; series.points[k.cow] += POINTS[place]; });
    if (order[0] === you) series.wins++;
    cup = { ...series, name: 'QUICK RACE', quick: true, tracks: Array(COUNTS[picks.count]).fill(0), table: [...order].sort((a, b) => series.points[b.cow] - series.points[a.cow]) }; // (a tie goes to whoever just did better)
    choice = 0; enter('standings');
  };
  const begin = () => { if (type() === 'quick' && COUNTS[picks.count] > 1) series ||= { race: 0, points: Object.fromEntries(RACERS.map((r) => [r.file, 0])), won: {}, wins: 0 }; else series = null;
    cup = type() === 'cup' ? { ...CUPS[picks.cup], race: 0, points: Object.fromEntries(RACERS.map((r) => [r.file, 0])), won: {}, table: [], wins: 0 } : null; tap('start'); go(); };
  const pause = () => { if (online) return; if (mode === 'race' || mode === 'ready') { tap('pause'); sound.adjust(true); resumeTo = mode; mode = 'paused'; adjusting = false; choice = 0; keys.clear(); fingers.clear(); show(); } };
  // After a grand prix race: hand out points, and sort everyone by their total
  const perfect = () => cup.wins === cup.tracks.length; // won every single race
  const score = () => {
    order.forEach((k, place) => { cup.won[k.cow] = POINTS[place]; cup.points[k.cow] += POINTS[place]; });
    cup.table = [...order].sort((a, b) => cup.points[b.cow] - cup.points[a.cow]); // (a tie goes to whoever just did better)
    if (order[0] === you) cup.wins++;
    award(picks.level);
    choice = 0; enter('standings');
  };
  const award = (speed) => { // a trophy, after the last race
    const place = cup.table.indexOf(you), at = trophyFor(picks.cup, speed), before = saved.cups[at];
    if (cup.race === cup.tracks.length - 1 && place < 3 && !(before <= place)) { saved.cups[at] = place; keep(); }
    if (perfect()) { saved.perfect[at] = true; keep(); }
  };
  const pickOption = (id) => {
    if (!id) return;
    if (online) { tap('pick'); return afterRace(); }
    if (cup?.party && cup.quick && (id === 'NEXT RACE' || id === 'VOTE')) { tap('pick'); cup = null; return enter('pack'); }
    if (cup?.party && id === 'NEXT RACE') return nextInCup();
    if (cup?.party && id !== 'TROPHIES') { tap('pick'); cup = null; if (hosting()) party.plan(null); choice = 0; return enter('room'); }
    if (REPLAY.includes(id)) {
      const { row } = replay;
      if (id === REPLAY[0]) { tap('pick'); return go(); }
      restage(); choice = 0;
      if (id === REPLAY[1]) return ask(row);
      tap('back'); return enter('records');
    }
    if (id !== 'SETTINGS') tap(id === 'RESUME' ? 'resume' : id === 'MAIN MENU' ? 'back' : 'pick');
    if (id === 'NEXT' && series) tally();
    else if (id === 'NEXT RACE' && series) { cup = null; series.race++; enter('pack'); }
    else if (id === 'RACE AGAIN' && cup?.quick) { cup = null; series = null; enter('pack'); }
    else if (id === 'RESTART' || id === 'RACE AGAIN' || id === 'TRY AGAIN') go();
    else if (id === 'SETTINGS') adjust(true);
    else if (id === 'NEW TRACK') enter('pack');
    else if (id === 'MAIN MENU') reset();
    else if (id === 'NEXT') score();
    else if (id === 'NEXT RACE') { cup.race++; go(); }
    else if (id === 'TROPHIES') enter('podium');
    else { mode = resumeTo; sound.adjust(false); show(); }
  };
  const next = () => {
    ghost = null;
    if (party && (mode === 'items' || (mode === 'count' && quick.items < 2) || mode === 'cup')) { // (everyone goes to the tracks, or the first race, when it comes back)
      const none = RACERS.map(() => 0), prix = mode === 'cup';
      tap('pick'); return party.plan({ count: prix ? CUPS[picks.cup].tracks.length : COUNTS[picks.count], level: picks.level, cup: prix ? picks.cup : -1, ...(prix ? { cpu: 1, items: 0, set: EVERY } : quick), race: 0, points: none, won: none, wins: none, stage: 'vote' });
    }
    if (party && mode === 'track') {
      if (!hosting()) { tap('pick'); return party.vote(picks.track); }
      tap(ready() ? 'start' : 'nope');
      if (ready()) party.start(picks.track, plan.level);
      return;
    }
    if (mode === 'cow') sound.moo(RACERS[picks.cow].file, 'go');
    if ((mode !== 'track' && mode !== 'cup') || type() === 'trial') tap('pick');
    if (mode === 'track' && type() === 'trial') { chosen = record && track.id === TRACKS[picks.track].id ? Math.max(0, board === 'global' ? (record.world || 1) - 1 : record.place) : 0; choice = 0; enter('records'); }
    else if (mode === 'track' || mode === 'cup') ask(null);
    else enter(steps()[steps().indexOf(mode) + 1]);
  };
  // Backing out with the keyboard keeps the highlight on BACK, to go back through several screens quickly
  const stayOnBack = () => { if (!keyed) return; if (MENUS.includes(mode)) focus = 'back'; else choice = reach(layOut()).length - 1; };
  const leave = (cancelled = false) => { // from one of the pages after the track is picked
    tap('back'); choice = 0;
    if (mode === 'count' || mode === 'items') { enter(steps()[steps().indexOf(mode) - 1]); return stayOnBack(); }
    if (mode === 'home') return enter('title');
    if (mode === 'online') { partyOver(); said = ''; enter('home'); choice = keyed ? 1 : 0; return; }
    if (mode === 'code') { partyOver(); said = ''; enter('online'); choice = keyed ? 1 : 0; return; }
    if (mode === 'room') return enter('leaving'); // (are you sure?)
    if (mode === 'leaving') return enter('room');
    if (mode === 'name') { const way = ['create', 'join'].indexOf(nameFrom); enter(way < 0 ? nameFrom : 'online'); choice = keyed ? Math.max(0, way) : 0; return; }
    if (mode === 'settings') { enter('home'); choice = 2; return; }
    if (mode === 'reset') enter('settings');
    else enter(mode === 'delete' || (mode === 'confirm' && type() === 'trial') ? 'records' : type() === 'cup' ? 'cup' : 'track');
    if (!cancelled) stayOnBack();
  };
  const back = () => { tap('back'); if (mode === 'type' && !party) { enter('home'); choice = 0; } else if (mode === 'pack' && series) reset(); else { enter(steps()[steps().indexOf(mode) - 1]); stayOnBack(); } };
  const choose = (n, quiet) => { // on whichever select screen is showing (quiet: a tap that also goes on, which has its own sound)
    cursor = n;
    if (picks[mode] === n) return;
    if (mode === 'cow' && taken(n)) return tap('nope');
    picks[mode] = n; clock = 0; if (!quiet) tap('move');
    if (mode === 'cow') sound.moo(RACERS[n].file, 'pick', { vol: 0.8, delay: 0.05 });
    if (mode === 'cow') KARTS.forEach((k) => pairing(RACERS[n].file, k.file));
    if (mode === 'track') fetchSheet(TRACKS[n]);
    if (party && (mode === 'cow' || mode === 'kart')) look();
  };
  const taken = (n) => crew.some((p) => p.cow === n && p.place !== party.place); // someone else in the room has this cow
  const spots = () => ({ type: () => rowSpots('type', party ? 2 : TYPES.length), level: () => rowSpots('level', CLASSES.length), cow: cowSpots, kart: kartSpots, track: trackSpots, cup: cupSpots, pack: cupSpots })[mode]();
  canvas.addEventListener('pointerdown', (event) => {
    using(event.pointerType === 'touch' ? 'touch' : 'mouse');
    pressed = mode;
    const at = spot(event);
    mouse = touch ? null : at; rest = [event.clientX, event.clientY];
    if (mode !== 'race' && mode !== 'ready') { pressAt = at; return; } // menus answer when the finger lifts
    if (replay) return pause();
   
    if (under(...at)?.id === 'pause') return online ? quitRace() : pause();
    if (mode === 'race' && (under(...at, 4)?.id === 'item' || (Math.abs(at[0] - W / 2) < 16 && at[1] < 38))) useItem(you); // the button, or the item itself
    if ((!touch || at[1] < H / 2) && skipIntro()) return;
    if (touch) fingers.set(event.pointerId, at);
    show();
  });
  addEventListener('pointermove', (event) => { if (fingers.has(event.pointerId)) fingers.set(event.pointerId, spot(event)); });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, (event) => fingers.delete(event.pointerId));
  let pressed = ''; // the screen the press began on, so the tap that pauses doesn't also press what appears under it
  let pressAt = null;
  // iPhones start selecting things when a finger rests or slides on the page. Turning
  // off what the browser normally does with a touch stops that, anywhere on the page
  // while the game is open. It also stops clicks, so taps are handled below instead.
  // (The "back to diet beef" link still works as usual.)
  const onLink = (event) => event.target.closest?.('a');
  document.addEventListener('touchstart', (event) => { if (running && !onLink(event) && event.cancelable) event.preventDefault(); }, { passive: false });
  for (const type of ['selectstart', 'dragstart', 'contextmenu']) document.addEventListener(type, (event) => { if (running) event.preventDefault(); });
  let tapped = -1e9;
  canvas.addEventListener('pointerup', (event) => {
    if (event.pointerType !== 'touch' || !pressAt) return;
    const at = spot(event), moved = Math.hypot(at[0] - pressAt[0], at[1] - pressAt[1]);
    pressAt = null;
    tapped = performance.now();
    if (moved < 12) press(at);
  });
  canvas.addEventListener('click', (event) => { if (performance.now() - tapped > 700) press(spot(event)); });
  const goHome = () => { tap('start'); choice = 0; enter('home'); };
  const openSettings = () => { tap('pick'); choice = 0; enter('settings'); };
  const press = (at) => {
    if (pressed !== mode) return;
    if (mode === 'title') goHome();
    else if (options()) { const b = under(...at, 3); if (b?.act) b.act(); else if (b) pickOption(b.id); }
    else if (PAGES.includes(mode)) {
      const b = under(...at, 3), s = mode === 'records' && under(...at, 0, rowsOnShow());
      if (clock < 0.25) return; // (a double tap on the screen before)
      if (b) { if (b.off) tap('nope'); else b.act(); } else if (s && s.pick !== chosen) { chosen = s.pick; tap('move'); }
    } else if (MENUS.includes(mode)) {
      const b = under(...at, 3), s = under(...at, 0, spots());
      if (b?.id === 'back') back();
      else if (b?.id === 'next') next();
      else if (s?.off) tap('nope');
      else if (s) { if (goesOn()) { choose(s.pick, true); next(); } else choose(s.pick); }
    }
  };
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch') return;
    mouse = spot(event);
    // The mouse takes over from the keyboard once it's really moved, not just nudged
    rest ??= [event.clientX, event.clientY];
    if ((touch || keyed) && Math.hypot(event.clientX - rest[0], event.clientY - rest[1]) > 6) using('mouse');
    if (!touch && !keyed) rest = [event.clientX, event.clientY];
    canvas.style.cursor = mode === 'title' || aim(mouse) ? 'pointer' : ''; // a hand over anything clickable
  });
  canvas.addEventListener('pointerleave', () => { mouse = null; });
  // The keyboard takes over from the mouse, starting from what was under the pointer.
  // Says whether anything was yellow already
  const takeOver = () => {
    if (keyed) return true;
    const over = !touch && mouse && aim(mouse);
    using('keys');
    if (!over || (mode === 'records' && !over.id)) { if (MENUS.includes(mode) && !goesOn()) { cursor = picks[mode]; focus = null; } return false; }
    if ('pick' in over) { if (goesOn()) picks[mode] = over.pick; else cursor = over.pick; focus = null; }
    else if (MENUS.includes(mode)) focus = over.id;
    else choice = Math.max(0, reach(layOut()).findIndex((b) => b.id === over.id));
    return true;
  };
  const step = (move) => { // the arrows on a menu: 1 is right, 2 is down
    const list = spots(), count = list.length, across = { cow: 4, kart: 3, track: tall() ? 1 : 2 }[mode] || 1, now = list.findIndex((s) => s.pick === (goesOn() ? picks[mode] : cursor)), sideways = Math.abs(move) === 1;
    const land = (n) => { const { pick } = list[n]; if (goesOn()) choose(pick); else if (pick !== cursor) { cursor = pick; tap('move'); } };
    const by = Math.sign(move) * (sideways ? 1 : across);
    let to = now + by;
    if (focus) { // the bottom buttons are under the boxes
      if (move === -2) focus = null;
      else if (sideways && !goesOn()) focus = focus === 'back' ? 'next' : 'back';
      else return;
    } else if (sideways) {
      if (across > 1) to = (to + count) % count;
      while (list[to]?.off) to = across > 1 ? (to + by + count) % count : to + by; // (past the ones that are still to come)
      return list[to] && land(to);
    } else {
      while (list[to]?.off) to += by;
      if (to < count) return to < 0 ? undefined : land(to);
      focus = goesOn() ? 'back' : 'next';
    }
    tap('move');
  };
  addEventListener('keydown', (event) => {
    if (!running || event.metaKey || event.ctrlKey || event.altKey) return;
    const link = document.activeElement?.closest?.('a'), yes = event.code === 'Enter' || event.code === 'Space', no = event.code === 'Escape';
    if (link && yes) return; // the back link was picked with the keyboard
    if (mode === 'name') {
      using('keys');
      const letter = event.key.toUpperCase();
      if (no) leave();
      else if (event.code === 'Enter') { event.preventDefault(); if (!event.repeat) saveName(); }
      else if (event.key === 'Backspace') { event.preventDefault(); eraseName(); }
      else if (NAME_KEYS.includes(letter) && letter.length === 1) { event.preventDefault(); if (!event.repeat) typeName(letter); }
      return;
    }
    if (mode === 'code') { // typing a room code
      using('keys');
      const letter = event.key.toUpperCase();
      if (no) leave();
      else if (event.key === 'Backspace') { event.preventDefault(); if (typed) erase(); else if (!event.repeat) leave(); }
      else if (KEYPAD.includes(letter) && letter.length === 1 && !event.repeat) type1(letter);
      return;
    }
    const does = KEYS[event.code];
    if (does || yes) event.preventDefault();
    if (replay && (mode === 'race' || mode === 'ready')) { if ((yes || no || event.code === 'KeyP') && !event.repeat) { using('keys'); pause(); } return; }
    if (yes && !event.repeat && skipIntro()) return;
    if (mode === 'race' || mode === 'ready') {
      if (does || yes || no || ['KeyX', 'KeyE', 'KeyP'].includes(event.code)) using('keys');
      if (does) keys.add(does);
      if (!event.repeat && mode === 'race' && ['KeyX', 'KeyE', 'Enter'].includes(event.code)) useItem(you);
      if (!event.repeat && (no || event.code === 'KeyP')) { if (!online) pause(); else if (no) quitRace(); }
      return;
    }
    if (event.repeat && yes) return;
    const move = { left: -1, right: 1, gas: -2, brake: 2 }[does] || 0;
    if (!move && !yes && !no && event.code !== 'Backspace' && event.code !== 'KeyP') return;
    const shown = takeOver();
    if (mode === 'title') { if (yes) goHome(); }
    else if (mode === 'loading' || (mode !== 'paused' && options() && !resultsUp())) return;
    else if (!shown && (move || (yes && (MENUS.includes(mode) || reach(layOut()).filter((b) => b.id !== 'back').length !== 1))) && goesOn()) tap('move'); // nothing was yellow: the first press only shows where you are
    else if (options()) {
      const count = mode === 'paused' ? buttons().length : options().length;
      if (move && count > 1) { choice = (choice + Math.sign(move) + count) % count; tap('move'); }
      if (mode === 'paused' && adjusting) { if (yes) buttons()[choice].act(); else if (no || event.code === 'Backspace') adjust(false); }
      else if (yes) pickOption(options()[choice]);
      else if (mode === 'paused' && (no || event.code === 'KeyP')) pickOption('RESUME');
    } else if (PAGES.includes(mode)) {
      const list = reach(layOut());
      if (mode === 'records' && (move || (yes && onTimes))) browse(list, move);
      else if (Math.abs(move) === 1 && list[choice]?.turn) list[choice].turn(move)(); // (left and right go through what it can be)
      else if (yes) list[choice]?.act();
      else if (no || event.code === 'Backspace') leave();
      else if (move && list.length > 1) {
        const to = mode === 'home' ? (choice + Math.sign(move) + list.length) % list.length : beside(list, move); // (that one's a single column)
        if (to >= 0 && to !== choice) { choice = to; tap('move'); }
      }
    } else if (yes) { if (focus === 'back') back(); else if (!focus && !goesOn() && cursor !== picks[mode]) choose(cursor); else next(); }
    else if (no || event.code === 'Backspace') back();
    else if (move) step(move);
  });
  addEventListener('keyup', (event) => {
    const does = KEYS[event.code];
    if (does) keys.delete(does);
  });
  // Browsers keep a page silent until the first tap or key
  for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(type, () => { if (running) sound.wake(); }, { capture: true, passive: true });
  addEventListener('blur', () => { if (!running) return; keys.clear(); fingers.clear(); pause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (running) pause(); sound.sleep(true); } else if (running) sound.wake(); });

  const steerYou = () => {
    const held = new Set(keys);
    if (touch) { for (const at of fingers.values()) { const b = under(...at, 6); if (b) held.add(b.id); } if (!held.has('brake')) held.add('gas'); }
    you.input = { steer: (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0), gas: held.has('gas'), brake: held.has('brake'), hop: held.has('hop') };
  };

  // When a kart crossed the line at the end of this many laps, to the split second
  const cents = (t) => Math.floor(t * 100 + 1e-6); // whole hundredths of a second, so laps add up to the total
  const crossed = (k, laps) => raceTime - Math.max(0, progress(k) - mark(laps)) * STEP / Math.max(60, speedOf(k));
  // A time trial is done: put it in the list of best times if it belongs there
  const clockIn = () => {
    reread();
    const row = { time: cents(you.done) / 100, laps: you.laps.map((t, k) => (cents(t) - cents(you.laps[k - 1] || 0)) / 100), cow: you.cow, kart: you.kart, ...(saved.name && { name: saved.name }) };
    const all = [...bestTimes(track.id), row].sort((a, b) => a.time - b.time), list = all.slice(0, 10);
    record = { row, place: list.indexOf(row), ghost: ghost?.row };
    chosen = Math.max(0, record.place);
    const text = (bytes) => btoa(bytes.reduce((all, byte) => all + String.fromCharCode(byte), ''));
    if (record.place >= 0) { row.ghost = Date.now().toString(36) + Math.random().toString(36).slice(2, 5); ghosts[row.ghost] = `${text(tape)}.${text(extra)}`; }
    for (const gone of all.slice(10)) delete ghosts[gone.ghost];
    saved.times[timesFor(track.id)] = list;
    keepRuns();
    sync(track.id);
  };
  // ---- The global leaderboard ----
  // It's kept on the relay (see relay/times.js). Your own best times are sent there by themselves, if they're
  // good enough for its ten: after a run, or on the best times page if that didn't work at the time
  let board = saved.board === 'local' ? 'local' : 'global'; // which one the best times page shows
  const world = {}, lost = {}, syncing = {}; // for each track's list: its rows, whether the last try failed, and what's going on
  const listed = () => { const { id } = TRACKS[picks.track]; return board === 'global' ? world[timesFor(id)] || [] : bestTimes(id); }; // what's on the page
  const steady = (change) => { // changes what's on the page, without moving what's picked or highlighted
    if (mode !== 'records') return change();
    const on = reach(layOut())[choice]?.id, row = listed()[chosen];
    change();
    chosen = Math.max(0, listed().findIndex((r) => row && (r.id || r.ghost) === (row.id || row.ghost)));
    choice = Math.max(0, reach(layOut()).findIndex((b) => b.id === on));
    if (!listed().length) onTimes = false;
  };
  const inTurn = (id, job) => { const list = timesFor(id); syncing[list] = (syncing[list] || Promise.resolve()).then(() => job(list)).then(() => { lost[list] = false; }, () => { lost[list] = true; }); };
  const sync = (id) => inTurn(id, async (list) => {
    let rows;
    const show = (fresh) => { rows = fresh; const good = rows.filter((r) => nameOf(RACERS, r.cow) && nameOf(KARTS, r.kart)); steady(() => { world[list] = good; }); for (const r of good) pairing(r.cow, r.kart); };
    show(await worldTimes(list));
    for (const run of [...(saved.times[list] || [])]) {
      if (run.sent || !ghosts[run.ghost] || (rows.length > 9 && run.time >= rows.at(-1).time)) continue;
      const answer = await sendTime(list, { id: run.ghost, time: run.time, laps: run.laps, cow: run.cow, kart: run.kart, name: run.name, tape: ghosts[run.ghost] });
      if (answer) show(answer.rows);
      if (answer && record?.row.ghost === run.ghost) record.world = answer.place;
      const mine = (saved.times[list] || []).find((r) => r.ghost === run.ghost);
      if (mine) { mine.sent = true; keep(); }
    }
  });
  const showBoard = (to) => () => { tap('move'); if (board === to) return; steady(() => { board = saved.board = to; }); chosen = 0; keep(); };
  const ownerKey = () => { try { return localStorage.getItem('reviews-owner'); } catch { return null; } }; // (in Mitch's own browsers: the same one as for the reviews)
  // A global ghost is fetched when it's needed
  let fetching = null; // which button is waiting for one
  const withTape = (why, then) => async () => {
    const row = listed()[chosen], list = timesFor(TRACKS[picks.track].id);
    if (fetching || !row) return;
    if (!row.id || tapes.has(row.id) || ghosts[row.id]) return then(row);
    const mine = fetching = { why };
    try { tapes.set(row.id, await worldGhost(list, row.id)); } catch { if (fetching === mine) tap('nope'); }
    if (fetching !== mine) return; // (gone somewhere else)
    fetching = null;
    if (tapes.has(row.id)) then(row);
  };

  // The song for how it went: the better, the grander. The worse, the sadder
  const cheer = () => {
    const alone = field.length < 2, place = replay ? 1 : alone ? (record.place < 0 ? 5 : record.place ? 2 : 0) : order.indexOf(you);
    const [song, how] = [['win', { layer: 3 }], ['win', { layer: 2 }], ['win', { layer: 2, speed: 0.95, shift: -2 }], ['win', { layer: 1, speed: 0.9, shift: -4 }], ['lose', { layer: 1, speed: 1.15, shift: 2 }], ['lose', { layer: 1, speed: 1.05 }], ['lose', { layer: 2, speed: 0.99, shift: -1 }], ['lose', { layer: 2, speed: 0.93, shift: -3 }]][place];
    tap('finish');
    if (record?.place === 0) sound.effect('record', { delay: 0.25 });
    speak(you, place < 3 ? 'win' : place < 4 ? 'moo' : 'lose', { delay: 0.2 });
    sound.music(song, { ...how, delay: 0.9, fade: 0.3, again: true });
  };

  // What moves on Ribeye Rodeo: the bull, and everyone in its way (see rodeo.js). It all goes by the race's
  // clock, which starts a little before the race does
  let stageTime = -3;
  const act = (dt) => {
    stageTime = mode === 'ready' ? clock - 3 : mode === 'race' || mode === 'finish' ? raceTime : stageTime + dt;
    track.stage.step(dt, { time: stageTime, mode, field, you, tough, spinOut, hear, bounce, bits, say, lapOf, calm, top: topSpeed, pulse: mode === 'paused' ? null : sound.pulse() });
    if (front() && track.marks && you.at > track.marks[2] + 10) { const { angle } = camera; lineUp(); camera.angle = angle; } // (behind the menus: from the top again)
  };

  // ---- One moment of the game ----
  const update = (dt) => {
    clock += dt;
    if (mode === 'loading') {
      const plan = TRACKS[heading];
      fetchSheet(plan);
      if (clock > 0.06 && (!plan.sheet || sheets[plan.id])) { useTrack(plan.id); (online ? gridUp : startRace)(); } // (once the screen has had time to say so)
      return;
    }
    if (MENUS.includes(mode) || (PAGES.includes(mode) && !front()) || mode === 'standings' || mode === 'podium') return;
    if (online) { beat = online.since() + 9; tend(dt); } else beat += dt; // (the same steam on every screen)
    weather(dt); serve(dt); drive2(); showPads();
    if (mode === 'ready' && !begun && clock < -1 && dt > 0) { begun = true; sound.music(track.intro.song, { fade: 0.1 }); }
    if (mode === 'ready' && Math.ceil(clock) > Math.ceil(clock - dt) && clock > 0 && clock < 3) tap('count'); // 3, 2, 1
    if (mode === 'ready' && clock > 3) { mode = 'race'; clock = 0; tap('green'); speak(you, 'go', { delay: 0.35 }); sound.music(track.id); }
    if (mode !== 'ready') {
      for (const k of field) if (k.far) (replay ? mimic : follow)(k, dt); else if (k.player && mode === 'race') { steerYou(); k.pace = 1; } else think(k, dt);
      for (const k of field) if (!k.far) drive(k, dt);
      collide(dt); crashes(); onPads(); letBy(dt);
      moveItems(dt);
      abduct();
      // A blast of steam throws karts into the air
      for (const v of track.vents || []) { const on = ventOn(v); if (on && !v.was) hear('vent', v, 360); v.was = on; }
      for (const v of track.vents || []) if (ventOn(v)) for (const k of field) if (!k.far && k.up === 0 && !k.low && !tough(k) && Math.hypot(k.x - v.x, k.y - v.y) < v.r + 2) { hear('launch', k, 260); Object.assign(k, { up: 0.01, rise: 135, vx: k.vx * 0.86, vy: k.vy * 0.86, drift: 0 }); }
      if (front()) rank();
    }
    if (track.stage) act(dt);
    if (mode === 'race' || mode === 'finish') {
      raceTime += dt;
      if (mode === 'race' && field.length < 2 && !replay) film();
      if (replay && !you.done && raceTime >= replay.row.time) { let sum = 0; Object.assign(you, { done: replay.row.time, laps: replay.row.laps.map((t) => (sum += t)), far: false, whirl: 0, held: true }); replay.held = 0; } // over the line: from here it drives itself, as yours does
      for (const k of field) if (!k.done && !k.far && k.at >= mark(lapCount())) k.done = crossed(k, lapCount());
      if (online) {
        tell(); quitting -= dt;
        if (mode === 'finish' && overOnline() && clock > (movedOn(online.round) ? 6 : 15)) return afterRace(); // (so the host isn't left waiting for someone who's wandered off)
      }
      rank();
      if (mode === 'race') {
        const lap = lapOf(you);
        if (lap > you.lap || (you.done && you.laps.length < lapCount())) you.laps.push(replay ? replay.row.laps.slice(0, you.laps.length + 1).reduce((a, b) => a + b) : you.done || crossed(you, you.lap));
        if (lap > you.lap) { you.lap = lap; if (lap === lapCount()) { say(track.marks ? 'FINAL LEG!' : 'FINAL LAP!'); if (track.finale) sound.music(track.finale, { delay: 0.1, fade: 0.2 }); else { tap('final'); sound.music(track.id, { again: true, delay: 1.4, fade: 0.12, from: 'loop', speed: 1.12, shift: 1 }); } } else { say(track.marks ? 'CHECKPOINT!' : `LAP ${lap}`); tap('lap'); } }
        const p = lineAt(you, 0), forward = you.vx * Math.cos(p.angle) + you.vy * Math.sin(p.angle);
        const straying = wrongWay > 0.8;
        wrongWay = forward < -40 && Math.cos(you.angle - p.angle) < 0 ? wrongWay + dt : 0;
        if (wrongWay > 0.8 && !straying) tap('wrong');
        if (you.done || tooLate()) { mode = 'finish'; clock = 0; choice = 0; you.pace = 1; news = null; keys.clear(); fingers.clear(); show(); if (field.length < 2 && !replay) clockIn(); cheer(); }
      }
    }
    if (news && (news.age += dt) > 1.8) news = null;
    for (const b of bits) { if (b.z === undefined) { if (track.levels) b.z = field.reduce((a, k) => (Math.hypot(k.x - b.x, k.y - b.y) < Math.hypot(a.x - b.x, a.y - b.y) ? k : a)).z; settle(b, you.low); } b.x += b.vx * dt; b.y += b.vy * dt; if (!b.light) b.rise -= 90 * dt; b.up = Math.max(0, b.up + b.rise * dt); b.life -= dt; }
    bits = bits.filter((b) => b.life > 0);
    // Steam from the streets
    const close = ({ x, y }) => Math.hypot(x - camera.x, y - camera.y) < 1000;
    if (!calm || !front()) for (const v of track.vents || []) if (close(v)) {
      const on = ventOn(v);
      if (Math.random() < dt * (on ? 70 : 5)) bits.push({ x: v.x + (Math.random() - 0.5) * 16, y: v.y + (Math.random() - 0.5) * 16, up: 1, rise: on ? 90 + Math.random() * 50 : 16, light: true, vx: 0, vy: 0, life: on ? 0.5 + Math.random() * 0.4 : 0.6, size: on ? 4 + Math.random() * 6 : 2, color: ['#f8f8f8', '#d8d8f0', '#b0b0d8'][Math.floor(Math.random() * 3)] });
    }
    // The camera swings around behind your kart a moment late
    if (camera.rest) land();
    const view = front() ? you.angle + Math.PI + Math.sin(beat * 0.25) * 0.9 : mode === 'finish' ? you.angle + Math.PI * 0.86 : you.angle - you.drift * 0.12;
    camera.angle = turnTo(camera.angle + turnTo(view - camera.angle) * (1 - Math.exp(-dt * (mode === 'finish' ? 2.2 : you.drift ? 4.5 : 7))));
    const soar = track.hilly && mode !== 'finish' ? clamp((you.up - 45) / 110, 0, 1) * 75 : 0; // (high up in the air)
    camera.back = (camera.back || 0) + ((you.grab > 0 ? 70 : soar) - (camera.back || 0)) * (1 - Math.exp(-dt * (soar > camera.back ? 4 : 5))); // (a step back to see the UFO that has you, or all of a big jump)
    camera.x = you.x - Math.cos(camera.angle) * (BEHIND + camera.back);
    camera.y = you.y - Math.sin(camera.angle) * (BEHIND + camera.back);
    dip(dt);
    if (mode === 'ready' && clock < 0) hover();
  };
  // Before the countdown on a track with an `intro`: the whole track from above, then down to just behind your kart.
  // "rest" is where the camera really is, for as long as it's up there
  const hover = () => {
    const { x, y, angle, wide, tall, long } = track.intro, { x: x0, y: y0, z, tilt, tip } = camera, u = clamp((1 + clock / long - 0.14) / 0.86, 0, 1), down = u * u * u * (u * (u * 6 - 15) + 10);
    const top = Math.max(wide * LENS / W, tall * LENS / H), far = top * (BEHIND / top) ** down, left = (far - BEHIND) / (top - BEHIND), pitch = 1.5 * (1 - down), a = camera.angle + turnTo(angle - camera.angle) * (1 - down), px = you.x + (x - you.x) * left, py = you.y + (y - you.y) * left;
    camera.rest = { x: x0, y: y0, z, tilt, tip, angle: camera.angle, pitch: 0, down: 1 };
    Object.assign(camera, { x: px - Math.cos(a) * Math.cos(pitch) * far, y: py - Math.sin(a) * Math.cos(pitch) * far, z: z + Math.sin(pitch) * far, angle: a, pitch, down, tilt: 0 });
  };
  const land = () => { Object.assign(camera, camera.rest); camera.rest = null; };
  const skipIntro = () => { if (mode !== 'ready' || online || clock > -0.7) return false; clock = -0.7; begun = true; sound.music(null, { fade: 0.3 }); return true; };


  // ---- Drawing ----
  const spaceTurn = () => (((camera.angle / TAU * AROUND - W / 2) % AROUND) + AROUND) % AROUND | 0; // the part of the horizon at the left of the screen
  const drawFloor = (cos, sin) => { // (Neo Beef City's streets. Every other track's ground is drawn by world.js)
    const rows = H - horizon - Math.min(0, tilt), half = W / 2, { ground } = track;
    for (let row = 0; row < rows; row++) {
      const far = eye * LENS / (row + 0.5), wide = far / LENS; // distance, and farm units per pixel
      // Which copy of the painting suits this distance
      let level = 0;
      for (let grain = Math.max(wide, far * wide / eye * 0.3) / track.unit; grain > 1.4 && level < ground.length - 1; grain /= 2) level++;
      const { map, size, beyond } = ground[level], shrink = 1 / (1 << level) / track.unit;
      let x = (camera.x + cos * far + sin * (half - 0.5) * wide) * shrink, y = (camera.y + sin * far - cos * (half - 0.5) * wide) * shrink;
      const dx = -sin * wide * shrink, dy = cos * wide * shrink, across = 128 >> level, tile = across - 1; // past the edge: a square that repeats
      let k = row * W;
      for (const end = k + W; k < end; k++, x += dx, y += dy) {
        const ix = Math.floor(x), iy = Math.floor(y);
        floorPixels[k] = ix >= 0 && iy >= 0 && ix < size && iy < size ? map[iy * size + ix] : beyond[(iy & tile) * across + (ix & tile)];
      }
    }
    pen.putImageData(floor, 0, horizon + tilt);
  };
  const drawSprite = (name, frame, x, y, zoom, lift = 0) => { // zoom = screen pixels per picture pixel
    const { sizes, sheet: from = 'main' } = SPRITES[name];
    let pickSize = 0;
    while (pickSize < sizes.length - 1 && zoom <= 1.1 * sizes[pickSize + 1].w / sizes[0].w) pickSize++;
    const s = sizes[pickSize], [sx, sy] = s.at[frame % s.at.length], z = zoom * sizes[0].w / s.w;
    const w = Math.max(1, Math.round(s.w * z)), h = Math.max(1, Math.round(s.h * z));
    if (sheets[from]) pen.drawImage(sheets[from], sx, sy, s.w, s.h, Math.round(x - w / 2), Math.round(y - (s.h - s.base) * z - lift), w, h);
  };
  // One side of a building: a flat picture hung up in perspective, column by column
  // (planWall works out the columns, nearest wall first, leaving out whatever a nearer
  // building hides; drawWall then paints them when their turn comes, far to near)
  let strips = new Float32Array(6 * 16384), used = 0;
  const roofs = new Float32Array(1024), depths = new Float32Array(1024); // the top of the nearest wall so far in each column, and how near it is
  const planWall = ([ax, az, bx, bz], { arts, dark, hole, high, part = 1, tall: whole = high, rolls }, far) => {
    const up = rolls ? storm.door : 0; // (a door that's partly up: only its bottom part shows, higher off the ground)
    const start = used, near = 14, half = W / 2, size = far < 620 ? 0 : far < 1300 ? 1 : 2, art = (storm.open && dark || arts)[size], show = art.height * high / whole; // (only the bottom of a picture made for taller walls)
    let u1 = 0, u2 = art.width * part;
    if (az < near) { const t = (near - az) / (bz - az); ax += (bx - ax) * t; u1 = u2 * t; az = near; }
    if (bz < near) { const t = (near - bz) / (az - bz); bx += (ax - bx) * t; u2 += (u1 - u2) * t; bz = near; }
    let a = { x: half + ax * LENS / az, i: 1 / az, u: u1 }, b = { x: half + bx * LENS / bz, i: 1 / bz, u: u2 };
    if (a.x > b.x) [a, b] = [b, a];
    const wide = b.x - a.x || 1, to = Math.min(W, Math.ceil(b.x));
    for (let x = Math.max(0, Math.floor(a.x)); x < to; x++) {
      const t = clamp((x + 0.5 - a.x) / wide, 0, 1), i = a.i + (b.i - a.i) * t, u = (a.u * a.i + (b.u * b.i - a.u * a.i) * t) / i;
      let top = Math.round(horizon + (eye - high) * i * LENS), from = art.height - show * (1 - up), rows = show * (1 - up);
      let foot = Math.round(horizon + (eye - high * up) * i * LENS);
      const tall = foot - top, roof = track.town ? Math.min(roofs[x], roofAt(x, i)) : roofs[x], hidden = depths[x] > i;
      if (hidden && top >= roof) continue;
      if (hole) { /* see-through, so it hides nothing */ } else if (!hidden) { depths[x] = i; roofs[x] = Math.min(roofs[x], top); } else roofs[x] = Math.min(roofs[x], top);
      if (top < -tall * 0.1 - TILT) { const skip = Math.floor((-top - TILT) / tall * rows); from += skip; rows -= skip; top += Math.round(skip / show * tall); } // (skip what's above the screen)
      if (hidden && roof < foot) { const keep = Math.ceil((roof - top) / (foot - top) * rows); if (keep < 1) continue; foot = top + Math.round((foot - top) * keep / rows); rows = keep; }
      if (used + 6 > strips.length) break;
      strips[used++] = clamp(Math.floor(u), 0, art.width - 1); strips[used++] = from; strips[used++] = rows; strips[used++] = x; strips[used++] = top; strips[used++] = foot - top;
    }
    return { art, size, from: start, to: used };
  };
  const drawWall = ({ art, from, to }, on = pen) => { for (let k = from; k < to; k += 6) on.drawImage(art, strips[k], strips[k + 1], 1, strips[k + 2], strips[k + 3], strips[k + 4], 1, strips[k + 5]); };
  // Lights shining back from the wet street: long, broken streaks below each one
  const GLOWS = new Map();
  const drawGlint = ({ high, color, wide }, x, y, near) => {
    if (!GLOWS.has(color)) { const [r, g, b] = [1, 3, 5].map((k) => parseInt(color.slice(k, k + 2), 16)); GLOWS.set(color, [0.34, 0.2, 0.1].map((a) => `rgb(${r} ${g} ${b} / ${a})`)); }
    const shades = GLOWS.get(color), from = Math.round(y + high * near * 0.25), to = Math.min(H, Math.round(y + high * near * 1.25)), middle = y + high * near * 0.8, reach = high * near * 0.6, w = wide * near, beat = calm ? 0 : Math.floor(performance.now() / 110);
    for (let row = from; row < to; row++) {
      if ((row * 7 + beat) % 5 === 0) continue; // broken up by ripples
      const strong = 1 - Math.abs(row - middle) / reach;
      if (strong <= 0) continue;
      const n = Math.sin(row * 1.9 + beat * 0.8) * 0.16 * w, half2 = Math.max(1, w * (0.5 + 0.5 * strong) + Math.sin(row * 2.7 - beat) * w * 0.2);
      pen.fillStyle = shades[strong > 0.66 ? 0 : strong > 0.33 ? 1 : 2];
      pen.fillRect(Math.round(x + n - half2), row, Math.round(half2 * 2), 1);
    }
  };
  const drawRain = () => {
    const heavy = storm.rain, random = randomFrom(calm ? 1 : Math.floor(performance.now() / 45)), count = Math.round(W * H / 800 * heavy);
    for (let k = 0; k < count; k++) {
      const long = (5 + random() * 11) * (0.8 + heavy * 0.3), x = random() * (W + 20) - 10, y = random() * (H + 20) - 20, thick = long > 14 ? 2 : 1;
      pen.fillStyle = k % 3 ? 'rgb(150 175 215 / 0.3)' : 'rgb(200 220 245 / 0.42)';
      pen.fillRect(Math.round(x), Math.round(y), thick, Math.round(long / 2)); pen.fillRect(Math.round(x) - 1, Math.round(y + long / 2), thick, Math.round(long / 2));
    }
    for (let k = 0; k < 26 * heavy; k++) { // drops landing
      const y = horizon + 8 + random() ** 0.7 * (H - horizon - 8), x = random() * W, r = Math.max(1, Math.round((y - horizon) / 34));
      pen.fillStyle = 'rgb(170 195 230 / 0.5)'; pen.fillRect(Math.round(x - r), Math.round(y), r * 2, 1); pen.fillRect(Math.round(x), Math.round(y - 1 - r), 1, 1);
    }
  };
  // Lightning: the clouds light up, around a bolt with a few forks
  const drawLightning = () => {
    const { flash, bolt } = storm;
    if (flash < 0.03) return;
    pen.fillStyle = `rgb(150 170 230 / ${(flash * 0.5).toFixed(2)})`; pen.fillRect(0, 0, W, horizon);
    if (flash < 0.3 || !bolt) return;
    const random = randomFrom(bolt.seed), start = W / 2 + turnTo(bolt.angle - camera.angle) * LENS;
    const fork = (x, y, end, thick) => {
      while (y < end) {
        const down = 5 + random() * 9, x2 = x + (random() - 0.5) * 20;
        for (let j = 0; j < down; j++) { const at = Math.round(x + (x2 - x) * j / down); pen.fillStyle = '#90a8f0'; pen.fillRect(at - thick, Math.round(y + j), thick * 3, 1); pen.fillStyle = '#f8f8f8'; pen.fillRect(at, Math.round(y + j), thick, 1); }
        x = x2; y += down;
        if (thick > 1 && random() < 0.3) fork(x, y, y + 20 + random() * 26, 1);
      }
    };
    fork(start, 0, horizon - 8, 2);
  };
  // Fireworks, far off behind everything: a spark climbs, bursts into a ball, and its bits sink and go out
  const drawFireworks = (rockets) => {
    for (const { angle, high, wide, color, turn, age } of rockets) {
      const x = W / 2 + turnTo(angle - camera.angle) * LENS, y = horizon * (1 - high), [bright, full, dim] = FIREWORKS[color], t = age - FUSE;
      if (t > 1.7 || x < -60 || x > W + 60) continue;
      if (t < 0) { const up = 1 - (t / FUSE) ** 2, from = horizon - 8; for (let k = 0; k < 4; k++) { pen.fillStyle = k ? dim : bright; pen.fillRect(Math.round(x), Math.round(from + (y - from) * (1 - up)) + k * 3, 1, 3); } continue; }
      const r = 34 * wide * (1 - Math.exp(-t * 4.2)), sink = 11 * t * t, size = t < 0.22 ? 3 : t < 1.25 ? 2 : 1;
      for (let n = 0; n < 44; n++) { // (spread evenly over a ball, seen from the side)
        const z = 1 - (n + 0.5) / 22, a = turn + n * 2.4, flat = Math.sqrt(1 - z * z);
        if (t > 0.9 && (n * 7 + Math.floor(t * 12)) % 10 < (t - 0.9) * 12) continue; // (going out, one by one)
        pen.fillStyle = t < 0.22 ? bright : t < 1.25 ? (n % 3 ? full : bright) : dim;
        pen.fillRect(Math.round(x + Math.cos(a) * flat * r), Math.round(y + z * r + sink), size, size);
        if (t > 0.1 && t < 1.1) for (const part of [0.88, 0.76, 0.64]) { pen.fillStyle = part > 0.8 && t < 0.8 ? full : dim; pen.fillRect(Math.round(x + Math.cos(a) * flat * r * part), Math.round(y + z * r * part + sink * part), 1, 1); } // (its trail)
      }
    }
  };
  // The shortcut's ceiling, worked out like the floor
  let roofArt = null;
  const drawCeiling = (cos, sin) => {
    const { x1, x2, y1, y2, high } = track.short, half = W / 2;
    if (camera.x < x1 - 900 || camera.x > x2 + 900 || camera.y < y1 - 900 || camera.y > y2 + 900) return;
    if (!roofArt || roofArt.pixels.width !== W || roofArt.pixels.height !== horizon) { const [art, brush] = newCanvas(W, horizon), pixels = new ImageData(W, horizon); roofArt = { art, brush, pixels, map: new Uint32Array(pixels.data.buffer) }; }
    const { art, brush, pixels, map } = roofArt, middle = (y1 + y2) / 2;
    map.fill(0);
    for (let row = 0; row < horizon; row++) {
      const far = (high - eye) * LENS / (horizon - row - 0.5), wide = far / LENS;
      if (far > 1700) break;
      let x = camera.x + cos * far + sin * (half - 0.5) * wide, y = camera.y + sin * far - cos * (half - 0.5) * wide;
      for (let k = row * W, end = k + W; k < end; k++, x -= sin * wide, y += cos * wide) {
        if (x < x1 || x > x2 || y < y1 || y > y2) continue;
        const side = Math.abs(y - middle), part = (x - x1) % 100;
        map[k] = side < 9 && part < 62 ? 0xfff8f8f8 : side < 14 && part < 67 ? 0xfff8e8c8 : Math.abs(side - 36) < 2.5 ? 0xff685848 : part > 97 ? 0xffa88868 : 0xffc8a888; // tube lights, the rails the beef hangs from, and panels
      }
    }
    brush.putImageData(pixels, 0, 0);
    pen.drawImage(art, 0, 0);
  };
  // The city's buildings. For every column of the screen: which fronts are in the way, how far
  // away each one is, and which part of its picture is there. The nearest is painted first and
  // each one behind it only where it's taller, so nothing can ever show through or cut in
  const DEEP = 40; // how many can be behind one another
  let town = null, neons = [];
  const later = [];
  const roofAt = (c, i) => { // the top of whatever buildings stand nearer than this in one column (H = none do)
    let top = H;
    for (let j = 0, s = c * DEEP; j < town.count[c] && town.near[s + j] > i * 1.002; j++) { const w = track.town[town.wall[s + j]]; if (!w.clear) top = Math.min(top, Math.round(horizon + (eye - w.high) * town.near[s + j] * LENS)); }
    return top;
  };
  const drawTown = (see) => {
    if (!town || town.count.length !== W) town = { count: new Uint8Array(W), near: new Float32Array(W * DEEP), u: new Float32Array(W * DEEP), wall: new Uint16Array(W * DEEP) };
    const { count, near, u, wall } = town, half = W / 2, CLOSE = 6, blinking = !calm && Math.floor(beat * 2.5) % 2 === 1;
    count.fill(0); depths.fill(0); neons = [];
    track.town.forEach((w, n) => {
      if (w.shut && storm.open) return;
      let [ax, az] = see(w.a[0], w.a[1]), [bx, bz] = see(w.b[0], w.b[1]), u1 = 0, u2 = 1;
      if (az < CLOSE && bz < CLOSE) return;
      if (az < CLOSE) { const t = (CLOSE - az) / (bz - az); ax += (bx - ax) * t; u1 = t; az = CLOSE; }
      if (bz < CLOSE) { const t = (CLOSE - bz) / (az - bz); bx += (ax - bx) * t; u2 = 1 - t; bz = CLOSE; }
      let x1 = half + ax * LENS / az, x2 = half + bx * LENS / bz, i1 = 1 / az, i2 = 1 / bz;
      if (x1 > x2) { [x1, x2, i1, i2, u1, u2] = [x2, x1, i2, i1, u2, u1]; }
      if (x2 <= 0 || x1 >= W) return;
      w.facing = (camera.x - w.a[0]) * w.n[0] + (camera.y - w.a[1]) * w.n[1] > 0;
      const far = (az + bz) / 2;
      w.size = far < 620 ? 0 : far < 1300 ? 1 : 2;
      const least = w.clear || (w.facing && !w.tall) ? 1 : 1 / 420; // (up against a building, the camera can end up inside it: then it looks out through the walls)
      for (let c = Math.max(0, Math.ceil(x1 - 0.5)), to = Math.min(W, Math.ceil(x2 - 0.5)); c < to; c++) {
        const t = (c + 0.5 - x1) / (x2 - x1), i = i1 + (i2 - i1) * t, s = c * DEEP;
        if (i > least) continue;
        let j = count[c];
        if (j === DEEP) { if (near[s + j - 1] >= i) continue; j--; } else count[c]++;
        for (; j > 0 && near[s + j - 1] < i; j--) { near[s + j] = near[s + j - 1]; u[s + j] = u[s + j - 1]; wall[s + j] = wall[s + j - 1]; }
        near[s + j] = i; u[s + j] = (u1 * i1 + (u2 * i2 - u1 * i1) * t) / i; wall[s + j] = n;
      }
    });
    for (let c = 0; c < W; c++) {
      const s = c * DEEP;
      let roof = H + TILT, behind = 0;
      const first = neons.length;
      for (let j = 0; j < count[c] && roof > -TILT; j++) {
        const i = near[s + j] * LENS, w = track.town[wall[s + j]], top = Math.round(horizon + (eye - w.high) * i), foot = Math.round(horizon + (eye - (w.foot || 0)) * i);
        if (!w.clear && !depths[c]) depths[c] = near[s + j];
        if (top >= roof) continue;
        const art = (storm.open ? w.dark : w.blink && blinking ? w.blink : w.arts)[w.size], show = w.tall ? art.height * w.high / w.tall : art.height, x = clamp(Math.floor(u[s + j] * art.width * (w.part || 1)), 0, art.width - 1);
        const from = Math.max(top, -TILT), to = Math.min(foot, roof), each = show / (foot - top), sy = art.height - show + (from - top) * each, sh = (to - from) * each;
        if (to <= from) continue;
        if (w.clear) { later[behind++] = [art, x, sy, sh, from, to - from]; if (storm.dark) neons.push([null, art, x, sy, sh, c, from, to - from]); continue; } // (see-through around the edges, so it waits for what's behind it)
        pen.drawImage(art, x, sy, 1, sh, c, from, 1, to - from);
        if (storm.dark && w.lit && w.facing) neons.push([w, w.lit[w.size], x, sy, sh, c, from, to - from]);
        roof = top;
      }
      while (behind) { const [art, x, sy, sh, y, h] = later[--behind]; pen.drawImage(art, x, sy, 1, sh, c, y, 1, h); }
      if (neons.length > first + 1) neons.push(...neons.splice(first).reverse()); // (farthest first)
    }
    roofs.fill(H);
  };
  // Things on the street, behind the corner of a building: only what sticks out is drawn
  const NEAR_WALL = 45; // (signs and lamps are wider than the pavement they stand on)
  const corner = (x, far, wide) => { // -1 = all hidden, 0 = all in sight, 1 = partly, and it keeps to that part until pen.restore
    const from = Math.max(0, Math.floor(x - wide)), to = Math.min(W, Math.ceil(x + wide)), limit = far > NEAR_WALL + 1 ? 1 / (far - NEAR_WALL) : 1;
    let clear = 0;
    for (let c = from; c < to; c++) if (depths[c] <= limit) clear++;
    if (clear === to - from) return 0;
    if (!clear) return -1;
    pen.save(); pen.beginPath();
    for (let c = from, run = -1; c <= to; c++) { const ok = c < to && depths[c] <= limit; if (ok && run < 0) run = c; if (!ok && run >= 0) { pen.rect(run, -TILT, c - run, H + TILT * 2); run = -1; } }
    pen.clip();
    return 1;
  };
  // The tunnel under the street. For every column of the screen, a line of sight goes from
  // piece to piece of it until it meets a wall, painting the road, ceiling and walls it passes
  // on the way. "sights" remembers how much could be seen at each step, for what's down there
  const STEPS = 110;
  let dug = null, sights = null;
  const lintel = (() => { // over the way in: lit letters on a dark board
    const [, brush] = newCanvas(82, 11);
    brush.fillStyle = '#343a50'; brush.fillRect(0, 0, 82, 11); brush.fillStyle = '#4c5268'; brush.fillRect(0, 0, 82, 1);
    brush.fillStyle = '#080a14'; brush.fillRect(2, 1, 78, 9);
    brush.fillStyle = '#f0c058'; [...'COW CROSSING'].forEach((ch, k) => (LETTERS[ch] || []).forEach((bits2, x) => { for (let y = 0; y < 7; y++) if (bits2 >> y & 1) brush.fillRect(5 + k * 6 + x, 2 + y, 1, 1); }));
    return new Uint32Array(brush.getImageData(0, 0, 82, 11).data.buffer);
  })();
  const lookDown = (cos, sin) => { // true if there's nothing but tunnel to see
    const T = track.tunnel, { ribs, art } = T, last = ribs.length - 1, half = W / 2, tallest = H + TILT * 2;
    if (!dug || dug.pixels.width !== W || dug.pixels.height !== tallest) {
      const [canvas2, brush] = newCanvas(W, tallest), pixels = new ImageData(W, tallest);
      dug = { canvas: canvas2, brush, pixels, map: new Uint32Array(pixels.data.buffer), any: false };
      sights = { far: new Float32Array(W * STEPS), top: new Int16Array(W * STEPS), foot: new Int16Array(W * STEPS), count: new Uint8Array(W) };
    }
    const { map } = dug;
    if (dug.any) map.fill(0);
    dug.any = false; sights.count.fill(0);
    const from = ribs[0], to = ribs[last];
    if (!camera.low && Math.min(Math.hypot(from.ax - camera.x, from.ay - camera.y), Math.hypot(to.ax - camera.x, to.ay - camera.y)) > 1900) return false;
    // Everything as the camera sees it: how far to the side, and how far away
    for (const r of ribs) for (const [x, y, s, f] of [['ax', 'ay', 'as', 'af'], ['bx', 'by', 'bs', 'bf']]) { const dx = r[x] - camera.x, dy = r[y] - camera.y; r[s] = dy * cos - dx * sin; r[f] = dx * cos + dy * sin; }
    const starts = [];
    let inside = -1;
    if (camera.past) for (let j = 0; j < last; j++) {
      const r = ribs[j], q = ribs[j + 1];
      if ((r.roofed || !camera.roofed) && Math.max(r.af, r.bf, q.af, q.bf) > 0 && Math.min(r.af, r.bf) < 1500) starts.push(camera.past < 0 ? [r.as, r.af, q.as, q.af, j, 0] : [q.bs, q.bf, r.bs, r.bf, j, 1]);
    } else if (camera.low) {
      inside = clamp(Math.floor((camera.at - T.down) / PIECE), 0, last - 1);
      const behind = (r) => (r.bx - r.ax) * (camera.y - r.ay) - (r.by - r.ay) * (camera.x - r.ax) > 0; // is the camera short of this line across the road?
      while (inside > 0 && behind(ribs[inside])) inside--;
      while (inside < last - 1 && !behind(ribs[inside + 1])) inside++;
    }
    else for (let j = 0; j < last; j++) { // ways in from the street: over the sides of a ramp, or its ends
      const r = ribs[j], q = ribs[j + 1];
      if (r.roofed) continue;
      const edge = (s1, f1, s2, f2, id) => { if (Math.max(f1, f2) > 2 && s1 * f2 - s2 * f1 > 0) starts.push([s1, f1, s2, f2, j, id]); }; // (only those facing this way)
      edge(r.as, r.af, q.as, q.af, 0); edge(q.bs, q.bf, r.bs, r.bf, 1);
      if (!j || ribs[j - 1].roofed) edge(r.bs, r.bf, r.as, r.af, 2);
      if (j === last - 1 || q.roofed) edge(q.as, q.af, q.bs, q.bf, 3);
    }
    if (inside < 0 && !starts.length) return false;
    const high2 = horizon + TILT, roofZ = -T.deep + T.high; // (row 0 of the picture is TILT rows above the screen)
    let open = false;
    for (let c = 0; c < W; c++) {
      const m = (c + 0.5 - half) / LENS;
      // Where a line from a to b is met: how far away, and how much of the way along it
      let hit = 0;
      const meet = (s1, f1, s2, f2) => { const ds = s2 - s1, df = f2 - f1, below = ds - m * df; if (Math.abs(below) < 1e-6) return -1; hit = (m * f1 - s1) / below; return hit < -0.002 || hit > 1.002 ? -1 : f1 + df * hit; };
      let j = inside, came = -1, f0 = 0.5, u0, v0, z0, top = 0, foot = tallest;
      if (j >= 0) {
        const at = (camera.at - T.down) / PIECE;
        z0 = track.sink(camera.at); v0 = at; u0 = clamp(0.5 + track.across(Math.round(camera.at) % N, camera.x, camera.y) / T.wall / 2, 0, 1);
      } else {
        let best = 1e9, found = null, part = 0;
        for (const e of starts) { const f = meet(e[0], e[1], e[2], e[3]); if (f > (camera.past ? 0.1 : 2) && f < best) { best = f; found = e; part = hit; } }
        if (!found) { if (camera.roofed) for (let y = 0; y < tallest; y++) map[y * W + c] = 0xff140e0c; else open = true; continue; }
        j = found[4]; came = found[5]; f0 = best;
        [u0, v0] = came === 0 ? [0, j + part] : came === 1 ? [1, j + 1 - part] : came === 2 ? [1 - part, j] : [part, j + 1];
        z0 = ribs[j].z + (ribs[j + 1].z - ribs[j].z) * (v0 - j);
        if (!camera.past) foot = Math.min(foot, Math.ceil(high2 + eye * LENS / f0));
      }
      const enter = f0;
      for (let n = 0; n < STEPS; n++) {
        const r = ribs[j], q = ribs[j + 1], { roofed } = r;
        const through = camera.past && f0 < enter + 2; // (coming in right at a corner, it touches two edges, and leaves by the farther one)
        let f1 = through ? -1 : 1e9, out = -1, part = 0;
        for (let id = 0; id < 4; id++) if (id !== came) {
          const f = id === 0 ? meet(r.as, r.af, q.as, q.af) : id === 1 ? meet(r.bs, r.bf, q.bs, q.bf) : id === 2 ? meet(r.as, r.af, r.bs, r.bf) : meet(q.as, q.af, q.bs, q.bf);
          if (f > f0 - 0.01 && (through ? f > f1 : f < f1)) { f1 = f; out = id; part = hit; }
        }
        if (out < 0) { // right along a seam: it goes on through whichever side is closest
          let miss = 1e9;
          for (let id = 0; id < 4; id++) if (id !== came) {
            const [s1, f1b, s2, f2b] = id === 0 ? [r.as, r.af, q.as, q.af] : id === 1 ? [r.bs, r.bf, q.bs, q.bf] : id === 2 ? [r.as, r.af, r.bs, r.bf] : [q.as, q.af, q.bs, q.bf], ds = s2 - s1, df = f2b - f1b, below = ds - m * df;
            if (Math.abs(below) < 1e-6) continue;
            const t = (m * f1b - s1) / below, at = clamp(t, 0, 1), f = f1b + df * at;
            if (f > f0 - 1 && Math.abs(t - at) < miss) { miss = Math.abs(t - at); f1 = f; out = id; part = at; }
          }
          if (out < 0) { open = true; break; }
        }
        f1 = Math.max(f1, f0 + 0.01);
        const u1 = out < 2 ? out : part, v1 = out < 2 ? j + part : out === 2 ? j : j + 1, z1 = r.z + (q.z - r.z) * (v1 - j);
        const s = c * STEPS + n;
        sights.far[s] = f1; sights.top[s] = top; sights.foot[s] = foot; sights.count[c] = n + 1;
        // The road
        const seenFoot = Math.max(top, Math.ceil(high2 + (eye - z1) * LENS / f1 - 0.5)), slope = (z1 - z0) / (f1 - f0), du = (u1 - u0) / (f1 - f0), dv = (v1 - v0) / (f1 - f0);
        for (let y = seenFoot; y < foot; y++) {
          const f = clamp((eye - z0 + slope * f0) / ((y + 0.5 - high2) / LENS + slope), f0, f1), grain = f * f / (LENS * EYE * 3), { map: paint, w, h } = art.floor[grain > 4 ? 3 : grain > 2 ? 2 : grain > 1 ? 1 : 0];
          map[y * W + c] = paint[Math.min(h - 1, (u0 + (f - f0) * du) * h | 0) * w + Math.min(w - 1, (v0 + (f - f0) * dv) / last * w | 0)];
        }
        foot = Math.min(foot, seenFoot);
        const size = f1 > 1100 ? 3 : f1 > 560 ? 2 : f1 > 280 ? 1 : 0;
        if (roofed) {
          const under = Math.min(foot, Math.ceil(high2 + (eye - roofZ) * LENS / f1 - 0.5));
          for (let y = top; y < under; y++) {
            const f = clamp((roofZ - eye) * LENS / (high2 - y - 0.5), f0, f1), { map: paint, w, h } = art.roof[size];
            map[y * W + c] = paint[Math.min(h - 1, (u0 + (f - f0) * du) * h | 0) * w + Math.min(w - 1, (v0 + (f - f0) * dv) / last * w | 0)];
          }
          top = Math.max(top, under);
        }
        if (top >= foot) break;
        if (out < 2) { // a wall. On a ramp it only goes up to the street
          const rim = roofed ? top : Math.max(top, Math.ceil(high2 + eye * LENS / f1 - 0.5)), { map: paint, w, h } = (out ? art.right : art.left)[size], x = Math.min(w - 1, v1 / last * w | 0);
          for (let y = rim; y < foot; y++) map[y * W + c] = paint[clamp(((y + 0.5 - high2) / LENS * f1 - eye) / T.deep * h | 0, 0, h - 1) * w + x];
          if (rim > top) open = true;
          break;
        }
        const next = out === 2 ? j - 1 : j + 1;
        if (next < 0 || next >= last) { open = true; break; }
        if (!roofed && ribs[next].roofed) { // the way in, with its sign over it
          const rim = Math.max(top, Math.ceil(high2 + eye * LENS / f1 - 0.5)), under = Math.min(foot, Math.ceil(high2 + (eye - roofZ) * LENS / f1 - 0.5)), x = clamp((out === 3 ? u1 : 1 - u1) * 82 | 0, 0, 81);
          for (let y = rim; y < under; y++) map[y * W + c] = lintel[clamp(((y + 0.5 - high2) / LENS * f1 - eye) / (T.deep - T.high) * 11 | 0, 0, 10) * 82 + x];
          if (rim > top) open = true;
          top = Math.max(top, under);
          if (top >= foot) break;
        }
        came = out === 2 ? 3 : 2; j = next; f0 = f1; u0 = u1; v0 = v1; z0 = z1;
      }
    }
    dug.any = true;
    dug.brush.putImageData(dug.pixels, 0, 0);
    return (inside >= 0 || Boolean(camera.past)) && !open;
  };
  const drawDug = () => { if (dug?.any) pen.drawImage(dug.canvas, 0, -TILT); };
  // How much of something down there can be seen from here: a step in "sights", or -1
  const sightOf = (c, far) => {
    const count = sights.count[c], s = c * STEPS;
    for (let n = 0; n < count; n++) if (sights.far[s + n] >= far - 14) return s + n;
    return -1;
  };
  const seen = (x, far) => { const c = Math.round(x); return Boolean(dug?.any) && c >= 0 && c < W && sightOf(c, far) >= 0; };
  const peek = (x, far) => { // keeps to that part from now on (until pen.restore). false = it's all hidden
    if (!dug?.any) return false;
    const wide = 70 * LENS / far, from = Math.max(0, Math.floor(x - wide)), to = Math.min(W, Math.ceil(x + wide));
    let run = from, top = 0, foot = 0, some = false;
    for (let c = from; c <= to; c++) {
      const s = c < to ? sightOf(c, far) : -1, a = s < 0 ? 0 : sights.top[s], b = s < 0 ? 0 : sights.foot[s];
      if (a === top && b === foot && c < to) continue;
      if (foot > top) { if (!some) { pen.save(); pen.beginPath(); some = true; } pen.rect(run, top - TILT, c - run, foot - top); }
      run = c; top = a; foot = b;
    }
    if (some) pen.clip();
    return some;
  };
  // The signs that still have power, on a sheet of their own, so that whatever's in front of them can be cut out of it
  let signs = null;
  const drawSigns = (list, below) => {
    if (!signs || signs[0].width !== W || signs[0].height !== H + TILT * 2) signs = newCanvas(W, H + TILT * 2);
    const [sheet, brush] = signs;
    brush.setTransform(1, 0, 0, 1, 0, 0); brush.clearRect(0, 0, W, H + TILT * 2); brush.setTransform(1, 0, 0, 1, 0, TILT);
    for (const [w, art, x, sy, sh, c, y, h] of neons) {
      if (w && Math.sin(beat * 7 * w.flicker) + Math.sin(beat * 3.1 + w.flicker) <= 0.5) continue;
      brush.globalCompositeOperation = w ? 'source-over' : 'destination-out'; brush.drawImage(art, x, sy, 1, sh, c, y, 1, h);
    }
    brush.globalCompositeOperation = 'destination-out'; for (const { building, plan } of list) if (building?.rolls) drawWall(plan, brush); // (nothing shines through the locker's door)
    brush.globalCompositeOperation = 'source-over';
    for (const { building, plan } of list) if (building?.lit) drawWall({ ...plan, art: building.lit[plan.size] }, brush);
    if (below && dug?.any) { brush.globalCompositeOperation = 'destination-out'; brush.drawImage(dug.canvas, 0, -TILT); brush.globalCompositeOperation = 'source-over'; } // (from down on a ramp, its walls are in the way)
    pen.drawImage(sheet, 0, -TILT);
  };
  // Darkness over everything, with the lights cut out of it
  let night = null;
  const drawNight = (see) => {
    const deep = storm.dark * (1 - storm.inside) * (calm ? 0.72 : 0.8) * (1 - storm.flash * 0.8);
    if (deep < 0.02) return;
    if (!night || night[0].width !== W || night[0].height !== H) night = newCanvas(W, H);
    const [art, brush] = night, half = W / 2;
    brush.globalCompositeOperation = 'source-over'; brush.clearRect(0, 0, W, H);
    brush.fillStyle = `rgb(5 6 16 / ${deep.toFixed(2)})`; brush.fillRect(0, 0, W, H);
    brush.setTransform(1, 0, 0, 1, 0, tilt);
    brush.globalCompositeOperation = 'destination-out';
    const glow = (x, y, wide, high, strong) => { // in three steps, brightest in the middle
      for (const size of [1, 0.72, 0.45]) {
        brush.fillStyle = `rgb(0 0 0 / ${strong})`;
        const a = wide * size, b = Math.max(1, high * size);
        for (let j = Math.round(-b); j <= b; j++) { const w = Math.round(a * Math.sqrt(Math.max(0, 1 - (j / b) ** 2))); if (w) brush.fillRect(Math.round(x) - w, Math.round(y) + j, w * 2, 1); }
      }
    };
    // Your headlights: a beam along the road, reaching up a little to whatever it hits
    const beam = [], turn = Math.tan(clamp(turnTo(you.angle - camera.angle), -1, 1));
    if (mode !== 'finish') for (const [reach, spread, strong] of [[1300, 0.62, 0.42], [760, 0.48, 0.42], [420, 0.36, 0.42]]) {
      brush.fillStyle = `rgb(0 0 0 / ${strong})`;
      const top = reach > 1000 ? 44 : reach > 500 ? 26 : 12;
      for (let y = horizon - top; y < H + TILT; y++) {
        const far = y > horizon ? Math.min(reach, EYE * LENS / (y - horizon + 0.5)) : reach;
        if (far < BEHIND + 4) break;
        const w = LENS * (9 + spread * (far - BEHIND)) / far * (y < horizon ? Math.sqrt(1 - ((horizon - y) / top) ** 2) : 1), x = half + turn * LENS * (far - BEHIND) / far;
        brush.fillRect(Math.round(x - w), y, Math.round(w * 2), 1);
        if (reach < 1000 && far > BEHIND + 26) beam.push([Math.round(x - w), y, Math.round(w * 2)]);
      }
    }
    // Everything else that shines, unless there's a building in the way
    const shine = (x, y, up, wide, high, strong, { low, z = 0 } = {}) => {
      const [side, far] = see(x, y), near = LENS / far, at = half + side * near;
      if (low ? !seen(at, far) : camera.roofed) return;
      up += z;
      if (far < 24 || far > 1500 || at < -60 || at > W + 60 || (!low && depths[clamp(Math.round(at), 0, W - 1)] > 1 / far + 0.0002)) return;
      if (!low && eye <= 0 && dug?.any && dug.map[clamp(Math.round(horizon + (eye - up) * near) + TILT, 0, H + TILT * 2 - 1) * W + clamp(Math.round(at), 0, W - 1)]) return; // (behind the side of the ramp)
      shone = [at, horizon + (eye - up) * near, near];
      glow(at, shone[1], wide * near, high * near, strong);
      return true;
    };
    let shone = null;
    for (const k of field) {
      shine(k.x, k.y, 10, k === you ? 30 : 20, k === you ? 24 : 16, 0.42, k);
      if (k !== you) shine(k.x + Math.cos(k.angle) * 50, k.y + Math.sin(k.angle) * 50, 0, 36, 13, 0.4, k);
    }
    const lamps = []; // cars have their headlights on
    for (const c of cars) {
      const cos2 = Math.cos(c.angle), sin2 = Math.sin(c.angle);
      shine(c.x, c.y, 12, 30, 20, 0.4, c);
      for (const [out, wide] of [[60, 34], [115, 46]]) shine(c.x + cos2 * out, c.y + sin2 * out, 0, wide, 13, 0.42, c);
      if (Math.cos(c.angle - camera.angle) < -0.2) for (const m of [-1, 1]) if (shine(c.x + cos2 * 34 - sin2 * m * 11.5, c.y + sin2 * 34 + cos2 * m * 11.5, 11.5, 9, 9, 0.5, c)) lamps.push(shone);
    }
    for (const p of track.pads?.spots || []) shine(p.x, p.y, 0, 64, 26, 0.5, p);
    for (const b of boxes) if (b.gone <= 0) shine(b.x, b.y, 9, 15, 15, 0.45, b);
    for (const t of track.things) if (t.name.startsWith('arrow') && (t.open || Math.sin(beat * 9 + t.x) + Math.sin(beat * 23 + t.y) > -0.9)) shine(t.x, t.y, 60, 46, 34, 0.5);
    // Light pours out of the locker's doors
    if (!camera.low && storm.door) for (const d of track.doors) {
      const [ax, az] = see(d.x, d.y1), [bx, bz] = see(d.x, d.y2), facing = (camera.x - d.x) * d.n > 0;
      if (facing) shine(d.x + d.n * 46, (d.y1 + d.y2) / 2, 0, 110, 40, 0.45 * storm.door);
      if (!facing || Math.min(az, bz) < 14) continue;
      const x1 = half + ax * LENS / az, x2 = half + bx * LENS / bz, from = Math.max(0, Math.round(Math.min(x1, x2))), to = Math.min(W, Math.round(Math.max(x1, x2)));
      brush.fillStyle = '#000';
      for (let x = from; x < to; x++) {
        const near = (1 / az + (1 / bz - 1 / az) * clamp((x - x1) / (x2 - x1 || 1), 0, 1));
        if (depths[x] > near + 0.0002) continue;
        const top = Math.round(horizon + (eye - d.high * storm.door) * near * LENS); brush.fillRect(x, top, 1, Math.round(horizon + eye * near * LENS) - top);
      }
    }
    brush.setTransform(1, 0, 0, 1, 0, 0);
    pen.drawImage(art, 0, -tilt);
    // Headlights and lightning brighten what they fall on
    pen.globalCompositeOperation = 'lighter';
    pen.fillStyle = `rgb(34 30 20 / ${(storm.dark * (1 - storm.inside)).toFixed(2)})`; for (const [x, y, w] of beam) pen.fillRect(x, y, w, 1);
    for (const [x, y, near] of lamps) for (const [r, color] of [[9, 'rgb(70 62 36)'], [5, 'rgb(110 100 66)'], [2.4, 'rgb(160 150 120)']]) { const b = Math.min(26, r * near); pen.fillStyle = color; for (let j = Math.round(-b); j <= b; j++) { const w = Math.round(Math.sqrt(Math.max(0, b * b - j * j))); if (w) pen.fillRect(Math.round(x) - w, Math.round(y) + j, w * 2, 1); } }
    if (storm.flash > 0.03 && !camera.roofed) { pen.fillStyle = `rgb(44 54 92 / ${(storm.flash * (1 - storm.inside)).toFixed(2)})`; pen.fillRect(0, -tilt, W, H); }
    pen.globalCompositeOperation = 'source-over';
  };
  // The light under a UFO, y1 down to y2
  const drawBeam = (x, y1, y2, wide, color = 'rgb(150 255 180 / 0.4)') => {
    const from = Math.max(0, Math.round(y1)), to = Math.min(H, Math.round(y2));
    pen.fillStyle = color;
    for (let y = from; y < to; y++) { const w = Math.max(1, Math.round(wide * (0.35 + 0.65 * (y - y1) / (y2 - y1)))); pen.fillRect(Math.round(x) - w, y, w * 2, 1); }
  };
  // One of the two over the split: its lights and beam flicker faster and faster, then the beam stays on
  const drawSaucer = (u, x, y, near) => {
    const now = beaming(u), time = calm ? 0 : beat, high = (u.high + Math.sin(time * 1.6 + u.side) * 3) * near, wide = u.r * near, lit = now === 2 || (now > 0 && (calm || (now * now * 3 + now * 2.5) % 1 < 0.6));
    const spot = (strong, color) => { pen.fillStyle = `rgb(${color} / ${strong})`; for (let j = -Math.round(wide * 0.3); j <= wide * 0.3; j++) { const w = Math.round(wide * Math.sqrt(Math.max(0, 1 - (j / (wide * 0.3 + 0.01)) ** 2))); pen.fillRect(Math.round(x) - w, Math.round(y) + j, w * 2, 1); } };
    if (now === 2) {
      spot(0.5, '150 255 180'); drawBeam(x, y - high, y, wide, 'rgb(150 255 180 / 0.45)'); drawBeam(x, y - high, y, wide * 0.6, 'rgb(230 255 235 / 0.35)');
      for (let n = 0; n < 4; n++) { const t = (time * 1.4 + n / 4) % 1, w = Math.round(wide * (1 - 0.65 * t)); pen.fillStyle = 'rgb(240 255 245 / 0.7)'; pen.fillRect(Math.round(x) - w, Math.round(y - high * t), w * 2, Math.max(1, Math.round(1.5 * near))); } // rings going up
    } else if (now) { spot(lit ? 0.45 : 0.12, '255 216 96'); drawBeam(x, y - high, y, wide * 0.85, `rgb(255 216 96 / ${lit ? 0.6 : 0.14})`); }
    drawSprite('ufo', now ? Math.floor(time * (now === 2 ? 14 : 9)) % 3 : Math.floor(time * 3) % 3, x, y, near * 1.05, high);
    if (lit) for (let n = -2; n <= 2; n++) { const s = Math.max(1, Math.round(3 * near)); pen.fillStyle = now === 2 ? '#d8ffe0' : n % 2 ? '#f85048' : '#f8d838'; pen.fillRect(Math.round(x + n * 9 * near - s / 2), Math.round(y - high - (9 - Math.abs(n) * 1.2) * near), s, s); }
  };
  // One cow in one kart. All those pictures share a layout (see make-sprites.mjs)
  const drawKart = (cow, kart, frame, x, y, zoom, lift = 0) => {
    const image = pairing(cow, kart);
    if (!image) return;
    const n = zoom <= 0.275 ? 2 : zoom <= 0.55 ? 1 : 0, part = 1 / 2 ** n, across = 8 << n, z = zoom / part;
    const w = CELL.w * part, h = CELL.h * part, below = Math.round(CELL.base * part);
    pen.drawImage(image, (frame % across) * w, CELL.h * [0, 4, 5][n] + Math.floor(frame / across) * h, w, h,
      Math.round(x - w * z / 2), Math.round(y - (h - below) * z - lift), Math.max(1, Math.round(w * z)), Math.max(1, Math.round(h * z)));
  };
  // For icons in boxes: where a picture's feet go so that what's drawn in it, not
  // counting the empty space around it, sits in the middle of its box
  const drawnRows = new Map();
  const rowsOf = (key, image, x, y, w, h) => { // the first and last rows with anything in them
    if (!drawnRows.has(key)) {
      const [, look] = newCanvas(w, h);
      look.drawImage(image, x, y, w, h, 0, 0, w, h);
      const { data } = look.getImageData(0, 0, w, h), used = Array.from({ length: h }, (_, j) => j).filter((j) => { for (let i = 0; i < w; i++) if (data[(j * w + i) * 4 + 3] > 100) return true; });
      drawnRows.set(key, [used[0], used.at(-1) + 1]);
    }
    return drawnRows.get(key);
  };
  const boxMiddle = (s) => s.y + (s.h - 1) / 2; // (a box has a thicker bottom edge)
  const spriteFoot = (name, frame, s, zoom) => {
    const { sizes: [{ w, h, base, at }], sheet = 'main' } = SPRITES[name];
    if (!sheets[sheet]) return s.y + s.h;
    const [top, bottom] = rowsOf(`${name} ${frame}`, sheets[sheet], ...at[frame], w, h);
    const room = s.h - 5 - (bottom - top) * zoom; // (if it's too tall for its box, the horns stick out of the top)
    return Math.round(boxMiddle(s) + Math.min(0, room / 2) + (h - base - (top + bottom) / 2) * zoom);
  };
  const kartFoot = (cow, karts, s) => { // the same for all of these karts, so their wheels line up. Drawn at half size
    const w = CELL.w / 2, h = CELL.h / 2, rows = karts.filter((k) => pairing(cow, k)).map((k) => rowsOf(`${cow} ${k}`, pairing(cow, k), 13 * w, CELL.h * 4, w, h));
    if (!rows.length) return s.y + s.h;
    const top = Math.min(...rows.map((a) => a[0])), bottom = Math.max(...rows.map((a) => a[1]));
    return Math.round(boxMiddle(s) + Math.min(0, (s.h - 5 - bottom + top) / 2) + h - CELL.base / 2 - (top + bottom) / 2);
  };
  // On a track with hills, how high the camera is above the ground at this spot (and out of the picture if
  // something's in front of it). Anywhere else, it's the same all over
  const eyeOver = (x, y, far, side, high) => { // (high: about how high up it is, where one road crosses over another)
    if (!track.scene) return eye;
    const over = EYE + camera.z - track.heightAt(x, y, high), near = LENS / far;
    return track.view.farAt(W / 2 + side * near, horizon + tilt + over * near - (track.land ? 1 : 0)) < far * 0.94 - 6 ? 1e5 : over;
  };
  // Is this flat picture in sight? (x1 to x2, top to foot, the row it stands on, and how far it is.) If it's partly behind
  // something, only the part that isn't is drawn from here on, until pen.restore: 'cut'
  const inSight = (x1, x2, top, foot, ground, far) => {
    const open = track.view.hide(x1, x2, top + tilt, foot + tilt, ground + tilt, far);
    if (!open) return 'whole';
    if (open === 'all') return null;
    pen.save(); pen.beginPath();
    for (const [x, y, w, h] of open) pen.rect(x, y - tilt, w, h);
    pen.clip();
    return 'cut';
  };
  // Flat on the ground, under everything: where hooves and boots are about to come down, and the dust
  // running out from where they did
  const drawStage = (see, base) => {
    for (const [x, y, r, soon, high] of track.stage.shadows()) {
      const [side, far] = see(x, y);
      if (far < 20 || far > 1600) continue;
      const near = LENS / far, z = base - track.heightAt(x, y, high), at = W / 2 + side * near, row = horizon + z * near, wide = r * near * (0.45 + 0.65 * soon), sight = inSight(at - wide, at + wide, row - wide * 0.3, row + wide * 0.3, row, far);
      if (!sight) continue;
      pen.globalAlpha = 0.5 + 0.5 * soon; drawShadow(at, row, wide); if (soon > 0.55) drawShadow(at, row, wide * 0.6); pen.globalAlpha = 1;
      if (sight === 'cut') pen.restore();
    }
    const { RINGS, live } = track.stage;
    if (live.spot) drawSpotlight(see, base, live.spot);
    if (live.flash !== null && live.flash < 1.2) { // every floodlight at once: on, off, on, and fading
      const t = live.flash, strong = calm ? 0.3 * (1 - t / 1.2) : t < 0.14 ? 1 : t < 0.3 ? 0.12 : t < 0.45 ? 0.9 : 0.9 * (1 - (t - 0.45) / 0.75) ** 2;
      pen.globalCompositeOperation = 'lighter';
      pen.fillStyle = `rgb(104 96 74 / ${strong.toFixed(2)})`; pen.fillRect(0, -tilt, W, H);
      for (const [fx, fy] of track.floods) { const [side, far] = see(fx, fy); if (far < 200) continue; const near = LENS / far, x = Math.round(W / 2 + side * near), y = Math.round(horizon + (base - 1370) * near); for (const [r, c] of [[520, '60 54 36'], [300, '90 84 60'], [150, '130 126 104']]) { const b = Math.round(r * near); pen.fillStyle = `rgb(${c} / ${strong.toFixed(2)})`; for (let j = -b; j <= b; j++) { const w = Math.round(Math.sqrt(b * b - j * j)); pen.fillRect(x - w, y + j, w * 2, 1); } } }
      pen.globalCompositeOperation = 'source-over';
    }
    for (const o of live.rings) for (const [behind, color, size] of [[0, '#8c5a38', 9], [0, '#f0cc98', 6], [14, '#d8a470', 6], [30, '#b88050', 5]]) {
      const t = o.age / RINGS.time, r = RINGS.reach * t - behind;
      if (r < 8) continue;
      pen.fillStyle = color;
      for (let a = 0; a < TAU; a += 5 / r) {
        const px = o.x + Math.cos(a) * r, py = o.y + Math.sin(a) * r, [side, far] = see(px, py);
        if (far < 16 || far > 1500 || (Math.sin(a * 37 + behind) > 1.2 - t * 1.1)) continue;
        const near = LENS / far, over = eyeOver(px, py, far, side), z = Math.max(1, Math.round(size * near * (1.1 - t * 0.5)));
        pen.fillRect(Math.round(W / 2 + side * near - z / 2), Math.round(horizon + over * near - z * (0.7 + Math.sin(a * 9) * 0.25)), z, z);
      }
    }
  };
  // The spotlight on first place: everything else gets a little darker, with a beam down from one of the
  // floodlights and a pool of light where it lands. (Under the karts, so they stay bright)
  const drawSpotlight = (see, base, { x, y, on }) => {
    if (you.at > track.course.at.arena - 20) { pen.fillStyle = `rgb(20 8 36 / ${(0.3 * on).toFixed(2)})`; pen.fillRect(0, -tilt, W, H); }
    const [side, far] = see(x, y);
    if (far < 24 || far > 3200) return;
    const near = LENS / far, at = W / 2 + side * near, row = horizon + (base - track.heightAt(x, y)) * near, wide = 46 * near, sight = inSight(at - wide, at + wide, row - wide * 0.3, row + wide * 0.3, row, far);
    pen.globalCompositeOperation = 'lighter';
    if (sight) for (const [size, color] of [[1, '62 58 42'], [0.72, '46 44 36']]) { const r = wide * size, tall = Math.max(1, Math.round(r * 0.3)); pen.fillStyle = `rgb(${color} / ${on.toFixed(2)})`; for (let j = -tall; j <= tall; j++) { const w = Math.round(r * Math.sqrt(1 - (j / (tall + 0.5)) ** 2)); pen.fillRect(Math.round(at) - w, Math.round(row) + j, w * 2, 1); } }
    if (sight === 'cut') pen.restore();
    pen.globalCompositeOperation = 'lighter'; // (restore brings back how it was before)
    // The beam, as far up as the picture goes
    const [lx, ly] = track.floods[0], [s2, f2] = see(lx, ly), part = f2 < 60 ? (far - 60) / (far - f2) : 1, tf = far + (f2 - far) * part, tx = W / 2 + (side + (s2 - side) * part) * LENS / tf, ty = horizon + (base - 1370 * part) * LENS / tf, top = 46 * LENS / tf * part + wide * (1 - part);
    if (part > 0 && ty < row) for (const [size, color] of [[1, '40 37 26'], [0.55, '34 32 24']]) { pen.fillStyle = `rgb(${color} / ${on.toFixed(2)})`; for (let j = Math.max(-tilt, Math.round(ty)); j <= row + wide * 0.3 * size; j++) { const u = Math.max(0, (row - j) / (row - ty)), w = j > row ? Math.round(wide * size * Math.sqrt(Math.max(0, 1 - ((j - row) / (wide * 0.3 * size)) ** 2))) : Math.max(1, Math.round((wide + (top - wide) * u) * size)); pen.fillRect(Math.round(at + (tx - at) * u) - w, j, w * 2, 1); } }
    pen.globalCompositeOperation = 'source-over';
  };
  const drawShadow = (x, y, r) => {
    pen.fillStyle = 'rgb(40 20 30 / 0.4)';
    const tall = Math.max(1, Math.round(r * 0.3));
    for (let j = -tall; j <= tall; j++) { const w = Math.round(r * Math.sqrt(1 - (j / (tall + 0.5)) ** 2)); pen.fillRect(Math.round(x) - w, Math.round(y) + j, w * 2, 1); }
  };
  // Something thin that stands on the ground, in this column: is a building, or a hill, in front of it?
  // i = how near it is, foot = the row it stands on
  const covered = (x, i, foot) => (track.town ? depths[clamp(x, 0, W - 1)] > i * 1.02 : track.land ? track.view.farAt(x, foot + tilt - 1) < 0.96 / i - 9 : false);
  // One piece of fence: a post and two rails, drawn column by column. (au, bu = how high the ground is at each end)
  const drawFence = ([ax, az, bx, bz, au = 0, bu = 0]) => {
    const near = 14, half = W / 2, px = ax, pz = az, pu = au;
    if (az < near) { const t = (near - az) / (bz - az); ax += (bx - ax) * t; au += (bu - au) * t; az = near; }
    if (bz < near) { const t = (near - bz) / (az - bz); bx += (ax - bx) * t; bu += (au - bu) * t; bz = near; }
    let x1 = half + ax * LENS / az, x2 = half + bx * LENS / bz, i1 = 1 / az, i2 = 1 / bz, u1 = au * i1, u2 = bu * i2;
    if (x1 > x2) [x1, x2, i1, i2, u1, u2] = [x2, x1, i2, i1, u2, u1];
    const from = Math.max(0, Math.floor(x1)), to = Math.min(W, Math.ceil(x2));
    for (const high of [6, 11.5]) {
      let run = from, last = null;
      for (let x = from; x <= to; x++) {
        let line = null;
        const t = clamp((x - x1) / (x2 - x1 || 1), 0, 1), i = x < to ? i1 + (i2 - i1) * t : 0, up = (u1 + (u2 - u1) * t) * LENS, inv = i * LENS;
        if (x < to && !covered(x, i, horizon + eye * inv - up)) {
          line = [Math.round(horizon + (eye - high) * inv - up), Math.max(1, Math.round(2.6 * inv))];
        }
        if (last && (!line || line[0] !== last[0] || line[1] !== last[1])) {
          const [y, h] = last;
          if (h > 1) { pen.fillStyle = track.rails[0]; pen.fillRect(run, y - 1, x - run, h + 2); }
          pen.fillStyle = track.rails[1]; pen.fillRect(run, y, x - run, h);
          if (h > 3) { pen.fillStyle = track.rails[2]; pen.fillRect(run, y + h - 1, x - run, 1); }
          run = x;
        }
        last = line;
      }
    }
    const inv = LENS / pz, x = Math.round(half + px * inv), top = Math.round(horizon + (eye - pu - 15) * inv), foot = Math.round(horizon + (eye - pu) * inv), w = Math.max(1, Math.round(3 * inv));
    if (pz < near || covered(x, 1 / pz, foot)) return;
    if (w > 1) { pen.fillStyle = track.rails[0]; pen.fillRect(x - 1, top - 1, w + 2, foot - top + 1); }
    pen.fillStyle = track.rails[1]; pen.fillRect(x, top, w, foot - top);
    if (w > 2) { pen.fillStyle = track.rails[2]; pen.fillRect(x + w - 1, top, 1, foot - top); }
  };
  // The banner over the finish line, painted flat once, then hung in place column by column
  const banner = (() => {
    const [art, brush] = newCanvas(268, 30);
    for (let y = 0; y < 30; y += 6) for (let x = 0; x < 268; x += 6) { brush.fillStyle = (x + y) / 6 % 2 ? '#f8f0e8' : '#282430'; brush.fillRect(x, y, 6, 6); }
    brush.fillStyle = '#180c1c'; brush.fillRect(76, 0, 116, 30); brush.fillStyle = '#d83028'; brush.fillRect(78, 1, 112, 28);
    const word = lettering('FINISH', '#f8f0e8', 2);
    brush.drawImage(word, 134 - Math.round(word.width / 2) - 1, 8);
    brush.fillStyle = '#180c1c'; brush.fillRect(0, 0, 268, 1); brush.fillRect(0, 29, 268, 1);
    return art;
  })();
  const drawGate = ([[ax, az], [bx, bz]]) => {
    const near = 14, half = W / 2, post = (x, z) => {
      if (z < near) return;
      const inv = LENS / z, sx = Math.round(half + x * inv), top = Math.round(horizon + (eye - 62) * inv), foot = Math.round(horizon + eye * inv), w = Math.max(1, Math.round(3.4 * inv)), band = Math.max(1, Math.round(6 * inv));
      if (covered(sx, 1 / z, foot)) return;
      pen.fillStyle = '#180c1c'; pen.fillRect(sx - (w >> 1) - 1, top - 1, w + 2, foot - top + 2);
      for (let y = top, k = 0; y < foot; y += band, k++) { pen.fillStyle = k % 2 ? '#f8f0e8' : '#d83028'; pen.fillRect(sx - (w >> 1), y, w, Math.min(band, foot - y)); }
    };
    let u1 = 0, u2 = banner.width, x1 = ax, z1 = az, x2 = bx, z2 = bz;
    post(ax, az); post(bx, bz);
    if (z1 < near) { const t = (near - z1) / (z2 - z1); x1 += (x2 - x1) * t; u1 += (u2 - u1) * t; z1 = near; }
    if (z2 < near) { const t = (near - z2) / (z1 - z2); x2 += (x1 - x2) * t; u2 += (u1 - u2) * t; z2 = near; }
    let a = { x: half + x1 * LENS / z1, i: 1 / z1, u: u1 }, b = { x: half + x2 * LENS / z2, i: 1 / z2, u: u2 };
    if (a.x > b.x) { [a, b] = [b, a]; a.u = banner.width - a.u; b.u = banner.width - b.u; } // from behind, the words still read the right way
    for (let x = Math.max(0, Math.ceil(a.x)); x < Math.min(W, b.x); x++) {
      const t = (x - a.x) / (b.x - a.x || 1), i = a.i + (b.i - a.i) * t, u = (a.u * a.i + (b.u * b.i - a.u * a.i) * t) / i;
      if (covered(x, i, horizon + eye * i * LENS)) continue;
      const top = Math.round(horizon + (eye - 62) * i * LENS), foot = Math.round(horizon + (eye - 47) * i * LENS);
      pen.drawImage(banner, clamp(Math.floor(u), 0, banner.width - 1), 0, 1, banner.height, x, top, 1, Math.max(1, foot - top));
    }
  };
  // Fire from the back of a boosting kart
  const drawFlames = (x, y, zoom, strong) => {
    const beat = Math.floor(performance.now() / 45);
    for (const m of [-1, 1]) for (const [color, size] of [['#e04818', 1], ['#f89820', 0.72], ['#f8e860', 0.46], ['#f8f8f8', 0.22]]) {
      const r = (6 + ((beat * 7 + (m > 0 ? 3 : 0)) % 4)) * size * zoom * strong, tail = r * (1.7 + ((beat * 5 + m) % 3) * 0.35);
      pen.fillStyle = color;
      for (let j = Math.round(-tail); j <= Math.round(r); j++) { // round below, licking up to a point
        const w = Math.round(j < 0 ? r * (1 + j / tail) : Math.sqrt(Math.max(0, r * r - j * j)));
        if (w) pen.fillRect(Math.round(x + m * 9 * zoom + (j < 0 ? m * j * -0.35 : 0)) - w, Math.round(y - 11 * zoom) + j, w * 2, 1);
      }
    }
  };
  // Streaks rushing in from the edges of the screen
  const drawStreaks = (strong, soft) => { // soft: a few grey ones, for the tunnel's belts
    const random = randomFrom(Math.floor(performance.now() / 50));
    for (let n = 0; n < (soft ? 13 : 26); n++) {
      const a = random() * TAU, cos = Math.cos(a), sin = Math.sin(a), rim = Math.min(W / 2 / Math.abs(cos || 1e-6), H / 2 / Math.abs(sin || 1e-6));
      const from = rim * (1 - (0.1 + random() * 0.22) * strong), thick = random() < 0.4 ? 2 : 1;
      pen.fillStyle = soft ? (n % 3 ? '#8c90a0' : '#b8bcc8') : n % 3 ? '#f8f8f8' : '#f8e860';
      for (let d = from; d < rim + 4; d++) pen.fillRect(Math.round(W / 2 + cos * d), Math.round(H / 2 + sin * d), thick, thick);
    }
  };
  const drawFace = (k, x, y) => {
    const s = SPRITES[`${k.cow}-face`].sizes[0], [sx, sy] = s.at[0];
    pen.drawImage(sheet, sx, sy, s.w, s.h, Math.round(x - s.w / 2), Math.round(y - s.h / 2), s.w, s.h);
  };
  const drawMap = () => {
    const left = W - MAP - 16, top = 34;
    pen.drawImage(mapArt, left - 4, top - 4);
    if (track.short && storm.door) track.short.path.forEach((p, k) => { if (k % 6 < 3) { const [x, y] = onMap(p); pen.fillStyle = '#58d8f8'; pen.fillRect(Math.round(left + x) - 1, Math.round(top + y) - 1, 2, 2); } }); // the shortcut
    for (const k of [...order].reverse()) if (k !== you) { const [x, y] = onMap(k); drawFace(k, left + x, top + y); }
    if (ghost && haunt()) { const [x, y] = onMap(ghost.kart); pen.globalAlpha = 0.55; drawFace(ghost.kart, left + x, top + y); pen.globalAlpha = 1; }
    // Yours goes on top, in a yellow ring
    const [mx, my] = onMap(you), x = Math.round(left + mx), y = Math.round(top + my);
    for (const [color, r] of [['#180c1c', 9], ['#f8d838', 8]]) { pen.fillStyle = color; for (let j = -r; j <= r; j++) { const w = Math.round(Math.sqrt(r * r - j * j)); pen.fillRect(x - w, y + j, w * 2, 1); } }
    drawFace(you, x, y);
  };
  // The drone's target, flat on the road: it shrinks onto whoever it's after, then turns red
  const drawTarget = (f, see) => {
    const t = clamp((f.age - f.coming) / AIMING, 0, 1), on = locked(f), r = 44 - 26 * t, turn = calm ? 0 : f.age * 1.6, colors = on ? [Math.floor(f.age * 14) % 2 ? '#f8f8f8' : '#f83020'] : ['#f86048'];
    const dot = (a, d, color, size) => { const px = f.x + Math.cos(a) * d, py = f.y + Math.sin(a) * d, [side, far] = see(px, py); if (far < 12) return; const near = LENS / far, eye = eyeOver(px, py, far, side, f.z), z = Math.max(1, Math.round(size * near)); pen.fillStyle = color; pen.fillRect(Math.round(W / 2 + side * near - z / 2), Math.round(horizon + eye * near - z / 2), z, Math.max(1, Math.round(z * 0.6))); };
    for (const [color, size] of [['#180c1c', 2.6], [colors[0], 1.4]]) {
      for (let a = 0; a < TAU; a += 0.7 / r) dot(a, r, color, size);
      for (let m = 0; m < 4; m++) for (let d = r * 0.55; d < r * 1.35; d += 0.7) dot(turn + m * TAU / 4, d, color, size);
    }
  };
  // A cowbell's rings, spreading over the ground
  const drawClang = (c, see) => {
    for (let n = 0; n < SWINGS; n++) for (const [behind, color, size] of [[0, '#180c1c', 4], [0, '#f8f8f8', 2.4], [16, '#f8d838', 2.4], [32, '#f8b020', 1.8]]) { // one set for each clang
      const age = c.age - n * SWING, r = CLANG * Math.min(1.15, age / CLANG_TIME) - behind;
      if (r < 6 || age > 0.42) continue;
      pen.fillStyle = color;
      for (let a = 0; a < TAU; a += 1.6 / r) {
        const px = c.x + Math.cos(a) * r, py = c.y + Math.sin(a) * r, [side, far] = see(px, py);
        if (far < 14) continue;
        const near = LENS / far, eye = eyeOver(px, py, far, side, c.z), z = Math.max(1, Math.round(size * near));
        pen.fillRect(Math.round(W / 2 + side * near - z / 2), Math.round(horizon + eye * near - z / 2), z, Math.max(1, Math.round(z * 0.6)));
      }
    }
  };
  // What it's like in a gas cloud: everything turns green, and puffs drift past your eyes
  const drawHaze = () => {
    const much = Math.min(1, you.gassed * 1.2), time = calm ? 0 : clock, big = Math.max(W, H) / 200;
    pen.globalAlpha = 0.34 * much; pen.fillStyle = '#88b030'; pen.fillRect(0, 0, W, H);
    pen.globalAlpha = 0.5 * much;
    for (let n = 0; n < 11; n++) drawSprite('puff', n % 3, W * ((((n * 0.37 + time * (0.14 + n % 3 * 0.06)) % 1.3) + 1.3) % 1.3 - 0.15), H * (0.42 + 0.62 * ((n * 0.29) % 1)) + Math.sin(time * 1.5 + n) * 5, big * (1 + n % 3 * 0.25));
    pen.globalAlpha = 1;
  };
  // Something's after you: a blinking picture of it under what you're holding
  const drawWarning = () => {
    const f = flying.find((f) => f.target === you && !f.done && ((f.kind === 'drone' && f.age < f.coming) || (f.kind === 'bull' && Math.hypot(f.x - you.x, f.y - you.y) < 900)));
    if (!f || Math.floor(clock * 6) % 2) return;
    const x = Math.round(W / 2), y = 53;
    pen.fillStyle = '#180c1c'; pen.fillRect(x - 15, y - 14, 30, 28); pen.fillStyle = '#d83028'; pen.fillRect(x - 14, y - 13, 28, 26); pen.fillStyle = '#f0e8e0'; pen.fillRect(x - 12, y - 11, 24, 22);
    drawIcon(f.kind, x, y); write('!', x + 21, y - 4, { color: '#f86048' }); write('!', x - 21, y - 4, { color: '#f86048' });
  };
  const PLACES = ['1ST', '2ND', '3RD', '4TH', '5TH', '6TH', '7TH', '8TH', '9TH', '10TH'], MEDALS = ['#f8d838', '#d0d8e8', '#e89850'];
  const drawIcon = (item, x, y) => {
    const s = SPRITES[`item-${item}`].sizes[0], [sx, sy] = s.at[0];
    pen.drawImage(sheet, sx, sy, s.w, s.h, Math.round(x - s.w / 2), Math.round(y - s.h / 2), s.w, s.h);
  };
  // Light sliding across the golden bell every so often
  const shiny = document.createElement('canvas');
  const drawShine = (x, y) => {
    const s = SPRITES['item-bell'].sizes[0], [sx, sy] = s.at[0], at = clock * 40 % 90 - 12;
    if (calm || at > s.w + 14) return;
    shiny.width = s.w; shiny.height = s.h;
    const on = shiny.getContext('2d');
    on.drawImage(sheet, sx, sy, s.w, s.h, 0, 0, s.w, s.h);
    on.globalCompositeOperation = 'source-in';
    on.fillStyle = 'rgb(255 252 220 / 0.75)';
    on.beginPath(); for (let row = 0; row < s.h; row++) on.rect(Math.round(at - row * 0.5 + 6), row, 4, 1); on.fill();
    pen.drawImage(shiny, Math.round(x - s.w / 2), Math.round(y - s.h / 2));
  };
  const slotPicture = () => (['patties', 'sauces'].includes(you.item) && you.left < 3 ? (you.left > 1 ? `${you.item}2` : PLAINER[you.item]) : you.item); // three of something, then two, then one
  // A few small flames behind the extra hot sauce, inside the item box: [middle, half its width, height, its own rhythm]
  const FLAMES = [[3, 3, 10, 0], [7, 2.5, 6, 2], [17, 2.5, 7, 4], [21, 3, 11, 1]];
  const drawFlicker = (left, foot) => {
    const time = calm ? 0 : Math.floor(clock * 8);
    for (const [color, share] of [['#d83018', 1], ['#f88820', 0.6]]) {
      pen.fillStyle = color;
      for (const [middle, half, tall, beat] of FLAMES) {
        const h = Math.round((tall + 1.6 * Math.sin(time * 0.8 + beat * 1.7)) * share);
        for (let up = 0; up < h; up++) { // a row at a time: narrower going up, the tip swaying
          const r = half * share * (1 - (up / h) ** 1.6), sway = up / h * 1.3 * Math.sin(time * 0.55 + beat), from = Math.max(0, Math.round(middle + sway - r)), to = Math.min(24, Math.round(middle + sway + r));
          pen.fillRect(left + from, foot - up - 1, Math.max(1, to - from), 1);
        }
      }
    }
  };
  const drawSlot = () => { // what you're holding, top middle. It flickers through the items while choosing
    const x = Math.round(W / 2) - 15, y = 6, item = you.roll > 0 ? ITEM_NAMES[Math.floor(you.roll * 14) % ITEM_NAMES.length] : you.item;
    pen.fillStyle = '#180c1c'; pen.fillRect(x + 1, y, 28, 30); pen.fillRect(x, y + 1, 30, 28);
    pen.fillStyle = you.item ? '#f8d838' : '#f0e8e0'; pen.fillRect(x + 1, y + 1, 28, 28);
    pen.fillStyle = '#5888c8'; pen.fillRect(x + 3, y + 3, 24, 24);
    if (item === 'goldsauce' && you.roll <= 0) drawFlicker(x + 3, y + 27);
    if (item) drawIcon(you.roll > 0 ? item : slotPicture(), x + 15, y + 15);
    if (item === 'bell' && you.roll <= 0) drawShine(x + 15, y + 15);
    if (you.golden > 0) { const w = Math.ceil(24 * you.golden / GOLD_TIME); pen.fillStyle = '#180c1c'; pen.fillRect(x + 3, y + 23, 24, 4); pen.fillStyle = you.golden < 2 && Math.floor(you.golden * 8) % 2 ? '#f8f8f8' : '#f8b020'; pen.fillRect(x + 3, y + 24, w, 3); } // running out
  };
  const PUDDLE = [['#a8b8d0', 1], ['#f8f8f8', 0.88]];
  const drawSpill = (s, far, side, layers = PUDDLE) => { // milk on the ground, row by row like the ground itself
    const grow = Math.min(1, 0.3 + s.age * 4), r = s.r * grow * Math.max(1, layers[0][1]);
    const from = Math.max(horizon + 1, Math.floor(horizon + eye * LENS / (far + r))), to = Math.min(H + TILT, Math.ceil(horizon + eye * LENS / Math.max(8, far - r)));
    for (const [color, share] of layers) {
      const part = share / Math.max(1, layers[0][1]);
      pen.fillStyle = color;
      for (let y = from; y < to; y++) {
        const z = eye * LENS / (y + 0.5 - horizon), d = (z - far) / (r * part);
        if (Math.abs(d) >= 1) continue;
        const w = Math.sqrt(1 - d * d) * r * part * (1 + 0.16 * Math.sin(d * 7 + s.seed)), scale2 = LENS / z;
        const x1 = Math.round(W / 2 + (side - w) * scale2), x2 = Math.round(W / 2 + (side + w * (1 + 0.12 * Math.cos(d * 9 + s.seed))) * scale2);
        pen.fillRect(x1, y, Math.max(1, x2 - x1), 1);
      }
    }
  };
  // Something falling through a hole in the road: from now on only what's above the hole, or can
  // be seen through it, is drawn (until pen.restore)
  const intoPit = (c, see) => {
    const spots = [];
    for (let k = 0; k < 28; k++) { const a = k / 28 * TAU, r = jagged(c, a), [side, far] = see(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r), z = Math.max(far, 6); spots.push([W / 2 + side * LENS / z, horizon + eye * LENS / z]); }
    const xs = spots.map((p) => p[0]), ends = [Math.min(...xs), Math.max(...xs)].map((x) => spots[xs.indexOf(x)]);
    pen.save(); pen.beginPath();
    spots.forEach(([x, y], k) => (k ? pen.lineTo(x, y) : pen.moveTo(x, y))); pen.closePath();
    const above = [ends[0], [-99, -TILT], [W + 99, -TILT], ends[1]], way = (list) => Math.sign(list.reduce((sum, [x, y], k) => { const [x2, y2] = list[(k + 1) % list.length]; return sum + x * y2 - x2 * y; }, 0));
    if (way(above) !== way(spots)) above.reverse(); // (going around the same way, the two add up)
    above.forEach(([x, y], k) => (k ? pen.lineTo(x, y) : pen.moveTo(x, y))); pen.closePath();
    pen.clip();
    return true;
  };
  const drawLasso = (f, x, y, near, by) => { // a spinning loop, and the rope back to whoever threw it
    const [side, far] = by, loop = Math.max(2, 9 * near), cy = y - 16 * near;
    const dots = (color, size) => {
      pen.fillStyle = color;
      if (far > 16) {
        const x0 = W / 2 + side * LENS / far, y0 = horizon + (eye - 16) * LENS / far, n = Math.min(400, Math.ceil(Math.max(Math.abs(x - x0), Math.abs(cy - y0))));
        for (let k = 0; k <= n; k++) pen.fillRect(Math.round(x0 + (x - x0) * k / n - size / 2), Math.round(y0 + (cy - y0) * k / n + Math.sin(k / n * Math.PI) * 5 - size / 2), size, size);
      }
      for (let a = 0; a < TAU; a += 0.5 / loop) pen.fillRect(Math.round(x + Math.cos(a) * loop - size / 2), Math.round(cy + Math.sin(a) * loop * 0.4 + Math.cos(a + f.age * 18) * loop * 0.12 - size / 2), size, size);
    };
    dots('#180c1c', 4); dots('#e6bc50', 2);
  };
  // The same kart picture, tinted gold for the cowbell
  const [goldArt, goldPen] = newCanvas(CELL.w, CELL.h);
  const drawGolden = (cow, kart, frame, x, y, zoom, lift) => {
    const image = pairing(cow, kart);
    if (!image) return;
    goldPen.globalCompositeOperation = 'source-over';
    goldPen.clearRect(0, 0, CELL.w, CELL.h);
    goldPen.drawImage(image, (frame % 8) * CELL.w, (frame >> 3) * CELL.h, CELL.w, CELL.h, 0, 0, CELL.w, CELL.h);
    goldPen.globalCompositeOperation = 'source-atop';
    goldPen.fillStyle = ['rgb(255 216 40 / 0.6)', 'rgb(255 250 200 / 0.6)', 'rgb(255 160 30 / 0.5)', 'rgb(255 216 40 / 0.35)'][calm ? 0 : Math.floor(performance.now() / 70) % 4];
    goldPen.fillRect(0, 0, CELL.w, CELL.h);
    pen.drawImage(goldArt, Math.round(x - CELL.w * zoom / 2), Math.round(y - (CELL.h - CELL.base) * zoom - lift), Math.max(1, Math.round(CELL.w * zoom)), Math.max(1, Math.round(CELL.h * zoom)));
  };
  const drawPlace = () => {
    const place = order.indexOf(you), color = MEDALS[place] || '#f8f8f8', number = lettering(PLACES[place][0], color, 5);
    pen.drawImage(number, 6, 7);
    pen.drawImage(lettering(PLACES[place].slice(1), color, 2), 36, 8);
    pen.drawImage(lettering(whichLap(), '#f8f8f8', 1), 36, 30);
  };
  const timeText = (t) => { const all = cents(t); return `${Math.floor(all / 6000)}:${(all % 6000 / 100).toFixed(2).padStart(5, '0')}`; }; // minutes, seconds and hundredths
  // Numbers that change all the time, letter by letter (whole words are kept for next time, which would add up)
  const figures = (text, x, y, color, size) => [...text].forEach((ch, k) => pen.drawImage(lettering(ch, color, size), x + k * 6 * size, y));
  const drawClock = () => { // time trials: your time, laps, and the time to beat
    figures(timeText(you.done || (mode === 'ready' || (mode === 'paused' && resumeTo === 'ready') ? 0 : raceTime)), 6, 6, '#f8f8f8', 2);
    pen.drawImage(lettering(whichLap(), '#f8f8f8', 1), 6, 27);
    const best = ghost?.row || bestTimes(track.id)[0];
    if (best) pen.drawImage(lettering(`${ghost ? 'GHOST' : 'BEST'} ${timeText(best.time)}`, '#f8d838', 1), 6, 38);
    you.laps.forEach((t, k) => pen.drawImage(lettering(`${k + 1} ${timeText((cents(t) - cents(you.laps[k - 1] || 0)) / 100)}`, '#d0d8e8', 1), 6, (best ? 51 : 40) + k * 10));
  };
  const drawRecord = () => { // after a time trial
    pen.fillStyle = 'rgb(24 12 28 / 0.6)'; pen.fillRect(0, 0, W, H);
    const { row, place, ghost: rival, world: global } = record, high = tall(), middle = W / 2, best = place === 0, color = best ? '#f8d838' : '#f8f8f8';
    write(best ? 'NEW RECORD!' : place > 0 ? `${PLACES[place]} BEST` : 'FINISH!', middle, high ? 26 : 7, { size: 2, color });
    write(timeText(row.time), middle, high ? 54 : 29, { size: 3, color });
    if (row.laps.length > 5) [row.laps.slice(0, 4), row.laps.slice(4)].forEach((some, n) => write(some.map(lapText).join(' '), middle, (high ? 86 : 54) + n * 10, { color: '#d0d8e8' }));
    else write(row.laps.length > 3 ? row.laps.map(lapText).join(' ') : row.laps.map((t) => timeText(t)).join('  '), middle, high ? 90 : 59, { color: '#d0d8e8' });
    const wide = Math.min(W - 16, 200), left = Math.round((W - wide) / 2), top = high ? 128 : 88, step = high ? 25 : Math.min(19, Math.floor((H - top - 33) / 5));
    if (global && (!rival || clock % 4 < 2)) write(global > 1 ? `${PLACES[global - 1]} IN THE WORLD!` : 'WORLD RECORD!', middle, top - 14, { color: '#70d048' });
    else if (rival) { const by = rival.time - row.time; write(by > 0 ? `YOU BEAT THE GHOST BY ${by.toFixed(2)}` : by < 0 ? `THE GHOST WON BY ${(-by).toFixed(2)}` : 'A TIE WITH THE GHOST!', middle, top - 14, { color: by > 0 ? '#70d048' : '#f8f8f8' }); }
    else write('BEST TIMES', middle, top - 14, { color: '#f8d838' });
    const list = bestTimes(track.id), shown = place > 4 ? [0, 1, 2, 3, place] : [0, 1, 2, 3, 4].slice(0, list.length); // the top 5, or the top 4 and yours
    shown.forEach((n, at) => {
      const r = list[n], y = top + at * step, mine = r === row, line = y + Math.round(step / 2) - 5;
      if (mine) { pen.fillStyle = '#f8d838'; pen.fillRect(left, y, wide, step - 1); }
      pen.drawImage(lettering(String(n + 1), mine ? PLAIN : MEDALS[n] || '#f8f8f8', 1), left + (n > 8 ? 2 : 5), line);
      drawFace(r, left + 28, y + step / 2 - 1);
      pen.drawImage(lettering(KARTS.find((k) => k.file === r.kart)?.name || '', mine ? PLAIN : '#f8f8f8', 1), left + 44, line);
      const time = lettering(timeText(r.time), mine ? PLAIN : '#f8f8f8', 1);
      pen.drawImage(time, left + wide - time.width - 4, line);
    });
  };
  const drawWatched = () => { // after a replay: whose it was
    pen.fillStyle = 'rgb(24 12 28 / 0.6)'; pen.fillRect(0, 0, W, H);
    const { row } = replay, y = Math.round(H * 0.5) - 76;
    write(you.name, W / 2, y, { size: 2, color: '#f8d838' });
    write(timeText(row.time), W / 2, y + 22, { size: 3 });
    (row.laps.length > 5 ? [row.laps.slice(0, 4), row.laps.slice(4)] : [row.laps]).forEach((some, n) => write(some.map(lapText).join('  '), W / 2, y + 51 + n * 10, { color: '#d0d8e8' }));
  };
  const drawResults = () => {
    pen.fillStyle = 'rgb(24 12 28 / 0.6)'; pen.fillRect(0, 0, W, H);
    const place = order.indexOf(you), row = tall() ? 25 : Math.min(19, Math.floor((H - 66) / 8)), wide = Math.min(W - 16, 200), left = Math.round((W - wide) / 2), top = tall() ? 64 : 31;
    write(place ? `${PLACES[place]} PLACE` : 'YOU WIN!', W / 2, tall() ? 24 : 7, { size: tall() ? 3 : 2, color: MEDALS[place] || '#f8f8f8' });
    order.forEach((k, n) => {
      const y = top + n * row, mine = k === you, color = mine ? PLAIN : '#f8f8f8', line = y + Math.round(row / 2) - 5;
      if (mine) { pen.fillStyle = '#f8d838'; pen.fillRect(left, y, wide, row - 1); }
      pen.drawImage(lettering(String(n + 1), mine ? PLAIN : MEDALS[n] || '#f8f8f8', 1), left + 5, line);
      drawFace(k, left + 28, y + row / 2 - 1);
      pen.drawImage(lettering(k.name, color, 1), left + 44, line);
      const time = lettering(k.done ? timeText(k.done) : '-:--.--', color, 1);
      pen.drawImage(time, left + wide - time.width - 4, line);
    });
  };
  const write = (text, x, y, { color = '#f8f8f8', size = 1 } = {}) => {
    const art = lettering(text, color, size);
    pen.drawImage(art, Math.round(x - art.width / 2), Math.round(y));
  };
  // The version, in the main menu's corner: V1.0. and then the number at the top of this file, so
  // it goes up with every change. Its letters are 3 pixels wide, smaller than the rest: five rows each, 3 bits a row
  const TINY = { V: '55552', '.': '00002', 0: '75557', 1: '26227', 2: '71747', 3: '71717', 4: '55711', 5: '74717', 6: '74757', 7: '71122', 8: '75757', 9: '75717' };
  const drawVersion = () => {
    const words = `V1.0.${VERSION.replace(/\D/g, '')}`, dots = [];
    let x = W - 5;
    for (const c of [...words].reverse()) { x -= c === '.' ? 2 : 4; [...TINY[c]].forEach((row, j) => { for (let i = 0; i < 3; i++) if (row & (4 >> i)) dots.push([x + i - (c === '.' ? 1 : 0), H - 9 + j]); }); }
    pen.fillStyle = '#180c1c'; for (const [i, j] of dots) pen.fillRect(i - 1, j - 1, 3, 3);
    pen.fillStyle = '#f8f8f8'; for (const [i, j] of dots) pen.fillRect(i, j, 1, 1);
  };
  const drawSwitch = (b) => { // a setting: its name, and a switch
    box(b, b.on);
    const x = b.x + b.w - 34, y = Math.round(b.y + b.h / 2) - 8, name = b.label;
    pen.drawImage(lettering(name, PLAIN, 1), b.x + 9, y + 3);
    pen.fillStyle = '#180c1c'; pen.fillRect(x + 1, y, 24, 14); pen.fillRect(x, y + 1, 26, 12);
    pen.fillStyle = b.value ? '#48a838' : '#988c9c'; pen.fillRect(x + 1, y + 1, 24, 12);
    pen.fillStyle = '#180c1c'; pen.fillRect(x + (b.value ? 13 : 0), y, 13, 14);
    pen.fillStyle = '#fffaf4'; pen.fillRect(x + (b.value ? 14 : 1), y + 1, 11, 12);
    const word = lettering(b.value ? 'ON' : 'OFF', PLAIN, 1);
    pen.drawImage(word, x - word.width - 5, y + 3);
  };
  const drawRule = (b) => { // a quick race's rule: its name, and what it's set to between two arrows
    const high = tall(), middle = b.y + (b.h - 1) / 2, [less, more] = b.arrows, x = (less.x + less.w + more.x) / 2;
    box(b, b.on);
    pen.drawImage(lettering(b.label, PLAIN, 2), b.x + (high ? 8 : 12), Math.round(middle - 8));
    write(b.says, x, Math.round(middle - 8), { size: 2, color: RED });
    for (const a of b.arrows) {
      const cx = Math.round(a.x + a.w / 2), cy = Math.round(middle);
      if (a.on) box(a, true);
      pen.fillStyle = PLAIN;
      for (let j = 0; j < 8; j++) pen.fillRect(cx + (a.way > 0 ? j - 4 : 3 - j), cy - 7 + j, 1, 15 - j * 2);
    }
  };
  const drawTile = (b) => { // an item to have in the race, or not
    const lines = ITEM_WORDS[b.item].split('/'), all = 26 + 2 + 18, y = Math.round(b.y + (b.h - all) / 2);
    box(b, b.on, b.picked);
    if (!b.picked && !b.on) { pen.fillStyle = 'rgb(48 24 40 / 0.45)'; pen.fillRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2); }
    if (!b.picked) pen.globalAlpha = 0.35;
    drawIcon(b.item, b.x + b.w / 2, y + 13);
    lines.forEach((line, k) => write(line, b.x + b.w / 2, y + 28 + (k + (2 - lines.length) / 2) * 9, { color: PLAIN }));
    pen.globalAlpha = 1;
  };
  const drawButton = (b) => {
    if (b.tab) { box(b, b.on, b.tab === board); if (b.tab !== board && !b.on) { pen.fillStyle = 'rgb(48 24 40 / 0.4)'; pen.fillRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2); } return write(b.label, b.x + b.w / 2, b.y + 3, { color: PLAIN }); }
    if (b.arrow) return; // (drawn with the button it's on)
    if (b.arrows) return drawRule(b);
    if (b.item) return drawTile(b);
    if ('value' in b) return drawSwitch(b);
    if (b.off) pen.globalAlpha = 0.45;
    const down = b.on || (replay && mode === 'race' && replay.held & HELD[b.id]) || (b.id !== 'pause' && !b.off && [...fingers.values()].some((at) => under(...at, 6)?.id === b.id));
    pen.fillStyle = '#180c1c';
    pen.fillRect(b.x + 1, b.y, b.w - 2, b.h); pen.fillRect(b.x, b.y + 1, b.w, b.h - 2);
    pen.fillStyle = down ? '#f8d838' : '#f0e8e0'; pen.fillRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
    pen.fillStyle = down ? '#c89018' : '#b0a4b0'; pen.fillRect(b.x + 1, b.y + b.h - 4, b.w - 2, 3);
    pen.fillStyle = '#d83028';
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2 - 1;
    if (b.id === 'pause' && !online) { pen.fillRect(cx - 4, cy - 4, 3, 8); pen.fillRect(cx + 1, cy - 4, 3, 8); }
    else if (b.id === 'item') { if (you.item && you.roll <= 0) drawIcon(slotPicture(), cx, cy); else write('ITEM', cx, cy - 4, { color: PLAIN }); }
    else if (b.id === 'left' || b.id === 'right') { const m = b.id === 'left' ? -1 : 1; for (let j = 0; j < 12; j++) pen.fillRect(cx + (m > 0 ? j - 6 : 5 - j), cy - 11 + j, 1, 22 - j * 2); }
    else { const lines = b.label === '/' ? ['/'] : b.label.split('/'); lines.forEach((line, k) => write(line, cx, cy - 4 * (b.size || 1) + (k - (lines.length - 1) / 2) * 11, { color: PLAIN, size: b.size || 1 })); }
    pen.globalAlpha = 1;
  };

  // ---- The select screens ----
  // A picnic tablecloth slides by behind them
  const [cloth, clothPen] = newCanvas(32, 32);
  for (const [color, x, y, w, h] of [['#a82430', 0, 0, 32, 32], ['#c85050', 16, 0, 16, 16], ['#c85050', 0, 16, 16, 16], ['#e09890', 16, 16, 16, 16]]) { clothPen.fillStyle = color; clothPen.fillRect(x, y, w, h); }
  const box = (b, on, picked = false) => { // (picked: with a red frame)
    pen.fillStyle = '#180c1c';
    pen.fillRect(b.x + 1, b.y, b.w - 2, b.h); pen.fillRect(b.x, b.y + 1, b.w, b.h - 2);
    pen.fillStyle = on ? '#f8d838' : '#f0e8e0'; pen.fillRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
    pen.fillStyle = on ? '#fff0a0' : '#fffaf4'; pen.fillRect(b.x + 1, b.y + 1, b.w - 2, 1);
    pen.fillStyle = on ? '#c89018' : '#b0a4b0'; pen.fillRect(b.x + 1, b.y + b.h - 3, b.w - 2, 2);
    if (picked) { pen.fillStyle = '#d83028'; for (const [x, y, w, h] of [[1, 1, b.w - 2, 2], [1, b.h - 3, b.w - 2, 2], [1, 1, 2, b.h - 2], [b.w - 3, 1, 2, b.h - 2]]) pen.fillRect(b.x + x, b.y + y, w, h); }
  };
  const LABELS = ['SPEED', 'ACCELERATION', 'HANDLING'];
  const drawStats = (stats, x, y) => stats.forEach((v, k) => { // three rows of nine little blocks
    const label = lettering(LABELS[k], '#f8f8f8', 1);
    pen.drawImage(label, x, y + k * 11 - 1);
    for (let n = 0; n < 9; n++) {
      pen.fillStyle = '#180c1c'; pen.fillRect(x + 76 + n * 6, y + k * 11, 6, 8);
      pen.fillStyle = n < 5 + v ? ['#f86048', '#f8d838', '#70d048'][k] : '#604050'; pen.fillRect(x + 77 + n * 6, y + k * 11 + 1, 4, 6);
    }
  });
  const STATS_WIDTH = 130;
  const spreadCloth = () => {
    const slide = calm ? 0 : Math.floor(performance.now() / 90) % 32;
    for (let y = slide - 32; y < H; y += 32) for (let x = slide - 32; x < W; x += 32) pen.drawImage(cloth, x, y);
  };
  const METALS = ['gold', 'silver', 'bronze'];
  const drawStandings = () => { // the grand prix so far
    spreadCloth();
    const row = tall() ? 27 : Math.min(20, Math.floor((H - 62) / 8)), wide = Math.min(W - 16, 220), left = Math.round((W - wide) / 2), top = tall() ? 62 : 29, last = cup.race === cup.tracks.length - 1;
    write(last ? 'FINAL STANDINGS' : tall() ? cup.name : `${cup.name} - ${cup.race + 1}/${cup.tracks.length}`, W / 2, tall() ? 16 : 7, { size: 2, color: '#f8d838' });
    if (tall()) write(last ? cup.name : `RACE ${cup.race + 1} OF ${cup.tracks.length}`, W / 2, 40);
    cup.table.forEach((k, n) => {
      const y = top + n * row, mine = k === you, color = mine ? PLAIN : '#f8f8f8', line = y + Math.round(row / 2) - 5, won = cup.won[k.cow], counted = clamp(Math.floor((clock - 0.7) * 12), 0, won); // the points tick up
      pen.fillStyle = mine ? '#f8d838' : 'rgb(24 12 28 / 0.62)'; pen.fillRect(left, y, wide, row - 1);
      pen.drawImage(lettering(String(n + 1), mine ? PLAIN : MEDALS[n] || '#f8f8f8', 1), left + 5, line);
      drawFace(k, left + 28, y + row / 2 - 1);
      pen.drawImage(lettering(k.name, color, 1), left + 44, line);
      if (counted < won) pen.drawImage(lettering(`+${won - counted}`, mine ? RED : '#70d048', 1), left + wide - 58, line);
      const total = lettering(String(cup.points[k.cow] - won + counted), color, 1);
      pen.drawImage(total, left + wide - total.width - 6, line);
    });
  };
  // The special trophy has three gold stars under it
  const STAR = ['...#...', '...#...', '#######', '.#####.', '..###..', '.##.##.', '.#...#.'];
  const drawStars = (x, y, size) => { // x = the middle, y = the top
    for (const edge of [1, 0]) for (const m of [-1, 0, 1]) STAR.forEach((row, j) => [...row].forEach((c, i) => {
      if (c === '.') return;
      pen.fillStyle = edge ? '#180c1c' : j < 3 ? '#f8e070' : '#f0b020';
      pen.fillRect(Math.round(x) + (m * 9 + i - 3) * size - edge, Math.round(y) + j * size - edge, size + edge * 2, size + edge * 2);
    }));
  };
  // Where a trophy will go once it's won
  const [shapeArt, shapePen] = newCanvas(24, 25);
  const drawCupSpot = (s, on, speed) => { // on the right of a cup's button: your best trophy so far in this cup at this speed, or its outline
    const at = trophyFor(s.pick, speed), won = saved.cups[at], special = saved.perfect[at], name = special ? 'trophy-star' : `trophy-${METALS[won ?? 0]}`, x = s.x + s.w - 24, foot = spriteFoot(name, 0, s, 0.5);
    if (special) { drawSprite(name, 0, x, foot - 4, 0.5); drawStars(x, foot - 2, 1); return; }
    if (won !== undefined) { drawSprite(name, 0, x, foot, 0.5); return; }
    const { w, h, base, at: [[sx, sy]] } = SPRITES[name].sizes[1];
    shapePen.globalCompositeOperation = 'source-over'; shapePen.clearRect(0, 0, w, h); shapePen.drawImage(sheet, sx, sy, w, h, 0, 0, w, h);
    shapePen.globalCompositeOperation = 'source-in'; shapePen.fillStyle = on ? '#d8b428' : '#d0c4c0'; shapePen.fillRect(0, 0, w, h);
    pen.drawImage(shapeArt, Math.round(x - w / 2), Math.round(foot - (h - base)));
  };
  const drawPodium = () => { // the top three, and the trophy if you're one of them
    spreadCloth();
    const place = cup.table.indexOf(you), foot = H - (tall() ? 118 : 50), middle = Math.round(W / 2), wide = Math.min(62, Math.floor((W - 12) / 3)), won = place < 3;
    write(perfect() ? (cup.quick ? 'PERFECT SCORE!' : 'PERFECT CUP!') : won ? `${METALS[place].toUpperCase()} TROPHY!` : `${PLACES[place]} PLACE`, middle, tall() ? 18 : 6, { size: 2, color: MEDALS[place] || '#f8f8f8' });
    for (const [n, m, high] of [[1, -1, 34], [2, 1, 22], [0, 0, 50]]) {
      const k = cup.table[n], x = middle + m * wide, top = foot - high;
      pen.fillStyle = '#180c1c'; pen.fillRect(x - (wide >> 1) - 1, top - 1, wide + 2, high + 2);
      pen.fillStyle = MEDALS[n]; pen.fillRect(x - (wide >> 1), top, wide, high);
      pen.fillStyle = ['#c89018', '#8890a8', '#a85c28'][n]; pen.fillRect(x - (wide >> 1), top + 5, wide, high - 5);
      write(String(n + 1), x, top + 7, { size: 2, color: MEDALS[n] });
      drawShadow(x, top - 1, 20 * k.size);
      drawSprite(k.cow, 7 + (calm ? 0 : Math.round(Math.sin(clock * 3 + n * 2) * 1.4)), x, top + 3, 1, calm ? 0 : Math.abs(Math.sin(clock * 5 + n * 1.3)) * (n ? 4 : 9));
    }
    if (won) {
      const name = perfect() ? 'trophy-star' : `trophy-${METALS[place]}`, shine = calm ? 0 : Math.sin(clock * 2.4) * 2;
      for (const [x, y] of tall() ? [[middle, perfect() ? 92 : 104]] : [-1, 1].map((m) => [middle + m * (wide * 1.5 + (W - wide * 3) / 4), foot - 30])) {
        drawSprite(name, 0, x, y, 1, shine);
        if (perfect()) drawStars(x, y + 5, tall() ? 2 : 1);
      }
      // Confetti
      if (!calm) { const random = randomFrom(6); for (let k = 0; k < 90; k++) { const x = random() * W + Math.sin(clock * 2 + k) * 6, y = ((random() + clock * (0.12 + random() * 0.14)) % 1) * (H + 10) - 5; pen.fillStyle = ['#f8d838', '#f86048', '#70d048', '#58b8f8', '#f8f8f8'][k % 5]; pen.fillRect(Math.round(x), Math.round(y), 2, 2 + (k & 1)); } }
    }
    write(perfect() ? `YOU WON ${cup.tracks.length > 2 ? `ALL ${cup.tracks.length}` : 'BOTH'} RACES` : cup.quick ? `${place ? `${cup.table[0].name} WINS` : 'YOU WIN'} AFTER ${cup.tracks.length} RACES` : won ? `YOU WON ${place ? '' : 'THE '}${place ? PLACES[place] : cup.name}${place ? ` IN THE ${cup.name}` : ''}` : `${cup.table[0].name} WINS THE ${cup.name}`, middle, foot + 6, { color: '#f8f8f8' });
  };
  const drawVote = (p, x, y) => {
    for (const [color, r] of [['#180c1c', 8], ['#f0e8e0', 7]]) { pen.fillStyle = color; for (let j = -r; j <= r; j++) { const w = Math.round(Math.sqrt(r * r - j * j)); pen.fillRect(x - w, y + j, w * 2, 1); } }
    drawFace(karts[p.cow], x, y);
  };
  const drawTracks = () => {
    const hot = litBox();
    for (const s of trackSpots()) {
      if (s.off) { drawUnknown({ x: s.x + 1, y: s.y + 1, w: s.w - 2, h: s.h - 2 }); continue; }
      const on = s.pick === hot, { name, id } = TRACKS[s.pick], best = type() === 'trial' && bestTimes(id)[0], high = tall();
      box(s, on, Boolean(party) && !hosting() && me()?.vote === s.pick);
      const w = Math.min(previews.width, s.w - (high ? 58 : 6)), h = s.h - (high ? 8 : 18), PW = previews.width, PH = previews.height / TRACKS.length;
      pen.drawImage(previews, (PW - w) >> 1, (s.pick + 1) * PH - h, w, h, s.x + 3, s.y + 3, w, h);
      if (high) {
        const lines = name.split(' '), x = s.x + (w + 3 + s.w) / 2, y = s.y + s.h / 2 - 5 * lines.length - (best ? 6 : 0);
        lines.forEach((line, k) => write(line, x, y + k * 10, { color: PLAIN }));
        if (best) write(timeText(best.time), x, y + lines.length * 10 + 3, { color: RED });
      } else {
        write(name.length * 6 > s.w - 4 ? name.split(' ').slice(0, -1).join(' ') : name, s.x + s.w / 2, s.y + s.h - 14, { color: PLAIN }); // (short of its last word, if there's no room)
        if (best) { // your best time, on a tag in the corner
          const time = lettering(timeText(best.time), RED, 1), wide = time.width + 5;
          pen.fillStyle = '#180c1c'; pen.fillRect(s.x + s.w - 4 - wide, s.y + 3, wide + 1, 13);
          pen.fillStyle = '#f0e8e0'; pen.fillRect(s.x + s.w - 3 - wide, s.y + 3, wide, 12);
          pen.drawImage(time, s.x + s.w - wide, s.y + 9 - (time.height >> 1));
        }
      }
      crew.filter((p) => p.vote === s.pick).forEach((p, k) => { // who's voted for it
        drawVote(p, s.x + 12 + (k % 4) * 17, s.y + 12 + (k >> 2) * 17);
      });
    }
  };
  // A track's picture, cut to fit around the cow in front. (LEADS: how far across it is. Same order as the pictures)
  const LEADS = [45, 60, 113, 48, 35, 40, 37, 35];
  const drawPeek = (n, x, y, w, h) => {
    const PW = previews.width, PH = previews.height / TRACKS.length;
    pen.fillStyle = '#180c1c'; pen.fillRect(x - 1, y - 1, w + 2, h + 2);
    pen.drawImage(previews, clamp(Math.round(LEADS[n] - w * 0.32), 0, PW - w), n * PH + Math.round((PH - h) * 0.7), w, h, x, y, w, h);
  };
  // A track that's still to come: a question mark, on a dark picture
  const drawUnknown = (s, size = 4) => {
    pen.fillStyle = '#180c1c'; pen.fillRect(s.x - 1, s.y - 1, s.w + 2, s.h + 2);
    pen.fillStyle = '#4c3c58'; pen.fillRect(s.x, s.y, s.w, s.h); pen.fillStyle = '#5c4a68'; pen.fillRect(s.x, s.y, s.w, 1);
    const mark = lettering('?', '#a898b0', size); pen.drawImage(mark, Math.round(s.x + (s.w - mark.width) / 2), Math.round(s.y + (s.h - mark.height) / 2));
  };
  const drawCups = () => { // (for a grand prix, or to pick one track out of)
    const hot = litBox(), across = tall() ? 2 : 4;
    for (const s of cupSpots()) {
      const { name, art, tracks } = CUPS[s.pick], on = s.pick === hot, rows = Math.ceil(tracks.length / across), w = Math.floor((s.w - 10 - (across - 1) * 4) / across), h = Math.min(40, Math.floor((s.h - 43) / rows) - 4), top = s.y + s.h - (h + 4) * rows - 2;
      box(s, on);
      if (s.off) pen.globalAlpha = 0.45;
      drawSprite(art, 0, s.x + 22, Math.round((s.y + top) / 2) + 16, 0.5);
      pen.drawImage(lettering(name, PLAIN, 2), s.x + 46, Math.round((s.y + top) / 2) - 8);
      if (s.off) { const soon = lettering('SOON', PLAIN, 1); pen.drawImage(soon, s.x + s.w - soon.width - 9, Math.round((s.y + top - soon.height) / 2)); pen.globalAlpha = 1; } else if (mode === 'cup') drawCupSpot({ ...s, h: top - s.y }, on, picks.level);
      tracks.forEach((n, k) => { const x = s.x + 5 + (k % across) * (w + 4), y = top + Math.floor(k / across) * (h + 4); if (n === null) drawUnknown({ x, y, w, h }, 2); else drawPeek(n, x, y, w, h); });
      if (mode === 'pack') crew.filter((p) => p.vote >= 0 && tracks.includes(p.vote)).forEach((p, k) => drawVote(p, s.x + s.w - 14 - k * 17, Math.round((s.y + top) / 2)));
    }
  };
  const drawMenu = () => {
    spreadCloth();
    const middle = W / 2, spin = calm ? 0 : clock, cow = RACERS[picks.cow], kart = KARTS[picks.kart], hot = litBox();
    const title = { type: 'PICK A MODE', level: 'PICK A SPEED', cow: 'PICK A COW', kart: 'PICK A KART', track: party ? (hosting() ? 'PICK A TRACK' : 'VOTE FOR A TRACK') : type() === 'quick' && COUNTS[picks.count] > 1 ? `RACE ${(series?.race || 0) + 1} OF ${COUNTS[picks.count]}` : 'PICK A TRACK', cup: 'PICK A CUP', pack: type() === 'quick' && !party && COUNTS[picks.count] > 1 ? `RACE ${(series?.race || 0) + 1} OF ${COUNTS[picks.count]}` : 'PICK A CUP' }[mode];
    if (mode === 'track') drawTracks();
    else if (mode === 'cup' || mode === 'pack') drawCups();
    else if (mode === 'type') {
      for (const s of spots()) {
        box(s, s.pick === hot);
        const { id, name, note } = TYPES[s.pick], x = s.x + s.w - (tall() ? 19 : 24), icon = id === 'cup' ? 'trophy-gold' : 'stopwatch', zoom = id === 'cup' ? 0.5 : 1;
        const left = s.x + (tall() ? 7 : 12), line = Math.round(s.y + s.h / 2 - 8), art = lettering(name, PLAIN, 2);
        pen.drawImage(art, left, line);
        if (note) { // after the name. On narrow phones there's only room for it as two short lines
          const from = left + art.width, room = x - 14 - from, lines = room < 40 ? [note.slice(0, 3), note.slice(3)] : [note], wide = lines[0].length * 6;
          lines.forEach((words, k) => pen.drawImage(lettering(words, RED, 1), Math.round(lines[1] ? from + (room - wide) / 2 : from + 7), lines[1] ? line - 1 + k * 9 : line + 7));
        }
        if (id === 'quick') drawKart(RACERS[0].file, RACERS[0].drives, 13, x, kartFoot(RACERS[0].file, [RACERS[0].drives], s), 0.5);
        else drawSprite(icon, 0, x, spriteFoot(icon, 0, s, zoom), zoom);
      }
    } else if (mode === 'level') {
      for (const s of spots()) {
        const c = CLASSES[s.pick], on = s.pick === hot, y = s.y + s.h / 2;
        box(s, on);
        const name = lettering(c.name, PLAIN, 2);
        pen.drawImage(name, s.x + 10, Math.round(y - (tall() ? 14 : 8)));
        if (tall()) pen.drawImage(lettering(c.cut, RED, 1), s.x + 10, Math.round(y + 5));
        else write(c.cut, s.x + 118, y - 5, { color: RED });
        // Steaks: one, two or three
        for (let k = 0; k <= s.pick; k++) drawSteak(s.x + s.w - 14 - k * 11, y - 1, s.pick);
      }
    } else if (mode === 'cow') {
      const list = cowSpots();
      for (const s of list) box(s, s.pick === hot, s.pick === picks.cow);
      for (const s of list) {
        const on = s.pick === picks.cow, r = RACERS[s.pick];
        if (taken(s.pick)) pen.globalAlpha = 0.25;
        drawSprite(r.file, on ? (7 + Math.floor(spin * 9)) % 16 : 7, s.x + s.w / 2, spriteFoot(r.file, 7, s, 1), 1, on && !calm ? Math.abs(Math.sin(clock * 6)) * 3 : 0);
        pen.globalAlpha = 1;
      }
      const below = list[7].y + list[7].h;
      if (tall()) {
        const y = H - 88;
        drawShadow(middle, y - 6, 36);
        drawSprite(cow.file, (7 + Math.floor(spin * 9)) % 16, middle, y, y - below >= 124 ? 2 : 1);
        write(cow.name, middle, H - 80, { size: 1, color: '#f8d838' });
        drawStats(STATS[cow.file], Math.round(middle - STATS_WIDTH / 2), H - 67);
      } else {
        const y = below + Math.max(3, Math.round((H - below - 46) / 2));
        write(cow.name, middle, y, { color: '#f8d838' });
        drawStats(STATS[cow.file], Math.round(middle - STATS_WIDTH / 2), y + 12);
      }
    } else {
      const list = kartSpots();
      for (const s of list) box(s, s.pick === hot, s.pick === picks.kart);
      for (const s of list) drawKart(cow.file, KARTS[s.pick].file, 13, s.x + s.w / 2, kartFoot(cow.file, KARTS.map((k) => k.file), s), 0.5);
      // The live preview, turning on a patch of dirt
      const side = tall() ? middle : Math.round(W * 0.25) + 8, foot = tall() ? list[0].y - 16 : H - 52, room = foot - (tall() ? 30 : 24), big = room >= 120 ? 2 : 1;
      for (const [color, r, dy] of [['#180c1c', 45, 2], ['#805030', 44, 2], ['#c89058', 44, 0], ['#dcac70', 36, -1]]) {
        pen.fillStyle = color;
        const wide = r * big * 0.88, high = wide * 0.3;
        for (let j = -Math.floor(high); j <= high; j++) { const w = Math.round(wide * Math.sqrt(1 - (j / (high + 0.5)) ** 2)); pen.fillRect(side - w, foot - 8 + j + dy, w * 2, 1); }
      }
      drawShadow(side, foot - 6, 24 * big * cow.size);
      drawKart(cow.file, kart.file, (13 + Math.floor(spin * 12)) % 32, side, foot, big);
      const x = tall() ? Math.round(middle - STATS_WIDTH / 2) : Math.round(W * 0.75 - 5 - STATS_WIDTH / 2), y = list[5].y + list[5].h + 5;
      write(kart.name, x + STATS_WIDTH / 2, y, { color: '#f8d838' });
      drawStats(points(cow.file, kart.file), x, y + 13);
    }
    if (party && (mode === 'track' || mode === 'pack')) {
      const voted = crew.slice(1).filter((p) => p.vote >= 0).length;
      const lines = [plan.count > 1 ? `RACE ${plan.race + 1} OF ${plan.count}` : '', crew.some((p) => p.racing) ? 'SOME ARE STILL RACING' : crew.length < 2 ? 'NOBODY ELSE IS HERE' : hosting() ? `${voted} OF ${crew.length - 1} VOTED` : 'THE HOST DECIDES'].filter(Boolean);
      lines.forEach((line, k) => write(line, 64 + (W - 64) / 2 - (tall() ? 0 : 32), H - 23 + (k - (lines.length - 1) / 2) * 11, { color: k || lines.length < 2 ? '#f8f8f8' : '#f8d838' }));
    }
    write(title, middle, tall() ? 12 : 6, { size: 2, color: '#f8d838' }); // (last, so tall horns don't cover it)
    for (const b of buttons()) drawButton(b);
  };
  // ---- Best times, and "ready to race?" ----
  const nameOf = (list, file) => list.find((k) => k.file === file)?.name || '';
  const lapText = (t) => t.toFixed(2);
  const panel = (x, y, w, h) => { pen.fillStyle = 'rgb(24 12 28 / 0.62)'; pen.fillRect(x, y, w, h); };
  // A kart in the middle of a space, at half size, or a quarter
  const drawKartIn = (cow, kart, x, y, zoom, frame = 13) => { const s = { y: 0, h: 300 }; drawKart(cow, kart, frame, x, y + Math.round((kartFoot(cow, [kart], s) - boxMiddle(s)) * zoom * 2), zoom); };
  const drawRecords = () => {
    const { id, name } = TRACKS[picks.track], list = listed(), { x, y: top, w, h } = table(), key = timesFor(id), high = tall(), spin = calm ? 13 : 13 + Math.floor(clock * 12), hot = mode === 'records' ? litBox() : -1;
    write(name, W / 2, high ? 12 : 6, { size: 2, color: '#f8d838' });
    if (!list.length) { panel(x, top, w, h * 10); write(board === 'local' || (world[key] && !lost[key]) ? 'NO TIMES YET' : lost[key] ? 'COULD NOT CONNECT' : 'LOADING...', x + w / 2, top + h * 5 - 5); }
    for (let n = 0; n < 10 && list.length; n++) {
      const r = list[n], y = top + n * h, on = n === chosen && r, color = on ? PLAIN : '#f8f8f8', dim = on ? SOFT : '#c0b4cc', line = y + (high ? Math.round(h / 2) - 9 : Math.floor(h / 2) - 5);
      if (on) { pen.fillStyle = keyed && !onTimes ? '#d8b878' : '#f8d838'; pen.fillRect(x, y, w, h - 1); } else panel(x, y, w, h - 1); // (calmer while the arrows are on a button: only one thing's bright yellow)
      if (r && !on && n === hot) { pen.fillStyle = 'rgb(248 216 56 / 0.3)'; pen.fillRect(x, y, w, h - 1); }
      const text = (words, x, y, color) => pen.drawImage(lettering(words, color, 1), Math.round(x), y), right = (words, x, y, color) => text(words, x - words.length * 6 - 1, y, color);
      right(String(n + 1), x + 15, y + Math.floor(h / 2) - 5, on ? PLAIN : MEDALS[n] || '#f8f8f8');
      if (!r) continue;
      const laps = r.laps.map(lapText), total = lettering(timeText(r.time), color, 1, 1);
      const splits = (from, gap, y) => (laps.length > 3 ? text(`BEST LAP ${lapText(Math.min(...r.laps))}`, from + (high ? 0 : 87 + gap * 2 - 84), y, dim) : laps.forEach((lap, k) => { // lap | lap | lap
        const at = from + k * (29 + gap);
        text(lap, at, y, dim);
        if (k) { pen.globalAlpha = 0.85; pen.fillStyle = dim; pen.fillRect(Math.round(at - gap / 2) + 1, y + 1, 1, 9); pen.globalAlpha = 1; }
      }));
      drawKartIn(r.cow, r.kart, x + 27, y + h / 2 - 1, 0.25);
      if (high) { // two lines: the time over its laps, and the cow over its kart
        const roomy = w >= 214, names = x + w - (roomy ? 70 : 58), apart = h > 24 ? 11 : 9, top = y + Math.round((h - 1 - apart - 9) / 2), kart = nameOf(KARTS, r.kart);
        pen.drawImage(total, x + 39, top);
        splits(x + 39, clamp(Math.floor((names - x - 131) / 2), 5, 11), top + apart);
        text((r.name || nameOf(RACERS, r.cow)), names, top, color);
        text(roomy ? kart : kart.length > 9 ? kart.split(' ').at(-1) : kart, names, top + apart, dim); // (on the narrowest phones MILK ROCKET is just ROCKET)
      } else {
        pen.drawImage(total, x + 38, line);
        if (board === 'global') { // who it was, instead of the laps
          const from = x + 44 + total.width, kart = nameOf(KARTS, r.kart), room = x + w - 5 - from - 60;
          text(r.name || nameOf(RACERS, r.cow), from, line, color);
          right(kart.length * 6 > room ? kart.split(' ').at(-1) : kart, x + w - 4, line, dim);
          continue;
        }
        const gap = clamp(Math.floor((w - 185) / 2), 6, 11);
        splits(x + w - 4 - 87 - gap * 2, gap, line);
      }
    }
    const r = list[chosen];
    if (r && !high) { // who drove the picked one
      const mid = W - 51, foot = H - 122;
      drawShadow(mid, foot - 2, 12);
      drawKart(r.cow, r.kart, spin % 32, mid, foot, foot - 28 > 68 ? 1 : 0.5);
      write((r.name || nameOf(RACERS, r.cow)), mid, H - 117, { color: '#f8d838' });
      write(nameOf(KARTS, r.kart), mid, H - 106);
    }
  };
  const drawLineup = () => { // before a grand prix: its four tracks, then the cup and you
    const { name, art, tracks } = CUPS[picks.cup], high = tall(), c = CLASSES[picks.level], me = RACERS[picks.cow], spin = calm ? 13 : 13 + Math.floor(clock * 12);
    write('READY TO RACE?', W / 2, high ? 12 : 8, { size: 2, color: '#f8d838' });
    // The pictures get all the room that's left after the kart (under them on a tall screen, beside them on a wide one)
    const start = high ? 40 : 30, end = H - (high ? 78 : 40), w = Math.min(132, Math.floor((W - (high ? 18 : 122)) / 2)), h = Math.min(w >> 1, Math.floor((end - start - (high ? 104 : 7)) / 2) - 15);
    const wide = w * 2 + 10, deep = h * 2 + 37, x = Math.round((W - wide - (high ? 0 : 102)) / 2), y = high ? start : Math.round((start + end - deep) / 2);
    box({ x, y, w: wide, h: deep + 1 }, false);
    tracks.forEach((n, k) => {
      const left = x + 3 + (k % 2) * (w + 4), top = y + 3 + (k >> 1) * (h + 16), words = lettering(TRACKS[n].name, PLAIN, 1);
      drawPeek(n, left, top, w, h); pen.drawImage(words, Math.round(left + (w - words.width) / 2), top + h + 3);
    });
    const middle = Math.round((y + deep + end) / 2), side = high ? Math.round(W / 2) - 100 : x + wide + 8, line = high ? middle - 16 : y + 1;
    drawSprite(art, 0, side + 17, line + 32, 0.5);
    [name, c.name].forEach((words, k) => pen.drawImage(lettering(words, k ? '#f8f8f8' : '#f8d838', 1), side + 36, line + 6 + k * 12));
    const mid = high ? Math.round(W / 2) + 52 : side + 46, foot = high ? middle + 15 : y + deep - 31;
    drawShadow(mid, foot - 2, 24 * me.size);
    drawKart(me.file, KARTS[picks.kart].file, spin % 32, mid, foot, 1);
    write(saved.name || me.name, mid, foot + 11, { color: '#f8d838' }); write(KARTS[picks.kart].name, mid, foot + 23);
  };
  const drawConfirm = () => {
    if (type() === 'cup') return drawLineup();
    const { name } = TRACKS[picks.track], high = tall(), middle = W / 2, spin = calm ? 13 : 13 + Math.floor(clock * 12), PW = previews.width, PH = previews.height / TRACKS.length;
    write('READY TO RACE?', middle, high ? 12 : 8, { size: 2, color: '#f8d838' });
    const room = H - (high ? 80 : 40), x = Math.round(high ? middle - PW / 2 : middle - PW - 6), y = high ? 40 : Math.round(30 + (room - 30 - PH - 40) / 2);
    box({ x: x - 3, y: y - 3, w: PW + 6, h: PH + 7 }, false);
    pen.drawImage(previews, 0, picks.track * PH, PW, PH, x, y, PW, PH);
    write(name, x + PW / 2, y + PH + 9, { color: '#f8d838' });
    const trial = type() === 'trial', c = CLASSES[trial ? 2 : picks.level];
    write(trial ? `${c.name} - ${TRACKS[picks.track].laps || LAPS} ${TRACKS[picks.track].id === 'rodeo' ? 'LEGS' : 'LAPS'}` : c.name, x + PW / 2, y + PH + 21);
    // You, and the ghost if there is one
    const mid = high ? middle : middle + 6 + PW / 2, foot = high ? Math.round((y + PH + 36 + room) / 2) + 24 : y + PH - 2, me = RACERS[picks.cow], mine = KARTS[picks.kart];
    drawShadow(mid - (ghost ? 34 : 0), foot - 2, 24 * me.size);
    drawKart(me.file, mine.file, spin % 32, mid - (ghost ? 34 : 0), foot, 1);
    if (ghost) { pen.globalAlpha = 0.55; drawKart(ghost.row.cow, ghost.row.kart, spin % 32, mid + 34, foot, 1); pen.globalAlpha = 1; }
    if (ghost) { write('YOU', mid - 34, foot + 11, { color: '#f8d838' }); write('GHOST', mid + 34, foot + 11, { color: '#f8d838' }); write(timeText(ghost.row.time), mid + 34, foot + 23); }
    else { write(saved.name || me.name, mid, foot + 11, { color: '#f8d838' }); write(mine.name, mid, foot + 23); }
  };
  const drawRoom = () => {
    const spin = calm ? 13 : 13 + Math.floor(clock * 12), list = cowSpots(), high = tall(), mine = me();
    write(`ROOM ${party.code}`, W / 2, high ? 12 : 6, { size: 2, color: '#f8d838' });
    list.forEach((s, k) => {
      const p = crew[k];
      if (!p) { panel(s.x, s.y, s.w, s.h); return write('OPEN', s.x + s.w / 2, s.y + s.h / 2 - 5, { color: '#a08898' }); }
      box(s, false, p === mine);
      const cow = RACERS[p.cow].file, kart = KARTS[p.kart].file;
      if (p.racing) pen.globalAlpha = 0.4;
      drawKart(cow, kart, 13, s.x + s.w / 2, kartFoot(cow, [kart], { ...s, h: s.h - 9 }), 0.5);
      pen.globalAlpha = 1;
      write(p.racing ? 'RACING' : p.name || (p === mine ? 'YOU' : k ? RACERS[p.cow].name : 'HOST'), s.x + s.w / 2, s.y + s.h - 14, { color: p === mine ? RED : PLAIN });
      if (p.ready && !p.racing) { pen.fillStyle = '#180c1c'; pen.fillRect(s.x + 1, s.y + 1, s.w - 2, 13); pen.fillStyle = '#38a038'; pen.fillRect(s.x + 1, s.y + 1, s.w - 2, 12); write('READY', s.x + s.w / 2, s.y + 2); }
    });
    const set = crew.filter((p) => p.ready).length;
    const below = list[7].y + list[7].h, waiting = crew.some((p) => p.racing);
    const line = high ? below + 8 : Math.round((below + H - 30) / 2) - 5, alone = party.up && !waiting && crew.length < 2, next = plan?.stage === 'vote' && plan.count > 1 && `RACE ${plan.race + 1} OF ${plan.count}`;
    if (alone && high) { write('SHARE THIS CODE TO INVITE FRIENDS', W / 2, line); write(party.code, W / 2, line + 14, { size: 3, color: '#f8d838' }); }
    else if (alone) { // the code again, big, in the middle of the sentence
      const parts = [lettering('SHARE CODE', '#f8f8f8', 1), lettering(party.code, '#f8d838', 2), lettering('TO INVITE FRIENDS', '#f8f8f8', 1)];
      let x = Math.round((W - parts.reduce((sum, art) => sum + art.width, 12)) / 2);
      for (const art of parts) { pen.drawImage(art, x, Math.round(line + 5 - art.height / 2)); x += art.width + 6; }
    } else write(!party.up ? 'RECONNECTING...' : waiting ? 'WAITING FOR THE RACE TO END' : next ? `${next} IS NEXT` : hosting() ? (set === crew.length ? 'EVERYONE IS READY' : `${set} OF ${crew.length} READY`) : plan?.stage === 'vote' ? 'VOTE FOR A TRACK' : mine?.ready ? 'WAITING FOR THE HOST TO START' : 'PRESS READY WHEN YOU ARE', W / 2, line);
    if (!high || !mine) return;
    const floor = H - 110, foot = Math.min(floor, Math.round((below + (alone ? 44 : 24) + floor) / 2) + 40), { size } = RACERS[mine.cow]; // yours, turning, where there's room
    if (foot - below < (alone ? 110 : 90)) return;
    drawShadow(W / 2, foot - 2, 24 * size);
    drawKart(RACERS[mine.cow].file, KARTS[mine.kart].file, spin % 32, W / 2, foot, 1);
  };
  const drawName = () => {
    const high = tall(), pad = layOut().find((b) => b.id.startsWith('key')).y, w = LONGEST_NAME * 12 + 20, h = high ? 40 : 28, y = Math.round((26 + pad - h) / 2), blink = clock % 1 < 0.6 && naming.length < LONGEST_NAME ? '_' : ' ';
    write(nameFrom === 'settings' ? 'YOUR NAME' : "WHAT'S YOUR NAME?", W / 2, high ? 12 : 6, { size: 2, color: '#f8d838' });
    box({ x: Math.round((W - w) / 2), y, w, h }, false, true);
    pen.drawImage(lettering(naming + blink, PLAIN, 2), Math.round((W - w) / 2) + 10, y + (h >> 1) - 9);
  };
  const drawQuestion = () => { // are you sure? Over the page it was asked from
    const asked = mode, kept = choice, y = Math.round(H / 2) - 48;
    mode = { delete: 'records', reset: 'settings', leaving: 'room' }[asked];
    for (const b of buttons()) drawButton({ ...b, on: false });
    mode = asked; choice = kept;
    pen.fillStyle = 'rgb(24 12 28 / 0.6)'; pen.fillRect(0, 0, W, H);
    box({ x: Math.round(W / 2) - 90, y, w: 180, h: 100 }, false);
    const r = asked === 'delete' && listed()[chosen];
    const [question, ...lines] = asked === 'leaving' ? ['LEAVE THE ROOM?', 'ARE YOU SURE YOU WANT', 'TO LEAVE THE ROOM?'] : r ? ['DELETE THIS GHOST?', `${(r.name || nameOf(RACERS, r.cow))} ${timeText(r.time)}`, board === 'global' ? 'IT WILL BE GONE FOR EVERYONE' : 'THE TIME WILL BE GONE TOO'] : ['RESET ALL GAME DATA?', 'YOUR TIMES, GHOSTS AND', 'TROPHIES WILL BE GONE'];
    write(question, W / 2, y + 12, { color: RED });
    lines.forEach((line, k) => write(line, W / 2, y + 29 + k * 14, { color: PLAIN }));
  };
  const drawFront = () => { // over the CPU cows' race: the home screen, and getting into a room
    const middle = W / 2, high = tall();
    if (['code', 'name', 'settings', 'reset'].includes(mode)) { pen.fillStyle = 'rgb(24 12 28 / 0.5)'; pen.fillRect(0, 0, W, H); }
    else {
      const { w, h, at: [[sx, sy]] } = SPRITES.logo.sizes[0];
      pen.drawImage(sheet, sx, sy, w, h, Math.round((W - w) / 2), Math.round(H * (high ? 0.07 : 0.05)), w, h);
    }
    const notice = busy ? 'CONNECTING...' : said;
    if (mode === 'title') { drawVersion(); if (calm || clock % 1 < 0.65) write(touch ? 'TAP TO START' : 'PRESS ENTER OR CLICK TO START', middle, H * (high ? 0.72 : 0.9), { color: '#f8d838' }); }
    else if (mode === 'online') { if (notice) write(notice, middle, H * (high ? 0.56 : 0.5) - (high ? 20 : 4), { color: '#f8d838' }); }
    else if (mode === 'name') drawName();
    else if (mode === 'settings' || mode === 'reset') { write('SETTINGS', middle, high ? 12 : 6, { size: 2, color: '#f8d838' }); if (mode === 'reset') drawQuestion(); }
    else if (mode === 'code') {
      const pad = layOut().find((b) => b.id.startsWith('key')).y, size = high ? 40 : 30, x = Math.round(middle - size * 2 - 6), y = Math.round((26 + pad - 14 - size) / 2) + (high ? 0 : 1);
      write('ROOM CODE', middle, high ? 12 : 6, { size: 2, color: '#f8d838' });
      for (let k = 0; k < 4; k++) {
        const s = { x: x + k * (size + 4), y, w: size, h: size };
        box(s, false, k === typed.length);
        if (typed[k]) write(typed[k], s.x + size / 2 + 1, s.y + size / 2 - (high ? 12 : 9), { size: high ? 3 : 2, color: PLAIN });
      }
      if (notice) write(notice, middle, y + size + 3, { color: '#f8d838' });
    }
  };
  const drawPage = () => {
    spreadCloth();
    if (mode === 'confirm') drawConfirm();
    else if (mode === 'room' || mode === 'leaving') drawRoom();
    else if (mode === 'count' || mode === 'items') write(mode === 'count' ? 'RACE OPTIONS' : 'PICK THE ITEMS', W / 2, tall() ? 12 : 5, { size: 2, color: '#f8d838' });
    else drawRecords();
    if (mode === 'delete' || mode === 'leaving') drawQuestion();
    for (const b of buttons()) drawButton(b);
  };
  const drawSteak = (x, y, done) => { // a little T-bone, cooked to match
    const meat = ['#e85060', '#b84c3c', '#6c3824'][done];
    pen.fillStyle = '#180c1c'; pen.fillRect(x - 5, y - 5, 10, 11); pen.fillRect(x - 4, y - 6, 8, 13);
    pen.fillStyle = '#fce4cc'; pen.fillRect(x - 4, y - 5, 8, 11);
    pen.fillStyle = meat; pen.fillRect(x - 3, y - 3, 7, 8);
    pen.fillStyle = '#fce4cc'; pen.fillRect(x - 1, y - 3, 2, 6); pen.fillRect(x - 3, y - 4, 6, 2);
  };

  const draw = () => {
    if (!W) return;
    if (MENUS.includes(mode)) return drawMenu();
    if (PAGES.includes(mode) && !front()) return drawPage();
    if (mode === 'loading') { spreadCloth(); if (cup) write(`RACE ${cup.race + 1} OF ${cup.tracks.length}`, W / 2, H / 2 - 30); else if (online && plan?.count > 1) write(`RACE ${plan.race + 1} OF ${plan.count}`, W / 2, H / 2 - 30); write(TRACKS[heading].name, W / 2, H / 2 - 14, { size: 2, color: '#f8d838' }); return write('LOADING', W / 2, H / 2 + 12); }
    if (mode === 'standings' || mode === 'podium') { (mode === 'podium' ? drawPodium : drawStandings)(); if (cup?.party && resultsUp() && !options().length) write(crew.some((p) => p.racing) ? 'SOME ARE STILL RACING' : 'WAITING FOR THE HOST TO START', W / 2, H - (tall() ? 37 : 22), { color: '#f8d838' }); for (const b of buttons()) drawButton(b); return; }
    const cos = Math.cos(camera.angle), sin = Math.sin(camera.angle);
    const base = eye = EYE + (camera.z || 0), T = track.tunnel;
    tilt = camera.tilt || 0;
    const pitch = camera.pitch || 0, level = Math.cos(pitch), dive = Math.sin(pitch), skyline = horizon; // (looking down, in a track's `intro`)
    if (pitch) horizon = Math.round(H / 2 + (horizon - H / 2) * camera.down);
    const buried = T ? lookDown(cos, sin) : false; // (with nothing of the street in sight)
    pen.setTransform(1, 0, 0, 1, 0, tilt);
    if (!buried) {
      // Sky, clouds and hills turn with the camera
      if (!track.space) { if (tilt > 0) pen.drawImage(skyStrip[0], 0, 0, 1, 1, 0, -Math.max(tilt, TILT), W, Math.max(tilt, TILT)); pen.drawImage(skyStrip[0], 0, 0, W, horizon); }
      const around = (art, y, drift) => {
        let x = -Math.round((((camera.angle / TAU * AROUND + drift - W / 2) % AROUND) + AROUND) % AROUND);
        for (; x < W; x += AROUND) pen.drawImage(art, x, y);
      };
      if (track.space) for (let x = -spaceTurn(); x < W; x += AROUND) pen.drawImage(track.space.canvas, x, horizon - SPACE / 2);
      else {
        around(track.clouds, horizon - 150 + Math.max(0, 110 - horizon) * 0.4 | 0, calm || track.still ? 0 : performance.now() / 700);
        around(track.hills, horizon + 2 - track.hills.height, 0);
        if (track.blackout) drawLightning();
        if (track.stage) drawFireworks(track.stage.live.rockets);
      }
      if (track.scene) { // solid ground, walls and a bull: see world.js
        if (track.earth) { pen.fillStyle = track.earth; pen.fillRect(0, horizon, W, H + Math.abs(tilt)); }
        const near = (x, y, r) => Math.hypot(x - camera.x, y - camera.y) < r;
        track.stage?.cheer(beat, calm);
        pen.setTransform(1, 0, 0, 1, 0, 0);
        pen.drawImage(track.view.draw(track.scene, { x: camera.x, y: camera.y, z: base, angle: camera.angle, pitch }, { w: W, h: H, foot: horizon + tilt, reach: track.reachAt(camera.at), models: track.stage?.models(near), fog: track.fogAt?.(camera.at), open: Boolean(track.land) }), 0, 0);
        pen.setTransform(1, 0, 0, 1, 0, tilt);
      } else if (base > 1) drawFloor(cos, sin);
    }

    // Everything standing up, far to near
    const list = [];
    const see = (x, y) => { const dx = x - camera.x, dy = y - camera.y; const flat = dx * cos + dy * sin; return [dy * cos - dx * sin, pitch ? flat * level + base * dive : flat]; }; // sideways, distance
    if (track.stage) drawStage(see, base);
    if (!buried) for (const t of track.things) {
      if (t.open && !(t.swing === undefined ? storm.open : storm.door)) continue; // (only there once the shortcut is)
      const [side, far] = see(t.x, t.y);
      if (far > 30 && far < 1700 && Math.abs(side) < far * W / 2 / LENS + 110 * Math.max(1, t.scale)) list.push({ far, side, thing: t });
    }
    if (!buried) for (const w of track.walls || []) {
      if ((w.inside && !storm.open) || (w.rolls && storm.door === 1)) continue;
      if ((camera.x - w.a[0]) * w.n[0] + (camera.y - w.a[1]) * w.n[1] <= 0) continue; // its back
      const [ax, az] = see(...w.a), [bx, bz] = see(...w.b);
      if ((az < 14 && bz < 14) || Math.min(az, bz) > 2600) continue;
      const edge = (z) => Math.max(z, 14) * W / 2 / LENS + 4;
      if ((ax > edge(az) && bx > edge(bz)) || (ax < -edge(az) && bx < -edge(bz))) continue;
      list.push({ far: w.rolls ? Math.min(az, bz) : w.inside ? Math.max(az, bz) : (az + bz) / 2, wall: [ax, az, bx, bz], building: w }); // (inside, karts are always in front of the walls, and everything's behind the door)
    }
    // (the shortcut's ceiling goes over whatever's beyond the far door, and under everything nearer)
    if (track.short && storm.open && !buried) { const { x1, x2, y1, y2 } = track.short, far = Math.max(...[[x1, y1], [x2, y1], [x1, y2], [x2, y2]].map((c) => see(...c)[1])); if (far > 0) list.push({ far: far + 1, ceiling: true }); }
    if (!buried) for (const f of track.fences) {
      const [ax, az] = see(f[0], f[1]), [bx, bz] = see(f[2], f[3]);
      if ((az < 14 && bz < 14) || az > 1500 || (camera.past && Math.min(az, bz) < BEHIND + 20)) continue;
      const edge = (z) => Math.max(z, 14) * W / 2 / LENS + 4;
      if ((ax > edge(az) && bx > edge(bz)) || (ax < -edge(az) && bx < -edge(bz))) continue;
      list.push({ far: (az + bz) / 2, fence: [ax, az, bx, bz, f[4], f[5]] });
    }
    for (const u of track.saucers || []) { const [side, far] = see(u.x, u.y); if (far > 24 && far < 1500) list.push({ far: far + 3, side, saucer: u, real: far }); }
    for (const k of field) {
      const [side, far] = see(k.x, k.y);
      if (far > 16) list.push({ far, side, kart: k });
      if (far > 16 && k.rescue > 0 && track.fall) list.push({ far: far - 0.1, side, prop: { name: 'ufo', frame: Math.floor(clock * 9) % 3, scale: 0.5, lift: k.up + 30, beam: true }, on: k });
    }
    const solid = ghost && !front() ? haunt() : 0;
    if (solid) { // (it goes just behind you when you're side by side)
      const [side, far] = see(ghost.kart.x, ghost.kart.y);
      if (far > 16) list.push({ far: Math.abs(far - BEHIND) < 6 ? BEHIND + 6 : far, side, kart: ghost.kart, faint: solid * (far < BEHIND - 6 ? 0.3 : 0.5), real: far });
    }
    for (const b of bits) { const [side, far] = see(b.x, b.y); if (far > 45) list.push({ far, side, bit: b, on: b }); }
    if (base > 1) for (const s of track.glints || []) if (storm.open ? s.open && storm.door > 0.5 : !s.open) { const [side, far] = see(s.x, s.y); if (far > 40 && far < 1500) drawGlint(s, W / 2 + side * LENS / far, horizon + eye * LENS / far, LENS / far); }
    if (T && !buried && base > 0) drawDug(); // (over the wet street, under everything standing on it)
    if (track.town && !buried) drawTown(see);
    if (buried) depths.fill(0);
    if (track.walls) {
      used = 0;
      for (const w of list.filter((o) => o.wall).sort((a, b) => a.far - b.far)) w.plan = planWall(w.wall, w.building, w.far);
    }
    // The hands, what they're holding, and its shadow on the table
    const falling = (c, side, far, u) => { // a comet, u = how much of its fall is done
      const near = LENS / far, up = (1 - u) * 420;
      list.push({ far, side: side + up * 0.75, prop: { name: 'comet', frame: Math.floor(beat * 12) % 3, scale: c.scale || c.r / 17, lift: up, still: true } });
      return near;
    };
    for (const c of shower) { const [side, far] = see(c.x, c.y); if (far > 60 && far < 1500) falling(c, side, far, c.time / 1.45); }
    if (track.drops && storm.open) track.drops.forEach((d, k) => {
      if (d.comet) {
        const [side, far] = see(d.x, d.y);
        if (d.time < 0 || far > 1500) return;
        if (d.time >= DOWN) return;
        if (far < 24) return;
        const near = falling(d, side, far, d.time / DOWN);
        drawShadow(W / 2 + side * near, horizon + eye * near, d.r * near * (0.5 + 0.7 * d.time / DOWN)); // where it's going to land
        return;
      }
      if (d.time < 0) return;
      const [side, far] = see(d.x, d.y), high = 300 * (1 - Math.min(1, d.time / DOWN)) ** 1.6, away = Math.max(0, d.time - DOWN - LET_GO) / AWAY;
      if (far < 24 || far > 1500) return;
      const near = LENS / far, on = { z: track.heightAt(d.x, d.y) }, over = eyeOver(d.x, d.y, far, side);
      if (!d.gone) { if (over < 9e4) drawShadow(W / 2 + side * near, horizon + over * near, d.r * near * (d.time < DOWN ? 0.6 + 0.7 * d.time / DOWN : 1.1)); list.push({ far, side, prop: { name: d.name, frame: 0, scale: d.scale, lift: high, still: true }, on }); }
      if (away < 1) list.push({ far: far - 0.5, side, prop: { name: `hand${k % 3}`, frame: d.time < DOWN ? 0 : 1, scale: 1.25, lift: high + d.grip + 380 * away ** 1.5, still: true, arm: true }, on });
    });
    // Items: spills lie flat, so they go under everything
    for (const s of spills) { const [side, far] = see(s.x, s.y); if (far > 14 && far < 900) { if (s.low) list.push({ far: far + s.r, side, milk: s, real: far }); else if (base > 1) { eye = track.scene ? eyeOver(s.x, s.y, far, side, s.z) : base; if (eye < 9e4 && eye > 1) drawSpill(s, far, side); eye = base; } } }
    const spinning = performance.now() / 1000;
    for (const b of boxes) if (b.gone <= 0 && !(b.blink && Math.floor(spinning * 7) % 2)) { const [side, far] = see(b.x, b.y); if (far > 24 && (far < 1300 || pitch)) list.push({ far, side, prop: { name: 'box', frame: calm ? 2 : Math.floor(spinning * 14) % 16, scale: 0.52 / 1.7, lift: 3 + Math.sin(spinning * 4 + b.x) * 1.5 + (b.up || 0), ...(b.up > 1 && { shadow: 5 + 6 * Math.max(0, 1 - b.up / 460) }) }, on: b }); }
    for (const f of flying) {
      const [side, far] = see(f.x, f.y);
      if (f.kind === 'bull') { if (far > 16) list.push({ far, side, prop: { name: 'bull', frame: (((Math.round((f.angle - Math.atan2(f.y - camera.y, f.x - camera.x)) / TAU * 16) % 16) + 16) % 16) + 16 * (Math.floor(f.age * 9) % 2), scale: 0.5, lift: (f.hop || 0) + Math.abs(Math.sin(f.age * 14)) * 3, shadow: f.hop ? 0 : 13 }, on: f }); continue; }
      if (f.kind === 'drone') {
        const fall = clamp((f.age - f.coming - AIMING) / FALLING, 0, 1), up = f.held - HANG, bob = calm ? 0 : Math.sin(f.age * 5) * 1.5 * Math.min(1, f.age); // (they bob up and down together)
        if (f.age >= f.coming && !f.done && far > 24) list.push({ far: far + 20, side, mark: f, on: f });
        if (far > 16) {
          if (f.life > 0) list.push({ far: far - (locked(f) ? 4 : 0), side, real: far, prop: { name: 'cleaver', frame: 0, scale: 0.42, lift: f.on ? 4.5 : f.done ? (f.off === undefined ? 0 : Math.max(0, 4.5 + 60 * f.off - 170 * f.off * f.off)) : !locked(f) ? Math.max(0, f.lift - HANG + bob) : f.missed ? up * (1 - fall * fall) : up + (13 - up) * fall * fall, shadow: 6 }, on: f });
          if (f.lift < 200) list.push({ far: far - 0.2, side, real: far, prop: { name: 'drone', frame: (calm ? 0 : Math.floor(beat * 30) % 3) + (locked(f) ? 3 : 0), scale: 0.45, lift: f.lift + bob, shadow: 9 }, on: f }); // (just in front: its claws hold the cleaver's back edge, and open to let go)
        }
        continue;
      }
      if (far > 16) list.push(f.kind === 'patty' ? { far, side, prop: { name: 'flying-patty', frame: Math.floor((f.age || 0) * 34) % 12, scale: 0.66, lift: 5 + Math.sin((f.age || 0) * 5), shadow: 8 }, on: f } : { far, side, rope: f, on: f });
    }
    for (const k of field) if (!k.fall && !k.grab && !k.rescue) for (const c of circling(k)) { const [side, far] = see(c.x, c.y); if (far > 16 && far < 900) list.push({ far, side, prop: { name: c.name === 'patty' ? 'flying-patty' : 'item-sauce', frame: c.name === 'patty' ? Math.floor(beat * 16) % 12 : 0, scale: c.name === 'patty' ? 0.5 : 0.42, lift: 5 + k.up }, on: k }); }
    for (const c of cars) { const [side, far] = see(c.x, c.y); if (far > 20 && far < 1700) list.push({ far, side, prop: { name: c.look, turn: c.angle - Math.atan2(c.y - camera.y, c.x - camera.x), scale: 0.84, lift: 0, shadow: 27 }, on: c }); }
    for (const s of spills) { const [side, far] = see(s.x, s.y); if (far > 24 && far < 900) list.push({ far, side, prop: { name: 'item-milk', frame: 0, scale: 0.42, lift: 0 }, on: s }); }
    for (const c of clouds) { // a heap of puffs, slowly turning over
      const grow = Math.min(1, 0.35 + c.age * 1.6), left = Math.min(1, (GAS_TIME - c.age) / 1.2), time = calm ? 0 : c.age;
      for (let n = 0; n < 9; n++) {
        const a = n * 2.4 + c.seed + time * 0.25, out = n ? c.r * (0.45 + 0.4 * ((n * 7) % 5) / 5) * grow : 0, x = c.x + Math.cos(a) * out, y = c.y + Math.sin(a) * out, [side, far] = see(x, y);
        if (far > 20 && far < 1000) list.push({ far, side, prop: { name: 'puff', frame: n % 3, scale: 0.5 * grow * (n % 2 ? 0.85 : 1.1), lift: 3 + (n % 3) * 7 + Math.sin(time * 1.7 + n * 2) * 2, still: true, clear: 0.85 * left * Math.min(1, (far - 20) / 25) }, on: c });
      }
    }
    for (const c of clangs) {
      const [side, far] = see(c.x, c.y);
      if (far > 14) list.push({ far: far + 30, side, clang: c, on: c }, { far: far - 0.4, side, prop: { name: 'item-clang', frame: 0, scale: 0.6 * Math.min(1, 0.4 + c.age * 7, (SWING * SWINGS - c.age) * 8), lift: 27 + (c.by.up || 0), still: true, swing: (calm ? 0.25 : 0.7) * Math.cos(c.age / SWING * Math.PI) }, on: c });
    }
    // A herd runs around whoever called it, brown and black-and-white cows in a checkerboard
    for (const k of field) if (k.herd > 0) for (const [front, wide, n] of [[20, -13, 0], [22, 12, 1], [2, -23, 2], [0, 23, 3], [-16, -15, 4], [-14, 17, 5]]) {
      const x = k.x + Math.cos(k.angle) * front - Math.sin(k.angle) * wide, y = k.y + Math.sin(k.angle) * front + Math.cos(k.angle) * wide, [side, far] = see(x, y);
      // (each on its own bit of ground, and all in the air together whenever the kart is)
      const own = track.hilly ? track.heightAt(x, y, k.z) : 0, z = track.hilly && Math.abs(own - k.z) < 25 ? own : k.z || 0, air = k.up > 0 ? Math.max(0, (k.z || 0) + k.up - z) : 0;
      if (far > 34) list.push({ far, side, prop: { name: [0, 3, 4].includes(n) ? 'cow2' : 'cow1', turn: k.angle - Math.atan2(y - camera.y, x - camera.x), scale: 0.42, lift: air + Math.abs(Math.sin(spinning * 13 + n * 1.3)) * (air ? 1.5 : 5), shadow: 9 }, on: track.hilly ? { z, low: false } : k });
    }
    const gateZ = track.land ? track.heightAt(track.path[0].x, track.path[0].y) : 0, gate = track.gate.map((g) => see(g.x, g.y)), gateFar = gate.length && (gate[0][1] + gate[1][1]) / 2;
    if (gate.length && Math.max(gate[0][1], gate[1][1]) > 14 && gateFar < 1500) list.push({ far: gateFar, gate });
    // Up on the street, whatever's down on the ramps is drawn in its place, with only the part
    // that can be seen from here. From down there, the street comes first, then the tunnel
    for (const o of list) { o.on ||= o.kart || o.milk; o.z = o.gate ? gateZ : track.hilly && (o.on || o.bit || o.thing)?.z || 0; if (o.on && !o.on.low) o.on = null; }
    list.sort((a, b) => (base > 0 ? 0 : Boolean(a.on) - Boolean(b.on)) || b.far - a.far);
    let dug = base > 0, held = false;
    if (buried) { drawDug(); dug = true; list.splice(0, list.length, ...list.filter((o) => o.on)); }
    for (const { far: depth, side, thing, fence: rail, plan, ceiling, gate: posts, kart, bit, prop, rope, mark, clang, faint, milk, on, saucer, z = 0, real: far = depth } of list) {
      if (held) { pen.restore(); held = false; }
      if (!dug && on) { drawDug(); dug = true; }
      eye = base - (on ? on.z : z);
      if (pitch) eye = eye * level - (far - base * dive) / level * dive;
      if (track.scene && !rope && !mark && !clang && !rail && !posts && !saucer) { // only what isn't behind a wall, a hill or a boot
        const near = LENS / far, x = W / 2 + side * near, y = horizon + eye * near, pic = prop || thing, s = pic && SPRITES[pic.name].sizes[0], lift = kart ? kart.up : pic ? pic.lift || 0 : bit ? bit.up : 0;
        const wide = kart ? CELL.w * KART * 0.55 : s ? Math.max(s.w * pic.scale * 0.6, pic.shadow || 0) : milk ? milk.r * 1.3 : bit.size, high = kart ? CELL.h * KART * 1.1 : s ? s.h * pic.scale * 1.1 : milk ? milk.r : bit.size;
        if (!(held = inSight(x - wide * near, x + wide * near, y - (high + lift) * near, y + (kart ? 9 : s ? s.base * pic.scale + 2 : milk ? milk.r : 1) * near + 2, y, far))) continue;
        held = held === 'cut';
      }
      if (track.town && !on && kart !== you && !plan && !ceiling && !rail && !posts && !buried) {
        const hidden = corner(W / 2 + side * LENS / far, far, 70 * LENS / far);
        if (hidden < 0) continue;
        held = hidden > 0;
      }
      if (on && kart !== you) { if (!peek(W / 2 + side * LENS / far, far)) continue; held = true; }
      if (milk) { drawSpill(milk, far, side); continue; }
      if (mark) { drawTarget(mark, see); continue; }
      if (clang) { drawClang(clang, see); continue; }
      if (posts) { drawGate(posts); continue; }
      if (rail) { drawFence(rail); continue; }
      if (plan) { drawWall(plan); continue; }
      if (ceiling) { drawCeiling(cos, sin); continue; }
      const near = LENS / far, x = W / 2 + side * near, y = horizon + eye * near;
      if (saucer) { drawSaucer(saucer, x, y, near); continue; }
      if (prop) {
        if (prop.beam) drawBeam(x, y - (prop.lift + 4) * near, y - (prop.lift - 26) * near, 15 * near);
        else if (!prop.still && (prop.shadow || prop.lift)) drawShadow(x, y - 1, (prop.shadow || 6) * near);
        const frame = prop.turn === undefined ? prop.frame : ((Math.round(prop.turn / TAU * 16) % 16) + 16) % 16;
        if (prop.clear !== undefined) pen.globalAlpha = Math.max(0, prop.clear);
        if (prop.swing) { // hanging from its top
          const s = SPRITES[prop.name].sizes[0], top = y - prop.lift * near - (s.h - s.base - 3) * near * prop.scale;
          pen.save(); pen.translate(x, top); pen.rotate(prop.swing); pen.translate(-x, -top);
        }
        drawSprite(prop.name, frame, x, y, near * prop.scale, prop.lift * near);
        if (prop.swing) pen.restore();
        pen.globalAlpha = 1;
        if (prop.arm) { // the rest of the arm, up and out of sight
          const s = SPRITES[prop.name].sizes[0], [sx, sy] = s.at[frame], z = near * prop.scale, top = Math.round(y - (s.h - s.base) * z - prop.lift * near), w = Math.round(s.w * z);
          if (top > 0 && sheets[track.id]) for (let y2 = top, long = Math.max(1, Math.round(44 * z)); y2 > 0; y2 -= long) pen.drawImage(sheets[track.id], sx, sy + 1, s.w, 44, Math.round(x - w / 2), y2 - long, w, long + 1);
        }
      } else if (rope) drawLasso(rope, x, y, near, see(rope.by.x, rope.by.y));
      else if (thing) {
        const n = SPRITES[thing.name].sizes[0].at.length;
        const toward = Math.atan2(thing.y - camera.y, thing.x - camera.x);
        const time = calm ? 0 : beat, lift = (thing.lift || 0) + (thing.bob ? Math.sin(time * 1.3 + thing.x) * thing.bob : 0);
        if (thing.beam !== undefined) { // a UFO, helping itself to a cow
          const up = (time * 0.16 + thing.beam) % 1;
          drawBeam(x, y - lift * near, y, 26 * near);
          if (up < 0.9) drawSprite('cow1', Math.floor(time * 5 + thing.x) % 16, x, y, near * 0.5 * (up > 0.7 ? 1 - (up - 0.7) * 3 : 1), lift * up * near);
        }
        const frame = thing === track.mill ? Math.floor(performance.now() / 90) % 4 : thing.name === 'ufo' ? Math.floor(time * 6 + thing.x) % 3 : thing.spin ? Math.floor(time * 10 + thing.start) % n : thing.blink ? Math.floor(time * thing.blink * 3) % n : n > 1 ? ((Math.round((thing.angle - toward) / TAU * n) % n) + n) % n : 0;
        drawSprite(thing.name, frame, x + (thing.sway || 0) * near, y, near * thing.scale, lift * near);
      } else if (kart) {
        let zoom = near * KART;
        if (Math.abs(zoom - 1) < 0.07) zoom = 1; // your own kart, always pixel for pixel
        const toward = Math.atan2(kart.y - camera.y, kart.x - camera.x);
        const frame = ((Math.round((shownAngle(kart) - toward) / TAU * 32) % 32) + 32) % 32;
        const moving = Math.hypot(kart.vx, kart.vy) > 40 && kart.up === 0;
        const shake = moving ? (Math.floor(clock * (kart.onRoad || smooth(kart) ? 14 : 24) + kart.size * 9) & 1) * Math.max(1, zoom) * (kart.onRoad || smooth(kart) ? 0.5 : 1.2) : 0;
        if (kart.fall > 0 && kart.pit && !held) held = intoPit(kart.pit, see);
        if (faint) pen.globalAlpha = faint;
        else if (kart.grab > 0) { if (!kart.shrink) continue; zoom *= kart.shrink; }
        else if (kart.fall > 0) { if (track.fall) zoom *= 1 - kart.fall / FALL_TIME * 0.6; } else if (overGap(kart)) { /* (no shadow: there's nothing under it) */ } else if (kart.up === 0 || !track.fall || track.onRoad(kart.x, kart.y)) drawShadow(x, y - 2 * zoom, 24 * zoom * kart.size);
        // Flickers for a moment after a spin-out, while nothing can hit it
        if (kart.safe > 0 && kart.spin <= 0 && kart.herd <= 0 && kart.rescue <= 0 && Math.floor(performance.now() / 60) % 3 === 0) continue;
        if (kart !== you && phasing(kart, you) && Math.hypot(kart.x - you.x, kart.y - you.y) < 30) pen.globalAlpha = 0.45; // see-through, as you go through each other
        const golden = kart.bell > 0 && (kart.bell > 1.5 || Math.floor(kart.bell * 8) % 2); // blinks as it runs out
        const flat = kart.flat > 0, over = kart.spin > 0 && kart.tumble !== null && !flat;
        if (flat) { pen.save(); pen.translate(0, Math.round(y)); pen.scale(1, 0.36); pen.translate(0, -Math.round(y)); }
        if (over) { // head over heels, or rolling over sideways, whichever way it was knocked
          const way = kart.tumble - camera.angle, turned = Math.round((1 - Math.min(1, kart.spin / SPIN) ** 1.6) * 32) / 32 * TAU * 2, middle = y - (kart.up * near + 15 * zoom * kart.size);
          pen.save(); pen.translate(Math.round(x), Math.round(middle));
          if (Math.abs(Math.sin(way)) > 0.5) pen.rotate(turned * Math.sign(Math.sin(way))); else { const c = Math.cos(turned); pen.scale(1, (Math.sign(c) || 1) * Math.max(0.3, Math.abs(c))); }
          pen.translate(-Math.round(x), -Math.round(middle));
        }
        (golden ? drawGolden : drawKart)(kart.cow, kart.kart, frame, x, y, zoom, kart.up * near + shake);
        if (over || flat) pen.restore();
        const flames = () => drawFlames(x, y - kart.up * near, zoom, kart.boost > 0 ? Math.min(1, kart.boost * 4) * (kart.popped < 0.15 ? 1.5 : 1) : 0.6 * Math.min(1, kart.belt * 3));
        if ((kart.boost > 0 || kart.belt > 0) && Math.cos(kart.angle - toward) > 0.3) flames();
        pen.globalAlpha = 1;
        if (online && kart !== you && !kart.cpu && zoom > 0.2) write(kart.name, Math.round(x), Math.round(y - 66 * zoom * kart.size - kart.up * near - 11)); // so you can tell who's who
      } else {
        const s = clamp(Math.round(bit.size * near), 1, 6);
        pen.fillStyle = bit.color;
        pen.fillRect(Math.round(x - s / 2), Math.round(y - bit.up * near - s), s, s);
      }
    }

    if (held) pen.restore();
    horizon = skyline;
    if (T && !dug) drawDug();
    eye = base;
    pen.setTransform(1, 0, 0, 1, 0, 0);
    if (track.rain && storm.inside < 0.5 && !camera.roofed) drawRain();
    pen.setTransform(1, 0, 0, 1, 0, tilt);
    if (storm.dark) {
      drawNight(see);
      // The signs that still work go on top of the dark
      if (storm.inside < 1 && !buried) drawSigns(list, base <= 0);
    }

    pen.setTransform(1, 0, 0, 1, 0, 0);
    if (you.gassed > 0 && ['race', 'paused'].includes(mode)) drawHaze();
    // Words and buttons
    if ((you.boost > 0 || you.herd > 0) && mode === 'race' && !calm) drawStreaks(Math.min(1, Math.max(you.boost, you.herd) * 3));
    else if (you.belt > 0 && mode === 'race' && !calm) drawStreaks(0.7 * Math.min(1, you.belt * 2), true);
    const above = Boolean(camera.rest); // (not down at the start yet)
    if (!above && (mode === 'race' || mode === 'ready' || mode === 'paused')) { if (field.length > 1) { if (mode !== 'ready') drawPlace(); drawSlot(); if (mode === 'race') drawWarning(); } else drawClock(); if (settings.map) drawMap(); }
    const newsAt = tall() ? 34 + (settings.map ? MAP : 14) + 8 : horizon - 40; // clear of the map
    if (mode === 'race' && wrongWay > 0.8 && clock % 0.6 < 0.4) write('WRONG WAY!', W / 2, newsAt, { size: 2, color: '#f86048' });
    else if (news && (mode === 'race' || quitting > 0)) write(news.text, W / 2, newsAt, news);
    if (mode === 'finish') { if (resultsUp()) { (replay ? drawWatched : record ? drawRecord : drawResults)(); if (online && !options().length) write('WAITING FOR THE OTHERS', W / 2, H - 22); } else write('FINISH!', W / 2, H * 0.12, { size: 4, color: '#f8d838' }); }
    if (front()) drawFront();
    else if (mode === 'ready' && above) { /* (nothing in the way of the view) */ }
    else if (mode === 'ready') {
      write(String(3 - Math.floor(Math.min(clock, 2.99))), W / 2, horizon - 46, { size: 5, color: '#f8d838' });
      write(track.name, W / 2, horizon + 6);
      if (!touch && !cup?.race && !replay) { write('ARROW KEYS DRIVE', W / 2, H - 26); write(field.length > 1 ? 'SPACE DRIFTS - X USES ITEMS' : 'SPACE DRIFTS', W / 2, H - 14); }
    }
    else if (mode === 'race' && clock < 1.1) write('MOOO!', W / 2, tall() ? 34 + MAP + 4 : horizon - 46, { size: tall() ? 4 : 5, color: '#f8f8f8' });
    if (mode === 'paused') { pen.fillStyle = 'rgb(24 12 28 / 0.55)'; pen.fillRect(0, 0, W, H); if (adjusting) write('SETTINGS', W / 2, buttons()[0].y - 28, { size: 2, color: '#f8d838' }); else write('PAUSED', W / 2, pauseTop() - 36, { size: 3, color: '#f8d838' }); }
    for (const b of buttons()) drawButton(b);
  };

  // ---- Running ----
  let running = false, last = 0;
  const loop = (now) => {
    if (!running) return;
    requestAnimationFrame(loop); // (first, so nothing that goes wrong below can stop the game for good)
    const passed = inStep(clamp((now - last) / 1000, 0, 0.1));
    last = now;
    if (calm && front()) clock += passed;
    else if (mode !== 'paused') {
      const steps = Math.max(1, Math.ceil(passed * 60)); // slow screens still get small steps
      for (let k = 0; k < steps; k++) update(passed / steps);
    }
    hum();
    draw();
  };
  new ResizeObserver(() => { measure(); if (running) draw(); }).observe(section);
  // Behind the first screens: everyone already out on the track, driving themselves
  const restage = () => {
    cup = null; series = null; ghost = null; replay = null; online = null;
    suitUp(); lineUp();
    for (const k of karts) k.pace = 1;
    camera.angle = you.angle + Math.PI;
  };
  const reset = () => { restage(); enter('title'); update(0.001); };
  tidy();
  addEventListener('storage', (e) => { if (e.key?.startsWith('beefkart') && mode !== 'delete') { reread(); chosen = Math.max(0, Math.min(chosen, listed().length - 1)); } });
  useTrack(TRACKS[0].id);
  reset();
  return {
    open() { if (running) return; running = true; document.documentElement.classList.add('playing'); getSelection()?.removeAllRanges(); measure(); if (section.audio) sound.wake(section.audio); reset(); last = performance.now(); requestAnimationFrame(loop); },
    close() { running = false; party?.leave(); party = plan = null; crew = []; busy = false; sound.sleep(); document.documentElement.classList.remove('playing'); keys.clear(); fingers.clear(); canvas.style.cursor = ''; },
    // For testing from the browser's console
    debug: {
      // For make-previews.mjs: a small picture of a scene. at, side, turn = where the
      // camera is and which way it looks (0 = along the track), eye = how high it is.
      // Each kart is so far from the camera, so far sideways, and turned from facing it
      picture({ at, side = 0, turn = 0, eye = 20, w, h, sky, cast = [], set }) {
        const was = EYE, p = track.beside(at, side), angle = track.path[Math.round(at) % N].angle + turn;
        [W, H, horizon, EYE] = [w, h, sky, eye];
        Object.assign(canvas, { width: W, height: H }); pen.imageSmoothingEnabled = false;
        floor = new ImageData(W, H - horizon + TILT); floorPixels = new Uint32Array(floor.data.buffer); paintSky();
        Object.assign(camera, { angle, x: p.x, y: p.y, at, past: 0, low: track.isLow(p.x, p.y, track.roofed(at)), roofed: track.roofed(at), z: track.hilly ? track.pathAt(at).z ?? track.heightAt(p.x, p.y) : track.sink(at), tilt: 0 }); bits = []; spills = []; clouds = []; clangs = []; flying = []; shower = []; mode = 'view';
        const spot = (far, across) => ({ z: track.pathAt(at).z, x: p.x + Math.cos(angle) * far - Math.sin(angle) * across, y: p.y + Math.sin(angle) * far + Math.cos(angle) * across });
        field = cast.map(({ cow, kart, far, across = 0, face = 0, ...rest }, k) => ({ ...karts[k], cow, kart, size: RACERS.find((r) => r.file === cow).size, vx: 99, vy: 0, up: 0, spin: 0, safe: 0, bell: 0, herd: 0, fall: 0, rescue: 0, boost: 0, steer: 0, drift: 0, onRoad: true, ...spot(far, across), angle: angle + Math.PI + face, ...rest }));
        for (const k of field) settle(k, camera.roofed);
        camera.tip = 0; track.stage?.step(0.001, { time: 2.6, mode: 'view', field, you, tough, spinOut() {}, hear() {}, bounce() {}, bits, say() {}, lapOf: () => 1, calm: true });
        set?.({ spot, bits, shower, storm, track });
        draw();
        const image = pen.getImageData(0, 0, W, H);
        EYE = was; field = karts; measure(); reset();
        return image;
      },
      pairing, lapCount, fine, timesFor, // (the last three are for relay/make-gates.mjs)
      world, listed, sync, watch, get replay() { return replay; }, get board() { return board; }, get raceTime() { return raceTime; },
      dip, karts, picks, saved, settings, useItem, camera, go, begin, update, draw, offTrack, useTrack, enter, press, buttons, spots, pickOption,
      get track() { return track; }, get N() { return N; }, get boxes() { return boxes; }, get field() { return field; }, get spills() { return spills; }, get flying() { return flying; }, get clouds() { return clouds; }, get quick() { return quick; }, rules, deal, mouseAt(x, y) { mouse = [x, y]; keyed = touch = false; }, get clangs() { return clangs; }, get order() { return order; }, get news() { return news; }, get you() { return you; }, get cup() { return cup; }, get record() { return record; }, get ghost() { return ghost; }, ghosts, haunt, shownAngle, get chosen() { return chosen; }, get size() { return [W, H]; }, get mode() { return mode; }, set mode(m) { mode = m; },
      get party() { return party; }, get crew() { return crew; }, get plan() { return plan; }, get online() { return online; }, get series() { return series; }, layOut, joinParty,
      get cars() { return cars; }, get onTimes() { return onTimes; }, get choice() { return choice; }, goodSide, roadTime,
      storm, sound, hum, fetchSheet, sheets, stop() { running = false; },
    },
  };
};
