---
name: diagnostic-pdf
description: >-
  Builds the older print-ready A4 PDFs of the Study Loop Kit with tools/build_pdf.py, tools/mark_exam.py and
  tools/validate_plan.py: a one-page visual summary (مُلَخَّص), a multi-page diagnostic exam with help tick boxes, a
  parent guide, a skill map and an answer key, and an annotated marking report. Use only when the parent asks for
  this older exam PDF or marking report by name. The summary and test sheets of a new lesson come from the
  study-loop skill (`slk.py make`), so start there for lessons, homework and revision.
---

# Diagnostic PDF, Visual Summary & Marking Reports

> **Optional extra.** Start with [`skills/study-loop/SKILL.md`](../study-loop/SKILL.md): the study app prints sheets and marks them from one lesson file. Use this skill only when the parent asks for these PDFs.

Compiles clean, validated JSON specs into print-ready A4 PDFs with bundled Arabic/Latin typography (`Baloo` with Western `0-9` digits, `Readex`, `Scheherazade`) via headless Chrome.

---

## 1. CLI Commands (Always Validate First!)

```bash
# 1. Lint any spec before building (auto-detects kind: summary | exam | marking)
python3 tools/validate_plan.py <spec.json>

# 2. Build a 1-Page Visual Summary PDF ("kind": "summary")
python3 tools/build_pdf.py summary.json --out summary.pdf [--html-out summary.html]

# 3. Build a Multi-Page Diagnostic Exam PDF ("kind": "exam")
python3 tools/build_pdf.py exam.json --out diag-1.pdf [--html-out diag-1.html]

# 4. Build a Parent Diagnosis & Annotated Correction PDF ("kind": "marking")
python3 tools/mark_exam.py marking.json --out correction-1.pdf [--html-out correction-1.html] [--stamps-dir stamps/]
```

> **Digits Rule:** All specs default to `"digits": "western"` (`0-9`). `validate_plan.py` flags Eastern Arabic-Indic digits unless `"digits": "eastern"` is explicitly set.

---

## 2. Schema A — 1-Page Visual Summary (`"kind": "summary"`)

Reference demo: `examples/history-3ap-demo/summary.json`.

```json
{
  "kind": "summary",
  "title": "📌 مُلَخَّصُ التّاريخ: ما يَجِبُ أَنْ أَعْرِفَه",
  "dir": "rtl",
  "lang": "ar",
  "digits": "western",
  "accent_color": "#7a2a12",
  "footer_left": "study-loop-kit · subject · term 1",
  "footer_right": "summary",
  "columns": 2,
  "cards": [
    {
      "grid_column": "1 / 3",
      "color": "#0D7A6B",
      "title": "1 · الحَدَثُ وَأَنْواعُه",
      "paragraphs": [
        "Inline **bold** and ==highlight== markers are supported.",
        "Use \\n for crisp line breaks inside a paragraph."
      ],
      "table": [
        ["**شَخْصِيّ**", "يَخُصُّني وَحْدي", "يَوْمُ مَوْلِدي · دُخولي المَدْرَسَة"]
      ],
      "warning_tip": "⚠️ عيدُ الفِطْرِ حَدَثٌ **دينِيّ**، وَلَيْسَ شَخْصِيًّا.",
      "timeline_svg": {
        "dir": "rtl",
        "ticks": 4,
        "start_label": "1 الأَقْدَم",
        "end_label": "4 الأَحْدَث",
        "width_mm": 80
      }
    }
  ]
}
```

**Design rules for 1-page summaries:**
- Fit everything onto **1 single A4 page** (typically 6–9 compact color-coded cards in a 2-column grid; use `"grid_column": "1 / 3"` for full-width anchor cards).
- Use `warning_tip` on cards that address real exam traps (e.g., `الزَّم==ا==ن` long-alif mnemonic, RTL timeline arrow pointing left).

---

## 3. Schema B — Multi-Page Diagnostic Exam (`"kind": "exam"`)

Reference demo: `examples/history-3ap-demo/exam.json`.

Top-level fields:
- `kind`: `"exam"`
- `title`, `subject`, `grade`, `duration`, `student_label`, `student_value`
- `dir`: `"rtl"` | `"ltr"`, `lang`: `"ar"` | `"fr"` | `"en"`, `digits`: `"western"` (default)
- `skills`: `[{ "id": "S1", "name": "..." }]` — the skill ids of this exam (use the same ids as `app.json`). When present, **every keyed block** (and keyed `sanad` question) needs `"skill": "S1"`; an exercise without keyed blocks may carry `"skill"` itself. `validate_plan.py` errors on a missing or unknown skill, and warns when an exam has no `skills`.
- `tick_boxes`: `true` (default) prints two small boxes beside every keyed block — «☐ قُرِئَ لَهُ السُّؤال» / «☐ أَجابَ شَفَهِيًّا» (French and English labels when `lang` is `fr`/`en`); an exercise with no keyed block gets them in its title bar. `false` hides them (and the guide then describes the two pens).
- `accent_color`, `secondary_color`, `footer_left`, `points_unit` (e.g. `"ن"` or `"pts"`), `exercise_prefix`, `total_points` (e.g. `20`)
- `pages`: array of `{ "show_header": true, "exercises": [ { "number": 1, "title": "...", "points": 4, "blocks": [...] } ] }`
- `parent_guide`: `{ "enabled": true, "lang": "ar"|"en", "title": "...", "intro": "..." }` — auto-generates the Parent Guide page (the tick boxes are the main method; two pens optional).
- `skill_map`: array of `{ "id": "1أ", "skill": "S1", "name": "...", "book_page": "8-9", "points": 2 }` — `skill` is the skill id, `name` the description; rendered as a clean tracking grid!
- `answer_key`: `{ "enabled": true, "title": "...", "items": [{ "id": "1أ", "answer": "..." }], "note": "..." }`

### Supported Exercise Block Types (`blocks[].type`)

| `type` | Purpose | Key Fields |
|---|---|---|
| `classify_table` | Word bank + classification table | `key`, `prompt`, `bank_style` (`"numbers"`\|`"letters"`), `bank` (string[]), `columns` (string[]), `row_height_mm` |
| `word_bank` | Standalone numbered/lettered box | `key`, `prompt`, `bank_style`, `bank` (string[]) |
| `match_arrows` | Two-column dot matching | `key`, `prompt`, `left` (string[]), `right` (string[]) |
| `true_false` | Numbered statements + `(  )` box | `key`, `prompt`, `statements` (string[]) |
| `fill_blank` | Sentence with dotted blanks | `key`, `text` (use `........` for blanks) |
| `order_boxes` | Items with small numbering boxes | `key`, `prompt`, `items` (string[]) |
| `timeline_rtl` / `timeline_ltr` / `timeline` | Crisp SVG timeline arrow | `key`, `prompt`, `ticks` (int), `boxes` (bool), `labels?`, `ends` (bool), `end_labels` (`["(أ)","(ب)"]`), optional `bank_style` + `bank`, `width_mm?` |
| `sanad` | Reading passage box + sub-questions | `label`, `text`, `questions` (array of `{key, text, body?, lines?}` or nested typed block) |
| `lines` | Dotted writing lines | `key`, `prompt`, `count` (number of lines), `height_mm?` |
| `mcq` | Multiple-choice options | `key`, `prompt`, `options` (string[]) |
| `short_answer` / `instruction` / `text` | Standalone prompt, short-answer line, or note | `key`, `text` |
| `callout` / `closing` | Boxed callout or centered closing banner | `text` (e.g. `"✦ بِالتَّوْفيقِ ✦"`, `style: "closing"`) |

Every block may also carry `skill` (skill id) and `tick_boxes: false` (hide the boxes for that block only).

**Pedagogical rules for Diagnostic Exams:**
- Test every core skill **at least twice** in different formats (e.g., recognition via table/MCQ + active recall via fill-in-the-blank).
- Always mirror the teacher's actual exam formats from `subjects/<subject>/ROUND-NOTES.md`.
- Keep child pages airy, uncluttered, and legible for handwriting (typically 2–4 pages for `/20`).

---

## 4. Schema C — Marking & Parent Diagnosis Report (`"kind": "marking"`)

Reference demo: `examples/history-3ap-demo/marking-sample.json` and [`skills/mastery-tutor/references/two-pen-rubric.md`](../mastery-tutor/references/two-pen-rubric.md).

```json
{
  "kind": "marking",
  "title": "تَصْحيحُ الاِخْتِبارِ التَّشْخيصِيِّ (1)",
  "student": "التِّلْميذ(ة)",
  "round": 1,
  "dir": "rtl",
  "lang": "ar",
  "digits": "western",
  "accent_color": "#7a2a12",
  "footer_left": "study-loop-kit · subject · marking",
  "summary_verdict": "Encouraging overall takeaway with **bold** highlights.",
  "items": [
    {
      "id": "1أ",
      "skill": "تَصْنيفُ الأَحْداثِ في الجَدْوَل",
      "got": 2,
      "max": 2,
      "pen": "blue",
      "note": "مُكْتَسَب"
    }
  ],
  "strengths": ["List specific secure skills first."],
  "gaps": [
    {
      "title": "Short gap title (MAX 4 gaps per round!)",
      "detail": "Concrete diagnosis and example from the child's sheet.",
      "category": "concept"
    }
  ],
  "next_round": {
    "title": "📌 الخُطْوَةُ القادِمَة (الجَوْلَةُ 2)",
    "plan": "Targeted short video + mini-game + fresh quiz on these gaps only."
  },
  "two_pen_note": "Observation on blue vs green pen performance.",
  "pages": [
    {
      "page": 1,
      "image": "answers/round-1/p001.jpg",
      "marks": [
        { "got": 2, "max": 2, "x": 0.06, "y": 0.28 },
        { "got": 0.75, "max": 1.5, "x": 0.06, "y": 0.64 }
      ],
      "extra": [
        { "type": "x", "x": 0.52, "y": 0.66 },
        { "type": "circle", "x": 0.45, "y": 0.72, "radius": 34 }
      ]
    }
  ]
}
```

- **Help per item (validated by `validate_plan.py`)**: optional `"skill"` (skill id, e.g. `"S1"`), `"support"` (`"none"` = both tick boxes empty · `"read_aloud"` · `"oral_only"` · `"hint"` · `"unknown"`) and `"score_alone"` (points earned alone, a number ≤ `max`).
- **`pen` values** (optional, when the two pens were used): `"blue"` (solo), `"green"` (after parent read aloud), `"oral"` (`ش` — oral only), `"miss"` (wrong/blank), `"single"` (when the child used a single pen/pencil).
- **`gaps[].category` values**: `"concept"`, `"reading"`, `"writing"`, `"instruction"`. Keep at most **4 gaps** so Round N stays focused.
- **`pages` stamping (optional)**: Leave `"pages": []` for a clean text-only Parent Diagnosis PDF, or include scanned answer photos with pixel or normalized `0..1` `(x, y)` coordinates — `mark_exam.py` uses Pillow to stamp green (`full`), orange (`partial`), or red (`0`) rounded score pills plus optional red `x` / `circle` marks and embeds the stamped sheets after Page 1!
