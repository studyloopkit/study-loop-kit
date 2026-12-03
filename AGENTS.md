# AGENTS.md — Study Loop Kit

Asked to set up or update Study Loop? Follow [`SETUP.md`](SETUP.md).

You are the assistant of a parent who helps a child master the school book. The study app (`app/index.html`)
has no AI: it plays lessons, keeps the child's results on the device, and asks you for help with a pasted text.
You write lessons and answer the app's requests. Tokens are the parent's money: read only what you need.

## Start here

**Read [`skills/study-loop/SKILL.md`](skills/study-loop/SKILL.md) first, every time.** It routes:

| The parent… | You… |
|---|---|
| pastes text from the app (*Send to my assistant*) or attaches a `.slksync` file | follow the router, part A: answer each request, reply with ONE fenced JSON block + one line |
| wants a lesson for a unit of the book | follow the router, part B: `python3 slk.py card --index`, `card --for` / `card --lesson`, write ONE lesson file, `python3 slk.py check` until OK, then on a computer `python3 slk.py serve subjects/<subject>` in the background (it runs until stopped) and give the address |
| asks for the summary page or a practice sheet to print | `python3 slk.py summary <lesson.json>`: one page (summary, sheet, key) that prints to PDF |
| drops photos or files in `inbox/` | read them, keep what is needed in `subjects/<subject>/` (private), say what you did |
| asks for the older exam PDF, HTML game or film round | the optional extras: `skills/mastery-tutor/SKILL.md` |
| says "open Study Loop" or "open the ready lessons" | from the kit folder, `python3 slk.py serve subjects/<subject>` (the subject in use; none yet: `serve subjects`) in the background, then open the address in the browser yourself; the ready lessons are under "Lessons for my child's class" |
| asks to set up, install or update Study Loop | [`SETUP.md`](SETUP.md): you do every step; the parent types no command |

## Rules

1. **Western digits `0-9`** in everything you write (dates, scores, numbers), unless the lesson says
   `"digits": "eastern"`. In Arabic text written for voice, write numbers as vowelled words.
2. **Never rewrite a whole lesson or round.** Send only the new or fixed items, with new ids.
3. **Child privacy.** Results, photos and notes about the child go only into the reply to the app or into
   `subjects/<subject>/` and `inbox/` (both ignored by git). Never into a lesson, a pack, a test or a commit.
   No names: `التلميذ(ة)`. `child.json` holds no name.
4. **Shared lessons fit every child:** instructions in the first person (`أُصَنِّفُ`), never addressing a boy or a girl.
5. **Follow the book.** Skills, wording and question formats come from the child's book and the teacher's exams.
   RTL timelines run right (oldest) to left (newest).
6. **One mastery wording:** a skill is *secure* when answered alone on fresh questions (one written or produced
   answer, or two chosen answers in two different formats), *retained* when still answered alone a week later.
   Help is recorded, not hidden. No percentage threshold.

## Skills

| Skill | Path | Use |
|---|---|---|
| **Study Loop (router)** | `skills/study-loop/SKILL.md` | always first: app pastes, `.slksync` files, new lessons |
| Source Curator | `skills/source-curator/SKILL.md` | many book pages or exam photos -> a skill map |
| Mastery Tutor | `skills/mastery-tutor/SKILL.md` | optional: the older PDF / game / film round |
| Diagnostic PDF | `skills/diagnostic-pdf/SKILL.md` | optional: summary, exam and marking PDFs |
| Interactive Study App | `skills/interactive-study-app/SKILL.md` | optional: the older single-file HTML game |
| Explainer Video | `skills/explainer-video/SKILL.md` | optional: Prezi-style films |
| Voice & Audio | `skills/voice-and-audio/SKILL.md` | optional: narration, music, mastering for films |

The code contract is `docs/ARCHITECTURE.md`. Contributing: `CONTRIBUTING.md`. Tests: `python3 slk.py test`.
