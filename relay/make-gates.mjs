// Writes gates.js: points all the way around every track, which the leaderboard uses to check that a
// time was really driven. Run it after changing a track's course (whenever its `times` changes, or for a
// new track), with the site running locally from its main folder:
//   python3 -m http.server 8123 &   then   node relay/make-gates.mjs
// It needs Playwright, like beefkart/make-previews.mjs.
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';

const { chromium } = createRequire(execSync('npm root -g').toString().trim() + '/')('playwright');
const browser = await chromium.launch(), page = await browser.newPage();
await page.goto('http://localhost:8123/site.webmanifest'); // any page at this address will do
const gates = await page.evaluate(async () => {
  document.body.innerHTML = '<section id="stage" style="position:fixed;inset:0;display:flex;flex-direction:column"><canvas></canvas><a class="back">back</a></section>';
  const { mount } = await import('/beefkart/game.js?gates'), { debug } = await mount(document.getElementById('stage'));
  const { TRACKS } = await import(performance.getEntriesByType('resource').find((r) => r.name.includes('/tracks.js')).name);
  return Object.fromEntries(TRACKS.map(({ id }) => {
    debug.useTrack(id);
    const { track, N } = debug, MANY = 16, end = track.marks?.[2] ?? N, many = track.marks ? MANY * 3 : MANY, laps = track.marks ? 3 : debug.lapCount(), rounds = track.marks ? 1 : laps;
    const list = Array.from({ length: many }, (_, k) => { const p = track.pathAt(Math.round(k / many * end)); return [Math.round(p.x), Math.round(p.y), Math.round((p.half || track.road) + 150)]; });
    return [debug.timesFor(id), { fine: debug.fine(), laps, rounds, least: Math.round(rounds * end * 8 / 560), gates: list }]; // (least: seconds, faster than any kart can go. Points on the road are 8 apart)
  }));
});
writeFileSync(new URL('gates.js', import.meta.url), `// Made by make-gates.mjs: don't edit it by hand. For each track: how its ghosts' positions are written,
// its laps, how many times it goes around, the least a run can take, and points along the road: [x, y, how near]
export const GATES = {\n${Object.entries(gates).map(([list, gate]) => `  '${list}': ${JSON.stringify(gate)},`).join('\n')}\n};\n`);
await browser.close();
