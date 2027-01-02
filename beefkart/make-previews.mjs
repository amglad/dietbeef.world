// Takes the pictures on the track select screen (previews.png), straight from the
// game. Run it after changing how a track looks, with the site running locally:
//   python3 -m http.server 8123 &   then   node beefkart/make-previews.mjs
// It needs Playwright (npm install -g playwright), which drives a hidden Chrome.
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';

const { chromium } = createRequire(execSync('npm root -g').toString().trim() + '/')('playwright');
// One staged scene for each track, drawn pixel for pixel at the size it's shown. at, turn =
// where along the lap the camera is, and which way it looks. The karts drive toward it:
// at 140 away they're drawn at exactly half size, at 280 a quarter, so they stay sharp
const SCENES = {
  farm: { at: 233, turn: 0.12, cast: [{ cow: 'dietbeef', kart: 'classic', far: 140, across: -14, face: -0.5 }, { cow: 'patty', kart: 'burger', far: 280, across: 30, face: -0.3 }] },
  cookout: { at: 430, turn: 0, cast: [{ cow: 'patty', kart: 'burger', far: 140, across: -4, face: -0.5 }, { cow: 'slider', kart: 'grill', far: 280, across: -48, face: -0.4 }] },
  butcher: { at: 1257, cast: [{ cow: 'sirloin', kart: 'classic', far: 140, across: 32, face: 0.5 }, { cow: 'brisket', kart: 'grill', far: 280, across: -46, face: 0.4 }] },
  milkyway: { at: 371, comet: [499, 57, 1.3], cast: [{ cow: 'slider', kart: 'milk', far: 140, across: -12, face: -0.5 }, { cow: 'tbone', kart: 'classic', far: 280, across: 26, face: -0.4 }] },
  rodeo: { at: 3520, side: -20, turn: -0.03, sky: 38, eye: 18, cast: [{ cow: 'dietbeef', kart: 'classic', far: 140, across: -8, face: -0.5 }, { cow: 'tbone', kart: 'hay', far: 280, across: 66, face: 0.4 }] },
  cheese: { at: 30, eye: 20, cast: [{ cow: 'dietbeef', kart: 'classic', far: 140, across: 4, face: -0.5 }, { cow: 'brisket', kart: 'grill', far: 280, across: -50, face: 0.4 }] },
  tape: { at: 200, turn: -0.06, sky: 39, eye: 20, cast: [{ cow: 'dietbeef', kart: 'classic', far: 140, across: 26, face: -0.5 }, { cow: 'slider', kart: 'milk', far: 280, across: -54, face: 0.4 }] },
  butter: { at: 448, turn: -0.2, sky: 41, eye: 20, cast: [{ cow: 'dietbeef', kart: 'classic', far: 140, across: -26, face: 0.5 }, { cow: 'patty', kart: 'burger', far: 280, across: 20, face: -0.4 }] },
};
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1000, height: 760 } });
await page.goto('http://localhost:8123/site.webmanifest'); // any page at this address will do
const url = await page.evaluate(async (scenes) => {
  document.body.innerHTML = '<section id="stage" style="position:fixed;inset:0;display:flex;flex-direction:column;padding:10px;row-gap:10px"><canvas></canvas><a class="back">back</a></section>';
  const { mount } = await import('/beefkart/game.js?previews'), stage = document.getElementById('stage'), { open, debug } = await mount(stage);
  open(); debug.stop();
  const wait = async (ready) => { while (!ready()) await new Promise((r) => setTimeout(r, 20)); };
  const w = 132, h = 66, sheet = document.createElement('canvas'), pen = sheet.getContext('2d');
  sheet.width = w; sheet.height = h * Object.keys(scenes).length;
  let k = 0;
  for (const [id, { comet, ...scene }] of Object.entries(scenes)) {
    if (!['farm', 'rodeo', 'cheese', 'tape', 'butter'].includes(id)) { debug.fetchSheet({ id, sheet: true }); await wait(() => debug.sheets[id]); }
    for (const { cow, kart } of scene.cast) await wait(() => debug.pairing(cow, kart));
    debug.useTrack(id);
    if (id === 'tape') await new Promise((r) => setTimeout(r, 800)); // (its album covers are still on their way)
    const set = comet && (({ shower, spot }) => shower.push({ ...spot(comet[0], comet[1]), time: comet[2], scale: 0.8 }));
    pen.putImageData(debug.picture({ sky: 35, eye: 18, ...scene, w, h, set }), 0, h * k++);
  }
  return sheet.toDataURL();
}, SCENES);
writeFileSync(new URL('previews.png', import.meta.url), Buffer.from(url.split(',')[1], 'base64'));
await browser.close();
