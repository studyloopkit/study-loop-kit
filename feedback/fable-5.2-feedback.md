# Study Loop Kit — Review and 10x Roadmap

- **Reviewer:** Claude Fable 5.2 (`claude-fable-5-2`)
- **Date:** 2026-12-02
- **Question asked:** what do we need to do to make the kit 10x more beneficial, practical and valuable?
- **Read before writing:** all 6 skills, the demo specs and outputs, the two earlier reviews in this folder, and the real
  revision work the kit was extracted from (`handanimate/revision/`: history, science, Islamic studies, Arabic).

---

## Verdict

The kit makes good Round 1 materials. The 10x is not in more materials. It is in making **the second half of the loop**
(mark → target → re-test) cheap enough that it actually happens.

The evidence is the real run the kit came from. In `handanimate/revision/`, as of today:

| Subject | Round 1 pack | Child's paper marked | Round 2 pack |
|---|---|---|---|
| History | yes (+ 16-minute film) | yes, 17 / 20, 3 named gaps | none |
| Science | yes (+ 16-minute film) | no | none |
| Islamic studies | yes (+ 19-minute film) | no | none |
| Arabic | yes (+ two films) | no | none |

Four first rounds, one marking, zero second rounds. The work went into the films. The history gaps have been known since
2026-11-27 and nothing targets them yet. A kit named after the loop should be judged by rounds completed, and so far the
count is 1.

Both earlier reviews mostly propose additions. I agree with several (listed in "Where I agree" below), but the order
matters: fix what stops round 2 first.

---

## What I checked in the code

| Finding | Evidence |
|---|---|
| The artifacts share no skill ID | Demo exam `skill_map` ids are question numbers (`1أ` … `6.4`). The app uses `S1`–`S4`. Marking items carry a free-text `skill`. Video slides carry none. No exam block has a `skill` field. |
| The exam builder cannot print a picture | `tools/build_pdf.py` contains no `<img` and no image block type. |
| The app cannot drill the gaps the real marking found | Quiz types are `mcq` and `tf` only (`build_app.py` line 172–179). Flashcards are self-rated. The child never has to produce a word. |
| The app forgets everything | `localStorage` appears 0 times in `build_app.py`. |
| The app's Round 2 export goes nowhere | `study_app_diagnosis` is written by `build_app.py` and read by no tool. |
| Video and audio are about 45% of the tool code | About 6,600 of 14,800 lines (`build_video.py`, `fx/`, `motion.js`, `verify.mjs`, `render_stream.mjs`, the voice, music, SFX and mastering tools). |
| The demo video is 120 s with captions only | `video_plan.json` has no narration field. The voice script is a separate file with no link to the slides. |

---

## Priorities, most valuable first

### 1. One skill spine, then the ledger

A mastery file (the Opus review's §1) cannot be built today because the ids do not join. Do this first:

- `subjects/<subject>/skills.json`: `S1…Sn`, each with book pages, the teacher's exact wording, the exam formats it
  appears in, and its known traps.
- Every exam item, app item, marking item, summary card and video slide carries `skill: "S3"`.
  `validate_plan.py` rejects an item without one.
- Then `mastery.json`: per skill, per round, the outcome (`blue` / `green` / `oral` / `wrong`), date and item id.
  `mark_exam.py` writes it, the app export merges into it, and gap selection for the next round is computed from it.

### 2. Round 2 in one evening, without a film

Target: answer photos in → round-2 sheet printed in under 20 minutes of agent time and 5 minutes of parent time.

- `next_round` tool: reads the ledger, picks at most 4 gaps, and writes draft `exam` and `app` specs with the right
  skills, formats and point counts. The agent only writes the fresh items.
- A round is complete with a sheet and an app. The video is optional and never blocks a round.
- Keep a `used_items` list per subject so nothing repeats. A full question bank can wait: the agent writes fresh items
  cheaply, it only needs to know what was already used.

### 3. Practice that matches the four diagnoses

The rubric names four outcomes and a remedy for each. The app can deliver one of them (recognition). In the real
history marking, the three gaps were recall without a word bank, a definition mix-up, and instruction verbs. The app
can drill none of the first and third. Add:

- **Produced answers:** fill-in with letter or word tiles, then typed, with the word bank fading over attempts.
- **Instruction-verb trainer:** the child does what the verb says (tap to circle for «أُحيطُ», drag a line for «أَرْبِطُ»,
  number for «أُرَتِّبُ»). Scored on doing the right action, not on knowing the content.
- **Read-aloud button with automatic two-pen** (the Neon review's §1, the best single idea in either review): correct
  without the button = blue, correct after it = green, wrong after it = concept gap. Use clips generated at build time;
  browser speech synthesis is unreliable for Arabic offline.
- **Persistence and a daily 5 questions** (the Opus review's §2).

### 4. Make the two pens survive a real kitchen table

On the first real paper the child used one pencil, so blue and green could not be separated. A method that fails on
first contact needs a structural fix: print two small tick boxes beside every item on the child's sheet,
`☐ قُرِئَ لَهُ السُّؤال` and `☐ أَجابَ شَفَهِيًّا`. The parent ticks; no pens to remember.

### 5. Pictures and non-history formats in the printed exam

Year-3 science exams are mostly pictures. The real science diagnostic needed 25 sprites and book crops, and it was
built outside the kit's schema. Add to `build_pdf.py`:

- `image` on every block, plus `label_diagram` and `picture_choice`.
- A **writing booklet** type (trace → copy → with hints → alone). The Islamic studies exam required a sura written from
  memory, and the kit's four fixed deliverables have no place for it.
- A **read-aloud sheet** (a short voweled text with a words-per-minute box) for language subjects.
- Math blocks: column operations, place value (units → tens → hundreds), number line.

Port the science, Islamic studies and Arabic packs as anonymised demos. They will force all of the above.

### 6. A step 0 the kit does not have: scope and child

The lessons that mattered most in the real run are in session notes, not in the kit:

- **Scope comes from the teacher's lesson list, including handwritten notes.** «مكتوبة» next to a sura changed the
  deliverable. `source-curator` has no scope step. Add `scope.json`, and have the curator flag topics that appear in
  past exams but are off the list instead of teaching them.
- **Teacher wording beats book wording** when the class notebook is available.
- **Exam photos need dedupe and a format count.** 42 unique photos gave about 22 sheets and 20 formats, with one format
  dominant. `ingest_sources.py` indexes files but does not dedupe (md5) or count formats. The diagnostic should be
  weighted by that count.
- **A child profile.** `child.json`: grammatical gender (every line had to be re-voiced in the feminine), school
  background (a child from the French system draws timelines left to right), language policy (Fusha only), language of
  the parent pages (Arabic, not English). Builders and the agent read it once instead of relearning it per subject.

### 7. Demote the video

- A captions-only film teaches little to a child whose barrier is reading. If a video is built, it must be narrated.
- Put the narration in the plan (`slides[].say`), and generate the voice script from it with numbers already spelled
  out, so there is one source instead of two files to keep in sync.
- For round N, replace "a 3-minute film" with one 40–60 s clip per gap, playable inside the app on a wrong answer.

### 8. Ship it (agreeing with the Opus review's §6)

`git init`, real repository URL in place of `your-org`, a `make test` that builds the demo, one wrapper command, and the
`verify.mjs` flake fixed. Nothing to add there.

---

## Where I agree and disagree with the earlier reviews

| Proposal | From | My view |
|---|---|---|
| Mastery ledger, generated notes and hub | Opus §1 | Yes, after the skill spine (§1 above). |
| Spaced review, persistence | Opus §2 | Yes. Small change, large effect. |
| Question bank | Opus §3 | Later. A used-items list is enough for now. |
| Auto two-pen via read-aloud | Neon §1 | Yes. Best idea in either review. |
| One-command round runner | Neon §2, Opus §6 | Yes, small. |
| Free TTS fallback, WhatsApp export | Neon §2 | Low. They polish the half of the kit that already gets too much attention. |
| Subject-specific **video** engines | Neon §4 | No. Subject-specific **exam and app** formats first (§5 above). |
| Multi-subject dashboard | Neon §3 | After two subjects have completed two rounds each. |
| Curriculum packs | Neon §5 | The real path to reach: the kit needs a coding agent and a terminal, so its direct audience is technical parents. One such parent can serve a whole class group with a pack. Do it once the loop is proven. |

---

## How to know it worked

Record these in the ledger and show them on the hub:

1. Rounds completed per subject (now: 1, 0, 0, 0; target: at least 2 each).
2. Minutes from answer photos to a printed round-2 sheet (target: under 20).
3. Blue-pen score change from round 1 to round 2, per skill.
4. One retention check a week after "mastered".

---

## Recommended next step

Run **history round 2 through the kit as it is today**, for the three gaps already diagnosed. It is the first real test
of the loop the kit is named for, and the friction it exposes is a better roadmap than any review, including this one.
Then build §1 and §2 from what that run shows.
