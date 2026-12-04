# A folder of all the books and exams: the whole revision, lesson after lesson

The parent names (or drags) ONE folder: the books' PDFs, activity books, exam photos, the teacher's lesson list, in
any order and any language. No questions about options: digest it, plan it, then make the packs one after another.
Everything you need is in that folder: never ask the parent for photos of book pages, exams or the list it holds
(`digest --look` shows any page); ask only for what is truly missing (a book the teacher's list needs and the folder
has not). Commands as in the router: `python3 <KIT>/slk.py …`, KIT in full, one per call. The voice key as in the
router: `slk.py voice-key` first; its TELL note once in your first message, never a question, never waited for.
The parent's own instructions win ("do everything", "only history", "Arabic first"): write them in the plan
(`scope`, `order`) and follow them without asking.

1. **Digest.** `python3 <KIT>/slk.py digest "<the folder>"` (allow 10 minutes: timeout 600000). It copies nothing and
   prints one line per source (id, kind, subject, pages, its contact sheets). Not `DIGEST OK`: do its `fix:` lines.
   Some contact sheets missing (`DIGEST OK …; n contact sheet(s) missing`): go on with `digest --look` as its `fix:`
   says; never ask the parent to run digest or to change your sandbox settings.
2. **LOOK at the exams, then plan.** `python3 <KIT>/slk.py card plan`. FIRST open each subject's exam sheets and
   read the real exams (`digest --look <id>:<n>`; an exams folder may hold lesson summaries too): write what they
   assess in the subject's `exams.topics` (each topic, the skills/abilities its questions test, its question
   formats, how often) and count `exam_formats`. Then each book's FIRST contact sheet, its table of contents
   (`digest --look <source>:<pages>`), and the teacher's list (the `digest --look <id>:1` line digest printed under
   it: which lessons are on the exam; handwritten notes such as «مكتوبة» are requirements). Write
   `KIT/library/plan.json` in the parent's language: every subject, its lessons with their pages (the BIG numbers of
   the sheets; several places in a book allowed: `"arabic-book:30,45-46"`) and the `exam_topics` each prepares, so
   that every exam topic has a lesson (a grammar point the exams test is a lesson even when the book has no lesson by
   that name), `requirements`, the `exam_formats`. A subject with no exams: plan from its book's contents only (that
   is normal). A listed lesson missing from the book: `"pages": []`, never invented pages; a subject the list does
   not name: `"on_list": false`. `python3 <KIT>/slk.py plan check` until `PLAN OK` (it writes the revision page
   `KIT/library/index.html`).
3. **Each lesson.** `python3 <KIT>/slk.py plan next` names it: `NEXT subjects/<s>/<u> …`, with what the exams assess
   for it. Run `python3 <KIT>/slk.py make subjects/<s>/<u>`: it copies the plan's pages into `sources/` and lists
   them. Then the router's part B from 2 with those pages: `lesson.json` written FROM those pages (their words,
   examples, questions; never general knowledge), its skills and question types aimed at the exam topics (the
   subject's `exam_formats` first; a requirement «مكتوبة» = a written answer: `copy_text` or `passage`, for the Qur'an `quran` with `"task": "write"`; `make` adds the writing sheet), each skill's
   `"pages"` = the numbers printed on the book's pages (`make` stops without them), `film-script.json` with the
   pages' own pictures (cropped; one sentence per picture and per item), `make` until `PACK OK`, LOOK at the frames.
   No pages (not in the book): the lesson from the teacher's list, the exams and the curriculum; the film shows its
   items. `make` refreshes the revision page and opens it.
4. **Go on by yourself.** After each `PACK OK`: ONE line to the parent in their language, e.g. «✓ التاريخ: الزمن جاهز
   (1/12). التالي: الخط الزمني.» (make's `PLAN n/m ready; NEXT …` line), then the next lesson at once. Never ask
   whether to go on, except once: when the teacher's list is done, `plan next` says `ASK`: ONE short question
   (go on with the other lessons?), then write the answer as `scope` and go on. No `ASK` when the parent already
   said (`scope`). Stop on the parent's word, or at `PLAN DONE`.
   **The end of a subject** (its planned lessons all ready): `make` and `plan next` print `END OF SUBJECT <s>`
   lines; run them in their order, one per call, with no question: `exam <s> --pdf` (the mock exam + key),
   `summary --subject <s> --pdf` (one page), `review <s>` (the review film: the lessons' films shortened, the mock
   exam with a pause card, the key «go back to part N», the recap; allow it 10 minutes; `REVIEW OK`, LOOK at
   `subjects/<s>/review/frames/sheet.png`; `youtube-chapters.txt` beside it). One line to the parent, then the next lesson.
5. **The end** (or when stopping): `plan next` prints `TELL THE PARENT`: give that message as it is (at most one more
   line, only for something they must do). Stopping earlier: ONE short message, at most 120 words, no table, no code: everything is on the
   revision page now open (each lesson: film, summary, test, answers); print a test, the child answers alone, send
   its photos (router part D); each finished subject has its review film, mock exam and summary there. Nothing else is left for the parent: never offer to install software (Node.js,
   Homebrew…); the kit needs none. The app later: the page's «open the app» button, or they tell you «open Study
   Loop» (you run `slk.py app`); never give the parent a command, a Terminal step or a port.

A new conversation ("continue", "the next lesson") with `KIT/library/plan.json`: step 3 (`plan next` finishes a
lesson being made first). More books later: digest the folder again (it is incremental), add lessons to the plan;
never remove a lesson already made. The library is private: never copy a page with a child's name into a lesson.
