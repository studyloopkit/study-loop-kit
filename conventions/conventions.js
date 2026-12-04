/* SLK.conventions — a country's local ways of drawing school things, as data (conventions/<country>.json), so no
 * component hard-codes them. Twin: tools/slk_conventions.py (same merge, same choice of country).
 *
 * `python3 slk.py bundle` puts every conventions/*.json in app/components.js as SLK.conventions.data
 * ({default, countries: {dz, fr…}, curricula: {"dz-primary": "dz"}}) followed by this file.
 *
 * SLK.conventions.resolve(country, lang)  the default, then the country's file, then its "lang"[lang] part (a
 *                                          nested object merged key by key); unknown country -> the default
 * SLK.conventions.countryOf(lesson)       the lesson's curriculum profile's country ("dz-primary" -> "dz"), else
 *                                          "country", else the first part of its id when a file exists ("dz/3ap/…")
 * SLK.conventions.forLesson(lesson, lang) resolve(countryOf(lesson), lang || lesson.lang)
 * SLK.conventions.timelineDir(ctx)        "rtl" | "ltr": the ctx's conventions' timeline_dir, else ctx.dir (the
 *                                          reading direction, the neutral default)
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  var C = SLK.conventions = SLK.conventions || {};
  C.data = C.data || { "default": {}, countries: {}, curricula: {} };

  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }

  function merge(a, b) {
    var out = {}, k;
    for (k in a) if (Object.prototype.hasOwnProperty.call(a, k)) out[k] = a[k];
    for (k in b) {
      if (!Object.prototype.hasOwnProperty.call(b, k) || k === "lang") continue;
      out[k] = isObj(out[k]) && isObj(b[k]) ? merge(out[k], b[k]) : b[k];
    }
    return out;
  }

  C.resolve = function (country, lang) {
    var d = C.data, base = isObj(d["default"]) ? d["default"] : {};
    var c = typeof country === "string" && isObj(d.countries) && isObj(d.countries[country]) ? d.countries[country] : null;
    var out = merge(base, c || {});
    var langs = c && isObj(c.lang) ? c.lang : (isObj(base.lang) ? base.lang : {});
    if (typeof lang === "string" && isObj(langs[lang])) out = merge(out, langs[lang]);
    out.country = c ? country : null;
    delete out.lang;
    return out;
  };

  C.countryOf = function (lesson) {
    if (!isObj(lesson)) return null;
    var d = C.data, cs = isObj(d.countries) ? d.countries : {};
    var cur = typeof lesson.curriculum === "string" && isObj(d.curricula) ? d.curricula[lesson.curriculum] : null;
    if (typeof cur === "string" && cur) return cur;
    if (typeof lesson.country === "string" && cs[lesson.country]) return lesson.country;
    var head = typeof lesson.id === "string" ? lesson.id.split("/")[0] : "";
    return head && cs[head] ? head : null;
  };

  C.forLesson = function (lesson, lang) {
    return C.resolve(C.countryOf(lesson), lang || (isObj(lesson) ? lesson.lang : null));
  };

  C.timelineDir = function (ctx) {
    var c = ctx && isObj(ctx.conventions) ? ctx.conventions : null, t = c ? c.timeline_dir : null;
    return t === "rtl" || t === "ltr" ? t : (ctx && ctx.dir === "rtl" ? "rtl" : "ltr");
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
