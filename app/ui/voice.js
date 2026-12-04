/* Study Loop Kit — Settings → Voice, recorded clips in play, pictures from lesson files (plan §7.2, §15.1 F1–F3,
 * §15.2 Voice states). DOM code over the pure SLK.voice (app/core/voice.js) and SLK.assets (app/core/assets.js).
 *
 * SLK.voiceUi
 *   row(view, back) -> <section>     the one Settings row; its button draws the Voice page into `view`
 *   render(view, back)               the Voice page: three pictured steps and the Google AI Studio link (no key yet),
 *                                    the key field (paste button + field: tested at once and a sentence is spoken, F1),
 *                                    the key masked with "Forget the key", progress "n of m", the voice, "Listen and
 *                                    redo" (each clip: play and redo), space used
 *   run(opts) -> Promise<result>     the background queue (SLK.voice.makeClips): resumes at every opening, never
 *                                    makes a clip twice, stops at the daily limit with "12 of 30 ready. The rest
 *                                    continue tomorrow." (F2); sessions never wait for it
 *   test(key) -> Promise<{ok, code}> F1: the key is checked with GET /models (free), then one sentence is made and played
 *   keepFiles(lesson, assets) -> Promise   a lesson file's pictures and clips go into the device's store (F3: a clip
 *                                    that came with the lesson is never asked for again)
 *   url(lesson, path) -> picture address | null      lessonFiles(lesson, withAudio) -> Promise<{lesson, assets}>
 *   clipCount(lesson) -> n           lines of the lesson with a clip;   lessonAdded(lesson) starts the queue
 *   provider                         SLK.play.voices entry: plays the stored clips of an item, line by line
 * The key: localStorage "slk-voice-key" on this device only (not under the store's "slk." keys, so never in a
 * backup, a sync file, a paste text or a snapshot); shown masked; sent only in the x-goog-api-key header to Google;
 * never in a log, a message, a URL or a file. Other notes: "slk-voice-prefs" {voice}, "slk-voice-day" {day, k, out}
 * (models out of quota today, Pacific time with daylight saving: rejected calls count too; k = a hash of the key, so
 * a new key starts afresh), "slk-voice-failed" {day, k, keys} (lines answered without usable audio today: not asked
 * again until tomorrow), "slk-voice-check" ("1": a key pasted offline, tested when the connection is back),
 * "slk-voice-lock" (one tab makes clips). Redo makes a new take first; the old clip stays until it is replaced.
 * A lesson file's clip is kept only when it is a WAV with sound, for a line of that lesson (SLK.voice.clipsOf).
 * One key for both: served by the kit's own server on this computer (http://127.0.0.1 or localhost, SLK.app.state.api),
 * a key that tests OK is also POSTed to <api>voice-key, which writes it into KIT/.env for the films
 * (tools/slk_cmd_serve.py); api.json says only whether the kit holds one ("film_key"), and the page then shows one
 * line. From file://, the public site or another computer nothing is sent. Opened at #voice, the app shows this page.
 *   filmKeyOk(k)   the strict key form (twin of tools/slk_voicekey.py)    kitApi() -> base | null
 *   shareKey(k) -> Promise<bool>     syncFilms() -> Promise<bool> (a key kept earlier, sent once when the kit has none)
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  var KEY = "slk-voice-key", PREFS = "slk-voice-prefs", DAYK = "slk-voice-day", LOCK = "slk-voice-lock";
  var FAILK = "slk-voice-failed", CHECK = "slk-voice-check";
  var MEN = { Charon: true, Iapetus: true, Puck: true, Fenrir: true, Orus: true, Enceladus: true, Algenib: true };
  var STUDIO = "https://aistudio.google.com/apikey";
  var PICS = /\.(png|jpe?g|gif|webp)$/i;
  var TYPES = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", wav: "audio/wav" };

  var STR = {
    ar: {
      title: "صَوْتُ القِراءَة",
      row_none: "صَوْتٌ مُسَجَّلٌ يَقْرَأُ الأَسْئِلَةَ بِوُضوح. يَكْفي مِفْتاحٌ مَجّانِيٌّ مِنْ Google.",
      row_on: "المِفْتاحُ مَحْفوظٌ عَلى هذا الجِهاز. التَّسْجيلاتُ الجاهِزَة: {n} مِنْ {m}.",
      open: "فَتْحُ صَفْحَةِ الصَّوْت",
      intro: "بِلا مِفْتاحٍ يَقْرَأُ صَوْتُ الجِهاز، أَوْ يَقْرَأُ أَحَدُ الكِبار. مَعَ المِفْتاحِ تُسَجَّلُ الأَسْئِلَةُ بِصَوْتٍ واضِحٍ مَرَّةً واحِدَة، وَتَبْقى عَلى الجِهاز.",
      steps: "ثَلاثُ خُطُواتٍ لِلْحُصولِ عَلى المِفْتاح",
      step1: "اِفْتَحوا صَفْحَةَ Google AI Studio وَادْخُلوا بِحِسابِ Google.",
      step2: "اِضْغَطوا «Create API key» (إِنْشاءُ مِفْتاح).",
      step3: "اِنْسَخوا المِفْتاحَ، ثُمَّ عودوا وَأَلْصِقوهُ هُنا.",
      link: "فَتْحُ Google AI Studio",
      key_label: "المِفْتاح",
      paste_btn: "لَصْقُ المِفْتاح",
      test_btn: "تَجْرِبَة",
      key_saved: "المِفْتاحُ مَحْفوظٌ عَلى هذا الجِهازِ فَقَط:",
      forget: "نِسْيانُ المِفْتاح",
      forgotten: "نُسِيَ المِفْتاح. التَّسْجيلاتُ الجاهِزَةُ باقِيَة.",
      testing: "تَجْرِبَةُ المِفْتاح…",
      test_ok: "المِفْتاحُ يَعْمَل ✓",
      sentence: "مَرْحَبًا! سَأَقْرَأُ الأَسْئِلَةَ بِهذا الصَّوْت.",
      not_key: "هذا لا يُشْبِهُ مِفْتاحًا. اِنْسَخوهُ كامِلًا مِنْ Google AI Studio.",
      err_key: "رُفِضَ هذا المِفْتاح. تَأَكَّدوا أَنَّهُ نُسِخَ كامِلًا.",
      err_daily: "اِنْتَهى الحَدُّ المَجّانِيُّ لِهذا اليَوْم. يُكْمَلُ الباقي غَدًا.",
      err_offline: "لا اتِّصالَ بِالإِنْتَرْنِت. يُكْمَلُ التَّسْجيلُ عِنْدَ عَوْدَتِه.",
      err_offline_saved: "لا اتِّصالَ بِالإِنْتَرْنِت. حُفِظَ المِفْتاحُ، وَيُجَرَّبُ وَحْدَهُ عِنْدَ عَوْدَةِ الاتِّصال.",
      err_key_saved: "رُفِضَ المِفْتاحُ المَحْفوظ. أَلْصِقوهُ مِنْ جَديد.",
      err_region: "خِدْمَةُ الصَّوْتِ لا تَقْبَلُ هذا المِفْتاحَ مِنْ هذا البَلَد. يَقْرَأُ صَوْتُ الجِهازِ إِلى ذلِكَ الحين.",
      err_file: "هذِهِ النُّسْخَةُ مَفْتوحَةٌ مِنْ مِلَفٍّ عَلى الجِهاز، وَالمُتَصَفِّحُ لا يَتْرُكُها تَصِلُ إِلى خِدْمَةِ الصَّوْت. اِفْتَحوا التَّطْبيقَ مِنْ عُنْوانِهِ عَلى الإِنْتَرْنِت (اُطْلُبوهُ مِمَّنْ أَعْطاكُمُ التَّطْبيق)، ثُمَّ أَلْصِقوا المِفْتاحَ هُناك.",
      err_file_url: "هذِهِ النُّسْخَةُ مَفْتوحَةٌ مِنْ مِلَفٍّ عَلى الجِهاز، وَالمُتَصَفِّحُ لا يَتْرُكُها تَصِلُ إِلى خِدْمَةِ الصَّوْت. اِفْتَحوا التَّطْبيقَ مِنْ عُنْوانِهِ عَلى الإِنْتَرْنِت، ثُمَّ أَلْصِقوا المِفْتاحَ هُناك.",
      open_web: "فَتْحُ التَّطْبيقِ مِنْ عُنْوانِه",
      step_1: "1 مِنْ 2: التَّحَقُّقُ مِنَ المِفْتاح…",
      step_2: "2 مِنْ 2: تَسْجيلُ جُمْلَةٍ لِلتَّجْرِبَة. قَدْ يَأْخُذُ ذلِكَ نِصْفَ دَقيقَة… ({s} ث)",
      key_len: "طولُ ما أُلْصِق: {n} (المِفْتاحُ عادَةً 39، وَيَبْدَأُ بِـ AIza).",
      play_all: "▶ اِسْتِماعٌ إِلى الكُلّ",
      n_waiting: "تَنْتَظِرُ التَّسْجيل: {n}",
      redo_busy: "التَّسْجيلُ جارٍ الآن. أَعيدوا المُحاوَلَةَ بَعْدَ قَليل.",
      redo_kept: "لَمْ يُسَجَّلْ تَسْجيلٌ جَديد، وَبَقِيَ القَديم.",
      voice_f: "صَوْتُ امْرَأَة",
      voice_m: "صَوْتُ رَجُل",
      err_busy: "خِدْمَةُ الصَّوْتِ مَشْغولَةٌ الآن. نُحاوِلُ لاحِقًا.",
      err_quota: "لا مَكانَ في الجِهازِ لِتَسْجيلاتٍ أُخْرى. اِحْذِفوا بَعْضَها مِنْ «اِسْتِماعٌ وَإِعادَة».",
      err_other: "تَعَذَّرَ التَّسْجيل. نُحاوِلُ لاحِقًا.",
      progress: "{n} مِنْ {m} جاهِزَة.",
      tomorrow: "{n} مِنْ {m} جاهِزَة. يُكْمَلُ الباقي غَدًا.",
      working: "التَّسْجيلُ جارٍ في الخَلْفِيَّة: {n} مِنْ {m}…",
      all_ready: "كُلُّ التَّسْجيلاتِ جاهِزَة: {m}.",
      no_lines: "لا دُروسَ بَعْد. أَضيفوا دَرْسًا وَتُسَجَّلُ أَسْئِلَتُهُ هُنا.",
      make_now: "التَّسْجيلُ الآن",
      stop: "إيقاف",
      voice_label: "الصَّوْت",
      listen_title: "اِسْتِماعٌ وَإِعادَة",
      listen_line: "اِسْتَمِعوا إِلى كُلِّ تَسْجيل. إِنْ كانَتْ فيهِ كَلِمَةٌ مَقْطوعَةٌ أَوْ خاطِئَة، اِضْغَطوا «إِعادَة».",
      play: "اِسْتِماع",
      redo: "إِعادَة",
      waiting: "يَنْتَظِرُ دَوْرَه",
      space: "التَّسْجيلاتُ وَالصُّوَرُ تَشْغَلُ {s} عَلى هذا الجِهاز.",
      memory_only: "هذا المُتَصَفِّحُ لا يَحْفَظُ التَّسْجيلاتِ بَعْدَ إِغْلاقِ الصَّفْحَة.",
      remove_all: "حَذْفُ كُلِّ التَّسْجيلات",
      removed: "حُذِفَت التَّسْجيلات.",
      privacy: "يُرْسَلُ إِلى Google نَصُّ الأَسْئِلَةِ فَقَط، وَلا شَيْءَ عَنِ الطِّفْل. لا يَدْخُلُ المِفْتاحُ أَبَدًا في نُسْخَةٍ أَوْ مِلَفٍّ أَوْ رِسالَة.",
      privacy_kit: "يُرْسَلُ إِلى Google نَصُّ الأَسْئِلَةِ فَقَط، وَلا شَيْءَ عَنِ الطِّفْل. يَبْقى المِفْتاحُ عَلى هذا الحاسوبِ (لِلْأَفْلامِ أَيْضًا)، وَلا يَدْخُلُ أَبَدًا في نُسْخَةٍ أَوْ رِسالَة.",
      back: "رُجوع",
      share_audio: "حِفْظُ مِلَفِّ الدَّرْسِ مَعَ الصَّوْت",
      share_audio_line: "مِلَفٌّ أَكْبَر: تَسْمَعُ أَيُّ عائِلَةٍ هذِهِ التَّسْجيلاتِ بِلا مِفْتاح.",
      films_on: "وَالأَفْلامُ الَّتي تُصْنَعُ عَلى هذا الحاسوبِ تَسْتَعْمِلُ هذا المِفْتاحَ أَيْضًا.",
      films_only: "لِأَفْلامِ هذا الحاسوبِ مِفْتاحُ صَوْتٍ مِنْ قَبْل. أَلْصِقوهُ هُنا أَيْضًا لِتُقْرَأَ الأَسْئِلَة."
    },
    fr: {
      title: "Voix de lecture",
      row_none: "Une voix enregistrée lit les questions clairement. Il suffit d’une clé gratuite de Google.",
      row_on: "La clé est gardée sur cet appareil. Enregistrements prêts : {n} sur {m}.",
      open: "Ouvrir la page Voix",
      intro: "Sans clé, la voix de l’appareil lit, ou un adulte lit. Avec une clé, les questions sont enregistrées une fois avec une voix claire et restent sur l’appareil.",
      steps: "Trois étapes pour obtenir la clé",
      step1: "Ouvrez Google AI Studio et connectez-vous avec un compte Google.",
      step2: "Touchez « Create API key » (créer une clé).",
      step3: "Copiez la clé, revenez ici et collez-la.",
      link: "Ouvrir Google AI Studio",
      key_label: "Clé",
      paste_btn: "Coller la clé",
      test_btn: "Essayer",
      key_saved: "La clé est gardée sur cet appareil seulement :",
      forget: "Oublier la clé",
      forgotten: "La clé est oubliée. Les enregistrements prêts restent.",
      testing: "Essai de la clé…",
      test_ok: "La clé fonctionne ✓",
      sentence: "Bonjour ! Je lirai les questions avec cette voix.",
      not_key: "Ceci ne ressemble pas à une clé. Copiez-la en entier depuis Google AI Studio.",
      err_key: "Cette clé est refusée. Vérifiez qu’elle a été copiée en entier.",
      err_daily: "La limite gratuite du jour est atteinte. La suite continue demain.",
      err_offline: "Pas de connexion. L’enregistrement reprend quand Internet revient.",
      err_offline_saved: "Pas de connexion. La clé est gardée et sera essayée toute seule quand Internet reviendra.",
      err_key_saved: "La clé gardée a été refusée. Collez-la à nouveau.",
      err_region: "Le service de voix refuse cette clé depuis ce pays. La voix de l’appareil lit en attendant.",
      err_file: "Cette copie est ouverte depuis un fichier et le navigateur l’empêche de joindre le service de voix. Ouvrez l’appli depuis son adresse internet (demandez-la à la personne qui vous a donné l’appli), puis collez-y la clé.",
      err_file_url: "Cette copie est ouverte depuis un fichier et le navigateur l’empêche de joindre le service de voix. Ouvrez l’appli depuis son adresse internet, puis collez-y la clé.",
      open_web: "Ouvrir l’appli en ligne",
      step_1: "1 sur 2 : vérification de la clé…",
      step_2: "2 sur 2 : enregistrement d’une phrase d’essai. Cela peut prendre une demi-minute… ({s} s)",
      key_len: "Longueur collée : {n} (une clé fait d’habitude 39 caractères et commence par AIza).",
      play_all: "▶ Tout écouter",
      n_waiting: "En attente d’enregistrement : {n}",
      redo_busy: "Un enregistrement est en cours. Réessayez dans un moment.",
      redo_kept: "Pas de nouvel enregistrement ; l’ancien est gardé.",
      voice_f: "voix de femme",
      voice_m: "voix d’homme",
      err_busy: "Le service de voix est occupé. Nouvel essai plus tard.",
      err_quota: "Plus de place sur l’appareil pour d’autres enregistrements. Supprimez-en dans « Écouter et refaire ».",
      err_other: "L’enregistrement n’a pas pu se faire. Nouvel essai plus tard.",
      progress: "{n} sur {m} prêts.",
      tomorrow: "{n} sur {m} prêts. La suite continue demain.",
      working: "Enregistrement en arrière-plan : {n} sur {m}…",
      all_ready: "Tous les enregistrements sont prêts : {m}.",
      no_lines: "Pas encore de leçon. Ajoutez-en une et ses questions seront enregistrées ici.",
      make_now: "Enregistrer maintenant",
      stop: "Arrêter",
      voice_label: "Voix",
      listen_title: "Écouter et refaire",
      listen_line: "Écoutez chaque enregistrement. Si un mot est coupé ou faux, touchez « Refaire ».",
      play: "Écouter",
      redo: "Refaire",
      waiting: "en attente",
      space: "Les enregistrements et les images occupent {s} sur cet appareil.",
      memory_only: "Ce navigateur ne garde pas les enregistrements après la fermeture de la page.",
      remove_all: "Supprimer tous les enregistrements",
      removed: "Enregistrements supprimés.",
      privacy: "Seul le texte des questions est envoyé à Google, rien sur l’enfant. La clé n’entre jamais dans une copie, un fichier ou un message.",
      privacy_kit: "Seul le texte des questions est envoyé à Google, rien sur l’enfant. La clé reste sur cet ordinateur (pour les films aussi), jamais dans une copie ou un message.",
      back: "Retour",
      share_audio: "Enregistrer le fichier de la leçon avec la voix",
      share_audio_line: "Un fichier plus lourd : toute famille entend ces enregistrements sans clé.",
      films_on: "Les films faits sur cet ordinateur utilisent aussi cette clé.",
      films_only: "Les films de cet ordinateur ont déjà une clé de voix. Collez-la aussi ici pour les questions."
    },
    en: {
      title: "Read-aloud voice",
      row_none: "A recorded voice reads the questions clearly. A free key from Google is all it takes.",
      row_on: "The key is kept on this device. Recordings ready: {n} of {m}.",
      open: "Open the Voice page",
      intro: "Without a key, the device voice reads, or a grown-up reads. With a key, the questions are recorded once in a clear voice and stay on this device.",
      steps: "Three steps to get the key",
      step1: "Open Google AI Studio and sign in with a Google account.",
      step2: "Tap “Create API key”.",
      step3: "Copy the key, come back here and paste it.",
      link: "Open Google AI Studio",
      key_label: "Key",
      paste_btn: "Paste the key",
      test_btn: "Test",
      key_saved: "The key is kept on this device only:",
      forget: "Forget the key",
      forgotten: "The key is forgotten. The recordings already made stay.",
      testing: "Testing the key…",
      test_ok: "The key works ✓",
      sentence: "Hello! I will read the questions in this voice.",
      not_key: "This does not look like a key. Copy it whole from Google AI Studio.",
      err_key: "This key was refused. Check that it was copied whole.",
      err_daily: "Today's free limit is reached. The rest continue tomorrow.",
      err_offline: "No connection. Recording continues when the internet is back.",
      err_offline_saved: "No connection. The key is kept and will be tested by itself when the internet is back.",
      err_key_saved: "The saved key was refused. Paste it again.",
      err_region: "The voice service does not accept this key from this country. The device voice reads meanwhile.",
      err_file: "This copy is opened from a file and the browser stops it from reaching the voice service. Open the app from its web address (ask the person who gave you the app), then paste the key there.",
      err_file_url: "This copy is opened from a file and the browser stops it from reaching the voice service. Open the app from its web address, then paste the key there.",
      open_web: "Open the app online",
      step_1: "1 of 2: checking the key…",
      step_2: "2 of 2: recording a test sentence. This can take half a minute… ({s} s)",
      key_len: "Length pasted: {n} (a key is usually 39 characters and starts with AIza).",
      play_all: "▶ Listen to all",
      n_waiting: "Waiting to be recorded: {n}",
      redo_busy: "Recording is running. Try again in a moment.",
      redo_kept: "No new recording was made; the old one is kept.",
      voice_f: "woman’s voice",
      voice_m: "man’s voice",
      err_busy: "The voice service is busy. Trying again later.",
      err_quota: "The device has no room for more recordings. Remove some under “Listen and redo”.",
      err_other: "The recording could not be made. Trying again later.",
      progress: "{n} of {m} ready.",
      tomorrow: "{n} of {m} ready. The rest continue tomorrow.",
      working: "Recording in the background: {n} of {m}…",
      all_ready: "All recordings are ready: {m}.",
      no_lines: "No lessons yet. Add one and its questions are recorded here.",
      make_now: "Record now",
      stop: "Stop",
      voice_label: "Voice",
      listen_title: "Listen and redo",
      listen_line: "Listen to each recording. If a word is cut or wrong, tap “Redo”.",
      play: "Listen",
      redo: "Redo",
      waiting: "waiting",
      space: "Recordings and pictures take {s} on this device.",
      memory_only: "This browser does not keep recordings after the page closes.",
      remove_all: "Remove all recordings",
      removed: "Recordings removed.",
      privacy: "Only the text of the questions is sent to Google, nothing about the child. The key never goes into a backup, a file or a message.",
      privacy_kit: "Only the text of the questions is sent to Google, nothing about the child. The key stays on this computer (for the films too), never in a backup or a message.",
      back: "Back",
      share_audio: "Save the lesson file with the voice",
      share_audio_line: "A larger file: any family hears these recordings without a key.",
      films_on: "The films made on this computer use this key too.",
      films_only: "The films on this computer already have a voice key. Paste it here too for the questions."
    }
  };

  var S = { store: null, clips: Object.create(null), urls: Object.create(null), running: false, stopFlag: false,
    last: null, msg: null, view: null, back: null, audio: null, token: 0, tab: Math.random().toString(36).slice(2),
    filmKey: null };

  // ------------------------------------------------------------------ small helpers

  function lsGet(k) { try { return root.localStorage ? root.localStorage.getItem(k) : null; } catch (e) { return null; } }
  function lsSet(k, v) { try { if (root.localStorage) { if (v === null) root.localStorage.removeItem(k); else root.localStorage.setItem(k, v); } } catch (e) { /* not kept */ } }
  function lsJson(k) { try { var v = JSON.parse(lsGet(k) || "null"); return v && typeof v === "object" ? v : {}; } catch (e) { return {}; } }

  function getKey() { var k = lsGet(KEY); return k && /^[A-Za-z0-9_\-]{20,}$/.test(k) ? k : null; }
  function mask(k) { return "••••••••" + (k ? k.slice(-4) : ""); }
  function cleanKey(s) { return String(s || "").replace(/[\s"'`]/g, ""); }
  function looksLikeKey(s) { return /^[A-Za-z0-9_\-]{30,60}$/.test(s); }

  // ------------------------------------------------------------------ one key for both: the films' KIT/.env

  // the strict form of a Google API key, the twin of tools/slk_voicekey.py key_ok: only such a key goes to the kit
  function filmKeyOk(k) { return typeof k === "string" && /^AIza[0-9A-Za-z_\-]{35}$/.test(k); }

  // the kit's own server (`slk.py serve` / `app` on this computer): its API base, else null (file://, the public
  // site, static hosting, the phone over Wi-Fi: the key then stays on this device only)
  function kitApi() {
    var loc = root.location, A = SLK.app && SLK.app.state;
    if (!loc || loc.protocol !== "http:" || !/^(127\.0\.0\.1|localhost)$/.test(loc.hostname || "")) return null;
    return A && typeof A.api === "string" && /^\/[a-z0-9\/_-]*\/$/.test(A.api) ? A.api : null;
  }

  function readJson(r) { return r && typeof r.text === "function" ? r.text().then(function (x) { try { return JSON.parse(x); } catch (e) { return null; } }) : Promise.resolve(null); }

  // does the kit already hold a films' key? (api.json says only true / false)
  function filmKeyState() {
    if (!kitApi() || typeof root.fetch !== "function") return Promise.resolve(null);
    return root.fetch("api.json", { headers: { "Accept": "application/json" }, cache: "no-store" }).then(readJson, function () { return null; })
      .then(function (j) { if (j && j.app === "slk" && typeof j.film_key === "boolean") S.filmKey = j.film_key; return S.filmKey; });
  }

  // a key that tested OK also goes to the kit, which writes it into KIT/.env for the films (POST /api/voice-key);
  // the answer is only {ok}. Never anywhere else.
  function shareKey(key) {
    var api = kitApi();
    if (!api || !filmKeyOk(key) || typeof root.fetch !== "function") return Promise.resolve(false);
    return root.fetch(api + "voice-key", {
      method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
      body: JSON.stringify({ key: key })
    }).then(function (r) {
      return readJson(r).then(function (j) { return r.status === 200 && !!(j && j.ok === true); });
    }, function () { return false; }).then(function (ok) {
      if (ok) { S.filmKey = true; paintFilms(); }
      return ok;
    });
  }

  function paintFilms() {
    var p = S.view && S.view.querySelector ? S.view.querySelector("#voice-films") : null;
    if (!p) return;
    var txt = S.filmKey && kitApi() ? (getKey() ? t("films_on") : t("films_only")) : "";
    p.textContent = txt;
    p.hidden = !txt;
  }

  function lang() { try { return SLK.app && SLK.app.lang ? SLK.app.lang() : "ar"; } catch (e) { return "ar"; } }
  function t(k, vars) {
    var L = STR[lang()] || STR.ar, s = L[k] !== undefined ? L[k] : STR.en[k] || k;
    Object.keys(vars || {}).forEach(function (v) { s = s.split("{" + v + "}").join(String(vars[v])); });
    return s;
  }
  function voiceName() { var p = lsJson(PREFS); return SLK.voice.VOICES.indexOf(p.voice) >= 0 ? p.voice : SLK.voice.DEFAULT_VOICE; }
  function pacificDay(ms) { return SLK.voice.pacificDay(ms); }
  // the models out of quota today, and the lines that failed today, belong to one key: a new key starts afresh (its
  // fingerprint is a hash, never the key)
  function keyMark(k) { return k ? SLK.voice.hash16("slk-voice-key\n" + k).slice(0, 8) : ""; }
  function today(name) { var d = lsJson(name); return d.day === pacificDay(Date.now()) && d.k === keyMark(getKey()) ? d : {}; }
  function dayState() { var d = today(DAYK); return Array.isArray(d.out) ? d.out : []; }
  function setDayState(out) { lsSet(DAYK, JSON.stringify({ day: pacificDay(Date.now()), k: keyMark(getKey()), out: out })); }
  function failedToday() { var d = today(FAILK); return Array.isArray(d.keys) ? d.keys : []; }
  function addFailed(keys) {
    if (!keys || !keys.length) return;
    var all = failedToday().concat(keys).filter(function (k, i, a) { return a.indexOf(k) === i; }).slice(-2000);
    lsSet(FAILK, JSON.stringify({ day: pacificDay(Date.now()), k: keyMark(getKey()), keys: all }));
  }
  function dayOut() { return dayState().length >= SLK.voice.MODELS.length; }
  function pagesUrl() {
    var p = SLK.config && typeof SLK.config.pages === "string" ? SLK.config.pages : "";
    return /^https:\/\/[^\s"'<>]+$/.test(p) ? p.replace(/\/?$/, "/") + "app/" : "";
  }
  function mb(n) { return "\u2066" + (Math.round(n / 104857.6) / 10).toFixed(1) + " MB\u2069"; } // isolated in RTL text

  function el(tag, cls, text) {
    var n = root.document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }
  function button(text, cls, fn) {
    var b = el("button", "btn " + (cls || ""), text);
    b.type = "button";
    if (fn) b.addEventListener("click", fn);
    return b;
  }
  function num(s) { return SLK.kit && SLK.kit.digits ? SLK.kit.digits(String(s), { digits: "western" }) : String(s); }

  // ------------------------------------------------------------------ the store and its indexes

  function store() {
    if (S.store) return S.store;
    var f = null;
    try { f = root.indexedDB || null; } catch (e) { f = null; }
    S.store = SLK.assets.open(f ? SLK.assets.idb(f) : null);
    S.store.ready.then(index);
    return S.store;
  }

  function textKey(L, spoken) { return L + "\n" + spoken; }
  function addClip(key, meta) {
    if (!meta || typeof meta.text !== "string") return;
    var k = textKey(meta.lang, meta.text), list = S.clips[k] || (S.clips[k] = []);
    if (!list.some(function (c) { return c.key === key; })) list.push({ key: key, voice: meta.voice });
  }
  function dropClip(key) {
    Object.keys(S.clips).forEach(function (k) { S.clips[k] = S.clips[k].filter(function (c) { return c.key !== key; }); });
  }
  function clipFor(L, spoken) {
    var list = S.clips[textKey(L, spoken)] || [], v = voiceName();
    for (var i = 0; i < list.length; i++) if (list[i].voice === v) return list[i].key;
    return list.length ? list[0].key : null;
  }

  function picture(name) {
    var A = store(), info = A.info(name);
    if (!info || S.urls[name] || !root.URL || !root.Blob) return Promise.resolve();
    return A.get(name).then(function (x) {
      if (x && !S.urls[name]) S.urls[name] = root.URL.createObjectURL(new root.Blob([x.bytes], { type: x.type || "application/octet-stream" }));
    });
  }

  function index() {
    var A = S.store;
    A.list("clip/").forEach(function (x) { addClip(x.name.slice(5), x.meta); });
    return Promise.all(A.list("lesson/").filter(function (x) { return PICS.test(x.name); }).map(function (x) { return picture(x.name); }));
  }

  // ------------------------------------------------------------------ pictures and clips from lesson files

  function lessonId(L) { return L && typeof L.id === "string" ? L.id : SLK.kit && SLK.kit.lessonKey ? SLK.kit.lessonKey(L) : "lesson"; }

  function keepFiles(L, assets) {
    var A = store(), id = lessonId(L), clips = SLK.voice.clipsOf(L), byPath = {}, p = Promise.resolve();
    clips.forEach(function (c) { byPath[c.path] = c; });
    Object.keys(assets || {}).forEach(function (path) {
      var bytes = assets[path], ext = (/\.([a-z0-9]+)$/i.exec(path) || [])[1] || "";
      p = p.then(function () {
        var c = byPath[path];
        if (c) {
          if (A.has("clip/" + c.key)) return null; // F3: a clip that exists is kept, never asked for again
          if (!SLK.voice.playable(bytes)) return null; // not a WAV with sound in it: the device voice reads instead
          return A.put("clip/" + c.key, bytes, { type: "audio/wav", meta: { text: c.text, voice: c.voice, lang: c.lang } })
            .then(function (r) { if (r.ok) addClip(c.key, c); return r; });
        }
        if (!PICS.test(path)) return null;
        var name = "lesson/" + id + "/" + path;
        return A.put(name, bytes, { type: TYPES[ext.toLowerCase()] || "" }).then(function (r) {
          if (r.ok) { if (S.urls[name]) { try { root.URL.revokeObjectURL(S.urls[name]); } catch (e) { /* ignore */ } delete S.urls[name]; } return picture(name); }
          return r;
        });
      });
    });
    return p.then(function () { return { ok: true }; }, function () { return { ok: false }; });
  }

  function url(L, path) {
    if (!L || typeof path !== "string") return null;
    return S.urls["lesson/" + lessonId(L) + "/" + path.replace(/^\.\//, "")] || null;
  }

  function clipCount(L) {
    var n = 0, lang2 = null;
    SLK.voice.lessonLines(L).forEach(function (l) { lang2 = l.lang; if (clipFor(l.lang, l.spoken)) n++; });
    return n;
  }

  // the files that travel with a lesson: its pictures, and with withAudio its clips (with the mapping)
  function lessonFiles(L0, withAudio) {
    var A = store(), id = lessonId(L0);
    return A.ready.then(function () {
      var L = withAudio ? L0 : SLK.voice.withoutAudio(L0), assets = {}, found = [], jobs = [];
      (SLK.pack ? SLK.pack.referenced(L) : []).forEach(function (path) {
        if (!PICS.test(path)) return;
        jobs.push(A.get("lesson/" + id + "/" + path).then(function (x) { if (x) assets[path] = x.bytes; }));
      });
      if (withAudio) {
        SLK.voice.lessonLines(L0).forEach(function (l) {
          var key = clipFor(l.lang, l.spoken);
          if (!key) return;
          jobs.push(A.get("clip/" + key).then(function (x) {
            if (!x || !x.meta) return;
            assets["assets/audio/" + key + ".wav"] = x.bytes;
            found.push({ key: key, text: x.meta.text, voice: x.meta.voice, lang: x.meta.lang });
          }));
        });
      }
      return Promise.all(jobs).then(function () {
        found.sort(function (a, b) { return a.key < b.key ? -1 : 1; });
        return { lesson: withAudio && found.length ? SLK.voice.withClips(L0, found) : L, assets: assets };
      });
    });
  }

  // ------------------------------------------------------------------ the play shell's first voice

  function stopAudio() {
    S.token++;
    if (S.audio) { try { S.audio.pause(); } catch (e) { /* ignore */ } S.audio = null; }
  }

  function playBytes(bytes, token) {
    return new Promise(function (resolve) {
      if (token !== S.token || !root.Audio || !root.URL) { resolve(false); return; }
      var u = root.URL.createObjectURL(new root.Blob([bytes], { type: "audio/wav" })), a = new root.Audio(u);
      S.audio = a;
      function done(ok) { try { root.URL.revokeObjectURL(u); } catch (e) { /* ignore */ } resolve(ok); }
      a.onended = function () { done(true); };
      a.onerror = function () { done(false); };
      var p = a.play();
      if (p && p.then) p.then(null, function () { done(false); });
    });
  }

  function playKeys(keys) {
    stopAudio();
    var token = S.token, A = store(), p = Promise.resolve(true);
    keys.forEach(function (k) {
      p = p.then(function (go) {
        if (!go || token !== S.token) return false;
        return A.get("clip/" + k).then(function (x) { return x ? playBytes(x.bytes, token) : false; });
      });
    });
    return p;
  }

  function itemKeys(v, ctx) {
    if (!SLK.voice || !S.store) return null;
    var L = String(ctx && ctx.lang || "ar").slice(0, 2).toLowerCase(), keys = [];
    var lines = SLK.voice.lines(v, false);
    if (!lines.length) return null;
    for (var i = 0; i < lines.length; i++) {
      var k = clipFor(L, SLK.voice.spoken(lines[i], L));
      if (!k) return null;
      keys.push(k);
    }
    return keys;
  }

  var provider = {
    name: "clips",
    available: function (v, ctx) { return !!itemKeys(v, ctx); },
    speak: function (v, ctx) { var keys = itemKeys(v, ctx); return keys ? playKeys(keys) : Promise.resolve(false); },
    stop: stopAudio
  };

  // ------------------------------------------------------------------ the queue (F2, F3)

  function allLines() {
    var st = SLK.app && SLK.app.store ? SLK.app.store() : null, out = [];
    if (!st) return out;
    st.lessons.all().forEach(function (L) {
      SLK.voice.lessonLines(L).forEach(function (l) { out.push({ spoken: l.spoken, lang: l.lang, text: l.text, lesson: L.id, title: L.title || L.id }); });
    });
    return out;
  }

  function counts() {
    var v = voiceName(), seen = Object.create(null), n = 0, m = 0;
    allLines().forEach(function (l) {
      var k = SLK.voice.clipKey(l.spoken, v, l.lang);
      if (seen[k]) return;
      seen[k] = true;
      m++;
      if (S.store && S.store.has("clip/" + k)) n++;
    });
    return { n: n, m: m };
  }

  function lockFree() {
    var l = lsJson(LOCK);
    return !l.t || l.id === S.tab || Date.now() - l.t > 30000;
  }
  function lock(on) { lsSet(LOCK, on ? JSON.stringify({ id: S.tab, t: Date.now() }) : null); }

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function message(res) {
    if (!res) return null;
    var c = counts();
    if (res.stop === "daily") return null; // the progress line says it: "12 of 30 ready. The rest continue tomorrow."
    if (res.stop === "offline") return fromFile() ? fileMessage() : t("err_offline");
    if (res.stop === "key") return t("err_key");
    if (res.stop === "region") return t("err_region");
    if (res.stop === "busy") return t("err_busy");
    if (res.stop === "quota") return t("err_quota");
    if (res.failed && res.failed.length) return t("err_other");
    return null;
  }

  function fromFile() { return !!(root.location && root.location.protocol === "file:"); }
  function fileMessage() { return pagesUrl() ? t("err_file_url") : t("err_file"); }

  // opts: {lines, force: [clip keys made again even if they exist (Redo: the old clip stays until a new one is
  // saved)], gapMs, maxRequests}. Lines that failed today (no audio, a silent take) are not asked again until tomorrow
  // (F36: each such request costs the free daily quota); a line given in opts.lines is always asked.
  function run(opts) {
    opts = opts || {};
    var key = getKey();
    if (!key || S.running || !SLK.voice || !SLK.assets) return Promise.resolve(null);
    if (!lockFree()) return Promise.resolve(null);
    var exhausted = dayState(), force = opts.force || [];
    if (exhausted.length >= SLK.voice.MODELS.length) { S.msg = null; paint(); return Promise.resolve({ stop: "daily", made: 0, requests: 0, failed: [], exhausted: exhausted }); }
    var lines = opts.lines;
    if (!lines) {
      var failed = failedToday(), v = voiceName();
      lines = allLines().filter(function (l) { return failed.indexOf(SLK.voice.clipKey(l.spoken, v, l.lang)) < 0; });
    }
    S.running = true;
    S.stopFlag = false;
    if (S.msg === t("test_ok")) S.msg = null;
    lock(true);
    var beat = setInterval(function () { lock(true); }, 10000), A = store();
    return A.ready.then(function () {
      return SLK.voice.makeClips({
        lines: lines, voice: voiceName(), key: key, exhausted: exhausted,
        have: function (k) { return force.indexOf(k) < 0 && A.has("clip/" + k); },
        save: function (k, bytes, meta) {
          return A.put("clip/" + k, bytes, { type: "audio/wav", meta: meta }).then(function (r) { if (r.ok) addClip(k, meta); return r; });
        },
        fetch: function (u, o) { return root.fetch(u, o); },
        sleep: sleep, gapMs: opts.gapMs, maxRequests: opts.maxRequests,
        stopped: function () { return S.stopFlag || !getKey(); },
        onProgress: function () { paint(); }
      });
    }).then(function (res) {
      S.last = res;
      if (res.exhausted.length) setDayState(res.exhausted);
      if (!opts.lines) addFailed(res.failed);
      if (res.stop === "key" && !opts.lines) { lsSet(KEY, null); lsSet(CHECK, null); S.msg = t("err_key_saved"); return res; }
      S.msg = message(res);
      return res;
    }, function () { S.msg = t("err_other"); return null; }).then(function (res) {
      clearInterval(beat);
      lock(false);
      S.running = false;
      paint();
      return res;
    });
  }

  function lessonAdded() { if (getKey()) setTimeout(function () { run(); }, 1500); }

  // ------------------------------------------------------------------ F1: test a pasted key

  // a background run in this tab stops first (it may be using an older key); at most a minute
  function idle() {
    if (!S.running) return Promise.resolve();
    S.stopFlag = true;
    var n = 0;
    return new Promise(function (resolve) {
      (function wait() { if (!S.running || ++n > 200) { S.stopFlag = false; resolve(); } else setTimeout(wait, 300); })();
    });
  }

  function online() { return !(root.navigator && root.navigator.onLine === false); }

  // F1: onStep(1) while the key is checked (free), onStep(2) while the test sentence is made (up to half a minute).
  // Offline (F3), the key is kept and tested by itself when the connection is back (checkSaved).
  function test(raw, onStep) {
    var key = cleanKey(raw);
    function step(n) { if (onStep) { try { onStep(n); } catch (e) { /* the screen's problem */ } } }
    if (!looksLikeKey(key)) return Promise.resolve({ ok: false, code: "not_key", length: key.length });
    if (typeof root.fetch !== "function") return Promise.resolve({ ok: false, code: "offline" });
    step(1);
    return root.fetch(SLK.voice.BASE + "models?pageSize=1", { headers: { "x-goog-api-key": key } }).then(function (r) {
      return r.text().then(function (body) { return { status: r.status, body: body }; });
    }, function () { return { status: 0, body: "" }; }).then(function (r) {
      if (r.status !== 200) {
        var kind = SLK.voice.errorKind(r.status, r.body);
        if (kind === "offline" && !online()) { lsSet(KEY, key); lsSet(CHECK, "1"); return { ok: true, code: "offline_saved", spoke: false }; }
        return { ok: false, code: kind, length: key.length };
      }
      if (getKey() !== key) { lsSet(DAYK, null); lsSet(FAILK, null); } // a new key: nothing of the old one's day applies
      lsSet(KEY, key);
      lsSet(CHECK, null);
      var shared = shareKey(key); // the films use it too (only when the kit's server serves this page)
      var L = lang(), sentence = SLK.voice.spoken(t("sentence"), L);
      var k = SLK.voice.clipKey(sentence, voiceName(), L);
      return store().ready.then(function () {
        if (store().has("clip/" + k)) return { stop: null };
        step(2);
        return idle().then(function () { return run({ lines: [{ spoken: sentence, lang: L }], gapMs: 2000 }); }).then(function (res) { return res || { stop: "busy" }; });
      }).then(function (res) {
        if (store().has("clip/" + k)) { playKeys([k]); setTimeout(function () { run(); }, 3000); return { ok: true, code: "ok" }; }
        return { ok: true, code: res.stop || "other", spoke: false };
      }).then(function (out) { return shared.then(function (films) { out.films = films; return out; }); });
    });
  }

  // a key kept while offline is tested when the connection is back (and at the next opening): a refused key is
  // forgotten with a plain message; a good one starts the queue
  function checkSaved() {
    var key = getKey();
    if (!key || lsGet(CHECK) !== "1" || !online() || typeof root.fetch !== "function") return Promise.resolve(null);
    return root.fetch(SLK.voice.BASE + "models?pageSize=1", { headers: { "x-goog-api-key": key } }).then(function (r) {
      return r.text().then(function (body) { return { status: r.status, body: body }; });
    }, function () { return { status: 0, body: "" }; }).then(function (r) {
      if (r.status === 200) { lsSet(CHECK, null); S.msg = t("test_ok"); paint(); shareKey(key); return run(); }
      var kind = SLK.voice.errorKind(r.status, r.body);
      if (kind === "key") { lsSet(KEY, null); lsSet(CHECK, null); S.msg = t("err_key_saved"); if (S.view) render(S.view, S.back); }
      return null;
    });
  }

  // Listen and redo: the clip is made again; the old one stays until the new one is saved (F6, F45)
  function redo(l) {
    if (!getKey()) return Promise.resolve({ ok: false, code: "key" });
    if (S.running || !lockFree()) return Promise.resolve({ ok: false, code: "busy" });
    if (dayOut()) return Promise.resolve({ ok: false, code: "daily" });
    var k = SLK.voice.clipKey(l.spoken, voiceName(), l.lang), before = store().info("clip/" + k);
    stopAudio();
    return run({ lines: [{ spoken: l.spoken, lang: l.lang }], force: [k], gapMs: 2000 }).then(function (res) {
      var now = store().info("clip/" + k);
      var made = !!(res && res.made && now && (!before || now.t !== before.t || now.hash !== before.hash));
      return { ok: made, code: made ? "ok" : res && res.stop || "other", key: clipFor(l.lang, l.spoken) };
    });
  }

  // ------------------------------------------------------------------ the page

  var CSS = ".voice-steps{display:grid;gap:12px;margin:12px 0;padding:0;list-style:none}" +
    ".voice-step{display:grid;grid-template-columns:72px 1fr;gap:12px;align-items:center}" +
    ".voice-step svg{width:72px;height:56px;color:var(--accent,#0b6e60)}" +
    ".voice-key{display:flex;gap:8px;flex-wrap:wrap;align-items:center}" +
    ".voice-key input{flex:1 1 180px;min-width:0;font:inherit;padding:10px;border:1px solid #bbb;border-radius:10px}" +
    ".voice-msg{font-weight:600;margin:8px 0}.voice-msg.bad{color:#a33}" +
    ".voice-list{list-style:none;padding:0;margin:8px 0;display:grid;gap:6px}" +
    ".voice-list li{display:flex;gap:8px;align-items:center;justify-content:space-between;border-bottom:1px solid #eee;padding:4px 0}" +
    ".voice-list .line{flex:1;min-width:0;overflow-wrap:anywhere}.voice-list .btn{min-height:44px;min-width:44px}" +
    ".voice-list .voice-redo{margin-inline-start:16px}.voice-waiting{color:var(--muted,#6b6257);font-style:italic}" +
    ".voice-masked{font-family:ui-monospace,monospace;direction:ltr;unicode-bidi:isolate}" +
    "#voice-select{font:inherit;padding:8px 12px;border:1px solid #bbb;border-radius:10px;min-width:180px;min-height:44px;margin:4px 0 8px}" +
    ".voice-steps+.btn{margin-bottom:8px}";

  function css() {
    var d = root.document;
    if (!d || d.getElementById("slk-voice-css")) return;
    var s = d.createElement("style");
    s.id = "slk-voice-css";
    s.textContent = CSS;
    (d.head || d.documentElement).appendChild(s);
  }

  // three plain drawings (no copied screenshots): a browser page, the create button, paste into the app
  function drawing(n) {
    var NS = "http://www.w3.org/2000/svg", svg = root.document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 72 56");
    svg.setAttribute("aria-hidden", "true");
    function add(tag, attrs) {
      var e = root.document.createElementNS(NS, tag);
      Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
      svg.appendChild(e);
      return e;
    }
    var line = { fill: "none", stroke: "currentColor", "stroke-width": "2.5", "stroke-linecap": "round", "stroke-linejoin": "round" };
    function L(a) { return Object.assign({}, line, a); }
    if (n === 1) {
      add("rect", L({ x: "4", y: "6", width: "64", height: "44", rx: "6" }));
      add("line", L({ x1: "4", y1: "16", x2: "68", y2: "16" }));
      add("circle", { cx: "11", cy: "11", r: "2", fill: "currentColor" });
      add("circle", { cx: "36", cy: "30", r: "6", fill: "none", stroke: "currentColor", "stroke-width": "2.5" });
      add("path", L({ d: "M24 46c2-7 7-10 12-10s10 3 12 10" }));
    } else if (n === 2) {
      add("rect", L({ x: "6", y: "16", width: "60", height: "24", rx: "12" }));
      add("circle", L({ cx: "22", cy: "28", r: "5" }));
      add("path", L({ d: "M27 28h20m-6 0v5m-6-5v4" }));
      add("path", L({ d: "M54 44l4 8 2-5 5-2z", fill: "currentColor" }));
    } else {
      add("rect", L({ x: "8", y: "8", width: "24", height: "32", rx: "4" }));
      add("rect", L({ x: "14", y: "4", width: "12", height: "8", rx: "2" }));
      add("path", L({ d: "M36 26h14m-5-5 5 5-5 5" }));
      add("rect", L({ x: "52", y: "18", width: "16", height: "16", rx: "3" }));
      add("path", L({ d: "M56 26l3 3 5-6" }));
    }
    return svg;
  }

  function paint() {
    if (!S.view || !S.view.isConnected) { S.view = null; return; }
    var p = S.view.querySelector("#voice-progress");
    if (!p) return;
    var c = counts();
    p.textContent = num(S.running ? t("working", c) : !c.m ? t("no_lines") : c.n >= c.m ? t("all_ready", c) :
      dayOut() ? t("tomorrow", c) : t("progress", c));
    var m = S.view.querySelector("#voice-msg");
    if (m) { m.textContent = S.msg || ""; m.hidden = !S.msg; m.className = "voice-msg" + (S.msg && S.msg !== t("test_ok") && S.msg !== t("forgotten") && S.msg !== t("removed") ? " bad" : ""); }
    var b = S.view.querySelector("#voice-run");
    if (b) b.textContent = S.running ? t("stop") : t("make_now");
    // the per-lesson counts of Listen and redo follow the queue
    Array.prototype.forEach.call(S.view.querySelectorAll("[data-voice-lesson]"), function (span) {
      var st = SLK.app && SLK.app.store ? SLK.app.store() : null, L = st ? st.lessons.get(span.getAttribute("data-voice-lesson")) : null;
      if (!L) return;
      var lines = SLK.voice.lessonLines(L), have = lines.filter(function (l) { return clipFor(l.lang, l.spoken); }).length;
      span.textContent = " · " + num(t("progress", { n: have, m: lines.length }));
    });
  }

  function render(v, back) {
    css();
    S.view = v;
    S.back = back || S.back;
    v.textContent = "";
    var top = el("div", "sub-top");
    top.appendChild(el("h1", "page-title", t("title")));
    var x = button("✕", "icon-btn close-btn", function () { S.view = null; if (S.back) S.back(); });
    x.className = "icon-btn close-btn";
    x.setAttribute("aria-label", t("back"));
    top.appendChild(x);
    v.appendChild(top);

    var key = getKey();
    var main = el("section", "card set");
    main.id = "voice-card";
    main.appendChild(el("p", "muted", t("intro")));
    var msg = el("p", "voice-msg", "");
    msg.id = "voice-msg";
    msg.setAttribute("role", "status");
    msg.setAttribute("aria-live", "polite");
    msg.hidden = true;

    if (!key) {
      main.appendChild(el("h2", "sec-title", t("steps")));
      var ol = el("ol", "voice-steps");
      [1, 2, 3].forEach(function (n) {
        var li = el("li", "voice-step");
        li.appendChild(drawing(n));
        var p = el("p", null, num(n) + ". " + t("step" + n));
        p.setAttribute("dir", "auto");
        li.appendChild(p);
        ol.appendChild(li);
      });
      main.appendChild(ol);
      var a = el("a", "btn btn-wide", t("link"));
      a.href = STUDIO;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.id = "voice-studio";
      main.appendChild(a);
      var row = el("div", "voice-key");
      var input = el("input");
      input.id = "voice-key-input";
      input.type = "password";
      input.autocomplete = "off";
      input.spellcheck = false;
      input.setAttribute("aria-label", t("key_label"));
      input.setAttribute("placeholder", t("key_label"));
      input.setAttribute("dir", "ltr");
      var busy = false, ticker = null;
      function lockRow(on) {
        busy = on;
        [input, paste, tb].forEach(function (x) { if (x) x.disabled = on; });
        if (!on && ticker) { clearInterval(ticker); ticker = null; }
      }
      function go(text) {
        if (busy) return;
        lockRow(true);
        msg.hidden = false;
        msg.className = "voice-msg";
        msg.textContent = t("testing");
        var t0 = Date.now();
        test(text, function (n) {
          if (n === 1) { msg.textContent = t("step_1"); return; }
          function tick() { msg.textContent = num(t("step_2", { s: Math.round((Date.now() - t0) / 1000) })); }
          tick();
          if (!ticker) ticker = setInterval(tick, 1000);
        }).then(function (r) {
          lockRow(false);
          if (!r.ok) {
            // the field keeps what was pasted (masked), so it can be checked or completed
            msg.className = "voice-msg bad";
            var why = r.code === "not_key" ? t("not_key") : r.code === "offline" && fromFile() ? fileMessage() :
              t("err_" + (["key", "daily", "offline", "busy", "region"].indexOf(r.code) >= 0 ? r.code : "other"));
            if ((r.code === "not_key" || r.code === "key") && r.length) why += " " + num(t("key_len", { n: r.length }));
            msg.textContent = why;
            fileLink.hidden = !(r.code === "offline" && fromFile() && pagesUrl());
            return;
          }
          input.value = "";
          S.msg = r.code === "ok" ? t("test_ok") : r.code === "offline_saved" ? t("err_offline_saved") :
            r.code === "daily" ? null : t("test_ok") + " " + (message({ stop: r.code }) || "");
          render(v, back);
        }, function () { lockRow(false); msg.className = "voice-msg bad"; msg.textContent = t("err_other"); });
      }
      var fileLink = el("a", "btn btn-wide", t("open_web"));
      fileLink.id = "voice-open-web";
      fileLink.hidden = true;
      if (pagesUrl()) { fileLink.href = pagesUrl() + "#settings"; fileLink.rel = "noopener"; }
      input.addEventListener("paste", function () { setTimeout(function () { if (input.value) go(input.value); }, 0); });
      input.addEventListener("keydown", function (e) { if (e.key === "Enter" && input.value) go(input.value); });
      var paste = button(t("paste_btn"), "btn-primary", function () {
        // the Android app reads its own clipboard (app/ui/native.js); a browser may refuse: the field then
        var N = SLK.native, c = root.navigator && root.navigator.clipboard;
        var p = N ? N.readText() : c && typeof c.readText === "function" ? c.readText() : null;
        if (!p) { input.focus(); return; }
        p.then(function (text) { if (text) { go(text); } else input.focus(); }, function () { input.focus(); });
      });
      paste.id = "voice-paste";
      var tb = button(t("test_btn"), "", function () { if (input.value) go(input.value); else input.focus(); });
      tb.id = "voice-test";
      row.appendChild(paste);
      row.appendChild(input);
      row.appendChild(tb);
      main.appendChild(row);
      main.appendChild(msg);
      main.appendChild(fileLink);
    } else {
      var saved = el("p", null, t("key_saved") + " ");
      saved.appendChild(el("span", "voice-masked", mask(key)));
      saved.id = "voice-saved";
      main.appendChild(saved);
      var prog = el("p", "voice-progress", "");
      prog.id = "voice-progress";
      main.appendChild(prog);
      main.appendChild(msg);
      var actions = el("div", "set-row");
      var runB = button(t("make_now"), "btn-wide btn-primary", function () {
        if (S.running) { S.stopFlag = true; return; }
        S.msg = null;
        run();
        paint();
      });
      runB.id = "voice-run";
      actions.appendChild(runB);
      var forget = button(t("forget"), "btn-wide", function () {
        S.stopFlag = true;
        lsSet(KEY, null);
        lsSet(CHECK, null);
        S.msg = t("forgotten");
        render(v, back);
      });
      forget.id = "voice-forget";
      actions.appendChild(forget);
      main.appendChild(actions);
      var vl = el("label", "sec-title", t("voice_label"));
      vl.setAttribute("for", "voice-select");
      var sel = el("select");
      sel.id = "voice-select";
      SLK.voice.VOICES.forEach(function (n) { var o = el("option", null, n + " — " + t(MEN[n] ? "voice_m" : "voice_f")); o.value = n; sel.appendChild(o); });
      sel.value = voiceName();
      sel.addEventListener("change", function () { lsSet(PREFS, JSON.stringify({ voice: sel.value })); paint(); });
      main.appendChild(vl);
      main.appendChild(sel);
    }
    var films = el("p", "hint", "");
    films.id = "voice-films";
    films.hidden = true;
    main.appendChild(films);
    main.appendChild(el("p", "hint", t(kitApi() ? "privacy_kit" : "privacy")));
    v.appendChild(main);
    if (key || S.store && S.store.list("clip/").length) v.appendChild(listenCard());
    var u = store().usage();
    var space = el("section", "card set");
    space.id = "voice-space";
    space.hidden = !u.bytes; // nothing kept yet: no "0.0 MB" card
    space.appendChild(el("p", "muted", num(t("space", { s: mb(u.bytes) }))));
    if (store().kind === "memory") space.appendChild(el("p", "hint", t("memory_only")));
    if (store().list("clip/").length) {
      space.appendChild(button(t("remove_all"), "btn-small", function () {
        stopAudio();
        store().removePrefix("clip/").then(function () { S.clips = Object.create(null); S.msg = t("removed"); render(v, back); });
      }));
    }
    v.appendChild(space);
    paint();
    paintFilms();
    // opened at #voice the app may still be finding its server: asked once that is known
    var ready = SLK.app && SLK.app.state && SLK.app.state.ready;
    Promise.resolve(kitApi() ? null : ready).then(function () {
      if (kitApi() && S.filmKey === null) return filmKeyState().then(paintFilms);
      return null;
    }, function () { return null; });
  }

  // Listen and redo: per lesson, "Listen to all" and each recorded line with play and redo; the lines still waiting
  // are one count, not a row each (a lesson has 100–200 lines)
  function listenCard() {
    var card = el("section", "card set");
    card.id = "voice-listen";
    card.appendChild(el("h2", "sec-title", t("listen_title")));
    card.appendChild(el("p", "muted", t("listen_line")));
    var said = el("p", "voice-msg", "");
    said.setAttribute("role", "status");
    said.hidden = true;
    card.appendChild(said);
    function say(text) { said.textContent = text; said.hidden = !text; }
    var st = SLK.app && SLK.app.store ? SLK.app.store() : null;
    (st ? st.lessons.all() : []).forEach(function (L) {
      var lines = SLK.voice.lessonLines(L);
      if (!lines.length) return;
      var det = el("details");
      var have = lines.filter(function (l) { return clipFor(l.lang, l.spoken); });
      var sum = el("summary"), name = el("span", null, L.title || L.id);
      name.setAttribute("dir", "auto"); // the lesson's own language; the count in the page's language
      sum.appendChild(name);
      var cnt = el("span", "muted", " · " + num(t("progress", { n: have.length, m: lines.length })));
      cnt.setAttribute("data-voice-lesson", L.id);
      sum.appendChild(cnt);
      det.appendChild(sum);
      if (have.length) {
        var all = button(t("play_all"), "btn-small voice-play-all", function () {
          playKeys(have.map(function (l) { return clipFor(l.lang, l.spoken); }).filter(Boolean));
        });
        det.appendChild(all);
      }
      var ul = el("ul", "voice-list");
      have.forEach(function (l) {
        var li = el("li"), k = clipFor(l.lang, l.spoken);
        var span = el("span", "line", l.text);
        span.setAttribute("dir", "auto");
        li.appendChild(span);
        var pb = button("▶", "btn-small", function () { playKeys([clipFor(l.lang, l.spoken) || k]); });
        pb.setAttribute("aria-label", t("play"));
        pb.className = "btn btn-small voice-play";
        li.appendChild(pb);
        var rb = button(t("redo"), "btn-small voice-redo", function () {
          rb.disabled = true;
          say("");
          redo(l).then(function (r) {
            rb.disabled = !getKey();
            if (r.ok) { if (r.key) playKeys([r.key]); return; }
            say(r.code === "busy" ? t("redo_busy") : r.code === "daily" ? t("err_daily") + " " + t("redo_kept") :
              r.code === "offline" ? t("err_offline") + " " + t("redo_kept") : t("redo_kept"));
          });
        });
        if (!getKey()) rb.disabled = true;
        li.appendChild(rb);
        ul.appendChild(li);
      });
      det.appendChild(ul);
      var waiting = lines.length - have.length;
      if (waiting) det.appendChild(el("p", "voice-waiting", num(t("n_waiting", { n: waiting }))));
      card.appendChild(det);
    });
    return card;
  }

  function row(v, back) {
    var sec = el("section", "card set");
    sec.id = "set-voice";
    sec.appendChild(el("h2", "sec-title", t("title")));
    var key = getKey(), c = key ? counts() : null;
    sec.appendChild(el("p", "muted", key ? num(t("row_on", c)) : t("row_none")));
    var b = button(t("open"), "btn-wide", function () { render(v, back); });
    b.id = "btn-set-voice";
    sec.appendChild(b);
    return sec;
  }

  // ------------------------------------------------------------------ start

  function start() {
    if (!SLK.assets || !SLK.voice) return;
    store();
    if (SLK.play && Array.isArray(SLK.play.voices) && SLK.play.voices.indexOf(provider) < 0) SLK.play.voices.unshift(provider);
    // the queue resumes at every opening, a little after the app is drawn (sessions never wait for it); a key kept
    // while offline is tested first, and again when the connection comes back
    setTimeout(function () { if (!getKey()) return; if (lsGet(CHECK) === "1") checkSaved(); else { syncFilms(); run(); } }, 4000);
    if (root.addEventListener) {
      root.addEventListener("online", function () {
        setTimeout(function () { if (!getKey()) return; if (lsGet(CHECK) === "1") checkSaved(); else run(); }, 1500);
      });
    }
  }

  // a key tested before (an earlier visit, or before the kit could keep it): sent once when the kit holds none
  function syncFilms() {
    var key = getKey();
    if (!key || lsGet(CHECK) === "1" || !kitApi()) return Promise.resolve(false);
    return filmKeyState().then(function (has) { return has === false ? shareKey(key) : false; });
  }

  SLK.voiceUi = {
    row: row, render: render, run: run, test: test, redo: redo, checkSaved: checkSaved, keepFiles: keepFiles, url: url, lessonFiles: lessonFiles,
    clipCount: clipCount, lessonAdded: lessonAdded, provider: provider, counts: counts, mask: mask, t: t,
    filmKeyOk: filmKeyOk, kitApi: kitApi, shareKey: shareKey, syncFilms: syncFilms,
    showing: function () { return !!(S.view && S.view.isConnected && S.view.querySelector && S.view.querySelector("#voice-card")); },
    stop: function () { S.stopFlag = true; stopAudio(); }, _state: S
  };
  if (root.document) start();
})(typeof globalThis !== "undefined" ? globalThis : this);
