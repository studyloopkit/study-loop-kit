/* Study Loop Kit — photos of a sheet for the assistant to mark (plan §6 "photos are just photos", §15.1 C4, C5,
 * §15.3 "photo check"). Pure: no DOM, no storage, no clock. The page (app/ui/photos.js) takes the pictures, makes
 * them smaller, keeps them in the device's asset store (SLK.assets) and calls these functions.
 *
 * No text is read here. The check only looks at light, size and sharpness, so a parent can retake a bad picture
 * before leaving the screen; the parent may keep it anyway.
 *
 * SLK.photos.fit(w, h, long = 1600) -> {w, h, scale}     the size a photo is stored at (never larger than taken)
 * SLK.photos.grey(img, long = 800) -> {w, h, g}          img = {width, height, data} (RGBA bytes, ImageData-like,
 *   or {channels: 1} for grey); box-averaged down to `long` px on the long side, 0–255 per pixel
 * SLK.photos.measure(grey) -> {mean, p5, p50, p95, std, sharp}   sharp = variance of the 4-neighbour Laplacian over
 *   the image's own variance (so light and contrast do not change it); percentiles from a 256-bin histogram
 * SLK.photos.check(img, {width, height}) -> {ok, problems: [code], stats}   width/height = the photo's real size when
 *   img is a smaller copy. Codes, in this order: small · dark · bright · blurry (C4)
 * SLK.photos.LIMITS   the thresholds (minShort, minLong, dark, darkTop, bright, blown, sharp)
 *
 * The photo set of a sheet (kept in the sheet record of SLK.store as references only; the bytes live in the asset
 * store under "photo/<sheet id>/<n>" and never in a backup):
 * SLK.photos.ref(sheetId, n, info) -> {n, name: "photos/<sheet id>-<n>.jpg", asset, w, h, size, problems, kept}
 * SLK.photos.cleanRefs(list) -> the valid references only (from a file: names and assets must match the sheet id)
 * SLK.photos.keyText(html, max = 160) -> plain text of a component's answer key (tags out, entities read; a cloze
 *   answer in bold class "…-ans" as «answer»)
 * SLK.photos.readRequest(sheet, waiting, keys, {t, code}) -> the "read" request for the assistant:
 *   {id, kind: "read", lesson, sheet, code, photos: [names], items: [variant ids], key: [{n, item, skill, type,
 *   answer, replaces}], t?}   waiting = the sheet's waiting events (store.sheets.photographed), keys[k] = answer text
 * SLK.photos.arrived(sheet, events) -> ms | null   when the last waiting item of a photographed sheet got its final
 *   mark (a final event that replaces it, or a final mark of the same item at or after it)
 * SLK.photos.sweep(sheets, events, nowMs, days = 7) -> [sheet id]   sheets whose photos may be deleted: every mark
 *   arrived (or the parent marked or left out the rest: sheet.settled) at least `days` ago; a sheet marked by taps
 *   (its photos were never sent) at once; any photo at the latest KEEP_MAX_DAYS after the sheet was sent or made
 * SLK.photos.orphans(sheets, names) -> [asset name]   "photo/…" assets no sheet refers to any more (a forgotten
 *   sheet, a marked one the store trimmed, a reference marked gone)
 * SLK.photos.rows(request, events) -> [{n, item, skill, replaces, mark: {score, max, support} | null}]   a "read"
 *   request's numbers with the newest final mark each one got (null: still waiting)
 * SLK.photos.closeRecord(request, events, requests, nowMs, drop) -> {record, waiting}   the "done" record that closes a
 *   "read" request when the parent marks the rest or leaves it out (drop: its waiting marks hold nothing any more)
 * SLK.photos.toSend(sheets, requests) -> [{sheet, name, asset}]   the photos of sheets whose "read" request is open
 * SLK.photos.shareName(name) -> "<sheet id>-<n>.jpg"   the file name a photo is shared under (as the paste text says)
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};

  var LONG = 1600, QUALITY = 0.8, CHECK_LONG = 800, DAY = 86400000, KEEP_MAX_DAYS = 30;
  // Thresholds, measured on photos of printed sheets taken in a room (gate photos in the Stage 6 notes):
  //   small  = the short side under 700 px or the long side under 1000 px: handwriting cannot be read;
  //   dark   = the middle grey under 70, or even the brightest parts under 110;
  //   bright = even the darkest 5 % above 185 (washed out: no ink shows) or the middle at 250 (blown);
  //   blurry = Laplacian variance under 0.06 of the image's variance on the 800 px copy.
  var LIMITS = { minShort: 700, minLong: 1000, dark: 70, darkTop: 110, bright: 185, blown: 250, sharp: 0.06 };
  var SHEET_ID = /^[a-z][a-z0-9]{0,7}-[a-z0-9]{1,32}$/;

  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
  function str(v) { return typeof v === "string" && v !== ""; }
  function num(v) { return typeof v === "number" && isFinite(v); }

  function fit(w, h, long) {
    long = num(long) && long > 0 ? long : LONG;
    w = num(w) && w > 0 ? w : 1; h = num(h) && h > 0 ? h : 1;
    var s = Math.min(1, long / Math.max(w, h));
    return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)), scale: s };
  }

  // a grey copy, box-averaged so that every source pixel counts once (a plain sample would hide blur)
  function grey(img, long) {
    var W = img.width, H = img.height, d = img.data, ch = img.channels === 1 ? 1 : 4;
    var size = fit(W, H, long || CHECK_LONG), w = size.w, h = size.h;
    var sum = new Float64Array(w * h), cnt = new Float64Array(w * h);
    for (var y = 0; y < H; y++) {
      var ty = Math.min(h - 1, Math.floor(y * h / H)), row = ty * w;
      for (var x = 0; x < W; x++) {
        var i = (y * W + x) * ch, v = ch === 1 ? d[i] : 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        var k = row + Math.min(w - 1, Math.floor(x * w / W));
        sum[k] += v; cnt[k] += 1;
      }
    }
    var g = new Float64Array(w * h);
    for (var j = 0; j < g.length; j++) g[j] = cnt[j] ? sum[j] / cnt[j] : 0;
    return { w: w, h: h, g: g };
  }

  function measure(gr) {
    var g = gr.g, w = gr.w, h = gr.h, n = g.length, hist = new Array(256), i;
    for (i = 0; i < 256; i++) hist[i] = 0;
    var s = 0, s2 = 0;
    for (i = 0; i < n; i++) {
      var v = g[i];
      s += v; s2 += v * v;
      hist[Math.max(0, Math.min(255, Math.round(v)))]++;
    }
    var mean = n ? s / n : 0, vr = n ? Math.max(0, s2 / n - mean * mean) : 0;
    function pct(p) {
      var want = p * n, acc = 0;
      for (var b = 0; b < 256; b++) { acc += hist[b]; if (acc >= want) return b; }
      return 255;
    }
    var ls = 0, ls2 = 0, m = 0;
    for (var y = 1; y < h - 1; y++) {
      for (var x = 1; x < w - 1; x++) {
        var k = y * w + x;
        var lap = 4 * g[k] - g[k - 1] - g[k + 1] - g[k - w] - g[k + w];
        ls += lap; ls2 += lap * lap; m++;
      }
    }
    var lv = m ? Math.max(0, ls2 / m - (ls / m) * (ls / m)) : 0;
    return { mean: r2(mean), p5: pct(0.05), p50: pct(0.5), p95: pct(0.95), std: r2(Math.sqrt(vr)),
      sharp: r4(vr > 25 ? lv / vr : 0) };
  }
  function r2(v) { return Math.round(v * 100) / 100; }
  function r4(v) { return Math.round(v * 10000) / 10000; }

  function check(img, real) {
    if (!isObj(img) || !num(img.width) || !num(img.height) || img.width < 1 || img.height < 1 || !img.data) {
      return { ok: false, problems: ["unreadable"], stats: null };
    }
    real = isObj(real) ? real : {};
    var W = num(real.width) && real.width > 0 ? real.width : img.width;
    var H = num(real.height) && real.height > 0 ? real.height : img.height;
    var st = measure(grey(img, CHECK_LONG)), out = [];
    if (Math.min(W, H) < LIMITS.minShort || Math.max(W, H) < LIMITS.minLong) out.push("small");
    if (st.p50 < LIMITS.dark || st.p95 < LIMITS.darkTop) out.push("dark");
    else if (st.p5 > LIMITS.bright || st.p50 >= LIMITS.blown) out.push("bright");
    // blur says nothing on a page that is too dark or washed out: retaking for the light fixes both
    if (!out.length || (out.length === 1 && out[0] === "small")) { if (st.sharp < LIMITS.sharp) out.push("blurry"); }
    st.width = W; st.height = H;
    return { ok: out.length === 0, problems: out, stats: st };
  }

  // ------------------------------------------------------------------ the photo set of a sheet

  var PROBLEMS = ["small", "dark", "bright", "blurry", "unreadable"];

  function ref(sheetId, n, info) {
    info = isObj(info) ? info : {};
    return {
      n: n, name: "photos/" + sheetId + "-" + n + ".jpg", asset: "photo/" + sheetId + "/" + n,
      w: num(info.w) ? Math.round(info.w) : 0, h: num(info.h) ? Math.round(info.h) : 0,
      size: num(info.size) ? Math.round(info.size) : 0,
      problems: Array.isArray(info.problems) ? info.problems.filter(function (p) { return PROBLEMS.indexOf(p) >= 0; }) : [],
      kept: !!info.kept
    };
  }

  function cleanRefs(list, sheetId) {
    if (!Array.isArray(list) || !str(sheetId) || !SHEET_ID.test(sheetId)) return [];
    var seen = Object.create(null), out = [];
    list.forEach(function (p) {
      if (!isObj(p) || !num(p.n) || p.n < 1 || p.n > 99 || p.n !== Math.floor(p.n) || seen[p.n]) return;
      var r = ref(sheetId, p.n, p);
      if (p.name !== r.name || p.asset !== r.asset) return;
      if (p.gone === true) r.gone = true;
      seen[p.n] = true;
      out.push(r);
    });
    return out.sort(function (a, b) { return a.n - b.n; });
  }

  var ENT = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " " };
  function keyText(html, max) {
    max = num(max) && max > 0 ? max : 160;
    var s = String(html === null || html === undefined ? "" : html);
    s = s.replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, " ")
      // the answers a cloze key shows in bold ("cz-ans"): «…», so the assistant sees what the child had to write
      .replace(/<(b|span|strong)\b[^>]*\bclass="[^"]*-ans\b[^"]*"[^>]*>([^<]*)<\/\1>/gi, "«$2»")
      .replace(/<\s*(br|\/li|\/p|\/div|\/tr|\/h[1-6]|\/dd|\/dt)\b[^>]*>/gi, " · ")
      .replace(/<\/?(td|th|span)\b[^>]*>/gi, " ")
      .replace(/<[^>]*>/g, "")
      .replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, function (all, e) {
        var c = e.charAt(0) === "#" ? parseInt(e.charAt(1) === "x" || e.charAt(1) === "X" ? e.slice(2) : e.slice(1), e.charAt(1) === "x" || e.charAt(1) === "X" ? 16 : 10) : null;
        if (c !== null) return c > 0 && c <= 0x10ffff ? String.fromCodePoint(c) : "";
        return Object.prototype.hasOwnProperty.call(ENT, e.toLowerCase()) ? ENT[e.toLowerCase()] : all;
      })
      .replace(/[‎‏‪-‮⁦-⁩]/g, "")
      .replace(/\s+/g, " ")
      .replace(/( · )+/g, " · ")
      .replace(/^[ ·]+|[ ·]+$/g, "");
    var a = Array.from(s);
    return a.length > max ? a.slice(0, max).join("") + "…" : s;
  }

  function hash12(s) { return SLK.exchange && SLK.exchange.hash12 ? SLK.exchange.hash12(s) : String(s).length.toString(36); }

  function readRequest(sheet, waiting, keys, o) {
    o = isObj(o) ? o : {};
    if (!isObj(sheet) || !str(sheet.id)) return null;
    var items = Array.isArray(sheet.items) ? sheet.items : [];
    var photos = cleanRefs(sheet.photos, sheet.id).filter(function (p) { return !p.gone; });
    var byItem = Object.create(null);
    (Array.isArray(waiting) ? waiting : []).forEach(function (ev) {
      if (isObj(ev) && ev.status === "waiting" && str(ev.item) && str(ev.id) && !byItem[ev.item]) byItem[ev.item] = ev;
    });
    var key = [], list = [];
    items.forEach(function (it, k) {
      if (!isObj(it) || !str(it.item) || !byItem[it.item]) return;
      var row = { n: k + 1, item: it.item, skill: str(it.skill) ? it.skill : null, type: str(it.type) ? it.type : null,
        answer: keyText(Array.isArray(keys) ? keys[k] : "", 400), replaces: byItem[it.item].id };
      key.push(row); list.push(it.item);
    });
    if (!key.length) return null;
    var names = photos.map(function (p) { return p.name; });
    var q = { id: "r-" + hash12("read|" + sheet.id + "|" + names.join(",") + "|" + list.join(",")), kind: "read",
      lesson: str(sheet.lesson) ? sheet.lesson : null, sheet: sheet.id,
      code: str(o.code) ? o.code : (str(sheet.lesson) ? sheet.lesson + " · " : "") + sheet.id,
      photos: names, items: list, key: key };
    if (str(o.t)) q.t = o.t;
    return q;
  }

  function parse(t) { return SLK.evidence && SLK.evidence.parseTime ? SLK.evidence.parseTime(t) : null; }
  function isFinal(ev) { return ev.status === undefined || ev.status === "final"; }

  // the waiting events of a sheet: those its items were given, newest set (a sheet photographed twice keeps the last)
  function waitingOf(sheet, events) {
    var items = Object.create(null);
    (Array.isArray(sheet.items) ? sheet.items : []).forEach(function (it) { if (isObj(it) && str(it.item)) items[it.item] = true; });
    var since = parse(sheet.photographed);
    return (Array.isArray(events) ? events : []).filter(function (ev) {
      if (!isObj(ev) || ev.status !== "waiting" || !items[ev.item]) return false;
      if (str(sheet.lesson) && str(ev.lesson) && ev.lesson !== sheet.lesson && !sheetHasLesson(sheet, ev.lesson)) return false;
      var t = parse(ev.t);
      return since === null || (t !== null && t >= since);
    });
  }
  function sheetHasLesson(sheet, lid) {
    return (Array.isArray(sheet.items) ? sheet.items : []).some(function (it) { return isObj(it) && it.lesson === lid; });
  }

  function arrived(sheet, events) {
    if (!isObj(sheet) || sheet.status !== "photos") return null;
    var waits = waitingOf(sheet, events);
    if (!waits.length) return null;
    var last = null;
    for (var i = 0; i < waits.length; i++) {
      var w = waits[i], wt = parse(w.t), best = null;
      events.forEach(function (ev) {
        if (!isObj(ev) || !isFinal(ev)) return;
        var t = parse(ev.t);
        if (t === null) return;
        if (ev.replaces === w.id || (ev.item === w.item && ev.lesson === w.lesson && wt !== null && t >= wt)) {
          if (best === null || t < best) best = t;
        }
      });
      if (best === null) return null;
      if (last === null || best > last) last = best;
    }
    return last;
  }

  function sweep(sheets, events, nowMs, days) {
    days = num(days) && days >= 0 ? days : 7;
    var out = [];
    (Array.isArray(sheets) ? sheets : []).forEach(function (s) {
      if (!isObj(s) || !str(s.id)) return;
      var refs = cleanRefs(s.photos, s.id).filter(function (p) { return !p.gone; });
      if (!refs.length) return;
      // marked by taps: the photos were never sent and nobody needs them
      if (s.status === "marked") { out.push(s.id); return; }
      var t = s.status === "photos" ? arrived(s, events) : null, settled = parse(s.settled);
      if (t === null && s.status === "photos" && settled !== null) t = settled;
      if (t !== null && nowMs - t >= days * DAY) { out.push(s.id); return; }
      // nothing is kept for ever: an item nobody could read, a sheet never sent
      var since = parse(s.status === "photos" ? s.photographed : s.created);
      if (since !== null && nowMs - since >= KEEP_MAX_DAYS * DAY) out.push(s.id);
    });
    return out;
  }

  function orphans(sheets, names) {
    var live = Object.create(null);
    (Array.isArray(sheets) ? sheets : []).forEach(function (s) {
      if (!isObj(s) || !str(s.id)) return;
      cleanRefs(s.photos, s.id).forEach(function (p) { if (!p.gone) live[p.asset] = true; });
    });
    return (Array.isArray(names) ? names : []).filter(function (n) {
      return str(n) && n.slice(0, 6) === "photo/" && !live[n];
    });
  }

  function rows(q, events) {
    if (!isObj(q) || !Array.isArray(q.key)) return [];
    var evs = (Array.isArray(events) ? events : []).filter(isObj), byId = Object.create(null);
    evs.forEach(function (ev) { if (str(ev.id)) byId[ev.id] = ev; });
    return q.key.filter(isObj).map(function (row) {
      var w = str(row.replaces) ? byId[row.replaces] : null, wt = w ? parse(w.t) : null, best = null, bt = null;
      evs.forEach(function (ev) {
        if (!isFinal(ev)) return;
        var t = parse(ev.t);
        if (t === null) return;
        var hit = (str(row.replaces) && ev.replaces === row.replaces) ||
          (ev.item === row.item && (!q.lesson || ev.lesson === q.lesson) && wt !== null && t >= wt);
        if (hit && (bt === null || t >= bt)) { best = ev; bt = t; }
      });
      return { n: row.n, item: row.item, skill: row.skill || null, replaces: row.replaces || null,
        mark: best ? { score: best.score, max: best.max, support: best.support || "none" } : null };
    });
  }

  // The parent marks the numbers nobody could read, or leaves them out (Home): the sheet's "read" request is closed
  // by a "done" record like an answer's (so another phone's file never reopens it). drop: its waiting marks then
  // hold nothing in the scheduler. The record's time is the last answer's (the assistant's digest counts answers
  // "since your last reply"). -> {record, waiting: rows still without a mark}
  function closeRecord(q, events, requests, nowMs, drop) {
    var waiting = rows(q, events).filter(function (r) { return !r.mark && r.replaces; }), last = null;
    (Array.isArray(requests) ? requests : []).forEach(function (d) {
      if (isObj(d) && d.kind === "done") { var x = parse(d.t); if (x !== null && (last === null || x > last)) last = x; }
    });
    var at = last !== null ? last : parse(q.t) !== null ? parse(q.t) : nowMs;
    var rec = { id: "r-" + hash12("closed|" + q.id), kind: "done", reply: "parent:" + q.id, by: "parent", in_reply_to: null,
      closed: [{ id: q.id, kind: "read", lesson: q.lesson || null, skill: null }], note: null, notes: [],
      t: SLK.evidence.fmtTime(at) };
    if (drop) rec.dropped = waiting.map(function (r) { return r.replaces; });
    return { record: rec, waiting: waiting };
  }

  function shareName(name) { return String(name || "").replace(/^photos\//, ""); }

  function toSend(sheets, requests) {
    var open = Object.create(null);
    (Array.isArray(requests) ? requests : []).forEach(function (q) { if (isObj(q) && q.kind === "read" && str(q.sheet)) open[q.sheet] = true; });
    var out = [];
    (Array.isArray(sheets) ? sheets : []).forEach(function (s) {
      if (!isObj(s) || !open[s.id]) return;
      cleanRefs(s.photos, s.id).forEach(function (p) { if (!p.gone) out.push({ sheet: s.id, name: p.name, asset: p.asset }); });
    });
    return out;
  }

  SLK.photos = {
    LONG: LONG, QUALITY: QUALITY, CHECK_LONG: CHECK_LONG, LIMITS: LIMITS, PROBLEMS: PROBLEMS,
    fit: fit, grey: grey, measure: measure, check: check,
    ref: ref, cleanRefs: cleanRefs, keyText: keyText, readRequest: readRequest, waitingOf: waitingOf,
    arrived: arrived, sweep: sweep, orphans: orphans, rows: rows, closeRecord: closeRecord, toSend: toSend, shareName: shareName,
    KEEP_MAX_DAYS: KEEP_MAX_DAYS
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
