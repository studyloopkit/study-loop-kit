---
name: source-curator
description: >-
  Sorts a large pile of school sources for the Study Loop Kit with tools/ingest_sources.py: whole textbook
  PDFs, scanned activity books and teacher exam photos become cropped figures in sources/crops/, the real exam
  question formats and a skill map (ROUND-NOTES.md in the subject's folder). Used only when the study-loop skill routes
  here (many pages or a whole book to sort before writing lessons). For a few book photos and a lesson, use
  the study-loop skill directly.
---

# Source Curator — Textbooks & Exams to Skill Map

> **Study Loop Kit:** start with [`skills/study-loop/SKILL.md`](../study-loop/SKILL.md). This skill sorts many sources into a skill map; the skill map then becomes one lesson file (router, part B).

Turn messy real-world school materials (textbook PDFs, WhatsApp/Facebook exam screenshots, teacher worksheets) into a clean, indexed asset folder and an actionable **Skill Map** that drives every downstream deliverable (Summary PDF, Explainer Video, Interactive Study App, and Diagnostic Exam).

---

## 1. Subject Folder Setup

Copy `subjects/_template/` to a new subject directory (e.g., `subjects/history/` or `subjects/science/`):

```text
subjects/<subject>/
├── sources/
│   ├── book/          # Drop textbook PDFs or page photos here
│   ├── exams/         # Drop past exam PDFs or teacher photos here
│   ├── crops/         # Clean cropped illustrations/diagrams (output)
│   └── manifest.json  # Generated automatically by tools/ingest_sources.py
├── answers/
│   └── round-1/       # Later: child's answered diagnostic sheets
└── ROUND-NOTES.md     # Skill Map + round-by-round mastery log
```

---

## 2. Ingest & Rasterize Sources

Run `tools/ingest_sources.py` from the repository root:

```bash
# Rasterize PDFs in sources/book/ & sources/exams/ and build sources/manifest.json
python3 tools/ingest_sources.py subjects/<subject>

# Optional flags:
python3 tools/ingest_sources.py subjects/<subject> --dpi 180 --force
```

**How rasterization works (zero manual setup):**
- Automatically selects the first available backend: `PyMuPDF (fitz)` -> `pdftoppm` -> `macOS Swift PDFKit` -> `sips`.
- Writes rasterized PDF pages under `sources/<bucket>/pages/<pdf-stem>/p001.jpg`, `p002.jpg`, ...
- Indexes every `.jpg`, `.jpeg`, `.png`, and `.webp` in `sources/book/`, `sources/exams/`, and `sources/crops/` into `sources/manifest.json` with `path`, `filename`, `width`, `height`, and `size_bytes`.

---

## 3. Crop Clean Figures & Diagrams

When a textbook page contains a useful illustration, map, diagram, or historical photo for the Explainer Video or Summary PDF, crop it cleanly into `sources/crops/`:

```bash
# Supports EITHER pixel coordinates (x,y,w,h) OR normalized 0..1 fractions!
python3 tools/ingest_sources.py subjects/<subject> \
  --crop sources/book/pages/textbook/p014.jpg 0.08,0.15,0.84,0.42 timeline-diagram.jpg

# Multiple --crop flags can be chained in one command:
python3 tools/ingest_sources.py subjects/<subject> \
  --crop sources/book/pages/textbook/p009.jpg 120,240,680,450 personal-event.jpg \
  --crop sources/book/pages/textbook/p017.jpg 100,180,720,460 national-event.jpg
```

Every saved crop is automatically added to `sources/manifest.json` under `"crops"`.

---

## 4. Inspect Sources & Extract the Skill Map

Read `sources/manifest.json` and inspect the relevant textbook pages and exam images visually. Then record the **Skill Map** in `subjects/<subject>/ROUND-NOTES.md` covering four things:

1. **Scope & Page Offset**: Exact chapters/term covered and any PDF-page vs printed-book-page offset (e.g., `book_page = pdf_page - 1`).
2. **Numbered Skills (`S1`, `S2`, ...)**:
   - Concrete, testable skill statement,
   - Exact textbook page references (`book_page`),
   - Exact definitions/keywords used by the book (never contradict the textbook!).
3. **Real Exam Formats Seen in `sources/exams/`**:
   - List every exercise type teachers actually use (e.g., `classify_table`, `match_arrows`, `true_false`, `fill_blank`, `order_boxes`, `timeline_rtl`, `sanad` reading passage).
   - Note real teacher instruction verbs the child must recognize on test day (e.g., `أُصَنِّفُ`, `أَرْبِطُ`, `أُكْمِلُ`, `أُحيطُ`, `أُرَتِّبُ`, `أَسْتَخْرِجُ`).
4. **Curriculum Traps & Nuances**:
   - Example: RTL timeline direction (**Right = oldest -> Left = newest**).
   - Example: Synonyms accepted by teachers (e.g., both `اجْتِماعِيّ` and `عائِلِيّ`).
   - Example: Easily confused pairs (`الزَّمَن` vs `الزَّمان`).

---

## 5. Quality Checklist Before Moving to Step 2

- [ ] `sources/manifest.json` exists and lists all book pages, exam sheets, and crops.
- [ ] Every skill in `ROUND-NOTES.md` maps to specific textbook pages.
- [ ] Real exam formats and common traps are documented.
- [ ] Western digits `0-9` used throughout `ROUND-NOTES.md`.
- [ ] No child real name or sensitive personal info stored outside `subjects/<subject>/`.
