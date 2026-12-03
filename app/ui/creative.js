/* Study Loop Kit — creative film mode on screen (contract §8.11). DOM code over the pure SLK.creative
 * (app/core/creative.js). Never runs a scene in this page: each scene gets its own iframe
 *   sandbox="allow-scripts" (no allow-same-origin: an opaque origin, so no localStorage, IndexedDB or cookies of the
 *   app, no access to this page's DOM; no popups, no top navigation, no forms), srcdoc = SLK.creative.srcdoc(…) with a
 *   strict Content-Security-Policy (no network at all, scripts only with this frame's nonce)
 * and talks to it only by postMessage: {slk: "scene", n, check: 1} or {slk: "scene", n, seek: t} -> {n, ready} or
 * {n, error: code}. A message from anything else, or of any other shape, is ignored; nothing in it is shown or run.
 * Each new frame first runs the scene's checks (same t -> same picture, still from t = 1, words whole and large
 * enough, fast enough); a check that fails, an error, or no answer in time (CHECK_MS, then SEEK_MS a seek) replaces
 * the scene by the beat's plain slide for the rest of the film, and the storyboard says why in plain words.
 *
 * SLK.film.custom(beat, lesson, ctx, t, opts) -> layers   (the hook of app/core/filmstage.js compose): an empty board
 *        and a host for the frame once the scene showed a frame; the plain slide (and the hidden host) until then
 * SLK.creativeUi.sync(stage, t)       after a paint: mount frames in the stage's hosts, ask each for time t
 * SLK.creativeUi.settled() -> Promise  every frame shows the last t asked (the MP4 export waits for it)
 * SLK.creativeUi.frame(srcdoc) -> iframe (the sandbox attributes)
 * SLK.creativeUi.onChange(fn)         a scene became visible or failed (the player and the storyboard redraw)
 * SLK.creativeUi.state(beat, opts) -> {state: wait | check | ok | fail, code}
 * SLK.creativeUi.chip(beat, note, lang) -> element (updated in place)
 * SLK.creativeUi.panel(outline, lang, keptCustom, get, set) -> element   the storyboard's question for the assistant:
 *        what it costs in the parent's words, and two explicit answers (allow / the usual slides); get() is null
 *        until the parent chooses, and Approve waits for it
 * SLK.creativeUi.placeholder(beat, lang, waiting) -> html   a card with the beat's intent for a scene not written yet
 * SLK.creativeUi.gate(beatNumbers, lang, onPick(bool)) -> element   in the app, before a shared or pasted film's
 *        scenes ever run: "show the special scenes" or "only the usual slides" (kept per film and scene code)
 * Each frame gets its own key (srcdoc opts.key); answers without it are ignored.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  var doc = root.document;
  var CHECK_MS = 3000, SEEK_MS = 1500;

  var WORDS = {
    ar: {
      wait: "✦ مَشْهَدٌ خاصّ: يُكْتَبُ بَعْدَ أَنْ تَسْمَحوا بِه", ok: "✦ مَشْهَدٌ خاصّ", check: "✦ مَشْهَدٌ خاصّ…",
      fail: "لَمْ يُعْرَضِ المَشْهَدُ الخاصّ: {why} تَظْهَرُ الشَّريحَةُ العادِيَّة.",
      off: "الفيلْمُ الإِبْداعِيُّ غَيْرُ مُفَعَّل.", big: "هُوَ طَويلٌ جِدًّا.", broken: "لا يَعْمَل.",
      banned: "يَطْلُبُ شَيْئًا مَمْنوعًا (الإِنْتَرْنِت أَوْ بَياناتِ الجِهاز).", same: "لا يُعْطي الصّورَةَ نَفْسَها مَرَّتَيْن.",
      late: "لا يَنْتَهي في وَقْتِه.", small: "كَلِماتُهُ صَغيرَةٌ جِدًّا.", slow: "بَطيءٌ جِدًّا عَلى هذا الجِهاز.",
      title: "فيلْمٌ إِبْداعِيّ", text: "يَكْتُبُ مُساعِدُكُم بِيَدِهِ مَشاهِدَ خاصَّةً لِـ: {beats}.",
      cost: "عَمَلٌ إِضافِيٌّ قَصيرٌ لِمُساعِدِكُم: {time} (قُرابَةَ {n} tokens).",
      safe: "كُلُّ مَشْهَدٍ يَعْمَلُ مَعْزولًا: بِلا إِنْتَرْنِت، وَلا يَصِلُ إِلى بَياناتِ الجِهاز. إِنْ لَمْ يَنْجَحْ تَظْهَرُ الشَّريحَةُ العادِيَّة.",
      allow: "نَعَم، أَسْمَحُ بِها", refuse: "لا، الشَّرائِحُ العادِيَّةُ تَكْفي", choose: "اِخْتاروا قَبْلَ المُوافَقَة.",
      allowed: "مَسْموحٌ بِالمَشاهِدِ الخاصَّة ✓", refused: "بِلا مَشاهِدَ خاصَّة: الشَّرائِحُ العادِيَّة ✓",
      none: "لا مَشْهَدَ خاصّ بَيْنَ المَشاهِدِ الباقِيَة.", beat: "المَشْهَد {n}",
      ph: "مَشْهَدٌ يَرْسُمُهُ مُساعِدُكُم", ask: "يَنْتَظِرُ مُوافَقَتَكُم.",
      gate: "في هذا الفيلْمِ مَشاهِدُ خاصَّةٌ كَتَبَها مُساعِدٌ بِيَدِه ({beats}). تَعْمَلُ مَعْزولَةً، بِلا إِنْتَرْنِت. أَتَعْرِضونَها؟",
      gate_yes: "أَعْرِضُ المَشاهِدَ الخاصَّة", gate_no: "الشَّرائِحُ العادِيَّةُ فَقَط"
    },
    fr: {
      wait: "✦ Scène spéciale : écrite quand vous l’autorisez", ok: "✦ Scène spéciale", check: "✦ Scène spéciale…",
      fail: "Scène spéciale non montrée : {why} La diapositive habituelle s’affiche.",
      off: "le film créatif n’est pas activé.", big: "elle est trop longue.", broken: "elle ne marche pas.",
      banned: "elle demande une chose interdite (Internet ou les données de l’appareil).", same: "elle ne donne pas deux fois la même image.",
      late: "elle ne finit pas à temps.", small: "ses mots sont trop petits.", slow: "elle est trop lente pour cet appareil.",
      title: "Film créatif", text: "Votre assistant écrit à la main des scènes spéciales pour : {beats}.",
      cost: "Un petit travail en plus pour votre assistant : {time} ({n} jetons environ).",
      safe: "Chaque scène tourne à part : sans Internet, sans accès aux données de l’appareil. Si elle échoue, la diapositive habituelle s’affiche.",
      allow: "Oui, je les autorise", refuse: "Non, les diapositives suffisent", choose: "Choisissez avant d’approuver.",
      allowed: "Scènes spéciales autorisées ✓", refused: "Sans scènes spéciales : les diapositives habituelles ✓",
      none: "Aucune scène spéciale parmi les scènes gardées.", beat: "Scène {n}",
      ph: "Une scène que votre assistant dessine", ask: "attend votre accord.",
      gate: "Ce film a des scènes spéciales écrites à la main par un assistant ({beats}). Elles tournent à part, sans Internet. Les montrer ?",
      gate_yes: "Montrer les scènes spéciales", gate_no: "Seulement les diapositives"
    },
    en: {
      wait: "✦ Special scene: written once you allow it", ok: "✦ Special scene", check: "✦ Special scene…",
      fail: "The special scene was not shown: {why} The usual slide shows.",
      off: "the creative film is off.", big: "it is too long.", broken: "it does not work.",
      banned: "it asks for something not allowed (the internet or this device's data).", same: "it does not give the same picture twice.",
      late: "it does not finish in time.", small: "its words are too small.", slow: "it is too slow for this device.",
      title: "Creative film", text: "Your assistant writes special scenes by hand for: {beats}.",
      cost: "A little more work for your assistant: {time} (about {n} tokens).",
      safe: "Each scene runs closed off: no internet, no access to this device's data. If one fails, the usual slide shows.",
      allow: "Yes, I allow them", refuse: "No, the usual slides are enough", choose: "Choose before you approve.",
      allowed: "Special scenes allowed ✓", refused: "No special scenes: the usual slides ✓",
      none: "No special scene among the kept beats.", beat: "Beat {n}",
      ph: "A scene your assistant draws", ask: "it waits for your yes.",
      gate: "This film has special scenes an assistant wrote by hand ({beats}). They run closed off, with no internet. Show them?",
      gate_yes: "Show the special scenes", gate_no: "Only the usual slides"
    }
  };
  var WHY = { off: "off", too_big: "big", shape: "broken", no_code: "broken", unclosed: "broken", no_scene: "broken", loop_braces: "broken",
    throws: "broken", forbidden: "banned", markup: "banned", network: "banned", not_same: "same", moves_after_1: "late",
    hidden_at_1: "late", small_text: "small", slow: "slow", ask: "ask" };
  function lang2(l) { l = String(l || "").slice(0, 2).toLowerCase(); return WORDS[l] ? l : "en"; }
  function T(lang, key, vars) {
    var s = WORDS[lang2(lang)][key] || WORDS.en[key] || key;
    return vars ? s.replace(/\{(\w+)\}/g, function (m, k) { return vars[k] !== undefined ? String(vars[k]) : m; }) : s;
  }
  function why(code, lang) { return T(lang, "fail", { why: T(lang, WHY[code] || "broken") }); }
  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }

  // ------------------------------------------------------------------ scenes (one entry per scene, look and language)

  var entries = {}, frames = [], listeners = [];
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
  function entryFor(beat, ctx, opts) {
    var cu = beat && beat.custom, C = SLK.creative;
    if (!C || !isObj(cu) || typeof cu.js !== "string") return null;
    var style = opts && opts.style || "clean", light = !!(opts && opts.light), lang = ctx && ctx.lang || "ar";
    var key = "fc" + hash(JSON.stringify([cu.js, cu.html || "", cu.css || "", cu.data === undefined ? null : cu.data, style, lang, ctx && ctx.dir, ctx && ctx.digits, light]));
    var e = entries[key];
    if (!e) {
      var looks = SLK.film && SLK.film.kit ? SLK.film.kit().styles : {}, pal = looks[style] && looks[style].palette || {};
      e = entries[key] = { key: key, beat: beat.id, custom: cu, status: "check", code: null,
        opts: { lang: lang, dir: ctx && ctx.dir, digits: ctx && ctx.digits, light: light, palette: pal } };
      var r = C.scan(cu);
      if (!r.ok) { e.status = "fail"; e.code = r.problems[0].code; }
    }
    return e;
  }
  function byBeat(id) {
    var out = null;
    Object.keys(entries).forEach(function (k) { if (entries[k].beat === id && (!out || entries[k].status === "fail")) out = entries[k]; });
    return out;
  }
  function changed() { listeners.slice().forEach(function (fn) { try { fn(); } catch (e) { /* a listener's problem */ } }); }

  function custom(beat, lesson, ctx, t, opts) {
    var e = entryFor(beat, ctx, opts);
    if (!e || e.status === "fail") return null;
    var over = { html: "<div class=\"fc-host\" data-fc=\"" + e.key + "\"></div>" };
    return e.status === "ok" ? { board: { html: "" }, over: over } : { over: over };
  }

  // ------------------------------------------------------------------ frames

  function css() {
    if (!doc || doc.getElementById("slk-creative-css")) return;
    var s = doc.createElement("style");
    s.id = "slk-creative-css";
    s.textContent = ".fc-host{position:absolute;inset:0;pointer-events:none}" +
      ".fc-host iframe{position:absolute;top:0;left:0;width:1280px;height:720px;border:0;background:transparent;visibility:hidden}" +
      ".fc-host.fc-on iframe{visibility:visible}" +
      ".fu-chip.fu-cfail{background:#fbe9e3;color:#8a2c12}" +
      ".fc-panel{margin:0 0 14px;padding:12px 14px;border-radius:14px;background:#f3ecfb;border:1.5px solid #cdb9ea}" +
      ".fc-panel h2{font-size:1.05em;margin:0 0 4px}.fc-panel p{margin:0 0 8px}.fc-panel .fu-btn{min-height:44px}" +
      ".fc-row{display:flex;flex-wrap:wrap;gap:8px}.fc-row .fu-btn{flex:1 1 200px}.fc-state{margin:8px 0 0!important;font-weight:600}" +
      ".fc-ph{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:60px}" +
      ".fc-ph-in{width:100%;height:100%;border:6px dashed #b9a6d9;border-radius:36px;background:rgba(243,236,251,.92);display:flex;flex-direction:column;" +
      "align-items:center;justify-content:center;gap:18px;text-align:center;padding:40px;color:#3d2a5c}" +
      ".fc-ph-star{font-size:72px;line-height:1;color:#7a5bb0}.fc-ph-int{margin:0;font-size:44px;line-height:1.4;font-weight:700;overflow-wrap:anywhere}" +
      ".fc-ph-line{margin:0;font-size:32px;color:#6a5490}";
    (doc.head || doc.documentElement).appendChild(s);
  }
  function nonce() {
    var a = "", c = root.crypto;
    try { var b = new Uint8Array(12); c.getRandomValues(b); for (var i = 0; i < b.length; i++) a += ("0" + b[i].toString(16)).slice(-2); } catch (e) { a = ""; }
    return a || ("n" + Math.floor(Math.random() * 1e12).toString(36) + "x" + Math.floor(Math.random() * 1e12).toString(36));
  }
  // the one way a scene frame is made: scripts only, an opaque origin, no network (the srcdoc's own policy)
  function frame(srcdoc) {
    var f = doc.createElement("iframe");
    f.setAttribute("sandbox", SLK.creative.SANDBOX);
    f.setAttribute("referrerpolicy", "no-referrer");
    f.setAttribute("allow", "");
    f.setAttribute("tabindex", "-1");
    f.setAttribute("aria-hidden", "true");
    f.setAttribute("title", "scene");
    f.setAttribute("loading", "eager");
    f.srcdoc = srcdoc;
    return f;
  }
  function fail(e, code) {
    if (e.status === "fail") return;
    e.status = "fail";
    e.code = code;
    frames = frames.filter(function (f) {
      if (f.e !== e) return true;
      clearTimeout(f.timer);
      if (f.ifr.parentNode) f.ifr.parentNode.removeChild(f.ifr);
      return false;
    });
    changed();
    wake();
  }
  function send(f, msg, ms) {
    f.n++;
    msg.slk = "scene";
    msg.n = f.n;
    f.wait = f.n;
    clearTimeout(f.timer);
    f.timer = setTimeout(function () { if (f.host.isConnected && f.wait === msg.n) fail(f.e, "slow"); }, ms);
    try { f.ifr.contentWindow.postMessage(msg, "*"); } catch (x) { fail(f.e, "throws"); }
  }
  function pump(f) {
    if (f.wait || !f.checked || f.e.status === "fail") return;
    if (f.want !== null && f.want !== f.shown) { f.sent = f.want; send(f, { seek: f.want }, SEEK_MS); return; }
    wake();
  }
  function mount(host, e) {
    css();
    var key = nonce();
    var ifr = frame(SLK.creative.srcdoc(e.custom, { nonce: nonce(), key: key, lang: e.opts.lang, dir: e.opts.dir, digits: e.opts.digits, light: e.opts.light, palette: e.opts.palette }));
    var f = { e: e, ifr: ifr, host: host, key: key, n: 0, wait: null, timer: 0, checked: false, loaded: false, want: null, shown: null, sent: null };
    f.timer = setTimeout(function () { if (!f.checked && host.isConnected) fail(e, "slow"); }, CHECK_MS);
    // every load (the first, or again when the page moves the frame) starts a fresh document: check it again
    ifr.addEventListener("load", function () {
      if (e.status === "fail") return;
      // a frame that loads again is hidden until it passes the checks again: a scene that tried to navigate away
      // (the page's frame-src 'none' blocks it) shows the browser's error page, never to the child
      if (f.loaded) host.classList.remove("fc-on");
      f.loaded = true; f.checked = false; f.wait = null; f.shown = null;
      send(f, { check: 1 }, CHECK_MS);
    });
    host.appendChild(ifr);
    host._fc = f;
    frames.push(f);
    return f;
  }
  function onMessage(ev) {
    var f = null;
    for (var i = 0; i < frames.length; i++) if (frames[i].ifr.contentWindow && ev.source === frames[i].ifr.contentWindow) { f = frames[i]; break; }
    if (!f || ev.origin !== "null") return; // only our frames, and only from their opaque origin
    var r = SLK.creative.reply(ev.data, f.key); // only answers that carry this frame's key (a scene never sees it)
    if (!r || r.n !== f.wait) return;
    clearTimeout(f.timer);
    f.wait = null;
    if (!r.ok) { fail(f.e, r.code); return; }
    if (!f.checked) { f.checked = true; pump(f); return; }
    f.shown = f.sent;
    if (!f.host.classList.contains("fc-on")) f.host.classList.add("fc-on");
    if (f.e.status !== "ok") { f.e.status = "ok"; changed(); }
    pump(f);
  }
  if (root.addEventListener) root.addEventListener("message", onMessage);

  function sync(stage, t) {
    if (!stage || !stage.querySelectorAll || !SLK.creative) return;
    frames = frames.filter(function (f) { if (f.host.isConnected || !f.loaded) return true; clearTimeout(f.timer); return false; });
    var hosts = stage.querySelectorAll(".fc-host");
    for (var i = 0; i < hosts.length; i++) {
      var h = hosts[i], e = entries[h.getAttribute("data-fc")];
      if (!e || e.status === "fail") continue;
      var f = h._fc && frames.indexOf(h._fc) >= 0 ? h._fc : mount(h, e);
      f.want = Math.max(0, Math.min(1, +t || 0));
      pump(f);
    }
  }
  var waiters = [];
  function idle() { return frames.every(function (f) { return !f.host.isConnected || f.e.status === "fail" || (f.checked && !f.wait && f.want === f.shown); }); }
  function wake() {
    if (!idle()) return;
    var w = waiters; waiters = [];
    w.forEach(function (x) { clearTimeout(x.t); x.res(); });
  }
  function settled() {
    return new Promise(function (res) {
      if (idle()) return res();
      var x = { res: res, t: 0 };
      x.t = setTimeout(function () { waiters = waiters.filter(function (y) { return y !== x; }); res(); }, CHECK_MS + SEEK_MS);
      waiters.push(x);
    });
  }

  // ------------------------------------------------------------------ the storyboard's words

  function state(beat, note) {
    if (note) return { state: note === "no_code" ? "wait" : note === "ask" ? "ask" : "fail", code: note };
    var e = beat && byBeat(beat.id || beat);
    if (!e) return { state: "wait", code: null };
    return { state: e.status, code: e.code };
  }
  function chip(beat, note, lang) {
    css();
    var c = doc.createElement("span");
    function draw() {
      var s = state(beat, note);
      c.className = "fu-chip " + (s.state === "fail" ? "fu-cfail" : "fu-fx");
      c.textContent = s.state === "fail" ? why(s.code, lang) : s.state === "ask" ? T(lang, "ok") + ": " + T(lang, "ask")
        : T(lang, s.state === "ok" ? "ok" : s.state === "check" ? "check" : "wait");
    }
    draw();
    listeners.push(function () { if (c.isConnected) draw(); });
    return c;
  }
  // the parent's choice: special scenes allowed or not, with what they cost (only for "mode": "creative")
  // get() -> true (allowed) | false (refused) | null (not chosen yet): Approve waits for a choice (app/ui/film.js)
  function panel(o, lang, keptCustom, get, set) {
    css();
    var box = doc.createElement("section"), h = doc.createElement("h2"), p = doc.createElement("p"), cost = doc.createElement("p");
    var safe = doc.createElement("p"), row = doc.createElement("div"), state = doc.createElement("p");
    var yes = doc.createElement("button"), no = doc.createElement("button");
    box.className = "fc-panel";
    row.className = "fc-row";
    state.className = "fc-state";
    state.setAttribute("role", "status");
    [yes, no].forEach(function (b) { b.type = "button"; b.className = "fu-btn"; row.appendChild(b); });
    yes.classList.add("fc-allow");
    no.classList.add("fc-refuse");
    h.textContent = T(lang, "title");
    safe.textContent = T(lang, "safe");
    box.appendChild(h); box.appendChild(p); box.appendChild(cost); box.appendChild(safe); box.appendChild(row); box.appendChild(state);
    yes.addEventListener("click", function () { set(true); });
    no.addEventListener("click", function () { set(false); });
    function draw() {
      var ks = keptCustom(), v = get(), n = SLK.creative.estimate(ks.length);
      p.textContent = ks.length ? T(lang, "text", { beats: ks.map(function (k) { return T(lang, "beat", { n: k }); }).join(lang2(lang) === "ar" ? "، " : ", ") })
        : T(lang, "none");
      // what it costs, in a parent's words: the time the assistant spends writing (about 40 tokens a second)
      cost.textContent = ks.length ? T(lang, "cost", { n: n, time: SLK.film && SLK.film.minutes ? SLK.film.minutes(Math.max(30, Math.round(n / 40)), lang) : n }) : "";
      cost.hidden = !ks.length;
      yes.textContent = T(lang, "allow");
      no.textContent = T(lang, "refuse");
      yes.setAttribute("aria-pressed", v === true ? "true" : "false");
      no.setAttribute("aria-pressed", v === false ? "true" : "false");
      yes.disabled = no.disabled = !ks.length;
      state.textContent = !ks.length ? "" : v === true ? T(lang, "allowed") : v === false ? T(lang, "refused") : T(lang, "choose");
    }
    draw();
    box._draw = draw;
    return box;
  }

  // a beat whose scene is not written yet (or waits for the parent's yes): a card with its intent, never an empty frame
  function placeholder(beat, lang, waiting) {
    var K = SLK.kit, l = lang2(lang), dir = l === "ar" ? "rtl" : "ltr";
    return "<div class=\"fc-ph\" dir=\"" + dir + "\" lang=\"" + l + "\"><div class=\"fc-ph-in\"><span class=\"fc-ph-star\" aria-hidden=\"true\">✦</span>" +
      "<p class=\"fc-ph-int\" dir=\"auto\">" + K.esc(beat && beat.intent || "") + "</p><p class=\"fc-ph-line\">" + K.esc(T(lang, "ph") + (waiting ? " · " + T(lang, "ask") : "")) + "</p></div></div>";
  }

  // the app, before a film's (or storyboard's) scenes ever run on this device: one plain question, two answers
  function gate(beatNums, lang, onPick) {
    css();
    var box = doc.createElement("section"), p = doc.createElement("p"), row = doc.createElement("div");
    box.className = "fc-panel fc-gate";
    box.setAttribute("role", "region");
    row.className = "fc-row";
    p.textContent = T(lang, "gate", { beats: beatNums.map(function (k) { return T(lang, "beat", { n: k }); }).join(lang2(lang) === "ar" ? "، " : ", ") });
    var yes = doc.createElement("button"), no = doc.createElement("button");
    yes.type = no.type = "button";
    yes.className = "fu-btn fu-primary fc-gate-yes";
    no.className = "fu-btn fc-gate-no";
    yes.textContent = T(lang, "gate_yes");
    no.textContent = T(lang, "gate_no");
    yes.addEventListener("click", function () { onPick(true); });
    no.addEventListener("click", function () { onPick(false); });
    row.appendChild(yes); row.appendChild(no);
    box.appendChild(p); box.appendChild(row);
    return box;
  }

  SLK.film = SLK.film || {};
  SLK.film.custom = custom;
  SLK.creativeUi = { words: WORDS, why: why, frame: frame, sync: sync, settled: settled, state: state, chip: chip, panel: panel,
    placeholder: placeholder, gate: gate,
    onChange: function (fn) { listeners.push(fn); }, CHECK_MS: CHECK_MS, SEEK_MS: SEEK_MS,
    _entries: entries, _frames: function () { return frames.slice(); } };
})(typeof globalThis !== "undefined" ? globalThis : this);
