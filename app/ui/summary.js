/* Study Loop Kit — the lesson summary on screen and the printable document "Download as PDF" (Stage 8).
 *
 * The data and the HTML come from SLK.summary (app/core/summary.js, pure). This file is the DOM part, in two places:
 *
 * In the app (hooks of app/ui/screens.js, nothing else names this file):
 *   - Lessons: each lesson's row gets «المُلَخَّص» (opens the summary on screen: the PDF's own design, the paper's
 *     HTML with every list whole, as one web page that flows with the window (.sm-web, no A4 pages), readable at
 *     360 px, a small Listen button at the end of each skill's name that the device voice reads,
 *     SLK.play.deviceVoice, the play shell's own Listen) and
 *     «المُلَخَّصُ + وَرَقَة (PDF)» (Summary + sheet, the Download as PDF), next to «وَرَقَةُ تَدْريب» (the sheet alone).
 *   - Home: a quiet card "Read the summary first" before the first session of a lesson never played (one tap opens
 *     it; "Later" hides it; never blocks Start). A lesson whose summary was opened, or hidden, is not offered again
 *     (localStorage "slk-summary-seen": lesson ids only, a per-device convenience, never in a backup). With the
 *     loop (app/ui/loop.js, Stage 9) this card yields: the loop's new-lesson card offers the summary instead.
 *   - Download as PDF = one printable document: the summary's A4 pages, then a practice sheet (the paper shell's
 *     review recipe, a fresh seed: SLK.app.openSheet(lesson, "review", {seed, before, job})), then its answer key
 *     on its own page. The print goes through SLK.native.print(jobName): window.print() in a browser (the paper
 *     view's hint tells the parent to choose «حفظ بصيغة PDF»), Android's print screen in the app (Save as PDF).
 *
 * In the static page of `python3 slk.py summary <lesson.json>` (window.SLK_SUMMARY_PAGE = {lesson, seed, now,
 *   assets}): the same document laid out at opening, with a Print button; no install, no headless browser.
 *   window.__slkSummary = {ready, pages, summaryPages, problems} once laid out (for checks).
 *
 * SLK.summaryUi = {open(lessonId), pdf(lessonId), prepend(el, lesson, built, opts) -> Promise<pages>, css,
 *   seen(), markSeen(id), homeCard(api), lessonButton(lesson), pdfButton(lesson), words, brandFoot() -> the small
 *   link to the kit's site under the screen view (SLK.kit.brand; null when app/config.js has no "pages")}
 * Every lesson text reaches the page through SLK.summary (escaped) or textContent.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  var doc = root.document;
  var SEEN = "slk-summary-seen";

  var WORDS = {
    ar: { summary: "المُلَخَّص", pdf: "المُلَخَّصُ + وَرَقَة (PDF)", back: "رُجوع", listen: "اِسْتِماع", stop: "إيقاف",
      first_title: "اِقْرَؤوا المُلَخَّصَ أَوَّلًا", first_line: "قَبْلَ أَوَّلِ حِصَّةٍ في «{title}»: {min} مَعَ المُلَخَّص.",
      later: "لاحِقًا", preparing: "تَحْضيرُ المِلَفّ…" },
    fr: { summary: "Résumé", pdf: "Résumé + fiche (PDF)", back: "Retour", listen: "Écouter", stop: "Arrêter",
      first_title: "Lire le résumé d’abord", first_line: "Avant la première séance de « {title} » : {min} avec le résumé.",
      later: "Plus tard", preparing: "Préparation du fichier…" },
    en: { summary: "Summary", pdf: "Summary + sheet (PDF)", back: "Back", listen: "Listen", stop: "Stop",
      first_title: "Read the summary first", first_line: "Before the first session of “{title}”: {min} with the summary.",
      later: "Later", preparing: "Preparing the file…" }
  };
  function appLang() {
    try { var l = SLK.app && SLK.app.lang ? SLK.app.lang() : "ar"; return WORDS[l] ? l : "ar"; } catch (e) { return "ar"; }
  }
  // "دَقيقَتان", "3 دَقائِق", "2 minutes": the reading time SLK.summary.minutes measured, in words a parent says
  function minutesText(n, lang) {
    lang = lang || appLang();
    if (lang === "ar") return n === 1 ? "دَقيقَةٌ واحِدَة" : n === 2 ? "دَقيقَتان" : n <= 10 ? n + " دَقائِق" : n + " دَقيقَة";
    if (lang === "fr") return n === 1 ? "une minute" : n + " minutes";
    return n === 1 ? "one minute" : n + " minutes";
  }
  function appG() { try { return SLK.app && SLK.app.g ? SLK.app.g() : null; } catch (e) { return null; } }
  function T(key, vars, lang) {
    var L = WORDS[lang || appLang()] || WORDS.ar, s = L[key] !== undefined ? L[key] : WORDS.en[key] || key;
    Object.keys(vars || {}).forEach(function (v) { s = s.split("{" + v + "}").join(String(vars[v])); });
    return s;
  }

  function lsGet(k) { try { return root.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { root.localStorage.setItem(k, v); } catch (e) { /* only a convenience */ } }
  function seen() {
    try { var v = JSON.parse(lsGet(SEEN) || "[]"); return Array.isArray(v) ? v.filter(function (x) { return typeof x === "string"; }) : []; } catch (e) { return []; }
  }
  function markSeen(id) {
    if (typeof id !== "string" || !id) return;
    var list = seen().filter(function (x) { return x !== id; });
    list.push(id);
    lsSet(SEEN, JSON.stringify(list.slice(-200)));
  }

  // ------------------------------------------------------------------ styles

  var UI_CSS = [
    ".smu-over{position:fixed;inset:0;z-index:60;overflow:auto;background:var(--bg,#faf6ef);-webkit-overflow-scrolling:touch}",
    ".smu-bar{position:sticky;top:0;z-index:1;display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:8px 16px;background:var(--bg,#faf6ef);border-bottom:1px solid var(--line,#ddd3c3)}",
    ".smu-bar strong{flex:1 1 auto;font-size:1.05em}",
    ".smu-body{max-width:880px;margin:0 auto;padding:18px 16px 48px}",
    "@media (max-width:560px){.smu-body{padding:0 0 40px}}",
    /* Listen: a small round button at the end of the skill's name (the name row is a flex row) */
    ".smu-l{display:contents}",
    ".smu-listen{margin-inline-start:auto;flex:none;min-width:44px;min-height:44px;padding:0 10px;border-radius:22px;font-size:18px;line-height:1}",
    ".smu-listen[aria-pressed=true]{border-color:var(--accent,#0b6e60);background:var(--accent-soft,#dff1ec)}",
    ".smu-ask{margin:0 0 6px;font-family:var(--ui,sans-serif);font-size:15px;color:var(--muted,#6b6257)}",
    ".smu-page{background:#8f8a82;margin:0;min-height:100vh}",
    ".smu-page .paper-bar .btn{min-height:44px}",
    ".smu-phone{display:none}",
    "@media screen and (max-width:700px){.smu-page .smu-phone{display:block;max-width:880px;margin:0 auto;padding:0 0 40px;background:var(--bg,#faf6ef)}" +
      ".smu-page #paper-pages{display:none}.smu-page{background:var(--bg,#faf6ef)}}",
    "@media print{.smu-phone{display:none!important}}",
    /* the kit's site under the summary on screen (SLK.kit.brand: none when app/config.js has no "pages") */
    ".sm-brand{margin:22px 0 0;text-align:center;font-family:var(--ui,system-ui,sans-serif);font-size:13px;line-height:1.4}",
    ".sm-brand a{color:var(--muted,#6b6257);text-decoration:none;letter-spacing:.03em;padding:12px 8px;display:inline-block}",
    ".sm-brand a:hover,.sm-brand a:focus-visible{text-decoration:underline}"
  ].join("\n");

  function injectCss(d) {
    d = d || doc;
    if (!d || d.getElementById("slk-summary-css")) return;
    var st = d.createElement("style");
    st.id = "slk-summary-css";
    // the core's styles and every component's summary.css (the views are plug-ins, contract §4)
    st.textContent = (SLK.summary ? (typeof SLK.summary.styles === "function" ? SLK.summary.styles() : SLK.summary.css) : "") + "\n" + UI_CSS;
    d.head.appendChild(st);
  }

  function el(tag, cls, text) {
    var n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    if (tag === "button") n.type = "button";
    return n;
  }

  // a small link to the kit's site under the summary's screen view (SLK.kit.brand / brandUrl), or null with no site
  function brandFoot() {
    var host = SLK.kit && SLK.kit.brand ? SLK.kit.brand() : "";
    if (!host) return null;
    var p = el("p", "sm-brand"), a = el("a", null, host);
    a.href = SLK.kit.brandUrl();
    a.target = "_blank";
    a.rel = "noopener";
    a.setAttribute("dir", "ltr");
    p.appendChild(a);
    return p;
  }

  // ------------------------------------------------------------------ the summary's A4 pages in front of a laid-out sheet

  // el: the paper shell's pages (SLK.paper.layout already ran on it); the summary is laid out by the same shell in a
  // box next to it (so nothing is cut: a tall skill is split between its parts, the rest is listed in problems), then
  // its pages move to the front, the empty ones dropped, and every footer is numbered again "n / m".
  function prepend(target, lesson, built, opts) {
    opts = opts || {};
    var d = SLK.summary.data(lesson, { g: opts.g || null, assetUrl: opts.assetUrl || null });
    var blocks = SLK.summary.blocks(d, { g: opts.g || null, assetUrl: opts.assetUrl || null });
    var holder = target.ownerDocument.createElement("div");
    holder.setAttribute("data-summary", "1");
    target.parentNode.insertBefore(holder, target);
    var sb = { lang: d.lang, dir: d.dir, digits: d.digits, code: built && built.code ? built.code : d.id, sheet: blocks, adult: [], problems: [] };
    return SLK.paper.layout(holder, sb).then(function () {
      var src = holder.querySelector(".paper-sheet"), dst = target.querySelector(".paper-sheet");
      var first = dst ? dst.firstChild : null, moved = 0;
      Array.prototype.slice.call(src ? src.querySelectorAll(".page") : []).forEach(function (page) {
        var flow = page.querySelector(".page-flow");
        if (!flow || !flow.children.length) return;
        page.classList.add("page-summary");
        // the summary's footer: its name and the lesson's title (the sheet's code and seed belong to the sheet pages)
        var code = page.querySelector(".p-code");
        if (code) code.textContent = SLK.summary.words(d.lang, "kicker") + (d.title ? " · " + SLK.digits.show(d.title, d.digits) : "");
        if (dst) { dst.insertBefore(page, first); moved++; }
      });
      if (holder.parentNode) holder.parentNode.removeChild(holder);
      var nums = target.querySelectorAll(".p-pnum");
      Array.prototype.forEach.call(nums, function (n, i) { n.textContent = SLK.digits.show((i + 1) + " / " + nums.length, d.digits); });
      if (built && Array.isArray(built.problems)) sb.problems.forEach(function (p) { built.problems.push({ item: p.item, skill: p.skill || null, error: p.error, summary: true }); });
      SLK.paper.fit(target);
      return { pages: nums.length, summaryPages: moved };
    });
  }

  // a fresh seed for each download: the same lesson gives a new practice sheet every time
  function freshSeed() {
    var s = "";
    try {
      var c = root.crypto, a = new Uint8Array(4);
      if (c && c.getRandomValues) { c.getRandomValues(a); for (var i = 0; i < 4; i++) s += (a[i] % 36).toString(36); }
    } catch (e) { s = ""; }
    if (!s) s = SLK.kit.seed();
    return "pdf-" + s;
  }

  // ------------------------------------------------------------------ in the app

  var current = null;

  function close(back) {
    if (!current) return;
    var c = current;
    current = null;
    stopVoice();
    doc.removeEventListener("keydown", c.onKey);
    root.removeEventListener("popstate", c.onBack);
    if (c.over.parentNode) c.over.parentNode.removeChild(c.over);
    if (back !== true && c.from && SLK.app && typeof SLK.app.go === "function") try { SLK.app.go(c.from); } catch (e) { /* ignore */ }
  }

  function stopVoice() {
    try { if (SLK.play && SLK.play.deviceVoice) SLK.play.deviceVoice.stop(); } catch (e) { /* ignore */ }
    if (current) Array.prototype.forEach.call(current.over.querySelectorAll(".smu-listen"), function (b) { b.setAttribute("aria-pressed", "false"); });
  }

  // the device voice reads a skill (the play shell's Listen: SLK.play.deviceVoice), else "Ask a grown-up to read it"
  function listenButton(d, k, lang) {
    var wrap = el("div", "smu-l");
    var b = el("button", "btn btn-small smu-listen", "🔊");
    b.setAttribute("aria-label", T("listen", null, lang));
    b.title = T("listen", null, lang);
    b.setAttribute("aria-pressed", "false");
    var ask = el("p", "smu-ask");
    ask.hidden = true;
    var dv = SLK.play && SLK.play.deviceVoice, ctx = { lang: d.lang };
    b.addEventListener("click", function () {
      var on = b.getAttribute("aria-pressed") === "true";
      stopVoice();
      if (on) return;
      var ok = false;
      try { ok = !!(dv && dv.available(null, ctx)); } catch (e) { ok = false; }
      if (!ok) {
        ask.textContent = SLK.i18n ? SLK.i18n.t(lang, "ask_adult", null, appG()) : "";
        ask.hidden = !ask.hidden;
        return;
      }
      var node = el("div");
      node.textContent = SLK.summary.speech(d, k, d.lang);
      try { dv.speak({ type: "summary" }, ctx, node); b.setAttribute("aria-pressed", "true"); } catch (e) { ask.hidden = false; }
    });
    wrap.appendChild(b);
    wrap.appendChild(ask);
    return wrap;
  }

  function open(lessonId, o) {
    o = o || {};
    var st = SLK.app && SLK.app.store ? SLK.app.store() : null, L = st ? st.lessons.get(lessonId) : null;
    if (!L || !doc) return false;
    close(true);
    injectCss();
    markSeen(lessonId);
    // the book pictures (items' media, contract §8.13) through the app's own addresses for this lesson
    var au = SLK.app && typeof SLK.app.assetUrlFor === "function" ? SLK.app.assetUrlFor(L) : null;
    var lang = appLang(), d = SLK.summary.data(L, { g: appG(), assetUrl: au });
    var over = el("div", "smu-over");
    over.setAttribute("dir", lang === "ar" ? "rtl" : "ltr");
    over.setAttribute("role", "dialog");
    over.setAttribute("aria-modal", "true");
    over.setAttribute("aria-label", T("summary"));
    var bar = el("div", "smu-bar");
    var back = el("button", "btn btn-small smu-back", "✕ " + T("back"));
    back.addEventListener("click", function () { close(); });
    bar.appendChild(back);
    bar.appendChild(el("strong", null, T("summary")));
    var pdfB = el("button", "btn btn-small btn-primary smu-pdf", T("pdf"));
    pdfB.addEventListener("click", function () { close(true); pdf(lessonId); });
    bar.appendChild(pdfB);
    over.appendChild(bar);
    var body = el("div", "smu-body");
    // the PDF's design as a web page: the paper's HTML (screen: false, every list whole) on one flowing sheet (sm-web)
    body.innerHTML = SLK.summary.html(d, { g: appG(), screen: false, assetUrl: au }); // built from escaped text only (SLK.summary)
    var docEl = body.firstChild;
    docEl.classList.add("sm-web");
    Array.prototype.forEach.call(docEl.querySelectorAll(".sm-skill.sm-first"), function (sec, k) {
      var h2 = sec.querySelector(".sm-name"), lb = listenButton(d, k, lang), ask = lb.querySelector(".smu-ask");
      if (h2) { h2.appendChild(lb.querySelector(".smu-listen")); sec.insertBefore(ask, h2.nextSibling); } else sec.insertBefore(lb, sec.firstChild);
    });
    var bf = brandFoot();
    if (bf) docEl.appendChild(bf);
    over.appendChild(body);
    var c = { over: over, from: o.from || null,
      onKey: function (e) { if (e.key === "Escape") close(); },
      onBack: function () { close(true); } };
    doc.addEventListener("keydown", c.onKey);
    root.addEventListener("popstate", c.onBack);
    doc.body.appendChild(over);
    current = c;
    try { back.focus(); } catch (e) { /* ignore */ }
    return true;
  }

  function pdf(lessonId) {
    var st = SLK.app && SLK.app.store ? SLK.app.store() : null, L = st ? st.lessons.get(lessonId) : null;
    if (!L || !SLK.app.openSheet) return null;
    injectCss();
    if (SLK.app.toast) SLK.app.toast(T("preparing"));
    var g = appG();
    return SLK.app.openSheet(lessonId, "review", { seed: freshSeed(), job: SLK.summary.jobName(L),
      before: function (target, built, lesson) {
        var au = SLK.app && typeof SLK.app.assetUrlFor === "function" ? SLK.app.assetUrlFor(lesson) : null;
        return prepend(target, lesson, built, { g: g, assetUrl: au }).then(function (r) { return r.pages; });
      } });
  }

  // Home: before the first session of a lesson never played, a quiet card (after the main card; never blocking)
  function homeCard(api) {
    // Stage 9: the loop's new-lesson card (app/ui/loop.js) carries "Read the summary": no second intro card
    if (SLK.loop) return null;
    var st = api && api.store ? api.store() : null;
    if (!st || !SLK.summary) return null;
    var done = seen(), evs = st.events.list(), played = Object.create(null);
    evs.forEach(function (e) { if (e && typeof e.lesson === "string") played[e.lesson] = true; });
    var demo = SLK.demoLesson && SLK.demoLesson.id;
    var pick = null;
    st.lessons.list().some(function (x) {
      if (!x || x.id === demo || played[x.id] || done.indexOf(x.id) >= 0) return false;
      var L = st.lessons.get(x.id);
      if (!L || SLK.summary.data(L).empty) return false;
      pick = L;
      return true;
    });
    if (!pick) return null;
    var title = SLK.digits.show(String(pick.title || pick.id), pick.digits);
    var mins = SLK.summary.minutes ? SLK.summary.minutes(SLK.summary.data(pick)) : 2;
    return { id: "card-summary-first", title: T("first_title"), text: T("first_line", { title: "⁨" + title + "⁩", min: minutesText(mins) }),
      action: T("summary"), onClick: function () { open(pick.id, { from: "home" }); },
      hide: T("later"), onHide: function () { markSeen(pick.id); } };
  }

  function lessonButton(lesson) {
    if (!lesson || !lesson.id) return null;
    return { label: T("summary"), cls: "btn-summary", onClick: function () { open(lesson.id, { from: "lessons" }); } };
  }
  function pdfButton(lesson) {
    if (!lesson || !lesson.id) return null;
    return { label: T("pdf"), cls: "btn-pdf", onClick: function () { pdf(lesson.id); } };
  }

  // ------------------------------------------------------------------ the static page (slk.py summary)

  function pageBoot() {
    var P = root.SLK_SUMMARY_PAGE, L = P && P.lesson;
    if (!L || !doc) return;
    SLK.paper.injectCss(doc);
    injectCss();
    var assets = P.assets && typeof P.assets === "object" ? P.assets : {};
    var assetUrl = function (p) { return Object.prototype.hasOwnProperty.call(assets, p) ? assets[p] : null; };
    var names = Object.keys(SLK.components || {}).filter(function (n) {
      var c = SLK.components[n]; return c && c.paper && typeof c.paper.render === "function";
    });
    // P.mode "sheet" (slk.py sheet): the sheet and its key only, recipe P.recipe ("check": the diagnostic test, one
    // question per skill; else "review"); ?part=sheet | key (or P.part) keeps only those pages, numbered again
    var sheetOnly = P.mode === "sheet", recipe = P.recipe === "check" ? "check" : "review";
    var qs = "";
    try { qs = String(root.location && root.location.search || ""); } catch (e) { qs = ""; }
    var pm = /[?&]part=(sheet|key)\b/.exec(qs), part = pm ? pm[1] : (P.part === "sheet" || P.part === "key" ? P.part : null);
    var state = { lessons: [L], events: [], profile: {}, pending: { requests: [] } };
    var p = SLK.scheduler.sheet(state, P.now, { recipe: recipe, lesson: L.id, seed: P.seed, tzOffsetMinutes: 0, components: names,
      weights: recipe === "check" && P.weights && typeof P.weights === "object" ? P.weights : undefined });
    var variants = [];
    p.items.forEach(function (row) {
      var it = (L.items || []).filter(function (x) { return x && x.id === row.item; })[0];
      if (!it) return;
      var v;
      try { v = SLK.kit.variant(it, row.seed, { lesson: L, events: [] }); } catch (e) { return; }
      if (!SLK.paper.unprintable(v, { assetUrl: assetUrl, lesson: L })) variants.push(v);
    });
    // the sheet's number in its footer: the seed without its "pdf-" prefix (the same file prints the same sheet)
    var built = SLK.paper.build(L, variants, { code: L.id + " · #" + String(P.seed).replace(/^pdf-/, ""), g: null, assetUrl: assetUrl, recipe: recipe });
    var target = doc.getElementById("paper-pages");
    var bar = doc.querySelector(".paper-bar");
    if (bar && SLK.i18n) {
      var lang = L.lang === "fr" || L.lang === "en" ? L.lang : "ar";
      var pb = doc.getElementById("btn-paper-print");
      if (pb) { pb.textContent = SLK.i18n.t(lang, "print_again"); pb.addEventListener("click", function () { root.print(); }); }
      var hint = doc.getElementById("print-hint");
      if (hint) hint.textContent = SLK.i18n.t(lang, "print_hint");
    }
    var out = root.__slkSummary = { ready: false, pages: 0, summaryPages: 0, problems: [] };
    // on a phone (a file sent by message, opened on a 360 px screen) the A4 pages would be a few px tall: the summary
    // reads as on the app's screen instead, and Print still prints the A4 pages
    if (target && target.parentNode && !sheetOnly) {
      var phone = doc.createElement("div");
      phone.className = "smu-phone";
      phone.innerHTML = SLK.summary.html(SLK.summary.data(L, { assetUrl: assetUrl }), { screen: false, assetUrl: assetUrl }); // escaped text only (SLK.summary)
      if (phone.firstChild) {
        phone.firstChild.classList.add("sm-web");
        var pf = brandFoot();
        if (pf) phone.firstChild.appendChild(pf);
      }
      target.parentNode.insertBefore(phone, target);
    }
    SLK.paper.layout(target, built).then(function () {
      if (sheetOnly) return { pages: target.querySelectorAll(".p-pnum").length, summaryPages: 0 };
      return prepend(target, L, built, { g: null, assetUrl: assetUrl });
    }).then(function (r) {
      if (part) {
        // only the child's pages (part=sheet) or only the parent's key (part=key), numbered again
        Array.prototype.forEach.call(target.querySelectorAll(".page"), function (pg) {
          var keep = part === "key" ? pg.classList.contains("page-adult") : !pg.classList.contains("page-adult") && !pg.classList.contains("page-summary");
          if (!keep && pg.parentNode) pg.parentNode.removeChild(pg);
        });
        var left = target.querySelectorAll(".p-pnum");
        Array.prototype.forEach.call(left, function (n, i) { n.textContent = SLK.digits.show((i + 1) + " / " + left.length, L.digits); });
        r = { pages: left.length, summaryPages: 0 };
        SLK.paper.fit(target);
      }
      out.pages = r.pages;
      out.summaryPages = r.summaryPages;
      out.problems = built.problems.slice();
      var warn = doc.getElementById("paper-problems");
      if (warn && built.problems.length) {
        warn.hidden = false;
        warn.textContent = built.problems.map(function (x) { return (x.item || "") + ": " + x.error; }).join(" · ");
      }
      out.ready = true;
      root.addEventListener("resize", function () { SLK.paper.fit(target); });
    }, function (e) { out.error = String(e && e.message || e); out.ready = true; });
  }

  SLK.summaryUi = { open: open, pdf: pdf, prepend: prepend, close: close, seen: seen, markSeen: markSeen, homeCard: homeCard,
    lessonButton: lessonButton, pdfButton: pdfButton, words: WORDS, css: UI_CSS, freshSeed: freshSeed, minutesText: minutesText,
    brandFoot: brandFoot };

  if (!doc) return;
  if (root.SLK_SUMMARY_PAGE) {
    if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", pageBoot); else pageBoot();
  } else if (SLK.screens) {
    if (!Array.isArray(SLK.screens.lessonButtons)) SLK.screens.lessonButtons = [];
    SLK.screens.lessonButtons.push(lessonButton, pdfButton);
    if (!Array.isArray(SLK.screens.cards)) SLK.screens.cards = [];
    SLK.screens.cards.push(homeCard);
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
