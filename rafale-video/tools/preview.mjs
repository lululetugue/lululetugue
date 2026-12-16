// Screenshot the stage at given times: node tools/preview.mjs <outDir> <t1> <t2> ...
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = require(path.join(execSync('npm root -g').toString().trim(), 'playwright')); }

const [outDir, ...times] = process.argv.slice(2);
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const browser = await pw.chromium.launch({ args: ['--allow-file-access-from-files', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.error('PAGE ERROR', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.error('CONSOLE', m.text()); });
await page.goto('file://' + path.join(root, 'src', process.env.PAGE || 'index.html') + '?render' + (process.env.NOPLATES ? '&noplates' : '') + (process.env.IMG ? '&img=' + encodeURIComponent(process.env.IMG) : ''));
await page.evaluate(() => window.ready);
for (const t of times) {
  await page.evaluate((t) => window.seek(t), +t);
  await page.screenshot({ path: path.join(outDir, `p_${(+t).toFixed(2).padStart(6, '0')}.jpg`), type: 'jpeg', quality: 80 });
}
await browser.close();
