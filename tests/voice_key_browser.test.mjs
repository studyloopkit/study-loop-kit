// Study Loop Kit — one key for both, in headless Chrome. Opt-in: runs only with SLK_BROWSER=1 and playwright-core
// ($PLAYWRIGHT_CORE, else ~/projects/wordice/node_modules/playwright-core) and Google Chrome; never a visible window.
// Imported by tests/run.mjs (skipped otherwise).
//   SLK_BROWSER=1 node tests/run.mjs
// `slk.py serve` (a temporary lesson folder, its KIT/.env in a temporary folder) → /app/#voice opens the Voice page →
// a FAKE key pasted (Google's answers are mocked: the key "works", the day is used up) → the page sends it to the
// kit → the temporary .env holds it (mode 600) and the page says the films use it too. No real key, no network.

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PW = process.env.PLAYWRIGHT_CORE || path.join(os.homedir(), "projects/wordice/node_modules/playwright-core");
const ON = process.env.SLK_BROWSER === "1" && fs.existsSync(CHROME) && fs.existsSync(PW);
const FAKE = "AIzaSyTEST-not-a-real-key-0123456789abc";

const SERVER = `
import sys, threading
sys.path.insert(0, sys.argv[1] + "/tools")
import slk_cmd_serve as SV
srv = SV.make_server(sys.argv[2], 0, env_root=sys.argv[3])
print(srv.server_address[1], flush=True)
srv.serve_forever()
`;

test("one key for both in headless Chrome: #voice, paste, KIT/.env (SLK_BROWSER=1)", { skip: ON ? false : "set SLK_BROWSER=1 (needs Chrome and playwright-core)" }, async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "slk-vk-browser-"));
  const lessons = path.join(tmp, "lessons"), kit = path.join(tmp, "kit"), env = path.join(kit, ".env");
  fs.mkdirSync(lessons);
  fs.mkdirSync(kit);
  const py = spawn("python3", ["-c", SERVER, ROOT, lessons, kit], { stdio: ["ignore", "pipe", "inherit"] });
  const port = await new Promise((res, rej) => {
    py.stdout.once("data", (d) => res(parseInt(String(d), 10)));
    py.once("exit", () => rej(new Error("the server stopped")));
  });
  const pw = createRequire(import.meta.url)(PW);
  const browser = await pw.chromium.launch({ executablePath: CHROME, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 360, height: 740 }, locale: "en" });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    const google = [];
    await page.route("https://generativelanguage.googleapis.com/**", (route) => {
      const u = route.request().url();
      google.push(u);
      if (/\/models\?/.test(u)) return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
      return route.fulfill({ status: 429, contentType: "application/json",
        body: JSON.stringify({ error: { code: 429, message: "GenerateRequestsPerDayPerProjectPerModel-FreeTier" } }) });
    });
    await page.goto("http://127.0.0.1:" + port + "/app/?lang=en#voice");
    await page.waitForSelector("#voice-key-input", { timeout: 10000 });
    assert.equal(await page.evaluate(() => location.hash), "", "the #voice part is cleared once read");
    assert.equal(await page.isVisible("#voice-studio"), true, "the Google AI Studio link");
    await page.waitForFunction(() => window.SLK && SLK.app && SLK.app.state && SLK.app.state.api === "/api/", null, { timeout: 10000 });
    await page.fill("#voice-key-input", FAKE);
    await page.press("#voice-key-input", "Enter");
    for (let i = 0; i < 100 && !fs.existsSync(env); i++) await new Promise((r) => setTimeout(r, 100));
    assert.equal(fs.readFileSync(env, "utf8"), "GEMINI_API_KEY=" + FAKE + "\n");
    assert.equal(fs.statSync(env).mode & 0o777, 0o600);
    await page.waitForSelector("#voice-films:not([hidden])", { timeout: 10000 });
    assert.equal(await page.textContent("#voice-films"), "The films made on this computer use this key too.");
    assert.ok(google.length >= 1 && google.every((u) => !u.includes(FAKE)), "the key only in a header, never in a URL");
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    py.kill();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
