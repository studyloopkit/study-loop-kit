/* Study Loop Kit — the lesson summary «مُلَخَّصُ الدَّرْس» (Stage 8, pluggable views Stage 11). Pure: no DOM, no
 * storage, no network.
 *
 * Built from the lesson itself, with no new writing: the title, then per skill (lesson order) its name, its book
 * pages, its optional "summary" (1-3 sentences the assistant may write in the lesson file), the book pictures of its
 * items, its fact items (front = the term or question, back = the meaning, example), the VIEWS its other items draw,
 * and its "traps" as a gentle «اِنْتَبِهْ» line.
 *
 * VIEWS ARE PLUG-INS (contract docs/ARCHITECTURE.md §4 "summary view", §8.9). The core names no component: an item
 * shows in the summary when its component ships `summary.js`:
 *   SLK.components.<name>.summary = {
 *     render(item, ctx) -> {html, caption?, size?: "s"|"m"|"l", cls?, speech?: [text], place?: "start"|"end",
 *                           media?: true} | null,
 *     always?: true, max?: n,          // shown outside the skill's budget, up to max (default 3) per skill
 *     spare?: true,                    // takes only a place the skill's other views left (cloze, truefalse, word_order)
 *     top?(d, ctx) -> {html} | null     // with "summary_top": true in component.json: a block under the title
 *   }
 * THE RULE (said once here, in docs/ARCHITECTURE.md §8.9 and on nothing else): per skill, in lesson order, first
 *   every view of an `always` component (up to its `max`: sequence 5, the orders the child learns; display items),
 *   then the views of the other components, one per component, at most 1 for a skill that has fact items and 2 for
 *   one that has none; a `spare` component's view only takes a place the others left (all in lesson order). A
 *   view decides itself when it has nothing to show (null): the moved views keep the rule that
 *   texts with a gap (…, ..., __, {…}) are questions, not facts (ctx.gap). A skill with no fact item and no view
 *   shows what the child practises instead: the teacher's words, else the first 3 instructions of its items. A
 *   skill's "summary" is at most 400 letters (longer: cut at a word, with …).
 * BOOK PICTURES (§8.13): the `media` of the skill's items, each picture once in the whole summary (SLK.kit.samePicture:
 *   the same image with crops overlapping by half or more is one picture), a fact's above its term, at most 3 others
 *   in a strip under the skill's name with their `alt` as caption. An item whose component draws its picture itself
 *   (SLK.kit.ownMedia: a picture diagram with its labels) has that picture first: nothing else draws it before. A view
 *   draws pictures only through ctx.picture (it gives "" for a picture already shown; ctx.shown(media) asks first)
 *   and returns `media: true` when it drew its item's own. A picture with no address (not on this device) is left out
 *   silently.
 * TRAPS: a skill's traps are ONE careful box (the callout component, one line per trap) at the skill's end.
 * SPARE VIEWS: at most one a skill, and none that mostly repeats what the skill already says (its summary, facts,
 *   traps: half of its words or more, compared on light stems): the summary stays short.
 *
 * SLK.summary.data(lesson, {g, assetUrl}) -> {id, version, title, lang, dir, digits, reviewed, skills: [{id, name,
 *   pages, summary, color, facts: [{item, term, meaning, example, media?}], pictures: [{item, media}], views: [{kind,
 *   item, caption, size, speech, place, src}], traps: [text], practise: [text], items: [the skill's items]}], empty,
 *   problems: [{item, error}]}
 *   (kind = the item's component; src = the item, drawn again by blocks with the page's ctx)
 * SLK.summary.blocks(data, {g, screen, assetUrl}) -> [html]  the header, then the lesson-wide blocks (`top`), then
 *   each skill as small blocks (its head with its first part, then each fact, view and line), so the paper shell
 *   packs the A4 pages tightly; every lesson text escaped
 * SLK.summary.html(data, {g, screen, assetUrl}) -> html     the blocks in one <div class="sm-doc"> (a screen view: the
 *   app gives it screen: false and the class sm-web, the PDF's design on one flowing web page)
 * SLK.summary.view(item, {lang, dir, digits, g, screen, assetUrl}) -> html | ""   one item's view as the summary
 *   places it (the components' golden `<case>.summary.html`); "" when its component draws none
 * SLK.summary.ctx(d, opts) -> the ctx a view gets: SLK.kit.ctx + {screen, words(key), more(list, one), arrow,
 *   gap(text), picture(media, opts), shown(media), limits}
 * SLK.summary.speech(data, k, lang) -> text  what the device voice reads for skill k (k = -1: the whole summary),
 *   numbers as words (SLK.voice.spoken when loaded)
 * SLK.summary.words(lang, key, g) -> text     the summary's own few words, in the lesson's language (ar, fr, en)
 * SLK.summary.jobName(lesson) -> "الحَدَثُ وَالمَكانُ وَالزَّمان - مُلَخَّصُ الدَّرْس"   the print job's and the PDF's name
 * SLK.summary.minutes(data) -> the minutes a child needs to read it (60 words a minute, at least 1)
 * SLK.summary.kinds() -> the names of the components that draw a summary view (sorted)
 * blocks/html opts.screen: the rest of long lists behind «المَزيد» (never on paper)
 * SLK.summary.css -> the core's styles; SLK.summary.styles() -> them + every component's summary.css (bundled as
 *   SLK.components.<name>.summaryCss), added once by the page that shows the summary
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};

  var COLORS = 6;
  var MAX_MEMBERS = 3, MAX_PAIRS = 4, MAX_MORE = 9, MAX_STEPS = 20, MAX_PRACTISE = 3, MAX_ALWAYS = 3, SUMMARY_MAX = 400;
  var MAX_PICS = 3;
  var WPM = 60; // a Year-3 child reading to revise: about 60 words a minute (the Home card's minutes)
  var GAP = /…|\.\.\.|_{2,}|[{}]/;
  var SIZES = { s: 1, m: 1, l: 1 };

  var WORDS = {
    ar: { kicker: "مُلَخَّصُ الدَّرْس", pages: "صَفَحاتُ الكِتاب", example: "مِثال", order: "التَّرْتيب", more: "المَزيد",
      unreviewed: "لَمْ يُراجِعْ مُعَلِّمٌ هذا الدَّرْسَ بَعْد: إِنْ رَأَيْتُمْ خَطَأً فَأَخْبِروا مُساعِدَكُم.",
      trap: { m: "اِنْتَبِهْ", f: "اِنْتَبِهي", n: "اِنْتِباه" }, practise: "التَّمْرين",
      empty: "لا شَيْءَ يُلَخَّصُ في هذا الدَّرْسِ بَعْد." },
    fr: { kicker: "Résumé de la leçon", pages: "pages du livre", example: "exemple", order: "Dans l’ordre", more: "La suite",
      unreviewed: "Aucun enseignant n’a encore relu cette leçon : si vous voyez une erreur, dites-le à votre assistant.",
      trap: "Attention", practise: "Exercice", empty: "Cette leçon n’a encore rien à résumer." },
    en: { kicker: "Lesson summary", pages: "book pages", example: "example", order: "In order", more: "More",
      unreviewed: "No teacher has reviewed this lesson yet: if you see a mistake, tell your assistant.",
      trap: "Watch out", practise: "Exercise", empty: "This lesson has nothing to summarise yet." }
  };

  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
  function str(v) { return typeof v === "string" ? v.replace(/^\s+|\s+$/g, "") : ""; }
  function lang2(l) { var s = String(l || "").slice(0, 2).toLowerCase(); return WORDS[s] ? s : "en"; }
  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  function words(lang, key, g) {
    var L = WORDS[lang2(lang)], w = L[key];
    if (isObj(w)) w = w[g === "m" || g === "f" ? g : "n"];
    return typeof w === "string" ? w : key;
  }

  // ------------------------------------------------------------------ HTML helpers (every lesson text escaped)

  function esc(s) {
    if (SLK.kit && SLK.kit.esc) return SLK.kit.esc(s);
    return String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c];
    });
  }
  function show(s, d) {
    var t = String(s === null || s === undefined ? "" : s);
    if (SLK.digits && SLK.digits.show) t = SLK.digits.show(t, d.digits);
    return esc(t);
  }

  // the rest of a list, on screen only, behind "more" (a native <details>: no script, keyboard and reader friendly)
  function moreHtml(list, d, screen, one) {
    if (!screen || !list || !list.length) return "";
    return "<details class=\"sm-fold\"><summary>" + esc(words(d.lang, "more")) + " <bdi dir=\"ltr\">+" + show(String(list.length), d) + "</bdi></summary>" +
      list.map(one).join("") + "</details>";
  }

  // ------------------------------------------------------------------ the views (components' summary.js)

  function plugin(type) {
    var c = SLK.components && typeof type === "string" && own(SLK.components, type) ? SLK.components[type] : null;
    return c && isObj(c.summary) && typeof c.summary.render === "function" ? c.summary : null;
  }

  function kinds() {
    return Object.keys(SLK.components || {}).filter(function (n) { return !!plugin(n); }).sort();
  }

  // the ctx a view gets: SLK.kit.ctx (lang, dir, digits, g, t, assetUrl) and the summary's own helpers
  function viewCtx(d, opts) {
    opts = opts || {};
    var g = opts.g === "m" || opts.g === "f" ? opts.g : null, screen = !!opts.screen;
    var au = typeof opts.assetUrl === "function" ? opts.assetUrl : null;
    var base = SLK.kit && SLK.kit.ctx ? SLK.kit.ctx({ lang: d.lang, dir: d.dir, digits: d.digits, g: g, assetUrl: au, lesson: d }) :
      { lang: d.lang, dir: d.dir, digits: d.digits, g: g, assetUrl: au, t: function (k) { return k; } };
    base.screen = screen;
    base.words = function (key) { return words(d.lang, key, g); };
    base.more = function (list, one) { return moreHtml(list, d, screen, one); };
    base.arrow = d.dir === "rtl" ? "←" : "→";
    base.gap = function (s) { return GAP.test(String(s === null || s === undefined ? "" : s)); };
    // the pictures drawn so far (blocks: each once in the whole summary) and the ones reserved for the item that
    // draws them itself (SLK.kit.ownMedia); base.item = the item being drawn (set by the core)
    var drawn = [], reserved = [], same = SLK.kit && SLK.kit.samePicture ? SLK.kit.samePicture : function (a, b) { return picKey(a) === picKey(b); };
    base.item = null;
    base.shown = function (media) {
      if (!opts.once || !isObj(media)) return false;
      return drawn.some(function (m) { return same(m, media); }) ||
        reserved.some(function (r) { return r.item !== base.item && same(r.media, media); });
    };
    base.picture = function (media, o) {
      var url = isObj(media) && typeof media.image === "string" && au ? au(media.image) : null;
      if (!url || base.shown(media)) return "";
      var h = SLK.kit && SLK.kit.picture ? SLK.kit.picture(media, url, o || { maxH: screen ? "200px" : "42mm" }) : "";
      if (h && opts.once) drawn.push(media);
      return h;
    };
    base._drew = function (media) { if (opts.once && isObj(media)) drawn.push(media); };
    base._reserve = function (media, item) {
      if (opts.once && isObj(media) && !reserved.some(function (r) { return same(r.media, media); })) reserved.push({ media: media, item: item });
    };
    base.limits = { members: MAX_MEMBERS, pairs: MAX_PAIRS, more: MAX_MORE, steps: MAX_STEPS };
    return base;
  }

  function withDefaults(it) {
    var sp = SLK.specs && own(SLK.specs, it.type) ? SLK.specs[it.type] : null;
    if (!sp || !SLK.lesson || typeof SLK.lesson.withDefaults !== "function") return it;
    try { var v = SLK.lesson.withDefaults(it, sp); return isObj(v) ? v : it; } catch (e) { return it; }
  }

  // one item's view, or null; a view that throws is left out and listed in problems
  function render(it, ctx, problems) {
    var p = plugin(it.type);
    if (!p) return null;
    var r;
    ctx.item = it.id;
    try { r = p.render(withDefaults(it), ctx); } catch (e) {
      if (problems) problems.push({ item: it.id, error: String(e && e.message || e) });
      return null;
    }
    return isObj(r) && typeof r.html === "string" && r.html ? r : null;
  }

  function wrap(v, r, d) {
    var size = typeof r.size === "string" && own(SIZES, r.size) ? r.size : "m";
    var cls = typeof r.cls === "string" && /^[a-z][a-z0-9 _-]*$/i.test(r.cls) ? r.cls : "sm-x-" + String(v.kind).replace(/[^a-z0-9_]/g, "");
    var cap = typeof r.caption === "string" && str(r.caption) ? "<p class=\"sm-cap\">" + show(str(r.caption), d) + "</p>" : "";
    return "<div class=\"sm-view " + esc(cls) + (size === "m" ? "" : " sm-sz-" + size) + "\" data-item=\"" + esc(v.item) + "\">" + cap + r.html + "</div>";
  }

  // ------------------------------------------------------------------ data

  function picKey(m) { return String(m.image) + "|" + (Array.isArray(m.crop) ? m.crop.join(",") : ""); }

  // the words of a text, to compare (vowel marks, tatweel, punctuation and case dropped)
  // (a light stem: Arabic "و"/"ال" in front, a tanween alif or ة at the end; a Latin plural s)
  function stem(w) {
    if (/[\u0600-\u06ff]/.test(w)) {
      w = w.replace(/[أإآ]/g, "ا").replace(/ة$/, "ه").replace(/ى$/, "ي");
      if (w.length > 3) w = w.replace(/^[وف]/, "");
      if (w.length > 4) w = w.replace(/^(ال|بال|لل|كال)/, "");
      if (w.length > 3) w = w.replace(/(ا|ه|ات)$/, "");
      return w;
    }
    return w.length > 3 ? w.replace(/(es|s)$/, "") : w;
  }
  function wordsOf(t) {
    return String(t || "").toLowerCase().replace(/[\u064B-\u0652\u0670\u0640]/g, "")
      .replace(/[.,،؛;:!?؟«»"'()\[\]{}…\u2013\u2014\/·*_-]+/g, " ").split(/\s+/).filter(function (w) { return w.length > 1; }).map(stem);
  }
  var REPEAT = 0.5;
  // a spare view that mostly says again what the skill already says (60% of its words or more): left out
  function repeats(r, known) {
    var said = wordsOf((Array.isArray(r.speech) && r.speech.length ? r.speech.join(" ") : String(r.html).replace(/<[^>]*>/g, " ")));
    if (!said.length) return false;
    var have = Object.create(null);
    known.forEach(function (w) { have[w] = true; });
    return said.filter(function (w) { return have[w]; }).length / said.length >= REPEAT;
  }

  function data(lesson, opts) {
    var L = isObj(lesson) ? lesson : {};
    var lang = str(L.lang) || "ar";
    var out = { id: str(L.id), version: str(L.version), title: str(L.title), lang: lang, reviewed: L.reviewed_by_teacher === true,
      dir: L.dir === "ltr" || L.dir === "rtl" ? L.dir : (/^(ar|fa|ur|he)/.test(lang) ? "rtl" : "ltr"),
      digits: L.digits === "eastern" ? "eastern" : "western", skills: [], empty: true, problems: [] };
    var ctx = viewCtx(out, { g: opts && opts.g, assetUrl: opts && opts.assetUrl, screen: false });
    var items = (Array.isArray(L.items) ? L.items : []).filter(function (it) { return isObj(it) && typeof it.type === "string"; });
    var seen = Object.create(null);
    (Array.isArray(L.skills) ? L.skills : []).forEach(function (s) {
      if (!isObj(s) || !str(s.id) || !str(s.name) || seen[s.id]) return;
      seen[s.id] = true;
      var mine = items.filter(function (it) { return it.skill === s.id; });
      var facts = mine.filter(function (it) { return it.type === "fact" && str(it.front) && str(it.back); }).map(function (it) {
        var f = { item: it.id, term: str(it.front), meaning: str(it.back), example: str(it.example) || null };
        // the book's picture of the fact (item.media, contract §8.13), drawn when the page has its address
        if (isObj(it.media) && str(it.media.image)) f.media = it.media;
        return f;
      });
      // the other items' pictures (each once in the skill; blocks keeps each once in the whole summary)
      var pictures = [], pk = Object.create(null);
      mine.forEach(function (it) {
        if (it.type === "fact" || !isObj(it.media) || !str(it.media.image) || pk[picKey(it.media)]) return;
        pk[picKey(it.media)] = true;
        pictures.push({ item: it.id, media: it.media });
      });
      // the views: every view of an `always` component (up to its max), then one per component within the budget
      var views = [], kindsSeen = Object.create(null), max = facts.length ? 1 : 2, others = 0, count = Object.create(null);
      function add(it, r) {
        views.push({ kind: it.type, item: it.id, caption: str(r.caption), size: own(SIZES, r.size) ? r.size : "m",
          speech: (Array.isArray(r.speech) ? r.speech : []).filter(function (x) { return typeof x === "string" && x; }),
          place: r.place === "start" || r.place === "end" ? r.place : null, src: it });
      }
      mine.forEach(function (it) {
        var p = it.type === "fact" ? null : plugin(it.type);
        if (!p || !p.always) return;
        var cap = typeof p.max === "number" && p.max >= 1 ? Math.floor(p.max) : MAX_ALWAYS;
        if ((count[it.type] || 0) >= cap) return;
        var r = render(it, ctx, out.problems);
        if (r) { count[it.type] = (count[it.type] || 0) + 1; add(it, r); }
      });
      // `spare` views (a filled-in text, true sentences, model sentences: useful, but a table or a chain says more)
      // only take a place the other views left (C, Stage 11), and not when they mostly repeat the skill's own words
      var spares = 0; // at most one spare view a skill
      var known = wordsOf([str(s.summary)].concat(facts.map(function (f) { return f.term + " " + f.meaning; }),
        (Array.isArray(s.traps) ? s.traps : []).map(str)).join(" "));
      [false, true].forEach(function (spare) {
        mine.forEach(function (it) {
          var p = it.type === "fact" ? null : plugin(it.type);
          if (!p || p.always || !!p.spare !== spare || others >= max || kindsSeen[it.type] || (spare && spares)) return;
          var r = render(it, ctx, out.problems);
          if (r && spare && repeats(r, known)) return;
          if (r) { kindsSeen[it.type] = true; others++; if (spare) spares++; add(it, r); }
        });
      });
      if (views.length > 1) { // shown in lesson order, whatever pass chose them
        var order = mine.map(function (it) { return it.id; });
        var alw = views.filter(function (v) { return plugin(v.kind) && plugin(v.kind).always; }), rest = views.filter(function (v) { return alw.indexOf(v) < 0; });
        rest.sort(function (a, b) { return order.indexOf(a.item) - order.indexOf(b.item); });
        views = alw.concat(rest);
      }
      var practise = [];
      if (!facts.length && !views.length) {
        if (str(s.teacher_wording)) practise.push(str(s.teacher_wording));
        else mine.forEach(function (it) {
          var p = str(it.prompt);
          if (p && !GAP.test(p) && practise.length < MAX_PRACTISE && practise.indexOf(p) < 0) practise.push(p);
        });
      }
      var pages = typeof s.pages === "number" && isFinite(s.pages) ? String(s.pages) : str(s.pages);
      var sum = str(s.summary);
      if (Array.from(sum).length > SUMMARY_MAX) { // the loader refuses it (maxLength); the summary still never overflows a page
        var cut = Array.from(sum).slice(0, SUMMARY_MAX).join(""), sp = cut.lastIndexOf(" ");
        sum = (sp > SUMMARY_MAX * 0.6 ? cut.slice(0, sp) : cut).replace(/[\s،,.;:]+$/, "") + "…";
      }
      var sk = { id: s.id, name: str(s.name), pages: pages || null, summary: sum || null,
        color: out.skills.length % COLORS, facts: facts, pictures: pictures,
        traps: (Array.isArray(s.traps) ? s.traps : []).map(str).filter(Boolean), views: views, practise: practise, items: mine };
      if (sk.summary || facts.length || views.length || sk.traps.length || practise.length) out.empty = false;
      out.skills.push(sk);
    });
    return out;
  }

  // ------------------------------------------------------------------ HTML

  // A skill is several small blocks (its head with the first part, then each fact, view, line on its own), all with
  // the skill's colour, so the paper shell packs the pages tightly and never leaves a heading alone at a page foot.
  // "8-11, 16-18" -> each range isolated left to right, joined in the page's own way ("، " in Arabic)
  function pagesHtml(pages, d) {
    var parts = String(pages).split(/\s*[,،;]\s*/).filter(Boolean);
    return parts.map(function (x) { return "<bdi dir=\"ltr\">" + show(x, d) + "</bdi>"; }).join(/^ar/.test(d.lang) ? "، " : ", ");
  }

  // the skill's traps: through a component that draws them (a "careful" callout, §8.9) when one is installed, else
  // the «اِنْتَبِهْ» line
  var TRAP_AS = { type: "callout", kind: "careful" };

  function skillParts(s, k, d, g, ctx) {
    var parts = [], start = [], end = [], screen = ctx.screen;
    s.facts.forEach(function (f) {
      ctx.item = f.item;
      var pic = f.media ? ctx.picture(f.media, { maxH: screen ? "200px" : "42mm" }) : "";
      parts.push("<div class=\"sm-fact\" data-item=\"" + esc(f.item) + "\">" + (pic ? "<figure class=\"sm-pic\">" + pic + "</figure>" : "") +
        "<p class=\"sm-term\" dir=\"auto\">" + show(f.term, d) + "</p>" +
        "<p class=\"sm-meaning\" dir=\"auto\">" + show(f.meaning, d) + "</p>" +
        (f.example ? "<p class=\"sm-ex\"><b>" + esc(words(d.lang, "example")) + ":</b> <span dir=\"auto\">" + show(f.example, d) + "</span></p>" : "") +
        "</div>");
    });
    var row = null; // consecutive small views share one block
    s.views.forEach(function (v) {
      var r = v.src ? render(v.src, ctx, null) : null;
      if (!r) return;
      if (r.media === true && v.src && isObj(v.src.media) && typeof v.src.media.image === "string" && !ctx.shown(v.src.media)) ctx._drew(v.src.media);
      var html = wrap(v, r, d), small = r.size === "s"; // this page's own drawing decides (a box whose picture was shown is small)
      var list = v.place === "start" ? start : v.place === "end" ? end : parts;
      if (small && row && row.list === list) { list[row.at] = list[row.at].replace(/<\/div>$/, html + "</div>"); return; }
      if (small) { row = { list: list, at: list.length }; list.push("<div class=\"sm-row\">" + html + "</div>"); return; }
      row = null;
      list.push(html);
    });
    // the book pictures of the skill's other items, each once in the summary, in a strip under the skill's name
    var strip = [];
    s.pictures.forEach(function (p) {
      if (strip.length >= MAX_PICS) return;
      ctx.item = p.item;
      var pic = ctx.picture(p.media, { maxH: screen ? "150px" : "30mm" });
      if (!pic) return;
      var alt = str(p.media.alt);
      strip.push("<figure class=\"sm-fig\" data-item=\"" + esc(p.item) + "\">" + pic + (alt ? "<figcaption dir=\"auto\">" + show(alt, d) + "</figcaption>" : "") + "</figure>");
    });
    if (strip.length) start.unshift("<div class=\"sm-pics\">" + strip.join("") + "</div>");
    parts = start.concat(parts);
    s.practise.forEach(function (p) {
      parts.push("<p class=\"sm-do\"><b>" + esc(words(d.lang, "practise")) + ":</b> <span dir=\"auto\">" + show(p, d) + "</span></p>");
    });
    parts = parts.concat(end);
    // all the skill's traps in ONE careful box, a line each (the callout draws a text's lines as a list)
    var trapView = plugin(TRAP_AS.type), trapBox = trapView && s.traps.length ? render({ id: s.id + "-traps", skill: s.id, type: TRAP_AS.type,
      kind: TRAP_AS.kind, text: s.traps.join("\n"), title: words(d.lang, "trap", g) }, ctx, null) : null;
    if (trapBox) parts.push(wrap({ kind: TRAP_AS.type, item: s.id + "-traps" }, trapBox, d));
    else s.traps.forEach(function (t) {
      parts.push("<p class=\"sm-trap\"><b>" + esc(words(d.lang, "trap", g)) + ":</b> <span dir=\"auto\">" + show(t, d) + "</span></p>");
    });
    var head = "<h2 class=\"sm-name\"><span class=\"sm-n\">" + esc(SLK.digits && SLK.digits.show ? SLK.digits.show(String(k + 1), d.digits) : String(k + 1)) +
      "</span><span class=\"sm-title\" dir=\"auto\">" + show(s.name, d) + "</span></h2>";
    if (s.pages) head += "<p class=\"sm-pages\">" + esc(words(d.lang, "pages")) + " " + pagesHtml(s.pages, d) + "</p>";
    if (s.summary) head += "<p class=\"sm-sum\" dir=\"auto\">" + show(s.summary, d) + "</p>";
    parts[0] = head + (parts[0] || "");
    return parts.map(function (body, i) {
      return "<section class=\"sm-skill sm-c" + s.color + (i === 0 ? " sm-first" : " sm-more") + (i === parts.length - 1 ? " sm-last" : "") +
        "\" data-skill=\"" + esc(s.id) + "\">" + body + "</section>";
    });
  }

  // the lesson-wide blocks under the title: every component with "summary_top": true in component.json and a
  // summary.top(d, ctx) (the lesson map), in name order
  function topBlocks(d, ctx) {
    var out = [];
    kinds().forEach(function (n) {
      var p = plugin(n), sp = SLK.specs && own(SLK.specs, n) ? SLK.specs[n] : null;
      if (!p || typeof p.top !== "function" || !sp || sp.summary_top !== true) return;
      var r;
      try { r = p.top(d, ctx); } catch (e) { if (Array.isArray(d.problems)) d.problems.push({ item: null, error: n + ": " + String(e && e.message || e) }); return; }
      if (isObj(r) && typeof r.html === "string" && r.html) out.push("<section class=\"sm-top sm-top-" + esc(n) + "\">" + r.html + "</section>");
    });
    return out;
  }

  function blocks(d, opts) {
    var g = opts && (opts.g === "m" || opts.g === "f") ? opts.g : null;
    var ctx = viewCtx(d, { g: g, screen: !!(opts && opts.screen), assetUrl: opts && opts.assetUrl, once: true });
    // a picture an item draws itself (a picture diagram with its labels) is kept for it: nothing draws it before
    d.skills.forEach(function (s) {
      (s.views || []).forEach(function (v) {
        if (v.src && SLK.kit && SLK.kit.ownMedia && SLK.kit.ownMedia(v.src)) ctx._reserve(v.src.media, v.item);
      });
    });
    // a lesson no teacher has reviewed says so to the parent (the summary and the PDF repeat its texts as facts)
    var out = ["<header class=\"sm-head\"><p class=\"sm-kicker\">" + esc(words(d.lang, "kicker")) + "</p>" +
      "<h1 dir=\"auto\">" + show(d.title || d.id, d) + "</h1>" +
      (d.reviewed ? "" : "<p class=\"sm-unrev\">" + esc(words(d.lang, "unreviewed")) + "</p>") + "</header>"];
    if (!d.empty) out = out.concat(topBlocks(d, ctx));
    d.skills.forEach(function (s, k) { out = out.concat(skillParts(s, k, d, g, ctx)); });
    if (d.empty) out.push("<p class=\"sm-empty\">" + esc(words(d.lang, "empty")) + "</p>");
    return out;
  }

  function html(d, opts) {
    return "<div class=\"sm-doc\" dir=\"" + esc(d.dir) + "\" lang=\"" + esc(d.lang) + "\">" + blocks(d, opts).join("") + "</div>";
  }

  // one item's view as the summary places it ("" when its component draws none): the components' goldens
  function view(item, opts) {
    opts = opts || {};
    if (!isObj(item) || typeof item.type !== "string") return "";
    var lang = str(opts.lang) || "ar";
    var d = { lang: lang, dir: opts.dir === "ltr" || opts.dir === "rtl" ? opts.dir : (/^(ar|fa|ur|he)/.test(lang) ? "rtl" : "ltr"),
      digits: opts.digits === "eastern" ? "eastern" : "western" };
    var r = render(item, viewCtx(d, opts), null);
    return r ? wrap({ kind: item.type, item: item.id }, r, d) : "";
  }

  // ------------------------------------------------------------------ what the device voice reads

  function speech(d, k, lang) {
    var L = lang || d.lang;
    function say(s) { return SLK.voice && SLK.voice.spoken ? SLK.voice.spoken(s, L) : String(s); }
    function one(s) {
      var lines = [s.name];
      if (s.summary) lines.push(s.summary);
      s.facts.forEach(function (f) {
        lines.push(f.term, f.meaning);
        if (f.example) lines.push(words(L, "example") + ": " + f.example);
      });
      s.views.forEach(function (v) {
        if (v.caption) lines.push(v.caption);
        (v.speech || []).forEach(function (x) { lines.push(x); });
      });
      s.practise.forEach(function (p) { lines.push(p); });
      s.traps.forEach(function (t) { lines.push(words(L, "trap") + ": " + t); });
      return lines;
    }
    var lines = [];
    if (k >= 0) lines = d.skills[k] ? one(d.skills[k]) : [];
    else { lines = [d.title]; d.skills.forEach(function (s) { lines = lines.concat(one(s)); }); }
    return lines.filter(Boolean).map(function (s) { return say(s).replace(/\s+/g, " ").trim(); }).filter(Boolean).join("\n");
  }

  // the print job's and the saved PDF's name: the lesson's own title and the word "summary" in its language, so a
  // parent finds it later («الحَدَثُ وَالمَكانُ وَالزَّمان - مُلَخَّصُ الدَّرْس»); characters a file name cannot hold
  // are dropped; the id when there is no title
  function jobName(lesson) {
    var L = isObj(lesson) ? lesson : {}, id = typeof L.id === "string" ? L.id : "";
    var title = typeof L.title === "string" ? L.title : "";
    var clean = function (x) { return String(x).replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069\/\\:*?"<>|]+/g, " ").replace(/\s+/g, " ").replace(/^[\s.]+|[\s.]+$/g, ""); };
    var cps = Array.from(clean(title)), base = cps.slice(0, 60).join("");
    if (cps.length > 60 && base.lastIndexOf(" ") > 30) base = base.slice(0, base.lastIndexOf(" ")); // a whole word
    base = base.replace(/[\s\u2014\u2013-]+$/, "").trim();
    if (!base) base = id.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "lesson";
    return base + " - " + words(L.lang || "ar", "kicker");
  }

  // the minutes a child needs to read the summary (WPM words a minute, at least 1): the Home card says it
  function minutes(d) {
    var text = speech(d, -1, d.lang).replace(/[0-9]+/g, "x");
    return Math.max(1, Math.round(text.split(/\s+/).filter(Boolean).length / WPM));
  }

  // ------------------------------------------------------------------ styles (colours belong to the theme, never the lesson)

  var CSS = [
    ".sm-doc{--c:#0b6e60;--cs:#e3f3ef}",
    ".sm-c0{--c:#0b6e60;--cs:#e3f3ef}.sm-c1{--c:#3446a0;--cs:#e8ebf8}.sm-c2{--c:#8a3478;--cs:#f6e8f2}",
    ".sm-c3{--c:#9a5300;--cs:#fbefdf}.sm-c4{--c:#2e6b2a;--cs:#e7f3e3}.sm-c5{--c:#a8361a;--cs:#fbe9e3}",
    ".sm-head{border-bottom:.6mm solid #2b2620;margin:0 0 4mm;padding-bottom:2mm}",
    ".sm-kicker{margin:0;font-family:var(--ui,sans-serif);font-size:.72em;font-weight:700;letter-spacing:.02em;color:#6b6257}",
    ".sm-head h1{font-family:var(--display,sans-serif);font-size:1.45em;line-height:1.3;margin:.5mm 0 0}",
    ".sm-skill{display:flow-root;border-inline-start:1.6mm solid var(--c);padding:0 3.5mm .8mm;margin:0}",
    ".sm-skill.sm-first{padding-top:.5mm}.sm-skill.sm-last{margin-bottom:3.5mm;padding-bottom:1mm}",
    ".sm-name{display:flex;align-items:center;gap:2.5mm;margin:0;padding:1mm 0 .5mm;font-family:var(--display,sans-serif);font-size:1.05em;line-height:1.35;color:var(--c)}",
    ".sm-n{display:inline-flex;align-items:center;justify-content:center;flex:none;min-width:1.55em;height:1.55em;border-radius:50%;background:var(--c);color:#fff;font-family:var(--ui,sans-serif);font-size:.8em}",
    ".sm-pages{margin:0 0 1mm;font-family:var(--ui,sans-serif);font-size:.66em;color:#6b6257}",
    ".sm-sum{margin:0 0 1.5mm;padding:1mm 3mm;background:var(--cs);border-radius:2mm;font-weight:700}",
    ".sm-fact{margin:0;padding:0 0 1mm;border-bottom:.2mm dotted #cfc6b8}",
    ".sm-pic{margin:1mm 0 1.5mm;padding:0}.sm-pic .slk-pic{border-radius:1.5mm;box-shadow:0 0 0 .3mm #d8cfc0}",
    ".sm-more .sm-fact{padding-top:.8mm}",
    ".sm-term{margin:0;font-weight:700;color:var(--c)}",
    ".sm-meaning{margin:0}",
    ".sm-ex{margin:0;font-size:.88em;color:#3d362c}.sm-ex b,.sm-do b{font-family:var(--ui,sans-serif);font-size:.8em;color:#6b6257}",
    ".sm-view{margin:0;padding:1mm 0 .5mm}",
    ".sm-cap{margin:0 0 .8mm;font-size:.85em;color:#3d362c}",
    ".sm-arrow{color:#8a8174;font-family:var(--ui,sans-serif)}",
    /* the book pictures of a skill (a strip under its name), small views side by side, wide views, the top blocks */
    ".sm-pics{display:flex;flex-wrap:wrap;gap:2mm 3mm;align-items:flex-start;margin:.5mm 0 1.5mm}",
    ".sm-fig{margin:0;flex:0 0 31%;min-width:0;text-align:center}.sm-fig .slk-pic{border-radius:1.5mm;box-shadow:0 0 0 .3mm #d8cfc0}",
    ".sm-fig figcaption{margin:.6mm 0 0;font-family:var(--ui,sans-serif);font-size:.66em;line-height:1.3;color:#5b5248}",
    ".sm-row{display:flex;flex-wrap:wrap;gap:0 4mm}.sm-row>.sm-view{flex:1 1 40%;min-width:0}",
    ".sm-sz-l{padding:1.5mm 0 1mm}",
    ".sm-top{margin:0 0 3.5mm}",
    ".sm-screen .sm-pics{gap:10px 12px;margin:4px 0 10px}.sm-screen .sm-fig{flex-basis:46%}",
    ".sm-screen .sm-row{gap:0 16px}.sm-screen .sm-row>.sm-view{flex-basis:260px}",
    ".sm-do{margin:0;padding:.8mm 0}",
    ".sm-trap{margin:.8mm 0 0;padding:.6mm 2.5mm;border:.3mm dashed #b7791f;border-radius:2mm;background:#fff8e8;font-size:.9em}",
    ".sm-trap b{color:#8a5a12;font-family:var(--ui,sans-serif);font-size:.85em}",
    ".sm-empty{color:#6b6257}",
    ".sm-unrev{margin:1.5mm 0 0;padding:.8mm 2.5mm;border-radius:2mm;background:#f4efe6;color:#5b5248;font-family:var(--ui,sans-serif);font-size:.66em}",
    ".sm-fold{margin:4px 0 0}.sm-fold summary{cursor:pointer;color:var(--c);font-family:var(--ui,sans-serif);font-size:.85em;font-weight:700;min-height:44px;display:flex;align-items:center;gap:.35em}",
    "@media print{.sm-fold{display:none}}",
    /* on paper (the A4 pages of SLK.paper.layout): a little smaller than a sheet so the summary takes 1-2 pages */
    ".paper-pages[data-summary] .page-flow,.paper-pages .page-summary .page-flow{font-size:11.5pt;line-height:1.42}",
    ".paper-pages[data-summary][lang^=\"ar\"] .page-flow,.paper-pages[lang^=\"ar\"] .page-summary .page-flow{font-size:13pt;line-height:1.5}",
    /* the paper shell's second try (.p-tight, kept only when it saves a page: no page holding a lone tail) */
    ".paper-pages[data-summary] .p-tight .page-flow,.paper-pages .page-summary.p-tight .page-flow{font-size:10.6pt;line-height:1.3}",
    ".paper-pages[data-summary][lang^=\"ar\"] .p-tight .page-flow,.paper-pages[lang^=\"ar\"] .page-summary.p-tight .page-flow{font-size:12pt;line-height:1.36}",
    ".p-tight .sm-head{margin-bottom:2.5mm}.p-tight .sm-top{margin-bottom:2.5mm}.p-tight .sm-skill.sm-last{margin-bottom:2.5mm}",
    /* on screen: large type, readable at 360 px */
    ".sm-screen{font-size:20px;line-height:1.6;color:#2b2620}",
    ".sm-screen[lang^=\"ar\"]{font-family:var(--book,serif);font-size:23px}",
    ".sm-screen .sm-skill{padding:0 14px 6px;border-inline-start-width:6px;background:#fff}",
    ".sm-screen .sm-skill.sm-first{padding-top:4px;border-start-start-radius:6px;border-start-end-radius:6px}",
    ".sm-screen .sm-skill.sm-last{margin-bottom:18px;padding-bottom:12px;border-end-start-radius:6px;border-end-end-radius:6px}",
    ".sm-screen .sm-head{border-bottom-width:3px;margin-bottom:16px;padding-bottom:8px}",
    ".sm-screen .sm-name{padding:8px 0 4px;gap:10px}",
    ".sm-screen .sm-pages{margin-bottom:8px}",
    ".sm-screen .sm-fact{padding:6px 0 8px}",
    ".sm-screen .sm-view{padding:8px 0 4px}",
    ".sm-screen .sm-sum,.sm-screen .sm-trap{padding:6px 12px;border-radius:10px;margin-bottom:8px}",
    ".sm-screen .sm-trap{border-width:2px;margin-top:8px}",
    ".sm-screen .sm-view{overflow-wrap:anywhere}",
    /* the web page (the app's summary screen, the summary file opened on a phone): the PAPER's own HTML (screen:
       false: every list whole, the same boxes, map and colours as the PDF) on one white sheet that flows with the
       window, no A4 pages; a little larger type than on paper */
    ".sm-web{font-size:18px;line-height:1.5;color:#1d1a16;background:#fff;padding:26px 30px 22px;border-radius:8px;box-shadow:0 1px 2px rgba(43,38,32,.10),0 8px 28px rgba(43,38,32,.08)}",
    ".sm-web[lang^=\"ar\"]{font-family:var(--book,serif);font-size:20px;line-height:1.55}",
    ".sm-web .sm-skill.sm-last{margin-bottom:6mm}",
    ".sm-web .sm-view{overflow-wrap:anywhere}",
    "@media (max-width:560px){.sm-web{padding:16px 14px 14px;border-radius:0;box-shadow:none}.sm-web .sm-skill{padding-inline:3mm}.sm-web .sm-fig{flex-basis:46%}}"
  ].join("\n");

  // the core's styles + every component's summary.css (bundled as SLK.components.<name>.summaryCss), in name order
  function styles() {
    var out = [CSS];
    Object.keys(SLK.components || {}).sort().forEach(function (n) {
      var c = SLK.components[n];
      if (c && typeof c.summaryCss === "string" && c.summaryCss) out.push("/* " + n + " summary */\n" + c.summaryCss);
    });
    return out.join("\n");
  }

  SLK.summary = { data: data, blocks: blocks, html: html, view: view, ctx: viewCtx, kinds: kinds, speech: speech, words: words,
    jobName: jobName, minutes: minutes, css: CSS, styles: styles,
    rule: { members: MAX_MEMBERS, pairs: MAX_PAIRS, more: MAX_MORE, steps: MAX_STEPS, always: MAX_ALWAYS, pictures: MAX_PICS,
      practise: MAX_PRACTISE, summary: SUMMARY_MAX, wpm: WPM } };
})(typeof globalThis !== "undefined" ? globalThis : this);
