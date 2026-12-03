# Study Loop Kit — UX Analysis of the Master Plan

- **Date:** 2026-12-02
- **Analysed:** `master-feedback-v4.md` (the plan before this pass)
- **Result:** the changes are applied in `master-feedback.md` (v5). Acceptance criteria and state handling live there, in section 15.
- **Method:** four phases: use cases → friction audit with three personas → redesign → plan update.
- **By:** Claude Fable 5.2

Nothing here was tested with real users. It is a reasoned walk-through, to be checked against the Phase 0 session.

---

## Phase 1 — Use cases and user stories

### 1.1 People

| Persona | Has | Wants |
|---|---|---|
| **Phone parent** | a phone, a class WhatsApp group, no laptop habit | to help tonight without learning a tool |
| **Assistant parent** | a laptop or phone with an AI assistant | lessons made from the child's own book and teacher |
| **Child** (8–9, reads slowly) | ten minutes, a parent nearby | to succeed and stop |
| **Contributor** | a finished lesson, or coding skill | to share it once and have it work for everyone |

### 1.2 Core user stories

| # | Story |
|---|---|
| S1 | As a phone parent, I want to open a lesson someone sent me and start in under a minute, so that I help my child tonight. |
| S2 | As a child, I want a short session that reads the question to me when I am stuck, so that I can show what I know. |
| S3 | As a parent, I want to mark a written sheet in about a minute, so that paper work counts without becoming a chore. |
| S4 | As an assistant parent, I want my assistant to turn book photos into a lesson with one message, so that I do not learn file formats. |
| S5 | As a parent, I want to pass results to my assistant and get new material back without typing, so that the teaching follows my child's real gaps. |
| S6 | As a parent, I want to come back after a break and find a normal short session, so that I am not punished for missing days. |
| S7 | As a parent, I want my child's history to survive a new phone or a cleared browser, so that weeks of work are not lost. |
| S8 | As a parent, I want recorded voices by pasting one key, so that my child hears clear Arabic without me installing anything. |
| S9 | As a contributor, I want to share a lesson with a link, and offer it to the community without learning git, so that others benefit. |
| S10 | As a parent, I want to see and trim a video's storyboard before it is made, so that no effort is spent on the wrong film. |

### 1.3 Use cases (v4 behaviour, before redesign)

**UC1 — First lesson from a shared pack (S1)**
- *Happy path:* receive `.slkpack` in WhatsApp → tap → app opens → Packs → Tonight → play.
- *Alternative:* browse the registry; open the built-in demo.
- *Failures:* no app registered for the file type; app not installed; pack needs a newer app; offline; empty Tonight screen.

**UC2 — Tonight's session (S2, S6)**
- *Happy path:* parent opens Tonight → hands the phone to the child → 8 items → end.
- *Alternative:* print instead of play; copybook mode; two children on one phone.
- *Failures:* phone call mid-session; child presses back; no voice for the language; typed answer right but spelled differently; several days missed.

**UC3 — Marking paper (S3)**
- *Happy path:* Mark → pick sheet → for each item tap ✓/✗ and the help given.
- *Alternative:* photograph pages for the assistant; a real school paper.
- *Failures:* marking interrupted; parent unsure whether a handwritten answer is right; blurry photo found out days later; tick boxes not filled.

**UC4 — Making a lesson with the assistant (S4)**
- *Happy path:* put photos in `subjects/<s>/sources/…` → ask the assistant → it writes the lesson → open it.
- *Alternative:* chat assistant on the phone, photos attached in the chat.
- *Failures:* invalid lesson; assistant output wrapped in prose; one bad item; scope unknown.

**UC5 — Sync (S5)**
- *Happy path:* Sync → share file to assistant → assistant answers → open the returned file.
- *Alternative:* paste as text; Wi-Fi QR with a laptop.
- *Failures:* the assistant chat has never seen the kit; reply never pasted back; reply invalid; pasted twice; no assistant at all.

**UC6 — Voice (S8)**, **UC7 — Share and publish (S9)**, **UC8 — Storyboard (S10)**
- Failures considered: obtaining the key; daily limit reached mid-batch; pull request needed to publish; approval forgotten.

---

## Phase 2 — Friction audit

Severity: **H** stops the user, **M** slows or confuses, **L** minor.

### 2.1 The impatient user

| ID | Sev | Where | Friction |
|---|---|---|---|
| I1 | H | UC1 | First screen is an empty "Tonight". Value needs: find Packs, find a pack, come back. |
| I2 | H | UC1 | A child profile (gender, background, language policy) is asked before anything is shown. |
| I3 | M | all | Five tabs. Mark and Sync are places the parent must remember to visit. |
| I4 | H | UC3 | Three inputs per item (result, help, response) × about 19 items. |
| I5 | M | UC5 | The paste path is 7–8 actions. The plan's "2 taps" target was wrong for it. |
| I6 | M | UC2 | Choosing between "diagnostic" and "practice" is the app's job, not the parent's. |
| I7 | M | UC6 | A separate Test button; waiting while clips are generated. |
| I8 | L | UC8 | Approving beat by beat. |

### 2.2 The first-time, non-technical user

| ID | Sev | Where | Friction |
|---|---|---|---|
| N1 | H | UC1 | Tapping a `.slkpack` in WhatsApp does nothing unless the store-style app is installed. The web app cannot register a file type on phones. Dead end at the most important moment. |
| N2 | H | UC1 | The Android "unknown source" warning appears before the parent has seen any value. |
| N3 | H | UC5 | A fresh chat with an assistant knows nothing about the kit. A sync file means nothing to it. |
| N4 | H | all | Jargon on screen: pack, sync, recipe, component, evidence, support, barrier, registry. |
| N5 | M | UC4 | Folder paths for sources. |
| N6 | M | UC6 | Getting a Google AI Studio key. |
| N7 | M | UC4 | Errors shown as technical text; one bad item blocks the whole lesson. |
| N8 | M | UC7 | Publishing needs a pull request. |
| N9 | M | UC2 | A typed Arabic answer is marked wrong for a missing vowel mark or a different hamza. The child is discouraged and the record is false. |
| N10 | M | UC1 | "Update to open this pack" with no way forward. |
| N11 | M | UC3 | A parent schooled in another language cannot judge a handwritten Arabic answer against the key. |
| N12 | L | UC3 | "Sheet code" as a concept. |

### 2.3 The interrupted user

| ID | Sev | Where | Friction |
|---|---|---|---|
| X1 | H | UC2 | A session left half-way: nothing says whether it is saved or how it resumes. |
| X2 | H | UC2 | Missed days pile up; "Tonight" becomes a wall of overdue work. |
| X3 | H | all | Browsers can clear a site's storage, and phones get replaced. No backup or restore is specified. |
| X4 | M | UC5 | Request sent, reply never pasted: the child is stuck on the skill waiting for re-teaching. |
| X5 | M | UC3 | Marking stopped at item 9 of 19. |
| X6 | M | UC6 | Voice generation stops at the daily limit. |
| X7 | M | UC2 | The screen sleeps while the child copies from it into a notebook. |
| X8 | M | UC3 | Photos sent for marking; results arrive days later; the schedule has holes meanwhile. |
| X9 | M | UC2 | The child presses back or leaves child mode. |
| X10 | L | UC5 | The same reply pasted twice, or an old reply pasted. |

### 2.4 Practicality findings (not tied to one persona)

| ID | Sev | Finding |
|---|---|---|
| P1 | M | A lucky guess on a choice item can promote a skill to "secure". |
| P2 | M | Shared packs cannot know the child's gender, but Arabic addresses a girl and a boy differently. |
| P3 | M | The Android file must be reinstalled to get new components, so shared packs often hit N10. |
| P4 | L | Sharing a printable sheet from a phone to a print shop needs a PDF file, which the browser only makes through its print dialog. |

---

## Phase 3 — Redesign

### 3.1 Fixes

| Fixes | Mechanism | Cost |
|---|---|---|
| I1, I6 | **First screen is one question with three large buttons:** *I received a lesson* · *Find a lesson for my child's class* · *Make one with my assistant*. A built-in demo lesson sits under them. Opening any lesson shows a single **Start** button; the app decides that the first session is a first check. | low |
| I2, P2 | **Ask nothing first.** One question appears at the first **Start**: *بنت / ولد* (two buttons), because the app's own phrases depend on it. Grade comes from the lesson. Exam date is an optional chip on the home screen. Everything else in the profile is set by the assistant or never. Shared lessons write instructions in the first person («أُصَنِّفُ»), as schoolbooks do, so they fit every child. | low |
| I3 | **Three tabs: Home, Lessons, Progress.** Marking and the assistant exchange are *cards on Home* that appear only when there is something to do. Settings sit behind one icon. | low |
| I4, X5 | **Mark only what is wrong.** The sheet opens with every item listed beside its key. The parent taps the wrong ones (tap again for "half"), optionally a small *with help* chip, then **The rest are right**. Each tap is saved at once; a half-marked sheet reopens where it stopped. | low |
| N11, X8 | **Photo and quick mark together.** After photographing, the parent may still mark what they are sure of. Photographed items are "waiting" and do not block the schedule. The photo screen shows the picture with *Keep / Retake* and warns when it is dark or tiny (a brightness and size check, not text reading). | low |
| N1 | **A lesson is shared as a link first.** Community lessons: a short link with the lesson id. Private lessons without images: the whole lesson travels inside the link, compressed, after the `#` (that part is never sent to any server). Tapping it opens the page with "Add this lesson? **Start**". The file remains for lessons with images or audio, and for offline hand-over. | **medium.** Long links look odd and some apps may cut them; the app falls back to the file above a safe length. |
| N2 | **Open, don't install.** The main button everywhere is *Open* (the web page). *Install* is suggested after the second finished session. | none |
| N10, P3 | **One always-current core.** The page updates itself. The Android build is a thin shell around the same hosted core, cached for offline use, so new components arrive without reinstalling. | **medium.** The first launch needs a connection; decide this before building the shell. |
| N3 | **Every exchange carries its own instructions.** The text the app produces begins with ten plain lines: what this is, what to return, in what form. No skill has to be installed in the assistant for the three request kinds. The full skill package is only needed to author a lesson from sources. | low; about 1 KB per exchange |
| I5, X10 | **The fewest possible steps for paste:** *Send to my assistant* copies the text and opens the share sheet. When the parent returns, Home shows a large **Paste the answer** button. The reader ignores chat formatting around the content. A reply already applied is recognised by its id and ignored. Honest count: about six actions, no typing. | low |
| X4 | **Never blocked on the assistant.** While a re-teach request waits, the skill is practised with what exists (its fact card, then an easier format). The Home card stays until answered. | low |
| N7 | **Partial acceptance.** The loader repairs mechanical problems itself (digit style, missing ids, unknown keys). Valid items load; invalid ones are set aside. The parent sees "37 of 40 items ready. **Copy the fix request**" and can start immediately. | low |
| N5 | **One inbox.** On a laptop: one folder, `inbox/`, for every photo; the assistant sorts them. In a chat: attach the photos. The first message for the assistant is a **Copy** button on the *Make one* screen. | low |
| N9 | **Forgiving answers.** Typed answers are compared after removing vowel marks and unifying hamza, alef, ya and ta marbuta forms and spaces. Items may list alternatives (`{الماضي|ماضٍ}`). One letter off shows "almost: check the spelling" and allows another try. *My answer was right* asks the parent to confirm and is recorded as an override. Young children get tiles before typing. | low |
| X1, X9 | **Save after every item.** Reopening shows **Continue (4 left)**. At midnight the unfinished items return to the pool; nothing is marked failed. In child mode the back gesture does nothing; a 2-second hold on the corner icon leaves it. | low |
| X2 | **No backlog, ever.** Home always offers one session of about ten minutes, chosen by priority. Overdue counts are never shown. After a gap the title is *Welcome back*. | none |
| X3 | **Keep the history safe without an account.** The app asks the browser to keep its storage. Every exchange with the assistant is also a full backup. If neither an exchange nor a backup happened for 14 days, Home shows *Save a backup* (one tap, a file). Opening a backup on a new device offers *Restore*. The same file merges two parents' phones. | low |
| X7 | **Keep the screen awake** while a sheet is displayed in copybook mode. | none |
| N6, I7, X6 | **Voice in one paste.** The settings screen shows three pictured steps and a link straight to the key page. Pasting a key tests it automatically and plays a sentence. Clips are generated in the background, a session never waits for them, and an existing clip is never made twice. At the daily limit: "12 of 30 ready. The rest continue tomorrow." | low |
| N8 | **Offer to the community without git.** *Offer this lesson* opens a pre-filled issue form with the lesson attached; a maintainer or an automatic check turns it into a registry entry. | **medium.** Still needs a GitHub account. No way around it without a server. |
| N4, N12 | **Plain words on screen.** See 3.2. Sheet codes are only typed for a teacher's shared sheet; the parent's own sheets appear in a list. | none |
| I8 | **Approve all** on the storyboard, with per-beat changes optional. | none |
| P1 | **Guess-proof promotion.** A skill becomes secure on one produced or action answer, or on two selected answers in two different formats. | none |
| P4 | Sheet to a print shop: the print dialog's "Save as PDF", with a two-picture hint. The Android shell can make the file directly. | flagged, small |

### 3.2 Words the parent sees

| Inside the project | On screen (English · Arabic) |
|---|---|
| pack | Lesson · دَرس |
| sync | Send to my assistant / Paste the answer · أرسِل إلى مساعدي / ألصِق الجواب |
| recipe, diagnostic, remediation | never shown; the button is *Start* · اِبدأ |
| evidence, support | Alone / With help · وَحده / بمساعدة |
| barrier | never shown; the screen says what to practise |
| registry | Lessons from other families · دروس من عائلات أخرى |
| component | never shown |

### 3.3 Self-check: the same walk-throughs after the redesign

| Walk | Steps now | Remaining friction |
|---|---|---|
| Phone parent, lesson link in WhatsApp | tap link → **Start** → *بنت / ولد* → session | none found |
| Child session, interrupted by a call | return → **Continue (4 left)** | none found |
| Parent back after nine days | Home → *Welcome back* → one normal session | none found |
| Marking a 19-item sheet with 3 mistakes | open card → 3 taps → **The rest are right** | judging handwriting is still the parent's call; the photo path covers it |
| Exchange with a chat assistant | Send → choose app → send → copy reply → return → **Paste the answer** | about six actions. Cannot go lower without a server. It is needed only when a request exists |
| Exchange with a laptop assistant on the same Wi-Fi | **Scan** once, then tell the assistant "sync" | the laptop must be on |
| New phone | open the last backup or exchange file → **Restore** | a parent who never exchanged and ignored the reminder loses history |
| Voice | paste key → hears a sentence | getting the key is outside the app; three pictured steps |
| Offer a lesson to everyone | **Offer this lesson** → submit the form | needs a GitHub account |

No high or medium friction remains that can be removed without adding a server or accounts, which the plan rules out.

---

## Phase 4 — Plan update (summary)

Full text is in `master-feedback.md` (v5): the changelog at the top, the changed sections, and **section 15** for
acceptance criteria and state handling.

### 4.1 Changelog

| Change to the plan | Why (finding) |
|---|---|
| First screen is three buttons and a demo; one **Start** per lesson | I1, I6 |
| Profile reduced to one question at first Start; first-person instructions in shared lessons | I2, P2 |
| Five tabs become three; marking and the assistant exchange become Home cards | I3 |
| Marking is "tap the wrong ones, the rest are right" | I4, X5 |
| Lessons are shared as links first; the file is the fallback | N1 |
| *Open* is the main action; *Install* is suggested later | N2 |
| The Android build is a shell around the hosted core | N10, P3 |
| Every exchange carries its own instructions | N3 |
| Paste path redesigned; the "2 taps" target corrected to about six actions | I5 |
| A waiting re-teach never blocks practice | X4 |
| Partial acceptance of lessons; self-repair of mechanical errors | N7 |
| One `inbox/` folder for sources | N5 |
| Forgiving comparison of typed answers; parent override | N9 |
| Save after every item; resume; no backlog shown | X1, X2, X9 |
| Backup, restore and merge through the same private file | X3 |
| Screen stays awake in copybook mode | X7 |
| Voice: auto-test on paste, background generation, resume after the daily limit | N6, I7, X6 |
| *Offer this lesson* through an issue form | N8 |
| Guess-proof promotion rule | P1 |
| Plain words on screen | N4, N12 |

### 4.2 What was deliberately not changed

- No accounts, no server, no AI in the app. Several frictions (six-action exchange, GitHub account to publish) are the price, and the plan accepts it.
- The two-pen meaning is kept: help given is still recorded, but as one optional chip instead of a required field.
- Privacy rules are untouched: nothing about the child enters a lesson or a link.
