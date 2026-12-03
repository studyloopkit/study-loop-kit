// Full streaming render without a subframe folder: JPEG subframes are piped in order into ffmpeg (tmix blend),
// so a multi-minute explainer needs only the final mp4 on disk.
//   node render_stream.mjs lesson/film.html --audio lesson/mix.wav --out lesson/out --name lesson-01 [--fps 30 --sub 2 --workers 4 --crf 16]
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function loadPlaywright(filmFile) {
  const candidates = [];
  if (process.env.PLAYWRIGHT_CORE) candidates.push(process.env.PLAYWRIGHT_CORE);
  if (process.env.PLAYWRIGHT_PATH) candidates.push(process.env.PLAYWRIGHT_PATH);
  const dirs = [
    process.cwd(),
    __dirname,
    path.resolve(__dirname, '..'),
    path.resolve(__dirname, '../..'),
    ...(filmFile ? [path.dirname(path.resolve(filmFile))] : []),
  ];
  for (const d of dirs) {
    candidates.push(path.join(d, 'node_modules/playwright-core'));
    candidates.push(path.join(d, '.claude/skills/beat-motion/scripts/node_modules/playwright-core'));
  }
  for (const c of candidates) {
    if (c && existsSync(c)) {
      try { return createRequire(import.meta.url)(c); } catch {}
    }
  }
  for (const d of dirs) {
    try { return createRequire(path.join(d, 'package.json'))('playwright-core'); } catch {}
  }
  try { return await import('playwright-core'); } catch {}
  throw new Error('playwright-core not found. Run `npm install playwright-core` or set PLAYWRIGHT_CORE=/path/to/playwright-core.');
}

function findChrome() {
  const candidates = [
    process.env.CHROME,
    process.env.CHROME_BIN,
    process.env.PUPPETEER_EXECUTABLE_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/opt/homebrew/bin/chromium',
    '/usr/local/bin/chromium',
  ];
  return candidates.find(c => c && existsSync(c));
}

function findFfmpeg() {
  if (process.env.FFMPEG && existsSync(process.env.FFMPEG)) return process.env.FFMPEG;
  const bases = [process.cwd(), __dirname, path.resolve(__dirname, '..')];
  for (const base of bases) {
    try {
      const f = createRequire(path.join(base, 'package.json'))('ffmpeg-static');
      if (f && existsSync(f)) return f;
    } catch {}
    for (const rel of ['bin/ffmpeg', '../bin/ffmpeg']) {
      const p = path.join(base, rel);
      if (existsSync(p)) return p;
    }
  }
  for (const p of ['/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg', '/usr/bin/ffmpeg']) {
    if (existsSync(p)) return p;
  }
  return 'ffmpeg';
}

const argv = process.argv.slice(2), opt = {};
let file;
for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (a.startsWith('--')) opt[a.slice(2)] = argv[++i]; else file = a; }
if (!file) { console.error('Usage: node render_stream.mjs <film.html> [--audio mix.wav] [--out out/] [--name film] [--fps 30 --sub 2 --workers 4 --crf 16]'); process.exit(1); }

const { chromium } = await loadPlaywright(file);
const name = opt.name || path.basename(file, '.html'), out = path.resolve(opt.out || path.join(path.dirname(file), 'out'));
const FPS = +(opt.fps || 30), SUB = +(opt.sub || 2), SHUTTER = +(opt.shutter ?? 0.5), WORKERS = +(opt.workers || 4), AHEAD = 240;
const FF = findFfmpeg();
const ff = args => execFileSync(FF, ['-v', 'error', '-y', ...args], { stdio: 'inherit' });
mkdirSync(out, { recursive: true });

const exe = findChrome();
const launchOpts = { args: ['--force-color-profile=srgb', '--font-render-hinting=none', '--disable-lcd-text', '--allow-file-access-from-files'] };
if (exe) launchOpts.executablePath = exe;
const browser = await chromium.launch(launchOpts);

let SW = 1920, SH = 1080;
async function openPage() {
  const page = await browser.newPage({ viewport: { width: SW, height: SH }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(pathToFileURL(path.resolve(file)).href, { waitUntil: 'load' });
  await page.waitForFunction('window.__ready === true', null, { timeout: 30000 });
  if (errors.length) throw new Error(errors.join('\n'));
  page.errors = errors;
  return page;
}

try {
  const probe = await openPage();
  const meta = await probe.evaluate(() => ({ D: window.__duration, cues: window.__cues || [], size: window.__size }));
  if (meta.size) ({ width: SW, height: SH } = meta.size);
  await probe.close();
  writeFileSync(path.join(out, `${name}-cues.json`), JSON.stringify(meta.cues, null, 1));
  console.log(`${name}: ${SW}x${SH}, ${meta.D}s`);

  const N = Math.round(meta.D * FPS), total = N * SUB, video = path.join(out, `${name}-video.mp4`);
  const tOf = j => { const i = Math.floor(j / SUB), k = j % SUB; return (i + (SUB > 1 ? ((k + 0.5) / SUB - 0.5) * SHUTTER : 0)) / FPS; };
  const vf = SUB > 1 ? `tmix=frames=${SUB}:weights='${Array(SUB).fill(1).join(' ')}',select='eq(mod(n\\,${SUB})\\,${SUB - 1})',setpts=N/${FPS}/TB` : 'null';
  const enc = spawn(FF, ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS * SUB), '-i', '-', '-vf', vf, '-r', String(FPS), '-frames:v', String(N),
    '-c:v', 'libx264', '-preset', 'slow', '-crf', String(opt.crf || 16), '-pix_fmt', 'yuv420p', '-movflags', '+faststart', video], { stdio: ['pipe', 'inherit', 'inherit'] });
  const encDone = new Promise((res, rej) => enc.on('close', c => c === 0 ? res() : rej(new Error('ffmpeg exit ' + c))));

  // Workers shoot ahead (at most AHEAD subframes past the writer); the writer feeds ffmpeg strictly in order.
  const ready = new Map(); let next = 0, written = 0; const t0 = Date.now();
  const wake = []; const nudge = () => { while (wake.length) wake.shift()(); };
  const write = async () => {
    while (ready.has(written)) {
      const buf = ready.get(written); ready.delete(written); written++;
      if (!enc.stdin.write(buf)) await new Promise(r => enc.stdin.once('drain', r));
      if (written % 480 === 0) console.log(`  ${written}/${total} subframes  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
    }
    nudge();
  };
  let writing = Promise.resolve();
  await Promise.all(Array.from({ length: WORKERS }, async () => {
    const page = await openPage();
    while (next < total) {
      if (next - written >= AHEAD) { await new Promise(r => wake.push(r)); continue; }
      const j = next++;
      await page.evaluate(t => window.__seek(t), Math.min(meta.D - 1e-4, Math.max(0, tOf(j))));
      if (page.errors.length) throw new Error(`j=${j}: ${page.errors.join('\n')}`);
      ready.set(j, await page.screenshot({ type: 'jpeg', quality: 95, clip: { x: 0, y: 0, width: SW, height: SH } }));
      writing = writing.then(write);
    }
    await page.close();
  }));
  await writing;
  if (written !== total) throw new Error(`wrote ${written}/${total} subframes`);
  enc.stdin.end(); await encDone;

  const final = opt.audio ? path.join(out, `${name}.mp4`) : video;
  if (opt.audio) ff(['-i', video, '-i', path.resolve(opt.audio), '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-t', String(meta.D), final]);
  ff(['-i', final, '-vf', `fps=2,scale=240:-2,tile=7x${Math.ceil(meta.D * 2 / 7)}`, '-frames:v', '1', path.join(out, `${name}-contact.jpg`)]);
  writeFileSync(path.join(out, `${name}-render.json`), JSON.stringify({ file: path.resolve(file), fps: FPS, sub: SUB, shutter: SHUTTER, frames: N, duration: meta.D, size: [SW, SH], audio: opt.audio || null, streamed: true }, null, 1));
  console.log(`done -> ${final}  (${N} frames, ${((Date.now() - t0) / 1000).toFixed(0)}s)`);
} finally { await browser.close(); }
