/* Study Loop Kit — JSON-schema subset checker (contract §4).
 * Mirrored line by line in tools/slk_schema.py; both run tests/fixtures/schema/*.json.
 *
 * Keywords: type (object, array, string, integer, number, boolean; a string or a list of them), required,
 * properties, additionalProperties (bool or schema), items, enum, minItems, maxItems, minProperties, minLength,
 * maxLength, minimum, maximum, pattern, default, oneOf (first match). Other keywords are ignored, except
 * "examples": its first value is quoted in type and pattern fixes, to help a model write the right thing.
 *
 * SLK.schema.check(schema, value, opts) -> {valid, errors, value}
 *   opts.defaults  true: work on a copy and fill missing properties from "default" (returned as value)
 *   opts.path      base path for messages, e.g. "items[3]"
 *   opts.root      how messages name the value at the root path (default "the value"), e.g. "the lesson"
 * Each error: {path, rule, expected, got, fix}, written so a model can act on it.
 *
 * Choices (same in Python):
 * - Order of checks in one schema: oneOf, type (a type error stops this schema), enum, string/number/array/object
 *   keywords. Object: defaults, required, minProperties, properties (schema order), additionalProperties.
 * - Defaults are filled before "required" is checked, so a field with a default is never reported missing.
 * - Lengths count code points. "integer" accepts 3.0. true/false are never numbers.
 * - Keys are visited in JavaScript property order (array-index-like keys first, ascending), so error
 *   lists are identical in both languages.
 * - An invalid "pattern" in a schema is reported as an error of the value (rule "pattern").
 * - Malformed keyword values are ignored the same way in both languages: "type" counts only when it is a text
 *   or a list holding texts (other entries are skipped), "required" uses only its text entries.
 * - "pattern" uses one PORTABLE regular-expression subset, so JS and Python always agree (contract C5):
 *     literals; escapes \d \D \w \W \s \S \b \B \n \t \r \f \v \uXXXX \xHH and \ before ^$\.*+?()[]{}|/
 *     (and \- inside a class); "."; ^ and $ (start and end of the whole text); [classes] with ranges and
 *     \d \w \s inside; groups (…) (?:…) and look-ahead (?=…) (?!…); | ; quantifiers * + ? {n} {n,} {n,m}
 *     (n, m ≤ 1000), each optionally lazy (?).
 *   Meanings are the JavaScript ones: \d = [0-9], \w = [A-Za-z0-9_], \b on ASCII word characters, \s = the
 *   JavaScript white-space set, "." = any character except \n \r U+2028 U+2029, $ never matches before a final
 *   newline. Anything else (\p{…}, named groups, back-references, look-behind, inline flags, \Z, [] or [^],
 *   a lone { } or ], \u{…}, unknown escapes) is "not a valid portable regular expression": an error of the value
 *   with rule "pattern". JS runs the pattern with the "u" flag; Python translates it (slk_schema.translate_pattern).
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  var U = SLK.util;

  var TYPE_NAMES = {
    object: "an object", array: "a list", string: "a text (string)",
    integer: "a whole number", number: "a number", boolean: "true or false"
  };

  function typeOf(v) {
    if (v === null) return "null";
    if (Array.isArray(v)) return "array";
    var t = typeof v;
    if (t === "number") return isFinite(v) ? "number" : "invalid";
    if (t === "string" || t === "boolean") return t;
    if (t === "object") return "object";
    return "invalid";
  }

  function isType(v, t) {
    var actual = typeOf(v);
    if (t === "integer") return actual === "number" && Math.floor(v) === v;
    return actual === t;
  }

  function quote(s) {
    var head = U.strHead(s, 40);
    return "\"" + head + (U.strLen(s) > 40 ? "…" : "") + "\"";
  }

  function describe(v) {
    var t = typeOf(v);
    if (t === "null") return "null";
    if (t === "string") return "the text " + quote(v);
    if (t === "number") return "the number " + U.fmtNum(v);
    if (t === "boolean") return "the value " + (v ? "true" : "false");
    if (t === "array") return "a list of " + v.length + " item" + (v.length === 1 ? "" : "s");
    if (t === "object") {
      var keys = Object.keys(v);
      if (!keys.length) return "an empty object";
      return "an object with " + keys.slice(0, 5).join(", ") + (keys.length > 5 ? ", …" : "");
    }
    return "an unreadable value";
  }

  function literal(v) {
    var t = typeOf(v);
    if (t === "string") return "\"" + v + "\"";
    if (t === "number") return U.fmtNum(v);
    if (t === "boolean") return v ? "true" : "false";
    if (t === "null") return "null";
    return t === "array" ? "(a list)" : "(an object)";
  }

  function joinKey(path, key) { return path ? path + "." + key : String(key); }
  function joinIndex(path, i) { return path + "[" + i + "]"; }
  function label(path, opts) { return path ? "\"" + path + "\"" : (opts && opts.root) || "the value"; }
  // optional "examples" keyword: the first example is quoted in type and pattern fixes
  function example(schema) {
    return Array.isArray(schema.examples) && schema.examples.length ? " For example: " + literal(schema.examples[0]) + "." : "";
  }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }

  function err(errors, path, rule, expected, got, fix) {
    errors.push({ path: path, rule: rule, expected: expected, got: got, fix: fix });
  }

  // ------------------------------------------------------------ portable patterns (same grammar in Python)

  var SYNTAX = "^$\\.*+?()[]{}|/";
  var SIMPLE_ESC = { n: 10, t: 9, r: 13, f: 12, v: 11 };
  var MAX_REPEAT = 1000;

  function isHex(ch) { return typeof ch === "string" && /^[0-9A-Fa-f]$/.test(ch); }

  // The escape whose letter is cs[i] (after a backslash) -> {kind: "class"|"assert"|"char", name, cp, next} or null.
  function readEscape(cs, i, inClass) {
    var e = cs[i];
    if (e === undefined) return null;
    if (e.length === 1 && "dDwWsS".indexOf(e) >= 0) {
      if (inClass && "DWS".indexOf(e) >= 0) return null;
      return { kind: "class", name: e, next: i + 1 };
    }
    if (e === "b" || e === "B") return inClass ? null : { kind: "assert", name: e, next: i + 1 };
    if (Object.prototype.hasOwnProperty.call(SIMPLE_ESC, e)) return { kind: "char", cp: SIMPLE_ESC[e], next: i + 1 };
    if (e === "u" || e === "x") {
      var n = e === "u" ? 4 : 2, hex = "";
      for (var k = 1; k <= n; k++) { if (!isHex(cs[i + k])) return null; hex += cs[i + k]; }
      var cp = parseInt(hex, 16);
      if (cp >= 0xD800 && cp <= 0xDFFF) return null;
      return { kind: "char", cp: cp, next: i + 1 + n };
    }
    if (e.length === 1 && (SYNTAX.indexOf(e) >= 0 || (inClass && e === "-"))) {
      return { kind: "char", cp: e.charCodeAt(0), next: i + 1 };
    }
    return null;
  }

  function classAtom(cs, i) {
    if (cs[i] === "\\") return readEscape(cs, i + 1, true);
    return { kind: "char", cp: cs[i].codePointAt(0), next: i + 1 };
  }

  // cs[i] is just after "[": index after the closing "]", or -1.
  function scanClass(cs, i) {
    if (cs[i] === "^") i++;
    if (cs[i] === "]") return -1;
    while (i < cs.length && cs[i] !== "]") {
      var a = classAtom(cs, i);
      if (!a) return -1;
      i = a.next;
      if (cs[i] === "-" && cs[i + 1] !== undefined && cs[i + 1] !== "]") {
        var b = classAtom(cs, i + 1);
        if (!b || a.kind !== "char" || b.kind !== "char" || a.cp > b.cp) return -1;
        i = b.next;
      }
    }
    return i < cs.length ? i + 1 : -1;
  }

  // cs[i] is just after "{": index after "}", or -1.
  function scanBraces(cs, i) {
    var lo = "", hi = null;
    while (cs[i] !== undefined && /^[0-9]$/.test(cs[i])) lo += cs[i++];
    if (!lo) return -1;
    if (cs[i] === ",") {
      i++; hi = "";
      while (cs[i] !== undefined && /^[0-9]$/.test(cs[i])) hi += cs[i++];
    }
    if (cs[i] !== "}") return -1;
    if (lo.length > 4 || +lo > MAX_REPEAT) return -1;
    if (hi) { if (hi.length > 4 || +hi > MAX_REPEAT || +hi < +lo) return -1; }
    return i + 1;
  }

  function portable(p) {
    var cs = Array.from(p), i = 0, prev = "none", stack = [];
    while (i < cs.length) {
      var c = cs[i];
      if (c === "\\") {
        var e = readEscape(cs, i + 1, false);
        if (!e) return false;
        prev = e.kind === "assert" ? "none" : "atom";
        i = e.next;
      } else if (c === "[") {
        var j = scanClass(cs, i + 1);
        if (j < 0) return false;
        prev = "atom"; i = j;
      } else if (c === "(") {
        var kind = "group";
        if (cs[i + 1] === "?") {
          var q = cs[i + 2];
          if (q === ":") i += 3;
          else if (q === "=" || q === "!") { kind = "look"; i += 3; }
          else return false;
        } else i += 1;
        stack.push(kind); prev = "none";
      } else if (c === ")") {
        if (!stack.length) return false;
        prev = stack.pop() === "look" ? "none" : "atom"; i += 1;
      } else if (c === "|") {
        prev = "none"; i += 1;
      } else if (c === "*" || c === "+" || c === "?" || c === "{") {
        if (prev !== "atom") return false;
        if (c === "{") { i = scanBraces(cs, i + 1); if (i < 0) return false; } else i += 1;
        if (cs[i] === "?") i += 1;
        prev = "quant";
      } else if (c === "}" || c === "]") {
        return false;
      } else if (c === "^" || c === "$") {
        prev = "none"; i += 1;
      } else {
        prev = "atom"; i += 1;
      }
    }
    return stack.length === 0;
  }

  var patternCache = Object.create(null);

  function compilePattern(pattern) {
    if (Object.prototype.hasOwnProperty.call(patternCache, pattern)) return patternCache[pattern];
    var re = null;
    if (portable(pattern)) {
      try { re = new RegExp(pattern, "u"); } catch (e) { re = null; }
    }
    patternCache[pattern] = re;
    return re;
  }

  function testPattern(pattern, s) {
    var re = compilePattern(pattern);
    return re === null ? null : re.test(s);
  }

  // "type" as a list of type names; anything that is not text is ignored (same in Python).
  function typeList(t) {
    if (typeof t === "string") return [t];
    if (Array.isArray(t)) return t.filter(function (x) { return typeof x === "string"; });
    return [];
  }

  function walk(schema, value, path, errors, opts) {
    if (!U.isObject(schema)) return value;

    // oneOf: the first branch with no error wins (its defaults are kept)
    if (Array.isArray(schema.oneOf) && schema.oneOf.length) {
      var best = null, matched = false;
      for (var b = 0; b < schema.oneOf.length; b++) {
        var berr = [];
        var tryValue = opts.defaults ? U.clone(value) : value;
        var out = walk(schema.oneOf[b], tryValue, path, berr, opts);
        if (!berr.length) { value = out; matched = true; break; }
        if (best === null || berr.length < best.length) best = berr;
      }
      if (!matched) {
        err(errors, path, "oneOf", "one of " + schema.oneOf.length + " allowed shapes", describe(value),
          "Make " + label(path, opts) + " match one of the allowed shapes. Closest: " + best[0].fix);
      }
    }

    // type
    var types = typeList(schema.type);
    if (types.length) {
      var ok = false;
      for (var i = 0; i < types.length; i++) if (isType(value, types[i])) { ok = true; break; }
      if (!ok) {
        var expectedT = types.map(function (t) { return U.has(TYPE_NAMES, t) ? TYPE_NAMES[t] : t; }).join(" or ");
        err(errors, path, "type", expectedT, describe(value), "Change " + label(path, opts) + " to " + expectedT + "." + example(schema));
        return value;
      }
    }

    // enum
    if (Array.isArray(schema.enum)) {
      var inEnum = false;
      for (var e = 0; e < schema.enum.length; e++) if (U.deepEqual(schema.enum[e], value)) { inEnum = true; break; }
      if (!inEnum) {
        var list = schema.enum.map(literal).join(", ");
        err(errors, path, "enum", "one of: " + list, describe(value), "Use one of: " + list + ".");
      }
    }

    var t = typeOf(value);

    if (t === "string") {
      var len = U.strLen(value);
      if (typeof schema.minLength === "number" && len < schema.minLength) {
        err(errors, path, "minLength", "at least " + plural(schema.minLength, "character", "characters"),
          plural(len, "character", "characters"),
          schema.minLength === 1 ? "Fill in " + label(path, opts) + "; it must not be empty."
            : "Write a longer text in " + label(path, opts) + " (at least " + plural(schema.minLength, "character", "characters") + ").");
      }
      if (typeof schema.maxLength === "number" && len > schema.maxLength) {
        err(errors, path, "maxLength", "at most " + plural(schema.maxLength, "character", "characters"),
          plural(len, "character", "characters"),
          "Shorten " + label(path, opts) + " to at most " + plural(schema.maxLength, "character", "characters") + ".");
      }
      if (typeof schema.pattern === "string") {
        var m = testPattern(schema.pattern, value);
        if (m !== true) {
          err(errors, path, "pattern", "text matching the pattern " + schema.pattern, describe(value),
            m === null ? "The schema pattern " + schema.pattern + " is not a valid portable regular expression; fix the component" +
              " (no \\p{…}, named groups, back-references, look-behind or flags; see schema.js)."
              : "Rewrite " + label(path, opts) + " so it matches " + schema.pattern + "." + example(schema));
        }
      }
    }

    if (t === "number") {
      if (typeof schema.minimum === "number" && value < schema.minimum) {
        err(errors, path, "minimum", "a number of at least " + U.fmtNum(schema.minimum), describe(value),
          "Use a number of at least " + U.fmtNum(schema.minimum) + " in " + label(path, opts) + ".");
      }
      if (typeof schema.maximum === "number" && value > schema.maximum) {
        err(errors, path, "maximum", "a number of at most " + U.fmtNum(schema.maximum), describe(value),
          "Use a number of at most " + U.fmtNum(schema.maximum) + " in " + label(path, opts) + ".");
      }
    }

    if (t === "array") {
      if (typeof schema.minItems === "number" && value.length < schema.minItems) {
        var missing = schema.minItems - value.length;
        err(errors, path, "minItems", "at least " + plural(schema.minItems, "item", "items"), plural(value.length, "item", "items"),
          "Add " + missing + " more " + (missing === 1 ? "item" : "items") + " to " + label(path, opts) + ".");
      }
      if (typeof schema.maxItems === "number" && value.length > schema.maxItems) {
        var extra = value.length - schema.maxItems;
        err(errors, path, "maxItems", "at most " + plural(schema.maxItems, "item", "items"), plural(value.length, "item", "items"),
          "Remove " + extra + " " + (extra === 1 ? "item" : "items") + " from " + label(path, opts) + ".");
      }
      if (U.isObject(schema.items)) {
        for (var k = 0; k < value.length; k++) {
          value[k] = walk(schema.items, value[k], joinIndex(path, k), errors, opts);
        }
      }
    }

    if (t === "object") {
      var props = U.isObject(schema.properties) ? schema.properties : {};
      var propKeys = Object.keys(props);

      if (opts.defaults) {
        propKeys.forEach(function (pk) {
          if (!U.has(value, pk) && U.isObject(props[pk]) && U.has(props[pk], "default")) {
            value[pk] = U.clone(props[pk]["default"]);
          }
        });
      }

      if (Array.isArray(schema.required)) {
        schema.required.forEach(function (rk) {
          if (typeof rk === "string" && !U.has(value, rk)) {
            err(errors, joinKey(path, rk), "required", "a \"" + rk + "\" field", "nothing",
              "Add \"" + rk + "\" to " + label(path, opts) + ".");
          }
        });
      }

      var count = Object.keys(value).length;
      if (typeof schema.minProperties === "number" && count < schema.minProperties) {
        var more = schema.minProperties - count;
        err(errors, path, "minProperties", "at least " + plural(schema.minProperties, "entry", "entries"),
          plural(count, "entry", "entries"),
          "Add " + more + " more " + (more === 1 ? "entry" : "entries") + " to " + label(path, opts) + ".");
      }

      propKeys.forEach(function (pk) {
        if (U.has(value, pk)) value[pk] = walk(props[pk], value[pk], joinKey(path, pk), errors, opts);
      });

      var ap = schema.additionalProperties;
      if (ap === false || U.isObject(ap)) {
        Object.keys(value).forEach(function (vk) {
          if (U.has(props, vk)) return;
          if (ap === false) {
            err(errors, joinKey(path, vk), "additionalProperties",
              propKeys.length ? "only these fields: " + propKeys.join(", ") : "no extra fields",
              "an extra field \"" + vk + "\"",
              "Remove \"" + vk + "\"" + (propKeys.length ? "; allowed fields: " + propKeys.join(", ") + "." : "."));
          } else {
            value[vk] = walk(ap, value[vk], joinKey(path, vk), errors, opts);
          }
        });
      }
    }

    return value;
  }

  SLK.schema = {
    check: function (schema, value, opts) {
      opts = opts || {};
      var errors = [];
      var work = opts.defaults ? U.clone(value) : value;
      var out = walk(schema, work, opts.path || "", errors, { defaults: !!opts.defaults, root: opts.root || "" });
      return { valid: errors.length === 0, errors: errors, value: out };
    },
    describe: describe,
    typeOf: typeOf,
    joinKey: joinKey,
    joinIndex: joinIndex,
    label: label,
    portable: portable,
    compilePattern: compilePattern
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
