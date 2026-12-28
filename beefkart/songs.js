// ==== BEEFKART's music ====
// Every song is written here as text, and sound.js plays it with its own instruments.
//
// A song has parts (which instrument, how loud, where from left to right) and sections,
// played in "order". After the last one it starts again from section number "loop".
//   Tunes: a note, its octave, a slash and its length in sixteenths. C5/4 = one beat,
//   -/4 = a rest. A bar is 16 long, and | marks where one ends.
//   chords: the harmony, a bar at a time. The rest is patterns, 16 letters to a bar:
//     bass: R = the chord's root, 3 5 7 8 = other notes of it, l = leading to the next one
//     chord: x = play it, - = keep holding, . = nothing
//     arp: digits = notes of the chord, going up
//     drums: x = hit, o = a softer hit
//   play: 'harmony' follows the lead part, a few notes lower, on notes of the chord.
// key: how far the song is from C, so the effects can match it.
// layer: the part only plays when the game asks for at least that much. The menus add one
//   on every screen, and the winning and losing songs grow with how well or badly it went.

export const SONGS = {
  // The home screen: brass, cowbell and a skipping guitar
  title: {
    bpm: 156, gain: 1.08, order: ['I', 'A', 'A2', 'B', 'A2'], loop: 1,
    parts: {
      lead: { on: 'brass', vol: 0.5, echo: 0.25 }, low: { on: 'brass', vol: 0.38, pan: -0.35, play: 'harmony' },
      comp: { on: 'uke', vol: 0.43, pan: 0.4, play: 'chord' }, organ: { on: 'organ', vol: 0.38, pan: -0.3, play: 'chord' },
      bass: { on: 'slap', vol: 0.52, play: 'bass' }, answer: { on: 'marimba', vol: 0.42, pan: 0.3, echo: 0.3 }, drums: { vol: 0.62, play: 'drums' },
    },
    patterns: { low: 'lead', comp: '..x...x...x...x.', organ: '..x...x...x...x.', bass: 'R...5...R...5.l.', drums: { k: 'x.......x.o.....', s: '....x.......x..o', h: 'x.x.x.x.x.x.x.x.', b: 'x..x..x...x.x...' } },
    I: { chords: 'C | G7', bass: 'R.R.R.R.R...R...', comp: '................', organ: 'x---------------', drums: { k: 'x.xxx.x.x...x...', s: 'x.xxx.x.x.xxxxxx', x: 'x...............' },
      lead: 'C5/2 C5/1 C5/1 C5/2 E5/2 G5/2 E5/2 G5/4 | A5/2 G5/2 F5/2 D5/2 G5/4 -/4' },
    A: { chords: 'C | C | F | G | C | A7 | Dm G | C',
      lead: 'G4/2 C5/2 E5/2 C5/2 G5/4 E5/2 G5/2 | -/2 E5/2 D5/2 C5/2 D5/4 E5/4 | A4/2 C5/2 F5/2 C5/2 A5/4 F5/2 A5/2 | G5/2 F5/2 D5/2 B4/2 G4/4 -/4 | G4/2 C5/2 E5/2 C5/2 G5/4 E5/2 G5/2 | A5/4 G5/2 E5/2 C#5/4 E5/4 | F5/2 E5/2 D5/2 F5/2 G5/2 F5/2 D5/2 B4/2 | C5/4 G4/2 G4/2 C5/4 -/4' },
    A2: { chords: 'C | C | F | G | C | A7 | Dm G | C',
      lead: 'G4/2 C5/2 E5/2 C5/2 G5/4 E5/2 G5/2 | -/2 E5/2 D5/2 C5/2 D5/4 E5/4 | A4/2 C5/2 F5/2 C5/2 A5/4 F5/2 A5/2 | G5/2 F5/2 D5/2 B4/2 G4/4 -/4 | G4/2 C5/2 E5/2 C5/2 G5/4 C6/4 | A5/4 G5/2 E5/2 C#5/4 E5/4 | F5/2 E5/2 D5/2 F5/2 G5/2 A5/2 B5/2 G5/2 | C6/4 G5/2 G5/2 C6/4 -/4',
      answer: '-/16 | -/16 | -/16 | -/8 G6/2 F6/2 D6/2 B5/2 | -/16 | -/16 | -/16 | -/12 E6/2 G6/2' },
    B: { chords: 'F | C | F | C | F | E7 Am | D7 | G7', bass: 'R...8...5...8...',
      lead: 'C5/6 A4/2 F5/4 A5/4 | G5/6 E5/2 C5/8 | A5/2 A5/2 G5/2 F5/2 A5/4 C6/4 | G5/8 -/4 G5/2 G5/2 | A5/6 G5/2 F5/4 C5/4 | E5/4 G#5/4 A5/8 | F#5/2 F#5/2 E5/2 D5/2 F#5/4 A5/4 | G5/2 B4/2 D5/2 F5/2 G5/2 -/2 G5/2 -/2',
      answer: '-/16 | -/8 E6/2 G6/2 E6/2 C6/2 | -/16 | -/4 C6/2 E6/2 G6/4 -/4 | -/16 | -/16 | -/16 | -/16' },
  },

  // The menus: starts with just a marimba and a bass, and fills up on the way to a race
  menu: {
    bpm: 116, swing: 0.58, key: 5, gain: 0.95, order: ['A', 'A', 'B', 'A'], loop: 0,
    parts: {
      lead: { on: 'marimba', vol: 0.48, echo: 0.3 }, bass: { on: 'upright', vol: 0.63, play: 'bass' },
      shaker: { vol: 0.71, play: 'drums', layer: 1 }, keys: { on: 'epiano', vol: 0.38, pan: -0.3, play: 'chord', layer: 1 },
      drums: { vol: 0.6, play: 'drums', layer: 2 }, uke: { on: 'uke', vol: 0.34, pan: 0.4, play: 'chord', layer: 2 },
      flute: { on: 'flute', vol: 0.3, pan: 0.2, echo: 0.4, layer: 3 }, claps: { vol: 0.63, play: 'drums', layer: 3 },
      strings: { on: 'strings', vol: 0.22, play: 'chord', layer: 4 }, brass: { on: 'brass', vol: 0.43, pan: -0.2, play: 'chord', layer: 5 }, top: { vol: 0.55, play: 'drums', layer: 5 },
    },
    patterns: {
      bass: 'R..R..5.R..R..l.', keys: 'x-----x---..x---', uke: '..x...x...x..xx.', strings: 'x---------------', brass: '................|..x..x..........',
      shaker: { t: 'x.o.x.o.x.o.x.o.', w: '......x.....x...' }, drums: { k: 'x..o..x.x..o....', r: '....x.......x...', h: '..x...x...x...x.' }, claps: { c: '....x.......x...' }, top: { o: '..x...x...x...x.', b: 'x..x..x...x.x...' },
    },
    A: { chords: 'Fmaj7 | Dm7 | Gm7 | C7 | Fmaj7 | Dm7 | Bbmaj7 | C7',
      lead: 'A4/2 C5/4 A4/2 F4/2 A4/2 C5/4 | D5/2 C5/4 A4/2 F4/4 -/4 | Bb4/2 D5/4 Bb4/2 G4/2 Bb4/2 D5/4 | E5/2 D5/4 C5/2 G4/4 -/4 | A4/2 C5/4 A4/2 F4/2 A4/2 E5/4 | D5/2 C5/4 A4/2 D5/4 -/4 | F5/2 D5/4 Bb4/2 D5/2 F5/2 A5/4 | G5/4 E5/4 C5/4 -/4',
      flute: 'F6/8 A6/8 | D6/12 -/4 | D6/8 F6/8 | E6/12 -/4 | A6/8 G6/8 | F6/12 -/4 | F6/8 D6/8 | E6/4 G6/4 C6/4 -/4' },
    B: { chords: 'Bbmaj7 | C7 | Am7 | Dm7 | Gm7 | C7 | Fmaj7 | C7',
      lead: 'D5/6 F5/2 D5/8 | E5/6 G5/2 E5/8 | C5/2 E5/2 G5/4 E5/4 C5/4 | D5/2 F5/2 A5/4 F5/8 | G5/4 F5/2 D5/2 Bb4/4 D5/4 | E5/4 D5/2 C5/2 Bb4/4 G4/4 | A4/4 C5/4 F5/8 | G4/4 Bb4/4 C5/4 -/4',
      flute: '-/8 A5/4 Bb5/4 | -/8 Bb5/4 C6/4 | -/12 G5/4 | -/8 A5/2 C6/2 D6/4 | Bb5/8 D6/8 | C6/8 E6/8 | F6/12 -/4 | E6/4 D6/4 C6/4 -/4' },
  },

  // Diet Meadows: a barn dance with fiddle, banjo and harmonica
  farm: {
    bpm: 152, key: -5, gain: 1.18, order: ['A', 'A2', 'B', 'A2', 'C'], loop: 0,
    parts: {
      lead: { on: 'fiddle', vol: 0.50, echo: 0.2 }, second: { on: 'fiddle', vol: 0.40, pan: -0.4, play: 'harmony' }, harp: { on: 'harmonica', vol: 0.40, pan: 0.15, echo: 0.25 },
      banjo: { on: 'banjo', vol: 0.50, pan: 0.45, play: 'arp' }, guitar: { on: 'uke', vol: 0.48, pan: -0.4, play: 'chord' }, bass: { on: 'upright', vol: 0.62, play: 'bass' }, drums: { vol: 0.55, play: 'drums' },
    },
    patterns: { banjo: '0213021302130213', guitar: '....x.......x...', bass: 'R.......5.......', drums: { k: 'x.......x.......', r: 'o.oox.ooo.oox.oo', w: '..............x.' } },
    A: { chords: 'G | G | C | G | Em | C | A7 | D',
      lead: 'D5/2 G5/2 B5/2 A5/1 G5/1 D5/2 G5/2 B5/4 | A5/2 G5/2 E5/2 D5/2 G5/4 -/2 D5/2 | E5/2 G5/2 C6/2 B5/1 A5/1 G5/2 E5/2 G5/4 | D5/2 E5/2 D5/2 B4/2 G4/4 -/4 | E5/2 G5/2 B5/2 A5/1 G5/1 E5/2 G5/2 B5/4 | C6/2 B5/2 G5/2 E5/2 C5/4 E5/4 | C#5/2 E5/2 A5/2 E5/2 G5/2 E5/2 C#5/2 E5/2 | D5/4 F#5/4 A5/4 -/4' },
    A2: { chords: 'G | G | C | G | C | G | D7 | G', second: 'lead',
      lead: 'D5/2 G5/2 B5/2 A5/1 G5/1 D5/2 G5/2 B5/4 | A5/2 G5/2 E5/2 D5/2 G5/4 -/2 D5/2 | E5/2 G5/2 C6/2 B5/1 A5/1 G5/2 E5/2 G5/4 | B5/2 A5/2 G5/2 E5/2 D5/4 G5/4 | E5/2 E5/2 G5/2 E5/2 C6/4 G5/4 | B5/2 B5/2 A5/2 G5/2 D5/4 B4/4 | A4/2 D5/2 F#5/2 A5/2 C6/2 A5/2 F#5/2 D5/2 | G5/4 D5/2 D5/2 G5/4 -/4' },
    B: { chords: 'C | G | C | G | Am | Em | D | D7', bass: 'R...5...8...5...',
      harp: 'E5/6 G5/2 E5/8 | D5/6 G5/2 B4/8 | E5/4 G5/4 C6/6 G5/2 | B5/12 -/4 | A5/6 E5/2 C5/4 E5/4 | G5/6 E5/2 B4/8 | A4/2 D5/2 F#5/2 A5/2 F#5/4 A5/4 | D5/2 -/2 D5/2 -/2 F#5/2 E5/2 D5/4' },
    C: { chords: 'Em | C | G | D | Em | C | D7 | D7', guitar: '..x...x...x...x.', drums: { k: 'x...x...x...x...', c: '....x.......x...', r: 'o.oox.ooo.oox.oo' }, // clap along
      lead: 'B5/4 G5/2 B5/2 E5/4 -/4 | C6/4 G5/2 C6/2 E5/4 -/4 | B5/4 G5/2 B5/2 D5/4 -/4 | A5/4 F#5/2 A5/2 D5/4 -/4 | B5/2 B5/2 A5/2 G5/2 E5/4 G5/4 | C6/2 C6/2 B5/2 A5/2 G5/4 E5/4 | F#5/2 A5/2 C6/2 A5/2 F#5/2 A5/2 D5/2 F#5/2 | A5/2 -/2 A5/2 -/2 A5/2 B5/2 C6/2 C#6/2',
      harp: '-/12 E6/2 D6/2 | -/12 E6/2 G6/2 | -/12 D6/2 B5/2 | -/12 D6/2 A5/2 | -/16 | -/16 | -/16 | -/16' },
  },

  // Picnic Park: steel drums, ukulele and someone whistling
  cookout: {
    bpm: 138, up: 2, key: 2, gain: 1, order: ['A', 'A2', 'B', 'A2', 'C'], loop: 0,
    parts: {
      lead: { on: 'steel', vol: 0.45, echo: 0.25 }, second: { on: 'steel', vol: 0.34, pan: -0.4, play: 'harmony' }, tune: { on: 'whistle', vol: 0.34, echo: 0.35 },
      uke: { on: 'uke', vol: 0.53, pan: 0.4, play: 'chord' }, mallets: { on: 'marimba', vol: 0.3, pan: -0.35, play: 'arp' }, bass: { on: 'upright', vol: 0.60, play: 'bass' }, drums: { vol: 0.58, play: 'drums' },
    },
    patterns: { second: 'lead', uke: '..x..xx...x..xx.', mallets: '0..2..1.0..2..3.', bass: 'R..5..8.R..5..l.', drums: { k: 'x...x...x...x...', c: '....x.......x...', t: 'x.oxx.oxx.oxx.ox', w: '..x..x....x..x..' } },
    A: { chords: 'C | F | G | C | C | F | G | C',
      lead: 'E5/3 G5/3 C6/2 B5/2 G5/2 E5/4 | F5/3 A5/3 C6/2 A5/4 F5/4 | D5/3 G5/3 B5/2 A5/2 G5/2 D5/4 | E5/2 G5/2 E5/2 C5/2 E5/4 -/4 | E5/3 G5/3 C6/2 B5/2 G5/2 E5/4 | A5/3 A5/3 G5/2 F5/4 A5/4 | G5/2 F5/2 D5/2 B4/2 D5/2 F5/2 G5/2 B5/2 | C6/4 G5/4 C5/4 -/4' },
    A2: { chords: 'C | F | G | C | C | F | G | C',
      lead: 'E5/3 G5/3 C6/2 B5/2 G5/2 E5/4 | F5/3 A5/3 C6/2 A5/4 F5/4 | D5/3 G5/3 B5/2 A5/2 G5/2 D5/4 | E5/2 G5/2 E5/2 C5/2 E5/4 -/4 | E5/3 G5/3 C6/2 D6/2 C6/2 G5/4 | A5/3 C6/3 A5/2 F5/4 A5/4 | G5/3 B5/3 D6/2 B5/2 G5/2 F5/2 D5/2 | C5/2 E5/2 G5/2 C6/2 C6/4 -/4' },
    B: { chords: 'Am | F | C | G | Am | F | D7 | G', second: null, mallets: '0.1.2.1.0.1.2.1.',
      tune: 'C6/6 B5/2 A5/4 E6/4 | F6/6 E6/2 C6/8 | E6/6 D6/2 C6/4 G6/4 | D6/12 -/4 | C6/6 B5/2 A5/4 E6/4 | A6/6 G6/2 F6/4 C6/4 | F#6/4 A6/4 C7/4 A6/4 | B6/4 G6/2 G6/2 G6/4 -/4' },
    C: { chords: 'F | C | F | C | F | Em Am | Dm | G', bass: 'R...R...R...R.l.', second: null,
      tune: 'A5/2 -/2 A5/2 C6/2 F6/4 -/4 | G5/2 -/2 G5/2 C6/2 E6/4 -/4 | A5/2 -/2 A5/2 C6/2 F6/4 A6/4 | G6/8 E6/4 -/4 | -/16 | -/16 | -/16 | -/16',
      lead: '-/10 A5/2 C6/2 A5/2 | -/10 G5/2 C6/2 G5/2 | -/16 | -/8 C6/2 G5/2 E5/2 C5/2 | F5/2 A5/2 C6/2 A5/2 F5/4 A5/4 | G5/2 B5/2 G5/2 E5/2 A5/4 E5/4 | F5/2 A5/2 D6/2 A5/2 F5/4 D5/4 | G5/2 -/2 G5/2 -/2 G5/2 A5/2 B5/2 D6/2' },
  },

  // Neo Beef City: neon synths over a slapping bass
  butcher: {
    bpm: 134, gain: 1, order: ['I', 'A', 'A2', 'B', 'C', 'A2', 'B'], loop: 1,
    parts: {
      lead: { on: 'synth', vol: 0.48, echo: 0.4 }, second: { on: 'synth', vol: 0.34, pan: -0.4, play: 'harmony' }, stabs: { on: 'brass', vol: 0.48, pan: 0.3, play: 'chord', echo: 0.2 },
      arp: { on: 'pluck', vol: 0.29, pan: 0.45, play: 'arp', echo: 0.35 }, pad: { on: 'strings', vol: 0.34, pan: -0.2, play: 'chord' }, bass: { on: 'slap', vol: 0.57, play: 'bass' }, drums: { vol: 0.61, play: 'drums' },
    },
    patterns: { stabs: '..........x..x..', pad: 'x---------------', bass: 'R..R8.R..R8.7.5.', drums: { k: 'x..x..x...x.....', s: '....x.......x...', h: 'x.xxx.xxx.xxx.xx', o: '..............x.' } },
    I: { chords: 'Am | Am', pad: null, stabs: null, drums: { k: 'x...x...x...x...', h: 'x.xxx.xxx.xxx.xx' }, arp: '0123212301232123' },
    A: { chords: 'Am | Am | F | G | Am | Am | F | E7',
      lead: 'A4/2 C5/2 E5/2 D5/1 C5/1 -/2 A4/2 C5/2 D5/2 | E5/6 D5/2 C5/2 A4/2 G4/2 A4/2 | C5/2 F5/2 A5/2 G5/1 F5/1 -/2 C5/2 F5/2 G5/2 | G5/6 F5/2 D5/2 B4/2 D5/4 | A5/2 A5/2 G5/2 E5/2 -/2 C5/2 D5/2 E5/2 | A5/4 G5/2 E5/2 C5/4 A4/4 | A4/2 C5/2 F5/2 A5/2 G5/2 F5/2 E5/2 C5/2 | B4/4 G#4/4 B4/2 D5/2 E5/2 G#5/2' },
    A2: { chords: 'Am | Am | F | G | Am | Am | F G | Am', second: 'lead', arp: '0.2.1.3.0.2.1.3.',
      lead: 'A4/2 C5/2 E5/2 D5/1 C5/1 -/2 A4/2 C5/2 D5/2 | E5/6 D5/2 C5/2 A4/2 G4/2 A4/2 | C5/2 F5/2 A5/2 G5/1 F5/1 -/2 C5/2 F5/2 G5/2 | G5/6 F5/2 D5/2 B4/2 D5/4 | A5/2 A5/2 G5/2 E5/2 -/2 C5/2 D5/2 E5/2 | A5/4 C6/2 A5/2 G5/4 E5/4 | F5/2 A5/2 C6/2 A5/2 G5/2 B5/2 D6/2 B5/2 | A5/4 A5/2 G5/2 A5/4 -/4' },
    B: { chords: 'Dm | G | C | Am | Dm | E7 | Am | Am', arp: '0123432101234321', drums: { k: 'x...x...x...x...', s: '....x.......x...', h: 'x.xxx.xxx.xxx.xx', o: '..x...x...x...x.' }, bass: 'R.8.R.8.R.8.R.8.',
      lead: 'F5/6 E5/2 D5/4 A5/4 | G5/6 F5/2 D5/8 | E5/6 D5/2 C5/4 G5/4 | E5/12 -/4 | F5/4 A5/4 D6/4 C6/4 | B5/6 G#5/2 E5/8 | A5/6 E5/2 C6/4 B5/4 | A5/12 -/4' },
    C: { chords: 'Am | F | Dm | E7', stabs: null, arp: '0123212301232123', drums: { k: 'x..x..x...x.....', s: '....x.......x..x', h: 'x.xxx.xxx.xxx.xx', b: '....x..x....x..x' }, // the bass gets a turn
      lead: '-/16 | -/16 | -/8 A4/2 D5/2 F5/2 A5/2 | G#5/4 E5/4 B4/2 D5/2 E5/2 G#5/2' },
  },

  // Milky Way Raceway: bells and big strings, floating over a steady beat
  milkyway: {
    bpm: 130, up: 4, key: 4, gain: 1, order: ['I', 'A', 'A2', 'B', 'A2', 'C'], loop: 1,
    parts: {
      lead: { on: 'strings', vol: 0.45, echo: 0.35, octave: -1 }, bells: { on: 'bell', vol: 0.34, echo: 0.45, play: 'copy' }, second: { on: 'choir', vol: 0.36, pan: -0.3, play: 'chord', echo: 0.3 },
      arp: { on: 'pluck', vol: 0.30, pan: 0.45, play: 'arp', echo: 0.4 }, bass: { on: 'synthbass', vol: 0.53, play: 'bass' }, drums: { vol: 0.58, play: 'drums' },
    },
    patterns: { bells: 'lead', second: 'x---------------', arp: '0123432101234321', bass: 'R.RR..R.R.RR..8.', drums: { k: 'x...x...x...x...', c: '....x.......x...', h: '..x...x...x...x.', t: 'o.o.o.o.o.o.o.oo' } },
    I: { chords: 'C | F', bass: 'R---------------', drums: { h: '..x...x...x...x.', t: 'o.o.o.o.o.o.o.oo' } },
    A: { chords: 'C | Em | Am | F | C | Em | F | G',
      lead: 'E5/4 G5/4 C6/6 B5/2 | B5/4 G5/4 E5/8 | C5/4 E5/4 A5/6 G5/2 | A5/4 F5/4 C5/8 | E5/4 G5/4 C6/6 D6/2 | E6/6 D6/2 B5/4 G5/4 | A5/4 C6/4 A5/4 F5/4 | G5/8 B5/4 D6/4' },
    A2: { chords: 'C | Em | Am | F | C | Em | F G | C',
      lead: 'E5/4 G5/4 C6/6 B5/2 | B5/4 G5/4 E5/8 | C5/4 E5/4 A5/6 G5/2 | A5/4 F5/4 C5/8 | E5/4 G5/4 C6/6 D6/2 | E6/6 D6/2 B5/4 G5/4 | A5/4 C6/4 B5/4 D6/4 | C6/12 -/4' },
    B: { chords: 'F | G | Em | Am | F | G | C | G', drums: { k: 'x...x...x...x...', c: '....x.......x...', o: '..x...x...x...x.', t: 'o.o.o.o.o.o.o.oo', x: 'x...............|................|................|................' },
      lead: 'A5/2 A5/2 -/2 G5/2 A5/4 C6/4 | B5/2 B5/2 -/2 A5/2 B5/4 D6/4 | E6/4 D6/2 B5/2 G5/4 B5/4 | C6/6 B5/2 A5/8 | A5/2 A5/2 -/2 G5/2 A5/4 C6/4 | B5/2 B5/2 -/2 A5/2 B5/2 C6/2 D6/4 | E6/6 D6/2 C6/4 G5/4 | D6/4 B5/4 G5/4 -/4' },
    C: { chords: 'Am | Em | F | C | Am | Em | F | G', bass: 'R---------------', drums: { h: 'x...x...x...x...', t: 'o.o.o.o.o.o.o.oo' }, // drifting for a moment
      lead: 'C6/8 A5/8 | B5/8 G5/8 | A5/6 G5/2 F5/8 | G5/12 -/4 | C6/8 E6/8 | D6/8 B5/8 | A5/4 C6/4 F6/8 | D6/8 B5/8' },
  },

  // Finishing well. First place gets all of it, second and third a smaller band
  win: {
    bpm: 138, gain: 1.05, order: ['I', 'A'], loop: 1,
    parts: {
      lead: { on: 'brass', vol: 0.5, echo: 0.25 }, low: { on: 'brass', vol: 0.40, pan: -0.35, play: 'harmony', layer: 2 }, choir: { on: 'choir', vol: 0.24, play: 'chord', layer: 3 }, bells: { on: 'bell', vol: 0.26, pan: 0.35, play: 'copy', layer: 3 },
      comp: { on: 'uke', vol: 0.43, pan: 0.4, play: 'chord' }, bass: { on: 'slap', vol: 0.55, play: 'bass' }, drums: { vol: 0.62, play: 'drums' }, more: { vol: 0.6, play: 'drums', layer: 3 },
    },
    patterns: { low: 'lead', bells: 'lead', choir: 'x---------------', comp: '..x...x...x...x.', bass: 'R...5...R...5.l.', drums: { k: 'x.......x.......', s: '....x.......x.oo', h: 'x.x.x.x.x.x.x.x.' }, more: { b: 'x..x..x...x.x...', x: 'x...............|................|................|................' } },
    I: { chords: 'C | F G | C', bass: 'R...R...R...R...', comp: null, drums: { k: 'x...x...x...x...', s: 'x.xxx.x.x.x.xxxx', x: '................|................|x...............' },
      lead: 'G4/2 G4/1 G4/1 C5/2 E5/2 G5/4 E5/2 G5/2 | A5/4 F5/2 A5/2 B5/4 G5/2 B5/2 | C6/8 G5/2 G5/2 C6/4' },
    A: { chords: 'F | G | Em | Am | F | G | C | C',
      lead: 'A5/4 F5/2 A5/2 C6/4 A5/4 | B5/4 G5/2 B5/2 D6/4 B5/4 | G5/2 G5/2 B5/2 G5/2 E5/4 G5/4 | A5/6 G5/2 E5/8 | F5/2 A5/2 C6/2 A5/2 F5/4 A5/4 | G5/2 B5/2 D6/2 B5/2 G5/4 B5/4 | C6/4 G5/2 E5/2 G5/2 E5/2 C5/2 E5/2 | C5/4 E5/2 G5/2 C6/4 -/4' },
  },

  // Finishing badly: a sad trombone, then a clarinet feeling sorry for itself
  lose: {
    bpm: 96, key: 3, gain: 1.35, order: ['I', 'A'], loop: 1,
    parts: {
      horn: { on: 'trombone', vol: 0.55 }, lead: { on: 'clarinet', vol: 0.46, echo: 0.3 }, bass: { on: 'tuba', vol: 0.7, play: 'bass' }, comp: { on: 'uke', vol: 0.48, pan: 0.3, play: 'chord' },
      cry: { on: 'strings', vol: 0.34, play: 'chord', layer: 2 }, drums: { vol: 0.42, play: 'drums' },
    },
    patterns: { bass: 'R.......5.......', comp: '....x.......x...', cry: 'x---------------', drums: { k: 'x.......x.......', r: '....x.......x...' } },
    I: { chords: 'Cm | Cm', bass: null, comp: null, cry: null, drums: null, horn: 'Eb4/3 -/1 D4/3 -/1 Db4/3 -/1 C4/4 | C4/10 -/6' },
    A: { chords: 'Cm | Fm | G7 | Cm | Ab | Fm | G7 | Cm',
      lead: 'G4/4 C5/4 Eb5/6 D5/2 | C5/4 Ab4/4 F4/8 | B4/4 D5/4 F5/6 Eb5/2 | D5/4 C5/4 G4/8 | C5/4 Eb5/4 Ab5/6 G5/2 | F5/4 C5/4 Ab4/8 | G4/4 B4/4 D5/4 F5/4 | Eb5/4 C5/4 C5/4 -/4',
      horn: '-/16 | -/16 | -/16 | -/8 G3/4 Eb3/4 | -/16 | -/16 | -/16 | -/8 C3/6 -/2' },
  },

  // The podium: a proud march
  podium: {
    bpm: 112, up: 2, key: 2, gain: 0.9, order: ['I', 'A', 'B'], loop: 1,
    parts: {
      lead: { on: 'brass', vol: 0.5, echo: 0.35 }, low: { on: 'brass', vol: 0.42, pan: -0.35, play: 'harmony' }, strings: { on: 'strings', vol: 0.38, pan: 0.2, play: 'chord' }, choir: { on: 'choir', vol: 0.30, play: 'chord', layer: 2 },
      bells: { on: 'bell', vol: 0.28, pan: 0.4, play: 'copy', layer: 2 }, bass: { on: 'tuba', vol: 0.72, play: 'bass' }, drums: { vol: 0.6, play: 'drums' }, more: { vol: 0.41, play: 'drums', layer: 2 },
    },
    patterns: { low: 'lead', bells: 'lead', strings: 'x---------------', choir: 'x---------------', bass: 'R...5...R...5...', drums: { k: 'x.......x.......', s: 'o...xooo....xooo' }, more: { m: 'x.......x...x.x.', x: 'x...............|................|................|................' } },
    I: { chords: 'C | F G', bass: 'R.......R.......', drums: { s: 'x.xxx.x.xooooooo', m: 'x.......x.......' }, lead: 'G4/2 C5/1 C5/1 C5/2 E5/2 G5/8 | F5/2 F5/1 F5/1 F5/2 A5/2 G5/8' },
    A: { chords: 'C | G | Am | F | C | Dm | G | G7',
      lead: 'C5/4 E5/4 G5/6 E5/2 | D5/4 B4/4 G4/4 D5/4 | C5/4 E5/4 A5/6 G5/2 | F5/4 A5/4 C6/8 | G5/4 E5/4 C5/4 G5/4 | F5/4 A5/4 F5/4 D5/4 | G5/4 F5/2 D5/2 B4/4 D5/4 | G5/12 -/4' },
    B: { chords: 'F | G | C | Am | Dm | G | C | C',
      lead: 'A5/6 G5/2 F5/4 A5/4 | B5/6 A5/2 G5/4 B5/4 | C6/6 B5/2 C6/4 G5/4 | A5/8 E5/8 | F5/4 F5/2 G5/2 A5/4 D5/4 | G5/4 G5/2 A5/2 B5/4 D6/4 | C6/12 G5/4 | C6/8 -/8' },
  },
};

// ---- Reading them ----
const NAMES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const pitch = (name) => NAMES[name[0]] + (name[1] === '#' ? 1 : name[1] === 'b' ? -1 : 0);
export const midi = (note) => { const [, name, octave] = note.match(/^([A-G][#b]?)(\d)$/); return pitch(name) + 12 * (+octave + 1); };
const chordNotes = (name) => {
  const [, root, kind] = name.match(/^([A-G][#b]?)(.*)$/), r = pitch(root);
  return { root: ((r % 12) + 12) % 12, steps: { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11] }[kind] };
};
const bars = (text) => text.split('|').map((bar) => bar.trim());

// Turns a song into a list of notes: when (in sixteenths), which part, pitch, how long, how loud
export const compile = (song) => {
  const notes = [], starts = [];
  let at = 0;
  for (const name of song.order) {
    const section = song[name], harmony = bars(section.chords).map((bar) => bar.split(/\s+/).map(chordNotes)), count = harmony.length;
    starts.push(at);
    const chordAt = (step) => { const bar = harmony[Math.floor(step / 16) % count]; return bar[Math.floor((step % 16) / (16 / bar.length))]; };
    const inWindow = (chord, low) => chord.steps.map((s) => low + (((chord.root + s - low) % 12) + 12) % 12).sort((a, b) => a - b); // the chord's notes from "low" up, so chords stay close together
    const tune = (text) => {
      let step = 0;
      return text.split(/[\s|]+/).filter(Boolean).flatMap((word) => { const [note, long] = word.split('/'), from = step; step += +long; return note === '-' ? [] : [{ step: from, note: midi(note), long: +long }]; });
    };
    for (const [part, { play = 'tune', octave = 0 }] of Object.entries(song.parts)) {
      const pattern = part in section ? section[part] : song.patterns[part];
      if (!pattern) continue;
      const put = (step, note, long, loud = 1) => notes.push({ at: at + step, part, note: note + (song.up || 0) + octave * 12, long, loud });
      if (play === 'tune') for (const n of tune(pattern)) put(n.step, n.note, n.long);
      else if (play === 'copy') { if (section[pattern]) for (const n of tune(section[pattern])) put(n.step, n.note, n.long); }
      else if (play === 'harmony') {
        if (section[pattern]) for (const n of tune(section[pattern])) { // the nearest note of the chord that's at least a third below
          const chord = chordAt(n.step);
          let low = n.note - 3;
          while (!chord.steps.some((s) => (((chord.root + s - low) % 12) + 12) % 12 === 0)) low--;
          put(n.step, low, n.long);
        }
      } else if (play === 'drums') {
        for (const [drum, text] of Object.entries(pattern)) { const lines = bars(text); for (let s = 0; s < count * 16; s++) { const c = lines[Math.floor(s / 16) % lines.length][s % 16]; if (c !== '.') notes.push({ at: at + s, part, drum, loud: c === 'o' ? 0.45 : 1 }); } }
      } else {
        const lines = bars(pattern), letter = (s) => (s < count * 16 ? lines[Math.floor(s / 16) % lines.length][s % 16] : '.');
        for (let s = 0; s < count * 16; s++) {
          const c = letter(s);
          if (c === '.' || c === '-') continue;
          let long = 1;
          while (letter(s + long) === '-' && chordAt(s + long) === chordAt(s)) long++;
          const chord = chordAt(s);
          if (play === 'chord') { for (const n of inWindow(chord, 59)) put(s, n, long === 1 ? 1.6 : long, 1 / Math.sqrt(chord.steps.length)); }
          else if (play === 'arp') { const tones = inWindow(chord, 67); put(s, tones[+c % tones.length] + 12 * Math.floor(+c / tones.length), 2); }
          else { // bass
            while (long === 1 && letter(s + long) === '.' && long < 3) { long++; if (letter(s + long) !== '.') break; }
            const low = 36 + ((chord.root - 0 + 12) % 12) - (chord.root > 8 ? 12 : 0), next = chordAt((s + 4) % (count * 16)).root;
            const third = chord.steps[1], step = { R: 0, 3: third, 5: 7, 7: chord.steps[3] || (third === 3 ? 10 : 9), 8: 12 }[c];
            put(s, c === 'l' ? low + (((next - chord.root + 18) % 12) - 6) - 1 : low + step, long);
          }
        }
      }
    }
    at += count * 16;
  }
  return { notes: notes.sort((a, b) => a.at - b.at), steps: at, loop: starts[song.loop || 0] };
};
