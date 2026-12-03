// Study Loop Kit — Stage 4 screens: the pure helpers of app/ui/screens.js for the exchange with the assistant,
// backup and lesson links (SLK.ui), the words on screen (app/ui/i18n.js), and the offline files (app/sw.js,
// app/manifest.webmanifest, app/icons/). Imported by tests/run.mjs. The browser stories with the same ids
// (A1–A3, D1–D6, E1–E4, H1) are scripted with headless Chrome outside the repo.

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const APP = path.join(ROOT, "app");
const plain = (v) => JSON.parse(JSON.stringify(v));

function load() {
  const ctx = { console };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  const files = ["core/slk.js", "core/schema.js", "core/lesson.js", "core/evidence.js", "core/compare.js", "core/kit.js",
    "core/scheduler.js", "core/store.js", "core/pack.js", "core/exchange.js", "components.js", "demo-lesson.js",
    "ui/i18n.js", "ui/paper.js", "ui/play.js", "ui/screens.js"];
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(APP, f), "utf8"), ctx, { filename: f });
  return ctx.SLK;
}

const S = load();
const U = S.ui;
const SC = JSON.parse(fs.readFileSync(path.join(ROOT, "tests/fixtures/exchange/scenario.json"), "utf8"));
const PLAN = { items: [{}], reasons: ["gap"], minutes: 2 };

// a device store holding the core's scenario (lessons, the week of answers, the waiting re-teach, the child)
function scenarioStore() {
  const st = S.store.open(null, { clock: () => Date.parse(SC.now), tz: SC.tzOffsetMinutes });
  st.settings.set({ child: SC.state.child });
  SC.state.lessons.forEach((L) => st.lessons.add(L, SC.now));
  st.events.add(SC.state.events);
  SC.state.pending.requests.forEach((q) => st.requests.add(q));
  return st;
}

test("D1 home: Send to my assistant appears only when something can be asked", () => {
  assert.deepEqual(plain(U.home({ plan: PLAN })).cards, [], "nothing to ask, no card");
  assert.deepEqual(plain(U.home({ plan: PLAN, asks: [] })).cards, []);
  const m = plain(U.home({ plan: PLAN, asks: [{ kind: "reteach" }, { kind: "items" }] }));
  assert.deepEqual(m.cards, [{ kind: "send", n: 2 }]);
  const st = scenarioStore();
  const asks = S.exchange.requests(S.exchange.stateOf(st), SC.now, { tzOffsetMinutes: SC.tzOffsetMinutes });
  assert.ok(asks.length >= 2, "the scenario has things to ask");
});

test("D2 home: after sending, Paste the answer comes first and replaces the send card", () => {
  const m = plain(U.home({ plan: PLAN, awaiting: true, asks: [{ kind: "items" }],
    waiting: [{ id: "p-1", lesson: "L", created: "x" }] }));
  assert.deepEqual(m.cards.map((c) => c.kind), ["paste", "sheet"]);
  assert.equal(m.main.kind, "start", "the child's session stays the main action");
});

test("E2 home: a Save a backup card when the store says a backup is due", () => {
  assert.deepEqual(plain(U.home({ plan: PLAN, backupDue: true })).cards, [{ kind: "backup" }]);
  const st = scenarioStore();
  st.backup.done(SC.now);
  const now = Date.parse(SC.now);
  assert.equal(st.backup.due(now + 13 * 86400000), false);
  assert.equal(st.backup.due(now + 14 * 86400000), true, "14 days without a backup");
});

test("D1 askLines: plain words with the skill's name, each need once, no internal words", () => {
  const st = scenarioStore();
  const asks = S.exchange.requests(S.exchange.stateOf(st), SC.now, { tzOffsetMinutes: SC.tzOffsetMinutes });
  const lines = plain(U.askLines(asks, st.lessons.all()));
  // Stage 9: the wrong alone answers also ask for a film made for the child (with the setting off, they do not)
  assert.deepEqual(lines.map((x) => x.key).sort(), ["ask_focus_film", "ask_items", "ask_reteach"]);
  assert.ok(lines.every((x) => (x.name || x.key === "ask_focus_film") && x.lesson === "dz/3ap/history/t1-d1"));
  const off = plain(U.askLines(S.exchange.requests(S.exchange.stateOf(st), SC.now, { tzOffsetMinutes: SC.tzOffsetMinutes, focusFilms: false }), st.lessons.all()));
  assert.deepEqual(off.map((x) => x.key).sort(), ["ask_items", "ask_reteach"]);
  const odd = plain(U.askLines([{ kind: "items", lesson: "gone", skill: "S1" }, { kind: "items", lesson: "gone", skill: "S2" },
    { kind: "read" }, { kind: "fix" }, { kind: "done" }, null, { kind: "film", lesson: "gone" }, { kind: "focus_film", lesson: "gone" }], []));
  assert.deepEqual(odd.map((x) => x.key), ["ask_items_any", "ask_read", "ask_fix", "ask_film", "ask_focus_film"]);
  for (const lang of ["ar", "fr", "en"]) {
    for (const x of lines.concat(odd)) {
      const v = S.i18n.t(lang, x.key, { s: x.name });
      assert.ok(!/[{}]/.test(v) && !/request|sync|json|event|component|skill/i.test(v), lang + " " + x.key + ": " + v);
    }
  }
});

test("D1 the text the app copies starts with instructions any assistant can follow", () => {
  const st = scenarioStore();
  const res = S.exchange.send(st, SC.now, { lang: "ar", tzOffsetMinutes: SC.tzOffsetMinutes });
  assert.ok(res.paste.startsWith("رسالة من تطبيق «حلقة المراجعة» إلى مساعدي."));
  assert.ok(res.paste.includes("To the assistant:") && res.paste.includes("```json"));
  assert.ok(!res.paste.includes('"events":[{'), "the paste carries the digest, not the raw log");
  const back = S.exchange.read(res.file);
  assert.equal(back.value.kind, "sync");
  assert.ok(back.value.snapshot, "the file of the same send is also a backup (E3)");
});

test("E3/E4 fileFacts: what a backup or another phone's file holds", () => {
  const st = scenarioStore();
  const b = S.exchange.backup(st, SC.now, { tzOffsetMinutes: SC.tzOffsetMinutes });
  assert.deepEqual(plain(U.fileFacts(b)), { answers: SC.state.events.length, lessons: 1, created: b.snapshot.created, full: true });
  assert.deepEqual(plain(U.fileFacts(st.snapshot(SC.now))).answers, SC.state.events.length, "a bare snapshot");
  assert.deepEqual(plain(U.fileFacts({ kind: "sync", from: "app", events: [{}, {}, 3] })), { answers: 2, lessons: 0, created: null, full: false });
  assert.deepEqual(plain(U.fileFacts("x")), { answers: 0, lessons: 0, created: null, full: false });
});

test("H1 linkBase: a link only from a web address, never with the query or the #part", () => {
  assert.equal(U.linkBase({ protocol: "https:", origin: "https://kit.example", host: "kit.example", pathname: "/app/" }), "https://kit.example/app/");
  assert.equal(U.linkBase({ protocol: "http:", origin: "http://127.0.0.1:8000", host: "127.0.0.1:8000", pathname: "/app/index.html",
    search: "?x=1", hash: "#lesson=abc" }), "http://127.0.0.1:8000/app/index.html");
  assert.equal(U.linkBase({ protocol: "file:", origin: "null", pathname: "/Users/x/app/index.html" }), null);
  assert.equal(U.linkBase(null), null);
});

test("H1/H2 a lesson link and a lesson file hold the lesson only", () => {
  const L = SC.state.lessons[0];
  const big = S.pack.linkSync(L, "https://kit.example/app/");
  assert.equal(big.ok, false, "the history lesson is too long for a link: the file is offered");
  assert.equal(big.reason, "too_long");
  const small = { slk: 1, kind: "lesson", id: "xx/1/t/u", version: "1.0.0", title: "t", skills: [{ id: "S1", name: "x" }],
    items: [{ id: "a1", skill: "S1", type: "cloze", text: "{أمس}" }] };
  const l = S.pack.linkSync(small, "https://kit.example/app/");
  assert.ok(l.ok && l.url.startsWith("https://kit.example/app/#lesson=u."));
  assert.equal(S.screens.hash[0](l.hash), S.pack.parseHash(l.hash).text, "A1: the app reads #lesson= links");
  const m = S.pack.make(L, {}, { registry: S.specs });
  const z = S.pack.unzipSync(m.bytes);
  assert.deepEqual(Object.keys(z.files), ["lesson.json"]);
  assert.ok(!/"events"|"child"|"gender"/.test(S.pack.fromUtf8(z.files["lesson.json"])));
  assert.equal(U.lessonFileName(L), "dz-3ap-history-t1-d1.slkpack");
  assert.equal(U.lessonFileName({ id: "../../x y" }), "x-y.slkpack");
  assert.equal(U.lessonFileName(null), "lesson.slkpack");
});

test("E2 fileName: the local date, Western digits", () => {
  const ms = Date.parse("2026-12-05T23:30:00Z");
  assert.equal(U.fileName("backup", ms, 60), "study-loop-backup-2026-12-06.json");
  assert.equal(U.fileName("send", ms, -300), "study-loop-for-my-assistant-2026-12-05.json");
});

test("D2 sentOf / D3 isLessonValue: forgiving about what is stored or pasted", () => {
  assert.deepEqual(plain(U.sentOf('{"id":"s-1","t":"2026-12-05T18:00:00Z"}')), { id: "s-1", t: "2026-12-05T18:00:00Z" });
  assert.equal(U.sentOf("{bad"), null);
  assert.equal(U.sentOf({ id: 3 }), null);
  assert.equal(U.isLessonValue({ slk: 1, kind: "lesson", items: [] }), true);
  assert.equal(U.isLessonValue({ items: [], skills: [] }), true);
  assert.equal(U.isLessonValue({ kind: "sync", items: [], skills: [] }), false);
  assert.equal(U.isLessonValue({ extends: "x", items: [] }), false, "a patch goes through the reply reader");
});

test("i18n: every Stage 4 word exists in ar, fr and en, fills its slots and avoids internal words", () => {
  const keys = ["send_title", "send_btn", "send_how", "send_file", "sent_toast", "ask_items", "ask_items_any", "ask_reteach",
    "ask_reteach_any", "ask_read", "ask_fix", "paste_title", "paste_line", "paste_answer", "copy_again", "paste_box_title",
    "paste_box_line", "paste_box_ph", "paste_add", "paste_again", "open_any_file", "answer_added", "answer_already", "answer_bad",
    "history_back", "note_from", "fix_reply_title", "fix_reply_line", "see_progress", "restore_q", "merge_q", "file_facts",
    "file_saved", "file_new", "restore_line", "restore_yes", "merge_yes", "backup_title", "backup_line", "backup_btn",
    "backup_saved", "backup_last", "backup_never", "restore_btn", "restore_first", "assistant_title", "assistant_line", "share",
    "share_link", "copy_link", "share_line", "share_long", "share_pics", "share_nolink", "share_file", "share_file_line",
    "open_soon_title", "open_soon_line", "link_bad_title", "link_bad_line", "need_fix_reply"];
  const vars = { s: "x", a: 3, l: 1, d: "today", n: 2 };
  for (const lang of ["ar", "fr", "en"]) {
    const table = S.i18n.table(lang);
    for (const k of keys) {
      assert.ok(Object.prototype.hasOwnProperty.call(table, k), lang + " " + k + " missing");
      const v = S.i18n.t(lang, k, vars, "f");
      assert.ok(typeof v === "string" && v.length > 1 && !/[{}]/.test(v), lang + " " + k);
      assert.ok(!/\b(sync|json|event|component|variant|support|barrier|registry|pack|digest)\b/i.test(v), lang + " " + k + " has an internal word: " + v);
      assert.ok(!/[٠-٩]/.test(v), "Western digits");
    }
  }
  // the words of ux-analysis §3.2
  assert.equal(S.i18n.t("en", "send_btn"), "Send to my assistant");
  assert.equal(S.i18n.t("en", "paste_answer"), "Paste the answer");
  assert.equal(S.i18n.t("ar", "send_btn").replace(/[ً-ٰٟ]/g, ""), "أرسل إلى مساعدي");
  assert.equal(S.i18n.t("ar", "paste_answer").replace(/[ً-ٰٟ]/g, ""), "ألصق الجواب");
  // repair requests never use the marking word
  const bare = (x) => x.replace(/[ً-ٰٟ]/g, "");
  for (const k of ["fix_reply_title", "fix_reply_line", "need_fix_reply"]) {
    assert.ok(!/تصحيح|correction|corriger/i.test(bare(S.i18n.t("ar", k) + S.i18n.t("fr", k))), k);
  }
});

// ------------------------------------------------------------------ offline files (A3)

const indexHtml = fs.readFileSync(path.join(APP, "index.html"), "utf8");
const swText = fs.readFileSync(path.join(APP, "sw.js"), "utf8");

test("A3 sw.js is a classic script and keeps every file index.html loads", () => {
  assert.doesNotThrow(() => new vm.Script(swText, { filename: "sw.js" }), "parses as a classic script");
  assert.ok(!/^\s*(import|export)\s/m.test(swText) && !/importScripts/.test(swText), "no modules");
  const ctx = { self: { addEventListener() {}, registration: { scope: "https://x/app/" }, location: { origin: "https://x" } }, URL };
  vm.createContext(ctx);
  vm.runInContext(swText + "\n;globalThis.__shell = SHELL; globalThis.__extra = EXTRA; globalThis.__version = VERSION;", ctx);
  const shell = ctx.__shell;
  const scripts = [...indexHtml.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
  const styles = [...indexHtml.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(scripts.length >= 18);
  for (const f of scripts.concat(styles, ["index.html", "manifest.webmanifest"])) assert.ok(shell.includes(f), "offline copy misses " + f);
  for (const f of shell.concat(ctx.__extra.filter((x) => x !== "./"))) assert.ok(fs.existsSync(path.join(APP, f)), "no such file " + f);
  const css = fs.readFileSync(path.join(APP, "app.css"), "utf8");
  for (const m of css.matchAll(/url\("(\.\.\/assets\/fonts\/[^"]+)"\)/g)) {
    if (/baloo-arabic-700|readex|Scheherazade/.test(m[1])) assert.ok(ctx.__extra.includes(m[1]), "font " + m[1]);
  }
  assert.match(ctx.__version, /^slk-shell-/);
  assert.ok(/\/api\//.test(swText), "the slk serve API is never kept");
});

test("A3 the page registers the worker and the manifest only on a web address", () => {
  const boot = fs.readFileSync(path.join(APP, "ui/boot.js"), "utf8");
  assert.ok(/p === "http:" \|\| p === "https:"/.test(boot));
  assert.ok(!/rel="manifest"/.test(indexHtml), "no manifest link in the page (file:// would log an error)");
  const man = JSON.parse(fs.readFileSync(path.join(APP, "manifest.webmanifest"), "utf8"));
  assert.equal(man.display, "standalone");
  assert.equal(man.start_url, "./index.html");
  for (const ic of man.icons) {
    const f = path.join(APP, ic.src);
    assert.ok(fs.existsSync(f), ic.src);
    if (ic.type === "image/png") {
      const b = fs.readFileSync(f);
      assert.equal(b.toString("latin1", 1, 4), "PNG");
      const w = b.readUInt32BE(16), h = b.readUInt32BE(20);
      assert.equal(w + "x" + h, ic.sizes, ic.src);
    }
  }
  const accept = /id="file-input"[^>]*accept="([^"]+)"/.exec(indexHtml)[1];
  for (const ext of [".json", ".slkpack", ".slksync"]) assert.ok(accept.includes(ext), "the file picker takes " + ext);
  assert.ok(/id="view-answer"/.test(indexHtml));
});

test("D4 home: a repair request has its own card only (no second route through Send to my assistant)", () => {
  const m = plain(U.home({ plan: PLAN, asks: [{ kind: "fix" }], fixes: [{ id: "r-f", lesson: null, title: "", count: 1, text: "x" }] }));
  assert.deepEqual(m.cards.map((c) => c.kind), ["fix"]);
  const m2 = plain(U.home({ plan: PLAN, asks: [{ kind: "fix" }, { kind: "items" }] }));
  assert.deepEqual(m2.cards, [{ kind: "send", n: 1 }]);
});

test("docs/PARENTS.md names the app's own buttons in each language (and explains restore)", () => {
  const doc = fs.readFileSync(path.join(ROOT, "docs/PARENTS.md"), "utf8");
  const part = { ar: doc.slice(doc.indexOf("## بالعربية"), doc.indexOf("## En français")),
    fr: doc.slice(doc.indexOf("## En français"), doc.indexOf("## In English")), en: doc.slice(doc.indexOf("## In English")) };
  const norm = (s) => s.replace(/[ً-ٰٟـ]/g, "").replace(/[’']/g, "'").replace(/\s+/g, " ");
  const keys = ["way_received", "start", "send_btn", "paste_answer", "copy_fix", "backup_btn", "restore_first", "restore_yes",
    "restore_btn", "merge_yes", "open_lesson_file", "file_btn", "last_note", "settings", "tab_progress"];
  for (const l of ["ar", "fr", "en"]) {
    for (const k of keys) {
      const w = S.i18n.t(l, k, {});
      assert.ok(norm(part[l]).includes(norm(w)), l + " " + k + ": «" + w + "»");
    }
  }
});

test("RTL/LTR: in French and English the skill name ends the Send card line (nothing after an Arabic name that wraps)", () => {
  for (const l of ["fr", "en"]) for (const k of ["ask_items", "ask_reteach"]) assert.ok(S.i18n.t(l, k, { s: "X" }).endsWith("X"), l + " " + k);
});
