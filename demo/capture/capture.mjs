// Study Loop Kit demo film — real app screens, captured headless (never a visible window).
//   node demo/capture/capture.mjs <ar|fr|en> [outDir]      (default outDir: demo/.work/cap/<lang>)
// Phone size 390 x 844 @2x. Lessons: demo/capture/lessons.json (+ the real history pack for Arabic). No child data:
// every answer below is synthetic. Writes <name>.png for: home-new, lessons, q-clock, q-money, q-column, q-classify,
// q-read, progress, sheet (A4 page), mark, photos, child-card, child-player, round2, home-test, strip2, q-practice.
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
const PW = process.env.PLAYWRIGHT_CORE || path.join(os.homedir(), "projects/wordice/node_modules/playwright-core");
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const lang = process.argv[2] || "ar";
const OUT = path.resolve(process.argv[3] || path.join(ROOT, "demo/.work/cap", lang));
fs.mkdirSync(OUT, { recursive: true });
const LS = JSON.parse(fs.readFileSync(path.join(ROOT, "demo/capture/lessons.json"), "utf8"))[lang];
const MAIN = lang === "ar" ? JSON.parse(fs.readFileSync(path.join(ROOT, "packs/dz/3ap/history/t1-d1/lesson.json"), "utf8")) : LS.main;
const MATH = LS.math, READ = lang === "ar" ? LS.read : LS.main;
const PHOTO = path.join(OUT, "photo.jpg"); // a phone photo of the marked sheet (photo.py, from sheet-marked.png)

const pw = createRequire(import.meta.url)(PW);
const browser = await pw.chromium.launch({ executablePath: CHROME, headless: true });
const errors = [];

async function fresh(lessons, vp = { width: 390, height: 844 }) {
  const page = await browser.newPage({ viewport: vp, deviceScaleFactor: 2, locale: lang });
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(pathToFileURL(path.join(ROOT, "app/index.html")).href);
  await page.waitForFunction(() => window.SLK && SLK.app);
  await page.evaluate(([ls, lang]) => {
    localStorage.clear();
    SLK.app.store().settings.set({ child: { lang, gender: "f" } });
    ls.forEach((l) => SLK.app.addLesson(JSON.stringify(l)));
  }, [lessons, lang]);
  await page.reload();
  await page.waitForFunction(() => window.SLK && SLK.app && !document.getElementById("view-home").hidden);
  await page.addStyleTag({ content: "*{caret-color:transparent!important;transition:none!important;animation:none!important} #toast{display:none!important}" });
  return page;
}
const shot = async (page, name, o = {}) => { await page.waitForTimeout(250); await page.screenshot({ path: path.join(OUT, name + ".png"), ...o }); console.log("  " + name); };

// a one-item lesson: the diagnostic test opens on that module
function only(L, itemId, suffix) {
  const it = L.items.find((x) => x.id === itemId);
  return { ...L, id: L.id + "-" + suffix, skills: L.skills.filter((s) => s.id === it.skill), items: [it] };
}

try {
  console.log(lang);
  // 1. Home: a new lesson -> the loop strip at the film, the new-lesson card
  let page = await fresh([MAIN]);
  await shot(page, "home-new");
  await page.evaluate(() => SLK.app.go("lessons"));
  await shot(page, "lessons");
  await page.close();
  // 1b. the lesson film was watched (the app's "seen" flag): the strip moves to the test, the card offers the test
  page = await fresh([MAIN]);
  await page.evaluate((lid) => {
    const all = JSON.parse(localStorage.getItem("slk-films") || "{}");
    all.lessons = all.lessons || {};
    const cur = all.lessons[lid] || {};
    all.lessons[lid] = Object.assign({}, cur, { outline: cur.outline || { slk: 1, kind: "outline", lesson: lid, title: "film", beats: [{ id: "b1", intent: "title", items: [] }] },
      narration: cur.narration || { slk: 1, kind: "narration", outline: lid, beats: [{ id: "b1", text: "." }] },
      seen: true, seenAt: new Date(Date.now() - 3600000).toISOString() });
    localStorage.setItem("slk-films", JSON.stringify(all));
  }, MAIN.id);
  await page.reload();
  await page.waitForFunction(() => window.SLK && SLK.app && !document.getElementById("view-home").hidden);
  await page.addStyleTag({ content: "*{caret-color:transparent!important;transition:none!important;animation:none!important} #toast{display:none!important}" });
  console.log("  test strip:", await page.evaluate(() => { const s = document.getElementById("loop-strip"); return s ? s.getAttribute("data-step") : null; }));
  await shot(page, "home-test");
  await page.close();

  // 2. the five named modules, each as the diagnostic test's question
  const mods = [["q-clock", MATH, "h1"], ["q-money", MATH, "d1"], ["q-column", MATH, "g1"],
    ["q-classify", MAIN, MAIN.items.find((x) => x.type === "classify").id], ["q-read", READ, READ.items.find((x) => x.type === "read_aloud").id]];
  for (const [name, L, id] of mods) {
    const one = only(L, id, name.slice(2));
    page = await fresh([one]);
    await page.evaluate((lid) => SLK.app.startSession({ lesson: lid }), one.id);
    await page.waitForFunction(() => !document.getElementById("view-play").hidden);
    await shot(page, name);
    await page.close();
  }

  // 3. the first check done in the app (one answer per skill, two wrong) -> Progress, the sheet, the marking card
  page = await fresh([MAIN]);
  const lid = MAIN.id;
  await page.evaluate(() => {
    const st = SLK.app.store(), L = st.lessons.all()[0], t0 = Date.now() - 6 * 3600000;
    st.events.add(L.skills.map((s, i) => {
      const it = L.items.find((x) => x.skill === s.id && x.type !== "fact");
      return SLK.evidence.make({ lesson: L.id, skill: s.id, item: it.id + "#k1", component: it.type, score: i % 2 ? 0 : 1, max: 1,
        support: "none", response: "selected", where: "app", by: "auto", t: SLK.evidence.fmtTime(t0 + i * 1000) });
    }));
  });
  await page.evaluate(() => SLK.app.go("progress"));
  await shot(page, "progress");
  await page.close();

  // the printed check sheet, on an A4-sized page
  page = await fresh([MAIN], { width: 794, height: 1123 });
  await page.evaluate((lid) => SLK.app.openSheet(lid, "check"), lid);
  await page.waitForTimeout(400);
  await page.addStyleTag({ content: "body{background:#fff!important}" });
  await page.emulateMedia({ media: "print" });
  await shot(page, "sheet", { fullPage: false });
  // the child's answers in pen (synthetic; one classify row deliberately wrong), then a phone photo of the page
  const groups = (MAIN.items.find((x) => x.type === "classify") || {}).groups || {};
  await page.evaluate(([groups, lang]) => {
    const font = lang === "ar" ? "'Diwan Kufi','Geeza Pro',sans-serif" : "'Noteworthy','Bradley Hand','Chalkboard SE',cursive";
    const pen = (host, text, size, rot) => { const s = document.createElement("span"); s.textContent = text;
      s.style.cssText = `position:absolute;left:50%;top:50%;transform:translate(-50%,-55%) rotate(${rot}deg);font:600 ${size}px ${font};color:#1f3f95;white-space:nowrap;pointer-events:none;z-index:3`;
      if (getComputedStyle(host).position === "static") host.style.position = "relative"; host.appendChild(s); };
    document.querySelectorAll(".sq-track").forEach((tr) => {
      const box = tr.closest(".c-sequence"); const lis = [...box.querySelectorAll(".sq-letters li")];
      const ord = lis.map((li) => [li.querySelector(".sq-let").textContent, +((li.textContent.match(/\d{3,4}/) || [0])[0])]).sort((a, b) => a[1] - b[1]);
      if (lang === "ar") ord.reverse();
      tr.querySelectorAll(".sq-slot").forEach((sl, i) => ord[i] && pen(sl, ord[i][0], 34, (i % 2 ? 3 : -4)));
    });
    const names = Object.keys(groups);
    document.querySelectorAll("table.cl-grid tbody tr").forEach((tr, r) => {
      const label = tr.querySelector(".cl-m").textContent.trim(); let g = names.findIndex((n) => (groups[n] || []).some((x) => x.trim() === label));
      if (g < 0) g = r % 2; if (r === 1) g = (g + 1) % Math.max(2, names.length);
      const cells = tr.querySelectorAll(".cl-b"); if (cells[g]) pen(cells[g], "✗", 30, -6);
    });
    document.querySelectorAll(".c-cloze").forEach((cz) => {
      if (cz.classList.contains("cz-key")) return;
      const bank = [...cz.querySelectorAll(".cz-bw")].map((b) => b.textContent.trim()).filter(Boolean);
      cz.querySelectorAll(".cz-line").forEach((ln, i) => bank.length && pen(ln, bank[(i * 2 + 1) % bank.length], 22, i % 2 ? 2 : -2));
    });
  }, [groups, lang]);
  await shot(page, "sheet-marked", { fullPage: false });
  await page.emulateMedia({ media: "screen" });
  await page.close();
  execFileSync("python3", [path.join(ROOT, "demo/capture/photo.py"), path.join(OUT, "sheet-marked.png"), path.join(OUT, "photo.jpg")]);

  // the marking card of a printed sheet, then "add photos instead" with a photo of the page
  page = await fresh([MAIN]);
  await page.evaluate((lid) => SLK.app.openSheet(lid, "check"), lid);
  await page.waitForTimeout(300);
  await shot(page, "sheet-phone");
  const sheetId = await page.evaluate(() => { const s = SLK.app.store().sheets.list(); return s.length ? s[s.length - 1].id : null; });
  if (sheetId) {
    await page.evaluate((id) => SLK.app.openMark(id), sheetId);
    await page.waitForTimeout(300);
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot(page, "mark");
    const add = await page.$("#btn-ph-add");
    const btns = await page.$$eval("#view-mark button", (bs) => bs.map((b, i) => [i, b.id, b.className, b.textContent.trim().slice(0, 50)]));
    fs.writeFileSync(path.join(OUT, "mark-buttons.json"), JSON.stringify(btns, null, 1));
    if (PHOTO && fs.existsSync(PHOTO)) {
      const inputs = await page.$$("#view-mark input[type=file]");
      if (!inputs.length && add) await add.click();
      const ins = await page.$$("input[type=file]");
      if (ins.length) {
        await ins[0].setInputFiles([PHOTO]);
        await page.waitForTimeout(2500);
        const box = await page.$(".ph-panel, .photo-panel, [id*=photo]");
        if (box) await box.scrollIntoViewIfNeeded();
        await shot(page, "photos");
      }
    }
  }
  await page.close();

  // 4. the assistant's reply: marks, two new items, a child film -> the child-film card; Watch -> the player
  page = await fresh([MAIN]);
  await page.evaluate(() => {
    const st = SLK.app.store(), L = st.lessons.all()[0], t0 = Date.now() - 26 * 3600000;
    st.events.add(L.skills.map((s, i) => {
      const it = L.items.find((x) => x.skill === s.id && x.type !== "fact");
      return SLK.evidence.make({ lesson: L.id, skill: s.id, item: it.id + "#k1", component: it.type, score: i === 0 ? 1 : 0, max: 1,
        support: "none", response: "selected", where: "app", by: "auto", t: SLK.evidence.fmtTime(t0 + i * 1000) });
    }));
  });
  await page.evaluate(() => SLK.app.go("home"));
  const reply = await page.evaluate((lang) => {
    const X = SLK.exchange, st = SLK.app.store(), L = st.lessons.all()[0];
    const q = X.requests(X.stateOf(st), Date.now(), { focusFilms: true }).find((r) => r.kind === "focus_film");
    const sk = q ? q.skills[0] : L.skills[1].id;
    const old = L.items.find((x) => x.skill === sk && x.type === "choice") || L.items.find((x) => x.skill === sk && x.type !== "fact");
    const right = String(old.answer != null ? old.answer : (old.options || [])[0]), wrong = String((old.options || []).find((o) => String(o) !== right) || right);
    const W = {
      ar: { title: "فيلْمٌ قَصيرٌ لَكِ", b1: (x) => "في الاِخْتِبارِ اخْتَرْتِ: «" + x + "». لِنَنْظُرْ مَعًا.", b2: (y) => "الجَوابُ الصَّحيحُ: «" + y + "».", b3: "تَمْرينٌ جَديد.", b4: "أَحْسَنْتِ!",
        i1: "ما أَجَبْتِ", i2: "الطَّريقَةُ الصَّحيحَة", i3: "تَمْرين", i4: "تَشْجيع",
        q1: "مَتى كانَ الأَمْس؟", o1: ["في الماضي", "في المُسْتَقْبَل"], q2: "مَتى يَكونُ الغَد؟", o2: ["في المُسْتَقْبَل", "في الماضي"] },
      fr: { title: "Un court film pour toi", b1: (x) => "Au test, tu as choisi « " + x + " ». Regardons ensemble.", b2: (y) => "La bonne réponse : « " + y + " ».", b3: "Un nouvel exercice.", b4: "Bravo !",
        i1: "ta réponse", i2: "la bonne méthode", i3: "exercice", i4: "encouragement",
        q1: "Hier, c’était…", o1: ["dans le passé", "dans le futur"], q2: "Demain, ce sera…", o2: ["dans le futur", "dans le passé"] },
      en: { title: "A short film for you", b1: (x) => "In the test, you chose “" + x + "”. Let’s look again.", b2: (y) => "The right answer is “" + y + "”.", b3: "A new exercise.", b4: "Well done!",
        i1: "your answer", i2: "the right way", i3: "practice", i4: "well done",
        q1: "Yesterday was…", o1: ["in the past", "in the future"], q2: "Tomorrow will be…", o2: ["in the future", "in the past"] } }[lang];
    return JSON.stringify({ slk: 1, kind: "sync", from: "assistant", id: "s-demo-film", in_reply_to: null,
      answers: q ? [{ request: q.id, done: true }] : [],
      events: [{ id: "e-demofilm01", t: SLK.evidence.fmtTime(Date.now() - 20 * 3600000), lesson: L.id, skill: sk, item: old.id + "#k9",
        component: old.type, score: 0, max: 1, support: "none", response: "selected", where: "paper", by: "assistant" }],
      new_lessons: [{ extends: L.id, items: [
        { id: "dm1", skill: sk, type: "choice", question: W.q1, options: W.o1, answer: W.o1[0] },
        { id: "dm2", skill: sk, type: "choice", question: W.q2, options: W.o2, answer: W.o2[0] }] }],
      films: [{ kind: "film", for: "child", request: q ? q.id : undefined,
        // the film starts from the child's own wrong answer (the option that is not the key), then the same question
        // answered the right way, then one of the new exercises, then praise (ARCHITECTURE §8.12)
        outline: { lesson: L.id, title: W.title, beats: [{ id: "b1", intent: W.i1, items: [old.id] }, { id: "b2", intent: W.i2, items: [old.id] },
          { id: "b3", intent: W.i3, items: ["dm1"] }, { id: "b4", intent: W.i4, items: [] }] },
        narration: { beats: [{ id: "b1", text: W.b1(wrong) }, { id: "b2", text: W.b2(right) }, { id: "b3", text: W.b3 }, { id: "b4", text: W.b4 }] } }] });
  }, lang);
  fs.writeFileSync(path.join(OUT, "reply.json"), reply);
  await page.evaluate((txt) => SLK.app.take(txt), reply);
  await page.waitForTimeout(300);
  await shot(page, "reply");
  await page.evaluate(() => SLK.app.go("home"));
  await shot(page, "child-card");
  await page.click("#btn-child-film");
  await page.waitForSelector(".fu-over");
  await page.waitForTimeout(800);
  await shot(page, "child-player");
  await page.click(".fu-over .fu-close");
  await page.waitForTimeout(300);
  // round 2: the film was watched hours ago, a session followed, then a new wrong answer in a later session
  await page.evaluate(() => {
    const all = JSON.parse(localStorage.getItem("slk-films") || "{}"), H = 3600000, now = Date.now();
    for (const k of Object.keys(all.child || {})) all.child[k].forEach((f) => { f.seen = true; f.seenAt = new Date(now - 10 * H).toISOString(); });
    localStorage.setItem("slk-films", JSON.stringify(all));
    const st = SLK.app.store(), L = st.lessons.all()[0];
    const mk = (it, ok, t) => SLK.evidence.make({ lesson: L.id, skill: it.skill, item: it.id + "#r" + t, component: it.type, score: ok ? 1 : 0, max: 1,
      support: "none", response: "selected", where: "app", by: "auto", t: SLK.evidence.fmtTime(t) });
    const its = L.items.filter((x) => x.type !== "fact");
    st.events.add(its.slice(0, 3).map((it, i) => mk(it, true, now - 9 * H + i * 1000)));
    st.events.add([mk(its[1], false, now - 2 * H)]);
  });
  await page.evaluate(() => SLK.app.go("home"));
  const r = await page.evaluate(() => { const s = document.getElementById("loop-strip"); return s ? [s.getAttribute("data-step"), s.getAttribute("data-round")] : null; });
  console.log("  round strip:", r);
  await shot(page, "round2");
  // the loop strip of round 2, alone (a crop for the film's ring hub)
  const box = await page.evaluate(() => { const s = document.getElementById("loop-strip"); if (!s) return null;
    const c = s.closest("section, article, .card") || s; const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
  if (box) await shot(page, "strip2", { clip: { x: Math.max(0, box.x - 6), y: Math.max(0, box.y - 6), width: Math.min(390, box.width + 12), height: box.height + 12 } });
  await page.close();
  // the new practice the reply brought: its first new question, as the app asks it
  const R = JSON.parse(reply), add = R.new_lessons[0].items;
  const prac = { ...MAIN, id: MAIN.id + "-practice", skills: MAIN.skills.filter((s) => s.id === add[0].skill), items: [add[0]] };
  page = await fresh([prac]);
  await page.evaluate((lid) => SLK.app.startSession({ lesson: lid }), prac.id);
  await page.waitForFunction(() => !document.getElementById("view-play").hidden);
  await shot(page, "q-practice");
  // the same question cropped to its content (the film shows it enlarged, not a mostly empty phone)
  // (from the Listen button above the question: the session's opening words are left out)
  const [top, bottom] = await page.evaluate((q) => { let b = 0, t = 64; document.querySelectorAll("#view-play *").forEach((n) => { const r = n.getBoundingClientRect();
    if (r.height > 0 && r.width > 0 && r.bottom < 740 && getComputedStyle(n).visibility !== "hidden") b = Math.max(b, r.bottom);
    if (!n.children.length && n.textContent.trim() === q.trim()) t = Math.max(64, r.top - 76); }); return [t, b]; }, add[0].question);
  await shot(page, "q-practice-card", { clip: { x: 0, y: top, width: 390, height: Math.max(160, Math.min(740, bottom + 14) - top) } });
  await page.close();
} finally {
  await browser.close();
}
if (errors.length) { console.log("PAGE ERRORS:\n" + errors.join("\n")); process.exitCode = 1; }
