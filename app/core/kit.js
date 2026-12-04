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
 * SLK.kit.ctx(opts)              {lang, dir, digits, t, g, number, points, assetUrl, conventions} for render / mount
 *                                 (opts.lesson or opts.country picks the country's conventions, SLK.conventions)
 *                                assetUrl(path) -> address of a lesson picture, or null (no picture can be shown)
 * SLK.kit.spec(name)             component.json of a component (from app/components.js)
 * SLK.kit.check(item, path, lesson?)  the loader's extra check (SLK.lesson.load opts.check): asks the component itself,
 *                                by drawing one variant; a variant with "problem" makes the item rejected, so the
 *                                fix request lists it ("37 of 40 ready") instead of the child meeting a skipped item;
 *                                then every component's optional lint(item, lesson) on every item (quran: no Qur'an
 *                                text typed into another kind; twin of the check in slk.py, tools/slk_quran.py)
 * SLK.kit.picture(media, url, opts?)  a book picture as HTML (contract §8.13): the whole photo, or only its crop box
 *                                ([x, y, w, h] in percent) drawn by CSS: a box with the crop's own proportions
 *                                (media.size = [W, H] px, written by slk.py make) and the photo moved inside it;
 *                                no size -> the whole photo. opts: {box: [w, h] px (fitted inside: the film), maxH: a
 *                                CSS length (default "8cm": the sheets, the app), cls}. Inline styles only: it needs no
 *                                stylesheet. "" without a url.
 * SLK.kit.callouts(media, url, spots, opts?)  a book picture with CALLOUTS (contract §8.13, §4 summary view): a dot on
 *                                each spot and a leader line to its label, in a column beside the picture (spots on the
 *                                left half to the left, the others to the right), labels kept apart. media = {image,
 *                                crop?, size?, alt?} (an item's media, or {image, alt} for a label_image picture);
 *                                spots = [{x, y, text}] in percent of the part shown (the crop); opts = {ctx (digits),
 *                                width: the picture's share of the line (default "52%"), maxH (default "70mm"),
 *                                color (default var(--c, #0b6e60)), cls, p: optional [0..1 per spot]: the film's
 *                                reveal, each dot shows, its leader line draws from the dot and its label pops at the
 *                                line's end; absent or 1 = drawn whole, the same HTML}. Every text escaped; physical sides (a
 *                                picture has no reading direction), each label dir="auto". A crop with no size cannot
 *                                be placed exactly: the whole photo and a numbered list instead. "" without a url.
 * SLK.kit.ownMedia(item)         true when the item's component draws the item's own `media` itself (component.json
 *                                "own_media": {field: [values]}, every listed field holding one of its values: a picture
 *                                diagram writes its labels on it): the play shell, the film and the summary do not show
 *                                that picture again (twin: slk_lesson.own_media)
 * SLK.kit.samePicture(a, b)      two media are the same picture: the same image and crops that overlap by half or more
 *                                (intersection over union >= 0.5; no crop = the whole photo). The summary shows each once
 * SLK.kit.display(type)          true for a display-only component ("answer": "none", contract §4): its items are
 *                                read (the app's card, the film's slide, the summary's box), never answered, scored,
 *                                scheduled or printed on a sheet
 * SLK.kit.brand(pages?)          the kit's brand mark: the host of the published site, "studyloopkit.org" for
 *                                SLK.config.pages "https://studyloopkit.org/" (app/config.js, read when called, so
 *                                config.js may load after this file). "" when pages is "" or not an https address: then
 *                                nothing is marked anywhere (a fork without a site); a fork with its own site shows its own
 *                                host. The ONE place for the mark on paper (SLK.paper), films (SLK.film.compose) and the
 *                                summary screen; twin: slk_registry.brand (the unit's index.html), tests/fixtures/brand/
 * SLK.kit.brandUrl(pages?)       the site's address for a link beside the mark ("" with no mark)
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
    // the country's conventions (conventions/<country>.json via SLK.conventions): from opts.conventions, opts.country
    // or the lesson's curriculum / id (opts.lesson); none known -> the neutral default (the reading direction)
    var CV = SLK.conventions, conv = opts.conventions || (CV && typeof CV.resolve === "function" ?
      CV.resolve(opts.country || (opts.lesson ? CV.countryOf(opts.lesson) : null), lang) : null);
    return {
      lang: lang, dir: dir, digits: opts.digits || "western", g: g, conventions: conv,
      number: opts.number || null, points: opts.points || null,
      assetUrl: typeof opts.assetUrl === "function" ? opts.assetUrl : null,
      t: function (key, vars) {
        return SLK.i18n ? SLK.i18n.t(lang, key, vars, g) : key;
      }
    };
  }

  // lesson (optional, SLK.lesson.load passes it): an item that names another item of its lesson is drawn with it
  // Then every component's optional lint(item, lesson) -> a sentence or null, run on EVERY item of the lesson (the
  // quran component refuses Qur'an text typed into another item kind or taken from a book picture)
  function check(item, path, lesson) {
    var comp = SLK.components[item.type], out = [];
    if (comp && typeof comp.sample === "function") {
      var v = variant(item, "chk0", lesson && typeof lesson === "object" ? { lesson: lesson } : null);
      if (v && typeof v.problem === "string" && v.problem) {
        out.push({ path: path, rule: "component", expected: "an item the app can show", got: v.problem,
          fix: "Correct this item: " + v.problem + "." });
      }
    }
    Object.keys(SLK.components || {}).sort().forEach(function (name) {
      var c = SLK.components[name];
      if (out.length || !c || typeof c.lint !== "function") return;
      var m = null;
      try { m = c.lint(item, lesson); } catch (e) { m = null; }
      if (typeof m === "string" && m) {
        out.push({ path: path, rule: "component", expected: "an item without " + name + " text",
          got: "a " + item.type + " item holding " + name + " text", fix: m + "." });
      }
    });
    return out;
  }

  function lessonKey(lesson) {
    var id = lesson && typeof lesson.id === "string" ? lesson.id : "";
    if (id) return id;
    var src = (lesson && typeof lesson.title === "string" ? lesson.title : "") || "lesson";
    var h = 2166136261;
    for (var i = 0; i < src.length; i++) { h ^= src.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return "local/untitled/" + h.toString(36);
  }


  // ---------------------------------------------------------------- the brand mark (twin: slk_registry.brand)
  // the same address rule as slk_registry.read_config: "https://" and no space, quote or angle bracket; then the host
  // without user, port, a final dot or "www.", lower case, plain letters, digits, dots and hyphens only
  var HOST_RE = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*$/;
  function sitePages(pages) {
    if (pages === undefined) pages = SLK.config && SLK.config.pages;
    if (typeof pages !== "string") return "";
    var p = pages.trim();
    return /^https:\/\/[^\s"'<>]+$/.test(p) ? p : "";
  }
  function brand(pages) {
    var p = sitePages(pages);
    if (!p) return "";
    var host = p.slice(8).split(/[\/?#]/)[0];
    host = host.slice(host.lastIndexOf("@") + 1).replace(/:\d*$/, "").toLowerCase().replace(/\.$/, "");
    if (host.indexOf("www.") === 0) host = host.slice(4);
    return host.length <= 253 && HOST_RE.test(host) ? host : "";
  }
  function brandUrl(pages) { return brand(pages) ? sitePages(pages) : ""; }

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

  function clamp(x) { x = +x; return isFinite(x) ? Math.max(0, Math.min(100, x)) : 0; }
  // labels on one side, top to bottom, at least `gap` percent apart and inside 0-100
  function spread(list, gap) {
    list.sort(function (a, b) { return a.y - b.y; });
    var at = list.map(function (s) { return s.y; });
    for (var i = 1; i < at.length; i++) at[i] = Math.max(at[i], at[i - 1] + gap);
    var over = at.length ? at[at.length - 1] - (100 - gap / 2) : 0;
    if (over > 0) at = at.map(function (y) { return y - over; });
    for (var j = at.length - 2; j >= 0; j--) at[j] = Math.min(at[j], at[j + 1] - gap);
    var under = at.length ? gap / 2 - at[0] : 0;
    if (under > 0) at = at.map(function (y) { return y + under; });
    list.forEach(function (s, k) { s.ly = at[k]; });
    return list;
  }
  function callouts(m, url, spots, opts) {
    opts = opts || {};
    if (!m || typeof m !== "object" || !url) return "";
    var c = opts.ctx || null, color = typeof opts.color === "string" ? esc(opts.color) : "var(--c, #0b6e60)";
    var show = function (x) { return esc(digits(x, c)); };
    var list = (Array.isArray(spots) ? spots : []).filter(function (s) { return s && typeof s.text === "string" && s.text; })
      .map(function (s, i) { return { x: clamp(s.x), y: clamp(s.y), text: s.text, n: i + 1 }; });
    var crop = goodCrop(m.crop), z = goodSize(m.size), alt = typeof m.alt === "string" ? esc(m.alt) : "";
    var cls = "slk-callouts" + (opts.cls ? " " + esc(opts.cls) : "");
    if (crop && !z) { // the crop cannot be drawn exactly: the photo and a numbered list
      return "<div class=\"" + cls + "\">" + picture(m, url, { maxH: opts.maxH || "70mm" }) + "<ol style=\"margin:1mm 0 0;padding-inline-start:5mm\">" +
        list.map(function (s) { return "<li dir=\"auto\">" + show(s.text) + "</li>"; }).join("") + "</ol></div>";
    }
    var pw = z ? (crop ? crop[2] / 100 * z[0] : z[0]) : 0, ph = z ? (crop ? crop[3] / 100 * z[1] : z[1]) : 0;
    var maxH = typeof opts.maxH === "string" ? opts.maxH : "70mm", share = typeof opts.width === "string" ? opts.width : "52%";
    var left = spread(list.filter(function (s) { return s.x < 50; }), 0), right = spread(list.filter(function (s) { return s.x >= 50; }), 0);
    var gapL = Math.min(14, 100 / (left.length + 1)), gapR = Math.min(14, 100 / (right.length + 1));
    spread(left, gapL); spread(right, gapR);
    var box = pw > 0 && ph > 0 ? "width:min(" + share + ",calc(" + maxH + " * " + num(pw / ph) + "));aspect-ratio:" + num(pw) + " / " + num(ph) : "width:" + share;
    var img = crop && z
      ? "<img src=\"" + esc(url) + "\" alt=\"\" style=\"position:absolute;display:block;max-width:none;max-height:none;margin:0;width:" + num(10000 / crop[2]) +
        "%;height:" + num(10000 / crop[3]) + "%;left:" + num(-crop[0] / crop[2] * 100) + "%;top:" + num(-crop[1] / crop[3] * 100) + "%\">"
      : "<img src=\"" + esc(url) + "\" alt=\"\" style=\"display:block;width:100%;height:" + (pw > 0 ? "100%" : "auto") + ";margin:0;object-fit:fill\">";
    var clip = crop && z ? "position:absolute;inset:0;overflow:hidden" : (pw > 0 ? "position:absolute;inset:0;overflow:hidden" : "position:relative;overflow:hidden");
    // the film's reveal of spot i: [dot, line, label] each 0..1 (1 = as drawn everywhere)
    var rv = function (i) {
      var q = Array.isArray(opts.p) && typeof opts.p[i] === "number" ? clamp(opts.p[i] * 100) / 100 : 1;
      var w = function (a, b) { return q >= b ? 1 : q <= a ? 0 : (q - a) / (b - a); };
      return [w(0, 0.25), w(0.1, 0.65), w(0.55, 1)];
    };
    var lines = list.map(function (s, i) {
      var lx = s.x < 50 ? -3 : 103, d = rv(i)[1], e = 1 - Math.pow(1 - d, 3);
      if (d <= 0) return "";
      return "<line x1=\"" + num(s.x) + "\" y1=\"" + num(s.y) + "\" x2=\"" + (d < 1 ? num(s.x + (lx - s.x) * e) : lx) + "\" y2=\"" + num(d < 1 ? s.y + (s.ly - s.y) * e : s.ly) +
        "\" vector-effect=\"non-scaling-stroke\"/>";
    }).join("");
    var marks = list.map(function (s, i) {
      var d = rv(i)[0];
      return "<span aria-hidden=\"true\" style=\"position:absolute;left:" + num(s.x) + "%;top:" + num(s.y) + "%;width:.6em;height:.6em;margin:-.3em 0 0 -.3em;border-radius:50%;background:" +
        color + ";box-shadow:0 0 0 .12em #fff;-webkit-print-color-adjust:exact;print-color-adjust:exact" + (d < 1 ? ";opacity:" + num(d) + ";transform:scale(" + num(0.3 + 1.1 * d - 0.4 * d * d) + ")" : "") + "\"></span>";
    }).join("");
    var labels = list.map(function (s, i) {
      var side = s.x < 50 ? "right:104%;text-align:right" : "left:104%;text-align:left", d = rv(i)[2];
      // the label pops from the line's end: from its outer side, a little small, with an overshoot
      var k = d >= 1 ? 1 : d <= 0 ? 0 : 1 + 2.6 * Math.pow(d - 1, 3) + 1.6 * Math.pow(d - 1, 2);
      return "<span dir=\"auto\" style=\"position:absolute;top:" + num(s.ly) + "%;" + side + ";transform:translateY(-50%)" + (d < 1 ? " scale(" + num(0.5 + 0.5 * k) + ")" : "") +
        ";width:max-content;max-width:88%;" + (d < 1 ? "opacity:" + num(Math.min(1, d * 3)) + ";transform-origin:" + (s.x < 50 ? "100%" : "0") + " 50%;" : "") +
        "font-size:.82em;line-height:1.2;font-weight:700;color:" + color + "\">" + show(s.text) + "</span>";
    }).join("");
    return "<figure class=\"" + cls + "\" role=\"img\" aria-label=\"" + alt + "\" style=\"margin:1mm 0;padding:0\">" +
      "<span dir=\"ltr\" style=\"position:relative;display:block;margin:0 auto;" + box + "\">" +
      "<span style=\"" + clip + ";display:block;border-radius:1.5mm;box-shadow:0 0 0 .3mm #d8cfc0\">" + img + "</span>" +
      "<svg viewBox=\"0 0 100 100\" preserveAspectRatio=\"none\" aria-hidden=\"true\" style=\"position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible;" +
      "stroke:" + color + ";stroke-width:1.2px;fill:none\">" + lines + "</svg>" + marks + labels + "</span></figure>";
  }

  function ownMedia(item) {
    var sp = item && typeof item === "object" && typeof item.type === "string" ? spec(item.type) : null, om = sp && sp.own_media;
    if (!om || typeof om !== "object" || Array.isArray(om) || !item.media || typeof item.media !== "object") return false;
    var keys = Object.keys(om);
    return keys.length > 0 && keys.every(function (k) { return Array.isArray(om[k]) && om[k].indexOf(item[k]) >= 0; });
  }

  function samePicture(a, b) {
    if (!a || !b || typeof a !== "object" || typeof b !== "object" || typeof a.image !== "string" || a.image !== b.image) return false;
    var p = goodCrop(a.crop) || [0, 0, 100, 100], q = goodCrop(b.crop) || [0, 0, 100, 100];
    var w = Math.min(p[0] + p[2], q[0] + q[2]) - Math.max(p[0], q[0]), h = Math.min(p[1] + p[3], q[1] + q[3]) - Math.max(p[1], q[1]);
    if (w <= 0 || h <= 0) return false;
    var inter = w * h, union = p[2] * p[3] + q[2] * q[3] - inter;
    return union > 0 && inter / union >= 0.5;
  }

  function display(type) {
    var sp = typeof type === "string" ? spec(type) : null;
    return !!(sp && sp.answer === "none");
  }

  SLK.kit = { esc: esc, digits: digits, show: function (s, c) { return esc(digits(s, c)); },
    seed: seed, variant: variant, ctx: ctx, spec: spec, check: check, lessonKey: lessonKey, picture: picture, callouts: callouts, display: display,
    ownMedia: ownMedia, samePicture: samePicture, brand: brand, brandUrl: brandUrl };
})(typeof globalThis !== "undefined" ? globalThis : this);
