// Study Loop Kit — the owner's loop in headless Chrome (Stage 9, contract §8.12). Opt-in: runs only with SLK_BROWSER=1
// and playwright-core ($PLAYWRIGHT_CORE, else ~/projects/wordice/node_modules/playwright-core) and Google Chrome; never
// a visible window. Imported by tests/run.mjs (skipped otherwise).
//   SLK_BROWSER=1 node tests/run.mjs
// The story at 360 × 740 in Arabic (file://, the history lesson): a new lesson → the loop strip at step 1 and the
// new-lesson card → Ask my assistant for the lesson film (the Send card follows) → the main card says it is the
// diagnostic test → the first check's answers → step 4 → a reply pasted (marks, 2 new items, a child film that shows
// one of them) → the child-film card → Watch (the player) → back on Home, the card gone, "after the film: today's
// practice" → Start opens the session. No horizontal scroll, no page error.

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PW = process.env.PLAYWRIGHT_CORE || path.join(os.homedir(), "projects/wordice/node_modules/playwright-core");
const ON = process.env.SLK_BROWSER === "1" && fs.existsSync(CHROME) && fs.existsSync(PW);

test("the owner's loop on Home in headless Chrome (SLK_BROWSER=1)", { skip: ON ? false : "set SLK_BROWSER=1 (needs Chrome and playwright-core)" }, async () => {
  const pw = createRequire(import.meta.url)(PW);
  const lessonText = fs.readFileSync(path.join(ROOT, "packs/dz/3ap/history/t1-d1/lesson.json"), "utf8");
  const browser = await pw.chromium.launch({ executablePath: CHROME, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 360, height: 740 }, locale: "ar" });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto(pathToFileURL(path.join(ROOT, "app/index.html")).href);
    await page.waitForFunction(() => window.SLK && SLK.app);
    await page.evaluate((txt) => {
      localStorage.clear();
      SLK.app.store().settings.set({ child: { lang: "ar", gender: "f" } });
      SLK.app.addLesson(txt);
    }, lessonText);
    await page.reload();
    await page.waitForFunction(() => window.SLK && SLK.app && !document.getElementById("view-home").hidden);
    const home = () => page.evaluate(() => ({
      order: [...document.querySelectorAll("#view-home > section")].map((s) => s.id || s.className),
      step: document.getElementById("loop-strip") && document.getElementById("loop-strip").getAttribute("data-step"),
      hint: (document.querySelector("#loop-strip .loop-hint") || {}).textContent || "",
      why: (document.querySelector("#today .today-why") || {}).textContent || "",
      wide: document.documentElement.scrollWidth > window.innerWidth
    }));
    const go = (v) => page.evaluate((x) => SLK.app.go(x), v);

    // a new lesson: the strip at the film, the new-lesson card, then the main card (the diagnostic test)
    let h = await home();
    assert.deepEqual(h.order.slice(0, 3), ["loop-strip", "card-loop-new", "today"]);
    assert.equal(h.step, "1");
    assert.match(h.why, /^الاِخْتِبارُ التَّشْخيصِيّ/);
    assert.equal(h.wide, false);
    const rtl = await page.evaluate(() => {
      const li = [...document.querySelectorAll("#loop-strip .loop-step")].map((x) => x.getBoundingClientRect().left);
      return li.every((x, i) => i === 0 || x < li[i - 1]);
    });
    assert.ok(rtl, "step 1 on the right, step 5 on the left");
    const small = await page.evaluate(() => [...document.querySelectorAll("#card-loop-new .btn")].filter((b) => b.getBoundingClientRect().height < 44).length);
    assert.equal(small, 0, "buttons ≥ 44 px");

    // Ask my assistant for the lesson film → the request is stored, the Send card appears
    await page.click("#btn-loop-ask");
    h = await home();
    assert.ok(h.order.includes("card-send"));
    assert.ok(await page.evaluate(() => SLK.app.store().requests.list().some((q) => q.kind === "film")));

    // the first check (one answer per skill, in the app; only the first right)
    await page.evaluate(() => {
      const st = SLK.app.store(), L = st.lessons.all()[0], t0 = Date.now() - 3600000;
      st.events.add(L.skills.map((s, i) => {
        const it = L.items.find((x) => x.skill === s.id && x.type !== "fact");
        return SLK.evidence.make({ lesson: L.id, skill: s.id, item: it.id + "#k1", component: it.type, score: i === 0 ? 1 : 0, max: 1,
          support: "none", response: "selected", where: "app", by: "auto", t: SLK.evidence.fmtTime(t0 + i * 1000) });
      }));
    });
    await go("home");
    h = await home();
    assert.equal(h.step, "4");
    assert.ok(!h.order.includes("card-loop-new"));

    // the assistant's reply: 2 new items, a child film that shows one of them, answering the focus_film request
    const reply = await page.evaluate(() => {
      const X = SLK.exchange, st = SLK.app.store(), L = st.lessons.all()[0];
      const q = X.requests(X.stateOf(st), Date.now(), { focusFilms: true }).find((r) => r.kind === "focus_film");
      const sk = q ? q.skills[0] : "S2";
      const old = L.items.find((x) => x.skill === sk && x.type === "choice") || L.items.find((x) => x.skill === sk && x.type !== "fact");
      return JSON.stringify({ slk: 1, kind: "sync", from: "assistant", id: "s-loop-story", in_reply_to: null,
        answers: q ? [{ request: q.id, done: true }] : [],
        // a mark from a sheet the child did on paper (the assistant read it from a photo)
        events: [{ id: "e-loopstory01", t: SLK.evidence.fmtTime(Date.now() - 1800000), lesson: L.id, skill: sk, item: old.id + "#k9",
          component: old.type, score: 0, max: 1, support: "none", response: "selected", where: "paper", by: "assistant" }],
        new_lessons: [{ extends: L.id, items: [
          { id: "lp1", skill: sk, type: "choice", question: "مَتى كانَ الأَمْس؟", options: ["في الماضي", "في المُسْتَقْبَل"], answer: "في الماضي" },
          { id: "lp2", skill: sk, type: "choice", question: "مَتى يَكونُ الغَد؟", options: ["في المُسْتَقْبَل", "في الماضي"], answer: "في المُسْتَقْبَل" }] }],
        films: [{ kind: "film", for: "child", request: q ? q.id : undefined,
          outline: { lesson: L.id, title: "فيلْمٌ قَصير", beats: [{ id: "b1", intent: "ما أَجابَ", items: [old.id] },
            { id: "b2", intent: "الطَّريقَةُ الصَّحيحَة", items: ["lp1"] }, { id: "b3", intent: "تَشْجيع", items: [] }] },
          narration: { beats: [{ id: "b1", text: "هذا سُؤالٌ مِنَ الاِخْتِبار." }, { id: "b2", text: "هكَذا نُجيب." }, { id: "b3", text: "أَحْسَنْت!" }] } }] });
    });
    await page.evaluate((txt) => SLK.app.take(txt), reply);
    const res = await page.evaluate(() => ({ kind: document.getElementById("answer-result") && document.getElementById("answer-result").getAttribute("data-kind"),
      line: (document.getElementById("answer-line") || {}).textContent, kept: SLK.filmUi.childFilms(SLK.app.store().lessons.all()[0].id).length }));
    assert.equal(res.kind, "reply", res.line);
    assert.equal(res.kept, 1, "the reply's child film is kept on this device: " + res.line);
    assert.ok(await page.evaluate(() => SLK.app.store().events.list().some((e) => e.id === "e-loopstory01" && e.by === "assistant")), "the mark is kept");
    assert.ok(await page.evaluate(() => ["lp1", "lp2"].every((id) => SLK.app.store().lessons.all()[0].items.some((x) => x.id === id))), "2 new items");
    await go("home");
    h = await home();
    assert.deepEqual(h.order.slice(0, 3), ["loop-strip", "card-child-film", "today"]);
    assert.equal(h.step, "4");

    // Watch → the player; close → Home, the card gone, practice next; Start opens the session
    await page.click("#btn-child-film");
    await page.waitForSelector(".fu-over");
    await page.click(".fu-over .fu-close");
    await page.waitForFunction(() => !document.getElementById("view-home").hidden && !document.querySelector(".fu-over"));
    h = await home();
    assert.ok(!h.order.includes("card-child-film"));
    assert.match(h.hint, /تَمارينُ اليَوْم/);
    await page.click("#btn-start");
    await page.waitForFunction(() => !document.getElementById("view-play").hidden || !document.getElementById("view-ask").hidden);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
