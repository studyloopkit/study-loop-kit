/* Study Loop Kit — helpers shared by the shells and every component. Pure: no DOM, no storage, no network.
 * Moved from app/ui/kit.js in Stage 3 with the same API; it loads with the other app/core files.
 *
 * SLK.kit.esc(text)              HTML-escape (& < > " ')       — every lesson string, before it goes in HTML
 * SLK.kit.digits(text, ctx)      text with the lesson's digits (Western unless ctx.digits === "eastern")
 * SLK.kit.show(text, ctx)        esc(digits(text))             — what components use in paper.render / key
 * SLK.kit.seed(rng?)             a short seed, 4 base36 characters
 * SLK.kit.variant(item, seed, env?)  the variant shown: sample(item with defaults, rng, env) + id "<item id>#<seed>"
 *                                env (optional) = {lesson, events}: the item's lesson (an item may name another one,
 *                                do_the_verb "from") and the device's answers (cloze fading: the word box shrinks with
 *                                the child's history). The shells pass the same env to play and paper, so the sheet
 *                                and the screen show the same stage; without env every component draws as before
 * SLK.kit.ctx(opts)              {lang, dir, digits, t, g, number, points, assetUrl} for render / mount
 *                                assetUrl(path) -> address of a lesson picture, or null (no picture can be shown)
 * SLK.kit.spec(name)             component.json of a component (from app/components.js)
 * SLK.kit.check(item, path, lesson?)  the loader's extra check (SLK.lesson.load opts.check): asks the component itself,
 *                                by drawing one variant; a variant with "problem" makes the item rejected, so the
 *                                fix request lists it ("37 of 40 ready") instead of the child meeting a skipped item
 * SLK.kit.lessonKey(lesson)      the lesson id for answer records; a lesson without a usable id gets a stable
 *                                stand-in "local/untitled/<hash of the title>", so answers are still saved
 *                                (an id that breaks the id pattern is kept as written; the loader lists it)
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  SLK.specs = SLK.specs || {};

  var ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" };

  function esc(s) {
    if (s === null || s === undefined) return "";
    return String(s).replace(/[&<>"']/g, function (c) { return ESC[c]; });
  }

  function digits(s, ctx) {
    if (s === null || s === undefined) return "";
    return SLK.digits.show(String(s), ctx && ctx.digits);
  }

  var B36 = "0123456789abcdefghijklmnopqrstuvwxyz";

  function seed(rng) {
    var r = typeof rng === "function" ? rng : Math.random, out = "";
    for (var i = 0; i < 4; i++) out += B36.charAt(Math.floor(r() * 36));
    return out;
  }

  function spec(name) {
    return SLK.specs && Object.prototype.hasOwnProperty.call(SLK.specs, name) ? SLK.specs[name] : null;
  }

  // The variant of an item for a seed. The rng is seeded with "<item id>#<seed>", so two items of one sheet
  // draw differently and the same sheet code always gives the same sheet.
  function variant(item, s, env) {
    var sp = spec(item.type), comp = SLK.components[item.type];
    var full = sp && SLK.lesson && SLK.lesson.withDefaults ? SLK.lesson.withDefaults(item, sp) : SLK.util.clone(item);
    var id = item.id + "#" + s;
    var rng = SLK.rng(id);
    rng.seed = s;
    var v = comp && typeof comp.sample === "function" ? comp.sample(full, rng, env && typeof env === "object" ? env : null) : SLK.util.clone(full);
    v.id = id;
    v.item = item.id;
    v.type = item.type;
    v.skill = item.skill;
    return v;
  }

  function ctx(opts) {
    opts = opts || {};
    var lang = opts.lang || "ar";
    var dir = opts.dir || (/^(ar|fa|ur|he)/.test(lang) ? "rtl" : "ltr");
    var g = opts.g || null;
    return {
      lang: lang, dir: dir, digits: opts.digits || "western", g: g,
      number: opts.number || null, points: opts.points || null,
      assetUrl: typeof opts.assetUrl === "function" ? opts.assetUrl : null,
      t: function (key, vars) {
        return SLK.i18n ? SLK.i18n.t(lang, key, vars, g) : key;
      }
    };
  }

  // lesson (optional, SLK.lesson.load passes it): an item that names another item of its lesson is drawn with it
  function check(item, path, lesson) {
    var comp = SLK.components[item.type];
    if (!comp || typeof comp.sample !== "function") return [];
    var v = variant(item, "chk0", lesson && typeof lesson === "object" ? { lesson: lesson } : null);
    if (!v || typeof v.problem !== "string" || !v.problem) return [];
    return [{ path: path, rule: "component", expected: "an item the app can show", got: v.problem,
      fix: "Correct this item: " + v.problem + "." }];
  }

  function lessonKey(lesson) {
    var id = lesson && typeof lesson.id === "string" ? lesson.id : "";
    if (id) return id;
    var src = (lesson && typeof lesson.title === "string" ? lesson.title : "") || "lesson";
    var h = 2166136261;
    for (var i = 0; i < src.length; i++) { h ^= src.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return "local/untitled/" + h.toString(36);
  }

  SLK.kit = { esc: esc, digits: digits, show: function (s, c) { return esc(digits(s, c)); },
    seed: seed, variant: variant, ctx: ctx, spec: spec, check: check, lessonKey: lessonKey };
})(typeof globalThis !== "undefined" ? globalThis : this);
