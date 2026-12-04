# Study Loop Kit

**Ten minutes a day to help your child master the school book.**

1. One **lesson** holds the questions of one unit of the school book, with the teacher's words.
2. The app picks tonight's ten minutes: what is due for a check, and what still needs practice.
3. It keeps apart what your child answers **alone** and what needs **help**. A skill counts as learned only when
   it is answered alone on fresh questions, and again a week later.
4. You can practise on screen, or print a sheet and tap the wrong answers.
5. The app has no AI and no account. Your own assistant (any chat) writes lessons and helps when the app asks.

Everything your child does stays on your device. Nothing to install.

> **Quickest start: a coding assistant on a computer** (Claude Code, Codex, Antigravity, Cursor…). You type no
> command: the assistant downloads the kit, sets it up, writes the lesson and opens the app.
> 1. Open your assistant on the computer, in a new conversation.
> 2. Paste this one message: *Install Study Loop for me from https://github.com/studyloopkit/study-loop-kit and
>    follow its SETUP.md file, then help me make a lesson for my child.*
> 3. Give it photos of the book pages when it asks (drag them into the chat, or say which folder they are in).
>    A whole revision? Put all the books and exams in one folder and tell your assistant where it is.
>
> It then makes the **whole pack of the lesson**, with no questions: the lesson in the app, a short film that shows
> the book's own pictures (captions; a recorded voice when a voice key is already there, else the device's voice),
> the summary and the diagnostic test with its key, ready to print as PDF files, and one page for the lesson that
> links them all, opened for you. A storyboard first, another look, a voice or an MP4: only if you ask.
> The film **teaches before it asks**: each part shows the book's picture, the rule, an easy trick and a "careful"
> box; then each question waits with a countdown and a "your turn" badge, shows the right answer and adds a star.
> It speaks to your child as a girl or a boy, picks its look and effects by itself from the subject, plays quiet
> sound effects under the voice, and has a small host beside the board (your own drawings can be one:
> `slk.py avatar new`; none in maths). Qur'an verses come only from a verified text, never from a photo.
> **A whole revision from one folder:** the plan follows what the real exams ask, the teacher's list comes first
> (then one question before the rest), and each subject gets a mock exam in the real format with its key, a
> one-page subject summary and, when the teacher wrote «مكتوبة», a writing sheet to trace — all on one revision page.
> For a natural voice, it tells you once (never asks): a free Google AI Studio key, pasted on the app's Voice page
> (`http://127.0.0.1:8765/app/#voice`), not in the chat; the one key serves the films and the questions read aloud.
>
> Asked to set up or update Study Loop, an assistant follows [`SETUP.md`](SETUP.md): one command,
> `python3 slk.py setup` (the kit in `~/StudyLoop`, the skills, then `doctor`), until it says `SETUP OK`; it asks
> before installing Python if needed. From the book photos it writes `lesson.json` and `film-script.json`, then runs
> `python3 slk.py make subjects/<subject>/<unit>`, which checks the lesson and makes the film, the PDFs, the unit's
> `index.html` and the app, and opens the page. By hand: `git clone` this repository, then the same two commands.
> The whole path, in Arabic, French and English: [`docs/ASSISTANT.md`](docs/ASSISTANT.md).

**The loop.** Each lesson goes round the same way: the lesson's sources (photos of the book) → the lesson film →
a diagnostic test (one question for each part of the lesson, a different kind of question for each part) → the
answers marked, by taps or by photos sent to your assistant → a short film made for your child on the mistakes, plus
new practice (the lesson's page is made again with them) → review, and the loop goes on.
Home shows where the lesson is on a small strip; a film for your child can be turned off in **Settings**.

<div dir="rtl">

> **عشر دقائق في اليوم ليُتقن طفلك دروس الكتاب المدرسي.** افتح التطبيق، اختر درسًا، واضغط «اِبدأ».
> يفرّق التطبيق بين ما يُجيب عنه التلميذ(ة) **وحده** وما يحتاج فيه إلى **مساعدة**، ويختار أسئلة كل يوم.
> لا ذكاء اصطناعي داخل التطبيق ولا حساب: مساعدك (أيّ محادثة ذكاء اصطناعي) يكتب الدروس ويُجيب حين يطلب التطبيق ذلك.
> كل شيء يبقى على جهازك. لا شيء يُثبَّت. دليل قصير بالعربية والفرنسية والإنجليزية: [`docs/PARENTS.md`](docs/PARENTS.md).
> وعلى الحاسوب مع مساعد برمجي (Claude Code أو Codex أو Antigravity أو Cursor): الصقوا فيه رسالة واحدة، «ثبّتْ لي حلقة
> المراجعة من https://github.com/studyloopkit/study-loop-kit واتّبعْ ملفّ SETUP.md فيه، ثمّ ساعدْني في
> درسٍ لطفلي»، فيقوم بالباقي. الدليل: [`docs/ASSISTANT.md`](docs/ASSISTANT.md).

</div>

> *Dix minutes par jour pour aider votre enfant à maîtriser le livre de classe. Rien à installer, aucun compte.
> Guide court en français, arabe et anglais : [`docs/PARENTS.md`](docs/PARENTS.md). Sur ordinateur avec un assistant
> de code, un seul message suffit, il installe tout : [`docs/ASSISTANT.md`](docs/ASSISTANT.md).*

---

## Level 0 — just open the app (nothing to install)

- **Open the app:** the hosted page (GitHub Pages, at the address the person who published it gives you, ending in
  `/app/`), or download this whole folder and **double-click `app/index.html`**. It works on a phone, a tablet or a
  computer. Opened from the folder, the app has the folder's shared lessons too; only the recorded voice needs the
  hosted page (the browser blocks it from a file).
- **On Android**, when the publisher has made a release: the `.apk` on the project's GitHub **Releases** page (the
  phone asks once to allow installing from the browser). It carries the app, works offline from the first opening,
  and opens lesson files and answers shared from other apps ([`docs/ANDROID.md`](docs/ANDROID.md)).
- The first screen has three buttons: **I received a lesson** · **Find a lesson for my child's class** ·
  **Make one with my assistant**, and an example lesson you can try at once.
- Press **Start**. The app asks once: *a girl or a boy?* Then the first question is on screen.
- **Home** shows today's ten minutes (**Start**, or **Continue (4 left)**), then *Done for today*. Cards appear
  only when needed: *A sheet is waiting for marks*, *Your assistant can help*, *Save a backup*.
- **Lessons**: add, share, remove, print a sheet. **Progress**: one line per part of the lesson, *Alone* /
  *With help*, and the day of the next check.
- **A clear recorded voice (optional):** **Settings** → **صَوْتُ القِراءَة / Voix de lecture / Read-aloud voice** →
  **Open the Voice page**. Three pictured steps get a free key from Google AI Studio (a Google account is needed);
  tap **Paste the key**: the screen shows *1 of 2: checking the key…*, then *2 of 2: recording a test sentence*
  (up to half a minute), the sentence is spoken and the key is shown masked. The questions are then recorded in the
  background, a few each day on a free key: *12 of 30 ready. The rest continue tomorrow.* Pasted without a
  connection, the key is kept and tested when the connection is back. **Listen and redo** plays each recording
  (or **▶ Listen to all**); **Redo** makes a new take and keeps the old one until it works. The key stays on this
  device. Without a key the device's voice reads, or a grown-up does. Served by the kit on the computer
  (`slk.py app`, `make`; `/app/#voice` opens this page), a key that tests OK is also written into `KIT/.env`
  (`POST /api/voice-key`, from this computer only) so the films get the recorded voice too; the page says so.
- A ready lesson for Algerian Year 3 history is in `packs/dz/3ap/history/t1-d1/lesson.json`, and one for Year 3
  maths made only of the app's own exercises (column sums, place value, number line, times tables, clocks, money,
  measures) in `packs/dz/3ap/mathematics/b2/lesson.json`.
- **More kinds of questions:** put words in order, transform a word, a comparison table, copy a text with less help
  each time (an adult presses and holds to mark it), a timed reading aloud, label a picture, a food chain, and the
  sheet's own instructions (circle, underline, cross out, colour, extract, join, number, as the teacher writes them).
  The word box of a fill-in text shrinks as the child succeeds. Two kinds are only to read, never marked: a box
  (`callout`) and a diagram (`diagram`).
- **A short film of a lesson:** made with the lesson, with no questions: a film page (captions always on, full
  screen on a phone) that shows the book's own pictures, cropped to each one. Only if you ask: a storyboard to approve
  first, another look (chalkboard, notebook, museum…) with a few effects (a stamp, a kashida, a train of dates…), a
  recorded voice or an MP4: see the looks and effects in `site/film.html`; add your own with one folder
  (`film/README.md`).
- **Creative films (opt-in):** the assistant may draw a few special scenes by hand; you see the extra work first and
  answer yes or no; each scene runs closed off (no internet) and only after your yes on this device.
- **Lesson summary and PDF:** **Lessons** → **Summary** shows the lesson's facts, orders to learn, traps and examples in
  large type (the device voice can read it): a map of the lesson at the top, the book's pictures beside each part,
  boxes to remember (remember, careful, tip, definition, did you know, example), diagrams (a concept map, arrows, a
  picture with its labels) and each kind of question's own revision view (a timeline, groups, pairs, a table, a
  chain of causes…). **Summary + sheet (PDF)** gives the summary, a new practice sheet and its key, ready to print;
  `slk.py summary` makes the same page on a computer (it reads well on a phone too), and `slk.py make` prints the
  summary and the test to PDF files with a Chrome, Edge, Chromium or Brave already on the computer (else pages that
  print from any browser).
- **Lessons shared by families:** the first screen's **Find a lesson for my child's class** (or **Lessons** →
  *Lessons for my child's class*) lists them by subject and class; tap one, then **Start**, or **Add it and start
  later**. A link ending in `#open=<lesson id>` opens the same *Add this lesson?*. The gallery (`site/index.html`)
  and the coverage board (`site/coverage.html`: which units of the book have a lesson, which still need one) sit
  next to the app; from the folder, open them with a double-click too.

## Level 1 — with your assistant (any chat)

Your assistant is the brain; the app is the hands. You only copy and paste.

**When the app asks for help** (a card on Home):

1. Tap **Send to my assistant**. The text is copied; pick your chat app and send it as it is.
2. Copy the whole answer of the assistant.
3. Back in the app, tap **Paste the answer**. One line tells you what was added.

About six taps, no typing. The text explains itself, so any assistant can answer it, even one that has never seen
this kit. Pasting the same answer twice changes nothing. If part of the answer was not taken, the app offers **Copy the fix request**: send
it, then **Paste the answer** again. The assistant's note stays readable under **Progress** (*Your assistant's last
note*).

**Mark a sheet with photos instead of taps:** on the card *A sheet is waiting for marks* → **Mark it** → **Add photos
instead** → **Take a photo** (the camera, one page at a time) or **Choose photos from the phone** (several, also a
photo you took before). A photo that is too dark, too bright, too small or blurry is named, with **Retake**; leaving
the screen asks *Retake?* once more. Then **Send the photos to my assistant**: the text is copied and the share sheet
opens with the photos; send both in the chat, then **Paste the answer**. The answer lists the marks number by number.
If your assistant could not read some answers, Home says which, with **Mark them myself** or **Leave them out**. While
the marks wait, Home says *Photos are waiting for your assistant's marks* and the other parts of the lesson are
practised as usual. The photos stay on this device only until the marks come back, then they are deleted 7 days later
(30 days at most); a backup never holds them.

**With a laptop on the same Wi-Fi** (an assistant that runs on the laptop, Level 2): on the laptop say *connect the
phone* (it runs `python3 slk.py serve --lan`); on the phone **Settings** → **Connect to the laptop** → **Scan the code**
(the camera takes one photo of the code on the laptop's screen) or type the code and the address. Then Home's
**Send to the laptop** (photos included), say *answer the phone* on the laptop, and the answer comes back to the app
by itself (**Get the answer from the laptop** asks again at once). The connection lasts until the laptop command
stops, 12 hours at most.

**Keep the history safe:** **Settings** → **Save a backup** at any time (the file goes where the browser saves
downloads; Settings then says *Last backup: today*); after two weeks without one, Home offers it too. One `.json`
file holds lessons, answers and requests. On a new phone, or after the browser was cleared: open the app, tap **I have a backup**, pick the
file, then **Restore**. On a phone that already has answers: **Settings** → **Restore from a file** → **Add**. Two
phones can open each other's files: nothing is deleted and no answer is counted twice.

**Share a lesson:** **Lessons** → **Share**. A short lesson travels as a link; a longer one (or one with pictures)
as a `.slkpack` file, sent with a line that says how to open it (**I received a lesson** → **Open a lesson file**).

**To make a new lesson:** tap **Make one with my assistant**, then **Copy the message**. Paste it in a chat with
photos of the book pages. Copy the answer, then **I received a lesson** and paste it. If a few questions have a
mistake, the app still loads the rest and offers *Copy the fix request*.

**On a laptop with a coding assistant** (Claude Code, Codex, Antigravity, Cursor…): paste the one message of the
quick start above; the assistant follows [`SETUP.md`](SETUP.md) and does the rest. After the test, send it the photos
of the answered sheet: it marks them, makes a film for your child and new practice on what went wrong, and makes the
lesson's page again. Opened in this folder, an assistant
reads `AGENTS.md` (Claude Code: `CLAUDE.md`) and starts with the `study-loop` skill; book photos and app files can go in
the chat or in **[`inbox/`](inbox/README.md)**. Step by step: [`docs/ASSISTANT.md`](docs/ASSISTANT.md).

## Level 2 — with Python on a laptop

Python 3.9 or newer, nothing else (already on most Mac and Linux computers). Get the folder (download the zip, or
`git clone https://github.com/studyloopkit/study-loop-kit`), then from inside it:

```bash
# serve the app on this computer: open the address it prints (http://127.0.0.1:8765/app/). The shared lessons, the
# gallery (http://127.0.0.1:8765/site/index.html) and the coverage board come with it; any folder works, even an
# empty one: lessons you put in it are listed too, and each answer is also written to evidence.jsonl there
mkdir -p ~/study && python3 slk.py serve ~/study

# check a lesson (the assistant runs this after writing one)
python3 slk.py check packs/dz/3ap/history/t1-d1/lesson.json

# what a model reads before writing items: the lesson's facts and only the cards it needs
python3 slk.py card --for packs/dz/3ap/history/t1-d1/lesson.json
python3 slk.py card --index

# make the skills available to Claude Code (~/.claude/skills), Codex and Cursor (~/.agents/skills) and Antigravity
# (~/.gemini/config/skills, copied); --copy, --project DIR, --only, --uninstall
python3 slk.py install --dry-run
python3 slk.py install

# which optional tools this computer has (Chrome, Node, ffmpeg...)
python3 slk.py install --check
```

| Command | Does |
|---|---|
| `python3 slk.py setup` | the whole setup from a kit just downloaded: is this the parent's own computer, the kit in `~/StudyLoop`, the skills, then `doctor`; ends with `SETUP OK` |
| `python3 slk.py doctor` | is everything ready (Python, the kit's files, the skills where each assistant reads them, the app; a browser for PDFs and a voice key are notes): `ALL OK`, or one `fix:` line per problem |
| `python3 slk.py make subjects/<subject>/<unit> [--photos …]` | the complete pack after the assistant wrote `lesson.json` + `film-script.json`: lesson check, film with the book's pictures, film check, `summary.pdf`, `check.pdf` + `check-key.pdf`, the unit's `index.html`, the app, opened; ends with `PACK OK` |
| `python3 slk.py app [subjects/<subject>]` | "open Study Loop": the app started in the background (it outlives the assistant's session) and opened; returns at once |
| `python3 slk.py film <film-script.json>` | the default film alone from one script (no storyboard): `film.json` + `film.html` |
| `python3 slk.py film-check <film.json \| unit>` | is the film ready: empty beats, missing pictures, long captions; `frames/sheet.png` and stills to look at |
| `python3 slk.py digest <folder>` | a folder of all the books (PDF), exams and the teacher's list → `library/` (private): `library.json`, numbered page sheets to look at, duplicates left out, nothing to install; `--look <book>:<pages>` for readable pages |
| `python3 slk.py plan [check\|next\|status\|page]` | the revision plan `library/plan.json` (subjects → lessons → pages, the teacher's notes, the exams' question types): its checks, the next lesson, and the revision page `library/index.html` |
| `python3 slk.py make <unit> --pages <book>:<range>` | the same pack, its pictures taken from the library's pages instead of photos |
| `python3 slk.py sheet <lesson> [--pdf]` | a sheet alone with its key (default: the diagnostic test, one question per skill, mixed kinds): `check.html`, with `--pdf` `check.pdf` + `check-key.pdf` |
| `python3 slk.py component new <name> [--display]` | a new kind of question (or, with `--display`, a box to read) that already passes the tests: [`components/README.md`](components/README.md) |
| `python3 slk.py serve [dir]` | the app on `127.0.0.1`, reading lessons from `dir` and saving answers there |
| `python3 slk.py serve --lan [dir]` | the same, plus a QR code: the phone on the same Wi-Fi scans it once (a photo of the code, read on the phone), then *Send to the laptop* puts its file in `dir/inbox/` and *Get the answer from the laptop* takes the reply from `dir/outbox/`; the large code at the `http://127.0.0.1:…/lan/?k=…` address the terminal prints |
| `python3 slk.py check <lesson>` | checks a lesson, with the app's own checks when Node is installed; `--fix-request` prints the text for the assistant |
| `python3 slk.py storyboard <outline>` / `video <outline> <narration>` | only when the parent asks for a storyboard first: its page to approve, then the film page (no rendering) |
| `python3 slk.py film-gallery` | `site/film.html`: every film look and effect, moving, with the name to write in an outline |
| `python3 slk.py avatar new <name>` | a film host of your own in `film/avatars/<name>/` (your drawings; `card avatars`) |
| `python3 slk.py scene-check <outline> [--frames DIR]` | a creative film's hand-made scenes run as the app runs them (a Chrome on the computer), with frames to look at |
| `python3 slk.py summary <lesson> [-o file.html]` (or `pdf`) | the lesson summary + a practice sheet + its key as one page that prints to PDF from any browser |
| `python3 slk.py summary --subject <s>` · `exam <s>` · `writing <lesson>` (each `--pdf`) | the subject's one-page summary; a mock exam in the real exam's format with its key; the tracing and writing sheet |
| `python3 slk.py card …` | the short cards a model reads: `<names>`, `--for <lesson>`, `--items <lesson>`, `--index`, `--lesson`, `--all` |
| `python3 slk.py pack` / `unpack` | make or read a `.slkpack` lesson file (with pictures) |
| `python3 slk.py voice <lesson>` | the lesson's read-aloud clips with a Gemini key (`--dry-run`: what it costs); then `pack --with-audio` |
| `python3 slk.py voice-key [--stdin]` | the films' key in `KIT/.env`: none yet → the note the assistant gives the parent once (ar/fr/en; also `card voice-key`); `--stdin` saves a key the parent pasted in the chat (mode 600, never printed); with a key, the lessons still made with the device voice (REMAKE) |
| `python3 slk.py sync …` | the laptop side of *Send to my assistant*: `digest`, `import`, `make` |
| `python3 slk.py install` | the skills for coding assistants; `--check` lists optional tools |
| `python3 slk.py bundle` | rebuild `app/components.js` (builders) |
| `python3 slk.py registry build` / `check` | the shared lessons: `packs/index.json`, `site/index.html` (gallery), `site/coverage.html` (builders) |
| `python3 slk.py ci` | everything the pull-request check runs (builders) |
| `python3 slk.py test` | run every test (builders) |

`bash install.sh` and `bash scripts/setup.sh` still work, with their options: they call `python3 slk.py install`
and `python3 slk.py install --check`.

```bash
bash install.sh --dry-run
bash install.sh --project /path/to/your-project
bash scripts/setup.sh
```

## Optional extras — the older PDF, game and film tools

Before the app, the kit built a round of files from four JSON specs: a 1-page summary PDF, a diagnostic exam PDF
with two help tick boxes beside every question («☐ قُرِئَ لَهُ السُّؤال», «☐ أَجابَ شَفَهِيًّا»), a marking report,
a single-file HTML game, a film and a one-page hub. They still work, for parents who want them (skill:
`skills/mastery-tutor`; the film is now `slk.py make`'s). PDFs need Chrome; an MP4 needs Node, playwright-core and ffmpeg; voice
needs a `GEMINI_API_KEY` in `.env` (copy `.env.example`).

Try them on the anonymised demo, `examples/history-3ap-demo/`:

```bash
# 1. Lint every demo spec
python3 tools/validate_plan.py examples/history-3ap-demo/summary.json
python3 tools/validate_plan.py examples/history-3ap-demo/exam.json
python3 tools/validate_plan.py examples/history-3ap-demo/marking-sample.json
python3 tools/validate_plan.py examples/history-3ap-demo/app.json

# 2. Build the 1-page visual summary PDF and the diagnostic exam PDF
python3 tools/build_pdf.py examples/history-3ap-demo/summary.json --out /tmp/demo-summary.pdf
python3 tools/build_pdf.py examples/history-3ap-demo/exam.json --out /tmp/demo-exam.pdf

# 3. Build the annotated marking and parent report PDF
python3 tools/mark_exam.py examples/history-3ap-demo/marking-sample.json --out /tmp/demo-correction.pdf

# 4. Build the single-file offline study game (open it in any browser)
python3 tools/build_app.py examples/history-3ap-demo/app.json --out /tmp/demo-study-app.html

# 5. The film: `python3 slk.py make` makes it with the lesson (tools/build_video.py is retired)

# 6. Build the one-page study hub (finds the PDFs and the game)
python3 tools/build_hub.py examples/history-3ap-demo \
  --out examples/history-3ap-demo/index.html
```

---

## For builders

The app is plain files: classic `<script>` tags, no build step, no npm packages, no modules. It runs from
`file://`, from any static host and from `slk serve`. Python is 3.9, standard library only.

| Read | For |
|---|---|
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | the binding contract: lesson file, components, evidence, scheduler, lesson links and the exchange with the assistant |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | add a component (one folder), a lesson, a translation; the tests; the child-privacy rule |
| [`components/README.md`](components/README.md) | the component folder in detail |
| [`docs/TOKENS.md`](docs/TOKENS.md) | what a model reads and writes, measured |
| [`docs/ANDROID.md`](docs/ANDROID.md) | the Android app: `slk.py apk`, the signing key, releases, what a real phone must still confirm |
| [`skills/study-loop/SKILL.md`](skills/study-loop/SKILL.md) | the assistant's routine (the router skill) |

```text
app/            the app: index.html, core/ (pure logic, tested in Node), ui/ (screens), components.js (generated)
components/     one folder per question type: component.json + paper.js + play.js (+ sample.js, style.css)
packs/          shared lessons: packs/<country>/<grade>/<subject>/<unit>/lesson.json (no child data)
skills/         assistant skills: study-loop (start here) + the optional extras
inbox/          the one folder where a parent drops photos and files (private, ignored by git)
subjects/       a family's own work (ignored by git, except subjects/_template/)
tools/          slk_*.py (the slk command) and the older PDF / game / film / voice tools
tests/          node tests/run.mjs · python3 -m unittest discover tests · shared fixtures in tests/fixtures/
examples/       the anonymised demo for the older tools
```

Before sending a change:

```bash
node tests/run.mjs
python3 -m unittest discover tests
python3 slk.py bundle --check
```

## Publishing your copy (GitHub Pages)

1. Set the two addresses in **`app/config.js`**, the one place that holds them: `repo: "owner/name"` (the
   *Offer this lesson* and *Report a mistake* buttons open this repository's issue forms; empty = they copy a text
   instead) and `pages: "https://owner.github.io/name/"`. Then run `python3 slk.py registry build`.
2. In the repository settings, set **Pages → Source** to *GitHub Actions*. Every push to `main` publishes `app/`,
   `site/`, `packs/` (only lesson files, `index.json`, pictures and `.wav` clips: `python3 slk.py registry files`)
   and `assets/` (`.github/workflows/pages.yml`); every pull request runs `python3 slk.py ci`
   (`.github/workflows/ci.yml`). A lesson link to share: `https://owner.github.io/name/app/index.html#open=<lesson id>`.
3. **The voice key and the child's progress live in the browser's storage of the app's address.** On
   `https://owner.github.io/<repo>/` that address is shared with every other Pages project of the same owner, so any
   of them could read it. Publish the app on its own address: a custom domain, or a user/organisation site
   (`https://owner.github.io/`) that holds nothing else.

## Privacy and licence

- **Child data never leaves the device** except in a file or text the parent sends on purpose. It is never put in
  a lesson, a link or a test. Examples use `التلميذ(ة)`, never a real name.
- `subjects/` and `inbox/` are ignored by git, so book scans, sheets and answers stay on your computer.
- Code: MIT (see [LICENSE](LICENSE)). Shared lessons: CC BY-SA 4.0 is suggested.
