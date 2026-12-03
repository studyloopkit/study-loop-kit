/* Study Loop Kit — the `slk serve` mirror. Answers live in SLK.store (app/core/store.js, the device's own storage);
 * when the page is served by `python3 slk.py serve`, every answer is also sent to the lesson folder's
 * evidence.jsonl on that computer, so the laptop tools see it. Static hosting and file:// never send anything.
 *
 * SLK.sink.ping(win) -> Promise<base | false>   asks "api.json" next to the page (app/api.json). The kit ships that
 *                                               file saying {"ok": false}; `slk serve` answers {"ok": true,
 *                                               "api": "/api/"}. So static hosting answers too and the console stays
 *                                               clean. A file:// page asks nothing.
 * SLK.sink.detect(win) -> Promise<{kind: "api", base} | {kind: "local"}>
 * SLK.sink.post(win, base, events) -> Promise<{ok, written}>   POST <base>events in parts of 200; never rejects.
 *                                               The server keeps each event once (by id), so sending again is safe.
 * Child data stays on the device: the api only talks to the page's own origin on 127.0.0.1.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  var PART = 200;

  function ping(win) {
    var proto = win.location && win.location.protocol;
    if ((proto !== "http:" && proto !== "https:") || typeof win.fetch !== "function") return Promise.resolve(false);
    var timer;
    var timeout = new Promise(function (res) { timer = setTimeout(function () { res(false); }, 1500); });
    var ask = win.fetch("api.json", { headers: { "Accept": "application/json" }, cache: "no-store" }).then(function (r) {
      if (!r.ok) return false;
      return r.json().then(function (j) {
        var ok = !!(j && j.app === "slk" && j.ok === true);
        return ok ? (typeof j.api === "string" && /^\/[a-z0-9\/_-]*\/$/.test(j.api) ? j.api : "/api/") : false;
      }, function () { return false; });
    }, function () { return false; });
    return Promise.race([ask, timeout]).then(function (v) { clearTimeout(timer); return v; });
  }

  function detect(win) {
    win = win || root;
    return ping(win).then(function (base) { return base ? { kind: "api", base: base } : { kind: "local" }; });
  }

  function post(win, base, events) {
    var parts = [];
    for (var i = 0; i < events.length; i += PART) parts.push(events.slice(i, i + PART));
    var written = 0;
    return parts.reduce(function (p, part) {
      return p.then(function (ok) {
        if (!ok) return false;
        return win.fetch(base + "events", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ events: part })
        }).then(function (r) {
          if (!r.ok) return false;
          return r.json().then(function (j) { written += (j && j.written) || 0; return true; }, function () { return true; });
        }, function () { return false; });
      });
    }, Promise.resolve(true)).then(function (ok) { return { ok: ok, written: written }; });
  }

  SLK.sink = { ping: ping, detect: detect, post: post };
})(typeof globalThis !== "undefined" ? globalThis : this);
