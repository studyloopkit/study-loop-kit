/* Study Loop Kit — files, sharing and the clipboard, in a browser and in the Android app (plan §6, §11 phase 5).
 *
 * In an Android WebView a download link, navigator.share with a file and reading the clipboard do not work
 * reliably. The Android app (android/, built by `python3 slk.py apk`) carries one small plugin, SlkNative
 * (android/app/src/main/java/org/studyloopkit/shell/SlkNativePlugin.java). SLK.native picks it when the page runs
 * inside the app (window.Capacitor.isNativePlatform()), else the web way. Every save, share and clipboard call of the
 * app goes through here (screens.js, voice.js).
 *
 * SLK.native
 *   isNative() -> bool             inside the Android app
 *   bundled() -> bool              inside the Android app, on its own copy of the app (https://localhost), not the
 *                                  hosted page (`slk apk --hosted`)
 *   linkBase(loc) -> undefined | address | null    the address a lesson link starts with: inside the app's own copy
 *                                  the published site (SLK.config.pages + "app/index.html") or null (no site yet:
 *                                  the lesson is shared as a file); undefined elsewhere (the page's own address)
 *   copyText(text) -> Promise<bool>
 *   readText() -> Promise<text | null>     null: this browser does not give the clipboard (the paste box then)
 *   canShare() -> bool             a share sheet exists (the app always has one)
 *   shareText({text?, title?, url?}) -> Promise<"shared" | "cancelled" | "none">
 *   saveFile(name, data, mime, {share?, text?}) -> Promise<bool>   data: text or bytes. Web: the download, or the
 *                                  share sheet with the file (share, where the phone can). App: "Save to…" (the
 *                                  system's file picker; true once written), or the share sheet with the file
 *   shareFiles([{name, data, mime}], {text?}) -> Promise<"shared"|"cancelled"|"saved"|"none">   several files (the
 *                                  photos of a sheet) with a text: the share sheet (app: ACTION_SEND_MULTIPLE), else
 *                                  each file downloaded
 *   cleanCaptures() -> Promise<bool>   the app: deletes the camera's full-size photos of the file chooser
 *   openUrl(url) -> bool           an https page in the phone's browser (a new tab on the web)
 *   keepAwake(on) -> Promise<bool> the screen stays on (the app: a window flag; the web: the Wake Lock API)
 *   print(jobName?) -> Promise<bool>  print the page (its print styles): the app: Android's print screen (WebView
 *                                  createPrintDocumentAdapter + PrintManager), which offers "Save as PDF"; the web:
 *                                  window.print() with the page title set to jobName meanwhile (the PDF's file name)
 *   lanUrlOk(url) -> bool          http://<private IPv4>:<port>/… only: the one kind of plain-http address the app
 *                                  may fetch (same Wi-Fi sync with a laptop)
 *   saveMime(name, mime), toBase64(text | bytes), fromBase64(text) -> Uint8Array   pure helpers (Node-tested)
 *   opened(item)                   a file, text or link another app handed to the Android app: the file goes to
 *                                  the app's open-file flow (SLK.app.openBytes), a text to Paste the answer's reader
 *                                  (SLK.app.take), a lesson link to #lesson= / #open=
 *   releaseCheck(now?) -> Promise  the notice of a new release (SLK.release): only in the app's own copy, only when
 *                                  SLK.config.repo is set, at most once a week, one GET to api.github.com that
 *                                  sends nothing else; offline or any error: silent. Home then shows a quiet card.
 * Device notes (localStorage, never in a backup): "slk-release" {checked, latest: {version, url, apk?}, hidden?}
 * (hidden: the version whose card the parent hid).
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  var doc = root.document;
  var REL = "slk-release";
  var MAX_SHARE = 40 * 1024 * 1024;

  var STR = {
    ar: {
      rel_title: "إِصْدارٌ جَديدٌ مِنَ التَّطْبيقِ مُتاحٌ",
      rel_line: "الإِصْدارُ {v}. ثَبِّتوهُ فَوْقَ هذا التَّطْبيق: يَبْقى التَّقَدُّمُ مَحْفوظًا عَلى الهاتِف.",
      rel_btn: "تَنْزيلُ الإِصْدارِ الجَديد",
      rel_page: "صَفْحَةُ الإِصْدارِ الجَديد",
      rel_hide: "إِخْفاء",
      open_big: "هذا المِلَفُّ كَبيرٌ جِدًّا، لا يُمْكِنُ فَتْحُهُ هُنا.",
      open_bad: "تَعَذَّرَ فَتْحُ هذا المِلَفِّ."
    },
    fr: {
      rel_title: "Une nouvelle version de l’application est disponible",
      rel_line: "Version {v}. Installez-la par-dessus cette application : la progression reste sur le téléphone.",
      rel_btn: "Télécharger la nouvelle version",
      rel_page: "Voir la nouvelle version",
      rel_hide: "Masquer",
      open_big: "Ce fichier est trop grand pour être ouvert ici.",
      open_bad: "Impossible d’ouvrir ce fichier."
    },
    en: {
      rel_title: "A new version of the app is available",
      rel_line: "Version {v}. Install it over this app: progress stays on the phone.",
      rel_btn: "Download the new version",
      rel_page: "See the new version",
      rel_hide: "Hide",
      open_big: "This file is too large to open here.",
      open_bad: "This file could not be opened."
    }
  };
  function lang() { try { return SLK.app && SLK.app.lang ? SLK.app.lang() : "ar"; } catch (e) { return "ar"; } }
  function t(k, vars) {
    var L = STR[lang()] || STR.ar, s = L[k] !== undefined ? L[k] : STR.en[k] || k;
    Object.keys(vars || {}).forEach(function (v) { s = s.split("{" + v + "}").join(String(vars[v])); });
    return s;
  }

  // ------------------------------------------------------------------ pure helpers

  var B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  function utf8(s) {
    var out = [];
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c >= 0xd800 && c < 0xdc00 && i + 1 < s.length) {
        var d = s.charCodeAt(i + 1);
        if (d >= 0xdc00 && d < 0xe000) { c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00); i++; } else c = 0xfffd;
      } else if (c >= 0xd800 && c < 0xe000) c = 0xfffd;
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return new Uint8Array(out);
  }
  function bytesOf(data) {
    if (typeof data === "string") return utf8(data);
    if (data instanceof Uint8Array) return data;
    if (data && typeof data.byteLength === "number") {
      try { return new Uint8Array(data.buffer || data, data.byteOffset || 0, data.byteLength); } catch (e) { return null; }
    }
    return null;
  }
  function toBase64(data) {
    var b = bytesOf(data);
    if (!b) return "";
    var out = [], i;
    for (i = 0; i + 2 < b.length; i += 3) {
      var n = (b[i] << 16) | (b[i + 1] << 8) | b[i + 2];
      out.push(B64[n >> 18] + B64[(n >> 12) & 63] + B64[(n >> 6) & 63] + B64[n & 63]);
    }
    if (b.length - i === 1) out.push(B64[b[i] >> 2] + B64[(b[i] & 3) << 4] + "==");
    else if (b.length - i === 2) {
      var m = (b[i] << 8) | b[i + 1];
      out.push(B64[m >> 10] + B64[(m >> 4) & 63] + B64[(m & 15) << 2] + "=");
    }
    return out.join("");
  }
  function fromBase64(text) {
    var s = String(text || "").replace(/[\s=]+/g, "").replace(/-/g, "+").replace(/_/g, "/");
    if (/[^A-Za-z0-9+/]/.test(s) || s.length % 4 === 1) return null;
    var out = new Uint8Array(Math.floor(s.length * 3 / 4)), o = 0, acc = 0, bits = 0;
    for (var i = 0; i < s.length; i++) {
      acc = (acc << 6) | B64.indexOf(s[i]);
      bits += 6;
      if (bits >= 8) { bits -= 8; out[o++] = (acc >> bits) & 255; }
    }
    return out.subarray(0, o);
  }

  // The system's "Save to…" adds ".zip" to a name it does not know when the type is application/zip: the app's own
  // files go as plain bytes so lesson.slkpack keeps its name
  function saveMime(name, mime) {
    if (/\.(slkpack|slksync)$/i.test(String(name || ""))) return "application/octet-stream";
    return typeof mime === "string" && /^[a-z]+\/[a-z0-9.+-]+$/i.test(mime) ? mime : "application/octet-stream";
  }

  function lanUrlOk(url) {
    // no leading zero in a part (new URL() reads "010" as octal 8, a public address) and no port under 1024 (the
    // same rules as SLK.lan.parsePayload / parseAddress and the laptop)
    var m = /^http:\/\/(0|[1-9][0-9]{0,2})\.(0|[1-9][0-9]{0,2})\.(0|[1-9][0-9]{0,2})\.(0|[1-9][0-9]{0,2}):([1-9][0-9]{3,4})(\/[^\s]*)?$/.exec(String(url || ""));
    if (!m) return false;
    var a = +m[1], b = +m[2], p = +m[5];
    if (+m[3] > 255 || +m[4] > 255 || b > 255 || p < 1024 || p > 65535) return false;
    return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  }

  // ------------------------------------------------------------------ where the page runs

  function cap() { return root.Capacitor || null; }
  function isNative() {
    var c = cap();
    try { return !!(c && typeof c.isNativePlatform === "function" && c.isNativePlatform()); } catch (e) { return false; }
  }
  function plugin() {
    var c = cap();
    return isNative() && c.Plugins && c.Plugins.SlkNative ? c.Plugins.SlkNative : null;
  }
  function bundled(loc) {
    loc = loc || root.location;
    return isNative() && !!loc && loc.hostname === "localhost";
  }
  function pages() {
    var p = SLK.config && typeof SLK.config.pages === "string" && /^https:\/\/[^\s"'<>]+$/.test(SLK.config.pages) ? SLK.config.pages : "";
    return p ? p.replace(/\/?$/, "/") : "";
  }
  function linkBase(loc) {
    if (!bundled(loc)) return undefined;
    var p = pages();
    return p ? p + "app/index.html" : null;
  }

  function call(name, args) {
    var p = plugin();
    if (!p || typeof p[name] !== "function") return Promise.reject(new Error("no plugin"));
    try { return Promise.resolve(p[name](args || {})); } catch (e) { return Promise.reject(e); }
  }

  // ------------------------------------------------------------------ the clipboard

  function webCopy(text) {
    function old() {
      if (!doc || !doc.body) return false;
      var ta = doc.createElement("textarea"), ok = false;
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      doc.body.appendChild(ta);
      ta.select();
      try { ta.setSelectionRange(0, text.length); } catch (e) { /* older browsers */ }
      try { ok = doc.execCommand("copy"); } catch (e) { ok = false; }
      doc.body.removeChild(ta);
      return ok;
    }
    var nav = root.navigator;
    if (nav && nav.clipboard && typeof nav.clipboard.writeText === "function") {
      try { return nav.clipboard.writeText(text).then(function () { return true; }, function () { return old(); }); } catch (e) { /* fall through */ }
    }
    return Promise.resolve(old());
  }

  function copyText(text) {
    text = String(text);
    if (plugin()) return call("writeClipboard", { text: text }).then(function () { return true; }, function () { return webCopy(text); });
    return webCopy(text);
  }

  function readText() {
    if (plugin()) {
      return call("readClipboard").then(function (r) { return r && typeof r.text === "string" ? r.text : ""; }, function () { return null; });
    }
    var c = root.navigator && root.navigator.clipboard;
    if (!c || typeof c.readText !== "function") return Promise.resolve(null);
    var p;
    try { p = c.readText(); } catch (e) { return Promise.resolve(null); }
    return Promise.resolve(p).then(function (x) { return typeof x === "string" ? x : null; }, function () { return null; });
  }

  // ------------------------------------------------------------------ share and save

  function canShare() {
    if (plugin()) return true;
    var nav = root.navigator;
    return !!(nav && typeof nav.share === "function");
  }

  function shareText(o) {
    o = o || {};
    var text = typeof o.text === "string" ? o.text : "", title = typeof o.title === "string" ? o.title : "";
    var url = typeof o.url === "string" ? o.url : "";
    if (plugin()) {
      return call("shareText", { text: url ? (text ? text + "\n" + url : url) : text, title: title })
        .then(function () { return "shared"; }, function () { return "none"; });
    }
    var nav = root.navigator;
    if (!nav || typeof nav.share !== "function") return Promise.resolve("none");
    var data = {};
    if (text) data.text = text;
    if (title) data.title = title;
    if (url) data.url = url;
    try {
      return Promise.resolve(nav.share(data)).then(function () { return "shared"; }, function (e) {
        return e && e.name === "AbortError" ? "cancelled" : "none";
      });
    } catch (e) { return Promise.resolve("none"); }
  }

  function webSave(name, data, mime, opts) {
    var nav = root.navigator, blob;
    try { blob = new root.Blob([data], { type: mime }); } catch (e) { return Promise.resolve(false); }
    function download() {
      try {
        var url = root.URL.createObjectURL(blob), a = doc.createElement("a");
        a.href = url;
        a.download = name;
        a.rel = "noopener";
        a.style.display = "none";
        doc.body.appendChild(a);
        a.click();
        doc.body.removeChild(a);
        setTimeout(function () { try { root.URL.revokeObjectURL(url); } catch (e) { /* ignore */ } }, 30000);
        return Promise.resolve(true);
      } catch (e) { return Promise.resolve(false); }
    }
    if (opts.share && nav && typeof nav.share === "function" && typeof nav.canShare === "function" && typeof root.File === "function") {
      var file;
      try { file = new root.File([blob], name, { type: mime }); } catch (e) { file = null; }
      if (file && nav.canShare({ files: [file] })) {
        var d = { files: [file] };
        if (typeof opts.text === "string" && opts.text) d.text = opts.text;
        return nav.share(d).then(function () { return true; }, function (e) {
          return e && e.name === "AbortError" ? false : download();
        });
      }
    }
    return download();
  }

  function saveFile(name, data, mime, opts) {
    opts = opts || {};
    name = String(name || "file");
    if (!plugin()) return webSave(name, data, mime, opts);
    var b64 = toBase64(data);
    if (!b64 && data !== "") return Promise.resolve(false);
    if (b64.length > MAX_SHARE * 4 / 3) return Promise.resolve(false);
    if (opts.share) {
      return call("shareFile", { name: name, mime: mime, data: b64, text: typeof opts.text === "string" ? opts.text : "" })
        .then(function (r) { return !r || r.ok !== false; }, function () { return false; });
    }
    return call("saveFile", { name: name, mime: saveMime(name, mime), data: b64 })
      .then(function (r) { return !!(r && r.ok); }, function () { return false; });
  }

  // Several files (the photos of a sheet) with a text, for a chat app: the Android app's share sheet (SlkNative
  // shareFiles, ACTION_SEND_MULTIPLE); a browser's share sheet with files; else each file is downloaded.
  // files: [{name, data: bytes, mime}] -> Promise<"shared" | "cancelled" | "saved" | "none">
  function shareFiles(files, opts) {
    opts = opts || {};
    var list = (Array.isArray(files) ? files : []).filter(function (f) { return f && f.data; });
    if (!list.length) return Promise.resolve("none");
    var text = typeof opts.text === "string" ? opts.text : "";
    if (plugin()) {
      var total = 0, rows = list.map(function (f) {
        var b = toBase64(f.data);
        total += b.length;
        return { name: String(f.name || "file"), mime: String(f.mime || "application/octet-stream"), data: b };
      });
      if (total > MAX_SHARE * 4 / 3) return Promise.resolve("none");
      return call("shareFiles", { files: rows, text: text }).then(function () { return "shared"; }, function () { return "none"; });
    }
    var nav = root.navigator, objs = [];
    if (nav && typeof nav.share === "function" && typeof nav.canShare === "function" && typeof root.File === "function") {
      try { objs = list.map(function (f) { return new root.File([f.data], String(f.name || "file"), { type: f.mime || "application/octet-stream" }); }); } catch (e) { objs = []; }
      var can = false;
      try { can = objs.length > 0 && nav.canShare({ files: objs }); } catch (e) { can = false; }
      if (can) {
        var d = { files: objs };
        if (text) d.text = text;
        try {
          return Promise.resolve(nav.share(d)).then(function () { return "shared"; }, function (e) {
            return e && e.name === "AbortError" ? "cancelled" : downloadAll();
          });
        } catch (e) { return downloadAll(); }
      }
    }
    return downloadAll();
    function downloadAll() {
      var p = Promise.resolve(true);
      list.forEach(function (f) { p = p.then(function () { return webSave(String(f.name || "file"), f.data, f.mime || "application/octet-stream", {}); }); });
      return p.then(function (ok) { return ok ? "saved" : "none"; });
    }
  }

  // the camera's full-size photos the Android app's file chooser leaves in its own folder (F1): deleted; elsewhere
  // nothing to do
  function cleanCaptures() {
    if (!plugin()) return Promise.resolve(false);
    return call("cleanCaptures").then(function () { return true; }, function () { return false; });
  }

  function openUrl(url) {
    url = String(url || "");
    if (!/^https:\/\/[^\s"'<>]+$/.test(url)) return false;
    if (plugin()) { call("openUrl", { url: url }).then(null, function () { /* nothing to open it with */ }); return true; }
    try { root.open(url, "_blank", "noopener"); return true; } catch (e) { return false; }
  }

  var wake = null;
  function keepAwake(on) {
    if (plugin()) return call("keepAwake", { on: !!on }).then(function () { return true; }, function () { return false; });
    var wl = root.navigator && root.navigator.wakeLock;
    if (!on) {
      var w = wake;
      wake = null;
      if (w && typeof w.release === "function") { try { w.release(); } catch (e) { /* already released */ } }
      return Promise.resolve(true);
    }
    if (!wl || typeof wl.request !== "function") return Promise.resolve(false);
    try { return wl.request("screen").then(function (s) { wake = s; return true; }, function () { return false; }); } catch (e) { return Promise.resolve(false); }
  }

  // ------------------------------------------------------------------ printing (Stage 8: Download as PDF)

  function jobOf(name) {
    var s = String(name === null || name === undefined ? "" : name).replace(/[\u0000-\u001f\u007f<>:"\/\\|?*]+/g, " ")
      .replace(/\s+/g, " ").trim().slice(0, 80);
    return s;
  }

  function webPrint(job) {
    if (typeof root.print !== "function") return Promise.resolve(false);
    var old = doc ? doc.title : null;
    try {
      if (doc && job) doc.title = job;
      root.print();
    } catch (e) {
      return Promise.resolve(false);
    } finally {
      // window.print() returns when the dialog closes on a computer; a phone's browser reads the title at once
      if (doc && old !== null) setTimeout(function () { try { doc.title = old; } catch (e) { /* ignore */ } }, 1000);
    }
    return Promise.resolve(true);
  }

  // window.print() does nothing in an Android WebView: inside the app the plugin opens the system's print screen
  function print(name) {
    var job = jobOf(name);
    if (plugin()) return call("print", { name: job || jobOf(doc && doc.title) || "study-loop" }).then(function () { return true; }, function () { return webPrint(job); });
    return webPrint(job);
  }

  // ------------------------------------------------------------------ files, texts and links from other apps

  function toast(text) { try { if (SLK.app && SLK.app.toast) SLK.app.toast(text); } catch (e) { /* not started */ } }

  function linkHash(text) {
    var m = /#(lesson|open)=[^\s"'<>]+/.exec(String(text || ""));
    return m ? m[0] : null;
  }

  function opened(item) {
    if (!item || typeof item !== "object" || !SLK.app) return false;
    if (item.kind === "file") {
      if (item.error) { toast(t(item.error === "too_big" ? "open_big" : "open_bad")); return false; }
      var bytes = fromBase64(item.data);
      if (!bytes || !bytes.length) { toast(t("open_bad")); return false; }
      SLK.app.openBytes(bytes, { shared: true });
      return true;
    }
    var hash = item.kind === "link" || item.kind === "text" ? linkHash(item.kind === "link" ? item.url : item.text) : null;
    if (hash && (item.kind === "link" || String(item.text).trim().length < 4000)) {
      if (root.location.hash === hash) root.location.hash = "";
      root.location.hash = hash;
      return true;
    }
    // another app's text: an answer is shown first and added only after the parent's "Add it" (screens.js)
    if (item.kind === "text" && typeof item.text === "string" && item.text.trim()) { SLK.app.take(item.text, { shared: true }); return true; }
    return false;
  }

  // ------------------------------------------------------------------ the notice of a new release

  function lsGet(k) { try { return root.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { root.localStorage.setItem(k, v); } catch (e) { /* only a convenience */ } }
  function saved() { try { var v = JSON.parse(lsGet(REL) || "null"); return v && typeof v === "object" ? v : {}; } catch (e) { return {}; } }
  function repo() { return SLK.release ? SLK.release.normalizeRepo(SLK.config && SLK.config.repo) : ""; }
  function releaseActive() { return !!(SLK.release && SLK.release.active({ native: isNative(), bundled: bundled(), repo: repo() })); }

  function noticeNow() {
    if (!releaseActive()) return null;
    var s = saved(), n = SLK.release.notice(SLK.version || "", s);
    // "Hide": this version is not shown again (a newer one is)
    return n && s.hidden === n.version ? null : n;
  }
  function hideNotice(version) {
    var s = saved();
    s.hidden = String(version);
    lsSet(REL, JSON.stringify(s));
  }

  function releaseCheck(now) {
    now = typeof now === "number" ? now : Date.now();
    if (!releaseActive() || typeof root.fetch !== "function") return Promise.resolve(null);
    var R = SLK.release, s = saved();
    if (!R.due(s, now)) return Promise.resolve(null);
    if (root.navigator && root.navigator.onLine === false) return Promise.resolve(null);
    var url = R.apiUrl(repo());
    var p;
    // a simple GET: no cookie, no referrer, no header of ours (GitHub sees the address and nothing else)
    try { p = root.fetch(url, { method: "GET", cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer" }); } catch (e) { return Promise.resolve(null); }
    return Promise.resolve(p).then(function (r) {
      if (r.status === 404) { lsSet(REL, JSON.stringify({ checked: now, hidden: s.hidden })); return null; } // no release yet
      if (!r.ok) { lsSet(REL, JSON.stringify({ checked: now, latest: s.latest, hidden: s.hidden })); return null; } // rate limit, server
      return r.text().then(function (text) {
        var x = R.parseLatest(text, repo());
        var keep = { checked: now, latest: x.ok ? { version: x.version, url: x.url } : s.latest };
        if (x.ok && x.apk) keep.latest.apk = x.apk;
        if (s.hidden) keep.hidden = s.hidden;
        lsSet(REL, JSON.stringify(keep));
        var n = noticeNow();
        try { if (n && SLK.app && SLK.app.state && SLK.app.state.view === "home") SLK.app.go("home"); } catch (e) { /* ignore */ }
        return n;
      });
    }).then(null, function () { return null; }); // offline or blocked: silent, tried again at the next opening
  }

  if (SLK.screens && Array.isArray(SLK.screens.cards)) {
    SLK.screens.cards.push(function () {
      var n = noticeNow();
      if (!n) return null;
      // the .apk itself when the release has one (the phone downloads it and offers to install it over this app);
      // else the release page. "Hide" keeps this version off Home.
      return { id: "card-release", title: t("rel_title"),
        text: t("rel_line", { v: SLK.digits && SLK.digits.show ? SLK.digits.show(n.version, "western") : n.version }),
        action: t(n.apk ? "rel_btn" : "rel_page"), onClick: function () { openUrl(n.apk || n.url); },
        hide: t("rel_hide"), onHide: function () { hideNotice(n.version); } };
    });
  }

  // ------------------------------------------------------------------ start-up (after SLK.screens.start)

  function start() {
    if (!isNative()) return;
    var p = plugin();
    if (p) {
      try { if (typeof p.addListener === "function") p.addListener("opened", opened); } catch (e) { /* older app */ }
      call("takeOpened").then(function (r) { if (r && r.item) opened(r.item); }, function () { /* nothing waiting */ });
    }
    setTimeout(function () { releaseCheck(); }, 6000);
  }
  if (doc && typeof doc.addEventListener === "function") {
    var later = function () { setTimeout(start, 0); };
    if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", later);
    else later();
  }

  SLK.native = { isNative: isNative, bundled: bundled, linkBase: linkBase, copyText: copyText, readText: readText,
    canShare: canShare, shareText: shareText, saveFile: saveFile, shareFiles: shareFiles, cleanCaptures: cleanCaptures,
    openUrl: openUrl, keepAwake: keepAwake, print: print,
    lanUrlOk: lanUrlOk, saveMime: saveMime, toBase64: toBase64, fromBase64: fromBase64, opened: opened,
    releaseCheck: releaseCheck, notice: noticeNow, t: t };
})(typeof globalThis !== "undefined" ? globalThis : this);
