/* Study Loop Kit — the exchange with the parent's assistant: sync files, paste text, the forgiving reader, backup
 * (contract §8; plan §5, §15.1 D1–D6, E3, E4, §15.3). Mirrored in tools/slk_exchange.py; both run
 * tests/fixtures/exchange/*.json. Pure: no DOM, no network; apply/send/backup talk to an SLK.store object only.
 *
 * The app has no AI. "Send to my assistant" copies pasteText(); "Paste the answer" calls apply(). One JSON format
 * both ways ({slk: 1, kind: "sync"}), plain JSON or a .slksync zip (sync.json + photos/…).
 *
 * state = {lessons, events, profile: {exam_date, gender?, lang?}, child?: {gender, lang, exam_date},
 *          pending: {requests}}   (SLK.store's state() plus the child settings; see stateOf(st))
 * now   = ISO text or epoch ms.  opts.tzOffsetMinutes = local time minus UTC (default 0), opts.registry = the
 *         component specs (default SLK.specs), opts.cards = {lesson, all} (default SLK.cards)
 *
 * SLK.exchange.requests(state, now, opts) -> [request]   what the app needs from the assistant:
 *   the open requests the store keeps (kinds items · reteach · read · fix · film · focus_film; items/reteach on a skill
 *   that is secure again are dropped) and the ones derived here (same ids every time for the same need):
 *   - reteach: a gap whose barrier is "concept" (the scheduler's ask) with no re-teach waiting;
 *   - items: a recall/writing gap with fewer than 2 unplayed items of a written format (5 new ones, cloze first);
 *            a gap that only needs a second format when every format of the skill is used up (3 new, easiest first).
 *   - focus_film (Stage 9, unless opts.focusFilms === false: the parent's setting): a film made for this child, per
 *            lesson, when a skill is a gap with a wrong alone answer newer than the last answered focus_film of the
 *            lesson, and none was answered in the last 7 days. {kind, lesson, skills: [≤ 3, newest wrong first],
 *            wrong: [≤ 6 variant ids, newest first], beats: 5}. A stored one is dropped when the setting is off or its
 *            skills are secure again; a stored one stops a second one being derived.
 *   - film is never derived: the app stores {id, kind: "film", lesson, t} when the parent asks for the lesson film.
 *   A need the assistant already answered (a "done" record newer than the last wrong alone answer) is not asked
 *   again. Every reteach request says what to write: `wrong` (variant ids), `facts` (fact cards), `component`, `count`.
 * SLK.exchange.digest(state, now, opts) -> markdown, one short page for the assistant (per lesson and skill: plain
 *   status, barrier in words, the last answers, the wrong alone answers with what the child answered (event "note"),
 *   then the requests and exactly what each needs). About 1–2 KB per lesson.
 * SLK.exchange.make(state, now, opts) -> sync   {slk, kind: "sync", from: "app", id, created, in_reply_to: null, child,
 *   lessons: [{id, version}], events (the whole log), requests, answers: [], new_lessons: [], note: null, digest}
 *   opts.snapshot (a store snapshot) makes it a backup as well (E3, E4); opts.id fixes the id; opts.device (a random
 *   word of this phone) goes into the id, so two phones never send the same id.
 * SLK.exchange.pasteText(sync, lang, opts) -> text   one line for the parent in `lang`, ~10 instruction lines any
 *   assistant can follow with no skill installed, the cards it needs, the digest, then the app data in a ```json
 *   block. The events are not repeated there: the digest carries what the assistant needs (the file keeps the log).
 *   A film or focus_film request adds instruction 9 and the card FILM_REPLY (`slk.py card film_reply`), nothing else.
 * SLK.exchange.read(textOrObject) -> {ok, value, repairs: [code], error}   the forgiving reader: the first JSON
 *   object with "slk" in pasted chat text (whole text, ``` blocks, two blocks that are one object, an object inside
 *   text), smart quotes and odd spaces, trailing commas, a reply cut off at the end (closed at the last complete
 *   part, repair "cut_off"). error: "empty" · "unreadable".
 * SLK.exchange.plan(reply, view, now, opts) -> what applying would do, without doing it:
 *   view = {lessons, events, requests, profile}; result {kind, key, already, lessons: [{lesson, id, version, isNew,
 *   added, changed, rejected, fix}], events, rejectedEvents, close: [{id, kind, lesson, skill}], open: [id], fixes,
 *   note, notes, done, counts, fix}
 *   kind: reply (from the assistant) · lesson (a bare lesson) · backup (an app file with a snapshot) · app_file
 *   (an app file with events, another phone's: E4) · own (the app's own message pasted back) · unknown
 *   Idempotent (D5): a reply already applied (same content) gives already: true and nothing else. Partial (D4): the
 *   valid lessons, items and marks are taken; the rest is listed in `fix` (text for the assistant). Never deletes:
 *   a lesson with an installed id (a patch with "extends", or a whole lesson with the same title) is merged into it
 *   by item id, as a new version; an id taken by another lesson or (for an item) by another kind of question is
 *   refused. Marks from the assistant are checked like every event and always recorded with by "assistant"; their
 *   id comes from the mark itself (resent marks are not counted twice) and "replaces" may only name a mark waiting
 *   for marking or one of the assistant's own marks. See docs/ARCHITECTURE.md §8.1.
 *   films (Stage 9): reply.films, at most 2, each {kind: "film", for: "lesson" | "child", request?, outline, narration}
 *   checked with SLK.film.outline / narration (opts.registry, opts.kit) against the lesson as it will be after this
 *   reply (its new items may be shown): "child" ≤ 6 beats, "lesson" ≤ 12, no creative mode and no custom beats, every
 *   beat narrated. Accepted -> plan.films [{lesson, for, request|null, skills, outline, narration}] and the request it
 *   names (else the open one of its kind for that lesson) is closed; a film request is never closed without a film.
 *   Refused -> one fix line each (counts.films_rejected). The exchange keeps no film (the app does: app/ui/film.js).
 * SLK.exchange.line(plan, lang) -> one line in plain words for the parent (D3), ar | fr | en
 * SLK.exchange.apply(input, st, now, opts) -> {ok, kind, already, line, fix, note, plan, films}   reads, plans and applies
 *   to an SLK.store; a backup goes through st.restore (E3, E4). A "done" record (kind "done") is kept in the store's
 *   requests so the same answer is recognised later.
 * SLK.exchange.backup(st, now, opts) -> sync with everything (snapshot); restore = apply of that file.
 * SLK.exchange.send(st, now, opts) -> {sync, paste, file, added}   for "Send to my assistant": the derived
 *   requests are saved in the store (so a waiting re-teach is practised meanwhile, D6) and the file is also a backup.
 * SLK.exchange.stateOf(st) · fileText(sync) · fileBytes(sync, photos) · readFile(bytesOrText) -> {ok, value, …}
 * SLK.exchange.noteOf(component, detail) -> short text of what the child answered (for the event's "note")
 * SLK.exchange.hash12(text) · cardsFor(names, cards) · idRuns(ids)
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};

  var DAY = 86400000;
  var OPEN_KINDS = ["items", "reteach", "read", "fix", "film", "focus_film"];
  // the film made for the child (focus_film): its skills, wrong answers and beats; a week between two of one lesson
  var FOCUS_SKILLS = 3, FOCUS_WRONG = 6, FOCUS_BEATS = 5, FOCUS_COOLDOWN = 7 * DAY;
  // films in a reply: how many, and the most beats of each kind
  var MAX_FILMS = 2, FILM_BEATS = { child: 6, lesson: 12 }, CHILD_WORDS = 60;
  var ANSWER = { cloze: "produced", fact: "produced", copy_text: "produced", do_the_verb: "action" };
  var EASE = ["truefalse", "choice", "match", "classify", "sequence", "passage", "cloze"];
  var MAX_DONE = 30;
  var B36 = "0123456789abcdefghijklmnopqrstuvwxyz";

  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
  function str(v) { return typeof v === "string" && v !== ""; }
  function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
  function has(o, k) { return isObj(o) && Object.prototype.hasOwnProperty.call(o, k); }
  function E() { return SLK.evidence; }

  // ------------------------------------------------------------ ids and text

  function fnv(s, h) {
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }
  function b36(n, len) {
    var out = "";
    for (var i = 0; i < len; i++) { out = B36.charAt(n % 36) + out; n = Math.floor(n / 36); }
    return out;
  }
  // 12 base36 characters from a text (two FNV-1a hashes over UTF-16 units; Python: the same units)
  function hash12(s) {
    s = String(s);
    var M = 2176782336; // 36^6
    return b36(fnv(s, 2166136261) % M, 6) + b36(fnv("#" + s, 2166136261) % M, 6);
  }

  function headCp(s, n) {
    var a = Array.from(s);
    return a.length > n ? a.slice(0, n).join("") + "…" : s;
  }
  // vowel marks and tatweel cost tokens and say nothing to the assistant about progress
  var MARKS = /[\u064b-\u065f\u0670\u0640]/g;
  var WS_RUN = /[ \t\n\r\v\f\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+/g;
  function trim(s) { return SLK.lesson.trim(s); }
  function plain(s) { return typeof s === "string" ? trim(s.replace(MARKS, "").replace(WS_RUN, " ")) : ""; }

  function dayOf(ms, tz) { return Math.floor((ms + tz * 60000) / DAY); }
  function dayText(d) { return new Date(d * DAY).toISOString().slice(0, 10); }
  function parseDay(s) {
    if (typeof s !== "string" || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}/.test(s)) return null;
    var ms = E().parseTime(s.slice(0, 10));
    return ms === null ? null : Math.floor(ms / DAY);
  }
  function nowMs(now) {
    var ms = now === undefined || now === null ? null : E().parseTime(now);
    return ms === null ? Date.now() : ms;
  }
  function tzOf(opts) {
    var z = opts && opts.tzOffsetMinutes;
    return typeof z === "number" && isFinite(z) ? z : 0;
  }
  function baseItem(v) { var s = String(v), i = s.indexOf("#"); return i < 0 ? s : s.slice(0, i); }

  function idRuns(ids) {
    var groups = [], by = Object.create(null);
    ids.forEach(function (id) {
      var m = /^(.*?)([0-9]+)$/.exec(id), key = m ? m[1] : id;
      if (!m || m[2].length > 6 || (m[2].length > 1 && m[2].charAt(0) === "0")) key = "\u0000" + id;
      if (!(key in by)) { by[key] = []; groups.push(key); }
      if (key.charAt(0) !== "\u0000") by[key].push(parseInt(m[2], 10));
    });
    var out = [];
    groups.forEach(function (key) {
      if (key.charAt(0) === "\u0000") { out.push(key.slice(1)); return; }
      var nums = by[key].filter(function (n, i, a) { return a.indexOf(n) === i; }).sort(function (a, b) { return a - b; });
      var i = 0;
      while (i < nums.length) {
        var j = i;
        while (j + 1 < nums.length && nums[j + 1] === nums[j] + 1) j++;
        if (j - i >= 2) out.push(key + nums[i] + "-" + key + nums[j]);
        else for (var k = i; k <= j; k++) out.push(key + nums[k]);
        i = j + 1;
      }
    });
    return out.join(", ");
  }

  function answerOf(type, reg) {
    var sp = isObj(reg) && has(reg, type) ? reg[type] : null;
    if (sp && typeof sp.answer === "string") return sp.answer;
    return ANSWER[type] || "selected";
  }
  function regOf(opts) {
    var r = opts && opts.registry ? opts.registry : SLK.specs;
    return SLK.lesson.registry(r || {});
  }

  // ------------------------------------------------------------ state

  function norm(state) {
    state = isObj(state) ? state : {};
    var prof = isObj(state.profile) ? state.profile : {};
    var child = isObj(state.child) ? state.child : isObj(state.settings) && isObj(state.settings.child) ? state.settings.child : {};
    function pick(k) { return child[k] !== undefined && child[k] !== null ? child[k] : prof[k] !== undefined ? prof[k] : null; }
    var reqs = isObj(state.pending) && Array.isArray(state.pending.requests) ? state.pending.requests :
      Array.isArray(state.requests) ? state.requests : [];
    var lessons = (Array.isArray(state.lessons) ? state.lessons : []).filter(function (L) {
      return isObj(L) && str(L.id) && Array.isArray(L.items) && Array.isArray(L.skills);
    });
    var seen = Object.create(null);
    lessons = lessons.filter(function (L) { if (seen[L.id]) return false; seen[L.id] = true; return true; });
    return {
      lessons: lessons,
      events: (Array.isArray(state.events) ? state.events : []).filter(isObj),
      child: { gender: pick("gender"), lang: pick("lang"), exam_date: pick("exam_date") },
      requests: reqs.filter(isObj)
    };
  }

  // Per lesson: skill ids, statuses, effective events, item lookup.
  function survey(S, ms) {
    var nowIso = E().fmtTime(ms);
    return S.lessons.map(function (L) {
      var skillIds = [], skills = Object.create(null);
      L.skills.forEach(function (s) { if (isObj(s) && str(s.id) && !(s.id in skills)) { skillIds.push(s.id); skills[s.id] = s; } });
      var items = Object.create(null), itemIds = [];
      L.items.forEach(function (it) { if (isObj(it) && str(it.id) && !(it.id in items)) { items[it.id] = it; itemIds.push(it.id); } });
      var mine = S.events.filter(function (ev) { return ev.lesson === L.id; });
      var eff = E().effective(mine, ms);
      var status = E().status(mine, skillIds, nowIso, { exam_date: S.child.exam_date, lesson: L.id });
      var played = Object.create(null);
      mine.forEach(function (ev) { if (str(ev.item)) played[baseItem(ev.item)] = true; });
      return { L: L, skillIds: skillIds, skills: skills, items: items, itemIds: itemIds, eff: eff, status: status, played: played };
    });
  }

  function attemptsOf(info, skill) { return info.eff.filter(function (ev) { return ev.skill === skill; }); }
  function lastWrongAlone(att) {
    var t = null;
    att.forEach(function (ev) {
      if (E().isAlone(ev) && !E().isRight(ev)) { var x = E().parseTime(ev.t); if (x !== null && (t === null || x > t)) t = x; }
    });
    return t;
  }

  function doneCovers(S, kind, lesson, skill, since) {
    return S.requests.some(function (q) {
      if (q.kind !== "done" || !Array.isArray(q.closed)) return false;
      var t = E().parseTime(q.t);
      if (t === null || (since !== null && t < since)) return false;
      return q.closed.some(function (c) { return isObj(c) && c.kind === kind && c.lesson === lesson && c.skill === skill; });
    });
  }

  // the ids of every request a "done" record says was answered
  function closedIds(S) {
    var out = Object.create(null);
    S.requests.forEach(function (q) {
      if (q.kind !== "done" || !Array.isArray(q.closed)) return;
      q.closed.forEach(function (c) { if (isObj(c) && str(c.id)) out[c.id] = true; });
    });
    return out;
  }

  // ids of the waiting marks (a photographed sheet) that a final mark now replaces: one that names it, or a final
  // mark of the same item of the same lesson at or after it (as the scheduler holds a skill, C5)
  function resolvedWaiting(events, ms) {
    var out = Object.create(null), finals = events.filter(function (ev) {
      var t = E().parseTime(ev.t);
      return (ev.status === undefined || ev.status === "final") && t !== null && t <= ms;
    });
    events.forEach(function (w) {
      if (w.status !== "waiting" || !str(w.id)) return;
      var wt = E().parseTime(w.t);
      if (finals.some(function (ev) {
        if (ev.replaces === w.id) return true;
        var t = E().parseTime(ev.t);
        return ev.item === w.item && ev.lesson === w.lesson && wt !== null && t >= wt;
      })) out[w.id] = true;
    });
    return out;
  }

  function easiest(reg, avoid) {
    for (var i = 0; i < EASE.length; i++) if (has(reg, EASE[i]) && avoid.indexOf(EASE[i]) < 0) return EASE[i];
    // never a display-only component (contract §4): its items are read, not answered
    var names = Object.keys(reg).filter(function (n) { return n !== "fact" && avoid.indexOf(n) < 0 && answerOf(n, reg) !== "none"; }).sort();
    return names.length ? names[0] : null;
  }

  function writtenFormat(info, skill, reg) {
    var mine = [], lessonWide = [];
    info.itemIds.forEach(function (id) {
      var it = info.items[id], t = it.type;
      if (t === "fact" || answerOf(t, reg) !== "produced") return;
      if (it.skill === skill && mine.indexOf(t) < 0) mine.push(t);
      if (lessonWide.indexOf(t) < 0) lessonWide.push(t);
    });
    if (mine.length) return mine.indexOf("cloze") >= 0 ? "cloze" : mine[0];
    if (has(reg, "cloze") || !Object.keys(reg).length) return "cloze";
    if (lessonWide.length) return lessonWide[0];
    var any = Object.keys(reg).filter(function (n) { return n !== "fact" && answerOf(n, reg) === "produced"; }).sort();
    return any.length ? any[0] : "cloze";
  }

  function wrongList(att) {
    return att.filter(function (ev) { return E().isAlone(ev) && !E().isRight(ev); }).slice(-3).map(function (ev) { return ev.item; });
  }

  function requests(state, now, opts) {
    opts = opts || {};
    var S = norm(state), ms = nowMs(now), reg = regOf(opts), info = survey(S, ms);
    var byId = Object.create(null);
    info.forEach(function (x) { byId[x.L.id] = x; });
    var out = [], seen = Object.create(null);
    // (a stored request from another phone's file may carry a number where a text belongs: read as "")
    function sv(v) { return typeof v === "string" ? v : ""; }
    function key(q) { return q.kind + "\u0000" + sv(q.lesson) + "\u0000" + sv(q.skill) + "\u0000" + sv(q.component); }

    // a stored request that an applied answer closed stays closed, also when another phone's file brings it back (E4)
    var answered = closedIds(S), marked = null;
    S.requests.forEach(function (q0) {
      if (OPEN_KINDS.indexOf(q0.kind) < 0 || !str(q0.id) || answered[q0.id]) return;
      var q = clone(q0), x = byId[q.lesson];
      if (q.kind === "read" && Array.isArray(q.key)) {
        // a photographed sheet: only the items still waiting for a mark are asked (an unreadable one stays)
        if (marked === null) marked = resolvedWaiting(S.events, ms);
        q.key = q.key.filter(function (row) { return isObj(row) && !(str(row.replaces) && marked[row.replaces]); });
        if (!q.key.length) return;
        q.items = q.key.map(function (row) { return row.item; });
      }
      // a request about a lesson no longer on this device (removed): nothing can answer it (a film for it is refused)
      if (!x && (q.kind === "film" || q.kind === "focus_film" || q.kind === "items" || q.kind === "reteach")) return;
      if (q.kind === "focus_film") {
        if (opts.focusFilms === false) return; // the parent turned films for the child off
        var fs = Array.isArray(q.skills) ? q.skills.filter(str) : [];
        if (x && fs.length && fs.every(function (s) { var st0 = x.status[s]; return st0 && (st0.state === "secure" || st0.state === "retained"); })) return;
      }
      if ((q.kind === "items" || q.kind === "reteach") && x && str(q.skill)) {
        var st = x.status[q.skill];
        if (st && (st.state === "secure" || st.state === "retained")) return; // the need is gone
        var att = attemptsOf(x, q.skill);
        if (q.kind === "reteach") {
          if (!Array.isArray(q.wrong)) q.wrong = wrongList(att);
          if (typeof q.facts !== "number") q.facts = 2;
          if (!str(q.component)) {
            var wrongComps = att.filter(function (ev) { return E().isAlone(ev) && !E().isRight(ev); }).map(function (ev) { return ev.component; });
            q.component = easiest(reg, wrongComps.concat(["fact"])) || "choice";
          }
          if (typeof q.count !== "number") q.count = 3;
        } else {
          if (!str(q.component)) q.component = writtenFormat(x, q.skill, reg);
          if (typeof q.count !== "number") q.count = 5;
        }
      }
      seen[key(q)] = true;
      if (q.kind === "reteach" || q.kind === "items") seen[q.kind + "\u0000" + sv(q.lesson) + "\u0000" + sv(q.skill) + "\u0000*"] = true;
      out.push(q);
    });

    var asked = Array.isArray(opts.ask) ? opts.ask.filter(isObj) : [];
    info.forEach(function (x) {
      x.skillIds.forEach(function (sid) {
        var st = x.status[sid];
        if (!st || st.state !== "gap") return;
        var att = attemptsOf(x, sid), lw = lastWrongAlone(att), lwIso = lw === null ? "" : E().fmtTime(lw);
        var b = st.barrier, q = null;
        var schedAsk = asked.some(function (a) { return a.kind === "reteach" && a.lesson === x.L.id && a.skill === sid; });
        if (b === "concept" || schedAsk) {
          if (seen["reteach\u0000" + x.L.id + "\u0000" + sid + "\u0000*"] || doneCovers(S, "reteach", x.L.id, sid, lw)) return;
          var wrongComps = att.filter(function (ev) { return E().isAlone(ev) && !E().isRight(ev); }).map(function (ev) { return ev.component; });
          q = { kind: "reteach", lesson: x.L.id, skill: sid, wrong: wrongList(att), facts: 2,
            component: easiest(reg, wrongComps.concat(["fact"])) || "choice", count: 3 };
        } else if (b === "recall" || b === "writing") {
          var comp = writtenFormat(x, sid, reg);
          var unused = x.itemIds.filter(function (id) { var it = x.items[id]; return it.skill === sid && it.type === comp && !x.played[id]; }).length;
          if (unused >= 2) return;
          if (seen["items\u0000" + x.L.id + "\u0000" + sid + "\u0000*"] || doneCovers(S, "items", x.L.id, sid, lw)) return;
          q = { kind: "items", lesson: x.L.id, skill: sid, component: comp, count: 5 };
        } else if (b === null) {
          var comps = [];
          x.itemIds.forEach(function (id) {
            var it = x.items[id];
            if (it.skill === sid && it.type !== "fact" && answerOf(it.type, reg) !== "none" && comps.indexOf(it.type) < 0) comps.push(it.type);
          });
          var rightComps = [], after = lw === null ? -1 : lw;
          att.forEach(function (ev) {
            var t = E().parseTime(ev.t);
            if (t !== null && t > after && E().isAlone(ev) && E().isRight(ev) && rightComps.indexOf(ev.component) < 0) rightComps.push(ev.component);
          });
          if (comps.some(function (c) { return rightComps.indexOf(c) < 0; })) return;
          if (seen["items\u0000" + x.L.id + "\u0000" + sid + "\u0000*"] || doneCovers(S, "items", x.L.id, sid, lw)) return;
          var c2 = easiest(reg, comps.concat(["fact"]));
          if (!c2) return;
          q = { kind: "items", lesson: x.L.id, skill: sid, component: c2, count: 3 };
        }
        if (!q) return;
        q.id = "r-" + hash12([q.kind, q.lesson, q.skill, q.component || "", lwIso].join("|"));
        q.derived = true;
        seen[key(q)] = true;
        seen[q.kind + "\u0000" + q.lesson + "\u0000" + sid + "\u0000*"] = true;
        out.push(q);
      });
      if (opts.focusFilms !== false && !seen["focus_film\u0000" + x.L.id + "\u0000\u0000"]) {
        var fq = focusFilm(x, S, ms);
        if (fq) { seen[key(fq)] = true; out.push(fq); }
      }
    });
    return out;
  }

  // the newest "done" record that closed a focus_film of this lesson (ms), or null
  function lastFocusDone(S, lesson) {
    var last = null;
    S.requests.forEach(function (q) {
      if (q.kind !== "done" || !Array.isArray(q.closed)) return;
      var t = E().parseTime(q.t);
      if (t === null || (last !== null && t <= last)) return;
      if (q.closed.some(function (c) { return isObj(c) && c.kind === "focus_film" && c.lesson === lesson; })) last = t;
    });
    return last;
  }

  // A film made for this child: the lesson's gaps with a wrong alone answer newer than the last film answered for the
  // lesson, and none answered in the last 7 days (the first one has no wait). Up to 3 skills, newest wrong first.
  function focusFilm(x, S, ms) {
    var gaps = [];
    x.skillIds.forEach(function (sid, i) {
      var st = x.status[sid];
      if (!st || st.state !== "gap") return;
      var lw = lastWrongAlone(attemptsOf(x, sid));
      if (lw !== null) gaps.push({ sid: sid, lw: lw, i: i });
    });
    if (!gaps.length) return null;
    gaps.sort(function (a, b) { return b.lw - a.lw || a.i - b.i; });
    var newest = gaps[0].lw, last = lastFocusDone(S, x.L.id);
    if (last !== null && (newest <= last || ms - last < FOCUS_COOLDOWN)) return null;
    var skills = gaps.slice(0, FOCUS_SKILLS).map(function (g) { return g.sid; });
    var wrongEv = [];
    x.eff.forEach(function (ev, i) {
      if (skills.indexOf(ev.skill) >= 0 && str(ev.item) && E().isAlone(ev) && !E().isRight(ev)) {
        var t = E().parseTime(ev.t);
        wrongEv.push({ item: ev.item, t: t === null ? -1 : t, i: i });
      }
    });
    wrongEv.sort(function (a, b) { return b.t - a.t || b.i - a.i; });
    var wrong = [];
    wrongEv.forEach(function (w) { if (wrong.length < FOCUS_WRONG && wrong.indexOf(w.item) < 0) wrong.push(w.item); });
    var q = { kind: "focus_film", lesson: x.L.id, skills: skills, wrong: wrong, beats: FOCUS_BEATS };
    q.id = "r-" + hash12(["focus_film", x.L.id, skills.join(","), "", E().fmtTime(newest)].join("|"));
    q.derived = true;
    return q;
  }

  // ------------------------------------------------------------ digest

  var GENDER = { f: "a girl", m: "a boy" };
  var PRON = { f: "She", m: "He" };
  var LANGS = { ar: "Arabic", fr: "French", en: "English", es: "Spanish", de: "German", it: "Italian", tr: "Turkish" };
  var BARRIER = {
    concept: "the idea is not understood",
    recall: "right when choosing, wrong when writing it",
    writing: "knows it aloud, not in writing",
    reading: "right only when read to",
    none: "right once alone; needs one more format"
  };

  function marks(att) {
    return att.slice(-8).map(function (ev) {
      var r = E().isRight(ev) ? "✓" : "✗";
      return E().isAlone(ev) ? r : "h" + r;
    }).join(" ");
  }

  function statusText(st) {
    if (!st || st.state === "new") return "not tried yet";
    if (st.state === "gap") return "NOT YET: " + BARRIER[st.barrier || "none"];
    var nd = st.next_due ? st.next_due.slice(0, 10) : null;
    if (st.state === "retained") return "KEPT a week later" + (nd ? ", next check " + nd : "");
    return "SECURE" + (nd ? ", next check " + nd : "");
  }

  function noteText(ev) { return typeof ev.note === "string" && trim(ev.note) ? " " + headCp(plain(ev.note), 100) : ""; }

  // a lesson whose texts carry vowel marks (more than 1 in 6 Arabic letters): new items must carry them too
  function vowelled(L) {
    var letters = 0, marks = 0;
    (function walk(v) {
      if (typeof v === "string") {
        for (var i = 0; i < v.length; i++) {
          var c = v.charCodeAt(i);
          if (c >= 0x0621 && c <= 0x064a) letters++;
          else if ((c >= 0x064b && c <= 0x0652) || c === 0x0670) marks++;
        }
      } else if (Array.isArray(v)) v.forEach(walk);
      else if (isObj(v)) Object.keys(v).forEach(function (k) { walk(v[k]); });
    })(L.items);
    return letters > 0 && marks * 6 > letters;
  }

  function skillName(info, sid) {
    var s = info.skills[sid];
    return s && typeof s.name === "string" ? plain(s.name) : "";
  }

  function skillContext(info, sid) {
    var s = info.skills[sid];
    if (!s) return sid;
    var bits = [sid + " = " + plain(s.name || "")];
    if (str(s.pages)) bits[0] += " (pages " + s.pages + ")";
    if (str(s.teacher_wording)) bits.push("teacher's words: «" + headCp(plain(s.teacher_wording), 160) + "»");
    if (Array.isArray(s.traps) && s.traps.length) bits.push("traps: " + s.traps.filter(str).map(function (t) { return headCp(plain(t), 120); }).join("; "));
    return bits.join(". ");
  }

  function requestLines(q, n, info, S, ms, tz, shown) {
    shown = shown || Object.create(null);
    var who = PRON[S.child.gender] || "The child";
    var head = n + ". " + q.id + " · " + q.kind + (q.lesson ? " · " + q.lesson : "") + (q.skill ? " · " + q.skill : "");
    var since = E().parseTime(q.t);
    if (since !== null && !q.derived) head += " · asked " + dayText(dayOf(since, tz));
    var lines = [head];
    if (q.kind === "reteach") {
      var wrong = Array.isArray(q.wrong) ? q.wrong.filter(str) : [];
      lines.push("   " + who + " gets the idea wrong, even with help." + (wrong.length ? " Wrong alone: " + wrong.join(", ") + "." : "") +
        " Write a short fresh explanation for the parent (the \"note\" of this answer), then a patch for " + q.skill + " with " +
        (typeof q.facts === "number" ? q.facts : 2) + " new fact cards and " + (typeof q.count === "number" ? q.count : 3) + " new " +
        (q.component || "choice") + " items.");
      if (info) {
        lines.push("   " + skillContext(info, q.skill));
        shown[q.skill] = true;
        var doneItems = Object.create(null), k = 0;
        // a wrong item that holds the lesson's own groups comes first, as its exact group names: cold assistants that
        // did not see them split one book group in two (5 kinds of event where the book teaches 4)
        var grouped = function (v) { var it = info.items[baseItem(v)]; return it && it.type === "classify" && isObj(it.groups) ? 1 : 0; };
        wrong.slice().reverse().sort(function (x, y) { return grouped(y) - grouped(x); }).forEach(function (v) {
          var b = baseItem(v);
          if (doneItems[b] || !info.items[b] || k >= 2) return;
          doneItems[b] = true; k++;
          if (grouped(v)) {
            var g = Object.keys(info.items[b].groups).map(plain);
            lines.push("   " + b + " (classify) uses exactly these " + g.length + " groups of the book: " + g.join(" | ") + ". Keep them.");
          } else lines.push("   " + b + ": " + headCp(plain(JSON.stringify(info.items[b])), 200));
        });
      }
    } else if (q.kind === "items") {
      lines.push("   Write " + (typeof q.count === "number" ? q.count : 5) + " new " + (q.component || "cloze") + " items for " + q.skill + " in a patch.");
      if (info) { lines.push("   " + skillContext(info, q.skill)); shown[q.skill] = true; }
    } else if (q.kind === "film") {
      lines.push("   Write ONE film for the whole lesson in \"films\" (\"for\": \"lesson\", \"request\": this id): 6-10 beats in teaching order covering every skill" +
        (info && info.skillIds.length ? " (" + info.skillIds.join(", ") + ")" : "") + ". Card film_reply.");
    } else if (q.kind === "focus_film") {
      var fsk = Array.isArray(q.skills) ? q.skills.filter(str) : [];
      // the wrong answers as the item ids a beat may show (a beat takes "c9", never "c9#hlra")
      var fwr = [];
      (Array.isArray(q.wrong) ? q.wrong.filter(str) : []).forEach(function (v) { var b0 = baseItem(v); if (fwr.indexOf(b0) < 0) fwr.push(b0); });
      lines.push("   A SHORT film made for this child in \"films\" (\"for\": \"child\", \"request\": this id), only on " +
        (fsk.length ? fsk.join(", ") : "the skills not known yet") + ": 3-" + (typeof q.beats === "number" ? q.beats : FOCUS_BEATS) +
        " beats, at most 60 words a beat. Beat 1: say kindly what was written (" + (fwr.length ? "wrong alone: " + fwr.join(", ") + "; " : "") +
        "the «wrote … for …» lines under Progress) and why it is an easy mix-up; speak to the child warmly, never \"you were wrong\". " +
        "Then show the right way with the lesson's items (new items of this reply may be shown; item ids without the #… part), " +
        "name the trap, end with one encouraging line. Never the child's name. Card film_reply.");
      if (info) fsk.forEach(function (sid) { if (!shown[sid]) { shown[sid] = true; lines.push("   " + skillContext(info, sid)); } });
    } else if (q.kind === "read") {
      var ph = Array.isArray(q.photos) ? q.photos.filter(str) : [];
      var its = Array.isArray(q.items) ? q.items.filter(str) : [];
      var key = Array.isArray(q.key) ? q.key.filter(function (r) { return isObj(r) && str(r.item); }) : [];
      var sheetName = str(q.code) ? q.code : (q.sheet || "");
      var att = ph.length ? ph.length + " photo(s) (" + ph.join(", ") + ")" : "the photos";
      if (!key.length) {
        lines.push("   Sheet " + sheetName + ": the parent attaches " + att +
          " in the chat. Mark " + (its.length ? "items " + its.join(", ") : "every item") + ": one event per item in \"events\".");
      } else {
        lines.push("   Sheet " + sheetName + " (code at the foot of each page): the parent attaches " + att + " in the chat. " +
          "The photos show sheet numbers " + key.map(function (r) { return typeof r.n === "number" ? String(r.n) : "?"; }).join(", ") +
          ". Read the child's handwriting next to each number and compare it with the key below: one event per item in \"events\", " +
          "score out of max (a point for each blank, box or row right), \"replaces\" = the id after →. An answer left empty (nothing written, no box ticked) can be read: its event has score 0. An answer you cannot read (a scribble, cut off, too dark): no event; name its number in this answer's note.");
        lines.push("   Key (number. item · skill · kind: expected answer → replaces):");
        key.forEach(function (r) {
          lines.push("   " + (typeof r.n === "number" ? r.n : "?") + ". " + r.item + " · " + (r.skill || "?") + " · " + (r.type || "?") + ": " +
            (str(r.answer) ? headCp(plain(r.answer), 400) : "(see the sheet)") + (str(r.replaces) ? " → " + r.replaces : ""));
        });
      }
    } else if (q.kind === "fix") {
      var cnt = typeof q.count === "number" ? q.count : 0;
      lines.push("   " + (cnt ? cnt + " items" : "Parts of the lesson") + " could not be used. Send the corrected items (same ids) in a patch.");
      if (str(q.text)) q.text.split("\n").slice(0, 12).forEach(function (l) { lines.push("   " + headCp(l, 300)); });
    }
    return lines;
  }

  function digest(state, now, opts) {
    opts = opts || {};
    var S = norm(state), ms = nowMs(now), tz = tzOf(opts), today = dayOf(ms, tz), info = survey(S, ms);
    var reqs = Array.isArray(opts.requests) ? opts.requests : requests(state, now, opts);
    var out = ["# Progress from the Study Loop app (" + dayText(today) + ")"];
    var c = S.child, bits = [];
    bits.push(GENDER[c.gender] || "a child");
    // child.lang is the language of the app's pages (Settings), not what the child speaks: the lesson says that
    if (str(c.lang)) bits.push("parent reads " + (LANGS[c.lang] || c.lang));
    var ed = parseDay(c.exam_date);
    if (ed !== null) {
      var dd = ed - today;
      bits.push(dd > 1 ? "exam on " + dayText(ed) + ", in " + dd + " days" : dd === 1 ? "exam tomorrow (" + dayText(ed) + ")" :
        dd === 0 ? "exam today" : "exam was on " + dayText(ed));
    }
    out.push("Child: " + bits.join(" · ") + ".");
    var last = null;
    S.requests.forEach(function (q) { if (q.kind === "done") { var t = E().parseTime(q.t); if (t !== null && (last === null || t > last)) last = t; } });
    var count = 0;
    S.events.forEach(function (ev) {
      var t = E().parseTime(ev.t);
      if (t !== null && t <= ms && (last === null || t > last) && (ev.status === undefined || ev.status === "final")) count++;
    });
    out.push((last === null ? "Answers so far: " : "Answers since your last reply (" + dayText(dayOf(last, tz)) + "): ") + count +
      ". Marks old → new: ✓ right alone · ✗ wrong alone · h✓ h✗ with help.");
    info.forEach(function (x) {
      var L = x.L;
      out.push("");
      out.push("## " + L.id + " (version " + (L.version || "?") + "): " + plain(L.title || ""));
      out.push("Item ids in use: " + idRuns(x.itemIds) + (vowelled(L) ? ". Its texts carry full vowel marks (left out on this page)." : ""));
      if (!x.eff.length) { out.push("Not played yet."); return; }
      x.skillIds.forEach(function (sid) {
        var st = x.status[sid], att = attemptsOf(x, sid);
        var line = "- " + sid + " " + skillName(x, sid) + ": " + statusText(st);
        if (att.length) line += ". " + marks(att);
        out.push(line);
        if (st && st.state === "gap") {
          var wrong = att.filter(function (ev) { return E().isAlone(ev) && !E().isRight(ev); }).slice(-3);
          if (wrong.length) {
            out.push("  wrong alone: " + wrong.map(function (ev) {
              var t = E().parseTime(ev.t);
              return ev.item + " (" + ev.component + (t !== null ? ", " + dayText(dayOf(t, tz)).slice(5) : "") + ")" + noteText(ev);
            }).join(" · "));
          }
        }
      });
    });
    out.push("");
    if (!reqs.length) out.push("## What the app needs: nothing now. Reply with a short note for the parent only.");
    else {
      out.push("## What the app needs (answer each one in \"answers\")");
      var byId = Object.create(null);
      info.forEach(function (x) { byId[x.L.id] = x; });
      var shown = Object.create(null); // a skill's context lines are given once (lesson + skill)
      reqs.forEach(function (q, i) {
        var lid = str(q.lesson) ? q.lesson : "", sh = shown[lid] || (shown[lid] = Object.create(null));
        out = out.concat(requestLines(q, i + 1, byId[q.lesson] || null, S, ms, tz, sh));
      });
    }
    return out.join("\n");
  }

  // ------------------------------------------------------------ sync object, paste text, file

  function make(state, now, opts) {
    opts = opts || {};
    var S = norm(state), ms = nowMs(now), created = E().fmtTime(ms);
    var reqs = requests(state, now, opts);
    var events = S.events.map(clone);
    // opts.device: a random word kept by this phone (screens.js), so two phones that send the same history in the same
    // second (no answers yet, or one backup restored on both) never share an id (the laptop would keep only one)
    var id = str(opts.id) ? opts.id : "s-" + hash12(created + "|" + events.length + "|" +
      (events.length ? events[events.length - 1].id : "") + "|" + reqs.map(function (q) { return q.id; }).join(",") +
      (str(opts.device) ? "|" + opts.device : ""));
    var sync = {
      slk: 1, kind: "sync", from: "app", id: id, created: created, in_reply_to: null,
      child: { gender: S.child.gender, exam_date: S.child.exam_date, lang: S.child.lang },
      lessons: S.lessons.map(function (L) { return { id: L.id, version: str(L.version) ? L.version : null }; }),
      events: events,
      requests: reqs,
      answers: [], new_lessons: [], note: null,
      digest: digest(state, now, { tzOffsetMinutes: tzOf(opts), registry: opts.registry, requests: reqs })
    };
    if (isObj(opts.snapshot)) sync.snapshot = clone(opts.snapshot);
    return sync;
  }

  var HEAD = {
    ar: "رسالة من تطبيق «حلقة المراجعة» إلى مساعدي. أرسل لي جوابك كاملًا.",
    fr: "Un message de l'application Study Loop pour mon assistant. Envoie-moi ta réponse complète.",
    en: "A message from the Study Loop app for my assistant. Please send me your whole answer."
  };

  // The cards the requests need, cut out of SLK.cards.all (generated by `slk.py card --all`): the first card
  // carries the rules common to every card, as `slk.py card <names>` prints them.
  function cardsFor(names, cards) {
    var all = isObj(cards) && typeof cards.all === "string" ? cards.all : "";
    var blocks = Object.create(null), shared = "";
    all.split("\n\n").forEach(function (b) {
      var m = /^## ([^ \n]+) /.exec(b);
      if (!m) return;
      var lines = b.split("\n");
      lines = lines.map(function (l) {
        if (l.indexOf("fields: ") !== 0) return l;
        var at = l.indexOf(". ITEMS: ");
        if (at >= 0) { if (!shared) shared = l.slice(at + 2); return l.slice(0, at); }
        return l;
      });
      blocks[m[1]] = lines;
    });
    var out = [];
    names.forEach(function (n, i) {
      var lines = blocks[n];
      if (!lines) {
        var sp = SLK.specs && has(SLK.specs, n) ? SLK.specs[n] : null;
        if (sp && typeof sp.card === "string") out.push("## " + n + "\n" + trim(sp.card));
        return;
      }
      lines = lines.slice();
      if (i === 0 && shared) lines = lines.map(function (l) { return l.indexOf("fields: ") === 0 ? l + ". " + shared : l; });
      out.push(lines.join("\n"));
    });
    return out.join("\n\n");
  }

  function cardNames(reqs) {
    var names = [];
    function add(n) { if (str(n) && names.indexOf(n) < 0) names.push(n); }
    reqs.forEach(function (q) {
      if (q.kind === "reteach") { add("fact"); add(q.component); }
      else if (q.kind === "items") add(q.component);
    });
    return names;
  }

  var LANG_WORD = { ar: "Arabic", fr: "French", en: "English" };

  // The lesson format card as the paste text shows it: an assistant with no tools reads it cold, so the line about
  // running slk.py goes (one cold reply apologised for not running it), and the head says a patch is enough.
  var LESSON_HEAD = "LESSON FILE (only for a whole new lesson; new items go in the patch of point 4):";
  var LESSON_EXAMPLE_ID = "\"id\":\"dz/3ap/history/t1-d1\"", LESSON_NEW_ID = "\"id\":\"<country>/<grade>/<subject>/<new unit>\"";
  function lessonCard(lf) {
    var lines = lf.split("\n").filter(function (l) { return l.indexOf("slk.py") < 0; });
    if (lines.length && lines[0].indexOf("LESSON FILE:") === 0) lines[0] = LESSON_HEAD;
    // the example id must not be an installed lesson's id: a whole lesson written from it would land on that lesson
    return lines.join("\n").split(LESSON_EXAMPLE_ID).join(LESSON_NEW_ID);
  }

  // The card for films in a reply (`slk.py card film_reply` prints the same text, tools/slk_exchange.py FILM_REPLY).
  // The example's inner objects carry no "slk": the reader must never take them for an answer in a pasted-back message.
  var FILM_REPLY = [
    "## film_reply (films in your reply)",
    "Add \"films\" (at most 2) to the reply object {\"slk\":1,\"kind\":\"sync\",\"from\":\"assistant\",…}. A film = an outline (beats in teaching order, each one line of intent + 0-3 item ids) + a narration (the words spoken over each beat, same ids):",
    "\"films\":[{\"kind\":\"film\",\"for\":\"child\",\"request\":\"<request id>\",\"outline\":{\"lesson\":\"<lesson id>\",\"title\":\"…\",\"beats\":[{\"id\":\"b1\",\"intent\":\"…\",\"items\":[\"a1\"]},{\"id\":\"b2\",\"intent\":\"…\",\"items\":[\"n1\"]},{\"id\":\"b3\",\"intent\":\"…\",\"items\":[]}]},\"narration\":{\"beats\":[{\"id\":\"b1\",\"text\":\"…\"},{\"id\":\"b2\",\"text\":\"…\"},{\"id\":\"b3\",\"text\":\"…\"}]}}]",
    "- \"for\": \"lesson\" = the lesson film (6-10 beats, every skill); \"child\" = a short film on the request's skills only (3-5 beats).",
    "- intent: one line (≤ 120 letters) for the parent, in their language. items: ids in use, or new items of this same reply; [] = a title or recap card.",
    "- text: 1-4 short sentences (≤ 60 words) in the lesson's language (Arabic fully vowelled), saying what the screen shows; a child film speaks to the child, kindly; numbers as digits.",
    "- Narrate every beat. No \"mode\", \"effect\" or \"custom\"; never a child's name."
  ].join("\n");
  function isFilmReq(q) { return isObj(q) && (q.kind === "film" || q.kind === "focus_film"); }

  function pasteText(sync, lang, opts) {
    opts = opts || {};
    lang = HEAD[lang] ? lang : "en";
    var reqs = Array.isArray(sync.requests) ? sync.requests : [];
    var cards = opts.cards !== undefined ? opts.cards : SLK.cards;
    var names = cardNames(reqs);
    var hasRead = reqs.some(function (q) { return q.kind === "read"; });
    var hasFilm = reqs.some(isFilmReq);
    var lines = [
      HEAD[lang],
      "",
      "To the assistant: a parent's child practises school lessons in the Study Loop app. The app has no AI; you are the parent's assistant. Nothing needs installing.",
      "1. Read the progress below, then do every numbered request under \"What the app needs\". If one is impossible, say why in its answer.",
      "2. Reply with ONE json code block (between lines of three backticks) holding only this object (same keys; fill the lists):",
      "{\"slk\":1,\"kind\":\"sync\",\"from\":\"assistant\",\"in_reply_to\":\"" + (sync.id || "") + "\",\"answers\":[{\"request\":\"<request id>\",\"done\":true,\"note\":\"…\"}],\"new_lessons\":[],\"events\":[],\"note\":\"…\"}",
      "3. answers: one per request, with its id; \"done\": false if you could not do it. The parent sees its note too: write it as point 7 says.",
      "4. new_lessons: new items go in a patch {\"extends\":\"<lesson id>\",\"items\":[…]}: only new items, ids not in \"Item ids in use\", each written exactly as its card below says (add \"skills\" only for a new skill).",
      hasRead ? "5. events: for a \"read\" request, one per item you can read on the photos (an empty answer too: score 0): {\"lesson\":\"…\",\"skill\":\"…\",\"item\":\"<item id>\",\"score\":1,\"max\":1,\"support\":\"none\",\"replaces\":\"<id after →>\"} (support \"read_aloud\" or \"oral_only\" only if that box is ticked on the sheet). Never guess an answer you cannot read." :
        "5. events: leave it [] (it is only for marking photos).",
      "6. Write items in the lesson's language and style, Western digits 0-9, instructions in the first person; never a child's name.",
      "7. note: 1-3 short sentences for the parent, in " + LANG_WORD[lang] + ", plain words, speaking to the parent in the plural (no field names; only what the photos or the progress show).",
      "8. The parent copies your whole reply back into the app; a few words outside the code block are fine."
    ];
    if (hasFilm) lines.push("9. films: for a film request, add \"films\" to the object as the card film_reply below shows (its \"request\": the request id), and answer the request in \"answers\" too.");
    lines.push("", "--- Progress ---", typeof sync.digest === "string" ? sync.digest : "");
    if (names.length || hasFilm) lines.push("", "--- Cards: how to write each kind of item ---");
    if (names.length) {
      var lf = isObj(cards) && typeof cards.lesson === "string" ? cards.lesson : "";
      if (lf) lines.push(lessonCard(lf), "");
      lines.push(cardsFor(names, cards));
    }
    if (hasFilm) { if (names.length) lines.push(""); lines.push(FILM_REPLY); }
    var data = { slk: 1, kind: "sync", from: "app", id: sync.id, created: sync.created, child: sync.child,
      lessons: sync.lessons, requests: reqs.map(function (q) {
        var o = {};
        Object.keys(q).forEach(function (k) { if (k !== "text" && k !== "derived" && k !== "t") o[k] = q[k]; });
        return o;
      }), events: Array.isArray(sync.events) ? sync.events.length + " answers, summarised above" : "none" };
    lines.push("", "--- App data ---", "```json", JSON.stringify(data), "```");
    return lines.join("\n");
  }

  function fileText(sync) { return JSON.stringify(sync); }

  function fileBytes(sync, photos) {
    var files = [{ path: "sync.json", data: fileText(sync) }];
    Object.keys(photos || {}).sort().forEach(function (p) { files.push({ path: p, data: photos[p] }); });
    return SLK.pack.zip(files);
  }

  // ------------------------------------------------------------ the forgiving reader

  var SMART_OPEN = "\u201c\u201d\u201e\u201f\u2033\uff02";
  var ODD_SPACE = "\u00a0\u2007\u202f\u3000";
  var ZERO_WIDTH = "\u200b\u200c\u200d\u2060\ufeff";

  // Smart quotes used as JSON quotes, odd spaces and zero-width marks outside strings. A straight quote inside a
  // string that a smart quote opened is kept as \" unless it closes the string (followed by : , } ] or the end).
  function fixQuotes(s) {
    var out = "", mode = 0, i = 0, n = s.length; // 0 outside, 1 in "…", 2 in a smart-opened string
    function closes(j) {
      var k = j + 1;
      while (k < n && " \t\r\n".indexOf(s.charAt(k)) >= 0) k++;
      return k >= n || ":,}]".indexOf(s.charAt(k)) >= 0;
    }
    for (; i < n; i++) {
      var c = s.charAt(i);
      if (mode === 0) {
        if (c === "\"") { mode = 1; out += c; }
        else if (SMART_OPEN.indexOf(c) >= 0) { mode = 2; out += "\""; }
        else if (ODD_SPACE.indexOf(c) >= 0) out += " ";
        else if (ZERO_WIDTH.indexOf(c) >= 0) out += "";
        else out += c;
      } else if (c === "\\" && i + 1 < n) { out += c + s.charAt(i + 1); i++; }
      else if (mode === 1) { out += c; if (c === "\"") mode = 0; }
      else if ((c === "\"" || SMART_OPEN.indexOf(c) >= 0) && closes(i)) { out += "\""; mode = 0; }
      else if (c === "\"") out += "\\\"";
      else out += c;
    }
    return out;
  }

  // A text that ends before its object closes: cut after the last complete event, answer, lesson, skill or item and
  // close what is open. Never inside one of those, so a match item is not kept with 4 of its 5 pairs.
  var CUT_SAFE = { "events": 1, "answers": 1, "new_lessons": 1, "new_lessons/#/items": 1, "new_lessons/#/skills": 1,
    "items": 1, "skills": 1, "films": 1 };
  function closeCut(s) {
    var stack = [], inStr = false, esc = false, safe = -1, safeStack = null, strAt = -1, last = null, key = null;
    function path(st) { return st.slice(1).map(function (x) { return x.name; }).join("/"); }
    for (var i = 0; i < s.length; i++) {
      var c = s.charAt(i);
      if (inStr) {
        if (esc) esc = false;
        else if (c === "\\") esc = true;
        else if (c === "\"") { inStr = false; last = s.slice(strAt, i); }
        continue;
      }
      if (c === "\"") { inStr = true; strAt = i + 1; }
      else if (c === ":") key = last;
      else if (c === ",") key = null;
      else if (c === "{" || c === "[") {
        var top = stack[stack.length - 1];
        stack.push({ ch: c, name: top && top.ch === "[" ? "#" : key === null ? "?" : key });
        key = null;
      } else if (c === "}" || c === "]") {
        if (!stack.length || (c === "}") !== (stack[stack.length - 1].ch === "{")) return null;
        var shut = stack.pop();
        key = null;
        if (!stack.length) return null; // the object closed: not cut off
        var where = path(stack);
        if ((c === "}" && shut.name === "#" && CUT_SAFE[where]) || (c === "]" && CUT_SAFE[where ? where + "/" + shut.name : shut.name])) {
          safe = i + 1; safeStack = stack.slice();
        }
      }
    }
    if (!stack.length || safe < 0) return null;
    var tail = "";
    for (var k = safeStack.length - 1; k >= 0; k--) tail += safeStack[k].ch === "{" ? "}" : "]";
    return s.slice(0, safe) + tail;
  }

  // Hostile input (plan §15.3): nesting deeper than this is refused before parsing (a deep reply overflowed the stack),
  // and only so many places in one text are tried (each "{"slk": used to be parsed on its own: minutes for 18 KB).
  var MAX_DEPTH = 64, MAX_TRIES = 12;
  function tooDeep(s) {
    var d = 0, inStr = false, esc = false;
    for (var i = 0; i < s.length; i++) {
      var c = s.charAt(i);
      if (inStr) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === "\"") inStr = false; continue; }
      if (c === "\"") inStr = true;
      else if (c === "{" || c === "[") { if (++d > MAX_DEPTH) return true; }
      else if (c === "}" || c === "]") d--;
    }
    return false;
  }

  function noTrailingCommas(s) {
    var out = "", inStr = false, esc = false;
    for (var i = 0; i < s.length; i++) {
      var c = s.charAt(i);
      if (inStr) { out += c; if (esc) esc = false; else if (c === "\\") esc = true; else if (c === "\"") inStr = false; continue; }
      if (c === "\"") { inStr = true; out += c; continue; }
      if (c === ",") {
        var j = i + 1;
        while (j < s.length && " \t\r\n".indexOf(s.charAt(j)) >= 0) j++;
        if (j < s.length && (s.charAt(j) === "}" || s.charAt(j) === "]")) continue;
      }
      out += c;
    }
    return out;
  }

  // whole-text parse only (trailing commas allowed)
  function whole(t) {
    t = SLK.lesson.trim(t);
    if (!t || tooDeep(t)) return null;
    try { return { value: JSON.parse(t), commas: false }; } catch (e) { /* try without trailing commas */ }
    var f = noTrailingCommas(t);
    if (f === t) return null;
    try { return { value: JSON.parse(f), commas: true }; } catch (e2) { return null; }
  }

  var REPLYISH = ["answers", "new_lessons", "requests", "items", "events", "films"];
  function filled(v) { return Array.isArray(v) ? v.length > 0 : isObj(v); }
  // the app's own message, as it was sent (nothing added by an assistant)
  function ownMessage(v) {
    return v.from === "app" && !isObj(v.snapshot) && !(Array.isArray(v.events) && v.events.length) && !filled(v.answers) &&
      !filled(v.new_lessons) && !filled(v.films);
  }
  // the reply form printed in the app's own instruction lines (point 2), not filled in yet
  function template(v) {
    return v.from === "assistant" && Array.isArray(v.answers) &&
      v.answers.some(function (a) { return isObj(a) && a.request === "<request id>"; });
  }
  // 3: an answer, a lesson or a file with "slk" · 2: the app's own message (or its reply form) · 1: reply-shaped,
  // no "slk"
  function good(v) {
    if (!isObj(v)) return 0;
    if (has(v, "slk")) return ownMessage(v) || template(v) ? 2 : 3;
    return REPLYISH.some(function (k) { return has(v, k); }) ? 1 : 0;
  }

  // The first answer with "slk" wins; the app's own message (quoted before the answer) only when nothing else is there.
  function read(input) {
    if (isObj(input)) return { ok: true, value: clone(input), repairs: [], error: null };
    if (typeof input !== "string") return { ok: false, value: null, repairs: [], error: "unreadable" };
    var s = input.replace(/^﻿/, "");
    if (!SLK.lesson.trim(s)) return { ok: false, value: null, repairs: [], error: "empty" };
    var regions = [{ text: s, how: null }];
    var fence = /(```|~~~)[^\n]*\n([\s\S]*?)(\n?\1|$)/g, m, blocks = [];
    while ((m = fence.exec(s)) !== null && blocks.length < MAX_TRIES) {
      blocks.push(m[2]);
      regions.push({ text: m[2], how: "fenced" });
      if (m[0].length === 0) fence.lastIndex++;
    }
    if (blocks.length > 1) regions.push({ text: blocks.join(""), how: "joined_blocks" });
    var re = /\{[ \t\n\r]*["“”]slk["“”][ \t\n\r]*:/g, starts = 0;
    while ((m = re.exec(s)) !== null && starts < MAX_TRIES) {
      var start = m.index;
      starts++;
      var end = -1, depth = 0, inStr = false, esc = false;
      for (var i = start; i < s.length; i++) {
        var c = s.charAt(i);
        if (inStr) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === "\"") inStr = false; continue; }
        if (c === "\"") inStr = true;
        else if (c === "{") depth++;
        else if (c === "}") { depth--; if (depth === 0) { end = i; break; } }
      }
      var text = end >= 0 ? s.slice(start, end + 1) : s.slice(start).replace(/\n?(```|~~~)[\s\S]*$/, "");
      regions.push({ text: text, how: "around_text" });
    }
    var own = null, best = null;
    for (var r = 0; r < regions.length; r++) {
      var reg = regions[r], reps = reg.how ? [reg.how] : [], got = whole(reg.text);
      if (!got) {
        var fq = fixQuotes(reg.text);
        if (fq !== reg.text) { got = whole(fq); if (got) reps.push("smart_quotes"); }
        if (!got) {
          var cut = closeCut(fq);
          if (cut !== null) { got = whole(cut); if (got) { if (fq !== reg.text) reps.push("smart_quotes"); reps.push("cut_off"); } }
        }
      }
      if (!got) continue;
      if (got.commas) reps.push("trailing_commas");
      var g = good(got.value);
      if (g === 3) return { ok: true, value: got.value, repairs: reps, error: null };
      if (g === 2 && !own) own = { ok: true, value: got.value, repairs: reps, error: null };
      if (g === 1 && !best) best = { ok: true, value: got.value, repairs: reps.concat(["no_slk"]), error: null };
    }
    return own || best || { ok: false, value: null, repairs: [], error: "unreadable" };
  }

  // ------------------------------------------------------------ plan (what applying would do)

  function cmpSemver(a, b) {
    var pa = String(a).split(/[.+-]/), pb = String(b).split(/[.+-]/);
    for (var i = 0; i < 3; i++) {
      var x = parseInt(pa[i], 10) || 0, y = parseInt(pb[i], 10) || 0;
      if (x !== y) return x < y ? -1 : 1;
    }
    return 0;
  }
  var SEMVER = /^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$/;
  function bump(v) {
    var m = /^([0-9]+)\.([0-9]+)\.([0-9]+)/.exec(String(v || ""));
    return m ? m[1] + "." + m[2] + "." + (parseInt(m[3], 10) + 1) : "1.0.1";
  }

  function loadLesson(L, opts) {
    var o = {};
    if (typeof opts.check === "function") o.check = opts.check;
    else if (opts.check !== false && SLK.kit && typeof SLK.kit.check === "function" && !opts.registry) o.check = SLK.kit.check;
    return SLK.lesson.load(L, opts.registry || SLK.specs || {}, o);
  }

  // A lesson from the reply: merged into the installed one by item id when its id (or "extends") is installed.
  function planLesson(src, view, opts, P, idx) {
    var where = "new_lessons[" + idx + "]";
    if (typeof src === "string") { var rr = read(src); src = rr.ok ? rr.value : null; }
    if (!isObj(src)) { P.problems.push(where + ": not a lesson object"); return; }
    var target = str(src.extends) ? src.extends : str(src.id) ? src.id : null;
    var base = null;
    view.lessons.forEach(function (L) { if (L.id === target) base = L; });
    if (!base && str(src.extends)) {
      P.problems.push(where + ": the lesson \"" + src.extends + "\" it extends is not on this device; send the whole lesson, or extend one of: " +
        view.lessons.map(function (L) { return L.id; }).join(", "));
      return;
    }
    if (base && !str(src.extends) && str(src.title) && str(base.title) && plain(src.title) !== plain(base.title)) {
      P.problems.push(where + ": the id \"" + base.id + "\" is already the lesson \"" + headCp(plain(base.title), 60) +
        "\" on this device. Give a new lesson its own id, or send only new items with \"extends\": \"" + base.id + "\"");
      return;
    }
    var merged, added = [], changed = [], isNew = !base, newSkills = 0, clash = [];
    if (base) {
      merged = clone(base);
      var pos = Object.create(null);
      merged.items.forEach(function (it, i) { if (isObj(it) && str(it.id)) pos[it.id] = i; });
      var skillIds = Object.create(null);
      merged.skills.forEach(function (s) { if (isObj(s) && str(s.id)) skillIds[s.id] = true; });
      (Array.isArray(src.skills) ? src.skills : []).forEach(function (s) {
        if (isObj(s) && str(s.id) && !skillIds[s.id]) { merged.skills.push(clone(s)); skillIds[s.id] = true; newSkills++; }
      });
      (Array.isArray(src.items) ? src.items : []).forEach(function (it) {
        if (!isObj(it)) { merged.items.push(it); added.push(null); return; }
        var id = typeof it.id === "number" ? String(it.id) : it.id;
        if (str(id) && id in pos) {
          var old = merged.items[pos[id]];
          if (isObj(old) && old.type !== it.type) {
            // the child's answers point at this id: another kind of question must not take its place
            clash.push(id);
            P.problems.push(where + ": item \"" + id + "\" is already a " + old.type + " item in " + base.id + "; give your " +
              (str(it.type) ? it.type : "new") + " item a new id");
            return;
          }
          if (SLK.util.deepEqual(old, it)) return;
          merged.items[pos[id]] = clone(it); changed.push(id);
        } else { merged.items.push(clone(it)); added.push(str(id) ? id : null); if (str(id)) pos[id] = merged.items.length - 1; }
      });
      if (!added.length && !changed.length && !newSkills) return; // nothing new: no new version
      merged.version = str(src.version) && SEMVER.test(src.version) && cmpSemver(src.version, base.version) > 0 ? src.version : bump(base.version);
      merged.extends = base.extends === undefined ? null : base.extends;
    } else {
      merged = clone(src);
      if (merged.extends !== undefined && !str(merged.extends)) merged.extends = null;
      (Array.isArray(merged.items) ? merged.items : []).forEach(function (it) { added.push(isObj(it) && str(it.id) ? it.id : null); });
    }
    var r = loadLesson(merged, opts);
    if (!r.ok || !r.lesson) {
      P.problems.push(where + ": the lesson could not be used. " + (SLK.lesson.fixRequest(r) || "It is not a lesson object.").split("\n").join(" "));
      return;
    }
    var acc = Object.create(null);
    r.accepted.forEach(function (id) { acc[id] = true; });
    var L = r.lesson;
    if (!str(L.id)) L.id = SLK.kit && SLK.kit.lessonKey ? SLK.kit.lessonKey(L) : "local/untitled/" + hash12(L.title || "lesson");
    var rec = { id: L.id, version: str(L.version) ? L.version : "0.0.0", isNew: isNew, lesson: L,
      added: added.filter(function (id) { return id !== null && acc[id]; }),
      changed: changed.filter(function (id) { return acc[id]; }),
      rejected: r.rejected.map(function (x) { return x.id === null ? "#" + (x.index + 1) : x.id; }),
      fix: SLK.lesson.fixRequest(r) };
    if (!isNew) {
      // only the reply's own items count as rejected here (the installed ones were checked when they came)
      var mine = Object.create(null);
      added.concat(changed).forEach(function (id) { if (id !== null) mine[id] = true; });
      rec.rejected = rec.rejected.filter(function (id) { return mine[id] || id.charAt(0) === "#"; }).concat(clash);
    }
    // a new version only when something usable arrived; the rejected items are still listed for the fix request
    rec.store = isNew || rec.added.length > 0 || rec.changed.length > 0 || newSkills > 0;
    P.lessons.push(rec);
  }

  function planEvent(e, i, view, key, ms, opts, P, lessonsAfter, known) {
    var where = "events[" + i + "]";
    if (!isObj(e)) { P.rejectedEvents.push({ index: i, why: where + ": not an object" }); return; }
    var L = null, lid = str(e.lesson) ? e.lesson : lessonsAfter.length === 1 ? lessonsAfter[0].id : null;
    lessonsAfter.forEach(function (x) { if (x.id === lid) L = x; });
    if (!L) { P.rejectedEvents.push({ index: i, why: where + ": \"lesson\" must be one of " + lessonsAfter.map(function (x) { return x.id; }).join(", ") }); return; }
    var item = typeof e.item === "number" ? String(e.item) : e.item;
    if (!str(item)) { P.rejectedEvents.push({ index: i, why: where + ": \"item\" is missing (the item id from the request)" }); return; }
    var it = null;
    L.items.forEach(function (x) { if (isObj(x) && x.id === baseItem(item)) it = x; });
    var skill = str(e.skill) ? e.skill : it ? it.skill : null;
    var okSkill = L.skills.some(function (s) { return isObj(s) && s.id === skill; });
    if (!okSkill) { P.rejectedEvents.push({ index: i, why: where + ": \"skill\" must be a skill id of " + L.id }); return; }
    var comp = str(e.component) ? e.component : it ? it.type : null;
    if (!str(comp)) { P.rejectedEvents.push({ index: i, why: where + ": \"item\" " + item + " is not in " + L.id + "; give \"component\" too" }); return; }
    var max = typeof e.max === "number" && isFinite(e.max) && e.max > 0 ? e.max : 1;
    if (typeof e.score !== "number" || !isFinite(e.score)) { P.rejectedEvents.push({ index: i, why: where + ": \"score\" must be a number from 0 to max" }); return; }
    var t = E().parseTime(e.t);
    var reg = regOf(opts);
    var rid = typeof e.replaces === "string" && /^e-[0-9a-z]{4,32}$/.test(e.replaces) ? e.replaces : null;
    if (rid === null && (e.replaces === undefined || e.replaces === null || e.replaces === "")) rid = waitingFor(known, L.id, item);
    if (rid !== null) {
      // a mark may correct a sheet waiting for marking, or one of the assistant's own marks; never the child's answers
      var target = known[rid];
      if (!target || !(target.status === "waiting" || target.by === "assistant")) {
        P.rejectedEvents.push({ index: i, why: where + ": \"replaces\" may only name a mark waiting for marking (from a " +
          "read request) or one of your own marks; leave it out to add a mark" });
        return;
      }
    }
    var score = Math.max(0, Math.min(max, e.score));
    var support = E().SUPPORT.indexOf(e.support) >= 0 ? e.support : "none";
    var ev = {
      // the same mark sent again (in a reply that differs elsewhere) keeps its id, so it is not recorded twice
      id: typeof e.id === "string" && /^e-[0-9a-z]{4,32}$/.test(e.id) ? e.id :
        "e-" + hash12("mark|" + JSON.stringify([L.id, item, skill, comp, score, max, support, typeof e.t === "string" ? e.t : "", rid || ""])),
      t: t !== null && t <= ms + DAY ? E().fmtTime(t) : E().fmtTime(ms),
      lesson: L.id, skill: skill, item: item, component: comp,
      score: score, max: max,
      support: support,
      response: E().RESPONSE.indexOf(e.response) >= 0 ? e.response : answerOf(comp, reg),
      where: e.where === "school" ? "school" : "paper", by: "assistant", status: "final"
    };
    if (rid !== null) ev.replaces = rid;
    if (typeof e.note === "string" && trim(e.note)) ev.note = headCp(trim(e.note), 200);
    var v = E().validate(ev);
    if (!v.valid) { P.rejectedEvents.push({ index: i, why: where + ": " + v.errors.map(function (x) { return x.path + " " + x.rule; }).join(", ") }); return; }
    P.events.push(ev);
  }

  // a mark sent without "replaces" for an item of a photographed sheet takes the waiting mark of that item (the
  // newest one; also when another mark replaced it already, so the same mark resent keeps the same id)
  function waitingFor(known, lid, item) {
    var best = null, bt = null, base = null, bbt = null, nBase = 0, bases = Object.create(null);
    Object.keys(known).forEach(function (id) {
      var w = known[id];
      if (w.status !== "waiting" || w.lesson !== lid || !str(w.item)) return;
      var t = E().parseTime(w.t);
      t = t === null ? -1 : t;
      if (w.item === item) { if (best === null || t > bt || (t === bt && id > best)) { best = id; bt = t; } }
      else if (baseItem(w.item) === baseItem(item) && item.indexOf("#") < 0) {
        if (!bases[w.item]) { bases[w.item] = true; nBase++; }
        if (base === null || t > bbt || (t === bbt && id > base)) { base = id; bbt = t; }
      }
    });
    return best !== null ? best : nBase === 1 ? base : null;
  }

  function emptyPlan(kind, key) {
    return { kind: kind, key: key, already: false, lessons: [], events: [], rejectedEvents: [], duplicates: 0,
      close: [], open: [], requests: [], problems: [], films: [], note: null, notes: [], done: null, cut: false, fix: "",
      counts: { lessons_new: 0, lessons_updated: 0, items_added: 0, items_changed: 0, items_rejected: 0,
        events_added: 0, events_rejected: 0, answered: 0, still_open: 0, films: 0, films_rejected: 0 } };
  }

  // A note for the parent is cut after this many code points. Vowelled Arabic takes about twice the code points of
  // plain text: a cold re-teach explanation of 450 letters was 703 code points and lost its last sentence at 600.
  var NOTE_MAX = 1200;

  // one line saying what to change, from a film check result (SLK.film.outline / narration), or null when it is fine
  function filmError(res) {
    var e = res.errors.length ? res.errors[0] : res.rejected.length && res.rejected[0].errors.length ? res.rejected[0].errors[0] : null;
    if (e) return (e.path ? e.path + ": " : "") + e.fix + (e.got && e.got !== "nothing" ? " (got " + e.got + ")" : "");
    return res.ok ? null : "it could not be read";
  }

  // the skills a film shows: those of its beats' items, in order
  function beatSkills(o, L) {
    var items = Object.create(null), out = [];
    L.items.forEach(function (it) { if (isObj(it) && str(it.id) && !items[it.id]) items[it.id] = it; });
    o.beats.forEach(function (b) {
      b.items.forEach(function (id) { var sk = items[id] && items[id].skill; if (str(sk) && out.indexOf(sk) < 0) out.push(sk); });
    });
    return out;
  }

  // A beat's item written as a variant id ("c9#hlra", copied from the wrong answers) shows its item ("c9") when the
  // lesson has that item and no item with the whole id. Returns the outline (a copy when something changed).
  function baseBeatItems(o, L) {
    if (!isObj(o) || !Array.isArray(o.beats)) return o;
    var ids = Object.create(null), changed = false;
    L.items.forEach(function (it) { if (isObj(it) && str(it.id)) ids[it.id] = true; });
    var beats = o.beats.map(function (b) {
      if (!isObj(b) || !Array.isArray(b.items)) return b;
      var items = b.items.map(function (id) {
        if (typeof id !== "string" || id.indexOf("#") < 0 || ids[id] || !ids[baseItem(id)]) return id;
        changed = true;
        return baseItem(id);
      });
      return changed ? Object.assign({}, b, { items: items }) : b;
    });
    return changed ? Object.assign({}, o, { beats: beats }) : o;
  }

  // Films in a reply ("films", at most 2): each is checked like a film file (SLK.film.outline, SLK.film.narration) against
  // the lesson as it will be after this reply (its new items may be shown). "for": "child" → at most 6 beats of at most
  // 60 words, "lesson" → at most 12; never creative ("mode": "creative" or "custom" beats need the parent's yes in the
  // film screen); no film for the child while the parent turned them off (opts.focusFilms false). An accepted film
  // answers the request it names (only that one: a named request already answered or unknown closes nothing), else
  // (no "request") the open one of its kind for that lesson; one film per request. A refused one is one fix line.
  function planFilms(src, P, after, openNow, byReq, opts, close, closed) {
    var list = Array.isArray(src.films) ? src.films : isObj(src.films) ? [src.films] : [];
    var used = Object.create(null); // request id -> the film of this reply that answers it
    list.forEach(function (f, i) {
      var where = "films[" + i + "]";
      function refuse(msg) { P.problems.push(where + ": " + msg); P.counts.films_rejected++; }
      if (i >= MAX_FILMS) return refuse("at most " + MAX_FILMS + " films in one reply; send this one in your next reply");
      if (!isObj(f) || !isObj(f.outline) || !isObj(f.narration)) {
        return refuse("write a film as {\"kind\":\"film\",\"for\":\"lesson\" or \"child\",\"request\":\"<request id>\",\"outline\":{…},\"narration\":{…}}");
      }
      if (!SLK.film || typeof SLK.film.outline !== "function") return refuse("this app cannot read films yet");
      var named = str(f.request);
      var q = named && byReq[f.request] && isFilmReq(byReq[f.request]) ? byReq[f.request] : null;
      var fr = f["for"] === "lesson" || f["for"] === "child" ? f["for"] : q ? (q.kind === "focus_film" ? "child" : "lesson") : null;
      if (!fr) return refuse("write \"for\": \"lesson\" (the lesson film) or \"child\" (the film made for the child)");
      if (fr === "child" && opts.focusFilms === false) {
        return refuse("the parent turned films for the child off: send no film with \"for\": \"child\"");
      }
      if (q && (q.kind === "focus_film") !== (fr === "child")) {
        return refuse("request " + q.id + " asks for " + (q.kind === "focus_film" ? "a film made for the child: write \"for\": \"child\"" : "the lesson film: write \"for\": \"lesson\""));
      }
      var lid = str(f.outline.lesson) ? trim(f.outline.lesson) : q && str(q.lesson) ? q.lesson : null, L = null;
      after.forEach(function (x) { if (x.id === lid) L = x; });
      if (!L) {
        return refuse("the outline's \"lesson\" must be a lesson on this device or in this reply (" +
          after.map(function (x) { return x.id; }).join(", ") + ")" + (lid ? ", not " + lid : ""));
      }
      if (q && str(q.lesson) && q.lesson !== L.id) return refuse("request " + q.id + " is for lesson " + q.lesson + ", not " + L.id);
      if (q && used[q.id] !== undefined) return refuse("films[" + used[q.id] + "] already answers request " + q.id + "; send one film per request");
      var o = SLK.film.outline(baseBeatItems(f.outline, L), { lesson: L, registry: opts.registry, kit: opts.kit });
      var oe = filmError(o);
      if (oe) return refuse("outline " + oe);
      var ob = o.outline;
      if (ob.mode === "creative" || ob.beats.some(function (b) { return b.effect === "custom" || has(b, "custom"); })) {
        return refuse("no \"mode\": \"creative\" and no \"custom\" beats in a film sent here (hand-made scenes need the parent's yes in the film screen); send a plain film");
      }
      var max = FILM_BEATS[fr];
      if (ob.beats.length > max) {
        return refuse("a " + (fr === "child" ? "film made for the child" : "lesson film") + " has at most " + max + " beats (this one has " +
          ob.beats.length + "); keep the strongest " + (fr === "child" ? "3-5" : "6-10"));
      }
      var n = SLK.film.narration(f.narration, { outline: ob });
      var ne = filmError(n);
      if (ne) return refuse("narration " + ne);
      var told = Object.create(null);
      n.narration.beats.forEach(function (b) { told[b.id] = true; });
      var silent = ob.beats.filter(function (b) { return !told[b.id]; }).map(function (b) { return b.id; });
      if (silent.length) return refuse("narrate every beat of the outline (no text for " + silent.join(", ") + ")");
      if (fr === "child") {
        var wordy = n.narration.beats.filter(function (b) { return SLK.film.words(b.text) > CHILD_WORDS; });
        if (wordy.length) {
          return refuse("a film made for the child has at most " + CHILD_WORDS + " words a beat (" + wordy.map(function (b) {
            return b.id + ": " + SLK.film.words(b.text);
          }).join(", ") + "); say less in each beat");
        }
      }
      if (!q && !named) {
        var want = fr === "child" ? "focus_film" : "film";
        openNow.forEach(function (x) { if (!q && x.kind === want && x.lesson === L.id && !closed[x.id] && used[x.id] === undefined) q = x; });
      }
      if (q) used[q.id] = i;
      P.films.push({ lesson: L.id, "for": fr, request: q ? q.id : null,
        skills: q && Array.isArray(q.skills) && q.skills.length ? q.skills.filter(str) : beatSkills(ob, L),
        outline: ob, narration: n.narration });
      if (q) close(q);
    });
  }

  function plan(reply, view, now, opts) {
    opts = opts || {};
    view = isObj(view) ? view : {};
    var ms = nowMs(now), V = {
      lessons: (Array.isArray(view.lessons) ? view.lessons : []).filter(function (L) { return isObj(L) && str(L.id) && Array.isArray(L.items) && Array.isArray(L.skills); }),
      events: (Array.isArray(view.events) ? view.events : []).filter(isObj),
      requests: (Array.isArray(view.requests) ? view.requests : []).filter(isObj),
      profile: isObj(view.profile) ? view.profile : {}
    };
    if (!isObj(reply)) return emptyPlan("unknown", null);
    var key = hash12(JSON.stringify(reply));
    var kind;
    if (reply.kind === "lesson" || (!has(reply, "kind") && Array.isArray(reply.items) && Array.isArray(reply.skills))) kind = "lesson";
    else if (reply.kind === "snapshot") kind = "backup";
    else if (reply.kind === "sync" || has(reply, "answers") || has(reply, "new_lessons") || has(reply, "events") || has(reply, "films")) {
      // the app's block that an assistant filled in (answers or lessons added, "from" left as it was) is an answer
      if (reply.from === "app" && !filled(reply.answers) && !filled(reply.new_lessons) && !filled(reply.films)) {
        kind = isObj(reply.snapshot) ? "backup" : Array.isArray(reply.events) && reply.events.length ? "app_file" : "own";
      }
      else kind = "reply";
    } else kind = "unknown";
    var P = emptyPlan(kind, key);
    P.cut = !!opts.cut;
    var prev = V.requests.filter(function (q) { return q.kind === "done" && q.reply === key; })[0];
    if (prev) {
      // pasted again: nothing changes, and the assistant's notes can be read again (they are kept with the record)
      P.already = true;
      P.note = str(prev.note) ? prev.note : null;
      P.notes = Array.isArray(prev.notes) ? prev.notes.filter(str) : [];
      return P;
    }
    if (kind === "unknown" || kind === "own") return P;

    var have = Object.create(null);
    V.events.forEach(function (ev) { if (str(ev.id)) have[ev.id] = true; });

    if (kind === "backup" || kind === "app_file") {
      var snap = reply.kind === "snapshot" ? reply : isObj(reply.snapshot) ? reply.snapshot : null;
      var evs = snap && Array.isArray(snap.events) ? snap.events : Array.isArray(reply.events) ? reply.events : [];
      evs.forEach(function (ev, i) {
        if (!isObj(ev)) { P.rejectedEvents.push({ index: i, why: "events[" + i + "]: not an object" }); return; }
        var v = E().validate(ev);
        if (!v.valid) { P.rejectedEvents.push({ index: i, why: "events[" + i + "]: " + v.errors.map(function (x) { return x.path + " " + x.rule; }).join(", ") }); return; }
        if (have[ev.id]) { P.duplicates++; return; }
        have[ev.id] = true;
        P.events.push(clone(ev));
      });
      var mineReq = closedIds(V); // answered here already: not brought back (E4)
      V.requests.forEach(function (q) { if (str(q.id)) mineReq[q.id] = true; });
      var theirs = snap && Array.isArray(snap.requests) ? snap.requests : Array.isArray(reply.requests) ? reply.requests : [];
      theirs.forEach(function (q) {
        if (isObj(q) && str(q.id) && !mineReq[q.id] && (OPEN_KINDS.indexOf(q.kind) >= 0 || q.kind === "done")) {
          var c = clone(q); delete c.derived; P.requests.push(c); mineReq[q.id] = true;
        }
      });
      P.counts.events_added = P.events.length;
      P.counts.events_rejected = P.rejectedEvents.length;
      P.done = null;
      return P;
    }

    // a reply from the assistant, or a bare lesson
    var src = kind === "lesson" ? { new_lessons: [reply] } : reply;
    (Array.isArray(src.new_lessons) ? src.new_lessons : isObj(src.new_lessons) ? [src.new_lessons] : []).forEach(function (x, i) { planLesson(x, V, opts, P, i); });
    // later lessons see the earlier ones of the same reply
    var after = V.lessons.slice();
    P.lessons.forEach(function (rec) {
      if (!rec.store) return;
      var at = -1;
      after.forEach(function (L, i) { if (L.id === rec.id) at = i; });
      if (at >= 0) after[at] = rec.lesson; else after.push(rec.lesson);
    });
    var known = Object.create(null);
    V.events.forEach(function (ev) { if (str(ev.id)) known[ev.id] = ev; });
    (Array.isArray(src.events) ? src.events : []).forEach(function (e, i) { planEvent(e, i, V, key, ms, opts, P, after, known); });
    P.events = P.events.filter(function (ev) {
      if (have[ev.id]) { P.duplicates++; return false; }
      have[ev.id] = true;
      return true;
    });

    // requests answered: explicitly (answers) or by what arrived (new items for that skill, marks for that sheet)
    var openNow = requests({ lessons: V.lessons, events: V.events, profile: V.profile, pending: { requests: V.requests } }, ms,
      { registry: opts.registry, tzOffsetMinutes: opts.tzOffsetMinutes, focusFilms: opts.focusFilms });
    var byReq = Object.create(null);
    openNow.forEach(function (q) { byReq[q.id] = q; });
    var closed = Object.create(null);
    function close(q) {
      if (closed[q.id]) return;
      closed[q.id] = true;
      P.close.push({ id: q.id, kind: q.kind, lesson: q.lesson || null, skill: q.skill || null, stored: !q.derived });
    }
    (Array.isArray(src.answers) ? src.answers : []).forEach(function (a) {
      if (!isObj(a)) return;
      var rid = str(a.request) ? a.request : str(a.id) ? a.id : null;
      if (str(a.note)) P.notes.push(headCp(trim(a.note), NOTE_MAX));
      if (!rid || !byReq[rid]) return;
      if (a.done === false) { if (P.open.indexOf(rid) < 0) P.open.push(rid); return; }
      // photos of a sheet: answered only when every item still waiting got a mark (an unreadable one stays open)
      if (byReq[rid].kind === "read" && Array.isArray(byReq[rid].key)) return;
      // a film request is answered only by a film the app accepts (below)
      if (isFilmReq(byReq[rid])) return;
      close(byReq[rid]);
    });
    var newBySkill = Object.create(null);
    P.lessons.forEach(function (rec) {
      rec.added.forEach(function (id) {
        rec.lesson.items.forEach(function (it) { if (it.id === id) newBySkill[rec.id + "\u0000" + it.skill] = true; });
      });
    });
    var marked = Object.create(null);
    P.events.forEach(function (ev) { marked[ev.lesson + "\u0000" + baseItem(ev.item)] = true; marked["\u0000" + baseItem(ev.item)] = true; });
    openNow.forEach(function (q) {
      if (closed[q.id] || P.open.indexOf(q.id) >= 0) return;
      if ((q.kind === "items" || q.kind === "reteach") && newBySkill[q.lesson + "\u0000" + q.skill]) close(q);
      else if (q.kind === "read" && Array.isArray(q.items) && q.items.length &&
        q.items.every(function (it) { return marked[(q.lesson ? q.lesson : "") + "\u0000" + baseItem(it)]; })) close(q);
      else if (q.kind === "fix" && P.lessons.some(function (rec) { return rec.id === q.lesson && rec.store && !rec.rejected.length; })) close(q);
    });
    planFilms(src, P, after, openNow, byReq, opts, close, closed);

    if (typeof src.note === "string" && trim(src.note)) P.note = headCp(trim(src.note), NOTE_MAX);
    P.lessons.forEach(function (rec) {
      if (rec.store) { if (rec.isNew) P.counts.lessons_new++; else P.counts.lessons_updated++; }
      P.counts.items_added += rec.added.length;
      P.counts.items_changed += rec.changed.length;
      P.counts.items_rejected += rec.rejected.length;
    });
    P.counts.events_added = P.events.length;
    P.counts.events_rejected = P.rejectedEvents.length;
    P.counts.answered = P.close.length;
    P.counts.films = P.films.length;
    P.counts.still_open = openNow.filter(function (q) { return !closed[q.id]; }).length;

    // the text for "Copy the fix request" (D4)
    var fx = [];
    P.lessons.forEach(function (rec) { if (rec.rejected.length && rec.fix) fx.push(rec.fix); });
    P.problems.forEach(function (p) { fx.push("- " + p); });
    P.rejectedEvents.forEach(function (x) { fx.push("- " + x.why); });
    if (P.cut) fx.push("- Your answer was cut off at the end. Send the rest (what came after the last complete item) in the same form.");
    if (fx.length) {
      P.fix = "Some parts of your last answer" + (str(reply.id) ? " (" + reply.id + ")" : "") + " could not be used. " +
        "Send back only the corrected parts, in the same JSON form ({\"slk\":1,\"kind\":\"sync\",\"from\":\"assistant\",…}), in one code block:\n" + fx.join("\n");
    }
    P.done = { id: "r-" + hash12("done|" + key), kind: "done", reply: key, reply_id: str(reply.id) ? reply.id : null,
      in_reply_to: str(reply.in_reply_to) ? reply.in_reply_to : null,
      closed: P.close.map(function (c) { return { id: c.id, kind: c.kind, lesson: c.lesson, skill: c.skill }; }),
      note: P.note, notes: P.notes.slice(), t: E().fmtTime(ms) };
    return P;
  }

  // ------------------------------------------------------------ one line for the parent (D3)

  var LINES = {
    ar: {
      unreadable: "هذا لا يُشْبِهُ جَوابًا مِنْ مُساعِدِكُم.",
      empty: "لا يوجَدُ نَصٌّ لِلَصْقِه. اِنْسَخوا جَوابَ المُساعِدِ أَوَّلًا.",
      already: "هذا الجَوابُ أُضيفَ مِنْ قَبْل. لَمْ يَتَغَيَّرْ شَيْء.",
      own: "هذِهِ هِيَ الرِّسالَةُ إِلى مُساعِدِكُم. أَرْسِلوها إِلَيْه، ثُمَّ أَلْصِقوا جَوابَه.",
      nothing: "لا جَديدَ في هذا الجَواب.",
      lessons_new: "دُروسٌ جَديدَة: {n}", lessons_updated: "دُروسٌ زادَتْ: {n}", items_added: "أَسْئِلَةٌ جَديدَة: {n}",
      items_changed: "أَسْئِلَةٌ مُصَحَّحَة: {n}", events_added: "عَلاماتٌ مُسَجَّلَة: {n}", answered: "مَهامُّ أَنْجَزَها المُساعِد: {n}",
      items_rejected: "أَسْئِلَةٌ تَحْتاجُ إِلى إِصْلاح: {n}", events_rejected: "عَلاماتٌ لَمْ تُقْبَل: {n}",
      cut: "الجَوابُ مَقْطوعٌ في آخِرِه", restored: "اُسْتُرْجِعَ السِّجِلّ", note: "رِسالَةٌ مِنَ المُساعِدِ أَدْناه",
      answers_added: "إِجاباتٌ مُضافَة: {n}",
      film_child: "فيلْمٌ خاصٌّ بِطِفْلِكُم", films_child: "أَفْلامٌ خاصَّةٌ بِطِفْلِكُم: {n}", film_lesson: "فيلْمُ الدَّرْس",
      films_lesson: "أَفْلامُ الدُّروس: {n}", films_rejected: "أَفْلامٌ تَحْتاجُ إِلى إِصْلاح: {n}",
      failed: "لَمْ يُحْفَظْ هذا الجَواب: ذاكِرَةُ الجِهازِ مُمْتَلِئَة. أَلْصِقوهُ مَرَّةً أُخْرى لاحِقًا."
    },
    fr: {
      unreadable: "Ceci ne ressemble pas à une réponse de votre assistant.",
      empty: "Rien à coller. Copiez d'abord la réponse de l'assistant.",
      already: "Cette réponse a déjà été ajoutée. Rien n'a changé.",
      own: "Ceci est le message pour votre assistant. Envoyez-le-lui, puis collez sa réponse.",
      nothing: "Rien de nouveau dans cette réponse.",
      lessons_new: "nouvelles leçons : {n}", lessons_updated: "leçons enrichies : {n}", items_added: "nouvelles questions : {n}",
      items_changed: "questions corrigées : {n}", events_added: "notes enregistrées : {n}", answered: "tâches faites par l'assistant : {n}",
      items_rejected: "questions à réparer : {n}", events_rejected: "notes refusées : {n}",
      cut: "la réponse est coupée à la fin", restored: "historique restauré", note: "un mot de l'assistant ci-dessous",
      answers_added: "réponses ajoutées : {n}",
      film_child: "un film pour votre enfant", films_child: "films pour votre enfant : {n}", film_lesson: "le film de la leçon",
      films_lesson: "films de leçon : {n}", films_rejected: "films à réparer : {n}",
      failed: "Cette réponse n'a pas été enregistrée : la mémoire de l'appareil est pleine. Collez-la de nouveau plus tard."
    },
    en: {
      unreadable: "This does not look like an answer from your assistant.",
      empty: "Nothing to paste. Copy your assistant's answer first.",
      already: "This answer was already added. Nothing changed.",
      own: "This is the message for your assistant. Send it, then paste its answer.",
      nothing: "Nothing new in this answer.",
      lessons_new: "new lessons: {n}", lessons_updated: "lessons updated: {n}", items_added: "new questions: {n}",
      items_changed: "questions corrected: {n}", events_added: "marks saved: {n}", answered: "tasks done by the assistant: {n}",
      items_rejected: "questions to fix: {n}", events_rejected: "marks not taken: {n}",
      cut: "the answer is cut off at the end", restored: "history restored", note: "a note from your assistant below",
      answers_added: "answers added: {n}",
      film_child: "a film made for your child", films_child: "films made for your child: {n}", film_lesson: "the lesson film",
      films_lesson: "lesson films: {n}", films_rejected: "films to fix: {n}",
      failed: "This answer was not saved: the device's storage is full. Paste it again later."
    }
  };

  function line(P, lang) {
    var T = LINES[lang] || LINES.en;
    if (!P || P.kind === "unreadable" || P.kind === "unknown") return T.unreadable;
    if (P.kind === "empty") return T.empty;
    if (P.already) return T.already;
    if (P.kind === "own") return T.own;
    if (P.failed) return T.failed;
    var parts = [], history = P.kind === "backup" || P.kind === "app_file";
    if (history) parts.push(T.restored);
    function count(k) {
      // a history file brings the child's answers (the Restore? question counts them so); a reply brings marks
      var w = history && k === "events_added" ? T.answers_added : T[k];
      if (P.counts[k]) parts.push(w.replace("{n}", String(P.counts[k])));
    }
    ["lessons_new", "lessons_updated", "items_added", "items_changed", "events_added", "answered"].forEach(count);
    var films = Array.isArray(P.films) ? P.films : [];
    ["lesson", "child"].forEach(function (k) {
      var nf = films.filter(function (f) { return f["for"] === k; }).length;
      if (nf) parts.push(nf === 1 ? T["film_" + k] : T["films_" + k].replace("{n}", String(nf)));
    });
    ["items_rejected", "events_rejected", "films_rejected"].forEach(count);
    if (P.cut) parts.push(T.cut);
    if (P.note || P.notes.length) parts.push(T.note);
    if (!parts.length) return T.nothing;
    var s = parts.join(" · ");
    return s.charAt(0).toUpperCase() + s.slice(1) + (lang === "ar" ? "." : ".");
  }

  // ------------------------------------------------------------ the store side

  function stateOf(st) {
    var s = st.state(), set = st.settings && typeof st.settings.get === "function" ? st.settings.get() : { child: {} };
    s.child = isObj(set.child) ? set.child : {};
    return s;
  }

  function viewOf(st) {
    var set = st.settings && typeof st.settings.get === "function" ? st.settings.get() : { child: {} };
    return { lessons: st.lessons.all(), events: st.events.list(), requests: st.requests.list(), profile: set.child || {} };
  }

  function apply(input, st, now, opts) {
    opts = opts || {};
    var lang = opts.lang || "en", ms = nowMs(now);
    var r = read(input);
    if (!r.ok) {
      var bad = { kind: r.error === "empty" ? "empty" : "unreadable" };
      return { ok: false, kind: bad.kind, already: false, line: line(bad, lang), fix: "", note: null, plan: null, films: [] };
    }
    var P;
    try {
      P = plan(r.value, viewOf(st), ms, { registry: opts.registry, check: opts.check, tzOffsetMinutes: opts.tzOffsetMinutes,
        cut: r.repairs.indexOf("cut_off") >= 0, kit: opts.kit, focusFilms: opts.focusFilms });
    } catch (e) { // hostile input that got past the reader's limits: never an uncaught error for the parent
      return { ok: false, kind: "unreadable", already: false, line: line({ kind: "unreadable" }, lang), fix: "", note: null, plan: null, films: [] };
    }
    // the accepted films go back to the caller (the app keeps them on the device, app/ui/film.js); never stored here
    var res = { ok: true, kind: P.kind, already: P.already, line: line(P, lang), fix: P.fix, note: P.note, notes: P.notes, plan: P,
      films: P.already ? [] : clone(P.films) };
    if (P.kind === "unknown") { res.ok = false; return res; }
    if (P.already || P.kind === "own") return res;
    if (P.kind === "backup") {
      var snap = r.value.kind === "snapshot" ? r.value : r.value.snapshot;
      var rs = st.restore(snap);
      res.restored = rs;
      res.ok = rs.ok !== false;
      P.counts.events_added = rs.events ? rs.events.added : 0;
      // lessons, not versions: one lesson that came with two versions is one lesson (E3)
      P.counts.lessons_new = typeof rs.lessonsNew === "number" ? rs.lessonsNew : rs.lessons || 0;
      P.counts.lessons_updated = typeof rs.lessonsUpdated === "number" ? rs.lessonsUpdated : 0;
      if (!res.ok && (rs.error === "quota" || rs.error === "denied")) P.failed = true;
      res.line = line(P, lang);
      return res;
    }
    // Write first; only when everything is saved are requests closed and the answer remembered. A failed write
    // (storage full) leaves all as it was, so pasting the same answer later tries again (marks keep their ids).
    var failed = false;
    if (P.events.length) { var w = st.events.add(P.events); if (w.ok === false) failed = true; }
    P.lessons.forEach(function (rec) {
      if (rec.store && !failed) { var a = st.lessons.add(rec.lesson, ms); if (a.ok === false) failed = true; }
    });
    if (failed) {
      P.failed = true;
      res.ok = false; res.failed = true; res.line = line(P, lang); res.films = [];
      return res;
    }
    P.requests.forEach(function (q) { st.requests.add(q); });
    P.lessons.forEach(function (rec) {
      st.requests.list().forEach(function (q) { if (q.kind === "fix" && q.lesson === rec.id) st.requests.remove(q.id); });
      if (rec.rejected.length && rec.fix) {
        st.requests.add({ kind: "fix", lesson: rec.id, title: rec.lesson.title || rec.id, count: rec.rejected.length, text: rec.fix });
      }
    });
    P.close.forEach(function (c) { if (c.stored) st.requests.remove(c.id); });
    if (P.fix && (P.problems.length || P.rejectedEvents.length || P.cut)) {
      st.requests.add({ kind: "fix", lesson: null, title: "", count: P.rejectedEvents.length, text: P.fix });
    }
    if (P.done) {
      st.requests.add(P.done);
      var dones = st.requests.list().filter(function (q) { return q.kind === "done"; });
      var keep = focusDones(dones), drop = dones.length - MAX_DONE;
      dones.forEach(function (q) { if (drop > 0 && !keep[q.id]) { st.requests.remove(q.id); drop--; } });
    }
    return res;
  }

  // The "done" records kept out of the pruning (MAX_DONE): per lesson, the newest one that closed a focus_film (the
  // week between two films for the child, and "a film already answered these mistakes", rest on it). {id: true}
  function focusDones(dones) {
    var best = Object.create(null), keep = Object.create(null);
    dones.forEach(function (q, i) {
      if (!Array.isArray(q.closed)) return;
      var t = E().parseTime(q.t);
      t = t === null ? -1 : t;
      q.closed.forEach(function (c) {
        if (!isObj(c) || c.kind !== "focus_film" || !str(c.lesson)) return;
        var b = best[c.lesson];
        if (!b || t >= b.t) best[c.lesson] = { id: q.id, t: t };
      });
    });
    Object.keys(best).forEach(function (l) { keep[best[l].id] = true; });
    return keep;
  }

  function backup(st, now, opts) {
    opts = opts || {};
    var o = {};
    Object.keys(opts).forEach(function (k) { o[k] = opts[k]; });
    o.snapshot = st.snapshot(now);
    return make(stateOf(st), now, o);
  }

  function send(st, now, opts) {
    opts = opts || {};
    var state = stateOf(st), reqs = requests(state, now, opts), added = 0;
    reqs.forEach(function (q) {
      if (!q.derived) return;
      var c = clone(q); delete c.derived;
      c.t = E().fmtTime(nowMs(now));
      if (st.requests.add(c).added) added++;
    });
    var sync = backup(st, now, opts);
    return { sync: sync, paste: pasteText(sync, opts.lang || "en", opts), file: fileText(sync), added: added };
  }

  // A file the parent opened: plain JSON text (or its bytes), or a .slksync zip with sync.json.
  function readFile(input) {
    if (SLK.pack && SLK.pack.isBytes(input)) {
      if (SLK.pack.isZip(input)) {
        var z = SLK.pack.unzipSync(input, "sync");
        if (!z.ok || !z.files["sync.json"]) return { ok: false, value: null, repairs: [], error: "unreadable", photos: {} };
        var t = SLK.pack.fromUtf8(z.files["sync.json"]);
        var r = read(t === null ? "" : t);
        r.photos = {};
        Object.keys(z.files).forEach(function (k) { if (k !== "sync.json") r.photos[k] = z.files[k]; });
        return r;
      }
      var txt = SLK.pack.fromUtf8(input);
      return txt === null ? { ok: false, value: null, repairs: [], error: "unreadable" } : read(txt);
    }
    return read(input);
  }

  // What the child answered, from a component's report detail (for the event's "note": the digest shows it).
  function noteOf(component, detail) {
    if (!isObj(detail)) return "";
    var bits = [];
    function q(s) { return "«" + headCp(trim(String(s === null || s === undefined ? "" : s)), 40) + "»"; }
    if (Array.isArray(detail.blanks)) {
      detail.blanks.forEach(function (b) {
        if (isObj(b) && b.result === "wrong") {
          var exp = Array.isArray(b.expected) ? b.expected[0] : b.expected;
          bits.push(str(b.given) && trim(String(b.given)) ? "wrote " + q(b.given) + " for " + q(exp) : "left " + q(exp) + " empty");
        }
      });
    } else if (Array.isArray(detail.chosen)) {
      bits.push("chose " + detail.chosen.map(q).join(", ") + (Array.isArray(detail.right) ? " (right: " + detail.right.map(q).join(", ") + ")" : ""));
    } else if (Array.isArray(detail.placed)) {
      detail.placed.forEach(function (p) { if (isObj(p) && p.right === false) bits.push(q(p.card) + " in " + q(p.group)); });
    } else if (Array.isArray(detail.links)) {
      detail.links.forEach(function (l) { if (isObj(l) && l.right === false) bits.push(q(l.first) + " → " + q(l.second)); });
    } else if (Array.isArray(detail.given) && Array.isArray(detail.right)) {
      bits.push("order " + detail.given.slice(0, 5).map(q).join(", "));
    } else if (Array.isArray(detail.parts)) {
      detail.parts.forEach(function (p) { if (isObj(p) && p.right === false && p.given !== null && p.given !== undefined) bits.push("part " + p.n + ": " + q(p.given)); });
    }
    return headCp(bits.slice(0, 3).join("; "), 160);
  }

  SLK.exchange = {
    hash12: hash12, idRuns: idRuns, plain: plain, cardsFor: cardsFor, cardNames: cardNames, FILM_REPLY: FILM_REPLY,
    OPEN_KINDS: OPEN_KINDS.slice(),
    requests: requests, digest: digest, make: make, pasteText: pasteText, fileText: fileText, fileBytes: fileBytes,
    read: read, fixQuotes: fixQuotes, closeCut: closeCut, plan: plan, line: line, LINES: LINES,
    stateOf: stateOf, apply: apply, backup: backup, send: send, readFile: readFile, noteOf: noteOf
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
