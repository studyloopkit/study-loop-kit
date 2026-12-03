/* cloze — fading word box (plan v2 §6 "cloze fading mode"). Pure, no DOM. The model writes nothing new: the stage
 * of an item that has a word box (`bank`) comes from the child's own answers, passed by the shells as
 * SLK.kit.variant(item, seed, {lesson, events}) -> sample(item, rng, env) -> C.fade(v, item, rng, env).
 *
 *   stage 0  every hidden blank is a tile to tap (the item as written)            response "selected"
 *   stage 1  half the blanks (rounded down) are typed, the rest stay tiles; the     response "selected"
 *            wrong tiles all stay (else the tiles left would be a free answer)
 *   stage 2  no tiles: every blank is typed                                      response "produced"
 *
 * C.stage(item, env): the stage from the history (final events of this lesson; a correction hides what it replaces).
 *   - this item's alone answers (support "none"), oldest first, replayed from stage 0: a right answer (score/max ≥ 0.75)
 *     moves one stage on (a right typed answer, response "produced", goes straight to 2); a wrong one moves one back.
 *     Answers with help change nothing. Replaying needs no stage in the record, so paper and older answers count too.
 *   - an item never answered alone starts from its skill: stage 1 when the skill's last alone answer was right, else 0.
 *   - env.stage (0-2) forces a stage (a sheet that wants every blank typed); item `fade: false` keeps stage 0.
 * Without env (the goldens, the loader's check) nothing changes: no `stage`, no `response` in the variant.
 * The scheduler and status read the record's response: tiles left = "selected", all typed = "produced" (contract §5).
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.cloze = SLK.components.cloze || {};

  function isObj(x) { return x !== null && typeof x === "object" && !Array.isArray(x); }
  function itemOf(ref) { var s = String(ref || ""), i = s.indexOf("#"); return i < 0 ? s : s.slice(0, i); }
  function right(e) { return typeof e.score === "number" && typeof e.max === "number" && e.max > 0 && e.score / e.max >= 0.75; }

  // final events of the lesson, corrections applied, oldest first
  function history(env) {
    var list = Array.isArray(env.events) ? env.events.filter(isObj) : [];
    var lid = isObj(env.lesson) && SLK.kit && typeof SLK.kit.lessonKey === "function" ? SLK.kit.lessonKey(env.lesson) : null;
    list = list.filter(function (e) { return (e.status === undefined || e.status === "final") && (!lid || e.lesson === lid); });
    var hidden = Object.create(null);
    list.forEach(function (e) { if (typeof e.replaces === "string") hidden[e.replaces] = true; });
    return list.filter(function (e) { return !hidden[e.id]; }).map(function (e, k) { return { e: e, k: k }; })
      .sort(function (a, b) { var x = String(a.e.t || ""), y = String(b.e.t || ""); return x < y ? -1 : x > y ? 1 : a.k - b.k; })
      .map(function (x) { return x.e; });
  }

  C.stage = function (item, env) {
    if (!isObj(env)) return null;
    if (item.fade === false) return 0;
    if (typeof env.stage === "number" && isFinite(env.stage)) return Math.max(0, Math.min(2, Math.floor(env.stage)));
    var ev = history(env), s = 0, seen = false;
    ev.forEach(function (e) {
      if (itemOf(e.item) !== item.id || e.support !== "none") return;
      seen = true;
      if (!right(e)) s = Math.max(0, s - 1);
      else s = e.response === "produced" ? 2 : Math.min(2, s + 1);
    });
    if (seen) return s;
    var last = null;
    ev.forEach(function (e) { if (e.skill === item.skill && e.support === "none") last = e; });
    return last && right(last) ? 1 : 0;
  };

  // v: the drawn variant (parts, tiles); the rng goes on after the base draw, so stage 0 is the item as written
  C.fade = function (v, item, rng, env) {
    var st = C.stage(item, env);
    if (st === null) return v;
    if (!Array.isArray(v.tiles)) { v.stage = 2; v.response = "produced"; return v; }
    var hid = [];
    v.parts.forEach(function (p) { if (p.blank && p.hide) hid.push(p); });
    if (st >= 1) {
      var typed = st === 2 ? hid.slice() : rng.sample(hid, Math.floor(hid.length / 2));
      typed.forEach(function (p) { p.typed = true; });
      // one tile per blank still tapped (two blanks may share a word); every wrong tile stays, so the tiles left are
      // never a free answer (the help fades by typing, not by fewer choices)
      var need = Object.create(null);
      hid.forEach(function (p) {
        var k = C.norm(p.blank[0], item.accents);
        need[k] = (need[k] || 0) + (p.typed ? 0 : 1);
      });
      v.tiles = v.tiles.filter(function (w) {
        var k = C.norm(w, item.accents);
        if (!(k in need)) return true;
        if (need[k] > 0) { need[k]--; return true; }
        return false;
      });
      if (!hid.some(function (p) { return !p.typed; })) {
        delete v.tiles;
        hid.forEach(function (p) { delete p.typed; });
      }
    }
    v.stage = st;
    v.response = Array.isArray(v.tiles) ? "selected" : "produced";
    return v;
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
