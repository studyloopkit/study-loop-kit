/* Study Loop Kit — the subject's papers: the mock exam, the writing sheet, the one-page subject summary.
 *
 * The data comes from `python3 slk.py exam <subject>`, `slk.py writing <lesson.json>` and
 * `slk.py summary --subject <subject>` (tools/slk_papers.py) as window.SLK_PAPERS_PAGE = {kind, …}; this file lays it
 * out with the paper shell (SLK.paper.layout: fixed A4 pages, the brand mark in the footer only). Pure builders are
 * Node-tested (tests/papers.test.mjs); the DOM part runs only in the static page.
 *
 * SLK.papers.marks(raw, total) -> [marks]   the exercises' marks: proportional to each item's points on the sheet,
 *   in halves, summing exactly to the exam's total (the largest remainders get the last halves)
 * SLK.papers.exam(P, opts) -> built          P = {lang, dir, digits, title, subject, level, minutes, total, code,
 *   exercises: [{lesson: k, item, seed}], lessons: [lesson], words?}: the real exam's format: a header box (subject,
 *   level, «اختبار تجريبي», name, the time limit, the mark /total), «التمرين n» with its marks, each exercise the
 *   component's own paper.render; then the adult's pages: how to give it, the marking scheme and the key
 * SLK.papers.writing(P, opts) -> built       P = {lesson (the writing items: trace_write, quran task write), seed}:
 *   SLK.paper.build with the sheet's own words
 * SLK.papers.subject(P, opts) -> [html]      P = {lessons, subject, lang, dir, digits}: ONE dense page: a colour box per
 *   lesson with its skills (an icon, the key facts as a table, one view of the lesson's summary, the traps)
 * SLK.papers.boot()                          the static page: builds, lays out, Print button; window.__slkPapers =
 *   {ready, pages, problems, scale}
 * Every lesson text is escaped (SLK.kit.show / esc) or comes through the components and SLK.summary, which escape.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  var doc = root.document;

  var WORDS = {
    ar: { mock: "اِخْتِبارٌ تَجْريبِيّ", subject: "المادَّة", level: "المُسْتَوى", name: "الاِسْمُ وَاللَّقَب: ............................",
      time: "المُدَّة: {n} دَقيقَة", mark: "العَلامَة", ex: "التَّمْرين", pts: "{n} ن", key: "سُلَّمُ التَّنْقيطِ وَالحَلّ",
      how: ["يُجيبُ الطِّفْلُ وَحْدَهُ، في {n} دَقيقَة، كَما في القِسْم: لا مُساعَدَةَ وَلا قِراءَةَ لِلْأَسْئِلَة.",
        "صَحِّحوا بِهذا السُّلَّم: العَلامَةُ بِجانِبِ كُلِّ تَمْرين، وَنِصْفُ العَلامَةِ لِجَوابٍ ناقِص.",
        "ثُمَّ أَرْسِلوا صُوَرَ الوَرَقَةِ إِلى مُساعِدِكُم: يَعْرِفُ ما يُراجَعُ قَبْلَ الاِخْتِبار."],
      how_title: "لِلْكَبير", total: "المَجْموع: {n} / {t}", writing: "وَرَقَةُ الكِتابَة", summary: "مُلَخَّصُ المادَّة",
      facts: "أَحْفَظ", trap: "اِنْتِباه", oral: "شَفَهِيًّا" },
    fr: { mock: "Examen blanc", subject: "Matière", level: "Niveau", name: "Nom et prénom : ............................",
      time: "Durée : {n} minutes", mark: "Note", ex: "Exercice", pts: "{n} pt", key: "Barème et corrigé",
      how: ["L’enfant répond seul, en {n} minutes, comme en classe : pas d’aide, pas de lecture des questions.",
        "Corrigez avec ce barème : les points sont à côté de chaque exercice, la moitié pour une réponse incomplète.",
        "Puis envoyez les photos de la feuille à votre assistant : il sait ce qu’il reste à revoir."],
      how_title: "Pour l’adulte", total: "Total : {n} / {t}", writing: "Fiche d’écriture", summary: "Résumé de la matière",
      facts: "À retenir", trap: "Attention", oral: "à l’oral" },
    en: { mock: "Mock exam", subject: "Subject", level: "Level", name: "Name: ............................",
      time: "Time: {n} minutes", mark: "Mark", ex: "Exercise", pts: "{n} pt", key: "Marking scheme and answers",
      how: ["The child answers alone, in {n} minutes, as in class: no help, no reading the questions aloud.",
        "Mark with this scheme: the marks are next to each exercise, half for an incomplete answer.",
        "Then send photos of the sheet to your assistant: it knows what is left to revise."],
      how_title: "For the adult", total: "Total: {n} / {t}", writing: "Writing sheet", summary: "Subject summary",
      facts: "To learn", trap: "Careful", oral: "aloud" }
  };
  function lang2(l) { var s = String(l || "").slice(0, 2).toLowerCase(); return WORDS[s] ? s : "en"; }
  function W(lang, key, vars) {
    var s = WORDS[lang2(lang)][key];
    if (typeof s !== "string") return s;
    Object.keys(vars || {}).forEach(function (k) { s = s.split("{" + k + "}").join(String(vars[k])); });
    return s;
  }
  function K() { return SLK.kit; }

  // ------------------------------------------------------------------ marks

  function marks(raw, total) {
    var sum = raw.reduce(function (a, b) { return a + b; }, 0);
    total = typeof total === "number" && total > 0 ? total : sum;
    if (!raw.length || !sum) return raw.map(function () { return 0; });
    var halves = Math.round(total * 2), exact = raw.map(function (r) { return r / sum * halves; });
    var out = exact.map(function (x) { return Math.max(1, Math.floor(x)); });
    var left = halves - out.reduce(function (a, b) { return a + b; }, 0);
    var order = exact.map(function (x, i) { return { i: i, r: x - Math.floor(x) }; }).sort(function (a, b) { return b.r - a.r || a.i - b.i; });
    for (var k = 0; left > 0 && order.length; k = (k + 1) % order.length, left--) out[order[k].i]++;
    // too many at least-one halves: take back from the biggest
    while (left < 0) {
      var big = out.indexOf(Math.max.apply(null, out));
      if (out[big] <= 1) break;
      out[big]--;
      left++;
    }
    return out.map(function (h) { return h / 2; });
  }

  function num(n, ctx) { return K().digits(String(n), ctx); }

  // ------------------------------------------------------------------ the mock exam

  function exam(P, opts) {
    opts = opts || {};
    var k = K(), lang = P.lang || "ar";
    var base = k.ctx({ lang: lang, dir: P.dir, digits: P.digits });
    var lessons = Array.isArray(P.lessons) ? P.lessons : [];
    var out = { lang: base.lang, dir: base.dir, digits: base.digits, code: P.code || "", sheet: [], adult: [], total: 0, problems: [] };
    var rows = [];
    (P.exercises || []).forEach(function (ex, i) {
      var it = ex && ex.item, comp = it && SLK.components[it.type];
      if (!comp || !comp.paper) { out.problems.push({ item: it && it.id, error: "no component " + (it && it.type) }); return; }
      var L = lessons[ex.lesson] || null, v;
      try { v = k.variant(it, String(ex.seed || P.seed || "exam"), L ? { lesson: L, events: [] } : null); }
      catch (e) { out.problems.push({ item: it.id, error: String(e && e.message || e) }); return; }
      if (v.problem) { out.problems.push({ item: it.id, error: v.problem }); return; }
      var miss = SLK.paper.unprintable(v, { assetUrl: opts.assetUrl, lesson: L || P });
      if (miss) { out.problems.push({ item: it.id, error: miss, missing: true }); return; }
      rows.push({ v: v, raw: SLK.paper.points(v), oral: !!ex.oral });
    });
    var m = marks(rows.map(function (r) { return r.raw; }), P.total);
    out.total = m.reduce(function (a, b) { return a + b; }, 0);
    var keys = [];
    rows.forEach(function (r, i) {
      var n = i + 1, v = r.v, comp = SLK.components[v.type];
      var ctx = k.ctx({ lang: lang, dir: P.dir, digits: P.digits, number: n, points: m[i], assetUrl: opts.assetUrl });
      var body, key;
      try { body = comp.paper.render(v, ctx); key = comp.paper.key(v, ctx); }
      catch (e) { out.problems.push({ item: v.id, error: String(e && e.message || e) }); body = ""; key = "—"; }
      var pts = W(lang, "pts", { n: num(m[i], ctx) });
      var verb = SLK.specs && SLK.specs[v.type] && SLK.specs[v.type].verb ? SLK.specs[v.type].verb[lang2(lang)] || "" : "";
      var head = "<div class=\"p-ih ex-h\"><span class=\"ex-tag\">" + k.esc(W(lang, "ex")) + " " + k.esc(num(n, ctx)) + "</span>" +
        (r.oral ? "<span class=\"ex-oral\">" + k.esc(W(lang, "oral")) + "</span>" : "") +
        "<span class=\"ex-pts\">" + k.esc(pts) + "</span></div>";
      out.sheet.push("<section class=\"p-item ex-item\" data-item=\"" + k.esc(v.id) + "\">" + head + media(v, ctx, opts) +
        "<div class=\"p-body\">" + body + "</div></section>");
      keys.push("<div class=\"k-item ex-k\"><span class=\"ex-tag\">" + k.esc(num(n, ctx)) + "</span><div class=\"k-body\">" +
        "<p class=\"ex-kp\">" + k.esc(pts) + (verb ? " · " + k.esc(verb) : "") + "</p>" + key + "</div></div>");
    });
    var total = k.esc(num(out.total, base));
    out.sheet.unshift("<header class=\"p-head ex-head\"><div class=\"ex-grid\">" +
      "<div class=\"ex-side\"><p>" + k.esc(W(lang, "subject")) + ": <b dir=\"auto\">" + k.show(P.subject || "", base) + "</b></p>" +
      (P.level ? "<p>" + k.esc(W(lang, "level")) + ": <b dir=\"auto\">" + k.show(P.level, base) + "</b></p>" : "") + "</div>" +
      "<div class=\"ex-mid\"><h1>" + k.show(P.title || W(lang, "mock"), base) + "</h1>" +
      (P.minutes ? "<p class=\"ex-time\">" + k.esc(num(W(lang, "time", { n: P.minutes }), base)) + "</p>" : "") + "</div>" +
      "<div class=\"ex-side ex-end\"><p>" + k.esc(W(lang, "name")) + "</p><p class=\"ex-mark\">" + k.esc(W(lang, "mark")) +
      ": <span class=\"ex-box\"></span> / <b>" + total + "</b></p></div></div></header>");
    var how = W(lang, "how").map(function (l) { return "<li>" + k.esc(num(l.split("{n}").join(String(P.minutes || 45)), base)) + "</li>"; }).join("");
    out.adult.push("<section class=\"p-guide\"><h2>" + k.esc(W(lang, "how_title")) + "</h2><ol>" + how + "</ol></section>");
    out.adult.push("<h2 class=\"k-title\">" + k.esc(W(lang, "key")) + " <small>" + k.esc(num(W(lang, "total", { n: out.total, t: out.total }), base)) + "</small></h2>");
    out.adult = out.adult.concat(keys);
    return out;
  }

  function media(v, ctx, opts) {
    if (!v.media || typeof v.media !== "object" || typeof v.media.image !== "string") return "";
    if (k0().ownMedia && k0().ownMedia(v)) return "";
    var url = typeof opts.assetUrl === "function" ? opts.assetUrl(v.media.image) : null, alt = typeof v.media.alt === "string" ? v.media.alt : "";
    if (url && Array.isArray(v.media.crop) && k0().picture) return "<figure class=\"p-media p-media-crop\">" + k0().picture(v.media, url, { maxH: "50mm" }) + "</figure>";
    if (url) return "<figure class=\"p-media\"><img src=\"" + k0().esc(url) + "\" alt=\"" + k0().show(alt, ctx) + "\"></figure>";
    return alt ? "<figure class=\"p-media p-media-alt\"><figcaption><span dir=\"auto\">" + k0().show(alt, ctx) + "</span></figcaption></figure>" : "";
  }
  function k0() { return SLK.kit; }

  // ------------------------------------------------------------------ the writing sheet

  function writing(P, opts) {
    opts = opts || {};
    var L = P.lesson || {}, seed = String(P.seed || "w");
    var variants = (L.items || []).map(function (it) { return K().variant(it, seed, { lesson: L, events: [] }); })
      .filter(function (v) { return !v.problem; });
    var built = SLK.paper.build(L, variants, { code: P.code || ((L.id || "") + " · " + W(L.lang, "writing")), assetUrl: opts.assetUrl });
    return built;
  }

  // ------------------------------------------------------------------ the subject summary

  var ICONS = {
    book: "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\"/><path d=\"M8 7h7M8 11h7\" stroke=\"currentColor\" stroke-width=\"2\"/></svg>",
    pin: "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"9\" r=\"5\" fill=\"currentColor\"/><path d=\"M12 14v8\" stroke=\"currentColor\" stroke-width=\"2\"/></svg>",
    warn: "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M12 3l10 18H2z\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\"/><path d=\"M12 10v5M12 17.5v.5\" stroke=\"currentColor\" stroke-width=\"2\"/></svg>"
  };
  var COLORS = [["#0b6e60", "#e3f1ed"], ["#2f5d9e", "#e5edf8"], ["#9a4d12", "#fbecd9"], ["#7a3f8f", "#f1e6f5"], ["#1f7a3a", "#e4f3e8"], ["#a3324a", "#f9e4e8"]];

  function subject(P, opts) {
    opts = opts || {};
    var k = K(), lang = P.lang || "ar", base = k.ctx({ lang: lang, dir: P.dir, digits: P.digits });
    var boxes = (P.lessons || []).map(function (L, li) {
      var col = COLORS[li % COLORS.length], d;
      try { d = SLK.summary.data(L, { assetUrl: null }); } catch (e) { return ""; }
      var ctx = k.ctx({ lang: L.lang || lang, dir: L.dir || P.dir, digits: L.digits || P.digits });
      var skills = d.skills.map(function (s) {
        var facts = s.facts.slice(0, 4).map(function (f) {
          return "<tr><th dir=\"auto\">" + k.show(f.term, ctx) + "</th><td dir=\"auto\">" + k.show(f.meaning, ctx) + "</td></tr>";
        }).join("");
        var view = "";
        var vs = s.views.filter(function (v) { return v.kind !== "callout"; });
        if (vs.length) {
          try { view = SLK.summary.view(vs[0].src, { lang: ctx.lang, dir: ctx.dir, digits: ctx.digits, screen: false }); } catch (e) { view = ""; }
        }
        var sum = s.summary ? "<p class=\"ss-sum\" dir=\"auto\">" + k.show(s.summary, ctx) + "</p>" : "";
        var trap = s.traps.length ? "<p class=\"ss-trap\"><i class=\"ss-ic\">" + ICONS.warn + "</i><span dir=\"auto\">" + k.show(s.traps[0], ctx) + "</span></p>" : "";
        if (!facts && !view && !sum && !trap) return "";
        return "<div class=\"ss-skill\"><h3><i class=\"ss-ic\">" + ICONS.pin + "</i><span dir=\"auto\">" + k.show(s.name, ctx) + "</span></h3>" + sum +
          (facts ? "<table class=\"ss-facts\">" + facts + "</table>" : "") + (view ? "<div class=\"ss-view\">" + view + "</div>" : "") + trap + "</div>";
      }).join("");
      return "<section class=\"ss-box\" style=\"--c:" + col[0] + ";--cs:" + col[1] + "\"><h2><i class=\"ss-ic\">" + ICONS.book + "</i>" +
        "<span class=\"ss-n\">" + k.esc(num(li + 1, ctx)) + "</span><span dir=\"auto\">" + k.show(L.title || "", ctx) + "</span></h2>" + skills + "</section>";
    }).filter(function (x) { return x; });
    return ["<div class=\"ss-doc\" dir=\"" + k.esc(base.dir) + "\" lang=\"" + k.esc(base.lang) + "\"><header class=\"ss-head\"><p>" +
      k.esc(W(lang, "summary")) + "</p><h1 dir=\"auto\">" + k.show(P.subject || "", base) + "</h1></header><div class=\"ss-grid\">" +
      boxes.join("") + "</div></div>"];
  }

  var CSS = [
    ".ex-head{padding:2.5mm 4mm}",
    ".ex-grid{display:grid;grid-template-columns:1fr 1.3fr 1fr;gap:3mm;align-items:center;font-family:var(--ui);font-size:10pt}",
    ".ex-grid p{margin:.5mm 0}",
    ".ex-mid{text-align:center}.ex-mid h1{margin:0;font-size:16pt;color:#7a1f1f}",
    ".ex-time{font-weight:700}",
    ".ex-end{text-align:end}",
    ".ex-box{display:inline-block;width:12mm;height:7mm;border:.35mm solid #3d362c;border-radius:1.5mm;vertical-align:middle}",
    ".ex-h{gap:3mm}",
    ".ex-tag{display:inline-block;background:#7a1f1f;color:#fff;border-radius:2mm;padding:.5mm 3mm;font-family:var(--ui);font-weight:700;font-size:10.5pt}",
    ".ex-pts{margin-inline-start:auto;font-family:var(--ui);font-weight:700;color:#7a1f1f;font-size:10.5pt}",
    ".ex-oral{font-family:var(--ui);font-size:9pt;border:.3mm solid #7a1f1f;color:#7a1f1f;border-radius:2mm;padding:0 2mm}",
    ".ex-k .ex-tag{font-size:9pt;padding:0 2mm;flex:none}",
    ".ex-kp{margin:0 0 1mm;font-family:var(--ui);font-weight:700;font-size:9pt;color:#7a1f1f}",
    ".k-title small{font-weight:400;font-size:.7em}",
    /* the subject summary: one dense page */
    ".ss-doc{font-size:var(--ss-fs,10pt);line-height:1.35}",
    ".ss-head{text-align:center;margin:0 0 2mm}.ss-head p{margin:0;font-family:var(--ui);font-size:.9em;color:#6b6257}",
    ".ss-head h1{margin:0;font-family:var(--display);font-size:1.9em;color:#7a1f1f}",
    ".ss-grid{column-count:2;column-gap:3mm}",
    ".ss-box{break-inside:avoid;border:.45mm solid var(--c);border-radius:3mm;margin:0 0 3mm;padding:0 0 1.5mm;background:#fff;overflow:hidden}",
    ".ss-box h2{display:flex;align-items:center;gap:1.5mm;margin:0 0 1mm;padding:1mm 2.5mm;background:var(--c);color:#fff;font-size:1.1em;line-height:1.3}",
    ".ss-n{display:inline-flex;align-items:center;justify-content:center;min-width:1.5em;height:1.5em;border-radius:99px;background:#fff;color:var(--c);font-family:var(--ui);font-size:.8em}",
    ".ss-ic{display:inline-flex;width:1.05em;height:1.05em;flex:none;font-style:normal}.ss-ic svg{width:100%;height:100%}",
    ".ss-skill{padding:0 2.5mm;margin:0 0 1mm}",
    ".ss-skill h3{display:flex;align-items:center;gap:1mm;margin:1mm 0 .5mm;font-size:1em;color:var(--c)}",
    ".ss-sum{margin:0 0 .8mm}",
    ".ss-facts{width:100%;border-collapse:collapse;margin:0 0 .8mm;font-size:.95em}",
    ".ss-facts th,.ss-facts td{border:.2mm solid var(--cs);padding:.3mm 1.2mm;vertical-align:top;text-align:start}",
    ".ss-facts th{background:var(--cs);white-space:nowrap;font-weight:700}",
    ".ss-view{font-size:.92em}.ss-view .sm-view{margin:0}",
    ".ss-trap{display:flex;gap:1mm;align-items:flex-start;margin:.5mm 0 0;padding:.5mm 1.5mm;background:#fff4dc;border-radius:1.5mm;color:#7a4b00;font-size:.92em}"
  ].join("\n");

  // ------------------------------------------------------------------ the static page

  function boot() {
    var P = root.SLK_PAPERS_PAGE;
    if (!P || !doc) return;
    SLK.paper.injectCss(doc);
    var st = doc.createElement("style");
    st.textContent = CSS + "\n" + (SLK.summary && SLK.summary.styles ? SLK.summary.styles() : "");
    doc.head.appendChild(st);
    var assets = P.assets && typeof P.assets === "object" ? P.assets : {};
    var assetUrl = function (p) { return Object.prototype.hasOwnProperty.call(assets, p) ? assets[p] : null; };
    var qs = "";
    try { qs = String(root.location && root.location.search || ""); } catch (e) { qs = ""; }
    var pm = /[?&]part=(sheet|key)\b/.exec(qs), part = pm ? pm[1] : null;
    var out = root.__slkPapers = { ready: false, pages: 0, problems: [], scale: 1 };
    var target = doc.getElementById("paper-pages");
    var lang = P.lang === "fr" || P.lang === "en" ? P.lang : "ar";
    var pb = doc.getElementById("btn-paper-print");
    if (pb && SLK.i18n) { pb.textContent = SLK.i18n.t(lang, "print_again"); pb.addEventListener("click", function () { root.print(); }); }
    var hint = doc.getElementById("print-hint");
    if (hint && SLK.i18n) hint.textContent = SLK.i18n.t(lang, "print_hint");
    var built;
    if (P.kind === "subject") {
      built = { lang: lang, dir: P.dir, digits: P.digits, code: P.code || "", sheet: subject(P, { assetUrl: assetUrl }), adult: [], problems: [] };
    } else if (P.kind === "writing") built = writing(P, { assetUrl: assetUrl });
    else built = exam(P, { assetUrl: assetUrl });
    if (part === "sheet") built.adult = [];
    if (part === "key") built.sheet = [];
    var done = function (n) {
      trim(target, built);
      out.ready = true;
      out.pages = target ? target.querySelectorAll(".page").length : n;
      out.problems = built.problems || [];
      var pr = doc.getElementById("paper-problems");
      if (pr && out.problems.length) { pr.hidden = false; pr.textContent = out.problems.map(function (p) { return (p.item || p.skill || "") + ": " + p.error; }).join(" · "); }
    };
    if (!target) return;
    if (P.kind === "subject") return fitOne(target, built).then(done);
    SLK.paper.layout(target, built).then(done);
  }

  // the pages the shell opened for an empty part (the key alone, a sheet with no adult part) are dropped, and the
  // pages are numbered again
  function trim(target, built) {
    if (!target) return 0;
    Array.prototype.forEach.call(target.querySelectorAll(".page"), function (p) {
      if (!p.querySelector(".p-block")) p.parentNode.removeChild(p);
    });
    var nums = target.querySelectorAll(".p-pnum");
    Array.prototype.forEach.call(nums, function (el, i) { el.textContent = SLK.digits.show((i + 1) + " / " + nums.length, built.digits); });
    SLK.paper.fit(target);
    return nums.length;
  }

  // the subject summary on ONE page when it can: the type gets smaller (10pt down to 6.5pt) until the page holds it
  function fitOne(target, built) {
    var sizes = [10, 9.5, 9, 8.5, 8, 7.5, 7, 6.5], i = 0;
    function attempt() {
      var html = built.sheet[0].replace("class=\"ss-doc\"", "class=\"ss-doc\" style=\"--ss-fs:" + sizes[i] + "pt\"");
      var b = { lang: built.lang, dir: built.dir, digits: built.digits, code: built.code, sheet: [html], adult: [], problems: [] };
      return SLK.paper.layout(target, b).then(function (n) {
        var fits = trim(target, b) <= 1 && !b.problems.length;
        if (!fits && i < sizes.length - 1) { i++; return attempt(); }
        built.problems = b.problems;
        if (root.__slkPapers) root.__slkPapers.scale = sizes[i];
        return n;
      });
    }
    return attempt();
  }

  SLK.papers = { marks: marks, exam: exam, writing: writing, subject: subject, boot: boot, words: WORDS, css: CSS };
  if (doc && root.SLK_PAPERS_PAGE) {
    if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", boot);
    else boot();
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
