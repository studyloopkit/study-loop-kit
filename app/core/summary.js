/* Study Loop Kit — the lesson summary «مُلَخَّصُ الدَّرْس» (Stage 8). Pure: no DOM, no storage, no network.
 *
 * Built from the lesson itself, with no new writing: the title, then per skill (lesson order) its name, its book
 * pages, its optional "summary" (1-3 sentences the assistant may write in the lesson file), its fact items
 * (front = the term or question, back = the meaning, example) and its "traps" as a gentle «اِنْتَبِهْ» line.
 *
 * THE RULE for the other items (said once here, in docs/ARCHITECTURE.md §8.9 and on nothing else):
 *   only texts with no gap (…, ..., __, {…}: those are questions, not facts) are shown. Per skill, in lesson order:
 *   every `sequence` (up to 5) as one compact line of its steps in order (an order the child learns: the months,
 *   the parts of the day; the practice sheet asks for them); then the first `classify` and the first `match` — at
 *   most 1 of these for a skill that has fact items, 2 for one that has none: a classify shows each group with 3
 *   examples, a match its first 4 pairs (the rest sit behind "more" on screen; never on paper). A skill with no
 *   fact item and no view shows what the child practises instead: the teacher's words, else the first 3
 *   instructions of its items. A skill's "summary" is at most 400 letters (longer: cut at a word, with …).
 *
 * SLK.summary.data(lesson, {g}) -> {id, version, title, lang, dir, digits, skills: [{id, name, pages, summary,
 *   color, facts: [{item, term, meaning, example}], traps: [text], views: [{kind: "sequence", item, caption,
 *   steps, timeline, ends} | {kind: "classify", item, caption, groups: [{name, members}]} | {kind: "match", item,
 *   caption, columns, pairs: [[a, b]]}], practise: [text]}], empty}     empty: nothing at all to show
 * SLK.summary.blocks(data, {g}) -> [html]    the header, then each skill as small blocks (its head with its first
 *   part, then each fact, view and line), so the paper shell packs the A4 pages tightly; every lesson text escaped
 * SLK.summary.html(data, {g}) -> html         the blocks in one <div class="sm-doc"> (the screen view)
 * SLK.summary.speech(data, k, lang) -> text  what the device voice reads for skill k (k = -1: the whole summary),
 *   numbers as words (SLK.voice.spoken when loaded)
 * SLK.summary.words(lang, key, g) -> text     the summary's own few words, in the lesson's language (ar, fr, en)
 * SLK.summary.jobName(lesson) -> "الحَدَثُ وَالمَكانُ وَالزَّمان - مُلَخَّصُ الدَّرْس"   the print job's and the PDF's name
 * SLK.summary.minutes(data) -> the minutes a child needs to read it (60 words a minute, at least 1)
 * blocks/html opts.screen: the rest of long lists behind «المَزيد» (never on paper)
 * SLK.summary.css -> the summary's styles (screen and A4), added once by the page that shows it
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};

  var KINDS = ["sequence", "classify", "match"];
  var COLORS = 6;
  var MAX_MEMBERS = 3, MAX_PAIRS = 4, MAX_MORE = 9, MAX_STEPS = 20, MAX_PRACTISE = 3, MAX_SEQ = 5, SUMMARY_MAX = 400;
  var WPM = 60; // a Year-3 child reading to revise: about 60 words a minute (the Home card's minutes)
  var GAP = /…|\.\.\.|_{2,}|[{}]/;

  var WORDS = {
    ar: { kicker: "مُلَخَّصُ الدَّرْس", pages: "صَفَحاتُ الكِتاب", example: "مِثال", order: "التَّرْتيب", more: "المَزيد",
      unreviewed: "لَمْ يُراجِعْ مُعَلِّمٌ هذا الدَّرْسَ بَعْد: إِنْ رَأَيْتُمْ خَطَأً فَأَخْبِروا مُساعِدَكُم.",
      trap: { m: "اِنْتَبِهْ", f: "اِنْتَبِهي", n: "اِنْتِباه" }, practise: "التَّمْرين",
      empty: "لا شَيْءَ يُلَخَّصُ في هذا الدَّرْسِ بَعْد." },
    fr: { kicker: "Résumé de la leçon", pages: "pages du livre", example: "exemple", order: "Dans l’ordre", more: "La suite",
      unreviewed: "Aucun enseignant n’a encore relu cette leçon : si vous voyez une erreur, dites-le à votre assistant.",
      trap: "Attention", practise: "Exercice", empty: "Cette leçon n’a encore rien à résumer." },
    en: { kicker: "Lesson summary", pages: "book pages", example: "example", order: "In order", more: "More",
      unreviewed: "No teacher has reviewed this lesson yet: if you see a mistake, tell your assistant.",
      trap: "Watch out", practise: "Exercise", empty: "This lesson has nothing to summarise yet." }
  };

  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
  function str(v) { return typeof v === "string" ? v.replace(/^\s+|\s+$/g, "") : ""; }
  function text(v) { return typeof v === "string" ? str(v) : isObj(v) && typeof v.text === "string" ? str(v.text) : ""; }
  function lang2(l) { var s = String(l || "").slice(0, 2).toLowerCase(); return WORDS[s] ? s : "en"; }

  function words(lang, key, g) {
    var L = WORDS[lang2(lang)], w = L[key];
    if (isObj(w)) w = w[g === "m" || g === "f" ? g : "n"];
    return typeof w === "string" ? w : key;
  }

  // ------------------------------------------------------------------ data

  function view(it) {
    var caption = str(it.prompt);
    if (it.type === "sequence") {
      var steps = (Array.isArray(it.steps) ? it.steps : []).map(text).filter(Boolean).slice(0, MAX_STEPS);
      if (steps.length < 2 || steps.some(function (s) { return GAP.test(s); })) return null;
      var ends = Array.isArray(it.ends) && it.ends.length === 2 && text(it.ends[0]) && text(it.ends[1]) ? [text(it.ends[0]), text(it.ends[1])] : null;
      return { kind: "sequence", item: it.id, caption: caption, steps: steps, timeline: it.timeline === true, ends: ends };
    }
    if (it.type === "classify") {
      if (!isObj(it.groups)) return null;
      var groups = [], bad = false;
      Object.keys(it.groups).forEach(function (name) {
        var list = Array.isArray(it.groups[name]) ? it.groups[name].map(text).filter(Boolean) : [];
        if (GAP.test(name) || list.some(function (s) { return GAP.test(s); })) bad = true;
        if (str(name) && list.length) groups.push({ name: str(name), members: list.slice(0, MAX_MEMBERS), more: list.slice(MAX_MEMBERS, MAX_MEMBERS + MAX_MORE) });
      });
      return bad || groups.length < 2 ? null : { kind: "classify", item: it.id, caption: caption, groups: groups };
    }
    if (it.type === "match") {
      var pairs = [], gap = false;
      (Array.isArray(it.pairs) ? it.pairs : []).forEach(function (p) {
        if (!Array.isArray(p) || p.length !== 2) return;
        var a = text(p[0]), b = text(p[1]);
        if (GAP.test(a) || GAP.test(b)) gap = true;
        if (a && b) pairs.push([a, b]);
      });
      if (gap || pairs.length < 2) return null;
      var cols = Array.isArray(it.columns) && it.columns.length === 2 && text(it.columns[0]) && text(it.columns[1]) ? [text(it.columns[0]), text(it.columns[1])] : null;
      return { kind: "match", item: it.id, caption: caption, columns: cols, pairs: pairs.slice(0, MAX_PAIRS), more: pairs.slice(MAX_PAIRS, MAX_PAIRS + MAX_MORE) };
    }
    return null;
  }

  function data(lesson) {
    var L = isObj(lesson) ? lesson : {};
    var lang = str(L.lang) || "ar";
    var out = { id: str(L.id), version: str(L.version), title: str(L.title), lang: lang, reviewed: L.reviewed_by_teacher === true,
      dir: L.dir === "ltr" || L.dir === "rtl" ? L.dir : (/^(ar|fa|ur|he)/.test(lang) ? "rtl" : "ltr"),
      digits: L.digits === "eastern" ? "eastern" : "western", skills: [], empty: true };
    var items = (Array.isArray(L.items) ? L.items : []).filter(function (it) { return isObj(it) && typeof it.type === "string"; });
    var seen = Object.create(null);
    (Array.isArray(L.skills) ? L.skills : []).forEach(function (s) {
      if (!isObj(s) || !str(s.id) || !str(s.name) || seen[s.id]) return;
      seen[s.id] = true;
      var own = items.filter(function (it) { return it.skill === s.id; });
      var facts = own.filter(function (it) { return it.type === "fact" && str(it.front) && str(it.back); }).map(function (it) {
        var f = { item: it.id, term: str(it.front), meaning: str(it.back), example: str(it.example) || null };
        // the book's picture of the fact (item.media, contract §8.13), drawn when the page has its address
        if (isObj(it.media) && str(it.media.image)) f.media = it.media;
        return f;
      });
      // every gap-free sequence (an order to learn), then the first classify and match (1 with facts, else 2)
      var views = [], kinds = Object.create(null), max = facts.length ? 1 : 2, others = 0, seqs = 0;
      own.forEach(function (it) {
        if (it.type !== "sequence" || seqs >= MAX_SEQ) return;
        var v = view(it);
        if (v) { seqs++; views.push(v); }
      });
      own.forEach(function (it) {
        if (others >= max || kinds[it.type] || it.type === "sequence" || KINDS.indexOf(it.type) < 0) return;
        var v = view(it);
        if (v) { kinds[it.type] = true; others++; views.push(v); }
      });
      var practise = [];
      if (!facts.length && !views.length) {
        if (str(s.teacher_wording)) practise.push(str(s.teacher_wording));
        else own.forEach(function (it) {
          var p = str(it.prompt);
          if (p && !GAP.test(p) && practise.length < MAX_PRACTISE && practise.indexOf(p) < 0) practise.push(p);
        });
      }
      var pages = typeof s.pages === "number" && isFinite(s.pages) ? String(s.pages) : str(s.pages);
      var sum = str(s.summary);
      if (Array.from(sum).length > SUMMARY_MAX) { // the loader refuses it (maxLength); the summary still never overflows a page
        var cut = Array.from(sum).slice(0, SUMMARY_MAX).join(""), sp = cut.lastIndexOf(" ");
        sum = (sp > SUMMARY_MAX * 0.6 ? cut.slice(0, sp) : cut).replace(/[\s،,.;:]+$/, "") + "…";
      }
      var sk = { id: s.id, name: str(s.name), pages: pages || null, summary: sum || null,
        color: out.skills.length % COLORS, facts: facts,
        traps: (Array.isArray(s.traps) ? s.traps : []).map(str).filter(Boolean), views: views, practise: practise };
      if (sk.summary || facts.length || views.length || sk.traps.length || practise.length) out.empty = false;
      out.skills.push(sk);
    });
    return out;
  }

  // ------------------------------------------------------------------ HTML (every lesson text escaped)

  function esc(s) {
    if (SLK.kit && SLK.kit.esc) return SLK.kit.esc(s);
    return String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c];
    });
  }
  function show(s, d) {
    var t = String(s === null || s === undefined ? "" : s);
    if (SLK.digits && SLK.digits.show) t = SLK.digits.show(t, d.digits);
    return esc(t);
  }

  // the rest of a list, on screen only, behind "more" (a native <details>: no script, keyboard and reader friendly)
  function moreHtml(list, d, screen, one) {
    if (!screen || !list || !list.length) return "";
    return "<details class=\"sm-fold\"><summary>" + esc(words(d.lang, "more")) + " <bdi dir=\"ltr\">+" + show(String(list.length), d) + "</bdi></summary>" +
      list.map(one).join("") + "</details>";
  }

  function viewHtml(v, d, screen) {
    var cap = v.caption ? "<p class=\"sm-cap\">" + show(v.caption, d) + "</p>" : "";
    if (v.kind === "sequence") {
      var ends = v.ends ? "<p class=\"sm-ends\"><span>" + show(v.ends[0], d) + "</span><span class=\"sm-arrow\" aria-hidden=\"true\">" +
        (d.dir === "rtl" ? "←" : "→") + "</span><span>" + show(v.ends[1], d) + "</span></p>" : "";
      return "<div class=\"sm-view sm-seq" + (v.timeline ? " sm-timeline" : "") + "\" data-item=\"" + esc(v.item) + "\">" + cap + ends +
        "<ol class=\"sm-steps\">" + v.steps.map(function (s) { return "<li><span dir=\"auto\">" + show(s, d) + "</span></li>"; }).join("") + "</ol></div>";
    }
    if (v.kind === "classify") {
      return "<div class=\"sm-view sm-groups\" data-item=\"" + esc(v.item) + "\">" + cap + v.groups.map(function (g) {
        return "<p class=\"sm-group\"><b class=\"sm-gname\" dir=\"auto\">" + show(g.name, d) + "</b> <span class=\"sm-members\">" +
          g.members.map(function (m) { return "<span dir=\"auto\">" + show(m, d) + "</span>"; }).join("") + "</span>" +
          moreHtml(g.more, d, screen, function (m) { return "<span class=\"sm-mi\" dir=\"auto\">" + show(m, d) + "</span>"; }) + "</p>";
      }).join("") + "</div>";
    }
    var cols = v.columns ? "<p class=\"sm-cols\"><span>" + show(v.columns[0], d) + "</span><span class=\"sm-arrow\" aria-hidden=\"true\">" +
      (d.dir === "rtl" ? "←" : "→") + "</span><span>" + show(v.columns[1], d) + "</span></p>" : "";
    return "<div class=\"sm-view sm-pairs\" data-item=\"" + esc(v.item) + "\">" + cap + cols + "<p class=\"sm-plist\">" +
      v.pairs.map(function (p) {
        return "<span class=\"sm-pair\"><b dir=\"auto\">" + show(p[0], d) + "</b><span class=\"sm-arrow\" aria-hidden=\"true\">" +
          (d.dir === "rtl" ? "←" : "→") + "</span><span dir=\"auto\">" + show(p[1], d) + "</span></span>";
      }).join("") + "</p>" + moreHtml(v.more, d, screen, function (p) {
        return "<span class=\"sm-pair\"><b dir=\"auto\">" + show(p[0], d) + "</b><span class=\"sm-arrow\" aria-hidden=\"true\">" +
          (d.dir === "rtl" ? "←" : "→") + "</span><span dir=\"auto\">" + show(p[1], d) + "</span></span>";
      }) + "</div>";
  }

  // A skill is several small blocks (its head with the first part, then each fact, view, line on its own), all with
  // the skill's colour, so the paper shell packs the pages tightly and never leaves a heading alone at a page foot.
  // "8-11, 16-18" -> each range isolated left to right, joined in the page's own way ("، " in Arabic)
  function pagesHtml(pages, d) {
    var parts = String(pages).split(/\s*[,،;]\s*/).filter(Boolean);
    return parts.map(function (x) { return "<bdi dir=\"ltr\">" + show(x, d) + "</bdi>"; }).join(/^ar/.test(d.lang) ? "، " : ", ");
  }

  function skillParts(s, k, d, g, screen, assetUrl) {
    var parts = [];
    s.facts.forEach(function (f) {
      var url = f.media && typeof assetUrl === "function" ? assetUrl(f.media.image) : null;
      var pic = url && SLK.kit && SLK.kit.picture ? SLK.kit.picture(f.media, url, { maxH: screen ? "200px" : "42mm" }) : "";
      parts.push("<div class=\"sm-fact\" data-item=\"" + esc(f.item) + "\">" + (pic ? "<figure class=\"sm-pic\">" + pic + "</figure>" : "") +
        "<p class=\"sm-term\" dir=\"auto\">" + show(f.term, d) + "</p>" +
        "<p class=\"sm-meaning\" dir=\"auto\">" + show(f.meaning, d) + "</p>" +
        (f.example ? "<p class=\"sm-ex\"><b>" + esc(words(d.lang, "example")) + ":</b> <span dir=\"auto\">" + show(f.example, d) + "</span></p>" : "") +
        "</div>");
    });
    s.views.forEach(function (v) { parts.push(viewHtml(v, d, screen)); });
    s.practise.forEach(function (p) {
      parts.push("<p class=\"sm-do\"><b>" + esc(words(d.lang, "practise")) + ":</b> <span dir=\"auto\">" + show(p, d) + "</span></p>");
    });
    s.traps.forEach(function (t) {
      parts.push("<p class=\"sm-trap\"><b>" + esc(words(d.lang, "trap", g)) + ":</b> <span dir=\"auto\">" + show(t, d) + "</span></p>");
    });
    var head = "<h2 class=\"sm-name\"><span class=\"sm-n\">" + esc(SLK.digits && SLK.digits.show ? SLK.digits.show(String(k + 1), d.digits) : String(k + 1)) +
      "</span><span class=\"sm-title\" dir=\"auto\">" + show(s.name, d) + "</span></h2>";
    if (s.pages) head += "<p class=\"sm-pages\">" + esc(words(d.lang, "pages")) + " " + pagesHtml(s.pages, d) + "</p>";
    if (s.summary) head += "<p class=\"sm-sum\" dir=\"auto\">" + show(s.summary, d) + "</p>";
    parts[0] = head + (parts[0] || "");
    return parts.map(function (body, i) {
      return "<section class=\"sm-skill sm-c" + s.color + (i === 0 ? " sm-first" : " sm-more") + (i === parts.length - 1 ? " sm-last" : "") +
        "\" data-skill=\"" + esc(s.id) + "\">" + body + "</section>";
    });
  }

  function blocks(d, opts) {
    var g = opts && (opts.g === "m" || opts.g === "f") ? opts.g : null, screen = !!(opts && opts.screen);
    // a lesson no teacher has reviewed says so to the parent (the summary and the PDF repeat its texts as facts)
    var out = ["<header class=\"sm-head\"><p class=\"sm-kicker\">" + esc(words(d.lang, "kicker")) + "</p>" +
      "<h1 dir=\"auto\">" + show(d.title || d.id, d) + "</h1>" +
      (d.reviewed ? "" : "<p class=\"sm-unrev\">" + esc(words(d.lang, "unreviewed")) + "</p>") + "</header>"];
    var au = opts && typeof opts.assetUrl === "function" ? opts.assetUrl : null;
    d.skills.forEach(function (s, k) { out = out.concat(skillParts(s, k, d, g, screen, au)); });
    if (d.empty) out.push("<p class=\"sm-empty\">" + esc(words(d.lang, "empty")) + "</p>");
    return out;
  }

  function html(d, opts) {
    return "<div class=\"sm-doc\" dir=\"" + esc(d.dir) + "\" lang=\"" + esc(d.lang) + "\">" + blocks(d, opts).join("") + "</div>";
  }

  // ------------------------------------------------------------------ what the device voice reads

  function speech(d, k, lang) {
    var L = lang || d.lang;
    function say(s) { return SLK.voice && SLK.voice.spoken ? SLK.voice.spoken(s, L) : String(s); }
    function one(s) {
      var lines = [s.name];
      if (s.summary) lines.push(s.summary);
      s.facts.forEach(function (f) {
        lines.push(f.term, f.meaning);
        if (f.example) lines.push(words(L, "example") + ": " + f.example);
      });
      s.views.forEach(function (v) {
        if (v.caption) lines.push(v.caption);
        if (v.kind === "sequence") lines.push(v.steps.join("، "));
        else if (v.kind === "classify") v.groups.forEach(function (g) { lines.push(g.name + ": " + g.members.join("، ")); });
        else v.pairs.forEach(function (p) { lines.push(p[0] + ": " + p[1]); });
      });
      s.practise.forEach(function (p) { lines.push(p); });
      s.traps.forEach(function (t) { lines.push(words(L, "trap") + ": " + t); });
      return lines;
    }
    var lines = [];
    if (k >= 0) lines = d.skills[k] ? one(d.skills[k]) : [];
    else { lines = [d.title]; d.skills.forEach(function (s) { lines = lines.concat(one(s)); }); }
    return lines.filter(Boolean).map(function (s) { return say(s).replace(/\s+/g, " ").trim(); }).filter(Boolean).join("\n");
  }

  // the print job's and the saved PDF's name: the lesson's own title and the word "summary" in its language, so a
  // parent finds it later («الحَدَثُ وَالمَكانُ وَالزَّمان - مُلَخَّصُ الدَّرْس»); characters a file name cannot hold
  // are dropped; the id when there is no title
  function jobName(lesson) {
    var L = isObj(lesson) ? lesson : {}, id = typeof L.id === "string" ? L.id : "";
    var title = typeof L.title === "string" ? L.title : "";
    var clean = function (x) { return String(x).replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069\/\\:*?"<>|]+/g, " ").replace(/\s+/g, " ").replace(/^[\s.]+|[\s.]+$/g, ""); };
    var cps = Array.from(clean(title)), base = cps.slice(0, 60).join("");
    if (cps.length > 60 && base.lastIndexOf(" ") > 30) base = base.slice(0, base.lastIndexOf(" ")); // a whole word
    base = base.replace(/[\s\u2014\u2013-]+$/, "").trim();
    if (!base) base = id.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "lesson";
    return base + " - " + words(L.lang || "ar", "kicker");
  }

  // the minutes a child needs to read the summary (WPM words a minute, at least 1): the Home card says it
  function minutes(d) {
    var text = speech(d, -1, d.lang).replace(/[0-9]+/g, "x");
    return Math.max(1, Math.round(text.split(/\s+/).filter(Boolean).length / WPM));
  }

  // ------------------------------------------------------------------ styles (colours belong to the theme, never the lesson)

  var CSS = [
    ".sm-doc{--c:#0b6e60;--cs:#e3f3ef}",
    ".sm-c0{--c:#0b6e60;--cs:#e3f3ef}.sm-c1{--c:#3446a0;--cs:#e8ebf8}.sm-c2{--c:#8a3478;--cs:#f6e8f2}",
    ".sm-c3{--c:#9a5300;--cs:#fbefdf}.sm-c4{--c:#2e6b2a;--cs:#e7f3e3}.sm-c5{--c:#a8361a;--cs:#fbe9e3}",
    ".sm-head{border-bottom:.6mm solid #2b2620;margin:0 0 4mm;padding-bottom:2mm}",
    ".sm-kicker{margin:0;font-family:var(--ui,sans-serif);font-size:.72em;font-weight:700;letter-spacing:.02em;color:#6b6257}",
    ".sm-head h1{font-family:var(--display,sans-serif);font-size:1.45em;line-height:1.3;margin:.5mm 0 0}",
    ".sm-skill{display:flow-root;border-inline-start:1.6mm solid var(--c);padding:0 3.5mm .8mm;margin:0}",
    ".sm-skill.sm-first{padding-top:.5mm}.sm-skill.sm-last{margin-bottom:3.5mm;padding-bottom:1mm}",
    ".sm-name{display:flex;align-items:center;gap:2.5mm;margin:0;padding:1mm 0 .5mm;font-family:var(--display,sans-serif);font-size:1.05em;line-height:1.35;color:var(--c)}",
    ".sm-n{display:inline-flex;align-items:center;justify-content:center;flex:none;min-width:1.55em;height:1.55em;border-radius:50%;background:var(--c);color:#fff;font-family:var(--ui,sans-serif);font-size:.8em}",
    ".sm-pages{margin:0 0 1mm;font-family:var(--ui,sans-serif);font-size:.66em;color:#6b6257}",
    ".sm-sum{margin:0 0 1.5mm;padding:1mm 3mm;background:var(--cs);border-radius:2mm;font-weight:700}",
    ".sm-fact{margin:0;padding:0 0 1mm;border-bottom:.2mm dotted #cfc6b8}",
    ".sm-pic{margin:1mm 0 1.5mm;padding:0}.sm-pic .slk-pic{border-radius:1.5mm;box-shadow:0 0 0 .3mm #d8cfc0}",
    ".sm-more .sm-fact{padding-top:.8mm}",
    ".sm-term{margin:0;font-weight:700;color:var(--c)}",
    ".sm-meaning{margin:0}",
    ".sm-ex{margin:0;font-size:.88em;color:#3d362c}.sm-ex b,.sm-do b{font-family:var(--ui,sans-serif);font-size:.8em;color:#6b6257}",
    ".sm-view{margin:0;padding:1mm 0 .5mm}",
    ".sm-cap{margin:0 0 .8mm;font-size:.85em;color:#3d362c}",
    ".sm-ends,.sm-cols{display:flex;gap:2mm;align-items:center;margin:0 0 .8mm;font-family:var(--ui,sans-serif);font-size:.7em;color:var(--c);font-weight:700}",
    ".sm-steps{display:flex;flex-wrap:wrap;gap:1.2mm;margin:0;padding:0;list-style:none;counter-reset:st}",
    ".sm-steps li{counter-increment:st;display:inline-flex;align-items:baseline;gap:1.2mm;padding:.2mm 2.2mm;border:.3mm solid var(--c);border-radius:4mm;background:#fff;font-size:.9em;line-height:1.4}",
    ".sm-steps li::before{content:counter(st);font-family:var(--ui,sans-serif);font-size:.72em;font-weight:700;color:var(--c)}",
    ".sm-group{margin:0 0 .8mm;padding:.4mm 2.5mm;background:var(--cs);border-radius:2mm;font-size:.9em;line-height:1.45}",
    ".sm-gname{color:var(--c)}.sm-gname::after{content:\":\"}",
    ".sm-members span+span::before{content:\" · \";color:#8a8174}",
    ".sm-plist{margin:0;display:flex;flex-wrap:wrap;gap:.8mm 1.2mm;font-size:.9em;line-height:1.45}",
    ".sm-pair{display:inline-flex;align-items:baseline;gap:1.2mm;padding:.2mm 2.2mm;background:var(--cs);border-radius:2mm}",
    ".sm-pair b{color:var(--c)}.sm-arrow{color:#8a8174;font-family:var(--ui,sans-serif)}",
    ".sm-do{margin:0;padding:.8mm 0}",
    ".sm-trap{margin:.8mm 0 0;padding:.6mm 2.5mm;border:.3mm dashed #b7791f;border-radius:2mm;background:#fff8e8;font-size:.9em}",
    ".sm-trap b{color:#8a5a12;font-family:var(--ui,sans-serif);font-size:.85em}",
    ".sm-empty{color:#6b6257}",
    ".sm-unrev{margin:1.5mm 0 0;padding:.8mm 2.5mm;border-radius:2mm;background:#f4efe6;color:#5b5248;font-family:var(--ui,sans-serif);font-size:.66em}",
    ".sm-fold{margin:4px 0 0}.sm-fold summary{cursor:pointer;color:var(--c);font-family:var(--ui,sans-serif);font-size:.85em;font-weight:700;min-height:44px;display:flex;align-items:center}",
    ".sm-fold .sm-mi+.sm-mi::before{content:\" · \";color:#8a8174}.sm-fold .sm-pair{margin:0 0 6px}",
    "@media print{.sm-fold{display:none}}",
    /* on paper (the A4 pages of SLK.paper.layout): a little smaller than a sheet so the summary takes 1-2 pages */
    ".paper-pages[data-summary] .page-flow,.paper-pages .page-summary .page-flow{font-size:11.5pt;line-height:1.42}",
    ".paper-pages[data-summary][lang^=\"ar\"] .page-flow,.paper-pages[lang^=\"ar\"] .page-summary .page-flow{font-size:13pt;line-height:1.5}",
    /* on screen: large type, readable at 360 px */
    ".sm-screen{font-size:20px;line-height:1.6;color:#2b2620}",
    ".sm-screen[lang^=\"ar\"]{font-family:var(--book,serif);font-size:23px}",
    ".sm-screen .sm-skill{padding:0 14px 6px;border-inline-start-width:6px;background:#fff}",
    ".sm-screen .sm-skill.sm-first{padding-top:4px;border-start-start-radius:6px;border-start-end-radius:6px}",
    ".sm-screen .sm-skill.sm-last{margin-bottom:18px;padding-bottom:12px;border-end-start-radius:6px;border-end-end-radius:6px}",
    ".sm-screen .sm-head{border-bottom-width:3px;margin-bottom:16px;padding-bottom:8px}",
    ".sm-screen .sm-name{padding:8px 0 4px;gap:10px}",
    ".sm-screen .sm-pages{margin-bottom:8px}",
    ".sm-screen .sm-fact{padding:6px 0 8px}",
    ".sm-screen .sm-view{padding:8px 0 4px}",
    ".sm-screen .sm-steps,.sm-screen .sm-plist{gap:8px}",
    ".sm-screen .sm-steps li,.sm-screen .sm-pair{padding:2px 12px;border-radius:16px}",
    ".sm-screen .sm-steps li{border-width:2px}",
    ".sm-screen .sm-group,.sm-screen .sm-sum,.sm-screen .sm-trap{padding:6px 12px;border-radius:10px;margin-bottom:8px}",
    ".sm-screen .sm-trap{border-width:2px;margin-top:8px}",
    ".sm-screen .sm-pair,.sm-screen .sm-group{overflow-wrap:anywhere}"
  ].join("\n");

  SLK.summary = { data: data, blocks: blocks, html: html, speech: speech, words: words, jobName: jobName, minutes: minutes, css: CSS,
    rule: { kinds: KINDS.slice(), members: MAX_MEMBERS, pairs: MAX_PAIRS, more: MAX_MORE, steps: MAX_STEPS, sequences: MAX_SEQ,
      practise: MAX_PRACTISE, summary: SUMMARY_MAX, wpm: WPM } };
})(typeof globalThis !== "undefined" ? globalThis : this);
