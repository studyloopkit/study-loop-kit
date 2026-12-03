---
name: interactive-study-app
description: Builds a single-file, offline-ready, touch-friendly HTML5 interactive study mini-game from a declarative app.json spec using tools/build_app.py and tools/validate_plan.py. Supports 4 modular game modes (Sort/Classify Cards, RTL/LTR Timeline Builder, 3D Flip Spaced-Repetition Flashcards, Gamified Quiz Arena), synthesized Web Audio SFX, and a Parent Practice Report with 1-click JSON export for Round 2 remediation. Use whenever creating interactive practice games for phone, tablet, or laptop.
---

# Interactive Study App — Single-File Offline HTML5 Mini-Games

> **Optional extra.** Start with [`skills/study-loop/SKILL.md`](../study-loop/SKILL.md): the study app (`app/index.html`) plays any lesson file. Use this older single-file game only when the parent asks for it.

Compiles a declarative `app.json` (`"kind": "study_app"`) into **one self-contained `.html` file** that opens directly on any phone, iPad/Android tablet, or laptop with **zero internet, zero server, and zero external CDN calls**.

---

> **New app:** for new lessons prefer the tested app in `app/index.html` (open it directly, or run `python3 slk.py serve`). This skill documents the older single-file builder.

## 1. CLI Commands (Always Validate First!)

```bash
# 1. Lint app.json
python3 tools/validate_plan.py app.json

# 2. Build single-file offline HTML5 study app (embeds fonts as base64 by default!)
python3 tools/build_app.py app.json --out study-app.html

# Optional: link relative fonts instead of embedding base64 (smaller HTML for local folders)
python3 tools/build_app.py app.json --out study-app.html --link-fonts [--fonts-dir assets/fonts]
```

---

## 2. Top-Level `app.json` Schema

Reference demo: `examples/history-3ap-demo/app.json`.

```json
{
  "kind": "study_app",
  "title": "مُغامَرَةُ التّاريخ — السَّنَةُ 3 ابْتِدائِيّ",
  "subtitle": "تَطْبيقُ المُراجَعَةِ التَّفاعُلِيِّ لِلْفَصْلِ الأَوَّل (الجَوْلَة 1)",
  "subject": "history",
  "grade": "3AP",
  "round": 1,
  "lang": "ar",
  "dir": "rtl",
  "digits": "western",
  "theme": "storybook",
  "skills": [
    { "id": "S1", "name": "الحَدَثُ وَأَنْواعُهُ الأَرْبَعَة", "color": "#0D7A6B" },
    { "id": "S2", "name": "المَكانُ وَالأَسْئِلَةُ الثَّلاثَة", "color": "#D97706" }
  ]
}
```

- **`theme`**: `"storybook"` (warm cream & museum gold — default for primary school) | `"dark_tech"` (slate & cyan — great for older students/STEM) | `"playful_light"` (bright airy pastels).
- **`dir`**: `"rtl"` or `"ltr"`; **`digits`**: `"western"` (`0-9` enforced across all UI labels, counters, and cards by default).
- **`skills`**: Master list of skill IDs (`S1`, `S2`, ...; the same ids as the exam's `skills`) referenced by items in each game mode so the **Parent Practice Report Screen** can compute per-skill practice bars and export weak skills directly back to the AI for Round N!

---

## 3. The 4 Modular Game Modes

Include **any combination** of the 4 keys below — `build_app.py` enables navigation tabs automatically for the sections present in `app.json` (so Round 2 remediation apps can include just 1–2 focused modes!).

### Mode 1: Sort / Classify Game (`sort_game`)
Touch-friendly **tap-to-select + drag-and-drop** into color-coded category buckets with instant explanation tooltip, shake on wrong, and confetti pop on right.
```json
"sort_game": {
  "title": "صَنِّفِ الأَحْداثَ الأَرْبَعَة",
  "instruction": "اخْتَرِ البِطاقَةَ ثُمَّ اضْغَطْ عَلى الصُّنْدوقِ المُناسِب.",
  "skill": "S1",
  "buckets": [
    { "id": "personal", "label": "شَخْصِيّ", "hint": "يَخُصُّني وَحْدي", "color": "#0D7A6B", "icon": "🎒" }
  ],
  "cards": [
    {
      "id": "c1",
      "icon": "🏫",
      "text": "يَوْمُ دُخولي المَدْرَسَة",
      "bucket": "personal",
      "skill": "S1",
      "explain": "يَوْمُ دُخولي المَدْرَسَةَ حَدَثٌ شَخْصِيٌّ لِأَنَّهُ يَخُصُّني وَحْدي."
    }
  ]
}
```

### Mode 2: Interactive Timeline Builder (`timeline_game`)
Supports **`"direction": "rtl"`** (Right = oldest -> Left = newest, Algerian curriculum!) or `"ltr"`. Child taps/places milestone cards onto numbered slots on an emerald arrow track; completing the track launches an animated celebration train!
```json
"timeline_game": {
  "title": "بِناءُ الخَطِّ الزَّمَنِيِّ الوَطَنِيّ",
  "instruction": "رَتِّبِ المَحَطّاتِ مِنَ الأَقْدَمِ (اليَمين: 1) إِلى الأَحْدَثِ (اليَسار: 4).",
  "direction": "rtl",
  "start_label": "الأَقْدَم (1 — يَمين)",
  "end_label": "الأَحْدَث (4 — يَسار)",
  "skill": "S4",
  "milestones": [
    {
      "id": "m1945",
      "year": "1945",
      "date": "8 ماي 1945",
      "title": "مَجازِرُ 8 ماي",
      "hint": "1945 هِيَ السَّنَةُ الأَصْغَرُ، إِذَنْ هِيَ الأَقْدَمُ عَلى اليَمين!",
      "icon": "🕯️",
      "color": "#BE123C",
      "skill": "S4"
    }
  ]
}
```
> List `milestones` in **chronological order (oldest -> newest)** in `app.json`; the app shuffles the tray automatically for the child!

### Mode 3: 3D Flip Spaced-Repetition Flashcards (`flashcards`)
Smooth 3D flip with **«أعرفها ✓» / «أراجعها ↻»** retry queue so missed cards cycle back until answered right. Ideal for Round 2 recall gaps (`ش` / blank fill-ins) and instruction verbs!
```json
"flashcards": {
  "title": "بِطاقاتُ الذاكِرَةِ السَّريعَة (3D)",
  "instruction": "اقْلِبْ كُلَّ بِطاقَةٍ لِتَتَحَقَّقَ مِنْ إِجابَتِكَ.",
  "cards": [
    {
      "id": "f1",
      "skill": "S3",
      "tag": "الزَّمَنُ وَالزَّمان",
      "front": "ما الفَرْقُ بَيْنَ «الزَّمَن» وَ«الزَّمان»؟",
      "back": "الزَّمَن: الوَقْتُ القَصيرُ المُحَدَّد.\nالزَّمان: الفَتْرَةُ المُمْتَدَّةُ مِنَ الماضي إِلى الحاضِر.",
      "tip": "الزَّمـ«ا»ـن فيهِ أَلِفٌ طَويلَة ← فَتْرَةٌ طَويلَة!"
    }
  ]
}
```

### Mode 4: Gamified Quiz Arena (`quiz_game`)
Supports multiple-choice (`"type": "mcq"`, `answer` = 0-based index) and True/False (`"type": "tf"`, `answer` = `true` | `false`), with live streak counter, star score, and instant explanation on every answer.
```json
"quiz_game": {
  "title": "حَلَبَةُ الأَسْئِلَةِ وَالنُّجوم",
  "instruction": "أَجِبْ عَنِ الأَسْئِلَةِ لِتَجْمَعَ النُّجوم!",
  "questions": [
    {
      "id": "q1",
      "type": "mcq",
      "skill": "S1",
      "prompt": "عيدُ الفِطْرِ المُبارَكُ هُوَ حَدَثٌ:",
      "options": ["شَخْصِيّ", "اجْتِماعِيّ", "دينِيّ", "وَطَنِيّ"],
      "answer": 2,
      "explain": "عيدُ الفِطْرِ يَخُصُّ المُسْلِمينَ جَميعاً، لِذٰلِكَ هُوَ حَدَثٌ دينِيّ."
    },
    {
      "id": "q4",
      "type": "tf",
      "skill": "S4",
      "prompt": "في الخَطِّ الزَّمَنِيِّ العَرَبِيِّ، نَبْدَأُ مِنَ اليَمينِ بِالحَدَثِ الأَقْدَم.",
      "answer": true,
      "explain": "صَحيح! الأَقْدَمُ عَلى اليَمينِ وَالسَّهْمُ يَتَّجِهُ إِلى اليَسار."
    }
  ]
}
```

---

## 4. Built-in Parent Score Card & Round 2 Handoff

Every compiled HTML app automatically includes:
- **Synthesized Web Audio API sounds** (pop, chime, soft buzz, victory fanfare) with a mute toggle — zero audio files required.
- **Parent Practice Report Screen**: Aggregates practice accuracy per `skill` (`S1`..`Sn`), flags well-practised vs. needs-practice skills (the export key `mastered_skills` keeps its old name for compatibility), and provides a one-click **"Copy Diagnosis JSON for Round 2"** button exporting a structured `"kind": "study_app_diagnosis"` JSON (`round`, `next_round`, `overall_score_pct`, `mastered_skills`, `weak_skills`, `skill_breakdown`, `missed_items`, `recommended_round_2_focus`) so parents can paste exact weak skills right back into the AI chat. These bars show practice accuracy only: a skill becomes *secure* when it is answered alone on fresh questions (one written or produced answer, or two chosen answers in two different formats), and *retained* when it is still answered alone a week later.
