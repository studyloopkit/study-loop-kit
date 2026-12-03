/* Study Loop Kit — the shared lessons' pages (site/index.html, site/coverage.html): the "Copy" buttons next to the
 * lesson ids for contributors. Without JavaScript the buttons stay hidden and a click on an id selects it whole.
 * On phones the top bar's menu scrolls to the page being read. The language and the theme are home.js and
 * theme.js, as on the front page. No network, nothing kept. */
(function (root) {
  "use strict";
  var doc = root.document;

  function fallback(text) {
    var t = doc.createElement("textarea");
    t.value = text;
    t.setAttribute("readonly", "");
    t.style.position = "fixed";
    t.style.opacity = "0";
    doc.body.appendChild(t);
    t.select();
    var ok = false;
    try { ok = doc.execCommand("copy"); } catch (e) { ok = false; }
    doc.body.removeChild(t);
    return ok;
  }
  function copy(text) {
    var nav = root.navigator;
    if (nav && nav.clipboard && nav.clipboard.writeText && root.isSecureContext) {
      return nav.clipboard.writeText(text).then(function () { return true; }, function () { return fallback(text); });
    }
    return { then: function (f) { f(fallback(text)); } };
  }
  // phones: the menu is a row that scrolls sideways; the page being read is brought into it
  function showCurrent() {
    Array.prototype.forEach.call(doc.querySelectorAll('.menu a[aria-current="page"]'), function (a) {
      var m = a.parentNode;
      if (!m || m.offsetParent === null || m.scrollWidth <= m.clientWidth) return;
      try { a.scrollIntoView({ block: "nearest", inline: "center" }); } catch (e) { /* old browsers */ }
    });
  }
  // phones: the subject chips are a row that scrolls sideways too; the chosen subject (#<lang>-f-<subject>) is shown
  function showFilter() {
    var id = (root.location.hash || "").slice(1), mark = id && doc.getElementById(id);
    if (!mark || !mark.classList.contains("p-mark")) return;
    var bar = mark.parentNode && mark.parentNode.querySelector(".p-filter"), f = mark.getAttribute("data-f");
    var chip = bar && bar.querySelector('a[data-f="' + f + '"]');
    if (!chip || bar.scrollWidth <= bar.clientWidth) return;
    try { chip.scrollIntoView({ block: "nearest", inline: "center" }); } catch (e) { /* old browsers */ }
  }
  function start() {
    showCurrent();
    showFilter();
    root.addEventListener("hashchange", showFilter);
    Array.prototype.forEach.call(doc.querySelectorAll("[data-set-lang]"), function (b) {
      b.addEventListener("click", function () { root.setTimeout(showCurrent, 0); });
    });
    Array.prototype.forEach.call(doc.querySelectorAll("button[data-copy-text]"), function (b) {
      var label = b.textContent;
      b.hidden = false;
      b.addEventListener("click", function () {
        copy(b.getAttribute("data-copy-text")).then(function (ok) {
          if (!ok) return;
          b.textContent = b.getAttribute("data-done") || label;
          b.classList.add("done");
          root.setTimeout(function () { b.textContent = label; b.classList.remove("done"); }, 1600);
        });
      });
    });
  }
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", start); else start();
})(typeof globalThis !== "undefined" ? globalThis : this);
