# مذكرة حلقة الإتقان — Mastery Loop Round Notes

> A skill is **secure** (ثابتة) when it is answered alone on fresh questions (one written or produced answer, or two chosen answers in two different formats), and **retained** (راسخة) when it is still answered alone a week later.

- **Subject / المادة:** `<subject-name>` (e.g., التاريخ — السنة 3 ابتدائي · الفصل 1)
- **Curriculum / المنهج:** `<grade & term>`
- **Digits / الأرقام:** `western` (`0-9`)
- **Language / اللغة:** `<ar-fusha | en | fr>`
- **Child profile / مَلَفُّ التِّلْميذ(ة):** [`child.json`](child.json) — gender, school background, language policy, reading level. **No name** (it stays on this device).
- **Exam scope / مَجالُ الاِخْتِبار:** [`scope.json`](scope.json) — the teacher's list with the handwritten notes word for word, topics off the list, exam date (`YYYY-MM-DD`).
- Check both: `python3 ../../tools/validate_plan.py child.json` and `python3 ../../tools/validate_plan.py scope.json`.

---

## 1. Sources Inventory / جرد المصادر
- Textbook PDF / pages in `sources/book/`:
  - `<book.pdf>` (pages `...`)
- Sample exams in `sources/exams/`:
  - `<exam-1.jpg>`
- Cropped figures in `sources/crops/`:
  - Run `python3 ../../tools/ingest_sources.py .` to generate `sources/manifest.json`.

---

## 2. Skill Map / خريطة المهارات
| Skill ID | Concept / المهارة | Target round |
|---|---|---|
| `S1` | ... | Round 1 |
| `S2` | ... | Round 1 |
| `S3` | ... | Round 1 |
| `S4` | ... | Round 1 |

---

## 3. Round 1 — Teach & Diagnose / الجولة 1: الشرح والتشخيص
- **Deliverables built:**
  - [ ] Visual Summary (`round-1/summary.pdf`)
  - [ ] Explainer Video (`round-1/film.mp4`)
  - [ ] Interactive Study App (`round-1/study-app.html`)
  - [ ] Diagnostic Exam (`round-1/exam.pdf`)
- **Help observed / المُساعَدَة (tick boxes; two pens optional):**
  - **Alone, both boxes empty (دون مساعدة):** `... / ...` (score alone)
  - **☐ قُرِئَ لَهُ السُّؤال (question read aloud):** `...`
  - **☐ أَجابَ شَفَهِيًّا (answered orally):** `...`
- **Top Gaps (max 4) / نقاط الضعف (4 كحد أقصى):**
  1. `S...` — ...
  2. `S...` — ...

---

## 4. Round 2 — Targeted Remediation / الجولة 2: المعالجة المخصّصة
- **Focus ONLY on Round 1 gaps:**
  - [ ] Short focused explainer clip / micro-drill
  - [ ] Updated interactive mini-game
  - [ ] Diagnostic Exam #2 (`round-2/exam.pdf`)
- **Result / النتيجة:**
  - Independent score: `... / ...`
  - Secure skills (answered alone on fresh questions): `S...`
  - Retained (still answered alone a week later): `S...`
  - Remaining gaps: `None` / `Proceed to Round 3`
