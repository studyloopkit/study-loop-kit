/* Study Loop Kit — lesson loader (contract §3).
 * Mirrored in tools/slk_lesson.py; both run tests/fixtures/lessons/*.json.
 *
 * SLK.lesson.load(textOrObject, registry, opts) ->
 *   {ok, lesson, accepted, rejected, repairs, errors, warnings}
 *   registry  map component name -> component.json object (or a list of them)
 *   opts.defaults  true: accepted items get their schema defaults filled in
 *   ok        true when no fatal envelope error and at least one item was accepted ("37 of 40 items ready")
 *   lesson    the repaired lesson; lesson.skills = usable skills, lesson.items = accepted items only
 *   accepted  ids of accepted items, in file order
 *   rejected  [{id, index, type, errors: [{id, path, rule, expected, got, fix}]}]
 *   repairs   [{kind, path, note}]  kinds: unwrapped, trailing_commas, dropped_key, digits, trimmed, default,
 *             id_text, auto_id, alias
 *   errors    lesson-level problems [{path, rule, expected, got, fix}]
 *   warnings  [{id, path, note}] unknown item fields (kept, ignored), and two lint warnings on accepted items:
 *             letters glued to a {blank} (fields named by a "has_blank" check) and a text that repeats another
 *             item's text (see lintRepeats). Warnings never reject anything.
 *
 * Choices (same in Python):
 * - Fatal (nothing loads): unreadable text, not an object, and any error at "slk", "kind", "skills" or "items"
 *   themselves. Other envelope errors (id pattern, semver, missing title, bad skill fields) are listed in
 *   `errors` but the lesson still loads; `slk.py check` exits 1 on any of them.
 * - A missing "kind" is filled with "lesson" (repair "default"). Null top-level values count as absent.
 * - Digits are repaired in every string value and field name, unless the lesson says "digits": "eastern".
 *   Strings are trimmed (a fixed white-space set, identical in both languages). "__proto__" keys are dropped.
 * - A number item id becomes text (repair "id_text"); a missing or empty id becomes auto-<n>, n = position
 *   from 1, bumped until unused.
 * - Duplicate item ids: the first one keeps the id, later ones are rejected (rule "unique").
 *   Duplicate skill ids: the later skill is dropped and reported in `errors` (rule "unique").
 * - Type resolution: exact name, then ASCII lower-case (A-Z only) with runs of white space/dashes as "_", then the
 *   components' "aliases" normalised the same way.
 * - Forgiving parse: see parse(); a candidate object must have "slk" or "items" unless it is the whole text or
 *   a fenced block.
 * - The component schema's top-level additionalProperties is ignored: unknown item keys are warnings.
 * - Direction controls U+202A-202E and U+2066-2069 are removed from every text and field name (repair "bidi"):
 *   a stranger's lesson must not reverse the text printed after them (e.g. the answer key).
 * - A field name that would become equal to another one of the same object (after digits or direction controls)
 *   is kept as written and listed in `warnings`, so nothing is lost silently. A name that becomes "__proto__" is
 *   dropped like "__proto__".
 * - component.json may hold "checks": rules across fields that the schema subset cannot say (rule "one_of":
 *   every answer text matches an option; rule "has_blank": a text holds a {blank}; rule "item_ref": the field is the
 *   id of another item of the lesson, of one of "types" when listed). They run on items that passed
 *   their schema. opts.check(item, path, lesson) -> [{path, rule, expected, got, fix}] is an extra hook (the app uses it
 *   to ask the component itself); Python has no such hook, so `slk check` runs only the declared rules.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  var U = SLK.util, S = SLK.schema;

  var TOP_KEYS = ["slk", "kind", "id", "version", "title", "lang", "dir", "digits", "curriculum", "grade",
    "subject", "unit", "license", "authors", "reviewed_by_teacher", "extends", "skills", "items", "assets", "needs"];
  var FATAL_PATHS = { "": 1, "slk": 1, "kind": 1, "skills": 1, "items": 1 };
  var ID_PATTERN = "^[^\\s#]+$";

  var ENVELOPE = {
    type: "object",
    required: ["slk", "kind", "id", "version", "title", "skills", "items"],
    properties: {
      slk: { type: "integer", "enum": [1] },
      kind: { type: "string", "enum": ["lesson"] },
      id: { type: "string", pattern: "^[a-z0-9-]+/[a-z0-9-]+/[a-z0-9-]+/[a-z0-9-]+$", examples: ["dz/3ap/history/t1-d1"] },
      version: { type: "string", pattern: "^[0-9]+\\.[0-9]+\\.[0-9]+(-[0-9A-Za-z.-]+)?(\\+[0-9A-Za-z.-]+)?$", examples: ["1.0.0"] },
      title: { type: "string", minLength: 1 },
      lang: { type: "string", pattern: "^[a-z]{2,3}(-[A-Za-z0-9]+)*$", examples: ["ar"] },
      dir: { "enum": ["rtl", "ltr"] },
      digits: { "enum": ["western", "eastern"] },
      curriculum: { type: "string" }, grade: { type: "string" }, subject: { type: "string" }, unit: { type: "string" },
      license: { type: "string" },
      authors: { type: "array", items: { type: "string" } },
      reviewed_by_teacher: { type: "boolean" },
      "extends": { type: "string" },
      skills: { type: "array", minItems: 1 },
      items: { type: "array", minItems: 1 },
      assets: { type: "object", additionalProperties: { type: "object" } },
      needs: { type: "object", additionalProperties: { type: "integer", minimum: 1 } }
    }
  };

  var SKILL = {
    type: "object",
    required: ["id", "name"],
    properties: {
      id: { type: "string", minLength: 1, maxLength: 64, pattern: ID_PATTERN, examples: ["S1"] },
      name: { type: "string", minLength: 1 },
      pages: { type: ["string", "integer"] },
      teacher_wording: { type: "string" },
      traps: { type: "array", items: { type: "string" } },
      summary: { type: "string", minLength: 1, maxLength: 400 }
    }
  };

  var IMPLICIT = {
    id: { type: "string", minLength: 1, maxLength: 64, pattern: ID_PATTERN, examples: ["a1"] },
    skill: { type: "string", minLength: 1 },
    type: { type: "string", minLength: 1 },
    media: { type: "object", required: ["image"], properties: { image: { type: "string", minLength: 1 }, alt: { type: "string" } } },
    // the item's illustrations in a film (contract §8.23): [{"sprite": "<name>", …}] or names, read by the film's scene
    art: { type: "array", maxItems: 3 },
    hint: { type: "string" }
  };

  // ------------------------------------------------------------ text helpers (identical sets in Python)

  var WS = " \\t\\n\\r\\v\\f\\u00a0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000\\ufeff";
  var TRIM_RE = new RegExp("^[" + WS + "]+|[" + WS + "]+$", "g");
  function trim(s) { return s.replace(TRIM_RE, ""); }

  function removeTrailingCommas(s) {
    var out = "", inStr = false, esc = false;
    for (var i = 0; i < s.length; i++) {
      var c = s.charAt(i);
      if (inStr) {
        out += c;
        if (esc) esc = false;
        else if (c === "\\") esc = true;
        else if (c === "\"") inStr = false;
        continue;
      }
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

  function tryParse(t) {
    try { return { ok: true, value: JSON.parse(t), fixed: false }; } catch (e) { /* try a repair */ }
    var f = removeTrailingCommas(t);
    if (f !== t) {
      try { return { ok: true, value: JSON.parse(f), fixed: true }; } catch (e2) { /* give up */ }
    }
    return { ok: false };
  }

  function matchBrace(s, start) {
    var depth = 0, inStr = false, esc = false;
    for (var i = start; i < s.length; i++) {
      var c = s.charAt(i);
      if (inStr) {
        if (esc) esc = false;
        else if (c === "\\") esc = true;
        else if (c === "\"") inStr = false;
        continue;
      }
      if (c === "\"") inStr = true;
      else if (c === "{") depth++;
      else if (c === "}") { depth--; if (depth === 0) return i; }
    }
    return -1;
  }

  function parseRepairs(r, how) {
    var reps = [];
    if (how) reps.push({ kind: "unwrapped", path: "", note: how });
    if (r.fixed) reps.push({ kind: "trailing_commas", path: "", note: "trailing commas removed" });
    return reps;
  }

  // The lesson among parsed candidates: the first with "slk", else the first with "items", else null.
  function pickLesson(list) {
    var k;
    for (k = 0; k < list.length; k++) if (U.has(list[k].value, "slk")) return list[k];
    for (k = 0; k < list.length; k++) if (U.has(list[k].value, "items")) return list[k];
    return null;
  }

  // Forgiving parse: the whole text; else the ``` fenced blocks that hold an object (one with "slk" wins, then one
  // with "items", then the first); else the balanced {...} in the text that have "slk" (or else "items"). A nested
  // object without them (say skills[0] of a lesson broken by a comment) is never taken for the lesson.
  function parse(input) {
    if (typeof input !== "string") return { ok: true, value: U.clone(input), repairs: [] };
    var s = input.replace(/^﻿/, "");
    var r = tryParse(trim(s));
    if (r.ok) return { ok: true, value: r.value, repairs: parseRepairs(r, null) };

    var fence = /```[^\n`]*\n([\s\S]*?)```/g, m, fenced = [];
    while ((m = fence.exec(s)) !== null) {
      r = tryParse(trim(m[1]));
      if (r.ok && U.isObject(r.value)) fenced.push(r);
    }
    if (fenced.length) {
      var fp = pickLesson(fenced) || fenced[0];
      return { ok: true, value: fp.value, repairs: parseRepairs(fp, "lesson found inside a code block") };
    }

    var cands = [], i = 0;
    while (i < s.length) {
      var j = s.indexOf("{", i);
      if (j < 0) break;
      var end = matchBrace(s, j);
      if (end < 0) { i = j + 1; continue; }
      r = tryParse(s.slice(j, end + 1));
      if (r.ok && U.isObject(r.value)) { cands.push(r); i = end + 1; } else { i = j + 1; }
    }
    var pick = pickLesson(cands);
    if (pick) return { ok: true, value: pick.value, repairs: parseRepairs(pick, "lesson found inside surrounding text") };
    return { ok: false, value: null, repairs: [] };
  }

  var BIDI_RE = /[\u202a-\u202e\u2066-\u2069]/g;
  function hasBidi(s) { BIDI_RE.lastIndex = 0; var r = BIDI_RE.test(s); BIDI_RE.lastIndex = 0; return r; }
  function noBidi(s) { return s.replace(BIDI_RE, ""); }

  function repairStrings(node, path, repairs, doDigits, warnings) {
    if (typeof node === "string") {
      var s = node;
      if (hasBidi(s)) {
        s = noBidi(s);
        repairs.push({ kind: "bidi", path: path, note: "direction control characters removed" });
      }
      if (doDigits && SLK.digits.hasNonWestern(s)) {
        s = SLK.digits.toWestern(s);
        repairs.push({ kind: "digits", path: path, note: "Eastern digits written as 0-9" });
      }
      var tr = trim(s);
      if (tr !== s) {
        s = tr;
        repairs.push({ kind: "trimmed", path: path, note: "spaces trimmed" });
      }
      return s;
    }
    if (Array.isArray(node)) {
      return node.map(function (v, i) { return repairStrings(v, S.joinIndex(path, i), repairs, doDigits, warnings); });
    }
    if (U.isObject(node)) {
      var out = {};
      Object.keys(node).forEach(function (key) {
        var nk = key, bidi = hasBidi(key);
        if (bidi) nk = noBidi(nk);
        var dig = doDigits && SLK.digits.hasNonWestern(nk);
        if (dig) nk = SLK.digits.toWestern(nk);
        if (key === "__proto__" || nk === "__proto__") {
          repairs.push({ kind: "dropped_key", path: S.joinKey(path, nk), note: "unsafe field name dropped" });
          return;
        }
        if (nk !== key && (U.has(node, nk) || U.has(out, nk))) {
          // two names would become one: keep this one as written, never drop an entry silently
          if (warnings) warnings.push({ id: null, path: S.joinKey(path, noBidi(key)), note: "this field name differs from another one only by its digits or direction marks; it was kept as written" });
          nk = key;
        } else {
          if (bidi) repairs.push({ kind: "bidi", path: S.joinKey(path, nk), note: "direction control characters removed from a field name" });
          if (dig) repairs.push({ kind: "digits", path: S.joinKey(path, nk), note: "Eastern digits in a field name written as 0-9" });
        }
        out[nk] = repairStrings(node[key], S.joinKey(path, nk), repairs, doDigits, warnings);
      });
      return out;
    }
    return node;
  }

  // ASCII-only, so both languages agree on every character: A-Z lower-cased, runs of white space and "-" -> "_".
  var NORM_RE = new RegExp("[" + WS + "-]+", "g");
  function normType(name) {
    return trim(String(name)).replace(/[A-Z]+/g, function (x) { return x.toLowerCase(); }).replace(NORM_RE, "_");
  }

  function toRegistry(reg) {
    var out = {};
    if (Array.isArray(reg)) {
      reg.forEach(function (c) { if (U.isObject(c) && typeof c.name === "string") out[c.name] = c; });
      return out;
    }
    if (U.isObject(reg)) {
      Object.keys(reg).forEach(function (k) { if (U.isObject(reg[k])) out[k] = reg[k]; });
    }
    return out;
  }

  function resolveType(name, registry) {
    if (typeof name !== "string") return null;
    if (U.has(registry, name)) return name;
    var low = normType(name);
    if (U.has(registry, low)) return low;
    var keys = Object.keys(registry);
    for (var i = 0; i < keys.length; i++) {
      var al = registry[keys[i]].aliases;
      if (Array.isArray(al)) {
        for (var j = 0; j < al.length; j++) if (typeof al[j] === "string" && normType(al[j]) === low) return keys[i];
      }
    }
    return null;
  }

  // an alias that names one of the component's own values ("tip", "did_you_know", "definition_box" for a callout's
  // kind) also gives that value to the field the item left out (twin: slk_lesson._alias_fill)
  function aliasFill(it, was, comp, p, repairs) {
    var props = comp && U.isObject(comp.schema) && U.isObject(comp.schema.properties) ? comp.schema.properties : {}, low = normType(was);
    Object.keys(props).forEach(function (k) {
      var en = U.isObject(props[k]) && Array.isArray(props[k].enum) ? props[k].enum : null;
      if (!en || U.has(it, k)) return;
      for (var i = 0; i < en.length; i++) {
        if (typeof en[i] === "string" && (low === en[i] || low.indexOf(en[i] + "_") === 0)) {
          it[k] = en[i];
          repairs.push({ kind: "alias", path: S.joinKey(p, k), note: k + " \"" + en[i] + "\" taken from the type \"" + was + "\"" });
          return;
        }
      }
    });
  }

  function itemSchema(comp) {
    var cs = comp && U.isObject(comp.schema) ? comp.schema : {};
    var out = {};
    Object.keys(cs).forEach(function (k) {
      if (k !== "properties" && k !== "required" && k !== "additionalProperties" && k !== "type") out[k] = cs[k];
    });
    var props = {};
    Object.keys(IMPLICIT).forEach(function (k) { props[k] = IMPLICIT[k]; });
    var cp = U.isObject(cs.properties) ? cs.properties : {};
    Object.keys(cp).forEach(function (k) { if (!U.has(IMPLICIT, k)) props[k] = cp[k]; });
    var req = ["id", "skill", "type"];
    if (Array.isArray(cs.required)) cs.required.forEach(function (k) { if (req.indexOf(k) < 0) req.push(k); });
    out.type = "object";
    out.properties = props;
    out.required = req;
    return out;
  }

  function mkErr(path, rule, expected, got, fix) {
    return { path: path, rule: rule, expected: expected, got: got, fix: fix };
  }

  // ------------------------------------------------------------ book pictures (contract §8.13)
  // media = {image: "sources/p21.jpg", crop?: [x, y, w, h] in percent of the picture (left, top, width, height),
  // alt?, size?: [W, H] px (written by slk.py make)}. Same rules and messages in tools/slk_lesson.py media().
  // -> {value, errors}; repairs: "src" read as "image", a crop {x, y, w, h} or "12%" texts, a crop a little past
  // the edge (up to 2) cut at it, a size that is not [W, H] dropped
  var CROP_MIN = 5, CROP_NUM = /^[ ]*[0-9]+(\.[0-9]+)?[ ]*%?[ ]*$/;
  function boxText(c) { return Array.isArray(c) ? "[" + c.map(function (x) { return typeof x === "number" ? U.fmtNum(x) : S.describe(x); }).join(", ") + "]" : S.describe(c); }
  function media(m, path, repairs) {
    var errs = [];
    if (!U.isObject(m)) {
      errs.push(mkErr(path, "type", "a picture {\"image\": \"sources/p21.jpg\", \"crop\": [x, y, w, h]}", S.describe(m),
        "Write media as an object: \"image\" (the photo's path next to the lesson file) and an optional \"crop\"."));
      return { value: m, errors: errs };
    }
    var v = {};
    Object.keys(m).forEach(function (k) { v[k] = m[k]; });
    if (!U.has(v, "image") && typeof v.src === "string") {
      v.image = v.src;
      delete v.src;
      repairs.push({ kind: "renamed", path: S.joinKey(path, "src"), note: "\"src\" read as \"image\"" });
    }
    if (U.has(v, "crop") && v.crop !== null) {
      var cp = S.joinKey(path, "crop"), c = v.crop;
      if (U.isObject(c) && U.has(c, "x") && U.has(c, "y") && U.has(c, "w") && U.has(c, "h")) {
        c = [c.x, c.y, c.w, c.h];
        repairs.push({ kind: "crop_list", path: cp, note: "crop {x, y, w, h} written as [x, y, w, h]" });
      }
      if (Array.isArray(c) && c.some(function (x) { return typeof x === "string" && CROP_NUM.test(x); })) {
        c = c.map(function (x) { return typeof x === "string" && CROP_NUM.test(x) ? parseFloat(x.replace("%", "")) : x; });
        repairs.push({ kind: "crop_numbers", path: cp, note: "crop texts read as numbers" });
      }
      var fix = "Write the crop as [left, top, width, height] in percent of the photo (0-100), for example [10, 20, 60, 35]; leave it out to show the whole photo.";
      if (!Array.isArray(c) || c.length !== 4 || !c.every(function (x) { return typeof x === "number" && isFinite(x); })) {
        errs.push(mkErr(cp, "crop", "[x, y, w, h]: four numbers in percent of the picture", boxText(v.crop), fix));
      } else if (c.some(function (x) { return x > 100; })) {
        errs.push(mkErr(cp, "crop", "four numbers from 0 to 100 (percent of the picture)", boxText(c),
          "The crop is in percent of the photo, not in pixels: x and w are pixels / the photo's width x 100, y and h pixels / its height x 100."));
      } else if (c.some(function (x) { return x < 0; }) || c[2] < CROP_MIN || c[3] < CROP_MIN) {
        errs.push(mkErr(cp, "crop", "x, y from 0; a width and a height of at least " + CROP_MIN + " (percent)", boxText(c), fix));
      } else if (c[0] + c[2] > 102 || c[1] + c[3] > 102) {
        errs.push(mkErr(cp, "crop", "a box inside the picture: x + w and y + h at most 100", boxText(c),
          "Keep the box inside the photo: x + w <= 100 and y + h <= 100 (percent)."));
      } else {
        if (c[0] + c[2] > 100 || c[1] + c[3] > 100) {
          c = [c[0], c[1], Math.min(c[2], 100 - c[0]), Math.min(c[3], 100 - c[1])];
          repairs.push({ kind: "crop_edge", path: cp, note: "crop cut at the picture's edge" });
        }
        v.crop = c;
      }
    }
    if (U.has(v, "size") && !(Array.isArray(v.size) && v.size.length === 2 && v.size.every(function (x) { return typeof x === "number" && Math.floor(x) === x && x > 0; }))) {
      delete v.size;
      repairs.push({ kind: "dropped", path: S.joinKey(path, "size"), note: "size dropped (slk.py make writes it: [width, height] in px)" });
    }
    return { value: v, errors: errs };
  }

  // ------------------------------------------------------------ declared checks (component.json "checks")

  // A coarse form for "is this answer one of the options": vowel marks, accents, hamza forms, ى/ي, ة/ه, case,
  // spaces and punctuation do not count. It is coarser than the components' own matching on purpose, so a rule
  // never refuses an item that the component would accept.
  var FOLD_DROP = /[\u0300-\u036f\u064b-\u065f\u0670\u0640\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g;
  var FOLD_MAP = { "\u0671": "\u0627", "\u0649": "\u064a", "\u06cc": "\u064a", "\u0629": "\u0647", "\u06a9": "\u0643" };
  var FOLD_GONE = new RegExp("[" + WS + ".,;:!?'\"()\\[\\]\\-\u2013\u2014\u2026\u00ab\u00bb\u060c\u061b\u061f\u2019\u2018\u201c\u201d]+", "g");
  function fold(s) {
    var t = String(s);
    if (typeof t.normalize === "function") t = t.normalize("NFD");
    t = t.replace(FOLD_DROP, "").replace(/[\u0671\u0649\u06cc\u0629\u06a9]/g, function (c) { return FOLD_MAP[c]; });
    return t.toLowerCase().replace(FOLD_GONE, "");
  }

  // number of {blanks} with a non-empty answer, read like SLK.compare.blanks (\{ \} \| \\ are literal)
  function countBlanks(text) {
    var n = 0, i = 0, len = text.length, ESC = "{}|\\";
    while (i < len) {
      var ch = text.charAt(i);
      if (ch === "\\" && i + 1 < len && ESC.indexOf(text.charAt(i + 1)) >= 0) { i += 2; continue; }
      if (ch !== "{") { i++; continue; }
      var j = i + 1, cur = "", good = false, closed = false;
      while (j < len) {
        var c = text.charAt(j);
        if (c === "\\" && j + 1 < len && ESC.indexOf(text.charAt(j + 1)) >= 0) { cur += text.charAt(j + 1); j += 2; continue; }
        if (c === "{") break;
        if (c === "}") { closed = true; break; }
        if (c === "|") { if (trim(cur) !== "") good = true; cur = ""; } else cur += c;
        j++;
      }
      if (!closed) { i++; continue; }
      if (trim(cur) !== "") good = true;
      if (good) n++;
      i = j + 1;
    }
    return n;
  }

  // refs = {ids: {item id -> its type as written}, registry}: what rule "item_ref" looks the field up in
  function runChecks(comp, it, p, refs) {
    var out = [];
    var rules = comp && Array.isArray(comp.checks) ? comp.checks : [];
    rules.forEach(function (r) {
      if (!U.isObject(r) || typeof r.rule !== "string" || typeof r.field !== "string") return;
      var fix = typeof r.fix === "string" ? r.fix : null;
      var val = it[r.field], fp = S.joinKey(p, r.field);
      if (r.rule === "has_blank") {
        if (typeof val === "string" && countBlanks(val) === 0) {
          out.push(mkErr(fp, "has_blank", "a text with at least one {blank}, like \"… {answer} …\"", S.describe(val),
            fix || "Put each answer to find in braces inside the text, for example \"… {1962} …\"."));
        }
      } else if (r.rule === "one_of" && typeof r["in"] === "string") {
        var list = it[r["in"]];
        if (!Array.isArray(list)) return;
        var key = typeof r.key === "string" ? r.key : null, texts = [];
        list.forEach(function (o) {
          var x = typeof o === "string" ? o : key && U.isObject(o) && typeof o[key] === "string" ? o[key] : null;
          if (x !== null) texts.push(x);
        });
        var folded = texts.map(fold);
        var answers = Array.isArray(val) ? val : [val];
        answers.forEach(function (a, k) {
          if (typeof a !== "string") return;
          if (folded.indexOf(fold(a)) >= 0) return;
          var shown = texts.slice(0, 8).map(function (x) { return JSON.stringify(x); }).join(", ") + (texts.length > 8 ? ", …" : "");
          out.push(mkErr(Array.isArray(val) ? S.joinIndex(fp, k) : fp, "one_of", "one of the " + r["in"] + ": " + shown,
            S.describe(a), fix || "Copy the answer exactly from \"" + r["in"] + "\", or add it there."));
        });
      } else if (r.rule === "item_ref" && refs) {
        // the field names another item of the same lesson (do_the_verb "from"), of one of "types" when listed
        if (typeof val !== "string") return;
        var types = Array.isArray(r.types) ? r.types.filter(function (x) { return typeof x === "string"; }) : null;
        var ok = val !== it.id && U.has(refs.ids, val);
        if (ok && types) ok = types.indexOf(resolveType(refs.ids[val], refs.registry)) >= 0;
        if (!ok) {
          out.push(mkErr(fp, "item_ref", "the id of another item of this lesson" + (types ? " (" + types.join(", ") + ")" : ""),
            S.describe(val), fix || "Set \"" + r.field + "\" to the id of another item of this lesson" +
            (types ? " whose type is " + types.join(", ") : "") + "."));
        }
      }
    });
    return out;
  }

  // ------------------------------------------------------------ lint: two warnings on accepted items (same in Python)

  // A blank, read like countBlanks: spans [{start, end (index of "}"), alts (non-empty, trimmed)}] and the text with
  // each blank replaced by its first answer ("filled").
  function scanBlanks(text) {
    var spans = [], filled = "", i = 0, len = text.length, ESC = "{}|\\";
    while (i < len) {
      var ch = text.charAt(i);
      if (ch === "\\" && i + 1 < len && ESC.indexOf(text.charAt(i + 1)) >= 0) { filled += text.charAt(i + 1); i += 2; continue; }
      if (ch !== "{") { filled += ch; i++; continue; }
      var j = i + 1, cur = "", alts = [], closed = false;
      while (j < len) {
        var c = text.charAt(j);
        if (c === "\\" && j + 1 < len && ESC.indexOf(text.charAt(j + 1)) >= 0) { cur += text.charAt(j + 1); j += 2; continue; }
        if (c === "{") break;
        if (c === "}") { closed = true; break; }
        if (c === "|") { alts.push(trim(cur)); cur = ""; } else cur += c;
        j++;
      }
      if (!closed) { filled += ch; i++; continue; }
      alts.push(trim(cur));
      var good = alts.filter(function (a) { return a !== ""; });
      if (!good.length) { filled += text.slice(i, j + 1); i = j + 1; continue; }
      spans.push({ start: i, end: j, alts: good });
      filled += good[0];
      i = j + 1;
    }
    return { spans: spans, filled: filled };
  }

  // Letters and their marks (Latin, Latin-1/Extended-A/B, combining accents, Arabic letters, marks and tatweel).
  // Digits, spaces and punctuation are not letters.
  function isLetterCode(c) {
    return (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || (c >= 0xc0 && c <= 0x24f && c !== 0xd7 && c !== 0xf7) ||
      (c >= 0x300 && c <= 0x36f) || (c >= 0x610 && c <= 0x61a) || (c >= 0x620 && c <= 0x65f) ||
      (c >= 0x66e && c <= 0x6d3) || c === 0x6d5;
  }
  function isLetterAt(s, k) { return k >= 0 && k < s.length && isLetterCode(s.charCodeAt(k)); }

  // (b) letters glued to a blank: وَ{انْتَهى}, {كتب}وا, l'{école}. One warning per blank, on the declared blank field.
  function lintGlued(it, index, comp, warnings) {
    var rules = comp && Array.isArray(comp.checks) ? comp.checks : [], fields = [];
    rules.forEach(function (r) {
      if (U.isObject(r) && r.rule === "has_blank" && typeof r.field === "string" && fields.indexOf(r.field) < 0) fields.push(r.field);
    });
    fields.forEach(function (f) {
      var text = it[f];
      if (typeof text !== "string") return;
      scanBlanks(text).spans.forEach(function (b) {
        var s = b.start, e = b.end + 1;
        while (isLetterAt(text, s - 1)) s--;
        if (s === b.start && (text.charAt(s - 1) === "'" || text.charAt(s - 1) === "’") && isLetterAt(text, s - 2)) {
          s--;
          while (isLetterAt(text, s - 1)) s--;
        }
        while (isLetterAt(text, e)) e++;
        if (s === b.start && e === b.end + 1) return;
        var before = text.slice(s, b.start), after = text.slice(b.end + 1, e);
        var stuck = before && after ? "\"" + before + "\" and \"" + after + "\"" : "\"" + (before || after) + "\"";
        warnings.push({ id: it.id, path: S.joinKey(S.joinIndex("items", index), f),
          note: "the letters " + stuck + " touch the blank {" + b.alts.join("|") + "}: letters belong inside the braces, like {" +
            b.alts.map(function (a) { return before + a + after; }).join("|") + "}" });
      });
    });
  }

  // (a) an item whose text repeats another item's text. Texts: every string and nested field name of the item
  // (blanks filled with their first answer) except the fields in LINT_SKIP, with at least 4 words that are not
  // only digits, and 8 letters once folded. A "stem" is a string field of the item itself (a question, a text, the
  // front of a card) that does not copy one of the item's own members (as the answer of a choice does); the rest
  // are members (options, statements, steps, group members, questions of a passage).
  // Two texts repeat when their folded forms are equal, or hold the same numbers and differ by at most one edit in
  // ten letters (Levenshtein over code points). A stem is compared with every text of the other item; two members
  // are never compared (an option set, a group member or a step is often reused on purpose). Two items whose texts
  // are all the same (and hold 4 such words in all) also repeat. One warning per later item, naming the first
  // earlier one.
  var LINT_SKIP = { id: 1, skill: 1, type: 1, hint: 1, media: 1, art: 1, prompt: 1, title: 1, columns: 1, ends: 1, find: 1 };
  var WORDS_RE = new RegExp("[" + WS + "]+");
  function lintTexts(it, path) {
    var out = [], all = [], wordCount = 0;
    function add(s, p, stem) {
      var filled = scanBlanks(s).filled, f = fold(filled);
      all.push(f);
      var words = trim(filled).split(WORDS_RE).filter(function (w) { var x = fold(w); return x !== "" && !/^[0-9]+$/.test(x); });
      wordCount += words.length;
      if (words.length < 4) return;
      var cps = Array.from(f);
      if (cps.length < 8) return;
      var bag = Object.create(null);
      cps.forEach(function (ch) { bag[ch] = (bag[ch] || 0) + 1; });
      out.push({ path: p, stem: stem, text: f, cps: cps, bag: bag, digits: (f.match(/[0-9]+/g) || []).join(",") });
    }
    function walk(node, p, top) {
      if (typeof node === "string") add(node, p, top);
      else if (Array.isArray(node)) node.forEach(function (v, i) { walk(v, S.joinIndex(p, i), false); });
      else if (U.isObject(node)) {
        Object.keys(node).forEach(function (k) {
          if (path === p && LINT_SKIP[k]) return;
          var kp = S.joinKey(p, k);
          if (path !== p) add(k, kp, false);
          walk(node[k], kp, path === p);
        });
      }
    }
    walk(it, path, false);
    // a top-level text that copies one of the item's own members (the answer of a choice) is a member too
    var members = Object.create(null);
    out.forEach(function (t) { if (!t.stem) members[t.text] = true; });
    out.forEach(function (t) { if (t.stem && members[t.text]) t.stem = false; });
    return { texts: out, whole: wordCount >= 4 ? all.join("\u0001") : "" };
  }

  function bagDistance(a, b) {
    var extraA = 0, extraB = 0, k;
    for (k in a.bag) extraA += Math.max(0, a.bag[k] - (b.bag[k] || 0));
    for (k in b.bag) extraB += Math.max(0, b.bag[k] - (a.bag[k] || 0));
    return Math.max(extraA, extraB);
  }

  function withinEdits(A, B, k) {
    var prev = [], cur, i, j;
    for (j = 0; j <= B.length; j++) prev.push(j);
    for (i = 1; i <= A.length; i++) {
      cur = [i];
      var best = i;
      for (j = 1; j <= B.length; j++) {
        var v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (A[i - 1] === B[j - 1] ? 0 : 1));
        cur.push(v);
        if (v < best) best = v;
      }
      if (best > k) return false;
      prev = cur;
    }
    return prev[B.length] <= k;
  }

  function nearSame(a, b) {
    if (a.text === b.text) return true;
    if (a.digits !== b.digits) return false;
    var k = Math.floor(Math.max(a.cps.length, b.cps.length) / 10);
    if (k === 0 || Math.abs(a.cps.length - b.cps.length) > k || bagDistance(a, b) > k) return false;
    return withinEdits(a.cps, b.cps, k);
  }

  function lintRepeats(list, warnings) {
    var info = list.map(function (x) { return lintTexts(x.item, S.joinIndex("items", x.index)); });
    for (var b = 1; b < list.length; b++) {
      var hit = null;
      for (var a = 0; a < b && !hit; a++) {
        if (info[b].whole !== "" && info[a].whole === info[b].whole) {
          hit = { a: a, pa: S.joinIndex("items", list[a].index), pb: S.joinIndex("items", list[b].index), same: true, whole: true };
          break;
        }
        var A = info[a].texts, B = info[b].texts;
        for (var q = 0; q < B.length && !hit; q++) {
          for (var p = 0; p < A.length && !hit; p++) {
            if (!A[p].stem && !B[q].stem) continue;
            if (nearSame(A[p], B[q])) hit = { a: a, pa: A[p].path, pb: B[q].path, same: A[p].text === B[q].text };
          }
        }
      }
      if (hit) {
        warnings.push({ id: list[b].item.id, path: hit.pb,
          note: hit.whole ? "this item repeats item \"" + list[hit.a].item.id + "\" (" + hit.pa + "): keep only one of the two"
            : "this text " + (hit.same ? "repeats" : "nearly repeats") + " item \"" + list[hit.a].item.id + "\" (" +
            hit.pa + "): write a new sentence, or keep only one of the two items" });
      }
    }
  }

  function load(input, registry, opts) {
    opts = opts || {};
    registry = toRegistry(registry);
    var result = { ok: false, lesson: null, accepted: [], rejected: [], repairs: [], errors: [], warnings: [] };

    var parsed = parse(input);
    if (!parsed.ok) {
      result.errors.push(mkErr("", "parse", "a lesson in JSON (an object starting with {\"slk\": 1, …})",
        "text without a readable JSON object",
        "Send the whole lesson as one JSON object in a code block, with no comments and double quotes around every text."));
      return result;
    }
    result.repairs = parsed.repairs;
    var raw = parsed.value;
    if (!U.isObject(raw)) {
      result.errors.push(mkErr("", "type", "a lesson object {\"slk\": 1, \"kind\": \"lesson\", …}", S.describe(raw),
        "Send one lesson object with \"slk\", \"kind\", \"id\", \"version\", \"title\", \"skills\" and \"items\"."));
      return result;
    }

    // unknown top-level keys
    var kept = {};
    Object.keys(raw).forEach(function (k) {
      if (TOP_KEYS.indexOf(k) >= 0) kept[k] = raw[k];
      else result.repairs.push({ kind: "dropped_key", path: k, note: "unknown lesson field \"" + k + "\" dropped" });
    });

    var digits = typeof kept.digits === "string" ? trim(kept.digits) : kept.digits;
    var lesson = repairStrings(kept, "", result.repairs, digits !== "eastern", result.warnings);

    if (!U.has(lesson, "kind") || lesson.kind === null) {
      lesson.kind = "lesson";
      result.repairs.push({ kind: "default", path: "kind", note: "missing \"kind\" set to \"lesson\"" });
    }

    // envelope
    var env = {};
    Object.keys(lesson).forEach(function (k) { if (lesson[k] !== null) env[k] = lesson[k]; });
    var envCheck = S.check(ENVELOPE, env, { root: "the lesson" });
    var fatal = false;
    envCheck.errors.forEach(function (e) {
      result.errors.push(e);
      if (FATAL_PATHS[e.path]) fatal = true;
    });
    if (fatal) return result;

    // skills
    var skills = [], skillIds = Object.create(null);
    lesson.skills.forEach(function (sk, i) {
      var p = S.joinIndex("skills", i);
      S.check(SKILL, sk, { path: p }).errors.forEach(function (e) { result.errors.push(e); });
      if (!U.isObject(sk) || typeof sk.id !== "string" || sk.id === "") return;
      if (skillIds[sk.id]) {
        result.errors.push(mkErr(S.joinKey(p, "id"), "unique", "a skill id used only once", S.describe(sk.id),
          "Give this skill a new id, or merge it into the first skill \"" + sk.id + "\"."));
        return;
      }
      skillIds[sk.id] = true;
      skills.push(sk);
    });
    var skillList = skills.map(function (s) { return s.id; }).join(", ");

    // items
    var taken = Object.create(null), seen = Object.create(null), outItems = [], lintList = [];
    var refIds = Object.create(null);
    lesson.items.forEach(function (it) {
      if (U.isObject(it) && typeof it.id === "string" && it.id !== "") {
        taken[it.id] = true;
        if (!U.has(refIds, it.id)) refIds[it.id] = it.type;
      }
    });
    var typeList = Object.keys(registry).join(", ");
    var schemas = Object.create(null);

    lesson.items.forEach(function (it, i) {
      var p = S.joinIndex("items", i);
      if (!U.isObject(it)) {
        result.rejected.push({ id: null, index: i, type: null, errors: [{
          id: null, path: p, rule: "type", expected: "an object", got: S.describe(it),
          fix: "Write each item as an object like {\"id\": \"a1\", \"skill\": \"S1\", \"type\": \"…\", …}."
        }] });
        return;
      }

      if (typeof it.id === "number" && isFinite(it.id)) {
        var asText = U.fmtNum(it.id);
        result.repairs.push({ kind: "id_text", path: S.joinKey(p, "id"), note: "number id written as text \"" + asText + "\"" });
        it.id = asText;
        taken[asText] = true;
      } else if (typeof it.id !== "string" || it.id === "") {
        var n = i + 1;
        while (taken["auto-" + n]) n++;
        it.id = "auto-" + n;
        taken[it.id] = true;
        result.repairs.push({ kind: "auto_id", path: S.joinKey(p, "id"), note: "missing id set to \"" + it.id + "\"" });
      }

      var comp = null;
      if (typeof it.type === "string") {
        var resolved = resolveType(it.type, registry);
        if (resolved !== null) {
          if (resolved !== it.type) {
            result.repairs.push({ kind: "alias", path: S.joinKey(p, "type"), note: "type \"" + it.type + "\" read as \"" + resolved + "\"" });
            var was = it.type;
            it.type = resolved;
            aliasFill(it, was, registry[resolved], p, result.repairs);
          }
          comp = registry[resolved];
        }
      }

      var errs = [];
      if (seen[it.id]) {
        var k = 2;
        while (taken[it.id + "-" + k]) k++;
        errs.push(mkErr(S.joinKey(p, "id"), "unique", "an item id used only once", S.describe(it.id),
          "Give this item a new id that is not used elsewhere, for example \"" + it.id + "-" + k + "\"."));
      }
      seen[it.id] = true;
      if (typeof it.skill === "string" && it.skill !== "" && !skillIds[it.skill]) {
        errs.push(mkErr(S.joinKey(p, "skill"), "skill_unknown",
          skillList ? "one of the lesson skills: " + skillList : "a skill listed in \"skills\"", S.describe(it.skill),
          skillList ? "Set \"skill\" to one of: " + skillList + " (or add this skill to \"skills\")."
            : "Add the skill to \"skills\" first."));
      }
      if (typeof it.type === "string" && it.type !== "" && comp === null) {
        errs.push(mkErr(S.joinKey(p, "type"), "type_unknown",
          typeList ? "one of the known types: " + typeList : "a known item type", S.describe(it.type),
          typeList ? "Use one of the known types: " + typeList + "; or ask for a new component."
            : "No components are installed; run the bundle step first."));
      }

      if (U.has(it, "media") && it.media !== null) {
        var md = media(it.media, S.joinKey(p, "media"), result.repairs);
        it.media = md.value;
        errs = errs.concat(md.errors);
      }
      var key = comp ? "c:" + it.type : "";
      var sch = schemas[key] || (schemas[key] = itemSchema(comp));
      var chk = S.check(sch, it, { path: p, defaults: !!opts.defaults });
      errs = errs.concat(chk.errors);

      Object.keys(it).forEach(function (f) {
        if (!U.has(sch.properties, f)) {
          result.warnings.push({ id: it.id, path: S.joinKey(p, f), note: "unknown field \"" + f + "\" is kept but not used" });
        }
      });

      if (!errs.length && comp) errs = runChecks(comp, it, p, { ids: refIds, registry: registry });
      if (!errs.length && comp && typeof opts.check === "function") {
        var extra;
        try { extra = opts.check(it, p, lesson); } catch (e) {
          extra = [mkErr(p, "component", "an item the app can show", "an item it could not read (" + String(e && e.message || e) + ")",
            "Check every field of this item against its card.")];
        }
        if (Array.isArray(extra)) extra.forEach(function (e) { if (U.isObject(e)) errs.push(e); });
      }

      if (errs.length) {
        errs.forEach(function (e) { e.id = it.id; });
        result.rejected.push({ id: it.id, index: i, type: typeof it.type === "string" ? it.type : null, errors: errs });
      } else {
        result.accepted.push(it.id);
        outItems.push(opts.defaults ? chk.value : it);
        lintList.push({ item: it, index: i, comp: comp });
      }
    });

    // lint (warnings only): letters glued to a blank, then texts repeated across items (display-only items, read and
    // never answered, may repeat a question's words: a diagram names the groups of a classify), then skills with
    // nothing to practise
    lintList.forEach(function (x) { lintGlued(x.item, x.index, x.comp, result.warnings); });
    lintRepeats(lintList.filter(function (x) { return !isDisplay(x.comp); }), result.warnings);
    lintDisplayOnly(skills, lesson.skills, lintList, result.warnings);

    lesson.skills = skills;
    lesson.items = outItems;
    result.lesson = lesson;
    result.ok = result.accepted.length > 0;
    return result;
  }

  // A display-only component (contract §4): "answer" and "marking" are "none"; its items are read (the app's card,
  // the film's slide, the summary's box), never answered, scored, scheduled or printed on a sheet.
  function isDisplay(comp) { return U.isObject(comp) && comp.answer === "none"; }

  // a skill whose accepted items are all display-only has nothing to practise or check (the scheduler skips them)
  function lintDisplayOnly(skills, all, list, warnings) {
    skills.forEach(function (sk) {
      var mine = list.filter(function (x) { return x.item.skill === sk.id; });
      if (!mine.length || !mine.every(function (x) { return isDisplay(x.comp); })) return;
      var types = [];
      mine.forEach(function (x) { if (types.indexOf(x.item.type) < 0) types.push(x.item.type); });
      warnings.push({ id: null, path: S.joinIndex("skills", all.indexOf(sk)),
        note: "skill \"" + sk.id + "\" has only items to read (" + types.join(", ") + "): nothing to practise or check; add at least one question" });
    });
  }

  // Text for "Copy the fix request" (plan D4): what a model must send back.
  function fixRequest(result) {
    if (!result) return "";
    var lines = [];
    var id = result.lesson && typeof result.lesson.id === "string" ? result.lesson.id : "";
    if (result.errors.length) {
      lines.push("Lesson problems:");
      result.errors.forEach(function (e) {
        lines.push("- " + (e.path ? "\"" + e.path + "\"" : "the lesson") + ": expected " + e.expected + "; got " + e.got + ". Fix: " + e.fix);
      });
    }
    if (result.rejected.length) {
      lines.push("Items that could not be used:");
      result.rejected.forEach(function (r) {
        r.errors.forEach(function (e) {
          lines.push("- item " + (r.id === null ? "#" + (r.index + 1) : "\"" + r.id + "\"") + ", \"" + e.path + "\": expected " +
            e.expected + "; got " + e.got + ". Fix: " + e.fix);
        });
      });
    }
    if (!lines.length) return "";
    var head = "Some parts of the lesson" + (id ? " \"" + id + "\"" : "") + " could not be used. " +
      "Please send back only the corrected items (same ids) and lesson fields, as JSON in one code block.";
    return [head].concat(lines).join("\n");
  }

  SLK.lesson = {
    load: load,
    parse: parse,
    fixRequest: fixRequest,
    media: media,
    resolveType: function (name, registry) { return resolveType(name, toRegistry(registry)); },
    isDisplay: isDisplay,
    itemSchema: itemSchema,
    registry: toRegistry,
    withDefaults: function (item, comp) { return S.check(itemSchema(comp), item, { defaults: true }).value; },
    trim: trim,
    fold: fold,
    countBlanks: countBlanks,
    scanBlanks: scanBlanks,
    TOP_KEYS: TOP_KEYS,
    ENVELOPE: ENVELOPE,
    SKILL: SKILL,
    IMPLICIT: IMPLICIT
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
