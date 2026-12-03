/* Study Loop Kit — the app's memory on the device (contract §2 store.js, §5, §6; plan §15.1 B1–B3, C1–C3, E2–E4).
 * DOM-free: it works over any storage-like object {getItem, setItem, removeItem} (window.localStorage in the app,
 * a plain object in tests) and falls back to memory when there is none or it refuses to work. Nothing is read
 * or written at load time; SLK.store.open(...) does it.
 *
 * var st = SLK.store.open(storage, {clock, tz, onProblem, checkLesson})
 *   clock()      -> epoch ms (default Date.now); every method also takes an explicit `now` (ISO text or ms)
 *   tz           minutes local time is ahead of UTC (Algeria 60, New York -300), a number or a function(ms);
 *                default: the device's own offset at that moment
 *   onProblem(p) called for every problem as it happens (see problems())
 *   checkLesson(lesson) -> loaded lesson | null   used by restore() for lessons from a file (the app passes
 *                SLK.lesson.load with the components); without it only the lesson's shape is checked
 *
 * Several tabs (or stores) over one storage: every read looks at the stored text again and parses it again only
 * when it changed, and every change starts from what is stored now. Events from another tab are merged by id.
 * So two open tabs never overwrite each other's answers, lessons, sheets or settings.
 *
 * st.kind                        "local" (the storage works) | "memory" (nothing survives a reload)
 * st.problems() -> [{code, key, detail, t}]   code: quota · denied (a write was refused; the data stays in memory
 *                                and is written again by the next write or flush()) · corrupt (a key could not be
 *                                read; its text was copied to "slk.broken.<key>") · corrupt_lost (… and the copy
 *                                failed) · invalid_events (stored events that fail the event check were moved to
 *                                "slk.quarantine") · newer_version (data written by a newer app)
 * st.flush() -> {ok, unsaved: [key…]}         write again what a refused write left in memory
 *
 * Lessons (keyed by id; each version kept, at most 5 per lesson; history is never deleted with a lesson):
 *   st.lessons.add(lesson, now?) -> {ok, id, version, added: bool, error?}  same id+version replaces the text
 *   st.lessons.list() -> [{id, version, title, added, versions: [version…]}]  in the order they were added
 *   st.lessons.get(id, version?) -> lesson | null       (the current version: the last one added)
 *   st.lessons.all() -> [lesson…]                       current versions, for the scheduler
 *   st.lessons.remove(id, version?) -> {ok, removed: bool}
 * Events (append-only, contract §5):
 *   st.events.add(eventOrList) -> {ok, added, duplicates, invalid: [{index, id, errors}], error?}
 *                                checked with SLK.evidence.validate; merged by id, never duplicated (E4)
 *   st.events.list() -> [event…]                        sorted by time, then id
 * Settings:
 *   st.settings.get() -> {child: {gender, lang, exam_date}}
 *   st.settings.set(patch) -> {ok, settings, errors: [{path, got}]}  gender m|f|n|null; lang a 2–3 letter code;
 *                                exam_date YYYY-MM-DD or null; a bad field is refused and listed, the rest is kept
 * Re-teach and other requests waiting for the assistant (the scheduler's state.pending.requests):
 *   st.requests.add(request) -> {ok, added}   (id "r-…" made when missing; same id -> ignored)
 *   st.requests.list() -> [request…]          st.requests.remove(id) -> {ok, removed}
 * The current session (B1–B3):
 *   st.session.start(plan, now?) -> {ok, session}  plan = SLK.scheduler.session(...) result; replaces any old one
 *   st.session.current(now?) -> session | null      session = {id, day, started, tz, seed, items, done, pos}
 *                                done[k] = null (not played) | {events: [ids], at, skipped?}; pos = next to play.
 *                                After local midnight (the local date now is after the session's day) the session
 *                                is dropped: its remaining items go back to the pool and nothing is recorded (B3).
 *   st.session.record(index, events, now?) -> {ok, added, left, error?}  saves the item's events and progress at
 *                                once (B1); call it after EVERY item
 *   st.session.skip(index, why?, now?) -> {ok, left}   an item that could not be drawn
 *   st.session.left(now?) -> number                    "Continue (4 left)" (B2); 0 when there is no session
 *   st.session.finish(now?) -> {ok, finished}          clears it; finished = sessions finished so far
 *   st.session.clear() -> {ok}
 *   st.session.rolledOver() -> {day, left} | null       the last session dropped at midnight (for a gentle word)
 * Printed or shown sheets waiting for marks, and the marking card (C1–C3, C5):
 *   st.sheets.add(sheet, now?) -> {ok, sheet}   sheet = {id?, recipe, lesson?, items: [{lesson, item, skill, type,
 *                                max?, response?, support?}]}; item is the variant id shown ("a1#k7f2"); support "unknown" = the sheet printed help
 *   st.sheets.get(id) / st.sheets.list() / st.sheets.waiting() -> sheets with status "waiting" (C1)
 *   st.sheets.mark(id, index, mark) -> {ok, pos, marked}  mark = {score, max?, support?} or null to clear;
 *                                saved at every tap (C3); pos = the first item not marked yet
 *   st.sheets.finish(id, now?, {rest: "right"}) -> {ok, events, added, error?}  every mark becomes one event
 *                                (where "paper", by "parent_tap"); rest "right": unmarked items are right,
 *                                support "none" (C2); without it an unmarked item is an error "unmarked"
 *   st.sheets.photographed(id, now?, {photos}) -> {ok, events}  every item of the sheet gets a "waiting" event
 *                                (where "paper", by "school_paper"; taps made before are dropped: the assistant
 *                                marks the whole sheet from the photos); the scheduler holds those skills until the
 *                                assistant's marks arrive (C5); status "photos", time in sheet.photographed
 *   st.sheets.photos(id, list) -> {ok, photos}  the sheet's photo references (SLK.photos.ref; bytes stay in the
 *                                asset store, never in a backup)
 *   st.sheets.settle(id, now?) -> {ok}  the parent marked or left out the items the assistant could not read
 *                                (sheet.settled: its photos are deleted 7 days later, SLK.photos.sweep)
 *   st.sheets.remove(id) -> {ok, removed}
 * Backup (E2–E4):
 *   st.backup.last() -> ISO | null    st.backup.done(now?) -> {ok}
 *   st.backup.due(now?, days = 14) -> bool   events exist and nothing was saved for `days` (since install if never)
 *   st.snapshot(now?) -> plain JSON {slk: 1, kind: "snapshot", v, created, settings, lessons, events, requests,
 *                        sheets, backup}   (the file format around it comes in Stage 4)
 *   st.restore(snapshot | JSON text) -> {ok, events: {added, duplicates, invalid}, lessons (versions added),
 *                        lessonsNew, lessonsUpdated (lessons), rejected: [{lesson, version}], requests, sheets,
 *                        settings: [fields taken], error?}   merges: nothing is deleted or duplicated; this device's
 *                        settings win; restoring the same snapshot twice changes nothing. The same version number
 *                        with other content (two phones each applied a reply, E4): their items this device lacks
 *                        go into a new version (patch + 1) on top of the current one. Sheets whose items do not say what was shown are left out; marks are re-checked.
 *                        The file's backup time is taken only on a device with no answers yet, never from the future.
 * For the scheduler:
 *   st.state() -> {lessons, events, profile: {exam_date}, pending: {requests}}
 *   st.stats() -> {finished}
 *
 * Storage keys: one prefix "slk." — slk.meta {v, created, finished}, slk.lessons (index), slk.lesson.<id>,
 * slk.events, slk.settings, slk.requests, slk.session, slk.sheets, slk.backup, slk.broken.<key>, slk.quarantine.
 * Schema version 2. Version 1 is Stage 2's single key "slk.events.v1" (written by app/ui/sink.js): at open its
 * events are merged into slk.events and the old key is removed once the merge is saved.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};

  var VERSION = 2;
  var P = "slk.";
  var OLD_EVENTS = "slk.events.v1";
  var DAY = 86400000;
  var MAX_VERSIONS = 5;
  var MAX_MARKED_SHEETS = 30;
  var ANSWER = { cloze: "produced", fact: "produced", copy_text: "produced", do_the_verb: "action" };

  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
  function str(v) { return typeof v === "string" && v !== ""; }
  function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }

  function memoryStorage() {
    var data = Object.create(null);
    return {
      getItem: function (k) { return k in data ? data[k] : null; },
      setItem: function (k, v) { data[k] = String(v); },
      removeItem: function (k) { delete data[k]; },
      key: function (i) { return Object.keys(data)[i] || null; },
      get length() { return Object.keys(data).length; },
      _data: data
    };
  }

  function usable(storage) {
    if (!storage || typeof storage.getItem !== "function" || typeof storage.setItem !== "function" ||
        typeof storage.removeItem !== "function") return false;
    try {
      storage.setItem("slk.probe", "1");
      storage.removeItem("slk.probe");
      return true;
    } catch (e) { return false; }
  }

  function errorCode(e) {
    var name = e && e.name ? String(e.name) : "", msg = e && e.message ? String(e.message) : "";
    if (/quota/i.test(name) || /quota|exceeded|full/i.test(msg) || (e && (e.code === 22 || e.code === 1014))) return "quota";
    return "denied";
  }

  function cmpSemver(a, b) {
    var pa = String(a).split(/[.+-]/), pb = String(b).split(/[.+-]/);
    for (var i = 0; i < 3; i++) {
      var x = parseInt(pa[i], 10) || 0, y = parseInt(pb[i], 10) || 0;
      if (x !== y) return x < y ? -1 : 1;
    }
    return 0;
  }

  function answerOf(type) {
    var sp = SLK.specs && Object.prototype.hasOwnProperty.call(SLK.specs, type) ? SLK.specs[type] : null;
    if (sp && typeof sp.answer === "string") return sp.answer;
    return ANSWER[type] || "selected";
  }

  function open(storage, opts) {
    opts = opts || {};
    var kind = usable(storage) ? "local" : "memory";
    var S = kind === "local" ? storage : memoryStorage();
    var clock = typeof opts.clock === "function" ? opts.clock : function () { return Date.now(); };
    var problems = [], dirty = Object.create(null), cache = Object.create(null), seen = Object.create(null);
    var rolled = null;
    // a lesson from a file (restore) goes through the app's loader when it gives one (opts.checkLesson(lesson) ->
    // the loaded lesson or null); without it only its shape is checked
    function checkLesson(L, id) {
      if (!isObj(L) || !Array.isArray(L.items) || !Array.isArray(L.skills)) return null;
      if (typeof opts.checkLesson !== "function") return clone(L);
      var got = null;
      try { got = opts.checkLesson(clone(L)); } catch (e) { got = null; }
      return isObj(got) && (got.id === undefined || got.id === id) ? got : null;
    }

    function nowMs(now) {
      var ms = now === undefined || now === null ? null : SLK.evidence.parseTime(now);
      return ms === null ? clock() : ms;
    }
    function iso(ms) { return SLK.evidence.fmtTime(ms); }
    function tzAt(ms) {
      var z = typeof opts.tz === "function" ? opts.tz(ms) : typeof opts.tz === "number" ? opts.tz : -new Date(ms).getTimezoneOffset();
      return typeof z === "number" && isFinite(z) ? z : 0;
    }
    function localDate(ms) { return new Date(ms + tzAt(ms) * 60000).toISOString().slice(0, 10); }

    function problem(code, key, detail) {
      var p = { code: code, key: key || null, detail: detail || null, t: iso(clock()) };
      problems.push(p);
      if (typeof opts.onProblem === "function") {
        try { opts.onProblem(p); } catch (e) { /* the caller's handler must not break saving */ }
      }
    }

    // ---------------------------------------------------------- raw keys

    // undefined: the storage refused to answer (the cached value is kept); null: no such key
    function rawGet(key) {
      try { return S.getItem(key); } catch (e) { return undefined; }
    }

    function brokenCopy(key, raw) {
      var target = P + "broken." + key.slice(P.length), n = 1;
      while (rawGet(target) !== null && rawGet(target) !== undefined && n < 50) { n++; target = P + "broken." + key.slice(P.length) + "." + n; }
      try { S.setItem(target, raw); return target; } catch (e) { return null; }
    }

    // Read a JSON key; a key that does not parse or fails `ok` is copied aside and reported, then `dflt` is used.
    // The stored text is read again every time and parsed again only when it changed, so another tab's (or another
    // store's) writes are seen before this one changes anything: two tabs never overwrite each other's data.
    // A key this store could not write yet (quota, refused) keeps its value in memory until it is written.
    function read(key, ok, dflt) {
      if (dirty[key] && key in cache) return cache[key] === undefined ? dflt : cache[key];
      var raw = rawGet(key);
      if (key in cache && (raw === undefined || raw === seen[key])) return cache[key] === undefined ? dflt : cache[key];
      var val = dflt;
      if (raw !== null && raw !== undefined) {
        var parsed, good = false;
        try { parsed = JSON.parse(raw); good = ok(parsed); } catch (e) { good = false; }
        if (good) val = parsed;
        else if (!(key in cache) || seen[key] !== raw) {
          var where = brokenCopy(key, raw);
          problem(where ? "corrupt" : "corrupt_lost", key, where);
        }
      }
      cache[key] = val;
      seen[key] = raw === undefined ? null : raw;
      return val;
    }

    function writeKey(key) {
      try {
        if (cache[key] === undefined) { S.removeItem(key); seen[key] = null; }
        else { var text = JSON.stringify(cache[key]); S.setItem(key, text); seen[key] = text; }
        delete dirty[key];
        return null;
      } catch (e) {
        var code = errorCode(e);
        if (!dirty[key]) problem(code, key, e && e.message ? String(e.message) : null);
        dirty[key] = code;
        return code;
      }
    }

    // keep the new value in memory, then try to write it (and anything a refused write left behind)
    function write(key, val) {
      cache[key] = val;
      Object.keys(dirty).forEach(function (k) { if (k !== key) writeKey(k); });
      var err = writeKey(key);
      return err ? { ok: false, error: err } : { ok: true };
    }

    function flush() {
      Object.keys(dirty).forEach(writeKey);
      return { ok: Object.keys(dirty).length === 0, unsaved: Object.keys(dirty) };
    }

    // ---------------------------------------------------------- meta and migration

    var meta = read(P + "meta", isObj, null);
    if (!meta) { meta = { v: VERSION, created: iso(clock()), finished: 0 }; write(P + "meta", meta); }
    if (typeof meta.v === "number" && meta.v > VERSION) problem("newer_version", P + "meta", String(meta.v));

    function isList(v) { return Array.isArray(v); }

    // events: only valid ones are kept in slk.events; the rest is moved to slk.quarantine (nothing is lost)
    function loadEvents() {
      var list = read(P + "events", isList, []);
      var good = [], bad = [];
      list.forEach(function (ev) { (SLK.evidence.validate(ev).valid ? good : bad).push(ev); });
      if (bad.length) {
        var q = quarantine(bad);
        problem("invalid_events", P + "events", String(bad.length));
        // the stored list is rewritten only once the bad events are safe in the quarantine
        if (q.ok) write(P + "events", SLK.evidence.merge(good));
        else cache[P + "events"] = SLK.evidence.merge(good);
      } else cache[P + "events"] = SLK.evidence.merge(good);
      return cache[P + "events"];
    }

    function quarantine(items) {
      var q = read(P + "quarantine", isList, []);
      return write(P + "quarantine", q.concat(items).slice(-500));
    }

    loadEvents();
    (function migrate() {
      var raw = rawGet(OLD_EVENTS);
      if (raw === null) return;
      var old;
      try { old = JSON.parse(raw); } catch (e) { old = null; }
      if (!Array.isArray(old)) {
        var where = brokenCopy(OLD_EVENTS, raw);
        problem(where ? "corrupt" : "corrupt_lost", OLD_EVENTS, where);
        if (where) { try { S.removeItem(OLD_EVENTS); } catch (e) { /* kept */ } }
        return;
      }
      var r = addEvents(old);
      var q = r.invalid.length ? quarantine(r.invalid.map(function (x) { return old[x.index]; })) : { ok: true };
      if (r.invalid.length) problem("invalid_events", OLD_EVENTS, String(r.invalid.length));
      if (r.ok && q.ok) { try { S.removeItem(OLD_EVENTS); } catch (e) { /* merged again next time: no duplicates */ } }
      if (meta.v !== VERSION || !meta.migrated) {
        meta.migrated = { from: OLD_EVENTS, events: r.added };
        if (meta.v < VERSION) meta.v = VERSION;
        write(P + "meta", meta);
      }
    })();

    // ---------------------------------------------------------- events

    // The events as stored now: another tab's new events are merged in (a union by id, so nothing is ever lost,
    // also when this store still holds events it could not write).
    function eventsNow() {
      var key = P + "events", raw = rawGet(key);
      if (raw === undefined || raw === seen[key]) return cache[key];
      var theirs = null;
      if (raw !== null) { try { theirs = JSON.parse(raw); } catch (e) { theirs = null; } }
      seen[key] = raw;
      if (Array.isArray(theirs)) {
        cache[key] = SLK.evidence.merge(cache[key] || [], theirs.filter(function (ev) { return SLK.evidence.validate(ev).valid; }));
      }
      return cache[key];
    }

    function addEvents(input) {
      var list = Array.isArray(input) ? input : [input];
      var have = Object.create(null), cur = eventsNow();
      cur.forEach(function (e) { have[e.id] = true; });
      var fresh = [], invalid = [], dup = 0;
      list.forEach(function (ev, i) {
        var v = SLK.evidence.validate(ev);
        if (!v.valid) { invalid.push({ index: i, id: isObj(ev) && typeof ev.id === "string" ? ev.id : null, errors: v.errors }); return; }
        if (have[ev.id]) { dup++; return; }
        have[ev.id] = true;
        fresh.push(clone(ev));
      });
      var res = { ok: true, added: fresh.length, duplicates: dup, invalid: invalid };
      if (fresh.length) {
        var w = write(P + "events", SLK.evidence.merge(cur, fresh));
        if (!w.ok) { res.ok = false; res.error = w.error; }
      }
      return res;
    }

    var events = {
      add: addEvents,
      list: function () { return clone(eventsNow()); }
    };

    // ---------------------------------------------------------- lessons

    function lessonIndex() { return read(P + "lessons", isList, []); }
    function lessonKey(id) { return P + "lesson." + id; }
    function lessonRec(id) {
      return read(lessonKey(id), function (v) { return isObj(v) && isObj(v.versions) && Array.isArray(v.order); }, null);
    }

    var lessons = {
      add: function (lesson, now) {
        if (!isObj(lesson)) return { ok: false, error: "not_a_lesson" };
        var id = str(lesson.id) ? lesson.id : SLK.kit && SLK.kit.lessonKey ? SLK.kit.lessonKey(lesson) : null;
        if (!id) return { ok: false, error: "no_id" };
        var version = str(lesson.version) ? lesson.version : "0.0.0";
        var rec = lessonRec(id), isNew = !rec;
        rec = rec ? clone(rec) : { id: id, current: version, versions: {}, order: [] };
        var at = iso(nowMs(now));
        if (!rec.versions[version]) rec.order.push(version);
        rec.versions[version] = { lesson: clone(lesson), added: at };
        rec.current = version;
        while (rec.order.length > MAX_VERSIONS) {
          var drop = rec.order[0] === rec.current ? rec.order[1] : rec.order[0];
          rec.order.splice(rec.order.indexOf(drop), 1);
          delete rec.versions[drop];
        }
        var w1 = write(lessonKey(id), rec);
        var idx = lessonIndex();
        var w2 = idx.some(function (x) { return x.id === id; }) ? { ok: true } :
          write(P + "lessons", idx.concat([{ id: id, added: at }]));
        var res = { ok: w1.ok && w2.ok, id: id, version: version, added: isNew };
        if (!res.ok) res.error = w1.error || w2.error;
        return res;
      },
      list: function () {
        return lessonIndex().map(function (x) {
          var rec = lessonRec(x.id);
          if (!rec || !rec.versions[rec.current]) return null;
          var L = rec.versions[rec.current].lesson;
          return { id: x.id, version: rec.current, title: typeof L.title === "string" ? L.title : "", added: x.added,
            versions: rec.order.slice() };
        }).filter(Boolean);
      },
      get: function (id, version) {
        var rec = lessonRec(id);
        if (!rec) return null;
        var v = rec.versions[version || rec.current];
        return v ? clone(v.lesson) : null;
      },
      all: function () {
        return lessons.list().map(function (x) { return lessons.get(x.id); }).filter(Boolean);
      },
      remove: function (id, version) {
        var rec = lessonRec(id);
        if (!rec) return { ok: true, removed: false };
        if (version && rec.order.length > 1) {
          if (!rec.versions[version]) return { ok: true, removed: false };
          rec = clone(rec);
          delete rec.versions[version];
          rec.order.splice(rec.order.indexOf(version), 1);
          if (rec.current === version) rec.current = rec.order[rec.order.length - 1];
          return { ok: write(lessonKey(id), rec).ok, removed: true };
        }
        if (version && !rec.versions[version]) return { ok: true, removed: false };
        var w1 = write(lessonKey(id), undefined);
        var w2 = write(P + "lessons", lessonIndex().filter(function (x) { return x.id !== id; }));
        return { ok: w1.ok && w2.ok, removed: true };
      }
    };

    // ---------------------------------------------------------- settings

    var GENDERS = ["m", "f", "n"];
    function readSettings() {
      var s = read(P + "settings", isObj, null);
      var child = s && isObj(s.child) ? s.child : {};
      return { child: { gender: child.gender === undefined ? null : child.gender,
        lang: child.lang === undefined ? null : child.lang,
        exam_date: child.exam_date === undefined ? null : child.exam_date } };
    }
    var settings = {
      get: function () { return clone(readSettings()); },
      set: function (patch) {
        var s = readSettings(), errors = [];
        var c = isObj(patch) && isObj(patch.child) ? patch.child : {};
        if ("gender" in c) {
          if (c.gender === null || GENDERS.indexOf(c.gender) >= 0) s.child.gender = c.gender;
          else errors.push({ path: "child.gender", got: String(c.gender) });
        }
        if ("lang" in c) {
          if (c.lang === null || (typeof c.lang === "string" && /^[a-z]{2,3}$/.test(c.lang))) s.child.lang = c.lang;
          else errors.push({ path: "child.lang", got: String(c.lang) });
        }
        if ("exam_date" in c) {
          var d = c.exam_date;
          if (d === null || d === "") s.child.exam_date = null;
          else if (typeof d === "string" && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(d) && SLK.evidence.parseTime(d) !== null) s.child.exam_date = d;
          else errors.push({ path: "child.exam_date", got: String(d) });
        }
        var w = write(P + "settings", s);
        var res = { ok: w.ok && errors.length === 0, settings: clone(s), errors: errors };
        if (!w.ok) res.error = w.error;
        return res;
      }
    };

    // ---------------------------------------------------------- requests

    var requests = {
      list: function () { return clone(read(P + "requests", isList, [])); },
      add: function (r) {
        if (!isObj(r)) return { ok: false, added: false, error: "not_a_request" };
        var list = read(P + "requests", isList, []);
        r = clone(r);
        if (!str(r.id)) r.id = SLK.makeId("r");
        if (list.some(function (x) { return x && x.id === r.id; })) return { ok: true, added: false, id: r.id };
        if (r.t === undefined) r.t = iso(clock());
        var w = write(P + "requests", list.concat([r]));
        return { ok: w.ok, added: true, id: r.id, error: w.error };
      },
      remove: function (id) {
        var list = read(P + "requests", isList, []);
        var keep = list.filter(function (x) { return !(x && x.id === id); });
        if (keep.length === list.length) return { ok: true, removed: false };
        return { ok: write(P + "requests", keep).ok, removed: true };
      }
    };

    // ---------------------------------------------------------- the current session

    function isSession(v) { return isObj(v) && Array.isArray(v.items) && Array.isArray(v.done) && typeof v.day === "string"; }
    function nextPos(s) {
      for (var i = 0; i < s.done.length; i++) if (!s.done[i]) return i;
      return s.done.length;
    }
    function leftOf(s) { return s.done.filter(function (d) { return !d; }).length; }

    var session = {
      start: function (plan, now) {
        if (!isObj(plan) || !Array.isArray(plan.items)) return { ok: false, error: "not_a_plan" };
        var ms = nowMs(now);
        var s = { id: SLK.makeId("s"), day: localDate(ms), started: iso(ms), tz: tzAt(ms),
          seed: plan.seed === undefined ? null : plan.seed, items: clone(plan.items),
          done: plan.items.map(function () { return null; }), pos: 0 };
        if (str(plan.lesson)) s.lesson = plan.lesson;
        rolled = null;
        var w = write(P + "session", s);
        return { ok: w.ok, session: clone(s), error: w.error };
      },
      current: function (now) {
        var s = read(P + "session", isSession, null);
        if (!s) return null;
        var ms = nowMs(now);
        if (localDate(ms) > s.day) {
          rolled = { day: s.day, left: leftOf(s) };
          write(P + "session", undefined);
          return null;
        }
        return clone(s);
      },
      record: function (index, evs, now) {
        var ms = nowMs(now);
        var list = evs === undefined || evs === null ? [] : Array.isArray(evs) ? evs : [evs];
        var r = addEvents(list);
        var s = read(P + "session", isSession, null);
        if (!s || typeof index !== "number" || index < 0 || index >= s.done.length) {
          return { ok: r.ok && false, added: r.added, left: s ? leftOf(s) : 0, error: r.error || "no_such_item", invalid: r.invalid };
        }
        s = clone(s);
        s.done[index] = { events: list.filter(isObj).map(function (e) { return e.id; }), at: iso(ms) };
        s.pos = nextPos(s);
        var w = write(P + "session", s);
        var res = { ok: r.ok && w.ok, added: r.added, left: leftOf(s), invalid: r.invalid };
        if (!res.ok) res.error = r.error || w.error;
        return res;
      },
      skip: function (index, why, now) {
        var s = read(P + "session", isSession, null);
        if (!s || typeof index !== "number" || index < 0 || index >= s.done.length) return { ok: false, left: s ? leftOf(s) : 0, error: "no_such_item" };
        s = clone(s);
        s.done[index] = { events: [], at: iso(nowMs(now)), skipped: why ? String(why) : true };
        s.pos = nextPos(s);
        var w = write(P + "session", s);
        return { ok: w.ok, left: leftOf(s), error: w.error };
      },
      left: function (now) {
        var s = session.current(now);
        return s ? leftOf(s) : 0;
      },
      finish: function () {
        meta = read(P + "meta", isObj, meta) || meta;
        meta.finished = (typeof meta.finished === "number" ? meta.finished : 0) + 1;
        var w1 = write(P + "meta", meta);
        var w2 = write(P + "session", undefined);
        return { ok: w1.ok && w2.ok, finished: meta.finished };
      },
      clear: function () { return { ok: write(P + "session", undefined).ok }; },
      rolledOver: function () { return rolled ? clone(rolled) : null; }
    };

    // ---------------------------------------------------------- sheets and the marking card

    var SUPPORT = SLK.evidence.SUPPORT;
    // every stored sheet as a usable object: a damaged one (marks missing, items not a list) is read as an empty or
    // unmarked sheet, so the marking card can still open it and "remove this sheet" still works
    function sheetList() {
      return read(P + "sheets", isList, []).filter(isObj).map(function (x) {
        if (Array.isArray(x.items) && Array.isArray(x.marks) && x.marks.length === x.items.length) return x;
        var y = clone(x);
        y.items = Array.isArray(x.items) ? y.items : [];
        y.marks = y.items.map(function (it, k) { return Array.isArray(x.marks) && isObj(x.marks[k]) ? x.marks[k] : null; });
        return y;
      });
    }
    function saveSheets(list) {
      // keep every sheet that still waits; only the last MAX_MARKED_SHEETS marked ones
      var marked = list.filter(function (x) { return x.status === "marked"; });
      var drop = marked.length - MAX_MARKED_SHEETS, out = [];
      list.forEach(function (x) { if (x.status === "marked" && drop > 0) { drop--; return; } out.push(x); });
      return write(P + "sheets", out);
    }
    function findSheet(id) {
      var list = sheetList();
      for (var i = 0; i < list.length; i++) if (list[i] && list[i].id === id) return { list: list, i: i };
      return null;
    }
    function itemMax(it) { return isObj(it) && typeof it.max === "number" && isFinite(it.max) && it.max > 0 ? it.max : 1; }
    function cleanMark(mark, it) {
      if (!isObj(mark)) return null;
      var max = typeof mark.max === "number" && isFinite(mark.max) && mark.max > 0 ? mark.max : itemMax(it);
      var score = typeof mark.score === "number" && isFinite(mark.score) ? Math.max(0, Math.min(max, mark.score)) : 0;
      return { score: score, max: max, support: SUPPORT.indexOf(mark.support) >= 0 ? mark.support : "none" };
    }
    // a sheet from a file (restore): every item must say what was shown and for which skill; marks are re-checked
    function cleanSheet(x) {
      if (!isObj(x) || !str(x.id) || !Array.isArray(x.items) || !x.items.length) return null;
      var ok = x.items.every(function (it) {
        return isObj(it) && str(it.item) && str(it.skill) && (it.lesson === undefined || str(it.lesson)) &&
          (it.type === undefined || typeof it.type === "string");
      });
      if (!ok) return null;
      var s = clone(x), marks = Array.isArray(x.marks) ? x.marks : [];
      if (s.lesson !== undefined && !str(s.lesson)) return null;
      s.marks = s.items.map(function (it, k) { return cleanMark(marks[k], it); });
      s.status = s.status === "marked" || s.status === "photos" ? s.status : "waiting";
      if (s.photos !== undefined) s.photos = SLK.photos ? SLK.photos.cleanRefs(s.photos, s.id) : [];
      if (s.photographed !== undefined && (typeof s.photographed !== "string" || SLK.evidence.parseTime(s.photographed) === null)) delete s.photographed;
      if (s.settled !== undefined && (typeof s.settled !== "string" || SLK.evidence.parseTime(s.settled) === null)) delete s.settled;
      s.pos = nextPos({ done: s.marks });
      if (typeof s.created !== "string" || SLK.evidence.parseTime(s.created) === null) s.created = iso(clock());
      return s;
    }

    var sheets = {
      add: function (sheet, now) {
        if (!isObj(sheet) || !Array.isArray(sheet.items)) return { ok: false, error: "not_a_sheet" };
        var s = clone(sheet);
        if (!str(s.id)) s.id = SLK.makeId("p");
        var found = findSheet(s.id);
        if (found) return { ok: true, sheet: clone(found.list[found.i]), existed: true };
        s.created = iso(nowMs(now));
        s.marks = s.items.map(function () { return null; });
        s.pos = 0;
        s.status = "waiting";
        var w = saveSheets(sheetList().concat([s]));
        return { ok: w.ok, sheet: clone(s), error: w.error };
      },
      get: function (id) { var f = findSheet(id); return f ? clone(f.list[f.i]) : null; },
      list: function () { return clone(sheetList()); },
      waiting: function () { return clone(sheetList().filter(function (x) { return x.status === "waiting"; })); },
      mark: function (id, index, mark) {
        var f = findSheet(id);
        if (!f) return { ok: false, error: "no_such_sheet" };
        var s = clone(f.list[f.i]);
        if (typeof index !== "number" || index < 0 || index >= s.items.length) return { ok: false, error: "no_such_item" };
        if (mark === null || mark === undefined) s.marks[index] = null;
        else {
          s.marks[index] = cleanMark(mark, s.items[index]) || { score: 0, max: itemMax(s.items[index]), support: "none" };
        }
        s.pos = nextPos({ done: s.marks });
        var list = f.list.slice();
        list[f.i] = s;
        var w = saveSheets(list);
        return { ok: w.ok, pos: s.pos, marked: s.marks.filter(Boolean).length, error: w.error };
      },
      finish: function (id, now, o) {
        o = o || {};
        var f = findSheet(id);
        if (!f) return { ok: false, error: "no_such_sheet", events: [], added: 0 };
        var s = clone(f.list[f.i]);
        if (s.status === "marked") return { ok: true, events: [], added: 0, already: true };
        var ms = nowMs(now), evs = [], missing = [];
        if (!Array.isArray(s.marks)) s.marks = [];
        s.items.forEach(function (it, k) {
          if (!isObj(it)) return;
          var m = isObj(s.marks[k]) ? s.marks[k] : null;
          if (!m && o.rest === "right") m = s.marks[k] = { score: itemMax(it), max: itemMax(it), support: "none" };
          if (!m) { missing.push(k); return; }
          evs.push(SLK.evidence.make({ t: iso(ms), lesson: it.lesson || s.lesson, skill: it.skill, item: it.item,
            // a sheet that printed the help itself (copy_text below its last stage: the text to trace or copy) is
            // never an alone answer, whatever the card says
            component: it.type, score: m.score, max: m.max,
            support: it.support === "unknown" && m.support === "none" ? "unknown" : m.support,
            response: typeof it.response === "string" ? it.response : answerOf(it.type),
            where: "paper", by: "parent_tap", status: "final" }, { now: ms }));
        });
        if (missing.length) return { ok: false, error: "unmarked", unmarked: missing, events: [], added: 0 };
        var r = addEvents(evs);
        s.status = "marked";
        s.marked = iso(ms);
        s.pos = s.items.length;
        var list = f.list.slice();
        list[f.i] = s;
        var w = saveSheets(list);
        var res = { ok: r.ok && w.ok && r.invalid.length === 0, events: evs, added: r.added, invalid: r.invalid };
        if (!r.ok || !w.ok) res.error = r.error || w.error;
        return res;
      },
      photographed: function (id, now, o) {
        o = o || {};
        var f = findSheet(id);
        if (!f) return { ok: false, error: "no_such_sheet", events: [] };
        var s = clone(f.list[f.i]), ms = nowMs(now), evs = [];
        if (s.status === "marked") return { ok: false, error: "marked", events: [] };
        s.items.forEach(function (it) {
          if (!isObj(it)) return;
          evs.push(SLK.evidence.make({ t: iso(ms), lesson: it.lesson || s.lesson, skill: it.skill, item: it.item,
            component: it.type, score: 0, max: itemMax(it), support: "unknown",
            response: typeof it.response === "string" ? it.response : answerOf(it.type),
            where: "paper", by: "school_paper", status: "waiting" }, { now: ms }));
        });
        var r = addEvents(evs);
        s.marks = s.items.map(function () { return null; });
        s.pos = 0;
        s.photographed = iso(ms);
        if (Array.isArray(o.photos)) s.photos = SLK.photos ? SLK.photos.cleanRefs(o.photos, s.id) : [];
        s.status = "photos";
        var list = f.list.slice();
        list[f.i] = s;
        var w = saveSheets(list);
        return { ok: r.ok && w.ok, events: evs, error: r.error || w.error };
      },
      photos: function (id, list) {
        var f = findSheet(id);
        if (!f) return { ok: false, error: "no_such_sheet", photos: [] };
        var s = clone(f.list[f.i]);
        s.photos = SLK.photos ? SLK.photos.cleanRefs(list, s.id) : [];
        var l2 = f.list.slice();
        l2[f.i] = s;
        var w = saveSheets(l2);
        return { ok: w.ok, photos: clone(s.photos), error: w.error };
      },
      settle: function (id, now) {
        var f = findSheet(id);
        if (!f) return { ok: false, error: "no_such_sheet" };
        var s = clone(f.list[f.i]);
        s.settled = iso(nowMs(now));
        var l2 = f.list.slice();
        l2[f.i] = s;
        var w = saveSheets(l2);
        return { ok: w.ok, error: w.error };
      },
      remove: function (id) {
        var f = findSheet(id);
        if (!f) return { ok: true, removed: false };
        var list = f.list.slice();
        list.splice(f.i, 1);
        return { ok: write(P + "sheets", list).ok, removed: true };
      }
    };

    // ---------------------------------------------------------- backup, snapshot, restore

    function backupRec() { return read(P + "backup", isObj, { last: null }); }
    var backup = {
      last: function () { var b = backupRec(); return typeof b.last === "string" ? b.last : null; },
      done: function (now) { return write(P + "backup", { last: iso(nowMs(now)) }); },
      due: function (now, days) {
        days = typeof days === "number" && days > 0 ? days : 14;
        if (!eventsNow().length) return false;
        var base = SLK.evidence.parseTime(backup.last());
        if (base === null) base = SLK.evidence.parseTime(meta.created);
        if (base === null) return true;
        return nowMs(now) - base >= days * DAY;
      }
    };

    function snapshot(now) {
      var ls = {};
      lessonIndex().forEach(function (x) {
        var rec = lessonRec(x.id);
        if (rec) ls[x.id] = { added: x.added, current: rec.current, order: rec.order.slice(), versions: clone(rec.versions) };
      });
      return {
        slk: 1, kind: "snapshot", v: VERSION, created: iso(nowMs(now)),
        settings: readSettings(), lessons: ls, events: clone(eventsNow()),
        requests: requests.list(), sheets: clone(sheetList()), backup: { last: backup.last() }
      };
    }

    function restore(snap) {
      if (typeof snap === "string") {
        try { snap = JSON.parse(snap); } catch (e) { return { ok: false, error: "unreadable" }; }
      }
      if (!isObj(snap) || snap.kind !== "snapshot") return { ok: false, error: "not_a_snapshot" };
      var out = { ok: true, events: { added: 0, duplicates: 0, invalid: [] }, lessons: 0, lessonsNew: 0, lessonsUpdated: 0,
        rejected: [], requests: 0, sheets: 0, settings: [] };
      var hadEvents = eventsNow().length > 0;
      var fail = function (r) { if (r && r.ok === false) { out.ok = false; out.error = out.error || r.error; } };

      if (Array.isArray(snap.events)) {
        var r = addEvents(snap.events);
        out.events = { added: r.added, duplicates: r.duplicates, invalid: r.invalid };
        fail(r);
      }
      if (isObj(snap.lessons)) {
        Object.keys(snap.lessons).forEach(function (id) {
          var src = snap.lessons[id];
          if (!isObj(src) || !isObj(src.versions)) return;
          var rec = lessonRec(id);
          rec = rec ? clone(rec) : null;
          var wasNew = !rec;
          var order = Array.isArray(src.order) ? src.order : Object.keys(src.versions);
          var changed = false, other = [];
          order.forEach(function (ver) {
            if (typeof ver !== "string" || !Object.prototype.hasOwnProperty.call(src.versions, ver)) return;
            var v = src.versions[ver];
            if (!isObj(v) || !isObj(v.lesson)) return;
            var L = checkLesson(v.lesson, id);
            if (!L) { out.rejected.push({ lesson: id, version: ver }); return; }
            if (!rec) rec = { id: id, current: ver, versions: {}, order: [] };
            if (rec.versions[ver]) {
              // the same version number with other content: two phones each added the assistant's items (E4)
              if (!SLK.util.deepEqual(rec.versions[ver].lesson, L)) other.push(L);
              return;
            }
            rec.versions[ver] = { lesson: L, added: typeof v.added === "string" ? v.added : iso(clock()) };
            rec.order.push(ver);
            changed = true;
            out.lessons++;
          });
          if (rec && changed) {
            if (str(src.current) && rec.versions[src.current] &&
                (!rec.versions[rec.current] || cmpSemver(src.current, rec.current) > 0)) rec.current = src.current;
            if (!rec.versions[rec.current]) rec.current = rec.order[rec.order.length - 1];
          }
          // Their items that this device lacks go into a new version on top of the current one: nothing is lost, and
          // their answers to those items have their questions. An item id both have keeps this device's text.
          if (rec && other.length && rec.versions[rec.current]) {
            var merged = clone(rec.versions[rec.current].lesson), haveItem = {}, haveSkill = {}, more = 0;
            merged.items.forEach(function (it) { if (isObj(it) && str(it.id)) haveItem[it.id] = true; });
            merged.skills.forEach(function (sk) { if (isObj(sk) && str(sk.id)) haveSkill[sk.id] = true; });
            other.forEach(function (L2) {
              (L2.skills || []).forEach(function (sk) {
                if (isObj(sk) && str(sk.id) && !haveSkill[sk.id]) { merged.skills.push(clone(sk)); haveSkill[sk.id] = true; more++; }
              });
              (L2.items || []).forEach(function (it) {
                if (isObj(it) && str(it.id) && !haveItem[it.id]) { merged.items.push(clone(it)); haveItem[it.id] = true; more++; }
              });
            });
            if (more) {
              var top = rec.order.reduce(function (a, b) { return cmpSemver(a, b) >= 0 ? a : b; }, rec.current);
              var mm = /^([0-9]+)\.([0-9]+)\.([0-9]+)/.exec(top), nv = mm ? mm[1] + "." + mm[2] + "." + (parseInt(mm[3], 10) + 1) : top + ".1";
              while (rec.versions[nv]) nv = nv.replace(/([0-9]+)$/, function (d) { return String(parseInt(d, 10) + 1); });
              merged.version = nv;
              var ML = checkLesson(merged, id);
              if (!ML) out.rejected.push({ lesson: id, version: nv });
              else {
                rec.versions[nv] = { lesson: ML, added: iso(clock()) };
                rec.order.push(nv);
                rec.current = nv;
                changed = true;
                out.lessons++;
              }
            }
          }
          if (!rec || !changed) return;
          if (wasNew) out.lessonsNew++; else out.lessonsUpdated++;
          fail(write(lessonKey(id), rec));
          var idx = lessonIndex();
          if (!idx.some(function (x) { return x.id === id; })) {
            fail(write(P + "lessons", idx.concat([{ id: id, added: typeof src.added === "string" ? src.added : iso(clock()) }])));
          }
        });
      }
      if (Array.isArray(snap.requests)) {
        snap.requests.forEach(function (q) { if (isObj(q) && str(q.id)) { var r2 = requests.add(q); if (r2.added) out.requests++; fail(r2); } });
      }
      if (Array.isArray(snap.sheets)) {
        var list = sheetList(), have = {};
        list.forEach(function (x) { if (isObj(x)) have[x.id] = true; });
        var add = snap.sheets.map(cleanSheet).filter(function (x) { return x && !have[x.id]; });
        if (add.length) { out.sheets = add.length; fail(saveSheets(list.concat(clone(add)))); }
      }
      if (isObj(snap.settings) && isObj(snap.settings.child)) {
        var mine = readSettings().child, patch = {};
        ["gender", "lang", "exam_date"].forEach(function (k) {
          if ((mine[k] === null || mine[k] === undefined) && snap.settings.child[k] !== null && snap.settings.child[k] !== undefined) {
            patch[k] = snap.settings.child[k];
          }
        });
        if (Object.keys(patch).length) {
          var sr = settings.set({ child: patch });
          Object.keys(patch).forEach(function (k) {
            if (!sr.errors.some(function (e) { return e.path === "child." + k; })) out.settings.push(k);
          });
          if (sr.error) fail(sr);
        }
      }
      // The file's backup time counts only on a device that had no answers of its own (a fresh install): what is
      // here then is exactly what the file holds. A time in the future (a wrong clock) is never taken.
      if (!hadEvents && isObj(snap.backup) && typeof snap.backup.last === "string") {
        var theirs = SLK.evidence.parseTime(snap.backup.last), ours = SLK.evidence.parseTime(backup.last());
        if (theirs !== null && theirs <= clock() + DAY && (ours === null || theirs > ours)) {
          fail(write(P + "backup", { last: iso(theirs) }));
        }
      }
      return out;
    }

    function state() {
      return {
        lessons: lessons.all(),
        events: events.list(),
        profile: { exam_date: readSettings().child.exam_date },
        pending: { requests: requests.list() }
      };
    }

    return {
      kind: kind,
      version: VERSION,
      problems: function () { return clone(problems); },
      flush: flush,
      lessons: lessons,
      events: events,
      settings: settings,
      requests: requests,
      session: session,
      sheets: sheets,
      backup: backup,
      snapshot: snapshot,
      restore: restore,
      state: state,
      stats: function () { meta = read(P + "meta", isObj, meta) || meta; return { finished: typeof meta.finished === "number" ? meta.finished : 0 }; }
    };
  }

  SLK.store = { open: open, memoryStorage: memoryStorage, VERSION: VERSION, OLD_EVENTS: OLD_EVENTS };
})(typeof globalThis !== "undefined" ? globalThis : this);
