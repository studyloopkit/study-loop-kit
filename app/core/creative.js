/* Study Loop Kit — creative film mode: scenes written by hand (contract §8.11, skills/study-loop/references/creative-film.md).
 * Pure: no DOM, no clock, no storage. Mirrored in tools/slk_creative.py (scan and estimate: the same results on
 * tests/fixtures/creative/*.json, checked by tests/test_creative.py). The DOM side is app/ui/creative.js.
 *
 * An outline with "mode": "creative" may give a beat "effect": "custom" and a scene: one file creative/<beat id>.html
 * next to the outline (or creative/<custom.scene>.html) that `slk.py video` resolves into the inline form
 *   custom = {scene?, html?, css?, js, data?}      js defines  function scene(t, el, api) { … }
 * The scene never runs in the app's page: app/ui/creative.js gives it a sandboxed iframe (allow-scripts only: an
 * opaque origin, no storage, no cookies, no parent DOM) whose srcdoc this file writes, with a strict
 * Content-Security-Policy (no network at all) and a tiny message protocol.
 *
 * SLK.creative.scan(custom) -> {ok, problems: [{code, where, line, word}]}   the static checks before any iframe:
 *        size, function scene(…) at the top level, no forbidden name (network, storage, timers, clock, Math.random,
 *        the page around it, regular expressions, \u escapes in names), braces around every loop body, no script
 *        markup or event handlers in strings, html or css, no web address, no motion the clock drives (CSS
 *        animations or transitions, SVG <animate>). Codes: shape, no_code, too_big, unclosed, no_scene, forbidden,
 *        markup, network, loop_braces, moves_after_1
 * SLK.creative.tokens(js) -> {tokens: [{t: id|p|s|n|r, v, line, d (brace depth), at, dot?}], error: {line} | null}
 * SLK.creative.guard(js) -> js with a time guard call at the start of every loop body and function body
 * SLK.creative.srcdoc(custom, opts) -> the iframe's whole document (opts: nonce, key, lang, dir, digits, light, palette)
 * SLK.creative.csp(nonce) -> the Content-Security-Policy of that document. The pages that hold frames add their own
 *        "frame-src 'none'" (app/index.html, the film pages): a scene that tries to navigate its frame elsewhere (a
 *        meta refresh, location) is blocked by the page, which a frame's own policy cannot do.
 * SLK.creative.reply(data, key) -> {n, ok: true, ms, warn?} | {n, ok: false, code} | null (anything else, or a message
 *        without the frame's key: ignored). The page checks are quality checks against mistakes; a scene written to
 *        cheat them still runs closed off (sandbox, CSP, frame-src) and only after the parent's yes (prepare run).
 * SLK.creative.prepare(outline, beats, {run}) -> {beats, notes: {beat id: code}}   custom beats kept only in creative
 *        mode with code that passes scan, and only when run !== false (the parent's yes); the others play their slide
 *        (note "off", "no_code", "ask" or the scan's first code)
 * SLK.creative.fingerprint(beats) -> a short id of the film's scene code ("" when none): the parent's yes is kept for it
 * SLK.creative.estimate(n) -> tokens a model spends for n hand-made scenes (0 for none)
 * SLK.creative.LIMITS, CODES, SANDBOX ("allow-scripts")
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};

  // bytes: html + css + js + data, UTF-8; minFont: px at 1280 × 720; ms: one seek's time guard; nodes: elements
  var LIMITS = { bytes: 20000, minFont: 22, ms: 150, nodes: 1500, problems: 12 };
  // tokens (about 4 letters a token for code and English, 1.5 for Arabic), measured on the Stage 8 gates: a cold
  // model wrote 3 scenes in ~1,350 tokens (~450 each, one fix included); a scene = written once (~450), a fix round
  // (~200) and the beat's items and narration read (~250): 900. The reference (~6,500 letters, ~1,600 tokens) is read once per film: 1,600.
  // (The two hand-polished example scenes are ~1,700 each: an upper bound, not the usual cost.)
  var EST = { reference: 1600, scene: 900 };
  var SANDBOX = "allow-scripts";
  var CODES = ["shape", "no_code", "too_big", "unclosed", "no_scene", "forbidden", "markup", "network", "loop_braces",
    "throws", "not_same", "moves_after_1", "hidden_at_1", "small_text", "slow", "off", "ask"];
  // what a detailed check (python3 slk.py scene-check) may add to a passing scene: words over other words, words cut
  // by the frame's edge
  var WARNS = ["overlap", "cut_off"];

  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }

  // names a scene may not use (not after a "."): the network, storage, timers and the clock, randomness, the page
  // around it, code from text. Members (after a "."): ways out of the scene's own element.
  var FORBID = ("eval Function fetch XMLHttpRequest WebSocket EventSource Worker SharedWorker importScripts import require " +
    "setTimeout setInterval setImmediate requestAnimationFrame requestIdleCallback queueMicrotask Date performance crypto " +
    "localStorage sessionStorage indexedDB caches navigator window self globalThis top parent opener frames document " +
    "location postMessage alert confirm prompt WebAssembly BroadcastChannel MessageChannel Notification debugger RegExp").split(" ");
  // (RegExp and /regular expressions/: one catastrophic pattern runs in native code that no time guard can stop, and
  // freezes the whole app where the frame shares its process, as in Android's WebView; api.esc and api.num cover the
  // usual needs.) Members that make motion the clock drives, not t: element.animate(), style.animation / transition
  var FORBID_MEMBER = ("constructor __proto__ ownerDocument defaultView contentWindow contentDocument getRootNode cookie " +
    "postMessage location opener parent sendBeacon animate getAnimations animation animationName transition").split(" ");
  var RE_KW = ["return", "typeof", "case", "do", "else", "in", "of", "new", "delete", "void", "throw", "instanceof", "yield", "await"];
  var WS = /[ \t\r\v\f\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]/;
  var ID_START = /[A-Za-z_$\u0080-\uffff]/, ID_PART = /[A-Za-z0-9_$\u0080-\uffff]/, DIGIT = /[0-9]/, NUM_PART = /[0-9A-Za-z_.]/;

  // ------------------------------------------------------------------ a small JavaScript tokenizer (strings,
  // comments, templates, regular expressions): enough to find names, strings and braces; the same in Python

  function tokens(src) {
    var s = String(src), n = s.length, i = 0, line = 1, out = [], depth = 0, tstack = [], error = null;
    function push(t, v, ln, at) { out.push({ t: t, v: v, line: ln, d: depth, at: at }); }
    function regexOk() {
      var p = out.length ? out[out.length - 1] : null;
      if (!p) return true;
      if (p.t === "id") return !p.dot && RE_KW.indexOf(p.v) >= 0;
      if (p.t === "p") return p.v !== ")" && p.v !== "]";
      return false;
    }
    function tmpl(ln) { // a template chunk from i (after ` or the } closing a ${…}) to ` or ${
      var v = "", at = i;
      while (i < n) {
        var c = s.charAt(i);
        if (c === "\\") { if (s.charAt(i + 1) === "\n") line++; v += s.substr(i, 2); i += 2; continue; }
        if (c === "`") { push("s", v, ln, at); i++; return; }
        if (c === "$" && s.charAt(i + 1) === "{") { push("s", v, ln, at); push("p", "${", line, i); tstack.push(depth); depth++; i += 2; return; }
        if (c === "\n") line++;
        v += c; i++;
      }
      error = error || { line: ln };
    }
    while (i < n && !error) {
      var c = s.charAt(i), at = i;
      if (c === "\n") { line++; i++; continue; }
      if (WS.test(c)) { i++; continue; }
      if (c === "/" && s.charAt(i + 1) === "/") { var e1 = s.indexOf("\n", i); i = e1 < 0 ? n : e1; continue; }
      if (c === "/" && s.charAt(i + 1) === "*") {
        var e2 = s.indexOf("*/", i + 2);
        if (e2 < 0) { error = { line: line }; break; }
        line += s.slice(i, e2).split("\n").length - 1;
        i = e2 + 2;
        continue;
      }
      if (c === "'" || c === "\"") {
        var v = "", j = i + 1, ln = line, closed = false;
        while (j < n) {
          var ch = s.charAt(j);
          if (ch === "\\") { if (s.charAt(j + 1) === "\n") line++; v += s.substr(j, 2); j += 2; continue; }
          if (ch === c) { closed = true; break; }
          if (ch === "\n") break;
          v += ch; j++;
        }
        if (!closed) { error = { line: ln }; break; }
        push("s", v, ln, at);
        i = j + 1;
        continue;
      }
      if (c === "`") { i++; tmpl(line); continue; }
      if (ID_START.test(c)) {
        var j2 = i + 1;
        while (j2 < n && ID_PART.test(s.charAt(j2))) j2++;
        var prev = out.length ? out[out.length - 1] : null;
        out.push({ t: "id", v: s.slice(i, j2), line: line, d: depth, at: at, dot: !!(prev && prev.t === "p" && (prev.v === "." || prev.v === "?.")) });
        i = j2;
        continue;
      }
      if (DIGIT.test(c) || (c === "." && DIGIT.test(s.charAt(i + 1)))) {
        var j3 = i, hex = c === "0" && /[xX]/.test(s.charAt(i + 1));
        while (j3 < n && NUM_PART.test(s.charAt(j3))) {
          if (!hex && /[eE]/.test(s.charAt(j3)) && /[+-]/.test(s.charAt(j3 + 1))) j3 += 2; else j3++;
        }
        push("n", s.slice(i, j3), line, at);
        i = j3;
        continue;
      }
      if (c === "/" && regexOk()) {
        var j4 = i + 1, cls = false, ok = false;
        while (j4 < n) {
          var rc = s.charAt(j4);
          if (rc === "\\") { j4 += 2; continue; }
          if (rc === "\n") break;
          if (cls) { if (rc === "]") cls = false; } else if (rc === "[") cls = true; else if (rc === "/") { ok = true; break; }
          j4++;
        }
        if (!ok) { error = { line: line }; break; }
        j4++;
        while (j4 < n && /[a-z]/.test(s.charAt(j4))) j4++;
        push("r", s.slice(i, j4), line, at);
        i = j4;
        continue;
      }
      var p3 = s.substr(i, 3), p2 = s.substr(i, 2);
      if (p3 === "...") { push("p", p3, line, at); i += 3; continue; }
      if (p2 === "=>" || (p2 === "?." && !DIGIT.test(s.charAt(i + 2)))) { push("p", p2, line, at); i += 2; continue; }
      if (c === "{") { push("p", c, line, at); depth++; i++; continue; }
      if (c === "}") {
        if (tstack.length && tstack[tstack.length - 1] === depth - 1) { depth--; tstack.pop(); i++; tmpl(line); continue; }
        depth--;
        push("p", c, line, at);
        i++;
        continue;
      }
      push("p", c, line, at);
      i++;
    }
    if (!error && (tstack.length || depth !== 0)) error = { line: line };
    return { tokens: out, error: error };
  }

  function isP(tk, v) { return !!tk && tk.t === "p" && tk.v === v; }
  function isId(tk, v) { return !!tk && tk.t === "id" && !tk.dot && tk.v === v; }
  // the index of the ")" that closes the "(" at k, or -1
  function closeParen(T, k) {
    var lvl = 0;
    for (var j = k; j < T.length; j++) {
      if (isP(T[j], "(")) lvl++;
      else if (isP(T[j], ")")) { lvl--; if (lvl === 0) return j; }
    }
    return -1;
  }

  // ------------------------------------------------------------------ the static checks

  var MARKUP = [
    [/<\s*\/?\s*(script|iframe|frame|frameset|object|embed|link|meta|base|form|portal|applet)\b/i, "markup"],
    [/javascript\s*:/i, "markup"],
    [/\son[a-z]{3,}\s*=/i, "markup"],
    [/\bsrcdoc\b/i, "markup"],
    [/\b(?:https?|wss?|ftp):\/\//i, "network"]
  ];
  // motion the browser's clock drives (a picture that is not a function of t): CSS animations and transitions, SVG
  // animation elements; checked in the css, the html and every string of the js
  var MOTION = [
    [/@keyframes|\banimation(?:-[a-z-]+)?\s*:|\btransition(?:-[a-z-]+)?\s*:/i, "moves_after_1"],
    [/<\s*(?:animate(?:Motion|Transform)?|set)\b/i, "moves_after_1"]
  ];
  var CSS_BAD = [
    [/@import/i, "markup"],
    [/url\(\s*['"]?(?!data:|#)/i, "network"],
    [/expression\s*\(/i, "markup"],
    [/behavior\s*:/i, "markup"],
    [/-moz-binding/i, "markup"]
  ];
  function lineAt(text, idx) { return text.slice(0, idx).split("\n").length; }
  function textProblems(text, where, line0, rules, add) {
    rules.forEach(function (r) {
      var m = r[0].exec(text);
      if (m) add(r[1], where, line0 === null ? lineAt(text, m.index) : line0, m[0].replace(/\s+/g, " ").trim().toLowerCase());
    });
  }

  function utf8Len(s) {
    var b = 0;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c < 0x80) b += 1;
      else if (c < 0x800) b += 2;
      else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) { b += 4; i++; }
      else b += 3;
    }
    return b;
  }

  function scan(custom) {
    var probs = [], seen = {};
    function add(code, where, line, word) {
      var k = code + "|" + word;
      if (seen[k] || probs.length >= LIMITS.problems) return;
      seen[k] = true;
      probs.push({ code: code, where: where, line: line, word: word });
    }
    if (!isObj(custom)) { add("shape", "", 0, "custom"); return { ok: false, problems: probs }; }
    if (typeof custom.js !== "string" || !custom.js.trim()) { add("no_code", "js", 0, ""); return { ok: false, problems: probs }; }
    ["html", "css"].forEach(function (k) { if (custom[k] !== undefined && custom[k] !== null && typeof custom[k] !== "string") add("shape", k, 0, k); });
    if (probs.length) return { ok: false, problems: probs };
    var html = custom.html || "", css = custom.css || "", js = custom.js;
    var size = utf8Len(js) + utf8Len(html) + utf8Len(css) + (custom.data === undefined ? 0 : utf8Len(JSON.stringify(custom.data)));
    if (size > LIMITS.bytes) add("too_big", "", 0, String(size));
    var tk = tokens(js), T = tk.tokens;
    if (tk.error) { add("unclosed", "js", tk.error.line, ""); return { ok: false, problems: probs }; }
    var hasScene = false;
    for (var k = 0; k < T.length; k++) {
      var x = T[k];
      if (x.t === "id" && !x.dot) {
        // an object's key ({top: 1}) is only a name, not the global
        var key = isP(T[k + 1], ":") && (isP(T[k - 1], "{") || isP(T[k - 1], ","));
        if (!key && (FORBID.indexOf(x.v) >= 0 || x.v.indexOf("__slk") === 0)) add("forbidden", "js", x.line, x.v);
        if (x.v === "Math" && isP(T[k + 1], ".") && T[k + 2] && T[k + 2].t === "id" && T[k + 2].v === "random") add("forbidden", "js", x.line, "Math.random");
        if (x.v === "function" && x.d === 0 && T[k + 1] && T[k + 1].t === "id" && T[k + 1].v === "scene" && isP(T[k + 2], "(")) hasScene = true;
        if (x.v === "for") {
          var f = isId(T[k + 1], "await") ? k + 2 : k + 1, fe = isP(T[f], "(") ? closeParen(T, f) : -1;
          if (fe < 0 || !isP(T[fe + 1], "{")) add("loop_braces", "js", x.line, "for");
        } else if (x.v === "while") {
          var we = isP(T[k + 1], "(") ? closeParen(T, k + 1) : -1;
          if (we < 0 || (!isP(T[we + 1], "{") && !isP(T[k - 1], "}"))) add("loop_braces", "js", x.line, "while");
        } else if (x.v === "do" && !isP(T[k + 1], "{")) add("loop_braces", "js", x.line, "do");
      } else if (x.t === "id" && x.dot) {
        if (FORBID_MEMBER.indexOf(x.v) >= 0) add("forbidden", "js", x.line, "." + x.v);
      } else if (x.t === "s") {
        if (FORBID_MEMBER.indexOf(x.v) >= 0 || FORBID.indexOf(x.v) >= 0) add("forbidden", "js", x.line, x.v);
        textProblems(x.v, "js", x.line, MARKUP.concat(MOTION), add);
      } else if (x.t === "r") add("forbidden", "js", x.line, "regex");
      else if (isP(x, "\\")) add("forbidden", "js", x.line, "\\u"); // \u0061-style names hide a forbidden word
    }
    if (!hasScene) add("no_scene", "js", 0, "scene");
    textProblems(html, "html", null, MARKUP.concat(MOTION), add);
    textProblems(css, "css", null, MARKUP.concat(MOTION, CSS_BAD), add);
    return { ok: !probs.length, problems: probs };
  }

  // ------------------------------------------------------------------ the time guard

  // a call to __slkG() at the start of every loop body and every function body (methods, arrows with a block):
  // once a seek runs longer than LIMITS.ms the guard throws, and keeps throwing, so even a loop inside try/catch ends
  function guard(js) {
    var src = String(js), T = tokens(src).tokens, at = [];
    for (var k = 0; k < T.length; k++) {
      if (!isP(T[k], "{")) continue;
      var p = T[k - 1];
      if (!p) continue;
      if (isP(p, "=>") || isId(p, "do")) { at.push(T[k].at + 1); continue; }
      if (!isP(p, ")")) continue;
      var lvl = 0, m = -1;
      for (var j = k - 1; j >= 0; j--) {
        if (isP(T[j], ")")) lvl++;
        else if (isP(T[j], "(")) { lvl--; if (lvl === 0) { m = j; break; } }
      }
      var q = m > 0 ? T[m - 1] : null;
      if (!q) continue;
      if (q.t === "id" && !q.dot && ["if", "switch", "catch", "with"].indexOf(q.v) >= 0) continue;
      if (q.t === "id" || isP(q, "*")) at.push(T[k].at + 1);
    }
    var out = "", last = 0;
    at.forEach(function (a) { out += src.slice(last, a) + " __slkG();"; last = a; });
    return out + src.slice(last);
  }

  // ------------------------------------------------------------------ the iframe's document

  function csp(nonce) {
    return "default-src 'none'; script-src 'nonce-" + nonce + "' 'unsafe-inline'; style-src 'unsafe-inline'; " +
      "img-src data: blob:; font-src data:; connect-src 'none'; media-src 'none'; object-src 'none'; frame-src 'none'; " +
      "child-src 'none'; worker-src 'none'; manifest-src 'none'; form-action 'none'; base-uri 'none'";
  }
  function attr(s) { return String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function safeJson(v) {
    return JSON.stringify(v).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026")
      .replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  }
  function safeScript(js) { return String(js).replace(/<\/(script)/gi, "<\\/$1").replace(/<!--/g, "<\\!--"); }
  function safeStyle(css) { return String(css).replace(/<\/(style)/gi, "<\\/$1"); }

  var FONT = "system-ui, -apple-system, \"Segoe UI\", \"Geeza Pro\", \"Noto Sans Arabic\", \"Noto Naskh Arabic\", Tahoma, sans-serif";

  // runs inside the iframe only (its source text is written into the srcdoc; the app's page never calls it)
  function boot(P) {
    "use strict";
    var W = window, D = document, el = D.getElementById("slk-scene"), up = W.parent, KEY = P.key;
    // this script (and the key in it) leaves the document before the scene's code runs; the natives the checks use
    // are kept now, so a scene that redefines them later does not change what the checks see
    try { var me = D.currentScript; if (me && me.parentNode) me.parentNode.removeChild(me); } catch (e) { /* kept */ }
    var call = Function.prototype.call, bindCall = function (f) { return f ? call.bind(f) : null; };
    var outer = bindCall(Object.getOwnPropertyDescriptor(Element.prototype, "outerHTML").get);
    var gcs = W.getComputedStyle.bind(W), pf = W.parseFloat, mathMax = Math.max, mathMin = Math.min, mathSqrt = Math.sqrt;
    var walker = D.createTreeWalker.bind(D), nextNode = bindCall(TreeWalker.prototype.nextNode);
    var rectOf = bindCall(Element.prototype.getBoundingClientRect), qsa = bindCall(Element.prototype.querySelectorAll);
    var closest = bindCall(Element.prototype.closest), anims = D.getAnimations ? D.getAnimations.bind(D) : null;
    var post = up.postMessage.bind(up);
    var perf = W.performance, perfNow = perf && perf.now ? perf.now.bind(perf) : null, dateNow = Date.now;
    var now = perfNow ? function () { return perfNow(); } : function () { return dateNow(); };
    var scene = null, broken = false, last = null, G = { n: 0, t0: now(), out: false };
    function guardFn() {
      if (G.out) throw new Error("slk:slow");
      if ((++G.n & 255) === 0 && now() - G.t0 > P.ms) { G.out = true; throw new Error("slk:slow"); }
    }
    W.addEventListener("error", function () { broken = true; });
    function clamp(x, a, b) { a = a === undefined ? 0 : a; b = b === undefined ? 1 : b; return x < a ? a : x > b ? b : x; }
    function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
    function spring(u, response, damping) {
      if (u <= 0) return 0;
      var w = 2 * Math.PI / (response || 0.4), z = damping === undefined ? 0.8 : damping;
      if (z >= 1) return 1 - Math.exp(-w * u) * (1 + w * u);
      var wd = w * Math.sqrt(1 - z * z);
      return 1 - Math.exp(-z * w * u) * (Math.cos(wd * u) + (z * w / wd) * Math.sin(wd * u));
    }
    var SVG = "http://www.w3.org/2000/svg";
    var api = {
      w: 1280, h: 720, lang: P.lang, dir: P.dir, light: !!P.light, palette: P.palette, data: P.data, font: P.font,
      clamp: clamp,
      mix: function (a, b, u) { return a + (b - a) * u; },
      phase: function (t, a, b) { return clamp((t - a) / ((b - a) || 1)); },
      ease: function (x) { x = clamp(x); return 1 - Math.pow(1 - x, 3); },
      easeIn: function (x) { x = clamp(x); return x * x * x; },
      easeInOut: function (x) { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; },
      smooth: function (x) { x = clamp(x); return x * x * (3 - 2 * x); },
      spring: spring,
      settle: function (p, response, damping) {
        if (p >= 1) return 1;
        if (p <= 0) return 0;
        var s = spring(p, response, damping), k = clamp((p - 0.86) / 0.14);
        return s + (1 - s) * k * k * (3 - 2 * k);
      },
      rng: function (seed) {
        var a = hash(String(seed));
        return function () { a = (a + 0x6d2b79f5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      },
      num: function (x) { var s = String(x); return P.digits === "eastern" ? s.replace(/[0-9]/g, function (d) { return String.fromCharCode(0x660 + (+d)); }) : s; },
      esc: function (s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); },
      make: function (tag, attrs) {
        // only drawing elements: never one that loads, navigates, submits, embeds or animates by itself
        if (typeof tag !== "string" || /^(script|style|meta|base|link|a|area|form|iframe|frame|frameset|object|embed|portal|applet|audio|video|source|track|image|foreignobject|animate|animatemotion|animatetransform|set|input|button|textarea|select)$/i.test(tag)) {
          throw new Error("slk:tag");
        }
        var svg = /^(svg|g|path|circle|ellipse|line|polyline|polygon|rect|text|tspan|defs|linearGradient|radialGradient|stop|clipPath|mask|use)$/.test(tag);
        var e = svg ? D.createElementNS(SVG, tag) : D.createElement(tag);
        if (attrs) Object.keys(attrs).forEach(function (k) {
          var v = String(attrs[k]);
          if (/^on/i.test(k) || /^(src|srcset|action|formaction|http-equiv)$/i.test(k)) return;
          if (/^(xlink:)?href$/i.test(k) && v.charAt(0) !== "#") return; // only a link inside the scene (<use href="#a">)
          if (/^style$/i.test(k) && /url\(|animation|transition/i.test(v)) return;
          e.setAttribute(k, v);
        });
        return e;
      }
    };
    function render(t) {
      if (G.out) return { error: "slow" };
      if (!scene) return { error: broken ? "throws" : "no_scene" };
      G.n = 0; G.t0 = now();
      try {
        var r = scene(t, el, api);
        if (typeof r === "string" && r !== last) { el.innerHTML = r; last = r; }
      } catch (x) { return { error: G.out ? "slow" : "throws" }; }
      return { ms: now() - G.t0 };
    }
    // at t = 1 every text is whole (no half-transparent or blurred word) and large enough to read at 1280 × 720
    function rest(boxes) {
      var tw = walker(el, 4), node, half = false, small = false;
      while ((node = nextNode(tw))) {
        if (!/\S/.test(node.nodeValue)) continue;
        var pe = node.parentNode;
        if (!pe || pe.nodeType !== 1 || /^(style|title|desc|script)$/i.test(pe.localName)) continue;
        if (closest(pe, "defs,clipPath,mask,symbol,pattern,marker")) continue;
        var op = 1, x = pe, gone = false, blur = false;
        while (x && x !== D.body) {
          var c = gcs(x);
          if (c.display === "none" || c.visibility === "hidden") { gone = true; break; }
          op *= pf(c.opacity);
          if (/blur\((?!0(px)?\))/.test(c.filter || "")) blur = true;
          x = x.parentElement;
        }
        if (gone || op < 0.02) continue;
        if (op < 0.98 || blur) half = true;
        var px = pf(gcs(pe).fontSize) || 0, r = rectOf(pe);
        if (pe.namespaceURI === SVG && pe.getScreenCTM) { var m = pe.getScreenCTM(); if (m) px *= mathSqrt(m.a * m.a + m.b * m.b); }
        else if (pe.offsetWidth) px *= r.width / pe.offsetWidth;
        if (px > 0 && px < P.minFont - 0.01) small = true;
        if (boxes && r.width > 0 && r.height > 0) boxes.push({ e: pe, r: r, w: node.nodeValue.replace(/\s+/g, " ").trim().slice(0, 24) });
      }
      return half ? "hidden_at_1" : small ? "small_text" : "";
    }
    // a detailed check only (python3 slk.py scene-check): words drawn over other words, words cut by the frame
    function warnings(boxes) {
      var out = [];
      boxes.forEach(function (b) {
        var r = b.r;
        if (r.left < -2 || r.top < -2 || r.right > 1282 || r.bottom > 722) out.push({ code: "cut_off", word: b.w });
      });
      for (var i = 0; i < boxes.length && out.length < 8; i++) {
        for (var j = i + 1; j < boxes.length; j++) {
          var a = boxes[i], b = boxes[j];
          if (a.e === b.e || a.e.contains(b.e) || b.e.contains(a.e)) continue;
          var w = mathMin(a.r.right, b.r.right) - mathMax(a.r.left, b.r.left), h = mathMin(a.r.bottom, b.r.bottom) - mathMax(a.r.top, b.r.top);
          if (w <= 0 || h <= 0) continue;
          var small2 = mathMin(a.r.width * a.r.height, b.r.width * b.r.height);
          if (w * h > 0.2 * small2) { out.push({ code: "overlap", word: a.w + " / " + b.w }); break; }
        }
      }
      return out.slice(0, 8);
    }
    // the checks the app runs before it shows a scene: same t -> same picture, still from t = 1, whole and legible
    // the picture keeps moving by itself (CSS animations or transitions, SVG animation elements): not a function of t
    function selfMoving() {
      if (anims) { try { if (anims().length) return true; } catch (e) { /* no animations api */ } }
      return qsa(el, "animate,animateMotion,animateTransform,set").length > 0;
    }
    function check(detail) {
      var seq = [0, 0.3, 0.8, 0.3, 1, 1.4, 1], snaps = [], ms = 0;
      for (var i = 0; i < seq.length; i++) {
        var r = render(seq[i]);
        if (r.error) return r;
        ms = mathMax(ms, r.ms);
        snaps.push(outer(el));
      }
      if (snaps[1] !== snaps[3]) return { error: "not_same" };
      if (snaps[4] !== snaps[5] || selfMoving()) return { error: "moves_after_1" };
      if (qsa(el, "*").length > P.nodes) return { error: "too_big" };
      var boxes = detail ? [] : null, why = rest(boxes);
      if (why) return { error: why };
      if (ms > P.ms) return { error: "slow" };
      return detail ? { ms: ms, warn: warnings(boxes) } : { ms: ms };
    }
    // registered first, in the capture phase, before the scene's code runs: a scene's own listener comes after it and
    // cannot stop it; every answer carries the frame's key, which the scene never sees
    function onMessage(e) {
      if (e.source !== up) return;
      var d = e.data;
      if (!d || d.slk !== "scene" || typeof d.n !== "number") return;
      var r = d.check === 1 || d.check === 2 ? check(d.check === 2) : typeof d.seek === "number" && isFinite(d.seek) ? render(clamp(d.seek, 0, 2)) : null;
      if (!r) return;
      var m = r.error ? { slk: "scene", n: d.n, k: KEY, error: r.error } : { slk: "scene", n: d.n, k: KEY, ready: true, ms: Math.round(r.ms * 10) / 10 };
      if (r.warn) m.warn = r.warn;
      post(m, "*");
    }
    W.addEventListener("message", onMessage, true);
    W.__slkG0 = guardFn;
    W.__slkDone0 = function (fn) { scene = typeof fn === "function" ? fn : null; };
    W.__slkStart0 = function () {
      try { delete W.__slkG0; delete W.__slkDone0; delete W.__slkStart0; } catch (e) { /* kept: harmless */ }
    };
  }

  function srcdoc(custom, opts) {
    opts = opts || {};
    var c = isObj(custom) ? custom : {}, nonce = /^[A-Za-z0-9]{8,64}$/.test(opts.nonce || "") ? opts.nonce : "slkscene0";
    var lang = /^[a-z]{2,3}$/.test(opts.lang || "") ? opts.lang : "ar", dir = opts.dir === "ltr" ? "ltr" : "rtl";
    var pal = isObj(opts.palette) ? opts.palette : {}, P = {
      lang: lang, dir: dir, digits: opts.digits === "eastern" ? "eastern" : "western", light: !!opts.light,
      palette: { bg: pal.bg || "#faf6ef", ink: pal.ink || "#2b2620", accent: pal.accent || "#0b6e60", muted: pal.muted || "#6b6257", card: pal.card || "#ffffff" },
      data: c.data === undefined ? null : c.data, font: FONT, minFont: LIMITS.minFont, ms: LIMITS.ms, nodes: LIMITS.nodes,
      key: /^[A-Za-z0-9]{8,64}$/.test(opts.key || "") ? opts.key : ""
    };
    var N = " nonce=\"" + nonce + "\"";
    return "<!doctype html><html lang=\"" + attr(lang) + "\" dir=\"" + dir + "\"><head><meta charset=\"utf-8\">" +
      "<meta http-equiv=\"Content-Security-Policy\" content=\"" + attr(csp(nonce)) + "\">" +
      "<style>html,body{margin:0;width:1280px;height:720px;overflow:hidden;background:transparent}*{box-sizing:border-box}" +
      "#slk-scene{position:absolute;inset:0;overflow:hidden;font-family:" + FONT.replace(/"/g, "'") + ";color:" + P.palette.ink + "}\n" +
      safeStyle(c.css || "") + "</style><style>#slk-scene,#slk-scene *,#slk-scene *::before,#slk-scene *::after{animation:none!important;transition:none!important}</style></head><body>" +
      "<div id=\"slk-scene\" dir=\"" + dir + "\" lang=\"" + attr(lang) + "\">" + (typeof c.html === "string" ? c.html : "") + "</div>" +
      "<script" + N + ">(" + boot.toString() + ")(" + safeJson(P) + ");</script>" +
      "<script" + N + ">(function (__slkG, __slkDone) {\"use strict\";\n" + safeScript(guard(c.js || "")) +
      "\n;__slkDone(typeof scene === \"function\" ? scene : null);})(window.__slkG0, window.__slkDone0);</script>" +
      "<script" + N + ">window.__slkStart0();</script></body></html>";
  }

  // a message from a scene's iframe: only these shapes count; codes outside CODES become "throws"; nothing in it is
  // ever shown or run
  // key: the frame's own key (srcdoc opts.key); a message without it (a scene speaking for itself) is ignored
  function reply(d, key) {
    if (!isObj(d) || d.slk !== "scene" || typeof d.n !== "number" || !isFinite(d.n)) return null;
    if (key !== undefined && (typeof key !== "string" || !key || d.k !== key)) return null;
    if (d.ready === true) {
      var ok = { n: d.n, ok: true, ms: typeof d.ms === "number" && isFinite(d.ms) ? Math.max(0, Math.min(100000, d.ms)) : 0 };
      if (Array.isArray(d.warn)) ok.warn = d.warn.filter(function (w) { return isObj(w) && WARNS.indexOf(w.code) >= 0; }).slice(0, 8)
        .map(function (w) { return { code: w.code, word: typeof w.word === "string" ? w.word.slice(0, 60) : "" }; });
      return ok;
    }
    if (typeof d.error === "string") return { n: d.n, ok: false, code: CODES.indexOf(d.error) >= 0 ? d.error : "throws" };
    return null;
  }

  // opts.run === false: the parent has not said yes to this film's scenes on this device (a film another app shared,
  // or one pasted in): scenes with code are kept off (note "ask") and play their slides
  function prepare(o, beats, opts) {
    var on = isObj(o) && o.mode === "creative", notes = {}, run = !(isObj(opts) && opts.run === false);
    var out = (Array.isArray(beats) ? beats : []).map(function (b) {
      if (!isObj(b) || b.effect !== "custom") return b;
      var code = null;
      if (!on) code = "off";
      else if (!isObj(b.custom) || typeof b.custom.js !== "string" || !b.custom.js.trim()) code = "no_code";
      else { var r = scan(b.custom); if (!r.ok) code = r.problems[0].code; else if (!run) code = "ask"; }
      if (!code) return b;
      notes[b.id] = code;
      var c = {};
      Object.keys(b).forEach(function (k) { if (k !== "effect" && k !== "params" && k !== "custom") c[k] = b[k]; });
      return c;
    });
    return { beats: out, notes: notes };
  }

  function estimate(n) {
    n = Math.max(0, Math.floor(+n || 0));
    return n ? Math.round((EST.reference + n * EST.scene) / 100) * 100 : 0;
  }
  // the scenes of a film, as one short fingerprint: the parent's yes on a device is kept for exactly this code
  function fingerprint(beats) {
    var h = 2166136261, s = JSON.stringify((Array.isArray(beats) ? beats : []).filter(function (b) {
      return isObj(b) && b.effect === "custom" && isObj(b.custom) && typeof b.custom.js === "string";
    }).map(function (b) { return [b.id, b.custom.js, b.custom.html || "", b.custom.css || "", b.custom.data === undefined ? null : b.custom.data]; }));
    if (s === "[]") return "";
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return "s" + (h >>> 0).toString(36) + "-" + s.length.toString(36);
  }

  SLK.creative = { LIMITS: LIMITS, EST: EST, CODES: CODES, SANDBOX: SANDBOX, FORBID: FORBID, FORBID_MEMBER: FORBID_MEMBER,
    tokens: tokens, scan: scan, guard: guard, csp: csp, srcdoc: srcdoc, reply: reply, prepare: prepare, estimate: estimate,
    fingerprint: fingerprint, utf8Len: utf8Len, WARNS: WARNS, MOTION: MOTION };
})(typeof globalThis !== "undefined" ? globalThis : this);
