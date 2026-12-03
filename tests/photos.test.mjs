// Study Loop Kit — photos of a sheet (plan §15.1 C4, C5; §15.3 "photo check", "screen kept awake"): the pure
// app/core/photos.js, the store's photographed sheet, the exchange's "read" request with its answer key and the
// assistant's marks, the .slksync file with photos, and the wake lock (app/ui/wake.js) with a stub. Imported by
// tests/run.mjs. Python parity: tests/test_photos.py. Browser story: scripted with headless Chrome outside the repo.

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const APP = path.join(ROOT, "app");
const plain = (v) => JSON.parse(JSON.stringify(v));

function load(extra) {
  const ctx = { console };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  const files = ["core/slk.js", "core/schema.js", "core/lesson.js", "core/evidence.js", "core/compare.js", "core/kit.js",
    "core/scheduler.js", "core/store.js", "core/pack.js", "core/exchange.js", "core/photos.js", "components.js"].concat(extra || []);
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(APP, f), "utf8"), ctx, { filename: f });
  return { S: ctx.SLK, ctx };
}
const { S } = load();
const P = S.photos;
const F = JSON.parse(fs.readFileSync(path.join(ROOT, "tests/fixtures/photos/scenario.json"), "utf8"));
const LESSON = JSON.parse(fs.readFileSync(path.join(ROOT, F.lesson_path), "utf8"));

// ------------------------------------------------------------------ synthetic photos of a page

function rng(seed) { let s = seed; return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648; }
function page(W, H, o = {}) {
  const paper = o.paper ?? 232, ink = o.ink ?? 45, r = rng(o.seed || 3), d = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) { const v = paper + (r() - 0.5) * 6; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
  const lh = Math.round(H / 40);
  for (let line = 3; line < 38; line++) {
    let x = Math.round(W * 0.08);
    const y0 = line * lh, th = Math.max(2, Math.round(lh * 0.45));
    while (x < W * 0.92) {
      const len = Math.round(r() * W * 0.04 + W * 0.006);
      for (let xx = x; xx < x + len && xx < W; xx++) for (let yy = y0; yy < y0 + th; yy++) {
        if ((xx * 7 + yy * 3) % 5 < 2 || yy === y0 || xx === x) { const k = (yy * W + xx) * 4; d[k] = d[k + 1] = d[k + 2] = ink; }
      }
      x += len + Math.round(W * 0.012);
    }
  }
  return { width: W, height: H, data: d };
}
function blur(img, rad) {
  const { width: W, height: H, data: d } = img;
  let a = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) a[i] = d[i * 4];
  for (let pass = 0; pass < 3; pass++) {
    const b = new Float32Array(W * H), c = new Float32Array(W * H);
    for (let y = 0; y < H; y++) { let acc = 0; for (let x = -rad; x < W; x++) { if (x + rad < W) acc += a[y * W + x + rad]; if (x - rad - 1 >= 0) acc -= a[y * W + x - rad - 1]; if (x >= 0) b[y * W + x] = acc / (2 * rad + 1); } }
    for (let x = 0; x < W; x++) { let acc = 0; for (let y = -rad; y < H; y++) { if (y + rad < H) acc += b[(y + rad) * W + x]; if (y - rad - 1 >= 0) acc -= b[(y - rad - 1) * W + x]; if (y >= 0) c[y * W + x] = acc / (2 * rad + 1); } }
    a = c;
  }
  const o = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) { o[i * 4] = o[i * 4 + 1] = o[i * 4 + 2] = a[i]; o[i * 4 + 3] = 255; }
  return { width: W, height: H, data: o };
}

test("C4 photo check: dark, bright, small and blurry pages are named; a good page passes", () => {
  const good = page(900, 1200);
  assert.deepEqual(plain(P.check(good).problems), []);
  assert.deepEqual(plain(P.check(page(900, 1200, { paper: 45, ink: 15 })).problems), ["dark"]);
  assert.deepEqual(plain(P.check(page(900, 1200, { paper: 252, ink: 228 })).problems), ["bright"]);
  assert.deepEqual(plain(P.check(page(450, 600)).problems), ["small"]);
  assert.deepEqual(plain(P.check(blur(good, 4)).problems), ["blurry"]);
  // a smaller copy of a large photo is checked with the photo's real size
  assert.deepEqual(plain(P.check(page(450, 600), { width: 3000, height: 4000 }).problems), []);
  // a dim but readable room is not "dark"; a dark page is not also called blurry
  assert.deepEqual(plain(P.check(page(900, 1200, { paper: 130, ink: 30 })).problems), []);
  assert.deepEqual(plain(P.check(blur(page(900, 1200, { paper: 40, ink: 10 }), 4)).problems), ["dark"]);
  assert.deepEqual(plain(P.check(null).problems), ["unreadable"]);
  const st = P.check(good).stats;
  assert.ok(st.sharp > 1 && st.p50 > 200 && st.width === 900, JSON.stringify(st));
});

test("photos: stored size, names a .slksync file accepts, references from a file re-checked", () => {
  assert.deepEqual(plain(P.fit(4000, 3000)), { w: 1600, h: 1200, scale: 0.4 });
  assert.deepEqual(plain(P.fit(800, 600)), { w: 800, h: 600, scale: 1 });
  const r = P.ref("p-abc123", 2, { w: 1200, h: 1600, size: 1234.4, problems: ["dark", "nonsense"], kept: 1 });
  assert.deepEqual(plain(r), { n: 2, name: "photos/p-abc123-2.jpg", asset: "photo/p-abc123/2", w: 1200, h: 1600, size: 1234,
    problems: ["dark"], kept: true });
  assert.equal(S.pack.pathProblem(r.name, "sync"), null);
  const refs = P.cleanRefs([r, { n: 3, name: "photos/../x.jpg", asset: "photo/p-abc123/3" }, { n: 2, name: r.name, asset: r.asset },
    "x", { n: 1, name: "photos/p-abc123-1.jpg", asset: "photo/p-abc123/1", gone: true }], "p-abc123");
  assert.deepEqual(plain(refs.map((x) => [x.n, !!x.gone])), [[1, true], [2, false]]);
  assert.deepEqual(plain(P.cleanRefs([r], "../evil")), []);
});

test("photos: the answer key as plain text keeps a cloze's answers and drops the markup", () => {
  assert.equal(P.keyText(F.keys_html[0]), "✓ دينِيّ");
  assert.ok(/«ماذا»/.test(P.keyText(F.keys_html[4])), P.keyText(F.keys_html[4]));
  assert.equal(P.keyText("<ul><li><b>1 &larr; ب</b> x &amp; y</li><li>z</li></ul>"), "1 &larr; ب x & y · z");
  assert.equal(P.keyText("<p>" + "ا".repeat(300) + "</p>", 10), "ا".repeat(10) + "…");
  assert.equal(P.keyText("<script>alert(1)</script><p>ok</p>"), "ok");
});

function scenarioStore(nowIso) {
  let now = Date.parse(nowIso || F.now);
  const st = S.store.open(null, { clock: () => now, tz: 60 });
  st.settings.set({ child: F.state.child });
  st.lessons.add(LESSON, F.now);
  st.events.add(F.state.events);
  F.state.pending.requests.forEach((q) => st.requests.add(q));
  const rs = st.restore({ slk: 1, kind: "snapshot", sheets: [F.sheet] });
  assert.equal(rs.sheets, 1, "the photographed sheet comes back from a backup");
  return { st, at: (iso) => { now = Date.parse(iso); } };
}
const readQ = (st, iso) => S.exchange.requests(S.exchange.stateOf(st), iso, {}).filter((q) => q.kind === "read");

test("C5 store: a photographed sheet makes every item waiting (by school_paper); other skills are scheduled normally", () => {
  let now = Date.parse("2026-12-10T17:00:00Z");
  const st = S.store.open(null, { tz: 60, clock: () => now });
  const L = { slk: 1, kind: "lesson", id: "x/1/h/u1", version: "1.0.0", skills: [{ id: "S1" }, { id: "S2" }, { id: "S3" }],
    items: [{ id: "a1", skill: "S1", type: "choice" }, { id: "a3", skill: "S1", type: "cloze" }, { id: "b1", skill: "S2", type: "choice" },
      { id: "b3", skill: "S2", type: "cloze" }, { id: "c1", skill: "S3", type: "choice" }, { id: "c3", skill: "S3", type: "cloze" }] };
  st.lessons.add(L);
  const ev = (id, t, skill, item, comp, score, o) => Object.assign({ id, t, lesson: L.id, skill, item, component: comp, score, max: 1,
    support: "none", response: comp === "cloze" ? "produced" : "selected", where: "app", by: "auto", status: "final" }, o || {});
  st.events.add([ev("e-0001", "2026-12-09T17:00:00Z", "S1", "a3", "cloze", 0), ev("e-0002", "2026-12-09T17:01:00Z", "S2", "b3", "cloze", 0),
    ev("e-0003", "2026-12-09T17:02:00Z", "S3", "c3", "cloze", 0)]);
  st.sheets.add({ id: "p-1", lesson: L.id, items: [{ lesson: L.id, item: "a1#zz00", skill: "S1", type: "choice" },
    { lesson: L.id, item: "b1#zz01", skill: "S2", type: "choice" }] });
  st.sheets.mark("p-1", 0, { score: 0 });
  const r = st.sheets.photographed("p-1", now, { photos: [P.ref("p-1", 1, { w: 1200, h: 1600 })] });
  assert.equal(r.ok, true);
  assert.deepEqual(plain(r.events.map((e) => [e.item, e.status, e.by, e.where, e.support])),
    [["a1#zz00", "waiting", "school_paper", "paper", "unknown"], ["b1#zz01", "waiting", "school_paper", "paper", "unknown"]]);
  const sh = st.sheets.get("p-1");
  assert.equal(sh.status, "photos");
  assert.deepEqual(plain(sh.marks), [null, null], "taps before the photos are dropped: the assistant marks the whole sheet");
  assert.equal(sh.photos[0].name, "photos/p-1-1.jpg");
  assert.equal(st.sheets.waiting().length, 0, "the sheet leaves the marks card");
  // the status ignores waiting marks; the session practises S3 only, and says why
  assert.equal(S.evidence.status(st.events.list(), ["S1"], now).S1.attempts, 1);
  let plan = plain(S.scheduler.session(st.state(), now, { tzOffsetMinutes: 60 }));
  assert.ok(plan.items.length > 0 && plan.items.every((x) => x.skill === "S3"), JSON.stringify(plan.items));
  assert.ok(plan.reasons.includes("waiting_marks"));
  // the assistant's marks replace the waiting ones: both skills come back
  st.events.add(r.events.map((w, k) => ({ id: "e-mark000" + k, t: "2026-12-10T19:00:00Z", lesson: L.id, skill: w.skill, item: w.item,
    component: "choice", score: 1, max: 1, support: "none", response: "selected", where: "paper", by: "assistant", status: "final", replaces: w.id })));
  now = Date.parse("2026-12-10T20:00:00Z");
  plan = plain(S.scheduler.session(st.state(), now, { tzOffsetMinutes: 60 }));
  assert.ok(!plan.reasons.includes("waiting_marks"));
  assert.ok(plan.items.some((x) => x.skill === "S1") && plan.items.some((x) => x.skill === "S2"), JSON.stringify(plan.items));
  // a backup carries the references, never the bytes; a restore re-checks them
  const snap = st.snapshot(now);
  assert.equal(JSON.stringify(snap).indexOf("data:"), -1);
  const st2 = S.store.open(null, { tz: 60, clock: () => now });
  snap.sheets[0].photos.push({ n: 9, name: "photos/../../x.jpg", asset: "photo/p-1/9" });
  st2.restore(snap);
  assert.deepEqual(plain(st2.sheets.get("p-1").photos.map((p) => p.n)), [1]);
});

test("D1 C5 the read request: the answer key in the paste, marks replace the waiting ones, idempotent second paste", () => {
  const { st, at } = scenarioStore();
  const q0 = readQ(st, F.now);
  assert.equal(q0.length, 1);
  assert.equal(q0[0].key.length, 11);
  const sync = S.exchange.make(S.exchange.stateOf(st), F.now, { tzOffsetMinutes: 60 });
  const text = S.exchange.pasteText(sync, "ar");
  assert.ok(text.includes("Sheet dz/3ap/history/t1-d1 · p-gate0history1 (code at the foot of each page)"));
  assert.ok(text.includes("The photos show sheet numbers 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11."));
  assert.ok(text.includes("5. b4#g104 · S2 · cloze: أسأل عن الحدث ب «ماذا»"), "the key, without vowel marks");
  assert.ok(text.includes("\"replaces\":\"<id after →>\"") && text.includes("Never guess an answer you cannot read."));
  assert.ok(text.includes("photos/p-gate0history1-1.jpg, photos/p-gate0history1-2.jpg"));
  // gate sheet, cold reply: a blank answer is read (score 0), not left waiting; the answer's note is for the parent
  const R = JSON.parse(fs.readFileSync(path.join(ROOT, "tests/fixtures/photos/paste_rules.json"), "utf8"));
  const tr = S.exchange.pasteText(sync, R.lang);
  R.must_include.forEach((l) => assert.ok(tr.includes(l), "paste text carries: " + l));

  // the assistant read 10 of 11 (number 7 was a scribble)
  at("2026-12-01T19:30:00Z");
  const r1 = S.exchange.apply(JSON.stringify(F.replies[0].reply), st, "2026-12-01T19:30:00Z", { lang: "ar" });
  assert.equal(r1.ok, true, r1.line);
  assert.equal(r1.plan.counts.events_added, F.replies[0].expect.events_added);
  assert.ok(r1.plan.events.every((e) => e.by === "assistant" && e.status === "final" && /^e-/.test(e.replaces)));
  assert.equal(r1.plan.events[2].replaces, F.sheet ? F.request.key[2].replaces : null, "a mark without replaces takes its item's waiting mark");
  assert.deepEqual(plain(r1.plan.close), [], "an unreadable item keeps the request open");
  const q1 = readQ(st, "2026-12-01T19:30:00Z");
  assert.deepEqual(plain(q1[0].items), F.replies[0].expect.still);
  assert.ok(S.exchange.digest(S.exchange.stateOf(st), "2026-12-01T19:30:00Z", {}).includes("The photos show sheet numbers 7."));
  assert.equal(P.arrived(st.sheets.get("p-gate0history1"), st.events.list()), null);
  // pasted again: nothing changes
  const n = st.events.list().length;
  const r1b = S.exchange.apply(JSON.stringify(F.replies[0].reply), st, "2026-12-01T19:40:00Z", { lang: "ar" });
  assert.equal(r1b.already, true);
  assert.equal(st.events.list().length, n);
  // the same marks in a reply that differs elsewhere are not recorded twice (same ids, also the linked one)
  const again = plain(F.replies[0].reply); again.id = "s-other"; again.note = "x";
  const r1c = S.exchange.apply(JSON.stringify(again), st, "2026-12-01T19:45:00Z", { lang: "ar" });
  assert.equal(r1c.plan.counts.events_added, 0);
  assert.equal(r1c.plan.duplicates, 10);

  // the last mark: the request is answered; the photos go 7 days later
  const r2 = S.exchange.apply(JSON.stringify(F.replies[1].reply), st, "2026-12-02T08:00:00Z", { lang: "ar" });
  assert.equal(r2.plan.counts.events_added, 1);
  assert.deepEqual(plain(r2.plan.close.map((c) => c.id)), F.replies[1].expect.close);
  assert.equal(readQ(st, "2026-12-02T08:00:00Z").length, 0);
  const sheet = st.sheets.get("p-gate0history1"), evs = st.events.list();
  assert.equal(P.arrived(sheet, evs), Date.parse("2026-12-01T19:00:00Z"), "the time of the last mark");
  assert.deepEqual(plain(P.sweep([sheet], evs, Date.parse("2026-12-08T18:59:00Z"))), []);
  assert.deepEqual(plain(P.sweep([sheet], evs, Date.parse("2026-12-08T19:00:00Z"))), ["p-gate0history1"]);
  assert.deepEqual(plain(P.toSend([sheet], [])), []);
  assert.deepEqual(plain(P.toSend([sheet], [F.request])).map((x) => x.name), F.request.photos);
  // every mark is final and the skills count them
  const status = S.evidence.status(evs, ["S1", "S2", "S3", "S4"], "2026-12-02T09:00:00Z");
  assert.ok(status.S4.attempts >= 3);
});

test("C5 a mark may not replace the child's own answer", () => {
  const { st } = scenarioStore();
  const r = S.exchange.apply(JSON.stringify(F.replies[2].reply), st, "2026-12-01T19:30:00Z", { lang: "en" });
  assert.equal(r.plan.counts.events_added, 0);
  assert.equal(r.plan.rejectedEvents.length, F.replies[2].expect.rejected);
  assert.ok(/may only name a mark waiting/.test(r.plan.rejectedEvents[0].why));
});

test("D1 a .slksync file with photos: sync.json + photos/<sheet>-<n>.jpg, read back the same", () => {
  const { st } = scenarioStore();
  const res = S.exchange.send(st, F.now, { tzOffsetMinutes: 60, lang: "ar" });
  const photos = { "photos/p-gate0history1-1.jpg": new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3]), "photos/p-gate0history1-2.jpg": new Uint8Array([0xff, 0xd8, 9]) };
  const zip = S.exchange.fileBytes(res.sync, photos);
  const back = S.exchange.readFile(zip);
  assert.equal(back.ok, true);
  assert.deepEqual(plain(back.value), plain(res.sync));
  assert.deepEqual(Object.keys(back.photos).sort(), Object.keys(photos).sort());
  assert.deepEqual(Array.from(back.photos["photos/p-gate0history1-2.jpg"]), [0xff, 0xd8, 9]);
  assert.deepEqual(plain(P.toSend(st.sheets.list(), res.sync.requests)).map((x) => x.asset), ["photo/p-gate0history1/1", "photo/p-gate0history1/2"]);
  // a backup made at the same time names the photos but holds none of their bytes
  assert.ok(res.file.includes("photos/p-gate0history1-1.jpg") && !res.file.includes("ÿØ"));
});

// ------------------------------------------------------------------ the wake lock (app/ui/wake.js) with a stub

function wakeStub(supported) {
  const listeners = {}, calls = [];
  const doc = { visibilityState: "visible", addEventListener: (k, f) => { listeners[k] = f; } };
  const nav = supported ? { wakeLock: { request: (kind) => {
    calls.push(kind);
    const l = { released: false, on: {}, addEventListener(k, f) { this.on[k] = f; }, release() { this.released = true; if (this.on.release) this.on.release(); return Promise.resolve(); } };
    calls.lock = l;
    return Promise.resolve(l);
  } } } : {};
  return { doc, nav, calls, fire: (k) => listeners[k] && listeners[k]() };
}
const tick = () => new Promise((r) => setTimeout(r, 0));

test("screen kept awake: held on a sheet or a session, released on leaving, asked again when the page is back", async () => {
  const { S: W } = load(["ui/wake.js"]);
  const s = wakeStub(true), w = W.wake.make(s.nav, s.doc);
  w.want(true); await tick();
  assert.equal(w.held(), true);
  assert.deepEqual(s.calls.slice(), ["screen"]);
  w.want(true); await tick();
  assert.equal(s.calls.length, 1, "asked once");
  // the browser drops the lock when the page is hidden; it is asked again when the page is visible
  s.doc.visibilityState = "hidden"; s.calls.lock.release(); s.fire("visibilitychange"); await tick();
  assert.equal(w.held(), false);
  s.doc.visibilityState = "visible"; s.fire("visibilitychange"); await tick();
  assert.equal(w.held(), true);
  assert.equal(s.calls.length, 2);
  const lock = s.calls.lock;
  w.want(false); await tick();
  assert.equal(lock.released, true);
  assert.equal(w.held(), false);
  s.fire("visibilitychange"); await tick();
  assert.equal(s.calls.length, 2, "not asked again once released");
  // unsupported or refused: nothing happens, nothing throws
  const u = wakeStub(false), w2 = W.wake.make(u.nav, u.doc);
  w2.want(true); await tick();
  assert.equal(w2.held(), false);
  const refused = W.wake.make({ wakeLock: { request: () => Promise.reject(new Error("NotAllowedError")) } }, u.doc);
  refused.want(true); await tick();
  assert.equal(refused.held(), false);
  // the app's views: paper, play and the marking card keep the screen awake, and Home while it asks the laptop for
  // the answer (F26; app/ui/screens.js)
  const screens = fs.readFileSync(path.join(APP, "ui/screens.js"), "utf8");
  assert.ok(screens.includes('SLK.wake.want(name === "paper" || name === "play" || name === "mark" || (name === "home" && !!A.lanTimer))'));
  assert.ok(/function lanWait[\s\S]{0,400}SLK\.wake\.want\(true\)/.test(screens), "Home asking the laptop keeps the screen on");
});

test("the page loads the photo and wake scripts (and keeps them offline)", () => {
  const html = fs.readFileSync(path.join(APP, "index.html"), "utf8"), sw = fs.readFileSync(path.join(APP, "sw.js"), "utf8");
  for (const f of ["core/photos.js", "ui/photos.js", "ui/wake.js"]) {
    assert.ok(html.includes(`<script src="${f}"></script>`), f);
    assert.ok(sw.includes(`"${f}"`), "sw " + f);
  }
  assert.ok(html.indexOf("core/photos.js") > html.indexOf("core/exchange.js"));
  const ui = fs.readFileSync(path.join(APP, "ui/photos.js"), "utf8");
  // F18: "Take a photo" sets capture (the camera, one photo), "Choose photos" removes it and allows several (the
  // gallery: a photo taken before or received in a chat); one button cannot do both on a phone
  assert.ok(/accept: "image\/\*"/.test(ui));
  assert.ok(/if \(camera\) \{ input\.setAttribute\("capture", "environment"\); input\.removeAttribute\("multiple"\); \}/.test(ui));
  assert.ok(/else \{ input\.removeAttribute\("capture"\); input\.setAttribute\("multiple", ""\); \}/.test(ui));
  assert.ok(ui.includes('"btn-ph-take"') && ui.includes('"btn-ph-choose"'));
  assert.ok(!/innerHTML/.test(ui), "photo panel texts are set with textContent");
});

// ------------------------------------------------------------------ Stage 6 review fixes (F2, F4, F15, F16, F20)

test("F15 F20 rows: each number's mark after a reply; an unread one stays open until the parent marks or leaves it", () => {
  const { st, at } = scenarioStore();
  at("2026-12-01T19:30:00Z");
  assert.equal(S.exchange.apply(JSON.stringify(F.replies[0].reply), st, "2026-12-01T19:30:00Z", { lang: "ar" }).ok, true);
  const q = st.requests.list().find((x) => x.kind === "read");
  const rows = P.rows(q, st.events.list());
  assert.equal(rows.length, 11);
  const waiting = rows.filter((r) => !r.mark);
  assert.deepEqual(plain(waiting.map((r) => [r.n, r.item])), [[7, "c4#g106"]], "number 7 was not read");
  assert.ok(rows.filter((r) => r.mark).every((r) => typeof r.mark.score === "number" && r.mark.max >= 1));
  // the photos are not kept for ever while a number waits: 30 days after sending at most (F2c)
  const sheet0 = st.sheets.get("p-gate0history1"), sent = Date.parse(sheet0.photographed);
  assert.deepEqual(plain(P.sweep([sheet0], st.events.list(), sent + 29 * 86400000)), []);
  assert.deepEqual(plain(P.sweep([sheet0], st.events.list(), sent + 30 * 86400000)), ["p-gate0history1"]);

  // "Leave them out": a done record closes the request, its waiting mark holds nothing, the photos go 7 days later
  const c = P.closeRecord(q, st.events.list(), st.requests.list(), Date.parse("2026-12-02T09:00:00Z"), true);
  assert.equal(c.record.kind, "done");
  assert.deepEqual(plain(c.record.closed.map((x) => x.id)), [q.id]);
  assert.deepEqual(plain(c.record.dropped), [waiting[0].replaces]);
  const lastReply = st.requests.list().filter((x) => x.kind === "done").map((x) => x.t).sort().pop();
  assert.equal(c.record.t, lastReply, "the digest's 'since your last reply' does not move");
  st.requests.add(c.record);
  st.requests.remove(q.id);
  st.sheets.settle("p-gate0history1", Date.parse("2026-12-02T09:00:00Z"));
  assert.equal(readQ(st, "2026-12-02T09:00:00Z").length, 0, "nothing is asked again");
  const plan = plain(S.scheduler.session(st.state(), Date.parse("2026-12-02T09:00:00Z"), { tzOffsetMinutes: 60 }));
  assert.ok(!plan.reasons.includes("waiting_marks"), "the left-out mark holds no skill");
  const sheet = st.sheets.get("p-gate0history1");
  assert.equal(typeof sheet.settled, "string");
  assert.deepEqual(plain(P.sweep([sheet], st.events.list(), Date.parse("2026-12-09T08:59:00Z"))), []);
  assert.deepEqual(plain(P.sweep([sheet], st.events.list(), Date.parse("2026-12-09T09:00:00Z"))), ["p-gate0history1"]);
  // the record survives a backup and keeps the request closed on another phone (E4)
  const st2 = S.store.open(null, { tz: 60, clock: () => Date.parse("2026-12-02T10:00:00Z") });
  st2.restore(st.snapshot(Date.parse("2026-12-02T10:00:00Z")));
  F.state.pending.requests.forEach((x) => st2.requests.add(x));
  assert.equal(readQ(st2, "2026-12-02T10:00:00Z").length, 0);
});

test("F15 'Mark them myself': a small sheet of the unread numbers; its taps replace the waiting marks", () => {
  const { st, at } = scenarioStore();
  at("2026-12-01T19:30:00Z");
  S.exchange.apply(JSON.stringify(F.replies[0].reply), st, "2026-12-01T19:30:00Z", { lang: "ar" });
  const q = st.requests.list().find((x) => x.kind === "read");
  const left = P.rows(q, st.events.list()).filter((r) => !r.mark);
  const src = st.sheets.get("p-gate0history1");
  const items = left.map((r) => Object.assign(plain(src.items.find((it) => it.item === r.item)), { n: r.n }));
  const add = st.sheets.add({ recipe: "check", lesson: q.lesson, items, from: src.id }, Date.parse("2026-12-01T20:00:00Z"));
  assert.equal(add.ok, true);
  const c = P.closeRecord(q, st.events.list(), st.requests.list(), Date.parse("2026-12-01T20:00:00Z"), false);
  assert.equal(c.record.dropped, undefined, "taps will mark them");
  st.requests.add(c.record); st.requests.remove(q.id); st.sheets.settle(src.id, Date.parse("2026-12-01T20:00:00Z"));
  assert.equal(st.sheets.get(add.sheet.id).items[0].n, 7, "the number on the paper");
  at("2026-12-01T20:05:00Z");
  st.sheets.mark(add.sheet.id, 0, { score: 0 });
  const fin = st.sheets.finish(add.sheet.id, Date.parse("2026-12-01T20:05:00Z"), { rest: "right" });
  assert.equal(fin.ok, true);
  assert.deepEqual(plain(P.rows(q, st.events.list()).filter((r) => !r.mark)), [], "every number has a mark now");
  const plan = plain(S.scheduler.session(st.state(), Date.parse("2026-12-01T20:10:00Z"), { tzOffsetMinutes: 60 }));
  assert.ok(!plan.reasons.includes("waiting_marks"));
});

test("F2 photos never kept for ever: a sheet marked by taps, a forgotten or trimmed sheet (orphans)", () => {
  const ref = (id, n) => P.ref(id, n, { w: 1200, h: 1600 });
  const marked = { id: "p-a", status: "marked", items: [], photos: [ref("p-a", 1)], created: "2026-12-01T10:00:00Z" };
  const draft = { id: "p-b", status: "waiting", items: [], photos: [ref("p-b", 1)], created: "2026-12-01T10:00:00Z" };
  const gone = { id: "p-c", status: "photos", items: [], photos: [Object.assign(ref("p-c", 1), { gone: true })] };
  const now = Date.parse("2026-12-02T10:00:00Z");
  assert.deepEqual(plain(P.sweep([marked, draft, gone], [], now)), ["p-a"], "taps won: the photos were never sent");
  assert.deepEqual(plain(P.sweep([draft], [], Date.parse("2026-12-31T10:00:00Z"))), ["p-b"], "a draft: 30 days at most");
  const names = ["photo/p-a/1", "photo/p-b/1", "photo/p-c/1", "photo/p-old/1", "photo/p-old/2", "clip/abc", "lesson/x/a.png"];
  assert.deepEqual(plain(P.orphans([marked, draft, gone], names)), ["photo/p-c/1", "photo/p-old/1", "photo/p-old/2"]);
  assert.equal(P.shareName("photos/p-a-1.jpg"), "p-a-1.jpg", "shared under the name the paste text gives");
});

test("F4 two phones sending the same history in the same second get different file ids", () => {
  const state = { lessons: [], events: [], profile: {}, pending: { requests: [] } };
  const a = S.exchange.make(state, "2026-12-05T18:00:00Z", { device: "phoneaaaaa" });
  const b = S.exchange.make(state, "2026-12-05T18:00:00Z", { device: "phonebbbbb" });
  const c = S.exchange.make(state, "2026-12-05T18:00:00Z", {});
  assert.notEqual(a.id, b.id);
  assert.equal(S.exchange.make(state, "2026-12-05T18:00:00Z", { device: "phoneaaaaa" }).id, a.id, "the same phone: the same id");
  assert.match(c.id, /^s-[0-9a-z]{12}$/, "without a device word: as before (the Python twin's ids)");
});

test("F20 F3 notes the parent sees; the 'sent to the laptop' note", () => {
  const ctx = { console };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const f of ["core/slk.js", "core/evidence.js", "core/scheduler.js", "core/pack.js", "ui/screens.js"]) {
    vm.runInContext(fs.readFileSync(path.join(APP, f), "utf8"), ctx, { filename: f });
  }
  const U = ctx.SLK.ui;
  assert.equal(U.noteForParent("Read 8 of 10 items. Item 5 had the box ticked, so support is read_aloud.", "ar", true), false);
  assert.equal(U.noteForParent("No event for 6 (replaces e-ne7vd2irx1ul)", "en", false), false);
  assert.equal(U.noteForParent("{\"done\": true}", "en", false), false);
  assert.equal(U.noteForParent("Read 8 of the 10 answers from the 2 photos.", "ar", true), false, "English next to an Arabic note");
  assert.equal(U.noteForParent("Read 8 of the 10 answers from the 2 photos.", "en", true), true);
  assert.equal(U.noteForParent("قَرَأْتُ ثَمانِيَةَ أَسْئِلَةٍ مِنْ عَشَرَة.", "ar", true), true);
  assert.equal(U.noteForParent("La date de l’indépendance est à revoir.", "fr", true), true);
  assert.deepEqual(plain(U.sentOf({ id: "s-1", t: "2026-12-05T18:00:00Z", lan: true })), { id: "s-1", t: "2026-12-05T18:00:00Z", lan: true });
  assert.deepEqual(plain(U.sentOf("{\"id\":\"s-1\",\"t\":\"x\",\"lan\":\"yes\"}")), { id: "s-1", t: "x" });
});
