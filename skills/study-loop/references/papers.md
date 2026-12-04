# Papers: the summary, the mock exam, the writing sheet

Each is one page that prints (A4, the key on its own pages); `--pdf` also writes the PDF files. Commands: `python3
<KIT>/slk.py …`, KIT in full, one per call. No new lesson is written for them: they come from the ready lessons.
At the end of a subject (folder mode: `make` / `plan next` print `END OF SUBJECT` lines) the mock exam, the subject
summary and the review film are made in that order with no question; otherwise on request.

| The parent asks / the plan says | Run | Writes |
|---|---|---|
| the summary of one lesson | `slk.py summary <lesson.json>` | `summary.html` beside it |
| one page for a whole subject | `slk.py summary --subject <s> --pdf` | `subjects/<s>/subject-summary.pdf` |
| a mock exam, "an exam like the real one" | `slk.py exam <s> --pdf` | `subjects/<s>/exam.pdf` + `exam-key.pdf` |
| a review film of the subject ("revise everything") | `slk.py review <s>` | `subjects/<s>/review/film.html` + `youtube-chapters.txt` |
| a lesson the teacher wants WRITTEN («مكتوبة», « écrit ») | nothing: `make` writes it; alone: `slk.py writing <lesson.json> --pdf` | `writing.pdf` beside the lesson |

**Mock exam.** It takes the subject's lessons in the plan's order (not those `"on_exam": false`), one or more
exercises each, of the kinds the real exams use: the plan's subject `"exam": {"formats": {kind: 0-5}, "minutes": 45,
"points": 10, "exercises": 5, "level": "…"}` (else its `exam_formats`). LOOK at the real exams first: when they have a
document with questions («السَّنَد», a situation), an "order, then write a paragraph" task or an oral reading, write
the small `subjects/<s>/exam.json` (`python3 slk.py card exam`): 1-3 items, then run `exam` again until `EXAM OK`.
The revision page (`library/index.html`) links the review film, the exam, its key and the subject summary under the
subject's name.

**Review film.** Nothing to write: each ready lesson's film shortened to a part (its explain beats, at most 2
practice beats), the mock exam's exercises as on paper with a thinking countdown, a pause card, the key with «made a
mistake? go back to part N», the recap of each part's rule. `--intro` / `--outro` take one line of yours (optional).
A lesson whose film teaches nothing before asking is left out (`make` it again). Voice: the lessons' recorded clips
are reused; new lines are recorded with the key as `make` does.

**Writing sheet.** Grey letters to trace, a line to copy on, a checklist. Qur'an verses come only from the kit's
verified text (`quran` items, task `write`); other texts from the lesson's own items (`trace_write`, `copy_text`,
else its definitions).

**Qur'an.** Never type a verse, never take it from a book picture: a `quran` item names the surah and the verses
(`python3 slk.py card quran`); `check` refuses verses typed into other items.
