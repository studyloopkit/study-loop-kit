---
name: source-curator
description: >-
  The older sorting step of the Study Loop Kit, kept for the optional mastery-tutor round: tools/ingest_sources.py
  turns a subject's PDFs into page pictures, crops figures into sources/crops/, and a skill map with the real exam
  formats goes into ROUND-NOTES.md. Used only when the study-loop skill or the mastery-tutor round routes here. A
  folder of books and exams for lessons goes through the study-loop skill (slk.py digest, then the plan), never
  through this skill; a few book photos too.
---

# Source Curator (the older round's skill map)

> **Study Loop Kit:** start with [`skills/study-loop/SKILL.md`](../study-loop/SKILL.md). A folder of all the books,
> exams and the teacher's list is the router's folder path,
> [`references/folder.md`](../study-loop/references/folder.md): `slk.py digest` (contact sheets, no install),
> `library/plan.json` (lessons, pages, the teacher's requirements, the exam formats as weights), then one auto-mode
> pack per lesson. Film pictures are cropped in the film script (`"crop"` in %), not here.

Use this skill only for the optional mastery-tutor round, which reads `ROUND-NOTES.md` and figure files in
`sources/crops/`.

## 1. Pages as pictures

```bash
python3 tools/ingest_sources.py subjects/<subject> [--dpi 150] [--force]
```

PDFs in `sources/book/` and `sources/exams/` become `sources/<bucket>/pages/<pdf>/p001.jpg` … with the kit's own PDF
reader first (`tools/slk_pdf.py`: a scanned page's own JPEG, macOS PDFKit, PyMuPDF, pdftoppm), then the older
backends. Every picture is indexed in `sources/manifest.json`.

## 2. Figure crops

```bash
python3 tools/ingest_sources.py subjects/<subject> \
  --crop sources/book/pages/textbook/p014.jpg 0.08,0.15,0.84,0.42 timeline-diagram.jpg
```

Pixels (`x,y,w,h`) or 0..1 fractions; several `--crop` in one call; each crop is added to the manifest.

## 3. The skill map (`subjects/<subject>/ROUND-NOTES.md`)

1. Scope and page offset (`book_page = pdf_page - 1` is common).
2. Numbered skills `S1`, `S2` … : a testable statement, the book pages, the book's own words.
3. The real exam formats seen in `sources/exams/` and the teacher's instruction verbs (`أُصَنِّفُ`, `أَرْبِطُ`,
   `أُكْمِلُ`, `أُحيطُ`, `أُرَتِّبُ`).
4. Traps: RTL timelines (right = oldest), synonyms the teacher accepts, easily confused pairs.

Western digits `0-9`; no child's name outside `subjects/<subject>/`.
