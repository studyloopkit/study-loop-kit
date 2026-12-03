/* Study Loop Kit — start-up. Everything else is in app/ui/screens.js (SLK.screens) over app/core/store.js.
 *
 * Offline (plan §7.1, §15.1 A3): on a web address (http or https) the page registers app/sw.js, a classic service
 * worker that keeps a copy of the app, so a lesson link opens without a connection on a device that opened the page
 * before; and it links app/manifest.webmanifest for "Add to Home screen". Never on file:// (a double-clicked page
 * has nothing to register, and Chrome would log an error for the manifest there).
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  var doc = root.document;
  if (!doc || !SLK.screens) return;

  function web() {
    var p = root.location && root.location.protocol;
    return p === "http:" || p === "https:";
  }

  function offline() {
    if (!web()) return;
    // the Android app's own copy (https://localhost, app/ui/native.js) is already on the phone: no worker, no manifest
    if (SLK.native && SLK.native.bundled()) return;
    try {
      var link = doc.createElement("link");
      link.rel = "manifest";
      link.href = "manifest.webmanifest";
      doc.head.appendChild(link);
    } catch (e) { /* the manifest is optional */ }
    var sw = root.navigator && root.navigator.serviceWorker;
    if (!sw || typeof sw.register !== "function") return; // plain http on a LAN address, or an old browser
    function reg() {
      try { sw.register("sw.js").then(null, function () { /* the app works without it, online */ }); } catch (e) { /* ignore */ }
    }
    if (doc.readyState === "complete") reg();
    else root.addEventListener("load", reg);
  }

  function go() { SLK.screens.start(); offline(); }
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", go);
  else go();
})(typeof globalThis !== "undefined" ? globalThis : this);
