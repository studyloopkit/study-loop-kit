# Diagnostic Marking Rubric: Help Tick Boxes, Two Pens Optional (مربّعا المساعدة، والقلمان اختياريان)

Why a standard score like `14 / 20` is not enough: a missed question can come from **four completely different root causes**—and each one needs a different fix. Recording **which answers came with help** lets any parent separate them in a single sitting without turning home revision into an interrogation.

**Default method — two tick boxes.** `tools/build_pdf.py` prints two small boxes beside every keyed question: **«☐ قُرِئَ لَهُ السُّؤال»** (question read aloud) and **«☐ أَجابَ شَفَهِيًّا»** (answered orally) — French: «question lue à voix haute» / «réponse à l’oral». An empty pair means the answer was given **alone**. The two pens below are **optional**: they also keep the first answer visible.

---

## 1. How the Parent Runs the Diagnostic (لوليّ الأمر)

With the tick boxes, one pen is enough: in Pass 2, tick **«☐ قُرِئَ لَهُ السُّؤال»** before reading a question aloud, and tick **«☐ أَجابَ شَفَهِيًّا»** when the answer is only said. Optionally, give the child two pens: **Blue (أزرق)** and **Green (أخضر)** (or any two distinct colors).

1. **Pass 1 — Blue Pen (Solo / بالقلم الأزرق بمفرده):**
   - The child reads and answers as much of the exam as possible **completely alone**, with no hints and no reading aloud.
   - Skip any question that feels confusing and move on.
   - Do not time-pressure a stressed child; note roughly how long Pass 1 took.

2. **Pass 2 — Green Pen (Parent Reads Aloud / بالقلم الأخضر بعد قراءة السؤال بصوت واضح):**
   - For questions the child left blank or clearly misread, the parent reads **only the question prompt** aloud in clear standard language (e.g., clear Arabic Fusha — no translation, no hints, no pointing to the answer).
   - The child now attempts those questions using the **Green pen**.

3. **Oral Fallback — Mark `ش` (شفهي / Oral):**
   - If the child **knows the right answer orally** after hearing the question, but freezes when spelling or writing it down, the parent writes the letter **`ش`** (or `O` in English) in the margin next to the item and optionally notes what the child said.

---

## 2. How the AI Reads the Marked Paper (Matrix)

Every single item on the diagnostic exam maps to one of four outcomes:

| Signal on Paper (boxes · optional pens) | Arabic Tag | Root Cause | What Round N Must Do |
|---|---|---|---|
| **✓, both boxes empty** (Blue ✓) | دون مساعدة | **Answered alone** (counts toward *secure*) | **Skip** in Round N video & drills! Keep only 1 quick confidence warm-up if helpful. |
| **✓ after «قُرِئَ لَهُ السُّؤال»** (Green ✓) | عائق قراءة (أخضر) | **Reading / Instruction-Verb Barrier** (understands the concept, couldn't decode the prompt or instruction verb like «أُحيطُ», «أُصنّفُ», «أستخرجُ») | Do **NOT** re-teach the concept from scratch. Drill **instruction verbs**, keyword spotting, and short reading fluency prompts! |
| **«أَجابَ شَفَهِيًّا»** (`ش`; Oral ✓, Blank/Wrong Written) | عائق كتابة (شفهي) | **Writing / Recall-Production Barrier** (knows the concept, cannot recall exact spelling or phrase without a word bank) | Build **active-recall flashcards** (3D Flip cards in `build_app.py`) and **scaffolded fill-in-the-blank** exercises (first with hints, then without a word bank). |
| **✗ (Wrong or Blank even in Green)** | فجوة مفهومية (خطأ) | **Concept Gap** (genuinely misunderstood or missing the underlying rule/definition) | **Re-teach from a fresh angle** in a short 2–4 min targeted Round N video + interactive sort/timeline drill + new exam items testing the same skill. |

### Special Case: No Boxes Ticked and a Single-Color Paper
Sometimes the boxes stay empty although help was given, and the whole exam is in one pencil or one pen color. When the parent says help was given but cannot say where:
- State honestly in the report that Pass 1 (alone) and Pass 2 (read-aloud) could not be separated, and record `"support": "unknown"` for those items.
- Still classify every missed item by analyzing the **error pattern**:
  - Left a blank where no word bank was given, while acing the same concept with a word bank -> **Recall / Writing gap**.
  - Answered with dates when the prompt said «بالكلمات» (in words), or skipped «أُحيطُ» (circle) -> **Instruction-verb / Reading gap**.
  - Linked «الحدث الوطني» to «يخص المسلمين» -> **Concept / Definition confusion**.
- Gently remind the parent to tick the two boxes on the next round.

---

## 3. Scoring & Skill Status

- **Item-level granularity**: Every question or sub-question maps to a skill id from the Subject Skill Map (`S1`, `S2`, ...): `"skill"` on each keyed exam block and on each marking item.
- **Record help per item**: in the marking JSON, `"support"` is `none` (both boxes empty) · `read_aloud` · `oral_only` · `hint` · `unknown`, and `"score_alone"` is the points earned alone (≤ `max`). Report the score alone next to the final score, per skill.
- **Skill status (one wording everywhere)**:
  - **Secure** (`ثابتة`): answered **alone** on **fresh questions** (never exact copies of the previous diagnostic) — one written or produced answer, or two chosen answers in two different formats.
  - **Retained** (`راسخة`): still answered alone a week after it became secure.
  - **Gap** (`فجوة`): wrong when answered alone, or right only with help — the barrier column above says which training follows.
- **Max 4 gaps per Remediation Round**: Even if a child misses 7 skills on Round 1, pick the **top 3–4 highest-leverage gaps** for Round 2 so the child feels rapid momentum instead of overwhelm. Address remaining gaps in Round 3.
- **Before calling every skill secure**: no concept gaps left, and any recurring curriculum trap (e.g., RTL timeline direction Right -> Left, or instruction verbs) answered alone on a fresh item.

---

## 4. Tone Guidelines for Parent & Child Feedback

- **Always start with specific strengths** ("17 / 20 answered alone — strong command of classifying examples, timelines, and reading the passage!").
- **Name gaps as skills to unlock, never labels on the child** ("Needs practice recalling definitions without a word bank" — never "weak student").
- **Keep the Round N action plan concrete and short**: 3–4 bullet points showing exact time commitment (e.g., "10 min targeted mini-game + 3 min video + 10 min mini-quiz").
