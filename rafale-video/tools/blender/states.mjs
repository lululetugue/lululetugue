// Export the per-frame camera / jet / light state of every hero frame, for the Blender plate renderer.
// usage: node tools/blender/states.mjs [fps=30]  -> out/hero_states.json
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = require(path.join(execSync('npm root -g').toString().trim(), 'playwright')); }
const FPS = +(process.argv[2] || 30);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const browser = await pw.chromium.launch({ args: ['--allow-file-access-from-files'] });
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
page.on('pageerror', (e) => { console.error('PAGE ERROR', e.message); process.exitCode = 1; });
await page.goto('file://' + path.join(root, 'src/index.html') + '?render&noplates');
await page.evaluate(() => window.ready);
const frames = await page.evaluate((FPS) => {
  const out = [];
  const n = Math.ceil(window.DURATION * FPS);
  for (let i = 0; i < n; i++) {
    const t = i / FPS;
    const h = window.heroFor(t);
    if (!h.visible) continue;
    out.push({ i, t, shot: window.SHOT_AT(t), cam: h.cam, jet: h.jet, burner: h.burner, xrayEngine: h.xrayEngine, xrayRadar: h.xrayRadar,
      keyDir: h.keyDir, rimDir: h.rimDir, keyI: h.keyI, rimI: h.rimI, sweep: h.sweep });
  }
  return out;
}, FPS);
mkdirSync(path.join(root, 'out'), { recursive: true });
writeFileSync(path.join(root, 'out/hero_states.json'), JSON.stringify({ fps: FPS, w: 1080, h: 1920, frames }));
console.log(`${frames.length} hero frames`);
await browser.close();
