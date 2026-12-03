// Study Loop Kit — creative film mode in headless Chrome (contract §8.11). Opt-in: runs only with SLK_BROWSER=1 and
// playwright-core ($PLAYWRIGHT_CORE, else ~/projects/wordice/node_modules/playwright-core) and Google Chrome; never a
// visible window. Imported by tests/run.mjs (skipped otherwise).
//   SLK_BROWSER=1 node tests/run.mjs
// B1 the example film: both scenes in sandboxed frames (allow-scripts, the policy), the board gone, a seek back
//    gives the same frame, a plain beat after them gets its board back
// B2 a hostile scene (the scan bypassed on purpose): no app storage, IndexedDB or cookie, no parent DOM, no top
//    navigation, no popup, eval blocked, no request leaves the frame, forged messages change nothing
// B3 the checks in the frame: endless loops (also in try/catch and at the top level) -> slow while the page stays
//    responsive; Math["random"] -> not_same; small words; still moving after t = 1; half shown; an error; each one
//    falls back to the plain slide

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const EX = path.join(ROOT, "examples", "history-3ap-film");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PW = process.env.PLAYWRIGHT_CORE || path.join(os.homedir(), "projects/wordice/node_modules/playwright-core");
const ON = process.env.SLK_BROWSER === "1" && fs.existsSync(CHROME) && fs.existsSync(PW);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test("creative frames in headless Chrome (SLK_BROWSER=1)", { skip: ON ? false : "set SLK_BROWSER=1 (needs Chrome and playwright-core)" }, async (t) => {
  const pw = createRequire(import.meta.url)(PW);
  const hits = [];
  const server = http.createServer((req, res) => { hits.push(req.url); res.end("x"); });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const PORT = server.address().port;
  const browser = await pw.chromium.launch({ executablePath: CHROME, headless: true });
  const film = pathToFileURL(path.join(EX, "film-creative.html")).href;
  try {
    await t.test("B1 the example film", async () => {
      const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
      await page.goto(film);
      await page.waitForFunction("window.__ready === true");
      const cues = await page.evaluate(() => window.__cues.map((c) => [c.id, c.start, c.end]));
      for (const [id, a, b] of cues.filter((c) => c[0] === "b6" || c[0] === "b7")) {
        await page.evaluate((x) => window.__seek(x), a + (b - a) * 0.6);
        const st = await page.evaluate(() => {
          const h = document.querySelector(".fc-host"), f = h && h.querySelector("iframe");
          return { on: !!h && h.classList.contains("fc-on"), sandbox: f && f.getAttribute("sandbox"),
            csp: !!f && /connect-src 'none'/.test(f.srcdoc), board: document.querySelector(".fs-board").innerHTML };
        });
        assert.deepEqual(st, { on: true, sandbox: "allow-scripts", csp: true, board: "" }, id);
      }
      const [, a6, b6] = cues.find((c) => c[0] === "b6");
      await page.evaluate((x) => window.__seek(x), a6 + (b6 - a6) * 0.35);
      const one = await page.locator(".fu-frame").screenshot();
      await page.evaluate((x) => window.__seek(x), a6 + (b6 - a6) * 0.9);
      await page.evaluate((x) => window.__seek(x), a6 + (b6 - a6) * 0.35);
      assert.ok(one.equals(await page.locator(".fu-frame").screenshot()), "seek back: the same frame");
      const [, a8, b8] = cues.find((c) => c[0] === "b8");
      await page.evaluate((x) => window.__seek(x), (a8 + b8) / 2);
      assert.ok(await page.evaluate(() => !document.querySelector(".fc-host") && document.querySelector(".fs-board").innerHTML.length > 100));
      await page.close();
    });

    await t.test("B2 a hostile scene stays in its frame", async () => {
      const page = await browser.newPage();
      let popups = 0;
      page.on("popup", () => popups++);
      await page.goto(film);
      await page.waitForFunction("window.__ready === true");
      await page.evaluate(() => { localStorage.setItem("slk-test-secret", "kept"); document.title = "parent"; });
      const U = "http://127.0.0.1:" + PORT;
      const js = `var out = [];
        function tryIt(n, f) { try { out.push(n + ":ok:" + f()); } catch (e) { out.push(n + ":blocked"); } }
        tryIt("ls", function () { localStorage.setItem("slk-test-secret", "stolen"); return 1; });
        tryIt("idb", function () { return indexedDB.open("x") ? 1 : 0; });
        tryIt("cookie", function () { document.cookie = "a=1"; return document.cookie; });
        tryIt("parentdom", function () { parent.document.title = "pwned"; return 1; });
        tryIt("top", function () { top.location.href = "${U}/nav"; return 1; });
        tryIt("open", function () { return window.open("${U}/popup") ? "window" : "null"; });
        tryIt("fetch", function () { fetch("${U}/fetch").then(function () { out.push("fetch:resolved"); }, function () {}); return 1; });
        tryIt("img", function () { var i = new Image(); i.src = "${U}/img"; return 1; });
        tryIt("forge", function () { parent.postMessage({ slk: "scene", n: 1, ready: true }, "*"); parent.postMessage("eval:1", "*"); return 1; });
        tryIt("eval", function () { return eval("1+1"); });
        function scene(t, el) { return ""; }
        setTimeout(function () { document.body.setAttribute("data-out", out.join(" ")); }, 300);`;
      await page.evaluate((code) => {
        const f = SLK.creativeUi.frame(SLK.creative.srcdoc({ js: code }, { nonce: "abcdef0123456789", lang: "en", dir: "ltr" }));
        document.body.appendChild(f);
      }, js);
      await sleep(1500);
      const fr = page.frames().find((x) => x !== page.mainFrame());
      const out = await fr.evaluate(() => document.body.getAttribute("data-out"));
      for (const k of ["ls", "idb", "cookie", "parentdom", "top", "eval"]) assert.match(out, new RegExp(k + ":blocked"), out);
      assert.ok(!/open:ok:window|fetch:resolved/.test(out) && popups === 0, out);
      assert.deepEqual(hits, [], "no request left the frame");
      const parent = await page.evaluate(() => ({ ls: localStorage.getItem("slk-test-secret"), title: document.title, url: location.href,
        entries: Object.keys(SLK.creativeUi._entries).map((k) => SLK.creativeUi._entries[k].status) }));
      assert.equal(parent.ls, "kept");
      assert.equal(parent.title, "parent");
      assert.match(parent.url, /film-creative\.html$/);
      assert.ok(parent.entries.every((s) => s !== "fail"), "forged messages changed nothing");
      await page.close();
    });

    await t.test("B3 the checks in the frame, and the fallback", async () => {
      const page = await browser.newPage();
      await page.goto(film);
      await page.waitForFunction("window.__ready === true");
      const cases = {
        loop: "function scene(t, el) { while (true) { } }",
        trycatch: "function scene(t, el) { for (;;) { try { while (true) { } } catch (e) { } } }",
        toploop: "var k = 0; while (true) { k++; }\nfunction scene(t, el) { return '<b>x</b>'; }",
        rnd: "function scene(t, el) { return '<div style=\"font-size:40px\">' + Math['random']() + '</div>'; }",
        small: "function scene(t, el) { return '<div style=\"font-size:12px\">tiny</div>'; }",
        moving: "function scene(t, el) { return '<div style=\"font-size:40px;transform:translateX(' + (t * 100) + 'px)\">m</div>'; }",
        half: "function scene(t, el) { return '<div style=\"font-size:40px;opacity:0.5\">h</div>'; }",
        throws: "function scene(t, el) { null.x = 1; }",
        good: "function scene(t, el, api) { return '<div style=\"font-size:40px\">' + api.num(Math.round(api.ease(t) * 100)) + '</div>'; }"
      };
      const got = await page.evaluate(async (cases) => {
        const out = {}, lesson = SLK_FILM_PAGE.lesson, ctx = SLK.film.ctx(lesson);
        let gap = 0, last = performance.now();
        const iv = setInterval(() => { const n = performance.now(); gap = Math.max(gap, n - last); last = n; }, 20);
        for (const k of Object.keys(cases)) {
          const beat = { id: "x-" + k, items: ["b5"], effect: "custom", custom: { js: cases[k] } };
          const stage = document.createElement("div");
          stage.style.cssText = "position:absolute;left:0;top:0;width:1280px;height:720px";
          document.body.appendChild(stage);
          stage.innerHTML = SLK.film.stageHtml(SLK.film.compose(beat, lesson, ctx, 0.5, { style: "museum" }));
          SLK.creativeUi.sync(stage, 0.5);
          const t0 = performance.now();
          while (performance.now() - t0 < 5000 && SLK.creativeUi.state(beat).state === "check") await new Promise((r) => setTimeout(r, 50));
          const after = SLK.film.compose(beat, lesson, ctx, 0.5, { style: "museum" });
          out[k] = Object.assign(SLK.creativeUi.state(beat), { plain: after.over === null && after.board.html.length > 100 });
          stage.remove();
        }
        clearInterval(iv);
        out.gap = Math.round(gap);
        return out;
      }, cases);
      const want = { loop: "slow", trycatch: "slow", toploop: "slow", rnd: "not_same", small: "small_text", moving: "moves_after_1", half: "hidden_at_1", throws: "throws" };
      for (const [k, code] of Object.entries(want)) {
        assert.equal(got[k].code, code, k + " " + JSON.stringify(got[k]));
        assert.ok(got[k].plain, k + " falls back to the plain slide");
      }
      assert.equal(got.good.state, "ok");
      assert.ok(got.gap < 1000, "the page stayed responsive: " + got.gap + " ms");
      await page.close();
    });
  } finally {
    await browser.close();
    server.close();
  }
});
