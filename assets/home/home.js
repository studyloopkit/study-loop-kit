/* Study Loop Kit — the project's front page (index.html at the root of the published site) and its guides
 * (guides/*.html, written by `python3 slk.py guides`).
 * Picks the page's language (?lang=, then the last choice on this device, then the browser's language) and fills the
 * GitHub links from app/config.js. Without a repository in the config, the links that need one stay hidden.
 * On a guide: the page's own title per language (data-title on its block), and the table of contents marks the part
 * being read.
 * No network, no cookies, nothing about the visitor is kept except the chosen language (localStorage).
 */
(function (root) {
  "use strict";
  var doc = root.document, LANGS = ["ar", "fr", "en"], KEY = "slk.home.lang";
  var TITLES = {
    ar: "حلقة المراجعة — عشر دقائق في اليوم ليُتقن طفلك دروس الكتاب المدرسي",
    fr: "Study Loop — dix minutes par jour pour maîtriser le livre de classe",
    en: "Study Loop — ten minutes a day to master the school book"
  };
  var DESCRIPTIONS = {
    ar: "حلقة مراجعة مجّانية ومفتوحة المصدر للأولياء: عشر دقائق في اليوم ليُتقن الطفل دروس الكتاب المدرسي. بلا حساب ولا إعلانات، والنتائج محفوظة على الجهاز.",
    fr: "Une boucle de révision gratuite et open source pour les parents : dix minutes par jour pour maîtriser le livre de classe. Sans compte ni publicité ; les résultats restent sur l’appareil.",
    en: "Free, open-source study loop for parents: ten minutes a day to help a child master the school book. No account, no ads, no AI inside; results stay on the device."
  };

  function store() { try { return root.localStorage || null; } catch (e) { return null; } }
  function fromQuery() {
    var m = /[?&]lang=([a-z]{2})/.exec(root.location.search || "");
    return m && LANGS.indexOf(m[1]) >= 0 ? m[1] : null;
  }
  function saved() { var s = store(); try { var v = s && s.getItem(KEY); return LANGS.indexOf(v) >= 0 ? v : null; } catch (e) { return null; } }
  function browser() {
    var list = (root.navigator && (root.navigator.languages || [root.navigator.language])) || [];
    for (var i = 0; i < list.length; i++) {
      var two = String(list[i] || "").slice(0, 2).toLowerCase();
      if (LANGS.indexOf(two) >= 0) return two;
    }
    return "ar";
  }

  function apply(lang, keep, from) {
    var html = doc.documentElement, meta = doc.querySelector('meta[name="description"]');
    html.lang = lang;
    html.dir = lang === "ar" ? "rtl" : "ltr";
    // a guide names itself on the first block of each language; the front page uses TITLES
    var own = doc.querySelector('[data-l="' + lang + '"][data-title]');
    doc.title = own ? own.getAttribute("data-title") : TITLES[lang];
    if (meta) meta.setAttribute("content", own ? own.getAttribute("data-description") || "" : DESCRIPTIONS[lang]);
    Array.prototype.forEach.call(doc.querySelectorAll("[data-l]"), function (n) {
      n.hidden = n.getAttribute("data-l") !== lang;
    });
    // a demo film left playing in a language that is now hidden would go on speaking
    Array.prototype.forEach.call(doc.querySelectorAll("[data-l][hidden] video"), function (v) { try { v.pause(); } catch (e) { /* no media */ } });
    Array.prototype.forEach.call(doc.querySelectorAll("[data-set-lang]"), function (b) {
      if (b.getAttribute("data-set-lang") === lang) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current");
    });
    if (keep) { var s = store(); try { if (s) s.setItem(KEY, lang); } catch (e) { /* private mode */ } }
    // the address says the language too, so a reload or a shared link keeps it
    if (keep && root.history && root.history.replaceState) {
      try { root.history.replaceState(null, "", "?lang=" + lang + (root.location.hash || "")); } catch (e) { /* file: pages */ }
    }
    // the link that was pressed is now hidden: keep the keyboard on the same switch in the shown language
    if (from) {
      var twin = doc.querySelector('[data-l="' + lang + '"] [data-set-lang="' + lang + '"]');
      if (twin) twin.focus();
    }
    mark();
    fades();
  }

  function links() {
    var cfg = (root.SLK && root.SLK.config) || {}, repo = String(cfg.repo || "").trim();
    var ok = /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(repo);
    var base = ok ? "https://github.com/" + repo : "";
    var PATHS = {
      repo: "", releases: "/releases/latest", issues: "/issues", discussions: "/discussions",
      contributing: "/blob/main/CONTRIBUTING.md", newlesson: "/issues/new/choose"
    };
    Array.prototype.forEach.call(doc.querySelectorAll("[data-gh]"), function (a) {
      var p = PATHS[a.getAttribute("data-gh")];
      if (ok && p !== undefined) { a.href = base + p; a.hidden = false; } else a.hidden = true;
    });
    Array.prototype.forEach.call(doc.querySelectorAll("[data-no-gh]"), function (n) { n.hidden = ok; });
  }

  // a guide's table of contents: the part being read is marked (aria-current) in the shown side list
  function mark() {
    Array.prototype.forEach.call(doc.querySelectorAll(".g-toc"), function (nav) {
      if (nav.offsetParent === null) return;  // the other languages' lists, or a phone (folded list instead)
      var links = nav.querySelectorAll('a[href^="#"]'), cur = links[0] || null;
      for (var i = 0; i < links.length; i++) {
        var h = doc.getElementById(links[i].getAttribute("href").slice(1));
        if (h && h.getBoundingClientRect().top < 120) cur = links[i];
      }
      // at the very bottom the last part is the one being read, even when it is shorter than the screen
      var y = root.scrollY || root.pageYOffset || 0;
      if (links.length && y > 0 && root.innerHeight + y >= doc.documentElement.scrollHeight - 4) cur = links[links.length - 1];
      for (var k = 0; k < links.length; k++) {
        if (links[k] === cur) links[k].setAttribute("aria-current", "true"); else links[k].removeAttribute("aria-current");
      }
    });
  }
  // a code block wider than its box: .more fades its end while there is still text to scroll to
  function fades() {
    Array.prototype.forEach.call(doc.querySelectorAll(".g-code pre"), function (pre) {
      var hidden = pre.scrollWidth - pre.clientWidth - Math.abs(pre.scrollLeft) > 2;
      if (hidden) pre.classList.add("more"); else pre.classList.remove("more");
    });
  }
  function guide() {
    var pres = doc.querySelectorAll(".g-code pre");
    Array.prototype.forEach.call(pres, function (pre) { pre.addEventListener("scroll", fades, { passive: true }); });
    if (pres.length) {
      root.addEventListener("resize", fades);
      fades();
      if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(fades, function () { /* no fonts API */ });
    }
    if (!doc.querySelector(".g-toc")) return;
    var waiting = false;
    root.addEventListener("scroll", function () {
      if (waiting) return;
      waiting = true;
      (root.requestAnimationFrame || root.setTimeout)(function () { waiting = false; mark(); });
    }, { passive: true });
    root.addEventListener("resize", mark);
    root.addEventListener("hashchange", mark);
    // the folded list on a phone closes once a part is picked
    Array.prototype.forEach.call(doc.querySelectorAll(".g-tocm a"), function (a) {
      a.addEventListener("click", function () { var d = a.closest("details"); if (d) d.open = false; });
    });
    mark();
  }

  function start() {
    var q = fromQuery();
    apply(q || saved() || browser(), !!q);
    Array.prototype.forEach.call(doc.querySelectorAll("[data-set-lang]"), function (b) {
      b.addEventListener("click", function (e) {
        e.preventDefault();
        apply(b.getAttribute("data-set-lang"), true, b);
      });
    });
    links();
    guide();
    // the hero's watch button links to the demo film (that is all it needs without JavaScript); here it also starts it
    Array.prototype.forEach.call(doc.querySelectorAll("a[data-demo]"), function (a) {
      a.addEventListener("click", function () {
        var box = doc.getElementById((a.getAttribute("href") || "").slice(1)), v = box && box.querySelector("video");
        if (!v) return;
        // after the link's own jump, the keyboard lands on the player's controls
        root.setTimeout(function () { try { v.focus({ preventScroll: true }); } catch (e) { /* old browsers */ } }, 0);
        try { var p = v.play(); if (p && p.catch) p.catch(function () { /* blocked: the controls stay */ }); } catch (e) { /* no media */ }
      });
    });
    // light / dark: the page's switch wins over the system's choice and is kept on this device (assets/home/theme.js
    // applies it before the page paints)
    Array.prototype.forEach.call(doc.querySelectorAll("[data-theme-toggle]"), function (b) {
      b.addEventListener("click", function () {
        var html = doc.documentElement, set = html.getAttribute("data-theme");
        var dark = set ? set === "dark" : !!(root.matchMedia && root.matchMedia("(prefers-color-scheme: dark)").matches);
        var next = dark ? "light" : "dark";
        html.setAttribute("data-theme", next);
        var s = store(); try { if (s) s.setItem("slk.home.theme", next); } catch (e) { /* private mode */ }
      });
    });
    // a text to copy (the first message for the assistant, a command): the button copies the element its
    // data-copy names, then says so for two seconds (data-done, in the page's language). Without JavaScript the
    // buttons stay hidden (site.css) and the text is plain to select.
    // The button's own label is read once, before any click: a second click while it says "copied" must not take
    // "copied" as its label.
    Array.prototype.forEach.call(doc.querySelectorAll("button[data-copy]"), function (b) {
      var label = b.textContent, timer = 0;
      b.addEventListener("click", function () {
        var src = doc.getElementById(b.getAttribute("data-copy"));
        if (!src) return;
        var text = (src.textContent || "").replace(/\s+/g, " ").trim();
        function done() {
          b.setAttribute("data-copied", "");
          b.textContent = b.getAttribute("data-done") || label;
          root.clearTimeout(timer);
          timer = root.setTimeout(function () { b.removeAttribute("data-copied"); b.textContent = label; }, 2000);
        }
        function select() {  // no clipboard API (a file: page, an old browser): select the text instead
          try { var r = doc.createRange(), s = root.getSelection(); r.selectNodeContents(src); s.removeAllRanges(); s.addRange(r); } catch (e) { /* nothing */ }
        }
        var c = root.navigator && root.navigator.clipboard;
        if (c && c.writeText) c.writeText(text).then(done, select); else select();
      });
    });
    doc.documentElement.classList.add("js");
  }

  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", start); else start();
})(typeof globalThis !== "undefined" ? globalThis : this);
