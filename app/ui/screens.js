/* Study Loop Kit — the app's screens (contract §2 screens.js; plan §6, §15.1 A2, A4, B1–B8, C1–C3, E1; §15.2 states).
 *
 * Two parts in one classic script:
 *
 * SLK.ui — pure helpers, no DOM (Node-testable: tests/screens.test.mjs)
 *   pickLang(saved, navLangs) -> "ar"|"fr"|"en"     the parent pages' language: the setting, else the browser's, else ar
 *   tzAt(ms) -> minutes local time is ahead of UTC (the store's tz and the scheduler's tzOffsetMinutes)
 *   reasonKey(reasons) -> i18n key of the one line under Start (never a count)
 *   home({session, left, plan, doneToday, waiting, fixes, rolled}) -> {main: {kind: continue|done|start|nothing,
 *        left?, title?, why?, minutes?, next?}, rolled?, cards: [{kind: sheet|fix, …}]}   no overdue count exists (B4)
 *   answeredToday(events, nowMs, tz) -> n             items answered in the app today (a correction is not new)
 *   doneToday(events, nowMs, tz, min = 1) -> bool    at least `min` of them (Home passes SESSION_SIZE = 8, so a
 *                                                    short first check is followed by the rest of today)
 *   skillKey(status) -> i18n key in plain words; skillDot(status) -> ok|mid|bad|new
 *   counts(events, lessonId, skillId, nowMs) -> {alone, help, aloud}   alone / with help / said aloud on a card a
 *        grown-up judged in the app (the fact card); corrections applied
 *   progress(lessons, events, nowMs, examDate) -> [{id, title, played, skills: [{id, name, key, dot, alone, help,
 *        aloud, pages, next_due}]}]   (the effective events are computed once per call)
 *   summary(session, events) -> {right, total, alone, help, aloud}   the session's answers (a correction replaces)
 *   firstMessage(lang, SLK.cards) -> text            "Make one with my assistant" (G1): instructions + format + cards
 *   resultOf(mark) -> right|wrong|half; supportOf(mark); makeMark(result, support, max) -> mark|null;
 *   nextResult(result) -> right -> wrong -> half -> right      (the marking card: tap again for half, C2)
 *   resumeAt(marks) -> index of the row after the last marked one (C3)
 *   splitRef("a1#k7f2") -> {item, seed}; variantFor(lesson, {item, seed}, events?) -> variant | null (drawn with
 *   {lesson, events}: an item may name another item of its lesson, and cloze fades its word box with the answers)
 *   dayWords(day, today, lang, t) -> "today" | "tomorrow" | "yesterday" | a date in words (Western digits)
 *   Stage 4 (the exchange, backup, links): home() also takes {awaiting, asks, backupDue} and adds the cards paste
 *   (D2, first) · send {n} (D1, only when something can be asked) · backup (E2); askLines(requests, lessons) ->
 *   [{key, name, lesson}] in plain words; fileFacts(fileValue) -> {answers, lessons, created, full} for "Restore?"
 *   (E3, E4); linkBase(location) -> the page's web address or null (H1: no link from file://); fileName(kind, ms,
 *   tz); lessonFileName(lesson) -> "<id>.slkpack"; sentOf(text|obj) -> {id, t, lan?} | null; isLessonValue(v);
 *   noteForParent(text, lang, hasMainNote) -> bool   an assistant's note the parent may see (no field names; in Arabic
 *   not a note in another script next to an Arabic one)
 *
 * SLK.screens — the DOM: first opening (three buttons: I received a lesson · Find a lesson for my child's class ·
 *   Make one with my assistant, and the demo lesson), Home, Lessons, Progress, Settings, the child question, play,
 *   paper and the marking card. The phone's back button returns to Home (one history entry while away from it).
 *   Another tab's changes (the "storage" event) redraw Home, Lessons and Progress. Started by app/ui/boot.js with
 *   SLK.screens.start(window). Hooks for later stages:
 *   SLK.screens.hash   [fn(hash) -> null | lesson | text | Promise]   a #lesson= / #open= link (Stage 4); the app
 *                      then shows "Add this lesson?" with one Start (A1)
 *   SLK.screens.cards  [fn(api) -> null | {title, text?, action, onClick, primary?, id?, hide?, onHide?}]   Home cards (Stage 4: Send to
 *                      my assistant, Paste the answer, Save a backup); api = SLK.app. Stage 9: a hook may return
 *                      {node, top?, id?} instead: its own section (built with textContent), put as it is; top: true
 *                      puts it above the main card (in hook order: the loop strip, the child's film, a new lesson)
 *   SLK.screens.applied [fn(result)]   Stage 9: called after a reply is applied, with SLK.exchange.apply's result
 *                      (app/ui/loop.js keeps result.films with SLK.filmUi.keepFilms)
 *   SLK.screens.settings [fn(api) -> node | null]   Stage 9: more rows in Settings, after the app's sounds
 *                      (app/ui/loop.js: films made for the child after marking, on / off)
 *   Every exchange call that derives requests (requests / send / make / plan / apply, through xopts and asksNow)
 *   passes focusFilms: SLK.loop ? SLK.loop.focusOn() : true (Stage 9).
 *   SLK.screens.firstButtons [fn(api) -> null | {label, onClick}]   more buttons on the first screen
 *   SLK.screens.take   [fn(value) -> true when it took it]   a pasted or opened object the exchange does not know
 *                      (Stage 7: a film outline, narration or film file, app/ui/film.js)
 *   SLK.screens.lessonButtons [fn(lesson, api) -> null | {label, onClick, cls?, disabled?}] more buttons on a lesson's row
 *                      under Lessons (Stage 7: Film / Storyboard)
 *   SLK.play.voices    recorded clips (Stage 4c), tried before the device voice
 *   SLK.voiceUi        (app/ui/voice.js, 4c) the Settings → Voice row, pictures and clips kept from lesson files
 *                      (assetUrlFor, keepLesson), the lesson files a share makes (with or without the voice)
 * SLK.app — the running app for hooks and browser checks: {store(), go(view), startSession(opts), openSheet(lesson,
 *   recipe), openMark(sheetId), addLesson(input, opts), plan(now?), toast(text), lang(), g(), send(), sendFile(),
 *   pasteAnswer(), take(text), openBytes(bytes), saveBackup(), shareLesson(lesson, el), sent(), sendLan(), getLan()}
 *   (sendLan / getLan: Send to the laptop, Get the answer from the laptop, while app/ui/lan.js holds a connection)
 *
 * Lessons shared by families (Stage 5, plan §8, §15.2 Lessons): the Lessons tab lists installed lessons, then
 *   "Lessons for my child's class" (#community) from packs/index.json (SLK.registry) when the page runs from a web
 *   address; from file:// or offline it says the list needs a connection. "Find a lesson for my child's class" on
 *   the first screen goes there. #open=<id> resolves through the same index to "Add this lesson?". A lesson's "More"
 *   holds Offer this lesson to other families (the file is saved, then the GitHub issue form opens when
 *   SLK.config.repo is set, else a short text is copied) and Report a mistake (also a quiet button under each
 *   answered item in a session): lesson id, version, item id and variant seed only.
 *
 * The exchange (plan §5.4, §15.1 D1–D5, E2–E4, A1, H1): Home's "Send to my assistant" copies SLK.exchange.send()'s
 *   text, opens the share sheet where there is one, and keeps a small "sent" note (localStorage slk.ui.sent, not part
 *   of a backup) so Home shows the large "Paste the answer" until a reply is applied. "Paste the answer" reads the
 *   clipboard where the browser allows it, else a big paste box; pasted text and opened files (.json, .slksync,
 *   .slkpack, lesson.json) go through the forgiving readers: a lesson -> "Lesson added"; a reply -> applied, one line,
 *   the assistant's note, "Copy the fix request" for what was refused, Start; a backup or another phone's file ->
 *   "Restore?" first (nothing deleted, nothing twice). "Save a backup" downloads the whole history as one .json file.
 *
 * Every lesson text is set with textContent (lessons come from strangers). The only HTML put in the page is the
 * component's paper.key() for the marking card, which components build from escaped text (SLK.kit.show).
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  var DAY = 86400000;
  var LANGS = ["ar", "fr", "en"];
  var SESSION_SIZE = 8; // the scheduler's default session: "ten minutes a day"

  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }

  // ==================================================================== pure helpers

  function pickLang(saved, nav) {
    var s = String(saved || "").slice(0, 2).toLowerCase();
    if (LANGS.indexOf(s) >= 0) return s;
    var list = Array.isArray(nav) ? nav : [nav];
    for (var i = 0; i < list.length; i++) {
      var l = String(list[i] || "").slice(0, 2).toLowerCase();
      if (LANGS.indexOf(l) >= 0) return l;
    }
    return "ar";
  }

  function tzAt(ms) {
    var z = -new Date(ms).getTimezoneOffset();
    return typeof z === "number" && isFinite(z) ? z : 0;
  }

  function reasonKey(reasons) {
    reasons = reasons || [];
    if (reasons.indexOf("exam_last_days") >= 0) return "why_exam_last";
    if (reasons.indexOf("exam_soon") >= 0) return "why_exam_soon";
    if (reasons.indexOf("back_after_break") >= 0) return "why_back";
    if (reasons.indexOf("first_check") >= 0) return "why_first";
    return "why_normal";
  }

  function home(m) {
    m = m || {};
    var plan = isObj(m.plan) ? m.plan : { items: [], reasons: [] };
    var reasons = plan.reasons || [], out = { main: null, cards: [] };
    if (m.session && m.left > 0) out.main = { kind: "continue", left: m.left };
    else if (m.doneToday && reasons.indexOf("first_check") < 0) out.main = { kind: "done" };
    else if (plan.items && plan.items.length) {
      out.main = { kind: "start", title: reasons.indexOf("back_after_break") >= 0 ? "welcome_back" : "today_title",
        why: reasonKey(reasons), minutes: plan.minutes };
    } else out.main = { kind: "nothing", next: plan.next_check || null, held: reasons.indexOf("waiting_marks") >= 0 };
    if (m.rolled && m.rolled.left > 0 && out.main.kind !== "continue") out.rolled = true;
    (m.waiting || []).forEach(function (s) {
      out.cards.push({ kind: "sheet", id: s.id, lesson: s.lesson || null, created: s.created || null });
    });
    (m.fixes || []).forEach(function (r) {
      out.cards.push({ kind: "fix", id: r.id, lesson: r.lesson || null, title: r.title || "", k: r.count || 0, text: r.text || "" });
    });
    // the exchange (D1, D2): after sending, "Paste the answer" comes first until a reply is applied; otherwise
    // "Send to my assistant" appears only when something can be asked. A backup reminder after 14 days (E2).
    // A repair request has its own card (copy it, then Paste the answer), so it is not a second route in Send.
    var asks = Array.isArray(m.asks) ? m.asks.filter(function (q) { return !(isObj(q) && q.kind === "fix"); }) : [];
    if (m.awaiting) out.cards.unshift({ kind: "paste" });
    else if (asks.length) out.cards.unshift({ kind: "send", n: asks.length });
    if (m.backupDue) out.cards.push({ kind: "backup" });
    return out;
  }

  function localDayOf(t, tz) {
    var ms = SLK.evidence.parseTime(t);
    return ms === null ? null : SLK.scheduler.localDay(ms, tz);
  }

  // how many items were answered in the app today (local day); a correction is not a new answer
  function answeredToday(events, nowMs, tz) {
    var today = SLK.scheduler.localDay(nowMs, tz), seen = Object.create(null), n = 0;
    (events || []).forEach(function (e) {
      if (!isObj(e) || e.where !== "app" || typeof e.replaces === "string") return;
      var ms = SLK.evidence.parseTime(e.t);
      if (ms === null || ms > nowMs || SLK.scheduler.localDay(ms, tz) !== today) return;
      var k = String(e.item);
      if (!seen[k]) { seen[k] = true; n++; }
    });
    return n;
  }

  // "Done for today": at least `min` items answered in the app today (default 1; Home uses a full session, so a
  // short first check is followed by the rest of today's ten minutes, not by "come back tomorrow")
  function doneToday(events, nowMs, tz, min) {
    return answeredToday(events, nowMs, tz) >= (typeof min === "number" && min > 0 ? min : 1);
  }

  function skillKey(st) {
    if (!st || st.state === "new") return "st_new";
    if (st.state === "retained") return "st_retained";
    if (st.state === "secure") return "st_secure";
    var b = st.barrier;
    return b === "reading" ? "st_reading" : b === "writing" ? "st_writing" : b === "recall" ? "st_recall" :
      b === "concept" ? "st_concept" : "st_second";
  }

  function skillDot(st) {
    if (!st || st.state === "new") return "new";
    if (st.state === "secure" || st.state === "retained") return "ok";
    return st.barrier === "concept" ? "bad" : "mid";
  }

  // A card the child answers aloud in the app and a grown-up judges (the fact card) is neither alone nor with help:
  // it is counted as "said aloud". On paper, the "answered orally" tick box stays help.
  function kindOf(e) {
    if (e.support === "none") return "alone";
    return e.where === "app" && e.support === "oral_only" ? "aloud" : "help";
  }

  // counts per "lesson\u0000skill" over the effective events (computed once for a whole page)
  function countAll(events, nowMs) {
    var out = Object.create(null);
    SLK.evidence.effective(events || [], nowMs).forEach(function (e) {
      var k = e.lesson + "\u0000" + e.skill, c = out[k] || (out[k] = { alone: 0, help: 0, aloud: 0 });
      c[kindOf(e)]++;
    });
    return out;
  }

  function counts(events, lessonId, skillId, nowMs) {
    var c = countAll(events, nowMs)[lessonId + "\u0000" + skillId];
    return c ? { alone: c.alone, help: c.help, aloud: c.aloud } : { alone: 0, help: 0, aloud: 0 };
  }

  function progress(lessons, events, nowMs, examDate) {
    var nowIso = SLK.evidence.fmtTime(nowMs), all = null;
    return (lessons || []).filter(isObj).map(function (L) {
      var skills = (L.skills || []).filter(function (s) { return isObj(s) && typeof s.id === "string"; });
      var ids = skills.map(function (s) { return s.id; });
      var st = SLK.evidence.status(events || [], ids, nowIso, { exam_date: examDate || null, lesson: L.id });
      var played = (events || []).some(function (e) { return isObj(e) && e.lesson === L.id; });
      all = all || countAll(events, nowMs);
      return {
        id: L.id, title: typeof L.title === "string" ? L.title : L.id, played: played,
        skills: skills.map(function (s) {
          var c = all[L.id + "\u0000" + s.id] || { alone: 0, help: 0, aloud: 0 }, x = st[s.id];
          return { id: s.id, name: typeof s.name === "string" ? s.name : s.id, key: skillKey(x), dot: skillDot(x),
            alone: c.alone, help: c.help, aloud: c.aloud, pages: typeof s.pages === "string" || typeof s.pages === "number" ? String(s.pages) : null,
            next_due: x && (x.state === "secure" || x.state === "retained") ? x.next_due : null };
        })
      };
    });
  }

  function summary(session, events) {
    var byId = Object.create(null), replaced = Object.create(null);
    (events || []).forEach(function (e) {
      if (!isObj(e)) return;
      byId[e.id] = e;
      if (typeof e.replaces === "string") replaced[e.replaces] = true;
    });
    var out = { right: 0, total: 0, alone: 0, help: 0, aloud: 0 };
    ((session && session.done) || []).forEach(function (d) {
      if (!d || d.skipped) return;
      var evs = (d.events || []).map(function (id) { return byId[id]; }).filter(function (e) { return e && !replaced[e.id]; });
      if (!evs.length) return;
      var e = evs[evs.length - 1];
      out.total++;
      if (e.score >= e.max) out.right++;
      out[kindOf(e)]++;
    });
    return out;
  }

  // the marking card: an unmarked row is "right, alone"; a mark stores only what differs from that
  function resultOf(mark) {
    if (!mark) return "right";
    if (mark.score <= 0) return "wrong";
    return mark.score < mark.max ? "half" : "right";
  }
  function supportOf(mark) { return mark && typeof mark.support === "string" ? mark.support : "none"; }
  function makeMark(result, support, max) {
    max = typeof max === "number" && max > 0 ? max : 1;
    support = support || "none";
    if (result === "right" && support === "none") return null;
    var score = result === "wrong" ? 0 : result === "half" ? max / 2 : max;
    return { score: score, max: max, support: support };
  }
  function nextResult(r) { return r === "right" ? "wrong" : r === "wrong" ? "half" : "right"; }
  function resumeAt(marks) {
    var last = -1;
    (marks || []).forEach(function (m, k) { if (m) last = k; });
    if (last < 0) return 0;
    return Math.min(last + 1, Math.max(0, (marks || []).length - 1));
  }

  function splitRef(ref) {
    var s = String(ref || ""), i = s.indexOf("#");
    return i < 0 ? { item: s, seed: "" } : { item: s.slice(0, i), seed: s.slice(i + 1) };
  }

  function variantFor(lesson, row, events) {
    if (!isObj(lesson) || !Array.isArray(lesson.items) || !row) return null;
    for (var i = 0; i < lesson.items.length; i++) {
      var it = lesson.items[i];
      if (isObj(it) && it.id === row.item) {
        try { return SLK.kit.variant(it, row.seed, { lesson: lesson, events: Array.isArray(events) ? events : [] }); } catch (e) { return null; }
      }
    }
    return null;
  }

  // "Make one with my assistant" (plan G1): the first message for any assistant, with the lesson format and every
  // card (SLK.cards, bundled from `slk.py card --lesson` / `--all`), so no skill or kit has to be installed.
  var LANG_NAMES = { ar: "Arabic", fr: "French", en: "English" };
  function firstMessage(lang, cards) {
    cards = isObj(cards) ? cards : {};
    return [
      "Please make a lesson file for the Study Loop app (a free revision app for parents; it has no AI: you write the lesson, the app plays it, prints sheets and plans each day).",
      "1. Read the school book pages I send: photos attached in this chat (or in the inbox/ folder if you work in the Study Loop Kit folder). If they do not show the class, subject and unit, ask me.",
      "2. Write ONE lesson in the language of the book, with the book's own words, following the lesson format and the item cards below exactly.",
      "3. Reply with the lesson as one JSON object in a single ```json block, then one short line for me. If you can run the kit, run python3 slk.py check lesson.json first and fix what it lists.",
      "4. Never put my child's name, photos or answers in the lesson.",
      "(I read the app in " + (LANG_NAMES[lang] || "English") + ".)",
      "",
      // point 3 says when to run the check; the card's own "Then run python3 slk.py check" line made a cold assistant
      // with no tools apologise, so it is left out here as in the exchange's paste text
      typeof cards.lesson === "string" ? cards.lesson.split("\n").filter(function (l) { return l.indexOf("Then run python3 slk.py") < 0; }).join("\n") : "",
      "",
      typeof cards.all === "string" ? cards.all : ""
    ].join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
  }

  var LOCALE = { ar: "ar-u-nu-latn", fr: "fr-FR", en: "en-GB" };
  function dayWords(day, today, lang, t) {
    if (typeof day !== "number" || !isFinite(day)) return "";
    var d = day - today;
    if (d === 0) return t("today");
    if (d === 1) return t("tomorrow");
    if (d === -1) return t("yesterday");
    var txt;
    try {
      txt = new Date(day * DAY).toLocaleDateString(LOCALE[lang] || "en-GB",
        { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
    } catch (e) { txt = SLK.scheduler.dayText(day); }
    return SLK.digits.show(String(txt), "western");
  }

  // ------------------------------------------------------------------ the exchange, backup, links (Stage 4)

  // What the assistant can help with, in plain words (D1): [{key, name, lesson}] — key ask_items · ask_reteach (with
  // the skill's name from the lesson) · ask_items_any · ask_reteach_any · ask_read · ask_fix; the same line once.
  function askLines(reqs, lessons) {
    var by = Object.create(null), seen = Object.create(null), out = [];
    (lessons || []).forEach(function (L) { if (isObj(L) && typeof L.id === "string") by[L.id] = L; });
    (reqs || []).forEach(function (q) {
      if (!isObj(q)) return;
      var key = q.kind === "items" ? "ask_items" : q.kind === "reteach" ? "ask_reteach" : q.kind === "read" ? "ask_read" :
        q.kind === "fix" ? "ask_fix" : q.kind === "film" ? "ask_film" : q.kind === "focus_film" ? "ask_focus_film" : null;
      if (!key) return;
      var L = typeof q.lesson === "string" ? by[q.lesson] : null, name = "";
      if ((key === "ask_items" || key === "ask_reteach") && L && Array.isArray(L.skills)) {
        L.skills.forEach(function (sk) { if (isObj(sk) && sk.id === q.skill && typeof sk.name === "string") name = sk.name; });
      }
      if ((key === "ask_items" || key === "ask_reteach") && !name) key += "_any";
      var k = key + "\u0000" + name;
      if (seen[k]) return;
      seen[k] = true;
      out.push({ key: key, name: name, lesson: L ? L.id : null });
    });
    return out;
  }

  // What a backup or another phone's file holds, for "Restore?" (E3, E4): {answers, lessons, created, full}
  function fileFacts(v) {
    if (!isObj(v)) return { answers: 0, lessons: 0, created: null, full: false };
    var snap = v.kind === "snapshot" ? v : isObj(v.snapshot) ? v.snapshot : null;
    var evs = snap && Array.isArray(snap.events) ? snap.events : Array.isArray(v.events) ? v.events : [];
    var created = snap && typeof snap.created === "string" ? snap.created : typeof v.created === "string" ? v.created : null;
    return { answers: evs.filter(isObj).length, lessons: snap && isObj(snap.lessons) ? Object.keys(snap.lessons).length : 0,
      created: created, full: !!snap };
  }

  // A lesson travels in a link only from a web address (a file:// link means nothing on another phone): the page's
  // address without its query or #part, else null (H1)
  function linkBase(loc) {
    // inside the Android app's own copy (https://localhost) a link names the published site, or none (SLK.native)
    var nb = SLK.native && SLK.native.linkBase ? SLK.native.linkBase(loc) : undefined;
    if (nb !== undefined) return nb;
    if (!loc || (loc.protocol !== "http:" && loc.protocol !== "https:")) return null;
    var origin = typeof loc.origin === "string" && loc.origin !== "null" ? loc.origin : loc.protocol + "//" + loc.host;
    return origin + (typeof loc.pathname === "string" && loc.pathname ? loc.pathname : "/");
  }

  // file names: study-loop-backup-2026-12-05.json (local date, Western digits); dz-3ap-history-t1-d1.slkpack
  function fileName(kind, ms, tz) {
    var day = SLK.scheduler.dayText(SLK.scheduler.localDay(ms, tz || 0));
    return "study-loop-" + (kind === "send" ? "for-my-assistant" : "backup") + "-" + day + ".json";
  }
  function lessonFileName(L) {
    var id = isObj(L) && typeof L.id === "string" ? L.id : "lesson";
    var base = id.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
    return (base || "lesson") + ".slkpack";
  }

  // the "sent, waiting for the answer" note that keeps "Paste the answer" on Home (D2): {id, t} | null
  function sentOf(v) {
    if (typeof v === "string") { try { v = JSON.parse(v); } catch (e) { return null; } }
    if (!(isObj(v) && typeof v.id === "string" && typeof v.t === "string")) return null;
    // lan: sent to the laptop on the same Wi-Fi (Home then offers "Get the answer from the laptop" first)
    return v.lan === true ? { id: v.id, t: v.t, lan: true } : { id: v.id, t: v.t };
  }

  // A note from the assistant that may be shown to the parent: not one written for the app (field names such as
  // read_aloud, "replaces", "event"), and, in Arabic, not one in another script when an Arabic note exists (a cold
  // assistant sometimes writes its per-request notes in English for itself; the marks list says what came back)
  var INTERNAL = /[a-z]+_[a-z_]+|\breplaces\b|\b[ers]-[0-9a-z]{8,}\b|[a-z][0-9]+#[a-z0-9]+|"[a-z_]+"\s*:|[{}]/i;
  function noteForParent(text, lang, hasMain) {
    if (typeof text !== "string" || !text.trim() || INTERNAL.test(text)) return false;
    if (lang === "ar" && hasMain) {
      var letters = text.replace(/[^A-Za-z\u0600-\u06ff]/g, ""), ar = text.replace(/[^\u0600-\u06ff]/g, "");
      if (letters.length && ar.length / letters.length < 0.3) return false;
    }
    return true;
  }

  // a pasted or opened value that is a lesson (not a reply, backup or the app's own message)
  function isLessonValue(v) {
    return isObj(v) && (v.kind === "lesson" || (!Object.prototype.hasOwnProperty.call(v, "kind") &&
      Array.isArray(v.items) && Array.isArray(v.skills)));
  }

  SLK.ui = {
    askLines: askLines, fileFacts: fileFacts, linkBase: linkBase, fileName: fileName, lessonFileName: lessonFileName,
    sentOf: sentOf, isLessonValue: isLessonValue, noteForParent: noteForParent,
    pickLang: pickLang, tzAt: tzAt, reasonKey: reasonKey, home: home, doneToday: doneToday, answeredToday: answeredToday,
    skillKey: skillKey, skillDot: skillDot, counts: counts, progress: progress, summary: summary, resultOf: resultOf,
    firstMessage: firstMessage, SESSION_SIZE: SESSION_SIZE,
    supportOf: supportOf, makeMark: makeMark, nextResult: nextResult, resumeAt: resumeAt, splitRef: splitRef,
    variantFor: variantFor, dayWords: dayWords, localDayOf: localDayOf
  };

  // ==================================================================== DOM

  var doc = root.document;
  // the lesson-link reader (A1, A3): #lesson=… gives the lesson text, and the app offers "Add this lesson?"
  SLK.screens = { hash: SLK.pack && typeof SLK.pack.hashHook === "function" ? [SLK.pack.hashHook] : [], cards: [],
    firstButtons: [], take: [], lessonButtons: [], applied: [], settings: [], start: start };
  if (!doc) return;
  var U = SLK.ui;

  var A = { st: null, lang: "ar", g: null, view: null, tab: "home", run: null, api: null, mirrored: Object.create(null),
    paths: Object.create(null), keep: null, keepAsked: false, unsaved: 0, built: null, toastTimer: null, sentMem: null,
    lastSend: null };

  function $(id) { return doc.getElementById(id); }
  function t(key, vars) { return SLK.i18n.t(A.lang, key, vars, A.g); }
  function num(s) { return SLK.digits.show(String(s), "western"); }
  // the lesson's questions: a display-only item (a callout, a diagram: read, never answered, contract §4) is not one
  function questionCount(L) {
    return ((L && L.items) || []).filter(function (it) { return it && !(SLK.kit.display && SLK.kit.display(it.type)); }).length;
  }
  function now() { return Date.now(); }

  function h(tag, a, kids) {
    var n = doc.createElement(tag);
    if (typeof a === "string") n.className = a;
    else if (a) {
      if (a.cls) n.className = a.cls;
      if (a.id) n.id = a.id;
      if (a.text !== undefined && a.text !== null) n.textContent = a.text;
      if (a.attrs) Object.keys(a.attrs).forEach(function (k) { n.setAttribute(k, a.attrs[k]); });
      if (a.on) Object.keys(a.on).forEach(function (k) { n.addEventListener(k, a.on[k]); });
      if (a.hidden) n.hidden = true;
    }
    if (tag === "button") n.type = "button";
    (kids || []).forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      n.appendChild(typeof c === "string" ? doc.createTextNode(c) : c);
    });
    return n;
  }
  function btn(text, cls, onClick, id) {
    return h("button", { cls: "btn " + (cls || ""), text: text, id: id, on: { click: onClick } });
  }
  // buttons later stages add to a lesson's row (SLK.screens.lessonButtons); a broken hook is skipped
  function hookButtons(L) {
    return (SLK.screens.lessonButtons || []).map(function (fn) {
      try {
        var b = fn(L, SLK.app);
        if (!b || !b.label) return null;
        var n = btn(b.label, b.cls || "", b.onClick || function () {});
        if (b.disabled) n.disabled = true;
        return n;
      } catch (e) { return null; }
    }).filter(Boolean);
  }
  // a lesson's own text (title, skill name): its own direction, Western digits unless the lesson says otherwise
  function own(tag, cls, text, lesson) {
    return h(tag, { cls: cls, text: SLK.digits.show(String(text || ""), lesson && lesson.digits), attrs: { dir: "auto" } });
  }

  // ------------------------------------------------------------------ language, views, toast

  function readSettings() {
    var s = A.st.settings.get().child;
    A.g = s.gender === "m" || s.gender === "f" ? s.gender : null;
    A.lang = pickLang(s.lang, root.navigator && (root.navigator.languages || [root.navigator.language]));
  }

  function applyLang() {
    doc.documentElement.lang = A.lang;
    doc.documentElement.dir = A.lang === "ar" ? "rtl" : "ltr";
    Array.prototype.forEach.call(doc.querySelectorAll("[data-t]"), function (n) { n.textContent = t(n.getAttribute("data-t")); });
    Array.prototype.forEach.call(doc.querySelectorAll("[data-label]"), function (n) {
      n.setAttribute("aria-label", t(n.getAttribute("data-label")));
    });
    doc.title = t("app_name");
  }

  var VIEWS = ["first", "home", "lessons", "progress", "settings", "ask", "added", "mark", "play", "paper", "answer"];
  var TABS = { home: 1, lessons: 1, progress: 1 };
  var BAR = { first: 1, home: 1, lessons: 1, progress: 1 };
  var RENDER = {};

  // The phone's back button or gesture: every view but Home (and the first screen) adds one history entry, so
  // "back" returns to Home instead of leaving the app; going back to Home inside the app removes that entry again.
  var ROOT_VIEWS = { first: 1, home: 1 };
  function track(name) {
    var hist = root.history;
    if (!hist || typeof hist.pushState !== "function") return;
    try {
      if (!ROOT_VIEWS[name] && !A.pushed) { hist.pushState({ slk: "inside" }, ""); A.pushed = true; }
      else if (ROOT_VIEWS[name] && A.pushed) { A.pushed = false; A.skipPop = true; hist.back(); }
    } catch (e) { /* history is optional */ }
  }

  function onBack() {
    if (A.skipPop) { A.skipPop = false; return; }
    A.pushed = false;
    if (ROOT_VIEWS[A.view]) return;
    // C4 on the phone's back too: a photo that looks bad is offered for a retake before leaving the marking card
    if (A.view === "mark" && SLK.photoUi && A.markId && SLK.photoUi.blockLeave(A.markId, function () { go("home"); })) {
      track("mark"); // still on the card: the next back comes here again
      return;
    }
    if (A.view === "play") destroyRun(); // every answer is already saved (B1); Home offers Continue (B2)
    go(A.st.lessons.list().length ? "home" : "first");
  }

  function show(name) {
    track(name);
    A.view = name;
    VIEWS.forEach(function (v) { var n = $("view-" + v); if (n) n.hidden = v !== name; });
    $("appbar").hidden = !BAR[name];
    $("tabs").hidden = !TABS[name];
    doc.body.setAttribute("data-view", name);
    // the screen stays awake while a sheet is on screen (copybook mode) and during a session (app/ui/wake.js)
    // (also on the marking card, where the parent looks at the paper between taps, and while Home asks the laptop)
    if (SLK.wake) SLK.wake.want(name === "paper" || name === "play" || name === "mark" || (name === "home" && !!A.lanTimer));
    if (TABS[name]) A.tab = name;
    Array.prototype.forEach.call(doc.querySelectorAll(".tab"), function (b) {
      if (b.getAttribute("data-view") === name) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    });
    root.scrollTo(0, 0);
  }

  function go(name) {
    if (name !== "first" && name !== "lessons") A.openWay = null; // a #make panel stays open only where it is
    if (RENDER[name]) {
      var v = $("view-" + name);
      try { RENDER[name](v); } catch (e) { oops(v, name, e); }
    }
    show(name);
  }

  function oops(v, name, e) {
    if (root.console && root.console.error) root.console.error(e);
    v.textContent = "";
    v.appendChild(h("section", "card card-oops", [
      h("p", { cls: "oops", text: t("oops") }),
      btn(t("try_again"), "btn-primary", function () { go(name); })
    ]));
  }

  function toast(text) {
    var n = $("toast");
    n.textContent = text;
    n.hidden = false;
    clearTimeout(A.toastTimer);
    A.toastTimer = setTimeout(function () { n.hidden = true; }, 3200);
  }

  function savedLine() {
    var bad = A.st.problems().some(function (p) { return p.code === "quota" || p.code === "denied"; });
    var key = A.st.kind === "memory" ? "saved_memory" : bad ? "saved_problem" : A.api ? "saved_api" : "saved_local";
    return h("p", { cls: "saved" + (A.st.kind === "memory" || bad ? " saved-warn" : ""), text: t(key) });
  }

  // ------------------------------------------------------------------ lessons in, pictures

  var DATA_IMG = /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+\/=\s]+$/;
  // A lesson picture's address, or null: a data: picture written in the lesson, or (served by `slk serve`) a file
  // next to the lesson in its folder. Never a web address: a stranger's lesson must not make the app call another
  // site (C7, C8).
  function assetUrlFor(L) {
    var path0 = L && A.paths[L.id];
    return function (path) {
      if (typeof path !== "string" || !path) return null;
      if (DATA_IMG.test(path)) return path;
      // a picture that came inside a lesson file, kept in the device's store (app/ui/voice.js)
      var kept = SLK.voiceUi ? SLK.voiceUi.url(L, path) : null;
      if (kept) return kept;
      if (!A.api || !path0 || /^[a-z][a-z0-9+.-]*:|^[\/\\]|\\|(^|\/)\.\.(\/|$)/i.test(path)) return null;
      return A.api + "asset?path=" + encodeURIComponent(path0.replace(/[^\/]*$/, "") + path.replace(/^\.\//, ""));
    };
  }

  function load(input) {
    return SLK.lesson.load(input, SLK.specs, { check: SLK.kit.check });
  }

  // Adds a loaded lesson to the store; a lesson with items set aside keeps a small fix request on Home.
  function keepLesson(r, o) {
    var L = r.lesson;
    if (!L.id) L.id = SLK.kit.lessonKey(L);
    var res = A.st.lessons.add(L, now());
    if (o && o.path) A.paths[L.id] = o.path;
    // the pictures and read-aloud clips inside a lesson file go into the device's store; new lines get clips (4c)
    if (SLK.voiceUi) { if (o && o.assets && res.ok) SLK.voiceUi.keepFiles(L, o.assets); SLK.voiceUi.lessonAdded(L); }
    if (o && o.shared) markShared(L);
    A.st.requests.list().forEach(function (q) { if (q.kind === "fix" && q.lesson === L.id) A.st.requests.remove(q.id); });
    if (r.rejected.length || r.errors.length) {
      A.st.requests.add({ kind: "fix", lesson: L.id, title: L.title || L.id, count: r.rejected.length,
        text: SLK.lesson.fixRequest(r) });
    }
    return res;
  }

  function addLesson(input, o) {
    o = o || {};
    var r = load(input);
    if (!r.lesson || !r.ok) { renderAdded({ r: r, failed: true }); show("added"); return { ok: false, r: r }; }
    if (o.offer) { renderAdded({ r: r, offer: true, o: o }); show("added"); return { ok: true, r: r, offered: true }; }
    var res = keepLesson(r, o);
    if (o.start) { startSession({ lesson: r.lesson.id }); return { ok: true, r: r, res: res }; }
    renderAdded({ r: r, res: res });
    show("added");
    return { ok: true, r: r, res: res };
  }

  // An opened or dropped file: a lesson (.slkpack zip or lesson.json text), a reply or backup (.json, or a .slksync
  // zip with photos). Everything in it is data from outside: it goes through the forgiving readers only.
  function readFile(file) {
    if (!file) return;
    var fr = new root.FileReader();
    fr.onload = function () {
      var bytes;
      try { bytes = new Uint8Array(fr.result); } catch (e) { bytes = null; }
      openBytes(bytes);
    };
    fr.onerror = function () { openBytes(null); };
    fr.readAsArrayBuffer(file);
  }

  // o.shared: handed over by another app (Android "Open with" / "Share to"): an answer is confirmed first (F3)
  function openBytes(bytes, o) {
    o = o || {};
    var P = SLK.pack, X = SLK.exchange;
    function bad() { pasteBox(X.line({ kind: "unreadable" }, A.lang)); }
    if (!bytes || !bytes.length) { bad(); return; }
    if (P.isZip(bytes)) {
      var z = X.readFile(bytes);
      if (z.ok && !isLessonValue(z.value)) { takeValue(z.value, z.value, { shared: !!o.shared }); return; }
      P.read(bytes).then(function (r) { if (r.ok && typeof r.text === "string") lessonIn(r.text, r.assets); else bad(); }, bad);
      return;
    }
    var text = P.fromUtf8(bytes);
    if (text === null) { bad(); return; }
    takeText(text.replace(/^\ufeff/, ""), { shared: !!o.shared });
  }

  function pickFile() { var f = $("file-input"); f.value = ""; f.click(); }

  // the clipboard (app/ui/native.js: the Android app's own, else the browser's); the button says "Copied"
  function copy(text, b) {
    function done() {
      var old = b.textContent;
      b.textContent = t("copied");
      setTimeout(function () { b.textContent = old; }, 1800);
    }
    SLK.native.copyText(text).then(done, done);
  }

  // the paste box and the "open a file" button, shared by the first screen and the Lessons tab
  function addBox(withTitle) {
    var ta = h("textarea", { cls: "paste-text", attrs: { spellcheck: "false", autocomplete: "off", "aria-label": t("paste_here"), placeholder: t("paste_here"), dir: "auto" } });
    var paste = h("div", { cls: "paste-box", hidden: true }, [
      ta,
      btn(t("paste_open"), "btn-primary", function () { if (ta.value.trim()) takeText(ta.value); }, null)
    ]);
    var box = h("div", "add-box", [
      withTitle ? h("h2", { cls: "sec-title", text: withTitle }) : null,
      h("div", "add-row", [
        btn(t("open_lesson_file"), "btn-wide btn-open", pickFile),
        btn(t("paste_lesson"), "btn-wide btn-paste", function () { paste.hidden = !paste.hidden; if (!paste.hidden) ta.focus(); })
      ]),
      paste,
      h("p", { cls: "hint drop-hint", text: t("drop_hint") })
    ]);
    return box;
  }

  function folderBox() {
    var box = h("div", { cls: "folder", hidden: true }, [h("h3", { text: t("folder_lessons") })]);
    var ul = h("ul");
    box.appendChild(ul);
    if (!A.api || typeof root.fetch !== "function") return box;
    root.fetch(A.api + "lessons").then(function (r) { return r.json(); }).then(function (j) {
      ((j && j.lessons) || []).filter(function (l) { return !l.unreadable; }).forEach(function (l) {
        // the lesson's film beside it, and the film made for the child after a test (slk.py make, contract §8.13): kept
        // like the films of a reply, so the lesson's row gets its buttons; their book pictures come from the lesson's folder
        [["film", "lesson"], ["focus", "child"]].forEach(function (k) {
          if (typeof l[k[0]] !== "string" || !l.id || !SLK.filmUi || !SLK.filmUi.keepFilms) return;
          root.fetch(A.api + "film?path=" + encodeURIComponent(l[k[0]])).then(function (r) { return r.json(); }).then(function (x) {
            var f = null;
            try { f = JSON.parse(x && x.text); } catch (e) { f = null; }
            if (f && f.outline && f.narration) SLK.filmUi.keepFilms([{ "for": k[1], lesson: l.id, outline: f.outline, narration: f.narration }]);
          }, function () { /* the film is optional */ });
        });
        var b = btn(num(l.title || l.id || l.path), "btn-small folder-btn", function () {
          root.fetch(A.api + "lesson?path=" + encodeURIComponent(l.path)).then(function (r) { return r.json(); })
            .then(function (x) { addLesson(x && typeof x.text === "string" ? x.text : "", { path: l.path }); },
              function () { addLesson(""); });
        });
        b.setAttribute("dir", "auto");
        b.title = l.path;
        ul.appendChild(h("li", null, [b]));
      });
      box.hidden = ul.children.length === 0;
    }, function () { /* the folder list is optional */ });
    return box;
  }

  // ------------------------------------------------------------------ lessons shared by families (Stage 5, plan §8)

  // "Lessons for my child's class" reads packs/index.json next to app/ (GitHub Pages, or `slk serve`, which serves
  // packs/). From a file (file://) or offline it says so in plain words; installed lessons still open (§15.2).
  // A tap fetches the lesson and shows the Stage 4 "Add this lesson?" with one Start; #open=<id> links go the same
  // way. Lesson titles from the list are strangers' text: set with textContent only.
  function webPage() { return !!linkBase(root.location); }
  function sharedRepo() { return SLK.registry ? SLK.registry.normalizeRepo(SLK.config && SLK.config.repo) : ""; }

  // From the folder (file://) a page may not fetch a file (C1), but it may load a classic script: `registry build`
  // writes site/shared.js (the index and the lessons as texts). Missing (the app folder alone): the gentle ways.
  function localShared() {
    if (SLK.sharedFiles) return Promise.resolve(SLK.sharedFiles);
    return new Promise(function (resolve, reject) {
      var sc = doc.createElement("script");
      sc.src = "../site/shared.js";
      sc.onload = function () { if (SLK.sharedFiles && typeof SLK.sharedFiles.index === "string") resolve(SLK.sharedFiles); else reject(new Error("file")); };
      sc.onerror = function () { reject(new Error("file")); };
      (doc.head || doc.documentElement).appendChild(sc);
    });
  }

  function loadIndex() {
    if (A.shared) return Promise.resolve(A.shared);
    if (!SLK.registry) return Promise.reject(new Error("file"));
    if (!webPage()) {
      return localShared().then(function (f) {
        var p = SLK.registry.parse(f.index);
        if (!p.ok) throw new Error("file");
        A.shared = { index: p.index, url: null, local: f };
        return A.shared;
      });
    }
    if (typeof root.fetch !== "function") return Promise.reject(new Error("file"));
    var url = new root.URL("../packs/index.json", root.location.href).href;
    return root.fetch(url, { cache: "no-cache" }).then(function (r) {
      if (r.status === 404) throw new Error("missing");
      if (!r.ok) throw new Error("server"); // 500, 503…: the parent is online; the site has a problem (F23)
      return r.text().then(function (text) {
        var p = SLK.registry.parse(text);
        if (!p.ok) throw new Error("bad");
        A.shared = { index: p.index, url: url };
        return A.shared;
      });
    });
  }

  function fetchShared(entry) {
    if (A.shared && A.shared.local) {
      var text = A.shared.local[entry.id];
      return typeof text === "string" ? Promise.resolve(text) : Promise.reject(new Error("missing"));
    }
    return root.fetch(SLK.registry.lessonUrl(A.shared.url, entry), { cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw new Error("offline");
      return r.text();
    });
  }

  function openCommunity() {
    if (A.view !== "lessons") go("lessons");
    var c = $("community");
    if (c && typeof c.scrollIntoView === "function") { try { c.scrollIntoView({ block: "start" }); } catch (e) { c.scrollIntoView(); } }
  }

  // a lesson added from the families' list (or a #open= link) is already shared: Offer is not proposed for it
  // again unless it changed (a device-only note outside the store's "slk." keys, never in a backup)
  var SHARED = "slk-from-shared";
  function sharedMarks() { try { var v = JSON.parse(root.localStorage.getItem(SHARED) || "{}"); return isObj(v) ? v : {}; } catch (e) { return {}; } }
  function shareMark(L) { return String(L.version || "") + ":" + (Array.isArray(L.items) ? L.items.length : 0); }
  function markShared(L) {
    var m = sharedMarks();
    m[L.id] = shareMark(L);
    try { root.localStorage.setItem(SHARED, JSON.stringify(m)); } catch (e) { /* only a convenience */ }
  }
  function isShared(L) {
    if (sharedMarks()[L.id] === shareMark(L)) return true;
    var e = A.shared && SLK.registry ? SLK.registry.find(A.shared.index, L.id) : null;
    return !!(e && e.version === L.version && e.items >= (Array.isArray(L.items) ? L.items.length : 0));
  }

  // "اللغة العربية — التاء…" under the heading "اللغة العربية": the title without the subject's name (F25)
  function plainAr(x) { return String(x || "").replace(/[\u064b-\u0670\u0640\u06df]/g, "").trim(); }
  function shortTitle(title, subject) {
    var s = String(title || ""), k = s.indexOf(" — ");
    if (k > 0 && s.slice(k + 3).trim() && plainAr(s.slice(0, k)) === plainAr(subject)) return s.slice(k + 3).trim();
    return s;
  }
  function gradeTitle(index, e) {
    var g = SLK.registry.grades(index).filter(function (x) { return x.curriculum === e.curriculum && x.grade === e.grade; })[0];
    var tt = g && g.title || {};
    return tt[A.lang] || tt.ar || String(e.grade || "");
  }
  function pagesBase() {
    var p = SLK.config && typeof SLK.config.pages === "string" && /^https:\/\/[^\s"'<>]+$/.test(SLK.config.pages) ? SLK.config.pages : "";
    return p ? p.replace(/\/?$/, "/") : "";
  }
  // from a folder (file://) the shared lessons page of the same folder still opens; its Download gives the file
  function localWays() {
    return h("div", "row", [
      h("a", { cls: "btn btn-wide", id: "btn-class-gallery", text: t("class_gallery"),
        attrs: { href: new root.URL("../site/index.html", root.location.href).href, target: "_blank", rel: "noopener" } }),
      btn(t("open_lesson_file"), "btn-wide btn-primary", pickFile, "btn-class-file")
    ]);
  }

  function communityBox() {
    var box = h("section", { cls: "card folder community", id: "community", attrs: { "data-community": "loading" } }, [
      h("h2", { cls: "sec-title", text: t("class_title") }),
      h("p", { cls: "muted", text: t("class_line") })
    ]);
    var status = h("p", { cls: "muted community-status", attrs: { role: "status" }, text: t("class_loading") });
    box.appendChild(status);
    function state(s, key) {
      box.setAttribute("data-community", s);
      status.textContent = key ? t(key) : "";
      status.hidden = !key;
    }
    var fb = folderBox();
    box.appendChild(fb);
    // from a folder (F2): the folder's own shared lessons (site/shared.js); without them, the hosted app when its
    // address is known, else the shared lessons page and "Open a lesson file": never a dead end
    function fileWays() {
      var pages = pagesBase();
      state("file", pages ? "class_file" : "class_file_local");
      box.insertBefore(pages ? h("a", { cls: "btn btn-wide btn-primary", id: "btn-class-web", text: t("class_open_web"),
        attrs: { href: pages + "app/index.html", rel: "noopener" } }) : localWays(), fb);
    }
    if (webPage() && root.navigator && root.navigator.onLine === false) { state("offline", "class_offline"); return box; }
    loadIndex().then(function (reg) {
      var list = SLK.registry.select(reg.index, {});
      if (!list.length) { state("empty", "class_empty"); return; }
      state("list", null);
      var group = null, ul = null;
      list.forEach(function (e) {
        var key = e.curriculum + "/" + e.grade + "/" + e.subject;
        var subj = SLK.registry.subjectTitle(reg.index, e, A.lang);
        if (key !== group) {
          group = key;
          // the subject and the class (F14): a Year 3 lesson is told from a Year 4 one
          box.insertBefore(h("h3", { cls: "community-subject", text: t("class_grade", { s: subj, g: gradeTitle(reg.index, e) }) }), fb);
          ul = h("ul", "community-list");
          box.insertBefore(ul, fb);
        }
        var have = !!A.st.lessons.get(e.id);
        var said = h("span", { cls: "community-said", attrs: { role: "status" }, hidden: true });
        var b = h("button", { cls: "choice-btn community-item", attrs: { "data-open": e.id } }, [
          h("strong", { text: SLK.digits.show(shortTitle(e.title, SLK.registry.subjectTitle(reg.index, e, "ar")), "western"), attrs: { dir: "auto", lang: e.lang || "ar" } }),
          h("span", { text: num(e.unit_title ? t("class_meta", { u: e.unit_title, n: e.items }) : t("n_questions", { n: e.items })) }),
          e.reviewed_by_teacher || have ? h("span", null, [
            e.reviewed_by_teacher ? h("span", { cls: "badge", text: t("class_reviewed") }) : null,
            have ? h("span", { cls: "badge badge-have", text: t("class_have") }) : null
          ]) : null,
          said
        ]);
        // the answer shows on the tapped card itself (F19): "Preparing…", then the lesson or a plain error
        b.addEventListener("click", function () {
          if (b.getAttribute("aria-busy") === "true") return;
          b.setAttribute("aria-busy", "true");
          said.className = "community-said muted";
          said.textContent = t("class_loading");
          said.hidden = false;
          fetchShared(e).then(function (text) {
            b.removeAttribute("aria-busy");
            said.hidden = true;
            addLesson(text, { offer: true, shared: true });
          }, function () {
            b.removeAttribute("aria-busy");
            said.className = "community-said error";
            said.textContent = t("class_fetch_bad");
          });
        });
        ul.appendChild(h("li", null, [b]));
      });
      box.insertBefore(h("p", null, [h("a", { cls: "btn btn-wide btn-quiet community-more", text: t("class_more"),
        attrs: { href: new root.URL("../site/coverage.html", root.location.href).href, target: "_blank", rel: "noopener" } })]), fb);
    }, function (err) {
      var m = err && err.message;
      if (!webPage()) fileWays();
      else if (m === "missing") state("empty", "class_empty");
      else if (m === "bad") state("error", "class_error");
      else if (m === "server") state("error", "class_server");
      else state("offline", "class_offline");
    });
    return box;
  }

  // #open=<lesson id> (plan §8): resolved through the index, then "Add this lesson?" (A1). From a file the gentle
  // page of Stage 4 stays: the list needs the app's web address.
  function openShared(id) {
    function fileNote() {
      // from a folder without its shared lessons (F16): the same link at the app's address when it is known, else
      // the shared lessons page and "Open a lesson file"
      var pages = pagesBase();
      if (pages) {
        renderNote("open_file_title", "open_file_web", [h("a", { cls: "btn btn-wide btn-primary", id: "btn-open-web", text: t("open_web_link"),
          attrs: { href: pages + "app/index.html#open=" + encodeURI(id), rel: "noopener" } })]);
      } else renderNote("open_file_title", "open_file_local", [localWays()]);
    }
    if (!SLK.registry || (webPage() && typeof root.fetch !== "function")) { fileNote(); return; }
    if (!webPage()) {
      loadIndex().then(function (reg) {
        var e = SLK.registry.find(reg.index, id);
        if (!e) { renderNote("open_missing_title", "open_missing_line"); return null; }
        return fetchShared(e).then(function (text) { addLesson(text, { offer: true, shared: true }); });
      }).catch(fileNote);
      return;
    }
    renderNote("open_load_title", "class_loading");
    function again() {
      // the link stays in the address (a reload after reconnecting opens it again) and a button tries now (F15)
      try { root.history.replaceState(root.history.state, "", root.location.pathname + root.location.search + "#open=" + encodeURI(id)); } catch (e) { /* ignore */ }
      A.retryOpen = id;
      return [btn(t("try_again"), "btn-wide btn-primary", function () { A.retryOpen = null; clearHash(); openShared(id); }, "btn-open-retry")];
    }
    loadIndex().then(function (reg) {
      var e = SLK.registry.find(reg.index, id);
      if (!e) { renderNote("open_missing_title", "open_missing_line"); return null; }
      return fetchShared(e).then(function (text) { A.retryOpen = null; addLesson(text, { offer: true, shared: true }); });
    }).catch(function (err) {
      var m = err && err.message;
      if (m === "missing" || m === "bad") renderNote("open_missing_title", "open_missing_line");
      else if (m === "server") renderNote("open_error_title", "class_server", again());
      else renderNote("open_offline_title", "open_offline_line", again());
    });
  }
  function clearHash() {
    try { root.history.replaceState(root.history.state, "", root.location.pathname + root.location.search); } catch (e) { /* ignore */ }
  }

  // Offer this lesson to other families (plan §8): the lesson file is saved first (never the child's data: H2),
  // then the pre-filled GitHub issue form opens when app/config.js names the repository; else a short text is
  // copied with a line saying where to send it.
  function saveLessonFile(L) {
    if (!SLK.pack.referenced(L).length) {
      return saveFile(lessonFileName(L).replace(/\.slkpack$/, ".lesson.json"), JSON.stringify(L, null, 1), "application/json");
    }
    var m = SLK.pack.make(L, {}, { registry: SLK.specs });
    if (!m.ok) return Promise.resolve(false);
    return saveFile(lessonFileName(L).replace(/\.slkpack$/, ".zip"), m.bytes, "application/zip");
  }

  function offerBox(L0, area) {
    if (isShared(L0)) { // F13: a lesson from the families' list is not offered back to them unchanged
      area.appendChild(h("div", { cls: "share offer", attrs: { "data-offer": "shared" } }, [
        h("h3", { text: t("offer_btn") }), h("p", { cls: "muted share-line", text: t("offer_already") })]));
      return;
    }
    var L = SLK.pack.withoutChildData(L0), repo = sharedRepo();
    var said = h("p", { cls: "muted offer-said", attrs: { role: "status" }, hidden: true });
    var go1 = btn(t("offer_go"), "btn-primary btn-wide", function () {
      var saving = saveLessonFile(L);
      if (repo) {
        // in the Android app the form opens once the file is saved (two system screens at once would collide)
        var form = SLK.registry.issueUrl(repo, "offer", SLK.registry.offerFacts(L));
        if (SLK.native.isNative()) saving.then(function () { SLK.native.openUrl(form); });
        else SLK.native.openUrl(form);
        said.textContent = t("offer_attach");
      } else {
        copy(num(t("offer_text", { t: String(L.title || L.id || ""), id: String(L.id || ""), v: String(L.version || "") })), go1);
        said.textContent = t("offer_norepo");
      }
      said.hidden = false;
    }, "btn-offer-go");
    area.appendChild(h("div", { cls: "share offer", attrs: { "data-offer": repo ? "form" : "text" } }, [
      h("h3", { text: t("offer_btn") }), h("p", { cls: "muted share-line", text: t("offer_line") }), go1, said
    ]));
  }

  // Report a mistake: lesson id, version, item id and variant seed only — never the child's answers or name (C7).
  function reportMistake(L, ref, b, said) {
    var f = SLK.registry.reportFacts(L, ref), repo = sharedRepo();
    var line;
    if (repo) {
      SLK.native.openUrl(SLK.registry.issueUrl(repo, "report", f));
      line = t("report_opened");
    } else {
      copy(num(t("report_text", { id: f.lesson_id || "", v: f.version || "", item: f.item || t("report_any"),
        code: f.seed ? t("report_code", { seed: f.seed }) : "" })), b);
      line = t("report_copied");
    }
    if (said) { said.textContent = line; said.hidden = false; } else toast(line);
  }

  function reportBox(L, area) {
    var sel = h("select", { cls: "report-item", attrs: { "aria-label": t("report_which") } }, [h("option", { text: t("report_any"), attrs: { value: "" } })]);
    // each question by its place and its own words, never by an internal code (F10)
    var n = 0;
    (L.items || []).forEach(function (it) {
      if (!isObj(it) || typeof it.id !== "string") return;
      n++;
      sel.appendChild(h("option", { text: num(t("report_q", { n: n, w: itemWords(it, L) })), attrs: { value: it.id } }));
    });
    var said = h("p", { cls: "muted report-said", attrs: { role: "status" }, hidden: true });
    var go1 = btn(t("report_go"), "btn-wide", function () { reportMistake(L, sel.value, go1, said); }, "btn-report-go");
    area.appendChild(h("div", { cls: "share report", attrs: { "data-report": sharedRepo() ? "form" : "text" } }, [
      h("h3", { text: t("report_btn") }), h("p", { cls: "muted share-line", text: t("report_line") }),
      h("label", { cls: "muted", text: t("report_which") }), sel, go1, said
    ]));
  }

  // the words a parent recognises for an item: its question, prompt, card or text (a gap as "…"), else the verb of
  // its kind of question
  function itemWords(it, L) {
    var w = ["question", "prompt", "front", "text", "title"].map(function (k) { return typeof it[k] === "string" ? it[k] : ""; })
      .filter(Boolean)[0] || "";
    if (!w && Array.isArray(it.statements) && typeof it.statements[0] === "string") w = it.statements[0];
    if (!w && Array.isArray(it["true"]) && typeof it["true"][0] === "string") w = it["true"][0];
    w = w.replace(/\{[^{}]*\}/g, "…").replace(/\s+/g, " ").trim();
    if (!w) {
      var spec = SLK.specs && SLK.specs[it.type], verb = spec && isObj(spec.verb) ? spec.verb : null;
      w = verb ? verb[L.lang || "ar"] || verb.ar || "" : "";
    }
    w = SLK.digits.show(w, L.digits);
    return w.length > 70 ? w.slice(0, 69) + "…" : w;
  }

  // the quiet button under an answered item in a session (the stage is redrawn for the next item); what to do next
  // stays written under it (no toast that disappears: F24)
  function reportInPlay(L, ev) {
    var v = $("view-play");
    if (!v || !L || !ev) return;
    var next = v.querySelector(".play-next");
    if (!next || !next.parentNode || v.querySelector(".play-report")) return;
    var b = btn(t("report_btn"), "btn-small btn-quiet play-report", null, null);
    var said = h("p", { cls: "muted report-said", attrs: { role: "status" }, hidden: true });
    b.addEventListener("click", function () { reportMistake(L, ev.item, b, said); });
    next.parentNode.insertBefore(b, next.nextSibling);
    b.parentNode.insertBefore(said, b.nextSibling);
  }

  // ------------------------------------------------------------------ first opening (A4)

  // The three ways in (plan §6, A4): I received a lesson · Find a lesson for my child's class · Make one with my
  // assistant. Each opens its panel under it. Used by the first screen and the Lessons tab.
  function startButtons() {
    var box = h("div", "ways");
    function way(id, label, panel) {
      var b = btn(label, "btn-wide btn-way", null, id);
      b.setAttribute("aria-expanded", "false");
      panel.hidden = true;
      b.addEventListener("click", function () {
        var open = panel.hidden;
        Array.prototype.forEach.call(box.querySelectorAll(".way-panel"), function (p) { p.hidden = true; });
        Array.prototype.forEach.call(box.querySelectorAll(".btn-way"), function (x) { x.setAttribute("aria-expanded", "false"); });
        panel.hidden = !open;
        b.setAttribute("aria-expanded", open ? "true" : "false");
        A.openWay = null;
      });
      // a #make link (the coverage board's "make one") opens its panel, also when the screen is drawn again
      if (A.openWay === id) { panel.hidden = false; b.setAttribute("aria-expanded", "true"); }
      box.appendChild(b);
      box.appendChild(panel);
    }
    way("btn-received", t("way_received"), h("div", "way-panel", [addBox(null)]));
    // Find a lesson for my child's class: goes to "Lessons for my child's class" on the Lessons tab (Stage 5)
    box.appendChild(btn(t("way_find"), "btn-wide btn-way", openCommunity, "btn-find"));
    var copyBtn = btn(t("copy_message"), "btn-primary btn-wide", function () { copy(firstMessage(A.lang, SLK.cards), copyBtn); }, "btn-copy-first");
    var pasteBtn = btn(t("paste_lesson"), "btn-wide", function () { more.hidden = !more.hidden; }, null);
    var more = h("div", { hidden: true }, [addBox(null)]);
    way("btn-make", t("way_make"), h("div", "way-panel", [
      h("ol", "way-steps", [h("li", { text: t("make_1") }), h("li", { text: t("make_2") }), h("li", { text: t("make_3") })]),
      copyBtn, pasteBtn, more
    ]));
    return box;
  }

  RENDER.first = function (v) {
    v.textContent = "";
    var demo = SLK.demoLesson;
    var r = demo ? load(demo) : null;
    v.appendChild(h("section", "hero", [
      h("h1", { cls: "hero-title", text: t("first_title") }),
      h("p", { cls: "hero-line", text: t("first_line") })
    ]));
    var ways = h("section", "card ways-card", [startButtons()]);
    SLK.screens.firstButtons.forEach(function (fn) {
      try {
        var b = fn(SLK.app);
        if (b && b.label) ways.appendChild(btn(b.label, "btn-wide btn-way", b.onClick));
      } catch (e) { /* a broken hook is skipped */ }
    });
    ways.appendChild(btn(t("restore_first"), "btn-quiet btn-wide", pickFile, "btn-restore-first"));
    v.appendChild(ways);
    if (r && r.ok) {
      v.appendChild(h("section", "card demo-card", [
        h("p", { cls: "badge", text: t("demo") }),
        own("h2", "lesson-title", r.lesson.title, r.lesson),
        h("p", { cls: "muted", text: num(t("n_questions", { n: questionCount(r.lesson) })) }),
        btn(t("first_try"), "btn-primary btn-big", function () {
          var res = keepLesson(r, {});
          if (res.ok !== false) startSession({ lesson: r.lesson.id });
        }, "btn-demo")
      ]));
    }
    v.appendChild(savedLine());
  };

  // ------------------------------------------------------------------ "Lesson added" / "Add this lesson?" (A1 hook)

  var KNOWN_REPAIRS = ["digits", "trimmed", "dropped_key", "alias", "auto_id", "id_text", "default", "unwrapped",
    "trailing_commas", "bidi"];

  function renderAdded(info) {
    var v = $("view-added"), r = info.r;
    v.textContent = "";
    var back = btn("✕", "icon-btn close-btn", function () { go(A.st.lessons.list().length ? A.tab : "first"); });
    back.setAttribute("aria-label", t("back"));
    v.appendChild(h("div", "sub-top", [back]));
    if (info.failed) {
      var card = h("section", "card", [h("p", { cls: "error", text: r.lesson ? t("no_items") : t("not_lesson") })]);
      if (r.lesson && (r.errors.length || r.rejected.length)) {
        var c = btn(t("copy_fix"), "btn-small", function () { copy(SLK.lesson.fixRequest(r), c); });
        card.appendChild(c);
      }
      card.appendChild(btn(t("back"), "btn-wide", function () { go(A.st.lessons.list().length ? A.tab : "first"); }));
      v.appendChild(card);
      return;
    }
    var L = r.lesson, n = r.accepted.length, m = r.accepted.length + r.rejected.length;
    var head = info.offer ? t("lesson_offer") : info.res && info.res.added === false ? t("lesson_updated") : t("lesson_added");
    // A1: a lesson from a link or a file asks one question, "Add this lesson?", above the lesson's title
    var box = h("section", "card added-card", [
      info.offer ? h("h1", { cls: "page-title offer-q", text: head }) : h("p", { cls: "badge", text: head }),
      own(info.offer ? "h2" : "h1", "lesson-title", L.title || L.id, L),
      h("p", { cls: "muted", text: num(t("ready", { n: n, m: m })) })
    ]);
    if (r.rejected.length || r.errors.length) {
      var cf = btn(t("copy_fix"), "btn-small", function () { copy(SLK.lesson.fixRequest(r), cf); });
      box.appendChild(h("div", "fix", [h("p", { text: r.rejected.length ? num(t("need_fix", { k: r.rejected.length })) : t("need_fix_lesson") }),
        h("p", { cls: "muted", text: t("fix_line") }), cf]));
    }
    var reps = r.repairs || [];
    if (reps.length) {
      var counts = {}, order = [];
      reps.forEach(function (rep) {
        var key = KNOWN_REPAIRS.indexOf(rep.kind) >= 0 ? rep.kind : "other";
        if (!counts[key]) { counts[key] = 0; order.push(key); }
        counts[key]++;
      });
      box.appendChild(h("details", "more", [
        h("summary", { text: num(t("repaired", { n: reps.length })) }),
        h("ul", null, order.map(function (k) { return h("li", { text: num(t("label_n", { label: t("rep_" + k), n: counts[k] })) }); }))
      ]));
    }
    box.appendChild(btn(t("start"), "btn-primary btn-big", function () {
      if (info.offer) keepLesson(r, info.o || {});
      startSession({ lesson: L.id });
    }, "btn-added-start"));
    // "Add this lesson?": Start adds it and plays; "Add it and start later" adds it (a parent picking this week's
    // lessons in the evening); ✕ leaves without adding (F1)
    box.appendChild(btn(info.offer ? t("later_add") : t("later"), "btn-wide", function () {
      if (info.offer) { keepLesson(r, info.o || {}); go("lessons"); toast(t("added_later")); return; }
      go("home");
    }, "btn-added-later"));
    v.appendChild(box);
  }

  // ------------------------------------------------------------------ the child question (A2)

  function needChild(then) {
    if (A.g) return then();
    var v = $("view-ask");
    v.textContent = "";
    function pick(g) {
      A.st.settings.set({ child: { gender: g } });
      readSettings();
      then();
    }
    v.appendChild(h("section", "ask", [
      h("h1", { cls: "ask-title", text: t("ask_title") }),
      h("p", { cls: "muted", text: t("ask_line") }),
      h("div", "ask-row", [
        btn(t("girl"), "btn-big btn-choice", function () { pick("f"); }, "btn-girl"),
        btn(t("boy"), "btn-big btn-choice", function () { pick("m"); }, "btn-boy")
      ])
    ]));
    show("ask");
  }

  // ------------------------------------------------------------------ sessions (B1–B8)

  function names(fn) {
    return Object.keys(SLK.components || {}).filter(function (k) { return fn(SLK.components[k]); });
  }
  function playable() { return names(function (c) { return c && c.play && typeof c.play.mount === "function"; }); }
  function printable() { return names(function (c) { return c && c.paper && typeof c.paper.render === "function"; }); }

  function plan(at, o) {
    o = o || {};
    var ms = at === undefined ? now() : at;
    return SLK.scheduler.session(A.st.state(), ms, { tzOffsetMinutes: tzAt(ms), components: playable(),
      lesson: o.lesson, extra: o.extra, seed: o.seed });
  }

  function startSession(o) {
    o = o || {};
    needChild(function () {
      var ms = now(), cur = A.st.session.current(ms);
      // Start on one lesson resumes the unfinished session only when it is that lesson's; another lesson's session
      // is set aside (its remaining items go back to the pool, nothing is recorded as wrong)
      if (cur && (!o.lesson || sessionLesson(cur) === o.lesson)) { playCurrent(); return; }
      var p = plan(ms, o);
      if (!p.items.length && !o.extra) {
        var day = SLK.scheduler.dayText(SLK.scheduler.localDay(ms, tzAt(ms)));
        p = plan(ms, { lesson: o.lesson, extra: true, seed: day + "+" + A.st.stats().finished });
      }
      if (!p.items.length) { toast(t("nothing_today")); go("home"); return; }
      if (o.lesson) p.lesson = o.lesson;
      A.st.session.start(p, ms);
      playCurrent();
    });
  }

  function sessionLesson(s) {
    if (typeof s.lesson === "string") return s.lesson;
    var one = null;
    for (var i = 0; i < s.items.length; i++) {
      var l = s.items[i] && s.items[i].lesson;
      if (one === null) one = l; else if (l !== one) return null;
    }
    return one;
  }

  function destroyRun() {
    if (A.run) { try { A.run.destroy(); } catch (e) { /* ignore */ } }
    A.run = null;
  }

  function placeholder(row) {
    return { id: row.item + "#" + row.seed, item: row.item, type: "\u0000gone", skill: row.skill };
  }

  function playCurrent() {
    var s = A.st.session.current(now());
    if (!s || !s.items.length) { go("home"); return; }
    var lessons = Object.create(null);
    s.items.forEach(function (row) { if (!(row.lesson in lessons)) lessons[row.lesson] = A.st.lessons.get(row.lesson); });
    var evs = A.st.events.list(); // the same history for every item: the play and the sheet draw the same stage
    var variants = s.items.map(function (row) { return variantFor(lessons[row.lesson], row, evs) || placeholder(row); });
    var firstL = null;
    s.items.forEach(function (row) { if (!firstL && lessons[row.lesson]) firstL = lessons[row.lesson]; });
    firstL = firstL || { id: s.items[0].lesson, lang: A.lang };
    destroyRun();
    show("play");
    A.unsaved = 0;
    // the session as played on this screen: the end screen counts from it, also when midnight passed meanwhile and
    // the store dropped the session (B3: the answers are saved as events all the same)
    A.live = { items: s.items, done: s.done.map(function (d) { return d ? { events: (d.events || []).slice(), skipped: d.skipped } : null; }) };
    // the first check of a lesson is its diagnostic test: one line before item 1, and its own end (Stage 9)
    A.live.diag = s.items.every(function (row) { return row && row.purpose === "first"; });
    A.run = SLK.play.run($("view-play"), {
      intro: A.live.diag && !s.done.some(Boolean) ? t("diag_intro") : null,
      lesson: firstL,
      lessonOf: function (k) { return lessons[s.items[k].lesson] || firstL; },
      assetUrlFor: assetUrlFor,
      variants: variants, g: A.g,
      start: s.pos, done: s.done.map(Boolean),
      readAloud: function (k) { return !!s.items[k].read_aloud; },
      onRecord: function (k, ev) {
        var d = A.live.done[k] || (A.live.done[k] = { events: [] });
        d.events.push(ev.id);
        // the answer is saved as an event first; "no_such_item" only means midnight passed and the session was
        // dropped (B3), which loses nothing
        var r = A.st.session.record(k, [ev], now());
        if (!r.ok && r.error !== "no_such_item") A.unsaved++;
        mirror();
        if (!A.keepAsked) keepStorage(false);
        try { reportInPlay(lessons[s.items[k].lesson], ev); } catch (e) { /* the quiet Report a mistake button is optional */ }
      },
      onSkip: function (k, why) { A.live.done[k] = { events: [], skipped: true }; A.st.session.skip(k, why, now()); },
      onExit: function () { destroyRun(); go("home"); },
      renderEnd: renderEnd
    });
  }

  function renderEnd(stage) {
    var sum = summary(A.live, A.st.events.list());
    A.st.session.finish();
    var ms = now(), tz = tzAt(ms);
    // a short session (a first check of a small lesson) leaves room in today's ten minutes: offer the rest now
    var more = answeredToday(A.st.events.list(), ms, tz) < SESSION_SIZE && plan(ms).items.length > 0;
    var help = num(t("alone_help", { a: sum.alone, h: sum.help })) + (sum.aloud ? " · " + num(t("aloud_n", { n: sum.aloud })) : "");
    // the diagnostic test: no score (it only looks at what is known); Home first, where the parent sends the results
    var box = A.live && A.live.diag ? h("div", "play-end play-end-diag", [
      h("h2", { text: t("diag_end_title") }),
      h("p", { cls: "end-line", text: t("diag_end_line") }),
      A.unsaved ? h("p", { cls: "end-warn", text: num(t("not_saved", { n: A.unsaved })) }) : null,
      h("div", "end-actions", [btn(t("end_home"), "btn-primary btn-big", function () { destroyRun(); go("home"); }, "btn-end-home")].concat(
        more ? [btn(t("keep_going"), "btn-wide", function () { destroyRun(); startSession({}); }, "btn-end-more")] : []))
    ]) : h("div", "play-end", [
      h("h2", { text: t("end_well") }),
      h("p", { cls: "end-line", text: num(t("done_line", { n: sum.right, m: sum.total })) }),
      h("p", { cls: "end-help", text: help }),
      h("p", { cls: "end-next", text: more ? t("more_ready") : t("next_tomorrow") }),
      A.unsaved ? h("p", { cls: "end-warn", text: num(t("not_saved", { n: A.unsaved })) }) : null,
      h("div", "end-actions", more ? [
        btn(t("keep_going"), "btn-primary btn-big", function () { destroyRun(); startSession({}); }, "btn-end-more"),
        btn(t("end_home"), "btn-wide", function () { destroyRun(); go("home"); }, "btn-end-home")
      ] : [btn(t("end_home"), "btn-primary btn-big", function () { destroyRun(); go("home"); }, "btn-end-home")])
    ]);
    box.setAttribute("dir", A.lang === "ar" ? "rtl" : "ltr");
    box.setAttribute("lang", A.lang);
    stage.appendChild(box);
  }

  // ------------------------------------------------------------------ Home (B2, B4, C1)

  RENDER.home = function (v) {
    v.textContent = "";
    if (!A.st.lessons.list().length) { RENDER.first($("view-first")); show("first"); return; }
    var ms = now(), tz = tzAt(ms);
    var cur = A.st.session.current(ms);
    if (cur && !cur.done.some(function (d) { return !d; })) { A.st.session.finish(); cur = null; }
    var rolled = A.st.session.rolledOver();
    var p = plan(ms);
    var events = A.st.events.list(), asks = asksNow(ms);
    if (SLK.photoUi) SLK.photoUi.sweep(ms); // photos whose marks came back 7 days ago are deleted
    var model = home({
      session: cur, left: cur ? A.st.session.left(ms) : 0, plan: p, doneToday: doneToday(events, ms, tz, SESSION_SIZE),
      waiting: A.st.sheets.waiting(), rolled: rolled,
      fixes: A.st.requests.list().filter(function (q) { return q && q.kind === "fix"; }),
      awaiting: !!sentGet(), asks: asks, backupDue: A.st.backup.due(ms)
    });
    var M = model.main, today = SLK.scheduler.localDay(ms, tz);
    var main = h("section", { cls: "card today today-" + M.kind, id: "today" });
    if (M.kind === "continue") {
      main.appendChild(h("h1", { cls: "today-title", text: t("today_title") }));
      main.appendChild(btn(num(t("continue_n", { n: M.left })), "btn-primary btn-hero", function () { needChild(playCurrent); }, "btn-start"));
    } else if (M.kind === "start") {
      // the first session of a lesson is its diagnostic test (Stage 9): its own title and button
      var diag = M.why === "why_first";
      main.appendChild(h("h1", { cls: "today-title", text: t(diag ? "diag_title" : M.title) }));
      main.appendChild(h("p", { cls: "today-why", text: t(M.why) }));
      main.appendChild(btn(t(diag ? "start_diag" : "start"), "btn-primary btn-hero", function () { startSession({}); }, "btn-start"));
      main.appendChild(h("p", { cls: "muted today-min", text: num(t("about_min", { t: SLK.i18n.minutes(M.minutes, A.lang) })) }));
    } else if (M.kind === "done") {
      main.appendChild(h("h1", { cls: "today-title", text: t("done_today") }));
      main.appendChild(h("p", { cls: "today-why", text: t("next_tomorrow") }));
      main.appendChild(btn(t("more"), "btn-wide", function () {
        startSession({ extra: true, seed: SLK.scheduler.dayText(today) + "+" + A.st.stats().finished });
      }, "btn-more"));
    } else {
      main.appendChild(h("h1", { cls: "today-title", text: t("nothing_today") }));
      // C5: the skills of a photographed sheet wait for the assistant's marks (the reason, not a silent "nothing")
      if (M.held) main.appendChild(h("p", { cls: "today-why", id: "today-held", text: t("ph_held_why") }));
      if (M.next) {
        var d = Math.floor(SLK.evidence.parseTime(M.next) / DAY);
        main.appendChild(h("p", { cls: "today-why", text: t("next_check", { d: dayWords(d, today, A.lang, t) }) }));
      }
      main.appendChild(btn(t("more"), "btn-wide", function () { startSession({ extra: true }); }, "btn-more"));
    }
    if (model.rolled) main.appendChild(h("p", { cls: "muted rolled", text: t("rolled") }));
    v.appendChild(main);

    model.cards.forEach(function (c) {
      if (c.kind === "sheet") {
        var L = c.lesson ? A.st.lessons.get(c.lesson) : null;
        var day = U.localDayOf(c.created, tz);
        v.appendChild(h("section", { cls: "card home-card card-sheet", attrs: { "data-sheet": c.id } }, [
          h("h2", { cls: "card-title", text: t("card_sheet") }),
          L ? own("p", "card-line", L.title || L.id, L) : null,
          day !== null ? h("p", { cls: "muted", text: day === today ? t("card_sheet_today") : t("card_sheet_line", { d: dayWords(day, today, A.lang, t) }) }) : null,
          btn(t("mark_it"), "btn-primary", function () { openMark(c.id); })
        ]));
      } else if (c.kind === "fix") {
        // a repair request: for a lesson (items set aside), or for part of a reply (lesson null, no title: marks
        // refused, or the reply was cut off)
        var cb = btn(t("copy_fix"), "btn-small", function () { copy(c.text, cb); waitForAnswer(); }, "btn-copy-fix-card");
        var ofReply = !c.lesson;
        v.appendChild(h("section", { cls: "card home-card card-fix", attrs: { "data-fix": c.id } }, [
          ofReply || !c.title ? h("h2", { cls: "card-title", text: ofReply ? t("need_fix_reply") : t("need_fix_lesson") }) :
            own("h2", "card-title", c.title, null),
          ofReply ? null : h("p", { text: num(c.k ? t("need_fix", { k: c.k }) : t("need_fix_lesson")) }),
          h("p", { cls: "muted", text: ofReply ? t("fix_reply_line") : t("fix_line") }),
          h("div", "row", [cb, btn(t("hide"), "btn-small", function () { A.st.requests.remove(c.id); go("home"); })])
        ]));
      } else if (c.kind === "paste") {
        // D2: after sending, one large button until a reply is applied. Sent to the laptop: its words, and
        // "Get the answer from the laptop" first (asked again on its own); else the chat's words and Paste the answer
        var viaLan = !!(sentGet() && sentGet().lan && lanOn());
        if (viaLan && !A.lanTimer && (A.lanTries || 0) < 30) lanWait(10000);
        v.appendChild(h("section", { cls: "card home-card card-paste" + (viaLan ? " card-paste-lan" : ""), id: "card-paste" }, [
          h("h2", { cls: "card-title", text: t("paste_title") }),
          h("p", { cls: "muted", text: viaLan ? SLK.lanUi.t("lan_wait_line") : t("paste_line") }),
          !viaLan && SLK.photoUi && sentGet() && SLK.photoUi.attachLine(sentGet().id) ?
            h("p", { cls: "ph-attach", text: SLK.photoUi.attachLine(sentGet().id) }) : null,
          lanGetBox(viaLan),
          btn(t("paste_answer"), viaLan ? "btn-wide" : "btn-primary btn-hero", pasteAnswer, "btn-paste-answer"),
          h("div", "row", [
            btn(t("copy_again"), "btn-small", sendNow, "btn-send-again"),
            btn(t("send_file"), "btn-small", sendFile, "btn-send-file"),
            btn(t("hide"), "btn-small btn-quiet", function () { sentSet(null); go("home"); }, "btn-paste-hide")
          ])
        ]));
      } else if (c.kind === "send") {
        // D1: only when something can be asked
        var lines = askLines(asks.filter(function (q) { return q.kind !== "fix"; }), A.st.lessons.all()).slice(0, 4);
        var ul = h("ul", "ask-list");
        lines.forEach(function (x) {
          var L = x.lesson ? A.st.lessons.get(x.lesson) : null;
          // the skill name keeps its own direction inside a French or English line (FSI … PDI)
          ul.appendChild(h("li", { text: SLK.digits.show(t(x.key, { s: "\u2068" + x.name + "\u2069" }), L && L.digits), attrs: { dir: "auto" } }));
        });
        // connected to the laptop: that is the one big button; the chat route stays below with its own hint
        var lanBtn = lanSendBtn();
        v.appendChild(h("section", { cls: "card home-card card-send", id: "card-send" }, [
          h("h2", { cls: "card-title", text: t("send_title") }),
          lines.length ? ul : null,
          lanBtn,
          lanBtn ? h("p", { cls: "hint", text: SLK.lanUi.t("send_lan_how") }) : null,
          btn(t("send_btn"), lanBtn ? "btn-wide" : "btn-primary btn-wide", sendNow, "btn-send"),
          h("p", { cls: "hint", text: t("send_how") }),
          btn(t("send_file"), "btn-small btn-quiet", sendFile, "btn-send-file")
        ]));
      } else if (c.kind === "backup") {
        // E2: no backup for 14 days; one tap makes the file
        v.appendChild(h("section", { cls: "card home-card card-backup", id: "card-backup" }, [
          h("h2", { cls: "card-title", text: t("backup_title") }),
          h("p", { text: t("backup_line") }),
          btn(t("backup_btn"), "btn-primary", saveBackup, "btn-backup")
        ]));
      }
    });
    if (SLK.photoUi && SLK.photoUi.homeCards) {
      try { SLK.photoUi.homeCards(asks, ms).forEach(function (n) { v.appendChild(n); }); } catch (e) { /* a broken card is skipped */ }
    }
    SLK.screens.cards.forEach(function (fn) {
      try {
        var c = fn(SLK.app);
        // Stage 9: a card the hook built itself; top: above the main card
        if (c && c.node && c.node.nodeType === 1) {
          if (c.top && main.parentNode === v) v.insertBefore(c.node, main); else v.appendChild(c.node);
          return;
        }
        if (!c || !c.title) return;
        // c.hide (a word) + c.onHide: a quiet button that takes the card away
        v.appendChild(h("section", { cls: "card home-card", id: c.id || null }, [
          h("h2", { cls: "card-title", text: c.title }),
          c.text ? h("p", { text: c.text }) : null,
          h("div", "row", [
            c.action ? btn(c.action, c.primary ? "btn-primary" : "", c.onClick) : null,
            c.hide ? btn(c.hide, "btn-small btn-quiet", function () { try { c.onHide(); } catch (e) { /* ignore */ } go("home"); }) : null
          ])
        ]));
      } catch (e) { /* a broken hook is skipped */ }
    });
    v.appendChild(savedLine());
  };

  // ------------------------------------------------------------------ Lessons

  RENDER.lessons = function (v) {
    v.textContent = "";
    v.appendChild(h("h1", { cls: "page-title", text: t("lessons_title") }));
    var list = A.st.lessons.list();
    list.forEach(function (x) {
      var L = A.st.lessons.get(x.id);
      if (!L) return;
      var demo = SLK.demoLesson && x.id === SLK.demoLesson.id;
      var card = h("section", { cls: "card lesson-row", attrs: { "data-lesson": x.id } });
      var area = h("div", "lesson-more");
      function reset() { area.textContent = ""; }
      if (demo) card.appendChild(h("span", { cls: "badge", text: t("demo") }));
      card.appendChild(own("h2", "lesson-title", L.title || L.id, L));
      card.appendChild(h("p", { cls: "muted", text: num(t("n_questions", { n: questionCount(L) })) }));
      card.appendChild(h("div", "row", [
        btn(t("start"), "btn-primary", function () { startSession({ lesson: x.id }); }),
        btn(t("print"), "btn-print", function () {
          reset();
          area.appendChild(h("div", "choose", [
            h("h3", { text: t("sheet_q") }),
            h("button", { cls: "choice-btn", attrs: { "data-recipe": "check" }, on: { click: function () { openSheet(x.id, "check"); } } }, [
              h("strong", { text: t("sheet_check") }), h("span", { text: t("sheet_check_line") })]),
            h("button", { cls: "choice-btn", attrs: { "data-recipe": "review" }, on: { click: function () { openSheet(x.id, "review"); } } }, [
              h("strong", { text: t("sheet_review") }), h("span", { text: t("sheet_review_line") })]),
            btn(t("cancel"), "btn-small", reset)
          ]));
        }),
        btn(t("share"), "btn-share", function () { reset(); shareLesson(L, area); }),
        // the lesson details (Stage 5): version, Offer this lesson to other families, Report a mistake
        btn(t("lesson_more"), "btn-quiet btn-lesson-more", function () {
          reset();
          if (L.version) area.appendChild(h("p", { cls: "muted", text: num(t("lesson_version", { v: "⁦" + L.version + "⁩" })) }));
          if (!demo) offerBox(L, area);
          reportBox(L, area);
        }),
        btn(t("remove"), "btn-quiet", function () {
          reset();
          area.appendChild(h("div", "confirm", [
            h("p", { text: t("remove_q") }),
            h("div", "row", [
              btn(t("remove"), "btn-danger", function () { A.st.lessons.remove(x.id); go(A.st.lessons.list().length ? "lessons" : "first"); }),
              btn(t("cancel"), "", reset)
            ])
          ]));
        })
      ]));
      var more = hookButtons(L);
      if (more.length) card.appendChild(h("div", "row", more));
      card.appendChild(area);
      v.appendChild(card);
    });
    v.appendChild(communityBox()); // Lessons for my child's class: installed lessons first, this list after (§15.2)
    v.appendChild(h("section", "card ways-card", [h("h2", { cls: "sec-title", text: t("add_lesson") }), startButtons()]));
    v.appendChild(savedLine());
  };

  // ------------------------------------------------------------------ Progress (plain words, no percentages)

  RENDER.progress = function (v) {
    v.textContent = "";
    v.appendChild(h("h1", { cls: "page-title", text: t("progress_title") }));
    var ms = now(), tz = tzAt(ms), today = SLK.scheduler.localDay(ms, tz);
    var events = A.st.events.list();
    var model = progress(A.st.lessons.all(), events, ms, A.st.settings.get().child.exam_date);
    // C5 / F16: a skill of a photographed sheet waits for the assistant's marks: said so on its row
    var held = Object.create(null);
    asksNow(ms).forEach(function (q) {
      if (isObj(q) && q.kind === "read" && Array.isArray(q.key)) q.key.forEach(function (r) { if (isObj(r) && r.skill) held[(q.lesson || "") + "\u0000" + r.skill] = true; });
    });
    if (Object.keys(held).length) model.forEach(function (x) { if (Object.keys(held).some(function (k) { return k.indexOf(x.id + "\u0000") === 0; })) x.played = true; });
    if (!model.some(function (x) { return x.played; })) {
      v.appendChild(h("section", "card empty", [h("p", { text: t("progress_empty") })]));
      return;
    }
    model.forEach(function (x) {
      var L = A.st.lessons.get(x.id);
      var ul = h("ul", "pg-list");
      x.skills.forEach(function (s) {
        var next = s.next_due ? Math.floor(SLK.evidence.parseTime(s.next_due) / DAY) : null;
        ul.appendChild(h("li", { cls: "pg-row", attrs: { "data-skill": s.id, "data-state": s.key } }, [
          h("span", { cls: "pg-dot pg-" + s.dot, attrs: { "aria-hidden": "true" } }),
          h("div", "pg-text", [
            own("p", "pg-name", s.name, L),
            h("p", { cls: "pg-state", text: t(s.key) }),
            held[x.id + "\u0000" + s.id] ? h("p", { cls: "pg-small pg-held", text: t("ph_waiting") }) : null,
            s.alone + s.help + s.aloud ? h("p", { cls: "pg-small", text: num(t("alone_help", { a: s.alone, h: s.help })) +
              (s.aloud ? " · " + num(t("aloud_n", { n: s.aloud })) : "") }) : null,
            s.key === "st_concept" && s.pages ? h("p", { cls: "pg-small pg-pages", text: num(t("book_pages", { p: "\u2066" + s.pages + "\u2069" })) }) : null,
            next !== null ? h("p", { cls: "pg-small", text: t("next_check", { d: dayWords(Math.max(next, today), today, A.lang, t) }) }) : null
          ])
        ]));
      });
      v.appendChild(h("section", "card", [own("h2", "lesson-title", x.title, L), ul]));
    });
    var ln = lastNote();
    if (ln) {
      var d = SLK.scheduler.localDay(ln.ms, tz);
      var lnMain = typeof ln.note === "string" && U.noteForParent(ln.note, A.lang, false) ? ln.note : null;
      var box = noteBox(lnMain, (ln.notes || []).filter(function (n) { return U.noteForParent(n, A.lang, !!lnMain); }), t("last_note"),
        h("p", { cls: "muted", text: t("last_note_day", { d: dayWords(d, today, A.lang, t) }) }));
      if (box) v.appendChild(h("section", { cls: "card last-note", id: "last-note" }, [box]));
    }
  };

  // ------------------------------------------------------------------ Settings (E1)

  function keepStorage(force) {
    var sm = root.navigator && root.navigator.storage;
    if (!sm || typeof sm.persist !== "function") { A.keep = "none"; return Promise.resolve("none"); }
    var was = typeof sm.persisted === "function" ? sm.persisted() : Promise.resolve(false);
    return Promise.resolve(was).then(function (yes) {
      if (yes) return "yes";
      if (!force && !A.st.events.list().length) return "no"; // asked once there is a history to keep (E1)
      A.keepAsked = true;
      return sm.persist().then(function (g) { return g ? "yes" : "no"; });
    }).catch(function () { return "no"; }).then(function (s) {
      A.keep = s;
      // the Voice page drawn in the settings view (#voice, or its row) stays: it is not the settings list
      if (A.view === "settings" && !(SLK.voiceUi && SLK.voiceUi.showing && SLK.voiceUi.showing())) RENDER.settings($("view-settings"));
      return s;
    });
  }

  function seg(items, current, onPick) {
    return h("div", "seg", items.map(function (it) {
      return h("button", { cls: "seg-btn", text: it[1], attrs: { "aria-pressed": it[0] === current ? "true" : "false", "data-value": it[0] },
        on: { click: function () { onPick(it[0]); } } });
    }));
  }

  RENDER.settings = function (v) {
    v.textContent = "";
    var s = A.st.settings.get().child;
    function saved() { readSettings(); applyLang(); RENDER.settings(v); toast(t("saved_tick")); }
    var back = btn("✕", "icon-btn close-btn", function () { go(A.tab || "home"); });
    back.setAttribute("aria-label", t("back"));
    v.appendChild(h("div", "sub-top", [h("h1", { cls: "page-title", text: t("settings") }), back]));
    v.appendChild(h("section", "card set", [
      h("h2", { cls: "sec-title", text: t("child_label") }),
      seg([["f", t("girl")], ["m", t("boy")]], s.gender, function (g) { A.st.settings.set({ child: { gender: g } }); saved(); })
    ]));
    v.appendChild(h("section", "card set", [
      h("h2", { cls: "sec-title", text: t("lang_label") }),
      seg([["ar", "العربية"], ["fr", "Français"], ["en", "English"]], A.lang, function (l) { A.st.settings.set({ child: { lang: l } }); saved(); })
    ]));
    var date = h("input", { cls: "date", id: "exam-date", attrs: { type: "date", "aria-label": t("exam_label"), dir: "ltr" } });
    date.value = s.exam_date || "";
    date.addEventListener("change", function () {
      var r = A.st.settings.set({ child: { exam_date: date.value || null } });
      if (r.ok) saved();
    });
    v.appendChild(h("section", "card set", [
      h("label", { cls: "sec-title", text: t("exam_label"), attrs: { "for": "exam-date" } }),
      h("div", "row", [date, s.exam_date ? btn(t("clear"), "btn-small", function () { A.st.settings.set({ child: { exam_date: null } }); saved(); }) : null])
    ]));
    // the app's own sounds (app/ui/sounds.js): on by default, one switch
    if (SLK.sounds) v.appendChild(h("section", { cls: "card set", id: "set-sounds" }, [
      h("h2", { cls: "sec-title", text: t("sounds_title") }),
      h("p", { cls: "muted", text: t("sounds_line") }),
      seg([["on", t("sounds_on")], ["off", t("sounds_off")]], SLK.sounds.on() ? "on" : "off", function (k) {
        SLK.sounds.set(k === "on");
        if (k === "on") SLK.sounds.play("right");
        RENDER.settings(v);
        toast(t("saved_tick"));
      })
    ]));
    // Stage 9: rows added by later files (app/ui/loop.js: films made for the child after marking)
    (SLK.screens.settings || []).forEach(function (fn) {
      try { var n = fn(SLK.app); if (n && n.nodeType === 1) v.appendChild(n); } catch (e) { /* a broken hook is skipped */ }
    });
    // Settings → Voice (4c): one row; its page is drawn by app/ui/voice.js into this view
    if (SLK.voiceUi) v.appendChild(SLK.voiceUi.row(v, function () { RENDER.settings(v); }));
    v.appendChild(h("section", { cls: "card set", id: "set-assistant" }, [
      h("h2", { cls: "sec-title", text: t("assistant_title") }),
      h("p", { cls: "muted", text: t("assistant_line") }),
      h("div", "set-row", [btn(t("send_btn"), "btn-wide", sendNow, "btn-set-send"), btn(t("paste_answer"), "btn-wide", pasteAnswer, "btn-set-paste")])
    ]));
    // Settings → Connect to the laptop (phase 6): its page is drawn by app/ui/lan.js into this view
    if (SLK.lanUi) v.appendChild(SLK.lanUi.row(v, function () { RENDER.settings(v); }));
    var last = A.st.backup.last(), ms = now(), tz = tzAt(ms), lastDay = last ? U.localDayOf(last, tz) : null;
    v.appendChild(h("section", { cls: "card set", id: "set-backup" }, [
      h("h2", { cls: "sec-title", text: t("backup_title") }),
      h("p", { cls: "muted", id: "backup-last", text: lastDay !== null ?
        t("backup_last", { d: dayWords(lastDay, SLK.scheduler.localDay(ms, tz), A.lang, t) }) : t("backup_never") }),
      h("div", "set-row", [btn(t("backup_btn"), "btn-wide", saveBackup, "btn-set-backup"), btn(t("restore_btn"), "btn-wide", pickFile, "btn-set-restore")])
    ]));
    var keepKey = A.keep === "yes" ? "keep_yes" : A.keep === "none" ? "keep_none" : "keep_no";
    v.appendChild(h("section", "card set", [
      h("h2", { cls: "sec-title", text: t("keep_title") }),
      h("p", { cls: "keep-state", text: t(keepKey), attrs: { "data-keep": A.keep || "unknown" } }),
      A.keep !== "yes" && A.keep !== "none" ? btn(t("keep_ask"), "btn-small", function () { keepStorage(true); }) : null
    ]));
    v.appendChild(h("section", "card set", [
      h("h2", { cls: "sec-title", text: t("about") }),
      h("p", { text: t("app_name") + " · " + num(t("version", { v: SLK.version || "" })) }),
      savedLine()
    ]));
  };

  // ------------------------------------------------------------------ paper: print a sheet and remember it (C1)

  // o (optional, Stage 8 "Download as PDF", app/ui/summary.js): {seed: a fresh seed for the sheet, before(el, built,
  // lesson) -> Promise: pages added in front once the sheet is laid out (the summary), job: the print job's name}
  function openSheet(lessonId, recipe, o) {
    o = o || {};
    var ms = now();
    var L = A.st.lessons.get(lessonId);
    if (!L) return;
    var p = SLK.scheduler.sheet(A.st.state(), ms, { recipe: recipe, lesson: lessonId, tzOffsetMinutes: tzAt(ms), components: printable(),
      seed: typeof o.seed === "string" && o.seed ? o.seed : undefined });
    var rows = [], variants = [], evs = A.st.events.list(), left = [];
    p.items.forEach(function (row) {
      var v = variantFor(L, row, evs);
      // an item that cannot be printed here (a label picture not on this device) stays off the sheet and its record
      var miss = v && SLK.paper.unprintable(v, { assetUrl: assetUrlFor(L), lesson: L });
      if (miss) { left.push(miss); return; }
      if (v) { rows.push(row); variants.push(v); }
    });
    if (!variants.length) { toast(t("sheet_empty")); return; }
    var add = A.st.sheets.add(SLK.paper.record(rows, variants, { recipe: p.recipe, lesson: lessonId }), ms);
    var code = lessonId + " · " + (add.sheet ? add.sheet.id : p.seed);
    A.built = SLK.paper.build(L, variants, { code: code, g: A.g, assetUrl: assetUrlFor(L), recipe: p.recipe });
    A.printJob = typeof o.job === "string" && o.job ? o.job : null;
    show("paper");
    return SLK.paper.layout($("paper-pages"), A.built).then(function (pages) {
      if (typeof o.before !== "function") return pages;
      return Promise.resolve().then(function () { return o.before($("paper-pages"), A.built, L); })
        .then(function (n) { return typeof n === "number" ? n : pages; }, function () { return pages; });
    }).then(function (pages) {
      var warn = $("paper-problems");
      var n = A.built.problems.length + left.length;
      warn.textContent = n ? num(t("paper_problems", { n: n })) + (left.length ? " — " + left.join(" · ") : "") : "";
      warn.hidden = !n;
      setTimeout(printNow, 60);
      return pages;
    });
  }

  // every print goes through SLK.native.print (Stage 8): window.print() does nothing in the Android app's WebView
  function printNow() {
    try {
      if (SLK.native && typeof SLK.native.print === "function") SLK.native.print(A.view === "paper" ? A.printJob : null);
      else if (typeof root.print === "function") root.print();
    } catch (e) { /* ignore */ }
  }

  // ------------------------------------------------------------------ the marking card (C1–C3)

  function openMark(id) {
    A.markId = id;
    var v = $("view-mark");
    try { renderMark(v, id); } catch (e) { oops(v, "home", e); }
    show("mark");
    var target = v.querySelector(".mk-next");
    if (target && target.scrollIntoView) { try { target.scrollIntoView({ block: "center" }); } catch (e) { /* ignore */ } }
  }

  function renderMark(v, id) {
    v.textContent = "";
    var sheet = A.st.sheets.get(id);
    if (!sheet) { go("home"); return; }
    var lessons = Object.create(null);
    function lessonOf(lid) { if (!(lid in lessons)) lessons[lid] = lid ? A.st.lessons.get(lid) : null; return lessons[lid]; }
    var L0 = lessonOf(sheet.lesson);
    var ms = now(), tz = tzAt(ms), today = SLK.scheduler.localDay(ms, tz), day = U.localDayOf(sheet.created, tz);
    // C4: a photo that looks bad is offered for a retake before leaving (app/ui/photos.js)
    var back = btn("✕", "icon-btn close-btn", function () {
      if (!(SLK.photoUi && SLK.photoUi.blockLeave(id, function () { go("home"); }))) go("home");
    });
    back.setAttribute("aria-label", t("back"));
    v.appendChild(h("div", "sub-top", [h("h1", { cls: "page-title", text: t("mark_title") }), back]));
    v.appendChild(h("section", "card mk-head", [
      L0 ? own("p", "lesson-title", L0.title || L0.id, L0) : null,
      day !== null ? h("p", { cls: "muted", text: t("card_sheet_line", { d: dayWords(day, today, A.lang, t) }) }) : null,
      h("p", { cls: "mk-how", text: t("mark_how") }),
      // or photos for the assistant to mark (C4, C5): app/ui/photos.js draws the panel
      // a second tap goes back to tapping; while photos are in use the rows and "The rest are right" step aside
      SLK.photoUi ? btn(t("ph_add"), "btn-wide", function () {
        var on = phHost.hidden;
        phHost.hidden = !on;
        v.classList.toggle("mk-photos", on);
        if (!on) return;
        SLK.photoUi.panel(phHost, id);
        if (phHost.scrollIntoView) { try { phHost.scrollIntoView({ block: "start" }); } catch (e) { /* ignore */ } }
      }, "btn-ph-add") : null
    ]));
    var phHost = h("div", { cls: "ph-host", hidden: true });
    v.appendChild(phHost);
    var draft = !!SLK.photoUi && Array.isArray(sheet.photos) && sheet.photos.length > 0;
    v.classList.toggle("mk-photos", draft);
    if (draft) { phHost.hidden = false; SLK.photoUi.panel(phHost, id); }
    var ol = h("ol", { cls: "mk-list", attrs: { "data-sheet": id } });
    var marks = sheet.marks.slice();
    var at = resumeAt(marks), anyMark = marks.some(Boolean);
    sheet.items.forEach(function (it, k) {
      if (!isObj(it)) it = {};
      var L = lessonOf(it.lesson || sheet.lesson) || L0 || {};
      var ref = splitRef(it.item);
      var vnt = variantFor(L, ref);
      var max = typeof it.max === "number" && it.max > 0 ? it.max : 1;
      var keyBox = h("div", { cls: "mk-key", attrs: { dir: L.dir || "auto", lang: L.lang || A.lang } });
      var comp = vnt && SLK.components[vnt.type];
      try {
        var ctx = SLK.kit.ctx({ lang: L.lang, dir: L.dir, digits: L.digits, g: A.g, number: typeof it.n === "number" ? it.n : k + 1 });
        keyBox.innerHTML = comp && comp.paper && typeof comp.paper.key === "function" ? comp.paper.key(vnt, ctx) : "—";
      } catch (e) { keyBox.textContent = "—"; }
      var res = h("button", { cls: "mk-res" });
      var chipR = h("button", { cls: "chip chip-read", text: t("chip_read"), attrs: { "data-support": "read_aloud", title: t("tick_read") } });
      var chipO = h("button", { cls: "chip chip-oral", text: t("chip_oral"), attrs: { "data-support": "oral_only", title: t("tick_oral") } });
      // the result button has a fixed place (its own column, as wide as its longest word): a parent tapping the
      // same spot again always hits it, in every language
      var li = h("li", { cls: "mk-row" + (anyMark && k === at ? " mk-next" : ""), attrs: { "data-k": String(k) } }, [
        h("div", "mk-top", [h("span", { cls: "p-num mk-num", text: num(typeof it.n === "number" ? it.n : k + 1) }), keyBox]),
        h("div", "mk-bar", [h("div", "mk-chips", [chipR, chipO]), res])
      ]);
      function paint() {
        var r = resultOf(marks[k]), sp = supportOf(marks[k]);
        li.setAttribute("data-result", r);
        res.textContent = r === "wrong" ? "✗ " + t("mark_wrong") : r === "half" ? "½ " + t("mark_half") : "✓ " + t("mark_right");
        res.className = "mk-res mk-" + r;
        chipR.setAttribute("aria-pressed", sp === "read_aloud" ? "true" : "false");
        chipO.setAttribute("aria-pressed", sp === "oral_only" ? "true" : "false");
      }
      function set(result, support) {
        marks[k] = makeMark(result, support, max);
        A.st.sheets.mark(id, k, marks[k]); // saved at every tap (C3)
        Array.prototype.forEach.call(ol.querySelectorAll(".mk-next"), function (n) { n.classList.remove("mk-next"); });
        paint();
      }
      res.addEventListener("click", function () { set(nextResult(resultOf(marks[k])), supportOf(marks[k])); });
      chipR.addEventListener("click", function () { set(resultOf(marks[k]), supportOf(marks[k]) === "read_aloud" ? "none" : "read_aloud"); });
      chipO.addEventListener("click", function () { set(resultOf(marks[k]), supportOf(marks[k]) === "oral_only" ? "none" : "oral_only"); });
      paint();
      ol.appendChild(li);
    });
    v.appendChild(ol);
    function finish() {
      var r = A.st.sheets.finish(id, now(), { rest: "right" });
      mirror();
      if (!A.keepAsked) keepStorage(false);
      var w = 0, hf = 0, ok = 0;
      (r.events || []).forEach(function (e) { if (e.score <= 0) w++; else if (e.score < e.max) hf++; else ok++; });
      go("home");
      toast(num(t("mark_saved", { w: w, h: hf, r: ok })));
    }
    var ask = h("div", { cls: "confirm mk-confirm", hidden: true });
    function confirmBox(question, yesText, yesCls, onYes) {
      ask.textContent = "";
      ask.appendChild(h("p", { text: question }));
      ask.appendChild(h("div", "row", [btn(yesText, yesCls, onYes, "btn-confirm-yes"), btn(t("cancel"), "", function () { ask.hidden = true; }, "btn-confirm-no")]));
      ask.hidden = false;
      if (ask.scrollIntoView) { try { ask.scrollIntoView({ block: "nearest" }); } catch (e) { /* ignore */ } }
    }
    v.appendChild(h("div", "mk-foot", [
      ask,
      // nothing marked yet: "The rest are right" would save every answer as right, so it asks first (a stray tap)
      btn(t("rest_right"), "btn-primary btn-big", function () {
        if (A.st.sheets.get(id) && !A.st.sheets.get(id).marks.some(Boolean)) {
          confirmBox(num(t("all_right_q", { n: sheet.items.length })), t("all_right_yes"), "btn-primary", finish);
        } else finish();
      }, "btn-rest"),
      btn(t("mark_forget"), "btn-quiet", function () {
        confirmBox(t("forget_q"), t("forget_yes"), "btn-danger", function () {
          A.st.sheets.remove(id);
          if (SLK.photoUi && SLK.photoUi.forget) SLK.photoUi.forget(id); // its photos go with it
          go("home");
        });
      }, "btn-forget")
    ]));
  }

  // ------------------------------------------------------------------ the exchange with the assistant (D1–D5)

  var SENT_KEY = "slk.ui.sent";
  function sentGet() {
    try { var v = root.localStorage.getItem(SENT_KEY); if (v !== null) return sentOf(v); } catch (e) { /* memory only */ }
    return A.sentMem;
  }
  function sentSet(v) {
    A.sentMem = v;
    try { if (v) root.localStorage.setItem(SENT_KEY, JSON.stringify(v)); else root.localStorage.removeItem(SENT_KEY); } catch (e) { /* memory only */ }
  }

  // after "Copy the fix request": Home shows Paste the answer until the corrected answer is applied (D4)
  function waitForAnswer() {
    if (!sentGet()) sentSet({ id: "fix", t: SLK.evidence.fmtTime(now()) });
  }

  function xopts(ms) {
    return { lang: A.lang, tzOffsetMinutes: tzAt(ms), registry: SLK.specs, check: SLK.kit.check, device: deviceWord(), focusFilms: focusFilms() };
  }

  // a random word of this phone (localStorage "slk-device", outside the store: never in a backup), so two phones
  // never send the same file id (SLK.exchange.make opts.device)
  function deviceWord() {
    if (A.device) return A.device;
    var w = null;
    try { w = root.localStorage.getItem("slk-device"); } catch (e) { w = null; }
    if (!w || !/^[0-9a-z]{8,32}$/.test(w)) {
      var b = [];
      try { var r = new Uint8Array(10); root.crypto.getRandomValues(r); b = Array.prototype.slice.call(r); } catch (e) {
        for (var i = 0; i < 10; i++) b.push(Math.floor(Math.random() * 256));
      }
      w = b.map(function (x) { return (x % 36).toString(36); }).join("");
      try { root.localStorage.setItem("slk-device", w); } catch (e) { /* this visit only */ }
    }
    A.device = w;
    return w;
  }

  // the parent's setting "films made for the child after marking" (app/ui/loop.js; on when that file is missing)
  function focusFilms() {
    try { return SLK.loop && typeof SLK.loop.focusOn === "function" ? SLK.loop.focusOn() !== false : true; } catch (e) { return true; }
  }

  function asksNow(ms) {
    var X = SLK.exchange;
    if (!X) return [];
    try { return X.requests(X.stateOf(A.st), ms, { tzOffsetMinutes: tzAt(ms), registry: SLK.specs, focusFilms: focusFilms() }); } catch (e) { return []; }
  }

  // the clipboard: the Android app's own, else the async API, else a hidden text box (app/ui/native.js). Promise<bool>
  function clip(text) { return SLK.native.copyText(text); }

  // Send to my assistant (D1): one tap copies the text and opens the share sheet where there is one; the requests
  // are kept in the store (a waiting re-teach is practised meanwhile, D6); Home then shows Paste the answer (D2).
  function sendNow() {
    var ms = now(), res;
    try { res = SLK.exchange.send(A.st, ms, xopts(ms)); } catch (e) { oops($("view-home"), "home", e); show("home"); return null; }
    A.lastSend = res;
    sentSet({ id: res.sync.id, t: SLK.evidence.fmtTime(ms) });
    var copied = clip(res.paste);
    // photos waiting for marks: the share sheet gets the photos (pictures a chat app takes) with the text
    // (app/ui/photos.js); a computer without a share sheet downloads them
    var ph = SLK.photoUi ? SLK.photoUi.attach(res, {}) : null;
    if (ph) {
      ph.done.then(function (how) { toast(num(t(how === "saved" ? "ph_saved_toast" : "ph_attach", { n: ph.n }))); });
      go("home");
      return res;
    }
    // the share sheet where there is one (closed by the parent, or none: the text is copied)
    SLK.native.shareText({ text: res.paste });
    copied.then(function (ok) { toast(ok ? t("sent_toast") : t("paste_line")); });
    go("home");
    return res;
  }

  // the same text as a file, for a laptop or an assistant that takes files; it holds everything, so it is a backup
  function sendFile() {
    var ms = now(), res;
    try { res = SLK.exchange.send(A.st, ms, xopts(ms)); } catch (e) { toast(t("oops")); return; }
    sentSet({ id: res.sync.id, t: SLK.evidence.fmtTime(ms) });
    // with photos waiting for marks: one .slksync file holding them (for a laptop or an assistant that opens files)
    lanFile(res).then(function (file) {
      var zip = typeof file !== "string";
      return saveFile(fileName("send", ms, tzAt(ms)).replace(/\.json$/, zip ? ".slksync" : ".json"), file,
        zip ? "application/zip" : "application/json");
    }).then(function (ok) {
      if (!ok) return;
      A.st.backup.done(ms);
      if (A.view === "home" || A.view === "settings") go(A.view);
    });
  }

  // ---- the laptop on the same Wi-Fi (phase 6, app/ui/lan.js): Send to the laptop · Get the answer from the laptop
  function lanOn() { return !!(SLK.lanUi && SLK.lanUi.connected()); }
  function lanSendBtn() { return lanOn() ? btn(SLK.lanUi.t("send_lan"), "btn-primary btn-wide", function () { sendLan(); }, "btn-send-lan") : null; }
  function lanGetBox(first) {
    if (!lanOn()) return null;
    return h("div", { cls: "lan-get", id: "lan-get" }, [
      btn(SLK.lanUi.t("get_lan"), first ? "btn-primary btn-hero" : "btn-primary btn-wide", function () { getLan(false); }, "btn-get-lan"),
      h("p", { cls: "muted", id: "lan-line", attrs: { role: "status", "aria-live": "polite" } })
    ]);
  }
  function lanSay(key) { var n = $("lan-line"); if (n) { n.textContent = key ? SLK.lanUi.t(key) : ""; n.className = /^err_/.test(key || "") ? "error" : "muted"; } }
  // the file the phone sends: the text, or a .slksync with the photos waiting for marks (app/ui/photos.js)
  function lanFile(res) {
    var list = SLK.photos && SLK.photoUi && SLK.photoUi.assets ? SLK.photos.toSend(A.st.sheets.list(), res.sync.requests) : [];
    if (!list.length) return Promise.resolve(res.file);
    var as = SLK.photoUi.assets();
    return as.ready.then(function () {
      return Promise.all(list.map(function (p) { return as.get(p.asset).then(function (g) { return g ? [p.name, g.bytes] : null; }); }));
    }).then(function (rows) {
      var photos = {};
      rows.forEach(function (x) { if (x) photos[x[0]] = x[1]; });
      return SLK.exchange.fileBytes(res.sync, photos);
    }, function () { return res.file; });
  }
  function sendLan(again) {
    var ms = now(), res;
    try { res = SLK.exchange.send(A.st, ms, xopts(ms)); } catch (e) { toast(t("oops")); return Promise.resolve(null); }
    var b = $("btn-send-lan");
    if (b) { b.disabled = true; b.textContent = SLK.lanUi.t("sending"); }
    return lanFile(res).then(function (file) { return SLK.lanUi.post(file, res.sync.id); }).then(function (r) {
      // the laptop already holds another file under this id: send again a moment later (a new id)
      if (r.state === "again" && !again) {
        return new Promise(function (ok) { setTimeout(ok, 1100); }).then(function () { return sendLan(true); });
      }
      if (r.state === "ok") {
        // the laptop keeps the whole history in its inbox/: it counts as a saved file (E2); Home then waits for the
        // laptop's answer and asks for it on its own
        sentSet({ id: res.sync.id, t: SLK.evidence.fmtTime(ms), lan: true });
        A.st.backup.done(ms);
        A.lanTries = 0;
      }
      toast(SLK.lanUi.t(r.state === "ok" ? "sent_lan" : "err_" + r.state));
      if (A.view === "home" || A.view === "mark") go("home");
      if (r.state === "ok") lanWait(15000);
      return r;
    });
  }
  // asks the laptop again later, quietly, while Home shows (10 s apart, 5 minutes at most); the screen stays on
  function lanWait(ms) {
    if (A.lanTimer) clearTimeout(A.lanTimer);
    A.lanTimer = setTimeout(function () {
      A.lanTimer = null;
      if (A.view === "home" && $("btn-get-lan")) getLan(true); else if (SLK.wake && A.view === "home") SLK.wake.want(false);
    }, ms);
    if (SLK.wake && A.view === "home") SLK.wake.want(true);
  }
  // one tap asks the laptop for the reply to what was sent; "not ready" asks again quietly every 10 s (5 minutes at
  // most) while Home is shown; a reply goes through the same reader as a paste (D3, D5)
  function getLan(again) {
    if (A.lanTimer) { clearTimeout(A.lanTimer); A.lanTimer = null; }
    if (!again) A.lanTries = 0;
    var s = sentGet(), ids = s && /^s-/.test(s.id) ? [s.id] : [];
    lanSay("getting");
    return SLK.lanUi.reply(ids).then(function (r) {
      if (r.state === "ok") {
        if (!again || A.view === "home") takeText(r.text);
        return r;
      }
      lanSay(r.state === "not_ready" ? "not_ready" : "err_" + r.state);
      if ((r.state === "not_ready" || r.state === "offline") && A.view === "home" && (A.lanTries = (A.lanTries || 0) + 1) < 30) {
        lanWait(10000);
      } else if (SLK.wake && A.view === "home") SLK.wake.want(false);
      return r;
    });
  }

  // Paste the answer (D2, D3): the clipboard where the browser allows it, else a big paste box
  function pasteAnswer() {
    SLK.native.readText().then(function (txt) {
      if (typeof txt === "string" && txt.trim()) takeText(txt);
      else pasteBox(null);
    }, function () { pasteBox(null); });
  }

  function answerTop(v) {
    v.textContent = "";
    var back = btn("✕", "icon-btn close-btn", function () { go(A.st.lessons.list().length ? "home" : "first"); }, "btn-answer-close");
    back.setAttribute("aria-label", t("back"));
    v.appendChild(h("div", "sub-top", [back]));
  }

  function pasteBox(problem) {
    var v = $("view-answer");
    answerTop(v);
    var ta = h("textarea", { cls: "paste-text paste-answer", id: "answer-text", attrs: { spellcheck: "false", autocomplete: "off",
      "aria-label": t("paste_box_title"), placeholder: t("paste_box_ph"), dir: "auto" } });
    v.appendChild(h("section", "card answer-card", [
      h("h1", { cls: "page-title", text: t("paste_box_title") }),
      problem ? h("p", { cls: "error", id: "answer-problem", text: problem, attrs: { role: "status" } }) : null,
      h("p", { cls: "muted", text: t("paste_box_line") }),
      ta,
      btn(t("paste_add"), "btn-primary btn-big", function () { if (ta.value.trim()) takeText(ta.value); else ta.focus(); }, "btn-answer-add"),
      btn(t("open_any_file"), "btn-wide", pickFile, "btn-answer-file")
    ]));
    show("answer");
    try { ta.focus(); } catch (e) { /* ignore */ }
  }

  function viewNow() {
    return { lessons: A.st.lessons.all(), events: A.st.events.list(), requests: A.st.requests.list(),
      profile: A.st.settings.get().child };
  }

  function lessonIn(text, assets) {
    sentSet(null);
    addLesson(text, assets && Object.keys(assets).length ? { assets: assets } : undefined);
  }

  // Any text the parent pasted or opened: a lesson, a reply from the assistant, a backup or another phone's file.
  // o.shared: the text came from another app (Android "Share to"), not from the parent's own paste: an answer is
  // then shown first and added only after "Add it" (another app could send a made-up answer)
  function takeText(text, o) {
    o = o || {};
    var X = SLK.exchange;
    var r = X.read(text);
    // Stage 9: a film on its own goes through the exchange as a one-film answer (checked like a reply's film, it
    // answers its request, the same paste twice adds nothing; one from another app is shown first)
    var fr = r.ok ? filmReply(r.value) : null;
    if (fr) { takeValue(fr, fr, { shared: !!o.shared }); return; }
    if (r.ok && (SLK.screens.take || []).some(function (fn) { try { return fn(r.value) === true; } catch (e) { return false; } })) return;
    if (r.ok && isLessonValue(r.value)) { lessonIn(text); return; }
    if (!r.ok) {
      if (r.error !== "empty" && load(text).ok) { lessonIn(text); return; }
      pasteBox(X.line({ kind: r.error === "empty" ? "empty" : "unreadable" }, A.lang));
      return;
    }
    takeValue(r.value, text, { shared: !!o.shared });
  }

  // {"kind": "film", outline, narration} pasted alone -> {slk, kind: "sync", from: "assistant", films: [it]}, or null.
  // "for" left out and no request named: the lesson film. A creative lesson film keeps its own path (app/ui/film.js,
  // the parent's yes for its scenes); a creative film for the child is refused by the exchange.
  function filmReply(v) {
    if (!isObj(v) || typeof v.kind !== "string" || v.kind.trim().toLowerCase() !== "film" || !isObj(v.outline) || !isObj(v.narration)) return null;
    var who = String(v["for"] || "").trim().toLowerCase(), beats = Array.isArray(v.outline.beats) ? v.outline.beats : [];
    var creative = v.outline.mode === "creative" || beats.some(function (b) { return isObj(b) && (b.effect === "custom" || b.custom !== undefined); });
    if (creative && who !== "child") return null;
    var f = {};
    Object.keys(v).forEach(function (k) { f[k] = v[k]; });
    f.kind = "film";
    if (who === "child" || who === "lesson") f["for"] = who;
    else if (!(typeof v.request === "string" && v.request)) f["for"] = "lesson";
    return { slk: 1, kind: "sync", from: "assistant", films: [f] };
  }

  function takeValue(value, input, o) {
    var X = SLK.exchange, ms = now(), op = xopts(ms);
    var P = X.plan(value, viewNow(), ms, op);
    if (P.kind === "unknown") {
      if (typeof input === "string" && load(input).ok) { lessonIn(input); return; }
      pasteBox(X.line(P, A.lang));
      return;
    }
    if (P.kind === "own") { pasteBox(X.line(P, A.lang)); return; }
    if (o.shared && P.kind === "reply" && !P.already && !o.confirmed) { renderShared(value, input, P); return; }
    if ((P.kind === "backup" || P.kind === "app_file") && !P.already && !o.confirmed) {
      // the same file opened again: nothing to add, so no question (E4)
      if (addsNothing(value, P)) { renderResult({ ok: true, already: true, kind: P.kind, line: t("file_nothing_new"), notes: [] }); return; }
      renderRestore(value, input, P);
      return;
    }
    // the photographed sheets waiting for marks before this answer: their numbers are listed after it (F20)
    var reads = A.st.requests.list().filter(function (q) { return isObj(q) && q.kind === "read"; });
    var res = X.apply(input, A.st, ms, op);
    if (res.ok && (res.kind === "reply" || res.kind === "lesson" || res.already)) sentSet(null);
    // Stage 9: later files see what was applied (app/ui/loop.js keeps the reply's films on this device)
    (SLK.screens.applied || []).forEach(function (fn) { try { fn(res); } catch (e) { /* a broken hook is skipped */ } });
    if (res.kind === "backup" || res.kind === "app_file") { readSettings(); applyLang(); }
    mirror();
    if (!A.keepAsked) keepStorage(false);
    renderResult(res, reads);
  }

  // An answer handed over by another app (F3): what it would add, then "Add it" or "Cancel"
  function renderShared(value, input, P) {
    var v = $("view-answer");
    answerTop(v);
    v.appendChild(h("section", { cls: "card answer-card shared-card", id: "answer-shared" }, [
      h("h1", { cls: "page-title", text: t("shared_q") }),
      h("p", { cls: "answer-line", text: num(function () {
        var l = P.lessons.filter(function (r) { return r.store; }).length;
        // a film alone (Stage 9): the parent's one line (a film made for your child / the lesson film)
        if (P.films.length && !l && !P.counts.events_added) return SLK.exchange.line(P, A.lang);
        return t(l ? "shared_adds" : "shared_adds_marks", { n: P.counts.events_added || 0, l: l });
      }()) }),
      h("p", { cls: "muted", text: t("shared_line") }),
      btn(t("shared_yes"), "btn-primary btn-big", function () { takeValue(value, input, { confirmed: true }); }, "btn-shared-yes"),
      btn(t("cancel"), "btn-wide", function () { go(A.st.lessons.list().length ? "home" : "first"); }, "btn-shared-no")
    ]));
    show("answer");
  }

  // a history file whose answers, requests and lesson versions are all on this device already
  function addsNothing(value, P) {
    if (P.counts.events_added || P.requests.length) return false;
    var snap = value.kind === "snapshot" ? value : isObj(value.snapshot) ? value.snapshot : null;
    if (!snap || !isObj(snap.lessons)) return true;
    var have = Object.create(null);
    A.st.lessons.list().forEach(function (x) { have[x.id] = x.versions || [x.version]; });
    return Object.keys(snap.lessons).every(function (id) {
      var rec = snap.lessons[id];
      if (!isObj(rec) || !isObj(rec.versions)) return true;
      return have[id] ? Object.keys(rec.versions).every(function (v) { return have[id].indexOf(v) >= 0; }) : false;
    });
  }

  // "Restore?" for a backup or another phone's file (E3, E4): nothing is deleted, nothing is counted twice
  function renderRestore(value, input, P) {
    var v = $("view-answer"), f = fileFacts(value), fresh = !A.st.events.list().length;
    var ms = now(), tz = tzAt(ms), today = SLK.scheduler.localDay(ms, tz), day = f.created ? U.localDayOf(f.created, tz) : null;
    answerTop(v);
    v.appendChild(h("section", { cls: "card answer-card restore-card", attrs: { "data-kind": P.kind } }, [
      h("h1", { cls: "page-title", text: t(fresh ? "restore_q" : "merge_q") }),
      h("p", { cls: "answer-line", text: num(t("file_facts", { a: f.answers, l: f.lessons })) +
        (day !== null ? " · " + t("file_saved", { d: dayWords(day, today, A.lang, t) }) : "") }),
      fresh ? null : h("p", { cls: "answer-new", text: num(t("file_new", { n: P.counts.events_added })) }),
      h("p", { cls: "muted", text: t("restore_line") }),
      btn(t(fresh ? "restore_yes" : "merge_yes"), "btn-primary btn-big", function () { takeValue(value, input, { confirmed: true }); }, "btn-restore-yes"),
      btn(t("cancel"), "btn-wide", function () { go(A.st.lessons.list().length ? "home" : "first"); }, "btn-restore-no")
    ]));
    show("answer");
  }

  // One line for the parent (D3), the assistant's note, the repair request for what was refused (D4), and Start
  function renderResult(res, reads) {
    var v = $("view-answer"), bad = !res.ok && !res.already;
    answerTop(v);
    var restored = res.kind === "backup" || res.kind === "app_file";
    var badge = res.already ? t("answer_already") : bad ? t("answer_bad") : restored ? t("history_back") : t("answer_added");
    var card = h("section", { cls: "card answer-card", id: "answer-result", attrs: { "data-kind": res.kind || "", "data-already": res.already ? "1" : "0" } }, [
      h("p", { cls: "badge" + (bad ? " badge-bad" : ""), text: badge }),
      h("p", { cls: "answer-line", id: "answer-line", text: num(res.line || "") })
    ]);
    // the next step comes right under the line, before the assistant's (sometimes long) note
    if (bad) {
      card.appendChild(btn(t("paste_again"), "btn-primary btn-big", function () { pasteBox(null); }, "btn-paste-again"));
    } else if (restored) {
      card.appendChild(btn(t("see_progress"), "btn-primary btn-big", function () { go("progress"); }, "btn-see-progress"));
    } else if (A.st.lessons.list().length && !res.already) {
      // Stage 9: a film came with it: the film first (made for the child, else the lesson film), then today's practice
      var films = Array.isArray(res.films) ? res.films : [];
      var kid = films.filter(function (f) { return f && f["for"] === "child"; })[0];
      var lf = kid ? null : films.filter(function (f) { return f && f["for"] === "lesson"; })[0];
      var watch = null;
      if (kid && SLK.filmUi && SLK.filmUi.openChildFilm && SLK.filmUi.childFilms(kid.lesson).length) {
        watch = btn(t("watch_child_film"), "btn-primary btn-big", function () {
          var list = SLK.filmUi.childFilms(kid.lesson);
          var f = list.filter(function (x) { return x.request && x.request === kid.request; })[0] || list[0];
          SLK.filmUi.openChildFilm(kid.lesson, f.id, { back: "home" });
        }, "btn-answer-film");
      } else if (lf && SLK.filmUi && SLK.filmUi.openFilm) {
        watch = btn(t("watch_lesson_film"), "btn-primary btn-big", function () { SLK.filmUi.openFilm(lf.lesson, { back: "home" }); }, "btn-answer-film");
      }
      if (watch) {
        card.appendChild(watch);
        card.appendChild(btn(t("start"), "btn-wide", function () { startSession({}); }, "btn-answer-start"));
        card.appendChild(h("p", { cls: "hint", text: t("after_film") }));
      } else card.appendChild(btn(t("start"), "btn-primary btn-big", function () { startSession({}); }, "btn-answer-start"));
    }
    if (res.fix && !res.already) {
      var cf = btn(t("copy_fix"), "btn-small", function () { copy(res.fix, cf); waitForAnswer(); }, "btn-copy-fix");
      card.appendChild(h("div", "fix", [h("p", { text: t("fix_reply_title") }), h("p", { cls: "muted", text: t("fix_reply_line") }), cf]));
    }
    // the marks of a photographed sheet, number by number, so the parent can see what came back (F20)
    if (res.kind === "reply" && SLK.photoUi && SLK.photoUi.resultBox && Array.isArray(reads) && reads.length) {
      var rb = SLK.photoUi.resultBox(reads);
      if (rb) card.appendChild(rb);
    }
    // the note is kept with the answer (and in the backup): pasting the same answer again shows it again; a note
    // written for the app (field names) or, next to an Arabic note, in another script is not shown (F20)
    var main = typeof res.note === "string" && U.noteForParent(res.note, A.lang, false) ? res.note : null;
    var nb = noteBox(main, (res.notes || []).filter(function (n) { return U.noteForParent(n, A.lang, !!main); }), t("note_from"));
    if (nb) card.appendChild(nb);
    card.appendChild(btn(t("end_home"), "btn-wide", function () { go(A.st.lessons.list().length ? "home" : "first"); }, "btn-answer-home"));
    v.appendChild(card);
    show("answer");
  }

  function noteBox(note, more, title, extra) {
    var notes = [];
    if (typeof note === "string" && note) notes.push(note);
    (more || []).forEach(function (n) { if (typeof n === "string" && n && notes.indexOf(n) < 0) notes.push(n); });
    if (!notes.length) return null;
    return h("div", "answer-note", [h("h2", { cls: "sec-title", text: title }), extra || null].concat(
      notes.slice(0, 6).map(function (n) { return h("p", { text: n, attrs: { dir: "auto" } }); })));
  }

  // the newest answer that came with a note (kept in the store's "done" records): {note, notes, t} | null
  function lastNote() {
    var best = null;
    A.st.requests.list().forEach(function (q) {
      if (!isObj(q) || q.kind !== "done") return;
      var has = (typeof q.note === "string" && q.note) || (Array.isArray(q.notes) && q.notes.length);
      var ms = SLK.evidence.parseTime(q.t);
      if (has && ms !== null && (!best || ms > best.ms)) best = { note: q.note, notes: q.notes, ms: ms };
    });
    return best;
  }

  // ------------------------------------------------------------------ files out: backup, lesson file (E2, H1)

  // Saves bytes or text as a file: the download, or (opts.share, on a phone that can) the share sheet with the file;
  // in the Android app the system's "Save to…" or its share sheet (app/ui/native.js). Promise<bool>
  function saveFile(name, data, mime, opts) { return SLK.native.saveFile(name, data, mime, opts); }

  function saveBackup() {
    var ms = now(), sync;
    try { sync = SLK.exchange.backup(A.st, ms, xopts(ms)); } catch (e) { toast(t("oops")); return Promise.resolve(false); }
    return saveFile(fileName("backup", ms, tzAt(ms)), SLK.exchange.fileText(sync), "application/json").then(function (ok) {
      if (!ok) return false;
      A.st.backup.done(ms);
      toast(t("backup_saved"));
      if (A.view === "home" || A.view === "settings") go(A.view);
      return true;
    });
  }

  // Share a lesson (H1): a link when it fits (no pictures, ≤ 1800 characters, a web address), else the file.
  // Neither ever holds the child's profile, answers or photos (H2): only the lesson.
  function shareLesson(L0, area) {
    var L = SLK.pack ? SLK.pack.withoutChildData(L0) : L0;
    var box = h("div", { cls: "share", attrs: { "data-share": "" } }, [h("h3", { text: t("share") })]);
    area.appendChild(box);
    // with recorded read-aloud clips: a second, larger file that carries them (4c); links never carry sound
    if (SLK.voiceUi && SLK.voiceUi.clipCount(L) > 0) {
      area.appendChild(h("div", { cls: "share share-audio" }, [
        h("p", { cls: "muted share-line", text: SLK.voiceUi.t("share_audio_line") }),
        btn(SLK.voiceUi.t("share_audio"), "btn-wide", function () {
          SLK.voiceUi.lessonFiles(L, true).then(function (x) {
            var m = SLK.pack.make(x.lesson, x.assets, { registry: SLK.specs, withAudio: true });
            if (!m.ok) { toast(t("oops")); return; }
            var b0 = linkBase(root.location), title = String(L.title || L.id || "");
            var text = b0 ? t("share_file_text", { t: title, u: b0 + "#file" }) : t("share_file_text_nourl", { t: title });
            saveFile(lessonFileName(L), m.bytes, "application/zip", { share: true, text: text });
          }, function () { toast(t("oops")); });
        }, "btn-share-audio")
      ]));
    }
    // the lesson's pictures from the device's store go in the file (read now, so the tap shares at once)
    var files = null;
    if (SLK.voiceUi) SLK.voiceUi.lessonFiles(L, false).then(function (x) { files = x; }, function () { /* the lesson alone */ });
    function fileRow(line) {
      box.appendChild(h("p", { cls: "muted share-line", text: line }));
      box.appendChild(btn(t("share_file"), "btn-wide", function () {
        var m = SLK.pack.make(files ? files.lesson : L, files ? files.assets : {}, { registry: SLK.specs });
        if (!m.ok) { toast(t("oops")); return; }
        // the share sheet carries a line on how to open it: the app's address (with #file) when it has one
        var b0 = linkBase(root.location), title = String(L.title || L.id || "");
        var text = b0 ? t("share_file_text", { t: title, u: b0 + "#file" }) : t("share_file_text_nourl", { t: title });
        saveFile(lessonFileName(L), m.bytes, "application/zip", { share: true, text: text });
      }, null));
      box.setAttribute("data-share", "file");
    }
    var base = linkBase(root.location);
    if (!base || !SLK.pack) { fileRow(t("share_nolink")); return Promise.resolve(null); }
    return SLK.pack.link(L, base).then(function (r) {
      if (!r.ok) { fileRow(t(r.reason === "has_assets" ? "share_pics" : "share_long")); return r; }
      box.setAttribute("data-share", "link");
      box.setAttribute("data-url", r.url);
      box.appendChild(h("p", { cls: "muted share-line", text: t("share_line") }));
      var cl = btn(t("copy_link"), "btn-wide", function () { copy(r.url, cl); }, null);
      if (SLK.native.canShare()) {
        box.appendChild(btn(t("share_link"), "btn-primary btn-wide", function () {
          SLK.native.shareText({ title: String(L.title || ""), url: r.url }).then(function (x) { if (x === "none") copy(r.url, cl); });
        }, null));
      }
      box.appendChild(cl);
      return r;
    }, function () { fileRow(t("share_long")); return null; });
  }

  // the address a shared lesson file comes with (…/app/#file): one button opens the file picker
  function renderFilePage() {
    var v = $("view-answer");
    answerTop(v);
    v.appendChild(h("section", { cls: "card answer-card file-card", id: "file-card" }, [
      h("h1", { cls: "page-title", text: t("file_title") }),
      h("p", { text: t("file_line") }),
      btn(t("file_btn"), "btn-primary btn-big", pickFile, "btn-file-open")
    ]));
    show("answer");
  }

  // a gentle page for #open= links (community lessons come in Stage 5) and for a broken link
  function renderNote(titleKey, lineKey, extra) {
    var v = $("view-answer");
    answerTop(v);
    v.appendChild(h("section", { cls: "card answer-card note-card", attrs: { "data-note": titleKey } }, [
      h("h1", { cls: "page-title", text: t(titleKey) }),
      h("p", { text: t(lineKey) })
    ].concat(extra || []).concat([
      btn(t(A.st.lessons.list().length ? "end_home" : "back"), "btn-primary btn-big", function () {
        A.retryOpen = null;
        clearHash();
        go(A.st.lessons.list().length ? "home" : "first");
      }, "btn-note-ok")
    ])));
    show("answer");
  }

  // ------------------------------------------------------------------ slk serve mirror

  function mirror() {
    if (!A.api) return;
    var fresh = A.st.events.list().filter(function (e) { return !A.mirrored[e.id]; });
    if (!fresh.length) return;
    fresh.forEach(function (e) { A.mirrored[e.id] = true; });
    SLK.sink.post(root, A.api, fresh).then(function (r) {
      if (!r.ok) fresh.forEach(function (e) { delete A.mirrored[e.id]; });
    });
  }

  // ------------------------------------------------------------------ start-up

  // A lesson link (A1, A3): "Add this lesson?" with one Start. The #part is never sent to a server; it is removed
  // from the address once read, so a reload does not offer the lesson again. #open=<id> (Stage 5: community lessons)
  // and a cut link get a gentle page instead of an empty screen.
  function fromHash() {
    var hash = root.location && root.location.hash || "";
    if (hash === "#file") {
      try { root.history.replaceState(root.history.state, "", root.location.pathname + root.location.search); } catch (e) { /* ignore */ }
      renderFilePage();
      return true;
    }
    // #make (the coverage board's "make one with your assistant"), #settings (the voice page's "open the app
    // online") and #voice (the Voice page itself: the link the assistant gives the parent for the voice key): the
    // screen opens with that panel
    if (hash === "#make" || hash === "#settings" || hash === "#voice") {
      clearHash();
      if (hash === "#settings") { go("settings"); return true; }
      if (hash === "#voice") {
        go("settings");
        var vs = $("view-settings");
        if (vs && SLK.voiceUi) SLK.voiceUi.render(vs, function () { RENDER.settings(vs); });
        return true;
      }
      A.openWay = "btn-make";
      go(A.st.lessons.list().length ? "lessons" : "first");
      var vw = $("view-" + A.view), mk = vw ? vw.querySelector("#btn-make") : null;
      if (mk) { try { mk.scrollIntoView({ block: "start" }); } catch (e) { /* ignore */ } }
      return true;
    }
    if (!/^#(lesson|open)=/.test(hash)) return false;
    try { root.history.replaceState(root.history.state, "", root.location.pathname + root.location.search); } catch (e) { /* ignore */ }
    for (var i = 0; i < SLK.screens.hash.length; i++) {
      var got = null;
      try { got = SLK.screens.hash[i](hash); } catch (e) { got = null; }
      if (got) {
        Promise.resolve(got).then(function (input) { addLesson(input, { offer: true }); },
          function () { renderNote("link_bad_title", "link_bad_line"); });
        return true;
      }
    }
    var r = SLK.pack ? SLK.pack.parseHash(hash) : null;
    if (r && r.kind === "open") openShared(r.id); // Stage 5: through the shared lessons' index (file://: gentle page)
    else renderNote("link_bad_title", "link_bad_line");
    return true;
  }

  function wire() {
    Array.prototype.forEach.call(doc.querySelectorAll(".tab"), function (b) {
      b.addEventListener("click", function () { go(b.getAttribute("data-view")); });
    });
    $("btn-settings").addEventListener("click", function () { go("settings"); });
    $("btn-paper-back").addEventListener("click", function () { go("lessons"); });
    $("btn-paper-print").addEventListener("click", printNow);
    $("file-input").addEventListener("change", function (e) {
      var f = e.target.files && e.target.files[0];
      readFile(f);
      try { e.target.value = ""; } catch (x) { /* the same file can be opened again */ }
    });
    var depth = 0;
    function filesIn(e) { return e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], "Files") >= 0; }
    function canDrop() { return A.view === "first" || A.view === "home" || A.view === "lessons" || A.view === "answer" || A.view === "settings"; }
    doc.addEventListener("dragenter", function (e) { if (!filesIn(e) || !canDrop()) return; depth++; doc.body.classList.add("dragging"); });
    doc.addEventListener("dragleave", function () { depth = Math.max(0, depth - 1); if (!depth) doc.body.classList.remove("dragging"); });
    doc.addEventListener("dragover", function (e) { if (filesIn(e)) e.preventDefault(); });
    doc.addEventListener("drop", function (e) {
      depth = 0;
      doc.body.classList.remove("dragging");
      if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return;
      e.preventDefault();
      if (canDrop()) readFile(e.dataTransfer.files[0]);
    });
    root.addEventListener("resize", function () { if (A.view === "paper") SLK.paper.fit($("paper-pages")); });
    root.addEventListener("popstate", onBack);
    // a lesson link tapped while the app is already open in this tab
    root.addEventListener("hashchange", function () { if (A.view !== "play") fromHash(); });
    // a #open= link that waited for the connection is tried again when it comes back (F15)
    root.addEventListener("online", function () { if (A.retryOpen && A.view === "answer") { var id = A.retryOpen; A.retryOpen = null; clearHash(); openShared(id); } });
    // another tab of the app saved something: the store reads it at once; the lists on screen are drawn again
    root.addEventListener("storage", function (e) {
      if (e && typeof e.key === "string" && e.key.indexOf("slk.") !== 0) return;
      var g = A.g, lang = A.lang, f = doc.activeElement;
      if (f && (f.tagName === "TEXTAREA" || f.tagName === "INPUT")) return; // never under the parent's typing
      readSettings();
      if (lang !== A.lang) applyLang();
      if (A.view === "home" || A.view === "lessons" || A.view === "progress" || (A.view === "settings" && g !== A.g)) go(A.view);
      else if (A.view === "first" && A.st.lessons.list().length) go("home");
    });
    // back to the app after a while: midnight may have passed (B3)
    doc.addEventListener("visibilitychange", function () {
      if (doc.visibilityState !== "visible") return;
      if (A.view === "home") go("home");
      else if (A.view === "play" && A.st.session.current(now()) === null && A.run) { destroyRun(); go("home"); }
    });
    var ss = root.speechSynthesis;
    if (ss && typeof ss.getVoices === "function") { try { ss.getVoices(); } catch (e) { /* voices load later */ } }
  }

  function start() {
    var storage = null;
    try { storage = root.localStorage; } catch (e) { storage = null; }
    A.st = SLK.store.open(storage, { checkLesson: function (L) { var r = load(L); return r.ok ? r.lesson : null; } });
    readSettings();
    SLK.paper.injectCss(doc);
    applyLang();
    wire();
    if (!fromHash()) go(A.st.lessons.list().length ? "home" : "first");
    keepStorage(false);
    A.ready = SLK.sink.detect(root).then(function (r) {
      if (r.kind === "api") {
        A.api = r.base;
        mirror();
        if (A.view === "first" || A.view === "lessons" || A.view === "home") go(A.view);
      }
      return r.kind;
    });
  }

  SLK.app = {
    store: function () { return A.st; },
    state: A,
    go: go, startSession: startSession, openSheet: openSheet, openMark: openMark, addLesson: addLesson,
    send: sendNow, sendFile: sendFile, pasteAnswer: pasteAnswer, take: takeText, openBytes: openBytes,
    sendLan: function () { return sendLan(); }, getLan: getLan, lanOn: lanOn,
    saveBackup: saveBackup, shareLesson: shareLesson, sent: function () { return sentGet(); },
    plan: function (at) { return plan(at); }, toast: toast,
    lang: function () { return A.lang; }, g: function () { return A.g; },
    assetUrlFor: function (L) { return assetUrlFor(L); }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
