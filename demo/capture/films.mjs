// Study Loop Kit demo film — frames of REAL lesson films drawn by the kit's own film stage (app/core/filmstage.js), at
// 1920 x 1080 through the page's window.__seek(t). Headless only.
//   node demo/capture/films.mjs <film.html> <outDir> <seg> [<seg> …]     seg = "b1:0.5-2.5" (beat id: seconds into that beat,
//   or shares of it: "b1:45%-72%")
//   env FPS (default 15). Writes outDir/f0000.jpg … and outDir/frames.json {fps, n, segs}.
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";

const PW = process.env.PLAYWRIGHT_CORE || path.join(os.homedir(), "projects/wordice/node_modules/playwright-core");
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const FF = process.env.FFMPEG || "ffmpeg";
const [file, outDir, ...segs] = process.argv.slice(2);
const FPS = +(process.env.FPS || 15);
fs.mkdirSync(outDir, { recursive: true });
for (const f of fs.readdirSync(outDir)) if (/^f\d+\.(jpg|png)$/.test(f)) fs.unlinkSync(path.join(outDir, f));
const pw = createRequire(import.meta.url)(PW);
const browser = await pw.chromium.launch({ executablePath: CHROME, headless: true, args: ["--force-color-profile=srgb", "--font-render-hinting=none", "--allow-file-access-from-files"] });
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(pathToFileURL(path.resolve(file)).href);
  await page.waitForFunction("window.__ready === true", null, { timeout: 30000 });
  const cues = await page.evaluate(() => window.__cues.map((c) => ({ id: c.id, start: c.start, end: c.end })));
  let n = 0;
  const meta = [];
  for (const s of segs) {
    const [id, range] = s.split(":");
    const c = cues.find((x) => x.id === id);
    if (!c) throw new Error("no beat " + id);
    // seconds into the beat, or a share of the beat ("45%")
    const [a, b] = range.split("-").map((v) => (v.endsWith("%") ? (parseFloat(v) / 100) * (c.end - c.start) : Number(v)));
    const first = n;
    for (let t = a; t < b - 1e-6; t += 1 / FPS) {
      await page.evaluate((x) => window.__seek(x), Math.min(c.end - 0.01, c.start + t));
      const png = path.join(outDir, `f${String(n).padStart(4, "0")}.png`);
      await page.screenshot({ path: png });
      // 1440 x 810 JPEG: the demo shows the film in a frame smaller than the screen
      execFileSync(FF, ["-v", "error", "-y", "-i", png, "-vf", "scale=1440:810:flags=lanczos", "-q:v", "3", png.replace(/\.png$/, ".jpg")]);
      fs.unlinkSync(png);
      n++;
    }
    meta.push({ beat: id, from: a, to: b, first, n: n - first });
  }
  if (errors.length) throw new Error(errors.join("\n"));
  fs.writeFileSync(path.join(outDir, "frames.json"), JSON.stringify({ fps: FPS, n, segs: meta }, null, 1));
  console.log(`${path.basename(outDir)}: ${n} frames`);
} finally {
  await browser.close();
}
