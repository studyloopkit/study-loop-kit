/* Study Loop Kit — the one-scan exchange with a laptop on the same Wi-Fi (plan §5.4 "Same Wi-Fi", §11 phase 6;
 * contract §8.4). Pure: no DOM, no clock, no storage (Node-testable: tests/lan.test.mjs). The page part is
 * app/ui/lan.js; the laptop part is `python3 slk.py serve --lan` (tools/slk_lan.py, the twin of the helpers below:
 * same results on tests/fixtures/lan/cases.json).
 *
 * SLK.lan
 *   isPrivate(ip) -> bool                 a dotted IPv4 address in 10/8, 172.16/12 or 192.168/16 only
 *   parsePayload(text) -> {ok, ip, port, token} | {ok: false, error: empty|not_ours|version|address|port|token}
 *                                         what the laptop's QR code holds: "slk-lan:1:<ip>:<port>:<token>"
 *   makePayload(ip, port, token) -> text
 *   normalizeCode(text) -> the 10 letters of a typed code (spaces/dashes dropped, O->0, I/L->1, Arabic digits) | ""
 *   formatCode(code) -> "ABCDE-FGHJK"
 *   parseAddress(text) -> {ip, port} | null      a typed "192.168.1.5:8766" (Arabic digits, http://, a final /; a
 *                                         comma or a dash for the ":" a number keypad lacks)
 *   manual(addressText, codeText) -> {ok, ip, port, token} | {ok: false, error: address|code}
 *   originAllowed(origin, pages, localPort) -> bool   the laptop's rule (kept here for the parity test)
 *   where(location) -> "ok" | "web"        "ok": file://, http:// and the Android app (https://localhost) can reach
 *                                          a laptop; "web": a page from an internet address cannot (mixed content:
 *                                          Chrome refuses http://192.168… from https: the phase 6 browser story)
 *   request(conn, kind, arg) -> {url, init}   kind hello | sync (arg = the file text, or the bytes of a .slksync) |
 *                                         reply (arg = [sync ids])
 *   outcome(kind, status) -> ok | not_ready | expired | wrong_code | wait | too_big | again | refused | bad
 *   remember(conn, nowMs, old?) -> record {ip, port, token, t, sent}     the connection kept for 12 hours
 *   recall(stored, nowMs) -> record | null        a stored record (object or JSON text) still valid now
 *   addSent(record, id) -> record                 the sync ids sent this way (newest first, at most 5)
 *   LIFETIME_MS, HEADER, PREFIX
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};

  var PREFIX = "slk-lan:1:";
  var HEADER = "X-SLK-Token";
  var ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  var CODE_LEN = 10;
  var LIFETIME_MS = 12 * 3600 * 1000;
  var ALLOWED = ["null", "https://localhost"]; // a page opened from a file · the Android app (androidScheme https)
  var MIN_PORT = 1024; // serve --lan never listens below: a browser leaves ":80" out of Host, low ports need root
  var TOKEN = /^[A-Za-z0-9_-]{22,64}$/;
  var SYNC_ID = /^s-[0-9a-z]{4,40}$/;

  function str(v) { return typeof v === "string"; }
  // spaces and direction marks a typed code or address may carry (the same set in tools/slk_lan.py)
  var SPACES = /[\t\n\v\f\r \u00a0\u1680\u2000-\u200f\u2028\u2029\u202f\u205f\u2066-\u2069\u3000\ufeff]/g;
  function western(s) {
    return s.replace(/[\u0660-\u0669]/g, function (c) { return String(c.charCodeAt(0) - 0x660); })
      .replace(/[\u06f0-\u06f9]/g, function (c) { return String(c.charCodeAt(0) - 0x6f0); });
  }

  function octets(ip) {
    if (!str(ip) || !/^(0|[1-9][0-9]{0,2})(\.(0|[1-9][0-9]{0,2})){3}$/.test(ip)) return null;
    var o = ip.split(".").map(Number);
    return o.every(function (n) { return n <= 255; }) ? o : null;
  }

  function isPrivate(ip) {
    var o = octets(ip);
    if (!o) return false;
    return o[0] === 10 || (o[0] === 172 && o[1] >= 16 && o[1] <= 31) || (o[0] === 192 && o[1] === 168);
  }

  function port(text) {
    if (!str(text) || !/^[1-9][0-9]{0,4}$/.test(text)) return null;
    var n = Number(text);
    return n >= MIN_PORT && n <= 65535 ? n : null;
  }

  function makePayload(ip, p, token) { return PREFIX + ip + ":" + p + ":" + token; }

  function parsePayload(text) {
    if (!str(text) || !text.trim()) return { ok: false, error: "empty" };
    var s = text.trim();
    if (s.slice(0, 8).toLowerCase() !== "slk-lan:") return { ok: false, error: "not_ours" };
    var parts = s.split(":");
    if (parts.length !== 5 || parts[1] !== "1") return { ok: false, error: "version" };
    var p = port(parts[3]);
    if (!isPrivate(parts[2])) return { ok: false, error: "address" };
    if (p === null) return { ok: false, error: "port" };
    if (!TOKEN.test(parts[4])) return { ok: false, error: "token" };
    return { ok: true, ip: parts[2], port: p, token: parts[4] };
  }

  function normalizeCode(text) {
    if (!str(text)) return "";
    var s = western(text).replace(SPACES, "").replace(/[\-_.]/g, "").toUpperCase()
      .replace(/O/g, "0").replace(/[IL]/g, "1");
    if (s.length !== CODE_LEN) return "";
    for (var i = 0; i < s.length; i++) if (ALPHABET.indexOf(s.charAt(i)) < 0) return "";
    return s;
  }

  function formatCode(code) { return String(code).slice(0, 5) + "-" + String(code).slice(5); }

  function parseAddress(text) {
    if (!str(text)) return null;
    var s = western(text).replace(SPACES, "").replace(/\u066b/g, ".").replace(/\uff1a/g, ":");
    s = s.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
    // a number keypad often has no ":": a comma (also the Arabic one) or a dash before the port does as well
    s = s.replace(/^([0-9.]+)[,\u060c-]([0-9]+)$/, "$1:$2");
    var m = /^([0-9.]+):([0-9]+)$/.exec(s);
    if (!m || !isPrivate(m[1])) return null;
    var p = port(m[2]);
    return p === null ? null : { ip: m[1], port: p };
  }

  function manual(addressText, codeText) {
    var a = parseAddress(addressText);
    if (!a) return { ok: false, error: "address" };
    var c = normalizeCode(codeText);
    if (!c) return { ok: false, error: "code" };
    return { ok: true, ip: a.ip, port: a.port, token: c };
  }

  function originAllowed(origin, pages, localPort) {
    if (!str(origin)) return false;
    var o = origin.trim().toLowerCase();
    if (ALLOWED.indexOf(o) >= 0) return true;
    if (localPort && (o === "http://127.0.0.1:" + localPort || o === "http://localhost:" + localPort)) return true;
    if (str(pages) && pages.trim()) {
      var m = /^(https?):\/\/([^\/?#\s]+)/i.exec(pages.trim());
      if (m && o === (m[1] + "://" + m[2]).toLowerCase()) return true;
    }
    return false;
  }

  function where(loc) {
    var p = loc && str(loc.protocol) ? loc.protocol : "";
    var h = loc && str(loc.hostname) ? loc.hostname : "";
    if (p === "file:" || p === "http:") return "ok";
    if (p === "https:" && h === "localhost") return "ok";
    return "web";
  }

  function base(conn) { return "http://" + conn.ip + ":" + conn.port; }

  function request(conn, kind, arg) {
    var headers = {};
    headers[HEADER] = conn.token;
    // targetAddressSpace: Chrome's Local Network Access (ignored where unknown)
    var init = { method: "GET", headers: headers, cache: "no-store", credentials: "omit", targetAddressSpace: "local" };
    if (kind === "hello") return { url: base(conn) + "/lan/hello", init: init };
    if (kind === "sync") {
      // the file's text (JSON), or its bytes (a .slksync zip with photos)
      var bytes = arg !== null && typeof arg === "object" && typeof arg.byteLength === "number";
      init.method = "POST";
      headers["Content-Type"] = bytes ? "application/zip" : "application/json";
      init.body = bytes ? arg : String(arg);
      return { url: base(conn) + "/lan/sync", init: init };
    }
    var ids = (Array.isArray(arg) ? arg : [arg]).filter(function (i) { return str(i) && SYNC_ID.test(i); }).slice(0, 10);
    return { url: base(conn) + "/lan/reply?" + ids.map(function (i) { return "id=" + encodeURIComponent(i); }).join("&"), init: init };
  }

  function outcome(kind, status) {
    if (status === 200) return "ok";
    if (status === 204) return kind === "reply" ? "not_ready" : "bad";
    if (status === 410) return "expired";
    if (status === 401) return "wrong_code";
    if (status === 429) return "wait";
    if (status === 413) return "too_big";
    if (status === 409) return "again"; // another file under the same id: sent again with a new one (screens.js)
    if (status === 403 || status === 404) return "refused";
    return "bad";
  }

  function remember(conn, nowMs, old) {
    var sent = old && old.ip === conn.ip && old.port === conn.port && old.token === conn.token && Array.isArray(old.sent) ? old.sent.slice(0, 5) : [];
    return { ip: conn.ip, port: conn.port, token: conn.token, t: nowMs, sent: sent };
  }

  function recall(stored, nowMs) {
    var v = stored;
    if (str(v)) { try { v = JSON.parse(v); } catch (e) { return null; } }
    if (!v || typeof v !== "object" || Array.isArray(v)) return null;
    if (!isPrivate(v.ip) || typeof v.port !== "number" || v.port < MIN_PORT || v.port > 65535 || Math.floor(v.port) !== v.port) return null;
    if (!str(v.token) || !(TOKEN.test(v.token) || normalizeCode(v.token) === v.token)) return null;
    if (typeof v.t !== "number" || !(nowMs - v.t < LIFETIME_MS) || v.t > nowMs + 60000) return null;
    var sent = Array.isArray(v.sent) ? v.sent.filter(function (i) { return str(i) && SYNC_ID.test(i); }).slice(0, 5) : [];
    return { ip: v.ip, port: v.port, token: v.token, t: v.t, sent: sent };
  }

  function addSent(rec, id) {
    var sent = [id].concat((rec.sent || []).filter(function (x) { return x !== id; })).filter(function (i) { return str(i) && SYNC_ID.test(i); }).slice(0, 5);
    return { ip: rec.ip, port: rec.port, token: rec.token, t: rec.t, sent: sent };
  }

  SLK.lan = {
    isPrivate: isPrivate, parsePayload: parsePayload, makePayload: makePayload, normalizeCode: normalizeCode,
    formatCode: formatCode, parseAddress: parseAddress, manual: manual, originAllowed: originAllowed, where: where,
    base: base, request: request, outcome: outcome, remember: remember, recall: recall, addSent: addSent,
    LIFETIME_MS: LIFETIME_MS, HEADER: HEADER, PREFIX: PREFIX, MIN_PORT: MIN_PORT
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
