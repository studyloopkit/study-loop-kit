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
 * SLK.kit.picture(media, url, opts?)  a book picture as HTML (contract §8.13): the whole photo, or only its crop box
 *                                ([x, y, w, h] in percent) drawn by CSS: a box with the crop's own proportions
 *                                (media.size = [W, H] px, written by slk.py make) and the photo moved inside it;
 *                                no size -> the whole photo. opts: {box: [w, h] px (fitted inside: the film), maxH: a
 *                                CSS length (default "8cm": the sheets, the app), cls}. Inline styles only: it needs no
 *                                stylesheet. "" without a url.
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


  // ---------------------------------------------------------------- a book picture with its crop box (§8.13)
  function num(x) { var v = Math.round(x * 1000) / 1000; return String(v === 0 ? 0 : v); }
  function goodCrop(c) {
    return Array.isArray(c) && c.length === 4 && c.every(function (x) { return typeof x === "number" && isFinite(x) && x >= 0 && x <= 100; }) &&
      c[2] > 0 && c[3] > 0 ? c : null;
  }
  function goodSize(z) { return Array.isArray(z) && z.length === 2 && z[0] > 0 && z[1] > 0 && isFinite(z[0]) && isFinite(z[1]) ? z : null; }
  function picture(m, url, opts) {
    opts = opts || {};
    if (!m || typeof m !== "object" || !url) return "";
    var alt = typeof m.alt === "string" ? esc(m.alt) : "", c = goodCrop(m.crop), z = goodSize(m.size), cls = "slk-pic" + (opts.cls ? " " + opts.cls : "");
    // the part shown, in px of the photo (the whole photo without a crop); its proportions decide the box
    var pw = z ? (c ? c[2] / 100 * z[0] : z[0]) : 0, ph = z ? (c ? c[3] / 100 * z[1] : z[1]) : 0;
    var box = Array.isArray(opts.box) ? opts.box : null, maxH = typeof opts.maxH === "string" ? opts.maxH : "8cm";
    var outer;
    if (pw > 0 && ph > 0) {
      if (box) {
        var k = Math.min(box[0] / pw, box[1] / ph);
        outer = "width:" + num(pw * k) + "px;height:" + num(ph * k) + "px";
      } else outer = "width:min(100%,calc(" + maxH + " * " + num(pw / ph) + "));aspect-ratio:" + num(pw) + " / " + num(ph);
    } else {
      // no size known: the whole photo, as large as the box allows
      var full = box ? "max-width:" + num(box[0]) + "px;max-height:" + num(box[1]) + "px" : "max-width:100%;max-height:" + maxH;
      return "<img class=\"" + cls + "\" src=\"" + esc(url) + "\" alt=\"" + alt + "\" style=\"display:block;margin:0 auto;object-fit:contain;" + full + "\">";
    }
    var inner = c && z
      ? "position:absolute;display:block;max-width:none;max-height:none;margin:0;width:" + num(10000 / c[2]) + "%;height:" + num(10000 / c[3]) +
        "%;left:" + num(-c[0] / c[2] * 100) + "%;top:" + num(-c[1] / c[3] * 100) + "%"
      : "position:absolute;display:block;max-width:none;max-height:none;margin:0;width:100%;height:100%;left:0;top:0";
    return "<span class=\"" + cls + "\" role=\"img\" aria-label=\"" + alt + "\" style=\"position:relative;display:block;overflow:hidden;margin:0 auto;" + outer + "\">" +
      "<img src=\"" + esc(url) + "\" alt=\"\" style=\"" + inner + "\"></span>";
  }

  SLK.kit = { esc: esc, digits: digits, show: function (s, c) { return esc(digits(s, c)); },
    seed: seed, variant: variant, ctx: ctx, spec: spec, check: check, lessonKey: lessonKey, picture: picture };
})(typeof globalThis !== "undefined" ? globalThis : this);
