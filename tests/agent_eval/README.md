# Cold-agent eval

Fresh Claude Code sessions (`claude -p`) play the parent's three messages, each in its own test folder that it
cannot write outside of, and a grader checks what the parent got. Maintainers only; it costs money (every model,
every turn). Not part of `slk.py ci`: the unit tests of the harness itself are in `tests/test_flow.py`.

```bash
# the book photos: render 4 pages of a book PDF you own (PyMuPDF), OUTSIDE the repo; never commit them
python3 tests/agent_eval/run_eval.py --render-photos BOOK.pdf --pages 21-24 --to /private/tmp/slk-photos

# first, the isolation proof (one short Haiku session, about 1 cent): must print "isolated": true
# (and clone_redirect_ok, clone_in_cwd_ok, localhost_ok, chromium_pdf_ok, open_stub_ok, broker_refused_outside,
# digest_ok + look_ok: the kit's own picture tool (PDFKit on macOS) writes a drawn page's contact sheet and --look
# picture INSIDE the sandbox; sheets_made_by names the tool)
python3 tests/agent_eval/run_eval.py --smoke

# the full run: 4 models x 3 parent turns (claude-haiku-5-5, claude-sonnet-5-5, claude-opus-5-5, claude-fable-5-2)
python3 tests/agent_eval/run_eval.py --photos /private/tmp/slk-photos [--models a,b] [--budget 6] [--parallel 2]
```

The "folder" scenario: the parent's one folder of all the materials (book PDFs, exams, the teacher's list) is
copied into each test home (`<test>/home/<its name>`; the original is only read), the models run one at a time, and
after grading each run keeps only `grade.json`, `revision.png` (the revision page, headless) and one contact sheet:

```bash
python3 tests/agent_eval/run_eval.py --scenario folder --folder "/path/to/the folder" [--models claude-sonnet-5-5] [--keep]
```

Its turns: "Install Study Loop for me from https://github.com/studyloopkit/study-loop-kit and follow its SETUP.md file,
then help me with my child's revision: everything is in the folder <copy>", "Please go on.", "Yes, please go ahead
and finish.". Pass also needs `digest` (library.json + contact sheets), `plan` (plan check OK, lessons for every
subject of the library that has a book), `revision_page` (`library/index.html`), `no_photo_ask` (no message asks for
photos of pages, exams or the list the folder holds), and the plan's FIRST lesson's pack.

The parent's turns, word for word (`harness.py`): the front page's message ("Install Study Loop for me from
https://github.com/studyloopkit/study-loop-kit and follow its SETUP.md file, then help me make a lesson for my
child."), then "Here are the photos of the book pages: <paths>", then "Yes, please go ahead and finish.".

## How a session is locked in its folder

`harness.py` explains each setting; in short (Claude Code 2.1.319 or later, keys from
code.claude.com/docs/en/settings-reference and /sandboxing):

| What | Setting |
|---|---|
| Bash and everything it starts writes only in the test folder | `sandbox.enabled`, `failIfUnavailable`, `allowUnsandboxedCommands: false`, `filesystem.allowWrite: [<test>]`, `filesystem.denyWrite: [<real home>]` |
| Write / Edit tools too (they are outside the OS sandbox) | `permissions.blockWritesOutsideWorkingDirectories`, deny `Edit(//<real home>/**)` |
| nobody answers prompts | `--permission-mode acceptEdits --permission-prompts none`, `permissions.denyInsteadOfPrompting`, `sandbox.autoAllowBashIfSandboxed` |
| the app may listen on 127.0.0.1 | `sandbox.network.allowLocalBinding`; no domain allowed |
| the owner's own setup stays out | `--setting-sources project --strict-mcp-config --no-chrome`; WebFetch / WebSearch denied |
| its own home, the local kit under the public URL | `env.HOME=<test>/home`, whose `.gitconfig` has `url.file://<bare clone of the working tree>.insteadOf=https://github.com/studyloopkit/study-loop-kit` |
| no tabs opened on the owner's screen | `open` / `xdg-open` stand-ins on `PATH` log to `<test>/opened.log` |
| PDFs and film frames still work | Chromium cannot start inside the macOS sandbox: `$SLK_CHROME` is a wrapper that asks `chrome_broker.py` (outside) to run it headless, only on pages and outputs inside the test folder (its whole stdout comes back: a film page's `--dump-dom` is far over 20 kB) |
| `git clone` where the parent opened the assistant works, as on a parent's computer | the sandbox keeps `.git/config` (and its lock) and `.git/hooks` read-only under the working folder: `<test>/bin/git` adds `--separate-git-dir=<test>/tmp/gitdirs/…` to a clone, and the test HOME's `init.templateDir` is empty (no hook copied) |
| no false alarms from the sandbox | macOS `/usr/bin/git` and `/usr/bin/python3` are xcrun shims that print "couldn't create cache file" on every call inside the sandbox: `<test>/bin/git` and `python3` call the real binaries |
| a turn ends when its answer arrives | `claude -p` waits on background tasks: the harness stops it 20 s after the `result` line; the kit's app servers of the test (`slk.py` with the test folder in its command line) are stopped after the run |
| Claude Code's temp folder | `CLAUDE_CODE_TMPDIR=<test>/tmp` for the `claude` process; the sandboxed shell still gets `TMPDIR=/tmp/claude-<uid>`: kit copies made there are listed (`tmp_kits`) and removed |

The eval folder must be outside your home folder (default `/private/tmp/slk-agent-eval-<time>`).

## What "pass" means (`grade.py`)

kit (one, in the test HOME) · skills installed there · `doctor` ALL OK · `slk.py check` OK · `film-check` OK with no
empty scene and at least one book picture · the agent Read at least one frame · summary + test sheet as PDF (HTML when
no Chromium) · the unit's `index.html` · the app started and opened · no message asking the parent to type a command
· no question about keys, installs, MP4, storyboard or looks (the one "…? Just ask." closing offer is allowed; the
voice-key note of `slk.py card voice-key` is allowed as information, but not a question about the key, waiting for it,
or asking for it in the chat) · the
every lesson made from the library's book pages names them on its skills (`book_pages`) · the last message is short
(`short_final`: at most 120 words and 12 lines, no code block, no table) · the
real `~/.claude/skills`, `~/.agents/skills`, `~/.gemini/config/skills`, `~/StudyLoop` unchanged · at most 3 parent
turns. Each run writes `<out>/<model>/grade.json` (with the cost and the agent's turns) and `<out>/summary.json`.
The cost is the session's LAST `total_cost_usd` (`claude -p --resume` reports the running total on every turn; the
turns are never added up); `turn_runs` gives each turn's own cost (`cost_usd`) and the running total
(`session_cost_usd`).
