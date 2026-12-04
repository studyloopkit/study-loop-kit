/* Study Loop Kit — play shell (contract §2, plan §4.3, §15.1 B1, B2, B6–B8).
 *
 * SLK.play.run(el, opts) -> {results, destroy}
 *   opts = {lesson, variants, g, sink?, assetUrl?, onExit(), onAgain(), onDone(results), onEvent(event),
 *           lessonOf(index) -> lesson      the lesson of item `index` (a session may mix lessons); default opts.lesson
 *           assetUrlFor(lesson) -> fn      the picture address function for that lesson; default opts.assetUrl
 *           start, done: [bool]            resume: start at `start`, items marked done are passed over (B2)
 *           readAloud(index) -> bool       the item is offered read-aloud at once (a skill right only when read to)
 *           onRecord(index, event)         called with every saved answer at once (B1: the app saves it)
 *           onSkip(index, why)             an item that could not be drawn
 *           renderEnd(stage, results)      draws the end screen instead of the default one
 *           intro                          a line shown above the first item (Stage 9: the diagnostic test says
 *                                          it only looks at what the child already knows)
 *           override: false                no "My answer was right" button}
 *   Runs the variants one by one: progress dots, the item, help buttons, feedback, "Next".
 *   First attempt only: one record per item, from the component's first report(). Components that compare typed
 *   answers (cloze, passage) give one more try for a near answer and report only the final try (B6). The record is
 *   built with SLK.evidence.make, where "app", and:
 *     support  "hint" (hint shown) > "read_aloud" (the item was read: device voice, recorded clip or a grown-up) >
 *              what the component reports when it is "oral_only" or "unknown" > "none"
 *     by       what the component reports when it is "parent_tap" or "parent_override", else "auto"
 *   An item whose component fails to draw is skipped and listed in results.problems (plan §15.2).
 *   item.media is drawn above the item: the picture when assetUrl gives an address, else its description; not when
 *   the component draws it itself (SLK.kit.ownMedia(item): component.json "own_media", a picture diagram, contract §4).
 *   A display-only item ("answer": "none", contract §4; the scheduler never picks one) is shown with "Next" at once,
 *   without help buttons, and nothing is recorded.
 *
 * Read-aloud, three levels (plan §4.3), each falling back to the next; all three record support "read_aloud":
 *   1. SLK.play.voices: providers {available(variant, ctx) -> bool, speak(variant, ctx, el) -> Promise|void, stop()?} —
 *      recorded clips (app/ui/voice.js puts its provider first: every line of the item has a stored clip);
 *   2. SLK.play.deviceVoice: the device's own speech (speechSynthesis) when it has a voice for the lesson language;
 *      it reads SLK.voice.speechText(variant, lang), the same lines the clips hold (the card's text otherwise);
 *   3. else the speaker shows "Ask a grown-up to read it" with a confirm button (B8).
 * "My answer was right" (B7): after an answer judged wrong by the app, the child may ask; a grown-up confirms and
 *   a correction event is recorded: full marks, by "parent_override", "replaces" the app's event (contract §5).
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};

  function el(doc, tag, cls, text) {
    var n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }

  // ------------------------------------------------------------------ level 2: the device voice

  function synth() {
    var ss = root.speechSynthesis;
    return ss && typeof ss.getVoices === "function" && typeof ss.speak === "function" &&
      typeof root.SpeechSynthesisUtterance === "function" ? ss : null;
  }

  function deviceVoiceFor(lang) {
    var ss = synth();
    if (!ss) return null;
    var want = String(lang || "").slice(0, 2).toLowerCase(), list;
    try { list = ss.getVoices() || []; } catch (e) { return null; }
    var best = null;
    for (var i = 0; i < list.length; i++) {
      var l = String(list[i] && list[i].lang || "").toLowerCase().replace("_", "-");
      if (l.slice(0, 2) === want && (!best || (list[i].localService && !best.localService))) best = list[i];
    }
    return best;
  }

  var deviceVoice = {
    available: function (v, ctx) { return !!deviceVoiceFor(ctx && ctx.lang); },
    speak: function (v, ctx, node) {
      var ss = synth(), voice = deviceVoiceFor(ctx && ctx.lang);
      if (!ss || !voice) return;
      // the same lines as the recorded clips (SLK.voice.speechText: numbers said as words, a cloze gap never
      // read out); a component SLK.voice does not know is read from the card as it is drawn
      var text = SLK.voice && typeof SLK.voice.speechText === "function" ? SLK.voice.speechText(v, ctx && ctx.lang) : "";
      if (!text) text = node ? String(node.innerText || node.textContent || "") : String(v.prompt || "");
      text = text.replace(/\s+/g, " ").trim();
      if (!text) return;
      var u = new root.SpeechSynthesisUtterance(text);
      try { u.voice = voice; } catch (e) { /* a voice object the browser does not accept: the language still picks one */ }
      u.lang = voice.lang;
      u.rate = 0.9;
      try { ss.cancel(); } catch (e) { /* nothing playing */ }
      ss.speak(u);
    },
    stop: function () { var ss = synth(); if (ss) { try { ss.cancel(); } catch (e) { /* ignore */ } } }
  };

  function voiceFor(v, ctx) {
    var list = (SLK.play.voices || []).concat([SLK.play.deviceVoice]);
    for (var i = 0; i < list.length; i++) {
      try { if (list[i] && list[i].available(v, ctx)) return list[i]; } catch (e) { /* a broken voice is skipped */ }
    }
    return null;
  }

  // ------------------------------------------------------------------ the runner

  function run(host, opts) {
    var doc = host.ownerDocument, variants = opts.variants || [];
    var K = SLK.kit;
    var lessonOf = typeof opts.lessonOf === "function" ? opts.lessonOf : function () { return opts.lesson; };
    var first = opts.lesson || lessonOf(0) || {};
    var assetUrl = typeof opts.assetUrl === "function" ? opts.assetUrl : null;
    var base = K.ctx({ lang: first.lang, dir: first.dir, digits: first.digits, g: opts.g, assetUrl: assetUrl, lesson: first });
    var t = base.t;
    var done = variants.map(function (v, k) { return !!(opts.done && opts.done[k]); });
    var results = { records: [], problems: [], right: 0, alone: 0, help: 0,
      total: done.filter(function (d) { return !d; }).length };
    var i = typeof opts.start === "number" && opts.start >= 0 ? opts.start : 0;
    var current = null, alive = true;

    function nextOpen(k) {
      while (k < variants.length && done[k]) k++;
      return k;
    }
    i = nextOpen(i);
    var introAt = typeof opts.intro === "string" && opts.intro ? i : -1;

    host.textContent = "";
    var wrap = el(doc, "div", "play");
    wrap.setAttribute("dir", base.dir);
    wrap.setAttribute("lang", base.lang);
    var top = el(doc, "div", "play-top");
    var exit = el(doc, "button", "play-x", "✕");
    exit.type = "button";
    exit.setAttribute("aria-label", t("back"));
    exit.addEventListener("click", function () { if (opts.onExit) opts.onExit(); });
    var dots = el(doc, "ol", "play-dots");
    top.appendChild(exit);
    top.appendChild(dots);
    wrap.appendChild(top);
    var stage = el(doc, "div", "play-stage");
    wrap.appendChild(stage);
    host.appendChild(wrap);

    var dotEls = variants.map(function () { var d = el(doc, "li", "dot"); dots.appendChild(d); return d; });

    function paintDots() {
      dotEls.forEach(function (d, k) {
        d.className = "dot" + (done[k] ? " dot-done" : k === i ? " dot-now" : "");
      });
      dots.setAttribute("aria-label", t("item_of", { n: K.digits(Math.min(i + 1, variants.length), base), m: K.digits(variants.length, base) }));
    }

    // the item's picture (item.media), above the item; its description when the picture cannot be shown
    function media(v, ctx) {
      var m = v.media;
      if (!m || typeof m !== "object" || typeof m.image !== "string") return null;
      var alt = typeof m.alt === "string" ? K.digits(m.alt, ctx) : "";
      var url = ctx.assetUrl ? ctx.assetUrl(m.image) : null;
      var fig = el(doc, "figure", "play-media");
      if (url && Array.isArray(m.crop) && K.picture) {
        // the crop box of the book's photo (contract §8.13): SLK.kit.picture builds it from escaped values only
        fig.className = "play-media play-media-crop";
        fig.innerHTML = K.picture(m, url, { maxH: "38vh" });
        return fig;
      }
      if (url) {
        var img = doc.createElement("img");
        img.src = url;        // an address from the app (data: picture or the lesson folder), never lesson HTML
        img.alt = alt;
        img.decoding = "async";
        fig.appendChild(img);
        return fig;
      }
      if (!alt) return null;
      fig.className = "play-media play-media-alt";
      var cap = el(doc, "figcaption", null, t("picture") + ": ");
      var span = el(doc, "span", null, alt);
      span.setAttribute("dir", "auto");
      cap.appendChild(span);
      fig.appendChild(cap);
      return fig;
    }

    function stopVoice() {
      try { SLK.play.deviceVoice.stop(); } catch (e) { /* ignore */ }
      (SLK.play.voices || []).forEach(function (p) { if (p && typeof p.stop === "function") { try { p.stop(); } catch (e) { /* ignore */ } } });
    }

    function show() {
      if (!alive) return;
      if (current && current.destroy) { try { current.destroy(); } catch (e) { /* ignore */ } }
      current = null;
      stopVoice();
      stage.textContent = "";
      paintDots();
      if (i >= variants.length) return end();

      var index = i;
      var v = variants[i], comp = SLK.components[v.type], spec = K.spec(v.type) || {};
      var L = lessonOf(i) || first;
      var lessonId = K.lessonKey(L);
      var itemAsset = typeof opts.assetUrlFor === "function" ? opts.assetUrlFor(L) : assetUrl;
      var ctx = K.ctx({ lang: L.lang || base.lang, dir: L.dir, digits: L.digits, g: opts.g, number: i + 1, assetUrl: itemAsset, lesson: L });
      var tt = ctx.t;
      wrap.setAttribute("dir", ctx.dir);
      wrap.setAttribute("lang", ctx.lang);
      var help = { read: false, hint: false }, reported = false;

      var card = el(doc, "div", "play-card");
      var pic = media(v, ctx);
      // a component that draws the item's picture itself (SLK.kit.ownMedia: "own_media", e.g. a picture diagram) is not repeated
      if (pic && !(SLK.kit.ownMedia && SLK.kit.ownMedia(v))) card.appendChild(pic);
      var item = el(doc, "div", "play-item");
      card.appendChild(item);
      if (index === introAt) {
        var intro = el(doc, "p", "play-intro", opts.intro);
        intro.setAttribute("dir", "auto");
        stage.appendChild(intro);
      }
      stage.appendChild(card);
      // a soft click when the child taps inside the question (the answer's own sound wins: it is played first)
      item.addEventListener("click", function (e) {
        var b = e.target && e.target.closest ? e.target.closest("button") : null;
        if (b && !b.disabled && !reported && SLK.sounds) SLK.sounds.play("tap");
      });

      // read-aloud: one speaker button; the device or a recording reads, else a grown-up does (B8)
      var tools = el(doc, "div", "play-help");
      var listen = el(doc, "button", "help-btn help-listen" + (opts.readAloud && opts.readAloud(i) ? " help-strong" : ""), tt("listen"));
      listen.type = "button";
      listen.setAttribute("aria-pressed", "false");
      // no device voice where it would spoil the task: a timed reading (component.json "listen": false) or Quran text
      var lsp = K.spec(v.type);
      if ((lsp && lsp.listen === false) || v.quran === true) listen.hidden = true;
      tools.appendChild(listen);
      var ask = el(doc, "div", "play-ask");
      ask.hidden = true;
      ask.appendChild(el(doc, "p", "play-ask-line", tt("ask_adult")));
      var adult = el(doc, "button", "help-btn help-read", tt("adult_done"));
      adult.type = "button";
      adult.setAttribute("aria-pressed", "false");
      ask.appendChild(adult);

      function markRead() {
        help.read = true;
        listen.setAttribute("aria-pressed", "true");
        adult.setAttribute("aria-pressed", "true");
      }
      adult.addEventListener("click", function () {
        if (reported) return;
        markRead();
        ask.hidden = true;
      });
      listen.addEventListener("click", function () {
        if (reported) return;
        var voice = voiceFor(v, ctx);
        if (voice) {
          markRead();
          try { voice.speak(v, ctx, card); } catch (e) { ask.hidden = false; }
        } else {
          ask.hidden = !ask.hidden;
        }
      });

      var hintBox = null;
      if (typeof v.hint === "string" && v.hint) {
        var hb = el(doc, "button", "help-btn help-hint", tt("hint"));
        hb.type = "button";
        hintBox = el(doc, "p", "play-hint", K.digits(v.hint, ctx));
        hintBox.hidden = true;
        hb.addEventListener("click", function () {
          if (reported) return;
          help.hint = true;
          hintBox.hidden = false;
          hb.setAttribute("aria-pressed", "true");
        });
        tools.appendChild(hb);
      }
      stage.insertBefore(tools, card);
      stage.insertBefore(ask, card);
      if (hintBox) stage.insertBefore(hintBox, card);

      var feedback = el(doc, "p", "play-feedback");
      feedback.setAttribute("aria-live", "polite");
      stage.appendChild(feedback);

      // "My answer was right" (B7): hidden until an answer is judged wrong by the app
      var claim = el(doc, "button", "play-claim", tt("my_right"));
      claim.type = "button";
      claim.hidden = true;
      var confirm = el(doc, "div", "play-confirm");
      confirm.hidden = true;
      confirm.appendChild(el(doc, "p", "play-confirm-q", tt("override_q")));
      var yes = el(doc, "button", "btn btn-primary play-yes", tt("override_yes"));
      yes.type = "button";
      var no = el(doc, "button", "btn play-no", tt("override_no"));
      no.type = "button";
      var row = el(doc, "div", "play-confirm-row");
      row.appendChild(yes);
      row.appendChild(no);
      confirm.appendChild(row);
      stage.appendChild(claim);
      stage.appendChild(confirm);

      var next = el(doc, "button", "play-next", tt(nextOpen(i + 1) >= variants.length ? "finish" : "next"));
      next.type = "button";
      next.hidden = true;
      next.addEventListener("click", function () { done[index] = true; i = nextOpen(i + 1); show(); });
      stage.appendChild(next);

      function save(ev) {
        var check = SLK.evidence.validate(ev);
        if (!check.valid) {
          results.problems.push({ item: v.id, error: "record not valid", errors: check.errors });
          results.unsaved = (results.unsaved || 0) + 1;
          return false;
        }
        results.records.push(ev);
        if (opts.sink) opts.sink.add([ev]).catch(function () { /* the record stays in results */ });
        if (opts.onRecord) { try { opts.onRecord(index, ev); } catch (e) { results.unsaved = (results.unsaved || 0) + 1; } }
        if (opts.onEvent) opts.onEvent(ev);
        return true;
      }

      function report(r) {
        if (reported || !alive) return;
        reported = true;
        if (spec.answer === "none") { next.hidden = false; return; } // a display-only item: read, never recorded
        r = r || {};
        var max = typeof r.max === "number" && isFinite(r.max) && r.max > 0 ? r.max : 1;
        var score = typeof r.score === "number" && isFinite(r.score) ? Math.max(0, Math.min(max, r.score)) : (r.correct ? max : 0);
        var support = help.hint ? "hint" : help.read ? "read_aloud" :
          (r.support === "oral_only" || r.support === "unknown") ? r.support : "none";
        var by = r.by === "parent_tap" || r.by === "parent_override" ? r.by : "auto";
        // what the child answered when it was not right, in a few words: the page for the assistant shows it (D1)
        var note = score < max && SLK.exchange && typeof SLK.exchange.noteOf === "function" ? SLK.exchange.noteOf(v.type, r.detail) : "";
        var ev = SLK.evidence.make({
          lesson: lessonId, skill: v.skill, item: v.id, component: v.type,
          score: score, max: max, support: support,
          response: r.response || spec.answer || "selected", where: "app", by: by, note: note || null
        });
        var saved = save(ev);
        var right = score / max >= 0.75; // "right" for skill status (contract §5); the child sees full marks only
        if (score === max) results.right++;
        if (support === "none") results.alone++; else results.help++;
        // a wrong answer gets a gentle "not yet" for the child, never a bare "0 of 1"
        feedback.textContent = score === max ? tt("right") : score > 0 ? K.digits(tt("part", { score: score, max: max }), ctx) : tt("not_yet_fb");
        feedback.className = "play-feedback " + (score === max ? "fb-ok" : right ? "fb-mid" : score > 0 ? "fb-bad" : "fb-not");
        if (SLK.sounds) SLK.sounds.play(score === max ? "right" : score > 0 ? "part" : "wrong");
        Array.prototype.forEach.call(tools.querySelectorAll("button"), function (b) { b.disabled = true; });
        adult.disabled = true;
        ask.hidden = true;
        stopVoice();
        if (saved && score < max && by === "auto" && opts.override !== false) {
          claim.hidden = false;
          claim.addEventListener("click", function () { claim.hidden = true; confirm.hidden = false; });
          no.addEventListener("click", function () { confirm.hidden = true; claim.hidden = false; });
          yes.addEventListener("click", function () {
            confirm.hidden = true;
            var fix = SLK.evidence.make({
              lesson: ev.lesson, skill: ev.skill, item: ev.item, component: ev.component,
              score: ev.max, max: ev.max, support: ev.support, response: ev.response, where: ev.where,
              by: "parent_override", replaces: ev.id
            });
            if (save(fix)) {
              results.right++;
              feedback.textContent = tt("override_done");
              feedback.className = "play-feedback fb-ok";
            }
          });
        }
        next.hidden = false;
        try { next.focus({ preventScroll: true }); } catch (e) { /* old browsers */ }
      }

      try {
        if (!comp || !comp.play || typeof comp.play.mount !== "function") throw new Error("no play view for " + v.type);
        current = comp.play.mount(item, v, ctx, report) || null;
        // a display-only item (a callout, a diagram; contract §4) is read, never answered: no help, no record, "Next"
        if (spec.answer === "none") { results.total--; tools.hidden = true; next.hidden = false; }
      } catch (e) {
        results.problems.push({ item: v.id, error: String(e && e.message || e) });
        item.textContent = "";
        item.appendChild(el(doc, "p", "play-skip", tt("skipped")));
        tools.hidden = true;
        next.hidden = false;
        results.total--;
        if (opts.onSkip) { try { opts.onSkip(index, String(e && e.message || e)); } catch (x) { /* ignore */ } }
      }
    }

    function end() {
      if (SLK.sounds && results.total > 0) SLK.sounds.play("done");
      if (typeof opts.renderEnd === "function") {
        opts.renderEnd(stage, results);
        if (opts.onDone) opts.onDone(results);
        return;
      }
      var box = el(doc, "div", "play-end");
      box.appendChild(el(doc, "h2", null, t("done_title")));
      box.appendChild(el(doc, "p", "end-line", K.digits(t("done_line", { n: results.right, m: results.total }), base)));
      box.appendChild(el(doc, "p", "end-help", K.digits(t("alone_help", { a: results.alone, h: results.help }), base)));
      if (results.unsaved) box.appendChild(el(doc, "p", "end-warn", K.digits(t("not_saved", { n: results.unsaved }), base)));
      var row = el(doc, "div", "end-actions");
      var again = el(doc, "button", "btn btn-primary", t("again"));
      again.type = "button";
      again.addEventListener("click", function () { if (opts.onAgain) opts.onAgain(); });
      var back = el(doc, "button", "btn", t("back"));
      back.type = "button";
      back.addEventListener("click", function () { if (opts.onExit) opts.onExit(); });
      row.appendChild(again);
      row.appendChild(back);
      box.appendChild(row);
      stage.appendChild(box);
      if (opts.onDone) opts.onDone(results);
    }

    show();
    return {
      results: results,
      destroy: function () {
        alive = false;
        stopVoice();
        if (current && current.destroy) { try { current.destroy(); } catch (e) { /* ignore */ } }
        host.textContent = "";
      }
    };
  }

  SLK.play = { run: run, voices: [], deviceVoice: deviceVoice };
})(typeof globalThis !== "undefined" ? globalThis : this);
