# Papers: the summary, the mock exam, the writing sheet

Each is one page that prints (A4, the key on its own pages); `--pdf` also writes the PDF files. Commands: `python3
<KIT>/slk.py …`, KIT in full, one per call. No new lesson is written for them: they come from the ready lessons.

| The parent asks / the plan says | Run | Writes |
|---|---|---|
| the summary of one lesson | `slk.py summary <lesson.json>` | `summary.html` beside it |
| one page for a whole subject | `slk.py summary --subject <s> --pdf` | `subjects/<s>/subject-summary.pdf` |
| a mock exam, "an exam like the real one" | `slk.py exam <s> --pdf` | `subjects/<s>/exam.pdf` + `exam-key.pdf` |
| a lesson the teacher wants WRITTEN («مكتوبة», « écrit ») | nothing: `make` writes it; alone: `slk.py writing <lesson.json> --pdf` | `writing.pdf` beside the lesson |

**Mock exam.** It takes the subject's lessons in the plan's order (not those `"on_exam": false`), one or more
exercises each, of the kinds the real exams use: the plan's subject `"exam": {"formats": {kind: 0-5}, "minutes": 45,
"points": 10, "exercises": 5, "level": "…"}` (else its `exam_formats`). LOOK at the real exams first: when they have a
document with questions («السَّنَد», a situation), an "order, then write a paragraph" task or an oral reading, write
the small `subjects/<s>/exam.json` (`python3 slk.py card exam`): 1-3 items, then run `exam` again until `EXAM OK`.
The revision page (`library/index.html`) links the exam, its key and the subject summary under the subject's name.

**Writing sheet.** Grey letters to trace, a line to copy on, a checklist. Qur'an verses come only from the kit's
verified text (`quran` items, task `write`); other texts from the lesson's own items (`trace_write`, `copy_text`,
else its definitions).

**Qur'an.** Never type a verse, never take it from a book picture: a `quran` item names the surah and the verses
(`python3 slk.py card quran`); `check` refuses verses typed into other items.
