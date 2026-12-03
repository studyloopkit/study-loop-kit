/* Study Loop Kit — the shared lessons' index (plan §8, §15.2 Lessons). Pure: no DOM, no network.
 * Twin of the pure part of tools/slk_registry.py; both run tests/fixtures/registry/*.json.
 *
 * packs/index.json is written by `python3 slk.py registry build` (its format is at the top of slk_registry.py):
 *   {slk: 1, kind: "index", curricula: [{id, country, title, grades: [{id, title, subjects: [{id, title,
 *    units: [{id, title, term}]}]}]}], packs: [{id, version, title, lang, curriculum, grade, subject, unit,
 *    unit_title, skills, items, types, license, reviewed_by_teacher, bytes, link, assets, path}]}
 *
 * SLK.registry.parse(text | value) -> {ok, index, errors}   forgiving: an entry with a problem is left out and
 *                                                            listed; ok = the index itself is readable
 * SLK.registry.validate(value) -> [{path, code}]             codes: type, missing, pattern, mismatch, duplicate,
 *                                                            too_long (and json from parse)
 * SLK.registry.select(index, {curriculum?, grade?, subject?}) -> [entry]   in the profile's subject and unit order
 * SLK.registry.find(index, id) -> entry | null
 * SLK.registry.grades(index) -> [{curriculum, grade, title}]               the classes the index knows
 * SLK.registry.subjectTitle(index, entry, lang) -> text   the subject's name in that language (else Arabic, else id)
 * SLK.registry.lessonUrl(indexUrl, entry) -> address of the lesson file, next to index.json (entry.path)
 * SLK.registry.normalizeRepo(text) -> "owner/name" | ""
 * SLK.registry.issueUrl(repo, kind, facts) -> url | null     kind "offer" | "report" | "new": a pre-filled GitHub
 *       issue form, under URL_MAX characters. facts are lesson facts only (lesson_id, version, lesson_title,
 *       subject, grade, unit, item, seed): never the child's name or answers (C7).
 * SLK.registry.offerFacts(lesson) / reportFacts(lesson, itemRef) -> facts for issueUrl and reportText
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};

  var ID_RE = /^[a-z0-9-]+(\/[a-z0-9-]+){3}$/;
  var PATH_RE = /^[a-z0-9-]+(\/[a-z0-9-]+){3}\/lesson\.json$/;
  var VERSION_RE = /^[0-9]+\.[0-9]+\.[0-9]+([-+][0-9A-Za-z.-]+)?$/;
  var REPO_RE = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9._-]{1,100}$/;
  var TITLE_MAX = 300, FIELD_MAX = 120, URL_MAX = 8000;

  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
  function isStr(v) { return typeof v === "string"; }
  function isInt(v) { return typeof v === "number" && isFinite(v) && Math.floor(v) === v; }
  function cps(s) { return Array.from(s); }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  // Python's sorted() order of keys (code points), for the same error order in both languages
  function sortedKeys(o) {
    return Object.keys(o).sort(function (a, b) {
      var x = cps(a), y = cps(b);
      for (var i = 0; i < Math.min(x.length, y.length); i++) {
        var d = x[i].codePointAt(0) - y[i].codePointAt(0);
        if (d) return d;
      }
      return x.length - y.length;
    });
  }

  function entryErrors(p, at) {
    var errs = [];
    function e(path, code) { errs.push({ path: at + (path ? "." + path : ""), code: code }); }
    if (!isObj(p)) { e("", "type"); return errs; }
    ["id", "version", "title", "lang", "curriculum", "grade", "subject", "unit", "license", "path"].forEach(function (k) {
      if (!has(p, k)) e(k, "missing"); else if (!isStr(p[k])) e(k, "type");
    });
    ["skills", "items", "bytes"].forEach(function (k) {
      if (!has(p, k)) e(k, "missing"); else if (!isInt(p[k]) || p[k] < 0) e(k, "type");
    });
    ["reviewed_by_teacher", "link"].forEach(function (k) {
      if (!has(p, k)) e(k, "missing"); else if (typeof p[k] !== "boolean") e(k, "type");
    });
    if (has(p, "assets") && (!isInt(p.assets) || p.assets < 0)) e("assets", "type");
    if (has(p, "unit_title") && p.unit_title !== null && !isStr(p.unit_title)) e("unit_title", "type");
    if (has(p, "types")) {
      if (!isObj(p.types)) e("types", "type");
      else sortedKeys(p.types).forEach(function (k) { if (!isInt(p.types[k]) || p.types[k] < 0) e("types." + k, "type"); });
    }
    if (errs.length) return errs;
    if (!ID_RE.test(p.id)) e("id", "pattern");
    else {
      var parts = p.id.split("/");
      ["grade", "subject", "unit"].forEach(function (k, i) { if (p[k] !== parts[i + 1]) e(k, "mismatch"); });
      if (p.path !== p.id + "/lesson.json") e("path", "mismatch");
    }
    if (!PATH_RE.test(p.path)) e("path", "pattern");
    if (!VERSION_RE.test(p.version)) e("version", "pattern");
    if (!pyStrip(p.title)) e("title", "missing");
    else if (cps(p.title).length > TITLE_MAX) e("title", "too_long");
    return errs;
  }

  function validate(v) {
    if (!isObj(v)) return [{ path: "", code: "type" }];
    var errs = [];
    if (v.slk !== 1) errs.push({ path: "slk", code: "mismatch" });
    if (v.kind !== "index") errs.push({ path: "kind", code: "mismatch" });
    if (!Array.isArray(v.packs)) errs.push({ path: "packs", code: has(v, "packs") ? "type" : "missing" });
    if (has(v, "curricula") && !Array.isArray(v.curricula)) errs.push({ path: "curricula", code: "type" });
    if (errs.length) return errs;
    var seen = Object.create(null);
    v.packs.forEach(function (p, i) {
      var pe = entryErrors(p, "packs[" + i + "]");
      errs = errs.concat(pe);
      if (!pe.length) {
        if (seen[p.id]) errs.push({ path: "packs[" + i + "].id", code: "duplicate" });
        seen[p.id] = true;
      }
    });
    return errs;
  }

  function parse(text) {
    var value = text;
    if (isStr(text)) {
      try { value = JSON.parse(text); } catch (e) { return { ok: false, index: null, errors: [{ path: "", code: "json" }] }; }
    }
    var errs = validate(value);
    if (errs.some(function (e) { return e.path.indexOf("packs[") !== 0; })) return { ok: false, index: null, errors: errs };
    var bad = Object.create(null);
    errs.forEach(function (e) { var m = /^packs\[(\d+)\]/.exec(e.path); if (m) bad[m[1]] = true; });
    var packs = value.packs.filter(function (p, i) { return !bad[i]; });
    return { ok: true, index: { slk: 1, kind: "index", curricula: Array.isArray(value.curricula) ? value.curricula : [], packs: packs }, errors: errs };
  }

  function positions(index, curriculum, grade) {
    var subj = Object.create(null), units = Object.create(null);
    (index.curricula || []).forEach(function (c) {
      if (!isObj(c) || c.id !== curriculum || !Array.isArray(c.grades)) return;
      c.grades.forEach(function (g) {
        if (!isObj(g) || g.id !== grade || !Array.isArray(g.subjects)) return;
        g.subjects.forEach(function (s, si) {
          if (!isObj(s) || !isStr(s.id) || s.id in subj) return;
          subj[s.id] = si;
          units[s.id] = Object.create(null);
          (Array.isArray(s.units) ? s.units : []).forEach(function (u, ui) {
            if (isObj(u) && isStr(u.id) && !(u.id in units[s.id])) units[s.id][u.id] = ui;
          });
        });
      });
    });
    return { subj: subj, units: units };
  }

  function cmpStr(a, b) { return a < b ? -1 : a > b ? 1 : 0; }

  function select(index, opts) {
    opts = opts || {};
    if (!isObj(index) || !Array.isArray(index.packs)) return [];
    var big = 1000000, cache = Object.create(null);
    var out = index.packs.filter(function (p) {
      if (!isObj(p)) return false;
      return !["curriculum", "grade", "subject"].some(function (k) { return isStr(opts[k]) && opts[k] && p[k] !== opts[k]; });
    });
    function key(p) {
      var ck = String(p.curriculum) + "\u0000" + String(p.grade);
      if (!cache[ck]) cache[ck] = positions(index, String(p.curriculum), String(p.grade));
      var P = cache[ck];
      var s = isStr(p.subject) && p.subject in P.subj ? P.subj[p.subject] : big;
      var u = isStr(p.subject) && P.units[p.subject] && isStr(p.unit) && p.unit in P.units[p.subject] ? P.units[p.subject][p.unit] : big;
      return [s, u, String(p.id)];
    }
    var keyed = out.map(function (p, i) { return { p: p, k: key(p), i: i }; });
    keyed.sort(function (a, b) { return a.k[0] - b.k[0] || a.k[1] - b.k[1] || cmpUnits(a.k[2], b.k[2]) || a.i - b.i; });
    return keyed.map(function (x) { return x.p; });
  }
  // ids are [a-z0-9-/], so code-unit order equals Python's order
  function cmpUnits(a, b) { return cmpStr(a, b); }

  function find(index, id) {
    if (!isObj(index) || !Array.isArray(index.packs)) return null;
    for (var i = 0; i < index.packs.length; i++) if (isObj(index.packs[i]) && index.packs[i].id === id) return index.packs[i];
    return null;
  }

  function grades(index) {
    var out = [];
    ((index && index.curricula) || []).forEach(function (c) {
      if (!isObj(c) || !Array.isArray(c.grades)) return;
      c.grades.forEach(function (g) { if (isObj(g) && isStr(g.id)) out.push({ curriculum: c.id, grade: g.id, title: isObj(g.title) ? g.title : {} }); });
    });
    return out;
  }

  function subjectTitle(index, entry, lang) {
    var t = null;
    ((index && index.curricula) || []).forEach(function (c) {
      if (!isObj(c) || c.id !== entry.curriculum || !Array.isArray(c.grades)) return;
      c.grades.forEach(function (g) {
        if (!isObj(g) || g.id !== entry.grade || !Array.isArray(g.subjects)) return;
        g.subjects.forEach(function (s) { if (!t && isObj(s) && s.id === entry.subject && isObj(s.title)) t = s.title; });
      });
    });
    var l = String(lang || "ar").slice(0, 2);
    return t && isStr(t[l]) ? t[l] : t && isStr(t.ar) ? t.ar : String(entry.subject || "");
  }

  function lessonUrl(indexUrl, entry) {
    var base = String(indexUrl || "").replace(/[?#].*$/, "").replace(/[^\/]*$/, "");
    return base + String(entry.path).split("/").map(encodeURIComponent).join("/");
  }

  function normalizeRepo(text) {
    if (!isStr(text)) return "";
    var s = text.trim().replace(/^https?:\/\/(www\.)?github\.com\//i, "").replace(/\/+$/, "").replace(/\.git$/, "");
    return REPO_RE.test(s) ? s : "";
  }

  function clean(v, n) {
    if (v === null || v === undefined) return "";
    var s = isStr(v) ? v : isInt(v) ? String(v) : "";
    var out = cps(s).map(function (ch) {
      var o = ch.codePointAt(0);
      if (ch.length === 1 && o >= 0xD800 && o <= 0xDFFF) return "�";
      if (o < 32 || o === 127) return " ";
      return ch;
    }).join("");
    return cps(pyStrip(out)).slice(0, n).join("");
  }
  // Python's str.strip(): the white space of str.isspace()
  var WS = "\t\n\u000b\u000c\r\u001c\u001d\u001e\u001f \u0085                 　";
  function pyStrip(s) {
    var a = 0, b = s.length;
    while (a < b && WS.indexOf(s.charAt(a)) >= 0) a++;
    while (b > a && WS.indexOf(s.charAt(b - 1)) >= 0) b--;
    return s.slice(a, b);
  }

  var ISSUE = {
    offer: { template: "offer-lesson.yml", title: "Lesson: {lesson_id} {version}",
      fields: ["lesson_id", "version", "lesson_title", "subject", "grade", "unit"] },
    report: { template: "report-mistake.yml", title: "Mistake: {lesson_id} {item}", fields: ["lesson_id", "version", "item", "seed"] },
    "new": { template: "offer-lesson.yml", title: "", fields: [] }
  };

  function issueUrl(repo, kind, facts) {
    var r = normalizeRepo(repo), spec = has(ISSUE, kind) ? ISSUE[kind] : null;
    if (!r || !spec) return null;
    facts = isObj(facts) ? facts : {};
    var vals = {};
    spec.fields.forEach(function (k) { vals[k] = clean(facts[k], FIELD_MAX); });
    var title = spec.title.replace(/\{([a-z_]+)\}/g, function (all, k) { return has(vals, k) ? vals[k] : ""; });
    title = pyStrip(title.replace(/ +/g, " "));
    var base = "https://github.com/" + r + "/issues/new?template=" + encodeURIComponent(spec.template);
    if (title) base += "&title=" + encodeURIComponent(title);
    var parts = spec.fields.filter(function (k) { return vals[k]; }).map(function (k) { return k + "=" + encodeURIComponent(vals[k]); });
    while (parts.length && [base].concat(parts).join("&").length > URL_MAX) parts.pop();
    return [base].concat(parts).join("&");
  }

  function offerFacts(L) {
    L = isObj(L) ? L : {};
    return { lesson_id: L.id, version: L.version, lesson_title: L.title, subject: L.subject, grade: L.grade, unit: L.unit };
  }

  // itemRef: "a1#k7f2" (an answered variant) or "a1"; only the lesson's own facts go into a report
  function reportFacts(L, itemRef) {
    L = isObj(L) ? L : {};
    var ref = isStr(itemRef) ? itemRef : "", k = ref.indexOf("#");
    return { lesson_id: L.id, version: L.version, item: k >= 0 ? ref.slice(0, k) : ref, seed: k >= 0 ? ref.slice(k + 1) : "" };
  }

  SLK.registry = {
    parse: parse, validate: validate, select: select, find: find, grades: grades, subjectTitle: subjectTitle,
    lessonUrl: lessonUrl, normalizeRepo: normalizeRepo, issueUrl: issueUrl, offerFacts: offerFacts,
    reportFacts: reportFacts, URL_MAX: URL_MAX, FIELD_MAX: FIELD_MAX
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
