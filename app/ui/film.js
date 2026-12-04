/* Study Loop Kit — the storyboard and the film, on screen (plan §9, §7.3; contract §8.7). DOM code over the pure
 * SLK.film (app/core/film.js). The same code runs in three places:
 *   - the static pages `python3 slk.py storyboard` and `slk.py video` write (window.SLK_FILM_PAGE holds the data;
 *     they work from file://, in the hub's frame and copied anywhere);
 *   - the app: a pasted or opened outline shows its storyboard, a narration (or a film file) makes a film, and the
 *     lesson's row under Lessons gets a "Film" (or "Storyboard") button. Kept in localStorage "slk-films" on this
 *     device only (not child data; not in backups: the assistant's text or film.json can be opened again).
 *   - Stage 9 (contract §8.12): films made for the child next to the lesson film. "slk-films" = {v, lessons: {<id>:
 *     {outline, narration?, t, seen, seenAt?, board?, scenes?}}, child: {<lessonId>: [{id, t, skills, outline,
 *     narration, seen, seenAt?, request}]}} (newest first, 3 kept per lesson). Device only: not in backups, never
 *     in a shared pack or a sync file.
 *     SLK.filmUi.keepFilms(films, now?) -> n kept   the accepted films of a reply (SLK.exchange.apply's result.films:
 *       [{lesson, for: "lesson"|"child", request|null, skills, outline, narration}]); the same film twice adds nothing
 *     childFilms(lessonId) -> [film]   newest first
 *     openChildFilm(lessonId, id, {back?}) · openFilm(lessonId, {back?})   the player; both mark the film seen
 *       (seen: true, seenAt); back = the view the close button returns to (default "lessons")
 *     A pasted bare {"kind": "film", "for": "child", outline, narration} is kept with the child's films; the lesson's
 *     row gets "🎯 a film for your child" when one exists.
 *
 * SLK.filmUi.storyboard(el, {outline, lesson, title?}, {lang, key?, copy?(text) -> Promise<bool>, onState?(state)})
 *   a still frame of every beat (t = 1), its intent, its estimated seconds and the total; per beat: earlier / later
 *   (buttons), remove / put back, "too long", one short comment; Approve; "Copy for my assistant" copies
 *   SLK.film.result(...) (a few lines). No model involved. The state is kept in localStorage (key) when it works.
 * SLK.filmUi.player(el, {beats, lesson, title?, clips?, style?}, {lang, clip?(spoken, lang) -> Promise<{url, dur}|null>,
 *   autoplay?}) -> {play, pause, seek(seconds), next, prev, state()}
 *   beats = SLK.film.film(outline, narration). Each beat lasts as long as its narration clip (clips[id] = {src, dur},
 *   or opts.clip), else the device voice reads it (the beat waits for the voice to finish), else its caption shows
 *   for its reading time. Captions always on: a pill on the stage with the word being said lit (contract §8.23;
 *   under the stage on a frame too small to read it). Play / pause, previous / next beat. Light mode when frames are slow
 *   (median frame over 42 ms, or prefers-reduced-motion, or ?light=1): no shadows or gradients, fewer redraws.
 *   For an MP4 export (optional, tools/render_stream.mjs): window.__ready, __duration, __cues, __size, __seek(t), __sfx.
 *   Question beats (SLK.film.quizPlan: a choice, true / false or cloze item last) get their thinking time (countdown,
 *   your-turn badge) and their answer (the right choice marked, a star to the counter) after the narration; off with
 *   data.quiz === false (the outline's "quiz": false) or ?quiz=0. The badge and the pause card speak to the child as a
 *   girl or a boy when opts.gender ("f" | "m"; ?g= on a film page) says so. Quiet sound effects (SLK.filmSfx: WebAudio,
 *   after the first Play) with a mute button (kept in localStorage "slk-film-sfx"); none in light mode. A beat with the
 *   pause_card effect stops the film at its end. A beat's own "quiz": false has no question flow; "quiz": "ask" (a review
 *   film's mock exam) shows the item as on paper with the thinking time and no answer. data.chapters [{beat, title}]
 *   (a review film) puts a mark on the progress bar where each chapter starts.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  var doc = root.document;
  var FILMS = "slk-films";

  var WORDS = {
    ar: {
      board: "لَوْحَةُ الفيلْم", board_line: "قَبْلَ كِتابَةِ الكَلام: اِحْذِفوا أَوْ رَتِّبوا المَشاهِد، ثُمَّ وافِقوا.",
      beats: "{n} مَشاهِد", beat: "المَشْهَد {n}", earlier: "قَبْلُ", later: "بَعْدُ", remove: "حَذْف", restore: "إِرْجاع",
      long: "طَويلٌ جِدًّا", note: "مُلاحَظَةٌ قَصيرَة (اِخْتِيارِيّ)", approve: "مُوافَقَة", approved: "تَمَّتِ المُوافَقَة",
      sfx_on: "المُؤَثِّراتُ الصَّوْتِيَّة: تَعْمَل", sfx_off: "المُؤَثِّراتُ الصَّوْتِيَّة: صامِتَة",
      full: "مِلْءُ الشّاشَة", exit_full: "خُروجٌ مِنْ مِلْءِ الشّاشَة", turn: "أُديرُ الهاتِفَ أَوْ أَلْمِسُ «مِلْءُ الشّاشَة» لِأَرى أَكْبَر.",
      enlarge: "تَكْبيرُ الصّورَة", rough: "تَقْديرٌ تَقْريبِيّ: الطّولُ الحَقيقِيُّ يَتْبَعُ الكَلامَ المَكْتوب.",
      copy: "نَسْخٌ لِمُساعِدي", copied: "نُسِخ ✓ أَلْصِقوهُ في المُحادَثَةِ مَعَ مُساعِدِكُم.", copy_fail: "اِنْسَخوا هذِهِ الأَسْطُرَ بِأَنْفُسِكُم:",
      result: "لِمُساعِدِكُم", removed_tag: "مَحْذوف", none_kept: "لا مَشْهَدَ باقٍ.",
      play: "أُشاهِد", pause: "أَتَوَقَّف", prev: "أَرْجِعُ مَشْهَدًا", next: "أَتَقَدَّمُ مَشْهَدًا", again: "أُشاهِدُ مِنْ جَديد",
      v_clip: "صَوْتٌ مُسَجَّل", v_device: "صَوْتُ الجِهاز", v_read: "بِلا صَوْت: أَقْرَأُ النَّصّ",
      film: "الفيلْم", storyboard: "لَوْحَةُ الفيلْم", close: "إِغْلاق", need_lesson: "أَضيفوا الدَّرْسَ أَوَّلًا، ثُمَّ أَلْصِقوا الفيلْمَ مَرَّةً أُخْرى.",
      need_outline: "هذا كَلامُ الفيلْم، لكِنَّ لَوْحَتَهُ غَيْرُ مَوْجودَة. أَلْصِقوا لَوْحَةَ الفيلْمِ أَوَّلًا.",
      problems: "في هذا النَّصِّ أَخْطاء. اِنْسَخوا طَلَبَ التَّصْحيحِ وَأَرْسِلوهُ إِلى مُساعِدِكُم.", copy_fix: "نَسْخُ طَلَبِ التَّصْحيح",
      film_added: "الفيلْمُ جاهِز. تَجِدونَهُ في «الدُّروس».",
      child_film: "فيلْمٌ خاصٌّ بِطِفْلِكُم", child_added: "الفيلْمُ الخاصُّ بِطِفْلِكُم جاهِز.",
      ask_lesson_film: "اُطْلُبوا فيلْمَ الدَّرْس", film_asked: "الفيلْمُ مَطْلوب", film_asked_toast: "طُلِبَ الفيلْم ✓ أَرْسِلوا الطَّلَبَ مِنَ الرَّئيسِيَّة.",
      host_title: "مُضيفُ الأَفْلام", host_line: "شَخْصِيَّةٌ صَغيرَةٌ بِجانِبِ اللَّوْحَة، لا تُغَطّيها: تَتَكَلَّمُ مَعَ الصَّوْت، وَتَفْرَحُ بِالنُّجوم. «تِلْقائِيّ»: مُضيفُ العُدَّة، وَلا مُضيفَ في الرِّياضِيّات.",
      host_auto: "تِلْقائِيّ", host_none: "بِلا مُضيف", host_saved: "حُفِظ ✓"
    },
    fr: {
      board: "Storyboard du film", board_line: "Avant d’écrire le texte : retirez ou rangez les scènes, puis approuvez.",
      beats: "{n} scènes", beat: "Scène {n}", earlier: "Plus tôt", later: "Plus tard", remove: "Retirer", restore: "Remettre",
      long: "Trop long", note: "Un mot court (facultatif)", approve: "Approuver", approved: "Approuvé",
      sfx_on: "Bruitages : activés", sfx_off: "Bruitages : coupés",
      full: "Plein écran", exit_full: "Quitter le plein écran", turn: "Je tourne le téléphone ou je touche « Plein écran » pour voir en grand.",
      enlarge: "Agrandir l’image", rough: "Estimation : la durée réelle dépend du texte écrit.",
      copy: "Copier pour mon assistant", copied: "Copié ✓ Collez-le dans la conversation avec votre assistant.", copy_fail: "Copiez ces lignes vous-même :",
      result: "Pour votre assistant", removed_tag: "retirée", none_kept: "Aucune scène gardée.",
      play: "Je regarde", pause: "Je fais une pause", prev: "Je reviens d’une scène", next: "J’avance d’une scène", again: "Je regarde encore",
      v_clip: "voix enregistrée", v_device: "voix de l’appareil", v_read: "sans voix : je lis le texte",
      film: "Le film", storyboard: "Storyboard", close: "Fermer", need_lesson: "Ajoutez d’abord la leçon, puis collez de nouveau le film.",
      need_outline: "C’est le texte d’un film dont le storyboard manque. Collez d’abord le storyboard.",
      problems: "Ce texte a des erreurs. Copiez la demande de correction pour votre assistant.", copy_fix: "Copier la demande de correction",
      film_added: "Le film est prêt. Il est dans « Leçons ».",
      child_film: "Un film pour votre enfant", child_added: "Le film pour votre enfant est prêt.",
      ask_lesson_film: "Demander le film de la leçon", film_asked: "Film demandé", film_asked_toast: "Film demandé ✓ Envoyez la demande depuis l’accueil.",
      host_title: "L’hôte des films", host_line: "Un petit personnage à côté du tableau, jamais dessus : il parle avec la voix et se réjouit des étoiles. « Auto » : celui du kit, et aucun en maths.",
      host_auto: "Auto", host_none: "Aucun", host_saved: "Enregistré ✓"
    },
    en: {
      board: "Film storyboard", board_line: "Before the film's words are written: remove or reorder the beats, then approve.",
      beats: "{n} beats", beat: "Beat {n}", earlier: "Earlier", later: "Later", remove: "Remove", restore: "Put back",
      long: "Too long", note: "A short comment (optional)", approve: "Approve", approved: "Approved",
      sfx_on: "Sound effects: on", sfx_off: "Sound effects: off",
      full: "Full screen", exit_full: "Leave full screen", turn: "I turn the phone or tap “Full screen” to see it bigger.",
      enlarge: "Enlarge the picture", rough: "An estimate: the real length follows the words written.",
      copy: "Copy for my assistant", copied: "Copied ✓ Paste it in the chat with your assistant.", copy_fail: "Copy these lines yourself:",
      result: "For your assistant", removed_tag: "removed", none_kept: "No beat kept.",
      play: "I watch", pause: "I pause", prev: "I go back one beat", next: "I go on one beat", again: "I watch again",
      v_clip: "recorded voice", v_device: "device voice", v_read: "no voice: I read the text",
      film: "Film", storyboard: "Storyboard", close: "Close", need_lesson: "Add the lesson first, then paste the film again.",
      need_outline: "This is the text of a film whose storyboard is missing. Paste the storyboard first.",
      problems: "This text has mistakes. Copy the fix request for your assistant.", copy_fix: "Copy the fix request",
      film_added: "The film is ready. It is under Lessons.",
      child_film: "A film made for your child", child_added: "The film made for your child is ready.",
      ask_lesson_film: "Ask for the lesson film", film_asked: "Film asked for", film_asked_toast: "Film asked for ✓ Send the request from Home.",
      host_title: "The films' host", host_line: "A small character beside the board, never on it: it talks with the voice and cheers on the stars. Auto: the kit's own, and none in maths.",
      host_auto: "Auto", host_none: "None", host_saved: "Saved ✓"
    }
  };

  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
  function lang2(l) { l = String(l || "").slice(0, 2).toLowerCase(); return WORDS[l] ? l : "en"; }
  function T(lang, key, vars) {
    var s = (WORDS[lang2(lang)] || WORDS.en)[key] || WORDS.en[key] || key;
    return vars ? s.replace(/\{(\w+)\}/g, function (m, k) { return vars[k] !== undefined ? String(vars[k]) : m; }) : s;
  }
  function num(s) { return SLK.kit ? SLK.kit.digits(String(s), { digits: "western" }) : String(s); }
  function el(tag, cls, text) {
    var e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = text;
    return e;
  }
  function button(label, cls, onClick, icon) {
    var b = el("button", "fu-btn" + (cls ? " " + cls : ""));
    b.type = "button";
    if (icon) { var i = el("span", "fu-ico", icon); i.setAttribute("aria-hidden", "true"); b.appendChild(i); }
    b.appendChild(el("span", "fu-lbl", label));
    b.addEventListener("click", onClick);
    return b;
  }
  function store(key, value) {
    try {
      if (value === undefined) { var s = root.localStorage.getItem(key); return s ? JSON.parse(s) : null; }
      root.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) { return value === undefined ? null : false; }
  }

  // ------------------------------------------------------------------ styles (the stage, the slides, the chrome)

  var CHROME = [
    ".fu-root{--fu-bg:#faf6ef;--fu-card:#fff;--fu-ink:#2b2620;--fu-muted:#6b6257;--fu-line:#ddd3c3;--fu-accent:#0b6e60;",
    "--fu-soft:#dff1ec;--fu-ok:#17703c;--fu-bad:#a3370a;color:var(--fu-ink);font-family:\"Readex\",system-ui,-apple-system,\"Segoe UI\",\"Geeza Pro\",\"Noto Sans Arabic\",Tahoma,sans-serif;line-height:1.5}",
    ".fu-root *{box-sizing:border-box}",
    ".fu-frame{position:relative;width:100%;aspect-ratio:16/9;overflow:hidden;border-radius:14px;background:#faf6ef;border:1px solid var(--fu-line)}",
    ".fu-frame>.slk-stage{position:absolute;top:0;left:0;transform-origin:0 0}",
    ".fu-btn{min-height:44px;min-width:44px;border-radius:12px;border:1.5px solid var(--fu-line);background:var(--fu-card);color:var(--fu-ink);",
    "font:inherit;font-size:15px;padding:6px 12px;display:inline-flex;align-items:center;justify-content:center;gap:6px;cursor:pointer}",
    ".fu-btn:focus-visible{outline:3px solid var(--fu-accent);outline-offset:2px}",
    ".fu-btn[disabled]{opacity:.4;cursor:default}",
    ".fu-btn.fu-primary{background:var(--fu-accent);border-color:var(--fu-accent);color:#fff;font-weight:600}",
    ".fu-btn[aria-pressed=true]{background:#fbf0dc;border-color:#b7791f;color:#8a5a12;font-weight:600}",
    ".fu-ico{font-size:18px;line-height:1}",
    "[dir=rtl] .fu-flip{display:inline-block;transform:scaleX(-1)}",
    /* storyboard */
    ".fu-board{max-width:1240px;margin:0 auto;padding:16px 16px 120px}",
    ".fu-board h1{font-size:1.45em;margin:4px 0 2px;line-height:1.35;overflow-wrap:anywhere}",
    ".fu-sum{font-weight:600;color:var(--fu-accent);margin:0}",
    ".fu-hint{color:var(--fu-muted);margin:2px 0 14px}",
    ".fu-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:14px;list-style:none;margin:0;padding:0}",
    ".fu-beat{background:var(--fu-card);border:1.5px solid var(--fu-line);border-radius:16px;padding:10px;display:flex;flex-direction:column;gap:8px}",
    ".fu-beat.fu-off{background:#f1ece3}.fu-beat.fu-off .fu-frame{opacity:.35;filter:grayscale(1)}",
    ".fu-strip{display:flex;gap:6px}.fu-strip>.fu-frame{flex:1 1 0;min-width:0}",
    ".fu-beat.fu-long{border-color:#b7791f}",
    ".fu-meta{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:14px;color:var(--fu-muted)}",
    ".fu-num{font-weight:700;color:var(--fu-accent);font-size:15px}",
    ".fu-chip{border-radius:999px;padding:1px 10px;background:#f4efe6}",
    ".fu-chip.fu-warn{background:#fbf0dc;color:#8a5a12}",
    ".fu-chip.fu-fx{background:#e8eefb;color:#2a4a8a}",
    ".fu-intent{margin:0;font-size:16px;overflow-wrap:anywhere}",
    ".fu-acts{display:flex;flex-wrap:wrap;gap:6px}",
    ".fu-acts .fu-btn{flex:1 1 auto;font-size:14px;padding:4px 8px}",
    ".fu-note{width:100%;min-height:44px;border:1.5px solid var(--fu-line);border-radius:12px;padding:8px 10px;font:inherit;font-size:15px;background:#fff;color:var(--fu-ink)}",
    ".fu-foot{position:fixed;inset-inline:0;bottom:0;background:rgba(250,246,239,.97);border-top:1px solid var(--fu-line);padding:10px 16px;",
    "display:flex;gap:10px;justify-content:center;flex-wrap:wrap;z-index:5}",
    ".fu-foot .fu-btn{flex:1 1 130px;max-width:320px;font-size:16px}",
    ".fu-out{margin-top:16px;background:var(--fu-soft);border-radius:14px;padding:12px}",
    ".fu-out h2{font-size:1.05em;margin:0 0 6px}",
    ".fu-out p{margin:0 0 8px}",
    ".fu-out:focus{outline:3px solid var(--fu-accent);outline-offset:2px}",
    ".fu-toast{position:fixed;inset-inline:16px;bottom:84px;z-index:7;margin:0 auto;max-width:520px;background:#2b2620;color:#fff;border-radius:12px;padding:10px 14px;text-align:center;font-size:15px}",
    ".fu-zoom{position:absolute;inset-block-start:6px;inset-inline-end:6px;z-index:2;min-height:44px;min-width:44px;border-radius:12px;border:0;background:rgba(43,38,32,.72);color:#fff;font-size:20px;cursor:pointer}",
    ".fu-beat .fu-strip{position:relative}",
    ".fu-big{position:fixed;inset:0;z-index:1100;background:rgba(20,18,15,.92);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:12px}",
    ".fu-big .fu-frame{width:min(100%,calc((100vh - 90px) * 16 / 9));border:0}",
    ".fu-rough{color:var(--fu-muted);font-size:13px;margin:0}",
    ".fu-out textarea{width:100%;min-height:150px;border-radius:10px;border:1px solid var(--fu-line);padding:8px;font:13px/1.5 ui-monospace,Menlo,Consolas,monospace;direction:ltr;text-align:left;background:#fff;color:var(--fu-ink)}",
    /* player */
    ".fu-player{max-width:1280px;margin:0 auto;padding:12px 16px 20px;display:flex;flex-direction:column;gap:10px}",
    ".fu-player h1{font-size:1.2em;margin:0;line-height:1.35;overflow-wrap:anywhere}",
    ".fu-cap{min-height:3.2em;background:#fffcf5;color:#2a1d12;border-radius:18px;box-shadow:0 0 0 1px rgba(214,170,110,.45),0 8px 18px -10px rgba(90,50,10,.4);padding:8px 14px;font-size:clamp(16px,2.2vw,24px);font-weight:600;line-height:1.45;text-align:center;overflow-wrap:anywhere}",
    /* the stage carries its own caption pill when it is wide enough (fu-capin, set by the frame's fit): the one under it
       then stays for screen readers only; on a small frame the stage's pill is hidden and this one shows */
    ".fu-capin>.fu-cap{position:absolute;width:1px;height:1px;min-height:0;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}",
    ".fu-stagewrap:not(.fu-capin) .fs-cap{display:none}",
    ".fu-bar{display:flex;align-items:center;justify-content:center;gap:8px}",
    ".fu-bar .fu-btn{min-width:52px;font-size:16px;flex:none}",
    ".fu-bar .fu-play{flex:0 1 220px;min-width:0}",
    /* the title, the caption, the track, the bar and the voice line fit under 100vh with the stage (1280 × 800: no scroll) */
    ".fu-player .fu-frame{width:min(100%,calc((100vh - 268px) * 16 / 9));min-width:min(100%,320px);margin:0 auto}",
    ".fu-pos{font-weight:600;color:var(--fu-muted);min-width:4em;text-align:center}",
    ".fu-track{position:relative;height:8px;border-radius:4px;background:var(--fu-line);overflow:hidden}",
    ".fu-track .fu-chap{position:absolute;top:0;bottom:0;width:3px;margin-inline-start:-1px;background:var(--fu-bg,#faf6ef);opacity:.9}",
    ".fu-track i{display:block;height:100%;background:var(--fu-accent);width:0}",
    ".fu-voice{color:var(--fu-muted);font-size:14px;text-align:center;margin:0}",
    ".fu-turn{color:var(--fu-muted);font-size:14px;text-align:center;margin:0}",
    "@media (orientation:landscape),(min-width:700px){.fu-turn{display:none}}",
    /* the caption never covers the stage: it is a band under it (the board's foot keeps its dates, cars and columns) */
    ".fu-stagewrap{position:relative;display:flex;flex-direction:column;gap:6px}",
    /* full screen: the whole screen for the stage, the caption band under it, the bar under that */
    ".fu-player.fu-full{position:fixed;inset:0;z-index:1200;max-width:none;margin:0;padding:6px;background:#14120f;gap:4px;justify-content:center}",
    ".fu-full h1,.fu-full .fu-voice,.fu-full .fu-turn,.fu-full .fu-gate{display:none}",
    ".fu-full .fu-frame{width:min(100%,calc((100vh - 132px) * 16 / 9));min-width:0;border:0;margin:0 auto}",
    ".fu-full .fu-stagewrap .fu-cap{min-height:0;height:58px;display:flex;align-items:center;justify-content:center;overflow:hidden;font-size:clamp(16px,2.2vw,24px);line-height:1.3;padding:2px 12px}",
    /* a phone on its side (and full screen there): the bar stands at the side, so the stage gets the most height and
       the caption still has its own band under it */
    "@media (orientation:landscape) and (max-height:560px){",
    ".fu-player,.fu-player.fu-full{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-rows:auto;align-items:center;padding:4px 8px;gap:0 8px}",
    ".fu-player h1,.fu-player .fu-voice,.fu-player .fu-turn,.fu-player .fu-track{display:none}",
    ".fu-player .fu-gate{grid-column:1 / span 2}",
    ".fu-stagewrap{grid-column:1;gap:4px;min-width:0}",
    ".fu-player .fu-frame,.fu-full .fu-frame{width:min(100%,calc((100vh - 72px) * 16 / 9));min-width:0;margin:0 auto}",
    ".fu-stagewrap .fu-cap,.fu-full .fu-stagewrap .fu-cap{min-height:0;height:56px;display:flex;align-items:center;justify-content:center;overflow:hidden;font-size:16px;line-height:1.3;padding:2px 10px}",
    ".fu-bar{grid-column:2;flex-direction:column;gap:6px}.fu-bar .fu-play{flex:none;min-width:52px;padding:4px}.fu-bar .fu-play .fu-lbl{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}}",
    ".fu-full .fu-bar .fu-btn{background:#2b2620;color:#fff;border-color:#4a4238}.fu-full .fu-pos{color:#ddd}",
    ".fu-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}",
    /* render mode (MP4 export): the stage on top, the caption under it, no buttons */
    "body.fu-render{margin:0;overflow:hidden;background:#faf6ef}",
    ".fu-sheet{display:grid;grid-template-columns:repeat(4,400px);gap:14px;padding:14px;background:#efe9df;width:max-content}",
    ".fu-cell{margin:0;display:flex;flex-direction:column;gap:4px}.fu-cellbox{width:400px;height:225px;overflow:hidden;position:relative;border:1px solid #cfc6b8;background:#faf6ef}",
    ".fu-cellbox .slk-stage{transform:scale(.3125);transform-origin:0 0}",
    ".fu-cell figcaption{font:13px/1.35 system-ui,sans-serif;color:#2b2620;max-height:3.9em;overflow:hidden}",
    ".fu-render .fu-player{max-width:none;padding:0;gap:0;width:1920px;height:1080px}.fu-render .fu-stagewrap{gap:0}",
    ".fu-render .fu-player>:not(.fu-stagewrap){display:none}",
    /* the MP4's frame is the stage itself at 1.5 (1920 × 1080): the caption is the pill on the stage, the same in every look */
    ".fu-render .fu-player .fu-frame{width:1920px;min-width:0;margin:0 auto;border:0;border-radius:0}",
    ".fu-render .fu-stagewrap .fu-cap{display:none}",
    /* the app's overlay */
    ".fu-over{position:fixed;inset:0;z-index:1000;background:#faf6ef;overflow:auto;-webkit-overflow-scrolling:touch}",
    ".fu-top{position:sticky;top:0;z-index:6;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 16px;background:#faf6ef;border-bottom:1px solid var(--fu-line)}",
    ".fu-top strong{font-size:1.05em}",
    ".fu-msg{max-width:640px;margin:24px auto;padding:0 16px}",
    "body.slk-film-page{margin:0;background:#faf6ef}",
    /* Settings → the films' host: each avatar's still beside its name */
    ".fu-host-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px}",
    ".fu-host-pic{display:inline-block;width:30px;height:36px;flex:none;background-repeat:no-repeat;background-position:50% 100%;background-size:contain}"
  ].join("\n");

  function css() {
    var parts = [SLK.film.css, CHROME];
    // the film's looks and effects (app/filmkit.js, generated from film/): the layers, each look's and effect's css
    if (typeof SLK.film.stageCss === "string") parts.push(SLK.film.stageCss);
    // the scene: the framed board, the top row, the caption pill, the illustrations (app/core/filmscene.js)
    if (typeof SLK.film.sceneCss === "string") parts.push(SLK.film.sceneCss);
    // the film's host (app/core/filmhost.js) and each avatar's pictures (film/avatars/<name>/, in app/filmkit.js)
    if (typeof SLK.film.hostCss === "string") parts.push(SLK.film.hostCss);
    var avs = SLK.filmAvatars || {};
    Object.keys(avs).sort().forEach(function (n) { if (avs[n] && typeof avs[n].css === "string") parts.push(avs[n].css); });
    var looks = SLK.filmStyles || {}, fxs = SLK.filmfx || {};
    Object.keys(looks).sort().forEach(function (n) { if (looks[n] && typeof looks[n].css === "string") parts.push(looks[n].css); });
    Object.keys(fxs).sort().forEach(function (n) { if (fxs[n] && typeof fxs[n].css === "string") parts.push(fxs[n].css); });
    // the beats' layouts (film/layouts/<name>/, contract §8.21)
    var lays = SLK.filmLayouts || {};
    Object.keys(lays).sort().forEach(function (n) { if (lays[n] && typeof lays[n].css === "string") parts.push(lays[n].css); });
    var comps = SLK.components || {};
    Object.keys(comps).sort().forEach(function (n) {
      var c = comps[n];
      if (!c) return;
      if (c.slide && typeof c.slide.css === "string") parts.push(c.slide.css);
      // its paper view: the fallback slide, and a review film's mock exam (beat "quiz": "ask")
      if (typeof c.css === "string" && c.css) parts.push(c.css);
    });
    return parts.join("\n");
  }
  function injectCss() {
    if (!doc || doc.getElementById("slk-film-css")) return;
    var s = doc.createElement("style");
    s.id = "slk-film-css";
    s.textContent = css();
    (doc.head || doc.documentElement).appendChild(s);
  }

  // a 16:9 frame whose 1280 × 720 stage is scaled to its width
  function frameBox() {
    var box = el("div", "fu-frame"), stage = el("div", "slk-stage");
    box.appendChild(stage);
    var fit = function () {
      var w = box.clientWidth || 320;
      stage.style.transform = "scale(" + (w / 1280) + ")";
      // the caption pill lives on the stage (contract §8.23); on a frame too small to read it there (under 640 px
      // wide: 13 px letters), the pill under the stage shows the words instead
      if (box.parentNode && box.parentNode.classList) box.parentNode.classList.toggle("fu-capin", w >= 640);
    };
    box._fit = fit;
    box._stage = stage;
    return box;
  }
  // one frame in layers (SLK.film.compose): only a layer whose html, style or class changed is rewritten, so the
  // look's background is not parsed again on every frame
  var LAYERS0 = ["bg", "host", "board", "band", "over", "quiz", "mark"];
  function paint(stage, c) {
    if (!SLK.film.compose) return;
    var LAYERS = SLK.film.LAYERS || LAYERS0;
    var L = stage._layers;
    if (!L || stage._cls !== c.cls) {
      stage.textContent = "";
      var top = el("div", c.cls);
      L = stage._layers = {};
      LAYERS.forEach(function (k) { var d = el("div", "fs-" + k); L[k] = { el: d, html: "", style: "", cls: "fs-" + k }; top.appendChild(d); });
      stage.appendChild(top);
      stage._cls = c.cls;
    }
    LAYERS.forEach(function (k) {
      var part = c[k] || { html: "", style: "", cls: "" }, S = L[k], cls = "fs-" + k + (part.cls ? " " + part.cls : ""), st = part.style || "";
      if (S.cls !== cls) { S.el.className = cls; S.cls = cls; }
      if (S.style !== st) { if (st) S.el.setAttribute("style", st); else S.el.removeAttribute("style"); S.style = st; }
      if (S.html !== part.html) { S.el.innerHTML = part.html; S.html = part.html; }
    });
  }
  // a still (t = 1) of a beat in the film's look, as HTML
  function still(beat, lesson, ctx, title, style) {
    if (!SLK.film.compose) return SLK.film.frame(beat, lesson, ctx, 1, title);
    return SLK.film.stageHtml(SLK.film.compose(beat, lesson, ctx, 1, { title: title, style: style }));
  }
  // a still (t = 1) painted in layers, for a beat with its own scene: the scene's frame lives in the overlay layer
  // (app/ui/creative.js), which a later repaint keeps
  function stillInto(stage, beat, lesson, ctx, title, style) {
    paint(stage, SLK.film.compose(beat, lesson, ctx, 1, { title: title, style: style }));
    if (SLK.creativeUi) SLK.creativeUi.sync(stage, 1);
  }
  function effectLabel(name, lang) {
    var k = SLK.film.kit ? SLK.film.kit().effects[name] : null;
    return k && k.label ? (k.label[lang] || k.label.en) : "";
  }

  var boxes = [];
  function watch(box) {
    boxes.push(box);
    if (root.ResizeObserver) { try { new root.ResizeObserver(function () { box._fit(); }).observe(box); } catch (e) { /* resize event below */ } }
    box._fit();
  }
  if (root.addEventListener) root.addEventListener("resize", function () { boxes.forEach(function (b) { if (b.isConnected) b._fit(); }); });

  function copyText(text, opts) {
    if (opts && typeof opts.copy === "function") return Promise.resolve(opts.copy(text)).then(function (x) { return !!x; }, function () { return false; });
    var old = function () {
      try {
        var ta = el("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed"; ta.style.opacity = "0";
        doc.body.appendChild(ta);
        ta.select();
        var ok = doc.execCommand && doc.execCommand("copy");
        doc.body.removeChild(ta);
        return !!ok;
      } catch (e) { return false; }
    };
    var c = root.navigator && root.navigator.clipboard;
    if (c && typeof c.writeText === "function") {
      try { return c.writeText(text).then(function () { return true; }, function () { return old(); }); } catch (e) { /* old way */ }
    }
    return Promise.resolve(old());
  }

  // ------------------------------------------------------------------ the storyboard

  function storyboard(host, data, opts) {
    opts = opts || {};
    injectCss();
    var F = SLK.film, lesson = data.lesson || {}, o = data.outline, lang = lang2(opts.lang || lesson.lang);
    var ctx = F.ctx(lesson), p = F.plan(o, lesson), byId = {};
    p.beats.forEach(function (b) { byId[b.id] = b; });
    var key = opts.key === undefined ? "slk-film-board:" + (o.lesson || "") + ":" + p.beats.map(function (b) { return b.id; }).join(",") : opts.key;
    var saved = key ? store(key) : null;
    // creative: null until the parent answers the creative question (true: allowed, false: the usual slides)
    var st = { order: p.beats.map(function (b) { return b.id; }), removed: {}, long: {}, notes: {}, approved: false, creative: null };
    if (isObj(opts.state)) saved = opts.state;
    if (isObj(saved)) {
      var ord = (Array.isArray(saved.order) ? saved.order : []).filter(function (id, i, a) { return byId[id] && a.indexOf(id) === i; });
      st.order.forEach(function (id) { if (ord.indexOf(id) < 0) ord.push(id); });
      st.order = ord;
      ["removed", "long", "notes"].forEach(function (k) { if (isObj(saved[k])) Object.keys(saved[k]).forEach(function (id) { if (byId[id]) st[k][id] = saved[k][id]; }); });
      st.approved = !!saved.approved;
      st.creative = saved.creative === true ? true : saved.creative === false ? false : null;
    }
    var title = data.title || o.title || lesson.title || "";
    var look = SLK.film.look ? SLK.film.look(o.style) : "clean", obeat = {}, wasCustom = {}, cnotes = {};
    (Array.isArray(o.beats) ? o.beats : []).forEach(function (b) { if (isObj(b)) { obeat[b.id] = b; if (b.effect === "custom") wasCustom[b.id] = true; } });
    // creative mode (contract §8.11): a beat's own scene is kept only in creative mode, with code that passes the checks,
    // and in the app only once the parent said yes to this outline's scenes on this device (opts.scenes "ask": not yet)
    var asking = SLK.creative && opts.scenes === "ask" && !!SLK.creative.fingerprint(Array.isArray(o.beats) ? o.beats : []);
    if (SLK.creative) {
      var prep = SLK.creative.prepare(o, Array.isArray(o.beats) ? o.beats : [], { run: !asking });
      cnotes = prep.notes;
      prep.beats.forEach(function (b) { if (isObj(b)) obeat[b.id] = b; });
    }
    // the closing beat with no items shows the recap (SLK.film.plan marks it)
    p.beats.forEach(function (b) { if (b.recap && obeat[b.id]) obeat[b.id] = Object.assign({}, obeat[b.id], { recap: true }); });
    var C = SLK.creativeUi && SLK.film.compose ? SLK.creativeUi : null;
    var wrap = el("div", "fu-root fu-board fs-" + look + "-page");
    wrap.setAttribute("dir", lang === "ar" ? "rtl" : "ltr");
    wrap.setAttribute("lang", lang);
    var h1 = el("h1", null, num(title));
    h1.setAttribute("dir", "auto");
    var sum = el("p", "fu-sum"), hint = el("p", "fu-hint", T(lang, "board_line")), rough = el("p", "fu-rough", T(lang, "rough"));
    var list = el("ol", "fu-list"), out = el("section", "fu-out");
    out.hidden = true;
    out.tabIndex = -1;
    wrap.appendChild(h1); wrap.appendChild(sum); wrap.appendChild(rough); wrap.appendChild(hint);
    var cpanel = null;
    function keptCustom() {
      var k = 0, nums = [];
      st.order.forEach(function (id) { if (!st.removed[id]) { k++; if (wasCustom[id]) nums.push(k); } });
      return nums;
    }
    if (C && asking && typeof opts.onScenes === "function") {
      // scene code another app or a paste brought in: nothing of it runs before the parent's yes
      wrap.appendChild(C.gate(keptCustom(), lang, function (yes) { opts.onScenes(yes); }));
    }
    if (C && o.mode === "creative") {
      // the parent allows the hand-made scenes (and sees what they cost) or keeps the usual slides; the copied lines
      // say which beats; Approve waits for the answer
      cpanel = C.panel(o, lang, keptCustom, function () { return st.creative; }, function (v) { st.creative = !!v; changed(); });
      wrap.appendChild(cpanel);
    }
    wrap.appendChild(list); wrap.appendChild(out);
    var foot = el("div", "fu-foot");
    var approveBtn = button(T(lang, "approve"), "fu-primary fu-approve", function () { st.approved = true; changed(true); showOut(true); }, "✓");
    var copyBtn = button(T(lang, "copy"), "fu-copy", function () { showOut(true); }, "⧉");
    foot.appendChild(approveBtn); foot.appendChild(copyBtn);
    wrap.appendChild(foot);
    host.appendChild(wrap);

    var cards = {};
    function changed(keepApproval) {
      if (!keepApproval) st.approved = false;
      if (key) store(key, st);
      if (typeof opts.onState === "function") { try { opts.onState(JSON.parse(JSON.stringify(st))); } catch (e) { /* ignore */ } }
      draw();
      if (!out.hidden) showOut(false);
    }
    function move(id, d) {
      var i = st.order.indexOf(id), j = i + d;
      if (j < 0 || j >= st.order.length) return;
      st.order.splice(i, 1);
      st.order.splice(j, 0, id);
      changed();
      var b = cards[id] && cards[id].querySelector(d < 0 ? ".fu-up" : ".fu-down");
      if (b && !b.disabled) b.focus(); else if (cards[id]) { var other = cards[id].querySelector(d < 0 ? ".fu-down" : ".fu-up"); if (other) other.focus(); }
    }
    function card(b) {
      var li = el("li", "fu-beat");
      li.setAttribute("data-beat", b.id);
      // the still frame (t = 1); a beat with several items shows each one's, side by side
      // (a beat with its own scene: one still, the scene's)
      var its = b.items.length > 1 && !(C && (obeat[b.id] || {}).effect === "custom") ? b.items : [null], strip = el("div", "fu-strip"), fb = null;
      its.forEach(function (id) {
        var one = frameBox();
        var ob = obeat[b.id] || b;
        if (C && ob.effect === "custom") { one._beat = ob; one._stage._still = function () { stillInto(one._stage, ob, lesson, ctx, title, look); }; one._stage._still(); }
        else if (C && wasCustom[b.id] && (cnotes[b.id] === "no_code" || cnotes[b.id] === "ask")) {
          // a scene not written yet (or waiting for the parent's yes): its intent on a card, not an empty frame
          var ph = C.placeholder(b, lang, cnotes[b.id] === "ask"), cp = SLK.film.compose ? SLK.film.compose({ id: b.id, items: [] }, lesson, ctx, 1, { title: title, style: look }) : null;
          if (cp) { cp.board = { html: ph, style: "", cls: "" }; cp.band = cp.over = null; one._stage.innerHTML = SLK.film.stageHtml(cp); } else one._stage.innerHTML = ph;
        }
        else one._stage.innerHTML = still(id ? { id: b.id, items: [id], effect: ob.effect, params: ob.params } : ob, lesson, ctx, title, look);
        one.setAttribute("aria-hidden", "true");
        strip.appendChild(one);
        if (!fb) fb = one;
        (li._boxes = li._boxes || []).push(one);
      });
      // a still is 1280 × 720 shrunk to a card: one tap opens it full width
      var zoom = button(T(lang, "enlarge"), "fu-zoom", function () { enlarge(b); }, "⤢");
      zoom.className = "fu-zoom";
      zoom.querySelector(".fu-lbl").className = "fu-lbl fu-sr";
      zoom.title = T(lang, "enlarge");
      strip.appendChild(zoom);
      var meta = el("div", "fu-meta"), n = el("span", "fu-num"), sec = el("span", "fu-chip fu-sec"), tag = el("span", "fu-chip fu-warn fu-tag");
      meta.appendChild(n); meta.appendChild(sec); meta.appendChild(tag);
      var fxName = obeat[b.id] && obeat[b.id].effect ? effectLabel(obeat[b.id].effect, lang) : "";
      if (fxName) meta.appendChild(el("span", "fu-chip fu-fx", "✦ " + fxName));
      if (C && wasCustom[b.id]) meta.appendChild(C.chip(obeat[b.id], cnotes[b.id], lang));
      var intent = el("p", "fu-intent", num(b.intent));
      intent.setAttribute("dir", "auto");
      var acts = el("div", "fu-acts");
      var up = button(T(lang, "earlier"), "fu-up", function () { move(b.id, -1); }, "▲");
      var down = button(T(lang, "later"), "fu-down", function () { move(b.id, 1); }, "▼");
      var lg = button(T(lang, "long"), "fu-longbtn", function () { if (st.long[b.id]) delete st.long[b.id]; else st.long[b.id] = true; changed(); }, "⏱");
      var rm = button(T(lang, "remove"), "fu-rm", function () {
        if (st.removed[b.id]) delete st.removed[b.id]; else st.removed[b.id] = true;
        changed();
        rm.focus();
      }, "✕");
      acts.appendChild(up); acts.appendChild(down); acts.appendChild(lg); acts.appendChild(rm);
      var note = el("input", "fu-note");
      note.type = "text";
      note.maxLength = 140;
      note.setAttribute("dir", "auto");
      note.setAttribute("aria-label", T(lang, "note"));
      note.placeholder = T(lang, "note");
      note.value = typeof st.notes[b.id] === "string" ? st.notes[b.id] : "";
      note.addEventListener("input", function () {
        if (note.value.trim()) st.notes[b.id] = note.value; else delete st.notes[b.id];
        st.approved = false;
        if (key) store(key, st);
        approveBtn.querySelector(".fu-lbl").textContent = T(lang, "approve");
        if (!out.hidden) showOut(false);
      });
      li.appendChild(strip); li.appendChild(meta); li.appendChild(intent); li.appendChild(acts); li.appendChild(note);
      li._parts = { n: n, sec: sec, tag: tag, up: up, down: down, lg: lg, rm: rm, box: fb };
      cards[b.id] = li;
      return li;
    }
    function draw() {
      var kept = st.order.filter(function (id) { return !st.removed[id]; });
      var total = kept.reduce(function (s, id) { return s + byId[id].seconds; }, 0);
      sum.textContent = num(T(lang, "beats", { n: kept.length }) + " · " + F.minutes(total, lang));
      var k = 0;
      st.order.forEach(function (id, i) {
        var li = cards[id] || card(byId[id]), P = li._parts, off = !!st.removed[id];
        if (!off) k++;
        if (list.children[i] !== li) list.insertBefore(li, list.children[i] || null); // keeps the order of st.order (a moved card reloads its scene)
        li.className = "fu-beat" + (off ? " fu-off" : "") + (st.long[id] && !off ? " fu-long" : "");
        P.n.textContent = off ? T(lang, "removed_tag") : num(T(lang, "beat", { n: k }));
        P.sec.textContent = num("≈ " + F.minutes(byId[id].seconds, lang).replace(/^\S+\s/, ""));
        P.tag.textContent = T(lang, "long");
        P.tag.hidden = !st.long[id] || off;
        // a removed beat keeps its place but cannot be moved: put it back first
        P.up.disabled = off || i === 0;
        P.down.disabled = off || i === st.order.length - 1;
        P.lg.setAttribute("aria-pressed", st.long[id] ? "true" : "false");
        P.lg.disabled = off;
        P.rm.querySelector(".fu-lbl").textContent = T(lang, off ? "restore" : "remove");
        P.rm.querySelector(".fu-ico").textContent = off ? "↺" : "✕";
        P.up.setAttribute("aria-label", T(lang, "earlier") + " — " + T(lang, "beat", { n: i + 1 }));
        P.down.setAttribute("aria-label", T(lang, "later") + " — " + T(lang, "beat", { n: i + 1 }));
      });
      approveBtn.querySelector(".fu-lbl").textContent = T(lang, st.approved ? "approved" : "approve");
      // with special scenes kept, Approve waits for the parent's answer to the creative question
      approveBtn.disabled = !kept.length || (!!cpanel && keptCustom().length > 0 && st.creative === null);
      if (cpanel) cpanel._draw();
      boxes.forEach(function (b) { if (b.isConnected) b._fit(); });
    }
    function showOut(doCopy) {
      var text = F.result(o, lesson, st);
      out.textContent = "";
      out.hidden = false;
      out.appendChild(el("h2", null, T(lang, "result")));
      var line = el("p", "fu-line");
      var ta = el("textarea");
      ta.readOnly = true;
      ta.value = text;
      ta.setAttribute("aria-label", T(lang, "result"));
      out.appendChild(line); out.appendChild(ta);
      if (doCopy) {
        copyText(text, opts).then(function (ok) {
          line.textContent = T(lang, ok ? "copied" : "copy_fail");
          // the answer box is far down the page: say it where the parent is, and bring the box into view
          toast(T(lang, ok ? "copied" : "copy_fail"));
          try { out.scrollIntoView({ behavior: "smooth", block: "center" }); } catch (e) { /* old browsers */ }
          if (!ok) { ta.focus(); ta.select(); } else { try { out.focus({ preventScroll: true }); } catch (e) { /* old browsers */ } }
        });
      }
    }
    var toastEl = null, toastT = 0;
    function toast(text) {
      if (!toastEl) { toastEl = el("p", "fu-toast"); toastEl.setAttribute("role", "status"); wrap.appendChild(toastEl); }
      toastEl.textContent = text;
      toastEl.hidden = false;
      clearTimeout(toastT);
      toastT = setTimeout(function () { toastEl.hidden = true; }, 3500);
    }
    function enlarge(b) {
      var ov = el("div", "fu-big"), fb = frameBox(), close = button(T(lang, "close"), "", function () { done(); }, "✕");
      ov.setAttribute("role", "dialog");
      ov.setAttribute("aria-label", T(lang, "enlarge"));
      var own = C && (obeat[b.id] || b).effect === "custom";
      if (!own) fb._stage.innerHTML = still(obeat[b.id] || b, lesson, ctx, title, look);
      ov.appendChild(fb); ov.appendChild(close);
      wrap.appendChild(ov);
      if (own) stillInto(fb._stage, obeat[b.id], lesson, ctx, title, look);
      fb._fit();
      function key(e) { if (e.key === "Escape") done(); }
      function done() { doc.removeEventListener("keydown", key); if (ov.parentNode) ov.parentNode.removeChild(ov); }
      doc.addEventListener("keydown", key);
      ov.addEventListener("click", function (e) { if (e.target === ov) done(); });
      try { close.focus(); } catch (e) { /* old browsers */ }
    }
    p.beats.forEach(function (b) { card(b); });
    draw();
    // a scene that shows its first frame (or fails) redraws its stills: the board goes (or comes back)
    if (C) C.onChange(function () {
      Object.keys(cards).forEach(function (id) { (cards[id]._boxes || []).forEach(function (bx) { if (bx._stage._still && bx.isConnected) bx._stage._still(); }); });
    });
    p.beats.forEach(function (b) { cards[b.id]._boxes.forEach(watch); });
    if (st.approved) showOut(false);
    return { state: function () { return JSON.parse(JSON.stringify(st)); }, result: function () { return F.result(o, lesson, st); } };
  }

  // ------------------------------------------------------------------ the player

  function deviceVoice(lang) {
    var s = root.speechSynthesis;
    if (!s || typeof root.SpeechSynthesisUtterance !== "function") return null;
    var list = [];
    try { list = s.getVoices() || []; } catch (e) { list = []; }
    var want = String(lang).slice(0, 2).toLowerCase();
    for (var i = 0; i < list.length; i++) if (String(list[i].lang || "").slice(0, 2).toLowerCase() === want) return list[i];
    return null;
  }

  function player(host, data, opts) {
    opts = opts || {};
    injectCss();
    var F = SLK.film, K = SLK.kit, lesson = data.lesson || {}, rawBeats = data.beats || [], beats = rawBeats;
    // a word said to the child in both forms («{girl|boy|unknown}», a film made outside make): the child's form
    var g0 = opts.gender === "f" || opts.gender === "m" ? opts.gender : null;
    if (F.gendered) rawBeats = beats = rawBeats.map(function (b) { return b && typeof b.text === "string" && b.text.indexOf("|") >= 0 ? Object.assign({}, b, { text: F.gendered(b.text, g0) }) : b; });
    // creative mode (contract §8.11): a beat's own scene only when the film is creative and its code passes the checks;
    // opts.scenes "ask" (the app, for a film whose scenes the parent has not answered on this device): none runs
    // before the parent's yes (the gate above the stage)
    var asking = !!(SLK.creative && opts.scenes === "ask" && SLK.creative.fingerprint(rawBeats));
    function prepBeats(run) { if (SLK.creative) beats = SLK.creative.prepare({ mode: data.mode }, rawBeats, { run: run }).beats; }
    prepBeats(!asking);
    // book pictures (contract §8.13): data.pictures {path: address} (the film page), else opts.assetUrl (the app)
    var pics = isObj(data.pictures) ? data.pictures : null;
    var assetUrl = pics ? function (p) { return Object.prototype.hasOwnProperty.call(pics, p) ? pics[p] : null; }
      : typeof opts.assetUrl === "function" ? opts.assetUrl : null;
    var lang = lang2(opts.lang || lesson.lang), ctx = F.ctx(lesson, null, assetUrl), title = data.title || lesson.title || "";
    ctx.g = opts.gender === "f" || opts.gender === "m" ? opts.gender : null;
    // the film's own illustrations (contract §8.23): data.art {name: {src, size, anchor?, glow?, beat?, faces?}} (the
    // unit's art/ folder, written by make), else opts.art(name); a pack's sprites come from app/filmkit.js
    var arts = isObj(data.art) ? data.art : null;
    ctx.art = function (nm) { return arts && Object.prototype.hasOwnProperty.call(arts, nm) ? arts[nm] : typeof opts.art === "function" ? opts.art(nm) : null; };
    var lessonLang = String(lesson.lang || "ar").slice(0, 2);
    var clips = isObj(data.clips) ? data.clips : {};
    var look = SLK.film.look ? SLK.film.look(data.style) : "clean";
    // the film's host (contract §8.18): the parent's choice on this device (opts.host), the film's, the kit's
    var hostName = F.hostPick ? F.hostPick({ device: opts.host, script: data.host, kit: SLK.config && SLK.config.filmHost, lesson: lesson }) : null;
    // the name on the caption pill: the host's (its avatar's label in the lesson's language)
    var hostSpec = hostName && F.avatars ? F.avatars()[hostName] : null;
    var hostWho = hostSpec && isObj(hostSpec.label) ? String(hostSpec.label[String(lesson.lang || "ar").slice(0, 2)] || "") : "";
    var wrap = el("div", "fu-root fu-player fs-" + look + "-page");
    wrap.setAttribute("dir", lang === "ar" ? "rtl" : "ltr");
    wrap.setAttribute("lang", lang);
    var h1 = el("h1", null, num(title));
    h1.setAttribute("dir", "auto");
    var box = frameBox(), cap = el("div", "fu-cap"), track = el("div", "fu-track"), fill = el("i");
    cap.setAttribute("dir", ctx.dir);
    cap.setAttribute("lang", ctx.lang);
    cap.setAttribute("aria-live", "polite");
    track.appendChild(fill);
    track.setAttribute("aria-hidden", "true");
    var bar = el("div", "fu-bar"), pos = el("span", "fu-pos"), voiceLine = el("p", "fu-voice");
    pos.setAttribute("dir", "ltr"); // "3 / 9" reads the same in an Arabic page
    var prevB = button(T(lang, "prev"), "fu-prev", function () { go(S.i - 1, true); }, "⏮");
    var playB = button(T(lang, "play"), "fu-primary fu-play", function () { if (S.playing) pause(); else play(); }, "▶");
    var nextB = button(T(lang, "next"), "fu-next", function () { go(S.i + 1, true); }, "⏭");
    [prevB, nextB].forEach(function (b) { b.querySelector(".fu-ico").className = "fu-ico fu-flip"; b.querySelector(".fu-lbl").className = "fu-lbl fu-sr"; b.title = b.textContent; });
    // full screen: the stage gets the whole screen (and the phone turns sideways where it may), the caption goes over it
    var fullB = button(T(lang, "full"), "fu-fullbtn", function () { full(!wrap.classList.contains("fu-full")); }, "⛶");
    fullB.querySelector(".fu-lbl").className = "fu-lbl fu-sr";
    fullB.title = T(lang, "full");
    // the quiet sound effects: on unless muted on this device (or in light mode)
    var muted = store("slk-film-sfx") === "off";
    var sfxB = button(T(lang, muted ? "sfx_off" : "sfx_on"), "fu-sfxbtn", function () {
      muted = !muted;
      store("slk-film-sfx", muted ? "off" : "on");
      sfxB.querySelector(".fu-ico").textContent = muted ? "🔇" : "🔊";
      sfxB.querySelector(".fu-lbl").textContent = T(lang, muted ? "sfx_off" : "sfx_on");
      sfxB.title = T(lang, muted ? "sfx_off" : "sfx_on");
      sfxB.setAttribute("aria-pressed", muted ? "false" : "true");
    }, muted ? "🔇" : "🔊");
    sfxB.querySelector(".fu-lbl").className = "fu-lbl fu-sr";
    sfxB.title = T(lang, muted ? "sfx_off" : "sfx_on");
    sfxB.setAttribute("aria-pressed", muted ? "false" : "true");
    bar.appendChild(prevB); bar.appendChild(playB); bar.appendChild(pos); bar.appendChild(nextB); bar.appendChild(sfxB); bar.appendChild(fullB);
    var stageWrap = el("div", "fu-stagewrap"), turn = el("p", "fu-turn", T(lang, "turn"));
    stageWrap.appendChild(box); stageWrap.appendChild(cap);
    wrap.appendChild(h1);
    if (asking && SLK.creativeUi && SLK.creativeUi.gate) {
      var nums = [];
      rawBeats.forEach(function (b, i) { if (b && b.effect === "custom" && b.custom && typeof b.custom.js === "string") nums.push(i + 1); });
      var gateEl = SLK.creativeUi.gate(nums, lang, function (yes) {
        if (gateEl.parentNode) gateEl.parentNode.removeChild(gateEl);
        if (typeof opts.onScenes === "function") { try { opts.onScenes(yes); } catch (e) { /* the choice is only kept */ } }
        if (yes) { prepBeats(true); S.html = ""; if (S.ready) { attachSay(); draw(); } }
      });
      gateEl.classList.add("fu-gate");
      wrap.appendChild(gateEl);
    }
    wrap.appendChild(stageWrap); wrap.appendChild(turn); wrap.appendChild(track); wrap.appendChild(bar); wrap.appendChild(voiceLine);
    function full(on) {
      wrap.classList.toggle("fu-full", on);
      fullB.querySelector(".fu-lbl").textContent = T(lang, on ? "exit_full" : "full");
      fullB.title = T(lang, on ? "exit_full" : "full");
      fullB.setAttribute("aria-pressed", on ? "true" : "false");
      try {
        if (on && wrap.requestFullscreen && !doc.fullscreenElement) {
          var pr = wrap.requestFullscreen();
          if (pr && pr.then) pr.then(function () {
            try { var o = root.screen && root.screen.orientation; if (o && o.lock) o.lock("landscape").catch(function () {}); } catch (e) { /* not on this device */ }
          }, function () { /* the class alone still fills the window */ });
        } else if (!on && doc.fullscreenElement && doc.exitFullscreen) doc.exitFullscreen();
      } catch (e) { /* the class alone still fills the window */ }
      setTimeout(function () { box._fit(); }, 60);
      box._fit();
    }
    if (doc.addEventListener) doc.addEventListener("fullscreenchange", function () {
      if (!doc.fullscreenElement && wrap.classList.contains("fu-full")) full(false);
    });
    host.appendChild(wrap);
    watch(box);

    var audio = doc.createElement("audio");
    audio.preload = "auto";
    var chunks = beats.map(function (b) { return F.captions(b.text); });
    var spokenOf = beats.map(function (b) { return SLK.voice && SLK.voice.spoken ? SLK.voice.spoken(b.text, lessonLang) : b.text; });
    var S = { i: 0, sec: 0, playing: false, last: 0, raf: 0, html: "", cap: "", modes: [], durs: [], tl: null, dts: [],
      light: false, speaking: false, ended: false, hold: 0, ready: false, started: false, plans: [], base: [], stars: [], hud: false, cues: [] };
    var q = "";
    try { q = String(root.location && root.location.search || ""); } catch (e) { q = ""; }
    var quizOn = data.quiz !== false && !/[?&]quiz=0\b/.test(q);
    try { if (/[?&]light=1/.test(q) || (root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches)) setLight(); } catch (e) { /* no media queries */ }

    function setLight() { S.light = true; wrap.classList.add("slk-light"); }
    function modeOf(i) {
      if (clips[beats[i].id] && clips[beats[i].id].src && clips[beats[i].id].dur > 0) return "clip";
      return deviceVoice(lessonLang) ? "device" : "read";
    }
    function durOf(i, mode) {
      if (mode === "clip") return clips[beats[i].id].dur + 0.9;
      return F.readSeconds(beats[i].text);
    }
    function build() {
      S.modes = beats.map(function (b, i) { return modeOf(i); });
      // a question beat: its narration (base), then its thinking time and its answer (twin: slk_cmd_video.beat_seconds)
      S.plans = F.quizPlan ? F.quizPlan(beats, lesson, { on: quizOn }) : beats.map(function () { return null; });
      S.base = beats.map(function (b, i) { return durOf(i, S.modes[i]); });
      attachSay();
      S.durs = S.base.map(function (d, i) { return d + (F.quizSeconds ? F.quizSeconds(S.plans[i]) : 0); });
      var n = 0;
      // a mock exam's question (mode ask) earns no star: its answer comes in the key
      S.stars = S.plans.map(function (p) { var before = n; if (p && +p.reveal > 0) n++; return before; });
      S.hud = n > 0;
      S.tl = F.timeline(S.durs);
      S.cues = SLK.filmSfx ? SLK.filmSfx.cues(beats, lesson, S.tl.durations, { plans: S.plans }) : [];
      root.__duration = Math.round(S.tl.total * 1000) / 1000;
      root.__cues = beats.map(function (b, i) {
        return { id: b.id, start: S.tl.starts[i], end: S.tl.starts[i] + S.tl.durations[i], text: b.text,
          clip: S.modes[i] === "clip" ? clips[b.id].src : null };
      });
      root.__sfx = S.cues;
      chapterMarks();
    }
    // when each word is said (app/core/filmsay.js, contract §8.21): a recorded clip's own map, else the estimate; the
    // device voice's word boundaries move it while it speaks. Each part of a beat appears when the voice names it.
    function attachSay() {
      if (!F.sayBeat || !S.base.length) return;
      S.est = beats.map(function (b, i) {
        var c = S.modes[i] === "clip" ? clips[b.id] : null;
        return F.sayBeat(b, { clip: c, mode: S.modes[i], base: S.base[i] });
      });
      S.heard = beats.map(function () { return []; });
      beats.forEach(function (b, i) { if (b) b.say = S.est[i]; });
    }
    function heard(i, charIndex) {
      if (!F.sayLive || !S.est || !S.est[i] || !beats[i]) return;
      var sp = spokenOf[i] || "", k = F.sayTokens(sp.slice(0, Math.max(0, charIndex))).length;
      var nd = F.sayTokens(beats[i].text).length, ns = F.sayTokens(sp).length;
      var kd = ns === nd ? k : Math.round(k * nd / Math.max(1, ns));
      if (kd < 0 || kd >= nd) return;
      S.heard[i].push([kd, Math.min(1, S.sec / Math.max(0.5, S.base[i]))]);
      beats[i].say = F.sayLive(S.est[i], S.heard[i]);
    }
    // a review film's chapters (data.chapters: [{beat, title}], contract §8.20): a mark on the progress bar where each
    // one starts, its title on hover
    function chapterMarks() {
      Array.prototype.slice.call(track.querySelectorAll(".fu-chap")).forEach(function (x) { track.removeChild(x); });
      (Array.isArray(data.chapters) ? data.chapters : []).forEach(function (c) {
        var k = -1;
        beats.forEach(function (b, j) { if (isObj(c) && b.id === c.beat) k = j; });
        if (k <= 0 || !S.tl.total) return;
        var m = el("b", "fu-chap");
        m.style.insetInlineStart = ((S.tl.starts[k] / S.tl.total) * 100).toFixed(2) + "%";
        m.title = num(String(c.title || ""));
        track.appendChild(m);
      });
    }
    // ------------------------------------------------ the sound effects (WebAudio, made on the first Play)
    var AC = null, bufs = {};
    function audioOn() {
      if (muted || S.light || !SLK.filmSfx) return null;
      try {
        if (!AC) { var C = root.AudioContext || root.webkitAudioContext; if (!C) return null; AC = new C(); }
        if (AC.state === "suspended" && AC.resume) AC.resume();
      } catch (e) { AC = null; }
      return AC;
    }
    function playSfx(c) {
      var ac = audioOn();
      if (!ac) return;
      try {
        if (!bufs[c.sound]) {
          var x = SLK.filmSfx.synth(c.sound), b = ac.createBuffer(1, x.length, SLK.filmSfx.RATE), ch = b.getChannelData(0);
          for (var k = 0; k < x.length; k++) ch[k] = x[k];
          bufs[c.sound] = b;
        }
        var src = ac.createBufferSource(), g = ac.createGain();
        // the page cannot measure the voice: it is taken at about -18 dBFS (the recorded clips), the cue under it
        g.gain.value = Math.pow(10, (-18 - SLK.filmSfx.REF + c.gain) / 20);
        src.buffer = bufs[c.sound];
        src.connect(g); g.connect(ac.destination);
        src.start();
      } catch (e) { /* no sound on this device */ }
    }
    function sfxBetween(a, b) {
      if (!S.playing || b <= a) return;
      S.cues.forEach(function (c) { if (c.t > a && c.t <= b) playSfx(c); });
    }
    function draw() {
      if (!beats.length) return;
      var i = S.i, d = S.tl.durations[i], sec = S.sec;
      if (S.light && S.playing) sec = Math.floor(sec * 5) / 5;
      // before the first Play, and on a beat stepped to while paused (prev / next, its time 0), the beat stands as a
      // poster: its first part at rest, never the empty frame of an entrance's first instant (cold runs showed
      // captions over empty stages and a sorting scene with empty boxes, contract §8.13)
      var t = !S.started || (!S.playing && sec <= 0) ? restT(i) : Math.min(1, sec / d);
      if (F.compose) {
        // the look and the beat's effect, in layers; the background follows the film's own clock; a question beat's
        // thinking time and answer (S.plans), the star counter on every beat of a film with questions
        var crd = clips[beats[i].id] && S.modes[i] === "clip" && typeof clips[beats[i].id].credit === "string" ? clips[beats[i].id].credit : "";
        paint(box._stage, F.compose(beats[i], lesson, ctx, t, { title: title, style: look, light: S.light, time: S.tl.starts[i] + Math.min(sec, d), index: i,
          quiz: S.plans[i] || null, base: S.base[i], seconds: S.base[i], stars: S.stars[i] || 0, hud: S.hud, host: hostOf(i),
          cap: { chunks: chunks[i], who: hostWho, host: capRoom(beats[i], hostName, lesson, S.plans[i], i), credit: crd } }));
        if (SLK.creativeUi) SLK.creativeUi.sync(box._stage, t);
      } else {
        var html = F.frame(beats[i], lesson, ctx, t, title);
        if (html !== S.html) { box._stage.innerHTML = html; S.html = html; }
      }
      // the caption follows the narration (a question beat's thinking time keeps its last words)
      // a recitation (a quran beat with its recording) shows its credit, never the narration under the verses
      var cr = clips[beats[i].id] && S.modes[i] === "clip" && typeof clips[beats[i].id].credit === "string" ? clips[beats[i].id].credit : "";
      var cu = S.plans[i] ? Math.min(1, t * d / Math.max(0.5, S.base[i])) : t;
      // the caption follows the voice's own words when the beat has their moments (contract §8.21)
      var c = cr ? "🎧 " + cr : K.digits((F.captionSay && F.captionSay(chunks[i], beats[i].say, cu)) || F.captionAt(chunks[i], cu), ctx);
      if (c !== S.cap) { cap.textContent = c; S.cap = c; }
      fill.style.width = (((S.tl.starts[i] + Math.min(S.sec, d)) / S.tl.total) * 100).toFixed(2) + "%";
      pos.textContent = num((i + 1) + " / " + beats.length);
      prevB.disabled = i === 0;
      nextB.disabled = i === beats.length - 1;
      voiceLine.textContent = T(lang, S.modes[i] === "clip" ? "v_clip" : S.modes[i] === "device" ? "v_device" : "v_read");
    }
    // the host on beat i: its mouth moves while the voice speaks (a recorded clip: its own levels; the device voice:
    // the narration's time; captions only: never)
    function hostOf(i) {
      if (!hostName) return null;
      var c = clips[beats[i].id], mode = S.modes[i], talk = null;
      if (mode === "clip" && c) talk = [0.3, 0.3 + c.dur];
      else if (mode === "device") talk = [0.25, Math.max(0.5, S.base[i] - 0.5)];
      return { name: hostName, first: i === 0, last: i === beats.length - 1, talk: talk, env: mode === "clip" && c && typeof c.env === "string" ? c.env : "", text: beats[i].text };
    }
    // the end of a beat's first part (t = 1 for a beat of one part): what a still of the beat shows
    function restT(i) {
      var sp = F.split ? F.split(beats[i], lesson, 0) : null;
      return sp && sp.n > 1 ? Math.max(0, sp.cuts[1] - 0.0005) : 1;
    }
    function stopVoice() {
      try { audio.pause(); } catch (e) { /* ignore */ }
      if (root.speechSynthesis && S.speaking) { try { root.speechSynthesis.cancel(); } catch (e) { /* ignore */ } }
      S.speaking = false;
      clearTimeout(S.hold);
    }
    function startVoice() {
      var i = S.i, mode = S.modes[i], my = ++S.token;
      if (mode === "clip") {
        var lead = Math.max(0, 0.3 - S.sec);
        S.hold = setTimeout(function () {
          if (my !== S.token || !S.playing) return;
          try {
            if (audio.getAttribute("src") !== clips[beats[i].id].src) audio.src = clips[beats[i].id].src;
            audio.currentTime = Math.max(0, S.sec - 0.3);
            var pr = audio.play();
            if (pr && pr.catch) pr.catch(function () { if (my === S.token) fallback(i); });
          } catch (e) { fallback(i); }
        }, lead * 1000);
      } else if (mode === "device") {
        speak(i, my);
      }
    }
    function fallback(i) {
      // the clip could not play (missing file, sound blocked): the device voice, else the caption alone
      S.modes[i] = deviceVoice(lessonLang) ? "device" : "read";
      draw();
      if (S.modes[i] === "device" && S.playing) speak(i, S.token);
    }
    function speak(i, my) {
      var v = deviceVoice(lessonLang);
      if (!v) { S.modes[i] = "read"; return; }
      try {
        var u = new root.SpeechSynthesisUtterance(spokenOf[i]);
        u.lang = v.lang; u.voice = v; u.rate = 0.92;
        S.speaking = true;
        u.onend = u.onerror = function () { if (my === S.token) S.speaking = false; };
        // the device voice says where it is: its word boundaries time the reveals (some voices send none: the estimate)
        u.onboundary = function (ev) { if (my === S.token && ev && (!ev.name || ev.name === "word")) heard(i, +ev.charIndex || 0); };
        root.speechSynthesis.cancel();
        root.speechSynthesis.speak(u);
      } catch (e) { S.speaking = false; S.modes[i] = "read"; }
    }
    function frameTick(ts) {
      if (!S.playing) return;
      var dt = S.last ? ts - S.last : 16;
      S.last = ts;
      if (dt > 0 && dt < 1000 && !S.light) {
        S.dts.push(dt);
        if (S.dts.length > 40) S.dts.shift();
        if (S.dts.length >= 40) {
          var sorted = S.dts.slice().sort(function (a, b) { return a - b; });
          if (sorted[20] > 42) setLight();
        }
      }
      var g0 = S.tl.starts[S.i] + S.sec;
      S.sec += Math.min(dt, 250) / 1000;
      var d = S.tl.durations[S.i];
      if (S.sec >= d) {
        // the device voice may need longer than the estimate: hold the last frame while it speaks (8 s at most)
        if (S.modes[S.i] === "device" && S.speaking && S.sec < d + 8) { S.sec = Math.max(S.sec, d); draw(); S.raf = root.requestAnimationFrame(frameTick); return; }
        sfxBetween(g0, S.tl.starts[S.i] + d);
        if (S.i >= beats.length - 1) { S.sec = d; draw(); end(); return; }
        // a pause card (a mock exam's questions on paper): the film stops at the start of the next beat
        var stop = beats[S.i] && beats[S.i].effect === "pause_card";
        stopVoice();
        S.i++; S.sec = 0; S.html = "";
        if (stop) { pause(); return; }
        startVoice();
        g0 = S.tl.starts[S.i];
      }
      sfxBetween(g0, S.tl.starts[S.i] + S.sec);
      draw();
      S.raf = root.requestAnimationFrame(frameTick);
    }
    function setPlayLabel() {
      playB.querySelector(".fu-lbl").textContent = T(lang, S.playing ? "pause" : S.ended ? "again" : "play");
      playB.querySelector(".fu-ico").textContent = S.playing ? "⏸" : S.ended ? "↺" : "▶";
    }
    function play() {
      if (!beats.length || !S.ready) return;
      audioOn(); // the first Play is the user's gesture that lets the page make sounds
      if (S.ended) { S.i = 0; S.sec = 0; S.ended = false; }
      S.playing = true; S.last = 0; S.started = true; S.html = "";
      if (S.modes[S.i] === "device") S.sec = 0; // the device voice cannot resume mid-sentence: the beat starts again
      setPlayLabel();
      startVoice();
      S.raf = root.requestAnimationFrame(frameTick);
    }
    function pause() {
      S.playing = false;
      S.token++;
      stopVoice();
      if (S.raf) root.cancelAnimationFrame(S.raf);
      setPlayLabel();
      draw();
    }
    function end() {
      S.playing = false; S.ended = true; S.token++;
      stopVoice();
      setPlayLabel();
    }
    function go(i, keepPlaying) {
      if (!S.ready || i < 0 || i >= beats.length) return; // before the clips and voices are known there is no timeline
      var was = S.playing;
      S.token++;
      stopVoice();
      S.i = i; S.sec = 0; S.ended = false; S.html = ""; S.started = true;
      draw();
      if (was && keepPlaying) startVoice();
      setPlayLabel();
    }
    function seek(sec) {
      if (!S.tl) return;
      S.started = true;
      var a = F.at(S.tl, sec);
      S.i = a.index; S.sec = a.t * S.tl.durations[a.index];
      draw();
    }
    S.token = 0;
    if (SLK.creativeUi) SLK.creativeUi.onChange(function () { if (S.ready && !S.playing && wrap.isConnected) draw(); });
    wrap.addEventListener("keydown", function (e) {
      if (e.target && /^(INPUT|TEXTAREA|BUTTON)$/.test(e.target.tagName) && e.key === " ") return;
      var rtl = lang === "ar";
      if (e.key === " ") { e.preventDefault(); if (S.playing) pause(); else play(); }
      else if (e.key === "ArrowRight") go(S.i + (rtl ? -1 : 1), true);
      else if (e.key === "ArrowLeft") go(S.i + (rtl ? 1 : -1), true);
    });
    wrap.tabIndex = -1;

    function ready() {
      build();
      draw();
      setPlayLabel();
      S.ready = true;
      // the MP4 export (tools/render_stream.mjs): a seek draws one frame, nothing plays
      root.__size = { width: 1920, height: 1080 };
      root.__seek = function (sec) {
        // every frame is a pure function of time, so the export draws the full film (moving look, heavy effects);
        // reduced motion is for live playback on a slow device only
        if (doc.body && !doc.body.classList.contains("fu-render")) { doc.body.classList.add("fu-render"); S.light = false; wrap.classList.remove("slk-light"); box._fit(); }
        if (S.playing) pause();
        seek(sec);
        box._fit();
        // a scene draws in its own frame: the export waits until it shows this time
        return SLK.creativeUi ? SLK.creativeUi.settled() : undefined;
      };
      root.__ready = true;
      // ?still=<beat id or number>[&at=0..1]: that frame, as the MP4 export draws it (slk.py film-check photographs it)
      var sm = /[?&]still=([A-Za-z0-9_-]{1,24})/.exec(q), am = /[?&]at=([0-9.]+)/.exec(q);
      if (sm) {
        var si = -1;
        beats.forEach(function (b, k) { if (b.id === sm[1]) si = k; });
        if (si < 0 && /^[0-9]+$/.test(sm[1])) si = +sm[1] - 1;
        if (si >= 0 && si < beats.length) {
          var at = am ? Math.max(0, Math.min(1, +am[1])) : 1;
          root.__seek(S.tl.starts[si] + Math.min(S.tl.durations[si] * at, S.tl.durations[si] - 0.001));
        }
      }
      // ?qa=1[&moments=N]: the film's quality pass (slk.py film-qa reads it with the browser's --dump-dom): each beat
      // drawn at N moments as the MP4 export draws it, measured (SLK.filmUi.qaMeasure)
      if (/[?&]qa=1\b/.test(q)) {
        var mm = /[?&]moments=([0-9]{1,2})\b/.exec(q);
        setTimeout(function () { qaRun(Math.max(4, Math.min(40, mm ? +mm[1] : 12))); }, 250);
      }
      if (opts.autoplay) play();
    }
    function qaRun(N) {
      var rows = [], stage = box._stage;
      beats.forEach(function (b, i) {
        var samples = [], dur = S.tl.durations[i], said = S.base[i] > 0 ? Math.min(dur, S.base[i]) : dur;
        for (var j = 0; j < N; j++) {
          var u = (j + 0.5) / N;
          root.__seek(S.tl.starts[i] + Math.min(dur * u, dur - 0.001));
          var m = qaMeasure(stage);
          m.u = Math.round(u * 1000) / 1000;
          // the question parts whose answer moment has not come (SLK.film.asking): none of their answers may show
          var ask = F.asking ? F.asking(b, lesson, ctx, u, { quiz: S.plans[i] || null, base: S.base[i] }) : [];
          m.asking = [];
          ask.forEach(function (x, j) { if (x) m.asking.push(j); });
          m.said = dur * u <= said + 0.05;
          samples.push(m);
        }
        rows.push({ beat: b.id, index: i, layout: b.layout || "", effect: b.effect || "", recap: !!b.recap, secs: Math.round(dur * 10) / 10, samples: samples });
      });
      var rep = doc.createElement("pre");
      rep.id = "fu-qa-report";
      rep.hidden = true;
      rep.textContent = JSON.stringify({ look: look, beats: rows, caption: qaCaption(cap, stage) });
      doc.body.appendChild(rep);
      root.__qaReady = true;
    }
    // clips the app keeps (opts.clip) are looked up first; then the device's voices may still be loading
    var waits = [];
    if (typeof opts.clip === "function") {
      beats.forEach(function (b, i) {
        if (clips[b.id]) return;
        waits.push(Promise.resolve(opts.clip(spokenOf[i], lessonLang)).then(function (c) { if (c && c.url && c.dur > 0) clips[b.id] = { src: c.url, dur: c.dur }; }, function () { /* no clip */ }));
      });
    }
    var voicesReady = new Promise(function (res) {
      var s = root.speechSynthesis;
      if (!s) return res();
      try { if ((s.getVoices() || []).length) return res(); } catch (e) { return res(); }
      var done = false, fin = function () { if (!done) { done = true; res(); } };
      try { s.addEventListener("voiceschanged", fin); } catch (e) { /* old browsers */ }
      setTimeout(fin, 700);
    });
    waits.push(voicesReady);
    Promise.all(waits).then(ready, ready);
    return { play: play, pause: pause, seek: function (s) { seek(s); }, next: function () { go(S.i + 1, true); }, prev: function () { go(S.i - 1, true); },
      state: function () { return { i: S.i, sec: S.sec, playing: S.playing, light: S.light, modes: S.modes.slice(), durations: S.durs.slice(), total: S.tl ? S.tl.total : 0, ready: S.ready }; } };
  }

  // ------------------------------------------------------------------ the static pages

  // ?sheet=1 on a film page: every part of every beat (its pictures, then its items) at rest, small, with the beat's id
  // and its caption's first words, on one page (slk.py film-check photographs it for the assistant to look at)
  // ------------------------------------------------------------------ does a crop cut through lines of text?
  // edgeCut(gray, W, H, crop) -> {top, bottom, left, right}: 0 clean, 1 likely, 2 sure (pure; film-check's cut_text).
  // gray: the whole photo's luminance (0-255, W x H, row by row); crop: [x, y, w, h] in percent. Along each edge of the
  // crop (inside the photo), a stroke "crosses" where ink sits on both sides of the edge; text on paper gives several
  // short crossings and almost no mid tones (a photograph or a coloured drawing has many), so a crop inside a
  // picture's frame is never called a cut.
  function edgeCut(gray, W, H, crop, debug) {
    var out = { top: 0, bottom: 0, left: 0, right: 0 };
    if (!gray || !(W > 20) || !(H > 20) || !Array.isArray(crop) || crop.length !== 4) return out;
    var x0 = Math.round(crop[0] / 100 * W), y0 = Math.round(crop[1] / 100 * H);
    var x1 = Math.round((crop[0] + crop[2]) / 100 * W) - 1, y1 = Math.round((crop[1] + crop[3]) / 100 * H) - 1;
    x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(W - 1, x1); y1 = Math.min(H - 1, y1);
    if (x1 - x0 < 16 || y1 - y0 < 16) return out;
    // the paper's level: a high percentile of the crop's pixels
    var hist = new Array(256).fill(0), n = 0, step = Math.max(1, Math.floor((x1 - x0) * (y1 - y0) / 40000));
    for (var i = 0; i < (x1 - x0 + 1) * (y1 - y0 + 1); i += step) {
      var yy = y0 + Math.floor(i / (x1 - x0 + 1)), xx = x0 + i % (x1 - x0 + 1);
      hist[gray[yy * W + xx]]++; n++;
    }
    var acc = 0, paper = 255;
    for (var v = 255; v >= 0; v--) { acc += hist[v]; if (acc >= n * 0.2) { paper = v; break; } }
    if (paper < 120) return out; // a dark photo: no paper, no text lines
    var inkT = paper * 0.62, papT = paper * 0.86;
    function px(x, y) { return gray[Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))]; }
    // one edge: positions along it (a, b), the edge's coordinate e and the outward direction d (-1 | +1), vertical?
    function edge(a, b, e, d, vertical, limit) {
      if (d < 0 ? e - 12 < 0 : e + 12 > limit) return 0; // the photo ends here: nothing outside to cut
      var len = b - a + 1, cross = [], band = { i: [0, 0, 0], o: [0, 0, 0] };
      for (var t = a; t <= b; t++) {
        var inI = false, outI = false;
        for (var q = 0; q < 3; q++) {
          if ((vertical ? px(e - d * q, t) : px(t, e - d * q)) < inkT) inI = true;
          if ((vertical ? px(e + d * (q + 1), t) : px(t, e + d * (q + 1))) < inkT) outI = true;
        }
        cross.push(inI && outI);
        // the tones of a band 4-12 px inside and outside the edge: ink, mid tones, paper
        for (var r = 4; r <= 12; r += 2) {
          [["i", -r], ["o", r]].forEach(function (s2) {
            var w = vertical ? px(e + d * s2[1], t) : px(t, e + d * s2[1]);
            band[s2[0]][w < inkT ? 0 : w < papT ? 1 : 2]++;
          });
        }
      }
      var runs = [], on = 0, gap = 0, covered = 0;
      for (var j = 0; j < cross.length; j++) {
        if (cross[j]) { covered++; if (!on) runs.push(0); runs[runs.length - 1]++; on = 1; gap = 0; }
        else if (on && ++gap > 1) on = 0;
      }
      var tot = band.i[0] + band.i[1] + band.i[2] || 1, f = function (k, x) { return band[k][x] / tot; };
      var sorted = runs.slice().sort(function (x, y) { return x - y; }), med = sorted.length ? sorted[sorted.length >> 1] : 0;
      // text on paper on both sides: mostly paper, few mid tones (a photograph or a coloured drawing has many), little
      // ink; and strokes cross the edge in several short runs
      var cover = covered / len, ink = f("i", 0), mid = f("i", 1), pap = f("i", 2), omid = f("o", 1), opap = f("o", 2);
      if (debug) stats.push({ runs: runs.length, med: med, cover: Math.round(cover * 1000) / 1000, i: band.i, o: band.o });
      if (runs.length >= 4 && med <= 6 && cover >= 0.03 && cover <= 0.35 && pap >= 0.6 && mid <= 0.2 && ink <= 0.3 && opap >= 0.7 && omid <= 0.2) return 2;
      if (runs.length >= 4 && med <= 10 && cover >= 0.02 && cover <= 0.5 && pap >= 0.5 && mid <= 0.2 && ink <= 0.3 && opap >= 0.5) return 1;
      return 0;
    }
    var stats = [];
    out.left = edge(y0, y1, x0, -1, true, W - 1);
    out.right = edge(y0, y1, x1, 1, true, W - 1);
    out.top = edge(x0, x1, y0, -1, false, H - 1);
    out.bottom = edge(x0, x1, y1, 1, false, H - 1);
    if (debug) out.stats = stats;
    return out;
  }
  // ------------------------------------------------------------------ the quality pass (?qa=1, slk.py film-qa)
  // qaMeasure(stage) -> {content (the letters on the board), body (those outside a heading), cards (cards shown), ink (% of the stage its words cover: a heading alone
  //   about 1-2, a title or a card 5+), pics (pictures shown), minpx,
  //   small: [{px, text}]
  //   (text drawn smaller than QA_MIN px at 1080p), dashed: [{w, h}] (an empty dashed frame), stage: its scale}
  // What is seen: an element and its ancestors' opacity multiplied (≥ 0.5 for words, ≥ 0.2 for a frame), not hidden,
  // inside the stage. The stage is drawn as the MP4 export draws it (1728 px wide in a 1920 × 1080 frame).
  var QA_MIN = 24;
  // what a film's quality pass sizes by its role (contract §8.23): the body of a rule or fact card, a question, its
  // options (a statement to judge is one), a key number or key word; a component may mark its own (data-qa="<role>")
  var QA_ROLES = {
    rule: ".sl-callout .co-text, .sl-callout .co-list li, .sl-callout li, [data-qa=\"rule\"]",
    question: ".sl-choice .sch-q, .sl-cloze .scz-text, [data-qa=\"question\"]",
    option: ".sl-choice .sch-opt, .sl-truefalse .stf-row .sl-card, [data-qa=\"option\"]",
    big: ".fx-counter-n, .fx-key_pill-p, .fl-word-title, .fl-word-key, [data-qa=\"big\"]"
  };
  var QA_BODY = ".sl-card, .c-callout, .fs-print, .fs-actor-img, .slk-pic, .fl-bleed-sharp, .fl-word-title, .fl-word-key, [data-qa]";
  function qaSeen(e, stage) {
    var o = 1;
    for (var x = e; x && x !== stage; x = x.parentElement) {
      var cs = root.getComputedStyle(x);
      if (cs.display === "none" || cs.visibility === "hidden") return 0;
      o *= +cs.opacity;
      if (o < 0.05) return 0;
    }
    return o;
  }
  function qaMeasure(stage) {
    var sr = stage.getBoundingClientRect(), k = sr.width / 1280 || 1, out = { content: 0, body: 0, cards: 0, ink: 0, pics: 0, small: [], dashed: [], ans: {}, scale: Math.round(k * 1000) / 1000 };
    var inside = function (r) { return r.width > 1 && r.height > 1 && r.right > sr.left + 2 && r.left < sr.right - 2 && r.bottom > sr.top + 2 && r.top < sr.bottom - 2; };
    var board = stage.querySelectorAll(".fs-board, .fs-band");
    var walker, node, seenSmall = {};
    // the words: every text node of the stage (the brand mark left out)
    walker = doc.createTreeWalker(stage, 4, null);
    while ((node = walker.nextNode())) {
      var txt = String(node.nodeValue || "").replace(/\s+/g, ""), pe = node.parentElement;
      if (!txt || !pe || pe.closest(".fs-mark, .fs-bg, style, script")) continue;
      var rg = doc.createRange();
      rg.selectNodeContents(node);
      var rr = rg.getBoundingClientRect();
      if (!inside(rr)) continue;
      var op = qaSeen(pe, stage);
      if (op < 0.5) continue;
      var inBoard = false;
      for (var bi = 0; bi < board.length; bi++) if (board[bi].contains(pe)) inBoard = true;
      if (inBoard) {
        var letters = txt.replace(/[^\p{L}\p{N}]/gu, "").length;
        out.content += letters;
        // what the board shows besides a heading: a statement, an option, a card, a row, a title (a heading alone is
        // an empty board)
        if (!pe.closest(".sl-head, .sl-dots")) out.body += letters;
        // the room its words take on the stage (a big title fills a board, a heading alone does not)
        Array.prototype.forEach.call(rg.getClientRects(), function (q) { out.ink += q.width * q.height / (k * k); });
      }
      // its size on the 1080p frame: the font size times every scale above it (transforms, zoom)
      var cs = root.getComputedStyle(pe), fs = parseFloat(cs.fontSize) || 0, sc = pe.offsetWidth > 0 ? pe.getBoundingClientRect().width / pe.offsetWidth : k;
      var px = fs * sc;
      if (px > 0 && (!out.minpx || px < out.minpx)) out.minpx = Math.round(px * 10) / 10;
      if (px > 0 && px < QA_MIN && !seenSmall[txt.slice(0, 24)]) {
        seenSmall[txt.slice(0, 24)] = 1;
        out.small.push({ px: Math.round(px * 10) / 10, text: txt.slice(0, 24) });
      }
    }
    // the cards shown (an option, a statement, a row: content however short its words)
    Array.prototype.forEach.call(stage.querySelectorAll(".fs-board .sl-card"), function (e) {
      if (String(e.textContent || "").replace(/\s+/g, "") && inside(e.getBoundingClientRect()) && qaSeen(e, stage) >= 0.5) out.cards++;
    });
    // the pictures and the dashed frames
    Array.prototype.forEach.call(stage.querySelectorAll(".fs-board img, .fs-band img, .fs-board svg image"), function (im) {
      var r = im.getBoundingClientRect();
      if (inside(r) && r.width * r.height > 0.01 * sr.width * sr.height && qaSeen(im, stage) >= 0.5) out.pics++;
    });
    Array.prototype.forEach.call(stage.querySelectorAll(".fs-board *, .fs-band *, .fs-over *, .fs-quiz *"), function (e) {
      var cs = root.getComputedStyle(e);
      if ([cs.borderTopStyle, cs.borderRightStyle, cs.borderBottomStyle, cs.borderLeftStyle].filter(function (v) { return v === "dashed"; }).length < 3) return;
      var r = e.getBoundingClientRect();
      if (!inside(r) || r.width < 120 * k || r.height < 80 * k || qaSeen(e, stage) < 0.2) return;
      var words = String(e.textContent || "").replace(/\s+/g, "").length, pics = e.querySelectorAll("img, svg").length;
      if (!words && !pics) out.dashed.push({ w: Math.round(r.width / k), h: Math.round(r.height / k) });
    });
    // the answers shown (a component marks them data-ans; a right / wrong card), by the part that shows them
    Array.prototype.forEach.call(stage.querySelectorAll(".fs-board [data-ans], .fs-board .sl-ok, .fs-board .sl-bad"), function (e) {
      if (!inside(e.getBoundingClientRect()) || qaSeen(e, stage) < 0.3) return;
      var pp = e.closest("[data-part]"), key = pp ? pp.getAttribute("data-part") : "?";
      out.ans[key] = (out.ans[key] || 0) + 1;
    });
    out.ink = Math.round(out.ink / 92.16) / 100; // a share of the stage (1280 × 720 = 100 %)
    // the sizes by role on the 1080p frame (the smallest of each role shown), how many of each, the longest rule
    out.roles = {}; out.count = {}; out.rlen = 0;
    Object.keys(QA_ROLES).forEach(function (role) {
      Array.prototype.forEach.call(stage.querySelectorAll(QA_ROLES[role]), function (e) {
        var r = e.getBoundingClientRect(), txt = String(e.textContent || "").replace(/\s+/g, "");
        if (!txt || !inside(r) || qaSeen(e, stage) < 0.5) return;
        var cs = root.getComputedStyle(e), fs = parseFloat(cs.fontSize) || 0, sc = e.offsetWidth > 0 ? r.width / e.offsetWidth : k;
        var px = Math.round(fs * sc * 10) / 10;
        if (!(px > 0)) return;
        out.count[role] = (out.count[role] || 0) + 1;
        if (out.roles[role] === undefined || px < out.roles[role]) out.roles[role] = px;
        if (role === "rule") out.rlen = Math.max(out.rlen, txt.length);
      });
    });
    // the main content's box: what the board shows (its cards, pictures, illustrations, an effect's own drawing and
    // every word), as a share of the board's area (SLK.film.AREA: 100 % = the whole area)
    var A = SLK.film.AREA || { x: 56, y: 78, w: 1168, h: 496 };
    var ar = { l: sr.left + A.x * k, t: sr.top + A.y * k, r: sr.left + (A.x + A.w) * k, b: sr.top + (A.y + A.h) * k }, bb = null;
    // the column the scene gave a big host or a question's ring is not the content's to fill: 100 % = the area the
    // content was given on this beat (the board's own .fs-area), never more than the whole area
    var fa = stage.querySelector(".fs-board .fs-area"), fr = fa ? fa.getBoundingClientRect() : null;
    if (fr && fr.width > 200 * k && fr.height > 200 * k) ar = { l: Math.max(ar.l, fr.left), t: Math.max(ar.t, fr.top), r: Math.min(ar.r, fr.right), b: Math.min(ar.b, fr.bottom) };
    var grow = function (r) {
      var l = Math.max(ar.l, r.left), t = Math.max(ar.t, r.top), rr = Math.min(ar.r, r.right), b = Math.min(ar.b, r.bottom);
      if (rr - l < 2 || b - t < 2) return;
      bb = bb ? { l: Math.min(bb.l, l), t: Math.min(bb.t, t), r: Math.max(bb.r, rr), b: Math.max(bb.b, b) } : { l: l, t: t, r: rr, b: b };
    };
    Array.prototype.forEach.call(stage.querySelectorAll(".fs-board, .fs-band, .fs-over"), function (layer) {
      Array.prototype.forEach.call(layer.querySelectorAll(QA_BODY + ", .fs-over > *, .fs-band > *"), function (e) {
        if (e.closest(".fl-bleed-ctx, .fl-zoom-page") || qaSeen(e, stage) < 0.5) return;
        if (!String(e.textContent || "").replace(/\s+/g, "") && !e.querySelector("img, svg") && !/^(IMG|svg|SPAN)$/i.test(e.tagName)) return;
        grow(e.getBoundingClientRect());
      });
      var w2 = doc.createTreeWalker(layer, 4, null), nd;
      while ((nd = w2.nextNode())) {
        var pe2 = nd.parentElement;
        if (!String(nd.nodeValue || "").replace(/\s+/g, "") || !pe2 || pe2.closest(".sl-dots, style, script") || qaSeen(pe2, stage) < 0.5) continue;
        var rg2 = doc.createRange();
        rg2.selectNodeContents(nd);
        grow(rg2.getBoundingClientRect());
      }
    });
    out.cover = bb ? Math.round(1000 * (bb.r - bb.l) * (bb.b - bb.t) / ((ar.r - ar.l) * (ar.b - ar.t))) / 10 : 0;
    // a book picture drawn past its own pixels (the sharp ones: never the blurred page behind a picture)
    out.up = 0;
    Array.prototype.forEach.call(stage.querySelectorAll(".fs-board .slk-pic img, .fs-board img.slk-pic"), function (im) {
      if (!im.naturalWidth || im.closest(".fl-bleed-ctx, .fl-zoom-page") || qaSeen(im, stage) < 0.5) return;
      var r = im.getBoundingClientRect();
      if (inside(r)) out.up = Math.max(out.up, Math.round(100 * r.width / im.naturalWidth) / 100);
    });
    return out;
  }
  // the caption band: its size on the 1080p frame and its contrast (WCAG ratio of its words on its background)
  function qaCaption(cap, stage) {
    // the caption is the pill on the stage (contract §8.23): its words' size on the 1080p frame, their contrast on the pill
    var pill = stage ? stage.querySelector(".fs-cap .fs-cap-tx") : null, k = 1;
    if (pill) { cap = pill; k = pill.offsetWidth > 0 ? pill.getBoundingClientRect().width / pill.offsetWidth : 1; }
    var cs = root.getComputedStyle(cap), rgb = function (v) { var m = /rgba?\(([^)]+)\)/.exec(v || ""); return m ? m[1].split(",").map(function (x) { return parseFloat(x); }) : null; };
    var lum = function (c) {
      var f = function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
      return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
    };
    var fg = rgb(cs.color), bg = null;
    for (var x = cap; x && !bg; x = x.parentElement) {
      var c = rgb(root.getComputedStyle(x).backgroundColor);
      if (c && (c.length < 4 || c[3] > 0.9)) bg = c;
    }
    var ratio = fg && bg ? (Math.max(lum(fg), lum(bg)) + 0.05) / (Math.min(lum(fg), lum(bg)) + 0.05) : 0;
    return { px: Math.round(parseFloat(cs.fontSize) * k * 10) / 10, contrast: Math.round(ratio * 100) / 100, font: String(cs.fontFamily || "").slice(0, 60), stage: !!pill };
  }

  // the photo of an <img> as luminance, its long side at most 900 px (a canvas; null when the page may not read it)
  function grayOf(im) {
    try {
      var W = im.naturalWidth, H = im.naturalHeight, z = Math.min(1, 900 / Math.max(W, H));
      var w = Math.max(1, Math.round(W * z)), h = Math.max(1, Math.round(H * z));
      var cv = doc.createElement("canvas");
      cv.width = w; cv.height = h;
      var g = cv.getContext("2d");
      g.drawImage(im, 0, 0, w, h);
      var d = g.getImageData(0, 0, w, h).data, out = new Uint8Array(w * h);
      for (var i = 0; i < w * h; i++) out[i] = Math.round(0.299 * d[4 * i] + 0.587 * d[4 * i + 1] + 0.114 * d[4 * i + 2]);
      return { gray: out, W: w, H: h };
    } catch (e) { return null; }
  }

  // the room the caption pill leaves the host on a beat: false (no host), true (a modest one), "big" (the title, the recap)
  function capHost(b, hostName, lesson, index) {
    var F = SLK.film, hb = hostName && F.hostBeat ? F.hostBeat(b, lesson, index) : null;
    return hb && hb.on ? (hb.role === "title" || hb.role === "recap" ? "big" : true) : false;
  }
  // a question beat keeps the whole column (the ring, the host big beside it)
  function capRoom(b, hostName, lesson, plan, index) { return plan ? "big" : capHost(b, hostName, lesson, index); }
  function contactSheet(mount, beats, P) {
    injectCss();
    var F = SLK.film, K = SLK.kit, lesson = P.lesson || {}, pics = isObj(P.pictures) ? P.pictures : {};
    var ctx = F.ctx(lesson, null, function (p) { return Object.prototype.hasOwnProperty.call(pics, p) ? pics[p] : null; });
    ctx.g = P.gender === "f" || P.gender === "m" ? P.gender : null; // the labels as the player shows them
    var artsP = isObj(P.art) ? P.art : null;
    ctx.art = function (nm) { return artsP && Object.prototype.hasOwnProperty.call(artsP, nm) ? artsP[nm] : null; };
    var look = F.look ? F.look(P.outline && P.outline.style) : "clean", title = P.title || lesson.title || "";
    var hostName = F.hostPick ? F.hostPick({ device: P.hostQuery, script: P.outline && P.outline.host, kit: SLK.config && SLK.config.filmHost, lesson: lesson }) : null;
    var grid = el("div", "fu-sheet fs-" + look + "-page");
    grid.setAttribute("dir", "ltr");
    // the words' moments as the player has them (a recorded clip's map, else the estimate): parts at rest as they play
    var clipsP = isObj(P.clips) ? P.clips : {};
    if (F.sayBeat) beats.forEach(function (b) {
      var c = clipsP[b.id] && +clipsP[b.id].dur > 0 ? clipsP[b.id] : null;
      b.say = F.sayBeat(b, { clip: c, mode: c ? "clip" : "read", base: c ? c.dur + 0.9 : F.readSeconds(b.text) });
    });
    beats.forEach(function (b, i) {
      var sp = F.split(b, lesson, 1), n = Math.max(1, sp.n);
      for (var k = 0; k < n; k++) {
        // the end of part k: just before the next part starts (the last part: t = 1)
        var t = k + 1 < n ? Math.max(0, sp.cuts[k + 1] - 0.0005) : 1;
        var cell = el("figure", "fu-cell"), box = el("div", "fu-cellbox"), stage = el("div", "slk-stage");
        box.appendChild(stage);
        cell.appendChild(box);
        var c = F.compose ? F.compose(b, lesson, ctx, t, { title: title, style: look, light: false, time: 0, index: i,
          host: hostName ? { name: hostName, first: i === 0, last: false } : null,
          cap: { chunks: F.captions(b.text), host: capHost(b, hostName, lesson, i) } }) : null;
        if (c) paint(stage, c); else stage.innerHTML = F.frame(b, lesson, ctx, t, title);
        var cap = el("figcaption", null, (i + 1) + ". " + b.id + (n > 1 ? " (" + (k + 1) + "/" + n + ")" : "") + " — " + K.digits(F.captions(b.text)[0] || "", ctx));
        cap.setAttribute("dir", "auto");
        cell.appendChild(cap);
        cell.setAttribute("data-beat", b.id);
        cell.setAttribute("data-part", String(k + 1));
        cell.setAttribute("data-at", String(Math.round(t * 10000) / 10000));
        cell.setAttribute("data-kind", sp.parts[k] ? sp.parts[k].kind : (b.recap ? "recap" : "title"));
        if (sp.parts[k] && sp.parts[k].kind === "pic" && sp.parts[k].media && Array.isArray(sp.parts[k].media.crop)) {
          cell.setAttribute("data-crop", sp.parts[k].media.crop.join(","));
        }
        grid.appendChild(cell);
      }
    });
    mount.appendChild(grid);
    // what each still shows, for slk.py film-check (read with the browser's --dump-dom): its letters, its pictures and
    // the pictures that did not load
    var report = el("pre", "fu-sheet-report");
    report.id = "fu-sheet-report";
    report.hidden = true;
    mount.appendChild(report);
    // a picture part's crop edges against the whole photo (film-check's cut_text)
    function cutOf(c, imgs) {
      var cr = c.getAttribute("data-crop");
      if (!cr || !imgs.length || !imgs[0].naturalWidth) return null;
      var g = grayOf(imgs[0]);
      return g ? edgeCut(g.gray, g.W, g.H, cr.split(",").map(Number)) : null;
    }
    setTimeout(function () {
      var rows = [];
      Array.prototype.forEach.call(grid.querySelectorAll(".fu-cell"), function (c) {
        var st = c.querySelector(".slk-stage"), imgs = st.querySelectorAll("img"), broken = 0;
        Array.prototype.forEach.call(imgs, function (im) { if (!im.complete || !im.naturalWidth) broken++; });
        rows.push({ beat: c.getAttribute("data-beat"), part: +c.getAttribute("data-part"), at: +c.getAttribute("data-at"), kind: c.getAttribute("data-kind"),
          // the brand mark's letters (the .fs-mark layer, on every frame) never make a blank part look drawn
          letters: Math.max(0, String(st.textContent || "").replace(/\s+/g, "").length -
            Array.prototype.reduce.call(st.querySelectorAll(".fs-mark"), function (n, m) { return n + String(m.textContent || "").replace(/\s+/g, "").length; }, 0)),
          pictures: imgs.length, broken: broken, cut: cutOf(c, imgs) });
      });
      report.textContent = JSON.stringify(rows);
      root.__sheetReady = true;
    }, 1200);
    root.__ready = true;
    return grid;
  }

  function pageBoot() {
    var P = root.SLK_FILM_PAGE;
    if (!isObj(P) || !doc) return;
    var mount = doc.getElementById("slk-film-root") || doc.body;
    var q = "";
    try { q = String(root.location.search || ""); } catch (e) { q = ""; }
    var m = /[?&]lang=(ar|fr|en)\b/.exec(q), lang = m ? m[1] : P.lang;
    if (P.page === "storyboard") {
      SLK.filmUi.board = storyboard(mount, { outline: P.outline, lesson: P.lesson, title: P.title }, { lang: lang });
    } else {
      var beats = SLK.film.film(P.outline, P.narration);
      // ?host=none (or an avatar's name the page carries) chooses the film's host on this page
      var hm = /[?&]host=([a-z][a-z0-9_]*)\b/.exec(q);
      if (/[?&]sheet=1\b/.test(q)) { SLK.filmUi.sheet = contactSheet(mount, beats, Object.assign({}, P, { hostQuery: hm ? hm[1] : null })); return; }
      var gm = /[?&]g=(f|m)\b/.exec(q) || (P.gender === "f" || P.gender === "m" ? [0, P.gender] : null);
      SLK.filmUi.film = player(mount, { beats: beats, lesson: P.lesson, title: P.title, clips: P.clips || {}, style: P.outline && P.outline.style, art: P.art || null,
        mode: P.outline && P.outline.mode, pictures: P.pictures || null, quiz: !(P.outline && P.outline.quiz === false), host: P.outline && P.outline.host,
        chapters: Array.isArray(P.chapters) ? P.chapters : null },
        { lang: lang, autoplay: /[?&]play=1\b/.test(q), gender: gm ? gm[1] : null, host: hm ? hm[1] : null });
    }
  }

  // ------------------------------------------------------------------ in the app (hooks of app/ui/screens.js)

  function films() {
    var v = store(FILMS);
    if (!isObj(v) || !isObj(v.lessons)) v = { v: 1, lessons: {} };
    if (!isObj(v.child)) v.child = {};
    return v;
  }
  function saveFilms(v) { return store(FILMS, v); }

  function overlay(titleText, lang, backView) {
    injectCss();
    var over = el("div", "fu-root fu-over");
    over.setAttribute("dir", lang === "ar" ? "rtl" : "ltr");
    over.setAttribute("role", "dialog");
    over.setAttribute("aria-modal", "true");
    var top = el("div", "fu-top"), h = el("strong", null, titleText);
    var close = button(T(lang, "close"), "fu-close", function () { shut(); }, "✕");
    top.appendChild(h); top.appendChild(close);
    over.appendChild(top);
    var body = el("div", "fu-body");
    over.appendChild(body);
    var api = null;
    function shut(back) {
      if (api && api.pause) try { api.pause(); } catch (e) { /* ignore */ }
      doc.removeEventListener("keydown", onKey);
      root.removeEventListener("popstate", onBack);
      if (!over.parentNode) return;
      over.parentNode.removeChild(over);
      if (back !== true && SLK.app && typeof SLK.app.go === "function") try { SLK.app.go(backView || "lessons"); } catch (e) { /* ignore */ }
    }
    function onKey(e) { if (e.key === "Escape") shut(); }
    // the phone's back button (the app goes back to Home): the film closes with it
    function onBack() { shut(true); }
    doc.addEventListener("keydown", onKey);
    root.addEventListener("popstate", onBack);
    doc.body.appendChild(over);
    close.focus();
    return { body: body, set: function (a) { api = a; }, close: shut, el: over };
  }

  function appLang() { return SLK.app && typeof SLK.app.lang === "function" ? lang2(SLK.app.lang()) : "ar"; }
  // the child's gender the parent set in the app (Settings), for the films' badges: "f" | "m" | null
  function appGender() {
    try { var g = SLK.app.store().settings.get().child.gender; return g === "f" || g === "m" ? g : null; } catch (e) { return null; }
  }
  // the films' host the parent chose on this device (Settings): "auto" | "none" | an avatar's name (not child data)
  var HOST_KEY = "slk-film-host";
  function appHost() { var v = store(HOST_KEY); return typeof v === "string" ? v : null; }
  // Settings → the films' host: Auto, each avatar (its picture), None
  function hostRow() {
    try { injectCss(); } catch (e) { /* the avatars' pictures come with the player's styles */ }
    var lang = appLang(), av = SLK.film.avatars ? SLK.film.avatars() : {}, cur = appHost() || "auto";
    var sec = el("section", "card set fu-host-set");
    sec.id = "set-film-host";
    sec.appendChild(el("h2", "sec-title", T(lang, "host_title")));
    sec.appendChild(el("p", "muted", T(lang, "host_line")));
    var seg = el("div", "seg");
    var list = [["auto", T(lang, "host_auto")]].concat(Object.keys(av).sort().map(function (n) { return [n, (av[n].label && (av[n].label[lang] || av[n].label.en)) || n]; }), [["none", T(lang, "host_none")]]);
    list.forEach(function (it) {
      var b = el("button", "seg-btn fu-host-btn");
      b.type = "button";
      b.setAttribute("data-value", it[0]);
      b.setAttribute("aria-pressed", it[0] === cur ? "true" : "false");
      if (av[it[0]]) { var pic = el("i", "fu-host-pic av-" + it[0] + "-idle-0"); pic.setAttribute("aria-hidden", "true"); b.appendChild(pic); }
      b.appendChild(el("span", null, it[1]));
      b.addEventListener("click", function () {
        store(HOST_KEY, it[0]);
        Array.prototype.forEach.call(seg.children, function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
        if (SLK.app && SLK.app.toast) SLK.app.toast(T(lang, "host_saved"));
      });
      seg.appendChild(b);
    });
    sec.appendChild(seg);
    return sec;
  }
  function appCopy(text) { return SLK.native && typeof SLK.native.copyText === "function" ? SLK.native.copyText(text) : copyText(text); }

  // a clip the app keeps for this spoken text (Settings → Voice, or a lesson file's clips): {url, dur} or null
  var assetStore = null;
  function appClip(spoken, lang) {
    if (!SLK.assets || !SLK.voice) return Promise.resolve(null);
    if (!assetStore) {
      var f = null;
      try { f = root.indexedDB || null; } catch (e) { f = null; }
      assetStore = SLK.assets.open(f ? SLK.assets.idb(f) : null);
    }
    return assetStore.ready.then(function (A) {
      var hit = A.list("clip/").filter(function (x) { return x.meta && x.meta.text === spoken && x.meta.lang === lang; })[0];
      if (!hit) return null;
      return A.get(hit.name).then(function (x) {
        if (!x || !root.URL || !root.Blob) return null;
        var w = SLK.voice.readWav(x.bytes);
        if (!w || !w.ok || !(w.duration > 0)) return null;
        return { url: root.URL.createObjectURL(new root.Blob([x.bytes], { type: "audio/wav" })), dur: w.duration };
      });
    }, function () { return null; });
  }

  function openBoard(lessonId) {
    var st = SLK.app.store(), lesson = st.lessons.get(lessonId), entry = films().lessons[lessonId], lang = appLang();
    if (!lesson || !entry || !entry.outline) return;
    var ov = overlay(T(lang, "storyboard"), lang);
    ov.set(storyboard(ov.body, { outline: entry.outline, lesson: lesson }, { lang: lang, copy: appCopy, key: null, state: entry.board,
      scenes: scenesFor(entry.outline.beats, entry), onScenes: function (yes) { keepScenes(lessonId, yes); if (yes) { ov.close(true); openBoard(lessonId); } },
      onState: function (s) { var all = films(); if (all.lessons[lessonId]) { all.lessons[lessonId].board = s; saveFilms(all); } } }));
  }

  function openFilm(lessonId, o) {
    var st = SLK.app.store(), lesson = st.lessons.get(lessonId), all = films(), entry = all.lessons[lessonId], lang = appLang();
    if (!lesson || !entry || !entry.outline || !entry.narration) return;
    if (!entry.seen) { entry.seen = true; entry.seenAt = isoNow(); saveFilms(all); }
    var ov = overlay(T(lang, "film"), lang, o && o.back);
    var beats = SLK.film.film(entry.outline, entry.narration);
    ov.set(player(ov.body, { beats: beats, lesson: lesson, title: entry.outline.title, style: entry.outline.style, mode: entry.outline.mode,
      quiz: entry.outline.quiz !== false, host: entry.outline.host },
      { lang: lang, clip: appClip, gender: appGender(), host: appHost(), scenes: scenesFor(entry.outline.beats, entry), onScenes: function (yes) { keepScenes(lessonId, yes); },
        assetUrl: SLK.app && typeof SLK.app.assetUrlFor === "function" ? SLK.app.assetUrlFor(lesson) : null }));
  }

  // the parent's answer about a film's hand-made scenes, kept on this device for exactly that scene code: a film
  // pasted or shared by another app never runs its scenes before it (contract §8.11)
  function scenesFor(beats, entry) {
    var fp = SLK.creative ? SLK.creative.fingerprint(beats) : "";
    if (!fp) return "on";
    return entry && entry.scenes === fp ? "on" : "ask";
  }
  function keepScenes(lessonId, yes) {
    var all = films(), e = all.lessons[lessonId];
    if (!e || !e.outline) return;
    var fp = SLK.creative ? SLK.creative.fingerprint(e.outline.beats) : "";
    if (yes && fp) e.scenes = fp; else delete e.scenes;
    saveFilms(all);
  }

  function problemsBox(res, lang) {
    var ov = overlay(T(lang, "storyboard"), lang), box = el("div", "fu-msg");
    var lines = [];
    res.errors.forEach(function (e) { lines.push("- " + (e.path || "(text)") + ": expected " + e.expected + "; got " + e.got + ". " + e.fix); });
    res.rejected.forEach(function (r) { r.errors.forEach(function (e) { lines.push("- " + (r.id || "#" + (r.index + 1)) + " " + e.path + ": expected " + e.expected + "; got " + e.got + ". " + e.fix); }); });
    var text = "The film text the app could not use. Please send it again, corrected, as one JSON block:\n" + lines.join("\n");
    box.appendChild(el("p", null, T(lang, "problems")));
    var out = el("p", "fu-line");
    box.appendChild(button(T(lang, "copy_fix"), "fu-primary", function () { appCopy(text).then(function (ok) { out.textContent = ok ? T(lang, "copied") : text; }); }));
    box.appendChild(out);
    ov.body.appendChild(box);
    return true;
  }

  function say(text) { if (SLK.app && typeof SLK.app.toast === "function") SLK.app.toast(text); }

  // "Paste the answer" / a file: an outline, a narration or a film file ({"kind":"film","outline","narration"})
  function take(value) {
    if (!isObj(value) || typeof value.kind !== "string" || !SLK.app || typeof SLK.app.store !== "function") return false;
    var kind = value.kind.trim().toLowerCase();
    if (kind !== "outline" && kind !== "narration" && kind !== "film") return false;
    var F = SLK.film, st = SLK.app.store(), lang = appLang(), all = films();
    if (kind === "narration") {
      var ref = typeof value.outline === "string" ? value.outline : null, id = null;
      Object.keys(all.lessons).forEach(function (k) { if (!id && F.outlineId(all.lessons[k].outline) === ref) id = k; });
      if (!id) { say(T(lang, "need_outline")); return true; }
      var rn = F.narration(value, { outline: all.lessons[id].outline });
      if (!rn.ok) return problemsBox(rn, lang);
      all.lessons[id].narration = rn.narration;
      saveFilms(all);
      say(T(lang, "film_added"));
      openFilm(id);
      return true;
    }
    var o = kind === "film" ? value.outline : value;
    // Stage 9: a whole film (not creative, or one for the child) goes through the exchange like a reply's film
    // (screens.js filmReply): it answers its request, the same paste twice adds nothing, another app's is confirmed
    if (kind === "film" && isObj(o) && isObj(value.narration) && typeof SLK.app.take === "function") {
      var who = String(value["for"] || "").trim().toLowerCase(), bs = Array.isArray(o.beats) ? o.beats : [];
      var creative = o.mode === "creative" || bs.some(function (b) { return isObj(b) && (b.effect === "custom" || b.custom !== undefined); });
      if (who === "child" || !creative) { SLK.app.take(JSON.stringify(Object.assign({ slk: 1 }, value))); return true; }
    }
    var lid = isObj(o) && typeof o.lesson === "string" ? o.lesson : null, lesson = lid ? st.lessons.get(lid) : null;
    if (!lesson) { say(T(lang, "need_lesson")); return true; }
    var ro = F.outline(o, { lesson: lesson });
    if (!ro.ok) return problemsBox(ro, lang);
    var entry = { outline: ro.outline, t: Date.now(), seen: false };
    if (kind === "film") {
      var rf = F.narration(value.narration, { outline: ro.outline });
      if (!rf.ok) return problemsBox(rf, lang);
      entry.narration = rf.narration;
      if (String(value["for"] || "").trim().toLowerCase() === "child") {
        var lim = childLimits(ro.outline);
        if (lim.length) return problemsBox({ errors: lim, rejected: [] }, lang);
        var kept = keepFilms([{ lesson: lid, "for": "child", request: typeof value.request === "string" ? value.request : null,
          skills: skillsOf(ro.outline, lesson), outline: ro.outline, narration: rf.narration }]);
        var newest = childFilms(lid)[0];
        say(T(lang, "child_added"));
        if (newest && (kept || !newest.seen)) openChildFilm(lid, newest.id);
        return true;
      }
    }
    all.lessons[lid] = entry;
    saveFilms(all);
    if (entry.narration) { say(T(lang, "film_added")); openFilm(lid); } else openBoard(lid);
    return true;
  }

  // the lesson's row under Lessons: "Film" when a film exists, else "Storyboard" while only its outline does; with
  // neither, "Ask for the lesson film" (the request the assistant answers, Stage 9), or "asked" while it is open
  function lessonButton(lesson) {
    var e = lesson && films().lessons[lesson.id];
    var lang = appLang();
    if ((!e || !e.outline) && lesson && lesson.id && SLK.app && typeof SLK.app.store === "function" && !lesson.demo &&
      !(SLK.demoLesson && SLK.demoLesson.id === lesson.id)) {
      var st = SLK.app.store();
      var open = st.requests.list().some(function (q) { return isObj(q) && q.kind === "film" && q.lesson === lesson.id; });
      if (open) return { label: "🎬 " + T(lang, "film_asked"), cls: "btn-film", disabled: true };
      return { label: "🎬 " + T(lang, "ask_lesson_film"), cls: "btn-film", onClick: function () {
        st.requests.add({ kind: "film", lesson: lesson.id, t: isoNow() });
        say(T(lang, "film_asked_toast"));
        if (SLK.app.go) SLK.app.go("lessons");
      } };
    }
    if (!e || !e.outline) return null;
    if (e.narration) return { label: "🎬 " + T(lang, "film"), cls: "btn-film", onClick: function () { openFilm(lesson.id); } };
    return { label: T(lang, "storyboard"), cls: "btn-film", onClick: function () { openBoard(lesson.id); } };
  }

  // ------------------------------------------------------------------ films made for the child (Stage 9, §8.12)

  var KEEP_CHILD = 3;
  function isoNow(ms) { var d = new Date(typeof ms === "number" ? ms : Date.now()); return d.toISOString().replace(/\.\d{3}Z$/, "Z"); }
  function hashOf(s) {
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul ? Math.imul(h, 0x01000193) >>> 0 : (h * 0x01000193) >>> 0; }
    return ("0000000" + h.toString(36)).slice(-7);
  }
  function filmId(f) { return "cf-" + hashOf(JSON.stringify([f.outline, f.narration])); }
  // the skills a film shows: its beats' items, through the lesson
  function skillsOf(outline, lesson) {
    var bySkill = Object.create(null), out = [];
    (lesson && Array.isArray(lesson.items) ? lesson.items : []).forEach(function (it) { if (isObj(it) && typeof it.id === "string") bySkill[it.id] = it.skill; });
    (outline && Array.isArray(outline.beats) ? outline.beats : []).forEach(function (b) {
      (isObj(b) && Array.isArray(b.items) ? b.items : []).forEach(function (id) {
        var s = bySkill[String(id).split("#")[0]];
        if (typeof s === "string" && out.indexOf(s) < 0) out.push(s);
      });
    });
    return out.slice(0, 3);
  }
  // a film for the child is short and plain: at most 6 beats, no creative mode, no hand-made scenes (those need the
  // parent's yes on their own path, §8.11). The lines are for the assistant (English, like every fix request).
  function childLimits(outline) {
    var out = [], beats = outline && Array.isArray(outline.beats) ? outline.beats : [];
    if (beats.length > 6) out.push({ path: "outline.beats", expected: "at most 6 beats for a child's film", got: String(beats.length), fix: "Keep 3-5 beats." });
    if (outline && outline.mode === "creative") out.push({ path: "outline.mode", expected: "no creative mode in a child's film", got: "creative", fix: "Remove \"mode\"." });
    beats.forEach(function (b, i) {
      if (isObj(b) && b.effect === "custom") out.push({ path: "outline.beats[" + i + "].effect", expected: "a named effect", got: "custom", fix: "Use a listed effect or none." });
    });
    return out;
  }

  function keepFilms(list, now) {
    if (!Array.isArray(list) || !list.length) return 0;
    var all = films(), n = 0, at = isoNow(now);
    list.forEach(function (f) {
      if (!isObj(f) || !isObj(f.outline) || !isObj(f.narration)) return;
      var lid = typeof f.lesson === "string" && f.lesson ? f.lesson : typeof f.outline.lesson === "string" ? f.outline.lesson : "";
      if (!lid) return;
      var who = String(f["for"] || "").toLowerCase();
      if (who === "child") {
        var id = filmId(f), arr = Array.isArray(all.child[lid]) ? all.child[lid].filter(isObj) : [];
        if (arr.some(function (x) { return x.id === id; })) return; // the same reply twice
        arr.unshift({ id: id, t: at, skills: (Array.isArray(f.skills) ? f.skills : []).filter(function (s) { return typeof s === "string"; }).slice(0, 6),
          outline: f.outline, narration: f.narration, seen: false, request: typeof f.request === "string" && f.request ? f.request : null });
        all.child[lid] = arr.slice(0, KEEP_CHILD);
        n++;
      } else if (who === "lesson") {
        var old = all.lessons[lid];
        if (isObj(old) && JSON.stringify([old.outline, old.narration]) === JSON.stringify([f.outline, f.narration])) return;
        all.lessons[lid] = { outline: f.outline, narration: f.narration, t: Date.parse(at), seen: false };
        n++;
      }
    });
    if (n) saveFilms(all);
    return n;
  }

  function childFilms(lessonId) {
    var c = films().child[lessonId];
    return Array.isArray(c) ? c.filter(function (f) { return isObj(f) && typeof f.id === "string" && isObj(f.outline) && isObj(f.narration); }) : [];
  }

  function openChildFilm(lessonId, id, o) {
    var st = SLK.app.store(), lesson = st.lessons.get(lessonId), all = films(), lang = appLang();
    var arr = Array.isArray(all.child[lessonId]) ? all.child[lessonId] : [];
    var f = arr.filter(function (x) { return isObj(x) && x.id === id; })[0];
    if (!lesson || !f || !isObj(f.outline) || !isObj(f.narration)) return false;
    if (!f.seen) { f.seen = true; f.seenAt = isoNow(); saveFilms(all); }
    var ov = overlay(T(lang, "child_film"), lang, o && o.back);
    var beats = SLK.film.film(f.outline, f.narration);
    // never a creative film here (refused when kept): its scenes are not run
    ov.set(player(ov.body, { beats: beats, lesson: lesson, title: f.outline.title, style: f.outline.style, quiz: f.outline.quiz !== false, host: f.outline.host },
      { lang: lang, clip: appClip, scenes: "ask", gender: appGender(), host: appHost(), assetUrl: SLK.app && typeof SLK.app.assetUrlFor === "function" ? SLK.app.assetUrlFor(lesson) : null }));
    return true;
  }

  // the lesson's row: "🎯 a film for your child" (the newest one) when one exists
  function childButton(lesson) {
    var list = lesson && lesson.id ? childFilms(lesson.id) : [];
    if (!list.length) return null;
    var id = list[0].id;
    return { label: "🎯 " + T(appLang(), "child_film"), cls: "btn-film btn-child-film", onClick: function () { openChildFilm(lesson.id, id); } };
  }

  SLK.filmUi = { edgeCut: edgeCut, qaMeasure: qaMeasure, qaCaption: qaCaption, QA_MIN: QA_MIN, storyboard: storyboard, player: player, css: css, paint: paint, still: still, words: WORDS, take: take, lessonButton: lessonButton,
    films: films, openFilm: openFilm, openBoard: openBoard, keepFilms: keepFilms, childFilms: childFilms, openChildFilm: openChildFilm,
    childButton: childButton, childLimits: childLimits, skillsOf: skillsOf, hostRow: hostRow, appHost: appHost };

  if (!doc) return;
  if (root.SLK_FILM_PAGE) {
    if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", pageBoot); else pageBoot();
  } else if (SLK.screens) {
    if (Array.isArray(SLK.screens.take)) SLK.screens.take.push(take); else SLK.screens.take = [take];
    if (Array.isArray(SLK.screens.lessonButtons)) SLK.screens.lessonButtons.push(lessonButton, childButton); else SLK.screens.lessonButtons = [lessonButton, childButton];
    if (Array.isArray(SLK.screens.settings)) SLK.screens.settings.push(hostRow); else SLK.screens.settings = [hostRow];
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
