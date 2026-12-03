// QA gates for a beat-motion / Prezi-canvas film. Run before --beats review and before full render.
//   node verify.mjs film.html [--min-text 22]   (size comes from M.film({width, height}))
// Exits 1 on a hard failure. Warnings are printed with the time and element so they can be fixed.
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function loadPlaywright() {
  const candidates = [];
  if (process.env.PLAYWRIGHT_CORE) candidates.push(process.env.PLAYWRIGHT_CORE);
  if (process.env.PLAYWRIGHT_PATH) candidates.push(process.env.PLAYWRIGHT_PATH);
  const dirs = [process.cwd(), __dirname, path.resolve(__dirname, '..'), path.resolve(__dirname, '../..')];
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

const { chromium } = await loadPlaywright();

const argv = process.argv.slice(2), opt = {}; let file;
for (let i = 0; i < argv.length; i++) argv[i].startsWith('--') ? (opt[argv[i].slice(2)] = argv[++i]) : (file = argv[i]);
if (!file) { console.error('Usage: node verify.mjs <film.html> [--min-text 22] [--query k=v]'); process.exit(1); }

let SW = 1440, SH = 1440; const MIN_TEXT = +(opt['min-text'] || 22);
const fails = [], warns = [];
const fail = m => { fails.push(m); console.log('FAIL', m); }, warn = m => { warns.push(m); console.log('warn', m); }, pass = m => console.log('pass', m);

// 1. static source rules
const src = readFileSync(file, 'utf8').replace(/<script[^>]+src=[^>]+><\/script>/g, '').replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|\/\/[^\n]*/g, '');
const rules = [
  [/\bsetTimeout\s*\(|\bsetInterval\s*\(/, 'timers (setTimeout/setInterval) — state must be a function of t'],
  [/\bDate\.now\s*\(/, 'wall clock read in the film'],
  [/\bMath\.random\s*\(/, 'Math.random — use a seeded hash'],
  [/transition\s*:\s*(?!none)[^;"'}]+/i, 'CSS transition declared'],
  [/animation\s*:\s*(?!none)[^;"'}]+|@keyframes/i, 'CSS animation declared'],
  [/will-change\s*:/i, 'will-change (text under the camera scale renders blurry)'],
  [/linear-gradient|radial-gradient/i, 'gradient in the film (banned on UI chrome — check it is not chrome)'],
  [/box-shadow\s*:[^;]*\b(\d{2,})px\s+\d+px\s+rgba?\([^)]*\)/i, 'large shadow — looks like a glow?'],
];
for (const [re, msg] of rules) { const m = src.match(re); if (m) (/gradient|shadow/.test(msg) ? warn : fail)(`${msg}: "${m[0].slice(0, 60)}"`); }
if (!fails.length) pass('source: no timers, clocks, transitions, keyframes or will-change');

const exe = findChrome();
const launchOpts = { args: ['--allow-file-access-from-files'] };
if (exe) launchOpts.executablePath = exe;
const browser = await chromium.launch(launchOpts);
try {
  let page = await browser.newPage();
  const U = pathToFileURL(path.resolve(file)); if (opt.query) new URLSearchParams(opt.query).forEach((v, k) => U.searchParams.set(k, v));
  await page.goto(U.href); await page.waitForFunction('window.__ready === true', null, { timeout: 30000 });
  ({ width: SW, height: SH } = (await page.evaluate(() => window.__size)) || { width: SW, height: SH }); await page.close();
  page = await browser.newPage({ viewport: { width: SW, height: SH } });
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await page.goto(U.href);
  await page.waitForFunction('window.__ready === true', null, { timeout: 30000 });
  if (errors.length) fail('page errors: ' + errors.join(' | '));
  const D = await page.evaluate(() => window.__duration);
  const seek = t => page.evaluate(t => window.__seek(t), t);
  const snap = () => page.screenshot({ type: 'png' });
  // pixel diff with tolerance: 3D-composited layers can differ by ±1 LSB between renders, which is invisible.
  const pxdiff = (A, B) => page.evaluate(async ([a, b]) => {
    const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = 'data:image/png;base64,' + s; });
    const [x, y] = await Promise.all([load(a), load(b)]), c = document.createElement('canvas'); c.width = x.width; c.height = x.height; const g = c.getContext('2d');
    g.drawImage(x, 0, 0); const d1 = g.getImageData(0, 0, c.width, c.height).data; g.clearRect(0, 0, c.width, c.height); g.drawImage(y, 0, 0); const d2 = g.getImageData(0, 0, c.width, c.height).data;
    let n = 0, mx = 0, x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0;
    for (let i = 0; i < d1.length; i += 4) { const d = Math.abs(d1[i] - d2[i]) + Math.abs(d1[i + 1] - d2[i + 1]) + Math.abs(d1[i + 2] - d2[i + 2]); mx = Math.max(mx, d); if (d > 12) { n++; const px = (i / 4) % c.width, py = Math.floor(i / 4 / c.width); x0 = Math.min(x0, px); y0 = Math.min(y0, py); x1 = Math.max(x1, px); y1 = Math.max(y1, py); } }
    return { n, mx, box: n ? [x0, y0, x1, y1].join(',') : '-' };
  }, [A.toString('base64'), B.toString('base64')]);

  // 2. computed styles: nothing animates on its own
  const live = await page.evaluate(() => [...document.querySelectorAll('*')].filter(e => { const s = getComputedStyle(e); return (parseFloat(s.transitionDuration) > 0) || (s.animationName !== 'none') || (s.willChange !== 'auto'); }).map(e => e.id || e.className || e.tagName).slice(0, 8));
  live.length ? fail('elements with transition/animation/will-change: ' + live.join(', ')) : pass('computed: no element transitions, animates or has will-change');

  // 3. determinism: same t, same pixels, regardless of seek history
  for (const t of [D * 0.13, D * 0.51, D * 0.87]) {
    await seek(t); const a = await snap(); await seek(D * 0.99); await seek(0.01); await seek(t); const b = await snap();
    if (!a.equals(b)) { const d = await pxdiff(a, b); if (d.n > 0) fail(`seek(${t.toFixed(3)}) differs after seeking elsewhere (${d.n} px, box ${d.box}) — state is carried between frames`); else console.log(`info: seek(${t.toFixed(3)}) differs only by compositing noise (max ${d.mx}/765)`); }
  }
  if (!fails.some(f => f.startsWith('seek('))) pass('determinism: 3 times reproduce exactly after out-of-order seeks');

  const looped = await page.evaluate(() => M.LOOP > 0);
  if (!looped) console.log('info: film is not a loop (M.film({loop:false})): seam checks skipped');
  // 4. loop seam: first frame == last frame, and the step across the seam is an ordinary step
  if (looped) {
    await seek(0); const f0 = await snap(); await seek(D); const fD = await snap();
    f0.equals(fD) || (await pxdiff(f0, fD)).n === 0 ? pass('loop: frame(0) === frame(D)') : fail('loop: frame(0) !== frame(D)');
    const geo = () => page.evaluate(() => [...document.querySelectorAll('[id], [data-swap]')].map(e => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height, +getComputedStyle(e).opacity]; }));
    const dist = (a, b) => Math.max(...a.map((r, i) => Math.max(...r.map((v, k) => Math.abs(v - b[i][k]) * (k === 4 ? 100 : 1)))));
    const dt = 1 / 60;
    await seek(D - dt); const gA = await geo(); await seek(0); const gB = await geo(); await seek(dt); const gC = await geo(); await seek(2 * dt); const gE = await geo();
    const seam = dist(gA, gB), after = Math.max(dist(gB, gC), dist(gC, gE), 0.5);
    seam <= after * 1.6 + 0.5 ? pass(`loop: seam step ${seam.toFixed(2)}px vs next steps ${after.toFixed(2)}px`) : fail(`loop: seam jumps ${seam.toFixed(2)}px vs ${after.toFixed(2)}px after it (cursor/spring not at rest or not periodic)`);
  }

  // 5. sampled sweeps at 120 Hz: swap overlap, readable text, content inside the frame
  const report = await page.evaluate(({ D, SW, SH, MIN_TEXT }) => {
    const out = { overlap: [], small: [], clipped: [] }, seen = new Set();
    for (let t = 0; t < D; t += 1 / 120) {
      window.__seek(t);
      const groups = new Map();
      for (const e of document.querySelectorAll('[data-swap]')) {
        const op = +getComputedStyle(e).opacity; if (op < 0.5 || getComputedStyle(e).visibility === 'hidden') continue;
        const g = e.parentElement; groups.set(g, (groups.get(g) || []).concat(e.dataset.swap));
      }
      for (const [g, list] of groups) if (list.length > 1) { const k = 'o' + list.join('+'); if (!seen.has(k)) { seen.add(k); out.overlap.push(`${t.toFixed(2)}s ${list.join(' + ')}`); } }
      if (Math.round(t * 120) % 15) continue; // readability/clipping every 1/8 s
      for (const e of document.querySelectorAll('[data-swap] *, [data-swap]')) {
        if (!e.childNodes.length || ![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
        const s = getComputedStyle(e); let o = 1, p = e; while (p && p !== document.body) { o *= +getComputedStyle(p).opacity; p = p.parentElement; }
        if (o < 0.9) continue;
        const r = e.getBoundingClientRect(), px = parseFloat(s.fontSize) * (r.height / Math.max(1, e.offsetHeight));
        const label = (e.textContent.trim().slice(0, 16)) + '@' + (e.closest('[data-swap]')?.dataset.swap || '');
        if (px < MIN_TEXT && !seen.has('s' + label)) { seen.add('s' + label); out.small.push(`${t.toFixed(2)}s "${label}" ${px.toFixed(1)}px`); }
        if ((r.left < 24 || r.top < 24 || r.right > SW - 24 || r.bottom > SH - 24) && !seen.has('c' + label)) { seen.add('c' + label); out.clipped.push(`${t.toFixed(2)}s "${label}"`); }
      }
    }
    return out;
  }, { D, SW, SH, MIN_TEXT });
  report.overlap.length ? report.overlap.forEach(m => warn('swap overlap (two layers >50% at once): ' + m)) : pass('swaps: never two content layers above 50% in one container');
  report.small.forEach(m => warn(`text under ${MIN_TEXT}px on screen: ` + m));
  report.clipped.forEach(m => warn('text within 24px of the frame edge: ' + m));
  if (!report.small.length && !report.clipped.length) pass(`text: >= ${MIN_TEXT}px on screen and inside the frame`);

  // 6. motion-principles heuristics (warnings): the hook and frame-filling text
  const heur = await page.evaluate(({ D, SW }) => {
    const out = { empty: [], small: [] };
    const visibleText = () => [...document.querySelectorAll('body *')].filter(e => {
      if (![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) return false;
      let o = 1, p = e; while (p && p !== document.body) { const cs = getComputedStyle(p); if (cs.display === 'none' || cs.visibility === 'hidden') return false; o *= +cs.opacity; p = p.parentElement; }
      return o > 0.8;
    });
    for (let t = 0; t < D; t += 0.5) {
      window.__seek(t);
      const lineOf = e => { let p = e; while (p.parentElement && (getComputedStyle(p).display === 'inline' || /flex/.test(getComputedStyle(p.parentElement).display))) p = p.parentElement; return p; };
      const boxes = [...new Set(visibleText().map(lineOf))].map(e => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); }).filter(r => r.width > 2 && r.right > 0 && r.left < SW);
      const shapes = [...document.querySelectorAll('body *')].filter(e => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 40 && r.height > 40 && cs.visibility !== 'hidden' && +cs.opacity > 0.3 && cs.display !== 'none' && (cs.backgroundColor !== 'rgba(0, 0, 0, 0)' || e.tagName === 'svg' || e.tagName === 'IMG' || e.tagName === 'CANVAS'); });
      if (t <= 0.5 && !boxes.length && shapes.length <= 2) out.empty.push(t);
      const widest = Math.max(0, ...boxes.map(r => r.width));
      if (boxes.length && widest < SW * 0.35) out.small.push(`${t.toFixed(1)}s (${Math.round(widest / SW * 100)}%)`);
    }
    return out;
  }, { D, SW });
  if (heur.empty.length) warn(`hook: nothing on screen at ${heur.empty.join(', ')} s. Frame 0 should be a composed still, with motion by 0.1–0.3 s`);
  if (heur.small.length) warn(`web-sized text: the widest text is under 35% of the frame at ${heur.small.length} sampled moments (e.g. ${heur.small.slice(0, 6).join(', ')}). Hero text should fill 60–80%`);
} finally { await browser.close(); }
console.log(`\n${fails.length} failures, ${warns.length} warnings`);
process.exit(fails.length ? 1 : 0);
