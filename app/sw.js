/* Study Loop Kit — the offline copy of the app (plan §7.1 "keeps working offline after the first visit", §15.1 A3).
 *
 * A classic service worker (no modules, no build). app/ui/boot.js registers it only on http(s), never on file://.
 * Scope: app/. Child data is never here: answers live in the page's own storage, and requests to the `slk serve`
 * API (/api/…) are never touched or kept.
 *
 * - install: keeps a copy of the app shell (SHELL must all arrive) and of the fonts and icons (EXTRA, best effort),
 *   in a cache named after VERSION.
 * - fetch: network first, so an online page always runs the files as published; each good answer refreshes the copy.
 *   Offline, the copy answers; a page address (a lesson link: the #lesson= part never reaches here) gets index.html;
 *   api.json gets {"ok": false} so the page simply uses its own storage.
 * - activate: removes the copies of older versions (only after the new copy is complete), then serves open pages.
 * Change VERSION when SHELL changes (a new file); edited files need no change: the network comes first.
 */
"use strict";

var VERSION = "slk-shell-19";
var SHELL = [
  "index.html", "app.css", "components.js", "filmkit.js", "demo-lesson.js", "manifest.webmanifest",
  "core/slk.js", "core/schema.js", "core/lesson.js", "core/evidence.js", "core/compare.js", "core/kit.js",
  "core/scheduler.js", "core/store.js", "core/pack.js", "core/exchange.js", "core/photos.js", "core/registry.js", "core/assets.js", "core/voice.js", "core/film.js", "core/filmsay.js", "core/filmstage.js", "core/filmscene.js", "core/filmhost.js", "core/filmsfx.js", "core/creative.js", "core/summary.js", "core/release.js", "core/lan.js", "core/qrread.js", "config.js",
  "ui/i18n.js", "ui/sink.js", "ui/paper.js", "ui/sounds.js", "ui/play.js", "ui/screens.js", "ui/voice.js", "ui/creative.js", "ui/film.js", "ui/summary.js", "ui/loop.js", "ui/native.js", "ui/photos.js", "ui/wake.js", "ui/lan.js", "ui/boot.js"
];
var EXTRA = [
  "./", "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png",
  "../assets/fonts/readex-arabic-400.woff2", "../assets/fonts/readex-arabic-600.woff2", "../assets/fonts/readex-arabic-700.woff2",
  "../assets/fonts/readex-latin-400.woff2", "../assets/fonts/readex-latin-600.woff2", "../assets/fonts/readex-latin-700.woff2",
  "../assets/fonts/baloo-arabic-700.woff2",
  "../assets/fonts/ScheherazadeNew-Regular.ttf", "../assets/fonts/ScheherazadeNew-Bold.ttf"
];
var PREFIX = "slk-shell-";

function abs(path) { return new URL(path, self.registration.scope).href; }

self.addEventListener("install", function (event) {
  event.waitUntil(caches.open(VERSION).then(function (cache) {
    var must = SHELL.map(function (p) { return cache.add(new Request(abs(p), { cache: "reload" })); });
    var may = EXTRA.map(function (p) { return cache.add(new Request(abs(p), { cache: "reload" })).catch(function () { return null; }); });
    return Promise.all(must.concat(may));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf(PREFIX) === 0 && k !== VERSION; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function offlineHello() {
  return new Response("{\"ok\": false}", { status: 200, headers: { "Content-Type": "application/json" } });
}

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (/\/api\//.test(url.pathname)) return; // slk serve's API: answers and lesson folders, never kept here
  var scope = new URL(self.registration.scope);
  if (url.pathname === scope.pathname + "api.json") {
    event.respondWith(fetch(req).catch(offlineHello));
    return;
  }
  event.respondWith(fetch(req).then(function (res) {
    if (res && res.ok && res.type === "basic") {
      var copy = res.clone();
      caches.open(VERSION).then(function (cache) { return cache.put(req, copy); }).catch(function () { /* full disk: still served */ });
    }
    return res;
  }).catch(function () {
    return caches.open(VERSION).then(function (cache) {
      return cache.match(req, { ignoreSearch: true }).then(function (hit) {
        if (hit) return hit;
        if (req.mode === "navigate") return cache.match(abs("index.html"));
        return Response.error();
      });
    });
  }));
});
