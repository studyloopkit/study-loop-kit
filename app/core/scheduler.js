/* Study Loop Kit — the scheduler: which items make tonight's session or a printed sheet (contract §6, plan §4.6).
 * Pure and deterministic: no DOM, no storage, no clock, no time zone. The same (state, now, opts) gives the same
 * result; the caller passes `now` and the device's offset from UTC.
 *
 * SLK.scheduler.session(state, now, opts) -> {items, minutes, reasons, ask, next_check, day, seed}
 * SLK.scheduler.sheet(state, now, opts)   -> the same shape + {recipe}; recipe "check" (diagnostic) or "review"
 *
 *   state = {lessons: [lesson…], events: [event…], profile: {exam_date?}, pending: {requests: [request…]}}
 *           lessons are loaded lessons (accepted items); a lesson without a text id or without items is skipped.
 *   now   = ISO text, epoch ms or Date. Unreadable -> an empty result with reason "bad_time" (never the clock).
 *   opts  = {tzOffsetMinutes   local time minus UTC, in minutes (Algeria +60, New York -300); default 0
 *            size              items in a session (default 8; a sheet "review" 10); 1..60
 *            minutes           when size is not given: size = round(minutes × 0.8) (10 minutes -> 8 items)
 *            seed              any text; default the local date, so a session is stable for the day
 *            lesson            only this lesson id
 *            perSkill          most items of one skill in one session (default 3; a "check" sheet: 1 or 2)
 *            weights           {component: exam-format weight}, overrides the defaults below; on a "check" sheet
 *                              (the plan's exam_formats) the types come in proportion to their weights, others 0.5,
 *                              weight 0 only when a skill has no other type
 *            components        list of component names the app can show; items of other types are never picked
 *                              (items of a display-only component, "answer": "none" in its spec, are never picked:
 *                              they are read, not answered; contract §4)
 *            extra             true: when room is left, early practice of secure skills that are not due yet
 *            recipe            sheet only: "check" | "review" (default)}
 *
 *   items[k] = {lesson, item, seed, purpose, skill, type, why, read_aloud?}
 *     item is the lesson's item id; the variant shown is SLK.kit.variant(item, seed) ("<item>#<seed>").
 *     purpose: first (first check of a lesson) · check (alone, fresh format) · train (gap practice) ·
 *              reteach (a re-teach request is waiting) · new (one new skill)
 *     why:     first · due · second_format · recall · reading · writing · concept · reteach · new · extra · diagnostic
 *     read_aloud: true for a skill that is right only when read to (the shell offers Listen at once)
 *   minutes   = ceil(items × 1.25)
 *   reasons   = short codes, in this order, each at most once (the UI turns them into words; never counts):
 *               exam_last_days · exam_soon · back_after_break · first_check · due · reteach_waiting ·
 *               reteach_late · gap · second_format · new_skill · extra · waiting_marks · nothing_due · no_lessons ·
 *               bad_time · unknown_recipe
 *   ask       = [{kind: "reteach", lesson, skill}] skills where help with the idea is needed (wrong even with help)
 *               and no re-teach request is pending: the Home card "Your assistant can help with n things"
 *   next_check = the earliest next check after now of a secure skill (ISO) or null; day = local YYYY-MM-DD
 *
 * Rules (plan §4.6 rules 1–9, contract §6), in the order items are added until the session is full:
 *   1. Due checks: secure/retained skills whose next_due <= now (evidence.status with the exam date, so the exam
 *      compresses the schedule and the last two days re-check everything). One alone item each, exam-like format.
 *   2. Re-teach requests waiting (state.pending.requests kind "reteach", skill not secure): its fact card, then
 *      the easiest other format (rule 9, D6: never blocked on the assistant). A request older than 5 days (its
 *      "t", else "created") adds the reason reteach_late; a request on a secure skill is ignored.
 *   3. Gaps by barrier: recall -> cloze/copy_text, else a produced answer · writing -> the same · reading -> any
 *      format with read-aloud offered (do_the_verb first when a lesson has it) · concept -> fact card, then a
 *      format other than the one answered wrong · null (right alone once, not yet secure, B9) -> an alone item in
 *      a component not yet answered right alone, produced first.
 *   4. First check of a lesson with no answer at or before now: one item per skill, in skill order.
 *   5. At most one new skill of a played lesson (none when a first check was added). In the last two days before
 *      the exam: every skill of a played lesson that was never checked (a first check cut short at midnight).
 *   6. More practice for the same gaps, round by round, up to perSkill items per skill.
 *   7. opts.extra only: early practice of secure skills, soonest next check first.
 *   Within groups 1 and 3: priority = exam-format weight of the skill (best non-fact component it has) ×
 *   weakness (concept 4, recall/writing/reading 3, null 2; secure 2, retained 1) × days (due: local days since
 *   next_due + 1; gap: local days since the last answer, at least 1). Ties: lesson order, then skill order.
 *   No backlog: the size is fixed and no count of missed work exists in the result (B4). The reason
 *   back_after_break is given when at least 2 local days passed without an answer while something could be
 *   practised (a gap or new skill: from the day after the last answer; a secure skill: from its next check day).
 *   Items of a skill whose sheet was photographed and is not marked yet ("waiting" events, under 7 days old) are
 *   held: other skills are scheduled normally (C5). After 7 days the skill is scheduled again (rule 9).
 *   (A waiting event named in a "done" record's `dropped` list was left out by the parent and holds nothing.)
 *   Picking an item for a skill: never twice in a session; formats rotate (a component used last time or already
 *   in this session counts against it); then the least recently played item; then lesson order.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};

  var DAY = 86400000;
  var MS_MIN = 60000;
  var WEIGHT = { cloze: 3, passage: 2, sequence: 2, classify: 2, match: 2, choice: 1, truefalse: 1, fact: 0 };
  var EASE = { truefalse: 1, choice: 2, match: 3, classify: 4, sequence: 5, passage: 6, cloze: 7 };
  var ANSWER = { cloze: "produced", fact: "produced", copy_text: "produced", do_the_verb: "action" };
  var WEAK = { concept: 4, recall: 3, writing: 3, reading: 3, none: 2, secure: 2, retained: 1 };
  var REASONS = ["exam_last_days", "exam_soon", "back_after_break", "first_check", "due", "reteach_waiting",
    "reteach_late", "gap", "second_format", "new_skill", "extra", "waiting_marks", "nothing_due", "no_lessons",
    "bad_time", "unknown_recipe"];
  var WHY_REASON = { first: "first_check", due: "due", reteach: "reteach_waiting", recall: "gap", reading: "gap",
    writing: "gap", concept: "gap", second_format: "second_format", "new": "new_skill", extra: "extra" };
  var B36 = "0123456789abcdefghijklmnopqrstuvwxyz";
  var HOLD_DAYS = 7, LATE_DAYS = 5, BREAK_DAYS = 3, SOON_DAYS = 14;

  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
  function str(v) { return typeof v === "string" && v !== ""; }

  function parseTime(v) { return SLK.evidence.parseTime(v); }

  function tzOf(opts) {
    var z = opts.tzOffsetMinutes;
    return typeof z === "number" && isFinite(z) && Math.abs(z) <= 1080 ? Math.round(z) : 0;
  }

  function localDay(ms, tz) { return Math.floor((ms + tz * MS_MIN) / DAY); }
  function dayText(d) { return new Date(d * DAY).toISOString().slice(0, 10); }

  function examDayNum(v) {
    if (typeof v !== "string") return null;
    var m = /^[ \t\r\n]*([0-9]{4}-[0-9]{2}-[0-9]{2})/.exec(v);
    var ms = m ? parseTime(m[1]) : null;
    return ms === null ? null : Math.floor(ms / DAY);
  }

  function sizeOf(opts, dflt) {
    var n = opts.size;
    if (typeof n !== "number" || !isFinite(n)) {
      n = typeof opts.minutes === "number" && isFinite(opts.minutes) ? Math.round(opts.minutes * 0.8) : dflt;
    }
    return Math.max(1, Math.min(60, Math.floor(n)));
  }

  function makeSeed(base, lesson, item) {
    var r = SLK.rng(base + "|" + lesson + "|" + item), out = "";
    for (var i = 0; i < 4; i++) out += B36.charAt(Math.floor(r() * 36));
    return out;
  }

  // ------------------------------------------------------------ component facts

  function answerOf(type) {
    var sp = SLK.specs && Object.prototype.hasOwnProperty.call(SLK.specs, type) ? SLK.specs[type] : null;
    if (sp && typeof sp.answer === "string") return sp.answer;
    return ANSWER[type] || "selected";
  }

  function weightOf(type, opts) {
    var w = opts.weights;
    if (isObj(w) && typeof w[type] === "number" && isFinite(w[type])) return w[type];
    return Object.prototype.hasOwnProperty.call(WEIGHT, type) ? WEIGHT[type] : 1;
  }

  function examWeight(type, w) {
    return typeof w[type] === "number" && isFinite(w[type]) && w[type] >= 0 ? w[type] : 0.5;
  }

  function easeOf(type) {
    if (Object.prototype.hasOwnProperty.call(EASE, type)) return EASE[type];
    var a = answerOf(type);
    return a === "produced" ? 8 : a === "action" ? 6 : 5;
  }

  // ------------------------------------------------------------ reading the state

  function baseItem(v) {
    var s = String(v);
    var i = s.indexOf("#");
    return i < 0 ? s : s.slice(0, i);
  }

  // Everything the rules need, per lesson and per skill.
  function prepare(state, nowMs, opts) {
    var tz = tzOf(opts), today = localDay(nowMs, tz), nowIso = SLK.evidence.fmtTime(nowMs);
    var profile = isObj(state.profile) ? state.profile : {};
    var examDate = typeof profile.exam_date === "string" ? profile.exam_date : null;
    var events = Array.isArray(state.events) ? state.events.filter(isObj) : [];
    var requests = isObj(state.pending) && Array.isArray(state.pending.requests) ? state.pending.requests.filter(isObj) : [];
    var known = Array.isArray(opts.components) ? opts.components : null;
    var lessons = (Array.isArray(state.lessons) ? state.lessons : []).filter(function (L) {
      return isObj(L) && str(L.id) && Array.isArray(L.items) && Array.isArray(L.skills) &&
        (!opts.lesson || L.id === opts.lesson);
    });
    var seenLesson = Object.create(null);
    lessons = lessons.filter(function (L) { if (seenLesson[L.id]) return false; seenLesson[L.id] = true; return true; });

    var replacedAny = Object.create(null);
    events.forEach(function (ev) { if (str(ev.replaces)) replacedAny[ev.replaces] = true; });
    // waiting marks the parent left out (a "done" record's dropped ids: nobody could read them) hold nothing
    requests.forEach(function (q) {
      if (q.kind === "done" && Array.isArray(q.dropped)) q.dropped.forEach(function (id) { if (str(id)) replacedAny[id] = true; });
    });

    var out = { tz: tz, today: today, nowMs: nowMs, examDay: examDayNum(examDate), lessons: [], recs: [], held: false,
      lastAnswer: null, requests: requests };

    lessons.forEach(function (L, li) {
      var skillIds = [], skillPos = Object.create(null);
      L.skills.forEach(function (s) {
        if (isObj(s) && str(s.id) && !(s.id in skillPos)) { skillPos[s.id] = skillIds.length; skillIds.push(s.id); }
      });
      var bySkill = Object.create(null), seenItem = Object.create(null);
      L.items.forEach(function (it, ii) {
        if (!isObj(it) || !str(it.id) || !str(it.skill) || !str(it.type) || seenItem[it.id]) return;
        if (!(it.skill in skillPos) || (known && known.indexOf(it.type) < 0) || answerOf(it.type) === "none") return;
        seenItem[it.id] = true;
        (bySkill[it.skill] = bySkill[it.skill] || []).push({ id: it.id, type: it.type, idx: ii });
      });
      var mine = events.filter(function (ev) { return ev.lesson === L.id; });
      var fresh = !mine.some(function (ev) { var t = parseTime(ev.t); return t !== null && t <= nowMs; });
      var eff = SLK.evidence.effective(mine, nowMs);
      var status = SLK.evidence.status(mine, skillIds, nowIso, { exam_date: examDate, lesson: L.id });

      var lastPlayed = Object.create(null), perSkill = Object.create(null);
      eff.forEach(function (ev) {
        var t = parseTime(ev.t), b = baseItem(ev.item);
        if (!(b in lastPlayed) || t > lastPlayed[b]) lastPlayed[b] = t;
        var p = perSkill[ev.skill] = perSkill[ev.skill] || { lastComp: null, lastT: null, wrongComp: null, rightAlone: {} };
        p.lastComp = typeof ev.component === "string" ? ev.component : null;
        p.lastT = t;
        if (SLK.evidence.isAlone(ev)) {
          if (!SLK.evidence.isRight(ev)) { p.wrongComp = p.lastComp; p.rightAlone = {}; }
          else if (p.lastComp) p.rightAlone[p.lastComp] = true;
        }
        if (out.lastAnswer === null || t > out.lastAnswer) out.lastAnswer = t;
      });

      // skills held by a photographed sheet that is not marked yet (C5), for HOLD_DAYS at most
      var held = Object.create(null);
      mine.forEach(function (ev) {
        if (ev.status !== "waiting" || !str(ev.skill) || replacedAny[ev.id]) return;
        var t = parseTime(ev.t);
        if (t === null || t > nowMs || nowMs - t >= HOLD_DAYS * DAY) return;
        var marked = mine.some(function (o) {
          var ot = parseTime(o.t);
          return (o.status === undefined || o.status === "final") && o.item === ev.item && ot !== null && ot >= t && ot <= nowMs;
        });
        if (!marked) held[ev.skill] = true;
      });

      var lessonRec = { L: L, li: li, fresh: fresh, skills: [] };
      skillIds.forEach(function (sid, si) {
        var items = bySkill[sid];
        if (!items || !items.length) return;
        var p = perSkill[sid] || { lastComp: null, lastT: null, wrongComp: null, rightAlone: {} };
        var w = 1;
        items.forEach(function (it) { if (it.type !== "fact") w = Math.max(w, weightOf(it.type, opts)); });
        var rec = { lesson: L.id, li: li, si: si, skill: sid, items: items, st: status[sid], p: p,
          lastPlayed: lastPlayed, weight: w, held: !!held[sid], fresh: fresh, count: 0, comps: {} };
        rec.reteach = requests.filter(function (r) {
          return r.kind === "reteach" && r.lesson === L.id && r.skill === sid;
        });
        if (rec.held) out.held = true;
        lessonRec.skills.push(rec);
        out.recs.push(rec);
      });
      out.lessons.push(lessonRec);
    });
    return out;
  }

  // ------------------------------------------------------------ picking an item of a skill

  function cmp(a, b) {
    for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
    return 0;
  }

  // mode: check · second · recall · writing · reading · fact · other · easy
  // sheetTypes (a "check" sheet only): {component: times already on the sheet}; the least used type comes first, so a
  // diagnostic mixes question types (a fill-in for every skill is a worse test than fill-in, sorting, matching, choice)
  function pick(rec, mode, used, opts, sheetTypes) {
    var best = null, bestKey = null;
    rec.items.forEach(function (it) {
      var k = rec.lesson + "\u0000" + it.id;
      if (used[k]) return;
      var isFact = it.type === "fact" ? 1 : 0;
      if (mode === "fact" && !isFact) return;
      var rot = it.type === rec.p.lastComp || rec.comps[it.type] ? 1 : 0;
      var lp = it.id in rec.lastPlayed ? rec.lastPlayed[it.id] : -1;
      var w = -weightOf(it.type, opts), ans = answerOf(it.type), key;
      if (mode === "fact") key = [lp, it.idx];
      else if (mode === "second") key = [isFact, rec.p.rightAlone[it.type] ? 1 : 0, ans === "selected" ? 1 : 0, rot, w, lp, it.idx];
      else if (mode === "recall" || mode === "writing") {
        key = [isFact, it.type === "cloze" || it.type === "copy_text" ? 0 : ans === "produced" ? 1 : 2, rot, w, lp, it.idx];
      } else if (mode === "reading") key = [isFact, it.type === "do_the_verb" ? 0 : 1, rot, w, lp, it.idx];
      else if (mode === "other") key = [isFact, it.type === rec.p.wrongComp ? 1 : 0, rot, easeOf(it.type), lp, it.idx];
      else if (mode === "easy") key = [isFact, easeOf(it.type), lp, it.idx];
      else if (sheetTypes && isObj(opts.weights)) {
        // the subject's exam formats (the plan's exam_formats): each type in proportion to its weight (a weight 3
        // type comes 3 times for 1 of a weight 1 type); a type the exams do not use counts 0.5; weight 0 = only
        // when the skill has no other type (every skill still gets its question)
        var ew = examWeight(it.type, opts.weights);
        key = [isFact, ew > 0 ? 0 : 1, ((sheetTypes[it.type] || 0) + 1) / Math.max(ew, 0.25), rot, -ew, lp, it.idx];
      } else if (sheetTypes) key = [isFact, sheetTypes[it.type] || 0, rot, w, lp, it.idx];
      else key = [isFact, rot, w, lp, it.idx];
      if (!bestKey || cmp(key, bestKey) < 0) { best = it; bestKey = key; }
    });
    return best;
  }

  // ------------------------------------------------------------ the session

  function emptyResult(reasons, today) {
    return { items: [], minutes: 0, reasons: reasons, ask: [], next_check: null,
      day: today === null ? null : dayText(today), seed: null };
  }

  function byPriority(a, b) {
    return b.prio - a.prio || a.li - b.li || a.si - b.si;
  }

  function build(state, nowMs, opts, size, extraWhy) {
    var P = prepare(isObj(state) ? state : {}, nowMs, opts);
    var today = P.today;
    var seedBase = opts.seed !== undefined && opts.seed !== null ? String(opts.seed) : dayText(today);
    var items = [], used = Object.create(null), reasons = {};
    var lastDays = P.examDay !== null && today >= P.examDay - 2 && today < P.examDay;

    function add(rec, mode, purpose, why, extra) {
      if (items.length >= size) return false;
      var it = pick(rec, mode, used, opts);
      if (!it) return false;
      used[rec.lesson + "\u0000" + it.id] = true;
      rec.count++;
      rec.comps[it.type] = true;
      var row = { lesson: rec.lesson, item: it.id, seed: makeSeed(seedBase, rec.lesson, it.id), purpose: purpose,
        skill: rec.skill, type: it.type, why: why };
      if (extra && extra.read_aloud) row.read_aloud = true;
      items.push(row);
      return true;
    }

    var live = P.recs.filter(function (r) { return !r.held; });
    var played = live.filter(function (r) { return !r.fresh; });

    // 1. due checks
    var due = played.filter(function (r) {
      return (r.st.state === "secure" || r.st.state === "retained") && parseTime(r.st.next_due) <= nowMs;
    });
    due.forEach(function (r) {
      var days = Math.max(1, today - localDay(parseTime(r.st.next_due), P.tz) + 1);
      r.prio = r.weight * WEAK[r.st.state] * days;
    });
    due.sort(byPriority).forEach(function (r) { add(r, "check", "check", "due"); });

    // 2–3. re-teach requests, then gaps
    var open = played.filter(function (r) {
      return r.st.state === "gap" || (r.st.state === "new" && r.reteach.length > 0);
    });
    open.forEach(function (r) {
      var b = r.st.barrier || "none";
      var since = r.p.lastT === null ? 1 : Math.max(1, today - localDay(r.p.lastT, P.tz));
      r.prio = r.weight * (r.st.state === "new" ? WEAK.concept : WEAK[b]) * since;
    });
    var reteach = open.filter(function (r) { return r.reteach.length > 0; }).sort(byPriority);
    var gaps = open.filter(function (r) { return r.reteach.length === 0; }).sort(byPriority);

    reteach.forEach(function (r) {
      add(r, "fact", "reteach", "reteach");
      add(r, "easy", "reteach", "reteach");
    });
    gaps.forEach(function (r) {
      var b = r.st.barrier;
      if (b === null) add(r, "second", "check", "second_format");
      else if (b === "recall" || b === "writing") add(r, b, "train", b);
      else if (b === "reading") add(r, "reading", "train", "reading", { read_aloud: true });
      else {
        if (!add(r, "fact", "train", "concept") || items.length < size) add(r, "other", "train", "concept");
      }
    });

    // 4. first checks of lessons never played
    var firstAdded = false;
    P.lessons.forEach(function (lr) {
      if (!lr.fresh) return;
      lr.skills.forEach(function (r) { if (!r.held && add(r, "check", "first", "first")) firstAdded = true; });
    });

    // 5. at most one new skill; in the last two days before the exam, every skill never checked yet (a first check
    //    that was cut short leaves some): they are on the exam too, and "the last two days re-check everything"
    var fresh = played.filter(function (r) { return r.st.state === "new" && r.reteach.length === 0; });
    if (lastDays) fresh.forEach(function (r) { add(r, "check", "new", "new"); });
    else if (!firstAdded) {
      for (var i = 0; i < fresh.length; i++) if (add(fresh[i], "check", "new", "new")) break;
    }

    // 6. more practice for the same gaps, round by round
    var cap = typeof opts.perSkill === "number" && opts.perSkill >= 1 ? Math.floor(opts.perSkill) : 3;
    var more = reteach.concat(gaps), progress = true;
    while (progress && items.length < size) {
      progress = false;
      more.forEach(function (r) {
        if (r.count >= cap || items.length >= size) return;
        var b = r.st.barrier, ok;
        if (r.reteach.length) ok = add(r, "easy", "reteach", "reteach");
        else if (b === null) ok = add(r, "second", "check", "second_format");
        else if (b === "recall" || b === "writing") ok = add(r, b, "train", b);
        else if (b === "reading") ok = add(r, "reading", "train", "reading", { read_aloud: true });
        else ok = add(r, "other", "train", "concept");
        if (ok) progress = true;
      });
    }

    // 7. early practice, only when asked
    if (opts.extra === true) {
      played.filter(function (r) {
        return (r.st.state === "secure" || r.st.state === "retained") && r.count === 0;
      }).sort(function (a, b) {
        return parseTime(a.st.next_due) - parseTime(b.st.next_due) || a.li - b.li || a.si - b.si;
      }).forEach(function (r) { add(r, "check", "train", "extra"); });
    }

    // reasons
    if (P.examDay !== null) {
      if (lastDays) reasons.exam_last_days = true;
      else if (P.examDay - today > 2 && P.examDay - today <= SOON_DAYS) reasons.exam_soon = true;
    }
    // back after a break: at least BREAK_DAYS - 1 days passed without an answer while something could have been
    // practised (a gap or a new skill from the day after the last answer; a secure skill from its next check day).
    // Days when the app had nothing to offer are not a break.
    if (P.lastAnswer !== null) {
      var lastDay = localDay(P.lastAnswer, P.tz), openDay = null;
      P.recs.forEach(function (r) {
        var d = lastDay + 1;
        if (r.st.state === "secure" || r.st.state === "retained") {
          var nd = parseTime(r.st.next_due);
          d = nd === null ? null : localDay(nd, P.tz);
        }
        if (d !== null && (openDay === null || d < openDay)) openDay = d;
      });
      if (openDay !== null && today - Math.max(openDay, lastDay + 1) >= BREAK_DAYS - 1) reasons.back_after_break = true;
    }
    items.forEach(function (row) { reasons[WHY_REASON[row.why] || row.why] = true; });
    P.requests.forEach(function (r) {
      if (r.kind !== "reteach") return;
      var t = parseTime(r.t !== undefined ? r.t : r.created);
      var inScope = P.recs.some(function (x) {
        return x.lesson === r.lesson && x.skill === r.skill && x.st.state !== "secure" && x.st.state !== "retained";
      });
      if (inScope && t !== null && nowMs - t >= LATE_DAYS * DAY) reasons.reteach_late = true;
    });
    if (P.held) reasons.waiting_marks = true;
    if (!items.length) reasons[P.recs.length ? "nothing_due" : "no_lessons"] = true;
    if (extraWhy) reasons[extraWhy] = true;

    var ask = [];
    gaps.forEach(function (r) { if (r.st.barrier === "concept") ask.push({ kind: "reteach", lesson: r.lesson, skill: r.skill }); });

    var next = null;
    P.recs.forEach(function (r) {
      if (r.st.state !== "secure" && r.st.state !== "retained") return;
      var d = parseTime(r.st.next_due);
      if (d !== null && d > nowMs && (next === null || d < next)) next = d;
    });

    return {
      items: items,
      minutes: Math.ceil(items.length * 1.25),
      reasons: REASONS.filter(function (k) { return reasons[k]; }),
      ask: ask,
      next_check: next === null ? null : SLK.evidence.fmtTime(next),
      day: dayText(today),
      seed: seedBase
    };
  }

  function session(state, now, opts) {
    opts = isObj(opts) ? opts : {};
    var nowMs = parseTime(now);
    if (nowMs === null) return emptyResult(["bad_time"], null);
    return build(state, nowMs, opts, sizeOf(opts, 8));
  }

  // A printed sheet. "check": every skill once (or twice, opts.perSkill 2), mixing question types (the type least used
  // on the sheet so far, then exam-like formats), a diagnostic
  // (plan rule 6). "review": what a session would pick, sized for paper (default 10 items).
  function sheet(state, now, opts) {
    opts = isObj(opts) ? opts : {};
    var nowMs = parseTime(now);
    var recipe = opts.recipe === "check" ? "check" : "review";
    var bad = opts.recipe !== undefined && opts.recipe !== "check" && opts.recipe !== "review" ? "unknown_recipe" : null;
    var r;
    if (nowMs === null) r = emptyResult(["bad_time"], null);
    else if (recipe === "review") r = build(state, nowMs, opts, sizeOf(opts, 10), bad);
    else r = diagnostic(isObj(state) ? state : {}, nowMs, opts, bad);
    r.recipe = recipe;
    return r;
  }

  function diagnostic(state, nowMs, opts, bad) {
    var P = prepare(state, nowMs, opts);
    var size = typeof opts.size === "number" && isFinite(opts.size) ? sizeOf(opts, 40) : 60;
    var per = opts.perSkill === 2 ? 2 : 1;
    var seedBase = opts.seed !== undefined && opts.seed !== null ? String(opts.seed) : dayText(P.today);
    var items = [], used = Object.create(null), sheetTypes = Object.create(null);
    for (var round = 0; round < per; round++) {
      P.recs.forEach(function (rec) {
        if (items.length >= size) return;
        var it = pick(rec, "check", used, opts, sheetTypes);
        if (!it || (round > 0 && it.type === "fact")) return;
        used[rec.lesson + "\u0000" + it.id] = true;
        rec.comps[it.type] = true;
        sheetTypes[it.type] = (sheetTypes[it.type] || 0) + 1;
        items.push({ lesson: rec.lesson, item: it.id, seed: makeSeed(seedBase, rec.lesson, it.id),
          purpose: rec.fresh ? "first" : "check", skill: rec.skill, type: it.type, why: "diagnostic" });
      });
    }
    // keep each skill's items together, in lesson and skill order
    var order = Object.create(null);
    P.recs.forEach(function (rec, k) { order[rec.lesson + "\u0000" + rec.skill] = k; });
    items = items.map(function (row, k) { return { row: row, k: k }; }).sort(function (a, b) {
      return order[a.row.lesson + "\u0000" + a.row.skill] - order[b.row.lesson + "\u0000" + b.row.skill] || a.k - b.k;
    }).map(function (x) { return x.row; });
    var reasons = {};
    if (items.some(function (x) { return x.purpose === "first"; })) reasons.first_check = true;
    if (P.held) reasons.waiting_marks = true;
    if (!items.length) reasons[P.recs.length ? "nothing_due" : "no_lessons"] = true;
    if (bad) reasons[bad] = true;
    return { items: items, minutes: Math.ceil(items.length * 1.25),
      reasons: REASONS.filter(function (k) { return reasons[k]; }), ask: [], next_check: null,
      day: dayText(P.today), seed: seedBase };
  }

  SLK.scheduler = {
    session: session,
    sheet: sheet,
    localDay: localDay,
    dayText: dayText,
    WEIGHT: WEIGHT, EASE: EASE, REASONS: REASONS
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
