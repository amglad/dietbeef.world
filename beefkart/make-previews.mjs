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
  cookout: { at: 430, turn: 0, sky: 29, cast: [{ cow: 'patty', kart: 'burger', far: 140, across: -4, face: -0.5 }, { cow: 'slider', kart: 'grill', far: 280, across: -48, face: -0.4 }] },
  butcher: { at: 1257, cast: [{ cow: 'sirloin', kart: 'classic', far: 140, across: 32, face: 0.5 }, { cow: 'brisket', kart: 'grill', far: 280, across: -46, face: 0.4 }] },
  milkyway: { at: 371, comet: [499, 57, 1.3], cast: [{ cow: 'slider', kart: 'milk', far: 140, across: -12, face: -0.5 }, { cow: 'tbone', kart: 'classic', far: 280, across: 26, face: -0.4 }] },
  // (zoom: a wider view than the game's own 200, so more of the big scenery fits. Half size is then at 0.7 * zoom away)
  rodeo: { zoom: 56, at: 3520, side: -20, turn: -0.22, sky: 37, eye: 18.2, cast: [{ cow: 'tbone', kart: 'grill', far: 39.2, across: -21, face: -0.9 }, { cow: 'slider', kart: 'burger', far: 78.4, across: 56, face: 0.8 }] },
  cheese: { zoom: 56, at: 30, turn: 0.1, sky: 34, eye: 19.6, cast: [{ cow: 'brisket', kart: 'grill', far: 39.2, across: -18, face: -0.9 }, { cow: 'sirloin', kart: 'tractor', far: 78.4, across: 46, face: 0.9 }] },
  tape: { zoom: 56, at: 205, turn: -0.1, sky: 32, eye: 21, cast: [{ cow: 'mignon', kart: 'milk', far: 39.2, across: -20, face: -0.9 }, { cow: 'patty', kart: 'burger', far: 78.4, across: 42, face: -0.6 }] },
  butter: { zoom: 80, at: 120, sky: 34, eye: 19.6, cast: [{ cow: 'chuck', kart: 'tractor', far: 56, across: -21, face: -0.8 }, { cow: 'slider', kart: 'milk', far: 112, across: 32, face: -0.4 }] },
};
const browser = await chromium.launch(), sheets = [];
// The zoom is fixed when the game loads (LENS in tracks.js), so each zoom gets a page of its own, and fills in only its own scenes
for (const zoom of new Set(Object.values(SCENES).map((scene) => scene.zoom))) {
const page = await browser.newPage({ viewport: { width: 1000, height: 760 } });
if (zoom) await page.route('**/tracks.js*', async (route) => {
  const answer = await route.fetch(), code = await answer.text(), wider = code.replace(/LENS = \d+/, `LENS = ${zoom}`);
  if (wider === code) throw new Error('LENS is no longer set in tracks.js');
  await route.fulfill({ response: answer, body: wider });
});
await page.goto('http://localhost:8123/site.webmanifest'); // any page at this address will do
sheets.push(await page.evaluate(async ([scenes, zoom]) => {
  document.body.innerHTML = '<section id="stage" style="position:fixed;inset:0;display:flex;flex-direction:column;padding:10px;row-gap:10px"><canvas></canvas><a class="back">back</a></section>';
  const { mount } = await import('/beefkart/game.js?previews'), stage = document.getElementById('stage'), { open, debug } = await mount(stage);
  open(); debug.stop();
  const wait = async (ready) => { while (!ready()) await new Promise((r) => setTimeout(r, 20)); };
  const w = 132, h = 66, sheet = document.createElement('canvas'), pen = sheet.getContext('2d');
  sheet.width = w; sheet.height = h * Object.keys(scenes).length;
  for (const [k, [id, { comet, ...scene }]] of Object.entries(scenes).entries()) {
    if (scene.zoom !== zoom) continue;
    if (!['farm', 'rodeo', 'cheese', 'tape', 'butter'].includes(id)) { debug.fetchSheet({ id, sheet: true }); await wait(() => debug.sheets[id]); }
    for (const { cow, kart } of scene.cast) await wait(() => debug.pairing(cow, kart));
    debug.useTrack(id);
    if (id === 'tape') await new Promise((r) => setTimeout(r, 800)); // (its album covers are still on their way)
    const set = comet && (({ shower, spot }) => shower.push({ ...spot(comet[0], comet[1]), time: comet[2], scale: 0.8 }));
    pen.putImageData(debug.picture({ sky: 35, eye: 18, ...scene, w, h, set }), 0, h * k);
  }
  return sheet.toDataURL();
}, [SCENES, zoom]));
await page.close();
}
const page = await browser.newPage();
const url = await page.evaluate(async (sheets) => { // lay them over each other
  const all = document.createElement('canvas'), pen = all.getContext('2d');
  for (const [k, src] of sheets.entries()) { const image = new Image(); image.src = src; await image.decode(); if (!k) Object.assign(all, { width: image.width, height: image.height }); pen.drawImage(image, 0, 0); }
  return all.toDataURL();
}, sheets);
writeFileSync(new URL('previews.png', import.meta.url), Buffer.from(url.split(',')[1], 'base64'));
await browser.close();
