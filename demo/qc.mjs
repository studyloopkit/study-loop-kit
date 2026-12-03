// Frame QC of the demo film: a frame every STEP seconds at 1920 x 1080 (headless), then contact sheets of 4 x 4.
//   node demo/qc.mjs <lang> <outDir> [step=0.5] [t1,t2,…]     (a list of times instead of the grid: single frames)
// Writes outDir/t<time>.jpg and outDir/sheet-<n>.jpg (each tile labelled with its time). Also checks page errors.
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";

const HERE = path.dirname(new URL(import.meta.url).pathname);
const PW = process.env.PLAYWRIGHT_CORE || path.join(os.homedir(), "projects/wordice/node_modules/playwright-core");
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const FF = process.env.FFMPEG || "ffmpeg";
const [lang, outDir, stepArg, list] = process.argv.slice(2);
const STEP = +(stepArg || 0.5);
fs.mkdirSync(outDir, { recursive: true });
const pw = createRequire(import.meta.url)(PW);
const browser = await pw.chromium.launch({ executablePath: CHROME, headless: true, args: ["--force-color-profile=srgb", "--font-render-hinting=none", "--allow-file-access-from-files"] });
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") errors.push(m.text()); });
  await page.goto(pathToFileURL(path.join(HERE, "film.html")).href + "?lang=" + lang);
  await page.waitForFunction("window.__ready === true", null, { timeout: 60000 });
  const D = await page.evaluate(() => window.__duration);
  const times = list ? list.split(",").map(Number) : Array.from({ length: Math.floor(D / STEP) + 1 }, (_, i) => +(i * STEP).toFixed(2));
  const files = [];
  for (const t of times) {
    await page.evaluate((x) => window.__seek(x), t);
    const f = path.join(outDir, `t${t.toFixed(2).padStart(6, "0")}.jpg`);
    await page.screenshot({ path: f, type: "jpeg", quality: 72 });
    files.push([t, f]);
  }
  if (!list) {
    for (let i = 0; i < files.length; i += 16) {
      const part = files.slice(i, i + 16), args = [];
      part.forEach(([, f]) => args.push("-i", f));
      const fc = part.map(([t], k) => `[${k}:v]scale=480:270,drawtext=text='${t.toFixed(1)}':x=8:y=8:fontsize=26:fontcolor=white:box=1:boxcolor=black@0.6[v${k}]`).join(";") +
        ";" + part.map((_, k) => `[v${k}]`).join("") + `xstack=inputs=${part.length}:layout=` +
        part.map((_, k) => `${(k % 4) * 480}_${Math.floor(k / 4) * 270}`).join("|") + ":fill=white[o]";
      execFileSync(FF, ["-v", "error", "-y", ...args, "-filter_complex", part.length > 1 ? fc : `[0:v]scale=480:270[o]`, "-map", "[o]", "-q:v", "4", path.join(outDir, `sheet-${String(i / 16).padStart(2, "0")}.jpg`)]);
    }
  }
  console.log(`${lang}: ${D} s, ${files.length} frames -> ${outDir}` + (errors.length ? `\nPAGE ERRORS:\n${errors.join("\n")}` : ""));
} finally {
  await browser.close();
}
