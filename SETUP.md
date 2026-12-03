# SETUP.md — for the assistant: set up Study Loop for a parent, then help with a lesson

You are a coding assistant (Claude Code, Codex, Antigravity, Cursor…). A parent asked you to install Study Loop
(Arabic name «حلقة المراجعة») from https://github.com/studyloopkit/study-loop-kit, or to update it. The parent is not
technical. Do every step yourself.

## Rules while you do it

0. First check that you run on the parent's own computer. In a cloud or remote sandbox (a web or cloud task, a
   background agent, a remote or SSH workspace; signs: Linux with no desktop (`$DISPLAY` / `$WAYLAND_DISPLAY`
   empty), `/.dockerenv`, `SSH_CONNECTION` or `CLAUDE_CODE_REMOTE` set) the parent's browser cannot reach what you
   install: stop and say in one sentence to send this same message in the assistant's app on their computer.
1. Talk to the parent in the language of their message (Arabic, French, English…), in short plain sentences. No
   jargon: say "the Study Loop folder", "a free tool called Python", "the app in your browser".
2. Never ask the parent to type a command, open a terminal or move files. You run the commands.
3. Ask before you install any software or run anything that needs their password, in one plain sentence
   (what, why, how long). If they say no, use the fallback given in that step.
4. If your tool asks the parent to approve a command (a download, writing outside this folder, a sandbox), say
   first in plain words what it does and why. A download fails: try once more; still failing, say the internet
   connection seems down and offer to try later.
5. Work in the kit folder (`KIT` below) with absolute paths: `KIT` is e.g. `$HOME/StudyLoop`, expanded, and
   `"$KIT"` below means that path (never put `~` inside quotes: it is not expanded there). Do not change files
   outside `KIT`, except the skills folders that `slk.py install` writes in step 5.

## 1. Find or choose the kit folder (`KIT`)

- You cloned or downloaded the kit just now to read this file: never download it again. If `~/StudyLoop`
  (Windows: `%USERPROFILE%\StudyLoop`) already holds `slk.py`, use that and delete your download; else move your
  download to `~/StudyLoop` (if that name is free) and use it.
- Else the folder you are in holds `slk.py` and `SETUP.md`: that is `KIT`.
- Else `~/StudyLoop` (Windows: `%USERPROFILE%\StudyLoop`) holds `slk.py`: that is `KIT`.
- Else an earlier copy: `~/.claude/skills/study-loop` or `~/.agents/skills/study-loop` is a link (`KIT` is two
  levels above its target), or one of them or `~/.gemini/config/skills/study-loop` holds `.study-loop-kit.json`
  (`KIT` is its `source` minus `/skills/study-loop`). Never make a second copy (its skills would be skipped).
- Found one and asked to update? Go to step 8.
- Else `KIT` is `~/StudyLoop` (Windows: `%USERPROFILE%\StudyLoop`), a new folder. Do not ask where to put it.
  It exists without `slk.py` (an unfinished download, or the parent's own folder): empty, remove it; else use
  `~/StudyLoop-kit` and tell the parent the folder's name in one sentence.

## 2. Find Python 3.9 or newer (do not install anything yet)

- macOS: first `xcode-select -p`. If it fails, do NOT run `python3` or `git` (each opens an install dialog): Python
  is missing unless `/opt/homebrew/bin/python3`, `/usr/local/bin/python3` or `/Library/Frameworks/Python.framework`
  has it. Else `python3 --version`.
- Windows: `py -3 --version`, else `python --version` (ignore the Microsoft Store stub that prints nothing).
- Linux: `python3 --version`.

Use whichever command works as `PY` below. Missing or older than 3.9: step 3. Found: step 4.

## 3. Install Python (only with the parent's OK)

Say: "Study Loop needs a free tool called Python to check lessons and open the app. May I install it? It takes a
few minutes." Then:

- macOS: Homebrew present (`brew --version`)? `brew install python`. Else `xcode-select --install`, and tell the
  parent: "A window opens: click Install, then wait until it says it is done." (It also brings git.) Check again.
- Windows: `winget install -e --id Python.Python.3.12 --accept-package-agreements --accept-source-agreements`.
  This session does not see the new PATH: use the full path that exists,
  `%LOCALAPPDATA%\Programs\Python\Python312\python.exe` or `C:\Program Files\Python312\python.exe`.
- Linux: the package manager (`sudo apt install -y python3`, `sudo dnf install -y python3`…). If `sudo` asks for a
  password your tool cannot pass, tell the parent where to type it.

The parent says no, or it fails: go on with step 4, skip step 5, and see "Without Python" in step 7.

## 4. Get the kit (skip if `KIT` already holds `slk.py`)

Windows: find out which shell your tool runs first (Claude Code uses Git Bash: the macOS / Linux lines work there).

- git works (macOS: only after `xcode-select -p` succeeds; `git --version`):
  `git clone --depth 1 https://github.com/studyloopkit/study-loop-kit "$KIT"`
- No git, macOS / Linux / Git Bash (about 15 MB): `T=$(mktemp -d)`, then
  `curl -fL -o "$T/slk.zip" https://github.com/studyloopkit/study-loop-kit/archive/refs/heads/main.zip`,
  `unzip -q "$T/slk.zip" -d "$T"` (no unzip: `tar -xf "$T/slk.zip" -C "$T"`) and
  `mv "$T/study-loop-kit-main" "$KIT"`.
- No git, Windows PowerShell: `$T = Join-Path $env:TEMP ("slk-" + [guid]::NewGuid()); mkdir $T`, then
  `curl.exe -fL -o "$T\slk.zip" https://github.com/studyloopkit/study-loop-kit/archive/refs/heads/main.zip`,
  `tar -xf "$T\slk.zip" -C $T` (both built into Windows 10 and later) and
  `Move-Item "$T\study-loop-kit-main" "$KIT"`. Older Windows: `$ProgressPreference='SilentlyContinue'`
  (else very slow), `Invoke-WebRequest <zip url> -OutFile "$T\slk.zip"`, `Expand-Archive "$T\slk.zip" $T`.

Check: `KIT/slk.py` and `KIT/AGENTS.md` exist.

## 5. Make the skills available to every assistant on this computer

From `KIT`: `PY slk.py install`. It links the skills into `~/.claude/skills` (Claude Code), `~/.agents/skills`
(Codex, Cursor) and copies them into `~/.gemini/config/skills` (Antigravity). It replaces only its own entries and
reports any other folder with the same name as `[skipped]` (leave it; exit code 1 then is not a failure).
An assistant with no skills folder still works: opened in `KIT`, it reads `AGENTS.md` (Claude Code: `CLAUDE.md`).
This session does not need a restart: read the files directly (step 6).

Optional tools (only if the parent wants MP4 films): `PY slk.py install --check`, and mention only what is missing
for what they asked.

Tell the parent in one sentence that Study Loop is ready, then go on with their request.

## 6. Help with the parent's goal

1. Read `KIT/AGENTS.md`, then `KIT/skills/study-loop/SKILL.md`, and follow it (part B for a new lesson).
2. Ask for the book: "Please drag the photos of the book pages into this chat (and the teacher's list if there is
   one), or tell me which folder they are in, for example Downloads." Photos in a folder: copy them into
   `KIT/subjects/<subject>/sources/book/`. Photos only in the chat: read them there; no copy needed.
   Files the app saved (a `.slksync` from *Send to my assistant*): the same; the router's part A answers them.
3. Write the lesson to `KIT/subjects/<subject>/lesson.json` (`<subject>`: a short ASCII name such as `history`),
   run `PY slk.py check <file>` until `OK`.

## 7. Open the app for the parent

- Start `PY slk.py serve subjects/<subject>` from `KIT` in the BACKGROUND (it runs until stopped). It prints
  `Study Loop app: http://127.0.0.1:8765/app/`. "cannot listen", or 8765 already answers but its
  `/api/lessons` does not list this lesson (an older one still runs): add `--port 0`, use the address it prints.
- Open that address in the browser yourself: macOS `open <url>`, Windows PowerShell `Start-Process <url>`
  (cmd: `start "" <url>`; Git Bash: `cmd //c start "" <url>`), Linux `xdg-open <url>`. Check it answers: fetch
  `<url>` (or `http://127.0.0.1:<port>/app/api.json`).
- Tell the parent in one or two sentences what to do, in the app's words: the lesson is under "Lessons in this
  folder"; press "Start"; "Practice sheet" prints a sheet. Then offer the next steps of the router (film, summary
  page, marking photos of an answered sheet). Add: the app stays open while this conversation is open; next
  time they just say "open Study Loop" to you.
- Your tool cannot keep a process running: open `KIT/app/index.html` in the browser instead and tell the parent to
  press "I received a lesson" and pick `KIT/subjects/<subject>/lesson.json` (results then stay in the browser).
- Without Python: write the lesson anyway (skip `check`), open `KIT/app/index.html` as above; the app checks the
  file and offers *Copy the fix request* if something is wrong.

Next time the parent opens the assistant in any folder and asks (for example "open Study Loop", "mark this
sheet"): the `study-loop` skill starts and finds `KIT` itself (its first lines); without skills, work in `KIT` again.

## 8. "Update Study Loop"

1. Never touch `KIT/subjects/`, `KIT/inbox/` or `KIT/.env`: they hold the family's lessons, photos and keys.
2. `KIT/.git` exists: `git -C "$KIT" pull --ff-only`. If git refuses because kit files were changed, show the parent
   nothing technical: say some kit files were changed and ask before you put them back (`git stash` keeps them).
3. No `.git`: download and unzip as in step 4 into a new temporary folder `T` (do not move it), then copy it over
   `KIT`, keeping the family's folders: macOS / Linux
   `rsync -a --exclude /subjects/ --exclude /inbox/ --exclude /.env "$T/study-loop-kit-main/" "$KIT/"`; Windows
   `robocopy "$T\study-loop-kit-main" "$KIT" /E /XD "$T\study-loop-kit-main\subjects" "$T\study-loop-kit-main\inbox" /XF .env`
   (exit codes below 8 are success).
4. `PY slk.py install` again (it refreshes the copies). If it notes this kit's skills in `~/.cursor/skills` (an
   older install; Cursor would list each skill twice), also run `PY slk.py install --uninstall --only cursor`.
   Then say in one sentence that Study Loop is up to date.

## Privacy (always)

- The child's photos, answers and notes stay in `KIT/subjects/<subject>/` and `KIT/inbox/` (ignored by git), on
  this computer. Never commit, push, upload or paste them anywhere else.
- No real child's name in any file you write: lessons speak to `التلميذ(ة)` / the pupil; `child.json` holds no name.
- Do not open a pull request or share a lesson unless the parent asks; a shared lesson holds nothing about the child.
