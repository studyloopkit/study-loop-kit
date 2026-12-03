/* Study Loop Kit — the device's store for binary files: recorded read-aloud clips and the pictures that come inside a
 * lesson file (plan §7.2, §15.1 F2, F3). DOM-free: it runs over a small backend, IndexedDB in the page
 * (SLK.assets.idb(indexedDB)) or memory (SLK.assets.memory(), Node tests and browsers that refuse IndexedDB).
 *
 * Never part of a backup, a sync file or a paste text: the store's snapshot (store.js) does not see it. Clips can be
 * made again and pictures come with the lesson file, so losing this store loses nothing that cannot come back.
 *
 * var A = SLK.assets.open(backend?, {limits})   backend default: memory
 *   A.ready -> Promise<A>             the list of names is read once; info/list/usage/has work after it
 *   A.kind                            "idb" | "memory"
 *   A.put(name, bytes, {type, meta}) -> Promise<{ok, hash, size} | {ok: false, code, size?}>
 *        codes: too_big (one file over limits.file) · quota (the device or limits.total is full) · denied (the
 *        browser refused) · bad (not bytes). Bytes are kept once per content hash; names point at them.
 *   A.get(name) -> Promise<{bytes, type, hash, size, meta} | null>
 *   A.has(name) -> bool               A.info(name) -> {hash, size, type, meta, t} | null      (after ready)
 *   A.list(prefix) -> [{name, hash, size, type, meta, t}]   A.usage() -> {count, bytes}
 *   A.remove(name) -> Promise<{ok}>   the bytes go when no name points at them any more
 *   A.removePrefix(prefix) -> Promise<{ok, removed}>
 * Names: "clip/<key>" (a read-aloud clip, meta {text, voice, lang, model?}) and "lesson/<lesson id>/<path>" (a picture
 * or sound from a lesson file).
 * SLK.assets.hash(bytes) -> 16 hex (two FNV-1a 32)   SLK.assets.LIMITS {file: 16 MB, total: 300 MB}
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  var MB = 1048576;
  var LIMITS = { file: 16 * MB, total: 300 * MB };
  var DB = "slk-assets", STORES = ["blobs", "names"];

  function isBytes(v) {
    return v !== null && typeof v === "object" && typeof v.length === "number" && typeof v.subarray === "function" &&
      v.BYTES_PER_ELEMENT === 1;
  }
  function hex8(h) { var s = (h >>> 0).toString(16); while (s.length < 8) s = "0" + s; return s; }
  function hash(b) {
    var h1 = 2166136261, h2 = 2166136261 ^ 0x5bd1e995, i, n = b.length;
    for (i = 0; i < n; i++) { h1 ^= b[i]; h1 = Math.imul(h1, 16777619); }
    h2 ^= 35; h2 = Math.imul(h2, 16777619);
    for (i = 0; i < n; i++) { h2 ^= b[i]; h2 = Math.imul(h2, 16777619); }
    return hex8(h1) + hex8(h2);
  }

  // ------------------------------------------------------------------ backends: get/put/del/all per store

  function memory(opts) {
    opts = opts || {};
    var data = { blobs: Object.create(null), names: Object.create(null) };
    var used = 0, cap = typeof opts.capacity === "number" ? opts.capacity : Infinity;
    return {
      kind: "memory",
      get: function (s, k) { return Promise.resolve(data[s][k]); },
      put: function (s, k, v) {
        var add = s === "blobs" && v && v.bytes ? v.bytes.length : 0;
        if (used + add > cap) { var e = new Error("full"); e.name = "QuotaExceededError"; return Promise.reject(e); }
        used += add;
        data[s][k] = v;
        return Promise.resolve();
      },
      del: function (s, k) {
        if (s === "blobs" && data.blobs[k] && data.blobs[k].bytes) used -= data.blobs[k].bytes.length;
        delete data[s][k];
        return Promise.resolve();
      },
      all: function (s) { return Promise.resolve(Object.keys(data[s]).map(function (k) { return [k, data[s][k]]; })); }
    };
  }

  function idb(factory) {
    var dbp = null;
    function open() {
      if (dbp) return dbp;
      dbp = new Promise(function (resolve, reject) {
        var req;
        try { req = factory.open(DB, 1); } catch (e) { reject(e); return; }
        req.onupgradeneeded = function () {
          var db = req.result;
          STORES.forEach(function (s) { if (!db.objectStoreNames.contains(s)) db.createObjectStore(s); });
        };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { reject(req.error || new Error("idb")); };
        req.onblocked = function () { reject(new Error("blocked")); };
      });
      return dbp;
    }
    function tx(s, mode, fn) {
      return open().then(function (db) {
        return new Promise(function (resolve, reject) {
          var t = db.transaction(s, mode), st = t.objectStore(s), out;
          try { out = fn(st); } catch (e) { reject(e); return; }
          t.oncomplete = function () { resolve(out && "result" in out ? out.result : undefined); };
          t.onerror = function () { reject(t.error || new Error("idb")); };
          t.onabort = function () { reject(t.error || new Error("abort")); };
        });
      });
    }
    return {
      kind: "idb",
      open: open,
      get: function (s, k) { return tx(s, "readonly", function (st) { return st.get(k); }); },
      put: function (s, k, v) { return tx(s, "readwrite", function (st) { st.put(v, k); }); },
      del: function (s, k) { return tx(s, "readwrite", function (st) { st["delete"](k); }); },
      all: function (s) {
        return open().then(function (db) {
          return new Promise(function (resolve, reject) {
            var t = db.transaction(s, "readonly"), st = t.objectStore(s), out = [], cur = st.openCursor();
            cur.onsuccess = function () {
              var c = cur.result;
              if (c) { out.push([String(c.key), c.value]); c["continue"](); }
            };
            t.oncomplete = function () { resolve(out); };
            t.onerror = function () { reject(t.error || new Error("idb")); };
          });
        });
      }
    };
  }

  // ------------------------------------------------------------------ the store

  function open(backend, opts) {
    opts = opts || {};
    var B = backend || memory();
    var lim = { file: LIMITS.file, total: LIMITS.total };
    if (opts.limits) Object.keys(lim).forEach(function (k) { if (typeof opts.limits[k] === "number") lim[k] = opts.limits[k]; });
    var names = Object.create(null), sizes = Object.create(null); // name -> info; hash -> size
    var reserved = 0; // bytes of writes under way: counted at once, so writes at the same time cannot pass the limit
    var A = { kind: B.kind || "memory" };

    function codeOf(e) {
      var n = String(e && (e.name || e.message) || "");
      return /quota|full/i.test(n) ? "quota" : "denied";
    }
    function bytesUsed() { return Object.keys(sizes).reduce(function (a, h) { return a + sizes[h]; }, 0); }
    function refs(h) { return Object.keys(names).filter(function (n) { return names[n].hash === h; }).length; }

    A.ready = B.all("names").then(function (rows) {
      rows.forEach(function (r) {
        if (!r[1] || typeof r[1].hash !== "string") return;
        names[r[0]] = r[1];
        sizes[r[1].hash] = r[1].size || 0;
      });
      return A;
    }, function () {
      // IndexedDB refused (a private window, a file:// page in some browsers): keep working in memory
      B = memory();
      A.kind = "memory";
      return A;
    });

    A.put = function (name, bytes, o) {
      o = o || {};
      if (typeof name !== "string" || !name || !isBytes(bytes)) return Promise.resolve({ ok: false, code: "bad" });
      var size = bytes.length;
      if (size > lim.file) return Promise.resolve({ ok: false, code: "too_big", size: size });
      return A.ready.then(function () {
        var h = hash(bytes), info = { hash: h, size: size, type: String(o.type || ""), meta: o.meta || null, t: Date.now() };
        var fresh = !(h in sizes);
        if (fresh && bytesUsed() + reserved + size > lim.total) return { ok: false, code: "quota", size: size };
        var held = fresh ? size : 0;
        reserved += held;
        var copy = new Uint8Array(size);
        copy.set(bytes);
        var step = fresh ? B.put("blobs", h, { bytes: copy, type: info.type, size: size }) : Promise.resolve();
        var old = names[name];
        return step.then(function () { return B.put("names", name, info); }).then(function () {
          names[name] = info;
          sizes[h] = size;
          if (old && old.hash !== h && !refs(old.hash)) { delete sizes[old.hash]; return B.del("blobs", old.hash).then(null, function () {}); }
        }).then(function () { reserved -= held; return { ok: true, hash: h, size: size }; },
          function (e) { reserved -= held; return { ok: false, code: codeOf(e), size: size }; });
      });
    };

    A.get = function (name) {
      return A.ready.then(function () {
        var info = names[name];
        if (!info) return null;
        return B.get("blobs", info.hash).then(function (b) {
          if (!b || !b.bytes) return null;
          var bytes = b.bytes instanceof Uint8Array ? b.bytes : new Uint8Array(b.bytes);
          return { bytes: bytes, type: info.type, hash: info.hash, size: info.size, meta: info.meta };
        }, function () { return null; });
      });
    };

    A.has = function (name) { return !!names[name]; };
    A.info = function (name) { return names[name] || null; };
    A.list = function (prefix) {
      prefix = String(prefix || "");
      return Object.keys(names).filter(function (n) { return n.indexOf(prefix) === 0; }).sort()
        .map(function (n) { var i = names[n]; return { name: n, hash: i.hash, size: i.size, type: i.type, meta: i.meta, t: i.t }; });
    };
    A.usage = function () { return { count: Object.keys(names).length, bytes: bytesUsed() }; };

    A.remove = function (name) {
      return A.ready.then(function () {
        var info = names[name];
        if (!info) return { ok: true, removed: false };
        return B.del("names", name).then(function () {
          delete names[name];
          if (!refs(info.hash)) { delete sizes[info.hash]; return B.del("blobs", info.hash); }
        }).then(function () { return { ok: true, removed: true }; }, function () { return { ok: false, removed: false }; });
      });
    };

    A.removePrefix = function (prefix) {
      var list = A.list(prefix), p = Promise.resolve(0);
      list.forEach(function (x) { p = p.then(function (n) { return A.remove(x.name).then(function (r) { return n + (r.removed ? 1 : 0); }); }); });
      return p.then(function (n) { return { ok: true, removed: n }; });
    };

    return A;
  }

  SLK.assets = { open: open, memory: memory, idb: idb, hash: hash, LIMITS: LIMITS };
})(typeof globalThis !== "undefined" ? globalThis : this);
