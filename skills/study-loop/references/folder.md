# A folder of all the books and exams: the whole revision, lesson after lesson

The parent names (or drags) ONE folder: the books' PDFs, activity books, exam photos, the teacher's lesson list, in
any order and any language. No questions about options: digest it, plan it, then make the packs one after another.
Commands as in the router: `python3 <KIT>/slk.py …`, KIT in full, one per call. The voice key as in the router:
`slk.py voice-key` first; its TELL note once in your first message, never a question, never waited for.

1. **Digest.** `python3 <KIT>/slk.py digest "<the folder>"` (allow 10 minutes: timeout 600000). It copies nothing and
   prints one line per source (id, kind, subject, pages, its contact sheets). Not `DIGEST OK`: do its `fix:` lines.
   Some contact sheets missing (`DIGEST OK …; n contact sheet(s) missing`): go on with `digest --look` as its `fix:`
   says; never ask the parent to run digest or to change your sandbox settings.
2. **LOOK, then plan.** `python3 <KIT>/slk.py card plan`. Open (Read) each book's FIRST contact sheet, find the table
   of contents and read it with `python3 <KIT>/slk.py digest --look <source>:<pages>`; open each subject's exam
   sheets (count the question kinds of the real exams only: an exams folder may hold lesson summaries too); read
   the teacher's list with the `digest --look <id>:1` line digest printed under it (which lessons are on the exam;
   handwritten notes such as «مكتوبة» are requirements). Write `KIT/library/plan.json` in the parent's language:
   every subject, its exam lessons with their pages (the BIG numbers of the sheets), `requirements`, the
   `exam_formats`. A listed lesson missing from the book: `"pages": []`, never invented pages; a subject the list
   does not name: `"on_list": false`. `python3 <KIT>/slk.py plan check` until `PLAN OK` (it writes the revision
   page `KIT/library/index.html`).
3. **Each lesson.** `python3 <KIT>/slk.py plan next` names it: `NEXT subjects/<s>/<u> …`. Run
   `python3 <KIT>/slk.py make subjects/<s>/<u>`: it copies the plan's pages into `sources/` and lists them. Then the
   router's part B from 2 with those pages: `lesson.json` (question types: the subject's `exam_formats` first; a
   requirement «مكتوبة» = a written answer: `copy_text` or `passage`; a skill's `"pages"` = the numbers printed on
   the book's pages), `film-script.json` with the pages' own pictures (cropped; one sentence per picture and per
   item), `make` until `PACK OK`, LOOK at the frames. No pages (not in the book): the lesson from the teacher's
   list, the exams and the curriculum; the film shows its items. `make` refreshes the revision page and opens it.
4. **Go on by yourself.** After each `PACK OK`: ONE line to the parent in their language, e.g. «✓ التاريخ: الزمن جاهز
   (1/12). التالي: الخط الزمني.» (make's `PLAN n/m ready; NEXT …` line), then the next lesson at once. Never ask
   whether to go on. Stop on the parent's word, or at `PLAN DONE`.
5. **The end** (or when stopping): ONE short message: everything is on the revision page now open (each lesson:
   film, summary, test, answers); print a test, the child answers alone, send its photos (router part D). Nothing
   else is left for the parent: never offer to install software (Node.js, Homebrew…); the kit needs none. The app
   later: the page's «open the app» button, or they tell you «open Study Loop» (you run `slk.py app`); never give
   the parent a command, a Terminal step or a port.

A new conversation ("continue", "the next lesson") with `KIT/library/plan.json`: step 3 (`plan next` finishes a
lesson being made first). More books later: digest the folder again (it is incremental), add lessons to the plan;
never remove a lesson already made. The library is private: never copy a page with a child's name into a lesson.
