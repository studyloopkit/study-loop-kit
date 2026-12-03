/* Study Loop Kit — the front page's colour theme, set before the page paints (no flash). "light" or "dark" chosen
 * with the page's switch is kept on this device (localStorage slk.home.theme); otherwise the system's choice. */
(function (root) {
  "use strict";
  try {
    var t = root.localStorage && root.localStorage.getItem("slk.home.theme");
    if (t === "light" || t === "dark") root.document.documentElement.setAttribute("data-theme", t);
  } catch (e) { /* private mode: the system's choice */ }
})(typeof globalThis !== "undefined" ? globalThis : this);
