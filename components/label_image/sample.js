/* label_image — sample(item, rng) -> variant (contract §4). Pure, deterministic for a given rng.
 * The variant has the item's fields plus:
 *   spots  [{n, text, x, y, ask}]  every label, numbered 1, 2, 3… from the top of the picture down (then by x), so
 *          the numbers read in order on the sheet; `show` of them are asked (ask: true), drawn at random, the others
 *          are printed filled in. x and y are % of the picture from its left and top edge, in every language.
 *   tiles  the asked names, shuffled (the word box on paper, the cards to place in the app).
 *   drawn  true.
 *   problem  (a sentence for a model) when the item cannot be shown: a picture that is not PNG / JPG / WebP / GIF
 *          (SVG is never taken into a lesson file), fewer than 2 labels, more than 12, a name over 60 letters, or
 *          two spots closer than 6 % (their numbers would cover each other).
 * C.text(ctx) holds the words of this component in ar / fr / en (first person for the child).
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.label_image = SLK.components.label_image || {};

  var PICTURE = /\.(png|jpe?g|webp|gif)$/i;

  function num(v) {
    var n = typeof v === "number" ? v : Number(v);
    if (!isFinite(n)) return 50;
    return Math.max(0, Math.min(100, n));
  }
  C.num = num;

  C.sample = function (item, rng) {
    var labels = item && item.labels && typeof item.labels === "object" && !Array.isArray(item.labels) ? item.labels : {};
    var spots = [];
    Object.keys(labels).forEach(function (text) {
      var p = labels[text];
      if (!Array.isArray(p) || typeof text !== "string" || !text.trim()) return;
      spots.push({ text: text, x: num(p[0]), y: num(p[1]) });
    });
    // reading order: top to bottom, then left to right (a spot within 3 % of the same height counts as one row)
    spots.sort(function (a, b) { return Math.abs(a.y - b.y) > 3 ? a.y - b.y : a.x - b.x; });
    var show = typeof item.show === "number" && item.show >= 1 ? Math.floor(item.show) : 6;
    var asked = Object.create(null);
    rng.sample(spots.map(function (s, i) { return i; }), Math.min(show, spots.length)).forEach(function (i) { asked[i] = true; });

    var v = {};
    Object.keys(item).forEach(function (k) { v[k] = item[k]; });
    v.spots = spots.map(function (s, i) { return { n: i + 1, text: s.text, x: s.x, y: s.y, ask: !!asked[i] }; });
    v.tiles = rng.shuffle(v.spots.filter(function (s) { return s.ask; }).map(function (s) { return s.text; }));
    v.drawn = true;

    var problem = "";
    var img = typeof item.image === "string" ? item.image.trim() : "";
    if (!PICTURE.test(img)) problem = "the image must be a PNG, JPG or WebP file in the lesson (\"assets/plant.png\"); SVG is never taken";
    else if (spots.length < 2) problem = "a label picture needs at least 2 labels {\"name\": [x, y]}";
    else if (spots.length > 12) problem = "at most 12 labels on one picture: make two items";
    else {
      spots.forEach(function (s, i) {
        if (problem) return;
        if (Array.from(s.text).length > 60) { problem = "the label \"" + s.text.slice(0, 30) + "…\" is too long (≤ 4 words)"; return; }
        for (var j = i + 1; j < spots.length; j++) {
          if (Math.abs(s.x - spots[j].x) < 6 && Math.abs(s.y - spots[j].y) < 6) {
            problem = "the labels \"" + s.text + "\" and \"" + spots[j].text + "\" are at nearly the same spot: keep spots at least 8 apart";
            return;
          }
        }
      });
    }
    if (problem) v.problem = problem;
    if (rng.seed !== undefined && rng.seed !== null) v.id = item.id + "#" + rng.seed;
    return v;
  };

  // The drawn variant; an item that was not sampled is drawn with its own id as the seed.
  C.view = function (v) {
    return v && v.drawn ? v : C.sample(v || {}, SLK.rng(String((v && v.id) || "label_image")));
  };

  C.asked = function (v) { return v.spots.filter(function (s) { return s.ask; }); };

  var TEXT = {
    ar: {
      prompt: "أُسَمّي الأَجْزاءَ المُرَقَّمَةَ في الصّورَة.",
      howBank: "أَكْتُبُ كُلَّ كَلِمَةٍ مِنَ الإِطارِ أَمامَ رَقْمِها.",
      howFree: "أَكْتُبُ اسْمَ كُلِّ جُزْءٍ أَمامَ رَقْمِه.",
      tap: "أَلْمِسُ كَلِمَةً، ثُمَّ أَلْمِسُ رَقْمَها في الصّورَة. يُمْكِنُني أَيْضًا أَنْ أَسْحَبَها.",
      bank: "الكَلِمات:",
      spot: "الرَّقْم {n}",
      picture: "الصّورَة:",
      missing: "⚠ الصّورَةُ غَيْرُ مَوْجودَةٍ هُنا، فَلا يُمْكِنُ حَلُّ هذا السُّؤال.",
      missingFile: "لَمْ يُطْبَعْ سُؤالُ الصّورَة: المِلَفُّ «{f}» غَيْرُ مَوْجودٍ في هذا الجِهاز",
      broken: "لَمْ تُفْتَحِ الصّورَة. أَطْلُبُ مِنَ الكَبيرِ أَنْ يُضيفَ مِلَفَّ الدَّرْسِ مَعَ صُوَرِه.",
      fix: "⚠ يَحْتاجُ هذا السُّؤالُ إِلى تَصْحيحٍ قَبْلَ اسْتِعْمالِه."
    },
    fr: {
      prompt: "Je nomme les parties numérotées de l’image.",
      howBank: "J’écris chaque mot du cadre à côté de son numéro.",
      howFree: "J’écris le nom de chaque partie à côté de son numéro.",
      tap: "Je touche un mot, puis son numéro sur l’image. Je peux aussi le faire glisser.",
      bank: "Les mots :",
      spot: "numéro {n}",
      picture: "L’image\u00a0:",
      missing: "⚠ L’image n’est pas là : cette question ne peut pas se faire.",
      missingFile: "question à image non imprimée : le fichier « {f} » n’est pas sur cet appareil",
      broken: "L’image ne s’ouvre pas. Je demande à l’adulte d’ajouter la leçon avec ses images.",
      fix: "⚠ Cette question est à corriger avant usage."
    },
    en: {
      prompt: "I name the numbered parts of the picture.",
      howBank: "I write each word from the box next to its number.",
      howFree: "I write the name of each part next to its number.",
      tap: "I tap a word, then its number on the picture. I can also drag it.",
      bank: "Words:",
      spot: "number {n}",
      picture: "The picture:",
      missing: "⚠ The picture is not here, so this question cannot be done.",
      missingFile: "picture question not printed: the file “{f}” is not on this device",
      broken: "The picture does not open. I ask the adult to add the lesson with its pictures.",
      fix: "⚠ This question needs fixing before use."
    }
  };
  C.text = function (ctx) {
    var l = String((ctx && ctx.lang) || "ar").slice(0, 2).toLowerCase();
    return TEXT[l] || TEXT.en;
  };

  // The picture's address, or null: no address function, an empty path, or an address the app does not give.
  C.url = function (v, ctx) {
    if (!ctx || typeof ctx.assetUrl !== "function" || typeof v.image !== "string" || !PICTURE.test(v.image.trim())) return null;
    var u = null;
    try { u = ctx.assetUrl(v.image.trim()); } catch (e) { u = null; }
    return typeof u === "string" && u ? u : null;
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
