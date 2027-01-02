// ==== BEEFKART's music ====
// Every song is written here as text, and sound.js plays it with its own instruments.
//
// A song has parts (which instrument, how loud, where from left to right) and sections,
// played in "order". After the last one it starts again from section number "loop".
//   Tunes: a note, its octave, a slash and its length in sixteenths. C5/4 = one beat,
//   -/4 = a rest, ~/4 = keep holding the last note. A bar is 16 long, and | marks where one ends.
//   chords: the harmony, a bar at a time. The rest is patterns, 16 letters to a bar:
//     bass: R = the chord's root, 3 5 7 8 = other notes of it, l = leading to the next one
//     chord: x = play it, - = keep holding, . = nothing
//     arp: digits = notes of the chord, going up
//     drums: x = hit, o = a softer hit, a comma = barely there
//   play: 'harmony' follows the lead part, a few notes lower, on notes of the chord.
// key: how far the song is from C, so the effects can match it.
// dirt: the part is pushed until it starts to break up, which glues drums together.
// swing: how late every other sixteenth is (0.5 = not at all). shuffle: the same for eighths.
// tape: the song plays from an old tape that wavers in pitch, and sounds a little dull.
// pump: the part ducks under every kick drum and swells back.
// ghost: how loud the part's commas are (0.2 if it doesn't say).
// wail: long notes start with a big swoop.
// louder: a section with few instruments can be turned up, so it doesn't drop away next to the
//   others. Its bass stays as it is, since that's not what a small speaker is missing.
// voices: how many notes of a rich chord to play. The most colorful ones come first, since the
//   bass already has the root.
// layer: the part only plays when the game asks for at least that much. The menus add one
//   on every screen, and the winning and losing songs grow with how well or badly it went.
// places: the same song, played a little differently in each part of a track. as: who plays a part there,
//   each with how loud and how many half steps up. hits: the same for a drum. tone: everything above this
//   pitch is duller. room: how much you hear the walls. echo: more or less of it than usual. door: how dull
//   it gets for a moment on the way in.

export const SONGS = {
  // The home screen: an easygoing shuffle for a brass section
  title: {
    bpm: 127, shuffle: 0.6, gain: 1.25, order: ['A', 'A2', 'B', 'A2'], loop: 0,
    parts: {
      lead: { on: 'brass', vol: 0.5, echo: 0.25 }, low: { on: 'brass', vol: 0.31, pan: -0.35, play: 'harmony' },
      comp: { on: 'uke', vol: 0.51, pan: 0.4, play: 'chord' }, keys: { on: 'epiano', vol: 0.36, pan: -0.3, play: 'chord' },
      bass: { on: 'upright', vol: 0.49, play: 'bass' }, answer: { on: 'marimba', vol: 0.36, pan: 0.3, echo: 0.3 }, drums: { vol: 0.46, play: 'drums' },
    },
    patterns: { comp: '....x.......x...', keys: 'x---------------', bass: 'R.......5.....l.', drums: { k: 'x.......x.......', r: '....x.......x...', t: 'x...x.o.x...x.o.' } },
    A: { chords: 'C | Gm7 C7 | F | Fm6 | Em7 A7 | Dm7 G7 | C | Dm7 G7',
      lead: 'G4/4 C5/4 E5/6 D5/2 | D5/6 C5/2 Bb4/4 G4/4 | A4/4 C5/4 F5/6 E5/2 | D5/6 C5/2 Ab4/8 | G4/4 B4/4 C#5/4 E5/4 | F5/6 E5/2 D5/4 B4/4 | C5/10 -/6 | -/16',
      answer: '-/16 | -/16 | -/16 | -/16 | -/16 | -/16 | -/8 G5/2 A5/2 G5/2 E5/2 | D5/4 -/12' },
    A2: { chords: 'C | Gm7 C7 | F | Fm6 | Em7 A7 | Dm7 | Ab Bb | C', low: 'lead',
      lead: 'G4/4 C5/4 E5/6 D5/2 | D5/6 C5/2 Bb4/4 G4/4 | A4/4 C5/4 F5/6 E5/2 | D5/6 C5/2 Ab4/8 | G4/4 B4/4 C#5/4 E5/4 | F5/4 A5/4 F5/4 D5/4 | Eb5/6 C5/2 F5/6 D5/2 | C5/12 -/4' },
    B: { chords: 'F | F#dim | C/G | A7 | Dm7 | G7 | C | G7',
      lead: 'C5/2 F5/2 A5/8 -/4 | C5/2 F#5/2 A5/8 -/4 | C5/2 E5/2 G5/8 -/4 | C#5/2 E5/2 G5/8 -/4 | F5/4 A5/4 F5/4 D5/4 | G5/6 F5/2 D5/8 | E5/12 -/4 | -/16',
      answer: '-/12 C6/2 A5/2 | -/12 C6/2 A5/2 | -/12 C6/2 G5/2 | -/12 A5/2 E5/2 | -/16 | -/16 | -/8 E5/2 G5/2 C6/2 E6/2 | D6/4 -/12' },
  },

  // The menus: one cool little groove that starts with a kalimba, a bass and a finger snap,
  // and fills up on the way to a race
  menu: {
    bpm: 110, swing: 0.6, key: 5, gain: 1.0, order: ['A', 'A', 'B', 'A', 'A', 'B2'], loop: 0,
    parts: {
      lead: { on: 'kalimba', vol: 0.62, echo: 0.4 }, bass: { on: 'sub', vol: 0.50, play: 'bass' }, snaps: { vol: 0.95, play: 'drums', echo: 0.2 },
      drops: { vol: 1.00, play: 'drums', layer: 1, pan: 0.4, echo: 0.5 }, keys: { on: 'epiano', vol: 0.53, pan: -0.3, play: 'chord', layer: 1, echo: 0.2 },
      drums: { vol: 0.62, play: 'drums', layer: 2 }, glass: { on: 'glass', vol: 0.25, pan: 0.5, play: 'arp', layer: 2, echo: 0.5 },
      voices: { on: 'ooh', vol: 0.64, pan: -0.15, play: 'chord', layer: 3, echo: 0.35 }, clav: { on: 'clav', vol: 0.67, pan: 0.35, play: 'chord', layer: 4 },
      flute: { on: 'flute', vol: 0.33, pan: 0.2, echo: 0.5, layer: 4 }, brass: { on: 'brass', vol: 0.54, pan: -0.25, play: 'chord', layer: 5 }, top: { vol: 0.5, play: 'drums', layer: 5 },
    },
    patterns: {
      bass: 'R..R......8.7.5.|R..R........5.l.', keys: 'x-----..........|......x---......', glass: '0...2...4...3...|1...3...4...2...', voices: '................|....x..x..x-----', clav: '...x..x....x..x.|..x...x....x.x..', brass: '................|..........x..x..',
      snaps: { f: '....x.......x...' }, drops: { q: '..........x.....|......x.......o.', t: 'o.o.o.o.o.o.o.o.' }, drums: { k: 'x..x......x.....', r: '....x.......x...', h: '..x...x...x..xx.' }, top: { o: '..x...x...x...x.', c: '....x.......x...', w: '.......o..x.....' },
    },
    A: { chords: 'Fm7 | Bb9 | Fm7 | Bb9',
      lead: 'C5/3 Eb5/3 F5/4 -/2 Eb5/2 C5/2 | D5/6 -/10 | C5/3 Eb5/3 F5/4 -/2 Ab5/2 F5/2 | G5/3 F5/3 D5/4 -/6',
      flute: '-/16 | -/8 F5/4 G5/2 Ab5/2 | -/16 | -/16' },
    B: { chords: 'Dbmaj7 | Eb6 | Fm9 | Fm9',
      lead: 'F5/6 Eb5/2 C5/8 | G5/6 F5/2 Eb5/8 | Ab5/3 G5/3 Eb5/6 -/4 | -/8 C5/2 Eb5/2 C5/4',
      flute: 'Ab5/16 | Bb5/16 | C6/12 -/4 | -/16' },
    B2: { chords: 'Dbmaj7 | Eb6 | C7 | C7',
      lead: 'F5/6 Eb5/2 C5/8 | G5/6 F5/2 Eb5/8 | G5/3 E5/3 C5/6 -/4 | -/16',
      flute: 'Ab5/16 | Bb5/16 | Bb5/8 G5/8 | -/16' },
  },

  // The last stretch of Ribeye Rodeo: eight seconds on a bull. A galloping hoedown in E minor, where the whistled tune's big
  // leap comes back on a fiddle in threes, the chorus keeps falling into the wrong key, and the floor drops out in the middle
  arena: {
    bpm: 168, key: 4, gain: 1.0, order: ['I', 'A', 'A2', 'B', 'C', 'A2', 'B2'], loop: 1,
    parts: {
      lead: { on: 'fiddle', vol: 0.66, echo: 0.2 }, low: { on: 'harmonica', vol: 0.36, pan: -0.35, play: 'harmony' }, horns: { on: 'brass', vol: 0.6, pan: -0.1, echo: 0.2 }, deep: { on: 'trombone', vol: 0.42, pan: 0.3, play: 'harmony' }, guitar: { on: 'twang', vol: 0.66, pan: 0.3, echo: 0.25 },
      banjo: { on: 'banjo', vol: 0.3, pan: 0.45, play: 'arp' }, hey: { on: 'choir', vol: 0.62, pan: -0.2, play: 'chord', voices: 3, echo: 0.3 }, bass: { on: 'tuba', vol: 0.62, play: 'bass' }, slap: { on: 'slap', vol: 0.36, play: 'bass' }, drums: { vol: 0.52, play: 'drums' },
    },
    patterns: { bass: 'R...5...R...5.l.', slap: 'R...5...R...5.l.', banjo: '0.2.1.3.0.2.1.3.', drums: { k: 'x.......x.......', g: '....x.......x...', t: 'x.xxx.xxx.xxx.xx', w: '......o.......o.' } },
    I: { louder: 1.25, chords: 'Em | B7', lead: '', banjo: '................', bass: 'R.......R.......|R.R.R.R.R.R.R.l.', slap: '................', hey: '................|............x...', drums: { m: 'x.....x.x.....x.|x.x.x.x.x.x.x.x.', u: '................|x.x.x.x.xxxxxxxx' },
      guitar: 'E4/2 E4/1 E4/1 G4/2 E4/2 B4/4 A4/4 | F#4/2 F#4/1 F#4/1 A4/2 F#4/2 B4/4 D#5/4' },
    A: { chords: 'Em | Em | C | B7 | Em | G | F | B7',
      lead: 'E5/6 B5/6 A5/4 | G5/4 F#5/4 E5/8 | G5/6 E5/6 C5/4 | D#5/12 -/4 | E5/6 B5/6 D6/4 | B5/4 A5/4 G5/8 | A5/6 F5/6 C5/4 | B4/12 -/4',
      guitar: '-/16 | -/8 B3/2 E4/2 G4/4 | -/16 | -/4 B4/2 A4/2 F#4/2 D#4/2 B3/4 | -/16 | -/8 D4/2 G4/2 B4/4 | -/16 | -/4 B4/2 A4/2 F#4/2 D#4/2 B3/4' },
    A2: { louder: 1.05, chords: 'Em | Em | C | B7 | Em | G | F | B7', low: 'lead', hey: '................|........x...x...|................|........x...x...',
      lead: 'E5/6 B5/6 A5/4 | G5/4 F#5/4 E5/8 | G5/6 E5/6 C5/4 | D#5/12 -/4 | E5/6 B5/6 D6/4 | B5/4 D6/4 G6/8 | F6/6 C6/6 A5/4 | B5/12 -/4',
      guitar: '-/16 | -/8 B3/2 E4/2 G4/4 | -/16 | -/4 B4/2 A4/2 F#4/2 D#4/2 B3/4 | -/16 | -/8 D4/2 G4/2 B4/4 | -/16 | -/4 B4/2 A4/2 F#4/2 D#4/2 B3/4' },
    B: { louder: 1.1, chords: 'C | Ab | Fm | G | C | Ab | Bb | B7', deep: 'horns', hey: 'x...............|................|x...............|................', drums: { k: 'x...x...x...x...', g: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', x: 'x...............|................|................|................' },
      horns: 'G4/6 C5/6 E5/4 | Eb5/12 C5/4 | Ab4/6 C5/6 F5/4 | D5/12 -/4 | G4/6 C5/6 G5/4 | Eb5/12 C5/4 | D5/6 F5/6 Bb5/4 | B5/12 -/4',
      guitar: '-/16 | -/8 Ab4/2 Eb4/2 C4/4 | -/16 | -/4 D4/2 G4/2 B4/4 G4/4 | -/16 | -/8 Ab4/2 Eb4/2 C4/4 | -/16 | -/4 F#4/2 A4/2 B4/2 D#5/2 F#5/4' },
    C: { louder: 1.25, chords: 'Em | Em | F | F | Em | Em | Bb | B7', banjo: '................', bass: 'R.....R...R.....', slap: 'R.....R...R.....', drums: { k: 'x.....x...x.....', g: '........x.......', u: '..............xx', m: 'x...............' }, hey: '................|........x.......|................|........x.......', // he's spinning: three hits to a bar, and a tune going round in a circle
      guitar: 'E4/6 G4/4 Bb4/6 | A4/6 G4/4 E4/6 | F4/6 A4/4 C5/6 | B4/6 A4/4 F4/6 | E4/6 G4/4 Bb4/6 | A4/6 G4/4 E4/6 | F4/6 Bb4/4 D5/6 | D#5/4 F#5/4 B5/8',
      lead: '-/16 | -/16 | -/16 | -/16 | E5/16 | G5/16 | Bb5/16 | B5/12 -/4' },
    B2: { louder: 1.1, chords: 'C | Ab | Fm | G | C | Ab | F | B7', deep: 'horns', hey: 'x...............|................|x...............|................', drums: { k: 'x...x...x...x...', g: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', x: 'x...............|................|................|................' },
      horns: 'G4/6 C5/6 E5/4 | Eb5/12 C5/4 | Ab4/6 C5/6 F5/4 | D5/12 -/4 | G4/6 C5/6 G5/4 | Ab5/12 Eb5/4 | A5/6 F5/6 C5/4 | D#5/4 F#5/4 B5/8',
      lead: '-/16 | -/8 C6/4 Ab5/4 | -/16 | -/8 B5/4 D6/4 | -/16 | -/8 C6/4 Eb6/4 | -/16 | -/16',
      guitar: '-/16 | -/8 Ab4/2 Eb4/2 C4/4 | -/16 | -/4 D4/2 G4/2 B4/4 G4/4 | -/16 | -/8 Ab4/2 Eb4/2 C4/4 | -/16 | B3/2 D#4/2 F#4/2 A4/2 B4/8' },
  },

  // Diet Meadows: a barn dance with fiddle, banjo and harmonica
  farm: {
    bpm: 152, key: -5, gain: 1.28, order: ['A', 'A2', 'B', 'A2', 'C'], loop: 0,
    parts: {
      lead: { on: 'fiddle', vol: 0.50, echo: 0.2 }, second: { on: 'fiddle', vol: 0.40, pan: -0.4, play: 'harmony' }, harp: { on: 'harmonica', vol: 0.40, pan: 0.15, echo: 0.25 },
      banjo: { on: 'banjo', vol: 0.50, pan: 0.45, play: 'arp' }, guitar: { on: 'uke', vol: 0.48, pan: -0.4, play: 'chord' }, bass: { on: 'upright', vol: 0.62, play: 'bass' }, drums: { vol: 0.55, play: 'drums' },
    },
    patterns: { banjo: '0213021302130213', guitar: '....x.......x...', bass: 'R.......5.......', drums: { k: 'x.......x.......', r: 'o.oox.ooo.oox.oo', w: '..............x.' } },
    A: { chords: 'G | G | C | G | Em | C | A7 | D',
      lead: 'D5/2 G5/2 B5/2 A5/1 G5/1 D5/2 G5/2 B5/4 | A5/2 G5/2 E5/2 D5/2 G5/4 -/2 D5/2 | E5/2 G5/2 C6/2 B5/1 A5/1 G5/2 E5/2 G5/4 | D5/2 E5/2 D5/2 B4/2 G4/4 -/4 | E5/2 G5/2 B5/2 A5/1 G5/1 E5/2 G5/2 B5/4 | C6/2 B5/2 G5/2 E5/2 C5/4 E5/4 | C#5/2 E5/2 A5/2 E5/2 G5/2 E5/2 C#5/2 E5/2 | D5/4 F#5/4 A5/4 -/4' },
    A2: { chords: 'G | G | C | G | C | G | D7 | G', second: 'lead',
      lead: 'D5/2 G5/2 B5/2 A5/1 G5/1 D5/2 G5/2 B5/4 | A5/2 G5/2 E5/2 D5/2 G5/4 -/2 D5/2 | E5/2 G5/2 C6/2 B5/1 A5/1 G5/2 E5/2 G5/4 | B5/2 A5/2 G5/2 E5/2 D5/4 G5/4 | E5/2 E5/2 G5/2 E5/2 C6/4 G5/4 | B5/2 B5/2 A5/2 G5/2 D5/4 B4/4 | A4/2 D5/2 F#5/2 A5/2 C6/2 A5/2 F#5/2 D5/2 | G5/4 D5/2 D5/2 G5/4 -/4' },
    B: { louder: 1.15, chords: 'C | G | C | G | Am | Em | D | D7', bass: 'R...5...8...5...',
      harp: 'E5/6 G5/2 E5/8 | D5/6 G5/2 B4/8 | E5/4 G5/4 C6/6 G5/2 | B5/12 -/4 | A5/6 E5/2 C5/4 E5/4 | G5/6 E5/2 B4/8 | A4/2 D5/2 F#5/2 A5/2 F#5/4 A5/4 | D5/2 -/2 D5/2 -/2 F#5/2 E5/2 D5/4' },
    C: { chords: 'Em | C | G | D | Em | C | D7 | D7', guitar: '..x...x...x...x.', drums: { k: 'x...x...x...x...', c: '....x.......x...', r: 'o.oox.ooo.oox.oo' }, // clap along
      lead: 'B5/4 G5/2 B5/2 E5/4 -/4 | C6/4 G5/2 C6/2 E5/4 -/4 | B5/4 G5/2 B5/2 D5/4 -/4 | A5/4 F#5/2 A5/2 D5/4 -/4 | B5/2 B5/2 A5/2 G5/2 E5/4 G5/4 | C6/2 C6/2 B5/2 A5/2 G5/4 E5/4 | F#5/2 A5/2 C6/2 A5/2 F#5/2 A5/2 D5/2 F#5/2 | A5/2 -/2 A5/2 -/2 A5/2 B5/2 C6/2 C#6/2',
      harp: '-/12 E6/2 D6/2 | -/12 E6/2 G6/2 | -/12 D6/2 B5/2 | -/12 D6/2 A5/2 | -/16 | -/16 | -/16 | -/16' },
  },

  // Picnic Park: a warm, lazy afternoon by the grill. A twangy guitar, a harmonica,
  // an organ on the offbeats and somebody's bongos
  cookout: {
    bpm: 126, key: 2, up: 2, gain: 1.1, order: ['A', 'A', 'B', 'A', 'C'], loop: 0,
    parts: {
      lead: { on: 'twang', vol: 0.53, echo: 0.35 }, harp: { on: 'harmonica', vol: 0.42, pan: 0.15, echo: 0.3 }, solo: { on: 'organ', vol: 0.34, pan: -0.15, echo: 0.2 },
      organ: { on: 'organ', vol: 0.58, pan: -0.4, play: 'chord' }, guitar: { on: 'uke', vol: 0.48, pan: 0.45, play: 'chord' },
      bass: { on: 'finger', vol: 0.57, play: 'bass' }, drums: { vol: 0.56, play: 'drums' }, bongos: { vol: 0.79, pan: 0.3, play: 'drums' },
    },
    patterns: { organ: '..x...x...x...x.', guitar: '....x.......x...', bass: 'R.....5.7.8...5.|R.....R.5...7.l.', drums: { k: 'x.......x.x.....', r: '....x.......x...', t: 'x.o.x.o.x.o.x.o.' }, bongos: { y: 'x..x..x...x.....|x..x..x.....x.x.', z: '............x.x.|..........x.....' } },
    A: { chords: 'Am7 | D9 | Fmaj7 | Em7 | Am7 | D9 | Fmaj7 G | Am7',
      lead: 'E5/2 G5/2 A5/4 -/2 G5/2 E5/4 | F#5/6 E5/2 D5/8 | C5/2 E5/2 A5/4 -/2 G5/2 E5/4 | G5/6 D5/2 B4/8 | E5/2 G5/2 A5/4 -/2 C6/2 A5/4 | F#5/2 A5/2 F#5/2 E5/2 D5/8 | A5/4 G5/2 F5/2 G5/2 B5/2 D6/4 | C6/6 B5/2 A5/8' },
    B: { louder: 1.35, chords: 'C | G/B | Bb6 | F/A | Abmaj7 | C/G | D9 | G7sus4 E7', // the bass walks down underneath
      harp: 'G5/4 E5/2 G5/2 C6/6 B5/2 | B5/2 A5/2 G5/2 D5/8 -/2 | F5/4 D5/2 F5/2 Bb5/6 A5/2 | A5/2 G5/2 F5/2 C5/8 -/2 | Eb5/4 C5/2 Eb5/2 Ab5/6 G5/2 | G5/2 E5/2 G5/2 C6/8 -/2 | A5/4 F#5/4 E5/4 D5/4 | G5/4 F5/4 E5/4 G#5/4', bass: 'R.....R.R...5...' },
    C: { louder: 1.6, chords: 'Am7 | D9 | Am7 | D9', organ: null, // everyone sits back for a moment
      solo: 'A4/2 C5/2 D5/2 E5/2 -/2 G5/2 E5/4 | F#5/4 D5/4 -/8 | A4/2 C5/2 D5/2 E5/2 -/2 A5/2 G5/4 | F#5/2 -/2 E5/2 -/2 D5/4 -/4' },
  },

  // Neo Beef City: city pop heard through an old tape at 2 in the morning. Big soft synths
  // that breathe with the kick, neon arpeggios, a chopped-up voice, a sax, and chords that
  // slide between faraway keys
  butcher: {
    bpm: 96, swing: 0.55, gain: 1.06, tape: 1, order: ['I', 'A', 'B', 'C', 'D', 'A2', 'C'], loop: 1,
    parts: {
      lead: { on: 'vhs', vol: 0.62, echo: 0.55 }, low: { on: 'vhs', vol: 0.3, pan: -0.35, play: 'harmony', echo: 0.4 }, reed: { on: 'reed', vol: 0.6, pan: 0.1, echo: 0.7 },
      chop: { on: 'chop', vol: 0.6, pan: 0.25, echo: 0.6 }, bells: { on: 'glass', vol: 0.4, pan: -0.4, echo: 0.8 },
      pad: { on: 'haze', vol: 0.8, play: 'chord', voices: 4, pump: true }, keys: { on: 'epiano', vol: 0.55, pan: -0.25, play: 'chord', voices: 4, echo: 0.35 }, arp: { on: 'pluck', vol: 0.36, pan: 0.45, play: 'arp', echo: 0.5, pump: true },
      bass: { on: 'synthbass', vol: 0.6, play: 'bass' }, drums: { vol: 0.62, play: 'drums' }, dust: { vol: 0.9, play: 'drums' },
    },
    patterns: {
      pad: 'x---------------', keys: 'x-----....x-....|..x---....x-....', arp: '0.2.4.3.1.3.4.2.', bass: 'R.....R...R.5...|R.....R...8.7.l.', dust: { v: 'x...............' },
      drums: { k: 'x.....x...x.....|x.....x..x......', g: '....x.......x...', t: 'x.o.x.o.x.o.x.oo' },
    },
    I: { louder: 1.2, chords: 'Fmaj9 | G/F | Fmaj9 | G/F', keys: null, arp: '0.1.2.3.4.3.2.1.', bass: 'R---------------', drums: { k: '................|................|................|x.....x...x.....', g: '................|................|................|....x.......x.xx' },
      chop: '-/16 | -/2 G5/1 -/1 G5/1 -/1 D5/2 B4/6 -/2 | -/16 | -/2 G5/1 -/1 G5/1 -/1 B5/2 D6/6 -/2' },
    A: { chords: 'Am9 | Fmaj9 | Dbmaj9 | Ebmaj9 | Am9 | Fmaj9 | Dbmaj9 | Ebmaj9 E7#9',
      lead: 'E5/6 D5/2 C5/4 G5/4 | ~/4 E5/6 C5/2 A4/4 | Eb5/6 C5/2 F5/4 Ab5/4 | ~/2 G5/6 F5/2 D5/2 Bb4/4 | C5/2 E5/2 B5/6 A5/2 G5/4 | ~/2 A5/4 G5/2 E5/8 | F5/3 Ab5/3 C6/6 Bb5/4 | G5/6 F5/2 D5/2 G#5/6',
      chop: '-/16 | -/16 | -/16 | -/16 | -/16 | -/10 C5/1 -/1 C5/1 -/1 E5/2 | -/16 | -/16', bells: '-/16 | -/10 E6/2 C6/2 G5/2 | -/16 | -/10 F6/2 D6/2 Bb5/2 | -/16 | -/16 | -/16 | -/16' },
    B: { chords: 'Dbmaj9 | Dbmaj9 | Cm9 | F7b9 | Bbm9 | Eb9sus4 | Abmaj9 | G7#9', // the sax, on an empty street
      keys: 'x-------x-......', arp: null, bass: 'R.......R.....5.', drums: { k: 'x.........x.....', f: '....x.......x...', t: '..o...o...o...o.', u: '................|................|................|................|................|................|................|........x.x.x.xx' },
      reed: '-/4 F5/2 Ab5/2 C6/8 | ~/2 Bb5/2 Ab5/2 F5/2 Eb5/8 | -/4 Eb5/2 G5/2 Bb5/8 | ~/2 A5/2 Gb5/2 Eb5/2 A5/8 | -/4 Db5/2 F5/2 Ab5/4 C6/4 | Bb5/6 Ab5/2 F5/8 | G5/6 Eb5/2 C6/8 | B5/8 Bb5/2 F5/2 D5/4',
      bells: '-/16 | -/16 | G6/2 -/2 Eb6/2 -/10 | -/16 | F6/2 -/2 Db6/2 -/10 | -/16 | -/10 Eb6/2 G6/4 | -/16', chop: '-/16 | -/10 Ab4/1 -/1 Ab4/1 -/1 C5/2 | -/16 | -/16 | -/16 | -/10 Bb4/1 -/1 Bb4/1 -/1 Db5/2 | -/16 | -/16' },
    C: { louder: 0.85, chords: 'Abmaj9 | Bb6 | Gm9 | Cm9 | Abmaj9 | Bb6 | Dbmaj9 | E7#9', low: 'lead', // all the lights on
      arp: '0.2.4.3.1.3.4.2.|0.1.2.3.4.3.2.1.', keys: '..x..x....x..x..', bass: 'R.R.R.R.R.R.R.R.|R.R.R.R.R.R.8.l.', drums: { k: 'x...x...x...x...', g: '....x.......x...', o: '..x...x...x...x.', t: 'x.o.x.o.x.o.x.oo', u: '................|................|................|............x.xx|................|................|................|........x.x.x.xx' },
      lead: 'G5/3 C6/3 Eb6/6 D6/4 | ~/2 C6/2 Bb5/4 F5/8 | F5/3 Bb5/3 D6/6 C6/4 | ~/2 Bb5/2 G5/4 Eb5/8 | G5/3 C6/3 Eb6/4 F6/2 Eb6/2 C6/2 | D6/6 F6/2 Bb5/8 | C6/6 Ab5/2 F5/4 Eb6/4 | D6/6 B5/2 G#5/8',
      chop: '-/16 | -/10 D5/1 -/1 D5/1 -/1 F5/2 | -/16 | -/10 C5/1 -/1 C5/1 -/1 Eb5/2 | -/16 | -/10 D5/1 -/1 D5/1 -/1 F5/2 | -/16 | -/16' },
    D: { louder: 1.15, chords: 'Fmaj9 | G/F | Em7 | Am9 | Fmaj9 | G/F | Abmaj9 | Bb9sus4', // underwater, with only the voice, until the beat finds its way back
      arp: '................|................|................|................|0.1.2.3.4.3.2.1.|0.1.2.3.4.3.2.1.|0.2.4.3.1.3.4.2.|0.2.4.3.1.3.4.2.', bass: 'R---------------', drums: { k: '................|................|................|................|x.......x.......|x.......x.......|x...x...x...x...|x...x...x...x...', t: '................|................|................|................|x.o.x.o.x.o.x.oo|x.o.x.o.x.o.x.oo|x.o.x.o.x.o.x.oo|x.o.x.o.x.o.x.oo', g: '................|................|................|................|................|................|............x...|....x.......x.xx' },
      chop: '-/2 C5/1 -/1 C5/1 -/1 E5/2 G5/6 -/2 | -/2 D5/1 -/1 D5/1 -/1 G5/2 B5/6 -/2 | -/2 B4/1 -/1 B4/1 -/1 E5/2 G5/6 -/2 | -/2 C5/1 -/1 C5/1 -/1 E5/2 B5/6 -/2 | -/2 C5/1 -/1 C5/1 -/1 E5/2 G5/6 -/2 | -/2 D5/1 -/1 D5/1 -/1 G5/2 D6/6 -/2 | -/2 C5/1 -/1 C5/1 -/1 Eb5/2 G5/6 -/2 | -/2 F5/1 -/1 F5/1 -/1 Ab5/2 C6/6 -/2',
      bells: '-/12 E6/2 C6/2 | -/12 D6/2 B5/2 | -/12 D6/2 B5/2 | -/12 E6/2 C6/2 | -/16 | -/16 | -/16 | -/16' },
    A2: { louder: 0.95, chords: 'Am9 | Fmaj9 | Dbmaj9 | Ebmaj9 | Am9 | Fmaj9 | Dbmaj9 | Ebmaj9 E7#9', // the tune again, and the sax wanders through it
      lead: 'E5/6 D5/2 C5/4 G5/4 | ~/4 E5/6 C5/2 A4/4 | Eb5/6 C5/2 F5/4 Ab5/4 | ~/2 G5/6 F5/2 D5/2 Bb4/4 | C5/2 E5/2 B5/6 A5/2 G5/4 | ~/2 A5/4 G5/2 E5/8 | F5/3 Ab5/3 C6/6 Bb5/4 | G5/6 F5/2 D5/2 G#5/6',
      reed: '-/16 | -/10 C6/2 E6/4 | -/16 | -/10 D6/2 F6/4 | -/16 | -/8 A5/4 C6/4 | Eb6/12 -/4 | D6/8 B5/8' },
  },

  // Milky Way Raceway: a tune that keeps slipping into another key, like falling between stars
  milkyway: {
    bpm: 134, key: -3, up: 2, gain: 0.95, order: ['I', 'A', 'A2', 'B', 'A2', 'C', 'B'], loop: 1,
    parts: {
      lead: { on: 'star', vol: 0.71, echo: 0.4 }, bells: { on: 'bell', vol: 0.28, pan: 0.2, echo: 0.5, play: 'copy' }, low: { on: 'strings', vol: 0.30, pan: -0.4, play: 'harmony' },
      drift: { on: 'glass', vol: 0.36, pan: 0.3, echo: 0.7 }, choir: { on: 'choir', vol: 0.40, pan: -0.15, play: 'chord', echo: 0.3 }, arp: { on: 'pluck', vol: 0.25, pan: 0.5, play: 'arp', echo: 0.4 },
      bass: { on: 'synthbass', vol: 0.62, play: 'bass' }, drums: { vol: 0.58, play: 'drums' },
    },
    patterns: { bells: 'lead', choir: 'x---------------', arp: '0.1.2.3.4.3.2.1.', bass: 'R..R..8.R..R..5.', drums: { k: 'x...x...x...x...', c: '....x.......x...', o: '..o...o...o...o.', t: 'o.ooo.ooo.ooo.oo' } },
    I: { louder: 2, chords: 'Cmaj7 | D/C', bass: 'R---------------', drums: { h: '..x...x...x...x.' } },
    A: { chords: 'Cmaj7 | D/C | Bm7 | Em7 | Am7 | Cm6 | G/D | E7',
      lead: 'G5/3 E5/3 B5/6 A5/4 | F#5/3 D5/3 A5/10 | D5/3 B4/3 F#5/6 E5/4 | G5/12 -/4 | C5/4 E5/4 G5/2 A5/6 | A5/3 G5/3 Eb5/10 | D5/4 G5/4 B5/8 | D6/6 B5/2 G#5/8' },
    A2: { chords: 'Cmaj7 | D/C | Bm7 | Em7 | Am7 | Cm6 | G | F/G', low: 'lead',
      lead: 'G5/3 E5/3 B5/6 A5/4 | F#5/3 D5/3 A5/10 | D5/3 B4/3 F#5/6 E5/4 | G5/12 -/4 | C5/4 E5/4 G5/2 A5/6 | A5/3 G5/3 Eb5/10 | D5/3 B4/3 G5/10 | -/8 A5/4 C6/4' },
    B: { chords: 'Ebmaj7 | F/Eb | Dm7 | Gm7 | Ebmaj7 | F6 | G | D7', low: 'lead', drums: { k: 'x...x...x...x...', c: '....x.......x...', o: '..x...x...x...x.', t: 'o.ooo.ooo.ooo.oo' }, // the big one, in a new key
      lead: 'Bb5/8 G5/4 Bb5/4 | C6/6 A5/2 F5/8 | A5/8 F5/4 A5/4 | Bb5/6 A5/2 G5/8 | G5/4 Bb5/4 Eb6/8 | D6/6 C6/2 A5/4 C6/4 | D6/14 -/2 | -/8 D5/2 E5/2 F#5/4' },
    C: { louder: 1.6, chords: 'Cmaj7 | Bm7 | Am7 | D9', bass: 'R---------------', drums: { h: 'x...x...x...x...', k: 'x.......x.......' }, // drifting for a moment
      drift: '-/4 B5/4 G5/4 E5/4 | -/4 A5/4 F#5/4 D5/4 | -/4 G5/4 E5/4 C5/4 | F#5/8 A5/4 C6/4' },
  },

  // Ribeye Rodeo: a showdown in the parking lot. A lone whistle over a galloping band and a
  // twangy guitar. When the stadium opens up, so does the harmony: whole worlds apart (F to Db), and back
  rodeo: {
    bpm: 126, key: 2, gain: 1.02, order: ['I', 'A', 'A2', 'B', 'A2', 'D', 'B2'], loop: 1,
    parts: {
      lead: { on: 'whistle', vol: 0.62, echo: 0.45 }, sing: { on: 'ooh', vol: 0.3, pan: -0.2, play: 'copy', echo: 0.35 }, guitar: { on: 'twang', vol: 0.62, pan: 0.3, echo: 0.3 }, horns: { on: 'brass', vol: 0.46, pan: -0.15, echo: 0.25 }, low: { on: 'trombone', vol: 0.34, pan: -0.4, play: 'harmony' },
      pad: { on: 'strings', vol: 0.3, pan: -0.3, play: 'chord', voices: 3 }, strum: { on: 'uke', vol: 0.42, pan: 0.45, play: 'chord', voices: 3 }, bass: { on: 'finger', vol: 0.56, play: 'bass' }, drums: { vol: 0.5, play: 'drums' },
    },
    places: { // the cowboy band all the way, with others playing along: a harmonica and a marimba in the concrete hall, a marching band up in the stands
      hall: {
        as: { lead: [['whistle', 0.85], ['harmonica', 0.6]], horns: [['brass', 1.15]], guitar: [['twang', 0.75], ['marimba', 1]], strum: [['uke', 0.6]], bass: [['upright', 1]] },
        hits: { g: [['g', 0.5], ['c', 0.6]] }, tone: 6200, room: 0.34, echo: 1.2, door: 1800,
      },
      stands: {
        as: { lead: [['whistle', 0.75], ['brass', 0.36]], sing: [['choir', 1.3, -12]], bass: [['finger', 0.6], ['tuba', 0.65]] },
        hits: { z: [['z', 0.7], ['s', 0.4]] }, room: 0.09, echo: 1.45,
      },
    },
    patterns: { bass: 'R..R8.R.R..R5.l.', strum: 'x.xxx.xxx.xxx.xx', drums: { k: 'x.....x.x.......', g: '....x.......x...', z: 'o.oo..oo..oo..oo', w: '..............o.' } },
    I: { louder: 1.45, chords: 'Dm | Dm | Bb | A7', lead: '', strum: '................',
      guitar: 'D4/2 D4/1 D4/1 F4/2 D4/2 A4/6 G4/2 | F4/2 D4/1 D4/1 F4/2 G4/2 D4/8 | Bb3/2 D4/1 D4/1 F4/2 D4/2 G4/6 F4/2 | E4/4 C#4/4 A4/8' },
    A: { chords: 'Dm | C | Ebmaj7 | Bb | Gm | Dm/F | E7 | A7', sing: '',
      lead: 'D5/6 A5/10 | G5/4 F5/4 E5/8 | G5/6 D5/10 | F5/12 -/4 | Bb5/6 A5/2 G5/8 | A5/4 F5/4 D5/8 | E5/6 G#5/10 | A5/12 -/4',
      guitar: '-/16 | -/8 C4/2 E4/2 G4/4 | -/16 | -/4 Bb4/2 A4/2 F4/2 D4/2 Bb3/4 | -/16 | -/8 A3/2 D4/2 F4/4 | -/16 | -/4 A4/2 G4/2 E4/2 C#4/2 A3/4' },
    A2: { chords: 'Dm | C | Ebmaj7 | Bb | Gm | Fm | C | Dm', sing: 'lead', pad: 'x---------------',
      lead: 'D5/6 A5/10 | C6/4 A5/4 G5/8 | G5/6 D5/10 | F5/4 G5/4 Bb5/8 | D6/6 Bb5/2 G5/8 | C6/6 Ab5/2 F5/8 | E5/4 G5/4 C6/8 | A5/12 -/4',
      guitar: '-/8 D4/2 F4/2 A4/4 | -/8 E4/2 G4/2 C5/4 | -/8 Bb4/2 G4/2 Eb4/4 | -/8 D4/2 F4/2 Bb4/4 | -/8 G4/2 Bb4/2 D5/4 | -/8 F4/2 Ab4/2 C5/4 | -/8 G4/2 E4/2 C4/4 | D4/2 D4/1 D4/1 F4/2 D4/2 A4/4 G4/4' },
    B: { louder: 1.3, chords: 'F | Db | Bbm7 | C | F | Db | Eb | A7', low: 'horns', pad: 'x---------------', bass: 'R.R.R.8.R.R.5.l.', drums: { k: 'x...x...x...x...', g: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', x: 'x...............|................|................|................' },
      horns: 'C5/4 F5/4 A5/8 | Ab5/12 F5/4 | Db5/4 F5/4 Bb5/8 | G5/12 -/4 | C5/4 F5/4 C6/8 | Ab5/12 F5/4 | G5/4 Bb5/4 Eb6/8 | C#6/12 -/4',
      guitar: '-/12 C4/2 A3/2 | -/8 Ab4/2 F4/2 Db4/4 | -/16 | -/4 E4/2 G4/2 C5/4 G4/4 | -/12 C4/2 A3/2 | -/8 Ab4/2 F4/2 Db4/4 | -/16 | -/4 E4/2 G4/2 C#5/2 G4/2 A4/4' },
    D: { louder: 1.2, chords: 'Bbmaj7 | F/A | Gm7 | Ebmaj7 | Bbmaj7 | F/A | E7 | A7', pad: 'x---------------', bass: 'R.....R.8.....5.', drums: { k: 'x.....x.x.......', g: '........x.......', z: 'o.oo..oo..oo..oo' }, // wide open country
      lead: 'D5/8 F5/8 | C6/16 | Bb5/8 A5/4 F5/4 | G5/16 | D5/8 F5/8 | C6/12 D6/4 | B5/8 G#5/8 | A5/12 -/4',
      guitar: '-/16 | -/4 F4/2 A4/2 C5/8 | -/16 | -/4 G4/2 Bb4/2 D5/8 | -/16 | -/4 F4/2 A4/2 C5/8 | -/16 | A3/2 C#4/2 E4/2 G4/2 A4/8' },
    B2: { louder: 1.3, chords: 'F | Db | Bbm7 | C | F | Db | Eb | A7', low: 'horns', pad: 'x---------------', bass: 'R.R.R.8.R.R.5.l.', drums: { k: 'x...x...x...x...', g: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', x: 'x...............|................|................|................' },
      horns: 'C5/4 F5/4 A5/8 | Ab5/12 F5/4 | Db5/4 F5/4 Bb5/8 | G5/12 -/4 | C5/4 F5/4 C6/8 | Db6/12 Ab5/4 | Bb5/4 G5/4 Eb6/8 | E6/12 -/4',
      guitar: '-/12 C4/2 A3/2 | -/8 Ab4/2 F4/2 Db4/4 | -/16 | -/4 E4/2 G4/2 C5/4 G4/4 | -/12 C4/2 A3/2 | -/8 Ab4/2 F4/2 Db4/4 | -/16 | E4/2 E4/1 E4/1 G4/2 E4/2 C#5/8' },
  },

  // Cheese Factory: the machines set the beat (a marimba going around like gears, an anvil, a stamping press) and a
  // funk band plays along with them. The chorus slides down through one key after another, like cheese down a chute
  cheese: {
    bpm: 122, swing: 0.54, key: 4, gain: 1.13, order: ['I', 'A', 'A2', 'B', 'C', 'A2', 'B', 'B2'], loop: 1,
    parts: {
      lead: { on: 'reed', vol: 0.56, echo: 0.3 }, brass: { on: 'brass', vol: 0.42, pan: -0.25, echo: 0.2 }, low: { on: 'trombone', vol: 0.34, pan: -0.4, play: 'harmony' }, sing: { on: 'strings', vol: 0.34, pan: 0.25, echo: 0.35 },
      gears: { on: 'marimba', vol: 0.5, pan: 0.4, play: 'arp', echo: 0.2 }, clav: { on: 'clav', vol: 0.42, pan: -0.35, play: 'chord', voices: 3 }, pad: { on: 'haze', vol: 0.3, play: 'chord', voices: 3 },
      robot: { on: 'pulse', vol: 0.42, pan: 0.2, echo: 0.45 }, bass: { on: 'slap', vol: 0.6, play: 'bass' }, drums: { vol: 0.52, play: 'drums' }, metal: { vol: 0.3, pan: 0.3, play: 'drums', echo: 0.4 },
    },
    patterns: { gears: '0..2..3.0..2..1.', clav: '....x..x....x...', bass: 'R..R..8.R..5..l.', drums: { k: 'x.....x...x.....', g: '....x.......x...', h: 'x.x.x.x.x.x.x.xo' }, metal: { b: 'x.....x.....x...' } },
    I: { louder: 1.5, chords: 'Em7 | Em7 | Em7 | B7#9', clav: null, bass: '................|................|R..R..8.R..5..l.|R..R..8.R..5..l.', drums: { k: 'x.......x.......', m: 'x.......x.......', h: 'x.x.x.x.x.x.x.x.' } }, // everything being switched on
    A: { louder: 1.15, chords: 'Em7 | Em7 | Cmaj7 | Bm7 | Em7 | Em7 | Am7 | B7#9',
      lead: 'B4/3 E5/3 F#5/2 G5/8 | -/4 F#5/2 E5/2 D5/4 B4/4 | E5/3 G5/3 A5/2 B5/8 | A5/4 F#5/4 D5/6 -/2 | B4/3 E5/3 F#5/2 G5/8 | -/4 F#5/2 E5/2 D5/4 A5/4 | G5/6 E5/2 C5/8 | D#5/4 F#5/4 A5/4 -/4',
      brass: '-/16 | -/16 | -/16 | -/12 F#4/2 A4/2 | -/16 | -/16 | -/16 | -/12 B4/2 B4/2' },
    A2: { chords: 'Em7 | Em7 | Cmaj7 | Bm7 | Am7 | Am7 | F#m7 | B7#9', low: 'brass',
      brass: 'B4/3 E5/3 F#5/2 G5/8 | -/4 F#5/2 E5/2 D5/4 B4/4 | E5/3 G5/3 A5/2 B5/8 | A5/4 F#5/4 D5/6 -/2 | C5/3 E5/3 G5/2 A5/8 | -/4 G5/2 E5/2 C5/4 G5/4 | A5/6 F#5/2 E5/8 | D#5/4 F#5/4 B5/4 -/4',
      lead: '-/16 | -/8 G5/2 F#5/2 E5/4 | -/16 | -/8 F#5/2 A5/2 B5/4 | -/16 | -/8 A5/2 G5/2 E5/4 | -/8 C#6/2 A5/2 F#5/4 | -/12 B5/2 D#6/2' },
    B: { chords: 'Gmaj7 | F#m7 | Fmaj7 | Em7 | Ebmaj7 | Dm7 | Cmaj7 | B7', low: 'brass', pad: 'x---------------', clav: null, bass: 'R...R.8.5...R.l.', drums: { k: 'x.....x.x.....x.', g: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', x: 'x...............|................|................|................' },
      brass: 'D5/6 F#5/2 B5/8 | A5/6 E5/2 C#5/8 | C5/6 E5/2 A5/8 | G5/6 D5/2 B4/8 | Bb4/6 D5/2 G5/8 | F5/6 C5/2 A4/8 | E5/4 G5/4 B5/8 | A5/4 F#5/4 D#5/8',
      sing: '-/16 | -/8 E5/4 F#5/4 | -/16 | -/8 D5/4 E5/4 | -/16 | -/8 C5/4 D5/4 | C6/16 | B5/12 -/4' },
    C: { louder: 1.5, chords: 'Em7 | Em7 | G6 | A7 | Em7 | Em7 | Cmaj7 | B7#9', clav: 'x..x..x.........', bass: 'R..R....R..R.5l.', drums: { k: 'x.......x.......', m: 'x...............', g: '....x.......x...', h: 'x...x...x...x...' }, metal: { b: 'x.....x.....x...', w: '..x.x.....x.x...' }, // just the machines, talking to each other
      robot: 'E5/1 -/1 E5/1 -/1 G5/2 -/2 A5/2 -/2 B5/2 -/2 | -/16 | D5/1 -/1 D5/1 -/1 G5/2 -/2 B5/2 -/2 D6/2 -/2 | -/16 | E5/1 -/1 E5/1 -/1 G5/2 -/2 A5/2 -/2 B5/2 -/2 | -/16 | C5/1 -/1 E5/1 -/1 G5/2 -/2 B5/4 -/4 | -/16',
      brass: '-/16 | G4/3 A4/3 B4/2 E4/8 | -/16 | C#5/3 B4/3 A4/2 G4/8 | -/16 | G4/3 A4/3 B4/2 E5/8 | -/16 | D#5/3 F#5/3 A5/2 B5/8' },
    B2: { chords: 'Bbmaj7 | Am7 | Abmaj7 | Gm7 | F#maj7 | Fm7 | Cmaj7 | B7', low: 'brass', pad: 'x---------------', clav: null, bass: 'R...R.8.5...R.l.', drums: { k: 'x...x...x...x...', g: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', x: 'x...............|................|................|................' }, // higher, and it finds its way home
      brass: 'F5/6 A5/2 D6/8 | C6/6 G5/2 E5/8 | Eb5/6 G5/2 C6/8 | Bb5/6 F5/2 D5/8 | C#5/6 F5/2 A#5/8 | Ab5/6 Eb5/2 C5/8 | E5/4 G5/4 C6/8 | B5/4 A5/4 F#5/8',
      sing: '-/16 | -/8 G5/4 A5/4 | -/16 | -/8 F5/4 G5/4 | -/16 | -/8 Eb5/4 F5/4 | G5/16 | D#5/12 -/4' },
  },

  // Butter Canyon: warm desert soul, as smooth as what it's driven through. The tune is one phrase that slips down
  // with the chords under it (G to F, and back up), and the chorus opens onto Bb, a long way from home
  butter: {
    bpm: 108, swing: 0.57, key: -5, gain: 1.3, order: ['I', 'A', 'A2', 'B', 'C', 'A3', 'D', 'B2'], loop: 1,
    parts: {
      lead: { on: 'twang', vol: 0.66, pan: 0.1, echo: 0.35 }, top: { on: 'whistle', vol: 0.5, pan: -0.1, echo: 0.45 }, flute: { on: 'flute', vol: 0.42, pan: 0.4, echo: 0.45 }, brass: { on: 'brass', vol: 0.4, pan: -0.25, echo: 0.2 }, low: { on: 'trombone', vol: 0.34, pan: -0.4, play: 'harmony' },
      keys: { on: 'epiano', vol: 0.5, pan: -0.3, play: 'chord', voices: 4, echo: 0.15 }, sing: { on: 'ooh', vol: 0.3, pan: 0.25, play: 'chord', voices: 3, echo: 0.35 }, clav: { on: 'clav', vol: 0.36, pan: 0.45, play: 'chord', voices: 3 },
      drops: { on: 'kalimba', vol: 0.4, pan: 0.35, play: 'arp', echo: 0.5 }, bass: { on: 'finger', vol: 0.53, play: 'bass' }, kick: { vol: 0.5, play: 'drums' }, drums: { vol: 0.82, play: 'drums', ghost: 0.34 }, hands: { vol: 0.72, ghost: 0.34, pan: 0.3, play: 'drums', echo: 0.15 },
    },
    places: { // behind the falls it's all echo and drips. Up on the pancakes the sky opens, and a choir joins in
      falls: { as: { lead: [['twang', 0.7], ['marimba', 0.7]], brass: [['brass', 0.6], ['ooh', 0.7]], keys: [['epiano', 0.8], ['glass', 0.3, 12]] }, hits: { s: [['s', 0.6], ['f', 0.7]] }, tone: 5600, room: 0.32, echo: 1.35, door: 2000 },
      mesa: { as: { lead: [['twang', 0.8], ['whistle', 0.55, 12]], sing: [['choir', 1.1]], brass: [['brass', 0.9], ['strings', 0.45, 12]] }, room: 0.08, echo: 1.35 },
    },
    patterns: { keys: 'x-----..x---....', bass: 'R.....R.8...5.l.', kick: { k: 'x.....x...x.....|x.....x..ox.....|x.....x...x..o..|x..o..x...x.....' }, drums: { s: '....x..,.,..x...|....x..,.,..x..,|....x..,.,..x...|....x..,.,..x.ox', h: 'x,o,x,o,x,o,x,o,|x,o,x,o,x,o,x,..|x,o,x,o,x,o,x,o,|x,o,x,o,x,o,....', o: '................|..............o.|................|................', u: '................|................|................|.............o..' }, hands: { y: '..o...o.,.o..o..|..o...o...o.o...', z: '...,....o.....o.|...,....o......o', r: '................|......o.........' } },
    I: { louder: 1.75, chords: 'Gmaj9 | Fmaj9 | Gmaj9 | Fmaj9', bass: '................|................|R.....R.8...5.l.', kick: { k: '................|................|x.....x...x.....|x.....x...x.....' }, drums: { f: '....x.......x...', t: '................|x.,.o.,.x.,.o.,.|x.,.o.,.x.,.o.,.|x.,.o.,.x.......', s: '................|................|................|........,.o.oxxx' }, hands: { y: '..o...o...o..o..', z: '........o.....o.' }, drops: '0.....2.....4...' },
    A: { louder: 1.15, chords: 'Gmaj9 | Fmaj9 | Gmaj9 | Fmaj9 | Em9 | Ebmaj9 | Am9 | D9sus4',
      lead: 'D5/6 B4/2 A4/8 | C5/6 A4/2 G4/8 | D5/4 G5/4 F#5/8 | E5/12 -/4 | G5/6 F#5/2 D5/8 | G5/6 F5/2 D5/8 | E5/4 C5/4 B4/8 | A4/12 -/4',
      flute: '-/16 | -/16 | -/16 | -/8 G5/2 A5/2 C6/4 | -/16 | -/16 | -/16 | -/6 E5/2 G5/2 A5/2 D6/4' },
    A2: { chords: 'Gmaj9 | Fmaj9 | Gmaj9 | Bbmaj9 | Ebmaj9 | Dm9 | Cm9 | D9sus4', sing: 'x---------------',
      lead: 'D5/6 B4/2 A4/8 | C5/6 A4/2 G4/8 | D5/4 G5/4 B5/8 | A5/12 F5/4 | G5/6 Bb5/2 D5/8 | F5/6 A5/2 C5/8 | Eb5/4 D5/4 G4/8 | A4/12 -/4',
      brass: '-/16 | -/12 C5/2 E5/2 | -/16 | -/16 | -/12 D5/2 F5/2 | -/16 | -/16 | -/8 G4/2 A4/2 C5/4' },
    B: { louder: 1.05, chords: 'Bbmaj9 | Am7 | Abmaj9 | Gm9 | Cmaj9 | Bm7 | Ebmaj9 | D7#9', low: 'brass', sing: 'x---------------', keys: 'x---------x-----', bass: 'R..R..8.R...5.l.', kick: { k: 'x.....x.x..o....|x.....x.x.....o.|x.....x.x..o....|x..x..x.x.......' }, drums: { s: '....x..,.,..x..,|....x..,.,..x...|....x..,.,..x..,|....x..,....x.xx', h: 'x.o.x.o.x.o.x.o.', d: 'x...x.o.x...x.o.', o: '................|..............o.', u: '................|................|................|..........o..o..', x: 'x...............|................|................|................|x...............|................|................|................' }, // over the top, and the whole canyon's in view
      brass: 'F5/6 D5/2 C5/8 | E5/6 C5/2 G4/8 | Eb5/4 G5/4 Bb5/8 | A5/12 -/4 | G5/6 E5/2 D5/8 | F#5/6 D5/2 A4/8 | G5/4 Bb5/4 D6/8 | C6/4 A5/4 F#5/8',
      lead: '-/16 | -/8 G4/2 C5/2 E5/4 | -/16 | -/4 G4/2 Bb4/2 D5/8 | -/16 | -/8 A4/2 D5/2 F#5/4 | -/16 | -/16' },
    C: { louder: 1.3, chords: 'Em7 | Em7 | A9 | A9 | Em7 | Em7 | Cmaj9 | D9sus4', keys: null, clav: '..x...x...x..x..', bass: 'R..R....8.R.5.R.|R..R....8...5.l.', kick: { k: 'x..x......x.....|x..x......x..x..|x..x......x.....|x..x....x.x.....' }, drums: { s: '....x..,.o..x..,|....x..,.,.ox...|....x..,.o..x..,|....x..o.,x.x.xx', h: 'x,xox,o,x,xox,o,|x,xox,o,x,xox...', o: '................|..............o.', u: '................|................|................|......o..o..o...' }, hands: { y: '..o..oo.o..oo...|..o..oo.o...o.oo', z: '.......o......o.|...o...o.....o..', w: 'x.....o...x.....|..x...o...x.....' }, // just a few of them, trading licks
      lead: 'E4/2 G4/2 A4/4 B4/2 A4/6 | -/16 | E4/2 G4/2 A4/4 C#5/2 B4/6 | -/16 | E4/2 G4/2 A4/4 B4/2 D5/6 | -/16 | E5/6 D5/2 B4/8 | C5/8 A4/8',
      flute: '-/16 | -/2 E5/2 G5/2 B5/2 A5/4 F#5/4 | -/16 | -/2 E5/2 G5/2 B5/2 C#6/8 | -/16 | -/2 G5/2 B5/2 D6/2 B5/4 A5/4 | -/16 | -/16' },
    A3: { chords: 'Gmaj9 | Fmaj9 | Gmaj9 | Bbmaj9 | Ebmaj9 | Dm9 | Cm9 | D9sus4', sing: 'x---------------', drops: '0.....2.....4...', // the tune, whistled, and the guitar wanders around it
      top: 'D5/6 B4/2 A4/8 | C5/6 A4/2 G4/8 | D5/4 G5/4 B5/8 | A5/12 F5/4 | G5/6 Bb5/2 D5/8 | F5/6 A5/2 C5/8 | Eb5/4 D5/4 G5/8 | A5/12 -/4',
      lead: '-/16 | -/8 C4/2 E4/2 A4/4 | -/16 | -/12 D5/2 C5/2 | -/16 | -/8 A4/2 F4/2 D4/4 | -/16 | D4/2 G4/2 A4/2 C5/2 E5/8' },
    D: { louder: 1.15, chords: 'Ebmaj9 | Ebmaj9 | Gmaj9 | Gmaj9 | Dbmaj9 | Dbmaj9 | Am9 | D9sus4', keys: 'x---------------', sing: 'x---------------', drops: '0..1..2..3..4...', bass: 'R-------....5-..|8-----..R---....', hands: null, kick: { k: 'x...............|........x.......' }, drums: { f: '........x.......', t: 'x.,.o.,.x.,.o.,o', r: '................|......o......o..', u: '................|................|................|............o.o.', s: '................|................|................|................|................|................|................|........,.o.oxxx' }, // it all melts
      top: 'Bb5/12 G5/4 | F5/16 | B5/12 G5/4 | F#5/16 | Ab5/12 F5/4 | Eb5/12 C5/4 | E5/8 G5/8 | A5/12 -/4' },
    B2: { louder: 1.05, chords: 'Bbmaj9 | Am7 | Abmaj9 | Gm9 | Cmaj9 | Bm7 | Ebmaj9 | D9sus4', low: 'brass', sing: 'x---------------', keys: 'x---------x-----', bass: 'R..R..8.R...5.l.', kick: { k: 'x.....x.x.....x.|x..o..x.x.....x.|x.....x.x.....x.|x..x..x.x.x.....' }, drums: { s: '....x..,.,..x..,|....x..,.,..x.o.|....x..,.,..x..,|....x..,.ox.x.xx', h: 'x.o.x.o.x.o.x.o.', d: 'x...x.o.x...x.o.', o: '................|..............o.', u: '................|................|................|..........o..o..', x: 'x...............|................|................|................|x...............|................|................|................' }, // higher, and home again
      brass: 'F5/6 D5/2 C5/8 | E5/6 G5/2 C6/8 | Bb5/4 G5/4 Eb5/8 | D5/12 -/4 | G5/6 E5/2 D5/8 | F#5/6 A5/2 D6/8 | C6/4 Bb5/4 G5/8 | A5/12 -/4',
      flute: '-/16 | -/16 | -/16 | -/4 G5/2 Bb5/2 D6/8 | -/16 | -/16 | -/16 | -/4 G5/2 A5/2 C6/2 E6/2 D6/4' },
  },

  // Beef Tape: jungle and drum and bass. The drums and the pads are the song: chopped up breaks that never do the
  // same thing for long, over wide chords that open and close. The stabs (a whole chord on every key, like a
  // sampler) only come in for a chorus, S, and there they take turns with the drums, a bar each
  tape: {
    bpm: 160, swing: 0.53, key: 2, tape: true, gain: 1.04, order: ['I', 'A', 'B', 'S', 'C', 'D', 'B', 'S', 'C'], loop: 1,
    parts: {
      drums: { vol: 0.95, play: 'drums', dirt: 2.5 }, perc: { vol: 0.42, pan: 0.3, play: 'drums', echo: 0.3 }, dust: { vol: 0.45, play: 'drums' },
      pad: { on: 'glow', vol: 1.15, pan: -0.25, play: 'chord', voices: 5, pump: true, echo: 0.3 }, air: { on: 'choir', vol: 0.4, pan: 0.35, play: 'chord', voices: 3, echo: 0.5 }, synth: { on: 'vhs', vol: 0.36, pan: 0.2, echo: 0.6, pump: true }, keys: { on: 'glass', vol: 0.7, pan: 0.4, echo: 0.8 },
      lead: { on: 'stab', vol: 0.95, pan: -0.08, echo: 0.35 }, seq: { on: 'acid', vol: 0.42, pan: 0.45, play: 'arp', echo: 0.4, pump: true }, chop: { on: 'chop', vol: 0.36, pan: -0.3, echo: 0.7 },
      bass: { on: 'drive', vol: 0.14, play: 'bass' }, reese: { on: 'reese', vol: 0.26, play: 'bass' },
    },
    patterns: { pad: 'x---------------', perc: { y: '......o.......o.|..o.......o..o..', z: '.........o......|......o.........' } },
    I: { chords: 'Dm9 | Dm9 | Bbmaj9 | Bbmaj9', drums: { k: 'x.x.......xx....|x.x.......xx....|x.x.......x.....|x.x...x.........', a: '....x..o.o..x..o|....x..o.o..x..o|....x..o.o....x.|....x..x........', e: '................|................|................|........x.xxo.xx', d: 'x.x.x.x.x.x.x.x.', t: '.,.o.,.o.,.o.,.o' }, dust: { v: 'x...............' } },
    A: { chords: 'Dm9 | Dm9 | Bbmaj9 | Bbmaj9 | Gm9 | Gm9 | Ebmaj9 | Ebmaj9', air: 'x---------------', reese: 'R---------------|....R-....5-....', drums: { k: 'x.x.......xx....|x.x.......xx....|x.x.......x.....|..xx......x...x.|x.x.......xx....|x.x...x...xx....|x.x.......x..x..|x..x..x.........', a: '....x..o.o..x..o|....x..o.o..x..o|....x..o.o....x.|.o..x..o.o....x.|....x..o.o..x..o|....x..o.o..x.o.|....x..o.o....x.|....x..x........', e: '................|..............,,|................|................|................|................|...............o|........x.xxo.xx', j: '................|................|................|................|................|................|................|..............x.', d: 'x.x.x.x.x.x.x.x.|x.x.x.x.x.x.x.x.|x.x.x.x.x.x.x.x.|x.x.x.x.x.x.x.x.|x.x.x.x.x.x.x.x.|x.x.x.x.x.x.x.x.|x.x.x.x.x.x.x.x.|x.x.x.x.........', t: '.,.o.,.o.,.o.,.o', x: 'x...............|................|................|................|................|................|................|................' },
      keys: '-/16 | -/8 A5/2 E6/6 | -/16 | -/16 | -/16 | -/8 D6/2 A5/6 | -/16 | -/16',
      chop: '-/16 | -/16 | -/16 | -/10 D5/2 F5/4 | -/16 | -/16 | -/16 | -/16' },
    B: { chords: 'Fm9 | Fm9 | Dbmaj9 | Dbmaj9 | Bbm9 | Bbm9 | Ebmaj9 | A7b9', air: 'x---------------', reese: 'R-----....R-....|R-..R-....8-..l.', drums: { k: 'x.x...x...x..x..|..x..x....x.....|x.x...x...x..x..|x..x..x...x.....|x.x...x...x..x..|..x..x....x.....|x.xx......xx....|x...x...x.......', a: '....x..o.x..x..o|x...x..o.o..x.o.|....x..o.x..x..o|....x..o.o.ox..o|....x..o.x..x..o|x...x..o.o..x.o.|....x..o.o..x...|..o.x.o.x.o.....', e: '................|................|..............xx|................|................|.............o.x|..............x.|............xxxx', j: '................|................|................|.............x..|................|................|................|................', d: 'x.x.x.x.x.x.x.x.', t: 'x,.ox,.ox,.ox,.o', x: 'x...............|................|................|................|................|................|................|................' }, // the same place in another light
      synth: 'C6/16 | ~/16 | Ab5/16 | ~/16 | F5/16 | ~/16 | Bb5/16 | ~/12 -/4',
      keys: '-/16 | -/4 G5/2 C6/2 Eb6/8 | -/16 | -/16 | -/16 | -/4 F5/2 Ab5/2 C6/8 | -/16 | -/16' },
    S: { chords: 'Dm7 | Dm7 | Dm7 | Dm7 | Bbmaj7 | Bbmaj7 | Cm7 | Cm7', pad: '................|x---------------', bass: 'R-....R-..R-....|................', reese: '................|R-------..R-....', drums: { k: 'x.........x.....|x.x..xx...xx..x.|x.........x.....|x..x..x.x.x.x...|x.........x.....|x.x..xx...xx..x.|x.........x.....|xx..xx..x.x.....', a: '....x.......x...|.o..x..xo.x.x.o.|....x.......x...|....x.o.x..ox..o|....x.......x...|.o..x..xo.x.x.o.|....x.......x...|..x...x...x.....', e: '................|...............x|................|.............xxx|................|...............x|................|............xxxx', j: '................|................|................|................|................|................|................|.............x..', h: 'x.x.x.x.x.x.x.x.|................', d: '................|x.x.x.x.x.x.x.x.', t: '.,.o.,.o.,.o.,.o', x: 'x...............|................|................|................|................|................|................|................' },
      lead: 'D4/2 -/1 D4/1 -/2 D4/2 -/2 F4/2 -/4 | -/16 | D4/2 -/1 D4/1 -/2 C4/2 -/2 F4/2 G4/2 -/2 | -/16 | Bb3/2 -/1 Bb3/1 -/2 Bb3/2 -/2 D4/2 -/4 | -/16 | C4/2 -/1 C4/1 -/2 C4/2 -/2 F4/2 G4/2 -/2 | -/16' },
    C: { chords: 'Dm9 | Dm9 | Abmaj9 | Abmaj9 | Gm9 | Gm9 | Bbmaj9 | C9', reese: 'R--.R-.R--.5-.R.|R--.R-.R--.8-.l.', seq: '0.......3.......|....4.......2...', drums: { k: 'x.........x.....|x.........x..o..|x.........x.....|x..o......x.x...|x.........x.....|x.........x..o..|x.........x.....|x.x.......x.....', a: '....x..,.,..x..,|....x..o.,..x.,o|....x..,.,..x..,|....x..o.o..x..o|....x..,.,..x..,|....x..o.,..x.,o|....x..,.o..x..,|....x..o.o......', e: '................|................|................|................|................|................|................|............x.xx', h: 'x,o,x,o,x,o,x,o,', o: '..............x.|................', d: 'x...x...x...x...', x: 'x...............|................|................|................|................|................|................|................' }, // rolling along
      synth: 'A5/16 | ~/16 | G5/16 | ~/16 | D6/16 | ~/16 | C6/16 | ~/12 -/4' },
    D: { louder: 0.95, chords: 'Ebmaj9 | Ebmaj9 | Dm9 | Dm9 | Abmaj9 | Abmaj9 | Gm9 | A7b9', air: 'x---------------', perc: null, reese: 'R---------------', dust: { v: 'x...............' }, // only the pads, until the break finds its way back in
      drums: { k: '................|................|................|................|x.........x.....|x.........x.....|x.x.......xx....|x.x.............', a: '................|................|................|................|....o.......o...|....o..,.,..o..,|....x..o.o..x..o|....x...x.x.xxxx', e: '................|................|................|................|................|................|................|............xxxx', d: '................|................|x...x...x...x...|x...x...x...x...|x.x.x.x.x.x.x.x.|x.x.x.x.x.x.x.x.|x.x.x.x.x.x.x.x.|................' },
      keys: '-/4 G5/2 D6/2 F6/8 | -/16 | -/4 E5/2 A5/2 E6/8 | -/16 | -/4 G5/2 C6/2 Eb6/8 | -/16 | -/4 F5/2 Bb5/2 D6/8 | -/16', lead: '-/16 | -/16 | -/16 | -/16 | -/16 | -/16 | -/16 | -/16' },
  },

  // Beef Tape from above, while the camera comes down: two bars of the break, one hit, and then a breath for 3, 2, 1
  tapeIntro: {
    bpm: 160, swing: 0.53, key: 2, tape: true, gain: 1.04, order: ['A', 'Z'], loop: 1,
    parts: {
      drums: { vol: 0.95, play: 'drums', dirt: 2.5 }, perc: { vol: 0.42, pan: 0.3, play: 'drums', echo: 0.3 }, dust: { vol: 0.45, play: 'drums' },
      pad: { on: 'glow', vol: 1.15, pan: -0.25, play: 'chord', voices: 5, pump: true, echo: 0.3 }, air: { on: 'choir', vol: 0.4, pan: 0.35, play: 'chord', voices: 3, echo: 0.5 }, synth: { on: 'vhs', vol: 0.36, pan: 0.2, echo: 0.6, pump: true }, keys: { on: 'glass', vol: 0.7, pan: 0.4, echo: 0.8 },
      lead: { on: 'stab', vol: 0.95, pan: -0.08, echo: 0.35 }, seq: { on: 'acid', vol: 0.42, pan: 0.45, play: 'arp', echo: 0.4, pump: true }, chop: { on: 'chop', vol: 0.36, pan: -0.3, echo: 0.7 },
      bass: { on: 'drive', vol: 0.14, play: 'bass' }, reese: { on: 'reese', vol: 0.26, play: 'bass' },
    },
    patterns: {},
    A: { chords: 'Dm9 | Bbmaj9 | Dm9', pad: 'x---------------|x---------------|x-----------....', air: 'x---------------|x---------------|x-----------....', reese: 'R---------------|R---------..5-l.|R-------........',
      drums: { k: 'x.x.......xx....|x.x...x.........|x...............', a: '....x..o.o..x..o|....x..x........|x...............', e: '................|........x.xxo.xx|................', d: 'x.x.x.x.x.x.x.x.|x.x.x.x.........|................', t: '.,.o.,.o.,.o.,.o|.,.o.,.o.,.o.,.o|................', x: '................|................|x...............' },
      lead: '-/16 | -/16 | D4/3 -/13' },
    Z: { chords: 'Dm9' },
  },

  // Finishing well. First place gets all of it, second and third a smaller band
  win: {
    bpm: 117, shuffle: 0.58, gain: 1.25, order: ['I', 'A'], loop: 1,
    parts: {
      lead: { on: 'brass', vol: 0.55, echo: 0.25 }, low: { on: 'brass', vol: 0.37, pan: -0.35, play: 'harmony', layer: 3 }, strings: { on: 'strings', vol: 0.41, pan: 0.2, play: 'chord', layer: 2 },
      comp: { on: 'uke', vol: 0.51, pan: 0.4, play: 'chord' }, bass: { on: 'upright', vol: 0.7, play: 'bass' }, drums: { vol: 0.5, play: 'drums' },
    },
    patterns: { low: 'lead', strings: 'x---------------', comp: '....x.......x...', bass: 'R.......5.......', drums: { k: 'x.......x.......', c: '....x.......x...', t: 'o...o...o...o...' } },
    I: { chords: 'Ab Bb | C', comp: null, drums: null, bass: 'R.......R.......|R--.............', strings: 'x-------x-------|x-------........', lead: 'C5/4 Eb5/4 D5/4 F5/4 | G5/8 -/8' }, // (then a breath)
    A: { chords: 'C | F/C | Am7 | G | C | F | Ab Bb | C',
      lead: 'E5/6 D5/2 C5/4 G4/4 | A4/6 C5/2 F5/8 | E5/6 D5/2 C5/4 E5/4 | D5/12 -/4 | E5/6 F5/2 G5/4 C6/4 | A5/6 G5/2 F5/8 | Eb5/4 C5/4 F5/4 D5/4 | C5/12 -/4' },
  },

  // The golden cowbell: nothing can stop you for as long as this plays
  golden: {
    bpm: 168, gain: 0.9, order: ['A'], loop: 0,
    parts: {
      lead: { on: 'pulse', vol: 0.79, echo: 0.25 }, brass: { on: 'brass', vol: 0.41, pan: -0.3, play: 'copy' }, comp: { on: 'clav', vol: 0.57, pan: 0.35, play: 'chord' }, bass: { on: 'slap', vol: 0.59, play: 'bass' }, drums: { vol: 0.62, play: 'drums' },
    },
    patterns: { brass: 'lead', comp: '..x...x...x...x.', bass: 'R.8.R.8.R.8.R.8.', drums: { k: 'x...x...x...x...', c: '....x.......x...', b: 'x.x.x.xxx.x.x.xx' } },
    A: { chords: 'C6 | D7 | F6 | G', lead: 'G5/2 E5/2 -/2 G5/2 -/2 A5/2 G5/2 -/2 | A5/2 F#5/2 -/2 A5/2 -/2 B5/2 A5/2 -/2 | C6/2 A5/2 -/2 C6/2 -/2 D6/2 C6/2 -/2 | B5/2 G5/2 B5/2 D6/2 -/2 D6/2 D6/2 -/2' },
  },

  // Finishing badly: a sad trombone, then a clarinet feeling sorry for itself
  lose: {
    bpm: 96, key: 3, gain: 1.35, order: ['I', 'A'], loop: 1,
    parts: {
      horn: { on: 'trombone', vol: 0.55 }, lead: { on: 'clarinet', vol: 0.46, echo: 0.3, wail: true }, bass: { on: 'tuba', vol: 0.7, play: 'bass' }, comp: { on: 'uke', vol: 0.48, pan: 0.3, play: 'chord' },
      cry: { on: 'strings', vol: 0.34, play: 'chord', layer: 2 }, drums: { vol: 0.42, play: 'drums' },
    },
    patterns: { bass: 'R.......5.......', comp: '....x.......x...', cry: 'x---------------', drums: { k: 'x.......x.......', r: '....x.......x...' } },
    I: { chords: 'Cm | Cm', bass: null, comp: null, cry: null, drums: null, horn: 'Eb4/3 -/1 D4/3 -/1 Db4/3 -/1 C4/12 | -/8' },
    A: { chords: 'Cm | Fm | G7 | Cm | Ab | Fm | G7 | Cm',
      lead: 'G4/4 C5/4 Eb5/6 D5/2 | C5/4 Ab4/4 F4/8 | B4/4 D5/4 F5/6 Eb5/2 | D5/4 C5/4 G4/8 | C5/4 Eb5/4 Ab5/6 G5/2 | F5/4 C5/4 Ab4/8 | G4/4 B4/4 D5/4 F5/4 | Eb5/4 C5/4 C5/4 -/4',
      horn: '-/16 | -/16 | -/16 | -/8 G3/4 Eb3/4 | -/16 | -/16 | -/16 | -/8 C3/6 -/2' },
  },

  // The podium: a proud march
  podium: {
    bpm: 112, up: 2, key: 2, gain: 0.9, order: ['I', 'A', 'B'], loop: 1,
    parts: {
      lead: { on: 'brass', vol: 0.5, echo: 0.35 }, low: { on: 'brass', vol: 0.42, pan: -0.35, play: 'harmony' }, strings: { on: 'strings', vol: 0.38, pan: 0.2, play: 'chord' }, choir: { on: 'choir', vol: 0.40, play: 'chord', layer: 2 },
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
const midi = (note) => { const [, name, octave] = note.match(/^([A-G][#b]?)(\d)$/); return pitch(name) + 12 * (+octave + 1); };
const KINDS = { '': [0, 4, 7], m: [0, 3, 7], 6: [0, 4, 7, 9], m6: [0, 3, 7, 9], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], 9: [0, 4, 7, 10, 14], m9: [0, 3, 7, 10, 14], dim: [0, 3, 6, 9], '7sus4': [0, 5, 7, 10], '9sus4': [0, 5, 7, 10, 14], maj9: [0, 4, 7, 11, 14], '7#9': [0, 4, 7, 10, 15], '7b9': [0, 4, 7, 10, 13] };
const chordNotes = (name) => { // C/G = a C chord with G in the bass
  const [chord, under] = name.split('/'), [, root, kind] = chord.match(/^([A-G][#b]?)(.*)$/), turn = (n) => ((n % 12) + 12) % 12;
  return { root: turn(pitch(root)), steps: KINDS[kind], bass: turn(pitch(under || root)), slash: !!under };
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
    const inWindow = (chord, low, voices = 9) => (voices < chord.steps.length ? [1, 3, 4, 2, 0].filter((n) => n < chord.steps.length).slice(0, voices).map((n) => chord.steps[n]) : chord.steps).map((s) => low + (((chord.root + s - low) % 12) + 12) % 12).sort((a, b) => a - b); // the chord's notes from "low" up, so chords stay close together
    const tune = (text) => {
      let step = 0;
      const out = [];
      for (const word of text.split(/[\s|]+/).filter(Boolean)) { const [note, long] = word.split('/'); if (note === '~') out[out.length - 1].long += +long; else if (note !== '-') out.push({ step, note: midi(note), long: +long }); step += +long; }
      return out;
    };
    for (const [part, { play = 'tune', voices }] of Object.entries(song.parts)) {
      const pattern = part in section ? section[part] : song.patterns[part];
      if (!pattern) continue;
      const lift = play === 'bass' ? 1 : section.louder || 1;
      const put = (step, note, long, loud = 1) => notes.push({ at: at + step, part, note: note + (song.up || 0), long, loud: loud * lift });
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
        for (const [drum, text] of Object.entries(pattern)) { const lines = bars(text); for (let s = 0; s < count * 16; s++) { const c = lines[Math.floor(s / 16) % lines.length][s % 16]; if (c !== '.') notes.push({ at: at + s, part, drum, loud: (c === 'o' ? 0.45 : c === ',' ? song.parts[part].ghost || 0.2 : 1) * lift }); } }
      } else {
        const lines = bars(pattern), letter = (s) => (s < count * 16 ? lines[Math.floor(s / 16) % lines.length][s % 16] : '.');
        for (let s = 0; s < count * 16; s++) {
          const c = letter(s), changed = play === 'chord' && c === '-' && chordAt(s) !== chordAt(s - 1); // (held into a new chord: play that one)
          if (c === '.' || (c === '-' && !changed)) continue;
          let long = 1;
          while (letter(s + long) === '-' && chordAt(s + long) === chordAt(s)) long++;
          const chord = chordAt(s);
          if (play === 'chord') { const tones = inWindow(chord, 59, voices); for (const n of tones) put(s, n, long === 1 ? 1.6 : long, 1 / Math.sqrt(tones.length)); }
          else if (play === 'arp') { const tones = inWindow(chord, 67); put(s, tones[+c % tones.length] + 12 * Math.floor(+c / tones.length), 2); }
          else { // bass
            while (long === 1 && letter(s + long) === '.' && long < 3) { long++; if (letter(s + long) !== '.') break; }
            const low = 36 + chord.bass - (chord.bass > 8 ? 12 : 0), next = chordAt((s + 4) % (count * 16)).bass, third = chord.steps[1];
            const step = chord.slash ? { R: 0, 8: 12 }[c] ?? 0 : { R: 0, 3: third, 5: chord.steps[2], 7: chord.steps[3] || (third === 3 ? 10 : 9), 8: 12 }[c];
            put(s, c === 'l' ? low + (((next - chord.bass + 18) % 12) - 6) - 1 : low + step, long);
          }
        }
      }
    }
    at += count * 16;
  }
  return { notes: notes.sort((a, b) => a.at - b.at), steps: at, loop: starts[song.loop || 0] };
};

// ---- Watching them ----
// What a song sounds like at this moment (in sixteenths from its start), for anything that moves along with it:
// parts = how loud each channel is (0 to 1), bands = the same from low to high, held = the notes being played
export const channelOf = (n) => (n.drum ? { k: 'k', m: 'k', g: 'g', s: 'g', c: 'g', a: 'g', e: 'g', j: 'g', h: 'h', o: 'h', t: 'h', x: 'h', d: 'h' }[n.drum] || 'perc' : n.part);
const DRUM_BANDS = { k: [0, 1, 1, 0.5], g: [4, 0.5, 0.9, 0.9, 0.7, 0.5], h: [13, 0.5, 0.8, 0.7], perc: [6, 0.5, 0.7, 0.4] }; // the first band each one is in, then how much it's in each
export const listen = (score, step, shift = 0) => {
  const { notes } = score, parts = {}, bands = new Array(16).fill(0), held = [];
  let low = 0, high = notes.length;
  while (low < high) { const mid = (low + high) >> 1; if (notes[mid].at < step - 32) low = mid + 1; else high = mid; }
  for (let k = low; k < notes.length && notes[k].at <= step; k++) {
    const n = notes[k], age = step - n.at, id = channelOf(n), now = Math.min(1, n.loud ** 0.5) * (n.drum ? Math.exp(-age * 0.55) : age < n.long ? 0.62 + 0.38 * Math.exp(-age * 0.5) : 0.62 * Math.exp((n.long - age) * 0.9));
    if (now < 0.03) continue;
    parts[id] = Math.max(parts[id] || 0, now);
    if (n.drum) { const [from, ...much] = DRUM_BANDS[id]; much.forEach((v, j) => { bands[from + j] = Math.max(bands[from + j], v * now); }); continue; }
    if (age < n.long * 0.92) held.push({ part: n.part, note: n.note + shift });
    const at = (n.note - 32) / 4.2;
    for (const [up, v] of [[0, 1], [2.9, 0.55], [4.5, 0.35]]) for (const j of [Math.floor(at + up), Math.floor(at + up) + 1]) if (j >= 0 && j < 16) bands[j] = Math.max(bands[j], v * now * (1 - Math.abs(at + up - j) * 0.5));
  }
  const all = Object.values(parts);
  return { step, parts, bands, held, loud: Math.min(1, all.reduce((a, v) => a + v, 0) * 0.17 + (parts.k || 0) * 0.25) };
};
