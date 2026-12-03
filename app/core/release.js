/* Study Loop Kit — the notice of a new release, for the Android app (plan §6, §11 phase 6). Pure: no DOM, no network.
 * Twin of tools/slk_release.py; both run tests/fixtures/release/cases.json (and a parity test compares them).
 *
 * The app's version is SLK.version (app/core/slk.js): the one version string. `python3 slk.py apk` gives it to the
 * Android build as versionName, with versionCode(version) as versionCode; a release is tagged "v<version>".
 *
 * SLK.release.parse(text) -> {major, minor, patch, pre} | null     "1.2.3", "v1.2", "1.2.3-beta.1" (+build ignored)
 * SLK.release.compare(a, b) -> -1 | 0 | 1 | null                   semver order (a pre-release comes before its
 *                                                                  release); null when either is unreadable
 * SLK.release.versionCode(text) -> integer | null                  major*1000000 + minor*1000 + patch (Android's
 *                                                                  versionCode: grows with every release)
 * SLK.release.normalizeRepo(text) -> "owner/name" | ""             same rule as SLK.registry.normalizeRepo
 * SLK.release.apiUrl(repo) -> "https://api.github.com/repos/<repo>/releases/latest" | null
 * SLK.release.parseLatest(text, repo) -> {ok, version, tag, url} | {ok: false, reason}   GitHub's answer; reason
 *       json | shape | draft | tag. The link is the answer's html_url only when it is that repository's release
 *       page, else https://github.com/<repo>/releases/latest (an answer never sends the parent elsewhere).
 * SLK.release.due(saved, now) -> bool       at most once a week: saved = {checked: ms} (a clock set back by more
 *                                            than a day counts as due)
 * SLK.release.notice(current, saved) -> {version, url} | null      a newer release that was found, else null
 * SLK.release.active(ctx) -> bool           ctx {native, bundled, repo}: only the Android app that carries its own
 *                                            copy of the app checks (the hosted web app is always current)
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};

  var WEEK = 7 * 24 * 3600 * 1000, DAY = 24 * 3600 * 1000;
  var VERSION_RE = /^[vV]?([0-9]{1,4})\.([0-9]{1,4})(?:\.([0-9]{1,4}))?(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z.-]*)?$/;
  var REPO_RE = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9._-]{1,100}$/;

  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
  function isNum(v) { return typeof v === "number" && isFinite(v); }

  function parse(text) {
    if (typeof text !== "string" || text.length > 80) return null;
    var m = VERSION_RE.exec(text.trim());
    if (!m) return null;
    var pre = m[4] || "";
    if (pre.length > 40) return null;
    return { major: +m[1], minor: +m[2], patch: m[3] === undefined ? 0 : +m[3], pre: pre };
  }

  function cmpNum(a, b) { return a < b ? -1 : a > b ? 1 : 0; }

  // semver §11: numeric identifiers compare as numbers and come before alphanumeric ones; more fields win a tie
  function cmpPre(a, b) {
    if (a === b) return 0;
    if (!a) return 1;
    if (!b) return -1;
    var x = a.split("."), y = b.split(".");
    for (var i = 0; i < Math.min(x.length, y.length); i++) {
      var nx = /^[0-9]+$/.test(x[i]), ny = /^[0-9]+$/.test(y[i]);
      var c = nx && ny ? cmpNum(+x[i], +y[i]) : nx ? -1 : ny ? 1 : cmpNum(x[i], y[i]);
      if (c) return c;
    }
    return cmpNum(x.length, y.length);
  }

  function compare(a, b) {
    var x = parse(a), y = parse(b);
    if (!x || !y) return null;
    return cmpNum(x.major, y.major) || cmpNum(x.minor, y.minor) || cmpNum(x.patch, y.patch) || cmpPre(x.pre, y.pre);
  }

  function versionCode(text) {
    var v = parse(text);
    if (!v || v.major > 2099 || v.minor > 999 || v.patch > 999) return null;
    return v.major * 1000000 + v.minor * 1000 + v.patch;
  }

  function plainVersion(v) { return v.major + "." + v.minor + "." + v.patch + (v.pre ? "-" + v.pre : ""); }

  function normalizeRepo(text) {
    if (typeof text !== "string") return "";
    var s = text.trim().replace(/^https?:\/\/(www\.)?github\.com\//i, "").replace(/\/+$/, "").replace(/\.git$/, "");
    return REPO_RE.test(s) ? s : "";
  }

  function apiUrl(repo) {
    var r = normalizeRepo(repo);
    return r ? "https://api.github.com/repos/" + r + "/releases/latest" : null;
  }

  function parseLatest(text, repo) {
    var r = normalizeRepo(repo), v;
    if (!r) return { ok: false, reason: "repo" };
    try { v = typeof text === "string" ? JSON.parse(text) : text; } catch (e) { return { ok: false, reason: "json" }; }
    if (!isObj(v) || typeof v.tag_name !== "string") return { ok: false, reason: "shape" };
    if (v.draft === true || v.prerelease === true) return { ok: false, reason: "draft" };
    var p = parse(v.tag_name);
    if (!p) return { ok: false, reason: "tag" };
    var page = "https://github.com/" + r + "/releases/";
    var url = typeof v.html_url === "string" && v.html_url.length <= 300 && /^[\x21-\x7e]+$/.test(v.html_url) &&
      v.html_url.toLowerCase().indexOf(page.toLowerCase()) === 0 ? v.html_url : page + "latest";
    var out = { ok: true, version: plainVersion(p), tag: v.tag_name.trim(), url: url };
    // the release's .apk itself (not a debug build), so the parent's tap downloads the app, not an English page
    var dl = "https://github.com/" + r + "/releases/download/";
    (Array.isArray(v.assets) ? v.assets : []).some(function (a) {
      if (!isObj(a) || typeof a.name !== "string" || typeof a.browser_download_url !== "string") return false;
      var u = a.browser_download_url;
      if (!/\.apk$/i.test(a.name) || /debug/i.test(a.name) || u.length > 300 || !/^[\x21-\x7e]+$/.test(u) ||
        u.toLowerCase().indexOf(dl.toLowerCase()) !== 0 || !/\.apk$/i.test(u)) return false;
      out.apk = u;
      return true;
    });
    return out;
  }

  function due(saved, now) {
    if (!isNum(now)) return false;
    var c = isObj(saved) ? saved.checked : null;
    if (!isNum(c)) return true;
    return now - c >= WEEK || c - now > DAY;
  }

  function notice(current, saved) {
    var L = isObj(saved) && isObj(saved.latest) ? saved.latest : null;
    if (!L || typeof L.version !== "string" || typeof L.url !== "string") return null;
    if (!/^https:\/\/github\.com\//.test(L.url)) return null;
    if (compare(L.version, current) !== 1) return null;
    var n = { version: L.version, url: L.url };
    if (typeof L.apk === "string" && /^https:\/\/github\.com\/[\x21-\x7e]+\.apk$/i.test(L.apk)) n.apk = L.apk;
    return n;
  }

  function active(ctx) {
    return isObj(ctx) && ctx.native === true && ctx.bundled === true && !!normalizeRepo(ctx.repo);
  }

  SLK.release = { WEEK: WEEK, parse: parse, compare: compare, versionCode: versionCode, normalizeRepo: normalizeRepo,
    apiUrl: apiUrl, parseLatest: parseLatest, due: due, notice: notice, active: active };
})(typeof globalThis !== "undefined" ? globalThis : this);
