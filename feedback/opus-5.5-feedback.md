# Study Loop Kit — Review and 10x Roadmap

- **Reviewer:** Claude Opus 5.5 (`claude-opus-5-5`)
- **Date:** 2026-12-02
- **Question asked:** what do we need to do to make the kit 10x more beneficial, practical and valuable?

---

## Verdict

The kit **works**. The whole `examples/history-3ap-demo/` pipeline was run from a clean shell:

| Step | Result |
|---|---|
| `validate_plan.py` on all 5 specs | PASS, 0 errors, 0 warnings |
| `build_pdf.py` summary | 1-page A4 PDF, 201 KB |
| `build_pdf.py` exam | 6-page PDF (4 child pages + parent guide + key), 560 KB |
| `mark_exam.py` | 1-page correction report (17 / 20), 305 KB |
| `build_app.py` | single-file offline app, 532 KB |
| `build_video.py` | 7-slide Prezi film + 51 SFX cues |
| `verify.mjs` | 1 failure on the first run, 0 failures on a second run of the same unchanged film (see §6) |

The pages look clean: Arabic is set right-to-left (RTL), with the two-pen guide, key and skill grid.

So the 10x is **not** in polish. Right now the kit **makes nice materials once**. The **loop** it promises (diagnose → remediate → re-test → mastery) lives only in the instructions (`SKILL.md` and the README), not in the tools.

---

## Priorities, most valuable first

### 1. Give the loop a memory (biggest gap)

**Problem:** nothing stores how each skill is going across rounds. Each round the agent re-reads `ROUND-NOTES.md` (free text) and re-infers where the child stands. The study app's "Copy Diagnosis JSON for Round 2" export (`tools/build_app.py` ~line 2584) is not read by any tool.

**Do:**
- Add `subjects/<subject>/mastery.json`. For each skill and each round it stores: outcome (`blue` / `green` / `oral` / `wrong`), date, question format and item id.
- `mark_exam.py` **writes** to it. The app export is **merged** into it.
- `build_pdf.py` (exam) and `build_app.py` **read** it to pick gaps automatically (max 4, per the rubric).
- `ROUND-NOTES.md` and the hub's progress view are **generated** from it, not hand-written.
- Add a cross-round chart to `build_hub.py`: each skill's colour over rounds 1 → N.

### 2. Don't stop at "100%": add spaced review

**Problem:** the loop ends at mastery, but most forgetting happens between mastery and exam day. The app has **no persistence**: `build_app.py` uses `localStorage` 0 times, so a page refresh loses all progress.

**Do:**
- Save progress per device in `localStorage`, keyed by subject and round.
- Add a **daily "5 questions"** mode: skills that are due on a day 1 / 3 / 7 / 14 schedule, plus recent mistakes.
- Retrieval practice with spacing and feedback does more for learning than another video, and costs much less to make. Weight the kit toward it.

### 3. A question bank instead of one-off exams

**Problem:** "fresh questions, never recycled" is a rule written in the skill, not something the tools enforce.

**Do:**
- `subjects/<subject>/bank.json`: every item has `skill_id`, `format`, `difficulty`, a `source` (book page or teacher-exam id) and `used_in_rounds`.
- A tool assembles a diagnostic from the bank: the target gaps plus 1–2 retention checks, in the real teacher-exam formats, never reusing an item already used.
- The demo already has 9 item types (`timeline_rtl` ×4, `match_arrows` ×4, `fill_blank` ×3, `order_boxes` ×2, `sanad` ×2, `classify_table`, `true_false`, `short_answer`, `callout`). This is structure on top, not a rewrite.

### 4. Less work for the parent at marking time

**Problem:** step 3 (photograph the sheets, then the agent marks them by eye) takes the most effort and is where parents will drop off.

**Do:**
- Auto-scorable items (match, order, classify, true/false, timeline) get marked **inside the app**, and the result goes straight into `mastery.json`.
- Paper stays for writing, copying and recall without a word bank.
- Printed exams carry a small item id (or QR) next to each answer box, so marking from phone photos is reliable and fast.
- Add a short "how to photograph the sheets" card to the parent guide (flat, daylight, one page per photo).

### 5. Prove it works beyond one history unit

**Problem:** the only demo is History 3AP term 1.

**Do:**
- Anonymise and port the real packs already built in `handanimate/revision/`: science, Islamic studies, Arabic. Arabic grammar and image-heavy science test the formats much harder than history does.
- Add math item types: column operations, place value (units → tens → hundreds), number line, word problems.
- Three or four subjects make the kit credible to other parents.

### 6. Make it installable and trustworthy

**Problems found:**
- The folder is **not a git repository** yet. The README still has `your-org` placeholders (4 occurrences).
- **No tests** and no CI.
- `verify.mjs` gave **1 failure on the first run and 0 on a second run of the same unchanged film**, so the check is flaky.
- `timeout` is not available on stock macOS, so don't use it in docs or scripts.

**Do:**
- `git init`, real repo URL, tagged release.
- `make test`: build the full demo, check page counts, file sizes, validator PASS, and that `verify.mjs` passes 3 runs in a row.
- One wrapper CLI so a parent never needs the 8 tool names:
  `slk new history` · `slk round` · `slk mark` · `slk review` · `slk status`.
- Mark video + voice (Chrome, ffmpeg, Gemini key) clearly **optional**. The PDFs, app, bank and review already deliver the core value with zero keys.

---

## Recommended order

1. **§1 + §2 + §3 together.** This turns the kit into a real loop that remembers the child and keeps them from forgetting.
2. **§5.** Port the existing real subjects as examples (mostly reuse).
3. **§4.** In-app marking and item ids on paper.
4. **§6** before any public release.

If the immediate goal is the child's exams, start with §1 + §2. If the goal is publishing for other parents, §6 cannot wait.
