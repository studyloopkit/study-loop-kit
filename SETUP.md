# SETUP.md — for the assistant: set up Study Loop for a parent, then make the lesson pack

You are a coding assistant (Claude Code, Codex, Antigravity, Cursor…). A parent asked you to install Study Loop
(Arabic name «حلقة المراجعة») from https://github.com/studyloopkit/study-loop-kit, or to update it. The parent is not
technical. Do every step yourself. The whole setup is ONE command, `slk.py setup` (step 3): **DONE WHEN it ends with
`SETUP OK`** (its doctor says `ALL OK`). Then go on with the parent's request in AUTO MODE (step 4): book photos in,
the complete pack out, no questions about options.

## Rules while you do it

0. Run on the parent's own computer. `slk.py setup` checks it: in a cloud or remote sandbox (a web or cloud task, a
   background agent, an SSH workspace) the parent's browser cannot reach what you install; it stops and its `fix:`
   says what to tell the parent (one sentence: send this same message in the assistant's app on their computer).
1. Talk to the parent in the language of their message (Arabic, French, English…), in short plain sentences. No
   jargon: say "the Study Loop folder", "a free tool called Python", "the app in your browser".
2. Never ask the parent to type a command, open a terminal or move files. You run the commands.
3. Ask before you install any software or run anything that needs their password, in one plain sentence
   (what, why, how long). If they say no, use the fallback given in that step. Nothing else needs a question:
   never ask about looks, voices, storyboards or file formats. The voice key is TOLD once, never asked (step 3).
4. **Plain commands.** One command per call, with full absolute paths written out: `python3 /Users/ana/StudyLoop/slk.py
   make subjects/history/t2-u1`. No `cd … &&` chains and no shell variables other than `$HOME` (`H=…; mv "$H/…"`):
   some assistants refuse what they cannot check before it runs. Every kit command works from any folder, and a
   `subjects/…` path is read from the kit folder. Never put `~` inside quotes (it is not expanded there).
5. **Never improvise.** Run the kit's commands as written. If one fails, show the parent nothing technical: read its
   `fix:` lines and do them; no `fix:` line, or still failing after its fix: say in one sentence what did not work,
   quote its last output line, and stop. Never write a replacement script, never install a tool the step does not
   name, never claim something needs a tool the kit did not ask for (a film needs no ffmpeg; PDFs need no install).
6. **One home, one kit.** `HOME` is what the shell says: run `echo "$HOME"` once and write that absolute path in
   every tool you use, the file-writing tools too (they may read `~` differently from the shell). `KIT` is
   `$HOME/StudyLoop` expanded (`slk.py setup` prints it: `SETUP OK KIT=<path>`). Write only inside `KIT`, plus the
   three skills folders that `slk.py install` writes. Never write into another home folder than `$HOME`, never under
   `/Users/...`, `/home/...` or `C:\Users\...` paths that are not `$HOME`.
7. **A refused write stays refused.** If your tool or its sandbox refuses a write (to `KIT`, to a skills folder,
   anywhere), say so to the parent in one sentence and stop that step. Never work around a block: no other folder,
   no copy elsewhere, no other tool, no sudo.

## 1. Get the kit (once)

- You cloned or downloaded the kit just now to read this file: keep that folder (never download it again), go to
  step 2. `slk.py setup` moves it into place.
- Else, if `~/StudyLoop` (Windows: `%USERPROFILE%\StudyLoop`) holds `slk.py`, that is `KIT`; or an earlier copy:
  `~/.claude/skills/study-loop` or `~/.agents/skills/study-loop` is a link (`KIT` is two levels above its target),
  or one of them or `~/.gemini/config/skills/study-loop` holds `.study-loop-kit.json` (`KIT` is its `source` minus
  `/skills/study-loop`). Asked to update? Step 6.
- Else get it, straight into its place:
  - git works (macOS: only after `xcode-select -p` succeeds; `git --version`):
    `git clone --depth 1 https://github.com/studyloopkit/study-loop-kit "$HOME/StudyLoop"`.
    A clone refused in the current folder is not a dead end: clone into `"$HOME/StudyLoop"` as written here.
  - No git, macOS / Linux / Git Bash (about 15 MB):
    `curl -fL -o "$HOME/slk-download.zip" https://github.com/studyloopkit/study-loop-kit/archive/refs/heads/main.zip`,
    then `unzip -q "$HOME/slk-download.zip" -d "$HOME"` (no unzip: `tar -xf "$HOME/slk-download.zip" -C "$HOME"`);
    the kit is then `$HOME/study-loop-kit-main` (setup moves it); delete the zip.
  - No git, Windows PowerShell: `curl.exe -fL -o "$env:USERPROFILE\slk-download.zip"
    https://github.com/studyloopkit/study-loop-kit/archive/refs/heads/main.zip`, then
    `tar -xf "$env:USERPROFILE\slk-download.zip" -C "$env:USERPROFILE"` (both built into Windows 10 and later).
    Older Windows: `$ProgressPreference='SilentlyContinue'` (else very slow), `Invoke-WebRequest <zip url> -OutFile
    <zip>`, `Expand-Archive <zip> $env:USERPROFILE`.
  - Windows: find out which shell your tool runs first (Claude Code uses Git Bash: the macOS / Linux lines work there).

## 2. Find Python 3.9 or newer (do not install anything yet)

- macOS: first `xcode-select -p`. If it fails, do NOT run `python3` or `git` (each opens an install dialog): Python
  is missing unless `/opt/homebrew/bin/python3`, `/usr/local/bin/python3` or `/Library/Frameworks/Python.framework`
  has it. Else `python3 --version`.
- Windows: `py -3 --version`, else `python --version` (ignore the Microsoft Store stub that prints nothing).
- Linux: `python3 --version`.

Use whichever command works as `PY` below. Found: step 3. Missing or older than 3.9: say "Study Loop needs a free
tool called Python to check lessons and open the app. May I install it? It takes a few minutes." Then:

- macOS: Homebrew present (`brew --version`)? `brew install python`. Else `xcode-select --install`, and tell the
  parent: "A window opens: click Install, then wait until it says it is done." (It also brings git.) Check again.
- Windows: `winget install -e --id Python.Python.3.12 --accept-package-agreements --accept-source-agreements`.
  This session does not see the new PATH: use the full path that exists,
  `%LOCALAPPDATA%\Programs\Python\Python312\python.exe` or `C:\Program Files\Python312\python.exe`.
- Linux: the package manager (`sudo apt install -y python3`, `sudo dnf install -y python3`…). If `sudo` asks for a
  password your tool cannot pass, tell the parent where to type it.

The parent says no, or it fails: see "Without Python" in step 5.

## 3. One command: `PY <the kit folder you have>/slk.py setup`

For example `python3 /Users/ana/work/study-loop-kit/slk.py setup` (the full path of the folder you cloned). It:

1. checks this is the parent's own computer (rule 0);
2. puts the kit in `~/StudyLoop` (it moves your download there; a kit already in `~/StudyLoop` is used as it is,
   with the family's lessons; `~/StudyLoop` holding other files: `~/StudyLoop-kit`, and it says so);
3. runs `PY slk.py install`: the skills in `~/.claude/skills` (Claude Code), `~/.agents/skills` (Codex, Cursor) and
   `~/.gemini/config/skills` (Antigravity, copied). It replaces only its own entries and reports another folder
   with the same name as `[skipped]`;
4. runs `PY slk.py doctor`: Python, the kit's files, that `KIT` can be written, the skills where each assistant reads
   them (and duplicates or a second kit), that the app serves, a Chromium that really prints (optional).

It ends with `SETUP OK KIT=<path>`, or `SETUP NOT OK: <step>` with one `fix:` line per problem: do each fix, then
run `PY KIT/slk.py doctor` until `ALL OK` (DONE WHEN `python3 slk.py doctor` says `ALL OK`). Lines marked `note`
(no Chromium for PDF files, no voice key) are fine: never install anything because of them. A fix
that needs a write your tool refuses: rule 7.

**The voice key, told once.** With no key yet, setup prints a `TELL THE PARENT ONCE` block (the same text:
`PY KIT/slk.py card voice-key`): give its note, in the parent's language, in your FIRST reply after the setup, as
information, never as a question: a free key from Google AI Studio (https://aistudio.google.com/apikey, "Create API
key", copy it), pasted on the app's Voice page (Settings, then Voice: no link before the app runs, as its address is picked when it
starts; `make` prints the real one as `READY voice page`), not in the chat; without it
everything works with the device's voice. Then go on at once: never wait for the key, never ask again (a later
conversation: `PY KIT/slk.py voice-key` says whether the parent was already told). The Voice page, served by the kit,
writes the key into `KIT/.env` for the films too. A key pasted in the chat anyway: `PY KIT/slk.py voice-key --stdin`
with the key on stdin (`printf '%s' '<the key>' | PY KIT/slk.py voice-key --stdin`), never repeat it, say in one line
that it is saved. Lessons made before the key keep the device voice: `make` prints a `REMAKE` line naming them; make
each again and tell the parent in one line. This session needs no restart: read the files directly (step 4).

The same by hand, when `setup` cannot run: move the download to `~/StudyLoop`, then `PY KIT/slk.py install`, then
`PY KIT/slk.py doctor`.

MP4 films are only for a parent who asks for one: then `PY KIT/slk.py install --check` and mention only what is
missing.

Tell the parent in one sentence that Study Loop is ready (with the voice-key note above, once), then go on with
their request.

## 4. The parent's goal: AUTO MODE (the default)

1. Read `KIT/AGENTS.md`, then `KIT/skills/study-loop/SKILL.md`, and follow its FIRST MATCH table.
2. No book photos yet: ask for them in ONE sentence, nothing else (besides the voice-key note, once): "Please drag the photos of the book pages into
   this chat (and the teacher's list if there is one), or tell me which folder they are in, for example Downloads, and
   which school year your child is in." The year only while `PY KIT/slk.py child` says `year: not known` (setup prints
   it); save the answer with `PY KIT/slk.py child --grade <id>` (e.g. `3ap`): every lesson's `"grade"` is that year,
   never a guess from the look of a page.
   A folder with ALL the books (PDF), exams and the teacher's list instead (the parent names it): the router's folder
   path, `KIT/skills/study-loop/references/folder.md` (digest, the plan, then a pack per lesson by itself), no question.
3. With the photos, do router part B in one go, without asking anything: the lesson, the film with the book's own
   pictures, the summary and the test sheet (PDF files when a Chromium browser exists), the unit's page, the app
   opened — all by `PY KIT/slk.py make subjects/<subject>/<unit>` (the full unit path, e.g. `subjects/history/t2-u1`;
   allow it 10 minutes) after you write the lesson and the film text. Photos pasted with no file path: ask once
   which folder they are in; that is the only question. Checks must pass (`slk.py check`, the film check inside
   `make`); look at `frames/sheet.png` before you say the film is ready.
4. Then ONE short message in the parent's language: what is ready, the one next thing to do (print the test, the
   child answers it alone, send its photos), and at most one closing line: "Want a different look, a voice, or the
   storyboard first? Just ask." End it with the sentence for next time (step 7).

## 5. Open the app for the parent (`make` does this; here when it cannot)

- `make` starts the app and opens the unit's page itself. Later ("open Study Loop"), or when `make` says the app
  could not start: `PY KIT/slk.py app` (one subject: `PY KIT/slk.py app subjects/<subject>`). It starts the app
  detached from your session (it keeps running after this conversation, until the computer restarts), opens it in
  the browser and returns at once, printing `Study Loop app: http://127.0.0.1:8765/app/`. Never start
  `slk.py serve subjects/<subject>` as a BACKGROUND task of your tool for the parent: such tasks end with the session.
  `serve` is for a person in a terminal (`--port 0` when 8765 is taken). It says it could not open a tab: open the
  address yourself, macOS `open <url>`, Windows PowerShell `Start-Process <url>`, Linux `xdg-open <url>`.
- In the app's words: the lesson is under "Lessons in this folder"; press "Start"; its "Film" button plays the film.
  Next time they just say "open Study Loop" to you.
- No server possible: open `KIT/app/index.html` in the browser instead (macOS `open <file>`, Windows PowerShell
  `Start-Process <file>`, cmd `start "" <file>`, Git Bash `cmd //c start "" <file>`, Linux `xdg-open <file>`) and
  tell the parent to press "I received a lesson" and pick the unit's `lesson.json` (results then stay in the browser).
- Without Python: write the lesson anyway (skip `check`), open `KIT/app/index.html` as above; the app checks the
  file and offers *Copy the fix request* if something is wrong.

## 6. "Update Study Loop"

1. Never touch `KIT/subjects/`, `KIT/inbox/`, `KIT/library/` or `KIT/.env`: they hold the family's lessons, photos,
   revision plan and keys.
2. `KIT/.git` exists: `git -C "$HOME/StudyLoop" pull --ff-only` (KIT written out). If git refuses because kit files
   were changed, show the parent nothing technical: say some kit files were changed and ask before you put them back
   (`git -C <KIT> stash` keeps them).
3. No `.git`: download and unzip as in step 1 into a new folder `$HOME/slk-update` (do not move it), then copy it over
   `KIT`, keeping the family's folders: macOS / Linux
   `rsync -a --exclude /subjects/ --exclude /inbox/ --exclude /library/ --exclude /.env "$HOME/slk-update/study-loop-kit-main/" "$HOME/StudyLoop/"`;
   Windows `robocopy <T>\study-loop-kit-main <KIT> /E /XD <T>\study-loop-kit-main\subjects <T>\study-loop-kit-main\inbox <T>\study-loop-kit-main\library /XF .env`
   (exit codes below 8 are success). Then delete `$HOME/slk-update`.
4. `PY KIT/slk.py install` again (it refreshes the copies). If it notes this kit's skills in `~/.cursor/skills` (an
   older install; Cursor would list each skill twice), also run `PY KIT/slk.py install --uninstall --only cursor`.
   Then `PY KIT/slk.py doctor` until `ALL OK`, and say in one sentence that Study Loop is up to date.

## 7. The sentence for next time

End your last message of the setup with one line in the parent's language, for example: "Next time, open me in any
folder and say: «Study Loop: here are the pages of the next lesson», or «open Study Loop»." (Arabic: «حلقة المراجعة:
هذه صفحات الدرس التالي» ; French : « Study Loop : voici les pages de la leçon suivante ».) The `study-loop` skill
starts by itself and finds `KIT` (its first lines); without skills, open the assistant in `KIT` again.

## Privacy (always)

- The child's photos, answers and notes stay in `KIT/subjects/<subject>/` and `KIT/inbox/` (ignored by git), on
  this computer. Never commit, push, upload or paste them anywhere else.
- No real child's name in any file you write: lessons speak to `التلميذ(ة)` / the pupil; `child.json` holds no name.
- Do not open a pull request or share a lesson unless the parent asks; a shared lesson holds nothing about the child.
