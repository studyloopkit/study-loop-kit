/* Study Loop Kit — photos of a sheet instead of taps (plan §6, §15.1 C4, C5; §15.2 Marking card). DOM code over the
 * pure SLK.photos (app/core/photos.js), the device's asset store (SLK.assets) and the running app (SLK.app).
 *
 * On the marking card, "Add photos instead" opens this panel: take or choose photos (camera first on a phone), each
 * made smaller on the device (long side 1600 px, JPEG 0.8) and kept in the asset store as "photo/<sheet id>/<n>";
 * the sheet keeps references only (store.sheets.photos), so a backup never carries the pictures. Each photo is
 * checked for light, size and sharpness (no text is read); a bad one shows what is wrong with Retake and Remove,
 * and "Retake?" is asked before leaving the screen (C4); the parent may keep it anyway.
 * "Send the photos to my assistant": every item of the sheet becomes a waiting mark (store.sheets.photographed:
 * the scheduler practises the other skills meanwhile, C5), a "read" request with the answer key is kept, then the
 * app's Send runs (the laptop's when connected): the text is copied and the share sheet gets the photos with it,
 * with one line saying to attach the photos; the laptop gets one .slksync (sync.json + photos/…).
 * Photos of a sheet whose marks all came back are deleted 7 days later (sweep, run when Home is drawn).
 *
 * SLK.photoUi.panel(host, sheetId)          draws the panel into host (the marking card)
 * SLK.photoUi.blockLeave(sheetId, proceed)  true when a bad photo still waits for Retake / Keep (the question is shown)
 * SLK.photoUi.attach(sendResult) -> null | {n, done: Promise<"shared"|"saved"|"none">}   called by Send: the
 *   share sheet with the photos (pictures) and the text; a computer without one downloads the photos
 * SLK.photoUi.attachLine(sentId) -> text | null   the line for "Paste the answer" after a send with photos
 * SLK.photoUi.sweep(nowMs) -> Promise<n>    deletes the photos SLK.photos.sweep names, and photos no sheet refers to
 * SLK.photoUi.forget(sheetId)               "Forget this sheet": its photos go at once
 * SLK.photoUi.homeCards(asks, nowMs) -> [<section>]   Home: photos waiting for marks; numbers nobody could read with
 *   Mark them myself / Leave them out (leaveOut(requestId), markSelf(requestId))
 * SLK.photoUi.resultBox(readRequests) -> <div> | null   after an answer: each number's mark, or "not read yet"
 * SLK.photoUi.shrink(file) -> Promise<{bytes, w, h, problems, stats}>   (exposed for browser checks)
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  var doc = root.document;
  var SENT = "slk.ui.photos-sent";
  var U = { store: null, open: null };

  function app() { return SLK.app; }
  function t(k, v) { return SLK.i18n.t(app().lang(), k, v, app().g()); }
  function num(s) { return SLK.digits.show(String(s), "western"); }
  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }

  function h(tag, a, kids) {
    var n = doc.createElement(tag);
    if (typeof a === "string") n.className = a;
    else if (a) {
      if (a.cls) n.className = a.cls;
      if (a.id) n.id = a.id;
      if (a.text !== undefined && a.text !== null) n.textContent = a.text;
      if (a.attrs) Object.keys(a.attrs).forEach(function (k) { n.setAttribute(k, a.attrs[k]); });
      if (a.on) Object.keys(a.on).forEach(function (k) { n.addEventListener(k, a.on[k]); });
      if (a.hidden) n.hidden = true;
    }
    if (tag === "button") n.type = "button";
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === "string" ? doc.createTextNode(c) : c); });
    return n;
  }
  function btn(text, cls, onClick, id) { return h("button", { cls: "btn " + (cls || ""), text: text, id: id, on: { click: onClick } }); }

  function assets() {
    if (!U.store) {
      var f = null;
      try { f = root.indexedDB || null; } catch (e) { f = null; }
      U.store = SLK.assets.open(f ? SLK.assets.idb(f) : null);
    }
    return U.store;
  }

  // ------------------------------------------------------------------ one photo: decode, make smaller, check

  function decode(file) {
    function viaImg() {
      return new Promise(function (res, rej) {
        var url = root.URL.createObjectURL(file), img = new root.Image();
        img.onload = function () { res({ src: img, w: img.naturalWidth, h: img.naturalHeight, close: function () { root.URL.revokeObjectURL(url); } }); };
        img.onerror = function () { root.URL.revokeObjectURL(url); rej(new Error("decode")); };
        img.src = url;
      });
    }
    if (typeof root.createImageBitmap === "function") {
      var p;
      try { p = root.createImageBitmap(file, { imageOrientation: "from-image" }); } catch (e) { return viaImg(); }
      return p.then(function (b) { return { src: b, w: b.width, h: b.height, close: function () { if (b.close) b.close(); } }; }, viaImg);
    }
    return viaImg();
  }

  function toBytes(canvas) {
    return new Promise(function (res, rej) {
      canvas.toBlob(function (blob) {
        if (!blob) { rej(new Error("encode")); return; }
        if (typeof blob.arrayBuffer === "function") blob.arrayBuffer().then(function (b) { res(new Uint8Array(b)); }, rej);
        else {
          var fr = new root.FileReader();
          fr.onload = function () { res(new Uint8Array(fr.result)); };
          fr.onerror = function () { rej(fr.error); };
          fr.readAsArrayBuffer(blob);
        }
      }, "image/jpeg", SLK.photos.QUALITY);
    });
  }

  function shrink(file) {
    return decode(file).then(function (d) {
      var P = SLK.photos, size = P.fit(d.w, d.h, P.LONG), c = doc.createElement("canvas");
      c.width = size.w; c.height = size.h;
      var x = c.getContext("2d");
      x.fillStyle = "#fff";
      x.fillRect(0, 0, size.w, size.h);
      x.drawImage(d.src, 0, 0, size.w, size.h);
      d.close();
      var cs = P.fit(size.w, size.h, P.CHECK_LONG), c2 = doc.createElement("canvas");
      c2.width = cs.w; c2.height = cs.h;
      var x2 = c2.getContext("2d");
      x2.drawImage(c, 0, 0, cs.w, cs.h);
      var res = P.check(x2.getImageData(0, 0, cs.w, cs.h), { width: d.w, height: d.h });
      return toBytes(c).then(function (bytes) { return { bytes: bytes, w: size.w, h: size.h, problems: res.problems, stats: res.stats }; });
    });
  }

  // ------------------------------------------------------------------ the panel on the marking card

  function sheetOf(id) { var st = app().store(); return st ? st.sheets.get(id) : null; }
  function refsOf(id) { var s = sheetOf(id); return s ? SLK.photos.cleanRefs(s.photos, s.id).filter(function (p) { return !p.gone; }) : []; }
  function saveRefs(id, refs) { app().store().sheets.photos(id, refs); }
  function words(problems) { return problems.map(function (p) { return t("ph_" + p); }).join(" · "); }
  function waitingProblem(id) { return refsOf(id).filter(function (r) { return r.problems.length && !r.kept; })[0] || null; }

  function panel(host, id) {
    host.textContent = "";
    var sheet = sheetOf(id);
    if (!sheet) return;
    var box = h("section", { cls: "card ph-panel", attrs: { "data-sheet": id } });
    // two ways in (F18): "Take a photo" opens the camera (capture: one photo a trip), "Choose photos" the gallery or
    // files (several at once: a photo taken before, or received in a chat). A phone's browser and the Android app
    // open the camera directly when capture is set, so the two never share one button.
    var input = h("input", { cls: "file-input ph-input", attrs: { type: "file", accept: "image/*",
      tabindex: "-1", "aria-hidden": "true" } });
    function pick(camera) {
      input.value = "";
      if (camera) { input.setAttribute("capture", "environment"); input.removeAttribute("multiple"); }
      else { input.removeAttribute("capture"); input.setAttribute("multiple", ""); }
      input.click();
    }
    var list = h("ol", { cls: "ph-list" });
    var msg = h("p", { cls: "error ph-msg", attrs: { role: "status" }, hidden: true });
    var ask = h("div", { cls: "confirm ph-confirm", hidden: true });
    var sendBtn = btn(t("ph_send"), "btn-primary btn-big", function () { trySend(); }, "btn-ph-send");
    var state = { retake: null, tapsOk: false };
    U.open = { id: id, ask: askBox, retake: retake };

    function say(text) { msg.textContent = text || ""; msg.hidden = !text; }
    function askBox(question, buttons) {
      ask.textContent = "";
      ask.appendChild(h("p", { text: question }));
      ask.appendChild(h("div", "row", buttons));
      ask.hidden = false;
      if (ask.scrollIntoView) { try { ask.scrollIntoView({ block: "nearest" }); } catch (e) { /* ignore */ } }
    }
    function retake(n) {
      ask.hidden = true;
      state.retake = n;
      pick(true);
    }
    function draw() {
      var refs = refsOf(id);
      list.textContent = "";
      refs.forEach(function (r) {
        var img = h("img", { cls: "ph-thumb", attrs: { alt: t("ph_page", { n: r.n }), width: "96", height: "128" } });
        assets().ready.then(function () { return assets().get(r.asset); }).then(function (got) {
          if (!got) return;
          try { img.src = root.URL.createObjectURL(new root.Blob([got.bytes], { type: "image/jpeg" })); } catch (e) { /* no preview */ }
        });
        var bad = r.problems.length > 0;
        list.appendChild(h("li", { cls: "ph-row" + (bad && !r.kept ? " ph-bad" : ""), attrs: { "data-n": String(r.n), "data-problems": r.problems.join(" ") } }, [
          img,
          h("div", "ph-info", [
            h("p", { cls: "ph-name", text: num(t("ph_page", { n: r.n })) }),
            h("p", { cls: bad && !r.kept ? "ph-state error" : "ph-state muted", text: bad ? words(r.problems) + (r.kept ? " · " + t("ph_kept") : "") : t("ph_ok") }),
            h("div", "row", [
              btn(t("ph_retake"), "btn-small" + (bad ? " btn-primary" : ""), function () { retake(r.n); }, null),
              btn(t("ph_remove"), "btn-small btn-quiet", function () {
                assets().remove(r.asset);
                saveRefs(id, refsOf(id).filter(function (x) { return x.n !== r.n; }));
                draw();
              }, null)
            ])
          ])
        ]));
      });
      sendBtn.disabled = !refs.length;
    }
    function nextN() { return refsOf(id).reduce(function (m, r) { return Math.max(m, r.n); }, 0) + 1; }
    function addFiles(files) {
      var p = Promise.resolve(), n0 = state.retake;
      state.retake = null;
      files.forEach(function (file, k) {
        p = p.then(function () {
          if (n0 === null && nextN() > 99) return;
          var n = n0 !== null && k === 0 ? n0 : nextN();
          say(t("ph_busy"));
          return shrink(file).then(function (r) {
            var name = SLK.photos.ref(id, n).asset;
            return assets().ready.then(function () { return assets().put(name, r.bytes, { type: "image/jpeg", meta: { sheet: id } }); }).then(function (w) {
              if (!w.ok) { say(t("ph_full")); return; }
              var refs = refsOf(id).filter(function (x) { return x.n !== n; });
              refs.push(SLK.photos.ref(id, n, { w: r.w, h: r.h, size: r.bytes.length, problems: r.problems }));
              saveRefs(id, refs);
              say("");
            });
          }, function () {
            var refs = refsOf(id).filter(function (x) { return x.n !== n; });
            refs.push(SLK.photos.ref(id, n, { problems: ["unreadable"] }));
            saveRefs(id, refs);
            say("");
          });
        });
      });
      // the camera's own full-size file (Android app) is deleted as soon as the smaller copy is kept (F1)
      return p.then(function () { cleanCaptures(); draw(); }, function () { cleanCaptures(); say(t("ph_full")); draw(); });
    }
    input.addEventListener("change", function () {
      var files = Array.prototype.slice.call(input.files || []);
      if (files.length) addFiles(files);
    });
    function trySend() {
      var bad = waitingProblem(id);
      if (bad) {
        askBox(num(t("ph_retake_q", { n: bad.n, p: words(bad.problems) })), [
          btn(t("ph_retake"), "btn-primary", function () { retake(bad.n); }, "btn-ph-retake"),
          btn(t("ph_keep"), "", function () { keep(bad.n); trySend(); }, "btn-ph-keep")
        ]);
        return;
      }
      var s = sheetOf(id);
      if (s && Array.isArray(s.marks) && s.marks.some(Boolean) && !state.tapsOk) {
        // F24: the taps are not lost without a choice: Cancel keeps them (a second tap on "Add photos instead"
        // goes back to tapping)
        askBox(t("ph_taps_q"), [btn(t("ph_taps_yes"), "btn-primary", function () { state.tapsOk = true; ask.hidden = true; trySend(); }, "btn-ph-taps"),
          btn(t("ph_taps_no"), "", function () { ask.hidden = true; }, "btn-ph-taps-no")]);
        return;
      }
      finish(id);
    }
    box.appendChild(h("h2", { cls: "card-title", text: t("ph_title") }));
    box.appendChild(h("p", { cls: "muted", text: t("ph_how") }));
    box.appendChild(input);
    box.appendChild(h("div", "row ph-ways", [
      btn(t("ph_take"), "btn-wide", function () { state.retake = null; pick(true); }, "btn-ph-take"),
      btn(t("ph_choose"), "btn-wide", function () { state.retake = null; pick(false); }, "btn-ph-choose")
    ]));
    box.appendChild(list);
    box.appendChild(msg);
    box.appendChild(ask);
    box.appendChild(h("p", { cls: "muted ph-days", text: num(t("ph_keep_days")) }));
    box.appendChild(sendBtn);
    host.appendChild(box);
    draw();
  }

  function keep(n) {
    var id = U.open && U.open.id;
    if (!id) return;
    saveRefs(id, refsOf(id).map(function (r) { if (r.n === n) r.kept = true; return r; }));
    var row = doc.querySelector(".ph-panel .ph-row[data-n=\"" + n + "\"]");
    if (row) { row.classList.remove("ph-bad"); var st = row.querySelector(".ph-state"); if (st) { st.className = "ph-state muted"; st.textContent += " · " + t("ph_kept"); } }
  }

  // C4: before leaving the screen, a photo that looks bad is offered for a retake once more
  function blockLeave(id, proceed) {
    if (!U.open || U.open.id !== id) return false;
    var bad = waitingProblem(id);
    if (!bad) return false;
    U.open.ask(num(t("ph_retake_q", { n: bad.n, p: words(bad.problems) })), [
      btn(t("ph_retake"), "btn-primary", function () { U.open.retake(bad.n); }, "btn-ph-retake"),
      btn(t("ph_keep"), "", function () { keep(bad.n); if (!blockLeave(id, proceed)) { U.open = null; proceed(); } }, "btn-ph-keep")
    ]);
    return true;
  }

  // the answer key of each item, as plain text for the assistant (the component's own key, tags removed)
  function keysOf(sheet) {
    var st = app().store(), lessons = Object.create(null);
    return sheet.items.map(function (it, k) {
      if (!isObj(it)) return "";
      var lid = it.lesson || sheet.lesson;
      if (!(lid in lessons)) lessons[lid] = lid ? st.lessons.get(lid) : null;
      var L = lessons[lid];
      if (!L) return "";
      var v = SLK.ui.variantFor(L, SLK.ui.splitRef(it.item)), comp = v && SLK.components[v.type];
      if (!comp || !comp.paper || typeof comp.paper.key !== "function") return "";
      try {
        return comp.paper.key(v, SLK.kit.ctx({ lang: L.lang, dir: L.dir, digits: L.digits, g: app().g(), number: k + 1 }));
      } catch (e) { return ""; }
    });
  }

  function finish(id) {
    var st = app().store(), ms = Date.now(), sheet = st.sheets.get(id);
    if (!sheet) return;
    var refs = refsOf(id);
    var r = st.sheets.photographed(id, ms, { photos: refs });
    if (!r.ok && r.error !== "marked") { app().toast(t("oops")); return; }
    var q = SLK.photos.readRequest(st.sheets.get(id), r.events, keysOf(sheet), { t: SLK.evidence.fmtTime(ms) });
    if (q) st.requests.add(q);
    U.open = null;
    // connected to the laptop on the same Wi-Fi: the photos go there (F14); else the chat's share sheet
    if (typeof app().lanOn === "function" && app().lanOn() && typeof app().sendLan === "function") app().sendLan();
    else app().send();
  }

  // ------------------------------------------------------------------ Send with photos

  function sentNote(v) {
    try { if (v === undefined) { var x = JSON.parse(root.localStorage.getItem(SENT) || "null"); return isObj(x) ? x : null; } } catch (e) { return null; }
    try { if (v) root.localStorage.setItem(SENT, JSON.stringify(v)); else root.localStorage.removeItem(SENT); } catch (e) { /* memory only */ }
    return v;
  }

  // The chat route (F12, F22): the share sheet gets the photos as pictures (a chat app takes JPEG photos; it rarely
  // opens a .slksync zip) with the text; inside the Android app through SLK.native.shareFiles; a computer without a
  // share sheet downloads the photos. The .slksync with the photos is for the laptop ("Send to the laptop", or
  // "Save to a file" on the paste card), never pushed into a chat.
  // -> null | {n, done: Promise<"shared" | "saved" | "none">}
  function attach(res) {
    var st = app().store();
    if (!st || !res || !res.sync) return null;
    var list = SLK.photos.toSend(st.sheets.list(), res.sync.requests);
    if (!list.length) return null;
    var done = assets().ready.then(function () {
      return Promise.all(list.map(function (p) { return assets().get(p.asset).then(function (g) { return g ? [p.name, g.bytes] : null; }); }));
    }).then(function (rows) {
      var got = rows.filter(Boolean).map(function (x) { return { name: SLK.photos.shareName(x[0]), data: x[1], mime: "image/jpeg" }; });
      if (!got.length) return "none";
      return SLK.native.shareFiles(got, { text: res.paste }).then(function (how) {
        sentNote({ id: res.sync.id, n: got.length, how: how });
        return how;
      });
    }).then(null, function () { return "none"; });
    sentNote({ id: res.sync.id, n: list.length, how: "shared" });
    return { n: list.length, done: done };
  }

  function attachLine(sentId) {
    var n = sentNote();
    if (!n || n.id !== sentId) return null;
    return num(t(n.how === "saved" ? "ph_attach_saved" : "ph_attach_short", { n: n.n }));
  }

  // the camera's full-size photo the Android app keeps for the file chooser (with the camera's EXIF): deleted once
  // the smaller copy is in the asset store (F1); nothing to do in a browser
  function cleanCaptures() {
    try { if (SLK.native && typeof SLK.native.cleanCaptures === "function") SLK.native.cleanCaptures(); } catch (e) { /* older app */ }
  }

  function sweep(ms) {
    var st = app() && app().store();
    if (!st || !SLK.photos) return Promise.resolve(0);
    var list = st.sheets.list(), ids = SLK.photos.sweep(list, st.events.list(), ms);
    return assets().ready.then(function () {
      return Promise.all(ids.map(function (id) {
        return assets().removePrefix("photo/" + id + "/").then(function () {
          var s = st.sheets.get(id);
          if (s) st.sheets.photos(id, SLK.photos.cleanRefs(s.photos, id).map(function (r) { r.gone = true; return r; }));
        });
      })).then(function () {
        // photos no sheet refers to any more: a forgotten sheet, a marked one the store let go (F2)
        var names = assets().list("photo/").map(function (x) { return x.name; });
        var gone = SLK.photos.orphans(st.sheets.list(), names);
        return Promise.all(gone.map(function (n) { return assets().remove(n); })).then(function () { return ids.length + gone.length; });
      });
    }).then(null, function () { return 0; });
  }

  // "Forget this sheet": its photos go at once
  function forget(id) {
    if (!/^[a-z][a-z0-9]{0,7}-[a-z0-9]{1,32}$/.test(String(id))) return Promise.resolve(false);
    if (U.open && U.open.id === id) U.open = null;
    return assets().ready.then(function () { return assets().removePrefix("photo/" + id + "/"); }).then(function () { return true; }, function () { return false; });
  }

  // ------------------------------------------------------------------ Home: photos waiting, numbers nobody could read

  function sheetDay(q) {
    var ms = SLK.evidence.parseTime(q && q.t);
    if (ms === null) return null;
    var tz = SLK.ui.tzAt(ms), today = SLK.scheduler.localDay(Date.now(), SLK.ui.tzAt(Date.now()));
    return SLK.ui.dayWords(SLK.scheduler.localDay(ms, tz), today, app().lang(), function (k, v) { return t(k, v); });
  }
  function numList(ns) { return ns.map(function (n) { return num(n); }).join(app().lang() === "ar" ? "، " : ", "); }

  // F15, F16: one card per photographed sheet whose marks have not all come back. Before any mark: "Photos are waiting
  // for your assistant's marks" and the numbers. After an answer that left numbers unread: which ones, with "Mark them
  // myself" (a small marking card with those numbers) and "Leave them out" (they stay unmarked; the photos are
  // deleted 7 days later).
  function homeCards(asks, ms) {
    var st = app().store();
    if (!st) return [];
    var stored = Object.create(null);
    st.requests.list().forEach(function (q) { if (isObj(q) && q.kind === "read" && q.id) stored[q.id] = q; });
    var events = null, out = [];
    (asks || []).forEach(function (q) {
      if (!isObj(q) || q.kind !== "read" || !Array.isArray(q.key) || !q.key.length) return;
      var full = stored[q.id] || q;
      if (events === null) events = st.events.list();
      var rows = SLK.photos.rows(full, events), waiting = rows.filter(function (r) { return !r.mark; });
      if (!waiting.length) return;
      var partial = rows.length > waiting.length, ns = waiting.map(function (r) { return r.n; });
      var L = q.lesson ? st.lessons.get(q.lesson) : null, day = sheetDay(full);
      var card = h("section", { cls: "card home-card card-photos" + (partial ? " card-photos-unread" : ""),
        attrs: { "data-request": q.id, "data-sheet": q.sheet || "" } }, [
        h("h2", { cls: "card-title", text: partial ? t("ph_unread_title") : t("ph_waiting") }),
        L ? h("p", { cls: "card-line", text: L.title || L.id, attrs: { dir: L.dir || "auto", lang: L.lang || "" } }) : null,
        h("p", { cls: "muted", text: partial ? num(t(ns.length === 1 ? "ph_unread_line1" : "ph_unread_line", { l: numList(ns) })) :
          num(t("ph_waiting_line", { d: day || "", l: numList(ns) })) }),
        h("div", "row", [
          btn(t("ph_mark_self"), partial ? "btn-primary" : "btn-small", function () { markSelf(q.id, ms); }, "btn-ph-self"),
          partial ? btn(t("ph_leave_out"), "btn-small btn-quiet", function () { leaveOut(q.id, ms); }, "btn-ph-leave") : null
        ])
      ]);
      out.push(card);
    });
    return out;
  }

  // closes a sheet's "read" request for the numbers left (SLK.photos.closeRecord) and settles the sheet (its photos
  // go 7 days later)
  function closeRead(q, ms, drop) {
    var st = app().store(), c = SLK.photos.closeRecord(q, st.events.list(), st.requests.list(), ms, drop);
    st.requests.add(c.record);
    st.requests.remove(q.id);
    if (q.sheet) st.sheets.settle(q.sheet, ms);
    return c.waiting;
  }
  function storedRead(id) {
    return app().store().requests.list().filter(function (q) { return isObj(q) && q.kind === "read" && q.id === id; })[0] || null;
  }
  function leaveOut(id, ms) {
    var q = storedRead(id);
    if (!q) { app().go("home"); return; }
    var w = closeRead(q, ms || Date.now(), true);
    app().go("home");
    app().toast(num(t(w.length === 1 ? "ph_left_toast1" : "ph_left_toast", { l: numList(w.map(function (r) { return r.n; })) })));
  }
  function markSelf(id, ms) {
    var st = app().store(), q = storedRead(id);
    if (!q) { app().go("home"); return; }
    var sheet = q.sheet ? st.sheets.get(q.sheet) : null, events = st.events.list();
    var left = SLK.photos.rows(q, events).filter(function (r) { return !r.mark; });
    var byItem = Object.create(null);
    if (sheet) sheet.items.forEach(function (it) { if (isObj(it) && it.item) byItem[it.item] = it; });
    var items = left.map(function (r) {
      var it = byItem[r.item] ? JSON.parse(JSON.stringify(byItem[r.item])) : { item: r.item, skill: r.skill, lesson: q.lesson };
      if (!it.lesson && q.lesson) it.lesson = q.lesson;
      it.n = r.n; // the number on the paper
      return it;
    }).filter(function (it) { return it.item && it.skill; });
    if (!items.length) { app().go("home"); return; }
    var add = st.sheets.add({ recipe: sheet && sheet.recipe ? sheet.recipe : "check", lesson: q.lesson || undefined, items: items,
      from: q.sheet || null }, ms || Date.now());
    if (!add.ok) { app().toast(t("oops")); return; }
    closeRead(q, ms || Date.now(), false); // the taps will mark them (a final mark replaces each waiting one)
    app().openMark(add.sheet.id);
  }

  // F20: after an answer, the numbers of each photographed sheet it touched: the mark, or "not read yet"
  function resultBox(reads) {
    var st = app().store(), events = st.events.list(), boxes = [];
    (reads || []).forEach(function (q) {
      var rows = SLK.photos.rows(q, events);
      if (!rows.some(function (r) { return r.mark; })) return;
      var ul = h("ul", { cls: "ph-marks", attrs: { "data-request": q.id } });
      rows.forEach(function (r) {
        var m = r.mark, cls = !m ? "ph-m-wait" : m.score <= 0 ? "ph-m-wrong" : m.score < m.max ? "ph-m-half" : "ph-m-right";
        var sign = !m ? "…" : m.score <= 0 ? "✗" : m.score < m.max ? "½" : "✓";
        var text = !m ? t("ph_not_read") : num(m.score + "/" + m.max) + (m.support === "read_aloud" ? " · " + t("chip_read") :
          m.support === "oral_only" ? " · " + t("chip_oral") : "");
        ul.appendChild(h("li", { cls: "ph-m " + cls, attrs: { "data-n": String(r.n) } }, [
          h("span", { cls: "ph-m-n", text: num(r.n) }), h("span", { cls: "ph-m-sign", text: sign, attrs: { "aria-hidden": "true" } }),
          h("span", { cls: "ph-m-t", text: text })
        ]));
      });
      var waiting = rows.filter(function (r) { return !r.mark; }).map(function (r) { return r.n; });
      boxes.push(h("div", { cls: "ph-result", id: "ph-result" }, [
        h("h2", { cls: "sec-title", text: t("ph_marks_title") }), ul,
        waiting.length ? h("p", { cls: "muted", text: num(t(waiting.length === 1 ? "ph_unread_next1" : "ph_unread_next", { l: numList(waiting) })) }) : null
      ]));
    });
    if (!boxes.length) return null;
    return boxes.length === 1 ? boxes[0] : h("div", null, boxes);
  }

  SLK.photoUi = { panel: panel, blockLeave: blockLeave, attach: attach, attachLine: attachLine, sweep: sweep, shrink: shrink,
    assets: assets, forget: forget, homeCards: homeCards, resultBox: resultBox, leaveOut: leaveOut, markSelf: markSelf };
})(typeof globalThis !== "undefined" ? globalThis : this);
