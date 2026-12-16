// Frame-by-frame render of src/index.html to out/video.mp4 (silent).
// usage: node tools/render.mjs [workers=3] [fps=30]      PAGE=doc.html OUT=video_doc.mp4 for the documentary cut
import { createRequire } from 'node:module';
import { execSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = require(path.join(execSync('npm root -g').toString().trim(), 'playwright')); }

const WORKERS = +(process.argv[2] || 3);
const FPS = +(process.argv[3] || 30);
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const out = path.join(root, 'out');
mkdirSync(out, { recursive: true });
const url = 'file://' + path.join(root, 'src', process.env.PAGE || 'index.html') + '?render';
const OUTNAME = process.env.OUT || 'video.mp4';

const browser = await pw.chromium.launch({ args: ['--allow-file-access-from-files', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
async function openPage() {
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => { console.error('PAGE ERROR', e.message); process.exitCode = 1; });
  await page.goto(url);
  await page.evaluate(() => window.ready);
  return page;
}

const first = await openPage();
const duration = await first.evaluate(() => window.DURATION);
// (v2: no sound effects, so no audio cues to write)
const frames = Math.ceil(duration * FPS);
console.log(`duration ${duration}s, ${frames} frames, ${WORKERS} workers`);

const chunk = Math.ceil(frames / WORKERS);
const started = Date.now();
let done = 0;
async function work(w, page) {
  const a = w * chunk, b = Math.min(frames, a + chunk);
  const file = path.join(out, `part${w}_${OUTNAME}`);
  const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p', '-r', String(FPS), file], { stdio: ['pipe', 'inherit', 'inherit'] });
  const closed = new Promise((res, rej) => ff.on('close', (c) => (c === 0 ? res() : rej(new Error('ffmpeg ' + c)))));
  for (let i = a; i < b; i++) {
    await page.evaluate((t) => window.seek(t), i / FPS);
    const buf = await page.screenshot({ type: 'png' });
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
    if (++done % 100 === 0) console.log(`${done}/${frames}  ${((Date.now() - started) / 1000).toFixed(0)}s`);
  }
  ff.stdin.end();
  await closed;
  return file;
}
const pages = [first];
for (let w = 1; w < WORKERS; w++) pages.push(await openPage());
const parts = await Promise.all(pages.map((p, w) => work(w, p)));
await browser.close();

const list = path.join(out, 'parts.txt');
writeFileSync(list, parts.map((p) => `file '${p}'`).join('\n'));
execSync(`ffmpeg -v error -y -f concat -safe 0 -i "${list}" -c copy "${path.join(out, OUTNAME)}"`);
parts.forEach((p) => rmSync(p)); rmSync(list);
console.log(`${OUTNAME} done in ${((Date.now() - started) / 1000).toFixed(0)}s`);
