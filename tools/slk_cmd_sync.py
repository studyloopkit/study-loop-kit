"""slk.py sync - the assistant side of the exchange (contract sections 8 and 10). Python 3.9 stdlib only.

    python3 slk.py sync digest [file | text | - | folder]   the one page for the assistant: of a file from the app
                                                           (.json / .slksync / pasted text), or of a folder
    python3 slk.py sync import [reply …] [--dir D]          apply replies to the folder D (default: here): lesson
                                                           files, evidence.jsonl, .slk-sync.json. With no reply:
                                                           every file in D/inbox/ (then moved to D/inbox/done/).
                                                           A file from the app (another device) merges its answers.
    python3 slk.py sync make [--dir D] [--lang ar]         write D/outbox/sync-<time>.json (the file) and
                                                           D/outbox/paste-<time>.txt (the text to paste)
    python3 slk.py sync make --reply-to <id | app file> --lesson patch.json … --answer r-…[:note] --note "…"
                                                           write D/outbox/reply-<time>.json for the phone
                             … --mark <item>=<score>[/<max>][:<support>] (repeatable) or --marks marks.json
                                                           marks for a photographed sheet; each takes the
                                                           waiting mark of its item ("replaces")
    python3 slk.py sync check <reply> [--app <app file .json | .slksync>] [--dir D]
                                                           what applying the reply would do, with no phone: against
                                                           the app's file (its backup: lessons, answers, requests),
                                                           else the folder D. Lists lessons, marks, the requests it
                                                           answers and its films; exit 1 when a part is refused.

Photos: a .slksync file from the app (sync.json + photos/<sheet id>-<n>.jpg) is imported with its photos copied to
D/inbox/photos/<date>/ (never over another file); `sync digest` of such a file, or of the folder, lists them with the
sheet and item numbers they show. The assistant reads them and replies with marks (skills/study-loop/references/sync.md).

The same rules as the app (app/core/exchange.js): idempotent, partial, never deletes. A lesson file that changes is
first copied to D/.slk-old/.
"""
from __future__ import annotations

import argparse
import datetime as _dt
import json
import os
import re
import shutil
import sys
from typing import Any, Dict, List, Optional

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import slk_evidence as E  # noqa: E402
import slk_exchange as X  # noqa: E402
import slk_lesson as L  # noqa: E402
import slk_pack as P  # noqa: E402

ROOT = os.path.dirname(HERE)
READABLE = (".json", ".txt", ".md", ".slksync")


def _registry(path: Optional[str]) -> Dict[str, Any]:
    if path:
        return L.load_registry(path)
    reg = L.load_registry(os.path.join(ROOT, "components"))
    return reg or L.load_registry(os.path.join(ROOT, "tests", "fixtures", "components"))


def read_any(src: str) -> Dict[str, Any]:
    """A path (JSON, text, .slksync zip), '-' (stdin) or the text itself -> X.read result (+ "photos")."""
    if src == "-":
        return X.read(sys.stdin.read())
    if os.path.isfile(src):
        with open(src, "rb") as fh:
            data = fh.read()
        if P.is_zip(data):
            z = P.unzip(data, "sync")
            if not z["ok"] or "sync.json" not in z["files"]:
                return {"ok": False, "value": None, "repairs": [], "error": "unreadable", "photos": {}}
            r = X.read(P.from_utf8(z["files"]["sync.json"]) or "")
            r["photos"] = {k: v for k, v in z["files"].items() if k != "sync.json"}
            return r
        text = P.from_utf8(data)
        return X.read(text if text is not None else "")
    return X.read(src)


def _now(args: argparse.Namespace) -> int:
    return E.now_ms(getattr(args, "now", None))


def _stamp(ms: int) -> str:
    return _dt.datetime.utcfromtimestamp(ms / 1000).strftime("%Y%m%d-%H%M%S")


def _opts(args: argparse.Namespace) -> Dict[str, Any]:
    return {"tzOffsetMinutes": args.tz, "registry": _registry(args.components)}


PHOTO_NAME = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,80}\.(jpg|jpeg|png|webp)$")


def _photo_lines(requests: List[Any], where: Dict[str, str]) -> List[str]:
    """The photos the open "read" requests name, with where they are (a file in the folder or in the .slksync)."""
    out = []
    for q in requests:
        if not isinstance(q, dict) or q.get("kind") != "read" or not isinstance(q.get("photos"), list):
            continue
        nums = [str(r.get("n")) for r in q.get("key") or [] if isinstance(r, dict)]
        out.append("- sheet %s%s:" % (q.get("code") or q.get("sheet") or "?", " (numbers %s)" % ", ".join(nums) if nums else ""))
        for ph in q["photos"]:
            out.append("  %s" % (where.get(ph) or ph + " (not found: ask the parent to attach it)"))
    return out


def _inbox_photos(folder: str) -> Dict[str, str]:
    """photos/<name> -> the newest copy under inbox/photos/<date>/ (relative to the folder)."""
    base = os.path.join(folder, "inbox", "photos")
    out: Dict[str, str] = {}
    if not os.path.isdir(base):
        return out
    for day in sorted(os.listdir(base)):
        d = os.path.join(base, day)
        if os.path.isdir(d):
            for f in sorted(os.listdir(d)):
                if PHOTO_NAME.match(f):
                    out["photos/" + f] = os.path.relpath(os.path.join(d, f), folder)
    return out


def _save_photos(folder: str, photos: Dict[str, bytes], day: str) -> List[str]:
    """Copy a .slksync file's photos to inbox/photos/<day>/; an identical file there is kept, another name is free."""
    d = os.path.join(folder, "inbox", "photos", day)
    written = []
    for k in sorted(photos):
        base = k.split("/")[-1]
        if not PHOTO_NAME.match(base):
            continue
        os.makedirs(d, exist_ok=True)
        path = os.path.join(d, base)
        if os.path.exists(path):
            with open(path, "rb") as fh:
                if fh.read() == bytes(photos[k]):
                    written.append(os.path.relpath(path, folder))
                    continue
            path = _free_name(d, base)
        with open(path, "wb") as fh:
            fh.write(bytes(photos[k]))
        written.append(os.path.relpath(path, folder))
    return written


def cmd_digest(args: argparse.Namespace) -> int:
    o = _opts(args)
    src = args.source[0] if args.source else None
    if src is None or os.path.isdir(src):
        folder = src or args.dir
        sync = X.folder_sync(folder, _now(args), o)
        print(sync["digest"])
        lines = _photo_lines(sync["requests"], _inbox_photos(folder))
        if lines:
            print("\n## Photos to mark (open each one)")
            print("\n".join(lines))
        return 0
    r = read_any(src)
    if r.get("photos"):
        v0 = r["value"] if isinstance(r.get("value"), dict) else {}
        where = {k: "%s (in %s)" % (k, os.path.basename(src)) for k in r["photos"]}
        lines = _photo_lines(v0.get("requests") or [], where) or ["- " + k for k in sorted(r["photos"])]
        code = _digest_file(args, o, src, r)
        print("\n## Photos to mark (import the file to get them as files: slk.py sync import %s)" % os.path.basename(src))
        print("\n".join(lines))
        return code
    return _digest_file(args, o, src, r)


def _digest_file(args: argparse.Namespace, o: Dict[str, Any], src: str, r: Dict[str, Any]) -> int:
    if not r["ok"] or not isinstance(r["value"], dict):
        print("This does not look like a file from the app.")
        return 1
    v = r["value"]
    if v.get("from") == "assistant":
        print("This is a reply from the assistant; import it with: slk.py sync import <file>")
        return 1
    # rebuild the page from the lessons we can see (the file's snapshot, else this folder); else print its own
    lessons = []
    snap = v.get("snapshot") if isinstance(v.get("snapshot"), dict) else None
    if snap and isinstance(snap.get("lessons"), dict):
        for rec in snap["lessons"].values():
            if isinstance(rec, dict) and isinstance(rec.get("versions"), dict):
                cur = rec["versions"].get(rec.get("current"))
                if isinstance(cur, dict) and isinstance(cur.get("lesson"), dict):
                    lessons.append(cur["lesson"])
    have = {x.get("id") for x in lessons}
    folder = {x["id"]: x for x in X.folder_view(args.dir)["lessons"]}
    for ref in v.get("lessons") or []:
        if isinstance(ref, dict) and ref.get("id") not in have and ref.get("id") in folder:
            lessons.append(folder[ref["id"]])
            have.add(ref["id"])
    wanted = [ref.get("id") for ref in v.get("lessons") or [] if isinstance(ref, dict)]
    if wanted and all(w in have for w in wanted) and isinstance(v.get("events"), list):
        state = {"lessons": lessons, "events": v["events"], "child": v.get("child") or {},
                 "pending": {"requests": [q for q in (v.get("requests") or []) if isinstance(q, dict) and not q.get("derived")]}}
        print(X.digest(state, v.get("created"), o))
        return 0
    if isinstance(v.get("digest"), str):
        print(v["digest"])
        return 0
    print("The file holds no progress page, and its lessons are not in %s." % os.path.abspath(args.dir))
    return 1


def _snapshot_lessons(snap: Dict[str, Any]) -> List[Dict[str, Any]]:
    """The current version of each lesson in a store snapshot (app/core/store.js snapshot)."""
    out = []
    if isinstance(snap.get("lessons"), dict):
        for rec in snap["lessons"].values():
            if isinstance(rec, dict) and isinstance(rec.get("versions"), dict):
                cur = rec["versions"].get(rec.get("current"))
                if isinstance(cur, dict) and isinstance(cur.get("lesson"), dict):
                    out.append(cur["lesson"])
    return out


def app_view(v: Dict[str, Any], folder: str) -> Dict[str, Any]:
    """What the phone holds, from a file it sent: its backup (snapshot) when there is one, else the file's answers and
    stored requests with the lessons of the folder."""
    snap = v if v.get("kind") == "snapshot" else v.get("snapshot") if isinstance(v.get("snapshot"), dict) else None
    lessons = _snapshot_lessons(snap) if snap else []
    have = {x.get("id") for x in lessons}
    folder_lessons = {x["id"]: x for x in X.folder_view(folder)["lessons"]}
    for ref in v.get("lessons") or []:
        if isinstance(ref, dict) and ref.get("id") not in have and ref.get("id") in folder_lessons:
            lessons.append(folder_lessons[ref["id"]])
            have.add(ref["id"])
    src = snap if snap else v
    events = [e for e in src.get("events") or [] if isinstance(e, dict)] if isinstance(src.get("events"), list) else []
    reqs = [q for q in src.get("requests") or [] if isinstance(q, dict) and not q.get("derived")] \
        if isinstance(src.get("requests"), list) else []
    child = v.get("child") if isinstance(v.get("child"), dict) else \
        (snap.get("settings") or {}).get("child") if snap and isinstance(snap.get("settings"), dict) else {}
    return {"lessons": lessons, "events": events, "requests": reqs, "profile": child or {}}


def plan_lines(P: Dict[str, Any], lang: str = "en") -> List[str]:
    """What applying a reply would do, in lines for the terminal (`sync check`)."""
    out = [X.line(P, lang)]
    if P.get("already"):
        return out
    for rec in P["lessons"]:
        out.append("lesson %s -> version %s%s: %d new, %d changed%s" % (
            rec["id"], rec["version"], " (new lesson)" if rec["isNew"] else "", len(rec["added"]), len(rec["changed"]),
            ", refused: " + ", ".join(rec["rejected"]) if rec["rejected"] else ""))
    if P["events"]:
        out.append("marks: %d (%s)" % (len(P["events"]), ", ".join("%s=%s/%s" % (e["item"], e["score"], e["max"])
                                                                   for e in P["events"][:12])))
    for c in P["close"]:
        out.append("answers %s (%s%s%s)" % (c["id"], c["kind"], " · " + c["lesson"] if c.get("lesson") else "",
                                            " · " + c["skill"] if c.get("skill") else ""))
    for rid in P["open"]:
        out.append("left open by the assistant: " + rid)
    for f in P.get("films") or []:
        out.append("film %s · %s%s · skills %s · %d beats" % (
            "made for the child" if f["for"] == "child" else "of the lesson", f["lesson"],
            " · request " + f["request"] if f.get("request") else "", ", ".join(f["skills"]) or "-",
            len(f["outline"]["beats"])))
        texts = {b["id"]: b["text"] for b in f["narration"]["beats"]}
        for b in f["outline"]["beats"]:
            out.append("  %s [%s] %s | %s" % (b["id"], ", ".join(b["items"]) or "title", b["intent"],
                                             X.head_cp(" ".join(texts.get(b["id"], "").split()), 90)))
    if P["fix"]:
        out.append("NOT USED (the fix request the app would copy for the assistant):")
        out += ["  " + ln for ln in P["fix"].split("\n")]
    return out


def cmd_check(args: argparse.Namespace) -> int:
    if not args.source:
        print("Give the reply to check: slk.py sync check <reply file or text> [--app <app file>]")
        return 2
    o = _opts(args)
    r = read_any(args.source[0])
    if not r["ok"]:
        print(X.line({"kind": r["error"] or "unreadable"}, args.lang))
        return 1
    if args.app:
        a = read_any(args.app)
        if not a["ok"] or not isinstance(a["value"], dict) or a["value"].get("from") == "assistant":
            print("%s is not a file from the app." % args.app)
            return 2
        view = app_view(a["value"], args.dir)
    else:
        view = X.folder_view(args.dir)
    P = X.plan(r["value"], view, _now(args), dict(o, cut="cut_off" in r["repairs"]))
    print("\n".join(plan_lines(P, args.lang)))
    return 1 if P["kind"] in ("unknown", "own") or P["fix"] else 0


def _inbox_files(folder: str) -> List[str]:
    inbox = os.path.join(folder, "inbox")
    if not os.path.isdir(inbox):
        return []
    return [os.path.join(inbox, f) for f in sorted(os.listdir(inbox))
            if os.path.isfile(os.path.join(inbox, f)) and f.lower().endswith(READABLE)]


def _free_name(folder: str, name: str) -> str:
    """folder/name, or folder/<stem>-2<ext>, -3 … when a file of that name is there already (never replaced)."""
    path = os.path.join(folder, name)
    stem, ext = os.path.splitext(name)
    k = 2
    while os.path.exists(path):
        path = os.path.join(folder, "%s-%d%s" % (stem, k, ext))
        k += 1
    return path


def cmd_import(args: argparse.Namespace) -> int:
    o = _opts(args)
    o["lang"] = args.lang
    sources = list(args.source) or _inbox_files(args.dir)
    from_inbox = not args.source
    if not sources:
        print("Nothing to import: give a reply file (or text), or put files in %s" % os.path.join(args.dir, "inbox"))
        return 1
    status = 0
    for src in sources:
        r = read_any(src)
        if r["ok"]:
            res = X.apply_to_folder(r["value"], args.dir, _now(args), dict(o, cut="cut_off" in r["repairs"]))
        else:
            res = {"ok": False, "line": X.line({"kind": r["error"] or "unreadable"}, args.lang), "fix": "",
                   "note": None, "written": [], "notes": []}
        name = os.path.basename(src) if os.path.isfile(src) else "(text)"
        print("%s: %s" % (name, res["line"]))
        for w in res.get("written") or []:
            print("  wrote " + w)
        if r.get("photos") and r["ok"] and res["ok"]:
            v = r["value"] if isinstance(r["value"], dict) else {}
            created = v.get("created") if isinstance(v.get("created"), str) else ""
            day = created[:10] if re.match(r"^[0-9]{4}-[0-9]{2}-[0-9]{2}", created) else _stamp(_now(args))[:8]
            saved = _save_photos(args.dir, r["photos"], day)
            for w in saved:
                print("  photo " + w)
            lines = _photo_lines(v.get("requests") or [], {"photos/" + os.path.basename(w): w for w in saved})
            if lines:
                print("  Photos to mark (python3 slk.py sync digest --dir %s):" % args.dir)
                for ln in lines:
                    print("    " + ln)
        for f in res.get("films") or []:
            print("  film %s (%s, %d beats): the phone keeps it when the parent pastes this reply in the app" % (
                "made for the child" if f["for"] == "child" else "of the lesson", f["lesson"], len(f["outline"]["beats"])))
        if res.get("note"):
            print("  note for the parent: " + res["note"])
        for n in res.get("notes") or []:
            print("  note: " + n)
        if res.get("fix"):
            print("  Some parts were not used. Fix request for the assistant:")
            for ln in res["fix"].split("\n"):
                print("    " + ln)
        if not res["ok"]:
            status = 1
        elif from_inbox:
            done = os.path.join(args.dir, "inbox", "done")
            os.makedirs(done, exist_ok=True)
            shutil.move(src, _free_name(done, os.path.basename(src)))
    return status


def cmd_make(args: argparse.Namespace) -> int:
    o = _opts(args)
    ms = _now(args)
    out = os.path.join(args.dir, "outbox")
    os.makedirs(out, exist_ok=True)
    stamp = _stamp(ms)
    if args.reply_to or args.lesson or args.answer or args.note or args.mark or args.marks:
        reply_to = args.reply_to
        app_events: List[Dict[str, Any]] = []
        if reply_to and os.path.isfile(reply_to):
            r = read_any(reply_to)
            reply_to = r["value"].get("id") if r["ok"] and isinstance(r["value"], dict) else None
            if r["ok"] and isinstance(r["value"], dict) and isinstance(r["value"].get("events"), list):
                app_events = [e for e in r["value"]["events"] if isinstance(e, dict)]
        lessons = []
        for path in args.lesson or []:
            with open(path, encoding="utf-8") as fh:
                p = L.parse(fh.read())
            if not p["ok"] or not isinstance(p["value"], dict):
                print("NOT OK: %s is not a lesson or patch" % path)
                return 1
            lessons.append(p["value"])
        answers = []
        for a in args.answer or []:
            rid, _, note = a.partition(":")
            answers.append({"request": rid, "done": True, "note": note or None})
        events = _marks(args, app_events)
        if events is None:
            return 1
        reply = {"slk": 1, "kind": "sync", "from": "assistant", "id": "s-" + X.hash12("reply|" + stamp + "|" + str(reply_to)),
                 "created": E.fmt_time(ms), "in_reply_to": reply_to, "answers": answers, "new_lessons": lessons,
                 "events": events, "note": args.note}
        # check it the way the app will read it (against this folder's lessons)
        pl = X.plan(reply, X.folder_view(args.dir), ms, o)
        path = os.path.join(out, "reply-%s.json" % stamp)
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(X.file_text(reply))
        print("Wrote %s: %s" % (path, X.line(pl, "en")))
        if pl["fix"]:
            print("  Warning, the app will not use some parts:")
            for ln in pl["fix"].split("\n"):
                print("    " + ln)
        return 0
    sync = X.folder_sync(args.dir, ms, o)
    p1 = os.path.join(out, "sync-%s.json" % stamp)
    p2 = os.path.join(out, "paste-%s.txt" % stamp)
    with open(p1, "w", encoding="utf-8") as fh:
        fh.write(X.file_text(sync))
    with open(p2, "w", encoding="utf-8") as fh:
        fh.write(X.paste_text(sync, args.lang, o))
    print("Wrote %s and %s (%d request(s))." % (p1, p2, len(sync["requests"])))
    return 0


MARK = re.compile(r"^([^=\s]+)=([0-9]+(?:\.[0-9]+)?)(?:/([0-9]+(?:\.[0-9]+)?))?(?::([a-z_]+))?$")


def _marks(args: argparse.Namespace, app_events: List[Dict[str, Any]]) -> Optional[List[Dict[str, Any]]]:
    """--mark a1#k7=1[/2][:read_aloud] and --marks file.json -> events; each takes its item's waiting mark (from the
    app file given to --reply-to, or the folder's evidence.jsonl after `sync import`) as "replaces"."""
    marks: List[Dict[str, Any]] = []
    for m in args.mark or []:
        g = MARK.match(m.strip())
        if not g:
            print("NOT OK: --mark %s: write it as <item>=<score>[/<max>][:<support>], e.g. a1#k7f2=1" % m)
            return None
        e: Dict[str, Any] = {"item": g.group(1), "score": float(g.group(2)) if "." in g.group(2) else int(g.group(2))}
        if g.group(3):
            e["max"] = float(g.group(3)) if "." in g.group(3) else int(g.group(3))
        if g.group(4):
            if g.group(4) not in E.SUPPORT:
                print("NOT OK: --mark %s: support must be one of %s" % (m, ", ".join(E.SUPPORT)))
                return None
            e["support"] = g.group(4)
        marks.append(e)
    for path in args.marks or []:
        with open(path, encoding="utf-8") as fh:
            p = X.read(fh.read())
        v = p["value"] if p["ok"] else None
        lst = v if isinstance(v, list) else v.get("events") if isinstance(v, dict) else None
        if not isinstance(lst, list):
            try:
                with open(path, encoding="utf-8") as fh:
                    lst = json.load(fh)
            except ValueError:
                lst = None
        if not isinstance(lst, list):
            print("NOT OK: %s holds no list of marks" % path)
            return None
        marks.extend(e for e in lst if isinstance(e, dict))
    known = {e["id"]: e for e in X.folder_view(args.dir)["events"] + app_events if isinstance(e.get("id"), str)}
    lessons = sorted({e.get("lesson") for e in known.values() if e.get("status") == "waiting" and isinstance(e.get("lesson"), str)})
    out = []
    for e in marks:
        e = dict(e)
        if "replaces" not in e and isinstance(e.get("item"), str):
            for lid in ([e["lesson"]] if isinstance(e.get("lesson"), str) else lessons):
                rid = X._waiting_for(known, lid, e["item"])
                if rid:
                    e["replaces"] = rid
                    e["lesson"] = lid
                    if not e.get("skill") and isinstance(known[rid].get("skill"), str):
                        e["skill"] = known[rid]["skill"]
                    break
        e.setdefault("support", "none")
        out.append(e)
    return out


def _add_args(p: argparse.ArgumentParser) -> None:
    p.add_argument("action", choices=["digest", "import", "make", "check"], help="digest | import | make | check")
    p.add_argument("source", nargs="*", help="digest: a file, text or folder; import: reply files or text")
    p.add_argument("--dir", default=".", help="the subject folder with lesson files and evidence.jsonl (default: here)")
    p.add_argument("--lang", default="en", choices=["ar", "fr", "en"], help="language of the lines for the parent")
    p.add_argument("--tz", type=float, default=0, help="minutes local time is ahead of UTC (Algeria 60)")
    p.add_argument("--now", default=None, help=argparse.SUPPRESS)
    p.add_argument("--components", default=None, help="component folder (default: components/)")
    p.add_argument("--app", default=None, help="check: the app's file (.json or .slksync) the reply answers")
    p.add_argument("--reply-to", default=None, help="make: the app's sync id (or its file) this reply answers")
    p.add_argument("--lesson", action="append", help="make: a lesson or patch to put in the reply (repeatable)")
    p.add_argument("--answer", action="append", help="make: r-<id>[:note] a request this reply answers (repeatable)")
    p.add_argument("--note", default=None, help="make: a short note for the parent")
    p.add_argument("--mark", action="append", help="make: <item>=<score>[/<max>][:<support>] a mark for a photographed "
                                                   "item (repeatable); it replaces that item's waiting mark")
    p.add_argument("--marks", action="append", help="make: a JSON file with a list of marks (events) for photographed items")


def run(args: argparse.Namespace) -> int:
    return {"digest": cmd_digest, "import": cmd_import, "make": cmd_make, "check": cmd_check}[args.action](args)


COMMAND = {"name": "sync", "help": "the assistant side of the exchange: sync digest | import | make | check",
           "args": _add_args,
           "run": run}
