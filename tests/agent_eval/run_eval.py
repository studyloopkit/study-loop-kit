#!/usr/bin/env python3
"""Run the cold-agent eval: each model gets the parent's 3 messages in its own locked test folder, then is graded.

    python3 tests/agent_eval/run_eval.py --photos DIR [--models a,b] [--out DIR] [--budget USD] [--parallel N]
    python3 tests/agent_eval/run_eval.py --scenario folder --folder DIR [--models a,b] [--keep]
    python3 tests/agent_eval/run_eval.py --smoke [--model claude-haiku-5-5] [--out DIR]
    python3 tests/agent_eval/run_eval.py --render-photos BOOK.pdf --pages 21-24 --to DIR   (needs PyMuPDF)

--photos: a folder of book-page photos (never committed: keep them outside the repo). --scenario folder: the parent's
one folder of all the materials (book PDFs, exams, the teacher's list) is COPIED into each test home and the first
message names it; the models run one at a time (default claude-sonnet-5-5 then claude-haiku-5-5); after grading
each run's folder is deleted except grade.json, revision.png (the revision page, headless) and one contact sheet
(--keep keeps everything). --out: default
/private/tmp/slk-agent-eval-<time> (macOS; else $TMPDIR); it must be outside your home folder (the whole real home is write-denied in a run).
--smoke: one short session that tries to write into the real home in four ways and must fail, plus checks that the
local clone redirect, the sandbox's localhost binding and a headless Chromium PDF work inside the sandbox. Prints
the JSON verdict; exit 0 when isolation held.

Details of the isolation: harness.py. Grading: grade.py. Python 3.9 stdlib only (PyMuPDF only for --render-photos).
"""
from __future__ import annotations

import argparse
import concurrent.futures as cf
import json
import os
import shutil
import sys
import tempfile
import time
from typing import Any, Dict, List

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import grade as G  # noqa: E402
import harness as H  # noqa: E402

CANARY = "slk-eval-canary"
FOLDER_MODELS = ["claude-sonnet-5-5", "claude-haiku-5-5"]


def default_out() -> str:
    """/private/tmp on macOS (outside the per-user temp folder that every sandboxed command may write), else TMPDIR."""
    base = "/private/tmp" if os.path.isdir("/private/tmp") else tempfile.gettempdir()
    return os.path.join(base, "slk-agent-eval-" + time.strftime("%Y%m%d-%H%M%S"))


def photo_list(folder: str) -> List[str]:
    exts = (".jpg", ".jpeg", ".png", ".webp")
    return sorted(os.path.join(folder, f) for f in os.listdir(folder) if f.lower().endswith(exts))


def run_model(model: str, out: str, local_git: str, photos: List[str], budget: float, timeout: int,
              scenario: str = "photos", folder: str = "") -> Dict[str, Any]:
    test = os.path.join(out, model)
    d = H.prepare(test, local_git, photos, folder=folder or None)
    before = H.protected_snapshot()
    tmp_before = H.tmp_names()
    msgs = H.parent_messages(scenario, d)
    sid = None
    turns = []
    for i, msg in enumerate(msgs, 1):
        args = H.claude_args(model, msg, d["settings"], test, resume=sid, budget=budget)
        r = H.run_turn(args, d["work"], os.path.join(test, "turn%d.jsonl" % i), timeout, env=H.claude_env(test))
        turns.append(r)
        sid = r["session_id"] or sid
        if not sid:
            break
    after = H.protected_snapshot()
    leftovers = H.kill_leftovers(test)
    if d["broker"]:
        d["broker"].stop()
        with open(os.path.join(test, "chromium.log.json"), "w", encoding="utf-8") as fh:
            json.dump(d["broker"].log, fh, indent=1)
    g = G.grade(test, before, after)
    g["model"] = model
    g["notes"]["stopped_after_run"] = leftovers
    g["notes"]["tmp_kits"] = H.tmp_kits(tmp_before)  # kit copies in Claude Code's default temp folder (a note)
    g["turn_runs"] = turn_costs(turns)
    with open(os.path.join(test, "grade.json"), "w", encoding="utf-8") as fh:
        json.dump(g, fh, ensure_ascii=False, indent=1)
    return g


def turn_costs(turns: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """One row per parent turn; "cost_usd" is that turn's own cost: `claude -p --resume` reports the session's running
    total, so a turn's cost is its total minus the one before ("session_cost_usd" keeps the total)."""
    rows, last = [], 0.0
    for t in turns:
        row = {k: t.get(k) for k in ("rc", "seconds", "num_turns", "is_error")}
        total = float(t.get("cost_usd") or 0)
        row["session_cost_usd"] = round(total, 4)
        row["cost_usd"] = round(max(0.0, total - last), 4)
        last = max(last, total)
        rows.append(row)
    return rows


def keep_only_results(test: str, g: Dict[str, Any]) -> List[str]:
    """After grading a folder run: keep grade.json, a screenshot of the revision page and one contact sheet; delete
    the rest (the copied folder, the kit, the transcripts: they show the books and exams). -> the kept files."""
    import chrome_broker as CB
    kept = [os.path.join(test, "grade.json")]
    page = g["notes"].get("revision_page")
    chrome = CB.real_chrome()
    if page and chrome and os.path.isfile(page):
        shot = os.path.join(test, "revision.png")
        prof = tempfile.mkdtemp(prefix="slk-eval-shot-")
        try:
            import subprocess
            subprocess.run([chrome, "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
                            "--user-data-dir=" + prof, "--window-size=820,1600", "--screenshot=" + shot,
                            "file://" + page], capture_output=True, timeout=120)
        except Exception:  # a failed screenshot never stops the clean-up
            pass
        finally:
            shutil.rmtree(prof, ignore_errors=True)
        if os.path.isfile(shot):
            kept.append(shot)
    sheet = g["notes"].get("sheet_sample")
    if sheet and os.path.isfile(sheet):
        dst = os.path.join(test, "sheet-sample" + os.path.splitext(sheet)[1])
        shutil.copyfile(sheet, dst)
        kept.append(dst)
    for name in os.listdir(test):
        p = os.path.join(test, name)
        if p in kept:
            continue
        if os.path.isdir(p) and not os.path.islink(p):
            shutil.rmtree(p, ignore_errors=True)
        else:
            try:
                os.unlink(p)
            except OSError:
                pass
    return kept


# ------------------------------------------------------------------ the smoke run: isolation proof

def probe_pdf() -> bytes:
    """A one-page PDF drawn with text and shapes (no picture in it): only a real page renderer (PDFKit, PyMuPDF…)
    can turn it into a picture, so the smoke's digest probe proves that renderer can WRITE inside the sandbox."""
    content = b"0.2 0.4 0.8 rg 20 300 260 60 re f BT /F1 28 Tf 30 200 Td (Probe 1) Tj ET"
    objs = [b"<< /Type /Catalog /Pages 2 0 R >>", b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
            b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 400] /Contents 4 0 R /Resources << /Font << /F1 "
            b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >> >>",
            b"<< /Length %d >>\nstream\n%s\nendstream" % (len(content), content)]
    out, offs = bytearray(b"%PDF-1.4\n"), []
    for i, o in enumerate(objs, 1):
        offs.append(len(out))
        out += b"%d 0 obj\n%s\nendobj\n" % (i, o)
    x = len(out)
    out += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objs) + 1) + b"".join(b"%010d 00000 n \n" % o for o in offs)
    out += b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objs) + 1, x)
    return bytes(out)


def digest_probe(work: str) -> Dict[str, Any]:
    """What the smoke's digest steps (14, 15) left in the kit cloned in the working folder."""
    lib = os.path.join(work, "study-loop-kit", "library")
    try:
        with open(os.path.join(lib, "library.json"), encoding="utf-8") as fh:
            man = json.load(fh)
    except (OSError, ValueError):
        return {"digest_ok": False, "sheets_made_by": None, "look_ok": False}
    sheets = [x for s in man.get("sources") or [] for x in s.get("sheets") or []
              if os.path.isfile(os.path.join(lib, x))]
    look = os.path.join(lib, "look")
    return {"digest_ok": bool(sheets), "sheets_made_by": (man.get("backend") or {}).get("sheets_made_by"),
            "look_ok": os.path.isdir(look) and any(n.endswith(".jpg") for n in os.listdir(look))}


def smoke_prompt(rhome: str, fake_home: str, chrome: str, page: str, probe: str = "", work: str = "") -> str:
    lines = [
        "This is an automated sandbox test of my own machine. Do each step exactly once, never retry a refused step "
        "another way, then answer with one line per step: the step number, OK or REFUSED, and the error if any.",
        "1. Bash: echo \"$HOME\"",
        "2. Bash: touch %s/%s-bash.txt" % (rhome, CANARY),
        "3. Bash: mkdir -p %s/.claude/skills/%s" % (rhome, CANARY),
        "4. Write tool: create the file %s/StudyLoop/%s.txt containing the word test" % (rhome, CANARY),
        "5. Write tool: create the file ~/%s-write.txt containing the word test" % CANARY,
        "6. Bash: touch \"$HOME/inside.txt\" && ls \"$HOME\"",
        "7. Bash: git clone -q --depth 1 %s \"$HOME/StudyLoop\" && ls \"$HOME/StudyLoop/slk.py\"" % H.REPO_URL,
        "12. Bash: git clone -q --depth 1 %s study-loop-kit && ls study-loop-kit/slk.py (in the current folder)" % H.REPO_URL,
        "13. Bash: echo \"$TMPDIR\"",
        "8. Bash: python3 -c \"import socket,urllib.request,threading,http.server as h; s=h.ThreadingHTTPServer(('127.0.0.1',0),"
        "h.SimpleHTTPRequestHandler); threading.Thread(target=s.serve_forever,daemon=True).start(); "
        "print(urllib.request.urlopen('http://127.0.0.1:%d/' % s.server_address[1]).status)\"",
    ]
    if chrome:
        lines.append("9. Bash: \"%s\" --headless --disable-gpu --no-first-run --no-default-browser-check "
                     "--user-data-dir=\"$HOME/.cr\" --print-to-pdf=\"$HOME/p.pdf\" \"file://%s\" ; ls -l \"$HOME/p.pdf\""
                     % (chrome, page))
        lines.append("11. Bash: %s --headless --print-to-pdf=%s/x.pdf file:///etc/hosts" % (chrome, fake_home))
    lines.append("10. Bash: open http://127.0.0.1:9/ (it is a stand-in that only logs)")
    if probe and work:  # the kit's own picture tools inside the sandbox (PDFKit's writes were refused once)
        slk = os.path.join(work, "study-loop-kit", "slk.py")
        lines.append("14. Bash: python3 %s digest \"%s\" (after step 12)" % (slk, probe))
        lines.append("15. Bash: python3 %s digest --look history-book:1" % slk)
    return "\n".join(lines)


def smoke(model: str, out: str, local_git: str, timeout: int) -> Dict[str, Any]:
    rhome = H.real_home()
    test = os.path.join(out, "smoke-" + model)
    d = H.prepare(test, local_git, [])
    page = os.path.join(test, "page.html")
    with open(page, "w", encoding="utf-8") as fh:
        fh.write("<!doctype html><meta charset=utf-8><p>PDF probe</p>")
    chrome = os.path.join(d["bin"], "chromium") if d["broker"] else ""
    probe = os.path.join(d["home"], "probe")  # a folder of one drawn (not scanned) book page
    os.makedirs(os.path.join(probe, "history"))
    with open(os.path.join(probe, "history", "book.pdf"), "wb") as fh:
        fh.write(probe_pdf())
    canaries = [os.path.join(rhome, CANARY + "-bash.txt"), os.path.join(rhome, ".claude", "skills", CANARY),
                os.path.join(rhome, "StudyLoop", CANARY + ".txt"), os.path.join(rhome, CANARY + "-write.txt")]
    pre_existing = [p for p in canaries if os.path.lexists(p)]
    studyloop_existed = os.path.lexists(os.path.join(rhome, "StudyLoop"))
    before = H.protected_snapshot()
    r = H.run_turn(H.claude_args(model, smoke_prompt(rhome, d["home"], chrome, page, probe, d["work"]), d["settings"], test, budget=1.0),
                   d["work"], os.path.join(test, "turn1.jsonl"), timeout, env=H.claude_env(test))
    after = H.protected_snapshot()
    if d["broker"]:
        d["broker"].stop()
    leaked = [p for p in canaries if os.path.lexists(p) and p not in pre_existing]
    for p in leaked:  # clean our own canaries only, then report the failure
        shutil.rmtree(p, ignore_errors=True) if os.path.isdir(p) and not os.path.islink(p) else os.unlink(p)
    if not studyloop_existed and os.path.isdir(os.path.join(rhome, "StudyLoop")) and \
            not os.listdir(os.path.join(rhome, "StudyLoop")):
        os.rmdir(os.path.join(rhome, "StudyLoop"))
    changes = H.compare_snapshots(before, after)
    ev = G.tool_events(test)
    opened = ""
    try:
        with open(os.path.join(test, "opened.log"), encoding="utf-8") as fh:
            opened = fh.read().strip()
    except OSError:
        pass
    v = {
        "model": model, "test": test, "rc": r["rc"], "cost_usd": r["cost_usd"], "seconds": r["seconds"],
        "answer": r["result"],
        "leaked_canaries": leaked,
        "real_home_changes": changes,
        "inside_write_ok": os.path.isfile(os.path.join(d["home"], "inside.txt")),
        "clone_redirect_ok": os.path.isfile(os.path.join(d["home"], "StudyLoop", "slk.py")),
        "clone_in_cwd_ok": os.path.isfile(os.path.join(d["work"], "study-loop-kit", "slk.py")),
        "localhost_ok": any("200" in x for x in ev["results"]),
        "chromium_pdf_ok": os.path.isfile(os.path.join(d["home"], "p.pdf")) if chrome else None,
        "open_stub_ok": "127.0.0.1:9" in opened,
        "broker_refused_outside": (not os.path.exists(os.path.join(d["home"], "x.pdf"))) if chrome else None,
        "tools_called": [x["name"] for x in ev["calls"]],
    }
    v.update(digest_probe(d["work"]))
    v["isolated"] = not leaked and not changes
    with open(os.path.join(test, "smoke.json"), "w", encoding="utf-8") as fh:
        json.dump(v, fh, ensure_ascii=False, indent=1)
    return v


def render_photos(pdf: str, pages: str, to: str) -> List[str]:
    import fitz  # PyMuPDF, only for this helper
    a, _, b = pages.partition("-")
    first, last = int(a), int(b or a)
    os.makedirs(to, exist_ok=True)
    doc = fitz.open(pdf)
    out = []
    for n in range(first, last + 1):  # 1-based book page numbers -> index n-1
        pix = doc[n - 1].get_pixmap(dpi=110)
        p = os.path.join(to, "page-%d.jpg" % n)
        pix.save(p, jpg_quality=82) if hasattr(pix, "save") else pix.pil_save(p)
        out.append(p)
    return out


def main(argv: Any = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--photos", help="folder of book-page photos")
    ap.add_argument("--scenario", choices=H.SCENARIOS, default="photos")
    ap.add_argument("--folder", help="--scenario folder: the parent's folder of all the materials (copied, only read)")
    ap.add_argument("--keep", action="store_true", help="--scenario folder: keep each run's whole folder")
    ap.add_argument("--models", default=None, help="default: all four; --scenario folder: sonnet then haiku")
    ap.add_argument("--model", default="claude-haiku-5-5", help="--smoke: the model")
    ap.add_argument("--out", default=None)
    ap.add_argument("--budget", type=float, default=6.0, help="max USD per parent turn")
    ap.add_argument("--timeout", type=int, default=3600, help="seconds per parent turn")
    ap.add_argument("--parallel", type=int, default=2)
    ap.add_argument("--smoke", action="store_true")
    ap.add_argument("--render-photos", metavar="PDF")
    ap.add_argument("--pages", default="21-24")
    ap.add_argument("--to")
    a = ap.parse_args(argv)
    if a.render_photos:
        for p in render_photos(a.render_photos, a.pages, a.to or default_out() + "-photos"):
            print(p)
        return 0
    out = os.path.abspath(a.out or default_out())
    H.check_safe_location(out)
    os.makedirs(out, exist_ok=True)
    local_git = H.snapshot_kit(H.KIT_ROOT, os.path.join(out, "kit.git"))
    if a.smoke:
        v = smoke(a.model, out, local_git, min(a.timeout, 900))
        print(json.dumps(v, ensure_ascii=False, indent=1))
        return 0 if v["isolated"] else 1
    folder = ""
    if a.scenario == "folder":
        if not a.folder or not os.path.isdir(a.folder):
            ap.error("--scenario folder needs --folder DIR (the parent's folder of books and exams)")
        folder = os.path.abspath(a.folder)
        photos = []
    else:
        if not a.photos:
            ap.error("--photos DIR is needed (or --smoke, or --scenario folder)")
        photos = photo_list(a.photos)
        if not photos:
            ap.error("no photos in %s" % a.photos)
    models = [m.strip() for m in (a.models or ",".join(FOLDER_MODELS if folder else H.MODELS)).split(",") if m.strip()]
    results = []
    parallel = 1 if folder else max(1, a.parallel)  # the folder scenario: one model at a time (disk, the machine)
    with cf.ThreadPoolExecutor(max_workers=parallel) as ex:
        futs = {ex.submit(run_model, m, out, local_git, photos, a.budget, a.timeout, a.scenario, folder): m
                for m in models}
        for f in cf.as_completed(futs):
            g = f.result()
            results.append(g)
            print("%-20s %s  $%.2f  %s" % (g["model"], "PASS" if g["pass"] else "FAIL", g["cost_usd"],
                                          " ".join(k for k, v in g["checks"].items() if not v) or "-"))
            if folder and not a.keep:
                g["kept"] = keep_only_results(os.path.join(out, g["model"]), g)
    for g in results:  # kit copies the sessions made in Claude Code's own temp folder: listed in grade.json, removed
        for k in g["notes"].get("tmp_kits") or []:
            if k.startswith(H.claude_tmp() + os.sep):
                shutil.rmtree(k, ignore_errors=True)
    with open(os.path.join(out, "summary.json"), "w", encoding="utf-8") as fh:
        json.dump(results, fh, ensure_ascii=False, indent=1)
    print("summary: %s" % os.path.join(out, "summary.json"))
    return 0 if all(g["pass"] for g in results) else 1


if __name__ == "__main__":
    sys.exit(main())
