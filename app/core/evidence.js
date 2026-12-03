/* Study Loop Kit — evidence log and skill status (contract §5).
 * Mirrored in tools/slk_evidence.py; both run tests/fixtures/status/*.json and tests/fixtures/events/*.json.
 *
 * SLK.evidence.make(fields, opts{now, rng})       -> a new event (id "e-<12 base36>", status "final")
 * SLK.evidence.validate(event)                    -> {valid, errors}
 * SLK.evidence.merge(listA, listB, …)             -> union by id (first copy kept), sorted by time then id
 * SLK.evidence.effective(events, now?)            -> final, not replaced, readable events up to now, sorted
 * SLK.evidence.status(events, skillIds, now, opts{exam_date, lesson})
 *   -> {skillId: {state, barrier, next_due, last_alone, attempts, secure_since}}
 *
 * Rules (contract §5) and the choices made where it is silent (identical in Python):
 * - alone = support "none"; right = score/max >= 0.75. "unknown" support is NOT alone.
 * - Only final events count; "waiting" events are ignored. Events after `now` are ignored. Events without a
 *   readable time, skill, score or max (> 0) are ignored.
 * - Corrections: an event is hidden when a FINAL event with a readable time at or before `now` names it in
 *   "replaces" (chains work: A <- B <- C keeps only C). A waiting correction (photographed, not marked yet) or a
 *   future-dated one hides nothing. Two final events that replace each other both disappear.
 * - Attempts are ordered by time, then id (compared as UTF-16 code units, as JavaScript compares strings).
 * - secure: after the last alone wrong attempt (or from the start), the first moment when there is one right
 *   alone "produced"/"action" answer, or right alone "selected" answers in two different components, counting
 *   only attempts whose "component" is a non-empty text. That moment is `secure_since`.
 * - retained: secure, and a right alone attempt at least 7 × 24 h after secure_since.
 * - gap: any final attempt but not secure.
 * - barrier (gap only):
 *     null     when the last alone attempt is right (promotion waits for more evidence, plan B9), or when there
 *              is no alone attempt and every right attempt has support "unknown" (nothing is known about help);
 *     reading  no right alone attempt ever, and a right "read_aloud" attempt;
 *     writing  no right alone attempt ever, a right "oral_only" attempt, and no wrong alone attempt other than a
 *              "produced" one (writing is what failed, if anything; a wrong chosen answer is not a writing problem);
 *     recall   a right alone "selected" attempt and a wrong alone "produced" attempt (any order);
 *     concept  otherwise. First matching rule wins, in this order, over all attempts on the skill.
 * - next_due (secure/retained; null otherwise): days are UTC days. Becoming secure sets
 *   next_due = start of (day of secure_since + 1 day). A right alone attempt at or after next_due is a check:
 *   the k-th check sets next_due = start of (its day + [3, 7, 14, 30, 30…][k-1] days). Right alone attempts
 *   before next_due neither advance nor reset the schedule.
 * - exam_date: a calendar day; only its leading YYYY-MM-DD is read (a time or zone after it is ignored).
 *   cap = start of (exam day − 2 days). For a base moment (secure_since or the last check) before the exam day,
 *   an interval that would end after cap ends at max(cap, the day after the base) instead: every secure skill is
 *   due by the start of the last two days, and a check made in those two days is due again the next day ("the
 *   last two days re-check everything"). From the exam day on, the normal intervals apply again.
 * - opts.lesson: only events whose "lesson" equals it (skill ids are lesson-local).
 * - now: missing or unreadable -> the current time (never "no cut-off").
 * - Times are returned as "YYYY-MM-DDTHH:MM:SSZ" (UTC, seconds). Input times without a zone are UTC. Readable
 *   times run from 1970-01-01T00:00:00Z to 9998-12-31T23:59:59.999Z (text, epoch ms or Date), so a next_due
 *   always has a four-digit year.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  var U = SLK.util;

  var DAY = 86400000;
  var MAX_MS = 253370764799999; // 9998-12-31T23:59:59.999Z
  var INTERVALS = [1, 3, 7, 14, 30];
  var SUPPORT = ["none", "read_aloud", "oral_only", "hint", "unknown"];
  var RESPONSE = ["selected", "produced", "action"];
  var WHERE = ["app", "paper", "school"];
  var BY = ["auto", "parent_tap", "parent_override", "assistant", "school_paper"];
  var STATUS = ["final", "waiting"];
  var KEY_ORDER = ["id", "t", "lesson", "skill", "item", "component", "score", "max", "support", "response",
    "where", "by", "status", "replaces", "note"];

  var EVENT = {
    type: "object",
    required: ["id", "t", "lesson", "skill", "item", "component", "score", "max", "support", "response", "where", "by", "status"],
    properties: {
      id: { type: "string", pattern: "^e-[0-9a-z]{4,32}$" },
      t: { type: "string", minLength: 10 },
      lesson: { type: "string", minLength: 1 },
      skill: { type: "string", minLength: 1 },
      item: { type: "string", minLength: 1 },
      component: { type: "string", minLength: 1 },
      score: { type: "number", minimum: 0 },
      max: { type: "number", minimum: 0 },
      support: { type: "string", "enum": SUPPORT },
      response: { type: "string", "enum": RESPONSE },
      where: { type: "string", "enum": WHERE },
      by: { type: "string", "enum": BY },
      status: { type: "string", "enum": STATUS, "default": "final" },
      replaces: { type: "string", pattern: "^e-[0-9a-z]{4,32}$" },
      note: { type: "string" }
    }
  };

  // ------------------------------------------------------------ time

  var TIME_RE = /^([0-9]{4})-([0-9]{2})-([0-9]{2})(?:[T ]([0-9]{2}):([0-9]{2})(?::([0-9]{2})(?:\.([0-9]{1,3})[0-9]*)?)?)?(Z|[+-][0-9]{2}:?[0-9]{2})?$/;

  function daysInMonth(y, m) {
    return [31, (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
  }

  // ISO text (or epoch ms, or a Date) -> epoch ms, or null.
  function parseTime(v) {
    if (typeof v === "number") return inRange(isFinite(v) ? Math.floor(v) : null);
    if (v instanceof Date) return inRange(isNaN(v.getTime()) ? null : v.getTime());
    if (typeof v !== "string") return null;
    var m = TIME_RE.exec(v.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, ""));
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3], h = m[4] ? +m[4] : 0, mi = m[5] ? +m[5] : 0, s = m[6] ? +m[6] : 0;
    var ms = m[7] ? +((m[7] + "00").slice(0, 3)) : 0;
    if (y < 1970 || y > 9998 || mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo) || h > 23 || mi > 59 || s > 59) return null;
    var off = 0;
    if (m[8] && m[8] !== "Z") {
      var z = m[8].replace(":", ""), sign = z.charAt(0) === "-" ? -1 : 1;
      var oh = +z.slice(1, 3), om = +z.slice(3, 5);
      if (oh > 23 || om > 59) return null;
      off = sign * (oh * 60 + om) * 60000;
    }
    return inRange(Date.UTC(y, mo - 1, d, h, mi, s, ms) - off);
  }

  function inRange(ms) { return ms === null || ms < 0 || ms > MAX_MS ? null : ms; }

  // now -> epoch ms; missing or unreadable -> the current time.
  function nowMs(now) {
    var ms = now === undefined || now === null ? null : parseTime(now);
    return ms === null ? Date.now() : ms;
  }

  // exam_date -> start of the exam day (epoch ms), or null. Only the leading YYYY-MM-DD of a text counts.
  function examDay(v) {
    if (typeof v === "string") {
      var m = /^[ \t\r\n]*([0-9]{4}-[0-9]{2}-[0-9]{2})/.exec(v);
      return m ? parseTime(m[1]) : null;
    }
    var ms = parseTime(v);
    return ms === null ? null : dayStart(ms);
  }

  function fmtTime(ms) {
    if (ms === null || ms === undefined) return null;
    return new Date(ms).toISOString().slice(0, 19) + "Z";
  }

  function dayStart(ms) { return ms - (((ms % DAY) + DAY) % DAY); }

  // ------------------------------------------------------------ events

  function make(fields, opts) {
    opts = opts || {};
    fields = fields || {};
    var now = nowMs(opts.now);
    var ev = {};
    var base = {
      id: fields.id || SLK.makeId("e", opts.rng),
      t: fields.t || fmtTime(now),
      status: fields.status || "final",
      support: fields.support || "unknown"
    };
    KEY_ORDER.forEach(function (k) {
      if (U.has(base, k)) ev[k] = base[k];
      else if (U.has(fields, k) && fields[k] != null) ev[k] = fields[k];
    });
    Object.keys(fields).forEach(function (k) {
      if (!U.has(ev, k) && fields[k] != null) ev[k] = fields[k];
    });
    return ev;
  }

  function validate(ev) {
    var r = SLK.schema.check(EVENT, ev, { root: "the event" });
    var errors = r.errors.slice();
    if (U.isObject(ev)) {
      if (typeof ev.t === "string" && parseTime(ev.t) === null) {
        errors.push({ path: "t", rule: "time", expected: "a date and time like 2026-12-03T18:40:00Z",
          got: SLK.schema.describe(ev.t), fix: "Write \"t\" as YYYY-MM-DDTHH:MM:SSZ." });
      }
      if (typeof ev.max === "number" && ev.max === 0) {
        errors.push({ path: "max", rule: "max_positive", expected: "a number above 0", got: "the number 0",
          fix: "Set \"max\" to the points of the item (1 when it is right/wrong)." });
      }
      if (typeof ev.score === "number" && isFinite(ev.score) && typeof ev.max === "number" && isFinite(ev.max) &&
          ev.max > 0 && ev.score > ev.max) {
        errors.push({ path: "score", rule: "score_max", expected: "a score not above max (" + U.fmtNum(ev.max) + ")",
          got: SLK.schema.describe(ev.score), fix: "Lower \"score\" or raise \"max\"." });
      }
      if (typeof ev.replaces === "string" && ev.replaces === ev.id) {
        errors.push({ path: "replaces", rule: "replaces_self", expected: "the id of another event",
          got: SLK.schema.describe(ev.replaces), fix: "Point \"replaces\" at the event being corrected." });
      }
    }
    return { valid: errors.length === 0, errors: errors };
  }

  function sortKey(a, b) {
    var ta = U.isObject(a) ? parseTime(a.t) : null, tb = U.isObject(b) ? parseTime(b.t) : null;
    if (ta === null && tb !== null) return 1;
    if (tb === null && ta !== null) return -1;
    if (ta !== null && tb !== null && ta !== tb) return ta < tb ? -1 : 1;
    var ia = U.isObject(a) ? String(a.id) : "", ib = U.isObject(b) ? String(b.id) : "";
    return ia < ib ? -1 : ia > ib ? 1 : 0;
  }

  function merge() {
    var seen = Object.create(null), out = [];
    for (var a = 0; a < arguments.length; a++) {
      var list = arguments[a];
      if (!Array.isArray(list)) continue;
      list.forEach(function (ev) {
        if (!U.isObject(ev) || typeof ev.id !== "string" || seen[ev.id]) return;
        seen[ev.id] = true;
        out.push(ev);
      });
    }
    return out.sort(sortKey);
  }

  function usable(ev) {
    return U.isObject(ev) && typeof ev.id === "string" && typeof ev.skill === "string" &&
      typeof ev.score === "number" && isFinite(ev.score) && typeof ev.max === "number" && isFinite(ev.max) &&
      ev.max > 0 && parseTime(ev.t) !== null;
  }

  // now: omitted -> no time cut-off; given but unreadable -> the current time.
  function effective(events, now) {
    var cut = now === undefined || now === null ? null : nowMs(now);
    var replaced = Object.create(null);
    (events || []).forEach(function (ev) {
      if (!U.isObject(ev) || typeof ev.replaces !== "string") return;
      if ((ev.status === undefined ? "final" : ev.status) !== "final") return;
      var t = parseTime(ev.t);
      if (t === null || (cut !== null && t > cut)) return;
      replaced[ev.replaces] = true;
    });
    var seen = Object.create(null), out = [];
    (events || []).forEach(function (ev) {
      if (!usable(ev) || seen[ev.id] || replaced[ev.id]) return;
      if ((ev.status === undefined ? "final" : ev.status) !== "final") return;
      if (cut !== null && parseTime(ev.t) > cut) return;
      seen[ev.id] = true;
      out.push(ev);
    });
    return out.sort(sortKey);
  }

  // ------------------------------------------------------------ status

  function isAlone(a) { return a.support === "none"; }
  function isRight(a) { return a.score / a.max >= 0.75; }

  // exam: null or {day, cap} (start of the exam day, start of exam day − 2 days)
  function due(base, k, exam) {
    var d = dayStart(base) + INTERVALS[Math.min(k, INTERVALS.length - 1)] * DAY;
    if (exam && base < exam.day && d > exam.cap) d = Math.max(exam.cap, dayStart(base) + DAY);
    return d;
  }

  function skillStatus(att, exam) {
    var st = { state: "new", barrier: null, next_due: null, last_alone: null, attempts: att.length, secure_since: null };
    if (!att.length) return st;

    var lastWrong = -1, lastAlone = -1, i;
    for (i = 0; i < att.length; i++) {
      if (isAlone(att[i])) {
        lastAlone = i;
        if (!isRight(att[i])) lastWrong = i;
      }
    }
    if (lastAlone >= 0) st.last_alone = fmtTime(parseTime(att[lastAlone].t));

    // secure point
    var s = -1, comps = Object.create(null), nComps = 0;
    for (i = lastWrong + 1; i < att.length && s < 0; i++) {
      var a = att[i];
      if (!isAlone(a) || !isRight(a)) continue;
      if (a.response === "produced" || a.response === "action") { s = i; break; }
      if (a.response === "selected" && typeof a.component === "string" && a.component !== "") {
        var c = a.component;
        if (!comps[c]) { comps[c] = true; nComps++; }
        if (nComps >= 2) { s = i; break; }
      }
    }

    if (s < 0) {
      st.state = "gap";
      st.barrier = barrier(att, lastAlone);
      return st;
    }

    var sMs = parseTime(att[s].t);
    st.state = "secure";
    st.secure_since = fmtTime(sMs);
    var k = 0, base = sMs, next = due(base, 0, exam), retained = false;
    for (i = s + 1; i < att.length; i++) {
      if (!isAlone(att[i]) || !isRight(att[i])) continue;
      var tMs = parseTime(att[i].t);
      if (tMs - sMs >= 7 * DAY) retained = true;
      if (tMs >= next) { k++; base = tMs; next = due(base, k, exam); }
    }
    if (retained) st.state = "retained";
    st.next_due = fmtTime(next);
    return st;
  }

  function barrier(att, lastAlone) {
    if (lastAlone >= 0 && isRight(att[lastAlone])) return null;
    var rightAlone = false, rightRead = false, rightOral = false, rightKnown = false, rightAny = false;
    var selRight = false, prodWrong = false, otherWrong = false;
    att.forEach(function (a) {
      var r = isRight(a);
      if (r) {
        rightAny = true;
        if (a.support !== "unknown") rightKnown = true;
        if (a.support === "none") rightAlone = true;
        if (a.support === "read_aloud") rightRead = true;
        if (a.support === "oral_only") rightOral = true;
      }
      if (isAlone(a)) {
        if (r && a.response === "selected") selRight = true;
        if (!r && a.response === "produced") prodWrong = true;
        if (!r && a.response !== "produced") otherWrong = true;
      }
    });
    if (lastAlone < 0 && rightAny && !rightKnown) return null;
    if (!rightAlone && rightRead) return "reading";
    if (!rightAlone && rightOral && !otherWrong) return "writing";
    if (selRight && prodWrong) return "recall";
    return "concept";
  }

  function status(events, skillIds, now, opts) {
    opts = opts || {};
    var cut = nowMs(now);
    var exam = null;
    if (opts.exam_date) {
      var ex = examDay(opts.exam_date);
      if (ex !== null) exam = { day: ex, cap: ex - 2 * DAY };
    }
    var eff = effective(events, cut).filter(function (ev) {
      return !opts.lesson || ev.lesson === opts.lesson;
    });
    if (!Array.isArray(skillIds)) {
      skillIds = [];
      eff.forEach(function (ev) { if (skillIds.indexOf(ev.skill) < 0) skillIds.push(ev.skill); });
    }
    var out = {};
    skillIds.forEach(function (sid) {
      out[sid] = skillStatus(eff.filter(function (ev) { return ev.skill === sid; }), exam);
    });
    return out;
  }

  SLK.evidence = {
    make: make,
    validate: validate,
    merge: merge,
    effective: effective,
    status: status,
    parseTime: parseTime,
    fmtTime: fmtTime,
    dayStart: dayStart,
    isAlone: isAlone,
    isRight: isRight,
    EVENT: EVENT,
    INTERVALS: INTERVALS,
    SUPPORT: SUPPORT, RESPONSE: RESPONSE, WHERE: WHERE, BY: BY, STATUS: STATUS
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
