// Takes the four pictures on the track select screen (previews.png), straight from the
// game. Run it after changing how a track looks, with the site running locally:
//   python3 -m http.server 8123 &   then   node beefkart/make-previews.mjs
// It needs Playwright (npm install -g playwright), which drives a hidden Chrome.
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';

const { chromium } = createRequire(execSync('npm root -g').toString().trim() + '/')('playwright');
const SPOTS = { farm: 100, cookout: 1135, butcher: 30, milkyway: 895 }; // where along the lap to look from
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1000, height: 760 } });
await page.goto('http://localhost:8123/site.webmanifest'); // any page at this address will do
const url = await page.evaluate(async (spots) => {
  document.body.innerHTML = '<section id="stage" style="position:fixed;inset:0;display:flex;flex-direction:column;padding:10px;row-gap:10px"><canvas></canvas><a class="back">back</a></section>';
  const { mount } = await import('/beefkart/game.js?previews'), stage = document.getElementById('stage'), { open, debug } = await mount(stage);
  open(); debug.stop();
  const W = 132, H = 66, sheet = document.createElement('canvas'), pen = sheet.getContext('2d');
  sheet.width = W; sheet.height = H * 4;
  let k = 0;
  for (const [id, at] of Object.entries(spots)) {
    if (id !== 'farm') { debug.fetchSheet({ id, sheet: true }); while (!debug.sheets[id]) await new Promise((r) => setTimeout(r, 20)); }
    debug.useTrack(id); debug.picture(at);
    const from = stage.querySelector('canvas'), wide = 264, high = 132, top = Math.round(from.height * 0.4) - 72; // the middle, at half size
    pen.imageSmoothingEnabled = true; pen.imageSmoothingQuality = 'high';
    pen.drawImage(from, (from.width - wide) >> 1, top, wide, high, 0, H * k++, W, H);
  }
  return sheet.toDataURL();
}, SPOTS);
writeFileSync(new URL('previews.png', import.meta.url), Buffer.from(url.split(',')[1], 'base64'));
await browser.close();
