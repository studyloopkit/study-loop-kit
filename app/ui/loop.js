/* Study Loop Kit — the owner's loop on Home (Stage 9, contract §8.12).
 *
 * The loop the product is built around, in the owner's order: lesson sources → the lesson film → a diagnostic test →
 * photos of the answers to the assistant → a film made for this child plus practice → and the loop goes on. Most
 * pieces live elsewhere (films: app/ui/film.js; the first check: the scheduler; sheets and photos: screens.js and
 * photos.js; requests: app/core/exchange.js). This file shows where the current lesson stands and walks the parent
 * to the next step. It adds no data to backups or sync files: its only keys are per-device conveniences.
 *
 * SLK.loop.model(input) -> {lesson, step: 1..5, round, steps: [{key, state: "done"|"now"|"later", skipped?}], cards,
 *   hint, film: "watch"|"ask"|"asked"|null, done}
 *   PURE (no DOM, no clock; uses SLK.evidence), tested in Node (tests/loop.test.mjs). input = {
 *     now (ms or ISO), lessons: [{id, title?, skills: [{id, name?}], added?}], events, sheets, requests,
 *     open: SLK.exchange.requests(…) now (stored + derived; default: the stored requests), sent (a message to the
 *     assistant waits for its reply: SLK.app.sent()),
 *     films: localStorage "slk-films" ({lessons: {id: {outline, narration?, seen?, seenAt?}}, child: {id: [film]}}),
 *     skip: {lessonId: "later" | "none"} (the parent chose no lesson film for now), focusOn (default true),
 *     exam_date?, demo? (the demo lesson's id: never the loop's lesson), lesson? (force a lesson) }
 *   Steps (keys): film فيلم الدرس · diagnostic الاختبار التشخيصي · marks التصحيح · focus فيلم خاصّ وتمارين ·
 *   review المراجعة. Rules:
 *   - film: the lesson film was watched, or the parent chose later / no film; also once the diagnostic is done (the
 *     child went on without it: the loop never waits for a film nobody asked for); not watched: skipped: true (a
 *     grey dash on the strip, tapping it asks for the film);
 *   - diagnostic: every skill of the lesson has a final attempt (the first check), or a "check" sheet of it was
 *     marked or photographed (a sheet only opened or printed is not the test yet);
 *   - marks: no sheet of the lesson waits for marks and no photographed answer of it waits for the assistant (a check
 *     sheet still waiting once the test was done in the app does not count: it may never have been printed);
 *   - focus: nothing to fix (no gap with a wrong alone answer), or the newest child film was watched AND an app
 *     session ran after it with no wrong alone answer in a later session (with the setting off: a session after the
 *     diagnostic's) — and no unseen child film. hint: focus_watch (unseen film) · focus_practice (watched, no session
 *     yet) · focus_send / focus_wait (a focus_film is asked: send it / its reply is awaited) · practice (no film is
 *     coming: the setting is off, or the week between two films);
 *   - review: every skill secure or retained, waiting for its next check (then the whole strip is ticked).
 *   The current step ("now") is the first one not done; the ones before it are done, the ones after it later.
 *   round = 1 + the focus passes (a watched child film followed by an app session; films watched before the same
 *   session are one pass) after which wrong alone answers came in a later session (answers less than 30 minutes
 *   apart are one session): the loop goes back to focus. The lesson shown: the most recent activity (answers,
 *   sheets, films), else the newest added; never the demo lesson.
 *   cards: [{kind: "strip"}, {kind: "child_film", lesson, id, skills}?, {kind: "new_lesson", lesson, film:
 *   "watch" | "ask" | "asked" | null}?]   child_film = the newest unseen child film of any lesson; new_lesson = the
 *   loop's lesson has no answer yet and the parent did not choose Later (film null: the film was watched, the card
 *   is the next step, the diagnostic test).
 *
 * In the app (hooks of app/ui/screens.js; this file is loaded after screens.js, film.js and summary.js):
 *   SLK.screens.cards: the loop strip, the child-film card and the new-lesson card, above the main card (top).
 *   SLK.screens.settings: «أَفْلامٌ خاصَّةٌ بِطِفْلِكُم بَعْدَ التَّصْحيح» on / off (localStorage "slk.ui.focusFilms",
 *     "off" = off; default on). SLK.loop.focusOn() is what screens.js passes to the exchange as opts.focusFilms.
 *   SLK.screens.applied: a reply's accepted films (result.films) go to SLK.filmUi.keepFilms; Home then shows them.
 *   localStorage "slk.ui.loop" = {skip: {lessonId: "later"}} (the new-lesson card's "No film for now");
 *   "slk.ui.loop.seenCaption" = "1" once a first round is complete (the strip's caption is not shown again). Not in
 *   backups.
 * Every lesson text is set with textContent.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  var doc = root.document;
  var FOCUS = "slk.ui.focusFilms", STATE = "slk.ui.loop";
  var KEYS = ["film", "diagnostic", "marks", "focus", "review"];

  var WORDS = {
    ar: {
      s_film: "الفيلْم", s_diagnostic: "الاِخْتِبار", s_marks: "التَّصْحيح", s_focus: "المُعالَجَة", s_review: "المُراجَعَة",
      n_film: "فيلْمُ الدَّرْس", n_diagnostic: "الاِخْتِبارُ التَّشْخيصِيّ", n_marks: "التَّصْحيح",
      n_focus: "فيلْمٌ خاصٌّ وَتَمارينُ مُعالَجَة", n_practice: "تَمارينُ المُعالَجَة", n_review: "المُراجَعَة",
      steps: "مَراحِلُ الدَّرْس", round: "الدَّوْرَةُ {n}", now: "الآنَ: {s}", done_tag: "تَمَّت", now_tag: "الآنَ",
      skipped_tag: "تُجووِزَت",
      caption: "حَلْقَةُ الدَّرْس: بَعْدَ المُراجَعَةِ نَعودُ إِلى المُعالَجَةِ إِذا ظَهَرَ خَطَأٌ جَديد ↺",
      h_film: "شاهِدوا فيلْمَ الدَّرْسِ مَعَ طِفْلِكُم، أَوِ اطْلُبوهُ مِنْ مُساعِدِكُم.",
      h_film_asked: "طُلِبَ فيلْمُ الدَّرْس: يَصِلُ مَعَ جَوابِ مُساعِدِكُم.",
      h_diagnostic: "سُؤالٌ لِكُلِّ جُزْءٍ مِنَ الدَّرْس، في التَّطْبيقِ أَوْ عَلى وَرَقَة.",
      h_marks: "صَحِّحوا الوَرَقَة، أَوْ صَوِّروها وَأَرْسِلوا الصُّوَرَ إِلى مُساعِدِكُم.",
      h_focus_send: "أَرْسِلوا نَتائِجَ الاِخْتِبارِ إِلى مُساعِدِكُم: يَصْنَعُ لِطِفْلِكُم فيلْمًا قَصيرًا وَتَمارينَ عَلى أَخْطائِه.",
      h_focus_wait: "أَلْصِقوا جَوابَ مُساعِدِكُم هُنا عِنْدَما يَصِل.",
      h_focus_watch: "وَصَلَ الفيلْمُ الخاصّ: شاهِدوهُ، ثُمَّ تَمارينُ اليَوْم.",
      h_focus_practice: "بَعْدَ الفيلْم: تَمارينُ اليَوْم.",
      h_practice: "تَمارينُ اليَوْمِ عَلى ما أَخْطَأَ فيهِ طِفْلُكُم.",
      h_review: "مُراجَعَةٌ قَصيرَةٌ في وَقْتِها، حَتّى لا يُنْسى الدَّرْس.",
      h_all: "الدَّرْسُ ثابِت. نُراجِعُهُ في وَقْتِه.",
      send: "أَرْسِلْ إِلى مُساعِدي", paste: "أَلْصِقِ الجَواب",
      new_title: "دَرْسٌ جَديد", new_line: "قَبْلَ الأَسْئِلَة: فيلْمُ الدَّرْسِ وَالمُلَخَّص، ثُمَّ الاِخْتِبارُ التَّشْخيصِيّ.",
      next_title: "الخُطْوَةُ التّالِيَة: الاِخْتِبارُ التَّشْخيصِيّ", start_test: "بَدْءُ الاِخْتِبار",
      watch_lesson: "مُشاهَدَةُ فيلْمِ الدَّرْس", ask_film: "اُطْلُبوا فيلْمَ الدَّرْسِ مِنْ مُساعِدِكُم",
      asked: "طُلِبَ فيلْمُ الدَّرْس. أَرْسِلوا الطَّلَبَ الآن، ثُمَّ أَلْصِقوا الجَوابَ هُنا. يُمْكِنُ البَدْءُ بِالاِخْتِبارِ في الاِنْتِظار.",
      asked_sent: "طُلِبَ فيلْمُ الدَّرْس. أَلْصِقوا جَوابَ مُساعِدِكُم هُنا عِنْدَما يَصِل. يُمْكِنُ البَدْءُ بِالاِخْتِبارِ في الاِنْتِظار.",
      asked_toast: "طُلِبَ الفيلْم ✓", read_summary: "قِراءَةُ المُلَخَّص", print_diag: "طِباعَةُ وَرَقَةِ الاِخْتِبار", later: "بِدونِ فيلْمٍ الآن",
      child_title: "فيلْمٌ خاصٌّ بِطِفْلِكُم",
      child_line: "فيلْمٌ قَصيرٌ (دَقيقَةٌ أَوْ دَقيقَتان) أَعَدَّهُ مُساعِدُكُم عَلى ما أَخْطَأَ فيهِ طِفْلُكُم في الاِخْتِبار:",
      child_line_any: "فيلْمٌ قَصيرٌ (دَقيقَةٌ أَوْ دَقيقَتان) أَعَدَّهُ مُساعِدُكُم عَلى ما أَخْطَأَ فيهِ طِفْلُكُم في الاِخْتِبار.",
      child_after: "شاهِدوهُ مَعًا، ثُمَّ تَمارينُ اليَوْم.", watch: "مُشاهَدَةُ الفيلْمِ مَعًا",
      set_title: "أَفْلامٌ خاصَّةٌ بِطِفْلِكُم بَعْدَ التَّصْحيح",
      set_line: "بَعْدَ التَّصْحيح، يَطْلُبُ التَّطْبيقُ مِنْ مُساعِدِكُم فيلْمًا قَصيرًا عَلى الأَخْطاء.",
      on: "تَشْغيل", off: "إيقاف", saved: "حُفِظ ✓"
    },
    fr: {
      s_film: "Film", s_diagnostic: "Test", s_marks: "Correction", s_focus: "Rattrapage", s_review: "Révision",
      n_film: "Le film de la leçon", n_diagnostic: "Le test diagnostique", n_marks: "La correction",
      n_focus: "Un film pour votre enfant et des exercices de rattrapage", n_practice: "Les exercices de rattrapage", n_review: "La révision",
      steps: "Les étapes de la leçon", round: "Tour {n}", now: "Maintenant : {s}", done_tag: "fait", now_tag: "maintenant",
      skipped_tag: "passée",
      caption: "La boucle : après la révision, on revient au rattrapage si une nouvelle erreur apparaît ↺",
      h_film: "Regardez le film de la leçon avec votre enfant, ou demandez-le à votre assistant.",
      h_film_asked: "Le film de la leçon est demandé : il arrive avec la réponse de votre assistant.",
      h_diagnostic: "Une question par partie de la leçon, dans l’application ou sur papier.",
      h_marks: "Corrigez la fiche, ou photographiez-la et envoyez les photos à votre assistant.",
      h_focus_send: "Envoyez les résultats du test à votre assistant : il prépare un court film et des exercices sur les erreurs de votre enfant.",
      h_focus_wait: "Collez la réponse de votre assistant ici quand elle arrive.",
      h_focus_watch: "Le film pour votre enfant est arrivé : regardez-le, puis les exercices du jour.",
      h_focus_practice: "Après le film : les exercices du jour.",
      h_practice: "Les exercices du jour, sur les erreurs de votre enfant.",
      h_review: "Une courte révision au bon moment, pour ne pas oublier la leçon.",
      h_all: "La leçon est acquise. Elle sera revue au bon moment.",
      send: "Envoyer à mon assistant", paste: "Coller la réponse",
      new_title: "Nouvelle leçon", new_line: "Avant les questions : le film de la leçon et le résumé, puis le test diagnostique.",
      next_title: "Prochaine étape : le test diagnostique", start_test: "Commencer le test",
      watch_lesson: "Regarder le film de la leçon", ask_film: "Demander le film de la leçon à votre assistant",
      asked: "Film demandé. Envoyez la demande maintenant, puis collez la réponse ici. Le test peut commencer en attendant.",
      asked_sent: "Film demandé. Collez la réponse de votre assistant ici quand elle arrive. Le test peut commencer en attendant.",
      asked_toast: "Film demandé ✓", read_summary: "Lire le résumé", print_diag: "Imprimer la fiche du test", later: "Sans film pour l’instant",
      child_title: "Un film pour votre enfant",
      child_line: "Un court film (1 à 2 minutes), préparé par votre assistant sur les erreurs de votre enfant au test :",
      child_line_any: "Un court film (1 à 2 minutes), préparé par votre assistant sur les erreurs de votre enfant au test.",
      child_after: "Regardez-le ensemble, puis les exercices du jour.", watch: "Regarder le film ensemble",
      set_title: "Des films pour votre enfant après la correction",
      set_line: "Après la correction, l’application demande à votre assistant un court film sur les erreurs.",
      on: "Activés", off: "Coupés", saved: "Enregistré ✓"
    },
    en: {
      s_film: "Film", s_diagnostic: "Test", s_marks: "Marking", s_focus: "Catch-up", s_review: "Review",
      n_film: "The lesson film", n_diagnostic: "The diagnostic test", n_marks: "Marking",
      n_focus: "A film for your child and catch-up practice", n_practice: "Catch-up practice", n_review: "Review",
      steps: "The lesson's steps", round: "Round {n}", now: "Now: {s}", done_tag: "done", now_tag: "now",
      skipped_tag: "skipped",
      caption: "The loop: after review we go back to catch-up if a new mistake appears ↺",
      h_film: "Watch the lesson film with your child, or ask your assistant for it.",
      h_film_asked: "The lesson film is asked for: it comes with your assistant's answer.",
      h_diagnostic: "One question for each part of the lesson, in the app or on paper.",
      h_marks: "Mark the sheet, or take photos of it and send them to your assistant.",
      h_focus_send: "Send the test results to your assistant: it makes a short film and practice on your child's mistakes.",
      h_focus_wait: "Paste your assistant's reply here when it comes.",
      h_focus_watch: "The film for your child is here: watch it, then today's practice.",
      h_focus_practice: "After the film: today's practice.",
      h_practice: "Today's practice, on your child's mistakes.",
      h_review: "A short review at the right time, so the lesson is not forgotten.",
      h_all: "The lesson is secure. It will be reviewed at the right time.",
      send: "Send to my assistant", paste: "Paste the answer",
      new_title: "A new lesson", new_line: "Before the questions: the lesson film and the summary, then the diagnostic test.",
      next_title: "Next: the diagnostic test", start_test: "Start the test",
      watch_lesson: "Watch the lesson film", ask_film: "Ask your assistant for the lesson film",
      asked: "Film asked for. Send it to your assistant now, then paste the reply here. The test can start while you wait.",
      asked_sent: "Film asked for. Paste your assistant's reply here when it comes. The test can start while you wait.",
      asked_toast: "Film asked for ✓", read_summary: "Read the summary", print_diag: "Print the test sheet", later: "No film for now",
      child_title: "A film made for your child",
      child_line: "A short film (1-2 minutes) your assistant made on your child's mistakes in the test:",
      child_line_any: "A short film (1-2 minutes) your assistant made on your child's mistakes in the test.",
      child_after: "Watch it together, then today's practice.", watch: "Watch the film together",
      set_title: "Films for your child after marking",
      set_line: "After marking, the app asks your assistant for a short film on the mistakes.",
      on: "On", off: "Off", saved: "Saved ✓"
    }
  };

  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
  function str(v) { return typeof v === "string" && v !== ""; }
  function lang2(l) { l = String(l || "").slice(0, 2).toLowerCase(); return WORDS[l] ? l : "ar"; }
  function T(lang, key, vars) {
    var s = WORDS[lang2(lang)][key];
    if (s === undefined) s = WORDS.en[key] !== undefined ? WORDS.en[key] : key;
    return vars ? s.replace(/\{(\w+)\}/g, function (m, k) { return vars[k] !== undefined ? String(vars[k]) : m; }) : s;
  }
  function E() { return SLK.evidence; }
  function ms(v) {
    if (typeof v === "number" && isFinite(v)) return v;
    var x = E().parseTime(v);
    return x === null ? null : x;
  }

  // ==================================================================== the pure model

  function lessonOfSheet(s) {
    if (!isObj(s)) return null;
    if (str(s.lesson)) return s.lesson;
    var it = Array.isArray(s.items) ? s.items.filter(isObj)[0] : null;
    return it && str(it.lesson) ? it.lesson : null;
  }

  // waiting answers (photographed sheets) that no final answer replaced yet (as the exchange reads them)
  function waitingLeft(events, lessonId, now) {
    var finals = events.filter(function (e) {
      var t = ms(e.t);
      return e.lesson === lessonId && (e.status === undefined || e.status === "final") && t !== null && t <= now;
    });
    return events.some(function (w) {
      if (w.lesson !== lessonId || w.status !== "waiting") return false;
      var wt = ms(w.t);
      return !finals.some(function (f) {
        if (f.replaces === w.id) return true;
        var t = ms(f.t);
        return f.item === w.item && wt !== null && t >= wt;
      });
    });
  }

  function closedIds(requests) {
    var out = Object.create(null);
    requests.forEach(function (q) {
      if (!isObj(q) || q.kind !== "done" || !Array.isArray(q.closed)) return;
      q.closed.forEach(function (c) { if (isObj(c) && str(c.id)) out[c.id] = true; });
    });
    return out;
  }

  function childList(films, lessonId) {
    var c = isObj(films) && isObj(films.child) && Array.isArray(films.child[lessonId]) ? films.child[lessonId] : [];
    return c.filter(function (f) { return isObj(f) && str(f.id); });
  }
  function seenAt(f) {
    if (!isObj(f) || !f.seen) return null;
    var t = ms(f.seenAt);
    if (t !== null) return t;
    return typeof f.seen === "string" ? ms(f.seen) : ms(f.t);
  }

  // answers less than this apart are one session (the first one after a film, and the next session after it)
  var SESSION_GAP = 30 * 60000;

  function model(input) {
    input = isObj(input) ? input : {};
    var now = ms(input.now === undefined ? 0 : input.now);
    if (now === null) now = 0;
    var events = (Array.isArray(input.events) ? input.events : []).filter(isObj);
    var sheets = (Array.isArray(input.sheets) ? input.sheets : []).filter(isObj);
    var requests = (Array.isArray(input.requests) ? input.requests : []).filter(isObj);
    var films = isObj(input.films) ? input.films : {};
    var skip = isObj(input.skip) ? input.skip : {};
    var focusOn = input.focusOn !== false;
    var lessons = (Array.isArray(input.lessons) ? input.lessons : []).filter(function (L) {
      return isObj(L) && str(L.id) && L.id !== input.demo;
    });
    var empty = { lesson: null, step: 1, round: 1, done: false, hint: "film", film: null,
      steps: KEYS.map(function (k, i) { return { key: k, state: i === 0 ? "now" : "later" }; }), cards: [] };
    var cards = [];

    // the newest unseen film made for the child, any lesson
    var unseen = null;
    lessons.forEach(function (L) {
      childList(films, L.id).forEach(function (f) {
        if (f.seen) return;
        var t = ms(f.t);
        if (!unseen || (t !== null && (unseen.t === null || t > unseen.t))) unseen = { lesson: L.id, id: f.id, t: t, skills: Array.isArray(f.skills) ? f.skills.slice(0, 3) : [] };
      });
    });

    if (!lessons.length) {
      return empty;
    }

    // the loop's lesson: the most recent activity (answers, sheets, films), else the newest added
    var pick = null;
    if (str(input.lesson)) pick = lessons.filter(function (L) { return L.id === input.lesson; })[0] || null;
    if (!pick) {
      var best = null;
      lessons.forEach(function (L, i) {
        var t = ms(L.added);
        var act = t === null ? -1 : t;
        events.forEach(function (e) { if (e.lesson === L.id) { var x = ms(e.t); if (x !== null && x <= now && x > act) act = x; } });
        sheets.forEach(function (s) { if (lessonOfSheet(s) === L.id) { var x = ms(s.created); if (x !== null && x > act) act = x; } });
        childList(films, L.id).forEach(function (f) { var x = ms(f.t); if (x !== null && x > act) act = x; });
        // equal times: the one added later (the list is in the order lessons were added)
        if (!best || act > best.act || (act === best.act && i > best.i)) best = { L: L, act: act, i: i };
      });
      pick = best.L;
    }
    var L = pick, lid = L.id;
    var skillIds = (Array.isArray(L.skills) ? L.skills : []).filter(function (s) { return isObj(s) && str(s.id); }).map(function (s) { return s.id; });
    var mine = events.filter(function (e) { return e.lesson === lid; });
    var eff = E().effective(mine, now).filter(function (e) { return skillIds.indexOf(e.skill) >= 0; });
    var status = skillIds.length ? E().status(mine, skillIds, E().fmtTime(now), { exam_date: input.exam_date || null, lesson: lid }) : {};
    var isWrongAlone = function (e) { return E().isAlone(e) && !E().isRight(e); };
    // what the app would ask the assistant now (SLK.exchange.requests: stored and derived); else the stored ones
    var closed = closedIds(requests);
    var open = (Array.isArray(input.open) ? input.open : requests).filter(function (q) {
      return isObj(q) && q.lesson === lid && !(str(q.id) && closed[q.id]);
    });

    // 1. the lesson film
    var lf = isObj(films.lessons) && isObj(films.lessons[lid]) ? films.lessons[lid] : null;
    var hasFilm = !!(lf && lf.outline && lf.narration);
    var asked = open.some(function (q) { return q.kind === "film"; });
    var watched = !!(hasFilm && lf.seen);
    var filmDone = watched || skip[lid] === "later" || skip[lid] === "none";
    var filmState = hasFilm ? (lf.seen ? null : "watch") : asked ? "asked" : "ask";

    // 2. the diagnostic test: one final attempt per skill, or a check sheet of the lesson that was marked or
    //    photographed (one only opened or printed is not the test yet: the new-lesson card stays)
    var first = Object.create(null);
    eff.forEach(function (e) { var t = ms(e.t); if (t !== null && !(e.skill in first)) first[e.skill] = t; });
    var everySkill = skillIds.length > 0 && skillIds.every(function (s) { return s in first; });
    var checkSheet = sheets.filter(function (s) { return s.recipe === "check" && lessonOfSheet(s) === lid && s.status !== "waiting"; });
    var diagDone = everySkill || checkSheet.length > 0;
    var diagAt = null;
    if (everySkill) skillIds.forEach(function (s) { if (diagAt === null || first[s] > diagAt) diagAt = first[s]; });
    checkSheet.forEach(function (s) {
      var t = ms(s.marked || s.photographed || s.created);
      if (t !== null && (diagAt === null || t < diagAt)) diagAt = t;
    });
    if (diagDone) filmDone = true; // the child went on: the loop never waits for a film
    var filmSkipped = filmDone && !watched;

    // 3. marks: nothing of the lesson waits for marks (a check sheet left waiting after the test was done in the app
    //    does not hold the loop: it may never have been printed; Home's sheet card still offers to mark it)
    var marksDone = !sheets.some(function (s) {
      return lessonOfSheet(s) === lid && s.status === "waiting" && !(everySkill && s.recipe === "check");
    }) && !waitingLeft(mine, lid, now);

    // 4. focus: the film made for this child, then a session after it
    var gaps = skillIds.filter(function (s) {
      var st = status[s];
      return st && st.state === "gap" && eff.some(function (e) { return e.skill === s && isWrongAlone(e); });
    });
    var kids = childList(films, lid);
    var watchSkills = gaps.slice();
    kids.forEach(function (f) { (Array.isArray(f.skills) ? f.skills : []).forEach(function (s) { if (watchSkills.indexOf(s) < 0) watchSkills.push(s); }); });
    var wrongTimes = eff.filter(function (e) { return isWrongAlone(e) && watchSkills.indexOf(e.skill) >= 0; })
      .map(function (e) { return ms(e.t); }).filter(function (t) { return t !== null; });
    var appTimes = eff.filter(function (e) { return e.where === "app"; }).map(function (e) { return ms(e.t); })
      .filter(function (t) { return t !== null; }).sort(function (a, b) { return a - b; });
    function sessionAfter(t) { for (var i = 0; i < appTimes.length; i++) if (appTimes[i] > t) return appTimes[i]; return null; }
    // the last answer of the session that holds time t (answers less than SESSION_GAP apart)
    function sessionEnd(t) {
      var e = t;
      for (var i = 0; i < appTimes.length; i++) if (appTimes[i] > e && appTimes[i] - e < SESSION_GAP) e = appTimes[i];
      return e;
    }
    // a pass: a watched child film, then a session; two films watched before the same session are one pass
    var passes = [], starts = Object.create(null);
    kids.forEach(function (f) {
      var s = seenAt(f);
      if (s === null) return;
      var p = sessionAfter(s);
      if (p === null || starts[p]) return;
      starts[p] = true;
      passes.push({ start: p, end: sessionEnd(p) });
    });
    passes.sort(function (a, b) { return a.start - b.start; });
    // the loop goes round again when wrong alone answers come in a LATER session (not the pass's own one), once per pass
    var round = 1;
    passes.forEach(function (p, k) {
      var next = passes[k + 1];
      if (wrongTimes.some(function (t) { return t > p.end && (!next || t < next.start); })) round++;
    });
    var lastPass = passes.length ? passes[passes.length - 1] : null;
    var kidUnseen = kids.some(function (f) { return !f.seen; });
    var kidWatched = kids.some(function (f) { return f.seen; });
    var focusDone;
    if (!gaps.length) focusDone = !kidUnseen;
    else if (!focusOn) focusDone = !kidUnseen && diagAt !== null && sessionAfter(sessionEnd(diagAt)) !== null;
    else focusDone = !kidUnseen && lastPass !== null && !wrongTimes.some(function (t) { return t > lastPass.end; });

    // 5. review: every skill secure or retained, waiting for its next check
    var reviewDone = skillIds.length > 0 && skillIds.every(function (s) {
      var st = status[s];
      if (!st || (st.state !== "secure" && st.state !== "retained")) return false;
      var due = ms(st.next_due);
      return due === null || due > now;
    });

    var flags = [filmDone, diagDone, marksDone, focusDone, reviewDone];
    var nowAt = flags.indexOf(false);
    var steps = KEYS.map(function (k, i) {
      var o = { key: k, state: nowAt < 0 || i < nowAt ? "done" : i === nowAt ? "now" : "later" };
      if (k === "film" && o.state === "done" && filmSkipped) o.skipped = true;
      return o;
    });
    var hint = nowAt < 0 ? "all" : KEYS[nowAt];
    if (hint === "film" && asked && !hasFilm) hint = "film_asked";
    if (hint === "focus") {
      // say "film" only when one is coming: unseen, or asked of the assistant (the week between two films, or the
      // setting off: today's practice on the mistakes)
      var focusReq = open.some(function (q) { return q.kind === "focus_film"; });
      if (kidUnseen) hint = "focus_watch";
      else if (kidWatched && lastPass === null) hint = "focus_practice";
      else if (focusOn && focusReq) hint = input.sent ? "focus_wait" : "focus_send";
      else hint = "practice";
    }

    cards.push({ kind: "strip" });
    if (unseen) cards.push({ kind: "child_film", lesson: unseen.lesson, id: unseen.id, skills: unseen.skills });
    var attempted = mine.length > 0;
    if (!attempted && skip[lid] !== "later" && skip[lid] !== "none" && !checkSheet.length) {
      cards.push({ kind: "new_lesson", lesson: lid, film: filmState });
    }
    return { lesson: lid, step: nowAt < 0 ? 5 : nowAt + 1, round: round, done: nowAt < 0, hint: hint, film: filmState,
      steps: steps, cards: cards };
  }

  // ==================================================================== the app

  function lsGet(k) { try { return root.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { root.localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function focusOn() { return lsGet(FOCUS) !== "off"; }
  function setFocus(on) { return lsSet(FOCUS, on ? "on" : "off"); }
  function loopState() {
    var v = null;
    try { v = JSON.parse(lsGet(STATE) || "null"); } catch (e) { v = null; }
    if (!isObj(v)) v = {};
    if (!isObj(v.skip)) v.skip = {};
    return v;
  }
  function skipFilm(lessonId, how) {
    var v = loopState();
    v.skip[lessonId] = how === "none" ? "none" : "later";
    var keys = Object.keys(v.skip);
    if (keys.length > 200) keys.slice(0, keys.length - 200).forEach(function (k) { delete v.skip[k]; });
    lsSet(STATE, JSON.stringify(v));
  }

  SLK.loop = { model: model, words: WORDS, keys: KEYS, focusOn: focusOn, setFocus: setFocus, skipFilm: skipFilm, loopState: loopState };

  if (!doc || !SLK.screens) return;

  function appLang() { try { return lang2(SLK.app && SLK.app.lang ? SLK.app.lang() : "ar"); } catch (e) { return "ar"; } }
  function t(key, vars) { return T(appLang(), key, vars); }
  function el(tag, cls, text, attrs) {
    var n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    if (attrs) Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    return n;
  }
  function button(text, cls, onClick, id) {
    var b = el("button", "btn " + (cls || ""), text);
    b.type = "button";
    if (id) b.id = id;
    b.addEventListener("click", onClick);
    return b;
  }
  function shown(text, L) { return SLK.digits && SLK.digits.show ? SLK.digits.show(String(text || ""), L && L.digits) : String(text || ""); }

  function inputOf(api) {
    var st = api.store(), list = st.lessons.list(), lessons = [];
    list.forEach(function (x) {
      var L = st.lessons.get(x.id);
      if (L) lessons.push({ id: L.id, title: L.title, skills: L.skills, digits: L.digits, added: x.added });
    });
    var child = {};
    try { child = st.settings.get().child || {}; } catch (e) { child = {}; }
    var n = Date.now(), open = null, sent = false;
    // what "Send to my assistant" would ask now (the derived focus_film too): the strip names a film only when one is asked
    try {
      if (SLK.exchange && SLK.exchange.requests) {
        open = SLK.exchange.requests(SLK.exchange.stateOf(st), n, { tzOffsetMinutes: -new Date(n).getTimezoneOffset(),
          registry: SLK.specs, focusFilms: focusOn() });
      }
    } catch (e) { open = null; }
    try { sent = !!(api.sent && api.sent()); } catch (e) { sent = false; }
    return {
      now: n, lessons: lessons, events: st.events.list(), sheets: st.sheets.list(), requests: st.requests.list(), open: open,
      sent: sent, films: SLK.filmUi && SLK.filmUi.films ? SLK.filmUi.films() : {}, skip: loopState().skip, focusOn: focusOn(),
      exam_date: child.exam_date || null, demo: SLK.demoLesson ? SLK.demoLesson.id : null
    };
  }
  // one model per Home drawing (the three cards ask in a row)
  // (reused for 400 ms while nothing it reads changed: the films, the loop's choices, the setting, the store's counts)
  var memo = { at: 0, key: "", v: null };
  function current(api) {
    var n = Date.now(), st = api.store(), key = "";
    try {
      key = [lsGet("slk-films") || "", lsGet(STATE) || "", lsGet(FOCUS) || "", st.events.list().length, st.requests.list().length,
        JSON.stringify(st.sheets.list().map(function (x) { return x.status; })), st.lessons.list().length,
        api.sent && api.sent() ? 1 : 0].join("\u0000");
    } catch (e) { key = String(n); }
    if (memo.v && n - memo.at < 400 && memo.key === key) return memo.v;
    memo = { at: n, key: key, v: model(inputOf(api)) };
    return memo.v;
  }
  function fresh() { memo = { at: 0, key: "", v: null }; }
  function goHome() { fresh(); if (SLK.app && SLK.app.go) SLK.app.go("home"); }
  function lessonOf(api, id) { try { return api.store().lessons.get(id); } catch (e) { return null; } }
  function skillNames(L, ids) {
    var out = [];
    (ids || []).forEach(function (id) {
      (L && Array.isArray(L.skills) ? L.skills : []).forEach(function (s) { if (isObj(s) && s.id === id && str(s.name)) out.push(s.name); });
    });
    return out;
  }

  // the Home buttons the strip and cards point at: the same action, never a second copy of it
  function clickId(id, fallback) {
    var b = doc.getElementById ? doc.getElementById(id) : null;
    if (b && typeof b.click === "function") { b.click(); return; }
    if (fallback) fallback();
  }
  function sendBtn(api, id) {
    return button(t("send"), "btn-primary btn-wide", function () { clickId("btn-send", function () { if (api.send) api.send(); }); }, id);
  }
  function pasteBtn(api, id) {
    return button(t("paste"), "btn-primary btn-wide", function () {
      var c = doc.getElementById ? doc.getElementById("card-paste") : null;
      if (c && c.scrollIntoView) { try { c.scrollIntoView({ behavior: "smooth", block: "center" }); } catch (e) { c.scrollIntoView(); } }
      else if (api.pasteAnswer) api.pasteAnswer();
    }, id);
  }
  function askFilm(api, lid) {
    api.store().requests.add({ kind: "film", lesson: lid, t: E().fmtTime(Date.now()) });
    if (api.toast) api.toast(t("asked_toast"));
    goHome();
  }
  // the caption under the dots says the loop goes round; shown until the first round is complete (this device)
  var CAPTION = "slk.ui.loop.seenCaption";

  // (a) the loop strip: five steps, a tick when done, the current one highlighted, "round 2"
  function stripCard(api) {
    var M = current(api);
    if (!M.lesson) return null;
    var L = lessonOf(api, M.lesson);
    if (!L) return null;
    var sec = el("section", "card home-card loop-strip", null, { id: "loop-strip", "data-step": String(M.step), "data-round": String(M.round),
      "data-lesson": M.lesson });
    var head = el("div", "loop-head");
    head.appendChild(el("h2", "loop-title", shown(L.title || L.id, L), { dir: "auto" }));
    if (M.round > 1) head.appendChild(el("span", "badge loop-round", t("round", { n: M.round })));
    sec.appendChild(head);
    var ol = el("ol", "loop-steps", null, { "aria-label": t("steps") });
    M.steps.forEach(function (s, i) {
      var li = el("li", "loop-step loop-" + s.state + (s.skipped ? " loop-skipped" : ""), null, { "data-key": s.key });
      if (s.state === "now") li.setAttribute("aria-current", "step");
      var mark = s.skipped ? "–" : s.state === "done" ? "✓" : String(i + 1);
      // the film passed without watching it: a grey dash; tapping it asks for the film (or plays it)
      if (s.skipped && M.film !== "asked") {
        var lid = M.lesson;
        var dot = button(mark, "loop-dot loop-dot-btn", function () {
          if (M.film === "watch" && SLK.filmUi && SLK.filmUi.openFilm) SLK.filmUi.openFilm(lid, { back: "home" });
          else askFilm(api, lid);
        }, "btn-loop-film-dot");
        dot.setAttribute("aria-label", t(M.film === "watch" ? "watch_lesson" : "ask_film"));
        li.appendChild(dot);
      } else li.appendChild(el("span", "loop-dot", mark, { "aria-hidden": "true" }));
      li.appendChild(el("span", "loop-name", t("s_" + s.key)));
      // the state in words for a screen reader (the tick and the colour are not read)
      li.appendChild(el("span", "loop-sr", s.skipped ? " · " + t("skipped_tag") : s.state === "done" ? " · " + t("done_tag") : s.state === "now" ? " · " + t("now_tag") : ""));
      ol.appendChild(li);
    });
    sec.appendChild(ol);
    // until the first round is complete: a caption that the loop goes back to catch-up
    var full = M.done || M.round > 1;
    if (full) lsSet(CAPTION, "1");
    else if (lsGet(CAPTION) !== "1") sec.appendChild(el("p", "loop-caption", t("caption")));
    var p = el("p", "loop-hint");
    if (!M.done) {
      var nowKey = M.steps[M.step - 1].key;
      p.appendChild(el("strong", "loop-now", t("now", { s: t(nowKey === "focus" && M.hint === "practice" ? "n_practice" : "n_" + nowKey) })));
      p.appendChild(doc.createTextNode(" "));
    }
    // the card right under the strip says the same (a new lesson, the child's film): only "Now: …" here
    var said = M.cards.some(function (c) { return c.kind === "new_lesson" || (c.kind === "child_film" && c.lesson === M.lesson && M.hint === "focus_watch"); });
    if (!said || M.done) p.appendChild(doc.createTextNode(t("h_" + M.hint)));
    sec.appendChild(p);
    // the parent's next action, right here: send the results (the assistant makes the film), then paste its reply
    if (!said && M.hint === "focus_send") sec.appendChild(sendBtn(api, "btn-loop-send"));
    else if (!said && M.hint === "focus_wait") sec.appendChild(pasteBtn(api, "btn-loop-paste"));
    return { node: sec, top: true, id: "loop-strip" };
  }

  // (c) a film made for this child, unseen: [Watch], then the normal Start
  function childCard(api) {
    var M = current(api);
    var c = M.cards.filter(function (x) { return x.kind === "child_film"; })[0];
    if (!c || !SLK.filmUi || !SLK.filmUi.openChildFilm) return null;
    var L = lessonOf(api, c.lesson);
    if (!L) return null;
    var names = skillNames(L, c.skills);
    var sec = el("section", "card home-card loop-child", null, { id: "card-child-film", "data-film": c.id });
    sec.appendChild(el("h2", "card-title", "🎯 " + t("child_title")));
    sec.appendChild(el("p", "loop-line", names.length ? t("child_line") : t("child_line_any")));
    // the skills in plain words: one per line, each in its own direction (an Arabic name on a French page)
    if (names.length) {
      var ul = el("ul", "loop-skills");
      names.forEach(function (n) { ul.appendChild(el("li", null, shown(n, L), { dir: "auto" })); });
      sec.appendChild(ul);
    }
    sec.appendChild(button(t("watch"), "btn-primary btn-wide", function () {
      SLK.filmUi.openChildFilm(c.lesson, c.id, { back: "home" });
    }, "btn-child-film"));
    sec.appendChild(el("p", "hint", t("child_after")));
    return { node: sec, top: true, id: "card-child-film" };
  }

  // (b) a new lesson (no answer yet): the lesson film first, the summary, the diagnostic sheet, Later
  function newCard(api) {
    var M = current(api);
    var c = M.cards.filter(function (x) { return x.kind === "new_lesson"; })[0];
    if (!c) return null;
    var L = lessonOf(api, c.lesson);
    if (!L) return null;
    var lid = c.lesson;
    var sec = el("section", "card home-card loop-new", null, { id: "card-loop-new", "data-lesson": lid });
    if (c.film === null) {
      // the lesson film was watched: this card becomes the next step, the diagnostic test (no Later)
      sec.setAttribute("data-next", "diagnostic");
      sec.appendChild(el("h2", "card-title", t("next_title")));
      sec.appendChild(el("p", "muted", t("h_diagnostic")));
      sec.appendChild(button(t("start_test"), "btn-primary btn-wide", function () {
        clickId("btn-start", function () { if (api.startSession) api.startSession({}); });
      }, "btn-loop-start"));
      var r2 = el("div", "row loop-row");
      r2.appendChild(button(t("print_diag"), "btn-small", function () { api.openSheet(lid, "check"); }, "btn-loop-print"));
      sec.appendChild(r2);
      return { node: sec, top: true, id: "card-loop-new" };
    }
    sec.appendChild(el("h2", "card-title", t("new_title")));
    // the lesson's title is on the loop strip right above
    sec.appendChild(el("p", "muted", t("new_line")));
    if (c.film === "watch" && SLK.filmUi && SLK.filmUi.openFilm) {
      sec.appendChild(button("🎬 " + t("watch_lesson"), "btn-primary btn-wide", function () { SLK.filmUi.openFilm(lid, { back: "home" }); }, "btn-loop-watch"));
    } else if (c.film === "ask") {
      sec.appendChild(button(t("ask_film"), "btn-primary btn-wide", function () { askFilm(api, lid); }, "btn-loop-ask"));
    } else if (c.film === "asked") {
      // asked: the next action is in this card (send it now; once sent, paste the reply)
      var sent = false;
      try { sent = !!(api.sent && api.sent()); } catch (e) { sent = false; }
      sec.appendChild(el("p", "loop-asked", t(sent ? "asked_sent" : "asked")));
      sec.appendChild(sent ? pasteBtn(api, "btn-loop-paste") : sendBtn(api, "btn-loop-send"));
    }
    var row = el("div", "row loop-row");
    if (SLK.summaryUi && SLK.summaryUi.open && SLK.summary && !SLK.summary.data(L).empty) {
      row.appendChild(button(t("read_summary"), "btn-small", function () { SLK.summaryUi.markSeen(lid); SLK.summaryUi.open(lid, { from: "home" }); }, "btn-loop-summary"));
    }
    row.appendChild(button(t("print_diag"), "btn-small", function () { api.openSheet(lid, "check"); }, "btn-loop-print"));
    row.appendChild(button(t("later"), "btn-small btn-quiet", function () {
      skipFilm(lid, "later");
      if (SLK.summaryUi && SLK.summaryUi.markSeen) SLK.summaryUi.markSeen(lid);
      goHome();
    }, "btn-loop-later"));
    sec.appendChild(row);
    return { node: sec, top: true, id: "card-loop-new" };
  }

  // Settings: films made for the child after marking, on / off (default on)
  function settingsRow() {
    var sec = el("section", "card set loop-set", null, { id: "set-focus-films" });
    sec.appendChild(el("h2", "sec-title", t("set_title")));
    sec.appendChild(el("p", "muted", t("set_line")));
    var seg = el("div", "seg");
    [["on", t("on")], ["off", t("off")]].forEach(function (it) {
      var b = el("button", "seg-btn", it[1], { "data-value": it[0], "aria-pressed": (focusOn() ? "on" : "off") === it[0] ? "true" : "false" });
      b.type = "button";
      b.addEventListener("click", function () {
        setFocus(it[0] === "on");
        Array.prototype.forEach.call(seg.children, function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
        fresh();
        if (SLK.app && SLK.app.toast) SLK.app.toast(t("saved"));
      });
      seg.appendChild(b);
    });
    sec.appendChild(seg);
    return sec;
  }

  // a reply's accepted films are kept on this device (app/ui/film.js); Home then shows the child's film
  function applied(result) {
    fresh();
    if (!isObj(result) || !Array.isArray(result.films) || !result.films.length || !SLK.filmUi || !SLK.filmUi.keepFilms) return;
    SLK.filmUi.keepFilms(result.films);
  }

  ["cards", "settings", "applied"].forEach(function (k) { if (!Array.isArray(SLK.screens[k])) SLK.screens[k] = []; });
  SLK.screens.cards.push(stripCard, childCard, newCard);
  SLK.screens.settings.push(settingsRow);
  SLK.screens.applied.push(applied);
  SLK.loop.cards = { strip: stripCard, child: childCard, lesson: newCard };
})(typeof globalThis !== "undefined" ? globalThis : this);
