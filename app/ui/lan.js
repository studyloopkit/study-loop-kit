/* Study Loop Kit — Settings → Connect to the laptop, and the one-tap exchange with it (plan §5.4 "Same Wi-Fi", §11
 * phase 6, §12 "1 scan with a laptop"; contract §8.4). DOM code over the pure SLK.lan (app/core/lan.js). The laptop
 * side is `python3 slk.py serve --lan` (tools/slk_lan.py): a QR code on its screen, the phone's file into inbox/,
 * the assistant's reply from outbox/.
 *
 * SLK.lanUi
 *   row(view, back) -> <section>      the Settings row (#set-lan): connected or not, and its button
 *   render(view, back)                the page: Scan the code (the live camera where the page may use it), a photo
 *                                     of the code (the file chooser with the camera; in the Android app, which has no
 *                                     camera permission, this is "Scan the code"), or type the 10-letter code and the
 *                                     address. Codes are read by BarcodeDetector where it exists, else by SLK.qrread
 *                                     (app/core/qrread.js). From an internet address (hosted https) the browser cannot
 *                                     reach a laptop: a plain explanation instead.
 *   connected() -> record | null      the connection kept on this device for 12 hours (localStorage "slk-lan", outside
 *                                     the store's "slk." keys: never in a backup, a sync file or a paste)
 *   post(file, syncId) -> Promise<{state}>        Send to the laptop: the text, or a .slksync's bytes (state: ok, a
 *                                     word of SLK.lan.outcome, or "offline")
 *   reply([id]) -> Promise<{state, text?}>            Get the answer from the laptop to the sync id waiting on Home
 *                                     (else to the ids sent through this connection) (state ok | not_ready | …)
 *   take(text) -> Promise<{ok, state}>                a scanned or pasted "slk-lan:1:…" text: checked, then kept
 *   t(key, vars)                      the words of this part (ar / fr / en)
 * In the Android app (SLK.native.isNative()) the page may reach the laptop wherever it was loaded from; a request
 * goes out only when SLK.native.lanUrlOk(url) agrees; "Scan the code" uses SLK.native.scanQr() when the app has it.
 * Home's cards (app/ui/screens.js) add "Send to the laptop" and "Get the answer from the laptop" while connected.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  var KEY = "slk-lan";
  var S = { stream: null, timer: null };

  var STR = {
    ar: {
      title: "وَصْلُ الحاسوب",
      row_off: "إِذا كانَ مُساعِدُكُم عَلى حاسوبٍ في البَيْت: اِمْسَحوا رَمْزًا مَرَّةً واحِدَة، ثُمَّ يَذْهَبُ كُلُّ شَيْءٍ وَيَعودُ بِلَمْسَة.",
      row_on: "مُتَّصِلٌ بِالحاسوب:",
      open: "وَصْلُ الحاسوب",
      change: "تَغْييرُ الوَصْل",
      forget: "قَطْعُ الوَصْل",
      forgotten: "قُطِعَ الوَصْلُ بِالحاسوب.",
      step: "عَلى الحاسوب، قولوا لِمُساعِدِكُم: «صِلِ الهاتِف» \u2068(connect the phone)\u2069. يَظْهَرُ رَمْزٌ مُرَبَّع. يَكونُ الهاتِفُ وَالحاسوبُ عَلى شَبَكَةِ Wi-Fi نَفْسِها.",
      scan: "مَسْحُ الرَّمْز",
      photo: "صورَةٌ لِلرَّمْز",
      stop: "إيقافُ الكاميرا",
      aim: "وَجِّهوا الكاميرا إِلى الرَّمْزِ المُرَبَّعِ عَلى شاشَةِ الحاسوب.",
      type_title: "أَوِ اكْتُبوا الرَّمْزَ وَالعُنْوانَ الظّاهِرَيْنِ عَلى الحاسوب",
      code_label: "الرَّمْز (10 حُروف)",
      addr_label: "العُنْوان (مِثْلُ 192.168.1.5:8766)",
      connect: "وَصْل",
      checking: "الاتِّصالُ بِالحاسوب…",
      ok: "تَمَّ الوَصْلُ ✓",
      err_not_ours: "هذا لَيْسَ رَمْزَ الحاسوب. اِمْسَحوا الرَّمْزَ الظّاهِرَ عَلى شاشَتِه.",
      err_address: "العُنْوانُ غَيْرُ صَحيح. اُنْقُلوهُ كَما يَظْهَرُ عَلى الحاسوب، مِثْلُ 192.168.1.5:8766.",
      err_code: "الرَّمْزُ 10 حُروفٍ وَأَرْقام، كَما يَظْهَرُ عَلى الحاسوب.",
      err_wrong_code: "الرَّمْزُ غَيْرُ صَحيح. اُنْظُروا إِلى شاشَةِ الحاسوبِ وَأَعيدوا.",
      err_offline: "لا يَصِلُ الهاتِفُ إِلى الحاسوب. هَلْ هُما عَلى شَبَكَةِ Wi-Fi نَفْسِها، وَما زالَ الحاسوبُ يَنْتَظِر؟",
      err_expired: "اِنْتَهى هذا الوَصْل. اُطْلُبوا رَمْزًا جَديدًا عَلى الحاسوبِ ثُمَّ امْسَحوه.",
      err_wait: "مُحاوَلاتٌ كَثيرَة. اِنْتَظِروا 10 دَقائِقَ، أَوِ امْسَحوا الرَّمْز.",
      err_too_big: "المِلَفُّ كَبيرٌ جِدًّا لِلْإِرْسال. اِسْتَعْمِلوا «أَرْسِلْ إِلى مُساعِدي».",
      err_refused: "رَفَضَ الحاسوبُ هذا الطَّلَب. اُطْلُبوا رَمْزًا جَديدًا عَلى الحاسوب.",
      err_bad: "حَدَثَ خَطَأٌ في الحاسوب. أَعيدوا بَعْدَ قَليل.",
      err_camera: "تَعَذَّرَ فَتْحُ الكاميرا. اِلْتَقِطوا صورَةً لِلرَّمْز، أَوِ اكْتُبوه.",
      err_photo: "لَمْ يُعْثَرْ عَلى رَمْزٍ في الصّورَة. اِقْتَرِبوا قَليلًا وَأَعيدوا.",
      no_scan: "هذا المُتَصَفِّحُ لا يَقْرَأُ الرُّموزَ المُرَبَّعَة: اُكْتُبوا الرَّمْزَ وَالعُنْوان.",
      web_only: "هذِهِ الصَّفْحَةُ مَفْتوحَةٌ مِنْ عُنْوانٍ عَلى الإِنْتَرْنِت، وَالمُتَصَفِّحُ لا يَتْرُكُها تَصِلُ إِلى حاسوبٍ في البَيْت. يَعْمَلُ الوَصْلُ مِنْ تَطْبيقِ أَنْدْرويد، أَوْ مِنْ نُسْخَةِ المُجَلَّدِ عَلى الجِهاز. إِلى ذلِكَ الحين: «أَرْسِلْ إِلى مُساعِدي» ثُمَّ «أَلْصِقِ الجَواب».",
      err_again: "تَعَذَّرَ الإِرْسال. أَعيدوا الإِرْسالَ بَعْدَ لَحْظَة.",
      scan_photo: "اِمْسَحوا الرَّمْز: تَنْفَتِحُ الكاميرا، صَوِّروا الرَّمْزَ المُرَبَّعَ عَلى شاشَةِ الحاسوب.",
      reading: "قِراءَةُ الرَّمْز…",
      addr_hint: "لا توجَدُ «:» في لَوْحَةِ الأَرْقام؟ اُكْتُبوا «-» مَكانَها.",
      send_lan_how: "يَذْهَبُ كُلُّ شَيْءٍ إِلى الحاسوبِ دُفْعَةً واحِدَة. ثُمَّ قولوا لِمُساعِدِكُم: «أَجِبِ الهاتِف» \u2068(answer the phone)\u2069.",
      lan_wait_line: "وَصَلَ المِلَفُّ إِلى الحاسوب. قولوا لِمُساعِدِكُم: «أَجِبِ الهاتِف» \u2068(answer the phone)\u2069. يَصِلُ الجَوابُ إِلى هُنا وَحْدَه.",
      send_lan: "أَرْسِلْ إِلى الحاسوب",
      sending: "الإِرْسالُ إِلى الحاسوب…",
      sent_lan: "وَصَلَ إِلى الحاسوب ✓ قولوا لِمُساعِدِكُم: «أَجِبِ الهاتِف» \u2068(answer the phone)\u2069.",
      get_lan: "خُذِ الجَوابَ مِنَ الحاسوب",
      getting: "السُّؤالُ عَنِ الجَواب…",
      not_ready: "لَمْ يَجْهَزْ بَعْد. قولوا لِمُساعِدِكُم: «أَجِبِ الهاتِف» \u2068(answer the phone)\u2069. نَسْأَلُ مِنْ جَديدٍ وَحْدَنا."
    },
    fr: {
      title: "Relier à l'ordinateur",
      row_off: "Si votre assistant est sur un ordinateur à la maison : scannez un code une fois, puis tout part et revient d'une touche.",
      row_on: "Relié à l'ordinateur :",
      open: "Relier à l'ordinateur",
      change: "Changer",
      forget: "Oublier cette liaison",
      forgotten: "La liaison avec l'ordinateur est oubliée.",
      step: "Sur l'ordinateur, dites à votre assistant : « relie le téléphone » (connect the phone). Un code carré s'affiche. Le téléphone et l'ordinateur sont sur le même Wi-Fi.",
      scan: "Scanner le code",
      photo: "Prendre le code en photo",
      stop: "Arrêter la caméra",
      aim: "Visez le code carré affiché sur l'ordinateur.",
      type_title: "Ou tapez le code et l'adresse affichés sur l'ordinateur",
      code_label: "Le code (10 caractères)",
      addr_label: "L'adresse (comme 192.168.1.5:8766)",
      connect: "Relier",
      checking: "Connexion à l'ordinateur…",
      ok: "Relié ✓",
      err_not_ours: "Ce n'est pas le code de l'ordinateur. Scannez celui qui s'affiche sur son écran.",
      err_address: "L'adresse ne va pas. Recopiez-la comme sur l'ordinateur, par exemple 192.168.1.5:8766.",
      err_code: "Le code a 10 lettres et chiffres, comme sur l'ordinateur.",
      err_wrong_code: "Le code ne va pas. Regardez l'écran de l'ordinateur et recommencez.",
      err_offline: "Le téléphone n'atteint pas l'ordinateur. Sont-ils sur le même Wi-Fi, et l'ordinateur attend-il encore ?",
      err_expired: "Cette liaison a pris fin. Demandez un nouveau code sur l'ordinateur et scannez-le.",
      err_wait: "Trop d'essais. Attendez 10 minutes, ou scannez le code.",
      err_too_big: "Le fichier est trop gros pour cet envoi. Utilisez « Envoyer à mon assistant ».",
      err_refused: "L'ordinateur a refusé. Demandez un nouveau code sur l'ordinateur.",
      err_bad: "Un problème sur l'ordinateur. Réessayez dans un instant.",
      err_camera: "La caméra ne s'ouvre pas. Prenez le code en photo, ou tapez-le.",
      err_photo: "Aucun code trouvé sur la photo. Rapprochez-vous un peu et recommencez.",
      no_scan: "Ce navigateur ne lit pas les codes carrés : tapez le code et l'adresse.",
      web_only: "Cette page est ouverte depuis une adresse internet, et le navigateur l'empêche d'atteindre un ordinateur de la maison. La liaison marche depuis l'appli Android, ou depuis la copie du dossier sur l'appareil. En attendant : « Envoyer à mon assistant », puis « Coller la réponse ».",
      err_again: "L'envoi n'a pas abouti. Renvoyez dans un instant.",
      scan_photo: "Scannez le code : l'appareil photo s'ouvre, photographiez le code carré sur l'écran de l'ordinateur.",
      reading: "Lecture du code…",
      addr_hint: "Pas de « : » sur le clavier numérique ? Tapez « - » à la place.",
      send_lan_how: "Tout part sur l'ordinateur en une fois. Puis dites à votre assistant : « réponds au téléphone » (answer the phone).",
      lan_wait_line: "Le fichier est sur l'ordinateur. Dites à votre assistant : « réponds au téléphone » (answer the phone). La réponse arrive ici toute seule.",
      send_lan: "Envoyer à l'ordinateur",
      sending: "Envoi à l'ordinateur…",
      sent_lan: "Arrivé sur l'ordinateur ✓ Dites à votre assistant : « réponds au téléphone » (answer the phone).",
      get_lan: "Prendre la réponse sur l'ordinateur",
      getting: "On demande la réponse…",
      not_ready: "Pas encore prête. Dites à votre assistant : « réponds au téléphone » (answer the phone). On redemande tout seul."
    },
    en: {
      title: "Connect to the laptop",
      row_off: "If your assistant runs on a laptop at home: scan a code once, then everything goes there and back with one tap.",
      row_on: "Connected to the laptop:",
      open: "Connect to the laptop",
      change: "Change",
      forget: "Forget this connection",
      forgotten: "The connection to the laptop is forgotten.",
      step: "On the laptop, tell your assistant: connect the phone. A square code appears. The phone and the laptop are on the same Wi-Fi.",
      scan: "Scan the code",
      photo: "Take a photo of the code",
      stop: "Stop the camera",
      aim: "Point the camera at the square code on the laptop's screen.",
      type_title: "Or type the code and the address shown on the laptop",
      code_label: "The code (10 characters)",
      addr_label: "The address (like 192.168.1.5:8766)",
      connect: "Connect",
      checking: "Reaching the laptop…",
      ok: "Connected ✓",
      err_not_ours: "This is not the laptop's code. Scan the one on its screen.",
      err_address: "The address is not right. Copy it as the laptop shows it, like 192.168.1.5:8766.",
      err_code: "The code has 10 letters and digits, as the laptop shows it.",
      err_wrong_code: "The code is not right. Look at the laptop's screen and try again.",
      err_offline: "The phone cannot reach the laptop. Are both on the same Wi-Fi, and is the laptop still waiting?",
      err_expired: "This connection has ended. Get a new code on the laptop and scan it.",
      err_wait: "Too many tries. Wait 10 minutes, or scan the code.",
      err_too_big: "The file is too big for this. Use Send to my assistant.",
      err_refused: "The laptop refused. Get a new code on the laptop.",
      err_bad: "Something went wrong on the laptop. Try again in a moment.",
      err_camera: "The camera did not open. Take a photo of the code, or type it.",
      err_photo: "No code found in the photo. Come a little closer and try again.",
      no_scan: "This browser cannot read square codes: type the code and the address.",
      web_only: "This page is opened from an internet address, and the browser does not let it reach a computer at home. Connecting works from the Android app, or from the copy of the folder on the device. Meanwhile: Send to my assistant, then Paste the answer.",
      err_again: "The file did not go through. Send it again in a moment.",
      scan_photo: "Scan the code: the camera opens; take a photo of the square code on the laptop's screen.",
      reading: "Reading the code…",
      addr_hint: "No “:” on the number keypad? Type “-” instead.",
      send_lan_how: "Everything goes to the laptop at once. Then tell your assistant: answer the phone.",
      lan_wait_line: "The file is on the laptop. Tell your assistant: answer the phone. The answer comes here on its own.",
      send_lan: "Send to the laptop",
      sending: "Sending to the laptop…",
      sent_lan: "On the laptop ✓ Tell your assistant: answer the phone.",
      get_lan: "Get the answer from the laptop",
      getting: "Asking for the answer…",
      not_ready: "Not ready yet — tell your assistant: answer the phone. Trying again on its own."
    }
  };

  function lang() { try { return SLK.app && SLK.app.lang ? SLK.app.lang() : "ar"; } catch (e) { return "ar"; } }
  function t(k, vars) {
    var L = STR[lang()] || STR.ar, s = L[k] !== undefined ? L[k] : STR.en[k] !== undefined ? STR.en[k] : k;
    Object.keys(vars || {}).forEach(function (v) { s = s.split("{" + v + "}").join(String(vars[v])); });
    return s;
  }
  function lsGet(k) { try { return root.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { root.localStorage.setItem(k, v); } catch (e) { /* this tab only */ } }
  function lsDel(k) { try { root.localStorage.removeItem(k); } catch (e) { /* nothing kept */ } }

  function native() { return SLK.native && typeof SLK.native.isNative === "function" && SLK.native.isNative() ? SLK.native : null; }
  // the Android app (its own copy or the hosted page inside it) may fetch the laptop: plain http is allowed there
  function here() { return native() ? "ok" : SLK.lan.where(root.location); }
  function connected() { return here() === "ok" ? SLK.lan.recall(lsGet(KEY), Date.now()) : null; }
  function keep(rec) { lsSet(KEY, JSON.stringify(rec)); }
  function forget() { lsDel(KEY); }

  // one request to the laptop -> Promise<{status, text}>; status 0 when it cannot be reached
  function call(conn, kind, arg, ms) {
    var rq = SLK.lan.request(conn, kind, arg), ctl = null, timer = null;
    if (SLK.native && typeof SLK.native.lanUrlOk === "function" && !SLK.native.lanUrlOk(rq.url)) return Promise.resolve({ status: 0, text: "" });
    try { ctl = new root.AbortController(); rq.init.signal = ctl.signal; } catch (e) { ctl = null; }
    if (ctl) timer = setTimeout(function () { try { ctl.abort(); } catch (e) { /* done */ } }, ms);
    var p;
    try { p = root.fetch(rq.url, rq.init); } catch (e) { p = Promise.reject(e); }
    return Promise.resolve(p).then(function (r) {
      return r.text().then(function (text) { return { status: r.status, text: text }; });
    }).then(function (x) { if (timer) clearTimeout(timer); return x; },
      function () { if (timer) clearTimeout(timer); return { status: 0, text: "" }; });
  }
  function stateOf(kind, r) { return r.status === 0 ? "offline" : SLK.lan.outcome(kind, r.status); }

  function post(file, syncId) {
    var c = connected();
    if (!c) return Promise.resolve({ state: "refused" });
    return call(c, "sync", file, 60000).then(function (r) {
      var st = stateOf("sync", r);
      if (st === "ok") { var now = connected(); if (now) keep(SLK.lan.addSent(now, syncId)); }
      if (st === "expired") forget();
      return { state: st };
    });
  }

  function reply(ids) {
    var c = connected();
    if (!c) return Promise.resolve({ state: "refused" });
    // the answer to what was sent last (Home's "sent" note); with none waiting, to what went through this
    // connection (a second fetch then says "already added"). Never older ids next to a newer one: an answer that is
    // not ready must not be hidden behind an older answer already applied.
    var all = ids && ids.length ? ids.slice(0, 1) : c.sent;
    if (!all.length) return Promise.resolve({ state: "not_ready" });
    return call(c, "reply", all, 15000).then(function (r) {
      var st = stateOf("reply", r);
      if (st === "expired") forget();
      return st === "ok" ? { state: "ok", text: r.text } : { state: st };
    });
  }

  function hello(conn) {
    return call(conn, "hello", null, 8000).then(function (r) {
      var st = stateOf("hello", r);
      if (st === "ok") { try { if (!JSON.parse(r.text).ok) st = "bad"; } catch (e) { st = "bad"; } }
      return st;
    });
  }

  // a connection read from a QR code or typed: checked with the laptop, then kept
  function connect(conn) {
    return hello(conn).then(function (st) {
      if (st === "ok") keep(SLK.lan.remember(conn, Date.now(), SLK.lan.recall(lsGet(KEY), Date.now())));
      return { ok: st === "ok", state: st };
    });
  }
  function take(text) {
    var p = SLK.lan.parsePayload(text);
    if (!p.ok) return Promise.resolve({ ok: false, state: "not_ours" });
    return connect(p);
  }

  // ------------------------------------------------------------------ DOM

  function el(tag, cls, text) {
    var n = root.document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }
  function button(text, cls, fn, id) {
    var b = el("button", "btn " + (cls || ""), text);
    b.type = "button";
    if (id) b.id = id;
    if (fn) b.addEventListener("click", fn);
    return b;
  }
  function ltr(text) { var s = el("span", "lan-ltr", text); s.setAttribute("dir", "ltr"); return s; }

  // a code is read by the browser's BarcodeDetector where there is one, else by SLK.qrread (app/core/qrread.js):
  // the Android WebView and most browsers have none (review F6/F13)
  function canScan() { return typeof root.BarcodeDetector === "function" || !!SLK.qrread; }
  // a scanner of the Android app, when it has one: SLK.native.scanQr() -> Promise<text | null>
  function nativeScan() { var n = native(); return n && typeof n.scanQr === "function" ? n.scanQr : null; }
  function canCamera() { var m = root.navigator && root.navigator.mediaDevices; return !!(m && typeof m.getUserMedia === "function"); }
  function detector() {
    var bd = null;
    if (typeof root.BarcodeDetector === "function") { try { bd = new root.BarcodeDetector({ formats: ["qr_code"] }); } catch (e) { bd = null; } }
    // detect(source) -> Promise<[{rawValue}]>: the browser's reader first, then ours on the pixels
    return {
      detect: function (src) {
        var first = bd ? Promise.resolve(bd.detect(src)).then(null, function () { return []; }) : Promise.resolve([]);
        return first.then(function (codes) {
          if ((codes || []).some(function (c) { return c && typeof c.rawValue === "string" && c.rawValue; }) || !SLK.qrread) return codes || [];
          var px = pixels(src);
          if (!px) return [];
          var r = SLK.qrread.decode(px);
          return r.ok ? [{ rawValue: r.text }] : [];
        });
      }
    };
  }
  // the pixels of an image, a bitmap or a video frame, at most 1200 px on the long side
  function pixels(src) {
    var w = src.videoWidth || src.naturalWidth || src.width, h = src.videoHeight || src.naturalHeight || src.height;
    if (!(w > 0 && h > 0)) return null;
    var s = Math.min(1, 1200 / Math.max(w, h)), c = root.document.createElement("canvas");
    c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s));
    try {
      var x = c.getContext("2d");
      x.drawImage(src, 0, 0, c.width, c.height);
      return x.getImageData(0, 0, c.width, c.height);
    } catch (e) { return null; }
  }

  // the camera's full-size photo of the code (it shows the token) is deleted in the Android app at once (F1)
  function cleanCaptures() { try { if (SLK.native && SLK.native.cleanCaptures) SLK.native.cleanCaptures(); } catch (e) { /* older app */ } }

  function stopCamera() {
    if (S.timer) { clearTimeout(S.timer); S.timer = null; }
    if (S.stream) { try { S.stream.getTracks().forEach(function (tr) { tr.stop(); }); } catch (e) { /* gone */ } S.stream = null; }
  }

  function row(v, back) {
    var sec = el("section", "card set");
    sec.id = "set-lan";
    sec.appendChild(el("h2", "sec-title", t("title")));
    var c = connected();
    if (c) {
      var p = el("p", "muted", t("row_on") + " ");
      p.appendChild(ltr(c.ip + ":" + c.port));
      sec.appendChild(p);
    } else sec.appendChild(el("p", "muted", here() === "ok" ? t("row_off") : t("web_only")));
    if (here() === "ok") {
      var r = el("div", "set-row");
      r.appendChild(button(c ? t("change") : t("open"), "btn-wide", function () { render(v, back); }, "btn-set-lan"));
      if (c) r.appendChild(button(t("forget"), "btn-wide btn-quiet", function () { forget(); back(); }, "btn-lan-forget"));
      sec.appendChild(r);
    }
    return sec;
  }

  function render(v, back) {
    stopCamera();
    v.textContent = "";
    var close = button("✕", "icon-btn close-btn", function () { stopCamera(); back(); }, "btn-lan-close");
    close.setAttribute("aria-label", t("title"));
    var top = el("div", "sub-top");
    top.appendChild(el("h1", "page-title", t("title")));
    top.appendChild(close);
    v.appendChild(top);
    var card = el("section", "card set lan-page");
    card.id = "lan-page";
    v.appendChild(card);
    if (here() !== "ok") { card.appendChild(el("p", null, t("web_only"))); return; }
    card.appendChild(el("p", null, t("step")));
    var status = el("p", "muted", "");
    status.id = "lan-status";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    function say(text, bad) { status.textContent = text; status.className = bad ? "error" : "muted"; }
    function done(res) {
      if (res.ok) { stopCamera(); say(t("ok"), false); setTimeout(function () { if (v.contains(status)) back(); }, 900); }
      else say(t("err_" + res.state), true);
    }
    function fromText(text) { say(t("checking"), false); take(text).then(done); }

    var box = el("div", "set-row");
    card.appendChild(box);
    var video = el("video", "lan-video");
    video.setAttribute("playsinline", "");
    video.setAttribute("muted", "");
    video.muted = true;
    video.style.cssText = "width:100%;max-height:60vh;border-radius:12px;background:#000;";
    video.hidden = true;
    if (nativeScan()) {
      box.appendChild(button(t("scan"), "btn-primary btn-big", function () {
        var p;
        try { p = Promise.resolve(nativeScan()()); } catch (e) { p = Promise.reject(e); }
        p.then(function (text) { if (typeof text === "string" && text) fromText(text); }, function () { say(t("err_camera"), true); });
      }, "btn-lan-scan"));
    } else if (canScan() && canCamera() && !native()) { // the Android app has no camera permission: the photo below
      var stop = button(t("stop"), "btn-wide", function () { stopCamera(); video.hidden = true; stop.hidden = true; say("", false); }, "btn-lan-stop");
      stop.hidden = true;
      box.appendChild(button(t("scan"), "btn-primary btn-big", function () {
        stopCamera();
        var det = detector();
        if (!det) { say(t("err_camera"), true); return; }
        root.navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false }).then(function (stream) {
          S.stream = stream;
          video.srcObject = stream;
          video.hidden = false;
          stop.hidden = false;
          say(t("aim"), false);
          var p = video.play();
          if (p && p.then) p.then(null, function () { /* autoplay muted: fine */ });
          (function look() {
            if (!S.stream || !v.contains(video)) { stopCamera(); return; }
            det.detect(video).then(function (codes) {
              var hit = (codes || []).filter(function (c) { return c && typeof c.rawValue === "string" && c.rawValue; })[0];
              if (hit) { stopCamera(); video.hidden = true; stop.hidden = true; fromText(hit.rawValue); }
              else S.timer = setTimeout(look, 250);
            }, function () { S.timer = setTimeout(look, 400); });
          })();
        }, function () { say(t("err_camera"), true); });
      }, "btn-lan-scan"));
      box.appendChild(video);
      box.appendChild(stop);
    }
    var live = !nativeScan() && canScan() && canCamera() && !native();
    if (canScan()) {
      var file = el("input", "file-input");
      file.type = "file";
      file.accept = "image/*";
      file.setAttribute("capture", "environment");
      file.id = "lan-photo-input";
      file.addEventListener("change", function () {
        var f = file.files && file.files[0];
        if (!f) return;
        var det = detector();
        if (!det) { say(t("err_photo"), true); return; }
        say(t("reading"), false);
        var img = typeof root.createImageBitmap === "function" ? root.createImageBitmap(f) : Promise.reject(new Error("old"));
        img.then(function (bmp) {
          // let the words show before the reader works (a phone takes a moment)
          return new Promise(function (ok) { setTimeout(ok, 30); }).then(function () { return det.detect(bmp); });
        }).then(function (codes) {
          cleanCaptures();
          var hit = (codes || []).filter(function (c) { return c && typeof c.rawValue === "string" && c.rawValue; })[0];
          if (hit) fromText(hit.rawValue); else say(t("err_photo"), true);
        }, function () { cleanCaptures(); say(t("err_photo"), true); });
      });
      box.appendChild(file);
      // without a live camera here (the Android app, an older browser), the photo IS the scan: the camera opens,
      // one photo of the laptop's code, read on the phone
      if (!live && !nativeScan()) {
        box.appendChild(button(t("scan"), "btn-primary btn-big", function () { file.value = ""; file.click(); }, "btn-lan-photo"));
        card.appendChild(el("p", "hint", t("scan_photo")));
      } else box.appendChild(button(t("photo"), "btn-wide", function () { file.value = ""; file.click(); }, "btn-lan-photo"));
    } else if (!nativeScan()) card.appendChild(el("p", "hint", t("no_scan")));

    card.appendChild(el("h2", "sec-title", t("type_title")));
    function field(id, label, ph) {
      var lab = el("label", "muted", label);
      lab.setAttribute("for", id);
      var inp = el("input", "date lan-field");
      inp.id = id;
      inp.type = "text";
      inp.setAttribute("dir", "ltr");
      inp.setAttribute("autocomplete", "off");
      inp.setAttribute("autocapitalize", "characters");
      inp.setAttribute("spellcheck", "false");
      inp.setAttribute("placeholder", ph);
      inp.style.cssText = "width:100%;box-sizing:border-box;font-family:ui-monospace,monospace;font-size:1.1em;letter-spacing:1px;";
      card.appendChild(lab);
      card.appendChild(inp);
      return inp;
    }
    var code = field("lan-code", t("code_label"), "ABCDE-FGHJK");
    code.setAttribute("maxlength", "16");
    var addr = field("lan-addr", t("addr_label"), "192.168.1.5:8766");
    addr.setAttribute("inputmode", "decimal");
    addr.setAttribute("maxlength", "40");
    card.appendChild(el("p", "hint", t("addr_hint")));
    var go = button(t("connect"), "btn-primary btn-wide", function () {
      var m = SLK.lan.manual(addr.value, code.value);
      if (!m.ok) { say(t("err_" + m.error), true); (m.error === "code" ? code : addr).focus(); return; }
      say(t("checking"), false);
      connect(m).then(done);
    }, "btn-lan-connect");
    go.style.marginTop = "12px";
    card.appendChild(go);
    card.appendChild(status);
    var c = connected();
    if (c) {
      var p = el("p", "muted", t("row_on") + " ");
      p.appendChild(ltr(c.ip + ":" + c.port));
      card.appendChild(p);
      card.appendChild(button(t("forget"), "btn-wide btn-quiet", function () { forget(); say(t("forgotten"), false); render(v, back); }, "btn-lan-forget2"));
    }
  }

  SLK.lanUi = { row: row, render: render, connected: connected, post: post, reply: reply, take: take, forget: forget,
    stop: stopCamera, t: t, STR: STR };
})(typeof globalThis !== "undefined" ? globalThis : this);
